"use client";
import { useState } from "react";
import type { Task } from "@/lib/services/journeys";
import { Dialog, api, formNumber, formText, useFeedback } from "../feedback";
import { Button, Field, Input, Select, StateRing, Textarea } from "../ui";
import { useJourney } from "./journey-context";
import { PRIORITIES } from "./task-parts";

export function TaskDialog({ task: t, phase, onClose }: { task?: Task; phase?: string; onClose: () => void }) {
  const { view, act, setStatus } = useJourney();
  const [busy, setBusy] = useState(false);
  const run = async (fn: () => Promise<unknown>, done?: string) => { setBusy(true); const ok = await act(fn, done); setBusy(false); return ok; };
  const { confirm } = useFeedback();
  const [deps, setDeps] = useState(new Set(t?.dependencies));
  const [find, setFind] = useState("");
  const others = view.tasks.filter((x) => x.id !== t?.id);
  const shown = others.filter((x) => deps.has(x.id) || x.title.toLowerCase().includes(find.toLowerCase()));
  const linked = t && view.budget_items.some((b) => b.task_id === t.id);
  const siblings = t ? view.tasks.filter((x) => x.phase_id === t.phase_id) : [];
  const place = t ? siblings.findIndex((x) => x.id === t.id) + 1 : 0;
  const required = t ? view.tasks.filter((x) => x.dependencies.includes(t.id)) : [];

  async function save(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const body = {
      title: formText(f, "title"), description: formText(f, "description"), phase_id: formText(f, "phase_id"), category: formText(f, "category"), priority: formText(f, "priority"),
      due_date: formText(f, "due_date") || null, assignee: formText(f, "assignee"), estimated_cost: formNumber(f, "estimated_cost"), actual_cost: formNumber(f, "actual_cost"), notes: formText(f, "notes"), dependencies: [...deps],
    };
    const status = formText(f, "status") as Task["status"];
    if (!t) { if (await run(() => api("POST", `journeys/${view.journey.id}/tasks`, { ...body, status }), "Task added")) onClose(); return; }
    // Send only what changed, so an edit here never overwrites a field Claude just updated.
    const changed: Record<string, unknown> = Object.fromEntries(Object.entries(body).filter(([k, v]) => JSON.stringify(v) !== JSON.stringify((t as Record<string, unknown>)[k])));
    const position = formNumber(f, "position");
    if (position && position !== place && body.phase_id === t.phase_id) changed.position = position;
    if (status === t.status && !Object.keys(changed).length) return onClose();
    if (await (status === t.status ? run(() => api("PATCH", `tasks/${t.id}`, changed), "Task saved") : setStatus({ id: t.id, title: body.title, state: t.state }, status, changed))) onClose();
  }

  return (
    <Dialog title={t ? "Edit task" : "Add task"} onClose={onClose} side>
      <form onSubmit={save} className="space-y-5">
        <Field label="Title"><Input name="title" required maxLength={240} defaultValue={t?.title} autoFocus={!t} /></Field>
        <Field label="Description"><Textarea name="description" maxLength={4000} defaultValue={t?.description} /></Field>
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
          <Field label="Phase"><Select name="phase_id" defaultValue={t?.phase_id ?? phase} options={view.phases.map((p) => [p.id, p.name] as const)} /></Field>
          <Field label="Status"><Select name="status" defaultValue={t?.status ?? "todo"} options={[["todo", t?.state === "blocked" ? "Not started (blocked)" : "Not started"], ["in_progress", "In progress"], ["completed", "Completed"]]} /></Field>
          <Field label="Deadline"><Input name="due_date" type="date" defaultValue={t?.due_date ?? ""} /></Field>
          <Field label="Priority"><Select name="priority" defaultValue={t?.priority ?? "medium"} options={PRIORITIES} /></Field>
          <Field label="Person responsible"><Input name="assignee" maxLength={120} defaultValue={t?.assignee} /></Field>
          <Field label="Category"><Input name="category" maxLength={80} defaultValue={t?.category} placeholder="Legal, Finance, Marketing" /></Field>
          <Field label={`Estimated cost (${view.journey.currency})`}><Input name="estimated_cost" type="number" min={0} step="0.01" inputMode="decimal" defaultValue={t?.estimated_cost ?? ""} /></Field>
          <Field label={`Actual cost (${view.journey.currency})`}><Input name="actual_cost" type="number" min={0} step="0.01" inputMode="decimal" defaultValue={t?.actual_cost ?? ""} /></Field>
          {t && siblings.length > 1 && <Field label="Position in phase"><Select name="position" defaultValue={String(place)} options={siblings.map((_, i) => [String(i + 1), `${i + 1} of ${siblings.length}`] as const)} /></Field>}
        </div>
        {linked && <p className="rounded-md bg-sunk px-3 py-2 text-xs text-soft">This task has a budget line, so the budget counts that line and ignores the two costs above.</p>}
        <fieldset>
          <legend className="mb-1.5 text-sm font-medium">Must be finished first</legend>
          {others.length ? <>
            {others.length > 8 && <Input aria-label="Find a task" placeholder="Find a task" value={find} onChange={(e) => setFind(e.target.value)} className="mb-2" />}
            <div className="max-h-44 overflow-y-auto rounded-md border border-line">
              {shown.map((x) => (
                <label key={x.id} className="flex min-h-10 cursor-pointer items-center gap-2.5 px-3 py-1.5 text-sm hover:bg-paper">
                  <input type="checkbox" className="size-4 accent-accent" checked={deps.has(x.id)} onChange={(e) => setDeps((s) => { const n = new Set(s); if (e.target.checked) n.add(x.id); else n.delete(x.id); return n; })} />
                  <StateRing state={x.state} size={15} /><span className="min-w-0">{x.title}</span>
                </label>))}
              {!shown.length && <p className="px-3 py-3 text-sm text-soft">No task matches “{find}”.</p>}
            </div></> : <p className="text-sm text-soft">Add another task first.</p>}
          {required.length > 0 && <p className="mt-2 text-xs text-soft">Holding up: {required.map((r) => r.title).join(", ")}</p>}
        </fieldset>
        <Field label="Notes" hint="Private. Never shown on share links."><Textarea name="notes" maxLength={8000} defaultValue={t?.notes} /></Field>
        <div className="sticky bottom-[-1.25rem] -mx-5 -mb-5 flex justify-between gap-2 border-t border-line bg-panel px-5 py-3.5 sm:bottom-[-1.5rem] sm:-mx-6 sm:-mb-6 sm:px-6">
          {t ? <Button kind="danger" disabled={busy} onClick={async () => {
            if (await confirm({ title: "Delete this task?", body: `“${t.title}” will be deleted.${required.length ? ` ${required.length} ${required.length === 1 ? "task" : "tasks"} will no longer wait on it.` : ""} This can't be undone.`, action: "Delete task", danger: true }) && await run(() => api("DELETE", `tasks/${t.id}`), "Task deleted")) onClose();
          }}>Delete task</Button> : <span />}
          <Button type="submit" kind="primary" disabled={busy}>{t ? "Save task" : "Add task"}</Button>
        </div>
      </form>
    </Dialog>
  );
}
