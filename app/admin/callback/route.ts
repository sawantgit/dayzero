import { NextResponse, type NextRequest } from "next/server";
import { ADMIN_COOKIE, ADMIN_HOURS, STATE_COOKIE, adminConfig } from "@/lib/admin";
import { clientIp, rateLimit } from "@/lib/auth";
import { randomToken, sha256, sha256url } from "@/lib/crypto";
import { many } from "@/lib/db";
import { verifiedGoogleEmail } from "@/lib/google";
import { appUrl } from "@/lib/url";

export async function POST(req: NextRequest) {
  const base = appUrl(req), config = adminConfig();
  const done = (error?: string) => {
    const res = NextResponse.redirect(`${base}/admin${error ? `?error=${error}` : ""}`, 303);
    res.headers.set("Cache-Control", "no-store");
    res.cookies.set(STATE_COOKIE, "", { httpOnly: true, secure: true, sameSite: "none", path: "/admin", maxAge: 0 });
    return res;
  };
  if (!config) return done();
  try {
    await rateLimit(`admin:${clientIp(req)}`, 20, 900);
    const form = await req.formData();
    const state = req.cookies.get(STATE_COOKIE)?.value;
    if (!state || form.get("state") !== state) return done("expired");
    if (form.get("error")) return done("cancelled");
    const email = await verifiedGoogleEmail(String(form.get("id_token") ?? ""), { clientId: config.clientId, nonce: sha256url(state) });
    if (!email) return done("failed");
    if (email !== config.email) return done("account");
    const token = randomToken();
    await many(`WITH old AS (DELETE FROM admin_sessions WHERE expires_at < now()) INSERT INTO admin_sessions (token_hash, expires_at) VALUES ($1, now() + $2 * interval '1 hour')`, [sha256(token), ADMIN_HOURS]);
    const res = done();
    res.cookies.set(ADMIN_COOKIE, token, { httpOnly: true, sameSite: "lax", path: "/admin", maxAge: ADMIN_HOURS * 3600, secure: process.env.NODE_ENV === "production" && process.env.INSECURE_COOKIES !== "1" });
    return res;
  } catch (e) {
    console.error("admin sign-in failed", e);
    return done("failed");
  }
}
