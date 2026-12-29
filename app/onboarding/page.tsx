import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { ChevronDown } from "lucide-react";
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
    <div className="mx-auto max-w-3xl px-5 py-7">
      <div className="flex items-center justify-between"><Wordmark /><Link href="/overview" className="text-sm font-medium text-soft hover:text-ink">Skip for now</Link></div>
      <main className="py-10 sm:py-14">
        <NewJourney heading={`Welcome, ${user.name.split(" ")[0]}. What are you starting?`} minDate={ctxFor(user).today} templates={TEMPLATES.map((x) => ({ id: x.id, name: x.name, businessType: x.businessType, summary: x.summary, count: templateTasks(x).length }))} />
        <details className="group mt-12 border-t border-line pt-5"><summary className="flex w-fit items-center gap-1.5 text-sm font-medium text-accent-text">Build it with Claude instead<ChevronDown size={15} aria-hidden className="transition-transform group-open:rotate-180" /></summary><div className="mt-5"><ConnectSteps url={url} /></div></details>
      </main>
    </div>
  );
}
