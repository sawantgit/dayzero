"use client";
import Link from "next/link";
import { useState } from "react";
import { Search } from "lucide-react";
import type { Doc } from "@/lib/services/journeys";
import { DocumentPreview, DocumentRow } from "./documents";
import { DropZone } from "./upload";
import { Input, Select, cx } from "./ui";

type LibraryDoc = Doc & { journey_id: string; journey_title: string; task_title: string | null };
export function DocumentLibrary({ docs, journeys }: { docs: LibraryDoc[]; journeys: { id: string; title: string }[] }) {
  const [open, setOpen] = useState<Doc | null>(null), [q, setQ] = useState(""), [category, setCategory] = useState(""), [into, setInto] = useState(journeys[0].id);
  const categories = [...new Set(docs.map((d) => d.category))].sort();
  const cat = categories.includes(category) ? category : "";
  const shown = docs.filter((d) => (!cat || d.category === cat) && `${d.name} ${d.category} ${d.journey_title} ${d.task_title ?? ""}`.toLowerCase().includes(q.toLowerCase()));
  const chip = (v: string, l: string, n: number) => <button key={v} type="button" aria-pressed={cat === v} onClick={() => setCategory(v)} className={cx("num min-h-8 rounded-full border px-3 text-sm transition-colors", cat === v ? "border-accent bg-accent-wash font-medium text-accent-text" : "border-line text-soft hover:border-edge hover:text-ink")}>{l} <span className="opacity-70">{n}</span></button>;
  return (
    <>
      {journeys.length > 1 && <label className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm"><span className="text-soft">Upload to</span><Select value={into} onChange={(e) => setInto(e.target.value)} options={journeys.map((j) => [j.id, j.title] as const)} className="!w-auto max-w-full" /></label>}
      <DropZone key={into} journeyId={into} into={journeys.find((j) => j.id === into)?.title} />
      {docs.length > 0 ? <>
        <div className="mt-9 mb-4 flex flex-wrap items-center gap-3"><div className="relative w-full sm:w-72"><Search size={16} aria-hidden className="absolute top-1/2 left-3 -translate-y-1/2 text-soft" /><Input type="search" aria-label="Search documents" placeholder="Search documents" value={q} onChange={(e) => setQ(e.target.value)} className="!pl-9" /></div>
          {categories.length > 1 && <div role="group" aria-label="Category" className="flex flex-wrap gap-1.5">{chip("", "All", docs.length)}{categories.map((c) => chip(c, c, docs.filter((d) => d.category === c).length))}</div>}</div>
        {shown.length ? <ul className="surface divide-y divide-line">{shown.map((d) => <DocumentRow key={d.id} doc={d} tasks={null} onPreview={() => setOpen(d)} context={<><Link href={`/journeys/${d.journey_id}?tab=documents`} className="text-soft hover:text-accent-text">{d.journey_title}</Link>{d.task_id && d.task_title && <>, for <Link href={`/journeys/${d.journey_id}?tab=plan&task=${d.task_id}`} className="font-medium text-accent-text hover:underline">{d.task_title}</Link></>}</>} />)}</ul> : <p className="surface px-5 py-6 text-sm text-soft">No document matches this search.</p>}
      </> : <p className="mt-6 text-sm text-soft">No documents yet. The first file you add shows up here with its journey and task.</p>}
      {open && <DocumentPreview doc={open} onClose={() => setOpen(null)} />}
    </>
  );
}
