import { createSign, generateKeyPairSync, randomUUID } from "node:crypto";
import { NextRequest } from "next/server";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const jar = new Map<string, string>();
vi.mock("next/headers", () => ({ cookies: async () => ({ get: (k: string) => (jar.has(k) ? { value: jar.get(k) } : undefined), set: (k: string, v: string) => void jar.set(k, v), delete: (k: string) => void jar.delete(k) }) }));
vi.mock("react", async (real) => ({ ...(await real<typeof import("react")>()), cache: <T>(fn: T) => fn }));

import { POST as callback } from "@/app/auth/google/callback/route";
import { GET as start } from "@/app/auth/google/route";
import { ADMIN_COOKIE, isAdmin } from "@/lib/admin";
import { SESSION_COOKIE, authenticate, createUser, currentUser, startSession } from "@/lib/auth";
import { many, one, pool } from "@/lib/db";
import { GOOGLE_COOKIE } from "@/lib/google";
import { createApiToken, resolveBearer } from "@/lib/oauth";

const SITE = "http://localhost:3100", CLIENT = "123-abc.apps.googleusercontent.com", OWNER = `boss-${Date.now()}@gmail.com`;
const right = generateKeyPairSync("rsa", { modulusLength: 2048 }), wrong = generateKeyPairSync("rsa", { modulusLength: 2048 });
const asked: string[] = [];
const enc = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
const sign = (claims: object, key = right.privateKey, head: object = { alg: "RS256", kid: "k1" }) => { const body = `${enc(head)}.${enc(claims)}`; return `${body}.${createSign("RSA-SHA256").update(body).sign(key).toString("base64url")}`; };
const person = (name = "Asha Rao", email = `g-${randomUUID().slice(0, 8)}@gmail.com`) => ({ sub: randomUUID(), email, name, email_verified: true });

/** Goes to Google and comes back. `change` spoils the token, `form` the reply. */
async function google(who: object, o: { next?: string; tz?: string; change?: object; key?: typeof right.privateKey; head?: object; form?: Record<string, string>; cookie?: string } = {}) {
  const q = new URLSearchParams({ ...(o.next && { next: o.next }), ...(o.tz && { tz: o.tz }) });
  const out = await start(new NextRequest(`${SITE}/auth/google?${q}`, { headers: { "x-forwarded-for": randomUUID() } }));
  const to = new URL(out.headers.get("location")!), now = Math.floor(Date.now() / 1000), cookie = o.cookie ?? out.cookies.get(GOOGLE_COOKIE)!.value;
  const id_token = sign({ iss: "https://accounts.google.com", aud: CLIENT, nonce: to.searchParams.get("nonce"), iat: now, exp: now + 3600, ...who, ...o.change }, o.key, o.head);
  const res = await callback(new NextRequest(`${SITE}/auth/google/callback`, { method: "POST", headers: { origin: "https://accounts.google.com", "x-forwarded-for": randomUUID(), cookie: `${GOOGLE_COOKIE}=${encodeURIComponent(cookie)}` }, body: new URLSearchParams({ state: to.searchParams.get("state")!, id_token, ...o.form }) }));
  expect(res.status).toBe(303); expect(res.cookies.get(GOOGLE_COOKIE)?.value).toBe("");
  return res.headers.get("location")!.replace(SITE, "");
}

beforeAll(() => {
  vi.stubEnv("GOOGLE_CLIENT_ID", CLIENT); vi.stubEnv("ADMIN_EMAIL", OWNER); vi.stubEnv("NEON_AUTH_BASE_URL", "https://auth.example/auth"); vi.stubEnv("APP_URL", SITE);
  vi.stubGlobal("fetch", async (url: string) => { asked.push(url); return Response.json({ keys: [{ ...right.publicKey.export({ format: "jwk" }), kid: "k1", alg: "RS256" }] }); });
});
beforeEach(() => jar.clear());
afterAll(async () => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); await pool().end(); });

describe("continue with Google", () => {
  it("asks Google for the name and email only, and sends the reply to one fixed address", async () => {
    const r = await start(new NextRequest(`${SITE}/auth/google?next=/journeys`)), to = new URL(r.headers.get("location")!), q = Object.fromEntries(to.searchParams);
    expect(to.origin + to.pathname).toBe("https://accounts.google.com/o/oauth2/v2/auth");
    expect(q).toMatchObject({ client_id: CLIENT, redirect_uri: `${SITE}/auth/google/callback`, scope: "openid email profile", response_type: "id_token", response_mode: "form_post" });
    expect(r.cookies.get(GOOGLE_COOKIE)).toMatchObject({ httpOnly: true, secure: true, sameSite: "none", path: "/auth/google" });
  });
  it("makes an account the first time and opens the same one after that, even if the email changed", async () => {
    const p = person();
    expect(await google(p, { tz: "Asia/Dubai" })).toBe("/onboarding");
    const me = (await currentUser())!; expect(me).toMatchObject({ email: p.email, name: "Asha Rao", timezone: "Asia/Dubai", sandbox_expires_at: null }); expect(me.workspace_id).toBeTruthy();
    jar.clear(); expect(await google({ ...p, email: `new-${p.email}` })).toBe("/overview"); expect((await currentUser())!.id).toBe(me.id);
    expect(await many(`SELECT kind FROM logins WHERE user_id = $1 ORDER BY id`, [me.id])).toEqual([{ kind: "signup" }, { kind: "login" }]);
    expect(await isAdmin()).toBe(false);
  });
  it("returns to the page that asked, and never to another site", async () => {
    const p = person(); expect(await google(p, { next: "/oauth/authorize?client_id=abc&state=x" })).toBe("/oauth/authorize?client_id=abc&state=x");
    expect(await google(p, { next: "https://evil.example" })).toBe("/overview"); expect(await google(p, { next: "//evil.example" })).toBe("/overview");
  });
  it("makes one account when the same person signs in twice at once", async () => {
    const p = person(); await Promise.all([google(p), google(p)]);
    expect(await one(`SELECT count(*)::int AS n FROM users WHERE email = $1`, [p.email])).toEqual({ n: 1 });
  });
  it("gives an unconfirmed account to the person Google vouches for, and shuts out whoever made it", async () => {
    const p = person(), id = await createUser({ name: "Someone else", email: p.email, password: "known-to-another" });
    await startSession(id); const old = jar.get(SESSION_COOKIE)!, token = await createApiToken(id, "Old app"); expect(await resolveBearer(token)).toBeTruthy(); jar.clear();
    expect(await google(p)).toBe("/settings?google=linked"); expect((await currentUser())!.id).toBe(id);
    await expect(authenticate(p.email, "known-to-another")).rejects.toThrow("don't match"); expect(await resolveBearer(token)).toBeFalsy();
    jar.set(SESSION_COOKIE, old); expect(await currentUser()).toBeNull();
  });
  it("links a confirmed account and leaves its password and connections alone", async () => {
    const p = person(), id = await createUser({ name: "Asha", email: p.email, password: "long-enough-pw" });
    await many(`UPDATE users SET email_verified_at = now() WHERE id = $1`, [id]); const token = await createApiToken(id, "Claude");
    expect(await google(p)).toBe("/overview"); expect((await currentUser())!.id).toBe(id);
    expect(await authenticate(p.email, "long-enough-pw")).toBe(id); expect(await resolveBearer(token)).toBeTruthy();
  });
  it("keeps out a paused account, a second Google account and an address Google doesn't run", async () => {
    const p = person(); await google(p); const id = (await currentUser())!.id; jar.clear();
    expect(await google({ ...p, sub: "another" })).toBe("/login?error=other");
    await many(`UPDATE users SET suspended_at = now() WHERE id = $1`, [id]); expect(await google(p)).toBe("/login?error=paused");
    const q = person("Ravi", `r-${randomUUID().slice(0, 8)}@company.example`); await createUser({ name: "Ravi", email: q.email, password: "long-enough-pw" });
    expect(await google(q)).toBe("/login?error=password"); expect(await currentUser()).toBeNull();
    expect(await google(q, { change: { hd: "company.example" } })).toBe("/settings?google=linked");
  });
  it("refuses a token that is forged, old, for another site or not for this attempt", async () => {
    const p = person(), past = Date.now() / 1000 - 60;
    for (const change of [{ aud: "other.apps.googleusercontent.com" }, { iss: "https://evil.example" }, { nonce: "x" }, { exp: past }, { email_verified: false }, { email_verified: "true" }, { sub: "" }]) expect(await google(p, { change })).toBe("/login?error=google");
    expect(await google(p, { key: wrong.privateKey })).toBe("/login?error=google"); expect(await google(p, { head: { alg: "none", kid: "k1" } })).toBe("/login?error=google");
    expect(await google(p, { form: { id_token: "a.b.c" } })).toBe("/login?error=google"); expect(await google(p, { form: { id_token: "" } })).toBe("/login?error=google");
    expect(await google(p, { form: { state: "x" } })).toBe("/login?error=expired"); expect(await google(p, { cookie: "" })).toBe("/login?error=expired"); expect(await google(p, { cookie: "{}" })).toBe("/login?error=expired");
    expect(await google(p, { form: { error: "access_denied" }, next: "/journeys" })).toBe("/login?error=cancelled&next=%2Fjourneys");
    expect(await currentUser()).toBeNull(); expect(await one(`SELECT 1 FROM users WHERE email = $1`, [p.email])).toBeFalsy();
  });
  it("opens the admin pages for the owner only, and only when started there", async () => {
    const boss = person("Boss", OWNER);
    expect(await google(person(), { next: "/admin" })).toBe("/admin/sign-in?error=account"); expect(jar.size).toBe(0);
    expect(await google(boss, { next: "/admin" })).toBe("/admin"); expect(await isAdmin()).toBe(true); const id = (await currentUser())!.id;
    expect(await google(boss)).toBe("/overview"); expect(jar.has(ADMIN_COOKIE)).toBe(false); expect(await isAdmin()).toBe(false); expect((await currentUser())!.id).toBe(id);
  });
  it("downloads Google's public keys and nothing else, and not on every sign-in", () => {
    expect(new Set(asked)).toEqual(new Set(["https://www.googleapis.com/oauth2/v3/certs"])); expect(asked.length).toBe(1);
  });
  it("is off without a client ID", async () => {
    vi.stubEnv("GOOGLE_CLIENT_ID", "");
    expect((await start(new NextRequest(`${SITE}/auth/google`))).headers.get("location")).toBe(`${SITE}/login`);
    expect((await callback(new NextRequest(`${SITE}/auth/google/callback`, { method: "POST" }))).headers.get("location")).toBe(`${SITE}/login`);
    vi.stubEnv("GOOGLE_CLIENT_ID", CLIENT);
  });
});
