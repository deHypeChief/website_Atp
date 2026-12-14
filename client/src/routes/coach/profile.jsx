import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Icon } from "@iconify/react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { changeCoachPassword, getCoachMe, problem, saveCoachMe } from "../../libs/api/coach.api";
import { AGE_GROUPS, Avatar, ChipPicker, CoachHeader, Loading, Note, PLAYER_LEVELS, SPECIALTIES, TagInput } from "./ui";

export default function CoachProfile() {
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({ queryKey: ["coach", "me"], queryFn: getCoachMe });
  const [f, setF] = useState(null);
  const [msg, setMsg] = useState(null);
  const [pw, setPw] = useState({ current: "", next: "" });
  const [pwMsg, setPwMsg] = useState(null);
  const [showPw, setShowPw] = useState(false);
  useEffect(() => {
    if (!data || f) return;
    const c = data.coach;
    setF({ title: c.title || "", bioInfo: c.bioInfo || "", phone: c.phone || "", experienceYears: c.experienceYears || 0, playerLevels: c.playerLevels || [], ageGroups: c.ageGroups || [], specialties: c.specialties || [], certifications: c.certifications || [], venues: c.venues || [], availability: c.availability || "" });
  }, [data, f]);
  const save = useMutation({ mutationFn: () => saveCoachMe(f), onSuccess: (r) => { setMsg({ text: r.message }); qc.invalidateQueries({ queryKey: ["coach"] }); }, onError: (e) => setMsg({ error: true, text: problem(e) }) });
  const pass = useMutation({ mutationFn: () => changeCoachPassword(pw.current, pw.next), onSuccess: (r) => { setPwMsg({ text: r.message }); setPw({ current: "", next: "" }); }, onError: (e) => setPwMsg({ error: true, text: problem(e) }) });
  if (isLoading || !data || !f) return <main className="playerUtility"><Loading text="Loading your profile…" /></main>;
  const c = data.coach;
  const set = (k) => (v) => setF({ ...f, [k]: v });
  return (
    <main className="playerUtility coachPage">
      <CoachHeader eyebrow="MY PROFILE" title="Profile" text="What players see on your page on the website. Your name, email, photo and plan tier are managed by the ATP team."
        action={<Link className="coachGhost" to={`/coaching/${c._id}`} target="_blank"><Icon icon="solar:eye-linear" />View public page</Link>} />
      <section className="coachPanel coachProfileHead">
        <Avatar name={c.coachName} picture={c.imageUrl} size="lg" />
        <div><strong>{c.coachName}</strong><span>{c.email}</span><span className="coachMuted">{c.level} tier · {c.active === false ? "Hidden from the website" : "Shown on the website"}</span></div>
      </section>
      <form className="coachPanel profileForm" onSubmit={(e) => { e.preventDefault(); setMsg(null); save.mutate(); }}>
        <div className="classFormRow">
          <label>Title<input maxLength={60} value={f.title} onChange={(e) => set("title")(e.target.value)} placeholder="e.g. Head junior coach" /></label>
          <label>Years coaching<input type="number" min={0} max={70} value={f.experienceYears} onChange={(e) => set("experienceYears")(e.target.value)} /></label>
        </div>
        <label>About you<textarea rows={5} maxLength={1500} value={f.bioInfo} onChange={(e) => set("bioInfo")(e.target.value)} /></label>
        <ChipPicker label="Player levels you coach" options={PLAYER_LEVELS} value={f.playerLevels} onChange={set("playerLevels")} />
        <ChipPicker label="Age groups" options={AGE_GROUPS} value={f.ageGroups} onChange={set("ageGroups")} />
        <ChipPicker label="What you train" options={SPECIALTIES} value={f.specialties} onChange={set("specialties")} />
        <TagInput label="Qualifications" value={f.certifications} onChange={set("certifications")} placeholder="e.g. ITF Level 2" />
        <TagInput label="Courts and venues" value={f.venues} onChange={set("venues")} placeholder="e.g. Teslim Balogun Stadium, Court 2" />
        <label>When you coach<input maxLength={200} value={f.availability} onChange={(e) => set("availability")(e.target.value)} placeholder="e.g. Weekday evenings, Saturday mornings" /></label>
        <label>Phone (only the ATP team sees this)<input type="tel" maxLength={30} value={f.phone} onChange={(e) => set("phone")(e.target.value)} /></label>
        <Note msg={msg} />
        <div className="coachFormActions"><button type="submit" disabled={save.isPending}>{save.isPending ? "Saving…" : "Save profile"}</button></div>
      </form>
      <form className="coachPanel profileForm" onSubmit={(e) => { e.preventDefault(); setPwMsg(null); pass.mutate(); }}>
        <header><h2>Change password</h2></header>
        <div className="classFormRow">
          <label>Current password<input type={showPw ? "text" : "password"} required autoComplete="current-password" value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} /></label>
          <label>New password (8+ characters)<input type={showPw ? "text" : "password"} required minLength={8} autoComplete="new-password" value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} /></label>
        </div>
        <label className="coachCheck"><input type="checkbox" checked={showPw} onChange={(e) => setShowPw(e.target.checked)} />Show passwords</label>
        <Note msg={pwMsg} />
        <div className="coachFormActions"><button type="submit" disabled={pass.isPending}>Change password</button></div>
      </form>
    </main>
  );
}
