import { Fragment, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Icon } from '@iconify/react'
import { Link } from 'react-router-dom'
import crestSolid from '../assets/brand/crest-solid.svg'
import CrestMark from '../components/CrestMark'
import Lines from '../components/Lines'
import Photo from '../components/Photo'
import ProductCard from '../components/ProductCard'
import { Problem } from '../components/States'
import { CAMPAIGN } from '../lib/campaign'
import { BASE_PATH, INSTAGRAM_URL } from '../lib/config'
import { ScrollTrigger, bigScreen, gsap, reducedMotion, revealIn } from '../lib/motion'
import { hasPhoto } from '../lib/productImages'
import { useStoreData } from '../store/data'

const COLLECTIONS = [['Apparel', CAMPAIGN.apparel, '/catalog?category=Apparel'], ['Equipment', CAMPAIGN.equipment, '/catalog?category=Equipment'], ['Accessories', CAMPAIGN.accessories, '/catalog?category=Accessories'], ['Shop all', CAMPAIGN.all, '/catalog']]
const TICKER = ['Sport to street', 'Jerseys', 'Urban court', 'Club kit', 'Made in Nigeria', 'Street ready', 'Tennis', 'Collectors']
const Arrow = () => <Icon icon="solar:arrow-right-linear" aria-hidden="true" />

// The outfits film, served by the shop itself and sized for the frame it plays in: 720 px wide for
// large screens, 540 px for phones (about 5 MB and 3.4 MB). Saved to start playing while it downloads.
const FILM = size => `${BASE_PATH}/media/atp-outfits-${size}.mp4`
const FILM_POSTER = `${BASE_PATH}/media/atp-outfits-poster.webp`

/** True on phones and small tablets (the layout where the hero shows one photo at a time). */
function useNarrow() {
  const query = '(max-width: 960px)'
  const [narrow, setNarrow] = useState(() => typeof window !== 'undefined' && Boolean(window.matchMedia?.(query).matches))
  useEffect(() => {
    const list = window.matchMedia?.(query)
    if (!list) return undefined
    const change = () => setNarrow(list.matches)
    list.addEventListener('change', change)
    return () => list.removeEventListener('change', change)
  }, [])
  return narrow
}

/** ATP's outfits film: plays only while it is on screen, and shows a still for reduced motion. */
function StoryFilm() {
  const ref = useRef(null)
  const size = typeof window !== 'undefined' && window.matchMedia?.('(min-width: 961px)').matches ? 720 : 540
  const still = reducedMotion() || Boolean(navigator.connection?.saveData)
  useEffect(() => {
    const video = ref.current
    if (!video) return undefined
    // Start downloading about a screen before the film comes into view, so it's ready to play.
    const near = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return
      video.preload = 'auto'
      video.load()
      near.disconnect()
    }, { rootMargin: '100% 0px' })
    const watch = new IntersectionObserver(([entry]) => { if (entry.isIntersecting) video.play().catch(() => {}); else video.pause() }, { threshold: .35 })
    near.observe(video)
    watch.observe(video)
    return () => { near.disconnect(); watch.disconnect() }
  }, [])
  if (still) return <img className="Photo" src={FILM_POSTER} alt="ATP players wearing the ATP tennis kit" loading="lazy" decoding="async" />
  return <video ref={ref} className="Photo" src={FILM(size)} poster={FILM_POSTER} muted loop playsInline preload="none" aria-label="ATP players wearing the ATP tennis kit" />
}

const section = product => product.category === 'Bags' ? 'Accessories' : product.category || 'More'
const whole = (value, low, high, fallback) => { const n = Number(value); return Number.isInteger(n) && n >= low && n <= high ? n : fallback }

/**
 * The landing page's products: a row per category, the categories with the most items first,
 * and a few items in each (featured first, then in stock, then the newest). How many of each
 * is set in the admin (Store → Settings).
 */
function homeRows(products, settings) {
  const categories = whole(settings.homeCategories, 1, 6, 4)
  const perCategory = whole(settings.homePerCategory, 1, 8, 3)
  const groups = new Map()
  for (const product of products) { const name = section(product); groups.set(name, [...(groups.get(name) || []), product]) }
  const order = (a, b) => (Number(Boolean(b.featured)) - Number(Boolean(a.featured))) || (Number(b.stock > 0) - Number(a.stock > 0)) || (new Date(b.createdAt || 0) - new Date(a.createdAt || 0))
  return { perCategory, rows: [...groups].map(([name, items]) => ({ name, total: items.length, items: [...items].sort(order).slice(0, perCategory) }))
    .sort((a, b) => b.total - a.total || a.name.localeCompare(b.name)).slice(0, categories) }
}

export default function Home() {
  const { products, settings, loading, error, reload } = useStoreData()
  const { rows, perCategory } = homeRows(products, settings)
  const own = hasPhoto(settings.heroImage) ? settings.heroImage : ''
  // Large screens show the photos in pairs; phones show one at a time, so they go through every
  // photo in turn instead of only the first of each pair.
  const narrow = useNarrow()
  const slides = narrow ? CAMPAIGN.hero.flat().map(photo => [photo]) : CAMPAIGN.hero
  // `ready`: photos load one slide ahead of the one on screen, not all at once.
  const [{ slide, prev, ready }, setSlides] = useState({ slide: 0, prev: -1, ready: 2 })
  const go = next => setSlides(state => state.slide === next ? state : { slide: next, prev: state.slide, ready: Math.max(state.ready, next + 2) })
  // Swipe the hero sideways to change photo.
  const touch = useRef(null)
  const swipeStart = event => { touch.current = event.touches[0].clientX }
  const swipeEnd = event => {
    if (touch.current == null) return
    const dx = event.changedTouches[0].clientX - touch.current
    touch.current = null
    if (Math.abs(dx) > 44) go((slide + (dx < 0 ? 1 : slides.length - 1)) % slides.length)
  }
  // Switching between the two layouts (a phone turned sideways) starts the show again.
  const [layout, setLayout] = useState(narrow)
  if (layout !== narrow) { setLayout(narrow); setSlides({ slide: 0, prev: -1, ready: 2 }) }
  useEffect(() => {
    if (reducedMotion()) return undefined
    const t = setTimeout(() => go((slide + 1) % slides.length), 6500)
    return () => clearTimeout(t)
  }, [slide, slides.length])

  const words = String(settings.heroTitle || '').replace(/\.$/, '').split(/\s+/)
  const half = Math.ceil(words.length / 2)
  const root = useRef(null)
  const grid = useRef(null)

  // Hero entrance, scroll camera moves, story pin, lookbook drift and the crest window.
  useLayoutEffect(() => {
    const el = root.current
    if (!el || reducedMotion()) return undefined
    const offReveal = revealIn(el)
    let play = null
    const ctx = gsap.context(() => {
      const intro = gsap.timeline({ paused: true, defaults: { ease: 'power4.out' } })
        .from('.HeroMedia', { scale: 1.12, opacity: 0, duration: 1.6, ease: 'power2.out' })
        .from('.HeroTitle .LnIn', { yPercent: 118, rotateX: -55, opacity: 0, duration: 1.15, stagger: .1 }, .25)
        .from('.HeroText .Label, .HeroSub, .HeroCtas', { y: 26, opacity: 0, duration: .9, stagger: .08, ease: 'power3.out' }, .55)
        .from('.Badge', { scale: .4, rotate: -120, opacity: 0, duration: 1.2, ease: 'back.out(1.4)' }, .6)
        .from('.HeroDots li, .HeroScroll', { x: 16, opacity: 0, duration: .6, stagger: .05, ease: 'power3.out' }, .8)
      play = () => intro.play()
      if (document.querySelector('.Intro')) window.addEventListener('atp:intro-done', play, { once: true })
      else play()

      // The ticker leans with the speed of the scroll.
      const lean = gsap.quickTo('.TickerLean', 'skewX', { duration: .5, ease: 'power3.out' })
      ScrollTrigger.create({ trigger: '.Ticker', start: 'top bottom', end: 'bottom top', onUpdate: self => lean(gsap.utils.clamp(-12, 12, self.getVelocity() / -260)), onLeave: () => lean(0), onLeaveBack: () => lean(0) })

      if (!bigScreen()) return
      // Hero: the camera pulls back and tips away as you leave the first screen.
      gsap.to('.HeroMedia', { scale: .86, rotateX: 7, yPercent: -3, transformPerspective: 1600, transformOrigin: '50% 100%', ease: 'none', scrollTrigger: { trigger: '.Hero', start: 'top top', end: 'bottom top', scrub: true } })
      gsap.to('.HeroText', { yPercent: -22, opacity: .15, ease: 'none', scrollTrigger: { trigger: '.Hero', start: '30% top', end: 'bottom top', scrub: true } })

      // Story: pins, then the photo swings out of depth from a small tilted card to the full frame.
      gsap.timeline({ scrollTrigger: { trigger: '.Story', start: 'top top', end: '+=90%', pin: true, scrub: true, anticipatePin: 1 } })
        .fromTo('.StoryFrame', { scale: .72, rotateX: 12, rotate: -4, transformPerspective: 1400, clipPath: 'inset(8% 10% 8% 10%)' }, { scale: 1, rotateX: 0, rotate: 0, clipPath: 'inset(0% 0% 0% 0%)', ease: 'none' }, 0)
        .fromTo('.StoryFrame .Photo', { scale: 1.3 }, { scale: 1.02, ease: 'none' }, 0)

      // Lookbook: the rail drifts sideways as the page moves.
      const track = el.querySelector('.LookTrack')
      if (track) gsap.to(track, { x: () => -Math.max(0, track.scrollWidth - window.innerWidth + 64), ease: 'none', scrollTrigger: { trigger: '.Looks', start: 'top 80%', end: 'bottom top', scrub: true, invalidateOnRefresh: true } })
      el.querySelectorAll('.Shot').forEach((shot, i) => gsap.fromTo(shot, { yPercent: 0 }, { yPercent: i % 2 ? 7 : -7, ease: 'none', scrollTrigger: { trigger: '.Looks', start: 'top bottom', end: 'bottom top', scrub: true } }))

      // The crest window opens up as it comes into view.
      gsap.timeline({ scrollTrigger: { trigger: '.Join', start: 'top 85%', end: 'center 45%', scrub: true } })
        .fromTo('.JoinWindow', { scale: .55, rotate: -8 }, { scale: 1, rotate: 0, ease: 'none' }, 0)
    }, el)
    return () => { if (play) window.removeEventListener('atp:intro-done', play); ctx.revert(); offReveal() }
  }, [])

  // The product grid arrives after the data, so it deals in on its own.
  useLayoutEffect(() => {
    if (loading || !grid.current) return undefined
    const off = revealIn(grid.current.parentElement)
    ScrollTrigger.refresh()
    return off
  }, [loading, rows.length])

  return <div className="Home" ref={root}>
    <section className="Hero" aria-roledescription="carousel" aria-label="ATP ROYALE">
      <div className="HeroMedia" onTouchStart={swipeStart} onTouchEnd={swipeEnd}>
        {slides.map((pair, i) => <div key={i} className={`HeroSlide${i === slide ? ' on' : ''}${i === prev ? ' was' : ''}`} aria-hidden={i !== slide}>
          {i < ready && <><div className="HeroHalf L"><Photo photo={pair[0]} src={i === 0 && own ? own : undefined} priority={i === 0} sizes="(max-width: 960px) 100vw, 60vw" widths={[480, 700, 1100, 1600]} /></div>
          {pair[1] && <div className="HeroHalf R"><Photo photo={pair[1]} priority={i === 0} sizes="51vw" widths={[480, 700, 1100, 1600]} /></div>}</>}
        </div>)}
      </div>
      <div className="HeroShade" />
      <div className="Wrap HeroText">
        <p className="Label">ATP ROYALE</p>
        <h1 className="HeroTitle"><span className="Ln"><span className="LnIn">{words.slice(0, half).join(' ')}</span></span><span className="Ln"><span className="LnIn Metal">{words.slice(half).join(' ')}</span></span></h1>
        <p className="HeroSub">{settings.heroSubtitle}</p>
        <div className="HeroCtas"><Link className="Btn" to="/catalog">{settings.primaryCta || 'Shop the collection'}<Arrow /></Link><Link className="Btn Line" to="/lookbook">The lookbook</Link></div>
      </div>
      <ol className="HeroDots" aria-label="Choose a photo">{slides.map((_, i) => <li key={i}><button type="button" aria-current={i === slide ? 'true' : undefined} onClick={() => go(i)}>{String(i + 1).padStart(2, '0')}</button></li>)}</ol>
      <a className="HeroScroll" href="#collections"><span><Icon icon="solar:arrow-down-linear" aria-hidden="true" /></span>Scroll to explore</a>
      <div className="Badge" aria-hidden="true">
        <svg viewBox="0 0 200 200"><defs><path id="badge-ring" d="M100,100 m-80,0 a80,80 0 1,1 160,0 a80,80 0 1,1 -160,0" /></defs><text><textPath href="#badge-ring" textLength="500">ATP ROYALE • COURT TO STREET • ABUJA • NG •</textPath></text></svg>
        <Icon icon="solar:tennis-2-linear" className="BadgeBall" />
      </div>
    </section>

    <section className="Ticker" aria-label="ATP ROYALE, court to street">
      <div className="TickerLean"><div className="TickerTrack">{[0, 1].map(copy => <div className="TickerRow" key={copy} aria-hidden={copy === 1 ? 'true' : undefined}>{TICKER.map((word, i) => <Fragment key={word}><span className={i % 2 ? 'Outline' : ''}>{word}</span><i className="TickerMark" /></Fragment>)}</div>)}</div></div>
    </section>

    <section className="Split Collections" id="collections">
      <div className="SplitIntro">
        <p className="Label">Our collections</p>
        <Lines lines={['Explore', <em key="e">our collections</em>]} />
        <p data-rise="">Court clothing, equipment and everyday pieces from Amateur Tennis Pro.</p>
        <Link className="Btn Line" to="/catalog">Browse all<Arrow /></Link>
      </div>
      <div className="Panels" data-deal="">{COLLECTIONS.map(([name, photo, to]) => <Link key={name} className="Panel" to={to}>
        <span className="PanelPic"><Photo photo={photo} parallax sizes="(max-width: 960px) 50vw, 22vw" widths={[480, 800, 1100]} /></span>
        <span className="PanelText"><strong>{name}</strong><em>Shop now <Arrow /></em></span>
      </Link>)}</div>
      <Link className="Btn Line After" to="/catalog">Browse all<Arrow /></Link>
    </section>

    <section className="Split Sellers">
      <div className="SplitIntro Sticky">
        <p className="Label">Shop by category</p>
        <Lines lines={['New', <em key="e">in</em>]} />
        <p data-rise="">The latest pieces from each part of the club shop.</p>
        <Link className="Btn" to="/catalog">Shop everything<Arrow /></Link>
      </div>
      <div>{loading
        ? <div className="HomeRows">{[0, 1].map(row => <div className="HomeRow" key={row}><div className="HomeRowHead"><b className="Skel" /></div><div className="Grid HomeRowGrid" style={{ '--cols': Math.min(perCategory, 4) }}>{Array.from({ length: perCategory }, (_, i) => <div className="Card Skeleton" key={i}><i /><b /><b /></div>)}</div></div>)}</div>
        : error ? <Problem message={error} retry={reload} />
        : rows.length ? <div className="HomeRows" ref={grid}>{rows.map(row => <section className="HomeRow" key={row.name} aria-labelledby={`row-${row.name}`}>
          <header className="HomeRowHead">
            <h3 id={`row-${row.name}`}>{row.name}</h3>
            <span>{row.total} {row.total === 1 ? 'piece' : 'pieces'}</span>
            {row.total > row.items.length && <Link className="TextLink" to={`/catalog?category=${encodeURIComponent(row.name)}`}>See all {row.total}<span className="sr"> in {row.name}</span></Link>}
          </header>
          <div className="Grid HomeRowGrid" style={{ '--cols': Math.min(perCategory, 4) }} data-deal="">{row.items.map(product => <ProductCard key={product._id} product={product} />)}</div>
        </section>)}</div>
        : <p className="Quiet">The first pieces are on their way. Follow <a href={INSTAGRAM_URL} target="_blank" rel="noreferrer">@amateurtennispro</a> to hear when they land.</p>}</div>
      <Link className="Btn After" to="/catalog">Shop everything<Arrow /></Link>
    </section>

    <section className="Story" id="story">
      <div className="StoryPic"><div className="StoryFrame"><StoryFilm /></div></div>
      <div className="StoryText">
        <p className="Label">Our story</p>
        <Lines lines={['Born on', 'the court,', <em key="e">made for the street.</em>]} />
        <p data-rise="">ATP ROYALE is the club shop of Amateur Tennis Pro, the tennis community in Abuja. We make the kit our players train and compete in, and the pieces they wear everywhere after.</p>
        <p data-rise="">Every piece is checked by ATP before it ships, and anything faulty is replaced or refunded.</p>
      </div>
    </section>

    <section className="Looks" id="lookbook">
      <div className="LooksHead">
        <div><p className="Label">Lookbook</p><Lines lines={['The Royale', <em key="e">lifestyle</em>]} /></div>
        <p data-rise="">Real players, real fits, on and off the court.</p>
        <Link className="Btn Line" to="/lookbook">View the lookbook<Arrow /></Link>
      </div>
      <div className="LookRail"><div className="LookTrack" data-deal="">{CAMPAIGN.looks.map((photo, i) => <Link key={photo.alt} className={`Shot S${i % 4}`} to={`/lookbook?look=${Math.max(0, CAMPAIGN.lookbook.indexOf(photo))}`} aria-label={`${photo.alt}. Open in the lookbook`}><Photo photo={photo} sizes="(max-width: 720px) 70vw, 24vw" widths={[500, 800, 1100]} /></Link>)}</div></div>
      <Link className="Btn Line After" to="/lookbook">View the lookbook<Arrow /></Link>
    </section>

    <section className="Promise" aria-label="Why buy from ATP ROYALE">
      <div><Icon icon="solar:delivery-linear" aria-hidden="true" /><p><strong>Delivery across Nigeria</strong><span>Fee shown before you pay</span></p></div>
      <div><Icon icon="solar:shield-check-linear" aria-hidden="true" /><p><strong>Faults put right</strong><span>Replacement or full refund</span></p></div>
      <div><Icon icon="solar:lock-keyhole-minimalistic-linear" aria-hidden="true" /><p><strong>Secure payments</strong><span>Card, transfer or USSD</span></p></div>
      <div><Icon icon="solar:box-linear" aria-hidden="true" /><p><strong>Track every order</strong><span>From payment to your door</span></p></div>
    </section>

    <section className="Join">
      <div className="JoinWindow"><div className="JoinShape"><div className="JoinPic" style={{ '--crest': `url(${crestSolid})` }} /><CrestMark className="JoinCrest" /></div></div>
      <div className="JoinText">
        <p className="Label">The club</p>
        <Lines lines={['Join', <em key="e">the club</em>]} />
        <p data-rise="">New drops and restocks land on Instagram first. Follow along and be first on court.</p>
        <a className="Btn" href={INSTAGRAM_URL} target="_blank" rel="noreferrer">Follow @amateurtennispro<Arrow /></a>
      </div>
    </section>
  </div>
}
