import { items, menuPhoto } from './menu';
import { formatINR, type CartLine } from './types';

type OrderItem = CartLine['item'] & { categoryName: string; available: boolean };
const regular = new Map<string, OrderItem>(items.map(item => [item.id, {
  id: item.id, name: item.name, price: item.price, image_url: menuPhoto(item),
  available: item.is_available, categoryName: item.category!.name,
}]));
// Older carts used launch-prefixed slugs and included a second Mutton Masala listing.
const legacyItems = new Map(items.map(item => [`launch-${item.slug}`, item.id]));
const muttonMasala = items.find(item => item.slug === 'mutton-masala');
if (muttonMasala) legacyItems.set('066eb771-456c-48b2-a722-c76caed7df64', muttonMasala.id);

export function orderItem(id: string) {
  return regular.get(id);
}

export function makeLine(item: OrderItem, quantity: number): CartLine {
  const { categoryName, available, ...details } = item;
  return { item: details, categoryName, quantity };
}

export function reconcileCart(previous: CartLine[]) {
  const lines: CartLine[] = [];
  const changes: string[] = [];
  for (const line of previous) {
    if (!line?.item?.id || !Number.isSafeInteger(line.quantity) || line.quantity <= 0) continue;
    const current = orderItem(legacyItems.get(line.item.id) ?? line.item.id);
    if (!current?.available) {
      changes.push(`${line.item.name} × ${line.quantity} was removed because it is unavailable.`);
      continue;
    }
    if (line.item.price !== current.price) {
      changes.push(`${current.name} changed from ${formatINR(line.item.price)} to ${formatINR(current.price)} each.`);
    }
    const existing = lines.find(entry => entry.item.id === current.id);
    if (existing) existing.quantity += line.quantity;
    else lines.push(makeLine(current, line.quantity));
  }
  return { lines, changes };
}
