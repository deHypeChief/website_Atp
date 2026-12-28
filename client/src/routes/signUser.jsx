/* eslint-disable react/prop-types, react-hooks/exhaustive-deps */
import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useMutation } from "@tanstack/react-query";
import { Icon } from "@iconify/react";
import { useAuth } from "../libs/hooks/use-auth";
import { completeAuthRedirect } from "../libs/shop";
import { confirmEmail, resendEmailCode } from "../libs/api/api.endpoints";
import { STOCK } from "../libs/stock";
import { StockPhoto } from "../components/system/system";

const SHELL_TEXT = {
  login: ["Welcome back", "Sign in to your training, tournaments and tennis community."],
  signup: ["Join the club", "Create your player profile and keep everything ATP in one place."],
  verify: ["Check your email", "Enter the 6-digit code we sent you to finish setting up your account."],
};

function AuthShell({ mode, children, foot }) {
  const narrow = mode !== "signup";
  const [title, lead] = SHELL_TEXT[mode] || SHELL_TEXT.login;
  return <main className="authV4">
    <section className="authSide">
      <div className={`authCard${narrow ? "" : " wide"}`}>
        <h1>{title}</h1>
        <p className="authLead">{lead}</p>
        {children}
      </div>
      {foot}
    </section>
    <aside className="authArt"><StockPhoto photo={STOCK.braidsGrip} sizes="50vw" eager /><span /><div><small>Play · Train · Belong</small><h2>Own your next point.</h2></div></aside>
  </main>;
}

/** The one link at the foot of the player pages that takes coaches to their own pages. */
function CoachLine({ to, text, action }) {
  return <Link className="authCoach" to={to}><i className="authCoachIcon"><Icon icon="solar:whistle-linear" /></i><span className="authCoachText">{text} <b>{action}</b></span><i className="authCoachGo"><Icon icon="solar:arrow-right-linear" /></i></Link>;
}

// Forms check themselves (noValidate) instead of relying on the browser's pop-up bubbles: the in-app
// browsers in Instagram, WhatsApp and Facebook often show no bubble at all, so a missing or badly
// formatted field made the button look dead. Every problem is now written under its field.
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const USERNAME = /^[a-z0-9._]{3,30}$/;

/** A password box with an eye button to show or hide what's typed (same as the reset page). */
function PasswordInput({ name, value, onChange, autoComplete, placeholder }) {
  const [visible, setVisible] = useState(false);
  return (
    <span className="recoveryPassword">
      <input type={visible ? "text" : "password"} name={name} value={value} onChange={onChange} autoComplete={autoComplete} placeholder={placeholder} autoCapitalize="none" autoCorrect="off" spellCheck={false} />
      <button type="button" onClick={(e) => { e.preventDefault(); setVisible((v) => !v); }} aria-label={visible ? "Hide password" : "Show password"} aria-pressed={visible}><Icon icon={visible ? "solar:eye-closed-linear" : "solar:eye-linear"} /></button>
    </span>
  );
}

function Field({ label, error, children, aside, wide }) {
  return <div className={`authField${error ? " hasError" : ""}${wide ? " wide" : ""}`}>
    <label><span className="authFieldHead"><span>{label}</span>{aside}</span>{children}</label>
    {error && <small className="fieldError" role="alert">{error}</small>}
  </div>;
}

function networkMessage(err, fallback) {
  if (!err.response) return "We couldn't reach the ATP server. Check your connection and try again.";
  const data = err.response.data;
  return (typeof data === "string" && data) || data?.message || fallback;
}

function focusFirstError(form, errors) {
  const first = Object.keys(errors)[0];
  const el = first && form.elements.namedItem(first);
  if (el) { el.scrollIntoView({ behavior: "smooth", block: "center" }); el.focus({ preventScroll: true }); }
}

export function Login() {
  const navigate = useNavigate();
  const location = useLocation();
  const { isAuthenticated, userLogin } = useAuth();
  const [payload, setPayload] = useState({ email: "", password: "" });
  const [errors, setErrors] = useState({});
  const [error, setError] = useState("");
  useEffect(() => { isAuthenticated().then(auth => auth && completeAuthRedirect(navigate, location.search)); }, []);
  const login = useMutation({
    mutationFn: userLogin,
    onSuccess: () => completeAuthRedirect(navigate, location.search),
    onError: err => {
      // Right password, unconfirmed email: the server has sent a code, so go and enter it.
      const data = err?.response?.data;
      if (data?.code === "VERIFY_EMAIL") return navigate(verifyPath(data.email || payload.email, location.search));
      setError(networkMessage(err, "We could not sign you in."));
    },
  });
  const change = event => { const { name, value } = event.target; setPayload({ ...payload, [name]: name === "email" ? value.trim().toLowerCase() : value }); if (errors[name]) setErrors({ ...errors, [name]: "" }); };
  const submit = event => {
    event.preventDefault(); setError("");
    const found = {};
    if (!EMAIL.test(payload.email)) found.email = payload.email ? "That email address doesn't look right." : "Enter your email address.";
    if (!payload.password) found.password = "Enter your password.";
    setErrors(found);
    if (Object.keys(found).length) return focusFirstError(event.currentTarget, found);
    login.mutate(payload);
  };

  const query = new URLSearchParams(location.search);
  return <AuthShell mode="login" foot={<CoachLine to="/coach/login" text="Coaching with ATP?" action="Coach sign in" />}>
    <form className="authForm" onSubmit={submit} noValidate>
      {query.get("reset") && <p className="authNotice ok" role="status"><Icon icon="solar:check-circle-linear" />Your password has been changed. Sign in with your new password.</p>}
      {query.get("expired") && <p className="authNotice" role="status"><Icon icon="solar:clock-circle-linear" />You were signed out because you weren&apos;t active for a while. Sign in again to carry on.</p>}
      <Field label="Email" error={errors.email}><input name="email" type="email" inputMode="email" autoComplete="email" autoCapitalize="none" autoCorrect="off" value={payload.email} onChange={change} placeholder="you@example.com" /></Field>
      <Field label="Password" error={errors.password} aside={<Link className="authInline" to="/forgot-password">Forgot password?</Link>}><PasswordInput name="password" autoComplete="current-password" value={payload.password} onChange={change} placeholder="Your password" /></Field>
      {error && <p className="authNotice bad" role="alert"><Icon icon="solar:danger-circle-linear" />{error}</p>}
      <button className="authSubmit" disabled={login.isPending}>{login.isPending ? "Signing in…" : "Sign in"}<Icon icon="solar:arrow-right-linear" /></button>
    </form>
    <p className="authAlt">New to ATP? <Link to={`/signup${location.search}`}>Create an account</Link></p>
  </AuthShell>;
}

function checkSignUp(p) {
  const e = {};
  if (p.fullName.trim().length < 2) e.fullName = "Enter your full name.";
  if (!p.username) e.username = "Choose a username.";
  else if (p.username.length < 3) e.username = "Use at least 3 characters.";
  else if (!USERNAME.test(p.username)) e.username = "Use only letters, numbers, dots (.) or underscores (_). No spaces or other symbols.";
  if (!p.email) e.email = "Enter your email address.";
  else if (!EMAIL.test(p.email)) e.email = "That email address doesn't look right.";
  const digits = p.phoneNumber.replace(/\D/g, "");
  if (!digits) e.phoneNumber = "Enter your phone number.";
  else if (digits.length < 7 || digits.length > 15) e.phoneNumber = "Enter a valid phone number, e.g. 0803 123 4567.";
  if (!p.password) e.password = "Create a password.";
  else if (p.password.length < 8) e.password = "Use at least 8 characters.";
  if (!p.dob) e.dob = "Enter your date of birth.";
  else { const d = new Date(p.dob); if (Number.isNaN(d.getTime()) || d > new Date() || d.getFullYear() < 1900) e.dob = "Enter a real date of birth."; }
  if (!p.level) e.level = "Choose your playing level.";
  return e;
}

export function SignUp() {
  const navigate = useNavigate();
  const location = useLocation();
  const { isAuthenticated, userRegister } = useAuth();
  const [payload, setPayload] = useState({ fullName: "", email: "", username: "", password: "", dob: "", phoneNumber: "", role: "student", level: "" });
  const [errors, setErrors] = useState({});
  const [error, setError] = useState("");
  useEffect(() => { isAuthenticated().then(auth => auth && completeAuthRedirect(navigate, location.search)); }, []);
  const signup = useMutation({
    mutationFn: userRegister,
    onSuccess: data => navigate(verifyPath(data?.email || payload.email, location.search)),
    onError: err => {
      const msg = networkMessage(err, "Your account could not be created. Please try again.");
      // Point "already taken" answers at the field they belong to.
      const field = /taken/i.test(msg) ? (/username/i.test(msg) ? "username" : /email/i.test(msg) ? "email" : null) : null;
      if (!field) return setError(msg);
      setErrors({ [field]: field === "username" ? "That username is taken. Try another one." : "An account already uses this email. Sign in instead, or reset your password." });
      const el = document.querySelector(`.authForm [name="${field}"]`);
      if (el) { el.scrollIntoView({ behavior: "smooth", block: "center" }); el.focus({ preventScroll: true }); }
    },
  });
  const change = event => {
    const { name, value } = event.target;
    // Phone keyboards add capitals and a trailing space after suggestions; clean those up as people type.
    const clean = name === "email" ? value.trim().toLowerCase() : name === "username" ? value.toLowerCase().replace(/\s+/g, "") : value;
    setPayload({ ...payload, [name]: clean });
    if (errors[name]) setErrors({ ...errors, [name]: "" });
  };
  const submit = event => {
    event.preventDefault(); setError("");
    const found = checkSignUp(payload);
    setErrors(found);
    if (Object.keys(found).length) return focusFirstError(event.currentTarget, found);
    signup.mutate({ ...payload, fullName: payload.fullName.trim(), phoneNumber: payload.phoneNumber.trim() });
  };
  const noFix = { autoCapitalize: "none", autoCorrect: "off", spellCheck: false };

  return <AuthShell mode="signup" foot={<CoachLine to="/coach/apply" text="Are you a coach?" action="Create a coach account" />}>
    <form className="authForm grid" onSubmit={submit} noValidate>
      <Field label="Full name" error={errors.fullName}><input name="fullName" autoComplete="name" value={payload.fullName} onChange={change} placeholder="Ada Obi" /></Field>
      <Field label="Username" error={errors.username}><input name="username" autoComplete="username" {...noFix} value={payload.username} onChange={change} placeholder="ada_obi" /></Field>
      <Field label="Email" error={errors.email}><input type="email" name="email" inputMode="email" autoComplete="email" {...noFix} value={payload.email} onChange={change} placeholder="you@example.com" /></Field>
      <Field label="Phone" error={errors.phoneNumber}><input type="tel" name="phoneNumber" inputMode="tel" autoComplete="tel" value={payload.phoneNumber} onChange={change} placeholder="0803 000 0000" /></Field>
      <Field label="Password" error={errors.password}><PasswordInput name="password" autoComplete="new-password" value={payload.password} onChange={change} placeholder="At least 8 characters" /></Field>
      <Field label="Date of birth" error={errors.dob}><input type="date" name="dob" max={new Date().toISOString().slice(0, 10)} value={payload.dob} onChange={change} /></Field>
      <Field label="Playing level" error={errors.level} wide><select name="level" value={payload.level} onChange={change}><option value="">Choose your level</option><option value="kids amatuer">Junior foundation</option><option value="kids mid-level">Junior developing</option><option value="kids professional">Junior performance</option><option value="adult amatuer">Adult foundation</option><option value="adult mid-level">Adult developing</option><option value="adult professional">Adult performance</option></select></Field>
      {Object.values(errors).some(Boolean) && <p className="authNotice bad wide" role="alert"><Icon icon="solar:danger-circle-linear" />Please fix the highlighted fields.</p>}
      {error && <p className="authNotice bad wide" role="alert"><Icon icon="solar:danger-circle-linear" />{error}</p>}
      <button className="authSubmit wide" disabled={signup.isPending}>{signup.isPending ? "Creating account…" : "Create player account"}<Icon icon="solar:arrow-right-linear" /></button>
      <p className="authAgree wide">By creating an account, you agree to ATP&apos;s <Link to="/terms">Terms of use</Link> and confirm you&apos;ve read the <Link to="/privacy">Privacy policy</Link>. If you&apos;re under 18, a parent or guardian must agree for you.</p>
    </form>
    <p className="authAlt">Already a member? <Link to={`/login${location.search}`}>Sign in</Link></p>
  </AuthShell>;
}

/** The confirmation page's address, keeping any "go back to the shop" redirect. */
function verifyPath(email, search = "") {
  const params = new URLSearchParams(search);
  params.set("email", email || "");
  return `/verify-email?${params.toString()}`;
}

export function VerifyEmail() {
  const navigate = useNavigate();
  const location = useLocation();
  const params = new URLSearchParams(location.search);
  const email = params.get("email") || "";
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  // Keep the shop redirect (if any) for after sign-in, without the email.
  const onward = (() => { const p = new URLSearchParams(location.search); p.delete("email"); const q = p.toString(); return q ? `?${q}` : ""; })();
  const confirm = useMutation({
    mutationFn: confirmEmail,
    onSuccess: data => { localStorage.setItem("user-payload", JSON.stringify(data.data)); completeAuthRedirect(navigate, onward); },
    onError: err => setError(networkMessage(err, "That code didn't work. Try again.")),
  });
  const resend = useMutation({
    mutationFn: resendEmailCode,
    onSuccess: () => { setError(""); setNotice("A new code is on its way. It can take a minute; check your spam folder too."); },
    onError: err => setError(networkMessage(err, "We couldn't send a new code just now.")),
  });
  const submit = event => {
    event.preventDefault(); setError(""); setNotice("");
    const digits = code.replace(/\D/g, "");
    if (digits.length !== 6) return setError("Enter the 6 digits from the email.");
    confirm.mutate({ email, code: digits });
  };
  if (!email) return <AuthShell mode="verify"><p className="authNotice bad" role="alert"><Icon icon="solar:danger-circle-linear" />This link is missing your email address.</p><p className="authAlt"><Link to="/login">Sign in</Link> to get a new code.</p></AuthShell>;
  return <AuthShell mode="verify">
    <form className="authForm" onSubmit={submit} noValidate>
      <p className="authNotice ok" role="status"><Icon icon="solar:letter-linear" /><span>We sent a code to <b>{email}</b>.</span></p>
      <Field label="6-digit code"><input name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={7} value={code} onChange={event => setCode(event.target.value.replace(/[^\d ]/g, ""))} placeholder="123456" autoFocus /></Field>
      {notice && <p className="authNotice ok" role="status"><Icon icon="solar:check-circle-linear" />{notice}</p>}
      {error && <p className="authNotice bad" role="alert"><Icon icon="solar:danger-circle-linear" />{error}</p>}
      <button className="authSubmit" disabled={confirm.isPending}>{confirm.isPending ? "Checking…" : "Confirm and sign in"}<Icon icon="solar:arrow-right-linear" /></button>
    </form>
    <p className="authAlt">No email? <button type="button" className="authLinkButton" disabled={resend.isPending} onClick={() => resend.mutate({ email })}>{resend.isPending ? "Sending…" : "Send a new code"}</button></p>
  </AuthShell>;
}
