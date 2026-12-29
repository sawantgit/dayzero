"use client";
import { useState } from "react";
import { ArrowDown, ArrowUp, Pencil, Plus, Trash2 } from "lucide-react";
import type { JourneyView, Phase, Task } from "@/lib/services/journeys";
import { dayLabel, formatDate } from "@/lib/domain/dates";
import { money } from "@/lib/domain/money";
import { Dialog, api, formText, useAction, useFeedback } from "../feedback";
import { Button, Empty, Field, IconButton, Input, STATE_LABEL, StateRing, Textarea } from "../ui";
import { useTaskStatus } from "./use-task-status";

const FILTERS = [["all", "All"], ["ready", "Ready"], ["in_progress", "In progress"], ["blocked", "Blocked"], ["overdue", "Overdue"], ["completed", "Completed"]] as const;

export function PlanTab({ view, openTask }: { view: JourneyView; openTask: (t: { id?: string; phase?: string }) => void }) {
  const [filter, setFilter] = useState<(typeof FILTERS)[number][0]>("all");
  const [phase, setPhase] = useState<Phase | "new" | null>(null);
  const { run, busy } = useAction();
  const { confirm } = useFeedback();
  const overdue = (t: Task) => t.status !== "completed" && !!t.due_date && t.due_date < view.today;
  const show = (t: Task) => filter === "all" || (filter === "overdue" ? overdue(t) : t.state === filter);
  const phases = view.phases.map((p) => ({ ...p, all: view.tasks.filter((t) => t.phase_id === p.id) }));
  const move = (p: Phase, d: number) => run(() => api("PATCH", `phases/${p.id}`, { position: view.phases.findIndex((x) => x.id === p.id) + 1 + d }));

  return (
    <>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div role="group" aria-label="Filter tasks" className="flex flex-wrap gap-1">
          {FILTERS.map(([f, l]) => <button key={f} type="button" aria-pressed={filter === f} onClick={() => setFilter(f)} className={`min-h-9 rounded-md px-3 text-sm transition-colors ${filter === f ? "bg-ink text-white" : "text-soft hover:bg-sunk"}`}>{l}</button>)}
        </div>
        <Button onClick={() => setPhase("new")}><Plus size={16} aria-hidden />Add phase</Button>
      </div>

      {!phases.length && <Empty title="This journey has no phases yet" action={<Button kind="primary" onClick={() => setPhase("new")}>Add phase</Button>}>Add a phase, then put tasks in it. Or ask Claude to build the plan for you.</Empty>}
      {filter !== "all" && phases.length > 0 && !view.tasks.some(show) && <p className="border-y border-line py-6 text-sm text-soft">No tasks match this filter.</p>}

      <div className="space-y-9">
        {phases.map((p, i) => {
          const tasks = p.all.filter(show);
          if (filter !== "all" && !tasks.length) return null;
          const done = p.all.filter((t) => t.status === "completed").length;
          return (
            <section key={p.id} aria-labelledby={`p-${p.id}`}>
              <div className="flex items-center gap-2">
                <h2 id={`p-${p.id}`} className="min-w-0 flex-1 text-base font-semibold">{p.name}<span className="num ml-2 text-sm font-normal tracking-normal text-soft">{done}/{p.all.length}</span></h2>
                <div className="flex shrink-0">
                  <IconButton label={`Move ${p.name} up`} disabled={busy || i === 0} onClick={() => move(p, -1)}><ArrowUp size={15} /></IconButton>
                  <IconButton label={`Move ${p.name} down`} disabled={busy || i === phases.length - 1} onClick={() => move(p, 1)}><ArrowDown size={15} /></IconButton>
                  <IconButton label={`Edit ${p.name}`} onClick={() => setPhase(p)}><Pencil size={15} /></IconButton>
                  <IconButton label={`Delete ${p.name}`} disabled={busy} onClick={async () => {
                    if (await confirm({ title: "Delete this phase?", body: p.all.length ? `“${p.name}” and its ${p.all.length} tasks will be deleted. This can't be undone.` : `“${p.name}” will be deleted.`, action: "Delete phase", danger: true }))
                      run(() => api("DELETE", `phases/${p.id}`), "Phase deleted");
                  }}><Trash2 size={15} /></IconButton>
                </div>
              </div>
              {p.description && <p className="mb-2 text-sm text-soft">{p.description}</p>}
              <ul className="divide-y divide-line border-y border-line">
                {tasks.map((t) => <TaskRow key={t.id} task={t} view={view} index={p.all.indexOf(t)} last={p.all.length - 1} sortable={filter === "all"} overdue={overdue(t)} open={() => openTask({ id: t.id })} />)}
                {filter === "all" && <li><button type="button" onClick={() => openTask({ phase: p.id })} className="flex min-h-11 w-full items-center gap-3 text-sm text-soft hover:text-violet"><Plus size={18} aria-hidden />Add task</button></li>}
              </ul>
            </section>
          );
        })}
      </div>

      {phase && (
        <Dialog title={phase === "new" ? "Add phase" : "Edit phase"} onClose={() => setPhase(null)} narrow>
          <form className="space-y-4" onSubmit={async (e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            const body = { name: formText(f, "name"), description: formText(f, "description") };
            if (await run(() => (phase === "new" ? api("POST", `journeys/${view.journey.id}/phases`, body) : api("PATCH", `phases/${phase.id}`, body)), phase === "new" ? "Phase added" : "Phase saved")) setPhase(null);
          }}>
            <Field label="Name"><Input name="name" required maxLength={160} defaultValue={phase === "new" ? "" : phase.name} autoFocus /></Field>
            <Field label="Description"><Textarea name="description" maxLength={2000} defaultValue={phase === "new" ? "" : phase.description} /></Field>
            <div className="flex justify-end"><Button type="submit" kind="primary" disabled={busy}>{phase === "new" ? "Add phase" : "Save phase"}</Button></div>
          </form>
        </Dialog>
      )}
    </>
  );
}

function TaskRow({ task: t, view, index, last, sortable, overdue, open }: { task: Task; view: JourneyView; index: number; last: number; sortable: boolean; overdue: boolean; open: () => void }) {
  const { setStatus, busy } = useTaskStatus();
  const { run, busy: moving } = useAction();
  const move = (d: number) => run(() => api("PATCH", `tasks/${t.id}`, { position: index + 1 + d }));
  const done = t.status === "completed";
  const waiting = t.state === "blocked" ? t.dependencies.map((d) => view.tasks.find((x) => x.id === d)!).filter((d) => d.status !== "completed") : [];
  const cost = t.actual_cost ?? t.estimated_cost;
  return (
    <li className="group flex items-start gap-1 py-1.5 sm:items-center">
      <button type="button" disabled={busy} onClick={() => setStatus(t, done ? "todo" : "completed")} aria-label={done ? `Reopen ${t.title}` : `Complete ${t.title}`} title={done ? "Reopen" : "Mark complete"} className="-ml-2 flex size-9 shrink-0 items-center justify-center rounded-md hover:bg-sunk"><StateRing state={t.state} /></button>
      <button type="button" onClick={open} className="min-w-0 flex-1 py-1.5 text-left text-sm hover:text-violet">
        <span className={done ? "text-soft line-through decoration-line" : ""}>{t.title}</span>
        {(t.priority === "urgent" || t.priority === "high") && !done && <span className={`ml-2 rounded-sm px-1.5 py-0.5 text-xs ${t.priority === "urgent" ? "bg-warn-wash text-warn" : "bg-sunk text-soft"}`}>{t.priority === "urgent" ? "Urgent" : "High"}</span>}
        <span className="num mt-0.5 flex flex-wrap gap-x-3 text-xs text-soft">
          {waiting.length > 0 && <span>Waits on {waiting[0].title}{waiting.length > 1 && ` and ${waiting.length - 1} more`}</span>}
          {t.assignee && <span>{t.assignee}</span>}
          {cost !== null && <span>{money(cost, view.journey.currency)}{t.actual_cost === null && " est."}</span>}
          {t.due_date && <span className={`sm:hidden ${overdue ? "font-medium text-late" : ""}`}>{formatDate(t.due_date)}{overdue && ", overdue"}</span>}
        </span>
      </button>
      {t.due_date && <span className={`num hidden w-40 shrink-0 whitespace-nowrap text-right text-xs sm:block ${overdue ? "font-medium text-late" : "text-soft"}`}>{formatDate(t.due_date)}{overdue ? ", overdue" : view.journey.target_date && <span className="ml-2 inline-block w-16">{dayLabel(t.due_date, view.journey.target_date)}</span>}</span>}
      <select aria-label={`Status of ${t.title}`} value={t.status} disabled={busy} onChange={(e) => setStatus(t, e.target.value as Task["status"])} className="min-h-9 w-[7.6rem] shrink-0 rounded-md bg-transparent px-1.5 text-xs hover:bg-sunk">
        <option value="todo">{t.state === "blocked" ? STATE_LABEL.blocked : STATE_LABEL.ready}</option><option value="in_progress">In progress</option><option value="completed">Completed</option>
      </select>
      {sortable && (
        <span className="hidden shrink-0 opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100 sm:flex">
          <IconButton label={`Move ${t.title} up`} disabled={moving || index === 0} onClick={() => move(-1)} className="!size-8"><ArrowUp size={14} /></IconButton>
          <IconButton label={`Move ${t.title} down`} disabled={moving || index === last} onClick={() => move(1)} className="!size-8"><ArrowDown size={14} /></IconButton>
        </span>
      )}
    </li>
  );
}
