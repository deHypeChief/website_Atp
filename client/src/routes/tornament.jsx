import { useQuery } from "@tanstack/react-query";
import { Icon } from "@iconify/react";
import { Link } from "react-router-dom";
import { getHonours, getPastTournaments, getReleasedDraws, getTour } from "../libs/api/api.endpoints";
import { tourCategory, tourName, tournamentAction, upcomingTournaments } from "../libs/tournaments";
import { useCopy, Lines } from "../libs/hooks/use-copy";
import { AtpButton, Heading, Label, PageHero, Reveal, SectionHeading, StockPhoto } from "../components/system/system";
import { STOCK } from "../libs/stock";
import heroImage from "../assets/brand/pro-serve.jpg";
import winner1 from "../libs/images/imgUpdate/IMG-20241205-WA0011.jpg";
import winner2 from "../libs/images/imgUpdate/IMG-20241205-WA0012.jpg";
import winner3 from "../libs/images/imgUpdate/IMG-20241205-WA0013.jpg";
import winner4 from "../libs/images/imgUpdate/IMG-20241205-WA0014.jpg";
import winner5 from "../libs/images/imgUpdate/IMG-20241205-WA0016.jpg";
import winner6 from "../libs/images/imgUpdate/IMG-20241205-WA0017.jpg";
import winner7 from "../libs/images/imgUpdate/IMG-20241205-WA0019.jpg";
import winner8 from "../libs/images/imgUpdate/IMG-20241205-WA0020.jpg";
import winner9 from "../libs/images/imgUpdate/IMG-20241205-WA0022.jpg";
import winner10 from "../libs/images/imgUpdate/IMG-20241205-WA0023.jpg";
import winner11 from "../libs/images/imgUpdate/IMG-20241205-WA0024.jpg";
import winner12 from "../libs/images/imgUpdate/IMG-20241205-WA0025.jpg";

const formatDate = (value) => value
  ? new Date(value).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })
  : "Date to be announced";

const championArchive = [
  { year: "2023", edition: "June championship", division: "Open winners", champion: winner1, finalist: winner2 },
  { year: "2023", edition: "December championship", division: "Open winners", champion: winner3, finalist: winner4 },
  { year: "2024", edition: "Men's championship", division: "Men's open", champion: winner5, finalist: winner6 },
  { year: "2024", edition: "Junior championship", division: "Under 14", champion: winner7, finalist: winner8 },
  { year: "2024", edition: "Junior championship", division: "Under 12", champion: winner9, finalist: winner10 },
  { year: "2024", edition: "Women's championship", division: "Women's open", champion: winner11, finalist: winner12 },
];

export default function Tournament() {
  const { data: tournaments = [], isLoading } = useQuery({ queryKey: ["tTour"], queryFn: getTour });
  // Only events still to be played can be registered for.
  const upcoming = upcomingTournaments(tournaments);
  const { data: releasedDraws = [] } = useQuery({ queryKey: ["released-draws"], queryFn: getReleasedDraws, staleTime: 60000 });
  // Closed tournaments: the champion and finalist get a card in the championship archive (once
  // both photos are added in Champions); the past list below is just their draws.
  const { data: honours = [] } = useQuery({ queryKey: ["honours"], queryFn: getHonours });
  const { data: past = [] } = useQuery({ queryKey: ["past-tournaments"], queryFn: getPastTournaments });
  const archive = [
    ...honours.map(h => ({ key: h.id, year: h.year, edition: h.edition, division: h.division, champion: h.champion.photo, finalist: h.finalist.photo, championName: h.champion.name, finalistName: h.finalist.name, drawId: h.drawId })),
    ...championArchive.map(item => ({ ...item, key: `${item.year}-${item.edition}-${item.division}` })),
  ];
  const copy = useCopy();

  return <main className="editorialPage tournamentsV3">
    <PageHero eyebrow={copy("tournaments.hero.eyebrow","ATP competition")} title={<Lines>{copy("tournaments.hero.title","Put your game\non the line.")}</Lines>} text={copy("tournaments.hero.text","Organised match play for juniors and adults who want the focus, energy and growth that only competition brings.")} image={heroImage} actions={<AtpButton to="/login?redirect=%2Fu%2Ftournaments">{copy("tournaments.hero.cta","Enter a tournament")}</AtpButton>} />
    <section className="clubSplit eventCalendar">
      <div className="clubSplitIntro clubSticky"><Label>{copy("tournaments.calendar.eyebrow","Competition calendar")}</Label><Heading>{copy("tournaments.calendar.title","Your next match starts here.")}</Heading><p>{copy("tournaments.calendar.text","Choose an event that fits your level. ATP members can register from their player dashboard.")}</p></div>
      <div className="eventList">
        {isLoading ? <p className="pageState">Loading tournaments…</p> : upcoming.slice(0, 6).map((event, index) => { const action = tournamentAction(event, releasedDraws); return <Reveal key={event._id || index}><article className={action.live ? "isLive" : undefined}><span>{String(index + 1).padStart(2, "0")}</span><div><small>{action.live ? <><i className="liveDot" />Live now</> : tourCategory(event)}</small><h2>{tourName(event)}</h2></div><p><Icon icon="solar:calendar-linear" />{formatDate(event.startDate || event.date)}</p><p><Icon icon="solar:map-point-linear" />{event.location || "ATP court"}</p><AtpButton to={action.to} variant="ghost">{action.label}</AtpButton></article></Reveal>; })}
        {!isLoading && !upcoming.length && <div className="pageState">{copy("tournaments.calendar.empty","No tournament on right now.")}</div>}
      </div>
    </section>
    <section className="championWall atpShell">
      <SectionHeading light eyebrow={copy("tournaments.archive.eyebrow","Championship archive")} title={copy("tournaments.archive.title","Earned on court.")} text={copy("tournaments.archive.text","Every draw leaves a record. Meet the champions and finalists who raised the standard.")} />
      <div className="championArchive">
        {archive.map((item, index) => <Reveal key={item.key} delay={(index % 3) * 70}>
          <article className="championArchiveCard">
            <header><span>{item.year}</span><div><small>{item.edition}</small><h3>{item.division}</h3></div></header>
            <div className="championPair">
              <figure className="championGold"><img src={item.champion} alt={item.championName ? `${item.championName}, ${item.year} ${item.division} champion` : `${item.year} ${item.division} champion`} /><figcaption><b>Champion</b><span>Gold</span></figcaption></figure>
              <figure className="championSilver"><img src={item.finalist} alt={item.finalistName ? `${item.finalistName}, ${item.year} ${item.division} finalist` : `${item.year} ${item.division} finalist`} /><figcaption><b>Finalist</b><span>Silver</span></figcaption></figure>
            </div>
            {item.drawId
              ? <footer><Link className="championDrawLink" to={`/draw/${item.drawId}`}><span>View the draw</span><Icon icon="solar:arrow-right-linear" /></Link></footer>
              : <footer><span>ATP honours</span><Icon icon="solar:medal-ribbons-star-linear" /></footer>}
          </article>
        </Reveal>)}
      </div>
    </section>
    {past.length > 0 && <section className="clubSplit eventCalendar pastTournaments">
      <div className="clubSplitIntro clubSticky"><Label>{copy("tournaments.pastDraws.eyebrow","Past tournament draws")}</Label><Heading>{copy("tournaments.pastDraws.title","Every draw, round by round.")}</Heading><p>{copy("tournaments.pastDraws.text","See how each tournament unfolded, from the first round to the final. Champions and finalists are in the championship archive.")}</p></div>
      <div className="eventList">
        {past.map((event, index) => <Reveal key={event.id}><article><span>{String(index + 1).padStart(2, "0")}</span><div><small>{tourCategory(event)}</small><h2>{event.name}</h2></div><p><Icon icon="solar:calendar-linear" />{formatDate(event.date)}</p><p><Icon icon="solar:map-point-linear" />{event.location || "ATP court"}</p><AtpButton to={`/draw/${event.id}`} variant="ghost">View draw</AtpButton></article></Reveal>)}
      </div>
    </section>}
    <section className="registrationSteps clubPhotoBand"><StockPhoto photo={STOCK.racketsAtNet} className="clubBandPic"/><span className="clubBandShade" aria-hidden="true"/><div className="atpShell"><SectionHeading eyebrow={copy("tournaments.entry.eyebrow","How to enter")} title={copy("tournaments.entry.title","Four steps to match day.")} /><div>{[["01", copy("tournaments.entry.stepOne","Create your account")], ["02", copy("tournaments.entry.stepTwo","Choose membership")], ["03", copy("tournaments.entry.stepThree","Book your tournament")], ["04", copy("tournaments.entry.stepFour","Show up ready")]].map((step) => <article key={step[0]}><span>{step[0]}</span><h3>{step[1]}</h3></article>)}</div></div></section>
  </main>;
}
