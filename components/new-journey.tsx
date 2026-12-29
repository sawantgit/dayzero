"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { CURRENCIES } from "@/lib/domain/money";
import { api, formNumber, formText, useFeedback } from "./feedback";
import { Button, Field, Input, Select, Textarea } from "./ui";

type T = { id: string; name: string; businessType: string; count: number };
export function NewJourney({ templates, initial, minDate }: { templates: T[]; initial: string; minDate: string }) {
  const router = useRouter();
  const { toast } = useFeedback();
  const [template, setTemplate] = useState(initial);
  const [busy, setBusy] = useState(false);
  const chosen = templates.find((t) => t.id === template);
  return (
    <form className="max-w-2xl space-y-5" onSubmit={async (e) => {
      e.preventDefault();
      const f = new FormData(e.currentTarget);
      setBusy(true);
      try {
        const { id } = await api<{ id: string }>("POST", "journeys", {
          template: template || undefined, title: formText(f, "title"), business_type: formText(f, "business_type") || chosen?.businessType || "", description: formText(f, "description"),
          location: formText(f, "location"), currency: formText(f, "currency"), budget: formNumber(f, "budget"), target_date: formText(f, "target_date") || null,
        });
        await api("PATCH", "me", { onboarded: true });
        router.push(`/journeys/${id}`);
      } catch (err) { toast((err as Error).message, true); setBusy(false); }
    }}>
      <Field label="Journey name"><Input name="title" required maxLength={160} placeholder="Filter & Fig, Indiranagar" autoFocus /></Field>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Starting plan" hint={chosen ? `${chosen.count} tasks across nine phases. You can change all of it.` : "Starts with no phases or tasks."}>
          <Select value={template} onChange={(e) => setTemplate(e.target.value)} options={[...templates.map((t) => [t.id, t.name] as const), ["", "Empty journey"]]} />
        </Field>
        <Field label="Business category"><Input key={template} name="business_type" maxLength={80} defaultValue={chosen?.businessType} placeholder="Bakery" /></Field>
        <Field label="Launch date" hint="Task deadlines are spread between today and this date."><Input name="target_date" type="date" min={minDate} /></Field>
        <Field label="Location"><Input name="location" maxLength={160} placeholder="Bengaluru" /></Field>
        <Field label="Estimated budget"><Input name="budget" type="number" min={0} step="0.01" inputMode="decimal" placeholder="1000000" /></Field>
        <Field label="Currency"><Select name="currency" options={CURRENCIES.map((c) => [c, c] as const)} /></Field>
      </div>
      <Field label="What are you starting?"><Textarea name="description" maxLength={4000} placeholder="Who it is for and what makes it different." /></Field>
      <Button type="submit" kind="primary" disabled={busy}>{busy ? "Creating…" : "Create journey"}</Button>
    </form>
  );
}
