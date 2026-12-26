import type { Redis } from '@upstash/redis';
import { VALID_YEARS, type Video } from './rewind-videos';

export const guestKey = (year: number) => 'rewind:guests:' + year;
export type GuestVideo = Video & { guestChannel: string };

export function guestId(value: unknown) {
  if (typeof value !== 'string' || value.length > 2048) return null;
  const text = value.trim();
  if (/^[A-Za-z0-9_-]{11}$/.test(text)) return text;
  try {
    const url = new URL(/^https?:\/\//i.test(text) ? text : 'https://' + text);
    if (url.username || url.password || url.port) return null;
    const [, path, segment] = url.pathname.split('/');
    let id: string | null = null;
    if (['youtu.be', 'www.youtu.be'].includes(url.hostname)) id = path;
    if (['youtube.com', 'www.youtube.com', 'm.youtube.com', 'music.youtube.com'].includes(url.hostname)) {
      if (path === 'watch') id = url.searchParams.get('v');
      if (['shorts', 'live', 'embed'].includes(path)) id = segment;
    }
    return id && /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null;
  } catch {
    return null;
  }
}

type YouTubeVideo = {
  id: string;
  snippet: {
    title: string; channelId: string; channelTitle: string; publishedAt: string;
    thumbnails: Record<string, { url: string }>;
    liveBroadcastContent?: string;
  };
  statistics?: { viewCount?: string };
  status?: { privacyStatus?: string };
};

export async function lookupGuests(ids: string[], fresh = false) {
  const key = process.env.YOUTUBE_API_KEY;
  const channel = process.env.YOUTUBE_CHANNEL_ID;
  if (!key || !channel) throw new Error('Missing YouTube configuration');
  const videos: GuestVideo[] = [];
  for (let i = 0; i < ids.length; i += 50) {
    const params = new URLSearchParams({
      part: 'snippet,statistics,status', id: ids.slice(i, i + 50).join(','), key,
    });
    const response = await fetch('https://www.googleapis.com/youtube/v3/videos?' + params, {
      ...(fresh ? { cache: 'no-store' as const } : { next: { revalidate: 7200 } }),
      signal: AbortSignal.timeout(7000),
    });
    if (!response.ok) throw new Error('YouTube request failed');
    const { items } = await response.json() as { items: YouTubeVideo[] };
    for (const item of items) {
      const s = item.snippet;
      if (item.status?.privacyStatus !== 'public' || !s?.channelTitle || !s.channelId ||
          s.liveBroadcastContent === 'upcoming' || !ids.includes(item.id)) continue;
      if (s.channelId === channel) {
        if (fresh) return { ownChannel: true, videos };
        continue;
      }
      // Preserve the instant while grouping by the Korean release date, including New Year's Eve.
      const publishedAt = new Date(Date.parse(s.publishedAt) + 9 * 3600000).toISOString().replace('Z', '+09:00');
      if (!VALID_YEARS.includes(Number(publishedAt.slice(0, 4)))) continue;
      const images = s.thumbnails;
      videos.push({
        id: item.id, guestChannel: s.channelTitle, title: s.title, publishedAt,
        views: Number(item.statistics?.viewCount ?? 0),
        thumbnail: images.high?.url || images.medium?.url || images.default?.url || '',
        largeThumbnail: images.maxres?.url || images.standard?.url,
      });
    }
  }
  return { ownChannel: false, videos };
}

export async function readGuests(db: Redis, year: number, admin = false) {
  const stored = await db.hgetall<Record<string, GuestVideo>>(guestKey(year));
  if (!stored) return [];
  const ids = Object.keys(stored).sort();
  if (!ids.length) return [];
  // Keep unavailable entries manageable, but never publish stale private or deleted videos.
  if (admin) return Object.values(stored);
  const { videos } = await lookupGuests(ids);
  return videos.filter(video => video.publishedAt.startsWith(year + '-'));
}
