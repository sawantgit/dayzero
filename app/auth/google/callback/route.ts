import { NextResponse, type NextRequest } from "next/server";
import { adminConfig, endAdmin, grantAdmin } from "@/lib/admin";
import { clientIp, rateLimit, safeNext, startSession } from "@/lib/auth";
import { AppError } from "@/lib/errors";
import { GOOGLE_COOKIE, googleClientId, readGoogleToken } from "@/lib/google";
import { googleAccount } from "@/lib/google-account";
import { recordProblem } from "@/lib/problems";
import { timezone } from "@/lib/schemas";
import { appUrl } from "@/lib/url";

const saved = (req: NextRequest): { state?: string; next: string; tz?: string } => {
  try {
    const c = JSON.parse(req.cookies.get(GOOGLE_COOKIE)?.value ?? "{}") as { state?: string; next?: string; tz?: string };
    return { state: c.state, next: safeNext(c.next), tz: timezone.safeParse(c.tz).data };
  } catch { return { next: "/overview" }; }
};

/** Google's reply. It counts only if it carries the state this browser was given a moment ago. */
export async function POST(req: NextRequest) {
  const base = appUrl(req), clientId = googleClientId(), { state, next, tz } = saved(req), forAdmin = next === "/admin";
  const go = (path: string) => {
    const res = NextResponse.redirect(base + path, 303);
    res.headers.set("Cache-Control", "no-store");
    res.cookies.set(GOOGLE_COOKIE, "", { httpOnly: true, secure: true, sameSite: "none", path: "/auth/google", maxAge: 0 });
    return res;
  };
  const back = (error: string) => go(forAdmin ? `/admin/sign-in?error=${error}` : `/login?error=${error}${next === "/overview" ? "" : `&next=${encodeURIComponent(next)}`}`);
  if (!clientId) return go("/login");
  try {
    await rateLimit(`google:${clientIp(req)}`, 60, 900);
    const form = await req.formData();
    if (!state || form.get("state") !== state) return back("expired");
    if (form.get("error")) return back("cancelled");
    const g = await readGoogleToken(String(form.get("id_token") ?? ""), { clientId, state });
    if (!g) return back("google");
    if (forAdmin && (g.email !== adminConfig()?.email || !g.owns)) return back("account");
    const r = await googleAccount(g, tz);
    if ("error" in r) return back(r.error);
    if (forAdmin) await grantAdmin(); else await endAdmin(); // the admin pages open only when asked for
    await startSession(r.userId, r.kind, req);
    if (next !== "/overview") return go(next);
    return go(r.kind === "signup" ? "/onboarding" : r.replaced ? "/settings?google=linked" : next);
  } catch (e) {
    if (e instanceof AppError && e.code === "rate_limited") return back("limit");
    console.error("Google sign-in failed", e);
    await recordProblem("Google sign-in").catch(() => {});
    return back("google");
  }
}
/** Someone opened the address by hand, or reloaded it. */
export const GET = (req: NextRequest) => NextResponse.redirect(`${appUrl(req)}/login`, 303);
