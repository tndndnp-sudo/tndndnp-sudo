// Процедурные текстуры для 3D-моделей (без картинок из интернета).
// Каждая текстура рисуется на canvas один раз и кэшируется, поэтому
// «текстурпак» ничего не весит и работает офлайн.
//
// Используются только простые операции 2D-контекста, чтобы это же
// работало в тестах с заглушкой canvas.

import * as THREE from 'three';

const SIZE = 256;
const cache = new Map();

const hexToRgb = (hex) => ({
  r: parseInt(hex.slice(1, 3), 16),
  g: parseInt(hex.slice(3, 5), 16),
  b: parseInt(hex.slice(5, 7), 16),
});

const rgba = (rgb, alpha) => `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${alpha})`;

const mix = (a, b, t) => ({
  r: Math.round(a.r + (b.r - a.r) * t),
  g: Math.round(a.g + (b.g - a.g) * t),
  b: Math.round(a.b + (b.b - a.b) * t),
});

/** Детерминированный «шум»: текстура не мерцает между запусками. */
function seeded(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function fill(ctx, color, size) {
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, size, size);
}

function speckles(ctx, size, random, count, color, alphaMax, maxSize) {
  for (let i = 0; i < count; i++) {
    const shade = mix(color, { r: color.r, g: color.g, b: color.b }, 0);
    ctx.fillStyle = rgba(shade, alphaMax * random());
    const w = 1 + random() * maxSize;
    ctx.fillRect(random() * size, random() * size, w, w);
  }
}

function cracks(ctx, size, random, count, color) {
  for (let i = 0; i < count; i++) {
    let x = random() * size;
    let y = random() * size;
    ctx.strokeStyle = rgba(color, 0.25 + random() * 0.35);
    ctx.lineWidth = 0.6 + random() * 1.4;
    ctx.beginPath();
    ctx.moveTo(x, y);
    const steps = 2 + Math.floor(random() * 3);
    for (let s = 0; s < steps; s++) {
      x += (random() - 0.5) * size * 0.28;
      y += (random() - 0.5) * size * 0.28;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
}

export const PAINTERS = {
  // старая кость: череп скинволкера, рога
  bone(ctx, size) {
    const base = hexToRgb('#cfc6a8');
    const dark = hexToRgb('#7d7458');
    const random = seeded(1337);
    fill(ctx, '#cfc6a8', size);
    for (let i = 0; i < 220; i++) {
      const t = random();
      ctx.fillStyle = rgba(t > 0.5 ? dark : hexToRgb('#e8e2c8'), 0.08 + random() * 0.22);
      const w = 3 + random() * 16;
      ctx.fillRect(random() * size, random() * size, w, w * (0.4 + random()));
    }
    cracks(ctx, size, random, 26, hexToRgb('#4a4433'));
    // тёмные прожилки
    for (let i = 0; i < 12; i++) {
      ctx.strokeStyle = rgba(dark, 0.3);
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      const x = random() * size;
      ctx.moveTo(x, 0);
      ctx.lineTo(x + (random() - 0.5) * 40, size);
      ctx.stroke();
    }
    speckles(ctx, size, random, 140, base, 0.18, 2.2);
  },

  // тёмная плоть/шкура скинволкера
  flesh(ctx, size) {
    const base = hexToRgb('#2b1d18');
    const light = hexToRgb('#5b3a2c');
    const random = seeded(4242);
    fill(ctx, '#2b1d18', size);
    for (let i = 0; i < 180; i++) {
      ctx.fillStyle = rgba(light, 0.05 + random() * 0.2);
      const w = 4 + random() * 26;
      const h = 2 + random() * 10;
      ctx.fillRect(random() * size, random() * size, w, h);
    }
    // прожилки
    for (let i = 0; i < 16; i++) {
      ctx.strokeStyle = rgba(hexToRgb('#7d2a24'), 0.18 + random() * 0.2);
      ctx.lineWidth = 0.8 + random();
      ctx.beginPath();
      let x = random() * size;
      let y = random() * size;
      ctx.moveTo(x, y);
      for (let s = 0; s < 5; s++) {
        x += (random() - 0.5) * 40;
        y += (random() - 0.5) * 40;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    speckles(ctx, size, random, 240, base, 0.22, 2.6);
  },

  // тёмная ткань: балахон жнеца, капюшон палача
  cloth(ctx, size) {
    const base = hexToRgb('#15131f');
    const light = hexToRgb('#2c2940');
    const random = seeded(777);
    fill(ctx, '#15131f', size);
    // переплетение
    for (let y = 0; y < size; y += 4) {
      for (let x = 0; x < size; x += 4) {
        const t = ((x / 4 + y / 4) % 2 === 0 ? 0.9 : 0.55) + random() * 0.2;
        ctx.fillStyle = rgba(light, 0.05 * t);
        ctx.fillRect(x, y, 3, 3);
      }
    }
    // потёртости и складки
    for (let i = 0; i < 46; i++) {
      ctx.strokeStyle = rgba(i % 3 ? light : base, 0.12 + random() * 0.18);
      ctx.lineWidth = 1 + random() * 2;
      ctx.beginPath();
      const x = random() * size;
      ctx.moveTo(x, 0);
      ctx.lineTo(x + (random() - 0.5) * 22, size);
      ctx.stroke();
    }
    speckles(ctx, size, random, 120, base, 0.2, 2.4);
  },

  // кожа: фартук палача
  leather(ctx, size) {
    const base = hexToRgb('#2a1a14');
    const light = hexToRgb('#4a2f22');
    const random = seeded(9091);
    fill(ctx, '#2a1a14', size);
    for (let i = 0; i < 130; i++) {
      ctx.fillStyle = rgba(light, 0.06 + random() * 0.18);
      const w = 6 + random() * 30;
      ctx.fillRect(random() * size, random() * size, w, 2 + random() * 6);
    }
    // прошивка
    ctx.strokeStyle = rgba(hexToRgb('#8b6a4a'), 0.35);
    ctx.lineWidth = 1.4;
    for (let y = 12; y < size; y += 42) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(size, y);
      ctx.stroke();
    }
    cracks(ctx, size, random, 10, hexToRgb('#160d0a'));
  },

  // воронёная сталь: лезвия, маска, топор
  steel(ctx, size) {
    const base = hexToRgb('#8f9bb3');
    const dark = hexToRgb('#3f4859');
    const random = seeded(5150);
    fill(ctx, '#8f9bb3', size);
    // шлифовка
    for (let i = 0; i < 320; i++) {
      const y = random() * size;
      ctx.strokeStyle = rgba(random() > 0.5 ? hexToRgb('#cdd6e8') : dark, 0.05 + random() * 0.16);
      ctx.lineWidth = 0.6 + random() * 1.8;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(size, y + (random() - 0.5) * 6);
      ctx.stroke();
    }
    cracks(ctx, size, random, 14, hexToRgb('#20242e'));
    speckles(ctx, size, random, 200, base, 0.16, 1.8);
  },

  // золото: нож-бабочка
  gold(ctx, size) {
    const random = seeded(2024);
    fill(ctx, '#d8a63c', size);
    for (let i = 0; i < 260; i++) {
      const y = random() * size;
      ctx.strokeStyle = rgba(random() > 0.5 ? hexToRgb('#ffe9a3') : hexToRgb('#8a5f14'), 0.06 + random() * 0.2);
      ctx.lineWidth = 0.7 + random() * 2;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(size, y + (random() - 0.5) * 4);
      ctx.stroke();
    }
    speckles(ctx, size, random, 160, hexToRgb('#ffe9a3'), 0.2, 1.6);
  },

  // дерево: древко косы и рукоять топора
  wood(ctx, size) {
    const random = seeded(3141);
    fill(ctx, '#3a2a1e', size);
    for (let i = 0; i < 70; i++) {
      const x = random() * size;
      ctx.strokeStyle = rgba(random() > 0.5 ? hexToRgb('#5a4128') : hexToRgb('#221509'), 0.2 + random() * 0.3);
      ctx.lineWidth = 1 + random() * 3;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + (random() - 0.5) * 12, size);
      ctx.stroke();
    }
    cracks(ctx, size, random, 8, hexToRgb('#150d06'));
  },
};

/**
 * Текстура по имени. Возвращает null для неизвестного вида —
 * материал тогда останется просто цветным.
 * @param {string} kind
 */
export function getTexture(kind) {
  if (cache.has(kind)) return cache.get(kind);
  const painter = PAINTERS[kind];
  if (!painter) return null;

  let canvas = null;
  let ctx = null;
  try {
    canvas = document.createElement('canvas');
    canvas.width = SIZE;
    canvas.height = SIZE;
    ctx = canvas.getContext ? canvas.getContext('2d') : null;
  } catch (err) {
    canvas = null;
  }

  let texture = null;
  if (canvas) {
    if (ctx) {
      try {
        painter(ctx, SIZE);
      } catch (err) {
        /* если рисование отвалилось, останется однотонный материал */
      }
    }
    texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.colorSpace = THREE.SRGBColorSpace;
  }

  cache.set(kind, texture);
  return texture;
}

/** Список доступных видов текстур (для тестов и подсказок). */
export const TEXTURES = Object.keys(PAINTERS);

/** Размер стороны текстуры: картинки из текстурпака должны быть такими же. */
export const TEXTURE_SIZE = SIZE;

// Раскладка листа текстур: public/textures/sheet.png — 4×2 плитки по 256 px.
// Пустой слот (8-й) можно занять новой текстурой, тогда его надо добавить в PAINTERS.
export const SHEET_COLS = 4;
export const SHEET_ROWS = 2;
export const SHEET_ORDER = ['bone', 'flesh', 'cloth', 'leather', 'steel', 'gold', 'wood', null];

// материалы, которым уже выдан процедурный вариант: когда подгрузится
// текстура из файла, им просто подменим карту
const materials = new Map();

/** Запомнить материал, чтобы потом подменить ему текстуру из файла. */
export function registerTextureMaterial(kind, material) {
  if (!kind || !material) return;
  if (!materials.has(kind)) materials.set(kind, new Set());
  materials.get(kind).add(material);
}

function applyToMaterials(kind, texture) {
  const set = materials.get(kind);
  if (!set) return 0;
  for (const material of set) {
    // если карта уже была, шейдер тот же — пересборка не нужна и не тормозит бой
    const had = !!material.map;
    material.map = texture;
    if (!had) material.needsUpdate = true;
  }
  return set.size;
}

/**
 * Подхватывает текстуры из папки текстурпака: <base>/<kind>.png.
 * Если файла нет или он не открылся — остаётся процедурная текстура.
 * Никогда не падает: игра запускается сразу, текстуры встают по мере загрузки.
 * @returns {Promise<string[]>} виды текстур, которые реально загрузились
 */
function loadImage(url, timeout) {
  return new Promise((resolve) => {
    let done = false;
    const finish = (image) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      resolve(image || null);
    };
    const timer = setTimeout(() => finish(null), timeout);
    if (timer && typeof timer.unref === 'function') timer.unref();
    try {
      const image = new Image();
      image.onload = () => finish(image);
      image.onerror = () => finish(null);
      image.src = url;
    } catch (err) {
      finish(null);
    }
  });
}

/** Вырезает плитку из листа в отдельную текстуру. */
function sliceSheet(sheet, index) {
  if (!sheet || !sheet.width) return null;
  const tileW = sheet.width / SHEET_COLS;
  const tileH = sheet.height / SHEET_ROWS;
  const sx = (index % SHEET_COLS) * tileW;
  const sy = Math.floor(index / SHEET_COLS) * tileH;
  try {
    const canvas = document.createElement('canvas');
    canvas.width = TEXTURE_SIZE;
    canvas.height = TEXTURE_SIZE;
    const ctx = canvas.getContext ? canvas.getContext('2d') : null;
    if (!ctx || !ctx.drawImage) return null;
    ctx.drawImage(sheet, sx, sy, tileW, tileH, 0, 0, TEXTURE_SIZE, TEXTURE_SIZE);
    return new THREE.CanvasTexture(canvas);
  } catch (err) {
    return null;
  }
}

/**
 * Подменить текстуру вида у всех уже собранных материалов.
 * Нужна и загрузчику пакета, и тестам: карту можно подменить на лету.
 */
export function applyTexture(kind, texture) {
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  const previous = cache.get(kind);
  if (previous && previous.dispose && previous !== texture) previous.dispose();
  cache.set(kind, texture);
  applyToMaterials(kind, texture);
}

/**
 * Подхватывает текстуры из папки текстурпака.
 *
 * Основной источник — один лист `sheet.png` (4×2 плитки по 256 px, порядок в
 * SHEET_ORDER): его удобно рисовать одним файлом. Если листа нет, игра
 * пробует отдельные файлы `<вид>.png` — так можно перекрасить одну текстуру.
 * Чего нет совсем — остаётся процедурная текстура, игра работает как раньше.
 *
 * Никогда не падает и не задерживает запуск: текстуры встают по мере загрузки.
 * @returns {Promise<string[]>} виды текстур, которые реально загрузились
 */
export async function loadTexturePack(base = 'textures', options = {}) {
  if (typeof document === 'undefined' || typeof Image === 'undefined') return [];
  const timeout = options.timeout ?? 2000;
  const loaded = [];

  const sheet = await loadImage(`${base}/sheet.png`, timeout);
  const jobs = TEXTURES.map(async (kind) => {
    const index = SHEET_ORDER.indexOf(kind);
    let texture = null;
    if (sheet && index >= 0) texture = sliceSheet(sheet, index);
    if (!texture) {
      const image = await loadImage(`${base}/${kind}.png`, timeout);
      if (image) texture = new THREE.Texture(image);
    }
    if (!texture) return;
    applyTexture(kind, texture);
    loaded.push(kind);
  });

  await Promise.all(jobs);
  return loaded;
}

/** Сбросить кэш (нужно только тестам). */
export function resetTextures() {
  for (const texture of cache.values()) {
    if (texture && texture.dispose) texture.dispose();
  }
  cache.clear();
}
