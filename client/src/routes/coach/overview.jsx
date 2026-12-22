import { Link } from "react-router-dom";
import { Icon } from "@iconify/react";
import { useQuery } from "@tanstack/react-query";
import { getCoachOverview } from "../../libs/api/coach.api";
import { CoachHeader, Loading, dateOnly, daysUntil, time, when } from "./ui";

export default function CoachOverview() {
  const { data, isLoading } = useQuery({ queryKey: ["coach", "overview"], queryFn: getCoachOverview });
  if (isLoading || !data) return <main className="playerUtility"><Loading text="Opening your coach desk…" /></main>;
  const { coach, stats, upcoming, endingSoon, needsAssessment, recentMessages } = data;
  const first = (coach.coachName || "Coach").split(" ")[0];
  const tiles = [
    { icon: "solar:users-group-rounded-linear", label: "Current players", value: stats.players, to: "/coach/players" },
    { icon: "solar:calendar-linear", label: "Classes this week", value: stats.classesThisWeek, to: "/coach/schedule" },
    { icon: "solar:gift-linear", label: "Free session requests", value: stats.freeSessionRequests, to: "/coach/free-sessions", hot: stats.freeSessionRequests > 0 },
    { icon: "solar:star-linear", label: `Rating · ${stats.reviews} review${stats.reviews === 1 ? "" : "s"}`, value: stats.reviews ? stats.rating.toFixed(1) : "—", to: "/coach/reviews" },
  ];
  return (
    <main className="playerUtility coachPage">
      <CoachHeader eyebrow="COACH OVERVIEW" title={`Hi, ${first}`} text="Your week on court: classes, players who need you, and what's waiting." />
      <section className="coachTiles">
        {tiles.map((t) => <Link key={t.label} to={t.to} className={t.hot ? "isHot" : ""}><Icon icon={t.icon} /><small>{t.label}</small><strong>{t.value}</strong></Link>)}
      </section>
      <div className="coachQuick">
        <Link to="/coach/schedule?new=1"><Icon icon="solar:calendar-add-linear" />Add a class</Link>
        <Link to="/coach/messages"><Icon icon="solar:letter-linear" />Send a reminder</Link>
        <Link to="/coach/players"><Icon icon="solar:clipboard-check-linear" />Record progress</Link>
      </div>
      <div className="cpGrid">
        <section className="coachPanel">
          <header><h2>Coming up</h2><Link to="/coach/schedule">Full schedule</Link></header>
          {!upcoming.length ? <p className="coachMuted">No classes booked. <Link to="/coach/schedule?new=1">Add your class times</Link> so your players can see them.</p> : (
            <ul className="cpList">
              {upcoming.map((c) => (
                <li key={c._id}><div className="coachWhen"><b>{new Date(c.startsAt).toLocaleDateString(undefined, { day: "numeric" })}</b><small>{new Date(c.startsAt).toLocaleDateString(undefined, { month: "short" })}</small></div>
                  <div><strong>{c.title}</strong><span>{time(c.startsAt)}{c.venue ? ` · ${c.venue}` : ""} · {c.players.length} player{c.players.length === 1 ? "" : "s"}</span></div></li>
              ))}
            </ul>
          )}
        </section>
        <section className="coachPanel">
          <header><h2>Due a progress report</h2><Link to="/coach/players">All players</Link></header>
          {!needsAssessment.length ? <p className="coachMuted">Everyone has a report from the last 45 days.</p> : (
            <ul className="cpList">
              {needsAssessment.slice(0, 6).map((p) => <li key={p._id}><div><strong>{p.fullName}</strong><span>{p.lastAssessment ? `Last report ${dateOnly(p.lastAssessment)}` : "No report yet"}</span></div><Link className="coachRowAction" to={`/coach/players/${p._id}?report=1`}>Record</Link></li>)}
            </ul>
          )}
        </section>
        <section className="coachPanel">
          <header><h2>Training ending soon</h2></header>
          {!endingSoon.length ? <p className="coachMuted">No one&apos;s training ends in the next two weeks.</p> : (
            <ul className="cpList">
              {endingSoon.map((p) => { const d = daysUntil(p.endDate); return <li key={p._id}><div><strong>{p.fullName}</strong><span>Ends {dateOnly(p.endDate)} ({d <= 0 ? "today" : `in ${d} day${d === 1 ? "" : "s"}`})</span></div><Link className="coachRowAction" to={`/coach/messages?player=${p._id}&template=renew`}>Remind</Link></li>; })}
            </ul>
          )}
        </section>
        <section className="coachPanel">
          <header><h2>Recent messages</h2><Link to="/coach/messages">All messages</Link></header>
          {!recentMessages.length ? <p className="coachMuted">Nothing sent yet.</p> : (
            <ul className="cpList">
              {recentMessages.map((m) => <li key={m._id}><div><strong>{m.title}</strong><span>To {m.audience} · {when(m.createdAt)}</span></div></li>)}
            </ul>
          )}
        </section>
      </div>
    </main>
  );
}
