'use client';

import { useEffect, useId, useState, type InputHTMLAttributes, type ReactNode } from 'react';

export const fieldClass = 'mt-1.5 w-full rounded-lg border border-white/20 bg-ink px-3 py-2.5 text-warm focus:border-gold focus:outline-none';
export const actionClass = 'inline-flex min-h-11 items-center justify-center rounded-lg bg-gold px-4 py-2 text-sm font-bold text-ink hover:bg-brightGold disabled:opacity-50';
export const secondaryClass = 'inline-flex min-h-11 items-center justify-center rounded-lg border border-white/20 px-3 py-2 text-sm text-warm hover:border-gold disabled:opacity-50';
export const boxClass = 'rounded-2xl border border-white/10 bg-charcoal p-4 sm:p-5';
export const acceptsPhoto = 'image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp';

export function Input({ label, ...props }: InputHTMLAttributes<HTMLInputElement> & { label: string }) {
  return <label className="block text-sm text-white/80">{label}<input {...props} className={fieldClass} /></label>;
}

export function Select({ label, name, value, onChange, children }: {
  label: string; name?: string; value: string; onChange: (value: string) => void; children: ReactNode;
}) {
  const id = useId();
  return <div>
    <label className="block text-sm text-white/80" htmlFor={id}>{label}</label>
    <select id={id} className={fieldClass} name={name} value={value} onChange={event => onChange(event.target.value)}>{children}</select>
  </div>;
}

export function Check({ label, checked, onChange }: {
  label: string; checked: boolean; onChange: (value: boolean) => void;
}) {
  return <label className="flex min-h-11 items-center gap-2 text-sm text-warm">
    <input type="checkbox" className="h-4 w-4 accent-[#F5BB36]" checked={checked} onChange={event => onChange(event.target.checked)} />
    {label}
  </label>;
}

export function Preview({ file, fallback }: { file?: File | null; fallback?: string | null }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!file) { setUrl(null); return; }
    const preview = URL.createObjectURL(file);
    setUrl(preview);
    return () => URL.revokeObjectURL(preview);
  }, [file]);
  const source = url || fallback;
  return source ? <img className="max-h-40 max-w-full rounded-lg border border-white/10 object-contain" src={source} alt="Photo preview" /> : null;
}

export function PhotoPicker({ current, file, select, remove, removeLabel }: {
  current?: string | null; file: File | null; select: (file: File | null) => void;
  remove?: () => void; removeLabel?: string;
}) {
  return <div className="space-y-2">
    <Preview file={file} fallback={current} />
    <Input type="file" accept={acceptsPhoto} label="Choose photo" onChange={event => select(event.target.files?.[0] ?? null)} />
    <p className="text-xs text-white/60">JPG, PNG or WebP, up to 4 MB.</p>
    {remove && <button className={secondaryClass} type="button" onClick={remove}>{removeLabel ?? 'Remove photo'}</button>}
  </div>;
}

export function FormActions({ cancel, label = 'Save changes' }: { cancel: () => void; label?: string }) {
  return <div className="flex flex-wrap gap-2">
    <button className={actionClass} type="submit">{label}</button>
    <button className={secondaryClass} type="button" onClick={cancel}>Cancel</button>
  </div>;
}

export class AdminApiError extends Error {
  constructor(message: string, public status: number) { super(message); }
}

export async function adminRequest<T = { ok: true }>(action: string, body?: unknown): Promise<T> {
  const response = await fetch('/api/admin/' + action, body === undefined ? { cache: 'no-store' } : {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new AdminApiError(payload.error ?? 'The request failed. Please try again.', response.status);
  return payload;
}

export function uploadRequest<T>(data: unknown, photo: File, progress: (value: number) => void) {
  return new Promise<T>((resolve, reject) => {
    const form = new FormData();
    form.set('data', JSON.stringify(data));
    form.set('photo', photo);
    const request = new XMLHttpRequest();
    request.open('POST', '/api/admin/catalog');
    request.responseType = 'json';
    request.upload.onprogress = event => {
      if (event.lengthComputable) progress(Math.round(event.loaded / event.total * 100));
    };
    request.onload = () => {
      const payload = request.response ?? {};
      if (request.status >= 200 && request.status < 300) resolve(payload);
      else reject(new AdminApiError(payload.error ?? 'The photo could not be saved. Please try again.', request.status));
    };
    request.onerror = () => reject(new Error('Connection lost while uploading. Check the dashboard before retrying.'));
    request.ontimeout = () => reject(new Error('The upload timed out. Check the dashboard before retrying.'));
    request.timeout = 45_000;
    request.send(form);
  });
}

export function nextOrder(records: { display_order: number }[]) {
  return Math.min(100_000, records.reduce((order, record) => Math.max(order, record.display_order + 1), 0));
}
