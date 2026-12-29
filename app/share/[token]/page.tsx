import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { SaveShare } from "@/components/save-share";
import { BudgetFigures } from "@/components/journey/budget-tab";
import { DependencyTab } from "@/components/journey/dependency-tab";
import { STAGES } from "@/lib/domain/labels";
import { Runway, runwayStart } from "@/components/runway";
import { ButtonLink, Meter, STATE_LABEL, StateRing, Wordmark } from "@/components/ui";
import { currentUser } from "@/lib/auth";
import { formatDate } from "@/lib/domain/dates";
import { isSaved, sharedView } from "@/lib/services/sharing";

type P = { params: Promise<{ token: string }> };
const load = cache(async (token: string) => (await sharedView(token)) ?? notFound());
export async function generateMetadata({ params }: P): Promise<Metadata> {
  return { title: (await load((await params).token)).journey.title, robots: { index: false, follow: false }, referrer: "no-referrer" };
}
export default async function Page({ params }: P) {
  const { token } = await params;
  const v = await load(token);
  const user = await currentUser();
  const j = v.journey, p = v.progress;
  return (
    <div className="mx-auto max-w-5xl px-4 py-6 sm:px-8">
      <div className="flex items-center justify-between gap-4 border-b border-line pb-5"><Link href="/"><Wordmark /></Link>
        {!user ? <ButtonLink href="/register">Start your journey</ButtonLink> : user.id === v.owner_id ? <span className="text-sm text-soft">This is what people see</span> : <SaveShare saved={await isSaved(user.id, v.share_id)} shareId={v.share_id} token={token} />}
      </div>
      <main className="py-9">
        <h1 className="text-3xl font-semibold">{j.title}</h1>
        <p className="mt-2 text-sm text-soft">{[j.business_type, j.location, STAGES.find(([s]) => s === j.stage)?.[1]].filter(Boolean).join(", ")}. Read-only view.</p>
        {j.description && <p className="mt-4 max-w-[68ch] whitespace-pre-line">{j.description}</p>}
        {j.target_date && <section className="mt-9" aria-label="Countdown to launch"><p className="num mb-2 text-sm font-medium">Launching {formatDate(j.target_date, true)}</p><Runway tasks={v.tasks} start={runwayStart(j.created_at, j.target_date)} today={v.today} target={j.target_date} /></section>}
        <section className="mt-10" aria-label="Progress">
          <div className="num mb-2 flex items-baseline justify-between text-sm"><span><span className="text-xl font-semibold">{p.completion_percent}%</span> complete{p.active_phase && <span className="text-soft">, working on {p.active_phase.name}</span>}</span><span className="text-soft">{p.counts.completed} of {p.counts.total} tasks</span></div>
          <Meter percent={p.completion_percent} label="Overall completion" />
        </section>
        {v.budget && <section className="mt-12"><h2 className="mb-5 text-xl font-semibold">Budget</h2><BudgetFigures b={v.budget} currency={j.currency} /></section>}
        <section className="mt-12"><h2 className="mb-5 text-xl font-semibold">Plan</h2>
          <div className="space-y-8">{v.phases.map((ph) => {
            const tasks = v.tasks.filter((t) => t.phase_id === ph.id);
            return (
              <div key={ph.id}><h3 className="text-base font-semibold">{ph.name}<span className="num ml-2 text-sm font-normal tracking-normal text-soft">{tasks.filter((t) => t.status === "completed").length}/{tasks.length}</span></h3>
                <ul className="mt-2 divide-y divide-line border-y border-line">{tasks.map((t) => (
                  <li key={t.id} className="flex items-start gap-3 py-2.5 text-sm"><span className="pt-0.5"><StateRing state={t.state} size={16} /></span><span className="min-w-0 flex-1">{t.title}{t.description && <span className="block text-soft">{t.description}</span>}</span>
                    <span className="num shrink-0 text-right text-xs text-soft">{STATE_LABEL[t.state]}{t.due_date && <span className={`block ${t.status !== "completed" && t.due_date < v.today ? "text-late" : ""}`}>{formatDate(t.due_date)}</span>}</span></li>))}
                  {!tasks.length && <li className="py-2.5 text-sm text-soft">No tasks yet.</li>}</ul></div>);
          })}</div>
        </section>
        {v.tasks.some((t) => t.dependencies.length) && <section className="mt-12"><h2 className="mb-4 text-xl font-semibold">What depends on what</h2><DependencyTab view={{ tasks: v.tasks.map((t) => ({ ...t, category: "", estimated_cost: null, actual_cost: null, assignee: "", notes: "", position: 0, completed_at: null })) }} /></section>}
      </main>
    </div>
  );
}
