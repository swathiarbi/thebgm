'use client';

import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import type { PublicCatalog } from '@/lib/types';

const RestaurantData = createContext<(PublicCatalog & { verified: boolean }) | null>(null);

export function RestaurantDataProvider({ initial, children }: { initial: PublicCatalog; children: React.ReactNode }) {
  const pathname = usePathname();
  const [catalog, setCatalog] = useState(initial);
  const [verified, setVerified] = useState(false);
  const pending = useRef<AbortController | null>(null);
  const refresh = useCallback(async () => {
    if (pending.current) return;
    const request = new AbortController();
    pending.current = request;
    try {
      const response = await fetch('/api/catalog', { cache: 'no-store', signal: request.signal });
      if (!response.ok) throw new Error('Catalog unavailable');
      const data: PublicCatalog = await response.json();
      if (!request.signal.aborted) {
        setCatalog(data);
        setVerified(true);
      }
    } catch {
      if (!request.signal.aborted) setVerified(false);
    } finally {
      if (pending.current === request) pending.current = null;
    }
  }, []);

  useEffect(() => {
    if (pathname.startsWith('/admin')) return;
    const onVisible = () => { if (document.visibilityState === 'visible') void refresh(); };
    void refresh();
    const timer = window.setInterval(onVisible, 20_000);
    window.addEventListener('focus', onVisible);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      pending.current?.abort();
      pending.current = null;
      window.clearInterval(timer);
      window.removeEventListener('focus', onVisible);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [pathname, refresh]);

  return <RestaurantData.Provider value={{ ...catalog, verified }}>{children}</RestaurantData.Provider>;
}

export function useRestaurantData() {
  const data = useContext(RestaurantData);
  if (!data) throw new Error('Missing restaurant data provider');
  return { ...data, loading: false };
}
