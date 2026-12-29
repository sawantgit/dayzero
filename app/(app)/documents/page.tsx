import type { Metadata } from "next";
import { DocumentLibrary } from "@/components/document-library";
import { ButtonLink, Empty, PageHead } from "@/components/ui";
import { ctxFor, requirePageUser } from "@/lib/auth";
import { listDocuments } from "@/lib/services/documents";
import { listJourneys } from "@/lib/services/journeys";
export const metadata: Metadata = { title: "Documents" };
export default async function Page() {
  const ctx = ctxFor(await requirePageUser());
  const [docs, journeys] = await Promise.all([listDocuments(ctx), listJourneys(ctx)]);
  return (
    <>
      <PageHead title="Documents">The paperwork from all your journeys, with the tasks it belongs to.</PageHead>
      {journeys.length ? <DocumentLibrary docs={docs} journeys={journeys.map((j) => ({ id: j.id, title: j.title }))} /> : <Empty title="Documents live inside a journey" action={<ButtonLink kind="primary" href="/journeys/new">Create a journey</ButtonLink>}>Create one first, then drop in registration papers, quotes and leases and link them to the tasks that need them.</Empty>}
    </>
  );
}
