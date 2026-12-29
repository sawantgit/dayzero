import type { z } from "zod";
import { one } from "../db";
import type { Ctx } from "../auth";
import type * as S from "../schemas";
import { money } from "../domain/money";
import type { BudgetItem } from "./journeys";
import type { CreateOptions } from "./tasks";
import { assertTaskInJourney, journeyIdOf, log, mutate, updateRow } from "./core";

const COLS = `id, task_id, category, description, estimated_amount, actual_amount, payment_status, vendor`;

export async function addBudgetItem(ctx: Ctx, journeyId: string, input: z.infer<typeof S.budgetCreate>, opts: CreateOptions = {}) {
  return mutate(ctx, journeyId, async (db, j) => {
    await assertTaskInJourney(db, journeyId, input.task_id);
    const existing =
      (opts.idempotencyKey && (await one<BudgetItem>(`SELECT ${COLS} FROM budget_items WHERE journey_id = $1 AND idempotency_key = $2`, [journeyId, opts.idempotencyKey], db))) ||
      (opts.dedupe && (await one<BudgetItem>(`SELECT ${COLS} FROM budget_items WHERE journey_id = $1 AND lower(category) = lower($2) AND lower(description) = lower($3)`, [journeyId, input.category, input.description ?? ""], db)));
    if (existing) return { item: existing, created: false };
    const item = (await one<BudgetItem>(
      `INSERT INTO budget_items (journey_id, task_id, category, description, estimated_amount, actual_amount, payment_status, vendor, idempotency_key) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING ${COLS}`,
      [journeyId, input.task_id ?? null, input.category, input.description ?? "", input.estimated_amount ?? 0, input.actual_amount ?? null, input.payment_status ?? "unpaid", input.vendor ?? "", opts.idempotencyKey ?? null], db))!;
    await log(db, ctx, journeyId, "budget_added", `Added ${money(item.estimated_amount, j.currency)} for ${item.description || item.category} to the budget`);
    return { item, created: true };
  });
}
export async function updateBudgetItem(ctx: Ctx, id: string, input: z.infer<typeof S.budgetUpdate>) {
  const journeyId = await journeyIdOf(ctx, "budget_items", id);
  await mutate(ctx, journeyId, async (db) => {
    await assertTaskInJourney(db, journeyId, input.task_id);
    await updateRow(db, "budget_items", id, input, ["task_id", "category", "description", "estimated_amount", "actual_amount", "payment_status", "vendor"]);
    const i = await one<BudgetItem>(`SELECT ${COLS} FROM budget_items WHERE id = $1`, [id], db);
    if (i) await log(db, ctx, journeyId, "budget_updated", `Updated the budget line for ${i.description || i.category}`);
  });
}
export async function deleteBudgetItem(ctx: Ctx, id: string) {
  const journeyId = await journeyIdOf(ctx, "budget_items", id);
  await mutate(ctx, journeyId, async (db) => {
    const i = await one<BudgetItem>(`DELETE FROM budget_items WHERE id = $1 RETURNING ${COLS}`, [id], db);
    if (i) await log(db, ctx, journeyId, "budget_deleted", `Removed the budget line for ${i.description || i.category}`);
  });
}
