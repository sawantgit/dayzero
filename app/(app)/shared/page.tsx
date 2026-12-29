import type { Metadata } from "next";
import Link from "next/link";
import { SaveShare } from "@/components/save-share";
import { Empty, PageHead, ProgressRing } from "@/components/ui";
import { ctxFor, requirePageUser } from "@/lib/auth";
import { formatDate } from "@/lib/domain/dates";
import { listShared } from "@/lib/services/sharing";
export const metadata: Metadata = { title: "Shared with me" };
export default async function Page() {
  const list = await listShared(ctxFor(await requirePageUser()));
  return (
    <>
      <PageHead title="Shared with me">Journeys other people shared that you chose to keep. They disappear if the owner turns off the link.</PageHead>
      {list.length ? <ul className="surface divide-y divide-line">{list.map((s) => (
        <li key={s.share_id} className="flex items-center gap-4 px-4 py-4 text-sm sm:px-5"><ProgressRing percent={s.total ? Math.floor((s.completed / s.total) * 100) : 0} size={42} label={`${s.title} progress`} />
          <Link href={`/share/${s.token}`} className="min-w-0 flex-1 rounded-md transition-colors hover:text-accent-text"><span className="text-base font-semibold">{s.title}</span><span className="num block text-soft">From {s.owner_name}. {s.completed} of {s.total} tasks done{s.target_date && `, launching ${formatDate(s.target_date, true)}`}.</span></Link><SaveShare saved shareId={s.share_id} token={s.token} />
        </li>))}</ul> : <Empty title="Nothing shared with you yet">When someone sends you a DayZero link, open it while logged in and choose “Keep in my workspace”.</Empty>}
    </>
  );
}
