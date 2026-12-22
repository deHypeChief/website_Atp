import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { acceptSessionFromHash, clientAuthUrl } from '../lib/auth'

export default function AuthCallback() {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const [failed, setFailed] = useState(false)
  const returnTo = params.get('returnTo') || '/'

  useEffect(() => {
    const safeReturn = returnTo.startsWith('/') && !returnTo.startsWith('//') ? returnTo : '/'
    if (acceptSessionFromHash()) {
      window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}`)
      window.dispatchEvent(new Event('atp-auth-change'))
      navigate(safeReturn, { replace: true })
    } else Promise.resolve().then(() => setFailed(true))
  }, [navigate, returnTo])

  return <div className="Wrap PageState" aria-live="polite">{failed ? <><h1>That sign-in link has expired.</h1><p>Sign in again to carry on where you left off.</p><div className="PageActions"><a className="Btn" href={clientAuthUrl('login', returnTo)}>Sign in</a><Link className="TextLink" to="/">Go to the shop</Link></div></> : <><h1>Signing you in…</h1><p>You&apos;ll be back in the shop in a moment.</p></>}</div>
}
