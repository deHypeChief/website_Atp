/* eslint-disable react/prop-types */
import { useEffect, useRef } from "react";
import { Icon } from "@iconify/react";

/**
 * Full-screen photo viewer for the picture vault. Arrow keys and swipes move between photos,
 * Escape closes, and the next and previous pictures are fetched ahead so stepping feels instant.
 */
export default function VaultLightbox({ photos, index, onIndex, onClose, title }) {
  const touch = useRef(null);
  const count = photos.length;
  const photo = photos[index];
  const step = direction => onIndex((index + direction + count) % count);

  useEffect(() => {
    const onKey = event => {
      if (event.key === "Escape") onClose();
      if (event.key === "ArrowRight") step(1);
      if (event.key === "ArrowLeft") step(-1);
    };
    window.addEventListener("keydown", onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", onKey); document.body.style.overflow = previous; };
  });

  useEffect(() => {
    for (const near of [photos[(index + 1) % count], photos[(index - 1 + count) % count]]) {
      if (near) { const img = new Image(); img.src = near.url; }
    }
  }, [index, photos, count]);

  if (!photo) return null;
  return <div className="vaultLightbox" role="dialog" aria-modal="true" aria-label={title ? `${title}: photo ${index + 1} of ${count}` : `Photo ${index + 1} of ${count}`}
    onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}
    onTouchStart={event => { touch.current = event.touches[0].clientX; }}
    onTouchEnd={event => {
      if (touch.current === null) return;
      const moved = event.changedTouches[0].clientX - touch.current;
      touch.current = null;
      if (Math.abs(moved) > 50 && count > 1) step(moved < 0 ? 1 : -1);
    }}>
    <div className="vaultLightboxBar">
      <span>{index + 1} / {count}</span>
      <div>
        <a href={photo.url} target="_blank" rel="noreferrer" aria-label="Open the full-size photo"><Icon icon="solar:maximize-square-linear" /></a>
        <button onClick={onClose} aria-label="Close"><Icon icon="solar:close-circle-linear" /></button>
      </div>
    </div>
    {count > 1 && <button className="vaultStep prev" onClick={() => step(-1)} aria-label="Previous photo"><Icon icon="solar:alt-arrow-left-linear" /></button>}
    <figure>
      <img key={photo.id} src={photo.url} alt={photo.caption || ""} />
      {photo.caption && <figcaption>{photo.caption}</figcaption>}
    </figure>
    {count > 1 && <button className="vaultStep next" onClick={() => step(1)} aria-label="Next photo"><Icon icon="solar:alt-arrow-right-linear" /></button>}
  </div>;
}
