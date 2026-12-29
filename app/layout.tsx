import type { Metadata, Viewport } from "next";
import "./globals.css";
import { Feedback } from "@/components/feedback";
import { Pulse } from "@/components/pulse";
import { appUrl } from "@/lib/url";

export const metadata: Metadata = {
  metadataBase: new URL(appUrl()),
  title: { default: "DayZero: every beginning, figured out", template: "%s | DayZero" },
  description: "Turn the business you want to open into an ordered plan with tasks, dependencies, a budget and documents. Works on its own or with Claude.",
};
export const viewport: Viewport = { themeColor: "#f7f6f2", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-dvh font-sans antialiased"><Feedback>{children}</Feedback><Pulse /></body>
    </html>
  );
}
