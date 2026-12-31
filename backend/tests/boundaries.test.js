import { it, expect } from "vitest";
import { slots, dayRange } from "../src/availability/slots.js";
it("applies inclusive dates in Tokyo even on the previous guest day", () => {
  const event = {
    duration: 30,
    host: {
      timezone: "Asia/Tokyo",
    },
    hours: [{ weekday: 2, start: 0, end: 60 }],
    fromDate: new Date("2030-01-08"),
    toDate: new Date("2030-01-08"),
  };
  expect(
    slots(event, dayRange("2030-01-07", "America/Los_Angeles"), [], 0),
  ).toHaveLength(2);
});
it("includes both local midnights in Havana", () => {
  const [from, to] = dayRange("2025-11-02", "America/Havana");
  expect(new Date(from).toISOString()).toBe("2025-11-02T04:00:00.000Z");
  expect(to - from).toBe(25 * 3600000);
});
it("assigns a crossing meeting only to the guest start day", () => {
  const event = {
    duration: 60,
    host: { timezone: "UTC" },
    hours: [{ weekday: 1, start: 1080, end: 1140 }],
  };
  const day = (date) => slots(event, dayRange(date, "Asia/Kolkata"), [], 0);
  expect(day("2030-01-07")).toEqual([
    {
      start: new Date("2030-01-07T18:00Z"),
      end: new Date("2030-01-07T19:00Z"),
    },
  ]);
  expect(day("2030-01-08")).toHaveLength(0);
});
it("rejects a skipped civil date", () =>
  expect(dayRange("2011-12-30", "Pacific/Apia")).toBeNull());
