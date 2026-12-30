import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { NextResponse, type NextRequest } from "next/server";
import { cache } from "react";
import { CHANGES, COUNTS, DID, LAST_SEEN, USES_CLAUDE } from "./account-sql";
import { createUser, currentUser, type LoginKind, type User } from "./auth";
import { randomToken, sha256 } from "./crypto";
import { many, one } from "./db";
import { AppError, notFound } from "./errors";
import { appUrl } from "./url";

/**
 * Admin access is a second, shorter session on top of the owner's own DayZero account. It belongs to
 * one email address, set in ADMIN_EMAIL and proved with a one-time code or by Google. A normal login never grants it.
 */
export const ADMIN_COOKIE = "dz_owner";
export const ADMIN_HOURS = 12;

export function adminConfig() {
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  return email && process.env.NEON_AUTH_BASE_URL?.trim().startsWith("https://") ? { email } : null;
}
export const isAdmin = cache(async () => {
  const token = (await cookies()).get(ADMIN_COOKIE)?.value;
  if (!token || !adminConfig()) return false;
  return !!(await one(`SELECT 1 FROM admin_sessions WHERE token_hash = $1 AND expires_at > now()`, [sha256(token)]));
});
/** Whether the menu shows the admin section. The pages check access themselves. */
export const showsAdmin = async (u: User) => u.email === adminConfig()?.email || (await isAdmin());
/** Every admin page calls this first. */
export async function requireAdmin(): Promise<User> {
  const user = await currentUser();
  return user && (await isAdmin()) ? user : redirect("/admin/sign-in");
}
/** Opens the admin pages in this browser, once the owner's address has been proved by a code or by Google. */
export async function grantAdmin() {
  const token = randomToken();
  await many(`WITH old AS (DELETE FROM admin_sessions WHERE expires_at < now()) INSERT INTO admin_sessions (token_hash, expires_at) VALUES ($1, now() + $2 * interval '1 hour')`, [sha256(token), ADMIN_HOURS]);
  (await cookies()).set(ADMIN_COOKIE, token, { httpOnly: true, sameSite: "lax", path: "/", maxAge: ADMIN_HOURS * 3600, secure: process.env.NODE_ENV === "production" && process.env.INSECURE_COOKIES !== "1" });
}
export async function endAdmin() {
  const jar = await cookies(), token = jar.get(ADMIN_COOKIE)?.value;
  if (!token) return;
  await many(`DELETE FROM admin_sessions WHERE token_hash = $1`, [sha256(token)]);
  jar.delete(ADMIN_COOKIE);
}
/** The owner's own account and workspace, made the first time they sign in. Its password is random: they use a code. */
export async function ownerAccount(email: string) {
  const found = await one<{ id: string }>(`SELECT id FROM users WHERE lower(email) = $1`, [email]);
  if (found) return found.id;
  const word = email.split("@")[0].replace(/[^a-z]+/gi, " ").trim() || "Owner";
  const id = await createUser({ name: word[0].toUpperCase() + word.slice(1), email, password: randomToken() });
  await many(`UPDATE users SET onboarded_at = now(), email_verified_at = now() WHERE id = $1`, [id]);
  return id;
}

/** Runs one of the sign-in forms. `run` returns the path to land on. */
export async function adminForm(req: NextRequest, back: string, run: (form: FormData) => Promise<string>) {
  const base = appUrl(req), res = new NextResponse(null, { status: 303, headers: { "Cache-Control": "no-store" } });
  let to = "/admin/sign-in";
  try {
    const origin = req.headers.get("origin");
    if (origin && origin !== base) throw new AppError("forbidden", "This request came from another site.");
    if (adminConfig()) to = await run(await req.formData());
  } catch (e) {
    const limited = e instanceof AppError && e.code === "rate_limited";
    if (!(e instanceof AppError)) console.error("admin sign-in failed", e);
    to = `${back}error=${limited ? "limit" : "failed"}`;
  }
  res.headers.set("Location", base + to);
  return res;
}

// ---- What the pages show. Who, when, where from and how much: never what is in a plan or a document. ----

/** The automated live check signs up as @test.example and reports one visit under this id. */
export const TEST_VISIT = "00000000-0000-4000-8000-000000000e2e";
/** Every account is listed. Totals and charts count customers only, so demos and tests don't inflate them. */
const TYPE = `CASE WHEN u.sandbox_expires_at IS NOT NULL THEN 'demo' WHEN u.email LIKE '%@test.example' THEN 'test' ELSE 'customer' END`;
const REAL = `u.sandbox_expires_at IS NULL AND u.email NOT LIKE '%@test.example'`;
/** Demos have no name or email of their own, so they go by the start of their id. */
const NAME = `CASE WHEN u.sandbox_expires_at IS NOT NULL THEN 'Demo ' || left(u.id::text, 6) ELSE u.name END`;
const EMAIL = `CASE WHEN u.sandbox_expires_at IS NULL THEN u.email END`;
const TODAY = `date_trunc('day', now(), 'Asia/Kolkata')`;
const VISIT = `id <> '${TEST_VISIT}'`;

export type AccountType = "customer" | "demo" | "test";
export type Live = { id: string; page: string; started_at: Date; name: string | null; email: string | null; account_id: string | null; type: AccountType | null };
export type Login = { id: number; kind: LoginKind; created_at: Date; device: string | null; place: string | null; name: string | null; email: string | null; account_id: string | null; type: AccountType | null };
export type Account = { id: string; type: AccountType; name: string; email: string | null; created_at: Date; expires_at: Date | null; suspended_at: Date | null; last_seen: Date | null; journeys: number; changes: number; claude: boolean; device: string | null; place: string | null };

/** Open tabs report every 60 seconds, so anything quiet for 150 has gone. */
export const liveNow = () => many<Live>(
  `SELECT v.id, v.page, v.started_at, ${NAME} AS name, ${EMAIL} AS email, u.id AS account_id, CASE WHEN u.id IS NOT NULL THEN ${TYPE} END AS type
   FROM visits v LEFT JOIN users u ON u.id = v.user_id
   WHERE v.last_seen_at > now() - interval '150 seconds' AND v.${VISIT} ORDER BY v.started_at DESC LIMIT 100`);

export type Totals = { customers: number; new_week: number; logins_today: number; demos_today: number; visits_today: number };
export const totals = async () => (await one<Totals>(
  `SELECT (SELECT count(*) FROM users u WHERE ${REAL}) AS customers,
     (SELECT count(*) FROM users u WHERE ${REAL} AND u.created_at > now() - interval '7 days') AS new_week,
     (SELECT count(*) FROM logins l JOIN users u ON u.id = l.user_id WHERE l.kind <> 'demo' AND l.created_at >= ${TODAY} AND ${REAL}) AS logins_today,
     (SELECT count(*) FROM logins l WHERE l.kind = 'demo' AND l.created_at >= ${TODAY}) AS demos_today,
     (SELECT count(*) FROM visits WHERE started_at >= ${TODAY} AND ${VISIT}) AS visits_today`))!;

export const recentLogins = (limit: number, by: { kind?: LoginKind; userId?: string } = {}) => many<Login>(
  `SELECT l.id, l.kind, l.created_at, l.device, l.place, ${NAME} AS name, ${EMAIL} AS email, u.id AS account_id, CASE WHEN u.id IS NOT NULL THEN ${TYPE} END AS type
   FROM logins l LEFT JOIN users u ON u.id = l.user_id
   WHERE ($2::text IS NULL OR l.kind = $2) AND ($3::uuid IS NULL OR l.user_id = $3)
   ORDER BY l.created_at DESC, l.id DESC LIMIT $1`, [limit, by.kind ?? null, by.userId ?? null]);

const ACCOUNT = `u.id, ${TYPE} AS type, ${NAME} AS name, ${EMAIL} AS email, u.created_at, u.sandbox_expires_at AS expires_at, u.suspended_at, ${LAST_SEEN} AS last_seen, ${CHANGES} AS changes, ${USES_CLAUDE} AS claude, g.device, g.place,
  (SELECT count(*) FROM journeys j JOIN workspaces w ON w.id = j.workspace_id WHERE w.owner_id = u.id) AS journeys`;
const LAST_LOGIN = `LEFT JOIN LATERAL (SELECT device, place FROM logins WHERE user_id = u.id ORDER BY created_at DESC LIMIT 1) g ON true`;

export const accounts = (search: string, limit: number, type?: AccountType) => many<Account>(
  `SELECT ${ACCOUNT} FROM users u ${LAST_LOGIN}
   WHERE ($3::text IS NULL OR ${TYPE} = $3) AND ($1 = '' OR strpos(lower(${NAME}), $1) > 0 OR strpos(lower(coalesce(${EMAIL}, '')), $1) > 0)
   ORDER BY u.created_at DESC LIMIT $2`, [search.trim().toLowerCase(), limit, type ?? null]);
export const accountCounts = async () => (await one<Record<AccountType, number>>(
  `SELECT count(*) FILTER (WHERE t = 'customer') AS customer, count(*) FILTER (WHERE t = 'demo') AS demo, count(*) FILTER (WHERE t = 'test') AS test FROM (SELECT ${TYPE} AS t FROM users u) x`))!;

export type EndedDemo = { id: string; name: string; opened_at: Date; last_seen: Date | null; device: string | null; place: string | null; changes: number; tasks: number; tasks_done: number; documents: number; claude: boolean };
export const endedDemos = (limit: number) => many<EndedDemo>(`SELECT *, 'Demo ' || left(id::text, 6) AS name FROM ended_demos ORDER BY opened_at DESC LIMIT $1`, [limit]);

export type AccountDetail = Account & { timezone: string; browsers: number; tasks: number; tasks_done: number; documents: number; document_bytes: number; share_links: number };
export const accountById = (id: string) => one<AccountDetail>(
  `SELECT ${ACCOUNT}, u.timezone, (SELECT count(*) FROM sessions s WHERE s.user_id = u.id AND s.expires_at > now()) AS browsers, c.* FROM users u ${LAST_LOGIN}, ${COUNTS} c WHERE u.id = $1`, [id]);

export type Visit = { id: string; page: string; started_at: Date; last_seen_at: Date; load_ms: number | null };
export type Action = { id: number; kind: string; source: string; created_at: Date };
/** What someone did, as kinds of action. The wording, which can name their tasks, stays in their own workspace. */
export async function accountHistory(id: string) {
  const [logins, visits, actions, apps] = await Promise.all([
    recentLogins(50, { userId: id }),
    many<Visit>(`SELECT id, page, started_at, last_seen_at, load_ms FROM visits WHERE user_id = $1 AND ${VISIT} ORDER BY started_at DESC LIMIT 50`, [id]),
    many<Action>(`SELECT a.id, a.kind, a.source, a.created_at FROM activity_events a JOIN users u ON u.id = $1 WHERE ${DID} ORDER BY a.id DESC LIMIT 100`, [id]),
    many<{ name: string; since: Date }>(`SELECT c.name, min(t.created_at) AS since FROM oauth_tokens t JOIN oauth_clients c ON c.id = t.client_id WHERE t.user_id = $1 AND t.kind = 'refresh' AND t.revoked_at IS NULL AND t.expires_at > now() GROUP BY c.id, c.name
      UNION ALL SELECT 'Access token', created_at FROM api_tokens WHERE user_id = $1 ORDER BY since DESC`, [id]),
  ]);
  return { logins, visits, actions, apps };
}

// ---- Account controls ----

async function changeable(id: string) {
  const u = await one<{ email: string; demo: boolean }>(`SELECT email, sandbox_expires_at IS NOT NULL AS demo FROM users WHERE id = $1`, [id]);
  if (!u) throw notFound("Account");
  if (u.email.toLowerCase() === adminConfig()?.email) throw new AppError("forbidden", "This is your own account.");
  return u;
}
export async function signOutAccount(id: string) {
  await changeable(id);
  await many(`DELETE FROM sessions WHERE user_id = $1`, [id]);
}
/** A paused account can't log in, its share links close and Claude is refused. Nothing is deleted, so restoring brings it all back. */
export async function setSuspended(id: string, on: boolean) {
  await changeable(id);
  await many(`UPDATE users SET suspended_at = CASE WHEN $2 THEN coalesce(suspended_at, now()) END WHERE id = $1`, [id, on]);
  if (on) await many(`DELETE FROM sessions WHERE user_id = $1`, [id]);
}
/** `typed` is what the owner typed to confirm: the email. A demo has none, so it goes without. */
export async function deleteAccount(id: string, typed?: string) {
  const u = await changeable(id);
  if (!u.demo && typed !== u.email.toLowerCase()) throw new AppError("invalid_input", "That doesn't match the account's email, so nothing was deleted.");
  await many(`DELETE FROM users WHERE id = $1`, [id]);
  // The address Neon Auth kept if they ever reset their password. Absent where Neon Auth isn't installed.
  if (!u.demo) await many(`DELETE FROM neon_auth."user" WHERE lower(email) = $1`, [u.email.toLowerCase()]).catch(() => {});
}

// ---- Performance ----

export type Day = { day: string; visits: number; signups: number; logins: number };
export async function performance() {
  const started = Date.now();
  await one(`SELECT 1`);
  const replyMs = Date.now() - started;
  const [days, use, speed, problems] = await Promise.all([
    many<Day>(`SELECT d::date AS day,
        (SELECT count(*) FROM visits WHERE started_at >= d AT TIME ZONE 'Asia/Kolkata' AND started_at < (d + interval '1 day') AT TIME ZONE 'Asia/Kolkata' AND ${VISIT}) AS visits,
        (SELECT count(*) FROM users u WHERE u.created_at >= d AT TIME ZONE 'Asia/Kolkata' AND u.created_at < (d + interval '1 day') AT TIME ZONE 'Asia/Kolkata' AND ${REAL}) AS signups,
        (SELECT count(*) FROM logins l JOIN users u ON u.id = l.user_id WHERE l.kind = 'login' AND l.created_at >= d AT TIME ZONE 'Asia/Kolkata' AND l.created_at < (d + interval '1 day') AT TIME ZONE 'Asia/Kolkata' AND ${REAL}) AS logins
      FROM generate_series(date_trunc('day', now() AT TIME ZONE 'Asia/Kolkata') - interval '29 days', date_trunc('day', now() AT TIME ZONE 'Asia/Kolkata'), interval '1 day') d ORDER BY d`),
    one<{ customers: number; active_week: number; with_journey: number; with_claude: number; journeys: number; tasks_done: number; bytes: number; since: Date }>(
      `WITH c AS (SELECT u.id FROM users u WHERE ${REAL}), j AS (SELECT j.id, w.owner_id FROM journeys j JOIN workspaces w ON w.id = j.workspace_id JOIN c ON c.id = w.owner_id)
       SELECT (SELECT count(*) FROM c) AS customers,
         (SELECT count(DISTINCT v.user_id) FROM visits v JOIN c ON c.id = v.user_id WHERE v.last_seen_at > now() - interval '7 days') AS active_week,
         (SELECT count(DISTINCT owner_id) FROM j) AS with_journey,
         (SELECT count(*) FROM c WHERE EXISTS (SELECT 1 FROM oauth_tokens t WHERE t.user_id = c.id AND t.kind = 'refresh' AND t.revoked_at IS NULL AND t.expires_at > now()) OR EXISTS (SELECT 1 FROM api_tokens a WHERE a.user_id = c.id)) AS with_claude,
         (SELECT count(*) FROM j) AS journeys,
         (SELECT count(*) FROM tasks t JOIN j ON j.id = t.journey_id WHERE t.status = 'completed') AS tasks_done,
         pg_database_size(current_database()) AS bytes,
         (SELECT applied_at FROM schema_migrations WHERE name = '002_admin.sql') AS since`),
    many<{ page: string; median: number; slow: number; loads: number }>(
      `SELECT load_page AS page, percentile_cont(0.5) WITHIN GROUP (ORDER BY load_ms) AS median, percentile_cont(0.9) WITHIN GROUP (ORDER BY load_ms) AS slow, count(*) AS loads
       FROM visits WHERE load_ms IS NOT NULL AND last_seen_at > now() - interval '7 days' AND ${VISIT} GROUP BY 1 ORDER BY 4 DESC, 1`),
    many<{ place: string; count: number; last: Date }>(`SELECT place, count(*) AS count, max(created_at) AS last FROM app_errors WHERE created_at > now() - interval '7 days' GROUP BY 1 ORDER BY 2 DESC, 3 DESC LIMIT 20`),
  ]);
  return { days, use: use!, speed, problems, replyMs };
}
