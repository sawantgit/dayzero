"use client";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Briefcase, Coffee, FilePlus2, House, MonitorSmartphone, Shirt, Sprout, Store } from "lucide-react";
import { dayLabel, daysBetween, formatDate } from "@/lib/domain/dates";
import { CURRENCIES, money } from "@/lib/domain/money";
import { api, useFeedback } from "./feedback";
import { Button, Field, Input, Select, Textarea, cx } from "./ui";

type T = { id: string; name: string; businessType: string; summary: string; count: number };
const ICON: Record<string, typeof Coffee> = { cafe: Coffee, clothing: Shirt, agency: MonitorSmartphone, retail: Store, consultancy: Briefcase, home: House, general: Sprout };
const STEPS = ["What", "Name", "Details"] as const;

/** Three short steps. Only the name is required, and the plan can be created from step two. */
export function NewJourney({ templates, initial, minDate, heading }: { templates: T[]; initial?: string; minDate: string; heading: string }) {
  const router = useRouter(), { toast } = useFeedback();
  const [step, setStep] = useState(initial === undefined ? 0 : 1), [template, setTemplate] = useState<string | undefined>(initial), [busy, setBusy] = useState(false);
  const [f, setF] = useState({ title: "", business_type: templates.find((t) => t.id === initial)?.businessType ?? "", description: "", location: "", budget: "", currency: "INR", target_date: "" });
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((x) => ({ ...x, [k]: e.target.value }));
  const chosen = templates.find((t) => t.id === template), title = useRef<HTMLHeadingElement>(null), moved = useRef(false);
  useEffect(() => { if (moved.current && step !== 1) title.current?.focus(); }, [step]);
  const go = (n: number) => { moved.current = true; setStep(n); };
  const pick = (t?: T) => { setTemplate(t?.id ?? ""); setF((x) => ({ ...x, business_type: t?.businessType ?? "" })); go(1); };
  const create = async () => {
    setBusy(true);
    try {
      const { id } = await api<{ id: string }>("POST", "journeys", { ...f, title: f.title.trim(), template: template || undefined, budget: f.budget === "" ? null : Number(f.budget), target_date: f.target_date || null });
      await api("PATCH", "me", { onboarded: true });
      toast("Journey created"); router.push(`/journeys/${id}`);
    } catch (e) { toast((e as Error).message, "error"); setBusy(false); }
  };
  const days = f.target_date ? daysBetween(minDate, f.target_date) : 0;
  return (
    <div className="max-w-3xl">
      <ol className="mb-8 flex gap-2" aria-label="Progress">{STEPS.map((s, i) => <li key={s} aria-current={i === step ? "step" : undefined} className="flex-1 sm:max-w-32"><span className="block h-1 overflow-hidden rounded-full bg-line"><span className={cx("block h-full rounded-full bg-accent transition-[width] duration-400 ease-out", i <= step ? "w-full" : "w-0")} /></span><span className={cx("mt-2 block text-xs", i === step ? "font-medium" : "text-soft")}>{s}</span></li>)}</ol>
      <div key={step} className="animate-in">
        {step === 0 && <>
          <h1 ref={title} tabIndex={-1} className="text-3xl font-bold tracking-[-0.038em] outline-none sm:text-4xl">{heading}</h1>
          <p className="mt-3 mb-7 max-w-[56ch] text-soft">Choose the closest match. You get a starting plan with every step in order, and you can change all of it.</p>
          <ul className="grid gap-3 sm:grid-cols-2">{[...templates, null].map((t) => { const Icon = t ? ICON[t.id] ?? Sprout : FilePlus2; return (
            <li key={t?.id ?? "empty"}><button type="button" onClick={() => pick(t ?? undefined)} className={cx("group flex h-full w-full items-start gap-4 rounded-lg border bg-panel p-4 text-left transition-[border-color,box-shadow] duration-200 hover:border-accent hover:shadow-lift", template === (t?.id ?? "") ? "border-accent" : "border-line")}>
              <Icon size={22} strokeWidth={1.7} aria-hidden className="mt-0.5 shrink-0 text-accent-text transition-transform duration-200 group-hover:-rotate-6 group-hover:scale-110" />
              <span className="min-w-0 flex-1"><span className="font-semibold">{t?.name ?? "Something else, from scratch"}</span><span className="mt-0.5 block text-sm text-soft">{t?.summary ?? "An empty journey. Add your own phases and tasks, or let Claude do it."}</span>{t && <span className="num mt-2 block text-xs text-soft">{t.count} tasks in nine phases</span>}</span></button></li>); })}</ul>
        </>}
        {step === 1 && <form className="max-w-xl space-y-5" onSubmit={(e) => { e.preventDefault(); if (f.title.trim()) go(2); }}>
          <div><h1 ref={title} tabIndex={-1} className="text-3xl font-bold tracking-[-0.038em] outline-none sm:text-4xl">Give it a name.</h1><p className="mt-3 mb-7 text-soft">{chosen ? `Starting from the ${chosen.name.toLowerCase()} plan.` : "Starting from an empty journey."} A working title is fine.</p></div>
          <Field label="Journey name"><Input autoFocus required maxLength={160} value={f.title} onChange={set("title")} placeholder="Filter & Fig, Indiranagar" className="!min-h-12 !text-lg" /></Field>
          <Field label="Description" hint="Optional. Shown on links you share."><Textarea maxLength={4000} value={f.description} onChange={set("description")} placeholder="Who it is for and what makes it different." /></Field>
          <div className="flex flex-wrap justify-between gap-2 pt-2"><Button kind="quiet" onClick={() => go(0)}><ArrowLeft size={16} aria-hidden />Back</Button><Button type="submit" kind="primary">Continue<ArrowRight size={16} aria-hidden className="transition-transform group-hover/btn:translate-x-0.5" /></Button></div>
        </form>}
        {step === 2 && <form className="max-w-xl space-y-5" onSubmit={(e) => { e.preventDefault(); void create(); }}>
          <div><h1 ref={title} tabIndex={-1} className="text-3xl font-bold tracking-[-0.038em] outline-none sm:text-4xl">When, where and how much?</h1><p className="mt-3 mb-7 text-soft">All optional. The date matters most: deadlines are counted back from it.</p></div>
          <Field label="Launch date" hint={f.target_date && days >= 0 ? `Today would be ${dayLabel(minDate, f.target_date)}.${chosen ? ` ${chosen.count} deadlines are spread between now and ${formatDate(f.target_date, true)}.` : ""}` : undefined}><Input type="date" min={minDate} value={f.target_date} onChange={set("target_date")} /></Field>
          <div className="grid gap-5 sm:grid-cols-[minmax(0,1fr)_7rem]"><Field label="Budget" hint={f.budget && Number(f.budget) > 0 ? money(Number(f.budget), f.currency) : undefined}><Input type="number" min={0} step="0.01" inputMode="decimal" value={f.budget} onChange={set("budget")} placeholder="1000000" /></Field><Field label="Currency"><Select value={f.currency} onChange={set("currency")} options={CURRENCIES.map((c) => [c, c] as const)} /></Field></div>
          <div className="grid gap-5 sm:grid-cols-2"><Field label="Location"><Input maxLength={160} value={f.location} onChange={set("location")} placeholder="Bengaluru" /></Field><Field label="Category"><Input maxLength={80} value={f.business_type} onChange={set("business_type")} placeholder="Café" /></Field></div>
          <div className="flex flex-wrap justify-between gap-2 pt-2"><Button kind="quiet" disabled={busy} onClick={() => go(1)}><ArrowLeft size={16} aria-hidden />Back</Button><Button type="submit" kind="primary" disabled={busy}>{busy ? "Laying out your plan…" : "Create journey"}</Button></div>
        </form>}
      </div>
    </div>
  );
}
