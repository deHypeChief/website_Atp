/* eslint-disable react/prop-types */
import { Link, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Icon } from "@iconify/react";
import { getCoach, getCoaches } from "../libs/api/api.endpoints";
import { AtpButton, Heading, Label, StockPhoto } from "../components/system/system";
import { coachMeta } from "../libs/trainingPrice";
import { STOCK } from "../libs/stock";

const has = (list) => Array.isArray(list) && list.length > 0;
const firstName = (name = "") => name.trim().replace(/^coach\s+/i, "").split(" ")[0];

function OtherCoaches({ current }) {
  const { data: coaches = [] } = useQuery({ queryKey: ["coachesMem"], queryFn: getCoaches });
  const others = coaches.filter((coach) => coach._id !== current).slice(0, 4);
  if (!others.length) return null;
  return <section className="cpOthers">
    <header><Label>The coaching team</Label><h2>Other ATP coaches</h2><AtpButton to="/coaching" variant="line">All coaches</AtpButton></header>
    <div className="clubGrid" data-deal="">
      {others.map((coach) => <article className="clubProduct" key={coach._id}>
        <div className="clubCard">
          <Link to={`/coaching/${coach._id}`} className="clubCardLink" aria-label={`${coach.coachName?.trim()}, view profile`}>
            <span className="clubCardPic">{coach.imageUrl ? <img src={coach.imageUrl} alt="" loading="lazy" /> : <span className="clubCardMark">{coach.coachName?.charAt(0)}</span>}</span>
            <span className="clubCardSheen" aria-hidden="true" />
          </Link>
          <span className="clubCardTag">{coach.avgRate ? `${coach.avgRate} ★` : "ATP coach"}</span>
          <Link to={`/coaching/${coach._id}`} className="clubCardQuick" tabIndex={-1} aria-hidden="true"><Icon icon="solar:arrow-right-up-linear" /></Link>
        </div>
        <p className="clubCardCat">{coachMeta(coach) || "All levels"}</p>
        <h3><Link to={`/coaching/${coach._id}`}>{coach.coachName?.trim()}</Link></h3>
      </article>)}
    </div>
  </section>;
}

export default function CoachInfo() {
  const { id } = useParams();
  const { data: coach, isLoading, isError } = useQuery({ queryKey: ["coach", id], queryFn: () => getCoach(id) });
  if (isLoading) return <main className="coachProfileV4 cpState"><div className="cpStatePic clubSkeleton"><i /></div><div><Label>ATP coaching</Label><h1>Loading the profile…</h1></div></main>;
  if (isError || !coach) return <main className="coachProfileV4 cpState"><div><Label>ATP coaching</Label><h1>We couldn&apos;t find that coach.</h1><p>The profile may have been taken down. Every current coach is on the coaching page.</p><AtpButton to="/coaching">All coaches</AtpButton></div></main>;

  const name = coach.coachName?.trim() || "ATP coach";
  const forKids = has(coach.ageGroups) && coach.ageGroups.every((a) => /kid|teen|junior/i.test(a));
  // Spec rows, as on a product page: only the ones the coach filled in.
  const specs = [
    coach.experienceYears > 0 && ["Experience", `${coach.experienceYears} years coaching`],
    has(coach.ageGroups) && ["Ages", coach.ageGroups.map((a) => a.replace(/\s*\(.*\)/, "")).join(", ")],
    has(coach.playerLevels) && ["Levels", coach.playerLevels.join(", ")],
    has(coach.venues) && ["Courts", coach.venues.join(", ")],
    coach.availability && ["When", coach.availability],
  ].filter(Boolean);
  const panels = [
    has(coach.specialties) && { title: "What they train", icon: "solar:tennis-2-linear", items: coach.specialties },
    has(coach.certifications) && { title: "Qualifications", icon: "solar:diploma-verified-linear", items: coach.certifications },
  ].filter(Boolean);

  return <main className="coachProfileV4">
    <section className="cpTop">
      <div className="cpPhoto">
        <div className="cpPhotoFrame clubCard">
          {coach.imageUrl ? <img src={coach.imageUrl} alt={name} /> : <span className="clubCardMark">{name.charAt(0)}</span>}
          <span className="clubCardSheen" aria-hidden="true" />
        </div>
      </div>
      <div className="cpInfo">
        <Link to="/coaching" className="cpCrumb"><Icon icon="solar:arrow-left-linear" aria-hidden="true" />All coaches</Link>
        <Label>{coach.title || "ATP coach"}</Label>
        <Heading as="h1" soft={false}>{name}</Heading>
        <p className="cpRating"><Icon icon="solar:star-bold" aria-hidden="true" />{coach.avgRate ? <><strong>{coach.avgRate}</strong> average from players</> : <strong>New to ATP</strong>}</p>
        <p className="cpBio">{coach.bioInfo || "A focused ATP coach committed to helping players understand their game, build reliable habits and compete with confidence."}</p>
        {specs.length > 0 && <dl className="cpSpecs">{specs.map(([term, value]) => <div key={term}><dt>{term}</dt><dd>{value}</dd></div>)}</dl>}
        <div className="cpActions">
          <AtpButton to={forKids ? "/membership/children" : "/membership/adult"}>Train with {firstName(name) || "this coach"}</AtpButton>
          <AtpButton to="/contact" variant="line" icon="solar:chat-round-line-linear">Ask a question</AtpButton>
        </div>
        <p className="cpNote"><Icon icon="solar:info-circle-linear" aria-hidden="true" />Pick a training plan and choose {firstName(name) || "this coach"} at checkout. Sessions are booked through your player dashboard.</p>
      </div>
    </section>
    {panels.length > 0 && <section className="cpDetails clubLight">
      <div className="atpShell">
        <Label>Coaching profile</Label>
        <Heading>{`How ${firstName(name) || "they"} coaches.`}</Heading>
        <div className="cpPanels" data-deal="">{panels.map((panel) => <article key={panel.title}>
          <header><Icon icon={panel.icon} aria-hidden="true" /><h3>{panel.title}</h3></header>
          <ul>{panel.items.map((item) => <li key={item}>{item}</li>)}</ul>
        </article>)}</div>
      </div>
    </section>}
    <OtherCoaches current={coach._id} />
    <section className="pageCta clubPhotoBand">
      <StockPhoto photo={STOCK.coachAtNet} className="clubBandPic" /><span className="clubBandShade" aria-hidden="true" />
      <Label>Start training</Label>
      <Heading>Book your first session.</Heading>
      <AtpButton to={forKids ? "/membership/children" : "/membership/adult"} variant="lime">See training plans</AtpButton>
    </section>
  </main>;
}
