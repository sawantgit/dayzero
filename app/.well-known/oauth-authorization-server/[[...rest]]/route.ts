import { serverMetadata } from "@/lib/oauth";
import { oauthJson, preflight } from "@/lib/oauth-http";
export const dynamic = "force-dynamic";
export const GET = (req: Request) => oauthJson(serverMetadata(req));
export const OPTIONS = preflight;
