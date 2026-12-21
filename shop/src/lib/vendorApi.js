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
}

/**
 * The vendor terms in plain words, shown when applying. This is a summary for vendors; ATP's
 * signed vendor agreement is what binds. Edit here if the terms change.
 */
export const VENDOR_TERMS = [
  'Your stock stays yours and stays with you until it sells.',
  'You set your price per item. ATP sets the price buyers pay and keeps the difference.',
  'Items are sold as ATP ROYALE. Buyers pay ATP, not you, and don\'t see your business name.',
  'When an order is paid, you package it and send it to the buyer within 2 working days, then mark it sent and delivered here.',
  'Your price includes getting the item to the buyer.',
  'You guarantee every item is genuine and exactly as described and photographed.',
  'Use the buyer\'s details only to deliver their order. Don\'t contact buyers for anything else, and don\'t put your own details in the parcel: all contact goes through ATP.',
  'If an item is faulty, fake or not as described, it comes back to ATP. You replace it, or repay what ATP paid you for it, and you share the cost of the return trip.',
  'ATP owes you for a sale once the buyer confirms they received it and it\'s right, and pays by bank transfer to the account you give here. A buyer\'s problem report pauses that payment until it is sorted.',
  'ATP can pause your items or account, for example after complaints.',
]
