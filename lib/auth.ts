import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { many, one, tx, type Db } from "./db";
import { AppError } from "./errors";
import { hashPassword, randomToken, sha256, verifyPassword } from "./crypto";
import { todayIn } from "./domain/dates";
import { deviceName, placeName } from "./domain/device";

export const SESSION_COOKIE = "dz_session";
const SESSION_DAYS = 30;

export type User = { id: string; email: string; name: string; timezone: string; onboarded_at: Date | null; sandbox_expires_at: Date | null; workspace_id: string; workspace_name: string };
/** Who is acting, and from where. Every service call takes one. */
export type Ctx = { userId: string; workspaceId: string; today: string; source: string };

const USER_SQL = `SELECT u.id, u.email, u.name, u.timezone, u.onboarded_at, u.sandbox_expires_at, w.id AS workspace_id, w.name AS workspace_name
  FROM users u JOIN LATERAL (SELECT id, name FROM workspaces WHERE owner_id = u.id ORDER BY created_at LIMIT 1) w ON true`;
const LIVE = `(u.sandbox_expires_at IS NULL OR u.sandbox_expires_at > now()) AND u.suspended_at IS NULL`;

export const ctxFor = (u: User, source = "web"): Ctx => ({ userId: u.id, workspaceId: u.workspace_id, today: todayIn(u.timezone), source });
export const userById = (id: string) => one<User>(`${USER_SQL} WHERE u.id = $1 AND ${LIVE}`, [id]);

export async function createUser(input: { name: string; email: string; password: string; timezone?: string; sandboxHours?: number }, db?: Db): Promise<string> {
  const hash = await hashPassword(input.password);
  const run = async (d: Db) => {
    const row = await one<{ id: string }>(
      `INSERT INTO users (name, email, password_hash, timezone, sandbox_expires_at, onboarded_at)
       VALUES ($1, $2, $3, $4, now() + $5 * interval '1 hour', CASE WHEN $5::int IS NULL THEN NULL ELSE now() END)
       ON CONFLICT DO NOTHING RETURNING id`,
      [input.name, input.email, hash, input.timezone ?? "Asia/Kolkata", input.sandboxHours ?? null], d);
    if (!row) throw new AppError("conflict", "An account with this email already exists. Log in instead.");
    await d.query(`INSERT INTO workspaces (owner_id, name) VALUES ($1, $2)`, [row.id, `${input.name.split(" ")[0]}'s workspace`]);
    return row.id;
  };
  return db ? run(db) : tx(run);
}

let dummyHash: Promise<string> | undefined;
export async function authenticate(email: string, password: string): Promise<string> {
  const u = await one<{ id: string; password_hash: string; suspended_at: Date | null }>(`SELECT u.id, u.password_hash, u.suspended_at FROM users u WHERE lower(u.email) = $1 AND u.sandbox_expires_at IS NULL`, [email]);
  // Spend the same time when the account does not exist, so the reply does not reveal which emails are registered.
  const ok = await verifyPassword(password, u?.password_hash ?? (await (dummyHash ??= hashPassword("no-such-account"))));
  if (!u || !ok) throw new AppError("unauthenticated", "That email and password don't match an account.");
  if (u.suspended_at) throw new AppError("forbidden", "This account is paused. Contact the person who runs DayZero.");
  return u.id;
}

export type LoginKind = "signup" | "login" | "demo" | "reset";
async function recordLogin(userId: string, kind: LoginKind, req?: Request) {
  const h = req?.headers;
  // Kept for 90 days, as the privacy page says.
  await many(`WITH old AS (DELETE FROM logins WHERE created_at < now() - interval '90 days') INSERT INTO logins (user_id, kind, device, place) VALUES ($1, $2, $3, $4)`,
    [userId, kind, deviceName(h?.get("user-agent") ?? null), placeName(h?.get("x-vercel-ip-city") ?? null, h?.get("x-vercel-ip-country") ?? null)]);
}
/** `kind` is what the login history shows; leave it out when the person was already signed in. */
export async function startSession(userId: string, kind?: LoginKind, req?: Request) {
  const token = randomToken();
  await many(`INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ($1, $2, now() + $3 * interval '1 day')`, [sha256(token), userId, SESSION_DAYS]);
  if (kind) await recordLogin(userId, kind, req).catch((e) => console.error("login history not saved", e)); // never blocks a login
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true, sameSite: "lax", path: "/", maxAge: SESSION_DAYS * 86400,
    secure: process.env.NODE_ENV === "production" && process.env.INSECURE_COOKIES !== "1",
  });
}
export async function endSession() {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) await many(`DELETE FROM sessions WHERE token_hash = $1`, [sha256(token)]);
  jar.delete(SESSION_COOKIE);
}

export const currentUser = cache(async (): Promise<User | null> => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  return (await one<User>(`${USER_SQL} JOIN sessions s ON s.user_id = u.id WHERE s.token_hash = $1 AND s.expires_at > now() AND ${LIVE}`, [sha256(token)])) ?? null;
});
export async function requirePageUser(): Promise<User> {
  return (await currentUser()) ?? redirect("/login");
}

/** An open tab saying it is still open. One update a minute; a new tab adds one row. `loadMs` comes once per page load. */
export async function recordVisit(req: Request, v: { id: string; page: string; load_ms?: number }) {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  const args = [v.id, v.page, token ? sha256(token) : "", v.load_ms ?? null];
  const WHO = `(SELECT user_id FROM sessions WHERE token_hash = $3 AND expires_at > now())`;
  if (await one(`UPDATE visits SET last_seen_at = now(), page = $2, user_id = ${WHO}, load_ms = coalesce($4::int, load_ms), load_page = CASE WHEN $4::int IS NULL THEN load_page ELSE $2 END WHERE id = $1 RETURNING 1 AS ok`, args)) return;
  await rateLimit(`visit:${clientIp(req)}`, 200, 3600);
  await many(`DELETE FROM rate_limits WHERE resets_at < now() - interval '1 day'`); // IP addresses do not linger
  await many(`WITH old AS (DELETE FROM visits WHERE last_seen_at < now() - interval '30 days')
    INSERT INTO visits (id, page, user_id, load_ms, load_page) VALUES ($1, $2, ${WHO}, $4::int, CASE WHEN $4::int IS NULL THEN NULL ELSE $2 END) ON CONFLICT DO NOTHING`, args);
}

/** Only same-site paths may be used as a post-login destination. */
export const safeNext = (next: unknown) =>
  typeof next === "string" && /^\/(?![/\\])[^\s\\]*$/.test(next) ? next : "/overview";

export async function rateLimit(key: string, max: number, seconds: number) {
  const r = await one<{ count: number }>(
    `INSERT INTO rate_limits (key, count, resets_at) VALUES ($1, 1, now() + $2 * interval '1 second')
     ON CONFLICT (key) DO UPDATE SET
       count = CASE WHEN rate_limits.resets_at < now() THEN 1 ELSE rate_limits.count + 1 END,
       resets_at = CASE WHEN rate_limits.resets_at < now() THEN EXCLUDED.resets_at ELSE rate_limits.resets_at END
     RETURNING count`, [key, seconds]);
  if (r!.count > max) throw new AppError("rate_limited", "Too many attempts. Wait a few minutes and try again.");
}
export const clientIp = (req: Request) => req.headers.get("x-forwarded-for")?.split(",")[0].trim() || "local";
