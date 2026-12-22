import { useState } from 'react'
import { hasPhoto } from '../lib/productImages'

/** A product photo, or a quiet ATP mark when there is none. */
export default function ProductImage({ src, alt = '', className = '', loading }) {
  const [broken, setBroken] = useState('')
  if (!hasPhoto(src) || broken === src) return <div className={`PImg PImgEmpty ${className}`} role={alt ? 'img' : undefined} aria-label={alt || undefined}><span className="PImgMark" aria-hidden="true">ATP</span></div>
  return <div className={`PImg ${className}`}><img src={src} alt={alt} loading={loading} onError={() => setBroken(src)} /></div>
}
