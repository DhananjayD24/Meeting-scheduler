import { Router } from "express";
import { z } from "zod";
import { db } from "../core.js";
export const hours = z
  .array(
    z.strictObject({
      weekday: z.number().int().min(1).max(7),
      start: z.number().int().min(0),
      end: z.number().int().max(1440),
    }),
  )
  .max(100)
  .refine(
    (rows) =>
      rows.every(
        (r, i) =>
          r.start < r.end &&
          !rows
            .slice(0, i)
            .some(
              (p) =>
                p.weekday === r.weekday && p.start < r.end && r.start < p.end,
            ),
      ),
    "Each interval must end after it starts and cannot overlap another interval.",
  );
export const availability = Router();
availability.get("/", async (req, res) =>
  res.json(
    await db.availability.findMany({
      where: { hostId: req.user.id },
      select: { weekday: true, start: true, end: true },
      orderBy: [{ weekday: "asc" }, { start: "asc" }],
    }),
  ),
);
availability.put("/", async (req, res) => {
  const rows = hours.parse(req.body);
  await db.user.update({
    where: { id: req.user.id },
    data: { hours: { deleteMany: {}, create: rows } },
  });
  res.json(rows);
});
