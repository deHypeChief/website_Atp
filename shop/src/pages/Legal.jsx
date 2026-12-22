import { Link } from 'react-router-dom'
import { PRIVACY, TERMS, UPDATED } from '../lib/legal'
import { useStoreData } from '../store/data'

const slug = text => text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '')

/** The privacy policy or terms of use, laid out like the help page: topics on the side, text beside them. */
function useLegalPage(kind) {
  const { settings } = useStoreData()
  const email = settings.supportEmail || 'admin@atpinternational.org'
  const privacy = kind === 'privacy'
  const sections = [...(privacy ? PRIVACY : TERMS), ['Contact us', []]]
  return <div className="Wrap Help Legal">
    <header className="PageHead"><h1>{privacy ? 'Privacy policy' : 'Terms of use'}</h1><p>Last updated {UPDATED}. {privacy ? 'How ATP handles your personal information.' : 'The rules for using ATP’s sites and buying from ATP ROYALE.'}</p></header>
    <div className="HelpLayout">
      <nav className="HelpNav" aria-label="On this page">{sections.map(([title]) => <a key={title} href={`#${slug(title)}`}>{title}</a>)}<Link to={privacy ? '/terms' : '/privacy'}>{privacy ? 'Terms of use' : 'Privacy policy'}</Link></nav>
      <div className="HelpBody">{sections.map(([title, parts]) => <section key={title} id={slug(title)}>
        <h2>{title}</h2>
        {title === 'Contact us'
          ? <p>Questions about {privacy ? 'this policy or your information' : 'these terms'}? Email <a href={`mailto:${email}`}>{email}</a>{settings.supportPhone ? <> or call <a href={`tel:${settings.supportPhone.replace(/\s/g, '')}`}>{settings.supportPhone}</a></> : null}.</p>
          : parts.map((part, i) => Array.isArray(part) ? <ul key={i} className="Bullets">{part.map(item => <li key={item}>{item}</li>)}</ul> : <p key={i}>{part}</p>)}
      </section>)}</div>
    </div>
  </div>
}

export function Privacy() { return useLegalPage('privacy') }
export function Terms() { return useLegalPage('terms') }
