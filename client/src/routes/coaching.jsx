import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Icon } from "@iconify/react";
import { Link } from "react-router-dom";
import { getCoaches } from "../libs/api/api.endpoints";
import { getCoachApplyInfo } from "../libs/api/coach.api";
import { coachMeta } from "../libs/trainingPrice";
import { useCopy, Lines } from "../libs/hooks/use-copy";
import { AtpButton, Heading, Label, PageHero, SectionHeading, StockPhoto } from "../components/system/system";
import { STOCK } from "../libs/stock";
import heroImage from "../assets/brand/youth-training.jpg";
import "../libs/styles/training-flow-v5.css";
import "../libs/styles/training-cta-v5.css";

const START_PATH = "/membership/adult";

export default function Coaching() {
  const { data: coaches = [], isLoading } = useQuery({ queryKey: ["coachesMem"], queryFn: getCoaches });
  const { data: applyInfo } = useQuery({ queryKey: ["coachApplyInfo"], queryFn: getCoachApplyInfo, staleTime: 600000 });
  const copy = useCopy();
  const steps = [
    ["01", copy("coaching.method.stepOneTitle", "Assess"), copy("coaching.method.stepOneText", "Start with the player you are today.")],
    ["02", copy("coaching.method.stepTwoTitle", "Build"), copy("coaching.method.stepTwoText", "Train the details that unlock your game.")],
    ["03", copy("coaching.method.stepThreeTitle", "Compete"), copy("coaching.method.stepThreeText", "Turn practice into confident decisions.")],
  ];
  const startSteps = [
    [copy("coaching.start.stepOneTitle", "Pick a plan"), copy("coaching.start.stepOneText", "Choose the training plan and venue that fit you.")],
    [copy("coaching.start.stepTwoTitle", "Choose your coach"), copy("coaching.start.stepTwoText", "See only the coaches available on that plan.")],
    [copy("coaching.start.stepThreeTitle", "Pay and start"), copy("coaching.start.stepThreeText", "Pay securely online and your coach is confirmed.")],
  ];
  // On phones a slim "Start your training" bar follows the reader once the hero is gone,
  // and steps aside when the closing call to action is on screen.
  const heroEnd = useRef(null);
  const finalCta = useRef(null);
  const [showSticky, setShowSticky] = useState(false);
  useEffect(() => {
    let frame = 0;
    const check = () => {
      frame = 0;
      const pastHero = heroEnd.current ? heroEnd.current.getBoundingClientRect().top < 0 : false;
      const atFinal = finalCta.current ? finalCta.current.getBoundingClientRect().top < window.innerHeight : false;
      setShowSticky(pastHero && !atFinal);
    };
    const onScroll = () => { if (!frame) frame = requestAnimationFrame(check); };
    check();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (frame) cancelAnimationFrame(frame);
    };
  }, []);
  return <main className="editorialPage coachingV3">
    <PageHero eyebrow={copy("coaching.hero.eyebrow", "ATP coaching")} title={<Lines>{copy("coaching.hero.title", "Train with\na clear plan.")}</Lines>} text={copy("coaching.hero.text", "Find a coach who understands your level, your ambition and the work between the two.")} image={heroImage} actions={<><AtpButton to={START_PATH} className="trainCtaBig">{copy("coaching.hero.cta", "Start your training")}</AtpButton><AtpButton variant="ghost" icon="solar:arrow-down-linear" onClick={() => document.getElementById("coaches")?.scrollIntoView({ behavior: "smooth", block: "start" })} className="trainCtaGhost">{copy("coaching.hero.secondary", "Meet the coaches")}</AtpButton></>}/>
    <section className="trainStartBand" aria-labelledby="trainStartTitle">
      <div className="trainStartIntro">
        <Label>{copy("coaching.start.eyebrow", "Ready when you are")}</Label>
        <h2 id="trainStartTitle">{copy("coaching.start.title", "Start your training in 3 steps")}</h2>
      </div>
      <ol className="trainStartSteps">
        {startSteps.map((step, index) => <li key={step[0]}><span>{String(index + 1).padStart(2, "0")}</span><div><strong>{step[0]}</strong><p>{step[1]}</p></div></li>)}
      </ol>
      <AtpButton to={START_PATH} variant="lime" className="trainCtaBig">{copy("coaching.start.cta", "Start your training")}</AtpButton>
    </section>
    <div ref={heroEnd} aria-hidden="true"/>
    <section className="clubSplit coachMethod">
      <div className="clubSplitIntro clubSticky">
        <Label>{copy("coaching.method.eyebrow", "The ATP method")}</Label>
        <Heading>{copy("coaching.method.title", "Feedback you can use.")}</Heading>
        <p>{copy("coaching.method.text", "Every programme connects technique, movement and match decisions—so improvement carries from the training court into competition.")}</p>
      </div>
      <ol className="methodSteps">{steps.map((step,index)=><li key={step[0]}><span className="methodNo">{step[0]}</span><Icon icon={["solar:clipboard-check-linear","solar:tennis-2-linear","solar:cup-star-linear"][index]} aria-hidden="true"/><div><h3>{step[1]}</h3><p>{step[2]}</p></div></li>)}</ol>
    </section>
    <section className="coachRoster pagePad" id="coaches"><SectionHeading eyebrow={copy("coaching.roster.eyebrow", "Meet the team")} title={copy("coaching.roster.title", "Coaches behind the progress.")} text={copy("coaching.roster.text", "Choose a profile to learn more about their experience and coaching focus.")}/><div className="clubGrid coachGrid" data-deal="">{isLoading?[0,1,2].map(n=><div className="clubSkeleton" key={n}><i/><b/><b/></div>):coaches.map(coach=><article className="clubProduct" key={coach._id}>
        <div className="clubCard">
          <Link to={`/coaching/${coach._id}`} className="clubCardLink" aria-label={`${coach.coachName?.trim()}, view profile`}><span className="clubCardPic">{coach.imageUrl?<img src={coach.imageUrl} alt="" loading="lazy"/>:<span className="clubCardMark">{coach.coachName?.charAt(0)}</span>}</span><span className="clubCardSheen" aria-hidden="true"/></Link>
          <span className="clubCardTag"><Icon icon="solar:star-bold" aria-hidden="true"/> {coach.avgRate || "New"}</span>
          <Link to={`/coaching/${coach._id}`} className="clubCardQuick" tabIndex={-1} aria-hidden="true"><Icon icon="solar:arrow-right-up-linear"/></Link>
        </div>
        <p className="clubCardCat">{coachMeta(coach) || "All levels"}</p>
        <h3><Link to={`/coaching/${coach._id}`}>{coach.coachName?.trim()}</Link></h3>
        {coach.bioInfo&&<p className="clubCardBio">{coach.bioInfo.trim()}</p>}
      </article>)}{!isLoading&&!coaches.length&&<p className="pageState">{copy("coaching.roster.empty", "Coach profiles are being prepared.")}</p>}</div></section>
    {applyInfo?.open && <p className="coachJoinNote pagePad">{copy("coaching.join.text", "Are you a coach looking for students?")} <Link to="/coach/apply">{copy("coaching.join.cta", "Apply to coach with ATP")}</Link></p>}
    <section className="trainFinalCta clubPhotoBand" ref={finalCta}>
      <StockPhoto photo={STOCK.lyingOnCourt} className="clubBandPic"/><span className="clubBandShade" aria-hidden="true"/>
      <div>
        <Label>{copy("coaching.final.eyebrow", "Found your coach?")}</Label>
        <Heading>{copy("coaching.final.title", "Pick a plan and book your first session.")}</Heading>
        <p>{copy("coaching.final.text", "Choose a plan, pick a coach on that plan and pay securely online. You can start this week.")}</p>
      </div>
      <AtpButton to={START_PATH} variant="lime" className="trainCtaBig">{copy("coaching.final.cta", "Start your training")}</AtpButton>
    </section>
    <div className={`trainStickyCta${showSticky ? " isShown" : ""}`} aria-hidden={!showSticky}>
      <Link to={START_PATH} className="atpButton lime trainCtaBig" tabIndex={showSticky ? 0 : -1}>{copy("coaching.sticky.cta", "Start your training")}<Icon icon="solar:arrow-right-up-linear"/></Link>
    </div>
  </main>;
}
