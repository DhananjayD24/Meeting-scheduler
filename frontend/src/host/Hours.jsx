import { Plus, X } from "lucide-react";
import { useState } from "react";
import toast from "react-hot-toast";
import { api, useSave, cache } from "../api";
import { Zone } from "../ui";
import { useAuth } from "../auth";
export function Settings() {
  const { user } = useAuth();
  const [zone, set] = useState(user.timezone);
  const save = useSave(
    () => api.put("/me", { timezone: zone }),
    (u) => {
      cache.setQueryData(["/me", undefined], u);
      toast.success("Time zone saved");
    },
  );
  return (
    <>
      <h1>Settings</h1>
      <div className="panel grid max-w-lg gap-5">
        <h2>{user.username}</h2>
        <p>{user.email}</p>
        <Zone value={zone} onChange={set} />
        <p>
          Weekly hours follow this time zone. Existing bookings keep their
          original instant.
        </p>
        <button
          className="primary"
          disabled={save.isPending}
          onClick={() => save.mutate()}
        >
          Save time zone
        </button>
      </div>
    </>
  );
}

const days = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
];
const interval = (weekday) => ({ weekday, start: 660, end: 1080 });
export const defaultHours = () => [1, 2, 3, 4, 5].map(interval);
const time = (n) =>
  Number.isFinite(n)
    ? [Math.floor(n / 60) % 24, n % 60]
        .map((x) => String(x).padStart(2, "0"))
        .join(":")
    : "";
function minutes(value, key) {
  if (!value) return null;
  const [h, m] = value.split(":").map(Number);
  return h * 60 + m || (key === "end" ? 1440 : 0);
}
export function Hours({ rows, set }) {
  const { user } = useAuth();
  return (
    <fieldset className="grid min-w-0 gap-3">
      <legend className="mb-1 font-semibold">Weekly availability</legend>
      <small>Only for this link · {user.timezone}</small>
      {days.map((day, i) => {
        const weekday = i + 1;
        const list = rows.filter((r) => r.weekday === weekday);
        const last = list.at(-1)?.end;
        return (
          <div
            key={day}
            className="grid gap-2 border-b border-gray-100 pb-3 sm:grid-cols-[130px_1fr]"
          >
            <label className="flex items-center gap-2 self-start py-2">
              <input
                type="checkbox"
                className="size-4 accent-teal-700"
                checked={!!list.length}
                onChange={(e) =>
                  set(
                    e.target.checked
                      ? [...rows, interval(weekday)]
                      : rows.filter((r) => r.weekday !== weekday),
                  )
                }
              />
              {day}
            </label>
            <div className="grid gap-2">
              {!list.length && <small className="self-center">Off</small>}
              {list.map((r, j) => (
                <div key={j} className="flex items-center gap-1">
                  {["start", "end"].map((k) => (
                    <input
                      key={k}
                      className="max-w-36 px-1"
                      aria-label={day + " " + k + " " + (j + 1)}
                      type="time"
                      required
                      value={time(r[k])}
                      onChange={(e) =>
                        set(
                          rows.map((v) =>
                            v === r
                              ? { ...v, [k]: minutes(e.target.value, k) }
                              : v,
                          ),
                        )
                      }
                    />
                  ))}
                  <button
                    type="button"
                    className="shrink-0 border-0 p-1"
                    aria-label={"Remove " + day + " " + (j + 1)}
                    onClick={() => set(rows.filter((v) => v !== r))}
                  >
                    <X />
                  </button>
                  {j === list.length - 1 && (
                    <button
                      type="button"
                      className="soft shrink-0 p-1"
                      aria-label={"Add " + day + " interval"}
                      disabled={!last || last >= 1440}
                      onClick={() =>
                        set([
                          ...rows,
                          {
                            weekday,
                            start: last,
                            end: Math.min(last + 60, 1440),
                          },
                        ])
                      }
                    >
                      <Plus />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        );
      })}
      <small>
        Use + to add another interval. An end time of 00:00 means midnight.
      </small>
      {!rows.length && (
        <p role="status">
          All days are off. This link will have no available times.
        </p>
      )}
    </fieldset>
  );
}
