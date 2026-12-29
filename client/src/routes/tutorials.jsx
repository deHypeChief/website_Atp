import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Icon } from "@iconify/react";
import { getTutorials } from "../libs/api/api.endpoints";
import { PageHero } from "../components/system/system";
import { useCopy } from "../libs/hooks/use-copy";
import VaultTabs from "../components/vault/tabs";
import TutorialCard from "../components/vault/tutorialCard";
import heroImage from "../assets/brand/pro-serve.jpg";
import "../libs/styles/vault.css";

/** Free weekly lessons from ATP coaches, reviewed by the ATP team before they appear here. */
export default function TutorialsPage() {
  const copy = useCopy();
  const { data, isLoading, isError, refetch } = useQuery({ queryKey: ["tutorials"], queryFn: getTutorials, staleTime: 300000 });
  const list = useMemo(() => data?.tutorials || [], [data]);
  const [topic, setTopic] = useState("All");
  const topics = useMemo(() => {
    const counts = new Map();
    for (const t of list) counts.set(t.topic, (counts.get(t.topic) || 0) + 1);
    return [...counts.entries()];
  }, [list]);
  const shown = topic === "All" ? list : list.filter((t) => t.topic === topic);

  return <main className="vaultPage">
    <PageHero compact eyebrow={copy("tutorials.hero.eyebrow", "Picture vault")} title={copy("tutorials.hero.title", "Free lessons from our coaches.")} text={copy("tutorials.hero.text", "Every week our coaches film a short lesson on one part of the game. Watch, take one cue to court, and come back next week for another.")} image={heroImage} />
    <section className="vaultShell atpShell">
      <VaultTabs />
      {isLoading
        ? <div className="vaultGrid">{Array.from({ length: 6 }, (_, i) => <i className="vaultSkeleton" key={i} />)}</div>
        : isError
          ? <div className="vaultEmpty"><Icon icon="solar:cloud-cross-linear" /><h2>The tutorials didn’t load.</h2><p>Check your connection and try again.</p><button className="vaultRetry" onClick={() => refetch()}>Try again</button></div>
          : !list.length
            ? <div className="vaultEmpty"><Icon icon="solar:videocamera-record-linear" /><h2>The first lessons are on their way.</h2><p>Our coaches are filming their first tutorials. Check back soon.</p><Link className="vaultRetry" to="/coaching">Meet our coaches</Link></div>
            : <>
              <div className="vaultTop">
                <p className="vaultCount">{list.length} {list.length === 1 ? "lesson" : "lessons"}</p>
                {topics.length > 1 && <div className="vaultTags" role="group" aria-label="Filter by topic">
                  {[["All", list.length], ...topics].map(([name, count]) => <button key={name} className={topic === name ? "on" : ""} aria-pressed={topic === name} onClick={() => setTopic(name)}>{name}<span>{count}</span></button>)}
                </div>}
              </div>
              <div className="vaultGrid">{shown.map((t) => <TutorialCard key={t.id} t={t} />)}</div>
            </>}
    </section>
  </main>;
}
