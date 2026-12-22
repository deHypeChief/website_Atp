import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import './lib/icons'
import App from './App.jsx'
import { CartProvider } from './store/cart.jsx'
import { acceptSessionFromHash, safeReturnPath } from './lib/auth'
import { BASE_PATH } from './lib/config'

// Arriving from atpinternational.org with the player's session: keep it (if it is usable) and
// open the page they asked for straight away. There is no sign-in screen on the way into the shop.
if (window.location.pathname.slice(BASE_PATH.length) === '/auth/callback') {
  acceptSessionFromHash()
  window.history.replaceState(null, '', `${BASE_PATH}${safeReturnPath(new URLSearchParams(window.location.search).get('returnTo'))}`)
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <CartProvider><App /></CartProvider>
  </StrictMode>,
)
