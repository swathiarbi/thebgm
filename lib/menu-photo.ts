import type { MenuItem } from './types';

export const sharedMenuPhoto = '/images/menu/shared-biryani.webp';

export function menuPhoto(item: MenuItem) {
  return item.image_url || item.category?.image_url || sharedMenuPhoto;
}
