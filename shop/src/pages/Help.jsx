import { Link } from 'react-router-dom'
import { CLIENT_URL } from '../lib/config'
import { useStoreData } from '../store/data'
import FindOrder from '../components/FindOrder'

const TOPICS = [['ordering', 'Ordering'], ['find', 'Find my order'], ['delivery', 'Delivery and collection'], ['faults', 'Return claims and refunds'], ['payment', 'Payment'], ['contact', 'Contact']]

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
          <li>Add items to your bag and check out. You don&apos;t need an account: buy as a guest with your email, or sign in with your shopper or ATP membership account.</li>
          <li>Choose delivery or collection. The fee for your area is shown before you pay.</li>
          <li>Pay through Paystack. Your items are held for 30 minutes while you pay.</li>
          <li>Follow the order: paid, being prepared, on its way, delivered. Signed in, it&apos;s in <Link to="/orders">Your orders</Link>; as a guest, use the link in your order email.</li>
          <li>When it arrives, tap &ldquo;It arrived&rdquo;, or make a return claim if something&apos;s wrong.</li>
        </ol></section>
        <FindOrder title="Find my order" />
        <section id="delivery"><h2>Delivery and collection</h2>
          <p>{settings.deliveryNote}</p>
          <p>Prices depend on your state or city and are shown at checkout. One fee covers the whole order. Most orders leave ATP within 1 to 3 days of payment, and your order page shows the expected date.</p>
          <p>Collecting? We&apos;ll message you when it&apos;s ready. Bring your order number.</p>
        </section>
        <section id="faults"><h2>Return claims and refunds</h2>
          <p>{settings.returnsNote}</p>
          <ul className="Bullets">
            <li>Make a return claim from <Link to="/orders">Your orders</Link> within {days} days of delivery, with at least one photo of the problem.</li>
            <li>Every claim is processed within 30 days, usually much sooner. Your order page shows the date we aim to reply by.</li>
            <li>Once your claim is processed, we take the right action: we collect the item and replace it, take it back, or refund you. Tell us in your claim whether you&apos;d prefer a replacement or a refund.</li>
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
