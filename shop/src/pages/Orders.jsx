import { useEffect, useMemo, useState } from 'react'
import { Icon } from '@iconify/react'
import { Link, useLocation } from 'react-router-dom'
import { confirmReceived, getMyComplaints, getMyOrders, getUser, reportProblem, uploadProofPhoto } from '../lib/api'
import { useStoreData } from '../store/data'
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
const METHOD = { abuja: 'Delivery in Abuja', nationwide: 'Delivery', collection: 'Collect from ATP' }
// Where it's going, in the buyer's words: "Delivery to Lagos Island", or collection.
const deliveryLabel = order => order.deliveryMethod === 'collection' ? 'Collect from ATP' : order.delivery?.city || order.delivery?.state ? `Delivery to ${order.delivery.city || order.delivery.state}` : METHOD[order.deliveryMethod] || 'Delivery'
const dayName = value => new Date(value).toLocaleDateString('en-NG', { weekday: 'short', day: 'numeric', month: 'short' })
const when = (order, label) => order.history?.find(h => h.status === label)?.at

/** Where a paid order is: paid, being prepared, on its way (or ready to collect), delivered. */
function OrderTracker({ order }) {
  const collecting = order.deliveryMethod === 'collection'
  const step = { Processing: 1, Shipped: 2, Delivered: 3 }[order.status] ?? 0
  const paidAt = order.paidAt || when(order, 'Payment received')
  const leavesBy = paidAt ? new Date(new Date(paidAt).getTime() + (order.shipsWithinDays || 1) * DAY) : null
  const steps = [
    ['Paid', paidAt],
    ['Being prepared', null],
    [collecting ? 'Ready to collect' : 'On its way', when(order, 'On its way')],
    [collecting ? 'Collected' : 'Delivered', order.deliveredAt || when(order, 'Delivered')],
  ]
  const now = step === 1 ? (leavesBy ? `We're getting your order ready. It usually ${collecting ? 'is ready to collect' : 'leaves ATP'} by ${dayName(leavesBy)}.` : "We're getting your order ready.")
    : step === 2 ? (collecting ? 'Your order is ready. Bring your order reference when you collect it.' : 'Your order is on its way to you.')
    : step === 3 ? `${collecting ? 'Collected' : 'Delivered'} on ${orderDate(steps[3][1])}.` : ''
  return <div className="RoyaleTracker">
    <ol aria-label="Order progress">{steps.map(([label, at], i) => <li key={label} className={i < step ? 'done' : i === step ? 'current' : ''} aria-current={i === step ? 'step' : undefined}><i aria-hidden="true" /><span>{label}</span>{at && i <= step && <small>{dayName(at)}</small>}</li>)}</ol>
    {now && <p>{now}</p>}
    {step === 3 && order.deliveryProof?.photo && <a className="RoyaleProofLink" href={order.deliveryProof.photo} target="_blank" rel="noreferrer"><img src={order.deliveryProof.photo} alt="Photo taken when your order was handed over" /><span>Delivery photo</span></a>}
  </div>
}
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
  const [loaded, setState] = useState('loading')
  const state = user ? loaded : 'guest'
  const [filter, setFilter] = useState('All orders')
  const [complaints, setComplaints] = useState([])
  const loadComplaints = () => getMyComplaints().then(setComplaints).catch(() => {})

  useEffect(() => {
    const sync = () => setUser(getUser())
    window.addEventListener('atp-auth-change', sync)
    return () => window.removeEventListener('atp-auth-change', sync)
  }, [])

  useEffect(() => {
    if (!user) return
    let active = true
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

      <div className="RoyaleOrderList">{visible.map(order => <OrderCard key={order._id || order.orderNumber} order={order} complaints={complaints.filter(c => (c.order?._id || c.order) === order._id)} onReported={loadComplaints} onUpdated={updated => setOrders(list => list.map(o => o._id === updated._id ? updated : o))} />)}</div>
    </>}

    <p className="RoyaleOrdersFoot">Need help with an order? See <Link to="/help">Help and returns</Link> or <a href={`${CLIENT_URL}/contact`}>contact ATP</a>.</p>
  </div>
}

function OrderCard({ order, complaints, onReported, onUpdated }) {
  const { settings } = useStoreData()
  const reportDays = settings?.problemReportDays || 30
  const status = orderStatus(order)
  const paid = order.paymentStatus === 'Paid'
  const open = complaints.find(c => c.status === 'open')
  const deliveredAt = order.deliveredAt ? new Date(order.deliveredAt).getTime() : 0
  // Problems can be reported on paid orders, and after delivery for the shop's window (30 days unless changed).
  const [now] = useState(Date.now)
  const canReport = paid && !open && (!deliveredAt || now - deliveredAt <= reportDays * DAY)
  // Once it's arrived, the buyer tells us it's right. That's what lets ATP pay its suppliers.
  const canConfirm = paid && !open && !order.receivedAt && ['Shipped', 'Delivered'].includes(order.status)
  const [confirming, setConfirming] = useState({ asking: false, busy: false, error: '' })
  const confirm = async () => {
    setConfirming({ asking: true, busy: true, error: '' })
    try { onUpdated((await confirmReceived(order._id)).order); setConfirming({ asking: false, busy: false, error: '' }) }
    catch (error) { setConfirming({ asking: true, busy: false, error: error.message }) }
  }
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
      <div className="RoyaleOrderTotal"><small>Order total</small><strong>{money(order.total)}</strong>{order.deliveryMethod && <small>{deliveryLabel(order)}: {order.deliveryFee ? money(order.deliveryFee) : 'free'}</small>}</div>
    </div>
    <div className="RoyaleOrderExtras">
      {paid && ['Processing', 'Shipped', 'Delivered'].includes(order.status) && <OrderTracker order={order} />}
      {order.refund?.status === 'pending' && <p className="RoyaleOrderNote">A refund of {money(order.refund.amount)} is on its way to the card or account you paid with. Banks usually take 3–10 working days.</p>}
      {(order.refund?.status === 'processed' || order.paymentStatus === 'Refunded') && <p className="RoyaleOrderNote">Refunded {money(order.refund?.amount || order.total)}{order.refund?.processedAt ? ` on ${orderDate(order.refund.processedAt)}` : ''}.</p>}
      {order.refund?.status === 'failed' && <p className="RoyaleOrderNote warn">Your refund didn't go through first time. The ATP team has been told and will sort it out.</p>}
      {order.status === 'Cancelled' && order.cancelReason && <p className="RoyaleOrderNote">Cancelled: {order.cancelReason}</p>}
      {(order.itemRefunds || []).map((r, i) => <p key={i} className={`RoyaleOrderNote ${r.status === 'failed' ? 'warn' : ''}`}>{r.status === 'failed' ? `The refund for ${r.name} didn't go through first time. The ATP team has been told and will sort it out.` : `${r.quantity > 1 ? `${r.quantity}× ` : ''}${r.name}: ${r.status === 'processed' ? 'refunded' : 'refund on its way'}, ${money(r.amount)}.`}</p>)}
      {order.receivedAt && <p className="RoyaleOrderNote">You confirmed you received this order on {orderDate(order.receivedAt)}.</p>}
      {complaints.map(c => <p key={c._id} className={`RoyaleOrderNote ${c.status === 'open' ? 'warn' : ''}`}>{c.status === 'open' ? `Problem reported on ${orderDate(c.createdAt)}. We'll reply by ${orderDate(c.respondBy)}.` : `Problem report ${c.status === 'resolved' ? 'answered' : 'closed'}: ${c.resolution || 'see your email.'}`}</p>)}
      {canConfirm && confirming.asking && <div className="RoyaleConfirm"><p>Have you received everything in this order, and is it right?</p><div><button type="button" className="RoyaleButton" disabled={confirming.busy} onClick={confirm}>{confirming.busy ? 'Saving…' : "Yes, it's all fine"}</button> <button type="button" className="RoyaleLinkButton" onClick={() => setConfirming({ asking: false, busy: false, error: '' })}>Not yet</button></div>{confirming.error && <p className="RoyaleCheckoutError">{confirming.error}</p>}<small>If something is wrong, report a problem below instead.</small></div>}
      <div className="RoyaleOrderActions">
        {canConfirm && !confirming.asking && <button type="button" className="RoyaleButton RoyaleConfirmButton" onClick={() => setConfirming({ asking: true, busy: false, error: '' })}>I got it and it's fine</button>}
        {order.history?.length > 0 && <button type="button" className="RoyaleLinkButton" onClick={() => setShowHistory(v => !v)}>{showHistory ? 'Hide history' : 'Order history'}</button>}
        {canReport && <ReportProblem order={order} onReported={onReported} />}
      </div>
      {order.history?.length > 0 && showHistory && <ol className="RoyaleTimeline">{order.history.map((h, i) => <li key={i}><time>{orderTime(h.at)}</time><span>{h.status}</span></li>)}</ol>}
    </div>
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
  const [photos, setPhotos] = useState([])
  const [wants, setWants] = useState('')
  const [uploading, setUploading] = useState(false)
  const [state, setState] = useState({ sending: false, error: '' })
  // Faulty, wrong or misdescribed items need photos as proof; a missing parcel doesn't.
  const needsPhotos = ['faulty', 'not_as_described', 'wrong_item'].includes(type)
  const addPhotos = async event => {
    const files = [...event.target.files].slice(0, 4 - photos.length)
    event.target.value = ''
    setUploading(true); setState(s => ({ ...s, error: '' }))
    try { for (const file of files) { const { imageUrl } = await uploadProofPhoto(file); setPhotos(list => [...list, imageUrl]) } }
    catch (error) { setState(s => ({ ...s, error: error.message })) }
    finally { setUploading(false) }
  }
  if (!open) return <button type="button" className="RoyaleLinkButton" onClick={() => setOpen(true)}>Report a problem with this order</button>
  const send = async event => {
    event.preventDefault()
    setState({ sending: true, error: '' })
    if (needsPhotos && !photos.length) { setState({ sending: false, error: 'Add at least one photo of the item showing the problem.' }); return }
    if (needsPhotos && !wants) { setState({ sending: false, error: 'Choose a replacement or a refund.' }); return }
    try { await reportProblem(order._id, { type, message, photos, wants: needsPhotos ? wants : '' }); setOpen(false); onReported() }
    catch (error) { setState({ sending: false, error: error.message }) ; return }
    setState({ sending: false, error: '' })
  }
  return <form className="RoyaleProblem" onSubmit={send}>
    <label>What went wrong?<select value={type} onChange={e => setType(e.target.value)}>{PROBLEMS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
    <label>Tell us more<textarea required minLength={10} maxLength={2000} value={message} onChange={e => setMessage(e.target.value)} placeholder="What happened? For example: the strings snapped on first use." /></label>
    {needsPhotos && <fieldset className="RoyaleWants"><legend>What would you like?</legend><label><input type="radio" name="wants" checked={wants === 'replacement'} onChange={() => setWants('replacement')} /> A replacement</label><label><input type="radio" name="wants" checked={wants === 'refund'} onChange={() => setWants('refund')} /> A full refund</label></fieldset>}
    <div className="RoyaleProofPhotos"><span>Photos {needsPhotos ? '(at least one, showing the problem)' : '(optional)'}</span><div>{photos.map(url => <figure key={url}><img src={url} alt="" /><button type="button" aria-label="Remove photo" onClick={() => setPhotos(list => list.filter(u => u !== url))}>×</button></figure>)}{photos.length < 4 && <label className="RoyaleAddPhoto">{uploading ? 'Uploading…' : '+ Add photo'}<input type="file" accept="image/jpeg,image/png,image/webp" multiple hidden disabled={uploading} onChange={addPhotos} /></label>}</div></div>
    {state.error && <p className="RoyaleCheckoutError">{state.error}</p>}
    <div><button className="RoyaleButton" disabled={state.sending || uploading}>{state.sending ? 'Sending…' : 'Send to ATP'}</button> <button type="button" className="RoyaleLinkButton" onClick={() => setOpen(false)}>Cancel</button></div>
    <small>We reply within 15 working days, usually much sooner. We collect faulty items and give you the replacement or refund you choose.</small>
  </form>
}
