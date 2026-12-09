import { liveCatalog } from '@/lib/admin/catalog-store';
import { cartLinesSchema, reconcileCart } from '@/lib/order-menu';

export const dynamic = 'force-dynamic';
const headers = { 'Cache-Control': 'no-store' };

export async function POST(request: Request) {
  if (Number(request.headers.get('content-length')) > 200_000) {
    return Response.json({ error: 'The cart is too large.' }, { headers, status: 413 });
  }
  const lines = cartLinesSchema.safeParse(await request.json().catch(() => null));
  if (!lines.success) return Response.json({ error: 'Review your cart and try again.' }, { headers, status: 400 });
  try {
    const { items, bundles } = await liveCatalog();
    return Response.json(reconcileCart(lines.data, items.concat(bundles)), { headers });
  } catch {
    return Response.json({ error: 'Could not check current prices and availability. Try again shortly.' },
      { headers, status: 503 });
  }
}
