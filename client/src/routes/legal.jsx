import { Link } from "react-router-dom";
import { PageHero } from "../components/system/system";
import { useCopy, Lines } from "../libs/hooks/use-copy";
import heroImage from "../assets/brand/club-community.jpg";
import { LEGAL_CONTACT, PRIVACY, TERMS, UPDATED } from "../libs/legal";

const SHOP_URL = (import.meta.env.VITE_SHOP_URL || "https://shop.atpinternational.org").replace(/\/$/, "");

const slug = text => text.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");

/** Draws one legal page; called from Privacy and Terms below. */
function useLegalPage(kind) {
  const copy = useCopy();
  const email = copy("contact.hero.email", LEGAL_CONTACT);
  const privacy = kind === "privacy";
  const sections = privacy ? PRIVACY : TERMS;
  const all = [...sections, ["Contact us", [`Questions about ${privacy ? "this policy or your information" : "these terms"}? Email ${email} or use our contact page.`]]];
  return <main className="editorialPage legalPageV1">
    <PageHero compact image={heroImage} eyebrow="Legal" title={<Lines>{privacy ? "Privacy\npolicy." : "Terms\nof use."}</Lines>} text={`Last updated ${UPDATED}.`} />
    <div className="legalBody pagePad">
      <nav className="legalNav" aria-label="On this page">
        <p>On this page</p>
        <ol>{all.map(([title]) => <li key={title}><a href={`#${slug(title)}`}>{title}</a></li>)}</ol>
        <Link className="legalSwitch" to={privacy ? "/terms" : "/privacy"}>{privacy ? "Terms of use" : "Privacy policy"} →</Link>
        <a className="legalSwitch" href={`${SHOP_URL}/vendor-terms`}>Vendor terms →</a>
      </nav>
      <article className="legalText">
        {all.map(([title, parts]) => <section key={title} id={slug(title)}>
          <h2>{title}</h2>
          {parts.map((part, i) => Array.isArray(part)
            ? <ul key={i}>{part.map(item => <li key={item}>{item}</li>)}</ul>
            : <p key={i}>{title === "Contact us" ? <>Questions about {privacy ? "this policy or your information" : "these terms"}? Email <a href={`mailto:${email}`}>{email}</a> or use our <Link to="/contact">contact page</Link>.</> : part}</p>)}
        </section>)}
      </article>
    </div>
  </main>;
}

export function Privacy() { return useLegalPage("privacy"); }
export function Terms() { return useLegalPage("terms"); }
