# Security

How the security checklist is implemented, what is deliberately **not** covered, and the steps to switch on the
optional protections. Every statement below is backed by a test (`backend/tests`: `authz`, `rls`, `replicas`,
`audit`, `webhooks`, `legacy-import`, `security`, `upload`, `integration`; `frontend/tests`: `csp-lint`,
`dispatcher`, `build`).

## Before you deploy (read this first)

1. **Production checks run inside Docker.** The backend treats `NODE_ENV=production` as production, so it **refuses
   to start** if `ADMIN_PASSWORD` is unset, `admin123` or under 8 characters, if `DATABASE_URL` is unset or contains
   `change-me`, or if `WEBHOOK_SECRET` is under 16 characters.
2. **Set `AUDIT_HMAC_KEY`** (`openssl rand -hex 32`) so the audit log cannot be rewritten by anyone with database access.
3. **Set `FORCE_HTTPS=true`** on both containers (TLS is terminated by the Container Apps ingress).
4. **`TRUST_PROXY`** must equal the number of proxies in front of the backend, otherwise every visitor looks like the
   same IP and per-IP limits are shared by everyone.
5. **Roll the new Content-Security-Policy out in two steps.** Deploy the frontend with `CSP_REPORT_ONLY=true`, open the
   site and the admin portal, watch the browser console for "Content-Security-Policy-Report-Only" messages, then
   remove the variable to enforce. The page was converted automatically and tested in jsdom, **not in a real
   browser**, so do this visual pass.
6. **Set `APP_DB_PASSWORD`** in `.env` (a different long random password from `POSTGRES_PASSWORD`). Compose refuses to start without it.
7. **The database must be reachable by every replica** and migrations are applied automatically at startup (see below).

## Deploying on Azure Container Apps

- **Replicas:** any number. All shared state (customers, orders, sessions, admin sessions, settings, 2FA, audit
  log, rate limits, webhook replay) is in PostgreSQL. Product stock is changed under a row lock, so two replicas can
  never oversell (tested: 12 simultaneous orders for 3 pieces across two replicas sell exactly 3).
- **Probes:** liveness `GET /healthz`; readiness `GET /readyz` (answers 503 while the database is unreachable).
- **Shutdown:** on SIGTERM the backend finishes in-flight requests and writes pending audit entries.
- **Schema migrations** (`backend/migrations/*.sql`) run at startup, serialised by an advisory lock so replicas starting
  together are safe. For least privilege, run the app as the restricted role and give it the owner's credentials
  only for migrations: `MIGRATION_DATABASE_URL` (used only at startup), or run `node --import tsx scripts/migrate.ts` (the production image has no `npm`) as a release step.
- **First start after upgrading** imports the old JSON data automatically (see "Migrating"). Nothing else to do.
- **Storage:** Azure Blob (managed identity) for product photos, with the container's public access **off**.
  `/data` is only used for local photos when Blob is not configured, and for the one-time import.
- **Secrets** (Container Apps secrets, not plain env vars): `ADMIN_PASSWORD`, `DATABASE_URL`, `AUDIT_HMAC_KEY`,
  `WEBHOOK_SECRET`, `MIGRATION_DATABASE_URL`.
- `DATABASE_SSL=require` for Azure Database for PostgreSQL.
- Kubernetes is intentionally not covered here; revisit when you move there.

## 1. Authentication and authorization

| Requirement | Implementation |
|---|---|
| Auth on every protected route | `adminGate` on `/api/admin/*` and `requireUser` on `/api/me/*` run before any route. **Fail closed:** a route added later without a guard is still protected; non-existent admin paths answer 401. |
| Roles (Admin, Customer) | Separate session tables, `identity.role` set server-side, `requireRole()` helper. A customer token never opens an admin API. |
| Never trust the frontend | All decisions come from the bearer token. Nothing the browser sends (role, user id, flags) is used for authorization. |
| Session/token validation | 256-bit random tokens; only their SHA-256 is stored; absolute expiry (`ADMIN_SESSION_HOURS`, default 8; customers 30 days); logout revokes everywhere. |
| IDOR | The customer id always comes from the session, never the URL/body. Ids in URLs must match `^[a-f0-9]{16}$`. **The database enforces it too** (row-level security, below). |

## 2. Database security

- **Parameterized queries** everywhere; no SQL is built from input.
- **Row-Level Security on every table** (`migrations/003`). The app tells PostgreSQL who is asking for each request
  (`app.role` = `customer`/`admin`/`guest`/`system`, `app.user_id`), and the policies decide what is visible:
  a customer sees only their own row and orders; orders can only be placed as yourself; guests can submit enquiries
  and read the catalogue but nothing else; sessions, 2FA, rate limits and webhook state are server-only; nobody can
  update or delete audit rows. **A connection that never says who it is sees nothing (deny by default).**
  `rls.test.ts` proves this by querying directly and bypassing every WHERE clause in the app.
- **Honest limit:** one application role serves all request types, so RLS protects against *bugs* (a forgotten
  filter, an IDOR) and against any *other* database login, but not against an attacker who fully controls the
  application process (they could claim to be `admin`). That is why admin authentication, the audit log and the
  restricted role below matter too.
- **Least privilege (now automatic in Docker Compose):** the app connects as `textiles_app` (no superuser, no DDL, no
  role creation, `NOBYPASSRLS`). `database/init/01-app-role.sh` creates it the first time the database volume is
  created, and backend migration `005` grants it only what it needs: read/write on the application tables (row-level
  security still decides which rows), **insert and select only on the audit table**, read-only on `schema_migrations`,
  and automatic grants on tables added by later migrations. The owner login (`textiles_user`, a superuser) is used
  only for schema migrations at startup (`MIGRATION_DATABASE_URL`). Verified by `tests/app-role.test.ts` and by
  starting the server in production mode as that role. For other hosts, `database/hardening.sql` does the same.
  The backend still warns at startup if it finds itself connected as a superuser, because **superusers bypass RLS**.
  **Upgrading an existing Compose volume** (the init script only runs on a brand-new volume): add `APP_DB_PASSWORD` to
  `.env`, start only the database (`docker compose up -d database`), then run
  `docker compose exec -T database psql -U textiles_user -d textiles -v app_password="'<APP_DB_PASSWORD>'" < database/hardening.sql`,
  then `docker compose up -d`. Migration `005` applies the rest on the next start.
  **Not yet done:** the Kubernetes manifests in `k8s/` still connect as the owner; apply the same split before using them.
- `statement_timeout` / `idle_in_transaction_session_timeout` of 15 s; `DATABASE_SSL=require` for managed Postgres.
- **Orders, users, enquiries, settings and sessions are now in PostgreSQL** (they were JSON files), with foreign keys,
  unique constraints (one account per phone number, even across replicas) and sequences for order numbers.

## 3. API security

- **Rate limiting:** global 600/min/IP (`API_RATE_LIMIT_PER_MIN`, per replica) plus **exact, cluster-wide** limits on
  admin login (5 per 15 min per IP, `ADMIN_LOGIN_GLOBAL_MAX` across all IPs), 2FA, customer login/register, orders,
  coupons, enquiries, webhooks. Counters live in PostgreSQL and are serialised per key, so replicas cannot be played
  against each other (tested: 30 concurrent attempts across 3 limiters admit exactly the allowance).
- **Input validation:** bodies containing `__proto__`/`constructor`/`prototype` keys or nesting deeper than 12 are
  rejected; control and bidi-override characters are stripped (passwords untouched); non-JSON bodies get 415.
- **CORS:** strict allowlist via `CORS_ALLOWED_ORIGINS` (no wildcard). Unset = no CORS headers at all. When set,
  include your own site origin: state-changing requests from other origins are refused.
- **Size limits:** 100 KB JSON by default, 2 MB for the catalogue editor, 12 MB (`UPLOAD_MAX_MB`) for photos; Nginx
  matches. The admin gate runs *before* body parsing.
- **Errors:** generic messages plus a request id; no stack traces, SQL or paths.

## 4. File and storage security

- Uploads are accepted only if the **bytes** are a real JPEG/PNG/GIF/WEBP, the declared `Content-Type` matches, and
  no embedded `<script>`, `<?php`, `<html>`, `<svg>` is present. SVG is not allowed.
- The client's filename is never used: stored name = 24 random hex chars + an extension derived from the content;
  written create-only, mode `0640`.
- Served with `nosniff`, `Content-Disposition: inline` and `Content-Security-Policy: default-src 'none'; sandbox`.
- **Private bucket:** access goes through the backend; keep the container's public access off.
- **Signed URLs:** not applicable today (every file is a public product photo). Add authorized routes or short-lived
  signed URLs before storing anything private.

## 5. Infrastructure security

- **HTTPS:** `FORCE_HTTPS=true` redirects HTTP (Nginx and backend); HSTS on HTTPS responses; Nginx forwards the real
  `X-Forwarded-Proto`.
- **Content-Security-Policy on the page (now strict):** `script-src 'self'; script-src-attr 'none'`: **no
  `unsafe-inline`, no `unsafe-eval`, no third-party script hosts.** To get there: Tailwind is compiled at build time
  (`npm run build`) instead of in the browser; Anime.js is self-hosted; all inline scripts and `<style>` blocks moved to
  files; all 143 inline event handlers (`onclick=…`) became `data-on-*` attributes run by `js/actions.js`.
  `style-src` allows only this origin and Google Fonts; `style-src-attr 'unsafe-inline'` remains solely because the
  page uses `style=""` attributes, which cannot execute code. Also `object-src 'none'`, `frame-ancestors 'none'`,
  `base-uri`/`form-action`/`connect-src 'self'`.
- **The event dispatcher cannot be abused to run code:** it calls only an explicit allowlist of 84 named functions with
  JSON arguments, never evaluates text, and never looks up an arbitrary global. Even an injected `data-on-click`
  attribute can only trigger an existing UI action (tested, including `eval`, `alert`, `constructor`, `__proto__`).
- **Admin-entered colour names / collection names:** no longer interpolated into inline `onclick` strings. They travel
  as JSON in an escaped `data-args-*` attribute (tested with quotes, markup, backticks and `${…}` in the name).
- **Cookies:** none are used; the admin token lives in memory and travels as a bearer header, so CSRF does not apply.
- **Secrets:** environment variables / Container Apps secrets only; built-in defaults are refused in production.
- **Dependencies:** `npm audit fix` applied. Production trees: backend 0, frontend 0 vulnerabilities. Remaining
  moderate findings are in dev-only tooling (`c8`), where the offered fix is a downgrade. Jenkins already runs
  `npm audit`, Gitleaks and Trivy.
- **Containers:** `cap_drop: ALL`, `no-new-privileges`, read-only root filesystem (compose). The frontend image is
  multi-stage: node and build tools never reach the runtime image.

## 6. Admin and monitoring

- **Audit log** (PostgreSQL `audit_log`, also echoed to stdout as `AUDIT {…}`): admin login/logout/2FA changes,
  catalogue saves **with old → new values for price, stock, name, category and additions/removals**, settings
  changes (old → new; coupon codes reduced to a count), order and enquiry status changes, customer password resets
  and deletions (phone masked), uploads, order placement, webhook events, legacy imports, startup.
- **Protected from modification, in three layers:** the app role has no UPDATE/DELETE/TRUNCATE on it; a trigger blocks
  them even for the table owner; and every entry carries the previous entry's hash (HMAC when `AUDIT_HMAC_KEY` is
  set), so tampering done any other way is detected. Writers on every replica are serialised, so there is one chain.
  Verify with `DATABASE_URL=… AUDIT_HMAC_KEY=… node --import tsx scripts/verify-audit.ts` (reports the first bad
  entry). **Limit:** truncating the *newest* entries leaves a valid chain; the stdout copy in your log platform
  covers that, so keep its retention.
- **Webhooks** (`POST /api/webhooks/inbound`, enabled by `WEBHOOK_SECRET`): HMAC-SHA256 over the raw body in constant
  time, ±5 min timestamp window, replay protection in PostgreSQL (atomic: the same event delivered to two replicas at
  once is processed exactly once). Styles: `generic` and `razorpay` (`WEBHOOK_STYLE`). Add your payment logic in
  `onEvent`.
- **Suspicious activity** is logged as `security` events: failed/locked-out logins, unauthorized admin calls,
  rate-limit hits, rejected uploads, rejected/replayed webhooks, server errors, a broken audit chain at startup.
  Floods are capped per action and IP; admin actions are never dropped.
- **Who:** there is one admin account, so the actor is "admin" plus a short session id and IP. Per-person
  attribution would need separate admin accounts.

## 7. Penetration testing (runs before every deployment)

Jenkins stage **Penetration Testing (DAST)** runs after the Trivy scan and **before** the images are pushed or
deployed. It starts a throw-away copy of the whole site (PostgreSQL, backend, nginx front end) from the images
that were just built, attacks it, and stops the pipeline if an attack works.

| Part | What it does |
| --- | --- |
| `backend/tests/pentest.test.mjs` (20 attacks) | Admin and customer API access with no token, garbage, forged (`alg:none`) and customer tokens; path tricks; mass assignment (sign up as admin); IDOR between two customers; user enumeration; SQL-injection payloads; wrong data types; reflected input; CORS from a foreign origin; TRACE and unexpected methods; path traversal; oversized, deeply nested and XML bodies; non-admin uploads; exposed `.env` / `.git` / source files; server-version and stack-trace leaks; security headers and CSP; admin and customer brute force (rate limiting). |
| OWASP ZAP (`.zap/rules.tsv`) | Spiders the real site (including the single-page app) and tests it. **Default: passive baseline** (fast). Tick **ACTIVE_PENTEST** when starting the build for the full **active** scan, which sends real attack payloads (up to about 25 minutes). Rules marked `FAIL` (CSP, clickjacking, nosniff, error disclosure, XSS, SQL injection, traversal, command/template/XXE injection) fail the build; other findings are warnings in the report. |

Reports (`zap-out/zap-report.html`, `.json`, `backend.log`) are archived on every build.

Run it yourself on a laptop (needs Docker):

```bash
docker compose -p sbt-pentest -f compose.test.yaml -f compose.pentest.yaml up -d --build --wait
BASE_URL=http://127.0.0.1:13000 FRONTEND_URL=http://127.0.0.1:18081 npm --prefix backend run test:pentest
docker compose -p sbt-pentest -f compose.test.yaml -f compose.pentest.yaml down --volumes
```

**Rules of the road**
- Only ever aim these tools at the throw-away stack. They create customers and deliberately trip the login limiters.
  Do not point them at production, and only scan systems you own.
- Tune `.zap/rules.tsv` after the first real report: move an alert to `IGNORE` (with a reason in the third column) if it
  is a false positive, or to `FAIL` if you want it to block releases.
- Automated scanning finds common problems; it does not replace a human penetration test. Have an independent tester
  review the site before launch and after major changes (payments, new login methods).

## Migrating from the JSON-file version

On first start the backend imports `users.json` (with sessions), `orders.json`, `enquiries.json`,
`site-settings.json` and `admin.json` from `DATA_DIR` into PostgreSQL, **only into tables that are still empty**,
under a lock (so several replicas starting together import once), then renames the files to `*.imported`. Imported
customers keep their passwords and sessions; order and enquiry numbers continue where they left off. Delete the
`*.imported` files once you are satisfied (they contain customer data and password hashes).
If the previous version's volume is not mounted when the new version first starts, nothing is imported and you start
empty: mount `/data` for that first start.

## Known limits / follow-ups

- Rate-limit counters for the **global per-IP API ceiling** are per replica (a flood guard only); every sensitive
  limit is shared.
- The frontend security conversion (inline handlers → data attributes, build-time Tailwind) was verified with static
  checks and jsdom on the real page, not a real browser; do the report-only rollout and a click-through of the
  storefront and admin portal.
- Free-text catalogue fields (names, descriptions) are still interpolated into `innerHTML` templates without escaping.
  They are admin-controlled, and the strict CSP prevents injected markup from running script, but escaping them is a
  worthwhile follow-up once the storefront can be visually tested.
- Per-person admin accounts (audit attribution) and a `FORCE`-RLS-aware reporting role are not implemented.
- Kubernetes manifests (`k8s/`) were not updated for the PostgreSQL migration; do that when you move there.
