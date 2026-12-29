"use client";
import { ArrowRight } from "lucide-react";
import { dayLabel, formatDate, nearDate } from "@/lib/domain/dates";
import { money } from "@/lib/domain/money";
import { ActivityList } from "../activity";
import { Runway, runwayStart } from "../runway";
import { StateRing, cx } from "../ui";
import { BudgetBar } from "./budget-tab";
import { useJourney } from "./journey-context";
import { Timeline } from "./timeline";

export function OverviewTab({ go, edit }: { go: (t: "plan" | "budget" | "activity") => void; edit: () => void }) {
  const { view, openTask } = useJourney();
  const { progress: p, budget: b, journey: j } = view, c = p.counts, spare = b.budget === null ? null : b.budget - b.actual - b.pending;
  const list = [...p.overdue.map((t) => ({ ...t, late: true })), ...p.upcoming.map((t) => ({ ...t, late: false }))].slice(0, 6);
  const More = ({ to, children }: { to: "plan" | "budget" | "activity"; children: string }) => <button type="button" className="group inline-flex items-center gap-1 text-sm font-medium text-accent-text" onClick={() => go(to)}>{children}<ArrowRight size={14} aria-hidden className="transition-transform group-hover:translate-x-0.5" /></button>;
  return (
    <>
      {j.target_date ? (
        <section aria-label="Countdown to launch" className="surface px-4 pt-5 pb-6 sm:px-6">
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1"><h2 className="font-semibold">The road to Day 0</h2><p className="text-xs text-soft">Each dot is a task at its deadline. Select one to open it.</p></div>
          <div className="[--color-paper:var(--color-panel)]"><Runway tasks={view.tasks} start={runwayStart(j.created_at, j.target_date)} today={view.today} target={j.target_date} onPick={(id) => openTask({ id })} /></div>
        </section>
      ) : <p className="surface px-5 py-4 text-sm">Set a launch date to see the countdown. <button type="button" onClick={edit} className="font-medium text-accent-text underline underline-offset-2">Set launch date</button></p>}

      <div className="mt-10 grid gap-x-14 gap-y-12 lg:grid-cols-[minmax(0,11fr)_minmax(0,8fr)]">
        <section aria-labelledby="o-time"><div className="mb-5 flex items-baseline justify-between gap-4"><h2 id="o-time" className="text-lg font-semibold">Journey timeline</h2><More to="plan">Open the plan</More></div><Timeline /></section>
        <div className="space-y-11">
          <section aria-labelledby="o-next">
            <h2 id="o-next" className="mb-3 text-lg font-semibold">Overdue and next</h2>
            {list.length ? <ul className="surface divide-y divide-line px-1.5">{list.map((t) => (
              <li key={t.id}><button type="button" onClick={() => openTask({ id: t.id })} className="group flex w-full items-center gap-3 px-2.5 py-(--row-y) text-left text-sm">
                <StateRing state={t.state} size={17} /><span className="min-w-0 flex-1 transition-colors group-hover:text-accent-text">{t.title}</span>
                <span className={cx("num shrink-0 text-right text-xs", t.late ? "font-medium text-late" : "text-soft")}>{t.late ? `Overdue, ${formatDate(t.due_date)}` : nearDate(t.due_date, view.today)}{!t.late && j.target_date && <span className="block">{dayLabel(t.due_date, j.target_date)}</span>}</span>
              </button></li>))}</ul> : <p className="surface px-4 py-4 text-sm text-soft">{c.total && !c.pending ? "Every task is complete." : "No open tasks have a deadline."}</p>}
            {c.total > 0 && <dl className="num mt-3.5 flex flex-wrap gap-x-5 gap-y-1.5 text-sm">{([["ready", c.ready, "ready"], ["in_progress", c.in_progress, "in progress"], ["blocked", c.blocked, "blocked"], ["completed", c.completed, "done"]] as const).map(([s, n, l]) => <div key={s} className="flex items-center gap-1.5"><dd className="flex items-center gap-1.5 font-medium"><StateRing state={s} size={14} />{n}</dd><dt className="order-last text-soft">{l}</dt></div>)}</dl>}
          </section>
          <section aria-labelledby="o-budget">
            <div className="mb-3 flex items-baseline justify-between"><h2 id="o-budget" className="text-lg font-semibold">Budget</h2><More to="budget">Open budget</More></div>
            <BudgetBar b={b} currency={j.currency} />
            <dl className="num mt-3.5 flex flex-wrap justify-between gap-4 text-sm"><div><dd className="font-semibold">{money(b.actual, j.currency)}</dd><dt className="text-soft">Spent</dt></div><div><dd className="font-semibold">{money(b.pending, j.currency)}</dd><dt className="text-soft">Still to pay</dt></div><div><dd className={cx("font-semibold", spare !== null && spare < 0 && "text-late")}>{spare === null ? "Not set" : money(Math.abs(spare), j.currency)}</dd><dt className="text-soft">{spare === null ? "Budget" : spare < 0 ? "Over budget" : "Uncommitted"}</dt></div></dl>
          </section>
          <section aria-labelledby="o-act"><div className="mb-2 flex items-baseline justify-between"><h2 id="o-act" className="text-lg font-semibold">Recent activity</h2><More to="activity">See all</More></div><ActivityList items={view.activity.slice(0, 4)} /></section>
        </div>
      </div>
    </>
  );
}
