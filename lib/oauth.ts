import { many, one, tx, type Db } from "./db";
import { randomToken, sha256, sha256url } from "./crypto";
import { appUrl } from "./url";

/** A small OAuth 2.1 authorization server for the MCP endpoint: public clients, PKCE S256, rotating refresh tokens. */
export const SCOPE = "journeys";
const ACCESS_SECONDS = 3600;
const REFRESH_DAYS = 60;
const REUSE_GRACE_SECONDS = 60;

const HOSTED_CALLBACKS = new Set(["https://claude.ai/api/mcp/auth_callback", "https://claude.com/api/mcp/auth_callback"]);
const loopback = (uri: string) => {
  try {
    const u = new URL(uri);
    return u.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(u.hostname) && !u.username && !u.hash ? u : null;
  } catch { return null; }
};
/** Only Claude's hosted callback and apps running on the person's own computer may receive a code. */
export const allowedRedirect = (uri: string) => HOSTED_CALLBACKS.has(uri) || !!loopback(uri);
/** Loopback redirects match on any port (RFC 8252 section 7.3). Everything else matches exactly. */
export function redirectMatches(registered: string[], uri: string) {
  if (registered.includes(uri)) return true;
  const u = loopback(uri);
  return !!u && registered.some((r) => { const x = loopback(r); return !!x && x.hostname === u.hostname && x.pathname === u.pathname && x.search === u.search; });
}

export const mcpUrl = (req?: Request) => `${appUrl(req)}/mcp`;
export const resourceMetadata = (req: Request) => ({
  resource: mcpUrl(req), authorization_servers: [appUrl(req)], scopes_supported: [SCOPE], bearer_methods_supported: ["header"], resource_name: "DayZero",
});
export const serverMetadata = (req: Request) => {
  const o = appUrl(req);
  return {
    issuer: o, authorization_endpoint: `${o}/oauth/authorize`, token_endpoint: `${o}/oauth/token`, registration_endpoint: `${o}/oauth/register`, revocation_endpoint: `${o}/oauth/revoke`,
    response_types_supported: ["code"], grant_types_supported: ["authorization_code", "refresh_token"], code_challenge_methods_supported: ["S256"],
    token_endpoint_auth_methods_supported: ["none"], revocation_endpoint_auth_methods_supported: ["none"], scopes_supported: [SCOPE], authorization_response_iss_parameter_supported: true,
  };
};

export type OAuthClient = { id: string; name: string; redirect_uris: string[] };
export const getClient = (id: string) => one<OAuthClient>(`SELECT id, name, redirect_uris FROM oauth_clients WHERE id = $1`, [id]);
export async function registerClient(name: string, redirectUris: string[]) {
  const id = randomToken("dzc_", 18);
  await many(`INSERT INTO oauth_clients (id, name, redirect_uris) VALUES ($1, $2, $3)`, [id, name, redirectUris]);
  return id;
}

export type AuthorizeParams = { client_id: string; redirect_uri: string; code_challenge: string; code_challenge_method: string; response_type: string; state?: string; resource?: string };
export async function checkAuthorize(p: Partial<AuthorizeParams>, origin: string): Promise<{ client: OAuthClient; params: AuthorizeParams } | { error: string }> {
  const client = p.client_id ? await getClient(p.client_id) : undefined;
  if (!client) return { error: "This app isn't registered with DayZero. Remove the connector in Claude and add it again." };
  if (!p.redirect_uri || !allowedRedirect(p.redirect_uri) || !redirectMatches(client.redirect_uris, p.redirect_uri)) return { error: "The return address in this request doesn't match the app that sent it." };
  if (p.response_type !== "code") return { error: "This request asks for an unsupported sign-in type." };
  if (p.code_challenge_method !== "S256" || !p.code_challenge || !/^[\w-]{43}$/.test(p.code_challenge)) return { error: "This request is missing its security code (PKCE S256)." };
  if (p.resource && ![origin, `${origin}/mcp`].includes(p.resource.replace(/\/$/, ""))) return { error: "This request is for a different service." };
  return { client, params: p as AuthorizeParams };
}

export async function issueCode(userId: string, p: AuthorizeParams) {
  const code = randomToken("dzo_");
  await many(`INSERT INTO oauth_codes (code_hash, client_id, user_id, redirect_uri, code_challenge, expires_at) VALUES ($1,$2,$3,$4,$5, now() + interval '5 minutes')`,
    [sha256(code), p.client_id, userId, p.redirect_uri, p.code_challenge]);
  return code;
}

async function issueTokens(db: Db, clientId: string, userId: string, family: string) {
  const access = randomToken("dza_"), refresh = randomToken("dzr_");
  await db.query(
    `INSERT INTO oauth_tokens (token_hash, kind, family_id, client_id, user_id, expires_at) VALUES
     ($1, 'access', $3, $4, $5, now() + $6 * interval '1 second'), ($2, 'refresh', $3, $4, $5, now() + $7 * interval '1 day')`,
    [sha256(access), sha256(refresh), family, clientId, userId, ACCESS_SECONDS, REFRESH_DAYS]);
  return { access_token: access, token_type: "Bearer", expires_in: ACCESS_SECONDS, refresh_token: refresh, scope: SCOPE };
}
type TokenResult = Awaited<ReturnType<typeof issueTokens>> | null;
const revokeFamily = (db: Db, family: string) => db.query(`UPDATE oauth_tokens SET revoked_at = now() WHERE family_id = $1 AND revoked_at IS NULL`, [family]);

/** Returns null for every kind of bad grant; the endpoint answers all of them with invalid_grant. */
export async function exchangeCode(code: string, clientId: string, redirectUri: string, verifier: string): Promise<TokenResult> {
  return tx(async (db) => {
    const c = await one<{ client_id: string; user_id: string; redirect_uri: string; code_challenge: string; used_at: Date | null; expired: boolean; family_id: string }>(
      `SELECT *, expires_at < now() AS expired FROM oauth_codes WHERE code_hash = $1 FOR UPDATE`, [sha256(code)], db);
    if (!c || c.client_id !== clientId) return null;
    if (c.used_at) { await revokeFamily(db, c.family_id); return null; } // a replayed code ends the session it created
    if (c.expired || c.redirect_uri !== redirectUri || sha256url(verifier) !== c.code_challenge) return null;
    await db.query(`UPDATE oauth_codes SET used_at = now() WHERE code_hash = $1`, [sha256(code)]);
    return issueTokens(db, clientId, c.user_id, c.family_id);
  });
}
export async function refreshTokens(token: string, clientId: string): Promise<TokenResult> {
  return tx(async (db) => {
    const t = await one<{ client_id: string; user_id: string; family_id: string; revoked_at: Date | null; expired: boolean; reused: boolean }>(
      `SELECT *, expires_at < now() AS expired, coalesce(used_at < now() - $2 * interval '1 second', false) AS reused FROM oauth_tokens WHERE token_hash = $1 AND kind = 'refresh' FOR UPDATE`, [sha256(token), REUSE_GRACE_SECONDS], db);
    if (!t || t.client_id !== clientId || t.revoked_at || t.expired) return null;
    // A rotated token coming back later means it was copied: end the whole connection. The short
    // grace period covers two parallel refreshes from the same app.
    if (t.reused) { await revokeFamily(db, t.family_id); return null; }
    await db.query(`UPDATE oauth_tokens SET used_at = coalesce(used_at, now()) WHERE token_hash = $1`, [sha256(token)]);
    return issueTokens(db, clientId, t.user_id, t.family_id);
  });
}
export async function revokeToken(token: string) {
  const t = await one<{ family_id: string }>(`SELECT family_id FROM oauth_tokens WHERE token_hash = $1`, [sha256(token)]);
  if (t) await many(`UPDATE oauth_tokens SET revoked_at = now() WHERE family_id = $1 AND revoked_at IS NULL`, [t.family_id]);
}

/** Resolves an MCP bearer token to a user, or null. */
export async function resolveBearer(token: string): Promise<{ userId: string; client: string } | null> {
  if (token.startsWith("dzp_")) {
    const r = await one<{ user_id: string }>(`UPDATE api_tokens SET last_used_at = now() WHERE token_hash = $1 RETURNING user_id`, [sha256(token)]);
    return r ? { userId: r.user_id, client: "Claude" } : null;
  }
  const r = await one<{ user_id: string; name: string }>(
    `SELECT t.user_id, c.name FROM oauth_tokens t JOIN oauth_clients c ON c.id = t.client_id WHERE t.token_hash = $1 AND t.kind = 'access' AND t.revoked_at IS NULL AND t.expires_at > now()`, [sha256(token)]);
  return r ? { userId: r.user_id, client: r.name } : null;
}

export const listConnections = (userId: string) =>
  many<{ client_id: string; name: string; connected_at: Date }>(
    `SELECT t.client_id, c.name, min(t.created_at) AS connected_at FROM oauth_tokens t JOIN oauth_clients c ON c.id = t.client_id
     WHERE t.user_id = $1 AND t.revoked_at IS NULL AND t.kind = 'refresh' AND t.expires_at > now() GROUP BY 1, 2 ORDER BY 3 DESC`, [userId]);
export const disconnect = (userId: string, clientId: string) =>
  many(`UPDATE oauth_tokens SET revoked_at = now() WHERE user_id = $1 AND client_id = $2 AND revoked_at IS NULL`, [userId, clientId]);
export const listApiTokens = (userId: string) =>
  many<{ id: string; name: string; hint: string; last_used_at: Date | null; created_at: Date }>(`SELECT id, name, hint, last_used_at, created_at FROM api_tokens WHERE user_id = $1 ORDER BY created_at DESC`, [userId]);
export async function createApiToken(userId: string, name: string) {
  const token = randomToken("dzp_");
  await many(`INSERT INTO api_tokens (user_id, name, token_hash, hint) VALUES ($1,$2,$3,$4)`, [userId, name, sha256(token), token.slice(-4)]);
  return token;
}
export const deleteApiToken = (userId: string, id: string) => many(`DELETE FROM api_tokens WHERE id = $1 AND user_id = $2`, [id, userId]);
