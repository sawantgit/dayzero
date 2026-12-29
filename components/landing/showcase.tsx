"use client";
import { useState } from "react";
import type { exampleJourney } from "@/lib/domain/preview";
import { budgetByCategory, budgetSummary } from "@/lib/domain/metrics";
import { money } from "@/lib/domain/money";
import { BudgetBar } from "../journey/budget-tab";
import { DependencyTab } from "../journey/dependency-tab";
import { Runway } from "../runway";
import { Segmented } from "../ui";

const VIEWS = [["time", "Countdown"], ["order", "Dependencies"], ["money", "Budget"]] as const;
const TEXT = {
  time: ["See the crowded weeks before they arrive.", "Every task is a dot at its deadline, counted down to Day 0. Red is late, green is done."],
  order: ["Know what is holding up the rest.", "Point at a task to see what it waits for and what waits for it. Finishing something out of order asks you first."],
  money: ["Spent, owed and still free, in one bar.", "Record a payment and every total recalculates. The same expense is never counted twice."],
} as const;
const MILES = ["decision", "register", "lease", "machine", "staff", "open"];

/** These are the app's own components with example data, not pictures of them. */
export function Showcase({ ex }: { ex: ReturnType<typeof exampleJourney> }) {
  const [view, setView] = useState<(typeof VIEWS)[number][0]>("time");
  const b = budgetSummary(1000000, ex.items, []), cats = budgetByCategory(ex.items, []);
  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-5"><div className="max-w-xl"><h2 className="text-3xl font-bold tracking-[-0.038em] sm:text-[2.6rem]">{TEXT[view][0]}</h2><p className="mt-3 text-soft">{TEXT[view][1]}</p></div><Segmented label="Show" value={view} onChange={setView} options={VIEWS} /></div>
      <div key={view} className="surface mt-8 min-h-72 animate-page !rounded-xl p-5 sm:p-8">
        {view === "time" && <><p className="mb-5 text-sm text-soft"><span className="font-medium text-ink">Opening a café, 45 days in.</span> An example journey.</p><div className="[--color-paper:var(--color-panel)]"><Runway tasks={ex.tasks} start={ex.start} today={ex.today} target={ex.target} milestones={MILES.map((k) => { const t = ex.tasks.find((x) => x.id === k)!; return { title: t.title, date: t.due_date }; })} /></div></>}
        {view === "order" && <DependencyTab view={{ tasks: ex.tasks }} />}
        {view === "money" && <div className="mx-auto max-w-3xl"><p className="mb-5 text-sm text-soft"><span className="font-medium text-ink">{money(1000000)} for a café.</span> Example amounts, not quotes.</p><BudgetBar b={b} currency="INR" legend /><ul className="num mt-7 divide-y divide-line border-t border-line text-sm">{cats.map((c) => <li key={c.category} className="flex justify-between gap-4 py-2.5"><span>{c.category}</span><span className="text-soft"><span className="font-medium text-ink">{money(c.actual)}</span> of {money(c.estimated)}</span></li>)}</ul></div>}
      </div>
    </div>
  );
}
