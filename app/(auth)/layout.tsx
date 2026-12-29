import Link from "next/link";
import { ThemeButton } from "@/components/theme-button";
import { Wordmark } from "@/components/ui";
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div className="mx-auto flex w-full max-w-sm flex-col px-5 py-7">
        <div className="flex items-center justify-between"><Link href="/" className="rounded-md"><Wordmark /></Link><ThemeButton /></div>
        <main className="my-auto py-12">{children}</main>
        <p className="text-sm text-soft"><Link href="/privacy" className="underline underline-offset-2 hover:text-ink">What DayZero records</Link></p>
      </div>
      <aside aria-hidden className="relative hidden overflow-hidden bg-accent lg:block">
        <svg viewBox="0 0 100 100" className="absolute -right-[18%] -bottom-[14%] w-[105%]"><circle cx="50" cy="50" r="37" fill="none" stroke="#fff" strokeOpacity="0.16" strokeWidth="20" /><path d="M50 13a37 37 0 0 1 35.2 48.4" fill="none" stroke="#fff" strokeWidth="20" /></svg>
        <p className="absolute top-14 left-12 max-w-[9ch] text-6xl leading-[0.95] font-bold tracking-[-0.055em] text-white xl:text-7xl">Every beginning, figured out.</p>
      </aside>
    </div>
  );
}
