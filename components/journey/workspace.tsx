"use client";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Check, Ellipsis, LoaderCircle, Pencil, Share2, Target } from "lucide-react";
import type { JourneyView } from "@/lib/services/journeys";
import { daysBetween, formatDate } from "@/lib/domain/dates";
import { STAGES, STATUS_LABEL } from "@/lib/domain/labels";
import { ActivityList } from "../activity";
import { api } from "../feedback";
import { MenuItem, Popover } from "../popover";
import { setPref, usePrefs } from "../prefs";
import { usePageInShell } from "../shell-context";
import { Button, ProgressRing, Tag, cx } from "../ui";
import { BudgetTab } from "./budget-tab";
import { DocumentsTab } from "./documents-tab";
import { EditJourney } from "./edit-journey";
import { FocusMode } from "./focus-mode";
import { JourneyProvider, useJourney } from "./journey-context";
import { OverviewTab } from "./overview-tab";
import { PlanTab } from "./plan-tab";
import { ShareDialog } from "./share-dialog";
import { TaskDialog } from "./task-dialog";

const TABS = [["overview", "Overview"], ["plan", "Execution plan"], ["budget", "Budget"], ["documents", "Documents"], ["activity", "Activity"]] as const;
type Tab = (typeof TABS)[number][0];

/** Picks up changes made elsewhere, for example by Claude, while the page is open. */
function useLiveUpdates(id: string, revision: number) {
  const router = useRouter();
  const seen = useRef(revision);
  seen.current = revision;
  useEffect(() => {
    const check = async () => {
      if (document.visibilityState !== "visible") return;
      const r = await api<{ revision: number }>("GET", `journeys/${id}/revision`).catch(() => null);
      if (r && r.revision !== seen.current) router.refresh();
    };
    const t = setInterval(check, 4000);
    document.addEventListener("visibilitychange", check);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", check); };
  }, [id, router]);
}

export function JourneyWorkspace({ view }: { view: JourneyView }) {
  const params = useSearchParams(), asked = params.get("task"), adding = params.get("new") === "task";
  const [task, setTask] = useState<{ id?: string; phase?: string } | null>(asked ? { id: asked } : adding && view.phases.length ? { phase: view.progress.active_phase?.id ?? view.phases[0].id } : null);
  // The same open page can be asked for another task, from search or a notification.
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    if (asked) setTask({ id: asked }); else if (adding) setTask({ phase: view.progress.active_phase?.id ?? view.phases[0]?.id });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [asked, adding]);
  const openTask = useCallback((t: { id?: string; phase?: string }) => setTask(t), []);
  return <JourneyProvider view={view} openTask={openTask}><Workspace task={task} closeTask={() => setTask(null)} /></JourneyProvider>;
}

function SaveState() {
  const { save } = useJourney();
  return <span role="status" className={cx("inline-flex items-center gap-1.5 text-xs text-soft transition-opacity duration-200", save === "idle" ? "opacity-0" : "opacity-100")}>{save === "saving" ? <><LoaderCircle size={13} aria-hidden className="animate-spin" />Saving…</> : <><Check size={13} strokeWidth={3} aria-hidden className="text-done-fill" />{save === "saved" && "All changes saved"}</>}</span>;
}

function Workspace({ task: asked, closeTask }: { task: { id?: string; phase?: string } | null; closeTask: () => void }) {
  const { view, openTask } = useJourney();
  const { journey: j, progress: p } = view;
  useLiveUpdates(j.id, j.revision);
  const params = useSearchParams(), prefs = usePrefs();
  const raw = params.get("tab"), tab: Tab = raw === "dependencies" ? "plan" : TABS.find(([t]) => t === raw)?.[0] ?? "overview";
  const map = raw === "dependencies" || params.get("view") === "map";
  const [editing, setEditing] = useState(false), [sharing, setSharing] = useState(false);
  const url = (t: Tab, extra = "") => (t === "overview" ? `/journeys/${j.id}` : `/journeys/${j.id}?tab=${t}${extra}`);
  const go = (t: Tab, extra?: string) => window.history.pushState(null, "", url(t, extra));
  const left = j.target_date ? daysBetween(view.today, j.target_date) : null;
  const task = asked?.id ? view.tasks.find((t) => t.id === asked.id) : undefined;
  const commands = useMemo(() => [
    ...(view.phases.length ? [{ id: "task", label: "Add task to this journey", run: () => openTask({ phase: view.progress.active_phase?.id ?? view.phases[0].id }) }] : []),
    { id: "focus", label: "Enter focus mode", run: () => setPref("focus", true) },
  ], [view, openTask]);
  usePageInShell(j.title, commands);

  // The underline slides to the chosen tab.
  const strip = useRef<HTMLDivElement>(null), [line, setLine] = useState({ left: 0, width: 0 });
  useLayoutEffect(() => {
    const el = strip.current?.querySelector<HTMLElement>("[aria-current]");
    if (!el) return;
    const measure = () => setLine({ left: el.offsetLeft, width: el.offsetWidth });
    measure(); el.scrollIntoView({ block: "nearest", inline: "center" });
    const o = new ResizeObserver(measure); o.observe(el);
    return () => o.disconnect();
  }, [tab]);

  return (
    <>
      <header>
        <div className="flex items-start gap-5 sm:gap-7">
          <div className="min-w-0 flex-1">
            <h1 className="text-[1.75rem] leading-[1.08] font-bold tracking-[-0.038em] sm:text-4xl">{j.title}</h1>
            <p className="mt-2.5 flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-sm text-soft"><span>{[j.business_type, j.location].filter(Boolean).join(", ") || "No category yet"}</span><Tag tone={j.status === "completed" ? "done" : j.status === "active" ? "accent" : "plain"}>{j.status === "active" ? STAGES.find(([s]) => s === j.stage)?.[1] : STATUS_LABEL[j.status]}</Tag></p>
            {j.description && <p className="mt-3 line-clamp-3 max-w-[64ch] text-sm text-soft">{j.description}</p>}
          </div>
          <ProgressRing percent={p.completion_percent} size={76} stroke={7} label="Overall completion"><span className="num text-base font-bold tracking-tight">{p.completion_percent}%</span></ProgressRing>
        </div>
        <div className="mt-5 flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
          <p className="num text-sm">{left === null ? <button type="button" onClick={() => setEditing(true)} className="font-medium text-accent-text hover:underline">Set a launch date</button> : <><span className="font-semibold">{left > 0 ? `${left} ${left === 1 ? "day" : "days"} to launch` : left === 0 ? "Launch day" : `${-left} ${left === -1 ? "day" : "days"} past the launch date`}</span><span className="text-soft">, {formatDate(j.target_date!, true)}</span></>}<span className="ml-4 text-soft">{p.counts.completed} of {p.counts.total} tasks</span></p>
          <div className="flex items-center gap-2"><span className="order-last sm:order-none"><SaveState /></span>
            <Button onClick={() => setPref("focus", true)}><Target size={16} aria-hidden />Focus</Button><Button kind="primary" onClick={() => setSharing(true)}><Share2 size={15} aria-hidden />Share</Button>
            <Popover align="end" aria-label="More actions" className="inline-flex size-10 items-center justify-center rounded-md border border-edge bg-panel transition-colors hover:border-soft hover:bg-sunk" button={<Ellipsis size={18} aria-hidden />}>
              {(close) => <><MenuItem icon={<Pencil size={15} />} onClick={() => { close(); setEditing(true); }}>Edit journey</MenuItem><MenuItem icon={<Target size={15} />} onClick={() => { close(); go("plan", "&view=map"); }}>See dependencies</MenuItem></>}
            </Popover></div>
        </div>
      </header>

      <div ref={strip} className="relative mt-7 mb-7 flex gap-6 overflow-x-auto border-b border-line [scrollbar-width:none]">
        {TABS.map(([t, label]) => (
          <button key={t} type="button" onClick={() => go(t)} aria-current={t === tab ? "page" : undefined} className={cx("min-h-11 shrink-0 text-sm transition-colors", t === tab ? "font-medium" : "text-soft hover:text-ink")}>
            {label}{t === "plan" && p.counts.overdue > 0 && <Tag tone="late" className="num ml-1.5">{p.counts.overdue} overdue</Tag>}
          </button>
        ))}
        <span aria-hidden className="absolute bottom-0 h-0.5 rounded-full bg-accent transition-[left,width] duration-200 ease-out" style={line} />
      </div>

      <div key={tab} className="animate-page">
        {tab === "overview" && <OverviewTab go={go} edit={() => setEditing(true)} />}
        {tab === "plan" && <PlanTab map={map} setMap={(on) => go("plan", on ? "&view=map" : "")} />}
        {tab === "budget" && <BudgetTab />}
        {tab === "documents" && <DocumentsTab />}
        {tab === "activity" && <div className="max-w-2xl"><ActivityList items={view.activity} /></div>}
      </div>

      {prefs.focus && <FocusMode onExit={() => setPref("focus", false)} />}
      {editing && <EditJourney view={view} onClose={() => setEditing(false)} />}
      {sharing && <ShareDialog view={view} onClose={() => setSharing(false)} />}
      {asked && (task || !asked.id) && <TaskDialog key={asked.id ?? "new"} task={task} phase={asked.phase} onClose={closeTask} />}
    </>
  );
}
