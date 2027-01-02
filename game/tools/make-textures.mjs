// Генератор текстурпака: пишет public/textures/sheet.png — один лист,
// на котором лежат все текстуры игры, и public/textures/_legend.png —
// подписанную карту ячеек (справочник, игра её не использует).
//
// Кисти берутся из src/models/textures.js, поэтому базовый лист совпадает
// с тем, что видно в игре: художник правит готовые файлы, а не рисует с нуля.
//
// Запуск: node tools/make-textures.mjs            — лист + легенда для игры и витрины
//         node tools/make-textures.mjs --parts    — ещё и отдельные <вид>.png
//         node tools/make-textures.mjs --out DIR  — только в указанный каталог

import { writeFileSync, mkdirSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PAINTERS, TEXTURE_SIZE, SHEET_ORDER, SHEET_COLS, SHEET_ROWS } from '../src/models/textures.js';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');

// --- мягкий canvas: только то, что нужно кистям игры -------------------------

function parseColor(value) {
  if (typeof value !== 'string') return { r: 0, g: 0, b: 0, a: 1 };
  const text = value.trim();
  if (text.startsWith('#')) {
    const hex = text.slice(1);
    const full = hex.length === 3 ? hex.split('').map((c) => c + c).join('') : hex;
    return {
      r: parseInt(full.slice(0, 2), 16),
      g: parseInt(full.slice(2, 4), 16),
      b: parseInt(full.slice(4, 6), 16),
      a: 1,
    };
  }
  const nums = text.replace(/[^0-9.,]/g, ' ').trim().split(/[\s,]+/).filter(Boolean).map(Number);
  return { r: nums[0] || 0, g: nums[1] || 0, b: nums[2] || 0, a: nums.length > 3 ? nums[3] : 1 };
}

class SoftCanvas {
  constructor(width, height = width) {
    this.width = width;
    this.height = height;
    this.data = new Uint8Array(width * height * 4);
    this.fillStyle = '#000000';
    this.strokeStyle = '#000000';
    this.lineWidth = 1;
    this.path = [];
  }

  blend(x, y, color, alpha = 1) {
    if (x < 0 || y < 0 || x >= this.width || y >= this.height) return;
    const a = alpha * color.a;
    if (a <= 0) return;
    const i = (y * this.width + x) * 4;
    const dst = this.data;
    dst[i] = Math.round(dst[i] * (1 - a) + color.r * a);
    dst[i + 1] = Math.round(dst[i + 1] * (1 - a) + color.g * a);
    dst[i + 2] = Math.round(dst[i + 2] * (1 - a) + color.b * a);
    dst[i + 3] = Math.round(dst[i + 3] * (1 - a) + 255 * a);
  }

  fillRect(x, y, w, h) {
    const color = parseColor(this.fillStyle);
    const x0 = Math.round(x);
    const y0 = Math.round(y);
    const x1 = Math.round(x + w);
    const y1 = Math.round(y + h);
    for (let py = y0; py < y1; py++) {
      for (let px = x0; px < x1; px++) this.blend(px, py, color, 1);
    }
  }

  beginPath() {
    this.path = [];
  }

  moveTo(x, y) {
    this.path.push({ x, y });
  }

  lineTo(x, y) {
    this.path.push({ x, y });
  }

  stroke() {
    const color = parseColor(this.strokeStyle);
    const radius = Math.max(0, Math.round(this.lineWidth / 2 - 0.5));
    for (let i = 1; i < this.path.length; i++) {
      const a = this.path[i - 1];
      const b = this.path[i];
      const steps = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y)));
      for (let s = 0; s <= steps; s++) {
        const t = s / steps;
        const cx = Math.round(a.x + (b.x - a.x) * t);
        const cy = Math.round(a.y + (b.y - a.y) * t);
        for (let dy = -radius; dy <= radius; dy++) {
          for (let dx = -radius; dx <= radius; dx++) this.blend(cx + dx, cy + dy, color);
        }
      }
    }
  }

  /** Переносит участок другого холста (для сборки листа). */
  drawFrom(source, sx, sy, w, h, dx, dy) {
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const si = ((sy + y) * source.width + (sx + x)) * 4;
        const a = source.data[si + 3] / 255;
        if (a <= 0) continue;
        const color = { r: source.data[si], g: source.data[si + 1], b: source.data[si + 2], a };
        this.blend(dx + x, dy + y, color);
      }
    }
  }
}

// --- пиксельный шрифт 5×7 для подписей в легенде ----------------------------

const GLYPHS = {
  A: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
  B: ['11110', '10001', '10001', '11110', '10001', '10001', '11110'],
  C: ['01110', '10001', '10000', '10000', '10000', '10001', '01110'],
  D: ['11110', '10001', '10001', '10001', '10001', '10001', '11110'],
  E: ['11111', '10000', '10000', '11110', '10000', '10000', '11111'],
  F: ['11111', '10000', '10000', '11110', '10000', '10000', '10000'],
  G: ['01110', '10001', '10000', '10111', '10001', '10001', '01110'],
  H: ['10001', '10001', '10001', '11111', '10001', '10001', '10001'],
  L: ['10000', '10000', '10000', '10000', '10000', '10000', '11111'],
  N: ['10001', '11001', '11001', '10101', '10011', '10011', '10001'],
  O: ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
  R: ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
  S: ['01111', '10000', '10000', '01110', '00001', '00001', '11110'],
  T: ['11111', '00100', '00100', '00100', '00100', '00100', '00100'],
  W: ['10001', '10001', '10001', '10101', '10101', '10101', '01010'],
  0: ['01110', '10001', '10011', '10101', '11001', '10001', '01110'],
  1: ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
  2: ['01110', '10001', '00001', '00110', '01000', '10000', '11111'],
  3: ['11110', '00001', '00001', '01110', '00001', '00001', '11110'],
  4: ['00010', '00110', '01010', '10010', '11111', '00010', '00010'],
  5: ['11111', '10000', '11110', '00001', '00001', '10001', '01110'],
  6: ['00110', '01000', '10000', '11110', '10001', '10001', '01110'],
  7: ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
  8: ['01110', '10001', '10001', '01110', '10001', '10001', '01110'],
  ' ': ['00000', '00000', '00000', '00000', '00000', '00000', '00000'],
};

function drawText(canvas, text, x, y, scale = 3, color = '#ece7db') {
  const parsed = parseColor(color);
  let cursor = x;
  for (const char of text.toUpperCase()) {
    const glyph = GLYPHS[char];
    if (!glyph) {
      cursor += 6 * scale;
      continue;
    }
    for (let row = 0; row < glyph.length; row++) {
      for (let col = 0; col < glyph[row].length; col++) {
        if (glyph[row][col] !== '1') continue;
        for (let sy = 0; sy < scale; sy++) {
          for (let sx = 0; sx < scale; sx++) {
            canvas.blend(cursor + col * scale + sx, y + row * scale + sy, parsed);
          }
        }
      }
    }
    cursor += 6 * scale;
  }
  return cursor;
}

// --- PNG (RGBA, без зависимостей) ------------------------------------------

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([length, body, crc]);
}

function encodePng(canvas) {
  const { width, height, data } = canvas;
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8;
  header[9] = 6; // RGBA
  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0;
    Buffer.from(data.buffer, data.byteOffset + y * stride, stride).copy(raw, y * (stride + 1) + 1);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

// --- сборка листа и легенды ------------------------------------------------

const TILE = TEXTURE_SIZE;

function renderTile(kind) {
  const painter = PAINTERS[kind];
  if (!painter) throw new Error(`неизвестный вид текстуры: ${kind}`);
  const canvas = new SoftCanvas(TILE, TILE);
  painter(canvas, TILE);
  return canvas;
}

function buildSheet() {
  const sheet = new SoftCanvas(TILE * SHEET_COLS, TILE * SHEET_ROWS);
  SHEET_ORDER.forEach((kind, index) => {
    if (!kind) return;
    const x = (index % SHEET_COLS) * TILE;
    const y = Math.floor(index / SHEET_COLS) * TILE;
    sheet.drawFrom(renderTile(kind), 0, 0, TILE, TILE, x, y);
  });
  return sheet;
}

const CAPTION = 46;
const PAD = 18;

function buildLegend() {
  const cellW = TILE + PAD;
  const cellH = TILE + CAPTION + PAD;
  const legend = new SoftCanvas(PAD + SHEET_COLS * cellW, PAD + SHEET_ROWS * cellH);
  legend.fillStyle = '#14120f';
  legend.fillRect(0, 0, legend.width, legend.height);

  const tiles = SHEET_ORDER.map((kind) => (kind ? renderTile(kind) : null));
  tiles.forEach((tile, index) => {
    const col = index % SHEET_COLS;
    const row = Math.floor(index / SHEET_COLS);
    const x = PAD + col * cellW;
    const y = PAD + row * cellH;
    if (tile) {
      legend.drawFrom(tile, 0, 0, TILE, TILE, x, y);
    } else {
      legend.fillStyle = '#0f0e0c';
      legend.fillRect(x, y, TILE, TILE);
      legend.strokeStyle = '#2b271f';
      legend.lineWidth = 3;
      legend.beginPath();
      legend.moveTo(x + 8, y + 8);
      legend.lineTo(x + TILE - 8, y + TILE - 8);
      legend.moveTo(x + TILE - 8, y + 8);
      legend.lineTo(x + 8, y + TILE - 8);
      legend.stroke();
    }
    legend.fillStyle = '#2b271f';
    legend.fillRect(x, y + TILE, TILE, 2);
    const label = `${index + 1}  ${SHEET_ORDER[index] || 'FREE'}`;
    drawText(legend, label, x + 6, y + TILE + 14, 4, tile ? '#ece7db' : '#6d675c');
  });
  return legend;
}

// --- запись -----------------------------------------------------------------

const args = process.argv.slice(2);
const outIndex = args.indexOf('--out');
const withParts = args.includes('--parts');

const targets = outIndex >= 0 && args[outIndex + 1]
  ? [args[outIndex + 1]]
  : [join(root, 'public', 'textures'), join(root, 'demo', 'public', 'textures')];

for (const target of targets) {
  const dir = target.startsWith('/') ? target : join(root, target);
  mkdirSync(dir, { recursive: true });

  const sheet = encodePng(buildSheet());
  writeFileSync(join(dir, 'sheet.png'), sheet);
  console.log(`sheet.png — ${(sheet.length / 1024).toFixed(1)} КБ (${TILE * SHEET_COLS}×${TILE * SHEET_ROWS}) → ${dir}`);

  const legend = encodePng(buildLegend());
  writeFileSync(join(dir, '_legend.png'), legend);
  console.log(`_legend.png — ${(legend.length / 1024).toFixed(1)} КБ → ${dir}`);

  if (withParts) {
    for (const kind of Object.keys(PAINTERS)) {
      writeFileSync(join(dir, `${kind}.png`), encodePng(renderTile(kind)));
    }
    console.log(`отдельные текстуры: ${Object.keys(PAINTERS).join(', ')}`);
  }
}
