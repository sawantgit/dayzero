import { NextResponse, type NextRequest } from "next/server";
import { clientIp, rateLimit, safeNext } from "@/lib/auth";
import { randomToken } from "@/lib/crypto";
import { GOOGLE_COOKIE, googleClientId, googleUrl } from "@/lib/google";
import { appUrl } from "@/lib/url";

/** Starts "Continue with Google". Where to go afterwards waits in a cookie, tied to this attempt. */
export async function GET(req: NextRequest) {
  const base = appUrl(req), clientId = googleClientId(), q = req.nextUrl.searchParams, next = safeNext(q.get("next"));
  const from = next === "/admin" ? "/admin/sign-in" : "/login";
  if (!clientId) return NextResponse.redirect(base + from, 303);
  try { await rateLimit(`google:${clientIp(req)}`, 30, 900); } catch { return NextResponse.redirect(`${base}${from}?error=limit`, 303); }
  const state = randomToken(), res = NextResponse.redirect(googleUrl(clientId, state, base), 303);
  res.headers.set("Cache-Control", "no-store");
  // Google answers with a form posted from its own site, which only reaches a cookie marked "none".
  res.cookies.set(GOOGLE_COOKIE, JSON.stringify({ state, next, tz: q.get("tz")?.slice(0, 64) }), { httpOnly: true, secure: true, sameSite: "none", path: "/auth/google", maxAge: 600 });
  return res;
}
