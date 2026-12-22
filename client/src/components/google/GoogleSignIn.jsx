/* eslint-disable react/prop-types */
import { useEffect, useRef, useState } from "react";
import api from "../../libs/api/axios.config";

let config = null;
const loadConfig = () => (config ||= api.get("/social/config").then(r => r.data?.google || null).catch(() => null));
let script = null;
const loadScript = () => (script ||= new Promise((resolve, reject) => {
  const tag = document.createElement("script");
  tag.src = "https://accounts.google.com/gsi/client"; tag.async = true;
  tag.onload = resolve; tag.onerror = () => { script = null; reject(); };
  document.head.appendChild(tag);
}));

/** Google's "G", in Google's colours (as its brand guidelines ask). */
const GoogleMark = () => <svg viewBox="0 0 48 48" aria-hidden="true" className="googleMark">
  <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
  <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
  <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
  <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
</svg>;

/**
 * "Continue with Google" in the site's own style. Shows only when Google sign-in is switched on
 * (GOOGLE_CLIENT_ID on the server). Google's sign-in window opens on tap; the server checks the
 * result with Google and signs the player in, or creates their account.
 */
export default function GoogleSignIn({ label = "Continue with Google", onSignedIn, onError }) {
  const [state, setState] = useState("off"); // off | loading | ready | busy
  const client = useRef(null);
  const done = useRef(onSignedIn); const failed = useRef(onError);
  useEffect(() => { done.current = onSignedIn; failed.current = onError; });
  useEffect(() => {
    let alive = true;
    loadConfig().then(async clientId => {
      if (!clientId || !alive) return;
      setState("loading");
      await loadScript();
      if (!alive || !window.google?.accounts?.oauth2) return;
      client.current = window.google.accounts.oauth2.initTokenClient({
        client_id: clientId,
        scope: "openid email profile",
        callback: async response => {
          if (response.error) { setState("ready"); return; }
          try {
            const { data } = await api.post("/social/google", { accessToken: response.access_token });
            localStorage.setItem("user-payload", JSON.stringify(data.data));
            done.current?.();
          } catch (error) {
            setState("ready");
            failed.current?.(error?.response?.data?.message || "Google sign-in didn't work. Try again.");
          }
        },
        error_callback: () => setState("ready"),
      });
      setState("ready");
    }).catch(() => { if (alive) setState("off"); });
    return () => { alive = false; };
  }, []);
  if (state === "off") return null;
  const start = () => { if (!client.current) return; setState("busy"); client.current.requestAccessToken({ prompt: "select_account" }); };
  return <div className="googleSignIn">
    <button type="button" className="googleButton" onClick={start} disabled={state !== "ready"}>
      <GoogleMark />
      <span>{state === "busy" ? "Waiting for Google…" : label}</span>
    </button>
    <p className="authOr"><span>or with your email</span></p>
  </div>;
}
