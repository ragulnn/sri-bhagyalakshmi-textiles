-- Customers, sessions, orders, enquiries, settings, admin state, audit log, rate limits, webhook replay.
-- Everything that used to live in JSON files under /data now lives here, so any number of replicas can
-- serve any request and nothing is lost when a container restarts.

CREATE TABLE users (
  id          TEXT PRIMARY KEY CHECK (id ~ '^[a-f0-9]{16}$'),
  name        TEXT NOT NULL,
  phone       TEXT NOT NULL UNIQUE,
  email       TEXT NOT NULL DEFAULT '',
  address     TEXT NOT NULL DEFAULT '',
  pw_salt     TEXT NOT NULL,
  pw_hash     TEXT NOT NULL,
  favourites  JSONB NOT NULL DEFAULT '[]',
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE customer_sessions (
  token_hash  TEXT PRIMARY KEY,
  user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at  TIMESTAMPTZ NOT NULL
);
CREATE INDEX customer_sessions_user ON customer_sessions (user_id);
CREATE INDEX customer_sessions_exp  ON customer_sessions (expires_at);

CREATE SEQUENCE order_number_seq START 1001;
CREATE TABLE orders (
  id               TEXT PRIMARY KEY CHECK (id ~ '^[a-f0-9]{16}$'),
  number           BIGINT NOT NULL UNIQUE DEFAULT nextval('order_number_seq'),
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  status           TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new','confirmed','shipped','delivered','cancelled')),
  customer         JSONB NOT NULL,
  user_id          TEXT REFERENCES users(id) ON DELETE SET NULL,
  items            JSONB NOT NULL,
  coupon           TEXT NOT NULL DEFAULT '',
  discount_percent DOUBLE PRECISION NOT NULL DEFAULT 0,
  subtotal         DOUBLE PRECISION NOT NULL,
  discount         DOUBLE PRECISION NOT NULL,
  shipping         DOUBLE PRECISION NOT NULL,
  total            DOUBLE PRECISION NOT NULL
);
CREATE INDEX orders_user ON orders (user_id, number DESC);

CREATE SEQUENCE enquiry_number_seq START 1;
CREATE TABLE enquiries (
  id          TEXT PRIMARY KEY CHECK (id ~ '^[a-f0-9]{16}$'),
  number      BIGINT NOT NULL UNIQUE DEFAULT nextval('enquiry_number_seq'),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  status      TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new','contacted','closed')),
  name        TEXT NOT NULL,
  business    TEXT NOT NULL,
  city        TEXT NOT NULL,
  phone       TEXT NOT NULL,
  category    TEXT NOT NULL DEFAULT '',
  quantity    TEXT NOT NULL DEFAULT '',
  note        TEXT NOT NULL DEFAULT ''
);

CREATE TABLE site_settings (
  id          INTEGER PRIMARY KEY CHECK (id = 1),
  data        JSONB NOT NULL,
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE admin_config (
  id          INTEGER PRIMARY KEY CHECK (id = 1),
  data        JSONB NOT NULL DEFAULT '{}'
);
CREATE TABLE admin_sessions (
  token_hash  TEXT PRIMARY KEY,
  id          TEXT NOT NULL,
  ip          TEXT NOT NULL DEFAULT '',
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at  TIMESTAMPTZ NOT NULL
);
CREATE INDEX admin_sessions_exp ON admin_sessions (expires_at);
CREATE TABLE admin_challenges (
  token_hash  TEXT PRIMARY KEY,
  fails       INTEGER NOT NULL DEFAULT 0,
  expires_at  TIMESTAMPTZ NOT NULL
);

-- Append-only audit log. `line` is the exact serialised entry the hash was computed over.
CREATE TABLE audit_log (
  seq         BIGINT PRIMARY KEY,
  hash        TEXT NOT NULL,
  line        TEXT NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE FUNCTION audit_log_is_append_only() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'audit_log is append-only (% blocked)', TG_OP USING ERRCODE = 'insufficient_privilege';
END $$;
CREATE TRIGGER audit_log_no_change BEFORE UPDATE OR DELETE ON audit_log
  FOR EACH ROW EXECUTE FUNCTION audit_log_is_append_only();
CREATE TRIGGER audit_log_no_truncate BEFORE TRUNCATE ON audit_log
  FOR EACH STATEMENT EXECUTE FUNCTION audit_log_is_append_only();

CREATE TABLE rate_hits (
  key  TEXT NOT NULL,
  at   TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX rate_hits_key_at ON rate_hits (key, at);
CREATE INDEX rate_hits_at ON rate_hits (at);

CREATE TABLE webhook_events (
  event_id    TEXT PRIMARY KEY,
  expires_at  TIMESTAMPTZ NOT NULL
);
