import { useEffect, useRef, useState } from 'react'
import { Icon } from '@iconify/react'
import { Link, useLocation } from 'react-router-dom'
import { money } from '../lib/config'
import { useCart } from '../store/cart'
import ProductImage from './ProductImage'

const SHOW_FOR = 7000

/**
 * Says clearly that something went into the bag: the item, what's in the bag now, and the way to
 * check out. Top right on large screens, a sheet at the bottom on phones. It closes on its own
 * after a few seconds (not while the pointer or focus is on it), with Escape, or by carrying on.
 */
export default function AddedToBag() {
  const cart = useCart()
  const { pathname } = useLocation()
  const added = cart.added
  const [held, setHeld] = useState(false)
  const box = useRef(null)
  const line = added && cart.items.find(item => cart.keyFor(item) === added.key)

  useEffect(() => { if (added && pathname === '/cart') cart.dismissAdded() }, [added, pathname, cart])
  useEffect(() => {
    if (!added || held) return undefined
    const t = setTimeout(cart.dismissAdded, SHOW_FOR)
    return () => clearTimeout(t)
  }, [added, held, cart])
  useEffect(() => {
    if (!added) return undefined
    const onKey = event => { if (event.key === 'Escape') cart.dismissAdded() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [added, cart])

  if (!added || pathname === '/cart') return null
  const options = [added.size && `Size ${added.size}`, added.color].filter(Boolean).join(' · ')
  return <aside className="Added" key={added.at} ref={box} aria-labelledby="added-title"
    onPointerEnter={() => setHeld(true)} onPointerLeave={() => setHeld(false)}
    onFocus={() => setHeld(true)} onBlur={event => { if (!box.current?.contains(event.relatedTarget)) setHeld(false) }}>
    <header className="AddedHead">
      <span className="AddedTick" aria-hidden="true"><Icon icon="solar:check-circle-bold" /></span>
      <h2 id="added-title" role="status">Added to your bag</h2>
      <button type="button" className="AddedClose" onClick={cart.dismissAdded} aria-label="Close"><Icon icon="solar:close-circle-linear" aria-hidden="true" /></button>
    </header>
    <div className="AddedItem">
      <span className={`AddedPic${added.cutout ? ' Cutout' : ''}`}><ProductImage src={added.image} alt="" /></span>
      <span className="AddedText">
        <strong>{added.name}</strong>
        {options && <small>{options}</small>}
        <small>{money(added.price)}{line?.quantity > 1 ? ` · ${line.quantity} in your bag` : ''}</small>
      </span>
    </div>
    <p className="AddedSum"><span>Bag: {cart.count} {cart.count === 1 ? 'item' : 'items'}</span><strong>{money(cart.total)}</strong></p>
    <div className="AddedActions">
      <Link className="Btn Wide" to="/cart" onClick={cart.dismissAdded}>View bag and check out</Link>
      <button type="button" className="LinkBtn" onClick={cart.dismissAdded}>Keep shopping</button>
    </div>
    {!held && <i className="AddedTimer" style={{ animationDuration: `${SHOW_FOR}ms` }} aria-hidden="true" />}
  </aside>
}
