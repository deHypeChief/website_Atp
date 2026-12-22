/* eslint-disable react/prop-types */
import { useEffect, useRef, useState } from "react";
import api from "../../libs/api/axios.config";

let config = null;
const loadConfig = () => (config ||= api.get("/social/config").then(r => r.data?.google || null).catch(() => null));
let script = null;
const loadScript = () => (script ||= new Promise((resolve, reject) => {
  const tag = document.createElement("script");
  tag.src = "https://accounts.google.com/gsi/client"; tag.async = true;
  tag.onload = resolve; tag.onerror = reject;
  document.head.appendChild(tag);
}));

/**
 * Google's own "Continue with Google" button. Shows only when Google sign-in is switched on
 * (GOOGLE_CLIENT_ID on the server). On success the player is signed in like a password sign-in.
 */
export default function GoogleSignIn({ onSignedIn, onError }) {
  const slot = useRef(null);
  const [ready, setReady] = useState(false);
  // Keep the latest callbacks without redrawing Google's button on every render.
  const done = useRef(onSignedIn); const failed = useRef(onError);
  useEffect(() => { done.current = onSignedIn; failed.current = onError; });
  useEffect(() => {
    let alive = true;
    loadConfig().then(async clientId => {
      if (!clientId || !alive) return;
      await loadScript();
      if (!alive || !slot.current || !window.google?.accounts?.id) return;
      window.google.accounts.id.initialize({
        client_id: clientId,
        ux_mode: "popup",
        callback: async ({ credential }) => {
          try {
            const { data } = await api.post("/social/google", { credential });
            localStorage.setItem("user-payload", JSON.stringify(data.data));
            done.current?.();
          } catch (error) {
            failed.current?.(error?.response?.data?.message || "Google sign-in didn't work. Try again.");
          }
        },
      });
      window.google.accounts.id.renderButton(slot.current, { theme: "outline", size: "large", shape: "pill", text: "continue_with", width: Math.min(slot.current.offsetWidth || 360, 400) });
      setReady(true);
    }).catch(() => {});
    return () => { alive = false; };
  }, []);
  return <div className={`googleSignIn${ready ? " ready" : ""}`}>
    <div ref={slot} className="googleSlot" />
    {ready && <p className="authOr"><span>or use your email</span></p>}
  </div>;
}
