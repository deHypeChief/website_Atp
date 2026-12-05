import { useEffect, useMemo, useRef, useState } from 'react'
import { Icon } from '@iconify/react'
import { Link, useSearchParams } from 'react-router-dom'
import ProductCard from '../components/ProductCard'
import { useStoreData } from '../store/data'

const SORTS = [
  ['newest', 'Newest'],
  ['price-low', 'Price: low to high'],
  ['price-high', 'Price: high to low'],
  ['sale', 'Biggest saving'],
  ['name', 'Name A–Z'],
]
const normalise = category => category === 'Bags' ? 'Accessories' : category
const SIZE_ORDER = ['XXS', 'XS', 'S', 'M', 'L', 'XL', 'XXL', 'XXXL', '3XL', '4XL']
const sizeRank = value => { const index = SIZE_ORDER.indexOf(String(value).toUpperCase()); return index === -1 ? 100 + (Number.parseFloat(value) || 0) : index }

export default function Catalog() {
  const { products, loading, error, reload } = useStoreData()
  const [params, setParams] = useSearchParams()
  const [panelOpen, setPanelOpen] = useState(false)
  const searchRef = useRef(null)
  const query = params.get('q') || ''
  const category = params.get('category') || 'All'
  const size = params.get('size') || ''
  const sort = params.get('sort') || 'newest'
  const inStock = params.get('stock') === 'true'
  const saleOnly = params.get('sale') === 'true'

  const categories = ['All', ...new Set(products.map(product => normalise(product.category)).filter(Boolean))]
  const sizes = [...new Set(products.flatMap(product => product.sizes || []))].sort((a, b) => sizeRank(a) - sizeRank(b) || String(a).localeCompare(String(b)))

  useEffect(() => { if (params.get('focus') === 'search') searchRef.current?.focus() }, [params])
  useEffect(() => {
    document.body.style.overflow = panelOpen ? 'hidden' : ''
    return () => { document.body.style.overflow = '' }
  }, [panelOpen])

  const update = (name, value) => {
    const next = new URLSearchParams(params)
    if (value && value !== 'All') next.set(name, value)
    else next.delete(name)
    next.delete('focus')
    setParams(next, { replace: true })
  }

  const visible = useMemo(() => {
    const match = products.filter(product => {
      const haystack = `${product.name} ${product.description} ${product.category} ${product.collection}`.toLowerCase()
      return (!query || haystack.includes(query.toLowerCase()))
        && (category === 'All' || normalise(product.category) === category)
        && (!size || (product.sizes || []).includes(size))
        && (!inStock || product.stock > 0)
        && (!saleOnly || product.compareAtPrice > product.price)
    })
    const saving = product => product.compareAtPrice > product.price ? product.compareAtPrice - product.price : 0
    return [...match].sort((a, b) => sort === 'price-low' ? a.price - b.price
      : sort === 'price-high' ? b.price - a.price
      : sort === 'name' ? a.name.localeCompare(b.name)
      : sort === 'sale' ? saving(b) - saving(a)
      : new Date(b.createdAt || 0) - new Date(a.createdAt || 0))
  }, [products, query, category, size, sort, inStock, saleOnly])

  const title = query ? `Results for “${query}”` : category !== 'All' ? category : sort === 'newest' && params.has('sort') ? 'New in' : 'Shop all'
  const activeFilters = [size && ['size', `Size ${size}`], inStock && ['stock', 'In stock'], saleOnly && ['sale', 'On sale'], query && ['q', `“${query}”`]].filter(Boolean)

  const categoryFilter = <div className="rxFilterGroup"><h3>Category</h3><div className="rxChips">{categories.map(value => <button key={value} type="button" className={category === value ? 'active' : ''} onClick={() => update('category', value)}>{value}</button>)}</div></div>
  const filters = <>
    {sizes.length > 0 && <div className="rxFilterGroup"><h3>Size</h3><div className="rxChips">{sizes.map(value => <button key={value} type="button" className={size === value ? 'active' : ''} onClick={() => update('size', size === value ? '' : value)}>{value}</button>)}</div></div>}
    <div className="rxFilterGroup"><h3>Show</h3>
      <label className="rxCheck"><input type="checkbox" checked={inStock} onChange={event => update('stock', event.target.checked ? 'true' : '')} />In stock only</label>
      <label className="rxCheck"><input type="checkbox" checked={saleOnly} onChange={event => update('sale', event.target.checked ? 'true' : '')} />On sale</label>
    </div>
  </>

  return <div className="rxCatalog">
    <header className="rxCatalogHead">
      <nav className="rxCrumbs" aria-label="Breadcrumb"><Link to="/">Home</Link><Icon icon="solar:alt-arrow-right-linear" /><Link to="/catalog">Shop</Link>{category !== 'All' && <><Icon icon="solar:alt-arrow-right-linear" /><span>{category}</span></>}</nav>
      <h1>{title}</h1>
      {!loading && <p>{visible.length} {visible.length === 1 ? 'product' : 'products'}</p>}
      <div className="rxCatTabs">{categories.map(value => <button key={value} type="button" className={category === value ? 'active' : ''} onClick={() => update('category', value)}>{value}</button>)}</div>
    </header>

    <div className="rxToolbar">
      <button type="button" className="rxFilterToggle" onClick={() => setPanelOpen(true)}><Icon icon="solar:tuning-2-linear" />Filter{activeFilters.length > 0 && <b>{activeFilters.length}</b>}</button>
      <label className="rxCatalogSearch"><Icon icon="solar:magnifer-linear" /><input ref={searchRef} value={query} onChange={event => update('q', event.target.value)} placeholder="Search products" aria-label="Search products" /></label>
      <label className="rxSort"><span>Sort by</span><select value={sort} onChange={event => update('sort', event.target.value)}>{SORTS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
    </div>

    {activeFilters.length > 0 && <div className="rxActiveFilters">{activeFilters.map(([key, label]) => <button key={key} type="button" onClick={() => update(key, '')}>{label}<Icon icon="solar:close-circle-linear" /></button>)}<button type="button" className="rxClear" onClick={() => setParams({})}>Clear all</button></div>}

    <div className="rxCatalogBody">
      <aside className="rxFilters" aria-label="Filters">{filters}</aside>
      <section className="rxResults" aria-live="polite">
        {loading ? <div className="rxGrid rxSkeleton">{[0, 1, 2, 3, 4, 5].map(item => <i key={item} />)}</div>
          : error ? <div className="rxState"><Icon icon="solar:danger-triangle-linear" /><h3>Products are unavailable.</h3><p>{error}</p><button className="rxButton" onClick={reload}>Try again</button></div>
          : visible.length ? <div className="rxGrid">{visible.map(product => <ProductCard key={product._id} product={product} />)}</div>
          : products.length ? <div className="rxState"><Icon icon="solar:magnifer-linear" /><h3>Nothing matches those filters.</h3><p>Try a shorter search or remove a filter.</p><button className="rxButton" onClick={() => setParams({})}>Clear filters</button></div>
          : <div className="rxState"><Icon icon="solar:bag-3-linear" /><h3>The first drop is landing soon.</h3><p>Products will appear here as soon as the collection goes live.</p><Link className="rxButton" to="/">Back to the store</Link></div>}
      </section>
    </div>

    {panelOpen && <div className="rxDrawerScrim" onClick={() => setPanelOpen(false)} />}
    <aside className={`rxSheet ${panelOpen ? 'isOpen' : ''}`} aria-hidden={!panelOpen} aria-label="Filter and sort">
      <header><h2>Filter & sort</h2><button className="rxIconButton" onClick={() => setPanelOpen(false)} aria-label="Close filters"><Icon icon="solar:close-circle-linear" /></button></header>
      <div className="rxSheetBody">
        <div className="rxFilterGroup"><h3>Sort by</h3><div className="rxChips">{SORTS.map(([value, label]) => <button key={value} type="button" className={sort === value ? 'active' : ''} onClick={() => update('sort', value)}>{label}</button>)}</div></div>
        {categoryFilter}
        {filters}
      </div>
      <footer><button type="button" className="rxButton rxButtonGhost" onClick={() => setParams({})}>Clear all</button><button type="button" className="rxButton" onClick={() => setPanelOpen(false)}>Show {visible.length} {visible.length === 1 ? 'product' : 'products'}</button></footer>
    </aside>
  </div>
}
