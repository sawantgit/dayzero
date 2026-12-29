import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { ConnectSteps } from "@/components/connect-steps";
import { NewJourney } from "@/components/new-journey";
import { Wordmark } from "@/components/ui";
import { ctxFor, requirePageUser } from "@/lib/auth";
import { TEMPLATES, templateTasks } from "@/lib/domain/templates";
import { appUrl } from "@/lib/url";
export const metadata: Metadata = { title: "Welcome" };
export default async function Page() {
  const user = await requirePageUser();
  const url = `${appUrl(new Request("http://local", { headers: await headers() }))}/mcp`;
  return (
    <div className="mx-auto max-w-3xl px-5 py-8">
      <div className="flex items-center justify-between"><Wordmark /><Link href="/overview" className="text-sm font-medium text-violet underline underline-offset-2">Skip for now</Link></div>
      <main className="py-10">
        <h1 className="text-3xl font-semibold">What are you starting, {user.name.split(" ")[0]}?</h1>
        <p className="mt-3 mb-8 max-w-[60ch] text-soft">Fill this in and DayZero lays out the plan, or let Claude build it with you.</p>
        <NewJourney minDate={ctxFor(user).today} initial="cafe" templates={TEMPLATES.map((x) => ({ id: x.id, name: x.name, businessType: x.businessType, count: templateTasks(x).length }))} />
        <details className="mt-10 border-t border-line pt-6"><summary className="w-fit font-medium text-violet">Build it with Claude instead</summary><div className="mt-5"><ConnectSteps url={url} /></div></details>
      </main>
    </div>
  );
}
