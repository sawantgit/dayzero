import type { Metadata } from "next";
import Link from "next/link";
import { SaveShare } from "@/components/save-share";
import { Empty, PageHead } from "@/components/ui";
import { ctxFor, requirePageUser } from "@/lib/auth";
import { formatDate } from "@/lib/domain/dates";
import { listShared } from "@/lib/services/sharing";
export const metadata: Metadata = { title: "Shared with me" };
export default async function Page() {
  const list = await listShared(ctxFor(await requirePageUser()));
  return (
    <>
      <PageHead title="Shared with me">Journeys other people shared that you chose to keep. They disappear if the owner turns off the link.</PageHead>
      {list.length ? <ul className="divide-y divide-line border-y border-line">{list.map((s) => (
        <li key={s.share_id} className="flex items-center justify-between gap-4 py-4 text-sm">
          <Link href={`/share/${s.token}`} className="min-w-0 hover:text-violet"><span className="text-base font-medium">{s.title}</span><span className="num block text-soft">From {s.owner_name}. {s.completed} of {s.total} tasks done{s.target_date && `, launching ${formatDate(s.target_date, true)}`}.</span></Link><SaveShare saved shareId={s.share_id} token={s.token} />
        </li>))}</ul> : <Empty title="Nothing shared with you yet">When someone sends you a DayZero link, open it while logged in and choose “Keep in my workspace”.</Empty>}
    </>
  );
}
