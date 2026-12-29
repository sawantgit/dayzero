import Link from "next/link";
import { CircleCheck, FileText, FilePlus2, Link2, Link2Off, ListPlus, Pencil, Rocket, Trash2, Wallet } from "lucide-react";
import type { Activity } from "@/lib/services/journeys";
import { via } from "@/lib/domain/labels";
import { Ago } from "./ago";

const ICON: Record<string, typeof Pencil> = { journey_created: Rocket, plan_created: ListPlus, phase_added: ListPlus, task_added: ListPlus, task_completed: CircleCheck, budget_added: Wallet, budget_updated: Wallet, budget_deleted: Trash2, task_deleted: Trash2, phase_deleted: Trash2, document_deleted: Trash2, document_added: FilePlus2, document_updated: FileText, shared: Link2, share_revoked: Link2Off };
/** Recorded actions only: each line is a row the server wrote when the change happened. */
export function ActivityList({ items, href }: { items: (Activity & { journey_id?: string; journey_title?: string })[]; href?: (a: { journey_id?: string }) => string }) {
  return (
    <ol className="relative">
      {items.map((a, i) => {
        const Icon = ICON[a.kind] ?? Pencil, done = a.kind === "task_completed";
        const text = <span className="min-w-0 flex-1 break-words">{a.summary}<span className="mt-0.5 block text-xs text-soft"><Ago date={a.created_at} />{via(a.source) && ` ${via(a.source)}`}{a.journey_title && `, ${a.journey_title}`}</span></span>;
        const cls = "flex items-start gap-3 py-(--row-y) text-sm";
        return (
          <li key={a.id} className="relative">
            {i < items.length - 1 && <span aria-hidden className="absolute top-7 bottom-[-0.5rem] left-[13px] w-px bg-line" />}
            {href ? <Link href={href(a)} className={`${cls} rounded-md hover:text-accent-text`}><Dot done={done} Icon={Icon} />{text}</Link> : <div className={cls}><Dot done={done} Icon={Icon} />{text}</div>}
          </li>
        );
      })}
    </ol>
  );
}
const Dot = ({ done, Icon }: { done: boolean; Icon: typeof Pencil }) => <span className={`relative z-[1] inline-flex size-[27px] shrink-0 items-center justify-center rounded-full ${done ? "bg-done-wash text-done" : "bg-sunk text-soft"}`}><Icon size={14} aria-hidden /></span>;
