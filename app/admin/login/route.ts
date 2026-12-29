import { NextResponse } from "next/server";
import { STATE_COOKIE, adminConfig } from "@/lib/admin";
import { randomToken, sha256url } from "@/lib/crypto";
import { appUrl } from "@/lib/url";

export async function GET(req: Request) {
  const base = appUrl(req), config = adminConfig();
  if (!config) return NextResponse.redirect(`${base}/admin`, 303);
  const state = randomToken();
  const to = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  to.search = new URLSearchParams({
    client_id: config.clientId, redirect_uri: `${base}/admin/callback`, response_type: "id_token", response_mode: "form_post",
    scope: "openid email", state, nonce: sha256url(state), prompt: "select_account",
  }).toString();
  const res = NextResponse.redirect(to, 303);
  res.headers.set("Cache-Control", "no-store");
  // Google answers with a cross-site form post, so this one short-lived cookie has to be SameSite=None.
  res.cookies.set(STATE_COOKIE, state, { httpOnly: true, secure: true, sameSite: "none", path: "/admin", maxAge: 600 });
  return res;
}
