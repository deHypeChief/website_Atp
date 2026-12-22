/* eslint-disable react/prop-types */
import { Link } from "react-router-dom";
import { shopHref } from "../libs/shop";

// Players, coaches and vendors keep separate accounts. This one switch on every sign-in page
// sends each to the right place; vendors sign in on the shop, where their portal lives.
const ROLES = {
  login: [["player", "Player", "/login"], ["coach", "Coach", "/coach/login"], ["vendor", "Vendor", shopHref("/vendor")]],
  signup: [["player", "Player", "/signup"], ["coach", "Coach", "/coach/apply"], ["vendor", "Vendor", shopHref("/vendor/apply")]],
};

export default function RoleSwitch({ current, mode = "login" }) {
  const label = mode === "login" ? "Sign in as" : "Create an account as";
  return (
    <div className="roleSwitch">
      <p>{label}</p>
      <nav aria-label={label}>
        {ROLES[mode].map(([key, text, to]) => to.startsWith("http")
          ? <a key={key} href={to}>{text}</a>
          : <Link key={key} to={to} aria-current={key === current ? "page" : undefined}>{text}</Link>)}
      </nav>
    </div>
  );
}
