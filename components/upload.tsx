"use client";
import { useRouter } from "next/navigation";
import { useRef, useState, type DragEvent } from "react";
import { Check, CircleAlert, CloudUpload, LoaderCircle, RotateCw, X } from "lucide-react";
import { useFeedback } from "./feedback";
import { IconButton, Meter, cx } from "./ui";

const TYPES = "application/pdf,image/png,image/jpeg,image/gif,image/webp", MAX = 4 * 1024 * 1024;
type Item = { key: number; file: File; percent: number; state: "waiting" | "sending" | "done" | "failed"; error?: string };

/** fetch can't report upload progress, so this one request uses XMLHttpRequest. */
const send = (journeyId: string, file: File, progress: (n: number) => void) => new Promise<void>((ok, fail) => {
  const x = new XMLHttpRequest(), f = new FormData();
  f.set("file", file);
  x.open("POST", `/api/journeys/${journeyId}/documents`);
  x.upload.onprogress = (e) => e.lengthComputable && progress(Math.round((e.loaded / e.total) * 100));
  x.onload = () => { if (x.status < 300) return ok(); let m = ""; try { m = JSON.parse(x.responseText).error.message; } catch { /* not JSON */ } fail(new Error(m || (x.status === 413 ? "Files can be up to 4 MB." : "The upload failed."))); };
  x.onerror = () => fail(new Error("Can't reach DayZero. Check your connection."));
  x.send(f);
});

export function DropZone({ journeyId, into }: { journeyId: string; into?: string }) {
  const router = useRouter(), { toast } = useFeedback();
  const [items, setItems] = useState<Item[]>([]), [over, setOver] = useState(false);
  const input = useRef<HTMLInputElement>(null), key = useRef(0), depth = useRef(0);
  const set = (k: number, p: Partial<Item>) => setItems((l) => l.map((i) => (i.key === k ? { ...i, ...p } : i)));
  const upload = async (i: Item) => {
    set(i.key, { state: "sending", percent: 0, error: undefined });
    try { await send(journeyId, i.file, (percent) => set(i.key, { percent })); set(i.key, { state: "done", percent: 100 }); return true; } catch (e) { set(i.key, { state: "failed", error: (e as Error).message }); return false; }
  };
  const add = async (files: FileList | null) => {
    if (!files?.length) return;
    const next = [...files].slice(0, 20).map((file): Item => {
      const error = file.size > MAX ? "Files can be up to 4 MB." : !TYPES.includes(file.type) || !file.type ? "Use a PDF, PNG, JPEG, GIF or WebP file." : undefined;
      return { key: ++key.current, file, percent: 0, state: error ? "failed" : "waiting", error };
    });
    setItems((l) => [...l.filter((i) => i.state !== "done"), ...next]);
    let done = 0;
    for (const i of next) if (i.state === "waiting" && (await upload(i))) done += 1;
    if (done) { toast(done === 1 ? "Document uploaded" : `${done} documents uploaded`); router.refresh(); setTimeout(() => setItems((l) => l.filter((i) => i.state !== "done")), 2500); }
  };
  const drag = (f: () => void) => (e: DragEvent) => { if (!e.dataTransfer.types.includes("Files")) return; e.preventDefault(); f(); };
  return (
    <div onDragEnter={drag(() => { depth.current += 1; setOver(true); })} onDragOver={drag(() => {})} onDragLeave={drag(() => { depth.current -= 1; if (!depth.current) setOver(false); })} onDrop={(e) => { e.preventDefault(); depth.current = 0; setOver(false); void add(e.dataTransfer.files); }}>
      <button type="button" onClick={() => input.current?.click()} className={cx("group flex w-full items-center gap-4 rounded-lg border-2 border-dashed px-5 py-5 text-left transition-colors sm:justify-center sm:py-7", over ? "border-accent bg-accent-wash" : "border-edge hover:border-accent hover:bg-accent-wash/50")}>
        <CloudUpload size={26} strokeWidth={1.6} aria-hidden className={cx("shrink-0 text-accent-text transition-transform duration-200", over ? "-translate-y-1" : "group-hover:-translate-y-0.5")} />
        <span className="text-sm"><span className="font-medium">{over ? "Drop to upload" : "Drop files here, or choose them"}</span><span className="block text-soft">PDFs and images up to 4 MB{into ? `, added to ${into}` : ""}. Only you can open them.</span></span>
      </button>
      <input ref={input} type="file" multiple hidden accept={TYPES} aria-label="Choose files to upload" onChange={(e) => { void add(e.target.files); e.target.value = ""; }} />
      {items.length > 0 && <ul aria-live="polite" className="mt-3 space-y-2">{items.map((i) => (
        <li key={i.key} className="surface flex animate-in items-center gap-3 px-4 py-2.5 text-sm">
          {i.state === "done" ? <Check size={17} strokeWidth={3} className="text-done-fill" aria-hidden /> : i.state === "failed" ? <CircleAlert size={17} className="text-late-fill" aria-hidden /> : <LoaderCircle size={17} className={cx("text-accent-text", i.state === "sending" && "animate-spin")} aria-hidden />}
          <span className="min-w-0 flex-1"><span className="flex justify-between gap-4"><span className="truncate font-medium">{i.file.name}</span><span className={cx("num shrink-0 text-xs", i.state === "failed" ? "text-late" : "text-soft")}>{i.state === "failed" ? i.error : i.state === "done" ? "Uploaded" : i.state === "waiting" ? "Waiting" : i.percent === 100 ? "Saving…" : `${i.percent}%`}</span></span>
            {i.state === "sending" && <span className="mt-2 block"><Meter percent={i.percent} label={`Uploading ${i.file.name}`} /></span>}</span>
          {i.state === "failed" && <>{i.file.size <= MAX && TYPES.includes(i.file.type || "?") && <IconButton label="Try again" className="!size-8" onClick={async () => { if (await upload(i)) { toast("Document uploaded"); router.refresh(); } }}><RotateCw size={15} /></IconButton>}<IconButton label="Dismiss" data-end="" className="!size-8" onClick={() => setItems((l) => l.filter((x) => x.key !== i.key))}><X size={15} /></IconButton></>}
        </li>))}</ul>}
    </div>
  );
}
