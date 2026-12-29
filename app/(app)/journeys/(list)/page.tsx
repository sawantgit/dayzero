import type { Metadata } from "next";
import { JourneyCards } from "@/components/journey-list";
import { ButtonLink, Empty, PageHead } from "@/components/ui";
import { ctxFor, requirePageUser } from "@/lib/auth";
import { listJourneys, phaseTracks } from "@/lib/services/journeys";

export const metadata: Metadata = { title: "My journeys" };
export default async function Page() {
  const ctx = ctxFor(await requirePageUser());
  const [journeys, tracks] = await Promise.all([listJourneys(ctx), phaseTracks(ctx)]);
  const active = journeys.filter((j) => j.status === "active"), rest = journeys.filter((j) => j.status !== "active");
  return (
    <>
      <PageHead title="My journeys" action={<ButtonLink kind="primary" href="/journeys/new">Create journey</ButtonLink>}>Each one holds the plan, the budget and the paperwork for something you are starting.</PageHead>
      {!journeys.length && <Empty title="No journeys yet. Every great thing starts somewhere." action={<><ButtonLink kind="primary" href="/journeys/new">Create your first journey</ButtonLink><ButtonLink href="/templates">See starting plans</ButtonLink></>}>Name what you want to start, choose a date, and DayZero lays out the steps in order.</Empty>}
      {active.length > 0 && <JourneyCards journeys={active} tracks={tracks} today={ctx.today} />}
      {rest.length > 0 && <section aria-labelledby="rest" className={active.length ? "mt-11" : ""}><h2 id="rest" className="mb-4 text-lg font-semibold">Paused, completed and archived</h2><JourneyCards journeys={rest} tracks={tracks} today={ctx.today} /></section>}
    </>
  );
}
