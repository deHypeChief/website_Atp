/* eslint-disable react/prop-types */
import { Fragment, useEffect, useLayoutEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { Icon } from "@iconify/react";
import { getCoaches, getNews, getReleasedDraws, getTour, subscribeNewsletter } from "../libs/api/api.endpoints";
import { coachMeta } from "../libs/trainingPrice";
import { BallMark } from "../components/system/club-chrome";
import { useCopy } from "../libs/hooks/use-copy";
import { AtpButton, Heading, Label, Reveal, ScoreTape, SectionHeading, StockPhoto } from "../components/system/system";
import { STOCK } from "../libs/stock";
import { titleLines } from "../libs/title-lines";
import { ScrollTrigger, bigScreen, gsap, reducedMotion } from "../libs/motion";
import heroImage from "../assets/brand/hero-pro-player.jpg";
import serveImage from "../assets/brand/pro-serve.jpg";
import youthImage from "../assets/brand/youth-training.jpg";
import communityImage from "../assets/brand/club-community.jpg";
import clubhousePreview from "../assets/product/clubhouse-preview.jpg";
import StorePromo from "../components/store-promo/store-promo";
import { usePerks } from "../libs/hooks/use-perks";
import { tourCategory, tourDate, tourFee, tourName, tournamentAction, upcomingTournaments } from "../libs/tournaments";
import { DURATION_SUFFIX, FREE_PLAN_INCLUDED, billingCheckoutPath, isSignedIn, membershipPayload, perkIncluded } from "../libs/membership-plans";
import kit1 from "../assets/slides/kit-1.jpg";
import kit2 from "../assets/slides/kit-2.jpg";
import kit3 from "../assets/slides/kit-3.jpg";
import kit4 from "../assets/slides/kit-4.jpg";
import kit5 from "../assets/slides/kit-5.jpg";
import kit6 from "../assets/slides/kit-6.jpg";
import storyImage from "../assets/about/jt-stands.jpg";
import "../libs/styles/home-club.css";

// The hero's photo pairs: the left frame and the right frame of each slide.
const HERO_SLIDES=[[heroImage,serveImage],[STOCK.racketFace.src,kit4],[youthImage,STOCK.claySetUp.src],[kit3,STOCK.courtSide.src]];
const youthShots=[kit1,STOCK.juniorsBench.src,kit2,kit6,kit5,STOCK.courtRest.src];
const TICKER=["Train","Compete","Belong","Abuja"];

// Served from the Cloudflare R2 bucket rather than client/public, so it is not copied into
// every build or held in git history. Spaces and brackets in the object key are encoded.
const FEATURE_VIDEO = "https://pub-461b8fda01464aa68816f519aa0a1fbd.r2.dev/ATP%20outfits%20%281%29.mp4";

/**
 * The looping clip behind the coaching feature.
 *
 * It is decoration, so it stays muted and carries the still as its poster: the file is large
 * and the poster is what fills the panel until enough of it has arrived. Readers who asked
 * their system for reduced motion keep that still instead of the loop.
 */
function FeatureVideo(){
  const [motionOk,setMotionOk]=useState(true);

  useEffect(()=>{
    const query=window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync=()=>setMotionOk(!query.matches);
    sync();
    query.addEventListener("change",sync);
    return()=>query.removeEventListener("change",sync);
  },[]);

  if(!motionOk)return <img src={serveImage} alt="Professional player serving on a blue tennis court"/>;

  return <video
    src={FEATURE_VIDEO}
    poster={serveImage}
    autoPlay
    muted
    loop
    playsInline
    preload="metadata"
    aria-label="Coaching session on an ATP court"
  />;
}

// Copy for these cards is admin-editable, so they are built per render from the copy store.
const buildPrograms=copy=>[
  {image:serveImage,eyebrow:copy("home.programs.performance.eyebrow","Performance track"),title:copy("home.programs.performance.title","Train with intent"),text:copy("home.programs.performance.text","Structured sessions for players ready to build technique, movement and match confidence."),to:"/coaching"},
  {image:youthImage,eyebrow:copy("home.programs.junior.eyebrow","Junior pathway"),title:copy("home.programs.junior.title","Start them strong"),text:copy("home.programs.junior.text","Age-aware coaching that makes every lesson active, safe and genuinely fun."),to:"/membership/children"},
  {image:communityImage,eyebrow:copy("home.programs.clubhouse.eyebrow","The clubhouse"),title:copy("home.programs.clubhouse.title","Find your people"),text:copy("home.programs.clubhouse.text","Talk tennis, challenge your instincts and stay connected beyond the final point."),to:"/community"},
];
const money=value=>`₦${Number(value||0).toLocaleString()}`;

/**
 * Where a membership card sends someone.
 *
 * A paid tier opens the billing page with its payment summary already up; the free tier
 * has nothing to charge for, so it just opens an account.
 */
const membershipHref=plan=>{
  if(!plan.duration)return isSignedIn()?"/u":"/signup";
  return billingCheckoutPath(membershipPayload(plan));
};

/* ---------- Hero ---------- */

/** A tennis ball drawn in line, for the turning badge. */
const Ball=()=><svg className="clubBadgeBall" viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="18" fill="none" stroke="currentColor" strokeWidth="1.6"/><path d="M6 9c7 4 9 18 2 25M34 9c-7 4-9 18-2 25" fill="none" stroke="currentColor" strokeWidth="1.6"/></svg>;

/**
 * Two photos per slide, each behind a slanted cut, wiping in from the sides like the shop's
 * opening. The slides move on by themselves unless the reader asked for less motion.
 */
function HomeHero({copy}){
  const [index,setIndex]=useState(0);
  const [last,setLast]=useState(null);
  const go=next=>{setLast(index);setIndex(next)};
  useEffect(()=>{
    if(reducedMotion())return undefined;
    const id=setTimeout(()=>{setLast(index);setIndex((index+1)%HERO_SLIDES.length)},6500);
    return()=>clearTimeout(id);
  },[index]);
  const title=titleLines(copy("home.hero.title","Own the court.\nBuild your game."));
  return <section className="clubHero" aria-label="Amateur Tennis Pro">
    <div className="clubHeroMedia" aria-hidden="true">
      {HERO_SLIDES.map(([left,right],n)=><div key={n} className={`clubHeroSlide ${n===index?"on":n===last?"was":""}`}>
        <div className="clubHeroHalf L"><img src={left} alt="" loading={n===0?"eager":"lazy"}/></div>
        <div className="clubHeroHalf R"><img src={right} alt="" loading={n===0?"eager":"lazy"}/></div>
      </div>)}
    </div>
    <span className="clubHeroShade" aria-hidden="true"/>
    <div className="clubHeroText">
      <Label>{copy("home.hero.eyebrow","Amateur Tennis Pro, Abuja")}</Label>
      <h1 className="clubHeroTitle">{title.map((line,n)=><span className="Ln" key={n}><span className={`LnIn ${n===title.length-1&&title.length>1?"clubMetal":""}`}>{line}</span></span>)}</h1>
      <p className="clubHeroSub">{copy("home.hero.text","Training, competition and a tennis community built for every level of ambition.")}</p>
      <div className="clubHeroCtas"><AtpButton to="/signup" variant="lime">{copy("home.hero.primaryCta","Join the club")}</AtpButton><AtpButton to="/coaching" variant="ghost">{copy("home.hero.secondaryCta","Find training")}</AtpButton></div>
    </div>
    <div className="clubHeroDots">{HERO_SLIDES.map((_,n)=><button key={n} type="button" aria-label={`Show photo ${n+1}`} aria-current={n===index?"true":undefined} onClick={()=>go(n)}>{String(n+1).padStart(2,"0")}</button>)}</div>
    <a className="clubHeroScroll" href="#club-intro"><span><Icon icon="solar:arrow-down-linear" aria-hidden="true"/></span>Scroll to explore</a>
    <div className="clubBadge" aria-hidden="true">
      <svg viewBox="0 0 132 132"><defs><path id="clubBadgeRing" d="M66 66m-52 0a52 52 0 1 1 104 0a52 52 0 1 1-104 0"/></defs><text><textPath href="#clubBadgeRing" textLength="318" lengthAdjust="spacing">Amateur Tennis Pro • Abuja •</textPath></text></svg>
      <Ball/>
    </div>
  </section>;
}

/** Club words running across the page; the strip leans with the speed you scroll at. */
function Ticker(){
  return <section className="clubTicker" aria-label="Train, compete, belong">
    <div className="clubTickerLean"><div className="clubTickerTrack">{[0,1].map(round=><div className="clubTickerRow" key={round} aria-hidden={round===1?"true":undefined}>{TICKER.map((word,n)=><Fragment key={word}><span className={n%2?"Outline":""}>{word}</span><i className="clubTickerMark"/></Fragment>)}</div>)}</div></div>
  </section>;
}

/* ---------- Tournaments ---------- */
const DAY=86400000;

function HomeTournaments({tournaments,copy}){
  const upcoming=upcomingTournaments(tournaments);
  const {data:releasedDraws=[]}=useQuery({queryKey:["released-draws"],queryFn:getReleasedDraws,staleTime:60000});
  const [next,...later]=upcoming;
  const nextAction=next?tournamentAction(next,releasedDraws):null;
  const date=tourDate(next);
  const fee=next&&tourFee(next.price);
  const days=date?Math.ceil((date.getTime()-Date.now())/DAY):null;
  const countdown=days===null?"":nextAction?.live?copy("home.tournaments.live","Live now"):days<=0?copy("home.tournaments.today","Today"):days===1?copy("home.tournaments.tomorrow","Tomorrow"):`${days} ${copy("home.tournaments.daysToGo","days to go")}`;
  return <section className="clubSplit homeTournaments" id="tournaments">
    <div className="clubSplitIntro clubSticky">
      <Label>{copy("home.tournaments.eyebrow","Competition calendar")}</Label>
      <Heading>{copy("home.tournaments.title","Put your game in play.")}</Heading>
      <p>{copy("home.tournaments.text","Club tournaments turn training into match experience—competitive, organised and open to ATP players.")}</p>
      <AtpButton to="/tournaments" variant="ghost">{copy("home.tournaments.cta","All tournaments")}</AtpButton>
    </div>
    <div className="homeTourList">
      {next?<Reveal className="tourFeature">
        <div className="tourFeatureArt">
          {next.tournamentImgURL?<img src={next.tournamentImgURL} alt={`${tourName(next)} flyer`}/>:<span aria-hidden="true">ATP</span>}
          {countdown&&<b>{countdown}</b>}
        </div>
        <div className="tourFeatureBody">
          <small>{nextAction?.live?copy("home.tournaments.liveLabel","Happening now"):copy("home.tournaments.nextLabel","Next tournament")}, {tourCategory(next)}</small>
          <h3>{tourName(next)}</h3>
          <dl className="tourFacts">
            <div><dt><Icon icon="solar:calendar-linear"/>{copy("home.tournaments.dateLabel","Date")}</dt><dd>{date?date.toLocaleDateString(undefined,{weekday:"short",day:"numeric",month:"long",year:"numeric"}):copy("home.tournaments.dateTba","Date to be announced")}</dd></div>
            {next.time&&<div><dt><Icon icon="solar:clock-circle-linear"/>{copy("home.tournaments.timeLabel","Time")}</dt><dd>{next.time}</dd></div>}
            {next.location&&<div className="tourVenue"><dt><Icon icon="solar:map-point-linear"/>{copy("home.tournaments.venueLabel","Venue")}</dt><dd>{next.location}</dd></div>}
            {fee&&<div><dt><Icon icon="solar:ticket-linear"/>{copy("home.tournaments.feeLabel","Entry fee")}</dt><dd>{fee}</dd></div>}
          </dl>
          <div className="tourFeatureActions">
            <AtpButton to={nextAction.to} variant="lime">{nextAction.label==="View draw"?copy("home.tournaments.viewDraw","View the draw"):copy("home.tournaments.register","Register now")}</AtpButton>
            <AtpButton to="/tournaments" variant="ghost" icon="solar:arrow-right-linear">{copy("home.tournaments.details","Tournament details")}</AtpButton>
          </div>
        </div>
      </Reveal>:<div className="atpEmpty">{copy("home.tournaments.empty","No tournament on right now.")}</div>}
      {later.length>0&&<div className="tournamentRows">{later.slice(0,3).map((item,index)=>{const d=tourDate(item);return <Link key={item._id||index} className="tournamentRow" to={tournamentAction(item,releasedDraws).to}><div><small>{tourCategory(item)}{item.location?`, ${item.location}`:""}</small><h3>{tourName(item)}</h3></div><time>{d?d.toLocaleDateString(undefined,{month:"short",day:"numeric"}):copy("home.tournaments.dateTbaShort","Date TBA")}</time><Icon icon="solar:arrow-right-up-linear"/></Link>})}</div>}
    </div>
  </section>;
}

/* ---------- Membership ---------- */
const BILLING_MONTHS={monthly:1,quarterly:3,yearly:12};
const BILLING_LABEL={monthly:"Monthly",quarterly:"Quarterly",yearly:"Yearly"};

/**
 * Free vs Premium, with the billing period as a switch. The four tiers in MEMBERSHIP_PLANS
 * share one benefit list, so it is shown once instead of four near-identical columns.
 */
function HomeMembership({copy}){
  const {plans:tiers}=usePerks();
  const free=tiers.find(plan=>!plan.duration);
  const paid=tiers.filter(plan=>plan.duration);
  const monthly=paid.find(plan=>plan.duration==="monthly");
  const [period,setPeriod]=useState(paid.some(plan=>plan.duration==="quarterly")?"quarterly":paid[0]?.duration);
  const plan=paid.find(item=>item.duration===period)||paid[0];
  if(!free||!plan)return null;
  const months=BILLING_MONTHS[plan.duration]||1;
  const saving=monthly&&months>1?Math.round((1-plan.priceNGN/(monthly.priceNGN*months))*100):0;
  const perMonth=months>1?Math.round(plan.priceNGN/months):0;
  const freePerks=free.content.filter((_,index)=>perkIncluded(free,index));
  const premiumPerks=plan.content.slice(FREE_PLAN_INCLUDED).filter((perk,offset)=>perkIncluded(plan,offset+FREE_PLAN_INCLUDED));
  const missing=plan.content.slice(FREE_PLAN_INCLUDED).filter((perk,offset)=>!perkIncluded(plan,offset+FREE_PLAN_INCLUDED)).map(perk=>perk.replace(/^No\s+/,""));
  return <section className="homeMembership"><div className="atpShell">
    <SectionHeading light eyebrow={copy("home.membership.eyebrow","Membership")} title={copy("home.membership.title","Choose how you play.")} text={copy("home.membership.text","Start free. Move up when you want more training, access and club benefits.")}/>
    <div className="memberCompare">
      <Reveal className="memberTier">
        <small>{copy("home.membership.freeLabel","Start here")}</small>
        <h3>{free.title}</h3>
        <div className="memberPrice"><strong>{copy("home.membership.freePrice","₦0")}</strong><span>{copy("home.membership.freeNote","forever")}</span></div>
        <ul className="memberPerks">{freePerks.map(perk=><li key={perk}><Icon icon="solar:check-circle-bold"/>{perk}</li>)}</ul>
        <AtpButton to={membershipHref(free)} variant="ghost">{copy("home.membership.freeCta","Create free account")}</AtpButton>
      </Reveal>
      <Reveal className="memberTier isPremium" delay={80}>
        <div className="memberTierHead">
          <div><small>{copy("home.membership.premiumLabel","Premium membership")}</small><h3>{copy("home.membership.premiumTitle","Premium")}</h3></div>
          <div className="memberPeriods" role="radiogroup" aria-label={copy("home.membership.periodLabel","Billing period")}>
            {paid.map(item=><button key={item.duration} type="button" role="radio" aria-checked={item.duration===plan.duration} className={item.duration===plan.duration?"isActive":""} onClick={()=>setPeriod(item.duration)}>{BILLING_LABEL[item.duration]||item.title}</button>)}
          </div>
        </div>
        <div className="memberPrice"><strong>{money(plan.priceNGN)}</strong><span>{DURATION_SUFFIX[plan.duration]}</span>{saving>0&&<em>{copy("home.membership.save","Save")} {saving}%</em>}</div>
        {perMonth>0&&<p className="memberPerMonth">≈ {money(perMonth)} {copy("home.membership.perMonth","a month")}</p>}
        <p className="memberEverything">{copy("home.membership.everything","Everything in Free, plus:")}</p>
        <ul className="memberPerks">{premiumPerks.map(perk=><li key={perk}><Icon icon="solar:check-circle-bold"/>{perk}</li>)}</ul>
        {missing.length>0&&<p className="memberNote">{copy("home.membership.monthlyNote","Not on monthly:")} {missing.join(", ")}. {copy("home.membership.monthlyHint","Choose quarterly or yearly to include it.")}</p>}
        <AtpButton to={membershipHref(plan)} variant="lime">{copy("home.membership.premiumCta","Choose Premium")} {BILLING_LABEL[plan.duration]?.toLowerCase()}</AtpButton>
      </Reveal>
    </div>
  </div></section>;
}

/**
 * The home page's own motion, as on the shop: the hero comes in after the opening shot, the
 * camera pulls back as you leave it, the coaching film swings into frame, the junior photos
 * drift sideways and the ball window opens up.
 */
function useHomeMotion(){
  useLayoutEffect(()=>{
    if(reducedMotion())return undefined;
    let play=null;
    const ctx=gsap.context(()=>{
      const intro=gsap.timeline({paused:true,defaults:{ease:"power4.out"}})
        .from(".clubHeroMedia",{scale:1.12,opacity:0,duration:1.6,ease:"power2.out"})
        .from(".clubHeroTitle .LnIn",{yPercent:118,rotateX:-55,opacity:0,duration:1.15,stagger:.1},.25)
        .from(".clubHeroText .clubLabel, .clubHeroSub, .clubHeroCtas",{y:26,opacity:0,duration:.9,stagger:.08,ease:"power3.out"},.55)
        .from(".clubBadge",{scale:.4,rotate:-120,opacity:0,duration:1.2,ease:"back.out(1.4)"},.6)
        .from(".clubHeroDots button, .clubHeroScroll",{x:16,opacity:0,duration:.6,stagger:.05,ease:"power3.out"},.8);
      play=()=>intro.play();
      if(document.querySelector(".clubIntro"))window.addEventListener("atp:intro-done",play,{once:true});
      else play();

      // The word strip leans with the speed of the scroll.
      const lean=gsap.quickTo(".clubTickerLean","skewX",{duration:.5,ease:"power3.out"});
      ScrollTrigger.create({trigger:".clubTicker",start:"top bottom",end:"bottom top",onUpdate:self=>lean(gsap.utils.clamp(-12,12,self.getVelocity()/-260)),onLeave:()=>lean(0),onLeaveBack:()=>lean(0)});

      if(!bigScreen())return;
      // Hero: the camera pulls back and tips away as you leave the first screen.
      gsap.to(".clubHeroMedia",{scale:.86,rotateX:7,yPercent:-3,transformPerspective:1600,transformOrigin:"50% 100%",ease:"none",scrollTrigger:{trigger:".clubHero",start:"top top",end:"bottom top",scrub:true}});
      gsap.to(".clubHeroText",{yPercent:-22,opacity:.15,ease:"none",scrollTrigger:{trigger:".clubHero",start:"30% top",end:"bottom top",scrub:true}});
      // Coaching: the section holds while the film swings out of depth to the full frame.
      gsap.timeline({scrollTrigger:{trigger:".clubStory",start:"top top",end:"+=90%",pin:true,scrub:true,anticipatePin:1}})
        .fromTo(".clubStoryFrame",{scale:.72,rotateX:12,rotate:-4,transformPerspective:1400,clipPath:"inset(8% 10% 8% 10%)"},{scale:1,rotateX:0,rotate:0,clipPath:"inset(0% 0% 0% 0%)",ease:"none"},0)
        .fromTo(".clubStoryFrame video, .clubStoryFrame img",{scale:1.3},{scale:1.02,ease:"none"},0);
      // Juniors: the rail drifts sideways and the photos bob against each other.
      const track=document.querySelector(".clubLookTrack");
      if(track)gsap.to(track,{x:()=>-Math.max(0,track.scrollWidth-window.innerWidth+64),ease:"none",scrollTrigger:{trigger:".clubLooks",start:"top 80%",end:"bottom top",scrub:true,invalidateOnRefresh:true}});
      document.querySelectorAll(".clubShot").forEach((shot,i)=>gsap.fromTo(shot,{yPercent:0},{yPercent:i%2?7:-7,ease:"none",scrollTrigger:{trigger:".clubLooks",start:"top bottom",end:"bottom top",scrub:true}}));
      // The ball window opens up as it comes into view.
      gsap.timeline({scrollTrigger:{trigger:".clubJoin",start:"top 85%",end:"center 45%",scrub:true}})
        .fromTo(".clubJoinWindow",{scale:.55,rotate:-30},{scale:1,rotate:0,ease:"none"},0);
    });
    const settle=setTimeout(()=>ScrollTrigger.refresh(),900);
    return()=>{clearTimeout(settle);if(play)window.removeEventListener("atp:intro-done",play);ctx.revert()};
  },[]);
}

/**
 * Coaches, set like the shop's product cards: a photo in a clipped frame with a light edge,
 * a round button in the corner, then who they coach and their name.
 */
function HomeCoaches({copy}){
  const {data:coaches=[],isLoading}=useQuery({queryKey:["coachesMem"],queryFn:getCoaches});
  return <section className="clubSplit homeCoaches">
    <div className="clubSplitIntro clubSticky">
      <Label>{copy("home.coaches.eyebrow","The coaching team")}</Label>
      <Heading>{copy("home.coaches.title","Meet\nyour coach.")}</Heading>
      <p>{copy("home.coaches.text","Coaches who meet you at your level and build every session around where you want to go.")}</p>
      <AtpButton to="/coaching" variant="ghost">{copy("home.coaches.cta","All coaches")}</AtpButton>
    </div>
    <div className="clubGrid" data-deal="">
      {isLoading?[0,1,2].map(n=><div className="clubSkeleton" key={n}><i/><b/><b/></div>):coaches.slice(0,6).map(coach=><article className="clubProduct" key={coach._id}>
        <div className="clubCard">
          <Link to={`/coaching/${coach._id}`} className="clubCardLink" aria-label={`${coach.coachName?.trim()}, view profile`}>
            <span className="clubCardPic">{coach.imageUrl?<img src={coach.imageUrl} alt="" loading="lazy"/>:<span className="clubCardMark">{coach.coachName?.charAt(0)}</span>}</span>
            <span className="clubCardSheen" aria-hidden="true"/>
          </Link>
          <span className="clubCardTag">{coach.avgRate?`${coach.avgRate} ★`:"ATP coach"}</span>
          <Link to={`/coaching/${coach._id}`} className="clubCardQuick" tabIndex={-1} aria-hidden="true"><Icon icon="solar:arrow-right-up-linear"/></Link>
        </div>
        <p className="clubCardCat">{coachMeta(coach)||"All levels"}</p>
        <h3><Link to={`/coaching/${coach._id}`}>{coach.coachName?.trim()}</Link></h3>
      </article>)}
    </div>
  </section>;
}

export default function Home(){
 const [message,setMessage]=useState("");
 const {data:tournaments=[]}=useQuery({queryKey:["indexTour"],queryFn:getTour});
 const {data:news=[]}=useQuery({queryKey:["news"],queryFn:getNews});
 // useCopy runs the same "site-content" query, so the page copy arrives with one request.
 const copy=useCopy();
 const programs=buildPrograms(copy);
 useHomeMotion();
 const subscribe=async e=>{e.preventDefault();try{const result=await subscribeNewsletter(e.currentTarget.email.value);setMessage(result.message)}catch(error){setMessage(error.message)}};
 return <main className="clubHome">
  <HomeHero copy={copy}/>
  <Ticker/>
  <ScoreTape items={[{icon:"solar:users-group-rounded-linear",value:copy("home.stats.players.value","500+"),label:copy("home.stats.players.label","active players")},{icon:"solar:medal-ribbons-star-linear",value:copy("home.stats.coaches.value","20+"),label:copy("home.stats.coaches.label","ATP coaches")},{icon:"solar:cup-star-linear",value:copy("home.stats.events.value","12"),label:copy("home.stats.events.label","annual events")},{icon:"solar:map-point-wave-linear",value:copy("home.stats.home.value","Abuja"),label:copy("home.stats.home.label","home court")}]}/>

  <section className="clubSplit homePrograms" id="club-intro">
   <div className="clubSplitIntro">
    <Label>{copy("home.intro.eyebrow","Built around the player")}</Label>
    <Heading>{copy("home.intro.title","More than a place to hit balls.")}</Heading>
    <p>{copy("home.intro.text","ATP combines structured training, real competition and a welcoming club culture so every player has a clear next step.")}</p>
    <AtpButton to="/about" variant="ghost">{copy("home.intro.cta","Meet ATP")}</AtpButton>
   </div>
   <div className="clubPanels" data-deal="">{programs.map(program=><Link key={program.title} className="clubPanel" to={program.to}>
    <span className="clubPanelPic"><img src={program.image} alt="" loading="lazy"/></span>
    <span className="clubPanelText"><small>{program.eyebrow}</small><strong>{program.title}</strong><span>{program.text}</span><em>Explore<Icon icon="solar:arrow-right-up-linear" aria-hidden="true"/></em></span>
   </Link>)}
    <Link className="clubPanel homeStory" to="/about">
     <span className="clubPanelPic"><img src={storyImage} alt="" loading="lazy"/></span>
     <span className="clubPanelText"><small>{copy("home.programs.about.eyebrow","Our story")}</small><strong>{copy("home.programs.about.title","Opening doors through tennis")}</strong><span>{copy("home.programs.about.text","How ATP began, and how the ATP Junior Championship gives children scholarships, educational support and kit.")}</span><em>Explore<Icon icon="solar:arrow-right-up-linear" aria-hidden="true"/></em></span>
    </Link>
   </div>
  </section>

  <HomeCoaches copy={copy}/>

  <HomeTournaments tournaments={tournaments} copy={copy}/>

  <section className="clubStory">
   <div className="clubStoryPic"><div className="clubStoryFrame"><FeatureVideo/></div></div>
   <div className="clubStoryText">
    <Label>{copy("home.feature.eyebrow","Play with a plan")}</Label>
    <Heading>{copy("home.feature.title","A better game starts with better feedback.")}</Heading>
    <p>{copy("home.feature.text","Work with coaches who meet you at your level, then build every session around where you want to go.")}</p>
    <dl className="clubStoryFacts"><div><dt>{copy("home.feature.metricOneValue","1:1")}</dt><dd>{copy("home.feature.metricOneLabel","Personal coaching")}</dd></div><div><dt>{copy("home.feature.metricTwoValue","All")}</dt><dd>{copy("home.feature.metricTwoLabel","Skill levels")}</dd></div></dl>
    <AtpButton to="/coaching" variant="navy">{copy("home.feature.cta","Explore coaching")}</AtpButton>
   </div>
  </section>

  <HomeMembership copy={copy}/>

  <section className="clubLooks">
   <div className="clubLooksHead">
    <div><Label>{copy("home.youth.eyebrow","Junior tennis")}</Label><Heading>{copy("home.youth.title","Confidence starts here.")}</Heading></div>
    <p>{copy("home.youth.text","Our junior pathway gives young players the coaching, movement skills and encouragement to enjoy the game for life.")}</p>
    <AtpButton to="/vault" variant="ghost">{copy("home.youth.cta","Open the picture vault")}</AtpButton>
   </div>
   <div className="clubLookRail"><div className="clubLookTrack">
    <div className="clubLookNote"><strong>{copy("home.youth.badgeValue","8–17")}</strong><span>{copy("home.youth.badgeLabel","Age-aware development")}</span></div>
    {youthShots.map((shot,n)=><Link key={shot} className={`clubShot S${n%4}`} to="/vault" aria-label={n===0?"Open the picture vault":undefined} tabIndex={n===0?undefined:-1}><img src={shot} alt="" loading="lazy"/></Link>)}
   </div></div>
  </section>

  <section className="homeCommunity">
   <div className="communityCopy">
    <Label>{copy("home.community.eyebrow","The ATP clubhouse")}</Label>
    <Heading>{copy("home.community.title","Tennis is better\nwith people.")}</Heading>
    <p>{copy("home.community.text","Join the conversation, answer the weekly challenge and keep the match going.")}</p>
    <AtpButton to="/community" variant="navy">{copy("home.community.cta","Enter community")}</AtpButton>
   </div>
   {/* A real capture of the clubhouse, so the section shows the product rather than describing it. */}
   <Reveal className="communityPreview" delay={140}><figure><span className="communityPreviewBar"><i/><i/><i/><small>atp / community</small></span><img src={clubhousePreview} alt="The ATP clubhouse feed showing member polls, discussions and club activity" loading="lazy"/></figure><span className="communityPreviewTag">{copy("home.community.previewTag","Live in the clubhouse")}</span></Reveal>
  </section>

  {news.length>0&&<section className="homeStories atpShell"><SectionHeading eyebrow={copy("home.stories.eyebrow","Courtside notes")} title={copy("home.stories.title","Fresh from the baseline.")} action={<AtpButton to="/news" variant="ghost">{copy("home.stories.cta","All stories")}</AtpButton>}/><div className="storyGrid" data-deal="">{news.slice(0,3).map(story=><Link key={story._id} to={`/news/${story.slug}`} className="storyCard"><div className="clubCard"><span className="clubCardPic">{story.imageUrl?<img src={story.imageUrl} alt="" loading="lazy"/>:<span className="clubCardMark">ATP</span>}</span><span className="clubCardSheen" aria-hidden="true"/><span className="clubCardTag">{story.category||"Courtside"}</span></div><h3>{story.title}</h3><p>{story.excerpt}</p></Link>)}</div></section>}

  <StorePromo placement="landing" />

  <section className="clubJoin">
   <div className="clubJoinWindow" aria-hidden="true">
    <div className="clubJoinPic"><StockPhoto photo={STOCK.racketFace} sizes="(max-width: 960px) 80vw, 40vw"/></div>
    <BallMark className="clubJoinSeams"/>
   </div>
   <div className="clubJoinText">
    <Label>{copy("home.join.eyebrow","The club")}</Label>
    <Heading>{copy("home.join.title","Join\nthe club.")}</Heading>
    <p>{copy("home.join.text","A free account gets you the dashboard, tournament entry and the clubhouse. Premium adds training discounts and early entry.")}</p>
    <div className="clubJoinCtas"><AtpButton to="/signup" variant="lime">{copy("home.join.cta","Create your account")}</AtpButton><AtpButton to="/membership/adult" variant="ghost">{copy("home.join.secondary","See membership")}</AtpButton></div>
    <div className="clubJoinNews">
     <form onSubmit={subscribe}><label htmlFor="home-email">{copy("home.newsletter.label","Tournament news, training notes and club updates.")}</label><div><input id="home-email" name="email" type="email" placeholder="Your email address" autoComplete="email" required/><button type="submit" aria-label="Subscribe"><Icon icon="solar:arrow-right-linear" aria-hidden="true"/></button></div>{message&&<p role="status">{message}</p>}</form>
    </div>
   </div>
  </section>
 </main>
}
