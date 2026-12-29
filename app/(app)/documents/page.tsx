import type { Metadata } from "next";
import { DocumentLibrary } from "@/components/document-library";
import { ButtonLink, Empty, PageHead } from "@/components/ui";
import { ctxFor, requirePageUser } from "@/lib/auth";
import { listDocuments } from "@/lib/services/documents";
export const metadata: Metadata = { title: "Documents" };
export default async function Page() {
  const docs = await listDocuments(ctxFor(await requirePageUser()));
  return (
    <>
      <PageHead title="Documents">Files from all your journeys. Upload from inside a journey.</PageHead>
      {docs.length ? <DocumentLibrary docs={docs} /> : <Empty title="No documents yet" action={<ButtonLink href="/journeys">Open a journey</ButtonLink>}>Files you upload to a journey are listed here.</Empty>}
    </>
  );
}
