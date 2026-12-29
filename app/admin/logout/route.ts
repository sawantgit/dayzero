import { NextResponse, type NextRequest } from "next/server";
import { ADMIN_COOKIE } from "@/lib/admin";
import { sha256 } from "@/lib/crypto";
import { many } from "@/lib/db";
import { appUrl } from "@/lib/url";

export async function POST(req: NextRequest) {
  const token = req.cookies.get(ADMIN_COOKIE)?.value; // SameSite=Lax, so other sites cannot send it with a post
  if (token) await many(`DELETE FROM admin_sessions WHERE token_hash = $1`, [sha256(token)]);
  const res = NextResponse.redirect(`${appUrl(req)}/admin`, 303);
  res.cookies.set(ADMIN_COOKIE, "", { path: "/admin", maxAge: 0 });
  return res;
}
