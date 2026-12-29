import { randomUUID } from "node:crypto";
import { NextRequest } from "next/server";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const jar = new Map<string, string>();
vi.mock("next/headers", () => ({ cookies: async () => ({ get: (k: string) => (jar.has(k) ? { value: jar.get(k) } : undefined), set: (k: string, v: string) => void jar.set(k, v), delete: (k: string) => void jar.delete(k) }) }));

import { POST as requestCode } from "@/app/admin/code/route";
import { POST as login } from "@/app/admin/login/route";
import { POST as logout } from "@/app/admin/logout/route";
import { ADMIN_COOKIE, dashboard, isAdmin } from "@/lib/admin";
import { handle } from "@/lib/api";
import { createUser, startSession } from "@/lib/auth";
import { many, pool } from "@/lib/db";

const OWNER = "owner@gmail.com", SITE = "http://localhost:3100", AUTH = "https://auth.example/db/auth";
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
  jar.clear(); if (session) jar.set(ADMIN_COOKIE, session);
  return { to: res.headers.get("location"), session };
}

beforeAll(async () => {
  vi.stubEnv("ADMIN_EMAIL", "Owner@Gmail.com"); vi.stubEnv("NEON_AUTH_BASE_URL", `${AUTH}/`); vi.stubEnv("APP_URL", SITE); vi.stubGlobal("fetch", neon);
  await many(`DELETE FROM rate_limits WHERE key LIKE 'admin-%'`);
});
beforeEach(() => { jar.clear(); sent = []; reply = undefined; });
afterAll(async () => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); await pool().end(); });

describe("admin sign-in", () => {
  it("emails the owner a code, lets them in with it, and sign out ends the session", async () => {
    expect(await ask(" OWNER@gmail.com ")).toBe(`${SITE}/admin?step=code`); expect(sent).toEqual([OWNER]);
    const r = await enter("123 456");
    expect(r.to).toBe(`${SITE}/admin`); expect(await isAdmin()).toBe(true);
    await logout(new NextRequest(`${SITE}/admin/logout`, { method: "POST", headers: { cookie: `${ADMIN_COOKIE}=${r.session}` } }));
    expect(await isAdmin()).toBe(false);
  });
  it("sends nothing to any other address and gives the same answer", async () => {
    for (const e of ["someone@gmail.com", "owner@gmail.com.evil.com", "owner+x@gmail.com", ""]) expect(await ask(e)).toBe(`${SITE}/admin?step=code`);
    expect(sent).toEqual([]);
  });
  it.each(["000000", "12345", "abcdef", ""])("refuses the code %j", async (code) => {
    expect(await enter(code)).toEqual({ to: `${SITE}/admin?step=code&error=code`, session: undefined }); expect(await isAdmin()).toBe(false);
  });
  it.each<[string, object]>([["another person", { email: "someone@gmail.com", emailVerified: true }], ["an unverified email", { email: OWNER, emailVerified: false }]])("refuses a reply about %s", async (_, user) => {
    reply = { status: 200, body: { user } }; expect((await enter("123456")).session).toBeUndefined();
  });
  it("says so when the code service is down, and lets nobody in", async () => {
    const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
    reply = { status: 503, body: {} };
    expect(await ask(OWNER)).toBe(`${SITE}/admin?error=failed`);
    expect(await enter("123456")).toEqual({ to: `${SITE}/admin?step=code&error=failed`, session: undefined });
    quiet.mockRestore();
  });
  it("stops repeated guessing, even once the right code is used", async () => {
    const h = { "x-forwarded-for": randomUUID() };
    for (let i = 0; i < 10; i++) await enter("000000", h);
    expect(await enter("123456", h)).toEqual({ to: `${SITE}/admin?step=code&error=limit`, session: undefined });
  });
  it("stops repeated code requests", async () => {
    const h = { "x-forwarded-for": randomUUID() };
    for (let i = 0; i < 5; i++) await ask(OWNER, h);
    expect(await ask(OWNER, h)).toBe(`${SITE}/admin?error=limit`); expect(sent).toHaveLength(5);
  });
  it("refuses forms posted from another site", async () => {
    expect(await ask(OWNER, { origin: "https://evil.example" })).toBe(`${SITE}/admin?error=failed`); expect(sent).toEqual([]);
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
    vi.stubEnv("ADMIN_EMAIL", ""); expect(await isAdmin()).toBe(false); expect(await ask("")).toBe(`${SITE}/admin`); vi.stubEnv("ADMIN_EMAIL", OWNER);
  });
});

describe("live sessions and logins", () => {
  const pulse = (body: object) => handle(new Request(`${SITE}/api/pulse`, { method: "POST", headers: { host: "localhost:3100", origin: SITE, "x-forwarded-for": randomUUID() }, body: JSON.stringify(body) }), "pulse");
  it("shows a visitor, then who they are after logging in, then nobody once the tab goes quiet", async () => {
    const id = randomUUID(), find = async () => (await dashboard()).live.find((v) => v.id === id);
    expect((await pulse({ id, page: "Home" })).status).toBe(204);
    expect(await find()).toMatchObject({ page: "Home", email: null, demo: false });
    const email = `live-${Date.now()}@example.com`;
    await startSession(await createUser({ name: "Meera", email, password: "long-enough-pw" }), "signup");
    await pulse({ id, page: "Workspace" });
    expect(await find()).toMatchObject({ page: "Workspace", name: "Meera", email });
    const d = await dashboard();
    expect(d.logins[0]).toMatchObject({ kind: "signup", email }); expect(d.accounts[0]).toMatchObject({ email, journeys: 0 }); expect(d.totals.logins_today).toBeGreaterThan(0);
    await many(`UPDATE visits SET last_seen_at = now() - interval '5 minutes' WHERE id = $1`, [id]);
    expect(await find()).toBeUndefined();
  });
  it("rejects a full address or a bad id, so share links can't be recorded", async () => {
    expect((await pulse({ id: randomUUID(), page: "/share/secret-token" })).status).toBe(400);
    expect((await pulse({ id: "x", page: "Home" })).status).toBe(400);
  });
});
