/* eslint-disable react/prop-types */
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Icon } from "@iconify/react";
import { getMyTraining, getUserCoachData, postComment } from "../../libs/api/api.endpoints";
import { PlayerLoading, PlayerPageHeader } from "../../components/system/player-system";
import { ProgressTrend, ReportNotes, SkillBars, shortDate } from "../../components/progress/progress";
import { coachMeta } from "../../libs/trainingPrice";
import "../../libs/styles/coach-portal.css";

const header = <PlayerPageHeader eyebrow="YOUR TRAINING TEAM" title="My coach" text="Your coach, your class times, their notes and how your game is progressing." />;
const fullWhen = (d) => new Date(d).toLocaleString(undefined, { weekday: "long", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
const DEFAULT_SKILLS = [
  { key: "forehand", label: "Forehand" }, { key: "backhand", label: "Backhand" }, { key: "serve", label: "Serve" },
  { key: "return", label: "Return" }, { key: "volley", label: "Volleys & net play" }, { key: "footwork", label: "Footwork & movement" },
  { key: "fitness", label: "Fitness" }, { key: "tactics", label: "Tactics & shot choice" }, { key: "mental", label: "Focus & match temperament" },
];

// What the page looks like with a coach: shown greyed out before a player has one.
const daysFromNow = (d, h) => { const x = new Date(Date.now() + d * 864e5); x.setHours(h, 0, 0, 0); return x.toISOString(); };
const SAMPLE = {
  coach: { coachName: "Your ATP coach", title: "MATCHED TO YOUR LEVEL", bioInfo: "A certified ATP coach who trains you at a fixed venue, sets your class times and tracks your progress.", avgRate: 5, venues: ["Your coach's court"], availability: "Class times set by your coach" },
  upcoming: [
    { _id: "s1", title: "Saturday juniors", startsAt: daysFromNow(2, 9), minutes: 90, venue: "Your coach's court", notes: "Bring two rackets and water." },
    { _id: "s2", title: "Serve clinic", startsAt: daysFromNow(5, 17), minutes: 60, venue: "Your coach's court" },
  ],
  assessments: [
    { _id: "a2", date: daysFromNow(-3, 12), scores: { forehand: 4, backhand: 3, serve: 3, footwork: 4, fitness: 4, tactics: 3 }, strengths: "Much more consistent in long forehand rallies.", workOn: "Ball toss on the first serve." },
    { _id: "a1", date: daysFromNow(-33, 12), scores: { forehand: 3, backhand: 3, serve: 2, footwork: 3, fitness: 3, tactics: 2 } },
  ],
  messages: [{ _id: "m1", title: "Great session", message: "Great work today. Keep practising your toss and we'll build on it on Saturday.", createdAt: daysFromNow(-1, 18) }],
};

function CoachCard({ coach, mine, onReview, preview }) {
  const meta = coachMeta(coach);
  return (
    <section className="assignedCoach">
      <div>{coach.imageUrl ? <img src={coach.imageUrl} alt={coach.coachName} /> : <span>{preview ? <Icon icon="solar:user-rounded-bold" /> : coach.coachName?.charAt(0)}</span>}</div>
      <section>
        <small>{coach.title ? coach.title.toUpperCase() : "YOUR ATP COACH"}</small>
        <h2>{coach.coachName}</h2>
        {meta && <p className="assignedMeta">{meta}</p>}
        <p>{coach.bioInfo || "Your ATP coach is here to guide your development and help turn training goals into confident habits."}</p>
        <div>
          <span><Icon icon="solar:star-bold" />{Number(coach.avgRate || 0).toFixed(1)} average rating</span>
          {coach.venues?.length > 0 && <span><Icon icon="solar:map-point-linear" />{coach.venues.join(" · ")}</span>}
          {coach.availability && <span><Icon icon="solar:clock-circle-linear" />{coach.availability}</span>}
        </div>
        {!preview && <button onClick={onReview}>{mine ? "Update your review" : "Add your review"} <Icon icon="solar:arrow-right-linear" /></button>}
      </section>
    </section>
  );
}

function ClassesPanel({ t, loading }) {
  return (
    <section className="coachPanel">
      <header><h2>Your classes</h2>{t?.attendance?.done > 0 && <span className="coachMuted">Attended {t.attendance.attended} of {t.attendance.done}</span>}</header>
      {loading ? <PlayerLoading text="Loading classes…" /> : !t?.upcoming?.length ? (
        <p className="coachMuted">Your coach hasn&apos;t set class times yet. When they do, they show here and you&apos;ll get a reminder the day before.</p>
      ) : (
        <ul className="playerClasses">
          {t.upcoming.map((c) => (
            <li key={c._id} className={c.status === "cancelled" ? "isCancelled" : ""}>
              <div className="coachWhen"><b>{new Date(c.startsAt).getDate()}</b><small>{new Date(c.startsAt).toLocaleDateString(undefined, { month: "short" })}</small></div>
              <div>
                <strong>{c.title}{c.status === "cancelled" && <em className="coachTag cancelled">Cancelled</em>}</strong>
                <span>{fullWhen(c.startsAt)} · {c.minutes} min</span>
                {c.venue && <span><Icon icon="solar:map-point-linear" />{c.venue}</span>}
                {c.notes && <p>{c.notes}</p>}
              </div>
            </li>
          ))}
        </ul>
      )}
      {t?.recent?.length > 0 && (
        <details className="playerRegister"><summary>Past classes</summary>
          <ul>{t.recent.map((c) => <li key={c._id}><span>{c.title} · {shortDate(c.startsAt)}</span><em className={`coachTag ${c.attended ? "ok" : "miss"}`}>{c.attended ? "Came" : "Missed"}</em></li>)}</ul>
        </details>
      )}
    </section>
  );
}

function ProgressPanel({ t, loading, preview }) {
  const assessments = t?.assessments || [];
  const skills = t?.skills?.length ? t.skills : DEFAULT_SKILLS;
  return (
    <section className="coachPanel">
      <header><h2>Your progress</h2>{assessments[0] && <span className="coachMuted">Latest {shortDate(assessments[0].date)}</span>}</header>
      {loading ? <PlayerLoading text="Loading progress…" /> : !assessments.length ? (
        // A ghost of a report, so the player sees what's coming.
        <div className="progressGhost">
          <div aria-hidden="true"><SkillBars skills={skills} latest={SAMPLE.assessments[0]} /></div>
          <p><Icon icon="solar:clipboard-check-linear" />After a few sessions your coach scores your strokes, movement and match play from 1 to 5 and adds notes. Your first report appears here.</p>
        </div>
      ) : (
        <>
          <SkillBars skills={skills} latest={assessments[0]} previous={assessments[1]} />
          <ReportNotes a={assessments[0]} />
          {t.historyLocked ? (
            <div className="progressLocked">
              <Icon icon="solar:lock-keyhole-minimalistic-linear" />
              <div><strong>See all {t.totalAssessments} reports and your trend</strong><span>Your full progress history is a Premium perk.</span></div>
              <Link to="/u/billings">Go Premium</Link>
            </div>
          ) : assessments.length > 1 && (
            <>
              <ProgressTrend assessments={assessments} />
              {!preview && (
                <details className="playerRegister"><summary>Earlier reports ({assessments.length - 1})</summary>
                  <ol className="assessHistory">{assessments.slice(1).map((a) => <li key={a._id}><header><strong>{shortDate(a.date)}</strong><span>{a.coach?.coachName?.trim()}</span></header><p className="assessScores">{skills.filter((s) => a.scores?.[s.key]).map((s) => `${s.label} ${a.scores[s.key]}`).join(" · ")}</p><ReportNotes a={a} /></li>)}</ol>
                </details>
              )}
            </>
          )}
        </>
      )}
    </section>
  );
}

function MessagesPanel({ t, loading }) {
  const messages = t?.messages || [];
  return (
    <section className="coachPanel">
      <header><h2>From your coach</h2></header>
      {loading ? <PlayerLoading text="Loading…" /> : !messages.length ? (
        <p className="coachMuted">Reminders and notes your coach sends you show here and in your notifications.</p>
      ) : (
        <ul className="messageHistory">
          {messages.map((m) => <li key={m._id}><header><strong>{m.title}</strong><time>{shortDate(m.createdAt)}</time></header><p>{m.message}</p></li>)}
        </ul>
      )}
    </section>
  );
}

function ReviewDialog({ coach, mine, onClose }) {
  const qc = useQueryClient();
  const [review, setReview] = useState({ rating: String(mine?.rating || 5), comment: mine?.comment || "" });
  const [error, setError] = useState("");
  const mutation = useMutation({
    mutationFn: () => postComment({ coachId: coach._id, rating: Number(review.rating), comment: review.comment }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["coachUserData"] }); qc.invalidateQueries({ queryKey: ["myTraining"] }); onClose(); },
    onError: (e) => setError(e.message || "Couldn't post your review. Try again."),
  });
  return (
    <div className="reviewModal" role="dialog" aria-modal="true" aria-labelledby="review-title">
      <form onSubmit={(e) => { e.preventDefault(); mutation.mutate(); }}>
        <button type="button" aria-label="Close" onClick={onClose}><Icon icon="solar:close-circle-linear" /></button>
        <small>PLAYER FEEDBACK</small>
        <h2 id="review-title">{mine ? "Update your review." : "Review your coach."}</h2>
        <label>Rating<select value={review.rating} onChange={(e) => setReview({ ...review, rating: e.target.value })}>{[5, 4, 3, 2, 1].map((v) => <option key={v} value={v}>{v} / 5</option>)}</select></label>
        <label>Your review<textarea required maxLength={1000} value={review.comment} onChange={(e) => setReview({ ...review, comment: e.target.value })} placeholder="Share what has helped your game…" /></label>
        {error && <p className="coachFormError" role="alert">{error}</p>}
        <button className="submit" disabled={mutation.isPending}>{mutation.isPending ? "Posting…" : mine ? "Update review" : "Post review"}</button>
      </form>
    </div>
  );
}

/** Before a player has a coach: the real layout, greyed out with sample content, and what to do next. */
function Preview({ state }) {
  const copy = {
    none: { icon: "solar:user-plus-linear", title: "This is where your training lives.", text: "Pick a training plan and choose your coach. You'll see your class times and venue here, messages from your coach, and a progress report on your strokes, movement and match play after each assessment.", cta: true },
    pending: { icon: "solar:clock-circle-linear", title: "Your coach is being assigned.", text: "Your training payment went through. The ATP team is matching you with a coach for your level; you'll get a notification and an email as soon as it's done. Here's what you'll see then." },
    changing: { icon: "solar:user-cross-rounded-linear", title: "Your coach is changing.", text: "Your previous coach is no longer available. The ATP team will assign you a new coach and let you know. Your classes and progress return here once they do." },
  }[state];
  return (
    <main className="playerUtility coachDeskPlayer">
      {header}
      <section className="previewBanner">
        <Icon icon={copy.icon} />
        <div><strong>{copy.title}</strong><p>{copy.text}</p></div>
        {copy.cta && <div className="previewActions"><Link to="/membership/adult">Adult training</Link><Link to="/membership/children" className="isGhost">Kids training</Link></div>}
      </section>
      <div className="previewArea" aria-hidden="true" inert="">
        <span className="previewLabel">PREVIEW</span>
        <CoachCard coach={SAMPLE.coach} preview />
        <div className="trainingGrid">
          <ClassesPanel t={SAMPLE} />
          <ProgressPanel t={{ assessments: SAMPLE.assessments, skills: DEFAULT_SKILLS, historyLocked: false }} preview />
        </div>
        <MessagesPanel t={SAMPLE} />
      </div>
    </main>
  );
}

export default function YourCoach() {
  const [reviewOpen, setReviewOpen] = useState(false);
  const query = useQuery({ queryKey: ["coachUserData"], queryFn: getUserCoachData, retry: 1, retryDelay: 800 });
  const training = useQuery({ queryKey: ["myTraining"], queryFn: getMyTraining, retry: 1, retryDelay: 800 });
  const coachInfo = query.data?.data?.coachInfo;
  const coach = coachInfo?.coachId;
  // If the server is slow, say so after a few seconds and offer a retry, rather than spinning forever.
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (!query.isLoading) { setSlow(false); return undefined; }
    const timer = setTimeout(() => setSlow(true), 6000);
    return () => clearTimeout(timer);
  }, [query.isLoading]);

  if (query.isLoading && !slow) return <main className="playerUtility">{header}<PlayerLoading text="Loading your coach…" /></main>;
  if (query.isLoading || query.isError) return (
    <main className="playerUtility">{header}
      <div className="playerEmpty"><Icon icon="solar:refresh-circle-linear" /><h2>{query.isError ? "We couldn't load your coach." : "This is taking longer than usual."}</h2><p>Check your connection, then try again.</p>
        <button type="button" className="coachPrimary" onClick={() => { setSlow(false); query.refetch(); training.refetch(); }}>Try again</button></div>
    </main>
  );
  if (coachInfo?.status === "Pending") return <Preview state="pending" />;
  if (coachInfo?.status === "Assigned" && !coach) return <Preview state="changing" />;
  if (!coachInfo || !coach) return <Preview state="none" />;

  const t = training.data;
  const comments = coach.comment || [];
  return (
    <main className="playerUtility coachDeskPlayer">
      {reviewOpen && <ReviewDialog coach={coach} mine={t?.myReview} onClose={() => setReviewOpen(false)} />}
      {header}
      <CoachCard coach={coach} mine={t?.myReview} onReview={() => setReviewOpen(true)} />
      <div className="trainingGrid">
        <ClassesPanel t={t} loading={training.isLoading} />
        <ProgressPanel t={t} loading={training.isLoading} />
      </div>
      <MessagesPanel t={t} loading={training.isLoading} />
      <section className="coachReviews">
        <header><div><small>PLAYER FEEDBACK</small><h2>Reviews</h2></div><strong>{comments.length} review{comments.length === 1 ? "" : "s"}</strong></header>
        {!comments.length ? <p className="coachMuted">No reviews yet. After a few sessions, share what&apos;s working for your game.</p> : (
          <div>{comments.slice().reverse().map((item, index) => (
            <article key={item._id || index}>
              <span>{(item.userID?.fullName || "P").charAt(0)}</span>
              <div><header><strong>{(item.userID?.fullName || "ATP player").split(" ")[0]}</strong><small>{item.rating}/5 <Icon icon="solar:star-bold" /></small></header><p>{item.comment}</p></div>
            </article>
          ))}</div>
        )}
      </section>
    </main>
  );
}
