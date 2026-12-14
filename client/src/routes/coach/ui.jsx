/* eslint-disable react/prop-types */
import { useState } from "react";
import { Link } from "react-router-dom";
import { Icon } from "@iconify/react";
import "../../components/perks/perks.css";

export const PLAYER_LEVELS = ["Beginner", "Intermediate", "Advanced", "Competitive / tournament"];
export const AGE_GROUPS = ["Kids (4–12)", "Teens (13–17)", "Adults (18+)"];
export const SPECIALTIES = ["Beginner fundamentals", "Technique & strokes", "Serve & return", "Footwork & movement", "Fitness & conditioning", "Tactics & match play", "Mental game", "Tournament preparation", "Private 1-on-1", "Group sessions"];

export const when = (d) => new Date(d).toLocaleString(undefined, { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
export const day = (d) => new Date(d).toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" });
export const time = (d) => new Date(d).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
export const dateOnly = (d) => new Date(d).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
export const daysUntil = (d) => Math.ceil((new Date(d).getTime() - Date.now()) / 864e5);
/** A Date as the value of a datetime-local input, in the viewer's own time zone. */
export const toLocalInput = (d) => { const x = new Date(d); x.setMinutes(x.getMinutes() - x.getTimezoneOffset()); return x.toISOString().slice(0, 16); };
export const initials = (name = "") => name.trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join("").toUpperCase() || "P";
export const waLink = (phone) => { const d = String(phone || "").replace(/\D/g, ""); if (!d) return ""; return `https://wa.me/${d.startsWith("0") ? `234${d.slice(1)}` : d}`; };

export function CoachHeader({ eyebrow, title, text, action }) {
  return <header className="playerPageHeader coachHeader"><div><span>{eyebrow}</span><h1>{title}</h1>{text && <p>{text}</p>}</div>{action}</header>;
}
export function Avatar({ name, picture, size = "" }) {
  return <span className={`coachAvatar ${size}`}>{picture ? <img src={picture} alt="" /> : initials(name)}</span>;
}
export function Empty({ icon = "solar:inbox-linear", title, text, to, label }) {
  return <div className="playerEmpty"><Icon icon={icon} /><h2>{title}</h2>{text && <p>{text}</p>}{to && <Link to={to}>{label}<Icon icon="solar:arrow-right-linear" /></Link>}</div>;
}
export function Loading({ text = "Loading…" }) { return <div className="playerLoading"><i /><span>{text}</span></div>; }
export function Note({ msg }) {
  if (!msg) return null;
  return <p className={msg.error ? "coachFormError" : "coachFormOk"} role={msg.error ? "alert" : "status"}>{msg.text}</p>;
}
export function PremiumMark() { return <span className="premiumBadge compact" title="Premium member"><Icon icon="solar:crown-star-bold" /></span>; }

/** Chips to pick several values from a list. */
export function ChipPicker({ options, value = [], onChange, label }) {
  return (
    <fieldset className="coachChips"><legend>{label}</legend>
      {options.map((o) => {
        const on = value.includes(o);
        return <button type="button" key={o} aria-pressed={on} className={on ? "on" : ""} onClick={() => onChange(on ? value.filter((v) => v !== o) : [...value, o])}>{on && <Icon icon="solar:check-read-linear" />}{o}</button>;
      })}
    </fieldset>
  );
}
/** A list of free-text values (venues, certificates): type and press Add. */
export function TagInput({ label, value = [], onChange, placeholder }) {
  const [draft, setDraft] = useState("");
  const add = () => { const v = draft.trim(); if (v && !value.includes(v)) onChange([...value, v]); setDraft(""); };
  return (
    <div className="coachTags"><span className="coachLabel">{label}</span>
      <div>{value.map((v) => <span key={v}>{v}<button type="button" aria-label={`Remove ${v}`} onClick={() => onChange(value.filter((x) => x !== v))}><Icon icon="solar:close-circle-linear" /></button></span>)}</div>
      <div className="coachTagAdd"><input value={draft} placeholder={placeholder} onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); add(); } }} /><button type="button" onClick={add}>Add</button></div>
    </div>
  );
}
