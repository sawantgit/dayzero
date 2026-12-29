import type { StoredStatus, TaskState } from "./graph";

/** A milestone is a finished phase. Its date is the last deadline inside it. */
export type MilestoneState = "completed" | "current" | "started" | "delayed" | "upcoming" | "empty";
type P = { id: string; name: string; description?: string };
type T = { id: string; phase_id: string; status: StoredStatus; state: TaskState; due_date: string | null };

export function milestones<Phase extends P, Task extends T>(phases: Phase[], tasks: Task[], today: string) {
  let found = false;
  return phases.map((p, i) => {
    const own = tasks.filter((t) => t.phase_id === p.id), open = own.filter((t) => t.status !== "completed");
    const late = open.filter((t) => t.due_date && t.due_date < today).length;
    const current = !found && open.length > 0;
    if (current) found = true;
    const started = open.length < own.length || open.some((t) => t.status === "in_progress");
    const state: MilestoneState = !own.length ? "empty" : !open.length ? "completed" : late ? "delayed" : current ? "current" : started ? "started" : "upcoming";
    const due = own.reduce<string | null>((m, t) => (t.due_date && (!m || t.due_date > m) ? t.due_date : m), null);
    return { ...p, number: i + 1, tasks: own, total: own.length, completed: own.length - open.length, percent: own.length ? Math.floor(((own.length - open.length) / own.length) * 100) : 0, late, current, state, due };
  });
}
export const MILESTONE_LABEL: Record<MilestoneState, string> = { completed: "Completed", current: "In progress", started: "In progress", delayed: "Delayed", upcoming: "Upcoming", empty: "No tasks yet" };

const RANK: Record<string, number> = { urgent: 0, high: 1, medium: 2, low: 3 };
/** What Focus Mode shows: tasks that can be worked on now. Overdue first, then the nearest deadline, then priority. */
export function focusQueue<Task extends T & { priority: string }>(tasks: Task[], today: string) {
  const key = (t: Task) => [t.due_date && t.due_date < today ? 0 : 1, t.due_date ?? "9999", RANK[t.priority] ?? 2] as const;
  return tasks.filter((t) => t.state === "ready" || t.state === "in_progress").sort((a, b) => {
    const x = key(a), y = key(b);
    return x[0] - y[0] || x[1].localeCompare(y[1]) || x[2] - y[2];
  });
}
