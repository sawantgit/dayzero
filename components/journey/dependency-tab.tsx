"use client";
import { useMemo, useState } from "react";
import type { JourneyView } from "@/lib/services/journeys";
import { formatDate } from "@/lib/domain/dates";
import { layers, type Edge } from "@/lib/domain/graph";
import { Empty, STATE_LABEL, StateRing } from "../ui";

const W = 196, H = 72, GX = 56, GY = 14;
export function DependencyTab({ view, openTask }: { view: Pick<JourneyView, "tasks">; openTask?: (id: string) => void }) {
  const [focus, setFocus] = useState<string | null>(null);
  const g = useMemo(() => {
    const edges: Edge[] = view.tasks.flatMap((t) => t.dependencies.map((d) => ({ task_id: t.id, depends_on_id: d })));
    const used = new Set(edges.flatMap((e) => [e.task_id, e.depends_on_id]));
    const nodes = view.tasks.filter((t) => used.has(t.id));
    const depth = layers(nodes.map((n) => n.id), edges);
    const cols: (typeof nodes)[] = [];
    for (const n of nodes) (cols[depth.get(n.id)!] ??= []).push(n);
    const row = new Map<string, number>();
    // Order each column by the average position of what it waits on, which keeps lines short.
    cols.forEach((c, i) => {
      if (i) { const mean = (n: (typeof nodes)[number]) => n.dependencies.reduce((s, d) => s + (row.get(d) ?? 0), 0) / n.dependencies.length; c.sort((a, b) => mean(a) - mean(b)); }
      c.forEach((n, r) => row.set(n.id, r));
    });
    const pos = new Map(nodes.map((n) => [n.id, { x: depth.get(n.id)! * (W + GX) + 2, y: row.get(n.id)! * (H + GY) + 2 }]));
    return { edges, nodes, pos, w: cols.length * (W + GX) - GX + 4, h: Math.max(0, ...cols.map((c) => c.length)) * (H + GY) - GY + 4 };
  }, [view.tasks]);
  if (!g.nodes.length) return <Empty title="No dependencies yet">Open a task and choose what must be finished first. The order appears here, and tasks that have to wait are marked as blocked.</Empty>;
  const lit = (e: Edge) => focus === e.task_id || focus === e.depends_on_id;
  return (
    <>
      <div className="mb-4 flex flex-wrap gap-x-5 gap-y-2 text-sm text-soft">{(["blocked", "ready", "in_progress", "completed"] as const).map((s) => <span key={s} className="flex items-center gap-1.5"><StateRing state={s} size={15} />{STATE_LABEL[s]}</span>)}</div>
      <p className="mb-4 text-sm text-soft">Work moves left to right. Each task waits for the ones joined to its left side.</p>
      <div className="overflow-x-auto pb-4" tabIndex={0} role="region" aria-label="Dependency map, scrolls sideways">
        <div className="relative" style={{ width: g.w, height: g.h }}>
          <svg width={g.w} height={g.h} className="absolute inset-0" aria-hidden>
            {[...g.edges].sort((a, b) => Number(lit(a)) - Number(lit(b))).map((e) => {
              const a = g.pos.get(e.depends_on_id)!, b = g.pos.get(e.task_id)!;
              const x1 = a.x + W, y1 = a.y + H / 2, x2 = b.x, y2 = b.y + H / 2, m = Math.min(60, (x2 - x1) / 2 + 12);
              return <path key={e.task_id + e.depends_on_id} d={`M${x1} ${y1}C${x1 + m} ${y1} ${x2 - m} ${y2} ${x2} ${y2}`} fill="none" stroke={lit(e) ? "var(--color-accent)" : "var(--color-edge)"} strokeWidth={lit(e) ? 2 : 1.25} />;
            })}
          </svg>
          {g.nodes.map((n) => {
            const p = g.pos.get(n.id)!;
            const Tag = openTask ? "button" : "div";
            return (
              <Tag key={n.id} {...(openTask ? { type: "button" as const, onClick: () => openTask(n.id) } : {})} onMouseEnter={() => setFocus(n.id)} onMouseLeave={() => setFocus(null)} onFocus={() => setFocus(n.id)} onBlur={() => setFocus(null)}
                style={{ left: p.x, top: p.y, width: W, height: H }}
                className={`absolute flex items-start transition-[border-color,box-shadow] hover:shadow-lift gap-2 rounded-md border p-2.5 text-left text-xs leading-snug ${n.state === "completed" ? "border-line bg-paper text-soft" : n.state === "blocked" ? "border-dashed border-edge bg-paper" : "border-accent/60 bg-panel"}`}>
                <StateRing state={n.state} size={15} />
                <span className="min-w-0"><span className="line-clamp-2">{n.title}</span><span className="sr-only">{STATE_LABEL[n.state]}{n.dependencies.length ? `. Waits on ${n.dependencies.map((d) => view.tasks.find((x) => x.id === d)?.title).join(", ")}` : ""}</span>{n.due_date && <span className="num mt-0.5 block text-[11px] text-soft">{formatDate(n.due_date)}</span>}</span>
              </Tag>
            );
          })}
        </div>
      </div>
    </>
  );
}
