/** Figures about one account, `u`, for the admin pages. Counts and times only: never what is in a plan or a document. */
export const LAST_SEEN = `greatest((SELECT max(last_seen_at) FROM visits WHERE user_id = u.id), (SELECT max(created_at) FROM logins WHERE user_id = u.id), (SELECT max(created_at) FROM sessions WHERE user_id = u.id))`;
export const USES_CLAUDE = `(EXISTS (SELECT 1 FROM oauth_tokens WHERE user_id = u.id AND kind = 'refresh' AND revoked_at IS NULL AND expires_at > now()) OR EXISTS (SELECT 1 FROM api_tokens WHERE user_id = u.id))`;
/** What the person did. A demo's example plan is written before its first login, so it does not count. */
export const DID = `a.user_id = u.id AND (u.sandbox_expires_at IS NULL OR a.created_at > (SELECT min(created_at) FROM logins WHERE user_id = u.id))`;
export const CHANGES = `(SELECT count(*) FROM activity_events a WHERE ${DID})`;
export const COUNTS = `LATERAL (
  SELECT (SELECT count(*) FROM tasks t WHERE t.journey_id = ANY (js)) AS tasks, (SELECT count(*) FROM tasks t WHERE t.journey_id = ANY (js) AND t.status = 'completed') AS tasks_done,
    (SELECT count(*) FROM documents d WHERE d.journey_id = ANY (js)) AS documents, (SELECT coalesce(sum(d.size_bytes), 0) FROM documents d WHERE d.journey_id = ANY (js)) AS document_bytes,
    (SELECT count(*) FROM share_links s WHERE s.journey_id = ANY (js) AND s.revoked_at IS NULL) AS share_links
  FROM (SELECT ARRAY(SELECT j.id FROM journeys j JOIN workspaces w ON w.id = j.workspace_id WHERE w.owner_id = u.id) AS js) x)`;
