# Deployment notes

1. Install Docker Engine or Docker Desktop with Docker Compose.
2. Copy `.env.example` to `.env`; set strong unique database and admin passwords.
3. Run `docker compose up --build -d` from the repository root.
4. Verify with `docker compose ps` and `docker compose logs -f backend`.
5. Open the site at `http://localhost:8080`.

For a public deployment, put the site behind HTTPS, use managed secrets rather than committing `.env`, restrict database network access, configure backups for both named volumes, and test restoration. The current PostgreSQL migration imports the legacy JSON snapshot, not the previous SQLite database file.


---

# Azure Container Apps: checklist for this release

This release moves all business data into PostgreSQL, adds row-level security, an append-only audit log, shared
rate limits and a strict Content-Security-Policy. Work through these in order. `SECURITY.md` explains each item.

## A. Before the first deploy

- [ ] **Secrets are real.** The backend now refuses to start in production if `ADMIN_PASSWORD` is unset, `admin123`
      or shorter than 8 characters (12+ recommended), if `DATABASE_URL` is missing or contains `change-me`, or if
      `WEBHOOK_SECRET` is set but shorter than 16 characters. Check the `sbt-backend` secrets **before** deploying.
- [ ] **Take a database backup** (and a copy of the `/data` volume if one is mounted).
- [ ] **Keep `/data` mounted on `sbt-backend` for the first start** of this version. It imports the old
      `users.json`, `orders.json`, `enquiries.json`, `site-settings.json` and `admin.json` into PostgreSQL, once. If the
      old volume is not mounted, nothing is imported and you start with empty customers/orders.
- [ ] **Set these on `sbt-backend`:**

| Setting | Value |
|---|---|
| `AUDIT_HMAC_KEY` (secret) | `openssl rand -hex 32`. Makes the audit log tamper-evident. Keep it; losing it means old entries cannot be verified. |
| `FORCE_HTTPS` | `true` (also on `sbt-frontend`). |
| `TRUST_PROXY` | The number of proxies between the visitor and the backend process (frontend ingress, the Nginx container, the backend ingress: possibly `3`, but **verify, do not assume**). After deploying, trigger a failed admin login and read the audit entry: its `ip` must be your own public address, not an Azure-internal one. Too low a number makes every visitor share one address, so the login limits lock everyone out together. |
| `DATABASE_SSL` | `require` for Azure Database for PostgreSQL. |
| `CORS_ALLOWED_ORIGINS` | Leave unset (same-origin through Nginx). If you set it, include the site's own public origin. |

## B. Roll out the Content-Security-Policy in two steps

The storefront was converted automatically (inline handlers to `data-` attributes, Tailwind compiled at build time)
and tested in a simulated browser, **not in a real one**.

1. Deploy `sbt-frontend` with **`CSP_REPORT_ONLY=true`**. The browser reports problems but blocks nothing.
2. Open the storefront and the admin portal with the browser console open. Click through: filters, colour swatches,
   product modal, bag, wishlist, search, account, mobile menu, every admin tab. Look for
   "Content-Security-Policy-Report-Only" messages.
3. When the console is clean, **remove `CSP_REPORT_ONLY`** (or set it to `false`) and redeploy to enforce.

## C. Restrict the database login (recommended, right after the first successful deploy)

Superusers bypass row-level security, and the backend warns in its log while it still connects as one.

1. Connect as the database administrator and run
   `psql "$ADMIN_DATABASE_URL" -v app_password="'<long random password>'" -f database/hardening.sql`.
2. Set `DATABASE_URL` on `sbt-backend` to `postgres://textiles_app:<password>@<host>:5432/<db>`.
3. Set `MIGRATION_DATABASE_URL` to the administrator's URL (used only at startup, to apply future migrations), or run
   `node --import tsx scripts/migrate.ts` as a release step.
4. Restart. The "bypasses row-level security" warning disappears.
5. **After every upgrade that adds a table** (this release adds `storefront`), run `database/hardening.sql` again. It is safe to repeat. Without it the restricted login has no permission on the new table, the catalogue cannot load, and the page shows its built-in starter catalogue.

## D. After deploying

- [ ] `GET /healthz` returns `ok`; `GET /readyz` returns `ready` (503 means the database is unreachable).
- [ ] Log in to the admin portal; save a catalogue change; confirm an `AUDIT {...}` line appears in the container logs.
- [ ] Verify the audit chain: `DATABASE_URL=... AUDIT_HMAC_KEY=... node --import tsx scripts/verify-audit.ts` prints `OK`.
- [ ] Once happy, delete the `*.imported` files from `/data` (they hold customer data and password hashes).
- [ ] If you scale to several replicas, nothing else is needed: sessions, rate limits and stock are shared.

## E. Running the tests and the pipeline

| What | Command | Needs |
|---|---|---|
| Backend type check | `cd backend && npm ci && npm run typecheck` | Node 22 |
| Backend tests (incl. database, row-level security, replicas) | `cd backend && scripts/with-test-db.sh npm test` | Docker. Or set `TEST_DATABASE_URL` to any PostgreSQL superuser URL and run `npm test`; without it, the database tests are skipped. |
| API integration tests | `docker compose -p sbt-ci-test -f compose.test.yaml up --build -d --wait && npm --prefix backend run test:integration` | Docker |
| Frontend build + tests + coverage | `cd frontend && npm ci && npm run build && npm run test:coverage` | Node 22 |
| Secret scan | `gitleaks detect --source . --config .gitleaks.toml --redact --exit-code 1` | gitleaks |

The Jenkins pipeline (`Jenkinsfile`) runs these in order, then SonarQube, `npm audit`, Docker builds, Trivy and the
Container Apps deploy.
