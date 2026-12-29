CREATE TABLE users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL,
  name text NOT NULL,
  password_hash text NOT NULL,
  timezone text NOT NULL DEFAULT 'Asia/Kolkata',
  onboarded_at timestamptz,
  sandbox_expires_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX users_email_key ON users (lower(email));
CREATE INDEX users_sandbox_idx ON users (sandbox_expires_at) WHERE sandbox_expires_at IS NOT NULL;

CREATE TABLE sessions (
  token_hash text PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX sessions_user_idx ON sessions (user_id);

CREATE TABLE workspaces (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
  name text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX workspaces_owner_idx ON workspaces (owner_id);

CREATE TABLE journeys (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES workspaces ON DELETE CASCADE,
  -- Journeys other than launching a business can be added without a schema change.
  kind text NOT NULL DEFAULT 'business_launch',
  title text NOT NULL CHECK (length(title) BETWEEN 1 AND 160),
  business_type text NOT NULL DEFAULT '',
  description text NOT NULL DEFAULT '',
  project_description text NOT NULL DEFAULT '',
  location text NOT NULL DEFAULT '',
  currency text NOT NULL DEFAULT 'INR' CHECK (currency ~ '^[A-Z]{3}$'),
  budget numeric(14,2) CHECK (budget >= 0),
  target_date date,
  stage text NOT NULL DEFAULT 'idea' CHECK (stage IN ('idea','validating','setting_up','ready','open')),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','paused','completed','archived')),
  revision integer NOT NULL DEFAULT 1,
  idempotency_key text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (workspace_id, idempotency_key)
);
CREATE INDEX journeys_workspace_idx ON journeys (workspace_id, updated_at DESC);

CREATE TABLE phases (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  journey_id uuid NOT NULL REFERENCES journeys ON DELETE CASCADE,
  name text NOT NULL CHECK (length(name) BETWEEN 1 AND 160),
  description text NOT NULL DEFAULT '',
  position integer NOT NULL,
  idempotency_key text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, journey_id),
  UNIQUE (journey_id, idempotency_key)
);
CREATE INDEX phases_journey_idx ON phases (journey_id, position);

CREATE TABLE tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  journey_id uuid NOT NULL REFERENCES journeys ON DELETE CASCADE,
  phase_id uuid NOT NULL,
  title text NOT NULL CHECK (length(title) BETWEEN 1 AND 240),
  description text NOT NULL DEFAULT '',
  category text NOT NULL DEFAULT '',
  priority text NOT NULL DEFAULT 'medium' CHECK (priority IN ('low','medium','high','urgent')),
  status text NOT NULL DEFAULT 'todo' CHECK (status IN ('todo','in_progress','completed')),
  due_date date,
  estimated_cost numeric(14,2) CHECK (estimated_cost >= 0),
  actual_cost numeric(14,2) CHECK (actual_cost >= 0),
  assignee text NOT NULL DEFAULT '',
  notes text NOT NULL DEFAULT '',
  position integer NOT NULL,
  completed_at timestamptz,
  idempotency_key text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, journey_id),
  UNIQUE (journey_id, idempotency_key),
  -- A task can only sit in a phase of its own journey.
  FOREIGN KEY (phase_id, journey_id) REFERENCES phases (id, journey_id) ON DELETE CASCADE
);
CREATE INDEX tasks_journey_idx ON tasks (journey_id, phase_id, position);
CREATE INDEX tasks_due_idx ON tasks (due_date) WHERE status <> 'completed';

CREATE TABLE task_dependencies (
  journey_id uuid NOT NULL,
  task_id uuid NOT NULL,
  depends_on_id uuid NOT NULL,
  PRIMARY KEY (task_id, depends_on_id),
  CHECK (task_id <> depends_on_id),
  -- Both ends must belong to the same journey.
  FOREIGN KEY (task_id, journey_id) REFERENCES tasks (id, journey_id) ON DELETE CASCADE,
  FOREIGN KEY (depends_on_id, journey_id) REFERENCES tasks (id, journey_id) ON DELETE CASCADE
);
CREATE INDEX task_dependencies_journey_idx ON task_dependencies (journey_id);
CREATE INDEX task_dependencies_reverse_idx ON task_dependencies (depends_on_id);

CREATE TABLE budget_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  journey_id uuid NOT NULL REFERENCES journeys ON DELETE CASCADE,
  task_id uuid,
  category text NOT NULL CHECK (length(category) BETWEEN 1 AND 80),
  description text NOT NULL DEFAULT '',
  estimated_amount numeric(14,2) NOT NULL DEFAULT 0 CHECK (estimated_amount >= 0),
  actual_amount numeric(14,2) CHECK (actual_amount >= 0),
  payment_status text NOT NULL DEFAULT 'unpaid' CHECK (payment_status IN ('unpaid','partially_paid','paid')),
  vendor text NOT NULL DEFAULT '',
  idempotency_key text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (journey_id, idempotency_key),
  FOREIGN KEY (task_id, journey_id) REFERENCES tasks (id, journey_id) ON DELETE SET NULL (task_id)
);
CREATE INDEX budget_items_journey_idx ON budget_items (journey_id, created_at);

CREATE TABLE documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  journey_id uuid NOT NULL REFERENCES journeys ON DELETE CASCADE,
  task_id uuid,
  name text NOT NULL CHECK (length(name) BETWEEN 1 AND 200),
  category text NOT NULL DEFAULT 'General',
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','ready','submitted','approved')),
  mime_type text NOT NULL,
  size_bytes integer NOT NULL,
  content bytea NOT NULL,
  idempotency_key text,
  uploaded_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (journey_id, idempotency_key),
  FOREIGN KEY (task_id, journey_id) REFERENCES tasks (id, journey_id) ON DELETE SET NULL (task_id)
);
CREATE INDEX documents_journey_idx ON documents (journey_id, uploaded_at DESC);

CREATE TABLE activity_events (
  id bigserial PRIMARY KEY,
  journey_id uuid NOT NULL REFERENCES journeys ON DELETE CASCADE,
  user_id uuid REFERENCES users ON DELETE SET NULL,
  source text NOT NULL DEFAULT 'web',
  kind text NOT NULL,
  summary text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX activity_journey_idx ON activity_events (journey_id, id DESC);

CREATE TABLE share_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  journey_id uuid NOT NULL REFERENCES journeys ON DELETE CASCADE,
  token text NOT NULL UNIQUE,
  access_type text NOT NULL CHECK (access_type IN ('plan','plan_and_budget')),
  created_at timestamptz NOT NULL DEFAULT now(),
  revoked_at timestamptz
);
CREATE INDEX share_links_journey_idx ON share_links (journey_id);

CREATE TABLE saved_shares (
  user_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
  share_link_id uuid NOT NULL REFERENCES share_links ON DELETE CASCADE,
  saved_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, share_link_id)
);

-- Connections from Claude (OAuth 2.1 public clients, PKCE only).
CREATE TABLE oauth_clients (
  id text PRIMARY KEY,
  name text NOT NULL,
  redirect_uris text[] NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE oauth_codes (
  code_hash text PRIMARY KEY,
  client_id text NOT NULL REFERENCES oauth_clients ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
  redirect_uri text NOT NULL,
  code_challenge text NOT NULL,
  expires_at timestamptz NOT NULL,
  used_at timestamptz,
  family_id uuid NOT NULL DEFAULT gen_random_uuid()
);
CREATE TABLE oauth_tokens (
  token_hash text PRIMARY KEY,
  kind text NOT NULL CHECK (kind IN ('access','refresh')),
  family_id uuid NOT NULL,
  client_id text NOT NULL REFERENCES oauth_clients ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
  expires_at timestamptz NOT NULL,
  used_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX oauth_tokens_user_idx ON oauth_tokens (user_id, client_id);
CREATE INDEX oauth_tokens_family_idx ON oauth_tokens (family_id);

CREATE TABLE api_tokens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
  name text NOT NULL,
  token_hash text NOT NULL UNIQUE,
  hint text NOT NULL,
  last_used_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX api_tokens_user_idx ON api_tokens (user_id);

CREATE TABLE rate_limits (
  key text PRIMARY KEY,
  count integer NOT NULL,
  resets_at timestamptz NOT NULL
);

-- The app connects as the table owner and enforces tenancy in lib/services. Turning on row
-- level security with no policies denies every other database role by default (for example
-- the public API roles some Postgres hosts add).
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['users','sessions','workspaces','journeys','phases','tasks','task_dependencies',
    'budget_items','documents','activity_events','share_links','saved_shares','oauth_clients','oauth_codes',
    'oauth_tokens','api_tokens','rate_limits']
  LOOP EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t); END LOOP;
END $$;
