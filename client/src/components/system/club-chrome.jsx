/* eslint-disable react/prop-types */
import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { Icon } from "@iconify/react";
import { ScrollTrigger, bigScreen, jumpToTop, magneticButtons, quietWhileScrolling, readingProgress, reducedMotion, revealIn, startSmoothScroll, stopSmoothScroll, tiltCards } from "../../libs/motion";
import "./club-chrome.css";

/** The tennis ball the club uses as its mark in motion: drawn in line, seams and all. */
export function BallMark({ className = "", draw = false }) {
  return <svg className={`clubBall ${draw ? "draw" : ""} ${className}`} viewBox="0 0 100 100" aria-hidden="true">
    <circle cx="50" cy="50" r="44" pathLength="1" />
    <path d="M14 22c18 12 24 44 6 62" pathLength="1" />
    <path d="M86 22c-18 12-24 44-6 62" pathLength="1" />
  </svg>;
}

const INTRO_KEY = "atp-club-intro";
const introSeen = () => { try { return Boolean(sessionStorage.getItem(INTRO_KEY)); } catch { return true; } };

/**
 * The opening shot, once per visit and only on large screens: bars close in, the ball is
 * drawn in green, the club's name comes up, then the curtain lifts onto the home page.
 */
function Intro() {
  const [show, setShow] = useState(() => !reducedMotion() && bigScreen() && !introSeen());
  useEffect(() => {
    const done = () => window.dispatchEvent(new Event("atp:intro-done"));
    if (!show) { done(); return undefined; }
    try { sessionStorage.setItem(INTRO_KEY, "1"); } catch { /* private mode */ }
    const lift = setTimeout(done, 2050);
    const end = setTimeout(() => setShow(false), 2700);
    return () => { clearTimeout(lift); clearTimeout(end); };
  }, [show]);
  if (!show) return null;
  return <div className="clubIntro" aria-hidden="true">
    <div className="clubIntroStage">
      <div className="clubIntroMark"><BallMark draw /></div>
      <p className="clubIntroCredit">Amateur Tennis Pro</p>
      <p className="clubIntroCredit Sub">Own the court</p>
    </div>
  </div>;
}

const NOTICE_KEY = "atp-club-notice";

/**
 * Everything around the public pages that the shop has too: the opening shot, the reading
 * bar, the club notice, the wipe between pages, smooth scrolling, magnetic buttons, tilting
 * cards and the scroll entrances. All of it switches off in the dashboard and coach portal.
 */
export default function ClubChrome() {
  const { pathname, hash } = useLocation();
  const bar = useRef(null);
  const pages = useRef(0);
  const [noticeHidden, setNoticeHidden] = useState(() => { try { return sessionStorage.getItem(NOTICE_KEY) === "hidden"; } catch { return false; } });
  const hideNotice = () => { setNoticeHidden(true); try { sessionStorage.setItem(NOTICE_KEY, "hidden"); } catch { /* private mode */ } };

  // Once for the visit: smooth scrolling and the pointer effects. They stop if this unmounts.
  useEffect(() => {
    startSmoothScroll();
    const offMagnet = magneticButtons();
    const offTilt = tiltCards();
    const offQuiet = quietWhileScrolling();
    const offBar = readingProgress(bar.current);
    return () => { offMagnet(); offTilt(); offQuiet(); offBar(); stopSmoothScroll(); };
  }, []);

  // Every page: start at the top, wire up its entrances, settle the scroll effects.
  useEffect(() => {
    if (!hash) jumpToTop();
    pages.current += 1;
    const off = revealIn(document.getElementById("root"));
    const settle = setTimeout(() => ScrollTrigger.refresh(), 900);
    return () => { clearTimeout(settle); off(); };
  }, [pathname, hash]);

  const wipe = pages.current > 0 && !reducedMotion() && bigScreen();
  return <>
    {pathname === "/" && <Intro />}
    <div className="clubProgress" aria-hidden="true"><i ref={bar} /></div>
    {wipe && <div className="clubWipe" key={pathname} aria-hidden="true"><BallMark /></div>}
    {!noticeHidden && <div className="clubNotice">
      <p className="clubShimmer"><Link to="/tournaments">Amateur Tennis Pro, Abuja. Training, tournaments and a club for every level.</Link></p>
      <button type="button" aria-label="Hide this message" onClick={hideNotice}><Icon icon="solar:close-circle-linear" aria-hidden="true" /></button>
    </div>}
  </>;
}
