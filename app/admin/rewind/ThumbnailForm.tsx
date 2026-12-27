'use client';

import { useEffect, useRef, useState } from 'react';
import type { Video } from '@/app/lib/rewind-videos';
import styles from './editor.module.css';

export type ThumbnailDraft = { target?: Video; file?: File };

async function compress(file: File) {
  if (!file.type.startsWith('image/') || file.type === 'image/svg+xml' || file.size > 25 * 1024 * 1024) {
    throw new Error('25MB 이하의 PNG, JPEG, WebP 이미지를 사용해 주세요.');
  }
  const source = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = source;
    await img.decode();
    const scale = Math.min(1, 1280 / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error();
    ctx.fillStyle = '#111';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    for (const quality of [.88, .76, .6, .45]) {
      let value = canvas.toDataURL('image/webp', quality);
      if (!value.startsWith('data:image/webp;')) value = canvas.toDataURL('image/jpeg', quality);
      if (value.length <= 850000) return value;
    }
    throw new Error('이미지 크기를 줄인 후 다시 시도해 주세요.');
  } finally {
    URL.revokeObjectURL(source);
  }
}

type Props = {
  draft: ThumbnailDraft;
  years: number[];
  password: string;
  year: number;
  initialLabel: string;
  busy: boolean;
  setBusy: (value: boolean) => void;
  onFile: (file: File) => void;
  onSaved: (video: Video, year: number, label: string) => void;
  onUnauthorized: (error: string) => void;
  onCancel: () => void;
};

export default function ThumbnailForm({
  draft: { target, file }, years, password, year, initialLabel, busy, setBusy, onFile, onSaved, onUnauthorized, onCancel,
}: Props) {
  const [title, setTitle] = useState(target?.title ?? '');
  const [date, setDate] = useState(target?.publishedAt.slice(0, 10) ?? '');
  const [channel, setChannel] = useState(target?.guestChannel ?? '');
  const [link, setLink] = useState(target?.link ?? '');
  const [customLabel, setCustomLabel] = useState(initialLabel);
  const [useTitle, setUseTitle] = useState(!target || initialLabel === target.title);
  const label = useTitle ? title.trim() : customLabel.trim();
  const [image, setImage] = useState<{ file: File; src?: string; error?: string }>();
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const picker = useRef<HTMLInputElement>(null);
  const form = useRef<HTMLFormElement>(null);
  const pending = file && image?.file !== file;
  const src = file ? (pending ? undefined : image?.src) : target?.thumbnail;

  useEffect(() => {
    const panel = form.current;
    if (panel) panel.scrollIntoView({ block: 'nearest' });
    if (!file) return;
    let stale = false;
    compress(file).then(src => {
      if (!stale) setImage({ file, src });
    }).catch(err => {
      if (!stale) setImage({ file, error: err instanceof DOMException || !err.message
        ? '이미지를 읽지 못했어요. 다른 이미지를 붙여넣어 주세요.' : err.message });
    });
    return () => { stale = true; };
  }, [file]);

  async function submit() {
    if (busy || !src || !title.trim() || !date) return;
    setBusy(true); setSaving(true); setError('');
    try {
      const res = await fetch('/api/rewind-thumbnail', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'save', password, year, id: target?.id, image: file ? src : undefined,
          title, date, channel, label, useTitle, link }),
      });
      const data = await res.json();
      if (res.status === 401) return onUnauthorized(data.error);
      if (!res.ok) return setError(data.error || '입력한 내용을 확인해 주세요.');
      onSaved(data.video, data.year, data.label ?? label);
    } catch { setError('연결을 확인하고 다시 시도해 주세요.'); }
    finally { setSaving(false); setBusy(false); }
  }

  return (
    <form ref={form} className={styles.guestBox} onSubmit={e => { e.preventDefault(); void submit(); }}>
      <h2>{target ? '썸네일과 링크 수정' : '썸네일 직접 등록'}</h2>
      <p>이미지를 복사해 Ctrl+V로 붙여넣거나 파일을 선택하세요. 링크는 나중에 추가할 수 있어요.</p>
      <fieldset className={styles.manualFields} disabled={busy}>
        <input type="file" ref={picker} hidden accept="image/jpeg,image/png,image/webp" onChange={e => {
          const picked = e.target.files?.[0];
          if (picked) onFile(picked);
          e.target.value = '';
        }} />
        <button type="button" className={styles.imagePicker} onClick={() => picker.current?.click()}>
          {src && <img src={src} alt="썸네일 미리보기" />}
          <span>{pending ? '이미지 준비 중…' : src ? '이미지 교체' : '＋ 이미지 파일 선택'}</span>
        </button>
        <div className={styles.manualInputs}>
          <label>{useTitle ? '제목 · 카테고리' : '제목'}
            <input required maxLength={200} list={useTitle ? 'categories' : undefined} value={title}
              placeholder={useTitle ? '제목을 입력하거나 기존 카테고리를 선택하세요' : '캘린더에 표시할 제목'}
              onChange={e => setTitle(e.target.value)} />
          </label>
          <label>날짜<input type="date" required min={Math.min(...years) + '-01-01'} max={Math.max(...years) + '-12-31'} value={date} onChange={e => setDate(e.target.value)} /></label>
          <label>출연 채널 (선택)<input maxLength={80} value={channel} placeholder="채널명" onChange={e => setChannel(e.target.value)} /></label>
          {!useTitle && <label>카테고리 (선택)<input list="categories" maxLength={40} value={customLabel}
            placeholder="기존 카테고리 선택 또는 직접 입력" onChange={e => setCustomLabel(e.target.value)} /></label>}
          <label style={useTitle ? { gridColumn: '1 / -1' } : undefined}>연결 링크 (선택)<input type="url" maxLength={2048} placeholder="https://" value={link} onChange={e => setLink(e.target.value)} /></label>
        </div>
      </fieldset>
      {target && <label className={styles.keepCategory}>
        <input type="checkbox" checked={useTitle} disabled={busy} onChange={e => {
          if (!e.target.checked && customLabel.length > 40) setCustomLabel('');
          setUseTitle(e.target.checked);
        }} />
        카테고리를 제목과 동일하게 저장
      </label>}
      {(error || (!pending && image?.error)) && <p role="alert">{error || image?.error}</p>}
      <div className={styles.manualActions}>
        <button type="button" disabled={busy} onClick={onCancel}>취소</button>
        <button className={styles.primary} disabled={busy || !src || !title.trim() || !date}>
          {saving ? '저장 중…' : target ? '수정 저장' : '캘린더에 등록'}
        </button>
      </div>
    </form>
  );
}
