// 3D-предметы на арене: аптечка, бинт, энергетик, броня.
// Геометрии и материалы кэшируются, поэтому волна дропа не создаёт мусор.

import * as THREE from 'three';
import { makeMaterial, sharedGeometry } from './parts.js';

const CACHE = { geo: new Map(), mat: new Map() };

const geo = (key, factory) => {
  let value = CACHE.geo.get(key);
  if (!value) {
    value = sharedGeometry(`pickup-${key}`, factory);
    CACHE.geo.set(key, value);
  }
  return value;
};

const mat = (key, options) => {
  let value = CACHE.mat.get(key);
  if (!value) {
    value = makeMaterial(options);
    CACHE.mat.set(key, value);
  }
  return value;
};

function medkit() {
  const group = new THREE.Group();
  const box = new THREE.Mesh(geo('medkit-box', () => new THREE.BoxGeometry(0.44, 0.3, 0.28)), mat('medkit-box', { color: 0xe8eef6, texture: 'steel', metalness: 0.2, roughness: 0.6 }));
  group.add(box);

  const crossMat = mat('medkit-cross', { color: 0xff3b5c, emissive: 0x7a0b1e, emissiveIntensity: 0.6, roughness: 0.5, metalness: 0.1 });
  const crossH = new THREE.Mesh(geo('medkit-cross-h', () => new THREE.BoxGeometry(0.26, 0.06, 0.02)), crossMat);
  crossH.position.set(0, 0.02, 0.145);
  group.add(crossH);
  const crossV = new THREE.Mesh(geo('medkit-cross-v', () => new THREE.BoxGeometry(0.07, 0.2, 0.02)), crossMat);
  crossV.position.set(0, 0.02, 0.145);
  group.add(crossV);

  const handle = new THREE.Mesh(geo('medkit-handle', () => new THREE.TorusGeometry(0.09, 0.018, 10, 24, Math.PI)), mat('medkit-handle', { color: 0x9aa6bd, metalness: 0.85, roughness: 0.35 }));
  handle.position.set(0, 0.17, 0);
  handle.rotation.y = Math.PI / 2;
  group.add(handle);

  return group;
}

function bandage() {
  const group = new THREE.Group();
  const cloth = mat('bandage-cloth', { color: 0xf1e6cf, texture: 'cloth', roughness: 0.95, metalness: 0 });
  const roll = new THREE.Mesh(geo('bandage-roll', () => new THREE.CylinderGeometry(0.15, 0.15, 0.18, 24)), cloth);
  roll.rotation.z = Math.PI / 2;
  group.add(roll);

  const spiral = new THREE.Mesh(
    geo('bandage-spiral', () => new THREE.TorusGeometry(0.15, 0.018, 12, 30)),
    mat('bandage-spiral', { color: 0xd8c9a8, roughness: 0.9, metalness: 0 }),
  );
  spiral.rotation.y = Math.PI / 2;
  group.add(spiral);

  const tail = new THREE.Mesh(geo('bandage-tail', () => new THREE.BoxGeometry(0.045, 0.02, 0.26)), cloth);
  tail.position.set(0, -0.05, 0.24);
  tail.rotation.set(0.2, 0.1, 0);
  group.add(tail);

  const mark = new THREE.Mesh(geo('bandage-mark', () => new THREE.BoxGeometry(0.06, 0.06, 0.02)), mat('bandage-mark', { color: 0xff6b6b, glow: true }));
  mark.position.set(0, 0.15, 0.02);
  group.add(mark);

  return group;
}

function energy() {
  const group = new THREE.Group();
  const can = new THREE.Mesh(geo('energy-can', () => new THREE.CylinderGeometry(0.1, 0.1, 0.3, 24)), mat('energy-can', { color: 0x1b2233, texture: 'steel', metalness: 0.7, roughness: 0.35 }));
  group.add(can);

  const band = new THREE.Mesh(geo('energy-band', () => new THREE.CylinderGeometry(0.104, 0.104, 0.12, 24)), mat('energy-band', { color: 0x35f0ff, glow: true }));
  group.add(band);

  const lid = new THREE.Mesh(geo('energy-lid', () => new THREE.CylinderGeometry(0.1, 0.1, 0.03, 24)), mat('energy-lid', { color: 0xb9c6dc, metalness: 0.9, roughness: 0.3 }));
  lid.position.y = 0.16;
  group.add(lid);

  // молния на банке
  const boltMat = mat('energy-bolt', { color: 0xfff27a, glow: true });
  const boltA = new THREE.Mesh(geo('energy-bolt-a', () => new THREE.BoxGeometry(0.05, 0.09, 0.012)), boltMat);
  boltA.position.set(-0.012, 0.03, 0.104);
  boltA.rotation.z = 0.6;
  group.add(boltA);
  const boltB = new THREE.Mesh(geo('energy-bolt-b', () => new THREE.BoxGeometry(0.05, 0.09, 0.012)), boltMat);
  boltB.position.set(0.012, -0.03, 0.104);
  boltB.rotation.z = 0.6;
  group.add(boltB);

  return group;
}

function armor() {
  const group = new THREE.Group();
  const plateMat = mat('armor-plate', { color: 0x34a8e0, texture: 'steel', metalness: 0.75, roughness: 0.35, emissive: 0x0a3550, emissiveIntensity: 0.5 });
  const plate = new THREE.Mesh(geo('armor-plate', () => new THREE.BoxGeometry(0.42, 0.5, 0.09)), plateMat);
  group.add(plate);

  const top = new THREE.Mesh(geo('armor-top', () => new THREE.CylinderGeometry(0.21, 0.21, 0.09, 20, 1, false, 0, Math.PI)), plateMat);
  top.position.y = 0.26;
  top.rotation.z = Math.PI / 2;
  top.rotation.y = Math.PI / 2;
  group.add(top);

  const strap = new THREE.Mesh(geo('armor-strap', () => new THREE.BoxGeometry(0.34, 0.05, 0.03)), mat('armor-strap', { color: 0x1a2130, roughness: 0.9, metalness: 0.1 }));
  strap.position.set(0, -0.1, 0.06);
  group.add(strap);

  const shine = new THREE.Mesh(geo('armor-shine', () => new THREE.BoxGeometry(0.3, 0.06, 0.02)), mat('armor-shine', { color: 0x9fe9ff, glow: true }));
  shine.position.set(0, 0.12, 0.05);
  group.add(shine);

  return group;
}

const BUILDERS = {
  health: medkit,
  bandage,
  energy,
  armor,
};

/** Свежая группа предмета нужного вида (или null). */
export function buildPickupModel(kind) {
  const builder = BUILDERS[kind];
  if (!builder) return null;
  return builder();
}

export const PICKUP_KINDS = Object.keys(BUILDERS);
