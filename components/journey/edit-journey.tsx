"use client";
import { useRouter } from "next/navigation";
import type { JourneyView } from "@/lib/services/journeys";
import { STAGES } from "@/lib/domain/labels";
import { CURRENCIES } from "@/lib/domain/money";
import { STATUS_LABEL } from "../journey-list";
import { Dialog, api, formNumber, formText, useAction, useFeedback } from "../feedback";
import { Button, Field, Input, Select, Textarea } from "../ui";

export function EditJourney({ view, onClose }: { view: JourneyView; onClose: () => void }) {
  const j = view.journey;
  const router = useRouter();
  const { run, busy } = useAction();
  const { confirm, toast } = useFeedback();
  return (
    <Dialog title="Edit journey" onClose={onClose}>
      <form className="space-y-5" onSubmit={async (e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        const body = Object.fromEntries(Object.entries({
          title: formText(f, "title"), business_type: formText(f, "business_type"), location: formText(f, "location"), budget: formNumber(f, "budget"), currency: formText(f, "currency"), target_date: formText(f, "target_date") || null,
          stage: formText(f, "stage"), status: formText(f, "status"), description: formText(f, "description"), project_description: formText(f, "project_description"),
        }).filter(([k, v]) => v !== (j as Record<string, unknown>)[k]));
        if (!Object.keys(body).length || (await run(() => api("PATCH", `journeys/${j.id}`, body), "Journey saved"))) onClose();
      }}>
        <Field label="Journey name"><Input name="title" required maxLength={160} defaultValue={j.title} /></Field>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Business category"><Input name="business_type" maxLength={80} defaultValue={j.business_type} /></Field>
          <Field label="Location"><Input name="location" maxLength={160} defaultValue={j.location} /></Field>
          <Field label="Estimated budget"><Input name="budget" type="number" min={0} step="0.01" inputMode="decimal" defaultValue={j.budget ?? ""} /></Field>
          <Field label="Currency" hint="Changes the symbol only. Amounts are not converted."><Select name="currency" defaultValue={j.currency} options={CURRENCIES.map((c) => [c, c] as const)} /></Field>
          <Field label="Launch date" hint="Task deadlines stay where they are."><Input name="target_date" type="date" defaultValue={j.target_date ?? ""} /></Field>
          <Field label="Current stage"><Select name="stage" defaultValue={j.stage} options={STAGES} /></Field>
          <Field label="Status"><Select name="status" defaultValue={j.status} options={Object.entries(STATUS_LABEL)} /></Field>
        </div>
        <Field label="Business description" hint="Shown on share links."><Textarea name="description" maxLength={4000} defaultValue={j.description} /></Field>
        <Field label="Project description" hint="Private working notes for this journey."><Textarea name="project_description" maxLength={8000} defaultValue={j.project_description} /></Field>
        <div className="flex justify-between gap-2">
          <Button kind="danger" disabled={busy} onClick={async () => {
            if (!(await confirm({ title: "Delete this journey?", body: `“${j.title}”, its ${view.tasks.length} tasks, budget and ${view.documents.length} documents will be deleted, and share links will stop working. This can't be undone.`, action: "Delete journey", danger: true }))) return;
            try { await api("DELETE", `journeys/${j.id}`); router.replace("/journeys"); router.refresh(); toast("Journey deleted"); } catch (err) { toast((err as Error).message, true); }
          }}>Delete journey</Button>
          <Button type="submit" kind="primary" disabled={busy}>Save journey</Button>
        </div>
      </form>
    </Dialog>
  );
}
