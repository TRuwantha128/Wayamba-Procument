# Installing and hosting

The whole system is one Next.js application: the pages and the API are the
same program on the same address. There is no separate backend to deploy.

---

## 1. Put the code on GitHub

These commands replace the contents of the repository with the Next.js
version. Run them in the folder that holds this file.

**First, keep a copy of what is on GitHub now**, so nothing is lost:

```bash
git clone https://github.com/TRuwantha128/Wayamba-Procument.git old-backup
cd old-backup
git checkout main
git checkout -b main-react-node-backup
git push origin main-react-node-backup
cd ..
```

**Then push the Next.js version as the new main branch:**

```bash
cd Procurement-NextJS
git init
git add .
git commit -m "Convert the procurement system from React + Express to a single Next.js application"
git branch -M main
git remote add origin https://github.com/TRuwantha128/Wayamba-Procument.git
git push -u origin main --force
```

The `--force` is what replaces the old `main`.

### Make `main` the branch the lecturer sees

Your repository currently opens on the branch `implementing_frontend`, not on
`main`. Until this is changed, anyone opening the repository still sees the old
React + Express code. After the push above:

1. Open the repository on GitHub.
2. Go to **Settings → General → Default branch**.
3. Press the swap button, choose **main**, and confirm.

Your other branches (`implementing_frontend`, `2nd_stage`, `3rd_stage`,
`Error_handling` and the backup branch above) are untouched and still hold the
old React + Express code.

If you would rather the lecturer saw nothing but Next.js, delete the other
branches on GitHub afterwards, under **Settings → Branches** or with:

```bash
git push origin --delete implementing_frontend 2nd_stage 3rd_stage Error_handling
```

Do that only once you are sure the backup branch is safe on GitHub.

---

## 2. Host it on Render.com  *(recommended)*

Render runs the app as a normal Node server, so uploaded documents, the
start-up migrations and the hourly budget reset all work.

1. Sign in to Render and choose **New → Blueprint**.
2. Pick the `Wayamba-Procument` repository. Render reads `render.yaml` and
   offers to create a PostgreSQL database and the web service together.
3. Press **Apply**. The first build takes a few minutes.
4. Open `https://<your-service>.onrender.com/setup` and create the first
   administrator.

**Uploaded documents.** A Render web service has no permanent folder of its
own, so files saved to disk disappear when the service restarts. For real use,
create a storage bucket (Supabase Storage, Cloudflare R2, MinIO or AWS S3) and
set these under **Environment** in the Render dashboard:

```
STORAGE_DRIVER=s3
S3_ENDPOINT=...
S3_BUCKET=...
S3_ACCESS_KEY_ID=...
S3_SECRET_ACCESS_KEY=...
```

**Free plan.** A free Render service sleeps after 15 minutes without visitors
and takes about a minute to wake up. That is fine for showing the system; use
a paid instance for real use.

---

## 3. Host it on Vercel

Vercel will run this project, and it is the quickest way to get a link to
show. Be aware of three limits, because Vercel runs the API in short-lived
functions rather than as a server that stays up:

- **Uploaded documents must go to a bucket.** Set `STORAGE_DRIVER=s3` and the
  `S3_*` values; files written to disk on Vercel do not survive.
- **The hourly budget auto-reset does not run.** Add a Vercel Cron Job that
  calls the system once an hour if you need it.
- **Long reports can time out.** A large year of data may exceed the function
  time limit on the free plan.

Steps:

1. Sign in to Vercel, choose **Add New → Project** and pick the repository.
2. Vercel detects Next.js by itself; leave the build settings alone.
3. Under **Environment Variables** add at least:
   `DATABASE_URL`, `JWT_SECRET` (32+ characters), `SKIP_DB_CREATE=true`,
   `TZ=Asia/Colombo`, and the `S3_*` values above.
   The database can be the one Render created, or Neon / Supabase.
4. Deploy, then open `https://<your-project>.vercel.app/setup`.

For the university's own server, use section 4 instead — it has none of these
limits.

---

## 4. Host it on the university's own server  *(best for real use)*

```bash
cp .env.example .env     # fill in JWT_SECRET and DB_PASSWORD
docker compose up -d --build
```

Then open `http://<server>/setup` and create the first administrator.
This runs PostgreSQL, the application and (optionally) automatic HTTPS
together. Uploaded documents live in `./data/uploads` on the server.

For HTTPS with a real domain name:

```bash
# in .env
COMPOSE_PROFILES=local-db,https
DOMAIN=procurement.your-university.ac.lk
HTTP_PORT=8080
TRUST_PROXY=2
```

---

## 5. The two phone apps

Both apps now open the pages on the server instead of carrying a copy inside
them, so they stay up to date on their own.

1. Put the server address in `SupplierApp/app-settings.json` and
   `SecurityApp/app-settings.json` (it must start with `https://`).
2. Build the Android app from GitHub: **Actions → "Supplier app (Android)" →
   Run workflow**. The APK appears under the finished run, in **Artifacts**.
3. For supplier notifications, add the Firebase file as described in
   `SupplierApp/README.md`, and start the server with
   `NEXT_PUBLIC_APP_PUSH=1`.

---

## 6. Settings

Every setting is an environment variable. `.env.example` lists them all with a
note on each. The two you must set are:

| Setting | What it is |
|---|---|
| `JWT_SECRET` | Signs the sign-in tokens. At least 32 characters. Generate with `openssl rand -hex 32`. |
| `DATABASE_URL` *(or `PGHOST`/`PGUSER`/`PGPASSWORD`/`PGDATABASE`)* | Where PostgreSQL is. |

Useful extras: `PUBLIC_URL` (used in email links and phone notifications),
`TZ` (defaults to `Asia/Colombo`), `SKIP_DB_CREATE=true` when the database is
created for you by the host, and `TRUST_PROXY` when something sits in front of
the app.

---

## 7. Checking it is running

`GET /api/health` answers `{"ok":true,"database":"up"}` when the application
and the database are both working. Render and Docker both use it to decide
whether the service is healthy.
