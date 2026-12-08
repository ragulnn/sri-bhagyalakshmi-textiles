-- Least privilege for the application's database login.
--
-- If the restricted role `textiles_app` exists (created by database/init/01-app-role.sh on the first start of
-- the Docker database, or by database/hardening.sql elsewhere), give it exactly what the app needs here, so a
-- fresh database is locked down from the very first start:
--   * read/write the application tables (row-level security still decides which rows),
--   * only ADD to the audit log (no UPDATE / DELETE / TRUNCATE),
--   * only READ schema_migrations,
--   * tables created by later migrations are granted automatically.
-- If the role does not exist this does nothing, so existing setups are unaffected. Safe to re-run.
DO $$
DECLARE s text := current_schema();
BEGIN
  IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'textiles_app') THEN
    EXECUTE format('GRANT USAGE ON SCHEMA %I TO textiles_app', s);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA %I TO textiles_app', s);
    EXECUTE format('GRANT USAGE, SELECT, UPDATE ON ALL SEQUENCES IN SCHEMA %I TO textiles_app', s);
    EXECUTE format('ALTER DEFAULT PRIVILEGES IN SCHEMA %I GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO textiles_app', s);
    EXECUTE format('ALTER DEFAULT PRIVILEGES IN SCHEMA %I GRANT USAGE, SELECT, UPDATE ON SEQUENCES TO textiles_app', s);
    EXECUTE format('REVOKE UPDATE, DELETE, TRUNCATE ON %I.audit_log FROM textiles_app', s);
    EXECUTE format('REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON %I.schema_migrations FROM textiles_app', s);
  END IF;
END $$;
