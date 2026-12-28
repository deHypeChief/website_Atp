import { useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Icon } from "@iconify/react";
import { getCoach } from "../libs/api/api.endpoints";
import { AtpButton, Reveal } from "../components/system/system";

export default function CoachInfo() {
  const { id } = useParams();
  const { data: coach, isLoading, isError } = useQuery({ queryKey: ["coach", id], queryFn: () => getCoach(id) });
  if (isLoading) return <main className="routeState"><span>ATP COACHING</span><h1>Preparing the profile…</h1></main>;
  if (isError || !coach) return <main className="routeState"><span>ATP COACHING</span><h1>Coach not found.</h1><AtpButton to="/coaching">All coaches</AtpButton></main>;
  const has = (list) => Array.isArray(list) && list.length > 0;
  const forKids = has(coach.ageGroups) && coach.ageGroups.every((a) => /kid|teen|junior/i.test(a));
  const facts = [
    coach.experienceYears > 0 && { icon: "solar:calendar-mark-linear", text: `${coach.experienceYears} years coaching` },
    has(coach.ageGroups) && { icon: "solar:users-group-rounded-linear", text: coach.ageGroups.map((a) => a.replace(/\s*\(.*\)/, "")).join(" · ") },
    has(coach.playerLevels) && { icon: "solar:ranking-linear", text: coach.playerLevels.join(" · ") },
  ].filter(Boolean);
  // The coach's own details, grouped. Only groups with something in them are shown.
  const panels = [
    has(coach.specialties) && { title: "What they train", icon: "solar:tennis-2-linear", items: coach.specialties },
    (has(coach.playerLevels) || has(coach.ageGroups)) && { title: "Who they coach", icon: "solar:users-group-rounded-linear", items: [...(coach.ageGroups || []), ...(coach.playerLevels || [])] },
    (has(coach.certifications) || coach.experienceYears > 0) && { title: "Qualifications", icon: "solar:diploma-verified-linear", items: [...(coach.certifications || []), ...(coach.experienceYears > 0 ? [`${coach.experienceYears} years coaching`] : [])] },
    (has(coach.venues) || coach.availability) && { title: "Where and when", icon: "solar:map-point-linear", items: [...(coach.venues || []), ...(coach.availability ? [coach.availability] : [])] },
  ].filter(Boolean);

  return <main className="coachProfileV3">
    <section className="coachProfileHero">
      <div className="coachPortrait">{coach.imageUrl ? <img src={coach.imageUrl} alt={coach.coachName} /> : <span>{coach.coachName?.charAt(0)}</span>}</div>
      <Reveal>
        <p>{coach.title ? coach.title : "ATP COACH"}</p>
        <h1>{coach.coachName}</h1>
        <div className="coachRating"><Icon icon="solar:star-bold" /><strong>{coach.avgRate || "New"}</strong><span>player rating</span></div>
        {facts.length > 0 && <ul className="coachFacts">{facts.map((f) => <li key={f.text}><Icon icon={f.icon} />{f.text}</li>)}</ul>}
        <p className="coachBio">{coach.bioInfo || "A focused ATP coach committed to helping players understand their game, build reliable habits and compete with confidence."}</p>
        <div className="coachProfileActions"><AtpButton to={forKids ? "/membership/children" : "/membership/adult"}>Train with this coach</AtpButton><AtpButton to="/coaching" variant="ghost" icon="solar:arrow-left-linear">Back to coaches</AtpButton></div>
      </Reveal>
    </section>
    {panels.length > 0
      ? <section className="coachDetails pagePad"><div className="coachDetailsHead"><small>COACHING PROFILE</small><h2>How {coach.coachName?.replace(/^coach\s+/i, "").split(" ")[0]} coaches.</h2></div>
        <div className="coachDetailsGrid">{panels.map((panel) => <Reveal key={panel.title} className="coachDetailCard"><header><Icon icon={panel.icon} /><h3>{panel.title}</h3></header><ul>{panel.items.map((item) => <li key={item}><Icon icon="solar:check-circle-bold" />{item}</li>)}</ul></Reveal>)}</div>
      </section>
      : <section className="coachPromise pagePad"><div><small>COACHING FOCUS</small><h2>A session should change what you notice.</h2></div><div>{[["solar:target-linear", "Clear priorities"], ["solar:running-linear", "Court movement"], ["solar:chart-2-linear", "Measurable progress"]].map((item) => <article key={item[1]}><Icon icon={item[0]} /><h3>{item[1]}</h3></article>)}</div></section>}
  </main>;
}
