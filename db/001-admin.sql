CREATE TABLE IF NOT EXISTS bgm_catalog (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  revision integer NOT NULL DEFAULT 0,
  content jsonb NOT NULL
);

CREATE TABLE IF NOT EXISTS bgm_staff (
  id uuid PRIMARY KEY,
  email text UNIQUE NOT NULL CHECK (email = lower(email)),
  password_hash text NOT NULL,
  role text NOT NULL CHECK (role IN ('owner', 'staff')),
  enabled boolean NOT NULL DEFAULT true,
  must_change_password boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS bgm_single_owner ON bgm_staff (role) WHERE role = 'owner';

CREATE TABLE IF NOT EXISTS bgm_sessions (
  token_hash text PRIMARY KEY,
  staff_id uuid NOT NULL REFERENCES bgm_staff(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS bgm_sessions_staff ON bgm_sessions (staff_id);
CREATE INDEX IF NOT EXISTS bgm_sessions_expiry ON bgm_sessions (expires_at);

CREATE TABLE IF NOT EXISTS bgm_limits (
  key text PRIMARY KEY,
  attempts integer NOT NULL,
  expires_at timestamptz NOT NULL
);

CREATE TABLE IF NOT EXISTS bgm_audit (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  staff_id uuid NOT NULL REFERENCES bgm_staff(id),
  action text NOT NULL,
  record_id text NOT NULL,
  changed_at timestamptz NOT NULL DEFAULT now()
);
