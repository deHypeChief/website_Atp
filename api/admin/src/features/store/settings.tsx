import { useEffect, useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { updateStoreSettings } from '@/apis/endpoints'

/**
 * Store settings: delivery prices (checkout offers only options with a price), help
 * contacts and returns wording, and the storefront campaign. Delivery prices need the
 * Finance or Owner role.
 */
const defaults: any = {
  name: 'ATP ROYALE', announcement: '', heroEyebrow: 'ATP ROYALE / Collection 01', heroTitle: 'Dress for the next point.',
  heroSubtitle: 'Court-built essentials and club pieces for the way you play, train and move.', heroImage: '', primaryCta: 'Shop the collection', secondaryCta: 'Explore court gear',
  deliveryNote: 'Abuja delivery in 1–2 working days. Nationwide delivery in 3–5 working days.',
  returnsNote: "Something wrong with your order? Make a return claim from your orders page with photos. Every claim is processed within 30 days, and we then take the right action: we collect the item and replace it, take it back, or refund you. We don't take returns for a change of mind.",
  problemReportDays: 30, homeCategories: 4, homePerCategory: 3,
  abujaDeliveryFee: '', nationwideDeliveryFee: '', freeAbujaDeliveryOver: '', collectionEnabled: false, collectionNote: '', supportPhone: '', supportEmail: '',
  deliveryZones: [] as Zone[], vendorInactiveDays: 90,
}
type Zone = { state: string, city: string, fee: string, note: string }
const STATES = ['FCT (Abuja)', 'Abia', 'Adamawa', 'Akwa Ibom', 'Anambra', 'Bauchi', 'Bayelsa', 'Benue', 'Borno', 'Cross River', 'Delta', 'Ebonyi', 'Edo', 'Ekiti', 'Enugu', 'Gombe', 'Imo', 'Jigawa', 'Kaduna', 'Kano', 'Katsina', 'Kebbi', 'Kogi', 'Kwara', 'Lagos', 'Nasarawa', 'Niger', 'Ogun', 'Ondo', 'Osun', 'Oyo', 'Plateau', 'Rivers', 'Sokoto', 'Taraba', 'Yobe', 'Zamfara']
const asText = (v: any) => v === null || v === undefined ? '' : String(v)
const errorText = (e: any) => e?.response?.data?.message || 'The settings could not be saved.'

export function StoreSettingsForm({ settings, onSaved, uploadHero, uploading }: { settings: any, onSaved: () => void, uploadHero: (f: File | null) => Promise<string | void>, uploading: boolean }) {
  const [form, setForm] = useState<any>(defaults)
  const [msg, setMsg] = useState<{ ok: boolean, text: string } | null>(null)
  useEffect(() => {
    const s = { ...defaults, ...(settings || {}) }
    // The older single Abuja price becomes the FCT's row in the list.
    const zones: Zone[] = (s.deliveryZones || []).map((z: any) => ({ state: z.state, city: z.city || '', fee: asText(z.fee), note: z.note || '' }))
    if (s.abujaDeliveryFee != null && s.abujaDeliveryFee !== '' && !zones.some(z => z.state === 'FCT (Abuja)' && !z.city)) zones.unshift({ state: 'FCT (Abuja)', city: '', fee: asText(s.abujaDeliveryFee), note: '' })
    setForm({ ...s, deliveryZones: zones, nationwideDeliveryFee: asText(s.nationwideDeliveryFee), freeAbujaDeliveryOver: asText(s.freeAbujaDeliveryOver) })
  }, [settings])
  const save = useMutation({ mutationFn: updateStoreSettings, onSuccess: () => { setMsg({ ok: true, text: 'Saved.' }); onSaved() }, onError: e => setMsg({ ok: false, text: errorText(e) }) })
  const set = (k: string) => (e: any) => setForm({ ...form, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value })
  const noDelivery = !form.deliveryZones.length && form.nationwideDeliveryFee === '' && !form.collectionEnabled
  const setZone = (i: number, k: keyof Zone, v: string) => setForm({ ...form, deliveryZones: form.deliveryZones.map((z: Zone, n: number) => n === i ? { ...z, [k]: v } : z) })
  const addZone = () => setForm({ ...form, deliveryZones: [...form.deliveryZones, { state: '', city: '', fee: '', note: '' }] })
  const removeZone = (i: number) => setForm({ ...form, deliveryZones: form.deliveryZones.filter((_: Zone, n: number) => n !== i) })
  const payload = () => { const { abujaDeliveryFee, ...rest } = form; void abujaDeliveryFee; return { ...rest, deliveryZones: form.deliveryZones.filter((z: Zone) => z.state && z.fee !== '').map((z: Zone) => ({ ...z, fee: Number(z.fee) })) } }
  const field = (label: string, k: string, extra: any = {}) => <label className="grid gap-1.5 text-sm">{label}<Input value={form[k]} onChange={set(k)} {...extra} /></label>
  return <form className="space-y-6" onSubmit={e => { e.preventDefault(); setMsg(null); save.mutate(payload()) }}>
    <section className="grid gap-4 rounded-lg border bg-card p-5 md:grid-cols-2">
      <div className="md:col-span-2"><h2 className="text-lg font-semibold">Delivery and collection</h2><p className="text-sm text-muted-foreground">Buyers pick their state, and their city if it has its own price, and see the fee before they pay. A city's price beats its state's, and a state's beats "anywhere else". A place with no price isn't delivered to.</p></div>
      {noDelivery && <p role="alert" className="md:col-span-2 rounded-md border border-amber-500/40 bg-amber-500/10 p-3 text-sm text-amber-800 dark:text-amber-300">No delivery option is set, so buyers can't check out. Add at least one price, or turn on collection.</p>}
      <div className="md:col-span-2 space-y-2">
        <p className="text-sm font-medium">Prices by place</p>
        {form.deliveryZones.length > 0 && <div className="hidden grid-cols-[1.2fr_1fr_0.7fr_1fr_auto] gap-2 text-xs text-muted-foreground md:grid"><span>State</span><span>City or town (empty: whole state)</span><span>Price (₦)</span><span>Delivery time (optional)</span><span /></div>}
        {form.deliveryZones.map((z: Zone, i: number) => <div key={i} className="grid gap-2 md:grid-cols-[1.2fr_1fr_0.7fr_1fr_auto]">
          <select aria-label="State" className="rounded-md border bg-background px-3 py-2 text-sm" value={z.state} onChange={e => setZone(i, 'state', e.target.value)}><option value="">Choose a state</option>{STATES.map(st => <option key={st}>{st}</option>)}</select>
          <Input aria-label="City or town" placeholder="Whole state" value={z.city} onChange={e => setZone(i, 'city', e.target.value)} />
          <Input aria-label="Price" type="number" min={0} step={1} value={z.fee} onChange={e => setZone(i, 'fee', e.target.value)} />
          <Input aria-label="Delivery time" placeholder="e.g. 2–3 working days" value={z.note} onChange={e => setZone(i, 'note', e.target.value)} />
          <Button type="button" variant="ghost" onClick={() => removeZone(i)}>Remove</Button>
        </div>)}
        <Button type="button" variant="outline" size="sm" onClick={addZone}>Add a place</Button>
      </div>
      {field('Anywhere else in Nigeria (₦)', 'nationwideDeliveryFee', { type: 'number', min: 0, step: 1, placeholder: 'Not delivered' })}
      {field('Free Abuja delivery on orders over (₦)', 'freeAbujaDeliveryOver', { type: 'number', min: 0, step: 1, placeholder: 'No free delivery' })}
      <div className="grid gap-1.5 text-sm"><label className="flex items-center gap-2"><input type="checkbox" checked={form.collectionEnabled} onChange={set('collectionEnabled')} />Buyers can collect from ATP for free</label><Input placeholder="Where and when, e.g. ATP desk, Wuse courts, weekdays 4–7pm" value={form.collectionNote} onChange={set('collectionNote')} disabled={!form.collectionEnabled} /></div>
      <p className="md:col-span-2 text-xs text-muted-foreground">Changing delivery prices needs the Finance or Owner role.</p>
    </section>
    <section className="grid gap-4 rounded-lg border bg-card p-5 md:grid-cols-2">
      <div className="md:col-span-2"><h2 className="text-lg font-semibold">Help and returns</h2><p className="text-sm text-muted-foreground">Shown in the shop, so buyers know who to contact and what their rights are.</p></div>
      {field('Support phone or WhatsApp', 'supportPhone', { placeholder: '0803 000 0000' })}
      {field('Support email', 'supportEmail', { type: 'email', placeholder: 'shop@atpinternational.org' })}
      <label className="grid gap-1.5 text-sm">Days to report a faulty item<Input type="number" min={1} max={365} step={1} value={form.problemReportDays} onChange={set('problemReportDays')} /><span className="text-xs text-muted-foreground">Counted from delivery. The draft consumer rules say 30 days; shorten it only if the lawyer confirms it's allowed.</span></label>
      <label className="grid gap-1.5 text-sm">Pause vendors inactive for (days)<Input type="number" min={14} max={730} step={1} value={form.vendorInactiveDays} onChange={set('vendorInactiveDays')} /><span className="text-xs text-muted-foreground">No sign-in or stock update for this long pauses a vendor and takes their items off sale. They're warned a week before.</span></label>
      <label className="grid gap-1.5 text-sm md:col-span-2">Returns note<Textarea value={form.returnsNote} onChange={set('returnsNote')} /><span className="text-xs text-muted-foreground">Shown on the Help page. Buyers make a return claim from their orders page; each claim is processed within 30 days and ends in a return, replacement or refund.</span></label>
      <label className="grid gap-1.5 text-sm md:col-span-2">Delivery note<Textarea value={form.deliveryNote} onChange={set('deliveryNote')} /></label>
    </section>
    <section className="grid gap-4 rounded-lg border bg-card p-5 md:grid-cols-2">
      <div className="md:col-span-2"><h2 className="text-lg font-semibold">Storefront</h2><p className="text-sm text-muted-foreground">The ATP ROYALE landing page.</p></div>
      {field('Store name', 'name')}
      {field('Announcement bar', 'announcement', { placeholder: 'Leave empty to hide' })}
      {field('Hero eyebrow', 'heroEyebrow')}
      {field('Hero title', 'heroTitle')}
      <label className="grid gap-1.5 text-sm md:col-span-2">Hero description<Textarea value={form.heroSubtitle} onChange={set('heroSubtitle')} /></label>
      {field('Primary button', 'primaryCta')}
      {field('Secondary button', 'secondaryCta')}
      <div className="md:col-span-2 grid gap-4 rounded-md border p-4 md:grid-cols-2">
        <div className="md:col-span-2"><p className="text-sm font-medium">Products on the landing page</p><p className="text-xs text-muted-foreground">The landing page shows products in rows by category (Apparel, Equipment, Accessories). Featured products come first in their row, then the newest. Each row links to the rest of its category.</p></div>
        <label className="grid gap-1.5 text-sm">Categories to show<Input type="number" min={1} max={6} step={1} value={form.homeCategories} onChange={set('homeCategories')} /><span className="text-xs text-muted-foreground">1 to 6. The categories with the most items are shown first.</span></label>
        <label className="grid gap-1.5 text-sm">Items in each category<Input type="number" min={1} max={8} step={1} value={form.homePerCategory} onChange={set('homePerCategory')} /><span className="text-xs text-muted-foreground">1 to 8. At most {Number(form.homeCategories) * Number(form.homePerCategory) || 0} products on the landing page.</span></label>
      </div>
      <div className="md:col-span-2"><p className="mb-2 text-sm">Hero image</p><div className="flex items-center gap-4">{form.heroImage && <img src={form.heroImage} className="h-28 w-44 rounded border object-cover" alt="" />}<label className="grid h-28 w-44 cursor-pointer place-items-center rounded border border-dashed text-sm">{uploading ? 'Uploading…' : 'Upload image'}<input className="sr-only" type="file" accept="image/*" onChange={async e => { const url = await uploadHero(e.target.files?.[0] || null); if (url) setForm((f: any) => ({ ...f, heroImage: url })) }} /></label></div></div>
    </section>
    <div className="flex items-center justify-end gap-3">{msg && <span role="status" className={`text-sm ${msg.ok ? 'text-[#4d7a00] dark:text-[#a6e22e]' : 'text-destructive'}`}>{msg.text}</span>}<Button disabled={save.isPending || uploading}>{save.isPending ? 'Saving…' : 'Save settings'}</Button></div>
  </form>
}
