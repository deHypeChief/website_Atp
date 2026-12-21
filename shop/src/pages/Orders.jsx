import { useEffect, useMemo, useState } from 'react'
import { Icon } from '@iconify/react'
import { Link, useLocation } from 'react-router-dom'
import { getMyComplaints, getMyOrders, getUser, reportProblem } from '../lib/api'
import { clientAuthUrl } from '../lib/auth'
import { CLIENT_URL, money } from '../lib/config'

const orderStatus = order => (order.status || order.paymentStatus || 'Processing').toString()
const orderTime = value => new Date(value).toLocaleString('en-NG', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })
const DAY = 24 * 60 * 60 * 1000
const PROBLEMS = [
  ['not_received', "It hasn't arrived"],
  ['faulty', 'It is faulty or damaged'],
  ['not_as_described', "It isn't as described"],
  ['wrong_item', 'I got the wrong item or size'],
  ['other', 'Something else'],
]
const METHOD = { abuja: 'Delivery in Abuja', nationwide: 'Delivery outside Abuja', collection: 'Collect from ATP' }
const orderDate = value => value && !Number.isNaN(new Date(value).getTime())
  ? new Date(value).toLocaleDateString('en-NG', { day: 'numeric', month: 'short', year: 'numeric' })
  : 'Date unavailable'

/**
 * Order history for the signed-in player. This is the club's order desk — the ATP dashboard
 * links here rather than keeping a second copy of the same list.
 */
export default function Orders() {
  const location = useLocation()
  const [user, setUser] = useState(getUser)
  const [orders, setOrders] = useState([])
  const [state, setState] = useState('loading')
  const [filter, setFilter] = useState('All orders')
  const [complaints, setComplaints] = useState([])
  const loadComplaints = () => getMyComplaints().then(setComplaints).catch(() => {})

  useEffect(() => {
    const sync = () => setUser(getUser())
    window.addEventListener('atp-auth-change', sync)
    return () => window.removeEventListener('atp-auth-change', sync)
  }, [])

  useEffect(() => {
    if (!user) { setState('guest'); return }
    let active = true
    setState('loading')
    getMyOrders()
      .then(list => { if (active) { setOrders(list); setState('ready'); loadComplaints() } })
      .catch(() => { if (active) setState('error') })
    return () => { active = false }
  }, [user])

  const filters = useMemo(() => ['All orders', ...new Set(orders.map(orderStatus))], [orders])
  const visible = filter === 'All orders' ? orders : orders.filter(order => orderStatus(order) === filter)
  const paid = orders.filter(order => (order.paymentStatus || '').toLowerCase() === 'paid').length
  const spent = orders.reduce((total, order) => total + Number(order.total || 0), 0)

  return <div className="RoyaleOrders RoyaleShell">
    <header className="RoyaleOrdersHead">
      <p>ATP ROYALE / ORDER DESK</p>
      <h1>Your orders.</h1>
      <span>Every ATP ROYALE purchase, from payment through to delivery.</span>
    </header>

    {state === 'guest' && <div className="RoyaleOrdersState">
      <Icon icon="solar:user-rounded-linear" />
      <h2>Sign in to see your orders.</h2>
      <p>Your ATP player account carries your full purchase history.</p>
      <Link className="RoyaleButton" to={clientAuthUrl('login', `${location.pathname}${location.search}`)}>Sign in <Icon icon="solar:arrow-right-linear" /></Link>
    </div>}

    {state === 'loading' && <div className="RoyaleOrdersLoading">{Array.from({ length: 3 }, (_, index) => <i key={index} />)}</div>}

    {state === 'error' && <div className="RoyaleOrdersState">
      <Icon icon="solar:danger-circle-linear" />
      <h2>Orders are unavailable.</h2>
      <p>We could not load your order history. Refresh the page to try again.</p>
    </div>}

    {state === 'ready' && !orders.length && <div className="RoyaleOrdersState">
      <Icon icon="solar:bag-cross-linear" />
      <h2>No orders yet.</h2>
      <p>Court essentials and ATP ROYALE club pieces are waiting in the collection.</p>
      <Link className="RoyaleButton" to="/catalog">Shop the collection <Icon icon="solar:arrow-right-linear" /></Link>
    </div>}

    {state === 'ready' && orders.length > 0 && <>
      <section className="RoyaleOrderMetrics" aria-label="Order summary">
        <article><Icon icon="solar:box-linear" /><div><small>All orders</small><strong>{String(orders.length).padStart(2, '0')}</strong></div></article>
        <article><Icon icon="solar:verified-check-linear" /><div><small>Paid orders</small><strong>{String(paid).padStart(2, '0')}</strong></div></article>
        <article><Icon icon="solar:wallet-money-linear" /><div><small>Total value</small><strong>{money(spent)}</strong></div></article>
      </section>

      <nav className="RoyaleOrderFilters" aria-label="Filter orders by status">
        {filters.map(status => <button type="button" key={status} className={filter === status ? 'active' : ''} onClick={() => setFilter(status)}>{status}</button>)}
      </nav>

      <div className="RoyaleOrderList">{visible.map(order => <OrderCard key={order._id || order.orderNumber} order={order} complaints={complaints.filter(c => (c.order?._id || c.order) === order._id)} onReported={loadComplaints} />)}</div>
    </>}

    <p className="RoyaleOrdersFoot">Need help with an order? <a href={`${CLIENT_URL}/contact`}>Contact ATP</a>.</p>
  </div>
}

function OrderCard({ order, complaints, onReported }) {
  const status = orderStatus(order)
  const paid = order.paymentStatus === 'Paid'
  const open = complaints.find(c => c.status === 'open')
  const deliveredAt = order.deliveredAt ? new Date(order.deliveredAt).getTime() : 0
  // Problems can be reported on paid orders, and after delivery for 30 days.
  const [now] = useState(Date.now)
  const canReport = paid && !open && (!deliveredAt || now - deliveredAt <= 30 * DAY)
  const [showHistory, setShowHistory] = useState(false)
  const items = order.items || []
  const count = items.reduce((total, item) => total + Number(item.quantity || 1), 0)
  const address = order.deliveryMethod === 'collection' ? 'Collect from ATP' : typeof order.delivery?.address === 'string' && order.delivery.address ? order.delivery.address : 'Delivery details saved'
  return <article className="RoyaleOrderCard">
    <header>
      <div><small>Order reference</small><strong>{order.orderNumber || order._id?.slice(-8) || 'ATP order'}</strong></div>
      <span className={`RoyaleOrderStatus ${status.toLowerCase().replaceAll(' ', '-')}`}><i />{status}</span>
    </header>
    <div className="RoyaleOrderBody">
      <div>
        <time>{orderDate(order.createdAt)}</time>
        <ul>{items.map((item, index) => <li key={`${item.name}-${index}`}><span>{item.quantity || 1}× {item.name || 'ATP product'}</span><b>{money((item.price || 0) * (item.quantity || 1))}</b></li>)}</ul>
      </div>
      <div className="RoyaleOrderTotal"><small>Order total</small><strong>{money(order.total)}</strong>{order.deliveryMethod && <small>{METHOD[order.deliveryMethod] || 'Delivery'}: {order.deliveryFee ? money(order.deliveryFee) : 'free'}</small>}</div>
    </div>
    {order.refund?.status === 'pending' && <p className="RoyaleOrderNote">A refund of {money(order.refund.amount)} is on its way to the card or account you paid with. Banks usually take 3–10 working days.</p>}
    {(order.refund?.status === 'processed' || order.paymentStatus === 'Refunded') && <p className="RoyaleOrderNote">Refunded {money(order.refund?.amount || order.total)}{order.refund?.processedAt ? ` on ${orderDate(order.refund.processedAt)}` : ''}.</p>}
    {order.refund?.status === 'failed' && <p className="RoyaleOrderNote warn">Your refund didn't go through first time. The ATP team has been told and will sort it out.</p>}
    {order.status === 'Cancelled' && order.cancelReason && <p className="RoyaleOrderNote">Cancelled: {order.cancelReason}</p>}
    {complaints.map(c => <p key={c._id} className={`RoyaleOrderNote ${c.status === 'open' ? 'warn' : ''}`}>{c.status === 'open' ? `Problem reported on ${orderDate(c.createdAt)}. We'll reply by ${orderDate(c.respondBy)}.` : `Problem report ${c.status === 'resolved' ? 'answered' : 'closed'}: ${c.resolution || 'see your email.'}`}</p>)}
    {order.history?.length > 0 && <><button type="button" className="RoyaleLinkButton" onClick={() => setShowHistory(v => !v)}>{showHistory ? 'Hide progress' : 'Show progress'}</button>{showHistory && <ol className="RoyaleTimeline">{order.history.map((h, i) => <li key={i}><time>{orderTime(h.at)}</time><span>{h.status}{h.note ? ` — ${h.note}` : ''}</span></li>)}</ol>}</>}
    {canReport && <ReportProblem order={order} onReported={onReported} />}
    <footer>
      <span><Icon icon="solar:bag-4-linear" />{count} {count === 1 ? 'item' : 'items'}</span>
      <span><Icon icon="solar:card-linear" />Payment: {order.paymentStatus || 'Pending'}</span>
      <span><Icon icon="solar:map-point-linear" />{address}</span>
    </footer>
  </article>
}

function ReportProblem({ order, onReported }) {
  const [open, setOpen] = useState(false)
  const [type, setType] = useState(order.status === 'Delivered' ? 'faulty' : 'not_received')
  const [message, setMessage] = useState('')
  const [state, setState] = useState({ sending: false, error: '' })
  if (!open) return <button type="button" className="RoyaleLinkButton" onClick={() => setOpen(true)}>Report a problem with this order</button>
  const send = async event => {
    event.preventDefault()
    setState({ sending: true, error: '' })
    try { await reportProblem(order._id, { type, message }); setOpen(false); onReported() }
    catch (error) { setState({ sending: false, error: error.message }) ; return }
    setState({ sending: false, error: '' })
  }
  return <form className="RoyaleProblem" onSubmit={send}>
    <label>What went wrong?<select value={type} onChange={e => setType(e.target.value)}>{PROBLEMS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
    <label>Tell us more<textarea required minLength={10} maxLength={2000} value={message} onChange={e => setMessage(e.target.value)} placeholder="What happened, and what you'd like us to do (refund, exchange, resend)." /></label>
    {state.error && <p className="RoyaleCheckoutError">{state.error}</p>}
    <div><button className="RoyaleButton" disabled={state.sending}>{state.sending ? 'Sending…' : 'Send to ATP'}</button> <button type="button" className="RoyaleLinkButton" onClick={() => setOpen(false)}>Cancel</button></div>
    <small>We reply within 15 working days, usually much sooner.</small>
  </form>
}
