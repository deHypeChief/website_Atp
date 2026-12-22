/* eslint-disable react/prop-types */
import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { Icon } from "@iconify/react";
import { forgotPassword, resetPassword } from "../libs/api/api.endpoints";

/** A password box with an eye button to show or hide what's typed. */
function PasswordField({ label, value, onChange, autoComplete, placeholder }) {
  const [visible, setVisible] = useState(false);
  return <label>{label}
    <span className="recoveryPassword">
      <input type={visible ? "text" : "password"} value={value} onChange={onChange} autoComplete={autoComplete} placeholder={placeholder} />
      <button type="button" onClick={() => setVisible((v) => !v)} aria-label={visible ? "Hide password" : "Show password"} aria-pressed={visible}><Icon icon={visible ? "solar:eye-closed-linear" : "solar:eye-linear"} /></button>
    </span>
  </label>;
}

/** Step 2: the email (filled in from step 1), the 6-digit code and the new password. */
export default function ResetPassword() {
  const [params] = useSearchParams();
  const [form, setForm] = useState({ email: params.get("email") || "", resetCode: "", newPassword: "", confirmPassword: "" });
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [resendIn, setResendIn] = useState(0);
  const navigate = useNavigate();

  useEffect(() => { if (resendIn <= 0) return; const t = setTimeout(() => setResendIn((s) => s - 1), 1000); return () => clearTimeout(t); }, [resendIn]);
  const set = (key) => (e) => setForm({ ...form, [key]: key === "resetCode" ? e.target.value.replace(/\D/g, "").slice(0, 6) : e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    setMessage(""); setError("");
    if (!form.email.trim()) return setError("Enter the email you use for ATP.");
    if (form.resetCode.length !== 6) return setError("Enter the 6-digit code from the email.");
    if (form.newPassword.length < 8) return setError("Use at least 8 characters for your new password.");
    if (form.newPassword !== form.confirmPassword) return setError("The two passwords don't match.");
    setBusy(true);
    try {
      const response = await resetPassword({ email: form.email.trim(), resetCode: form.resetCode, newPassword: form.newPassword });
      setMessage(response.message || "Your password has been changed.");
      setTimeout(() => navigate("/login?reset=1"), 1400);
    } catch (err) {
      setError(err.message || "We couldn't change your password. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const resend = async () => {
    setMessage(""); setError("");
    if (!form.email.trim()) return setError("Enter your email first, then send a new code.");
    try { const r = await forgotPassword(form.email.trim()); setMessage(r.message || "A new code is on its way."); setResendIn(60); }
    catch (err) { setError(err.message || "We couldn't send a new code. Please try again."); }
  };

  return <main className="recoveryV3">
    <section>
      <Link to="/login"><Icon icon="solar:arrow-left-linear" /> Back to sign in</Link>
      <p>ACCOUNT RECOVERY</p>
      <h1>Choose a new password.</h1>
      <span>Enter the 6-digit code we emailed you, then your new password.</span>
      <form onSubmit={submit} noValidate>
        <label>Email address<input type="email" inputMode="email" autoComplete="email" autoCapitalize="none" autoCorrect="off" value={form.email} onChange={set("email")} placeholder="you@example.com" /></label>
        <label>6-digit code<input className="recoveryCode" inputMode="numeric" autoComplete="one-time-code" value={form.resetCode} onChange={set("resetCode")} placeholder="••••••" /></label>
        <PasswordField label="New password" value={form.newPassword} onChange={set("newPassword")} autoComplete="new-password" placeholder="At least 8 characters" />
        <PasswordField label="Confirm new password" value={form.confirmPassword} onChange={set("confirmPassword")} autoComplete="new-password" placeholder="Type it again" />
        <button disabled={busy}>{busy ? "Updating…" : "Update password"} <Icon icon="solar:arrow-right-linear" /></button>
        {message && <p className="formMessage success" role="status">{message}</p>}
        {error && <p className="formMessage error" role="alert">{error}</p>}
        <p className="recoveryHint">No code, or it expired? {resendIn > 0 ? <span>You can send another in {resendIn}s.</span> : <button type="button" className="recoveryLink" onClick={resend}>Send a new code</button>}</p>
      </form>
    </section>
    <aside><Icon icon="solar:lock-password-linear" /><h2>Back on court in a minute.</h2><p>After the password changes, sign in with the new one. We&apos;ll email you to confirm it was changed.</p></aside>
  </main>;
}
