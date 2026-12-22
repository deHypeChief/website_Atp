import { Link } from 'react-router-dom'
import { CLIENT_URL } from '../lib/config'
import { useStoreData } from '../store/data'

const TOPICS = [['ordering', 'Ordering'], ['delivery', 'Delivery and collection'], ['faults', 'Faults and refunds'], ['payment', 'Payment'], ['contact', 'Contact']]

/** Help and policies: ordering, delivery, faults and refunds, payment, and how to reach ATP. */
export default function Help() {
  const { settings } = useStoreData()
  const days = settings.problemReportDays || 30
  const contact = [settings.supportPhone && <a key="p" href={`tel:${settings.supportPhone.replace(/\s/g, '')}`}>{settings.supportPhone}</a>, settings.supportEmail && <a key="e" href={`mailto:${settings.supportEmail}`}>{settings.supportEmail}</a>].filter(Boolean)
  return <div className="Wrap Help">
    <header className="PageHead"><h1>Help and returns</h1><p>How ordering works, what delivery costs, and what to do if something isn&apos;t right.</p></header>
    <div className="HelpLayout">
      <nav className="HelpNav" aria-label="Help topics">{TOPICS.map(([id, label]) => <a key={id} href={`#${id}`}>{label}</a>)}</nav>
      <div className="HelpBody">
        <section id="ordering"><h2>Ordering</h2><ol className="Steps">
          <li>Add items to your bag and sign in with your ATP account.</li>
          <li>Choose delivery or collection. The fee for your area is shown before you pay.</li>
          <li>Pay through Paystack. Your items are held for 30 minutes while you pay.</li>
          <li>Follow the order in <Link to="/orders">Your orders</Link>: paid, being prepared, on its way, delivered.</li>
          <li>When it arrives, tap &ldquo;It arrived&rdquo;, or report a problem.</li>
        </ol></section>
        <section id="delivery"><h2>Delivery and collection</h2>
          <p>{settings.deliveryNote}</p>
          <p>Prices depend on your state or city and are shown at checkout. One fee covers the whole order. Most orders leave ATP within 1 to 3 days of payment, and your order page shows the expected date.</p>
          <p>Collecting? We&apos;ll message you when it&apos;s ready. Bring your order number.</p>
        </section>
        <section id="faults"><h2>Faults and refunds</h2>
          <p>{settings.returnsNote}</p>
          <ul className="Bullets">
            <li>Report it from <Link to="/orders">Your orders</Link> within {days} days of delivery, with at least one photo of the problem.</li>
            <li>Choose a replacement or a full refund. We collect the item from you.</li>
            <li>We reply within 15 working days, usually much sooner.</li>
            <li>Refunds go back to the card or account you paid with. Banks usually take 3 to 10 working days.</li>
            <li>We don&apos;t take returns for a change of mind.</li>
          </ul>
        </section>
        <section id="payment"><h2>Payment</h2>
          <p>All payments go through Paystack: card, bank transfer or USSD. ATP never asks for your card details or PIN by phone, email or message.</p>
          <p>Premium members pay their member price on ATP&apos;s own items. It&apos;s shown in your bag before you pay.</p>
        </section>
        <section id="contact"><h2>Contact</h2>
          {contact.length ? <p>Call or email the shop: {contact.reduce((all, item, i) => i ? [...all, ' or ', item] : [item], [])}.</p> : <p>Use the <a href={`${CLIENT_URL}/contact`}>contact page</a> on the ATP website.</p>}
          {contact.length > 0 && <p>You can also use the <a href={`${CLIENT_URL}/contact`}>contact page</a> on the ATP website.</p>}
        </section>
      </div>
    </div>
  </div>
}
