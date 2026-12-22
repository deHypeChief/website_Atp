import { Link } from "react-router-dom";
import { Icon } from "@iconify/react";
import logo from "../../libs/images/logo.svg";
import "./style-v2.css";
import { shopHref, shopLinkProps } from "../../libs/shop";

const groups = [
  { title: "Play", links: [["Training", "/coaching"], ["Tournaments", "/tournaments"], ["Leaderboard", "/leaderboard"], ["Community", "/community"]] },
  { title: "Explore", links: [["About ATP", "/about"], ["Gallery", "/gallery"], ["News", "/news"], ["ATP ROYALE", { shop: "/catalog" }], ["Contact", "/contact"]] },
  { title: "Player", links: [["Dashboard", "/u"], ["My coach", "/u/coach"], ["Tickets", "/u/tickets"], ["Orders", { shop: "/orders" }]] },
  { title: "Work with ATP", links: [["Coach sign-in", "/coach/login"], ["Coach with ATP", "/coach/apply"], ["Vendor sign-in", shopHref("/vendor")], ["Sell through ATP", shopHref("/vendor/apply")]] },
];

export default function Footer() {
  return <footer className="footerV2">
    <div className="footerLead">
      <div><img src={logo} alt="ATP International"/><p>Train. Compete.<br/>Belong.</p></div>
      <h2>Your court<br/>is waiting.</h2>
      <Link to="/signup">Join ATP <Icon icon="solar:arrow-right-up-linear"/></Link>
    </div>
    <div className="footerLinks">
      {groups.map(group => <div key={group.title}><h3>{group.title}</h3>{group.links.map(([label, to]) => typeof to === 'object' ? <a key={to.shop} {...shopLinkProps(to.shop)}>{label}</a> : to.startsWith('http') ? <a key={to} href={to}>{label}</a> : <Link key={to} to={to}>{label}</Link>)}</div>)}
      <div><h3>Follow</h3><a href="https://www.instagram.com/amateurtennispro">Instagram</a><a href="https://www.facebook.com">Facebook</a><a href="https://youtube.com/@afropowerent">YouTube</a></div>
    </div>
    <div className="footerBottom"><span>© {new Date().getFullYear()} Amateur Tennis Pro</span><span>Abuja, Nigeria</span><div><Link to="/">Privacy</Link><Link to="/">Terms</Link></div></div>
  </footer>;
}
