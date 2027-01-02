// Нож-бабочка (балисонг) в трёх скинах: золотой, розово-зелёный, синий.
// Модель из двух рукоятей на шарнирах и клинка — как настоящая бабочка.

import * as THREE from 'three';
import { makeMaterial, sharedGeometry } from './parts.js';

// Каждый нож — не только скин, но и способность. Способность работает,
// пока нож в руках (кроме неона: там важен сам удар).
export const KNIFE_SKINS = [
  {
    key: 'steel',
    label: 'Кухонный',
    model: 'kitchen',
    perkTitle: 'Без бонусов',
    perk: 'Обычный кухонный нож: ни скорости, ни огня — только сталь.',
    blade: 0xc8d2e6,
    handleA: 0x3a2a1c,
    handleB: 0x4a3626,
    accent: 0xdfe7f3,
    speed: 1,
    reload: 1,
    airStrafe: false,
    holdJump: false,
    burn: false,
  },
  {
    key: 'gold',
    label: 'Золотой',
    model: 'butterfly',
    perkTitle: 'Стрейф в прыжке',
    perk: 'С золотым ножом в руке стрейф в прыжке понемногу разгоняет, а зажатый прыжок держит серию. На земле скорость обычная.',
    blade: 0xffd76a,
    handleA: 0x7a5a12,
    handleB: 0x9c7518,
    accent: 0xfff2b0,
    speed: 1,
    reload: 1,
    airStrafe: true,
    holdJump: true,
    burn: false,
  },
  {
    key: 'pinkgreen',
    label: 'Неон',
    model: 'butterfly',
    perkTitle: 'Неоновый ожог',
    perk: 'Через секунду после удара враг получает 10 урона, потом ещё раз в секунду — и так же достаётся всем в метре вокруг.',
    blade: 0xe8f2ff,
    handleA: 0xff2f7d,
    handleB: 0x3bffa2,
    accent: 0xffffff,
    speed: 1,
    reload: 1,
    airStrafe: false,
    holdJump: false,
    burn: true,
  },
  {
    key: 'blue',
    label: 'Синий',
    model: 'butterfly',
    perkTitle: 'Быстрый шаг и перезарядка',
    perk: 'С синим ножом в руке бег на 20% быстрее; перезарядка автомата идёт в 1.5 раза быстрее всегда, пока выбран этот нож.',
    blade: 0x9fc8ff,
    handleA: 0x1b3c8f,
    handleB: 0x2a52b8,
    accent: 0x35f0ff,
    speed: 1.2,
    reload: 1 / 1.5,
    airStrafe: false,
    holdJump: false,
    burn: false,
  },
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

/**
 * Кухонный нож: прямой клинок с обухом, деревянная рукоять и заклёпки.
 * Никаких шарниров — это самая простая модель из четырёх.
 */
export function buildKitchenKnife() {
  const skin = knifeSkin('steel');
  const root = new THREE.Group();
  root.userData.skin = 'steel';

  const bladeMat = makeMaterial({
    color: skin.blade,
    texture: 'steel',
    metalness: 0.5,
    roughness: 0.26,
  });
  const woodMat = makeMaterial({ color: skin.handleA, roughness: 0.8, metalness: 0.05 });
  const woodMat2 = makeMaterial({ color: skin.handleB, roughness: 0.85, metalness: 0.05 });
  const rivetMat = makeMaterial({ color: 0xb9c2d2, metalness: 0.5, roughness: 0.3 });

  // клинок: длинная узкая пластина, обух сверху, режущая кромка снизу
  const blade = new THREE.Mesh(sharedGeometry('kitchen-blade', () => new THREE.BoxGeometry(0.022, 0.048, 0.3)), bladeMat);
  blade.position.set(0, 0.004, -0.19);
  root.add(blade);

  const spine = new THREE.Mesh(sharedGeometry('kitchen-spine', () => new THREE.BoxGeometry(0.014, 0.006, 0.28)), woodMat2);
  spine.position.set(0, 0.03, -0.19);
  root.add(spine);

  // скос к острию
  const tip = new THREE.Mesh(sharedGeometry('kitchen-tip', () => new THREE.ConeGeometry(0.032, 0.1, 4)), bladeMat);
  tip.position.set(0, 0.0, -0.39);
  tip.rotation.set(-Math.PI / 2, 0, Math.PI / 4);
  tip.scale.set(0.55, 1, 1);
  root.add(tip);

  // рукоять: два бруска дерева и три заклёпки
  const grip = new THREE.Mesh(sharedGeometry('kitchen-grip', () => new THREE.BoxGeometry(0.03, 0.042, 0.17)), woodMat);
  grip.position.set(0, 0, 0.09);
  root.add(grip);

  const gripTop = new THREE.Mesh(sharedGeometry('kitchen-grip-top', () => new THREE.BoxGeometry(0.026, 0.012, 0.15)), woodMat2);
  gripTop.position.set(0, 0.026, 0.09);
  root.add(gripTop);

  for (const z of [0.03, 0.09, 0.15]) {
    const rivet = new THREE.Mesh(sharedGeometry('kitchen-rivet', () => new THREE.CylinderGeometry(0.008, 0.008, 0.05, 8)), rivetMat);
    rivet.position.set(0, 0, z);
    rivet.rotation.z = Math.PI / 2;
    root.add(rivet);
  }

  // больстер между клинком и рукоятью
  const bolster = new THREE.Mesh(sharedGeometry('kitchen-bolster', () => new THREE.BoxGeometry(0.034, 0.05, 0.02)), rivetMat);
  bolster.position.set(0, 0, 0.005);
  root.add(bolster);

  root.userData.blade = blade;
  return root;
}

/** Собирает нож по ключу скина: у стали своя кухонная модель. */
export function buildKnife(skinKey = 'steel') {
  const skin = knifeSkin(skinKey);
  return skin.model === 'kitchen' ? buildKitchenKnife() : buildButterflyKnife(skin.key);
}
