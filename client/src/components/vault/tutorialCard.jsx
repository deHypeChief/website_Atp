/* eslint-disable react/prop-types */
import { Link } from "react-router-dom";
import { Icon } from "@iconify/react";
import { mmss } from "./date";

/** A coach tutorial in a grid: its cover, length, topic and coach. */
export default function TutorialCard({ t }) {
  return <Link to={`/vault/tutorials/${t.id}`} className="vaultCard tutorialCard">
    <div className="vaultCardPic">
      {t.posterUrl ? <img src={t.posterUrl} alt="" loading="lazy" /> : <span className="vaultNoPic"><Icon icon="solar:videocamera-record-linear" /></span>}
      <span className="tutorialPlay"><Icon icon="solar:play-bold" /></span>
      {t.durationSec > 0 && <span className="vaultCardCount">{mmss(t.durationSec)}</span>}
    </div>
    <div className="vaultCardText">
      <p className="vaultCardTags">{t.topic} · {t.level}</p>
      <h2>{t.title}</h2>
      {t.coach && <p className="tutorialBy">{t.coach.photo ? <img src={t.coach.photo} alt="" /> : <Icon icon="solar:user-rounded-linear" />}{t.coach.name}</p>}
    </div>
  </Link>;
}
