import { useState } from 'react'
import { clearVendorSession, vendorApi } from '../../lib/vendorApi'
import { Field, Group, PasswordInput } from './fields'

/** Contact details, the bank account ATP pays into, and the password. */
export default function VendorAccount({ vendor, onSaved }) {
  const [form, setForm] = useState({ contactName: vendor.contactName, phone: vendor.phone, city: vendor.city || '', address: vendor.address || '', bank: { bankName: vendor.bank?.bankName || '', accountNumber: vendor.bank?.accountNumber || '', accountName: vendor.bank?.accountName || '' } })
  const [pw, setPw] = useState({ current: '', next: '' })
  const [state, setState] = useState({ busy: false, error: '', message: '' })
  const [pwState, setPwState] = useState({ busy: false, error: '', message: '' })
  const set = key => e => setForm({ ...form, [key]: e.target.value })
  const setBank = key => e => setForm({ ...form, bank: { ...form.bank, [key]: key === 'accountNumber' ? e.target.value.replace(/\D/g, '').slice(0, 10) : e.target.value } })
  const save = async event => {
    event.preventDefault(); setState({ busy: true, error: '', message: '' })
    try { const data = await vendorApi.saveMe(form); setState({ busy: false, error: '', message: data.message }); onSaved() } catch (e) { setState({ busy: false, error: e.message, message: '' }) }
  }
  const changePw = async event => {
    event.preventDefault(); setPwState({ busy: true, error: '', message: '' })
    try { const data = await vendorApi.changePassword(pw); setPwState({ busy: false, error: '', message: data.message }); setTimeout(clearVendorSession, 1500) } catch (e) { setPwState({ busy: false, error: e.message, message: '' }) }
  }
  return <>
    <h1 className="VdTitle">Account</h1>
    <form className="VdCard VdForm" onSubmit={save}>
      <h2>{vendor.businessName}</h2>
      <p className="VdMuted">{vendor.email}. To change your business name or email, contact ATP.</p>
      <Group title="Your details">
        <Field label="Your name"><input required autoComplete="name" value={form.contactName} onChange={set('contactName')} /></Field>
        <Field label="Phone"><input type="tel" required autoComplete="tel" value={form.phone} onChange={set('phone')} /></Field>
        <Field label="City"><input autoComplete="address-level2" value={form.city} onChange={set('city')} /></Field>
        <Field label="Business address" optional><input autoComplete="street-address" value={form.address} onChange={set('address')} /></Field>
      </Group>
      <Group title="Where ATP pays you" note="If you change these, ATP will call you to confirm before the next payment.">
        <Field label="Bank" wide><input value={form.bank.bankName} onChange={setBank('bankName')} placeholder="e.g. GTBank" /></Field>
        <Field label="Account number" hint="10 digits"><input inputMode="numeric" pattern="[0-9]{10}" title="10 digits" value={form.bank.accountNumber} onChange={setBank('accountNumber')} /></Field>
        <Field label="Account name" hint="As your bank shows it"><input value={form.bank.accountName} onChange={setBank('accountName')} /></Field>
      </Group>
      {state.message && <p className="VdNote">{state.message}</p>}
      {state.error && <p className="VdError">{state.error}</p>}
      <button className="VdButton" disabled={state.busy}>{state.busy ? 'Saving…' : 'Save'}</button>
    </form>
    <form className="VdCard VdForm" onSubmit={changePw}>
      <h2>Change password</h2>
      <p className="VdMuted">You&apos;ll be signed out everywhere and sign in again with the new one.</p>
      <div className="VdGrid2">
        <Field label="Current password"><PasswordInput required autoComplete="current-password" value={pw.current} onChange={e => setPw({ ...pw, current: e.target.value })} /></Field>
        <Field label="New password" hint="At least 8 characters"><PasswordInput required minLength={8} autoComplete="new-password" value={pw.next} onChange={e => setPw({ ...pw, next: e.target.value })} /></Field>
      </div>
      {pwState.message && <p className="VdNote">{pwState.message}</p>}
      {pwState.error && <p className="VdError">{pwState.error}</p>}
      <button className="VdButton VdButtonGhost" disabled={pwState.busy}>Change password</button>
    </form>
  </>
}
