import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { EmptyState, ErrorState, LoadingState } from '@/components/page/page'
import { getStoreComplaints, refundStoreOrder, updateStoreComplaint } from '@/apis/endpoints'
import { money } from './orders'

/**
 * Buyers' problem reports. Each is acknowledged automatically when the buyer sends it; ATP
 * owes a reply by `respondBy` (15 working days), and every report is kept as the register
 * the FCCPC's draft consumer regulations ask for.
 */
const TYPE: Record<string, string> = { not_received: 'Not received', faulty: 'Faulty', not_as_described: 'Not as described', wrong_item: 'Wrong item', other: 'Other' }
// The buyer chooses refund or replacement for faulty goods (FCCPA s.122); staff follow their choice.
const OUTCOME: Record<string, string> = { replacement: 'Replace it (collect the faulty item)', refund: 'Full refund', partial: 'Partial refund (outside the website)', no_action: 'No action' }
const day = (d?: string) => d ? new Date(d).toLocaleDateString('en-NG', { day: 'numeric', month: 'short', year: 'numeric' }) : ''
const errorText = (e: any) => e?.response?.data?.message || 'Something went wrong. Try again.'

export function ComplaintsTab({ onChanged }: { onChanged: () => void }) {
  const qc = useQueryClient()
  const q = useQuery({ queryKey: ['store-complaints'], queryFn: getStoreComplaints })
  const [openId, setOpenId] = useState<string | null>(null)
  const refresh = () => { qc.invalidateQueries({ queryKey: ['store-complaints'] }); onChanged() }
  if (q.isLoading) return <LoadingState text="Loading reports…" />
  if (q.isError) return <ErrorState error={q.error} retry={() => q.refetch()} />
  const list = q.data || []
  const open = list.find(c => c._id === openId)
  return <div className="space-y-2">
    {!list.length ? <EmptyState title="No problem reports." text="When a buyer reports a problem with an order, it appears here with the date a reply is due." /> : list.map(c => {
      const overdue = c.status === 'open' && new Date(c.respondBy) < new Date()
      return <button key={c._id} onClick={() => setOpenId(c._id)} className="grid w-full gap-1 rounded-lg border bg-card p-4 text-left hover:bg-muted/40 md:grid-cols-[1fr_auto] md:items-center">
        <span>
          <span className="flex flex-wrap items-center gap-2"><strong>{c.order?.orderNumber}</strong><span className="rounded bg-muted px-2 py-0.5 text-xs">{TYPE[c.type]}</span>{c.status !== 'open' && <span className="rounded bg-muted px-2 py-0.5 text-xs">{c.status === 'resolved' ? 'Answered' : 'Declined'}</span>}</span>
          <span className="mt-1 block text-sm">{c.user?.fullName} · <span className="text-muted-foreground">{c.message.slice(0, 90)}{c.message.length > 90 ? '…' : ''}</span></span>
        </span>
        <span className={`text-sm ${overdue ? 'font-medium text-destructive' : 'text-muted-foreground'}`}>{c.status === 'open' ? `${overdue ? 'Overdue: was due' : 'Reply by'} ${day(c.respondBy)}` : `Closed ${day(c.resolvedAt)}`}</span>
      </button>
    })}
    <ComplaintSheet complaint={open} onClose={() => setOpenId(null)} onChanged={refresh} />
  </div>
}

function ComplaintSheet({ complaint, onClose, onChanged }: { complaint: any, onClose: () => void, onChanged: () => void }) {
  const [resolution, setResolution] = useState('')
  const [outcome, setOutcome] = useState(complaint.wants || 'replacement')
  const [alsoRefund, setAlsoRefund] = useState(false)
  const [restock, setRestock] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean, text: string } | null>(null)
  const save = useMutation({
    mutationFn: async (status: 'resolved' | 'rejected') => {
      if (status === 'resolved' && outcome === 'refund' && alsoRefund) await refundStoreOrder({ id: complaint.order._id, reason: resolution, restock })
      return updateStoreComplaint({ id: complaint._id, status, resolution, outcome: status === 'rejected' ? 'no_action' : outcome })
    },
    onSuccess: r => { setMsg({ ok: true, text: r.message }); onChanged() },
    onError: e => { setMsg({ ok: false, text: errorText(e) }); onChanged() },
  })
  if (!complaint) return <Sheet open={false} onOpenChange={() => {}}><SheetContent /></Sheet>
  const order = complaint.order || {}
  const canRefund = order.paymentStatus === 'Paid' && !['pending', 'processed'].includes(order.refund?.status)
  return <Sheet open onOpenChange={o => { if (!o) { onClose(); setMsg(null); setResolution('') } }}>
    <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
      <SheetHeader>
        <SheetTitle>{TYPE[complaint.type]} · {order.orderNumber}</SheetTitle>
        <SheetDescription>Reported {day(complaint.createdAt)} · acknowledged automatically · reply due {day(complaint.respondBy)}</SheetDescription>
      </SheetHeader>
      <div className="mt-4 space-y-4 text-sm">
        <section><h3 className="mb-1 font-medium">{complaint.user?.fullName}</h3><p className="text-muted-foreground">{complaint.user?.phoneNumber} · {complaint.user?.email}</p></section>
        {complaint.wants && <p className="rounded-md bg-amber-50 p-2 text-amber-900">The buyer asked for <strong>{complaint.wants === 'refund' ? 'a full refund' : 'a replacement'}</strong>. For a faulty, wrong or misdescribed item, the law lets them choose.</p>}
        <blockquote className="rounded-md border bg-muted/40 p-3">{complaint.message}</blockquote>
        {complaint.photos?.length > 0 && <div className="flex flex-wrap gap-2">{complaint.photos.map((u: string) => <a key={u} href={u} target="_blank" rel="noreferrer"><img src={u} alt="Buyer's photo" className="h-24 w-24 rounded border object-cover" /></a>)}</div>}
        <section><h3 className="mb-1 font-medium">Order</h3><p>{(order.items || []).map((i: any) => `${i.quantity}× ${i.name}${i.size ? ` (${i.size})` : ''}`).join(', ')}</p><p className="text-muted-foreground">{money(order.total)} · {order.status}{order.deliveredAt ? ` on ${day(order.deliveredAt)}` : ''}{order.refund?.status ? ` · refund ${order.refund.status}` : ''}</p></section>
        <p className="text-xs text-muted-foreground">Faulty or misdescribed items reported within 30 days of delivery are presumed faulty at sale; the seller pays any return. Ask the buyer for photos by phone or WhatsApp if you need them.</p>
        {complaint.status === 'open' ? <form className="space-y-3 border-t pt-4" onSubmit={e => { e.preventDefault(); if (alsoRefund && !window.confirm(`Refund ${money(order.total)} to the buyer through Paystack?`)) return; save.mutate('resolved') }}>
          <label className="grid gap-1.5">Outcome<select className="rounded-md border bg-background px-3 py-2" value={outcome} onChange={e => setOutcome(e.target.value)}>{Object.entries(OUTCOME).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
          {outcome === 'refund' && canRefund && <label className="flex items-center gap-2"><input type="checkbox" checked={alsoRefund} onChange={e => setAlsoRefund(e.target.checked)} />Refund {money(order.total)} through Paystack now</label>}
          {outcome === 'refund' && alsoRefund && <label className="flex items-center gap-2"><input type="checkbox" checked={restock} onChange={e => setRestock(e.target.checked)} />The item came back: put it back in stock</label>}
          <label className="grid gap-1.5">Reply to the buyer<Textarea required minLength={5} value={resolution} onChange={e => setResolution(e.target.value)} placeholder="We're sorry about the sole. We've refunded you in full; it should reach your account within a few working days." /></label>
          {msg && <p role="status" className={msg.ok ? 'text-[#4d7a00] dark:text-[#a6e22e]' : 'text-destructive'}>{msg.text}</p>}
          <div className="flex flex-wrap gap-2"><Button type="submit" disabled={save.isPending}>Send reply and close</Button><Button type="button" variant="outline" disabled={save.isPending || resolution.trim().length < 5} onClick={() => save.mutate('rejected')}>Decline with this reply</Button></div>
        </form> : <section className="border-t pt-4"><h3 className="mb-1 font-medium">{complaint.status === 'resolved' ? 'Answered' : 'Declined'} by {complaint.resolvedBy} on {day(complaint.resolvedAt)}</h3><p>{complaint.resolution}</p>{complaint.outcome && <p className="text-muted-foreground">Outcome: {OUTCOME[complaint.outcome]}</p>}</section>}
      </div>
    </SheetContent>
  </Sheet>
}
