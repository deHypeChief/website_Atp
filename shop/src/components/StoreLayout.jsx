import { useEffect, useRef, useState } from 'react'
import { Icon } from '@iconify/react'
import { Link, Outlet, useLocation } from 'react-router-dom'
import CrestMark, { CrestSprite } from './CrestMark'
import Intro from './Intro'
import Photo from './Photo'
import { CAMPAIGN } from '../lib/campaign'
import { ScrollTrigger, bigScreen, gsap, jumpToTop, magneticButtons, quietWhileScrolling, reducedMotion, scrollToTarget, startSmoothScroll, tiltCards } from '../lib/motion'
import { accountPath, signOut } from '../lib/auth'
import AddedToBag from './AddedToBag'
import { CLIENT_URL, INSTAGRAM_URL } from '../lib/config'
import { getUser } from '../lib/api'
import { useCart } from '../store/cart'
import { useStoreData } from '../store/data'

let pagesShown = 0

// The menu's shop rows: name, where it goes, its photo and what is in it.
const shopRows = [
  ['Shop all', '/catalog', CAMPAIGN.all, 'Everything in the club shop'],
  ['Apparel', '/catalog?category=Apparel', CAMPAIGN.apparel, 'Jerseys, tees and tracksuits'],
  ['Equipment', '/catalog?category=Equipment', CAMPAIGN.equipment, 'Rackets, balls and grips'],
  ['Accessories', '/catalog?category=Accessories', CAMPAIGN.accessories, 'Caps, bags and shades'],
]

const sections = [
  ['Home', '/'],
  ['Shop all', '/catalog'],
  ['Apparel', '/catalog?category=Apparel'],
  ['Equipment', '/catalog?category=Equipment'],
  ['Accessories', '/catalog?category=Accessories'],
]

/** Opens on click; closes on outside click, Escape, or moving to another page (it belongs to the page it opened on). */
function useMenu(page) {
  const [openOn, setOpenOn] = useState(null)
  const open = openOn === page
  const setOpen = value => setOpenOn(current => (typeof value === 'function' ? value(current === page) : value) ? page : null)
  const ref = useRef(null)
  useEffect(() => {
    if (!open) return undefined
    const away = event => { if (ref.current && !ref.current.contains(event.target)) setOpen(false) }
    const esc = event => { if (event.key === 'Escape') setOpen(false) }
    document.addEventListener('pointerdown', away); document.addEventListener('keydown', esc)
    return () => { document.removeEventListener('pointerdown', away); document.removeEventListener('keydown', esc) }
  }, [open]) // eslint-disable-line react-hooks/exhaustive-deps
  return { open, setOpen, ref }
}

export default function StoreLayout() {
  const location = useLocation()
  const { settings } = useStoreData()
  const cart = useCart()
  const here = `${location.pathname}${location.search}`
  const { open: drawer, setOpen: setDrawer } = useMenu(here)
  const { open: accountOpen, setOpen: setAccountOpen, ref: accountRef } = useMenu(here)
  const [user, setUser] = useState(getUser)
  const [noticeHidden, setNoticeHidden] = useState(() => { try { return sessionStorage.getItem('atp-notice') === 'hidden' } catch { return false } })
  const hideNotice = () => { setNoticeHidden(true); try { sessionStorage.setItem('atp-notice', 'hidden') } catch { /* private mode */ } }
  const { open: shopOpen, setOpen: setShopOpen, ref: shopRef } = useMenu(here)
  const current = to => {
    const [path, query = ''] = to.split('?')
    if (location.pathname !== path) return false
    if (path === '/') return true
    const want = new URLSearchParams(query).get('category')
    return (new URLSearchParams(location.search).get('category') || null) === want
  }
  // Opening a lookbook photo only changes ?look=, and should leave the page where it is.
  const lastPath = useRef(location.pathname)
  useEffect(() => {
    const samePage = lastPath.current === location.pathname
    lastPath.current = location.pathname
    if (samePage && location.pathname === '/lookbook') return undefined
    if (!location.hash) jumpToTop()
    const t = setTimeout(() => {
      ScrollTrigger.refresh()
      if (location.hash) scrollToTarget(document.getElementById(location.hash.slice(1)))
    }, location.hash ? 450 : 120)
    const settle = setTimeout(() => ScrollTrigger.refresh(), 1200)
    return () => { clearTimeout(t); clearTimeout(settle) }
  }, [location.pathname, location.search, location.hash])
  // A short black wipe with the crest between pages (large screens, not on the first load).
  const wipe = pagesShown > 0 && !reducedMotion() && bigScreen()
  useEffect(() => { pagesShown += 1 }, [location.pathname])
  useEffect(() => {
    startSmoothScroll()
    const offMagnet = magneticButtons()
    const offTilt = tiltCards()
    const offQuiet = quietWhileScrolling()
    const bar = reducedMotion() ? null : gsap.fromTo('.Progress i', { scaleX: 0 }, { scaleX: 1, ease: 'none', scrollTrigger: { start: 0, end: 'max', scrub: true } })
    return () => { offMagnet(); offTilt(); offQuiet(); bar?.scrollTrigger?.kill(); bar?.kill() }
  }, [])
  useEffect(() => { const sync = () => setUser(getUser()); window.addEventListener('atp-auth-change', sync); return () => window.removeEventListener('atp-auth-change', sync) }, [])
  useEffect(() => { document.body.style.overflow = drawer ? 'hidden' : ''; return () => { document.body.style.overflow = '' } }, [drawer])

  const firstName = (user?.fullName || user?.username || 'Account').split(' ')[0]
  const close = () => setDrawer(false)

  return <div className="Shop">
    <CrestSprite />
    <a className="Skip" href="#main">Skip to content</a>
    {location.pathname === '/' && <Intro />}
    <div className="Progress" aria-hidden="true"><i /></div>
    {!noticeHidden && <div className="Notice"><p className="Shimmer">{settings.announcement || 'Welcome to ATP ROYALE • The club shop of Amateur Tennis Pro'}</p><button type="button" aria-label="Hide this message" onClick={hideNotice}><Icon icon="solar:close-circle-linear" aria-hidden="true" /></button></div>}
    <header className="Top">
      <div className="TopBar">
        <button className="TopMenu" onClick={() => setDrawer(true)} aria-label="Open menu" aria-expanded={drawer}><Icon icon="solar:hamburger-menu-linear" aria-hidden="true" /></button>
        <Link className="Brand" to="/" aria-label="ATP ROYALE, shop home"><CrestMark /><span>ATP ROYALE</span></Link>
        <nav className="TopNav" aria-label="Main">
          <Link to="/" aria-current={location.pathname === '/' ? 'page' : undefined}>Home</Link>
          <div className="NavDrop" ref={shopRef}><button type="button" aria-expanded={shopOpen} onClick={() => setShopOpen(v => !v)} aria-current={location.pathname === '/catalog' ? 'page' : undefined}>Shop<Icon icon="solar:alt-arrow-down-linear" aria-hidden="true" /></button>{shopOpen && <div className="NavMenu">{sections.slice(1).map(([label, to]) => <Link key={label} to={to}>{label}</Link>)}</div>}</div>
          <Link to="/lookbook" aria-current={location.pathname === '/lookbook' ? 'page' : undefined}>Lookbook</Link>
          <Link to="/#story">About</Link>
          <Link to="/help" aria-current={location.pathname === '/help' ? 'page' : undefined}>Help</Link>
        </nav>
        <div className="TopTools">
          <Link className="TopSearch" to="/catalog?focus=search" aria-label="Search"><Icon icon="solar:magnifer-linear" aria-hidden="true" /></Link>
          {user ? <div className="Account" ref={accountRef}>
            <button type="button" aria-expanded={accountOpen} aria-haspopup="true" onClick={() => setAccountOpen(v => !v)}><Icon icon="solar:user-rounded-linear" aria-hidden="true" /><span className="sr">{firstName}</span></button>
            {accountOpen && <div className="AccountMenu">
              <p>Signed in as {user.fullName || user.username}</p>
              <Link to="/orders">Your orders</Link>
              {!user.shopper && <a href={`${CLIENT_URL}/u`}>Player dashboard</a>}
              <button type="button" onClick={() => { signOut(); setAccountOpen(false) }}>Sign out</button>
            </div>}
          </div> : <Link className="TopSignIn" to={accountPath(here)} aria-label="Sign in"><Icon icon="solar:user-rounded-linear" aria-hidden="true" /><span>Sign in</span></Link>}
          <Link className="TopBag" to="/cart" aria-label={`Bag, ${cart.count} ${cart.count === 1 ? 'item' : 'items'}`}><Icon icon="solar:bag-3-linear" aria-hidden="true" />{cart.count > 0 && <b key={cart.count}>{cart.count}</b>}</Link>
        </div>
      </div>
    </header>

    {drawer && <div className="Drawer" role="dialog" aria-modal="true" aria-label="Menu">
      <div className="DrawerPanel">
        <div className="DrawerHead">
          <button type="button" className="DrawerClose" onClick={close} aria-label="Close menu"><Icon icon="solar:close-circle-linear" aria-hidden="true" /></button>
          <Link className="DrawerWord" to="/" onClick={close}>ATP ROYALE</Link>
          <Link className="TopBag" to="/cart" onClick={close} aria-label={`Bag, ${cart.count} ${cart.count === 1 ? 'item' : 'items'}`}><Icon icon="solar:bag-3-linear" aria-hidden="true" />{cart.count > 0 && <b>{cart.count}</b>}</Link>
        </div>
        <Link className="DrawerSearch" to="/catalog?focus=search" onClick={close}><Icon icon="solar:magnifer-linear" aria-hidden="true" />Search the shop</Link>
        <nav className="DrawerShop" aria-label="Shop">{shopRows.map(([label, to, photo, note], i) => <Link key={label} className="DrawerRow" to={to} onClick={close} aria-current={current(to) ? 'page' : undefined} style={{ '--i': i }}>
          <span className="DrawerThumb"><Photo photo={photo} sizes="72px" widths={[160, 240]} eager /></span>
          <span className="DrawerName"><strong>{label}</strong><small>{note}</small></span>
          <Icon icon="solar:arrow-right-linear" aria-hidden="true" />
        </Link>)}</nav>
        <div className="DrawerQuick">
          <Link to="/orders" onClick={close}><Icon icon="solar:box-linear" aria-hidden="true" />Your orders</Link>
          <Link to="/help" onClick={close}><Icon icon="solar:question-circle-linear" aria-hidden="true" />Help</Link>
          <Link to="/lookbook" onClick={close}><Icon icon="solar:gallery-wide-linear" aria-hidden="true" />Lookbook</Link>
          <Link to="/#story" onClick={close}><Icon icon="solar:tennis-2-linear" aria-hidden="true" />Our story</Link>
        </div>
        <div className="DrawerAccount">{user
          ? <><Icon icon="solar:user-rounded-linear" aria-hidden="true" /><span>{firstName}</span>{!user.shopper && <a href={`${CLIENT_URL}/u`}>Dashboard</a>}<button type="button" onClick={() => { signOut(); close() }}>Sign out</button></>
          : <><Icon icon="solar:user-rounded-linear" aria-hidden="true" /><Link to={accountPath(here)} onClick={close}>Sign in</Link><span>or</span><Link to={accountPath(here, 'join')} onClick={close}>create an account</Link></>}</div>
        <div className="DrawerAtp">
          <p>Amateur Tennis Pro</p>
          <a href={CLIENT_URL}>atpinternational.org<Icon icon="solar:arrow-right-up-linear" aria-hidden="true" /></a>
          <a href={`${CLIENT_URL}/coaching`}>ATP coaching<Icon icon="solar:arrow-right-up-linear" aria-hidden="true" /></a>
        </div>
      </div>
    </div>}

    <AddedToBag />
    {wipe && <div className="PageWipe" key={`w${location.pathname}`} aria-hidden="true"><CrestMark /></div>}
    <main id="main" key={location.pathname} className="Page"><Outlet /></main>

    <footer className="Foot">
      <div className="FootInner">
        <div className="FootBrand">
          <p className="FootWord">ATP ROYALE</p>
          <p>The club shop of Amateur Tennis Pro, Abuja.</p>
          <div className="Socials"><a href={INSTAGRAM_URL} target="_blank" rel="noreferrer" aria-label="Instagram"><Icon icon="solar:camera-linear" aria-hidden="true" /></a><a href={CLIENT_URL} aria-label="Amateur Tennis Pro website"><Icon icon="solar:global-linear" aria-hidden="true" /></a><a href={`${CLIENT_URL}/contact`} aria-label="Contact ATP"><Icon icon="solar:letter-linear" aria-hidden="true" /></a></div>
        </div>
        <nav className="FootCols" aria-label="Footer">
          <div><h2>Shop</h2>{sections.slice(1).map(([label, to]) => <Link key={label} to={to}>{label}</Link>)}</div>
          <div><h2>Help</h2><Link to="/orders">Your orders</Link><Link to="/help">Help and returns</Link><Link to="/help#delivery">Delivery</Link><a href={`${CLIENT_URL}/contact`}>Contact ATP</a></div>
          <div><h2>Amateur Tennis Pro</h2><a href={CLIENT_URL}>Main website</a><a href={`${CLIENT_URL}/coaching`}>Coaching</a><a href={`${CLIENT_URL}/tournaments`}>Tournaments</a></div>
        </nav>
        <div className="FootPay"><h2>Secure payments</h2><div><span>Visa</span><span>Mastercard</span><span>Verve</span><span>Bank transfer</span></div></div>
        <p className="FootSmall">© {new Date().getFullYear()} Amateur Tennis Pro. Payments by Paystack. <Link to="/privacy">Privacy</Link> · <Link to="/terms">Terms</Link>. <span className="FootCredit">Campaign photos from <a href="https://unsplash.com" target="_blank" rel="noreferrer">Unsplash</a>.</span></p>
      </div>
      <p className="FootMark" aria-hidden="true"><span>ATP</span><span>ROYALE</span></p>
    </footer>
  </div>
}
