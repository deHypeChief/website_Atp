import { Link } from 'react-router-dom'
import { CLIENT_URL } from '../lib/config'
import { useStoreData } from '../store/data'

/** Help and policies: ordering, delivery, faults and refunds, payment, and how to reach ATP. */
export default function Help() {
  const { settings } = useStoreData()
  const days = settings.problemReportDays || 30
  const contact = [settings.supportPhone && <a key="p" href={`tel:${settings.supportPhone.replace(/\s/g, '')}`}>{settings.supportPhone}</a>, settings.supportEmail && <a key="e" href={`mailto:${settings.supportEmail}`}>{settings.supportEmail}</a>].filter(Boolean)
  return <div className="RoyaleHelp RoyaleShell">
    <header><p>ATP ROYALE / HELP</p><h1>Help and<br />returns.</h1><span>How ordering works, what delivery costs, and what to do if something isn&apos;t right.</span></header>
    <nav className="RoyaleHelpNav" aria-label="Help topics"><a href="#ordering">Ordering</a><a href="#delivery">Delivery</a><a href="#faults">Faults and refunds</a><a href="#payment">Payment</a><a href="#contact">Contact</a></nav>
    <div className="RoyaleHelpGrid">
      <section id="ordering"><h2>How ordering works</h2><ol>
        <li>Add pieces to your bag and sign in with your ATP account.</li>
        <li>Choose delivery or collection. The delivery fee for your area is shown before you pay.</li>
        <li>Pay securely through Paystack. We hold your items for 30 minutes while you pay.</li>
        <li>Track the order from <Link to="/orders">Your orders</Link>: paid, being prepared, on its way, delivered.</li>
        <li>When it arrives, tap &ldquo;I got it and it&apos;s fine&rdquo;, or report a problem.</li>
      </ol></section>
      <section id="delivery"><h2>Delivery and collection</h2>
        <p>{settings.deliveryNote}</p>
        <p>Delivery prices depend on your state or city and are shown at checkout. One fee covers the whole order. Most orders leave ATP within 1 to 3 days of payment; your order page shows the expected date.</p>
        <p>Choosing collection? We&apos;ll message you when it&apos;s ready. Bring your order reference.</p>
      </section>
      <section id="faults"><h2>Faults, returns and refunds</h2>
        <p>{settings.returnsNote}</p>
        <ul>
          <li>Report it from <Link to="/orders">Your orders</Link> within {days} days of delivery, with at least one photo showing the problem.</li>
          <li>Choose a replacement or a full refund. We collect the item from you.</li>
          <li>We reply within 15 working days, usually much sooner.</li>
          <li>Refunds go back to the card or account you paid with. Banks usually take 3 to 10 working days.</li>
          <li>We don&apos;t take returns for a change of mind.</li>
        </ul>
      </section>
      <section id="payment"><h2>Payment</h2>
        <p>All payments go through Paystack: card, bank transfer or USSD. ATP never asks for your card details or PIN by phone, email or message.</p>
        <p>Premium members get their member discount on ATP&apos;s own pieces, shown in your bag before you pay.</p>
      </section>
      <section id="contact"><h2>Contact us</h2>
        {contact.length ? <p>Call or email the ATP ROYALE team: {contact.reduce((all, item, i) => i ? [...all, ' · ', item] : [item], [])}</p> : <p>Our contact details are being set up.</p>}
        <p>You can also reach ATP through the <a href={`${CLIENT_URL}/contact`}>contact page</a> on the main website.</p>
      </section>
    </div>
  </div>
}
