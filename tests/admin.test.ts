import { randomUUID } from "node:crypto";
import { NextRequest } from "next/server";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const jar = new Map<string, string>();
const later: Promise<unknown>[] = [];
vi.mock("next/server", async (real) => ({ ...(await real<typeof import("next/server")>()), after: (fn: () => Promise<unknown>) => void later.push(fn()) }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: (k: string) => (jar.has(k) ? { value: jar.get(k) } : undefined), set: (k: string, v: string) => void jar.set(k, v), delete: (k: string) => void jar.delete(k) }) }));

import { POST as requestCode } from "@/app/admin/code/route";
import { POST as login } from "@/app/admin/login/route";
import { ADMIN_COOKIE, TEST_VISIT, accountById, accountCounts, accountHistory, accounts, endedDemos, isAdmin, liveNow, performance, recentLogins, totals } from "@/lib/admin";
import { handle } from "@/lib/api";
import { SESSION_COOKIE, createUser, ctxFor, currentUser, startSession, userById } from "@/lib/auth";
import { many, one, pool } from "@/lib/db";
import { createApiToken, resolveBearer } from "@/lib/oauth";
import { recordProblem } from "@/lib/problems";
import { createJourney, getJourney, listJourneys } from "@/lib/services/journeys";
import { updateTask } from "@/lib/services/tasks";
import { clearDemos } from "@/lib/demo";
import { shareJourney, sharedView } from "@/lib/services/sharing";

const OWNER = `owner-${Date.now()}@gmail.com`, SITE = "http://localhost:3100", AUTH = "https://auth.example/db/auth";
/** Stands in for Neon Auth: remembers what it was asked and accepts one code. */
let sent: string[] = [], reply: { status: number; body: object } | undefined;
const inboxes = new Set([OWNER]);
const neon = async (url: string, init: RequestInit) => {
  const body = JSON.parse(init.body as string);
  expect(new Headers(init.headers).get("origin")).toBe(SITE);
  if (reply) return Response.json(reply.body, { status: reply.status });
  if (url === `${AUTH}/email-otp/send-verification-otp`) { expect(body.type).toBe("sign-in"); sent.push(body.email); return Response.json({ success: true }); }
  if (url === `${AUTH}/sign-in/email-otp`) return body.otp === "123456" && inboxes.has(body.email) ? Response.json({ token: "t", user: { email: body.email, emailVerified: true } }) : Response.json({ code: "INVALID_OTP" }, { status: 400 });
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
    expect(await live(id)).toMatchObject({ page: "Home", email: null, type: null });
    const u = await make("Meera"); await startSession(u.id, "signup"); await pulse({ page: "Workspace" });
    expect(await live(id)).toMatchObject({ page: "Workspace", name: "Meera", email: u.email, account_id: u.id, type: "customer" });
    expect((await recentLogins(1))[0]).toMatchObject({ kind: "signup", email: u.email }); expect(await recentLogins(5, { kind: "demo", userId: u.id })).toEqual([]);
    expect((await totals()).logins_today).toBeGreaterThan(0);
    const p = await performance(), today = p.days[29];
    expect(p.days).toHaveLength(30); expect(today.visits).toBeGreaterThan(0); expect(today.signups).toBeGreaterThan(0); expect(today.day).toBe(new Date(Date.now() + 5.5 * 36e5).toISOString().slice(0, 10));
    expect(p.speed.find((s) => s.page === "Home")!.loads).toBeGreaterThan(0); expect(p.use.active_week).toBeGreaterThan(0); expect(p.use.bytes).toBeGreaterThan(0);
    await many(`UPDATE visits SET last_seen_at = now() - interval '5 minutes' WHERE id = $1`, [id]); expect(await live(id)).toBeUndefined();
  });
  it("starts each day at midnight in India, whatever time zone the database uses", async () => {
    const before = (await performance()).days, day = before[28].day;
    for (const time of ["00:30", "23:30"]) await many(`INSERT INTO visits (id, page, started_at) VALUES ($1, 'Home', $2)`, [randomUUID(), `${day}T${time}:00+05:30`]);
    const after = (await performance()).days;
    expect(after.map((d, i) => d.visits - before[i].visits)).toEqual(after.map((_, i) => (i === 28 ? 2 : 0)));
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

describe("password reset", () => {
  const forgot = async (email: string) => { const r = await call("POST", "auth/forgot", { email }); await Promise.all(later.splice(0)); return r; };
  const person = async (name: string) => { const u = await make(name), email = `${randomUUID().slice(0, 8)}@gmail.com`; await many(`UPDATE users SET email = $2 WHERE id = $1`, [u.id, email]); inboxes.add(email); return { id: u.id, email }; };
  it("emails a code, sets the new password, ends other logins and logs the person in", async () => {
    const u = await person("Forgetful"); await startSession(u.id, "login"); const old = jar.get(SESSION_COOKIE)!; jar.clear();
    expect((await forgot(` ${u.email.toUpperCase()} `)).status).toBe(200); expect(sent).toEqual([u.email]);
    expect((await call("POST", "auth/reset", { email: u.email, code: "123 456", password: "a-brand-new-one" })).status).toBe(200);
    expect((await currentUser())!.id).toBe(u.id); expect((await recentLogins(1, { userId: u.id }))[0].kind).toBe("reset"); expect(await isAdmin()).toBe(false);
    jar.set(SESSION_COOKIE, old); expect(await currentUser()).toBeNull();
    expect((await call("POST", "auth/login", { email: u.email, password: "long-enough-pw" })).status).toBe(401); expect((await call("POST", "auth/login", { email: u.email, password: "a-brand-new-one" })).status).toBe(200);
  });
  it("gives the same answer for an address with no account, and sends nothing", async () => {
    const paused = await person("Held"); await many(`UPDATE users SET suspended_at = now() WHERE id = $1`, [paused.id]);
    const known = await (await forgot((await person("Known")).email)).text(); sent = [];
    for (const email of [`nobody-${randomUUID()}@gmail.com`, paused.email, (await make("Example")).email]) expect(await (await forgot(email)).text()).toBe(known);
    expect(sent).toEqual([]);
  });
  it.each(["000000", "12345", ""])("refuses the code %j and keeps the old password", async (code) => {
    const u = await person("Guess"); expect((await call("POST", "auth/reset", { email: u.email, code, password: "a-brand-new-one" })).status).toBe(400);
    expect(jar.has(SESSION_COOKIE)).toBe(false); expect((await call("POST", "auth/login", { email: u.email, password: "long-enough-pw" })).status).toBe(200);
  });
  it("refuses a code that belongs to a paused account, a short password, and endless guessing", async () => {
    const u = await person("Paused2"), body = { email: u.email, code: "123456", password: "a-brand-new-one" };
    expect((await call("POST", "auth/reset", { ...body, password: "short" })).status).toBe(400);
    await many(`UPDATE users SET suspended_at = now() WHERE id = $1`, [u.id]); expect((await call("POST", "auth/reset", body)).status).toBe(400); await many(`UPDATE users SET suspended_at = NULL WHERE id = $1`, [u.id]);
    for (let i = 0; i < 9; i++) await call("POST", "auth/reset", { ...body, code: "000000" });
    expect((await call("POST", "auth/reset", body)).status).toBe(429); // from new addresses each time, so the limit is on the account
  });
  it("counts a problem when the email can't be sent, without telling the visitor", async () => {
    const quiet = vi.spyOn(console, "error").mockImplementation(() => {}), u = await person("Unlucky"); reply = { status: 503, body: {} };
    expect((await forgot(u.email)).status).toBe(200); expect((await performance()).problems.map((p) => p.place)).toContain("Password reset email"); quiet.mockRestore();
  });
});

describe("demos and test accounts", () => {
  const UA = "Mozilla/5.0 (Linux; Android 15) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36";
  const openDemo = async () => {
    const r = await handle(new Request(`${SITE}/api/auth/demo`, { method: "POST", headers: { host: "localhost:3100", "x-forwarded-for": randomUUID(), "user-agent": UA, "x-vercel-ip-city": "R%C4%81nchi", "x-vercel-ip-country": "IN" } }), "auth/demo");
    expect(r.status).toBe(200); return (await currentUser())!;
  };
  it("opens in one step with no details, and shows where it was opened and what was done, not what was written", async () => {
    const u = await openDemo(), a = (await accountById(u.id))!;
    expect(a).toMatchObject({ type: "demo", name: `Demo ${u.id.slice(0, 6)}`, email: null, device: "Chrome on Android", place: "Rānchi, India", changes: 0, tasks: 29, tasks_done: 11, browsers: 1 });
    const { tasks } = await getJourney(ctxFor(u), (await listJourneys(ctxFor(u), ""))[0].id); await updateTask(ctxFor(u), tasks.find((t) => t.state === "ready")!.id, { status: "completed", title: "My private idea" });
    const h = await accountHistory(u.id); expect(h.actions.map((x) => x.kind)).toEqual(["task_completed"]); expect(h.logins).toMatchObject([{ kind: "demo", type: "demo" }]); expect(JSON.stringify([h, await accountById(u.id)])).not.toContain("private idea");
    expect((await accounts("", 5, "demo")).map((x) => x.id)).toContain(u.id); expect((await accounts(u.id.slice(0, 6), 5)).map((x) => x.id)).toContain(u.id);
  });
  it("leaves a record when it ends, and deletes everything else", async () => {
    const u = await openDemo(); await many(`UPDATE users SET sandbox_expires_at = now() - interval '1 minute' WHERE id = $1`, [u.id]); await clearDemos();
    expect(await one(`SELECT 1 FROM users WHERE id = $1`, [u.id])).toBeUndefined();
    expect((await endedDemos(200)).find((d) => d.id === u.id)).toMatchObject({ name: `Demo ${u.id.slice(0, 6)}`, device: "Chrome on Android", place: "Rānchi, India", changes: 0, tasks: 29, tasks_done: 11, documents: 1, claude: false });
  });
  it("lists test accounts but leaves them out of the totals", async () => {
    const before = await totals(), n = await accountCounts(), id = await createUser({ name: "Robot", email: `${randomUUID()}@test.example`, password: "long-enough-pw" }); await startSession(id, "signup");
    expect((await accountCounts()).test).toBe(Number(n.test) + 1); expect((await accounts("", 5, "test"))[0]).toMatchObject({ id, type: "test" }); expect((await recentLogins(1))[0]).toMatchObject({ type: "test", account_id: id }); expect(await totals()).toEqual(before);
  });
  it("lets the owner delete a demo without typing an email, but not a real account", async () => {
    const d = await openDemo(); await enter("123456"); expect((await call("DELETE", `admin/accounts/${d.id}`, {})).status).toBe(200); expect(await userById(d.id)).toBeUndefined();
    const u = await make("Kept"); expect((await call("DELETE", `admin/accounts/${u.id}`, {})).status).toBe(400); expect(await userById(u.id)).toBeTruthy();
  });
  it("opening a demo ends admin access in that browser", async () => { await enter("123456"); expect(await isAdmin()).toBe(true); await openDemo(); expect(await isAdmin()).toBe(false); });
});

describe("managing customers", () => {
  const owner = async () => { await enter("123456"); };
  it("finds customers and shows counts, not contents", async () => {
    const u = await make("Ravi"), ctx = ctxFor((await userById(u.id))!);
    await createJourney(ctx, { title: "Secret bakery plan" }, { template: "cafe" });
    expect((await accounts(u.email.toUpperCase(), 10)).map((c) => c.id)).toEqual([u.id]); expect(await accounts("%", 10)).toEqual([]);
    const c = (await accountById(u.id))!; expect(c).toMatchObject({ journeys: 1, tasks_done: 0, documents: 0, claude: false }); expect(c.tasks).toBeGreaterThan(5);
    expect(JSON.stringify(c)).not.toContain("Secret");
  });
  it("refuses everyone who isn't the owner, and looks like nothing is there", async () => {
    const u = await make("Target"), other = await make("Nosy"); await startSession(other.id);
    for (const [m, path, b] of [["POST", "sign-out"], ["POST", "pause"], ["POST", "restore"], ["DELETE", "", { email: u.email }]] as [string, string, object?][])
      expect((await call(m, `admin/accounts/${u.id}${path && `/${path}`}`, b)).status).toBe(404);
    jar.clear(); expect((await call("DELETE", `admin/accounts/${u.id}`, { email: u.email })).status).toBe(401);
    expect(await userById(u.id)).toBeTruthy();
  });
  it("pausing blocks login, sessions, Claude and share links; restoring brings them back", async () => {
    const u = await make("Paused"), ctx = ctxFor((await userById(u.id))!);
    const { journey } = await createJourney(ctx, { title: "Plan" }), { link } = await shareJourney(ctx, journey.id, "plan"), token = await createApiToken(u.id, "Claude");
    await startSession(u.id); const session = jar.get(SESSION_COOKIE)!;
    await owner(); expect((await call("POST", `admin/accounts/${u.id}/pause`)).status).toBe(200);
    expect((await accountById(u.id))!.suspended_at).toBeTruthy(); expect(await userById((await resolveBearer(token))!.userId)).toBeUndefined(); expect(await sharedView(link.token)).toBeNull();
    const login = await call("POST", "auth/login", { email: u.email, password: "long-enough-pw" }); expect(login.status).toBe(403); expect((await login.json()).error.message).toContain("paused");
    expect((await call("POST", "auth/login", { email: u.email, password: "wrong-password" })).status).toBe(401); // paused is only said to someone with the password
    expect((await call("POST", `admin/accounts/${u.id}/restore`)).status).toBe(200);
    expect(await userById(u.id)).toBeTruthy(); expect(await sharedView(link.token)).toBeTruthy();
    jar.clear(); jar.set(SESSION_COOKIE, session); expect(await currentUser()).toBeNull(); // the old login stays ended
  });
  it("deletes only when the email is typed correctly, and never the owner", async () => {
    const u = await make("Gone"); await createJourney(ctxFor((await userById(u.id))!), { title: "Plan" }); await owner();
    expect((await call("DELETE", `admin/accounts/${u.id}`, { email: "wrong@example.com" })).status).toBe(400); expect(await accountById(u.id)).toBeTruthy();
    expect((await call("DELETE", `admin/accounts/${u.id}`, { email: u.email })).status).toBe(200); expect(await one(`SELECT 1 FROM users WHERE id = $1`, [u.id])).toBeUndefined();
    const me = (await currentUser())!; expect((await call("DELETE", `admin/accounts/${me.id}`, { email: OWNER })).status).toBe(403); expect((await call("POST", `admin/accounts/${me.id}/pause`)).status).toBe(403);
    expect((await call("POST", `admin/accounts/${randomUUID()}/pause`)).status).toBe(404);
  });
});
