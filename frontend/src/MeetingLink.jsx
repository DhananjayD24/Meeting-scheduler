import { useState } from "react";
import { Video, Copy, Link2 } from "lucide-react";
import toast from "react-hot-toast";
import { api, cache, useSave } from "./api";

export function MeetingField({ value, onChange, required = false }) {
  return (
    <label>
      Meeting link{!required && " (optional)"}
      <input
        type="url"
        placeholder="https://meet.google.com/abc-defg-hij"
        pattern="https://.+"
        title="Enter an HTTPS meeting URL"
        required={required}
        maxLength={2048}
        value={value ?? ""}
        onChange={(e) => onChange(e.target.value)}
      />
      <small>
        {required
          ? "Copy and send the link to this guest after saving. No email is sent."
          : "Paste a Google Meet, Zoom or Teams link. Everyone who books this meeting type will see the same link after confirmation. Leave blank to share a separate room later."}
      </small>
    </label>
  );
}
export function MeetingLink({ url }) {
  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      toast.success("Meeting link copied");
    } catch {
      prompt("Copy meeting link", url);
    }
  }
  if (!url) return null;
  return (
    <div className="min-w-0 space-y-3 rounded-xl bg-teal-50 p-4 text-left">
      <strong className="row text-sm text-teal-900">
        <Video />
        Meeting link
      </strong>
      <p className="break-all text-sm">{url}</p>
      <div className="row">
        <a
          className="btn primary"
          target="_blank"
          href={url}
          rel="noopener noreferrer"
        >
          Join meeting
        </a>
        <button type="button" onClick={copy}>
          <Copy />
          Copy meeting link
        </button>
      </div>
    </div>
  );
}
export function BookingLink({ booking }) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState("");
  const save = useSave(
    () =>
      api.patch("/bookings/" + booking.id + "/meeting-link", {
        meetingUrl: value,
      }),
    () => {
      cache.invalidateQueries({ queryKey: ["/bookings"] });
      toast.success("Link saved. Copy and send it to the guest.");
    },
  );
  if (booking.meetingUrl) return <MeetingLink url={booking.meetingUrl} />;
  if (!editing)
    return (
      <div>
        <button type="button" className="soft" onClick={() => setEditing(true)}>
          <Link2 />
          Add meeting link
        </button>
      </div>
    );
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate();
      }}
    >
      <MeetingField value={value} onChange={setValue} required />
      <div className="row">
        <button disabled={save.isPending} className="primary">
          Save link
        </button>
        <button type="button" onClick={() => setEditing(false)}>
          Cancel
        </button>
      </div>
    </form>
  );
}
