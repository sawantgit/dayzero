import type { Metadata, Viewport } from "next";
import "./globals.css";
import { Feedback } from "@/components/feedback";
import { Pulse } from "@/components/pulse";
import { BOOT } from "@/lib/prefs";
import { appUrl } from "@/lib/url";

export const metadata: Metadata = {
  metadataBase: new URL(appUrl()),
  title: { default: "DayZero: every beginning, figured out", template: "%s | DayZero" },
  description: "Turn your intentions into clear plans. DayZero turns what you want to start into an ordered journey with tasks, a budget and documents. Works on its own or with Claude.",
};
export const viewport: Viewport = { themeColor: [{ media: "(prefers-color-scheme: light)", color: "#f8f8fa" }, { media: "(prefers-color-scheme: dark)", color: "#111114" }], width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: BOOT }} /></head>
      <body className="min-h-dvh font-sans antialiased"><Feedback>{children}</Feedback><Pulse /></body>
    </html>
  );
}
