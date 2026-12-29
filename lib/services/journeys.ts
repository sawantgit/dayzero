import type { z } from "zod";
import { many, one, tx } from "../db";
import type { Ctx } from "../auth";
import { AppError } from "../errors";
import type * as S from "../schemas";
import { addDays, daysBetween } from "../domain/dates";
import { dependencyMap, taskState, type Edge, type StoredStatus, type TaskState } from "../domain/graph";
import { budgetSummary, progressSummary } from "../domain/metrics";
import { DEFAULT_PHASES, getTemplate, templateTasks } from "../domain/templates";
import { JOURNEY_COLS, log, mutate, ownedJourney, updateRow, type Journey } from "./core";

export type Phase = { id: string; name: string; description: string; position: number };
export type Task = {
  id: string; phase_id: string; title: string; description: string; category: string; priority: string; status: StoredStatus;
  due_date: string | null; estimated_cost: number | null; actual_cost: number | null; assignee: string; notes: string; position: number;
  completed_at: Date | null; dependencies: string[]; state: TaskState;
};
export type BudgetItem = { id: string; task_id: string | null; category: string; description: string; estimated_amount: number; actual_amount: number | null; payment_status: string; vendor: string };
export type Doc = { id: string; task_id: string | null; name: string; category: string; status: string; mime_type: string; size_bytes: number; uploaded_at: Date };
export type Activity = { id: number; source: string; kind: string; summary: string; created_at: Date };
export type ShareLink = { id: string; token: string; access_type: string; created_at: Date };

export const DOC_COLS = `id, task_id, name, category, status, mime_type, size_bytes, uploaded_at`;

/** Plan and figures for a journey the caller has already been cleared to read. */
export async function loadPlan(j: Journey, today: string) {
  const [phases, rawTasks, edges, budgetItems] = await Promise.all([
    many<Phase>(`SELECT id, name, description, position FROM phases WHERE journey_id = $1 ORDER BY position, created_at`, [j.id]),
    many<Omit<Task, "dependencies" | "state">>(
      `SELECT t.id, t.phase_id, t.title, t.description, t.category, t.priority, t.status, t.due_date, t.estimated_cost, t.actual_cost, t.assignee, t.notes, t.position, t.completed_at
       FROM tasks t JOIN phases p ON p.id = t.phase_id WHERE t.journey_id = $1 ORDER BY p.position, t.position, t.created_at`, [j.id]),
    many<Edge>(`SELECT task_id, depends_on_id FROM task_dependencies WHERE journey_id = $1`, [j.id]),
    many<BudgetItem>(`SELECT id, task_id, category, description, estimated_amount, actual_amount, payment_status, vendor FROM budget_items WHERE journey_id = $1 ORDER BY created_at, id`, [j.id]),
  ]);
  const status = new Map(rawTasks.map((t) => [t.id, t.status]));
  const deps = dependencyMap(edges);
  const tasks: Task[] = rawTasks.map((t) => {
    const d = deps.get(t.id) ?? [];
    return { ...t, dependencies: d, state: taskState(t.status, d.map((x) => status.get(x)!)) };
  });
  return { journey: j, phases, tasks, budget_items: budgetItems, progress: progressSummary(phases, tasks, today), budget: budgetSummary(j.budget, budgetItems, tasks) };
}

export async function getJourney(ctx: Ctx, id: string) {
  return loadPlan(await ownedJourney(ctx, id), ctx.today);
}
export async function getWorkspaceView(ctx: Ctx, id: string) {
  const plan = await getJourney(ctx, id);
  const [documents, activity, share_links] = await Promise.all([
    many<Doc>(`SELECT ${DOC_COLS} FROM documents WHERE journey_id = $1 ORDER BY uploaded_at DESC`, [id]),
    many<Activity>(`SELECT id, source, kind, summary, created_at FROM activity_events WHERE journey_id = $1 ORDER BY id DESC LIMIT 100`, [id]),
    many<ShareLink>(`SELECT id, token, access_type, created_at FROM share_links WHERE journey_id = $1 AND revoked_at IS NULL ORDER BY created_at DESC`, [id]),
  ]);
  return { ...plan, documents, activity, share_links, today: ctx.today };
}
export type JourneyView = Awaited<ReturnType<typeof getWorkspaceView>>;

export type JourneyListItem = Journey & { total: number; completed: number; overdue: number; actual: number };
export async function listJourneys(ctx: Ctx, query = ""): Promise<JourneyListItem[]> {
  return many<JourneyListItem>(
    `SELECT ${JOURNEY_COLS}, t.total, t.completed, t.overdue FROM journeys j
     JOIN workspaces w ON w.id = j.workspace_id
     CROSS JOIN LATERAL (SELECT count(*) AS total, count(*) FILTER (WHERE status = 'completed') AS completed,
       count(*) FILTER (WHERE status <> 'completed' AND due_date < $2) AS overdue FROM tasks WHERE journey_id = j.id) t
     WHERE w.owner_id = $1 AND ($3 = '' OR position(lower($3) in lower(j.title || ' ' || j.business_type || ' ' || j.location || ' ' || j.description)) > 0)
     ORDER BY (j.status = 'active') DESC, j.updated_at DESC LIMIT 200`, [ctx.userId, ctx.today, query]);
}

export async function overview(ctx: Ctx) {
  const [journeys, tracks, upcoming, activity] = await Promise.all([
    listJourneys(ctx),
    phaseTracks(ctx),
    many<{ id: string; title: string; due_date: string; journey_id: string; journey_title: string; target_date: string | null }>(
      `SELECT t.id, t.title, t.due_date, j.id AS journey_id, j.title AS journey_title, j.target_date FROM tasks t
       JOIN journeys j ON j.id = t.journey_id JOIN workspaces w ON w.id = j.workspace_id
       WHERE w.owner_id = $1 AND j.status = 'active' AND t.status <> 'completed' AND t.due_date IS NOT NULL ORDER BY t.due_date, t.position LIMIT 8`, [ctx.userId]),
    many<Activity & { journey_id: string; journey_title: string }>(
      `SELECT a.id, a.source, a.kind, a.summary, a.created_at, j.id AS journey_id, j.title AS journey_title FROM activity_events a
       JOIN journeys j ON j.id = a.journey_id JOIN workspaces w ON w.id = j.workspace_id WHERE w.owner_id = $1 ORDER BY a.id DESC LIMIT 10`, [ctx.userId]),
  ]);
  return { journeys, tracks, upcoming, activity };
}

export type Track = { id: string; journey_id: string; name: string; total: number; completed: number; overdue: number; due: string | null };
/** Every phase of the caller's journeys with its counts, for the progress tracks on journey cards. */
export const phaseTracks = (ctx: Ctx) =>
  many<Track>(
    `SELECT p.id, p.journey_id, p.name, count(t.id) AS total, count(t.id) FILTER (WHERE t.status = 'completed') AS completed,
       count(t.id) FILTER (WHERE t.status <> 'completed' AND t.due_date < $2) AS overdue, max(t.due_date) AS due
     FROM phases p JOIN journeys j ON j.id = p.journey_id JOIN workspaces w ON w.id = j.workspace_id LEFT JOIN tasks t ON t.phase_id = p.id
     WHERE w.owner_id = $1 GROUP BY p.id ORDER BY p.position, p.created_at`, [ctx.userId, ctx.today]);

/** What the search and the notification panel need: journey names, deadlines that are close or past, and changes made through a connection. */
export async function workspaceIndex(ctx: Ctx) {
  const [journeys, due, changes] = await Promise.all([
    many<{ id: string; title: string; business_type: string; status: string }>(
      `SELECT j.id, j.title, j.business_type, j.status FROM journeys j JOIN workspaces w ON w.id = j.workspace_id WHERE w.owner_id = $1 ORDER BY (j.status = 'active') DESC, j.updated_at DESC LIMIT 200`, [ctx.userId]),
    many<{ id: string; title: string; due_date: string; journey_id: string; journey_title: string }>(
      `SELECT t.id, t.title, t.due_date, j.id AS journey_id, j.title AS journey_title FROM tasks t JOIN journeys j ON j.id = t.journey_id JOIN workspaces w ON w.id = j.workspace_id
       WHERE w.owner_id = $1 AND j.status = 'active' AND t.status <> 'completed' AND t.due_date <= $2 ORDER BY t.due_date DESC, t.position LIMIT 30`, [ctx.userId, addDays(ctx.today, 3)]),
    many<{ id: number; source: string; summary: string; created_at: Date; journey_id: string; journey_title: string }>(
      `SELECT a.id, a.source, a.summary, a.created_at, j.id AS journey_id, j.title AS journey_title FROM activity_events a JOIN journeys j ON j.id = a.journey_id JOIN workspaces w ON w.id = j.workspace_id
       WHERE w.owner_id = $1 AND a.source <> 'web' AND a.created_at > now() - interval '7 days' ORDER BY a.id DESC LIMIT 12`, [ctx.userId]),
  ]);
  return { today: ctx.today, journeys, due, changes };
}
export type WorkspaceIndex = Awaited<ReturnType<typeof workspaceIndex>>;

type CreateInput = z.infer<typeof S.journeyCreate>;
type CreateOptions = { template?: string; idempotencyKey?: string; dedupeByTitle?: boolean };

export async function createJourney(ctx: Ctx, input: CreateInput, opts: CreateOptions = {}): Promise<{ journey: Journey; created: boolean }> {
  const template = opts.template ? getTemplate(opts.template) : undefined;
  if (opts.template && !template) throw new AppError("invalid_input", "Unknown starting plan.");
  return tx(async (db) => {
    // Lock the workspace so two identical requests cannot both pass the duplicate check.
    await db.query(`SELECT 1 FROM workspaces WHERE id = $1 AND owner_id = $2 FOR UPDATE`, [ctx.workspaceId, ctx.userId]);
    const existing =
      (opts.idempotencyKey && (await one<Journey>(`SELECT ${JOURNEY_COLS} FROM journeys j WHERE workspace_id = $1 AND idempotency_key = $2`, [ctx.workspaceId, opts.idempotencyKey], db))) ||
      (opts.dedupeByTitle && (await one<Journey>(`SELECT ${JOURNEY_COLS} FROM journeys j WHERE workspace_id = $1 AND lower(title) = lower($2) AND status <> 'archived' ORDER BY created_at DESC LIMIT 1`, [ctx.workspaceId, input.title], db)));
    if (existing) return { journey: existing, created: false };

    const j = (await one<Journey>(
      `INSERT INTO journeys AS j (workspace_id, title, business_type, description, project_description, location, currency, budget, target_date, stage, status, idempotency_key)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING ${JOURNEY_COLS}`,
      [ctx.workspaceId, input.title, input.business_type ?? "", input.description ?? "", input.project_description ?? "", input.location ?? "", input.currency ?? "INR",
        input.budget ?? null, input.target_date ?? null, input.stage ?? "idea", input.status ?? "active", opts.idempotencyKey ?? null], db))!;
    await log(db, ctx, j.id, "journey_created", `Created the journey “${j.title}”`);

    if (template) {
      const phaseIds = (await many<{ id: string; position: number }>(
        `INSERT INTO phases (journey_id, name, description, position) SELECT $1, n, d, o FROM unnest($2::text[], $3::text[]) WITH ORDINALITY u(n, d, o) RETURNING id, position`,
        [j.id, DEFAULT_PHASES.map((p) => p.name), DEFAULT_PHASES.map((p) => p.description)], db)).sort((a, b) => a.position - b.position).map((r) => r.id);
      const list = templateTasks(template);
      const span = j.target_date ? Math.max(0, daysBetween(ctx.today, j.target_date)) : null;
      const ids = new Map<string, string>();
      let pos = 0;
      for (const t of list) {
        const due = span === null ? null : j.target_date! < ctx.today ? j.target_date : addDays(ctx.today, Math.round(span * t.at));
        const row = await one<{ id: string }>(
          `INSERT INTO tasks (journey_id, phase_id, title, description, category, priority, due_date, position) VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id`,
          [j.id, phaseIds[t.phase], t.title, t.description, t.category, t.priority ?? "medium", due, ++pos], db);
        ids.set(t.key, row!.id);
      }
      const edges = list.flatMap((t) => (t.deps ?? []).map((d) => [ids.get(t.key)!, ids.get(d)!] as const));
      await db.query(`INSERT INTO task_dependencies (journey_id, task_id, depends_on_id) SELECT $1, a, b FROM unnest($2::uuid[], $3::uuid[]) u(a, b)`,
        [j.id, edges.map((e) => e[0]), edges.map((e) => e[1])]);
      await log(db, ctx, j.id, "plan_created", `Added the “${template.name}” starting plan with ${list.length} tasks`);
    }
    return { journey: j, created: true };
  });
}

const FIELD_NAMES: Record<string, string> = { business_type: "business category", target_date: "launch date", project_description: "project description" };
export async function updateJourney(ctx: Ctx, id: string, input: z.infer<typeof S.journeyUpdate>): Promise<Journey> {
  const keys = Object.keys(input);
  if (!keys.length) throw new AppError("invalid_input", "Nothing to update.");
  await mutate(ctx, id, async (db) => {
    await updateRow(db, "journeys", id, input, ["title", "business_type", "description", "project_description", "location", "currency", "budget", "target_date", "stage", "status"]);
    await log(db, ctx, id, "journey_updated", `Updated the journey's ${keys.map((k) => FIELD_NAMES[k] ?? k).join(", ")}`);
  });
  return ownedJourney(ctx, id);
}

export async function deleteJourney(ctx: Ctx, id: string) {
  await ownedJourney(ctx, id);
  await many(`DELETE FROM journeys j USING workspaces w WHERE w.id = j.workspace_id AND j.id = $1 AND w.owner_id = $2`, [id, ctx.userId]);
}
export async function journeyRevision(ctx: Ctx, id: string) {
  return { revision: (await ownedJourney(ctx, id)).revision };
}
