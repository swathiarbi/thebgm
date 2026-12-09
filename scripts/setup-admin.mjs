import { readFileSync, readdirSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { createInterface } from 'node:readline/promises';
import { Writable } from 'node:stream';
import pg from 'pg';
import { hashPassword } from './password.mjs';

const read = path => JSON.parse(readFileSync(path, 'utf8'));
const command = process.argv[2] ?? 'migrate';
if (!['migrate', 'owner', 'reset-owner'].includes(command)) throw new Error('Unknown setup command.');
if (!process.env.DATABASE_URL) throw new Error('Set DATABASE_URL first.');
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
const client = await pool.connect();
try {
  if (command === 'migrate') {
    const legacy = process.env.BGM_LEGACY_EXPORT ? read(process.env.BGM_LEGACY_EXPORT) : {};
    const categories = readdirSync('content/categories').filter(name => name.endsWith('.json'))
      .map(name => read('content/categories/' + name));
    const { items } = read('content/menu.json');
    const gallery = read('content/gallery.json');
    const seen = new Set([...gallery.map(image => image.image_url), '/images/menu/image.png', '/images/offers/grand-launch.webp']);
    for (const image of (legacy.gallery ?? []).sort((a, b) => a.display_order - b.display_order)) {
      const path = image.image_url.split(/[?#]/)[0].replace(/^https?:\/\/[^/]+/, '');
      if (seen.has(path)) continue;
      seen.add(path);
      gallery.push({ ...image, display_order: gallery.length });
    }
    const promotions = (legacy.promotions ?? []).map(offer => ({
      ...offer, location: 'home', item_ids: [], pricing: 'none', value: 0,
    }));
    const content = {
      categories, items: items.map(item => ({ description: '', ...item, image_url: item.image_url || null })),
      gallery, promotions, settings: legacy.settings, testimonials: legacy.testimonials, faqs: legacy.faqs,
    };
    await client.query('BEGIN');
    for (const file of readdirSync('db').filter(name => name.endsWith('.sql')).sort()) {
      await client.query(readFileSync('db/' + file, 'utf8'));
    }
    const { rowCount } = await client.query(
      'INSERT INTO bgm_catalog (content) VALUES ($1) ON CONFLICT (id) DO NOTHING', [content],
    );
    await client.query('COMMIT');
    console.log(rowCount ? `Imported ${items.length} dishes and ${categories.length} categories.` : 'Existing catalog kept.');
  } else {
    const email = (process.env.BGM_OWNER_EMAIL ?? '').trim().toLowerCase();
    if (command === 'owner' && (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254)) {
      throw new Error('Set BGM_OWNER_EMAIL to the owner’s email address.');
    }
    let password;
    if (process.stdin.isTTY) {
      const output = new Writable({ write(_chunk, _encoding, done) { done(); } });
      const terminal = createInterface({ input: process.stdin, output, terminal: true });
      process.stderr.write('Enter the owner password (hidden): ');
      try { password = await terminal.question(''); } finally { terminal.close(); process.stderr.write('\n'); }
    } else {
      password = readFileSync(0, 'utf8').replace(/\r?\n$/, '');
    }
    if (password.length < 12 || password.length > 128) throw new Error('Use 12–128 characters.');
    const hash = await hashPassword(password);
    await client.query('BEGIN');
    if (command === 'owner') {
      await client.query(`INSERT INTO bgm_staff (id, email, password_hash, role, must_change_password)
        VALUES ($1, $2, $3, 'owner', false)`, [randomUUID(), email, hash]);
    } else {
      const { rows } = await client.query(`UPDATE bgm_staff SET password_hash = $1,
        must_change_password = false WHERE role = 'owner' RETURNING id`, [hash]);
      if (!rows[0]) throw new Error('Create an owner first.');
      await client.query('DELETE FROM bgm_sessions WHERE staff_id = $1', [rows[0].id]);
    }
    await client.query('COMMIT');
    console.log(command === 'owner' ? 'Owner account created.' : 'Owner password changed and old sessions revoked.');
  }
} catch (error) {
  await client.query('ROLLBACK').catch(() => {});
  if (error.code === '23505') console.error('An owner already exists or the email is already assigned.');
  else console.error(error.message);
  process.exitCode = 1;
} finally {
  client.release();
  await pool.end();
}
