import { CLIENT_URL, SHOP_URL } from './config'

const encodeSession = value => btoa(unescape(encodeURIComponent(value)))
const decodeSession = value => decodeURIComponent(escape(atob(value)))

/** A path inside the shop to go back to; anything else becomes the shop's home. */
export const safeReturnPath = path => typeof path === 'string' && /^\/(?![/\\])/.test(path) ? path : '/'

/** True when a saved session's token has run out (a token that can't be read is left to the server to judge). */
export function sessionExpired(token) {
  try {
    const { exp } = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')))
    return typeof exp === 'number' && exp * 1000 <= Date.now()
  } catch { return false }
}

export function clientAuthUrl(mode, returnTo = '/') {
  const safePath = safeReturnPath(returnTo)
  const callback = `${SHOP_URL}/auth/callback?returnTo=${encodeURIComponent(safePath)}`
  return `${CLIENT_URL}/${mode}?redirect=${encodeURIComponent(callback)}`
}

export function acceptSessionFromHash() {
  const encoded = new URLSearchParams(window.location.hash.replace(/^#/, '')).get('atp_session')
  if (!encoded) return false
  try {
    const raw = decodeSession(encoded)
    const value = JSON.parse(raw)
    if (!value?.auth?.token || !value?.user || sessionExpired(value.auth.token)) return false
    localStorage.setItem('user-payload', JSON.stringify(value))
    return true
  } catch { return false }
}

export function encodeSessionForShop(raw) { return encodeSession(raw) }

/** Keeps a session from signing in or confirming an email in the shop. */
export function saveSession(data) {
  if (!data?.auth?.token || !data?.user) return false
  localStorage.setItem('user-payload', JSON.stringify(data))
  window.dispatchEvent(new Event('atp-auth-change'))
  return true
}

/** The shop's own sign-in page, coming back to `returnTo` afterwards. */
export const accountPath = (returnTo = '/', page = '') => {
  const back = safeReturnPath(returnTo)
  return `/account${page ? `/${page}` : ''}${back !== '/' ? `?returnTo=${encodeURIComponent(back)}` : ''}`
}

export function signOut() {
  localStorage.removeItem('user-payload')
  window.dispatchEvent(new Event('atp-auth-change'))
}
