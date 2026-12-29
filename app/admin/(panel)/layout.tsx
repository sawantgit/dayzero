import type { Metadata } from "next";
import { Shell } from "@/components/shell";
import { requireAdmin } from "@/lib/admin";

export const metadata: Metadata = { robots: { index: false, follow: false } };
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const u = await requireAdmin();
  return <Shell name={u.name} workspace={u.workspace_name} sandbox={!!u.sandbox_expires_at} admin>{children}</Shell>;
}
