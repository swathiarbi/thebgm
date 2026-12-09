import { liveCatalog } from '@/lib/admin/catalog-store';

export const dynamic = 'force-dynamic';
const headers = { 'Cache-Control': 'no-store' };

export async function GET() {
  try {
    return Response.json(await liveCatalog(), { headers });
  } catch {
    return Response.json({ error: 'The current menu is unavailable.' }, { headers, status: 503 });
  }
}
