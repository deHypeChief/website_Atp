import { useEffect, useLayoutEffect, useRef } from 'react'
import { Icon } from '@iconify/react'
import { Link, useSearchParams } from 'react-router-dom'
import Lines from '../components/Lines'
import Photo from '../components/Photo'
import { CAMPAIGN } from '../lib/campaign'
import { revealIn } from '../lib/motion'

const LOOKS = CAMPAIGN.lookbook

/** One photo full screen: swipe, arrow keys or the buttons move through the lookbook. */
function Viewer({ index, go, close }) {
  const photo = LOOKS[index]
  const touch = useRef(null)
  const step = by => go((index + by + LOOKS.length) % LOOKS.length)
  useEffect(() => {
    const key = event => { if (event.key === 'Escape') close(); if (event.key === 'ArrowRight') step(1); if (event.key === 'ArrowLeft') step(-1) }
    document.addEventListener('keydown', key)
    document.body.style.overflow = 'hidden'
    return () => { document.removeEventListener('keydown', key); document.body.style.overflow = '' }
  })
  return <div className="Viewer" role="dialog" aria-modal="true" aria-label="Lookbook photo" onTouchStart={e => { touch.current = e.touches[0].clientX }} onTouchEnd={e => { const dx = e.changedTouches[0].clientX - (touch.current ?? 0); if (Math.abs(dx) > 44) step(dx < 0 ? 1 : -1); touch.current = null }}>
    <div className="ViewerTop"><span>{index + 1} / {LOOKS.length}</span><button type="button" onClick={close} aria-label="Close"><Icon icon="solar:close-circle-linear" aria-hidden="true" /></button></div>
    <figure className="ViewerPic" key={index}>
      <img src={photo.src(1600)} srcSet={photo.srcSet([800, 1200, 1600, 2000])} sizes="100vw" alt={photo.alt} />
      <figcaption>{photo.alt}</figcaption>
    </figure>
    <button type="button" className="ViewerStep Prev" onClick={() => step(-1)} aria-label="Previous photo"><Icon icon="solar:arrow-left-linear" aria-hidden="true" /></button>
    <button type="button" className="ViewerStep Next" onClick={() => step(1)} aria-label="Next photo"><Icon icon="solar:arrow-right-linear" aria-hidden="true" /></button>
  </div>
}

export default function Lookbook() {
  const [params, setParams] = useSearchParams()
  const open = params.has('look') ? Math.min(Math.max(Number(params.get('look')) || 0, 0), LOOKS.length - 1) : -1
  const show = i => setParams(i < 0 ? {} : { look: String(i) }, { replace: open >= 0 || i < 0, preventScrollReset: true })
  const root = useRef(null)
  useLayoutEffect(() => revealIn(root.current), [])

  return <div className="Lookbook" ref={root}>
    <header className="LookbookHead Wrap">
      <p className="Label">Lookbook</p>
      <Lines as="h1" lines={['The Royale', <em key="e">lifestyle</em>]} />
      <p data-rise="">Real players, real fits, on and off the court. Tap a photo to see it full size.</p>
    </header>
    <div className="LookGrid Wrap" data-deal="">{LOOKS.map((photo, i) => <button type="button" key={photo.alt} className={`LookTile${i % 5 === 0 ? ' Tall' : ''}`} onClick={() => show(i)} aria-label={`View photo ${i + 1}: ${photo.alt}`}>
      <Photo photo={photo} sizes="(max-width: 720px) 50vw, 25vw" widths={[400, 700, 1000]} eager={i < 4} />
    </button>)}</div>
    <div className="LookbookEnd Wrap">
      <Lines lines={['Wear the', <em key="e">look</em>]} />
      <Link className="Btn" to="/catalog">Shop the collection<Icon icon="solar:arrow-right-linear" aria-hidden="true" /></Link>
    </div>
    {open >= 0 && <Viewer index={open} go={show} close={() => show(-1)} />}
  </div>
}
