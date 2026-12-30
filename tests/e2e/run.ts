/**
 * End-to-end check of the whole product against a running deployment:
 *   BASE_URL=https://your-app.example npm run test:e2e
 * It signs up a throwaway person, connects the official MCP client through the real consent
 * page, builds the coffee shop journey, edits it in the browser, shares it, and revokes the link.
 */
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { mkdirSync } from "node:fs";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { UnauthorizedError, type OAuthClientProvider } from "@modelcontextprotocol/sdk/client/auth.js";
import { chromium, type Page } from "playwright";

const BASE = (process.env.BASE_URL ?? "http://localhost:3100").replace(/\/$/, "");
const SHOTS = "test-results";
mkdirSync(SHOTS, { recursive: true });
let passed = 0;
const step = async (name: string, fn: () => Promise<unknown>) => { try { await fn(); passed++; console.log(`ok    ${name}`); } catch (e) { console.error(`FAIL  ${name}`); throw e; } };
const inDays = (n: number) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);

const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH });
const context = await browser.newContext({ viewport: { width: 1360, height: 900 }, acceptDownloads: true });
const page = await context.newPage();
const problems: string[] = [];
page.on("pageerror", (e) => problems.push(e.message));
page.on("console", (m) => { if (m.type() === "error" && !/status of 4\d\d/.test(m.text())) problems.push(m.text()); });
const shot = (name: string, p: Page = page) => p.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true });
const email = `e2e-${Date.now()}@test.example`, password = "e2e-long-password";

try {
  await step("health endpoint reports the database is up", async () => assert.equal((await (await fetch(`${BASE}/api/health`)).json()).status, "ok"));
  await step("landing page explains the product and leads to signup", async () => {
    await page.goto(BASE); await page.getByRole("heading", { name: "Every beginning, figured out." }).waitFor(); await shot("landing");
    await page.getByRole("link", { name: "Start your journey" }).first().click(); await page.waitForURL("**/register");
  });
  await step("admin page is closed to visitors", async () => {
    await page.goto(`${BASE}/admin`); await page.getByRole("heading", { name: "Admin" }).waitFor();
    assert.equal(await page.getByText("live now").count(), 0);
    for (const p of ["accounts", "logins", "performance", `accounts/${crypto.randomUUID()}`]) { await page.goto(`${BASE}/admin/${p}`); await page.waitForURL("**/admin/sign-in"); }
    assert.equal((await context.request.delete(`${BASE}/api/admin/accounts/${crypto.randomUUID()}`, { data: { email } })).status(), 401);
    assert.equal((await context.request.post(`${BASE}/api/pulse`, { data: { id: "00000000-0000-4000-8000-000000000e2e", page: "Home", load_ms: 500 } })).status(), 204); // left out of the owner's numbers
    // Not the owner's address, so nobody is contacted.
    await page.getByLabel("Email").fill("nobody@test.example"); await page.getByRole("button", { name: "Email me a code" }).click();
    await page.getByLabel("Code").fill("000000"); await page.getByRole("button", { name: "Open the dashboard" }).click(); 
    await page.getByText(BASE.includes("//localhost") ? /wrong or has expired|Something went wrong/ : "wrong or has expired").waitFor(); // no code service in local runs
    await page.goto(`${BASE}/register`);
  });
  await step("sign up", async () => {
    await page.getByLabel("Name").fill("Asha Rao"); await page.getByLabel("Email").fill(email); await page.getByLabel("Password").fill(password);
    await page.getByRole("button", { name: "Create account" }).click(); await page.waitForURL("**/onboarding"); await shot("onboarding");
  });
  await step("log out, then log in, and the session survives a reload", async () => {
    await page.goto(`${BASE}/overview`); await page.getByRole("button", { name: "Log out" }).click(); await page.waitForURL(`${BASE}/`);
    await page.goto(`${BASE}/overview`); await page.waitForURL("**/login");
    await page.getByLabel("Email").fill(email); await page.getByLabel("Password").fill("wrong-password"); await page.getByRole("button", { name: "Log in" }).click(); await page.getByText("don't match an account").waitFor();
    await page.getByLabel("Password").fill(password); await page.getByRole("button", { name: "Log in" }).click(); await page.waitForURL("**/overview"); await page.reload(); await page.getByText(/Good (morning|afternoon|evening), Asha/).waitFor();
    assert.equal(await page.getByRole("heading", { name: "Admin" }).count(), 0); await page.goto(`${BASE}/admin/accounts`); await page.waitForURL("**/admin/sign-in"); await page.goto(`${BASE}/overview`);
  });
  await step("Continue with Google goes to Google when it is set up, and is not shown when it isn't", async () => {
    const p = await (await browser.newContext()).newPage(); await p.goto(`${BASE}/login`);
    const link = p.getByRole("link", { name: "Continue with Google" }), on = (await link.count()) > 0, r = await p.request.get(`${BASE}/auth/google?next=/journeys`, { maxRedirects: 0 }), to = new URL(r.headers().location);
    if (r.status() !== 303) throw new Error(`HTTP ${r.status()}`);
    if (on ? to.host !== "accounts.google.com" || to.searchParams.get("redirect_uri") !== `${BASE}/auth/google/callback` : to.href !== `${BASE}/login`) throw new Error(`went to ${to.origin}${to.pathname}`);
    await p.context().close();
  });
  await step("a forgotten password can be reset by email, without revealing who has an account", async () => {
    // An address with no account, so nothing is sent to anyone.
    const p = await (await browser.newContext()).newPage(); await p.goto(`${BASE}/login`); await p.getByRole("link", { name: "Forgot your password?" }).click(); await p.waitForURL("**/forgot");
    await p.getByLabel("Email").fill("nobody@test.example"); await p.getByRole("button", { name: "Email me a code" }).click(); await p.getByText("a code is on its way").waitFor(); await shot("forgot", p);
    await p.getByLabel("Code").fill("000000"); await p.getByLabel("New password").fill(password); await p.getByRole("button", { name: "Change password and log in" }).click();
    await p.getByText(BASE.includes("//localhost") ? /wrong or has expired|Something went wrong/ : "wrong or has expired").waitFor(); await p.context().close();
  });
  await step("the demo opens in one click from the landing page and from its own link", async () => {
    const c = await browser.newContext(), p = await c.newPage(); await p.goto(BASE); await p.getByRole("button", { name: "Try the live demo" }).click(); await p.waitForURL("**/overview"); await p.getByText("Filter & Fig, Indiranagar").first().waitFor(); await c.close();
    const c2 = await browser.newContext(), q = await c2.newPage(); await q.goto(`${BASE}/demo`); await q.waitForURL("**/overview"); await q.getByText("Filter & Fig, Indiranagar").first().waitFor(); await c2.close();
    await page.goto(`${BASE}/demo`); await page.getByRole("heading", { name: "Open the demo?" }).waitFor(); await page.getByRole("link", { name: "Stay in my workspace" }).click(); await page.waitForURL("**/overview"); // someone logged in is asked first
  });
  let manual = "";
  await step("create a journey without Claude", async () => {
    await page.getByRole("link", { name: "Create journey" }).first().click(); await page.getByRole("button", { name: /^Clothing brand/ }).click(); await page.getByLabel("Journey name").fill("Manual clothing brand");
    await page.getByRole("button", { name: "Continue" }).click(); await page.getByLabel("Launch date").fill(inDays(90)); await page.getByLabel(/^Budget/).fill("300000");
    await page.getByRole("button", { name: "Create journey" }).click(); await page.waitForURL(/journeys\/[0-9a-f-]{36}$/); manual = page.url(); await page.getByText("days to launch").waitFor();
  });

  // ---- Claude's side: the official MCP client, signing in the way Claude does ----
  let gotCode: (c: string) => void;
  const codeArrived = new Promise<string>((r) => (gotCode = r));
  const callback = createServer((q, r) => { const c = new URL(q.url!, "http://x").searchParams.get("code"); if (c) gotCode(c); r.end("done"); }).listen(0);
  const redirectUrl = `http://localhost:${(callback.address() as { port: number }).port}/callback`;
  let info: never, tokens: never, verifier = "", authorizeUrl = "";
  const provider: OAuthClientProvider = {
    redirectUrl, clientMetadata: { client_name: "Claude (e2e)", redirect_uris: [redirectUrl], token_endpoint_auth_method: "none" },
    clientInformation: () => info, saveClientInformation: (i) => void (info = i as never), tokens: () => tokens, saveTokens: (t) => void (tokens = t as never),
    redirectToAuthorization: (u) => void (authorizeUrl = u.toString()), saveCodeVerifier: (v) => void (verifier = v), codeVerifier: () => verifier, state: () => "e2e-state",
  };
  let client = new Client({ name: "claude-e2e", version: "1" });
  await step("MCP rejects anonymous calls and starts sign-in", async () => {
    const t = new StreamableHTTPClientTransport(new URL(`${BASE}/mcp`), { authProvider: provider });
    await assert.rejects(client.connect(t), UnauthorizedError); assert.ok(authorizeUrl.startsWith(`${BASE}/oauth/authorize`));
    await page.goto(authorizeUrl); await page.getByRole("heading", { name: /use your DayZero workspace/ }).waitFor(); await shot("consent"); await page.getByRole("button", { name: "Allow access" }).click();
    await t.finishAuth(await codeArrived);
    client = new Client({ name: "claude-e2e", version: "1" });
    await client.connect(new StreamableHTTPClientTransport(new URL(`${BASE}/mcp`), { authProvider: provider }));
  });
  type Out = Record<string, any>;
  const used = new Set<string>();
  const call = async (name: string, args: Out, wantError?: string): Promise<Out> => {
    used.add(name);
    const r = await client.callTool({ name, arguments: args });
    const data = (r.structuredContent ?? { text: r.content }) as Out;
    if (wantError) { assert.equal(r.isError, true, `${name} should fail`); assert.match(JSON.stringify(data), new RegExp(wantError)); } else assert.ok(!r.isError, `${name}: ${JSON.stringify(data)}`);
    return data;
  };
  const REQUIRED = ["create_journey", "get_journey", "add_phase", "add_task", "update_task", "update_journey", "add_budget_item", "add_document", "get_progress", "share_journey"];
  await step("all required tools are listed", async () => { const names = (await client.listTools()).tools.map((t) => t.name); for (const n of REQUIRED) assert.ok(names.includes(n), n); });

  let id = "", url = "";
  const phases: Out = {}, tasks: Out = {};
  await step("Claude creates the coffee shop journey, with phases, tasks and budget", async () => {
    const args = { title: "Speciality coffee shop, Bengaluru", business_type: "Café", description: "A small speciality coffee shop.", location: "Bengaluru", budget: 1000000, target_date: inDays(120) };
    const j = await call("create_journey", args); id = j.journey_id; url = j.journey_url; assert.equal(j.status, "created"); assert.equal(url, `${BASE}/journeys/${id}`);
    assert.equal((await call("create_journey", args)).status, "already_exists");
    for (const [i, n] of ["Business validation", "Legal and administrative preparation", "Branding and marketing preparation", "Hiring and operations", "Launch"].entries()) phases[n] = (await call("add_phase", { journey_id: id, phase_name: n, description: "", position: i + 1 })).phase_id;
    const add = async (k: string, phase: string, title: string, due: number, dependencies: string[] = [], estimated_cost?: number) => (tasks[k] = (await call("add_task", { journey_id: id, phase_id: phases[phase], title, description: "", priority: "high", due_date: inDays(due), dependencies: dependencies.map((d) => tasks[d]), estimated_cost })).task_id);
    await add("idea", "Business validation", "Interview 15 coffee drinkers", 10); await add("reg", "Legal and administrative preparation", "Register the business", 30, ["idea"], 15000);
    await add("bank", "Legal and administrative preparation", "Open a business bank account", 40, ["reg"]); await add("brand", "Branding and marketing preparation", "Finalise the branding", 50, ["idea"]);
    const batch = await call("add_tasks", { journey_id: id, tasks: [{ ref: "soft", phase_id: phases.Launch, title: "Soft launch", due_date: inDays(110), dependencies: [tasks.bank, tasks.brand] }, { phase_id: phases.Launch, title: "Open the doors", due_date: inDays(120), dependencies: ["soft"] }] });
    assert.equal(batch.tasks.length, 2); tasks.soft = batch.tasks[0].task_id;
    const b = await call("add_budget_item", { journey_id: id, category: "Equipment", description: "Espresso machine", estimated_amount: 260000, vendor: "" }); assert.equal(b.budget_summary.estimated, 275000);
    await call("add_document", { journey_id: id, document_name: "Supplier questions", document_category: "Procurement", document_content: "# Questions\n\n- Minimum order?" });
    const g = await call("get_journey", { journey_id: id }); assert.equal(g.phases.length, 5); assert.equal(g.phases[1].tasks[0].state, "blocked");
  });
  await step("bad input, loops, missing records and anonymous tokens are refused clearly", async () => {
    await call("add_task", { journey_id: id, phase_id: phases.Launch, title: "x", due_date: "2027-02-30" }, "YYYY-MM-DD"); await call("update_task", { task_id: tasks.idea, fields_to_update: { dependencies: [tasks.soft] } }, "dependency_cycle");
    await call("update_task", { task_id: tasks.bank, fields_to_update: { status: "completed" } }, "dependencies_incomplete"); await call("update_task", { task_id: tasks.bank, fields_to_update: { owner_id: "x" } }, "owner_id");
    await call("get_journey", { journey_id: crypto.randomUUID() }, "not_found");
    const r = await fetch(`${BASE}/mcp`, { method: "POST", headers: { Authorization: "Bearer dza_fake", "Content-Type": "application/json" }, body: "{}" }); assert.equal(r.status, 401); assert.match(r.headers.get("www-authenticate")!, /resource_metadata/);
  });

  const row = (title: string) => page.locator("li").filter({ has: page.getByRole("button", { name: new RegExp(`(Complete|Reopen) ${title}`) }) });
  await step("the journey is in the web app, and the person can edit it", async () => {
    await page.goto(url); await page.getByRole("heading", { name: "Speciality coffee shop, Bengaluru" }).waitFor(); await shot("journey-overview");
    await page.getByRole("button", { name: "More actions" }).click(); await page.getByRole("button", { name: "Edit journey" }).click(); await page.getByLabel("Journey name").fill("Monsoon Coffee Room"); await page.getByRole("button", { name: "Save journey" }).click(); await page.getByRole("heading", { name: "Monsoon Coffee Room" }).waitFor();
    await page.getByRole("button", { name: /^Execution plan/ }).click(); await page.getByRole("button", { name: "Expand all" }).click();
    await page.getByRole("button", { name: /^Register the business/ }).first().click(); await page.getByLabel(/Estimated cost/).fill("18000"); await page.getByRole("textbox", { name: "Deadline" }).fill(inDays(33)); await page.getByRole("button", { name: "Save task" }).click(); await page.getByText("₹18,000 est.").waitFor();
    await page.getByRole("button", { name: "Add a task to Business validation" }).click(); await page.getByLabel("New task in Business validation").fill("Visit three rival cafés"); await page.keyboard.press("Enter"); await row("Visit three rival cafés").waitFor();
  });
  await step("completing out of order asks first; completing in order unblocks the next task", async () => {
    await page.getByRole("button", { name: "Complete Open a business bank account" }).click(); await page.getByText("Complete this out of order?").waitFor(); await shot("out-of-order"); await page.getByRole("button", { name: "Cancel" }).click();
    await page.getByRole("button", { name: "Complete Interview 15 coffee drinkers" }).click(); await page.getByRole("button", { name: "Reopen Interview 15 coffee drinkers" }).waitFor();
    await row("Register the business").getByRole("button", { name: "Status of Register the business: Ready" }).waitFor();
    await row("Visit three rival cafés").getByRole("button", { name: /^Visit three/ }).click(); await page.getByRole("button", { name: "Delete task" }).click(); await page.getByRole("button", { name: "Delete task" }).last().click(); await row("Visit three rival cafés").waitFor({ state: "detached" }); await shot("journey-plan");
  });
  await step("Claude's update appears in the open page without a reload", async () => {
    const found = (await call("list_journeys", { query: "coffee" })).journeys; assert.equal(found[0].journey_id, id);
    const due = `${new Date().getMonth() === 0 && new Date().getDate() < 15 ? new Date().getFullYear() : new Date().getFullYear() + 1}-01-15`;
    await call("update_task", { task_id: tasks.brand, fields_to_update: { due_date: due } }); await call("add_task", { journey_id: id, phase_id: phases["Hiring and operations"], title: "Hire two baristas", description: "", priority: "high", due_date: inDays(80), dependencies: [] });
    await row("Hire two baristas").waitFor({ timeout: 9000 }); await row("Finalise the branding").getByText("15 Jan").filter({ visible: true }).waitFor();
    await call("update_journey", { journey_id: id, fields_to_update: { stage: "setting_up" } }); assert.equal((await call("get_progress", { journey_id: id })).counts.completed, 1);
  });
  await step("tasks can be reordered from the task form", async () => {
    await row("Open a business bank account").getByRole("button", { name: /^Open a business/ }).click(); await page.getByLabel("Position in phase").selectOption("1"); await page.getByRole("button", { name: "Save task" }).click(); await page.getByText("Task saved").waitFor();
    const legal = (await call("get_journey", { journey_id: id })).phases[1].tasks; assert.equal(legal[0].id, tasks.bank);
  });
  await step("budget updates and recalculates", async () => {
    await page.getByRole("button", { name: "Budget", exact: true }).click(); await page.getByRole("button", { name: "Edit Espresso machine" }).click(); await page.getByRole("spinbutton", { name: /Actual amount/ }).fill("250000"); await page.getByRole("dialog").getByLabel("Payment").selectOption("paid"); await page.getByRole("button", { name: "Save expense" }).click();
    await page.getByText("₹7,50,000").waitFor(); await page.getByText("₹10,000 under").first().waitFor(); await shot("journey-budget");
  });
  const pdf = Buffer.from("%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj 2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj 3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 200]>>endobj\ntrailer<</Root 1 0 R>>");
  let docUrl = "";
  await step("documents upload, preview, download, and refuse other people", async () => {
    await page.getByRole("button", { name: "Documents", exact: true }).click(); await page.getByRole("button", { name: "Upload with details" }).click(); await page.locator("dialog input[type=file]").setInputFiles({ name: "certificate.pdf", mimeType: "application/pdf", buffer: pdf }); await page.locator("dialog").getByRole("button", { name: "Upload" }).click();
    const link = page.getByRole("link", { name: "Download certificate.pdf" }); await link.waitFor(); docUrl = `${BASE}${await link.getAttribute("href")}`;
    const got = await context.request.get(docUrl); assert.deepEqual(await got.body(), pdf); assert.match(got.headers()["content-disposition"], /attachment/);
    await page.getByRole("button", { name: /^Supplier questions/ }).click(); await page.getByText("Minimum order?").waitFor(); await page.getByRole("button", { name: "Close" }).click(); await shot("journey-documents");
    await page.getByRole("button", { name: "Upload with details" }).click(); await page.locator("dialog input[type=file]").setInputFiles({ name: "fake.pdf", mimeType: "application/pdf", buffer: Buffer.from("<html>") }); await page.locator("dialog").getByRole("button", { name: "Upload" }).click(); await page.getByText("Upload a PDF, PNG").waitFor(); await page.getByRole("button", { name: "Close" }).click();
    assert.equal((await fetch(docUrl)).status, 401);
  });
  await step("the dependency map draws", async () => { await page.getByRole("button", { name: /^Execution plan/ }).click(); await page.getByRole("button", { name: "Dependencies", exact: true }).click(); await page.getByRole("region", { name: /Dependency map/ }).getByRole("button", { name: /^Soft launch/ }).waitFor(); await shot("journey-dependencies"); });
  await step("the theme and the collapsed sidebar are remembered", async () => {
    await page.goto(`${BASE}/overview`); await page.getByRole("button", { name: "Change theme" }).click(); await page.getByRole("button", { name: "Collapse sidebar" }).click(); await page.reload();
    assert.deepEqual(await page.evaluate(() => [document.documentElement.dataset.theme, document.documentElement.dataset.sidebar]), ["dark", "collapsed"]); await shot("overview-dark");
    await page.getByRole("button", { name: "Change theme" }).click(); await page.getByRole("button", { name: "Expand sidebar" }).click();
  });
  await step("the command palette works from the keyboard", async () => {
    await page.keyboard.press("Control+k"); await page.keyboard.type("monsoon"); await page.getByRole("option", { name: /Monsoon Coffee Room/ }).waitFor(); await page.keyboard.press("Enter"); await page.waitForURL(url); await page.getByText("days to launch").waitFor();
    await page.keyboard.press("Control+k"); await page.keyboard.type("add task to this"); await page.keyboard.press("Enter"); await page.getByRole("dialog", { name: "Add task" }).waitFor(); await page.getByRole("button", { name: "Close" }).click();
  });
  await step("tasks are edited in place, and it is saved", async () => {
    await page.goto(`${url}?tab=plan`); await page.getByRole("button", { name: "Expand all" }).click(); const r = row("Hire two baristas");
    await r.getByRole("button", { name: /^Priority of/ }).click(); await page.getByRole("button", { name: "Urgent", exact: true }).click(); await r.getByRole("button", { name: /: Urgent$/ }).waitFor();
    await r.getByRole("button", { name: /^Assign / }).click(); await page.getByLabel("Person responsible").fill("Meera"); await page.getByRole("button", { name: "Assign", exact: true }).click(); await r.getByRole("button", { name: /^Meera is responsible/ }).waitFor();
    await r.getByRole("button", { name: /^Actions for/ }).click(); await page.getByRole("button", { name: "Rename", exact: true }).click(); await page.getByLabel(/^Rename Hire/).fill("Hire three baristas"); await page.keyboard.press("Enter"); await row("Hire three baristas").waitFor(); await page.getByText("All changes saved").waitFor();
    const t = (await call("get_journey", { journey_id: id })).phases.flatMap((p: Out) => p.tasks).find((x: Out) => x.title === "Hire three baristas"); assert.equal(t.priority, "urgent"); assert.equal(t.assignee, "Meera");
  });
  await step("focus mode shows one task, completes it, and survives a reload", async () => {
    await page.getByRole("button", { name: "Focus", exact: true }).click(); const focus = page.getByRole("dialog", { name: /focus/i }); await focus.getByRole("button", { name: "Complete task" }).waitFor(); await page.reload(); await focus.getByRole("button", { name: "Complete task" }).waitFor(); await shot("focus");
    const before = (await call("get_progress", { journey_id: id })).counts.completed; await focus.getByRole("button", { name: "Complete task" }).click(); await page.waitForTimeout(1500); assert.equal((await call("get_progress", { journey_id: id })).counts.completed, before + 1);
    await focus.getByRole("button", { name: "Leave focus mode" }).click();
  });
  await step("a file dropped on the documents tab uploads", async () => {
    await page.goto(`${url}?tab=documents`); const data = await page.evaluateHandle((b) => { const d = new DataTransfer(); d.items.add(new File([Uint8Array.from(atob(b), (c) => c.charCodeAt(0))], "quote.pdf", { type: "application/pdf" })); return d; }, pdf.toString("base64"));
    await page.getByRole("button", { name: /^Drop files here/ }).dispatchEvent("drop", { dataTransfer: data }); await page.getByRole("link", { name: "Download quote.pdf" }).waitFor();
  });
  await step("a share link opens signed out, hides private data, and dies when revoked", async () => {
    const s = await call("share_journey", { journey_id: id, access_type: "plan" });
    const guest = await browser.newContext({ viewport: { width: 390, height: 844 } }); const g = await guest.newPage(); await g.goto(s.share_url); await g.getByRole("heading", { name: "Monsoon Coffee Room" }).waitFor(); await shot("shared-phone", g);
    const html = await g.content(); for (const secret of ["Espresso machine", "certificate.pdf", "Supplier questions", "250000", email]) assert.ok(!html.includes(secret), `leaks ${secret}`);
    await page.getByRole("button", { name: "Share", exact: true }).click(); await page.getByRole("button", { name: "Turn off link" }).click(); await page.getByText("Link turned off").waitFor(); assert.equal((await g.goto(s.share_url))!.status(), 404); await page.getByRole("button", { name: "Close" }).click();
    await g.goto(`${BASE}/register`); await g.getByLabel("Name").fill("Other Person"); await g.getByLabel("Email").fill(`x${email}`); await g.getByLabel("Password").fill(password); await g.getByRole("button", { name: "Create account" }).click(); await g.waitForURL("**/onboarding");
    assert.equal((await g.goto(url))!.status(), 404); assert.equal((await guest.request.get(docUrl)).status(), 404); assert.equal((await guest.request.patch(`${BASE}/api/tasks/${tasks.idea}`, { data: { title: "hacked" } })).status(), 404); await guest.close();
  });
  await step("disconnecting Claude cuts it off, and DayZero keeps working", async () => {
    await page.goto(`${BASE}/settings`); await shot("settings"); await page.getByRole("button", { name: "Disconnect" }).click(); await page.getByRole("button", { name: "Disconnect" }).last().click(); await page.getByText("Nothing is connected.").waitFor();
    const r = await fetch(`${BASE}/mcp`, { method: "POST", headers: { Authorization: `Bearer ${(tokens as { access_token: string }).access_token}`, "Content-Type": "application/json" }, body: "{}" }); assert.equal(r.status, 401);
    await page.goto(`${url}?tab=plan`); await page.getByRole("button", { name: "Complete Register the business" }).click(); await page.getByRole("button", { name: "Reopen Register the business" }).waitFor();
  });
  await step("delete a journey", async () => { await page.goto(manual); await page.getByRole("button", { name: "More actions" }).click(); await page.getByRole("button", { name: "Edit journey" }).click(); await page.getByRole("button", { name: "Delete journey" }).click(); await page.getByRole("button", { name: "Delete journey" }).last().click(); await page.waitForURL("**/journeys"); await page.getByText("Manual clothing brand").waitFor({ state: "detached" }); });
  await step("the private demo opens with a full journey, on a phone too", async () => {
    const demo = await browser.newContext({ viewport: { width: 390, height: 844 } }); const d = await demo.newPage(); await d.goto(`${BASE}/login`); await d.getByRole("button", { name: "Open the demo" }).click(); await d.waitForURL("**/overview"); await d.getByText("Filter & Fig, Indiranagar").first().waitFor(); await shot("demo-overview-phone", d);
    await d.getByRole("link", { name: /Filter & Fig/ }).first().click(); await d.getByText("days to launch").waitFor(); await shot("demo-journey-phone", d); await d.getByRole("button", { name: /^Execution plan/ }).click(); await shot("demo-plan-phone", d);
    await d.getByRole("button", { name: /^Notifications/ }).click(); const box = (await d.getByText("Mark all as read").locator("xpath=ancestor::*[@popover]").boundingBox())!; assert.ok(box.x >= 0 && box.x + box.width <= 390, "notifications fit the phone"); await d.keyboard.press("Escape");
    await d.getByRole("button", { name: "Menu", exact: true }).click(); await d.getByRole("link", { name: "Templates" }).last().click(); await d.waitForURL("**/templates"); await d.goBack(); await d.getByText("days to launch").waitFor();
    for (const p of ["/", "/overview", "/journeys", "/templates", "/shared", "/documents", "/settings", "/connect", new URL(d.url()).pathname]) { await d.goto(BASE + p); const over = await d.evaluate(() => document.documentElement.scrollWidth - innerWidth); assert.ok(over <= 0, `${p} scrolls sideways by ${over}px`); }
    await d.setViewportSize({ width: 1360, height: 900 }); await d.goto(`${BASE}/journeys`); await d.getByRole("link", { name: /Filter & Fig/ }).click(); await d.getByText("days to launch").waitFor(); await shot("demo-journey", d); await d.goto(`${d.url()}?tab=dependencies`); await d.getByRole("region", { name: /Dependency map/ }).waitFor(); await shot("demo-dependencies", d); await demo.close();
  });
  await step("every required tool was exercised, with no browser errors", async () => { for (const n of REQUIRED) assert.ok(used.has(n), n); assert.deepEqual(problems, []); });
  callback.close();
  console.log(`\n${passed} checks passed against ${BASE}`);
} catch (e) {
  await shot("failure").catch(() => {});
  console.error(e); process.exitCode = 1;
} finally { await browser.close(); }
process.exit();
