// Процедурная текстура пола: одна и та же функция рисует текстуру и в игре,
// и в редакторе (editor/src), поэтому превью совпадает с тем, что будет на арене.
//
// Используем только простые операции canvas 2D (fillRect, линии, дуги),
// чтобы это работало и в WebView, и в тестовых заглушках.

import { DEFAULT_TEXTURE, PATTERNS } from './templates.js';

const clamp01 = (v) => {
  const n = Number(v);
  if (!Number.isFinite(n)) return 0;
  return n < 0 ? 0 : n > 1 ? 1 : n;
};

const hexToRgb = (hex) => {
  const value = /^#[0-9a-f]{6}$/i.test(String(hex)) ? String(hex) : '#ffffff';
  return {
    r: parseInt(value.slice(1, 3), 16),
    g: parseInt(value.slice(3, 5), 16),
    b: parseInt(value.slice(5, 7), 16),
  };
};

const rgba = (hex, alpha) => {
  const { r, g, b } = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
};

/** Детерминированный «шум», чтобы текстура не мерцала при каждой перерисовке. */
function seededRandom(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/**
 * Рисует текстуру пола в 2D-контекст.
 * @param {CanvasRenderingContext2D} ctx
 * @param {object} def { pattern, base, line, cells, glow }
 * @param {number} size сторона квадратной текстуры в пикселях
 */
export function drawFloorTexture(ctx, def = DEFAULT_TEXTURE, size = 512) {
  const pattern = PATTERNS.includes(def.pattern) ? def.pattern : DEFAULT_TEXTURE.pattern;
  const base = def.base || DEFAULT_TEXTURE.base;
  const line = def.line || DEFAULT_TEXTURE.line;
  const cells = Math.max(4, Math.min(48, Math.round(Number(def.cells) || DEFAULT_TEXTURE.cells)));
  const glow = clamp01(def.glow === undefined ? DEFAULT_TEXTURE.glow : def.glow);

  // фон: мягкий градиент от базового цвета к чуть более тёмному
  const grad = ctx.createLinearGradient(0, 0, size, size);
  grad.addColorStop(0, base);
  grad.addColorStop(0.55, rgba(base, 0.72));
  grad.addColorStop(1, base);
  ctx.globalAlpha = 1;
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const step = size / cells;
  ctx.lineWidth = Math.max(1, Math.round(size / 512) + 1);
  ctx.lineCap = 'butt';

  if (pattern === 'grid') {
    ctx.shadowBlur = glow * 26;
    ctx.shadowColor = line;
    ctx.strokeStyle = rgba(line, 0.2 + glow * 0.45);
    for (let i = 0; i <= cells; i++) {
      const p = Math.round(i * step) + 0.5;
      ctx.beginPath();
      ctx.moveTo(p, 0);
      ctx.lineTo(p, size);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, p);
      ctx.lineTo(size, p);
      ctx.stroke();
    }
    // жирные линии каждые 4 клетки
    ctx.lineWidth = Math.max(2, Math.round(size / 256) + 1);
    ctx.strokeStyle = rgba(line, 0.35 + glow * 0.45);
    const major = Math.max(1, Math.round(cells / 4));
    for (let i = 0; i <= cells; i += major) {
      const p = Math.round(i * step) + 0.5;
      ctx.beginPath();
      ctx.moveTo(p, 0);
      ctx.lineTo(p, size);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, p);
      ctx.lineTo(size, p);
      ctx.stroke();
    }
  } else if (pattern === 'stripes') {
    ctx.shadowBlur = glow * 20;
    ctx.shadowColor = line;
    ctx.fillStyle = rgba(line, 0.16 + glow * 0.3);
    const width = step * 0.42;
    // диагональные полосы многоугольниками: без rotate(), чтобы работало везде
    for (let i = -cells; i < cells * 2; i++) {
      const x = i * step;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + width, 0);
      ctx.lineTo(x + width + size, size);
      ctx.lineTo(x + size, size);
      ctx.lineTo(x, 0);
      ctx.fill();
    }
  } else if (pattern === 'dots') {
    ctx.shadowBlur = glow * 22;
    ctx.shadowColor = line;
    ctx.fillStyle = rgba(line, 0.3 + glow * 0.5);
    const r = Math.max(1, step * 0.16);
    for (let y = 0; y <= cells; y++) {
      for (let x = 0; x <= cells; x++) {
        const cx = (x + (y % 2 ? 0.5 : 0)) * step;
        ctx.beginPath();
        ctx.arc(cx, y * step, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (pattern === 'noise') {
    const random = seededRandom(cells * 7919 + 13);
    const count = cells * cells * 6;
    for (let i = 0; i < count; i++) {
      const x = random() * size;
      const y = random() * size;
      const s = 1 + random() * step * 0.35;
      ctx.fillStyle = rgba(random() > 0.55 ? line : '#000000', 0.05 + random() * (0.12 + glow * 0.25));
      ctx.fillRect(x, y, s, s);
    }
  } else if (pattern === 'hex') {
    ctx.shadowBlur = glow * 18;
    ctx.shadowColor = line;
    ctx.strokeStyle = rgba(line, 0.28 + glow * 0.45);
    const r = step * 0.6;
    const h = r * Math.sqrt(3);
    for (let row = -1; row <= cells; row++) {
      for (let col = -1; col <= cells; col++) {
        const cx = col * step * 1.5 + (row % 2 ? step * 0.75 : 0);
        const cy = row * h;
        ctx.beginPath();
        for (let k = 0; k <= 6; k++) {
          const a = (Math.PI / 3) * k + Math.PI / 6;
          const px = cx + Math.cos(a) * r;
          const py = cy + Math.sin(a) * r;
          if (k === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();
      }
    }
  }

  ctx.shadowBlur = 0;
  ctx.shadowColor = 'rgba(0, 0, 0, 0)';
  ctx.globalAlpha = 1;
  return ctx;
}
