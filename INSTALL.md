# Procurement System — Installation Guide

This guide is for the person who installs and runs the system (for example university IT).
No code changes are needed: everything is set in one `.env` file and in the Admin panel.

---

## 1. What you need

| | Recommended |
|---|---|
| Server | Ubuntu 22.04 / 24.04 (or any Linux that runs Docker), 2 CPU, 4 GB RAM, 40 GB disk |
| Software | Docker Engine with the Compose plugin |
| Network | A fixed IP or a domain name (for example `procurement.your-university.ac.lk`) |
| Email (optional) | An office email account the system can send from (SMTP) |

Install Docker on Ubuntu:

```bash
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker $USER   # log out and in again after this
```

---

## 2. Install (Docker — recommended)

```bash
# 1. Get the code
sudo mkdir -p /opt/procurement && sudo chown $USER /opt/procurement
git clone <repository-url> /opt/procurement
cd /opt/procurement

# 2. Create the settings file
cp .env.example .env
nano .env
```

In `.env` fill in at least:

| Setting | What to put |
|---|---|
| `JWT_SECRET` | A long random value. Create one with `openssl rand -hex 32` |
| `DB_PASSWORD` | A strong password for the database (letters and numbers) |

```bash
# 3. Start everything (database, backend, website)
docker compose up -d --build

# 4. Check it is running
docker compose ps
docker compose logs -f backend      # Ctrl+C to stop watching
```

The first start creates all database tables automatically.

---

## 3. First-time setup

1. Open `http://<server-address>/setup` in a browser.
2. Create the **first administrator** (name, email, password).
3. Sign in at `http://<server-address>/admin/login`.
4. In the Admin panel set up, in this order:
   - **Faculties**, **Roles & Permissions**, **Workflow Routing**, **Item Catalog**
   - **User Accounts** (approve staff who register at `/register`)
   - **Email & Storage** (next section)

The `/setup` page only works while there is no administrator, so it cannot be used again later.

---

## 4. Email

Admin panel → **Email & Storage** → Email Account.

1. Choose the provider (Gmail / Microsoft 365 / university mail server). Host, port and security are filled in.
2. Enter the username and password of the **office** email account (not a personal one).
   - **Gmail:** turn on 2-Step Verification on the account, then create an **App Password**
     (Google Account → Security → App passwords) and use that, not the normal password.
3. Enter the sender name and sender email, tick **Send emails from the system**, and **Save**.
4. Type your own email in **Send a test to…** and press **Send test**.

The password is stored encrypted. When staff send emails from the system, replies go to that
staff member's own email address.

> If `JWT_SECRET` is ever changed, enter the email password again (the page will say so).

---

## 5. File storage

Quotations, attachments, invoices and photos are stored in one of two ways. Choose in `.env`:

### A. Folder on the server (default, recommended on the university server)

```
STORAGE_DRIVER=local
UPLOADS_PATH=./data/uploads
```

Files are kept in `/opt/procurement/data/uploads`. Include this folder in backups.

### B. Cloud bucket (Supabase Storage, MinIO, AWS S3, Cloudflare R2)

```
STORAGE_DRIVER=s3
S3_ENDPOINT=https://<project>.supabase.co/storage/v1/s3
S3_REGION=<region shown by Supabase>
S3_BUCKET=procurement-files
S3_ACCESS_KEY_ID=...
S3_SECRET_ACCESS_KEY=...
S3_FORCE_PATH_STYLE=true
```

For Supabase: Dashboard → Storage → create a **private** bucket, then Storage → Settings →
**S3 Connection** → create an access key. The endpoint and region are shown on the same page.

After changing storage run `docker compose up -d` and press **Test storage** in
Admin → Email & Storage. Files saved before a change keep working.

---

## 6. HTTPS (needed for the supplier mobile app, camera and notifications)

**Option 1 — university IT already has an HTTPS proxy:** point it to this server's port 80
(or `HTTP_PORT`) and set `TRUST_PROXY=2` in `.env`.

**Option 2 — automatic HTTPS from this install (Let's Encrypt):**
the domain must point to this server and ports 80 and 443 must be open from the internet.

```
COMPOSE_PROFILES=local-db,https
DOMAIN=procurement.your-university.ac.lk
HTTP_PORT=8080
TRUST_PROXY=2
```

```bash
docker compose up -d
```

Also set `PUBLIC_URL=https://procurement.your-university.ac.lk` in `.env`, so links in emails and phone
notifications point to the right address.

### Supplier app

Suppliers open `https://<your address>/supplier` on their phone and choose **Install app** (Android) or
**Share → Add to Home Screen** (iPhone). Phone notifications for the installed web app work with no extra setup.
To build the Android app file (APK) or the iPhone app, see `SupplierApp/README.md`.

**Separate address for suppliers (optional).** Build the website a second time with `VITE_SUPPLIER_APP=1`
(same `VITE_API_BASE_URL`) and host it on its own address, e.g. `https://supplier.your-university.ac.lk`.
That site shows only the supplier portal. Then set `VITE_SUPPLIER_SITE_URL=<that address>` on the staff website
and `SUPPLIER_PORTAL_URL=<that address>` on the backend, so links and emails send suppliers there.

---

## 7. Using an outside database (for example Supabase)

In `.env`:

```
COMPOSE_PROFILES=
DATABASE_URL=postgresql://postgres.<project>:<password>@<host>:5432/postgres?sslmode=require
SKIP_DB_CREATE=true
```

(Supabase: Dashboard → Connect → "Session pooler" connection string.)

Note: the Supabase free plan pauses a project after a week without use and has small limits.
Use a paid plan or the built-in database for real use.

---

## 8. Updating to a new version

```bash
cd /opt/procurement
git pull
docker compose up -d --build
```

Database changes are applied automatically when the backend starts.

---

## 9. Backups

- **Database:** `docker compose exec db pg_dump -U procurement procurement | gzip > backup-$(date +%F).sql.gz`
- **Files:** copy `/opt/procurement/data/uploads` (only for `STORAGE_DRIVER=local`).
- For scheduled, encrypted and offsite backups with restore tests, see
  `Backend/ops/backup/README.md` (set `UPLOADS_DIR=/opt/procurement/data/uploads` and connect it
  to the database on `127.0.0.1:5432`).

Restore a database dump (replaces the current database):

```bash
docker compose stop backend
docker compose exec db dropdb -U procurement procurement
docker compose exec db createdb -U procurement procurement
gunzip -c backup-YYYY-MM-DD.sql.gz | docker compose exec -T db psql -U procurement procurement
docker compose start backend
```

---

## 10. Installing without Docker

Needs Node.js 20 or newer, PostgreSQL 14 or newer, and a web server (nginx / IIS) for the website.

```bash
# Backend
cd Backend
cp .env.example .env        # fill in JWT_SECRET and the database settings
npm ci --omit=dev
npm start                   # or run it as a service (systemd / pm2 / NSSM on Windows)

# Website
cd ../Frontend
npm ci
VITE_API_BASE_URL=/api npm run build      # Windows: set VITE_API_BASE_URL=/api && npm run build
```

Serve `Frontend/dist` with the web server, send `/api/` to the backend (port 3000), and send
every other path to `index.html`. `Frontend/nginx.conf` is a ready example.

---

## 11. Troubleshooting

| Problem | What to do |
|---|---|
| `docker compose up` says `JWT_SECRET` is missing | Fill it in `.env` (at least 32 characters) |
| Website opens but shows "server could not be reached" | `docker compose logs backend` — usually a database setting |
| Backend log: "Empty database and no baseline-schema.sql" | The file `Backend/src/db/baseline-schema.sql` is missing from the code — see section 12 |
| Test email fails with "Invalid login" | Wrong password; for Gmail use an App Password |
| Test email times out | The server's firewall blocks the mail port (465/587) — ask IT to allow it |
| Uploads fail | Admin → Email & Storage → Test storage shows the reason |
| Too many login attempts from everyone at once | Check `TRUST_PROXY` (1 = Docker only, 2 = another proxy in front) |

---

## 12. For developers

- A new installation builds its tables from `Backend/src/db/baseline-schema.sql` and then runs
  the normal migrations. If you add a table or column **by hand** on the development database,
  update that file before releasing:

  ```bash
  cd Backend
  npm run schema:export
  ```

- Better: add the change as a migration in `Backend/src/db/` (with `IF NOT EXISTS`) so existing
  installations get it automatically.
