import { useEffect, useMemo, useRef } from 'react'
import { Icon } from '@iconify/react'
import { useSearchParams } from 'react-router-dom'
import Photo from '../components/Photo'
import ProductCard from '../components/ProductCard'
import { CAMPAIGN } from '../lib/campaign'
import { GridSkeleton, Problem } from '../components/States'
import { useStoreData } from '../store/data'

const section = product => product.category === 'Bags' ? 'Accessories' : product.category

export default function Catalog() {
  const { products, loading, error, reload } = useStoreData()
  const [params, setParams] = useSearchParams()
  const searchRef = useRef(null)
  const query = params.get('q') || ''
  const category = params.get('category') || 'All'
  const sort = params.get('sort') || 'newest'
  const inStock = params.get('stock') === 'true'
  const categories = ['All', ...new Set(products.map(section).filter(Boolean))]

  useEffect(() => { if (params.get('focus') === 'search') searchRef.current?.focus() }, [params])
  const update = (name, value) => { const next = new URLSearchParams(params); value && value !== 'All' ? next.set(name, value) : next.delete(name); next.delete('focus'); setParams(next, { replace: true }) }
  const visible = useMemo(() => {
    const match = products.filter(product => {
      const haystack = `${product.name} ${product.description} ${product.category} ${product.collection}`.toLowerCase()
      return (!query || haystack.includes(query.toLowerCase())) && (category === 'All' || section(product) === category) && (!inStock || product.stock > 0)
    })
    return [...match].sort((a, b) => sort === 'price-low' ? a.price - b.price : sort === 'price-high' ? b.price - a.price : sort === 'name' ? a.name.localeCompare(b.name) : new Date(b.createdAt || 0) - new Date(a.createdAt || 0))
  }, [products, query, category, sort, inStock])
  const filtered = query || category !== 'All' || inStock

  const banner = { Apparel: CAMPAIGN.apparel, Equipment: CAMPAIGN.equipment, Accessories: CAMPAIGN.accessories }[category] || CAMPAIGN.court
  return <><header className="CatBanner"><Photo photo={banner} eager sizes="100vw" /><div className="Wrap"><h1>{category === 'All' ? 'Shop all' : category}</h1>{!loading && !error && <p>{visible.length} {visible.length === 1 ? 'item' : 'items'}{query ? ` matching “${query}”` : ''}</p>}</div></header>
  <div className="Wrap Catalog">
    <div className="Filters">
      <nav className="Tabs" aria-label="Sections">{categories.map(value => <button key={value} type="button" aria-pressed={category === value} onClick={() => update('category', value)}>{value}</button>)}</nav>
      <div className="FilterTools">
        <label className="Search"><Icon icon="solar:magnifer-linear" aria-hidden="true" /><span className="sr">Search the shop</span><input ref={searchRef} type="search" value={query} onChange={event => update('q', event.target.value)} placeholder="Search the shop" /></label>
        <label className="Check"><input type="checkbox" checked={inStock} onChange={event => update('stock', event.target.checked ? 'true' : '')} />In stock only</label>
        <label className="Sort"><span>Sort by</span><select value={sort} onChange={event => update('sort', event.target.value)}><option value="newest">Newest</option><option value="price-low">Price, low to high</option><option value="price-high">Price, high to low</option><option value="name">Name</option></select></label>
      </div>
    </div>
    {loading ? <GridSkeleton count={8} /> : error ? <Problem message={error} retry={reload} /> : visible.length
      ? <div className="Grid">{visible.map(product => <ProductCard key={product._id} product={product} />)}</div>
      : <div className="Empty"><h2>{filtered ? 'Nothing matches that search.' : 'No items yet.'}</h2><p>{filtered ? 'Try a shorter word, another section, or include sold-out items.' : 'New pieces are added often. Check back soon.'}</p>{filtered && <button className="Btn Ghost" onClick={() => setParams({})}>Clear search and filters</button>}</div>}
  </div></>
}
