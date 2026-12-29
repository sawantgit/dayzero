import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import type { TaskState } from "@/lib/domain/graph";

const cx = (...c: (string | false | undefined)[]) => c.filter(Boolean).join(" ");

const BTN = "inline-flex min-h-10 items-center justify-center gap-2 rounded-md px-4 text-sm font-medium transition-colors disabled:opacity-55";
const KIND = {
  primary: "bg-violet text-white hover:bg-violet-deep",
  plain: "border border-[#b9b5aa] bg-panel hover:bg-sunk",
  quiet: "text-soft hover:bg-sunk hover:text-ink",
  danger: "border border-late/40 bg-panel text-late hover:bg-late-wash",
};
type Kind = keyof typeof KIND;
export const Button = ({ kind = "plain", className, ...p }: ComponentProps<"button"> & { kind?: Kind }) => <button type="button" {...p} className={cx(BTN, KIND[kind], className)} />;
export const ButtonLink = ({ kind = "plain", className, ...p }: ComponentProps<typeof Link> & { kind?: Kind }) => <Link {...p} className={cx(BTN, KIND[kind], className as string)} />;
export const IconButton = ({ label, className, ...p }: ComponentProps<"button"> & { label: string }) => (
  <button type="button" aria-label={label} title={label} {...p} className={cx("inline-flex size-9 shrink-0 items-center justify-center rounded-md text-soft transition-colors hover:bg-sunk hover:text-ink disabled:opacity-35", className)} />
);

export function Field({ label, hint, className, children }: { label: string; hint?: string; className?: string; children: ReactNode }) {
  return (
    <label className={cx("block", className)}>
      <span className="mb-1.5 block text-sm font-medium">{label}</span>
      {children}
      {hint && <span className="mt-1.5 block text-xs text-soft">{hint}</span>}
    </label>
  );
}
export const Input = ({ className, ...p }: ComponentProps<"input">) => <input {...p} className={cx("field", className)} />;
export const Textarea = ({ className, ...p }: ComponentProps<"textarea">) => <textarea rows={3} {...p} className={cx("field", className)} />;
export function Select({ options, className, ...p }: ComponentProps<"select"> & { options: readonly (readonly [string, string])[] }) {
  return <select {...p} className={cx("field", className)}>{options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>;
}

export function Wordmark({ className }: { className?: string }) {
  return (
    <span className={cx("inline-flex items-center gap-2 text-[17px] font-semibold tracking-[-0.03em]", className)}>
      <svg viewBox="0 0 28 16" className="h-4 w-7" aria-hidden><path d="M1 8h10" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" /><circle cx="19" cy="8" r="6" fill="none" stroke="#4a26e8" strokeWidth="3" /></svg>
      DayZero
    </span>
  );
}

export const STATE_LABEL: Record<TaskState, string> = { blocked: "Blocked", ready: "Ready", in_progress: "In progress", completed: "Completed" };
/** The zero, filling up. Shape carries the meaning so colour is never the only signal. */
export function StateRing({ state, size = 18 }: { state: TaskState; size?: number }) {
  return (
    <svg viewBox="0 0 20 20" width={size} height={size} aria-hidden className="shrink-0">
      {state === "completed" ? (
        <><circle cx="10" cy="10" r="9" fill="#1d7a4b" /><path d="m6 10.3 2.7 2.7L14 7.5" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></>
      ) : state === "in_progress" ? (
        <><circle cx="10" cy="10" r="8" fill="none" stroke="#4a26e8" strokeWidth="2" /><path d="M10 4.6a5.4 5.4 0 0 1 0 10.8z" fill="#4a26e8" /></>
      ) : state === "ready" ? (
        <circle cx="10" cy="10" r="8" fill="#fff" stroke="#4a26e8" strokeWidth="2" />
      ) : (
        <circle cx="10" cy="10" r="8" fill="none" stroke="#85808d" strokeWidth="2" strokeDasharray="3 3.28" />
      )}
    </svg>
  );
}

export function Meter({ percent, tone = "violet", label }: { percent: number; tone?: "violet" | "done" | "late"; label: string }) {
  const bg = { violet: "bg-violet", done: "bg-done", late: "bg-late" }[tone];
  return (
    <div role="progressbar" aria-label={label} aria-valuenow={Math.round(percent)} aria-valuemin={0} aria-valuemax={100} className="h-1.5 overflow-hidden rounded-full bg-sunk">
      <div className={cx("h-full rounded-full transition-[width] duration-300", bg)} style={{ width: `${Math.min(100, Math.max(0, percent))}%` }} />
    </div>
  );
}

export function Empty({ title, children, action }: { title: string; children: ReactNode; action?: ReactNode }) {
  return (
    <div className="border-y border-line py-10">
      <h3 className="text-base font-semibold">{title}</h3>
      <p className="mt-1.5 max-w-[56ch] text-sm text-soft">{children}</p>
      {action && <div className="mt-4 flex flex-wrap gap-2">{action}</div>}
    </div>
  );
}
export function PageHead({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <header className="mb-7 flex flex-wrap items-end justify-between gap-4">
      <div><h1 className="text-2xl font-semibold">{title}</h1>{children && <p className="mt-1.5 max-w-[60ch] text-sm text-soft">{children}</p>}</div>
      {action}
    </header>
  );
}
