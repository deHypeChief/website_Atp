import { Link } from 'react-router-dom'
import Photo from '../components/Photo'
import ProductCard from '../components/ProductCard'
import { GridSkeleton, Problem } from '../components/States'
import { CAMPAIGN } from '../lib/campaign'
import { INSTAGRAM_URL } from '../lib/config'
import { hasPhoto } from '../lib/productImages'
import { useStoreData } from '../store/data'

const SECTIONS = [['Apparel', CAMPAIGN.apparel], ['Equipment', CAMPAIGN.equipment], ['Accessories', CAMPAIGN.accessories]]

export default function Home() {
  const { products, settings, loading, error, reload } = useStoreData()
  const featured = products.filter(product => product.featured)
  const newIn = (featured.length >= 4 ? featured : [...featured, ...products.filter(p => !p.featured)]).slice(0, 8)
  const own = hasPhoto(settings.heroImage) ? settings.heroImage : ''

  return <div className="Home">
    <section className="Hero">
      <div className="HeroPics">
        <Photo photo={CAMPAIGN.heroLeft} src={own} eager sizes="(max-width: 720px) 100vw, 50vw" />
        {!own && <Photo photo={CAMPAIGN.heroRight} eager sizes="50vw" className="HeroSecond" />}
      </div>
      <div className="HeroText">
        <p className="Kicker">ATP ROYALE</p>
        <h1>{settings.heroTitle}</h1>
        <p>{settings.heroSubtitle}</p>
        <div className="HeroActions"><Link className="Btn Light" to="/catalog">{settings.primaryCta || 'Shop new in'}</Link><Link className="Btn Outline" to="/catalog?category=Apparel">Shop apparel</Link></div>
      </div>
    </section>

    <section className="Tiles" aria-label="Shop by section">
      {SECTIONS.map(([name, photo]) => <Link key={name} className="Tile" to={`/catalog?category=${name}`}><Photo photo={photo} sizes="(max-width: 720px) 100vw, 33vw" widths={[480, 800, 1100]} /><span><strong>{name}</strong><em>Shop now</em></span></Link>)}
    </section>

    <section className="Wrap Block" id="new-in" aria-labelledby="new-in-title">
      <header className="BlockHead"><h2 id="new-in-title">New in</h2>{products.length > 0 && <Link className="TextLink" to="/catalog">View all {products.length}</Link>}</header>
      {loading ? <GridSkeleton /> : error ? <Problem message={error} retry={reload} /> : newIn.length ? <div className="Grid">{newIn.map(product => <ProductCard key={product._id} product={product} />)}</div> : <p className="Quiet">The first pieces are on their way. Follow <a href={INSTAGRAM_URL} target="_blank" rel="noreferrer">@amateurtennispro</a> to hear when they land.</p>}
    </section>

    <section className="Editorial">
      <Photo photo={CAMPAIGN.editorial} sizes="(max-width: 900px) 100vw, 60vw" />
      <div className="EditorialText">
        <h2>Off the court, still in the club</h2>
        <p>Training tops, match kit and everyday pieces from Amateur Tennis Pro. Wear them to drills, to watch the final, and everywhere after.</p>
        <Link className="Btn Lime" to="/catalog">Shop the collection</Link>
      </div>
    </section>

    <section className="Promises" aria-label="How buying from ATP ROYALE works">
      <div className="Wrap PromiseRow">
        <div><h2>Delivery across Nigeria</h2><p>{settings.deliveryNote}</p></div>
        <div><h2>Faulty? We put it right</h2><p>Report it within {settings.problemReportDays || 30} days and choose a replacement or a full refund.</p></div>
        <div><h2>Pay your way</h2><p>Card, bank transfer or USSD through Paystack.</p></div>
      </div>
    </section>

    <section className="Wrap Block Wall" aria-labelledby="wall-title">
      <header className="BlockHead"><h2 id="wall-title">#ATPRoyale</h2><a className="TextLink" href={INSTAGRAM_URL} target="_blank" rel="noreferrer">Follow @amateurtennispro</a></header>
      <div className="WallGrid">{CAMPAIGN.wall.map(photo => <a key={photo.page} href={INSTAGRAM_URL} target="_blank" rel="noreferrer" aria-label="ATP on Instagram"><Photo photo={photo} sizes="(max-width: 720px) 50vw, 25vw" widths={[400, 700]} /></a>)}</div>
    </section>
  </div>
}
