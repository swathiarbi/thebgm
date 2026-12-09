'use client';

import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { cartLinesSchema, cartSubtotal, makeLine, maxQuantity, reconcileCart } from '@/lib/order-menu';
import type { CartLine, MenuItem } from '@/lib/types';
import { useRestaurantData } from './data-hooks';

type CartState = { lines: CartLine[]; changes: string[]; ready: boolean };
type CartContextValue = CartState & {
  itemCount: number;
  subtotal: number;
  addItem: (id: string, displayedPrice: number) => boolean;
  validateCheckout: () => Promise<CartLine[] | null>;
  acknowledgeChanges: () => void;
  updateQuantity: (id: string, quantity: number) => void;
  removeItem: (id: string) => void;
  clearCart: () => void;
};

const CartContext = createContext<CartContextValue | null>(null);
const CART_KEY = 'the-bgm-cart';
const empty: CartState = { lines: [], changes: [], ready: false };

export async function orderQuote(lines: CartLine[]): Promise<Pick<CartState, 'lines' | 'changes'>> {
  const response = await fetch('/api/order', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(lines.map(line => ({ ...line, item: { ...line.item, image_url: null } }))),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error);
  return result;
}

function refresh(cart: CartState, items: MenuItem[]): CartState {
  const checked = reconcileCart(cart.lines, items);
  if (!checked.changes.length && JSON.stringify(cart.lines) === JSON.stringify(checked.lines)) return cart;
  return { ready: true, lines: checked.lines, changes: [...cart.changes, ...checked.changes] };
}

export function CartProvider({ children }: { children: React.ReactNode }) {
  const { items, bundles, verified } = useRestaurantData();
  const orderable = useMemo(() => items.concat(bundles), [items, bundles]);
  const [cart, setCart] = useState(empty);
  const latestCart = useRef(cart);
  latestCart.current = cart;

  useEffect(() => {
    try {
      const saved = JSON.parse(window.localStorage.getItem(CART_KEY) ?? '[]');
      // Carts from older versions saved just the lines.
      const stored = Array.isArray(saved) ? saved : saved?.lines;
      const entries = Array.isArray(stored) ? stored.slice(0, 200).flatMap(line => {
        const parsed = cartLinesSchema.safeParse([line]);
        return parsed.success ? parsed.data : [];
      }) : [];
      const changes = Array.isArray(saved?.changes) ? saved.changes.filter((value: unknown) => typeof value === 'string') : [];
      setCart({ lines: entries, changes, ready: true });
    } catch {
      setCart({ ...empty, ready: true });
    }
  }, []);

  useEffect(() => {
    if (verified && cart.ready) setCart(current => refresh(current, orderable));
  }, [verified, orderable, cart.ready]);

  useEffect(() => {
    if (!cart.ready) return;
    try { window.localStorage.setItem(CART_KEY, JSON.stringify({ lines: cart.lines, changes: cart.changes })); }
    catch { /* The cart also works in memory when browser storage is unavailable. */ }
  }, [cart]);

  function addItem(id: string, displayedPrice: number) {
    const item = orderable.find(item => item.id === id);
    if (!cart.ready || !item?.is_available || item.price !== displayedPrice) return false;
    setCart(current => {
      const existing = current.lines.find(line => line.item.id === id);
      if (!existing && current.lines.length >= 200) return current;
      const lines = existing
        ? current.lines.map(line => line.item.id === id ? { ...line, quantity: Math.min(maxQuantity, line.quantity + 1) } : line)
        : [...current.lines, makeLine(item, 1)];
      return { ...current, lines };
    });
    return true;
  }

  function updateQuantity(id: string, quantity: number) {
    setCart(current => ({ ...current, lines: quantity <= 0
      ? current.lines.filter(line => line.item.id !== id)
      : current.lines.map(line => line.item.id === id ? { ...line, quantity: Math.min(maxQuantity, quantity) } : line) }));
  }

  async function validateCheckout() {
    if (!cart.ready || !cart.lines.length || cart.changes.length) return null;
    const checked = await orderQuote(cart.lines);
    if (latestCart.current !== cart) throw new Error('Your cart updated while checking. Review it and try again.');
    setCart(current => current === cart
      ? { ...current, lines: checked.lines, changes: checked.changes }
      : current);
    return checked.changes.length || !checked.lines.length ? null : checked.lines;
  }

  return <CartContext.Provider value={{
    ...cart, addItem, validateCheckout, updateQuantity,
    acknowledgeChanges: () => setCart(current => ({ ...current, changes: [] })),
    removeItem: (id: string) => updateQuantity(id, 0),
    clearCart: () => setCart(current => ({ ...current, lines: [], changes: [] })),
    itemCount: cart.lines.reduce((n, line) => n + line.quantity, 0),
    subtotal: cartSubtotal(cart.lines),
  }}>{children}</CartContext.Provider>;
}

export function useCart() {
  const context = useContext(CartContext);
  if (!context) throw new Error('useCart must be used inside CartProvider');
  return context;
}
