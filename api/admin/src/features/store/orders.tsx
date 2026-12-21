import { useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { Input } from '@/components/ui/input'
import { EmptyState } from '@/components/page/page'
import { cancelStoreOrder, markStoreOrderReceived, refundStoreItem, refundStoreOrder, updateStoreOrderStatus } from '@/apis/endpoints'

/**
 * Store orders: a list with filters, and a side panel per order with everything needed to
 * pack, ship, deliver, cancel or refund it. Cancelling a paid order refunds it through
 * Paystack; a delivered order can be refunded after a problem report.
 */
export const money = (value: number) => `₦${Number(value || 0).toLocaleString('en-NG')}`
const when = (d?: string) => d ? new Date(d).toLocaleString('en-NG', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : ''
const errorText = (e: any) => e?.response?.data?.message || 'Something went wrong. Try again.'
const PART: Record<string, string> = { to_send: 'Not sent yet', shipped: 'Sent', delivered: 'Delivered', cancelled: 'Cancelled' }
const METHOD: Record<string, string> = { abuja: 'Delivery in Abuja', nationwide: 'Delivery outside Abuja', collection: 'Collect from ATP' }

const FILTERS = [
  ['action', 'To pack and ship', (o: any) => o.paymentStatus === 'Paid' && o.status === 'Processing'],
  ['shipped', 'On the way', (o: any) => o.status === 'Shipped'],
  ['delivered', 'Delivered', (o: any) => o.status === 'Delivered'],
  ['unpaid', 'Awaiting payment', (o: any) => o.status === 'Awaiting payment'],
  ['closed', 'Cancelled or refunded', (o: any) => o.status === 'Cancelled' || o.paymentStatus === 'Refunded'],
  ['all', 'All', () => true],
] as const

export function OrderBadges({ order }: { order: any }) {
  const pill = (text: string, tone: 'good' | 'warn' | 'bad' | 'quiet') => <span className={`rounded px-2 py-0.5 text-xs ${tone === 'good' ? 'bg-[#9be229]/20 text-[#3d6600] dark:text-[#a6e22e]' : tone === 'warn' ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300' : tone === 'bad' ? 'bg-destructive/10 text-destructive' : 'bg-muted text-muted-foreground'}`}>{text}</span>
  return <span className="flex flex-wrap gap-1.5">
    {order.paymentStatus === 'Paid' ? pill('Paid', 'good') : order.paymentStatus === 'Refunded' ? pill('Refunded', 'quiet') : order.paymentStatus === 'Failed' ? pill('Payment failed', 'bad') : pill('Not paid', 'warn')}
    {pill(order.status, order.status === 'Cancelled' || order.status === 'Expired' ? 'quiet' : 'quiet')}
    {order.refund?.status === 'pending' && pill('Refund pending', 'warn')}
    {order.refund?.status === 'failed' && pill('Refund failed', 'bad')}
    {order.dispute?.status && !order.dispute?.resolvedAt && pill('Chargeback', 'bad')}
  </span>
}

export function OrdersTab({ orders, onChanged }: { orders: any[], onChanged: () => void }) {
  const [filter, setFilter] = useState<string>('action')
  const [openId, setOpenId] = useState<string | null>(null)
  const test = FILTERS.find(f => f[0] === filter)![2]
  const visible = orders.filter(test)
  const open = orders.find(o => o._id === openId) || null
  return <div className="space-y-4">
    <div className="flex flex-wrap gap-2" role="group" aria-label="Filter orders">
      {FILTERS.map(([id, label, fn]) => { const n = orders.filter(fn).length; return <button key={id} aria-pressed={filter === id} onClick={() => setFilter(id)} className={`rounded-full border px-3 py-1 text-sm ${filter === id ? 'bg-foreground text-background' : 'hover:bg-muted'}`}>{label} <span className="opacity-70">{n}</span></button> })}
    </div>
    {!visible.length ? <EmptyState title="No orders here." /> : <div className="grid gap-2">
      {visible.map(order => <button key={order._id} onClick={() => setOpenId(order._id)} className="grid w-full gap-1 rounded-lg border bg-card p-4 text-left hover:bg-muted/40 md:grid-cols-[1fr_auto] md:items-center">
        <span>
          <span className="flex flex-wrap items-center gap-2"><strong>{order.orderNumber}</strong><OrderBadges order={order} /></span>
          <span className="mt-1 block text-sm">{order.user?.fullName || order.delivery?.name || 'Customer'} · {METHOD[order.deliveryMethod] || 'Delivery'}</span>
          <span className="block text-sm text-muted-foreground">{order.items.map((i: any) => `${i.quantity}× ${i.name}${i.size ? ` / ${i.size}` : ''}${i.color ? ` / ${i.color}` : ''}`).join(', ')}</span>
        </span>
        <span className="text-right"><strong>{money(order.total)}</strong><span className="block text-xs text-muted-foreground">{when(order.createdAt)}</span></span>
      </button>)}
    </div>}
    <OrderSheet order={open} onClose={() => setOpenId(null)} onChanged={onChanged} />
  </div>
}

function OrderSheet({ order, onClose, onChanged }: { order: any, onClose: () => void, onChanged: () => void }) {
  const [mode, setMode] = useState<'' | 'cancel' | 'refund' | 'item' | 'received'>('')
  const [itemIndex, setItemIndex] = useState(0)
  const [itemQty, setItemQty] = useState(1)
  const [reason, setReason] = useState('')
  const [restock, setRestock] = useState(true)
  const [msg, setMsg] = useState<{ ok: boolean, text: string } | null>(null)
  const reset = () => { setMode(''); setReason(''); setRestock(true) }
  const done = (r: any) => { setMsg({ ok: true, text: r.message }); reset(); onChanged() }
  const fail = (e: any) => { setMsg({ ok: false, text: errorText(e) }); onChanged() }
  const status = useMutation({ mutationFn: updateStoreOrderStatus, onSuccess: done, onError: fail })
  const cancel = useMutation({ mutationFn: cancelStoreOrder, onSuccess: done, onError: fail })
  const refund = useMutation({ mutationFn: refundStoreOrder, onSuccess: done, onError: fail })
  const refundItem = useMutation({ mutationFn: refundStoreItem, onSuccess: done, onError: fail })
  const received = useMutation({ mutationFn: markStoreOrderReceived, onSuccess: done, onError: fail })
  if (!order) return <Sheet open={false} onOpenChange={() => {}}><SheetContent /></Sheet>
  const paid = order.paymentStatus === 'Paid'
  const refundUnderway = order.refund?.status === 'pending' || order.refund?.status === 'processed'
  const closed = ['Cancelled', 'Expired'].includes(order.status)
  const itemsTotal = order.total - (order.deliveryFee || 0)
  // What's left to refund after any single-item refunds.
  const refundedItems = (order.itemRefunds || []).filter((r: any) => r.status !== 'failed').reduce((s: number, r: any) => s + r.amount, 0)
  const left = order.total - refundedItems
  const lineLeft = (i: any) => i.quantity - (i.refundedQuantity || 0)
  const paidEach = (i: any) => !i.vendor && order.memberDiscount ? Math.round(i.price * (1 - order.memberDiscount / 100)) : i.price
  const canConfirmReceipt = paid && !order.receivedAt && ['Shipped', 'Delivered'].includes(order.status)
  const confirmMoney = (text: string) => window.confirm(text)
  return <Sheet open onOpenChange={o => { if (!o) { onClose(); reset(); setMsg(null) } }}>
    <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
      <SheetHeader>
        <SheetTitle>Order {order.orderNumber}</SheetTitle>
        <SheetDescription>Placed {when(order.createdAt)}</SheetDescription>
      </SheetHeader>
      <div className="mt-4 space-y-5 text-sm">
        <OrderBadges order={order} />
        {order.dispute?.status && !order.dispute?.resolvedAt && <p className="rounded-md border border-destructive/40 bg-destructive/10 p-3 text-destructive">The buyer's bank has opened a chargeback ({order.dispute.reason || 'no reason given'}). Respond in the Paystack Dashboard with the delivery proof.</p>}
        {order.refund?.status === 'failed' && <p className="rounded-md border border-destructive/40 bg-destructive/10 p-3 text-destructive">The refund failed: {order.refund.error}. Try again, or refund from the Paystack Dashboard.</p>}
        <section>
          <h3 className="mb-1 font-medium">Buyer</h3>
          <p>{order.delivery?.name || order.user?.fullName}</p>
          <p className="text-muted-foreground">{order.delivery?.phone || order.user?.phoneNumber} · {order.user?.email}</p>
        </section>
        <section>
          <h3 className="mb-1 font-medium">{METHOD[order.deliveryMethod] || 'Delivery'}</h3>
          {order.deliveryMethod !== 'collection' && <p>{order.delivery?.address || 'No address given'}{order.delivery?.state ? `, ${order.delivery.state}` : ''}</p>}
          {order.delivery?.note && <p className="text-muted-foreground">Note: {order.delivery.note}</p>}
        </section>
        <section>
          <h3 className="mb-1 font-medium">Items</h3>
          <ul className="space-y-1">{order.items.map((i: any, n: number) => <li key={n} className="flex justify-between gap-3"><span>{i.quantity}× {i.name}{i.size ? ` · size ${i.size}` : ''}{i.color ? ` · ${i.color}` : ''}{i.vendor && <span className="block text-xs text-muted-foreground">From {i.vendor.businessName || 'a vendor'} ({i.vendor.phone}) · they get {money((i.vendorPrice || 0) * i.quantity)}</span>}</span><span className="text-right">{money(i.price * i.quantity)}{i.refundedQuantity > 0 && <span className="block text-xs text-muted-foreground">{i.refundedQuantity} refunded</span>}{paid && !refundUnderway && !closed && lineLeft(i) > 0 && !mode && <button type="button" className="block text-xs underline" onClick={() => { setMode('item'); setItemIndex(n); setItemQty(lineLeft(i)); setReason(''); setRestock(true); setMsg(null) }}>Refund this item</button>}</span></li>)}</ul>
          {(order.itemRefunds || []).length > 0 && <div className="mt-2 space-y-1 text-xs">{order.itemRefunds.map((r: any, n: number) => <p key={n} className={r.status === 'failed' ? 'text-destructive' : 'text-muted-foreground'}>Item refund: {r.quantity}× {r.name}, {money(r.amount)}, {r.status === 'processed' ? 'refunded' : r.status === 'failed' ? `failed (${r.error})` : 'on its way'} · {r.by}</p>)}</div>}
          {(order.parts || []).some((p: any) => p.vendor) && <div className="mt-2 space-y-1 rounded-md bg-muted/50 p-2 text-xs">
            <p className="font-medium">Who sends what</p>
            {order.parts.map((p: any, n: number) => <p key={n} className="flex justify-between gap-3"><span>{p.vendor ? p.vendor.businessName : 'ATP (own stock)'}{p.note ? ` · says: ${p.note}` : ''}</span><span>{PART[p.status] || p.status}</span></p>)}
          </div>}
          <dl className="mt-2 space-y-1 border-t pt-2">
            {order.memberDiscount > 0 && <div className="flex justify-between text-muted-foreground"><dt>Premium member price ({order.memberDiscount}% off)</dt><dd>{money(itemsTotal)}</dd></div>}
            <div className="flex justify-between text-muted-foreground"><dt>Delivery</dt><dd>{order.deliveryFee ? money(order.deliveryFee) : 'Free'}</dd></div>
            <div className="flex justify-between font-medium"><dt>Total</dt><dd>{money(order.total)}</dd></div>
          </dl>
        </section>
        <section>
          <h3 className="mb-1 font-medium">History</h3>
          <ol className="space-y-1">{(order.history || []).map((h: any, n: number) => <li key={n} className="flex justify-between gap-3"><span>{h.status}{h.note ? ` · ${h.note}` : ''}{h.by && h.by !== 'system' ? <span className="text-muted-foreground"> · {h.by}</span> : null}</span><span className="text-muted-foreground">{when(h.at)}</span></li>)}</ol>
          <p className="mt-1 text-xs text-muted-foreground">Paystack reference: {order.paymentReference}</p>
        </section>

        {msg && <p role="status" className={msg.ok ? 'text-[#4d7a00] dark:text-[#a6e22e]' : 'text-destructive'}>{msg.text}</p>}

        {order.receivedAt && <p className="rounded-md bg-muted/50 p-2 text-xs">Buyer confirmed receipt {when(order.receivedAt)}{order.receivedBy && order.receivedBy !== 'buyer' ? ` (recorded by ${order.receivedBy})` : ''}. Vendors on this order are now owed.</p>}
        {!mode && <div className="flex flex-wrap gap-2 border-t pt-4">
          {canConfirmReceipt && <Button variant="outline" onClick={() => { setMode('received'); setReason(''); setMsg(null) }}>Buyer confirmed receipt</Button>}
          {paid && order.status === 'Processing' && <Button onClick={() => status.mutate({ id: order._id, status: 'Shipped' })} disabled={status.isPending}>{order.deliveryMethod === 'collection' ? 'Ready to collect' : 'Mark shipped'}</Button>}
          {paid && order.status === 'Shipped' && <Button onClick={() => status.mutate({ id: order._id, status: 'Delivered' })} disabled={status.isPending}>{order.deliveryMethod === 'collection' ? 'Collected' : 'Mark delivered'}</Button>}
          {!closed && order.status !== 'Delivered' && <Button variant="outline" onClick={() => { setMode('cancel'); setMsg(null) }}>Cancel order</Button>}
          {paid && order.status === 'Delivered' && !refundUnderway && left > 0 && <Button variant="outline" onClick={() => { setMode('refund'); setRestock(false); setMsg(null) }}>Refund</Button>}
        </div>}

        {mode === 'received' && <form className="space-y-3 border-t pt-4" onSubmit={e => { e.preventDefault(); received.mutate({ id: order._id, note: reason }) }}>
          <h3 className="font-medium">Record that the buyer has it</h3>
          <p className="text-xs text-muted-foreground">Only after you've spoken to the buyer and they've said everything arrived and is right. From this point, each vendor on the order is owed for their items.</p>
          <label className="grid gap-1.5">Note (optional)<Textarea value={reason} placeholder="e.g. Called Amaka at 3pm, all fine" onChange={e => setReason(e.target.value)} /></label>
          <div className="flex gap-2"><Button type="submit" disabled={received.isPending}>{received.isPending ? 'Saving…' : 'Confirm'}</Button><Button type="button" variant="ghost" onClick={reset}>Back</Button></div>
        </form>}

        {mode === 'item' && order.items[itemIndex] && <form className="space-y-3 border-t pt-4" onSubmit={e => {
          e.preventDefault()
          const amount = paidEach(order.items[itemIndex]) * itemQty
          if (!confirmMoney(`Refund ${money(amount)} for ${itemQty}× ${order.items[itemIndex].name} through Paystack?`)) return
          refundItem.mutate({ id: order._id, index: itemIndex, quantity: itemQty, reason, restock })
        }}>
          <h3 className="font-medium">Refund {order.items[itemIndex].name}</h3>
          <p className="text-xs text-muted-foreground">For when this item can't be supplied. The rest of the order goes ahead. If it comes from a vendor, they're told not to send it and aren't paid for it.</p>
          {lineLeft(order.items[itemIndex]) > 1 && <label className="grid gap-1.5">How many<Input type="number" min={1} max={lineLeft(order.items[itemIndex])} value={itemQty} onChange={e => setItemQty(Math.max(1, Math.min(lineLeft(order.items[itemIndex]), Number(e.target.value) || 1)))} /></label>}
          <p>Refund: <strong>{money(paidEach(order.items[itemIndex]) * itemQty)}</strong></p>
          <label className="grid gap-1.5">Reason (the buyer will see this)<Textarea required minLength={3} value={reason} onChange={e => setReason(e.target.value)} /></label>
          <label className="flex items-center gap-2"><input type="checkbox" checked={restock} onChange={e => setRestock(e.target.checked)} />Put it back in stock</label>
          <p className="text-xs text-muted-foreground">Refunds need the Finance or Owner role.</p>
          <div className="flex gap-2"><Button type="submit" variant="destructive" disabled={refundItem.isPending}>{refundItem.isPending ? 'Working…' : 'Refund item'}</Button><Button type="button" variant="ghost" onClick={reset}>Back</Button></div>
        </form>}

        {(mode === 'cancel' || mode === 'refund') && <form className="space-y-3 border-t pt-4" onSubmit={e => {
          e.preventDefault()
          if (mode === 'cancel') {
            if (paid && !confirmMoney(`Cancel ${order.orderNumber} and refund ${money(left)} to the buyer through Paystack?`)) return
            cancel.mutate({ id: order._id, reason, restock })
          } else {
            if (!confirmMoney(`Refund ${money(left)} to the buyer through Paystack?`)) return
            refund.mutate({ id: order._id, reason, restock })
          }
        }}>
          <h3 className="font-medium">{mode === 'cancel' ? (paid ? `Cancel and refund ${money(left)}` : 'Cancel this order') : `Refund ${money(left)}`}</h3>
          <label className="grid gap-1.5">Reason (the buyer will see this)<Textarea required minLength={3} value={reason} onChange={e => setReason(e.target.value)} /></label>
          <label className="flex items-center gap-2"><input type="checkbox" checked={restock} onChange={e => setRestock(e.target.checked)} />{mode === 'cancel' ? 'Put the items back in stock' : 'The item came back: put it back in stock'}</label>
          {paid && <p className="text-xs text-muted-foreground">The refund goes back to the card or account the buyer paid with. Banks usually take a few working days. Refunds need the Finance or Owner role.</p>}
          <div className="flex gap-2"><Button type="submit" variant={paid ? 'destructive' : 'default'} disabled={cancel.isPending || refund.isPending}>{cancel.isPending || refund.isPending ? 'Working…' : 'Confirm'}</Button><Button type="button" variant="ghost" onClick={reset}>Back</Button></div>
        </form>}
      </div>
    </SheetContent>
  </Sheet>
}
