import { useState } from 'react'
import { hasPhoto } from '../lib/productImages'
import CrestMark from './CrestMark'

/** A product photo, or the gold crest on a quiet crest pattern when there is none. */
export default function ProductImage({ src, alt = '', className = '', loading }) {
  const [broken, setBroken] = useState('')
  if (!hasPhoto(src) || broken === src) return <div className={`PImg PImgEmpty ${className}`} role={alt ? 'img' : undefined} aria-label={alt || undefined}><CrestMark /></div>
  return <div className={`PImg ${className}`}><img src={src} alt={alt} loading={loading} onError={() => setBroken(src)} /></div>
}
