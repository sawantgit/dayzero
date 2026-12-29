import type { z } from "zod";
import { many, one, type Db } from "../db";
import type { Ctx } from "../auth";
import { AppError, notFound } from "../errors";
import type * as S from "../schemas";
import { findCycle, type Edge } from "../domain/graph";
import { formatDate } from "../domain/dates";
import { getJourney, type Phase } from "./journeys";
import { journeyIdOf, log, mutate, place, updateRow } from "./core";

export type CreateOptions = { idempotencyKey?: string; dedupe?: boolean };

export async function addPhase(ctx: Ctx, journeyId: string, input: z.infer<typeof S.phaseCreate>, opts: CreateOptions = {}) {
  return mutate(ctx, journeyId, async (db) => {
    const cols = `id, name, description, position`;
    const existing =
      (opts.idempotencyKey && (await one<Phase>(`SELECT ${cols} FROM phases WHERE journey_id = $1 AND idempotency_key = $2`, [journeyId, opts.idempotencyKey], db))) ||
      (opts.dedupe && (await one<Phase>(`SELECT ${cols} FROM phases WHERE journey_id = $1 AND lower(name) = lower($2)`, [journeyId, input.name], db)));
    if (existing) return { phase: existing, created: false };
    const { n } = (await one<{ n: number }>(`SELECT count(*) AS n FROM phases WHERE journey_id = $1`, [journeyId], db))!;
    if (n >= 50) throw new AppError("invalid_input", "A journey can have at most 50 phases.");
    const { id } = (await one<{ id: string }>(`INSERT INTO phases (journey_id, name, description, position, idempotency_key) VALUES ($1,$2,$3,$4,$5) RETURNING id`,
      [journeyId, input.name, input.description ?? "", n + 1, opts.idempotencyKey ?? null], db))!;
    if (input.position) await place(db, "phases", "journey_id", journeyId, id, input.position - 1);
    await log(db, ctx, journeyId, "phase_added", `Added the phase “${input.name}”`);
    return { phase: (await one<Phase>(`SELECT ${cols} FROM phases WHERE id = $1`, [id], db))!, created: true };
  });
}

export async function updatePhase(ctx: Ctx, id: string, input: z.infer<typeof S.phaseUpdate>) {
  const journeyId = await journeyIdOf(ctx, "phases", id);
  await mutate(ctx, journeyId, async (db) => {
    await updateRow(db, "phases", id, input, ["name", "description"]);
    if (input.position) await place(db, "phases", "journey_id", journeyId, id, input.position - 1);
    const p = await one<{ name: string }>(`SELECT name FROM phases WHERE id = $1`, [id], db);
    await log(db, ctx, journeyId, "phase_updated", `Updated the phase “${p!.name}”`);
  });
}
export async function deletePhase(ctx: Ctx, id: string) {
  const journeyId = await journeyIdOf(ctx, "phases", id);
  await mutate(ctx, journeyId, async (db) => {
    const p = await one<{ name: string }>(`DELETE FROM phases WHERE id = $1 RETURNING name`, [id], db);
    if (p) await log(db, ctx, journeyId, "phase_deleted", `Deleted the phase “${p.name}” and its tasks`);
  });
}

async function setDependencies(db: Db, journeyId: string, taskId: string, next: string[]) {
  const ids = [...new Set(next)];
  if (ids.includes(taskId)) throw new AppError("dependency_cycle", "A task can't depend on itself.");
  const found = await many<{ id: string }>(`SELECT id FROM tasks WHERE journey_id = $1 AND id = ANY($2::uuid[])`, [journeyId, ids], db);
  if (found.length !== ids.length) {
    const ok = new Set(found.map((f) => f.id));
    throw new AppError("invalid_input", "Some dependencies are not tasks in this journey.", { unknown_task_ids: ids.filter((i) => !ok.has(i)) });
  }
  const edges = await many<Edge>(`SELECT task_id, depends_on_id FROM task_dependencies WHERE journey_id = $1`, [journeyId], db);
  const cycle = findCycle(edges, taskId, ids);
  if (cycle) {
    const names = new Map((await many<{ id: string; title: string }>(`SELECT id, title FROM tasks WHERE id = ANY($1::uuid[])`, [cycle], db)).map((t) => [t.id, t.title]));
    throw new AppError("dependency_cycle", `That would create a loop: ${cycle.map((c) => `“${names.get(c)}”`).join(" waits on ")}.`, { cycle });
  }
  await db.query(`DELETE FROM task_dependencies WHERE task_id = $1`, [taskId]);
  if (ids.length) await db.query(`INSERT INTO task_dependencies (journey_id, task_id, depends_on_id) SELECT $1, $2, unnest($3::uuid[])`, [journeyId, taskId, ids]);
}

const phaseIn = async (db: Db, journeyId: string, phaseId: string) => {
  const p = await one<{ id: string; name: string }>(`SELECT id, name FROM phases WHERE id = $1 AND journey_id = $2`, [phaseId, journeyId], db);
  if (!p) throw notFound("Phase");
  return p;
};

type TaskInput = z.infer<typeof S.taskCreate>;
/** Adds tasks in order. `ref` lets later tasks in the same call name earlier ones as dependencies. */
export async function addTasks(ctx: Ctx, journeyId: string, inputs: (Omit<TaskInput, "dependencies"> & { ref?: string; dependencies?: string[]; idempotencyKey?: string })[], opts: CreateOptions = {}) {
  return mutate(ctx, journeyId, async (db) => {
    const { n } = (await one<{ n: number }>(`SELECT count(*) AS n FROM tasks WHERE journey_id = $1`, [journeyId], db))!;
    if (n + inputs.length > 500) throw new AppError("invalid_input", "A journey can have at most 500 tasks.");
    const refs = new Map<string, string>();
    const out: { id: string; title: string; created: boolean }[] = [];
    for (const t of inputs) {
      await phaseIn(db, journeyId, t.phase_id);
      const key = t.idempotencyKey ?? opts.idempotencyKey;
      const existing =
        (key && (await one<{ id: string; title: string }>(`SELECT id, title FROM tasks WHERE journey_id = $1 AND idempotency_key = $2`, [journeyId, key], db))) ||
        (opts.dedupe && (await one<{ id: string; title: string }>(`SELECT id, title FROM tasks WHERE phase_id = $1 AND lower(title) = lower($2)`, [t.phase_id, t.title], db)));
      if (existing) {
        if (t.ref) refs.set(t.ref, existing.id);
        out.push({ ...existing, created: false });
        continue;
      }
      const { id } = (await one<{ id: string }>(
        `INSERT INTO tasks (journey_id, phase_id, title, description, category, priority, status, due_date, estimated_cost, actual_cost, assignee, notes, idempotency_key, completed_at, position)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13, CASE WHEN $7 = 'completed' THEN now() END, (SELECT coalesce(max(position),0)+1 FROM tasks WHERE phase_id = $2)) RETURNING id`,
        [journeyId, t.phase_id, t.title, t.description ?? "", t.category ?? "", t.priority ?? "medium", t.status ?? "todo", t.due_date ?? null, t.estimated_cost ?? null,
          t.actual_cost ?? null, t.assignee ?? "", t.notes ?? "", key ?? null], db))!;
      if (t.dependencies?.length) await setDependencies(db, journeyId, id, t.dependencies.map((d) => refs.get(d) ?? d));
      if (t.ref) refs.set(t.ref, id);
      await log(db, ctx, journeyId, "task_added", `Added the task “${t.title}”`);
      out.push({ id, title: t.title, created: true });
    }
    return out;
  });
}

const STATUS_TEXT = { todo: "to do", in_progress: "in progress", completed: "completed" } as const;
export async function updateTask(ctx: Ctx, id: string, input: z.infer<typeof S.taskUpdate>, opts: { confirmIncomplete?: boolean } = {}) {
  if (!Object.keys(input).length) throw new AppError("invalid_input", "Nothing to update.");
  const journeyId = await journeyIdOf(ctx, "tasks", id);
  await mutate(ctx, journeyId, async (db) => {
    const before = await one<{ title: string; status: keyof typeof STATUS_TEXT; phase_id: string; due_date: string | null }>(`SELECT title, status, phase_id, due_date FROM tasks WHERE id = $1`, [id], db);
    if (!before) throw notFound("Task");
    if (input.dependencies) await setDependencies(db, journeyId, id, input.dependencies);

    if (input.status === "completed" && before.status !== "completed" && !opts.confirmIncomplete) {
      const open = await many<{ id: string; title: string }>(
        `SELECT t.id, t.title FROM task_dependencies d JOIN tasks t ON t.id = d.depends_on_id WHERE d.task_id = $1 AND t.status <> 'completed' ORDER BY t.position`, [id], db);
      if (open.length)
        throw new AppError("dependencies_incomplete", `“${before.title}” still waits on ${open.map((o) => `“${o.title}”`).join(", ")}. Confirm to complete it anyway.`, { incomplete_dependencies: open });
    }
    await updateRow(db, "tasks", id, input, ["title", "description", "category", "priority", "status", "due_date", "estimated_cost", "actual_cost", "assignee", "notes"]);
    await db.query(`UPDATE tasks SET updated_at = now(), completed_at = CASE WHEN status = 'completed' THEN coalesce(completed_at, now()) END WHERE id = $1`, [id]);

    const phaseId = input.phase_id ?? before.phase_id;
    if (phaseId !== before.phase_id) {
      await phaseIn(db, journeyId, phaseId);
      await db.query(`UPDATE tasks SET phase_id = $2 WHERE id = $1`, [id, phaseId]);
    }
    if (input.position || phaseId !== before.phase_id) await place(db, "tasks", "phase_id", phaseId, id, (input.position ?? 1001) - 1);

    const title = input.title ?? before.title;
    const changes: string[] = [];
    if (input.status && input.status !== before.status) changes.push(input.status === "completed" ? "Completed" : `Marked as ${STATUS_TEXT[input.status]}`);
    if (input.due_date !== undefined && input.due_date !== before.due_date) changes.push(input.due_date ? `Moved to ${formatDate(input.due_date, true)}` : "Removed the deadline");
    await log(db, ctx, journeyId, input.status === "completed" ? "task_completed" : "task_updated", `${changes.length ? changes.map((c, i) => (i ? c[0].toLowerCase() + c.slice(1) : c)).join(", ") : "Updated"}: “${title}”`);
  });
  const plan = await getJourney(ctx, journeyId);
  return { journeyId, task: plan.tasks.find((t) => t.id === id)! };
}

export async function deleteTask(ctx: Ctx, id: string) {
  const journeyId = await journeyIdOf(ctx, "tasks", id);
  await mutate(ctx, journeyId, async (db) => {
    const t = await one<{ title: string }>(`DELETE FROM tasks WHERE id = $1 RETURNING title`, [id], db);
    if (t) await log(db, ctx, journeyId, "task_deleted", `Deleted the task “${t.title}”`);
  });
}
