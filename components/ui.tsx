import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import type { TaskState } from "@/lib/domain/graph";

export const cx = (...c: (string | false | undefined | null)[]) => c.filter(Boolean).join(" ");

const BTN = "group/btn inline-flex min-h-10 items-center justify-center gap-2 rounded-md px-4 text-sm font-medium transition-[background-color,border-color,color,transform] duration-150 active:scale-[0.98] disabled:opacity-55 disabled:active:scale-100";
const KIND = {
  primary: "bg-accent text-white hover:bg-accent-hover",
  plain: "border border-edge bg-panel hover:border-soft hover:bg-sunk",
  quiet: "text-soft hover:bg-sunk hover:text-ink",
  danger: "border border-late-fill/45 bg-panel text-late hover:bg-late-wash",
};
type Kind = keyof typeof KIND;
export const buttonClass = (kind: Kind = "plain", className?: string) => cx(BTN, KIND[kind], className);
export const Button = ({ kind = "plain", className, ...p }: ComponentProps<"button"> & { kind?: Kind }) => <button type="button" {...p} className={cx(BTN, KIND[kind], className)} />;
export const ButtonLink = ({ kind = "plain", className, ...p }: ComponentProps<typeof Link> & { kind?: Kind }) => <Link {...p} className={cx(BTN, KIND[kind], className as string)} />;
export const ICON_BTN = "inline-flex size-9 shrink-0 items-center justify-center rounded-md text-soft transition-colors hover:bg-sunk hover:text-ink disabled:opacity-35";
export const IconButton = ({ label, className, side, ...p }: ComponentProps<"button"> & { label: string; side?: "bottom" | "right" }) => (
  <button type="button" aria-label={label} data-tip={label} data-side={side} {...p} className={cx(ICON_BTN, className)} />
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
export function Switch({ checked, onChange, label, note, className }: { checked: boolean; onChange: (on: boolean) => void; label: string; note?: string; className?: string }) {
  return (
    <button type="button" role="switch" aria-checked={checked} onClick={() => onChange(!checked)} className={cx("group/sw flex items-center gap-3 text-left text-sm", className)}>
      <span className="min-w-0 flex-1"><span className={note ? "font-medium" : ""}>{label}</span>{note && <span className="block text-soft">{note}</span>}</span>
      <span aria-hidden className={cx("relative h-5 w-9 shrink-0 rounded-full transition-colors duration-200", checked ? "bg-accent" : "bg-edge group-hover/sw:bg-soft")}>
        <span className={cx("absolute top-0.5 left-0.5 size-4 rounded-full bg-white shadow-sm transition-transform duration-200 ease-out", checked && "translate-x-4")} />
      </span>
    </button>
  );
}
export function Segmented<T extends string>({ label, value, options, onChange, className }: { label: string; value: T; options: readonly (readonly [T, ReactNode])[]; onChange: (v: T) => void; className?: string }) {
  return (
    <div role="group" aria-label={label} className={cx("inline-flex rounded-md bg-sunk p-0.5", className)}>
      {options.map(([v, l]) => (
        <button key={v} type="button" aria-pressed={value === v} onClick={() => onChange(v)}
          className={cx("inline-flex min-h-9 items-center gap-1.5 rounded-[6px] px-3 text-sm whitespace-nowrap transition-colors", value === v ? "bg-raised font-medium shadow-sm dark:bg-edge/75" : "text-soft hover:text-ink")}>{l}</button>
      ))}
    </div>
  );
}

/** The zero: the last letter of the name, and the shape every status and percentage is drawn with. */
export const Zero = ({ className }: { className?: string }) => <svg viewBox="0 0 20 20" className={className} aria-hidden><circle cx="10" cy="10" r="7.4" fill="none" stroke="var(--color-accent)" strokeWidth="4.2" /></svg>;
export function Wordmark({ className, mini }: { className?: string; mini?: boolean }) {
  return (
    <span role="img" aria-label="DayZero" className={cx("inline-flex items-baseline text-[21px] leading-none font-bold tracking-[-0.055em]", className)}>
      <span aria-hidden className={mini ? "mini:hidden" : undefined}>dayzer</span><Zero className="ml-[0.05em] size-[0.62em] self-end mb-[0.075em]" />
    </span>
  );
}

export function ProgressRing({ percent, size = 40, stroke = 4, tone, label, children, className }: { percent: number; size?: number; stroke?: number; tone?: "accent" | "done" | "late"; label?: string; children?: ReactNode; className?: string }) {
  const r = (size - stroke) / 2, c = 2 * Math.PI * r, p = Math.min(100, Math.max(0, percent));
  const colour = { accent: "var(--color-accent)", done: "var(--color-done-fill)", late: "var(--color-late-fill)" }[tone ?? (p === 100 ? "done" : "accent")];
  return (
    <span className={cx("relative inline-flex shrink-0 items-center justify-center", className)} style={{ width: size, height: size }} {...(label ? { role: "progressbar", "aria-label": label, "aria-valuenow": Math.round(p), "aria-valuemin": 0, "aria-valuemax": 100 } : { "aria-hidden": true })}>
      <svg width={size} height={size} className="absolute inset-0 -rotate-90" aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--color-line)" strokeWidth={stroke} />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={colour} strokeWidth={stroke} strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - p / 100)} opacity={p ? 1 : 0} style={{ transition: "stroke-dashoffset 600ms cubic-bezier(.2,.8,.2,1), stroke 300ms" }} />
      </svg>
      <span className="relative">{children}</span>
    </span>
  );
}

export const STATE_LABEL: Record<TaskState, string> = { blocked: "Blocked", ready: "Ready", in_progress: "In progress", completed: "Completed" };
/** The zero, filling up. Shape carries the meaning so colour is never the only signal. */
export function StateRing({ state, size = 18, animate }: { state: TaskState; size?: number; animate?: boolean }) {
  return (
    <svg viewBox="0 0 20 20" width={size} height={size} aria-hidden className={cx("shrink-0", animate && state === "completed" && "animate-pop")}>
      {state === "completed" ? (
        <><circle cx="10" cy="10" r="9" fill="var(--color-done-fill)" /><path className={animate ? "check-draw" : undefined} d="m6 10.3 2.7 2.7L14 7.5" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></>
      ) : state === "in_progress" ? (
        <><circle cx="10" cy="10" r="8" fill="none" stroke="var(--color-accent)" strokeWidth="2" /><path d="M10 4.6a5.4 5.4 0 0 1 0 10.8z" fill="var(--color-accent)" /></>
      ) : state === "ready" ? (
        <circle cx="10" cy="10" r="8" fill="var(--color-panel)" stroke="var(--color-accent)" strokeWidth="2" />
      ) : (
        <circle cx="10" cy="10" r="8" fill="none" stroke="var(--color-soft)" strokeWidth="1.8" strokeDasharray="3 3.28" />
      )}
    </svg>
  );
}

export function Meter({ percent, tone = "accent", label }: { percent: number; tone?: "accent" | "done" | "late"; label: string }) {
  const bg = { accent: "bg-accent", done: "bg-done-fill", late: "bg-late-fill" }[tone];
  return (
    <div role="progressbar" aria-label={label} aria-valuenow={Math.round(percent)} aria-valuemin={0} aria-valuemax={100} className="h-1.5 overflow-hidden rounded-full bg-line">
      <div className={cx("h-full rounded-full transition-[width] duration-500 ease-out", bg)} style={{ width: `${Math.min(100, Math.max(0, percent))}%` }} />
    </div>
  );
}
const TAG = { plain: "bg-sunk text-soft", accent: "bg-accent-wash text-accent-text", done: "bg-done-wash text-done", warn: "bg-warn-wash text-warn", late: "bg-late-wash text-late" };
export const Tag = ({ tone = "plain", className, children }: { tone?: keyof typeof TAG; className?: string; children: ReactNode }) => <span className={cx("inline-flex items-center gap-1 rounded-sm px-1.5 py-0.5 text-xs font-medium whitespace-nowrap", TAG[tone], className)}>{children}</span>;

export function Empty({ title, children, action, className }: { title: string; children: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={cx("surface flex flex-col items-start gap-5 px-6 py-9 sm:flex-row sm:items-center sm:gap-7 sm:px-9", className)}>
      <svg viewBox="0 0 64 64" className="size-14 shrink-0" aria-hidden><circle cx="32" cy="32" r="26" fill="none" stroke="var(--color-line)" strokeWidth="8" /><path d="M32 6a26 26 0 0 1 26 26" fill="none" stroke="var(--color-accent)" strokeWidth="8" strokeLinecap="round" /></svg>
      <div><h3 className="text-lg font-semibold">{title}</h3><p className="mt-1.5 max-w-[56ch] text-sm text-soft">{children}</p>{action && <div className="mt-4 flex flex-wrap gap-2">{action}</div>}</div>
    </div>
  );
}
export function PageHead({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <header className="mb-8 flex flex-wrap items-end justify-between gap-4">
      <div><h1 className="text-[1.75rem] font-bold tracking-[-0.035em] sm:text-3xl">{title}</h1>{children && <p className="mt-2 max-w-[60ch] text-soft">{children}</p>}</div>
      {action}
    </header>
  );
}
