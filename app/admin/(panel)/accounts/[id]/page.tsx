import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { AccountControls } from "@/components/account-controls";
import { KIND, List, Quiet, TypeTag, from, onDay, seconds, size, stayed, when } from "@/components/admin-ui";
import { accountById, accountHistory, adminConfig, requireAdmin } from "@/lib/admin";
import { via } from "@/lib/domain/labels";
import { id as uuid } from "@/lib/schemas";

export const metadata: Metadata = { title: "Account" };
const DID: Record<string, string> = {
  journey_created: "Created a journey", plan_created: "Used a starting plan", journey_updated: "Changed a journey's details", phase_added: "Added a phase", phase_updated: "Changed a phase", phase_deleted: "Deleted a phase",
  task_added: "Added tasks", task_updated: "Changed a task", task_completed: "Completed a task", task_deleted: "Deleted a task", budget_added: "Added an expense", budget_updated: "Changed an expense", budget_deleted: "Deleted an expense",
  document_added: "Added a document", document_updated: "Changed a document", document_deleted: "Deleted a document", shared: "Created a share link", share_revoked: "Turned off a share link",
};
const Row = ({ main, sub, at }: { main: ReactNode; sub?: ReactNode; at: ReactNode }) => <li className="num flex items-baseline justify-between gap-4 py-3 text-sm"><span className="min-w-0">{main}{sub && <span className="block text-soft">{sub}</span>}</span><span className="shrink-0 text-right text-soft">{at}</span></li>;
const Block = ({ id, title, children }: { id: string; title: string; children: ReactNode }) => <section aria-labelledby={id} className="min-w-0"><h2 id={id} className="mb-3 text-base font-semibold">{title}</h2>{children}</section>;

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  const a = uuid.safeParse(id).success ? await accountById(id) : undefined;
  if (!a) notFound();
  const { logins, visits, actions, apps } = await accountHistory(a.id);
  const own = a.email?.toLowerCase() === adminConfig()?.email, over = a.expires_at && a.expires_at < new Date();
  const facts: [string, string][] = [
    [a.type === "demo" ? "Opened" : "Joined", when(a.created_at)], ...(a.expires_at ? [[over ? "Ended" : "Ends", when(a.expires_at)] as [string, string]] : []),
    ["Last seen", a.last_seen ? when(a.last_seen) : "Not recorded"], ["Last login from", from(a) || "Not recorded"], ["Logged in now", a.browsers ? `In ${a.browsers} ${a.browsers === 1 ? "browser" : "browsers"}` : "No"], ["Time zone", a.timezone],
    ["Journeys", String(a.journeys)], ["Tasks", a.tasks ? `${a.tasks_done} of ${a.tasks} completed` : "None"], ["Documents", a.documents ? `${a.documents}, using ${size(a.document_bytes)}` : "None"], ["Open share links", String(a.share_links)], ["Changes made", String(a.changes)],
  ];
  return (
    <>
      <Link href={`/admin/accounts?type=${a.type}`} className="text-sm text-soft underline underline-offset-4 hover:text-ink">All {a.type === "demo" ? "demos" : a.type === "test" ? "test accounts" : "customers"}</Link>
      <header className="mt-4 mb-7"><h1 className="text-2xl font-semibold break-words">{a.name}<TypeTag type={a.type} /></h1>{a.email && <p className="mt-1 text-sm break-all text-soft">{a.email}</p>}</header>
      {a.suspended_at && <p className="mb-7 rounded-md bg-warn-wash px-4 py-2.5 text-sm text-warn">Paused on {onDay(a.suspended_at)}. This person can&apos;t log in, their share links are closed and Claude can&apos;t reach their plans.</p>}
      <div className="grid grid-cols-1 items-start gap-10 lg:grid-cols-2">
        <Block id="d" title="Details"><dl className="divide-y divide-line border-y border-line text-sm">{facts.map(([k, v]) => <div key={k} className="flex justify-between gap-4 py-3"><dt className="shrink-0 text-soft">{k}</dt><dd className="num text-right">{v}</dd></div>)}</dl></Block>
        <div className="space-y-10">
          <Block id="h" title="Login history">{logins.length ? <List>{logins.map((l) => <Row key={l.id} main={KIND[l.kind]} sub={from(l) || undefined} at={when(l.created_at)} />)}</List> : <Quiet>No logins recorded in the last 90 days.</Quiet>}</Block>
          <Block id="c" title="Connected apps">{apps.length ? <List>{apps.map((x, i) => <Row key={i} main={x.name} at={`Since ${when(x.since)}`} />)}</List> : <Quiet>Nothing is connected.</Quiet>}</Block>
        </div>
        <Block id="a" title="What they did">{actions.length ? <List>{actions.map((x) => <Row key={x.id} main={<>{DID[x.kind] ?? "Made a change"}{via(x.source) && ` ${via(x.source)}`}</>} at={when(x.created_at)} />)}</List> : <Quiet>{a.type === "demo" ? "They looked around without changing anything." : "Nothing yet."}</Quiet>}
          <p className="mt-3 text-sm text-soft">The names and contents of plans and documents stay private.</p></Block>
        <Block id="v" title="Visits">{visits.length ? <List>{visits.map((v) => <Row key={v.id} main={`Last on ${v.page}`} sub={v.load_ms ? `Loaded in ${seconds(v.load_ms)}` : undefined} at={<>{when(v.started_at)}<span className="block">Stayed {stayed(v.started_at, v.last_seen_at)}</span></>} />)}</List> : <Quiet>No visits recorded in the last 30 days.</Quiet>}</Block>
      </div>
      <section aria-labelledby="m" className="mt-11"><h2 id="m" className="mb-3 text-base font-semibold">Manage account</h2>
        {own ? <Quiet>This is your own account, so it can&apos;t be paused or deleted here.</Quiet> : <AccountControls id={a.id} name={a.name} email={a.email} paused={!!a.suspended_at} />}</section>
    </>
  );
}
