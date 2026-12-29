import Link from "next/link";
import { DemoButton } from "@/components/auth-forms";
import { Runway } from "@/components/runway";
import { ButtonLink, StateRing, Wordmark } from "@/components/ui";
import { currentUser } from "@/lib/auth";
import { addDays, dayLabel, todayIn } from "@/lib/domain/dates";
import { taskState, type StoredStatus } from "@/lib/domain/graph";
import { DEFAULT_PHASES, getTemplate, templateTasks } from "@/lib/domain/templates";

/** The hero shows the product's own café plan, 45 days in, so what visitors see is what they get. */
function example() {
  const today = todayIn("Asia/Kolkata"), start = addDays(today, -45), target = addDays(start, 120);
  const list = templateTasks(getTemplate("cafe")!);
  const status = new Map<string, StoredStatus>(list.map((t) => [t.key, t.at * 120 < 44 ? "completed" : ["suppliers", "fitout"].includes(t.key) ? "in_progress" : "todo"]));
  return { today, start, target, tasks: list.map((t) => ({ id: t.key, phase: t.phase, title: t.title, due_date: addDays(start, Math.round(120 * t.at)), state: taskState(status.get(t.key)!, (t.deps ?? []).map((d) => status.get(d)!)) })) };
}

const PLANS = [
  ["Free", "₹0", "One active journey", "Tasks, dependencies and budget"],
  ["Pro", "₹499 a month", "Unlimited journeys", "Documents, collaboration and advanced plans"],
  ["Business", "₹1,999 a month", "Several workspaces", "Team permissions and your own templates"],
];

export default async function Home() {
  const user = await currentUser();
  const ex = example();
  const pick = (...keys: string[]) => keys.map((k) => { const t = ex.tasks.find((x) => x.id === k)!; return { title: t.title, date: t.due_date }; });
  const contact = process.env.CONTACT_EMAIL;
  const start = <ButtonLink kind="primary" href={user ? "/journeys/new" : "/register"} className="!min-h-12 !px-6 !text-base">Start your journey</ButtonLink>;
  return (
    <div className="mx-auto max-w-6xl px-5 sm:px-8">
      <header className="flex items-center justify-between py-5">
        <Wordmark />
        <nav className="flex items-center gap-1 sm:gap-2"><a href="#how" className="hidden min-h-10 items-center px-3 text-sm text-soft hover:text-ink sm:flex">How it works</a><a href="#pricing" className="hidden min-h-10 items-center px-3 text-sm text-soft hover:text-ink sm:flex">Pricing</a><ButtonLink href={user ? "/overview" : "/login"}>{user ? "Workspace" : "Log in"}</ButtonLink></nav>
      </header>
      <main>
        <section className="pt-14 pb-20 sm:pt-24">
          <h1 className="max-w-[12ch] text-[clamp(2.75rem,8.5vw,6.25rem)] leading-[0.95] font-semibold tracking-[-0.05em]">Every beginning, figured out.</h1>
          <p className="mt-7 max-w-[46ch] text-lg text-soft">Turn complicated goals into clear plans and get everything you need to make them happen.</p>
          <div className="mt-8 flex flex-wrap items-center gap-3">{start}<ButtonLink kind="plain" href="#how" className="!min-h-12 !px-6 !text-base">See how it works</ButtonLink></div>
          <div className="mt-20">
            <p className="mb-3 text-sm"><span className="font-medium">Opening a café, 45 days in.</span> <span className="text-soft">Each dot is a task at its deadline.</span></p>
            <Runway {...ex} milestones={pick("decision", "register", "lease", "machine", "staff", "open")} />
          </div>
        </section>

        <section className="border-t border-line py-16 sm:py-20">
          <div className="grid gap-x-16 gap-y-6 lg:grid-cols-2">
            <h2 className="max-w-[18ch] text-3xl font-semibold sm:text-4xl">You know what you want to open. The hard part is what comes first.</h2>
            <div className="space-y-4 text-soft"><p>The bank wants your registration. The payment provider wants the bank account. The licence wants the lease. Do them in the wrong order and you pay rent on a shop that can&apos;t open.</p><p>DayZero is for people starting a small business for the first time. It holds the whole launch in one place: what to do, what has to happen before it, what it costs, the paperwork, and how many days are left.</p></div>
          </div>
        </section>

        <section id="how" className="scroll-mt-6 border-t border-line py-16 sm:py-20">
          <h2 className="text-3xl font-semibold sm:text-4xl">How it works</h2>
          <ol className="mt-10 grid gap-10 md:grid-cols-3">
            {[["Say what you are starting", "Choose a type of business, a launch date and a budget. Or describe it to Claude in your own words."],
              ["Get the plan in order", "Nine phases of tasks with deadlines counted back from launch. Tasks that have to wait are marked as blocked until they can start."],
              ["Work it to Day 0", "Tick things off, record what you spend, keep the documents and share a read-only link with anyone who needs to see it."]].map(([t, d], i) => (
              <li key={t}><span className="num text-sm font-medium text-violet">Step {i + 1}</span><h3 className="mt-2 text-lg font-semibold">{t}</h3><p className="mt-2 text-soft">{d}</p></li>))}
          </ol>
        </section>

        <section className="border-t border-line py-16 sm:py-20">
          <div className="flex flex-wrap items-end justify-between gap-6"><div><h2 className="text-3xl font-semibold sm:text-4xl">Inside a café journey</h2><p className="mt-3 max-w-[56ch] text-soft">This is the actual starting plan. The demo is a private copy with a budget and documents, ready to edit.</p></div>{!user && <DemoButton />}</div>
          <ol className="mt-10 grid gap-x-10 gap-y-9 sm:grid-cols-2 lg:grid-cols-3">
            {DEFAULT_PHASES.map((p, i) => <li key={p.name}><h3 className="font-semibold">{p.name}</h3><ul className="mt-3 space-y-2 text-sm">{ex.tasks.filter((t) => t.phase === i).map((t) => <li key={t.id} className="flex items-start gap-2.5"><span className="pt-0.5"><StateRing state={t.state} size={15} /></span><span className={`flex-1 ${t.state === "completed" ? "text-soft" : ""}`}>{t.title}</span><span className="num text-xs whitespace-nowrap text-soft">{dayLabel(t.due_date, ex.target)}</span></li>)}</ul></li>)}
          </ol>
        </section>

        <section className="border-t border-line py-16 sm:py-20">
          <h2 className="text-3xl font-semibold sm:text-4xl">What you get</h2>
          <dl className="mt-9 grid gap-x-16 gap-y-7 sm:grid-cols-2">
            {[["The right order", "See which task is holding up the rest, and what you can start today."], ["A budget that adds up", "Estimates, payments, what is left and what is still owed, recalculated on every change."],
              ["Paperwork next to the task", "Upload the certificate, the lease or a quote and link it to the step that needs it."], ["A link you control", "Show your plan to a partner or a lender without giving them your account. Turn it off whenever you want."],
              ["Claude, if you use it", "Connect your own Claude and ask it to build or change the plan. The changes appear here straight away."], ["No AI inside", "DayZero contains no AI model and works fully without one. Your plan stays here when Claude is closed."]].map(([t, d]) => <div key={t}><dt className="font-semibold">{t}</dt><dd className="mt-1 text-soft">{d}</dd></div>)}
          </dl>
          <p className="mt-9"><Link href="/connect" className="font-medium text-violet underline underline-offset-4">How to connect Claude</Link></p>
        </section>

        <section id="pricing" className="scroll-mt-6 border-t border-line py-16 sm:py-20">
          <h2 className="text-3xl font-semibold sm:text-4xl">Proposed pricing</h2>
          <p className="mt-3 max-w-[60ch] text-soft">These are planned prices, not final ones. Everything is free during this preview and no payment details are taken.</p>
          <div className="mt-8 divide-y divide-line border-y border-line">{PLANS.map(([n, price, a, b]) => <div key={n} className="grid gap-x-8 gap-y-1 py-5 sm:grid-cols-[8rem_12rem_1fr]"><h3 className="font-semibold">{n}</h3><p className="num">{price}</p><p className="text-soft">{a}. {b}.</p></div>)}</div>
          <div className="mt-10">{start}</div>
        </section>
      </main>
      <footer className="flex flex-wrap items-start justify-between gap-6 border-t border-line py-10 text-sm text-soft">
        <div><Wordmark className="text-ink" /><p className="mt-2">Every beginning, figured out.</p></div>
        <div className="flex flex-wrap gap-x-6 gap-y-2"><Link href="/connect" className="hover:text-ink">Connect Claude</Link><Link href="/privacy" className="hover:text-ink">Privacy</Link>{contact && <a href={`mailto:${contact}`} className="hover:text-ink">{contact}</a>}<a href="https://github.com/sawantgit" className="hover:text-ink">Contact on GitHub</a></div>
      </footer>
    </div>
  );
}
