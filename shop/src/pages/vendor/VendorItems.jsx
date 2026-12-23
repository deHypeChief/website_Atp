import { useEffect, useState } from 'react'
import { Icon } from '@iconify/react'
import { detailInfo, detailsFor, neededFor } from '../../lib/details'
import { vendorApi } from '../../lib/vendorApi'
import { money } from '../../lib/config'
import { Field } from './fields'

const CATEGORIES = ['Rackets', 'Strings', 'Balls', 'Shoes', 'Apparel', 'Bags', 'Accessories', 'Other gear']
// Item types whose back looks different, so a back photo is required (the server checks too).
const BACK_NEEDED = ['Apparel', 'Shoes', 'Bags']
const slotFrom = (url, original, caption) => url ? { url, original: original || '', cutout: Boolean(original) && original !== url, message: '', caption: caption || '' } : null
const CAPTION_MAX = 20

/** A photo's short description: what buyers see under it. 20 characters at most. */
function Caption({ value, onChange, placeholder }) {
  return <label className="VdCaption">
    <input required maxLength={CAPTION_MAX} value={value} placeholder={placeholder} aria-label={`Describe this photo, ${CAPTION_MAX} characters at most`} onChange={e => onChange(e.target.value.slice(0, CAPTION_MAX))} />
    <small aria-hidden="true">{value.length}/{CAPTION_MAX}</small>
  </label>
}

/** One photo, front or back: uploads it and shows it with the background removed (the only kind that can be listed). */
function PhotoSlot({ label, hint, photo, onChange, required, example }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const pick = async event => {
    const file = event.target.files?.[0]; event.target.value = ''
    if (!file) return
    setBusy(true); setError('')
    try { const data = await vendorApi.itemPhoto(file); onChange({ url: data.imageUrl, original: data.originalUrl, cutout: data.cutout, message: data.message || '', caption: photo?.caption || '' }) }
    catch (e) { setError(e.message) }
    finally { setBusy(false) }
  }
  return <div className={`VdSlot${photo?.cutout ? ' Cut' : ''}`}>
    <span className="VdSlotLabel">{label}{required && <b aria-hidden="true">*</b>}</span>
    <label className="VdSlotPic">
      {photo ? <img src={photo.url} alt={`${label} photo`} /> : <span className="VdSlotEmpty"><Icon icon="solar:camera-add-linear" /><small>{hint}</small></span>}
      {busy && <span className="VdSlotBusy"><Icon icon="solar:magic-stick-linear" />Removing the background…</span>}
      <input type="file" accept="image/jpeg,image/png,image/webp,image/heic" capture="environment" hidden onChange={pick} disabled={busy} />
    </label>
    {photo && <Caption value={photo.caption || ''} placeholder={example} onChange={caption => onChange({ ...photo, caption })} />}
    {photo && !busy && <div className="VdSlotTools">
      {photo.cutout ? <span className="VdOk"><Icon icon="solar:magic-stick-linear" />Background removed</span> : <span className="VdSmall">Add this photo again so its background is removed.</span>}
    </div>}
    {error && <p className="VdError">{error}</p>}
  </div>
}

/**
 * The facts shown as icons on the product page. The ones every item of this type needs are
 * listed straight away and must be filled in; more can be added.
 */
function DetailsEditor({ category, details, setDetails }) {
  const [adding, setAdding] = useState(false)
  const needed = neededFor(category)
  const neededKeys = new Set(needed.map(d => d.key))
  const valueOf = key => details.find(d => d.key === key)?.value || ''
  const setNeeded = (key, value) => setDetails(details.some(d => d.key === key) ? details.map(d => d.key === key ? { ...d, value } : d) : [...details, { key, label: '', value }])
  const extras = details.map((d, i) => ({ d, i })).filter(({ d }) => !neededKeys.has(d.key))
  const updateExtra = (i, patch) => setDetails(details.map((d, j) => j === i ? { ...d, ...patch } : d))
  const used = new Set(details.map(d => d.key))
  const more = detailsFor(category).filter(d => d.custom || (!used.has(d.key) && !neededKeys.has(d.key)))
  const input = (info, value, onChange) => info.options
    ? <select required aria-label={info.label} value={value} onChange={e => onChange(e.target.value)}><option value="">Choose</option>{info.options.map(o => <option key={o}>{o}</option>)}</select>
    : <input required aria-label={info.label} value={value} maxLength={60} placeholder={info.example} onChange={e => onChange(e.target.value)} />
  return <div className="VdField VdDetailsBox">
    <span>About the item <small>Buyers see these as icons on the product page.</small></span>
    <div className="VdNeed">{needed.map(info => <label className="VdNeedRow" key={info.key}>
      <Icon icon={info.icon} aria-hidden="true" />
      <b>{info.label}</b>
      {input(info, valueOf(info.key), v => setNeeded(info.key, v))}
    </label>)}</div>
    {extras.length > 0 && <div className="VdNeed">{extras.map(({ d, i }) => { const info = detailInfo(d.key); return <div className="VdNeedRow extra" key={i}>
      <Icon icon={info.icon} aria-hidden="true" />
      {info.custom ? <input required aria-label="What it is" placeholder="What it is" value={d.label} maxLength={30} onChange={e => updateExtra(i, { label: e.target.value })} /> : <b>{info.label}</b>}
      {input(info, d.value, v => updateExtra(i, { value: v }))}
      <button type="button" aria-label={`Remove ${info.custom ? 'this detail' : info.label}`} onClick={() => setDetails(details.filter((_, j) => j !== i))}><Icon icon="solar:close-circle-linear" /></button>
    </div> })}</div>}
    {adding ? <div className="VdDetailAdd">{more.map(d => <button type="button" key={d.key} onClick={() => { setDetails([...details, { key: d.key, label: '', value: '' }]); setAdding(false) }}><Icon icon={d.icon} aria-hidden="true" />{d.label}</button>)}<button type="button" className="VdLink" onClick={() => setAdding(false)}>Close</button></div>
      : <button type="button" className="VdLink VdAddMore" onClick={() => setAdding(true)}><Icon icon="solar:add-circle-linear" aria-hidden="true" />Add another detail</button>}
  </div>
}
const STATE = {
  in_review: ['With ATP for review', 'wait'],
  on_sale: ['On sale', 'ok'],
  changes_needed: ['Changes needed', 'warn'],
  paused: ['Paused by you', 'off'],
  hidden: ['Not on sale', 'off'],
}
const list = text => [...new Set(String(text).split(',').map(s => s.trim()).filter(Boolean))]
// "One size" means the item has no sizes to choose from.
const sizeList = text => { const sizes = list(text); return sizes.length === 1 && /^one ?size$/i.test(sizes[0]) ? [] : sizes }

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
    vendorPrice: item.vendorPrice || '', stock: item.stock ?? 1,
    front: slotFrom(item.images?.[0], item.photoOriginals?.[0], item.imageCaptions?.[0]), back: slotFrom(item.images?.[1], item.photoOriginals?.[1], item.imageCaptions?.[1]),
    extras: (item.images || []).slice(2).map((url, i) => ({ url, caption: item.imageCaptions?.[i + 2] || '' })), details: item.details || [],
    sizesText: (item.sizes || []).join(', '), colorsText: (item.colors || []).map(c => c.name).join(', '),
  })
  const [grid, setGrid] = useState(initialGrid)
  const [state, setState] = useState({ busy: false, uploading: false, error: '' })
  const [confirmRemove, setConfirmRemove] = useState(false)
  const sizes = sizeList(form.sizesText), colors = list(form.colorsText)
  const set = key => e => setForm({ ...form, [key]: e.target.value })

  const upload = async event => {
    const files = [...event.target.files].slice(0, 4 - form.extras.length)
    event.target.value = ''
    if (!files.length) return
    setState(s => ({ ...s, uploading: true, error: '' }))
    try {
      const urls = []
      // Extra photos get their background removed too.
      for (const file of files) urls.push((await vendorApi.itemPhoto(file)).imageUrl)
      setForm(f => ({ ...f, extras: [...f.extras, ...urls.map(url => ({ url, caption: '' }))] }))
      setState(s => ({ ...s, uploading: false }))
    } catch (e) { setState(s => ({ ...s, uploading: false, error: e.message })) }
  }
  const save = async event => {
    event.preventDefault(); setState(s => ({ ...s, busy: true, error: '' }))
    if (!form.front) { setState(s => ({ ...s, busy: false, error: 'Add a photo of the front' })); return }
    if (BACK_NEEDED.includes(form.category) && !form.back) { setState(s => ({ ...s, busy: false, error: 'Add a photo of the back' })); return }
    const photos = [form.front, form.back, ...form.extras].filter(p => p?.url)
    if (photos.some(p => !String(p.caption || '').trim())) { setState(s => ({ ...s, busy: false, error: `Describe each photo in a few words (${CAPTION_MAX} characters at most)` })); return }
    const images = photos.map(p => p.url)
    const imageCaptions = photos.map(p => p.caption.trim())
    const photoOriginals = [form.front.original || '', form.back?.original || '']
    const cutout = Boolean(form.front.cutout && (!form.back || form.back.cutout))
    const missing = neededFor(form.category).filter(info => !form.details.some(d => d.key === info.key && d.value.trim())).map(info => info.label)
    if (missing.length) { setState(s => ({ ...s, busy: false, error: `Fill in: ${missing.join(', ')}` })); return }
    if (!list(form.sizesText).length) { setState(s => ({ ...s, busy: false, error: 'Add the sizes, or write "One size"' })); return }
    if (!colors.length) { setState(s => ({ ...s, busy: false, error: 'Add the colours' })); return }
    const stock = stockFields(sizes, colors, grid, form.stock)
    const total = stock.variants?.length ? stock.variants.reduce((n, v) => n + v.stock, 0) : stock.colors?.length ? stock.colors.reduce((n, c) => n + c.stock, 0) : stock.stock
    if (!total) { setState(s => ({ ...s, busy: false, error: 'Enter how many you have' })); return }
    const details = form.details.filter(d => d.value.trim() && (d.key !== 'other' || d.label.trim()))
    const body = { name: form.name, category: form.category, description: form.description, vendorPrice: Number(form.vendorPrice), images, imageCaptions, photoOriginals, cutout, details, ...stock }
    try { const data = isNew ? await vendorApi.createProduct(body) : await vendorApi.updateProduct(item._id, body); onDone(data.message) }
    catch (e) { setState(s => ({ ...s, busy: false, error: e.message })) }
  }
  const remove = async () => { try { onDone((await vendorApi.removeProduct(item._id)).message) } catch (e) { setState(s => ({ ...s, error: e.message })) } }

  return <form className="VdCard VdForm" onSubmit={save}>
    <div className="VdHead"><h1 className="VdTitle">{isNew ? 'List an item' : 'Edit item'}</h1><button type="button" className="VdLink" onClick={() => onDone()}>Cancel</button></div>
    {!isNew && <p className="VdNote">Changing only the stock keeps the item on sale. Changing anything else sends it back to ATP for review, and it's off sale until then.</p>}
    <div className="VdGrid2">
      <Field label="Item name" wide><input required value={form.name} onChange={set('name')} placeholder="e.g. Wilson Pro Staff 97 racket" /></Field>
      <Field label="Type"><select value={form.category} onChange={set('category')}>{CATEGORIES.map(c => <option key={c}>{c}</option>)}</select></Field>
      <Field label="Your price per item (₦)" hint="What ATP pays you for each one sold, including bringing it to ATP."><input required inputMode="numeric" value={form.vendorPrice} onChange={e => setForm({ ...form, vendorPrice: e.target.value.replace(/\D/g, '') })} /></Field>
      <Field label="Description" wide><textarea required minLength={10} value={form.description} onChange={set('description')} placeholder="New or used, condition, size or weight, what's included" /></Field>
    </div>
    <div className="VdField"><span>Photos</span>
      <p className="VdTip"><Icon icon="solar:camera-linear" aria-hidden="true" />Lay the item flat on a plain surface in good light, and fill the frame. The background is removed for you. Give each photo a short description, {CAPTION_MAX} characters at most.</p>
      <div className="VdSlots">
        <PhotoSlot label="Front" hint="Photo of the front" example="e.g. Front view" required photo={form.front} onChange={front => setForm(f => ({ ...f, front }))} />
        <PhotoSlot label="Back" hint="Photo of the back" example="e.g. Back with logo" required={BACK_NEEDED.includes(form.category)} photo={form.back} onChange={back => setForm(f => ({ ...f, back }))} />
      </div>
      <div className="VdPhotos">
        {form.extras.map((extra, i) => <div className="VdExtra" key={extra.url}>
          <figure><img src={extra.url} alt="" /><button type="button" aria-label="Remove photo" onClick={() => setForm(f => ({ ...f, extras: f.extras.filter(x => x.url !== extra.url) }))}><Icon icon="solar:close-circle-bold" /></button></figure>
          <Caption value={extra.caption} placeholder="e.g. Close-up" onChange={caption => setForm(f => ({ ...f, extras: f.extras.map((x, j) => j === i ? { ...x, caption } : x) }))} />
        </div>)}
        {form.extras.length < 4 && <label className="VdAddPhoto"><Icon icon={state.uploading ? 'solar:refresh-linear' : 'solar:gallery-add-linear'} /><span>{state.uploading ? 'Removing backgrounds…' : 'More photos (optional)'}</span><input type="file" accept="image/jpeg,image/png,image/webp" multiple hidden onChange={upload} disabled={state.uploading} /></label>}
      </div>
    </div>
    <DetailsEditor category={form.category} details={form.details} setDetails={details => setForm(f => ({ ...f, details }))} />
    <div className="VdGrid2">
      <Field label="Sizes" hint={'Separate them with commas. Write "One size" if it only comes in one.'}><input required value={form.sizesText} onChange={set('sizesText')} placeholder="e.g. 40, 41, 42 or S, M, L" /></Field>
      <Field label="Colours" hint="Separate them with commas"><input required value={form.colorsText} onChange={set('colorsText')} placeholder="e.g. White, Black" /></Field>
    </div>
    <div className="VdField"><span>How many do you have?</span>
      {!sizes.length && !colors.length ? <input className="VdStockOne" aria-label="How many do you have?" inputMode="numeric" value={form.stock} onChange={e => setForm({ ...form, stock: e.target.value.replace(/\D/g, '') })} />
        : <div className="VdStockGrid" style={{ gridTemplateColumns: `auto repeat(${sizes.length && colors.length ? colors.length : 1}, minmax(70px, 1fr))` }}>
          <span />{(sizes.length ? (colors.length ? colors : ['In stock']) : ['In stock']).map(c => <b key={c}>{c}</b>)}
          {(sizes.length ? sizes : colors).map(row => <Row key={row} row={row} sizes={sizes} colors={colors} grid={grid} setGrid={setGrid} />)}
        </div>}
    </div>
    {state.error && <p className="VdError">{state.error}</p>}
    <div className="VdHead VdFormEnd">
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
