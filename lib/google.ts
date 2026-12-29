import { createPublicKey, verify, type webcrypto } from "node:crypto";

/**
 * Checks a Google ID token. The only outbound request DayZero's server makes is here: it downloads
 * Google's public signing keys, and only when the owner signs in to the admin page.
 */
const KEYS_URL = "https://www.googleapis.com/oauth2/v3/certs";
type Key = webcrypto.JsonWebKey & { kid: string };
let cached: { keys: Key[]; at: number } | undefined;

async function googleKey(kid: string) {
  const known = () => cached?.keys.find((k) => k.kid === kid);
  if (!cached || Date.now() - cached.at > 3_600_000 || !known()) {
    const r = await fetch(KEYS_URL, { cache: "no-store", signal: AbortSignal.timeout(8000) });
    if (!r.ok) throw new Error(`Google keys: HTTP ${r.status}`);
    cached = { keys: ((await r.json()) as { keys: Key[] }).keys, at: Date.now() };
  }
  return known();
}

const part = (s: string) => JSON.parse(Buffer.from(s, "base64url").toString("utf8")) as Record<string, unknown>;

/** The verified email address, or null if anything about the token is wrong. */
export async function verifiedGoogleEmail(token: string, expect: { clientId: string; nonce: string }): Promise<string | null> {
  const bits = token.split(".");
  if (bits.length !== 3 || token.length > 8192) return null;
  let head: Record<string, unknown>, claims: Record<string, unknown>;
  try { head = part(bits[0]); claims = part(bits[1]); } catch { return null; }
  if (head.alg !== "RS256" || typeof head.kid !== "string") return null;
  const jwk = await googleKey(head.kid);
  if (!jwk) return null;
  if (!verify("RSA-SHA256", Buffer.from(`${bits[0]}.${bits[1]}`), createPublicKey({ key: jwk, format: "jwk" }), Buffer.from(bits[2], "base64url"))) return null;
  const now = Date.now() / 1000;
  const ok = (claims.iss === "https://accounts.google.com" || claims.iss === "accounts.google.com")
    && claims.aud === expect.clientId && claims.nonce === expect.nonce
    && typeof claims.exp === "number" && claims.exp > now - 30
    && typeof claims.iat === "number" && claims.iat < now + 300
    && claims.email_verified === true && typeof claims.email === "string";
  return ok ? (claims.email as string).toLowerCase() : null;
}
