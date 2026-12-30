import { createPublicKey, verify, type webcrypto } from "node:crypto";
import { sha256url } from "./crypto";

/**
 * "Continue with Google". Google sends the browser back with a signed ID token, so DayZero needs a
 * client ID, which is public, and no secret. The only request the server makes here is to download
 * Google's public signing keys, which it needs to check that token.
 */
const KEYS_URL = "https://www.googleapis.com/oauth2/v3/certs";
export const GOOGLE_COOKIE = "dz_google";

/** Null hides the button. */
export const googleClientId = () => {
  const id = process.env.GOOGLE_CLIENT_ID?.trim();
  return id && /^[\w-]+\.apps\.googleusercontent\.com$/.test(id) ? id : null;
};
/** Where to send the browser. The nonce is a hash of the state, so one cookie protects both. */
export const googleUrl = (clientId: string, state: string, origin: string) => `https://accounts.google.com/o/oauth2/v2/auth?${new URLSearchParams({
  client_id: clientId, redirect_uri: `${origin}/auth/google/callback`, response_type: "id_token", response_mode: "form_post",
  scope: "openid email profile", state, nonce: sha256url(state), prompt: "select_account",
})}`;

type Key = webcrypto.JsonWebKey & { kid: string };
let cached: { keys: Key[]; at: number } | undefined;
async function googleKey(kid: string) {
  const known = () => cached?.keys.find((k) => k.kid === kid), age = Date.now() - (cached?.at ?? 0);
  // An unknown key id can mean Google has new keys. Made-up ones can't cause more than one download a minute.
  if (age > 3_600_000 || (!known() && age > 60_000)) {
    const r = await fetch(KEYS_URL, { cache: "no-store", redirect: "error", signal: AbortSignal.timeout(8000) });
    if (!r.ok) throw new Error(`Google keys: HTTP ${r.status}`);
    cached = { keys: ((await r.json()) as { keys: Key[] }).keys, at: Date.now() };
  }
  return known();
}

const part = (s: string) => JSON.parse(Buffer.from(s, "base64url").toString("utf8")) as Record<string, unknown>;
/** `owns` is false when Google checked the address once but another company runs the mailbox now. */
export type GoogleUser = { id: string; email: string; name: string; owns: boolean };

/** Who signed in, or null if anything about the token is wrong. */
export async function readGoogleToken(token: string, expect: { clientId: string; state: string }): Promise<GoogleUser | null> {
  const bits = token.split(".");
  if (bits.length !== 3 || token.length > 8192) return null;
  let head: Record<string, unknown>, c: Record<string, unknown>;
  try { head = part(bits[0]); c = part(bits[1]); } catch { return null; }
  if (head?.alg !== "RS256" || typeof head.kid !== "string" || !c) return null;
  const jwk = await googleKey(head.kid);
  if (!jwk || !verify("RSA-SHA256", Buffer.from(`${bits[0]}.${bits[1]}`), createPublicKey({ key: jwk, format: "jwk" }), Buffer.from(bits[2], "base64url"))) return null;
  const now = Date.now() / 1000;
  const ok = (c.iss === "https://accounts.google.com" || c.iss === "accounts.google.com")
    && c.aud === expect.clientId && c.nonce === sha256url(expect.state)
    && typeof c.exp === "number" && c.exp > now - 30 && typeof c.iat === "number" && c.iat < now + 300
    && typeof c.sub === "string" && c.sub !== "" && c.email_verified === true && typeof c.email === "string";
  if (!ok) return null;
  const email = (c.email as string).toLowerCase();
  const name = (typeof c.name === "string" ? c.name.replace(/\s+/g, " ").trim().slice(0, 80) : "") || email.split("@")[0].slice(0, 80);
  return { id: c.sub as string, email, name, owns: email.endsWith("@gmail.com") || typeof c.hd === "string" };
}
