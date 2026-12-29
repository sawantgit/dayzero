"use client";
import { useState } from "react";
import { Pencil, Plus } from "lucide-react";
import type { BudgetItem, JourneyView } from "@/lib/services/journeys";
import { budgetByCategory } from "@/lib/domain/metrics";
import { money } from "@/lib/domain/money";
import { Dialog, api, formNumber, formText, useFeedback } from "../feedback";
import { MenuItem, Popover } from "../popover";
import { Button, Empty, Field, IconButton, Input, Select, Tag, cx } from "../ui";
import { useJourney } from "./journey-context";

const PAYMENT = [["unpaid", "Unpaid"], ["partially_paid", "Partly paid"], ["paid", "Paid"]] as const;
const payTone = (s: string) => (s === "paid" ? "done" : s === "partially_paid" ? "warn" : "plain") as "done" | "warn" | "plain";
const CATEGORIES = ["Premises", "Equipment", "Stock", "Legal", "Marketing", "People", "Technology", "Insurance", "Reserve"];
type B = JourneyView["budget"];

/** The whole budget as one bar: spent, still to pay, and not committed to anything. */
export function BudgetBar({ b, currency, legend }: { b: Pick<B, "budget" | "actual" | "pending" | "estimated">; currency: string; legend?: boolean }) {
  const committed = b.actual + b.pending, whole = Math.max(b.budget ?? 0, committed, 1), free = Math.max(0, (b.budget ?? 0) - committed), over = b.budget !== null && committed > b.budget;
  const parts = [["Spent", b.actual, "bg-accent"], ["Still to pay", b.pending, "bg-accent-dim"], ["Uncommitted", free, "bg-line"]] as const;
  return (
    <div>
      <div className="relative flex h-3 gap-0.5" role="img" aria-label={parts.map(([l, n]) => `${l} ${money(n, currency)}`).join(", ")}>
        {parts.map(([l, n, c]) => n > 0 && <span key={l} data-tip={`${l}: ${money(n, currency)}`} className={cx("h-full min-w-1 rounded-[3px] transition-[flex-grow] duration-500 first:rounded-l-full last:rounded-r-full", c)} style={{ flexGrow: n / whole, flexBasis: 0 }} />)}
        {!committed && !free && <span className="h-full flex-1 rounded-full bg-line" />}
      </div>
      {over && <p className="mt-2 text-sm font-medium text-late">Spending and planned payments are {money(committed - b.budget!, currency)} over the budget.</p>}
      {legend && <ul className="num mt-3 flex flex-wrap gap-x-6 gap-y-1.5 text-sm">{parts.map(([l, n, c]) => <li key={l} className="flex items-center gap-2"><span aria-hidden className={cx("size-2.5 rounded-[3px]", c)} /><span className="text-soft">{l}</span><span className="font-medium">{money(n, currency)}</span></li>)}</ul>}
    </div>
  );
}

export function BudgetFigures({ b, currency }: { b: B; currency: string }) {
  const m = (n: number | null) => money(n, currency);
  const rows: [string, string, string, boolean?][] = [
    ["Budget", m(b.budget), b.unallocated === null ? "Set it under Edit journey" : b.unallocated < 0 ? `Estimates are ${m(-b.unallocated)} over` : `${m(b.unallocated)} more than estimates`, b.unallocated !== null && b.unallocated < 0],
    ["Estimated", m(b.estimated), b.planned_percent === null ? "All planned expenses" : `${b.planned_percent}% of the budget`],
    ["Spent", m(b.actual), b.utilisation_percent === null ? "All recorded payments" : `${b.utilisation_percent}% of the budget`],
    ["Remaining", b.remaining === null ? "Not set" : m(b.remaining), "Budget minus spent", b.remaining !== null && b.remaining < 0],
    ["Variance", b.variance === 0 ? m(0) : `${m(Math.abs(b.variance))} ${b.variance > 0 ? "under" : "over"}`, "Estimate against actual, where recorded", b.variance < 0],
    ["Pending", m(b.pending), `${b.pending_count} ${b.pending_count === 1 ? "expense" : "expenses"} not fully paid`],
  ];
  return (
    <div className="surface p-5 sm:p-6">
      <BudgetBar b={b} currency={currency} legend />
      <dl className="num mt-6 grid grid-cols-2 gap-x-6 gap-y-5 border-t border-line pt-5 sm:grid-cols-3">{rows.map(([k, v, note, bad]) => <div key={k}><dt className="text-sm text-soft">{k}</dt><dd className={cx("mt-0.5 text-xl font-bold tracking-tight", bad && "text-late")}>{v}</dd><dd className={cx("mt-0.5 text-xs", bad ? "text-late" : "text-soft")}>{note}</dd></div>)}</dl>
    </div>
  );
}

function Categories({ view }: { view: JourneyView }) {
  const rows = budgetByCategory(view.budget_items, view.tasks), cur = view.journey.currency, max = Math.max(1, ...rows.map((r) => Math.max(r.estimated, r.actual)));
  if (rows.length < 2) return null;
  return (
    <section aria-labelledby="b-cat" className="mt-10">
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-3"><h2 id="b-cat" className="text-lg font-semibold">By category</h2><p className="flex gap-4 text-xs text-soft"><span className="flex items-center gap-1.5"><span aria-hidden className="size-2.5 rounded-[3px] bg-accent" />Spent</span><span className="flex items-center gap-1.5"><span aria-hidden className="size-2.5 rounded-[3px] bg-accent-dim" />Estimated</span></p></div>
      <ul className="space-y-1">{rows.map((r) => (
        <li key={r.category} className="group grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1.5 rounded-md py-1.5 text-sm sm:grid-cols-[10rem_minmax(0,1fr)_13rem]">
          <span className="truncate">{r.category}</span>
          <span className="relative order-last col-span-2 h-3 sm:order-none sm:col-span-1" data-tip={`${r.count} ${r.count === 1 ? "expense" : "expenses"}, ${r.estimated ? Math.round((r.actual / r.estimated) * 100) : 100}% of the estimate spent`}>
            <span className="absolute inset-y-0 left-0 rounded-[3px] bg-accent-dim transition-[width] duration-500" style={{ width: `${(r.estimated / max) * 100}%` }} /><span className={cx("absolute inset-y-0 left-0 rounded-[3px] transition-[width] duration-500", r.actual > r.estimated ? "bg-late-fill" : "bg-accent")} style={{ width: `${(r.actual / max) * 100}%` }} /></span>
          <span className="num text-right text-xs text-soft"><span className="font-medium text-ink">{money(r.actual, cur)}</span> of {money(r.estimated, cur)}</span>
        </li>))}</ul>
    </section>
  );
}

/** A figure that becomes a field when selected. Enter or leaving it saves, Escape keeps the old amount. */
function EditMoney({ value, label, currency, empty, save }: { value: number | null; label: string; currency: string; empty: string; save: (n: number | null) => void }) {
  const [on, setOn] = useState(false);
  if (on) return <input autoFocus type="number" min={0} step="0.01" inputMode="decimal" aria-label={label} defaultValue={value ?? ""} onFocus={(e) => e.currentTarget.select()} className="field num !min-h-8 !w-28 !px-2 !py-1 text-right"
    onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); if (e.key === "Escape") { e.currentTarget.value = String(value ?? ""); e.currentTarget.blur(); } }}
    onBlur={(e) => { setOn(false); const n = e.currentTarget.value === "" ? null : Number(e.currentTarget.value); if (n !== value) save(n); }} />;
  return <button type="button" aria-label={`${label}: ${value === null ? empty : money(value, currency)}. Change`} onClick={() => setOn(true)} className="num -mx-2 min-h-8 rounded-md px-2 transition-colors hover:bg-sunk">{value === null ? <span className="text-soft">{empty}</span> : money(value, currency)}</button>;
}

export function BudgetTab() {
  const { view, act, openTask } = useJourney();
  const { confirm } = useFeedback();
  const [edit, setEdit] = useState<BudgetItem | "new" | null>(null), [busy, setBusy] = useState(false);
  const cur = view.journey.currency, itemised = new Set(view.budget_items.map((i) => i.task_id));
  const taskCosts = view.tasks.filter((t) => !itemised.has(t.id) && (t.estimated_cost !== null || t.actual_cost !== null));
  const item = edit && edit !== "new" ? edit : undefined;
  const patch = (i: BudgetItem, body: object) => act(() => api("PATCH", `budget/${i.id}`, body));
  const diff = (est: number, a: number | null) => (a === null || a === est ? null : <span className={cx("block text-xs", a > est ? "text-late" : "text-done")}>{money(Math.abs(a - est), cur)} {a > est ? "over" : "under"}</span>);
  const run = async (fn: () => Promise<unknown>, done: string) => { setBusy(true); const ok = await act(fn, done); setBusy(false); return ok; };
  const GRID = "sm:grid sm:grid-cols-[minmax(0,1fr)_8rem_8rem_8rem_6.5rem_2.25rem] sm:items-center sm:gap-x-4";
  const lab = "text-xs text-soft sm:hidden";

  return (
    <>
      <BudgetFigures b={view.budget} currency={cur} />
      <Categories view={view} />
      <div className="mt-11 mb-4 flex items-center justify-between gap-4"><h2 className="text-lg font-semibold">Expenses</h2><Button onClick={() => setEdit("new")}><Plus size={16} aria-hidden />Add expense</Button></div>
      {!view.budget_items.length && !taskCosts.length ? <Empty title="No expenses yet" action={<Button kind="primary" onClick={() => setEdit("new")}>Add the first expense</Button>}>Add what you expect to pay, then record what you actually paid. Every total above updates by itself.</Empty> : (
        <div className="surface text-sm">
          <div className={cx("hidden border-b border-line px-4 py-2.5 text-xs text-soft", GRID)} aria-hidden><span>Expense</span><span>Vendor</span><span className="text-right">Estimated</span><span className="text-right">Actual</span><span>Payment</span><span /></div>
          <ul className="divide-y divide-line">
            {view.budget_items.map((i) => {
              const name = i.description || i.category;
              return (
                <li key={i.id} className={cx("grid grid-cols-2 gap-x-4 gap-y-3 px-4 py-3 transition-colors hover:bg-paper", GRID)}>
                  <button type="button" onClick={() => setEdit(i)} className="col-span-2 min-w-0 text-left hover:text-accent-text sm:col-span-1"><span className="font-medium">{name}</span>{i.description && <span className="block text-xs text-soft">{i.category}<span className="sm:hidden">{i.vendor && `, ${i.vendor}`}</span></span>}</button>
                  <span className="hidden truncate text-soft sm:block">{i.vendor || "Not chosen"}</span>
                  <span className="sm:text-right"><span className={lab}>Estimated</span><span className="block"><EditMoney value={i.estimated_amount} label={`Estimated amount for ${name}`} currency={cur} empty="Not set" save={(n) => patch(i, { estimated_amount: n ?? 0 })} /></span></span>
                  <span className="sm:text-right"><span className={lab}>Actual</span><span className="block"><EditMoney value={i.actual_amount} label={`Actual amount for ${name}`} currency={cur} empty="Record" save={(n) => patch(i, { actual_amount: n })} /></span>{i.payment_status === "paid" && diff(i.estimated_amount, i.actual_amount)}</span>
                  <span><Popover aria-label={`Payment for ${name}: ${PAYMENT.find(([p]) => p === i.payment_status)![1]}`} className="rounded-sm" button={<Tag tone={payTone(i.payment_status)}>{PAYMENT.find(([p]) => p === i.payment_status)![1]}</Tag>}>
                    {(close) => PAYMENT.map(([v, l]) => <MenuItem key={v} checked={v === i.payment_status} onClick={() => { close(); if (v !== i.payment_status) void patch(i, { payment_status: v }); }}>{l}</MenuItem>)}</Popover></span>
                  <span className="justify-self-end"><IconButton label={`Edit ${name}`} data-end="" onClick={() => setEdit(i)} className="!size-8"><Pencil size={14} /></IconButton></span>
                </li>);
            })}
            {taskCosts.map((t) => (
              <li key={t.id} className={cx("grid grid-cols-2 gap-x-4 gap-y-3 px-4 py-3 transition-colors hover:bg-paper", GRID)}>
                <button type="button" onClick={() => openTask({ id: t.id })} className="col-span-2 min-w-0 text-left hover:text-accent-text sm:col-span-1"><span className="font-medium">{t.title}</span><span className="block text-xs text-soft">Cost set on the task</span></button><span className="hidden text-soft sm:block">None</span>
                <span className="num sm:text-right"><span className={lab}>Estimated</span><span className="block">{money(t.estimated_cost, cur)}</span></span><span className="num sm:text-right"><span className={lab}>Actual</span><span className="block">{t.actual_cost === null ? <span className="text-soft">Not recorded</span> : money(t.actual_cost, cur)}</span></span>
                <span><Tag tone={t.actual_cost === null ? "plain" : "done"}>{t.actual_cost === null ? "Unpaid" : "Paid"}</Tag></span><span className="hidden sm:block" />
              </li>))}
          </ul>
        </div>
      )}
      {edit && (
        <Dialog title={item ? "Edit expense" : "Add expense"} onClose={() => setEdit(null)} side>
          <form className="space-y-5" onSubmit={async (e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            const body = { category: formText(f, "category"), description: formText(f, "description"), estimated_amount: formNumber(f, "estimated_amount") ?? 0, actual_amount: formNumber(f, "actual_amount"), payment_status: formText(f, "payment_status"), vendor: formText(f, "vendor"), task_id: formText(f, "task_id") || null };
            if (await run(() => (item ? api("PATCH", `budget/${item.id}`, body) : api("POST", `journeys/${view.journey.id}/budget`, body)), item ? "Expense saved" : "Expense added")) setEdit(null);
          }}>
            <Field label="Description"><Input name="description" maxLength={400} defaultValue={item?.description} placeholder="Two-group coffee machine" autoFocus={!item} /></Field>
            <div className="grid gap-5 sm:grid-cols-2">
              <Field label="Category"><Input name="category" required maxLength={80} list="budget-categories" defaultValue={item?.category} /></Field>
              <Field label="Vendor"><Input name="vendor" maxLength={160} defaultValue={item?.vendor} /></Field>
              <Field label={`Estimated amount (${cur})`}><Input name="estimated_amount" type="number" min={0} step="0.01" inputMode="decimal" required defaultValue={item?.estimated_amount} /></Field>
              <Field label={`Actual amount (${cur})`} hint="What you have paid so far."><Input name="actual_amount" type="number" min={0} step="0.01" inputMode="decimal" defaultValue={item?.actual_amount ?? ""} /></Field>
              <Field label="Payment"><Select name="payment_status" defaultValue={item?.payment_status} options={PAYMENT} /></Field>
              <Field label="Related task"><Select name="task_id" defaultValue={item?.task_id ?? ""} options={[["", "None"], ...view.tasks.map((t) => [t.id, t.title] as const)]} /></Field>
            </div>
            <datalist id="budget-categories">{CATEGORIES.map((c) => <option key={c} value={c} />)}</datalist>
            <div className="flex justify-between border-t border-line pt-5">
              {item ? <Button kind="danger" disabled={busy} onClick={async () => { if (await confirm({ title: "Delete this expense?", body: "It will be removed from the budget totals. This can't be undone.", action: "Delete expense", danger: true }) && await run(() => api("DELETE", `budget/${item.id}`), "Expense deleted")) setEdit(null); }}>Delete expense</Button> : <span />}
              <Button type="submit" kind="primary" disabled={busy}>{item ? "Save expense" : "Add expense"}</Button>
            </div>
          </form>
        </Dialog>
      )}
    </>
  );
}
