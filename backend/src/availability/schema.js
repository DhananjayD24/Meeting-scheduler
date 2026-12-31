import { z } from "zod";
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

export const defaultHours = () =>
  [1, 2, 3, 4, 5].map((weekday) => ({ weekday, start: 660, end: 1080 }));
