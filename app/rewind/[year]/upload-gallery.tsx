import { useEffect, useRef } from 'react';
import type { Video } from './page';
import { getMilestone, MilestoneBadge, ViewCelebration } from './view-milestones';
import styles from './upload-gallery.module.css';

export const PAGE_SIZE = 6;

export function CalendarImage({ video, grid = false, children }: {
  video: Video;
  grid?: boolean;
  children?: React.ReactNode;
}) {
  const src = grid ? video.thumbnail : video.largeThumbnail || video.thumbnail;
  const loading = grid ? 'lazy' : 'eager';
  return (
    <div className={grid ? styles.image + ' rw-thumbnail' : styles.image}>
      {video.manual && (
        <img className={styles.backdrop} src={src} alt="" aria-hidden="true" loading={loading} />
      )}
      <img className={grid && !video.manual ? 'thumb-img' : undefined} src={src}
        alt={grid ? video.title : video.title + ' 썸네일'} loading={loading}
        style={{ objectFit: grid && !video.manual ? 'cover' : 'contain' }} />
      {children}
    </div>
  );
}

export function GuestLabel({ channel }: { channel: string }) {
  return (
    <span className={styles.guest} title={'게스트 출연 · ' + channel}>
      <b>게스트 출연</b> {channel}
    </span>
  );
}

type Props = {
  videos: Video[];
  categories: Record<string, string>;
  start: number;
  month: number;
  previousMonth?: number;
  nextMonth?: number;
  onStep: (direction: -1 | 1) => void;
  onClose: () => void;
};

export default function UploadGallery({
  videos, categories, start, month, previousMonth, nextMonth, onStep, onClose,
}: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const page = videos.slice(start, start + PAGE_SIZE);
  const end = start + page.length;
  const previous = start > 0 ? '이전' : previousMonth ? previousMonth + '월' : null;
  const next = end < videos.length ? '다음' : nextMonth ? nextMonth + '월' : null;


  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (!dialog.open) dialog.showModal();
    dialog.focus({ preventScroll: true });
  }, [month, start]);

  function arrow(direction: -1 | 1, label: string | null) {
    const back = direction === -1;
    return (
      <button type="button" className={back ? styles.back : styles.forward}
        disabled={!label} aria-label={label ? label + ' 영상 보기' : back ? '이전 영상 없음' : '다음 영상 없음'}
        onClick={() => onStep(direction)}>
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d={back ? 'M15 5l-7 7 7 7' : 'M9 5l7 7-7 7'} stroke="currentColor" strokeWidth="2.5"
            strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        {label && <span>{label}</span>}
      </button>
    );
  }

  return (
    <dialog ref={ref} className={styles.gallery} aria-label="업로드 캘린더 영상" onClose={onClose}
      onClick={event => { if (event.target === event.currentTarget) event.currentTarget.close(); }}
      onKeyDown={event => {
        if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
        event.preventDefault();
        if (event.key === 'ArrowLeft' && previous) onStep(-1);
        if (event.key === 'ArrowRight' && next) onStep(1);
      }}>
      <header className={styles.toolbar}>
        <div aria-live="polite" aria-atomic="true">
          <strong>{month}월</strong> {start + 1}{end > start + 1 && '–' + end} / {videos.length}편
        </div>
        <button type="button" onClick={() => ref.current?.close()}>닫기 <span aria-hidden="true">×</span></button>
      </header>
      {arrow(-1, previous)}
      <div className={styles.cards} key={month + '-' + start}>
        {page.map(video => {
          const milestone = getMilestone(video.views);
          const category = categories[video.id];
          const url = video.manual ? video.link : 'https://www.youtube.com/watch?v=' + video.id;
          const action = video.manual ? '링크 열기' : '영상으로 보기';
          return (
            <article key={video.id} className={styles.item}>
              {category && <h2 className={styles.category}>{category}</h2>}
              <div className={styles.card}>
                <CalendarImage video={video}>
                  {milestone && <ViewCelebration tier={milestone} />}
                </CalendarImage>
                <div className={styles.info}>
                  {video.guestChannel && <GuestLabel channel={video.guestChannel} />}
                  <h3 title={video.title}>{video.title}</h3>
                  <div className={styles.meta}>
                    <time dateTime={video.publishedAt}>{new Date(video.publishedAt).toLocaleDateString('ko-KR',
                      { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'Asia/Seoul' })}</time>
                    {!video.manual && <span>조회수 <b>{video.views.toLocaleString('ko-KR')}회</b></span>}
                  </div>
                  {url && <div className={styles.actions}>
                    {milestone && <MilestoneBadge tier={milestone} />}
                    <a href={url} target="_blank" rel="noopener noreferrer" aria-label={video.title + ' ' + action}>
                      {action} <span aria-hidden="true">↗</span>
                    </a>
                  </div>}
                </div>
              </div>
            </article>
          );
        })}
      </div>
      {arrow(1, next)}
    </dialog>
  );
}
