import 'server-only';
import { randomUUID } from 'node:crypto';
import { put } from '@vercel/blob';
import sharp from 'sharp';
import { RequestError } from './changes';

export const maxUpload = 4 * 1024 * 1024;
const formats = new Set(['jpeg', 'png', 'webp']);

export async function storePhoto(file: File) {
  if (!file.size || file.size > maxUpload) throw new RequestError('Choose an image up to 4 MB.', 413);
  if (!process.env.BLOB_READ_WRITE_TOKEN) throw new RequestError('Image storage has not been connected.', 503);
  let bytes: Buffer;
  try {
    const source = sharp(Buffer.from(await file.arrayBuffer()), { limitInputPixels: 40_000_000 });
    const metadata = await source.metadata();
    if (!metadata.format || !formats.has(metadata.format)) throw new Error('Unsupported image');
    bytes = await source.rotate().resize({ width: 1800, height: 1800, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 83 }).toBuffer();
  } catch {
    throw new RequestError('Choose a valid JPG, PNG, or WebP image under 40 megapixels.');
  }
  try {
    const blob = await put(`bgm/${randomUUID()}.webp`, bytes, {
      access: 'public', contentType: 'image/webp', addRandomSuffix: true,
    });
    return blob.url;
  } catch {
    throw new RequestError('Image storage could not save the photo. Please try again.', 502);
  }
}
