import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { getCoachApplyInfo, getCoachPaymentStatus, problem, sendCoachApplication, uploadCoachApplyPhoto } from "../../libs/api/coach.api";
import { CoachAuthShell } from "./login";
import "../../libs/styles/coach-portal.css";

const naira = (n) => `₦${Math.round(n || 0).toLocaleString("en-NG")}`;
const list = (text) => text.split(",").map((s) => s.trim()).filter(Boolean);

/** Independent coaches apply here and pay the coach fee; ATP reviews and approves. */
export function CoachApply() {
  const [info, setInfo] = useState(null);
  const [form, setForm] = useState({ coachName: "", email: "", phone: "", title: "", experienceYears: "", certifications: "", specialties: "", venues: "", availability: "", bioInfo: "", imageUrl: "", agree: false });
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);
  useEffect(() => { getCoachApplyInfo().then(setInfo).catch(() => setInfo({ open: false, failed: true })); }, []);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value });
  const photo = async (file) => {
    if (!file) return;
    setUploading(true); setError("");
    try { const r = await uploadCoachApplyPhoto(file); setForm((f) => ({ ...f, imageUrl: r.imageUrl })); }
    catch (err) { setError(problem(err, "The photo didn't upload. Try a smaller JPG or PNG.")); }
    finally { setUploading(false); }
  };
  const submit = async (e) => {
    e.preventDefault(); setError("");
    if (!form.imageUrl) { setError("Add a photo of yourself for your profile."); return; }
    setBusy(true);
    try {
      const r = await sendCoachApplication({ ...form, experienceYears: Number(form.experienceYears) || 0, certifications: list(form.certifications), specialties: list(form.specialties), venues: list(form.venues) });
      if (r.paymentUrl) { window.location.assign(r.paymentUrl); return; }
      setSent(true);
    } catch (err) { setError(problem(err)); setBusy(false); }
  };
  if (!info) return <CoachAuthShell eyebrow="COACH WITH ATP" title="Apply to coach" text="Loading…" />;
  if (!info.open) return (
    <CoachAuthShell eyebrow="COACH WITH ATP" title="Apply to coach" text={info.failed ? "We couldn't load the application. Check your connection and try again." : "We aren't taking new coach applications right now. Please check back soon."}>
      <p className="coachAuthNote"><Link to="/coaching">See our coaches</Link></p>
    </CoachAuthShell>
  );
  if (sent) return <CoachAuthShell eyebrow="COACH WITH ATP" title="Application sent" text="Thanks. We'll review it and reply by email, usually within 5 working days." />;
  const yearly = info.period === "yearly";
  return (
    <CoachAuthShell wide eyebrow="COACH WITH ATP" title="Apply to coach"
      text={`Independent coaches can join ATP to find students. ${info.amount > 0 ? `The fee is ${naira(info.amount)}${yearly ? " a year" : ", paid once"}. ` : ""}${info.note || ""}`}>
      <form onSubmit={submit} className="coachAuthForm">
        <label>Full name<input required value={form.coachName} onChange={set("coachName")} autoComplete="name" /></label>
        <div className="coachApplyRow">
          <label>Email<input type="email" required value={form.email} onChange={set("email")} autoComplete="email" /></label>
          <label>Phone<input type="tel" required value={form.phone} onChange={set("phone")} autoComplete="tel" /></label>
        </div>
        <div className="coachApplyRow">
          <label>Title<input value={form.title} onChange={set("title")} placeholder="e.g. Junior development coach" /></label>
          <label>Years coaching<input type="number" min={0} max={70} value={form.experienceYears} onChange={set("experienceYears")} /></label>
        </div>
        <label>Certifications<input value={form.certifications} onChange={set("certifications")} placeholder="e.g. ITF Level 1, NTF certified (separate with commas)" /></label>
        <label>What you coach best<input value={form.specialties} onChange={set("specialties")} placeholder="e.g. Juniors, beginners, serve technique" /></label>
        <label>Where you coach<input value={form.venues} onChange={set("venues")} placeholder="e.g. Moshood Abiola Stadium, Abuja" /></label>
        <label>When you&apos;re available<input value={form.availability} onChange={set("availability")} placeholder="e.g. Weekday evenings, Saturday mornings" /></label>
        <label>About you (shown on your profile)<textarea required minLength={20} maxLength={1500} rows={5} value={form.bioInfo} onChange={set("bioInfo")} placeholder="Your background, how you coach, and what players can expect." /></label>
        <div className="coachApplyPhoto">
          {form.imageUrl ? <img src={form.imageUrl} alt="" /> : <span>Photo</span>}
          <label className="coachGhost">{uploading ? "Uploading…" : form.imageUrl ? "Change photo" : "Add a photo"}<input type="file" accept="image/*" hidden onChange={(e) => photo(e.target.files?.[0])} /></label>
        </div>
        <label className="coachApplyAgree"><input type="checkbox" checked={form.agree} onChange={set("agree")} />
          <span>I coach independently and I&apos;m not employed by ATP. {info.amount > 0 && <>I&apos;ll pay {naira(info.amount)} now{yearly ? ", then every year to stay listed (if I don't renew within a week of the due date, my profile is hidden until I do)" : ""}. If ATP doesn&apos;t approve my application, the fee is refunded in full.</>} I agree to ATP&apos;s <a href="/terms" target="_blank" rel="noreferrer">Terms of use</a>, including the rules for coaches, and I&apos;ve read the <a href="/privacy" target="_blank" rel="noreferrer">Privacy policy</a>.</span>
        </label>
        {error && <p className="coachFormError" role="alert">{error}</p>}
        <button type="submit" disabled={busy || uploading || !form.agree}>{busy ? "Please wait…" : info.amount > 0 ? `Continue to pay ${naira(info.amount)}` : "Send application"}</button>
      </form>
      <p className="coachAuthNote">Already an ATP coach? <Link to="/coach/login">Sign in to the coach portal</Link>. Playing, not coaching? <Link to="/signup">Create a player account</Link></p>
    </CoachAuthShell>
  );
}

/** Paystack sends coaches back here after paying the application fee or a renewal. */
export function CoachApplyDone() {
  const [params] = useSearchParams();
  const reference = params.get("reference") || params.get("trxref") || "";
  const [state, setState] = useState(null);
  const [tries, setTries] = useState(0);
  useEffect(() => {
    if (!reference) { setState({ error: "We couldn't find your payment reference." }); return; }
    getCoachPaymentStatus(reference).then(setState).catch((err) => setState({ error: problem(err) }));
  }, [reference, tries]);
  if (!state) return <CoachAuthShell eyebrow="COACH WITH ATP" title="Checking your payment" text="One moment…" />;
  if (state.error) return <CoachAuthShell eyebrow="COACH WITH ATP" title="Something went wrong" text={state.error}><p className="coachAuthNote"><Link to="/coach/apply">Back to the application</Link></p></CoachAuthShell>;
  const renewal = state.kind === "renewal";
  if (state.paid) return (
    <CoachAuthShell eyebrow="COACH WITH ATP" title={renewal ? "Registration renewed" : "Application received"}
      text={renewal ? `Thanks. We've received ${naira(state.amount)} and your registration now runs for another year. We've emailed you a receipt.` : `Thanks. We've received ${naira(state.amount)} and your application. We'll review it and reply by email, usually within 5 working days. If we can't approve it, we refund the fee in full.`}>
      <p className="coachAuthNote">Your reference: {reference}. {renewal && <Link to="/coach">Back to the coach portal</Link>}</p>
    </CoachAuthShell>
  );
  return (
    <CoachAuthShell eyebrow="COACH WITH ATP" title={state.short ? "Payment didn't match" : "Payment not received yet"}
      text={state.short ? "The amount paid didn't match the fee, so nothing has been confirmed. ATP has been told and will contact you." : "If you've just paid, it can take a minute to come through. If you cancelled, you can try again."}>
      {!state.short && <div className="coachAuthForm"><button type="button" onClick={() => { setState(null); setTries(tries + 1); }}>Check again</button></div>}
      <p className="coachAuthNote">Your reference: {reference}. <Link to={renewal ? "/coach" : "/coach/apply"}>{renewal ? "Back to the coach portal" : "Back to the application"}</Link></p>
    </CoachAuthShell>
  );
}
