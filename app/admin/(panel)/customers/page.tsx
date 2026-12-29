import type { Metadata } from "next";
import Link from "next/link";
import { Quiet, count, onDay, when } from "@/components/admin-ui";
import { Button, Input, PageHead } from "@/components/ui";
import { customers, requireAdmin } from "@/lib/admin";

export const metadata: Metadata = { title: "Customers" };
const LIMIT = 200;
export default async function Page({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  await requireAdmin();
  const q = String((await searchParams).q ?? "").slice(0, 100);
  const list = await customers(q, LIMIT);
  return (
    <>
      <PageHead title="Customers">Everyone with an account. Open one to see its details or manage it.</PageHead>
      <form role="search" className="mb-6 flex max-w-md gap-2"><Input name="q" type="search" defaultValue={q} aria-label="Search by name or email" placeholder="Name or email" /><Button type="submit">Search</Button></form>
      {!list.length ? <Quiet>{q ? <>No customer matches “{q}”. <Link href="/admin/customers" className="font-medium text-accent-text underline underline-offset-2">Show everyone</Link></> : "Nobody has signed up yet."}</Quiet> : (
        <>
          <ul className="divide-y divide-line border-y border-line">
            <li className="hidden grid-cols-[minmax(0,2fr)_7rem_9rem_6rem_9rem] gap-4 py-2 text-xs text-soft md:grid" aria-hidden><span>Customer</span><span>Joined</span><span>Last seen</span><span>Journeys</span><span>Claude</span></li>
            {list.map((c) => (
              <li key={c.id}><Link href={`/admin/customers/${c.id}`} className="group grid grid-cols-1 gap-x-4 gap-y-1 py-3 text-sm md:grid-cols-[minmax(0,2fr)_7rem_9rem_6rem_9rem] md:items-baseline">
                <span className="min-w-0"><span className="font-medium group-hover:text-accent-text">{c.name}</span>{c.suspended_at && <span className="ml-2 rounded bg-warn-wash px-1.5 py-0.5 text-xs text-warn">Paused</span>}<span className="block truncate text-soft">{c.email}</span></span>
                <span className="num hidden text-soft md:block">{onDay(c.created_at)}</span>
                <span className="num hidden text-soft md:block">{c.last_seen ? when(c.last_seen) : "Not recorded"}</span>
                <span className="num hidden text-soft md:block">{c.journeys}</span>
                <span className="hidden text-soft md:block">{c.claude ? "Connected" : "Not connected"}</span>
                <span className="num text-soft md:hidden">{count(c.journeys, "journey")}, {c.last_seen ? `last seen ${when(c.last_seen)}` : `joined ${onDay(c.created_at)}`}</span>
              </Link></li>))}
          </ul>
          <p className="mt-4 text-sm text-soft">{list.length === LIMIT ? `Showing the newest ${LIMIT}. Search to find others.` : count(list.length, "customer")}</p>
        </>
      )}
    </>
  );
}
