# Meet Scheduler

[Open the live app](https://frontend-indol-chi-26.vercel.app/) · [Check API health](https://frontend-indol-chi-26.vercel.app/api/health)

Hosts share meeting links with their own dates, weekly hours and durations. Guests choose a time in their own time zone and book without an account.

## Run locally with Docker

**A Supabase PostgreSQL connection string is required to run the app locally.** Docker starts the frontend and backend only. There is no local database fallback. To try the hosted app, use the link above and skip the local setup.

### First-time setup

1. Start Docker Desktop and open a terminal in the repository root.
2. If you don't already have a `.env` file, copy `.env.example` to `.env` with `cp .env.example .env` or `Copy-Item .env.example .env` in PowerShell.
3. Open your Supabase project, click **Connect** and select **Session pooler** on port **5432**. Copy the PostgreSQL connection string into `DATABASE_URL` in the root `.env`. Replace the password placeholder with your URL-encoded database password.

Your `.env` should follow this format. Replace the example values with the ones from your project.

```dotenv
DATABASE_URL="postgresql://postgres.PROJECT_REF:ENCODED_PASSWORD@aws-0-REGION.pooler.supabase.com:5432/postgres"
SUPABASE_POOLER_HOST=
JWT_SECRET=
```

Use the database connection string. The Supabase project web address, API keys and transaction pooler on port 6543 won't work here. Keep the connection string out of Git and the frontend.

For a new Supabase project or an upgrade, run the following to apply pending migrations. The meeting link feature requires migration `005_meeting_url`.

```sh
docker compose run --rm --build backend node --import ./src/pooler.js node_modules/prisma/build/index.js migrate deploy
```

### Start the app

For the first run or after code changes, use

```sh
docker compose up -d --build --wait
```

Open [Meet Scheduler](http://localhost:8080) or check [local API health](http://localhost:8080/api/health). A healthy API returns `{"ok":true}`.

If the images are already built, start without rebuilding.

```sh
docker compose up -d --wait
```

Stop the app with `docker compose down`. Accounts and bookings remain in Supabase. If you connect to the deployed project's database, local edits affect live data.

### Without Docker

The same `DATABASE_URL` is required. With Node.js 22.16+ and npm, run `npm run setup` once. For a new database, apply migrations with `node --env-file=.env backend/node_modules/prisma/build/index.js migrate deploy --schema=backend/prisma/schema.prisma`. Then run `npm start`. Stop Docker first because both modes use port 8080.


## Demo host

| Sign-in field | Demo account |
| --- | --- |
| Email | `ruchird270@gmail.com` |
| Password | `12345678` |

This account lives in the database used for the walkthrough. On a fresh installation, select **Create an account** and register those details with a username and time zone. Use this public password only for local demo data.

## Sharing the booking page and meeting room

1. In **Meeting types**, create or edit a meeting type. Paste an existing HTTPS room URL into **Meeting link**. Use a reusable room only if every guest booking this type should receive the same URL.
2. Select **Copy booking link** and send that page to guests. They can pick a time without seeing the room URL.
3. After a successful booking, the confirmation screen shows the room address, **Join meeting** and **Copy meeting link**. Guests should save it before leaving. The app does not send email.
4. The host can join or copy the room from **Bookings → Upcoming**. For separate rooms, leave the meeting type's URL empty and use **Add meeting link** on each upcoming booking. Send that link to the guest manually.

Each booking keeps the link it had at confirmation. Editing the meeting type affects future reservations only. The scheduler does not generate video rooms.

## Environment variables

| Variable | Required? | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | **Yes** | Supabase PostgreSQL connection string. The session pooler URL on port 5432 works with both local startup methods. |
| `SUPABASE_POOLER_HOST` | Only for Docker with a direct URL | If `DATABASE_URL` uses `db.PROJECT_REF.supabase.co`, supply the session pooler hostname so Docker can connect over IPv4. Leave blank with the full session pooler URL. |
| `JWT_SECRET` | Optional locally | Docker generates a signing key on startup when blank. Set a random value of at least 32 characters to keep sessions through Docker restarts. Native `npm start` generates a new key each time. |
| `PORT` | No | Compose fixes the internal API port at 4000. Both local modes serve the app on port 8080. |

Docker reads the root `.env` directly. If the backend fails to start, check `docker compose ps -a` and `docker compose logs --tail 40 backend`. Verify that the connection string uses the correct project, password and port before retrying.

## Deployment

The hosted frontend runs on Vercel. Its [routing configuration](frontend/vercel.json) forwards `/api/*` to the [Express API on Render](https://meeting-scheduler-sel7.onrender.com/api/health). The API connects to Supabase through Prisma. When the page opens, the browser calls `/api/health` in the background.

For a separate deployment, set the Vercel project root to `frontend` and change the proxy destination to your own backend. Leave `VITE_API_URL` unset when using the proxy. For a standalone frontend without a proxy, set it to your public API address at build time and redeploy.


## Tech stack

| Tools | How they're used |
| --- | --- |
| React, Vite, React Router | Build the dashboard and public booking pages and route shared links. |
| Tailwind CSS, Lucide React | Style forms, calendar controls and navigation. |
| Axios, TanStack Query, React Context | Send API requests, refresh slots and bookings, and share host session state. |
| Node.js, Express, Zod | Serve the REST API and validate requests. |
| bcrypt, JWT | Hash passwords and authenticate hosts. Guests can book without an account. |
| PostgreSQL, Prisma | Store schedules and reservations, run migrations and enforce booking constraints. |
| Luxon, Intl | Calculate local dates, detect the browser's time zone and display meeting times. |
| Docker Compose, Nginx | Start the services, serve the frontend and forward API requests. |
| Vitest, Supertest, Playwright | Test scheduling rules, API behavior and the browser booking flow. |

## Architecture

Docker runs the frontend and backend in two containers locally. The hosted version uses Vercel and Render. Both setups use Supabase PostgreSQL. The backend is a modular monolith. One application handles sign-in, host settings, meeting links and bookings, and stores the data in PostgreSQL.

Each link has its own date range and weekly hours. New links default to Monday through Friday, 11 am to 6 pm in the host's time zone, with weekends off. Hosts can change these hours or add multiple intervals per day. Editing a schedule leaves confirmed bookings in place.

### 1. Follow a request from the browser

```mermaid
flowchart TD
    H[Host] --> D[Dashboard]
    G[Guest] --> C[Public calendar and booking form]
    subgraph Browser["Browser"]
        D --> Q[Load or update meeting data]
        C --> Q
        S[Host session] -->|Signed token| A[API client]
        Q <-->|Requests and results| A
    end
    A <-->|Requests and responses| N[Local web server or Vercel]
    N -.->|Serve the app| Browser
    N <-->|API requests and responses| X
    subgraph API["Express API · Docker locally or Render online"]
        X[Request checks] --> R{Route}
        R -->|Auth rate limit| L[Register, login and logout]
        R -->|Check host session| P[Host routes]
        R -->|Public rate limit| B[Guest routes]
        P --> M[Profile, meeting links and their weekly hours]
        P --> K[Booking history and cancellation]
        B --> V[Resolve active meeting link]
        V --> E[Slot generator and booking service]
        M --> PR[Database access]
        K --> PR
        E --> PR
        L --> PR
    end
    PR <-->|SQL and transactions| DB[(Supabase PostgreSQL)]

```

The backend checks that hosts own the links and bookings they manage. Guests can view times and book through an active link without signing in.

### 2. How the guest calendar gets its times

```mermaid
flowchart TD
    Link["Guest opens /book/username/slug"] --> Resolve{Active event?}
    Resolve -->|No| Missing[Show unavailable link]
    Resolve -->|Yes| Details[Show host, duration and booking dates]
    Details --> Pick[Guest chooses a local date and time zone]
    Pick --> Range[Luxon converts local day boundaries to UTC]
    Range --> Dates[Find all host dates overlapping that UTC window]
    Dates --> Filter[Keep host dates inside the event date range]
    Hours[This link’s weekly hours and duration] --> Grid
    Filter --> Grid[Generate complete slots in each interval]
    Busy[Confirmed bookings across all host links] --> Exclude
    Grid --> Exclude[Remove past, busy and out-of-day starts]
    Exclude --> Result{Any slots left?}
    Result -->|Yes| Show[Return UTC pairs and display local times]
    Result -->|No| Empty[Offer another date]
    Empty --> Pick
```

### 3. What happens when two guests want the same time

```mermaid
sequenceDiagram
    autonumber
    actor A as Guest A
    actor B as Guest B
    participant API as Booking service
    participant DB as PostgreSQL
    A->>API: Confirm a 10 am call
    API->>DB: Begin transaction and lock host row
    B->>API: Confirm an overlapping meeting
    API->>DB: Second transaction waits for the same host
    API->>DB: Lock event for reading and reload schedule
    DB-->>API: Current rules and confirmed bookings
    API->>API: Regenerate slots and verify selected start
    API->>DB: Insert confirmed booking and commit
    DB-->>API: Booking saved and host lock released
    API-->>A: 201 with confirmation and optional meeting link
    DB-->>API: Second transaction acquires the host lock
    API->>DB: Read updated bookings
    API->>API: Requested start now overlaps
    API->>DB: Roll back second transaction
    API-->>B: 409 Conflict
    B->>API: Refresh slots for the selected date
    API-->>B: Remaining times
```

For example, a confirmed 10:00–10:30 intro call blocks a 10:15 design review. A meeting starting at 10:30 is fine. The [PostgreSQL exclusion constraint](backend/prisma/migrations/002_guards/migration.sql) enforces this across meeting types by comparing the host ID and confirmed time ranges. Each range includes its start and excludes its end.

## Database schema

```mermaid
erDiagram
    direction LR
    EventType ||--o{ Availability : schedules
    User ||--o{ EventType : owns
    EventType ||--o{ Booking : receives
    User {
        int id PK
        string username UK
        string email UK
        string passwordHash
        string timezone
        int version
        timestamptz createdAt
    }
    Availability {
        int id PK
        int eventId FK
        int weekday
        int start
        int end
    }
    EventType {
        int id PK
        int hostId FK
        string title
        string meetingUrl
        string slug
        string description
        int duration
        date fromDate
        date toDate
        boolean active
    }
    Booking {
        int id PK
        int hostId FK
        int eventId FK
        string title
        string meetingUrl
        string name
        string email
        string timezone
        timestamptz start
        timestamptz end
        string status
        timestamptz createdAt
    }
```

The [Prisma schema](backend/prisma/schema.prisma) has four tables.

| Table | What's stored |
| --- | --- |
| User | Unique username and email, password hash, host time zone and session version. |
| Availability | One weekly interval per row, linked to a meeting type. Monday is day 1. Start and end are minutes from midnight. |
| EventType | Host, title, description, duration, inclusive date range, active status and a link slug unique to that host. |
| Booking | Host and event IDs, meeting title at booking time, guest details, time zone, start, end and confirmed or cancelled status. |

Each meeting type can have several intervals on the same day. A combined foreign key ensures each booking belongs to the host who owns the meeting type.

## Time zones and daylight saving

The guest page detects the browser's time zone through `Intl` and lets the guest change it. The app uses IANA names such as `Asia/Kolkata`, `Europe/London` and `America/New_York`. The available list depends on the browser's time zone data. The API validates the selected zone with Luxon.

Weekly hours follow the host's local clock. Confirmed meetings use PostgreSQL `timestamptz` and travel through the API as UTC timestamps. Changing the host's time zone changes how future availability is calculated. Existing meetings keep their original instant.

A Monday in Los Angeles can include Tuesday morning in Tokyo. To cover both dates, the backend converts the guest's local midnight and the next midnight into UTC and checks every host date in that interval. A meeting that crosses midnight appears on the guest's start date.

On a daylight saving change, a day can last 23 or 25 hours. The generator walks elapsed minutes, skips missing clock times and includes both occurrences of a repeated hour. The time buttons show UTC offsets so guests can tell them apart.

## AI tool usage

I chose the modular monolith, the feature-based project structure and the rules for handling time zones and overlapping bookings. I used OpenAI Codex to turn those requirements into working code, debug edge cases and test the complete booking flow. I started with an empty repository and the assignment brief. I didn't use a starter template, tutorial or external repository.

### Frontend

- Built responsive layouts for the host dashboard and guest booking page.
- Implemented the calendar, time zone selector and available time buttons.
- Created forms for meeting types and multiple availability intervals per day.
- Connected React components to the API using Axios and TanStack Query.
- Added loading states, conflict messages and the booking confirmation screen.

### Backend

- Implemented Express routes, Zod validation and JWT authentication.
- Wrote the Luxon slot generation code and handled daylight saving edge cases.
- Implemented the booking transaction and PostgreSQL overlap constraint.
- Wrote tests for concurrent requests, cancellation, ownership and time zone conversion.

Codex also helped with Docker configuration, browser testing and this README.
