import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import ProductCard from '../components/ProductCard'
import { getProduct } from '../lib/api'
import { money } from '../lib/config'
import { revealIn } from '../lib/motion'
import ProductImage from '../components/ProductImage'
import { Icon } from '@iconify/react'
import { detailInfo } from '../lib/details'
import { useCart } from '../store/cart'
import { useStoreData } from '../store/data'

export default function ProductDetail() {
  const { slug } = useParams()
  const { products, settings } = useStoreData()
  const cart = useCart()
  const [fetched, setFetched] = useState({ slug: '', product: null, error: '', loading: false })
  const [image, setImage] = useState(0)
  const [size, setSize] = useState('')
  const [color, setColor] = useState('')
  // When something was last added here: the button says "Added to bag" for a moment.
  const [justAdded, setJustAdded] = useState(0)
  useEffect(() => { if (!justAdded) return undefined; const t = setTimeout(() => setJustAdded(0), 1800); return () => clearTimeout(t) }, [justAdded])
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
  const root = useRef(null)
  const ready = Boolean(product)
  useLayoutEffect(() => (ready ? revealIn(root.current) : undefined), [ready, slug])

  if (loading) return <div className="Wrap PageState" aria-busy="true"><p>Loading…</p></div>
  if (error || !product) return <div className="Wrap PageState"><h1>This item isn&apos;t in the shop.</h1><p>It may have sold out or been taken down.</p><Link className="Btn" to="/catalog">Shop all items</Link></div>

  const images = product.images?.length ? product.images : ['']
  // Each photo's short description from the vendor, when there is one.
  const caption = i => String(product.imageCaptions?.[i] || '')
  const related = products.filter(item => item._id !== product._id && item.category === product.category).slice(0, 4)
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
    if (product.sizes?.length && !size) { setMessage('Choose a size first.'); return }
    if (colors.length && !color) { setMessage('Choose a colour first.'); return }
    if (!available) { setMessage(size && variants.length ? `Size ${size}${color ? ` in ${color}` : ''} is sold out.` : chosenColor ? `${color} is sold out.` : 'This item is sold out.'); return }
    if (quantity >= available) { setMessage(`All ${available} we have are already in your bag.`); return }
    cart.add(product, { size, color, stock: available }); setMessage(''); setJustAdded(Date.now())
  }
  const decrease = () => {
    if (!selectedLine) return
    if (quantity === 1) { cart.remove(selectedKey); setMessage(''); return }
    cart.update(selectedKey, quantity - 1); setMessage('')
  }

  const leaves = product.shipsWithinDays > 1 ? `${product.shipsWithinDays} days` : '1 day'
  const stockLine = allSoldOut ? 'Sold out' : available ? `${available} in stock${chosenColor ? ` in ${chosenColor.name}` : ''}. Leaves ATP within ${leaves} of payment.` : chosenColor ? `${chosenColor.name} is sold out.` : 'Sold out'
  const soldOut = allSoldOut || (!available && !colors.length && !product.sizes?.length)

  return <div className="Wrap Product" ref={root}>
    <nav aria-label="Breadcrumb"><ol className="Crumbs"><li><Link to="/catalog">Shop all</Link></li>{product.category && <li><Link to={`/catalog?category=${encodeURIComponent(product.category === 'Bags' ? 'Accessories' : product.category)}`}>{product.category}</Link></li>}</ol></nav>
    <section className="ProductMain">
      <div className="Gallery" data-rise="">
        {images.length > 1 && image < 2
          ? <div className={`GalleryMain Flip${product.cutout ? ' Cutout' : ''}${image === 1 ? ' Turned' : ''}`}>
            <span className="Flipper"><span className="Face Front"><ProductImage src={images[0]} alt={`${product.name}, ${caption(0) || 'front'}`} /></span><span className="Face Back"><ProductImage src={images[1]} alt={`${product.name}, ${caption(1) || 'back'}`} /></span></span>
            <button type="button" className="GalleryTurn" onClick={() => setImage(image === 1 ? 0 : 1)} aria-label={image === 1 ? 'Show the front' : 'Show the back'}><Icon icon="solar:refresh-linear" aria-hidden="true" /><i aria-hidden="true"><b className={image === 0 ? 'on' : ''} /><b className={image === 1 ? 'on' : ''} /></i></button>
          </div>
          : <ProductImage src={images[image]} alt={caption(image) ? `${product.name}, ${caption(image)}` : product.name} className={`GalleryMain${product.cutout && image < 2 ? ' Cutout' : ''}`} />}
        {caption(image) && <p className="GalleryCaption" aria-hidden="true">{caption(image)}</p>}
        {images.length > 1 && <div className="Thumbs">{images.map((item, index) => <button type="button" aria-pressed={image === index} onClick={() => setImage(index)} key={`${item}-${index}`} aria-label={caption(index) || `Photo ${index + 1}`}><ProductImage src={item} /></button>)}</div>}
      </div>
      <div className="Buy" data-deal="">
        <p className="Label Plain">{[product.category, product.badge].filter(Boolean).join(' / ')}</p>
        <h1>{product.name}</h1>
        <p className="Price"><span>{money(product.price)}</span>{product.compareAtPrice > product.price && <del aria-label={`Was ${money(product.compareAtPrice)}`}>{money(product.compareAtPrice)}</del>}</p>
        <p className={`Stock ${available && !allSoldOut ? '' : 'out'}`}>{stockLine}</p>
        {colors.length > 0 && <fieldset className="Options"><legend>Colour{color && <span>: {color}</span>}</legend><div>{colors.map(option => { const left = colorStock(option); return <button type="button" aria-pressed={color === option.name} key={option.name} disabled={!left} onClick={() => { setColor(option.name); setMessage('') }}>{option.name}{!left && <small>Sold out</small>}</button> })}</div></fieldset>}
        {product.sizes?.length > 0 && <fieldset className="Options"><legend>Size{size && <span>: {size}</span>}</legend><div>{product.sizes.map(value => { const left = sizeStock(value); const out = left === 0; return <button type="button" aria-pressed={size === value} key={value} disabled={out} onClick={() => { setSize(value); setMessage('') }}>{value}{out && <small>Sold out</small>}</button> })}</div></fieldset>}
        {product.details?.length > 0 && <ul className="Specs" aria-label="Details">{product.details.map(d => { const info = detailInfo(d.key); return <li key={`${d.key}-${d.label}-${d.value}`}><Icon icon={info.icon} aria-hidden="true" /><span><small>{info.custom ? d.label : info.label}</small><b>{d.value}</b></span></li> })}</ul>}
        {message && <p className="FormNote" role="alert">{message}</p>}
        <button type="button" className={`Btn Wide${justAdded ? ' Done' : ''}`} disabled={soldOut} onClick={add}>{soldOut ? 'Sold out' : justAdded ? <>Added to bag<Icon icon="solar:bag-check-linear" aria-hidden="true" /></> : 'Add to bag'}</button>
        {quantity > 0 && <p className="InBag" aria-live="polite"><span><Icon icon="solar:bag-check-linear" aria-hidden="true" />{quantity} in your bag{size || color ? ` (${[size, color].filter(Boolean).join(', ')})` : ''}</span><button type="button" onClick={decrease}>Remove one</button><Link to="/cart">View bag</Link></p>}
        {product.description && <div className="Desc"><p>{product.description}</p></div>}
        <dl className="Facts">
          <div><dt>Delivery</dt><dd>{settings.deliveryNote} The fee for your area is shown in your bag before you pay.</dd></div>
          <div><dt>If something&apos;s wrong</dt><dd>Make a return claim within {settings.problemReportDays || 30} days of delivery. Every claim is processed within 30 days, then we replace the item, take it back or refund you. <Link to="/help#faults">How it works</Link></dd></div>
          <div><dt>Payment</dt><dd>Card, bank transfer or USSD through Paystack.</dd></div>
        </dl>
      </div>
    </section>
    {related.length > 0 && <section className="Block" aria-labelledby="related-title"><header className="BlockHead"><h2 id="related-title">More {product.category ? product.category.toLowerCase() : 'from the shop'}</h2><Link className="TextLink" to={`/catalog?category=${encodeURIComponent(product.category)}`}>Shop all {product.category ? product.category.toLowerCase() : 'items'}</Link></header><div className="Grid" data-deal="">{related.map(item => <ProductCard key={item._id} product={item} />)}</div></section>}
  </div>
}
