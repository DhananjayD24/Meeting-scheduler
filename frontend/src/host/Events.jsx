import { useState } from "react";
import { Copy, Clock, Plus, Pencil, ArrowUpRight } from "lucide-react";
import toast from "react-hot-toast";
import { api, useRead, useSave } from "../api";
import { useAuth } from "../auth";
import { State } from "../ui";
import { Hours, defaultHours } from "./Hours";
import { MeetingField } from "../MeetingLink";
const blank = {
  meetingUrl: "",
  fromDate: "",
  toDate: "",
  title: "",
  slug: "",
  duration: 30,
  description: "",
  active: true,
};
export default function Events() {
  const { user } = useAuth();
  const events = useRead("/events");
  const [edit, set] = useState(null);
  const save = useSave(
    ({
      meetingUrl,
      title,
      slug,
      duration,
      description,
      active,
      id,
      fromDate,
      toDate,
      hours,
    }) =>
      api.request({
        url: id ? "/events/" + id : "/events",
        method: id ? "put" : "post",
        data: {
          meetingUrl: meetingUrl?.trim() || null,
          title,
          slug,
          duration,
          description,
          active,
          fromDate,
          toDate,
          hours,
        },
      }),
    () => {
      set(null);
      events.refetch();
      toast.success("Meeting type saved");
    },
  );
  const url = (slug) => location.origin + "/book/" + user.username + "/" + slug;
  async function copy(slug) {
    try {
      await navigator.clipboard.writeText(url(slug));
      toast.success("Link copied");
    } catch {
      prompt("Copy your link", url(slug));
    }
  }
  return (
    <>
      <div className="row justify-between">
        <h1>Meeting types</h1>
        <button
          className="primary"
          onClick={() => set({ ...blank, hours: defaultHours() })}
        >
          <Plus />
          New meeting type
        </button>
      </div>
      {edit && (
        <form
          className="panel max-w-2xl"
          onSubmit={(e) => {
            e.preventDefault();
            save.mutate(edit);
          }}
        >
          <h2>{edit.id ? "Edit meeting type" : "New meeting type"}</h2>
          <label>
            Title
            <input
              required
              maxLength={100}
              value={edit.title}
              onChange={(e) => set({ ...edit, title: e.target.value })}
            />
          </label>
          <label>
            Link slug
            <input
              required
              maxLength={60}
              pattern="[a-z0-9]+(-[a-z0-9]+)*"
              value={edit.slug}
              onChange={(e) => set({ ...edit, slug: e.target.value })}
            />
            <small className="break-all">{url(edit.slug)}</small>
          </label>
          <MeetingField
            value={edit.meetingUrl}
            onChange={(meetingUrl) => set({ ...edit, meetingUrl })}
          />
          <label>
            Description
            <textarea
              maxLength={1000}
              value={edit.description}
              onChange={(e) => set({ ...edit, description: e.target.value })}
            />
          </label>
          <label>
            Duration
            <select
              value={edit.duration}
              onChange={(e) => set({ ...edit, duration: +e.target.value })}
            >
              {[15, 30, 45, 60].map((n) => (
                <option key={n} value={n}>
                  {n} minutes
                </option>
              ))}
            </select>
          </label>
          <fieldset className="grid gap-2">
            <legend className="mb-2 font-semibold">Booking dates</legend>
            <small>
              Dates and weekly hours use {user.timezone}. Both dates are
              included.
            </small>
            <div className="grid gap-3 sm:grid-cols-2">
              <label>
                From date
                <input
                  required
                  type="date"
                  max="9998-12-31"
                  value={edit.fromDate}
                  onChange={(e) => set({ ...edit, fromDate: e.target.value })}
                />
              </label>
              <label>
                To date
                <input
                  required
                  type="date"
                  min={edit.fromDate}
                  max="9998-12-31"
                  value={edit.toDate}
                  onChange={(e) => set({ ...edit, toDate: e.target.value })}
                />
              </label>
            </div>
          </fieldset>
          <Hours rows={edit.hours} set={(hours) => set({ ...edit, hours })} />
          <label className="row">
            <input
              className="w-auto"
              type="checkbox"
              checked={edit.active}
              onChange={(e) => set({ ...edit, active: e.target.checked })}
            />
            Accept bookings
          </label>
          <div className="row">
            <button className="primary" disabled={save.isPending}>
              Save meeting type
            </button>
            <button type="button" onClick={() => set(null)}>
              Cancel
            </button>
          </div>
        </form>
      )}
      <State query={events}>
        {(rows) =>
          !rows.length ? (
            <p>
              Create a meeting type and choose its dates and weekly hours before
              sharing the link.
            </p>
          ) : (
            <div className="grid gap-5 lg:grid-cols-2">
              {rows.map((r) => (
                <article className="panel grid gap-4" key={r.id}>
                  <div className="row justify-between">
                    <span className="row text-sm">
                      <Clock />
                      {r.duration} min
                    </span>
                    <span className={r.active ? "tag" : "text-gray-500"}>
                      {r.active ? "Active" : "Paused"}
                    </span>
                  </div>
                  <h2>{r.title}</h2>
                  <p>{r.description}</p>
                  <small className="break-all">
                    {r.meetingUrl
                      ? "Meeting link: " + r.meetingUrl
                      : "No meeting link set"}
                  </small>
                  <small>
                    {r.fromDate
                      ? r.fromDate.slice(0, 10) +
                        " – " +
                        r.toDate.slice(0, 10) +
                        " · " +
                        user.timezone
                      : "No date limit"}
                  </small>
                  <div className="row border-t border-gray-100 pt-4">
                    {r.active && (
                      <>
                        <button className="soft" onClick={() => copy(r.slug)}>
                          <Copy />
                          Copy booking link
                        </button>
                        <a
                          className="btn"
                          href={url(r.slug)}
                          target="_blank"
                          rel="noreferrer"
                        >
                          Preview
                          <ArrowUpRight />
                        </a>
                      </>
                    )}
                    <button
                      onClick={() => {
                        set({
                          ...r,
                          fromDate: r.fromDate?.slice(0, 10) ?? "",
                          toDate: r.toDate?.slice(0, 10) ?? "",
                        });
                        window.scrollTo(0, 0);
                      }}
                    >
                      <Pencil />
                      Edit
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )
        }
      </State>
    </>
  );
}
