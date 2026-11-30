import groups from '@/content/grand-launch.json';
import { items, menuPhoto } from './menu';
import { formatINR, type CartLine } from './types';

// Midnight in Asia/Kolkata, with an exclusive end. Epoch comparisons are device-zone independent.
export const launchStart = Date.parse('2026-12-02T00:00:00+05:30');
export const launchEnd = Date.parse('2026-12-06T00:00:00+05:30');
const dateLabel = (time: number, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat('en-GB', { ...options, timeZone: 'Asia/Kolkata' }).format(time);
export const launchDates = dateLabel(launchStart, { day: 'numeric' }) + '–' +
  dateLabel(launchEnd - 1, { day: 'numeric', month: 'long', year: 'numeric' });
export const launchPreview = 'Starts ' + dateLabel(launchStart, { day: 'numeric', month: 'long' });

export function launchPhase(now = Date.now()) {
  if (now < launchStart) return 'preview';
  return now < launchEnd ? 'active' : 'ended';
}
export type LaunchPhase = ReturnType<typeof launchPhase>;
type LaunchGroup = {
  name: string;
  checkAvailability?: boolean;
  entries: { id: string; label: string; price: number; orderName?: string }[];
};
export const launchGroups: LaunchGroup[] = groups;

type OrderItem = CartLine['item'] & { categoryName: string; available: boolean };
const regular = new Map<string, OrderItem>(items.map(item => [item.id, {
  id: item.id, name: item.name, price: item.price, image_url: menuPhoto(item),
  available: item.is_available, categoryName: item.category!.name,
}]));
const active = new Map(regular);
for (const group of launchGroups) {
  for (const offer of group.entries) {
    const base = regular.get(offer.id);
    // A removed or hidden CMS dish must stay unavailable, even if it has an offer.
    if (!base && !offer.id.startsWith('launch-')) continue;
    active.set(offer.id, {
      id: offer.id, name: offer.orderName ?? offer.label, price: offer.price,
      image_url: base?.image_url ?? null, categoryName: group.name,
      available: !group.checkAvailability && (base?.available ?? true),
    });
  }
}

export function orderItem(id: string, phase: LaunchPhase | null) {
  return (phase === 'active' ? active : regular).get(id);
}

export function makeLine(item: OrderItem, quantity: number): CartLine {
  const { categoryName, available, ...details } = item;
  return { item: details, categoryName, quantity };
}

export function reconcileCart(previous: CartLine[], phase: LaunchPhase) {
  const lines: CartLine[] = [];
  const changes: string[] = [];
  for (const line of previous) {
    if (!line?.item?.id || !Number.isSafeInteger(line.quantity) || line.quantity <= 0) continue;
    const current = orderItem(line.item.id, phase);
    if (!current?.available) {
      changes.push(`${line.item.name} × ${line.quantity} was removed because it is unavailable.`);
      continue;
    }
    if (line.item.price !== current.price) {
      changes.push(`${current.name} changed from ${formatINR(line.item.price)} to ${formatINR(current.price)} each.`);
    }
    lines.push(makeLine(current, line.quantity));
  }
  return { lines, changes };
}
