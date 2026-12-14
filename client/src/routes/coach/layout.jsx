/* eslint-disable react/prop-types */
import { useEffect, useState } from "react";
import { Link, NavLink, Navigate, Outlet, useLocation, useNavigate } from "react-router-dom";
import { Icon } from "@iconify/react";
import { useQuery } from "@tanstack/react-query";
import logo from "../../libs/images/logo.svg";
import { clearCoachSession, coachSession, getCoachOverview } from "../../libs/api/coach.api";
import "../../libs/styles/dashboard-v2.css";
import "../../libs/styles/coach-portal.css";

const nav = [
  { label: "Overview", to: "/coach", end: true, icon: "solar:widget-5-linear" },
  { label: "My players", to: "/coach/players", icon: "solar:users-group-rounded-linear" },
  { label: "Schedule", to: "/coach/schedule", icon: "solar:calendar-linear" },
  { label: "Messages", to: "/coach/messages", icon: "solar:letter-linear" },
  { label: "Free sessions", to: "/coach/free-sessions", icon: "solar:gift-linear", badge: "freeSessionRequests" },
  { label: "Reviews", to: "/coach/reviews", icon: "solar:star-linear" },
  { label: "My profile", to: "/coach/profile", icon: "solar:user-id-linear" },
];

/** The coach portal shell: the same desk as the player dashboard, with the coach's own menu. */
export default function CoachLayout() {
  const session = coachSession();
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const { data } = useQuery({ queryKey: ["coach", "overview"], queryFn: getCoachOverview, enabled: Boolean(session), refetchInterval: 120000 });
  useEffect(() => setOpen(false), [location.pathname]);
  useEffect(() => {
    const footer = document.querySelector("footer");
    if (footer) footer.style.display = "none";
    return () => { if (footer) footer.style.display = ""; };
  }, []);
  if (!session) return <Navigate to="/coach/login" replace />;
  const coach = data?.coach || session.coach || {};
  const stats = data?.stats || {};
  const signOut = () => { clearCoachSession(); navigate("/coach/login"); };

  return (
    <div className="dashV2 coachPortal">
      <aside className={open ? "open" : ""}>
        <Link className="dashLogo" to="/"><img src={logo} alt="ATP" /></Link>
        <nav>
          {nav.map((item) => (
            <NavLink key={item.to} to={item.to} end={item.end}>
              <Icon icon={item.icon} />
              <span>{item.label}</span>
              {item.badge && stats[item.badge] > 0 && <i className="dashBadge">{stats[item.badge]}</i>}
            </NavLink>
          ))}
        </nav>
        <div className="dashAsideBottom">
          <Link to="/"><Icon icon="solar:home-2-linear" />ATP website</Link>
          <button onClick={signOut}><Icon icon="solar:logout-2-linear" />Sign out</button>
          <div className="dashPlayer">
            <span>{coach.imageUrl ? <img src={coach.imageUrl} alt="" /> : (coach.coachName || "C").charAt(0)}</span>
            <div><strong>{coach.coachName || "Coach"}</strong><small>ATP coach</small></div>
          </div>
        </div>
      </aside>
      <div className="dashMain">
        <header>
          <button onClick={() => setOpen(!open)} aria-label="Toggle menu"><Icon icon={open ? "solar:close-circle-linear" : "solar:hamburger-menu-linear"} /></button>
          <div><small>COACH DESK</small><span>ATP International</span></div>
          <div className="dashHeaderActions">
            <Link to="/coach/messages"><Icon icon="solar:letter-linear" /><span>New message</span></Link>
          </div>
        </header>
        <div className="dashOutlet"><Outlet /></div>
      </div>
      {open && <button className="dashScrim" aria-label="Close menu" onClick={() => setOpen(false)} />}
    </div>
  );
}
