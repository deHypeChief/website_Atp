/* eslint-disable react/prop-types */
import { useState } from "react";
import { Link } from "react-router-dom";
import { Icon } from "@iconify/react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { cancelFreeSession, claimFreeSession, getMyPerks } from "../../libs/api/api.endpoints";
import "./perks.css";

export const useMyPerks = () => useQuery({ queryKey: ["myPerks"], queryFn: getMyPerks, staleTime: 60_000, retry: false });

/** The small "Premium" mark shown beside a member's name. */
export function PremiumBadge({ compact = false }) {
  return <span className={`premiumBadge${compact ? " compact" : ""}`} title="Premium member"><Icon icon="solar:crown-star-bold" />{!compact && "Premium"}</span>;
}

const when = (d) => new Date(d).toLocaleString(undefined, { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

/** The player's perks on their dashboard: what they get, their WhatsApp groups and the free session. */
export function MemberPerksPanel() {
  const { data, isLoading } = useMyPerks();
  if (isLoading || !data) return null;
  const { premium, perks, groups } = data;
  const list = [
    perks.trainingDiscount > 0 && `${perks.trainingDiscount}% off training`,
    perks.tournamentDiscount > 0 && `${perks.tournamentDiscount}% off tournament entry`,
    perks.earlyAccessHours > 0 && `Register ${perks.earlyAccessHours}h before everyone`,
    perks.storeDiscount > 0 && `${perks.storeDiscount}% off at ATP Royale`,
  ].filter(Boolean);
  return (
    <section className={`memberPanel${premium ? " isPremium" : ""}`}>
      <header>
        <div>
          <span>{premium ? <PremiumBadge /> : "YOUR MEMBERSHIP"}</span>
          <h2>{premium ? "Your Premium perks" : "Get more with Premium"}</h2>
        </div>
        {!premium && <Link to="/u/billings" className="memberPanelCta">Go Premium <Icon icon="solar:arrow-right-up-linear" /></Link>}
      </header>
      <ul className="memberPanelPerks">{list.map((p) => <li key={p}><Icon icon={premium ? "solar:check-circle-bold" : "solar:lock-keyhole-minimalistic-linear"} />{p}</li>)}</ul>
      <div className="memberPanelGrid">
        <div className="memberPanelGroups">
          <small>WHATSAPP</small>
          {groups.free ? <a href={groups.free} target="_blank" rel="noopener noreferrer"><Icon icon="logos:whatsapp-icon" />ATP community<Icon icon="solar:arrow-right-up-linear" /></a> : <p>The community group link is coming soon.</p>}
          {premium
            ? groups.premium ? <a href={groups.premium} target="_blank" rel="noopener noreferrer" className="isPremium"><Icon icon="logos:whatsapp-icon" />Premium group &amp; member socials<Icon icon="solar:arrow-right-up-linear" /></a> : <p>Your Premium group link is on its way.</p>
            : <p className="isLocked"><Icon icon="solar:lock-keyhole-minimalistic-linear" />Premium group and member socials</p>}
        </div>
        {perks.freeSessions && <FreeSessionBox data={data} />}
      </div>
    </section>
  );
}

function FreeSessionBox({ data }) {
  const qc = useQueryClient();
  const [note, setNote] = useState("");
  const [msg, setMsg] = useState(null);
  const s = data.freeSession;
  const refresh = () => qc.invalidateQueries({ queryKey: ["myPerks"] });
  const claim = useMutation({ mutationFn: () => claimFreeSession(note), onSuccess: (r) => { setMsg({ ok: true, text: r.message }); setNote(""); refresh(); }, onError: (e) => setMsg({ ok: false, text: e.response?.data?.message || "Couldn't send the request. Try again." }) });
  const cancel = useMutation({ mutationFn: () => cancelFreeSession(s.current._id), onSuccess: (r) => { setMsg({ ok: true, text: r.message }); refresh(); }, onError: (e) => setMsg({ ok: false, text: e.response?.data?.message || "Couldn't cancel. Try again." }) });
  const quarter = s.quarter?.replace("-", " ");
  return (
    <div className="memberPanelSession">
      <small>FREE COACHING SESSION · {quarter}</small>
      {s.current ? (
        <>
          <p className="sessionState"><Icon icon={s.current.status === "scheduled" ? "solar:calendar-mark-bold" : s.current.status === "done" ? "solar:check-circle-bold" : "solar:clock-circle-linear"} />
            {s.current.status === "scheduled" ? <>Booked for <b>{when(s.current.scheduledAt)}</b>{s.current.venue ? ` at ${s.current.venue}` : ""}{s.current.coach?.coachName ? ` with ${s.current.coach.coachName.trim()}` : ""}.</>
              : s.current.status === "done" ? "Done for this quarter. Your next one opens next quarter."
              : "Requested. You'll be told here when it's booked."}
          </p>
          {s.current.reply && <p className="sessionReply">“{s.current.reply}”</p>}
          {s.current.status === "requested" && <button type="button" className="sessionLink" onClick={() => cancel.mutate()} disabled={cancel.isPending}>Cancel request</button>}
        </>
      ) : s.eligible ? (
        <form onSubmit={(e) => { e.preventDefault(); claim.mutate(); }}>
          <textarea rows={2} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} placeholder="What would you like to work on? (optional)" aria-label="What would you like to work on?" />
          <button type="submit" disabled={claim.isPending}>{claim.isPending ? "Sending…" : "Claim my free session"}</button>
        </form>
      ) : (
        <p className="sessionState isMuted"><Icon icon="solar:info-circle-linear" />{s.reason} {!data.premium || data.plan === "monthly" ? <Link to="/u/billings">See plans</Link> : null}</p>
      )}
      {msg && <p className={`sessionMsg${msg.ok ? "" : " isError"}`} role={msg.ok ? "status" : "alert"}>{msg.text}</p>}
    </div>
  );
}
