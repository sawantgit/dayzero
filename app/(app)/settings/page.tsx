import type { Metadata } from "next";
import { headers } from "next/headers";
import { ConnectSteps } from "@/components/connect-steps";
import { Connections, PasswordForm, ProfileForm } from "@/components/settings-forms";
import { AppearanceForm, NotificationForm } from "@/components/preferences";
import { PageHead } from "@/components/ui";
import { adminConfig } from "@/lib/admin";
import { requirePageUser } from "@/lib/auth";
import { listApiTokens, listConnections } from "@/lib/oauth";
import { appUrl } from "@/lib/url";
export const metadata: Metadata = { title: "Settings" };

const Section = ({ id, title, note, children }: { id: string; title: string; note: string; children: React.ReactNode }) => (
  <section id={id} className="grid scroll-mt-20 gap-x-12 gap-y-5 border-t border-line py-9 md:grid-cols-[14rem_minmax(0,1fr)]"><div><h2 className="text-lg font-semibold">{title}</h2><p className="mt-1.5 text-sm text-soft">{note}</p></div><div className="surface max-w-xl p-5 sm:p-6">{children}</div></section>
);
export default async function Page() {
  const u = await requirePageUser();
  const [connections, tokens] = await Promise.all([listConnections(u.id), listApiTokens(u.id)]);
  const url = `${appUrl(new Request("http://local", { headers: await headers() }))}/mcp`;
  const zones = [...new Set([u.timezone, ...Intl.supportedValuesOf("timeZone")])];
  return (
    <>
      <PageHead title="Settings">Your account, how DayZero looks, and what is connected to it.</PageHead>
      <Section id="profile" title="Profile" note="Your name appears to people who keep a journey you share."><ProfileForm name={u.name} email={u.sandbox_expires_at ? "Demo account" : u.email} timezone={u.timezone} workspace={u.workspace_name} zones={zones} /></Section>
      <Section id="appearance" title="Appearance" note="Kept in this browser, so your phone and laptop can differ."><AppearanceForm /></Section>
      <Section id="notifications" title="Notifications" note="What the bell at the top shows. DayZero doesn't send emails."><NotificationForm /></Section>
      <Section id="claude" title="Claude" note="Let Claude build and update your journeys."><ConnectSteps url={url} /><div className="mt-9"><Connections connections={connections} tokens={tokens} /></div></Section>
      {u.email !== adminConfig()?.email && !u.sandbox_expires_at && <Section id="password" title="Password" note="Changing it signs you out on other devices."><PasswordForm /></Section>}
    </>
  );
}
