import { beforeAll, afterAll, it, expect } from "vitest";
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import request from "supertest";
import { DateTime } from "luxon";
const docker = (...args) =>
  execFileSync("docker", args, { encoding: "utf8" }).trim();
let container, api, db, a, b;
const date = DateTime.utc().plus({ weeks: 2 }).startOf("week").toISODate();
const password = randomUUID();
const registration = (username) => ({
  username,
  email: username + "@example.test",
  timezone: "UTC",
  password,
});
const link = "/api/book/alex/";
const hours = [{ weekday: 1, start: 600, end: 720 }];
const event = {
  hours,
  fromDate: date,
  toDate: date,
  title: "Intro",
  slug: "intro",
  duration: 30,
};

beforeAll(async () => {
  const key = randomUUID();
  container = docker(
    "run",
    "--rm",
    "-d",
    "-p",
    "127.0.0.1::5432",
    "-e",
    "POSTGRES_PASSWORD=" + key,
    "-e",
    "POSTGRES_DB=scheduler_test",
    "postgres:16",
  );
  const port = docker("port", container, "5432/tcp").split(":").at(-1);
  process.env.DATABASE_URL =
    "postgresql://postgres:" + key + "@127.0.0.1:" + port + "/scheduler_test";
  process.env.JWT_SECRET = randomUUID();
  for (let i = 0; i < 60; i++) {
    if (
      docker("inspect", "--format", "{{.State.Running}}", container) !== "true"
    )
      throw Error("Database stopped");
    try {
      docker("exec", container, "pg_isready", "-h", "127.0.0.1");
      break;
    } catch {
      await new Promise((r) => setTimeout(r, 500));
    }
  }
  execFileSync(process.execPath, [
    "node_modules/prisma/build/index.js",
    "migrate",
    "deploy",
  ]);
  db = (await import("../src/core.js")).db;
  api = request((await import("../src/app.js")).app);
  async function signup(name) {
    return (
      "Bearer " +
      (
        await api
          .post("/api/auth/register")
          .send(registration(name))
          .expect(201)
      ).body.token
    );
  }
  a = await signup("alex");
  b = await signup("bob");

  for (const data of [
    event,
    { ...event, slug: "long", duration: 60 },
    { ...event, slug: "off", active: false },
  ])
    await api
      .post("/api/events")
      .set("Authorization", a)
      .send(data)
      .expect(201);
}, 120000);
afterAll(async () => {
  await db?.$disconnect();
  if (container) docker("stop", "-t", "1", container);
}, 30000);
it("requires an ordered date range", async () => {
  for (const fromDate of [undefined, "2099-01-01", "2030-02-30"]) {
    await api
      .post("/api/events")
      .set("Authorization", a)
      .send({ ...event, slug: "invalid", fromDate })
      .expect(400);
  }
});
it("blocks out-of-window slots and forged bookings on otherwise open Mondays", async () => {
  for (const weeks of [-1, 1]) {
    const day = DateTime.fromISO(date, { zone: "utc" })
      .plus({ weeks })
      .toISODate();
    const response = await api
      .get(link + "intro/slots")
      .query({ date: day, timezone: "UTC" })
      .expect(200);
    expect(response.body).toEqual([]);
    await api
      .post(link + "intro/bookings")
      .send({
        name: "Guest",
        email: "guest@example.test",
        timezone: "UTC",
        start: day + "T10:00:00Z",
      })
      .expect(409);
  }
});
it("defaults each new link to weekdays 11-18 and edits only its own schedule", async () => {
  const data = { ...event, slug: "custom", hours: undefined };
  const { body } = await api
    .post("/api/events")
    .set("Authorization", a)
    .send(data)
    .expect(201);
  expect(body.hours).toEqual(
    [1, 2, 3, 4, 5].map((weekday) => ({ weekday, start: 660, end: 1080 })),
  );
  const times = async (slug) =>
    (
      await api
        .get(link + slug + "/slots")
        .query({ date, timezone: "UTC" })
        .expect(200)
    ).body;
  expect(await times("custom")).toHaveLength(14);
  const update = (hours) =>
    api
      .put("/api/events/" + body.id)
      .set("Authorization", a)
      .send({ ...data, hours })
      .expect(200);
  await update([
    { weekday: 1, start: 780, end: 810 },
    { weekday: 1, start: 900, end: 930 },
  ]);
  expect((await times("custom")).map((s) => s.start.slice(11, 16))).toEqual([
    "13:00",
    "15:00",
  ]);
  await update([]);
  expect(await times("custom")).toHaveLength(0);
  expect(await times("intro")).toHaveLength(4);
});
it("requires authentication", async () => {
  await api.get("/api/events").expect(401);
});
it("rejects timezone typos", async () => {
  await api
    .put("/api/me")
    .set("Authorization", a)
    .send({ timezone: "Mars/Base" })
    .expect(400);
});
it("rejects invalid and overlapping hours", async () => {
  for (const end of [599, 600, 630])
    await api
      .put("/api/events/1")
      .set("Authorization", a)
      .send({ ...event, hours: [...hours, { weekday: 1, start: 600, end }] })
      .expect(400);
});
it("scopes event edits to owner", async () => {
  await api
    .put("/api/events/1")
    .set("Authorization", b)
    .send(event)
    .expect(404);
});
it("hides missing and inactive links", async () => {
  for (const slug of ["missing", "off"]) await api.get(link + slug).expect(404);
});
it("rejects forged durations", async () => {
  await api
    .post(link + "intro/bookings")
    .send({
      name: "Test",
      email: "a@example.test",
      start: date + "T10:00:00Z",
      timezone: "UTC",
      duration: 1,
    })
    .expect(400);
});
it("admits just one overlapping request across types and releases it on cancellation", async () => {
  const timezone = "Asia/Kolkata";
  const slots = async () =>
    (
      await api
        .get(link + "intro/slots")
        .query({ date, timezone })
        .expect(200)
    ).body;
  const original = await slots();
  expect(original).toHaveLength(4);
  const reserve = (slug, start) =>
    api
      .post(link + slug + "/bookings")
      .send({ name: "Guest", email: "guest@example.test", timezone, start });
  await reserve("intro", date + "T10:11:00Z").expect(409);
  const results = await Promise.all([
    reserve("intro", original[1].start),
    reserve("long", original[0].start),
  ]);
  expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
  expect(await slots()).not.toContainEqual(original[1]);
  const [row] = (
    await api.get("/api/bookings").set("Authorization", a).expect(200)
  ).body;
  const { hostId, eventId, title, name, email } = row;
  await expect(
    db.booking.create({
      data: {
        hostId,
        eventId,
        title,
        name,
        email,
        timezone,
        start: new Date(original[1].start),
        end: new Date(original[1].end),
      },
    }),
  ).rejects.toThrow(/host_no_overlap/);
  const cancel = "/api/bookings/" + row.id + "/cancel";
  await api.patch(cancel).set("Authorization", b).expect(404);
  await api.patch(cancel).set("Authorization", a).expect(200);
  expect(await slots()).toEqual(original);
  await reserve("intro", original[1].start).expect(201);
  await reserve("intro", original[2].start).expect(201);
});
it("keeps meeting links private until confirmation and snapshots the booked URL", async () => {
  const meetingUrl = "https://meet.example.test/team?room=12";
  const fields = {
    ...event,
    slug: "video",
    meetingUrl,
    hours: [{ weekday: 1, start: 960, end: 1020 }],
  };
  const create = (body) =>
    api.post("/api/events").set("Authorization", a).send(body);
  for (const invalid of [
    "javascript:alert(1)",
    "http://unsafe.test",
    "https://user:pass@example.test",
  ])
    await create({ ...fields, meetingUrl: invalid }).expect(400);
  const created = await create(fields).expect(201);
  expect((await api.get(link + "video").expect(200)).body).not.toHaveProperty(
    "meetingUrl",
  );
  const guest = {
    name: "Sam",
    email: "sam@example.test",
    timezone: "UTC",
    start: date + "T16:00:00Z",
  };
  await api
    .post(link + "video/bookings")
    .send({ ...guest, meetingUrl })
    .expect(400);
  expect(
    (
      await api
        .post(link + "video/bookings")
        .send(guest)
        .expect(201)
    ).body.meetingUrl,
  ).toBe(meetingUrl);
  await api
    .put("/api/events/" + created.body.id)
    .set("Authorization", a)
    .send({ ...fields, meetingUrl: null })
    .expect(200);
  const list = async () =>
    (await api.get("/api/bookings").set("Authorization", a).expect(200)).body;
  expect(
    (await list()).find((r) => r.start === date + "T16:00:00.000Z").meetingUrl,
  ).toBe(meetingUrl);
  const later = await api
    .post(link + "video/bookings")
    .send({ ...guest, start: date + "T16:30:00Z" })
    .expect(201);
  expect(later.body.meetingUrl).toBeNull();
  const row = (await list()).find((r) => r.start === later.body.start);
  const path = "/api/bookings/" + row.id + "/meeting-link";
  await api
    .patch(path)
    .set("Authorization", b)
    .send({ meetingUrl })
    .expect(404);
  await api
    .patch(path)
    .set("Authorization", a)
    .send({ meetingUrl })
    .expect(200);
  await api
    .patch(path)
    .set("Authorization", a)
    .send({ meetingUrl })
    .expect(404);
});
it("revokes a signed token after logout", async () => {
  await api.post("/api/auth/logout").set("Authorization", b).expect(204);
  await api.get("/api/me").set("Authorization", b).expect(401);
});

it("allows cross-origin bearer requests without bypassing host authentication", async () => {
  for (const origin of ["https://client.example", "http://localhost:5173"]) {
    const preflight = await api
      .options("/api/events/1")
      .set("Origin", origin)
      .set("Access-Control-Request-Method", "PUT")
      .set("Access-Control-Request-Headers", "Authorization, Content-Type")
      .expect(204)
      .expect("Access-Control-Allow-Origin", "*")
      .expect("Access-Control-Allow-Methods", /PUT/)
      .expect("Access-Control-Allow-Headers", /Authorization/i);
    expect(
      preflight.headers["access-control-allow-credentials"],
    ).toBeUndefined();
    await api
      .get("/api/events")
      .set("Origin", origin)
      .expect(401)
      .expect("Access-Control-Allow-Origin", "*");
    await api
      .get("/api/events")
      .set("Origin", origin)
      .set("Authorization", a)
      .expect(200)
      .expect("Access-Control-Allow-Origin", "*");
  }
});
