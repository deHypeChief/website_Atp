import { useCallback, useEffect, useState } from 'react'
import { Icon } from '@iconify/react'
import { Link, NavLink, Navigate, Route, Routes, useNavigate } from 'react-router-dom'
import { VENDOR_TERMS, clearVendorSession, saveVendorSession, vendorApi, vendorSession } from '../../lib/vendorApi'
import { money } from '../../lib/config'
import VendorItems from './VendorItems'
import VendorOrders from './VendorOrders'
import VendorMoney from './VendorMoney'
import VendorAccount from './VendorAccount'
import './vendor.css'

/** The vendor portal (/vendor). Lives in the shop for now; it can move to its own subdomain unchanged. */
export default function VendorApp() {
  const [session, setSession] = useState(vendorSession)
  useEffect(() => {
    const sync = () => setSession(vendorSession())
    window.addEventListener('atp-vendor-auth', sync)
    return () => window.removeEventListener('atp-vendor-auth', sync)
  }, [])
  return <div className="Vd">
    <Routes>
      <Route path="apply" element={session ? <Navigate to="/vendor" replace /> : <Apply />} />
      <Route path="reset" element={<Reset />} />
      <Route path="*" element={session ? <Portal /> : <SignIn />} />
    </Routes>
  </div>
}

function Brand() {
  return <Link to="/vendor" className="VdBrand"><span>ATP</span> Vendor portal</Link>
}

function Field({ label, hint, children }) {
  return <label className="VdField"><span>{label}</span>{children}{hint && <small>{hint}</small>}</label>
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
    <section className="VdCard">
      <h1>Sign in</h1>
      <p className="VdMuted">For businesses that sell through the ATP store.</p>
      <form onSubmit={submit} className="VdForm">
        <Field label="Email"><input type="email" required autoComplete="email" value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} /></Field>
        <Field label="Password"><input type="password" required autoComplete="current-password" value={form.password} onChange={e => setForm({ ...form, password: e.target.value })} /></Field>
        {state.error && <p className="VdError">{state.error}</p>}
        <button className="VdButton" disabled={state.busy}>{state.busy ? 'Signing in…' : 'Sign in'}</button>
      </form>
      <p className="VdSmall"><Link to="/vendor/reset">Forgot your password?</Link></p>
    </section>
    <section className="VdCard VdCardSoft">
      <h2>Want to sell through ATP?</h2>
      <p className="VdMuted">List your tennis and sports gear. ATP sells it to players and you send it to the buyer.</p>
      <Link className="VdButton VdButtonGhost" to="/vendor/apply">Apply to sell</Link>
    </section>
  </main>
}

function Apply() {
  const [form, setForm] = useState({ businessName: '', contactName: '', email: '', phone: '', city: '', address: '', sells: '', password: '', agree: false })
  const [state, setState] = useState({ busy: false, error: '' })
  const set = key => e => setForm({ ...form, [key]: e.target.type === 'checkbox' ? e.target.checked : e.target.value })
  const submit = async event => {
    event.preventDefault(); setState({ busy: true, error: '' })
    try { saveVendorSession(await vendorApi.apply(form)) } catch (error) { setState({ busy: false, error: error.message }) }
  }
  return <main className="VdAuth VdAuthWide">
    <Brand />
    <section className="VdCard">
      <h1>Apply to sell through ATP</h1>
      <p className="VdMuted">Tell us about your business. We'll review it and email you once you're approved.</p>
      <form onSubmit={submit} className="VdForm">
        <div className="VdGrid2">
          <Field label="Business name"><input required value={form.businessName} onChange={set('businessName')} /></Field>
          <Field label="Your name"><input required autoComplete="name" value={form.contactName} onChange={set('contactName')} /></Field>
          <Field label="Email"><input type="email" required autoComplete="email" value={form.email} onChange={set('email')} /></Field>
          <Field label="Phone"><input type="tel" required autoComplete="tel" value={form.phone} onChange={set('phone')} /></Field>
          <Field label="City"><input value={form.city} onChange={set('city')} /></Field>
          <Field label="Business address" hint="Optional"><input value={form.address} onChange={set('address')} /></Field>
        </div>
        <Field label="What do you sell?" hint="For example: new rackets, strings, tennis shoes, bags"><textarea required minLength={10} value={form.sells} onChange={set('sells')} /></Field>
        <Field label="Choose a password" hint="At least 8 characters"><input type="password" required minLength={8} autoComplete="new-password" value={form.password} onChange={set('password')} /></Field>
        <div className="VdTerms">
          <h3>How selling through ATP works</h3>
          <ul>{VENDOR_TERMS.map(t => <li key={t}>{t}</li>)}</ul>
          <p className="VdSmall">This is a summary. ATP will also ask you to sign its vendor agreement.</p>
        </div>
        <label className="VdCheck"><input type="checkbox" checked={form.agree} onChange={set('agree')} required /> I agree to these terms</label>
        {state.error && <p className="VdError">{state.error}</p>}
        <button className="VdButton" disabled={state.busy}>{state.busy ? 'Sending…' : 'Send application'}</button>
      </form>
      <p className="VdSmall">Already applied? <Link to="/vendor">Sign in</Link></p>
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
        <Field label="Email"><input type="email" required value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} /></Field>
        {state.error && <p className="VdError">{state.error}</p>}
        <button className="VdButton" disabled={state.busy}>Email me a code</button>
      </form> : <form className="VdForm" onSubmit={e => { e.preventDefault(); run(() => vendorApi.reset(form), () => setTimeout(() => navigate('/vendor'), 1500)) }}>
        {state.message && <p className="VdNote">{state.message}</p>}
        <Field label="6-digit code"><input inputMode="numeric" required value={form.code} onChange={e => setForm({ ...form, code: e.target.value })} /></Field>
        <Field label="New password" hint="At least 8 characters"><input type="password" required minLength={8} autoComplete="new-password" value={form.newPassword} onChange={e => setForm({ ...form, newPassword: e.target.value })} /></Field>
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
    <main className="VdMain">
      {!approved ? <StatusScreen vendor={me.vendor} support={me.support} /> : <Routes>
        <Route index element={<Overview me={me} />} />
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
  const contact = [support.phone, support.email].filter(Boolean).join(' · ')
  const copy = {
    pending: ['Your application is with ATP', "We're reviewing it and will email you once you're approved. Then you can list your items here."],
    rejected: ["Your application wasn't approved", vendor.statusNote],
    suspended: ['Your account is paused', `${vendor.statusNote ? vendor.statusNote + ' ' : ''}Your items are off sale until ATP turns your account back on.`],
  }[vendor.status] || ['Your account', '']
  return <section className="VdCard VdStatus">
    <Icon icon={vendor.status === 'pending' ? 'solar:hourglass-linear' : 'solar:danger-circle-linear'} />
    <h1>{copy[0]}</h1>
    <p>{copy[1]}</p>
    {contact && <p className="VdMuted">Questions? {contact}</p>}
  </section>
}

function Overview({ me }) {
  const { summary, vendor } = me
  return <>
    <h1 className="VdTitle">Welcome, {vendor.contactName.split(' ')[0]}</h1>
    <div className="VdStats">
      <Link to="/vendor/orders" className={summary.toSend ? 'urgent' : ''}><small>Orders to bring to ATP</small><strong>{summary.toSend}</strong></Link>
      <Link to="/vendor/items"><small>My items</small><strong>{summary.listings}</strong></Link>
      <Link to="/vendor/money"><small>ATP owes you</small><strong>{money(summary.owed)}</strong></Link>
    </div>
    {!vendor.bank?.accountNumber && <p className="VdNote warn">Add your bank details in <Link to="/vendor/account">Account</Link> so ATP can pay you.</p>}
    <section className="VdCard">
      <h2>How it works</h2>
      <ol className="VdSteps">
        <li><strong>List an item</strong> with photos, your price and how many you have.</li>
        <li><strong>ATP reviews it</strong> and puts it on sale in the ATP store.</li>
        <li><strong>When someone buys it</strong>, you get an email. Confirm in Orders within 24 hours that you have it.</li>
        <li><strong>Bring it to ATP</strong> within 2 working days. ATP checks it and delivers it to the buyer.</li>
        <li><strong>ATP pays you</strong> by bank transfer once it has received and checked your item.</li>
      </ol>
    </section>
  </>
}
