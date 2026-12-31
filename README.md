# Meet Scheduler

Hosts publish recurring weekly hours and meeting links. Guests choose a local date, time and contact details without signing in. Hosts can pause links, change time zones, review history and cancel upcoming meetings.

## Run with Docker

Use Docker Desktop or Docker Engine with Compose v2 and Linux containers. From the repository root run

```sh
cp .env.example .env
docker compose up -d --build --wait
docker compose exec backend npm run seed
```

PowerShell also accepts `Copy-Item .env.example .env`. Allow time for image downloads on the first run. Open [Meet Scheduler](http://localhost:8080), [Mira's intro call](http://localhost:8080/book/mira/intro) or [API health](http://localhost:8080/api/health).

Sign in as **mira@example.test** with the random password printed once by the first seed command. Save it locally. The seed adds Monday–Friday 09:00–12:00 and 14:00–17:00 in Asia/Kolkata and two meeting types. Rerunning leaves an existing mira account unchanged. If you lose the password, register a fresh account and add hours and a meeting type. Only fictional data belongs in this demo.

Use **Meeting types → Copy link** and open it in a private window. Choose a future working day. After confirming, check **Bookings → Upcoming**, cancel the meeting and refresh the guest page to see the time again.

`docker compose logs backend` shows migration and startup failures. `docker compose down` stops the stack and keeps its volume. Adding `-v` permanently removes the local database.

## Native development

Use Node 22.16+ in the 22.x line, npm and PostgreSQL 16. Create an empty database and a role that owns it and can install btree_gist. Copy .env.example to .env in the root. Set DATABASE_URL to your PostgreSQL connection string, ORIGIN to http://localhost:5173 and JWT_SECRET to the output of `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`.

In one terminal from the root run

```sh
cd backend
npm ci
npx prisma generate
node --env-file=../.env node_modules/prisma/build/index.js migrate deploy
npm run seed
npm start
```

In a second terminal from the root run

```sh
cd frontend
npm ci
npm run dev
```

Open http://localhost:5173. Vite proxies /api to http://127.0.0.1:4000. The native scripts read ../.env. Prisma CLI commands that access PostgreSQL need the explicit environment loading shown above.

| Variable | Purpose |
| --- | --- |
| DATABASE_URL | Native Prisma URL. Compose supplies a separate private URL. |
| JWT_SECRET | At least 32 characters. Compose generates a fresh key on API start when blank, invalidating previous sessions. |
| ORIGIN | Allowed browser origin, default http://localhost:8080 in Compose. |
| PORT | Native Express port, default 4000. Update vite.config.js if changed. |
| PROXY | Compose sets 1 for the single Nginx hop. Leave unset for direct access. |

## Design and API

One Express process handles the scheduling domain. This keeps transactions local and deployment small. Nginx serves the built React application, forwards /api and falls back to index.html for deep links. The API waits for PostgreSQL, applies committed Prisma migrations and checks readiness with SELECT 1.

- backend/src/app.js composes routes, Helmet, CORS, rate limits and centralized errors. server.js owns the listener. Features use Prisma directly for simple operations and separate services for authentication and scheduling.
- backend/prisma contains schema, migrations and seed. User owns Availability and EventType. Username and email are unique. Event slugs are unique per host. Booking references the host/event pair and snapshots title and actual times so later edits preserve history. A host/start index supports timeline queries.
- frontend/src contains React Router entry points, Context session state, Axios, TanStack Query, shared controls and host and guest views. Tailwind and Lucide provide layout and icons.

All paths below start with /api. Requests and successful responses use JSON except logout (204). Errors use an error string. Host calls use Authorization with a Bearer token. bcrypt hashes passwords at cost 12. JWTs expire after 12 hours. Logout increments the account version and revokes every session. Tokens live in session storage.

| Access | Method and path | Purpose |
| --- | --- | --- |
| Public | GET /health | Database readiness |
| Public | POST /auth/register, /auth/login | Create account or sign in |
| Host | POST /auth/logout | Revoke sessions |
| Host | GET, PUT /me | Profile and timezone change |
| Host | GET, PUT /hours | Replace all intervals atomically with an array of weekday, start, end |
| Host | GET, POST /events · PUT /events/:id | List, create and replace meeting types |
| Host | GET /bookings?period=upcoming&page=1 | Upcoming, past or cancelled, ten per page |
| Host | PATCH /bookings/:id/cancel | Release a confirmed future or ongoing reservation |
| Public | GET /book/:username/:slug | Active meeting details |
| Public | GET /book/:username/:slug/slots?date=2030-01-07&timezone=Asia%2FKolkata | Start/end pairs as UTC ISO timestamps |
| Public | POST /book/:username/:slug/bookings | Send name, email, timezone and exact UTC start from the slot response |

## Time and contention

1. Availability uses ISO weekdays (Monday 1 through Sunday 7) and minutes from local midnight. End 1440 means next midnight. Split an overnight shift into two rules. Adjacent rules restart the slot grid. A timezone change reinterprets the weekly wall times. Existing bookings use PostgreSQL timestamptz and stay fixed.
2. dayRange builds midnight and the start of the next calendar day in the guest IANA zone with Luxon. Adding a day handles 23 and 25 hour days. slots visits every intersecting host date. It walks actual minutes in instant order, converts each to host wall time and groups consecutive minutes under one rule. A missing hour contributes nothing. A repeated hour can yield two starts with distinct offsets. Meetings last real elapsed minutes.
3. Each full duration produces one candidate. The grid stays anchored even when a candidate is busy. Only starts inside the guest day and strictly after now survive. An end can cross guest midnight. The query includes up to 60 extra minutes for conflicts at that edge. No slot rows are stored. Minute scanning trades some CPU for simple transition handling over a small date window.
4. book locks the host row and takes a shared lock on the event, rereads the active event, regenerates availability and matches the submitted instant before inserting. The server determines the end. A stale time returns 409. The guest screen reloads slots.
5. The final invariant lives in migrations/002_guards. btree_gist adds integer equality to GiST. The exclusion constraint rejects equal host IDs with overlapping confirmed tstzrange values. Half-open [start,end) ranges allow touching endpoints. No event ID participates, so different meeting types conflict. Changing status to CANCELLED takes the row out of the constraint and busy query. Use migrate deploy, since schema-only pushes omit custom SQL.

## Checks

After npm ci in each package, run `npm run lint` in both and `npm run build` in frontend. From backend run `npx prisma generate` and `npm test`. Vitest and Supertest start a disposable postgres:16 container on a random loopback port and override DATABASE_URL before importing the app. Docker must be running. For just the pure engine run `npm test -- tests/slots.test.js`.

From frontend run `npx playwright install chromium` and `npx playwright test e2e`. Use Compose 2.24.4+ for the test port override. The browser test creates a unique Compose project with its own volume and removes it on completion. Set BROWSER_CHANNEL=chrome to use installed Chrome instead.

## Scope and deployment limits

- Local review configuration only. PostgreSQL trusts the isolated storage network and has no published port. Use a restricted database role, password authentication, TLS and managed signing secrets before external deployment. Rate limits are per process. Only Nginx binds to loopback.
- The public calendar queries one selected date at a time. It does not mark fully booked days in advance. Rules have minute precision, no holidays or overrides, and support 15, 30, 45 or 60 minutes. Host username doubles as the public name.
- Confirmation is on screen. There are no emails, calendar integrations, password recovery, guest cancellation or rescheduling. The host can cancel. Availability and event changes apply to new bookings only.

## AI tool usage

OpenAI Codex was used throughout development for React components, responsive Tailwind layouts, calendar and slot selection, forms, loading and error states, confirmation, accessibility, component reuse and API integration. It also assisted with Express modules, Prisma migrations, scheduling logic, timezone debugging, automated tests, Docker configuration and this README. The implementation started in an empty repository from the assignment brief. No starter template, tutorial or external repository was used.
