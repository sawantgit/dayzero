import { type NextRequest } from "next/server";
import { adminConfig, adminForm, grantAdmin, ownerAccount } from "@/lib/admin";
import { clientIp, rateLimit, startSession } from "@/lib/auth";
import { many } from "@/lib/db";
import { checkCode } from "@/lib/email-code";
import { appUrl } from "@/lib/url";

export const POST = (req: NextRequest) => adminForm(req, "/admin/sign-in?step=code&", async (form) => {
  await rateLimit(`admin-check:${clientIp(req)}`, 10, 900);
  const { email } = adminConfig()!;
  const code = String(form.get("code") ?? "").replace(/\s/g, "");
  // The code is always checked against ADMIN_EMAIL, whatever address was typed.
  if (!/^\d{6}$/.test(code) || !(await checkCode(email, code, appUrl(req)))) return "/admin/sign-in?step=code&error=code";
  await grantAdmin();
  const id = await ownerAccount(email);
  await many(`UPDATE users SET email_verified_at = coalesce(email_verified_at, now()) WHERE id = $1`, [id]);
  await startSession(id, "login", req); // the same code opens the owner's own workspace
  return "/admin";
});
