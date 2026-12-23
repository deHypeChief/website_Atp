import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { getGuestOrder, guestOrderPath, verifyOrder } from '../lib/api'
import { accountPath } from '../lib/auth'
import { useCart } from '../store/cart'

export default function PaymentCallback() {
  const [params] = useSearchParams()
  const cart = useCart()
  const orderId = params.get('orderId')
  const reference = params.get('reference') || params.get('trxref')
  // A guest's order: opened with its private key, and its account may still need a password.
  const key = params.get('key') || ''
  const [account, setAccount] = useState(null)
  const invalidCallback = !orderId || !reference
  const [state, setState] = useState(invalidCallback ? { status: 'error', message: 'This link is missing the payment details. Open Your orders to see whether the order was paid.', order: null } : { status: 'loading', message: 'This takes a few seconds.', order: null })

  const [tries, setTries] = useState(0)
  useEffect(() => {
    if (!orderId || !reference) return
    // A bank transfer can still be on its way (pending); a late payment for a sold-out item is refunded.
    verifyOrder(orderId, reference, key).then(data => {
      if (key) getGuestOrder(orderId, key).then(found => setAccount(found.account)).catch(() => {})
      if (data.pending) { setState({ status: 'pending', message: data.message, order: data.order }); return }
      cart.clear(); setState({ status: data.refunded ? 'refunded' : 'success', message: data.message, order: data.order })
    }).catch(error => setState({ status: 'error', message: error.message, order: null }))
  // cart methods intentionally excluded so verification only follows URL values
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orderId, reference, tries])

  const titles = { success: 'Payment received. Thank you.', error: "We couldn't confirm this payment.", refunded: 'Your refund is on its way.', pending: 'Waiting for your bank.', loading: 'Checking your payment…' }
  return <div className="Wrap PageState Paid" aria-live="polite">
    <h1>{titles[state.status]}</h1>
    <p>{state.message}</p>
    {state.status === 'error' && <p className="Quiet">If money left your account, it is safe: check {key ? <Link to={guestOrderPath(orderId, key)}>your order</Link> : <Link to="/orders">Your orders</Link>} in a few minutes, or contact ATP.</p>}
    {state.order && <dl className="Receipt"><div><dt>Order</dt><dd>{state.order.orderNumber}</dd></div><div><dt>Total</dt><dd>₦{Number(state.order.total).toLocaleString('en-NG')}</dd></div><div><dt>Status</dt><dd>{state.order.status}</dd></div></dl>}
    {key && state.status === 'success' && account && !account.hasPassword && <section className="ClaimAccount">
      <div><h2>Your ATP ROYALE account is ready</h2><p>We&apos;ve kept this order under {account.email}. Choose a password to sign in next time and see all your orders in one place. It&apos;s optional: the link in your email always opens this order.</p></div>
      <Link className="Btn" to={`${accountPath(guestOrderPath(orderId, key), 'reset')}&email=${encodeURIComponent(account.email)}`}>Choose a password</Link>
    </section>}
    <div className="PageActions">{state.status === 'pending' && <button type="button" className="Btn" onClick={() => { setState(current => ({ ...current, status: 'loading', message: 'Checking again…' })); setTries(n => n + 1) }}>Check again</button>}<Link className={state.status === 'pending' ? 'Btn Ghost' : 'Btn'} to={key ? guestOrderPath(orderId, key) : '/orders'}>{key ? 'Follow your order' : 'Go to your orders'}</Link><Link className="TextLink" to="/catalog">Keep shopping</Link></div>
  </div>
}
