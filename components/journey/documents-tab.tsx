"use client";
import { useState } from "react";
import { Upload } from "lucide-react";
import type { Doc } from "@/lib/services/journeys";
import { DocumentForm, DocumentPreview, DocumentRow } from "../documents";
import { DropZone } from "../upload";
import { Button } from "../ui";
import { useJourney } from "./journey-context";

export function DocumentsTab() {
  const { view, openTask } = useJourney();
  const [adding, setAdding] = useState(false), [preview, setPreview] = useState<Doc | null>(null);
  return (
    <>
      <DropZone journeyId={view.journey.id} />
      <div className="mt-9 mb-4 flex items-center justify-between gap-4"><h2 className="text-lg font-semibold">{view.documents.length ? `${view.documents.length} ${view.documents.length === 1 ? "document" : "documents"}` : "Documents"}</h2><Button onClick={() => setAdding(true)}><Upload size={15} aria-hidden />Upload with details</Button></div>
      {view.documents.length ? <ul className="surface divide-y divide-line">{view.documents.map((d) => {
        const task = view.tasks.find((t) => t.id === d.task_id);
        return <DocumentRow key={d.id} doc={d} tasks={view.tasks} onPreview={() => setPreview(d)} context={task && <>For <button type="button" onClick={() => openTask({ id: task.id })} className="font-medium text-accent-text hover:underline">{task.title}</button></>} />;
      })}</ul> : <p className="surface px-5 py-6 text-sm text-soft">Nothing here yet. Registration papers, the lease, quotes and licences belong next to the tasks that need them.</p>}
      {preview && <DocumentPreview doc={preview} onClose={() => setPreview(null)} />}
      {adding && <DocumentForm journeyId={view.journey.id} tasks={view.tasks} onClose={() => setAdding(false)} />}
    </>
  );
}
