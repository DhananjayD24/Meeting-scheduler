import { CalendarDays, Globe2 } from "lucide-react";
import { DateTime } from "luxon";
export const local = Intl.DateTimeFormat().resolvedOptions().timeZone;
const zones = [
  ...new Set([
    "UTC",
    local,
    "Asia/Kolkata",
    ...Intl.supportedValuesOf("timeZone"),
  ]),
].sort();
export function Zone({ value, onChange }) {
  return (
    <label>
      <span className="flex items-center gap-2">
        <Globe2 />
        Time zone
      </span>
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        {!zones.includes(value) && <option>{value}</option>}
        {zones.map((z) => (
          <option key={z}>{z}</option>
        ))}
      </select>
    </label>
  );
}
export function Brand() {
  return (
    <div className="brand">
      <CalendarDays />
      Meet Scheduler
    </div>
  );
}
export function State({ query, children }) {
  if (query.isPending) return <p role="status">Loading…</p>;
  if (query.isError)
    return (
      <div role="alert">
        {query.error.message}{" "}
        <button onClick={() => query.refetch()}>Retry</button>
      </div>
    );
  return children(query.data);
}
export function stamp({ start, end }, zone) {
  const show = (t) =>
    DateTime.fromISO(t, { zone }).toFormat("ccc, dd LLL yyyy · h:mm a ZZ");
  return show(start) + " – " + show(end);
}
