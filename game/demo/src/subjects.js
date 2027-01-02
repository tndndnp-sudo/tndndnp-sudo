// Витрина: собирает объекты показа из тех же моделей, что и игра.
// Ничего не рисует в DOM — только three.js, поэтому модуль можно проверять в node.

import * as THREE from 'three';
import { ENEMY_TYPES, EnemyManager } from '../../src/enemies.js';
import { buildWorld } from '../../src/world.js';
import { buildPickupModel } from '../../src/models/pickups.js';
import { buildKnife, KNIFE_SKINS } from '../../src/models/knife.js';
import { buildScythe, buildAxe } from '../../src/models/weapons.js';
import { CONFIG } from '../../src/config.js';

/** Заглушки: витрине не нужны звук, частицы и физика — только модели. */
const stubEffects = { spawnBeam() {}, burst() {}, flash() {} };
const stubWorld = { colliders: [], spawnCandidates: [], half: CONFIG.arena.half };

const ENEMY_ORDER = ['drone', 'shooter', 'brute', 'skinwalker', 'reaper', 'executioner'];

// В игре остались только два предмета: аптечка и энергетик из магазина.
// Броня убрана, бинт больше не выпадает — модели остались, но в каталог не идут.
const PICKUP_META = {
  health: { label: 'Аптечка', accent: 0x3bffa2, note: '+50 HP' },
  energy: { label: 'Энергетик', accent: 0x35f0ff, note: '+50 к шкале' },
};

export const GROUPS = ['Персонажи', 'Предметы', 'Оружие', 'Карта'];

/** Список всего, что можно показать. */
export function subjectList() {
  const list = [];
  for (const type of ENEMY_ORDER) {
    const def = ENEMY_TYPES[type];
    list.push({ id: `enemy:${type}`, group: 'Персонажи', label: def.label });
  }
  for (const [kind, meta] of Object.entries(PICKUP_META)) {
    list.push({ id: `pickup:${kind}`, group: 'Предметы', label: meta.label });
  }
  for (const skin of KNIFE_SKINS) {
    list.push({ id: `knife:${skin.key}`, group: 'Оружие', label: `Нож · ${skin.label}` });
  }
  list.push({ id: 'weapon:scythe', group: 'Оружие', label: 'Коса жнеца' });
  list.push({ id: 'weapon:axe', group: 'Оружие', label: 'Топор палача' });
  list.push({ id: 'map', group: 'Карта', label: 'Арена' });
  return list;
}

export function countMeshes(root) {
  let n = 0;
  root.traverse((node) => {
    if (node.isMesh) n += 1;
  });
  return n;
}

export function countTriangles(root) {
  let n = 0;
  root.traverse((node) => {
    if (!node.isMesh || !node.geometry) return;
    const geo = node.geometry;
    n += (geo.index ? geo.index.count : geo.attributes.position.count) / 3;
  });
  return Math.round(n);
}

/**
 * Кривая удара: плечо опущено, поднимается только предплечье —
 * рука с оружием уходит вверх, затем рубит вниз.
 */
function strikeAngle(t) {
  if (t < 0.42) return 0.12 - 2.05 * (t / 0.42);
  if (t < 0.58) return -1.93 + 1.85 * ((t - 0.42) / 0.16);
  return -0.08 + 0.2 * ((t - 0.58) / 0.42);
}

/** Доворот кисти: в замахе оружие поднимается клинком вверх, на ударе рубит вниз. */
function strikeWrist(t) {
  if (t < 0.42) return 1.33 * (t / 0.42);
  if (t < 0.58) return 1.33 + 0.75 * ((t - 0.42) / 0.16);
  return 2.08 * (1 - (t - 0.58) / 0.42);
}

// ------------------------------------------------------------------ персонажи

function buildEnemySubject(type, ctx) {
  const def = ENEMY_TYPES[type];
  const manager = new EnemyManager(ctx.scene, stubEffects, null, stubWorld);
  const enemy = manager.spawnEnemy(type, new THREE.Vector3(0, 0, 0));
  enemy.group.scale.setScalar(1);
  enemy.group.position.set(0, 0, 0);
  enemy.group.rotation.set(0, 0, 0);

  // врага переносим в собственный контейнер: так удобнее крутить витрину
  const root = new THREE.Group();
  ctx.scene.add(root);
  root.add(enemy.group);

  const weaponArm = enemy.arms.length ? enemy.arms[enemy.arms.length - 1] : null;
  const weaponElbow = enemy.elbows.length ? enemy.elbows[enemy.elbows.length - 1] : null;
  const soldier = !!weaponArm && type !== 'drone' && type !== 'shooter';
  let attackClock = 0;
  let hurtClock = 0;

  const update = (dt, state) => {
    const rate = state.speed;
    const walking = state.mode === 'walk';
    const striking = state.mode === 'attack' && soldier;
    enemy.walkPhase += dt * (walking ? 8.6 : 1.6) * rate;

    // ходьба: бедро качает, колено сгибает голень, ступня остаётся ровной
    const legSwing = walking ? 0.62 : 0.05;
    for (let i = 0; i < enemy.legs.length; i++) {
      enemy.legs[i].rotation.x = Math.sin(enemy.walkPhase + i * Math.PI) * legSwing;
    }
    for (let i = 0; i < enemy.knees.length; i++) {
      const phase = enemy.walkPhase + i * Math.PI;
      const bend = walking ? Math.max(0, -Math.sin(phase - 0.5)) * 1.05 : 0.04;
      const hip = enemy.legs[i] ? enemy.legs[i].rotation.x : 0;
      enemy.knees[i].rotation.x = bend;
      // ступня остаётся ровной: гасим наклон бедра и колена, иначе носок
      // уходит под пол на середине шага
      if (enemy.ankles[i]) enemy.ankles[i].rotation.x = -(hip + bend) * 0.92;
    }

    // руки висят у бедра: выше локтя ничего не поднимается
    const armSwing = walking ? 0.26 : 0.05;
    for (let i = 0; i < enemy.arms.length; i++) {
      enemy.arms[i].rotation.x = -Math.sin(enemy.walkPhase + i * Math.PI) * armSwing;
      enemy.arms[i].rotation.z = 0;
    }
    for (let i = 0; i < enemy.elbows.length; i++) {
      enemy.elbows[i].rotation.x = 0.14 + Math.abs(Math.sin(enemy.walkPhase + i * Math.PI)) * 0.2;
    }

    // удар: плечо почти на месте, работает локоть — рука идёт назад и бьёт вперёд
    if (striking) {
      attackClock = (attackClock + dt * 1.2 * rate) % 1;
      const angle = strikeAngle(attackClock);
      if (weaponElbow) weaponElbow.rotation.x = angle;
      if (weaponArm) {
        // плечо остаётся опущенным — весь вынос делает предплечье
        weaponArm.rotation.x = -0.06;
        weaponArm.rotation.z = 0;
      }
      if (enemy.elbows.length > 1) enemy.elbows[0].rotation.x = 0.35;
      if (enemy.weapon && enemy.hands && enemy.hands.length) {
        enemy.hands[enemy.hands.length - 1].rotation.x = strikeWrist(attackClock);
      }
    } else {
      attackClock = 0;
    }

    for (const spinner of enemy.spinners) spinner.rotation.z += dt * rate * 7;

    // парение у летающих, шаг у остальных
    const bob = def.flying
      ? Math.sin(state.time * 2.4) * 0.09
      : Math.abs(Math.sin(enemy.walkPhase)) * (walking ? 0.06 : 0.015);
    enemy.group.position.y = bob;

    // получение урона: кнопка «ВСПЫШКА» показывает и реакцию — корпус
    // откидывается, руки взлетают, колени подгибаются
    enemy.group.rotation.x = 0;
    if (state.flash > 0) {
      hurtClock = (hurtClock + dt * rate) % 1.2;
      const punch = Math.max(0, Math.sin((hurtClock / 1.2) * Math.PI * 2)) * 0.42;
      if (punch > 0.001) {
        enemy.group.rotation.x = punch * 0.42;
        enemy.group.position.y = bob - punch * 0.05;
        for (const arm of enemy.arms) arm.rotation.x -= punch * 0.55;
        for (const knee of enemy.knees) knee.rotation.x += punch * 0.5;
      }
    }

    // подсветка от попадания
    enemy.bodyMat.emissiveIntensity = state.flash > 0 ? 0.22 + state.flash * 8 : 0.22;
  };

  const info = [
    { k: 'HP', v: String(enemy.maxHp) },
    { k: 'Скорость', v: enemy.speed.toFixed(2) },
    { k: 'Урон', v: String(def.damage) },
    { k: 'Меши', v: String(countMeshes(root)) },
    { k: 'Треугольники', v: String(countTriangles(root)) },
  ];
  if (def.reach) info.push({ k: 'Дистанция', v: def.reach.toFixed(2) });
  if (def.flying) info.push({ k: 'Полёт', v: 'да' });

  return {
    kind: 'enemy',
    root,
    label: def.label,
    accent: def.accent,
    camera: { distance: def.hp > 300 ? 6.4 : 5.6, min: 2.2, max: 14, targetY: 1.45 },
    // шарниры модели: витрина анимирует их напрямую
    rig: {
      legs: enemy.legs,
      arms: enemy.arms,
      knees: enemy.knees,
      elbows: enemy.elbows,
      ankles: enemy.ankles,
      hands: enemy.hands || [],
      body: enemy.group,
      spinners: enemy.spinners,
      weapon: enemy.weapon || null,
    },
    info,
    update,
    dispose() {
      manager.reset();
      ctx.scene.remove(root);
    },
  };
}

// ------------------------------------------------------------------- предметы

function buildPickupSubject(kind, ctx) {
  const meta = PICKUP_META[kind];
  const root = new THREE.Group();
  ctx.scene.add(root);
  const model = buildPickupModel(kind);
  if (model) root.add(model);

  const base = new THREE.Group();
  root.add(base);

  let phase = 0;
  const update = (dt, state) => {
    phase += dt * state.speed;
    if (model) {
      model.position.y = 0.16 + Math.sin(phase * 2) * 0.05;
      model.rotation.y += dt * state.speed * 1.1;
      model.scale.setScalar(state.flash > 0 ? 1 + state.flash * 0.25 : 1);
    }
  };

  const info = [
    { k: 'Эффект', v: meta.note },
    { k: 'Меши', v: String(countMeshes(root)) },
    { k: 'Треугольники', v: String(countTriangles(root)) },
    { k: 'Подбор', v: '1.3 м' },
  ];

  return {
    kind: 'pickup',
    root,
    label: meta.label,
    accent: meta.accent,
    camera: { distance: 1.5, min: 0.6, max: 5, targetY: 0.35 },
    info,
    update,
    dispose() {
      ctx.scene.remove(root);
    },
  };
}

// -------------------------------------------------------------------- оружие

function buildKnifeSubject(skinKey, ctx) {
  const skin = KNIFE_SKINS.find((s) => s.key === skinKey) || KNIFE_SKINS[0];
  const root = new THREE.Group();
  ctx.scene.add(root);
  const knife = buildKnife(skinKey);
  root.add(knife);

  let flip = 1;
  const update = (dt, state) => {
    flip = Math.max(0, flip - dt * state.speed * (state.mode === 'attack' ? 1.5 : 0.7));
    if (flip <= 0) flip = state.mode === 'attack' ? 1 : flip;
    const handles = knife.userData.handles;
    if (handles) {
      const [handleA, handleB] = handles;
      const [baseA, baseB] = knife.userData.baseHandles;
      const swing = Math.sin(flip * Math.PI);
      handleA.rotation.x = baseA.x + swing * 1.35;
      handleB.rotation.x = baseB.x - swing * 1.35;
    }
    knife.rotation.y += dt * 0.35 * state.speed;
    knife.rotation.z = Math.sin(state.time * 0.9) * 0.12;
    if (state.flash > 0) knife.scale.setScalar(1 + state.flash * 0.08);
    else knife.scale.setScalar(1);
  };

  const info = [
    { k: 'Скин', v: skin.label },
    { k: 'Клинок', v: `#${skin.blade.toString(16).padStart(6, '0')}` },
    { k: 'Рукояти', v: `#${skin.handleA.toString(16).padStart(6, '0')} / #${skin.handleB.toString(16).padStart(6, '0')}` },
    { k: 'Способность', v: skin.perkTitle },
    { k: 'Меши', v: String(countMeshes(root)) },
    { k: 'Треугольники', v: String(countTriangles(root)) },
  ];

  return {
    kind: 'knife',
    root,
    label: `Нож · ${skin.label}`,
    accent: skin.accent,
    rig: { knife },
    camera: { distance: 0.95, min: 0.4, max: 3, targetY: 0 },
    info,
    update,
    dispose() {
      ctx.scene.remove(root);
    },
  };
}

function buildWeaponSubject(kind, ctx) {
  const root = new THREE.Group();
  ctx.scene.add(root);
  const glow = new THREE.Group();
  root.add(glow);

  let model = null;
  let accent = 0xff8a3d;
  if (kind === 'scythe') {
    model = buildScythe(0x8dff7a);
    accent = 0x8dff7a;
  } else {
    model = buildAxe();
    accent = 0xff8a3d;
  }
  glow.add(model);
  glow.rotation.z = 0.2;

  let phase = 0;
  const update = (dt, state) => {
    phase += dt * state.speed;
    glow.rotation.y += dt * 0.55 * state.speed;
    glow.position.y = Math.sin(phase) * 0.06;
    // «замах»: при атаке оружие уходит в дугу
    const swing = state.mode === 'attack' ? Math.sin(phase * 2.2) * 0.5 : 0;
    glow.rotation.z = 0.2 + swing;
    if (state.flash > 0) glow.scale.setScalar(1 + state.flash * 0.1);
    else glow.scale.setScalar(1);
  };

  const info = [
    { k: 'В руках', v: kind === 'scythe' ? 'Жнец' : 'Палач' },
    { k: 'Меши', v: String(countMeshes(root)) },
    { k: 'Треугольники', v: String(countTriangles(root)) },
  ];

  return {
    kind: 'weapon',
    root,
    label: kind === 'scythe' ? 'Коса жнеца' : 'Топор палача',
    accent,
    camera: { distance: kind === 'scythe' ? 2.6 : 2.0, min: 0.8, max: 6, targetY: kind === 'scythe' ? 0.9 : 0.5 },
    info,
    update,
    dispose() {
      ctx.scene.remove(root);
    },
  };
}

// ---------------------------------------------------------------------- карта

function buildMapSubject(ctx) {
  // мир добавляет в сцену не только root, но и свет со звёздами:
  // запоминаем, что появилось, чтобы убрать всё при переключении
  const before = new Set(ctx.scene.children);
  const world = buildWorld(ctx.scene, { shadows: true });
  const added = ctx.scene.children.filter((child) => !before.has(child));

  // слой служебный: коллайдеры и точки спавна (включается кнопкой)
  const debug = new THREE.Group();
  debug.visible = false;
  ctx.scene.add(debug);

  const boxMat = new THREE.LineBasicMaterial({ color: 0x3bffa2, transparent: true, opacity: 0.7 });
  for (const c of world.colliders) {
    const w = c.maxX - c.minX;
    const d = c.maxZ - c.minZ;
    const geo = new THREE.BoxGeometry(w, 1.6, d);
    const edges = new THREE.LineSegments(new THREE.EdgesGeometry(geo), boxMat);
    edges.position.set((c.minX + c.maxX) / 2, 0.8, (c.minZ + c.maxZ) / 2);
    debug.add(edges);
    geo.dispose();
  }

  const spawnGeo = new THREE.OctahedronGeometry(0.22, 0);
  const spawnMat = new THREE.MeshBasicMaterial({ color: 0xff5fa2, transparent: true, opacity: 0.9 });
  for (const point of world.spawnCandidates) {
    const marker = new THREE.Mesh(spawnGeo, spawnMat);
    marker.position.set(point.x, 0.4, point.z);
    debug.add(marker);
  }

  const info = [
    { k: 'Размер', v: `${world.half * 2} × ${world.half * 2} м` },
    { k: 'Коллайдеры', v: String(world.colliders.length) },
    { k: 'Точки спавна', v: String(world.spawnCandidates.length) },
    { k: 'Статичных мешей', v: String(world.staticMeshes.length) },
  ];

  return {
    kind: 'map',
    root: world.root,
    label: 'Арена',
    accent: 0x35f0ff,
    stats: {
      colliders: world.colliders.length,
      spawns: world.spawnCandidates.length,
      staticMeshes: world.staticMeshes.length,
    },
    camera: { distance: 30, min: 8, max: 70, targetY: 0, phi: 0.85 },
    info,
    update(dt) {
      world.update(dt);
    },
    setDebug(on) {
      debug.visible = on;
    },
    dispose() {
      for (const child of added) ctx.scene.remove(child);
      ctx.scene.remove(debug);
      // геометрии арены уникальные — освобождаем, чтобы повторное открытие не копило память
      for (const child of added) {
        child.traverse((node) => {
          if (node.geometry) node.geometry.dispose();
          if (node.material) {
            const list = Array.isArray(node.material) ? node.material : [node.material];
            for (const material of list) material.dispose();
          }
        });
      }
      spawnGeo.dispose();
      spawnMat.dispose();
      boxMat.dispose();
    },
  };
}

// --------------------------------------------------------------------- фасад

/**
 * Собирает объект показа.
 * @param {string} id 'enemy:reaper' | 'pickup:energy' | 'knife:gold' | 'weapon:scythe' | 'map'
 * @param {{scene: THREE.Scene}} ctx
 */
export function buildSubject(id, ctx) {
  const [kind, key] = String(id).split(':');
  if (kind === 'enemy' && ENEMY_TYPES[key]) return buildEnemySubject(key, ctx);
  if (kind === 'pickup' && PICKUP_META[key]) return buildPickupSubject(key, ctx);
  if (kind === 'knife') return buildKnifeSubject(key, ctx);
  if (kind === 'weapon') return buildWeaponSubject(key, ctx);
  if (id === 'map') return buildMapSubject(ctx);
  return null;
}
