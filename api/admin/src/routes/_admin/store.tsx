import {
  archiveStoreProduct,
  createStoreProduct,
  deleteStoreProduct,
  getStoreOverview,
  updateStoreProduct,
} from '@/apis/endpoints'
import { OrdersTab } from '@/features/store/orders'
import { ComplaintsTab } from '@/features/store/complaints'
import { CustomersTab } from '@/features/store/customers'
import { StoreSettingsForm } from '@/features/store/settings'
import { LoadingState, PageHeader, StatCard } from '@/components/page/page'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { useCloudinary } from '@/hooks/use-cloudinary'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, createFileRoute } from '@tanstack/react-router'
import { Archive, ImagePlus, PackagePlus, Pencil, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'

export const Route = createFileRoute('/_admin/store')({
  validateSearch: (s: Record<string, unknown>): { tab?: Tab } => ({ tab: ['products', 'orders', 'customers', 'complaints', 'settings'].includes(s.tab as string) ? s.tab as any : undefined }),
  component: StoreManager,
})

type Tab = 'products' | 'orders' | 'customers' | 'complaints' | 'settings'

const emptyProduct = {
  name: '', category: 'Apparel', collection: 'ATP ROYALE', description: '', price: '', compareAtPrice: '',
  stock: '', images: [] as string[], sizes: '', colors: [] as Array<{ name: string, stock: string }>,
  // Per-size stock, keyed "size|colour" ("size|" without colours).
  variants: {} as Record<string, string>,
  badge: '', featured: false, active: true,
}


const money = (value:number) => `₦${Number(value || 0).toLocaleString('en-NG')}`
const listToString = (value:unknown) => Array.isArray(value) ? value.join(', ') : String(value || '')
const stringToList = (value:unknown) => String(value || '').split(',').map(item => item.trim()).filter(Boolean)

/** Colours arrive as [{name,stock}]; older products may still be plain strings. */
const readColors = (value:unknown) => Array.isArray(value)
  ? value.map((entry:any) => typeof entry === 'string'
    ? { name: entry, stock: '0' }
    : { name: String(entry?.name || ''), stock: String(entry?.stock ?? 0) })
  : []

function StoreManager() {
  const qc = useQueryClient()
  const { uploadFile } = useCloudinary()
  const [tab, setTab] = useState<Tab>(Route.useSearch().tab || 'products')
  const [editing, setEditing] = useState<any>(null)
  const [form, setForm] = useState<any>(emptyProduct)
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState('')
  const { data = { products: [], orders: [], revenue: 0, paidOrders: 0, settings: null, openComplaints: 0 }, isLoading } = useQuery({ queryKey: ['store-overview'], queryFn: getStoreOverview, refetchInterval: 30_000 })
  const refresh = () => qc.invalidateQueries({ queryKey: ['store-overview'] })
  const close = () => { setEditing(null); setForm(emptyProduct); setError('') }


  const save = useMutation({
    mutationFn: (payload:any) => editing?.new ? createStoreProduct(payload) : updateStoreProduct({ id: editing._id, payload }),
    onSuccess: () => { refresh(); close() },
    onError: (err:any) => setError(err?.response?.data?.message || 'The product could not be saved.'),
  })
  const archive = useMutation({ mutationFn: archiveStoreProduct, onSuccess: () => { refresh(); close() } })
  const remove = useMutation({
    mutationFn: deleteStoreProduct,
    onSuccess: () => { refresh(); close() },
    onError: (err:any) => setError(err?.response?.data?.message || 'The product could not be deleted.'),
  })

  const add = () => { setError(''); setEditing({ new: true }); setForm(emptyProduct); setTab('products') }
  const edit = (product:any) => {
    setError('')
    setEditing(product)
    setForm({
      ...emptyProduct, ...product,
      price: String(product.price), compareAtPrice: String(product.compareAtPrice || ''), stock: String(product.stock),
      sizes: listToString(product.sizes), colors: readColors(product.colors),
      variants: Object.fromEntries((product.variants || []).map((v:any) => [`${v.size}|${v.color || ''}`, String(v.stock ?? 0)])),
    })
  }

  const upload = async (file:File|null, target:'product'|'hero' = 'product') => {
    if (!file) return
    setUploading(true)
    try {
      const url = await uploadFile(file)
      if (!url) return
      if (target === 'product') setForm((old:any) => ({ ...old, images: [...old.images, url] }))
      return url
    } finally { setUploading(false) }
  }

  const setColor = (index:number, field:'name'|'stock', value:string) => setForm((old:any) => ({
    ...old, colors: old.colors.map((color:any, i:number) => i === index ? { ...color, [field]: value } : color),
  }))
  const addColor = () => setForm((old:any) => ({ ...old, colors: [...old.colors, { name: '', stock: '0' }] }))
  const removeColor = (index:number) => setForm((old:any) => ({ ...old, colors: old.colors.filter((_:any, i:number) => i !== index) }))

  // With colourways the total is the sum of them, matching how the server stores it. With
  // sizes, stock is per size (and colour), and colour totals are worked out from that.
  const colorRows = form.colors.filter((color:any) => color.name.trim())
  const sizeList = stringToList(form.sizes)
  const cell = (size:string, color = '') => Number(form.variants[`${size}|${color}`]) || 0
  const sizedColorTotal = (color:string) => sizeList.reduce((sum, size) => sum + cell(size, color), 0)
  const sizedTotal = colorRows.length ? colorRows.reduce((sum:number, c:any) => sum + sizedColorTotal(c.name.trim()), 0) : sizeList.reduce((sum, size) => sum + cell(size), 0)
  const colorTotal = sizeList.length ? sizedTotal : colorRows.reduce((sum:number, color:any) => sum + (Number(color.stock) || 0), 0)
  const setCell = (size:string, color:string, value:string) => setForm((old:any) => ({ ...old, variants: { ...old.variants, [`${size}|${color}`]: value } }))

  const submit = (event:any) => {
    event.preventDefault()
    setError('')
    const names = colorRows.map((color:any) => color.name.trim().toLowerCase())
    if (new Set(names).size !== names.length) return setError('Each colour can only be listed once.')

    const variants = sizeList.length
      ? (colorRows.length ? sizeList.flatMap(size => colorRows.map((c:any) => ({ size, color: c.name.trim(), stock: Math.max(0, cell(size, c.name.trim())) }))) : sizeList.map(size => ({ size, color: '', stock: Math.max(0, cell(size)) })))
      : []
    save.mutate({
      ...form,
      price: Number(form.price),
      compareAtPrice: form.compareAtPrice ? Number(form.compareAtPrice) : undefined,
      stock: sizeList.length || colorRows.length ? colorTotal : Number(form.stock),
      sizes: sizeList,
      colors: colorRows.map((color:any) => ({ name: color.name.trim(), stock: sizeList.length ? sizedColorTotal(color.name.trim()) : Math.max(0, Number(color.stock) || 0) })),
      variants,
    })
  }

  const lowStock = data.products.filter((product:any) => product.active && product.stock <= 5).length

  return <div className="space-y-6">
    <PageHeader title="ATP Royale" description="ATP Royale, the online store: products and stock, orders to pack and ship, and the storefront banner." actions={<><Button onClick={add}><PackagePlus className="h-4 w-4 mr-2" />Add product</Button></>} />

    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
      <StatCard label="Products" value={data.products.length} />
      <StatCard label="Low stock" value={lowStock} hint="5 or fewer left" tone={lowStock ? 'attention' : 'default'} />
      <StatCard label="Paid orders" value={data.paidOrders} />
      <StatCard label="Revenue" value={money(data.revenue)} />
    </div>

    <div className="flex gap-1 border-b overflow-x-auto" role="tablist">
      {([['products', 'Products & stock'], ['orders', 'Orders'], ['customers', 'Customers'], ['complaints', `Problem reports${data.openComplaints ? ` (${data.openComplaints})` : ''}`], ['settings', 'Settings']] as const).map(([value, label]) => <button key={value} role="tab" aria-selected={tab === value} className={`-mb-px border-b-2 px-3 py-2 text-sm whitespace-nowrap ${tab === value ? 'border-foreground font-medium' : 'border-transparent text-muted-foreground hover:text-foreground'}`} onClick={() => setTab(value)}>{label}</button>)}
    </div>

    <Dialog open={Boolean(editing)} onOpenChange={isOpen => { if (!isOpen) close() }}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
        <DialogHeader><DialogTitle>{editing?.new ? 'Add product' : `Edit ${editing?.name || 'product'}`}</DialogTitle></DialogHeader>

        {error && <p className="rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">{error}</p>}

        <form onSubmit={submit} className="grid md:grid-cols-2 gap-4">
          <Field label="Product name"><Input required value={form.name} onChange={event => setForm({ ...form, name: event.target.value })} /></Field>
          <Field label="Category"><Input required placeholder="Apparel, Equipment, Accessories" value={form.category} onChange={event => setForm({ ...form, category: event.target.value })} /></Field>
          <Field label="Collection"><Input value={form.collection} onChange={event => setForm({ ...form, collection: event.target.value })} /></Field>
          <Field label="Badge"><Input placeholder="New drop, Member pick" value={form.badge} onChange={event => setForm({ ...form, badge: event.target.value })} /></Field>
          <Field label="Price (₦)"><Input required min="0" type="number" value={form.price} onChange={event => setForm({ ...form, price: event.target.value })} /></Field>
          <Field label="Compare-at price (₦)"><Input min="0" type="number" value={form.compareAtPrice} onChange={event => setForm({ ...form, compareAtPrice: event.target.value })} /></Field>

          <Field label="Stock count">
            <Input required={!colorRows.length && !sizeList.length} min="0" type="number" disabled={colorRows.length > 0 || sizeList.length > 0}
              value={colorRows.length || sizeList.length ? String(colorTotal) : form.stock}
              onChange={event => setForm({ ...form, stock: event.target.value })} />
            <span className="text-xs text-muted-foreground">{sizeList.length ? 'Added up from the size table below.' : colorRows.length ? 'Added up from the colours below.' : 'Add sizes or colours below to track stock for each.'}</span>
          </Field>
          <Field label="Sizes (comma separated)"><Input placeholder="XS, S, M, L, XL" value={form.sizes} onChange={event => setForm({ ...form, sizes: event.target.value })} /></Field>

          <div className="md:col-span-2 grid gap-3">
            <p className="text-sm font-medium">Colours and stock</p>
            {!form.colors.length && <p className="text-xs text-muted-foreground">No colourways. The single stock count above applies to the whole product.</p>}
            {/* Keyed by position: a name key would remount the input on every keystroke. */}
            {form.colors.map((color:any, index:number) => <div className="grid grid-cols-[1fr_140px_auto] gap-3 items-end border rounded-lg p-3" key={index}>
              <Field label="Colour"><Input placeholder="Royale blue" value={color.name} onChange={event => setColor(index, 'name', event.target.value)} /></Field>
              <Field label="In stock"><Input min="0" type="number" disabled={sizeList.length > 0} value={sizeList.length ? String(sizedColorTotal(color.name.trim())) : color.stock} onChange={event => setColor(index, 'stock', event.target.value)} /></Field>
              <Button type="button" variant="ghost" size="icon" aria-label="Remove colour" onClick={() => removeColor(index)}><Trash2 className="h-4 w-4" /></Button>
            </div>)}
            <div><Button type="button" variant="outline" size="sm" onClick={addColor}><Plus className="h-4 w-4 mr-2" />Add colour</Button></div>
            <p className="text-xs text-muted-foreground">A colour on zero shows in the shop as sold out and cannot be added to a bag.</p>
          </div>

          {sizeList.length > 0 && <div className="md:col-span-2 grid gap-2">
            <p className="text-sm font-medium">Stock for each size{colorRows.length ? ' and colour' : ''}</p>
            {!editing?.new && !(editing?.variants?.length) && <p className="rounded-md border border-amber-500/40 bg-amber-500/10 p-2 text-xs text-amber-800 dark:text-amber-300">This product doesn't have stock per size yet. Fill in the table; until you save, the shop uses the old total.</p>}
            <div className="overflow-x-auto"><table className="text-sm">
              <thead><tr><th className="pr-3 text-left font-medium">Size</th>{(colorRows.length ? colorRows.map((c:any) => c.name.trim()) : ['In stock']).map((name:string) => <th key={name} className="px-2 text-left font-medium">{name}</th>)}</tr></thead>
              <tbody>{sizeList.map(size => <tr key={size}><td className="pr-3 py-1">{size}</td>{(colorRows.length ? colorRows.map((c:any) => c.name.trim()) : ['']).map((color:string) => <td key={color} className="px-2 py-1"><Input aria-label={`Stock for size ${size}${color ? ` in ${color}` : ''}`} className="w-24" min="0" type="number" value={form.variants[`${size}|${color}`] ?? ''} onChange={event => setCell(size, color, event.target.value)} /></td>)}</tr>)}</tbody>
            </table></div>
            <p className="text-xs text-muted-foreground">A size on zero shows as sold out in the shop.</p>
          </div>}

          <label className="grid gap-2 text-sm md:col-span-2">Description<Textarea required value={form.description} onChange={event => setForm({ ...form, description: event.target.value })} /></label>

          <div className="md:col-span-2"><p className="text-sm mb-2">Product images</p><div className="flex gap-3 flex-wrap">{form.images.map((image:string, index:number) => <div className="relative" key={`${image}-${index}`}><img src={image} className="h-24 w-24 object-cover rounded border" /><button type="button" aria-label="Remove image" className="absolute -top-2 -right-2 bg-black text-white rounded-full w-6 h-6" onClick={() => setForm({ ...form, images: form.images.filter((_:string, imageIndex:number) => imageIndex !== index) })}>×</button></div>)}<label className="h-24 w-24 border border-dashed rounded grid place-items-center cursor-pointer"><ImagePlus /><input className="hidden" type="file" accept="image/*" disabled={uploading} onChange={event => upload(event.target.files?.[0] || null)} /></label></div></div>

          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.featured} onChange={event => setForm({ ...form, featured: event.target.checked })} />Featured on landing page</label>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.active} onChange={event => setForm({ ...form, active: event.target.checked })} />Visible in shop</label>

          <div className="md:col-span-2 flex flex-wrap justify-between gap-3 border-t pt-4">
            <div className="flex gap-2">
              {!editing?.new && editing?.active && <Button type="button" variant="outline" disabled={archive.isPending} onClick={() => confirm(`Archive "${editing.name}"? It stays on past orders but is hidden from the shop.`) && archive.mutate(editing._id)}>
                <Archive className="h-4 w-4 mr-2" />Archive
              </Button>}
              {!editing?.new && <Button type="button" variant="ghost" className="text-destructive" disabled={remove.isPending} onClick={() => confirm(`Delete "${editing.name}" permanently? This cannot be undone. Past orders keep their own record of it.`) && remove.mutate(editing._id)}>
                <Trash2 className="h-4 w-4 mr-2" />{remove.isPending ? 'Deleting…' : 'Delete'}
              </Button>}
            </div>
            <Button disabled={save.isPending || uploading}>{save.isPending ? 'Saving…' : 'Save product'}</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>

    {tab === 'settings' && <StoreSettingsForm settings={data.settings} onSaved={refresh} uploadHero={file => upload(file, 'hero')} uploading={uploading} />}

    {isLoading ? <LoadingState text="Loading the store…" /> : tab === 'products' ? <div className="grid gap-3">{data.products.map((product:any) => {
      const colors = readColors(product.colors)
      const soldOut = colors.filter((color:any) => !Number(color.stock))
      return <article className="border rounded-lg p-4 bg-card flex items-center gap-4" key={product._id}>
        {product.images?.[0] ? <img src={product.images[0]} className="w-20 h-20 object-cover rounded" /> : <div className="w-20 h-20 bg-muted grid place-items-center font-bold">ATP</div>}
        <div className="flex-1">
          <div className="flex items-center gap-2 flex-wrap">
            <h3 className="font-semibold">{product.name}</h3>
            {product.featured && <span className="text-xs bg-primary/10 px-2 py-1 rounded">Featured</span>}
            {product.vendor && <span className="text-xs bg-sky-100 text-sky-900 dark:bg-sky-900/40 dark:text-sky-100 px-2 py-1 rounded">From {product.vendor.businessName || 'a vendor'} · they get {money(product.vendorPrice || 0)}</span>}
            {product.vendor && product.review?.status === 'submitted' && <span className="text-xs bg-amber-100 text-amber-900 px-2 py-1 rounded">Waiting for review</span>}
            {product.vendor && product.review?.status === 'rejected' && <span className="text-xs bg-muted px-2 py-1 rounded">Sent back to vendor</span>}
            {product.vendor && product.vendorPaused && <span className="text-xs bg-muted px-2 py-1 rounded">Paused by vendor</span>}
            {!product.active && !product.vendor && <span className="text-xs bg-muted px-2 py-1 rounded">Archived</span>}
          </div>
          <p className="text-sm text-muted-foreground">{product.category} · {money(product.price)}</p>
          <p className={`text-sm font-semibold mt-1 ${product.stock <= 5 ? 'text-orange-600' : ''}`}>{product.stock} in stock</p>
          {colors.length > 0 && <p className="mt-1 flex flex-wrap gap-1.5 text-xs">
            {colors.map((color:any) => <span className={`rounded px-2 py-0.5 ${Number(color.stock) ? 'bg-muted' : 'bg-destructive/10 text-destructive'}`} key={color.name}>
              {color.name} · {Number(color.stock) ? color.stock : 'sold out'}
            </span>)}
          </p>}
          {soldOut.length > 0 && soldOut.length === colors.length && <p className="mt-1 text-xs text-destructive">Every colour is sold out.</p>}
          {product.variants?.length > 0 && (() => { const out = product.variants.filter((v:any) => !v.stock); return out.length ? <p className="mt-1 text-xs text-destructive">Sold out: {out.map((v:any) => `${v.size}${v.color ? ` ${v.color}` : ''}`).join(', ')}</p> : null })()}
        </div>
        {/* A vendor's new item goes on sale only once it's approved with a shop price, in Vendors. */}
        {product.vendor && product.review?.status === 'submitted'
          ? <Button asChild size="sm"><Link to="/vendors" search={{ tab: 'review' } as never}>Review and set price</Link></Button>
          : <Button variant="outline" size="sm" onClick={() => edit(product)}><Pencil className="h-4 w-4 mr-2" />Edit</Button>}
      </article>
    })}</div> : tab === 'orders' ? <OrdersTab orders={data.orders} onChanged={refresh} deadlines={(data as any).vendorDeadlines} /> : tab === 'complaints' ? <ComplaintsTab onChanged={refresh} /> : tab === 'customers' ? <CustomersTab /> : null}
  </div>
}

function Field({ label, children }:{ label:string, children:React.ReactNode }) { return <label className="grid gap-2 text-sm">{label}{children}</label> }
