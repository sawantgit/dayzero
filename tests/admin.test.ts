import { randomUUID } from "node:crypto";
import { NextRequest } from "next/server";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const jar = new Map<string, string>();
vi.mock("next/headers", () => ({ cookies: async () => ({ get: (k: string) => (jar.has(k) ? { value: jar.get(k) } : undefined), set: (k: string, v: string) => void jar.set(k, v), delete: (k: string) => void jar.delete(k) }) }));

import { POST as requestCode } from "@/app/admin/code/route";
import { POST as login } from "@/app/admin/login/route";
import { ADMIN_COOKIE, TEST_VISIT, customer, customers, isAdmin, liveNow, performance, recentLogins, totals } from "@/lib/admin";
import { handle } from "@/lib/api";
import { SESSION_COOKIE, createUser, ctxFor, currentUser, startSession, userById } from "@/lib/auth";
import { many, one, pool } from "@/lib/db";
import { createApiToken, resolveBearer } from "@/lib/oauth";
import { recordProblem } from "@/lib/problems";
import { createJourney } from "@/lib/services/journeys";
import { shareJourney, sharedView } from "@/lib/services/sharing";

const OWNER = `owner-${Date.now()}@gmail.com`, SITE = "http://localhost:3100", AUTH = "https://auth.example/db/auth";
/** Stands in for Neon Auth: remembers what it was asked and accepts one code. */
let sent: string[] = [], reply: { status: number; body: object } | undefined;
const neon = async (url: string, init: RequestInit) => {
  const body = JSON.parse(init.body as string);
  expect(new Headers(init.headers).get("origin")).toBe(SITE);
  if (reply) return Response.json(reply.body, { status: reply.status });
  if (url === `${AUTH}/email-otp/send-verification-otp`) { expect(body.type).toBe("sign-in"); sent.push(body.email); return Response.json({ success: true }); }
  if (url === `${AUTH}/sign-in/email-otp`) return body.otp === "123456" && body.email === OWNER ? Response.json({ token: "t", user: { email: OWNER, emailVerified: true } }) : Response.json({ code: "INVALID_OTP" }, { status: 400 });
  throw new Error(`unexpected request to ${url}`);
};
const post = (run: typeof login, path: string, form: Record<string, string>, headers: Record<string, string> = {}) =>
  run(new NextRequest(`${SITE}/admin/${path}`, { method: "POST", headers: { "x-forwarded-for": randomUUID(), origin: SITE, ...headers }, body: new URLSearchParams(form) }));
const ask = (email: string, h?: Record<string, string>) => post(requestCode, "code", { email }, h).then((r) => r.headers.get("location"));
async function enter(code: string, h?: Record<string, string>) {
  const res = await post(login, "login", { code }, h), session = res.cookies.get(ADMIN_COOKIE)?.value;
  jar.delete(ADMIN_COOKIE); if (session) jar.set(ADMIN_COOKIE, session);
  return { to: res.headers.get("location"), session };
}

beforeAll(async () => {
  vi.stubEnv("ADMIN_EMAIL", OWNER.toUpperCase()); vi.stubEnv("NEON_AUTH_BASE_URL", `${AUTH}/`); vi.stubEnv("APP_URL", SITE); vi.stubGlobal("fetch", neon);
  await many(`DELETE FROM rate_limits WHERE key LIKE 'admin-%'`);
});
beforeEach(() => { jar.clear(); sent = []; reply = undefined; });
afterAll(async () => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); await pool().end(); });

describe("admin sign-in", () => {
  it("emails the owner a code, opens their own account with admin access, and logging out ends both", async () => {
    expect(await ask(` ${OWNER.toUpperCase()} `)).toBe(`${SITE}/admin/sign-in?step=code`); expect(sent).toEqual([OWNER]);
    const r = await enter("123 456");
    expect(r.to).toBe(`${SITE}/admin`); expect(await isAdmin()).toBe(true);
    const me = (await currentUser())!; expect(me).toMatchObject({ email: OWNER, sandbox_expires_at: null }); expect(me.workspace_id).toBeTruthy();
    const old = jar.get(ADMIN_COOKIE)!, oldUser = jar.get(SESSION_COOKIE)!;
    expect((await call("POST", "auth/logout")).status).toBe(200);
    jar.set(ADMIN_COOKIE, old); jar.set(SESSION_COOKIE, oldUser); expect(await isAdmin()).toBe(false); expect(await currentUser()).toBeNull();
    await enter("123456"); expect((await currentUser())!.id).toBe(me.id); // the same account every time
  });
  it("lets nobody register the owner's address with a password", async () => {
    const r = await call("POST", "auth/register", { name: "Thief", email: OWNER.toUpperCase(), password: "long-enough-pw" });
    expect(r.status).toBe(409); expect(jar.has(SESSION_COOKIE)).toBe(false);
  });
  it("sends nothing to any other address and gives the same answer", async () => {
    for (const e of ["someone@gmail.com", `${OWNER}.evil.com`, `x${OWNER}`, ""]) expect(await ask(e)).toBe(`${SITE}/admin/sign-in?step=code`);
    expect(sent).toEqual([]);
  });
  it.each(["000000", "12345", "abcdef", ""])("refuses the code %j", async (code) => {
    expect(await enter(code)).toEqual({ to: `${SITE}/admin/sign-in?step=code&error=code`, session: undefined }); expect(await isAdmin()).toBe(false);
  });
  it.each<[string, object]>([["another person", { email: "someone@gmail.com", emailVerified: true }], ["an unverified email", { email: OWNER, emailVerified: false }]])("refuses a reply about %s", async (_, user) => {
    reply = { status: 200, body: { user } }; expect((await enter("123456")).session).toBeUndefined();
  });
  it("says so when the code service is down, and lets nobody in", async () => {
    const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
    reply = { status: 503, body: {} };
    expect(await ask(OWNER)).toBe(`${SITE}/admin/sign-in?error=failed`);
    expect(await enter("123456")).toEqual({ to: `${SITE}/admin/sign-in?step=code&error=failed`, session: undefined });
    quiet.mockRestore();
  });
  it("stops repeated guessing, even once the right code is used", async () => {
    const h = { "x-forwarded-for": randomUUID() };
    for (let i = 0; i < 10; i++) await enter("000000", h);
    expect(await enter("123456", h)).toEqual({ to: `${SITE}/admin/sign-in?step=code&error=limit`, session: undefined });
  });
  it("stops repeated code requests", async () => {
    const h = { "x-forwarded-for": randomUUID() };
    for (let i = 0; i < 5; i++) await ask(OWNER, h);
    expect(await ask(OWNER, h)).toBe(`${SITE}/admin/sign-in?error=limit`); expect(sent).toHaveLength(5);
  });
  it("refuses forms posted from another site", async () => {
    expect(await ask(OWNER, { origin: "https://evil.example" })).toBe(`${SITE}/admin/sign-in?error=failed`); expect(sent).toEqual([]);
    expect((await enter("123456", { origin: "https://evil.example" })).session).toBeUndefined();
  });
  it("ignores a made-up cookie and a normal DayZero login", async () => {
    jar.set(ADMIN_COOKIE, "guess"); expect(await isAdmin()).toBe(false);
    jar.clear();
    await startSession(await createUser({ name: "Impostor", email: `o-${Date.now()}@example.com`, password: "long-enough-pw" }), "login");
    expect(await isAdmin()).toBe(false);
  });
  it("stays closed when it is not configured", async () => {
    await enter("123456"); expect(await isAdmin()).toBe(true);
    vi.stubEnv("ADMIN_EMAIL", ""); expect(await isAdmin()).toBe(false); expect(await ask("")).toBe(`${SITE}/admin/sign-in`); vi.stubEnv("ADMIN_EMAIL", OWNER);
  });
});

const call = (method: string, path: string, body?: object) => handle(new Request(`${SITE}/api/${path}`, { method, headers: { host: "localhost:3100", origin: SITE, "x-forwarded-for": randomUUID() }, body: body && JSON.stringify(body) }), path);
const make = async (name: string) => { const email = `${name.toLowerCase()}-${randomUUID().slice(0, 8)}@example.com`; return { id: await createUser({ name, email, password: "long-enough-pw" }), email }; };

describe("live sessions, logins and performance", () => {
  const live = async (id: string) => (await liveNow()).find((v) => v.id === id);
  it("shows a visitor, then who they are after logging in, then nobody once the tab goes quiet", async () => {
    const id = randomUUID(), pulse = (b: object) => call("POST", "pulse", { id, ...b });
    expect((await pulse({ page: "Home", load_ms: 840 })).status).toBe(204);
    expect(await live(id)).toMatchObject({ page: "Home", email: null, demo: false });
    const u = await make("Meera"); await startSession(u.id, "signup"); await pulse({ page: "Workspace" });
    expect(await live(id)).toMatchObject({ page: "Workspace", name: "Meera", email: u.email, customer_id: u.id });
    expect((await recentLogins(1))[0]).toMatchObject({ kind: "signup", email: u.email }); expect(await recentLogins(5, { kind: "demo", userId: u.id })).toEqual([]);
    expect((await totals()).logins_today).toBeGreaterThan(0);
    const p = await performance(), today = p.days[29];
    expect(p.days).toHaveLength(30); expect(today.visits).toBeGreaterThan(0); expect(today.signups).toBeGreaterThan(0); expect(today.day).toBe(new Date(Date.now() + 5.5 * 36e5).toISOString().slice(0, 10));
    expect(p.speed.find((s) => s.page === "Home")!.loads).toBeGreaterThan(0); expect(p.use.active_week).toBeGreaterThan(0); expect(p.use.bytes).toBeGreaterThan(0);
    await many(`UPDATE visits SET last_seen_at = now() - interval '5 minutes' WHERE id = $1`, [id]); expect(await live(id)).toBeUndefined();
  });
  it("rejects a full address or a bad id, so share links can't be recorded", async () => {
    for (const b of [{ id: randomUUID(), page: "/share/secret-token" }, { id: "x", page: "Home" }, { id: randomUUID(), page: "Home", load_ms: -1 }]) expect((await call("POST", "pulse", b)).status).toBe(400);
  });
  it("leaves the automated check out of the numbers", async () => {
    await call("POST", "pulse", { id: TEST_VISIT, page: "Home" }); expect(await live(TEST_VISIT)).toBeUndefined();
  });
  it("counts problems by place without keeping ids or secret links", async () => {
    await recordProblem("GET /api/journeys/4be41f88-7068-422b-95b1-2b3287e0599d/revision"); await recordProblem("POST /api/shared/abcdefghijklmnopqrstuvwxyzABCDEF");
    const places = (await performance()).problems.map((p) => p.place);
    expect(places).toContain("GET /api/journeys/:id/revision"); expect(places).toContain("POST /api/shared/:id");
  });
});

describe("managing customers", () => {
  const owner = async () => { await enter("123456"); };
  it("finds customers and shows counts, not contents", async () => {
    const u = await make("Ravi"), ctx = ctxFor((await userById(u.id))!);
    await createJourney(ctx, { title: "Secret bakery plan" }, { template: "cafe" });
    expect((await customers(u.email.toUpperCase(), 10)).map((c) => c.id)).toEqual([u.id]); expect(await customers("%", 10)).toEqual([]);
    const c = (await customer(u.id))!; expect(c).toMatchObject({ journeys: 1, tasks_done: 0, documents: 0, claude: false }); expect(c.tasks).toBeGreaterThan(5);
    expect(JSON.stringify(c)).not.toContain("Secret");
  });
  it("refuses everyone who isn't the owner, and looks like nothing is there", async () => {
    const u = await make("Target"), other = await make("Nosy"); await startSession(other.id);
    for (const [m, path, b] of [["POST", "sign-out"], ["POST", "pause"], ["POST", "restore"], ["DELETE", "", { email: u.email }]] as [string, string, object?][])
      expect((await call(m, `admin/customers/${u.id}${path && `/${path}`}`, b)).status).toBe(404);
    jar.clear(); expect((await call("DELETE", `admin/customers/${u.id}`, { email: u.email })).status).toBe(401);
    expect(await userById(u.id)).toBeTruthy();
  });
  it("pausing blocks login, sessions, Claude and share links; restoring brings them back", async () => {
    const u = await make("Paused"), ctx = ctxFor((await userById(u.id))!);
    const { journey } = await createJourney(ctx, { title: "Plan" }), { link } = await shareJourney(ctx, journey.id, "plan"), token = await createApiToken(u.id, "Claude");
    await startSession(u.id); const session = jar.get(SESSION_COOKIE)!;
    await owner(); expect((await call("POST", `admin/customers/${u.id}/pause`)).status).toBe(200);
    expect((await customer(u.id))!.suspended_at).toBeTruthy(); expect(await userById((await resolveBearer(token))!.userId)).toBeUndefined(); expect(await sharedView(link.token)).toBeNull();
    const login = await call("POST", "auth/login", { email: u.email, password: "long-enough-pw" }); expect(login.status).toBe(403); expect((await login.json()).error.message).toContain("paused");
    expect((await call("POST", "auth/login", { email: u.email, password: "wrong-password" })).status).toBe(401); // paused is only said to someone with the password
    expect((await call("POST", `admin/customers/${u.id}/restore`)).status).toBe(200);
    expect(await userById(u.id)).toBeTruthy(); expect(await sharedView(link.token)).toBeTruthy();
    jar.clear(); jar.set(SESSION_COOKIE, session); expect(await currentUser()).toBeNull(); // the old login stays ended
  });
  it("deletes only when the email is typed correctly, and never the owner", async () => {
    const u = await make("Gone"); await createJourney(ctxFor((await userById(u.id))!), { title: "Plan" }); await owner();
    expect((await call("DELETE", `admin/customers/${u.id}`, { email: "wrong@example.com" })).status).toBe(400); expect(await customer(u.id)).toBeTruthy();
    expect((await call("DELETE", `admin/customers/${u.id}`, { email: u.email })).status).toBe(200); expect(await one(`SELECT 1 FROM users WHERE id = $1`, [u.id])).toBeUndefined();
    const me = (await currentUser())!; expect((await call("DELETE", `admin/customers/${me.id}`, { email: OWNER })).status).toBe(403); expect((await call("POST", `admin/customers/${me.id}/pause`)).status).toBe(403);
    expect((await call("POST", `admin/customers/${randomUUID()}/pause`)).status).toBe(404);
  });
});
