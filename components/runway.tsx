import type { TaskState } from "@/lib/domain/graph";
import { addDays, dayLabel, daysBetween, formatDate } from "@/lib/domain/dates";

type RunwayTask = { id: string; title: string; due_date: string | null; state: TaskState };
const DOT: Record<TaskState, string> = {
  completed: "bg-done-fill", in_progress: "bg-accent", ready: "border-[1.5px] border-accent bg-panel", blocked: "border-[1.5px] border-soft bg-paper",
};

/**
 * The countdown to Day 0. Every dated task is a mark at its deadline, stacked when they share
 * one, so a crowded week or a gap is visible before it happens.
 */
export function Runway({ tasks, start, today, target, onPick, milestones = [] }: {
  tasks: RunwayTask[]; start: string; today: string; target: string; onPick?: (id: string) => void; milestones?: { title: string; date: string }[];
}) {
  const dated = tasks.filter((t) => t.due_date);
  const dates = [start, today, target, ...dated.map((t) => t.due_date!)].sort();
  const from = dates[0], to = dates[dates.length - 1];
  const span = Math.max(1, daysBetween(from, to));
  const at = (d: string) => (daysBetween(from, d) / span) * 100;
  const SLOTS = 44;
  const slots = new Map<number, RunwayTask[]>();
  for (const t of dated) { const s = Math.round((at(t.due_date!) / 100) * SLOTS); slots.set(s, [...(slots.get(s) ?? []), t]); }
  const todayAt = at(today), targetAt = at(target);
  const summary = `${dated.length} dated tasks between ${formatDate(from, true)} and ${formatDate(to, true)}. Launch is ${formatDate(target, true)}.`;
  // Keep labels inside the strip and apart from each other.
  const align = (p: number) => (p < 12 ? "translate-x-0" : p > 88 ? "-translate-x-full" : "-translate-x-1/2");
  const near = Math.abs(targetAt - todayAt) < 22;

  return (
    <figure aria-label={summary} className="select-none px-3">
      <div className="relative h-32">
        {[...slots].map(([s, list]) => (
          <div key={s} className="absolute bottom-[34px] flex -translate-x-1/2 flex-col-reverse items-center gap-[3px]" style={{ left: `${(s / SLOTS) * 100}%` }}>
            {list.slice(0, 7).map((t) => {
              const late = t.state !== "completed" && t.due_date! < today;
              const cls = `block size-2 rounded-full sm:size-2.5 ${late ? "bg-late-fill" : DOT[t.state]}`;
              const label = `${t.title}, ${formatDate(t.due_date!)}, ${dayLabel(t.due_date!, target)}${late ? ", overdue" : ""}`;
              return onPick ? <button key={t.id} type="button" title={label} aria-label={label} onClick={() => onPick(t.id)} className={`${cls} transition-transform hover:scale-150 hover:ring-2 hover:ring-accent/30`} /> : <span key={t.id} title={label} className={cls} />;
            })}
            {list.length > 7 && <span className="num text-[11px] leading-none text-soft">+{list.length - 7}</span>}
          </div>
        ))}
        <div className="absolute inset-x-0 bottom-5 h-0.5 bg-line" />
        <div className="absolute bottom-5 left-0 h-0.5 bg-ink" style={{ width: `${todayAt}%` }} />
        <div className="absolute bottom-[15px] h-[92px] w-px bg-ink" style={{ left: `${todayAt}%` }} />
        <span className={`absolute top-0 whitespace-nowrap bg-paper px-1 text-xs font-medium ${align(todayAt)}`} style={{ left: `${todayAt}%` }}>Today</span>
        <svg viewBox="0 0 20 20" className="absolute bottom-[11px] size-5 -translate-x-1/2" style={{ left: `${targetAt}%` }} aria-hidden><circle cx="10" cy="10" r="7.5" fill="var(--color-paper)" stroke="var(--color-accent)" strokeWidth="4" /></svg>
        <span className={`num absolute -bottom-2 whitespace-nowrap text-xs font-semibold text-accent-text ${align(targetAt)}`} style={{ left: `${targetAt}%` }}>Day 0</span>
        {todayAt > 3 && <span className="num absolute -bottom-2 left-0 whitespace-nowrap text-xs text-soft">{dayLabel(from, target)}</span>}
        {!near && todayAt > 18 && <span className={`num absolute -bottom-2 whitespace-nowrap text-xs text-soft ${align(todayAt)}`} style={{ left: `${todayAt}%` }}>{dayLabel(today, target)}</span>}
      </div>
      {milestones.length > 0 && (
        <ol className="mt-8 grid gap-x-6 gap-y-3 text-sm sm:grid-cols-3 lg:grid-cols-6">
          {milestones.map((m) => <li key={m.title}><span className="num block text-xs font-medium text-accent-text">{dayLabel(m.date, target)}</span>{m.title}</li>)}
        </ol>
      )}
    </figure>
  );
}
export const runwayStart = (createdAt: Date | string, target: string) => {
  const c = new Date(createdAt).toISOString().slice(0, 10);
  return c < target ? c : addDays(target, -1);
};
