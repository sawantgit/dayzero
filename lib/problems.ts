import { many } from "./db";
/** Counts a failure for the admin pages. Anything in the path that could be an id or a secret link is removed. */
export async function recordProblem(place: string) {
  const safe = place.split("/").map((s) => (s.length > 24 || /\d/.test(s) ? ":id" : s)).join("/").slice(0, 120);
  await many(`WITH old AS (DELETE FROM app_errors WHERE created_at < now() - interval '30 days') INSERT INTO app_errors (place) VALUES ($1)`, [safe]).catch(() => {}); // the database may be what failed
}
