'use client';
import Link from 'next/link';

export default function AppsClient() {
  return (
    <main style={{
      minHeight: '100vh',
      background: 'var(--bg, #0b0b0b)',
      padding: 'clamp(48px,8vw,80px) clamp(1.5rem,6vw,6rem)',
      fontFamily: 'system-ui,-apple-system,sans-serif',
    }}>
      <div style={{ maxWidth: '680px', margin: '0 auto' }}>

        {/* 홈 버튼 */}
        <div style={{ marginBottom: '32px' }}>
          <Link href="/" style={{
            display: 'inline-flex', alignItems: 'center', gap: '6px',
            fontSize: '0.8rem', color: 'rgba(255,255,255,0.45)',
            textDecoration: 'none', padding: '6px 12px',
            border: '1px solid rgba(255,255,255,0.1)',
            borderRadius: '100px',
            transition: 'color 0.15s, border-color 0.15s',
          }}
          onMouseEnter={e => { const el = e.currentTarget as HTMLElement; el.style.color = '#fff'; el.style.borderColor = 'rgba(255,255,255,0.25)'; }}
          onMouseLeave={e => { const el = e.currentTarget as HTMLElement; el.style.color = 'rgba(255,255,255,0.45)'; el.style.borderColor = 'rgba(255,255,255,0.1)'; }}
          >
            ← 홈으로
          </Link>
        </div>

        {/* 헤더 */}
        <div style={{ marginBottom: '40px' }}>
          <p style={{ fontSize: '0.72rem', fontWeight: 700, letterSpacing: '0.14em', color: '#EB701A', marginBottom: '8px' }}>
            TOOLS
          </p>
          <h1 style={{ fontSize: 'clamp(1.8rem,4vw,2.8rem)', fontWeight: 900, letterSpacing: '-0.04em', color: '#fff', margin: 0, lineHeight: 1.1 }}>
            도구
          </h1>
          <p style={{ fontSize: '0.88rem', color: 'rgba(255,255,255,0.4)', marginTop: '10px' }}>
            현재 등록된 도구가 없습니다.
          </p>
        </div>

      </div>
    </main>
  );
}
