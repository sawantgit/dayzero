"use client";
import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { X } from "lucide-react";
import { Button, IconButton } from "./ui";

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

type Ask = { title: string; body: string; action: string; danger?: boolean };
type FeedbackApi = { toast: (text: string, bad?: boolean) => void; confirm: (a: Ask) => Promise<boolean> };
const Context = createContext<FeedbackApi>(null!);
export const useFeedback = () => useContext(Context);

export function Feedback({ children }: { children: ReactNode }) {
  const [note, setNote] = useState<{ text: string; bad: boolean; n: number } | null>(null);
  const [ask, setAsk] = useState<(Ask & { done: (ok: boolean) => void }) | null>(null);
  const toast = useCallback((text: string, bad = false) => setNote({ text, bad, n: Date.now() }), []);
  const confirm = useCallback((a: Ask) => new Promise<boolean>((done) => setAsk({ ...a, done })), []);
  const [value] = useState({ toast, confirm });
  useEffect(() => {
    if (!note) return;
    const t = setTimeout(() => setNote(null), note.bad ? 8000 : 3500);
    return () => clearTimeout(t);
  }, [note]);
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
      {/* A manual popover sits in the top layer, so messages stay visible above open dialogs. */}
      <Toast note={note} onClose={() => setNote(null)} />
    </Context.Provider>
  );
}

function Toast({ note, onClose }: { note: { text: string; bad: boolean; n: number } | null; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el?.showPopover) return;
    if (el.matches(":popover-open")) el.hidePopover();
    if (note) el.showPopover();
  }, [note]);
  return (
    <div ref={ref} popover="manual" role="status" aria-live="polite" className={`fixed inset-x-4 top-auto bottom-4 m-0 mx-auto w-fit max-w-[min(34rem,calc(100vw-2rem))] items-start gap-3 rounded-lg px-4 py-3 text-sm text-white open:flex ${note?.bad ? "bg-late" : "bg-ink"}`}>
      <span className="py-0.5">{note?.text}</span>
      <button type="button" aria-label="Dismiss" onClick={onClose} className="-mr-1 rounded p-1 hover:bg-white/15"><X size={16} /></button>
    </div>
  );
}

export function Dialog({ title, onClose, children, narrow, wide }: { title: string; onClose: () => void; children: ReactNode; narrow?: boolean; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { if (!ref.current?.open) ref.current?.showModal(); }, []);
  return (
    <dialog ref={ref} aria-label={title} onCancel={(e) => { if (e.target === ref.current) { e.preventDefault(); onClose(); } }}
      className={`max-h-[92dvh] w-[calc(100vw-1.5rem)] overflow-y-auto rounded-lg bg-panel p-5 sm:p-6 ${narrow ? "max-w-md" : wide ? "max-w-4xl" : "max-w-2xl"}`}>
      <div className="mb-5 flex items-start justify-between gap-4"><h2 className="pt-1.5 text-lg font-semibold">{title}</h2><IconButton label="Close" onClick={onClose} className="-mr-2"><X size={18} /></IconButton></div>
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
      toast(e instanceof Error ? e.message : "Something went wrong. Try again.", !(e instanceof ApiError && e.code === "cancelled"));
      return false;
    } finally { setBusy(false); }
  }, [router, toast]);
  return { run, busy: busy || refreshing };
}

export const formText = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
export const formNumber = (f: FormData, k: string) => { const v = formText(f, k).replace(/,/g, ""); return v === "" ? null : Number(v); };
