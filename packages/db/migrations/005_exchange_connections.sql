CREATE TABLE IF NOT EXISTS exchange_connections (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  exchange text NOT NULL CHECK (exchange IN ('indodax')),
  api_key text NOT NULL,
  api_secret_hash text NOT NULL, -- store encrypted/hashed secret
  api_secret_iv text NOT NULL, -- IV for decryption
  permissions text[] NOT NULL DEFAULT '{}', -- e.g., ['read', 'trade']
  is_active boolean NOT NULL DEFAULT true,
  last_sync_at timestamptz,
  last_sync_error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, exchange)
);

CREATE INDEX IF NOT EXISTS exchange_connections_user_idx ON exchange_connections (user_id);

-- Function to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$ language 'plpgsql';

CREATE TRIGGER update_exchange_connections_updated_at
    BEFORE UPDATE ON exchange_connections
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();
