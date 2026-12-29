import { revokeToken } from "@/lib/oauth";
import { guarded, oauthJson, preflight } from "@/lib/oauth-http";
export const POST = guarded(async (req) => {
  const token = new URLSearchParams(await req.text()).get("token");
  if (token) await revokeToken(token);
  return oauthJson({});
});
export const OPTIONS = preflight;
