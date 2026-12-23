'use client';

import { useState } from 'react';
import type { Video } from '@/app/lib/rewind-videos';
import styles from './editor.module.css';

type Library = { videos: Video[]; categories: Record<string, string> };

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
  const categories = library?.categories ?? {};
  const names = [...new Set(Object.values(categories))].sort((a, b) => a.localeCompare(b, 'ko'));
  const results = (library?.videos ?? []).filter(v =>
    (!month || v.publishedAt.slice(5, 7) === month) &&
    [v.title, categories[v.id] ?? ''].some(text => text.toLowerCase().includes(query.trim().toLowerCase()))
  );
  const preview = library?.videos.find(v => selected.includes(v.id));
  const allChecked = results.length > 0 && results.every(v => selected.includes(v.id));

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
        if (res.status === 401) { setLibrary(null); setPassword(''); }
        setMessage(data.error || '다시 시도해 주세요.');
        return;
      }
      if (action === 'list') {
        const { videos, categories }: Library = data;
        videos.sort((a, b) => Date.parse(a.publishedAt) - Date.parse(b.publishedAt));
        setLibrary({ videos, categories });
        setYear(targetYear);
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
          {library && <button disabled={busy} onClick={() => { setLibrary(null); setPassword(''); setSelected([]); setMessage(''); }}>로그아웃</button>}
        </header>
        <h1>업로드 캘린더 카테고리</h1>
        <p>선택한 영상의 큰 썸네일 위에 표시됩니다. 원래 영상 제목은 그대로 유지돼요.</p>
        {!library ? (
          <form className={styles.login} onSubmit={e => { e.preventDefault(); request('list'); }}>
            <label htmlFor="admin-password">리와인드 관리자 비밀번호</label>
            <input id="admin-password" type="password" autoComplete="current-password" required value={password}
              disabled={busy} onChange={e => setPassword(e.target.value)} />
            <button className={styles.primary} disabled={busy}>{busy ? '불러오는 중…' : '로그인'}</button>
            <p role="status">{message}</p>
          </form>
        ) : (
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
                <input type="search" aria-label="영상 제목 또는 카테고리 검색" placeholder="영상 제목 또는 카테고리 검색" value={query} onChange={e => setQuery(e.target.value)} />
              </div>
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
                    <span><small>{v.publishedAt.slice(0, 10)} {categories[v.id] && <b>{categories[v.id]}</b>}</small>{v.title}</span>
                  </label>
                  <a href={`https://www.youtube.com/watch?v=${v.id}`} target="_blank" rel="noopener noreferrer"
                    aria-label={`${v.title} 유튜브에서 보기 (새 탭)`} title="유튜브에서 보기 (새 탭)">
                    <span>영상 보기</span>
                    <svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M14 4h6v6M20 4 10 14M10 5H5a1 1 0 0 0-1 1v13a1 1 0 0 0 1 1h13a1 1 0 0 0 1-1v-5" />
                    </svg>
                  </a>
                </div>
              ))}
            </section>
          </fieldset>
        )}
      </div>
    </main>
  );
}
