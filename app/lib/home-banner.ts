import { database } from './site-admin';

export const bannerKey = 'site:home-banner';
export type Size = { width: number; height: number };
export type BannerImage = Size & { src: string };
export type BannerDraft = {
  desktop: BannerImage | null;
  mobile: BannerImage | null;
  alt: string;
  href: string;
  visible: boolean;
};
export type BannerMeta = Omit<BannerDraft, 'desktop' | 'mobile'> & {
  desktop: Size;
  mobile: Size | null;
  version: string;
};

export async function getHomeBanner() {
  try {
    // Only load the small metadata record during the homepage render.
    const meta = await database(1800).hget<BannerMeta>(bannerKey, 'meta');
    return meta?.visible ? meta : null;
  } catch {
    return null;
  }
}
