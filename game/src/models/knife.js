// Нож-бабочка (балисонг) в трёх скинах: золотой, розово-зелёный, синий.
// Модель из двух рукоятей на шарнирах и клинка — как настоящая бабочка.

import * as THREE from 'three';
import { makeMaterial, sharedGeometry } from './parts.js';

export const KNIFE_SKINS = [
  { key: 'steel', label: 'Сталь', blade: 0xc8d2e6, handleA: 0x1a1f2b, handleB: 0x262e40, accent: 0xa8fdff },
  { key: 'gold', label: 'Золотой', blade: 0xffd76a, handleA: 0x7a5a12, handleB: 0x9c7518, accent: 0xfff2b0 },
  { key: 'pinkgreen', label: 'Розово-зелёный', blade: 0xe8f2ff, handleA: 0xff2f7d, handleB: 0x3bffa2, accent: 0xffffff },
  { key: 'blue', label: 'Синий', blade: 0x9fc8ff, handleA: 0x1b3c8f, handleB: 0x2a52b8, accent: 0x35f0ff },
];

export const KNIFE_SKIN_KEYS = KNIFE_SKINS.map((skin) => skin.key);

export function knifeSkin(key) {
  return KNIFE_SKINS.find((skin) => skin.key === key) || KNIFE_SKINS[0];
}

const bladeGeometry = () => sharedGeometry('knife-blade', () => new THREE.BoxGeometry(0.028, 0.034, 0.36));
const tipGeometry = () => sharedGeometry('knife-tip', () => new THREE.ConeGeometry(0.042, 0.11, 4));
const edgeGeometry = () => sharedGeometry('knife-edge', () => new THREE.BoxGeometry(0.007, 0.012, 0.34));
const handleGeometry = () => sharedGeometry('knife-handle', () => new THREE.BoxGeometry(0.03, 0.036, 0.235));
const handlePlateGeometry = () => sharedGeometry('knife-plate', () => new THREE.BoxGeometry(0.034, 0.014, 0.2));
const pinGeometry = () => sharedGeometry('knife-pin', () => new THREE.CylinderGeometry(0.011, 0.011, 0.055, 6));
const tangGeometry = () => sharedGeometry('knife-tang', () => new THREE.BoxGeometry(0.05, 0.038, 0.07));

/**
 * Собирает нож-бабочку в нужном скине.
 * @param {string} skinKey 'steel' | 'gold' | 'pinkgreen' | 'blue'
 */
export function buildButterflyKnife(skinKey = 'steel') {
  const skin = knifeSkin(skinKey);
  const root = new THREE.Group();
  root.userData.skin = skin.key;

  const bladeMat = makeMaterial({
    color: skin.blade,
    texture: skin.key === 'gold' ? 'gold' : 'steel',
    metalness: 0.5,
    roughness: skin.key === 'gold' ? 0.24 : 0.3,
    // золото без env map иначе выглядит тёмным — подмешиваем тёплое свечение
    emissive: skin.key === 'gold' ? 0x4a3410 : 0x000000,
    emissiveIntensity: skin.key === 'gold' ? 0.5 : 1,
  });
  const handleMatA = makeMaterial({ color: skin.handleA, metalness: 0.4, roughness: 0.45 });
  const handleMatB = makeMaterial({ color: skin.handleB, metalness: 0.4, roughness: 0.45 });
  const pinMat = makeMaterial({ color: 0xd7deee, metalness: 0.45, roughness: 0.28 });
  const edgeMat = makeMaterial({ color: skin.accent, glow: true });

  // клинок
  const blade = new THREE.Mesh(bladeGeometry(), bladeMat);
  blade.position.set(0, 0.008, -0.21);
  root.add(blade);

  const tip = new THREE.Mesh(tipGeometry(), bladeMat);
  tip.position.set(0, 0.008, -0.44);
  tip.rotation.set(-Math.PI / 2, 0, Math.PI / 4);
  root.add(tip);

  const edge = new THREE.Mesh(edgeGeometry(), edgeMat);
  edge.position.set(0, 0.026, -0.21);
  root.add(edge);

  const tang = new THREE.Mesh(tangGeometry(), pinMat);
  tang.position.set(0, 0.006, 0.01);
  root.add(tang);

  // две рукояти на шарнирах
  const handleA = new THREE.Group();
  handleA.position.set(-0.016, 0, 0.035);
  handleA.rotation.set(0.42, 0.05, 0.16);
  root.add(handleA);

  const handleB = new THREE.Group();
  handleB.position.set(0.016, 0, 0.035);
  handleB.rotation.set(-0.62, -0.05, -0.12);
  root.add(handleB);

  for (const [group, mat] of [
    [handleA, handleMatA],
    [handleB, handleMatB],
  ]) {
    const body = new THREE.Mesh(handleGeometry(), mat);
    body.position.set(0, 0, 0.13);
    group.add(body);

    const plate = new THREE.Mesh(handlePlateGeometry(), pinMat);
    plate.position.set(0, 0.026, 0.13);
    group.add(plate);

    for (const z of [0.03, 0.23]) {
      const pin = new THREE.Mesh(pinGeometry(), pinMat);
      pin.position.set(0, 0.004, z);
      pin.rotation.z = Math.PI / 2;
      group.add(pin);
    }
  }

  root.userData.handles = [handleA, handleB];
  root.userData.blade = blade;
  root.userData.edge = edge;
  root.userData.baseHandles = [
    { x: handleA.rotation.x, y: handleA.rotation.y, z: handleA.rotation.z },
    { x: handleB.rotation.x, y: handleB.rotation.y, z: handleB.rotation.z },
  ];

  return root;
}
