import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { Consent } from "@/components/consent";
import { Wordmark } from "@/components/ui";
import { currentUser } from "@/lib/auth";
import { checkAuthorize } from "@/lib/oauth";
import { appUrl } from "@/lib/url";
export const metadata: Metadata = { title: "Connect an app", robots: { index: false } };

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = Object.fromEntries(Object.entries(await searchParams).flatMap(([k, v]) => (typeof v === "string" ? [[k, v]] : [])));
  const origin = appUrl(new Request("http://local", { headers: await headers() }));
  const check = await checkAuthorize(sp, origin);
  const box = "mx-auto flex min-h-dvh max-w-md flex-col justify-center px-5 py-10";
  if ("error" in check) return <main className={box}><Wordmark /><h1 className="mt-8 text-3xl font-bold tracking-[-0.038em]">This connection can&apos;t continue</h1><p className="mt-2 text-soft">{check.error}</p></main>;
  const user = await currentUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(`/oauth/authorize?${new URLSearchParams(sp)}`)}`);
  const to = new URL(check.params.redirect_uri);
  const cancel = new URL(to);
  cancel.searchParams.set("error", "access_denied");
  if (check.params.state) cancel.searchParams.set("state", check.params.state);
  cancel.searchParams.set("iss", origin);
  const local = to.protocol === "http:";
  return (
    <main className={box}>
      <Wordmark />
      <h1 className="mt-8 text-3xl font-bold tracking-[-0.038em]">Let {check.client.name} use your DayZero workspace?</h1>
      <p className="mt-3 text-sm text-soft">You are logged in as {user.sandbox_expires_at ? "a demo account" : user.email}. After you allow access, you return to <span className="font-medium text-ink">{to.host}</span>.</p>
      <div className="mt-6 space-y-4 border-y border-line py-5 text-sm">
        <div><h2 className="font-medium tracking-normal">It can</h2><p className="text-soft">Read your journeys, add and change phases, tasks, budget items and documents, and create share links.</p></div>
        <div><h2 className="font-medium tracking-normal">It can&apos;t</h2><p className="text-soft">Delete anything, open your uploaded files, or change your account or password.</p></div>
      </div>
      {local && <p className="mt-4 rounded-md bg-warn-wash px-3 py-2 text-sm text-warn">This request came from an app on this computer. Continue only if you just started it yourself.</p>}
      <Consent params={check.params as unknown as Record<string, string>} cancelUrl={cancel.toString()} />
    </main>
  );
}
