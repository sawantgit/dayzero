"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { Activity, ChartColumn, ChevronRight, Contact, FileText, Gauge, LayoutTemplate, LogIn, LogOut, Menu, PanelLeftClose, PanelLeftOpen, Plug, Plus, Route, Search, Settings, Users, X } from "lucide-react";
import { CommandPalette } from "./command-palette";
import { api } from "./feedback";
import { Notifications } from "./notifications";
import { MenuItem, MenuLink, MenuRule, Popover } from "./popover";
import { setPref, usePrefs } from "./prefs";
import { ThemeButton } from "./theme-button";
import { ShellContext, useWorkspaceIndex, type PageCommand } from "./shell-context";
import { IconButton, Wordmark, cx } from "./ui";

const NAV = [
  ["/overview", "Overview", Gauge], ["/journeys", "My journeys", Route], ["/templates", "Templates", LayoutTemplate],
  ["/shared", "Shared with me", Users], ["/documents", "Documents", FileText], ["/settings", "Settings", Settings],
] as const;
const ADMIN = [["/admin", "Live now", Activity], ["/admin/customers", "Customers", Contact], ["/admin/logins", "Logins and sign-ups", LogIn], ["/admin/performance", "Performance", ChartColumn]] as const;
const TITLES: Record<string, string> = { ...Object.fromEntries([...NAV, ...ADMIN].map(([h, l]) => [h, l])), "/journeys/new": "New journey" };
const isOn = (path: string, href: string) => path === href || (href !== "/admin" && path.startsWith(`${href}/`));
const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("");
const Avatar = ({ name }: { name: string }) => <span aria-hidden className="inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-accent-wash text-xs font-semibold text-accent-text">{initials(name)}</span>;
const logout = async () => { await api("POST", "auth/logout"); location.assign("/"); };

export function Shell({ name, workspace, sandbox, admin, children }: { name: string; workspace: string; sandbox: boolean; admin: boolean; children: ReactNode }) {
  const path = usePathname();
  const { index, failed, load } = useWorkspaceIndex();
  const [drawer, setDrawer] = useState(false), [palette, setPalette] = useState(false);
  const [page, setPage] = useState<{ crumb?: string; commands?: PageCommand[] } | null>(null);
  const prefs = usePrefs();
  const shell = useMemo(() => ({ setPage }), []);
  const openPalette = useCallback(() => { setPalette(true); void load(); }, [load]);
  const closePalette = useCallback(() => setPalette(false), []);
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setPalette((o) => !o); void load(); } };
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, [load]);
  useEffect(() => {
    if (!drawer) return;
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") setDrawer(false); };
    addEventListener("keydown", key); document.body.style.overflow = "hidden";
    return () => { removeEventListener("keydown", key); document.body.style.overflow = ""; };
  }, [drawer]);

  /** `rail` is the desktop sidebar, where labels hide when it is collapsed. */
  const links = (rail: boolean) => {
    const link = ([href, label, Icon]: (typeof NAV | typeof ADMIN)[number]) => {
      const on = isOn(path, href);
      return (
        <Link key={href} href={href} onClick={() => setDrawer(false)} aria-current={on ? "page" : undefined} {...(rail ? { "data-tip": label, "data-side": "right" } : {})}
          className={cx("group/nav relative flex min-h-10 items-center gap-3 rounded-md px-3 text-sm transition-colors", rail && "tip-mini mini:justify-center mini:px-0", on ? "bg-accent-wash font-medium text-accent-text" : "text-soft hover:bg-sunk hover:text-ink")}>
          {on && <span aria-hidden className="absolute top-2.5 bottom-2.5 -left-3 w-[3px] rounded-r-full bg-accent" />}
          <Icon size={18} strokeWidth={1.8} aria-hidden className="shrink-0 transition-transform duration-200 group-hover/nav:scale-110" /><span className={rail ? "truncate mini:sr-only" : "truncate"}>{label}</span>
        </Link>
      );
    };
    return (
      <>
        <nav aria-label="Main" className="space-y-0.5">{NAV.map(link)}</nav>
        {admin && <nav aria-label="Admin" className="mt-5 space-y-0.5 border-t border-line pt-4"><h2 className={cx("px-3 pb-1.5 text-xs font-medium tracking-normal text-soft", rail && "mini:sr-only")}>Admin</h2>{ADMIN.map(link)}</nav>}
      </>
    );
  };
  const profile = (rail: boolean) => (
    <div className={cx("mt-auto flex items-center gap-2.5 border-t border-line pt-3", rail && "mini:flex-col")}>
      <Avatar name={name} /><div className={cx("min-w-0 flex-1 text-sm leading-tight", rail && "mini:hidden")}><div className="truncate font-medium">{name}</div><div className="mt-0.5 truncate text-xs text-soft">{workspace}</div></div>
      <IconButton label="Log out" side={rail ? "right" : undefined} data-end={rail ? undefined : ""} onClick={logout}><LogOut size={17} /></IconButton>
    </div>
  );
  const root = [...NAV, ...ADMIN].filter(([h]) => isOn(path, h) || (path.startsWith("/admin") && h === "/admin")).at(-1);
  const leaf = page?.crumb ?? (root && path !== root[0] ? TITLES[path] : undefined);
  const tab = ([href, label, Icon]: (typeof NAV)[number]) => <Link key={href} href={href} aria-current={isOn(path, href) ? "page" : undefined} className={cx("flex flex-1 flex-col items-center gap-0.5 pt-2 pb-1.5 text-[11px]", isOn(path, href) ? "font-medium text-accent-text" : "text-soft")}><Icon size={20} strokeWidth={1.8} aria-hidden />{label.replace("My j", "J")}</Link>;

  return (
    <ShellContext.Provider value={shell}>
      <a href="#main" className="sr-only z-50 rounded-md bg-ink px-4 py-2 text-sm text-paper focus:not-sr-only focus:fixed focus:top-3 focus:left-3">Skip to content</a>
      <div className="lg:grid lg:grid-cols-[232px_minmax(0,1fr)] lg:transition-[grid-template-columns] lg:duration-200 lg:ease-out lg:mini:grid-cols-[68px_minmax(0,1fr)]">
        <aside className="sticky top-0 z-30 hidden h-dvh flex-col border-r border-line bg-panel p-3 lg:flex">
          <div className="mb-5 flex h-10 items-center justify-between pl-3 mini:justify-center mini:pl-0"><Link href="/overview" className="rounded-md"><Wordmark mini /></Link>
            <span className="mini:hidden"><IconButton label="Collapse sidebar" side="right" onClick={() => setPref("sidebar", "collapsed")}><PanelLeftClose size={17} /></IconButton></span></div>
          {links(true)}
          <div className="hidden justify-center pt-3 mini:flex"><IconButton label="Expand sidebar" side="right" onClick={() => setPref("sidebar", "open")}><PanelLeftOpen size={17} /></IconButton></div>
          {profile(true)}
        </aside>

        <div className="min-w-0">
          <header className="sticky top-0 z-20 flex h-14 items-center gap-1.5 border-b border-line bg-paper/90 px-4 backdrop-blur-sm sm:px-6">
            <Link href="/overview" className="mr-auto rounded-md lg:hidden"><Wordmark /></Link>
            <nav aria-label="Breadcrumb" className="mr-auto hidden min-w-0 lg:block"><ol className="flex min-w-0 items-center gap-1.5 text-sm">
              <li className="shrink-0 text-soft">{root ? (leaf ? <Link href={root[0]} className="hover:text-ink">{root[1]}</Link> : <span className="font-medium text-ink" aria-current="page">{root[1]}</span>) : workspace}</li>
              {leaf && <><ChevronRight size={14} className="shrink-0 text-soft" aria-hidden /><li className="truncate font-medium" aria-current="page">{leaf}</li></>}
            </ol></nav>
            <button type="button" onClick={openPalette} aria-label="Search and commands" className="flex size-9 items-center justify-center gap-2.5 rounded-md text-sm text-soft transition-colors hover:bg-sunk hover:text-ink sm:w-56 sm:justify-start sm:border sm:border-line sm:bg-panel sm:px-3 sm:hover:border-edge sm:hover:bg-panel">
              <Search size={17} aria-hidden /><span className="hidden flex-1 text-left sm:block">Search</span><kbd className="hidden rounded border border-line px-1.5 font-sans text-xs sm:block">Ctrl K</kbd></button>
            <Notifications index={index} failed={failed} reload={load} />
            <ThemeButton />
            <Popover align="end" aria-label="Your account" className="hidden rounded-full lg:block" button={<Avatar name={name} />} panelClass="w-60">
              {(close) => <>
                <div className="px-2.5 pt-1.5 pb-2 leading-tight"><div className="truncate font-medium">{name}</div><div className="mt-0.5 truncate text-xs text-soft">{workspace}</div></div><MenuRule />
                <MenuLink href="/settings" icon={<Settings size={16} />} onClick={close} data-autofocus>Settings</MenuLink><MenuLink href="/connect" icon={<Plug size={16} />} onClick={close}>Connect Claude</MenuLink>
                <MenuItem icon={prefs.density === "compact" ? <PanelLeftOpen size={16} /> : <PanelLeftClose size={16} />} onClick={() => setPref("density", prefs.density === "compact" ? "comfortable" : "compact")}>{prefs.density === "compact" ? "Comfortable spacing" : "Compact spacing"}</MenuItem><MenuRule />
                <MenuItem icon={<LogOut size={16} />} onClick={logout}>Log out of DayZero</MenuItem>
              </>}
            </Popover>
          </header>
          <main id="main" tabIndex={-1} className="mx-auto w-full max-w-6xl px-4 pt-7 pb-28 outline-none sm:px-8 lg:pt-10 lg:pb-16">
            {sandbox && <p className="mb-7 rounded-md bg-accent-wash px-4 py-2.5 text-sm">This is a private demo. It deletes itself after 24 hours. <Link href="/connect" className="font-medium text-accent-text underline underline-offset-2">Connect Claude to it</Link></p>}
            <div key={path} className="animate-page">{children}</div>
          </main>
        </div>
      </div>

      <nav aria-label="Quick" className="fixed inset-x-0 bottom-0 z-20 flex items-stretch border-t border-line bg-panel pb-[env(safe-area-inset-bottom)] lg:hidden">
        {tab(NAV[0])}{tab(NAV[1])}
        <Link href="/journeys/new" aria-label="Create a journey" className="flex flex-1 items-center justify-center"><span className="flex size-11 items-center justify-center rounded-full bg-accent text-white transition-transform active:scale-95"><Plus size={22} aria-hidden /></span></Link>
        {tab(NAV[4])}
        <button type="button" aria-expanded={drawer} onClick={() => setDrawer(true)} className="flex flex-1 flex-col items-center gap-0.5 pt-2 pb-1.5 text-[11px] text-soft"><Menu size={20} strokeWidth={1.8} aria-hidden />Menu</button>
      </nav>
      <div inert={!drawer} className="fixed inset-0 z-40 lg:hidden" style={{ visibility: drawer ? "visible" : "hidden", transition: drawer ? undefined : "visibility 0s 200ms" }}>
        <div onClick={() => setDrawer(false)} className={cx("absolute inset-0 bg-black/45 transition-opacity duration-200", drawer ? "opacity-100" : "opacity-0")} />
        <div role="dialog" aria-modal="true" aria-label="Menu" className={cx("absolute inset-y-0 right-0 flex w-[min(19rem,86vw)] flex-col overflow-y-auto bg-panel p-4 shadow-float transition-transform duration-200 ease-out", drawer ? "translate-x-0" : "translate-x-full")}>
          <div className="mb-4 flex items-center justify-between pl-3"><Wordmark /><IconButton label="Close menu" side="bottom" data-end="" onClick={() => setDrawer(false)}><X size={19} /></IconButton></div>
          {links(false)}{profile(false)}
        </div>
      </div>
      {palette && <CommandPalette index={index} page={page?.commands ?? []} onClose={closePalette} logout={logout} />}
    </ShellContext.Provider>
  );
}
