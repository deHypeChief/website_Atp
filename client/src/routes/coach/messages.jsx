import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Icon } from "@iconify/react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { getCoachClasses, getCoachMessages, getCoachPlayers, problem, sendCoachMessage } from "../../libs/api/coach.api";
import { Avatar, CoachHeader, Empty, Note, when } from "./ui";

const TEMPLATES = [
  { key: "class", label: "Class reminder", title: "Reminder: class coming up", message: "Quick reminder about our class. Please arrive 10 minutes early, warmed up, with water and your racket." },
  { key: "kit", label: "Bring kit", title: "What to bring", message: "For our next session please bring two rackets, water, a towel and proper tennis shoes." },
  { key: "weather", label: "Weather update", title: "Weather update", message: "Rain is expected. I'll confirm here by 2 hours before the class whether we go ahead." },
  { key: "great", label: "Well done", title: "Great session", message: "Great work today. Keep practising what we worked on and we'll build on it next time." },
  { key: "renew", label: "Training ending", title: "Your training is ending soon", message: "Your training plan ends soon. Renew from Billing on your dashboard so we can keep going without a break." },
];

export default function CoachMessages() {
  const [params] = useSearchParams();
  const qc = useQueryClient();
  const { data: roster } = useQuery({ queryKey: ["coach", "players"], queryFn: getCoachPlayers });
  const { data: cls } = useQuery({ queryKey: ["coach", "classes", "upcoming-msg"], queryFn: () => getCoachClasses(new Date(Date.now() - 7 * 864e5).toISOString(), new Date(Date.now() + 60 * 864e5).toISOString()) });
  const { data: history } = useQuery({ queryKey: ["coach", "messages"], queryFn: getCoachMessages });
  const [f, setF] = useState({ to: "all", classId: "", players: [], title: "", message: "", email: false });
  const [msg, setMsg] = useState(null);
  useEffect(() => {
    const t = TEMPLATES.find((x) => x.key === params.get("template"));
    setF((s) => ({
      ...s,
      ...(params.get("player") ? { to: "players", players: [params.get("player")] } : {}),
      ...(params.get("class") ? { to: "class", classId: params.get("class") } : {}),
      ...(t ? { title: t.title, message: t.message } : {}),
    }));
  }, [params]);
  const send = useMutation({
    mutationFn: () => sendCoachMessage({ to: f.to, classId: f.classId || undefined, players: f.players, title: f.title, message: f.message, email: f.email }),
    onSuccess: (r) => { setMsg({ text: r.message }); setF({ ...f, title: "", message: "" }); qc.invalidateQueries({ queryKey: ["coach"] }); },
    onError: (e) => setMsg({ error: true, text: problem(e) }),
  });
  const players = roster?.players || [];
  const classes = (cls?.classes || []).filter((c) => c.status !== "cancelled" && c.players.length);
  const current = players.filter((p) => p.training.active);
  return (
    <main className="playerUtility coachPage">
      <CoachHeader eyebrow="MESSAGES" title="Send a reminder" text="Your players get it as a notification on their dashboard. Tick email for anything important." />
      <section className="coachPanel">
        <form className="messageForm" onSubmit={(e) => { e.preventDefault(); setMsg(null); send.mutate(); }}>
          <fieldset className="coachSegment isWide" role="radiogroup" aria-label="Send to">
            {[["all", `All current players (${current.length})`], ["class", "A class"], ["players", "Choose players"]].map(([v, l]) => <button type="button" role="radio" key={v} aria-checked={f.to === v} aria-selected={f.to === v} onClick={() => setF({ ...f, to: v })}>{l}</button>)}
          </fieldset>
          {f.to === "class" && (
            <label>Class<select required value={f.classId} onChange={(e) => setF({ ...f, classId: e.target.value })}>
              <option value="">Choose a class…</option>
              {classes.map((c) => <option key={c._id} value={c._id}>{c.title} · {when(c.startsAt)} ({c.players.length})</option>)}
            </select></label>
          )}
          {f.to === "players" && (
            <div className="classPick">
              {players.map((p) => { const on = f.players.includes(p._id); return <label key={p._id} className={on ? "on" : ""}><input type="checkbox" checked={on} onChange={() => setF({ ...f, players: on ? f.players.filter((x) => x !== p._id) : [...f.players, p._id] })} /><Avatar name={p.fullName} picture={p.picture} size="sm" />{p.fullName}</label>; })}
            </div>
          )}
          <div className="messageTemplates"><span className="coachLabel">Start from</span>{TEMPLATES.map((t) => <button type="button" key={t.key} onClick={() => setF({ ...f, title: t.title, message: t.message })}>{t.label}</button>)}</div>
          <label>Subject<input required maxLength={80} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></label>
          <label>Message<textarea required rows={4} maxLength={1000} value={f.message} onChange={(e) => setF({ ...f, message: e.target.value })} /><small className="coachCount">{f.message.length}/1000</small></label>
          <label className="coachCheck"><input type="checkbox" checked={f.email} onChange={(e) => setF({ ...f, email: e.target.checked })} />Also send by email</label>
          <Note msg={msg} />
          <div className="coachFormActions"><button type="submit" disabled={send.isPending || (f.to === "players" && !f.players.length)}><Icon icon="solar:letter-linear" />{send.isPending ? "Sending…" : "Send"}</button></div>
        </form>
      </section>
      <section className="coachPanel">
        <header><h2>Sent</h2></header>
        {!history?.messages?.length ? <Empty icon="solar:letter-linear" title="Nothing sent yet." /> : (
          <ul className="messageHistory">
            {history.messages.map((m) => <li key={m._id}><header><strong>{m.title}</strong><time>{when(m.createdAt)}</time></header><p>{m.message}</p><small>To {m.audience} · {m.players.length} player{m.players.length === 1 ? "" : "s"}{m.emailed ? " · also emailed" : ""}</small></li>)}
          </ul>
        )}
      </section>
    </main>
  );
}
