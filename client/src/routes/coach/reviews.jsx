import { Icon } from "@iconify/react";
import { useQuery } from "@tanstack/react-query";
import { getCoachReviews } from "../../libs/api/coach.api";
import { Avatar, CoachHeader, Empty, Loading, dateOnly } from "./ui";

export default function CoachReviews() {
  const { data, isLoading } = useQuery({ queryKey: ["coach", "reviews"], queryFn: getCoachReviews });
  if (isLoading || !data) return <main className="playerUtility"><Loading text="Loading reviews…" /></main>;
  const max = Math.max(1, ...data.spread.map((s) => s.count));
  return (
    <main className="playerUtility coachPage">
      <CoachHeader eyebrow="REVIEWS" title="Your ratings" text="What your players say. Each player can leave one review and update it later. Reviews show on your public profile." />
      {!data.count ? <Empty icon="solar:star-linear" title="No reviews yet." text="Your players can review you from My coach once they're training with you." /> : (
        <>
          <section className="coachPanel reviewSummary">
            <div className="reviewScore"><strong>{data.average.toFixed(1)}</strong><span aria-label={`${data.average.toFixed(1)} out of 5`}>{[1, 2, 3, 4, 5].map((n) => <Icon key={n} icon={n <= Math.round(data.average) ? "solar:star-bold" : "solar:star-linear"} />)}</span><small>{data.count} review{data.count === 1 ? "" : "s"}</small></div>
            <ul className="reviewSpread">
              {data.spread.map((s) => <li key={s.stars}><span>{s.stars} star{s.stars === 1 ? "" : "s"}</span><i><b style={{ width: `${(s.count / max) * 100}%` }} /></i><em>{s.count}</em></li>)}
            </ul>
          </section>
          <ul className="reviewList">
            {data.reviews.map((r) => (
              <li key={r._id}>
                <Avatar name={r.player.name} picture={r.player.picture} />
                <div>
                  <header><strong>{r.player.name}</strong><span className="reviewStars" aria-label={`${r.rating} out of 5`}>{[1, 2, 3, 4, 5].map((n) => <Icon key={n} icon={n <= r.rating ? "solar:star-bold" : "solar:star-linear"} />)}</span>{r.at && <time>{dateOnly(r.at)}</time>}</header>
                  <p>{r.comment}</p>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </main>
  );
}
