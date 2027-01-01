// Шаблоны контента «Грязь: Арена».
// Этот файл — единственный источник правды и для игры, и для редактора (editor/),
// поэтому здесь только данные: никаких импортов и побочных эффектов.

export const CONTENT_FORMAT = 'gryaz-arena-content';
export const CONTENT_VERSION = 1;

/** Арена по умолчанию: размеры, палитра, туман, кольца спавна. */
export const DEFAULT_MAP = {
  half: 21.6,
  wallHeight: 7.4,
  fog: 0.015,
  palette: {
    line: '#35f0ff',
    wall: '#141a2e',
    neon: '#b04bff',
    sky: '#07070f',
  },
  spawn: { startRadius: 9, ringStep: 4.5, rings: 3 },
  // Пусто = стандартная арена, которую строит код. Свои объекты полностью заменяют декор.
  objects: [],
};

/** Текстура пола по умолчанию (генерируется на canvas). */
export const DEFAULT_TEXTURE = {
  pattern: 'grid',
  base: '#0b1020',
  line: '#35f0ff',
  cells: 16,
  glow: 0.8,
};

export const PATTERNS = ['grid', 'stripes', 'dots', 'noise', 'hex'];

export const SHAPES = ['box', 'sphere', 'icosa', 'cylinder', 'cone', 'torus'];
export const SLOTS = ['body', 'head', 'armL', 'armR', 'legL', 'legR', 'spin'];

/**
 * Роботы по умолчанию.
 * size зависит от формы: box — [ширина, высота, глубина]; sphere/icosa — [диаметр];
 * cylinder/cone — [диаметр, высота]; torus — [радиус, толщина].
 */
export const DEFAULT_CHARACTERS = {
  drone: {
    name: 'Дрон',
    hp: 46,
    speed: 5.3,
    damage: 11,
    hitRadius: 0.58,
    centerY: 1.22,
    headY: 1.45,
    headRadius: 0.26,
    scale: 1,
    flying: true,
    bodyColor: '#25121f',
    accent: '#ff2f7d',
    parts: [
      { shape: 'icosa', size: [0.84, 0.84, 0.84], pos: [0, 1.22, 0], rot: [0, 0, 0], color: '#25121f', glow: false, slot: 'body' },
      { shape: 'sphere', size: [0.24, 0.24, 0.24], pos: [0, 1.22, 0.34], rot: [0, 0, 0], color: '#ffffff', glow: true, slot: 'body' },
      { shape: 'torus', size: [0.52, 0.026, 0.026], pos: [0, 1.22, 0], rot: [90, 0, 0], color: '#ff2f7d', glow: true, slot: 'body' },
      { shape: 'box', size: [0.3, 0.05, 0.06], pos: [0.44, 1.32, 0], rot: [0, 0, 0], color: '#25121f', glow: false, slot: 'body' },
      { shape: 'box', size: [0.3, 0.05, 0.06], pos: [-0.44, 1.32, 0], rot: [0, 0, 0], color: '#25121f', glow: false, slot: 'body' },
      { shape: 'torus', size: [0.16, 0.022, 0.022], pos: [0.6, 1.38, 0], rot: [90, 0, 0], color: '#ff2f7d', glow: true, slot: 'spin' },
      { shape: 'torus', size: [0.16, 0.022, 0.022], pos: [-0.6, 1.38, 0], rot: [90, 0, 0], color: '#ff2f7d', glow: true, slot: 'spin' },
    ],
  },
  shooter: {
    name: 'Стрелок',
    hp: 70,
    speed: 3.9,
    damage: 14,
    hitRadius: 0.62,
    centerY: 1.35,
    headY: 1.6,
    headRadius: 0.28,
    scale: 1,
    flying: true,
    bodyColor: '#1c1430',
    accent: '#b04bff',
    parts: [
      { shape: 'icosa', size: [0.92, 0.92, 0.92], pos: [0, 1.35, 0], rot: [0, 0, 0], color: '#1c1430', glow: false, slot: 'body' },
      { shape: 'box', size: [0.34, 0.09, 0.07], pos: [0, 1.41, 0.4], rot: [0, 0, 0], color: '#ffffff', glow: true, slot: 'body' },
      { shape: 'torus', size: [0.44, 0.03, 0.03], pos: [0, 1.59, 0], rot: [78, 0, 0], color: '#b04bff', glow: true, slot: 'body' },
      { shape: 'cylinder', size: [0.2, 0.34, 0.2], pos: [0.46, 1.23, 0.16], rot: [90, 0, 0], color: '#1c1430', glow: false, slot: 'body' },
      { shape: 'cylinder', size: [0.2, 0.34, 0.2], pos: [-0.46, 1.23, 0.16], rot: [90, 0, 0], color: '#1c1430', glow: false, slot: 'body' },
      { shape: 'sphere', size: [0.14, 0.14, 0.14], pos: [0.46, 1.23, 0.34], rot: [0, 0, 0], color: '#b04bff', glow: true, slot: 'body' },
      { shape: 'sphere', size: [0.14, 0.14, 0.14], pos: [-0.46, 1.23, 0.34], rot: [0, 0, 0], color: '#b04bff', glow: true, slot: 'body' },
      { shape: 'box', size: [0.2, 0.05, 0.5], pos: [0.6, 1.4, -0.2], rot: [0, 0, 0], color: '#1c1430', glow: false, slot: 'armL' },
      { shape: 'box', size: [0.2, 0.05, 0.5], pos: [-0.6, 1.4, -0.2], rot: [0, 0, 0], color: '#1c1430', glow: false, slot: 'armR' },
    ],
  },
  brute: {
    name: 'Тяжёлый',
    hp: 150,
    speed: 3.4,
    damage: 22,
    hitRadius: 0.95,
    centerY: 1.15,
    headY: 1.9,
    headRadius: 0.32,
    scale: 1,
    flying: false,
    bodyColor: '#201a2c',
    accent: '#ff8a3d',
    parts: [
      { shape: 'box', size: [1.0, 1.0, 0.72], pos: [0, 1.15, 0], rot: [0, 0, 0], color: '#201a2c', glow: false, slot: 'body' },
      { shape: 'box', size: [0.42, 0.42, 0.06], pos: [0, 1.24, 0.37], rot: [0, 0, 0], color: '#ff8a3d', glow: true, slot: 'body' },
      { shape: 'box', size: [0.46, 0.4, 0.44], pos: [0, 1.86, 0], rot: [0, 0, 0], color: '#201a2c', glow: false, slot: 'head' },
      { shape: 'box', size: [0.34, 0.08, 0.06], pos: [0, 1.9, 0.23], rot: [0, 0, 0], color: '#ffffff', glow: true, slot: 'head' },
      { shape: 'box', size: [0.34, 0.34, 0.42], pos: [0.66, 1.5, 0], rot: [0, 0, 0], color: '#201a2c', glow: false, slot: 'body' },
      { shape: 'box', size: [0.34, 0.34, 0.42], pos: [-0.66, 1.5, 0], rot: [0, 0, 0], color: '#201a2c', glow: false, slot: 'body' },
      { shape: 'box', size: [0.26, 0.78, 0.28], pos: [0.7, 1.5, 0.02], rot: [0, 0, 0], color: '#201a2c', glow: false, slot: 'armL' },
      { shape: 'box', size: [0.26, 0.78, 0.28], pos: [-0.7, 1.5, 0.02], rot: [0, 0, 0], color: '#201a2c', glow: false, slot: 'armR' },
      { shape: 'box', size: [0.28, 0.66, 0.3], pos: [0.26, 0.68, 0], rot: [0, 0, 0], color: '#201a2c', glow: false, slot: 'legL' },
      { shape: 'box', size: [0.28, 0.66, 0.3], pos: [-0.26, 0.68, 0], rot: [0, 0, 0], color: '#201a2c', glow: false, slot: 'legR' },
    ],
  },
};

export const CHARACTER_KEYS = ['drone', 'shooter', 'brute'];

/** Пакет контента по умолчанию — с ним игра выглядит как обычно. */
export function defaultPack() {
  return {
    format: CONTENT_FORMAT,
    version: CONTENT_VERSION,
    name: 'Заводская арена',
    created: new Date().toISOString(),
    map: {
      ...DEFAULT_MAP,
      palette: { ...DEFAULT_MAP.palette },
      spawn: { ...DEFAULT_MAP.spawn },
      objects: [],
    },
    textures: { floor: { ...DEFAULT_TEXTURE } },
    characters: JSON.parse(JSON.stringify(DEFAULT_CHARACTERS)),
  };
}
