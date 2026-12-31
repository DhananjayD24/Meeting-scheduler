# Meet Scheduler

## First run with Docker

Start Docker Desktop, open a terminal in the repository root and run these commands once.

```sh
cp .env.example .env
docker compose up -d --build --wait
```

In PowerShell, you can use `Copy-Item .env.example .env` for the first command. If you already have a `.env` file, keep it.

Open [Meet Scheduler](http://localhost:8080). Docker runs PostgreSQL, the Express API and the React app. The API applies database migrations before it starts. You don't need to install Node.js or PostgreSQL separately.

## Starting again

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

The defaults work for local Docker use. Keep your own `.env` out of Git.

| Variable | What it does |
| --- | --- |
| `JWT_SECRET` | Signs host login tokens. Leave it blank for Docker to generate a key at startup. Set a random value of at least 32 characters to keep sessions valid across restarts. A shorter value stops the API from starting. |
| `ORIGIN` | Browser origin allowed by the API. Defaults to `http://localhost:8080`. |
| `DATABASE_URL` | Prisma's PostgreSQL connection string. Compose supplies the internal address for the `meet_scheduler` database, so leave this blank. |
| `PORT` | Express listens on 4000 inside Docker. Open the app on port 8080. |

If startup fails, run `docker compose ps -a` and `docker compose logs --tail 40 backend`.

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

Meet Scheduler runs in three containers. Nginx serves the React build and forwards API calls to Express. The backend is a modular monolith. Authentication, profile settings, availability, meeting types and bookings live in one Node.js process and share a PostgreSQL database.

### 1. Follow a request from the browser

```mermaid
flowchart TD
    H[Host] --> D[Dashboard]
    G[Guest] --> C[Public calendar and booking form]
    subgraph Browser["Browser · React Router"]
        D --> Q[TanStack Query]
        C --> Q
        S[Auth Context and session storage] -->|Host token| A[Axios]
        Q <-->|Requests and results| A
    end
    A <-->|HTTP on port 8080| N[Nginx]
    N -.->|Static React build| Browser
    N <-->|/api requests and JSON responses| X
    subgraph API["Express · port 4000"]
        X[Helmet, CORS and JSON parser] --> R{Route}
        R -->|Auth rate limit| L[Register, login and logout]
        R -->|Verify JWT and session version| P[Host routes]
        R -->|Public rate limit| B[Guest routes]
        P --> M[Profile, hours and meeting types]
        P --> K[Booking history and cancellation]
        B --> V[Resolve active meeting link]
        V --> E[Slot generator and booking service]
        M --> PR[Prisma Client]
        K --> PR
        E --> PR
        L --> PR
    end
    PR <-->|SQL and transactions| DB[(PostgreSQL)]
    DB --- Vol[Persistent Docker volume]
```

The browser sends requests to one origin. Zod validates request data inside the routes. A shared error handler returns a status code and a message that the UI can display. The health check at `/api/health` runs `SELECT 1` against PostgreSQL.

### 2. How a host creates a link

```mermaid
sequenceDiagram
    autonumber
    actor H as Host
    participant UI as React dashboard
    participant API as Express
    participant DB as PostgreSQL via Prisma
    H->>UI: Register or sign in
    UI->>API: POST /api/auth/register or /api/auth/login
    API->>DB: Store bcrypt hash or look up account
    DB-->>API: Host and session version
    API-->>UI: Public profile and signed JWT
    Note over UI,API: Axios attaches the token to host requests
    H->>UI: Choose host time zone
    UI->>API: PUT /api/me
    API->>DB: Update host time zone
    H->>UI: Choose title, slug, duration, dates and weekly hours
    UI->>API: POST /api/events
    API->>DB: Save meeting type and its hours together
    DB-->>API: Saved event
    API-->>UI: 201 Created
    UI-->>H: Copy /book/username/slug
    H->>UI: Sign out
    UI->>API: POST /api/auth/logout
    API->>DB: Increment session version
    API-->>UI: 204, clear local session
```

In **Meeting types → New meeting type**, choose **From date** and **To date**. Both dates count in the host's time zone. For a one-day meeting link, choose the same date twice. Each link has its own **Weekly availability** inside this form. New links start with Monday–Friday, 11 am–6 pm, and weekends off. Check a day to enable it, change the times or use **+** for a second interval. Uncheck a day to close it.

For example, you can offer weekday intro calls and Saturday reviews. If the schedules overlap, booking one link still blocks that time on every other link owned by the same host. Existing links inherit a copy of the host's previous hours when the database is upgraded.

Editing a link changes future slot searches. Existing bookings keep their original times. Links created before date ranges were introduced stay unrestricted until edited.

### 3. How the guest calendar gets its times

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

### 4. What happens when two guests want the same time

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

### 5. How cancellation reopens a slot

```mermaid
sequenceDiagram
    actor H as Host
    participant UI as Dashboard
    participant API as Express
    participant DB as PostgreSQL
    actor G as Guest
    H->>UI: Open Upcoming
    UI->>API: GET /api/bookings
    API->>DB: Filter by host, status and end time
    DB-->>API: Page of bookings
    API-->>UI: Meeting and guest details
    H->>UI: Confirm cancellation
    UI->>API: PATCH /api/bookings/id/cancel
    API->>DB: Update owned, confirmed meeting to CANCELLED
    DB-->>API: Updated booking
    API-->>UI: Refresh history and upcoming list
    G->>API: Request slots again
    API->>DB: Read only confirmed conflicts
    API-->>G: Include released time if still valid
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
