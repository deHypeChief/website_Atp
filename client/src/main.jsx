import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import "./libs/styles/global.css"
import App from './routes/layout'
import { startIdleSignOut } from './libs/idle'
import { watchForUpdates } from './libs/freshness'
import {
  QueryClient,
  QueryClientProvider,
} from '@tanstack/react-query'

const queryClient = new QueryClient()

// Every page wears the club look from the first paint; the player and coach desks are
// marked as the portal (see ClubMode in routes/layout).
document.documentElement.classList.add('club')
if (/^\/(u|coach)(\/|$)/.test(window.location.pathname)) document.documentElement.classList.add('portal')

// Players and coaches are signed out after an hour without using the site, or when their sign-in expires.
startIdleSignOut({
  keys: ['user-payload', 'coach-payload'],
  onSignOut: () => {
    const path = window.location.pathname
    const coachPage = path.startsWith('/coach') && !/^\/coach\/(login|apply)/.test(path)
    if (path.startsWith('/u')) window.location.assign('/login?expired=1')
    else if (coachPage) window.location.assign('/coach/login?ended=1')
    else window.location.reload()
  },
})

// Open tabs move onto a new version of the site by themselves (see libs/freshness).
watchForUpdates('/version.json')

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <App />
    </QueryClientProvider>
  </StrictMode>,
)


