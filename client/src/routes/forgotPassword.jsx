import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Icon } from "@iconify/react";
import { forgotPassword } from "../libs/api/api.endpoints";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Step 1 of resetting a password: the email gets a 6-digit code, then on to the reset page. */
export default function ForgotPassword() {
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);
  const navigate = useNavigate();

  const submit = async (e) => {
    e.preventDefault();
    setMessage(""); setError("");
    const value = email.trim();
    if (!EMAIL.test(value)) { setError(value ? "That email address doesn't look right." : "Enter your email address."); return; }
    setSending(true);
    try {
      const response = await forgotPassword(value);
      setMessage(response.message || "Check your email for a 6-digit code.");
      setTimeout(() => navigate(`/reset-password?email=${encodeURIComponent(value)}`), 1800);
    } catch (err) {
      setError(err.message || "We couldn't send the code. Please try again.");
    } finally {
      setSending(false);
    }
  };

  return <main className="recoveryV3">
    <section>
      <Link to="/login"><Icon icon="solar:arrow-left-linear" /> Back to sign in</Link>
      <p>ACCOUNT RECOVERY</p>
      <h1>Reset your password.</h1>
      <span>Enter the email you use for your ATP account. We&apos;ll email you a 6-digit code for the next step.</span>
      <form onSubmit={submit} noValidate>
        <label>Email address<input type="email" inputMode="email" autoComplete="email" autoCapitalize="none" autoCorrect="off" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" /></label>
        <button disabled={sending}>{sending ? "Sending…" : "Send reset code"} <Icon icon="solar:arrow-right-linear" /></button>
        {message && <p className="formMessage success" role="status">{message}</p>}
        {error && <p className="formMessage error" role="alert">{error}</p>}
        <p className="recoveryHint">Already have a code? <Link to={`/reset-password${email.trim() ? `?email=${encodeURIComponent(email.trim())}` : ""}`}>Enter it here</Link></p>
      </form>
    </section>
    <aside><Icon icon="solar:shield-keyhole-linear" /><h2>Your player account stays protected.</h2><p>Codes work for 30 minutes and only once. Asking for a new one cancels the old one.</p></aside>
  </main>;
}
