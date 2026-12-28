import { Link } from "react-router-dom";
import { Icon } from "@iconify/react";
import logo from "../../libs/images/logo.svg";
import "./club-footer.css";
import { shopLinkProps } from "../../libs/shop";
import { STOCK } from "../../libs/stock";
import { StockPhoto } from "../system/system";

const groups = [
  { title: "Play", links: [["Training", "/coaching"], ["Tournaments", "/tournaments"], ["Leaderboard", "/leaderboard"], ["Community", "/community"], ["Membership", "/membership/adult"]] },
  { title: "Explore", links: [["About ATP", "/about"], ["Gallery", "/gallery"], ["News", "/news"], ["ATP ROYALE", { shop: "/" }], ["Contact", "/contact"]] },
  { title: "Player", links: [["Dashboard", "/u"], ["My coach", "/u/coach"], ["Tickets", "/u/tickets"], ["Orders", { shop: "/orders" }]] },
  { title: "Work with ATP", links: [["Coach sign-in", "/coach/login"], ["Coach with ATP", "/coach/apply"]] },
];

const linkFor = ([label, to]) => typeof to === "object"
  ? <a key={label} {...shopLinkProps(to.shop)}>{label}</a>
  : <Link key={label} to={to}>{label}</Link>;

export default function Footer() {
  return <footer className="clubFoot">
    <div className="clubFootBand clubPhotoBand">
    <StockPhoto photo={STOCK.racketShadow} className="clubBandPic" />
    <span className="clubBandShade" aria-hidden="true" />
    <div className="clubFootJoin">
      <p className="clubLabel">Amateur Tennis Pro</p>
      <h2 className="clubLines" data-lines=""><span className="Ln"><span className="LnIn">Your court</span></span><span className="Ln"><span className="LnIn"><em>is waiting.</em></span></span></h2>
      <Link className="atpButton lime" to="/signup">Join ATP<Icon icon="solar:arrow-right-up-linear" aria-hidden="true" /></Link>
    </div>
    </div>
    <div className="clubFootInner">
      <div className="clubFootBrand">
        <img src={logo} alt="ATP International" />
        <p>Training, tournaments and a tennis community in Abuja, Nigeria.</p>
        <div className="clubSocials">
          <a href="https://www.instagram.com/amateurtennispro" target="_blank" rel="noreferrer" aria-label="Instagram"><Icon icon="solar:camera-linear" aria-hidden="true" /></a>
          <a href="https://youtube.com/@afropowerent" target="_blank" rel="noreferrer" aria-label="YouTube"><Icon icon="solar:play-circle-linear" aria-hidden="true" /></a>
          <Link to="/contact" aria-label="Contact ATP"><Icon icon="solar:letter-linear" aria-hidden="true" /></Link>
        </div>
      </div>
      <nav className="clubFootCols" aria-label="Footer">
        {groups.map(group => <div key={group.title}><h2>{group.title}</h2>{group.links.map(linkFor)}</div>)}
      </nav>
      <p className="clubFootSmall">© {new Date().getFullYear()} Amateur Tennis Pro, Abuja. <Link to="/privacy">Privacy</Link> <Link to="/terms">Terms</Link> <span className="clubFootCredit">Black-and-white photos from <a href="https://unsplash.com" target="_blank" rel="noreferrer">Unsplash</a>.</span></p>
    </div>
    <p className="clubFootMark" aria-hidden="true"><span>Amateur</span><span>Tennis</span><span>Pro</span></p>
  </footer>;
}
