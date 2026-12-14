/* eslint-disable react/prop-types */
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Icon } from "@iconify/react";
import { getMyTraining, getUserCoachData, postComment } from "../../libs/api/api.endpoints";
import { PlayerEmpty, PlayerLoading, PlayerPageHeader } from "../../components/system/player-system";
import { ProgressTrend, ReportNotes, SkillBars, shortDate } from "../../components/progress/progress";
import { coachMeta } from "../../libs/trainingPrice";
import "../../libs/styles/coach-portal.css";

const header = <PlayerPageHeader eyebrow="YOUR TRAINING TEAM" title="My coach" text="Your coach, your class times and how your game is progressing." />;
const fullWhen = (d) => new Date(d).toLocaleString(undefined, { weekday: "long", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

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
  const retry = <button type="button" className="coachPrimary" onClick={() => { setSlow(false); query.refetch(); training.refetch(); }}>Try again</button>;

  if (query.isLoading && !slow) return <main className="playerUtility">{header}<PlayerLoading text="Loading your coach…" /></main>;
  if (query.isLoading || query.isError) return (
    <main className="playerUtility">{header}
      <div className="playerEmpty"><Icon icon="solar:refresh-circle-linear" /><h2>{query.isError ? "We couldn't load your coach." : "This is taking longer than usual."}</h2><p>Check your connection, then try again.</p>{retry}</div>
    </main>
  );
  if (coachInfo?.status === "Pending") return <main className="playerUtility">{header}<PlayerEmpty icon="solar:clock-circle-linear" title="Your coach is being assigned." text="Your training payment went through. The ATP team is matching you with a coach for your level. You'll get a notification and an email as soon as it's done." /></main>;
  if (coachInfo?.status === "Assigned" && !coach) return <main className="playerUtility">{header}<PlayerEmpty icon="solar:user-cross-rounded-linear" title="Your coach is changing." text="Your previous coach is no longer available. The ATP team will assign you a new coach and let you know." /></main>;
  if (!coachInfo || !coach) return <main className="playerUtility">{header}<PlayerEmpty icon="solar:user-plus-linear" title="You don't have a coach yet." text="Choose a training plan and pick your coach, or we'll match you with one for your level." to="/membership/adult" label="See training plans" /></main>;

  const t = training.data;
  const comments = coach.comment || [];
  const mine = t?.myReview;
  const assessments = t?.assessments || [];
  const meta = coachMeta(coach);

  return (
    <main className="playerUtility coachDeskPlayer">
      {reviewOpen && <ReviewDialog coach={coach} mine={mine} onClose={() => setReviewOpen(false)} />}
      {header}
      <section className="assignedCoach">
        <div>{coach.imageUrl ? <img src={coach.imageUrl} alt={coach.coachName} /> : <span>{coach.coachName?.charAt(0)}</span>}</div>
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
          <button onClick={() => setReviewOpen(true)}>{mine ? "Update your review" : "Add your review"} <Icon icon="solar:arrow-right-linear" /></button>
        </section>
      </section>

      <div className="trainingGrid">
        <section className="coachPanel">
          <header><h2>Your classes</h2>{t?.attendance?.done > 0 && <span className="coachMuted">Attended {t.attendance.attended} of {t.attendance.done}</span>}</header>
          {training.isLoading ? <PlayerLoading text="Loading classes…" /> : !t?.upcoming?.length ? (
            <p className="coachMuted">Your coach hasn't set class times yet. When they do, they show here and you'll get a reminder the day before.</p>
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

        <section className="coachPanel">
          <header><h2>Your progress</h2>{assessments[0] && <span className="coachMuted">Latest {shortDate(assessments[0].date)}</span>}</header>
          {training.isLoading ? <PlayerLoading text="Loading progress…" /> : !assessments.length ? (
            <p className="coachMuted">After a few sessions your coach scores your strokes, movement and match play from 1 to 5. Your reports show here.</p>
          ) : (
            <>
              <SkillBars skills={t.skills} latest={assessments[0]} previous={assessments[1]} />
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
                  <details className="playerRegister"><summary>Earlier reports ({assessments.length - 1})</summary>
                    <ol className="assessHistory">{assessments.slice(1).map((a) => <li key={a._id}><header><strong>{shortDate(a.date)}</strong><span>{a.coach?.coachName?.trim()}</span></header><p className="assessScores">{t.skills.filter((s) => a.scores?.[s.key]).map((s) => `${s.label} ${a.scores[s.key]}`).join(" · ")}</p><ReportNotes a={a} /></li>)}</ol>
                  </details>
                </>
              )}
            </>
          )}
        </section>
      </div>

      <section className="coachReviews">
        <header><div><small>PLAYER FEEDBACK</small><h2>Reviews</h2></div><strong>{comments.length} review{comments.length === 1 ? "" : "s"}</strong></header>
        {!comments.length ? <PlayerEmpty icon="solar:chat-round-linear" title="No reviews yet." text="After a few sessions, share what is working for your game." /> : (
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
