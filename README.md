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

The backend is a modular monolith. Authentication, users, availability, meeting types and bookings live in separate modules under [backend/src](backend/src). They share one Express process and one database, so checking availability and saving a booking can happen in a single transaction.

```text
Browser → Nginx on localhost:8080
          ├── /       → React app
          └── /api/*  → Express → Prisma → PostgreSQL
```

The [frontend](frontend/src) separates the host dashboard from the guest booking flow. Both use the same API client. The API checks ownership before a host can edit a meeting type or cancel a booking.

## How a meeting gets booked

A host shares a link like `/book/mira/intro`. All of that host's meeting types use the same weekly hours and booking history.

1. The [slot generator](backend/src/availability/slots.js) reads the host's hours and the meeting duration. It calculates slots on demand, skipping past times, incomplete intervals and confirmed bookings.
2. The guest sends their name, email, time zone and selected start time. The [booking service](backend/src/bookings/service.js) locks the host row in a transaction, reads the current meeting type and checks the slot again. The server calculates the end time.
3. If two guests compete for the same time, one gets the booking. The other gets HTTP 409 and a refreshed list of times.
4. Cancellation keeps the booking in the host's history. Its time becomes available again if it still fits the schedule.

For example, a confirmed 10:00–10:30 intro call blocks a 10:15 design review. A meeting starting at 10:30 is fine. The [PostgreSQL exclusion constraint](backend/prisma/migrations/002_guards/migration.sql) enforces this across meeting types by comparing the host ID and confirmed time ranges. Each range includes its start and excludes its end.

## Database schema

The [Prisma schema](backend/prisma/schema.prisma) has four tables.

| Table | What's stored |
| --- | --- |
| User | Unique username and email, password hash, host time zone and session version. |
| Availability | One weekly interval per row, linked to a host. Monday is day 1. Start and end are minutes from midnight. |
| EventType | Host, title, description, duration, active status and a link slug unique to that host. |
| Booking | Host and event IDs, meeting title at booking time, guest details, time zone, start, end and confirmed or cancelled status. |

One host can have several intervals on the same day and several meeting types. A combined foreign key ensures each booking belongs to the host who owns the meeting type.

## Time zones and daylight saving

The guest page detects the browser's time zone through `Intl` and lets the guest change it. The app uses IANA names such as `Asia/Kolkata`, `Europe/London` and `America/New_York`. The available list depends on the browser's time zone data. The API validates the selected zone with Luxon.

Weekly hours follow the host's local clock. Confirmed meetings use PostgreSQL `timestamptz` and travel through the API as UTC timestamps. Changing the host's time zone changes how future availability is calculated. Existing meetings keep their original instant.

A Monday in Los Angeles can include Tuesday morning in Tokyo. To cover both dates, the backend converts the guest's local midnight and the next midnight into UTC and checks every host date in that interval. A meeting that crosses midnight appears on the guest's start date.

On a daylight saving change, a day can last 23 or 25 hours. The generator walks elapsed minutes, skips missing clock times and includes both occurrences of a repeated hour. The time buttons show UTC offsets so guests can tell them apart.

## Tests

Docker runs the app on its own. To run the automated checks from the source tree, use Node.js 22.16+ and npm with Docker running.

- In `backend`, run `npm ci`, `npx prisma generate`, `npm run lint` and `npm test`. API tests create a temporary PostgreSQL container.
- In `frontend`, run `npm ci`, `npm run lint` and `npm run build`. For the browser test, run `npx playwright install chromium` followed by `npx playwright test e2e`. It uses a separate Compose project and requires Compose 2.24.4 or later.

## Current limits

Availability repeats weekly. There are no holiday overrides, calendar integrations or confirmation emails. Guests see confirmation on screen. The Docker setup is for local review. PostgreSQL trusts its private Docker network and has no published port.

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
