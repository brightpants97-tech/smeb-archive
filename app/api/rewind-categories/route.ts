import { scrypt, timingSafeEqual } from 'node:crypto';
import { Redis } from '@upstash/redis';
import { VALID_YEARS, fetchYTVideos } from '@/app/lib/rewind-videos';

const key = 'rewind:video-categories';
const idPattern = /^[A-Za-z0-9_-]{11}$/;
const failure = (error: string, status: number) => Response.json({ error }, { status });

function database() {
  const url = process.env.KV_REST_API_URL;
  const token = process.env.KV_REST_API_TOKEN;
  if (!url || !token) throw new Error('Missing KV configuration');
  return new Redis({ url, token });
}

async function readCategories(db: Redis) {
  // Wrap labels in objects so numeric names survive Redis JSON decoding.
  const entries = await db.hgetall<Record<string, { label: string }>>(key);
  return Object.fromEntries(Object.entries(entries ?? {}).map(([id, item]) => [id, item.label]));
}

export async function GET() {
  try {
    return Response.json(await readCategories(database()), { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return failure('카테고리를 불러오지 못했어요.', 503);
  }
}

async function verifyPassword(password: unknown): Promise<boolean> {
  const stored = process.env.REWIND_ADMIN_PASSWORD_HASH;
  if (typeof password !== 'string' || !password || password.length > 256 ||
      !stored || !/^[a-f0-9]{32}\.[a-f0-9]{64}$/.test(stored)) return false;
  const [salt, digest] = stored.split('.');
  const expected = Buffer.from(digest, 'hex');
  return new Promise(resolve => {
    scrypt(password, Buffer.from(salt, 'hex'), expected.length,
      { N: 131072, r: 8, p: 1, maxmem: 192 * 1024 * 1024 },
      (error, derived) => resolve(!error && timingSafeEqual(derived, expected)));
  });
}

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  if (!(await verifyPassword(body?.password))) {
    return failure('리와인드 관리자 비밀번호를 확인해 주세요.', 401);
  }
  if (!VALID_YEARS.includes(body?.year)) return failure('연도를 확인해 주세요.', 400);
  try {
    const db = database();
    if (body.action === 'list') {
      const [videos, categories] = await Promise.all([fetchYTVideos(body.year), readCategories(db)]);
      if (!videos.length) return failure('영상 목록을 불러오지 못했어요. 잠시 후 다시 시도해 주세요.', 503);
      return Response.json({ videos, categories });
    }
    const { ids, label, action } = body;
    if (!Array.isArray(ids) || !ids.length || ids.length > 1000 ||
        !ids.every(id => typeof id === 'string' && idPattern.test(id))) {
      return failure('영상을 선택해 주세요.', 400);
    }
    if (action === 'assign' && typeof label === 'string' && label.trim() && label.length <= 40) {
      await db.hset(key, Object.fromEntries(ids.map(id => [id, { label: label.trim() }])));
    } else if (action === 'remove') {
      await db.hdel(key, ids[0], ...ids.slice(1));
    } else {
      return failure('카테고리 이름을 1~40자로 입력해 주세요.', 400);
    }
    return Response.json({ ok: true });
  } catch {
    return failure('저장소에 연결하지 못했어요. 잠시 후 다시 시도해 주세요.', 503);
  }
}
