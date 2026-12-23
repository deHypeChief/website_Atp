import { useEffect, useState } from 'react'
import { Icon } from '@iconify/react'
import { Link, Route, Routes, useNavigate, useSearchParams } from 'react-router-dom'
import crest from '../../assets/brand/crest.png'
import Photo from '../../components/Photo'
import { CAMPAIGN } from '../../lib/campaign'
import { CLIENT_URL } from '../../lib/config'
import { accountPath, clientAuthUrl, safeReturnPath, saveSession, signOut } from '../../lib/auth'
import { confirmEmail, forgotPassword, getUser, joinShop, resendCode, resetPassword, signIn } from '../../lib/api'
import { Field, Group, PasswordInput } from '../vendor/fields'
import '../vendor/vendor.css'
import './account.css'

/**
 * The shop's own sign-in and sign-up (/account), laid out like the vendor portal: photos on one
 * side, the form on the other. Two kinds of people sign in here with the same form, because it is
 * the same ATP account underneath: shoppers, who made an account in the shop just to buy, and ATP
 * members, who use the account they already have. Nobody is sent to another website.
 */
export default function AccountApp() {
  const [params] = useSearchParams()
  const returnTo = safeReturnPath(params.get('returnTo'))
  const [user, setUser] = useState(getUser)
  useEffect(() => {
    const sync = () => setUser(getUser())
    window.addEventListener('atp-auth-change', sync)
    return () => window.removeEventListener('atp-auth-change', sync)
  }, [])
  useEffect(() => { window.scrollTo(0, 0) }, [])
  return <div className="Vd VdOut Acc">
    <div className="VdAuthPhoto" aria-hidden="true"><Slides /></div>
    <Routes>
      <Route path="join" element={<Join returnTo={returnTo} />} />
      <Route path="reset" element={<Reset returnTo={returnTo} />} />
      <Route path="*" element={user ? <SignedIn user={user} returnTo={returnTo} /> : <SignIn returnTo={returnTo} />} />
    </Routes>
  </div>
}

/** What the shop sells, crossfading every few seconds with the kind in the caption. */
function Slides() {
  const slides = CAMPAIGN.accountSlides
  const [on, setOn] = useState(0)
  useEffect(() => {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return undefined
    const t = setTimeout(() => setOn(i => (i + 1) % slides.length), 6000)
    return () => clearTimeout(t)
  }, [on, slides.length])
  return <>
    {slides.map(({ photo }, i) => (i <= on || i === (on + 1) % slides.length) && <div key={photo.alt} className={`VdSlide${i === on ? ' on' : ''}`}>
      <Photo photo={photo} eager={i === 0} sizes="(max-width: 899px) 100vw, 44vw" widths={[600, 900, 1300, 1700]} />
    </div>)}
    <div className="VdAuthCaption"><small key={on} className="VdKind">{slides[on].kind}</small><strong>Court to street.</strong></div>
  </>
}

function Brand() {
  return <Link to="/" className="VdBrand"><img src={crest} alt="" /><span><strong>ATP ROYALE</strong><small>Shop account</small></span></Link>
}

/** What an account is for, shown beside signing in and joining. */
function Perks() {
  return <ul className="AccPerks">
    <li><Icon icon="solar:card-send-linear" aria-hidden="true" /><span><strong>Faster checkout</strong><small>Your name and phone are filled in for you.</small></span></li>
    <li><Icon icon="solar:delivery-linear" aria-hidden="true" /><span><strong>Track every order</strong><small>From payment to your door, in one place.</small></span></li>
    <li><Icon icon="solar:shield-check-linear" aria-hidden="true" /><span><strong>Return claims</strong><small>Something wrong? Claim from your orders page.</small></span></li>
  </ul>
}

/** The 6-digit code from the confirmation email: confirms the address and signs in. */
function ConfirmCode({ email, onDone, onBack, intro }) {
  const [code, setCode] = useState('')
  const [state, setState] = useState({ busy: false, error: '', note: '' })
  const [wait, setWait] = useState(60)
  useEffect(() => { if (wait <= 0) return undefined; const t = setTimeout(() => setWait(w => w - 1), 1000); return () => clearTimeout(t) }, [wait])
  const submit = async event => {
    event.preventDefault(); setState({ busy: true, error: '', note: '' })
    try { onDone(await confirmEmail(email, code)) } catch (error) { setState({ busy: false, error: error.message, note: '' }) }
  }
  const again = async () => {
    setState(s => ({ ...s, error: '', note: '' }))
    try { const data = await resendCode(email); setState({ busy: false, error: '', note: data.message }); setWait(60) } catch (error) { setState({ busy: false, error: error.message, note: '' }) }
  }
  return <section className="VdCard AccCode">
    <span className="AccMail" aria-hidden="true"><Icon icon="solar:letter-opened-linear" /></span>
    <h1>Check your email</h1>
    <p className="VdMuted">{intro || <>We&apos;ve sent a 6-digit code to <strong>{email}</strong>. Enter it to finish.</>}</p>
    <form className="VdForm" onSubmit={submit}>
      <Field label="6-digit code" hint="It works for a short while. Check your spam folder if it isn't there.">
        <input className="AccCodeInput" inputMode="numeric" autoComplete="one-time-code" maxLength={6} required pattern="\d{6}" value={code} onChange={e => setCode(e.target.value.replace(/\D/g, ''))} autoFocus />
      </Field>
      {state.note && <p className="VdNote">{state.note}</p>}
      {state.error && <p className="VdError">{state.error}</p>}
      <button className="VdButton" disabled={state.busy || code.length !== 6}>{state.busy ? 'Checking…' : 'Confirm and start shopping'}</button>
    </form>
    <p className="VdSmall AccRow">
      <button type="button" className="VdLink" disabled={wait > 0} onClick={again}>{wait > 0 ? `Send a new code in ${wait}s` : 'Send a new code'}</button>
      <button type="button" className="VdLink" onClick={onBack}>Use a different email</button>
    </p>
  </section>
}

function SignIn({ returnTo }) {
  const navigate = useNavigate()
  const [kind, setKind] = useState('shopper')
  const [form, setForm] = useState({ email: '', password: '' })
  const [state, setState] = useState({ busy: false, error: '' })
  const [confirming, setConfirming] = useState('')
  const done = data => { if (saveSession(data)) navigate(returnTo, { replace: true }) }
  const submit = async event => {
    event.preventDefault(); setState({ busy: true, error: '' })
    try { done(await signIn(form)) } catch (error) {
      // The right password on an account whose email was never confirmed: a code is on its way.
      if (error.code === 'VERIFY_EMAIL') { setConfirming(error.email || form.email.trim()); setState({ busy: false, error: '' }); return }
      setState({ busy: false, error: error.message })
    }
  }
  if (confirming) return <main className="VdAuth"><Brand /><ConfirmCode email={confirming} onDone={done} onBack={() => setConfirming('')} intro={<>Your email isn&apos;t confirmed yet. We&apos;ve sent a 6-digit code to <strong>{confirming}</strong>.</>} /></main>
  const member = kind === 'member'
  return <main className="VdAuth">
    <Brand />
    <section className="VdCard" id="shop-sign-in">
      <h1>Sign in to shop</h1>
      <div className="AccKinds" role="radiogroup" aria-label="How you're signing in">
        {[['shopper', 'Shopper', 'solar:bag-3-linear'], ['member', 'ATP member', 'solar:tennis-2-linear']].map(([value, label, icon]) => <button key={value} type="button" role="radio" aria-checked={kind === value} onClick={() => setKind(value)}><Icon icon={icon} aria-hidden="true" />{label}</button>)}
      </div>
      <p className="VdMuted AccLead" key={kind}>{member
        ? 'Use the email and password of your ATP membership account, the same as on atpinternational.org. Premium members see their member price in the bag.'
        : 'Sign in with the shopper account you made here.'}</p>
      <form onSubmit={submit} className="VdForm">
        <Field label="Email"><input type="email" required autoComplete="email" value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} /></Field>
        <Field label="Password"><PasswordInput required autoComplete="current-password" value={form.password} onChange={e => setForm({ ...form, password: e.target.value })} /></Field>
        {state.error && <p className="VdError">{state.error}</p>}
        <button className="VdButton" disabled={state.busy}>{state.busy ? 'Signing in…' : member ? 'Sign in as a member' : 'Sign in'}</button>
      </form>
      <p className="VdSmall AccRow"><Link to={accountPath(returnTo, 'reset')}>Forgot your password?</Link>{member && <a href={clientAuthUrl('login', returnTo)}>Joined ATP with Google? Sign in on atpinternational.org</a>}</p>
    </section>
    {member
      ? <section className="VdCard VdCardSoft AccSwap">
        <h2>Not a member yet?</h2>
        <p className="VdMuted">You don&apos;t need a membership to buy. Create a shopper account in a minute, or join ATP to train and play.</p>
        <div className="AccButtons"><Link className="VdButton" to={accountPath(returnTo, 'join')}>Create a shopper account</Link><a className="VdButton VdButtonGhost" href={`${CLIENT_URL}/signup`}>Join ATP</a></div>
      </section>
      : <section className="VdCard VdCardSoft AccSwap">
        <h2>New to ATP ROYALE?</h2>
        <p className="VdMuted">Create a shopper account to buy: your name, email, phone and a password. No membership needed.</p>
        <Link className="VdButton" to={accountPath(returnTo, 'join')}>Create a shopper account</Link>
        <p className="VdSmall">Already an ATP member? <button type="button" className="VdLink" onClick={() => setKind('member')}>Sign in with your membership account</button></p>
      </section>}
    <Perks />
    <p className="VdSmall"><Link to={returnTo}>Back to the shop</Link></p>
  </main>
}

function Join({ returnTo }) {
  const navigate = useNavigate()
  const [form, setForm] = useState({ fullName: '', phoneNumber: '', email: '', password: '', agree: false })
  const [state, setState] = useState({ busy: false, error: '' })
  const [sentTo, setSentTo] = useState('')
  const set = key => e => setForm({ ...form, [key]: e.target.type === 'checkbox' ? e.target.checked : e.target.value })
  const submit = async event => {
    event.preventDefault(); setState({ busy: true, error: '' })
    try { const data = await joinShop(form); setSentTo(data.email || form.email.trim().toLowerCase()); setState({ busy: false, error: '' }); window.scrollTo(0, 0) } catch (error) { setState({ busy: false, error: error.message }) }
  }
  if (getUser() && !sentTo) return <SignedIn user={getUser()} returnTo={returnTo} />
  if (sentTo) return <main className="VdAuth"><Brand />
    <ol className="AccSteps" aria-label="Creating your account"><li className="done">Your details</li><li aria-current="step">Confirm your email</li><li>Shop</li></ol>
    <ConfirmCode email={sentTo} onDone={data => { if (saveSession(data)) navigate(returnTo, { replace: true }) }} onBack={() => setSentTo('')} />
  </main>
  return <main className="VdAuth VdAuthWide">
    <Brand />
    <ol className="AccSteps" aria-label="Creating your account"><li aria-current="step">Your details</li><li>Confirm your email</li><li>Shop</li></ol>
    <section className="VdCard">
      <h1>Create a shopper account</h1>
      <p className="VdMuted">For buying from ATP ROYALE. No membership or player profile needed: just what we need to get your order to you.</p>
      <p className="AccMember"><Icon icon="solar:tennis-2-linear" aria-hidden="true" /><span>Already an ATP member? You don&apos;t need a new account. <Link to={accountPath(returnTo)}>Sign in with your membership account</Link>.</span></p>
      <form onSubmit={submit} className="VdForm">
        <Group title="About you">
          <Field label="Full name" hint="As it should appear on your delivery"><input required autoComplete="name" value={form.fullName} onChange={set('fullName')} /></Field>
          <Field label="Phone" hint="We call or text about your deliveries"><input type="tel" required autoComplete="tel" value={form.phoneNumber} onChange={set('phoneNumber')} /></Field>
        </Group>
        <Group title="Your sign-in">
          <Field label="Email" hint="You sign in with this. We send your order updates here."><input type="email" required autoComplete="email" value={form.email} onChange={set('email')} /></Field>
          <Field label="Choose a password" hint="At least 8 characters"><PasswordInput required minLength={8} autoComplete="new-password" value={form.password} onChange={set('password')} /></Field>
        </Group>
        <div className="VdNext"><h3>What happens next</h3><ol><li>We email you a 6-digit code to confirm your address.</li><li>Enter it here and you&apos;re signed in, ready to check out.</li><li>The same email and password also work on atpinternational.org, if you ever want to train or play with ATP.</li></ol></div>
        <label className="VdCheck"><input type="checkbox" checked={form.agree} onChange={set('agree')} required /> <span>I agree to ATP&apos;s <Link to="/terms" target="_blank">Terms of use</Link>, and I&apos;ve read the <Link to="/privacy" target="_blank">Privacy policy</Link>.</span></label>
        {state.error && <p className="VdError">{state.error}</p>}
        <button className="VdButton" disabled={state.busy}>{state.busy ? 'Creating your account…' : 'Create account'}</button>
      </form>
      <p className="VdSmall">Already have an account? <Link to={accountPath(returnTo)}>Sign in</Link></p>
    </section>
    <Perks />
  </main>
}

function Reset({ returnTo }) {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  // From an order email or the order page: the email is known, and they're choosing a first password.
  const given = params.get('email') || ''
  const [step, setStep] = useState('email')
  const [form, setForm] = useState({ email: given, code: '', newPassword: '' })
  const [state, setState] = useState({ busy: false, error: '', message: '' })
  const run = async (fn, next) => {
    setState({ busy: true, error: '', message: '' })
    try { const data = await fn(); setState({ busy: false, error: '', message: data.message }); next?.() } catch (error) { setState({ busy: false, error: error.message, message: '' }) }
  }
  return <main className="VdAuth">
    <Brand />
    <section className="VdCard">
      <h1>{given ? 'Choose a password' : 'Reset your password'}</h1>
      <p className="VdMuted">{given
        ? "We'll email you a 6-digit code to prove the address is yours, then you choose your password. Your orders will be there when you sign in."
        : "For shopper accounts and ATP membership accounts alike: it's one account, so the new password works on both."}</p>
      {step === 'email' ? <form className="VdForm" onSubmit={e => { e.preventDefault(); run(() => forgotPassword(form.email), () => setStep('code')) }}>
        <Field label="Email"><input type="email" required autoComplete="email" value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} /></Field>
        {state.error && <p className="VdError">{state.error}</p>}
        <button className="VdButton" disabled={state.busy}>{state.busy ? 'Sending…' : 'Email me a code'}</button>
      </form> : step === 'code' ? <form className="VdForm" onSubmit={e => { e.preventDefault(); run(() => resetPassword(form), () => setStep('done')) }}>
        {state.message && <p className="VdNote">{state.message}</p>}
        <Field label="6-digit code" hint="From the email we just sent you"><input className="AccCodeInput" inputMode="numeric" autoComplete="one-time-code" maxLength={6} required value={form.code} onChange={e => setForm({ ...form, code: e.target.value.replace(/\D/g, '') })} /></Field>
        <Field label="New password" hint="At least 8 characters"><PasswordInput required minLength={8} autoComplete="new-password" value={form.newPassword} onChange={e => setForm({ ...form, newPassword: e.target.value })} /></Field>
        {state.error && <p className="VdError">{state.error}</p>}
        <button className="VdButton" disabled={state.busy}>{state.busy ? 'Saving…' : given ? 'Save my password' : 'Change password'}</button>
      </form> : <div className="VdForm">
        <p className="VdNote">{state.message || 'Your password has been changed.'}</p>
        <button type="button" className="VdButton" onClick={() => navigate(accountPath(returnTo))}>Sign in</button>
        <p className="VdSmall">Sign in with your email and the password you just chose.</p>
      </div>}
      <p className="VdSmall"><Link to={accountPath(returnTo)}>Back to sign in</Link></p>
    </section>
  </main>
}

/** Already signed in: who, and where to go next. */
function SignedIn({ user, returnTo }) {
  const navigate = useNavigate()
  const name = user.fullName || user.username || 'there'
  return <main className="VdAuth">
    <Brand />
    <section className="VdCard">
      <h1>Hi, {name.split(' ')[0]}</h1>
      <p className="VdMuted">You&apos;re signed in as {user.email}{user.shopper ? ' with your shopper account' : ' with your ATP account'}.</p>
      <div className="AccButtons">
        <Link className="VdButton" to={returnTo !== '/' ? returnTo : '/catalog'}>{returnTo === '/cart' ? 'Back to your bag' : 'Keep shopping'}</Link>
        <Link className="VdButton VdButtonGhost" to="/orders">Your orders</Link>
      </div>
      <p className="VdSmall AccRow">{!user.shopper && <a href={`${CLIENT_URL}/u`}>Player dashboard</a>}<button type="button" className="VdLink" onClick={() => { signOut(); navigate(accountPath(returnTo), { replace: true }) }}>Sign out</button></p>
    </section>
  </main>
}
