import Link from "next/link";
import { ArrowRight, Briefcase, MapPin, Package, Sprout } from "lucide-react";
import { DemoButton } from "@/components/auth-forms";
import { HeroPreview } from "@/components/landing/hero-preview";
import { Showcase } from "@/components/landing/showcase";
import { ThemeButton } from "@/components/theme-button";
import { ButtonLink, Wordmark } from "@/components/ui";
import { currentUser } from "@/lib/auth";
import { todayIn } from "@/lib/domain/dates";
import { exampleJourney, previewPlans } from "@/lib/domain/preview";

const STARTS = [
  ["general", Sprout, "Start a business", "The steps almost every new business shares, from first customers to the bank account."],
  ["clothing", Package, "Launch a product", "Samples, a first production run, an online store and the launch itself."],
  ["retail", MapPin, "Open a new location", "The site, the lease, the fit-out, local permissions, stock and staff."],
  ["consultancy", Briefcase, "Start a professional project", "A clear offer, engagement terms, a pilot client and a way to be found."],
] as const;
const PLANS = [["Free", "₹0", "One active journey with tasks, dependencies and a budget."], ["Pro", "₹499 a month", "Unlimited journeys, documents, collaboration and advanced plans."], ["Business", "₹1,999 a month", "Several workspaces, team permissions and your own templates."]];
const H2 = "text-3xl font-bold tracking-[-0.038em] sm:text-[2.6rem]";

export default async function Home() {
  const user = await currentUser(), today = todayIn("Asia/Kolkata");
  const contact = process.env.CONTACT_EMAIL;
  const begin = (t: string) => { const to = `/journeys/new?template=${t}`; return user ? to : `/register?next=${encodeURIComponent(to)}`; };
  const start = <ButtonLink kind="primary" href={user ? "/journeys/new" : "/register"} className="!min-h-12 !px-6 !text-base">Start your journey<ArrowRight size={18} aria-hidden className="transition-transform duration-200 group-hover/btn:translate-x-1" /></ButtonLink>;
  return (
    <div className="mx-auto max-w-6xl px-5 sm:px-8">
      <header className="flex items-center justify-between py-5"><Wordmark />
        <nav className="flex items-center gap-1 sm:gap-2"><a href="#how" className="hidden min-h-10 items-center rounded-md px-3 text-sm text-soft hover:text-ink sm:flex">How it works</a><a href="#pricing" className="hidden min-h-10 items-center rounded-md px-3 text-sm text-soft hover:text-ink sm:flex">Pricing</a><ThemeButton /><ButtonLink href={user ? "/overview" : "/login"}>{user ? "Workspace" : "Log in"}</ButtonLink></nav></header>
      <main>
        <section className="grid items-center gap-x-14 gap-y-12 pt-10 pb-20 sm:pt-16 lg:grid-cols-[minmax(0,10fr)_minmax(0,13fr)] lg:pb-28">
          <div>
            <h1 className="text-[clamp(3rem,6.6vw,5.1rem)] leading-[0.94] font-bold tracking-[-0.058em]">Every beginning, <span className="lg:block">figured out.</span></h1>
            <p className="mt-6 max-w-[44ch] text-lg leading-relaxed text-soft">Starting something new shouldn&apos;t feel complicated. Turn your ideas into structured journeys and move from the first thought to the first milestone.</p>
            <div className="mt-8 flex flex-wrap items-center gap-3">{start}<ButtonLink href="#how" className="!min-h-12 !px-6 !text-base">Explore how it works</ButtonLink></div>
            {!user && <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2"><DemoButton>Try the live demo</DemoButton><p className="text-sm text-soft">One click. No account needed.</p></div>}
          </div>
          <HeroPreview plans={previewPlans()} today={today} />
        </section>

        <section id="how" className="scroll-mt-6 border-t border-line py-16 sm:py-24">
          <h2 className={`max-w-[17ch] ${H2}`}>From intention to execution, in three moves.</h2>
          <ol className="mt-11 grid gap-x-12 gap-y-9 md:grid-cols-3">{[["Tell us what you want to start", "Pick the closest match, a launch date and a budget. Or describe it to Claude in your own words."], ["Get your execution journey", "Nine phases of tasks with deadlines counted back from launch. Anything that has to wait is marked until it can start."], ["Make progress and move forward", "Tick things off, record what you spend, keep the paperwork, and share a read-only link with anyone who needs it."]].map(([t, d], i) => (
            <li key={t} className="flex gap-4 md:block"><span className="num inline-flex size-11 shrink-0 items-center justify-center rounded-full border-[5px] border-accent text-sm font-bold">{i + 1}</span><div><h3 className="text-lg font-semibold md:mt-5">{t}</h3><p className="mt-2 text-soft">{d}</p></div></li>))}</ol>
        </section>

        <section className="border-t border-line py-16 sm:py-24"><div className="grid gap-x-14 gap-y-9 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
          <div><h2 className={H2}>What can you start?</h2><p className="mt-4 max-w-[40ch] text-soft">You know what you want to open. The hard part is what comes first: the bank wants your registration, and the licence wants the lease. Each plan already knows that order.</p></div>
          <ul className="divide-y divide-line border-y border-line">{STARTS.map(([id, Icon, t, d]) => <li key={id}><Link href={begin(id)} className="group flex items-center gap-5 rounded-md py-5"><Icon size={24} strokeWidth={1.6} aria-hidden className="shrink-0 text-accent-text" /><span className="min-w-0 flex-1"><span className="text-lg font-semibold transition-colors group-hover:text-accent-text">{t}</span><span className="mt-0.5 block text-soft">{d}</span></span><ArrowRight size={20} aria-hidden className="shrink-0 text-soft transition-transform duration-200 group-hover:translate-x-1.5 group-hover:text-accent-text" /></Link></li>)}</ul>
        </div></section>

        <section className="border-t border-line py-16 sm:py-24"><Showcase ex={exampleJourney(today)} />{!user && <div className="mt-7 flex flex-wrap items-center gap-x-5 gap-y-3"><DemoButton>Open the full demo</DemoButton><p className="text-sm text-soft">A private copy, ready to edit. No account needed.</p></div>}</section>

        <section className="border-t border-line py-16 sm:py-24">
          <h2 className={`max-w-[20ch] ${H2}`}>Built for the first time you do this.</h2>
          <dl className="mt-10 grid gap-x-16 gap-y-8 sm:grid-cols-2">{[["First-time founders", "Every step has a reason, a deadline and a place in line, so you never pay rent on a shop that can't open yet."], ["Partners and lenders", "Send a link that shows the plan, and the budget totals if you choose. Turn it off whenever you want."], ["People who lose paperwork", "Keep the certificate, the lease and the quotes next to the task that needs them."], ["Claude users", "Connect your own Claude and ask it to build or change the plan. DayZero itself has no AI inside and works fully without one."]].map(([t, d]) => <div key={t}><dt className="text-lg font-semibold">{t}</dt><dd className="mt-1.5 max-w-[48ch] text-soft">{d}</dd></div>)}</dl>
          <p className="mt-9"><Link href="/connect" className="group inline-flex items-center gap-1.5 font-medium text-accent-text">How to connect Claude<ArrowRight size={16} aria-hidden className="transition-transform group-hover:translate-x-1" /></Link></p>
        </section>

        <section id="pricing" className="scroll-mt-6 border-t border-line py-16 sm:py-24"><div className="grid gap-x-14 gap-y-9 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
          <div><h2 className={H2}>Proposed pricing</h2><p className="mt-4 max-w-[40ch] text-soft">Planned prices, not final ones. Everything is free during this preview and no payment details are taken.</p></div>
          <div className="divide-y divide-line border-y border-line">{PLANS.map(([n, price, a]) => <div key={n} className="grid gap-x-8 gap-y-1 py-5 sm:grid-cols-[6rem_9rem_1fr]"><h3 className="font-semibold">{n}</h3><p className="num font-medium">{price}</p><p className="text-soft">{a}</p></div>)}</div>
        </div></section>

        <section className="mb-16 rounded-xl bg-accent px-6 py-14 text-white sm:mb-24 sm:px-14 sm:py-20">
          <h2 className="max-w-[16ch] text-4xl font-bold tracking-[-0.045em] sm:text-6xl">Make your next move count.</h2>
          <div className="mt-8"><ButtonLink href={user ? "/journeys/new" : "/register"} className="!min-h-12 !border-white !bg-white !px-6 !text-base !text-[#5341d6] hover:!bg-white/90">Start your journey<ArrowRight size={18} aria-hidden className="transition-transform duration-200 group-hover/btn:translate-x-1" /></ButtonLink></div>
        </section>
      </main>
      <footer className="flex flex-wrap items-start justify-between gap-6 border-t border-line py-10 text-sm text-soft"><div><Wordmark className="text-ink" /><p className="mt-2.5">Every beginning, figured out.</p></div>
        <div className="flex flex-wrap gap-x-6 gap-y-2"><Link href="/connect" className="hover:text-ink">Connect Claude</Link><Link href="/privacy" className="hover:text-ink">Privacy</Link>{contact && <a href={`mailto:${contact}`} className="hover:text-ink">{contact}</a>}<a href="https://github.com/sawantgit" className="hover:text-ink">Contact on GitHub</a></div></footer>
    </div>
  );
}
