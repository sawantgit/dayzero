import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { NextResponse, type NextRequest } from "next/server";
import { cache } from "react";
import { createUser, currentUser, type User } from "./auth";
import { randomToken, sha256 } from "./crypto";
import { many, one } from "./db";
import { AppError, notFound } from "./errors";
import { appUrl } from "./url";

/**
 * Admin access is a second, shorter session on top of the owner's own DayZero account. It belongs to
 * one email address, set in ADMIN_EMAIL and proved with a one-time code. A normal login never grants it.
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
  await many(`UPDATE users SET onboarded_at = now() WHERE id = $1`, [id]);
  return id;
}

/** Runs one of the sign-in forms. `run` returns the path to land on. */
export async function adminForm(req: NextRequest, back: string, run: (form: FormData, cookies: NextResponse["cookies"]) => Promise<string>) {
  const base = appUrl(req), res = new NextResponse(null, { status: 303, headers: { "Cache-Control": "no-store" } });
  let to = "/admin/sign-in";
  try {
    const origin = req.headers.get("origin");
    if (origin && origin !== base) throw new AppError("forbidden", "This request came from another site.");
    if (adminConfig()) to = await run(await req.formData(), res.cookies);
  } catch (e) {
    const limited = e instanceof AppError && e.code === "rate_limited";
    if (!(e instanceof AppError)) console.error("admin sign-in failed", e);
    to = `${back}error=${limited ? "limit" : "failed"}`;
  }
  res.headers.set("Location", base + to);
  return res;
}

// ---- What the pages show. Names, emails, dates and counts only: never what is in a plan or a document. ----

/** The automated live check signs up as @test.example and reports one visit under this id. */
export const TEST_VISIT = "00000000-0000-4000-8000-000000000e2e";
const REAL = `u.sandbox_expires_at IS NULL AND u.email NOT LIKE '%@test.example'`;
const TODAY = `date_trunc('day', now(), 'Asia/Kolkata')`;
const VISIT = `id <> '${TEST_VISIT}'`;

export type Live = { id: string; page: string; started_at: Date; name: string | null; email: string | null; customer_id: string | null; demo: boolean };
export type Login = { id: number; kind: "signup" | "login" | "demo"; created_at: Date; name: string | null; email: string | null; customer_id: string | null };
export type Customer = { id: string; name: string; email: string; created_at: Date; suspended_at: Date | null; last_seen: Date | null; journeys: number; claude: boolean };

/** Open tabs report every 60 seconds, so anything quiet for 150 has gone. */
export const liveNow = () => many<Live>(
  `SELECT v.id, v.page, v.started_at, r.name, r.email, r.id AS customer_id, u.sandbox_expires_at IS NOT NULL AS demo
   FROM visits v LEFT JOIN users u ON u.id = v.user_id LEFT JOIN users r ON r.id = u.id AND r.sandbox_expires_at IS NULL
   WHERE v.last_seen_at > now() - interval '150 seconds' AND v.${VISIT} ORDER BY v.started_at DESC LIMIT 100`);

export type Totals = { customers: number; new_week: number; logins_today: number; demos_today: number; visits_today: number };
export const totals = async () => (await one<Totals>(
  `SELECT (SELECT count(*) FROM users u WHERE ${REAL}) AS customers,
     (SELECT count(*) FROM users u WHERE ${REAL} AND u.created_at > now() - interval '7 days') AS new_week,
     (SELECT count(*) FROM logins l JOIN users u ON u.id = l.user_id WHERE l.kind <> 'demo' AND l.created_at >= ${TODAY} AND ${REAL}) AS logins_today,
     (SELECT count(*) FROM logins l WHERE l.kind = 'demo' AND l.created_at >= ${TODAY}) AS demos_today,
     (SELECT count(*) FROM visits WHERE started_at >= ${TODAY} AND ${VISIT}) AS visits_today`))!;

export const recentLogins = (limit: number, by: { kind?: Login["kind"]; userId?: string } = {}) => many<Login>(
  `SELECT l.id, l.kind, l.created_at, CASE WHEN l.kind <> 'demo' THEN u.name END AS name, CASE WHEN l.kind <> 'demo' THEN u.email END AS email, CASE WHEN l.kind <> 'demo' THEN u.id END AS customer_id
   FROM logins l LEFT JOIN users u ON u.id = l.user_id
   WHERE (u.id IS NULL OR u.email NOT LIKE '%@test.example') AND ($2::text IS NULL OR l.kind = $2) AND ($3::uuid IS NULL OR l.user_id = $3)
   ORDER BY l.created_at DESC LIMIT $1`, [limit, by.kind ?? null, by.userId ?? null]);

const CUSTOMER = `u.id, u.name, u.email, u.created_at, u.suspended_at,
  greatest((SELECT max(last_seen_at) FROM visits WHERE user_id = u.id), (SELECT max(created_at) FROM logins WHERE user_id = u.id), (SELECT max(created_at) FROM sessions WHERE user_id = u.id)) AS last_seen,
  (SELECT count(*) FROM journeys j JOIN workspaces w ON w.id = j.workspace_id WHERE w.owner_id = u.id) AS journeys,
  EXISTS (SELECT 1 FROM oauth_tokens WHERE user_id = u.id AND kind = 'refresh' AND revoked_at IS NULL AND expires_at > now()) OR EXISTS (SELECT 1 FROM api_tokens WHERE user_id = u.id) AS claude`;

export const customers = (search: string, limit: number) => many<Customer>(
  `SELECT ${CUSTOMER} FROM users u WHERE ${REAL} AND ($1 = '' OR strpos(lower(u.name), $1) > 0 OR strpos(lower(u.email), $1) > 0) ORDER BY u.created_at DESC LIMIT $2`, [search.trim().toLowerCase(), limit]);

export type CustomerDetail = Customer & { timezone: string; tasks: number; tasks_done: number; documents: number; document_bytes: number; share_links: number };
export const customer = (id: string) => one<CustomerDetail>(
  `SELECT ${CUSTOMER}, u.timezone, c.* FROM users u, LATERAL (
     SELECT (SELECT count(*) FROM tasks t WHERE t.journey_id = ANY (js)) AS tasks, (SELECT count(*) FROM tasks t WHERE t.journey_id = ANY (js) AND t.status = 'completed') AS tasks_done,
       (SELECT count(*) FROM documents d WHERE d.journey_id = ANY (js)) AS documents, (SELECT coalesce(sum(d.size_bytes), 0) FROM documents d WHERE d.journey_id = ANY (js)) AS document_bytes,
       (SELECT count(*) FROM share_links s WHERE s.journey_id = ANY (js) AND s.revoked_at IS NULL) AS share_links
     FROM (SELECT ARRAY(SELECT j.id FROM journeys j JOIN workspaces w ON w.id = j.workspace_id WHERE w.owner_id = u.id) AS js) x) c
   WHERE u.id = $1 AND ${REAL}`, [id]);

// ---- Account controls ----

async function changeable(id: string) {
  const u = await customer(id);
  if (!u) throw notFound("Customer");
  if (u.email.toLowerCase() === adminConfig()?.email) throw new AppError("forbidden", "This is your own account.");
  return u;
}
export async function signOutCustomer(id: string) {
  await changeable(id);
  await many(`DELETE FROM sessions WHERE user_id = $1`, [id]);
}
/** A paused account can't log in, its share links close and Claude is refused. Nothing is deleted, so restoring brings it all back. */
export async function setSuspended(id: string, on: boolean) {
  await changeable(id);
  await many(`UPDATE users SET suspended_at = CASE WHEN $2 THEN coalesce(suspended_at, now()) END WHERE id = $1`, [id, on]);
  if (on) await many(`DELETE FROM sessions WHERE user_id = $1`, [id]);
}
export async function deleteCustomer(id: string, typedEmail: string) {
  const u = await changeable(id);
  if (typedEmail !== u.email.toLowerCase()) throw new AppError("invalid_input", "That doesn't match the customer's email, so nothing was deleted.");
  await many(`DELETE FROM users WHERE id = $1`, [id]);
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
      FROM generate_series((now() AT TIME ZONE 'Asia/Kolkata')::date - 29, (now() AT TIME ZONE 'Asia/Kolkata')::date, interval '1 day') d ORDER BY d`),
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
