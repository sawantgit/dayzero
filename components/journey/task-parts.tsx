"use client";
import { useState } from "react";
import { CalendarDays, Check, UserRound } from "lucide-react";
import type { Task } from "@/lib/services/journeys";
import { addDays, dayLabel, formatDate, nearDate } from "@/lib/domain/dates";
import { MenuItem, MenuRule, Popover } from "../popover";
import { Button, Input, STATE_LABEL, StateRing, cx } from "../ui";
import { useJourney } from "./journey-context";

export const PRIORITIES = [["low", "Low"], ["medium", "Medium"], ["high", "High"], ["urgent", "Urgent"]] as const;
export const priorityLabel = (p: string) => PRIORITIES.find(([v]) => v === p)?.[1] ?? "Medium";
export const isLate = (t: Pick<Task, "status" | "due_date">, today: string) => t.status !== "completed" && !!t.due_date && t.due_date < today;

/** Three bars, more of them filled the more it matters. Urgent also changes colour. */
export function PriorityMark({ priority }: { priority: string }) {
  const n = Math.max(1, ["low", "medium", "high", "urgent"].indexOf(priority) + (priority === "urgent" ? 0 : 1));
  return <svg viewBox="0 0 14 14" className="size-3.5 shrink-0" aria-hidden>{[0, 1, 2].map((i) => <rect key={i} x={1 + i * 4.5} y={9 - i * 3.5} width="3" height={4 + i * 3.5} rx="1" fill={i < n ? (priority === "urgent" ? "var(--color-late-fill)" : "var(--color-soft)") : "var(--color-line)"} />)}</svg>;
}
const CELL = "inline-flex min-h-8 items-center gap-1.5 rounded-md px-2 text-xs whitespace-nowrap transition-colors hover:bg-sunk aria-expanded:bg-sunk";

export function StatusButton({ task: t, className }: { task: Task; className?: string }) {
  const { setStatus } = useJourney();
  const first = t.state === "blocked" ? "blocked" : "ready";
  return (
    <Popover align="end" aria-label={`Status of ${t.title}: ${STATE_LABEL[t.state]}`} className={cx(CELL, "text-soft", className)} button={STATE_LABEL[t.state]}>
      {(close) => ([["todo", STATE_LABEL[first], first], ["in_progress", "In progress", "in_progress"], ["completed", "Completed", "completed"]] as const).map(([v, l, s]) =>
        <MenuItem key={v} checked={t.status === v} icon={<StateRing state={s} size={15} />} onClick={() => { close(); if (t.status !== v) void setStatus(t, v); }}>{l}</MenuItem>)}
    </Popover>
  );
}
export function PriorityButton({ task: t, className, withLabel }: { task: Task; className?: string; withLabel?: boolean }) {
  const { patchTask } = useJourney();
  return (
    <Popover align="end" aria-label={`Priority of ${t.title}: ${priorityLabel(t.priority)}`} data-tip={withLabel ? undefined : `${priorityLabel(t.priority)} priority`} className={cx(CELL, className)} button={<><PriorityMark priority={t.priority} />{withLabel && priorityLabel(t.priority)}</>}>
      {(close) => [...PRIORITIES].reverse().map(([v, l]) => <MenuItem key={v} checked={t.priority === v} icon={<PriorityMark priority={v} />} onClick={() => { close(); if (t.priority !== v) void patchTask(t, { priority: v }); }}>{l}</MenuItem>)}
    </Popover>
  );
}
export function DateButton({ task: t, className }: { task: Task; className?: string }) {
  const { view, patchTask } = useJourney();
  const late = isLate(t, view.today), target = view.journey.target_date;
  return (
    <Popover align="end" aria-label={t.due_date ? `Deadline of ${t.title}: ${formatDate(t.due_date)}` : `Set a deadline for ${t.title}`} className={cx(CELL, "num", late ? "font-medium text-late" : "text-soft", className)} panelClass="w-60 !p-3"
      button={t.due_date ? <>{late && <span>Overdue</span>}{formatDate(t.due_date)}{!late && target && t.status !== "completed" && <span className="hidden xl:inline">{dayLabel(t.due_date, target)}</span>}</> : <><CalendarDays size={14} aria-hidden /><span className="sr-only">No deadline</span></>}>
      {(close) => {
        const set = (d: string | null) => { close(); if (d !== t.due_date) void patchTask(t, { due_date: d }); };
        return (
          <form onSubmit={(e) => { e.preventDefault(); set(String(new FormData(e.currentTarget).get("d")) || null); }}>
            <label className="block text-xs font-medium">Deadline<Input name="d" type="date" defaultValue={t.due_date ?? view.today} data-autofocus className="mt-1.5" /></label>
            <div className="mt-2.5 flex gap-1.5"><Button type="submit" kind="primary" className="!min-h-9 flex-1 !px-3">Set date</Button>{t.due_date && <Button kind="quiet" className="!min-h-9 !px-3" onClick={() => set(null)}>Clear</Button>}</div>
            <MenuRule />
            {([[0, "Today"], [1, "Tomorrow"], [7, "In a week"]] as const).map(([n, l]) => <MenuItem key={n} type="button" onClick={() => set(addDays(view.today, n))}><span className="flex justify-between">{l}<span className="num text-soft">{formatDate(addDays(view.today, n))}</span></span></MenuItem>)}
          </form>
        );
      }}
    </Popover>
  );
}
export function AssigneeButton({ task: t, className }: { task: Task; className?: string }) {
  const { view, patchTask } = useJourney();
  const people = [...new Set(view.tasks.map((x) => x.assignee).filter(Boolean))];
  return (
    <Popover align="end" aria-label={t.assignee ? `${t.assignee} is responsible for ${t.title}` : `Assign ${t.title}`} data-tip={t.assignee || "Assign"} className={cx("inline-flex size-8 items-center justify-center rounded-full text-soft hover:bg-sunk aria-expanded:bg-sunk", className)} panelClass="w-60 !p-3"
      button={t.assignee ? <span className="inline-flex size-6 items-center justify-center rounded-full bg-accent-wash text-[10px] font-semibold text-accent-text">{t.assignee.slice(0, 2).toUpperCase()}</span> : <UserRound size={15} aria-hidden />}>
      {(close) => {
        const set = (a: string) => { close(); if (a !== t.assignee) void patchTask(t, { assignee: a }); };
        return (
          <form onSubmit={(e) => { e.preventDefault(); set(String(new FormData(e.currentTarget).get("a")).trim()); }}>
            <label className="block text-xs font-medium">Person responsible<Input name="a" maxLength={120} defaultValue={t.assignee} placeholder="Name" data-autofocus className="mt-1.5" /></label>
            <Button type="submit" kind="primary" className="mt-2.5 !min-h-9 w-full">Assign</Button>
            {(people.length > 0 || t.assignee) && <MenuRule />}
            {people.map((p) => <MenuItem key={p} type="button" checked={p === t.assignee} onClick={() => set(p)}>{p}</MenuItem>)}
            {t.assignee && <MenuItem type="button" onClick={() => set("")}>Nobody</MenuItem>}
          </form>
        );
      }}
    </Popover>
  );
}
export function CheckButton({ task: t, size = 20, className }: { task: Task; size?: number; className?: string }) {
  const { setStatus, fresh } = useJourney();
  const done = t.status === "completed", label = `${done ? "Reopen" : "Complete"} ${t.title}`;
  return (
    <button type="button" onClick={() => setStatus(t, done ? "todo" : "completed")} aria-label={label} className={cx("group/check relative inline-flex size-9 shrink-0 items-center justify-center rounded-full transition-colors hover:bg-sunk", className)}>
      {done && fresh.has(t.id) && <span aria-hidden className="absolute inset-1.5 animate-halo rounded-full bg-done-fill opacity-0" />}
      <StateRing state={t.state} size={size} animate={fresh.has(t.id)} />
      {!done && <Check size={12} strokeWidth={3} aria-hidden className={cx("absolute opacity-0 transition-opacity group-hover/check:opacity-100", t.state === "in_progress" ? "hidden" : "text-accent-text")} />}
    </button>
  );
}
/** The title, which opens the task, and turns into a field when `editing`. */
export function TaskTitle({ task: t, editing, stop, className }: { task: Task; editing: boolean; stop: () => void; className?: string }) {
  const { openTask, patchTask } = useJourney();
  const [cancelled, setCancelled] = useState(false);
  if (editing) return <input autoFocus aria-label={`Rename ${t.title}`} defaultValue={t.title} maxLength={240} className="field !min-h-8 !px-2 !py-1"
    onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); if (e.key === "Escape") { setCancelled(true); stop(); } }}
    onBlur={(e) => { const v = e.currentTarget.value.trim(); stop(); if (!cancelled && v && v !== t.title) void patchTask(t, { title: v }); }} />;
  return <button type="button" onClick={() => openTask({ id: t.id })} className={cx("text-left transition-colors hover:text-accent-text", t.status === "completed" && "text-soft line-through decoration-edge", className)}>{t.title}</button>;
}
export { nearDate };
