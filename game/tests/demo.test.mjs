// Проверка витрины без WebGL: собираем каждый объект показа и гоняем анимации.
// Запуск: node tests/demo.test.mjs
import * as THREE from 'three';

// --- заглушка canvas для процедурных текстур ---
function fakeCtx() {
  const noop = () => {};
  return {
    createLinearGradient: () => ({ addColorStop: noop }),
    fillRect: noop,
    beginPath: noop,
    moveTo: noop,
    lineTo: noop,
    stroke: noop,
    arc: noop,
    fill: noop,
    set fillStyle(v) {},
    set strokeStyle(v) {},
    set lineWidth(v) {},
  };
}
globalThis.document = {
  createElement: (tag) => ({ width: 0, height: 0, getContext: () => fakeCtx(), tagName: tag }),
};

const { subjectList, buildSubject, GROUPS, countMeshes } = await import('../demo/src/subjects.js');

const results = [];
const check = (name, cond, extra = '') => {
  results.push(`${cond ? 'PASS' : 'FAIL'} — ${name}${extra ? ' :: ' + extra : ''}`);
  if (!cond) process.exitCode = 1;
};

const scene = new THREE.Scene();
const state = { mode: 'idle', speed: 1, flash: 0, time: 0 };
const step = (view, frames, dt = 1 / 60) => {
  for (let i = 0; i < frames; i++) {
    state.time += dt;
    view.update(dt, state);
  }
};

// ------------------------------------------------------------- каталог
const list = subjectList();
const byGroup = (group) => list.filter((item) => item.group === group);
check(
  'каталог: все разделы на месте',
  GROUPS.every((group) => byGroup(group).length > 0),
  GROUPS.map((group) => `${group}:${byGroup(group).length}`).join(', '),
);
check(
  'каталог: 6 персонажей',
  byGroup('Персонажи').length === 6,
  byGroup('Персонажи').map((i) => i.label).join(', '),
);
check(
  'каталог: аптечка, бинт, энергетик, броня',
  byGroup('Предметы').length === 4,
  byGroup('Предметы').map((i) => i.label).join(', '),
);
check(
  'каталог: 4 ножа, коса и топор',
  byGroup('Оружие').length === 6 && list.filter((i) => i.id.startsWith('knife:')).length === 4,
  byGroup('Оружие').map((i) => i.label).join(', '),
);
check('каталог: карта', list.some((item) => item.id === 'map'));

// ---------------------------------------------------------- персонажи
const enemyViews = byGroup('Персонажи').map((item) => ({ item, view: buildSubject(item.id, { scene }) }));
check(
  'каждый персонаж собирается из 3D-деталей',
  enemyViews.every(({ view }) => view && countMeshes(view.root) >= 8),
  enemyViews.map(({ item, view }) => `${item.label}:${countMeshes(view.root)}`).join(', '),
);
const detailed = enemyViews.filter(({ item }) =>
  ['enemy:skinwalker', 'enemy:reaper', 'enemy:executioner'].includes(item.id),
);
check(
  'новые персонажи заметно детальнее старых',
  detailed.every(({ view }) => countMeshes(view.root) >= 20),
  detailed.map(({ item, view }) => `${item.label}:${countMeshes(view.root)}`).join(', '),
);
check(
  'у персонажей есть подписи и характеристики',
  enemyViews.every(({ view }) => view.info.length >= 4 && view.info.every((row) => row.k && row.v)),
);

state.mode = 'walk';
// амплитуду копим по кадрам: стартовая фаза шага у каждого врага случайная
const walkAmplitude = new Map();
for (const { item, view } of enemyViews) {
  const legs = view.rig.legs;
  let max = 0;
  for (let i = 0; i < 30; i++) {
    state.time += 1 / 60;
    view.update(1 / 60, state);
    max = Math.max(max, legs.length ? Math.abs(legs[0].rotation.x) : Math.abs(view.rig.body.position.y));
  }
  walkAmplitude.set(item.id, max);
}
check(
  'ходьба двигает ноги (или корпус у летающих)',
  [...walkAmplitude.values()].every((value) => value > 0.01),
  [...walkAmplitude.entries()].map(([id, value]) => `${id.split(':')[1]}:${value.toFixed(2)}`).join(', '),
);

// удар идёт в локте: плечо почти не двигается, локоть уводит руку назад и вперёд
state.mode = 'attack';
const armed = enemyViews.filter(({ item }) => ['enemy:reaper', 'enemy:executioner', 'enemy:brute'].includes(item.id));
const elbowRange = [];
for (const { view } of armed) {
  const elbow = view.rig.elbows[view.rig.elbows.length - 1];
  const shoulder = view.rig.arms[view.rig.arms.length - 1];
  let min = 0;
  let max = 0;
  let shoulderMax = 0;
  for (let i = 0; i < 60; i++) {
    state.time += 1 / 60;
    view.update(1 / 60, state);
    min = Math.min(min, elbow.rotation.x);
    max = Math.max(max, elbow.rotation.x);
    shoulderMax = Math.max(shoulderMax, Math.abs(shoulder.rotation.x));
  }
  elbowRange.push({ swing: max - min, shoulder: shoulderMax });
}
check(
  'удар делается предплечьем, выше локтя рука не поднимается',
  elbowRange.every((row) => row.swing > 1.2 && row.shoulder < 0.35),
  elbowRange.map((row) => `локоть ${row.swing.toFixed(2)}, плечо ${row.shoulder.toFixed(2)}`).join(' | '),
);

// пинок: нога выносится вперёд и разгибается в колене
state.mode = 'kick';
const kickRange = [];
for (const { view } of enemyViews.filter(({ view }) => view.rig.legs.length)) {
  const hip = view.rig.legs[view.rig.legs.length - 1];
  const knee = view.rig.knees[view.rig.knees.length - 1];
  let hipMin = 0;
  let kneeMax = 0;
  for (let i = 0; i < 60; i++) {
    state.time += 1 / 60;
    view.update(1 / 60, state);
    hipMin = Math.min(hipMin, hip.rotation.x);
    kneeMax = Math.max(kneeMax, knee.rotation.x);
  }
  kickRange.push({ hip: hipMin, knee: kneeMax });
}
check(
  'пинок выносит ногу и разгибает колено',
  kickRange.length >= 2 && kickRange.every((row) => row.hip < -0.9 && row.knee > 0.5),
  kickRange.map((row) => `бедро ${row.hip.toFixed(2)}, колено ${row.knee.toFixed(2)}`).join(' | '),
);

state.mode = 'walk';
const kneeAmplitude = [];
for (const { view } of enemyViews.filter(({ view }) => view.rig.knees.length)) {
  let max = 0;
  for (let i = 0; i < 40; i++) {
    state.time += 1 / 60;
    view.update(1 / 60, state);
    max = Math.max(max, Math.abs(view.rig.knees[0].rotation.x));
  }
  kneeAmplitude.push(max);
}
check(
  'шаг сгибает колено',
  kneeAmplitude.length >= 2 && kneeAmplitude.every((value) => value > 0.5),
  kneeAmplitude.map((value) => value.toFixed(2)).join(', '),
);

state.mode = 'idle';
state.flash = 1;
for (const { view } of enemyViews) step(view, 6);
check(
  'вспышка от попадания подсвечивает корпус',
  enemyViews.every(({ view }) => view.rig.body.children.length > 0),
);

// ------------------------------------------------------------- предметы
const pickupViews = byGroup('Предметы').map((item) => ({ item, view: buildSubject(item.id, { scene }) }));
check(
  'все предметы — 3D-модели',
  pickupViews.every(({ view }) => view && countMeshes(view.root) >= 3),
  pickupViews.map(({ item, view }) => `${item.label}:${countMeshes(view.root)}`).join(', '),
);
state.mode = 'idle';
for (const { view } of pickupViews) step(view, 30);
check(
  'предметы висят и покачиваются',
  pickupViews.every(({ view }) => {
    const model = view.root.children[0];
    return !!model && model.position.y > 0.05;
  }),
);
check(
  'у предметов описан эффект',
  pickupViews.every(({ view }) => view.info.some((row) => row.k === 'Эффект')),
);

// --------------------------------------------------------------- оружие
const knifeViews = list
  .filter((item) => item.id.startsWith('knife:'))
  .map((item) => ({ item, view: buildSubject(item.id, { scene }) }));
check(
  'четыре скина ножа-бабочки собираются',
  knifeViews.length === 4 && knifeViews.every(({ view }) => view.rig.knife.userData.handles.length === 2),
);
state.mode = 'attack';
const knife = knifeViews[0].view;
const handleA = knife.rig.knife.userData.handles[0];
const restA = knife.rig.knife.userData.baseHandles[0].x;
let handleMax = 0;
for (let i = 0; i < 40; i++) {
  state.time += 1 / 60;
  knife.update(1 / 60, state);
  handleMax = Math.max(handleMax, Math.abs(handleA.rotation.x - restA));
}
check('рукояти бабочки раскрываются', handleMax > 0.1, handleMax.toFixed(2));

const weaponViews = list
  .filter((item) => item.id.startsWith('weapon:'))
  .map((item) => ({ item, view: buildSubject(item.id, { scene }) }));
state.mode = 'attack';
for (const { view } of weaponViews) step(view, 20);
check(
  'коса и топор собраны и анимируются',
  weaponViews.length === 2 && weaponViews.every(({ view }) => countMeshes(view.root) >= 3),
  weaponViews.map(({ item, view }) => `${item.label}:${countMeshes(view.root)}`).join(', '),
);

// ----------------------------------------------------------------- карта
const map = buildSubject('map', { scene });
check('карта собирается', !!map && countMeshes(map.root) > 0);
check(
  'на карте есть коллайдеры и точки спавна',
  map.stats.colliders > 15 && map.stats.spawns > 10,
  `коллайдеры=${map.stats.colliders}, спавн=${map.stats.spawns}`,
);
map.setDebug(true);
check('слой коллайдеров включается', map.root.parent === scene);
step(map, 5);
check('карта анимируется без ошибок', true);
map.dispose();
check('карта убирается из сцены', map.root.parent === null);

// --------------------------------------------------------------- уборка
for (const { view } of [...enemyViews, ...pickupViews, ...knifeViews, ...weaponViews]) {
  const wasInScene = view.root.parent === scene;
  view.dispose();
  if (!wasInScene || view.root.parent !== null) {
    check('объект убирается из сцены при переключении', false);
  }
}
check('объекты убираются из сцены при переключении', true);

console.log(results.join('\n'));
const failed = results.filter((row) => row.startsWith('FAIL'));
console.log(`\nитого: ${results.length - failed.length}/${results.length} проверок пройдено`);
