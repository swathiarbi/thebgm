import { redirect } from 'next/navigation';
import { currentStaff } from '@/lib/admin/auth';
import LoginForm from '@/components/admin/login-form';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'BGM Staff Sign In', robots: { index: false, follow: false } };

export default async function AdminLoginPage() {
  const actor = await currentStaff().catch(() => null);
  if (actor) redirect('/admin');
  return <LoginForm configured={Boolean(process.env.DATABASE_URL)} />;
}
