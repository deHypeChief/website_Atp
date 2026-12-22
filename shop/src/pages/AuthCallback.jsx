import { useEffect } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { acceptSessionFromHash, safeReturnPath } from '../lib/auth'

/**
 * Where a session from atpinternational.org lands. main.jsx normally handles it before the shop
 * draws anything; this is the fallback. Either way the shop opens, signed in or not.
 */
export default function AuthCallback() {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const returnTo = safeReturnPath(params.get('returnTo'))
  useEffect(() => {
    if (acceptSessionFromHash()) window.dispatchEvent(new Event('atp-auth-change'))
    navigate(returnTo, { replace: true })
  }, [navigate, returnTo])
  return <div className="PageWait" />
}
