#!/bin/sh
# Runs once, when the database volume is first created (official postgres image: /docker-entrypoint-initdb.d).
# Creates the restricted login the backend uses at runtime. POSTGRES_USER is a SUPERUSER, and superusers
# bypass row-level security, so the app must NOT connect as that user. POSTGRES_USER is used only for
# schema migrations (MIGRATION_DATABASE_URL). The table grants are applied by backend migration 005.
set -eu
: "${APP_DB_PASSWORD:?Set APP_DB_PASSWORD in .env}"
psql -v ON_ERROR_STOP=1 -v app_password="$APP_DB_PASSWORD" --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" <<'SQL'
CREATE ROLE textiles_app LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS PASSWORD :'app_password';
REVOKE ALL ON SCHEMA public FROM PUBLIC;
GRANT USAGE ON SCHEMA public TO textiles_app;
SQL
