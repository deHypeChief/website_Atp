import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import './lib/icons'
import App from './App.jsx'
import { CartProvider } from './store/cart.jsx'
import { acceptSessionFromHash, safeReturnPath } from './lib/auth'
import { BASE_PATH } from './lib/config'
import { startIdleSignOut } from './lib/idle'
import { watchForUpdates } from './lib/freshness'

// Arriving from atpinternational.org with the player's session: keep it (if it is usable) and
// open the page they asked for straight away. There is no sign-in screen on the way into the shop.
if (window.location.pathname.slice(BASE_PATH.length) === '/auth/callback') {
  acceptSessionFromHash()
  window.history.replaceState(null, '', `${BASE_PATH}${safeReturnPath(new URLSearchParams(window.location.search).get('returnTo'))}`)
}

// Buyers and vendors are signed out after an hour without using the shop, or when their sign-in expires.
// The bag stays: it isn't part of the sign-in.
startIdleSignOut({
  keys: ['user-payload', 'atp-vendor-session'],
  onSignOut: () => { window.dispatchEvent(new Event('atp-auth-change')); window.dispatchEvent(new Event('atp-vendor-auth')) },
})

// Open tabs move onto a new version of the shop by themselves (see lib/freshness).
watchForUpdates(`${BASE_PATH}/version.json`)

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <CartProvider><App /></CartProvider>
  </StrictMode>,
)
