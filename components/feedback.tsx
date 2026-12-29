"use client";
import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { CircleAlert, CircleCheck, TriangleAlert, X } from "lucide-react";
import { Button, IconButton, cx } from "./ui";

export class ApiError extends Error {
  constructor(readonly code: string, message: string, readonly details?: unknown) { super(message); }
}
export async function api<T = unknown>(method: string, path: string, body?: unknown): Promise<T> {
  const form = body instanceof FormData;
  const res = await fetch(`/api/${path}`, { method, headers: body && !form ? { "Content-Type": "application/json" } : undefined, body: form ? body : body ? JSON.stringify(body) : undefined })
    .catch(() => { throw new ApiError("offline", "Can't reach DayZero. Check your connection and try again."); });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(data?.error?.code ?? "internal", data?.error?.message ?? (res.status === 413 ? "Files can be up to 4 MB." : "Something went wrong. Try again."), data?.error?.details);
  return data as T;
}

type Kind = "success" | "warning" | "error";
type Note = { id: number; text: string; kind: Kind };
type Ask = { title: string; body: string; action: string; danger?: boolean };
type FeedbackApi = { toast: (text: string, kind?: Kind) => void; confirm: (a: Ask) => Promise<boolean> };
const Context = createContext<FeedbackApi>(null!);
export const useFeedback = () => useContext(Context);
const LAST: Record<Kind, number> = { success: 3200, warning: 6000, error: 8000 };

export function Feedback({ children }: { children: ReactNode }) {
  const [notes, setNotes] = useState<Note[]>([]);
  const [ask, setAsk] = useState<(Ask & { done: (ok: boolean) => void }) | null>(null);
  const next = useRef(0);
  const drop = useCallback((id: number) => setNotes((l) => l.filter((n) => n.id !== id)), []);
  const toast = useCallback((text: string, kind: Kind = "success") => {
    const id = ++next.current;
    // The same message twice replaces itself instead of piling up.
    setNotes((l) => [...l.filter((n) => n.text !== text), { id, text, kind }].slice(-3));
    setTimeout(() => drop(id), LAST[kind]);
  }, [drop]);
  const confirm = useCallback((a: Ask) => new Promise<boolean>((done) => setAsk({ ...a, done })), []);
  const [value] = useState({ toast, confirm });
  const finish = (ok: boolean) => { ask?.done(ok); setAsk(null); };
  return (
    <Context.Provider value={value}>
      {children}
      {ask && (
        <Dialog title={ask.title} onClose={() => finish(false)} narrow>
          <p className="text-sm text-soft">{ask.body}</p>
          <div className="mt-6 flex justify-end gap-2">
            <Button onClick={() => finish(false)}>Cancel</Button>
            <Button kind={ask.danger ? "danger" : "primary"} onClick={() => finish(true)}>{ask.action}</Button>
          </div>
        </Dialog>
      )}
      <Toasts notes={notes} drop={drop} />
    </Context.Provider>
  );
}

const ICON = { success: <CircleCheck size={18} className="text-done-fill" />, warning: <TriangleAlert size={18} className="text-warn-fill" />, error: <CircleAlert size={18} className="text-late-fill" /> };
/** A manual popover sits in the top layer, so messages stay visible above open dialogs. */
function Toasts({ notes, drop }: { notes: Note[]; drop: (id: number) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const newest = notes.at(-1)?.id;
  useEffect(() => {
    const el = ref.current;
    if (!el?.showPopover) return;
    if (el.matches(":popover-open")) el.hidePopover();
    if (newest !== undefined) el.showPopover();
  }, [newest]);
  return (
    <div ref={ref} popover="manual" role="status" aria-live="polite" className="pointer-events-none fixed inset-x-3 top-auto bottom-20 m-0 mx-auto w-auto max-w-sm flex-col gap-2 overflow-visible bg-transparent p-0 open:flex sm:right-5 sm:bottom-5 sm:left-auto sm:mx-0 sm:w-96">
      {notes.map((n) => (
        <div key={n.id} className="pointer-events-auto flex animate-in items-start gap-3 rounded-lg bg-raised py-3 pr-2 pl-3.5 text-sm shadow-float">
          <span className="pt-0.5">{ICON[n.kind]}</span><span className="min-w-0 flex-1 py-0.5 break-words">{n.kind !== "success" && <span className="sr-only">{n.kind === "error" ? "Error: " : "Warning: "}</span>}{n.text}</span>
          <button type="button" aria-label="Dismiss" onClick={() => drop(n.id)} className="rounded p-1 text-soft hover:bg-sunk hover:text-ink"><X size={16} /></button>
        </div>
      ))}
    </div>
  );
}

/** `side` opens as a panel on the right, for editing one thing while the page stays in view. */
export function Dialog({ title, onClose, children, narrow, wide, side, bare }: { title: string; onClose: () => void; children: ReactNode; narrow?: boolean; wide?: boolean; side?: boolean; bare?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { if (!ref.current?.open) ref.current?.showModal(); }, []);
  const leave = () => {
    const el = ref.current;
    if (!el || matchMedia("(prefers-reduced-motion: reduce)").matches) return onClose();
    el.dataset.closing = ""; setTimeout(onClose, 110);
  };
  return (
    <dialog ref={ref} aria-label={title} onCancel={(e) => { if (e.target === ref.current) { e.preventDefault(); leave(); } }} onMouseDown={(e) => { if (e.target === ref.current && !side && bare) leave(); }}
      className={cx("bg-panel shadow-float", side ? "sheet m-0 ml-auto h-dvh max-h-none w-full max-w-xl overflow-y-auto sm:rounded-l-xl" : cx("dlg mx-auto w-[calc(100vw-1.5rem)] overflow-y-auto rounded-xl", bare ? "mt-[12dvh] mb-auto max-h-[70dvh] max-w-xl" : "my-auto max-h-[92dvh]", !bare && (narrow ? "max-w-md" : wide ? "max-w-4xl" : "max-w-2xl")), !bare && "p-5 sm:p-6")}>
      {!bare && <div className={cx("mb-5 flex items-start justify-between gap-4", side && "sticky -top-5 z-10 -mx-5 -mt-5 border-b border-line bg-panel px-5 py-3 sm:-top-6 sm:-mx-6 sm:-mt-6 sm:px-6")}><h2 className="pt-1.5 text-lg font-semibold">{title}</h2><IconButton label="Close" side="bottom" data-end onClick={leave} className="-mr-2"><X size={18} /></IconButton></div>}
      {children}
    </dialog>
  );
}

/** Runs a change, reports the result and reloads the page data. Resolves false if it failed. */
export function useAction() {
  const router = useRouter();
  const { toast } = useFeedback();
  const [busy, setBusy] = useState(false);
  const [refreshing, start] = useTransition();
  const run = useCallback(async (fn: () => Promise<unknown>, done?: string): Promise<boolean> => {
    setBusy(true);
    try {
      await fn();
      if (done) toast(done);
      start(() => router.refresh());
      return true;
    } catch (e) {
      // Backing out of a confirmation is a choice, not a failure.
      const cancelled = e instanceof ApiError && e.code === "cancelled";
      toast(e instanceof Error ? e.message : "Something went wrong. Try again.", cancelled ? "warning" : "error");
      return false;
    } finally { setBusy(false); }
  }, [router, toast]);
  return { run, busy: busy || refreshing };
}

export const formText = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
export const formNumber = (f: FormData, k: string) => { const v = formText(f, k).replace(/,/g, ""); return v === "" ? null : Number(v); };
