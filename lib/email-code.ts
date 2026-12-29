import { AppError } from "./errors";

/**
 * One-time sign-in codes for the owner's admin page, sent and checked by Neon Auth, which comes with
 * the database. This is the only place DayZero's server makes an outbound request, and only when the
 * owner signs in. Nothing about other users is sent.
 */
async function call(path: string, body: object, origin: string) {
  const r = await fetch(`${process.env.NEON_AUTH_BASE_URL!.trim().replace(/\/+$/, "")}/${path}`, {
    method: "POST", cache: "no-store", redirect: "error", signal: AbortSignal.timeout(10_000),
    headers: { "Content-Type": "application/json", Origin: origin }, body: JSON.stringify(body),
  });
  const data = (await r.json().catch(() => null)) as { code?: string; user?: { email?: string; emailVerified?: boolean } } | null;
  return { ok: r.ok, status: r.status, data };
}

export async function sendCode(email: string, origin: string) {
  const r = await call("email-otp/send-verification-otp", { email, type: "sign-in" }, origin);
  if (!r.ok) throw new Error(`sending the sign-in code failed: HTTP ${r.status} ${r.data?.code ?? ""}`);
}

/** True only if this code was sent to this address and has not been used, guessed at too often or expired. */
export async function checkCode(email: string, otp: string, origin: string) {
  const r = await call("sign-in/email-otp", { email, otp }, origin);
  if (r.status === 429) throw new AppError("rate_limited", "Too many attempts.");
  if (r.status >= 500 || r.data?.code?.includes("ORIGIN")) throw new Error(`checking the sign-in code failed: HTTP ${r.status} ${r.data?.code ?? ""}`);
  return r.ok && r.data?.user?.emailVerified === true && r.data.user.email?.toLowerCase() === email;
}
