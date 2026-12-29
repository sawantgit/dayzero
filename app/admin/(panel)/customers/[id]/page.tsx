import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CustomerControls } from "@/components/customer-controls";
import { KIND, List, Quiet, onDay, size, when } from "@/components/admin-ui";
import { adminConfig, customer, recentLogins, requireAdmin } from "@/lib/admin";
import { id as uuid } from "@/lib/schemas";

export const metadata: Metadata = { title: "Customer" };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  const c = uuid.safeParse(id).success ? await customer(id) : undefined;
  if (!c) notFound();
  const logins = await recentLogins(20, { userId: c.id });
  const own = c.email.toLowerCase() === adminConfig()?.email;
  const facts: [string, string][] = [
    ["Joined", onDay(c.created_at)], ["Last seen", c.last_seen ? when(c.last_seen) : "Not recorded"], ["Time zone", c.timezone], ["Claude", c.claude ? "Connected" : "Not connected"],
    ["Journeys", String(c.journeys)], ["Tasks", c.tasks ? `${c.tasks_done} of ${c.tasks} completed` : "None"], ["Documents", c.documents ? `${c.documents}, using ${size(c.document_bytes)}` : "None"], ["Open share links", String(c.share_links)],
  ];
  return (
    <>
      <Link href="/admin/customers" className="text-sm text-soft underline underline-offset-4 hover:text-ink">All customers</Link>
      <header className="mt-4 mb-7"><h1 className="text-2xl font-semibold break-words">{c.name}</h1><p className="mt-1 text-sm break-all text-soft">{c.email}</p></header>
      {c.suspended_at && <p className="mb-7 rounded-md bg-warn-wash px-4 py-2.5 text-sm text-warn">Paused on {onDay(c.suspended_at)}. This person can&apos;t log in, their share links are closed and Claude can&apos;t reach their plans.</p>}
      <div className="grid grid-cols-1 gap-10 lg:grid-cols-2">
        <section aria-labelledby="d"><h2 id="d" className="mb-3 text-base font-semibold">Details</h2>
          <dl className="divide-y divide-line border-y border-line text-sm">{facts.map(([k, v]) => <div key={k} className="flex justify-between gap-4 py-3"><dt className="text-soft">{k}</dt><dd className="num text-right">{v}</dd></div>)}</dl>
          <p className="mt-3 text-sm text-soft">What is inside their plans and documents stays private.</p></section>
        <section aria-labelledby="h"><h2 id="h" className="mb-3 text-base font-semibold">Login history</h2>
          {logins.length ? <List>{logins.map((l) => <li key={l.id} className="num flex justify-between gap-4 py-3 text-sm"><span>{KIND[l.kind]}</span><span className="text-soft">{when(l.created_at)}</span></li>)}</List> : <Quiet>No logins recorded in the last 90 days.</Quiet>}</section>
      </div>
      <section aria-labelledby="m" className="mt-11"><h2 id="m" className="mb-3 text-base font-semibold">Manage account</h2>
        {own ? <Quiet>This is your own account, so it can&apos;t be paused or deleted here.</Quiet> : <CustomerControls id={c.id} name={c.name} email={c.email} paused={!!c.suspended_at} />}</section>
    </>
  );
}
