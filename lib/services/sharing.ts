import { many, one } from "../db";
import type { Ctx } from "../auth";
import { notFound } from "../errors";
import { randomToken } from "../crypto";
import { todayIn } from "../domain/dates";
import { JOURNEY_COLS, journeyIdOf, log, mutate, type Journey } from "./core";
import { loadPlan, type ShareLink } from "./journeys";

export type AccessType = "plan" | "plan_and_budget";

/** Returns the current link of this type, or makes one. Revoking and sharing again gives a new address. */
export async function shareJourney(ctx: Ctx, journeyId: string, access: AccessType): Promise<{ link: ShareLink; created: boolean }> {
  return mutate(ctx, journeyId, async (db) => {
    const cols = `id, token, access_type, created_at`;
    const existing = await one<ShareLink>(`SELECT ${cols} FROM share_links WHERE journey_id = $1 AND access_type = $2 AND revoked_at IS NULL`, [journeyId, access], db);
    if (existing) return { link: existing, created: false };
    const link = (await one<ShareLink>(`INSERT INTO share_links (journey_id, token, access_type) VALUES ($1, $2, $3) RETURNING ${cols}`, [journeyId, randomToken(), access], db))!;
    await log(db, ctx, journeyId, "shared", access === "plan" ? "Created a share link for the plan" : "Created a share link for the plan and budget totals");
    return { link, created: true };
  });
}
export async function revokeShare(ctx: Ctx, id: string) {
  const journeyId = await journeyIdOf(ctx, "share_links", id);
  await mutate(ctx, journeyId, async (db) => {
    const r = await one(`UPDATE share_links SET revoked_at = now() WHERE id = $1 AND revoked_at IS NULL RETURNING id`, [id], db);
    if (r) await log(db, ctx, journeyId, "share_revoked", "Turned off a share link");
  });
}

/**
 * What a share link shows. Fields are picked one by one, so a new private column can never
 * leak by default. Notes, assignees, vendors, documents and activity are never included.
 */
export async function sharedView(token: string) {
  const row = await one<Journey & { share_id: string; access_type: AccessType; owner_id: string; timezone: string }>(
    `SELECT ${JOURNEY_COLS}, s.id AS share_id, s.access_type, u.id AS owner_id, u.timezone FROM share_links s
     JOIN journeys j ON j.id = s.journey_id JOIN workspaces w ON w.id = j.workspace_id JOIN users u ON u.id = w.owner_id
     WHERE s.token = $1 AND s.revoked_at IS NULL AND (u.sandbox_expires_at IS NULL OR u.sandbox_expires_at > now()) AND u.suspended_at IS NULL`, [token]);
  if (!row) return null;
  const today = todayIn(row.timezone);
  const plan = await loadPlan(row, today);
  const j = plan.journey;
  return {
    share_id: row.share_id, owner_id: row.owner_id, access_type: row.access_type, today,
    journey: { title: j.title, business_type: j.business_type, description: j.description, location: j.location, currency: j.currency, target_date: j.target_date, stage: j.stage, status: j.status, updated_at: j.updated_at, created_at: j.created_at },
    phases: plan.phases.map((p) => ({ id: p.id, name: p.name, description: p.description })),
    tasks: plan.tasks.map((t) => ({ id: t.id, phase_id: t.phase_id, title: t.title, description: t.description, state: t.state, status: t.status, priority: t.priority, due_date: t.due_date, dependencies: t.dependencies })),
    progress: plan.progress,
    budget: row.access_type === "plan_and_budget" ? plan.budget : null,
  };
}

export async function saveShare(ctx: Ctx, token: string) {
  const v = await sharedView(token);
  if (!v) throw notFound("Shared journey");
  await many(`INSERT INTO saved_shares (user_id, share_link_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`, [ctx.userId, v.share_id]);
}
export const unsaveShare = (ctx: Ctx, shareId: string) => many(`DELETE FROM saved_shares WHERE user_id = $1 AND share_link_id = $2`, [ctx.userId, shareId]);
export const isSaved = async (userId: string, shareId: string) => !!(await one(`SELECT 1 FROM saved_shares WHERE user_id = $1 AND share_link_id = $2`, [userId, shareId]));
export const listShared = (ctx: Ctx) =>
  many<{ share_id: string; token: string; title: string; business_type: string; location: string; owner_name: string; target_date: string | null; total: number; completed: number }>(
    `SELECT s.id AS share_id, s.token, j.title, j.business_type, j.location, j.target_date, u.name AS owner_name,
       (SELECT count(*) FROM tasks t WHERE t.journey_id = j.id) AS total, (SELECT count(*) FROM tasks t WHERE t.journey_id = j.id AND t.status = 'completed') AS completed
     FROM saved_shares v JOIN share_links s ON s.id = v.share_link_id AND s.revoked_at IS NULL JOIN journeys j ON j.id = s.journey_id
     JOIN workspaces w ON w.id = j.workspace_id JOIN users u ON u.id = w.owner_id WHERE v.user_id = $1 ORDER BY v.saved_at DESC`, [ctx.userId]);
