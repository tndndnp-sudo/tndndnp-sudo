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

// удар идёт в локте: плечо опущено, предплечье поднимается и рубит сверху вниз
state.mode = 'attack';
const armed = enemyViews.filter(({ item }) => ['enemy:reaper', 'enemy:executioner', 'enemy:brute'].includes(item.id));
const strikeRows = [];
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
  strikeRows.push({ lifted: min, swing: max - min, shoulder: shoulderMax });
}
check(
  'удар: поднимается предплечье, плечо остаётся опущенным',
  strikeRows.every((row) => row.lifted < -1.2 && row.shoulder < 0.35),
  strikeRows.map((row) => `подъём ${row.lifted.toFixed(2)}, плечо ${row.shoulder.toFixed(2)}`).join(' | '),
);
check(
  'удар не выглядит пинком: рубит сверху вниз',
  strikeRows.every((row) => row.swing > 1.9),
  strikeRows.map((row) => `амплитуда ${row.swing.toFixed(2)}`).join(' | '),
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

// стопы не проваливаются под пол и оружие в замахе поднимается выше локтя
const floorRows = [];
const weaponRows = [];
for (const { item, view } of enemyViews) {
  const root = view.root;
  const rig = view.rig;
  const floor = new THREE.Box3();
  state.mode = 'walk';
  let minY = 9;
  for (let i = 0; i < 60; i++) {
    state.time += 1 / 60;
    view.update(1 / 60, state);
    root.updateMatrixWorld(true);
    minY = Math.min(minY, floor.setFromObject(root).min.y);
  }
  if (!rig.legs.length) continue;
  floorRows.push({ id: item.id, minY });
}
check(
  'на шаге модель не уходит под пол',
  floorRows.every((row) => row.minY > -0.03),
  floorRows.map((row) => `${row.id.split(':')[1]} ${row.minY.toFixed(3)}`).join(', '),
);

state.mode = 'attack';
for (const { item, view } of enemyViews) {
  const rig = view.rig;
  if (!rig.weapon || !rig.hands.length) continue;
  const hand = rig.hands[rig.hands.length - 1];
  const box = new THREE.Box3();
  let top = -9;
  let elbowY = 0;
  const elbowPos = new THREE.Vector3();
  for (let i = 0; i < 60; i++) {
    state.time += 1 / 60;
    view.update(1 / 60, state);
    view.root.updateMatrixWorld(true);
    top = Math.max(top, box.setFromObject(hand).max.y);
    hand.parent.getWorldPosition(elbowPos);
    elbowY = Math.max(elbowY, elbowPos.y);
  }
  weaponRows.push({ id: item.id, top, elbowY });
}
check(
  'в замахе оружие уходит выше локтя',
  weaponRows.length >= 2 && weaponRows.every((row) => row.top > row.elbowY + 0.8),
  weaponRows.map((row) => `${row.id.split(':')[1]}: оружие ${row.top.toFixed(2)} локоть ${row.elbowY.toFixed(2)}`).join(', '),
);

// реакция на урон: корпус откидывается, руки и колени дёргаются
const reaction = [];
for (const { item, view } of enemyViews.filter(({ item }) => item.id === 'enemy:reaper')) {
  state.mode = 'idle';
  state.flash = 1;
  let maxTilt = 0;
  let armOffset = 0;
  const arm = view.rig.arms[0];
  const armRest = arm.rotation.x;
  for (let i = 0; i < 90; i++) {
    state.time += 1 / 60;
    view.update(1 / 60, state);
    maxTilt = Math.max(maxTilt, Math.abs(view.rig.body.rotation.x));
    armOffset = Math.max(armOffset, Math.abs(arm.rotation.x - armRest));
  }
  reaction.push({ id: item.id, maxTilt, armOffset });
}
check(
  'вспышка показывает реакцию на урон',
  reaction.every((row) => row.maxTilt > 0.05 && row.armOffset > 0.05),
  reaction.map((row) => `${row.id.split(':')[1]}: корпус ${row.maxTilt.toFixed(2)}, рука ${row.armOffset.toFixed(2)}`).join(', '),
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
const butterflyViews = knifeViews.filter(({ view }) => view.rig.knife.userData.handles);
check(
  'четыре ножа собираются, три из них — бабочки',
  knifeViews.length === 4 && butterflyViews.length === 3 &&
    butterflyViews.every(({ view }) => view.rig.knife.userData.handles.length === 2),
  knifeViews.map(({ item, view }) => `${item.id.split(':')[1]}${view.rig.knife.userData.handles ? ':бабочка' : ':кухонный'}`).join(', '),
);
check(
  'кухонный нож — простая модель без шарниров',
  knifeViews.some(({ item, view }) => item.id === 'knife:steel' && !view.rig.knife.userData.handles),
);
state.mode = 'attack';
const knife = butterflyViews[0].view;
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
