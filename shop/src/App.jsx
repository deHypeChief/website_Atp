import { Suspense, lazy as reactLazy } from 'react'
import { BrowserRouter, Route, Routes } from 'react-router-dom'
import StoreLayout from './components/StoreLayout'
import Catalog from './pages/Catalog'
import Home from './pages/Home'
import ProductDetail from './pages/ProductDetail'
import { StoreDataProvider } from './store/data'
import { BASE_PATH } from './lib/config'
import { loadOrReload } from './lib/freshness'
import UpdateBar from './components/UpdateBar'

// A page whose file is gone after an update reloads onto the new version instead of breaking.
const lazy = load => reactLazy(loadOrReload(load))
import './App.css'

// Browsing pages load with the shop; the rest load when needed, and in the background once the page is idle.
const pages = {
  cart: () => import('./pages/Cart'),
  orders: () => import('./pages/Orders'),
  order: () => import('./pages/GuestOrder'),
  help: () => import('./pages/Help'),
  lookbook: () => import('./pages/Lookbook'),
  legal: () => import('./pages/Legal'),
  payment: () => import('./pages/PaymentCallback'),
  auth: () => import('./pages/AuthCallback'),
  missing: () => import('./pages/NotFound'),
  vendor: () => import('./pages/vendor/VendorApp'),
  account: () => import('./pages/account/AccountApp'),
}
const Cart = lazy(pages.cart)
const Orders = lazy(pages.orders)
const GuestOrder = lazy(pages.order)
const Help = lazy(pages.help)
const Lookbook = lazy(pages.lookbook)
const Privacy = lazy(() => pages.legal().then(m => ({ default: m.Privacy })))
const Terms = lazy(() => pages.legal().then(m => ({ default: m.Terms })))
const VendorTerms = lazy(() => pages.legal().then(m => ({ default: m.VendorTerms })))
const PaymentCallback = lazy(pages.payment)
const AuthCallback = lazy(pages.auth)
const NotFound = lazy(pages.missing)
const VendorApp = lazy(pages.vendor)
const AccountApp = lazy(pages.account)
if (typeof window !== 'undefined') {
  const warm = () => ['cart', 'help', 'orders', 'lookbook'].forEach(name => pages[name]())
  window.addEventListener('load', () => (window.requestIdleCallback || (fn => setTimeout(fn, 2500)))(warm), { once: true })
}
const Wait = ({ children }) => <Suspense fallback={<div className="PageWait" />}>{children}</Suspense>

export default function App() {
  return <BrowserRouter basename={BASE_PATH || undefined}><UpdateBar /><StoreDataProvider><Routes><Route path="vendor/*" element={<Wait><VendorApp /></Wait>} /><Route path="account/*" element={<Wait><AccountApp /></Wait>} /><Route element={<StoreLayout />}><Route index element={<Home />} /><Route path="catalog" element={<Catalog />} /><Route path="product/:slug" element={<ProductDetail />} /><Route path="cart" element={<Wait><Cart /></Wait>} /><Route path="orders" element={<Wait><Orders /></Wait>} /><Route path="order/:id" element={<Wait><GuestOrder /></Wait>} /><Route path="help" element={<Wait><Help /></Wait>} /><Route path="lookbook" element={<Wait><Lookbook /></Wait>} /><Route path="privacy" element={<Wait><Privacy /></Wait>} /><Route path="terms" element={<Wait><Terms /></Wait>} /><Route path="vendor-terms" element={<Wait><VendorTerms /></Wait>} /><Route path="payment/callback" element={<Wait><PaymentCallback /></Wait>} /><Route path="auth/callback" element={<Wait><AuthCallback /></Wait>} /><Route path="*" element={<Wait><NotFound /></Wait>} /></Route></Routes></StoreDataProvider></BrowserRouter>
}
