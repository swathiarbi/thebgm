'use client';

import type { PublicCatalog } from '@/lib/types';
import { CartProvider } from './cart-context';
import { RestaurantDataProvider } from './data-hooks';

export function AppProviders({ initial, children }: { initial: PublicCatalog; children: React.ReactNode }) {
  return <RestaurantDataProvider initial={initial}><CartProvider>{children}</CartProvider></RestaurantDataProvider>;
}
