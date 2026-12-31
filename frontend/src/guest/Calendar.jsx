import { ChevronLeft, ChevronRight } from "lucide-react";
import { DateTime } from "luxon";
import { State } from "../ui";
import { useRead } from "../api";
export default function Calendar({ date, setDate, timezone, url, choose }) {
  const selected = DateTime.fromISO(date, { zone: timezone });
  const today = DateTime.now().setZone(timezone).startOf("day");
  const first = selected.startOf("month");
  const query = useRead(
    url + "/slots",
    { date, timezone },
    { refetchInterval: 30000 },
  );
  const clock = (t) => DateTime.fromISO(t, { zone: timezone });
  return (
    <>
      <section className="min-w-0 space-y-5">
        <h2>Select a date</h2>
        <div className="row justify-between">
          <button
            aria-label="Previous month"
            disabled={first <= today}
            onClick={() =>
              setDate(
                DateTime.max(today, first.minus({ months: 1 })).toISODate(),
              )
            }
          >
            <ChevronLeft />
          </button>
          <strong aria-live="polite">{first.toFormat("LLLL yyyy")}</strong>
          <button
            aria-label="Next month"
            onClick={() => setDate(first.plus({ months: 1 }).toISODate())}
          >
            <ChevronRight />
          </button>
        </div>
        <div className="grid grid-cols-7 gap-1 text-center">
          {["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"].map((d) => (
            <small key={d} className="py-2 font-semibold">
              {d}
            </small>
          ))}
          {Array.from({ length: first.daysInMonth }, (_, i) => {
            const d = first.plus({ days: i }),
              key = d.toISODate();
            return (
              <button
                key={key}
                style={i ? {} : { gridColumnStart: first.weekday }}
                className={
                  "aspect-square rounded-full border-0 p-0 " +
                  (date === key ? "primary" : d < today ? "" : "soft") +
                  (+d === +today ? " underline underline-offset-4" : "")
                }
                aria-label={key}
                aria-pressed={date === key}
                disabled={d < today}
                onClick={() => setDate(key)}
              >
                {i + 1}
              </button>
            );
          })}
        </div>
      </section>
      <section className="min-w-0 space-y-4" aria-live="polite">
        <h2>{selected.toFormat("ccc, LLL d")}</h2>
        <State query={query}>
          {(rows) =>
            rows.length ? (
              <div className="grid max-h-96 grid-cols-2 gap-2 overflow-auto p-1 lg:grid-cols-1">
                {rows.map((r) => {
                  const start = clock(r.start),
                    end = clock(r.end);
                  return (
                    <button
                      className="flex-col gap-0 border-teal-600 text-teal-800"
                      key={r.start}
                      onClick={() => choose(r)}
                    >
                      {start.toFormat("h:mm a")}
                      <small>
                        UTC{start.toFormat("ZZ")}
                        {end.toISODate() !== date ? " · +1 day" : ""}
                      </small>
                    </button>
                  );
                })}
              </div>
            ) : (
              <p>No times left on this date. Try another day.</p>
            )
          }
        </State>
      </section>
    </>
  );
}
