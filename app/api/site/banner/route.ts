import { randomUUID } from 'node:crypto';
import { database, verifyPassword } from '@/app/lib/site-admin';
import { bannerKey, champions, championsSrc, type BannerImage, type BannerMeta } from '@/app/lib/home-banner';

const headers = { 'Cache-Control': 'no-store' };
const failure = (error: string, status: number) => Response.json({ error }, { status, headers });
type StoredBanner = { meta: BannerMeta; desktop: string; mobile: string };

function validImage(image: BannerImage) {
  if (!image || typeof image.src !== 'string' || image.src.length > 1400000 ||
      !Number.isInteger(image.width) || !Number.isInteger(image.height) ||
      image.width > 2800 || image.height < 1 || image.width < image.height) return false;
  const [prefix, data] = image.src.split(',');
  if (!data || !/^[a-zA-Z0-9+/]+={0,2}$/.test(data) || image.src !== prefix + ',' + data) return false;
  const bytes = Buffer.from(data, 'base64');
  if (prefix === 'data:image/webp;base64') {
    return bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP';
  }
  return prefix === 'data:image/png;base64' && bytes.toString('hex', 0, 8) === '89504e470d0a1a0a';
}

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const key = bannerKey(params.get('slot') === '2' ? 2 : 1);
  const size = params.get('size') === 'mobile' ? 'mobile' : 'desktop';
  const version = params.get('v');
  if (!version) return new Response(null, { status: 404, headers });
  try {
    const row = await database().hmget<StoredBanner>(key, 'meta', size);
    if (!row?.meta?.visible || row.meta.version !== version || !row[size]) {
      return new Response(null, { status: 404, headers });
    }
    if (size === 'desktop' && row.meta.bundled) return new Response(null, { status: 404, headers });
    const [prefix, data] = row[size].split(',');
    return new Response(new Uint8Array(Buffer.from(data, 'base64')), {
      headers: {
        'Content-Type': prefix === 'data:image/webp;base64' ? 'image/webp' : 'image/png',
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'private, max-age=3600',
      },
    });
  } catch {
    return new Response(null, { status: 503, headers });
  }
}

export async function POST(request: Request) {
  if (Number(request.headers.get('content-length')) > 2900000) return failure('이미지 용량을 줄여 주세요.', 413);
  const body = await request.json().catch(() => null);
  if (!(await verifyPassword(body?.password))) return failure('리와인드 관리자 비밀번호를 확인해 주세요.', 401);

  try {
    const slot = body.slot === undefined ? 1 : body.slot;
    if (slot !== 1 && slot !== 2) return failure('배너 번호를 확인해 주세요.', 400);
    const key = bannerKey(slot);
    const db = database();
    if (body.action === 'load') {
      const stored = await db.hgetall<StoredBanner>(key);
      const row = !stored?.meta && slot === 2
        ? { meta: champions, desktop: championsSrc, mobile: '' } : stored;
      const banner = row?.meta?.desktop ? {
        alt: row.meta.alt, href: row.meta.href, visible: row.meta.visible,
        desktop: { ...row.meta.desktop, src: row.meta.bundled ? championsSrc : row.desktop },
        mobile: row.meta.mobile ? { ...row.meta.mobile, src: row.mobile } : null,
      } : null;
      return Response.json({ banner }, { headers });
    }
    if (body.action === 'delete') {
      if (slot === 2) {
        // Do not bring back the original celebration after an explicit deletion.
        await db.hset(key, { meta: { deleted: true }, desktop: '', mobile: '' });
      } else {
        await db.del(key);
      }
      return Response.json({ ok: true }, { headers });
    }
    if (body.action !== 'save') return failure('요청을 확인해 주세요.', 400);
    const { desktop, mobile, alt, href, visible } = body.banner ?? {};
    const bundled = slot === 2 && (desktop?.src === championsSrc || desktop?.src === '/sll-champions-v1.webp' ||
      desktop?.src === '/sll-champions-v1.webp?v=2') &&
      desktop.width === champions.desktop.width && desktop.height === champions.desktop.height;
    if ((!bundled && !validImage(desktop)) || (mobile !== null && !validImage(mobile)) || typeof visible !== 'boolean') {
      return failure('배너 이미지를 다시 선택해 주세요.', 400);
    }
    if (typeof alt !== 'string' || !alt.trim() || alt.length > 120) return failure('배너 설명을 120자 이내로 입력해 주세요.', 400);
    if (typeof href !== 'string' || href.length > 2048 ||
        (href && (!URL.canParse(href) || !['https:', 'http:'].includes(new URL(href).protocol)))) {
      return failure('http 또는 https로 시작하는 링크를 입력해 주세요.', 400);
    }
    const meta: BannerMeta = {
      version: randomUUID(), bundled, visible, alt: alt.trim(), href: href ? new URL(href).href : '',
      desktop: { width: desktop.width, height: desktop.height },
      mobile: mobile ? { width: mobile.width, height: mobile.height } : null,
    };
    // One atomic write keeps the link, visibility and both image sizes in sync.
    await db.hset<BannerMeta | string>(key, { meta, desktop: bundled ? championsSrc : desktop.src, mobile: mobile?.src ?? '' });
    return Response.json({ ok: true }, { headers });
  } catch {
    return failure('저장소 연결에 실패했어요. 잠시 후 다시 시도해 주세요.', 503);
  }
}
