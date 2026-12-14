/* eslint-disable react/prop-types */
import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { Icon } from "@iconify/react";
import { getNews, getReleasedDraws, getTour, subscribeNewsletter } from "../libs/api/api.endpoints";
import { useCopy, Lines } from "../libs/hooks/use-copy";
import { AtpButton, PageHero, Reveal, ScoreTape, SectionHeading, SportCard } from "../components/system/system";
import heroImage from "../assets/brand/hero-pro-player.jpg";
import serveImage from "../assets/brand/pro-serve.jpg";
import youthImage from "../assets/brand/youth-training.jpg";
import communityImage from "../assets/brand/club-community.jpg";
import clubhousePreview from "../assets/product/clubhouse-preview.jpg";
import StorePromo from "../components/store-promo/store-promo";
import "../libs/styles/home-tournament-v5.css";
import "../libs/styles/home-calm-v5.css";
import { tourCategory, tourDate, tourFee, tourName, tournamentAction, upcomingTournaments } from "../libs/tournaments";
import { MEMBERSHIP_PLANS, DURATION_SUFFIX, FREE_PLAN_INCLUDED, billingCheckoutPath, isSignedIn, membershipPayload, perkIncluded } from "../libs/membership-plans";
import kit1 from "../assets/slides/kit-1.jpg";
import kit2 from "../assets/slides/kit-2.jpg";
import kit3 from "../assets/slides/kit-3.jpg";
import kit4 from "../assets/slides/kit-4.jpg";
import kit5 from "../assets/slides/kit-5.jpg";
import kit6 from "../assets/slides/kit-6.jpg";
import "../libs/styles/home-v2.css";

const youthSlides=[kit1,kit2,kit3,kit4,kit5,kit6];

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

// Slides are stacked and cross-faded rather than moved on a track, so the wrap from the
// last image back to the first has no seam and the loop runs indefinitely.
function SlideShow({images,interval=4500}){
  const [index,setIndex]=useState(0);
  useEffect(()=>{
    if(images.length<2) return;
    if(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    const id=setInterval(()=>setIndex(current=>(current+1)%images.length),interval);
    return ()=>clearInterval(id);
  },[images.length,interval]);
  return <ul className="atpSlideShow">
    {/* The first two load eagerly so the opening transition is never blank; the rest are
        lazy and have several seconds in view before their turn comes round. */}
    {images.map((image,position)=><li key={image} className={position===index?"isActive":""} aria-hidden={position!==index}><img src={image} alt="" loading={position<2?"eager":"lazy"}/></li>)}
  </ul>;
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
  return <section className="homeTournaments atpShell" id="tournaments">
    <SectionHeading eyebrow={copy("home.tournaments.eyebrow","Competition calendar")} title={copy("home.tournaments.title","Put your game in play.")} text={copy("home.tournaments.text","Club tournaments turn training into match experience—competitive, organised and open to ATP players.")} action={<AtpButton to="/tournaments" variant="ghost">{copy("home.tournaments.cta","All tournaments")}</AtpButton>}/>
    {next?<Reveal className="tourFeature">
      <div className="tourFeatureArt">
        {next.tournamentImgURL?<img src={next.tournamentImgURL} alt={`${tourName(next)} flyer`}/>:<span aria-hidden="true">ATP</span>}
        {countdown&&<b>{countdown}</b>}
      </div>
      <div className="tourFeatureBody">
        <small>{nextAction?.live?copy("home.tournaments.liveLabel","Happening now"):copy("home.tournaments.nextLabel","Next tournament")} · {tourCategory(next)}</small>
        <h3>{tourName(next)}</h3>
        <dl className="tourFacts">
          <div><dt><Icon icon="solar:calendar-linear"/>{copy("home.tournaments.dateLabel","Date")}</dt><dd>{date?date.toLocaleDateString(undefined,{weekday:"short",day:"numeric",month:"long",year:"numeric"}):copy("home.tournaments.dateTba","Date to be announced")}</dd></div>
          {next.time&&<div><dt><Icon icon="solar:clock-circle-linear"/>{copy("home.tournaments.timeLabel","Time")}</dt><dd>{next.time}</dd></div>}
          {next.location&&<div className="tourVenue"><dt><Icon icon="solar:map-point-linear"/>{copy("home.tournaments.venueLabel","Venue")}</dt><dd>{next.location}</dd></div>}
          {fee&&<div><dt><Icon icon="solar:ticket-linear"/>{copy("home.tournaments.feeLabel","Entry fee")}</dt><dd>{fee}</dd></div>}
        </dl>
        <div className="tourFeatureActions">
          <AtpButton to={nextAction.to} variant="navy">{nextAction.label==="View draw"?copy("home.tournaments.viewDraw","View the draw"):copy("home.tournaments.register","Register now")}</AtpButton>
          <AtpButton to="/tournaments" variant="ghost" icon="solar:arrow-right-linear">{copy("home.tournaments.details","Tournament details")}</AtpButton>
        </div>
      </div>
    </Reveal>:<div className="atpEmpty">{copy("home.tournaments.empty","There's no tournament underway or coming up right now. New tournaments will appear here as soon as they're announced.")}</div>}
    {later.length>0&&<div className="tournamentRows">{later.slice(0,3).map((item,index)=>{const d=tourDate(item);return <Reveal key={item._id||index}><Link className="tournamentRow" to={tournamentAction(item,releasedDraws).to}><span>{String(index+2).padStart(2,"0")}</span><div><small>{tourCategory(item)}{item.location?` · ${item.location}`:""}</small><h3>{tourName(item)}</h3></div><time>{d?d.toLocaleDateString(undefined,{month:"short",day:"numeric"}):copy("home.tournaments.dateTbaShort","Date TBA")}</time><Icon icon="solar:arrow-right-up-linear"/></Link></Reveal>})}</div>}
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
  const free=MEMBERSHIP_PLANS.find(plan=>!plan.duration);
  const paid=MEMBERSHIP_PLANS.filter(plan=>plan.duration);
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

export default function Home(){
 const [message,setMessage]=useState("");
 const {data:tournaments=[]}=useQuery({queryKey:["indexTour"],queryFn:getTour});
 const {data:news=[]}=useQuery({queryKey:["news"],queryFn:getNews});
 // useCopy runs the same "site-content" query, so the page copy arrives with one request.
 const copy=useCopy();
 const programs=buildPrograms(copy);
 const subscribe=async e=>{e.preventDefault();try{const result=await subscribeNewsletter(e.currentTarget.email.value);setMessage(result.message)}catch(error){setMessage(error.message)}};
 return <main className="homeV2">
  <PageHero eyebrow={copy("home.hero.eyebrow","Amateur Tennis Pro · Abuja")} title={<Lines>{copy("home.hero.title","Own the court.\nBuild your game.")}</Lines>} text={copy("home.hero.text","Training, competition and a tennis community built for every level of ambition.")} image={heroImage} actions={<><AtpButton to="/signup">{copy("home.hero.primaryCta","Join the club")}</AtpButton><AtpButton to="/coaching" variant="ghost">{copy("home.hero.secondaryCta","Find training")}</AtpButton></>}/>
  <ScoreTape items={[{icon:"solar:users-group-rounded-bold",value:copy("home.stats.players.value","500+"),label:copy("home.stats.players.label","active players")},{icon:"solar:medal-ribbons-star-bold",value:copy("home.stats.coaches.value","20+"),label:copy("home.stats.coaches.label","ATP coaches")},{icon:"solar:cup-star-bold",value:copy("home.stats.events.value","12"),label:copy("home.stats.events.label","annual events")},{icon:"solar:map-point-wave-bold",value:copy("home.stats.home.value","Abuja"),label:copy("home.stats.home.label","home court")}]}/>

  <section className="homeIntro atpShell"><Reveal><SectionHeading eyebrow={copy("home.intro.eyebrow","Built around the player")} title={copy("home.intro.title","More than a place to hit balls.")} text={copy("home.intro.text","ATP combines structured training, real competition and a welcoming club culture so every player has a clear next step.")} action={<AtpButton to="/about" variant="navy">{copy("home.intro.cta","Meet ATP")}</AtpButton>}/></Reveal><div className="programGrid">{programs.map((program,index)=><Reveal key={program.title} delay={index*90}><SportCard {...program}/></Reveal>)}</div></section>

  <HomeTournaments tournaments={tournaments} copy={copy}/>

  <section className="homeFeature"><div className="featureImage"><FeatureVideo/><span className="featureBall"/></div><Reveal className="featureCopy"><p>{copy("home.feature.eyebrow","PLAY WITH A PLAN")}</p><h2>{copy("home.feature.title","A better game starts with better feedback.")}</h2><span>{copy("home.feature.text","Work with coaches who meet you at your level, then build every session around where you want to go.")}</span><AtpButton to="/coaching">{copy("home.feature.cta","Explore coaching")}</AtpButton><div className="featureMetrics"><div><strong>{copy("home.feature.metricOneValue","1:1")}</strong><small>{copy("home.feature.metricOneLabel","Personal coaching")}</small></div><div><strong>{copy("home.feature.metricTwoValue","All")}</strong><small>{copy("home.feature.metricTwoLabel","Skill levels")}</small></div></div></Reveal></section>

  <HomeMembership copy={copy}/>

  <section className="homeYouth atpShell"><div className="youthCopy"><SectionHeading eyebrow={copy("home.youth.eyebrow","Junior tennis")} title={copy("home.youth.title","Confidence starts here.")} text={copy("home.youth.text","Our junior pathway gives young players the coaching, movement skills and encouragement to enjoy the game for life.")}/><AtpButton to="/gallery" variant="navy">{copy("home.youth.cta","See the gallery")}</AtpButton></div><Reveal className="youthImage"><SlideShow images={youthSlides}/><div><strong>{copy("home.youth.badgeValue","8–17")}</strong><span>{copy("home.youth.badgeLabel","Age-aware development")}</span></div></Reveal></section>

  <section className="homeCommunity"><img className="communityBackdrop" src={communityImage} alt="ATP players talking together after a match"/><span className="communityShade"/>
   <Reveal className="communityCopy"><p>{copy("home.community.eyebrow","THE ATP CLUBHOUSE")}</p><h2><Lines>{copy("home.community.title","Tennis is better\nwith people.")}</Lines></h2><span>{copy("home.community.text","Join the conversation, answer the weekly challenge and keep the match going.")}</span><AtpButton to="/community">{copy("home.community.cta","Enter community")}</AtpButton></Reveal>
   {/* A real capture of the clubhouse, so the section shows the product rather than describing it. */}
   <Reveal className="communityPreview" delay={140}><figure><span className="communityPreviewBar"><i/><i/><i/><small>atp / community</small></span><img src={clubhousePreview} alt="The ATP clubhouse feed showing member polls, discussions and club activity" loading="lazy"/></figure><span className="communityPreviewTag">{copy("home.community.previewTag","Live in the clubhouse")}</span></Reveal>
  </section>

  {news.length>0&&<section className="homeStories atpShell"><SectionHeading eyebrow={copy("home.stories.eyebrow","Courtside notes")} title={copy("home.stories.title","Fresh from the baseline.")} action={<AtpButton to="/news" variant="ghost">{copy("home.stories.cta","All stories")}</AtpButton>}/><div>{news.slice(0,3).map((story,index)=><Reveal key={story._id} delay={index*80}><Link to={`/news/${story.slug}`} className="storyCard"><div>{story.imageUrl?<img src={story.imageUrl} alt=""/>:<span>ATP</span>}</div><small>{story.category}</small><h3>{story.title}</h3><p>{story.excerpt}</p></Link></Reveal>)}</div></section>}

<StorePromo placement="landing" />

  <section className="homeNewsletter"><div><span>{copy("home.newsletter.eyebrow","ATP / COURTSIDE")}</span><h2><Lines>{copy("home.newsletter.title","Stay close\nto the game.")}</Lines></h2></div><form onSubmit={subscribe}><label htmlFor="home-email">{copy("home.newsletter.label","Tournament news, training notes and club updates.")}</label><div><input id="home-email" name="email" type="email" placeholder="Your email address" required/><button type="submit" aria-label="Subscribe"><Icon icon="solar:plain-2-linear"/></button></div>{message&&<p>{message}</p>}</form></section>
 </main>
}
