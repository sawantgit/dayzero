import { type NextRequest } from "next/server";
import { adminConfig, adminForm } from "@/lib/admin";
import { clientIp, rateLimit } from "@/lib/auth";
import { sendCode } from "@/lib/email-code";
import { appUrl } from "@/lib/url";

/** Sends a code to the owner. The reply is the same for every address, so it does not reveal which one is right. */
export const POST = (req: NextRequest) => adminForm(req, "/admin/sign-in?", async (form) => {
  await rateLimit(`admin-send:${clientIp(req)}`, 5, 900);
  const config = adminConfig()!;
  if (String(form.get("email") ?? "").trim().toLowerCase() === config.email) {
    await rateLimit("admin-send:all", 12, 3600);
    await sendCode(config.email, appUrl(req));
  }
  return "/admin/sign-in?step=code";
});
