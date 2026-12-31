import { Router } from "express";
import { z } from "zod";
import { email, slug, zone, db } from "../core.js";
import { register, login, protect } from "./service.js";
const credentials = z.strictObject({
  email,
  password: z
    .string()
    .min(8)
    .refine(
      (s) => Buffer.byteLength(s) <= 72,
      "Maximum password size is 72 bytes",
    ),
});
const signup = credentials.extend({ username: slug, timezone: zone });
export const auth = Router();
auth.post("/register", async (req, res) =>
  res.status(201).json(await register(signup.parse(req.body))),
);
auth.post("/login", async (req, res) =>
  res.json(await login(credentials.parse(req.body))),
);
auth.post("/logout", protect, async (req, res) => {
  await db.user.update({
    where: { id: req.user.id },
    data: { version: { increment: 1 } },
  });
  res.sendStatus(204);
});
