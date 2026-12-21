import { useEffect, useState } from 'react'
import { Icon } from '@iconify/react'
import { vendorApi } from '../../lib/vendorApi'
import { money } from '../../lib/config'

const when = d => d ? new Date(d).toLocaleString('en-NG', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : ''
const GROUPS = [
  ['to_send', 'To send', o => !o.cancelled && o.part.status === 'to_send'],
  ['shipped', 'On the way', o => !o.cancelled && o.part.status === 'shipped'],
  ['delivered', 'Delivered', o => !o.cancelled && o.part.status === 'delivered'],
  ['cancelled', 'Cancelled', o => o.cancelled],
]

/** Paid orders for the vendor's items: who to send to, and marking them sent and delivered. */
export default function VendorOrders({ support, onChange }) {
  const [orders, setOrders] = useState(null)
  const [tab, setTab] = useState('to_send')
  const [error, setError] = useState('')
  const load = () => vendorApi.orders().then(setOrders).catch(e => setError(e.message))
  useEffect(() => { load() }, [])
  const update = order => { setOrders(list => list.map(o => o._id === order._id ? order : o)); onChange?.() }
  const filter = GROUPS.find(g => g[0] === tab)[2]
  const shown = (orders || []).filter(filter)
  return <>
    <h1 className="VdTitle">Orders</h1>
    {error && <p className="VdError">{error}</p>}
    <nav className="VdFilter">{GROUPS.map(([key, label, test]) => <button key={key} className={tab === key ? 'active' : ''} onClick={() => setTab(key)}>{label} <b>{(orders || []).filter(test).length}</b></button>)}</nav>
    {orders === null ? <p className="VdMuted">Loading…</p> : !shown.length ? <section className="VdCard VdEmpty"><Icon icon="solar:delivery-linear" /><p className="VdMuted">{tab === 'to_send' ? 'Nothing to send right now. New paid orders appear here and by email.' : 'Nothing here.'}</p></section>
      : <div className="VdList">{shown.map(o => <OrderCard key={o._id} order={o} support={support} onUpdated={update} />)}</div>}
  </>
}

function OrderCard({ order, support, onUpdated }) {
  const [confirm, setConfirm] = useState('')
  const [problem, setProblem] = useState(null)
  const [state, setState] = useState({ busy: false, error: '', message: '' })
  const run = async (step, note) => {
    setState({ busy: true, error: '', message: '' })
    try { const data = await vendorApi.orderStep(order._id, step, note); setConfirm(''); setProblem(null); setState({ busy: false, error: '', message: data.message }); onUpdated(data.order) }
    catch (e) { setState({ busy: false, error: e.message, message: '' }) }
  }
  const d = order.delivery
  return <article className="VdCard VdOrder">
    <header><div><small>Order</small><strong>{order.orderNumber}</strong></div><span className="VdMuted">Paid {when(order.paidAt)}</span></header>
    <ul className="VdLines">{order.lines.map((l, i) => <li key={i}>{l.image && <img src={l.image} alt="" />}<span>{l.quantity}× {l.name}{l.size ? `, size ${l.size}` : ''}{l.color ? `, ${l.color}` : ''}</span><b>{money(l.vendorPrice * l.quantity)}</b></li>)}</ul>
    {order.cancelled ? <p className="VdNote warn">{order.part.status === 'shipped' ? "Cancelled after you sent it. ATP will contact you about getting it back." : "Cancelled. Don't send it; your stock has been put back."}</p>
      : d && <div className="VdSendTo">
        <h3>{order.deliveryMethod === 'collection' ? 'Bring to ATP for the buyer to collect' : 'Send to'}</h3>
        <p><strong>{d.name}</strong> · <a href={`tel:${d.phone}`}>{d.phone}</a></p>
        {order.deliveryMethod !== 'collection' && <p>{d.address}</p>}
        {d.note && <p className="VdMuted">Note: {d.note}</p>}
        <p className="VdSmall">Package it as an ATP ROYALE order. Don't add your own business details for the buyer.</p>
      </div>}
    {order.part.status === 'delivered' && <p className="VdMuted">Delivered {when(order.part.deliveredAt)}. {order.refunded ? 'The buyer was refunded; see Money.' : order.receivedAt ? `The buyer confirmed they got it on ${when(order.receivedAt)}. This sale is in your Money tab.` : "Waiting for the buyer to confirm they got it. You're owed once they do."}</p>}
    {order.part.note && <p className="VdNote warn">You told ATP: {order.part.note}</p>}
    {state.message && <p className="VdNote">{state.message}</p>}
    {state.error && <p className="VdError">{state.error}</p>}
    {!order.cancelled && order.part.status !== 'delivered' && <div className="VdOrderActions">
      {confirm ? <><span>{confirm === 'shipped' ? 'Confirm you have sent this order?' : 'Confirm the buyer has received it?'}</span><button className="VdButton" disabled={state.busy} onClick={() => run(confirm)}>Yes</button><button className="VdLink" onClick={() => setConfirm('')}>No</button></>
        : <>{order.part.status === 'to_send' && <button className="VdButton" onClick={() => setConfirm('shipped')}><Icon icon="solar:delivery-linear" /> I've sent it</button>}
          <button className={order.part.status === 'to_send' ? 'VdButton VdButtonGhost' : 'VdButton'} onClick={() => setConfirm('delivered')}><Icon icon="solar:check-circle-linear" /> It's been delivered</button>
          <button className="VdLink" onClick={() => setProblem('')}>Problem with this order?</button></>}
    </div>}
    {problem !== null && <div className="VdForm">
      <label className="VdField"><span>What's the problem?</span><textarea value={problem} onChange={e => setProblem(e.target.value)} placeholder="e.g. out of stock in that size, can't reach the buyer" /></label>
      <div className="VdOrderActions"><button className="VdButton" disabled={state.busy || problem.trim().length < 5} onClick={() => run('problem', problem)}>Tell ATP</button><button className="VdLink" onClick={() => setProblem(null)}>Cancel</button></div>
      {support?.phone && <p className="VdSmall">Urgent? Call ATP on <a href={`tel:${support.phone}`}>{support.phone}</a>.</p>}
    </div>}
  </article>
}
