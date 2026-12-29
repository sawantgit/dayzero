import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createUser, ctxFor, userById, type Ctx } from "@/lib/auth";
import { sha256url } from "@/lib/crypto";
import { many, pool } from "@/lib/db";
import { allowedRedirect, exchangeCode, issueCode, redirectMatches, refreshTokens, registerClient, resolveBearer } from "@/lib/oauth";
import { addBudgetItem, updateBudgetItem } from "@/lib/services/budget";
import { addDocument, readDocument, sniffType } from "@/lib/services/documents";
import { createJourney, deleteJourney, getJourney, getWorkspaceView, listJourneys, overview, updateJourney, workspaceIndex } from "@/lib/services/journeys";
import { revokeShare, saveShare, shareJourney, sharedView } from "@/lib/services/sharing";
import { addPhase, addTasks, deletePhase, deleteTask, updatePhase, updateTask } from "@/lib/services/tasks";

const mk = async (n: string) => ctxFor((await userById(await createUser({ name: n, email: `${n}-${Date.now()}@test.example`, password: "long-enough-pw" })))!);
let a: Ctx, b: Ctx;
beforeAll(async () => { a = await mk("alice"); b = await mk("bob"); });
afterAll(() => pool().end());
const code = (c: string) => expect.objectContaining({ code: c });

describe("journeys", () => {
  it("creates a full plan from a template and spreads deadlines up to launch", async () => {
    const { journey } = await createJourney({ ...a, today: "2027-01-01" }, { title: "Café", target_date: "2027-04-11" }, { template: "cafe" });
    const p = await getJourney(a, journey.id);
    expect(p.phases).toHaveLength(9); expect(p.phases[0].name).toBe("Business validation");
    expect(p.tasks.find((t) => t.title === "Open for business")!.due_date).toBe("2027-04-11");
    expect(p.tasks.find((t) => t.title === "Open a business bank account")!.state).toBe("blocked");
    expect(p.tasks.every((t) => t.due_date! >= "2027-01-01" && t.due_date! <= "2027-04-11")).toBe(true);
  });
  it("is idempotent under concurrent identical requests", async () => {
    const r = await Promise.all([1, 2, 3].map(() => createJourney(a, { title: "Same" }, { dedupeByTitle: true })));
    expect(new Set(r.map((x) => x.journey.id)).size).toBe(1); expect(r.filter((x) => x.created)).toHaveLength(1);
  });
  it("edits, persists and deletes", async () => {
    const { journey } = await createJourney(a, { title: "Temp", budget: 100 });
    await updateJourney(a, journey.id, { title: "Renamed", budget: null });
    expect((await getJourney(a, journey.id)).journey).toMatchObject({ title: "Renamed", budget: null });
    await deleteJourney(a, journey.id);
    await expect(getJourney(a, journey.id)).rejects.toEqual(code("not_found"));
  });
});

describe("search, notifications and the overview", () => {
  it("only ever hold the person's own work", async () => {
    const at = { ...a, today: "2027-01-01" }, { journey } = await createJourney(at, { title: "Private plan" }), { phase } = await addPhase(at, journey.id, { name: "One" });
    const [soon] = await addTasks({ ...at, source: "mcp" }, journey.id, [{ phase_id: phase.id, title: "Due soon", due_date: "2027-01-03" }, { phase_id: phase.id, title: "Due later", due_date: "2027-01-09" }]);
    const mine = await workspaceIndex(at), theirs = await workspaceIndex({ ...b, today: "2027-01-01" });
    expect(mine.journeys.map((j) => j.id)).toContain(journey.id); expect(mine.due.filter((t) => t.journey_id === journey.id).map((t) => t.id)).toEqual([soon.id]); expect(mine.changes.some((c) => c.journey_id === journey.id)).toBe(true);
    expect((await overview(at)).tracks.filter((t) => t.journey_id === journey.id)).toMatchObject([{ total: 2, completed: 0 }]);
    expect(JSON.stringify([theirs, await overview(b)])).not.toContain(journey.id);
  });
});

describe("tasks", () => {
  let j: string, p1: string, p2: string;
  beforeAll(async () => {
    j = (await createJourney(a, { title: "Tasks", budget: 1000 })).journey.id;
    p1 = (await addPhase(a, j, { name: "One" })).phase.id; p2 = (await addPhase(a, j, { name: "Two" })).phase.id;
  });
  it("blocks loops, guards completion and unblocks the next task", async () => {
    const [reg, bank, pay] = await addTasks(a, j, [{ phase_id: p1, title: "Register", ref: "r" }, { phase_id: p1, title: "Bank", ref: "b", dependencies: ["r"] }, { phase_id: p1, title: "Payments", dependencies: ["b"] }]);
    await expect(updateTask(a, reg.id, { dependencies: [pay.id] })).rejects.toEqual(code("dependency_cycle"));
    await expect(updateTask(a, bank.id, { status: "completed" })).rejects.toEqual(code("dependencies_incomplete"));
    expect((await getJourney(a, j)).tasks.find((t) => t.id === bank.id)!.status).toBe("todo");
    await updateTask(a, reg.id, { status: "completed" });
    expect((await getJourney(a, j)).tasks.map((t) => t.state)).toEqual(["completed", "ready", "blocked"]);
    expect((await updateTask(a, pay.id, { status: "completed" }, { confirmIncomplete: true })).task.status).toBe("completed");
    expect((await getJourney(a, j)).progress.completion_percent).toBe(66);
  });
  it("cannot form a loop when two links are added at once", async () => {
    const [x, y] = await addTasks(a, j, [{ phase_id: p2, title: "X" }, { phase_id: p2, title: "Y" }]);
    const r = await Promise.allSettled([updateTask(a, x.id, { dependencies: [y.id] }), updateTask(a, y.id, { dependencies: [x.id] })]);
    expect(r.filter((q) => q.status === "fulfilled")).toHaveLength(1);
  });
  it("reorders, moves between phases, and deletes", async () => {
    const titles = async (ph: string) => (await getJourney(a, j)).tasks.filter((t) => t.phase_id === ph).map((t) => t.title);
    const y = (await getJourney(a, j)).tasks.find((t) => t.title === "Y")!;
    await updateTask(a, y.id, { position: 1 }); expect(await titles(p2)).toEqual(["Y", "X"]);
    await updateTask(a, y.id, { phase_id: p1, position: 2 }); expect(await titles(p1)).toEqual(["Register", "Y", "Bank", "Payments"]);
    await deleteTask(a, y.id); expect(await titles(p1)).toEqual(["Register", "Bank", "Payments"]);
    await updatePhase(a, p2, { position: 1 }); expect((await getJourney(a, j)).phases.map((p) => p.name)).toEqual(["Two", "One"]);
  });
  it("saves all tasks in a batch or none", async () => {
    const n = (await getJourney(a, j)).tasks.length;
    await expect(addTasks(a, j, [{ phase_id: p1, title: "Good" }, { phase_id: crypto.randomUUID(), title: "Bad" }])).rejects.toEqual(code("not_found"));
    expect((await getJourney(a, j)).tasks).toHaveLength(n);
  });
  it("recalculates the budget on every change", async () => {
    const { item } = await addBudgetItem(a, j, { category: "Rent", estimated_amount: 400 });
    expect((await getJourney(a, j)).budget).toMatchObject({ estimated: 400, remaining: 1000, pending: 400 });
    await updateBudgetItem(a, item.id, { actual_amount: 450, payment_status: "paid" });
    expect((await getJourney(a, j)).budget).toMatchObject({ actual: 450, remaining: 550, variance: -50, pending: 0 });
  });
});

describe("isolation and sharing", () => {
  it("hides every resource from other users", async () => {
    const j = (await createJourney(a, { title: "Private" })).journey.id;
    const { phase } = await addPhase(a, j, { name: "P" });
    const [t] = await addTasks(a, j, [{ phase_id: phase.id, title: "Secret task" }]);
    const { item } = await addBudgetItem(a, j, { category: "C" });
    const { document } = await addDocument(a, j, { name: "D" }, { bytes: Buffer.from("x"), text: "text/plain" });
    const { link } = await shareJourney(a, j, "plan");
    const nf = code("not_found");
    for (const attempt of [() => getJourney(b, j), () => getWorkspaceView(b, j), () => updateJourney(b, j, { title: "x" }), () => deleteJourney(b, j), () => addPhase(b, j, { name: "x" }), () => updatePhase(b, phase.id, { name: "x" }), () => deletePhase(b, phase.id),
      () => addTasks(b, j, [{ phase_id: phase.id, title: "x" }]), () => updateTask(b, t.id, { title: "x" }), () => deleteTask(b, t.id), () => addBudgetItem(b, j, { category: "x" }), () => updateBudgetItem(b, item.id, { category: "x" }), () => readDocument(b, document.id), () => shareJourney(b, j, "plan"), () => revokeShare(b, link.id)])
      await expect(attempt()).rejects.toEqual(nf);
    expect(await listJourneys(b)).toEqual([]);
    // Ids from someone else's journey can't be attached to your own.
    const mine = (await createJourney(b, { title: "Mine" })).journey.id;
    await expect(addTasks(b, mine, [{ phase_id: phase.id, title: "x" }])).rejects.toEqual(nf);
    await expect(addBudgetItem(b, mine, { category: "x", task_id: t.id })).rejects.toEqual(code("invalid_input"));
  });
  it("shares only public fields and stops at once when revoked", async () => {
    const j = (await createJourney(a, { title: "Shared", project_description: "SECRET-1", budget: 5 })).journey.id;
    const { phase } = await addPhase(a, j, { name: "P" });
    await addTasks(a, j, [{ phase_id: phase.id, title: "T", notes: "SECRET-2", assignee: "SECRET-3", estimated_cost: 98765 }]);
    await addBudgetItem(a, j, { category: "C", vendor: "SECRET-4", estimated_amount: 1 });
    await addDocument(a, j, { name: "SECRET-5" }, { bytes: Buffer.from("x"), text: "text/plain" });
    const { link } = await shareJourney(a, j, "plan");
    const out = JSON.stringify(await sharedView(link.token));
    expect(out).toContain('"T"'); expect(out).not.toMatch(/SECRET|98765/);
    await saveShare(b, link.token);
    await revokeShare(a, link.id);
    expect(await sharedView(link.token)).toBeNull();
    expect((await shareJourney(a, j, "plan")).link.token).not.toBe(link.token);
  });
});

describe("documents", () => {
  it("trusts the bytes, not the name", async () => {
    expect(sniffType(Buffer.from("%PDF-1.7"))).toBe("application/pdf"); expect(sniffType(Buffer.from("<svg onload=alert(1)>"))).toBeNull();
    const j = (await createJourney(a, { title: "Docs" })).journey.id;
    await expect(addDocument(a, j, { name: "x.pdf" }, { bytes: Buffer.from("<html>") })).rejects.toEqual(code("invalid_input"));
    await expect(addDocument(a, j, { name: "big" }, { bytes: Buffer.alloc(5e6), text: "text/plain" })).rejects.toEqual(code("too_large"));
  });
});

describe("oauth", () => {
  const uri = "https://claude.ai/api/mcp/auth_callback", verifier = "v".repeat(50);
  const start = async (v = verifier) => { const id = await registerClient("Claude", [uri]); return { id, code: await issueCode(a.userId, { client_id: id, redirect_uri: uri, code_challenge: sha256url(v), code_challenge_method: "S256", response_type: "code" }) }; };
  it("limits redirects to Claude and this computer", () => {
    expect(allowedRedirect(uri)).toBe(true); expect(allowedRedirect("http://localhost:3118/callback")).toBe(true);
    for (const bad of ["https://evil.example/cb", "http://localhost.evil.example/cb", "javascript:alert(1)", "http://localhost@evil.example/", "https://claude.ai.evil.example/api/mcp/auth_callback"]) expect(allowedRedirect(bad), bad).toBe(false);
    expect(redirectMatches(["http://localhost/callback"], "http://localhost:5555/callback")).toBe(true); expect(redirectMatches(["http://localhost/callback"], "http://localhost:5555/other")).toBe(false);
  });
  it("requires the right verifier, and a replayed code ends the connection", async () => {
    const s = await start();
    expect(await exchangeCode(s.code, s.id, uri, "wrong")).toBeNull();
    const t = (await exchangeCode(s.code, s.id, uri, verifier))!;
    expect((await resolveBearer(t.access_token))!.userId).toBe(a.userId); expect(await resolveBearer(t.refresh_token)).toBeNull();
    expect(await exchangeCode(s.code, s.id, uri, verifier)).toBeNull(); expect(await resolveBearer(t.access_token)).toBeNull();
  });
  it("rotates refresh tokens and shuts down on late reuse", async () => {
    const s = await start(); const t = (await exchangeCode(s.code, s.id, uri, verifier))!;
    const n = (await refreshTokens(t.refresh_token, s.id))!; expect(n.refresh_token).not.toBe(t.refresh_token);
    await many(`UPDATE oauth_tokens SET used_at = now() - interval '5 minutes' WHERE used_at IS NOT NULL`);
    expect(await refreshTokens(t.refresh_token, s.id)).toBeNull(); expect(await resolveBearer(n.access_token)).toBeNull();
  });
});
