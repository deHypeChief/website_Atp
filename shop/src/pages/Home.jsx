import { useRef } from 'react'
import { Icon } from '@iconify/react'
import { Link } from 'react-router-dom'
import ProductCard from '../components/ProductCard'
import { useStoreData } from '../store/data'
import heroImageFallback from '../assets/brand/apparel.jpg'
import courtImage from '../assets/brand/hero-player.jpg'
import equipmentImage from '../assets/brand/equipment.jpg'
import accessoriesImage from '../assets/brand/accessories.jpg'
import communityImage from '../assets/brand/community.jpg'

const tiles = [
  { label: 'New in', to: '/catalog?sort=newest', image: communityImage, position: '60% 40%' },
  { label: 'Apparel', to: '/catalog?category=Apparel', image: courtImage, position: '62% 30%' },
  { label: 'Equipment', to: '/catalog?category=Equipment', image: equipmentImage, position: '48% 40%' },
  { label: 'Accessories', to: '/catalog?category=Accessories', image: accessoriesImage, position: '50% 35%' },
]

export default function Home() {
  const { products, settings, loading, error, reload } = useStoreData()
  const newest = [...products].sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0))
  const featured = products.filter(product => product.featured)
  const newIn = newest.slice(0, 8)
  const trending = (featured.length ? featured : newest.slice(8)).slice(0, 8)
  const onSale = products.some(product => product.compareAtPrice > product.price)

  return <div className="rxHome">
    <section className="rxHero">
      <img src={settings.heroImage || heroImageFallback} alt="" />
      <div className="rxHeroShade" />
      <div className="rxHeroCopy">
        <small>{settings.heroEyebrow}</small>
        <h1>{settings.heroTitle}</h1>
        <p>{settings.heroSubtitle}</p>
        <div className="rxHeroActions">
          <Link className="rxButton rxButtonWhite" to="/catalog?sort=newest">{settings.primaryCta}</Link>
          <Link className="rxButton rxButtonOutline" to="/catalog?category=Equipment">{settings.secondaryCta}</Link>
        </div>
      </div>
    </section>

    <section className="rxSection rxTiles" aria-labelledby="rx-tiles">
      <header className="rxSectionHead"><h2 id="rx-tiles">Shop by category</h2></header>
      <div className="rxTileGrid">
        {tiles.map(tile => <Link key={tile.label} to={tile.to} className="rxTile">
          <span className="rxTileImage"><img src={tile.image} alt="" style={{ objectPosition: tile.position }} loading="lazy" /></span>
          <span className="rxTileLabel">{tile.label}<Icon icon="solar:arrow-right-linear" /></span>
        </Link>)}
      </div>
    </section>

    <section className="rxSection" aria-labelledby="rx-new">
      <header className="rxSectionHead"><h2 id="rx-new">New in</h2>{products.length > 0 && <Link to="/catalog?sort=newest">Shop all new in<Icon icon="solar:arrow-right-linear" /></Link>}</header>
      {loading ? <Skeleton /> : error ? <ErrorState message={error} retry={reload} /> : newIn.length ? <Rail products={newIn} /> : <ComingSoon />}
    </section>

    <section className="rxSplit">
      <Link to="/catalog?category=Apparel" className="rxSplitCard">
        <img src={courtImage} alt="" loading="lazy" style={{ objectPosition: '62% 35%' }} />
        <div><small>The court uniform</small><h2>Move in club colours</h2><span className="rxButton rxButtonWhite">Shop apparel</span></div>
      </Link>
      <Link to="/catalog?category=Equipment" className="rxSplitCard">
        <img src={equipmentImage} alt="" loading="lazy" />
        <div><small>Match-day kit</small><h2>Ready for every rally</h2><span className="rxButton rxButtonWhite">Shop equipment</span></div>
      </Link>
    </section>

    {trending.length > 0 && <section className="rxSection" aria-labelledby="rx-trending">
      <header className="rxSectionHead"><h2 id="rx-trending">{featured.length ? 'Trending now' : 'More to shop'}</h2><Link to="/catalog">Shop all<Icon icon="solar:arrow-right-linear" /></Link></header>
      <div className="rxGrid">{trending.map(product => <ProductCard key={product._id} product={product} />)}</div>
    </section>}

    <section className="rxBanner">
      <p>{settings.announcement}</p>
      <Link className="rxButton" to={onSale ? '/catalog?sort=price-low' : '/catalog'}>Shop now</Link>
    </section>

    <section className="rxStory">
      <img src={communityImage} alt="ATP players together after a match" loading="lazy" />
      <div>
        <small>ATP ROYALE · Club culture</small>
        <h2>Not merch. A uniform for the tennis life.</h2>
        <p>Built around the rhythm of Abuja courts: early drills, hard matches and long conversations after the final point.</p>
        <Link className="rxButton rxButtonWhite" to="/catalog">Wear the standard</Link>
      </div>
    </section>

    <section className="rxPerks">
      <Perk icon="solar:delivery-linear" title="Delivery" text={settings.deliveryNote} />
      <Perk icon="solar:refresh-circle-linear" title="Easy exchanges" text={settings.returnsNote} />
      <Perk icon="solar:shield-check-linear" title="Secure checkout" text="Every payment is processed by Paystack." />
      <Perk icon="solar:user-check-rounded-linear" title="One ATP account" text="Your orders live in your ATP player dashboard." />
    </section>
  </div>
}

function Rail({ products }) {
  const rail = useRef(null)
  const scroll = direction => rail.current?.scrollBy({ left: direction * rail.current.clientWidth * 0.8, behavior: 'smooth' })
  return <div className="rxRailWrap">
    <div className="rxRail" ref={rail}>{products.map(product => <ProductCard key={product._id} product={product} />)}</div>
    {products.length > 4 && <>
      <button type="button" className="rxRailArrow isPrev" onClick={() => scroll(-1)} aria-label="Previous products"><Icon icon="solar:alt-arrow-left-linear" /></button>
      <button type="button" className="rxRailArrow isNext" onClick={() => scroll(1)} aria-label="Next products"><Icon icon="solar:alt-arrow-right-linear" /></button>
    </>}
  </div>
}

function Perk({ icon, title, text }) { return <article><Icon icon={icon} /><div><h3>{title}</h3><p>{text}</p></div></article> }
function Skeleton() { return <div className="rxGrid rxSkeleton">{[0, 1, 2, 3].map(item => <i key={item} />)}</div> }
function ErrorState({ message, retry }) { return <div className="rxState"><Icon icon="solar:danger-triangle-linear" /><h3>The store is temporarily unavailable.</h3><p>{message}</p><button className="rxButton" onClick={retry}>Try again</button></div> }
function ComingSoon() {
  return <div className="rxComingSoon">
    <div><small>Collection 01</small><h3>The first drop is landing soon.</h3><p>Club apparel, match equipment and court essentials are on their way. Sign up below and we’ll tell you the moment it goes live.</p></div>
    <a className="rxButton" href="#rx-news">Get drop alerts</a>
  </div>
}
