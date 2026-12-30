import { z } from "zod";
import { isIsoDate } from "./domain/dates";
import { CURRENCIES } from "./domain/money";
import { PAGES } from "./domain/pages";

/** One set of rules for the web API and the MCP tools. */
const text = (max: number) => z.string().trim().max(max);
export const id = z.uuid();
export const date = z.string().refine(isIsoDate, "Use a real date in YYYY-MM-DD format");
export const amount = z.number().min(0).max(999_999_999_999).refine((n) => Math.abs(n * 100 - Math.round(n * 100)) < 1e-4, "Use at most two decimal places");
export const priority = z.enum(["low", "medium", "high", "urgent"]);
export const taskStatus = z.enum(["todo", "in_progress", "completed"]);
export const stage = z.enum(["idea", "validating", "setting_up", "ready", "open"]);
export const journeyStatus = z.enum(["active", "paused", "completed", "archived"]);
export const accessType = z.enum(["plan", "plan_and_budget"]);
export const paymentStatus = z.enum(["unpaid", "partially_paid", "paid"]);
export const documentStatus = z.enum(["draft", "ready", "submitted", "approved"]);
export const idempotencyKey = text(120).min(1);

const journeyFields = {
  title: text(160).min(1, "Give the journey a name"),
  business_type: text(80),
  description: text(4000),
  project_description: text(8000),
  location: text(160),
  currency: z.enum(CURRENCIES),
  budget: amount.nullable(),
  target_date: date.nullable(),
  stage, status: journeyStatus,
};
export const journeyCreate = z.object(journeyFields).partial().required({ title: true });
export const journeyUpdate = z.strictObject(journeyFields).partial();

export const phaseCreate = z.object({ name: text(160).min(1), description: text(2000).optional(), position: z.number().int().min(1).max(200).optional() });
export const phaseUpdate = z.strictObject({ name: text(160).min(1), description: text(2000), position: z.number().int().min(1).max(200) }).partial();

const taskFields = {
  title: text(240).min(1, "Give the task a title"),
  description: text(4000),
  category: text(80),
  priority, status: taskStatus,
  due_date: date.nullable(),
  estimated_cost: amount.nullable(),
  actual_cost: amount.nullable(),
  assignee: text(120),
  notes: text(8000),
  dependencies: z.array(id).max(50),
};
export const taskCreate = z.object({ ...taskFields, phase_id: id }).partial().required({ title: true, phase_id: true });
export const taskUpdate = z.strictObject({ ...taskFields, phase_id: id, position: z.number().int().min(1).max(1000) }).partial();

const budgetFields = {
  category: text(80).min(1, "Choose a category"),
  description: text(400),
  estimated_amount: amount,
  actual_amount: amount.nullable(),
  payment_status: paymentStatus,
  vendor: text(160),
  task_id: id.nullable(),
};
export const budgetCreate = z.object(budgetFields).partial().required({ category: true });
export const budgetUpdate = z.strictObject(budgetFields).partial();

export const documentMeta = z.object({
  name: text(200).min(1), category: text(80).optional(), status: documentStatus.optional(), task_id: id.nullable().optional(),
});
export const documentUpdate = z.strictObject({ name: text(200).min(1), category: text(80), status: documentStatus, task_id: id.nullable() }).partial();

export const email = z.string().trim().toLowerCase().max(254).pipe(z.email("Enter a valid email address"));
export const password = z.string().min(10, "Use at least 10 characters").max(200);
export const timezone = z.string().max(64).refine((tz) => { try { new Intl.DateTimeFormat("en", { timeZone: tz }); return true; } catch { return false; } }, "Unknown time zone");
export const register = z.object({ name: text(80).min(1, "Enter your name"), email, password, timezone: timezone.optional() });
export const login = z.object({ email, password: z.string().max(200) });
export const profile = z.strictObject({ name: text(80).min(1), timezone, workspace_name: text(80).min(1), onboarded: z.literal(true) }).partial();
export const passwordReset = z.object({ email, password, code: z.string().transform((s) => s.replace(/\s/g, "")).pipe(z.string().regex(/^\d{6}$/, "Enter the 6 digits from the email")) });
export const passwordChange = z.object({ current_password: z.string().max(200), new_password: password });
export const pulse = z.strictObject({ id, page: z.enum(PAGES), load_ms: z.int().min(1).max(120_000).optional() });
