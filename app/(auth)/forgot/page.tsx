import type { Metadata } from "next";
import Link from "next/link";
import { ForgotForm } from "@/components/auth-forms";

export const metadata: Metadata = { title: "Reset your password" };
export const dynamic = "force-dynamic"; // whether email is set up is read when the page opens, not when the site is built
export default function Page() {
  return (
    <>
      <h1 className="mb-3 text-3xl font-bold tracking-[-0.038em]">Reset your password</h1>
      {process.env.NEON_AUTH_BASE_URL ? <ForgotForm /> : <p className="text-soft">This site can&apos;t send emails yet. Contact the person who runs it.</p>}
      <p className="mt-5 text-sm text-soft">Remembered it? <Link className="font-medium text-accent-text underline underline-offset-2" href="/login">Log in</Link></p>
    </>
  );
}
