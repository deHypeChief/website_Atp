import { useRef, useState } from 'react'
import { Icon } from '@iconify/react'
import { Link } from 'react-router-dom'
import ProductCard from '../components/ProductCard'
import { useStoreData } from '../store/data'
import { subscribeNewsletter } from '../lib/api'
import serverCutout from '../assets/brand/cutout-server.webp'
import lungeCutout from '../assets/brand/cutout-lunge.webp'
import apparelImage from '../assets/brand/apparel.jpg'
import courtImage from '../assets/brand/hero-player.jpg'
import equipmentImage from '../assets/brand/equipment.jpg'
import accessoriesImage from '../assets/brand/accessories.jpg'
import communityImage from '../assets/brand/community.jpg'

const categories = [
  { label: 'New in', note: 'The latest drop', to: '/catalog?sort=newest', image: communityImage, position: '60% 40%' },
  { label: 'Apparel', note: 'Court uniform', to: '/catalog?category=Apparel', image: courtImage, position: '62% 30%' },
  { label: 'Equipment', note: 'Match-day kit', to: '/catalog?category=Equipment', image: equipmentImage, position: '48% 40%' },
  { label: 'Accessories', note: 'Daily carry', to: '/catalog?category=Accessories', image: accessoriesImage, position: '50% 35%' },
]
const TICKER = ['Court-built', 'Club-made', 'ATP ROYALE', 'Abuja', 'Official club store', 'Collection 01']

export default function Home() {
  const { products, settings, loading, error, reload } = useStoreData()
  const newest = [...products].sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0))
  const featured = products.filter(product => product.featured)
  const showcase = (featured.length ? featured : newest).slice(0, 8)
  const year = new Date().getFullYear()

  return <div className="rxHome">
    {/* Hero: the wordmark sits behind the player, the copy and the one action sit in front. */}
    <section className={`rxHero ${settings.heroImage ? 'hasPhoto' : ''}`}>
      {settings.heroImage && <img className="rxHeroPhoto" src={settings.heroImage} alt="" />}
      <div className="rxHeroMeta"><span>{settings.heroEyebrow}</span><span>© {year} ATP International · Abuja</span></div>
      <p className="rxHeroWord" aria-hidden="true">ROYALE</p>
      {!settings.heroImage && <img className="rxHeroCutout" src={serverCutout} alt="ATP player serving in the club performance tee" />}
      <div className="rxHeroCopy">
        <h1>{settings.heroTitle}</h1>
        <p>{settings.heroSubtitle}</p>
        <div className="rxHeroActions">
          <Link className="rxPill" to="/catalog?sort=newest">{settings.primaryCta}<i><Icon icon="solar:arrow-right-up-linear" /></i></Link>
          <Link className="rxGhostLink" to="/catalog?category=Equipment">{settings.secondaryCta}<Icon icon="solar:arrow-right-linear" /></Link>
        </div>
      </div>
      <div className="rxHeroTag"><b>01</b><span>Collection<br />Court-built club pieces</span></div>
    </section>

    <div className="rxTicker" aria-hidden="true"><div>{[0, 1].map(copy => <span key={copy}>{TICKER.map(word => <b key={`${copy}-${word}`}>{word}<i>✦</i></b>)}</span>)}</div></div>

    {/* Editorial collection spread. */}
    <section className="rxSpread">
      <div className="rxSpreadLead">
        <small>ATP ROYALE · {year}</small>
        <h2>Collection<span>01</span></h2>
        <p>Pieces for the way you play: early drills, long rallies, and the conversation after the final point.</p>
        <Link className="rxGhostLink isDark" to="/catalog">Shop the collection<Icon icon="solar:arrow-right-linear" /></Link>
      </div>
      <div className="rxSpreadPhotos">
        <figure className="isTilt"><img src={apparelImage} alt="ATP player serving in navy club apparel" loading="lazy" /><figcaption>Court uniform</figcaption></figure>
        <figure className="isTiltBack"><img src={communityImage} alt="ATP players together after an evening match" loading="lazy" /><figcaption>Clubhouse</figcaption></figure>
      </div>
      <div className="rxSpreadStack" aria-hidden="true"><span>Court-built</span><span>Club-made</span><span>Everyday</span><span>Essentials</span></div>
    </section>

    <section className="rxSection" aria-labelledby="rx-cats">
      <header className="rxSectionHead"><h2 id="rx-cats">Shop by category</h2><Link to="/catalog">Shop all<Icon icon="solar:arrow-right-linear" /></Link></header>
      <div className="rxCatGrid">
        {categories.map((item, index) => <Link key={item.label} to={item.to} className="rxCat">
          <img src={item.image} alt="" style={{ objectPosition: item.position }} loading="lazy" />
          <span className="rxCatShade" />
          <b>{String(index + 1).padStart(2, '0')}</b>
          <div><small>{item.note}</small><strong>{item.label}</strong></div>
          <i><Icon icon="solar:arrow-right-up-linear" /></i>
        </Link>)}
      </div>
    </section>

    {/* One accent block for the products that matter most. */}
    <section className="rxFeatured" aria-labelledby="rx-featured">
      <header>
        <h2 id="rx-featured">Featured<span>product</span></h2>
        <p>{featured.length ? 'Hand-picked from the current drop.' : 'The newest pieces in the store.'}</p>
      </header>
      {loading ? <div className="rxGrid rxSkeleton">{[0, 1, 2, 3].map(item => <i key={item} />)}</div>
        : error ? <div className="rxState"><Icon icon="solar:danger-triangle-linear" /><h3>The store is temporarily unavailable.</h3><p>{error}</p><button className="rxPill isDark" onClick={reload}>Try again<i><Icon icon="solar:refresh-linear" /></i></button></div>
        : showcase.length ? <Carousel products={showcase} />
        : <div className="rxFeaturedEmpty"><h3>The first drop is landing soon.</h3><p>Club apparel, match equipment and court essentials are on their way.</p><a className="rxPill isDark" href="#rx-drop">Get drop alerts<i><Icon icon="solar:arrow-down-linear" /></i></a></div>}
    </section>

    {/* About, with the second player breaking out of the frame. */}
    <section className="rxAbout">
      <div className="rxAboutWord" aria-hidden="true"><span>About</span><span>Royale</span></div>
      <img className="rxAboutCutout" src={lungeCutout} alt="ATP player stretching for a forehand" loading="lazy" />
      <div className="rxAboutCopy">
        <small>The club standard</small>
        <h2>Not merch. A uniform for the tennis life.</h2>
        <p>ATP ROYALE is the official store of ATP International, built around Abuja courts and the players on them. Every order is tied to your ATP account, paid securely through Paystack and delivered by the club.</p>
        <ul>
          <li><Icon icon="solar:delivery-linear" />{settings.deliveryNote}</li>
          <li><Icon icon="solar:refresh-circle-linear" />{settings.returnsNote}</li>
          <li><Icon icon="solar:shield-check-linear" />Secure checkout with Paystack.</li>
        </ul>
      </div>
    </section>

    <NextDrop />
  </div>
}

function Carousel({ products }) {
  const rail = useRef(null)
  const scroll = direction => rail.current?.scrollBy({ left: direction * rail.current.clientWidth * 0.8, behavior: 'smooth' })
  return <div className="rxCarousel">
    <div className="rxRail" ref={rail}>{products.map(product => <ProductCard key={product._id} product={product} />)}</div>
    <div className="rxCarouselNav">
      <Link className="rxPill isDark" to="/catalog">View all products<i><Icon icon="solar:arrow-right-up-linear" /></i></Link>
      {products.length > 3 && <div>
        <button type="button" onClick={() => scroll(-1)} aria-label="Previous products"><Icon icon="solar:arrow-left-linear" /></button>
        <button type="button" onClick={() => scroll(1)} aria-label="Next products"><Icon icon="solar:arrow-right-linear" /></button>
      </div>}
    </div>
  </div>
}

function NextDrop() {
  const [state, setState] = useState({ status: 'idle', message: '' })
  const submit = async event => {
    event.preventDefault()
    const email = event.currentTarget.email.value
    setState({ status: 'sending', message: '' })
    const result = await subscribeNewsletter(email)
    setState({ status: result.ok ? 'done' : 'error', message: result.message })
  }
  return <section className="rxDrop" id="rx-drop">
    <small>ATP ROYALE dispatch</small>
    <h2>Ready for the<br />next drop?</h2>
    <p>Leave your email and we’ll tell you when new pieces and restocks go live.</p>
    {state.status === 'done' ? <p className="rxDropDone"><Icon icon="solar:check-circle-bold" />{state.message}</p> : <form onSubmit={submit}>
      <label className="rxVisuallyHidden" htmlFor="rx-drop-email">Email address</label>
      <input id="rx-drop-email" name="email" type="email" placeholder="Your email address" required />
      <button className="rxPill" disabled={state.status === 'sending'}>{state.status === 'sending' ? 'Joining…' : 'Notify me'}<i><Icon icon="solar:arrow-right-linear" /></i></button>
    </form>}
    {state.status === 'error' && <p className="rxDropError" role="alert">{state.message}</p>}
  </section>
}
