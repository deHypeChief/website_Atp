/* eslint-disable react-refresh/only-export-components */
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Icon } from '@iconify/react'
import { money } from '../lib/config'
import { productImage, recoverProductImage } from '../lib/productImages'
import { useCart } from '../store/cart'

export const salePercent = product => product.compareAtPrice > product.price ? Math.round((1 - product.price / product.compareAtPrice) * 100) : 0

/**
 * Four things only: image, name, price and one action. The action adds to the bag straight
 * away, asks for a size first, or opens the product when a colour has to be chosen.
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
  const href = `/product/${product.slug}`

  const quickAdd = size => {
    cart.add(product, size ? { size } : {})
    setPicking(false)
  }

  let action = null
  if (soldOut) action = <Link className="rxCardAction isMuted" to={href} aria-label={`${product.name} is sold out, view details`}><Icon icon="solar:arrow-right-up-linear" /></Link>
  else if (colors.length) action = <Link className="rxCardAction" to={href} aria-label={`Choose a colour for ${product.name}`}><Icon icon="solar:arrow-right-up-linear" /></Link>
  else if (sizes.length) action = <button type="button" className={`rxCardAction ${picking ? 'isOpen' : ''}`} aria-expanded={picking} aria-label={picking ? 'Close sizes' : `Add ${product.name} to bag`} onClick={() => setPicking(open => !open)}><Icon icon={picking ? 'solar:close-circle-linear' : 'solar:add-circle-linear'} /></button>
  else action = <button type="button" className="rxCardAction" aria-label={`Add ${product.name} to bag`} onClick={() => quickAdd()}><Icon icon="solar:add-circle-linear" /></button>

  return <article className={`rxCard ${soldOut ? 'isSoldOut' : ''}`}>
    <div className="rxCardMedia">
      <Link to={href} aria-label={product.name} tabIndex={-1}>
        <img className="rxCardImage" src={productImage(images[0], product.category)} onError={event => recoverProductImage(event, product.category)} alt={product.name} loading="lazy" />
        {images[1] && <img className="rxCardImageAlt" src={productImage(images[1], product.category)} alt="" loading="lazy" aria-hidden="true" />}
      </Link>
      {badge && <span className={`rxBadge ${sale && !soldOut ? 'isSale' : ''} ${soldOut ? 'isOut' : ''}`}>{badge}</span>}
      {picking && <div className="rxQuickSizes" role="group" aria-label={`Choose a size for ${product.name}`}>
        <small>Choose a size</small>
        <div>{sizes.map(size => <button type="button" key={size} onClick={() => quickAdd(size)}>{size}</button>)}</div>
      </div>}
    </div>
    <div className="rxCardInfo">
      <div>
        <h3><Link to={href}>{product.name}</Link></h3>
        <div className="rxPrice">
          <strong className={sale ? 'isSale' : ''}>{money(product.price)}</strong>
          {sale > 0 && <del>{money(product.compareAtPrice)}</del>}
        </div>
      </div>
      {action}
    </div>
  </article>
}
