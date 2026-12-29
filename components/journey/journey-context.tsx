"use client";
import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, useTransition, type ReactNode } from "react";
import type { JourneyView, Task } from "@/lib/services/journeys";
import { taskState } from "@/lib/domain/graph";
import { budgetSummary, progressSummary } from "@/lib/domain/metrics";
import { ApiError, api, useFeedback } from "../feedback";

type Fields = Partial<Pick<Task, "title" | "status" | "priority" | "due_date" | "assignee" | "notes">>;
type Patch = { key: number; id: string; fields: Fields; saved: boolean };
type Save = "idle" | "saving" | "saved";
type J = {
  view: JourneyView; save: Save; fresh: Set<string>;
  /** Runs any change with the saving indicator, then reloads. Resolves false if it failed. */
  act: (fn: () => Promise<unknown>, done?: string) => Promise<boolean>;
  /** Shows the change at once and puts it back if the server refuses. */
  patchTask: (t: Task, fields: Fields) => Promise<boolean>;
  setStatus: (t: Pick<Task, "id" | "title" | "state">, status: Task["status"], extra?: object) => Promise<boolean>;
  openTask: (t: { id?: string; phase?: string }) => void;
};
const Ctx = createContext<J>(null!);
export const useJourney = () => useContext(Ctx);

/** The same rules the server uses, applied to a change that is still being saved. */
function withPatches(view: JourneyView, patches: Patch[]): JourneyView {
  if (!patches.length) return view;
  const raw = view.tasks.map((t) => Object.assign({}, t, ...patches.filter((p) => p.id === t.id).map((p) => p.fields)) as Task);
  const status = new Map(raw.map((t) => [t.id, t.status]));
  const tasks = raw.map((t) => ({ ...t, state: taskState(t.status, t.dependencies.map((d) => status.get(d)!)) }));
  return { ...view, tasks, progress: progressSummary(view.phases, tasks, view.today), budget: budgetSummary(view.journey.budget, view.budget_items, tasks) };
}

export function JourneyProvider({ view: server, openTask, children }: { view: JourneyView; openTask: J["openTask"]; children: ReactNode }) {
  const router = useRouter(), { toast, confirm } = useFeedback();
  const [patches, setPatches] = useState<Patch[]>([]);
  const [pending, setPending] = useState(0), [justSaved, setJustSaved] = useState(false);
  const [refreshing, start] = useTransition();
  const [fresh, setFresh] = useState<Set<string>>(new Set());
  const key = useRef(0), timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const view = useMemo(() => withPatches(server, patches), [server, patches]);
  // A saved change is dropped only once the reloaded page carries it, so nothing flickers back.
  useEffect(() => { if (!refreshing) setPatches((l) => (l.some((p) => p.saved) ? l.filter((p) => !p.saved) : l)); }, [refreshing, server]);
  useEffect(() => () => clearTimeout(timer.current), []);

  const act = useCallback(async (fn: () => Promise<unknown>, done?: string) => {
    setPending((n) => n + 1); clearTimeout(timer.current); setJustSaved(false);
    try {
      await fn();
      if (done) toast(done);
      setJustSaved(true); timer.current = setTimeout(() => setJustSaved(false), 2200);
      start(() => router.refresh());
      return true;
    } catch (e) {
      toast(e instanceof Error ? e.message : "Something went wrong. Try again.", e instanceof ApiError && e.code === "cancelled" ? "warning" : "error");
      return false;
    } finally { setPending((n) => n - 1); }
  }, [router, toast]);

  const optimistic = useCallback(async (id: string, fields: Fields, body: object) => {
    const k = ++key.current;
    setPatches((l) => [...l, { key: k, id, fields, saved: false }]);
    const ok = await act(async () => { await api("PATCH", `tasks/${id}`, body); setPatches((l) => l.map((p) => (p.key === k ? { ...p, saved: true } : p))); });
    if (!ok) setPatches((l) => l.filter((p) => p.key !== k));
    return ok;
  }, [act]);
  const patchTask = useCallback<J["patchTask"]>((t, fields) => optimistic(t.id, fields, fields), [optimistic]);

  const setStatus = useCallback<J["setStatus"]>(async (t, status, extra = {}) => {
    const body = { ...extra, status };
    if (status === "completed") setFresh((s) => new Set(s).add(t.id));
    if (!(status === "completed" && t.state === "blocked")) return optimistic(t.id, { ...extra, status }, body);
    // A blocked task is not safe to show as done early: the person has to confirm first.
    return act(async () => {
      try { await api("PATCH", `tasks/${t.id}`, body); } catch (e) {
        if (!(e instanceof ApiError) || e.code !== "dependencies_incomplete") throw e;
        const open = (e.details as { incomplete_dependencies: { title: string }[] }).incomplete_dependencies.map((d) => `“${d.title}”`).join(", ");
        if (await confirm({ title: "Complete this out of order?", body: `“${t.title}” depends on ${open}, which ${open.includes("”, “") ? "are" : "is"} not finished.`, action: "Complete anyway" })) await api("PATCH", `tasks/${t.id}?confirm=1`, body);
        else throw new ApiError("cancelled", "Task left as it was.");
      }
    });
  }, [act, confirm, optimistic]);

  // Say so when a phase is finished, whoever finished it.
  const before = useRef<Map<string, boolean> | null>(null);
  useEffect(() => {
    const now = new Map(view.progress.phases.map((p) => [p.id, p.total > 0 && p.completed === p.total]));
    if (before.current) for (const p of view.progress.phases) if (now.get(p.id) && before.current.get(p.id) === false) {
      const n = [...now.values()].filter(Boolean).length;
      toast(view.progress.completion_percent === 100 ? "Every task is complete. You're ready." : `Milestone reached: ${p.name}. ${n} of ${now.size} done.`);
    }
    before.current = now;
  }, [view, toast]);

  const save: Save = pending ? "saving" : justSaved ? "saved" : "idle";
  const value = useMemo(() => ({ view, save, fresh, act, patchTask, setStatus, openTask }), [view, save, fresh, act, patchTask, setStatus, openTask]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
