import { AppError } from "./errors";
export const OAUTH_CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "GET, POST, OPTIONS", "Access-Control-Allow-Headers": "Content-Type, Authorization, Mcp-Protocol-Version" };
export const oauthJson = (body: unknown, status = 200) => Response.json(body, { status, headers: { ...OAUTH_CORS, "Cache-Control": "no-store" } });
export const oauthError = (error: string, description: string, status = 400) => oauthJson({ error, error_description: description }, status);
export const preflight = () => new Response(null, { status: 204, headers: OAUTH_CORS });
export const guarded = (fn: (req: Request) => Promise<Response>) => async (req: Request) => {
  try { return await fn(req); } catch (e) {
    if (e instanceof AppError && e.code === "rate_limited") return oauthError("temporarily_unavailable", e.message, 429);
    console.error("oauth endpoint failed", e);
    return oauthError("server_error", "Try again in a moment.", 500);
  }
};
