// 3D-оружие в руках врагов: коса жнеца и топор палача.
// Всё собрано из простых геометрий + процедурных текстур (дерево, сталь).

import * as THREE from 'three';
import { makeMaterial, sharedGeometry } from './parts.js';

const scytheBladeGeometry = () =>
  sharedGeometry('scythe-blade', () => {
    const shape = new THREE.Shape();
    shape.moveTo(0, 0);
    shape.quadraticCurveTo(0.62, 0.78, 1.5, 0.46);
    shape.quadraticCurveTo(0.78, 0.3, 0.24, -0.14);
    shape.lineTo(0, 0);
    return new THREE.ExtrudeGeometry(shape, { depth: 0.045, bevelEnabled: false, curveSegments: 20 });
  });

const axeBladeGeometry = () =>
  sharedGeometry('axe-blade', () => {
    const shape = new THREE.Shape();
    shape.moveTo(0, -0.24);
    shape.lineTo(0.16, -0.3);
    shape.lineTo(0.42, -0.12);
    shape.lineTo(0.42, 0.12);
    shape.lineTo(0.16, 0.3);
    shape.lineTo(0, 0.24);
    shape.lineTo(0, -0.24);
    return new THREE.ExtrudeGeometry(shape, { depth: 0.05, bevelEnabled: false, curveSegments: 20 });
  });

/**
 * Коса: древко вверх от ладони, серп на конце.
 * @param {number} accent цвет свечения лезвия
 */
export function buildScythe(accent = 0x8dff7a) {
  const group = new THREE.Group();

  const wood = makeMaterial({ color: 0x8a6a44, texture: 'wood', roughness: 0.9, metalness: 0.05 });
  const steel = makeMaterial({ color: 0xa8b4cc, texture: 'steel', roughness: 0.35, metalness: 0.85 });
  const edge = makeMaterial({ color: accent, glow: true });
  const wrap = makeMaterial({ color: 0x241a18, texture: 'leather', roughness: 0.95, metalness: 0 });

  const shaft = new THREE.Mesh(sharedGeometry('scythe-shaft', () => new THREE.CylinderGeometry(0.045, 0.055, 2.4, 18)), wood);
  shaft.position.set(0, 0.55, 0);
  group.add(shaft);

  // обмотка рукояти
  for (let i = 0; i < 3; i++) {
    const ring = new THREE.Mesh(sharedGeometry('scythe-wrap', () => new THREE.CylinderGeometry(0.06, 0.06, 0.1, 16)), wrap);
    ring.position.set(0, -0.34 + i * 0.16, 0);
    group.add(ring);
  }

  // пятка древка
  const butt = new THREE.Mesh(sharedGeometry('scythe-butt', () => new THREE.ConeGeometry(0.055, 0.16, 16)), steel);
  butt.position.set(0, -0.68, 0);
  butt.rotation.x = Math.PI;
  group.add(butt);

  // серп
  const blade = new THREE.Mesh(scytheBladeGeometry(), steel);
  blade.position.set(0.02, 1.72, 0.02);
  blade.rotation.x = -Math.PI / 2;
  blade.rotation.z = -0.12;
  group.add(blade);

  // светящаяся кромка чуть ниже лезвия
  const glow = new THREE.Mesh(sharedGeometry('scythe-glow', () => new THREE.BoxGeometry(1.16, 0.014, 0.03)), edge);
  glow.position.set(0.62, 1.68, -0.16);
  glow.rotation.y = 0.1;
  group.add(glow);

  // крепление серпа
  const collar = new THREE.Mesh(sharedGeometry('scythe-collar', () => new THREE.CylinderGeometry(0.075, 0.075, 0.2, 16)), steel);
  collar.position.set(0, 1.66, 0);
  group.add(collar);

  return group;
}

/** Тяжёлый топор палача: древко и две симметричные половины лезвия. */
export function buildAxe() {
  const group = new THREE.Group();

  const wood = makeMaterial({ color: 0x6d5136, texture: 'wood', roughness: 0.92, metalness: 0.05 });
  const steel = makeMaterial({ color: 0x9aa6bd, texture: 'steel', roughness: 0.32, metalness: 0.9 });
  const dark = makeMaterial({ color: 0x3d4657, texture: 'steel', roughness: 0.5, metalness: 0.8 });

  const shaft = new THREE.Mesh(sharedGeometry('axe-shaft', () => new THREE.CylinderGeometry(0.055, 0.07, 1.75, 18)), wood);
  shaft.position.set(0, 0.2, 0);
  group.add(shaft);

  for (const side of [-1, 1]) {
    const blade = new THREE.Mesh(axeBladeGeometry(), steel);
    blade.position.set(0, 1.02, 0);
    blade.rotation.y = side > 0 ? 0 : Math.PI;
    blade.scale.setScalar(1.05);
    group.add(blade);
  }

  const cap = new THREE.Mesh(sharedGeometry('axe-cap', () => new THREE.ConeGeometry(0.075, 0.26, 16)), dark);
  cap.position.set(0, 1.32, 0);
  group.add(cap);

  const collar = new THREE.Mesh(sharedGeometry('axe-collar', () => new THREE.CylinderGeometry(0.085, 0.085, 0.16, 16)), dark);
  collar.position.set(0, 0.86, 0);
  group.add(collar);

  const grip = new THREE.Mesh(sharedGeometry('axe-grip', () => new THREE.CylinderGeometry(0.068, 0.068, 0.34, 16)), dark);
  grip.position.set(0, -0.36, 0);
  group.add(grip);

  return group;
}
