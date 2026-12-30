import { adminConfig, ownerAccount } from "./admin";
import { createUser } from "./auth";
import { hashPassword, randomToken } from "./crypto";
import { one, tx } from "./db";
import type { GoogleUser } from "./google";

type Row = { id: string; google_id: string | null; suspended_at: Date | null; email_verified_at: Date | null };
export type GoogleResult = { userId: string; kind: "login" | "signup"; replaced?: boolean } | { error: "paused" | "other" | "password" };

/** The DayZero account for a Google one: the linked account, else the one with the same email, else a new one. */
export async function googleAccount(g: GoogleUser, timezone?: string): Promise<GoogleResult> {
  const FIELDS = `id, google_id, suspended_at, email_verified_at`;
  if (g.email === adminConfig()?.email && g.owns) await ownerAccount(g.email);
  const unknown = await hashPassword(randomToken());
  return tx(async (db): Promise<GoogleResult> => {
    // One sign-in at a time for an address, so a double click can't try to make two accounts.
    await db.query(`SELECT pg_advisory_xact_lock(hashtext($1))`, [`google:${g.email}`]);
    const linked = await one<Row>(`SELECT ${FIELDS} FROM users WHERE google_id = $1`, [g.id], db);
    if (linked) return linked.suspended_at ? { error: "paused" } : { userId: linked.id, kind: "login" };
    const same = await one<Row>(`SELECT ${FIELDS} FROM users WHERE lower(email) = $1 AND sandbox_expires_at IS NULL FOR UPDATE`, [g.email], db);
    if (!same) {
      const userId = await createUser({ name: g.name, email: g.email, password: randomToken(), timezone }, db);
      await db.query(`UPDATE users SET google_id = $2, email_verified_at = now() WHERE id = $1`, [userId, g.id]);
      return { userId, kind: "signup" };
    }
    if (same.suspended_at) return { error: "paused" };
    if (same.google_id) return { error: "other" };
    if (!g.owns) return { error: "password" };
    await db.query(`UPDATE users SET google_id = $2, email_verified_at = coalesce(email_verified_at, now()) WHERE id = $1`, [same.id, g.id]);
    if (same.email_verified_at) return { userId: same.id, kind: "login" };
    // Sign-up doesn't check addresses, so someone else may have made this account and still know its password.
    // The person Google vouches for gets the account, and every way in from before stops working.
    await db.query(`UPDATE users SET password_hash = $2 WHERE id = $1`, [same.id, unknown]);
    for (const t of ["sessions", "oauth_codes", "oauth_tokens", "api_tokens"]) await db.query(`DELETE FROM ${t} WHERE user_id = $1`, [same.id]);
    return { userId: same.id, kind: "login", replaced: true };
  });
}
