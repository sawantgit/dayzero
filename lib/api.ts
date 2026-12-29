import { after } from "next/server";
import { ZodError, type z } from "zod";
import { adminConfig, deleteAccount, endAdmin, isAdmin, setSuspended, signOutAccount } from "./admin";
import * as A from "./auth";
import { many, one, tx } from "./db";
import { AppError } from "./errors";
import * as S from "./schemas";
import { hashPassword, verifyPassword } from "./crypto";
import { createSandbox } from "./demo";
import { checkAuthorize, createApiToken, deleteApiToken, disconnect, issueCode } from "./oauth";
import { resetPassword, sendResetCode } from "./password-reset";
import { recordProblem } from "./problems";
import { addBudgetItem, deleteBudgetItem, updateBudgetItem } from "./services/budget";
import { MAX_FILE_BYTES, addDocument, deleteDocument, readDocument, updateDocument } from "./services/documents";
import { createJourney, deleteJourney, journeyRevision, updateJourney, workspaceIndex } from "./services/journeys";
import { revokeShare, saveShare, shareJourney, unsaveShare } from "./services/sharing";
import { addPhase, addTasks, deletePhase, deleteTask, updatePhase, updateTask } from "./services/tasks";
import { appUrl } from "./url";

type Req = { req: Request; id: string; user: A.User; ctx: A.Ctx; body: <T extends z.ZodType>(schema: T) => Promise<z.infer<T>> };
type Handler = (r: Req) => Promise<unknown>;
type Route = { method: string; pattern: RegExp; public?: boolean; run: Handler };

const route = (method: string, path: string, run: Handler, isPublic = false): Route => ({
  method, run, public: isPublic, pattern: new RegExp(`^${path.replace(":id", "([\\w-]+)")}$`),
});
const pub = (method: string, path: string, run: Handler) => route(method, path, run, true);
/** Answers "not found" to everyone else, the same as an address that doesn't exist. */
const admin = (method: string, path: string, run: Handler) => route(method, path, async (r) => {
  if (!(await isAdmin())) throw new AppError("not_found", "Not found.");
  return run(r);
});
const json = async (req: Request) => {
  try { return await req.json(); } catch { throw new AppError("invalid_input", "The request body is not valid JSON."); }
};

const ROUTES: Route[] = [
  // Account
  pub("POST", "auth/register", async ({ req, body }) => {
    await A.rateLimit(`signup:${A.clientIp(req)}`, 20, 3600);
    const input = await body(S.register);
    // The owner's address is proved with an emailed code, so nobody can claim it with a password first.
    if (input.email === adminConfig()?.email) throw new AppError("conflict", "An account with this email already exists. Log in instead.");
    await A.startSession(await A.createUser(input), "signup", req);
  }),
  pub("POST", "auth/login", async ({ req, body }) => {
    const { email, password } = await body(S.login);
    await A.rateLimit(`login-ip:${A.clientIp(req)}`, 60, 900);
    await A.rateLimit(`login:${A.clientIp(req)}:${email}`, 10, 900);
    await A.startSession(await A.authenticate(email, password), "login", req);
  }),
  pub("POST", "auth/logout", async () => { await endAdmin(); await A.endSession(); }),
  pub("POST", "auth/demo", async ({ req }) => {
    await A.rateLimit(`demo:${A.clientIp(req)}`, 30, 3600); // a class or an office can share one address
    await endAdmin();
    await A.startSession(await createSandbox(), "demo", req);
  }),
  pub("POST", "auth/forgot", async ({ req, body }) => {
    const { email } = await body(S.login.pick({ email: true })), origin = appUrl(req);
    await A.rateLimit(`forgot:${A.clientIp(req)}`, 5, 900);
    await A.rateLimit(`forgot-to:${email}`, 3, 900);
    await A.rateLimit("forgot:all", 60, 3600); // the email sender is shared and has a limit
    // After the reply, so its timing does not reveal whether the address has an account.
    after(() => sendResetCode(email, origin).catch(async (e) => { console.error("password reset email failed", e); await recordProblem("Password reset email"); }));
  }),
  pub("POST", "auth/reset", async ({ req, body }) => {
    const input = await body(S.passwordReset);
    await A.rateLimit(`reset:${A.clientIp(req)}`, 15, 900);
    await A.rateLimit(`reset-for:${input.email}`, 10, 900);
    await A.startSession(await resetPassword(input, appUrl(req)), "reset", req);
  }),
  pub("POST", "pulse", async ({ req, body }) => {
    await A.recordVisit(req, await body(S.pulse));
    return new Response(null, { status: 204 });
  }),
  route("PATCH", "me", async ({ user, body }) => {
    const p = await body(S.profile);
    await many(`UPDATE users SET name = coalesce($2, name), timezone = coalesce($3, timezone), onboarded_at = CASE WHEN $4 THEN coalesce(onboarded_at, now()) ELSE onboarded_at END WHERE id = $1`, [user.id, p.name, p.timezone, !!p.onboarded]);
    if (p.workspace_name) await many(`UPDATE workspaces SET name = $2 WHERE id = $1`, [user.workspace_id, p.workspace_name]);
  }),
  route("POST", "me/password", async ({ user, body }) => {
    const p = await body(S.passwordChange);
    await A.rateLimit(`password:${user.id}`, 10, 900);
    const row = await one<{ password_hash: string }>(`SELECT password_hash FROM users WHERE id = $1`, [user.id]);
    if (!(await verifyPassword(p.current_password, row!.password_hash))) throw new AppError("invalid_input", "Your current password is not correct.");
    const hash = await hashPassword(p.new_password);
    await tx(async (db) => {
      await db.query(`UPDATE users SET password_hash = $2 WHERE id = $1`, [user.id, hash]);
      await db.query(`DELETE FROM sessions WHERE user_id = $1`, [user.id]); // sign out everywhere, then back in here
    });
    await A.startSession(user.id);
  }),
  route("POST", "tokens", async ({ user, body }) => ({ token: await createApiToken(user.id, (await body(S.phaseCreate.pick({ name: true }))).name) })),
  route("DELETE", "tokens/:id", ({ user, id }) => deleteApiToken(user.id, S.id.parse(id))),
  route("DELETE", "connections/:id", ({ user, id }) => disconnect(user.id, id)),
  route("POST", "oauth/approve", async ({ req, user }) => {
    const origin = appUrl(req);
    const check = await checkAuthorize(await json(req), origin);
    if ("error" in check) throw new AppError("invalid_input", check.error);
    const to = new URL(check.params.redirect_uri);
    to.searchParams.set("code", await issueCode(user.id, check.params));
    if (check.params.state) to.searchParams.set("state", check.params.state);
    to.searchParams.set("iss", origin);
    return { redirect: to.toString() };
  }),

  // Admin
  admin("POST", "admin/accounts/:id/sign-out", ({ id }) => signOutAccount(S.id.parse(id))),
  admin("POST", "admin/accounts/:id/pause", ({ id }) => setSuspended(S.id.parse(id), true)),
  admin("POST", "admin/accounts/:id/restore", ({ id }) => setSuspended(S.id.parse(id), false)),
  admin("DELETE", "admin/accounts/:id", async ({ id, body }) => deleteAccount(S.id.parse(id), (await body(S.login.pick({ email: true }).partial())).email)),

  // Journeys
  route("GET", "workspace", ({ ctx }) => workspaceIndex(ctx)),
  route("POST", "journeys", async ({ req, ctx }) => {
    const { template, ...raw } = await json(req);
    const { journey } = await createJourney(ctx, S.journeyCreate.parse(raw), { template: typeof template === "string" ? template : undefined });
    return { id: journey.id };
  }),
  route("GET", "journeys/:id/revision", ({ ctx, id }) => journeyRevision(ctx, S.id.parse(id))),
  route("PATCH", "journeys/:id", async ({ ctx, id, body }) => void (await updateJourney(ctx, S.id.parse(id), await body(S.journeyUpdate)))),
  route("DELETE", "journeys/:id", ({ ctx, id }) => deleteJourney(ctx, S.id.parse(id))),

  // Plan
  route("POST", "journeys/:id/phases", async ({ ctx, id, body }) => void (await addPhase(ctx, S.id.parse(id), await body(S.phaseCreate)))),
  route("PATCH", "phases/:id", async ({ ctx, id, body }) => updatePhase(ctx, S.id.parse(id), await body(S.phaseUpdate))),
  route("DELETE", "phases/:id", ({ ctx, id }) => deletePhase(ctx, S.id.parse(id))),
  route("POST", "journeys/:id/tasks", async ({ ctx, id, body }) => ({ id: (await addTasks(ctx, S.id.parse(id), [await body(S.taskCreate)]))[0].id })),
  route("PATCH", "tasks/:id", async ({ req, ctx, id, body }) =>
    void (await updateTask(ctx, S.id.parse(id), await body(S.taskUpdate), { confirmIncomplete: new URL(req.url).searchParams.get("confirm") === "1" }))),
  route("DELETE", "tasks/:id", ({ ctx, id }) => deleteTask(ctx, S.id.parse(id))),

  // Budget
  route("POST", "journeys/:id/budget", async ({ ctx, id, body }) => void (await addBudgetItem(ctx, S.id.parse(id), await body(S.budgetCreate)))),
  route("PATCH", "budget/:id", async ({ ctx, id, body }) => updateBudgetItem(ctx, S.id.parse(id), await body(S.budgetUpdate))),
  route("DELETE", "budget/:id", ({ ctx, id }) => deleteBudgetItem(ctx, S.id.parse(id))),

  // Documents
  route("POST", "journeys/:id/documents", async ({ req, ctx, id }) => {
    if (Number(req.headers.get("content-length") ?? 0) > MAX_FILE_BYTES + 100_000) throw new AppError("too_large", "Files can be up to 4 MB.");
    const form = await req.formData().catch(() => { throw new AppError("invalid_input", "Choose a file to upload."); });
    const file = form.get("file");
    if (!(file instanceof File)) throw new AppError("invalid_input", "Choose a file to upload.");
    const meta = S.documentMeta.parse({ name: form.get("name") || file.name, category: form.get("category") || undefined, status: form.get("status") || undefined, task_id: form.get("task_id") || null });
    return addDocument(ctx, S.id.parse(id), meta, { bytes: Buffer.from(await file.arrayBuffer()) });
  }),
  route("GET", "documents/:id", async ({ req, ctx, id }) => {
    const d = await readDocument(ctx, S.id.parse(id));
    const isText = d.mime_type.startsWith("text/");
    const ext = { "application/pdf": "pdf", "image/png": "png", "image/jpeg": "jpg", "image/gif": "gif", "image/webp": "webp", "text/markdown": "md", "text/plain": "txt" }[d.mime_type] ?? "bin";
    const base = d.name.replace(/\.(pdf|png|jpe?g|gif|webp|md|txt)$/i, "").replace(/[\r\n"\\/]/g, " ").trim() || "document";
    const download = new URL(req.url).searchParams.get("download") === "1";
    return new Response(new Uint8Array(d.content), { headers: {
      "Content-Type": isText ? "text/plain; charset=utf-8" : d.mime_type,
      "Content-Disposition": `${download ? "attachment" : "inline"}; filename="document.${ext}"; filename*=UTF-8''${encodeURIComponent(`${base}.${ext}`)}`,
      "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "frame-ancestors 'self'",
    } });
  }),
  route("PATCH", "documents/:id", async ({ ctx, id, body }) => updateDocument(ctx, S.id.parse(id), await body(S.documentUpdate))),
  route("DELETE", "documents/:id", ({ ctx, id }) => deleteDocument(ctx, S.id.parse(id))),

  // Sharing
  route("POST", "journeys/:id/share", async ({ req, ctx, id }) => {
    const { link } = await shareJourney(ctx, S.id.parse(id), S.accessType.parse((await json(req)).access_type));
    return { url: `${appUrl(req)}/share/${link.token}` };
  }),
  route("DELETE", "share/:id", ({ ctx, id }) => revokeShare(ctx, S.id.parse(id))),
  route("POST", "shared/:id", ({ ctx, id }) => saveShare(ctx, id)),
  route("DELETE", "shared/:id", ({ ctx, id }) => unsaveShare(ctx, S.id.parse(id))),
];

const errorBody = (code: string, message: string, status: number, details?: unknown) => Response.json({ error: { code, message, details } }, { status });

export async function handle(req: Request, path: string): Promise<Response> {
  try {
    const matches = ROUTES.filter((r) => r.pattern.test(path));
    const r = matches.find((m) => m.method === req.method);
    if (!r) return errorBody(matches.length ? "method_not_allowed" : "not_found", matches.length ? "Method not allowed." : "Not found.", matches.length ? 405 : 404);
    // Cookies are SameSite=Lax; this also stops other sites from posting to the API.
    if (req.method !== "GET") {
      const origin = req.headers.get("origin");
      const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
      if (origin && new URL(origin).host !== host) throw new AppError("forbidden", "This request came from another site.");
    }
    const user = r.public ? null : await A.currentUser();
    if (!r.public && !user) throw new AppError("unauthenticated", "Log in to continue.");
    const out = await r.run({
      req, id: r.pattern.exec(path)![1] ?? "", user: user!, ctx: user ? A.ctxFor(user) : (null as never),
      body: async (schema) => schema.parse(await json(req)),
    });
    if (out instanceof Response) return out;
    return Response.json(out && !Array.isArray(out) ? out : { ok: true });
  } catch (e) {
    if (e instanceof AppError) return errorBody(e.code, e.message, e.status, e.details);
    if (e instanceof ZodError) {
      const i = e.issues[0];
      return errorBody("invalid_input", i.path.length ? `${String(i.path[0]).replace(/_/g, " ")}: ${i.message}` : i.message, 400, e.issues.map((x) => ({ path: x.path, message: x.message })));
    }
    console.error(`${req.method} /api/${path} failed`, e);
    await recordProblem(`${req.method} /api/${path}`);
    return errorBody("internal", "Something went wrong on our side. Your change was not saved. Try again.", 500);
  }
}
