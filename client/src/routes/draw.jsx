/* eslint-disable react/prop-types */
import { useEffect, useMemo, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Icon } from "@iconify/react";
import { getDraw } from "../libs/api/api.endpoints";
import { buildBracket } from "../libs/draw";
import ShareDraw from "../components/draw/shareDraw";
import { isSignedIn } from "../libs/membership-plans";
import "../libs/styles/draw.css";
import { StockPhoto } from "../components/system/system";
import { STOCK } from "../libs/stock";

// Every match card is the same height, so each round can sit centred between the two it comes from.
const CARD = 96;
// Short round names for the phone tabs, so four fit across the screen.
const shortRound = (name = "") => /32|round 1\b/i.test(name) ? "Last 32" : /16/.test(name) ? "Last 16" : /quarter/i.test(name) ? "Quarters" : /semi/i.test(name) ? "Semis" : /final/i.test(name) ? "Final" : name;
const GAP = 14;

function Side({ side, winner, highlight, walkover, champ }) {
  if (side.bye) return <div className="bkSide bye"><span>BYE</span></div>;
  if (side.tbd) return <div className="bkSide tbd"><span>To be decided</span></div>;
  const won = winner && winner === side.id;
  const lost = winner && winner !== side.id;
  const hit = highlight && side.name?.toLowerCase().includes(highlight);
  return (
    <div className={`bkSide${won ? " won" : ""}${lost ? " lost" : ""}${hit ? " hit" : ""}`}>
      {champ && champ === side.id
        ? <><span className="bkName champName">{side.name}</span><Icon className="bkTrophy" icon="solar:cup-star-bold" aria-label="Champion" /><i className="bkGrow" /></>
        : <span className="bkName">{side.name}</span>}
      {walkover
        ? won && <span className="bkWo" title="Walkover: the opponent did not play">W/O</span>
        : side.sets?.length
        ? <span className="bkSets">{side.sets.map((g, i) => <b key={i}>{g}</b>)}</span>
        : side.score !== undefined && side.score !== null && <b>{side.score}</b>}
      {won && <Icon icon="solar:check-circle-bold" />}
    </div>
  );
}

export default function DrawPage() {
  const { tournamentId } = useParams();
  const q = useQuery({ queryKey: ["draw", tournamentId], queryFn: () => getDraw(tournamentId), retry: false, refetchInterval: 60_000 });
  const [find, setFind] = useState("");
  const data = q.data;
  const bracket = useMemo(() => (data ? buildBracket(data) : null), [data]);
  const highlight = find.trim().toLowerCase();
  // Phones show one round at a time. Start on the first round still being played, or the final once it's all done.
  const [roundTab, setRoundTab] = useState(null);
  const openRound = bracket ? Math.max(0, bracket.rounds.findIndex((r) => r.games.some((g) => g.status !== "completed" && !g.a.bye && !g.b.bye))) : 0;
  const allDone = bracket ? bracket.rounds.every((r) => r.games.every((g) => g.status === "completed" || g.a.bye || g.b.bye)) : false;
  const activeRound = roundTab ?? (allDone ? (bracket?.rounds.length || 1) - 1 : openRound);
  // Searching for a player jumps the phone view to the latest round they appear in.
  useEffect(() => {
    if (!bracket || !highlight) return;
    for (let r = bracket.rounds.length - 1; r >= 0; r--) {
      if (bracket.rounds[r].games.some((g) => [g.a, g.b].some((side) => side.name?.toLowerCase().includes(highlight)))) { setRoundTab(r); return; }
    }
  }, [bracket, highlight]);
  // Players go back to their dashboard (the tournaments page they came from); people opening a shared link go to the site.
  // Headline numbers for the strip under the title.
  const stats = bracket ? (() => {
    const games = bracket.rounds.flatMap((round) => round.games).filter((g) => !g.a.bye && !g.b.bye);
    const players = (data?.slots || []).filter(Boolean).length;
    const played = games.filter((g) => g.status === "completed").length;
    const live = allDone ? "Complete" : bracket.rounds[openRound]?.name || "";
    return [["Players", players], ["Rounds", bracket.rounds.length], ["Matches played", `${played} of ${games.length}`], [allDone ? "Draw" : "Now playing", live]];
  })() : null;
  const back = isSignedIn() ? { to: "/u/tournaments", label: "Back to dashboard" } : { to: "/", label: "ATP home" };

  return (
    <main className="drawPage">
      <header className="drawHero">
        <StockPhoto photo={STOCK.racketsAtNet} className="drawHeroPic" eager />
        <span className="drawHeroShade" aria-hidden="true" />
        <div>
          <Link className="drawBack" to={back.to}><Icon icon="solar:arrow-left-linear" />{back.label}</Link>
          <span>Official draw</span>
          <h1>{data?.tournament?.name || "Tournament draw"}</h1>
          {data && <p><Icon icon="solar:calendar-linear" />{data.tournament.date ? new Date(data.tournament.date).toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long", year: "numeric" }) : ""}{data.tournament.location && <><Icon icon="solar:map-point-linear" />{data.tournament.location}</>}</p>}
        </div>
        {data && (
          <div className="drawHeroActions">
            <ShareDraw tournamentId={tournamentId} tournamentName={data.tournament.name} className="revealPrimary" />
          </div>
        )}
        {stats && <dl className="drawStats">{stats.map(([term, value]) => <div key={term}><dt>{term}</dt><dd>{value}</dd></div>)}</dl>}
      </header>

      {q.isLoading ? (
        <div className="drawEmpty"><i className="revealSpinner" /><p>Loading the draw…</p></div>
      ) : q.isError || !bracket ? (
        <div className="drawEmpty">
          <Icon icon="solar:tennis-2-linear" />
          <h2>The draw isn&apos;t out yet</h2>
          <p>{q.error?.response?.data?.message || "Check back soon."}</p>
          <Link to="/tournaments">See tournaments <Icon icon="solar:arrow-right-linear" /></Link>
        </div>
      ) : (
        <>
          <div className="drawTools">
            <label><Icon icon="solar:magnifer-linear" /><input value={find} onChange={(e) => setFind(e.target.value)} placeholder="Find a player" aria-label="Find a player" /></label>
            {bracket.champion && <p className="drawChampion"><Icon icon="solar:cup-star-bold" />Champion: <b>{bracket.champion.name}</b></p>}
          </div>
          <div className="bkTabs" role="tablist" aria-label="Rounds">
            {bracket.rounds.map((round, r) => (
              <button key={round.name} type="button" role="tab" aria-selected={r === activeRound} className={r === activeRound ? "isActive" : ""} onClick={() => setRoundTab(r)}>{shortRound(round.name)}</button>
            ))}
          </div>
          <section className="bracket" style={{ "--rounds": bracket.rounds.length }}>
            {bracket.rounds.map((round, r) => (
              <div className={`bkRound${r === activeRound ? " isActive" : ""}`} key={round.name}>
                <h2>{round.name}</h2>
                <div className="bkGames" style={{ "--gap": `${2 ** r * (CARD + GAP) - CARD}px`, "--pad": `${((2 ** r - 1) * (CARD + GAP)) / 2}px` }}>
                  {round.games.map((g, i) => (
                    <article className={`bkGame ${g.status}`} key={i}>
                      <small>Match {i + 1}{g.status === "completed" ? (g.walkover ? " · Walkover" : " · Final score") : g.scheduledAt ? ` · ${new Date(g.scheduledAt).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })}` : ""}</small>
                      <Side side={g.a} winner={g.winner} walkover={g.walkover} highlight={highlight} champ={bracket.champion?.id} />
                      <Side side={g.b} winner={g.winner} walkover={g.walkover} highlight={highlight} champ={bracket.champion?.id} />
                    </article>
                  ))}
                </div>
              </div>
            ))}
          </section>
          <p className="drawFoot">Line 1 plays line 2, 3 plays 4, and so on, and each winner moves on to the next round. This page updates as results come in.</p>
          <div className="drawFootBack"><Link to={back.to}><Icon icon="solar:arrow-left-linear" />{back.label}</Link></div>
        </>
      )}
    </main>
  );
}
