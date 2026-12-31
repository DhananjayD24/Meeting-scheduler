import { DateTime } from "luxon";
const minute = 60000;
// Some zones turn the clock back to midnight. Always include the first fold.
function midnight(local) {
  return DateTime.min(...local.startOf("day").getPossibleOffsets());
}
export function dayRange(date, zone) {
  const start = midnight(DateTime.fromISO(date, { zone }));
  if (!start.isValid || start.toISODate() !== date) return null;
  return [start.toMillis(), midnight(start.plus({ days: 1 })).toMillis()];
}
export function slots(
  { host, hours, duration, fromDate, toDate },
  [from, to],
  busy = [],
  now = Date.now(),
) {
  const result = [];
  let day = midnight(DateTime.fromMillis(from, { zone: host.timezone }));
  while (+day < to) {
    const next = midnight(day.plus({ days: 1 }));
    // PostgreSQL DATE values arrive from Prisma as midnight UTC.
    // Compare calendar labels, never the host's UTC offset.
    const label = day.toISODate();
    if (
      fromDate &&
      (label < fromDate.toISOString().slice(0, 10) ||
        label > toDate.toISOString().slice(0, 10))
    ) {
      day = next;
      continue;
    }
    const rules = hours.filter((r) => r.weekday === day.weekday);
    // Group consecutive real minutes by wall-clock rule. A repeated hour can
    // produce two distinct starts and a skipped hour contributes no minutes.
    if (rules.length) {
      let previous,
        count = 0;
      for (let t = +day; t < +next; t += minute) {
        const local = DateTime.fromMillis(t, { zone: host.timezone });
        const clock = local.hour * 60 + local.minute;
        const rule = rules.find((r) => r.start <= clock && clock < r.end);
        if (rule !== previous) count = 0;
        previous = rule;
        if (!rule || ++count < duration) continue;
        count = 0;
        const end = t + minute,
          start = end - duration * minute;
        if (
          start < from ||
          start >= to ||
          start <= now ||
          busy.some((b) => +b.start < end && start < +b.end)
        )
          continue;
        result.push({ start: new Date(start), end: new Date(end) });
      }
    }
    day = next;
  }
  return result;
}
