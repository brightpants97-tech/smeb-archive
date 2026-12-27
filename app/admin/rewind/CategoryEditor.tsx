'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { Video } from '@/app/lib/rewind-videos';
import ThumbnailForm, { type ThumbnailDraft } from './ThumbnailForm';
import styles from './editor.module.css';

type Library = { videos: Video[]; categories: Record<string, string> };

type GuestPreview = { video: Video; year: number; registered: boolean; category: string };

function GuestForm({ year, password, busy, setBusy, onSaved, onUnauthorized }: {
  year: number;
  password: string;
  busy: boolean;
  setBusy: (value: boolean) => void;
  onSaved: (video: Video, uploadedYear: number, category: string) => void;
  onUnauthorized: (error: string) => void;
}) {
  const link = useRef<HTMLInputElement>(null);
  const [url, setUrl] = useState('');
  const [category, setCategory] = useState('');
  const [keep, setKeep] = useState(false);
  const [preview, setPreview] = useState<GuestPreview | null>(null);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [retry, setRetry] = useState(0);
  const [saving, setSaving] = useState(false);
  const name = category.trim();
  const checking = !!url.trim() && !preview && !error;

  useEffect(() => {
    if (!url.trim()) return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const res = await fetch('/api/rewind-categories', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'previewGuest', password, year, url }),
          signal: controller.signal,
        });
        const data = await res.json();
        if (controller.signal.aborted) return;
        if (res.status === 401) return onUnauthorized(data.error);
        if (!res.ok) return setError(data.error || '영상 링크를 확인해 주세요.');
        setPreview(data);
      } catch {
        if (!controller.signal.aborted) setError('영상 정보를 불러오지 못했어요. 다시 시도해 주세요.');
      }
    }, 300);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [url, year, password, retry, onUnauthorized]);

  const canSave = preview && (!preview.registered || (!!name && preview.category !== name));
  async function save() {
    if (busy || !preview || !canSave) return;
    if (preview.registered && preview.category &&
        !window.confirm(`기존 카테고리를 ‘${preview.category}’에서 ‘${name}’으로 바꿀까요?`)) return;
    setBusy(true);
    setSaving(true);
    setError('');
    try {
      const res = await fetch('/api/rewind-categories', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(preview.registered
          ? { action: 'labelGuest', password, year: preview.year, id: preview.video.id, label: name, previous: preview.category }
          : { action: 'addGuest', password, year, url, label: name }),
      });
      const data = await res.json();
      if (res.status === 401) return onUnauthorized(data.error);
      if (!res.ok) {
        if (res.status === 409) {
          setPreview(null);
          setRetry(n => n + 1);
        } else setError(data.error || '저장하지 못했어요. 다시 시도해 주세요.');
        return;
      }
      const { video, year: uploadedYear } = preview.registered ? preview : data;
      onSaved(video, uploadedYear, name);
      setSuccess(`${video.publishedAt.slice(0, 10)} · ${video.title}${name ? ' · ' + name : ''} — ${preview.registered ? '카테고리 저장 완료' : '캘린더 등록 완료'}`);
      setUrl('');
      setPreview(null);
      if (!keep) setCategory('');
      window.requestAnimationFrame(() => link.current?.focus());
    } catch {
      setError('저장 결과를 확인하지 못했어요. 연결을 확인하고 다시 시도해 주세요.');
    } finally {
      setSaving(false);
      setBusy(false);
    }
  }

  return (
    <form className={styles.guestBox} onSubmit={e => { e.preventDefault(); void save(); }}>
      <h2>게스트 출연 영상 등록</h2>
      <p>링크를 붙여넣으면 영상이 자동으로 표시돼요. 카테고리까지 한 번에 저장할 수 있어요.</p>
      <div className={styles.quickFields}>
        <label htmlFor="guest-link">유튜브 링크
          <input ref={link} id="guest-link" placeholder="다른 채널의 공개 영상 링크 붙여넣기" required maxLength={2048}
            value={url} disabled={busy} autoComplete="off" onChange={e => {
              setUrl(e.target.value); setPreview(null); setError(''); setSuccess('');
            }} />
        </label>
        <label htmlFor="guest-category">카테고리 (선택)
          <input id="guest-category" list="categories" placeholder="기존 카테고리 선택 또는 직접 입력"
            type="search" value={category} maxLength={40} disabled={busy} onChange={e => setCategory(e.target.value)} />
        </label>
        <button type="submit" className={styles.primary} disabled={busy || !canSave}>
          {saving ? '저장 중…' : checking ? '영상 확인 중…' : preview?.registered ? '카테고리 저장' : name ? '영상과 카테고리 등록' : '캘린더에 등록'}
        </button>
      </div>
      <label className={styles.keepCategory}>
        <input type="checkbox" checked={keep} disabled={busy} onChange={e => setKeep(e.target.checked)} />
        다음 영상에도 카테고리 유지
      </label>
      {preview && (
        <div className={styles.guestPreview}>
          <img src={preview.video.thumbnail} alt="" />
          <div>
            <p>{preview.video.publishedAt.slice(0, 10)} · {preview.video.guestChannel} · 조회수 {preview.video.views.toLocaleString('ko-KR')}회</p>
            <a href={'https://www.youtube.com/watch?v=' + preview.video.id} target="_blank" rel="noopener noreferrer">{preview.video.title} ↗</a>
            {preview.registered && <p>이미 등록된 영상이에요. 현재 카테고리 · {preview.category || '미지정'}</p>}
          </div>
        </div>
      )}
      {error && <div className={styles.row}>
        <p role="alert">{error}</p>
        {!preview && <button type="button" disabled={busy} onClick={() => { setError(''); setRetry(n => n + 1); }}>다시 확인</button>}
      </div>}
      <p role="status">{success}</p>
      <small>한국 시간 기준 업로드 날짜에 등록되며, 본채널 통계와 TOP 10에서는 제외돼요.</small>
    </form>
  );
}

export default function CategoryEditor({ years }: { years: number[] }) {
  const [year, setYear] = useState(years[0]);
  const [password, setPassword] = useState('');
  const [library, setLibrary] = useState<Library | null>(null);
  const [query, setQuery] = useState('');
  const [month, setMonth] = useState('');
  const [label, setLabel] = useState('');
  const [selected, setSelected] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [guestsOnly, setGuestsOnly] = useState(false);
  const [draft, setDraft] = useState<ThumbnailDraft | null>(null);
  const [notice, setNotice] = useState('');
  const loggedIn = !!library;
  useEffect(() => {
    if (!loggedIn || busy) return;
    function paste(e: ClipboardEvent) {
      const file = Array.from(e.clipboardData?.files ?? []).find(f => f.type.startsWith('image/'));
      if (!file) return;
      e.preventDefault();
      setNotice('');
      setDraft(current => ({ ...current, file }));
    }
    document.addEventListener('paste', paste);
    return () => document.removeEventListener('paste', paste);
  }, [loggedIn, busy]);

  const categories = library?.categories ?? {};
  const names = [...new Set(Object.values(categories).filter(name => name.length <= 40))].sort((a, b) => a.localeCompare(b, 'ko'));
  const results = (library?.videos ?? []).filter(v =>
    (!guestsOnly || v.guestChannel) && (!month || v.publishedAt.slice(5, 7) === month) &&
    [v.title, v.guestChannel ?? '', categories[v.id] ?? ''].some(text => text.toLowerCase().includes(query.trim().toLowerCase()))
  );
  const preview = library?.videos.find(v => selected.includes(v.id));
  const allChecked = results.length > 0 && results.every(v => selected.includes(v.id));

  const onUnauthorized = useCallback((error: string) => {
    setDraft(null); setNotice(''); setLibrary(null); setPassword(''); setSelected([]); setGuestsOnly(false); setMessage(error);
  }, []);

  function saveToLibrary(video: Video, uploadedYear: number, category: string) {
    if (video.manual) {
      setDraft(null);
      setNotice(video.publishedAt.slice(0, 10) + ' · ' + video.title + ' 저장 완료');
      if (uploadedYear !== year) setSelected(ids => ids.filter(id => id !== video.id));
    }
    setLibrary(current => {
      if (!current) return current;
      const videos = current.videos.filter(v => v.id !== video.id);
      if (uploadedYear === year) {
        videos.push(video);
        videos.sort((a, b) => Date.parse(a.publishedAt) - Date.parse(b.publishedAt));
      }
      const categories = { ...current.categories };
      if (category) categories[video.id] = category;
      else if (video.manual) delete categories[video.id];
      return { videos, categories };
    });
  }

  async function removeGuest(target: Video) {
    if (busy || !library) return;
    if (!window.confirm(target.manual ? '‘' + target.title + '’의 썸네일과 등록 정보를 삭제할까요?' : '‘' + target.title + '’의 게스트 등록과 카테고리를 삭제할까요? 유튜브 원본은 유지됩니다.')) return;
    setBusy(true);
    setMessage('');
    try {
      const res = await fetch(target.manual ? '/api/rewind-thumbnail' : '/api/rewind-categories', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: target.manual ? 'delete' : 'removeGuest', password, year, id: target.id }),
      });
      const data = await res.json();
      if (res.status === 401) return onUnauthorized(data.error);
      if (!res.ok) return setMessage(data.error || '다시 시도해 주세요.');
      const next = { ...categories };
      delete next[target.id];
      setLibrary({ videos: library.videos.filter(v => v.id !== target.id), categories: next });
      setSelected(ids => ids.filter(id => id !== target.id));
      if (draft?.target?.id === target.id) setDraft(null);
      setNotice('');
      setMessage('캘린더에서 삭제했어요.');
    } catch {
      setMessage('연결을 확인하고 다시 시도해 주세요.');
    } finally {
      setBusy(false);
    }
  }

  async function request(action: 'list' | 'assign' | 'remove', targetYear = year) {
    if (busy) return;
    const name = label.trim();
    if (action !== 'list') {
      if (!selected.length || (action === 'assign' && !name)) return;
      const replace = selected.filter(id => categories[id] && categories[id] !== name).length;
      if (action === 'remove' && !window.confirm(`선택한 영상 ${selected.length}편에서 카테고리만 해제할까요?`)) return;
      if (action === 'assign' && replace && !window.confirm(`${replace}편에 이미 다른 카테고리가 있어요. ‘${name}’으로 바꿀까요?`)) return;
    }
    setBusy(true);
    setMessage('');
    try {
      const res = await fetch('/api/rewind-categories', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, password, year: targetYear, ids: selected, label: name }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (res.status === 401) return onUnauthorized(data.error);
        setMessage(data.error || '다시 시도해 주세요.');
        return;
      }
      if (action === 'list') {
        const { videos, categories }: Library = data;
        videos.sort((a, b) => Date.parse(a.publishedAt) - Date.parse(b.publishedAt));
        setLibrary({ videos, categories });
        setYear(targetYear);
        setDraft(null); setNotice('');
        setGuestsOnly(false);
        setMonth('');
        setQuery('');
        setLabel('');
      } else if (library) {
        const next = { ...categories };
        for (const id of selected) {
          if (action === 'remove') delete next[id];
          else next[id] = name;
        }
        setLibrary({ ...library, categories: next });
        setMessage(action === 'remove' ? '카테고리를 해제했어요.' : `${selected.length}편에 ‘${name}’을 저장했어요.`);
      }
      setSelected([]);
    } catch {
      setMessage('연결을 확인하고 다시 시도해 주세요.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className={styles.page}>
      <div className={styles.wrap}>
        <header className={styles.row} style={{ flexWrap: 'wrap' }}>
          <a href={`/rewind/${year}`} target="_blank" rel="noopener noreferrer">← {year} 리와인드 보기</a>
          <a href="/admin/banner">홈 배너 관리 →</a>
          {library && <button disabled={busy} onClick={() => { onUnauthorized(''); }}>로그아웃</button>}
        </header>
        <h1>업로드 캘린더 관리</h1>
        <p>게스트 출연 영상을 등록하고 영상별로 썸네일 위에 표시할 카테고리를 설정할 수 있어요.</p>
        {!library ? (
          <form className={styles.login} onSubmit={e => { e.preventDefault(); request('list'); }}>
            <label htmlFor="admin-password">리와인드 관리자 비밀번호</label>
            <input id="admin-password" type="password" autoComplete="current-password" required value={password}
              disabled={busy} onChange={e => setPassword(e.target.value)} />
            <button className={styles.primary} disabled={busy}>{busy ? '불러오는 중…' : '로그인'}</button>
            <p role="status">{message}</p>
          </form>
        ) : (
          <>
          <div className={styles.entryModes}>
            <button type="button" aria-pressed={!draft} disabled={busy} onClick={() => { setDraft(null); setNotice(''); }}>유튜브 자동 등록</button>
            <button type="button" aria-pressed={!!draft} disabled={busy} onClick={() => { if (!draft) setDraft({}); setNotice(''); }}>썸네일 직접 등록</button>
            <small>이미지 복사 후 Ctrl+V로 바로 시작</small>
          </div>
          {notice && <p role="status" className={styles.saved}>{notice}</p>}
          <div hidden={!!draft}>
            <GuestForm key={year} year={year} password={password} busy={busy} setBusy={setBusy}
              onSaved={(video, uploadedYear, category) => { setNotice(''); saveToLibrary(video, uploadedYear, category); }}
              onUnauthorized={onUnauthorized} />
          </div>
          {draft && <ThumbnailForm key={draft.target?.id ?? 'new'} draft={draft} years={years} year={year}
            password={password} busy={busy} setBusy={setBusy} initialLabel={draft.target ? categories[draft.target.id] ?? '' : ''}
            onFile={file => setDraft({ ...draft, file })} onCancel={() => setDraft(null)}
            onSaved={saveToLibrary} onUnauthorized={onUnauthorized} />}
          <fieldset disabled={busy} className={styles.layout}>
            <aside className={styles.panel}>
              <div className={styles.row}>
                <strong>영상 {selected.length}편 선택</strong>
                <button disabled={!selected.length} onClick={() => setSelected([])}>선택 초기화</button>
              </div>
              <label htmlFor="saved-category">기존 카테고리</label>
              <select id="saved-category" disabled={!names.length} value={names.includes(label) ? label : ''}
                onChange={e => { setLabel(e.target.value); setMessage(''); }}>
                <option value="">{names.length ? '목록에서 선택 또는 직접 입력' : '등록된 카테고리가 없어요'}</option>
                {names.map(name => <option key={name} value={name}>{name}</option>)}
              </select>
              <label htmlFor="category">카테고리 이름</label>
              <input id="category" value={label} list="categories" maxLength={40} placeholder="예) 챌린저 도전기"
                onChange={e => { setLabel(e.target.value); setMessage(''); }} />
              <datalist id="categories">{names.map(n => <option key={n} value={n} />)}</datalist>
              {preview && <div className={styles.preview}>
                <strong>{label.trim() || categories[preview.id]}</strong>
                <img src={preview.thumbnail} alt="" />
                <span>{preview.title}</span>
              </div>}
              <button className={styles.primary} disabled={!selected.length || !label.trim()} onClick={() => request('assign')}>선택한 영상에 저장</button>
              <button disabled={!selected.some(id => categories[id])} onClick={() => request('remove')}>카테고리 해제</button>
              <p role="status">{busy ? '처리 중…' : message}</p>
            </aside>
            <section className={styles.list}>
              <div className={styles.filters}>
                <select aria-label="연도" value={year} onChange={e => {
                  if (!selected.length || window.confirm('연도를 바꾸면 현재 선택이 해제됩니다. 이동할까요?')) request('list', Number(e.target.value));
                }}>{years.map(y => <option value={y} key={y}>{y}년</option>)}</select>
                <select aria-label="월" value={month} onChange={e => setMonth(e.target.value)}>
                  <option value="">전체 월</option>
                  {Array.from({ length: 12 }, (_, i) => <option key={i} value={String(i + 1).padStart(2, '0')}>{i + 1}월</option>)}
                </select>
                <input type="search" aria-label="제목, 채널명, 카테고리 검색" placeholder="제목, 채널명, 카테고리 검색" value={query} onChange={e => setQuery(e.target.value)} />
              </div>
              <label className={styles.guestFilter}>
                <input type="checkbox" checked={guestsOnly} onChange={e => setGuestsOnly(e.target.checked)} />
                게스트 출연만 보기 ({library.videos.filter(v => v.guestChannel).length}편)
              </label>
              <label className={styles.check}>
                <input type="checkbox" checked={allChecked} disabled={!results.length} onChange={() => {
                  const ids = results.map(v => v.id);
                  setSelected(allChecked ? selected.filter(id => !ids.includes(id)) : [...new Set([...selected, ...ids])]);
                  setMessage('');
                }} /> 검색 결과 {results.length}편 전체 선택
                <small>오래된 순</small>
              </label>
              {!results.length && <p>검색 결과가 없어요.</p>}
              {results.map(v => (
                <div className={styles.item} key={v.id}>
                  <label>
                    <input type="checkbox" checked={selected.includes(v.id)} onChange={e => {
                      setSelected(e.target.checked ? [...selected, v.id] : selected.filter(id => id !== v.id));
                      setMessage('');
                    }} />
                    <img src={v.thumbnail} alt="" loading="lazy" />
                    <span>{v.manual && <small><b>직접 등록</b> {v.link ? '링크 있음' : '링크 없음'}</small>}{v.guestChannel && <small><b>게스트 출연</b> {v.guestChannel}</small>}<small>{v.publishedAt.slice(0, 10)} {categories[v.id] && <b>{categories[v.id]}</b>}</small>{v.title}</span>
                  </label>
                  {v.manual && <button type="button" className={styles.editManual} onClick={() => {
                    setNotice(''); setDraft({ target: v });
                  }} aria-label={v.title + ' 썸네일과 링크 수정'}>수정</button>}
                  {(v.guestChannel || v.manual) && <button type="button" className={styles.deleteGuest} onClick={() => removeGuest(v)}
                    aria-label={v.title + ' 등록 삭제'}>등록 삭제</button>}
                  {(!v.manual || v.link) && <a href={v.manual ? v.link : `https://www.youtube.com/watch?v=${v.id}`} target="_blank" rel="noopener noreferrer"
                    aria-label={`${v.title} ${v.manual ? '링크 열기' : '유튜브에서 보기'} (새 탭)`} title="새 탭에서 보기">
                    <span>{v.manual ? '링크 열기' : '영상 보기'}</span>
                    <svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M14 4h6v6M20 4 10 14M10 5H5a1 1 0 0 0-1 1v13a1 1 0 0 0 1 1h13a1 1 0 0 0 1-1v-5" />
                    </svg>
                  </a>}
                </div>
              ))}
            </section>
          </fieldset>
          </>
        )}
      </div>
    </main>
  );
}
