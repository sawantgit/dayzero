import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { ConnectSteps } from "@/components/connect-steps";
import { ButtonLink, Wordmark } from "@/components/ui";
import { currentUser } from "@/lib/auth";
import { appUrl } from "@/lib/url";
export const metadata: Metadata = { title: "Connect Claude" };
export default async function Page() {
  const user = await currentUser();
  const url = `${appUrl(new Request("http://local", { headers: await headers() }))}/mcp`;
  return (
    <div className="mx-auto max-w-3xl px-5 py-8">
      <div className="flex items-center justify-between"><Link href="/"><Wordmark /></Link>{user ? <ButtonLink href="/overview">Workspace</ButtonLink> : <ButtonLink href="/login">Log in</ButtonLink>}</div>
      <main className="py-12">
        <h1 className="text-3xl font-bold tracking-[-0.038em]">Connect Claude</h1>
        <p className="mt-3 mb-9 max-w-[62ch] text-soft">Claude does the thinking with your own Claude plan. DayZero keeps the plan, does the arithmetic and stays yours when Claude is closed.</p>
        <ConnectSteps url={url} />
        <h2 className="mt-12 text-lg font-semibold">What Claude can do</h2>
        <p className="mt-2 max-w-[62ch] text-sm text-soft">Create and read your journeys, add and change phases, tasks, budget items and documents, check progress, and create share links. It can&apos;t delete anything, open your uploaded files or change your account. Disconnect it at any time in Settings.</p>
        <h2 className="mt-10 text-lg font-semibold">Using Claude Code</h2>
        <pre className="mt-3 overflow-x-auto rounded-md bg-sunk p-4 text-xs">claude mcp add --transport http dayzero {url}</pre>
        <p className="mt-2 text-sm text-soft">Then run /mcp inside Claude Code and sign in.</p>
      </main>
    </div>
  );
}
