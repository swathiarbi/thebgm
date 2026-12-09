'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Camera, ClipboardList, Grid2X2, ImagePlus, LayoutDashboard, LogOut, Settings, Tags } from 'lucide-react';
import { isCurrentOffer } from '@/lib/catalog';
import type { Catalog, StaffAccount } from '@/lib/types';
import type { Mutation } from '@/lib/admin/changes';
import { Accounts, PasswordForm, type SaveAccount } from './accounts';
import { adminRequest, AdminApiError, actionClass, boxClass, secondaryClass, uploadRequest } from './controls';
import { CategoriesManager, MenuManager } from './menu-manager';
import { GalleryManager, OffersManager } from './publishing';

const tabs = [
  { id: 'overview', title: 'Dashboard Overview', icon: LayoutDashboard },
  { id: 'menu', title: 'Menu Management', icon: ClipboardList },
  { id: 'categories', title: 'Categories', icon: Grid2X2 },
  { id: 'offers', title: 'Offers & Promotions', icon: Tags },
  { id: 'gallery', title: 'Gallery Management', icon: Camera },
  { id: 'images', title: 'Image Management', icon: ImagePlus },
  { id: 'account', title: 'Staff Account / Settings', icon: Settings },
] as const;
type Tab = typeof tabs[number]['id'];
type Snapshot = { content: Catalog; revision: number };
type DashboardData = { actor: StaffAccount; catalog: Snapshot | null; accounts: StaffAccount[] };
type Notice = { kind: 'error' | 'success'; text: string };

export default function Dashboard({ actor: initial }: { actor: StaffAccount }) {
  const [data, setData] = useState<DashboardData>({ actor: initial, catalog: null, accounts: [] });
  const [tab, setTab] = useState<Tab>('overview');
  const [addOnOpen, setAddOnOpen] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const revision = useRef(-1);
  const writing = useRef(false);
  const noticeArea = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);

  const showError = useCallback((error: unknown) => {
    if (error instanceof AdminApiError && error.status === 401) {
      window.location.replace('/admin/login');
      return;
    }
    setNotice({ kind: 'error', text: error instanceof Error ? error.message : 'Something went wrong. Please try again.' });
    requestAnimationFrame(() => noticeArea.current?.scrollIntoView({ block: 'nearest' }));
  }, []);

  const load = useCallback(async () => {
    try {
      const result = await adminRequest<DashboardData>('data');
      revision.current = result.catalog?.revision ?? -1;
      setData(result);
      return true;
    } catch (error) {
      showError(error);
      return false;
    } finally { setLoading(false); }
  }, [showError]);

  useEffect(() => { void load(); }, [load]);

  function open(next: Tab, add = false) {
    setTab(next);
    setAddOnOpen(add);
    setNotice(null);
    requestAnimationFrame(() => heading.current?.focus());
  }

  async function run(work: () => Promise<void>, success: string) {
    if (writing.current) return false;
    writing.current = true;
    setBusy(true);
    setNotice(null);
    try {
      await work();
      setNotice({ kind: 'success', text: success });
      return true;
    } catch (error) {
      if (error instanceof AdminApiError && error.status === 409) await load();
      showError(error);
      return false;
    } finally {
      setProgress(null);
      setBusy(false);
      writing.current = false;
    }
  }

  async function save(change: Mutation, photo?: File | null) {
    return run(async () => {
      const body = { change, revision: revision.current };
      if (photo) setProgress(0);
      const result = photo ? await uploadRequest<{ catalog: Snapshot }>(body, photo, setProgress)
        : await adminRequest<{ catalog: Snapshot }>('catalog', body);
      revision.current = result.catalog.revision;
      setData(previous => ({ ...previous, catalog: result.catalog }));
    }, 'Saved successfully.');
  }

  const saveAccount: SaveAccount = (action, body, success) => run(async () => {
    await adminRequest(action, body);
    if (!await load()) throw new Error('The change was saved. Reload the dashboard to see the latest account details.');
  }, success);

  const { actor } = data;
  const catalog = data.catalog?.content;
  return <main className="min-h-screen bg-ink text-warm">
    <div className="mx-auto flex min-h-screen max-w-[1600px] flex-col lg:flex-row">
      <aside className="border-b border-white/10 bg-charcoal lg:w-64 lg:shrink-0 lg:border-b-0 lg:border-r">
        <div className="flex items-center justify-between gap-2 px-4 py-4 lg:flex-wrap lg:px-5 lg:py-6">
          <Link href="/" className="flex min-w-0 items-center gap-2">
            <img src="/images/logo/Untitled_Design_(2).png" alt="" className="h-10 w-10 shrink-0 object-contain" />
            <span className="font-display text-xl font-bold text-gold">THE BGM</span>
          </Link>
          <button className={secondaryClass} disabled={busy} type="button" onClick={() => void run(async () => {
            await adminRequest('logout', {});
            window.location.replace('/admin/login');
          }, 'Signed out.')}><LogOut className="mr-2" size={16} />Sign out</button>
        </div>
        <div className="px-4 pb-3 text-sm text-white/65 lg:px-5">
          <p className="break-all">{actor.email}</p><p>{actor.role === 'owner' ? 'Owner' : 'Staff'}</p>
        </div>
        {!actor.must_change_password && <nav aria-label="Dashboard sections" className="grid grid-cols-2 gap-1 px-3 pb-4 sm:grid-cols-3 lg:grid-cols-1">
          {tabs.map(({ id, title, icon: Icon }) => <button type="button" key={id} aria-current={tab === id ? 'page' : undefined}
            disabled={busy} onClick={() => open(id)} className={`flex min-h-11 items-center gap-2 rounded-lg px-2 py-2 text-left text-sm sm:px-3 ${tab === id ? 'bg-gold text-ink' : 'text-warm hover:bg-white/10'}`}>
            <Icon size={17} className="shrink-0" />{title}
          </button>)}
        </nav>}
      </aside>
      <section className="min-w-0 flex-1 space-y-5 px-4 py-6 sm:px-8 lg:py-9">
        <h1 ref={heading} tabIndex={-1} className="font-display text-3xl font-bold outline-none sm:text-4xl">
          {actor.must_change_password ? 'Set your password' : tabs.find(value => value.id === tab)?.title}
        </h1>
        <div ref={noticeArea} className="sticky top-0 z-10 bg-ink" aria-live="polite">
          {notice && <p role={notice.kind === 'error' ? 'alert' : 'status'}
            className={`rounded-xl border p-3 text-sm ${notice.kind === 'error' ? 'border-red-300/40 text-red-200' : 'border-green-300/40 text-green-200'}`}>{notice.text}</p>}
          {busy && <div role="status" className="text-sm text-gold">
            {progress === null ? 'Saving…' : progress === 100 ? 'Checking and saving photo…' : `Uploading photo… ${progress}%`}
            {progress !== null && <progress className="mt-1 block w-full max-w-sm accent-[#F5BB36]" max={100} value={progress} />}
          </div>}
        </div>
        {loading ? <p role="status">Loading dashboard…</p> : <fieldset disabled={busy} className="min-w-0">
          {actor.must_change_password ? <PasswordForm save={saveAccount} required /> : !catalog
            ? <button className={secondaryClass} type="button" onClick={() => void load()}>Retry loading dashboard</button>
            : <>
              {tab === 'overview' && <Overview catalog={catalog} open={open} />}
              {(tab === 'menu' || tab === 'images') && <MenuManager key={tab} catalog={catalog} images={tab === 'images'} save={save} addOnOpen={addOnOpen} />}
              {tab === 'categories' && <CategoriesManager catalog={catalog} save={save} owner={actor.role === 'owner'} />}
              {tab === 'offers' && <OffersManager catalog={catalog} save={save} addOnOpen={addOnOpen} />}
              {tab === 'gallery' && <GalleryManager catalog={catalog} save={save} addOnOpen={addOnOpen} />}
              {tab === 'account' && <Accounts actor={actor} accounts={data.accounts} save={saveAccount} />}
            </>}
        </fieldset>}
      </section>
    </div>
  </main>;
}

function Overview({ catalog, open }: { catalog: Catalog; open: (tab: Tab, add?: boolean) => void }) {
  const items = catalog.items.filter(item => !item.archived);
  const stats = [
    ['Total menu items', items.length],
    ['Available items', items.filter(item => item.is_available).length],
    ['Out of stock items', items.filter(item => !item.is_available).length],
    ['Active offers', catalog.promotions.filter(offer => isCurrentOffer(offer)).length],
    ['Gallery images', catalog.gallery.length],
  ] as const;
  return <div className="space-y-6">
    <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
      {stats.map(([name, count]) => <div className={boxClass} key={name}>
        <dt className="text-sm text-white/70">{name}</dt>
        <dd className="mt-2 font-display text-3xl font-bold text-gold">{count}</dd>
      </div>)}
    </dl>
    <div className="flex flex-wrap gap-2">
      <button type="button" className={actionClass} onClick={() => open('menu', true)}>+ Add Menu Item</button>
      <button type="button" className={secondaryClass} onClick={() => open('menu')}>Manage Stock</button>
      <button type="button" className={secondaryClass} onClick={() => open('offers', true)}>+ Create Offer</button>
      <button type="button" className={secondaryClass} onClick={() => open('gallery', true)}>+ Upload Gallery Image</button>
    </div>
  </div>;
}
