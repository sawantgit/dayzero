import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthForm, DemoButton } from "@/components/auth-forms";
import { currentUser, safeNext } from "@/lib/auth";

export const metadata: Metadata = { title: "Create your account" };
export default async function Page({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const next = safeNext((await searchParams).next);
  if (await currentUser()) redirect(next);
  return (
    <>
      <h1 className="mb-7 text-3xl font-bold tracking-[-0.038em]">Create your account</h1>
      <AuthForm mode="register" next={next} />
      <div className="mt-8 border-t border-line pt-6">
        <p className="mb-3 text-sm text-soft">Want to look around first? The demo is a private copy of a café launch that lasts 24 hours.</p>
        <DemoButton />
      </div>
    </>
  );
}
