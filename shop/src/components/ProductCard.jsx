import { useState } from 'react'
import { Icon } from '@iconify/react'
import { Link } from 'react-router-dom'
import { money } from '../lib/config'
import { useCart } from '../store/cart'
import ProductImage from './ProductImage'

/**
 * One product: picture in a dark box, then section, name and price underneath.
 * With a back photo, the picture turns over to the back on hover, or with the turn button on a phone.
 */
export default function ProductCard({ product }) {
  const cart = useCart()
  const hasOptions = Boolean(product.sizes?.length || product.colors?.length)
  const inBag = cart.items.filter(item => item._id === product._id).reduce((sum, item) => sum + item.quantity, 0)
  const line = hasOptions ? null : cart.items.find(item => item._id === product._id && !item.size && !item.color)
  const soldOut = !product.stock
  const canAdd = !soldOut && (!line || line.quantity < product.stock)
  const to = `/product/${product.slug}`
  const back = product.images?.[1]
  const [turned, setTurned] = useState(false)
  return <article className={`Card${back ? ' CanTurn' : ''}${product.cutout ? ' Cutout' : ''}${turned ? ' Turned' : ''}`}>
    <div className="CardBox">
      <Link to={to} tabIndex={-1} aria-hidden="true">{back
        ? <span className="Flipper"><span className="Face Front"><ProductImage src={product.images[0]} alt="" loading="lazy" /></span><span className="Face Back"><ProductImage src={back} alt="" loading="lazy" /></span></span>
        : <ProductImage src={product.images?.[0]} alt="" loading="lazy" />}</Link>
      {back && <button type="button" className="CardTurn" aria-pressed={turned} aria-label={turned ? `Show the front of ${product.name}` : `Show the back of ${product.name}`} onClick={() => setTurned(t => !t)}><Icon icon="solar:refresh-linear" aria-hidden="true" /></button>}
      <i className="CardSheen" aria-hidden="true" />
      {(soldOut || product.badge) && <span className={`CardTag ${soldOut ? 'out' : ''}`}>{soldOut ? 'Sold out' : product.badge}</span>}
      {!soldOut && (hasOptions
        ? <Link className="CardQuick" to={to} aria-label={`Choose options for ${product.name}`}><Icon icon="solar:bag-3-linear" aria-hidden="true" /></Link>
        : <button type="button" className="CardQuick" disabled={!canAdd} onClick={() => cart.add(product)} aria-label={`Add ${product.name} to bag`}><Icon icon="solar:bag-3-linear" aria-hidden="true" />{inBag > 0 && <b>{inBag}</b>}</button>)}
    </div>
    <p className="CardCat">{product.category === 'Bags' ? 'Accessories' : product.category}</p>
    <h3><Link to={to}>{product.name}</Link></h3>
    {product.details?.find(d => d.key === 'brand') && <p className="CardBrand">{product.details.find(d => d.key === 'brand').value}</p>}
    <p className="CardPrice"><span>{money(product.price)}</span>{product.compareAtPrice > product.price && <del>{money(product.compareAtPrice)}</del>}</p>
  </article>
}
