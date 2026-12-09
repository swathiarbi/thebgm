import { fallbackSettings, type Catalog, type MenuItem, type Promotion, type PublicCatalog } from './types';

export const byDisplayOrder = <T extends { display_order: number }>(a: T, b: T) =>
  a.display_order - b.display_order;

export function isCurrentOffer(offer: Promotion, now = Date.now()) {
  return offer.is_active && (!offer.starts_at || Date.parse(offer.starts_at) <= now)
    && (!offer.ends_at || now < Date.parse(offer.ends_at));
}

export function publicCatalog(catalog: Catalog, now = Date.now()): PublicCatalog {
  const categories = catalog.categories.filter(category => category.is_active).sort(byDisplayOrder);
  const categoryById = new Map(categories.map(category => [category.id, category]));
  const offers = catalog.promotions.filter(offer => isCurrentOffer(offer, now)).sort(byDisplayOrder);
  const items = catalog.items.filter(item => !item.archived && categoryById.has(item.category_id))
    .sort(byDisplayOrder).map(item => {
      const candidates = offers.filter(offer => (offer.pricing === 'fixed' || offer.pricing === 'percent')
        && offer.item_ids.includes(item.id));
      const original = Math.round(item.price * 100);
      const price = candidates.reduce((lowest, offer) => {
        const next = offer.pricing === 'fixed'
          ? Math.round(offer.value * 100)
          : Math.round(original * (100 - offer.value) / 100);
        return Math.min(lowest, next);
      }, original) / 100;
      return { ...item, price, category: categoryById.get(item.category_id) };
    });
  const available = new Map(items.filter(item => item.is_available).map(item => [item.id, item]));
  const bundles = offers.flatMap((offer): MenuItem[] => {
    if (offer.pricing !== 'bundle' || offer.item_ids.length < 2 || !offer.item_ids.every(id => available.has(id))) return [];
    const id = bundleId(offer.id);
    return [{ id, category_id: '', name: offer.title, slug: id, price: offer.value, description: offer.description,
      image_url: offer.banner_url, is_available: true, is_featured: false, display_order: offer.display_order,
      bundleDishes: offer.item_ids.map(id => available.get(id)!.name) }];
  });
  const activeBundleIds = new Set(bundles.map(bundle => bundle.id));
  return {
    categories,
    items,
    bundles,
    promotions: offers.filter(offer => {
      if (offer.pricing === 'bundle') return activeBundleIds.has(bundleId(offer.id));
      return offer.pricing === 'none' || offer.item_ids.some(id => available.has(id));
    }),
    gallery: catalog.gallery.filter(image => image.is_published).sort(byDisplayOrder),
    settings: catalog.settings ?? fallbackSettings,
    testimonials: (catalog.testimonials ?? []).filter(review => review.is_published),
    faqs: (catalog.faqs ?? []).filter(faq => faq.is_active).sort(byDisplayOrder),
  };
}

export const bundleId = (offerId: string) => 'bundle:' + offerId;
