import 'server-only';
import { createHash, randomBytes } from 'node:crypto';
import { cookies } from 'next/headers';
import type { PoolClient } from 'pg';
import { db } from './db';
import type { StaffAccount } from '@/lib/types';

const production = process.env.NODE_ENV === 'production';
export const sessionCookie = production ? '__Host-bgm_admin' : 'bgm_admin';
export const sessionSeconds = 8 * 60 * 60;
export const cookieOptions = {
  httpOnly: true, secure: production, sameSite: 'strict', path: '/',
} as const;
export const digest = (value: string) => createHash('sha256').update(value).digest('hex');

export async function createSession(client: PoolClient, staffId: string) {
  const token = randomBytes(32).toString('base64url');
  await client.query('DELETE FROM bgm_sessions WHERE expires_at <= now()');
  await client.query(
    "INSERT INTO bgm_sessions (token_hash, staff_id, expires_at) VALUES ($1, $2, now() + $3 * interval '1 second')",
    [digest(token), staffId, sessionSeconds],
  );
  return token;
}

export async function sessionHash() {
  const token = (await cookies()).get(sessionCookie)?.value;
  return token && /^[\w-]{43}$/.test(token) ? digest(token) : null;
}

export async function currentStaff(client?: PoolClient, hash?: string | null) {
  const tokenHash = hash === undefined ? await sessionHash() : hash;
  if (!tokenHash || !process.env.DATABASE_URL) return null;
  const { rows } = await (client ?? db()).query<StaffAccount>(
    `SELECT u.id, u.email, u.role, u.enabled, u.must_change_password
       FROM bgm_sessions s JOIN bgm_staff u ON u.id = s.staff_id
      WHERE s.token_hash = $1 AND s.expires_at > now() AND u.enabled` + (client ? ' FOR UPDATE OF u' : ''),
    [tokenHash],
  );
  return rows[0] ?? null;
}

export async function rateLimit(key: string, max: number, seconds: number) {
  const database = db();
  const { rows } = await database.query<{ attempts: number }>(
    `INSERT INTO bgm_limits (key, attempts, expires_at) VALUES ($1, 1, now() + $2 * interval '1 second')
       ON CONFLICT (key) DO UPDATE SET
         attempts = CASE WHEN bgm_limits.expires_at <= now() THEN 1
           ELSE LEAST(bgm_limits.attempts + 1, $3 + 1) END,
         expires_at = CASE WHEN bgm_limits.expires_at <= now() THEN EXCLUDED.expires_at ELSE bgm_limits.expires_at END
       RETURNING attempts`, [digest(key), seconds, max],
  );
  return rows[0].attempts <= max;
}

export function validOrigin(request: Request) {
  const origin = request.headers.get('origin');
  if (!origin || request.headers.get('sec-fetch-site') === 'cross-site') return false;
  const configured = (process.env.BGM_ADMIN_ORIGINS ?? '').split(',').map(value => value.trim()).filter(Boolean);
  for (const host of [process.env.VERCEL_URL, process.env.VERCEL_BRANCH_URL]) {
    if (host) configured.push('https://' + host);
  }
  if (!production) configured.push(new URL(request.url).origin);
  return configured.includes(origin);
}
