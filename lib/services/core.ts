import type { PoolClient } from "pg";
import { many, one, tx, type Db } from "../db";
import type { Ctx } from "../auth";
import { AppError, notFound } from "../errors";

export type Journey = {
  id: string; title: string; business_type: string; description: string; project_description: string; location: string;
  currency: string; budget: number | null; target_date: string | null; stage: string; status: string; revision: number; created_at: Date; updated_at: Date;
};
export const JOURNEY_COLS = `j.id, j.title, j.business_type, j.description, j.project_description, j.location, j.currency, j.budget, j.target_date, j.stage, j.status, j.revision, j.created_at, j.updated_at`;

/**
 * Tenant isolation lives here. Every read goes through ownedJourney and every write through
 * mutate, and both only find journeys in a workspace the caller owns. Another user's journey
 * is reported as "not found" so its existence is not revealed.
 */
export async function ownedJourney(ctx: Ctx, journeyId: string, db?: Db): Promise<Journey> {
  const j = await one<Journey>(
    `SELECT ${JOURNEY_COLS} FROM journeys j JOIN workspaces w ON w.id = j.workspace_id WHERE j.id = $1 AND w.owner_id = $2`, [journeyId, ctx.userId], db);
  if (!j) throw notFound("Journey");
  return j;
}

/** Runs a change with the journey row locked, so plan checks (cycles, ordering) cannot race. */
export async function mutate<T>(ctx: Ctx, journeyId: string, fn: (db: PoolClient, journey: Journey) => Promise<T>): Promise<T> {
  return tx(async (db) => {
    const j = await one<Journey>(
      `UPDATE journeys j SET revision = revision + 1, updated_at = now() FROM workspaces w
       WHERE w.id = j.workspace_id AND j.id = $1 AND w.owner_id = $2 RETURNING ${JOURNEY_COLS}`, [journeyId, ctx.userId], db);
    if (!j) throw notFound("Journey");
    return fn(db, j);
  });
}

type Child = "phases" | "tasks" | "budget_items" | "documents" | "share_links";
const LABEL: Record<Child, string> = { phases: "Phase", tasks: "Task", budget_items: "Budget item", documents: "Document", share_links: "Share link" };
export async function journeyIdOf(ctx: Ctx, table: Child, id: string): Promise<string> {
  const r = await one<{ journey_id: string }>(
    `SELECT c.journey_id FROM ${table} c JOIN journeys j ON j.id = c.journey_id JOIN workspaces w ON w.id = j.workspace_id WHERE c.id = $1 AND w.owner_id = $2`, [id, ctx.userId]);
  if (!r) throw notFound(LABEL[table]);
  return r.journey_id;
}

export const log = (db: Db, ctx: Ctx, journeyId: string, kind: string, summary: string) =>
  db.query(`INSERT INTO activity_events (journey_id, user_id, source, kind, summary) VALUES ($1, $2, $3, $4, $5)`, [journeyId, ctx.userId, ctx.source, kind, summary]);

/** UPDATE with only the given columns. Column names come from code-defined lists, never from input. */
export async function updateRow(db: Db, table: string, id: string, values: Record<string, unknown>, allowed: readonly string[]) {
  const keys = allowed.filter((k) => values[k] !== undefined);
  if (!keys.length) return;
  await db.query(`UPDATE ${table} SET ${keys.map((k, i) => `${k} = $${i + 2}`).join(", ")} WHERE id = $1`, [id, ...keys.map((k) => values[k])]);
}

export async function assertTaskInJourney(db: Db, journeyId: string, taskId: string | null | undefined) {
  if (taskId && !(await one(`SELECT 1 FROM tasks WHERE id = $1 AND journey_id = $2`, [taskId, journeyId], db)))
    throw new AppError("invalid_input", "The linked task is not part of this journey.");
}

/** Reorders rows to put `id` at `index` (0-based) and renumbers from 1. */
export async function place(db: Db, table: "phases" | "tasks", scope: "journey_id" | "phase_id", scopeId: string, id: string, index: number) {
  const ids = (await many<{ id: string }>(`SELECT id FROM ${table} WHERE ${scope} = $1 AND id <> $2 ORDER BY position, created_at, id`, [scopeId, id], db)).map((r) => r.id);
  ids.splice(Math.max(0, Math.min(index, ids.length)), 0, id);
  await db.query(`UPDATE ${table} t SET position = o.n FROM unnest($1::uuid[]) WITH ORDINALITY o(id, n) WHERE t.id = o.id`, [ids]);
}
