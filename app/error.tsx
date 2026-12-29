"use client";
import { Button } from "@/components/ui";
export default function ErrorPage({ reset }: { reset: () => void }) {
  return <main className="mx-auto max-w-lg px-5 py-20"><h1 className="text-3xl font-bold tracking-[-0.038em]">This page didn&apos;t load</h1><p className="mt-2 text-soft">Your saved work is not affected. Try again in a moment.</p><Button kind="primary" className="mt-6" onClick={reset}>Try again</Button></main>;
}
