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
const event = { title: "Intro", slug: "intro", duration: 30 };
const hours = [{ weekday: 1, start: 600, end: 720 }];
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
  process.env.ORIGIN = "http://localhost:5173";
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
  await api.put("/api/hours").set("Authorization", a).send(hours).expect(200);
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
      .put("/api/hours")
      .set("Authorization", a)
      .send([...hours, { weekday: 1, start: 600, end }])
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
