import { Link } from 'react-router-dom'

export default function NotFound() { return <div className="Wrap PageState"><h1>Page not found.</h1><p>The link may be old, or the item may have been taken down.</p><Link className="Btn" to="/">Go to the shop</Link></div> }
