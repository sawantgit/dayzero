import { notFound } from "next/navigation";
import { ctxFor, requirePageUser } from "@/lib/auth";
import { AppError } from "@/lib/errors";
import * as S from "@/lib/schemas";
import { ownedJourney } from "@/lib/services/core";

/** Ownership is settled before anything is sent, so another person's journey is a real 404 and not a loading page. */
export default async function JourneyLayout({ children, params }: { children: React.ReactNode; params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!S.id.safeParse(id).success) notFound();
  try { await ownedJourney(ctxFor(await requirePageUser()), id); } catch (e) {
    if (e instanceof AppError && e.code === "not_found") notFound();
    throw e;
  }
  return children;
}
