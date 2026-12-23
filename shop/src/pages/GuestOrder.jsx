import { useCallback, useEffect, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { getGuestOrder, getUser, guestOrderPath } from '../lib/api'
import { accountPath } from '../lib/auth'
import { CLIENT_URL } from '../lib/config'
import FindOrder from '../components/FindOrder'
import { OrderCard } from './Orders'

/**
 * One order opened from its private link (/order/:id?key=…), for people who bought without
 * signing in: follow it, say it arrived, make a return claim. Offers a password to keep the
 * account, never insists.
 */
export default function GuestOrder() {
  const { id } = useParams()
  const [params] = useSearchParams()
  const key = params.get('key') || ''
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const load = useCallback(() => getGuestOrder(id, key).then(setData).catch(e => setError(e.message)), [id, key])
  useEffect(() => { load() }, [load])
  const here = guestOrderPath(id, key)
  const reset = `${accountPath(here, 'reset')}&email=${encodeURIComponent(data?.account?.email || '')}`

  if (error) return <div className="Wrap Orders OrderPage">
    <header className="PageHead"><h1>Your order</h1></header>
    <div className="Empty" role="alert"><h2>This link didn&apos;t open an order.</h2><p>{error}</p></div>
    <FindOrder title="Get your order links again" />
  </div>
  if (!data) return <div className="Wrap Orders OrderPage"><header className="PageHead"><h1>Your order</h1></header><div className="OrderList" aria-busy="true"><div className="OrderSkeleton" /></div></div>

  return <div className="Wrap Orders OrderPage">
    <header className="PageHead"><h1>Your order</h1><p>Keep the link to this page to yourself: anyone with it can see this order.</p></header>
    {!data.account.hasPassword && !getUser() && <section className="ClaimAccount">
      <div><h2>Keep all your orders in one place</h2><p>Your ATP ROYALE account for {data.account.email} is ready. Choose a password to sign in next time. It&apos;s optional.</p></div>
      <Link className="Btn" to={reset}>Choose a password</Link>
    </section>}
    <div className="OrderList">
      <OrderCard order={data.order} complaints={data.complaints} accessKey={key} onReported={load} onUpdated={order => setData(d => ({ ...d, order }))} />
    </div>
    <p className="Quiet OrdersFoot">Questions about this order? See <Link to="/help">Help and returns</Link> or <a href={`${CLIENT_URL}/contact`}>contact ATP</a> with order {data.order.orderNumber}.</p>
  </div>
}
