/** A campaign photo that fills its box. `photo` comes from lib/campaign.js; `src` overrides it with the shop's own image. */
export default function Photo({ photo, src, sizes = '100vw', widths = [640, 960, 1400, 2000], className = '', eager = false, priority = false, parallax = false }) {
  return <img className={`Photo ${className}`} src={src || photo.src(1400)} srcSet={src ? undefined : photo.srcSet(widths)} sizes={sizes} alt={photo?.alt || ''} style={{ objectPosition: photo?.position }} loading={eager || priority ? 'eager' : 'lazy'} fetchPriority={priority ? 'high' : undefined} decoding="async" data-parallax={parallax ? '' : undefined} />
}
