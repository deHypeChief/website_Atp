import { useEffect, useMemo, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { confirmReceived, deviceOrders, getMyComplaints, getMyOrders, getUser, guestOrderPath, reportProblem, uploadProofPhoto } from '../lib/api'
import FindOrder from '../components/FindOrder'
import { useStoreData } from '../store/data'
import { accountPath } from '../lib/auth'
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
  return <div className="Tracker">
    <ol aria-label="Order progress">{steps.map(([label, at], i) => <li key={label} className={i < step ? 'done' : i === step ? 'now' : ''} aria-current={i === step ? 'step' : undefined}><span>{label}</span>{at && i <= step && <small>{dayName(at)}</small>}</li>)}</ol>
    {now && <p>{now}</p>}
    {step === 3 && order.deliveryProof?.photo && <a className="Proof" href={order.deliveryProof.photo} target="_blank" rel="noreferrer"><img src={order.deliveryProof.photo} alt="Photo taken when your order was handed over" /><span>See the delivery photo</span></a>}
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

  return <div className="Wrap Orders">
    <header className="PageHead"><h1>Your orders</h1>{state === 'ready' && orders.length > 0 && <p>{orders.length} {orders.length === 1 ? 'order' : 'orders'}</p>}</header>

    {state === 'guest' && <GuestOrders signIn={accountPath(`${location.pathname}${location.search}`)} />}
    {state === 'loading' && <div className="OrderList" aria-busy="true">{[0, 1].map(i => <div className="OrderSkeleton" key={i} />)}</div>}
    {state === 'error' && <div className="Empty" role="alert"><h2>Your orders didn&apos;t load.</h2><p>Check your connection and refresh the page.</p></div>}
    {state === 'ready' && !orders.length && <div className="Empty"><h2>No orders yet.</h2><p>When you buy something, you can follow it here from payment to delivery.</p><Link className="Btn" to="/catalog">Shop the collection</Link></div>}

    {state === 'ready' && orders.length > 0 && <>
      {filters.length > 2 && <nav className="Tabs" aria-label="Show orders">{filters.map(status => <button type="button" key={status} aria-pressed={filter === status} onClick={() => setFilter(status)}>{status}</button>)}</nav>}
      <div className="OrderList">{visible.map(order => <OrderCard key={order._id || order.orderNumber} order={order} complaints={complaints.filter(c => (c.order?._id || c.order) === order._id)} onReported={loadComplaints} onUpdated={updated => setOrders(list => list.map(o => o._id === updated._id ? updated : o))} />)}</div>
    </>}

    <p className="Quiet OrdersFoot">Questions about an order? See <Link to="/help">Help and returns</Link> or <a href={`${CLIENT_URL}/contact`}>contact ATP</a>.</p>
  </div>
}

/** Signed out: sign in, open an order placed on this device, or have the links emailed. */
function GuestOrders({ signIn }) {
  const [mine, setMine] = useState(deviceOrders)
  const forget = () => { try { localStorage.removeItem('atp-guest-orders') } catch { /* nothing saved */ } setMine([]) }
  return <div className="GuestOrders">
    <section className="Empty">
      <h2>Sign in to see your orders.</h2>
      <p>Orders are saved to your shopper account, or to your ATP membership account if you have one.</p>
      <Link className="Btn" to={signIn}>Sign in</Link>
    </section>
    {mine.length > 0 && <section className="DeviceOrders" aria-labelledby="device-orders">
      <h2 id="device-orders">Bought on this device</h2>
      <ul>{mine.map(o => <li key={o.id}><Link to={guestOrderPath(o.id, o.key)}><strong>Order {o.orderNumber}</strong><span>{o.total ? money(o.total) : ''}</span></Link></li>)}</ul>
      <button type="button" className="LinkBtn" onClick={forget}>Forget these on this device</button>
    </section>}
    <FindOrder />
  </div>
}

export function OrderCard({ order, complaints, onReported, onUpdated, accessKey }) {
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
    try { onUpdated((await confirmReceived(order._id, accessKey)).order); setConfirming({ asking: false, busy: false, error: '' }) }
    catch (error) { setConfirming({ asking: true, busy: false, error: error.message }) }
  }
  const [showHistory, setShowHistory] = useState(false)
  const items = order.items || []
  const count = items.reduce((total, item) => total + Number(item.quantity || 1), 0)
  const address = order.deliveryMethod === 'collection' ? 'Collect from ATP' : typeof order.delivery?.address === 'string' && order.delivery.address ? order.delivery.address : 'Delivery details saved'
  return <article className="Order">
    <header>
      <div><h2>Order {order.orderNumber || order._id?.slice(-8)}</h2><p>Placed {orderDate(order.createdAt)}, {count} {count === 1 ? 'item' : 'items'}</p></div>
      <span className={`Status ${status.toLowerCase().replaceAll(' ', '-')}`}>{status}</span>
    </header>
    {paid && ['Processing', 'Shipped', 'Delivered'].includes(order.status) && <OrderTracker order={order} />}
    <ul className="OrderItems">{items.map((item, index) => <li key={`${item.name}-${index}`}><span>{item.quantity > 1 ? `${item.quantity} × ` : ''}{item.name || 'Item'}{(item.size || item.color) && <small>{[item.color, item.size && `Size ${item.size}`].filter(Boolean).join(', ')}</small>}</span><b>{money((item.price || 0) * (item.quantity || 1))}</b></li>)}
      {order.deliveryMethod && <li className="Fee"><span>{deliveryLabel(order)}</span><b>{order.deliveryFee ? money(order.deliveryFee) : 'Free'}</b></li>}
      <li className="Total"><span>Total</span><b>{money(order.total)}</b></li>
    </ul>
    {order.deliveryMethod !== 'collection' && address !== 'Delivery details saved' && <p className="OrderAddress">To: {address}</p>}
    <div className="Notes">
      {order.refund?.status === 'pending' && <p>A refund of {money(order.refund.amount)} is on its way to the card or account you paid with. Banks usually take 3 to 10 working days.</p>}
      {(order.refund?.status === 'processed' || order.paymentStatus === 'Refunded') && <p>Refunded {money(order.refund?.amount || order.total)}{order.refund?.processedAt ? ` on ${orderDate(order.refund.processedAt)}` : ''}.</p>}
      {order.refund?.status === 'failed' && <p className="warn">Your refund didn&apos;t go through the first time. The ATP team has been told and will sort it out.</p>}
      {order.status === 'Cancelled' && order.cancelReason && <p>Cancelled: {order.cancelReason}</p>}
      {(order.itemRefunds || []).map((r, i) => <p key={i} className={r.status === 'failed' ? 'warn' : undefined}>{r.status === 'failed' ? `The refund for ${r.name} didn't go through the first time. The ATP team has been told and will sort it out.` : `${r.quantity > 1 ? `${r.quantity} × ` : ''}${r.name}: ${r.status === 'processed' ? 'refunded' : 'refund on its way'}, ${money(r.amount)}.`}</p>)}
      {order.receivedAt && <p>You confirmed it arrived on {orderDate(order.receivedAt)}.</p>}
      {complaints.map(c => <p key={c._id} className={c.status === 'open' ? 'warn' : undefined}>{c.status === 'open' ? `You made a return claim on ${orderDate(c.createdAt)}. Claims are processed within 30 days; we aim to reply by ${orderDate(c.respondBy)}.` : `Our answer to your return claim: ${c.resolution || 'see your email.'}`}</p>)}
    </div>
    {canConfirm && confirming.asking && <div className="Confirm"><p>Has everything arrived, and is it all right?</p><div><button type="button" className="Btn" disabled={confirming.busy} onClick={confirm}>{confirming.busy ? 'Saving…' : 'Yes, it all arrived'}</button><button type="button" className="LinkBtn" onClick={() => setConfirming({ asking: false, busy: false, error: '' })}>Not yet</button></div>{confirming.error && <p className="FormNote" role="alert">{confirming.error}</p>}<small>If something is wrong, report a problem instead.</small></div>}
    <div className="OrderActions">
      {canConfirm && !confirming.asking && <button type="button" className="Btn Ghost" onClick={() => setConfirming({ asking: true, busy: false, error: '' })}>It arrived</button>}
      {canReport && <ReportProblem order={order} onReported={onReported} accessKey={accessKey} />}
      {order.history?.length > 0 && <button type="button" className="LinkBtn" aria-expanded={showHistory} onClick={() => setShowHistory(v => !v)}>{showHistory ? 'Hide order history' : 'Order history'}</button>}
    </div>
    {order.history?.length > 0 && showHistory && <ol className="History">{order.history.map((h, i) => <li key={i}><time>{orderTime(h.at)}</time><span>{h.status}</span></li>)}</ol>}
  </article>
}

function ReportProblem({ order, onReported, accessKey }) {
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
    try { for (const file of files) { const { imageUrl } = await uploadProofPhoto(file, order._id, accessKey); setPhotos(list => [...list, imageUrl]) } }
    catch (error) { setState(s => ({ ...s, error: error.message })) }
    finally { setUploading(false) }
  }
  if (!open) return <button type="button" className="LinkBtn" onClick={() => setOpen(true)}>Make a return claim</button>
  const send = async event => {
    event.preventDefault()
    setState({ sending: true, error: '' })
    if (needsPhotos && !photos.length) { setState({ sending: false, error: 'Add at least one photo of the item showing the problem.' }); return }
    if (needsPhotos && !wants) { setState({ sending: false, error: 'Choose a replacement or a refund.' }); return }
    try { await reportProblem(order._id, { type, message, photos, wants: needsPhotos ? wants : '' }, accessKey); setOpen(false); onReported() }
    catch (error) { setState({ sending: false, error: error.message }) ; return }
    setState({ sending: false, error: '' })
  }
  return <form className="Report" onSubmit={send}>
    <h3>Make a return claim</h3>
    <p className="ReportNote">Every claim is processed within 30 days. Then we take the right action: we replace the item, take it back, or refund you.</p>
    <label className="Field">What went wrong?<select value={type} onChange={e => setType(e.target.value)}>{PROBLEMS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
    <label className="Field">Tell us what happened<textarea required minLength={10} maxLength={2000} value={message} onChange={e => setMessage(e.target.value)} placeholder="What happened? For example: the strings snapped on first use." /></label>
    {needsPhotos && <fieldset className="Choice"><legend>What would you like?</legend><label><input type="radio" name="wants" checked={wants === 'replacement'} onChange={() => setWants('replacement')} /><span><strong>A replacement</strong></span></label><label><input type="radio" name="wants" checked={wants === 'refund'} onChange={() => setWants('refund')} /><span><strong>A full refund</strong></span></label></fieldset>}
    <div className="Photos"><span>Photos {needsPhotos ? '(at least one, showing the problem)' : '(optional)'}</span><div>{photos.map(url => <figure key={url}><img src={url} alt="" /><button type="button" aria-label="Remove photo" onClick={() => setPhotos(list => list.filter(u => u !== url))}>×</button></figure>)}{photos.length < 4 && <label className="AddPhoto">{uploading ? 'Uploading…' : '+ Add photo'}<input type="file" accept="image/jpeg,image/png,image/webp" multiple hidden disabled={uploading} onChange={addPhotos} /></label>}</div></div>
    {state.error && <p className="FormNote" role="alert">{state.error}</p>}
    <div className="ReportActions"><button className="Btn" disabled={state.sending || uploading}>{state.sending ? 'Sending…' : 'Send return claim'}</button><button type="button" className="LinkBtn" onClick={() => setOpen(false)}>Cancel</button></div>
    <small>We aim to reply within 15 working days, and every claim is processed within 30 days. Tell us whether you&apos;d prefer a replacement or a refund.</small>
  </form>
}
