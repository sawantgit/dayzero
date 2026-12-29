import type { z } from "zod";
import { many, one } from "../db";
import type { Ctx } from "../auth";
import { AppError, notFound } from "../errors";
import type * as S from "../schemas";
import { DOC_COLS, type Doc } from "./journeys";
import type { CreateOptions } from "./tasks";
import { assertTaskInJourney, journeyIdOf, log, mutate, updateRow } from "./core";

export const MAX_FILE_BYTES = 4 * 1024 * 1024;
const MAX_WORKSPACE_BYTES = 100 * 1024 * 1024;

/** The type is read from the file's own bytes. Names and browser-supplied types are not trusted. */
export function sniffType(b: Buffer): string | null {
  if (b.subarray(0, 5).toString("latin1") === "%PDF-") return "application/pdf";
  if (b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (/^GIF8[79]a/.test(b.subarray(0, 6).toString("latin1"))) return "image/gif";
  if (b.subarray(0, 4).toString("latin1") === "RIFF" && b.subarray(8, 12).toString("latin1") === "WEBP") return "image/webp";
  return null;
}

type Meta = z.infer<typeof S.documentMeta>;
export async function addDocument(ctx: Ctx, journeyId: string, meta: Meta, file: { bytes: Buffer; text?: "text/plain" | "text/markdown" }, opts: CreateOptions = {}) {
  if (!file.bytes.length) throw new AppError("invalid_input", "The file is empty.");
  if (file.bytes.length > MAX_FILE_BYTES) throw new AppError("too_large", "Files can be up to 4 MB.");
  const mime = file.text ?? sniffType(file.bytes);
  if (!mime) throw new AppError("invalid_input", "Upload a PDF, PNG, JPEG, GIF or WebP file.");
  return mutate(ctx, journeyId, async (db) => {
    await assertTaskInJourney(db, journeyId, meta.task_id);
    const existing =
      (opts.idempotencyKey && (await one<Doc>(`SELECT ${DOC_COLS} FROM documents WHERE journey_id = $1 AND idempotency_key = $2`, [journeyId, opts.idempotencyKey], db))) ||
      (opts.dedupe && (await one<Doc>(`SELECT ${DOC_COLS} FROM documents WHERE journey_id = $1 AND lower(name) = lower($2) AND content = $3`, [journeyId, meta.name, file.bytes], db)));
    if (existing) return { document: existing, created: false };
    const used = await one<{ n: number }>(`SELECT coalesce(sum(d.size_bytes),0)::bigint AS n FROM documents d JOIN journeys j ON j.id = d.journey_id WHERE j.workspace_id = $1`, [ctx.workspaceId], db);
    if (used!.n + file.bytes.length > MAX_WORKSPACE_BYTES) throw new AppError("too_large", "This workspace has reached its 100 MB document limit. Delete a document to make room.");
    const doc = (await one<Doc>(
      `INSERT INTO documents (journey_id, task_id, name, category, status, mime_type, size_bytes, content, idempotency_key) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING ${DOC_COLS}`,
      [journeyId, meta.task_id ?? null, meta.name, meta.category || "General", meta.status ?? "draft", mime, file.bytes.length, file.bytes, opts.idempotencyKey ?? null], db))!;
    await log(db, ctx, journeyId, "document_added", `Added the document “${doc.name}”`);
    return { document: doc, created: true };
  });
}

export async function readDocument(ctx: Ctx, id: string) {
  await journeyIdOf(ctx, "documents", id);
  const d = await one<{ name: string; mime_type: string; content: Buffer }>(`SELECT name, mime_type, content FROM documents WHERE id = $1`, [id]);
  if (!d) throw notFound("Document");
  return d;
}
export async function updateDocument(ctx: Ctx, id: string, input: z.infer<typeof S.documentUpdate>) {
  const journeyId = await journeyIdOf(ctx, "documents", id);
  await mutate(ctx, journeyId, async (db) => {
    await assertTaskInJourney(db, journeyId, input.task_id);
    await updateRow(db, "documents", id, input, ["name", "category", "status", "task_id"]);
    const d = await one<{ name: string }>(`SELECT name FROM documents WHERE id = $1`, [id], db);
    if (d) await log(db, ctx, journeyId, "document_updated", `Updated the document “${d.name}”`);
  });
}
export async function deleteDocument(ctx: Ctx, id: string) {
  const journeyId = await journeyIdOf(ctx, "documents", id);
  await mutate(ctx, journeyId, async (db) => {
    const d = await one<{ name: string }>(`DELETE FROM documents WHERE id = $1 RETURNING name`, [id], db);
    if (d) await log(db, ctx, journeyId, "document_deleted", `Deleted the document “${d.name}”`);
  });
}
export const listDocuments = (ctx: Ctx) =>
  many<Doc & { journey_id: string; journey_title: string; task_title: string | null }>(
    `SELECT ${DOC_COLS.split(", ").map((c) => `d.${c}`).join(", ")}, j.id AS journey_id, j.title AS journey_title, t.title AS task_title FROM documents d
     JOIN journeys j ON j.id = d.journey_id JOIN workspaces w ON w.id = j.workspace_id LEFT JOIN tasks t ON t.id = d.task_id WHERE w.owner_id = $1 ORDER BY d.uploaded_at DESC LIMIT 500`, [ctx.userId]);
