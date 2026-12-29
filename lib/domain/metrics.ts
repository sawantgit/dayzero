import type { StoredStatus, TaskState } from "./graph";

type MetricTask = {
  id: string; title: string; phase_id: string; status: StoredStatus; state: TaskState;
  due_date: string | null; estimated_cost: number | null; actual_cost: number | null;
};
type MetricItem = { task_id: string | null; estimated_amount: number; actual_amount: number | null; payment_status: string };

// Money is summed in whole paise/cents so totals never drift.
const minor = (n: number | null) => Math.round((n ?? 0) * 100);
const major = (n: number) => n / 100;

/**
 * Budget rules:
 * - Budget lines are the ledger. A task's own cost counts only while no budget line is linked to
 *   that task, so the same expense is never counted twice.
 * - remaining = journey budget - actual spend
 * - variance  = estimated - actual, over expenses that have an actual (positive: under estimate)
 * - pending   = the unspent part of every expense that is not fully paid
 */
export function budgetSummary(budget: number | null, items: MetricItem[], tasks: MetricTask[]) {
  const itemised = new Set(items.map((i) => i.task_id).filter(Boolean));
  const lines = [
    ...items.map((i) => ({ est: i.estimated_amount, act: i.actual_amount, paid: i.payment_status === "paid" })),
    ...tasks
      .filter((t) => !itemised.has(t.id) && (t.estimated_cost !== null || t.actual_cost !== null))
      .map((t) => ({ est: t.estimated_cost ?? 0, act: t.actual_cost, paid: t.actual_cost !== null })),
  ];
  let est = 0, act = 0, variance = 0, pending = 0, pendingCount = 0;
  for (const l of lines) {
    est += minor(l.est);
    act += minor(l.act);
    if (l.act !== null) variance += minor(l.est) - minor(l.act);
    if (!l.paid) {
      pending += Math.max(0, minor(l.est) - minor(l.act));
      pendingCount += 1;
    }
  }
  const total = budget === null ? null : minor(budget);
  return {
    budget,
    estimated: major(est),
    actual: major(act),
    remaining: total === null ? null : major(total - act),
    unallocated: total === null ? null : major(total - est),
    variance: major(variance),
    pending: major(pending),
    pending_count: pendingCount,
    utilisation_percent: total ? Math.round((act / total) * 1000) / 10 : null,
    planned_percent: total ? Math.round((est / total) * 1000) / 10 : null,
  };
}

/** The same lines as budgetSummary, grouped. Costs set on tasks form their own group so the groups always add up to the totals. */
export function budgetByCategory(items: (MetricItem & { category: string })[], tasks: MetricTask[]) {
  const itemised = new Set(items.map((i) => i.task_id).filter(Boolean));
  const groups = new Map<string, { name: string; est: number; act: number; count: number }>();
  const add = (name: string, est: number | null, act: number | null) => {
    const k = name.trim().toLowerCase(), g = groups.get(k) ?? { name: name.trim(), est: 0, act: 0, count: 0 };
    g.est += minor(est); g.act += minor(act); g.count += 1; groups.set(k, g);
  };
  for (const i of items) add(i.category, i.estimated_amount, i.actual_amount);
  for (const t of tasks) if (!itemised.has(t.id) && (t.estimated_cost !== null || t.actual_cost !== null)) add("Costs set on tasks", t.estimated_cost, t.actual_cost);
  return [...groups.values()].map((g) => ({ category: g.name, estimated: major(g.est), actual: major(g.act), count: g.count })).sort((a, b) => Math.max(b.estimated, b.actual) - Math.max(a.estimated, a.actual));
}

export function progressSummary(phases: { id: string; name: string }[], tasks: MetricTask[], today: string) {
  const open = tasks.filter((t) => t.status !== "completed");
  const pct = (list: MetricTask[]) =>
    // Floor, so 100% always means every task is done.
    list.length ? Math.floor((list.filter((t) => t.status === "completed").length / list.length) * 100) : 0;
  const byDue = (a: MetricTask, b: MetricTask) => a.due_date!.localeCompare(b.due_date!);
  const brief = (t: MetricTask) => ({ id: t.id, title: t.title, due_date: t.due_date!, state: t.state });
  const active = phases.find((p) => open.some((t) => t.phase_id === p.id));
  return {
    completion_percent: pct(tasks),
    active_phase: active ? { id: active.id, name: active.name } : null,
    counts: {
      total: tasks.length,
      completed: tasks.length - open.length,
      pending: open.length,
      in_progress: tasks.filter((t) => t.state === "in_progress").length,
      ready: tasks.filter((t) => t.state === "ready").length,
      blocked: tasks.filter((t) => t.state === "blocked").length,
      overdue: open.filter((t) => t.due_date && t.due_date < today).length,
    },
    overdue: open.filter((t) => t.due_date && t.due_date < today).sort(byDue).map(brief),
    upcoming: open.filter((t) => t.due_date && t.due_date >= today).sort(byDue).slice(0, 6).map(brief),
    phases: phases.map((p) => {
      const own = tasks.filter((t) => t.phase_id === p.id);
      return { id: p.id, name: p.name, total: own.length, completed: own.filter((t) => t.status === "completed").length, completion_percent: pct(own) };
    }),
  };
}
export type BudgetSummary = ReturnType<typeof budgetSummary>;
export type ProgressSummary = ReturnType<typeof progressSummary>;
