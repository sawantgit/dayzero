"use client";
import { buttonClass } from "./ui";

const ERRORS: Record<string, string> = {
  expired: "That took too long, or this browser blocked a cookie. Try again.",
  cancelled: "Google sign-in was cancelled.",
  google: "Google sign-in didn't work. Try again, or use your email.",
  limit: "Too many attempts. Wait 15 minutes and try again.",
  paused: "This account is paused. Contact the person who runs DayZero.",
  other: "This email's account is linked to a different Google account. Log in with your password instead.",
  password: "An account with this email already exists. Log in with your password instead.",
  account: "That Google account isn't the owner's. Choose the owner's account.",
};
/** A plain link, so it works before the page's script loads. The script adds the time zone for a new account. */
export function GoogleButton({ next, error }: { next: string; error?: string }) {
  const href = `/auth/google?next=${encodeURIComponent(next)}`;
  return (
    <div className="mb-6">
      {error && ERRORS[error] && <p role="alert" className="mb-4 rounded-md bg-late-wash px-3 py-2 text-sm text-late">{ERRORS[error]}</p>}
      <a href={href} onClick={(e) => { e.currentTarget.href = `${href}&tz=${encodeURIComponent(Intl.DateTimeFormat().resolvedOptions().timeZone)}`; }} className={buttonClass("plain", "w-full")}>Continue with Google</a>
      <p className="mt-6 flex items-center gap-3 text-sm text-soft before:h-px before:flex-1 before:bg-line after:h-px after:flex-1 after:bg-line">or use your email</p>
    </div>
  );
}
