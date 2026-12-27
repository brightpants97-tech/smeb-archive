import { randomUUID } from 'node:crypto';
import { database, verifyPassword } from '@/app/lib/site-admin';
import { categoryKey, imageKey, manualId, manualKey } from '@/app/lib/rewind-manual';
import { VALID_YEARS, type Video } from '@/app/lib/rewind-videos';

const fail = (error: string, status = 400) => Response.json({ error }, { status });
const validText = (value: unknown, max: number): value is string => typeof value === 'string' && value.length <= max;
type ImageRecord = { version: string; type: string; data: string };

function parseImage(src: unknown): ImageRecord | null {
  if (!validText(src, 850000)) return null;
  const match = /^data:image\/(webp|jpeg);base64,([A-Za-z0-9+/]+={0,2})$/.exec(src);
  if (!match) return null;
  const [, type, data] = match;
  const bytes = Buffer.from(data, 'base64');
  if (bytes.length < 30 || bytes.toString('base64') !== data) return null;
  if (type === 'webp') {
    if (bytes.toString('ascii', 0, 4) !== 'RIFF' || bytes.toString('ascii', 8, 12) !== 'WEBP' ||
        bytes.readUInt32LE(4) !== bytes.length - 8) return null;
  } else if (bytes.toString('hex', 0, 3) !== 'ffd8ff' || bytes.toString('hex', bytes.length - 2) !== 'ffd9') return null;
  return { type, data, version: randomUUID() };
}

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const id = params.get('id') ?? '';
  if (!manualId.test(id)) return new Response(null, { status: 404 });
  try {
    const image = await database().hget<ImageRecord>(imageKey, id);
    if (!image || image.version !== params.get('v')) return new Response(null, { status: 404 });
    return new Response(new Uint8Array(Buffer.from(image.data, 'base64')), {
      headers: {
        'Content-Type': 'image/' + image.type,
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'public, max-age=3600, s-maxage=3600',
      },
    });
  } catch { return new Response(null, { status: 503 }); }
}

export async function POST(request: Request) {
  if (Number(request.headers.get('content-length')) > 900000) return fail('썸네일 용량을 줄여 주세요.', 413);
  const input = await request.json().catch(() => null);
  if (!await verifyPassword(input?.password)) return fail('리와인드 관리자 비밀번호를 확인해 주세요.', 401);
  const { action, id, year } = input;
  if (action !== 'save' && action !== 'delete') return fail('요청을 확인해 주세요.');
  if (!VALID_YEARS.includes(year) || (id !== undefined && (typeof id !== 'string' || !manualId.test(id)))) {
    return fail('등록된 항목과 연도를 확인해 주세요.');
  }
  try {
    const db = database();
    const old = id ? await db.hget<Video>(manualKey(year), id) : null;
    if (id && !old) return fail('등록된 항목이 없어요. 목록을 새로고침해 주세요.', 404);
    if (action === 'delete') {
      if (!old) return fail('삭제할 항목을 선택해 주세요.');
      await db.multi().hdel(manualKey(year), id).hdel(imageKey, id).hdel(categoryKey, id).exec();
      return Response.json({ ok: true });
    }
    const { title, date, channel = '', link = '' } = input;
    const useTitle = !old || input.useTitle === true;
    const label = useTitle ? title : (input.label ?? '');
    if (!validText(title, 200) || !title.trim() || !validText(channel, 80) || !validText(label, useTitle ? 200 : 40)) {
      return fail('제목은 1~200자, 채널명은 80자, 별도 카테고리는 40자까지 입력해 주세요.');
    }
    const targetYear = Number(String(date).slice(0, 4));
    if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
        !VALID_YEARS.includes(targetYear) || !Number.isFinite(Date.parse(date)) ||
        new Date(date).toISOString().slice(0, 10) !== date) return fail('등록 가능한 날짜를 확인해 주세요.');
    if (!validText(link, 2048)) return fail('링크가 너무 길어요.');
    let href: string | undefined;
    if (link.trim()) {
      try {
        const url = new URL(link.trim());
        if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) throw new Error();
        href = url.href;
      } catch { return fail('http:// 또는 https://로 시작하는 링크를 입력해 주세요.'); }
    }
    const image = parseImage(input.image);
    if (!image && (!old || input.image !== undefined)) return fail('썸네일 이미지를 다시 선택해 주세요.');
    const entryId = id ?? 'img_' + randomUUID().replace(/-/g, '');
    const video: Video = {
      id: entryId, manual: true, title: title.trim(), publishedAt: date + 'T00:00:00+09:00',
      views: 0, guestChannel: channel.trim() || undefined, link: href,
      thumbnail: image ? '/api/rewind-thumbnail?id=' + entryId + '&v=' + image.version : old!.thumbnail,
    };
    const tx = db.multi();
    if (old && targetYear !== year) tx.hdel(manualKey(year), entryId);
    if (image) tx.hset(imageKey, { [entryId]: image });
    tx.hset(manualKey(targetYear), { [entryId]: video });
    if (label.trim()) tx.hset(categoryKey, { [entryId]: { label: label.trim() } });
    else if (old) tx.hdel(categoryKey, entryId);
    await tx.exec();
    return Response.json({ video, year: targetYear, label: label.trim() });
  } catch {
    return fail('저장하지 못했어요. 잠시 후 다시 시도해 주세요.', 503);
  }
}
