import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { createCheckout, getDeliveryAreas, getDeliveryOptions, getMemberPrice, getUser, guestCheckout, rememberDeviceOrder } from '../lib/api'
import { accountPath } from '../lib/auth'
import { money } from '../lib/config'
import ProductImage from '../components/ProductImage'
import { useCart } from '../store/cart'
import { useStoreData } from '../store/data'

export default function Cart() {
  const cart = useCart()
  const navigate = useNavigate()
  const user = getUser()
  const { settings, products } = useStoreData()
  const [delivery, setDelivery] = useState({ name: user?.fullName || '', phone: user?.phoneNumber || '', address: '', state: '', city: '', note: '' })
  // Signed out: buying as a guest. The email is where the receipt, the order's link and updates go.
  const [email, setEmail] = useState('')
  // Delivery choices come from the shop's settings; their fees are shown before paying.
  // The fee follows the buyer's state: FCT pays the Abuja fee, every other state the outside-Abuja fee.
  const [options, setOptions] = useState(null)
  const [collect, setCollect] = useState(false)
  // Where ATP delivers, and the cities that have their own price.
  const [areas, setAreas] = useState(null)
  useEffect(() => { getDeliveryAreas().then(setAreas).catch(() => setAreas([])) }, [])
  const area = areas?.find(a => a.state === delivery.state)
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  // Premium perk: the member price, shown before checkout and charged by the server.
  const [member, setMember] = useState(null)
  useEffect(() => { if (user) getMemberPrice().then(setMember).catch(() => setMember(null)) }, [])
  const discount = member?.discount || 0
  // The Premium price is on ATP's own items only, not on partners' items.
  const applies = item => (products || []).find(p => p._id === item._id)?.memberPriceApplies ?? item.memberPriceApplies ?? true
  const discountable = cart.items.filter(applies).reduce((sum, item) => sum + item.price * item.quantity, 0)
  const itemsTotal = discount && discountable ? cart.total - discountable + Math.round(discountable * (1 - discount / 100)) : cart.total
  const productIds = cart.items.map(item => item._id).join()
  useEffect(() => {
    if (!productIds) return
    getDeliveryOptions(cart.total, productIds.split(','), delivery.state, delivery.city).then(setOptions).catch(() => setOptions([]))
  }, [cart.total, productIds, delivery.state, delivery.city])
  const canCollect = !!options?.some(o => o.method === 'collection')
  const canDeliver = !!areas?.length
  const collecting = canCollect && (collect || !canDeliver)
  const chosen = options?.find(o => collecting ? o.method === 'collection' : o.method !== 'collection')
  const fee = chosen?.fee || 0
  const total = itemsTotal + fee

  const checkout = async event => {
    event.preventDefault()
    // Checked here rather than by the browser: in-app browsers (Instagram, WhatsApp) often show no warning bubble.
    const missing = !collecting && canDeliver && !delivery.state ? 'Choose the state we are delivering to.' : !delivery.name.trim() ? 'Enter the full name of the person receiving the order.' : delivery.phone.replace(/\D/g, '').length < 7 ? 'Enter a phone number we can call about the delivery.' : !collecting && delivery.address.trim().length < 8 ? 'Enter the full delivery address.' : ''
    const noEmail = !user && !/^\S+@\S+\.\S+$/.test(email.trim()) ? 'Enter your email address: we send your receipt and order updates there.' : ''
    if (noEmail || missing) { setError(noEmail || missing); return }
    setSubmitting(true); setError('')
    try {
      if (!chosen) { setError(!delivery.state ? 'Choose the state we are delivering to.' : area?.cities.length && !area.wholeState && !delivery.city ? 'Choose your city or town.' : `We don't deliver there yet. ${settings.supportPhone ? `Call ${settings.supportPhone} and we'll help.` : 'Contact ATP and we will help.'}`); return }
      const payload = { items: cart.items.map(item => ({ productId: item._id, quantity: item.quantity, size: item.size, color: item.color })), delivery, deliveryMethod: collecting ? 'collection' : 'delivery' }
      const data = user ? await createCheckout(payload) : await guestCheckout({ ...payload, email: email.trim() })
      if (data.key) rememberDeviceOrder({ id: data.order._id, key: data.key, orderNumber: data.order.orderNumber, total: data.order.total })
      window.location.assign(data.paymentUrl)
    } catch (requestError) {
      if (requestError.status === 401 && user) navigate(accountPath('/cart'))
      else setError(requestError.message)
    } finally { setSubmitting(false) }
  }

  const feeText = option => option ? `${option.fee ? money(option.fee) : 'Free'}${option.note ? `. ${option.note}` : ''}` : ''
  const contact = [settings.supportPhone, settings.supportEmail].filter(Boolean)

  if (!cart.items.length) return <div className="Wrap Bag">
    <header className="PageHead"><h1>Your bag</h1></header>
    <div className="Empty"><h2>Your bag is empty.</h2><p>Items you add will stay here on this device until you check out.</p><Link className="Btn" to="/catalog">Shop the collection</Link></div>
  </div>

  return <div className="Wrap Bag">
    <header className="PageHead"><h1>Your bag</h1><p>{cart.count} {cart.count === 1 ? 'item' : 'items'}</p></header>
    <div className="BagLayout">
      <section aria-label="Items in your bag">
        <ul className="BagLines">{cart.items.map(item => { const key = cart.keyFor(item); const options = [item.color, item.size && `Size ${item.size}`].filter(Boolean).join(', '); return <li key={key}>
          <Link to={`/product/${item.slug}`} className="BagThumb" tabIndex={-1} aria-hidden="true"><ProductImage src={item.image} /></Link>
          <div className="BagInfo">
            <h2><Link to={`/product/${item.slug}`}>{item.name}</Link></h2>
            {options && <p>{options}</p>}
            <p>{money(item.price)} each</p>
            <div className="BagQty">
              <div className="Stepper" role="group" aria-label={`Quantity of ${item.name}`}><button type="button" aria-label="One fewer" onClick={() => item.quantity === 1 ? cart.remove(key) : cart.update(key, item.quantity - 1)}>−</button><span aria-live="polite">{item.quantity}</span><button type="button" aria-label="One more" disabled={item.quantity >= item.stock} onClick={() => cart.update(key, item.quantity + 1)}>+</button></div>
              <button type="button" className="LinkBtn" onClick={() => cart.remove(key)}>Remove</button>
            </div>
          </div>
          <strong className="BagLineTotal">{money(item.price * item.quantity)}</strong>
        </li> })}</ul>
        <Link className="TextLink" to="/catalog">Continue shopping</Link>
      </section>

      <aside className="Checkout" aria-label="Checkout">
        <form onSubmit={checkout} noValidate>
          <h2>Order summary</h2>
          <dl className="Sums">
            <div><dt>Items</dt><dd>{discount > 0 && discountable > 0 && <s>{money(cart.total)}</s>}{money(itemsTotal)}</dd></div>
            {discount > 0 && discountable > 0 && <p className="Member">Premium member price: {discount}% off{discountable < cart.total ? ' ATP\'s own items' : ''}.</p>}
            <div><dt>{chosen ? chosen.label : 'Delivery'}</dt><dd>{chosen ? (fee ? money(fee) : 'Free') : 'Choose below'}</dd></div>
            <div className="SumTotal"><dt>Total</dt><dd>{money(total)}</dd></div>
          </dl>
          {!discount && member?.offer > 0 && <p className="Member">Premium members pay {member.offer}% less on ATP&apos;s own items.</p>}

          {!user && <div className="GuestBar">
            <strong>Checking out as a guest</strong>
            <span>No account needed. Have one? <Link to={accountPath('/cart')}>Sign in</Link>. ATP members, sign in for your member price.</span>
          </div>}
          <div className="Fields">
            <h3>How you get it</h3>
            {options === null || areas === null ? <p className="Quiet">Loading delivery options…</p> : !canDeliver && !canCollect ? <p className="FormNote">Checkout is paused while ATP sets its delivery prices.{contact.length ? ` Call or email ${contact.join(' or ')} to order now.` : ' Please check back soon.'}</p> : <>
              {canCollect && canDeliver && <div className="Choice" role="radiogroup" aria-label="Delivery or collection">{[[false, 'Deliver to me', 'The fee depends on where you are.'], [true, 'Collect from ATP', options.find(o => o.method === 'collection')?.note || 'Free.']].map(([value, label, note]) => <label key={label}><input type="radio" name="deliveryMethod" checked={collect === value} onChange={() => setCollect(value)} /><span><strong>{label}</strong><small>{note}</small></span></label>)}</div>}
              {!collecting && canDeliver && <>
                <label className="Field">State<select required value={delivery.state} onChange={event => setDelivery({ ...delivery, state: event.target.value, city: '' })}><option value="">Choose your state</option>{areas.map(a => <option key={a.state}>{a.state}</option>)}</select>{!area?.cities.length && chosen && <small>Delivery: {feeText(chosen)}</small>}</label>
                {area?.cities.length > 0 && <label className="Field">City or town<select required={!area.wholeState} value={delivery.city} onChange={event => setDelivery({ ...delivery, city: event.target.value })}><option value="">{area.wholeState ? `Elsewhere in ${delivery.state}` : 'Choose your city or town'}</option>{area.cities.map(city => <option key={city}>{city}</option>)}</select>{chosen && <small>Delivery: {feeText(chosen)}</small>}</label>}
              </>}
            </>}
            {!user && <><h3>Your email</h3>
              <label className="Field">Email<input required type="email" autoComplete="email" value={email} onChange={event => setEmail(event.target.value)} /><small>For your receipt, order updates and the link to follow your order.</small></label></>}
            <h3>{collecting ? 'Who is collecting' : 'Where it goes'}</h3>
            <label className="Field">Full name<input required autoComplete="name" value={delivery.name} onChange={event => setDelivery({ ...delivery, name: event.target.value })} /></label>
            <label className="Field">Phone number<input required type="tel" autoComplete="tel" value={delivery.phone} onChange={event => setDelivery({ ...delivery, phone: event.target.value })} /></label>
            {!collecting && <label className="Field">Delivery address<textarea required minLength={8} autoComplete="street-address" value={delivery.address} onChange={event => setDelivery({ ...delivery, address: event.target.value })} /></label>}
            <label className="Field">Note for ATP <span className="Optional">optional</span><input maxLength={300} value={delivery.note} placeholder={collecting ? 'When you plan to collect' : 'A landmark, gate code or best time'} onChange={event => setDelivery({ ...delivery, note: event.target.value })} /></label>
            {error && <p className="FormNote" role="alert">{error}</p>}
            <button className="Btn Wide" disabled={submitting}>{submitting ? 'Opening Paystack…' : `Pay ${money(total)}`}</button>
            <p className="Small">You&apos;ll pay on Paystack&apos;s secure page by card, bank transfer or USSD, then come back here. By paying you agree to our <Link to="/terms">terms</Link>.</p>
            {!user && <p className="Small GuestNote">We keep this order under an ATP ROYALE account for your email, so you can follow it and make a return claim. After you pay, we email you a link to choose a password. You don&apos;t have to.</p>}
          </div>
          <div className="SoldBy">
            <p>Sold and sent by ATP ROYALE, the club shop of Amateur Tennis Pro.</p>
            <p>Something wrong? Make a return claim within {settings.problemReportDays || 30} days of delivery. Claims are processed within 30 days. <Link to="/help#faults">Details</Link></p>
            {contact.length > 0 && <p>Questions: {contact.join(' or ')}</p>}
          </div>
        </form>
      </aside>
    </div>
  </div>
}
