import { Link } from 'react-router-dom'
import { money } from '../lib/config'
import { useCart } from '../store/cart'
import ProductImage from './ProductImage'

/** One product: picture, section, name, price, and a quick add for items without sizes or colours. */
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
      <span className="CardBody"><small>{product.category === 'Bags' ? 'Accessories' : product.category}</small><h3>{product.name}</h3></span>
    </Link>
    <div className="CardFoot">
      <p className="CardPrice"><span>{money(product.price)}</span>{product.compareAtPrice > product.price && <del>{money(product.compareAtPrice)}</del>}{inBag > 0 && <small aria-live="polite">{inBag} in bag</small>}</p>
      {!soldOut && (hasOptions
        ? <Link className="CardAdd" to={`/product/${product.slug}`}>Choose</Link>
        : <button type="button" className="CardAdd" disabled={!canAdd} onClick={() => cart.add(product)} aria-label={`Add ${product.name} to bag`}>Add</button>)}
    </div>
  </article>
}
