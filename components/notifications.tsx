"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Bell, CalendarClock, Sparkle, TriangleAlert } from "lucide-react";
import type { WorkspaceIndex } from "@/lib/services/journeys";
import { nearDate } from "@/lib/domain/dates";
import { via } from "@/lib/domain/labels";
import { Ago } from "./ago";
import { Popover } from "./popover";
import { usePrefs } from "./prefs";
import { SkeletonLines } from "./skeleton";
import { ICON_BTN, cx } from "./ui";

const SEEN = "dz_seen";
const readSeen = (): string[] => { try { return JSON.parse(localStorage.getItem(SEEN) ?? "[]"); } catch { return []; } };

/** Everything here comes from saved deadlines and recorded changes. Which kinds appear is set in Settings. */
export function Notifications({ index, failed, reload }: { index: WorkspaceIndex | null; failed: boolean; reload: () => void }) {
  const prefs = usePrefs();
  const [seen, setSeen] = useState<string[]>([]);
  useEffect(() => setSeen(readSeen()), []);
  const items = index ? [
    ...index.due.filter((t) => (t.due_date < index.today ? prefs.notify_overdue : prefs.notify_soon)).map((t) => {
      const late = t.due_date < index.today;
      return { key: `t${t.id}${t.due_date}${late ? "l" : ""}`, href: `/journeys/${t.journey_id}?tab=plan&task=${t.id}`, icon: late ? <TriangleAlert size={16} className="text-late-fill" /> : <CalendarClock size={16} className="text-accent-text" />, title: t.title, note: <>{late ? "Overdue since" : "Due"} {nearDate(t.due_date, index.today).replace(/^(Today|Tomorrow|Yesterday)$/, (d) => d.toLowerCase())}, {t.journey_title}</> };
    }),
    ...(prefs.notify_changes ? index.changes.map((c) => ({ key: `c${c.id}`, href: `/journeys/${c.journey_id}?tab=activity`, icon: <Sparkle size={16} className="text-accent-text" />, title: c.summary, note: <>{via(c.source)} <Ago date={c.created_at} />, {c.journey_title}</> })) : []),
  ] : [];
  const fresh = items.filter((i) => !seen.includes(i.key)).length;
  const markAll = () => { const all = items.map((i) => i.key); setSeen(all); try { localStorage.setItem(SEEN, JSON.stringify(all)); } catch { /* not kept in private browsing */ } };
  return (
    <Popover align="end" aria-label={fresh ? `Notifications, ${fresh} new` : "Notifications"} data-tip="Notifications" data-side="bottom" className={cx(ICON_BTN, "relative")} panelClass="w-96 !p-0" onClick={reload}
      button={<><Bell size={18} aria-hidden />{fresh > 0 && <span className="num absolute top-0.5 right-0.5 min-w-4 rounded-full bg-accent px-1 text-[10px] leading-4 font-semibold text-white">{fresh > 9 ? "9+" : fresh}</span>}</>}>
      {(close) => (
        <>
          <div className="sticky top-0 flex items-center justify-between border-b border-line bg-raised px-4 py-3"><h2 className="text-sm font-semibold">Notifications</h2>{fresh > 0 && <button type="button" onClick={markAll} className="text-xs font-medium text-accent-text hover:underline">Mark all as read</button>}</div>
          {!index ? (failed ? <p className="px-4 py-6 text-sm text-soft">Notifications couldn&apos;t load. Close this and try again.</p> : <div className="p-4"><SkeletonLines rows={3} /></div>)
            : items.length ? <ul className="p-1.5">{items.map((i) => (
              <li key={i.key}><Link href={i.href} onClick={close} className="flex gap-3 rounded-md px-2.5 py-2 hover:bg-sunk focus-visible:bg-sunk focus-visible:outline-none"><span className="pt-0.5">{i.icon}</span><span className="min-w-0 flex-1"><span className={seen.includes(i.key) ? "text-soft" : "font-medium"}>{i.title}</span><span className="block text-xs text-soft">{i.note}</span></span>{!seen.includes(i.key) && <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-accent"><span className="sr-only">New</span></span>}</Link></li>))}</ul>
            : <p className="px-4 py-7 text-center text-sm text-soft">You&apos;re up to date. Close deadlines and changes from Claude appear here.</p>}
          <div className="border-t border-line p-1.5"><Link href="/settings#notifications" onClick={close} className="block rounded-md px-2.5 py-2 text-xs text-soft hover:bg-sunk hover:text-ink">Choose what appears here</Link></div>
        </>
      )}
    </Popover>
  );
}
