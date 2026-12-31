import express from "express";
import { randomBytes } from "node:crypto";
import { fileURLToPath } from "node:url";

// Local mode deliberately uses only the configured Supabase project.
let database;
try {
  database = new URL(process.env.DATABASE_URL);
  if (
    !["postgres:", "postgresql:"].includes(database.protocol) ||
    !/^([\w-]+\.)+(supabase\.co|pooler\.supabase\.com)$/.test(database.hostname)
  )
    throw new Error();
} catch {
  throw new Error(
    "Set DATABASE_URL in the root .env to a Supabase PostgreSQL connection string.",
  );
}
database.searchParams.set("sslmode", "require");
process.env.DATABASE_URL = database.href;
// Do not accept sessions issued for a local Docker account with the same numeric id.
process.env.JWT_SECRET = randomBytes(32).toString("hex");
const { app } = await import("./src/app.js");
const { db } = await import("./src/core.js");
const dist = fileURLToPath(new URL("../frontend/dist/", import.meta.url));
const local = express();
local.disable("x-powered-by");
local.use((req, res, next) =>
  req.path.startsWith("/api/") ? app(req, res) : next(),
);
local.use(express.static(dist));
local.get(
  ["/", "/events", "/bookings", "/settings", "/book/:username/:slug"],
  (req, res) => res.sendFile("index.html", { root: dist }),
);
try {
  await db.$queryRaw`SELECT 1`;
} catch {
  await db.$disconnect();
  throw new Error(
    "Cannot reach Supabase. Check DATABASE_URL and network connectivity.",
  );
}
const server = local.listen(8080, "127.0.0.1", () =>
  console.log("Meet Scheduler on http://localhost:8080 using Supabase"),
);
server.on("error", async (error) => {
  console.error(
    error.code === "EADDRINUSE"
      ? "Port 8080 is busy. Stop the Docker frontend or the previous local server."
      : error.code,
  );
  await db.$disconnect();
  process.exitCode = 1;
});
for (const signal of ["SIGINT", "SIGTERM"])
  process.once(signal, () => server.close(() => db.$disconnect()));
