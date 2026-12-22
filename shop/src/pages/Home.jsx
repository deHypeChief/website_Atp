import { Link } from 'react-router-dom'
import Court from '../components/Court'
import ProductCard from '../components/ProductCard'
import { INSTAGRAM_URL } from '../lib/config'
import { hasPhoto } from '../lib/productImages'
import { useStoreData } from '../store/data'
import { GridSkeleton, Problem } from '../components/States'

const SECTIONS = [
  { name: 'Apparel', note: 'Clothing for training and match days.' },
  { name: 'Equipment', note: 'Balls and gear for the court.' },
  { name: 'Accessories', note: 'Caps, bags and everyday extras.' },
]
const section = product => product.category === 'Bags' ? 'Accessories' : product.category

export default function Home() {
  const { products, settings, loading, error, reload } = useStoreData()
  const featured = products.filter(product => product.featured)
  const newIn = (featured.length >= 4 ? featured : [...featured, ...products.filter(p => !p.featured)]).slice(0, 8)
  const photo = hasPhoto(settings.heroImage) ? settings.heroImage : ''

  return <div className="Home">
    <section className={`Hero ${photo ? 'HeroWithPhoto' : ''}`}>
      {!photo && <><Court className="HeroCourt wide" /><Court upright className="HeroCourt tall" /></>}
      <div className="HeroText">
        <h1>{settings.heroTitle}</h1>
        <p>{settings.heroSubtitle}</p>
        <div className="HeroActions"><Link className="Btn" to="/catalog">{settings.primaryCta || 'Shop the collection'}</Link><a className="TextLink" href="#new-in">See what&apos;s new</a></div>
      </div>
      {photo && <figure className="HeroPhoto"><img src={photo} alt="" /></figure>}
    </section>

    <section className="Wrap Block" id="new-in" aria-labelledby="new-in-title">
      <header className="BlockHead"><h2 id="new-in-title">New in</h2>{products.length > 0 && <Link className="TextLink" to="/catalog">Shop all {products.length} items</Link>}</header>
      {loading ? <GridSkeleton /> : error ? <Problem message={error} retry={reload} /> : newIn.length ? <div className="Grid">{newIn.map(product => <ProductCard key={product._id} product={product} />)}</div> : <p className="Quiet">The first pieces are on their way. Follow <a href={INSTAGRAM_URL} target="_blank" rel="noreferrer">@amateurtennispro</a> to hear when they land.</p>}
    </section>

    {products.length > 0 && <section className="Wrap Block" aria-labelledby="sections-title">
      <header className="BlockHead"><h2 id="sections-title">Shop by section</h2></header>
      <ul className="Ledger">{SECTIONS.map(({ name, note }) => { const count = products.filter(p => section(p) === name).length; return <li key={name}><Link to={`/catalog?category=${name}`}><strong>{name}</strong><span>{note}</span><em>{count ? `${count} ${count === 1 ? 'item' : 'items'}` : 'Coming soon'}</em></Link></li> })}</ul>
    </section>}

    <section className="Promises" aria-label="How buying from ATP ROYALE works">
      <div className="Wrap PromiseRow">
        <div><h2>Delivery across Nigeria</h2><p>{settings.deliveryNote} The fee for your area is shown in your bag before you pay.</p></div>
        <div><h2>Faulty or wrong? We put it right</h2><p>{settings.returnsNote}</p></div>
        <div><h2>Pay with Paystack</h2><p>Card, bank transfer or USSD. ATP never asks for your card details by phone or message.</p></div>
      </div>
    </section>

    <section className="Wrap Follow"><p>New pieces and restocks are announced on Instagram first.</p><a className="TextLink" href={INSTAGRAM_URL} target="_blank" rel="noreferrer">Follow @amateurtennispro</a></section>
  </div>
}

