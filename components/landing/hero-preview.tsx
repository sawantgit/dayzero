"use client";
import { useEffect, useRef, useState } from "react";
import { RotateCcw } from "lucide-react";
import { addDays, dayLabel } from "@/lib/domain/dates";
import { taskState } from "@/lib/domain/graph";
import type { PreviewPlan } from "@/lib/domain/preview";
import { ProgressRing, StateRing, cx } from "../ui";

/**
 * A working miniature of the product. The plans, the order of tasks and what unblocks what are the
 * real ones; only the saving is left out. Visitors can pick a goal and tick tasks off.
 */
export function HeroPreview({ plans, today }: { plans: PreviewPlan[]; today: string }) {
  const [at, setAt] = useState(0), [typed, setTyped] = useState(plans[0].goal.length), [shown, setShown] = useState(9), [done, setDone] = useState<string[]>([]);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const plan = plans[at], building = typed < plan.goal.length || shown < 9;
  const play = (n: number) => {
    timers.current.forEach(clearTimeout); timers.current = [];
    setAt(n); setDone([]);
    const len = plans[n].goal.length;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) { setTyped(len); setShown(9); return; }
    setTyped(0); setShown(0);
    for (let i = 1; i <= len; i++) timers.current.push(setTimeout(() => setTyped(i), i * 24));
    for (let i = 1; i <= 9; i++) timers.current.push(setTimeout(() => setShown(i), len * 24 + 160 + i * 70));
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { play(0); return () => timers.current.forEach(clearTimeout); }, []);

  const status = (id: string) => (done.includes(id) ? "completed" as const : "todo" as const);
  const tasks = plan.tasks.map((t) => ({ ...t, state: taskState(status(t.id), t.deps.map(status)) }));
  const pct = Math.floor((done.length / tasks.length) * 100), target = addDays(today, plan.days);
  const last = done.at(-1), ready = tasks.filter((t) => t.state === "ready").sort((a, b) => a.at - b.at);
  // The task just ticked stays in view, followed by what can start now.
  const list = [...tasks.filter((t) => t.id === last), ...ready].slice(0, 4), freed = last ? ready.filter((t) => t.deps.includes(last)) : [];
  const waiting = tasks.filter((t) => t.state === "blocked").length;
  const undo = (id: string) => setDone((d) => { const gone = new Set([id]); for (const t of plan.tasks) if (t.deps.some((x) => gone.has(x))) gone.add(t.id); return d.filter((x) => !gone.has(x)); });

  return (
    <div className="surface overflow-hidden !rounded-xl shadow-lift">
      <div className="border-b border-line p-4 sm:p-5">
        <p className="mb-2 text-sm font-medium">What are you starting?</p>
        <div className="flex min-h-12 items-center rounded-md border border-accent/50 bg-paper px-4 text-base sm:text-lg"><span className="sr-only">{plan.goal}</span><span aria-hidden className="truncate">{plan.goal.slice(0, typed)}{typed < plan.goal.length && <span className="ml-px inline-block h-[1.1em] w-0.5 translate-y-[0.2em] bg-accent" />}</span></div>
        <div role="group" aria-label="Try an example" className="mt-3 flex flex-wrap gap-1.5">{plans.map((p, i) => <button key={p.id} type="button" aria-pressed={i === at} onClick={() => play(i)} className={cx("min-h-8 rounded-full border px-3 text-sm transition-colors", i === at ? "border-accent bg-accent-wash font-medium text-accent-text" : "border-line text-soft hover:border-edge hover:text-ink")}>{p.label}</button>)}</div>
      </div>
      <div className="grid md:grid-cols-[minmax(0,13fr)_minmax(0,12fr)]">
        <div className="border-b border-line p-4 sm:p-5 md:border-r md:border-b-0">
          <div className="mb-4 flex items-center gap-3.5"><ProgressRing percent={pct} size={52} stroke={5} label="Example progress"><span className="num text-xs font-bold">{pct}%</span></ProgressRing><div className="num text-sm"><span className="block font-semibold">{plan.days} days to launch</span><span className="text-soft">{done.length} of {tasks.length} tasks done</span></div></div>
          <ol className="space-y-[7px]">{plan.phases.map((name, i) => {
            const own = tasks.filter((t) => t.phase === i), n = own.filter((t) => done.includes(t.id)).length;
            return <li key={name} className={cx("flex items-center gap-2.5 text-[13px] transition-[opacity,transform] duration-300 ease-out", i < shown ? "opacity-100" : "translate-y-1 opacity-0")}><span className={cx("size-2 shrink-0 rounded-full transition-colors", n === own.length ? "bg-done-fill" : n ? "bg-accent" : "bg-edge")} /><span className="min-w-0 flex-1 truncate">{name}</span><span className="num text-xs text-soft">{n}/{own.length}</span></li>;
          })}</ol>
        </div>
        <div className="flex min-h-[19rem] flex-col p-4 sm:p-5">
          <div className="mb-2 flex items-baseline justify-between gap-3"><h2 className="font-semibold whitespace-nowrap">Ready to start</h2><span className="num text-xs text-soft">{waiting} waiting</span></div>
          {building ? <p className="py-2 text-sm text-soft">Putting {tasks.length} tasks in order…</p> : <ul className="divide-y divide-line">{list.map((t) => {
            const on = done.includes(t.id);
            return <li key={t.id} className="animate-in"><button type="button" aria-pressed={on} onClick={() => (on ? undo(t.id) : setDone((d) => [...d, t.id]))} className="flex w-full items-center gap-3 rounded-md px-1 py-2.5 text-left text-sm transition-colors hover:text-accent-text">
              <StateRing state={t.state} size={20} animate={on} /><span className={cx("min-w-0 flex-1", on && "text-soft line-through decoration-edge")}>{t.title}</span><span className="num shrink-0 text-xs text-soft">{dayLabel(addDays(today, Math.round(plan.days * t.at)), target)}</span></button></li>;
          })}</ul>}
          {!building && <div className="mt-auto pt-4"><p role="status" className="text-sm text-soft">{pct === 100 ? "Day 0. Open the doors." : freed.length ? <><span className="font-medium text-ink">That unblocked {freed.length === 1 ? `“${freed[0].title}”` : `${freed.length} tasks`}.</span> Keep going.</> : done.length ? "DayZero shows only what can start now." : "Try it: tick off a task and see what it opens up."}</p>
            {done.length > 0 && <button type="button" onClick={() => setDone([])} className="mt-2 inline-flex items-center gap-1.5 text-xs text-soft hover:text-ink"><RotateCcw size={12} aria-hidden />Start over</button>}</div>}
        </div>
      </div>
    </div>
  );
}
