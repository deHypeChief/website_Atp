import { useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { vendorPartAction } from '@/apis/endpoints'

/**
 * What ATP needs to know about each vendor's part of an order: who they are and how to reach
 * them, what they're bringing and what they're owed, where it's got to, and whose turn it is,
 * by when. Vendors bring their items to ATP; ATP checks them and ships the whole order.
 */
export type Deadlines = { confirmHours: number, bringDays: number }
export const DEFAULT_DEADLINES: Deadlines = { confirmHours: 24, bringDays: 2 }

const money = (value: number) => `₦${Number(value || 0).toLocaleString('en-NG')}`
const when = (d?: string | Date) => d ? new Date(d).toLocaleString('en-NG', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : ''
const errorText = (e: any) => e?.response?.data?.message || 'Something went wrong. Try again.'
const idOf = (v: any) => String(v?._id || v || '')

/** "in 5 hours" / "3 hours late", for a deadline. */
export function dueText(due: Date, now = Date.now()) {
  const ms = due.getTime() - now
  const abs = Math.abs(ms)
  const span = abs < 3600_000 ? `${Math.max(1, Math.round(abs / 60_000))} min` : abs < 48 * 3600_000 ? `${Math.round(abs / 3600_000)} h` : `${Math.round(abs / 864e5)} days`
  return ms >= 0 ? `in ${span}` : `${span} late`
}

/** A phone number as WhatsApp wants it: Nigerian 0803… becomes 234803…. */
export function whatsappNumber(phone = '') {
  const digits = String(phone).replace(/\D/g, '')
  if (digits.startsWith('234')) return digits
  if (digits.startsWith('0') && digits.length === 11) return `234${digits.slice(1)}`
  return digits
}

type Now = { who: 'vendor' | 'atp' | 'done' | 'closed', title: string, detail: string, due?: Date, late: boolean }

/** Where one vendor's part is, and whose move it is. */
export function partNow(order: any, part: any, dl: Deadlines = DEFAULT_DEADLINES): Now {
  const name = part.vendor?.businessName || 'The vendor'
  const start = new Date(part.dueFrom || order.paidAt || order.createdAt)
  const confirmBy = new Date(start.getTime() + dl.confirmHours * 3600_000)
  const bringBy = new Date(start.getTime() + dl.bringDays * 864e5)
  const lastCheck = (part.checks || []).at(-1)
  const late = (d: Date) => Date.now() > d.getTime()
  if (part.status === 'cancelled') return { who: 'closed', title: `Cancelled for ${name}`, detail: 'Their items were refunded or the order was cancelled. They shouldn\'t bring anything.', late: false }
  if (part.status !== 'to_send') return { who: 'done', title: 'At ATP and checked', detail: `Checked ${when(part.checkedAt)}${part.checkedBy ? ` by ${part.checkedBy}` : ''}. ${name} is owed for it.`, late: false }
  if (order.paymentStatus !== 'Paid' || ['Cancelled', 'Expired'].includes(order.status)) return { who: 'closed', title: 'Nothing to do', detail: 'The order isn\'t paid or has been closed.', late: false }
  if (lastCheck && !lastCheck.ok) return { who: 'vendor', title: `${name} must bring a replacement`, detail: `Failed ATP's check: ${lastCheck.note}`, due: bringBy, late: late(bringBy) }
  if (part.droppedAt) return { who: 'atp', title: `ATP must check ${name}'s items`, detail: `They say they brought it ${when(part.droppedAt)}. Check it now: OK, or failed.`, late: false }
  if (!part.confirmedAt) return { who: 'vendor', title: `${name} must confirm they have it`, detail: `If they don't by then, their items are refunded to the buyer automatically. After that they have until ${when(bringBy)} to bring it to ATP.`, due: confirmBy, late: late(confirmBy) }
  return { who: 'vendor', title: `${name} must bring it to ATP`, detail: `They confirmed they have it ${when(part.confirmedAt)}.${part.remindedAt ? ` Reminded ${when(part.remindedAt)}.` : ''}`, due: bringBy, late: late(bringBy) }
}

/** The order as a whole: what's happening now and who has to act. */
export function orderNow(order: any, dl: Deadlines = DEFAULT_DEADLINES): Now {
  const paid = order.paymentStatus === 'Paid'
  if (order.status === 'Cancelled' || order.status === 'Expired') return { who: 'closed', title: order.status === 'Expired' ? 'Expired: never paid' : 'Cancelled', detail: order.cancelReason || '', late: false }
  if (order.paymentStatus === 'Refunded') return { who: 'closed', title: 'Refunded', detail: '', late: false }
  if (!paid) return { who: 'closed', title: 'Waiting for the buyer to pay', detail: 'Nothing to do until Paystack confirms the payment.', late: false }
  const parts = (order.parts || []).filter((p: any) => p.vendor).map((p: any) => ({ p, now: partNow(order, p, dl) }))
  if (order.status === 'Processing') {
    const vendorTurn = parts.filter((x: any) => x.now.who === 'vendor')
    const atpTurn = parts.filter((x: any) => x.now.who === 'atp')
    if (atpTurn.length) return { who: 'atp', title: atpTurn.length === 1 ? atpTurn[0].now.title : `ATP must check items from ${atpTurn.length} vendors`, detail: vendorTurn.length ? `Still waiting on ${vendorTurn.map((x: any) => x.p.vendor?.businessName).join(', ')} too.` : 'Once checked, the order can be packed and shipped.', late: false }
    if (vendorTurn.length) {
      const first = vendorTurn.sort((a: any, b: any) => (a.now.due?.getTime() || 0) - (b.now.due?.getTime() || 0))[0]
      const names = vendorTurn.map((x: any) => x.p.vendor?.businessName || 'a vendor')
      return { who: 'vendor', title: vendorTurn.length === 1 ? first.now.title : `Waiting on ${names.slice(0, -1).join(', ')} and ${names.at(-1)}`, detail: vendorTurn.length === 1 ? first.now.detail : vendorTurn.map((x: any) => x.now.title).join('; '), due: first.now.due, late: vendorTurn.some((x: any) => x.now.late) }
    }
    return { who: 'atp', title: order.deliveryMethod === 'collection' ? 'Ready: pack it and tell the buyer to collect' : 'Ready to ship: pack it and send it', detail: parts.length ? 'Every vendor\'s items are at ATP and checked.' : 'Everything is ATP\'s own stock.', late: false }
  }
  if (order.status === 'Shipped') return { who: 'atp', title: order.deliveryMethod === 'collection' ? 'Waiting for the buyer to collect' : 'On its way to the buyer', detail: `${order.deliveryMethod === 'collection' ? 'Ready' : 'Shipped'} ${when([...(order.history || [])].reverse().find((h: any) => h.status === 'Shipped')?.at)}. Mark it delivered when it arrives.`, late: false }
  if (order.status === 'Delivered') return order.receivedAt
    ? { who: 'done', title: 'Complete: the buyer has it', detail: `Confirmed ${when(order.receivedAt)}.`, late: false }
    : { who: 'atp', title: 'Delivered, waiting for the buyer to confirm', detail: 'If they don\'t tap "It arrived", call them and record it below.', late: false }
  return { who: 'closed', title: order.status, detail: '', late: false }
}

const TONE: Record<Now['who'], string> = {
  vendor: 'border-amber-500/50 bg-amber-500/10',
  atp: 'border-sky-500/50 bg-sky-500/10',
  done: 'border-[#9be229]/50 bg-[#9be229]/10',
  closed: 'border-border bg-muted/40',
}
const WHO: Record<Now['who'], string> = { vendor: "Vendor's turn", atp: "ATP's turn", done: 'Done', closed: 'Closed' }

/** The order's headline: whose turn it is and by when. */
export function NowCard({ now }: { now: Now }) {
  return <div className={`rounded-lg border p-3 ${now.late ? 'border-destructive/60 bg-destructive/10' : TONE[now.who]}`}>
    <p className="flex flex-wrap items-center gap-2 text-xs font-medium uppercase tracking-wide text-muted-foreground"><span>Right now</span><span className="rounded bg-background/70 px-1.5 py-0.5 normal-case tracking-normal text-foreground">{WHO[now.who]}</span>{now.late && <span className="rounded bg-destructive px-1.5 py-0.5 normal-case tracking-normal text-destructive-foreground">Late</span>}</p>
    <p className="mt-1 text-base font-semibold">{now.title}</p>
    {now.due && <p className={now.late ? 'font-medium text-destructive' : ''}>Due {when(now.due)} ({dueText(now.due)})</p>}
    {now.detail && <p className="text-muted-foreground">{now.detail}</p>}
  </div>
}

/** One line for the orders list, when someone has to act. */
export function nowLine(order: any, dl: Deadlines) {
  const now = orderNow(order, dl)
  if (now.who === 'done' || now.who === 'closed') return null
  return { text: `${now.title}${now.due ? ` · due ${when(now.due)}` : ''}`, late: now.late, who: now.who }
}

const STEPS = [['Paid', 'paid'], ['Has it', 'confirmedAt'], ['At ATP', 'droppedAt'], ['Checked', 'checkedAt']] as const

/** One vendor's part: contact, items, progress, whose turn, and what ATP can do. */
export function VendorPartCard({ order, part, deadlines, onDone, onCheck, onFailCheck, busy }: { order: any, part: any, deadlines: Deadlines, onDone: (r: any) => void, onCheck: () => void, onFailCheck: () => void, busy: boolean }) {
  const [mode, setMode] = useState<'' | 'have-it' | 'at-atp' | 'remind' | 'note'>('')
  const [note, setNote] = useState('')
  const [error, setError] = useState('')
  const act = useMutation({ mutationFn: vendorPartAction, onSuccess: r => { setMode(''); setNote(''); setError(''); onDone(r) }, onError: e => setError(errorText(e)) })
  const v = part.vendor || {}
  const vendorId = idOf(part.vendor)
  const now = partNow(order, part, deadlines)
  const lines = (order.items || []).filter((i: any) => idOf(i.vendor) === vendorId)
  const owed = lines.reduce((s: number, i: any) => s + (i.vendorPrice || 0) * (i.quantity - (i.refundedQuantity || 0)), 0)
  const open = order.paymentStatus === 'Paid' && order.status === 'Processing' && part.status === 'to_send'
  const checked = part.status !== 'to_send' && part.status !== 'cancelled'
  const stamp = (key: string) => key === 'paid' ? order.paidAt : key === 'checkedAt' ? (checked ? part.checkedAt : null) : part[key]
  const reached = STEPS.map(([, key]) => Boolean(stamp(key)))
  const message = encodeURIComponent(`Hello ${v.contactName || v.businessName || ''}, this is ATP about order ${order.orderNumber}. `)
  const FORMS = {
    'have-it': ['They have it', 'Use this when they tell you by phone or message. It stops the automatic refund, and the 2 days to bring it keep counting from payment.', 'Note (optional), e.g. "Chidi said on the phone at 2pm"', 'Record'],
    'at-atp': ['Their items have arrived at ATP', 'Then check them: OK, or failed.', 'Note (optional), e.g. "Brought by their rider"', 'Record'],
    remind: ['Email them a reminder', 'They get an email with their items, the deadline for their next step, and where to bring it.', 'Add a line for them (optional)', 'Send reminder'],
    note: ['Add a note', 'Saved to the order\'s history with your name, e.g. after a call.', 'What happened? e.g. "Called Chidi: bringing it tomorrow at 10"', 'Save note'],
  } as const
  return <div className="space-y-3 rounded-lg border bg-card p-3">
    <div className="flex flex-wrap items-start justify-between gap-2">
      <div>
        <p className="font-semibold">{v.businessName || 'Vendor'}</p>
        <p className="text-muted-foreground">{v.contactName}{v.contactName && v.phone ? ' · ' : ''}{v.phone}</p>
        {v.email && <p className="text-muted-foreground">{v.email}</p>}
      </div>
      <p className="text-right text-xs text-muted-foreground">{checked ? 'Owed to them' : 'Owed once ATP has checked it'}<span className="block text-sm font-medium text-foreground">{money(owed)}</span></p>
    </div>
    <div className="flex flex-wrap gap-2">
      {v.phone && <Button asChild size="sm" variant="outline"><a href={`tel:${String(v.phone).replace(/\s/g, '')}`}>Call</a></Button>}
      {v.phone && <Button asChild size="sm" variant="outline"><a href={`https://wa.me/${whatsappNumber(v.phone)}?text=${message}`} target="_blank" rel="noreferrer">WhatsApp</a></Button>}
      {v.email && <Button asChild size="sm" variant="outline"><a href={`mailto:${v.email}?subject=${encodeURIComponent(`Order ${order.orderNumber}`)}`}>Email</a></Button>}
    </div>
    <ul className="space-y-0.5">{lines.map((i: any, n: number) => <li key={n} className="flex justify-between gap-3"><span>{i.quantity - (i.refundedQuantity || 0)}× {i.name}{i.size ? ` · size ${i.size}` : ''}{i.color ? ` · ${i.color}` : ''}</span><span className="text-muted-foreground">{money((i.vendorPrice || 0) * (i.quantity - (i.refundedQuantity || 0)))}</span></li>)}</ul>
    <ol className="grid grid-cols-4 gap-1 text-xs" aria-label="Progress">
      {STEPS.map(([label, key], n) => <li key={key} className="space-y-1">
        <span className={`block h-1.5 rounded-full ${reached[n] ? 'bg-[#9be229]' : 'bg-muted'}`} />
        <span className={reached[n] ? 'font-medium' : 'text-muted-foreground'}>{label}</span>
        {stamp(key) && <span className="block text-muted-foreground">{when(stamp(key))}</span>}
      </li>)}
    </ol>
    <div className={`rounded-md border p-2 ${now.late ? 'border-destructive/60 bg-destructive/10' : TONE[now.who]}`}>
      <p className="font-medium">{now.title}</p>
      {now.due && <p className={now.late ? 'font-medium text-destructive' : ''}>By {when(now.due)} ({dueText(now.due)})</p>}
      <p className="text-muted-foreground">{now.detail}</p>
    </div>
    {part.note && <p className="rounded-md bg-muted/50 p-2"><span className="font-medium">They told ATP:</span> {part.note}</p>}
    {mode ? <form className="space-y-2 border-t pt-3" onSubmit={e => { e.preventDefault(); act.mutate({ id: order._id, vendorId, action: mode, note }) }}>
      <p className="font-medium">{FORMS[mode][0]}</p>
      <p className="text-xs text-muted-foreground">{FORMS[mode][1]}</p>
      <Textarea value={note} required={mode === 'note'} minLength={mode === 'note' ? 3 : undefined} placeholder={FORMS[mode][2]} onChange={e => setNote(e.target.value)} />
      {error && <p className="text-destructive">{error}</p>}
      <div className="flex gap-2"><Button type="submit" size="sm" disabled={act.isPending}>{act.isPending ? 'Saving…' : FORMS[mode][3]}</Button><Button type="button" size="sm" variant="ghost" onClick={() => { setMode(''); setError('') }}>Back</Button></div>
    </form> : <div className="flex flex-wrap gap-2 border-t pt-3">
      {open && part.droppedAt && <Button size="sm" onClick={onCheck} disabled={busy}>Checked OK</Button>}
      {open && part.droppedAt && <Button size="sm" variant="outline" onClick={onFailCheck}>Failed check</Button>}
      {open && !part.confirmedAt && <Button size="sm" variant="outline" onClick={() => setMode('have-it')}>They have it</Button>}
      {open && !part.droppedAt && <Button size="sm" variant="outline" onClick={() => setMode('at-atp')}>It&apos;s arrived at ATP</Button>}
      {open && <Button size="sm" variant="outline" onClick={() => setMode('remind')}>Send reminder</Button>}
      <Button size="sm" variant="ghost" onClick={() => setMode('note')}>Add a note</Button>
    </div>}
  </div>
}
