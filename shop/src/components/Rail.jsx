import { useRef } from 'react'
import { Icon } from '@iconify/react'

/** A sideways-scrolling row with previous and next buttons. */
export default function Rail({ label, children }) {
  const ref = useRef(null)
  const move = dir => ref.current?.scrollBy({ left: dir * ref.current.clientWidth * 0.8, behavior: 'smooth' })
  return <div className="Rail">
    <div className="RailTrack" ref={ref} role="region" aria-label={label} tabIndex={0}>{children}</div>
    <div className="RailNav"><button type="button" onClick={() => move(-1)} aria-label="Previous"><Icon icon="solar:arrow-left-linear" aria-hidden="true" /></button><button type="button" onClick={() => move(1)} aria-label="Next"><Icon icon="solar:arrow-right-linear" aria-hidden="true" /></button></div>
  </div>
}
