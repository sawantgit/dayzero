import type { JourneyView } from "@/lib/services/journeys";
import { via } from "@/lib/domain/labels";
import { dayLabel, formatDate } from "@/lib/domain/dates";
import { money } from "@/lib/domain/money";
import { Ago } from "../ago";
import { Meter, StateRing } from "../ui";

export function OverviewTab({ view, openTask, go }: { view: JourneyView; openTask: (id: string) => void; go: (t: "plan" | "budget" | "activity") => void }) {
  const { progress: p, budget: b, journey: j } = view;
  const c = p.counts;
  const list = [...p.overdue.map((t) => ({ ...t, late: true })), ...p.upcoming.map((t) => ({ ...t, late: false }))].slice(0, 8);
  const more = "text-sm font-medium text-violet underline-offset-2 hover:underline";
  return (
    <div className="grid gap-x-12 gap-y-10 lg:grid-cols-[minmax(0,5fr)_minmax(0,4fr)]">
      <div className="space-y-10">
        <section aria-labelledby="o-progress">
          <h2 id="o-progress" className="text-base font-semibold">Progress</h2>
          <p className="mt-1 text-sm text-soft">{p.active_phase ? <>Working on <button type="button" className="font-medium text-ink underline decoration-line underline-offset-4 hover:decoration-ink" onClick={() => go("plan")}>{p.active_phase.name}</button></> : c.total ? "Every task is complete." : "Add tasks to the plan to start tracking progress."}</p>
          <div className="num mt-4 mb-2 flex items-baseline justify-between text-sm"><span><span className="text-2xl font-semibold tracking-tight">{p.completion_percent}%</span> complete</span><span className="text-soft">{c.completed} of {c.total} tasks</span></div>
          <Meter percent={p.completion_percent} tone={p.completion_percent === 100 ? "done" : "violet"} label="Overall completion" />
          <dl className="num mt-4 flex flex-wrap gap-x-6 gap-y-2 text-sm">
            {([["ready", c.ready, "ready"], ["in_progress", c.in_progress, "in progress"], ["blocked", c.blocked, "blocked"], ["completed", c.completed, "completed"]] as const).map(([s, n, l]) => (
              <div key={s} className="flex items-center gap-2"><dt className="order-2 text-soft">{l}</dt><dd className="flex items-center gap-1.5 font-medium"><StateRing state={s} size={15} />{n}</dd></div>))}
          </dl>
        </section>
        <section aria-labelledby="o-phases">
          <h2 id="o-phases" className="mb-3 text-base font-semibold">Phases</h2>
          <ol className="space-y-2.5">{p.phases.map((ph) => (
            <li key={ph.id} className="grid grid-cols-[minmax(0,1fr)_90px_44px] items-center gap-4 text-sm sm:grid-cols-[minmax(0,1fr)_160px_44px]">
              <span className={ph.id === p.active_phase?.id ? "font-medium" : ph.total && ph.completed === ph.total ? "text-soft" : ""}>{ph.name}</span>
              <Meter percent={ph.completion_percent} tone={ph.total > 0 && ph.completed === ph.total ? "done" : "violet"} label={ph.name} /><span className="num text-right text-xs text-soft">{ph.completed}/{ph.total}</span>
            </li>))}</ol>
        </section>
      </div>
      <div className="space-y-10">
        <section aria-labelledby="o-next">
          <h2 id="o-next" className="mb-3 text-base font-semibold">Overdue and next</h2>
          {list.length ? <ul className="divide-y divide-line border-y border-line">{list.map((t) => (
            <li key={t.id}><button type="button" onClick={() => openTask(t.id)} className="flex w-full items-center gap-3 py-2.5 text-left text-sm hover:text-violet">
              <StateRing state={t.state} size={16} /><span className="min-w-0 flex-1">{t.title}</span>
              <span className={`num shrink-0 text-right text-xs ${t.late ? "font-medium text-late" : "text-soft"}`}>{formatDate(t.due_date)}{t.late ? ", overdue" : j.target_date ? `, ${dayLabel(t.due_date, j.target_date)}` : ""}</span>
            </button></li>))}</ul> : <p className="border-y border-line py-4 text-sm text-soft">No open tasks have a deadline.</p>}
        </section>
        <section aria-labelledby="o-budget">
          <div className="mb-3 flex items-baseline justify-between"><h2 id="o-budget" className="text-base font-semibold">Budget</h2><button type="button" className={more} onClick={() => go("budget")}>Open budget</button></div>
          {b.budget !== null && <div className="mb-3"><Meter percent={b.utilisation_percent ?? 0} tone={(b.utilisation_percent ?? 0) > 100 ? "late" : "violet"} label="Budget used" /></div>}
          <dl className="num space-y-1.5 text-sm">
            <div className="flex justify-between"><dt className="text-soft">Spent{b.utilisation_percent !== null && ` (${b.utilisation_percent}%)`}</dt><dd className="font-medium">{money(b.actual, j.currency)}</dd></div>
            <div className="flex justify-between"><dt className="text-soft">Remaining</dt><dd className={b.remaining !== null && b.remaining < 0 ? "font-medium text-late" : "font-medium"}>{b.remaining === null ? "Set a budget" : money(b.remaining, j.currency)}</dd></div>
            <div className="flex justify-between"><dt className="text-soft">Still to pay</dt><dd className="font-medium">{money(b.pending, j.currency)}</dd></div>
          </dl>
        </section>
        <section aria-labelledby="o-act">
          <div className="mb-3 flex items-baseline justify-between"><h2 id="o-act" className="text-base font-semibold">Recent activity</h2><button type="button" className={more} onClick={() => go("activity")}>See all</button></div>
          <ul className="space-y-2 text-sm">{view.activity.slice(0, 5).map((a) => <li key={a.id} className="flex justify-between gap-4"><span className="min-w-0">{a.summary}</span><span className="shrink-0 text-xs text-soft">{via(a.source)} <Ago date={a.created_at} /></span></li>)}</ul>
        </section>
      </div>
    </div>
  );
}
