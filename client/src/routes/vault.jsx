/* eslint-disable react/prop-types */
import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Icon } from "@iconify/react";
import { getVaultAlbums } from "../libs/api/api.endpoints";
import { useCopy } from "../libs/hooks/use-copy";
import { PageHero } from "../components/system/system";
import heroImage from "../assets/brand/club-community.jpg";
import { albumDate } from "../components/vault/date";
import VaultTabs from "../components/vault/tabs";
import "../libs/styles/vault.css";


/**
 * The picture vault: every album of ATP photographs, newest event first. Albums are created and
 * filled under Admin → Website → Picture vault and appear here once they are published.
 */
export default function VaultPage() {
  const copy = useCopy();
  const { data, isLoading, isError, refetch } = useQuery({ queryKey: ["vault"], queryFn: getVaultAlbums, staleTime: 300000 });
  const albums = useMemo(() => data?.albums || [], [data]);
  const [tag, setTag] = useState("All");
  const tags = useMemo(() => {
    const counts = new Map();
    for (const album of albums) for (const t of album.tags || []) counts.set(t, (counts.get(t) || 0) + 1);
    return [...counts.entries()];
  }, [albums]);
  const shown = tag === "All" ? albums : albums.filter(album => (album.tags || []).includes(tag));
  const photoTotal = albums.reduce((sum, album) => sum + (album.count || 0), 0);
  const [featured, ...rest] = shown;

  return <main className="vaultPage">
    <PageHero
      compact
      eyebrow={copy("vault.hero.eyebrow", "Picture vault")}
      title={copy("vault.hero.title", "Every match, every medal, every smile.")}
      text={copy("vault.hero.text", "Photographs from ATP tournaments, junior championships, training and club life, album by album.")}
      image={heroImage}
    />
    <section className="vaultShell atpShell">
      <VaultTabs />
      {isLoading
        ? <div className="vaultGrid">{Array.from({ length: 6 }, (_, i) => <i className="vaultSkeleton" key={i} />)}</div>
        : isError
          ? <div className="vaultEmpty"><Icon icon="solar:cloud-cross-linear" /><h2>The vault didn’t load.</h2><p>Check your connection and try again.</p><button className="vaultRetry" onClick={() => refetch()}>Try again</button></div>
          : !albums.length
            ? <div className="vaultEmpty"><Icon icon="solar:gallery-wide-linear" /><h2>Albums coming soon.</h2><p>{copy("vault.empty", "Photographs from this season are being sorted into albums. Check back shortly.")}</p></div>
            : <>
              <div className="vaultTop">
                <p className="vaultCount">{albums.length} {albums.length === 1 ? "album" : "albums"} · {photoTotal.toLocaleString()} {photoTotal === 1 ? "photo" : "photos"}</p>
                {tags.length > 0 && <div className="vaultTags" role="group" aria-label="Filter albums">
                  {[["All", albums.length], ...tags].map(([name, count]) => <button key={name} className={tag === name ? "on" : ""} aria-pressed={tag === name} onClick={() => setTag(name)}>{name}<span>{count}</span></button>)}
                </div>}
              </div>
              {featured && <AlbumCard album={featured} featured />}
              {rest.length > 0 && <div className="vaultGrid">{rest.map(album => <AlbumCard key={album.id} album={album} />)}</div>}
            </>}
    </section>
  </main>;
}

function AlbumCard({ album, featured = false }) {
  const meta = [albumDate(album.date), album.place].filter(Boolean).join(" · ");
  return <Link to={`/vault/${album.slug}`} className={`vaultCard ${featured ? "featured" : ""}`}>
    <div className="vaultCardPic">
      {album.cover ? <img src={featured ? album.cover.url : album.cover.thumbUrl} alt="" loading={featured ? "eager" : "lazy"} /> : <span className="vaultNoPic"><Icon icon="solar:gallery-wide-linear" /></span>}
      <span className="vaultCardCount"><Icon icon="solar:gallery-linear" />{album.count}</span>
    </div>
    <div className="vaultCardText">
      {album.tags?.length > 0 && <p className="vaultCardTags">{album.tags.join(" · ")}</p>}
      <h2>{album.title}</h2>
      {meta && <p className="vaultCardMeta">{meta}</p>}
      {featured && album.story && <p className="vaultCardStory">{album.story}</p>}
      <span className="vaultCardGo">Open album <Icon icon="solar:arrow-right-linear" /></span>
    </div>
  </Link>;
}
