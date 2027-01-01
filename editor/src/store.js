// Состояние проекта редактора: карта, роботы, текстуры.
// Формат совпадает с тем, что читает игра (game/src/content/), поэтому
// экспортированный .txt можно просто положить в игру.

import {
  CONTENT_FORMAT,
  CONTENT_VERSION,
  DEFAULT_MAP,
  DEFAULT_TEXTURE,
  PATTERNS,
  SHAPES,
  SLOTS,
  CHARACTER_KEYS,
  defaultPack,
} from '../../game/src/content/templates.js';

export const STORAGE_KEY = 'gryaz-editor-project-v1';
export const MAX_OBJECTS = 120;
export const MAX_PARTS = 40;

const clamp = (v, min, max, fallback = min) => {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return n < min ? min : n > max ? max : n;
};

const round = (v, digits = 2) => Number(Number(v).toFixed(digits));

const color = (value, fallback = '#ffffff') =>
  /^#[0-9a-f]{6}$/i.test(String(value || '')) ? String(value).toLowerCase() : fallback;

const vec3 = (value, fallback = [0, 0, 0], limit = 60) => {
  const arr = Array.isArray(value) ? value : [];
  return [0, 1, 2].map((i) => round(clamp(arr[i], -limit, limit, fallback[i])));
};

const size3 = (value, fallback = [1, 1, 1]) => {
  const arr = Array.isArray(value) ? value : [];
  return [0, 1, 2].map((i) => round(clamp(arr[i], 0.02, 20, fallback[i])));
};

export const OBJECT_TYPES = {
  box: { label: 'Блок', size: [2, 2, 2], color: '#1a2138', neon: false, collide: true, y: 1 },
  crate: { label: 'Ящик', size: [1.4, 1.4, 1.4], color: '#241a2e', neon: false, collide: true, y: 0.7 },
  wall: { label: 'Стена', size: [6, 2.4, 0.5], color: '#141a2e', neon: false, collide: true, y: 1.2 },
  pillar: { label: 'Колонна', size: [1.2, 6, 1.2], color: '#161d33', neon: false, collide: true, y: 3 },
  barrier: { label: 'Барьер', size: [3, 1, 0.35], color: '#2a1430', neon: true, collide: true, y: 0.5 },
  ramp: { label: 'Пандус', size: [3, 0.35, 4], color: '#1a2138', neon: false, collide: true, y: 0.9 },
};

let counter = 0;
const uid = (prefix = 'obj') => {
  counter += 1;
  return `${prefix}-${Date.now().toString(36)}-${counter}`;
};

// ---------------------------------------------------------------- валидация

export function normalizePack(raw) {
  const pack = defaultPack();
  if (!raw || typeof raw !== 'object') return pack;

  pack.name = String(raw.name || pack.name).slice(0, 60);
  pack.created = typeof raw.created === 'string' ? raw.created : pack.created;
  pack.version = CONTENT_VERSION;

  const map = raw.map && typeof raw.map === 'object' ? raw.map : {};
  pack.map.half = round(clamp(map.half, 12, 40, DEFAULT_MAP.half), 1);
  pack.map.wallHeight = round(clamp(map.wallHeight, 3, 14, DEFAULT_MAP.wallHeight), 1);
  pack.map.fog = round(clamp(map.fog, 0, 0.05, DEFAULT_MAP.fog), 3);
  const palette = map.palette && typeof map.palette === 'object' ? map.palette : {};
  for (const key of Object.keys(DEFAULT_MAP.palette)) {
    pack.map.palette[key] = color(palette[key], DEFAULT_MAP.palette[key]);
  }
  const spawn = map.spawn && typeof map.spawn === 'object' ? map.spawn : {};
  pack.map.spawn.startRadius = round(clamp(spawn.startRadius, 3, 30, DEFAULT_MAP.spawn.startRadius), 1);
  pack.map.spawn.ringStep = round(clamp(spawn.ringStep, 1, 10, DEFAULT_MAP.spawn.ringStep), 1);
  pack.map.spawn.rings = Math.round(clamp(spawn.rings, 1, 6, DEFAULT_MAP.spawn.rings));

  const objects = Array.isArray(map.objects) ? map.objects.slice(0, MAX_OBJECTS) : [];
  pack.map.objects = objects.map((obj) => {
    const type = OBJECT_TYPES[obj && obj.type] ? obj.type : 'box';
    const preset = OBJECT_TYPES[type];
    return {
      id: typeof obj.id === 'string' && obj.id ? obj.id.slice(0, 40) : uid(),
      type,
      pos: vec3(obj.pos, [0, preset.y, 0]),
      size: size3(obj.size, preset.size),
      rot: [
        round(clamp(obj.rotY !== undefined ? obj.rotY : Array.isArray(obj.rot) ? obj.rot[0] : 0, -180, 180, 0), 1),
        0,
        0,
      ],
      color: color(obj.color, preset.color),
      neon: !!obj.neon,
      collide: obj.collide === undefined ? preset.collide : !!obj.collide,
    };
  });

  const textures = raw.textures && typeof raw.textures === 'object' ? raw.textures : {};
  const floor = textures.floor && typeof textures.floor === 'object' ? textures.floor : {};
  pack.textures.floor = {
    pattern: PATTERNS.includes(floor.pattern) ? floor.pattern : DEFAULT_TEXTURE.pattern,
    base: color(floor.base, DEFAULT_TEXTURE.base),
    line: color(floor.line, DEFAULT_TEXTURE.line),
    cells: Math.round(clamp(floor.cells, 4, 48, DEFAULT_TEXTURE.cells)),
    glow: round(clamp(floor.glow, 0, 1, DEFAULT_TEXTURE.glow), 2),
  };

  const characters = raw.characters && typeof raw.characters === 'object' ? raw.characters : {};
  for (const key of CHARACTER_KEYS) {
    const src = characters[key] && typeof characters[key] === 'object' ? characters[key] : {};
    const target = pack.characters[key];
    target.name = String(src.name || target.name).slice(0, 24);
    target.hp = Math.round(clamp(src.hp, 10, 2000, target.hp));
    target.speed = round(clamp(src.speed, 0.5, 14, target.speed), 1);
    target.damage = Math.round(clamp(src.damage, 1, 200, target.damage));
    target.hitRadius = round(clamp(src.hitRadius, 0.2, 3, target.hitRadius), 2);
    target.centerY = round(clamp(src.centerY, 0.2, 6, target.centerY), 2);
    target.headY = round(clamp(src.headY, 0.2, 6, target.headY), 2);
    target.headRadius = round(clamp(src.headRadius, 0.1, 2, target.headRadius), 2);
    target.scale = round(clamp(src.scale, 0.5, 3, target.scale), 2);
    target.flying = !!target.flying;
    target.bodyColor = color(src.bodyColor, target.bodyColor);
    target.accent = color(src.accent, target.accent);

    const parts = Array.isArray(src.parts) ? src.parts.slice(0, MAX_PARTS) : null;
    if (parts && parts.length) {
      target.parts = parts.map((part) => {
        const shape = SHAPES.includes(part && part.shape) ? part.shape : 'box';
        return {
          shape,
          size: size3(part.size, [0.5, 0.5, 0.5]),
          pos: vec3(part.pos, [0, 1, 0]),
          rot: vec3(part.rot, [0, 0, 0], 360),
          color: color(part.color, target.bodyColor),
          glow: !!part.glow,
          slot: SLOTS.includes(part && part.slot) ? part.slot : 'body',
        };
      });
    }
  }

  return pack;
}

// ---------------------------------------------------------------- текст

export function serialize(pack) {
  const clean = normalizePack(pack);
  clean.created = pack.created || clean.created;
  // читаемый .txt: обычный JSON с отступами, никаких бинарных данных
  return JSON.stringify(clean, null, 2);
}

export function parse(text) {
  const raw = String(text || '').trim();
  if (!raw) throw new Error('Файл пустой');
  if (!raw.startsWith('{')) throw new Error('Это не файл контента Грязи: нет JSON-объекта');
  let data;
  try {
    data = JSON.parse(raw);
  } catch (err) {
    throw new Error('Не получилось разобрать JSON: ' + err.message);
  }
  if (data.format && data.format !== CONTENT_FORMAT) {
    throw new Error('Неизвестный формат файла: ' + data.format);
  }
  return normalizePack(data);
}

export function fileName(pack) {
  const stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-');
  const base = String((pack && pack.name) || 'gryaz-content')
    .toLowerCase()
    .replace(/[^a-zа-я0-9]+/gi, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32);
  return `gryaz-content-${base || 'pack'}-${stamp}.txt`;
}

// ---------------------------------------------------------------- хранилище

export function createStore() {
  const store = {
    project: defaultPack(),
    dirty: false,

    load() {
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw) store.project = normalizePack(JSON.parse(raw));
      } catch (err) {
        store.project = defaultPack();
      }
      return store.project;
    },

    save() {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(store.project));
        store.dirty = false;
      } catch (err) {
        /* приватный режим — просто не сохраняем */
      }
    },

    touch() {
      store.dirty = true;
      store.save();
    },

    reset() {
      store.project = defaultPack();
      store.touch();
      return store.project;
    },

    replace(pack) {
      store.project = normalizePack(pack);
      store.touch();
      return store.project;
    },

    // --- карта ---
    setMap(patch) {
      const { palette, spawn, ...rest } = patch;
      Object.assign(store.project.map, rest);
      if (palette) store.project.map.palette = { ...store.project.map.palette, ...palette };
      if (spawn) store.project.map.spawn = { ...store.project.map.spawn, ...spawn };
      store.touch();
    },

    addObject(type = 'box') {
      const preset = OBJECT_TYPES[type] || OBJECT_TYPES.box;
      if (store.project.map.objects.length >= MAX_OBJECTS) return null;
      const object = {
        id: uid(),
        type,
        pos: [round((Math.random() - 0.5) * 8), preset.y, round((Math.random() - 0.5) * 8)],
        size: [...preset.size],
        rot: [0, 0, 0],
        color: preset.color,
        neon: preset.neon,
        collide: preset.collide,
      };
      store.project.map.objects.push(object);
      store.touch();
      return object;
    },

    updateObject(id, patch) {
      const object = store.project.map.objects.find((o) => o.id === id);
      if (!object) return null;
      Object.assign(object, patch);
      store.touch();
      return object;
    },

    duplicateObject(id) {
      const src = store.project.map.objects.find((o) => o.id === id);
      if (!src || store.project.map.objects.length >= MAX_OBJECTS) return null;
      const copy = { ...src, id: uid(), pos: [src.pos[0] + 1.5, src.pos[1], src.pos[2] + 1.5], size: [...src.size] };
      store.project.map.objects.push(copy);
      store.touch();
      return copy;
    },

    removeObject(id) {
      const list = store.project.map.objects;
      const index = list.findIndex((o) => o.id === id);
      if (index >= 0) list.splice(index, 1);
      store.touch();
    },

    // --- текстуры ---
    setTexture(patch) {
      Object.assign(store.project.textures.floor, patch);
      store.touch();
    },

    // --- роботы ---
    setCharacter(key, patch) {
      const target = store.project.characters[key];
      if (!target) return;
      Object.assign(target, patch);
      store.touch();
    },

    addPart(key, shape = 'box') {
      const target = store.project.characters[key];
      if (!target || target.parts.length >= MAX_PARTS) return null;
      const part = {
        shape,
        size: shape === 'torus' ? [0.4, 0.04, 0.04] : [0.4, 0.4, 0.4],
        pos: [0, target.centerY, 0],
        rot: [0, 0, 0],
        color: target.bodyColor,
        glow: false,
        slot: 'body',
      };
      target.parts.push(part);
      store.touch();
      return part;
    },

    updatePart(key, index, patch) {
      const target = store.project.characters[key];
      if (!target || !target.parts[index]) return null;
      Object.assign(target.parts[index], patch);
      store.touch();
      return target.parts[index];
    },

    removePart(key, index) {
      const target = store.project.characters[key];
      if (!target) return;
      target.parts.splice(index, 1);
      store.touch();
    },
  };

  return store;
}

export { clamp, round, color, uid };
