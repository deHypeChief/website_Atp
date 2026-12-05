import { useState } from 'react'
import { Icon } from '@iconify/react'
import { Link } from 'react-router-dom'
import { createCheckout, getUser } from '../lib/api'
import { clientAuthUrl } from '../lib/auth'
import { money } from '../lib/config'
import { productImage, recoverProductImage } from '../lib/productImages'
import { useCart } from '../store/cart'
import { useStoreData } from '../store/data'

/** Reads "…over ₦75,000" from the delivery offer, so the bag can show how close the shopper is. */
const deliveryThreshold = text => {
  if (!/deliver/i.test(text || '')) return 0
  const match = String(text).match(/₦\s?([\d,]+)/)
  return match ? Number(match[1].replace(/,/g, '')) : 0
}

export default function Cart() {
  const cart = useCart()
  const { settings } = useStoreData()
  const user = getUser()
  const [delivery, setDelivery] = useState({ name: user?.fullName || '', phone: user?.phoneNumber || '', address: '' })
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const threshold = deliveryThreshold(settings.announcement)
  const remaining = threshold ? Math.max(0, threshold - cart.total) : 0

  const checkout = async event => {
    event.preventDefault()
    if (!user) { window.location.assign(clientAuthUrl('login', '/cart')); return }
    setSubmitting(true); setError('')
    try {
      const data = await createCheckout({ items: cart.items.map(item => ({ productId: item._id, quantity: item.quantity, size: item.size, color: item.color })), delivery })
      window.location.assign(data.paymentUrl)
    } catch (requestError) {
      if (requestError.status === 401) window.location.assign(clientAuthUrl('login', '/cart'))
      else setError(requestError.message)
    } finally { setSubmitting(false) }
  }

  if (!cart.items.length) return <div className="rxBag">
    <div className="rxState rxStatePage">
      <Icon icon="solar:bag-3-linear" />
      <h1>Your bag is empty.</h1>
      <p>Pieces you add will wait here until you’re ready to check out.</p>
      <div className="rxStateActions"><Link className="rxButton" to="/catalog?sort=newest">Shop new in</Link><Link className="rxButton rxButtonGhost" to="/catalog">Shop all</Link></div>
    </div>
  </div>

  return <div className="rxBag">
    <header className="rxBagHead"><h1>Your bag <span>({cart.count} {cart.count === 1 ? 'item' : 'items'})</span></h1><Link to="/catalog"><Icon icon="solar:arrow-left-linear" />Continue shopping</Link></header>

    {threshold > 0 && <div className="rxProgress" role="status">
      <p>{remaining ? <>You’re <b>{money(remaining)}</b> away from complimentary Abuja delivery.</> : <><Icon icon="solar:check-circle-bold" />Your order qualifies for complimentary Abuja delivery.</>}</p>
      <span><i style={{ width: `${Math.min(100, (cart.total / threshold) * 100)}%` }} /></span>
    </div>}

    <div className="rxBagLayout">
      <section className="rxBagItems" aria-label="Items in your bag">
        {cart.items.map(item => {
          const key = cart.keyFor(item)
          return <article key={key} className="rxBagItem">
            <Link to={`/product/${item.slug}`} className="rxBagImage"><img src={productImage(item.image, item.category)} onError={event => recoverProductImage(event, item.category)} alt={item.name} /></Link>
            <div className="rxBagInfo">
              <h3><Link to={`/product/${item.slug}`}>{item.name}</Link></h3>
              {(item.color || item.size) && <p>{[item.color && `Colour: ${item.color}`, item.size && `Size: ${item.size}`].filter(Boolean).join(' · ')}</p>}
              <strong>{money(item.price)}</strong>
              <div className="rxBagControls">
                <div className="rxStepper" aria-label={`${item.name} quantity`}>
                  <button aria-label={`Reduce ${item.name} quantity`} onClick={() => item.quantity === 1 ? cart.remove(key) : cart.update(key, item.quantity - 1)}><Icon icon="solar:minus-circle-linear" /></button>
                  <span>{item.quantity}</span>
                  <button aria-label={`Increase ${item.name} quantity`} disabled={item.quantity >= item.stock} onClick={() => cart.update(key, item.quantity + 1)}><Icon icon="solar:add-circle-linear" /></button>
                </div>
                <button className="rxRemove" onClick={() => cart.remove(key)}><Icon icon="solar:trash-bin-minimalistic-linear" />Remove</button>
              </div>
            </div>
            <b className="rxBagLine">{money(item.price * item.quantity)}</b>
          </article>
        })}
      </section>

      <aside className="rxSummary" id="checkout">
        <form onSubmit={checkout}>
          <h2>Order summary</h2>
          <dl>
            <div><dt>Subtotal</dt><dd>{money(cart.total)}</dd></div>
            <div><dt>Delivery</dt><dd>{threshold && !remaining ? 'Complimentary (Abuja)' : 'Confirmed by ATP after checkout'}</dd></div>
            <div className="rxSummaryTotal"><dt>Total to pay now</dt><dd>{money(cart.total)}</dd></div>
          </dl>

          {!user ? <div className="rxGate">
            <h3>Sign in to check out</h3>
            <p>Your ATP account connects payment, delivery and order tracking.</p>
            <a className="rxButton rxButtonBlock" href={clientAuthUrl('login', '/cart')}>Sign in and check out</a>
            <a className="rxTextLink" href={clientAuthUrl('signup', '/cart')}>New here? Create an ATP account</a>
          </div> : <div className="rxDeliveryForm">
            <h3>Delivery details</h3>
            <label>Full name<input required autoComplete="name" value={delivery.name} onChange={event => setDelivery({ ...delivery, name: event.target.value })} /></label>
            <label>Phone number<input required type="tel" autoComplete="tel" value={delivery.phone} onChange={event => setDelivery({ ...delivery, phone: event.target.value })} /></label>
            <label>Delivery address<textarea required autoComplete="street-address" rows={3} value={delivery.address} onChange={event => setDelivery({ ...delivery, address: event.target.value })} /></label>
            {error && <p className="rxFormError" role="alert">{error}</p>}
            <button className="rxButton rxButtonBlock" disabled={submitting}>{submitting ? 'Opening secure checkout…' : `Pay ${money(cart.total)}`}<Icon icon="solar:lock-keyhole-minimalistic-linear" /></button>
          </div>}
          <p className="rxSecure"><Icon icon="solar:shield-check-linear" />Payments are processed securely by Paystack.</p>
        </form>
      </aside>
    </div>
  </div>
}
