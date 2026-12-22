import { useEffect, useState } from 'react'
import { Icon } from '@iconify/react'
import { Link } from 'react-router-dom'
import Photo from '../components/Photo'
import ProductCard from '../components/ProductCard'
import { Problem } from '../components/States'
import crest from '../assets/brand/crest.png'
import { CAMPAIGN } from '../lib/campaign'
import { CLIENT_URL, INSTAGRAM_URL } from '../lib/config'
import { hasPhoto } from '../lib/productImages'
import { useStoreData } from '../store/data'

const COLLECTIONS = [['Apparel', CAMPAIGN.apparel, '/catalog?category=Apparel'], ['Equipment', CAMPAIGN.equipment, '/catalog?category=Equipment'], ['Accessories', CAMPAIGN.accessories, '/catalog?category=Accessories'], ['Shop all', CAMPAIGN.heroRight, '/catalog']]
const LOOKS = [CAMPAIGN.wall[0], CAMPAIGN.wall[1], CAMPAIGN.wall[2], CAMPAIGN.wall[3]]
const Arrow = () => <Icon icon="solar:arrow-right-linear" aria-hidden="true" />

/** Section label: a short rule, then the words. */
const Label = ({ children }) => <p className="Label">{children}</p>

export default function Home() {
  const { products, settings, loading, error, reload } = useStoreData()
  const featured = products.filter(product => product.featured)
  const sellers = (featured.length >= 8 ? featured : [...featured, ...products.filter(p => !p.featured)]).slice(0, 8)
  const own = hasPhoto(settings.heroImage) ? settings.heroImage : ''
  const slides = [own ? { src: own } : { photo: CAMPAIGN.heroLeft }, { photo: CAMPAIGN.heroRight }, { photo: CAMPAIGN.editorial }, { photo: CAMPAIGN.apparel }]
  const [slide, setSlide] = useState(0)
  useEffect(() => {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return undefined
    const t = setTimeout(() => setSlide(s => (s + 1) % slides.length), 6000)
    return () => clearTimeout(t)
  }, [slide, slides.length])
  const words = String(settings.heroTitle || '').replace(/\.$/, '').split(/\s+/)
  const half = Math.ceil(words.length / 2)

  return <div className="Home">
    <section className="Hero" aria-roledescription="carousel" aria-label="ATP ROYALE">
      {slides.map((s, i) => <div key={i} className={`HeroSlide ${i === slide ? 'on' : ''}`} aria-hidden={i !== slide}><Photo photo={s.photo || CAMPAIGN.heroLeft} src={s.src} eager={i === 0} sizes="100vw" widths={[900, 1500, 2200]} /></div>)}
      <div className="Wrap HeroText">
        <Label>ATP ROYALE</Label>
        <h1><span>{words.slice(0, half).join(' ')}</span><span className="Gold">{words.slice(half).join(' ')}</span></h1>
        <p>{settings.heroSubtitle}</p>
        <Link className="Btn Gold" to="/catalog">{settings.primaryCta || 'Shop the collection'}<Arrow /></Link>
      </div>
      <ol className="HeroDots" aria-label="Choose a photo">{slides.map((_, i) => <li key={i}><button type="button" aria-current={i === slide ? 'true' : undefined} onClick={() => setSlide(i)}>{String(i + 1).padStart(2, '0')}</button></li>)}</ol>
      <a className="HeroScroll" href="#collections"><span><Icon icon="solar:arrow-down-linear" aria-hidden="true" /></span>Scroll to explore</a>
    </section>

    <section className="Split Collections" id="collections">
      <div className="SplitIntro">
        <Label>Our collections</Label>
        <h2>Explore<br />our collections</h2>
        <p>Court clothing, equipment and everyday pieces from Amateur Tennis Pro.</p>
        <Link className="Btn Line" to="/catalog">Browse all<Arrow /></Link>
      </div>
      <div className="Panels">{COLLECTIONS.map(([name, photo, to], i) => <Link key={name} className="Panel" to={to} style={{ '--i': i }}><Photo photo={photo} sizes="(max-width: 900px) 50vw, 20vw" widths={[480, 800]} /><span><strong>{name}</strong><em>Shop now <Arrow /></em></span></Link>)}</div>
    </section>

    <section className="Split Sellers">
      <div className="SplitIntro Sticky">
        <Label>Featured products</Label>
        <h2>New<br /><span className="Gold">in</span></h2>
        <p>The latest pieces in the club shop.</p>
        <Link className="Btn Gold" to="/catalog">Shop new in<Arrow /></Link>
      </div>
      <div>{loading ? <div className="Grid">{Array.from({ length: 8 }, (_, i) => <div className="Card Skeleton" key={i}><i /><b /><b /></div>)}</div> : error ? <Problem message={error} retry={reload} /> : sellers.length ? <div className="Grid">{sellers.map(product => <ProductCard key={product._id} product={product} />)}</div> : <p className="Quiet">The first pieces are on their way. Follow <a href={INSTAGRAM_URL} target="_blank" rel="noreferrer">@amateurtennispro</a> to hear when they land.</p>}</div>
    </section>

    <section className="Story">
      <div className="StoryPic"><Photo photo={CAMPAIGN.court} sizes="(max-width: 900px) 100vw, 50vw" /></div>
      <div className="StoryText">
        <img className="StoryMark" src={crest} alt="" />
        <Label>Our story</Label>
        <h2>Born on<br />the court,<br />made for<br /><span className="Gold">the street.</span></h2>
        <p>ATP ROYALE is the club shop of Amateur Tennis Pro in Abuja. We make the kit our players train and compete in, and the pieces they wear everywhere after.</p>
        <a className="Btn Line" href={`${CLIENT_URL}/about`}>Learn more<Arrow /></a>
      </div>
    </section>

    <section className="Split Looks" id="lookbook">
      <div className="SplitIntro">
        <Label>Lookbook</Label>
        <h2>The Royale<br />lifestyle</h2>
        <p>Real players. Real fits. Tag @amateurtennispro to be featured.</p>
        <a className="Btn Line" href={INSTAGRAM_URL} target="_blank" rel="noreferrer">View the lookbook<Arrow /></a>
      </div>
      <div className="LookRow">{LOOKS.map(photo => <a key={photo.page} href={INSTAGRAM_URL} target="_blank" rel="noreferrer" aria-label="ATP on Instagram"><Photo photo={photo} sizes="(max-width: 900px) 50vw, 18vw" widths={[400, 700]} /></a>)}</div>
    </section>

    <section className="Promise" aria-label="Why buy from ATP ROYALE">
      <div><Icon icon="solar:delivery-linear" aria-hidden="true" /><p><strong>Delivery across Nigeria</strong><span>Fee shown before you pay</span></p></div>
      <div><Icon icon="solar:shield-check-linear" aria-hidden="true" /><p><strong>Faults put right</strong><span>Replacement or full refund</span></p></div>
      <div><Icon icon="solar:refresh-circle-linear" aria-hidden="true" /><p><strong>Secure payments</strong><span>Card, transfer or USSD</span></p></div>
      <div><Icon icon="solar:box-linear" aria-hidden="true" /><p><strong>Track every order</strong><span>From payment to your door</span></p></div>
    </section>

    <section className="Join">
      <div className="Wrap JoinInner">
        <span className="JoinIcon"><Icon icon="solar:camera-linear" aria-hidden="true" /></span>
        <div><h2>Join the club</h2><p>New drops and restocks land on Instagram first.</p></div>
        <a className="Btn Gold" href={INSTAGRAM_URL} target="_blank" rel="noreferrer">Follow @amateurtennispro<Arrow /></a>
      </div>
    </section>
  </div>
}
