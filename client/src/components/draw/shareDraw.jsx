/* eslint-disable react/prop-types */
import { useState } from "react";
import { Icon } from "@iconify/react";
import { drawUrl } from "../../libs/draw";

// One "Share draw" button. On phones it opens the phone's own share menu (WhatsApp, Copy link,
// Instagram, ...). Where there's no share menu (most computers), it offers WhatsApp and Copy link.
export default function ShareDraw({ tournamentId, tournamentName, className = "revealSecondary", label = "Share draw" }) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const url = drawUrl(tournamentId);
  const text = `The draw for ${tournamentName} is out. See every match-up:`;

  const share = async () => {
    if (navigator.share) {
      // The link goes inside the message: many apps (WhatsApp especially) keep only the text when
      // a separate url is passed, and the link is lost.
      try { await navigator.share({ title: `${tournamentName}: the draw`, text: `${text}\n${url}` }); } catch { /* closed the share menu */ }
      return;
    }
    setOpen((v) => !v);
  };
  const copy = async () => {
    try { await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { window.prompt("Copy this link", url); }
  };

  return (
    <span className="shareDraw">
      <button className={className} onClick={share} aria-expanded={open} aria-label="Share the draw" title="Share the draw"><Icon icon="solar:share-linear" />{label}</button>
      {open && (
        <span className="shareMenu" role="menu">
          <a role="menuitem" href={`https://wa.me/?text=${encodeURIComponent(`${text} ${url}`)}`} target="_blank" rel="noopener noreferrer" onClick={() => setOpen(false)}><Icon icon="logos:whatsapp-icon" />WhatsApp</a>
          <button role="menuitem" onClick={copy}><Icon icon="solar:link-linear" />{copied ? "Link copied" : "Copy link"}</button>
        </span>
      )}
    </span>
  );
}
