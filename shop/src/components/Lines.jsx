/** A heading set line by line; each line rises out of its own mask when it scrolls into view. */
export default function Lines({ as: Tag = 'h2', lines, className = '' }) {
  return <Tag className={`Lines ${className}`} data-lines="">
    {lines.filter(Boolean).map((line, i) => <span className="Ln" key={i}><span className="LnIn">{line}</span></span>)}
  </Tag>
}
