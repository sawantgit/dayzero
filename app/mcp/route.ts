import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { ctxFor, userById } from "@/lib/auth";
import { createMcpServer } from "@/lib/mcp";
import { SCOPE, resolveBearer } from "@/lib/oauth";
import { appUrl } from "@/lib/url";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Authorization, Content-Type, Accept, Mcp-Protocol-Version, Mcp-Session-Id",
  "Access-Control-Expose-Headers": "WWW-Authenticate",
};

function unauthorized(req: Request, invalid: boolean) {
  const meta = `${appUrl(req)}/.well-known/oauth-protected-resource/mcp`;
  return Response.json(
    { jsonrpc: "2.0", id: null, error: { code: -32001, message: invalid ? "This sign-in has expired or was turned off. Connect again." : "Sign in to DayZero to use this server." } },
    { status: 401, headers: { ...CORS, "WWW-Authenticate": `Bearer ${invalid ? 'error="invalid_token", ' : ""}resource_metadata="${meta}", scope="${SCOPE}"` } });
}

export async function POST(req: Request) {
  const token = /^Bearer\s+(\S+)$/i.exec(req.headers.get("authorization") ?? "")?.[1];
  if (!token) return unauthorized(req, false);
  const auth = await resolveBearer(token);
  const user = auth && (await userById(auth.userId));
  if (!user) return unauthorized(req, true);

  // Stateless: each request gets its own server, so any instance can answer it.
  const server = createMcpServer(ctxFor(user, auth.client), appUrl(req));
  const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  await server.connect(transport);
  const res = await transport.handleRequest(req);
  for (const [k, v] of Object.entries(CORS)) res.headers.set(k, v);
  return res;
}
/** No server-initiated stream and no sessions, which the spec signals with 405. Unauthenticated callers still get 401 so sign-in can start. */
export function GET(req: Request) {
  if (!req.headers.get("authorization")) return unauthorized(req, false);
  return new Response(null, { status: 405, headers: { ...CORS, Allow: "POST" } });
}
export const DELETE = GET;
export const OPTIONS = () => new Response(null, { status: 204, headers: CORS });
