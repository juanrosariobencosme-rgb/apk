CREATE TABLE IF NOT EXISTS app_users (
  id UUID PRIMARY KEY,
  role TEXT NOT NULL CHECK (role IN ('buyer', 'producer')),
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  phone TEXT NOT NULL UNIQUE,
  password_salt TEXT,
  password_hash TEXT,
  google_uid TEXT,
  profile JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (
    (password_salt IS NULL AND password_hash IS NULL) OR
    (password_salt IS NOT NULL AND password_hash IS NOT NULL)
  ),
  CHECK (
    (password_salt IS NOT NULL AND password_hash IS NOT NULL) OR google_uid IS NOT NULL
  )
);

ALTER TABLE app_users ADD COLUMN IF NOT EXISTS google_uid TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS app_users_google_uid_idx
  ON app_users(google_uid)
  WHERE google_uid IS NOT NULL;

CREATE TABLE IF NOT EXISTS auth_sessions (
  token_hash TEXT PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS auth_sessions_user_id_idx
  ON auth_sessions(user_id);

CREATE INDEX IF NOT EXISTS auth_sessions_expires_at_idx
  ON auth_sessions(expires_at);

CREATE TABLE IF NOT EXISTS app_state (
  id SMALLINT PRIMARY KEY CHECK (id = 1),
  state JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
