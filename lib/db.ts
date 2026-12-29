import { Pool, types, type PoolClient, type QueryResultRow } from "pg";

types.setTypeParser(1082, (v) => v); // date -> "YYYY-MM-DD", never a timezone-shifted Date
types.setTypeParser(1700, Number); // numeric(14,2) fits a double exactly at two decimals
types.setTypeParser(20, Number);

export function databaseUrl() {
  const url = process.env.DATABASE_URL || process.env.POSTGRES_URL;
  if (!url) throw new Error("DATABASE_URL is not set. Point it at a PostgreSQL 15+ database.");
  return url;
}

const g = globalThis as unknown as { __dzPool?: Pool };
export function pool() {
  if (!g.__dzPool) {
    g.__dzPool = new Pool({ connectionString: databaseUrl(), max: 5, idleTimeoutMillis: 10_000, connectionTimeoutMillis: 10_000 });
    g.__dzPool.on("error", (e) => console.error("idle database client error", e.message));
  }
  return g.__dzPool;
}

export type Db = Pick<PoolClient, "query">;

export async function many<T extends QueryResultRow>(sql: string, params: unknown[] = [], db: Db = pool() as unknown as Db): Promise<T[]> {
  return (await db.query<T>(sql, params)).rows;
}
export async function one<T extends QueryResultRow>(sql: string, params: unknown[] = [], db?: Db): Promise<T | undefined> {
  return (await many<T>(sql, params, db))[0];
}
export async function tx<T>(fn: (db: PoolClient) => Promise<T>): Promise<T> {
  const client = await pool().connect();
  try {
    await client.query("BEGIN");
    const out = await fn(client);
    await client.query("COMMIT");
    return out;
  } catch (e) {
    await client.query("ROLLBACK").catch(() => {});
    throw e;
  } finally {
    client.release();
  }
}
