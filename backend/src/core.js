import { PrismaClient } from "@prisma/client";
import { z } from "zod";
import { IANAZone } from "luxon";
export const env = z
  .object({
    DATABASE_URL: z
      .string()
      .url()
      .regex(/^postgres(ql)?:/),
    JWT_SECRET: z.string().min(32),
    PORT: z.coerce.number().int().positive().default(4000),
  })
  .parse(process.env);
export const db = new PrismaClient();
export const zone = z
  .string()
  .max(80)
  .refine((v) => IANAZone.isValidZone(v), "Choose a valid IANA timezone");
export const meetingUrl = z
  .string()
  .trim()
  .max(2048)
  .refine((value) => {
    try {
      const url = new URL(value);
      return (
        /^https:\/\//i.test(value) &&
        url.protocol === "https:" &&
        !url.username &&
        !url.password
      );
    } catch {
      return false;
    }
  }, "Enter a valid HTTPS meeting link without embedded credentials.");
export const email = z.string().trim().toLowerCase().email().max(254);
export const slug = z
  .string()
  .max(60)
  .regex(
    /^[a-z0-9]+(-[a-z0-9]+)*$/,
    "Use lowercase letters, numbers and single hyphens",
  );
export const id = z.coerce.number().int().positive().max(2147483647);
export function fail(status, message) {
  throw Object.assign(new Error(message), { httpStatus: status });
}
export function errors(err, req, res, next) {
  if (res.headersSent) return next(err);
  if (err instanceof z.ZodError)
    return res.status(400).json({ error: err.issues[0].message });
  if (err.code === "P2002")
    return res
      .status(409)
      .json({ error: "That username, email or link is already in use." });
  if (err.code === "P2025")
    return res.status(404).json({ error: "Record not found" });
  if (err.httpStatus)
    return res.status(err.httpStatus).json({ error: err.message });
  if (err.status >= 400 && err.status < 500)
    return res.status(err.status).json({ error: "Invalid request" });
  console.error(err.name, err.code);
  res.status(500).json({ error: "Something went wrong. Please try again." });
}
