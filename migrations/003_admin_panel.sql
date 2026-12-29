-- Account pausing, page speed and error counts for the owner's admin pages.
ALTER TABLE users ADD COLUMN suspended_at timestamptz;
ALTER TABLE visits ADD COLUMN load_ms integer, ADD COLUMN load_page text;

-- Which part of the site failed and when. No address, message or person is kept.
CREATE TABLE app_errors (
  id bigserial PRIMARY KEY,
  place text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX app_errors_created_idx ON app_errors (created_at DESC);
ALTER TABLE app_errors ENABLE ROW LEVEL SECURITY;
