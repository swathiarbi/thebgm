'use client';

import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { launchEnd, launchPhase, launchStart, makeLine, orderItem, reconcileCart, type LaunchPhase } from '@/lib/grand-launch';
import type { CartLine } from '@/lib/types';

type CartState = { lines: CartLine[]; changes: string[]; phase: LaunchPhase | null };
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
const empty: CartState = { lines: [], changes: [], phase: null };

function refresh(cart: CartState, phase: LaunchPhase): CartState {
  const checked = reconcileCart(cart.lines, phase);
  return { phase, lines: checked.lines, changes: [...cart.changes, ...checked.changes] };
}

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [cart, setCart] = useState(empty);

  useEffect(() => {
    const phase = launchPhase();
    try {
      const saved = JSON.parse(window.localStorage.getItem(CART_KEY) ?? '[]');
      // Older versions saved just the lines. Keep pending review notices across reloads.
      const lines = Array.isArray(saved) ? saved : saved?.lines;
      const changes = Array.isArray(saved?.changes) ? saved.changes.filter((s: unknown) => typeof s === 'string') : [];
      setCart(refresh({ lines: Array.isArray(lines) ? lines : [], changes, phase }, phase));
    } catch {
      setCart({ ...empty, phase });
    }
  }, []);

  const syncClock = useCallback(() => {
    const phase = launchPhase();
    setCart(current => current.phase === phase ? current : refresh(current, phase));
  }, []);

  useEffect(() => {
    if (!cart.phase) return;
    const next = cart.phase === 'preview' ? launchStart : launchEnd;
    let timer: number;
    function schedule() {
      syncClock();
      const remaining = next - Date.now();
      if (remaining > 0) timer = window.setTimeout(schedule, Math.min(remaining, 2_147_483_647));
    }
    schedule();
    window.addEventListener('focus', syncClock);
    window.addEventListener('pageshow', syncClock);
    document.addEventListener('visibilitychange', syncClock);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('focus', syncClock);
      window.removeEventListener('pageshow', syncClock);
      document.removeEventListener('visibilitychange', syncClock);
    };
  }, [cart.phase, syncClock]);

  useEffect(() => {
    if (cart.phase) {
      try { window.localStorage.setItem(CART_KEY, JSON.stringify({ lines: cart.lines, changes: cart.changes })); }
      catch { /* Ordering still works when storage is unavailable. */ }
    }
  }, [cart]);

  function currentQuote(id: string, displayedPrice: number) {
    const phase = launchPhase();
    const item = orderItem(id, phase);
    if (phase !== cart.phase) setCart(current => refresh(current, phase));
    return cart.phase && item?.available && item.price === displayedPrice ? item : null;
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
    const phase = launchPhase();
    const checked = refresh(cart, phase);
    if (phase !== cart.phase || checked.changes.length) setCart(checked);
    return Boolean(cart.phase && checked.lines.length && !checked.changes.length);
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
