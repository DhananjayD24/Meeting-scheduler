import express from "express";
import cors from "cors";
import helmet from "helmet";
import { rateLimit } from "express-rate-limit";
import { db, env, errors } from "./core.js";
import { auth } from "./auth/routes.js";
import { protect } from "./auth/service.js";
import { users } from "./users/routes.js";
import { availability } from "./availability/routes.js";
import { events } from "./events/routes.js";
import { bookings, guest } from "./bookings/routes.js";
export const app = express();
if (process.env.PROXY === "1") app.set("trust proxy", 1);
app.use(
  helmet(),
  cors({ origin: env.ORIGIN }),
  express.json({ limit: "32kb" }),
  (req, res, next) => {
    res.set("Cache-Control", "no-store");
    next();
  },
);
const limit = (n) =>
  rateLimit({
    windowMs: 60000,
    limit: n,
    message: { error: "Too many requests. Try again in a minute." },
  });
app.get("/api/health", async (req, res) => {
  await db.$queryRaw`SELECT 1`;
  res.json({ ok: true });
});
app.use("/api/auth", limit(20), auth);
app.use("/api/book/:username/:slug", limit(120), guest);
app.use("/api/me", protect, users);
app.use("/api/hours", protect, availability);
app.use("/api/events", protect, events);
app.use("/api/bookings", protect, bookings);
app.use((req, res) => res.status(404).json({ error: "Not found" }));
app.use(errors);
