import { one } from "@/lib/db";
export const dynamic = "force-dynamic";
export async function GET() {
  try {
    await one("SELECT 1 FROM schema_migrations LIMIT 1");
    return Response.json({ status: "ok", database: "ok" }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    console.error("health check failed", e);
    return Response.json({ status: "error", database: "unreachable" }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
