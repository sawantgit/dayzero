"use client";
import Link from "next/link";
import { useState } from "react";
import type { Doc } from "@/lib/services/journeys";
import { DOC_STATUS, DocumentPreview, docMeta } from "./journey/documents-tab";
import { Input } from "./ui";

export function DocumentLibrary({ docs }: { docs: (Doc & { journey_id: string; journey_title: string })[] }) {
  const [open, setOpen] = useState<Doc | null>(null);
  const [q, setQ] = useState("");
  const shown = docs.filter((d) => `${d.name} ${d.category} ${d.journey_title}`.toLowerCase().includes(q.toLowerCase()));
  return (
    <>
      <Input type="search" aria-label="Search documents" placeholder="Search by name, category or journey" value={q} onChange={(e) => setQ(e.target.value)} className="mb-5 max-w-sm" />
      <ul className="divide-y divide-line border-y border-line">
        {shown.map((d) => (
          <li key={d.id} className="grid gap-x-6 gap-y-1 py-3 text-sm sm:grid-cols-[minmax(0,1fr)_minmax(0,14rem)_5rem] sm:items-center">
            <button type="button" onClick={() => setOpen(d)} className="min-w-0 text-left hover:text-violet"><span className="font-medium">{d.name}</span><span className="block text-xs text-soft">{d.category}, {docMeta(d)}</span></button>
            <Link href={`/journeys/${d.journey_id}?tab=documents`} className="truncate text-soft hover:text-violet">{d.journey_title}</Link><span className="text-xs text-soft">{DOC_STATUS.find(([s]) => s === d.status)![1]}</span>
          </li>))}
        {!shown.length && <li className="py-5 text-sm text-soft">No document matches “{q}”.</li>}
      </ul>
      {open && <DocumentPreview doc={open} onClose={() => setOpen(null)} />}
    </>
  );
}
