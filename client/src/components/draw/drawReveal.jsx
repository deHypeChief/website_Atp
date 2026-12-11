/* eslint-disable react/prop-types */
import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Icon } from "@iconify/react";
import { Link } from "react-router-dom";
import { getDraw, getMyDraw } from "../../libs/api/api.endpoints";
import { drawUrl, levelName, shareLink } from "../../libs/draw";
import "../../libs/styles/draw.css";

const seenKey = (id) => `atp-draw-revealed-${id}`;
const wasRevealed = (id) => { try { return localStorage.getItem(seenKey(id)) === "1"; } catch { return false; } };
const markRevealed = (id) => { try { localStorage.setItem(seenKey(id), "1"); } catch { /* private mode: replays the reveal next time */ } };

// The opponent comes from the draw the organisers set, so both players in a match always see each
// other. The shuffle is only the reveal: it always lands on the same name.
export default function DrawReveal({ tournament, onClose }) {
  const id = String(tournament._id);
  const me = useQuery({ queryKey: ["my-draw", id], queryFn: () => getMyDraw(id) });
  const full = useQuery({ queryKey: ["draw", id], queryFn: () => getDraw(id) });
  const [phase, setPhase] = useState(wasRevealed(id) ? "done" : "ready"); // ready → spinning → done
  const [shown, setShown] = useState("");
  const [shareNote, setShareNote] = useState("");
  const timer = useRef(null);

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
    if (reduced || pool.length < 2) { setShown(landing); setPhase("done"); markRevealed(id); return; }
    setPhase("spinning");
    // Fast at first, easing out over about 3.5 seconds, then the real opponent.
    let delay = 55; let i = Math.floor(Math.random() * pool.length);
    const tick = () => {
      i = (i + 1 + Math.floor(Math.random() * 2)) % pool.length;
      setShown(pool[i]);
      delay *= 1.13;
      if (delay > 420) { timer.current = setTimeout(() => { setShown(landing); setPhase("done"); markRevealed(id); }, 520); return; }
      timer.current = setTimeout(tick, delay);
    };
    tick();
  };

  const share = async () => {
    const result = await shareLink({ title: `${tournament.name}: the draw`, text: `The draw for ${tournament.name} is out. See every match-up:`, url: drawUrl(id) });
    if (result === "whatsapp") setShareNote("Opening WhatsApp…");
  };
  const copy = async () => {
    try { await navigator.clipboard.writeText(drawUrl(id)); setShareNote("Link copied"); } catch { setShareNote(drawUrl(id)); }
  };

  const d = me.data;
  const loading = me.isLoading || full.isLoading;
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
                <em>{phase === "done" ? (d.opponent ? levelName(d.opponent.level) : "Straight through to the next round") : " "}</em>
              </div>
            </div>

            {phase === "ready" && <button className="revealPrimary" onClick={reveal}>Reveal my opponent <Icon icon="solar:shuffle-linear" /></button>}
            {phase === "spinning" && <button className="revealPrimary" disabled aria-hidden="true" style={{ opacity: 0.55 }}>Drawing…</button>}
            {phase === "done" && (
              <>
                {(d.scheduledAt || d.venue) && <p className="revealWhen"><Icon icon="solar:calendar-linear" />{[d.scheduledAt && new Date(d.scheduledAt).toLocaleString(undefined, { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }), d.venue].filter(Boolean).join(" · ")}</p>}
                <div className="revealActions">
                  <Link className="revealPrimary" to={`/draw/${id}`} onClick={onClose}>View full draw <Icon icon="solar:arrow-right-linear" /></Link>
                  <button className="revealSecondary" onClick={share}><Icon icon="solar:share-linear" />Share draw</button>
                  <button className="revealSecondary" onClick={copy}><Icon icon="solar:link-linear" />Copy link</button>
                </div>
                {shareNote && <p className="revealNote">{shareNote}</p>}
                <button className="revealReplay" onClick={() => { setPhase("ready"); setShown(""); }}>Watch the reveal again</button>
              </>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
