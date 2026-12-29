import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { sha256 } from "./crypto";
import { many, one } from "./db";
import { AppError } from "./errors";
import { appUrl } from "./url";

/** Admin access is separate from DayZero accounts: one email address, set in ADMIN_EMAIL, proved with a one-time code. */
export const ADMIN_COOKIE = "dz_admin";
export const ADMIN_HOURS = 12;

export function adminConfig() {
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  return email && process.env.NEON_AUTH_BASE_URL?.trim().startsWith("https://") ? { email } : null;
}
export async function isAdmin() {
  const token = (await cookies()).get(ADMIN_COOKIE)?.value;
  if (!token || !adminConfig()) return false;
  return !!(await one(`SELECT 1 FROM admin_sessions WHERE token_hash = $1 AND expires_at > now()`, [sha256(token)]));
}

/** Runs one of the sign-in forms and always ends back on /admin. `run` returns the query string to land on. */
export async function adminForm(req: NextRequest, keep: string, run: (form: FormData, cookies: NextResponse["cookies"]) => Promise<string>) {
  const base = appUrl(req), res = new NextResponse(null, { status: 303, headers: { "Cache-Control": "no-store" } });
  let to = "";
  try {
    const origin = req.headers.get("origin");
    if (origin && origin !== base) throw new AppError("forbidden", "This request came from another site.");
    if (adminConfig()) to = await run(await req.formData(), res.cookies);
  } catch (e) {
    const limited = e instanceof AppError && e.code === "rate_limited";
    if (!(e instanceof AppError)) console.error("admin sign-in failed", e);
    to = `?${keep}error=${limited ? "limit" : "failed"}`;
  }
  res.headers.set("Location", `${base}/admin${to}`);
  return res;
}

const REAL = `u.sandbox_expires_at IS NULL AND u.email NOT LIKE '%@test.example'`; // the automated live check signs up as @test.example
const NOW = `last_seen_at > now() - interval '150 seconds'`; // open tabs report every 60 seconds
const TODAY = `date_trunc('day', now(), 'Asia/Kolkata')`;

export type Live = { id: string; page: string; started_at: Date; name: string | null; email: string | null; demo: boolean };
export type Login = { id: number; kind: "signup" | "login" | "demo"; created_at: Date; name: string | null; email: string | null };
export type Account = { id: string; name: string; email: string; created_at: Date; last_login: Date | null; journeys: number };
export type Totals = { accounts: number; new_week: number; logins_today: number; demos_today: number; visits_today: number };

/** Four small indexed queries. Nothing here reads anyone's plans or documents. */
export async function dashboard() {
  const [live, totals, logins, accounts] = await Promise.all([
    many<Live>(`SELECT v.id, v.page, v.started_at, CASE WHEN u.sandbox_expires_at IS NULL THEN u.name END AS name, CASE WHEN u.sandbox_expires_at IS NULL THEN u.email END AS email,
        u.sandbox_expires_at IS NOT NULL AS demo
      FROM visits v LEFT JOIN users u ON u.id = v.user_id WHERE v.${NOW} ORDER BY v.started_at DESC LIMIT 100`),
    one<Totals>(`SELECT (SELECT count(*) FROM users u WHERE ${REAL}) AS accounts,
        (SELECT count(*) FROM users u WHERE ${REAL} AND u.created_at > now() - interval '7 days') AS new_week,
        (SELECT count(*) FROM logins l JOIN users u ON u.id = l.user_id WHERE l.kind <> 'demo' AND l.created_at >= ${TODAY} AND ${REAL}) AS logins_today,
        (SELECT count(*) FROM logins l WHERE l.kind = 'demo' AND l.created_at >= ${TODAY}) AS demos_today,
        (SELECT count(*) FROM visits WHERE started_at >= ${TODAY}) AS visits_today`),
    many<Login>(`SELECT l.id, l.kind, l.created_at, CASE WHEN l.kind <> 'demo' THEN u.name END AS name, CASE WHEN l.kind <> 'demo' THEN u.email END AS email
      FROM logins l LEFT JOIN users u ON u.id = l.user_id WHERE u.id IS NULL OR u.email NOT LIKE '%@test.example' ORDER BY l.created_at DESC LIMIT 25`),
    many<Account>(`SELECT u.id, u.name, u.email, u.created_at,
        greatest((SELECT max(created_at) FROM logins WHERE user_id = u.id), (SELECT max(created_at) FROM sessions WHERE user_id = u.id)) AS last_login,
        (SELECT count(*) FROM journeys j JOIN workspaces w ON w.id = j.workspace_id WHERE w.owner_id = u.id) AS journeys
      FROM users u WHERE ${REAL} ORDER BY u.created_at DESC LIMIT 50`),
  ]);
  return { live, totals: totals!, logins, accounts };
}

export async function recordLogin(userId: string, kind: Login["kind"]) {
  // Kept for 90 days, as the privacy page says.
  await many(`WITH old AS (DELETE FROM logins WHERE created_at < now() - interval '90 days') INSERT INTO logins (user_id, kind) VALUES ($1, $2)`, [userId, kind]);
}
