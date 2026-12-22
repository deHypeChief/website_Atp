import { createFileRoute } from '@tanstack/react-router'
import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { EmptyState, ErrorState, LoadingState, PageHeader } from '@/components/page/page'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { cancelVendorInvite, confirmVendorBank, createVendorInvite, getVendorInvites, getVendorListings, getVendorPayouts, getVendors, recordVendorPayout, reviewVendorListing, setVendorStatus } from '@/apis/endpoints'
import { useMySecurity } from '@/features/settings/security'

type Tab = 'vendors' | 'review' | 'payouts'
export const Route = createFileRoute('/_admin/vendors')({
  validateSearch: (s: Record<string, unknown>): { tab?: Tab } => ({ tab: ['vendors', 'review', 'payouts'].includes(s.tab as string) ? s.tab as Tab : undefined }),
  component: () => <VendorsPage />,
})

const money = (n: number) => `${n < 0 ? '−' : ''}₦${Math.abs(Math.round(n || 0)).toLocaleString('en-NG')}`
const day = (d?: string) => d ? new Date(d).toLocaleDateString('en-NG', { day: 'numeric', month: 'short', year: 'numeric' }) : ''
const errorText = (e: any) => e?.response?.data?.message || 'Something went wrong. Try again.'
const STATUS: Record<string, string> = { pending: 'Applied', approved: 'Approved', suspended: 'Paused', rejected: 'Declined' }
const chip = 'rounded px-2 py-0.5 text-xs'

/**
 * Vendors supply stock; ATP sells it under its own name. Vendors keep the stock and send it
 * to the buyer. ATP reviews each item and sets the shop price, and pays vendors by bank
 * transfer outside the app, recording each transfer here.
 */
function VendorsPage() {
  const [tab, setTab] = useState<Tab>(Route.useSearch().tab || 'vendors')
  const role = useMySecurity().data?.role
  const finance = role === 'owner' || role === 'finance'
  const tabs: Array<[Tab, string]> = [['vendors', 'Vendors'], ['review', 'Items to review'], ...(finance ? [['payouts', 'Payouts']] as Array<[Tab, string]> : [])]
  return <div className="space-y-6">
    <PageHeader title="Vendors" description="Businesses that supply items to ATP Royale. They keep their stock until it sells, then bring each sold item to ATP within 2 days. ATP sets the shop price, checks every item, ships it to the buyer and pays the vendor once it passes." />
    <div className="flex gap-1 overflow-x-auto border-b" role="tablist">
      {tabs.map(([value, label]) => <button key={value} role="tab" aria-selected={tab === value} className={`-mb-px whitespace-nowrap border-b-2 px-3 py-2 text-sm ${tab === value ? 'border-foreground font-medium' : 'border-transparent text-muted-foreground hover:text-foreground'}`} onClick={() => setTab(value)}>{label}</button>)}
    </div>
    {tab === 'vendors' && role === 'owner' && <InvitesPanel />}
    {tab === 'vendors' && <VendorsTab role={role} />}
    {tab === 'review' && <ReviewTab finance={finance} />}
    {tab === 'payouts' && finance && <PayoutsTab />}
    <p className="text-sm text-muted-foreground">Vendor accounts are by invitation: an Owner makes a single-use link above and sends it to the business. New applications, items to review and payouts due also show on Today.</p>
  </div>
}

/** Owner only: single-use links that let one business apply. The link is shown once, when it's made. */
function InvitesPanel() {
  const qc = useQueryClient()
  const q = useQuery({ queryKey: ['vendor-invites'], queryFn: getVendorInvites })
  const [label, setLabel] = useState('')
  const [made, setMade] = useState<{ link: string, label: string } | null>(null)
  const [copied, setCopied] = useState(false)
  const create = useMutation({ mutationFn: createVendorInvite, onSuccess: data => { setMade({ link: data.link, label }); setLabel(''); setCopied(false); qc.invalidateQueries({ queryKey: ['vendor-invites'] }) } })
  const cancel = useMutation({ mutationFn: cancelVendorInvite, onSuccess: () => qc.invalidateQueries({ queryKey: ['vendor-invites'] }) })
  const open = (q.data || []).filter((i: any) => i.open)
  return <section className="space-y-3 rounded-lg border bg-card p-4">
    <div>
      <h2 className="font-medium">Invite a vendor</h2>
      <p className="text-sm text-muted-foreground">Makes a link that works once, for 7 days. Send it to the business by WhatsApp or email.</p>
    </div>
    <form className="flex flex-wrap gap-2" onSubmit={e => { e.preventDefault(); create.mutate({ label: label.trim(), days: 7 }) }}>
      <Input className="max-w-xs" value={label} onChange={e => setLabel(e.target.value)} placeholder="Who it's for, e.g. Debit Clothing" aria-label="Who the invite is for" />
      <Button type="submit" disabled={create.isPending}>{create.isPending ? 'Making…' : 'Make invite link'}</Button>
    </form>
    {create.isError && <p className="text-sm text-red-600">{(create.error as any)?.response?.data?.message || 'The link could not be made.'}</p>}
    {made && <div className="space-y-2 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950 dark:bg-amber-950/30 dark:text-amber-100">
      <p className="font-medium">Copy this link now{made.label ? ` for ${made.label}` : ''}. It won't be shown again.</p>
      <div className="flex flex-wrap items-center gap-2"><code className="break-all rounded bg-background px-2 py-1 text-xs text-foreground">{made.link}</code>
        <Button type="button" size="sm" variant="outline" onClick={() => { navigator.clipboard?.writeText(made.link).then(() => setCopied(true)).catch(() => setCopied(false)) }}>{copied ? 'Copied' : 'Copy'}</Button></div>
    </div>}
    {!!open.length && <ul className="divide-y rounded-md border text-sm">{open.map((i: any) => <li key={i._id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
      <span>{i.label || 'Unnamed invite'} <span className="text-muted-foreground">· made by {i.createdBy || 'an admin'} · works until {new Date(i.expiresAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}</span></span>
      <Button type="button" size="sm" variant="ghost" disabled={cancel.isPending} onClick={() => cancel.mutate(i._id)}>Cancel</Button>
    </li>)}</ul>}
  </section>
}

function VendorsTab({ role }: { role?: string }) {
  const qc = useQueryClient()
  const q = useQuery({ queryKey: ['vendors'], queryFn: getVendors })
  const [openId, setOpenId] = useState<string | null>(null)
  if (q.isLoading) return <LoadingState text="Loading vendors…" />
  if (q.isError) return <ErrorState error={q.error} retry={() => q.refetch()} />
  const list = q.data || []
  const open = list.find(v => v._id === openId)
  return <div className="space-y-2">
    {!list.length ? <EmptyState title="No vendors yet." text="When a business applies with an invite link, it appears here for you to approve." />
      : list.map(v => <button key={v._id} onClick={() => setOpenId(v._id)} className="grid w-full gap-1 rounded-lg border bg-card p-4 text-left hover:bg-muted/40 md:grid-cols-[1fr_auto] md:items-center">
        <span>
          <span className="flex flex-wrap items-center gap-2"><strong>{v.businessName}</strong><span className={`${chip} ${v.status === 'pending' ? 'bg-amber-100 text-amber-900' : v.status === 'approved' ? 'bg-[#e3f5d0] text-[#2f5a07]' : 'bg-muted'}`}>{STATUS[v.status]}</span>{v.bankNeedsCheck && <span className={`${chip} bg-amber-100 text-amber-900`}>Bank details to confirm</span>}</span>
          <span className="mt-1 block text-sm text-muted-foreground">{v.contactName} · {v.phone} · {v.city || 'City not given'}</span>
        </span>
        <span className="text-sm text-muted-foreground">{v.liveItems} on sale{v.inReview ? ` · ${v.inReview} to review` : ''}{v.owed ? ` · ${money(v.owed)} pending payment` : ''}</span>
      </button>)}
    <VendorSheet vendor={open} role={role} onClose={() => setOpenId(null)} onChanged={() => qc.invalidateQueries({ queryKey: ['vendors'] })} />
  </div>
}

function VendorSheet({ vendor, role, onClose, onChanged }: { vendor: any, role?: string, onClose: () => void, onChanged: () => void }) {
  const [note, setNote] = useState('')
  const [msg, setMsg] = useState<{ ok: boolean, text: string } | null>(null)
  const status = useMutation({ mutationFn: setVendorStatus, onSuccess: d => { setMsg({ ok: true, text: d.message }); setNote(''); onChanged() }, onError: e => setMsg({ ok: false, text: errorText(e) }) })
  const bank = useMutation({ mutationFn: confirmVendorBank, onSuccess: d => { setMsg({ ok: true, text: d.message }); onChanged() }, onError: e => setMsg({ ok: false, text: errorText(e) }) })
  const owner = !role || role === 'owner'
  return <Sheet open={!!vendor} onOpenChange={o => { if (!o) { onClose(); setMsg(null); setNote('') } }}>
    <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
      {vendor && <>
        <SheetHeader><SheetTitle>{vendor.businessName}</SheetTitle><SheetDescription>{STATUS[vendor.status]}{vendor.statusAt ? ` · ${day(vendor.statusAt)}${vendor.statusBy ? ` by ${vendor.statusBy}` : ''}` : ` · applied ${day(vendor.createdAt)}`}</SheetDescription></SheetHeader>
        <div className="space-y-5 px-4 pb-6 text-sm">
          <section><h3 className="mb-1 font-medium">Contact</h3><p>{vendor.contactName}</p><p><a className="underline" href={`tel:${vendor.phone}`}>{vendor.phone}</a> · <a className="underline" href={`mailto:${vendor.email}`}>{vendor.email}</a></p><p className="text-muted-foreground">{[vendor.address, vendor.city].filter(Boolean).join(', ') || 'No address given'}</p></section>
          {vendor.cacNumber && <section><h3 className="mb-1 font-medium">CAC registration</h3><p>{vendor.cacNumber}</p><p className="text-xs text-muted-foreground">Check it on the CAC's public search before approving.</p></section>}
          <section><h3 className="mb-1 font-medium">What they sell</h3><p className="whitespace-pre-wrap">{vendor.sells || '—'}</p>{vendor.agreementAcceptedAt && <p className="mt-1 text-xs text-muted-foreground">Accepted the vendor terms on {day(vendor.agreementAcceptedAt)}. Get the signed vendor agreement before approving.</p>}</section>
          {vendor.statusNote && <p className="rounded-md bg-muted p-2">Note: {vendor.statusNote}</p>}
          {vendor.bank !== undefined && <section><h3 className="mb-1 font-medium">Payout bank</h3>
            {vendor.bank?.accountNumber ? <><p>{vendor.bank.bankName} · {vendor.bank.accountNumber} · {vendor.bank.accountName}</p>
              {vendor.bankNeedsCheck ? <div className="mt-2 rounded-md bg-amber-50 p-2 text-amber-900"><p>New or changed{vendor.bank.updatedAt ? ` on ${day(vendor.bank.updatedAt)}` : ''}. Call {vendor.contactName} on the number above (not one given in a message) to confirm before paying.</p><Button size="sm" variant="outline" className="mt-2" disabled={bank.isPending} onClick={() => bank.mutate(vendor._id)}>I've confirmed it by phone</Button></div>
                : <p className="text-xs text-muted-foreground">Confirmed {day(vendor.bankConfirmedAt)}</p>}</>
              : <p className="text-muted-foreground">Not added yet.</p>}
          </section>}
          {owner ? <section className="space-y-2"><h3 className="font-medium">Decision</h3>
            {vendor.status !== 'approved' && <Button disabled={status.isPending} onClick={() => status.mutate({ id: vendor._id, status: 'approved' })}>{vendor.status === 'suspended' ? 'Turn back on' : 'Approve'}</Button>}
            {vendor.status !== 'rejected' && vendor.status !== 'suspended' && <>
              <Textarea value={note} onChange={e => setNote(e.target.value)} placeholder={vendor.status === 'pending' ? 'Reason for declining (the vendor sees this)' : 'Reason for pausing (the vendor sees this)'} />
              <Button variant="outline" disabled={status.isPending || note.trim().length < 3} onClick={() => status.mutate({ id: vendor._id, status: vendor.status === 'pending' ? 'rejected' : 'suspended', note })}>{vendor.status === 'pending' ? 'Decline' : 'Pause vendor and take items off sale'}</Button>
            </>}
          </section> : <p className="text-muted-foreground">Only an Owner can approve or pause vendors.</p>}
          {msg && <p role="status" className={msg.ok ? 'text-[#4d7a00] dark:text-[#a6e22e]' : 'text-destructive'}>{msg.text}</p>}
        </div>
      </>}
    </SheetContent>
  </Sheet>
}

function ReviewTab({ finance }: { finance: boolean }) {
  const qc = useQueryClient()
  const [filter, setFilter] = useState('submitted')
  const q = useQuery({ queryKey: ['vendor-listings', filter], queryFn: () => getVendorListings(filter) })
  const [openId, setOpenId] = useState<string | null>(null)
  const list = q.data || []
  const open = list.find(l => l._id === openId)
  return <div className="space-y-3">
    <div className="flex flex-wrap gap-2">{[['submitted', 'Waiting for review'], ['approved', 'Approved'], ['rejected', 'Sent back'], ['all', 'All']].map(([v, l]) => <Button key={v} size="sm" variant={filter === v ? 'default' : 'outline'} onClick={() => setFilter(v)}>{l}</Button>)}</div>
    {q.isLoading ? <LoadingState text="Loading items…" /> : q.isError ? <ErrorState error={q.error} retry={() => q.refetch()} />
      : !list.length ? <EmptyState title={filter === 'submitted' ? 'Nothing to review.' : 'No items here.'} text="New and changed vendor items wait here until you approve them and set the shop price." />
      : list.map(l => <button key={l._id} onClick={() => setOpenId(l._id)} className="flex w-full items-center gap-4 rounded-lg border bg-card p-3 text-left hover:bg-muted/40">
        {l.images?.[0] ? <img src={l.images[0]} alt="" className="h-16 w-16 rounded object-cover" /> : <div className="h-16 w-16 rounded bg-muted" />}
        <span className="flex-1"><strong>{l.name}</strong><span className="block text-sm text-muted-foreground">{l.vendor?.businessName} · their price {money(l.vendorPrice)}{l.price ? ` · shop price ${money(l.price)}` : ''} · {l.stock} in stock</span></span>
        {l.review?.submittedAt && l.review?.status === 'submitted' && <span className="text-xs text-muted-foreground">Sent {day(l.review.submittedAt)}</span>}
      </button>)}
    <ReviewSheet listing={open} finance={finance} onClose={() => setOpenId(null)} onChanged={() => { qc.invalidateQueries({ queryKey: ['vendor-listings'] }); qc.invalidateQueries({ queryKey: ['store-overview'] }) }} />
  </div>
}

function ReviewSheet({ listing, finance, onClose, onChanged }: { listing: any, finance: boolean, onClose: () => void, onChanged: () => void }) {
  const [price, setPrice] = useState('')
  const [compare, setCompare] = useState('')
  const [note, setNote] = useState('')
  const [belowCost, setBelowCost] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean, text: string } | null>(null)
  const reset = () => { setPrice(''); setCompare(''); setNote(''); setBelowCost(false); setMsg(null) }
  const review = useMutation({
    mutationFn: reviewVendorListing,
    onSuccess: d => { setMsg({ ok: true, text: d.message }); onChanged() },
    onError: (e: any) => { if (e?.response?.data?.belowCost) setBelowCost(true); setMsg({ ok: false, text: errorText(e) }) },
  })
  const p = Number(price || listing?.price || 0)
  const margin = listing ? p - (listing.vendorPrice || 0) : 0
  // Paystack's fee on a card payment: 1.5% + ₦100, capped at ₦2,000 (₦100 waived under ₦2,500).
  const fee = p ? Math.min(2000, Math.round(p * 0.015) + (p >= 2500 ? 100 : 0)) : 0
  return <Sheet open={!!listing} onOpenChange={o => { if (!o) { onClose(); reset() } }}>
    <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
      {listing && <>
        <SheetHeader><SheetTitle>{listing.name}</SheetTitle><SheetDescription>{listing.vendor?.businessName} · {listing.category}</SheetDescription></SheetHeader>
        <div className="space-y-5 px-4 pb-6 text-sm">
          <div className="flex flex-wrap gap-2">{(listing.images || []).map((u: string) => <a key={u} href={u} target="_blank" rel="noreferrer"><img src={u} alt="" className="h-24 w-24 rounded object-cover" /></a>)}</div>
          <p className="whitespace-pre-wrap">{listing.description}</p>
          <p className="text-muted-foreground">{listing.sizes?.length ? `Sizes: ${listing.sizes.join(', ')}. ` : ''}{listing.colors?.length ? `Colours: ${listing.colors.map((c: any) => c.name).join(', ')}. ` : ''}{listing.stock} in stock.</p>
          <p className="rounded-md bg-muted p-2">Check the photos are of the real item, it's genuine, and the description matches. The vendor has guaranteed this, and ATP is the seller buyers deal with.</p>
          {finance ? <section className="space-y-3">
            <h3 className="font-medium">Shop price</h3>
            <div className="grid grid-cols-2 gap-3">
              <label className="space-y-1"><span className="text-xs text-muted-foreground">Vendor's price</span><Input value={money(listing.vendorPrice)} disabled /></label>
              <label className="space-y-1"><span className="text-xs text-muted-foreground">ATP price (what buyers pay)</span><Input inputMode="numeric" value={price} placeholder={listing.price ? String(listing.price) : ''} onChange={e => { setPrice(e.target.value.replace(/\D/g, '')); setBelowCost(false) }} /></label>
              <label className="col-span-2 space-y-1"><span className="text-xs text-muted-foreground">Was price, to show a reduction (optional)</span><Input inputMode="numeric" value={compare} onChange={e => setCompare(e.target.value.replace(/\D/g, ''))} /></label>
            </div>
            {p > 0 && <p className={margin - fee <= 0 ? 'text-destructive' : 'text-muted-foreground'}>ATP keeps {money(margin)} per item, about {money(margin - fee)} after Paystack's fee of {money(fee)} (before delivery costs and any member discount).</p>}
            {belowCost && <label className="flex items-center gap-2 text-destructive"><input type="checkbox" onChange={e => setBelowCost(e.target.checked)} /> Sell below the vendor's price anyway</label>}
            <Button disabled={review.isPending || !p} onClick={() => review.mutate({ id: listing._id, decision: 'approve', price: p, compareAtPrice: compare ? Number(compare) : undefined, allowBelowCost: belowCost || undefined })}>Approve and put on sale</Button>
            <div className="space-y-2 border-t pt-3">
              <Textarea value={note} onChange={e => setNote(e.target.value)} placeholder="What the vendor needs to change (they see this)" />
              <Button variant="outline" disabled={review.isPending || note.trim().length < 5} onClick={() => review.mutate({ id: listing._id, decision: 'reject', note })}>Send back to vendor</Button>
            </div>
          </section> : <p className="text-muted-foreground">Finance or an Owner sets the price and approves vendor items.</p>}
          {msg && <p role="status" className={msg.ok ? 'text-[#4d7a00] dark:text-[#a6e22e]' : 'text-destructive'}>{msg.text}</p>}
        </div>
      </>}
    </SheetContent>
  </Sheet>
}

function PayoutsTab() {
  const qc = useQueryClient()
  const q = useQuery({ queryKey: ['vendor-payouts'], queryFn: getVendorPayouts })
  const [openId, setOpenId] = useState<string | null>(null)
  if (q.isLoading) return <LoadingState text="Loading payouts…" />
  if (q.isError) return <ErrorState error={q.error} retry={() => q.refetch()} />
  const { vendors, recent } = q.data!
  const open = vendors.find(v => v.vendor._id === openId)
  return <div className="space-y-6">
    <section className="space-y-2">
      <h2 className="font-medium">Pending payment</h2>
      <p className="text-sm text-muted-foreground">A vendor's sale appears here once ATP has received and checked their item. Transfer the money from ATP's bank account, then open the vendor and press <span className="font-medium">Payment disbursed</span>. Until you do, it stays pending here and in the vendor's portal.</p>
      {!vendors.length ? <EmptyState title="Nothing pending." text="Vendor items that pass ATP's check appear here." />
        : vendors.map(v => <button key={v.vendor._id} onClick={() => setOpenId(v.vendor._id)} className="flex w-full items-center justify-between gap-4 rounded-lg border bg-card p-4 text-left hover:bg-muted/40">
          <span><strong>{v.vendor.businessName}</strong><span className="block text-sm text-muted-foreground">{v.lines.length} {v.lines.length === 1 ? 'line' : 'lines'}{v.held ? ` · ${money(v.held)} on hold` : ''}{v.vendor.bankNeedsCheck ? ' · bank details to confirm' : ''}{!v.vendor.bank?.accountNumber ? ' · no bank details yet' : ''}</span></span>
          <span className="text-right"><strong>{money(v.owed)}</strong><span className="block text-xs text-amber-700 dark:text-amber-400">Pending</span></span>
        </button>)}
    </section>
    <section className="space-y-2">
      <h2 className="font-medium">Disbursed</h2>
      {!recent.length ? <p className="text-sm text-muted-foreground">No payments disbursed yet.</p>
        : <div className="overflow-x-auto rounded-lg border"><table className="w-full text-sm"><thead className="bg-muted/50 text-left text-xs text-muted-foreground"><tr><th className="p-2">Paid</th><th className="p-2">Vendor</th><th className="p-2">Order</th><th className="p-2">Amount</th><th className="p-2">Transfer ref</th><th className="p-2">By</th></tr></thead>
          <tbody>{recent.map(r => <tr key={r._id} className="border-t"><td className="p-2">{day(r.paidAt)}</td><td className="p-2">{r.vendor?.businessName}</td><td className="p-2">{r.orderNumber}</td><td className="p-2">{money(r.amount)}</td><td className="p-2">{r.transferReference}</td><td className="p-2">{r.paidBy}</td></tr>)}</tbody></table></div>}
    </section>
    <PayoutSheet entry={open} onClose={() => setOpenId(null)} onChanged={() => { qc.invalidateQueries({ queryKey: ['vendor-payouts'] }); qc.invalidateQueries({ queryKey: ['vendors'] }) }} />
  </div>
}

function PayoutSheet({ entry, onClose, onChanged }: { entry: any, onClose: () => void, onChanged: () => void }) {
  const [picked, setPicked] = useState<string[] | null>(null)
  const [reference, setReference] = useState('')
  const [note, setNote] = useState('')
  const [confirmBank, setConfirmBank] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean, text: string } | null>(null)
  const reset = () => { setPicked(null); setReference(''); setNote(''); setConfirmBank(false); setMsg(null) }
  const pay = useMutation({ mutationFn: recordVendorPayout, onSuccess: d => { setMsg({ ok: true, text: d.message }); onChanged() }, onError: e => setMsg({ ok: false, text: errorText(e) }) })
  const owedLines = (entry?.lines || []).filter((l: any) => l.status === 'owed')
  const chosen = picked ?? owedLines.map((l: any) => l._id)
  const total = owedLines.filter((l: any) => chosen.includes(l._id)).reduce((s: number, l: any) => s + l.amount, 0)
  const v = entry?.vendor
  return <Sheet open={!!entry} onOpenChange={o => { if (!o) { onClose(); reset() } }}>
    <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
      {entry && <>
        <SheetHeader><SheetTitle>Pay {v.businessName}</SheetTitle><SheetDescription>Make the bank transfer from ATP's account first, then record it here. Lines stay pending until you do.</SheetDescription></SheetHeader>
        <div className="space-y-5 px-4 pb-6 text-sm">
          <section><h3 className="mb-1 font-medium">Send to</h3>{v.bank?.accountNumber ? <p>{v.bank.bankName} · <strong>{v.bank.accountNumber}</strong> · {v.bank.accountName}</p> : <p className="text-destructive">No bank details yet. Ask the vendor to add them in their portal.</p>}
            {v.bankNeedsCheck && <label className="mt-2 flex items-start gap-2 rounded-md bg-amber-50 p-2 text-amber-900"><input type="checkbox" className="mt-1" checked={confirmBank} onChange={e => setConfirmBank(e.target.checked)} /> These details are new or changed. I called {v.contactName} on {v.phone} and confirmed them.</label>}
          </section>
          <section><h3 className="mb-1 font-medium">What this transfer covers</h3>
            <ul className="space-y-1">{entry.lines.map((l: any) => <li key={l._id} className="flex items-start justify-between gap-3">
              <label className="flex items-start gap-2">{l.status === 'owed' ? <input type="checkbox" className="mt-1" checked={chosen.includes(l._id)} onChange={e => setPicked(e.target.checked ? [...chosen, l._id] : chosen.filter((id: string) => id !== l._id))} /> : <span className="w-4" />}
                <span>{l.orderNumber} · {l.lines.map((x: any) => `${x.quantity}× ${x.name}`).join(', ')}{l.kind === 'recover' && <span className="block text-xs text-destructive">{l.note}</span>}{l.status === 'held' && <span className="block text-xs text-amber-700">On hold: buyer reported a problem</span>}</span></label>
              <span className={l.amount < 0 ? 'text-destructive' : ''}>{money(l.amount)}</span></li>)}</ul>
            <p className="mt-2 flex justify-between border-t pt-2 font-medium"><span>Transfer amount</span><span>{money(total)}</span></p>
          </section>
          <section className="space-y-2">
            <label className="block space-y-1"><span className="text-xs text-muted-foreground">Bank transfer reference</span><Input value={reference} onChange={e => setReference(e.target.value)} placeholder="From your bank's receipt" /></label>
            <label className="block space-y-1"><span className="text-xs text-muted-foreground">Note (optional)</span><Input value={note} onChange={e => setNote(e.target.value)} /></label>
            <Button disabled={pay.isPending || total <= 0 || reference.trim().length < 4 || !v.bank?.accountNumber || (v.bankNeedsCheck && !confirmBank)} onClick={() => pay.mutate({ vendorId: v._id, ids: chosen, transferReference: reference.trim(), note, confirmBank: confirmBank || undefined })}>Payment disbursed: {money(total)}</Button>
            <p className="text-xs text-muted-foreground">The vendor gets an email with the amount and reference.</p>
          </section>
          {msg && <p role="status" className={msg.ok ? 'text-[#4d7a00] dark:text-[#a6e22e]' : 'text-destructive'}>{msg.text}</p>}
        </div>
      </>}
    </SheetContent>
  </Sheet>
}
