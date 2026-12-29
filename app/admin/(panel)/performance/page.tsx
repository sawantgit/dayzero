import type { Metadata } from "next";
import { DayBars, Quiet, Stats, onDay, seconds, size, when } from "@/components/admin-ui";
import { Meter, PageHead } from "@/components/ui";
import { performance, requireAdmin } from "@/lib/admin";
import { formatDate } from "@/lib/domain/dates";

export const metadata: Metadata = { title: "Performance" };
const FREE_DB = 1024 ** 3;
const H2 = "text-lg font-semibold";
const TH = "py-2 pr-4 text-left font-normal text-soft last:pr-0", TD = "py-2.5 pr-4 last:pr-0";

export default async function Page() {
  await requireAdmin();
  const { days, use: u, speed, problems, replyMs } = await performance();
  const of = (n: number) => (u.customers ? `${n} of ${u.customers}` : "0");
  const used = (u.bytes / FREE_DB) * 100;
  return (
    <>
      <PageHead title="Performance">How DayZero is growing, how fast it is and whether anything is breaking.</PageHead>
      <section aria-labelledby="g"><h2 id="g" className={H2}>Growth</h2>
        <div className="mt-5 grid grid-cols-1 gap-x-10 gap-y-9 lg:grid-cols-3">
          <DayBars title="Visits" unit="visit" data={days.map((d) => ({ day: d.day, n: d.visits }))} />
          <DayBars title="Sign-ups" unit="sign-up" data={days.map((d) => ({ day: d.day, n: d.signups }))} />
          <DayBars title="Logins" unit="login" data={days.map((d) => ({ day: d.day, n: d.logins }))} />
        </div>
        <p className="mt-4 text-sm text-soft">Visits and logins have been recorded since {onDay(u.since)}, so earlier days are blank.</p>
        <details className="mt-3 text-sm"><summary className="w-fit font-medium text-accent-text underline underline-offset-4">Show as a table</summary>
          <table className="num mt-3 w-full max-w-xl"><thead><tr className="border-b border-line">{["Day", "Visits", "Sign-ups", "Logins"].map((h) => <th key={h} scope="col" className={TH}>{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-line">{[...days].reverse().map((d) => <tr key={d.day}><td className={TD}>{formatDate(d.day)}</td><td className={TD}>{d.visits}</td><td className={TD}>{d.signups}</td><td className={TD}>{d.logins}</td></tr>)}</tbody></table></details>
      </section>

      <section aria-labelledby="u" className="mt-12"><h2 id="u" className={`${H2} mb-5`}>How customers use it</h2>
        <Stats items={[["Active in 7 days", of(u.active_week)], ["Made a journey", of(u.with_journey)], ["Connected Claude", of(u.with_claude)], ["Journeys", u.journeys], ["Tasks completed", u.tasks_done]]} /></section>

      <div className="mt-12 grid grid-cols-1 gap-x-10 gap-y-12 lg:grid-cols-2">
        <section aria-labelledby="s"><h2 id="s" className={`${H2} mb-3`}>Page speed, last 7 days</h2>
          {speed.length ? <table className="num w-full border-y border-line text-sm"><thead><tr className="border-b border-line">{["Section", "Typical", "Slowest 10%", "Loads"].map((h) => <th key={h} scope="col" className={TH}>{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-line">{speed.map((r) => <tr key={r.page}><td className={TD}>{r.page}</td><td className={TD}>{seconds(r.median)}</td><td className={TD}>over {seconds(r.slow)}</td><td className={TD}>{r.loads}</td></tr>)}</tbody></table>
            : <Quiet>No page loads measured yet. This fills in as people open DayZero.</Quiet>}
          <p className="mt-3 text-sm text-soft">Measured in visitors&apos; browsers, from opening a page to fully loaded. Under 2.5 s feels quick.</p></section>
        <section aria-labelledby="e"><h2 id="e" className={`${H2} mb-3`}>Problems, last 7 days</h2>
          {problems.length ? <table className="num w-full border-y border-line text-sm"><thead><tr className="border-b border-line">{["Where", "Times", "Last"].map((h) => <th key={h} scope="col" className={TH}>{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-line">{problems.map((p) => <tr key={p.place}><td className={`${TD} break-all`}>{p.place}</td><td className={TD}>{p.count}</td><td className={`${TD} whitespace-nowrap`}>{when(p.last)}</td></tr>)}</tbody></table>
            : <Quiet>No errors recorded.</Quiet>}
          <p className="mt-3 text-sm text-soft">Errors on DayZero&apos;s side. Wrong passwords and invalid entries don&apos;t count.</p></section>
        <section aria-labelledby="b" className="lg:col-span-2"><h2 id="b" className={`${H2} mb-3`}>Database</h2>
          <div className="max-w-xl text-sm"><p className="mb-2 flex justify-between gap-4"><span>Storage used</span><span className="num">{size(u.bytes)} of the free 1 GB</span></p>
            <Meter percent={used} tone={used >= 70 ? "late" : "accent"} label="Database storage used" />
            <p className="num mt-4 flex justify-between gap-4 border-t border-line pt-3"><span>Reply time just now</span><span>{seconds(replyMs)}</span></p></div></section>
      </div>
    </>
  );
}
