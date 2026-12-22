/** A two-line headline: the last word goes on its own line, in gold. */
export default function Heading({ as: Tag = 'h2', text, id, className = '' }) {
  const words = String(text || '').trim().split(/\s+/)
  const last = words.length > 1 ? words.pop() : ''
  return <Tag id={id} className={`Two ${className}`}><span>{words.join(' ')}</span>{last && <span className="Gold">{last}</span>}</Tag>
}
