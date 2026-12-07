-- Shared application state for STATE_BACKEND=postgres.
-- Same shape as the Supabase app_state table: one main document
-- (id = SUPABASE_STATE_ID, default 'scd-transport'), content-addressed chunk
-- rows ('scd-transport:jobs:0:<sha256>') and the sign-in session row
-- ('scd-transport:auth-sessions').  updated_at is the version used by the
-- compare-and-swap save, so it must keep full timestamptz precision.
CREATE TABLE IF NOT EXISTS app_state (
    id         text PRIMARY KEY,
    data       jsonb NOT NULL,
    updated_at timestamptz NOT NULL DEFAULT now()
);
