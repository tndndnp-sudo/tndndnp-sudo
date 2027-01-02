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
import { getTexture, registerTextureMaterial } from './textures.js';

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
    part.rings || '',
    part.detail == null ? '' : part.detail,
    part.arc || '',
    part.taper == null ? '' : part.taper,
  ].join('|');
  const cached = GEO_CACHE.get(key);
  if (cached) return cached;

  // Сглаженные модели: сегментов больше, чем в первой версии,
  // но без фанатизма — на арене одновременно до девяти врагов.
  let geo;
  switch (part.shape) {
    case 'sphere':
      geo = new THREE.SphereGeometry(a / 2, part.segments || 20, part.rings || 14);
      break;
    case 'icosa':
      geo = new THREE.IcosahedronGeometry(a / 2, part.detail == null ? 2 : part.detail);
      break;
    case 'dodeca':
      geo = new THREE.DodecahedronGeometry(a / 2, part.detail == null ? 1 : part.detail);
      break;
    case 'cylinder':
      geo = new THREE.CylinderGeometry(
        (a / 2) * (part.taper == null ? 1 : part.taper),
        a / 2,
        b,
        part.segments || 16,
      );
      break;
    case 'cone':
      geo = new THREE.ConeGeometry(a / 2, b, part.segments || 16, 1, false);
      break;
    case 'capsule':
      geo = new THREE.CapsuleGeometry(a / 2, Math.max(0.02, b - a), part.segments || 6, part.rings || 16);
      break;
    case 'torus':
      geo = new THREE.TorusGeometry(
        a,
        Math.max(0.004, b),
        part.segments || 12,
        part.rings || 28,
        part.arc == null ? Math.PI * 2 : part.arc,
      );
      break;
    case 'plane':
      geo = new THREE.PlaneGeometry(a, b, part.segments || 1, part.rings || 1);
      break;
    default:
      geo = new THREE.BoxGeometry(a, b, Math.max(0.002, c), part.segments || 1, part.rings || 1, 1);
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
  const material = new THREE.MeshStandardMaterial({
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
  if (map) registerTextureMaterial(part.texture, material);
  return material;
}

/**
 * Скелет модели:
 *   бедро (slot legL) → колено → голень (slot shinL) → ступня (attach ankleL)
 *   плечо (slot armL) → локоть → предплечье (slot forearmL) → кисть (attach handL)
 *
 * Шарниры коленей и локтей вынесены отдельными группами, поэтому персонаж
 * сгибает ногу в колене при шаге и бьёт в локте, а не «машет рукой от плеча».
 */
const HIP_JOINTS = { legL: 'kneeL', legR: 'kneeR', armL: 'elbowL', armR: 'elbowR' };
const SEGMENT_JOINTS = { shinL: 'kneeL', shinR: 'kneeR', forearmL: 'elbowL', forearmR: 'elbowR' };
const END_JOINTS = { kneeL: 'ankleL', kneeR: 'ankleR', elbowL: 'handL', elbowR: 'handR' };

/**
 * Собирает модель из деталей.
 * @param {THREE.Group} parent куда добавлять
 * @param {Array} parts список деталей
 * @param {object} context { bodyMat, accentMat }
 * @returns {{legs: Array, arms: Array, knees: Array, elbows: Array, ankles: Array, hands: Array,
 *   spinners: Array, pivots: object, height: number}}
 */
export function buildParts(parent, parts, context = {}) {
  const legs = [];
  const arms = [];
  const knees = [];
  const elbows = [];
  const ankles = [];
  const hands = [];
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
    const isHip = !!HIP_JOINTS[slot];
    const isSegment = !!SEGMENT_JOINTS[slot];

    if (isHip) {
      // плечо или бедро: шарнир в точке pos, деталь растёт вниз
      const pivot = new THREE.Group();
      pivot.position.set(pos[0], pos[1], pos[2]);
      parent.add(pivot);
      mesh.position.set(0, -size[1] / 2, 0);
      pivot.add(mesh);
      pivots[slot] = pivot;
      const isLeg = slot === 'legL' || slot === 'legR';
      (isLeg ? legs : arms).push(pivot);
      height = Math.max(height, pos[1] + Math.max(size[0], size[1]) / 2);

      if (part.joint !== false) {
        const jointKey = HIP_JOINTS[slot];
        const joint = new THREE.Group();
        joint.position.set(0, -size[1], 0);
        pivot.add(joint);
        pivots[jointKey] = joint;
        (isLeg ? knees : elbows).push(joint);

        // ступня/кисть обычно появляются концом голени/предплечья,
        // отдельная точка нужна только если сегмента нет вовсе
        if (part.endJoint === true) {
          const endKey = END_JOINTS[jointKey];
          const end = new THREE.Group();
          joint.add(end);
          pivots[endKey] = end;
          (isLeg ? ankles : hands).push(end);
        }
      }
    } else if (isSegment) {
      // голень или предплечье: висит на колене/локте
      const jointKey = SEGMENT_JOINTS[slot];
      const joint = pivots[jointKey] || parent;
      const segment = new THREE.Group();
      segment.position.set(0, 0, 0);
      joint.add(segment);
      mesh.position.set(0, -size[1] / 2, 0);
      segment.add(mesh);
      pivots[slot] = segment;

      if (part.joint !== false) {
        const endKey = END_JOINTS[jointKey];
        const end = new THREE.Group();
        end.position.set(0, -size[1], 0);
        segment.add(end);
        pivots[endKey] = end;
        (endKey.startsWith('ankle') ? ankles : hands).push(end);
      }
    } else if (part.attach && pivots[part.attach]) {
      mesh.position.set(pos[0], pos[1], pos[2]);
      pivots[part.attach].add(mesh);
    } else {
      mesh.position.set(pos[0], pos[1], pos[2]);
      parent.add(mesh);
      if (slot === 'spin') spinners.push(mesh);
    }
  }

  return { legs, arms, knees, elbows, ankles, hands, spinners, pivots, height };
}

/** Геометрия из общего кэша: одинаковые детали не дублируются в памяти. */
export function sharedGeometry(key, factory) {
  const cached = GEO_CACHE.get(key);
  if (cached) return cached;
  const geo = factory();
  geo.userData.shared = true;
  GEO_CACHE.set(key, geo);
  return geo;
}

/**
 * Материал «как в игре»: без карты окружения металличность выше ~0.55
 * уводит меш в чёрный, поэтому значение подрезается.
 */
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
  const map = texture ? getTexture(texture) : null;
  const material = new THREE.MeshStandardMaterial({
    color,
    map,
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
  if (map) registerTextureMaterial(texture, material);
  return material;
}

/* eslint-disable no-unused-vars */
export const degrees = (value) => value * DEG;
