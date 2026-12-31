import { db, fail } from "../core.js";
import { resolveEvent } from "../events/routes.js";
import { dayRange, slots } from "../availability/slots.js";
import { DateTime } from "luxon";
export async function available(client, event, date, timezone) {
  const range = dayRange(date, timezone);
  if (!range) fail(400, "Invalid local date");
  const busy = await client.booking.findMany({
    where: {
      hostId: event.hostId,
      status: "CONFIRMED",
      end: { gt: new Date(range[0]) },
      start: { lt: new Date(range[1] + 3600000) },
    },
    select: { start: true, end: true },
  });
  return slots(event, range, busy);
}
export async function book(params, { start, timezone, name, email }) {
  const instant = DateTime.fromISO(start, { zone: timezone });
  return db
    .$transaction(async (tx) => {
      const first = await resolveEvent(tx, params);
      await tx.$queryRaw`SELECT id FROM "User" WHERE id=${first.hostId} FOR UPDATE`;
      await tx.$queryRaw`SELECT id FROM "EventType" WHERE id=${first.id} FOR SHARE`;
      const event = await resolveEvent(tx, params);
      const choices = await available(tx, event, instant.toISODate(), timezone);
      const choice = choices.find((s) => +s.start === +instant);
      if (!choice || event.id !== first.id)
        fail(409, "That time is no longer available. Choose another slot.");
      return tx.booking.create({
        data: {
          ...choice,
          timezone,
          name,
          email,
          hostId: event.hostId,
          eventId: event.id,
          title: event.title,
          meetingUrl: event.meetingUrl,
        },
        select: {
          meetingUrl: true,
          title: true,
          start: true,
          end: true,
          timezone: true,
        },
      });
    })
    .catch((e) => {
      if (e.code === "P2034" || e.message.includes("host_no_overlap"))
        fail(409, "That time was just booked. Choose another slot.");
      throw e;
    });
}
