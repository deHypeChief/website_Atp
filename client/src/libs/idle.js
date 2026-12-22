// Signs people out after a stretch without using the site, and when their sign-in has expired.
// Kept identical in shop/src/lib/idle.js and client/src/libs/idle.js.
//
// Activity (a tap, click, key press or scroll) in any tab of the site counts. The time of the last
// activity is stored with a fingerprint of the sign-in, so a new sign-in always starts fresh.

export const IDLE_MINUTES = 60
const LAST = 'atp-last-active'

const read = key => { try { return localStorage.getItem(key) } catch { return null } }
const tokenOf = raw => { try { const v = JSON.parse(raw); return v?.auth?.token || v?.token || '' } catch { return '' } }
const expired = token => {
  try { const { exp } = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))); return typeof exp === 'number' && exp * 1000 <= Date.now() } catch { return false }
}

/**
 * keys: the storage keys that hold a sign-in on this site.
 * onSignOut: called after the sign-ins are removed, to update the page.
 * Returns a function that stops watching.
 */
export function startIdleSignOut({ keys, onSignOut }) {
  const limit = IDLE_MINUTES * 60_000
  const present = () => keys.filter(key => read(key))
  const fingerprint = () => present().map(key => (read(key) || '').slice(-16)).join('|')
  const last = () => { try { return JSON.parse(read(LAST) || 'null') } catch { return null } }
  const mark = () => { try { localStorage.setItem(LAST, JSON.stringify({ at: Date.now(), of: fingerprint() })) } catch { /* private mode */ } }
  const signOut = () => {
    keys.forEach(key => { try { localStorage.removeItem(key) } catch { /* ignore */ } })
    try { localStorage.removeItem(LAST) } catch { /* ignore */ }
    onSignOut?.()
  }
  const check = () => {
    if (!present().length) return
    if (present().some(key => expired(tokenOf(read(key))))) { signOut(); return }
    const seen = last()
    if (!seen || seen.of !== fingerprint()) { mark(); return }
    if (Date.now() - seen.at > limit) signOut()
  }

  check()
  let wrote = 0
  const active = () => {
    if (!present().length || Date.now() - wrote < 15_000) return
    check()
    if (present().length) { mark(); wrote = Date.now() }
  }
  const events = ['pointerdown', 'keydown', 'scroll', 'touchstart']
  events.forEach(name => window.addEventListener(name, active, { passive: true }))
  const visible = () => { if (document.visibilityState === 'visible') check() }
  document.addEventListener('visibilitychange', visible)
  const timer = setInterval(check, 30_000)
  return () => {
    events.forEach(name => window.removeEventListener(name, active))
    document.removeEventListener('visibilitychange', visible)
    clearInterval(timer)
  }
}
