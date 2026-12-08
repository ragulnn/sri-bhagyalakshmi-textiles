-- Least-privilege database access for the application.
--
-- Row-level security itself is part of the schema (backend/migrations/003) and needs nothing from this
-- script. This script creates the restricted login the app should connect as, and takes away everything it
-- does not need.
--
-- Run ONCE as the database owner/administrator, after the app has started at least once with the owner's
-- credentials (so the tables exist; or run `npm run migrate` first):
--
--   psql "$ADMIN_DATABASE_URL" -v app_password="'a-long-random-password'" -f database/hardening.sql
--
-- Then run the app with:
--   DATABASE_URL=postgres://textiles_app:<password>@<host>:5432/<db>          (restricted, used at runtime)
--   MIGRATION_DATABASE_URL=postgres://<owner>:...@<host>:5432/<db>            (only needed when releasing a
--                                                                              version that adds migrations)
--
-- What the app role can and cannot do afterwards:
--   * cannot create, alter or drop tables, create roles, or touch any other schema or database
--   * can read and write the application tables, but ONLY the rows the row-level-security policies allow for
--     the role the app declares for each request (customer, admin, guest, system)
--   * can add to the audit log but cannot update, delete or truncate it (no privilege, no policy, plus a trigger)
-- Safe to re-run.

\set ON_ERROR_STOP on

DO $$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'textiles_app') THEN
    CREATE ROLE textiles_app LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
  END IF;
END $$;
ALTER ROLE textiles_app PASSWORD :app_password;

REVOKE ALL ON SCHEMA public FROM PUBLIC;
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM PUBLIC;
GRANT USAGE ON SCHEMA public TO textiles_app;

-- Everything the app reads and writes...
GRANT SELECT, INSERT, UPDATE, DELETE ON
  store_state, saree_inventory, saree_categories, storefront,
  users, customer_sessions, orders, enquiries,
  site_settings, admin_config, admin_sessions, admin_challenges,
  rate_hits, webhook_events
TO textiles_app;
-- ...except the audit log, which is append-and-read only.
GRANT SELECT, INSERT ON audit_log TO textiles_app;
REVOKE UPDATE, DELETE, TRUNCATE ON audit_log FROM textiles_app;

-- schema_migrations is only read at startup (to see whether anything is pending).
GRANT SELECT ON schema_migrations TO textiles_app;

-- Order/enquiry numbers; UPDATE is needed only for the one-time import of the old JSON data (setval).
GRANT USAGE, SELECT, UPDATE ON ALL SEQUENCES IN SCHEMA public TO textiles_app;
