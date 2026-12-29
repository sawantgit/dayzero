"use client";
import { useState } from "react";
import { Plus } from "lucide-react";
import type { BudgetItem, JourneyView } from "@/lib/services/journeys";
import { money } from "@/lib/domain/money";
import { Dialog, api, formNumber, formText, useAction, useFeedback } from "../feedback";
import { Button, Empty, Field, Input, Meter, Select } from "../ui";

const PAYMENT = [["unpaid", "Unpaid"], ["partially_paid", "Partly paid"], ["paid", "Paid"]] as const;
const CATEGORIES = ["Premises", "Equipment", "Stock", "Legal", "Marketing", "People", "Technology", "Insurance", "Reserve"];

export function BudgetFigures({ b, currency }: { b: JourneyView["budget"]; currency: string }) {
  const m = (n: number | null) => money(n, currency);
  const rows: [string, string, string, boolean?][] = [
    ["Budget", m(b.budget), b.unallocated === null ? "Set it with Edit" : b.unallocated < 0 ? `Estimates are ${m(-b.unallocated)} over` : `${m(b.unallocated)} not yet planned`, b.unallocated !== null && b.unallocated < 0],
    ["Estimated", m(b.estimated), b.planned_percent === null ? "All planned expenses" : `${b.planned_percent}% of the budget`],
    ["Spent", m(b.actual), b.utilisation_percent === null ? "All recorded payments" : `${b.utilisation_percent}% of the budget`],
    ["Remaining", b.remaining === null ? "Not set" : m(b.remaining), "Budget minus spent", b.remaining !== null && b.remaining < 0],
    ["Variance", b.variance === 0 ? m(0) : `${m(Math.abs(b.variance))} ${b.variance > 0 ? "under" : "over"}`, "Estimate against actual, where recorded", b.variance < 0],
    ["Pending", m(b.pending), `${b.pending_count} ${b.pending_count === 1 ? "expense" : "expenses"} not fully paid`],
  ];
  return (
    <>
      <dl className="num grid grid-cols-2 gap-x-6 gap-y-5 sm:grid-cols-3">{rows.map(([k, v, note, bad]) => <div key={k}><dt className="text-sm text-soft">{k}</dt><dd className={`text-lg font-semibold tracking-tight ${bad ? "text-late" : ""}`}>{v}</dd><dd className={`text-xs ${bad ? "text-late" : "text-soft"}`}>{note}</dd></div>)}</dl>
      {b.budget !== null && <div className="mt-5"><Meter percent={b.utilisation_percent ?? 0} tone={(b.utilisation_percent ?? 0) > 100 ? "late" : "violet"} label="Share of budget spent" /></div>}
    </>
  );
}

export function BudgetTab({ view, openTask }: { view: JourneyView; openTask: (id: string) => void }) {
  const [edit, setEdit] = useState<BudgetItem | "new" | null>(null);
  const { run, busy } = useAction();
  const { confirm } = useFeedback();
  const cur = view.journey.currency;
  const itemised = new Set(view.budget_items.map((i) => i.task_id));
  const taskCosts = view.tasks.filter((t) => !itemised.has(t.id) && (t.estimated_cost !== null || t.actual_cost !== null));
  const item = edit && edit !== "new" ? edit : undefined;
  const cell = "num py-3 pl-4 text-right whitespace-nowrap";
  const diff = (est: number, act: number | null) => (act === null || act === est ? null : <span className={`block text-xs ${act > est ? "text-late" : "text-done"}`}>{money(Math.abs(act - est), cur)} {act > est ? "over" : "under"}</span>);

  return (
    <>
      <BudgetFigures b={view.budget} currency={cur} />
      <div className="mt-10 mb-3 flex items-center justify-between gap-4"><h2 className="text-base font-semibold">Expenses</h2><Button onClick={() => setEdit("new")}><Plus size={16} aria-hidden />Add expense</Button></div>
      {!view.budget_items.length && !taskCosts.length ? <Empty title="No expenses yet">Add what you expect to pay, then record what you actually paid. The totals above update by themselves.</Empty> : (
        <div className="overflow-x-auto border-y border-line">
          <table className="w-full min-w-[36rem] text-sm">
            <thead><tr className="border-b border-line text-left text-xs text-soft"><th className="py-2 font-medium">Expense</th><th className="py-2 pl-4 font-medium">Vendor</th><th className="py-2 pl-4 text-right font-medium">Estimated</th><th className="py-2 pl-4 text-right font-medium">Actual</th><th className="py-2 pl-4 font-medium">Payment</th></tr></thead>
            <tbody className="divide-y divide-line">
              {view.budget_items.map((i) => (
                <tr key={i.id} className="align-top">
                  <td className="py-3"><button type="button" onClick={() => setEdit(i)} className="text-left hover:text-violet"><span className="font-medium">{i.description || i.category}</span>{i.description && <span className="block text-xs text-soft">{i.category}</span>}</button></td>
                  <td className="py-3 pl-4 text-soft">{i.vendor || "Not chosen"}</td><td className={cell}>{money(i.estimated_amount, cur)}</td>
                  <td className={cell}>{i.actual_amount === null ? <span className="text-soft">Not recorded</span> : money(i.actual_amount, cur)}{i.payment_status === "paid" && diff(i.estimated_amount, i.actual_amount)}</td>
                  <td className="py-3 pl-4"><span className={`rounded-sm px-1.5 py-0.5 text-xs whitespace-nowrap ${i.payment_status === "paid" ? "bg-done-wash text-done" : i.payment_status === "partially_paid" ? "bg-warn-wash text-warn" : "bg-sunk text-soft"}`}>{PAYMENT.find(([p]) => p === i.payment_status)![1]}</span></td>
                </tr>))}
              {taskCosts.map((t) => (
                <tr key={t.id} className="align-top"><td className="py-3"><button type="button" onClick={() => openTask(t.id)} className="text-left hover:text-violet"><span className="font-medium">{t.title}</span><span className="block text-xs text-soft">Cost set on the task</span></button></td><td className="py-3 pl-4 text-soft">None</td>
                  <td className={cell}>{money(t.estimated_cost, cur)}</td><td className={cell}>{t.actual_cost === null ? <span className="text-soft">Not recorded</span> : money(t.actual_cost, cur)}</td><td className="py-3 pl-4 text-xs text-soft">{t.actual_cost === null ? "Unpaid" : "Paid"}</td></tr>))}
            </tbody>
          </table>
        </div>
      )}
      {edit && (
        <Dialog title={item ? "Edit expense" : "Add expense"} onClose={() => setEdit(null)}>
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
            <div className="flex justify-between">
              {item ? <Button kind="danger" disabled={busy} onClick={async () => { if (await confirm({ title: "Delete this expense?", body: "It will be removed from the budget totals. This can't be undone.", action: "Delete expense", danger: true }) && await run(() => api("DELETE", `budget/${item.id}`), "Expense deleted")) setEdit(null); }}>Delete expense</Button> : <span />}
              <Button type="submit" kind="primary" disabled={busy}>{item ? "Save expense" : "Add expense"}</Button>
            </div>
          </form>
        </Dialog>
      )}
    </>
  );
}
