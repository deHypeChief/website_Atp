import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Icon } from "@iconify/react";
import { getVaultAlbum } from "../libs/api/api.endpoints";
import VaultLightbox from "../components/vault/lightbox";
import { albumDate } from "../components/vault/date";
import "../libs/styles/vault.css";

/** One album in the picture vault: its story and every photo, with a full-screen viewer. */
export default function VaultAlbumPage() {
  const { slug } = useParams();
  const { data: album, isLoading, isError } = useQuery({ queryKey: ["vault-album", slug], queryFn: () => getVaultAlbum(slug), staleTime: 300000, retry: (n, error) => error?.response?.status !== 404 && n < 2 });
  const [open, setOpen] = useState(null);
  const [shared, setShared] = useState(false);

  useEffect(() => {
    if (!album) return;
    const previous = document.title;
    document.title = `${album.title} · ATP picture vault`;
    return () => { document.title = previous; };
  }, [album]);

  // A link ending in #photo-12 opens that photo.
  useEffect(() => {
    if (!album) return;
    const match = window.location.hash.match(/^#photo-(\d+)$/);
    if (match) { const n = Number(match[1]) - 1; if (n >= 0 && n < album.photos.length) setOpen(n); }
  }, [album]);

  const share = async () => {
    const url = window.location.href.split("#")[0];
    try {
      if (navigator.share) await navigator.share({ title: album.title, url });
      else { await navigator.clipboard.writeText(url); setShared(true); setTimeout(() => setShared(false), 2500); }
    } catch { /* the person closed the share sheet */ }
  };

  if (isLoading) return <main className="vaultPage"><section className="vaultShell atpShell"><div className="vaultMasonry">{Array.from({ length: 9 }, (_, i) => <i className="vaultSkeleton tall" key={i} />)}</div></section></main>;
  if (isError || !album) return <main className="vaultPage"><section className="vaultShell atpShell"><div className="vaultEmpty"><Icon icon="solar:gallery-remove-linear" /><h2>Album not found.</h2><p>It may have been renamed or taken down.</p><Link className="vaultRetry" to="/vault">Back to the vault</Link></div></section></main>;

  const meta = [albumDate(album.date), album.place].filter(Boolean).join(" · ");
  return <main className="vaultPage">
    <header className="vaultAlbumHead">
      {album.cover && <img className="vaultAlbumBg" src={album.cover.url} alt="" />}
      <div className="vaultAlbumHeadIn atpShell">
        <Link to="/vault" className="vaultBack"><Icon icon="solar:arrow-left-linear" />Picture vault</Link>
        {album.tags?.length > 0 && <p className="vaultCardTags">{album.tags.join(" · ")}</p>}
        <h1>{album.title}</h1>
        {meta && <p className="vaultAlbumMeta">{meta}</p>}
        {album.story && <p className="vaultAlbumStory">{album.story}</p>}
        <div className="vaultAlbumActions">
          <span>{album.photos.length} {album.photos.length === 1 ? "photo" : "photos"}</span>
          <button onClick={share}><Icon icon="solar:share-linear" />{shared ? "Link copied" : "Share album"}</button>
        </div>
      </div>
    </header>
    <section className="vaultShell atpShell">
      <div className="vaultMasonry">
        {album.photos.map((photo, i) => <button key={photo.id} className="vaultPhoto" onClick={() => setOpen(i)} aria-label={photo.caption ? `Open photo: ${photo.caption}` : `Open photo ${i + 1} of ${album.photos.length}`}>
          <img src={photo.thumbUrl} alt={photo.caption || ""} loading={i < 9 ? "eager" : "lazy"} width={photo.width || undefined} height={photo.height || undefined} />
          {photo.caption && <span>{photo.caption}</span>}
        </button>)}
      </div>
    </section>
    {open !== null && <VaultLightbox photos={album.photos} index={open} onIndex={setOpen} onClose={() => setOpen(null)} title={album.title} />}
  </main>;
}
