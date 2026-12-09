import { randomUUID } from 'node:crypto';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { checkPassword, hashPassword } from '@/scripts/password.mjs';
import { cookieOptions, createSession, currentStaff, digest, rateLimit, sessionCookie, sessionHash, sessionSeconds, validOrigin } from '@/lib/admin/auth';
import { storedCatalog } from '@/lib/admin/catalog-store';
import { mutationSchema, ownerOnly, RequestError, saveCatalog } from '@/lib/admin/changes';
import { db, transaction } from '@/lib/admin/db';
import { maxUpload, storePhoto } from '@/lib/admin/photos';
import type { StaffAccount } from '@/lib/types';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
const headers = { 'Cache-Control': 'no-store' };
const json = (data: unknown, status = 200) => NextResponse.json(data, { headers, status });
type Route = { params: Promise<{ action: string }> };
const email = z.string().trim().toLowerCase().email().max(254);
const password = z.string().min(12, 'Use at least 12 characters.').max(128);
const loginSchema = z.object({ email, password: z.string().min(1).max(128) });

function withSession(token: string) {
  const response = json({ ok: true });
  response.cookies.set(sessionCookie, token, { ...cookieOptions, maxAge: sessionSeconds });
  return response;
}

function errorResponse(error: unknown) {
  if (error instanceof RequestError) return json({ error: error.message }, error.status);
  if (error instanceof SyntaxError) return json({ error: 'Invalid request.' }, 400);
  if (error instanceof z.ZodError) {
    const issue = error.issues[0];
    return json({ error: `Check ${issue.path.join(' ').replaceAll('_', ' ') || 'the form'}: ${issue.message}` }, 400);
  }
  console.error('BGM administration request failed', error instanceof Error ? error.name : 'unknown error');
  return json({ error: 'The dashboard service is unavailable. Please try again.' }, 503);
}

export async function GET(_request: Request, context: Route) {
  try {
    const { action } = await context.params;
    if (action !== 'data') return json({ error: 'Unknown dashboard route.' }, 404);
    const actor = await currentStaff();
    if (!actor) return json({ error: 'Sign in to continue.' }, 401);
    if (actor.must_change_password) return json({ actor, catalog: null, accounts: [] });
    const catalog = await storedCatalog();
    const accounts = actor.role === 'owner' ? (await db().query<StaffAccount>(
      "SELECT id, email, role, enabled, must_change_password FROM bgm_staff WHERE role = 'staff' ORDER BY email",
    )).rows : [];
    return json({ actor, catalog, accounts });
  } catch (error) { return errorResponse(error); }
}

async function signIn(request: Request) {
  // On Vercel this is set by the platform. Use a shared bucket on local hosts.
  const ip = process.env.VERCEL ? (request.headers.get('x-vercel-forwarded-for') ?? 'unknown').split(',')[0].trim() : 'local';
  if (!await rateLimit('login-address:' + ip, 30, 900)) {
    throw new RequestError('Too many sign-in attempts. Try again in 15 minutes.', 429);
  }
  const credentials = loginSchema.parse(await request.json());
  if (!await rateLimit('login-email:' + credentials.email, 8, 900)) {
    throw new RequestError('Too many sign-in attempts. Try again in 15 minutes.', 429);
  }
  const { rows: [staff] } = await db().query<StaffAccount & { password_hash: string }>(
    'SELECT id, email, role, enabled, password_hash FROM bgm_staff WHERE email = $1', [credentials.email],
  );
  if (!await checkPassword(credentials.password, staff?.enabled ? staff.password_hash : undefined)) {
    throw new RequestError('Check your email and password, or ask the owner for access.', 401);
  }
  return transaction(async client => {
    const result = await client.query('SELECT id FROM bgm_staff WHERE id = $1 AND password_hash = $2 AND enabled FOR UPDATE',
      [staff.id, staff.password_hash]);
    if (!result.rowCount) throw new RequestError('Please sign in again.', 401);
    await client.query('DELETE FROM bgm_limits WHERE key = $1', [digest('login-email:' + credentials.email)]);
    return withSession(await createSession(client, staff.id));
  });
}

const accountSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('add'), email, password }),
  z.object({ kind: z.literal('access'), id: z.string().uuid(), enabled: z.boolean() }),
  z.object({ kind: z.literal('reset'), id: z.string().uuid(), password }),
]);

async function updateAccount(request: Request, hash: string) {
  const change = accountSchema.parse(await request.json());
  const passwordHash = 'password' in change ? await hashPassword(change.password) : null;
  await transaction(async client => {
    const actor = await currentStaff(client, hash);
    if (!actor || actor.role !== 'owner' || actor.must_change_password) throw new RequestError('Only the owner can manage staff accounts.', 403);
    const id = change.kind === 'add' ? randomUUID() : change.id;
    if (change.kind === 'add') {
      const result = await client.query(
        "INSERT INTO bgm_staff (id, email, password_hash, role) VALUES ($1, $2, $3, 'staff') ON CONFLICT (email) DO NOTHING",
        [id, change.email, passwordHash],
      );
      if (!result.rowCount) throw new RequestError('This email already has an account.', 409);
    } else {
      const result = change.kind === 'access'
        ? await client.query("UPDATE bgm_staff SET enabled = $1 WHERE id = $2 AND role = 'staff'", [change.enabled, id])
        : await client.query("UPDATE bgm_staff SET password_hash = $1, must_change_password = true WHERE id = $2 AND role = 'staff'",
          [passwordHash, id]);
      if (!result.rowCount) throw new RequestError('Staff account not found.', 404);
      await client.query('DELETE FROM bgm_sessions WHERE staff_id = $1', [id]);
    }
    await client.query('INSERT INTO bgm_audit (staff_id, action, record_id) VALUES ($1, $2, $3)',
      [actor.id, 'staff-' + change.kind, id]);
  });
  return json({ ok: true });
}

const passwordChange = z.object({ current: z.string().min(1).max(128), next: password });

async function changePassword(request: Request, hash: string, actor: StaffAccount) {
  const input = passwordChange.parse(await request.json());
  const { rows: [staff] } = await db().query<{ password_hash: string }>('SELECT password_hash FROM bgm_staff WHERE id = $1', [actor.id]);
  if (!await checkPassword(input.current, staff?.password_hash)) throw new RequestError('The current password is incorrect.');
  if (input.current === input.next) throw new RequestError('Choose a different password.');
  const nextHash = await hashPassword(input.next);
  return transaction(async client => {
    if (!await currentStaff(client, hash)) throw new RequestError('Sign in to continue.', 401);
    const result = await client.query(
      'UPDATE bgm_staff SET password_hash = $1, must_change_password = false WHERE id = $2 AND password_hash = $3',
      [nextHash, actor.id, staff.password_hash],
    );
    if (!result.rowCount) throw new RequestError('Your password changed. Sign in again.', 409);
    await client.query('DELETE FROM bgm_sessions WHERE staff_id = $1', [actor.id]);
    return withSession(await createSession(client, actor.id));
  });
}

async function updateCatalog(request: Request, hash: string, actor: StaffAccount) {
  const multipart = request.headers.get('content-type')?.startsWith('multipart/form-data');
  const form = multipart ? await request.formData() : null;
  const fields = form ? JSON.parse(String(form.get('data'))) : await request.json();
  const { revision, change } = z.object({ revision: z.number().int().nonnegative(), change: mutationSchema }).parse(fields);
  if (ownerOnly(change) && actor.role !== 'owner') throw new RequestError('Only the owner can manage categories.', 403);
  const file = form?.get('photo');
  const replace = 'image' in change && change.image === 'replace';
  if (replace && !(file instanceof File)) throw new RequestError('Choose a photo to upload.');
  if (replace && !await rateLimit('uploads:' + actor.id, 45, 60)) throw new RequestError('Too many uploads. Try again in one minute.', 429);
  const photo = replace && file instanceof File ? await storePhoto(file) : null;
  return json({ catalog: await saveCatalog(hash, revision, change, photo) });
}

export async function POST(request: Request, context: Route) {
  try {
    if (!validOrigin(request)) throw new RequestError('Open the dashboard on its original website and try again.', 403);
    if (!process.env.DATABASE_URL) throw new RequestError('The dashboard has not been configured.', 503);
    const { action } = await context.params;
    const maximum = action === 'catalog' ? maxUpload + 32_768 : 8_192;
    if (Number(request.headers.get('content-length')) > maximum) throw new RequestError('The request is too large.', 413);
    if (action === 'login') return await signIn(request);
    const hash = await sessionHash();
    if (action === 'logout') {
      if (hash) await db().query('DELETE FROM bgm_sessions WHERE token_hash = $1', [hash]);
      const response = json({ ok: true });
      response.cookies.set(sessionCookie, '', { ...cookieOptions, maxAge: 0 });
      return response;
    }
    const actor = await currentStaff(undefined, hash);
    if (!actor || !hash) throw new RequestError('Sign in to continue.', 401);
    if (action === 'password') {
      if (!await rateLimit('password:' + actor.id, 8, 900)) throw new RequestError('Try again in 15 minutes.', 429);
      return await changePassword(request, hash, actor);
    }
    if (actor.must_change_password) throw new RequestError('Change your temporary password first.', 403);
    if (!await rateLimit('admin-write:' + actor.id, 150, 60)) throw new RequestError('Too many changes. Try again in one minute.', 429);
    if (action === 'accounts' && actor.role === 'owner') return await updateAccount(request, hash);
    if (action === 'accounts') throw new RequestError('Only the owner can manage staff accounts.', 403);
    if (action === 'catalog') return await updateCatalog(request, hash, actor);
    return json({ error: 'Unknown dashboard route.' }, 404);
  } catch (error) { return errorResponse(error); }
}
