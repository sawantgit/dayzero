import { z } from "zod";
import { clientIp, rateLimit } from "@/lib/auth";
import { SCOPE, allowedRedirect, registerClient } from "@/lib/oauth";
import { guarded, oauthError, oauthJson, preflight } from "@/lib/oauth-http";

const body = z.object({ redirect_uris: z.array(z.string().max(500)).min(1).max(10), client_name: z.string().trim().max(80).optional() });
export const POST = guarded(async (req) => {
  await rateLimit(`dcr:${clientIp(req)}`, 200, 3600); // Claude registers from shared addresses
  const p = body.safeParse(await req.json().catch(() => null));
  if (!p.success) return oauthError("invalid_client_metadata", "Send redirect_uris as a list of URLs.");
  if (!p.data.redirect_uris.every(allowedRedirect)) return oauthError("invalid_redirect_uri", "Only Claude's callback and localhost addresses are accepted.");
  const name = p.data.client_name || "Claude";
  const client_id = await registerClient(name, p.data.redirect_uris);
  return oauthJson({
    client_id, client_name: name, client_id_issued_at: Math.floor(Date.now() / 1000), redirect_uris: p.data.redirect_uris,
    grant_types: ["authorization_code", "refresh_token"], response_types: ["code"], token_endpoint_auth_method: "none", scope: SCOPE,
  }, 201);
});
export const OPTIONS = preflight;
