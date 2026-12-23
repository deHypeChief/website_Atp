import { useCallback, useEffect, useState } from 'react'
import { Icon } from '@iconify/react'
import { Link, NavLink, Navigate, Route, Routes, useNavigate, useSearchParams } from 'react-router-dom'
import { VENDOR_TERMS, clearVendorSession, saveVendorSession, vendorApi, vendorSession } from '../../lib/vendorApi'
import { CLIENT_URL, money } from '../../lib/config'
import VendorItems from './VendorItems'
import VendorOrders from './VendorOrders'
import VendorMoney from './VendorMoney'
import VendorAccount from './VendorAccount'
import crest from '../../assets/brand/crest.png'
import { clientAuthUrl } from '../../lib/auth'
import Photo from '../../components/Photo'
import { CAMPAIGN } from '../../lib/campaign'
import { Field, Group, PasswordInput } from './fields'
import './vendor.css'

/** The vendor portal (/vendor). Lives in the shop for now; it can move to its own subdomain unchanged. */
export default function VendorApp() {
  const [session, setSession] = useState(vendorSession)
  useEffect(() => {
    const sync = () => setSession(vendorSession())
    window.addEventListener('atp-vendor-auth', sync)
    return () => window.removeEventListener('atp-vendor-auth', sync)
  }, [])
  return <div className={`Vd${session ? '' : ' VdOut'}`}>
    {!session && <div className="VdAuthPhoto" aria-hidden="true"><Photo photo={CAMPAIGN.court} eager sizes="45vw" widths={[800, 1200, 1600]} /></div>}
    <Routes>
      <Route path="apply" element={session ? <Navigate to="/vendor" replace /> : <Apply />} />
      <Route path="reset" element={<Reset />} />
      <Route path="*" element={session ? <Portal /> : <SignIn />} />
    </Routes>
  </div>
}

/** The same three-way choice as on the main site's sign-in page, so anyone in the wrong place switches in one tap. */
function SignInAs() {
  return <><p className="VdRolesLabel">Sign in as</p><nav className="VdRoles" aria-label="Sign in as">
    <a href={clientAuthUrl('login', '/')}>Player</a>
    <a href={`${CLIENT_URL}/coach/login`}>Coach</a>
    <a href="#vendor-sign-in" aria-current="page">Vendor</a>
  </nav></>
}

function Brand() {
  return <Link to="/vendor" className="VdBrand"><img src={crest} alt="" /><span><strong>ATP ROYALE</strong><small>Vendor portal</small></span></Link>
}

const fullDate = d => d ? new Date(d).toLocaleString('en-NG', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : ''

/** How to reach ATP: also how vendors find out where to bring items. */
export function ContactAtp({ support, compact = false }) {
  if (!support?.phone && !support?.email) return compact ? null : <section className="VdCard VdContact"><h2>Contact ATP</h2><p className="VdMuted">ATP's contact details aren't set up yet. Reply to any ATP email and the team will get back to you.</p></section>
  return <section className={`VdCard VdContact${compact ? ' compact' : ''}`}>
    <h2>Contact ATP</h2>
    <p className="VdMuted">Ask where to bring an order, or about anything else.</p>
    <div className="VdContactButtons">
      {support.phone && <a className="VdButton" href={`tel:${support.phone.replace(/\s/g, '')}`}><Icon icon="solar:phone-linear" /> Call {support.phone}</a>}
      {support.email && <a className="VdButton VdButtonGhost" href={`mailto:${support.email}`}><Icon icon="solar:letter-linear" /> Email</a>}
    </div>
  </section>
}

function SignIn() {
  const [form, setForm] = useState({ email: '', password: '' })
  const [state, setState] = useState({ busy: false, error: '' })
  const submit = async event => {
    event.preventDefault(); setState({ busy: true, error: '' })
    try { saveVendorSession(await vendorApi.login(form)) } catch (error) { setState({ busy: false, error: error.message }) }
  }
  return <main className="VdAuth">
    <Brand />
    <SignInAs />
    <section className="VdCard" id="vendor-sign-in">
      <h1>Vendor sign-in</h1>
      <p className="VdMuted">For businesses that sell through the ATP ROYALE shop.</p>
      <form onSubmit={submit} className="VdForm">
        <Field label="Email"><input type="email" required autoComplete="email" value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} /></Field>
        <Field label="Password"><PasswordInput required autoComplete="current-password" value={form.password} onChange={e => setForm({ ...form, password: e.target.value })} /></Field>
        {state.error && <p className="VdError">{state.error}</p>}
        <button className="VdButton" disabled={state.busy}>{state.busy ? 'Signing in…' : 'Sign in'}</button>
      </form>
      <p className="VdSmall"><Link to="/vendor/reset">Forgot your password?</Link></p>
    </section>
    <section className="VdCard VdCardSoft">
      <h2>Want to sell through ATP?</h2>
      <p className="VdMuted">Vendor accounts are by invitation. Contact ATP and we&apos;ll send you a link to apply.</p>
    </section>
    <p className="VdSmall"><Link to="/">Back to the shop</Link></p>
  </main>
}

function Apply() {
  // Applications are by invitation: the link ATP sends carries a single-use code.
  const [params] = useSearchParams()
  const invite = params.get('invite') || ''
  const [check, setCheck] = useState({ state: invite ? 'checking' : 'missing', label: '', message: '' })
  useEffect(() => {
    if (!invite) return
    let live = true
    vendorApi.checkInvite(invite)
      .then(r => live && setCheck({ state: 'ok', label: r.label || '', message: '' }))
      .catch(error => live && setCheck({ state: 'bad', label: '', message: error.message }))
    return () => { live = false }
  }, [invite])
  const [form, setForm] = useState({ businessName: '', contactName: '', email: '', phone: '', city: '', address: '', cacNumber: '', sells: '', password: '', agree: false })
  const [state, setState] = useState({ busy: false, error: '' })
  const set = key => e => setForm({ ...form, [key]: e.target.type === 'checkbox' ? e.target.checked : e.target.value })
  const submit = async event => {
    event.preventDefault(); setState({ busy: true, error: '' })
    try { saveVendorSession(await vendorApi.apply({ ...form, invite })) } catch (error) { setState({ busy: false, error: error.message }) }
  }
  if (check.state !== 'ok') return <main className="VdAuth">
    <Brand />
    <section className="VdCard">
      <h1>{check.state === 'checking' ? 'Checking your invite…' : 'Vendor accounts are by invitation'}</h1>
      <p className="VdMuted">{check.state === 'checking' ? 'One moment.' : check.message || 'To sell through ATP, ask us for an invite link. It works once, for your business.'}</p>
      <p className="VdSmall">Already have a vendor account? <Link to="/vendor">Sign in</Link></p>
    </section>
  </main>
  return <main className="VdAuth VdAuthWide">
    <Brand />
    <section className="VdCard">
      <h1>Create a vendor account</h1>
      <p className="VdMuted">{check.label ? <>Invite for <b>{check.label}</b>. </> : null}Tell us about your business. ATP reviews it and emails you once you&apos;re approved.</p>
      <form onSubmit={submit} className="VdForm">
        <Group title="Your business">
          <Field label="Business name"><input required autoComplete="organization" value={form.businessName} onChange={set('businessName')} /></Field>
          <Field label="CAC registration number" optional hint="The RC or BN number on your certificate. It speeds up approval."><input autoCapitalize="characters" value={form.cacNumber} onChange={set('cacNumber')} /></Field>
          <Field label="City"><input autoComplete="address-level2" value={form.city} onChange={set('city')} /></Field>
          <Field label="Business address" optional><input autoComplete="street-address" value={form.address} onChange={set('address')} /></Field>
          <Field label="What do you sell?" wide hint="For example: new rackets, strings, tennis shoes, bags"><textarea required minLength={10} value={form.sells} onChange={set('sells')} /></Field>
        </Group>
        <Group title="Who we talk to">
          <Field label="Your name"><input required autoComplete="name" value={form.contactName} onChange={set('contactName')} /></Field>
          <Field label="Phone"><input type="tel" required autoComplete="tel" value={form.phone} onChange={set('phone')} /></Field>
        </Group>
        <Group title="How you sign in">
          <Field label="Email"><input type="email" required autoComplete="email" value={form.email} onChange={set('email')} /></Field>
          <Field label="Choose a password" hint="At least 8 characters"><PasswordInput required minLength={8} autoComplete="new-password" value={form.password} onChange={set('password')} /></Field>
        </Group>
        <div className="VdNext"><h3>What happens next</h3><ol><li>ATP reviews your application and checks your business details.</li><li>We call you to confirm your details and answer any questions.</li><li>Once you're approved, you list your items here and ATP puts them on sale.</li></ol></div>
        <div className="VdTerms">
          <h3>How selling through ATP works</h3>
          <ul>{VENDOR_TERMS.map(t => <li key={t}>{t}</li>)}</ul>
          <p className="VdSmall">This is a summary. The full <Link to="/vendor-terms" target="_blank">Vendor terms</Link> apply.</p>
        </div>
        <label className="VdCheck"><input type="checkbox" checked={form.agree} onChange={set('agree')} required /> <span>I agree to ATP&apos;s <Link to="/vendor-terms" target="_blank">Vendor terms</Link> and <Link to="/terms" target="_blank">Terms of use</Link>, and I&apos;ve read the <Link to="/privacy" target="_blank">Privacy policy</Link>.</span></label>
        {state.error && <p className="VdError">{state.error}</p>}
        <button className="VdButton" disabled={state.busy}>{state.busy ? 'Creating your account…' : 'Create account'}</button>
      </form>
      <p className="VdSmall">Already have a vendor account? <Link to="/vendor">Sign in</Link></p>
    </section>
  </main>
}

function Reset() {
  const navigate = useNavigate()
  const [step, setStep] = useState('email')
  const [form, setForm] = useState({ email: '', code: '', newPassword: '' })
  const [state, setState] = useState({ busy: false, error: '', message: '' })
  const run = async (fn, next) => {
    setState({ busy: true, error: '', message: '' })
    try { const data = await fn(); setState({ busy: false, error: '', message: data.message }); next?.() } catch (error) { setState({ busy: false, error: error.message, message: '' }) }
  }
  return <main className="VdAuth">
    <Brand />
    <section className="VdCard">
      <h1>Reset your password</h1>
      {step === 'email' ? <form className="VdForm" onSubmit={e => { e.preventDefault(); run(() => vendorApi.forgot(form.email), () => setStep('code')) }}>
        <Field label="Email"><input type="email" required autoComplete="email" value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} /></Field>
        {state.error && <p className="VdError">{state.error}</p>}
        <button className="VdButton" disabled={state.busy}>Email me a code</button>
      </form> : <form className="VdForm" onSubmit={e => { e.preventDefault(); run(() => vendorApi.reset(form), () => setTimeout(() => navigate('/vendor'), 1500)) }}>
        {state.message && <p className="VdNote">{state.message}</p>}
        <Field label="6-digit code" hint="From the email we just sent you"><input inputMode="numeric" autoComplete="one-time-code" maxLength={6} required value={form.code} onChange={e => setForm({ ...form, code: e.target.value.replace(/\D/g, '') })} /></Field>
        <Field label="New password" hint="At least 8 characters"><PasswordInput required minLength={8} autoComplete="new-password" value={form.newPassword} onChange={e => setForm({ ...form, newPassword: e.target.value })} /></Field>
        {state.error && <p className="VdError">{state.error}</p>}
        <button className="VdButton" disabled={state.busy}>Change password</button>
      </form>}
      <p className="VdSmall"><Link to="/vendor">Back to sign in</Link></p>
    </section>
  </main>
}

const TABS = [
  ['', 'Overview', 'solar:home-2-linear'],
  ['items', 'My items', 'solar:box-linear'],
  ['orders', 'Orders', 'solar:delivery-linear'],
  ['money', 'Money', 'solar:wallet-money-linear'],
  ['account', 'Account', 'solar:user-rounded-linear'],
]

function Portal() {
  const [me, setMe] = useState(null)
  const [error, setError] = useState('')
  const load = useCallback(() => vendorApi.me().then(setMe).catch(e => setError(e.message)), [])
  useEffect(() => { load() }, [load])
  if (error && !me) return <main className="VdAuth"><Brand /><section className="VdCard"><p className="VdError">{error}</p><button className="VdButton" onClick={() => { setError(''); load() }}>Try again</button></section></main>
  if (!me) return <main className="VdAuth"><Brand /><p className="VdMuted">Loading…</p></main>
  const approved = me.vendor.status === 'approved'
  return <div className="VdShell">
    <header className="VdTop">
      <Brand />
      <span className="VdWho">{me.vendor.businessName}</span>
      <button className="VdLink" onClick={clearVendorSession}>Sign out</button>
    </header>
    {approved && <nav className="VdTabs" aria-label="Vendor portal">{TABS.map(([to, label, icon]) => <NavLink key={label} to={`/vendor/${to}`} end={!to}><Icon icon={icon} /><span>{label}</span>{to === 'orders' && me.summary.toSend > 0 && <b>{me.summary.toSend}</b>}</NavLink>)}</nav>}
    {approved && <nav className="VdBottomNav" aria-label="Vendor portal">{TABS.map(([to, label, icon]) => <NavLink key={label} to={`/vendor/${to}`} end={!to}><span className="VdNavIcon"><Icon icon={icon} />{to === 'orders' && me.summary.toSend > 0 && <b>{me.summary.toSend}</b>}</span><span>{label}</span></NavLink>)}</nav>}
    <main className="VdMain">
      {!approved ? <StatusScreen vendor={me.vendor} support={me.support} /> : <Routes>
        <Route index element={<Overview me={me} />} />
        <Route path="help" element={<ContactAtp support={me.support} />} />
        <Route path="items" element={<VendorItems />} />
        <Route path="orders" element={<VendorOrders support={me.support} onChange={load} />} />
        <Route path="money" element={<VendorMoney vendor={me.vendor} />} />
        <Route path="account" element={<VendorAccount vendor={me.vendor} onSaved={load} />} />
        <Route path="*" element={<Navigate to="/vendor" replace />} />
      </Routes>}
    </main>
  </div>
}

function StatusScreen({ vendor, support }) {
  const contact = [support.phone, support.email].filter(Boolean).join(' or ')
  const copy = {
    pending: ['Your application is with ATP', "We're reviewing it and will email you once you're approved. Then you can list your items here."],
    rejected: ["Your application wasn't approved", vendor.statusNote],
    suspended: ['Your account is paused', `${vendor.statusNote ? vendor.statusNote + ' ' : ''}Your items are off sale until ATP turns your account back on.`],
  }[vendor.status] || ['Your account', '']
  return <>
    <section className="VdCard VdStatus">
      <Icon icon={vendor.status === 'pending' ? 'solar:hourglass-linear' : 'solar:danger-circle-linear'} />
      <h1>{copy[0]}</h1>
      <p>{copy[1]}</p>
    </section>
    {contact && <ContactAtp support={support} />}
  </>
}

function Overview({ me }) {
  const { summary, vendor, support } = me
  const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`
  const todo = [
    summary.toConfirm > 0 && { to: '/vendor/orders', urgent: true, icon: 'solar:bell-bing-linear', title: `Confirm ${plural(summary.toConfirm, 'order', 'orders')}`, text: `Tap "I have it" by ${fullDate(summary.confirmBy)}, or the order is cancelled.` },
    summary.toBring > 0 && { to: '/vendor/orders', urgent: true, icon: 'solar:delivery-linear', title: `Bring ${plural(summary.toBring, 'order', 'orders')} to ATP`, text: `Due by ${fullDate(summary.bringBy)}. Contact ATP to find out where.` },
    summary.changesNeeded > 0 && { to: '/vendor/items', icon: 'solar:pen-new-square-linear', title: `${plural(summary.changesNeeded, 'item needs', 'items need')} changes`, text: 'ATP sent it back with a note. Fix it and send it again.' },
    !vendor.bank?.accountNumber && { to: '/vendor/account', icon: 'solar:card-linear', title: 'Add your bank details', text: 'ATP needs them to pay you.' },
    summary.listings === 0 && { to: '/vendor/items', icon: 'solar:box-linear', title: 'List your first item', text: 'ATP reviews it before it goes on sale.' },
  ].filter(Boolean)
  return <>
    <h1 className="VdTitle">Welcome, {vendor.contactName.split(' ')[0]}</h1>
    <section className="VdCard">
      <h2>To do</h2>
      {todo.length ? <ul className="VdTodo">{todo.map(t => <li key={t.title}><Link to={t.to} className={t.urgent ? 'urgent' : ''}><Icon icon={t.icon} /><span><strong>{t.title}</strong><small>{t.text}</small></span><Icon icon="solar:alt-arrow-right-linear" /></Link></li>)}</ul>
        : <p className="VdMuted VdAllDone"><Icon icon="solar:check-circle-linear" /> You're all caught up.</p>}
    </section>
    <div className="VdStats">
      <Link to="/vendor/money"><small>Pending payment</small><strong>{money(summary.pending)}</strong></Link>
      {summary.held > 0 && <Link to="/vendor/money"><small>On hold</small><strong>{money(summary.held)}</strong></Link>}
      <Link to="/vendor/items"><small>My items</small><strong>{summary.listings}</strong></Link>
    </div>
    <ContactAtp support={support} compact />
    <details className="VdCard VdHow">
      <summary>How selling through ATP works</summary>
      <ol className="VdSteps">
        <li><strong>List an item</strong> with photos, your price and how many you have.</li>
        <li><strong>ATP reviews it</strong> and puts it on sale in the ATP ROYALE store.</li>
        <li><strong>When someone buys it</strong>, you get an email. Confirm in Orders within 24 hours that you have it.</li>
        <li><strong>Bring it to ATP</strong> within 2 days. Contact ATP to find out where. ATP checks it and delivers it to the buyer.</li>
        <li><strong>ATP pays you</strong> by bank transfer once it has received and checked your item.</li>
      </ol>
    </details>
  </>
}
