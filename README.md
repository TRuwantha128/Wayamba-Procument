# University Procurement System

Procurement management for Wayamba University of Sri Lanka — purchase
requests, specification review, approvals, TEC evaluation, committee
decisions, quotations, purchase orders, deliveries, gate passes, budgets and
reports, with a supplier portal and a gate security screen.

The whole system is **one Next.js application**. The pages and the API are
served by the same program on the same address.

---

## Running it on your own computer

You need **Node.js 20.9 or newer** and **PostgreSQL**.

```bash
npm install
cp .env.example .env        # then fill in JWT_SECRET and the database settings
npm run dev                 # http://localhost:3000
```

Open `http://localhost:3000/setup` the first time to create the administrator.
The database tables are created automatically when the server starts.

To run it the way it runs on a server:

```bash
npm run build
npm start
```

## Running it on a server

```bash
cp .env.example .env        # fill in JWT_SECRET and DB_PASSWORD
docker compose up -d --build
```

Then open `http://<server>/setup` to create the first administrator.

## Settings

Everything is set through environment variables; `.env.example` lists them all
with a note on each. The ones you must set are `JWT_SECRET` (at least 32
characters) and the database connection.

---

## How the project is arranged

```
app/                      the web addresses of the system (Next.js App Router)
  layout.jsx                the page frame, loaded for every address
  providers.jsx             holds the signed-in user for the whole system
  (app)/                    everything a signed-in member of staff sees
  login, register, setup    pages reachable without signing in
  admin/                    the administrator screens
  supplier/                 the supplier portal
  security/                 the gate security screens
  api/[...path]/route.js    every /api/... address of the system

src/client/               the pages and components themselves
  pages/                    one file per screen
  components/               shared pieces (navigation, forms, dialogs, ...)
  api/                      the calls each screen makes to the API
  router/                   page navigation (Link, useNavigate, ...)
  auth/                     the signed-in user
  utils/, hooks/, styles/

src/server/               the API
  routes/                   which address goes to which controller
  controllers/              reading the request, returning the answer
  services/                 the rules of the university's procurement process
  repositories/             the database queries
  db/                       the schema and every migration
  middleware/               sign-in checks, permissions, rate limits
  utils/                    PDF, Excel, QR codes, file storage, mail
  http/                     the small router the API runs on
  bootstrap.js              the work done once when the server starts

instrumentation.js        runs bootstrap.js when the server starts
```

### How a request travels

```
a page in src/client/pages
    -> src/client/api/...          (axios call to /api/...)
    -> app/api/[...path]/route.js  (Next.js receives it)
    -> src/server/http/bridge.js   (turns it into req / res)
    -> src/server/app.js           (CORS, body, mount points)
    -> src/server/routes/...       (which controller)
    -> controller -> service -> repository -> PostgreSQL
```

### What happens when the server starts

`instrumentation.js` runs `src/server/bootstrap.js` once. It creates the
database if it is missing, runs the schema bootstrap and every migration in
order, starts the supplier push service, and starts the hourly budget
auto-reset. The first API call waits for this to finish, so nothing can run
against a half-built database.

---

## Converted from React + Node to Next.js

This project was a React (Vite) site and a separate Express server. It is now a
single Next.js application. The process logic was deliberately left alone:

- **The API is unchanged.** Every controller, service, repository, middleware,
  migration and utility file is exactly as it was. The only edit across those
  170 files is the one import line at the top of each route file, which now
  points at `src/server/http/router.js` instead of Express. That file is a
  small router written for this project that behaves the same way — same
  `router.get/post/use`, same `req.params/body/query`, same `res.json/status/
  send/sendFile`, same `next(err)`, same error handling, same file uploads.
- **The pages are unchanged.** `src/client/router/` offers the same names the
  pages were written against — `Link`, `NavLink`, `Navigate`, `useNavigate`,
  `useParams`, `useLocation`, `useSearchParams` — so only the import line at
  the top of each page changed.
- **Addresses are unchanged.** Every address a person could have bookmarked
  still works and still shows the same screen.

Two things had to change because the pages and the API are now one program:

1. The API address now defaults to `/api` instead of `http://localhost:3000/api`.
2. The university crest is served from `public/assets/1.jpeg`.
