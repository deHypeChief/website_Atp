import { PageHero } from "../components/system/system";
import Leaderboard from "../components/leaderboard/leaderboard";
import { useCopy } from "../libs/hooks/use-copy";
import heroImage from "../assets/brand/hero-pro-player.jpg";

/** Public standings. The same board appears in the player dashboard at /u/leaderboard. */
export default function LeaderboardPage() {
  const copy = useCopy();
  return <main className="ledPage">
    <PageHero
      compact
      eyebrow={copy("leaderboard.hero.eyebrow", "ATP standings")}
      title={copy("leaderboard.hero.title", "The leaderboard.")}
      text={copy("leaderboard.hero.text", "Every ATP player ranked on the points they have won. Medals go to the top three.")}
      image={heroImage}
    />
    <section className="ledSection atpShell">
      <Leaderboard variant="public" />
      <p className="ledFootnote">{copy("leaderboard.note", "Points come from how far you go. A tournament match won earns 10 in the Round of 16, 20 in a quarter-final, 35 in a semi-final and 50 in the final, plus 25 for the champion. A friendly won earns 5. Players level on points are split by wins, then game difference (games won minus games lost).")}</p>
    </section>
  </main>;
}
