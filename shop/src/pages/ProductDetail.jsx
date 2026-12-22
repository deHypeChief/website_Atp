import { useEffect, useState } from 'react'
import { Icon } from '@iconify/react'
import { Link, useParams } from 'react-router-dom'
import ProductCard from '../components/ProductCard'
import { getProduct } from '../lib/api'
import { money } from '../lib/config'
import { productImage, recoverProductImage } from '../lib/productImages'
import { useCart } from '../store/cart'
import { useStoreData } from '../store/data'

export default function ProductDetail() {
  const { slug } = useParams()
  const { products } = useStoreData()
  const cart = useCart()
  const [fetched, setFetched] = useState({ slug: '', product: null, error: '', loading: false })
  const [image, setImage] = useState(0)
  const [size, setSize] = useState('')
  const [color, setColor] = useState('')
  const [message, setMessage] = useState('')

  useEffect(() => {
    const cached = products.find(item => item.slug === slug)
    if (cached) return
    let active = true
    Promise.resolve().then(() => { if (active) setFetched({ slug, product: null, error: '', loading: true }) })
    getProduct(slug).then(product => { if (active) setFetched({ slug, product, error: '', loading: false }) }).catch(requestError => { if (active) setFetched({ slug, product: null, error: requestError.message, loading: false }) })
    return () => { active = false }
  }, [slug, products])

  const product = products.find(item => item.slug === slug) || (fetched.slug === slug ? fetched.product : null)
  const loading = !product && (fetched.slug !== slug || fetched.loading)
  const error = fetched.slug === slug ? fetched.error : ''

  if (loading) return <div className="RoyalePageState">Loading the piece…</div>
  if (error || !product) return <div className="RoyalePageState"><Icon icon="solar:bag-cross-linear" /><h1>Piece not found.</h1><p>{error || 'This product is no longer in the active collection.'}</p><Link to="/catalog">Return to the collection</Link></div>

  const images = product.images?.length ? product.images : ['']
  const related = products.filter(item => item._id !== product._id && item.category === product.category).slice(0, 3)
  const selectedKey = cart.keyFor({ _id: product._id, size, color })
  const selectedLine = cart.items.find(item => cart.keyFor(item) === selectedKey)
  const quantity = selectedLine?.quantity || 0
  // A colourway sells out on its own, so once one is chosen it — not the product total —
  // is what limits the bag.
  const colors = product.colors || []
  const chosenColor = colors.find(option => option.name === color)
  // With per-size stock, a size (in a colour) sells out on its own.
  const variants = product.variants || []
  const variantStock = (s, c) => variants.find(v => v.size === s && (v.color || '') === (colors.length ? c : ''))?.stock ?? 0
  const sizeStock = s => !variants.length ? null : colors.length && !color ? variants.filter(v => v.size === s).reduce((sum, v) => sum + v.stock, 0) : variantStock(s, color)
  const colorStock = option => variants.length && size ? variantStock(size, option.name) : option.stock
  const available = variants.length && size && (!colors.length || color) ? variantStock(size, color) : chosenColor ? chosenColor.stock : product.stock
  const allSoldOut = colors.length > 0 && colors.every(option => !option.stock)
  const add = () => {
    if (product.sizes?.length && !size) { setMessage('Choose your size before adding this piece.'); return }
    if (colors.length && !color) { setMessage('Choose your colour before adding this piece.'); return }
    if (!available) { setMessage(size && variants.length ? `Size ${size}${color ? ` in ${color}` : ''} is sold out.` : chosenColor ? `${color} is sold out.` : 'This piece is sold out.'); return }
    if (quantity >= available) { setMessage(`All ${available} available pieces are already in your bag.`); return }
    cart.add(product, { size, color, stock: available }); setMessage('Added to your ATP ROYALE bag.')
  }
  const decrease = () => {
    if (!selectedLine) return
    if (quantity === 1) { cart.remove(selectedKey); setMessage('Removed from your ATP ROYALE bag.'); return }
    cart.update(selectedKey, quantity - 1); setMessage('Bag quantity updated.')
  }

  return <div className="RoyaleProductPage">
    <nav className="RoyaleBreadcrumb"><Link to="/catalog">Collection</Link><Icon icon="solar:alt-arrow-right-linear" /><span>{product.name}</span></nav>
    <section className="RoyaleProductDetail">
      <div className="RoyaleGallery">
        <div className="RoyaleMainImage"><img src={productImage(images[image], product.category)} onError={event => recoverProductImage(event, product.category)} alt={product.name} /><small>{product.badge || product.collection || 'Club issue'}</small></div>
        {images.length > 1 && <div className="RoyaleThumbs">{images.map((item, index) => <button className={image === index ? 'active' : ''} onClick={() => setImage(index)} key={`${item}-${index}`} aria-label={`View image ${index + 1}`}><img src={productImage(item, product.category)} onError={event => recoverProductImage(event, product.category)} alt="" /></button>)}</div>}
      </div>
      <div className="RoyaleProductCopy">
        <p>{product.category} / {product.collection || 'ATP ROYALE'}</p>
        <h1>{product.name}</h1>
        <div className="RoyaleDetailPrice"><strong>{money(product.price)}</strong>{product.compareAtPrice > product.price && <del>{money(product.compareAtPrice)}</del>}</div>
        <span className="RoyaleStock"><i className={available && !allSoldOut ? '' : 'sold'} />{allSoldOut ? 'Currently sold out' : available ? `${available} in stock${chosenColor ? ` in ${chosenColor.name}` : ''} · leaves ATP within ${product.shipsWithinDays > 1 ? `${product.shipsWithinDays} days` : '1 day'}` : chosenColor ? `${chosenColor.name} is sold out` : 'Currently sold out'}</span>
        <p className="RoyaleDescription">{product.description}</p>
        {colors.length > 0 && <fieldset className="RoyaleOptions"><legend>Colour <span>{color || 'Select one'}</span></legend><div>{colors.map(option => { const left = colorStock(option); return <button type="button" className={`${color === option.name ? 'active' : ''} ${left ? '' : 'soldOut'}`} key={option.name} disabled={!left} title={left ? `${left} available` : 'Sold out'} onClick={() => { setColor(option.name); setMessage('') }}>{option.name}{!left && <em>Sold out</em>}</button> })}</div></fieldset>}
        {product.sizes?.length > 0 && <fieldset className="RoyaleOptions RoyaleSizes"><legend>Size <span>{size || 'Select one'}</span></legend><div>{product.sizes.map(value => { const left = sizeStock(value); const out = left === 0; return <button type="button" className={`${size === value ? 'active' : ''} ${out ? 'soldOut' : ''}`} key={value} disabled={out} title={out ? 'Sold out' : left ? `${left} available` : undefined} onClick={() => { setSize(value); setMessage('') }}>{value}{out && <em>Sold out</em>}</button> })}</div></fieldset>}
        {message && <p className="RoyaleAddMessage" aria-live="polite">{message}</p>}
        <div className="RoyaleQuantityControl" aria-label={`${product.name} quantity in bag`}>
          <button type="button" aria-label={`Decrease ${product.name} quantity`} disabled={!quantity} onClick={decrease}>−</button>
          <span><small>{available ? 'Quantity in bag' : 'Sold out'}</small><strong>{String(quantity).padStart(2, '0')}</strong></span>
          <button type="button" aria-label={`Increase ${product.name} quantity`} disabled={!available || quantity >= available} onClick={add}>+</button>
        </div>
        <div className="RoyaleProductService"><div><Icon icon="solar:delivery-linear" /><span><strong>Delivery or collection</strong>Fees are shown in your bag before you pay.</span></div><div><Icon icon="solar:shield-check-linear" /><span><strong>Secure payment</strong>Protected checkout with Paystack.</span></div><div><Icon icon="solar:user-check-rounded-linear" /><span><strong>Player account</strong>Order updates live in your ATP dashboard.</span></div></div>
      </div>
    </section>
    {related.length > 0 && <section className="RoyaleRelated RoyaleShell"><header className="RoyaleSectionHeader"><div><p>Complete the kit</p><h2>Same court code.</h2></div><Link to={`/catalog?category=${encodeURIComponent(product.category)}`}>See {product.category} <Icon icon="solar:arrow-right-linear" /></Link></header><div className="RoyaleProductGrid">{related.map((item, index) => <ProductCard key={item._id} product={item} index={index} />)}</div></section>}
  </div>
}
