import { generateKeyPairSync, randomUUID, sign } from "node:crypto";
import { NextRequest } from "next/server";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const jar = new Map<string, string>();
vi.mock("next/headers", () => ({ cookies: async () => ({ get: (k: string) => (jar.has(k) ? { value: jar.get(k) } : undefined), set: (k: string, v: string) => void jar.set(k, v), delete: (k: string) => void jar.delete(k) }) }));

import { POST as callback } from "@/app/admin/callback/route";
import { GET as login } from "@/app/admin/login/route";
import { POST as logout } from "@/app/admin/logout/route";
import { ADMIN_COOKIE, STATE_COOKIE, dashboard, isAdmin } from "@/lib/admin";
import { handle } from "@/lib/api";
import { createUser, startSession } from "@/lib/auth";
import { sha256url } from "@/lib/crypto";
import { many, pool } from "@/lib/db";

const OWNER = "owner@gmail.com", CLIENT = "test-client.apps.googleusercontent.com", SITE = "http://localhost:3100";
const google = generateKeyPairSync("rsa", { modulusLength: 2048 }), stranger = generateKeyPairSync("rsa", { modulusLength: 2048 });
const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
const now = () => Math.floor(Date.now() / 1000);

type Opt = { claims?: object; head?: object; key?: typeof google; form?: Record<string, string>; cookie?: string | null };
/** Starts a sign-in, then answers the way Google would. */
async function signIn({ claims, head, key = google, form, cookie }: Opt = {}) {
  const start = await login(new Request(`${SITE}/admin/login`));
  const to = new URL(start.headers.get("location")!), state = to.searchParams.get("state")!;
  expect(to.origin).toBe("https://accounts.google.com"); expect(to.searchParams.get("nonce")).toBe(sha256url(state));
  const body = `${b64({ alg: "RS256", kid: "k1", ...head })}.${b64({ iss: "https://accounts.google.com", aud: CLIENT, sub: "1", email: OWNER, email_verified: true, nonce: sha256url(state), iat: now(), exp: now() + 3600, ...claims })}`;
  const token = `${body}.${sign("RSA-SHA256", Buffer.from(body), key.privateKey).toString("base64url")}`;
  const sent = cookie === undefined ? state : cookie;
  const res = await callback(new NextRequest(`${SITE}/admin/callback`, {
    method: "POST", headers: { "x-forwarded-for": randomUUID(), ...(sent ? { cookie: `${STATE_COOKIE}=${sent}` } : {}) }, body: new URLSearchParams({ state, id_token: token, ...form }),
  }));
  const session = res.cookies.get(ADMIN_COOKIE)?.value;
  jar.clear(); if (session) jar.set(ADMIN_COOKIE, session);
  return { to: res.headers.get("location"), session };
}

beforeAll(() => {
  vi.stubEnv("ADMIN_EMAIL", "Owner@Gmail.com"); vi.stubEnv("GOOGLE_CLIENT_ID", CLIENT); vi.stubEnv("APP_URL", SITE);
  vi.stubGlobal("fetch", async () => Response.json({ keys: [{ ...google.publicKey.export({ format: "jwk" }), kid: "k1", alg: "RS256" }] }));
});
beforeEach(() => jar.clear());
afterAll(async () => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); await pool().end(); });

describe("admin sign-in", () => {
  it("lets the owner in, and sign out ends the session", async () => {
    const r = await signIn();
    expect(r.to).toBe(`${SITE}/admin`); expect(await isAdmin()).toBe(true);
    await logout(new NextRequest(`${SITE}/admin/logout`, { method: "POST", headers: { cookie: `${ADMIN_COOKIE}=${r.session}` } }));
    expect(await isAdmin()).toBe(false);
  });
  it.each<[string, Opt, string]>([
    ["another Gmail account", { claims: { email: "someone@gmail.com" } }, "account"],
    ["a look-alike address", { claims: { email: "owner@gmail.com.evil.com" } }, "account"],
    ["an unverified email", { claims: { email_verified: false } }, "failed"],
    ["a token signed by someone else", { key: stranger }, "failed"],
    ["an unsigned token", { head: { alg: "none" } }, "failed"],
    ["a token meant for another app", { claims: { aud: "other-app" } }, "failed"],
    ["a token from another issuer", { claims: { iss: "https://evil.example" } }, "failed"],
    ["an expired token", { claims: { exp: now() - 3600 } }, "failed"],
    ["a token replayed from an earlier sign-in", { claims: { nonce: "old" } }, "failed"],
    ["a reply to a sign-in this browser never started", { cookie: null }, "expired"],
    ["a reply with someone else's state", { cookie: "different" }, "expired"],
    ["a cancelled sign-in", { form: { error: "access_denied" } }, "cancelled"],
  ])("refuses %s", async (_, opt, error) => {
    const r = await signIn(opt);
    expect(r.to).toBe(`${SITE}/admin?error=${error}`); expect(r.session).toBeUndefined(); expect(await isAdmin()).toBe(false);
  });
  it("ignores a made-up cookie and a normal DayZero login with the owner's email", async () => {
    jar.set(ADMIN_COOKIE, "guess"); expect(await isAdmin()).toBe(false);
    jar.clear();
    const id = await createUser({ name: "Impostor", email: `o-${Date.now()}@example.com`, password: "long-enough-pw" });
    await startSession(id, "login"); expect(await isAdmin()).toBe(false);
  });
  it("stays closed when it is not configured", async () => {
    await signIn(); expect(await isAdmin()).toBe(true);
    vi.stubEnv("ADMIN_EMAIL", ""); expect(await isAdmin()).toBe(false); vi.stubEnv("ADMIN_EMAIL", OWNER);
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
