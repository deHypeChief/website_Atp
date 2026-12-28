import { useQuery } from "@tanstack/react-query";
import { Icon } from "@iconify/react";
import { getSiteContent } from "../libs/api/api.endpoints";
import { useCopy, Lines } from "../libs/hooks/use-copy";
import { AtpButton, Heading, Label, PageHero, StockPhoto } from "../components/system/system";
import { STOCK } from "../libs/stock";
import heroImage from "../assets/brand/pro-serve.jpg";
import youthImage from "../assets/brand/youth-training.jpg";

export default function About() {
  const { data } = useQuery({ queryKey: ["site-content"], queryFn: getSiteContent });
  const about = data?.pages || {};
  const copy = useCopy();
  return <main className="editorialPage aboutV3">
    <PageHero eyebrow={copy("about.hero.eyebrow", "The ATP story")} title={<Lines>{copy("about.hero.title", "Built for the\nlove of tennis.")}</Lines>} text={copy("about.hero.text", "An Abuja tennis community where serious coaching, healthy competition and genuine belonging meet.")} image={about.aboutPageImg || heroImage} actions={<AtpButton to="/membership/adult">{copy("about.hero.cta", "Join ATP")}</AtpButton>}/>
    <section className="manifestoBand">
      <Label>{copy("about.manifesto.eyebrow", "Our purpose")}</Label>
      <h2 data-lines="">{copy("about.manifesto.title", "Make the game accessible. Make every session count. Make every player feel they belong.").split(/(?<=\.)\s+/).map((line, index) => <span className="Ln" key={index}><span className="LnIn">{index % 2 ? <em>{line}</em> : line}</span></span>)}</h2>
    </section>
    <section className="clubStory aboutStory">
      <div className="clubStoryPic" data-parallax=""><img src={youthImage} alt="Young tennis players learning with an ATP coach"/></div>
      <div className="clubStoryText">
        <Label>{copy("about.story.eyebrow", "Who we are")}</Label>
        <Heading>{copy("about.story.title", "A club with a clear point of view.")}</Heading>
        <p>{copy("about.story.text", "ATP is built around the belief that tennis is more than a sport. It is a lifelong practice of movement, focus and confidence. We connect beginners, developing juniors and experienced competitors with coaching and match play designed around their next step.")}</p><p>{copy("about.story.textSecondary", "From structured sessions to club tournaments, the experience is welcoming, ambitious and unmistakably local.")}</p>
        <dl className="clubStoryFacts"><div><dt>{copy("about.story.badgeValue", "Every level")}</dt><dd>{copy("about.story.badgeLabel", "One tennis community")}</dd></div></dl>
      </div>
    </section>
    <section className="principleGrid">
      <article><Icon icon="solar:eye-linear" aria-hidden="true"/><Label>{copy("about.vision.eyebrow", "Our vision")}</Label><h2>{copy("about.vision.title", "Tennis within reach.")}</h2><p>{copy("about.vision.text", "A thriving African tennis culture where anyone with the desire to play can find a court, a coach and a community.")}</p></article>
      <article><Icon icon="solar:flag-2-linear" aria-hidden="true"/><Label>{copy("about.mission.eyebrow", "Our mission")}</Label><h2>{copy("about.mission.title", "Progress with purpose.")}</h2><p>{copy("about.mission.text", "Build confident players through excellent coaching, meaningful competition and enduring connections on and off court.")}</p></article>
    </section>
    <section className="pageCta clubPhotoBand">
      <StockPhoto photo={STOCK.readyPosition} className="clubBandPic"/><span className="clubBandShade" aria-hidden="true"/>
      <Label>{copy("about.cta.eyebrow", "Your next point starts here")}</Label>
      <Heading>{copy("about.cta.title", "Come find your game.")}</Heading>
      <AtpButton to="/contact" variant="lime">{copy("about.cta.button", "Talk to ATP")}</AtpButton>
    </section>
  </main>;
}
