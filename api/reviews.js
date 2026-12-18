import { get, list, put } from '@vercel/blob';
import { randomUUID } from 'node:crypto';

const products = new Set([
  'Haramosh', 'Broad Peak', 'Karakoram', 'Deosai Night',
  'K2 Marine', 'Shandur Sports', 'Indus Oud', 'Golden Peak',
  'Hunza', 'Fairy Meadows', 'Glacier Wave', 'Siachen',
]);
const headers = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };
const reply = (value, status = 200) => Response.json(value, { status, headers });
const ready = () => Boolean(process.env.BLOB_STORE_ID || process.env.BLOB_READ_WRITE_TOKEN);

export async function GET() {
  if (!ready()) return reply({ ready: false, reviews: [], error: 'Review storage is not connected yet.' }, 503);
  try {
    const { blobs } = await list({ prefix: 'reviews/', limit: 1000 });
    const recent = blobs.sort((a, b) => b.pathname.localeCompare(a.pathname)).slice(0, 20);
    const reviews = (await Promise.all(recent.map(async ({ pathname }) => {
      try {
        const result = await get(pathname, { access: 'private' });
        if (result?.statusCode !== 200) return null;
        const data = await new Response(result.stream).json();
        return { id: data.id, name: data.name, product: data.product, rating: data.rating, review: data.review, createdAt: data.createdAt };
      } catch { return null; }
    }))).filter(Boolean);
    return reply({ ready: true, reviews });
  } catch {
    return reply({ ready: false, reviews: [], error: 'Reviews are temporarily unavailable.' }, 503);
  }
}

export async function POST(request) {
  if (!ready()) return reply({ error: 'Review storage is not connected yet.' }, 503);
  if (request.headers.get('origin') && request.headers.get('origin') !== new URL(request.url).origin) {
    return reply({ error: 'Invalid request origin.' }, 403);
  }
  if (!request.headers.get('content-type')?.startsWith('application/json')) return reply({ error: 'Expected JSON.' }, 415);
  if (Number(request.headers.get('content-length') || 0) > 3000) return reply({ error: 'Review is too large.' }, 413);
  let input;
  try {
    const body = await request.text();
    if (body.length > 3000) return reply({ error: 'Review is too large.' }, 413);
    input = JSON.parse(body);
  } catch { return reply({ error: 'Invalid review.' }, 400); }
  if (!input || typeof input !== 'object' || Array.isArray(input)) return reply({ error: 'Invalid review.' }, 400);
  if (input.website) return reply({ ok: true }); // Unadvertised field catches simple bots.

  const name = typeof input.name === 'string' ? input.name.trim().replace(/[\u0000-\u001f\u007f]/g, '') : '';
  const product = typeof input.product === 'string' ? input.product.trim() : '';
  const review = typeof input.review === 'string' ? input.review.trim().replace(/[\u0000-\u001f\u007f]/g, ' ') : '';
  const rating = Number(input.rating);
  if (!/^[\p{L}][\p{L} .'-]*$/u.test(name) || name.length < 2 || name.length > 40 ||
      !products.has(product) || !Number.isInteger(rating) || rating < 1 || rating > 5 ||
      review.length < 20 || review.length > 700 || input.publish !== true) {
    return reply({ error: 'Please complete all fields and agree to publish the review.' }, 400);
  }
  const createdAt = new Date().toISOString();
  const record = { id: randomUUID(), name, product, rating, review, createdAt };
  try {
    await put(`pending-reviews/${createdAt}-${record.id}.json`, JSON.stringify(record), {
      access: 'private', contentType: 'application/json', cacheControlMaxAge: 60,
    });
    return reply({ ok: true, pending: true }, 202);
  } catch {
    return reply({ error: 'Your review could not be saved. Please try again.' }, 503);
  }
}
