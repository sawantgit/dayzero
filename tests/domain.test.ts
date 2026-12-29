import { describe, expect, it } from "vitest";
import { addDays, dayLabel, daysBetween, isIsoDate, todayIn } from "@/lib/domain/dates";
import { deviceName, placeName } from "@/lib/domain/device";
import { findCycle, layers, taskState } from "@/lib/domain/graph";
import { focusQueue, milestones } from "@/lib/domain/milestones";
import { budgetByCategory, budgetSummary, progressSummary } from "@/lib/domain/metrics";
import { TEMPLATES, templateTasks } from "@/lib/domain/templates";

const e = (task_id: string, depends_on_id: string) => ({ task_id, depends_on_id });
const task = (id: string, o: object = {}) => ({ id, title: id, phase_id: "p1", status: "todo" as const, state: "ready" as const, due_date: null, estimated_cost: null, actual_cost: null, ...o });

describe("dates", () => {
  it("rejects impossible dates", () => { expect(isIsoDate("2027-02-29")).toBe(false); expect(isIsoDate("2028-02-29")).toBe(true); expect(isIsoDate("1/2/2027")).toBe(false); });
  it("counts across year ends", () => { expect(addDays("2026-12-31", 1)).toBe("2027-01-01"); expect(daysBetween("2026-12-29", "2027-01-15")).toBe(17); });
  it("labels days from launch", () => { expect(dayLabel("2027-01-01", "2027-01-11")).toBe("Day −10"); expect(dayLabel("2027-01-11", "2027-01-11")).toBe("Day 0"); });
  it("uses the person's time zone", () => { const t = new Date("2026-12-29T20:00:00Z"); expect(todayIn("Asia/Kolkata", t)).toBe("2026-12-30"); expect(todayIn("America/New_York", t)).toBe("2026-12-29"); });
});
describe("where a login came from", () => {
  it.each([["Mozilla/5.0 (iPhone; CPU iPhone OS 19_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/19.1 Mobile/15E148 Safari/604.1", "Safari on iPhone"], ["Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36 Edg/143.0.0.0", "Edge on Windows"], ["Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:145.0) Gecko/20100101 Firefox/145.0", "Firefox on Mac"], ["node", "Another app"], [null, null]])("names %j", (ua, name) => expect(deviceName(ua)).toBe(name));
  it("names the town and country, and copes with nonsense", () => { expect(placeName("New%20Delhi", "IN")).toBe("New Delhi, India"); expect(placeName(null, "IN")).toBe("India"); expect(placeName("%E0%A4%A", "<b>")).toBeNull(); expect(placeName(null, null)).toBeNull(); });
});
describe("dependencies", () => {
  const edges = [e("bank", "register"), e("payments", "bank")];
  it("finds direct and long loops", () => { expect(findCycle(edges, "register", ["payments"])).toEqual(["register", "payments", "bank", "register"]); expect(findCycle(edges, "a", ["a"])).toBeTruthy(); });
  it("allows valid links and replacing a task's own links", () => { expect(findCycle(edges, "payments", ["register"])).toBeNull(); expect(findCycle([e("a", "b")], "a", ["c"])).toBeNull(); });
  it("derives state", () => { expect(taskState("todo", ["completed", "todo"])).toBe("blocked"); expect(taskState("todo", ["completed"])).toBe("ready"); expect(taskState("todo", [])).toBe("ready"); expect(taskState("in_progress", ["todo"])).toBe("in_progress"); });
  it("puts every prerequisite in an earlier column", () => { const d = layers(["payments", "bank", "register"], edges); expect([d.get("register"), d.get("bank"), d.get("payments")]).toEqual([0, 1, 2]); });
});
describe("budget", () => {
  it("never counts a task cost twice", () => {
    const b = budgetSummary(1000, [{ task_id: "t1", estimated_amount: 300, actual_amount: 350, payment_status: "paid" }], [task("t1", { estimated_cost: 300 }), task("t2", { estimated_cost: 100.1 })]);
    expect(b).toMatchObject({ estimated: 400.1, actual: 350, remaining: 650, unallocated: 599.9, variance: -50, pending: 100.1, pending_count: 1, utilisation_percent: 35 });
  });
  it("adds decimals exactly and handles no budget", () => {
    const item = (n: number) => ({ task_id: null, estimated_amount: n, actual_amount: null, payment_status: "unpaid" });
    expect(budgetSummary(null, [item(0.1), item(0.2)], [])).toMatchObject({ estimated: 0.3, remaining: null, utilisation_percent: null });
  });
  it("keeps the unpaid part of a partly paid item pending", () => expect(budgetSummary(100, [{ task_id: null, estimated_amount: 80, actual_amount: 30, payment_status: "partially_paid" }], []).pending).toBe(50));
});
describe("budget by category", () => {
  it("adds up to the same totals as the summary, whatever the spelling", () => {
    const item = (category: string, est: number, act: number | null, task_id: string | null = null) => ({ category, task_id, estimated_amount: est, actual_amount: act, payment_status: "unpaid" });
    const items = [item("Legal", 10.1, 5), item("legal ", 20.2, null), item("Stock", 100, 40, "t1")], tasks = [task("t1", { estimated_cost: 100 }), task("t2", { estimated_cost: 7 })];
    const groups = budgetByCategory(items, tasks), sum = budgetSummary(null, items, tasks);
    expect(groups.map((g) => [g.category, g.estimated, g.count])).toEqual([["Stock", 100, 1], ["Legal", 30.3, 2], ["Costs set on tasks", 7, 1]]);
    expect(groups.reduce((n, g) => n + g.estimated, 0)).toBeCloseTo(sum.estimated, 2); expect(groups.reduce((n, g) => n + g.actual, 0)).toBeCloseTo(sum.actual, 2);
  });
});
describe("milestones", () => {
  const phases = ["p1", "p2", "p3", "p4", "p5"].map((id) => ({ id, name: id })), done = { status: "completed", state: "completed" };
  it("names one current phase, and tells late, started, untouched and empty ones apart", () => {
    const m = milestones(phases, [task("a", { ...done, due_date: "2026-12-01" }), task("b", { phase_id: "p2" }), task("c", { phase_id: "p3", due_date: "2026-12-31" }), task("d", { ...done, phase_id: "p4", due_date: "2027-02-01" }), task("d2", { phase_id: "p4", due_date: "2027-01-20" })], "2027-01-01");
    expect(m.map((x) => x.state)).toEqual(["completed", "current", "delayed", "started", "empty"]); expect(m.filter((x) => x.current).map((x) => x.id)).toEqual(["p2"]);
    expect(m[3]).toMatchObject({ due: "2027-02-01", percent: 50, completed: 1, total: 2 });
  });
  it("focuses on overdue work first, then the nearest deadline, and never on blocked or finished tasks", () => {
    const t = (id: string, o: object) => ({ ...task(id, o), priority: "medium", ...o }) as ReturnType<typeof task> & { priority: string };
    expect(focusQueue([t("none", {}), t("soon", { due_date: "2027-01-02" }), t("soonUrgent", { due_date: "2027-01-02", priority: "urgent" }), t("blocked", { state: "blocked", due_date: "2026-12-01" }), t("late", { due_date: "2026-12-30" }), t("done", { ...done, due_date: "2026-12-01" })], "2027-01-01").map((x) => x.id)).toEqual(["late", "soonUrgent", "soon", "none"]);
  });
});
describe("progress", () => {
  it("only reaches 100% when everything is done", () => {
    const many = Array.from({ length: 300 }, (_, i) => task(`${i}`, i ? { status: "completed", state: "completed" } : {}));
    expect(progressSummary([{ id: "p1", name: "One" }], many, "2027-01-01").completion_percent).toBe(99);
  });
  it("finds the active phase and overdue tasks", () => {
    const p = progressSummary([{ id: "p1", name: "One" }, { id: "p2", name: "Two" }], [task("a", { status: "completed", state: "completed" }), task("b", { phase_id: "p2", due_date: "2026-12-31" }), task("c", { phase_id: "p2", due_date: "2027-01-01" })], "2027-01-01");
    expect(p.active_phase?.name).toBe("Two"); expect(p.overdue.map((t) => t.id)).toEqual(["b"]); expect(p.upcoming.map((t) => t.id)).toEqual(["c"]);
  });
});
describe.each(TEMPLATES)("starting plan: $name", (t) => {
  const tasks = templateTasks(t);
  it("has unique keys, real dependencies, no loops, and deadlines that respect them", () => {
    const at = new Map(tasks.map((x) => [x.key, x.at]));
    expect(at.size).toBe(tasks.length);
    const edges = tasks.flatMap((x) => (x.deps ?? []).map((d) => e(x.key, d)));
    for (const x of tasks) { expect(findCycle(edges, x.key, x.deps ?? [])).toBeNull(); for (const d of x.deps ?? []) { expect(at.has(d)).toBe(true); expect(at.get(d)!, `${x.key} after ${d}`).toBeLessThanOrEqual(x.at); } }
    expect(new Set(tasks.map((x) => x.phase)).size).toBe(9);
  });
});
