import { useState } from 'react'
import { findMyOrders } from '../lib/api'

/** Bought without an account and lost the email? The links to your orders are emailed again. */
export default function FindOrder({ title = 'Bought as a guest?' }) {
  const [email, setEmail] = useState('')
  const [state, setState] = useState({ busy: false, error: '', note: '' })
  const send = async event => {
    event.preventDefault(); setState({ busy: true, error: '', note: '' })
    try { setState({ busy: false, error: '', note: (await findMyOrders(email)).message }) } catch (error) { setState({ busy: false, error: error.message, note: '' }) }
  }
  return <section className="FindOrder" id="find" aria-labelledby="find-title">
    <h2 id="find-title">{title}</h2>
    <p>Enter the email you used at checkout and we&apos;ll email you the links to your orders. From there you can follow an order, say it arrived, or make a return claim.</p>
    <form onSubmit={send}>
      <label className="Field">Email<input type="email" required autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} /></label>
      <button className="Btn" disabled={state.busy}>{state.busy ? 'Sending…' : 'Email me my orders'}</button>
    </form>
    {state.note && <p className="FormNote ok" role="status">{state.note}</p>}
    {state.error && <p className="FormNote" role="alert">{state.error}</p>}
  </section>
}
