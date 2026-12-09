import { redirect } from 'next/navigation';
import Dashboard from '@/components/admin/dashboard';
import { currentStaff } from '@/lib/admin/auth';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'BGM Staff Dashboard', robots: { index: false, follow: false } };

export default async function AdminPage() {
  const actor = await currentStaff().catch(() => null);
  if (!actor) redirect('/admin/login');
  return <Dashboard actor={actor} />;
}
