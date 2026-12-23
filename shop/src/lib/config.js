export const API_URL = (import.meta.env.VITE_SERVER_API || '/api').replace(/\/$/, '')
export const CLIENT_URL = (import.meta.env.VITE_CLIENT_URL || 'http://localhost:3000').replace(/\/$/, '')
// Where the shop is mounted: '' at the root of its own address, or a path such as '/shop' on the main site.
// Set VITE_BASE_PATH to be explicit; otherwise a URL starting with /shop is taken to mean the shop lives there.
export const BASE_PATH = (import.meta.env.VITE_BASE_PATH ?? (/^\/shop(\/|$)/.test(window.location.pathname) ? '/shop' : '')).replace(/\/$/, '')
export const SHOP_URL = (import.meta.env.VITE_SHOP_URL || `${window.location.origin}${BASE_PATH}`).replace(/\/$/, '')

export const DEFAULT_SETTINGS = {
  name: 'ATP ROYALE',
  announcement: '',
  heroEyebrow: 'ATP ROYALE / Collection 01',
  heroTitle: 'Dress for the next point.',
  heroSubtitle: 'Court-built essentials and club pieces for the way you play, train and move.',
  heroImage: '',
  primaryCta: 'Shop the collection',
  secondaryCta: 'Explore court gear',
  deliveryNote: 'Abuja delivery in 1–2 working days. Nationwide delivery in 3–5 working days.',
  returnsNote: "Something wrong with your order? Make a return claim from your orders page with photos. Every claim is processed within 30 days, and we then take the right action: we collect the item and replace it, take it back, or refund you. We don't take returns for a change of mind.",
  problemReportDays: 30,
  // The landing page shows products by category: this many categories, and this many items in each.
  homeCategories: 4,
  homePerCategory: 3,
  supportPhone: '',
  supportEmail: '',
}

export const INSTAGRAM_URL = 'https://www.instagram.com/amateurtennispro'

export const money = value => `₦${Number(value || 0).toLocaleString('en-NG')}`
