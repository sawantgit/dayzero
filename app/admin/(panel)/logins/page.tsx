import type { Metadata } from "next";
import Link from "next/link";
import { List, LoginRow, Quiet } from "@/components/admin-ui";
import { PageHead } from "@/components/ui";
import { recentLogins, requireAdmin } from "@/lib/admin";

export const metadata: Metadata = { title: "Logins and sign-ups" };
const FILTERS = [["", "Everything"], ["signup", "Sign-ups"], ["login", "Logins"], ["demo", "Demos"]] as const;
const LIMIT = 200;
export default async function Page({ searchParams }: { searchParams: Promise<{ kind?: string }> }) {
  await requireAdmin();
  const wanted = (await searchParams).kind ?? "";
  const kind = FILTERS.find(([k]) => k === wanted)?.[0] || undefined;
  const list = await recentLogins(LIMIT, { kind });
  return (
    <>
      <PageHead title="Logins and sign-ups">Who signed up, logged in or opened the demo in the last 90 days, newest first. Recording began on 29 December 2026.</PageHead>
      <nav aria-label="Show" className="mb-5 flex flex-wrap gap-1.5">{FILTERS.map(([k, label]) => {
        const on = (kind ?? "") === k;
        return <Link key={k} href={k ? `/admin/logins?kind=${k}` : "/admin/logins"} aria-current={on ? "true" : undefined} className={`inline-flex min-h-9 items-center rounded-md px-3 text-sm ${on ? "bg-accent-wash font-medium text-accent-text" : "text-soft hover:bg-sunk hover:text-ink"}`}>{label}</Link>;
      })}</nav>
      {list.length ? <List>{list.map((l) => <LoginRow key={l.id} l={l} />)}</List> : <Quiet>Nothing here yet.</Quiet>}
      <p className="mt-4 text-sm text-soft">{list.length === LIMIT ? `Showing the newest ${LIMIT}. ` : ""}Times are Indian time.</p>
    </>
  );
}
