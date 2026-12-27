'use client';

import { useState } from 'react';
import { bannerOrder } from '@/app/lib/banner-order';
import type { BannerDraft, BannerImage } from '@/app/lib/home-banner';
import ui from '../rewind/editor.module.css';
import styles from './banner.module.css';

const empty: BannerDraft = { desktop: null, mobile: null, href: '', alt: '', visible: true };

async function prepare(file: File): Promise<BannerImage> {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 12 * 1024 * 1024) {
    throw new Error('12MB 이하의 JPG, PNG, WebP 이미지를 선택해 주세요.');
  }
  const bitmap = await createImageBitmap(file);
  try {
    if (bitmap.width < bitmap.height) throw new Error('가로형 배너 이미지를 선택해 주세요.');
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('이미지를 처리할 수 없어요.');
    const width = canvas.width = 2172;
    const height = canvas.height = 724;
    ctx.imageSmoothingQuality = 'high';
    const fit = Math.min(width / bitmap.width, height / bitmap.height);
    const w = Math.round(bitmap.width * fit);
    const h = Math.round(bitmap.height * fit);
    // Keep the complete artwork. Extend the background only when the ratio differs.
    if (w < width || h < height) {
      ctx.save();
      ctx.filter = 'blur(32px)';
      const fill = Math.max((width + 192) / bitmap.width, (height + 192) / bitmap.height);
      const bw = bitmap.width * fill, bh = bitmap.height * fill;
      ctx.drawImage(bitmap, (width - bw) / 2, (height - bh) / 2, bw, bh);
      ctx.restore();
    }
    ctx.drawImage(bitmap, Math.round((width - w) / 2), Math.round((height - h) / 2), w, h);
    for (const quality of [0.96, 0.92, 0.86, 0.8, 0.72, 0.6]) {
      const src = canvas.toDataURL('image/webp', quality);
      if (src.startsWith('data:image/') && src.length <= 1400000) return { src, width, height };
      if (!src.startsWith('data:image/webp')) break;
    }
    throw new Error('이미지 용량을 줄여서 다시 시도해 주세요.');
  } finally {
    bitmap.close();
  }
}

export default function BannerEditor() {
  const [slot, setSlot] = useState(1);
  const [password, setPassword] = useState('');
  const [draft, setDraft] = useState<BannerDraft | null>(null);
  const [saved, setSaved] = useState<BannerDraft | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [mobileView, setMobileView] = useState(false);
  const preview = mobileView && draft?.mobile ? draft.mobile : draft?.desktop;
  const status = !saved ? '등록 전' : saved.visible ? '공개 중' : '숨김';

  function edit(change: Partial<BannerDraft>) {
    if (draft) setDraft({ ...draft, ...change });
    setMessage('');
  }

  function logout() {
    setSlot(1);
    setPassword('');
    setSaved(null);
    setDraft(null);
    setMobileView(false);
    setMessage('');
  }

  async function select(file: File, mobile: boolean) {
    setBusy(true);
    setMessage('이미지를 준비하고 있어요…');
    try {
      const image = await prepare(file);
      edit(mobile ? { mobile: image } : { desktop: image });
      setMobileView(mobile);
    } catch (error) {
      setMessage(error instanceof Error && !(error instanceof DOMException) ? error.message : '이미지를 읽지 못했어요.');
    } finally {
      setBusy(false);
    }
  }

  async function request(action: 'load' | 'save' | 'delete', target = slot) {
    if (busy) return;
    if (target !== slot && draft !== (saved ?? empty) &&
        !window.confirm('저장하지 않은 변경 사항을 버리고 다른 배너로 이동할까요?')) return;
    if (action === 'delete' && !window.confirm(slot + '번 배너와 링크를 삭제할까요? 이 작업은 되돌릴 수 없어요.')) return;
    setBusy(true);
    setMessage('');
    try {
      const res = await fetch('/api/site/banner', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, slot: bannerOrder[target - 1], password, banner: action === 'save' ? draft : undefined }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (res.status === 401) logout();
        setMessage(data.error || '다시 시도해 주세요.');
        return;
      }
      const next = action === 'load' ? data.banner : action === 'save' ? draft : null;
      if (action === 'load') { setSlot(target); setMobileView(false); }
      setSaved(next);
      setDraft(next ?? empty);
      if (action === 'delete') { setMessage('배너를 삭제했어요.'); setMobileView(false); }
      if (action === 'save') setMessage(draft?.visible ? '홈에 배너를 공개했어요.' : '배너를 숨긴 상태로 저장했어요.');
    } catch {
      setMessage('연결을 확인하고 다시 시도해 주세요.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className={ui.page}>
      <div className={ui.wrap}>
        <header className={ui.row} style={{ flexWrap: 'wrap' }}>
          <a href="/" target="_blank" rel="noopener noreferrer">← 홈 보기</a>
          <a href="/admin/rewind">리와인드 관리</a>
          {draft && <button disabled={busy} onClick={logout}>로그아웃</button>}
        </header>
        <h1>홈 상단 배너</h1>
        <p>배너 두 개를 모두 공개하면 홈에서 10초마다 번갈아 표시돼요. 각 배너를 따로 저장해 주세요.</p>
        {!draft ? (
          <form className={ui.login} onSubmit={e => { e.preventDefault(); request('load'); }}>
            <label htmlFor="banner-password">리와인드 관리자 비밀번호</label>
            <input id="banner-password" type="password" autoComplete="current-password" required
              value={password} disabled={busy} onChange={e => setPassword(e.target.value)} />
            <button className={ui.primary} disabled={busy}>{busy ? '확인 중…' : '로그인'}</button>
            <p role="status">{message}</p>
          </form>
        ) : (
          <form onSubmit={e => { e.preventDefault(); request('save'); }}>
            <fieldset className={styles.layout} disabled={busy}>
              <div className={styles.tabs} style={{ gridColumn: '1 / -1' }} role="group" aria-label="편집할 배너">
                {[1, 2].map(n => (
                  <button key={n} type="button" aria-pressed={slot === n}
                    className={slot === n ? ui.primary : ''}
                    onClick={() => { if (slot !== n) request('load', n); }}>{n}번 배너</button>
                ))}
              </div>
              <section className={styles.card}>
                <div className={ui.row}>
                  <h2>{slot}번 배너 미리보기</h2>
                  <span className={styles.badge}>{status}</span>
                </div>
                <div className={styles.tabs}>
                  {['PC', '모바일'].map((label, i) => (
                    <button key={label} type="button" aria-pressed={mobileView === !!i}
                      className={mobileView === !!i ? ui.primary : ''} onClick={() => setMobileView(!!i)}>{label}</button>
                  ))}
                </div>
                <div className={styles.stage} style={{ maxWidth: mobileView ? 375 : '100%' }}>
                  {preview ? <img src={preview.src} alt={draft.alt || '배너 미리보기'} /> :
                    <p>기본 이미지를 선택하면 여기에 표시돼요.</p>}
                </div>
                {preview && <p>{preview.width} × {preview.height} px{mobileView && !draft.mobile && ' · 기본 이미지 사용'}</p>}
                <p>PC와 모바일 모두 2,172 × 724px(3:1)로 고정돼요. 비율이 다른 사진은 전체가 보이도록 맞추고 남는 공간은 흐린 배경으로 채워요.</p>
              </section>
              <section className={styles.card}>
                <h2>배너 설정</h2>
                <p>JPG, PNG, WebP · 파일당 최대 12MB</p>
                {(['desktop', 'mobile'] as const).map(key => (
                  <div className={styles.field} key={key}>
                    <label htmlFor={key}>{key === 'desktop' ? '기본 이미지' : '모바일 이미지 (선택)'}</label>
                    <input id={key} type="file" accept="image/jpeg,image/png,image/webp" onChange={e => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      if (file) select(file, key === 'mobile');
                    }} />
                    {draft[key] && <small>선택됨 · {draft[key].width} × {draft[key].height}px</small>}
                    {key === 'mobile' && draft.mobile &&
                      <button type="button" onClick={() => { edit({ mobile: null }); setMobileView(true); }}>모바일도 기본 이미지 사용</button>}
                  </div>
                ))}
                <label className={styles.field}>배너 설명
                  <input required maxLength={120} value={draft.alt} placeholder="예) 2026 연간결산 보러 가기"
                    onChange={e => edit({ alt: e.target.value })} />
                </label>
                <label className={styles.field}>클릭 시 열릴 링크 (선택)
                  <input type="url" maxLength={2048} placeholder="https://" value={draft.href}
                    onChange={e => edit({ href: e.target.value })} />
                </label>
                <label className={styles.toggle}>
                  <input type="checkbox" checked={draft.visible} onChange={e => edit({ visible: e.target.checked })} />
                  홈에 공개
                </label>
                <div className={ui.row}>
                  <button className={ui.primary} disabled={!draft.desktop || !draft.alt.trim() || draft === saved}>저장하기</button>
                  {saved && <button type="button" onClick={() => request('delete')}>배너 삭제</button>}
                </div>
                <p role="status">{message}</p>
              </section>
            </fieldset>
          </form>
        )}
      </div>
    </main>
  );
}
