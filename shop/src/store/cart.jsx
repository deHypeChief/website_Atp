/* eslint-disable react-refresh/only-export-components */
import { createContext, useContext, useEffect, useMemo, useState } from 'react'

const KEY = 'atp-Royale-cart'
const CartContext = createContext(null)
const read = () => { try { return JSON.parse(localStorage.getItem(KEY) || '[]') } catch { return [] } }
const variantKey = item => `${item._id}:${item.size || ''}:${item.color || ''}`

export function CartProvider({ children }) {
  const [items, setItems] = useState(read)
  // The last piece added, so the layout can confirm it with an "Added to bag" panel.
  const [lastAdded, setLastAdded] = useState(null)
  useEffect(() => { localStorage.setItem(KEY, JSON.stringify(items)) }, [items])

  const value = useMemo(() => ({
    items,
    lastAdded,
    dismissAdded() { setLastAdded(null) },
    count: items.reduce((sum, item) => sum + item.quantity, 0),
    total: items.reduce((sum, item) => sum + item.price * item.quantity, 0),
    add(product, options = {}) {
      setItems(current => {
        const colorStock = options.color ? product.colors?.find(option => option.name === options.color)?.stock : undefined
        const stock = Number.isFinite(colorStock) ? colorStock : product.stock
        const incoming = { _id: product._id, slug: product.slug, name: product.name, category: product.category, price: product.price, image: product.images?.[0] || '', stock, quantity: 1, size: options.size || '', color: options.color || '' }
        const key = variantKey(incoming)
        const found = current.find(item => variantKey(item) === key)
        return found ? current.map(item => variantKey(item) === key ? { ...item, stock, quantity: Math.min(stock, item.quantity + 1) } : item) : [...current, incoming]
      })
      setLastAdded({ _id: product._id, slug: product.slug, name: product.name, category: product.category, price: product.price, image: product.images?.[0] || '', size: options.size || '', color: options.color || '', at: Date.now() })
    },
    update(key, quantity) { setItems(current => current.map(item => variantKey(item) === key ? { ...item, quantity: Math.max(1, Math.min(item.stock, quantity)) } : item)) },
    remove(key) { setItems(current => current.filter(item => variantKey(item) !== key)) },
    clear() { setItems([]) },
    keyFor: variantKey,
  }), [items, lastAdded])

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>
}

export const useCart = () => useContext(CartContext)
