/* eslint-disable react/prop-types */
import { useMemo, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { Icon } from "@iconify/react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { addAssessment, deleteAssessment, editAssessment, getCoachPlayer, getCoachPlayers, problem } from "../../libs/api/coach.api";
import { ProgressTrend, ReportNotes, SCORE_WORDS, SkillBars } from "../../components/progress/progress";
import { Avatar, CoachHeader, Empty, Loading, Note, PremiumMark, dateOnly, daysUntil, toLocalInput, waLink, when } from "./ui";

function Contact({ p }) {
  const wa = waLink(p.phone);
  return (
    <span className="coachContact">
      {p.phone && <a href={`tel:${p.phone}`} aria-label={`Call ${p.fullName}`}><Icon icon="solar:phone-linear" /></a>}
      {wa && <a href={wa} target="_blank" rel="noopener noreferrer" aria-label={`WhatsApp ${p.fullName}`}><Icon icon="logos:whatsapp-icon" /></a>}
      {p.email && <a href={`mailto:${p.email}`} aria-label={`Email ${p.fullName}`}><Icon icon="solar:letter-linear" /></a>}
    </span>
  );
}

export function CoachPlayers() {
  const { data, isLoading } = useQuery({ queryKey: ["coach", "players"], queryFn: getCoachPlayers });
  const [q, setQ] = useState("");
  const [show, setShow] = useState("current");
  const players = useMemo(() => (data?.players || [])
    .filter((p) => (show === "current" ? p.training.active : !p.training.active))
    .filter((p) => !q || `${p.fullName} ${p.username}`.toLowerCase().includes(q.toLowerCase())), [data, q, show]);
  if (isLoading) return <main className="playerUtility"><Loading text="Loading your players…" /></main>;
  const all = data?.players || [];
  const pastCount = all.filter((p) => !p.training.active).length;
  return (
    <main className="playerUtility coachPage">
      <CoachHeader eyebrow="MY PLAYERS" title="Players" text="Everyone ATP has assigned to you, their training plan and how they're progressing." />
      <div className="coachToolbar">
        <label className="coachSearch"><Icon icon="solar:magnifer-linear" /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search players" aria-label="Search players" /></label>
        <div className="coachSegment" role="tablist">
          <button role="tab" aria-selected={show === "current"} onClick={() => setShow("current")}>Current ({all.length - pastCount})</button>
          <button role="tab" aria-selected={show === "past"} onClick={() => setShow("past")}>Past ({pastCount})</button>
        </div>
      </div>
      {!players.length ? <Empty icon="solar:users-group-rounded-linear" title={all.length ? "No players match." : "No players yet."} text={all.length ? "Try another name or switch tabs." : "When ATP assigns players to you, they appear here."} /> : (
        <div className="cpRoster">
          {players.map((p) => {
            const ends = p.training.endDate ? daysUntil(p.training.endDate) : null;
            return (
              <article key={p._id}>
                <Link to={`/coach/players/${p._id}`} className="cpRosterMain">
                  <Avatar name={p.fullName} picture={p.picture} />
                  <div>
                    <strong>{p.fullName}{p.premium && <PremiumMark />}</strong>
                    <span>{p.training.planName || "Training"}{p.training.endDate ? ` · ${p.training.active ? (ends <= 14 ? `ends in ${Math.max(ends, 0)} days` : `until ${dateOnly(p.training.endDate)}`) : `ended ${dateOnly(p.training.endDate)}`}` : ""}</span>
                  </div>
                </Link>
                <dl>
                  <div><dt>Next class</dt><dd>{p.nextClass ? when(p.nextClass.startsAt) : "None booked"}</dd></div>
                  <div><dt>Last report</dt><dd className={!p.lastAssessment ? "isDue" : ""}>{p.lastAssessment ? dateOnly(p.lastAssessment) : "Not yet"}</dd></div>
                </dl>
                <footer><Contact p={p} /><Link to={`/coach/players/${p._id}?report=1`}>Record progress</Link></footer>
              </article>
            );
          })}
        </div>
      )}
    </main>
  );
}

function AssessmentForm({ skills, start, onSave, onCancel, busy }) {
  const [form, setForm] = useState(() => ({
    date: toLocalInput(start?.date || new Date()).slice(0, 10),
    scores: { ...(start?.scores || {}) }, strengths: start?.strengths || "", workOn: start?.workOn || "", notes: start?.notes || "",
  }));
  const setScore = (k, v) => setForm((f) => ({ ...f, scores: { ...f.scores, [k]: f.scores[k] === v ? undefined : v } }));
  return (
    <form className="assessForm" onSubmit={(e) => { e.preventDefault(); onSave({ ...form, date: new Date(`${form.date}T12:00:00`).toISOString(), scores: Object.fromEntries(Object.entries(form.scores).filter(([, v]) => v)) }); }}>
      <label className="assessDate">Date<input type="date" value={form.date} max={toLocalInput(new Date()).slice(0, 10)} onChange={(e) => setForm({ ...form, date: e.target.value })} required /></label>
      <p className="coachMuted">Score the skills you worked on, from 1 (starting out) to 5 (excellent). Leave out the rest; tap a score again to clear it.</p>
      <div className="assessSkills">
        {skills.map((s) => (
          <fieldset key={s.key}><legend>{s.label}</legend>
            <div>{[1, 2, 3, 4, 5].map((n) => <button type="button" key={n} aria-pressed={form.scores[s.key] === n} title={SCORE_WORDS[n]} onClick={() => setScore(s.key, n)}>{n}</button>)}</div>
          </fieldset>
        ))}
      </div>
      <label>Going well<textarea rows={2} maxLength={1000} value={form.strengths} onChange={(e) => setForm({ ...form, strengths: e.target.value })} placeholder="e.g. Much more consistent forehand rally" /></label>
      <label>Work on next<textarea rows={2} maxLength={1000} value={form.workOn} onChange={(e) => setForm({ ...form, workOn: e.target.value })} placeholder="e.g. Ball toss on the first serve" /></label>
      <label>Notes<textarea rows={2} maxLength={2000} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} placeholder="Anything else for your player" /></label>
      <div className="coachFormActions"><button type="button" className="coachGhost" onClick={onCancel}>Cancel</button><button type="submit" disabled={busy}>{busy ? "Saving…" : "Save report"}</button></div>
    </form>
  );
}

export function CoachPlayer() {
  const { id } = useParams();
  const [params, setParams] = useSearchParams();
  const qc = useQueryClient();
  const { data, isLoading, isError } = useQuery({ queryKey: ["coach", "player", id], queryFn: () => getCoachPlayer(id) });
  const [editing, setEditing] = useState(null);
  const [msg, setMsg] = useState(null);
  const writing = params.get("report") === "1";
  const refresh = () => { qc.invalidateQueries({ queryKey: ["coach"] }); };
  const save = useMutation({
    mutationFn: (body) => (editing ? editAssessment(editing._id, body) : addAssessment(id, body)),
    onSuccess: (r) => { setMsg({ text: r.message }); setEditing(null); setParams({}); refresh(); },
    onError: (e) => setMsg({ error: true, text: problem(e) }),
  });
  const remove = useMutation({ mutationFn: deleteAssessment, onSuccess: (r) => { setMsg({ text: r.message }); refresh(); }, onError: (e) => setMsg({ error: true, text: problem(e) }) });
  if (isLoading) return <main className="playerUtility"><Loading text="Loading player…" /></main>;
  if (isError || !data) return <main className="playerUtility"><Empty title="This player isn't on your list." to="/coach/players" label="Back to my players" /></main>;
  const { player: p, skills, assessments, classes, attendance, freeSessions } = data;
  const formOpen = writing || editing;
  return (
    <main className="playerUtility coachPage">
      <Link to="/coach/players" className="coachBack"><Icon icon="solar:arrow-left-linear" />My players</Link>
      <section className="coachPlayerHead">
        <Avatar name={p.fullName} picture={p.picture} size="lg" />
        <div>
          <span className="coachEyebrow">{p.premium ? "PREMIUM MEMBER" : "PLAYER"}</span>
          <h1>{p.fullName}{p.premium && <PremiumMark />}</h1>
          <p>{[p.level, p.training.planName, p.training.endDate && `${p.training.active ? "until" : "ended"} ${dateOnly(p.training.endDate)}`].filter(Boolean).join(" · ")}</p>
          <Contact p={p} />
        </div>
        <Link className="coachPrimary" to={`/coach/messages?player=${p._id}`}><Icon icon="solar:letter-linear" />Message</Link>
      </section>
      <section className="coachTiles isSmall">
        <div><small>Classes attended</small><strong>{attendance.done ? `${attendance.attended}/${attendance.done}` : "—"}</strong></div>
        <div><small>Progress reports</small><strong>{assessments.length}</strong></div>
        <div><small>Coaching since</small><strong>{dateOnly(p.since)}</strong></div>
      </section>
      <Note msg={msg} />

      <section className="coachPanel">
        <header><h2>Progress</h2>{!formOpen && <button type="button" className="coachPrimary" onClick={() => { setMsg(null); setParams({ report: "1" }); }}><Icon icon="solar:add-circle-linear" />New report</button>}</header>
        {formOpen && <AssessmentForm key={editing?._id || "new"} skills={skills} start={editing} busy={save.isPending} onSave={(b) => save.mutate(b)} onCancel={() => { setEditing(null); setParams({}); }} />}
        {!assessments.length ? (!formOpen && <p className="coachMuted">No reports yet. Record one after a session so {p.fullName.split(" ")[0]} can see where they stand.</p>) : (
          <>
            <h3 className="coachSub">Latest: {dateOnly(assessments[0].date)}</h3>
            <SkillBars skills={skills} latest={assessments[0]} previous={assessments[1]} />
            <ProgressTrend assessments={assessments} />
            <ol className="assessHistory">
              {assessments.map((a) => (
                <li key={a._id}>
                  <header><strong>{dateOnly(a.date)}</strong><span>{a.coach?.coachName?.trim() || "Coach"}</span>
                    {a.mine && <span className="assessActions"><button type="button" onClick={() => { setParams({}); setEditing(a); window.scrollTo({ top: 0, behavior: "smooth" }); }}>Edit</button><button type="button" onClick={() => { if (window.confirm("Delete this report? Your player won't see it any more.")) remove.mutate(a._id); }}>Delete</button></span>}
                  </header>
                  <p className="assessScores">{skills.filter((s) => a.scores?.[s.key]).map((s) => `${s.label} ${a.scores[s.key]}`).join(" · ")}</p>
                  <ReportNotes a={a} />
                </li>
              ))}
            </ol>
          </>
        )}
      </section>

      <div className="cpGrid">
        <section className="coachPanel">
          <header><h2>Classes</h2><Link to="/coach/schedule">Schedule</Link></header>
          {!classes.length ? <p className="coachMuted">Not on any of your classes yet.</p> : (
            <ul className="cpList">
              {classes.slice(0, 10).map((c) => <li key={c._id}><div><strong>{c.title}</strong><span>{when(c.startsAt)}{c.venue ? ` · ${c.venue}` : ""}</span></div><em className={`coachTag ${c.status === "done" ? (c.attended ? "ok" : "miss") : c.status}`}>{c.status === "done" ? (c.attended ? "Came" : "Missed") : c.status === "cancelled" ? "Cancelled" : "Booked"}</em></li>)}
            </ul>
          )}
        </section>
        <section className="coachPanel">
          <header><h2>Free sessions</h2></header>
          {!freeSessions.length ? <p className="coachMuted">{p.premium ? "No free session claimed yet." : "Free sessions come with quarterly and yearly Premium."}</p> : (
            <ul className="cpList">
              {freeSessions.map((s) => <li key={s._id}><div><strong>{s.quarter.replace("-", " ")}</strong><span>{s.status === "scheduled" && s.scheduledAt ? when(s.scheduledAt) : s.note || "No note"}</span></div><em className={`coachTag ${s.status}`}>{s.status}</em></li>)}
            </ul>
          )}
        </section>
      </div>
    </main>
  );
}
