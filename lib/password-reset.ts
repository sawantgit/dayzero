import { hashPassword } from "./crypto";
import { one, tx } from "./db";
import { checkCode, sendCode } from "./email-code";
import { AppError } from "./errors";

const account = (email: string) => one<{ id: string }>(`SELECT id FROM users WHERE lower(email) = $1 AND sandbox_expires_at IS NULL AND suspended_at IS NULL`, [email]);
/** Addresses reserved for examples and tests. Mail to them can only bounce. */
const UNREACHABLE = /[@.](example|example\.(com|net|org)|test|invalid|localhost)$/;

/** Sends a code if the address has an account. The page says the same thing either way. */
export async function sendResetCode(email: string, origin: string) {
  if (!UNREACHABLE.test(email) && (await account(email))) await sendCode(email, origin);
}
/** Sets the new password and ends every browser login. Returns the account, so the person can be logged in. */
export async function resetPassword(input: { email: string; code: string; password: string }, origin: string) {
  // The code is checked first and always, so the reply does not reveal whether the address has an account.
  const right = await checkCode(input.email, input.code, origin), user = right && (await account(input.email));
  if (!user) throw new AppError("invalid_input", "That code is wrong or has expired. Check the newest email, or ask for a new code.");
  const hash = await hashPassword(input.password);
  await tx(async (db) => {
    await db.query(`UPDATE users SET password_hash = $2, email_verified_at = coalesce(email_verified_at, now()) WHERE id = $1`, [user.id, hash]);
    await db.query(`DELETE FROM sessions WHERE user_id = $1`, [user.id]);
  });
  return user.id;
}
