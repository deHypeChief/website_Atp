/* eslint-disable react/prop-types */
import { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Icon } from "@iconify/react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { addClass, editClass, getCoachClasses, getCoachPlayers, problem, takeRegister } from "../../libs/api/coach.api";
import { Avatar, CoachHeader, Empty, Loading, Note, day, time, toLocalInput } from "./ui";

const DURATIONS = [30, 45, 60, 90, 120, 150, 180];

function nextHour() { const d = new Date(Date.now() + 864e5); d.setMinutes(0, 0, 0); d.setHours(16); return d; }

/** Add or change a class. Players default to everyone currently training with the coach. */
function ClassForm({ start, venues, players, onSave, onCancel, busy }) {
  const editing = Boolean(start?._id);
  const [f, setF] = useState(() => ({
    title: start?.title || "", startsAt: toLocalInput(start?.startsAt || nextHour()), minutes: start?.minutes || 60,
    venue: start?.venue ?? (venues[0] || ""), notes: start?.notes || "",
    who: editing ? "pick" : "all", picked: (start?.players || []).map((p) => p._id || p), repeatWeeks: 1, scope: "one",
    custom: Boolean(start?.venue && !venues.includes(start.venue)) || (!start && !venues.length),
  }));
  const current = players.filter((p) => p.training.active);
  const submit = (e) => {
    e.preventDefault();
    const body = { title: f.title, startsAt: new Date(f.startsAt).toISOString(), minutes: Number(f.minutes), venue: f.venue, notes: f.notes, players: f.who === "all" ? "all" : f.picked };
    if (!editing) body.repeatWeeks = Number(f.repeatWeeks);
    else if (start.series) body.scope = f.scope;
    onSave(body);
  };
  return (
    <form className="classForm" onSubmit={submit}>
      <label>Class name<input required maxLength={80} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="e.g. Saturday juniors" /></label>
      <div className="classFormRow">
        <label>Date and start time<input type="datetime-local" required value={f.startsAt} onChange={(e) => setF({ ...f, startsAt: e.target.value })} /></label>
        <label>Length<select value={f.minutes} onChange={(e) => setF({ ...f, minutes: e.target.value })}>{DURATIONS.map((m) => <option key={m} value={m}>{m < 60 ? `${m} min` : `${m / 60} hr${m > 60 ? "s" : ""}`.replace(".5 hrs", "½ hrs")}</option>)}</select></label>
      </div>
      <label>Venue
        <select value={f.custom ? "__other" : f.venue} onChange={(e) => setF({ ...f, custom: e.target.value === "__other", venue: e.target.value === "__other" ? "" : e.target.value })}>
          {venues.map((v) => <option key={v} value={v}>{v}</option>)}
          <option value="__other">{venues.length ? "Another venue…" : "Type the venue…"}</option>
        </select>
      </label>
      {f.custom && <label>Venue name<input required value={f.venue} onChange={(e) => setF({ ...f, venue: e.target.value })} placeholder="Where is it?" /></label>}
      <fieldset className="classWho"><legend>Players</legend>
        <label className="coachRadio"><input type="radio" checked={f.who === "all"} onChange={() => setF({ ...f, who: "all" })} />All my current players ({current.length})</label>
        <label className="coachRadio"><input type="radio" checked={f.who === "pick"} onChange={() => setF({ ...f, who: "pick" })} />Choose players</label>
        {f.who === "pick" && (
          <div className="classPick">
            {players.map((p) => {
              const on = f.picked.includes(p._id);
              return <label key={p._id} className={on ? "on" : ""}><input type="checkbox" checked={on} onChange={() => setF({ ...f, picked: on ? f.picked.filter((x) => x !== p._id) : [...f.picked, p._id] })} /><Avatar name={p.fullName} picture={p.picture} size="sm" />{p.fullName}{!p.training.active && <small>(past)</small>}</label>;
            })}
          </div>
        )}
      </fieldset>
      {!editing && <label>Repeat<select value={f.repeatWeeks} onChange={(e) => setF({ ...f, repeatWeeks: e.target.value })}><option value={1}>Just this once</option>{[2, 3, 4, 6, 8, 10, 12].map((n) => <option key={n} value={n}>Every week for {n} weeks</option>)}</select></label>}
      {editing && start.series && <label>Change<select value={f.scope} onChange={(e) => setF({ ...f, scope: e.target.value })}><option value="one">Only this class</option><option value="series">This and the later weeks</option></select></label>}
      <label>Notes for players<textarea rows={2} maxLength={1000} value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} placeholder="e.g. Bring two rackets and water" /></label>
      <p className="coachMuted">Your players are told in the app straight away, and again the day before.</p>
      <div className="coachFormActions"><button type="button" className="coachGhost" onClick={onCancel}>Cancel</button><button type="submit" disabled={busy || (f.who === "pick" && !f.picked.length)}>{busy ? "Saving…" : editing ? "Save changes" : "Add class"}</button></div>
    </form>
  );
}

function Register({ cls, onSave, busy, onCancel }) {
  const [came, setCame] = useState(() => (cls.status === "done" ? cls.attended.map(String) : cls.players.map((p) => p._id)));
  return (
    <div className="classRegister">
      <p className="coachMuted">Tick who came.</p>
      {cls.players.map((p) => { const on = came.includes(p._id); return <label key={p._id} className={on ? "on" : ""}><input type="checkbox" checked={on} onChange={() => setCame(on ? came.filter((x) => x !== p._id) : [...came, p._id])} /><Avatar name={p.fullName} picture={p.picture} size="sm" />{p.fullName || p.username}</label>; })}
      <div className="coachFormActions"><button type="button" className="coachGhost" onClick={onCancel}>Cancel</button><button type="button" disabled={busy} onClick={() => onSave(came)}>Save register</button></div>
    </div>
  );
}

export default function CoachSchedule() {
  const [params, setParams] = useSearchParams();
  const qc = useQueryClient();
  const [view, setView] = useState("upcoming");
  const [open, setOpen] = useState(null);          // { mode: "edit" | "register" | "cancel", id }
  const [reason, setReason] = useState("");
  const [msg, setMsg] = useState(null);
  // Upcoming also keeps the last few days' classes that still need a register.
  const range = view === "upcoming" ? [new Date(Date.now() - 4 * 864e5), new Date(Date.now() + 120 * 864e5)] : [new Date(Date.now() - 120 * 864e5), new Date()];
  const { data, isLoading } = useQuery({ queryKey: ["coach", "classes", view], queryFn: () => getCoachClasses(range[0].toISOString(), range[1].toISOString()) });
  const { data: roster } = useQuery({ queryKey: ["coach", "players"], queryFn: getCoachPlayers });
  const done = (r) => { setMsg({ text: r.message }); setOpen(null); setParams({}); qc.invalidateQueries({ queryKey: ["coach"] }); };
  const fail = (e) => setMsg({ error: true, text: problem(e) });
  const create = useMutation({ mutationFn: addClass, onSuccess: done, onError: fail });
  const change = useMutation({ mutationFn: ({ id, body }) => editClass(id, body), onSuccess: done, onError: fail });
  const register = useMutation({ mutationFn: ({ id, came }) => takeRegister(id, came), onSuccess: done, onError: fail });
  const classes = useMemo(() => {
    const list = (data?.classes || []).slice();
    if (view === "past") return list.reverse();
    const recent = Date.now() - 3 * 36e5;
    return list.filter((c) => new Date(c.startsAt).getTime() >= recent || c.status === "scheduled");
  }, [data, view]);
  const groups = useMemo(() => {
    const out = [];
    for (const c of classes) { const k = day(c.startsAt); const g = out.find((x) => x.k === k); if (g) g.items.push(c); else out.push({ k, items: [c] }); }
    return out;
  }, [classes]);
  const venues = data?.venues || [];
  const players = roster?.players || [];
  const adding = params.get("new") === "1";

  return (
    <main className="playerUtility coachPage">
      <CoachHeader eyebrow="SCHEDULE" title="Classes" text="Set your class times and venue. Your players see them under My coach and get a reminder the day before."
        action={!adding && <button type="button" className="coachPrimary" onClick={() => { setMsg(null); setParams({ new: "1" }); }}><Icon icon="solar:calendar-add-linear" />Add class</button>} />
      <Note msg={msg} />
      {adding && <section className="coachPanel"><header><h2>New class</h2></header><ClassForm venues={venues} players={players} busy={create.isPending} onSave={(b) => create.mutate(b)} onCancel={() => setParams({})} /></section>}
      <div className="coachSegment" role="tablist">
        <button role="tab" aria-selected={view === "upcoming"} onClick={() => setView("upcoming")}>Upcoming</button>
        <button role="tab" aria-selected={view === "past"} onClick={() => setView("past")}>Past</button>
      </div>
      {isLoading ? <Loading text="Loading classes…" /> : !groups.length ? (
        <Empty icon="solar:calendar-linear" title={view === "upcoming" ? "No classes booked." : "No past classes."} text={view === "upcoming" ? "Add your regular class times so your players know when and where to come." : ""} />
      ) : groups.map((g) => (
        <section key={g.k} className="classDay">
          <h2>{g.k}</h2>
          {g.items.map((c) => {
            const started = new Date(c.startsAt).getTime() <= Date.now() + 36e5;
            const isOpen = open?.id === c._id;
            return (
              <article key={c._id} className={`classCard is-${c.status}`}>
                <div className="classTime"><b>{time(c.startsAt)}</b><small>{c.minutes} min</small></div>
                <div className="classBody">
                  <strong>{c.title}{c.series && <span className="classRepeat" title="Weekly class" aria-label="Weekly class"><Icon icon="solar:repeat-linear" /></span>}</strong>
                  <span><Icon icon="solar:map-point-linear" />{c.venue || "Venue not set"}</span>
                  <span><Icon icon="solar:users-group-rounded-linear" />{c.players.length ? c.players.map((p) => (p.fullName || p.username || "").split(" ")[0]).join(", ") : "No players"}</span>
                  {c.notes && <p>{c.notes}</p>}
                  {c.status === "done" && <em className="coachTag ok">Register: {c.attended.length}/{c.players.length} came</em>}
                  {c.status === "cancelled" && <em className="coachTag cancelled">Cancelled</em>}
                </div>
                {!isOpen && (
                  <div className="classActions">
                    {c.status !== "cancelled" && started && <button type="button" onClick={() => setOpen({ mode: "register", id: c._id })}>{c.status === "done" ? "Edit register" : "Take register"}</button>}
                    {c.status === "scheduled" && <><button type="button" onClick={() => setOpen({ mode: "edit", id: c._id })}>Edit</button><Link to={`/coach/messages?class=${c._id}`}>Message</Link><button type="button" className="isDanger" onClick={() => { setReason(""); setOpen({ mode: "cancel", id: c._id }); }}>Cancel class</button></>}
                    {c.status === "cancelled" && !started && <button type="button" onClick={() => change.mutate({ id: c._id, body: { status: "scheduled" } })}>Restore</button>}
                  </div>
                )}
                {isOpen && open.mode === "edit" && <ClassForm start={c} venues={venues} players={players} busy={change.isPending} onSave={(body) => change.mutate({ id: c._id, body })} onCancel={() => setOpen(null)} />}
                {isOpen && open.mode === "register" && <Register cls={c} busy={register.isPending} onSave={(came) => register.mutate({ id: c._id, came })} onCancel={() => setOpen(null)} />}
                {isOpen && open.mode === "cancel" && (
                  <div className="classCancel">
                    <label>Message to players (optional)<input value={reason} maxLength={300} onChange={(e) => setReason(e.target.value)} placeholder="e.g. The court is closed for repairs." /></label>
                    {c.series && <p className="coachMuted">Only this date is cancelled. The other weeks stay booked.</p>}
                    <div className="coachFormActions"><button type="button" className="coachGhost" onClick={() => setOpen(null)}>Keep class</button><button type="button" className="isDanger" disabled={change.isPending} onClick={() => change.mutate({ id: c._id, body: { status: "cancelled", reason } })}>Cancel and tell players</button></div>
                  </div>
                )}
              </article>
            );
          })}
        </section>
      ))}
    </main>
  );
}
