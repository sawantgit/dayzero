import type { Metadata } from "next";
import Link from "next/link";
import { AdminRefresh } from "@/components/admin-refresh";
import { List, LoginRow, PersonRow, Quiet, Stats, count, when } from "@/components/admin-ui";
import { accounts, liveNow, recentLogins, requireAdmin, totals } from "@/lib/admin";

export const metadata: Metadata = { title: "Live now" };
const stay = (d: Date) => { const m = Math.floor((Date.now() - d.getTime()) / 60_000); return m < 1 ? "Just arrived" : m < 60 ? `Here ${m} min` : `Here ${Math.floor(m / 60)} h ${m % 60} min`; };
const More = ({ href, children }: { href: string; children: string }) => <Link href={href} className="text-sm font-medium text-accent-text underline underline-offset-4">{children}</Link>;

export default async function Page() {
  await requireAdmin();
  const [live, t, logins, newest] = await Promise.all([liveNow(), totals(), recentLogins(6), accounts("", 6)]);
  return (
    <>
      <AdminRefresh />
      <h1 className="text-3xl font-bold tracking-[-0.038em] sm:text-4xl"><span className="num">{live.length}{live.length === 100 && "+"}</span> {live.length === 1 ? "session" : "sessions"} live now</h1>
      <p className="mt-2 text-sm text-soft">Updates every 20 seconds while this page is open. One session is one open tab.</p>
      <div className="mt-6">
        {live.length ? <List>{live.map((v) => <PersonRow key={v.id} name={v.name ?? "Visitor"} email={v.email} type={v.type} href={v.account_id && `/admin/accounts/${v.account_id}`} main={v.page} sub={stay(v.started_at)} />)}</List>
          : <Quiet>Nobody has DayZero open right now.</Quiet>}
      </div>
      <div className="mt-9"><Stats items={[["Visits today", t.visits_today], ["Logins today", t.logins_today], ["Demos today", t.demos_today], ["Customers", t.customers], ["New in 7 days", t.new_week]]} /></div>
      <div className="mt-11 grid grid-cols-1 gap-10 lg:grid-cols-2">
        <section aria-labelledby="l"><div className="mb-3 flex items-baseline justify-between"><h2 id="l" className="text-base font-semibold">Recent logins</h2><More href="/admin/logins">All logins</More></div>
          {logins.length ? <List>{logins.map((l) => <LoginRow key={l.id} l={l} />)}</List> : <Quiet>No logins recorded yet.</Quiet>}</section>
        <section aria-labelledby="c"><div className="mb-3 flex items-baseline justify-between"><h2 id="c" className="text-base font-semibold">Newest accounts</h2><More href="/admin/accounts">All accounts</More></div>
          {newest.length ? <List>{newest.map((c) => <PersonRow key={c.id} name={c.name} email={c.email} type={c.type} href={`/admin/accounts/${c.id}`} main={c.changes ? count(c.changes, "change") : "No changes yet"} sub={when(c.created_at)} />)}</List> : <Quiet>Nobody has signed up yet.</Quiet>}</section>
      </div>
      <p className="mt-9 text-sm text-soft">Times are Indian time. The totals count customers only, apart from visits and demos.</p>
    </>
  );
}
