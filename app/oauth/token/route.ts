import { exchangeCode, refreshTokens } from "@/lib/oauth";
import { guarded, oauthError, oauthJson, preflight } from "@/lib/oauth-http";

export const POST = guarded(async (req) => {
  const f = new URLSearchParams(await req.text());
  const get = (k: string) => f.get(k) ?? "";
  const grant = get("grant_type");
  if (!get("client_id")) return oauthError("invalid_client", "client_id is required.", 401);
  if (grant === "authorization_code") {
    const t = await exchangeCode(get("code"), get("client_id"), get("redirect_uri"), get("code_verifier"));
    return t ? oauthJson(t) : oauthError("invalid_grant", "The code is wrong, expired or already used.");
  }
  if (grant === "refresh_token") {
    const t = await refreshTokens(get("refresh_token"), get("client_id"));
    return t ? oauthJson(t) : oauthError("invalid_grant", "The refresh token is no longer valid.");
  }
  return oauthError("unsupported_grant_type", "Use authorization_code or refresh_token.");
});
export const OPTIONS = preflight;
