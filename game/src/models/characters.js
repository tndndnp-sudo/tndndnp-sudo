// Новые 3D-персонажи: скинволкер, жнец с косой и палач.
// Каждый — набор деталей (см. parts.js) + своё оружие в руке.
// Модели собираются в коде, никаких картинок и внешних файлов.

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
    barY: 2.72,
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
    barY: 2.95,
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
    barY: 3.05,
  },
};

const BONE = 0xcfc6a8;
const STEEL = 0x9aa6bd;

// ------------------------------------------------------------ скинволкер

const SKINWALKER_PARTS = [
  // лапы
  { shape: 'capsule', size: [0.19, 0.95, 0.19], pos: [-0.22, 0.95, 0], slot: 'legL', color: 0x35231c, texture: 'flesh' },
  { shape: 'capsule', size: [0.19, 0.95, 0.19], pos: [0.22, 0.95, 0], slot: 'legR', color: 0x35231c, texture: 'flesh' },
  { attach: 'legL', shape: 'cone', size: [0.22, 0.24, 0.22], pos: [0, -0.95, 0.12], rot: [90, 0, 0], color: BONE, texture: 'bone' },
  { attach: 'legR', shape: 'cone', size: [0.22, 0.24, 0.22], pos: [0, -0.95, 0.12], rot: [90, 0, 0], color: BONE, texture: 'bone' },

  // корпус
  { shape: 'box', size: [0.44, 0.3, 0.32], pos: [0, 1.02, 0], color: 0x3a2620, tint: 'body' },
  { shape: 'box', size: [0.5, 0.8, 0.34], pos: [0, 1.5, -0.02], rot: [9, 0, 0], color: 0x3a2620, tint: 'body', shadow: true },
  { shape: 'box', size: [0.46, 0.05, 0.36], pos: [0, 1.3, 0.03], color: BONE, texture: 'bone' },
  { shape: 'box', size: [0.46, 0.05, 0.36], pos: [0, 1.46, 0.03], color: BONE, texture: 'bone' },
  { shape: 'box', size: [0.44, 0.05, 0.34], pos: [0, 1.62, 0.02], color: BONE, texture: 'bone' },

  // шея и череп
  { shape: 'cylinder', size: [0.15, 0.32, 0.15], pos: [0, 1.93, 0.08], rot: [22, 0, 0], color: 0x35231c, texture: 'flesh' },
  { shape: 'box', size: [0.26, 0.24, 0.4], pos: [0, 2.06, 0.26], rot: [4, 0, 0], color: BONE, texture: 'bone', shadow: true },
  { shape: 'cone', size: [0.18, 0.34, 0.18], pos: [0, 2.0, 0.5], rot: [90, 0, 0], color: BONE, texture: 'bone' },
  { shape: 'box', size: [0.2, 0.08, 0.28], pos: [0, 1.92, 0.34], rot: [8, 0, 0], color: BONE, texture: 'bone' },
  { shape: 'sphere', size: [0.08, 0.08, 0.08], pos: [-0.09, 2.1, 0.42], color: 0xff3b3b, glow: true },
  { shape: 'sphere', size: [0.08, 0.08, 0.08], pos: [0.09, 2.1, 0.42], color: 0xff3b3b, glow: true },

  // рога
  { shape: 'cylinder', size: [0.05, 0.52, 0.05], pos: [-0.13, 2.3, 0.14], rot: [6, 0, 26], color: BONE, texture: 'bone' },
  { shape: 'cylinder', size: [0.05, 0.52, 0.05], pos: [0.13, 2.3, 0.14], rot: [6, 0, -26], color: BONE, texture: 'bone' },
  { shape: 'cone', size: [0.06, 0.24, 0.06], pos: [-0.33, 2.5, 0.12], rot: [-10, 0, 62], color: BONE, texture: 'bone' },
  { shape: 'cone', size: [0.06, 0.24, 0.06], pos: [0.33, 2.5, 0.12], rot: [-10, 0, -62], color: BONE, texture: 'bone' },

  // лапы-руки
  { shape: 'capsule', size: [0.15, 1.05, 0.15], pos: [-0.32, 1.82, 0], slot: 'armL', color: 0x35231c, texture: 'flesh' },
  { shape: 'capsule', size: [0.15, 1.05, 0.15], pos: [0.32, 1.82, 0], slot: 'armR', color: 0x35231c, texture: 'flesh' },
  { attach: 'armL', shape: 'cone', size: [0.15, 0.26, 0.15], pos: [0, -1.1, 0.06], rot: [90, 0, 0], color: BONE, texture: 'bone' },
  { attach: 'armR', shape: 'cone', size: [0.15, 0.26, 0.15], pos: [0, -1.1, 0.06], rot: [90, 0, 0], color: BONE, texture: 'bone' },

  // лохмотья на поясе
  { shape: 'box', size: [0.16, 0.44, 0.04], pos: [-0.16, 0.78, 0.13], rot: [6, 0, 4], color: 0x1c1620, texture: 'cloth' },
  { shape: 'box', size: [0.14, 0.36, 0.04], pos: [0.15, 0.82, 0.13], rot: [4, 0, -6], color: 0x1c1620, texture: 'cloth' },
];

// ------------------------------------------------------------------ жнец

const REAPER_PARTS = [
  // балахон
  { shape: 'cone', size: [0.78, 1.55, 0.78], pos: [0, 0.86, 0], color: 0x15131f, tint: 'body', shadow: true },
  { shape: 'cone', size: [0.2, 0.5, 0.2], pos: [-0.24, 0.24, 0.16], rot: [186, 0, 0], color: 0x15131f, texture: 'cloth' },
  { shape: 'cone', size: [0.22, 0.62, 0.22], pos: [0.14, 0.3, 0.22], rot: [190, 0, 8], color: 0x15131f, texture: 'cloth' },
  { shape: 'cone', size: [0.18, 0.44, 0.18], pos: [0.3, 0.22, -0.12], rot: [182, 0, -6], color: 0x15131f, texture: 'cloth' },
  { shape: 'cone', size: [0.2, 0.52, 0.2], pos: [-0.3, 0.26, -0.18], rot: [188, 0, 4], color: 0x15131f, texture: 'cloth' },

  // плечи и грудь
  { shape: 'box', size: [0.52, 0.42, 0.4], pos: [0, 1.62, 0], color: 0x1a1826, texture: 'cloth' },
  { shape: 'box', size: [0.26, 0.2, 0.34], pos: [-0.34, 1.78, 0], rot: [0, 0, 12], color: 0x1a1826, texture: 'cloth' },
  { shape: 'box', size: [0.26, 0.2, 0.34], pos: [0.34, 1.78, 0], rot: [0, 0, -12], color: 0x1a1826, texture: 'cloth' },
  { shape: 'torus', size: [0.2, 0.035, 0.035], pos: [0, 1.86, 0.02], rot: [86, 0, 0], color: 0x9aa6bd, texture: 'steel', metalness: 0.8, roughness: 0.4 },

  // капюшон
  { shape: 'cone', size: [0.46, 0.6, 0.46], pos: [0, 2.06, 0], rot: [4, 0, 0], color: 0x15131f, tint: 'body', shadow: true },
  { shape: 'sphere', size: [0.28, 0.28, 0.28], pos: [0, 1.98, 0.1], color: 0x05050a },
  { shape: 'sphere', size: [0.07, 0.07, 0.07], pos: [-0.08, 2.0, 0.24], color: 0x8dff7a, glow: true },
  { shape: 'sphere', size: [0.07, 0.07, 0.07], pos: [0.08, 2.0, 0.24], color: 0x8dff7a, glow: true },

  // рукава с костяными кистями
  { shape: 'cone', size: [0.24, 0.8, 0.24], pos: [-0.42, 1.72, 0], rot: [178, 0, 6], slot: 'armL', color: 0x171523, texture: 'cloth' },
  { shape: 'cone', size: [0.24, 0.8, 0.24], pos: [0.42, 1.72, 0], rot: [178, 0, -6], slot: 'armR', color: 0x171523, texture: 'cloth' },
  { attach: 'armL', shape: 'box', size: [0.1, 0.14, 0.1], pos: [0, -0.82, 0], color: BONE, texture: 'bone' },
  { attach: 'armR', shape: 'box', size: [0.1, 0.14, 0.1], pos: [0, -0.82, 0], color: BONE, texture: 'bone' },
];

// ---------------------------------------------------------------- палач

const EXECUTIONER_PARTS = [
  // ноги
  { shape: 'capsule', size: [0.38, 1.0, 0.38], pos: [-0.3, 1.0, 0], slot: 'legL', color: 0x2a1a14, texture: 'leather' },
  { shape: 'capsule', size: [0.38, 1.0, 0.38], pos: [0.3, 1.0, 0], slot: 'legR', color: 0x2a1a14, texture: 'leather' },
  { attach: 'legL', shape: 'box', size: [0.4, 0.2, 0.52], pos: [0, -0.92, 0.08], color: 0x1d1a18, texture: 'leather' },
  { attach: 'legR', shape: 'box', size: [0.4, 0.2, 0.52], pos: [0, -0.92, 0.08], color: 0x1d1a18, texture: 'leather' },

  // корпус, фартук, пояс
  { shape: 'box', size: [1.04, 1.06, 0.68], pos: [0, 1.52, 0], color: 0x2a1a14, tint: 'body', shadow: true },
  { shape: 'box', size: [0.86, 0.5, 0.1], pos: [0, 1.68, 0.34], color: STEEL, texture: 'steel', metalness: 0.85, roughness: 0.35 },
  { shape: 'box', size: [0.78, 0.92, 0.08], pos: [0, 1.06, 0.38], rot: [3, 0, 0], color: 0x33201a, texture: 'leather' },
  { shape: 'box', size: [1.1, 0.16, 0.72], pos: [0, 1.0, 0], color: 0x1d1411, texture: 'leather' },
  { shape: 'torus', size: [0.1, 0.03, 0.03], pos: [-0.32, 0.96, 0.36], rot: [90, 0, 0], color: STEEL, texture: 'steel', metalness: 0.85, roughness: 0.4 },
  { shape: 'torus', size: [0.1, 0.03, 0.03], pos: [0.34, 0.94, 0.36], rot: [90, 0, 0], color: STEEL, texture: 'steel', metalness: 0.85, roughness: 0.4 },

  // плечи с шипами
  { shape: 'box', size: [0.44, 0.34, 0.52], pos: [-0.6, 1.92, 0], rot: [0, 0, 14], color: 0x32222c, texture: 'leather' },
  { shape: 'box', size: [0.44, 0.34, 0.52], pos: [0.6, 1.92, 0], rot: [0, 0, -14], color: 0x32222c, texture: 'leather' },
  { shape: 'cone', size: [0.1, 0.26, 0.1], pos: [-0.74, 2.1, 0], rot: [0, 0, 30], color: STEEL, texture: 'steel', metalness: 0.85, roughness: 0.4 },
  { shape: 'cone', size: [0.1, 0.26, 0.1], pos: [0.74, 2.1, 0], rot: [0, 0, -30], color: STEEL, texture: 'steel', metalness: 0.85, roughness: 0.4 },

  // капюшон и маска
  { shape: 'cone', size: [0.52, 0.62, 0.52], pos: [0, 2.28, 0], rot: [4, 0, 0], color: 0x241a18, texture: 'cloth', shadow: true },
  { shape: 'box', size: [0.36, 0.26, 0.08], pos: [0, 2.2, 0.26], color: STEEL, texture: 'steel', metalness: 0.9, roughness: 0.3 },
  { shape: 'box', size: [0.1, 0.04, 0.03], pos: [-0.09, 2.22, 0.31], color: 0xff8a3d, glow: true },
  { shape: 'box', size: [0.1, 0.04, 0.03], pos: [0.09, 2.22, 0.31], color: 0xff8a3d, glow: true },

  // руки с наручами
  { shape: 'capsule', size: [0.3, 0.96, 0.3], pos: [-0.64, 1.86, 0], slot: 'armL', color: 0x2a1a14, texture: 'leather' },
  { shape: 'capsule', size: [0.3, 0.96, 0.3], pos: [0.64, 1.86, 0], slot: 'armR', color: 0x2a1a14, texture: 'leather' },
  { attach: 'armL', shape: 'cylinder', size: [0.34, 0.3, 0.34], pos: [0, -0.66, 0], color: STEEL, texture: 'steel', metalness: 0.85, roughness: 0.4 },
  { attach: 'armR', shape: 'cylinder', size: [0.34, 0.3, 0.34], pos: [0, -0.66, 0], color: STEEL, texture: 'steel', metalness: 0.85, roughness: 0.4 },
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
 * @returns {{legs: Array, arms: Array, spinners: Array, height: number}|null}
 */
export function buildExtraModel(type, group, context = {}) {
  const model = MODELS[type];
  if (!model) return null;

  const built = buildParts(group, model.parts, context);
  built.weapon = model.weapon || null;
  const scale = model.scale || 1;
  if (scale !== 1) group.scale.setScalar(scale);
  built.height *= scale;

  if (model.weapon === 'scythe') {
    const scythe = buildScythe(EXTRA_CHARACTERS.reaper.accent);
    scythe.position.set(0.02, -0.86, 0.1);
    scythe.rotation.set(-0.18, 0.25, 0.1);
    (built.pivots.armR || group).add(scythe);
  } else if (model.weapon === 'axe') {
    const axe = buildAxe();
    axe.position.set(0.02, -0.9, 0.08);
    axe.rotation.set(-0.22, 0, 0.06);
    (built.pivots.armR || group).add(axe);
  }

  return built;
}

/** Сколько деталей в модели — для тестов и отладки. */
export function modelPartCount(type) {
  const model = MODELS[type];
  return model ? model.parts.length : 0;
}
