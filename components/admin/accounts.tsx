'use client';

import { useState, type FormEvent } from 'react';
import type { StaffAccount } from '@/lib/types';
import { actionClass, boxClass, Input, secondaryClass } from './controls';

export type SaveAccount = (action: 'accounts' | 'password', body: unknown, success: string) => Promise<boolean>;

export function PasswordForm({ save, required }: { save: SaveAccount; required: boolean }) {
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    if (await save('password', { current: data.get('current'), next: data.get('next') }, 'Password changed.')) form.reset();
  }
  return <form className={`space-y-4 ${boxClass}`} onSubmit={submit}>
    <h2 className="font-display text-xl font-bold">Change password</h2>
    {required && <p className="text-sm text-white/70">Your owner gave you a temporary password. Choose a new password to access the dashboard.</p>}
    <Input label="Current password" name="current" required type="password" maxLength={128} autoComplete="current-password" />
    <Input label="New password" name="next" type="password" required minLength={12} maxLength={128} autoComplete="new-password" />
    <button className={actionClass} type="submit">Update password</button>
  </form>;
}

export function Accounts({ actor, accounts, save }: { actor: StaffAccount; accounts: StaffAccount[]; save: SaveAccount }) {
  const [reset, setReset] = useState<string | null>(null);
  async function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    if (await save('accounts', { kind: 'add', email: data.get('email'), password: data.get('password') },
      'Staff account created. Share the temporary password privately.')) form.reset();
  }
  return <div className="grid gap-4 xl:grid-cols-2">
    <PasswordForm save={save} required={false} />
    {actor.role === 'owner' && <div className="space-y-4">
      <form className={`space-y-4 ${boxClass}`} onSubmit={add}>
        <h2 className="font-display text-xl font-bold">Add staff</h2>
        <Input label="Staff email" name="email" type="email" required maxLength={254} autoComplete="off" />
        <Input label="Temporary password" name="password" type="password" minLength={12} maxLength={128} required autoComplete="new-password" />
        <p className="text-sm text-white/65">Use at least 12 characters. Staff will choose a new password after signing in.</p>
        <button className={actionClass} type="submit">Add staff account</button>
      </form>
      <div className={boxClass}>
        <h2 className="mb-3 font-display text-xl font-bold">Staff access</h2>
        {!accounts.length && <p className="text-sm text-white/65">No staff accounts yet.</p>}
        <ul className="divide-y divide-white/10">{accounts.map(account => <li key={account.id} className="space-y-2 py-3">
          <p className="break-all">{account.email}</p>
          <p className="text-sm text-white/65">{!account.enabled ? 'Disabled' : account.must_change_password ? 'Temporary password' : 'Enabled'}</p>
          <div className="flex flex-wrap gap-2">
            <button className={secondaryClass} type="button" onClick={() => {
              if (account.enabled && !window.confirm(`Disable access for ${account.email}?`)) return;
              void save('accounts', { kind: 'access', id: account.id, enabled: !account.enabled }, account.enabled ? 'Staff access disabled.' : 'Staff access enabled.');
            }}>{account.enabled ? 'Disable access' : 'Enable access'}</button>
            <button className={secondaryClass} type="button" onClick={() => setReset(reset === account.id ? null : account.id)}>Reset password</button>
          </div>
          {reset === account.id && <form className="space-y-2" onSubmit={async event => {
            event.preventDefault();
            const data = new FormData(event.currentTarget);
            if (await save('accounts', { kind: 'reset', id: account.id, password: data.get('password') },
              'Temporary password saved and existing sessions ended.')) setReset(null);
          }}>
            <Input label="New temporary password" name="password" type="password" minLength={12} maxLength={128} required autoComplete="new-password" />
            <button className={actionClass} type="submit">Save temporary password</button>
          </form>}
        </li>)}</ul>
      </div>
    </div>}
  </div>;
}
