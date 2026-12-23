import type { BannerMeta } from './lib/home-banner';

export default function HomeBanner({ banner }: { banner: BannerMeta }) {
  const url = '/api/site/banner?v=' + banner.version;
  const picture = (
    <picture style={{ display: 'block' }}>
      {banner.mobile && (
        <source media="(max-width: 768px)" srcSet={url + '&size=mobile'} {...banner.mobile} />
      )}
      <img src={url} {...banner.desktop} alt={banner.alt} fetchPriority="high"
        style={{ width: '100%', display: 'block', height: 'auto', borderRadius: 'clamp(10px, 1.4vw, 20px)' }} />
    </picture>
  );

  return (
    <aside aria-label="홈 배너" className="sec-main mob-section"
      style={{ padding: '0 clamp(1.5rem,5vw,3rem)' }}>
      <div style={{ maxWidth: 1400, margin: '0 auto', paddingBlock: 'clamp(16px, 2vw, 32px) 16px' }}>
        {banner.href ? (
          <a href={banner.href} target="_blank" rel="noopener noreferrer" style={{ display: 'block' }}>
            {picture}
          </a>
        ) : picture}
      </div>
    </aside>
  );
}
