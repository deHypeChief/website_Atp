/* eslint-disable react/prop-types */
import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { Icon } from "@iconify/react";
import logo from "../../libs/images/logo.svg";
import coachPhoto from "../../assets/brand/club-community.jpg";
import { coachForgot, coachLogin, coachSession, coachSetPassword, problem, saveCoachSession } from "../../libs/api/coach.api";
import "../../libs/styles/coach-portal.css";

export function CoachAuthShell({ eyebrow, title, text, children, wide = false }) {
  useEffect(() => {
    const footer = document.querySelector("footer");
    if (footer) footer.style.display = "none";
    return () => { if (footer) footer.style.display = ""; };
  }, []);
  return (
    <main className={`coachAuth coachAuthSplit${wide ? " coachAuthWide" : ""}`}>
      <section>
        <Link to="/" className="coachAuthLogo"><img src={logo} alt="ATP International" /></Link>
        <span>{eyebrow}</span>
        <h1>{title}</h1>
        <p>{text}</p>
        {children}
      </section>
      <aside className="coachAuthArt" aria-hidden="true">
        <img src={coachPhoto} alt="" />
        <span />
        <div><small>Coach with ATP</small><h2>Shape the next generation.</h2></div>
      </aside>
    </main>
  );
}

function PasswordField({ label, value, onChange, autoComplete }) {
  const [show, setShow] = useState(false);
  return (
    <label>{label}
      <span className="coachPassword">
        <input type={show ? "text" : "password"} required value={value} onChange={(e) => onChange(e.target.value)} autoComplete={autoComplete} />
        <button type="button" onClick={() => setShow(!show)} aria-label={show ? "Hide password" : "Show password"}><Icon icon={show ? "solar:eye-closed-linear" : "solar:eye-linear"} /></button>
      </span>
    </label>
  );
}

export function CoachLogin() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [form, setForm] = useState({ email: "", password: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(params.get("ended") ? "Your session ended. Please sign in again." : "");
  useEffect(() => { if (coachSession()) navigate("/coach", { replace: true }); }, [navigate]);
  const submit = async (e) => {
    e.preventDefault(); setBusy(true); setError("");
    try { saveCoachSession(await coachLogin(form.email.trim(), form.password)); navigate("/coach", { replace: true }); }
    catch (err) { setError(problem(err)); }
    finally { setBusy(false); }
  };
  return (
    <CoachAuthShell eyebrow="COACH PORTAL" title="Coach sign in" text="Your players, class times, progress reports and reviews in one place.">
      <form onSubmit={submit} className="coachAuthForm">
        <label>Email<input type="email" required autoComplete="username" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></label>
        <PasswordField label="Password" autoComplete="current-password" value={form.password} onChange={(v) => setForm({ ...form, password: v })} />
        {error && <p className="coachFormError" role="alert">{error}</p>}
        <button type="submit" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</button>
      </form>
      <div className="coachAuthLinks">
        <Link to={`/coach/setup${form.email ? `?email=${encodeURIComponent(form.email)}&forgot=1` : "?forgot=1"}`}>Forgot password?</Link>
        <Link to="/coach/setup">I have an invite code</Link>
      </div>
      <p className="coachAuthNote">Playing, not coaching? <Link to="/login">Player sign in</Link>. A coach looking for students? <Link to="/coach/apply">Apply to coach with ATP</Link></p>
    </CoachAuthShell>
  );
}

/** Set a password from an invite or reset code. Can also send a new code. */
export function CoachSetup() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [form, setForm] = useState({ email: params.get("email") || "", code: "", password: "", confirm: "" });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const forgot = params.get("forgot") === "1";
  const sendCode = async () => {
    if (!form.email.trim()) { setMsg({ error: true, text: "Enter your email first." }); return; }
    setBusy(true); setMsg(null);
    try { setMsg({ text: (await coachForgot(form.email.trim())).message }); }
    catch (err) { setMsg({ error: true, text: problem(err) }); }
    finally { setBusy(false); }
  };
  const submit = async (e) => {
    e.preventDefault();
    if (form.password !== form.confirm) { setMsg({ error: true, text: "The two passwords don't match." }); return; }
    setBusy(true); setMsg(null);
    try { saveCoachSession(await coachSetPassword(form.email.trim(), form.code, form.password)); navigate("/coach", { replace: true }); }
    catch (err) { setMsg({ error: true, text: problem(err) }); }
    finally { setBusy(false); }
  };
  return (
    <CoachAuthShell eyebrow="COACH PORTAL" title={forgot ? "Reset your password" : "Set your password"}
      text={forgot ? "We'll email you a 6-digit code. Enter it here with your new password." : "Enter the 6-digit code from your invite email, then choose a password."}>
      <form onSubmit={submit} className="coachAuthForm">
        <label>Email<input type="email" required autoComplete="username" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></label>
        {forgot && <button type="button" className="coachGhost" onClick={sendCode} disabled={busy}>Email me a code</button>}
        <label>6-digit code<input inputMode="numeric" autoComplete="one-time-code" required maxLength={8} value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} /></label>
        <PasswordField label="New password (8+ characters)" autoComplete="new-password" value={form.password} onChange={(v) => setForm({ ...form, password: v })} />
        <PasswordField label="Type it again" autoComplete="new-password" value={form.confirm} onChange={(v) => setForm({ ...form, confirm: v })} />
        {msg && <p className={msg.error ? "coachFormError" : "coachFormOk"} role={msg.error ? "alert" : "status"}>{msg.text}</p>}
        <button type="submit" disabled={busy}>{busy ? "Saving…" : "Save password and sign in"}</button>
      </form>
      <div className="coachAuthLinks">
        {!forgot && <Link to={`/coach/setup?forgot=1${form.email ? `&email=${encodeURIComponent(form.email)}` : ""}`}>Code expired? Get a new one</Link>}
        <Link to="/coach/login">Back to sign in</Link>
      </div>
    </CoachAuthShell>
  );
}
