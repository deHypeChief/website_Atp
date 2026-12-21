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
  returnsNote: "Faulty or not as described? Report it from your orders page and we'll collect it and send you a replacement. We don't take returns for a change of mind.",
  problemReportDays: 30,
  abujaDeliveryFee: '', nationwideDeliveryFee: '', freeAbujaDeliveryOver: '', collectionEnabled: false, collectionNote: '', supportPhone: '', supportEmail: '',
}
const asText = (v: any) => v === null || v === undefined ? '' : String(v)
const errorText = (e: any) => e?.response?.data?.message || 'The settings could not be saved.'

export function StoreSettingsForm({ settings, onSaved, uploadHero, uploading }: { settings: any, onSaved: () => void, uploadHero: (f: File | null) => Promise<string | void>, uploading: boolean }) {
  const [form, setForm] = useState<any>(defaults)
  const [msg, setMsg] = useState<{ ok: boolean, text: string } | null>(null)
  useEffect(() => {
    const s = { ...defaults, ...(settings || {}) }
    setForm({ ...s, abujaDeliveryFee: asText(s.abujaDeliveryFee), nationwideDeliveryFee: asText(s.nationwideDeliveryFee), freeAbujaDeliveryOver: asText(s.freeAbujaDeliveryOver) })
  }, [settings])
  const save = useMutation({ mutationFn: updateStoreSettings, onSuccess: () => { setMsg({ ok: true, text: 'Saved.' }); onSaved() }, onError: e => setMsg({ ok: false, text: errorText(e) }) })
  const set = (k: string) => (e: any) => setForm({ ...form, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value })
  const noDelivery = form.abujaDeliveryFee === '' && form.nationwideDeliveryFee === '' && !form.collectionEnabled
  const field = (label: string, k: string, extra: any = {}) => <label className="grid gap-1.5 text-sm">{label}<Input value={form[k]} onChange={set(k)} {...extra} /></label>
  return <form className="space-y-6" onSubmit={e => { e.preventDefault(); setMsg(null); save.mutate(form) }}>
    <section className="grid gap-4 rounded-lg border bg-card p-5 md:grid-cols-2">
      <div className="md:col-span-2"><h2 className="text-lg font-semibold">Delivery and collection</h2><p className="text-sm text-muted-foreground">Buyers see the fee before they pay. Leave a price empty to stop offering that option.</p></div>
      {noDelivery && <p role="alert" className="md:col-span-2 rounded-md border border-amber-500/40 bg-amber-500/10 p-3 text-sm text-amber-800 dark:text-amber-300">No delivery option is set, so buyers can't check out. Add at least one price, or turn on collection.</p>}
      {field('Delivery in Abuja (₦)', 'abujaDeliveryFee', { type: 'number', min: 0, step: 1, placeholder: 'Not offered' })}
      {field('Delivery outside Abuja (₦)', 'nationwideDeliveryFee', { type: 'number', min: 0, step: 1, placeholder: 'Not offered' })}
      {field('Free Abuja delivery on orders over (₦)', 'freeAbujaDeliveryOver', { type: 'number', min: 0, step: 1, placeholder: 'No free delivery' })}
      <div className="grid gap-1.5 text-sm"><label className="flex items-center gap-2"><input type="checkbox" checked={form.collectionEnabled} onChange={set('collectionEnabled')} />Buyers can collect from ATP for free</label><Input placeholder="Where and when, e.g. ATP desk, Wuse courts, weekdays 4–7pm" value={form.collectionNote} onChange={set('collectionNote')} disabled={!form.collectionEnabled} /></div>
      <p className="md:col-span-2 text-xs text-muted-foreground">Changing delivery prices needs the Finance or Owner role.</p>
    </section>
    <section className="grid gap-4 rounded-lg border bg-card p-5 md:grid-cols-2">
      <div className="md:col-span-2"><h2 className="text-lg font-semibold">Help and returns</h2><p className="text-sm text-muted-foreground">Shown in the shop, so buyers know who to contact and what their rights are.</p></div>
      {field('Support phone or WhatsApp', 'supportPhone', { placeholder: '0803 000 0000' })}
      {field('Support email', 'supportEmail', { type: 'email', placeholder: 'shop@atpinternational.org' })}
      <label className="grid gap-1.5 text-sm">Days to report a faulty item<Input type="number" min={1} max={365} step={1} value={form.problemReportDays} onChange={set('problemReportDays')} /><span className="text-xs text-muted-foreground">Counted from delivery. The draft consumer rules say 30 days; shorten it only if the lawyer confirms it's allowed.</span></label>
      <label className="grid gap-1.5 text-sm md:col-span-2">Returns note<Textarea value={form.returnsNote} onChange={set('returnsNote')} /><span className="text-xs text-muted-foreground">Faulty items are collected and replaced. The lawyer is checking whether a refund can be refused when a replacement isn't possible.</span></label>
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
      <div className="md:col-span-2"><p className="mb-2 text-sm">Hero image</p><div className="flex items-center gap-4">{form.heroImage && <img src={form.heroImage} className="h-28 w-44 rounded border object-cover" alt="" />}<label className="grid h-28 w-44 cursor-pointer place-items-center rounded border border-dashed text-sm">{uploading ? 'Uploading…' : 'Upload image'}<input className="sr-only" type="file" accept="image/*" onChange={async e => { const url = await uploadHero(e.target.files?.[0] || null); if (url) setForm((f: any) => ({ ...f, heroImage: url })) }} /></label></div></div>
    </section>
    <div className="flex items-center justify-end gap-3">{msg && <span role="status" className={`text-sm ${msg.ok ? 'text-[#4d7a00] dark:text-[#a6e22e]' : 'text-destructive'}`}>{msg.text}</span>}<Button disabled={save.isPending || uploading}>{save.isPending ? 'Saving…' : 'Save settings'}</Button></div>
  </form>
}
