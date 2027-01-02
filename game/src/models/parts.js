// Сборщик 3D-моделей из простых деталей: призмы, сферы, конусы, капсулы.
// Деталь — обычный объект, поэтому модель персонажа читается как список:
//
//   { shape:'capsule', size:[0.18, 0.95, 0.18], pos:[0.22, 0.95, 0], slot:'legL', texture:'flesh' }
//
// Слоты:
//   legL/legR/armL/armR — деталь висит на шарнире (ходит/машет),
//   spin                — вращается,
//   attach:<slot>       — прикрепить к уже созданному шарниру,
//   (иначе)             — статичная деталь в группе.

import * as THREE from 'three';
import { getTexture } from './textures.js';

const GEO_CACHE = new Map();
const DEG = Math.PI / 180;

function geometryFor(part) {
  const [a, b, c] = part.size;
  const key = [
    part.shape,
    a,
    b,
    c,
    part.segments || '',
    part.arc || '',
    part.taper == null ? '' : part.taper,
  ].join('|');
  const cached = GEO_CACHE.get(key);
  if (cached) return cached;

  let geo;
  switch (part.shape) {
    case 'sphere':
      geo = new THREE.SphereGeometry(a / 2, part.segments || 12, part.rings || 8);
      break;
    case 'icosa':
      geo = new THREE.IcosahedronGeometry(a / 2, 0);
      break;
    case 'dodeca':
      geo = new THREE.DodecahedronGeometry(a / 2, 0);
      break;
    case 'cylinder':
      geo = new THREE.CylinderGeometry((a / 2) * (part.taper == null ? 1 : part.taper), a / 2, b, part.segments || 10);
      break;
    case 'cone':
      geo = new THREE.ConeGeometry(a / 2, b, part.segments || 10);
      break;
    case 'capsule':
      geo = new THREE.CapsuleGeometry(a / 2, Math.max(0.02, b - a), 3, 8);
      break;
    case 'torus':
      geo = new THREE.TorusGeometry(a, Math.max(0.004, b), 6, part.segments || 16, part.arc == null ? Math.PI * 2 : part.arc);
      break;
    case 'plane':
      geo = new THREE.PlaneGeometry(a, b);
      break;
    default:
      geo = new THREE.BoxGeometry(a, b, Math.max(0.002, c));
      break;
  }
  geo.userData.shared = true;
  GEO_CACHE.set(key, geo);
  return geo;
}

function materialFor(part, context) {
  if (part.tint === 'body' && context.bodyMat) return context.bodyMat;
  if (part.tint === 'accent' && context.accentMat) return context.accentMat;

  const opacity = part.opacity == null ? 1 : part.opacity;
  const transparent = opacity < 1;

  if (part.glow) {
    return new THREE.MeshBasicMaterial({
      color: part.color,
      transparent,
      opacity,
      depthWrite: !transparent,
      side: part.side || THREE.FrontSide,
    });
  }

  const map = part.texture ? getTexture(part.texture) : null;
  return new THREE.MeshStandardMaterial({
    color: part.color,
    map,
    roughness: part.roughness == null ? 0.72 : part.roughness,
    // без env map высокий metalness уводит меш в чёрный — держим потолок
    metalness: Math.min(part.metalness == null ? 0.22 : part.metalness, 0.55),
    flatShading: true,
    emissive: part.emissive || 0x000000,
    emissiveIntensity: part.emissiveIntensity == null ? 1 : part.emissiveIntensity,
    transparent,
    opacity,
    depthWrite: !transparent,
    side: part.side || THREE.FrontSide,
  });
}

/**
 * Собирает модель из деталей.
 * @param {THREE.Group} parent куда добавлять
 * @param {Array} parts список деталей
 * @param {object} context { bodyMat, accentMat }
 */
export function buildParts(parent, parts, context = {}) {
  const legs = [];
  const arms = [];
  const spinners = [];
  const pivots = {};
  let height = 0;

  for (const part of parts) {
    const size = part.size || [0.3, 0.3, 0.3];
    const pos = part.pos || [0, 0, 0];
    const rot = part.rot || [0, 0, 0];
    const mesh = new THREE.Mesh(geometryFor({ ...part, size }), materialFor(part, context));
    mesh.rotation.set(rot[0] * DEG, rot[1] * DEG, rot[2] * DEG);
    mesh.castShadow = part.shadow !== false;

    const slot = part.slot || '';
    const isLimb = slot === 'legL' || slot === 'legR' || slot === 'armL' || slot === 'armR';

    if (isLimb) {
      const pivot = new THREE.Group();
      pivot.position.set(pos[0], pos[1], pos[2]);
      parent.add(pivot);
      // конечность растёт вниз от шарнира
      mesh.position.set(0, -size[1] / 2, 0);
      pivot.add(mesh);
      pivots[slot] = pivot;
      if (slot === 'legL' || slot === 'legR') legs.push(pivot);
      else arms.push(pivot);
    } else if (part.attach && pivots[part.attach]) {
      mesh.position.set(pos[0], pos[1], pos[2]);
      pivots[part.attach].add(mesh);
    } else {
      mesh.position.set(pos[0], pos[1], pos[2]);
      parent.add(mesh);
      if (slot === 'spin') spinners.push(mesh);
    }

    height = Math.max(height, pos[1] + Math.max(size[0], size[1]) / 2);
  }

  return { legs, arms, spinners, pivots, height };
}

/** Общая геометрия по требованию (для оружия и предметов). */
export function sharedGeometry(key, factory) {
  const cached = GEO_CACHE.get(key);
  if (cached) return cached;
  const geo = factory();
  geo.userData.shared = true;
  GEO_CACHE.set(key, geo);
  return geo;
}

/** Материал нужного вида — с текстурой и свечением, если надо. */
export function makeMaterial(options = {}) {
  const {
    color = 0xffffff,
    texture = null,
    glow = false,
    metalness = 0.22,
    roughness = 0.72,
    emissive = 0x000000,
    emissiveIntensity = 1,
    opacity = 1,
    side = THREE.FrontSide,
  } = options;
  const transparent = opacity < 1;
  if (glow) {
    return new THREE.MeshBasicMaterial({ color, transparent, opacity, depthWrite: !transparent, side });
  }
  return new THREE.MeshStandardMaterial({
    color,
    map: texture ? getTexture(texture) : null,
    // потолок металличности: без env map всё выше ~0.55 рендерится чёрным
    metalness: Math.min(metalness, 0.55),
    roughness,
    flatShading: true,
    emissive,
    emissiveIntensity,
    transparent,
    opacity,
    depthWrite: !transparent,
    side,
  });
}

/* eslint-disable no-unused-vars */
export const degrees = (value) => value * DEG;
