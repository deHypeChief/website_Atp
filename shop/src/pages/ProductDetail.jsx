import { useEffect, useRef, useState } from 'react'
import { Icon } from '@iconify/react'
import { Link, useParams } from 'react-router-dom'
import ProductCard, { salePercent } from '../components/ProductCard'
import { getProduct } from '../lib/api'
import { money } from '../lib/config'
import { productImage, recoverProductImage } from '../lib/productImages'
import { useCart } from '../store/cart'
import { useStoreData } from '../store/data'

// Keyed by slug, so moving to another product starts with fresh choices.
export default function ProductDetailRoute() {
  const { slug } = useParams()
  return <ProductDetail key={slug} slug={slug} />
}

function ProductDetail({ slug }) {
  const { products, settings } = useStoreData()
  const cart = useCart()
  const [fetched, setFetched] = useState({ slug: '', product: null, error: '', loading: false })
  const [size, setSize] = useState('')
  const [color, setColor] = useState('')
  const [message, setMessage] = useState('')
  const [slide, setSlide] = useState(0)
  const strip = useRef(null)

  useEffect(() => {
    const cached = products.find(item => item.slug === slug)
    if (cached) return undefined
    let active = true
    Promise.resolve().then(() => { if (active) setFetched({ slug, product: null, error: '', loading: true }) })
    getProduct(slug).then(product => { if (active) setFetched({ slug, product, error: '', loading: false }) }).catch(requestError => { if (active) setFetched({ slug, product: null, error: requestError.message, loading: false }) })
    return () => { active = false }
  }, [slug, products])

  const product = products.find(item => item.slug === slug) || (fetched.slug === slug ? fetched.product : null)
  const loading = !product && (fetched.slug !== slug || fetched.loading)
  const error = fetched.slug === slug ? fetched.error : ''

  if (loading) return <div className="rxPdpLoading"><i /><div><i /><i /><i /></div></div>
  if (error || !product) return <div className="rxState rxStatePage"><Icon icon="solar:bag-cross-linear" /><h1>Product not found.</h1><p>{error || 'This product is no longer in the collection.'}</p><Link className="rxButton" to="/catalog">Shop all products</Link></div>

  const images = (product.images || []).filter(Boolean)
  const gallery = images.length ? images : ['']
  const colors = product.colors || []
  const sizes = product.sizes || []
  const chosenColor = colors.find(option => option.name === color)
  const available = chosenColor ? chosenColor.stock : product.stock
  const soldOut = !product.stock || (colors.length > 0 && colors.every(option => !option.stock))
  const sale = salePercent(product)
  const line = cart.items.find(item => cart.keyFor(item) === cart.keyFor({ _id: product._id, size, color }))
  const inBag = line?.quantity || 0
  const related = [
    ...products.filter(item => item._id !== product._id && item.category === product.category),
    ...products.filter(item => item._id !== product._id && item.category !== product.category),
  ].slice(0, 4)

  // From the phone's sticky bar the options can be off screen, so bring them into view.
  const showOptions = () => document.querySelector('.rxBuy .rxOption')?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  const add = () => {
    if (colors.length && !color) { setMessage('Please choose a colour.'); showOptions(); return }
    if (sizes.length && !size) { setMessage('Please choose a size.'); showOptions(); return }
    if (!available) { setMessage(chosenColor ? `${color} is sold out.` : 'This product is sold out.'); return }
    if (inBag >= available) { setMessage(`You already have all ${available} available in your bag.`); return }
    cart.add(product, { size, color })
    setMessage('')
  }
  const onScroll = () => {
    const el = strip.current
    if (el) setSlide(Math.round(el.scrollLeft / el.clientWidth))
  }
  const stockText = soldOut ? 'Sold out' : !available ? `${color} is sold out` : available <= 5 ? `Only ${available} left` : 'In stock, ready to dispatch'
  const addLabel = soldOut ? 'Sold out' : colors.length && !color ? 'Choose a colour' : sizes.length && !size ? 'Choose a size' : !available ? 'Sold out' : 'Add to bag'

  return <div className="rxPdp">
    <nav className="rxCrumbs" aria-label="Breadcrumb"><Link to="/">Home</Link><Icon icon="solar:alt-arrow-right-linear" /><Link to={`/catalog?category=${encodeURIComponent(product.category || '')}`}>{product.category || 'Shop'}</Link><Icon icon="solar:alt-arrow-right-linear" /><span>{product.name}</span></nav>

    <section className="rxPdpMain">
      <div className={`rxGallery ${gallery.length === 1 ? 'isSingle' : ''}`}>
        <div className="rxGalleryStrip" ref={strip} onScroll={onScroll}>
          {gallery.map((source, index) => <figure key={`${source}-${index}`}><img src={productImage(source, product.category)} onError={event => recoverProductImage(event, product.category)} alt={index ? '' : product.name} loading={index ? 'lazy' : 'eager'} /></figure>)}
        </div>
        {gallery.length > 1 && <div className="rxGalleryDots" aria-hidden="true">{gallery.map((_, index) => <i key={index} className={slide === index ? 'active' : ''} />)}</div>}
        {(sale > 0 || product.badge) && <span className={`rxBadge ${sale ? 'isSale' : ''}`}>{sale ? `-${sale}%` : product.badge}</span>}
      </div>

      <div className="rxBuy">
        <small className="rxBuyCollection">{product.collection || 'ATP ROYALE'}</small>
        <h1>{product.name}</h1>
        <div className="rxPrice rxPriceLarge">
          <strong className={sale ? 'isSale' : ''}>{money(product.price)}</strong>
          {sale > 0 && <><del>{money(product.compareAtPrice)}</del><em>Save {money(product.compareAtPrice - product.price)}</em></>}
        </div>
        {settings.announcement && <p className="rxBuyNote"><Icon icon="solar:delivery-linear" />{settings.announcement}</p>}

        {colors.length > 0 && <fieldset className="rxOption"><legend>Colour: <b>{color || 'Choose'}</b></legend><div className="rxOptionList">
          {colors.map(option => <button type="button" key={option.name} disabled={!option.stock} className={color === option.name ? 'active' : ''} onClick={() => { setColor(option.name); setMessage('') }} title={option.stock ? `${option.stock} available` : 'Sold out'}>{option.name}</button>)}
        </div></fieldset>}

        {sizes.length > 0 && <fieldset className="rxOption"><legend>Size: <b>{size || 'Choose'}</b></legend><div className="rxOptionList rxSizeList">
          {sizes.map(value => <button type="button" key={value} className={size === value ? 'active' : ''} onClick={() => { setSize(value); setMessage('') }}>{value}</button>)}
        </div></fieldset>}

        <p className={`rxStock ${soldOut || !available ? 'isOut' : available <= 5 ? 'isLow' : ''}`}><i />{stockText}</p>
        {message && <p className="rxFormError" role="alert">{message}</p>}

        <div className="rxBuyActions">
          <button type="button" className="rxButton rxButtonBlock" disabled={soldOut} onClick={add}>{addLabel}</button>
          {inBag > 0 && <Link className="rxInBag" to="/cart"><Icon icon="solar:bag-check-linear" />{inBag} in your bag · View bag</Link>}
        </div>

        <div className="rxAccordion">
          <details open><summary>Product details<Icon icon="solar:alt-arrow-down-linear" /></summary><p>{product.description}</p></details>
          <details><summary>Delivery<Icon icon="solar:alt-arrow-down-linear" /></summary><p>{settings.deliveryNote}</p></details>
          <details><summary>Exchanges<Icon icon="solar:alt-arrow-down-linear" /></summary><p>{settings.returnsNote}</p></details>
          <details><summary>Secure checkout<Icon icon="solar:alt-arrow-down-linear" /></summary><p>You pay on Paystack’s secure page. Your order and its updates appear in your ATP player account.</p></details>
        </div>
      </div>
    </section>

    {related.length > 0 && <section className="rxSection" aria-labelledby="rx-related">
      <header className="rxSectionHead"><h2 id="rx-related">You may also like</h2><Link to="/catalog">Shop all<Icon icon="solar:arrow-right-linear" /></Link></header>
      <div className="rxGrid">{related.map(item => <ProductCard key={item._id} product={item} />)}</div>
    </section>}

    <div className="rxStickyBuy">
      <div><strong>{product.name}</strong><span className={sale ? 'isSale' : ''}>{money(product.price)}</span></div>
      <button type="button" className="rxButton" disabled={soldOut} onClick={add}>{addLabel}</button>
    </div>
  </div>
}
