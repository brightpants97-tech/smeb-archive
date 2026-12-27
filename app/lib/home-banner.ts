import { bannerOrder } from './banner-order';
import { database } from './site-admin';

export const bannerKey = (slot: number) => slot === 2 ? 'site:home-banner:2' : 'site:home-banner';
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
  bundled?: boolean;
};

export type HomeSlide = BannerMeta & { slot: number; src: string };
export const championsSrc = '/sll-champions-v1.webp?v=3';
export const champions: BannerMeta = {
  desktop: { width: 2172, height: 724 }, mobile: null, visible: true,
  alt: 'SLL 두 라인 최초 우승 축하합니다', href: '', version: 'sll-champions-v3', bundled: true,
};

export async function getHomeBanner(): Promise<HomeSlide[]> {
  // Fetch metadata only. A deleted slot has a marker, distinct from an unconfigured slot.
  const slides = await Promise.all(bannerOrder.map(async (slot): Promise<HomeSlide | null> => {
    try {
      const stored = await database(1800).hget<BannerMeta>(bannerKey(slot), 'meta');
      const meta = stored ?? (slot === 2 ? champions : null);
      if (!meta?.visible) return null;
      const src = meta.bundled ? championsSrc : '/api/site/banner?slot=' + slot + '&v=' + meta.version;
      return { ...meta, slot, src };
    } catch {
      return null;
    }
  }));
  return slides.filter((slide): slide is HomeSlide => slide !== null);
}
