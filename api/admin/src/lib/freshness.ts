/**
 * Keeps an open tab on the latest version of the site. Each build ships a version.json; every
 * few minutes, and whenever the tab comes back into view, the tab compares it with its own. A
 * newer one is reported (so the app can show a "Reload" bar) and taken on the next move to
 * another page, so nobody has to hard refresh after an update. If a script from an older build
 * can't be loaded any more, the page reloads itself once.
 */
const BUILD = import.meta.env.VITE_BUILD_ID || ''
let outdated = false
const listeners = new Set<() => void>()

/** Calls `fn` once a newer version is live. Returns a function that stops listening. */
export function onOutdated(fn: () => void) {
  listeners.add(fn)
  if (outdated) fn()
  return () => { listeners.delete(fn) }
}
export const isOutdated = () => outdated

/** Reloads the page, at most once every 30 seconds, so a broken build can't loop. */
export function reloadOnce() {
  try {
    const last = Number(sessionStorage.getItem('atp-reloaded-at') || 0)
    if (Date.now() - last < 30_000) return false
    sessionStorage.setItem('atp-reloaded-at', String(Date.now()))
  } catch { /* storage blocked: reload anyway */ }
  window.location.reload()
  return true
}

/** Wraps a dynamic import: if its file is gone after an update, reload onto the new version. */
export const loadOrReload = <T,>(load: () => Promise<T>) => (): Promise<T> => load().catch(error => {
  if (reloadOnce()) return new Promise<T>(() => {})
  throw error
})

async function check(url: string) {
  if (outdated) return
  try {
    const response = await fetch(url, { cache: 'no-store' })
    if (!response.ok) return
    const { build } = await response.json()
    if (build && build !== BUILD) { outdated = true; listeners.forEach(fn => fn()) }
  } catch { /* offline: try again later */ }
}

export function watchForUpdates(url: string) {
  if (!BUILD || import.meta.env.DEV) return
  const run = () => check(url)
  setInterval(run, 3 * 60_000)
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') run() })
  window.addEventListener('vite:preloadError', event => { if (reloadOnce()) event.preventDefault() })
}
