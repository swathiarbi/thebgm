import catalog from '@/content/menu.json';
import type { MenuCategory, ManagedItem } from './types';

// Next's webpack build includes every category created by the CMS.
declare const require: {
  context(path: string, recursive: boolean, pattern: RegExp): {
    (key: string): MenuCategory;
    keys(): string[];
  };
};

const categoryFiles = require.context('../content/categories', false, /^\.\/[^/]+\.json$/);
const byDisplayOrder = (a: { display_order: number }, b: { display_order: number }) =>
  a.display_order - b.display_order;

export const allCategories = categoryFiles.keys().map(key => categoryFiles(key)).sort(byDisplayOrder);
type CatalogItem = Omit<ManagedItem, 'image_url' | 'description'> & {
  description?: string;
  image_url?: string | null;
};
const sourceItems: CatalogItem[] = catalog.items;
export const allItems: ManagedItem[] = sourceItems.map(item => ({
  ...item,
  description: item.description ?? '',
  image_url: item.image_url || null,
})).sort(byDisplayOrder);
