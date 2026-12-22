import { useState } from 'react'
import crest from '../assets/brand/crest.png'
import { hasPhoto } from '../lib/productImages'

/** A product photo, or the crest on a plain panel when there is none. */
export default function ProductImage({ src, alt = '', className = '', loading }) {
  const [broken, setBroken] = useState('')
  if (!hasPhoto(src) || broken === src) return <div className={`PImg PImgEmpty ${className}`} role={alt ? 'img' : undefined} aria-label={alt || undefined}><img src={crest} alt="" /></div>
  return <div className={`PImg ${className}`}><img src={src} alt={alt} loading={loading} onError={() => setBroken(src)} /></div>
}
