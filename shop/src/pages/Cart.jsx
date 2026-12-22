import { useEffect, useState } from 'react'
import { Icon } from '@iconify/react'
import { Link } from 'react-router-dom'
import { createCheckout, getDeliveryAreas, getDeliveryOptions, getMemberPrice, getUser } from '../lib/api'
import { clientAuthUrl } from '../lib/auth'
import { money } from '../lib/config'
import { productImage, recoverProductImage } from '../lib/productImages'
import { useCart } from '../store/cart'
import { useStoreData } from '../store/data'

export default function Cart() {
  const cart = useCart()
  const user = getUser()
  const { settings, products } = useStoreData()
  const [delivery, setDelivery] = useState({ name: user?.fullName || '', phone: user?.phoneNumber || '', address: '', state: '', city: '', note: '' })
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
    if (!user) { window.location.assign(clientAuthUrl('login', '/cart')); return }
    setSubmitting(true); setError('')
    try {
      if (!chosen) { setError(!delivery.state ? 'Choose the state we are delivering to.' : area?.cities.length && !area.wholeState && !delivery.city ? 'Choose your city.' : "We don't deliver there yet. Please contact ATP."); return }
      const data = await createCheckout({ items: cart.items.map(item => ({ productId: item._id, quantity: item.quantity, size: item.size, color: item.color })), delivery, deliveryMethod: collecting ? 'collection' : 'delivery' })
      window.location.assign(data.paymentUrl)
    } catch (requestError) {
      if (requestError.status === 401) window.location.assign(clientAuthUrl('login', '/cart'))
      else setError(requestError.message)
    } finally { setSubmitting(false) }
  }

  return <div className="RoyaleCart RoyaleShell">
    <header className="RoyaleCartHead"><div><p>ATP ROYALE / Your order</p><h1>The<br/>club bag.</h1></div><div><strong>{String(cart.count).padStart(2, '0')}</strong><span>{cart.count === 1 ? 'piece selected' : 'pieces selected'}</span><Link to="/catalog"><Icon icon="solar:arrow-left-linear" /> Continue shopping</Link></div></header>
    {!cart.items.length ? <section className="RoyaleEmptyCart"><Icon icon="solar:bag-cross-linear" /><p>YOUR ATP ROYALE BAG</p><h2>Ready for a first piece?</h2><span>Browse the collection and build your club kit.</span><Link className="RoyaleButton" to="/catalog">Shop the collection <Icon icon="solar:arrow-right-linear" /></Link></section> : <div className="RoyaleCartLayout">
      <section className="RoyaleCartItems"><header><h2>Bag manifest</h2><span>{cart.count} {cart.count === 1 ? 'item' : 'items'}</span></header>{cart.items.map((item, index) => { const key = cart.keyFor(item); return <article key={key}><span className="RoyaleCartIndex">{String(index + 1).padStart(2, '0')}</span><img src={productImage(item.image, item.category)} onError={event => recoverProductImage(event, item.category)} alt={item.name} /><div className="RoyaleCartItemInfo"><small>ATP ROYALE / {item.size || item.color ? [item.color, item.size].filter(Boolean).join(' / ') : 'Club issue'}</small><h3><Link to={`/product/${item.slug}`}>{item.name}</Link></h3><strong>{money(item.price)}</strong><div className="RoyaleCartActions"><div><button aria-label={`Reduce ${item.name} quantity`} onClick={() => item.quantity === 1 ? cart.remove(key) : cart.update(key, item.quantity - 1)}>−</button><span>{item.quantity}</span><button aria-label={`Increase ${item.name} quantity`} disabled={item.quantity >= item.stock} onClick={() => cart.update(key, item.quantity + 1)}>+</button></div><button onClick={() => cart.remove(key)}>Remove</button></div></div><div className="RoyaleLineTotal"><small>Line total</small><strong>{money(item.price * item.quantity)}</strong></div></article>})}</section>
      <aside className="RoyaleCheckout"><form onSubmit={checkout}><header><span>Checkout ticket</span><Icon icon="solar:shield-check-linear" /></header><div className="RoyaleCheckoutTotal"><small>Order total</small>{discount > 0 && discountable > 0 && <p className="RoyaleMemberPrice"><s>{money(cart.total)}</s> Premium price · {discount}% off{discountable < cart.total ? ' selected items' : ''}</p>}<h2>{money(total)}</h2>{!discount && member?.offer > 0 && <p className="RoyaleMemberPrice">Premium members save {member.offer}% on selected items.</p>}<dl className="RoyaleTotals"><div><dt>Items</dt><dd>{money(itemsTotal)}</dd></div><div><dt>{chosen ? chosen.label : 'Delivery'}</dt><dd>{chosen ? (fee ? money(fee) : 'Free') : '—'}</dd></div></dl></div>{!user ? <div className="RoyaleAuthGate"><p>PLAYER ACCOUNT REQUIRED</p><h3>Sign in to checkout.</h3><span>Your ATP account connects payment, delivery and order tracking.</span><a className="RoyaleButton" href={clientAuthUrl('login', '/cart')}>Sign in to continue <Icon icon="solar:arrow-right-linear" /></a><a href={clientAuthUrl('signup', '/cart')}>New player? Create an ATP account</a></div> : <div className="RoyaleDelivery"><p>HOW YOU GET IT</p>{options === null || areas === null ? <small>Loading delivery choices…</small> : !canDeliver && !canCollect ? <p className="RoyaleCheckoutError">Checkout is paused while the shop sets its delivery prices. Please check back soon{settings.supportPhone ? ` or call ${settings.supportPhone}` : ''}.</p> : <>{canCollect && canDeliver && <div className="RoyaleMethods" role="radiogroup" aria-label="Delivery choice">{[[false, 'Deliver to me', 'Fee depends on where you are'], [true, 'Collect from ATP', options.find(o => o.method === 'collection')?.note]].map(([value, label, note]) => <label key={label} className={collect === value ? 'active' : ''}><input type="radio" name="deliveryMethod" checked={collect === value} onChange={() => setCollect(value)} /><span><strong>{label}</strong><em>{value ? 'Free' : ''}</em>{note && <small>{note}</small>}</span></label>)}</div>}{!collecting && canDeliver && <><label>State<select required value={delivery.state} onChange={event => setDelivery({ ...delivery, state: event.target.value, city: '' })}><option value="">Choose your state</option>{areas.map(a => <option key={a.state}>{a.state}</option>)}</select>{!area?.cities.length && chosen && <small>{chosen.label}: {chosen.fee ? money(chosen.fee) : 'free'}{chosen.note ? ` · ${chosen.note}` : ''}</small>}</label>{area?.cities.length > 0 && <label>City or town<select required={!area.wholeState} value={delivery.city} onChange={event => setDelivery({ ...delivery, city: event.target.value })}><option value="">{area.wholeState ? `Elsewhere in ${delivery.state}` : 'Choose your city'}</option>{area.cities.map(city => <option key={city}>{city}</option>)}</select>{chosen && <small>{chosen.label}: {chosen.fee ? money(chosen.fee) : 'free'}{chosen.note ? ` · ${chosen.note}` : ''}</small>}</label>}</>}</>}<p>{collecting ? 'COLLECTION DETAILS' : 'DELIVERY DETAILS'}</p><label>Full name<input required value={delivery.name} onChange={event => setDelivery({ ...delivery, name: event.target.value })} /></label><label>Phone number<input required type="tel" value={delivery.phone} onChange={event => setDelivery({ ...delivery, phone: event.target.value })} /></label>{!collecting && <label>Delivery address<textarea required minLength={8} value={delivery.address} onChange={event => setDelivery({ ...delivery, address: event.target.value })} /></label>}<label>Note for the team <small>(optional)</small><input maxLength={300} value={delivery.note} placeholder={collecting ? 'When you plan to collect' : 'Landmark, gate code, best time'} onChange={event => setDelivery({ ...delivery, note: event.target.value })} /></label>{error && <p className="RoyaleCheckoutError">{error}</p>}<button className="RoyalePayButton" disabled={submitting || !chosen}>{submitting ? 'Opening Paystack…' : 'Pay securely'}<Icon icon="solar:arrow-right-up-linear" /></button><small>Powered and protected by Paystack.</small><div className="RoyaleSellerNote"><p>Sold and shipped by ATP ROYALE, the club shop of Amateur Tennis Pro.</p>{settings.returnsNote && <p>{settings.returnsNote}</p>}{(settings.supportPhone || settings.supportEmail) && <p>Questions: {[settings.supportPhone, settings.supportEmail].filter(Boolean).join(' · ')}</p>}</div></div>}</form></aside>
    </div>}
  </div>
}
