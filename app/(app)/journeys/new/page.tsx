import type { Metadata } from "next";
import { NewJourney } from "@/components/new-journey";
import { ctxFor, requirePageUser } from "@/lib/auth";
import { TEMPLATES, getTemplate, templateTasks } from "@/lib/domain/templates";

export const metadata: Metadata = { title: "New journey" };
export default async function Page({ searchParams }: { searchParams: Promise<{ template?: string }> }) {
  const ctx = ctxFor(await requirePageUser()), t = (await searchParams).template;
  return <NewJourney key={t} heading="What are you starting?" minDate={ctx.today} initial={t && getTemplate(t) ? t : undefined} templates={TEMPLATES.map((x) => ({ id: x.id, name: x.name, businessType: x.businessType, summary: x.summary, count: templateTasks(x).length }))} />;
}
