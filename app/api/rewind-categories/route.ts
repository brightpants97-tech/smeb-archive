import type { Redis } from '@upstash/redis';
import { database, verifyPassword } from '@/app/lib/site-admin';
import { VALID_YEARS, fetchYTVideos } from '@/app/lib/rewind-videos';
import { guestId, guestKey, lookupGuests, readGuests } from '@/app/lib/rewind-guests';

import { categoryKey as key, manualId, readManual } from '@/app/lib/rewind-manual';
const idPattern = /^[A-Za-z0-9_-]{11}$/;
const failure = (error: string, status: number) => Response.json({ error }, { status });

async function readCategories(db: Redis) {
  // Wrap labels in objects so numeric names survive Redis JSON decoding.
  const entries = await db.hgetall<Record<string, { label: string }>>(key);
  return Object.fromEntries(Object.entries(entries ?? {}).map(([id, item]) => [id, item.label]));
}

export async function GET(request: Request) {
  const year = Number(new URL(request.url).searchParams.get('year'));
  const headers = { 'Cache-Control': 'no-store' };
  try {
    const db = database();
    if (!VALID_YEARS.includes(year)) return Response.json(await readCategories(db), { headers });
    const [categories, guests, manual] = await Promise.all([
      readCategories(db), readGuests(db, year).catch(() => null), readManual(db, year),
    ]);
    return Response.json({ categories, guests: [...(guests ?? []), ...manual] }, { headers });
  } catch {
    return failure('카테고리를 불러오지 못했어요.', 503);
  }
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
      const [uploads, categories, guests, manual] = await Promise.all([
        fetchYTVideos(body.year), readCategories(db), readGuests(db, body.year, true), readManual(db, body.year),
      ]);
      const own = new Set(uploads.map(video => video.id));
      const videos = [...uploads, ...guests.filter(video => !own.has(video.id)), ...manual];
      return Response.json({ videos, categories });
    }
    if (body.action === 'previewGuest' || body.action === 'addGuest') {
      const label = body.label === undefined ? '' : body.label;
      if (typeof label !== 'string' || label.length > 40) return failure('카테고리 이름은 40자까지 입력해 주세요.', 400);
      const id = guestId(body.url);
      if (!id) return failure('유튜브 영상 링크를 확인해 주세요.', 400);
      const result = await lookupGuests([id], true).catch(() => null);
      if (!result) return failure('유튜브 정보를 불러오지 못했어요. 잠시 후 다시 시도해 주세요.', 503);
      if (result.ownChannel) return failure('스맵 본채널 영상은 자동으로 등록돼요.', 400);
      const video = result.videos[0];
      if (!video) return failure('공개된 영상인지, 지원하는 리와인드 연도인지 확인해 주세요.', 400);
      const year = Number(video.publishedAt.slice(0, 4));
      const storage = guestKey(year);
      if (body.action === 'previewGuest') {
        const registered = Boolean(await db.hexists(storage, id));
        const category = registered ? await db.hget<{ label: string }>(key, id) : null;
        return Response.json({ video, year, registered, category: category?.label ?? '' });
      }
      // Keep the duplicate check and both writes together so concurrent submissions can't relabel a guest.
      const name = label.trim();
      const added = name
        ? await db.eval(`
            if redis.call('HEXISTS', KEYS[1], ARGV[1]) == 1 then return 0 end
            redis.call('HSET', KEYS[1], ARGV[1], ARGV[2])
            redis.call('HSET', KEYS[2], ARGV[1], ARGV[3])
            return 1
          `, [storage, key], [id, JSON.stringify(video), JSON.stringify({ label: name })])
        : await db.hsetnx(storage, id, video);
      if (!added) return failure(year + '년 캘린더에 이미 등록된 게스트 영상이에요.', 409);
      return Response.json({ video, year });
    }
    if (body.action === 'labelGuest') {
      const { id, label, previous } = body;
      if (typeof id !== 'string' || !idPattern.test(id) || typeof previous !== 'string' ||
          typeof label !== 'string' || !label.trim() || label.length > 40) {
        return failure('영상과 카테고리 이름을 확인해 주세요.', 400);
      }
      const updated = await db.eval(`
        if redis.call('HEXISTS', KEYS[1], ARGV[1]) == 0 then return 0 end
        local current = redis.call('HGET', KEYS[2], ARGV[1])
        if (current and cjson.decode(current).label or '') ~= ARGV[2] then return 0 end
        redis.call('HSET', KEYS[2], ARGV[1], ARGV[3])
        return 1
      `, [guestKey(body.year), key], [id, previous, JSON.stringify({ label: label.trim() })]);
      if (!updated) return failure('영상 정보가 변경됐어요. 다시 확인해 주세요.', 409);
      return Response.json({ ok: true });
    }
    if (body.action === 'removeGuest') {
      const storage = guestKey(body.year);
      if (typeof body.id !== 'string' || !idPattern.test(body.id) || !(await db.hexists(storage, body.id))) {
        return failure('등록된 게스트 영상을 찾을 수 없어요.', 404);
      }
      await db.multi().hdel(storage, body.id).hdel(key, body.id).exec();
      return Response.json({ ok: true });
    }
    const { ids, label, action } = body;
    if (!Array.isArray(ids) || !ids.length || ids.length > 1000 ||
        !ids.every(id => typeof id === 'string' && (idPattern.test(id) || manualId.test(id)))) {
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
