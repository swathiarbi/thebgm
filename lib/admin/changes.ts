import 'server-only';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import type { Catalog, MenuCategory } from '@/lib/types';
import { transaction } from './db';
import { currentStaff } from './auth';
import type { StoredCatalog } from './catalog-store';

const id = z.string().min(1).max(100);
const name = z.string().trim().min(1).max(120);
const price = z.number().min(0).max(100_000).refine(value => Math.abs(value * 100 - Math.round(value * 100)) < 0.000001, 'Use up to two decimal places.');
const order = z.number().int().min(0).max(100_000);
const image = z.enum(['keep', 'remove', 'replace']);
const date = z.string().datetime({ offset: true }).nullable();

export class RequestError extends Error {
  constructor(message: string, public status = 400) { super(message); }
}

export const mutationSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('save-item'), id: id.optional(), image, name, category_id: id,
    description: z.string().trim().max(1000), price, display_order: order, is_available: z.boolean(),
    is_featured: z.boolean() }),
  z.object({ kind: z.literal('stock'), id, is_available: z.boolean() }),
  z.object({ kind: z.literal('archive-item'), id }),
  z.object({ kind: z.literal('item-photo'), id, image: z.enum(['remove', 'replace']) }),
  z.object({ kind: z.literal('save-category'), id: id.optional(), image, name,
    display_order: order, is_active: z.boolean() }),
  z.object({ kind: z.literal('delete-category'), id }),
  z.object({ kind: z.literal('save-offer'), id: id.optional(), image, title: name,
    description: z.string().trim().min(1).max(1500), starts_at: date, ends_at: date, is_active: z.boolean(),
    display_order: order, location: z.enum(['home', 'menu', 'both']), item_ids: z.array(id).max(200),
    pricing: z.enum(['none', 'fixed', 'percent', 'bundle']), value: price }),
  z.object({ kind: z.literal('offer-status'), id, is_active: z.boolean() }),
  z.object({ kind: z.literal('delete-offer'), id }),
  z.object({ kind: z.literal('save-gallery'), id: id.optional(), image,
    caption: z.string().trim().max(250), display_order: order, is_published: z.boolean() }),
  z.object({ kind: z.literal('gallery-status'), id, is_published: z.boolean() }),
  z.object({ kind: z.literal('delete-gallery'), id }),
]);
export type Mutation = z.infer<typeof mutationSchema>;

export function ownerOnly(change: Mutation) {
  return change.kind === 'save-category' || change.kind === 'delete-category';
}

function find<T extends { id: string }>(records: T[], lookup: string) {
  const entry = records.find(record => record.id === lookup);
  if (!entry) throw new RequestError('This record no longer exists.', 404);
  return entry;
}

function save<T extends { id: string }>(records: T[], value: T) {
  const index = records.findIndex(record => record.id === value.id);
  if (index === -1) records.push(value);
  else records[index] = value;
}

function slug(name: string, records: { slug: string }[]) {
  const base = name.normalize('NFKD').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'bgm';
  let candidate = base;
  let suffix = 2;
  while (records.some(record => record.slug === candidate)) candidate = `${base}-${suffix++}`;
  return candidate;
}

function applyChange(content: Catalog, change: Mutation, photo: string | null) {
  const recordId = change.id ?? randomUUID();
  const image = (previous?: string | null) => {
    if (!('image' in change) || change.image === 'keep') return previous ?? null;
    return change.image === 'replace' ? photo : null;
  };
  const item = () => {
    const item = find(content.items, recordId);
    if (item.archived) throw new RequestError('This dish has been removed.', 404);
    return item;
  };

  switch (change.kind) {
    case 'save-item': {
      const existing = change.id ? item() : undefined;
      find(content.categories, change.category_id);
      const { kind, image: _image, id, ...fields } = change;
      save(content.items, { ...fields, id: recordId, slug: existing?.slug ?? slug(change.name, content.items),
        image_url: image(existing?.image_url) });
      break;
    }
    case 'stock': item().is_available = change.is_available; break;
    case 'archive-item': item().archived = true; break;
    case 'item-photo': { const dish = item(); dish.image_url = image(dish.image_url); break; }
    case 'save-category': {
      const existing: MenuCategory | undefined = change.id ? find(content.categories, recordId) : undefined;
      save(content.categories, { id: recordId, name: change.name, slug: existing?.slug ?? slug(change.name, content.categories),
        image_url: image(existing?.image_url), is_active: change.is_active, display_order: change.display_order });
      break;
    }
    case 'delete-category':
      find(content.categories, recordId);
      if (content.items.some(item => item.category_id === recordId && !item.archived)) {
        throw new RequestError('Move dishes to another category before deleting this category.', 409);
      }
      content.categories = content.categories.filter(category => category.id !== recordId);
      break;
    case 'save-offer': {
      const existing = change.id ? find(content.promotions, recordId) : undefined;
      if (change.starts_at && change.ends_at && Date.parse(change.ends_at) <= Date.parse(change.starts_at)) {
        throw new RequestError('Expiry must be after the start time.');
      }
      const selected = Array.from(new Set(change.item_ids));
      const previousIds = existing?.item_ids ?? [];
      for (const itemId of selected) {
        if (!previousIds.includes(itemId) && !content.items.some(item => !item.archived && item.id === itemId)) {
          throw new RequestError('Select dishes that are still on the menu.');
        }
      }
      if (change.pricing !== 'none' && (!selected.length || (change.pricing === 'percent' && (change.value <= 0 || change.value > 100)))) {
        throw new RequestError('Select at least one dish and enter a valid offer price or percentage.');
      }
      if (change.pricing === 'bundle' && selected.length < 2) {
        throw new RequestError('Select at least two dishes for a bundle.');
      }
      const { kind, image: _image, id, ...fields } = change;
      save(content.promotions, { ...fields, id: recordId, item_ids: selected, banner_url: image(existing?.banner_url) });
      break;
    }
    case 'offer-status': find(content.promotions, recordId).is_active = change.is_active; break;
    case 'delete-offer':
      find(content.promotions, recordId);
      content.promotions = content.promotions.filter(offer => offer.id !== recordId);
      break;
    case 'save-gallery': {
      const existing = change.id ? find(content.gallery, recordId) : undefined;
      const image_url = image(existing?.image_url);
      if (!image_url) throw new RequestError('Choose a gallery photo.');
      save(content.gallery, { id: recordId, image_url, caption: change.caption,
        display_order: change.display_order, is_published: change.is_published });
      break;
    }
    case 'gallery-status': find(content.gallery, recordId).is_published = change.is_published; break;
    case 'delete-gallery':
      find(content.gallery, recordId);
      content.gallery = content.gallery.filter(entry => entry.id !== recordId);
      break;
  }
  return recordId;
}

export async function saveCatalog(hash: string, revision: number, change: Mutation, photo: string | null) {
  return transaction(async client => {
    const actor = await currentStaff(client, hash);
    if (!actor || actor.must_change_password || (ownerOnly(change) && actor.role !== 'owner')) {
      throw new RequestError('You do not have permission for this action.', 403);
    }
    const { rows: [catalog] } = await client.query<StoredCatalog>('SELECT content, revision FROM bgm_catalog WHERE id FOR UPDATE');
    if (!catalog) throw new RequestError('The catalog has not been set up.', 503);
    if (catalog.revision !== revision) throw new RequestError('Another change was saved. Review the latest entries and try again.', 409);
    const recordId = applyChange(catalog.content, change, photo);
    await client.query('UPDATE bgm_catalog SET revision = revision + 1, content = $1 WHERE id', [catalog.content]);
    await client.query('INSERT INTO bgm_audit (staff_id, action, record_id) VALUES ($1, $2, $3)',
      [actor.id, change.kind, recordId]);
    return { content: catalog.content, revision: catalog.revision + 1 };
  });
}
