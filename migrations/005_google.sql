-- Google sign-in. google_id is Google's own id for the person, which never changes; their email can.
-- email_verified_at is set once someone proves they receive mail at the address, by a code or through Google.
ALTER TABLE users ADD COLUMN google_id text, ADD COLUMN email_verified_at timestamptz;
CREATE UNIQUE INDEX users_google_idx ON users (google_id);
