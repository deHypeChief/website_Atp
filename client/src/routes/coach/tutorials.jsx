/* eslint-disable react/prop-types */
import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Icon } from "@iconify/react";
import {
  deleteCoachTutorial, getCoachTutorials, problem, putVideo, startCoachTutorial, submitCoachTutorial,
  updateCoachTutorial, uploadCoachTutorialPoster,
} from "../../libs/api/coach.api";
import { CoachHeader, Empty, Loading, Note, dateOnly } from "./ui";

const STATUS = { pending: "Waiting for review", approved: "On the website", changes: "Needs a change" };
const TAG = { pending: "requested", approved: "ok", changes: "miss" };
const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`;

/** Reads the video's length and grabs a still from about a third of the way in, all in the browser. */
function readVideo(file) {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const v = document.createElement("video");
    v.preload = "metadata"; v.muted = true; v.playsInline = true; v.src = url;
    const done = (out) => { URL.revokeObjectURL(url); resolve(out); };
    v.onerror = () => done({ duration: 0, poster: null });
    v.onloadedmetadata = () => { v.currentTime = Math.min(Math.max(1, v.duration / 3), Math.max(0, v.duration - 0.1)); };
    v.onseeked = () => {
      try {
        const scale = Math.min(1, 1280 / Math.max(v.videoWidth, v.videoHeight));
        const c = document.createElement("canvas");
        c.width = Math.round(v.videoWidth * scale); c.height = Math.round(v.videoHeight * scale);
        c.getContext("2d").drawImage(v, 0, 0, c.width, c.height);
        c.toBlob((blob) => done({ duration: v.duration || 0, poster: blob }), "image/jpeg", 0.85);
      } catch { done({ duration: v.duration || 0, poster: null }); }
    };
    setTimeout(() => done({ duration: v.duration || 0, poster: null }), 15000);
  });
}

function TutorialForm({ meta, onDone }) {
  const [f, setF] = useState({ title: "", description: "", topic: meta.topics[0], level: meta.levels[0] });
  const [file, setFile] = useState(null);
  const [progress, setProgress] = useState(null);
  const [error, setError] = useState("");
  const busy = progress !== null;
  const maxMb = Math.round(meta.maxBytes / 1024 / 1024);

  useEffect(() => {
    if (!busy) return;
    const warn = (e) => { e.preventDefault(); };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [busy]);

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    if (!file) return setError("Choose the video file.");
    if (file.size > meta.maxBytes) return setError(`That file is ${Math.round(file.size / 1024 / 1024)} MB. Videos can be up to ${maxMb} MB, so export it at 1080p or lower.`);
    const type = file.type || (/\.mov$/i.test(file.name) ? "video/quicktime" : /\.webm$/i.test(file.name) ? "video/webm" : "video/mp4");
    setProgress(0);
    try {
      const { duration, poster } = await readVideo(file);
      if (duration > meta.maxSeconds) throw new Error(`That video is ${mmss(duration)} long. Tutorials can be up to ${meta.maxSeconds / 60} minutes.`);
      const started = await startCoachTutorial({ ...f, title: f.title.trim(), description: f.description.trim(), contentType: type, sizeBytes: file.size });
      await putVideo(started.uploadUrl, file, started.uploadHeaders, (p) => setProgress(p));
      if (poster) await uploadCoachTutorialPoster(started.tutorial.id, poster).catch(() => null);
      const sent = await submitCoachTutorial(started.tutorial.id, duration);
      onDone(sent.message);
    } catch (err) {
      setError(problem(err, err?.message || "The video couldn't upload. Try again."));
      setProgress(null);
    }
  };

  return (
    <form className="classForm tutorialForm" onSubmit={submit}>
      <label>Title<input required minLength={4} maxLength={100} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="e.g. Split-step timing for faster returns" disabled={busy} /></label>
      <div className="classFormRow">
        <label>Topic<select value={f.topic} onChange={(e) => setF({ ...f, topic: e.target.value })} disabled={busy}>{meta.topics.map((t) => <option key={t}>{t}</option>)}</select></label>
        <label>Who it’s for<select value={f.level} onChange={(e) => setF({ ...f, level: e.target.value })} disabled={busy}>{meta.levels.map((t) => <option key={t}>{t}</option>)}</select></label>
      </div>
      <label>What players will learn (optional)<textarea rows={3} maxLength={1000} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} placeholder="One or two sentences: the cue, the drill, and how to practise it." disabled={busy} /></label>
      <label className="tutorialFile">
        <Icon icon="solar:videocamera-add-linear" />
        <span>{file ? `${file.name} · ${Math.round(file.size / 1024 / 1024)} MB` : "Choose the video"}</span>
        <small>MP4, MOV or WebM, up to {maxMb} MB and {meta.maxSeconds / 60} minutes. Landscape works best.</small>
        <input type="file" accept="video/mp4,video/quicktime,video/webm" disabled={busy} onChange={(e) => setFile(e.target.files?.[0] || null)} />
      </label>
      {busy && <div className="tutorialProgress" role="progressbar" aria-valuenow={Math.round(progress * 100)} aria-valuemin={0} aria-valuemax={100}>
        <i style={{ width: `${Math.round(progress * 100)}%` }} /><span>{progress < 1 ? `Uploading… ${Math.round(progress * 100)}%` : "Finishing…"} Keep this page open.</span>
      </div>}
      {error && <p className="coachFormError">{error}</p>}
      <div className="coachFormActions"><button type="submit" disabled={busy}>{busy ? "Uploading…" : "Upload and send for review"}</button></div>
    </form>
  );
}

function TutorialRow({ t, meta, onMsg }) {
  const qc = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [f, setF] = useState({ title: t.title, description: t.description, topic: t.topic, level: t.level });
  const [confirm, setConfirm] = useState(false);
  const refresh = () => qc.invalidateQueries({ queryKey: ["coach", "tutorials"] });
  const save = useMutation({ mutationFn: (body) => updateCoachTutorial(t.id, body), onSuccess: (r) => { onMsg({ text: r.message }); setEditing(false); refresh(); }, onError: (e) => onMsg({ error: true, text: problem(e) }) });
  const remove = useMutation({ mutationFn: () => deleteCoachTutorial(t.id), onSuccess: (r) => { onMsg({ text: r.message }); refresh(); }, onError: (e) => onMsg({ error: true, text: problem(e) }) });
  const video = useRef(null);
  return (
    <article className={`tutorialRow is-${t.status}`}>
      <video ref={video} src={t.videoUrl} poster={t.posterUrl || undefined} controls preload="none" playsInline />
      <div className="tutorialInfo">
        <header><strong>{t.title}</strong><em className={`coachTag ${TAG[t.status]}`}>{STATUS[t.status]}</em></header>
        <p className="coachMuted">{t.topic} · {t.level} · {mmss(t.durationSec)} · sent {dateOnly(t.submittedAt || t.createdAt)}{t.status === "approved" ? ` · ${t.views} views` : ""}</p>
        {t.status === "changes" && t.reviewNote && <p className="tutorialNote"><Icon icon="solar:chat-round-line-linear" /> {t.reviewNote}</p>}
        {editing ? (
          <form className="classForm" onSubmit={(e) => { e.preventDefault(); save.mutate({ ...f, title: f.title.trim(), description: f.description.trim(), resubmit: t.status === "changes" }); }}>
            <label>Title<input required minLength={4} maxLength={100} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></label>
            <div className="classFormRow">
              <label>Topic<select value={f.topic} onChange={(e) => setF({ ...f, topic: e.target.value })}>{meta.topics.map((x) => <option key={x}>{x}</option>)}</select></label>
              <label>Who it’s for<select value={f.level} onChange={(e) => setF({ ...f, level: e.target.value })}>{meta.levels.map((x) => <option key={x}>{x}</option>)}</select></label>
            </div>
            <label>What players will learn<textarea rows={3} maxLength={1000} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></label>
            <div className="coachFormActions"><button type="button" className="coachGhost" onClick={() => setEditing(false)}>Back</button><button type="submit" disabled={save.isPending}>{t.status === "changes" ? "Save and send back for review" : "Save"}</button></div>
          </form>
        ) : (
          <div className="coachFormActions tutorialActions">
            {t.status === "approved" && <a className="coachGhost" href={`/vault/tutorials/${t.id}`} target="_blank" rel="noreferrer"><Icon icon="solar:eye-linear" />View on the website</a>}
            {t.status !== "approved" && <button type="button" className="coachGhost" onClick={() => setEditing(true)}>{t.status === "changes" ? "Fix and resubmit" : "Edit details"}</button>}
            {!confirm ? <button type="button" className="isDanger" onClick={() => setConfirm(true)}>Delete</button>
              : <><span className="coachMuted">Delete this video for good?</span><button type="button" className="isDanger" disabled={remove.isPending} onClick={() => remove.mutate()}>Yes, delete</button><button type="button" className="coachGhost" onClick={() => setConfirm(false)}>Keep</button></>}
          </div>
        )}
      </div>
    </article>
  );
}

export default function CoachTutorials() {
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({ queryKey: ["coach", "tutorials"], queryFn: getCoachTutorials });
  const [adding, setAdding] = useState(false);
  const [msg, setMsg] = useState(null);
  if (isLoading || !data) return <main className="playerUtility"><Loading text="Loading your tutorials…" /></main>;
  const meta = { topics: data.topics, levels: data.levels, maxBytes: data.maxBytes, maxSeconds: data.maxSeconds };
  return (
    <main className="playerUtility coachPage">
      <CoachHeader eyebrow="FREE WEEKLY LESSON" title="Tutorials" text="Each week, film one short lesson on a part of the game. The ATP team reviews it, then it goes free on the website under Coach tutorials, with your name on it." />
      <section className={`tutorialWeek ${data.thisWeek ? "done" : ""}`}>
        <Icon icon={data.thisWeek ? "solar:check-circle-bold" : "solar:calendar-mark-linear"} />
        <div><strong>{data.thisWeek ? "This week's tutorial is in. Thank you!" : "You haven't posted this week's tutorial yet."}</strong><span>A week runs Monday to Sunday.</span></div>
        {!adding && <button type="button" onClick={() => setAdding(true)}><Icon icon="solar:upload-linear" />Post a tutorial</button>}
      </section>
      <Note msg={msg} />
      {adding && <section className="coachPanel"><h2 className="coachLabel">New tutorial</h2><TutorialForm meta={meta} onDone={(text) => { setMsg({ text }); setAdding(false); qc.invalidateQueries({ queryKey: ["coach", "tutorials"] }); }} /></section>}
      {!data.tutorials.length && !adding
        ? <Empty icon="solar:videocamera-record-linear" title="No tutorials yet." text="Post your first lesson. Two to eight minutes on one clear idea works best." />
        : <div className="tutorialList">{data.tutorials.map((t) => <TutorialRow key={t.id} t={t} meta={meta} onMsg={setMsg} />)}</div>}
    </main>
  );
}
