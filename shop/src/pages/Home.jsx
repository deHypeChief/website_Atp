import { Icon } from '@iconify/react'
import { Link } from 'react-router-dom'
import Heading from '../components/Heading'
import Photo from '../components/Photo'
import ProductCard from '../components/ProductCard'
import Rail from '../components/Rail'
import { Problem } from '../components/States'
import { CAMPAIGN } from '../lib/campaign'
import { CLIENT_URL, INSTAGRAM_URL } from '../lib/config'
import { hasPhoto } from '../lib/productImages'
import { useStoreData } from '../store/data'

const SECTIONS = [['Apparel', CAMPAIGN.apparel], ['Equipment', CAMPAIGN.equipment], ['Accessories', CAMPAIGN.accessories]]
const section = product => product.category === 'Bags' ? 'Accessories' : product.category

function Intro({ eyebrow, title, text, to, href, action }) {
  return <div className="RowIntro">
    <p className="Eyebrow">{eyebrow}</p>
    <Heading text={title} />
    <p>{text}</p>
    {to ? <Link className="Pill" to={to}>{action}<Icon icon="solar:arrow-right-linear" aria-hidden="true" /></Link> : <a className="Pill" href={href} target="_blank" rel="noreferrer">{action}<Icon icon="solar:arrow-right-linear" aria-hidden="true" /></a>}
  </div>
}

export default function Home() {
  const { products, settings, loading, error, reload } = useStoreData()
  const featured = products.filter(product => product.featured)
  const newIn = (featured.length >= 4 ? featured : [...featured, ...products.filter(p => !p.featured)]).slice(0, 10)
  const own = hasPhoto(settings.heroImage) ? settings.heroImage : ''

  return <div className="Home">
    <section className="Hero">
      <Photo photo={CAMPAIGN.heroLeft} src={own} eager sizes="100vw" widths={[800, 1400, 2000, 2600]} />
      <div className="Wrap HeroText">
        <p className="Eyebrow">ATP ROYALE</p>
        <Heading as="h1" text={settings.heroTitle} />
        <p>{settings.heroSubtitle}</p>
        <div className="HeroActions"><Link className="Btn Gold" to="/catalog">{settings.primaryCta || 'Shop new in'}</Link><Link className="Btn Line" to="/catalog?category=Apparel">Shop apparel</Link></div>
      </div>
    </section>

    <section className="Wrap Row" aria-label="Collections">
      <Intro eyebrow="Collections" title="Shop the club" text="Clothing, court equipment and the extras, all from Amateur Tennis Pro." to="/catalog" action="Browse all" />
      <Rail label="Collections">{SECTIONS.map(([name, photo]) => { const count = products.filter(p => section(p) === name).length; return <Link key={name} className="Tile" to={`/catalog?category=${name}`}><Photo photo={photo} sizes="(max-width: 720px) 80vw, 30vw" widths={[480, 800]} /><span><strong>{name}</strong><em>{count ? `${count} ${count === 1 ? 'piece' : 'pieces'}` : 'Shop now'}</em></span></Link> })}</Rail>
    </section>

    <section className="Wrap Row" aria-label="New in">
      <Intro eyebrow="Featured" title="New in" text="The latest pieces in the ATP ROYALE shop." to="/catalog" action="View all" />
      {loading ? <div className="Rail"><div className="RailTrack">{[0, 1, 2, 3].map(i => <div className="Card Skeleton" key={i}><i /><b /><b /></div>)}</div></div> : error ? <Problem message={error} retry={reload} /> : newIn.length ? <Rail label="New in">{newIn.map(product => <ProductCard key={product._id} product={product} />)}</Rail> : <p className="Quiet">The first pieces are on their way. Follow <a href={INSTAGRAM_URL} target="_blank" rel="noreferrer">@amateurtennispro</a> to hear when they land.</p>}
    </section>

    <section className="Story">
      <Photo photo={CAMPAIGN.court} sizes="(max-width: 900px) 100vw, 55vw" />
      <div className="StoryText">
        <p className="Eyebrow">Our story</p>
        <Heading text="Made on court, worn everywhere" />
        <p>ATP ROYALE is the club shop of Amateur Tennis Pro in Abuja. We make the kit our players train and compete in, and the pieces they wear off court.</p>
        <a className="Pill" href={`${CLIENT_URL}/about`}>About ATP<Icon icon="solar:arrow-right-linear" aria-hidden="true" /></a>
      </div>
    </section>

    <section className="Wrap Row" aria-label="Lookbook">
      <Intro eyebrow="Lookbook" title="The Royale lifestyle" text="How the club wears it. Tag @amateurtennispro to be featured." href={INSTAGRAM_URL} action="Follow on Instagram" />
      <Rail label="Lookbook">{[CAMPAIGN.editorial, ...CAMPAIGN.wall, CAMPAIGN.heroRight].map(photo => <a key={photo.page} className="Look" href={INSTAGRAM_URL} target="_blank" rel="noreferrer" aria-label="ATP on Instagram"><Photo photo={photo} sizes="(max-width: 720px) 70vw, 24vw" widths={[480, 800]} /></a>)}</Rail>
    </section>

    <section className="Wrap Perks" aria-label="Why buy from ATP ROYALE">
      <div><Icon icon="solar:delivery-linear" aria-hidden="true" /><h3>Delivery across Nigeria</h3><p>{settings.deliveryNote}</p></div>
      <div><Icon icon="solar:refresh-circle-linear" aria-hidden="true" /><h3>Faulty? We fix it</h3><p>Report it within {settings.problemReportDays || 30} days for a replacement or a full refund.</p></div>
      <div><Icon icon="solar:shield-check-linear" aria-hidden="true" /><h3>Secure payment</h3><p>Card, bank transfer or USSD through Paystack.</p></div>
      <div><Icon icon="solar:box-linear" aria-hidden="true" /><h3>Track every order</h3><p>Follow it from payment to your door in Your orders.</p></div>
    </section>
  </div>
}
