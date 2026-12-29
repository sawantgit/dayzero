"use client";
import { useEffect, useState } from "react";
import { Download, Pencil, Upload } from "lucide-react";
import type { Doc, JourneyView } from "@/lib/services/journeys";
import { formatDate } from "@/lib/domain/dates";
import { Dialog, api, formText, useAction, useFeedback } from "../feedback";
import { Button, Empty, Field, IconButton, Input, Select } from "../ui";

export const DOC_STATUS = [["draft", "Draft"], ["ready", "Ready"], ["submitted", "Submitted"], ["approved", "Approved"]] as const;
const CATEGORIES = ["Registration", "Licence", "Lease", "Contract", "Finance", "Brand", "Hiring", "General"];
const KIND: Record<string, string> = { "application/pdf": "PDF", "image/png": "PNG image", "image/jpeg": "JPEG image", "image/gif": "GIF image", "image/webp": "WebP image", "text/markdown": "Text", "text/plain": "Text" };
const size = (n: number) => (n < 1024 ? `${n} B` : n < 1048576 ? `${Math.round(n / 1024)} KB` : `${(n / 1048576).toFixed(1)} MB`);
export const docMeta = (d: Doc) => `${KIND[d.mime_type] ?? "File"}, ${size(d.size_bytes)}, ${formatDate(new Date(d.uploaded_at).toISOString().slice(0, 10), true)}`;

export function DocumentPreview({ doc, onClose }: { doc: Doc; onClose: () => void }) {
  const src = `/api/documents/${doc.id}`;
  const [text, setText] = useState<string | null>(null);
  const isText = doc.mime_type.startsWith("text/");
  useEffect(() => { if (isText) fetch(src).then((r) => (r.ok ? r.text() : Promise.reject())).then(setText).catch(() => setText("This document couldn't be loaded.")); }, [isText, src]);
  return (
    <Dialog title={doc.name} onClose={onClose} wide>
      {isText ? <pre className="max-h-[65dvh] overflow-auto rounded-md bg-paper p-5 font-sans text-sm leading-relaxed whitespace-pre-wrap">{text ?? "Loading…"}</pre>
        : doc.mime_type === "application/pdf" ? <iframe title={doc.name} src={src} className="h-[65dvh] w-full rounded-md border border-line" />
        // eslint-disable-next-line @next/next/no-img-element
        : <img src={src} alt={doc.name} className="mx-auto max-h-[65dvh] rounded-md" />}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3"><span className="text-sm text-soft">{docMeta(doc)}</span><span className="flex gap-4 text-sm font-medium text-violet"><a href={src} target="_blank" rel="noreferrer" className="hover:underline">Open in new tab</a><a href={`${src}?download=1`} className="hover:underline">Download</a></span></div>
    </Dialog>
  );
}

export function DocumentsTab({ view }: { view: JourneyView }) {
  const [edit, setEdit] = useState<Doc | "new" | null>(null);
  const [preview, setPreview] = useState<Doc | null>(null);
  const { run, busy } = useAction();
  const { confirm } = useFeedback();
  const doc = edit && edit !== "new" ? edit : undefined;
  return (
    <>
      <div className="mb-4 flex items-center justify-between gap-4"><p className="text-sm text-soft">PDFs and images up to 4 MB. Only you can open them.</p><Button onClick={() => setEdit("new")}><Upload size={15} aria-hidden />Upload</Button></div>
      {view.documents.length ? (
        <ul className="divide-y divide-line border-y border-line">{view.documents.map((d) => {
          const task = view.tasks.find((t) => t.id === d.task_id);
          return (
            <li key={d.id} className="flex items-center gap-2 py-3">
              <button type="button" onClick={() => setPreview(d)} className="min-w-0 flex-1 text-left text-sm hover:text-violet"><span className="font-medium">{d.name}</span><span className="block text-xs text-soft">{d.category}, {docMeta(d)}{task && `, for ${task.title}`}</span></button>
              <span className={`rounded-sm px-1.5 py-0.5 text-xs ${d.status === "approved" ? "bg-done-wash text-done" : d.status === "draft" ? "bg-sunk text-soft" : "bg-violet-wash text-violet-deep"}`}>{DOC_STATUS.find(([s]) => s === d.status)![1]}</span>
              <a href={`/api/documents/${d.id}?download=1`} aria-label={`Download ${d.name}`} title="Download" className="inline-flex size-9 items-center justify-center rounded-md text-soft hover:bg-sunk hover:text-ink"><Download size={16} /></a>
              <IconButton label={`Edit ${d.name}`} onClick={() => setEdit(d)}><Pencil size={15} /></IconButton>
            </li>);
        })}</ul>
      ) : <Empty title="No documents yet">Keep registration papers, the lease, quotes and licences here, next to the tasks they belong to.</Empty>}
      {preview && <DocumentPreview doc={preview} onClose={() => setPreview(null)} />}
      {edit && (
        <Dialog title={doc ? "Edit document" : "Upload document"} onClose={() => setEdit(null)} narrow>
          <form className="space-y-4" onSubmit={async (e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            if (await run(() => (doc ? api("PATCH", `documents/${doc.id}`, { name: formText(f, "name"), category: formText(f, "category") || "General", status: formText(f, "status"), task_id: formText(f, "task_id") || null }) : api("POST", `journeys/${view.journey.id}/documents`, f)), doc ? "Document saved" : "Document uploaded")) setEdit(null);
          }}>
            {!doc && <Field label="File" hint="PDF, PNG, JPEG, GIF or WebP, up to 4 MB."><Input name="file" type="file" required accept="application/pdf,image/png,image/jpeg,image/gif,image/webp" /></Field>}
            <Field label="Name" hint={doc ? undefined : "Leave empty to use the file's name."}><Input name="name" maxLength={200} required={!!doc} defaultValue={doc?.name} /></Field>
            <Field label="Category"><Input name="category" maxLength={80} list="doc-categories" defaultValue={doc?.category} placeholder="General" /></Field>
            <datalist id="doc-categories">{CATEGORIES.map((c) => <option key={c} value={c} />)}</datalist>
            <Field label="Status"><Select name="status" defaultValue={doc?.status ?? "draft"} options={DOC_STATUS} /></Field>
            <Field label="Related task"><Select name="task_id" defaultValue={doc?.task_id ?? ""} options={[["", "None"], ...view.tasks.map((t) => [t.id, t.title] as const)]} /></Field>
            <div className="flex justify-between">
              {doc ? <Button kind="danger" disabled={busy} onClick={async () => { if (await confirm({ title: "Delete this document?", body: `“${doc.name}” will be deleted. This can't be undone.`, action: "Delete document", danger: true }) && await run(() => api("DELETE", `documents/${doc.id}`), "Document deleted")) setEdit(null); }}>Delete</Button> : <span />}
              <Button type="submit" kind="primary" disabled={busy}>{doc ? "Save document" : busy ? "Uploading…" : "Upload"}</Button>
            </div>
          </form>
        </Dialog>
      )}
    </>
  );
}
