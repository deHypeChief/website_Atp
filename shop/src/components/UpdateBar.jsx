import { useEffect, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { isOutdated, onOutdated } from '../lib/freshness'

/**
 * A newer version of the shop is live: the next move to another page loads it, and until then
 * a small bar offers to reload now. Nothing is lost: the bag and sign-in are kept in the browser.
 */
export default function UpdateBar() {
  const { pathname } = useLocation()
  const [ready, setReady] = useState(isOutdated)
  const first = useRef(pathname)
  useEffect(() => onOutdated(() => setReady(true)), [])
  useEffect(() => {
    if (pathname !== first.current && isOutdated()) window.location.reload()
    first.current = pathname
  }, [pathname])
  if (!ready) return null
  return <div className="UpdateBar" role="status">
    <span>A newer version of the shop is ready.</span>
    <button type="button" onClick={() => window.location.reload()}>Reload</button>
  </div>
}
