import { useState } from 'react'
import { clearVendorSession, vendorApi } from '../../lib/vendorApi'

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
      <div className="VdGrid2">
        <label className="VdField"><span>Your name</span><input required value={form.contactName} onChange={set('contactName')} /></label>
        <label className="VdField"><span>Phone</span><input type="tel" required value={form.phone} onChange={set('phone')} /></label>
        <label className="VdField"><span>City</span><input value={form.city} onChange={set('city')} /></label>
        <label className="VdField"><span>Business address</span><input value={form.address} onChange={set('address')} /></label>
      </div>
      <h2>Where ATP pays you</h2>
      <p className="VdMuted">If you change these, ATP will call you to confirm before the next payment.</p>
      <div className="VdGrid2">
        <label className="VdField"><span>Bank</span><input value={form.bank.bankName} onChange={setBank('bankName')} /></label>
        <label className="VdField"><span>Account number</span><input inputMode="numeric" value={form.bank.accountNumber} onChange={setBank('accountNumber')} /></label>
        <label className="VdField"><span>Account name</span><input value={form.bank.accountName} onChange={setBank('accountName')} /></label>
      </div>
      {state.message && <p className="VdNote">{state.message}</p>}
      {state.error && <p className="VdError">{state.error}</p>}
      <button className="VdButton" disabled={state.busy}>{state.busy ? 'Saving…' : 'Save'}</button>
    </form>
    <form className="VdCard VdForm" onSubmit={changePw}>
      <h2>Change password</h2>
      <div className="VdGrid2">
        <label className="VdField"><span>Current password</span><input type="password" required autoComplete="current-password" value={pw.current} onChange={e => setPw({ ...pw, current: e.target.value })} /></label>
        <label className="VdField"><span>New password</span><input type="password" required minLength={8} autoComplete="new-password" value={pw.next} onChange={e => setPw({ ...pw, next: e.target.value })} /></label>
      </div>
      {pwState.message && <p className="VdNote">{pwState.message}</p>}
      {pwState.error && <p className="VdError">{pwState.error}</p>}
      <button className="VdButton VdButtonGhost" disabled={pwState.busy}>Change password</button>
    </form>
  </>
}
