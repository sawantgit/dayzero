import type { Metadata } from "next";
import { ButtonLink, PageHead } from "@/components/ui";
import { DEFAULT_PHASES, TEMPLATES, templateTasks } from "@/lib/domain/templates";

export const metadata: Metadata = { title: "Templates" };
export default function Page() {
  return (
    <>
      <PageHead title="Templates">Each starting plan covers the same nine phases, with tasks for that kind of business. Deadlines are set from your launch date.</PageHead>
      <ul className="divide-y divide-line border-y border-line">
        {TEMPLATES.map((t) => {
          const tasks = templateTasks(t);
          return (
            <li key={t.id} className="py-5">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div><h2 className="text-base font-semibold">{t.name}</h2><p className="mt-1 text-sm text-soft">{t.summary}</p></div>
                <ButtonLink href={`/journeys/new?template=${t.id}`}>Use this plan</ButtonLink>
              </div>
              <details className="mt-3 text-sm">
                <summary className="w-fit font-medium text-violet">See all {tasks.length} tasks</summary>
                <ol className="mt-4 grid gap-x-8 gap-y-5 sm:grid-cols-2 lg:grid-cols-3">
                  {DEFAULT_PHASES.map((p, i) => <li key={p.name}><h3 className="font-medium tracking-normal">{i + 1}. {p.name}</h3><ul className="mt-1.5 space-y-1 text-soft">{tasks.filter((x) => x.phase === i).map((x) => <li key={x.key}>{x.title}</li>)}</ul></li>)}
                </ol>
              </details>
            </li>
          );
        })}
      </ul>
    </>
  );
}
