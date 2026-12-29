import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { JourneyWorkspace } from "@/components/journey/workspace";
import { ctxFor, requirePageUser } from "@/lib/auth";
import { AppError } from "@/lib/errors";
import * as S from "@/lib/schemas";
import { getWorkspaceView } from "@/lib/services/journeys";

type P = { params: Promise<{ id: string }> };
const load = cache(async (id: string) => {
  const user = await requirePageUser();
  if (!S.id.safeParse(id).success) notFound();
  try { return await getWorkspaceView(ctxFor(user), id); } catch (e) {
    if (e instanceof AppError && e.code === "not_found") notFound();
    throw e;
  }
});
export async function generateMetadata({ params }: P): Promise<Metadata> { return { title: (await load((await params).id)).journey.title }; }
export default async function Page({ params }: P) { return <JourneyWorkspace view={await load((await params).id)} />; }
