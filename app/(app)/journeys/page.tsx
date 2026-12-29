import type { Metadata } from "next";
import { JourneyRows } from "@/components/journey-list";
import { ButtonLink, Empty, PageHead } from "@/components/ui";
import { ctxFor, requirePageUser } from "@/lib/auth";
import { listJourneys } from "@/lib/services/journeys";

export const metadata: Metadata = { title: "My journeys" };
export default async function Page() {
  const ctx = ctxFor(await requirePageUser());
  const journeys = await listJourneys(ctx);
  return (
    <>
      <PageHead title="My journeys" action={<ButtonLink kind="primary" href="/journeys/new">Create journey</ButtonLink>} />
      {journeys.length ? <JourneyRows journeys={journeys} today={ctx.today} /> : <Empty title="No journeys yet" action={<ButtonLink href="/templates">See starting plans</ButtonLink>}>A journey holds everything for one business: the plan, the budget and the paperwork.</Empty>}
    </>
  );
}
