import { useEffect, useState } from "react";
import { Link, NavLink, useLocation } from "react-router-dom";
import { Icon } from "@iconify/react";
import logoLight from "../../libs/images/logo.svg";
import { useAuth } from "../../libs/hooks/use-auth";
import { shopLinkProps } from "../../libs/shop";
import heroImage from "../../assets/brand/hero-pro-player.jpg";
import serveImage from "../../assets/brand/pro-serve.jpg";
import youthImage from "../../assets/brand/youth-training.jpg";
import communityImage from "../../assets/brand/club-community.jpg";
import courtImage from "../../assets/brand/dashboard-court.jpg";
import crestImage from "../../assets/brand/atp-royale-crest.jpg";
import storyImage from "../../assets/about/jt-stands.jpg";
import "./club-nav.css";

const links = [
  { name: "About", to: "/about" },
  { name: "Training", to: "/coaching" },
  { name: "Tournaments", to: "/tournaments" },
  { name: "Leaderboard", to: "/leaderboard" },
  { name: "Community", to: "/community" },
  { name: "News", to: "/news" },
  { name: "Vault", to: "/vault" },
];

// The menu on phones: each part of the club with its photo and what you find there.
const rows = [
  { name: "About ATP", to: "/about", image: storyImage, note: "Our story and the Junior Championship" },
  { name: "Training", to: "/coaching", image: serveImage, note: "Coaches, programmes and pricing" },
  { name: "Tournaments", to: "/tournaments", image: heroImage, note: "Enter the next event, see the draws" },
  { name: "Leaderboard", to: "/leaderboard", image: courtImage, note: "Where every player stands" },
  { name: "Community", to: "/community", image: communityImage, note: "The clubhouse, polls and challenges" },
  { name: "News", to: "/news", image: youthImage, note: "Stories from the club" },
];

export default function Navbar() {
  const [open, setOpen] = useState(false);
  const { user } = useAuth();
  const currentUser = user();
  const location = useLocation();
  useEffect(() => setOpen(false), [location.pathname]);
  useEffect(() => { document.body.style.overflow = open ? "hidden" : ""; return () => { document.body.style.overflow = ""; }; }, [open]);
  useEffect(() => {
    if (!open) return undefined;
    const esc = event => { if (event.key === "Escape") setOpen(false); };
    document.addEventListener("keydown", esc);
    return () => document.removeEventListener("keydown", esc);
  }, [open]);
  if (location.pathname === "/u" || location.pathname.startsWith("/u/")) return null;
  if (location.pathname === "/coach" || location.pathname.startsWith("/coach/")) return null;
  const name = currentUser?.fullName?.split(" ")[0] || currentUser?.username || "Player";
  const close = () => setOpen(false);

  return <>
    <a className="clubSkip" href="#top-of-page">Skip to content</a>
    <header className="clubTop">
      <div className="clubTopBar">
        <button type="button" className="clubTopMenu" onClick={() => setOpen(true)} aria-expanded={open} aria-label="Open menu"><Icon icon="solar:hamburger-menu-linear" aria-hidden="true" /></button>
        <Link className="clubBrand" to="/" aria-label="ATP International, home"><img src={logoLight} alt="ATP International" /></Link>
        <nav className="clubNav" aria-label="Main">
          {links.map(link => <NavLink key={link.to} to={link.to} end={link.to === "/"}>{link.name}</NavLink>)}
          <a {...shopLinkProps("/")}>Shop</a>
        </nav>
        <div className="clubTools">
          <a className="clubBag" {...shopLinkProps("/")} aria-label="Open the ATP ROYALE shop" title="ATP ROYALE shop"><Icon icon="solar:bag-3-linear" aria-hidden="true" /></a>
          {currentUser
            ? <Link className="clubAccount" to="/u"><span>{currentUser.picture ? <img src={currentUser.picture} alt="" /> : name.charAt(0)}</span><b>{name}</b></Link>
            : <>
              {location.pathname !== "/login" && <Link className="clubSignIn" to="/login"><Icon icon="solar:user-rounded-linear" aria-hidden="true" /><span>Sign in</span></Link>}
              {location.pathname !== "/signup" && <Link className="clubJoin" to="/signup">Join ATP</Link>}
            </>}
        </div>
      </div>
    </header>
    <span id="top-of-page" />

    {open && <div className="clubDrawer" role="dialog" aria-modal="true" aria-label="Menu">
      <div className="clubDrawerPanel">
        <div className="clubDrawerHead">
          <button type="button" className="clubDrawerClose" onClick={close} aria-label="Close menu"><Icon icon="solar:close-circle-linear" aria-hidden="true" /></button>
          <Link className="clubDrawerWord" to="/" onClick={close}>ATP International</Link>
          <a className="clubBag" {...shopLinkProps("/")} aria-label="Open the ATP ROYALE shop"><Icon icon="solar:bag-3-linear" aria-hidden="true" /></a>
        </div>
        <nav className="clubDrawerRows" aria-label="Club">
          {rows.map((row, index) => <NavLink key={row.to} className="clubDrawerRow" to={row.to} onClick={close} style={{ "--i": index }}>
            <span className="clubDrawerThumb"><img src={row.image} alt="" /></span>
            <span className="clubDrawerName"><strong>{row.name}</strong><small>{row.note}</small></span>
            <Icon icon="solar:arrow-right-linear" aria-hidden="true" />
          </NavLink>)}
          <a className="clubDrawerRow" {...shopLinkProps("/")} style={{ "--i": rows.length }}>
            <span className="clubDrawerThumb"><img src={crestImage} alt="" /></span>
            <span className="clubDrawerName"><strong>ATP ROYALE</strong><small>The club shop</small></span>
            <Icon icon="solar:arrow-right-up-linear" aria-hidden="true" />
          </a>
        </nav>
        <div className="clubDrawerQuick">
          <Link to="/vault" onClick={close}><Icon icon="solar:gallery-wide-linear" aria-hidden="true" />Picture vault</Link>
          <Link to="/vault/tutorials" onClick={close}><Icon icon="solar:videocamera-record-linear" aria-hidden="true" />Coach tutorials</Link>
          <Link to="/membership/adult" onClick={close}><Icon icon="solar:medal-ribbons-star-linear" aria-hidden="true" />Membership</Link>
          <Link to="/contact" onClick={close}><Icon icon="solar:letter-linear" aria-hidden="true" />Contact</Link>
        </div>
        <div className="clubDrawerAccount">{currentUser
          ? <><Icon icon="solar:user-rounded-linear" aria-hidden="true" /><span>{name}</span><Link to="/u" onClick={close}>Open your dashboard</Link></>
          : <><Icon icon="solar:user-rounded-linear" aria-hidden="true" /><Link to="/login" onClick={close}>Sign in</Link><span>or</span><Link to="/signup" onClick={close}>create an account</Link></>}</div>
      </div>
    </div>}
  </>;
}
