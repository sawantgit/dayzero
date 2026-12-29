import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { Ctx } from "./auth";
import { AppError } from "./errors";
import { recordProblem } from "./problems";
import * as S from "./schemas";
import { MAX_FILE_BYTES, addDocument } from "./services/documents";
import { addBudgetItem } from "./services/budget";
import { createJourney, getJourney, listJourneys, updateJourney, type Task } from "./services/journeys";
import { addPhase, addTasks, updateTask } from "./services/tasks";
import { shareJourney } from "./services/sharing";

const INSTRUCTIONS = `DayZero stores business launch plans as journeys: ordered phases that hold tasks, with dependencies, a budget and documents. You do the thinking and writing; DayZero validates, stores, calculates and shows the result to the person at the journey URL.

Building a new plan:
1. create_journey. It starts empty, so you decide the phases.
2. add_phase for each phase. A good default for a business launch: Business validation; Planning and financial preparation; Legal and administrative preparation; Location and infrastructure; Suppliers and procurement; Branding and marketing preparation; Hiring and operations; Pre-launch verification; Launch.
3. add_tasks to add many tasks in one call (or add_task for one). Give each a due date before the launch date and set dependencies so the order is real.
4. add_budget_item for expected costs. If a cost belongs to a task, pass task_id so it is not counted twice.
5. get_journey to check the result, then give the person the journey URL.

Changing an existing plan: call list_journeys to find it, get_journey for ids, then update_task, update_journey or add_task. Dates are YYYY-MM-DD. Amounts are plain numbers in the journey's currency, so 10 lakh rupees is 1000000. Estimates are yours, so tell the person they are estimates.`;

type Json = Record<string, unknown>;
const reply = (data: Json, isError = false) => ({ content: [{ type: "text" as const, text: JSON.stringify(data) }], structuredContent: data, isError });

/** Expected failures come back as structured errors the model can act on; anything else is logged and hidden. */
const run = <A>(fn: (args: A) => Promise<Json>) => async (args: A) => {
  try {
    return reply(await fn(args));
  } catch (e) {
    if (e instanceof AppError) return reply({ error: { code: e.code, message: e.message, ...(e.details ? { details: e.details } : {}) } }, true);
    console.error("mcp tool failed", e);
    await recordProblem("Claude connection");
    return reply({ error: { code: "internal", message: "DayZero couldn't complete this. Try again in a moment." } }, true);
  }
};

const WRITE = { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false };
const UPDATE = { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false };
const READ = { readOnlyHint: true, openWorldHint: false };
const key = S.idempotencyKey.optional().describe("Optional. Repeating a call with the same key returns the first result instead of creating a second record.");
const statusOf = (created: boolean) => (created ? "created" : "already_exists");
const taskOut = (t: Task) => ({
  id: t.id, phase_id: t.phase_id, title: t.title, description: t.description, category: t.category, priority: t.priority, status: t.status, state: t.state,
  due_date: t.due_date, estimated_cost: t.estimated_cost, actual_cost: t.actual_cost, assignee: t.assignee, notes: t.notes, dependencies: t.dependencies,
});

const taskFields = {
  phase_id: S.id.describe("The phase this task belongs to"),
  title: z.string().trim().min(1).max(240),
  description: z.string().trim().max(4000).optional(),
  category: z.string().trim().max(80).optional().describe("For example Legal, Finance, Marketing"),
  priority: S.priority.optional().describe("Defaults to medium"),
  due_date: S.date.optional().describe("YYYY-MM-DD"),
  estimated_cost: S.amount.optional().describe("Leave out if you add a budget item for the same cost"),
  assignee: z.string().trim().max(120).optional().describe("Person responsible"),
};

export function createMcpServer(ctx: Ctx, origin: string) {
  const url = (id: string) => `${origin}/journeys/${id}`;
  const server = new McpServer({ name: "dayzero", title: "DayZero", version: "1.0.0", websiteUrl: origin }, { instructions: INSTRUCTIONS });

  server.registerTool("list_journeys", {
    title: "List journeys", annotations: READ,
    description: "List the person's journeys, with ids, progress and URLs. Use this to find a journey they mention by name.",
    inputSchema: { query: z.string().trim().max(100).optional().describe("Only journeys containing this text") },
  }, run(async ({ query }) => ({
    journeys: (await listJourneys(ctx, query)).map((j) => ({
      journey_id: j.id, title: j.title, business_type: j.business_type, location: j.location, status: j.status, stage: j.stage, target_date: j.target_date,
      tasks_total: j.total, tasks_completed: j.completed, tasks_overdue: j.overdue, journey_url: url(j.id),
    })),
  })));

  server.registerTool("create_journey", {
    title: "Create a journey", annotations: WRITE,
    description: "Create a business launch journey in the person's workspace. It starts with no phases or tasks; add them next. If a journey with the same title exists, that one is returned with status already_exists.",
    inputSchema: {
      title: z.string().trim().min(1).max(160), business_type: z.string().trim().max(80).optional().describe("For example Café, Clothing brand, Consultancy"),
      description: z.string().trim().max(4000).optional(), location: z.string().trim().max(160).optional(),
      budget: S.amount.optional().describe("Total budget as a plain number. 10 lakh is 1000000."), currency: S.journeyCreate.shape.currency.describe("Defaults to INR"),
      target_date: S.date.optional().describe("Launch date, YYYY-MM-DD"), idempotency_key: key,
      allow_duplicate_title: z.boolean().optional().describe("Set true only if the person wants a second journey with the same title"),
    },
  }, run(async ({ idempotency_key, allow_duplicate_title, ...input }) => {
    const { journey: j, created } = await createJourney(ctx, input, { idempotencyKey: idempotency_key, dedupeByTitle: !allow_duplicate_title });
    return { status: statusOf(created), journey_id: j.id, title: j.title, journey_url: url(j.id), target_date: j.target_date, budget: j.budget, currency: j.currency };
  }));

  server.registerTool("get_journey", {
    title: "Get a journey", annotations: READ,
    description: "Get a journey with its phases, tasks (with ids, dependencies and whether each is blocked, ready, in progress or completed), budget items and current totals.",
    inputSchema: { journey_id: S.id },
  }, run(async ({ journey_id }) => {
    const p = await getJourney(ctx, journey_id);
    const { id, revision, created_at, updated_at, ...j } = p.journey;
    return {
      journey_id: id, journey_url: url(id), ...j,
      phases: p.phases.map((ph) => ({ ...ph, tasks: p.tasks.filter((t) => t.phase_id === ph.id).map(taskOut) })),
      budget_items: p.budget_items, budget_summary: p.budget, completion_percent: p.progress.completion_percent, active_phase: p.progress.active_phase, today: ctx.today,
    };
  }));

  server.registerTool("add_phase", {
    title: "Add a phase", annotations: WRITE,
    description: "Add a phase to a journey. A phase with the same name is returned rather than duplicated.",
    inputSchema: { journey_id: S.id, phase_name: z.string().trim().min(1).max(160), description: z.string().trim().max(2000).optional(), position: z.number().int().min(1).max(200).optional().describe("1 is first. Defaults to last."), idempotency_key: key },
  }, run(async ({ journey_id, phase_name, description, position, idempotency_key }) => {
    const { phase, created } = await addPhase(ctx, journey_id, { name: phase_name, description, position }, { idempotencyKey: idempotency_key, dedupe: true });
    return { status: statusOf(created), phase_id: phase.id, phase_name: phase.name, position: phase.position, journey_id };
  }));

  server.registerTool("add_task", {
    title: "Add a task", annotations: WRITE,
    description: "Add one task to a phase. A task with the same title in the same phase is returned rather than duplicated. To add several, use add_tasks.",
    inputSchema: { journey_id: S.id, ...taskFields, dependencies: z.array(S.id).max(50).optional().describe("Ids of tasks that must be finished first"), idempotency_key: key },
  }, run(async ({ journey_id, idempotency_key, ...task }) => {
    const [t] = await addTasks(ctx, journey_id, [task], { idempotencyKey: idempotency_key, dedupe: true });
    return { status: statusOf(t.created), task_id: t.id, title: t.title, journey_id, journey_url: url(journey_id) };
  }));

  server.registerTool("add_tasks", {
    title: "Add several tasks", annotations: WRITE,
    description: "Add up to 60 tasks in one call. Give a task a short ref to let later tasks in the list depend on it. Either every task is saved or none is.",
    inputSchema: {
      journey_id: S.id,
      tasks: z.array(z.object({ ref: z.string().trim().min(1).max(60).optional().describe("Short name for this task within this call"), ...taskFields, dependencies: z.array(z.string().max(60)).max(50).optional().describe("Refs of earlier tasks in this list, or ids of existing tasks") })).min(1).max(60),
    },
  }, run(async ({ journey_id, tasks }) => {
    const known = new Set<string>();
    for (const t of tasks) {
      const bad = (t.dependencies ?? []).filter((d) => !known.has(d) && !S.id.safeParse(d).success);
      if (bad.length) throw new AppError("invalid_input", `“${t.title}” depends on a ref that isn't earlier in the list: ${bad.join(", ")}.`);
      if (t.ref) known.add(t.ref);
    }
    const out = await addTasks(ctx, journey_id, tasks, { dedupe: true });
    return { status: "ok", journey_id, journey_url: url(journey_id), tasks: out.map((t, i) => ({ task_id: t.id, title: t.title, ref: tasks[i].ref, status: statusOf(t.created) })) };
  }));

  server.registerTool("update_task", {
    title: "Update a task", annotations: UPDATE,
    description: "Change any fields of a task. Only the fields you pass change. Completing a task whose dependencies are unfinished fails unless confirm_incomplete_dependencies is true; ask the person first.",
    inputSchema: {
      task_id: S.id,
      fields_to_update: S.taskUpdate.describe("For example {\"due_date\":\"2027-01-15\"} or {\"status\":\"completed\",\"actual_cost\":12000}. Pass null to clear a date or cost. dependencies replaces the whole list."),
      confirm_incomplete_dependencies: z.boolean().optional(),
    },
  }, run(async ({ task_id, fields_to_update, confirm_incomplete_dependencies }) => {
    const { journeyId, task } = await updateTask(ctx, task_id, fields_to_update, { confirmIncomplete: confirm_incomplete_dependencies });
    return { status: "updated", journey_id: journeyId, journey_url: url(journeyId), task: taskOut(task) };
  }));

  server.registerTool("update_journey", {
    title: "Update a journey", annotations: UPDATE,
    description: "Change a journey's details. Only the fields you pass change.",
    inputSchema: { journey_id: S.id, fields_to_update: S.journeyUpdate.describe("For example {\"title\":\"...\",\"target_date\":\"2027-04-30\",\"budget\":1200000}") },
  }, run(async ({ journey_id, fields_to_update }) => {
    const { id, revision, created_at, updated_at, status, ...j } = await updateJourney(ctx, journey_id, fields_to_update);
    return { status: "updated", journey_status: status, journey_id: id, journey_url: url(id), ...j };
  }));

  server.registerTool("add_budget_item", {
    title: "Add a budget item", annotations: WRITE,
    description: "Add an expected expense. An item with the same category and description is returned rather than duplicated.",
    inputSchema: {
      journey_id: S.id, category: z.string().trim().min(1).max(80).describe("For example Equipment, Rent, Marketing"), description: z.string().trim().max(400).optional(),
      estimated_amount: S.amount, vendor: z.string().trim().max(160).optional(), task_id: S.id.optional().describe("The task this cost belongs to"), idempotency_key: key,
    },
  }, run(async ({ journey_id, idempotency_key, ...input }) => {
    const { item, created } = await addBudgetItem(ctx, journey_id, input, { idempotencyKey: idempotency_key, dedupe: true });
    return { status: statusOf(created), budget_item_id: item.id, journey_id, item, budget_summary: (await getJourney(ctx, journey_id)).budget };
  }));

  server.registerTool("add_document", {
    title: "Add a document", annotations: WRITE,
    description: "Store a document in a journey. Send written content as Markdown in document_content, or a PDF or image as base64 in file_base64. Links are not fetched.",
    inputSchema: {
      journey_id: S.id, document_name: z.string().trim().min(1).max(200), document_category: z.string().trim().max(80).optional(),
      document_content: z.string().min(1).max(400_000).optional(), content_format: z.enum(["markdown", "plain"]).optional().describe("Defaults to markdown"),
      file_base64: z.string().max(3_800_000).optional().describe("PDF, PNG, JPEG, GIF or WebP, up to about 2.8 MB"), task_id: S.id.optional(), idempotency_key: key,
    },
  }, run(async (a) => {
    if (!a.document_content === !a.file_base64) throw new AppError("invalid_input", "Send either document_content or file_base64.");
    if (a.file_base64 && !/^[A-Za-z0-9+/\s]+={0,2}\s*$/.test(a.file_base64)) throw new AppError("invalid_input", "file_base64 is not valid base64.");
    const bytes = a.document_content ? Buffer.from(a.document_content, "utf8") : Buffer.from(a.file_base64!, "base64");
    if (bytes.length > MAX_FILE_BYTES) throw new AppError("too_large", "Files can be up to 4 MB.");
    const { document: d, created } = await addDocument(ctx, a.journey_id, { name: a.document_name, category: a.document_category, task_id: a.task_id },
      { bytes, text: a.document_content ? (a.content_format === "plain" ? "text/plain" : "text/markdown") : undefined }, { idempotencyKey: a.idempotency_key, dedupe: true });
    return { status: statusOf(created), document_id: d.id, name: d.name, category: d.category, size_bytes: d.size_bytes, journey_id: a.journey_id, documents_url: `${url(a.journey_id)}?tab=documents` };
  }));

  server.registerTool("get_progress", {
    title: "Get progress", annotations: READ,
    description: "Get calculated progress for a journey: completion, active phase, task counts, overdue and upcoming tasks, and budget use.",
    inputSchema: { journey_id: S.id },
  }, run(async ({ journey_id }) => {
    const p = await getJourney(ctx, journey_id);
    return { journey_id, title: p.journey.title, journey_url: url(journey_id), as_of: ctx.today, target_date: p.journey.target_date, currency: p.journey.currency, ...p.progress, budget: p.budget };
  }));

  server.registerTool("share_journey", {
    title: "Create a share link", annotations: { ...WRITE, openWorldHint: true },
    description: "Create a read-only link that anyone can open without an account. Only do this when the person asks to share. Notes, assignees, vendors and documents are never shown. The person can turn the link off in DayZero.",
    inputSchema: { journey_id: S.id, access_type: S.accessType.describe("plan shows phases and tasks; plan_and_budget also shows budget totals") },
  }, run(async ({ journey_id, access_type }) => {
    const { link, created } = await shareJourney(ctx, journey_id, access_type);
    return { status: statusOf(created), share_url: `${origin}/share/${link.token}`, access_type, share_id: link.id, journey_id };
  }));

  return server;
}
