import { useEffect, useState } from 'react'
import { Icon } from '@iconify/react'
import { vendorApi } from '../../lib/vendorApi'
import { money } from '../../lib/config'
import { Field } from './fields'

const when = d => d ? new Date(d).toLocaleString('en-NG', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : ''
const day = d => d ? new Date(d).toLocaleDateString('en-NG', { weekday: 'long', day: 'numeric', month: 'short' }) : ''
const done = o => ['checked', 'shipped', 'delivered'].includes(o.part.status)
// An order goes: confirm you have it → bring it to ATP → ATP checks it (you're owed) → ATP ships it to the buyer.
const GROUPS = [
  ['confirm', 'To confirm', o => !o.cancelled && o.part.status === 'to_send' && !o.part.confirmedAt],
  ['bring', 'Bring to ATP', o => !o.cancelled && o.part.status === 'to_send' && !!o.part.confirmedAt],
  ['checked', 'Checked', o => !o.cancelled && done(o)],
  ['cancelled', 'Cancelled', o => o.cancelled],
]

/** Paid orders for the vendor's items: confirm, bring to ATP, and see when ATP has checked them. */
export default function VendorOrders({ support, onChange }) {
  const [orders, setOrders] = useState(null)
  const [tab, setTab] = useState('confirm')
  const [error, setError] = useState('')
  useEffect(() => { vendorApi.orders().then(list => { setOrders(list); if (!list.some(GROUPS[0][2]) && list.some(GROUPS[1][2])) setTab('bring') }).catch(e => setError(e.message)) }, [])
  // Stays current without reloading: new orders and ATP's checks show up every minute, and as
  // soon as the tab is looked at again.
  useEffect(() => {
    const refresh = () => { if (document.visibilityState === 'visible') vendorApi.orders().then(list => { setOrders(list); setError('') }).catch(() => {}) }
    const timer = setInterval(refresh, 60_000)
    document.addEventListener('visibilitychange', refresh)
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', refresh) }
  }, [])
  const update = order => { setOrders(list => list.map(o => o._id === order._id ? order : o)); onChange?.() }
  const filter = GROUPS.find(g => g[0] === tab)[2]
  const shown = (orders || []).filter(filter)
  return <>
    <h1 className="VdTitle">Orders</h1>
    <p className="VdMuted">For each paid order: confirm you have it within 24 hours, then bring it to ATP within 2 days. ATP checks it, you're owed, and ATP delivers it to the buyer.</p>
    {error && <p className="VdError">{error}</p>}
    <nav className="VdFilter">{GROUPS.map(([key, label, test]) => <button key={key} className={tab === key ? 'active' : ''} onClick={() => setTab(key)}>{label} <b>{(orders || []).filter(test).length}</b></button>)}</nav>
    {orders === null ? <p className="VdMuted">Loading…</p> : !shown.length ? <section className="VdCard VdEmpty"><Icon icon="solar:delivery-linear" /><p className="VdMuted">{tab === 'confirm' ? 'Nothing to confirm right now. New paid orders appear here and by email.' : 'Nothing here.'}</p></section>
      : <div className="VdList">{shown.map(o => <OrderCard key={o._id} order={o} support={support} onUpdated={update} />)}</div>}
  </>
}

function OrderCard({ order, support, onUpdated }) {
  const [problem, setProblem] = useState(null)
  const [state, setState] = useState({ busy: false, error: '', message: '' })
  const run = async (step, note) => {
    setState({ busy: true, error: '', message: '' })
    try { const data = await vendorApi.orderStep(order._id, step, note); setProblem(null); setState({ busy: false, error: '', message: data.message }); onUpdated(data.order) }
    catch (e) { setState({ busy: false, error: e.message, message: '' }) }
  }
  const p = order.part
  const toSend = !order.cancelled && p.status === 'to_send'
  return <article className="VdCard VdOrder">
    <header><div><small>Order</small><strong>{order.orderNumber}</strong></div><span className="VdMuted">Paid {when(order.paidAt)}</span></header>
    <ul className="VdLines">{order.lines.map((l, i) => <li key={i}>{l.image && <img src={l.image} alt="" onError={e => { e.currentTarget.style.visibility = 'hidden' }} />}<span>{l.quantity}× {l.name}{l.size ? `, size ${l.size}` : ''}{l.color ? `, ${l.color}` : ''}</span><b>{money(l.vendorPrice * l.quantity)}</b></li>)}</ul>
    {order.cancelled && <p className="VdNote warn">Cancelled. {p.droppedAt || done(order) ? 'ATP has your item and will arrange to return it.' : "Don't bring it; your stock has been put back."}</p>}
    {toSend && !p.confirmedAt && <p className="VdNote">Confirm you have it by <strong>{when(p.confirmBy)}</strong>, or the order is cancelled and the buyer refunded.</p>}
    {toSend && p.confirmedAt && <div className="VdSendTo">
      <h3>Bring it to ATP by {day(p.bringBy)}</h3>
      {support?.phone || support?.email ? <p className="VdWhere">Contact ATP to find out where: {support.phone && <a href={`tel:${support.phone.replace(/\s/g, '')}`}><Icon icon="solar:phone-linear" /> {support.phone}</a>} {support.email && <a href={`mailto:${support.email}`}><Icon icon="solar:letter-linear" /> {support.email}</a>}</p> : <p>{order.dropoff}</p>}
      {p.lastCheck && !p.lastCheck.ok && <p className="VdNote warn">It didn't pass ATP's check: {p.lastCheck.note}. Please bring a replacement.</p>}
      {p.droppedAt && <p className="VdMuted">You said you brought it on {when(p.droppedAt)}. ATP will check it and tell you.</p>}
      <p className="VdSmall">Package it neatly. ATP delivers it to the buyer as an ATP ROYALE order.</p>
    </div>}
    {done(order) && <p className="VdMuted">ATP checked it on {when(p.checkedAt)}. {order.refunded ? 'The buyer was later refunded; see Money.' : "You're owed for it: see Money."}</p>}
    {p.note && <p className="VdNote warn">You told ATP: {p.note}</p>}
    {state.message && <p className="VdNote">{state.message}</p>}
    {state.error && <p className="VdError">{state.error}</p>}
    {toSend && <div className="VdOrderActions">
      {!p.confirmedAt && <button className="VdButton" disabled={state.busy} onClick={() => run('have-it')}><Icon icon="solar:check-circle-linear" /> I have it</button>}
      {p.confirmedAt && !p.droppedAt && <button className="VdButton" disabled={state.busy} onClick={() => run('dropped')}><Icon icon="solar:delivery-linear" /> I've brought it to ATP</button>}
      <button className="VdLink" onClick={() => setProblem('')}>{p.confirmedAt ? 'Problem with this order?' : "Can't supply it?"}</button>
    </div>}
    {problem !== null && <div className="VdForm">
      <Field label="What's the problem?"><textarea value={problem} onChange={e => setProblem(e.target.value)} placeholder="e.g. out of stock in that size, it will be a day late" /></Field>
      <div className="VdOrderActions"><button className="VdButton" disabled={state.busy || problem.trim().length < 5} onClick={() => run('problem', problem)}>Tell ATP</button><button className="VdLink" onClick={() => setProblem(null)}>Cancel</button></div>
      {support?.phone && <p className="VdSmall">Urgent? Call ATP on <a href={`tel:${support.phone}`}>{support.phone}</a>.</p>}
    </div>}
  </article>
}
