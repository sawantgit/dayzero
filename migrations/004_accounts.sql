-- Password resets in the login history, and which browser and town a login came from. The IP address itself is not kept.
ALTER TABLE logins DROP CONSTRAINT logins_kind_check;
ALTER TABLE logins ADD CONSTRAINT logins_kind_check CHECK (kind IN ('signup','login','demo','reset'));
ALTER TABLE logins ADD COLUMN device text, ADD COLUMN place text;

-- A demo is deleted after 24 hours. This keeps what the admin pages showed about it, never what was typed into it.
CREATE TABLE ended_demos (
  id uuid PRIMARY KEY,
  opened_at timestamptz NOT NULL,
  last_seen timestamptz,
  ended_at timestamptz NOT NULL DEFAULT now(),
  device text,
  place text,
  changes integer NOT NULL,
  tasks integer NOT NULL,
  tasks_done integer NOT NULL,
  documents integer NOT NULL,
  claude boolean NOT NULL
);
CREATE INDEX ended_demos_opened_idx ON ended_demos (opened_at DESC);
ALTER TABLE ended_demos ENABLE ROW LEVEL SECURITY;
