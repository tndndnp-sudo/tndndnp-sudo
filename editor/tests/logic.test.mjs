// Логические тесты редактора «Грязь: Редактор».
// Запуск: node tests/logic.test.mjs  (из папки editor)
//
// Проверяем: нормализацию проекта, сохранение/чтение .txt, ограничения,
// работу CRUD-операций и то, что игра принимает наш экспорт без потерь.

import assert from 'node:assert/strict';

// --- заглушка localStorage (в Node его нет) ---
const memory = new Map();
globalThis.localStorage = {
  getItem: (key) => (memory.has(key) ? memory.get(key) : null),
  setItem: (key, value) => memory.set(key, String(value)),
  removeItem: (key) => memory.delete(key),
};

const templates = await import('../../game/src/content/templates.js');
const validate = await import('../../game/src/content/validate.js');
const texgen = await import('../../game/src/content/texgen.js');
const storeMod = await import('../src/store.js');
const format = await import('../src/format.js');

const {
  CONTENT_FORMAT,
  CONTENT_VERSION,
  CHARACTER_KEYS,
  PATTERNS,
  defaultPack,
} = templates;
const { sanitizePack } = validate;
const { drawFloorTexture } = texgen;
const {
  normalizePack,
  serialize,
  parse,
  fileName,
  createStore,
  OBJECT_TYPES,
  MAX_OBJECTS,
  MAX_PARTS,
} = storeMod;

// ------------------------------------------------------------------ харнесс

let passed = 0;
const failures = [];

function test(name, fn) {
  try {
    fn();
    passed += 1;
    console.log(`PASS — ${name}`);
  } catch (err) {
    failures.push(`${name}: ${err.message}`);
    console.log(`FAIL — ${name} :: ${err.message}`);
  }
}

const near = (a, b, eps = 0.001) => Math.abs(Number(a) - Number(b)) <= eps;

/** Заглушка 2D-контекста: запоминает, что именно рисовали. */
function stubCtx() {
  const calls = { fillRect: 0, stroke: 0, fill: 0, arc: 0, moveTo: 0, lineTo: 0, colors: [] };
  const ctx = {
    calls,
    fillStyle: '#000',
    strokeStyle: '#000',
    lineWidth: 1,
    lineCap: 'butt',
    globalAlpha: 1,
    shadowBlur: 0,
    shadowColor: '#000',
    createLinearGradient: () => ({ addColorStop: () => {} }),
    fillRect: () => {
      calls.fillRect += 1;
      calls.colors.push(ctx.fillStyle);
    },
    beginPath: () => {},
    closePath: () => {},
    moveTo: () => {
      calls.moveTo += 1;
    },
    lineTo: () => {
      calls.lineTo += 1;
    },
    stroke: () => {
      calls.stroke += 1;
      calls.colors.push(ctx.strokeStyle);
    },
    fill: () => {
      calls.fill += 1;
      calls.colors.push(ctx.fillStyle);
    },
    arc: () => {
      calls.arc += 1;
    },
  };
  return ctx;
}

// --------------------------------------------------------------- шаблоны

test('пакет по умолчанию: формат и версия', () => {
  const pack = defaultPack();
  assert.equal(pack.format, CONTENT_FORMAT);
  assert.equal(pack.version, CONTENT_VERSION);
  assert.ok(pack.name.length > 0);
});

test('пакет по умолчанию: три робота с деталями', () => {
  const pack = defaultPack();
  assert.deepEqual(Object.keys(pack.characters).sort(), [...CHARACTER_KEYS].sort());
  for (const key of CHARACTER_KEYS) {
    assert.ok(pack.characters[key].parts.length >= 5, `${key}: мало деталей`);
    assert.ok(pack.characters[key].hp > 0);
  }
});

test('пакет по умолчанию: пустые объекты = стандартная арена', () => {
  assert.equal(defaultPack().map.objects.length, 0);
});

test('defaultPack не делит состояние между копиями', () => {
  const a = defaultPack();
  a.characters.drone.parts[0].size[0] = 99;
  const b = defaultPack();
  assert.notEqual(b.characters.drone.parts[0].size[0], 99);
});

// ------------------------------------------------------------ нормализация

test('normalizePack(null) отдаёт заводской проект', () => {
  const pack = normalizePack(null);
  assert.equal(pack.format, CONTENT_FORMAT);
  assert.equal(pack.map.half, templates.DEFAULT_MAP.half);
});

test('normalizePack зажимает размеры арены', () => {
  const big = normalizePack({ map: { half: 999, wallHeight: 99, fog: 5 } });
  assert.equal(big.map.half, 40);
  assert.equal(big.map.wallHeight, 14);
  assert.equal(big.map.fog, 0.05);
  const small = normalizePack({ map: { half: -5, wallHeight: -1, fog: -1 } });
  assert.equal(small.map.half, 12);
  assert.equal(small.map.wallHeight, 3);
  assert.equal(small.map.fog, 0);
});

test('normalizePack чинит кривые цвета палитры', () => {
  const pack = normalizePack({ map: { palette: { wall: 'неон', sky: '#ABCDEF' } } });
  assert.equal(pack.map.palette.wall, templates.DEFAULT_MAP.palette.wall);
  assert.equal(pack.map.palette.sky, '#abcdef');
});

test('normalizePack чинит кольца спавна', () => {
  const pack = normalizePack({ map: { spawn: { startRadius: 1, ringStep: 99, rings: 99 } } });
  assert.equal(pack.map.spawn.startRadius, 3);
  assert.equal(pack.map.spawn.ringStep, 10);
  assert.equal(pack.map.spawn.rings, 6);
});

test('normalizePack: объект с неизвестным типом становится блоком', () => {
  const pack = normalizePack({ map: { objects: [{ type: 'дракон', pos: [1, 1, 2], size: [2, 2, 2] }] } });
  assert.equal(pack.map.objects.length, 1);
  assert.equal(pack.map.objects[0].type, 'box');
  assert.ok(pack.map.objects[0].id);
});

test('normalizePack зажимает размеры и поворот объектов', () => {
  const pack = normalizePack({
    map: { objects: [{ type: 'wall', pos: [0, 1, 0], size: [-1, 0.001, 99], rotY: 720, color: '#123456' }] },
  });
  const obj = pack.map.objects[0];
  assert.equal(obj.size[0], 0.02);
  assert.equal(obj.size[1], 0.02);
  assert.equal(obj.size[2], 20);
  assert.equal(obj.rot[0], 180);
  assert.equal(obj.color, '#123456');
});

test('normalizePack ограничивает количество объектов', () => {
  const many = Array.from({ length: MAX_OBJECTS + 30 }, (_, i) => ({ type: 'box', pos: [i % 10, 1, 0], size: [1, 1, 1] }));
  const pack = normalizePack({ map: { objects: many } });
  assert.equal(pack.map.objects.length, MAX_OBJECTS);
});

test('normalizePack: текстура и узор', () => {
  const bad = normalizePack({ textures: { floor: { pattern: 'радуга', cells: 999, glow: 5 } } });
  assert.equal(bad.textures.floor.pattern, templates.DEFAULT_TEXTURE.pattern);
  assert.equal(bad.textures.floor.cells, 48);
  assert.equal(bad.textures.floor.glow, 1);
  const good = normalizePack({ textures: { floor: { pattern: 'hex', cells: 8, base: '#101010', line: '#ff0000', glow: 0.25 } } });
  assert.equal(good.textures.floor.pattern, 'hex');
  assert.equal(good.textures.floor.cells, 8);
  assert.equal(good.textures.floor.line, '#ff0000');
});

test('normalizePack: детали робота чистятся', () => {
  const pack = normalizePack({
    characters: { drone: { hp: 5000, speed: 99, parts: [{ shape: 'пирамида', size: [1, 1, 1], pos: [0, 1, 0], slot: 'хвост', color: 'red' }] } },
  });
  const drone = pack.characters.drone;
  assert.equal(drone.hp, 2000);
  assert.equal(drone.speed, 14);
  assert.equal(drone.parts.length, 1);
  assert.equal(drone.parts[0].shape, 'box');
  assert.equal(drone.parts[0].slot, 'body');
  assert.match(drone.parts[0].color, /^#[0-9a-f]{6}$/);
});

test('normalizePack ограничивает количество деталей', () => {
  const parts = Array.from({ length: MAX_PARTS + 12 }, () => ({ shape: 'box', size: [1, 1, 1], pos: [0, 1, 0] }));
  const pack = normalizePack({ characters: { brute: { parts } } });
  assert.equal(pack.characters.brute.parts.length, MAX_PARTS);
});

test('normalizePack: пустой список деталей не ломает робота', () => {
  const pack = normalizePack({ characters: { shooter: { parts: [] } } });
  assert.ok(pack.characters.shooter.parts.length > 0, 'остались заводские детали');
});

// ----------------------------------------------------------- сериализация

test('serialize отдаёт читаемый JSON с форматом', () => {
  const text = serialize(defaultPack());
  assert.ok(text.startsWith('{'));
  assert.ok(text.includes('\n  "format": "gryaz-arena-content"'));
  const data = JSON.parse(text);
  assert.equal(data.format, CONTENT_FORMAT);
});

test('serialize не теряет имя проекта и дату', () => {
  const pack = defaultPack();
  pack.name = 'Моя арена';
  pack.created = '2026-01-01T00:00:00.000Z';
  const data = JSON.parse(serialize(pack));
  assert.equal(data.name, 'Моя арена');
  assert.equal(data.created, '2026-01-01T00:00:00.000Z');
});

test('serialize добавляет формат, если его не было', () => {
  const data = JSON.parse(serialize({ map: { half: 20 } }));
  assert.equal(data.format, CONTENT_FORMAT);
  assert.equal(data.map.half, 20);
});

test('файл называется .txt и содержит имя проекта', () => {
  const pack = defaultPack();
  pack.name = 'Ночной город 2';
  const name = fileName(pack);
  assert.ok(name.endsWith('.txt'), name);
  assert.ok(/^gryaz-content-[a-zа-я0-9-]+-\d{4}-\d{2}-\d{2}-\d{2}-\d{2}\.txt$/.test(name), name);
  assert.ok(name.includes('ночной-город-2'), name);
});

test('fileName не падает от странного имени', () => {
  const name = fileName({ name: '///' });
  assert.ok(name.endsWith('.txt'));
  assert.ok(name.startsWith('gryaz-content-'));
});

// ------------------------------------------------------------------ parse

test('parse отвергает пустоту и мусор', () => {
  assert.throws(() => parse(''), /пустой/i);
  assert.throws(() => parse('привет'), /не файл контента/i);
  assert.throws(() => parse('{"format":"gryaz-arena-content",'), /JSON/i);
});

test('parse отвергает чужой формат', () => {
  assert.throws(() => parse('{"format":"другая-игра"}'), /Неизвестный формат/i);
});

test('parse принимает файл без поля format', () => {
  const pack = parse('{"map":{"half":30}}');
  assert.equal(pack.map.half, 30);
});

test('round-trip: serialize → parse сохраняет арену', () => {
  const original = defaultPack();
  original.name = 'Тест';
  original.map.half = 27.5;
  original.map.wallHeight = 9.2;
  const objects = original.map.objects;
  objects.push({ id: 'a', type: 'crate', pos: [3, 0.7, -4], size: [1.4, 1.4, 1.4], rot: [45, 0, 0], color: '#241a2e', neon: true, collide: true });
  objects.push({ id: 'b', type: 'pillar', pos: [-6, 3, 2], size: [1.2, 6, 1.2], rot: [0, 0, 0], color: '#161d33', neon: false, collide: false });

  const restored = parse(serialize(original));
  assert.equal(restored.name, 'Тест');
  assert.equal(restored.map.half, 27.5);
  assert.equal(restored.map.wallHeight, 9.2);
  assert.equal(restored.map.objects.length, 2);
  assert.equal(restored.map.objects[0].rot[0], 45);
  assert.equal(restored.map.objects[1].collide, false);
  assert.equal(restored.map.objects[1].pos[0], -6);
});

test('round-trip: serialize → parse сохраняет робота', () => {
  const original = defaultPack();
  const brute = original.characters.brute;
  brute.hp = 321;
  brute.speed = 2.2;
  brute.damage = 33;
  brute.parts[0].size = [1.2, 1.1, 0.8];
  brute.parts[0].color = '#ff00aa';

  const restored = parse(serialize(original));
  const copy = restored.characters.brute;
  assert.equal(copy.hp, 321);
  assert.equal(near(copy.speed, 2.2), true);
  assert.equal(copy.damage, 33);
  assert.equal(near(copy.parts[0].size[0], 1.2), true);
  assert.equal(copy.parts[0].color, '#ff00aa');
});

// -------------------------------------------- совместимость с игрой (важно)

test('игра принимает экспорт редактора: карта', () => {
  const pack = defaultPack();
  pack.map.half = 30;
  pack.map.wallHeight = 8;
  pack.map.fog = 0.02;
  pack.map.palette.neon = '#ff0055';
  pack.map.spawn.rings = 4;
  pack.map.objects.push({ id: 'x', type: 'wall', pos: [2, 1.2, 3], size: [6, 2.4, 0.5], rot: [30, 0, 0], color: '#141a2e', neon: true, collide: true });

  const inGame = sanitizePack(JSON.parse(serialize(pack)), defaultPack());
  assert.equal(inGame.map.half, 30);
  assert.equal(inGame.map.wallHeight, 8);
  assert.equal(near(inGame.map.fog, 0.02), true);
  assert.equal(inGame.map.palette.neon, '#ff0055');
  assert.equal(inGame.map.spawn.rings, 4);
  assert.equal(inGame.map.objects.length, 1);
  // игра читает поворот объекта из поля rotY
  assert.equal(inGame.map.objects[0].rotY, 30);
  assert.equal(inGame.map.objects[0].neon, true);
});

test('игра принимает экспорт редактора: текстура и роботы', () => {
  const pack = defaultPack();
  pack.textures.floor = { pattern: 'stripes', base: '#0a0a12', line: '#ff2f7d', cells: 12, glow: 0.4 };
  pack.characters.drone.hp = 88;
  pack.characters.drone.parts = [
    { shape: 'icosa', size: [1, 1, 1], pos: [0, 1.3, 0], rot: [0, 0, 0], color: '#25121f', glow: false, slot: 'body' },
    { shape: 'torus', size: [0.5, 0.03, 0.03], pos: [0, 1.3, 0], rot: [90, 0, 0], color: '#ff2f7d', glow: true, slot: 'spin' },
  ];

  const inGame = sanitizePack(JSON.parse(serialize(pack)), defaultPack());
  assert.equal(inGame.textures.floor.pattern, 'stripes');
  assert.equal(inGame.textures.floor.cells, 12);
  assert.equal(inGame.characters.drone.hp, 88);
  assert.equal(inGame.characters.drone.parts.length, 2);
  assert.equal(inGame.characters.drone.parts[1].slot, 'spin');
  assert.equal(inGame.characters.drone.parts[1].glow, true);
});

test('мусорный .txt не роняет игру: остаются заводские значения', () => {
  const inGame = sanitizePack({ map: { half: 'много', objects: 'нет' }, characters: { drone: 5 } }, defaultPack());
  assert.equal(inGame.map.half, templates.DEFAULT_MAP.half);
  assert.equal(inGame.map.objects.length, 0);
  assert.ok(inGame.characters.drone.parts.length > 0);
});

// -------------------------------------------------------------- CRUD стора

function freshStore() {
  memory.clear();
  const store = createStore();
  store.load();
  return store;
}

test('store: добавление и удаление объекта', () => {
  const store = freshStore();
  const created = store.addObject('crate');
  assert.equal(store.project.map.objects.length, 1);
  assert.equal(created.type, 'crate');
  store.removeObject(created.id);
  assert.equal(store.project.map.objects.length, 0);
});

test('store: правка объекта не задевает другие', () => {
  const store = freshStore();
  const a = store.addObject('box');
  const b = store.addObject('pillar');
  store.updateObject(a.id, { pos: [5, 1, 5] });
  assert.deepEqual(a.pos, [5, 1, 5]);
  assert.deepEqual(b.pos, b.pos);
  assert.notDeepEqual(b.pos, [5, 1, 5]);
});

test('store: дубликат объекта смещён и имеет свой id', () => {
  const store = freshStore();
  const a = store.addObject('barrier');
  const copy = store.duplicateObject(a.id);
  assert.notEqual(copy.id, a.id);
  assert.notEqual(copy.pos[0], a.pos[0]);
  assert.equal(store.project.map.objects.length, 2);
});

test('store: лимит объектов', () => {
  const store = freshStore();
  for (let i = 0; i < MAX_OBJECTS; i++) store.addObject('box');
  assert.equal(store.addObject('box'), null);
  assert.equal(store.project.map.objects.length, MAX_OBJECTS);
});

test('store: детали робота — добавить, изменить, удалить', () => {
  const store = freshStore();
  const before = store.project.characters.shooter.parts.length;
  const part = store.addPart('shooter', 'cone');
  assert.equal(store.project.characters.shooter.parts.length, before + 1);
  assert.equal(part.shape, 'cone');
  store.updatePart('shooter', before, { size: [0.6, 1.2, 0.6], color: '#00ff00', glow: true });
  assert.equal(store.project.characters.shooter.parts[before].color, '#00ff00');
  store.removePart('shooter', before);
  assert.equal(store.project.characters.shooter.parts.length, before);
});

test('store: лимит деталей', () => {
  const store = freshStore();
  const robot = store.project.characters.brute;
  while (robot.parts.length < MAX_PARTS) robot.parts.push({ ...robot.parts[0] });
  assert.equal(store.addPart('brute', 'box'), null);
});

test('store: правки карты и палитры сливаются', () => {
  const store = freshStore();
  store.setMap({ half: 25 });
  store.setMap({ palette: { sky: '#000010' }, spawn: { rings: 2 } });
  assert.equal(store.project.map.half, 25);
  assert.equal(store.project.map.palette.sky, '#000010');
  assert.equal(store.project.map.palette.wall, templates.DEFAULT_MAP.palette.wall);
  assert.equal(store.project.map.spawn.rings, 2);
  assert.equal(store.project.map.spawn.startRadius, templates.DEFAULT_MAP.spawn.startRadius);
});

test('store: проект сохраняется в localStorage и читается обратно', () => {
  const store = freshStore();
  store.setMap({ half: 33 });
  store.addObject('wall');
  const again = createStore();
  again.load();
  assert.equal(again.project.map.half, 33);
  assert.equal(again.project.map.objects.length, 1);
  assert.equal(again.project.format, CONTENT_FORMAT);
});

test('store: сброс возвращает заводской проект', () => {
  const store = freshStore();
  store.setMap({ half: 39 });
  store.addObject('box');
  store.reset();
  assert.equal(store.project.map.half, templates.DEFAULT_MAP.half);
  assert.equal(store.project.map.objects.length, 0);
});

test('store: битые данные в localStorage не роняют редактор', () => {
  memory.set('gryaz-editor-project-v1', '{это не json');
  const store = createStore();
  store.load();
  assert.equal(store.project.map.half, templates.DEFAULT_MAP.half);
});

test('store: replace нормализует входящий пакет', () => {
  const store = freshStore();
  store.replace({ map: { half: 500 }, characters: { drone: { hp: 3 } } });
  assert.equal(store.project.map.half, 40);
  assert.equal(store.project.characters.drone.hp, 10);
});

test('все типы объектов имеют пресеты', () => {
  for (const [key, preset] of Object.entries(OBJECT_TYPES)) {
    assert.ok(preset.label, `${key}: нет подписи`);
    assert.equal(preset.size.length, 3);
    assert.match(preset.color, /^#[0-9a-f]{6}$/);
  }
});

// -------------------------------------------------------------- текстуры

test('drawFloorTexture рисует все узоры без ошибок', () => {
  for (const pattern of PATTERNS) {
    const ctx = stubCtx();
    drawFloorTexture(ctx, { pattern, base: '#0b1020', line: '#35f0ff', cells: 8, glow: 0.5 }, 256);
    assert.ok(ctx.calls.fillRect >= 1, `${pattern}: нет фона`);
  }
});

test('drawFloorTexture: узор влияет на рисунок', () => {
  const grid = stubCtx();
  drawFloorTexture(grid, { pattern: 'grid', cells: 8, glow: 0.5 }, 256);
  const dots = stubCtx();
  drawFloorTexture(dots, { pattern: 'dots', cells: 8, glow: 0.5 }, 256);
  assert.ok(grid.calls.stroke > 0, 'сетка рисует линии');
  assert.ok(dots.calls.arc > 0, 'точки рисуют окружности');
  assert.notEqual(grid.calls.stroke, dots.calls.stroke);
});

test('drawFloorTexture: больше клеток — больше линий', () => {
  const few = stubCtx();
  drawFloorTexture(few, { pattern: 'grid', cells: 4, glow: 0.5 }, 256);
  const many = stubCtx();
  drawFloorTexture(many, { pattern: 'grid', cells: 12, glow: 0.5 }, 256);
  assert.ok(many.calls.stroke > few.calls.stroke);
});

test('drawFloorTexture: цвета попадают в контекст', () => {
  const ctx = stubCtx();
  drawFloorTexture(ctx, { pattern: 'grid', base: '#0b1020', line: '#ff2f7d', cells: 6, glow: 0.5 }, 128);
  const joined = ctx.calls.colors.join(' ');
  assert.ok(/255,\s*47,\s*125/.test(joined), 'в рисунке есть цвет линий');
});

test('drawFloorTexture: мусор в настройках не роняет рендер', () => {
  const ctx = stubCtx();
  drawFloorTexture(ctx, { pattern: '???', cells: 'нет', glow: 'тоже', base: 42, line: null }, 128);
  assert.ok(ctx.calls.fillRect >= 1);
});

// ------------------------------------------------------------------ формат

test('sizeFields подсказывает поля под форму', () => {
  assert.equal(format.sizeFields('box').length, 3);
  assert.equal(format.sizeFields('sphere').length, 1);
  assert.equal(format.sizeFields('cylinder').length, 2);
  assert.deepEqual(format.sizeFields('torus').map((f) => f.label), ['Радиус', 'Толщина']);
});

test('fmt убирает лишние нули', () => {
  assert.equal(format.fmt(2, 2), '2');
  assert.equal(format.fmt(2.5, 2), '2.5');
  assert.equal(format.fmt('abc', 2), '0');
  assert.equal(format.fmt(1.239, 2), '1.24');
});

test('подписи объектов и деталей понятные', () => {
  assert.equal(format.objectLabel('pillar'), 'Колонна');
  assert.equal(format.objectLabel('неизвестно'), 'Объект');
  assert.equal(format.partSummary({ shape: 'torus', slot: 'spin' }), 'Кольцо · Вращение');
  assert.equal(format.objectSummary({ pos: [1.5, 0, -2] }), '1.5 · -2');
  assert.equal(format.sizeText([1, 2.5, 0.5]), '1×2.5×0.5');
});

test('parseNumber понимает запятую и границы', () => {
  assert.equal(format.parseNumber('2,5', 0, 10, 1), 2.5);
  assert.equal(format.parseNumber('99', 0, 10, 1), 10);
  assert.equal(format.parseNumber('abc', 0, 10, 1), 1);
  assert.equal(format.parseNumber('', 0, 10, 3), 3);
});

test('packStats считает объекты и детали', () => {
  const pack = defaultPack();
  pack.map.objects.push({ type: 'box', pos: [0, 1, 0], size: [1, 1, 1], rot: [0, 0, 0], color: '#111111' });
  const stats = format.packStats(pack);
  assert.equal(stats.objects, 1);
  assert.equal(stats.robots, CHARACTER_KEYS.length);
  let manual = 0;
  for (const key of CHARACTER_KEYS) manual += pack.characters[key].parts.length;
  assert.equal(stats.parts, manual);
});

// ------------------------------------------------------------------ итог

console.log('');
if (failures.length) {
  console.log(`провалено: ${failures.length}`);
  for (const line of failures) console.log(` - ${line}`);
  console.log(`итого: ${passed}/${passed + failures.length} проверок пройдено`);
  process.exit(1);
} else {
  console.log(`итого: ${passed}/${passed} проверок пройдено`);
}
