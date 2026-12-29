import Link from "next/link";
import { ButtonLink, Wordmark } from "@/components/ui";
export default function NotFound() {
  return <main className="mx-auto max-w-lg px-5 py-20"><Link href="/"><Wordmark /></Link><h1 className="mt-12 text-3xl font-bold tracking-[-0.038em]">This page isn&apos;t available</h1><p className="mt-2 text-soft">The address may be wrong, or the owner has turned off the link. If someone shared it with you, ask them for a new one.</p><ButtonLink href="/overview" className="mt-6">Go to your workspace</ButtonLink></main>;
}
