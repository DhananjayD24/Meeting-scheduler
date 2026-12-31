import { it, expect } from "vitest";
import { slots, dayRange } from "../src/availability/slots.js";
function generate(hours, opts = {}) {
  const {
    zone = "UTC",
    guest = "UTC",
    date = "2030-01-07",
    duration = 30,
    busy = [],
    now = 0,
  } = opts;
  return slots(
    {
      host: {
        timezone: zone,
        hours: hours.map(([start, end, weekday = 1]) => ({
          start,
          end,
          weekday,
        })),
      },
      duration,
    },
    dayRange(date, guest),
    busy,
    now,
  ).map((s) => s.start.toISOString().slice(11, 16));
}
it("uses separate grids and drops short tails", () =>
  expect(
    generate([
      [60, 122],
      [180, 210],
      [240, 269],
    ]),
  ).toEqual(["01:00", "01:30", "03:00"]));
it("respects closed days", () => expect(generate([[60, 120, 2]])).toEqual([]));
it("drops past starts", () =>
  expect(
    generate([[60, 120]], { now: Date.parse("2030-01-07T01:01Z") }),
  ).toEqual(["01:30"]));
it("allows adjacency but excludes partial overlap", () =>
  expect(
    generate([[60, 180]], {
      busy: [
        {
          start: Date.parse("2030-01-07T01:30Z"),
          end: Date.parse("2030-01-07T02:01Z"),
        },
      ],
    }),
  ).toEqual(["01:00", "02:30"]));
it("inspects Tuesday in Tokyo for Monday in LA", () =>
  expect(
    generate([[0, 60, 2]], {
      zone: "Asia/Tokyo",
      guest: "America/Los_Angeles",
    }),
  ).toEqual(["15:00", "15:30"]));
it("skips missing hour", () =>
  expect(
    generate([[60, 240, 7]], { zone: "America/New_York", date: "2025-03-09" }),
  ).toEqual(["06:00", "06:30", "07:00", "07:30"]));
it("offers both folds", () =>
  expect(
    generate([[60, 120, 7]], { zone: "America/New_York", date: "2025-11-02" }),
  ).toEqual(["05:00", "05:30", "06:00", "06:30"]));
