'use client';

import { useState } from 'react';
import { bundleId } from '@/lib/catalog';
import { useCart } from './cart-context';
import Link from 'next/link';
import { formatINR, type MenuItem, type Promotion } from '@/lib/types';

export function PublicOffers({ location, offers, items }: {
  location: 'home' | 'menu'; offers: Promotion[]; items: MenuItem[];
}) {
  const visible = offers.filter(offer => offer.location === 'both' || offer.location === location);
  if (!visible.length) return null;
  return <section aria-label="Current offers" className="mx-auto max-w-7xl space-y-4 px-5 py-8 lg:px-8">
    {visible.map(offer => {
      const bundle = offer.pricing === 'bundle';
      const applicable = items.filter(item => item.is_available && offer.item_ids.includes(item.id));
      return <article key={offer.id} className="overflow-hidden rounded-2xl border border-gold/30 bg-charcoal sm:flex">
        {offer.banner_url && <img src={offer.banner_url} alt="" className="max-h-72 w-full bg-black object-contain sm:w-2/5" loading="lazy" />}
        <div className="p-5 sm:p-7">
          <h2 className="font-display text-2xl font-bold text-gold sm:text-3xl">{offer.title}</h2>
          <p className="mt-2 whitespace-pre-line text-sm text-white/75">{offer.description}</p>
          {offer.ends_at && <p className="mt-2 text-sm text-white/55">Until {new Date(offer.ends_at).toLocaleString('en-IN', {
            dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata',
          })} IST</p>}
          {applicable.length > 0 && <ul className="mt-3 space-y-1 text-sm text-white/75">{applicable.map(item =>
            <li key={item.id}>{item.name}{!bundle && offer.pricing !== 'none' && <strong className="ml-2 text-gold">{formatINR(item.price)}</strong>}</li>
          )}</ul>}
          {bundle && <BundleButton offer={offer} />}
          {!bundle && <Link href={location === 'home' ? '/menu#regular-menu' : '#regular-menu'}
            className="mt-4 inline-flex rounded-full bg-gold px-4 py-2 text-sm font-bold text-ink">View menu</Link>}
        </div>
      </article>;
    })}
  </section>;
}

function BundleButton({ offer }: { offer: Promotion }) {
  const { addItem, ready } = useCart();
  const [added, setAdded] = useState(false);
  return <button type="button" disabled={!ready} onClick={() => {
    if (!addItem(bundleId(offer.id), offer.value)) return;
    setAdded(true);
    window.setTimeout(() => setAdded(false), 1200);
  }} className="mt-4 inline-flex rounded-full bg-gold px-4 py-2 text-sm font-bold text-ink disabled:opacity-50">
    {added ? 'Added to cart' : `Add bundle to cart · ${formatINR(offer.value)}`}
  </button>;
}
