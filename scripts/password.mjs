import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const derive = promisify(scrypt);
const options = { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 };

export async function hashPassword(password) {
  const salt = randomBytes(16);
  const hash = await derive(password, salt, 64, options);
  return salt.toString('hex') + '.' + hash.toString('hex');
}

export async function checkPassword(password, stored) {
  // Perform the same work for unknown or disabled accounts.
  const [salt, hash] = (stored ?? '0'.repeat(32) + '.' + '0'.repeat(128)).split('.');
  const expected = Buffer.from(hash, 'hex');
  const actual = await derive(password, Buffer.from(salt, 'hex'), 64, options);
  return Boolean(stored && expected.length === actual.length && timingSafeEqual(actual, expected));
}
