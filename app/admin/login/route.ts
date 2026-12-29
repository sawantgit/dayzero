import { type NextRequest } from "next/server";
import { ADMIN_COOKIE, ADMIN_HOURS, adminConfig, adminForm, ownerAccount } from "@/lib/admin";
import { clientIp, rateLimit, startSession } from "@/lib/auth";
import { randomToken, sha256 } from "@/lib/crypto";
import { many } from "@/lib/db";
import { checkCode } from "@/lib/email-code";
import { appUrl } from "@/lib/url";

export const POST = (req: NextRequest) => adminForm(req, "/admin/sign-in?step=code&", async (form, cookies) => {
  await rateLimit(`admin-check:${clientIp(req)}`, 10, 900);
  const { email } = adminConfig()!;
  const code = String(form.get("code") ?? "").replace(/\s/g, "");
  // The code is always checked against ADMIN_EMAIL, whatever address was typed.
  if (!/^\d{6}$/.test(code) || !(await checkCode(email, code, appUrl(req)))) return "/admin/sign-in?step=code&error=code";
  const token = randomToken();
  await many(`WITH old AS (DELETE FROM admin_sessions WHERE expires_at < now()) INSERT INTO admin_sessions (token_hash, expires_at) VALUES ($1, now() + $2 * interval '1 hour')`, [sha256(token), ADMIN_HOURS]);
  cookies.set(ADMIN_COOKIE, token, { httpOnly: true, sameSite: "lax", path: "/", maxAge: ADMIN_HOURS * 3600, secure: process.env.NODE_ENV === "production" && process.env.INSECURE_COOKIES !== "1" });
  await startSession(await ownerAccount(email), "login", req); // the same code opens the owner's own workspace
  return "/admin";
});
