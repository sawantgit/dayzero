import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { DemoButton } from "@/components/auth-forms";
import { ButtonLink, Wordmark } from "@/components/ui";
import { currentUser } from "@/lib/auth";

export const metadata: Metadata = { title: "Demo", description: "A private, ready-made café launch to try. No account needed." };
/** A link that opens a demo by itself. Someone who is already logged in is asked first, because the demo replaces their login. */
export default async function Page() {
  const user = await currentUser();
  if (user?.sandbox_expires_at) redirect("/overview");
  return (
    <div className="mx-auto flex min-h-dvh max-w-sm flex-col px-5 py-7">
      <Link href="/" className="self-start rounded-md"><Wordmark /></Link>
      <main className="my-auto py-12">
        <h1 className="text-3xl font-bold tracking-[-0.038em]">{user ? "Open the demo?" : "Opening your demo"}</h1>
        <p className="mt-3 mb-6 text-soft">{user ? `You're logged in as ${user.name}. The demo opens in this browser instead, so you'll need to log in again afterwards.` : "A private copy of a café launch, ready to edit. It lasts 24 hours and needs no account."}</p>
        <div className="flex flex-wrap gap-2"><DemoButton kind="primary" auto={!user} />{user && <ButtonLink href="/overview">Stay in my workspace</ButtonLink>}</div>
      </main>
    </div>
  );
}
