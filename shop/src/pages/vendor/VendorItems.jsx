import { useEffect, useState } from 'react'
import { Icon } from '@iconify/react'
import { vendorApi } from '../../lib/vendorApi'
import { money } from '../../lib/config'

const CATEGORIES = ['Rackets', 'Strings', 'Balls', 'Shoes', 'Apparel', 'Bags', 'Accessories', 'Other gear']
const STATE = {
  in_review: ['With ATP for review', 'wait'],
  on_sale: ['On sale', 'ok'],
  changes_needed: ['Changes needed', 'warn'],
  paused: ['Paused by you', 'off'],
  hidden: ['Not on sale', 'off'],
}
const list = text => [...new Set(String(text).split(',').map(s => s.trim()).filter(Boolean))]

/** The vendor's items: what's on sale, what ATP is reviewing, and stock. */
export default function VendorItems() {
  const [items, setItems] = useState(null)
  const [editing, setEditing] = useState(null)   // {} for a new item, or the item
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const load = () => vendorApi.products().then(setItems).catch(e => setError(e.message))
  useEffect(() => { load() }, [])

  if (editing) return <ItemForm item={editing} onDone={msg => { setEditing(null); setMessage(msg || ''); load() }} />
  return <>
    <div className="VdHead"><h1 className="VdTitle">My items</h1><button className="VdButton" onClick={() => { setMessage(''); setEditing({}) }}><Icon icon="solar:add-circle-linear" /> List an item</button></div>
    {message && <p className="VdNote">{message}</p>}
    {error && <p className="VdError">{error}</p>}
    {items === null ? <p className="VdMuted">Loading…</p> : !items.length ? <section className="VdCard VdEmpty"><Icon icon="solar:box-linear" /><h2>No items yet</h2><p className="VdMuted">List your first item. ATP reviews it before it goes on sale.</p></section>
      : <div className="VdList">{items.map(item => <ItemRow key={item._id} item={item} onEdit={() => { setMessage(''); setEditing(item) }} onChanged={msg => { setMessage(msg); load() }} onError={setError} />)}</div>}
  </>
}

function ItemRow({ item, onEdit, onChanged, onError }) {
  const [label, tone] = STATE[item.state] || ['', 'off']
  const soldOut = item.stock === 0
  const act = async fn => { try { onChanged((await fn()).message) } catch (e) { onError(e.message) } }
  return <article className="VdItem">
    {item.images?.[0] ? <img src={item.images[0]} alt="" onError={e => { e.currentTarget.style.visibility = 'hidden' }} /> : <img alt="" />}
    <div className="VdItemInfo">
      <h3>{item.name}</h3>
      <p><span className={`VdChip ${tone}`}>{label}</span>{soldOut && <span className="VdChip warn">Out of stock</span>}</p>
      <p className="VdMuted">Your price {money(item.vendorPrice)}, {item.stock} in stock</p>
      {item.state === 'changes_needed' && item.review?.note && <p className="VdNote warn">ATP: {item.review.note}</p>}
    </div>
    <div className="VdItemActions">
      <button className="VdButton VdButtonGhost" onClick={onEdit}>{item.state === 'changes_needed' ? 'Fix and resend' : 'Edit / stock'}</button>
      {(item.state === 'on_sale' || item.state === 'paused') && <button className="VdLink" onClick={() => act(() => vendorApi.pauseProduct(item._id, item.state !== 'paused'))}>{item.state === 'paused' ? 'Put back on sale' : 'Pause'}</button>}
    </div>
  </article>
}

/** Build the stock fields the server expects from the simple form. */
function stockFields(sizes, colors, grid, stock) {
  if (sizes.length) return { sizes, colors: colors.map(name => ({ name, stock: 0 })), variants: sizes.flatMap(size => (colors.length ? colors : ['']).map(color => ({ size, color, stock: Number(grid[`${size}|${color}`]) || 0 }))) }
  if (colors.length) return { sizes: [], colors: colors.map(name => ({ name, stock: Number(grid[`|${name}`]) || 0 })), variants: [] }
  return { sizes: [], colors: [], variants: [], stock: Number(stock) || 0 }
}

function ItemForm({ item, onDone }) {
  const isNew = !item._id
  const initialGrid = {}
  for (const v of item.variants || []) initialGrid[`${v.size}|${v.color || ''}`] = v.stock
  if (!item.variants?.length) for (const c of item.colors || []) initialGrid[`|${c.name}`] = c.stock
  const [form, setForm] = useState({
    name: item.name || '', category: item.category || CATEGORIES[0], description: item.description || '',
    vendorPrice: item.vendorPrice || '', images: item.images || [], stock: item.stock ?? 1,
    sizesText: (item.sizes || []).join(', '), colorsText: (item.colors || []).map(c => c.name).join(', '),
  })
  const [grid, setGrid] = useState(initialGrid)
  const [state, setState] = useState({ busy: false, uploading: false, error: '' })
  const [confirmRemove, setConfirmRemove] = useState(false)
  const sizes = list(form.sizesText), colors = list(form.colorsText)
  const set = key => e => setForm({ ...form, [key]: e.target.value })

  const upload = async event => {
    const files = [...event.target.files].slice(0, 8 - form.images.length)
    event.target.value = ''
    if (!files.length) return
    setState(s => ({ ...s, uploading: true, error: '' }))
    try {
      const urls = []
      for (const file of files) urls.push((await vendorApi.upload(file)).imageUrl)
      setForm(f => ({ ...f, images: [...f.images, ...urls] }))
      setState(s => ({ ...s, uploading: false }))
    } catch (e) { setState(s => ({ ...s, uploading: false, error: e.message })) }
  }
  const save = async event => {
    event.preventDefault(); setState(s => ({ ...s, busy: true, error: '' }))
    const body = { name: form.name, category: form.category, description: form.description, vendorPrice: Number(form.vendorPrice), images: form.images, ...stockFields(sizes, colors, grid, form.stock) }
    try { const data = isNew ? await vendorApi.createProduct(body) : await vendorApi.updateProduct(item._id, body); onDone(data.message) }
    catch (e) { setState(s => ({ ...s, busy: false, error: e.message })) }
  }
  const remove = async () => { try { onDone((await vendorApi.removeProduct(item._id)).message) } catch (e) { setState(s => ({ ...s, error: e.message })) } }

  return <form className="VdCard VdForm" onSubmit={save}>
    <div className="VdHead"><h1 className="VdTitle">{isNew ? 'List an item' : 'Edit item'}</h1><button type="button" className="VdLink" onClick={() => onDone()}>Cancel</button></div>
    {!isNew && <p className="VdNote">Changing only the stock keeps the item on sale. Changing anything else sends it back to ATP for review, and it's off sale until then.</p>}
    <label className="VdField"><span>Item name</span><input required value={form.name} onChange={set('name')} placeholder="e.g. Wilson Pro Staff 97 racket" /></label>
    <div className="VdGrid2">
      <label className="VdField"><span>Type</span><select value={form.category} onChange={set('category')}>{CATEGORIES.map(c => <option key={c}>{c}</option>)}</select></label>
      <label className="VdField"><span>Your price per item (₦)</span><input required inputMode="numeric" value={form.vendorPrice} onChange={e => setForm({ ...form, vendorPrice: e.target.value.replace(/\D/g, '') })} /><small>What ATP pays you for each one sold, including bringing it to ATP.</small></label>
    </div>
    <label className="VdField"><span>Description</span><textarea required minLength={10} value={form.description} onChange={set('description')} placeholder="New or used, condition, size or weight, what's included" /></label>
    <div className="VdField"><span>Photos <small>(up to 8; the first is the main photo)</small></span>
      <div className="VdPhotos">
        {form.images.map((url, i) => <figure key={url}><img src={url} alt="" /><button type="button" aria-label="Remove photo" onClick={() => setForm({ ...form, images: form.images.filter(u => u !== url) })}><Icon icon="solar:close-circle-bold" /></button>{i === 0 && <figcaption>Main</figcaption>}</figure>)}
        {form.images.length < 8 && <label className="VdAddPhoto"><Icon icon={state.uploading ? 'solar:refresh-linear' : 'solar:camera-add-linear'} /><span>{state.uploading ? 'Uploading…' : 'Add photos'}</span><input type="file" accept="image/jpeg,image/png,image/webp" multiple hidden onChange={upload} disabled={state.uploading} /></label>}
      </div>
    </div>
    <div className="VdGrid2">
      <label className="VdField"><span>Sizes <small>(optional)</small></span><input value={form.sizesText} onChange={set('sizesText')} placeholder="e.g. 40, 41, 42 or S, M, L" /></label>
      <label className="VdField"><span>Colours <small>(optional)</small></span><input value={form.colorsText} onChange={set('colorsText')} placeholder="e.g. White, Black" /></label>
    </div>
    <div className="VdField"><span>How many do you have?</span>
      {!sizes.length && !colors.length ? <input inputMode="numeric" value={form.stock} onChange={e => setForm({ ...form, stock: e.target.value.replace(/\D/g, '') })} />
        : <div className="VdStockGrid" style={{ gridTemplateColumns: `auto repeat(${sizes.length && colors.length ? colors.length : 1}, minmax(70px, 1fr))` }}>
          <span />{(sizes.length ? (colors.length ? colors : ['In stock']) : ['In stock']).map(c => <b key={c}>{c}</b>)}
          {(sizes.length ? sizes : colors).map(row => <Row key={row} row={row} sizes={sizes} colors={colors} grid={grid} setGrid={setGrid} />)}
        </div>}
    </div>
    {state.error && <p className="VdError">{state.error}</p>}
    <div className="VdHead">
      <button className="VdButton" disabled={state.busy || state.uploading}>{state.busy ? 'Saving…' : isNew ? 'Send to ATP for review' : 'Save'}</button>
      {!isNew && (confirmRemove ? <span className="VdSmall">Remove this item? <button type="button" className="VdLink danger" onClick={remove}>Yes, remove</button> <button type="button" className="VdLink" onClick={() => setConfirmRemove(false)}>No</button></span> : <button type="button" className="VdLink danger" onClick={() => setConfirmRemove(true)}>Remove item</button>)}
    </div>
  </form>
}

function Row({ row, sizes, colors, grid, setGrid }) {
  const cols = sizes.length ? (colors.length ? colors : ['']) : ['']
  return <>
    <b>{row}</b>
    {cols.map(col => { const key = sizes.length ? `${row}|${col}` : `|${row}`; return <input key={key} aria-label={`Stock ${row} ${col}`} inputMode="numeric" value={grid[key] ?? ''} placeholder="0" onChange={e => setGrid(g => ({ ...g, [key]: e.target.value.replace(/\D/g, '') }))} /> })}
  </>
}
