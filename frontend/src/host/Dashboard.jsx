import { NavLink, Routes, Route, Navigate } from "react-router-dom";
import { CalendarDays, Layers, Settings2, LogOut } from "lucide-react";
import { useState } from "react";
import toast from "react-hot-toast";
import { useAuth } from "../auth";
import { State, Brand, stamp } from "../ui";
import { api, useSave, useRead, cache } from "../api";
import { Settings } from "./Hours";
import { BookingLink } from "../MeetingLink";
import Events from "./Events";
const pages = [
  ["events", "Meeting types", Layers, Events],

  ["bookings", "Bookings", CalendarDays, Bookings],
  ["settings", "Settings", Settings2, Settings],
];
export default function Dashboard() {
  const { user, logout } = useAuth();
  return (
    <div className="min-h-screen md:grid md:grid-cols-[268px_1fr]">
      <aside className="flex flex-col gap-6 border-r border-gray-200 bg-white p-5">
        <div className="row justify-between">
          <Brand />
          <button onClick={logout} aria-label="Sign out">
            <LogOut />
          </button>
        </div>
        <nav className="grid grid-cols-2 gap-1 md:grid-cols-1">
          {pages.map(([path, label, Icon]) => (
            <NavLink
              key={path}
              to={"/" + path}
              className={({ isActive }) =>
                "flex items-center gap-2 rounded-lg p-3 text-sm font-semibold " +
                (isActive ? "soft" : "hover:bg-gray-50")
              }
            >
              <Icon />
              {label}
            </NavLink>
          ))}
        </nav>
        <p className="mt-auto hidden break-all md:block">@{user.username}</p>
      </aside>
      <main className="mx-auto w-full min-w-0 max-w-5xl space-y-6 px-4 py-8 md:p-12">
        <Routes>
          {pages.map(([path, , , Page]) => (
            <Route key={path} path={path} element={<Page />} />
          ))}
          <Route path="*" element={<Navigate to="/events" replace />} />
        </Routes>
      </main>
    </div>
  );
}
function Bookings() {
  const { user } = useAuth();
  const [period, set] = useState("upcoming");
  const [page, go] = useState(1);
  const query = useRead(
    "/bookings",
    { period, page },
    { refetchInterval: 30000 },
  );
  const cancel = useSave(
    (id) => api.patch("/bookings/" + id + "/cancel"),
    () => {
      cache.invalidateQueries({ queryKey: ["/bookings"] });
      toast.success("Meeting cancelled");
    },
  );
  return (
    <>
      <h1>Bookings</h1>
      <div className="row">
        {["upcoming", "past", "cancelled"].map((k) => (
          <button
            key={k}
            className={"capitalize " + (period === k ? "primary" : "")}
            onClick={() => {
              set(k);
              go(1);
            }}
          >
            {k}
          </button>
        ))}
      </div>
      <p>Shown in {user.timezone}</p>
      <State query={query}>
        {(rows) => (
          <>
            {!rows.length && <p>No {period} meetings on this page.</p>}
            {rows.map((r) => (
              <article key={r.id} className="panel space-y-2">
                <h2>{r.title}</h2>
                <p>{stamp(r, user.timezone)}</p>
                <p>
                  {r.name} · {r.email}
                </p>
                {period === "upcoming" && <BookingLink booking={r} />}
                {period === "upcoming" && (
                  <button
                    disabled={cancel.isPending}
                    onClick={() =>
                      confirm("Cancel this meeting and reopen the slot?") &&
                      cancel.mutate(r.id)
                    }
                  >
                    Cancel meeting
                  </button>
                )}
              </article>
            ))}
            <div className="row">
              <button disabled={page === 1} onClick={() => go(page - 1)}>
                Previous
              </button>
              {page}
              <button disabled={rows.length < 10} onClick={() => go(page + 1)}>
                Next
              </button>
            </div>
          </>
        )}
      </State>
    </>
  );
}
