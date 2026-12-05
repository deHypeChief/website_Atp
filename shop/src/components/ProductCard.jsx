/* eslint-disable react-refresh/only-export-components */
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Icon } from '@iconify/react'
import { money } from '../lib/config'
import { productImage, recoverProductImage } from '../lib/productImages'
import { useCart } from '../store/cart'

export const salePercent = product => product.compareAtPrice > product.price ? Math.round((1 - product.price / product.compareAtPrice) * 100) : 0

/**
 * Product tile: image first, a second image on hover, and a quick add that respects options.
 * Pieces with sizes only can be added straight from the tile; anything with colours opens the product.
 */
export default function ProductCard({ product }) {
  const cart = useCart()
  const [picking, setPicking] = useState(false)
  const images = (product.images || []).filter(Boolean)
  const sizes = product.sizes || []
  const colors = product.colors || []
  const soldOut = !product.stock || (colors.length > 0 && colors.every(option => !option.stock))
  const sale = salePercent(product)
  const badge = soldOut ? 'Sold out' : sale ? `-${sale}%` : product.badge
  const canQuickAdd = !soldOut && !colors.length
  const href = `/product/${product.slug}`

  const quickAdd = size => {
    cart.add(product, size ? { size } : {})
    setPicking(false)
  }

  return <article className={`rxCard ${soldOut ? 'isSoldOut' : ''}`}>
    <div className="rxCardMedia">
      <Link to={href} aria-label={product.name} tabIndex={-1}>
        <img className="rxCardImage" src={productImage(images[0], product.category)} onError={event => recoverProductImage(event, product.category)} alt={product.name} loading="lazy" />
        {images[1] && <img className="rxCardImageAlt" src={productImage(images[1], product.category)} alt="" loading="lazy" aria-hidden="true" />}
      </Link>
      {badge && <span className={`rxBadge ${sale && !soldOut ? 'isSale' : ''} ${soldOut ? 'isOut' : ''}`}>{badge}</span>}
      {canQuickAdd && (sizes.length
        ? <div className={`rxQuick ${picking ? 'isOpen' : ''}`} onMouseLeave={() => setPicking(false)}>
            {picking
              ? <div className="rxQuickSizes" role="group" aria-label={`Choose a size for ${product.name}`}>{sizes.map(size => <button type="button" key={size} onClick={() => quickAdd(size)}>{size}</button>)}</div>
              : <button type="button" className="rxQuickButton" onClick={() => setPicking(true)}><Icon icon="solar:add-circle-linear" />Quick add</button>}
          </div>
        : <div className="rxQuick"><button type="button" className="rxQuickButton" onClick={() => quickAdd()}><Icon icon="solar:add-circle-linear" />Quick add</button></div>)}
      {!soldOut && colors.length > 0 && <div className="rxQuick"><Link className="rxQuickButton" to={href}><Icon icon="solar:palette-linear" />Choose colour</Link></div>}
    </div>
    <div className="rxCardInfo">
      <h3><Link to={href}>{product.name}</Link></h3>
      <div className="rxPrice">
        <strong className={sale ? 'isSale' : ''}>{money(product.price)}</strong>
        {sale > 0 && <del>{money(product.compareAtPrice)}</del>}
      </div>
      {colors.length > 1 && <small className="rxCardMeta">{colors.length} colours</small>}
    </div>
  </article>
}
