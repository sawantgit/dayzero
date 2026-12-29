import Link from "next/link";
import { ArrowRight } from "lucide-react";
import type { JourneyListItem, Track } from "@/lib/services/journeys";
import { dayLabel, formatDate } from "@/lib/domain/dates";
import { STATUS_LABEL } from "@/lib/domain/labels";
import { ProgressRing, Tag, cx } from "./ui";

/** One segment per phase, filled by how much of it is done. The plan's shape, at a glance. */
export function PhaseTrack({ phases }: { phases: Pick<Track, "id" | "name" | "total" | "completed" | "overdue">[] }) {
  return (
    <div className="flex gap-1" aria-hidden>
      {phases.map((p) => <span key={p.id} className="h-1.5 flex-1 overflow-hidden rounded-full bg-line" title={`${p.name}: ${p.completed} of ${p.total}`}>
        <span className={cx("block h-full rounded-full transition-[width] duration-500", p.total && p.completed === p.total ? "bg-done-fill" : p.overdue ? "bg-late-fill" : "bg-accent")} style={{ width: `${p.total ? Math.max(p.overdue ? 14 : 0, (p.completed / p.total) * 100) : 0}%` }} /></span>)}
    </div>
  );
}

export function JourneyCards({ journeys, tracks, today }: { journeys: JourneyListItem[]; tracks: Track[]; today: string }) {
  return (
    <ul className="grid gap-4 md:grid-cols-2 md:[&>:only-child]:col-span-2">
      {journeys.map((j) => {
        const pct = j.total ? Math.floor((j.completed / j.total) * 100) : 0, phases = tracks.filter((t) => t.journey_id === j.id);
        const next = phases.find((p) => p.total > p.completed), done = j.total > 0 && j.completed === j.total;
        return (
          <li key={j.id} className="group surface relative flex flex-col p-5 transition-[box-shadow,border-color,transform] duration-200 hover:-translate-y-0.5 hover:border-edge hover:shadow-lift">
            <div className="flex items-start gap-4">
              <div className="min-w-0 flex-1">
                <h3 className="text-lg leading-snug font-semibold"><Link href={`/journeys/${j.id}`} className="rounded-md after:absolute after:inset-0 after:rounded-lg">{j.title}</Link></h3>
                <p className="mt-1 truncate text-sm text-soft">{[j.business_type, j.location].filter(Boolean).join(", ") || "No category yet"}</p>
              </div>
              <ProgressRing percent={pct} size={48} label={`${j.title} progress`}><span className="num text-xs font-semibold">{pct}%</span></ProgressRing>
            </div>
            <div className="mt-5">{phases.length ? <PhaseTrack phases={phases} /> : <p className="text-sm text-soft">No phases yet. Open the journey to add the first one.</p>}</div>
            <div className="mt-4 flex flex-1 items-end justify-between gap-4 text-sm sm:gap-6">
              <div className="min-w-0 flex-1">
                {next ? <><span className="block text-xs text-soft">Next milestone</span><span className="block truncate font-medium">{next.name}</span></> : done ? <span className="font-medium text-done">Every task is done</span> : null}
                <span className="mt-1.5 flex flex-wrap gap-1.5">{j.status !== "active" && <Tag>{STATUS_LABEL[j.status]}</Tag>}{j.overdue > 0 && <Tag tone="late">{j.overdue} overdue</Tag>}{next?.due && <span className="num text-xs text-soft">Due {formatDate(next.due)}</span>}</span>
              </div>
              <div className="num shrink-0 text-right">{j.target_date ? <><span className="block font-semibold">{dayLabel(today, j.target_date)}</span><span className="block text-xs text-soft">{formatDate(j.target_date, true)}</span></> : <span className="text-xs text-soft">No launch date</span>}</div>
              <ArrowRight size={18} aria-hidden className="hidden shrink-0 self-center text-soft transition-transform duration-200 group-hover:translate-x-1 group-hover:text-accent-text sm:block" />
            </div>
          </li>
        );
      })}
    </ul>
  );
}
