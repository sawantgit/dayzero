import type { Metadata } from "next";
import { ArrowRight, ChevronDown } from "lucide-react";
import { ButtonLink, PageHead } from "@/components/ui";
import { DEFAULT_PHASES, TEMPLATES, templateTasks } from "@/lib/domain/templates";

export const metadata: Metadata = { title: "Templates" };
export default function Page() {
  return (
    <>
      <PageHead title="Templates">Each starting plan covers the same nine phases, with tasks for that kind of business. Deadlines are set from your launch date.</PageHead>
      <ul className="space-y-3">
        {TEMPLATES.map((t) => {
          const tasks = templateTasks(t), n = DEFAULT_PHASES.map((_, i) => tasks.filter((x) => x.phase === i).length), max = Math.max(...n);
          return (
            <li key={t.id} className="surface p-5 transition-colors hover:border-edge">
              <div className="flex flex-wrap items-center gap-x-8 gap-y-4">
                <div className="min-w-0 flex-1 basis-64"><h2 className="text-lg font-semibold">{t.name}</h2><p className="mt-1 text-sm text-soft">{t.summary}</p></div>
                <div className="hidden h-10 items-end gap-1 sm:flex" role="img" aria-label={DEFAULT_PHASES.map((p, i) => `${p.name}: ${n[i]} tasks`).join(", ")}>{n.map((c, i) => <span key={i} data-tip={`${DEFAULT_PHASES[i].name}: ${c}`} className="w-3 rounded-t-[3px] bg-accent-dim transition-colors hover:bg-accent" style={{ height: `${(c / max) * 100}%` }} />)}</div>
                <ButtonLink href={`/journeys/new?template=${t.id}`}>Use this plan<ArrowRight size={15} aria-hidden className="transition-transform group-hover/btn:translate-x-0.5" /></ButtonLink>
              </div>
              <details className="group mt-3 text-sm">
                <summary className="flex w-fit items-center gap-1.5 rounded font-medium text-accent-text">See all {tasks.length} tasks<ChevronDown size={15} aria-hidden className="transition-transform group-open:rotate-180" /></summary>
                <ol className="mt-5 grid gap-x-8 gap-y-6 border-t border-line pt-5 sm:grid-cols-2 lg:grid-cols-3">{DEFAULT_PHASES.map((p, i) => <li key={p.name}><h3 className="font-semibold tracking-normal">{i + 1}. {p.name}</h3><ul className="mt-2 space-y-1.5 text-soft">{tasks.filter((x) => x.phase === i).map((x) => <li key={x.key}>{x.title}</li>)}</ul></li>)}</ol>
              </details>
            </li>
          );
        })}
      </ul>
    </>
  );
}
