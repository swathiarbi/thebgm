'use client';

import Link from 'next/link';
import { ArrowLeft, LockKeyhole } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { actionClass, adminRequest, Input } from './controls';

export default function LoginForm({ configured }: { configured: boolean }) {
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState('');
  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setNotice('');
    setPending(true);
    try {
      await adminRequest('login', { email: form.get('email'), password: form.get('password') });
      window.location.replace('/admin');
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Could not sign in. Try again.');
    } finally { setPending(false); }
  }
  return <main className="flex min-h-screen items-center justify-center bg-ink px-5 py-10">
    <div className="w-full max-w-md">
      <Link href="/" className="inline-flex items-center gap-2 text-sm font-bold text-gold"><ArrowLeft size={16} />Back to THE BGM</Link>
      <div className="mt-6 space-y-4 rounded-3xl border border-gold/25 bg-charcoal p-6 sm:p-9">
        <div className="inline-flex rounded-xl bg-red p-3 text-white"><LockKeyhole size={24} /></div>
        <h1 className="font-display text-4xl font-bold text-warm">Staff sign in</h1>
        <p className="text-sm text-white/70">Use the account provided by the restaurant owner.</p>
        {!configured && <p className="rounded-lg border border-gold/30 p-3 text-sm text-gold">The dashboard is waiting for database setup.</p>}
        <form className="space-y-4" onSubmit={signIn}>
          <Input label="Email" type="email" name="email" required maxLength={254} autoComplete="username" />
          <Input label="Password" type="password" name="password" required maxLength={128} autoComplete="current-password" />
          <button type="submit" disabled={pending || !configured} className={`w-full ${actionClass}`}>{pending ? 'Signing in…' : 'Sign in'}</button>
        </form>
        {notice && <p role="alert" className="text-sm text-red-200">{notice}</p>}
      </div>
    </div>
  </main>;
}
