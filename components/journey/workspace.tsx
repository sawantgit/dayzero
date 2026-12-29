"use client";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Pencil, Share2 } from "lucide-react";
import type { JourneyView } from "@/lib/services/journeys";
import { daysBetween, formatDate } from "@/lib/domain/dates";
import { Runway, runwayStart } from "../runway";
import { Button } from "../ui";
import { Ago } from "../ago";
import { api } from "../feedback";
import { BudgetTab } from "./budget-tab";
import { DependencyTab } from "./dependency-tab";
import { DocumentsTab } from "./documents-tab";
import { STAGES, via } from "@/lib/domain/labels";
import { EditJourney } from "./edit-journey";
import { OverviewTab } from "./overview-tab";
import { PlanTab } from "./plan-tab";
import { ShareDialog } from "./share-dialog";
import { TaskDialog } from "./task-dialog";

const TABS = [["overview", "Overview"], ["plan", "Plan"], ["dependencies", "Dependencies"], ["budget", "Budget"], ["documents", "Documents"], ["activity", "Activity"]] as const;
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
  const { journey: j, progress } = view;
  useLiveUpdates(j.id, j.revision);
  const params = useSearchParams();
  const tab = (TABS.find(([t]) => t === params.get("tab"))?.[0] ?? "overview") as Tab;
  const [editing, setEditing] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [openTask, setOpenTask] = useState<{ id?: string; phase?: string } | null>(params.get("task") ? { id: params.get("task")! } : null);
  const go = (t: Tab) => window.history.pushState(null, "", t === "overview" ? `/journeys/${j.id}` : `/journeys/${j.id}?tab=${t}`);
  const task = openTask?.id ? view.tasks.find((t) => t.id === openTask.id) : undefined;
  const left = j.target_date ? daysBetween(view.today, j.target_date) : null;
  const strip = useRef<HTMLDivElement>(null);
  useEffect(() => { strip.current?.querySelector("[aria-current]")?.scrollIntoView({ block: "nearest", inline: "center" }); }, [tab]);

  return (
    <>
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold">{j.title}</h1>
          <p className="mt-1.5 text-sm text-soft">{[j.business_type, j.location, STAGES.find(([s]) => s === j.stage)?.[1]].filter(Boolean).join(", ")}</p>
        </div>
        <div className="flex gap-2"><Button onClick={() => setEditing(true)}><Pencil size={15} aria-hidden />Edit</Button><Button kind="primary" onClick={() => setSharing(true)}><Share2 size={15} aria-hidden />Share</Button></div>
      </header>

      {j.target_date ? (
        <section aria-label="Countdown to launch" className="mt-7">
          <p className="num mb-2 text-sm"><span className="font-semibold">{left! > 0 ? `${left} ${left === 1 ? "day" : "days"} to launch` : left === 0 ? "Launch day" : `${-left!} ${left === -1 ? "day" : "days"} past the launch date`}</span><span className="text-soft">, {formatDate(j.target_date, true)}</span></p>
          <Runway tasks={view.tasks} start={runwayStart(j.created_at, j.target_date)} today={view.today} target={j.target_date} onPick={(id) => setOpenTask({ id })} />
        </section>
      ) : (
        <p className="mt-6 rounded-md bg-sunk px-4 py-3 text-sm">Set a launch date to see the countdown. <button type="button" onClick={() => setEditing(true)} className="font-medium text-violet underline underline-offset-2">Set launch date</button></p>
      )}

      <div ref={strip} className="mt-9 mb-6 flex gap-6 overflow-x-auto border-b border-line [scrollbar-width:none]">
        {TABS.map(([t, label]) => (
          <button key={t} type="button" onClick={() => go(t)} aria-current={t === tab ? "page" : undefined}
            className={`-mb-px min-h-11 shrink-0 border-b-2 text-sm transition-colors ${t === tab ? "border-violet font-medium" : "border-transparent text-soft hover:text-ink"}`}>
            {label}{t === "plan" && progress.counts.overdue > 0 && <span className="num ml-1.5 rounded-sm bg-late-wash px-1.5 text-xs text-late">{progress.counts.overdue} overdue</span>}
          </button>
        ))}
      </div>

      {tab === "overview" && <OverviewTab view={view} openTask={(id) => setOpenTask({ id })} go={go} />}
      {tab === "plan" && <PlanTab view={view} openTask={setOpenTask} />}
      {tab === "dependencies" && <DependencyTab view={view} openTask={(id) => setOpenTask({ id })} />}
      {tab === "budget" && <BudgetTab view={view} openTask={(id) => setOpenTask({ id })} />}
      {tab === "documents" && <DocumentsTab view={view} />}
      {tab === "activity" && (
        <ol className="divide-y divide-line border-y border-line">{view.activity.map((a) => (
          <li key={a.id} className="flex items-baseline justify-between gap-6 py-2.5 text-sm"><span>{a.summary}</span><span className="shrink-0 text-xs text-soft">{via(a.source)} <Ago date={a.created_at} /></span></li>))}</ol>
      )}

      {editing && <EditJourney view={view} onClose={() => setEditing(false)} />}
      {sharing && <ShareDialog view={view} onClose={() => setSharing(false)} />}
      {openTask && (task || !openTask.id) && <TaskDialog key={openTask.id ?? "new"} view={view} task={task} phase={openTask.phase} onClose={() => setOpenTask(null)} />}
    </>
  );
}
