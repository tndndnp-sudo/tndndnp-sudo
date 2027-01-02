// Новые 3D-персонажи: скинволкер, жнец с косой и палач.
// Каждый — набор деталей (см. parts.js) + своё оружие в руке.
// Модели собираются в коде, никаких картинок и внешних файлов.
//
// Скелет одинаковый у всех троих:
//   бедро (legL/legR) → колено → голень (shinL/shinR) → ступня (ankleL/ankleR)
//   плечо (armL/armR) → локоть → предплечье (forearmL/forearmR) → кисть (handL/handR)
// Так персонажи шагают с согнутым коленом и бьют, отводя руку в локте.

import { buildParts } from './parts.js';
import { buildScythe, buildAxe } from './weapons.js';

/** Боевые характеристики новых врагов. */
export const EXTRA_CHARACTERS = {
  skinwalker: {
    label: 'Скинволкер',
    hp: 130,
    speed: 4.75,
    radius: 0.6,
    hitRadius: 0.74,
    centerY: 1.32,
    headY: 2.1,
    headRadius: 0.3,
    behavior: 'melee',
    damage: 19,
    attackInterval: 1.05,
    score: 250,
    bodyColor: 0x3a2620,
    accent: 0xff3b3b,
    texture: 'flesh',
    flying: false,
    reach: 0.5,
    dash: true,
    barY: 2.9,
  },
  reaper: {
    label: 'Жнец',
    hp: 190,
    speed: 3.35,
    radius: 0.66,
    hitRadius: 0.8,
    centerY: 1.3,
    headY: 2.16,
    headRadius: 0.3,
    behavior: 'melee',
    damage: 28,
    attackInterval: 1.75,
    score: 420,
    bodyColor: 0x15131f,
    accent: 0x8dff7a,
    texture: 'cloth',
    flying: true,
    reach: 1.25,
    barY: 3.0,
  },
  executioner: {
    label: 'Палач',
    hp: 380,
    speed: 2.5,
    radius: 0.95,
    hitRadius: 1.0,
    centerY: 1.4,
    headY: 2.32,
    headRadius: 0.34,
    behavior: 'melee',
    damage: 36,
    attackInterval: 1.9,
    score: 650,
    bodyColor: 0x2a1a14,
    accent: 0xff8a3d,
    texture: 'leather',
    flying: false,
    reach: 0.62,
    dash: true,
    barY: 3.2,
  },
};

const BONE = 0xcfc6a8;
const STEEL = 0x9aa6bd;
const FLESH = 0x35231c;
const HIDE = 0x2a1a14;
const ROBE = 0x171523;

// ------------------------------------------------------------ скинволкер

const SKINWALKER_PARTS = [
  // ноги: бедро → колено → голень → лапа
  { shape: 'capsule', size: [0.21, 0.52, 0.21], pos: [-0.22, 1.02, 0], slot: 'legL', color: FLESH, texture: 'flesh' },
  { shape: 'capsule', size: [0.21, 0.52, 0.21], pos: [0.22, 1.02, 0], slot: 'legR', color: FLESH, texture: 'flesh' },
  { shape: 'capsule', size: [0.17, 0.46, 0.17], slot: 'shinL', color: 0x3a2620, texture: 'flesh' },
  { shape: 'capsule', size: [0.17, 0.46, 0.17], slot: 'shinR', color: 0x3a2620, texture: 'flesh' },
  { attach: 'kneeL', shape: 'sphere', size: [0.15, 0.15, 0.15], pos: [0, 0, 0.05], color: BONE, texture: 'bone' },
  { attach: 'kneeR', shape: 'sphere', size: [0.15, 0.15, 0.15], pos: [0, 0, 0.05], color: BONE, texture: 'bone' },
  {
    attach: 'ankleL',
    shape: 'cone',
    size: [0.24, 0.28, 0.2],
    pos: [0, 0.08, 0.1],
    rot: [90, 0, 0],
    color: BONE,
    texture: 'bone',
  },
  {
    attach: 'ankleR',
    shape: 'cone',
    size: [0.24, 0.28, 0.2],
    pos: [0, 0.08, 0.1],
    rot: [90, 0, 0],
    color: BONE,
    texture: 'bone',
  },

  // таз и корпус
  { shape: 'box', size: [0.44, 0.3, 0.32], pos: [0, 1.02, 0], color: 0x3a2620, tint: 'body' },
  { shape: 'box', size: [0.5, 0.8, 0.34], pos: [0, 1.5, -0.02], rot: [9, 0, 0], color: 0x3a2620, tint: 'body', shadow: true },
  { shape: 'box', size: [0.46, 0.05, 0.36], pos: [0, 1.3, 0.03], color: BONE, texture: 'bone' },
  { shape: 'box', size: [0.46, 0.05, 0.36], pos: [0, 1.46, 0.03], color: BONE, texture: 'bone' },
  { shape: 'box', size: [0.44, 0.05, 0.34], pos: [0, 1.62, 0.02], color: BONE, texture: 'bone' },
  // позвонки на спине
  { shape: 'cylinder', size: [0.06, 0.1, 0.06], pos: [0, 1.2, -0.19], rot: [90, 0, 0], color: BONE, texture: 'bone' },
  { shape: 'cylinder', size: [0.06, 0.1, 0.06], pos: [0, 1.36, -0.2], rot: [90, 0, 0], color: BONE, texture: 'bone' },
  { shape: 'cylinder', size: [0.06, 0.1, 0.06], pos: [0, 1.52, -0.2], rot: [90, 0, 0], color: BONE, texture: 'bone' },

  // шея и череп
  { shape: 'cylinder', size: [0.15, 0.32, 0.15], pos: [0, 1.93, 0.08], rot: [22, 0, 0], color: FLESH, texture: 'flesh' },
  { shape: 'box', size: [0.26, 0.24, 0.4], pos: [0, 2.06, 0.26], rot: [4, 0, 0], color: BONE, texture: 'bone', shadow: true },
  { shape: 'cone', size: [0.18, 0.34, 0.18], pos: [0, 2.0, 0.5], rot: [90, 0, 0], color: BONE, texture: 'bone' },
  { shape: 'box', size: [0.2, 0.08, 0.28], pos: [0, 1.92, 0.34], rot: [8, 0, 0], color: BONE, texture: 'bone' },
  { shape: 'sphere', size: [0.08, 0.08, 0.08], pos: [-0.09, 2.1, 0.42], color: 0xff3b3b, glow: true },
  { shape: 'sphere', size: [0.08, 0.08, 0.08], pos: [0.09, 2.1, 0.42], color: 0xff3b3b, glow: true },
  // клыки
  { shape: 'cone', size: [0.035, 0.09, 0.035], pos: [-0.06, 1.93, 0.5], rot: [180, 0, 0], color: BONE, texture: 'bone' },
  { shape: 'cone', size: [0.035, 0.09, 0.035], pos: [0.06, 1.93, 0.5], rot: [180, 0, 0], color: BONE, texture: 'bone' },

  // рога
  { shape: 'cylinder', size: [0.05, 0.52, 0.05], pos: [-0.13, 2.3, 0.14], rot: [6, 0, 26], color: BONE, texture: 'bone' },
  { shape: 'cylinder', size: [0.05, 0.52, 0.05], pos: [0.13, 2.3, 0.14], rot: [6, 0, -26], color: BONE, texture: 'bone' },
  { shape: 'cone', size: [0.06, 0.24, 0.06], pos: [-0.33, 2.5, 0.12], rot: [-10, 0, 62], color: BONE, texture: 'bone' },
  { shape: 'cone', size: [0.06, 0.24, 0.06], pos: [0.33, 2.5, 0.12], rot: [-10, 0, -62], color: BONE, texture: 'bone' },

  // руки-лапы: плечо → локоть → предплечье → кисть с когтями
  { shape: 'capsule', size: [0.16, 0.5, 0.16], pos: [-0.32, 1.82, 0], slot: 'armL', color: FLESH, texture: 'flesh' },
  { shape: 'capsule', size: [0.16, 0.5, 0.16], pos: [0.32, 1.82, 0], slot: 'armR', color: FLESH, texture: 'flesh' },
  { shape: 'capsule', size: [0.13, 0.44, 0.13], slot: 'forearmL', color: 0x3a2620, texture: 'flesh' },
  { shape: 'capsule', size: [0.13, 0.44, 0.13], slot: 'forearmR', color: 0x3a2620, texture: 'flesh' },
  { attach: 'elbowL', shape: 'sphere', size: [0.11, 0.11, 0.11], color: BONE, texture: 'bone' },
  { attach: 'elbowR', shape: 'sphere', size: [0.11, 0.11, 0.11], color: BONE, texture: 'bone' },
  { attach: 'handL', shape: 'cone', size: [0.16, 0.24, 0.16], pos: [0, -0.04, 0.04], rot: [90, 0, 0], color: BONE, texture: 'bone' },
  { attach: 'handR', shape: 'cone', size: [0.16, 0.24, 0.16], pos: [0, -0.04, 0.04], rot: [90, 0, 0], color: BONE, texture: 'bone' },
  { attach: 'handL', shape: 'cone', size: [0.04, 0.16, 0.04], pos: [-0.05, 0.02, 0.1], rot: [104, 0, 14], color: BONE, texture: 'bone' },
  { attach: 'handR', shape: 'cone', size: [0.04, 0.16, 0.04], pos: [0.05, 0.02, 0.1], rot: [104, 0, -14], color: BONE, texture: 'bone' },

  // лохмотья на поясе
  { shape: 'box', size: [0.16, 0.44, 0.04], pos: [-0.16, 0.78, 0.13], rot: [6, 0, 4], color: 0x1c1620, texture: 'cloth' },
  { shape: 'box', size: [0.14, 0.36, 0.04], pos: [0.15, 0.82, 0.13], rot: [4, 0, -6], color: 0x1c1620, texture: 'cloth' },
];

// ------------------------------------------------------------------ жнец

const REAPER_PARTS = [
  // балахон
  { shape: 'cone', size: [0.78, 1.55, 0.78], pos: [0, 0.86, 0], color: 0x15131f, tint: 'body', shadow: true, segments: 28 },
  { shape: 'cone', size: [0.2, 0.5, 0.2], pos: [-0.24, 0.38, 0.16], rot: [186, 0, 0], color: 0x15131f, texture: 'cloth' },
  { shape: 'cone', size: [0.22, 0.62, 0.22], pos: [0.14, 0.44, 0.22], rot: [190, 0, 8], color: 0x15131f, texture: 'cloth' },
  { shape: 'cone', size: [0.18, 0.44, 0.18], pos: [0.3, 0.36, -0.12], rot: [182, 0, -6], color: 0x15131f, texture: 'cloth' },
  { shape: 'cone', size: [0.2, 0.52, 0.2], pos: [-0.3, 0.4, -0.18], rot: [188, 0, 4], color: 0x15131f, texture: 'cloth' },

  // плечи и грудь
  { shape: 'box', size: [0.52, 0.42, 0.4], pos: [0, 1.62, 0], color: 0x1a1826, texture: 'cloth' },
  { shape: 'box', size: [0.26, 0.2, 0.34], pos: [-0.34, 1.78, 0], rot: [0, 0, 12], color: 0x1a1826, texture: 'cloth' },
  { shape: 'box', size: [0.26, 0.2, 0.34], pos: [0.34, 1.78, 0], rot: [0, 0, -12], color: 0x1a1826, texture: 'cloth' },
  { shape: 'torus', size: [0.2, 0.035, 0.035], pos: [0, 1.86, 0.02], rot: [86, 0, 0], color: 0x9aa6bd, texture: 'steel', metalness: 0.5, roughness: 0.4 },
  // цепь на груди
  { shape: 'torus', size: [0.16, 0.018, 0.018], pos: [0, 1.52, 0.2], rot: [76, 0, 0], color: 0x9aa6bd, texture: 'steel', metalness: 0.5 },
  { shape: 'sphere', size: [0.06, 0.06, 0.06], pos: [0, 1.36, 0.22], color: 0x8dff7a, glow: true },

  // капюшон
  { shape: 'cone', size: [0.46, 0.6, 0.46], pos: [0, 2.06, 0], rot: [4, 0, 0], color: 0x15131f, tint: 'body', shadow: true },
  { shape: 'sphere', size: [0.28, 0.28, 0.28], pos: [0, 1.98, 0.1], color: 0x05050a },
  { shape: 'sphere', size: [0.07, 0.07, 0.07], pos: [-0.08, 2.0, 0.24], color: 0x8dff7a, glow: true },
  { shape: 'sphere', size: [0.07, 0.07, 0.07], pos: [0.08, 2.0, 0.24], color: 0x8dff7a, glow: true },

  // рукава: плечо → локоть → предплечье → костяная кисть
  { shape: 'cone', size: [0.26, 0.46, 0.26], pos: [-0.42, 1.72, 0], rot: [180, 0, 0], slot: 'armL', color: ROBE, texture: 'cloth' },
  { shape: 'cone', size: [0.26, 0.46, 0.26], pos: [0.42, 1.72, 0], rot: [180, 0, 0], slot: 'armR', color: ROBE, texture: 'cloth' },
  { shape: 'cone', size: [0.21, 0.44, 0.21], slot: 'forearmL', rot: [180, 0, 0], color: 0x1d1a2b, texture: 'cloth' },
  { shape: 'cone', size: [0.21, 0.44, 0.21], slot: 'forearmR', rot: [180, 0, 0], color: 0x1d1a2b, texture: 'cloth' },
  { attach: 'elbowL', shape: 'torus', size: [0.1, 0.02, 0.02], rot: [90, 0, 0], color: 0x9aa6bd, texture: 'steel', metalness: 0.5 },
  { attach: 'elbowR', shape: 'torus', size: [0.1, 0.02, 0.02], rot: [90, 0, 0], color: 0x9aa6bd, texture: 'steel', metalness: 0.5 },
  { attach: 'handL', shape: 'box', size: [0.1, 0.14, 0.1], pos: [0, -0.04, 0], color: BONE, texture: 'bone' },
  { attach: 'handR', shape: 'box', size: [0.1, 0.14, 0.1], pos: [0, -0.04, 0], color: BONE, texture: 'bone' },
];

// ---------------------------------------------------------------- палач

const EXECUTIONER_PARTS = [
  // ноги: бедро → колено → голень → сапог
  { shape: 'capsule', size: [0.38, 0.54, 0.38], pos: [-0.3, 1.0, 0], slot: 'legL', color: HIDE, texture: 'leather' },
  { shape: 'capsule', size: [0.38, 0.54, 0.38], pos: [0.3, 1.0, 0], slot: 'legR', color: HIDE, texture: 'leather' },
  { shape: 'capsule', size: [0.34, 0.42, 0.34], slot: 'shinL', color: 0x241713, texture: 'leather' },
  { shape: 'capsule', size: [0.34, 0.42, 0.34], slot: 'shinR', color: 0x241713, texture: 'leather' },
  { attach: 'kneeL', shape: 'box', size: [0.32, 0.24, 0.16], pos: [0, 0, 0.14], color: STEEL, texture: 'steel', metalness: 0.5, roughness: 0.4 },
  { attach: 'kneeR', shape: 'box', size: [0.32, 0.24, 0.16], pos: [0, 0, 0.14], color: STEEL, texture: 'steel', metalness: 0.5, roughness: 0.4 },
  { attach: 'ankleL', shape: 'box', size: [0.42, 0.2, 0.54], pos: [0, 0.06, 0.08], color: 0x1d1a18, texture: 'leather' },
  { attach: 'ankleR', shape: 'box', size: [0.42, 0.2, 0.54], pos: [0, 0.06, 0.08], color: 0x1d1a18, texture: 'leather' },

  // корпус, фартук, пояс
  { shape: 'box', size: [1.04, 1.06, 0.68], pos: [0, 1.52, 0], color: HIDE, tint: 'body', shadow: true },
  { shape: 'box', size: [0.86, 0.5, 0.1], pos: [0, 1.68, 0.34], color: STEEL, texture: 'steel', metalness: 0.5, roughness: 0.35 },
  { shape: 'box', size: [0.78, 0.92, 0.08], pos: [0, 1.06, 0.38], rot: [3, 0, 0], color: 0x33201a, texture: 'leather' },
  { shape: 'box', size: [1.1, 0.16, 0.72], pos: [0, 1.0, 0], color: 0x1d1411, texture: 'leather' },
  { shape: 'torus', size: [0.1, 0.03, 0.03], pos: [-0.32, 0.96, 0.36], rot: [90, 0, 0], color: STEEL, texture: 'steel', metalness: 0.5, roughness: 0.4 },
  { shape: 'torus', size: [0.1, 0.03, 0.03], pos: [0.34, 0.94, 0.36], rot: [90, 0, 0], color: STEEL, texture: 'steel', metalness: 0.5, roughness: 0.4 },
  // заклёпки на нагруднике
  { shape: 'sphere', size: [0.05, 0.05, 0.05], pos: [-0.3, 1.76, 0.36], color: STEEL, texture: 'steel', metalness: 0.5 },
  { shape: 'sphere', size: [0.05, 0.05, 0.05], pos: [0.3, 1.76, 0.36], color: STEEL, texture: 'steel', metalness: 0.5 },
  { shape: 'sphere', size: [0.05, 0.05, 0.05], pos: [-0.3, 1.6, 0.36], color: STEEL, texture: 'steel', metalness: 0.5 },
  { shape: 'sphere', size: [0.05, 0.05, 0.05], pos: [0.3, 1.6, 0.36], color: STEEL, texture: 'steel', metalness: 0.5 },

  // плечи с шипами
  { shape: 'box', size: [0.44, 0.34, 0.52], pos: [-0.6, 1.92, 0], rot: [0, 0, 14], color: 0x32222c, texture: 'leather' },
  { shape: 'box', size: [0.44, 0.34, 0.52], pos: [0.6, 1.92, 0], rot: [0, 0, -14], color: 0x32222c, texture: 'leather' },
  { shape: 'cone', size: [0.1, 0.26, 0.1], pos: [-0.74, 2.1, 0], rot: [0, 0, 30], color: STEEL, texture: 'steel', metalness: 0.5, roughness: 0.4 },
  { shape: 'cone', size: [0.1, 0.26, 0.1], pos: [0.74, 2.1, 0], rot: [0, 0, -30], color: STEEL, texture: 'steel', metalness: 0.5, roughness: 0.4 },

  // капюшон и маска
  { shape: 'cone', size: [0.52, 0.62, 0.52], pos: [0, 2.28, 0], rot: [4, 0, 0], color: 0x241a18, texture: 'cloth', shadow: true },
  { shape: 'box', size: [0.36, 0.26, 0.08], pos: [0, 2.2, 0.26], color: STEEL, texture: 'steel', metalness: 0.5, roughness: 0.3 },
  { shape: 'box', size: [0.1, 0.04, 0.03], pos: [-0.09, 2.22, 0.31], color: 0xff8a3d, glow: true },
  { shape: 'box', size: [0.1, 0.04, 0.03], pos: [0.09, 2.22, 0.31], color: 0xff8a3d, glow: true },

  // руки: плечо → локоть → предплечье с наручем → кулак
  { shape: 'capsule', size: [0.32, 0.52, 0.32], pos: [-0.64, 1.86, 0], slot: 'armL', color: HIDE, texture: 'leather' },
  { shape: 'capsule', size: [0.32, 0.52, 0.32], pos: [0.64, 1.86, 0], slot: 'armR', color: HIDE, texture: 'leather' },
  { shape: 'capsule', size: [0.28, 0.44, 0.28], slot: 'forearmL', color: 0x241713, texture: 'leather' },
  { shape: 'capsule', size: [0.28, 0.44, 0.28], slot: 'forearmR', color: 0x241713, texture: 'leather' },
  { attach: 'elbowL', shape: 'sphere', size: [0.2, 0.2, 0.2], color: STEEL, texture: 'steel', metalness: 0.5 },
  { attach: 'elbowR', shape: 'sphere', size: [0.2, 0.2, 0.2], color: STEEL, texture: 'steel', metalness: 0.5 },
  { attach: 'handL', shape: 'cylinder', size: [0.34, 0.3, 0.34], pos: [0, 0.1, 0], color: STEEL, texture: 'steel', metalness: 0.5, roughness: 0.4 },
  { attach: 'handR', shape: 'cylinder', size: [0.34, 0.3, 0.34], pos: [0, 0.1, 0], color: STEEL, texture: 'steel', metalness: 0.5, roughness: 0.4 },
  { attach: 'handL', shape: 'box', size: [0.26, 0.24, 0.26], pos: [0, -0.14, 0], color: HIDE, texture: 'leather' },
  { attach: 'handR', shape: 'box', size: [0.26, 0.24, 0.26], pos: [0, -0.14, 0], color: HIDE, texture: 'leather' },
];

const MODELS = {
  skinwalker: { parts: SKINWALKER_PARTS, weapon: null, scale: 1 },
  reaper: { parts: REAPER_PARTS, weapon: 'scythe', scale: 1.04 },
  // палач выше и шире всех: масштаб всей фигуры вместе с топором
  executioner: { parts: EXECUTIONER_PARTS, weapon: 'axe', scale: 1.14 },
};

export const EXTRA_TYPES = Object.keys(MODELS);

/**
 * Собирает модель нового персонажа в группу врага.
 * @returns {{legs: Array, arms: Array, knees: Array, elbows: Array, ankles: Array, hands: Array,
 *   spinners: Array, pivots: object, height: number, weapon: string|null}|null}
 */
export function buildExtraModel(type, group, context = {}) {
  const model = MODELS[type];
  if (!model) return null;

  const built = buildParts(group, model.parts, context);
  built.weapon = model.weapon || null;
  const scale = model.scale || 1;
  if (scale !== 1) group.scale.setScalar(scale);
  built.height *= scale;

  // оружие держим в кисти: тогда удар в локте двигает и косу с топором
  const grip = built.pivots.handR || built.pivots.armR || group;
  if (model.weapon === 'scythe') {
    const scythe = buildScythe(EXTRA_CHARACTERS.reaper.accent);
    scythe.position.set(0.02, 0.02, 0.06);
    scythe.rotation.set(-0.2, 0.25, 0.1);
    grip.add(scythe);
  } else if (model.weapon === 'axe') {
    const axe = buildAxe();
    axe.position.set(0.02, -0.02, 0.06);
    axe.rotation.set(-0.22, 0, 0.06);
    grip.add(axe);
  }

  return built;
}

/** Сколько деталей в модели — для тестов и отладки. */
export function modelPartCount(type) {
  const model = MODELS[type];
  return model ? model.parts.length : 0;
}
