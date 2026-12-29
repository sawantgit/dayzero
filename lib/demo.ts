import { randomToken } from "./crypto";
import { ctxFor, createUser, userById, type Ctx } from "./auth";
import { many, one } from "./db";
import { addDays, todayIn } from "./domain/dates";
import { addBudgetItem } from "./services/budget";
import { addDocument } from "./services/documents";
import { createJourney, getJourney } from "./services/journeys";
import { shareJourney } from "./services/sharing";
import { updateTask } from "./services/tasks";

/** Example figures for the demo journey. They are illustrative, not quotes. */
const COSTS: [task: string, category: string, description: string, est: number, act: number | null, status: "paid" | "partially_paid" | "unpaid", vendor: string][] = [
  ["Sign the lease", "Premises", "Security deposit, three months", 180000, 180000, "paid", "Landlord"],
  ["Complete the fit-out", "Premises", "Counter, electrics and seating", 220000, 90000, "partially_paid", "Interior contractor"],
  ["Order the coffee machine and grinder", "Equipment", "Refurbished two-group machine and grinder", 260000, null, "unpaid", ""],
  ["Register the business", "Legal", "Registration and accountant's fee", 15000, 13500, "paid", "Accountant"],
  ["Apply for the food business licence", "Legal", "Food licence and local permissions", 20000, null, "unpaid", ""],
  ["Create the logo and basic brand", "Marketing", "Logo, cups and signage design", 35000, null, "unpaid", ""],
  ["Hire and train baristas", "People", "Training period wages, two baristas", 60000, null, "unpaid", ""],
];
const DONE: [string, number?][] = [["Talk to 15 potential customers"], ["Compare five competitors"], ["Decide whether to go ahead"], ["List one-off and monthly costs"], ["Work out the break-even point"], ["Confirm where the money comes from"], ["Choose a business structure"], ["Settle the name and check it is free"], ["Shortlist and visit three locations"], ["Register the business"], ["Sign the lease"]];
const OWNERS: Record<string, string> = { "Order the coffee machine and grinder": "Meera", "Complete the fit-out": "Arjun", "Hire and train baristas": "Meera", "Create the logo and basic brand": "Arjun" };

const NOTE = `# Barista interview questions

1. Walk me through dialling in a new bag of beans.
2. A guest says their coffee is sour. What do you check first?
3. Describe your busiest shift. What did you do when orders backed up?
4. How do you clean the machine at close?

## What to look for

- Tastes before serving
- Stays calm and talks to the guest
- Knows the cleaning routine without prompting
`;

export async function seedDemo(ctx: Ctx) {
  const target = addDays(ctx.today, 75);
  const { journey } = await createJourney({ ...ctx, today: addDays(ctx.today, -45) }, {
    title: "Filter & Fig, Indiranagar", business_type: "Café", location: "Bengaluru", budget: 1000000, target_date: target, stage: "setting_up",
    description: "A 20-seat speciality coffee shop serving filter coffee and a short breakfast menu.",
    project_description: "Demo journey. Names and amounts are examples.",
  }, { template: "cafe" });
  let plan = await getJourney(ctx, journey.id);
  const byTitle = new Map(plan.tasks.map((t) => [t.title, t]));
  for (const [title] of DONE) await updateTask(ctx, byTitle.get(title)!.id, { status: "completed" }, { confirmIncomplete: true });
  for (const [title, assignee] of Object.entries(OWNERS)) await updateTask(ctx, byTitle.get(title)!.id, { assignee });
  await updateTask(ctx, byTitle.get("Complete the fit-out")!.id, { status: "in_progress" });
  await updateTask(ctx, byTitle.get("Get quotes from three suppliers")!.id, { status: "in_progress", due_date: addDays(ctx.today, -3), notes: "Two quotes in. Waiting on the third roaster." });
  // Everything else still open should fall after today so the demo shows one real overdue task.
  plan = await getJourney(ctx, journey.id);
  let n = 3;
  for (const t of plan.tasks) if (t.status === "todo" && t.due_date! <= ctx.today) await updateTask(ctx, t.id, { due_date: addDays(ctx.today, (n += 3)) });
  for (const [task, category, description, estimated_amount, actual_amount, payment_status, vendor] of COSTS)
    await addBudgetItem(ctx, journey.id, { task_id: byTitle.get(task)!.id, category, description, estimated_amount, actual_amount, payment_status, vendor });
  await addDocument(ctx, journey.id, { name: "Barista interview questions", category: "Hiring", status: "ready", task_id: byTitle.get("Hire and train baristas")!.id }, { bytes: Buffer.from(NOTE), text: "text/markdown" });
  await shareJourney(ctx, journey.id, "plan");
  return journey.id;
}

/** A private copy of the demo that deletes itself, so visitors never see each other's changes. */
export async function createSandbox(timezone?: string) {
  await many(`DELETE FROM users WHERE sandbox_expires_at < now()`);
  const userId = await createUser({ name: "Demo founder", email: `${randomToken("", 9).toLowerCase()}@sandbox.invalid`, password: randomToken(), timezone, sandboxHours: 24 });
  await seedDemo(ctxFor((await userById(userId))!));
  return userId;
}

/** The evaluator account, created once from environment variables. */
export async function ensureEvaluator(email: string, password: string) {
  if (await one(`SELECT 1 FROM users WHERE lower(email) = lower($1)`, [email])) return false;
  const id = await createUser({ name: "Evaluator", email: email.toLowerCase(), password });
  await many(`UPDATE users SET onboarded_at = now() WHERE id = $1`, [id]);
  const u = (await userById(id))!;
  await seedDemo({ ...ctxFor(u), today: todayIn(u.timezone) });
  return true;
}
