import type { Redis } from '@upstash/redis';
import type { Video } from './rewind-videos';

export const manualKey = (year: number) => 'rewind:manual:' + year;
export const imageKey = 'rewind:manual-images';
export const manualId = /^img_[a-f0-9]{32}$/;
export const categoryKey = 'rewind:video-categories';

export async function readManual(db: Redis, year: number) {
  return Object.values(await db.hgetall<Record<string, Video>>(manualKey(year)) ?? {});
}
