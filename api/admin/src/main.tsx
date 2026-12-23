import { StrictMode } from 'react'
import ReactDOM from 'react-dom/client'
import { ThemeProvider } from './components/theme-provider.tsx'
import "./assets/style/global.css"
// Import the generated route tree
import { routeTree } from './routeTree.gen'
import { RouterProvider } from '@tanstack/react-router'
import { createRouter } from '@tanstack/react-router'
import { QueryClientProvider, QueryClient } from '@tanstack/react-query';
import { Toaster } from './components/ui/toaster.tsx'
import { useAuth } from './hooks/use-auth.ts'
import { useEffect, useState } from 'react'
import { isOutdated, onOutdated, watchForUpdates } from './lib/freshness'

// Create a new router instance
const router = createRouter({
  routeTree,
  context: { authentication: undefined! },
})

// Register the router instance for type safety
declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router
  }
}
const queryClient = new QueryClient();

// An open admin tab moves onto a new version by itself: checked every few minutes and when the
// tab is looked at again, and taken on the next move to another page (see lib/freshness).
watchForUpdates('/version.json')
router.subscribe('onResolved', ({ fromLocation, toLocation }) => {
  if (fromLocation && fromLocation.pathname !== toLocation.pathname && isOutdated()) window.location.reload()
})

/** Until then, a small bar offers to reload now. */
function UpdateBar() {
  const [ready, setReady] = useState(isOutdated)
  useEffect(() => onOutdated(() => setReady(true)), [])
  if (!ready) return null
  return <div role="status" className="fixed bottom-4 left-1/2 z-[100] flex -translate-x-1/2 items-center gap-3 rounded-full border bg-card px-4 py-2 text-sm shadow-lg">
    <span>A newer version of the admin is ready.</span>
    <button type="button" className="rounded-full bg-primary px-3 py-1 font-medium text-primary-foreground" onClick={() => window.location.reload()}>Reload</button>
  </div>
}

// Render the app
const rootElement = document.getElementById('root')!
if (!rootElement.innerHTML) {
  const root = ReactDOM.createRoot(rootElement)
  root.render(
    <StrictMode>
      <ThemeProvider defaultTheme="dark" storageKey="vite-ui-theme">
        <QueryClientProvider client={queryClient}>
          <App />
        </QueryClientProvider>
      </ThemeProvider>
    </StrictMode>,
  )
}

function App() {
  const authentication = useAuth();
  return (
    <>
      <RouterProvider router={router} context={{ authentication }}/>
      <Toaster />
      <UpdateBar />
    </>
  )
}