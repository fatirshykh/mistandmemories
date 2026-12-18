import { del, get, list, put } from '@vercel/blob';
import { createHash, timingSafeEqual } from 'node:crypto';

const headers = {
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
};
const reply = (data, status = 200) => Response.json(data, { status, headers });
const storageReady = () => Boolean(process.env.BLOB_STORE_ID || process.env.BLOB_READ_WRITE_TOKEN);

function authorized(request) {
  const secret = process.env.REVIEW_ADMIN_KEY;
  const header = request.headers.get('authorization') || '';
  if (!secret || secret.length < 32 || !header.startsWith('Bearer ') || header.length > 200) return false;
  const submitted = header.slice(7);
  const actual = createHash('sha256').update(secret).digest();
  const claimed = createHash('sha256').update(submitted).digest();
  return timingSafeEqual(actual, claimed);
}

async function records(prefix) {
  const blobs = [];
  let cursor;
  do {
    const page = await list({ prefix, limit: 1000, ...(cursor ? { cursor } : {}) });
    blobs.push(...page.blobs);
    cursor = page.hasMore ? page.cursor : undefined;
    if (blobs.length > 5000) throw new Error('Too many reviews to list.');
  } while (cursor);
  const recent = blobs.sort((a, b) => b.pathname.localeCompare(a.pathname));
  return (await Promise.all(recent.map(async ({ pathname }) => {
    try {
      const found = await get(pathname, { access: 'private', useCache: false });
      if (found?.statusCode !== 200) return null;
      const data = await new Response(found.stream).json();
      return {
        pathname, name: data.name, product: data.product, rating: data.rating,
        review: data.review, createdAt: data.createdAt,
      };
    } catch { return null; }
  }))).filter(Boolean);
}

export async function GET(request) {
  if (!authorized(request)) return reply({ error: 'Unauthorized.' }, 401);
  if (!storageReady()) return reply({ error: 'Review storage is unavailable.' }, 503);
  try {
    const [pending, published] = await Promise.all([
      records('pending-reviews/'), records('reviews/'),
    ]);
    return reply({ pending, published });
  } catch {
    return reply({ error: 'Could not load the review queue.' }, 503);
  }
}

export async function POST(request) {
  if (!authorized(request)) return reply({ error: 'Unauthorized.' }, 401);
  if (!storageReady()) return reply({ error: 'Review storage is unavailable.' }, 503);
  if (request.headers.get('origin') && request.headers.get('origin') !== new URL(request.url).origin) {
    return reply({ error: 'Invalid request origin.' }, 403);
  }
  if (!request.headers.get('content-type')?.startsWith('application/json')) return reply({ error: 'Expected JSON.' }, 415);
  if (Number(request.headers.get('content-length') || 0) > 500) return reply({ error: 'Request is too large.' }, 413);
  let input;
  try {
    const body = await request.text();
    if (body.length > 500) return reply({ error: 'Request is too large.' }, 413);
    input = JSON.parse(body);
  } catch { return reply({ error: 'Invalid request.' }, 400); }

  const action = input?.action;
  const pathname = input?.pathname;
  const pendingPath = typeof pathname === 'string' &&
    /^pending-reviews\/\d{4}-\d\d-\d\dT[\d:.]+Z-[a-f0-9-]{36}\.json$/.test(pathname);
  const publishedPath = typeof pathname === 'string' &&
    /^reviews\/\d{4}-\d\d-\d\dT[\d:.]+Z-[a-f0-9-]{36}\.json$/.test(pathname);
  if (!((action === 'approve' || action === 'reject') && pendingPath) &&
      !(action === 'remove' && publishedPath)) return reply({ error: 'Invalid action.' }, 400);

  try {
    const found = await get(pathname, { access: 'private', useCache: false });
    if (found?.statusCode !== 200) return reply({ error: 'Review was already handled.' }, 404);
    if (action === 'approve') {
      const content = await new Response(found.stream).text();
      const record = JSON.parse(content);
      if (!record.id || !record.name || !record.review) return reply({ error: 'Invalid stored review.' }, 422);
      await put(pathname.replace('pending-reviews/', 'reviews/'), content, {
        access: 'private', contentType: 'application/json', allowOverwrite: true,
      });
    }
    await del(pathname);
    return reply({ ok: true });
  } catch {
    return reply({ error: 'The review could not be updated. Please try again.' }, 503);
  }
}
