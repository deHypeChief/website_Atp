import { useEffect, useState } from 'react'
import { Icon } from '@iconify/react'
import { Link, useSearchParams } from 'react-router-dom'
import { verifyOrder } from '../lib/api'
import { useCart } from '../store/cart'

export default function PaymentCallback() {
  const [params] = useSearchParams()
  const cart = useCart()
  const orderId = params.get('orderId')
  const reference = params.get('reference') || params.get('trxref')
  const invalidCallback = !orderId || !reference
  const [state, setState] = useState(invalidCallback ? { status: 'error', message: 'The payment confirmation link is incomplete.', order: null } : { status: 'loading', message: 'Confirming your ATP ROYALE payment…', order: null })

  const [tries, setTries] = useState(0)
  useEffect(() => {
    if (!orderId || !reference) return
    // A bank transfer can still be on its way (pending); a late payment for a sold-out item is refunded.
    verifyOrder(orderId, reference).then(data => {
      if (data.pending) { setState({ status: 'pending', message: data.message, order: data.order }); return }
      cart.clear(); setState({ status: data.refunded ? 'refunded' : 'success', message: data.message, order: data.order })
    }).catch(error => setState({ status: 'error', message: error.message, order: null }))
  // cart methods intentionally excluded so verification only follows URL values
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orderId, reference, tries])

  return <section className={`RoyalePaymentState ${state.status}`}><div><Icon icon={state.status === 'success' ? 'solar:check-circle-bold' : state.status === 'error' ? 'solar:danger-triangle-bold' : state.status === 'refunded' ? 'solar:card-recive-linear' : state.status === 'pending' ? 'solar:clock-circle-linear' : 'solar:refresh-circle-linear'} /><p>ATP ROYALE / PAYMENT</p><h1>{state.status === 'success' ? 'Order secured.' : state.status === 'error' ? 'Payment needs attention.' : state.status === 'refunded' ? 'Refund on its way.' : state.status === 'pending' ? 'Waiting for your bank.' : 'Checking the score.'}</h1><span>{state.message}</span>{state.order && <dl><div><dt>Order</dt><dd>{state.order.orderNumber}</dd></div><div><dt>Total</dt><dd>₦{Number(state.order.total).toLocaleString('en-NG')}</dd></div><div><dt>Status</dt><dd>{state.order.status}</dd></div></dl>}<div>{state.status === 'pending' && <button type="button" className="RoyaleButton" onClick={() => { setState(current => ({ ...current, status: 'loading', message: 'Checking again…' })); setTries(n => n + 1) }}>Check again <Icon icon="solar:refresh-linear" /></button>}<Link className="RoyaleButton" to="/orders">Track your order <Icon icon="solar:arrow-right-linear" /></Link><Link to="/catalog">Return to the collection</Link></div></div></section>
}
