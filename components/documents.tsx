"use client";
import { useEffect, useState } from "react";
import { Download, Ellipsis, ExternalLink, Eye, Pencil, Trash2 } from "lucide-react";
import type { Doc } from "@/lib/services/journeys";
import { formatDate } from "@/lib/domain/dates";
import { Dialog, api, formText, useAction, useFeedback } from "./feedback";
import { MenuItem, MenuRule, Popover } from "./popover";
import { Bone } from "./skeleton";
import { Button, Field, ICON_BTN, Input, Select, Tag, cx } from "./ui";

export const DOC_STATUS = [["draft", "Draft"], ["ready", "Ready"], ["submitted", "Submitted"], ["approved", "Approved"]] as const;
const CATEGORIES = ["Registration", "Licence", "Lease", "Contract", "Finance", "Brand", "Hiring", "General"];
const KIND: Record<string, [string, string]> = { "application/pdf": ["PDF", "PDF"], "image/png": ["PNG", "PNG image"], "image/jpeg": ["JPG", "JPEG image"], "image/gif": ["GIF", "GIF image"], "image/webp": ["WEBP", "WebP image"], "text/markdown": ["TXT", "Text"], "text/plain": ["TXT", "Text"] };
const size = (n: number) => (n < 1024 ? `${n} B` : n < 1048576 ? `${Math.round(n / 1024)} KB` : `${(n / 1048576).toFixed(1)} MB`);
export const docMeta = (d: Doc) => `${KIND[d.mime_type]?.[1] ?? "File"}, ${size(d.size_bytes)}, ${formatDate(new Date(d.uploaded_at).toISOString().slice(0, 10), true)}`;
type Linkable = { id: string; title: string };

/** A sheet of paper with its type on it. Colour separates papers, pictures and text; the letters say which. */
export function FileMark({ mime }: { mime: string }) {
  const tone = mime === "application/pdf" ? "bg-late-wash text-late" : mime.startsWith("image/") ? "bg-done-wash text-done" : "bg-accent-wash text-accent-text";
  return <span aria-hidden className={cx("relative inline-flex h-11 w-9 shrink-0 items-end justify-center rounded-[5px] rounded-tr-xl pb-1.5 text-[9px] font-bold tracking-tight", tone)}>{KIND[mime]?.[0] ?? "FILE"}</span>;
}

export function DocumentPreview({ doc, onClose }: { doc: Doc; onClose: () => void }) {
  const src = `/api/documents/${doc.id}`, isText = doc.mime_type.startsWith("text/"), pdf = doc.mime_type === "application/pdf";
  const [text, setText] = useState<string | null>(null), [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  useEffect(() => { if (isText) fetch(src).then((r) => (r.ok ? r.text() : Promise.reject())).then((t) => { setText(t); setState("ready"); }).catch(() => setState("failed")); }, [isText, src]);
  return (
    <Dialog title={doc.name} onClose={onClose} wide>
      <div className="relative min-h-48">
        {state === "loading" && <div role="status" className="absolute inset-0 space-y-3 rounded-md bg-paper p-6"><span className="sr-only">Loading the document…</span>{["w-1/3", "w-4/5", "w-3/4", "w-2/3", "w-1/2"].map((w) => <Bone key={w} className={cx("h-4", w)} />)}</div>}
        {state === "failed" ? <p className="rounded-md bg-late-wash p-5 text-sm text-late">This document couldn&apos;t be loaded. Close it and try again, or download it instead.</p>
          : isText ? text !== null && <pre className="max-h-[65dvh] overflow-auto rounded-md bg-paper p-5 font-sans text-sm leading-relaxed whitespace-pre-wrap">{text}</pre>
          : pdf ? <iframe title={doc.name} src={src} onLoad={() => setState("ready")} className="relative h-[65dvh] w-full rounded-md border border-line" />
          // eslint-disable-next-line @next/next/no-img-element
          : <img src={src} alt={doc.name} ref={(el) => { if (el?.complete && el.naturalWidth) setState("ready"); }} onLoad={() => setState("ready")} onError={() => setState("failed")} className={cx("relative mx-auto max-h-[65dvh] rounded-md transition-opacity", state === "loading" && "opacity-0")} />}
      </div>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3"><span className="text-sm text-soft">{docMeta(doc)}</span><span className="flex gap-4 text-sm font-medium text-accent-text"><a href={src} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 hover:underline"><ExternalLink size={14} aria-hidden />Open in new tab</a><a href={`${src}?download=1`} className="inline-flex items-center gap-1.5 hover:underline"><Download size={14} aria-hidden />Download</a></span></div>
    </Dialog>
  );
}

export function DocumentForm({ doc, journeyId, tasks, onClose }: { doc?: Doc; journeyId?: string; tasks: Linkable[] | null; onClose: () => void }) {
  const { run, busy } = useAction();
  return (
    <Dialog title={doc ? "Edit document" : "Upload document"} onClose={onClose} narrow>
      <form className="space-y-4" onSubmit={async (e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        const body = { name: formText(f, "name"), category: formText(f, "category") || "General", status: formText(f, "status"), ...(tasks ? { task_id: formText(f, "task_id") || null } : {}) };
        if (await run(() => (doc ? api("PATCH", `documents/${doc.id}`, body) : api("POST", `journeys/${journeyId}/documents`, f)), doc ? "Document saved" : "Document uploaded")) onClose();
      }}>
        {!doc && <Field label="File" hint="PDF, PNG, JPEG, GIF or WebP, up to 4 MB."><Input name="file" type="file" required accept="application/pdf,image/png,image/jpeg,image/gif,image/webp" /></Field>}
        <Field label="Name" hint={doc ? undefined : "Leave empty to use the file's name."}><Input name="name" maxLength={200} required={!!doc} defaultValue={doc?.name} /></Field>
        <Field label="Category"><Input name="category" maxLength={80} list="doc-categories" defaultValue={doc?.category} placeholder="General" /></Field>
        <datalist id="doc-categories">{CATEGORIES.map((c) => <option key={c} value={c} />)}</datalist>
        <Field label="Status"><Select name="status" defaultValue={doc?.status ?? "draft"} options={DOC_STATUS} /></Field>
        {tasks && <Field label="Related task"><Select name="task_id" defaultValue={doc?.task_id ?? ""} options={[["", "None"], ...tasks.map((t) => [t.id, t.title] as const)]} /></Field>}
        <div className="flex justify-end"><Button type="submit" kind="primary" disabled={busy}>{doc ? "Save document" : busy ? "Uploading…" : "Upload"}</Button></div>
      </form>
    </Dialog>
  );
}

/** `tasks` is null in the library, which spans journeys: there a document keeps the task it is linked to. */
export function DocumentRow({ doc: d, tasks, context, onPreview }: { doc: Doc; tasks: Linkable[] | null; context?: React.ReactNode; onPreview: () => void }) {
  const { run, busy } = useAction(), { confirm } = useFeedback();
  const [editing, setEditing] = useState(false);
  const label = DOC_STATUS.find(([s]) => s === d.status)![1];
  return (
    <li className="group flex items-center gap-3.5 px-3 py-(--row-y) transition-colors hover:bg-paper sm:px-4">
      <FileMark mime={d.mime_type} />
      <div className="min-w-0 flex-1 text-sm"><button type="button" onClick={onPreview} className="max-w-full truncate text-left align-bottom font-medium transition-colors hover:text-accent-text">{d.name}</button><p className="truncate text-xs text-soft">{d.category}, {docMeta(d)}</p>{context && <p className="mt-0.5 truncate text-xs">{context}</p>}</div>
      <Popover align="end" aria-label={`Status of ${d.name}: ${label}`} className="hidden rounded-sm sm:block" button={<Tag tone={d.status === "approved" ? "done" : d.status === "draft" ? "plain" : "accent"}>{label}</Tag>}>
        {(close) => DOC_STATUS.map(([v, l]) => <MenuItem key={v} checked={v === d.status} disabled={busy} onClick={() => { close(); if (v !== d.status) void run(() => api("PATCH", `documents/${d.id}`, { status: v }), "Status saved"); }}>{l}</MenuItem>)}</Popover>
      <a href={`/api/documents/${d.id}?download=1`} aria-label={`Download ${d.name}`} data-tip="Download" className={cx(ICON_BTN, "hidden sm:inline-flex")}><Download size={16} aria-hidden /></a>
      <Popover align="end" aria-label={`Actions for ${d.name}`} className={ICON_BTN} button={<Ellipsis size={17} aria-hidden />}>
        {(close) => <>
          <MenuItem icon={<Eye size={15} />} onClick={() => { close(); onPreview(); }}>Preview</MenuItem><a href={`/api/documents/${d.id}?download=1`} onClick={close} className="flex min-h-9 items-center gap-2.5 rounded-md px-2.5 hover:bg-sunk sm:hidden"><Download size={15} aria-hidden className="text-soft" />Download</a>
          <MenuItem icon={<Pencil size={15} />} onClick={() => { close(); setEditing(true); }}>Edit details</MenuItem><MenuRule />
          <MenuItem danger icon={<Trash2 size={15} />} onClick={async () => { close(); if (await confirm({ title: "Delete this document?", body: `“${d.name}” will be deleted. This can't be undone.`, action: "Delete document", danger: true })) void run(() => api("DELETE", `documents/${d.id}`), "Document deleted"); }}>Delete</MenuItem>
        </>}</Popover>
      {editing && <DocumentForm doc={d} tasks={tasks} onClose={() => setEditing(false)} />}
    </li>
  );
}
