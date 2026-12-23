import { API_URL, DEFAULT_SETTINGS } from './config'
import { sessionExpired } from './auth'

// The signed-in player, or null. A session whose token has run out counts as signed out,
// so the shop never sends a dead token or shows someone as signed in when they aren't.
const session = () => {
  try {
    const value = JSON.parse(localStorage.getItem('user-payload') || 'null')
    return value?.auth?.token && !sessionExpired(value.auth.token) ? value : null
  } catch { return null }
}

async function request(path, options = {}) {
  const token = session()?.auth?.token
  const response = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: { ...(options.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }), ...(token ? { Authorization: `Bearer ${token}` } : {}), ...options.headers },
  })
  const data = await response.json().catch(() => ({}))
  if (!response.ok) {
    const error = new Error(data.message || 'The ATP ROYALE service is unavailable.')
    error.status = response.status
    error.code = data.code
    error.email = data.email
    throw error
  }
  return data
}

export const getProducts = async () => (await request('/store/products')).products || []
export const getProduct = async slug => (await request(`/store/products/${encodeURIComponent(slug)}`)).product
export const getSettings = async () => ({ ...DEFAULT_SETTINGS, ...((await request('/store/settings')).settings || {}) })
export const createCheckout = payload => request('/store/checkout', { method: 'POST', body: JSON.stringify(payload) })
export const verifyOrder = (id, reference) => request(`/store/orders/${encodeURIComponent(id)}/verify?reference=${encodeURIComponent(reference)}`)
export const getMyOrders = async () => (await request('/store/orders/me')).orders || []
export const getSession = session

// Shop accounts. Shoppers and ATP members sign in the same way: it is one ATP account.
const post = (path, body) => request(path, { method: 'POST', body: JSON.stringify(body) })
export const signIn = async ({ email, password }) => (await post('/signUser', { email: email.trim(), password })).data
export const joinShop = form => post('/store/account/join', { ...form, email: form.email.trim() })
export const confirmEmail = async (email, code) => (await post('/verify-email', { email, code })).data
export const resendCode = email => post('/verify-email/resend', { email })
export const forgotPassword = email => post('/forgot-password', { email: email.trim(), from: 'shop' })
export const resetPassword = ({ email, code, newPassword }) => post('/reset-password', { email: email.trim(), resetCode: code, newPassword })
export const getUser = () => session()?.user || null

// Premium members' price in the store (0 when not a member or not signed in).
export const getMemberPrice = () => request('/store/member-price')

// Delivery choices and fees for a basket, shown before checkout.
export const getDeliveryOptions = async (subtotal, productIds = [], state = '', city = '') => (await request(`/store/delivery-options?subtotal=${encodeURIComponent(subtotal)}&products=${encodeURIComponent(productIds.join(','))}&state=${encodeURIComponent(state)}&city=${encodeURIComponent(city)}`)).options || []
// Report a problem with a paid order, and the buyer's reports so far.
export const reportProblem = (orderId, payload) => request(`/store/orders/${encodeURIComponent(orderId)}/complaints`, { method: 'POST', body: JSON.stringify(payload) })
export const getMyComplaints = async () => (await request('/store/complaints/me')).complaints || []
// Where ATP delivers: [{ state, cities: [names with their own price], wholeState }]
export const getDeliveryAreas = async () => (await request('/store/delivery-states')).areas || []
export const uploadProofPhoto = file => { const form = new FormData(); form.append('image', file); return request('/store/uploads/proof', { method: 'POST', body: form }) }
// The buyer says their order arrived and is right.
export const confirmReceived = orderId => request(`/store/orders/${encodeURIComponent(orderId)}/received`, { method: 'POST' })
