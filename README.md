# Sri Bhagyalakshmi Textiles

A single-page editorial storefront (HTML + Tailwind compiled at build time + vanilla JS) with a separate Express API and PostgreSQL database. The frontend and backend are independently buildable projects; Docker Compose is kept at the repository root to wire the services together.

## Project layout

```text
sri-bhagyalakshmi-textiles/
├── compose.yaml          # Runs the three services together
├── .env.example          # Database and admin secrets template
├── frontend/             # Storefront (static HTML + JS) built into an Nginx image
│   ├── Dockerfile        # multi-stage: build with Node, serve with Nginx
│   ├── index.html
│   ├── js/               # app.js, actions.js (event dispatcher), mobile-nav.js, search-gesture.js
│   ├── css/custom.css    # the page's own styles; Tailwind is compiled into dist/tailwind.css
│   ├── tailwind.config.cjs
│   ├── scripts/build.mjs
│   ├── tests/            # CSP lint, dispatcher and build tests
│   └── default.conf.template  # Nginx config incl. the Content-Security-Policy
├── frontend-react-legacy/ # the previous React/Vite storefront, kept for reference only (not built, tested or deployed)
├── backend/              # Express API + PostgreSQL access
│   ├── Dockerfile
│   ├── package.json
│   ├── tsconfig.json
│   ├── server.ts
│   └── seed/
└── database/             # Notes about the official PostgreSQL image
```

## Run with Docker Compose

1. Install Docker Desktop or Docker Engine with Compose.
2. Copy `.env.example` to `.env` and set strong, unique `POSTGRES_PASSWORD` and `ADMIN_PASSWORD` values. Use letters and numbers for the database password with the current connection URL format.
3. Build the images and start the services:

   ```bash
   docker compose up --build -d
   ```

4. Check startup:

   ```bash
   docker compose ps
   docker compose logs -f backend
   ```

5. Visit <http://localhost:8080>. Admin portal: <http://localhost:8080/#/admin>.

## Build images separately

Run these from the project root:

```bash
docker build -t sbt-frontend:1.0 ./frontend
docker build -t sbt-backend:1.0 ./backend
docker pull postgres:16
```

PostgreSQL uses the official `postgres:16` image; no custom database Dockerfile is required.

## Where each piece of data is stored

The web page keeps **no shop data in the browser**. Everything is read from, and saved to, PostgreSQL through the backend.

| Data | Stored in | Notes |
| --- | --- | --- |
| Catalogue: designs, prices, colours, photo links, collection names | table `storefront` | Saved by the admin portal (`PUT /api/admin/storefront`); every visitor loads it from `GET /api/storefront`. Changes to prices, stock and designs are written to the audit log with old and new values. |
| Product photos | Azure Blob Storage (or `/data/uploads` locally) | Uploaded through `/api/admin/upload`; the catalogue holds only the link. |
| Customer accounts: name, phone, email, saved addresses, consent, update opt-in | table `users` | Password stored as a salted hash. Row-level security limits a customer to their own row. |
| Signed-in customer's bag and wishlist | `users.cart`, `users.favourites` | Follows the customer to any device. |
| Customer sign-in sessions | `customer_sessions` | Only a hash of the token is stored. |
| Contact details, WhatsApp number/link, ordering mode, shipping, coupons, section switches | table `site_settings` | Edited in the admin portal. |
| Wholesale enquiries | table `enquiries` | The form also opens WhatsApp; the admin portal lists them and tracks follow-up. |
| Online orders (only if ordering mode is "Online orders") | table `orders` | Default mode is WhatsApp, where the WhatsApp chat is the record. |
| Admin sessions, 2-step secret and recovery codes | `admin_sessions`, `admin_config`, `admin_challenges` | |
| Audit log | table `audit_log` (append-only for the app role) | Also copied to the container's log stream. |
| Rate-limit counters, webhook replay list | `rate_hits`, `webhook_events` | |

The only things in the browser are the **bag and wishlist of a visitor who has not signed in yet** (cleared as soon as they sign in or out) and the **sign-in token**. A catalogue left in the browser by an older version is offered for a one-time move into the database the first time the owner opens the admin portal.

## Loading the starter catalogue into PostgreSQL

The 8 starter designs and 5 collections shown on a brand-new site are also kept as `backend/seed/storefront.seed.json`. To put them in the `storefront` table straight away (instead of waiting for the admin's first save):

```bash
cd backend
npm run migrate            # create the tables
npm run seed:storefront    # insert the starter catalogue; does nothing if a catalogue already exists
# add --force to replace the stored catalogue with the starter one (this overwrites the admin's real catalogue)
```

**Do not seed first if the owner's catalogue is still in a browser from an older version.** The page offers a one-time move of that catalogue into the database only while the database catalogue is empty; once the starter catalogue is stored, the old browser copy is discarded. Open the admin portal and accept the move first, or skip seeding.


## Persistent data

- `sbt-postgres-data`: PostgreSQL database files.
- `sbt-data`: uploaded saree images, admin configuration, and a compatibility catalogue snapshot.

On first startup, if PostgreSQL has no catalogue row, the backend imports a legacy `/data/store.json` catalogue if present; otherwise it seeds the catalogue. This does not directly import the old SQLite database. Back up existing volumes before migration.

See [DOCKER-LEARNING.md](DOCKER-LEARNING.md) for architecture and useful commands.

## Admin portal: what the owner controls

Open `/#/admin`, sign in, and use the tabs:

| Tab | What it does |
| --- | --- |
| Orders | Online orders (only when ordering mode is "Online orders"); update status, restock on cancel |
| Wholesale | Enquiries from the website's wholesale form; mark new / contacted / closed, call or WhatsApp the shop |
| Sarees, Categories | Catalogue, photos, colours, stock, prices |
| Customers | Registered customers |
| **Site settings** | Everything below, without a redeploy |
| Security | Two-factor sign-in |

**Site settings**

- **WhatsApp and contact**: the customer WhatsApp number (used by every WhatsApp button, enquiry, bag order and wholesale message and shown in the footer), the opening words of messages, footer phone numbers, address, email, Instagram and YouTube links.
- **Ordering and shipping**: *Browse only* (enquire on WhatsApp), *Bag + WhatsApp order* (the bag builds a ready-written WhatsApp order; default) or *Online orders* (saved in the Orders tab, stock reduces); shipping fee, free-shipping amount, coupon codes.
- **Homepage and footer text**: announcement bar, homepage title, footer text, the trust strip.
- **Wholesale section**: heading, introduction, benefits and quantity choices.
- **Show or hide**: Just In, Collections, All categories, trust strip, wholesale, floating WhatsApp button, video shopping.

Settings, wholesale enquiries, orders and customers are all stored in PostgreSQL, next to the catalogue, so several backend replicas can run at once and nothing is lost when a container restarts. Back up the database. (Installations that still have the old `site-settings.json`, `orders.json`, `users.json`, `enquiries.json` or `admin.json` files in `DATA_DIR` are imported automatically, once, on first start; the files are then renamed to `*.imported`.)

`ORDERS_ENABLED` and `COUPONS` are now only **first-run defaults**: once the owner saves Site settings, the portal values win.

The admin password and database credentials are still environment variables (`.env`), by design.

## Tests

```bash
cd backend && npm test          # includes tests/settings.test.ts (settings, enquiries, order mode)
cd frontend && npm ci && npm run build && npm test   # CSP lint, event dispatcher on the real page, build output
cd backend && scripts/with-test-db.sh npm test  # needs Docker; see DEPLOY.md section E
```

## Kubernetes

Kustomize manifests live in `k8s/` (`base/` plus `overlays/local`, `aks`, `argocd`). The backend mounts its
persistent volume at `/data` (`DATA_DIR`), now only needed for locally stored product photos (when Azure Blob Storage is not configured) and for the one-time import of data from older versions. All business data lives in PostgreSQL.

---

## UI Update (Dec 2026)

The storefront uses the editorial UI (single-page HTML + Tailwind compiled at build time + vanilla JS).

- Main entry: `frontend/index.html`
- Features: 360° revolving saree ring, catalog filters, cart / wishlist drawers, WhatsApp checkout, wholesale enquiry, admin PIN portal
- The frontend Dockerfile builds the site (compiles Tailwind, self-hosts Anime.js) and serves it with Nginx; no scripts are loaded from a CDN, so the page runs under a strict Content-Security-Policy (see `SECURITY.md`)
- The previous React source is kept, untouched, in `frontend-react-legacy/` for reference or a future migration. It is not part of CI or the Docker builds.

To preview locally:

```bash
cd frontend
npm ci && npm run build      # compiles Tailwind and assembles dist/
npx serve -s dist -l 5173
```

The page needs the build step: it no longer works by opening `index.html` directly, because its stylesheet and scripts are generated/served from `dist/`.


## Administrator MFA (TOTP)

The admin portal authenticates against the backend at `/api/admin/login`; it does not accept browser-side demo credentials. Set a strong `ADMIN_PASSWORD` in `.env`, start the stack, open the admin portal, and sign in with that password. In the dashboard, use **Administrator security** to enroll an authenticator app (Google Authenticator, Microsoft Authenticator, 2FAS, or another RFC 6238-compatible app). Enter the displayed setup key manually, verify a current six-digit code, and save the one-time recovery codes somewhere secure. Subsequent sign-ins require the authenticator code or an unused recovery code.

MFA configuration and recovery-code hashes are stored in the PostgreSQL `admin_config` table (reachable only by the server itself, through row-level security). Back up the database securely: the TOTP seed is in it, so restrict access to database backups. Do not expose the backend directly to the public internet without HTTPS, a strong unique admin password, and an appropriate reverse proxy.


## Security

See [SECURITY.md](SECURITY.md) for the security model, the optional hardening switches, the audit log and the pre-deployment checklist.
