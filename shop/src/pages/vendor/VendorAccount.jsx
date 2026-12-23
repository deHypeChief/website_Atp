import { useEffect, useRef, useState } from 'react'
import { Icon } from '@iconify/react'
import { clearVendorSession, vendorApi } from '../../lib/vendorApi'
import { Field, Group, PasswordInput } from './fields'

const detailsOf = v => ({ contactName: v.contactName || '', phone: v.phone || '', city: v.city || '', address: v.address || '' })
const bankOf = v => ({ bankName: v.bank?.bankName || '', accountNumber: v.bank?.accountNumber || '', accountName: v.bank?.accountName || '' })
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)

/**
 * A section that saves on its own. The button only works when something has changed; after a
 * save it shows "Saved" for a moment and goes quiet again. A problem stays until it's fixed.
 */
function useSection(saved, send, onSaved) {
  const [value, setValue] = useState(saved)
  const [base, setBase] = useState(saved)
  const [status, setStatus] = useState({ busy: false, error: '', done: '' })
  const timer = useRef(0)
  useEffect(() => () => clearTimeout(timer.current), [])
  const changed = !same(value, base)
  const edit = next => { setValue(next); if (status.error || status.done) setStatus(s => ({ ...s, error: '', done: '' })) }
  const save = async event => {
    event.preventDefault()
    if (!changed || status.busy) return
    setStatus({ busy: true, error: '', done: '' })
    try {
      const data = await send(value)
      setBase(value)
      setStatus({ busy: false, error: '', done: data.message || 'Saved' })
      clearTimeout(timer.current)
      timer.current = setTimeout(() => setStatus(s => ({ ...s, done: '' })), 5000)
      onSaved()
    } catch (e) { setStatus({ busy: false, error: e.message, done: '' }) }
  }
  const reset = () => { setValue(base); setStatus({ busy: false, error: '', done: '' }) }
  return { value, edit, save, reset, changed, status }
}

function SaveBar({ section, label = 'Save changes' }) {
  const { changed, status, reset } = section
  const justSaved = Boolean(status.done) && !changed
  return <div className="VdSaveBar">
    {status.error && <p className="VdError" role="alert">{status.error}</p>}
    <div className="VdSaveRow">
      <button className={`VdButton${justSaved ? ' VdSaved' : ''}`} disabled={!changed || status.busy}>
        {status.busy ? 'Saving…' : justSaved ? <><Icon icon="solar:check-circle-linear" aria-hidden="true" />Saved</> : label}
      </button>
      {changed && !status.busy && <button type="button" className="VdLink" onClick={reset}>Undo changes</button>}
      <span className="VdSaveNote" role="status" aria-live="polite">{justSaved && status.done !== 'Saved' ? status.done : ''}</span>
    </div>
  </div>
}

/** Contact details, the bank account ATP pays into, and the password. */
export default function VendorAccount({ vendor, onSaved }) {
  const details = useSection(detailsOf(vendor), body => vendorApi.saveMe(body), onSaved)
  const bank = useSection(bankOf(vendor), body => vendorApi.saveMe({ bank: body }), onSaved)
  const d = details.value, b = bank.value
  const setD = key => e => details.edit({ ...d, [key]: e.target.value })
  const setB = key => e => bank.edit({ ...b, [key]: key === 'accountNumber' ? e.target.value.replace(/\D/g, '').slice(0, 10) : e.target.value })
  const hasBank = Boolean(vendor.bank?.accountNumber)

  const [pw, setPw] = useState({ current: '', next: '' })
  const [pwState, setPwState] = useState({ busy: false, error: '', message: '' })
  const changePw = async event => {
    event.preventDefault(); setPwState({ busy: true, error: '', message: '' })
    try { const data = await vendorApi.changePassword(pw); setPwState({ busy: false, error: '', message: data.message }); setTimeout(clearVendorSession, 1800) } catch (e) { setPwState({ busy: false, error: e.message, message: '' }) }
  }
  const pwReady = pw.current.length > 0 && pw.next.length >= 8

  return <>
    <h1 className="VdTitle">Account</h1>
    <section className="VdCard">
      <h2>{vendor.businessName}</h2>
      <p className="VdMuted">Signed in as {vendor.email}. To change your business name or email, contact ATP.</p>
    </section>

    <form className="VdCard VdForm" onSubmit={details.save}>
      <Group title="Your details">
        <Field label="Your name"><input required autoComplete="name" value={d.contactName} onChange={setD('contactName')} /></Field>
        <Field label="Phone"><input type="tel" required autoComplete="tel" value={d.phone} onChange={setD('phone')} /></Field>
        <Field label="City"><input autoComplete="address-level2" value={d.city} onChange={setD('city')} /></Field>
        <Field label="Business address" optional><input autoComplete="street-address" value={d.address} onChange={setD('address')} /></Field>
      </Group>
      <SaveBar section={details} />
    </form>

    <form className="VdCard VdForm" onSubmit={bank.save}>
      <Group title="Where ATP pays you" note="When you change these, ATP calls you to confirm them before the next payment, and emails you about the change.">
        <Field label="Bank" wide><input required value={b.bankName} onChange={setB('bankName')} placeholder="e.g. GTBank" /></Field>
        <Field label="Account number" hint="10 digits"><input required inputMode="numeric" pattern="[0-9]{10}" title="10 digits" value={b.accountNumber} onChange={setB('accountNumber')} /></Field>
        <Field label="Account name" hint="As your bank shows it"><input required value={b.accountName} onChange={setB('accountName')} /></Field>
      </Group>
      {hasBank && !bank.changed && <p className={`VdBankState${vendor.bankConfirmedAt ? ' ok' : ''}`}>
        <Icon icon={vendor.bankConfirmedAt ? 'solar:shield-check-linear' : 'solar:hourglass-linear'} aria-hidden="true" />
        {vendor.bankConfirmedAt ? 'Confirmed by ATP' : 'Waiting for ATP to confirm these details with you'}
      </p>}
      <SaveBar section={bank} label={hasBank ? 'Save bank details' : 'Add bank details'} />
    </form>

    <form className="VdCard VdForm" onSubmit={changePw}>
      <Group title="Change password" note="You'll be signed out everywhere and sign in again with the new one.">
        <Field label="Current password"><PasswordInput required autoComplete="current-password" value={pw.current} onChange={e => { setPw({ ...pw, current: e.target.value }); setPwState(s => ({ ...s, error: '' })) }} /></Field>
        <Field label="New password" hint="At least 8 characters"><PasswordInput required minLength={8} autoComplete="new-password" value={pw.next} onChange={e => { setPw({ ...pw, next: e.target.value }); setPwState(s => ({ ...s, error: '' })) }} /></Field>
      </Group>
      {pwState.message && <p className="VdNote" role="status">{pwState.message}</p>}
      {pwState.error && <p className="VdError" role="alert">{pwState.error}</p>}
      <div className="VdSaveRow"><button className="VdButton VdButtonGhost" disabled={!pwReady || pwState.busy || Boolean(pwState.message)}>{pwState.busy ? 'Changing…' : 'Change password'}</button></div>
    </form>
  </>
}
