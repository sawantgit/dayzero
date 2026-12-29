"use client";
import { useState } from "react";
import { ArrowDown, ArrowUp, ChevronDown, ChevronsDownUp, ChevronsUpDown, Ellipsis, ListChecks, ListFilter, ListTree, Pencil, PenLine, Play, Plus, SlidersHorizontal, StickyNote, Trash2, Waypoints } from "lucide-react";
import type { Phase, Task } from "@/lib/services/journeys";
import { MILESTONE_LABEL, milestones } from "@/lib/domain/milestones";
import { formatDate } from "@/lib/domain/dates";
import { money } from "@/lib/domain/money";
import { Dialog, api, formText, useFeedback } from "../feedback";
import { MenuItem, MenuRule, Popover } from "../popover";
import { setPref, usePrefs } from "../prefs";
import { Button, Empty, Field, ICON_BTN, Input, Segmented, Switch, Textarea, cx } from "../ui";
import { DependencyTab } from "./dependency-tab";
import { useJourney } from "./journey-context";
import { AssigneeButton, CheckButton, DateButton, PriorityButton, StatusButton, TaskTitle, isLate, priorityLabel } from "./task-parts";
import { MilestoneNode } from "./timeline";

const FILTERS = [["all", "All tasks"], ["ready", "Ready"], ["in_progress", "In progress"], ["blocked", "Blocked"], ["overdue", "Overdue"], ["completed", "Completed"]] as const;
type Filter = (typeof FILTERS)[number][0];

export function PlanTab({ map, setMap }: { map: boolean; setMap: (on: boolean) => void }) {
  const { view, act, openTask } = useJourney();
  const prefs = usePrefs(), { confirm } = useFeedback();
  const [filter, setFilter] = useState<Filter>("all"), [phase, setPhase] = useState<Phase | "new" | null>(null), [busy, setBusy] = useState(false);
  const list = milestones(view.phases, view.tasks, view.today);
  const [open, setOpen] = useState<Set<string>>(() => new Set(list.filter((m) => m.current || m.state === "delayed" || m.tasks.some((t) => t.status === "in_progress") || list.length < 3).map((m) => m.id)));
  const hide = prefs.completed === "hide" && filter !== "completed";
  const show = (t: Task) => (filter === "all" || (filter === "overdue" ? isLate(t, view.today) : t.state === filter)) && !(hide && t.status === "completed");
  const all = list.every((m) => open.has(m.id));
  const mode = map ? "map" : prefs.checklist ? "checklist" : "phases";
  const hidden = hide ? view.tasks.filter((t) => t.status === "completed").length : 0;
  const run = async (fn: () => Promise<unknown>, done?: string) => { setBusy(true); const ok = await act(fn, done); setBusy(false); return ok; };
  const move = (p: Phase, d: number) => run(() => api("PATCH", `phases/${p.id}`, { position: view.phases.findIndex((x) => x.id === p.id) + 1 + d }));
  const toggle = (id: string) => setOpen((s) => { const n = new Set(s); if (!n.delete(id)) n.add(id); return n; });

  if (!list.length) return <><Empty title="A plan starts with one phase" action={<Button kind="primary" onClick={() => setPhase("new")}>Add phase</Button>}>Add a phase, then put tasks in it. Or ask Claude to build the plan for you.</Empty>{phase && <PhaseDialog phase={phase} busy={busy} run={run} onClose={() => setPhase(null)} />}</>;
  return (
    <>
      <div className="mb-6 flex flex-wrap items-center gap-2">
        <Segmented label="Plan view" value={mode} onChange={(m) => { setMap(m === "map"); if (m !== "map") setPref("checklist", m === "checklist"); }}
          options={[["phases", <><ListTree size={15} aria-hidden key="i" />Phases</>], ["checklist", <><ListChecks size={15} aria-hidden key="i" />Checklist</>], ["map", <><Waypoints size={15} aria-hidden key="i" />Dependencies</>]]} />
        {!map && <div className="flex w-full items-center gap-1 sm:ml-auto sm:w-auto">
          <Popover align="end" aria-label={`Filter: ${FILTERS.find(([f]) => f === filter)![1]}`} className={cx("inline-flex min-h-9 items-center gap-2 rounded-md px-3 text-sm transition-colors hover:bg-sunk", filter === "all" ? "text-soft" : "bg-accent-wash font-medium text-accent-text")} button={<><ListFilter size={15} aria-hidden /><span className={filter === "all" ? "hidden sm:inline" : ""}>{filter === "all" ? "Filter" : FILTERS.find(([f]) => f === filter)![1]}</span></>}>
            {(close) => FILTERS.map(([f, l]) => <MenuItem key={f} checked={filter === f} onClick={() => { setFilter(f); close(); }}>{l}</MenuItem>)}</Popover>
          <Popover align="end" aria-label="View options" className="inline-flex min-h-9 items-center gap-2 rounded-md px-3 text-sm text-soft transition-colors hover:bg-sunk hover:text-ink" button={<><SlidersHorizontal size={15} aria-hidden /><span className="hidden sm:inline">View</span></>} panelClass="w-64 !p-3">
            {() => <div className="space-y-3"><Switch className="w-full" label="Show completed tasks" checked={prefs.completed === "show"} onChange={(on) => setPref("completed", on ? "show" : "hide")} /><Switch className="w-full" label="Compact rows" checked={prefs.density === "compact"} onChange={(on) => setPref("density", on ? "compact" : "comfortable")} /><Switch className="w-full" label="Checklist view" checked={prefs.checklist} onChange={(on) => setPref("checklist", on)} /></div>}</Popover>
          {mode === "phases" && <Button kind="quiet" aria-label={all ? "Collapse all" : "Expand all"} className="!min-h-9 !px-3" onClick={() => setOpen(all ? new Set() : new Set(list.map((m) => m.id)))}>{all ? <ChevronsDownUp size={15} aria-hidden /> : <ChevronsUpDown size={15} aria-hidden />}<span className="hidden sm:inline">{all ? "Collapse all" : "Expand all"}</span></Button>}
          <Button className="ml-auto !min-h-9 !px-3 sm:ml-1" onClick={() => setPhase("new")}>Add phase</Button>
          <Button kind="primary" className="!min-h-9 !px-3" onClick={() => openTask({ phase: list.find((m) => m.current)?.id ?? list[0].id })}><Plus size={15} aria-hidden />New task</Button>
        </div>}
      </div>

      {map ? <DependencyTab view={view} openTask={(id) => openTask({ id })} /> : mode === "checklist" ? (
        <div className="surface divide-y divide-line px-4 sm:px-6">{list.map((m) => { const tasks = m.tasks.filter(show); return tasks.length > 0 && (
          <section key={m.id} className="py-4" aria-labelledby={`k-${m.id}`}><h2 id={`k-${m.id}`} className="mb-1 flex items-baseline justify-between text-sm font-semibold tracking-normal">{m.name}<span className="num text-xs font-normal text-soft">{m.completed}/{m.total}</span></h2>
            <ul>{tasks.map((t) => <li key={t.id} className="flex items-center gap-1 text-sm"><CheckButton task={t} size={18} className="-ml-2 !size-8" /><TaskTitle task={t} editing={false} stop={() => {}} className="min-w-0 flex-1 py-1.5" />{t.due_date && <span className={cx("num shrink-0 text-xs", isLate(t, view.today) ? "font-medium text-late" : "text-soft")}>{formatDate(t.due_date)}</span>}</li>)}</ul></section>); })}
          {!view.tasks.some(show) && <p className="py-6 text-sm text-soft">{hidden && filter === "all" ? "Every task is complete and hidden." : "No tasks match this filter."}</p>}</div>
      ) : (
        <div className="space-y-3">
          {filter !== "all" && !view.tasks.some(show) && <p className="surface px-5 py-6 text-sm text-soft">No tasks match this filter.</p>}
          {list.map((m, i) => {
            const tasks = m.tasks.filter(show);
            if (filter !== "all" && !tasks.length) return null;
            const on = filter !== "all" || open.has(m.id);
            return (
              <section key={m.id} aria-labelledby={`p-${m.id}`} className={cx("surface transition-colors", m.current && "border-accent/40")}>
                <div className="flex items-center gap-1 pr-2 sm:pr-3">
                  <button type="button" aria-expanded={on} onClick={() => toggle(m.id)} className="group flex min-w-0 flex-1 items-center gap-3.5 rounded-lg px-4 py-3 text-left sm:px-5">
                    <span className="[--color-paper:var(--color-panel)]"><MilestoneNode state={m.state} percent={m.percent} number={m.number} size={36} /></span>
                    <span className="min-w-0 flex-1"><h2 id={`p-${m.id}`} className="font-semibold transition-colors group-hover:text-accent-text">{m.name}</h2>
                      <span className="num mt-0.5 flex flex-wrap gap-x-2.5 text-xs text-soft"><span className={m.state === "delayed" ? "font-medium text-late" : m.state === "completed" ? "font-medium text-done" : m.state === "upcoming" || m.state === "empty" ? "" : "font-medium text-accent-text"}>{MILESTONE_LABEL[m.state]}</span>{m.total > 0 && <><span>{m.percent}%</span><span>{m.completed} of {m.total} tasks</span></>}{m.due && m.state !== "completed" && <span className="hidden sm:inline">Due {formatDate(m.due)}</span>}</span></span>
                    <ChevronDown size={18} aria-hidden className={cx("shrink-0 text-soft transition-transform duration-200", on && "rotate-180")} />
                  </button>
                  <Popover align="end" aria-label={`Actions for ${m.name}`} className={ICON_BTN} button={<Ellipsis size={17} aria-hidden />}>
                    {(close) => <>
                      <MenuItem icon={<Plus size={15} />} onClick={() => { close(); openTask({ phase: m.id }); }}>Add detailed task</MenuItem><MenuItem icon={<Pencil size={15} />} onClick={() => { close(); setPhase(m); }}>Edit phase</MenuItem><MenuRule />
                      <MenuItem icon={<ArrowUp size={15} />} disabled={busy || i === 0} onClick={() => { close(); void move(m, -1); }}>Move up</MenuItem><MenuItem icon={<ArrowDown size={15} />} disabled={busy || i === list.length - 1} onClick={() => { close(); void move(m, 1); }}>Move down</MenuItem><MenuRule />
                      <MenuItem danger icon={<Trash2 size={15} />} disabled={busy} onClick={async () => { close();
                        if (await confirm({ title: "Delete this phase?", body: m.total ? `“${m.name}” and its ${m.total} tasks will be deleted. This can't be undone.` : `“${m.name}” will be deleted.`, action: "Delete phase", danger: true })) void run(() => api("DELETE", `phases/${m.id}`), "Phase deleted"); }}>Delete phase</MenuItem>
                    </>}
                  </Popover>
                </div>
                <div className="fold" data-open={on}><div inert={!on}>
                  <div className="border-t border-line px-2 pb-2 sm:px-3">
                    {m.description && <p className="px-2 pt-3 pb-1 text-sm text-soft">{m.description}</p>}
                    <ul>{tasks.map((t) => <TaskRow key={t.id} task={t} index={m.tasks.indexOf(t)} last={m.total - 1} sortable={filter === "all" && !hide} />)}</ul>
                    {hide && filter === "all" && m.completed > 0 && <p className="px-2 py-2 text-xs text-soft">{m.completed} completed {m.completed === 1 ? "task is" : "tasks are"} hidden. <button type="button" className="font-medium text-accent-text hover:underline" onClick={() => setPref("completed", "show")}>Show</button></p>}
                    {filter === "all" && <QuickAdd phase={m} />}
                  </div>
                </div></div>
              </section>
            );
          })}
        </div>
      )}
      {phase && <PhaseDialog phase={phase} busy={busy} run={run} onClose={() => setPhase(null)} />}
    </>
  );
}

/** Type, press Enter, keep going. Everything else about the task can be filled in later. */
function QuickAdd({ phase }: { phase: Phase }) {
  const { view, act } = useJourney();
  const [on, setOn] = useState(false), [busy, setBusy] = useState(false);
  if (!on) return <button type="button" aria-label={`Add a task to ${phase.name}`} onClick={() => setOn(true)} className="flex min-h-10 w-full items-center gap-3 rounded-md px-2.5 text-sm text-soft transition-colors hover:bg-sunk hover:text-ink"><Plus size={17} aria-hidden />Add task</button>;
  return (
    <form className="flex gap-2 px-1 py-1.5" onSubmit={async (e) => {
      e.preventDefault();
      const el = e.currentTarget, title = formText(new FormData(el), "title");
      if (!title) return;
      setBusy(true);
      if (await act(() => api("POST", `journeys/${view.journey.id}/tasks`, { title, phase_id: phase.id }))) { el.reset(); el.querySelector("input")?.focus(); }
      setBusy(false);
    }}>
      <Input name="title" autoFocus maxLength={240} aria-label={`New task in ${phase.name}`} placeholder="What needs to be done?" onKeyDown={(e) => { if (e.key === "Escape") setOn(false); }} />
      <Button type="submit" kind="primary" disabled={busy}>Add</Button><Button kind="quiet" onClick={() => setOn(false)}>Done</Button>
    </form>
  );
}

function PhaseDialog({ phase, busy, run, onClose }: { phase: Phase | "new"; busy: boolean; run: (fn: () => Promise<unknown>, done?: string) => Promise<boolean>; onClose: () => void }) {
  const { view } = useJourney();
  return (
    <Dialog title={phase === "new" ? "Add phase" : "Edit phase"} onClose={onClose} narrow>
      <form className="space-y-4" onSubmit={async (e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget), body = { name: formText(f, "name"), description: formText(f, "description") };
        if (await run(() => (phase === "new" ? api("POST", `journeys/${view.journey.id}/phases`, body) : api("PATCH", `phases/${phase.id}`, body)), phase === "new" ? "Phase added" : "Phase saved")) onClose();
      }}>
        <Field label="Name"><Input name="name" required maxLength={160} defaultValue={phase === "new" ? "" : phase.name} autoFocus /></Field>
        <Field label="Description"><Textarea name="description" maxLength={2000} defaultValue={phase === "new" ? "" : phase.description} /></Field>
        <div className="flex justify-end"><Button type="submit" kind="primary" disabled={busy}>{phase === "new" ? "Add phase" : "Save phase"}</Button></div>
      </form>
    </Dialog>
  );
}

function TaskRow({ task: t, index, last, sortable }: { task: Task; index: number; last: number; sortable: boolean }) {
  const { view, act, setStatus, openTask } = useJourney();
  const [naming, setNaming] = useState(false);
  const late = isLate(t, view.today), done = t.status === "completed", cost = t.actual_cost ?? t.estimated_cost;
  const waiting = t.state === "blocked" ? t.dependencies.map((d) => view.tasks.find((x) => x.id === d)!).filter((d) => d.status !== "completed") : [];
  const move = (d: number) => act(() => api("PATCH", `tasks/${t.id}`, { position: index + 1 + d }));
  return (
    <li className="group/row flex items-center gap-1 rounded-md px-1 py-(--row-y) transition-colors hover:bg-paper has-[[aria-expanded=true]]:bg-paper">
      <CheckButton task={t} className="self-start sm:self-center" />
      <div className="min-w-0 flex-1 py-1 text-sm sm:py-0">
        <div className="flex items-center gap-1.5"><TaskTitle task={t} editing={naming} stop={() => setNaming(false)} />{t.notes && !naming && <StickyNote size={13} aria-label="Has notes" className="shrink-0 text-soft" />}
          {!naming && <button type="button" aria-label={`Rename ${t.title}`} onClick={() => setNaming(true)} className="hidden size-6 shrink-0 items-center justify-center rounded text-soft opacity-0 transition-opacity group-hover/row:opacity-100 hover:bg-sunk focus-visible:opacity-100 sm:inline-flex"><PenLine size={13} aria-hidden /></button>}</div>
        <div className="num mt-0.5 flex flex-wrap gap-x-3 text-xs text-soft empty:hidden">
          {waiting.length > 0 && <span>Waits on {waiting[0].title}{waiting.length > 1 && ` and ${waiting.length - 1} more`}</span>}
          {cost !== null && <span>{money(cost, view.journey.currency)}{t.actual_cost === null && " est."}</span>}
          {t.due_date && <span className={cx("sm:hidden", late && "font-medium text-late")}>{formatDate(t.due_date)}{late && ", overdue"}</span>}
          {(t.priority === "urgent" || t.priority === "high") && !done && <span className="sm:hidden">{priorityLabel(t.priority)}</span>}
          {t.assignee && <span className="sm:hidden">{t.assignee}</span>}
        </div>
      </div>
      <div className="hidden shrink-0 items-center sm:flex"><StatusButton task={t} className="hidden w-[5.6rem] justify-end md:inline-flex" /><DateButton task={t} className="w-[7.75rem] justify-end" /><PriorityButton task={t} /><AssigneeButton task={t} /></div>
      <Popover align="end" aria-label={`Actions for ${t.title}`} className={cx(ICON_BTN, "!size-8")} button={<Ellipsis size={16} aria-hidden />}>
        {(close) => <>
          <MenuItem icon={<Pencil size={15} />} onClick={() => { close(); openTask({ id: t.id }); }}>Open details</MenuItem><MenuItem icon={<PenLine size={15} />} onClick={() => { close(); setNaming(true); }}>Rename</MenuItem>
          {!done && t.status !== "in_progress" && <MenuItem icon={<Play size={15} />} onClick={() => { close(); void setStatus(t, "in_progress"); }}>Start working on it</MenuItem>}
          {sortable && <><MenuRule /><MenuItem icon={<ArrowUp size={15} />} disabled={index === 0} onClick={() => { close(); void move(-1); }}>Move up</MenuItem><MenuItem icon={<ArrowDown size={15} />} disabled={index === last} onClick={() => { close(); void move(1); }}>Move down</MenuItem></>}
        </>}
      </Popover>
    </li>
  );
}
