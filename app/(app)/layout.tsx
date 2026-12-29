import { Shell } from "@/components/shell";
import { showsAdmin } from "@/lib/admin";
import { requirePageUser } from "@/lib/auth";
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const u = await requirePageUser();
  return <Shell name={u.name} workspace={u.workspace_name} sandbox={!!u.sandbox_expires_at} admin={await showsAdmin(u)}>{children}</Shell>;
}
