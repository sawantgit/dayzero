import Link from "next/link";
import type { ReactNode } from "react";
import type { AccountType, Login } from "@/lib/admin";
import { formatDate } from "@/lib/domain/dates";

const IST = "Asia/Kolkata";
export const when = (d: Date) => new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: IST }).format(d);
export const onDay = (d: Date) => new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: IST }).format(d);
export const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
export const size = (b: number) => (b < 1024 * 1024 ? `${Math.max(b ? 1 : 0, Math.round(b / 1024))} KB` : `${(b / 1048576).toFixed(b < 10 * 1048576 ? 1 : 0)} MB`);
export const seconds = (ms: number) => (ms < 1000 ? `${Math.round(ms)} ms` : `${(ms / 1000).toFixed(1)} s`);

export const List = ({ children }: { children: ReactNode }) => <ul className="divide-y divide-line border-y border-line">{children}</ul>;
export const Quiet = ({ children }: { children: ReactNode }) => <p className="border-y border-line py-4 text-sm text-soft">{children}</p>;
/** "Chrome on Android, Ranchi, India" */
export const from = (x: { device: string | null; place: string | null }) => [x.device, x.place].filter(Boolean).join(", ");
export const TYPE_NAME: Record<AccountType, string> = { customer: "Customer", demo: "Demo", test: "Test" };
/** Says so when an account is not a customer. */
export const TypeTag = ({ type }: { type?: AccountType | null }) => (type && type !== "customer" ? <span className={`ml-2 inline-block rounded px-1.5 py-0.5 text-xs font-normal ${type === "demo" ? "bg-accent-wash text-accent-text" : "bg-sunk text-soft"}`}>{TYPE_NAME[type]}</span> : null);
/** A person on the left, what happened on the right. The whole row opens the account when there is one. */
export function PersonRow({ name, email, note, type, href, main, sub }: { name: string; email?: string | null; note?: string; type?: AccountType | null; href?: string | null; main: ReactNode; sub: ReactNode }) {
  const body = <>
    <span className="min-w-0"><span className="font-medium group-hover:text-accent-text">{name}</span><TypeTag type={type} />{email && <span className="block text-soft wrap-anywhere">{email}</span>}{note && <span className="block text-soft">{note}</span>}</span>
    <span className="num shrink-0 text-right">{main}<span className="block text-soft">{sub}</span></span>
  </>;
  const cls = "group flex items-baseline justify-between gap-4 py-3 text-sm";
  return <li>{href ? <Link href={href} className={cls}>{body}</Link> : <div className={cls}>{body}</div>}</li>;
}
export const KIND = { signup: "Signed up", login: "Logged in", demo: "Opened the demo", reset: "Reset their password" };
export const LoginRow = ({ l }: { l: Login }) => <PersonRow name={l.name ?? (l.kind === "demo" ? "Ended demo" : "Deleted account")} email={l.email} note={from(l)} type={l.type} href={l.account_id && `/admin/accounts/${l.account_id}`} main={KIND[l.kind]} sub={when(l.created_at)} />;
export const stayed = (a: Date, b: Date) => { const m = Math.round((b.getTime() - a.getTime()) / 60_000); return m < 1 ? "under a minute" : m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`; };

export const Stats = ({ items }: { items: [string, ReactNode][] }) => (
  <dl className="grid grid-cols-2 gap-x-6 gap-y-5 sm:grid-cols-3 lg:grid-cols-5">
    {items.map(([k, v]) => <div key={k} className="flex flex-col-reverse justify-end"><dt className="text-sm text-soft">{k}</dt><dd className="num text-2xl font-semibold">{v}</dd></div>)}
  </dl>
);

/** One measure a day, on its own axis. Each column is a full-height hover and focus target; the same numbers are in the table below. */
export function DayBars({ title, unit, data }: { title: string; unit: string; data: { day: string; n: number }[] }) {
  const total = data.reduce((s, d) => s + d.n, 0), max = Math.max(...data.map((d) => d.n));
  const ends = [data[0], data[Math.floor(data.length / 2)], data[data.length - 1]];
  return (
    <figure className="min-w-0">
      <figcaption className="flex items-baseline justify-between gap-3"><span className="font-semibold">{title}</span><span className="num text-sm text-soft">{total} in 30 days</span></figcaption>
      <div className="mt-3 flex items-stretch gap-2">
        <div className="num flex w-7 flex-col justify-between text-right text-xs text-soft" aria-hidden><span>{max || ""}</span><span>0</span></div>
        <div className="relative flex h-28 flex-1 items-stretch gap-0.5 border-y border-line border-b-edge">
          {data.map((d, i) => (
            <div key={d.day} className="group relative flex min-w-0 flex-1 items-end hover:bg-sunk">
              <div className="w-full rounded-t-[3px] bg-accent group-hover:bg-accent-hover" style={{ height: d.n ? `max(3px, ${(d.n / max) * 100}%)` : 0 }} />
              <span className={`num pointer-events-none absolute bottom-full z-10 mb-1 hidden rounded bg-ink px-2 py-1 text-xs whitespace-nowrap text-white group-hover:block ${i < 6 ? "left-0" : i > 23 ? "right-0" : "left-1/2 -translate-x-1/2"}`}>{formatDate(d.day)}: {count(d.n, unit)}</span>
            </div>
          ))}
        </div>
      </div>
      <div className="mt-1.5 ml-9 flex justify-between text-xs text-soft" aria-hidden>{ends.map((d, i) => <span key={d.day}>{i === 2 ? "Today" : formatDate(d.day)}</span>)}</div>
    </figure>
  );
}
