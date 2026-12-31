# Meet Scheduler

## Run locally with Supabase

Use Node.js 22.16+ and npm. No Docker containers are needed. Keep your existing root `.env`, or copy `.env.example` if you don't have one. Set `DATABASE_URL` to your Supabase PostgreSQL connection string. Use the direct URL on IPv6 or the session pooler on IPv4. Keep database credentials out of the frontend.

From the repository root, run `npm run setup` once to install both packages and generate Prisma Client. For a **new empty database only**, apply the migrations with `node --env-file=.env backend/node_modules/prisma/build/index.js migrate deploy --schema=backend/prisma/schema.prisma`.

If the Docker stack is running, stop it first with `docker compose stop` to release port 8080. Start the local app with

```sh
npm start
```

Open [Meet Scheduler](http://localhost:8080). One loopback-only Node process serves the React build and the API. Sign in again after restarting. The local server requires TLS and uses a fresh signing key each time. It never seeds, copies accounts or runs migrations on startup. If you choose the deployed database, changes to bookings and accounts affect the live app too.

### Optional Docker frontend and API with Supabase

For Docker networks without IPv6, keep the direct `DATABASE_URL` and set `SUPABASE_POOLER_HOST` in the root `.env` to the session pooler hostname from Supabase Connect. Alternatively, use the complete session pooler URL on port 5432 as `DATABASE_URL`. With Docker Compose 2.24.4 or newer, run

```sh
docker compose -p scheduler-cloud -f docker-compose.yml -f compose.supabase.yml up -d --build --wait
```

Open http://localhost:8081. This starts only the frontend and API, with a fresh signing key and no database migrations. Stop them using the same command with `down` in place of `up -d --build --wait`.

## Alternative for reviewers · isolated Docker stack

Start Docker Desktop, open a terminal in the repository root and run these commands once.

```sh
cp .env.example .env
docker compose up -d --build --wait
```

In PowerShell, you can use `Copy-Item .env.example .env` for the first command. If you already have a `.env` file, keep it.

Open [Meet Scheduler](http://localhost:8080). Docker runs PostgreSQL, the Express API and the React app. The API applies database migrations before it starts. You don't need to install Node.js or PostgreSQL separately.

### Starting Docker again

If you've already built the images, run this from the same folder.

```sh
docker compose up -d --wait
```

Use `docker compose down` to stop the app. Your accounts and meetings stay in the database volume. After pulling code changes, use the first run's build command again.

## Demo host

| Sign-in field | Demo account |
| --- | --- |
| Email | `ruchird270@gmail.com` |
| Password | `12345678` |

This account lives in the database used for the walkthrough. On a fresh installation, select **Create an account** and register those details with a username and time zone. Use this public password only for local demo data.

### Optional sample schedule

To try the app without setting up a schedule, run the seed command once.

```sh
docker compose exec backend npm run seed
```

| Sign-in field | Value |
| --- | --- |
| Email | `mira@example.test` |
| Password | Copy the password printed after `Demo sign-in` in the terminal. |

The seed generates a password for your installation. Running it again leaves the existing account unchanged and won't print the password again. If you've lost it, you can register another host.

Mira offers a 30-minute intro call and a 45-minute design review on weekdays, 9 am–noon and 2–5 pm in Kolkata. Open [Mira's booking link](http://localhost:8080/book/mira/intro) in a private window, choose a weekday and book a call. Back in the host dashboard, open **Bookings → Upcoming**. Cancel the call and refresh the guest page to see the slot reopen.

## What's in .env?

The defaults work for the isolated Docker setup. Keep your own `.env` out of Git.

| Variable | What it does |
| --- | --- |
| `JWT_SECRET` | Signs host login tokens. Leave it blank for Docker to generate a key at startup. Set a random value of at least 32 characters to keep sessions valid across restarts. A shorter value stops the API from starting. |
| `DATABASE_URL` | Set this to the Supabase PostgreSQL URL for `npm start`. The isolated Docker stack supplies its own database address. |
| `PORT` | Express listens on 4000 inside Docker. Open the app on port 8080. |

If startup fails, run `docker compose ps -a` and `docker compose logs --tail 40 backend`.

The API accepts browser requests from any origin. Separate frontends can use `http://localhost:8080/api` on the same machine. Send the host JWT in the `Authorization: Bearer <token>` header. Cross-origin cookies are disabled.

### Hosting the frontend separately

For this Vercel deployment, use `frontend` as the project root. The [routing configuration](frontend/vercel.json) forwards `/api/*` to the Express service on Render and serves React for direct dashboard and booking links. Leave `VITE_API_URL` unset to use that proxy. If you fork the project, change the proxy destination to your own API before deploying.

With Docker Compose, leave `VITE_API_URL` unset. The frontend uses the built-in `/api` proxy. For a standalone Vite deployment, set `VITE_API_URL` in the frontend build environment to the public backend address, for example `https://api.example.com/api`, then rebuild and redeploy the frontend. The health check and sign-in use the same address. Verify that `/api/health` returns JSON from the API. An HTML page there means the request reached a website fallback.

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

The optional Docker stack runs in three containers for the frontend, backend and database. The backend is a modular monolith. One application handles sign-in, host settings, meeting links and bookings, and stores the data in PostgreSQL.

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
    A <-->|HTTP on port 8080| N[Web server]
    N -.->|Serve the app| Browser
    N <-->|API requests and responses| X
    subgraph API["Backend"]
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
    PR <-->|SQL and transactions| DB[(PostgreSQL)]
    DB --- Vol[Persistent Docker volume]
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
    API-->>A: 201 with confirmation details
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
