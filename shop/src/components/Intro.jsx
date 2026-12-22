import { useEffect, useState } from 'react'
import { reducedMotion } from '../lib/motion'
import CrestMark from './CrestMark'

const KEY = 'atp-intro'
const seen = () => { try { return Boolean(sessionStorage.getItem(KEY)) } catch { return true } }

/**
 * The opening shot, once per visit: black bars close in, the crest is drawn in gold,
 * a light runs across it, then the curtain lifts onto the page.
 */
export default function Intro() {
  const [show, setShow] = useState(() => !reducedMotion() && !seen())
  useEffect(() => {
    const done = () => window.dispatchEvent(new Event('atp:intro-done'))
    if (!show) { done(); return undefined }
    try { sessionStorage.setItem(KEY, '1') } catch { /* private mode */ }
    const lift = setTimeout(done, 2050)
    const end = setTimeout(() => setShow(false), 2700)
    return () => { clearTimeout(lift); clearTimeout(end) }
  }, [show])
  if (!show) return null
  return <div className="Intro" aria-hidden="true">
    <div className="IntroStage">
      <div className="IntroMark"><CrestMark tone="gold" draw /><i className="IntroLight" /></div>
      <p className="IntroCredit">ATP ROYALE</p>
      <p className="IntroCredit Sub">Court to street</p>
    </div>
  </div>
}
