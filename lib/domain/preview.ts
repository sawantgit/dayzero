import { addDays } from "./dates";
import { taskState, type StoredStatus, type TaskState } from "./graph";
import { DEFAULT_PHASES, getTemplate, templateTasks } from "./templates";

/** Landing-page examples use the product's own starting plans, so visitors see what they would get. */
export type PreviewPlan = { id: string; label: string; goal: string; days: number; phases: string[]; tasks: { id: string; phase: number; title: string; at: number; deps: string[] }[] };
const GOALS: [string, string, string, number][] = [
  ["cafe", "Coffee shop", "Open a speciality coffee shop in Bengaluru", 120], ["clothing", "Clothing brand", "Launch my own clothing brand online", 150],
  ["agency", "Digital agency", "Start a two-person digital agency", 60], ["home", "Home business", "Sell homemade pickles from my kitchen", 45],
];
export const previewPlans = (): PreviewPlan[] => GOALS.map(([id, label, goal, days]) => ({ id, label, goal, days, phases: DEFAULT_PHASES.map((p) => p.name), tasks: templateTasks(getTemplate(id)!).map((t) => ({ id: t.key, phase: t.phase, title: t.title, at: t.at, deps: t.deps ?? [] })) }));

/** The café plan as it would stand 45 days in, with example costs. */
export function exampleJourney(today: string) {
  const start = addDays(today, -45), target = addDays(start, 120), list = templateTasks(getTemplate("cafe")!);
  const status = new Map<string, StoredStatus>(list.map((t) => [t.key, t.at * 120 < 44 ? "completed" : ["suppliers", "fitout"].includes(t.key) ? "in_progress" : "todo"]));
  const tasks = list.map((t) => ({ id: t.key, phase_id: String(t.phase), title: t.title, description: "", category: t.category, priority: t.priority ?? "medium", status: status.get(t.key)!, due_date: addDays(start, Math.round(120 * t.at)), estimated_cost: null, actual_cost: null, assignee: "", notes: "", position: 0, completed_at: null, dependencies: t.deps ?? [], state: taskState(status.get(t.key)!, (t.deps ?? []).map((d) => status.get(d)!)) as TaskState }));
  const item = (category: string, estimated_amount: number, actual_amount: number | null, payment_status: string) => ({ task_id: null, category, estimated_amount, actual_amount, payment_status });
  return { today, start, target, tasks, items: [item("Premises", 400000, 270000, "partially_paid"), item("Equipment", 260000, null, "unpaid"), item("People", 60000, null, "unpaid"), item("Marketing", 35000, 12000, "partially_paid"), item("Legal", 35000, 13500, "partially_paid")] };
}
