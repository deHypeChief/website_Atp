/* eslint-disable react/prop-types */
import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Icon } from "@iconify/react";
import { Link } from "react-router-dom";
import { getDraw, getMyDraw, markDrawRevealed } from "../../libs/api/api.endpoints";
import ShareDraw from "./shareDraw";
import "../../libs/styles/draw.css";

// The opponent comes from the draw the organisers set, so both players in a match always see each
// other. The shuffle is only the reveal: it always lands on the same name, and it plays once. The
// server remembers it, so afterwards the player goes straight to the full draw on any device.
export default function DrawReveal({ tournament, onClose }) {
  const id = String(tournament._id);
  const me = useQuery({ queryKey: ["my-draw", id], queryFn: () => getMyDraw(id) });
  // The full draw (for the shuffle) only exists once it's released.
  const full = useQuery({ queryKey: ["draw", id], queryFn: () => getDraw(id), enabled: !!me.data?.released, retry: false });
  const qc = useQueryClient();
  const [phase, setPhase] = useState("ready"); // ready → spinning → done
  const [shown, setShown] = useState("");
  const timer = useRef(null);
  useEffect(() => { if (me.data?.revealed) setPhase("done"); }, [me.data?.revealed]);
  const finish = () => {
    setPhase("done");
    markDrawRevealed(id).then(() => { qc.invalidateQueries({ queryKey: ["my-draws"] }); qc.invalidateQueries({ queryKey: ["released-draws"] }); }).catch(() => {});
  };

  const pool = useMemo(() => (full.data?.slots || []).filter(Boolean).map((p) => p.name).filter((n) => n !== me.data?.opponent?.name), [full.data, me.data]);

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const esc = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", esc);
    return () => { document.body.style.overflow = prev; window.removeEventListener("keydown", esc); clearTimeout(timer.current); };
  }, [onClose]);

  const reveal = () => {
    const landing = me.data?.opponent?.name || "BYE";
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (reduced || pool.length < 2) { setShown(landing); finish(); return; }
    setPhase("spinning");
    // Fast at first, easing out over about 3.5 seconds, then the real opponent.
    let delay = 55; let i = Math.floor(Math.random() * pool.length);
    const tick = () => {
      i = (i + 1 + Math.floor(Math.random() * 2)) % pool.length;
      setShown(pool[i]);
      delay *= 1.13;
      if (delay > 420) { timer.current = setTimeout(() => { setShown(landing); finish(); }, 520); return; }
      timer.current = setTimeout(tick, delay);
    };
    tick();
  };

  const d = me.data;
  const loading = me.isLoading || (!!me.data?.released && full.isLoading);
  return (
    <div className="revealLayer" role="dialog" aria-modal="true" aria-labelledby="reveal-title">
      <button className="revealScrim" aria-label="Close" onClick={onClose} />
      <section className={`revealCard ${phase}`}>
        <button className="revealClose" onClick={onClose} aria-label="Close"><Icon icon="solar:close-circle-linear" /></button>
        <small>{tournament.name}</small>
        {loading ? (
          <div className="revealBody"><i className="revealSpinner" /><p>Opening the draw…</p></div>
        ) : !d?.released ? (
          <div className="revealBody"><h2 id="reveal-title">The draw isn&apos;t out yet</h2><p>We&apos;ll notify you the moment it&apos;s made.</p></div>
        ) : !d.inDraw ? (
          <div className="revealBody"><h2 id="reveal-title">You&apos;re not in this draw</h2><p>If you&apos;ve paid for this tournament, contact the ATP team.</p>
            <Link className="revealSecondary" to={`/draw/${id}`} onClick={onClose}>See the full draw <Icon icon="solar:arrow-right-linear" /></Link></div>
        ) : (
          <div className="revealBody">
            <span className="revealRound">{d.round} · Match {d.match}</span>
            <h2 id="reveal-title">{phase === "done" ? (d.opponent ? "Your opponent" : "You have a bye") : phase === "spinning" ? "Drawing your opponent…" : "Who will you face?"}</h2>

            <div className="revealVs">
              <div className="revealMe"><b>You</b><em>Line {d.line}</em></div>
              <span>VS</span>
              <div className={`revealOpp ${phase}`} aria-live="polite">
                <b>{phase === "ready" ? "?" : phase === "spinning" ? shown : (d.opponent?.name || "BYE")}</b>
                <em>{phase === "done" && !d.opponent ? "Straight through to the next round" : " "}</em>
              </div>
            </div>

            {phase === "ready" && <button className="revealPrimary" onClick={reveal}>Reveal my opponent <Icon icon="solar:shuffle-linear" /></button>}
            {phase === "spinning" && <button className="revealPrimary" disabled aria-hidden="true" style={{ opacity: 0.55 }}>Drawing…</button>}
            {phase === "done" && (
              <>
                {(d.scheduledAt || d.venue) && <p className="revealWhen"><Icon icon="solar:calendar-linear" />{[d.scheduledAt && new Date(d.scheduledAt).toLocaleString(undefined, { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }), d.venue].filter(Boolean).join(" · ")}</p>}
                <div className="revealActions">
                  <Link className="revealPrimary" to={`/draw/${id}`} onClick={onClose}>View full draw <Icon icon="solar:arrow-right-linear" /></Link>
                  <ShareDraw tournamentId={id} tournamentName={tournament.name} />
                </div>
              </>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
