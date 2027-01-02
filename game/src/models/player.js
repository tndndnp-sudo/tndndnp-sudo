// Боец арены — модель для лобби: полноростовой персонаж на подиуме.
// Собирается из тех же деталей, что и враги (parts.js), поэтому стиль общий:
// тёмная куртка, оливковые штаны, кожа, сталь, латунные акценты.
// В правой руке — нож-бабочка выбранного скина, его подставляет lobby.js
// через pivots.handR.

import * as THREE from 'three';
import { buildParts, makeMaterial } from './parts.js';

const JACKET = 0x46433c;
const JACKET_DARK = 0x2e2b26;
const PANTS = 0x5d6244;
const LEATHER = 0x4b2f21;
const STEEL = 0x9aa6b6;
const BRASS = 0xc08a3e;
const SKIN = 0xa87a5b;

/**
 * Детали бойца. Рост примерно 1.9 м: ступни на y=0, макушка у 1.95.
 * Поза: стоит, чуть развернув корпус, правая рука с ножом опущена.
 */
const OPERATOR_PARTS = [
  // --- ноги: бедро → колено → голень → ботинок
  { shape: 'capsule', size: [0.22, 0.52, 0.24], pos: [-0.16, 1.02, 0], slot: 'legL', rot: [0, 0, 3], color: PANTS, texture: 'cloth' },
  { shape: 'capsule', size: [0.22, 0.52, 0.24], pos: [0.16, 1.02, 0], slot: 'legR', rot: [0, 0, -3], color: PANTS, texture: 'cloth' },
  { shape: 'capsule', size: [0.185, 0.48, 0.2], slot: 'shinL', color: JACKET_DARK, texture: 'cloth' },
  { shape: 'capsule', size: [0.185, 0.48, 0.2], slot: 'shinR', color: JACKET_DARK, texture: 'cloth' },
  { attach: 'ankleL', shape: 'box', size: [0.21, 0.16, 0.34], pos: [0, -0.03, 0.06], color: 0x241f19, texture: 'leather' },
  { attach: 'ankleR', shape: 'box', size: [0.21, 0.16, 0.34], pos: [0, -0.03, 0.06], color: 0x241f19, texture: 'leather' },
  { attach: 'kneeL', shape: 'box', size: [0.19, 0.15, 0.1], pos: [0, 0, 0.09], color: STEEL, texture: 'steel', metalness: 0.45, roughness: 0.55 },
  { attach: 'kneeR', shape: 'box', size: [0.19, 0.15, 0.1], pos: [0, 0, 0.09], color: STEEL, texture: 'steel', metalness: 0.45, roughness: 0.55 },

  // --- бёдра, ремень, подсумки
  { shape: 'box', size: [0.42, 0.22, 0.28], pos: [0, 1.08, 0], color: PANTS, texture: 'cloth' },
  { shape: 'torus', size: [0.22, 0.032, 0.032], pos: [0, 1.18, 0], rot: [86, 0, 0], color: LEATHER, texture: 'leather' },
  { shape: 'box', size: [0.13, 0.15, 0.09], pos: [-0.19, 1.1, 0.15], color: LEATHER, texture: 'leather' },
  { shape: 'box', size: [0.11, 0.13, 0.08], pos: [0.2, 1.08, 0.14], color: LEATHER, texture: 'leather' },

  // --- корпус: куртка, разгрузка, воротник со шнуром
  { shape: 'capsule', size: [0.4, 0.5, 0.26], pos: [0, 1.47, 0], color: JACKET, texture: 'cloth' },
  { shape: 'box', size: [0.4, 0.36, 0.3], pos: [0, 1.5, 0.01], color: 0x33302a, texture: 'leather' },
  { shape: 'box', size: [0.12, 0.09, 0.05], pos: [-0.13, 1.37, 0.17], color: 0x241f19, texture: 'leather' },
  { shape: 'box', size: [0.12, 0.09, 0.05], pos: [0.02, 1.37, 0.17], color: 0x241f19, texture: 'leather' },
  { shape: 'box', size: [0.1, 0.08, 0.04], pos: [0.16, 1.37, 0.17], color: 0x241f19, texture: 'leather' },
  { shape: 'box', size: [0.04, 0.05, 0.03], pos: [-0.13, 1.58, 0.16], color: BRASS, metalness: 0.45, roughness: 0.4 },
  { shape: 'cylinder', size: [0.14, 0.1, 0.14], pos: [0, 1.76, 0], color: JACKET_DARK, texture: 'cloth' },
  { shape: 'torus', size: [0.11, 0.026, 0.026], pos: [0, 1.72, 0.01], rot: [14, 0, 0], color: BRASS, metalness: 0.3, roughness: 0.5 },

  // --- голова: лицо, полумаска с фильтрами, капюшон
  { shape: 'sphere', size: [0.165, 0.2, 0.17], pos: [0, 1.9, 0.01], color: SKIN, texture: 'flesh' },
  { shape: 'box', size: [0.24, 0.15, 0.13], pos: [0, 1.88, 0.09], color: 0x4a525c, texture: 'steel', metalness: 0.4, roughness: 0.5 },
  { shape: 'box', size: [0.2, 0.05, 0.02], pos: [0, 1.92, 0.16], color: 0x11151a, roughness: 0.3, metalness: 0.2 },
  { shape: 'cylinder', size: [0.045, 0.07, 0.045], pos: [-0.08, 1.84, 0.14], rot: [90, 0, 0], color: 0x232a31, texture: 'steel', metalness: 0.4, roughness: 0.6 },
  { shape: 'cylinder', size: [0.045, 0.07, 0.045], pos: [0.08, 1.84, 0.14], rot: [90, 0, 0], color: 0x232a31, texture: 'steel', metalness: 0.4, roughness: 0.6 },
  // капюшон: полусфера сзади, без конуса — иначе читается как колпак
  { shape: 'sphere', size: [0.19, 0.2, 0.2], pos: [0, 1.9, -0.07], color: JACKET_DARK, texture: 'cloth' },
  { shape: 'box', size: [0.3, 0.1, 0.16], pos: [0, 1.76, -0.04], color: JACKET_DARK, texture: 'cloth' },

  // --- руки: плечо → локоть → предплечье → кисть
  { shape: 'capsule', size: [0.15, 0.44, 0.16], pos: [-0.26, 1.64, 0], slot: 'armL', rot: [8, 0, 6], color: JACKET, texture: 'cloth' },
  { shape: 'capsule', size: [0.15, 0.44, 0.16], pos: [0.26, 1.64, 0], slot: 'armR', rot: [6, 0, -6], color: JACKET, texture: 'cloth' },
  { shape: 'capsule', size: [0.13, 0.4, 0.14], slot: 'forearmL', rot: [-24, 0, 0], color: LEATHER, texture: 'leather' },
  { shape: 'capsule', size: [0.13, 0.4, 0.14], slot: 'forearmR', rot: [-16, 0, 0], color: LEATHER, texture: 'leather' },
  { attach: 'handL', shape: 'box', size: [0.125, 0.15, 0.11], pos: [0, -0.05, 0], color: 0x2a2722, texture: 'leather' },
  { attach: 'handR', shape: 'box', size: [0.125, 0.15, 0.11], pos: [0, -0.05, 0], color: 0x2a2722, texture: 'leather' },
  { attach: 'elbowL', shape: 'box', size: [0.14, 0.11, 0.13], pos: [0, 0, 0], color: STEEL, texture: 'steel', metalness: 0.45, roughness: 0.5 },
  { attach: 'elbowR', shape: 'box', size: [0.14, 0.11, 0.13], pos: [0, 0, 0], color: STEEL, texture: 'steel', metalness: 0.45, roughness: 0.5 },

  // --- за спиной: рюкзак и винтовка на ремне
  { shape: 'box', size: [0.32, 0.38, 0.15], pos: [0, 1.48, -0.22], color: 0x35302a, texture: 'leather' },
  { shape: 'box', size: [0.09, 0.11, 0.05], pos: [0, 1.32, -0.3], color: 0x241f19, texture: 'leather' },
  { shape: 'box', size: [0.055, 0.86, 0.055], pos: [-0.05, 1.52, -0.3], rot: [0, 0, 20], color: 0x1a1714, roughness: 0.8 },
  { shape: 'box', size: [0.07, 0.15, 0.3], pos: [0.13, 1.6, -0.3], rot: [0, 0, 20], color: 0x22272e, texture: 'steel', metalness: 0.4 },
  { shape: 'box', size: [0.09, 0.11, 0.13], pos: [-0.22, 1.12, -0.28], rot: [0, 0, 20], color: 0x3a2f22, texture: 'wood' },
];

/**
 * Собирает модель бойца.
 * @returns {{group: THREE.Group, pivots: object, height: number, parts: number}}
 */
export function buildOperatorModel() {
  const group = new THREE.Group();
  const rig = buildParts(group, OPERATOR_PARTS, {});
  // нож в правой руке: кисть развёрнута так, чтобы клинок уходил вниз-вперёд
  if (rig.pivots.handR) rig.pivots.handR.rotation.set(-1.15, 0.75, 0.1);
  if (rig.pivots.forearmR) rig.pivots.forearmR.rotation.set(-0.16, 0, 0);
  if (rig.pivots.armR) rig.pivots.armR.rotation.set(0.12, 0.08, -0.1);
  return { group, pivots: rig.pivots, height: rig.height || 2.0, parts: OPERATOR_PARTS.length };
}

/** Материал латунного акцента — используется в лобби. */
export function brassMaterial() {
  return makeMaterial({ color: BRASS, metalness: 0.5, roughness: 0.4 });
}
