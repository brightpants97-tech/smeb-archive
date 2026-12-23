import { scrypt, timingSafeEqual } from 'node:crypto';
import { Redis } from '@upstash/redis';

export function database(timeout?: number) {
  const url = process.env.KV_REST_API_URL;
  const token = process.env.KV_REST_API_TOKEN;
  if (!url || !token) throw new Error('Missing KV configuration');
  return new Redis({ url, token, cache: 'no-store',
    ...(timeout ? { retry: false, signal: AbortSignal.timeout(timeout) } : {}),
  });
}

export async function verifyPassword(password: unknown): Promise<boolean> {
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
