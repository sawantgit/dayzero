import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Plus } from "lucide-react";
import { ActivityList } from "@/components/activity";
import { JourneyCards } from "@/components/journey-list";
import { ButtonLink, Empty, ProgressRing } from "@/components/ui";
import { ctxFor, requirePageUser } from "@/lib/auth";
import { dayLabel, hourIn, nearDate } from "@/lib/domain/dates";
import { overview } from "@/lib/services/journeys";

export const metadata: Metadata = { title: "Overview" };
export default async function Page() {
  const user = await requirePageUser();
  const ctx = ctxFor(user);
  const { journeys, tracks, upcoming, activity } = await overview(ctx);
  const active = journeys.filter((j) => j.status === "active"), ids = new Set(active.map((j) => j.id));
  const total = active.reduce((s, j) => s + j.total, 0), done = active.reduce((s, j) => s + j.completed, 0), pct = total ? Math.floor((done / total) * 100) : 0;
  const ahead = tracks.filter((t) => ids.has(t.journey_id) && t.total > t.completed).length;
  const hour = hourIn(user.timezone), hello = hour < 5 ? "Working late" : hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const date = new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).format(Date.parse(`${ctx.today}T00:00:00Z`));
  const stat = (n: number, label: string) => <div><dd className="num text-2xl font-bold tracking-tight">{n}</dd><dt className="mt-0.5 text-sm text-soft">{label}</dt></div>;
  const days = [...new Set(upcoming.map((t) => (t.due_date < ctx.today ? "late" : t.due_date)))];
  return (
    <>
      <header className="flex flex-wrap items-end justify-between gap-x-8 gap-y-5">
        <div>
          <p className="text-sm text-soft"><span className="font-medium text-ink">{hello}, {user.name.split(" ")[0]}.</span> {date}</p>
          <h1 className="mt-3 text-[2rem] leading-[1.05] font-bold tracking-[-0.04em] sm:text-[2.75rem]">Your next chapter starts here.</h1>
          <p className="mt-3 text-soft">Everything you&apos;re working towards, in one place.</p>
        </div>
        <ButtonLink kind="primary" href="/journeys/new"><Plus size={17} aria-hidden />Create journey</ButtonLink>
      </header>

      {!journeys.length ? (
        <Empty className="mt-10" title="No journeys yet. Every great thing starts somewhere." action={<><ButtonLink kind="primary" href="/journeys/new">Start the first one</ButtonLink><ButtonLink href="/connect">Build it with Claude</ButtonLink></>}>
          Pick what you want to start and a launch date, and DayZero lays out nine phases of tasks in order. Or describe your idea to Claude and let it build the plan here.
        </Empty>
      ) : (
        <>
          <dl className="mt-9 grid grid-cols-2 items-center gap-x-6 gap-y-6 border-y border-line py-5 sm:grid-cols-4">
            {stat(active.length, active.length === 1 ? "Active journey" : "Active journeys")}{stat(journeys.filter((j) => j.status === "completed").length, "Completed journeys")}{stat(ahead, ahead === 1 ? "Milestone ahead" : "Milestones ahead")}
            <div className="flex items-center gap-3.5"><ProgressRing percent={pct} size={46} stroke={5} label="Overall progress" /><div><dd className="num text-2xl leading-none font-bold tracking-tight">{pct}%</dd><dt className="mt-1 text-sm text-soft">{done} of {total} tasks</dt></div></div>
          </dl>

          <section aria-labelledby="continue" className="mt-10">
            <div className="mb-4 flex items-baseline justify-between"><h2 id="continue" className="text-lg font-semibold">Continue where you left off</h2>{journeys.length > 4 && <Link href="/journeys" className="text-sm font-medium text-accent-text hover:underline">All journeys</Link>}</div>
            {active.length ? <JourneyCards journeys={active.slice(0, 4)} tracks={tracks} today={ctx.today} /> : <Empty title="Nothing active right now" action={<ButtonLink href="/journeys">See all journeys</ButtonLink>}>Open a journey and set its status back to active to continue it here.</Empty>}
          </section>

          <div className="mt-12 grid gap-x-14 gap-y-12 lg:grid-cols-2">
            <section aria-labelledby="up"><h2 id="up" className="mb-4 text-lg font-semibold">Upcoming tasks</h2>
              {upcoming.length ? (
                <ol>{days.map((d, i) => {
                  const late = d === "late", list = upcoming.filter((t) => (late ? t.due_date < ctx.today : t.due_date === d));
                  return (
                    <li key={d} className="relative pb-5 pl-7 last:pb-0">
                      {i < days.length - 1 && <span aria-hidden className="absolute top-4 bottom-[-0.25rem] left-[5px] w-px bg-line" />}
                      <span aria-hidden className={`absolute top-[5px] left-0 size-[11px] rounded-full border-[2.5px] ${late ? "border-late-fill bg-late-fill" : d === ctx.today ? "border-accent bg-accent" : "border-accent bg-paper"}`} />
                      <h3 className={`num text-sm font-semibold tracking-normal ${late ? "text-late" : ""}`}>{late ? "Overdue" : nearDate(d, ctx.today)}</h3>
                      <ul className="mt-1">{list.map((t) => <li key={t.id}><Link href={`/journeys/${t.journey_id}?tab=plan&task=${t.id}`} className="group -mx-2 flex items-baseline justify-between gap-4 rounded-md px-2 py-1.5 text-sm transition-colors hover:bg-sunk">
                        <span className="min-w-0">{t.title}{active.length > 1 && <span className="block truncate text-xs text-soft">{t.journey_title}</span>}</span>
                        <span className="num flex shrink-0 items-center gap-1.5 text-xs text-soft">{late ? nearDate(t.due_date, ctx.today) : t.target_date && dayLabel(t.due_date, t.target_date)}<ArrowRight size={13} aria-hidden className="opacity-0 transition-[opacity,transform] group-hover:translate-x-0.5 group-hover:opacity-100" /></span></Link></li>)}</ul>
                    </li>);
                })}</ol>
              ) : <p className="surface px-5 py-6 text-sm text-soft">No open task has a deadline. Add dates in a journey&apos;s execution plan and they line up here.</p>}
            </section>
            <section aria-labelledby="act"><h2 id="act" className="mb-3 text-lg font-semibold">Recent activity</h2><ActivityList items={activity} href={(a) => `/journeys/${a.journey_id}?tab=activity`} /></section>
          </div>
        </>
      )}
    </>
  );
}
