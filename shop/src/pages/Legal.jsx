import { Link } from 'react-router-dom'
import { LEGAL_CONTACT, PRIVACY, TERMS, UPDATED, VENDOR_TERMS } from '../lib/legal'
import { useStoreData } from '../store/data'

const slug = text => text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '')

const PAGES = {
  privacy: { title: 'Privacy policy', intro: 'How ATP collects, uses and protects your personal information.', sections: PRIVACY },
  terms: { title: 'Terms of use', intro: 'The agreement for using ATP’s sites and services and buying from ATP ROYALE.', sections: TERMS },
  vendor: { title: 'Vendor terms', intro: 'The agreement for selling items through ATP ROYALE.', sections: VENDOR_TERMS },
}
const LINKS = [['privacy', '/privacy'], ['terms', '/terms'], ['vendor', '/vendor-terms']]

/** A legal page, laid out like the help page: sections on the side, text beside them, links to the other two. */
function useLegalPage(kind) {
  const { settings } = useStoreData()
  const email = settings.supportEmail || LEGAL_CONTACT
  const page = PAGES[kind]
  const sections = [...page.sections, ['Contact us', []]]
  return <div className="Wrap Help Legal">
    <header className="PageHead"><h1>{page.title}</h1><p>Last updated {UPDATED}. {page.intro}</p></header>
    <div className="HelpLayout">
      <nav className="HelpNav" aria-label="On this page">
        {sections.map(([title]) => <a key={title} href={`#${slug(title)}`}>{title}</a>)}
        {LINKS.filter(([k]) => k !== kind).map(([k, to]) => <Link key={k} className="LegalOther" to={to}>{PAGES[k].title}</Link>)}
      </nav>
      <div className="HelpBody">{sections.map(([title, parts]) => <section key={title} id={slug(title)}>
        <h2>{title}</h2>
        {title === 'Contact us'
          ? <p>Questions about {kind === 'privacy' ? 'this policy or your information' : 'these terms'}? Email <a href={`mailto:${email}`}>{email}</a>{settings.supportPhone ? <> or call <a href={`tel:${settings.supportPhone.replace(/\s/g, '')}`}>{settings.supportPhone}</a></> : null}.</p>
          : parts.map((part, i) => Array.isArray(part) ? <ul key={i} className="Bullets">{part.map(item => <li key={item}>{item}</li>)}</ul> : <p key={i}>{part}</p>)}
      </section>)}</div>
    </div>
  </div>
}

export function Privacy() { return useLegalPage('privacy') }
export function Terms() { return useLegalPage('terms') }
export function VendorTerms() { return useLegalPage('vendor') }
