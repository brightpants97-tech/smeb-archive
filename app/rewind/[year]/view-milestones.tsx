'use client';

import { useEffect, useRef, type CSSProperties } from 'react';
import styles from './milestones.module.css';

// Highest threshold first. Badge paths use a 24×24 viewBox.
const tiers = [
  { at: 100, color: '#ffb51e', light: '#fff2a4', accent: '#ff763c', ink: '#4c2700',
    icon: 'M2 6l5 4 5-8 5 8 5-4-2 12H4zM5 19h14v3H5z' },
  { at: 90, color: '#63dfff', light: '#e9fbff', accent: '#9399ff', ink: '#122f5b',
    icon: 'M6 3h12l5 7-11 12L1 10zm1 2-3 4h5zm10 0-2 4h5zm-5 12 2-6h-4z' },
  { at: 80, color: '#ff855e', light: '#ffdf88', accent: '#ff392c', ink: '#541600',
    icon: 'M12 1c6 5 2 9 5 10 1-1 2-3 2-4 7 11-1 16-7 16C2 23 1 13 6 8c0 2 1 3 2 4-1-5 4-7 4-11zm0 12c-2 3-5 7 0 8 5-1 3-5 0-8z' },
  { at: 70, color: '#ff89bf', light: '#ffe2f7', accent: '#ff4779', ink: '#640d36',
    icon: 'M12 21 3 12C-3 4 7-1 12 6 17-1 27 4 21 12z' },
  { at: 60, color: '#b296ff', light: '#f3e1ff', accent: '#965cff', ink: '#381364',
    icon: 'M14 1 3 14h8l-1 9 11-14h-8z' },
  { at: 50, color: '#ffbb52', light: '#fff4b5', accent: '#ff8260', ink: '#592d00',
    icon: 'M5 2h14v2h4v3q0 6-6 7l-4 3v3h5v2H6v-2h5v-3l-4-3Q1 13 1 7V4h4zm0 4H3q0 4 3 5zm14 0-1 5q3-1 3-5z' },
  { at: 40, color: '#77b4ff', light: '#dbf4ff', accent: '#4990ff', ink: '#102f65',
    icon: 'm12 1 3.3 7 7.7 1-5.6 5.4 1.4 7.6-6.8-3.6L5.2 22l1.4-7.6L1 9l7.7-1z' },
  { at: 30, color: '#54dfbc', light: '#d6ffee', accent: '#00c797', ink: '#064734',
    icon: 'M9 3Q10 12 18 13Q10 14 9 23Q8 14 0 13Q8 12 9 3ZM19 0Q20 4 24 5Q20 6 19 10Q18 6 14 5Q18 4 19 0Z' },
] as const;

export function getMilestone(views: number) {
  return tiers.find(tier => views >= tier.at * 10_000);
}
type Tier = typeof tiers[number];

export function MilestoneBadge({ tier }: { tier: Tier }) {
  return (
    <span className={styles.badge} data-level={tier.at} style={{
      '--color': tier.color, '--light': tier.light, '--ink': tier.ink,
    } as CSSProperties}>
      <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path fillRule="evenodd" d={tier.icon} />
      </svg>
      {tier.at}만 회 돌파!
    </span>
  );
}

const circle = Math.PI * 2;
const random = (min: number, max: number) => min + Math.random() * (max - min);

function playCelebration(ctx: CanvasRenderingContext2D, tier: Tier) {
  const { canvas } = ctx;
  const { at, color, accent, light } = tier;
  const palette = [color, light, accent, '#fff', color];
  // Draw in thumbnail coordinates, with time-based motion independent of refresh rate.
  const w = 720, h = 405;
  const scale = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = w * scale;
  canvas.height = h * scale;
  ctx.scale(scale, scale);
  const star = new Path2D('M0 -1 Q.1 -.12 .9 0 Q.1 .12 0 1 Q-.1 .12 -.9 0 Q-.1 -.12 0 -1');
  const gem = new Path2D('M0 -1 L.66 0 0 1 -.66 0Z');
  const heart = new Path2D('M0 1 C-2 -.5 -.5 -1.6 0 -.6 C.5 -1.6 2 -.5 0 1');
  const particles: ((seconds: number) => void)[] = [];

  function scatter(kind: 'sparkle' | 'shower' | 'confetti' | 'comet' | 'ember', count: number, delay = 0) {
    for (let i = 0; i < count; i++) {
      const side = i % 2 ? -1 : 1;
      const edge = side === 1 ? 0 : w;
      const start = delay + random(0, kind === 'confetti' ? .35 : .8);
      const life = random(.8, 1.35);
      const size = random(5, 12);
      const x = random(12, 218), y = random(22, 370);
      const speed = random(.7, 1.12);
      const tint = palette[i % palette.length];
      particles.push(time => {
        const t = (time - start) / life;
        if (t < 0 || t >= 1) return;
        const fade = Math.sin(Math.PI * t);
        ctx.save();
        ctx.globalAlpha = Math.min(1, fade * 2);
        ctx.fillStyle = tint;
        if (kind === 'confetti') {
          ctx.translate(edge + side * (x + 95) * t, h - 1350 * speed * t * (1 - t));
          ctx.rotate(t * size + i);
          ctx.fillRect(-4, -7, 8 * Math.cos(t * 16), 14);
        } else if (kind === 'comet') {
          ctx.translate(edge + side * (x + 180 * t), y - 130 + 340 * t);
          ctx.rotate(-side * .49);
          const tail = ctx.createLinearGradient(0, -90, 0, 0);
          tail.addColorStop(0, tint + '00');
          tail.addColorStop(1, tint);
          ctx.fillStyle = tail;
          ctx.fillRect(-1.5, -90, 3, 90);
          ctx.fillStyle = '#fff';
          ctx.scale(size, size);
          ctx.fill(star);
        } else {
          const top = kind === 'ember' ? h - y * t : kind === 'shower' ? (y + 120) * t : y - 45 * t;
          ctx.translate(edge + side * (x + 13 * Math.sin(i + t * 5)), top);
          ctx.shadowColor = accent;
          ctx.shadowBlur = 8;
          ctx.rotate(kind === 'ember' ? 0 : t * 2);
          ctx.scale(size * fade * (kind === 'ember' ? .35 : 1), size * fade);
          ctx.fill(kind === 'ember' ? gem : star);
        }
        ctx.restore();
      });
    }
  }

  function firework(x: number, y: number, start: number, radius: number) {
    const count = at === 70 ? 18 : 32;
    for (let i = 0; i < count; i++) {
      const angle = circle * i / count;
      const distance = radius * (i % 2 ? .65 : 1) * random(.9, 1.1);
      const dx = Math.cos(angle) * distance, dy = Math.sin(angle) * distance;
      const tint = palette[i % palette.length];
      particles.push(time => {
        const t = (time - start) / 1.1;
        if (t < 0 || t >= 1) return;
        const reach = 1 - (1 - t) ** 3;
        const tail = Math.min(reach, .26 * (1 - t) ** 2);
        ctx.save();
        ctx.globalAlpha = 1 - t * t;
        ctx.translate(x + dx * reach, y + dy * reach + 105 * t * t);
        ctx.strokeStyle = tint;
        ctx.lineWidth = 2.4 * (1 - t);
        ctx.beginPath();
        ctx.moveTo(-dx * tail, -dy * tail - 8 * t);
        ctx.lineTo(0, 0);
        ctx.stroke();
        ctx.fillStyle = tint;
        const size = (at === 70 ? 9 : 7) * (1 - t);
        ctx.scale(size, size);
        ctx.fill(at === 70 ? heart : at === 90 ? gem : star);
        ctx.restore();
      });
    }
  }

  switch (at) {
    case 30: scatter('sparkle', 24); break;
    case 40: scatter('shower', 38); break;
    case 50: scatter('confetti', 50); break;
    case 60: scatter('comet', 26); scatter('sparkle', 20, .2); break;
    case 70: firework(126, 140, 0, 118); firework(590, 185, .35, 124); scatter('sparkle', 22, .3); break;
    case 80: scatter('ember', 64); firework(128, 215, .32, 135); firework(603, 162, .55, 130); break;
    case 90: firework(140, 146, 0, 138); firework(580, 146, .22, 138); scatter('shower', 54, .35); break;
    case 100:
      scatter('confetti', 70);
      firework(135, 142, .16, 135); firework(585, 142, .35, 135);
      firework(215, 215, .82, 165); firework(505, 215, .98, 165);
      scatter('sparkle', 36, .62);
      break;
  }

  let frame = 0;
  const start = performance.now() + 180;
  const draw = (now: number) => {
    const time = (now - start) / 1000;
    ctx.clearRect(0, 0, w, h);
    if (time > (at === 100 ? 2.8 : at >= 60 ? 2.55 : 2.15)) return;
    if (time >= 0) for (const paint of particles) paint(time);
    frame = requestAnimationFrame(draw);
  };
  frame = requestAnimationFrame(draw);
  return () => cancelAnimationFrame(frame);
}

export function ViewCelebration({ tier }: { tier: Tier }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const ctx = ref.current?.getContext('2d');
    if (ctx) return playCelebration(ctx, tier);
  }, [tier]);
  return <canvas ref={ref} className={styles.burst} aria-hidden="true" style={{ color: tier.color }} />;
}
