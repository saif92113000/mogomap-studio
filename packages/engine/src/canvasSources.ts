import type { Source, TestPatternType } from './types.js';
import { getNextNewYearTimestamp } from './defaults.js';

/** Draw crisp calibration & XGIMI MoGo 4 Laser focus test patterns */
export function drawTestPattern(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  pattern: TestPatternType,
): void {
  ctx.save();
  ctx.fillStyle = '#07080a';
  ctx.fillRect(0, 0, w, h);

  if (pattern === 'calibration-markers') {
    ctx.fillStyle = '#050608';
    ctx.fillRect(0, 0, w, h);
    // Subtle reference boundary
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = Math.max(2, w / 640);
    ctx.strokeRect(w * 0.12, h * 0.14, w * 0.76, h * 0.72);
    const markers = [
      { x: 0.12, y: 0.14, label: '1 · TL', col: '#ffd25a' },
      { x: 0.88, y: 0.14, label: '2 · TR', col: '#22d3ee' },
      { x: 0.88, y: 0.86, label: '3 · BR', col: '#10b981' },
      { x: 0.12, y: 0.86, label: '4 · BL', col: '#ff2e93' },
    ];
    const r = Math.min(w, h) * 0.055;
    for (const m of markers) {
      const mx = m.x * w;
      const my = m.y * h;
      ctx.beginPath();
      ctx.arc(mx, my, r, 0, Math.PI * 2);
      ctx.fillStyle = m.col;
      ctx.fill();
      ctx.beginPath();
      ctx.arc(mx, my, r * 0.48, 0, Math.PI * 2);
      ctx.fillStyle = '#050608';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(mx, my, r * 0.16, 0, Math.PI * 2);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = `700 ${Math.round(r * 0.46)}px Inter, sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText(m.label, mx, my + r * 1.55);
    }
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.font = `600 ${Math.round(Math.min(w, h) * 0.032)}px Inter, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText('MOGOMAP CAMERA CALIBRATION · SNAP PHOTO FROM IPHONE', w * 0.5, h * 0.5);
    ctx.restore();
    return;
  }

  if (pattern === 'white-field') {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
    return;
  }

  if (pattern === 'checkerboard') {
    const cols = 16;
    const rows = 9;
    const cw = w / cols;
    const ch = h / rows;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        ctx.fillStyle = (r + c) % 2 === 0 ? '#f4f4f5' : '#09090b';
        ctx.fillRect(c * cw, r * ch, cw + 0.5, ch + 0.5);
      }
    }
    ctx.restore();
    return;
  }

  if (pattern === 'color-bars') {
    const bars = ['#e5e7eb', '#facc15', '#22d3ee', '#22c55e', '#d946ef', '#ef4444', '#2563eb'];
    const bw = w / bars.length;
    bars.forEach((col, i) => {
      ctx.fillStyle = col;
      ctx.fillRect(i * bw, 0, bw + 1, h * 0.72);
    });
    const bottom = ['#000000', '#18181b', '#3f3f46', '#71717a', '#a1a1aa', '#d4d4d8', '#ffffff'];
    bottom.forEach((col, i) => {
      ctx.fillStyle = col;
      ctx.fillRect(i * bw, h * 0.72, bw + 1, h * 0.28);
    });
    ctx.restore();
    return;
  }

  if (pattern === 'crosshair') {
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 1;
    const step = w / 16;
    for (let x = step; x < w; x += step) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let y = step; y < h; y += step) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
    ctx.strokeStyle = '#ff6b2b';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(w / 2, 0);
    ctx.lineTo(w / 2, h);
    ctx.moveTo(0, h / 2);
    ctx.lineTo(w, h / 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, Math.min(w, h) * 0.22, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
    return;
  }

  // Default: 'alignment-grid' or 'mogo4-focus'
  const cols = 16;
  const rows = 9;
  const cw = w / cols;
  const ch = h / rows;

  ctx.strokeStyle = 'rgba(255,255,255,0.28)';
  ctx.lineWidth = Math.max(1, w / 960);
  for (let i = 0; i <= cols; i++) {
    ctx.beginPath();
    ctx.moveTo(i * cw, 0);
    ctx.lineTo(i * cw, h);
    ctx.stroke();
  }
  for (let j = 0; j <= rows; j++) {
    ctx.beginPath();
    ctx.moveTo(0, j * ch);
    ctx.lineTo(w, j * ch);
    ctx.stroke();
  }

  // Diagonals
  ctx.strokeStyle = 'rgba(34,211,238,0.45)';
  ctx.lineWidth = Math.max(1.5, w / 720);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(w, h);
  ctx.moveTo(w, 0);
  ctx.lineTo(0, h);
  ctx.stroke();

  // Outer crisp border + safe area
  ctx.strokeStyle = '#ff6b2b';
  ctx.lineWidth = Math.max(4, w / 280);
  ctx.strokeRect(2, 2, w - 4, h - 4);

  ctx.strokeStyle = 'rgba(255,255,255,0.6)';
  ctx.setLineDash([12, 8]);
  ctx.lineWidth = Math.max(2, w / 640);
  ctx.strokeRect(w * 0.05, h * 0.05, w * 0.9, h * 0.9);
  ctx.setLineDash([]);

  // Center & 4 corner focus rings
  const ringPts: [number, number, number][] = [
    [w / 2, h / 2, Math.min(w, h) * 0.25],
    [w * 0.12, h * 0.16, Math.min(w, h) * 0.09],
    [w * 0.88, h * 0.16, Math.min(w, h) * 0.09],
    [w * 0.12, h * 0.84, Math.min(w, h) * 0.09],
    [w * 0.88, h * 0.84, Math.min(w, h) * 0.09],
  ];
  ringPts.forEach(([cx, cy, rad], idx) => {
    ctx.strokeStyle = idx === 0 ? '#ffffff' : '#22d3ee';
    ctx.lineWidth = Math.max(2, w / 520);
    ctx.beginPath();
    ctx.arc(cx, cy, rad, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy, rad * 0.65, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy, rad * 0.3, 0, Math.PI * 2);
    ctx.stroke();
    // Sharp micro focus tick
    ctx.fillStyle = '#ff6b2b';
    ctx.beginPath();
    ctx.arc(cx, cy, Math.max(4, w / 220), 0, Math.PI * 2);
    ctx.fill();
  });

  // Label badge
  if (pattern === 'mogo4-focus') {
    const bw = w * 0.42;
    const bh = h * 0.14;
    ctx.fillStyle = 'rgba(13,14,16,0.92)';
    ctx.fillRect((w - bw) / 2, (h - bh) / 2, bw, bh);
    ctx.strokeStyle = '#ff6b2b';
    ctx.lineWidth = 3;
    ctx.strokeRect((w - bw) / 2, (h - bh) / 2, bw, bh);

    ctx.fillStyle = '#ffffff';
    ctx.font = `700 ${Math.round(h * 0.045)}px Inter, system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('XGIMI MoGo 4 Laser · 1920×1080', w / 2, h / 2 - bh * 0.16);
    ctx.fillStyle = '#ff8a4c';
    ctx.font = `500 ${Math.round(h * 0.025)}px "JetBrains Mono", monospace`;
    ctx.fillText('AUTO KEYSTONE OFF · FOCUS LOCK · GAME MODE ON', w / 2, h / 2 + bh * 0.22);
  }
  ctx.restore();
}

/** Draw live New Year's Eve 2027 countdown + celebratory confetti burst when hitting 00:00:00 */
export function drawCountdownSource(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  source: Source,
  nowMs: number,
  timeSec: number,
): void {
  const colorA = source.color ?? '#ffd25a';
  const colorB = source.colorB ?? '#ff6b2b';

  const targetMs =
    source.countdownTestEndAt && source.countdownTestEndAt > 0
      ? source.countdownTestEndAt
      : source.countdownTarget && source.countdownTarget !== 'nye-next'
        ? Date.parse(source.countdownTarget) || getNextNewYearTimestamp()
        : getNextNewYearTimestamp();

  const remaining = targetMs - nowMs;
  ctx.save();

  // Deep matte obsidian with subtle radial halo
  const bgGrad = ctx.createRadialGradient(w / 2, h / 2, h * 0.06, w / 2, h / 2, Math.max(w, h) * 0.72);
  bgGrad.addColorStop(0, 'rgba(38, 22, 12, 0.96)');
  bgGrad.addColorStop(1, '#040406');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, w, h);

  // Subtle decorative framing corner brackets
  const pad = Math.min(w, h) * 0.055;
  const arm = Math.min(w, h) * 0.08;
  ctx.strokeStyle = colorA;
  ctx.globalAlpha = 0.65;
  ctx.lineWidth = Math.max(3, w / 260);
  const corners: [number, number, number, number][] = [
    [pad, pad, 1, 1],
    [w - pad, pad, -1, 1],
    [w - pad, h - pad, -1, -1],
    [pad, h - pad, 1, -1],
  ];
  for (const [cx, cy, dx, dy] of corners) {
    ctx.beginPath();
    ctx.moveTo(cx, cy + dy * arm);
    ctx.lineTo(cx, cy);
    ctx.lineTo(cx + dx * arm, cy);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  if (remaining <= 0) {
    // Celebratory Midnight Burst!
    const elapsed = Math.abs(remaining) / 1000;
    const pulse = 1 + Math.sin(timeSec * 6.5) * 0.04;

    // Animated golden confetti streaks
    for (let i = 0; i < 64; i++) {
      const seed = (i * 137.5) % 360;
      const x = ((i * 73.1 + Math.sin(timeSec * 1.6 + i) * 35 + w * 2) % w);
      const y = ((i * 41.7 + timeSec * (90 + (i % 7) * 28)) % h);
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(seed * 0.017 + timeSec * (i % 2 === 0 ? 2.4 : -2.4));
      ctx.fillStyle = i % 3 === 0 ? colorA : i % 3 === 1 ? colorB : '#38bdf8';
      ctx.globalAlpha = 0.82;
      ctx.fillRect(-8, -3, 16, 6);
      ctx.restore();
    }

    ctx.save();
    ctx.translate(w / 2, h * 0.44);
    ctx.scale(pulse, pulse);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = colorA;
    ctx.shadowBlur = Math.round(h * 0.08);
    ctx.fillStyle = '#fff9ec';
    const msg = (source.countdownCelebrationText || 'HAPPY NEW YEAR 2027').toUpperCase();
    const fontSize = Math.min(h * 0.145, (w * 0.86) / Math.max(msg.length * 0.58, 1));
    ctx.font = `800 ${Math.round(fontSize)}px Inter, system-ui, sans-serif`;
    ctx.fillText(msg, 0, 0);
    ctx.restore();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = colorA;
    ctx.font = `700 ${Math.round(h * 0.22)}px "JetBrains Mono", Inter, monospace`;
    ctx.shadowColor = colorB;
    ctx.shadowBlur = 24;
    const yr = source.countdownTestEndAt
      ? new Date(nowMs).getMonth() === 11
        ? new Date(nowMs).getFullYear() + 1
        : new Date(nowMs).getFullYear()
      : new Date(targetMs).getFullYear();
    ctx.fillText(String(yr), w / 2, h * 0.72);
    ctx.shadowBlur = 0;

    if (source.countdownTestEndAt && elapsed > 0) {
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      ctx.font = `600 ${Math.round(h * 0.03)}px "JetBrains Mono", monospace`;
      ctx.fillText('REHEARSAL DROP COMPLETE', w / 2, h * 0.90);
    }
    ctx.restore();
    return;
  }

  // Normal live countdown display
  const totalSec = Math.ceil(remaining / 1000);
  const days = Math.floor(totalSec / 86400);
  const hrs = Math.floor((totalSec % 86400) / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  const isFinalTen = totalSec <= 10;

  // Subtitle header
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = colorA;
  ctx.font = `600 ${Math.round(h * 0.048)}px Inter, system-ui, sans-serif`;
  const sub = source.countdownTestEndAt
    ? 'REHEARSAL COUNTDOWN'
    : source.subtitle || `COUNTDOWN TO ${new Date(targetMs).getFullYear()}`;
  ctx.fillText(sub.toUpperCase(), w / 2, h * 0.2);

  // Subtle ticking ring for final 60s
  const secProgress = (remaining % 60000) / 60000;
  const ringR = Math.min(w, h) * 0.36;
  ctx.strokeStyle = 'rgba(255,255,255,0.08)';
  ctx.lineWidth = Math.max(4, w / 240);
  ctx.beginPath();
  ctx.arc(w / 2, h * 0.54, ringR, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = isFinalTen ? colorB : colorA;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(w / 2, h * 0.54, ringR, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (1 - secProgress));
  ctx.stroke();

  if (isFinalTen) {
    const frac = (remaining % 1000) / 1000;
    const pop = 1 + Math.pow(frac, 2.2) * 0.28;
    ctx.save();
    ctx.translate(w / 2, h * 0.55);
    ctx.scale(pop, pop);
    ctx.fillStyle = '#fff9ec';
    ctx.shadowColor = colorB;
    ctx.shadowBlur = 40;
    ctx.font = `800 ${Math.round(h * 0.42)}px "JetBrains Mono", Inter, monospace`;
    ctx.fillText(String(secs), 0, 0);
    ctx.restore();
  } else {
    const clockStr =
      days > 0
        ? `${days}d ${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
        : `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
    const size = Math.min(h * 0.24, (w * 0.84) / Math.max(clockStr.length * 0.62, 1));
    ctx.fillStyle = '#fff8ee';
    ctx.shadowColor = colorA;
    ctx.shadowBlur = 24;
    ctx.font = `700 ${Math.round(size)}px "JetBrains Mono", Inter, monospace`;
    ctx.fillText(clockStr, w / 2, h * 0.54);
    ctx.shadowBlur = 0;

    ctx.fillStyle = 'rgba(255,255,255,0.52)';
    ctx.font = `600 ${Math.round(h * 0.036)}px "JetBrains Mono", monospace`;
    ctx.fillText(days > 0 ? 'DAYS  ·  HRS  ·  MIN  ·  SEC' : 'HRS  ·  MIN  ·  SEC', w / 2, h * 0.72);
  }

  ctx.restore();
}

/** Draw custom typography banner (supports transparent overlay or dark glowing card) */
export function drawTextSource(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  source: Source,
  timeSec: number,
): void {
  const colorA = source.color ?? '#ffd25a';
  const colorB = source.colorB ?? '#ff6b2b';
  const title = (source.text ?? 'HAPPY 2027').trim() || 'MOGOMAP';
  const sub = source.subtitle ?? '';
  const glow = source.textGlow !== false;

  ctx.save();
  ctx.clearRect(0, 0, w, h);
  if (!source.textBgTransparent) {
    const bg = ctx.createRadialGradient(w / 2, h / 2, h * 0.05, w / 2, h / 2, Math.max(w, h) * 0.75);
    bg.addColorStop(0, '#18110c');
    bg.addColorStop(1, '#050507');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
  }

  const fontFamily =
    source.fontStyle === 'mono'
      ? '"JetBrains Mono", monospace'
      : source.fontStyle === 'serif'
        ? 'Georgia, serif'
        : 'Inter, system-ui, sans-serif';

  const breath = 1 + Math.sin(timeSec * 1.4) * 0.015;
  ctx.translate(w / 2, h / 2);
  ctx.scale(breath, breath);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const maxChars = Math.max(...title.split('\n').map((l) => l.length), 1);
  const lines = title.split('\n');
  const fontSize = Math.min(h * (lines.length > 1 ? 0.18 : 0.22), (w * 0.86) / (maxChars * 0.6));

  if (glow) {
    ctx.shadowColor = colorB;
    ctx.shadowBlur = Math.round(h * 0.06);
  }

  const grad = ctx.createLinearGradient(-w * 0.35, -fontSize, w * 0.35, fontSize);
  grad.addColorStop(0, colorA);
  grad.addColorStop(1, colorB);
  ctx.fillStyle = grad;
  ctx.font = `800 ${Math.round(fontSize)}px ${fontFamily}`;

  const lineH = fontSize * 1.12;
  const startY = sub ? -lineH * 0.25 : 0;
  lines.forEach((line, idx) => {
    const y = startY + (idx - (lines.length - 1) / 2) * lineH;
    ctx.fillText(line, 0, y);
  });

  if (sub) {
    ctx.shadowBlur = 0;
    ctx.fillStyle = 'rgba(255,255,255,0.78)';
    ctx.font = `600 ${Math.round(Math.min(h * 0.055, (w * 0.82) / Math.max(sub.length * 0.6, 1)))}px "JetBrains Mono", monospace`;
    ctx.fillText(sub.toUpperCase(), 0, startY + (lines.length * lineH) * 0.52 + h * 0.04);
  }

  ctx.restore();
}

/**
 * Draw glowing freestyle finger/mouse laser paint strokes on a transparent-ready canvas.
 * Uses quadratic midpoint curves for silky smooth handwriting and object outlines!
 */
export function drawDoodleSource(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  source: Source,
): void {
  ctx.save();
  ctx.clearRect(0, 0, w, h);
  const strokes = source.doodleStrokes ?? [];
  if (strokes.length === 0) {
    ctx.restore();
    return;
  }

  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const dim = Math.min(w, h);

  for (const stroke of strokes) {
    if (!stroke.points || stroke.points.length === 0) continue;
    const lw = Math.max(2, stroke.width * dim);
    const drawPath = () => {
      ctx.beginPath();
      const pts = stroke.points;
      if (pts.length === 1) {
        ctx.arc(pts[0].x * w, pts[0].y * h, lw * 0.5, 0, Math.PI * 2);
        return true;
      }
      ctx.moveTo(pts[0].x * w, pts[0].y * h);
      for (let i = 1; i < pts.length - 1; i++) {
        const mx = ((pts[i].x + pts[i + 1].x) * 0.5) * w;
        const my = ((pts[i].y + pts[i + 1].y) * 0.5) * h;
        ctx.quadraticCurveTo(pts[i].x * w, pts[i].y * h, mx, my);
      }
      const last = pts[pts.length - 1];
      ctx.lineTo(last.x * w, last.y * h);
      return false;
    };

    // Outer laser neon bloom pass
    if (stroke.glow) {
      ctx.save();
      ctx.strokeStyle = stroke.color;
      ctx.fillStyle = stroke.color;
      ctx.shadowColor = stroke.color;
      ctx.shadowBlur = lw * 2.2;
      ctx.lineWidth = lw * 1.15;
      const isDot = drawPath();
      if (isDot) ctx.fill();
      else ctx.stroke();
      ctx.restore();
    }

    // Crisp bright laser core pass
    ctx.save();
    ctx.strokeStyle = stroke.glow ? '#fffdf8' : stroke.color;
    ctx.fillStyle = stroke.glow ? '#fffdf8' : stroke.color;
    ctx.lineWidth = stroke.glow ? Math.max(1.5, lw * 0.42) : lw;
    const isDot = drawPath();
    if (isDot) ctx.fill();
    else ctx.stroke();
    ctx.restore();
  }

  ctx.restore();
}

