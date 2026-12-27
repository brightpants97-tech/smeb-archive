'use client';

import { useEffect, useState } from 'react';
import type { HomeSlide } from './lib/home-banner';
import styles from './HomeBanner.module.css';

function Slide({ slide, active }: { slide: HomeSlide; active: boolean }) {
  const picture = (
    <picture>
      {slide.mobile && (
        <source media="(max-width: 768px)"
          srcSet={'/api/site/banner?slot=' + slide.slot + '&v=' + slide.version + '&size=mobile'}
          {...slide.mobile} />
      )}
      <img src={slide.src} {...slide.desktop} alt={slide.alt}
        fetchPriority={active ? 'high' : 'auto'} />
    </picture>
  );
  return (
    <div className={styles.slide} aria-hidden={!active} inert={!active}>
      {slide.href ? (
        <a href={slide.href} target="_blank" rel="noopener noreferrer">{picture}</a>
      ) : picture}
    </div>
  );
}

export default function HomeBanner({ banner }: { banner: HomeSlide[] }) {
  const [paused, setPaused] = useState(false);
  const [selection, setSelection] = useState({ index: 0 });
  const count = banner.length;
  const index = selection.index < count ? selection.index : 0;

  useEffect(() => {
    if (paused || count < 2) return;
    let timer: number;
    function schedule() {
      window.clearTimeout(timer);
      if (!document.hidden) {
        timer = window.setTimeout(() => setSelection({ index: (index + 1) % count }), 10_000);
      }
    }
    schedule();
    document.addEventListener('visibilitychange', schedule);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', schedule);
    };
  }, [count, index, selection, paused]);

  if (!count) return null;
  return (
    <aside aria-label="홈 배너" className="sec-main mob-section"
      style={{ padding: '0 clamp(1.5rem,5vw,3rem)' }}>
      <div className={styles.wrap}>
        <div className={styles.stage} aria-live={paused ? 'polite' : 'off'}
          onFocus={() => setPaused(true)}>
          {banner.map((slide, i) => <Slide key={slide.slot} slide={slide} active={i === index} />)}
        </div>
        {count > 1 && (
          <div className={styles.controls} role="group" aria-label="배너 선택">
            {banner.map((slide, i) => (
              <button key={slide.slot} type="button" aria-pressed={index === i}
                aria-label={slide.slot + '번 배너 보기'} title={slide.alt}
                onClick={() => setSelection({ index: i })}>{slide.slot}</button>
            ))}
            <button type="button" onClick={() => setPaused(value => !value)}
              aria-label={paused ? '배너 자동 재생' : '배너 일시정지'}>
              <svg width="12" height="12" viewBox="0 0 12 12" fill="currentColor" aria-hidden="true">
                <path d={paused ? 'M2 1L11 6L2 11Z' : 'M2 1H5V11H2ZM7 1H10V11H7Z'} />
              </svg>
              {paused ? '재생' : '일시정지'}
            </button>
          </div>
        )}
      </div>
    </aside>
  );
}
