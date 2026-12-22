import { Link } from "react-router-dom";
import { PageHero } from "../components/system/system";
import { useCopy, Lines } from "../libs/hooks/use-copy";
import heroImage from "../assets/brand/club-community.jpg";

const UPDATED = "22 December 2026";
const SHOP = "ATP ROYALE (shop.atpinternational.org)";

/** Each page is a list of sections: a heading and its paragraphs or lists (arrays become bullet lists). */
const PRIVACY = [
  ["Who we are", [
    "Amateur Tennis Pro (“ATP”, “we”) is a tennis community based in Abuja, Nigeria. We run atpinternational.org, the club shop " + SHOP + ", and the coach and vendor portals that go with them.",
    "This policy explains what personal information we collect, why, who we share it with and the choices you have. It is written to meet the Nigeria Data Protection Act 2023.",
  ]],
  ["What we collect", [
    [
      "Your account: name, username, email address, phone number, date of birth, playing level and profile photo. Your password is stored scrambled (hashed), so no one at ATP can read it. If you sign in with Google, we receive your name, email address and photo from Google.",
      "Junior members: the details a parent or guardian gives us about a child they register.",
      "Payments: Paystack handles every payment. We receive the payment reference, the amount and whether it succeeded. We never see or store your card number or bank login.",
      "Shop orders: what you bought, the name, phone number and address for delivery, and any note you add. If you report a problem with an order, we keep your report and the photos you send.",
      "Coaches: the details in a coaching application, your coach profile, your schedule and messages with your players.",
      "Vendors: your business and contact details, address, CAC number if you give it, the bank account we pay you into, and the items you sell through us.",
      "Community and tournaments: what you post in the community, your entries, match results and rankings, which appear on draws and leaderboards.",
      "Newsletter: your email address, if you subscribe.",
    ],
    "Your browser keeps your sign-in and your shop bag on your own device so you stay signed in and keep your bag between visits. We don’t use advertising cookies or trackers.",
  ]],
  ["How we use it", [
    [
      "To run your account, membership, coaching and tournament entries.",
      "To take payments, fulfil and deliver shop orders, and handle refunds, replacements and complaints.",
      "To match players with coaches and to pay vendors for items sold through ATP.",
      "To send you messages about your account and orders: receipts, reminders, order updates and password resets.",
      "To send our newsletter, only if you subscribed. Every newsletter has a way to stop it.",
      "To keep the site safe and prevent fraud, and to meet our legal and accounting obligations.",
    ],
    "We use your information because we need it to provide what you asked for, because you agreed (for example, the newsletter), because the law requires it, or for our legitimate interest in running a safe and working service.",
  ]],
  ["Who we share it with", [
    "We don’t sell your personal information. We share only what each party needs:",
    [
      "Paystack, to process payments and refunds.",
      "The people who deliver your shop order, who get your name, phone number and delivery address.",
      "Your coach, who sees the details they need to train you.",
      "The companies that host our website, store images and send our emails, which handle data only on our instructions.",
      "Authorities, when the law requires it.",
    ],
    "Vendors who sell through ATP never receive buyers’ details, and buyers never receive vendors’ details. ATP handles every order between them.",
  ]],
  ["Information stored outside Nigeria", [
    "Some of the services we use may store data outside Nigeria. When that happens we use providers that protect personal information to the standard the Nigeria Data Protection Act requires.",
  ]],
  ["How long we keep it", [
    "We keep your account information while your account is open. We keep order and payment records for as long as we need them for accounting, tax and legal reasons. When we no longer need information, we delete it or make it anonymous.",
  ]],
  ["How we protect it", [
    "Connections to our sites are encrypted, passwords are hashed, and only the ATP staff who need your information to do their work can see it.",
  ]],
  ["Your rights", [
    "You can ask us to:",
    [
      "show you the personal information we hold about you, or give you a copy;",
      "correct anything that is wrong;",
      "delete your information, where we don’t need to keep it by law;",
      "stop or limit how we use it, or withdraw a consent you gave.",
    ],
    "Contact us using the details below. If you aren’t happy with our answer, you can complain to the Nigeria Data Protection Commission (NDPC).",
  ]],
  ["Children", [
    "Junior memberships are set up and managed by a parent or guardian, who gives us the child’s details and can ask us to change or delete them at any time.",
  ]],
  ["Changes to this policy", [
    "If we change this policy, we’ll update the date at the top of this page. If a change matters, we’ll also tell you by email or on the site.",
  ]],
];

const TERMS = [
  ["About these terms", [
    "These terms apply when you use atpinternational.org, the club shop " + SHOP + ", and ATP’s coach and vendor portals, all run by Amateur Tennis Pro (“ATP”, “we”) in Abuja, Nigeria. By using them, you agree to these terms.",
  ]],
  ["Your account", [
    [
      "Give accurate details and keep them up to date.",
      "Keep your password to yourself. You are responsible for what happens on your account.",
      "One account per person. A parent or guardian manages a child’s junior membership.",
      "We may suspend an account that breaks these terms or puts others at risk.",
    ],
  ]],
  ["Memberships, coaching and tournaments", [
    [
      "Prices are shown before you pay, and every payment goes through Paystack.",
      "A membership or training package covers the period you choose. If you turn on automatic renewal, we charge the card you used at the end of each period until you turn it off or ask us to stop it.",
      "Tournament entries and tickets follow the details published for each event. If an event changes, we’ll tell you.",
      "If you think you were charged by mistake, contact us and we’ll look into it.",
    ],
  ]],
  ["Buying from the ATP ROYALE shop", [
    [
      "ATP is the seller of everything in the shop, including items that partners make for us.",
      "Prices are in naira. The delivery fee for your area is shown before you pay.",
      "Items are held for you for 30 minutes while you pay. Your order is confirmed once Paystack confirms the payment.",
      "If an item sells out before your payment arrives, we refund you in full.",
      "Delivery times are estimates, shown at checkout and on the shop’s help page.",
    ],
  ]],
  ["Faults, refunds and returns", [
    [
      "If an item arrives faulty, wrong or not as described, report it from your orders page within 30 days of delivery, with at least one photo.",
      "You choose a replacement or a full refund. We collect the item from you.",
      "Refunds go back to the card or account you paid with. Banks usually take 3 to 10 working days.",
      "We don’t take returns for a change of mind.",
    ],
    "Nothing in these terms takes away the rights you have under Nigerian consumer protection law.",
  ]],
  ["Selling through ATP", [
    [
      "Vendors apply to sell through ATP, and ATP approves each vendor and each item.",
      "ATP sets the selling price. A vendor confirms each order within 24 hours and brings the item to ATP within 2 days, and ATP checks it before it goes to the buyer.",
      "ATP pays the vendor by bank transfer for each item delivered, as shown in the vendor portal.",
      "Vendors and buyers don’t contact each other. ATP handles every order.",
    ],
  ]],
  ["Community conduct", [
    "Be respectful. Don’t post anything abusive, misleading, unlawful or that belongs to someone else. We may remove posts and suspend accounts that break this rule.",
  ]],
  ["Our content", [
    "The ATP name, crest, ATP ROYALE, and the text and photos on our sites belong to ATP or to the people who licensed them to us. Don’t copy them without our permission. When you post photos or text in the community, you let ATP show them on our sites.",
  ]],
  ["Taking part and our responsibility", [
    "Tennis and training are physical activities. Take part within your own fitness and follow your coach’s guidance. As far as the law allows, ATP isn’t responsible for losses that we couldn’t reasonably have foreseen or prevented.",
  ]],
  ["Changes to these terms", [
    "If we change these terms, we’ll update the date at the top of this page. If a change matters, we’ll also tell you by email or on the site.",
  ]],
  ["Governing law", [
    "These terms are governed by the laws of the Federal Republic of Nigeria.",
  ]],
];

const slug = text => text.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");

/** Draws one legal page; called from Privacy and Terms below. */
function useLegalPage(kind) {
  const copy = useCopy();
  const email = copy("contact.hero.email", "admin@atpinternational.org");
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
