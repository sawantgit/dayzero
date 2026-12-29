import Link from "next/link";
import type { JourneyListItem } from "@/lib/services/journeys";
import { dayLabel, formatDate } from "@/lib/domain/dates";
import { Meter } from "./ui";

export const STATUS_LABEL: Record<string, string> = { active: "Active", paused: "Paused", completed: "Completed", archived: "Archived" };
export function JourneyRows({ journeys, today }: { journeys: JourneyListItem[]; today: string }) {
  return (
    <ul className="divide-y divide-line border-y border-line">
      {journeys.map((j) => {
        const pct = j.total ? Math.floor((j.completed / j.total) * 100) : 0;
        return (
          <li key={j.id}>
            <Link href={`/journeys/${j.id}`} className="group grid gap-x-6 gap-y-2.5 py-4 sm:grid-cols-[minmax(0,1fr)_180px_130px] sm:items-center">
              <div className="min-w-0">
                <span className="font-medium group-hover:text-violet">{j.title}</span>
                {j.status !== "active" && <span className="ml-2 rounded-sm bg-sunk px-1.5 py-0.5 text-xs text-soft">{STATUS_LABEL[j.status]}</span>}
                <span className="block truncate text-sm text-soft">{[j.business_type, j.location].filter(Boolean).join(", ") || "No category yet"}</span>
              </div>
              <div><div className="num mb-1.5 flex justify-between text-xs text-soft"><span>{j.completed} of {j.total} tasks</span><span>{pct}%</span></div><Meter percent={pct} label={`${j.title} progress`} tone={pct === 100 ? "done" : "violet"} /></div>
              <div className="num text-sm sm:text-right">
                {j.target_date ? <><span className="font-medium">{dayLabel(today, j.target_date)}</span><span className="ml-2 text-soft sm:ml-0 sm:block">{formatDate(j.target_date, true)}</span></> : <span className="text-soft">No launch date</span>}
                {j.overdue > 0 && <span className="ml-2 text-late sm:ml-0 sm:block">{j.overdue} overdue</span>}
              </div>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
