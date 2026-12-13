/* eslint-disable react/prop-types */
import { useMemo, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Icon } from "@iconify/react";
import { getDraw, getHonours } from "../libs/api/api.endpoints";
import { buildBracket } from "../libs/draw";
import ShareDraw from "../components/draw/shareDraw";
import { isSignedIn } from "../libs/membership-plans";
import "../libs/styles/draw.css";

// Every match card is the same height, so each round can sit centred between the two it comes from.
const CARD = 96;
const GAP = 14;

const initials = (name = "") => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase();

// A one-off burst of lime, gold and white paper behind the champion's name.
const CONFETTI = Array.from({ length: 22 }, (_, i) => ({
  x: (i * 37) % 100, d: (i % 7) * 0.12, r: (i * 53) % 360, c: ["var(--atp-lime)", "#e8c25a", "#fff"][i % 3], w: 6 + (i % 3) * 2,
}));

function ChampionBanner({ champion, result, tournament, photo }) {
  const line = result?.runnerUp
    ? result.walkover
      ? <>Won the final against <b>{result.runnerUp.name}</b> by walkover</>
      : <>Beat <b>{result.runnerUp.name}</b>{result.score && <> <span className="champScore">{result.score}</span></>} in the final</>
    : <>Won the final</>;
  return (
    <section className="champBanner" aria-label={`Champion: ${champion.name}`}>
      <div className="champConfetti" aria-hidden="true">
        {CONFETTI.map((p, i) => <i key={i} style={{ "--x": `${p.x}%`, "--d": `${p.d}s`, "--r": `${p.r}deg`, "--c": p.c, "--w": `${p.w}px` }} />)}
      </div>
      <div className="champMedal">
        {photo ? <img src={photo} alt="" /> : <span>{initials(champion.name)}</span>}
        <Icon icon="solar:cup-star-bold" />
      </div>
      <div className="champText">
        <small><Icon icon="solar:crown-star-bold" />Champion · {tournament}</small>
        <h2>{champion.name}</h2>
        <p>{line}</p>
      </div>
    </section>
  );
}

function Side({ side, winner, highlight, walkover, champ }) {
  if (side.bye) return <div className="bkSide bye"><span>BYE</span></div>;
  if (side.tbd) return <div className="bkSide tbd"><span>To be decided</span></div>;
  const won = winner && winner === side.id;
  const lost = winner && winner !== side.id;
  const hit = highlight && side.name?.toLowerCase().includes(highlight);
  const path = won && champ && champ === side.id;
  return (
    <div className={`bkSide${won ? " won" : ""}${lost ? " lost" : ""}${hit ? " hit" : ""}${path ? " champ" : ""}`}>
      <span className="bkName">{side.name}</span>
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
  // The champion's photo, once it's been added in Champions.
  const honours = useQuery({ queryKey: ["honours"], queryFn: getHonours, enabled: Boolean(bracket?.champion), staleTime: 300_000 });
  const champPhoto = (honours.data || []).find((h) => h.tournament === tournamentId)?.champion?.photo || null;
  const champId = bracket?.champion?.id;
  // Players go back to their dashboard (the tournaments page they came from); people opening a shared link go to the site.
  const back = isSignedIn() ? { to: "/u/tournaments", label: "Back to dashboard" } : { to: "/", label: "ATP home" };

  return (
    <main className="drawPage">
      <header className="drawHero">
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
          {bracket.champion && <ChampionBanner champion={bracket.champion} result={bracket.finalResult} tournament={data.tournament.name} photo={champPhoto} />}
          <div className="drawTools">
            <label><Icon icon="solar:magnifer-linear" /><input value={find} onChange={(e) => setFind(e.target.value)} placeholder="Find a player" aria-label="Find a player" /></label>
          </div>
          <section className="bracket" style={{ "--rounds": bracket.rounds.length + (bracket.champion ? 1 : 0) }}>
            {bracket.rounds.map((round, r) => (
              <div className="bkRound" key={round.name}>
                <h2>{round.name}</h2>
                <div className="bkGames" style={{ "--gap": `${2 ** r * (CARD + GAP) - CARD}px`, "--pad": `${((2 ** r - 1) * (CARD + GAP)) / 2}px` }}>
                  {round.games.map((g, i) => (
                    <article className={`bkGame ${g.status}`} key={i}>
                      <small>Match {i + 1}{g.status === "completed" ? (g.walkover ? " · Walkover" : " · Final score") : g.scheduledAt ? ` · ${new Date(g.scheduledAt).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })}` : ""}</small>
                      <Side side={g.a} winner={g.winner} walkover={g.walkover} highlight={highlight} champ={champId} />
                      <Side side={g.b} winner={g.winner} walkover={g.walkover} highlight={highlight} champ={champId} />
                    </article>
                  ))}
                </div>
              </div>
            ))}
            {bracket.champion && (
              <div className="bkRound">
                <h2 className="champHead">Champion</h2>
                <div className="bkGames" style={{ "--pad": `${((2 ** (bracket.rounds.length - 1) - 1) * (CARD + GAP)) / 2}px` }}>
                  <article className="bkChamp">
                    <Icon icon="solar:cup-star-bold" />
                    <div><small>Champion</small><b>{bracket.champion.name}</b></div>
                  </article>
                </div>
              </div>
            )}
          </section>
          <p className="drawFoot">Line 1 plays line 2, 3 plays 4, and so on. Winners move right. This page updates as results come in.</p>
          <div className="drawFootBack"><Link to={back.to}><Icon icon="solar:arrow-left-linear" />{back.label}</Link></div>
        </>
      )}
    </main>
  );
}
