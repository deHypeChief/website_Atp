/* eslint-disable react/prop-types */
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { getCoachFreeSessions, problem, updateCoachFreeSession } from "../../libs/api/coach.api";
import { Avatar, CoachHeader, Empty, Loading, Note, toLocalInput, waLink, when } from "./ui";

const LABEL = { requested: "Waiting for a time", scheduled: "Booked", done: "Done", cancelled: "Cancelled" };

function BookForm({ s, venues, onSave, onCancel, busy }) {
  const [f, setF] = useState({ scheduledAt: s.scheduledAt ? toLocalInput(s.scheduledAt) : "", venue: s.venue || venues[0] || "", reply: s.reply || "" });
  return (
    <form className="classForm" onSubmit={(e) => { e.preventDefault(); onSave({ status: "scheduled", scheduledAt: new Date(f.scheduledAt).toISOString(), venue: f.venue, reply: f.reply }); }}>
      <div className="classFormRow">
        <label>Date and time<input type="datetime-local" required value={f.scheduledAt} onChange={(e) => setF({ ...f, scheduledAt: e.target.value })} /></label>
        <label>Venue<input list="coach-venues" value={f.venue} onChange={(e) => setF({ ...f, venue: e.target.value })} /></label>
      </div>
      <datalist id="coach-venues">{venues.map((v) => <option key={v} value={v} />)}</datalist>
      <label>Message to the player (optional)<input value={f.reply} maxLength={500} onChange={(e) => setF({ ...f, reply: e.target.value })} placeholder="e.g. We'll focus on your second serve." /></label>
      <div className="coachFormActions"><button type="button" className="coachGhost" onClick={onCancel}>Back</button><button type="submit" disabled={busy}>Book and tell the player</button></div>
    </form>
  );
}

export default function CoachFreeSessions() {
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({ queryKey: ["coach", "free-sessions"], queryFn: getCoachFreeSessions });
  const [open, setOpen] = useState(null);
  const [msg, setMsg] = useState(null);
  const save = useMutation({
    mutationFn: ({ id, body }) => updateCoachFreeSession(id, body),
    onSuccess: (r) => { setMsg({ text: r.message }); setOpen(null); qc.invalidateQueries({ queryKey: ["coach"] }); },
    onError: (e) => setMsg({ error: true, text: problem(e) }),
  });
  if (isLoading || !data) return <main className="playerUtility"><Loading text="Loading requests…" /></main>;
  const order = { requested: 0, scheduled: 1, done: 2, cancelled: 3 };
  const sessions = data.sessions.slice().sort((a, b) => order[a.status] - order[b.status]);
  return (
    <main className="playerUtility coachPage">
      <CoachHeader eyebrow="PREMIUM PERK" title="Free sessions" text="Quarterly and yearly Premium members get one free coaching session each quarter. Book a time for each request; the player is told straight away." />
      <Note msg={msg} />
      {!sessions.length ? <Empty icon="solar:gift-linear" title="No requests." text="When one of your players claims their free session, it shows here." /> : (
        <div className="freeList">
          {sessions.map((s) => {
            const u = s.user || {}, wa = waLink(u.phoneNumber);
            return (
              <article key={s._id} className={`is-${s.status}`}>
                <header><Avatar name={u.fullName || u.username} picture={u.picture} /><div><strong>{u.fullName || u.username || "Player"}</strong><span>{s.quarter.replace("-", " ")} · asked {when(s.createdAt)}</span></div><em className={`coachTag ${s.status}`}>{LABEL[s.status]}</em></header>
                {s.note && <p className="freeNote">“{s.note}”</p>}
                {s.status === "scheduled" && <p className="freeWhen">{when(s.scheduledAt)}{s.venue ? ` · ${s.venue}` : ""}</p>}
                {open === s._id ? <BookForm s={s} venues={data.venues} busy={save.isPending} onSave={(body) => save.mutate({ id: s._id, body })} onCancel={() => setOpen(null)} /> : (
                  <div className="classActions">
                    {["requested", "scheduled"].includes(s.status) && <button type="button" onClick={() => { setMsg(null); setOpen(s._id); }}>{s.status === "requested" ? "Book a time" : "Change time"}</button>}
                    {s.status === "scheduled" && <button type="button" onClick={() => save.mutate({ id: s._id, body: { status: "done" } })}>Mark done</button>}
                    {wa && <a href={wa} target="_blank" rel="noopener noreferrer">WhatsApp</a>}
                    {["requested", "scheduled"].includes(s.status) && <button type="button" className="isDanger" onClick={() => { const reply = window.prompt("Cancel this request? Add a short reason for the player (optional):", ""); if (reply !== null) save.mutate({ id: s._id, body: { status: "cancelled", reply } }); }}>Cancel</button>}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </main>
  );
}
