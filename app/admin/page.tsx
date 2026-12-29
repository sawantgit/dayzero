import type { Metadata } from "next";
import Link from "next/link";
import { AdminRefresh } from "@/components/admin-refresh";
import { Button, Field, Input, Wordmark } from "@/components/ui";
import { adminConfig, dashboard, isAdmin } from "@/lib/admin";

export const metadata: Metadata = { title: "Admin", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

const ERRORS: Record<string, string> = {
  code: "That code is wrong or has expired. Check the newest email, or ask for a new code.",
  limit: "Too many attempts. Wait 15 minutes and try again.",
  failed: "Something went wrong. Try again in a minute.",
};
const when = (d: Date) => new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" }).format(d);
const stay = (d: Date) => { const m = Math.floor((Date.now() - d.getTime()) / 60_000); return m < 1 ? "just arrived" : m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`; };
const KIND = { signup: "Signed up", login: "Logged in", demo: "Opened the demo" };
const ROW = "flex items-baseline justify-between gap-4 py-3";

export default async function Admin({ searchParams }: { searchParams: Promise<{ error?: string; step?: string }> }) {
  if (!(await isAdmin())) {
    const { error: code, step } = await searchParams;
    const error = code && ERRORS[code];
    const alert = error && <p role="alert" className="mt-5 rounded-md bg-late-wash px-3 py-2 text-sm text-late">{error}</p>;
    return (
      <div className="mx-auto flex min-h-dvh max-w-sm flex-col px-5 py-8">
        <Wordmark />
        <main className="my-auto py-12">
          <h1 className="text-2xl font-semibold">Admin</h1>
          {!adminConfig() ? <p className="mt-2 text-soft">Admin sign-in isn&apos;t set up yet, so this page is closed.</p>
            : step === "code" ? <>
              <p className="mt-2 text-soft">If that is the owner&apos;s address, a 6-digit code is on its way. It can take a minute, so check spam too.</p>
              {alert}
              <form action="/admin/login" method="post" className="mt-6 space-y-4">
                <Field label="Code"><Input name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9 ]{6,8}" maxLength={8} required autoFocus className="num !text-lg tracking-[0.2em]" /></Field>
                <Button type="submit" kind="primary" className="w-full">Open the dashboard</Button>
              </form>
              <p className="mt-5 text-sm text-soft"><Link href="/admin" className="font-medium text-violet underline underline-offset-2">Send a new code</Link></p>
            </> : <>
              <p className="mt-2 text-soft">Only the owner can open this page. Enter your Gmail address to get a sign-in code.</p>
              {alert}
              <form action="/admin/code" method="post" className="mt-6 space-y-4">
                <Field label="Email"><Input name="email" type="email" autoComplete="email" required /></Field>
                <Button type="submit" kind="primary" className="w-full">Email me a code</Button>
              </form>
            </>}
        </main>
      </div>
    );
  }
  const { live, totals: t, logins, accounts } = await dashboard();
  const stats: [string, number][] = [["Accounts", t.accounts], ["New in 7 days", t.new_week], ["Logins today", t.logins_today], ["Demos today", t.demos_today], ["Visits today", t.visits_today]];
  return (
    <div className="mx-auto max-w-5xl px-5 pb-16 sm:px-8">
      <AdminRefresh />
      <header className="flex items-center justify-between py-5"><Wordmark /><form action="/admin/logout" method="post"><Button type="submit" kind="quiet">Sign out</Button></form></header>
      <main>
        <section className="pt-6" aria-labelledby="now">
          <h1 id="now" className="text-4xl font-semibold tracking-[-0.03em] sm:text-5xl"><span className="num">{live.length}{live.length === 100 && "+"}</span> {live.length === 1 ? "session" : "sessions"} live now</h1>
          <p className="mt-2 text-sm text-soft">Updates every 20 seconds. One session is one open tab.</p>
          {live.length > 0 && <ul className="mt-6 divide-y divide-line border-y border-line">
            {live.map((v) => <li key={v.id} className={ROW}>
              <span className="min-w-0"><span className="font-medium">{v.name ?? (v.demo ? "Demo user" : "Visitor")}</span>{v.email && <span className="block truncate text-sm text-soft">{v.email}</span>}</span>
              <span className="shrink-0 text-right text-sm">{v.page}<span className="num block text-soft">{stay(v.started_at)}</span></span>
            </li>)}
          </ul>}
        </section>

        <dl className="mt-10 grid grid-cols-2 gap-x-6 gap-y-5 sm:grid-cols-5">
          {stats.map(([k, n]) => <div key={k} className="flex flex-col-reverse"><dt className="text-sm text-soft">{k}</dt><dd className="num text-2xl font-semibold">{n}</dd></div>)}
        </dl>

        <div className="mt-12 grid gap-12 md:grid-cols-2">
          <section>
            <h2 className="text-lg font-semibold">Recent logins</h2>
            {logins.length ? <ul className="mt-3 divide-y divide-line border-y border-line">{logins.map((l) => <li key={l.id} className={ROW}>
              <span className="min-w-0"><span className="font-medium">{l.name ?? (l.kind === "demo" ? "Demo user" : "Deleted account")}</span>{l.email && <span className="block truncate text-sm text-soft">{l.email}</span>}</span>
              <span className="shrink-0 text-right text-sm">{KIND[l.kind]}<span className="num block text-soft">{when(l.created_at)}</span></span>
            </li>)}</ul> : <p className="mt-3 text-sm text-soft">Logins appear here from now on. Earlier ones weren&apos;t recorded.</p>}
          </section>
          <section>
            <h2 className="text-lg font-semibold">Accounts</h2>
            {accounts.length ? <ul className="mt-3 divide-y divide-line border-y border-line">{accounts.map((a) => <li key={a.id} className={ROW}>
              <span className="min-w-0"><span className="font-medium">{a.name}</span><span className="block truncate text-sm text-soft">{a.email}</span></span>
              <span className="num shrink-0 text-right text-sm">{a.journeys} {a.journeys === 1 ? "journey" : "journeys"}<span className="block text-soft">{a.last_login ? `Last login ${when(a.last_login)}` : `Joined ${when(a.created_at)}`}</span></span>
            </li>)}</ul> : <p className="mt-3 text-sm text-soft">Nobody has created an account yet.</p>}
          </section>
        </div>
        <p className="mt-10 text-sm text-soft">Times are Indian time. The newest 25 logins and 50 accounts are shown. Automated test accounts are left out.</p>
      </main>
    </div>
  );
}
