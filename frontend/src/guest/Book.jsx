import { useParams } from "react-router-dom";
import { DateTime } from "luxon";
import { useState } from "react";
import { Clock, CheckCircle2 } from "lucide-react";
import { api, useRead, useSave, cache } from "../api";
import { Brand, State, Zone, local, stamp } from "../ui";
import { MeetingLink } from "../MeetingLink";
import Calendar from "./Calendar";
export default function Book() {
  const { username, slug } = useParams();
  const url =
    "/book/" + encodeURIComponent(username) + "/" + encodeURIComponent(slug);
  const query = useRead(url);
  const [timezone, setZone] = useState(local);
  const [date, setDate] = useState(DateTime.now().toISODate());
  const [choice, choose] = useState(null);
  const save = useSave(
    (data) => api.post(url + "/bookings", data),
    () => cache.removeQueries({ queryKey: [url + "/slots"] }),
    (e) => {
      if (e.response?.status === 409) {
        cache.removeQueries({ queryKey: [url + "/slots"] });
        choose(null);
      }
    },
  );
  return (
    <main className="mx-auto max-w-6xl px-3 py-6 md:py-[8vh]">
      <Brand />
      <div className="mt-7">
        <State query={query}>
          {(event) =>
            save.isSuccess ? (
              <section
                className="panel mx-auto max-w-lg space-y-5 text-center"
                role="status"
              >
                <CheckCircle2 className="mx-auto size-12 text-teal-700" />
                <h1>Meeting confirmed</h1>
                <h2>
                  {save.data.title} with {event.username}
                </h2>
                <p>{stamp(save.data, timezone)}</p>
                <p>{timezone}</p>
                {save.data.meetingUrl ? (
                  <MeetingLink url={save.data.meetingUrl} />
                ) : (
                  <p>
                    No online meeting link was provided. Contact the host for
                    joining details.
                  </p>
                )}
                <small>
                  Save these details before leaving. No email will be sent.
                </small>
              </section>
            ) : (
              <div className="panel grid gap-8 lg:grid-cols-[1fr_1.3fr_.7fr]">
                <section className="min-w-0 space-y-5 lg:border-r lg:border-gray-200 lg:pr-6">
                  <div className="row">
                    <span className="grid size-10 place-items-center rounded-full bg-teal-100 font-bold uppercase text-teal-900">
                      {username[0]}
                    </span>
                    <p>{event.username}</p>
                  </div>
                  <h1>{event.title}</h1>
                  <span className="tag inline-flex items-center gap-2">
                    <Clock />
                    {event.duration} minutes
                  </span>
                  <p className="whitespace-pre-wrap">{event.description}</p>
                  {event.fromDate && (
                    <p className="text-sm">
                      Booking dates in {event.hostZone}
                      <br />
                      {event.fromDate} – {event.toDate}
                    </p>
                  )}
                  {!choice && (
                    <Zone
                      value={timezone}
                      onChange={(z) => {
                        setZone(z);
                        setDate(
                          (d) =>
                            [
                              d,
                              DateTime.now().setZone(z).toISODate(),
                            ].sort()[1],
                        );
                      }}
                    />
                  )}
                </section>
                {choice ? (
                  <form
                    className="lg:col-span-2"
                    onSubmit={(e) => {
                      e.preventDefault();
                      save.mutate({
                        ...Object.fromEntries(new FormData(e.currentTarget)),
                        start: choice.start,
                        timezone,
                      });
                    }}
                  >
                    <h2>Your details</h2>
                    <p>
                      {stamp(choice, timezone)} · {timezone}
                    </p>
                    <label>
                      Name
                      <input
                        name="name"
                        autoComplete="name"
                        required
                        maxLength={100}
                      />
                    </label>
                    <label>
                      Email
                      <input
                        type="email"
                        name="email"
                        required
                        autoComplete="email"
                      />
                    </label>
                    <div className="row">
                      <button disabled={save.isPending} className="primary">
                        Confirm booking
                      </button>
                      <button
                        disabled={save.isPending}
                        type="button"
                        onClick={() => choose(null)}
                      >
                        Change time
                      </button>
                    </div>
                  </form>
                ) : (
                  <Calendar
                    event={event}
                    {...{ date, setDate, timezone, url, choose }}
                  />
                )}
              </div>
            )
          }
        </State>
      </div>
    </main>
  );
}
