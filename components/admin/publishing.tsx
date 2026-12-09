'use client';

import { useState } from 'react';
import { byDisplayOrder, isCurrentOffer } from '@/lib/catalog';
import type { Catalog, GalleryImage, Promotion } from '@/lib/types';
import { acceptsPhoto, actionClass, boxClass, Check, fieldClass, FormActions, Input, nextOrder, PhotoPicker, Preview, secondaryClass, Select } from './controls';
import type { Save } from './menu-manager';

export function OffersManager({ catalog, save, addOnOpen }: { catalog: Catalog; save: Save; addOnOpen: boolean }) {
  const [selected, setSelected] = useState<string | null>(addOnOpen ? 'new' : null);
  const offers = [...catalog.promotions].sort(byDisplayOrder);
  return <div className="space-y-3">
    <button className={actionClass} type="button" onClick={() => setSelected('new')}>+ Create Offer</button>
    {selected === 'new' && <OfferForm catalog={catalog} next={nextOrder(offers)} save={save} done={() => setSelected(null)} />}
    {!offers.length && <p className={boxClass}>No offers yet.</p>}
    {offers.map(offer => <article className={boxClass} key={offer.id}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-bold">{offer.title}</h2>
          <p className="text-sm text-white/65">{offerStatus(offer)} · {offer.location === 'both' ? 'Homepage and menu' : offer.location === 'home' ? 'Homepage' : 'Menu'}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button className={secondaryClass} type="button" onClick={() => setSelected(selected === offer.id ? null : offer.id)}>Edit</button>
          <button className={secondaryClass} type="button" onClick={() => void save({ kind: 'offer-status', id: offer.id, is_active: !offer.is_active })}>
            {offer.is_active ? 'Deactivate' : 'Activate'}
          </button>
          <button className={secondaryClass} type="button" onClick={() => {
            if (window.confirm(`Delete ${offer.title}?`)) void save({ kind: 'delete-offer', id: offer.id });
          }}>Delete</button>
        </div>
      </div>
      {selected === offer.id && <OfferForm offer={offer} catalog={catalog} next={0} save={save} done={() => setSelected(null)} />}
    </article>)}
  </div>;
}

function offerStatus(offer: Promotion) {
  if (!offer.is_active) return 'Inactive';
  if (offer.ends_at && Date.parse(offer.ends_at) <= Date.now()) return 'Expired';
  return isCurrentOffer(offer) ? 'Live' : 'Scheduled';
}

const ist = 330 * 60_000;
const toInput = (date?: string | null) => date ? new Date(Date.parse(date) + ist).toISOString().slice(0, 16) : '';
const fromInput = (value: string) => value ? new Date(value + ':00+05:30').toISOString() : null;

function OfferForm({ offer, catalog, next, save, done }: {
  offer?: Promotion; catalog: Catalog; next: number; save: Save; done: () => void;
}) {
  const [title, setTitle] = useState(offer?.title ?? '');
  const [description, setDescription] = useState(offer?.description ?? '');
  const [starts, setStarts] = useState(toInput(offer?.starts_at));
  const [ends, setEnds] = useState(toInput(offer?.ends_at));
  const [order, setOrder] = useState(String(offer?.display_order ?? next));
  const [location, setLocation] = useState<Promotion['location']>(offer?.location ?? 'both');
  const [pricing, setPricing] = useState<Promotion['pricing']>(offer?.pricing ?? 'none');
  const [value, setValue] = useState(String(offer?.value ?? ''));
  const [selected, setSelected] = useState(offer?.item_ids ?? []);
  const [file, setFile] = useState<File | null>(null);
  const [remove, setRemove] = useState(false);

  return <form className={`space-y-4 ${offer ? 'mt-4 border-t border-white/10 pt-4' : boxClass}`} onSubmit={async event => {
    event.preventDefault();
    const submitter = (event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
    const is_active = submitter?.value !== 'draft';
    if (await save({ kind: 'save-offer', id: offer?.id, title, description, starts_at: fromInput(starts),
      ends_at: fromInput(ends), is_active, display_order: Number(order), location, pricing,
      value: pricing === 'none' ? 0 : Number(value), item_ids: selected,
      image: file ? 'replace' : remove ? 'remove' : 'keep' }, file)) done();
  }}>
    <Input label="Offer title" required maxLength={120} value={title} onChange={event => setTitle(event.target.value)} />
    <label className="block text-sm text-white/80">Description
      <textarea className={fieldClass} required rows={3} maxLength={1500} value={description} onChange={event => setDescription(event.target.value)} />
    </label>
    <div className="grid gap-3 sm:grid-cols-2">
      <Input label="Start (IST, optional)" type="datetime-local" value={starts} onChange={event => setStarts(event.target.value)} />
      <Input label="Expiry (IST, optional)" type="datetime-local" value={ends} onChange={event => setEnds(event.target.value)} />
      <Select label="Show offer on" value={location} onChange={value => setLocation(value as Promotion['location'])}>
        <option value="both">Homepage and menu</option><option value="home">Homepage</option><option value="menu">Menu</option>
      </Select>
      <Input label="Display order" required type="number" min="0" max="100000" value={order} onChange={event => setOrder(event.target.value)} />
      <Select label="Pricing" value={pricing} onChange={value => setPricing(value as Promotion['pricing'])}>
        <option value="none">Announcement only</option><option value="fixed">Price per selected dish</option><option value="percent">Percentage off selected dishes</option><option value="bundle">Bundle price for all selected dishes</option>
      </Select>
      {pricing !== 'none' && <Input label={pricing === 'percent' ? 'Discount (%)' : pricing === 'bundle' ? 'Bundle price (₹)' : 'Offer price per dish (₹)'}
        type="number" required step="0.01" min={pricing === 'percent' ? '0.01' : '0'} max={pricing === 'percent' ? '100' : '100000'}
        value={value} onChange={event => setValue(event.target.value)} />}
    </div>
    <fieldset className="rounded-lg border border-white/15 p-3">
      <legend className="px-1 text-sm text-white/80">Applicable dishes {pricing === 'none' ? '(optional)' : ''}</legend>
      <div className="grid max-h-52 gap-x-4 overflow-y-auto sm:grid-cols-2">
        {catalog.items.filter(item => !item.archived).sort(byDisplayOrder).map(item =>
          <Check key={item.id} label={item.name} checked={selected.includes(item.id)}
            onChange={checked => setSelected(previous => checked ? [...previous, item.id] : previous.filter(id => id !== item.id))} />)}
      </div>
    </fieldset>
    <PhotoPicker current={remove ? null : offer?.banner_url} file={file} select={setFile}
      remove={!remove && offer?.banner_url ? () => { setRemove(true); setFile(null); } : undefined} removeLabel="Remove banner" />
    <div className="flex flex-wrap gap-2">
      <button type="submit" value="publish" className={actionClass}>{offer?.is_active ? 'Save and keep active' : 'Publish Offer'}</button>
      <button type="submit" value="draft" className={secondaryClass}>Save Draft</button>
      <button type="button" className={secondaryClass} onClick={done}>Cancel</button>
    </div>
  </form>;
}

export function GalleryManager({ catalog, save, addOnOpen }: { catalog: Catalog; save: Save; addOnOpen: boolean }) {
  const [uploading, setUploading] = useState(addOnOpen);
  const [selected, setSelected] = useState<string | null>(null);
  const gallery = [...catalog.gallery].sort(byDisplayOrder);
  return <div className="space-y-4">
    <button className={actionClass} type="button" onClick={() => setUploading(true)}>+ Upload Gallery Images</button>
    {uploading && <GalleryUpload next={nextOrder(gallery)} save={save} done={() => setUploading(false)} />}
    {!gallery.length && <p className={boxClass}>No gallery photos yet.</p>}
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{gallery.map(image => <article className={boxClass} key={image.id}>
      <img src={image.image_url} alt={image.caption || 'Gallery photo'} loading="lazy" className="aspect-[4/3] w-full rounded-lg bg-black object-contain" />
      <h2 className="mt-3 break-words font-bold">{image.caption || 'Gallery photo'}</h2>
      <p className="mb-3 text-sm text-white/65">{image.is_published ? 'Published' : 'Hidden'} · Order {image.display_order}</p>
      <div className="flex flex-wrap gap-2">
        <button className={secondaryClass} type="button" onClick={() => setSelected(selected === image.id ? null : image.id)}>Edit / Replace</button>
        <button className={secondaryClass} type="button" onClick={() => void save({ kind: 'gallery-status', id: image.id, is_published: !image.is_published })}>
          {image.is_published ? 'Hide' : 'Publish'}
        </button>
        <button className={secondaryClass} type="button" onClick={() => {
          if (window.confirm('Delete this photo from the gallery?')) void save({ kind: 'delete-gallery', id: image.id });
        }}>Delete</button>
      </div>
      {selected === image.id && <GalleryEdit image={image} save={save} done={() => setSelected(null)} />}
    </article>)}</div>
  </div>;
}

function GalleryEdit({ image, save, done }: { image: GalleryImage; save: Save; done: () => void }) {
  const [caption, setCaption] = useState(image.caption);
  const [order, setOrder] = useState(String(image.display_order));
  const [file, setFile] = useState<File | null>(null);
  return <form className="mt-4 space-y-3 border-t border-white/10 pt-4" onSubmit={async event => {
    event.preventDefault();
    if (await save({ kind: 'save-gallery', id: image.id, caption, display_order: Number(order),
      is_published: image.is_published, image: file ? 'replace' : 'keep' }, file)) done();
  }}>
    <Input label="Caption" maxLength={250} value={caption} onChange={event => setCaption(event.target.value)} />
    <Input label="Display order" type="number" required min="0" max="100000" value={order} onChange={event => setOrder(event.target.value)} />
    <PhotoPicker current={image.image_url} file={file} select={setFile} />
    <FormActions cancel={done} />
  </form>;
}

type Incoming = { key: string; file: File; caption: string };

function GalleryUpload({ next, save, done }: { next: number; save: Save; done: () => void }) {
  const [files, setFiles] = useState<Incoming[]>([]);
  const [published, setPublished] = useState(true);
  const [sending, setSending] = useState(false);
  const [completed, setCompleted] = useState('');
  return <form className={`space-y-3 ${boxClass}`} onSubmit={async event => {
    event.preventDefault();
    setSending(true);
    setCompleted('');
    let count = 0;
    try {
      for (const [index, entry] of Array.from(files.entries())) {
        const saved = await save({ kind: 'save-gallery', caption: entry.caption, image: 'replace',
          display_order: Math.min(100_000, next + index), is_published: published }, entry.file);
        if (!saved) break;
        count++;
        setFiles(previous => previous.filter(item => item.key !== entry.key));
      }
      if (count === files.length) done();
      else setCompleted(`${count} of ${files.length} photos saved. Review the remaining files before retrying.`);
    } finally {
      setSending(false);
    }
  }}>
    <h2 className="font-display text-xl font-bold">Upload gallery photos</h2>
    <Input label="Choose gallery photos" type="file" accept={acceptsPhoto} multiple disabled={sending}
      onChange={event => {
        setCompleted('');
        setFiles(Array.from(event.target.files ?? []).map(file => ({ key: crypto.randomUUID(), file, caption: '' })));
      }} />
    <p className="text-xs text-white/65">JPG, PNG or WebP, up to 4 MB per photo.</p>
    <div className="grid gap-3 sm:grid-cols-2">{files.map(entry => <div key={entry.key} className="space-y-2 rounded-lg border border-white/15 p-3">
      <Preview file={entry.file} /><p className="break-all text-xs text-white/65">{entry.file.name}</p>
      <Input label="Caption" maxLength={250} value={entry.caption} onChange={event => {
        const caption = event.target.value;
        setFiles(previous => previous.map(item => item.key === entry.key ? { ...item, caption } : item));
      }} />
      <button type="button" className={secondaryClass} onClick={() => setFiles(previous => previous.filter(item => item.key !== entry.key))}>Remove from upload</button>
    </div>)}</div>
    <Check label="Publish photos after uploading" checked={published} onChange={setPublished} />
    {completed && <p role="status" className="text-sm text-gold">{completed}</p>}
    <div className="flex flex-wrap gap-2">
      <button className={actionClass} type="submit" disabled={!files.length || sending}>{sending ? 'Uploading…' : 'Upload photos'}</button>
      <button className={secondaryClass} type="button" disabled={sending} onClick={done}>Cancel</button>
    </div>
  </form>;
}
