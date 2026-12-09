import 'server-only';
import { allCategories, allItems } from '@/lib/menu';
import gallery from '@/content/gallery.json';
import { publicCatalog } from '@/lib/catalog';
import type { Catalog } from '@/lib/types';
import { db } from './db';

export type StoredCatalog = { content: Catalog; revision: number };
const baseline: Catalog = { categories: allCategories, items: allItems, gallery, promotions: [] };

export async function storedCatalog() {
  const result = await db().query<StoredCatalog>('SELECT content, revision FROM bgm_catalog WHERE id');
  if (!result.rows[0]) throw new Error('Run npm run db:setup to initialize BGM content.');
  return result.rows[0];
}

export async function liveCatalog() {
  return publicCatalog(process.env.DATABASE_URL ? (await storedCatalog()).content : baseline);
}

export async function initialCatalog() {
  try {
    return await liveCatalog();
  } catch {
    // Keep the site readable during an outage. Ordering still requires a live quote.
    const safe = publicCatalog(baseline);
    return { ...safe, items: safe.items.map(item => ({ ...item, is_available: false })) };
  }
}
