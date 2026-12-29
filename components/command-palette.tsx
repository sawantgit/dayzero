"use client";
import { useRouter } from "next/navigation";
import { useMemo, useState, type ReactNode } from "react";
import { ArrowRight, FileText, Gauge, LayoutTemplate, ListPlus, LogOut, Moon, Plug, Plus, Route, Search, Settings, Sun, Target, Users } from "lucide-react";
import type { WorkspaceIndex } from "@/lib/services/journeys";
import { STATUS_LABEL } from "@/lib/domain/labels";
import { Dialog, useFeedback } from "./feedback";
import { darkNow, toggleTheme, usePrefs } from "./prefs";
import type { PageCommand } from "./shell-context";
import { cx } from "./ui";

type Item = { id: string; group: string; label: string; note?: string; words?: string; icon: ReactNode; run: () => void };
const ICONS: Record<string, ReactNode> = { task: <ListPlus size={17} />, focus: <Target size={17} /> };

export function CommandPalette({ index, page, onClose, logout }: { index: WorkspaceIndex | null; page: PageCommand[]; onClose: () => void; logout: () => void }) {
  const router = useRouter(), prefs = usePrefs(), { toast } = useFeedback();
  const [q, setQ] = useState(""), [at, setAt] = useState(0), [picking, setPicking] = useState(false);
  const dark = typeof window !== "undefined" && darkNow(prefs);
  const items = useMemo<Item[]>(() => {
    const go = (href: string) => () => { onClose(); router.push(href); };
    const journeys = (index?.journeys ?? []).map((j): Item => ({ id: j.id, group: picking ? "Add a task to" : "Journeys", label: j.title, note: j.status === "active" ? j.business_type : STATUS_LABEL[j.status], icon: <Route size={17} />, run: go(picking ? `/journeys/${j.id}?tab=plan&new=task` : `/journeys/${j.id}`) }));
    if (picking) return journeys;
    const here = page.map((c): Item => ({ id: c.id, group: "On this page", label: c.label, icon: ICONS[c.id] ?? <ArrowRight size={17} />, run: () => { onClose(); c.run(); } }));
    return [
      ...here,
      { id: "new", group: "Actions", label: "Create journey", words: "start new plan", icon: <Plus size={17} />, run: go("/journeys/new") },
      ...(page.some((c) => c.id === "task") ? [] : [{ id: "add", group: "Actions", label: "Add task", words: "new to do", icon: <ListPlus size={17} />, run: () => {
        if (index && !index.journeys.length) return toast("Create a journey first, then add tasks to it.", "warning");
        setPicking(true); setQ(""); setAt(0);
      } }]),
      { id: "theme", group: "Actions", label: dark ? "Switch to light theme" : "Switch to dark theme", words: "toggle theme dark light mode", icon: dark ? <Sun size={17} /> : <Moon size={17} />, run: () => { toggleTheme(); onClose(); } },
      ...journeys,
      ...([["/overview", "Overview", Gauge], ["/journeys", "My journeys", Route], ["/templates", "Templates", LayoutTemplate], ["/shared", "Shared with me", Users], ["/documents", "Documents", FileText], ["/settings", "Settings", Settings], ["/connect", "Connect Claude", Plug]] as const)
        .map(([href, label, Icon]): Item => ({ id: href, group: "Go to", label, words: "open", icon: <Icon size={17} />, run: go(href) })),
      { id: "out", group: "Go to", label: "Log out", icon: <LogOut size={17} />, run: logout },
    ];
  }, [index, page, picking, dark, onClose, router, logout, toast]);
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const shown = items.filter((i) => words.every((w) => `${i.label} ${i.note ?? ""} ${i.words ?? ""} ${i.group}`.toLowerCase().includes(w))).slice(0, 40);
  const active = Math.min(at, shown.length - 1);
  const move = (n: number) => { const next = (active + n + shown.length) % Math.max(1, shown.length); setAt(next); document.getElementById(`cmd-${next}`)?.scrollIntoView({ block: "nearest" }); };

  return (
    <Dialog title="Search and commands" onClose={onClose} bare>
      <div className="sticky top-0 z-10 flex items-center gap-3 border-b border-line bg-panel px-4">
        <Search size={18} className="shrink-0 text-soft" aria-hidden />
        <input autoFocus role="combobox" aria-expanded aria-controls="cmd-list" aria-activedescendant={shown.length ? `cmd-${active}` : undefined} aria-label="Search journeys and commands" placeholder={picking ? "Which journey?" : "Search journeys or type a command"}
          value={q} onChange={(e) => { setQ(e.target.value); setAt(0); }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") { e.preventDefault(); move(1); } else if (e.key === "ArrowUp") { e.preventDefault(); move(-1); }
            else if (e.key === "Enter") { e.preventDefault(); shown[active]?.run(); } else if (e.key === "Backspace" && !q && picking) setPicking(false);
          }}
          className="min-h-14 w-full bg-transparent text-base outline-none placeholder:text-soft" />
        <kbd className="hidden shrink-0 rounded border border-line px-1.5 py-0.5 font-sans text-xs text-soft sm:block">Esc</kbd>
      </div>
      <ul id="cmd-list" role="listbox" aria-label="Results" className="p-2">
        {shown.map((i, n) => (
          <li key={i.id} role="presentation">
            {(n === 0 || shown[n - 1].group !== i.group) && <p className="px-2.5 pt-3 pb-1.5 text-xs font-medium text-soft first:pt-1.5" aria-hidden>{i.group}</p>}
            <div id={`cmd-${n}`} role="option" aria-selected={n === active} onMouseMove={() => setAt(n)} onClick={i.run} className={cx("flex min-h-10 cursor-pointer items-center gap-3 rounded-md px-2.5 text-sm", n === active && "bg-accent-wash")}>
              <span className={n === active ? "text-accent-text" : "text-soft"}>{i.icon}</span><span className="min-w-0 flex-1 truncate">{i.label}</span>{i.note && <span className="shrink-0 text-xs text-soft">{i.note}</span>}
            </div>
          </li>))}
        {!shown.length && <li className="px-3 py-8 text-center text-sm text-soft">Nothing matches “{q}”.</li>}
      </ul>
    </Dialog>
  );
}
