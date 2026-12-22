import { API_URL } from './config'

// The vendor portal keeps its own sign-in, separate from the player account.
const KEY = 'atp-vendor-session'
export const vendorSession = () => { try { return JSON.parse(localStorage.getItem(KEY) || 'null') } catch { return null } }
export const saveVendorSession = data => { try { localStorage.setItem(KEY, JSON.stringify(data)) } catch { /* private mode */ } window.dispatchEvent(new Event('atp-vendor-auth')) }
export const clearVendorSession = () => { try { localStorage.removeItem(KEY) } catch { /* ignore */ } window.dispatchEvent(new Event('atp-vendor-auth')) }

async function request(path, options = {}) {
  const token = vendorSession()?.token
  const isForm = options.body instanceof FormData
  const response = await fetch(`${API_URL}/vendor${path}`, {
    ...options,
    headers: { ...(isForm ? {} : { 'Content-Type': 'application/json' }), ...(token ? { Authorization: `Bearer ${token}` } : {}), ...options.headers },
  })
  const data = await response.json().catch(() => ({}))
  if (!response.ok) {
    if (response.status === 401 && token) clearVendorSession()
    const error = new Error(data.message || 'The vendor portal is unavailable. Try again shortly.')
    error.status = response.status
    throw error
  }
  return data
}
const send = (path, body, method = 'POST') => request(path, { method, body: JSON.stringify(body) })

export const vendorApi = {
  apply: body => send('/apply', body),
  checkInvite: code => request(`/invite/${encodeURIComponent(code)}`),
  login: body => send('/login', body),
  forgot: email => send('/forgot-password', { email }),
  reset: body => send('/reset-password', body),
  me: () => request('/me'),
  saveMe: body => send('/me', body, 'PUT'),
  changePassword: body => send('/me/password', body, 'PUT'),
  products: async () => (await request('/products')).products || [],
  createProduct: body => send('/products', body),
  updateProduct: (id, body) => send(`/products/${id}`, body, 'PUT'),
  pauseProduct: (id, paused) => send(`/products/${id}/pause`, { paused }),
  removeProduct: id => request(`/products/${id}`, { method: 'DELETE' }),
  orders: async () => (await request('/orders')).orders || [],
  orderStep: (id, step, note = '') => send(`/orders/${id}/${step}`, { note }),
  payouts: () => request('/payouts'),
  upload: file => { const form = new FormData(); form.append('image', file); return request('/uploads/image', { method: 'POST', body: form }) },
  // A front or back photo: the server keeps it and returns a background-free cut-out when it can.
  itemPhoto: file => { const form = new FormData(); form.append('image', file); return request('/uploads/item-photo', { method: 'POST', body: form }) },
}

/**
 * The vendor terms in plain words, shown when applying. This is a summary for vendors; ATP's
 * signed vendor agreement is what binds. Edit here if the terms change.
 */
export const VENDOR_TERMS = [
  'Your stock stays yours and stays with you until it sells.',
  'You set your price per item. ATP sets the price buyers pay and keeps the difference.',
  'Items are sold as ATP ROYALE. Buyers pay ATP, not you, and don\'t see your business name.',
  'When an order is paid, you confirm here within 24 hours that you have it, or the order is cancelled. Then you bring it to ATP within 2 days. ATP tells you where when you contact us.',
  'ATP checks every item before it goes to the buyer, and delivers it to the buyer itself. Your price includes bringing the item to ATP.',
  'You guarantee every item is genuine and exactly as described and photographed.',
  'You never contact buyers, and you don\'t put your own details on or in the package: all contact goes through ATP.',
  'If an item fails ATP\'s check, you collect it and bring a replacement. If a buyer later finds it faulty, fake or not as described, it comes back to you at your cost, and you replace it or repay what ATP paid you for it.',
  'ATP owes you for a sale as soon as it has received and checked your item, and pays by bank transfer to the account you give here. A buyer\'s problem report pauses that payment until it is sorted.',
  'ATP can pause your items or account, for example after complaints.',
]
