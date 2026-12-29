import Link from "next/link";
import { Wordmark } from "@/components/ui";
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto flex min-h-dvh max-w-sm flex-col px-5 py-8">
      <Link href="/" className="self-start"><Wordmark /></Link>
      <main className="my-auto py-12">{children}</main>
    </div>
  );
}
