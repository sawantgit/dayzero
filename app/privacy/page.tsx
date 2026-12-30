import type { Metadata } from "next";
import Link from "next/link";
import { Wordmark } from "@/components/ui";

export const metadata: Metadata = { title: "What DayZero records" };
const ITEMS: [string, string][] = [
  ["Your account", "Your name, email and time zone, and a scrambled form of your password that can't be turned back into it."],
  ["Your plans", "The journeys, tasks, budgets and documents you add. Other people can see a plan only if you share its link."],
  ["Logins", "When you sign up, log in, open a demo or reset your password, with the kind of browser, such as Chrome on Android, and the town your connection appears to come from. Kept for 90 days."],
  ["Google sign-in", "If you use it, Google tells DayZero your name, email address and an id for your Google account. DayZero never gets your Google password or access to your mail or files."],
  ["Password resets", "If you ask for one, your email address goes to Neon Auth, which sends the code and keeps the address."],
  ["Demos", "A demo is deleted after 24 hours. A record of when it was used, from which browser and town, and how much was done in it is kept for 90 days."],
  ["Visits", "While a page is open, a random number for that tab, the section you are in, when you arrived and how long the page took to load. If you are logged in, it is linked to your account. Kept for 30 days."],
  ["Problems", "When something breaks, which part of the site it was and when. Kept for 30 days."],
  ["Abuse protection", "Your IP address is used to limit repeated attempts and is normally deleted within about a day. It is not added to visits or logins."],
];
export default function Privacy() {
  return (
    <div className="mx-auto max-w-2xl px-5 py-8">
      <Link href="/"><Wordmark /></Link>
      <main className="py-12">
        <h1 className="text-3xl font-bold tracking-[-0.038em]">What DayZero records</h1>
        <p className="mt-3 text-soft">The person who runs DayZero can see names, emails, logins, visits, who is on the site now, which apps an account has connected, how many journeys, tasks and documents it has, and which kinds of action were taken and when, such as “added a task”. They can also pause or delete an account. The admin pages don&apos;t show what is in your plans or documents.</p>
        <dl className="mt-8 divide-y divide-line border-y border-line">{ITEMS.map(([t, d]) => <div key={t} className="py-4"><dt className="font-semibold">{t}</dt><dd className="mt-1 text-soft">{d}</dd></div>)}</dl>
        <p className="mt-8 text-soft">The site runs on Vercel and its database on Neon, and both process this data to provide the service. There are no advertising or tracking cookies.</p>
      </main>
    </div>
  );
}
