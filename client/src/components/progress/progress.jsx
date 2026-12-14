/* eslint-disable react/prop-types */
import "./progress.css";

export const SCORE_WORDS = { 1: "Starting out", 2: "Developing", 3: "Solid", 4: "Strong", 5: "Excellent" };
export const shortDate = (d) => new Date(d).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
const scoresOf = (a) => (a?.scores && typeof a.scores === "object" ? a.scores : {});
export const averageOf = (a) => {
  const v = Object.values(scoresOf(a)).filter((n) => n >= 1);
  return v.length ? v.reduce((x, y) => x + y, 0) / v.length : 0;
};

/**
 * One bar per skill (1–5) from the latest report. A tick marks the previous report's score,
 * and the change is written next to it, so the comparison never depends on colour alone.
 */
export function SkillBars({ skills, latest, previous }) {
  const now = scoresOf(latest), before = scoresOf(previous);
  const rows = skills.filter((s) => now[s.key]);
  if (!rows.length) return null;
  return (
    <ul className="skillBars">
      {rows.map((s) => {
        const v = now[s.key], p = before[s.key], diff = p ? v - p : 0;
        return (
          <li key={s.key} title={`${s.label}: ${v} of 5 (${SCORE_WORDS[v]})${p ? `, was ${p}` : ""}`}>
            <span className="skillName">{s.label}</span>
            <span className="skillTrack" aria-hidden="true">
              <i style={{ width: `${(v / 5) * 100}%` }} />
              {p ? <b style={{ left: `calc(${(p / 5) * 100}% - 1px)` }} /> : null}
            </span>
            <span className="skillValue">{v}<small>/5</small>{diff !== 0 && <em className={diff > 0 ? "up" : "down"}>{diff > 0 ? `+${diff}` : diff}</em>}</span>
          </li>
        );
      })}
    </ul>
  );
}

/** The average score of each report over time: a small line chart with a dot per report. */
export function ProgressTrend({ assessments }) {
  const points = assessments.slice().reverse().map((a) => ({ date: a.date, avg: averageOf(a) })).filter((p) => p.avg > 0);
  if (points.length < 2) return null;
  const W = 360, H = 150, L = 22, R = 10, T = 10, B = 24;
  const x = (i) => L + (i * (W - L - R)) / (points.length - 1);
  const y = (v) => T + ((5 - v) / 4) * (H - T - B);
  const path = points.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p.avg).toFixed(1)}`).join(" ");
  const first = points[0], last = points[points.length - 1];
  return (
    <figure className="progressTrend">
      <figcaption>Average score per report <span>{first.avg.toFixed(1)} → <b>{last.avg.toFixed(1)}</b></span></figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Average score went from ${first.avg.toFixed(1)} to ${last.avg.toFixed(1)} over ${points.length} reports`}>
        {[1, 2, 3, 4, 5].map((v) => <g key={v}><line x1={L} x2={W - R} y1={y(v)} y2={y(v)} className="grid" /><text x={L - 8} y={y(v) + 4} textAnchor="end">{v}</text></g>)}
        <path d={path} className="line" />
        {points.map((p, i) => (
          <g key={i} className="dot">
            <circle cx={x(i)} cy={y(p.avg)} r="12" className="hit"><title>{`${shortDate(p.date)}: ${p.avg.toFixed(1)} average`}</title></circle>
            <circle cx={x(i)} cy={y(p.avg)} r="4.5" />
          </g>
        ))}
        <text x={L} y={H - 6}>{shortDate(first.date)}</text>
        <text x={W - R} y={H - 6} textAnchor="end">{shortDate(last.date)}</text>
      </svg>
    </figure>
  );
}

/** A report's written parts. */
export function ReportNotes({ a }) {
  if (!a.strengths && !a.workOn && !a.notes) return null;
  return (
    <dl className="reportNotes">
      {a.strengths && <div><dt>Going well</dt><dd>{a.strengths}</dd></div>}
      {a.workOn && <div><dt>Work on next</dt><dd>{a.workOn}</dd></div>}
      {a.notes && <div><dt>Coach&apos;s notes</dt><dd>{a.notes}</dd></div>}
    </dl>
  );
}
