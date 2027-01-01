// Проверка и «дотягивание» пакета контента из редактора (админки).
// Задача: что бы ни лежало в .txt, игра должна запуститься. Всё неизвестное
// выбрасываем, числа зажимаем в разумные пределы, недостающее берём из шаблона.

import {
  CHARACTER_KEYS,
  PATTERNS,
  SHAPES,
  SLOTS,
} from './templates.js';

const num = (value, min, max, fallback) => {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return n < min ? min : n > max ? max : n;
};

const int = (value, min, max, fallback) => Math.round(num(value, min, max, fallback));

const color = (value, fallback) =>
  /^#[0-9a-f]{6}$/i.test(String(value || '')) ? String(value).toLowerCase() : fallback;

const vec = (value, fallback, limit = 60) => {
  const arr = Array.isArray(value) ? value : [];
  return [0, 1, 2].map((i) => num(arr[i], -limit, limit, fallback[i]));
};

const sizes = (value, fallback) => {
  const arr = Array.isArray(value) ? value : [];
  return [0, 1, 2].map((i) => num(arr[i], 0.02, 20, fallback[i]));
};

/**
 * Возвращает безопасную копию пакета.
 * @param {object} raw содержимое .txt
 * @param {object} base пакет по умолчанию (defaultPack())
 */
export function sanitizePack(raw, base) {
  const pack = JSON.parse(JSON.stringify(base));
  if (!raw || typeof raw !== 'object') return pack;

  pack.name = String(raw.name || pack.name).slice(0, 60);

  const map = raw.map && typeof raw.map === 'object' ? raw.map : {};
  pack.map.half = num(map.half, 12, 40, pack.map.half);
  pack.map.wallHeight = num(map.wallHeight, 3, 14, pack.map.wallHeight);
  pack.map.fog = num(map.fog, 0, 0.05, pack.map.fog);
  if (map.palette && typeof map.palette === 'object') {
    for (const key of Object.keys(pack.map.palette)) {
      pack.map.palette[key] = color(map.palette[key], pack.map.palette[key]);
    }
  }
  if (map.spawn && typeof map.spawn === 'object') {
    pack.map.spawn.startRadius = num(map.spawn.startRadius, 3, 30, pack.map.spawn.startRadius);
    pack.map.spawn.ringStep = num(map.spawn.ringStep, 1, 10, pack.map.spawn.ringStep);
    pack.map.spawn.rings = int(map.spawn.rings, 1, 6, pack.map.spawn.rings);
  }

  if (Array.isArray(map.objects)) {
    pack.map.objects = map.objects.slice(0, 120).map((obj) => {
      const item = obj && typeof obj === 'object' ? obj : {};
      const preset = base.map.objects[0] || { pos: [0, 1, 0], size: [2, 2, 2] };
      return {
        type: ['box', 'crate', 'wall', 'pillar', 'barrier', 'ramp'].includes(item.type) ? item.type : 'box',
        pos: vec(item.pos, preset.pos, 40),
        size: sizes(item.size, preset.size),
        rotY: num(item.rot && item.rot[0], -180, 180, 0),
        color: color(item.color, '#1a2138'),
        neon: !!item.neon,
        collide: item.collide === undefined ? true : !!item.collide,
      };
    });
  }

  const textures = raw.textures && typeof raw.textures === 'object' ? raw.textures : {};
  const floor = textures.floor && typeof textures.floor === 'object' ? textures.floor : {};
  pack.textures = {
    floor: {
      pattern: PATTERNS.includes(floor.pattern) ? floor.pattern : pack.textures.floor.pattern,
      base: color(floor.base, pack.textures.floor.base),
      line: color(floor.line, pack.textures.floor.line),
      cells: int(floor.cells, 4, 48, pack.textures.floor.cells),
      glow: num(floor.glow, 0, 1, pack.textures.floor.glow),
    },
  };

  const characters = raw.characters && typeof raw.characters === 'object' ? raw.characters : {};
  for (const key of CHARACTER_KEYS) {
    const src = characters[key] && typeof characters[key] === 'object' ? characters[key] : null;
    if (!src) continue;
    const target = pack.characters[key];
    target.name = String(src.name || target.name).slice(0, 24);
    target.hp = int(src.hp, 10, 2000, target.hp);
    target.speed = num(src.speed, 0.5, 14, target.speed);
    target.damage = int(src.damage, 1, 200, target.damage);
    target.hitRadius = num(src.hitRadius, 0.2, 3, target.hitRadius);
    target.centerY = num(src.centerY, 0.2, 6, target.centerY);
    target.headY = num(src.headY, 0.2, 6, target.headY);
    target.headRadius = num(src.headRadius, 0.1, 2, target.headRadius);
    target.scale = num(src.scale, 0.5, 3, target.scale);
    target.bodyColor = color(src.bodyColor, target.bodyColor);
    target.accent = color(src.accent, target.accent);

    if (Array.isArray(src.parts) && src.parts.length) {
      target.parts = src.parts.slice(0, 40).map((part) => {
        const item = part && typeof part === 'object' ? part : {};
        return {
          shape: SHAPES.includes(item.shape) ? item.shape : 'box',
          size: sizes(item.size, [0.5, 0.5, 0.5]),
          pos: vec(item.pos, [0, 1, 0], 12),
          rot: vec(item.rot, [0, 0, 0], 360),
          color: color(item.color, target.bodyColor),
          glow: !!item.glow,
          slot: SLOTS.includes(item.slot) ? item.slot : 'body',
        };
      });
    }
  }

  return pack;
}
