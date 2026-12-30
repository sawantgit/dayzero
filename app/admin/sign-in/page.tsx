import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { GoogleButton } from "@/components/google-button";
import { Button, Field, Input, Wordmark } from "@/components/ui";
import { adminConfig, isAdmin } from "@/lib/admin";
import { currentUser } from "@/lib/auth";
import { googleClientId } from "@/lib/google";

export const metadata: Metadata = { title: "Admin", robots: { index: false, follow: false } };
const ERRORS: Record<string, string> = {
  code: "That code is wrong or has expired. Check the newest email, or ask for a new code.",
  limit: "Too many attempts. Wait 15 minutes and try again.",
  failed: "Something went wrong. Try again in a minute.",
};

export default async function SignIn({ searchParams }: { searchParams: Promise<{ error?: string; step?: string }> }) {
  if ((await isAdmin()) && (await currentUser())) redirect("/admin");
  const { error, step } = await searchParams;
  const alert = error && ERRORS[error] && <p role="alert" className="mt-5 rounded-md bg-late-wash px-3 py-2 text-sm text-late">{ERRORS[error]}</p>;
  return (
    <div className="mx-auto flex min-h-dvh max-w-sm flex-col px-5 py-8">
      <Link href="/" className="self-start"><Wordmark /></Link>
      <main className="my-auto py-12">
        <h1 className="text-3xl font-bold tracking-[-0.038em]">Admin</h1>
        {!adminConfig() ? <p className="mt-2 text-soft">Admin sign-in isn&apos;t set up yet, so this page is closed.</p>
          : step === "code" ? <>
            <p className="mt-2 text-soft">If that is the owner&apos;s address, a 6-digit code is on its way. It can take a minute, so check spam too.</p>
            {alert}
            <form action="/admin/login" method="post" className="mt-6 space-y-4">
              <Field label="Code"><Input name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9 ]{6,8}" maxLength={8} required autoFocus className="num !text-lg tracking-[0.2em]" /></Field>
              <Button type="submit" kind="primary" className="w-full">Open the dashboard</Button>
            </form>
            <p className="mt-5 text-sm text-soft"><Link href="/admin/sign-in" className="font-medium text-accent-text underline underline-offset-2">Send a new code</Link></p>
          </> : <>
            <p className="mt-2 text-soft">Only the owner can open the admin pages.{googleClientId() ? "" : " Enter your Gmail address to get a sign-in code."}</p>
            {googleClientId() ? <div className="mt-6"><GoogleButton next="/admin" error={error} /></div> : alert}
            <form action="/admin/code" method="post" className="mt-6 space-y-4">
              <Field label="Email"><Input name="email" type="email" autoComplete="email" required /></Field>
              <Button type="submit" kind="primary" className="w-full">Email me a code</Button>
            </form>
          </>}
      </main>
    </div>
  );
}
