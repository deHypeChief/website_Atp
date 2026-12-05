/* eslint-disable react-refresh/only-export-components */
import { useEffect, useState } from 'react'
import { Icon } from '@iconify/react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import crest from '../assets/brand/atp-royale-crest.jpg'
import { clientAuthUrl, signOut } from '../lib/auth'
import { CLIENT_URL, money } from '../lib/config'
import { getUser, subscribeNewsletter } from '../lib/api'
import { productImage, recoverProductImage } from '../lib/productImages'
import { useCart } from '../store/cart'
import { useStoreData } from '../store/data'

export const STORE_CATEGORIES = [
  { label: 'New in', to: '/catalog?sort=newest', match: { sort: 'newest' } },
  { label: 'Apparel', to: '/catalog?category=Apparel', match: { category: 'Apparel' } },
  { label: 'Equipment', to: '/catalog?category=Equipment', match: { category: 'Equipment' } },
  { label: 'Accessories', to: '/catalog?category=Accessories', match: { category: 'Accessories' } },
  { label: 'Shop all', to: '/catalog', match: {} },
]

export default function StoreLayout() {
  const location = useLocation()
  const navigate = useNavigate()
  const { settings } = useStoreData()
  const cart = useCart()
  // The menu belongs to the page it was opened on, so any navigation closes it.
  const [menuKey, setMenuKey] = useState(null)
  const menuOpen = menuKey === location.key
  const setMenuOpen = open => setMenuKey(open ? location.key : null)
  const [user, setUser] = useState(getUser)
  const [promo, setPromo] = useState(0)
  const [term, setTerm] = useState('')

  const promos = [settings.announcement, 'Secure checkout with Paystack', settings.returnsNote].filter(Boolean)
  const isActive = match => {
    if (location.pathname !== '/catalog') return false
    const current = new URLSearchParams(location.search)
    const keys = Object.keys(match)
    if (!keys.length) return !current.get('category') && !current.get('sort') && !current.get('q')
    return keys.every(key => current.get(key) === match[key])
  }

  useEffect(() => { window.scrollTo({ top: 0, behavior: 'instant' }) }, [location.pathname, location.search])
  useEffect(() => { const sync = () => setUser(getUser()); window.addEventListener('atp-auth-change', sync); return () => window.removeEventListener('atp-auth-change', sync) }, [])
  useEffect(() => {
    if (promos.length < 2) return undefined
    const timer = window.setInterval(() => setPromo(index => (index + 1) % promos.length), 4500)
    return () => window.clearInterval(timer)
  }, [promos.length])
  useEffect(() => {
    document.body.style.overflow = menuOpen ? 'hidden' : ''
    return () => { document.body.style.overflow = '' }
  }, [menuOpen])

  const search = event => {
    event.preventDefault()
    const value = term.trim()
    navigate(value ? `/catalog?q=${encodeURIComponent(value)}` : '/catalog')
    setTerm('')
  }
  const signInPath = clientAuthUrl('login', `${location.pathname}${location.search}`)

  return <div className="rxApp">
    <a className="rxSkip" href="#rx-main">Skip to content</a>

    <div className="rxPromo" role="region" aria-label="Store offers">
      <p key={promo}>{promos[promo % (promos.length || 1)]}</p>
      <div className="rxPromoAll">{promos.map(item => <span key={item}>{item}</span>)}</div>
    </div>

    <header className="rxHeader">
      <div className="rxHeaderBar">
        <div className="rxHeaderLeft">
          <button className="rxIconButton rxMenuButton" onClick={() => setMenuOpen(true)} aria-label="Open menu" aria-expanded={menuOpen}><Icon icon="solar:hamburger-menu-linear" /></button>
          <Link className="rxBrand" to="/" aria-label="ATP ROYALE home">
            <img src={crest} alt="" />
            <span><strong>ATP ROYALE</strong><small>Official club store</small></span>
          </Link>
        </div>

        <nav className="rxNav" aria-label="Shop categories">
          {STORE_CATEGORIES.map(item => <NavLink key={item.label} to={item.to} className={() => isActive(item.match) ? 'active' : undefined}>{item.label}</NavLink>)}
        </nav>

        <div className="rxTools">
          <form className="rxSearch" role="search" onSubmit={search}>
            <Icon icon="solar:magnifer-linear" aria-hidden="true" />
            <input value={term} onChange={event => setTerm(event.target.value)} placeholder="Search" aria-label="Search products" />
          </form>
          <Link className="rxIconButton rxSearchMobile" to="/catalog?focus=search" aria-label="Search products"><Icon icon="solar:magnifer-linear" /></Link>
          {user
            ? <a className="rxIconButton rxAccount" href={`${CLIENT_URL}/u`} aria-label="Your ATP account"><Icon icon="solar:user-rounded-linear" /></a>
            : <a className="rxIconButton rxAccount" href={signInPath} aria-label="Sign in"><Icon icon="solar:user-rounded-linear" /></a>}
          <Link className="rxIconButton rxBagButton" to="/cart" aria-label={`Bag, ${cart.count} ${cart.count === 1 ? 'item' : 'items'}`}>
            <Icon icon="solar:bag-3-linear" />{cart.count > 0 && <b>{cart.count}</b>}
          </Link>
          <Link className="rxPill rxHeaderCta" to="/catalog?sort=newest">Shop now<i><Icon icon="solar:arrow-right-up-linear" /></i></Link>
        </div>
      </div>
    </header>

    {menuOpen && <div className="rxDrawerScrim" onClick={() => setMenuOpen(false)} />}
    <aside className={`rxDrawer ${menuOpen ? 'isOpen' : ''}`} aria-hidden={!menuOpen} aria-label="Menu">
      <header><Link to="/" className="rxDrawerBrand"><img src={crest} alt="" />ATP ROYALE</Link><button className="rxIconButton" onClick={() => setMenuOpen(false)} aria-label="Close menu"><Icon icon="solar:close-circle-linear" /></button></header>
      <form className="rxDrawerSearch" role="search" onSubmit={event => { search(event); setMenuOpen(false) }}>
        <Icon icon="solar:magnifer-linear" aria-hidden="true" /><input value={term} onChange={event => setTerm(event.target.value)} placeholder="Search products" aria-label="Search products" tabIndex={menuOpen ? 0 : -1} />
      </form>
      <nav>{STORE_CATEGORIES.map(item => <Link key={item.label} to={item.to} tabIndex={menuOpen ? 0 : -1}>{item.label}<Icon icon="solar:alt-arrow-right-linear" /></Link>)}</nav>
      <div className="rxDrawerLinks">
        {user
          ? <><a href={`${CLIENT_URL}/u`} tabIndex={menuOpen ? 0 : -1}><Icon icon="solar:user-rounded-linear" />My ATP account</a><Link to="/orders" tabIndex={menuOpen ? 0 : -1}><Icon icon="solar:box-linear" />My orders</Link><button onClick={signOut} tabIndex={menuOpen ? 0 : -1}><Icon icon="solar:logout-2-linear" />Sign out</button></>
          : <><a href={signInPath} tabIndex={menuOpen ? 0 : -1}><Icon icon="solar:user-rounded-linear" />Sign in</a><a href={clientAuthUrl('signup', location.pathname)} tabIndex={menuOpen ? 0 : -1}><Icon icon="solar:user-plus-rounded-linear" />Create an ATP account</a></>}
        <a href={CLIENT_URL} tabIndex={menuOpen ? 0 : -1}><Icon icon="solar:arrow-left-linear" />Back to ATP International</a>
      </div>
    </aside>

    <AddedToBag cart={cart} />

    <main id="rx-main"><Outlet /></main>

    <Footer settings={settings} user={user} showNews={location.pathname !== '/'} />
  </div>
}

/** Confirms the last piece added and offers the next step, then gets out of the way. */
function AddedToBag({ cart }) {
  const item = cart.lastAdded
  useEffect(() => {
    if (!item) return undefined
    const timer = window.setTimeout(() => cart.dismissAdded(), 5000)
    return () => window.clearTimeout(timer)
  }, [item, cart])
  if (!item) return null
  return <div className="rxAdded" role="status" aria-live="polite">
    <header><span><Icon icon="solar:check-circle-bold" />Added to your bag</span><button className="rxIconButton" onClick={cart.dismissAdded} aria-label="Close"><Icon icon="solar:close-circle-linear" /></button></header>
    <div className="rxAddedItem">
      <img src={productImage(item.image, item.category)} onError={event => recoverProductImage(event, item.category)} alt="" />
      <div><strong>{item.name}</strong>{(item.color || item.size) && <small>{[item.color, item.size].filter(Boolean).join(' · ')}</small>}<b>{money(item.price)}</b></div>
    </div>
    <div className="rxAddedActions">
      <Link className="rxButton rxButtonGhost" to="/cart" onClick={cart.dismissAdded}>View bag ({cart.count})</Link>
      <Link className="rxButton" to="/cart#checkout" onClick={cart.dismissAdded}>Checkout</Link>
    </div>
  </div>
}

function Footer({ settings, user, showNews }) {
  const [news, setNews] = useState({ status: 'idle', message: '' })
  const join = async event => {
    event.preventDefault()
    const email = event.currentTarget.email.value
    setNews({ status: 'sending', message: '' })
    const result = await subscribeNewsletter(email)
    setNews({ status: result.ok ? 'done' : 'error', message: result.message })
  }
  return <footer className="rxFooter">
    {showNews && <section className="rxFooterNews">
      <div><small>ATP ROYALE dispatch</small><h2>New drops, before everyone else.</h2></div>
      <form onSubmit={join}>
        <label htmlFor="rx-news">Drop alerts and restocks. No noise.</label>
        <div><input id="rx-news" name="email" type="email" placeholder="Your email address" required /><button className="rxPill" disabled={news.status === 'sending'}>{news.status === 'sending' ? 'Joining…' : 'Sign up'}<i><Icon icon="solar:arrow-right-linear" /></i></button></div>
        {news.message && <p className={news.status === 'error' ? 'isError' : ''}>{news.message}</p>}
      </form>
    </section>}
    <div className="rxFooterGrid">
      <div className="rxFooterBrand"><img src={crest} alt="" /><p>The official club store of ATP International. Court-built apparel, equipment and essentials from Abuja.</p></div>
      <div><h3>Shop</h3>{STORE_CATEGORIES.map(item => <Link key={item.label} to={item.to}>{item.label}</Link>)}</div>
      <div><h3>Help</h3><Link to="/cart">Your bag</Link><Link to="/orders">Track an order</Link><a href={`${CLIENT_URL}/contact`}>Contact us</a>{!user && <a href={clientAuthUrl('login', '/')}>Sign in</a>}</div>
      <div><h3>Delivery & exchanges</h3><p>{settings.deliveryNote}</p><p>{settings.returnsNote}</p></div>
    </div>
    <div className="rxFooterBottom">
      <span>© {new Date().getFullYear()} Amateur Tennis Pro · Abuja, Nigeria</span>
      <span className="rxPayments"><Icon icon="solar:shield-check-linear" />Secure payments by Paystack</span>
      <a href={CLIENT_URL}>atpinternational.org</a>
    </div>
  </footer>
}
