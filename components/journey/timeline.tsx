"use client";
import { useState } from "react";
import { Check, ChevronDown } from "lucide-react";
import { MILESTONE_LABEL, milestones, type MilestoneState } from "@/lib/domain/milestones";
import { dayLabel, formatDate } from "@/lib/domain/dates";
import { ProgressRing, Tag, cx } from "../ui";
import { useJourney } from "./journey-context";
import { CheckButton, isLate } from "./task-parts";

const TONE: Record<MilestoneState, "done" | "accent" | "late" | "plain"> = { completed: "done", current: "accent", started: "accent", delayed: "late", upcoming: "plain", empty: "plain" };
/** The milestone's own zero: numbered while it is ahead, filling while it is worked on, ticked when done. */
export function MilestoneNode({ state, percent, number, size = 34 }: { state: MilestoneState; percent: number; number: number; size?: number }) {
  if (state === "completed") return <span className="inline-flex shrink-0 items-center justify-center rounded-full bg-done-fill text-white" style={{ width: size, height: size }}><Check size={size * 0.5} strokeWidth={3} aria-hidden /></span>;
  return <ProgressRing percent={percent} size={size} stroke={3} tone={state === "delayed" ? "late" : "accent"} className="rounded-full bg-paper"><span className={cx("num text-xs font-semibold", state === "current" || state === "started" ? "text-accent-text" : state === "delayed" ? "text-late" : "text-soft")}>{number}</span></ProgressRing>;
}

export function Timeline() {
  const { view, openTask } = useJourney();
  const list = milestones(view.phases, view.tasks, view.today);
  const [open, setOpen] = useState<Set<string>>(() => new Set(list.filter((m) => m.current).map((m) => m.id)));
  if (!list.length) return <p className="surface px-5 py-6 text-sm text-soft">Add phases in the execution plan and they appear here as milestones.</p>;
  return (
    <ol>
      {list.map((m, i) => {
        const on = open.has(m.id), dim = m.state === "completed" || m.state === "empty";
        return (
          <li key={m.id} className="relative pb-2 pl-[50px] last:pb-0">
            {i < list.length - 1 && <span aria-hidden className={cx("absolute top-[38px] bottom-[-2px] left-[16px] w-0.5 rounded-full transition-colors duration-500", m.state === "completed" ? "bg-done-fill" : "bg-line")} />}
            <span className="absolute top-0 left-0">{m.current && <span aria-hidden className="absolute -inset-1 rounded-full bg-accent/12" />}<span className="relative block"><MilestoneNode state={m.state} percent={m.percent} number={m.number} /></span></span>
            <button type="button" aria-expanded={on} onClick={() => setOpen((s) => { const n = new Set(s); if (!n.delete(m.id)) n.add(m.id); return n; })} className="group -ml-2 flex w-[calc(100%+0.5rem)] items-start gap-3 rounded-md px-2 py-1 text-left transition-colors hover:bg-sunk">
              <span className="min-w-0 flex-1"><span className={cx("font-medium", dim && "text-soft")}>{m.name}</span><span className="num mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-soft"><Tag tone={TONE[m.state]}>{MILESTONE_LABEL[m.state]}</Tag>{m.total > 0 && <span>{m.completed} of {m.total} tasks</span>}{m.late > 0 && <span className="text-late">{m.late} overdue</span>}</span></span>
              {m.due && <span className="num shrink-0 pt-0.5 text-right text-xs text-soft"><span className="block">{formatDate(m.due)}</span>{view.journey.target_date && <span className="block">{dayLabel(m.due, view.journey.target_date)}</span>}</span>}
              <ChevronDown size={16} aria-hidden className={cx("mt-1 shrink-0 text-soft transition-transform duration-200", on && "rotate-180")} />
            </button>
            <div className="fold" data-open={on}><div inert={!on}>
              <ul className="pt-1 pb-4">{m.tasks.map((t) => (
                <li key={t.id} className="flex items-center gap-1 text-sm"><CheckButton task={t} size={17} className="-ml-2 !size-8" /><button type="button" onClick={() => openTask({ id: t.id })} className={cx("min-w-0 flex-1 py-1 text-left hover:text-accent-text", t.status === "completed" && "text-soft line-through decoration-edge")}>{t.title}</button>
                  {t.due_date && <span className={cx("num shrink-0 text-xs", isLate(t, view.today) ? "font-medium text-late" : "text-soft")}>{formatDate(t.due_date)}</span>}</li>))}
                {!m.tasks.length && <li className="py-1 text-sm text-soft">No tasks in this phase yet.</li>}</ul>
            </div></div>
          </li>
        );
      })}
    </ol>
  );
}
