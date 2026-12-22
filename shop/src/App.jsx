import { BrowserRouter, Route, Routes } from 'react-router-dom'
import StoreLayout from './components/StoreLayout'
import AuthCallback from './pages/AuthCallback'
import Cart from './pages/Cart'
import Catalog from './pages/Catalog'
import Help from './pages/Help'
import Home from './pages/Home'
import NotFound from './pages/NotFound'
import Orders from './pages/Orders'
import PaymentCallback from './pages/PaymentCallback'
import ProductDetail from './pages/ProductDetail'
import VendorApp from './pages/vendor/VendorApp'
import { StoreDataProvider } from './store/data'
import { BASE_PATH } from './lib/config'
import './App.css'

export default function App() {
  return <BrowserRouter basename={BASE_PATH || undefined}><StoreDataProvider><Routes><Route path="vendor/*" element={<VendorApp />} /><Route element={<StoreLayout />}><Route index element={<Home />} /><Route path="catalog" element={<Catalog />} /><Route path="product/:slug" element={<ProductDetail />} /><Route path="cart" element={<Cart />} /><Route path="orders" element={<Orders />} /><Route path="help" element={<Help />} /><Route path="payment/callback" element={<PaymentCallback />} /><Route path="auth/callback" element={<AuthCallback />} /><Route path="*" element={<NotFound />} /></Route></Routes></StoreDataProvider></BrowserRouter>
}
