import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { vendorApi } from '../../lib/vendorApi'
import { money } from '../../lib/config'

const date = d => d ? new Date(d).toLocaleDateString('en-NG', { day: 'numeric', month: 'short', year: 'numeric' }) : ''
const LABEL = { owed: ['Owed to you', 'wait'], held: ['On hold', 'warn'], paid: ['Paid', 'ok'], cancelled: ['Cancelled', 'off'] }

/** What ATP owes the vendor for items that passed its check, and what it has paid. */
export default function VendorMoney({ vendor }) {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  useEffect(() => { vendorApi.payouts().then(setData).catch(e => setError(e.message)) }, [])
  return <>
    <h1 className="VdTitle">Money</h1>
    {error && <p className="VdError">{error}</p>}
    {data && <>
      <div className="VdStats">
        <div><small>ATP owes you</small><strong>{money(data.totals.owed)}</strong></div>
        <div><small>On hold</small><strong>{money(data.totals.held)}</strong></div>
        <div><small>Paid to you</small><strong>{money(data.totals.paid)}</strong></div>
      </div>
      <p className="VdMuted">You're owed for a sale as soon as ATP has received and checked your item. ATP pays by bank transfer{vendor.bank?.accountNumber ? ` to ${vendor.bank.bankName}, account ending ${vendor.bank.accountNumber.slice(-4)}` : ''}. "On hold" means the buyer reported a problem that ATP is looking into.</p>
      {!vendor.bank?.accountNumber && <p className="VdNote warn">Add your bank details in <Link to="/vendor/account">Account</Link> so ATP can pay you.</p>}
      {!data.payables.length ? <section className="VdCard VdEmpty"><p className="VdMuted">Nothing yet. Delivered sales appear here.</p></section>
        : <div className="VdCard VdTable"><table><thead><tr><th>Order</th><th>Items</th><th>Amount</th><th>Status</th></tr></thead><tbody>
          {data.payables.map(p => { const [label, tone] = LABEL[p.status] || [p.status, 'off']; return <tr key={p._id}>
            <td>{p.orderNumber}<small>{date(p.createdAt)}</small></td>
            <td>{p.lines.map(l => `${l.quantity}× ${l.name}`).join(', ')}{p.kind === 'recover' && <small>{p.note}</small>}</td>
            <td className={p.amount < 0 ? 'neg' : ''}>{p.amount < 0 ? `−${money(-p.amount)}` : money(p.amount)}</td>
            <td><span className={`VdChip ${tone}`}>{p.kind === 'recover' && p.status === 'owed' ? 'To repay ATP' : label}</span>{p.status === 'paid' && <small>{date(p.paidAt)} · Ref {p.transferReference}</small>}</td>
          </tr> })}
        </tbody></table></div>}
    </>}
  </>
}
