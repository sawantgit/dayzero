import type { Metadata } from "next";
import { NewJourney } from "@/components/new-journey";
import { PageHead } from "@/components/ui";
import { ctxFor, requirePageUser } from "@/lib/auth";
import { TEMPLATES, getTemplate, templateTasks } from "@/lib/domain/templates";

export const metadata: Metadata = { title: "Create journey" };
export default async function Page({ searchParams }: { searchParams: Promise<{ template?: string }> }) {
  const ctx = ctxFor(await requirePageUser());
  const t = (await searchParams).template;
  return (
    <>
      <PageHead title="Create journey">Only the name is required. Everything can be edited later.</PageHead>
      <NewJourney minDate={ctx.today} initial={t && getTemplate(t) ? t : "cafe"} templates={TEMPLATES.map((x) => ({ id: x.id, name: x.name, businessType: x.businessType, count: templateTasks(x).length }))} />
    </>
  );
}
