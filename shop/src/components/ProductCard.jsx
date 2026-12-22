import { Link } from 'react-router-dom'
import { money } from '../lib/config'
import { useCart } from '../store/cart'
import ProductImage from './ProductImage'

/** One product in a grid: picture, name, price, and a quick add for items without sizes or colours. */
export default function ProductCard({ product }) {
  const cart = useCart()
  const hasOptions = Boolean(product.sizes?.length || product.colors?.length)
  const inBag = cart.items.filter(item => item._id === product._id).reduce((sum, item) => sum + item.quantity, 0)
  const line = hasOptions ? null : cart.items.find(item => item._id === product._id && !item.size && !item.color)
  const soldOut = !product.stock
  const canAdd = !soldOut && (!line || line.quantity < product.stock)
  return <article className="Card">
    <Link className="CardLink" to={`/product/${product.slug}`}>
      <ProductImage src={product.images?.[0]} alt={product.name} loading="lazy" />
      {(soldOut || product.badge) && <span className={`CardTag ${soldOut ? 'out' : ''}`}>{soldOut ? 'Sold out' : product.badge}</span>}
      <h3>{product.name}</h3>
    </Link>
    <p className="CardPrice"><span>{money(product.price)}</span>{product.compareAtPrice > product.price && <del>{money(product.compareAtPrice)}</del>}</p>
    <div className="CardAction">
      {soldOut ? null : hasOptions
        ? <Link to={`/product/${product.slug}`}>{product.sizes?.length ? 'Choose a size' : 'Choose a colour'}</Link>
        : <button type="button" disabled={!canAdd} onClick={() => cart.add(product)}>{inBag ? (canAdd ? 'Add another' : 'All in your bag') : 'Add to bag'}</button>}
      {inBag > 0 && <small aria-live="polite">{inBag} in your bag</small>}
    </div>
  </article>
}
