import { Router } from "express";
import { z } from "zod";
import { db, email, id, zone, meetingUrl } from "../core.js";
import { resolveEvent } from "../events/routes.js";
import { available, book } from "./service.js";
const request = z.strictObject({
  name: z.string().trim().min(1).max(100),
  email,
  timezone: zone,
  start: z.iso.datetime(),
});
const query = z.object({
  date: z.iso
    .date()
    .refine((d) => +d.slice(0, 4) >= 1970 && +d.slice(0, 4) < 9999),
  timezone: zone,
});
export const guest = Router({ mergeParams: true });
guest.get("/", async (req, res) => {
  const { title, description, duration, host, fromDate, toDate } =
    await resolveEvent(db, req.params);
  res.json({
    title,
    description,
    duration,
    username: host.username,
    hostZone: host.timezone,
    fromDate: fromDate?.toISOString().slice(0, 10),
    toDate: toDate?.toISOString().slice(0, 10),
  });
});
guest.get("/slots", async (req, res) => {
  const { date, timezone } = query.parse(req.query);
  res.json(
    await available(db, await resolveEvent(db, req.params), date, timezone),
  );
});
guest.post("/bookings", async (req, res) =>
  res.status(201).json(await book(req.params, request.parse(req.body))),
);
export const bookings = Router();
bookings.get("/", async (req, res) => {
  const { period, page } = z
    .object({
      period: z.enum(["past", "upcoming", "cancelled"]).default("upcoming"),
      page: id.max(10000).default(1),
    })
    .parse(req.query);
  const past = period === "past";
  res.json(
    await db.booking.findMany({
      where: {
        hostId: req.user.id,
        ...(period === "cancelled"
          ? { status: "CANCELLED" }
          : {
              status: "CONFIRMED",
              end: past ? { lte: new Date() } : { gt: new Date() },
            }),
      },
      orderBy: [
        { start: period === "upcoming" ? "asc" : "desc" },
        { id: "asc" },
      ],
      take: 10,
      skip: (page - 1) * 10,
    }),
  );
});
bookings.patch("/:id/meeting-link", async (req, res) => {
  const data = z.strictObject({ meetingUrl }).parse(req.body);
  res.json(
    await db.booking.update({
      where: {
        id: id.parse(req.params.id),
        hostId: req.user.id,
        status: "CONFIRMED",
        end: { gt: new Date() },
        meetingUrl: null,
      },
      data,
    }),
  );
});
bookings.patch("/:id/cancel", async (req, res) => {
  res.json(
    await db.booking.update({
      where: {
        hostId: req.user.id,
        id: id.parse(req.params.id),
        status: "CONFIRMED",
        end: { gt: new Date() },
      },
      data: { status: "CANCELLED" },
    }),
  );
});
