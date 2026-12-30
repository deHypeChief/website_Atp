import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Icon } from "@iconify/react";
import { getCoaches } from "../libs/api/api.endpoints";
import { useCopy, Lines } from "../libs/hooks/use-copy";
import { AtpButton, Heading, Label, PageHero } from "../components/system/system";
import { SHOP_URL } from "../libs/shop";
import heroImage from "../assets/about/jt-gifts-group.jpg";
import storyImage from "../assets/about/juniors-pair-net.jpg";
import scholarshipImage from "../assets/about/jt-award-girl.jpg";
import educationImage from "../assets/about/jt-books.jpg";
import kitImage from "../assets/about/jt-handout.jpg";
import confidenceImage from "../assets/about/jt-champion.jpg";
import coachingImage from "../assets/about/coach-drill.jpg";
import standsImage from "../assets/about/jt-stands.jpg";
import capImage from "../assets/about/jt-cap-girl.jpg";
import royaleImage from "../assets/about/kit-1.jpg";
import ikennaImage from "../assets/about/team-ikenna.jpg";
import rejoiceImage from "../assets/about/team-rejoice.jpg";
import samiatImage from "../assets/about/team-samiat.jpg";
import efezinoImage from "../assets/about/team-efezino.jpg";
import chukwumaImage from "../assets/about/team-chukwuma.jpg";
import "../libs/styles/about.css";

// The public version of the company profile. Replace the file in client/public to update it.
const PROFILE_PDF = "/about-atp.pdf";
const PROFILE_FACTS = "PDF · 22 pages · 8 MB";

// The people who run ATP.
const TEAM = [
  { name: "Ikenna George Ononiwu", role: "Chief Executive Officer", image: ikennaImage },
  { name: "Rejoice Beulah Samuel", role: "Chief Operations Officer", image: rejoiceImage },
  { name: "Chukwuma Prosper", role: "Chief Technology Officer", image: chukwumaImage },
  { name: "Efezino Efekimoni", role: "Creative and Brand Strategist", image: efezinoImage },
  { name: "Samiat Adeoti", role: "Social Media and Design Marketing Manager", image: samiatImage },
];

/**
 * About ATP: who we are, the ATP Junior Championship (at the front, because that is where
 * partners make the biggest difference), what the club does, the team, our coaches, and a download of
 * the full public profile. Text is editable under Admin → Website → Site content → About.
 */
export default function About() {
  const copy = useCopy();
  const { data: coaches } = useQuery({ queryKey: ["coaches-all"], queryFn: getCoaches, staleTime: 300000 });
  const team = (Array.isArray(coaches) ? coaches : []).filter((c) => c?.coachName).slice(0, 6);

  const pillars = [
    { image: scholarshipImage, alt: "A junior receiving her medal and racket", title: copy("aboutPage.pillar1.title", "Scholarships"), text: copy("aboutPage.pillar1.detail", "More than four children so far have had a full year of school fees paid, so the most promising juniors stay in school while their tennis grows.") },
    { image: educationImage, alt: "ATP Junior Championship exercise books", title: copy("aboutPage.pillar2.title", "Educational support"), text: copy("aboutPage.pillar2.detail", "School bags, notebooks, writing materials and other supplies, because champions are built in classrooms too.") },
    { image: kitImage, alt: "The ATP team with junior players at the championship", title: copy("aboutPage.pillar3.title", "Sportswear and equipment"), text: copy("aboutPage.pillar3.detail", "Tennis caps, rackets and accessories, so no child is held back by what their family can’t afford.") },
    { image: confidenceImage, alt: "A smiling junior champion with his trophy", title: copy("aboutPage.pillar4.title", "Recognition and confidence"), text: copy("aboutPage.pillar4.text", "Medals, trophies and a stage to shine. For many children it is the first time their talent is celebrated in public.") },
  ];

  const work = [
    { to: "/coaching", icon: "solar:user-speak-rounded-linear", image: coachingImage, title: "Coaching", text: "Certified coaches for adults, teens and children at every level. Pick a plan and a coach online." },
    { to: "/tournaments", icon: "solar:cup-star-linear", image: standsImage, title: "Tournaments", text: "Junior and senior tournaments with live draws, results and an honours wall for every champion." },
    { to: "/community", icon: "solar:chat-round-dots-linear", image: capImage, title: "Community", text: "The ATP clubhouse online: match notes, polls, tips from coaches and the season leaderboard." },
    { href: SHOP_URL, icon: "solar:bag-3-linear", image: royaleImage, title: "ATP ROYALE", text: "Our own clothing brand, sold alongside gear from approved sports brands in one trusted store." },
  ];

  return <main className="editorialPage aboutV4">
    <PageHero
      eyebrow={copy("aboutPage.hero.eyebrow", "About ATP")}
      title={<Lines>{copy("aboutPage.hero.title", "Opening doors\nthrough tennis.")}</Lines>}
      text={copy("aboutPage.hero.body", "Amateur Tennis Pro is a tennis club from Abuja. We coach players of every level, run junior and senior tournaments, and through the ATP Junior Championship give children scholarships, educational support, sportswear and equipment.")}
      image={heroImage}
      actions={<><AtpButton href={PROFILE_PDF} download="About-ATP.pdf" icon="solar:download-minimalistic-linear">{copy("aboutPage.hero.cta", "Read the full story")}</AtpButton><AtpButton to="/contact" variant="ghost">{copy("aboutPage.hero.cta2", "Partner with us")}</AtpButton></>}
    />

    <section className="manifestoBand">
      <Label>{copy("aboutPage.manifesto.eyebrow", "Why we exist")}</Label>
      <h2 data-lines="">{copy("aboutPage.manifesto.title", "Talent is everywhere. Opportunity is not. We are here to close the gap.").split(/(?<=\.)\s+/).map((line, index) => <span className="Ln" key={index}><span className="LnIn">{index % 2 ? <em>{line}</em> : line}</span></span>)}</h2>
    </section>

    <section className="clubStory aboutStory">
      <div className="clubStoryPic" data-parallax=""><img src={storyImage} alt="Two ATP juniors at the net with their rackets" /></div>
      <div className="clubStoryText">
        <Label>{copy("aboutPage.story.eyebrow", "Our story")}</Label>
        <Heading>{copy("aboutPage.story.title", "It started with one simple idea.")}</Heading>
        <p>{copy("aboutPage.story.body", "ATP began in Abuja in 2023 with one belief: anyone who loves tennis should have somewhere to learn, to compete and to belong. Not only members of private clubs. Anyone. It started with a single tournament for amateur players.")}</p>
        <p>{copy("aboutPage.story.textSecondary", "From that idea grew a club of players, coaches and families, a calendar of tournaments, our own clothing brand and the app that ties it all together. At the heart of it is the ATP Junior Championship.")}</p>
        <dl className="clubStoryFacts"><div><dt>{copy("aboutPage.story.badgeValue", "80+")}</dt><dd>{copy("aboutPage.story.badgeLabel", "children reached through the Junior Championship")}</dd></div></dl>
      </div>
    </section>

    <section className="aboutChampionship">
      <header>
        <Label>{copy("aboutPage.championship.eyebrow", "Our flagship")}</Label>
        <Heading>{copy("aboutPage.championship.title", "The ATP Junior Championship")}</Heading>
        <p>{copy("aboutPage.championship.body", "Far more than a tournament. Coaching, equipment and competition cost more than many families can afford, and school has to come first. The championship removes those barriers, so a child’s future in tennis depends on their ability and effort, not their circumstances. Two editions so far, the latest in August 2026, and every child who takes part goes home with something.")}</p>
      </header>
      <div className="aboutPillars">
        {pillars.map((p) => <article key={p.title}>
          <img src={p.image} alt={p.alt} loading="lazy" />
          <h3>{p.title}</h3>
          <p>{p.text}</p>
        </article>)}
      </div>
      <div className="aboutPartner">
        <div>
          <strong>{copy("aboutPage.partner.title", "Help us reach more children.")}</strong>
          <span>{copy("aboutPage.partner.body", "For the next edition we want to reach 400 children, with a budget of ₦7 million. Sponsor a child, fund a scholarship, back the edition or support education. Partners receive an impact report after every edition.")}</span>
        </div>
        <AtpButton to="/contact" variant="lime">{copy("aboutPage.partner.cta", "Partner with us")}</AtpButton>
      </div>
    </section>

    <section className="aboutWork">
      <header>
        <Label>{copy("aboutPage.work.eyebrow", "What we do")}</Label>
        <Heading>{copy("aboutPage.work.title", "One club, every part of the game.")}</Heading>
      </header>
      <div className="aboutWorkGrid">
        {work.map((w) => {
          const inner = <>
            <img src={w.image} alt="" loading="lazy" />
            <div><h3><Icon icon={w.icon} aria-hidden="true" />{w.title}</h3><p>{w.text}</p><span>Explore <Icon icon="solar:arrow-right-linear" /></span></div>
          </>;
          return w.href
            ? <a key={w.title} className="aboutWorkCard" href={w.href} target="_blank" rel="noreferrer">{inner}</a>
            : <Link key={w.title} className="aboutWorkCard" to={w.to}>{inner}</Link>;
        })}
      </div>
    </section>

    <section className="aboutTeam">
      <header>
        <Label>{copy("aboutPage.team.eyebrow", "The team")}</Label>
        <Heading>{copy("aboutPage.team.title", "The people behind ATP.")}</Heading>
        <p>{copy("aboutPage.team.text", "ATP was founded in 2023 by Ikenna George Ononiwu, a tennis enthusiast and sports entrepreneur who wanted to make the game more accessible, more competitive and better organised in Nigeria. Today a small team runs the club, its events, the store and the technology.")}</p>
      </header>
      <div className="aboutTeamGrid">
        {TEAM.map((m) => <figure key={m.name} className="aboutTeamCard">
          <img src={m.image} alt={m.name} loading="lazy" />
          <figcaption><strong>{m.name}</strong><span>{m.role}</span></figcaption>
        </figure>)}
      </div>
    </section>

    {team.length > 0 && <section className="aboutCoaches">
      <header>
        <Label>{copy("aboutPage.coaches.eyebrow", "Our coaches")}</Label>
        <Heading>{copy("aboutPage.coaches.title", "Certified, experienced, and at home with every level.")}</Heading>
      </header>
      <div className="aboutCoachRow">
        {team.map((c) => <Link key={c._id} to={`/coaching/${c._id}`} className="aboutCoach">
          {c.imageUrl ? <img src={c.imageUrl} alt="" loading="lazy" /> : <span><Icon icon="solar:user-rounded-linear" /></span>}
          <strong>{String(c.coachName).trim()}</strong>
        </Link>)}
      </div>
      <AtpButton to="/coaching" variant="ghost">{copy("aboutPage.coaches.cta", "Meet every coach")}</AtpButton>
    </section>}

    <section className="principleGrid">
      <article><Icon icon="solar:eye-linear" aria-hidden="true" /><Label>{copy("aboutPage.vision.eyebrow", "Our vision")}</Label><h2>{copy("aboutPage.vision.title", "Tennis within reach.")}</h2><p>{copy("aboutPage.vision.body", "To grow ATP into a leading African sports platform that inspires participation, discovers talent and creates opportunities through tennis.")}</p></article>
      <article><Icon icon="solar:flag-2-linear" aria-hidden="true" /><Label>{copy("aboutPage.mission.eyebrow", "Our mission")}</Label><h2>{copy("aboutPage.mission.title", "Progress with purpose.")}</h2><p>{copy("aboutPage.mission.text", "Build confident players through excellent coaching, meaningful competition and real support for the children who need it most.")}</p></article>
    </section>

    <section className="aboutDownload">
      <div className="aboutDownloadCover" aria-hidden="true"><img src={heroImage} alt="" /><span>About ATP</span></div>
      <div className="aboutDownloadText">
        <Label>{copy("aboutPage.download.eyebrow", "See the full story")}</Label>
        <Heading>{copy("aboutPage.download.title", "About ATP, in full.")}</Heading>
        <p>{copy("aboutPage.download.text", "Our story, the ATP Junior Championship and what it gives children, our coaches, how our tournaments work, the ATP community, ATP ROYALE and how to partner with us, with photographs from our courts.")}</p>
        <div className="aboutDownloadActions">
          <AtpButton href={PROFILE_PDF} download="About-ATP.pdf" icon="solar:download-minimalistic-linear">{copy("aboutPage.download.cta", "Download About ATP")}</AtpButton>
          <span>{PROFILE_FACTS}</span>
        </div>
      </div>
    </section>
  </main>;
}
