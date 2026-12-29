"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import { FileText, Gauge, LayoutTemplate, LogOut, Menu, Route, Settings, Users, X } from "lucide-react";
import { api } from "./feedback";
import { IconButton, Wordmark } from "./ui";

const NAV = [
  ["/overview", "Overview", Gauge], ["/journeys", "My journeys", Route], ["/templates", "Templates", LayoutTemplate],
  ["/shared", "Shared with me", Users], ["/documents", "Documents", FileText], ["/settings", "Settings", Settings],
] as const;

export function Shell({ name, workspace, sandbox, children }: { name: string; workspace: string; sandbox: boolean; children: ReactNode }) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const nav = (
    <>
      <nav aria-label="Main" className="space-y-0.5">
        {NAV.map(([href, label, Icon]) => {
          const on = path === href || path.startsWith(`${href}/`);
          return (
            <Link key={href} href={href} onClick={() => setOpen(false)} aria-current={on ? "page" : undefined}
              className={`flex min-h-10 items-center gap-2.5 rounded-md px-2.5 text-sm transition-colors ${on ? "bg-violet-wash font-medium text-violet-deep" : "text-soft hover:bg-sunk hover:text-ink"}`}>
              <Icon size={17} strokeWidth={1.8} aria-hidden />{label}
            </Link>
          );
        })}
      </nav>
      <div className="mt-auto flex items-center justify-between gap-2 border-t border-line pt-3">
        <div className="min-w-0 pl-2.5 text-sm"><div className="truncate font-medium">{name}</div><div className="truncate text-xs text-soft">{workspace}</div></div>
        <IconButton label="Log out" onClick={async () => { await api("POST", "auth/logout"); location.assign("/"); }}><LogOut size={17} /></IconButton>
      </div>
    </>
  );
  return (
    <div className="lg:grid lg:grid-cols-[224px_minmax(0,1fr)]">
      <aside className="sticky top-0 hidden h-dvh flex-col border-r border-line p-3 lg:flex"><Link href="/overview" className="mb-6 px-2.5 pt-3"><Wordmark /></Link>{nav}</aside>
      <div className="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-line bg-paper px-4 lg:hidden">
        <Link href="/overview"><Wordmark /></Link>
        <IconButton label={open ? "Close menu" : "Open menu"} aria-expanded={open} onClick={() => setOpen(!open)}>{open ? <X size={20} /> : <Menu size={20} />}</IconButton>
      </div>
      {open && <div className="fixed inset-x-0 top-14 bottom-0 z-20 flex flex-col bg-paper p-4 lg:hidden">{nav}</div>}
      <main className="mx-auto w-full max-w-6xl px-4 py-7 sm:px-8 lg:py-10">
        {sandbox && <p className="mb-6 rounded-md bg-violet-wash px-4 py-2.5 text-sm">This is a private demo. It deletes itself after 24 hours. <Link href="/connect" className="font-medium text-violet-deep underline underline-offset-2">Connect Claude to it</Link></p>}
        {children}
      </main>
    </div>
  );
}
