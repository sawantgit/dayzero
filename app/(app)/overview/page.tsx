import type { Metadata } from "next";
import Link from "next/link";
import { Ago } from "@/components/ago";
import { JourneyRows } from "@/components/journey-list";
import { ButtonLink, Empty, PageHead } from "@/components/ui";
import { ctxFor, requirePageUser } from "@/lib/auth";
import { via } from "@/lib/domain/labels";
import { dayLabel, formatDate } from "@/lib/domain/dates";
import { overview } from "@/lib/services/journeys";

export const metadata: Metadata = { title: "Overview" };
export default async function Page() {
  const user = await requirePageUser();
  const ctx = ctxFor(user);
  const { journeys, upcoming, activity } = await overview(ctx);
  const active = journeys.filter((j) => j.status === "active");
  const late = upcoming.filter((t) => t.due_date < ctx.today).length;
  return (
    <>
      <PageHead title={`Welcome, ${user.name.split(" ")[0]}`} action={<ButtonLink kind="primary" href="/journeys/new">Create journey</ButtonLink>}>
        {active.length ? `${active.length} active ${active.length === 1 ? "journey" : "journeys"}.${late ? ` ${late} ${late === 1 ? "task needs" : "tasks need"} attention.` : ""}` : "Start with the business you want to open."}
      </PageHead>
      {journeys.length === 0 ? (
        <Empty title="Create your first journey" action={<><ButtonLink kind="primary" href="/journeys/new">Create journey</ButtonLink><ButtonLink href="/connect">Connect Claude</ButtonLink></>}>
          Pick a type of business and a launch date, and DayZero lays out nine phases of tasks in order. Or describe your idea to Claude and let it build the plan here.
        </Empty>
      ) : (
        <>
          <section aria-labelledby="active"><h2 id="active" className="mb-3 text-base font-semibold">Active journeys</h2>
            {active.length ? <JourneyRows journeys={active} today={ctx.today} /> : <Empty title="Nothing active">Open a journey and set its status back to active to see it here.</Empty>}
          </section>
          <div className="mt-10 grid gap-10 lg:grid-cols-2">
            <section aria-labelledby="up"><h2 id="up" className="mb-3 text-base font-semibold">Next deadlines</h2>
              {upcoming.length ? <ul className="divide-y divide-line border-y border-line">{upcoming.map((t) => (
                <li key={t.id}><Link href={`/journeys/${t.journey_id}?tab=plan&task=${t.id}`} className="group flex items-baseline justify-between gap-4 py-2.5 text-sm">
                  <span className="min-w-0"><span className="group-hover:text-violet">{t.title}</span>{active.length > 1 && <span className="block truncate text-xs text-soft">{t.journey_title}</span>}</span>
                  <span className={`num shrink-0 text-right ${t.due_date < ctx.today ? "font-medium text-late" : "text-soft"}`}>{formatDate(t.due_date)}{t.target_date && <span className="ml-2 inline-block w-16 whitespace-nowrap text-xs">{dayLabel(t.due_date, t.target_date)}</span>}</span>
                </Link></li>))}</ul> : <p className="border-y border-line py-4 text-sm text-soft">No dated tasks are open.</p>}
            </section>
            <section aria-labelledby="act"><h2 id="act" className="mb-3 text-base font-semibold">Recent activity</h2>
              <ul className="divide-y divide-line border-y border-line">{activity.map((a) => (
                <li key={a.id} className="flex items-baseline justify-between gap-4 py-2.5 text-sm"><Link href={`/journeys/${a.journey_id}?tab=activity`} className="min-w-0 hover:text-violet">{a.summary}</Link><span className="shrink-0 text-xs text-soft">{via(a.source)} <Ago date={a.created_at} /></span></li>))}</ul>
            </section>
          </div>
        </>
      )}
    </>
  );
}
