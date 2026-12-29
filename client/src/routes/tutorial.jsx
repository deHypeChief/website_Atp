import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Icon } from "@iconify/react";
import { countTutorialView, getTutorial } from "../libs/api/api.endpoints";
import TutorialCard from "../components/vault/tutorialCard";
import { albumDate } from "../components/vault/date";
import "../libs/styles/vault.css";

/** One coach tutorial: the video, what it teaches, the coach, and more lessons like it. */
export default function TutorialPage() {
  const { id } = useParams();
  const { data, isLoading, isError } = useQuery({ queryKey: ["tutorial", id], queryFn: () => getTutorial(id), staleTime: 300000, retry: (n, e) => e?.response?.status !== 404 && n < 2 });
  const [counted, setCounted] = useState(false);
  const [shared, setShared] = useState(false);
  const t = data?.tutorial;

  useEffect(() => {
    if (!t) return;
    const previous = document.title;
    document.title = `${t.title} · ATP coach tutorials`;
    return () => { document.title = previous; };
  }, [t]);

  // One view per tab, counted the first time the video starts.
  const onPlay = () => {
    if (counted || !t) return;
    setCounted(true);
    const k = `atp-viewed-${t.id}`;
    try { if (sessionStorage.getItem(k)) return; sessionStorage.setItem(k, "1"); } catch { /* private mode */ }
    countTutorialView(t.id);
  };

  const share = async () => {
    try {
      if (navigator.share) await navigator.share({ title: t.title, url: window.location.href });
      else { await navigator.clipboard.writeText(window.location.href); setShared(true); setTimeout(() => setShared(false), 2500); }
    } catch { /* closed the share sheet */ }
  };

  if (isLoading) return <main className="vaultPage"><section className="vaultShell atpShell tutorialWatch"><i className="vaultSkeleton" style={{ aspectRatio: "16/9" }} /></section></main>;
  if (isError || !t) return <main className="vaultPage"><section className="vaultShell atpShell"><div className="vaultEmpty"><Icon icon="solar:videocamera-record-linear" /><h2>Tutorial not found.</h2><p>It may have been taken down.</p><Link className="vaultRetry" to="/vault/tutorials">All tutorials</Link></div></section></main>;

  return <main className="vaultPage">
    <section className="vaultShell atpShell tutorialWatch">
      <Link to="/vault/tutorials" className="vaultBack"><Icon icon="solar:arrow-left-linear" />Coach tutorials</Link>
      <video className="tutorialVideo" src={t.videoUrl} poster={t.posterUrl || undefined} controls playsInline preload="metadata" onPlay={onPlay} />
      <div className="tutorialMeta">
        <div>
          <p className="vaultCardTags">{t.topic} · {t.level}</p>
          <h1>{t.title}</h1>
          <p className="vaultCardMeta">{albumDate(t.publishedAt)}{t.views > 0 ? ` · ${t.views.toLocaleString()} ${t.views === 1 ? "view" : "views"}` : ""}</p>
          {t.description && <p className="tutorialDesc">{t.description}</p>}
          <button className="tutorialShare" onClick={share}><Icon icon="solar:share-linear" />{shared ? "Link copied" : "Share lesson"}</button>
        </div>
        {t.coach && <Link to={`/coaching/${t.coach.id}`} className="tutorialCoach">
          {t.coach.photo ? <img src={t.coach.photo} alt="" /> : <span><Icon icon="solar:user-rounded-linear" /></span>}
          <div><small>Your coach</small><strong>{t.coach.name}</strong>{t.coach.title && <em>{t.coach.title}</em>}<b>Train with {t.coach.name.replace(/^coach\s+/i, "").split(" ")[0]} <Icon icon="solar:arrow-right-linear" /></b></div>
        </Link>}
      </div>
      {data.more?.length > 0 && <>
        <h2 className="tutorialMoreTitle">More lessons</h2>
        <div className="vaultGrid">{data.more.map((m) => <TutorialCard key={m.id} t={m} />)}</div>
      </>}
    </section>
  </main>;
}
