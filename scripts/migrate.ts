import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { many, pool, tx } from "../lib/db";

const dir = path.join(import.meta.dirname, "../migrations");
await tx(async (db) => {
  await db.query("SELECT pg_advisory_xact_lock(727001)"); // one deploy migrates at a time
  await db.query("CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())");
  const done = new Set((await many<{ name: string }>("SELECT name FROM schema_migrations", [], db)).map((r) => r.name));
  for (const f of readdirSync(dir).filter((f) => f.endsWith(".sql")).sort()) {
    if (done.has(f)) continue;
    await db.query(readFileSync(path.join(dir, f), "utf8"));
    await db.query("INSERT INTO schema_migrations (name) VALUES ($1)", [f]);
    console.log("applied", f);
  }
});
await pool().end();
