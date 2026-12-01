'use client';

import Link from 'next/link';
import { ExternalLink } from 'lucide-react';
import { useEffect, useState } from 'react';
import { launchDates, launchGroups, launchPreview, orderItem } from '@/lib/grand-launch';
import { formatINR } from '@/lib/types';
import { useCart } from './cart-context';

const anchor = 'grand-launch-special';

export function LaunchBanner() {
  const { phase } = useCart();
  if (!phase || phase === 'ended') return null;
  return (
    <aside aria-label="Grand Launch Special" className="border-b border-gold/40 bg-deepRed px-5 py-3">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-x-6 gap-y-2">
        <div>
          <h2 className="font-display text-xl font-bold text-warm sm:text-2xl">Grand Launch Special</h2>
          <p className="text-sm text-white/85">{launchDates}{phase === 'preview' && <> · {launchPreview}</>}</p>
        </div>
        <Link href={`/menu#${anchor}`} className="rounded-full bg-gold px-5 py-3 text-sm font-bold text-ink hover:bg-brightGold">
          View Offer Menu
        </Link>
      </div>
    </aside>
  );
}

export function LaunchMenu() {
  const { phase, addItem } = useCart();
  const [lastAdded, setLastAdded] = useState('');
  const visible = Boolean(phase && phase !== 'ended');

  useEffect(() => {
    if (!visible) return;
    const hash = window.location.hash;
    if (hash === '#' + anchor) document.getElementById(anchor)?.scrollIntoView();
    if (hash === '#regular-menu' || (!hash && new URLSearchParams(window.location.search).has('category'))) {
      document.getElementById('regular-menu')?.scrollIntoView();
    }
  }, [visible]);

  if (!visible) return null;
  return (
    <section id={anchor} aria-labelledby="launch-heading" className="scroll-mt-24 border-b border-gold/25 bg-black/40">
      <div className="mx-auto max-w-7xl px-5 py-8 sm:py-12 lg:px-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="eyebrow">{launchDates}</p>
            <h2 id="launch-heading" className="mt-2 font-display text-3xl font-bold text-warm sm:text-5xl">Grand Launch Special</h2>
            {phase === 'preview' && <p className="mt-3 text-sm text-gold">{launchPreview} · Regular prices apply until then.</p>}
          </div>
          <div className="flex flex-wrap items-center gap-x-5 text-sm font-bold text-gold">
            <a className="py-3 underline underline-offset-4" href="#regular-menu">Browse regular menu</a>
            <a className="inline-flex items-center gap-2 rounded-full border border-gold/50 px-4 py-3" href="/images/offers/grand-launch.webp" target="_blank" rel="noreferrer">
              View full-size poster <ExternalLink size={14} aria-hidden="true" />
            </a>
          </div>
        </div>
        <div className="mt-6 grid items-start gap-4 md:grid-cols-2 xl:grid-cols-3">
          {launchGroups.map(group => (
            <div key={group.name} className="overflow-hidden rounded-2xl border border-gold/25 bg-charcoal">
              <h3 className="border-b border-gold/20 bg-deepRed px-4 py-3 font-display text-xl font-bold text-warm">{group.name}</h3>
              {group.checkAvailability && <p className="px-4 pt-3 text-sm text-gold">Check with restaurant</p>}
              <ul className="divide-y divide-white/10 px-4">
                {group.entries.map(entry => {
                  const item = orderItem(entry.id, phase);
                  return (
                    <li key={entry.id} className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-x-3 py-2.5">
                      <span className="text-base font-medium leading-snug text-warm">{entry.label}</span>
                      <span className="whitespace-nowrap font-bold tabular-nums text-gold">{formatINR(entry.price)}</span>
                      {phase === 'active' && !group.checkAvailability && (
                        <button type="button" disabled={!item?.available}
                          aria-label={`Add ${item?.name ?? entry.label} to cart`}
                          onClick={() => { if (addItem(entry.id, entry.price)) setLastAdded(entry.id); }}
                          className="min-h-[44px] min-w-[52px] rounded-xl border border-gold/45 px-2 text-sm font-bold text-gold hover:bg-gold/10 disabled:border-white/20 disabled:text-white/55">
                          {!item?.available ? 'Sold out' : lastAdded === entry.id ? 'Added' : 'Add'}
                        </button>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
