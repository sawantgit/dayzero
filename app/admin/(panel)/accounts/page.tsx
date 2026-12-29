import type { Metadata } from "next";
import Link from "next/link";
import { Quiet, TypeTag, count, from, onDay, stayed, when } from "@/components/admin-ui";
import { Button, Input, PageHead } from "@/components/ui";
import { accountCounts, accounts, endedDemos, requireAdmin, type AccountType } from "@/lib/admin";

export const metadata: Metadata = { title: "Accounts" };
const LIMIT = 200;
const TYPES = [["", "Everyone"], ["customer", "Customers"], ["demo", "Demos"], ["test", "Tests"]] as const;
const NOTE: Record<string, string> = {
  "": "Every account there is. Open one to see its logins and activity, or to manage it.",
  customer: "People who signed up with an email and password.",
  demo: "One is made each time someone opens the demo. It deletes itself after 24 hours, and a record stays for 90 days.",
  test: "Made by the automated check that signs up on the live site after each update. Safe to delete.",
};
const GRID = "md:grid-cols-[minmax(0,1.5fr)_minmax(0,1.2fr)_8.5rem_8.5rem_5.5rem_6.5rem]";

export default async function Page({ searchParams }: { searchParams: Promise<{ q?: string; type?: string }> }) {
  await requireAdmin();
  const sp = await searchParams, q = String(sp.q ?? "").slice(0, 100), type = TYPES.find(([t]) => t === sp.type)?.[0] ?? "";
  const [list, n, ended] = await Promise.all([accounts(q, LIMIT, (type || undefined) as AccountType | undefined), accountCounts(), type === "demo" && !q ? endedDemos(LIMIT) : []]);
  const total: Record<string, number> = { "": n.customer + n.demo + n.test, ...n };
  return (
    <>
      <PageHead title="Accounts">{NOTE[type]}</PageHead>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <nav aria-label="Show" className="flex flex-wrap gap-1.5">{TYPES.map(([t, label]) => <Link key={t} href={t ? `/admin/accounts?type=${t}` : "/admin/accounts"} aria-current={t === type ? "true" : undefined} className={`inline-flex min-h-9 items-center gap-1.5 rounded-md px-3 text-sm ${t === type ? "bg-accent-wash font-medium text-accent-text" : "text-soft hover:bg-sunk hover:text-ink"}`}>{label}<span className="num text-xs">{total[t]}</span></Link>)}</nav>
        <form role="search" className="flex w-full gap-2 sm:w-80">{type && <input type="hidden" name="type" value={type} />}<Input name="q" type="search" defaultValue={q} aria-label="Search by name or email" placeholder="Name or email" /><Button type="submit">Search</Button></form>
      </div>
      {!list.length ? <Quiet>{q ? <>No account matches “{q}”. <Link href="/admin/accounts" className="font-medium text-accent-text underline underline-offset-2">Show everyone</Link></> : "None right now."}</Quiet> : (
        <>
          <ul className="divide-y divide-line border-y border-line">
            <li className={`hidden gap-4 py-2 text-xs text-soft md:grid ${GRID}`} aria-hidden><span>Account</span><span>Last login from</span><span>Created</span><span>Last seen</span><span>Changes</span><span>Claude</span></li>
            {list.map((a) => (
              <li key={a.id}><Link href={`/admin/accounts/${a.id}`} className={`group grid grid-cols-1 gap-x-4 gap-y-1 py-3 text-sm md:items-baseline ${GRID}`}>
                <span className="min-w-0"><span className="font-medium group-hover:text-accent-text">{a.name}</span><TypeTag type={a.type} />{a.suspended_at && <span className="ml-2 rounded bg-warn-wash px-1.5 py-0.5 text-xs text-warn">Paused</span>}
                  <span className="block truncate text-soft">{a.email ?? (a.expires_at! < new Date() ? "Ended, waiting to be deleted" : `Ends ${when(a.expires_at!)}`)}</span></span>
                <span className="min-w-0 truncate text-soft">{from(a) || "Not recorded"}</span>
                <span className="num hidden text-soft md:block">{when(a.created_at)}</span>
                <span className="num hidden text-soft md:block">{a.last_seen ? when(a.last_seen) : "Not recorded"}</span>
                <span className="num hidden text-soft md:block">{a.changes}</span>
                <span className="hidden text-soft md:block">{a.claude ? "Connected" : "No"}</span>
                <span className="num text-soft md:hidden">{count(a.changes, "change")}, {a.last_seen ? `last seen ${when(a.last_seen)}` : `created ${onDay(a.created_at)}`}</span>
              </Link></li>))}
          </ul>
          {list.length === LIMIT && <p className="mt-4 text-sm text-soft">Showing the newest {LIMIT}. Search to find others.</p>}
        </>
      )}
      {type === "demo" && !q && <section aria-labelledby="ended" className="mt-11">
        <h2 id="ended" className="mb-3 text-base font-semibold">Ended demos</h2>
        {!ended.length ? <Quiet>None yet. When a demo is deleted, its record moves here.</Quiet> : <ul className="divide-y divide-line border-y border-line">{ended.map((d) => (
          <li key={d.id} className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 py-3 text-sm"><span className="min-w-0"><span className="font-medium">{d.name}</span><span className="block text-soft">{from(d) || "Browser not recorded"}</span></span>
            <span className="num text-soft sm:text-right">{when(d.opened_at)}{d.last_seen && `, used for ${stayed(d.opened_at, d.last_seen)}`}<span className="block">{count(d.changes, "change")}, {d.tasks_done} of {d.tasks} tasks done, {count(d.documents, "document")}{d.claude && ", used Claude"}</span></span></li>))}</ul>}
      </section>}
      <p className="mt-4 text-sm text-soft">Times are Indian time.</p>
    </>
  );
}
