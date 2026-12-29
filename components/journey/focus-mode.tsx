"use client";
import { useEffect, useRef, useState } from "react";
import { ArrowRight, Check, PanelRightOpen, Play, X } from "lucide-react";
import { focusQueue, milestones } from "@/lib/domain/milestones";
import { dayLabel, formatDate, nearDate } from "@/lib/domain/dates";
import { Button, IconButton, ProgressRing, Tag, Textarea, Wordmark, cx } from "../ui";
import { useJourney } from "./journey-context";
import { PriorityMark, isLate, priorityLabel } from "./task-parts";

/** One task at a time. The order is fixed: overdue, then nearest deadline, then priority, and only tasks that can start now. */
export function FocusMode({ onExit }: { onExit: () => void }) {
  const { view, setStatus, patchTask, openTask } = useJourney();
  const ref = useRef<HTMLDialogElement>(null);
  const [skipped, setSkipped] = useState<string[]>([]), [last, setLast] = useState("");
  useEffect(() => { if (!ref.current?.open) ref.current?.showModal(); }, []);
  const queue = focusQueue(view.tasks, view.today), ordered = [...queue.filter((t) => !skipped.includes(t.id)), ...skipped.map((id) => queue.find((t) => t.id === id)).filter((t) => !!t)];
  const t = ordered[0], next = ordered[1], j = view.journey, p = view.progress;
  const phase = t && milestones(view.phases, view.tasks, view.today).find((m) => m.id === t.phase_id);
  const late = t && isLate(t, view.today), frees = t ? view.tasks.filter((x) => x.state === "blocked" && x.dependencies.includes(t.id)) : [];
  const complete = async () => { const title = t!.title; if (await setStatus(t!, "completed")) setLast(title); };
  return (
    <dialog ref={ref} aria-label="Focus mode" onCancel={(e) => { if (e.target === ref.current) { e.preventDefault(); onExit(); } }} className="dlg m-0 h-dvh max-h-none w-screen max-w-none overflow-y-auto bg-paper">
      <div className="mx-auto flex min-h-full max-w-2xl flex-col px-5 py-5 sm:py-7">
        <header className="flex items-center justify-between gap-4"><Wordmark /><IconButton label="Leave focus mode" side="bottom" data-end="" onClick={onExit}><X size={20} /></IconButton></header>
        {t ? (
          <div key={t.id} className="my-auto animate-in py-10">
            {last && <p role="status" className="mb-6 flex items-center gap-2 text-sm text-done"><Check size={16} strokeWidth={3} aria-hidden />“{last}” is done. Here&apos;s the next one.</p>}
            <p className="text-sm text-soft">{phase?.name}</p>
            <h1 className="mt-2 text-3xl leading-[1.08] font-bold tracking-[-0.035em] sm:text-5xl">{t.title}</h1>
            <div className="num mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
              {t.due_date ? <span className={late ? "font-medium text-late" : "font-medium"}>{late ? `Overdue since ${formatDate(t.due_date)}` : `Due ${nearDate(t.due_date, view.today).replace(/^To/, "to")}`}{j.target_date && <span className="ml-2 font-normal text-soft">{dayLabel(t.due_date, j.target_date)}</span>}</span> : <span className="text-soft">No deadline</span>}
              <span className="flex items-center gap-1.5 text-soft"><PriorityMark priority={t.priority} />{priorityLabel(t.priority)} priority</span>
              {t.status === "in_progress" && <Tag tone="accent">In progress</Tag>}{t.assignee && <span className="text-soft">{t.assignee}</span>}
            </div>
            {t.description && <p className="mt-6 max-w-[60ch] text-lg whitespace-pre-line text-soft">{t.description}</p>}
            <label className="mt-7 block"><span className="mb-1.5 block text-sm font-medium">Notes</span><Textarea key={t.id} rows={t.notes ? 4 : 2} maxLength={8000} defaultValue={t.notes} placeholder="Write anything you need to remember. It saves when you leave this box." onBlur={(e) => { const v = e.currentTarget.value.trim(); if (v !== t.notes) void patchTask(t, { notes: v }); }} /></label>
            <div className="mt-7 flex flex-wrap items-center gap-2">
              <Button kind="primary" className="!min-h-12 !px-6 !text-base" onClick={complete}><Check size={19} strokeWidth={2.6} aria-hidden />Complete task</Button>
              {t.status === "todo" && <Button className="!min-h-12" onClick={() => setStatus(t, "in_progress")}><Play size={16} aria-hidden />Start</Button>}
              <Button kind="quiet" className="!min-h-12" onClick={() => openTask({ id: t.id })}><PanelRightOpen size={16} aria-hidden />Details</Button>
              {next && <Button kind="quiet" className="!min-h-12" onClick={() => { setLast(""); setSkipped((s) => [...s.filter((x) => x !== t.id), t.id]); }}>Skip for now</Button>}
            </div>
            {frees.length > 0 && <p className="mt-5 text-sm text-soft">Finishing this unblocks {frees.length === 1 ? `“${frees[0].title}”` : `${frees.length} tasks`}.</p>}
          </div>
        ) : (
          <div className="my-auto animate-in py-10"><h1 className="text-3xl font-bold tracking-[-0.035em] sm:text-5xl">{p.counts.total && !p.counts.pending ? "Every task is complete." : "Nothing to focus on yet."}</h1><p className="mt-4 text-lg text-soft">{p.counts.total && !p.counts.pending ? `${j.title} is ready for Day 0.` : "Add a task to the plan and it appears here."}</p><Button kind="primary" className="mt-7" onClick={onExit}>Back to the journey</Button></div>
        )}
        <footer className="flex items-center gap-4 border-t border-line pt-5 text-sm">
          <ProgressRing percent={p.completion_percent} size={40} label="Journey progress"><span className="num text-[10px] font-semibold">{p.completion_percent}%</span></ProgressRing>
          <div className="min-w-0 flex-1"><span className="block truncate font-medium">{j.title}</span><span className="num text-soft">{p.counts.completed} of {p.counts.total} tasks done</span></div>
          {next && <div className={cx("hidden min-w-0 max-w-[45%] text-right sm:block")}><span className="block text-xs text-soft">Up next</span><span className="flex items-center justify-end gap-1.5"><span className="truncate">{next.title}</span><ArrowRight size={14} aria-hidden className="shrink-0 text-soft" /></span></div>}
        </footer>
      </div>
    </dialog>
  );
}
