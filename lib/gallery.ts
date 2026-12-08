import type { GalleryImage } from './types';

export const posterUrl = '/images/gallery/bgm-nati-kitchen.webp';
const featured = [
  { id: 'bgm-biryani', image_url: '/images/food/image.png', caption: 'Chicken biryani served with raita at BGM' },
  { id: 'bgm-brand', image_url: posterUrl, caption: 'BGM Nati Style Non-Veg Kitchen poster in Kannada and English' },
  { id: 'bgm-interior', image_url: '/images/gallery/bgm-interior.webp', caption: 'Inside BGM with a flower-decorated counter' },
];

export function galleryImages(gallery: GalleryImage[]) {
  const seen = new Set(['/images/menu/image.png', '/images/offers/grand-launch.webp']);
  return [...featured, ...gallery.filter(image => image.is_published)].filter(image => {
    const path = image.image_url.split(/[?#]/)[0].replace(/^https?:\/\/[^/]+/, '');
    if (seen.has(path)) return false;
    seen.add(path);
    return true;
  });
}
