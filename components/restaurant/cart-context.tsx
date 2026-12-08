'use client';

import { createContext, useContext, useEffect, useState } from 'react';
import { makeLine, orderItem, reconcileCart } from '@/lib/order-menu';
import type { CartLine } from '@/lib/types';

type CartState = { lines: CartLine[]; changes: string[]; ready: boolean };
type CartContextValue = CartState & {
  itemCount: number;
  subtotal: number;
  addItem: (id: string, displayedPrice: number) => boolean;
  validatePrice: (id: string, displayedPrice: number) => boolean;
  validateCheckout: () => boolean;
  acknowledgeChanges: () => void;
  updateQuantity: (id: string, quantity: number) => void;
  removeItem: (id: string) => void;
  clearCart: () => void;
};

const CartContext = createContext<CartContextValue | null>(null);
const CART_KEY = 'the-bgm-cart';
const empty: CartState = { lines: [], changes: [], ready: false };

function refresh(cart: CartState): CartState {
  const checked = reconcileCart(cart.lines);
  return { ready: true, lines: checked.lines, changes: [...cart.changes, ...checked.changes] };
}

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [cart, setCart] = useState(empty);

  useEffect(() => {
    try {
      const saved = JSON.parse(window.localStorage.getItem(CART_KEY) ?? '[]');
      // Older versions saved just the lines. Keep pending review notices across reloads.
      const lines = Array.isArray(saved) ? saved : saved?.lines;
      const changes = Array.isArray(saved?.changes) ? saved.changes.filter((s: unknown) => typeof s === 'string') : [];
      setCart(refresh({ lines: Array.isArray(lines) ? lines : [], changes, ready: true }));
    } catch {
      setCart({ ...empty, ready: true });
    }
  }, []);

  useEffect(() => {
    if (cart.ready) {
      try { window.localStorage.setItem(CART_KEY, JSON.stringify({ lines: cart.lines, changes: cart.changes })); }
      catch { /* Ordering still works when storage is unavailable. */ }
    }
  }, [cart]);

  function currentQuote(id: string, displayedPrice: number) {
    const item = orderItem(id);
    return cart.ready && item?.available && item.price === displayedPrice ? item : null;
  }

  function addItem(id: string, displayedPrice: number) {
    const item = currentQuote(id, displayedPrice);
    if (!item) return false;
    setCart(current => {
      const exists = current.lines.some(line => line.item.id === id);
      const lines = exists
        ? current.lines.map(line => line.item.id === id ? { ...line, quantity: line.quantity + 1 } : line)
        : [...current.lines, makeLine(item, 1)];
      return { ...current, lines };
    });
    return true;
  }

  function updateQuantity(id: string, quantity: number) {
    setCart(current => ({ ...current, lines: quantity <= 0
      ? current.lines.filter(line => line.item.id !== id)
      : current.lines.map(line => line.item.id === id ? { ...line, quantity } : line) }));
  }

  function validateCheckout() {
    const checked = refresh(cart);
    if (checked.changes.length) setCart(checked);
    return Boolean(cart.ready && checked.lines.length && !checked.changes.length);
  }

  const value = {
    ...cart, addItem, validateCheckout, updateQuantity,
    validatePrice: (id: string, price: number) => Boolean(currentQuote(id, price)),
    acknowledgeChanges: () => setCart(current => ({ ...current, changes: [] })),
    removeItem: (id: string) => updateQuantity(id, 0),
    clearCart: () => setCart(current => ({ ...current, lines: [], changes: [] })),
    itemCount: cart.lines.reduce((n, line) => n + line.quantity, 0),
    subtotal: cart.lines.reduce((n, line) => n + line.item.price * line.quantity, 0),
  };
  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
  const context = useContext(CartContext);
  if (!context) throw new Error('useCart must be used inside CartProvider');
  return context;
}
