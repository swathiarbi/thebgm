import { menuPhoto } from './menu-photo';
import { formatINR, type CartLine, type MenuItem } from './types';
import { z } from 'zod';

export const maxQuantity = 999;
export const cartLinesSchema = z.array(z.object({
  item: z.object({
    id: z.string().min(1).max(100),
    name: z.string().max(120),
    price: z.number().finite().min(0),
    image_url: z.string().nullable().optional(),
    bundleDishes: z.array(z.string().max(120)).max(200).optional(),
  }),
  categoryName: z.string().max(120).optional(),
  quantity: z.number().int().min(1).max(maxQuantity),
})).max(200).transform(lines => lines.map(line => ({
  ...line, item: { ...line.item, image_url: line.item.image_url ?? null }, categoryName: line.categoryName ?? '',
})));

export function makeLine(item: MenuItem, quantity: number): CartLine {
  return { item: { id: item.id, name: item.name, price: item.price, image_url: menuPhoto(item),
    ...(item.bundleDishes ? { bundleDishes: item.bundleDishes } : {}) },
    categoryName: item.category?.name ?? (item.bundleDishes ? 'Offers' : ''), quantity };
}

export function cartSubtotal(lines: CartLine[]) {
  return lines.reduce((total, line) => total + Math.round(line.item.price * 100) * line.quantity, 0) / 100;
}

export function reconcileCart(previous: CartLine[], items: MenuItem[]) {
  const regular = new Map(items.map(item => [item.id, item]));
  // Older carts used launch-prefixed slugs and a second Mutton Masala ID.
  const aliases = new Map(items.map(item => [`launch-${item.slug}`, item.id]));
  const muttonMasala = items.find(item => item.slug === 'mutton-masala');
  if (muttonMasala) aliases.set('066eb771-456c-48b2-a722-c76caed7df64', muttonMasala.id);
  const lines = new Map<string, CartLine>();
  const changes: string[] = [];
  for (const line of previous) {
    const current = regular.get(aliases.get(line.item.id) ?? line.item.id);
    if (!current?.is_available) {
      changes.push(`${line.item.name} × ${line.quantity} was removed because it is unavailable.`);
      continue;
    }
    if (line.item.price !== current.price) {
      changes.push(`${current.name} changed from ${formatINR(line.item.price)} to ${formatINR(current.price)} each.`);
    }
    if (current.bundleDishes && JSON.stringify(line.item.bundleDishes) !== JSON.stringify(current.bundleDishes)) {
      changes.push(`The dishes included in ${current.name} changed. Review the new selection.`);
    }
    const quantity = (lines.get(current.id)?.quantity ?? 0) + line.quantity;
    if (quantity > maxQuantity) changes.push(`${current.name} was limited to ${maxQuantity} portions.`);
    lines.set(current.id, makeLine(current, Math.min(quantity, maxQuantity)));
  }
  return { lines: Array.from(lines.values()), changes };
}
