import { Router } from "express";
import { z } from "zod";
import { db, slug, id, fail } from "../core.js";
const date = z.iso
  .date()
  .refine((d) => d >= "1970-01-01" && d < "9999-01-01")
  .transform((d) => new Date(d));
const event = z
  .strictObject({
    fromDate: date,
    toDate: date,
    title: z.string().trim().min(1).max(100),
    description: z.string().trim().max(1000).default(""),
    slug,
    duration: z.union([15, 30, 45, 60].map((n) => z.literal(n))),
    active: z.boolean().default(true),
  })
  .refine(
    (e) => e.fromDate <= e.toDate,
    "End date must be on or after start date.",
  );
export const events = Router();
events.get("/", async (req, res) =>
  res.json(
    await db.eventType.findMany({
      where: { hostId: req.user.id },
      orderBy: { id: "asc" },
    }),
  ),
);
events.post("/", async (req, res) =>
  res.status(201).json(
    await db.eventType.create({
      data: { ...event.parse(req.body), hostId: req.user.id },
    }),
  ),
);
events.put("/:id", async (req, res) =>
  res.json(
    await db.eventType.update({
      where: { id: id.parse(req.params.id), hostId: req.user.id },
      data: event.parse(req.body),
    }),
  ),
);
export async function resolveEvent(client, params) {
  const found = await client.eventType.findFirst({
    where: {
      slug: slug.parse(params.slug),
      active: true,
      host: { username: slug.parse(params.username) },
    },
    include: {
      host: { select: { username: true, timezone: true, hours: true } },
    },
  });
  if (!found) fail(404, "This booking link is unavailable.");
  return found;
}
