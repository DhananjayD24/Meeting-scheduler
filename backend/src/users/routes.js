import { Router } from "express";
import { db, zone } from "../core.js";
import { profile } from "../auth/service.js";
export const users = Router();
users.get("/", (req, res) => res.json(profile(req.user)));
users.put("/", async (req, res) =>
  res.json(
    profile(
      await db.user.update({
        where: { id: req.user.id },
        data: { timezone: zone.parse(req.body?.timezone) },
      }),
    ),
  ),
);
