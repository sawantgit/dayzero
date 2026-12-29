-- Owner's admin page: its own sessions, a login history and an anonymous "who is here now" record.
CREATE TABLE admin_sessions (
  token_hash text PRIMARY KEY,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE logins (
  id bigserial PRIMARY KEY,
  user_id uuid REFERENCES users ON DELETE SET NULL,
  kind text NOT NULL CHECK (kind IN ('signup','login','demo')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX logins_created_idx ON logins (created_at DESC);
CREATE INDEX logins_user_idx ON logins (user_id, created_at DESC);

-- One row per open tab. No IP address, device or full page address is kept.
CREATE TABLE visits (
  id uuid PRIMARY KEY,
  user_id uuid REFERENCES users ON DELETE SET NULL,
  page text NOT NULL,
  started_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX visits_seen_idx ON visits (last_seen_at DESC);
CREATE INDEX visits_started_idx ON visits (started_at);
CREATE INDEX visits_user_idx ON visits (user_id);

ALTER TABLE admin_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE logins ENABLE ROW LEVEL SECURITY;
ALTER TABLE visits ENABLE ROW LEVEL SECURITY;
