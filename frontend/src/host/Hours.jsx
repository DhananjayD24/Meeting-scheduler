import { Plus, X } from "lucide-react";
import { useState } from "react";
import toast from "react-hot-toast";
import { api, useRead, useSave, cache } from "../api";
import { Zone, State } from "../ui";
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
export function Hours() {
  const query = useRead("/hours");
  const { user } = useAuth();
  return (
    <>
      <h1>Availability</h1>
      <p>Weekly hours in {user.timezone}. Change your time zone in Settings.</p>
      <State query={query}>{(initial) => <Editor initial={initial} />}</State>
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
const time = (n) =>
  [Math.floor(n / 60), n % 60].map((x) => String(x).padStart(2, "0")).join(":");
function Editor({ initial }) {
  const [rows, set] = useState(initial);
  const save = useSave(
    () => api.put("/hours", rows),
    (list) => {
      cache.setQueryData(["/hours", undefined], list);
      toast.success("Availability updated");
    },
  );
  return (
    <form
      className="panel"
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate();
      }}
    >
      {days.map((day, i) => {
        const list = rows.filter((r) => r.weekday === i + 1);
        const start = Math.min(list.at(-1)?.end ?? 540, 1380);
        return (
          <div
            key={day}
            className="grid gap-3 border-b border-gray-100 pb-4 sm:grid-cols-[150px_1fr]"
          >
            <div className="row justify-between">
              <strong>{day}</strong>
              <button
                type="button"
                aria-label={"Add " + day}
                onClick={() =>
                  set([
                    ...rows,
                    {
                      weekday: i + 1,
                      start,
                      end: Math.min(start + (list.length ? 60 : 480), 1440),
                    },
                  ])
                }
              >
                <Plus />
              </button>
            </div>
            <div className="grid gap-2">
              {!list.length && <p className="self-center">Unavailable</p>}
              {list.map((r, j) => (
                <div key={j} className="flex items-center gap-2">
                  {["start", "end"].map((k) => (
                    <input
                      key={k}
                      className="max-w-36 px-1"
                      aria-label={day + " " + k + " " + (j + 1)}
                      type="time"
                      required
                      value={time(r[k] % 1440)}
                      onChange={(e) => {
                        const [h, m] = e.target.value.split(":").map(Number);
                        set(
                          rows.map((v) =>
                            v === r
                              ? {
                                  ...v,
                                  [k]:
                                    e.target.value === ""
                                      ? NaN
                                      : h * 60 + m || (k === "end" ? 1440 : 0),
                                }
                              : v,
                          ),
                        );
                      }}
                    />
                  ))}
                  <button
                    type="button"
                    aria-label={"Remove " + day + " " + (j + 1)}
                    onClick={() => set(rows.filter((v) => v !== r))}
                  >
                    <X />
                  </button>
                </div>
              ))}
            </div>
          </div>
        );
      })}
      <small>End time 00:00 means midnight at the end of the day.</small>
      <button className="primary justify-self-start" disabled={save.isPending}>
        Save availability
      </button>
    </form>
  );
}
