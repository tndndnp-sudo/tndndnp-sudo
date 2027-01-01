import * as THREE from 'three';
import { CONFIG } from './config.js';
import { resolveCircle, clampToBounds, pointInCollider, circleBlocked } from './physics.js';
import { CONTENT } from './content/index.js';

const ENEMY_TYPES = {
  drone: {
    hp: 46,
    speed: 5.3,
    radius: 0.5,
    hitRadius: 0.58,
    centerY: 1.22,
    headY: 1.45,
    headRadius: 0.26,
    behavior: 'melee',
    damage: 11,
    attackInterval: 1.15,
    score: 100,
    bodyColor: 0x25121f,
    accent: 0xff2f7d,
    flying: true,
    label: 'Дрон',
  },
  shooter: {
    hp: 64,
    speed: 3.5,
    radius: 0.55,
    hitRadius: 0.6,
    centerY: 1.25,
    headY: 1.72,
    headRadius: 0.26,
    behavior: 'ranged',
    damage: 10,
    attackInterval: 1.9,
    projectileSpeed: 17,
    preferMin: 7,
    preferMax: 13,
    score: 150,
    bodyColor: 0x1d2030,
    accent: 0xffa03b,
    flying: true,
    label: 'Стрелок',
  },
  brute: {
    hp: 200,
    speed: 2.95,
    radius: 0.85,
    hitRadius: 0.9,
    centerY: 1.15,
    headY: 1.92,
    headRadius: 0.32,
    behavior: 'melee',
    damage: 24,
    attackInterval: 1.5,
    score: 300,
    bodyColor: 0x241634,
    accent: 0xb04bff,
    flying: false,
    label: 'Тяжёлый',
  },
};

// дальше этого расстояния анимация врага считается через кадр (экономия CPU без видимой разницы)
const LOD_DISTANCE = 24;

const hexToInt = (value, fallback) =>
  /^#[0-9a-f]{6}$/i.test(String(value || '')) ? parseInt(String(value).slice(1), 16) : fallback;

/** Базовые характеристики врага + переопределения из пакета контента (редактор). */
function makeDef(typeKey) {
  const base = ENEMY_TYPES[typeKey];
  const custom = CONTENT && CONTENT.characters ? CONTENT.characters[typeKey] : null;
  if (!custom) return base;
  return {
    ...base,
    hp: custom.hp || base.hp,
    speed: custom.speed || base.speed,
    damage: custom.damage || base.damage,
    hitRadius: custom.hitRadius || base.hitRadius,
    centerY: custom.centerY || base.centerY,
    headY: custom.headY || base.headY,
    headRadius: custom.headRadius || base.headRadius,
    scale: custom.scale || 1,
    label: custom.name || base.label,
    bodyColor: hexToInt(custom.bodyColor, base.bodyColor),
    accent: hexToInt(custom.accent, base.accent),
    parts: Array.isArray(custom.parts) && custom.parts.length ? custom.parts : base.parts,
  };
}

const DEFS = {
  drone: makeDef('drone'),
  shooter: makeDef('shooter'),
  brute: makeDef('brute'),
};

/** Геометрия детали робота (кэшируется по форме и размерам). */
function partGeometry(part) {
  const a = part.size[0];
  const b = part.size[1];
  const c = part.size[2];
  const key = `part:${part.shape}:${a}:${b}:${c}`;
  return geo(key, () => {
    switch (part.shape) {
      case 'sphere':
        return new THREE.SphereGeometry(a / 2, 12, 8);
      case 'icosa':
        return new THREE.IcosahedronGeometry(a / 2, 0);
      case 'cylinder':
        return new THREE.CylinderGeometry(a / 2, a / 2, b, 10);
      case 'cone':
        return new THREE.ConeGeometry(a / 2, b, 10);
      case 'torus':
        return new THREE.TorusGeometry(a, Math.max(0.008, b), 6, 16);
      default:
        return new THREE.BoxGeometry(a, b, c);
    }
  });
}

const tmpV = new THREE.Vector3();
const tmpV2 = new THREE.Vector3();

// Геометрии врагов одинаковые для всех экземпляров — создаём один раз.
const GEO_CACHE = new Map();
function geo(key, factory) {
  let g = GEO_CACHE.get(key);
  if (!g) {
    g = factory();
    g.userData.shared = true;
    GEO_CACHE.set(key, g);
  }
  return g;
}

class Enemy {
  constructor(scene, typeKey, position, waveNumber) {
    const def = DEFS[typeKey] || ENEMY_TYPES[typeKey];
    this.scene = scene;
    this.def = def;
    this.type = typeKey;

    const hpScale = 1 + (waveNumber - 1) * CONFIG.waves.hpScalePerWave;
    const speedScale = Math.min(1.4, 1 + (waveNumber - 1) * CONFIG.waves.speedScalePerWave);

    this.maxHp = Math.round(def.hp * hpScale);
    this.hp = this.maxHp;
    this.speed = def.speed * speedScale;
    this.radius = def.radius;
    this.alive = true;
    this.pos = new THREE.Vector3(position.x, 0, position.z);
    this.vel = new THREE.Vector3();
    this.phase = Math.random() * Math.PI * 2;
    this.attackCooldown = 0.7 + Math.random() * 0.9;
    this.charge = 0;
    this.flashTimer = 0;
    this.spawnTimer = 0.4;
    this.strafeDir = Math.random() < 0.5 ? -1 : 1;
    this.strafeTimer = 1 + Math.random() * 1.8;
    this.deadTimer = 0;
    this.walkPhase = Math.random() * Math.PI * 2;
    this.damage = def.damage;
    this.avoidDir = Math.random() < 0.5 ? -1 : 1;
    this.stuckTimer = 0;
    this.lastPos = new THREE.Vector3(position.x, 0, position.z);

    this.modelScale = def.scale || 1;
    this.buildModel();
    this.group.position.set(this.pos.x, 0, this.pos.z);
    this.group.scale.setScalar(0.15 * this.modelScale);
    scene.add(this.group);
  }

  buildModel() {
    const def = this.def;
    const group = new THREE.Group();
    this.group = group;

    this.legs = [];
    this.arms = [];
    this.spinners = [];
    this.walkPhase = Math.random() * Math.PI * 2;
    this.frameParity = false;
    this.bank = 0;
    this.prevHeading = null;

    this.bodyMat = new THREE.MeshStandardMaterial({
      color: def.bodyColor,
      emissive: def.accent,
      emissiveIntensity: 0.22,
      roughness: 0.5,
      metalness: 0.35,
      flatShading: true,
    });
    this.accentMat = new THREE.MeshBasicMaterial({ color: def.accent });
    this.eyeMat = new THREE.MeshBasicMaterial({ color: 0xffffff });

    // один материал на цвет — вместо материала на каждую деталь
    const matCache = new Map();
    const materialFor = (colorHex, glow) => {
      const key = `${glow ? 'g' : 's'}:${colorHex}`;
      let mat = matCache.get(key);
      if (!mat) {
        if (glow) {
          mat = colorHex === def.accent ? this.accentMat : new THREE.MeshBasicMaterial({ color: colorHex });
        } else if (colorHex === def.bodyColor) {
          mat = this.bodyMat;
        } else {
          mat = new THREE.MeshStandardMaterial({
            color: colorHex,
            emissive: def.accent,
            emissiveIntensity: 0.14,
            roughness: 0.55,
            metalness: 0.3,
            flatShading: true,
          });
        }
        matCache.set(key, mat);
      }
      return mat;
    };

    // Модель собирается из деталей пакета контента (редактор «Грязь: Редактор»).
    // slot: body/head — статичные, legL/legR/armL/armR — на пивотах (шаг, взмах),
    //       spin — вращается.
    const parts = Array.isArray(def.parts) ? def.parts : [];
    let topY = def.centerY || 1;

    for (const part of parts) {
      const size = part.size || [0.4, 0.4, 0.4];
      const pos = part.pos || [0, def.centerY || 1, 0];
      const rot = part.rot || [0, 0, 0];
      const mesh = new THREE.Mesh(partGeometry({ shape: part.shape, size }), materialFor(hexToInt(part.color, def.bodyColor), !!part.glow));
      mesh.rotation.set((rot[0] * Math.PI) / 180, (rot[1] * Math.PI) / 180, (rot[2] * Math.PI) / 180);
      mesh.castShadow = !part.glow;

      if (part.slot === 'legL' || part.slot === 'legR' || part.slot === 'armL' || part.slot === 'armR') {
        const pivot = new THREE.Group();
        pivot.position.set(pos[0], pos[1], pos[2]);
        group.add(pivot);
        // конечность рисуется вниз от сустава
        mesh.position.set(0, -size[1] / 2, 0);
        pivot.add(mesh);
        if (part.slot === 'legL' || part.slot === 'legR') this.legs.push(pivot);
        else this.arms.push(pivot);
      } else {
        mesh.position.set(pos[0], pos[1], pos[2]);
        group.add(mesh);
        if (part.slot === 'spin') this.spinners.push(mesh);
      }

      topY = Math.max(topY, pos[1] + Math.max(size[1], size[0]) / 2);
    }

    // полоска здоровья
    const bar = new THREE.Group();
    const barBg = new THREE.Mesh(
      geo('bar-bg', () => new THREE.PlaneGeometry(0.9, 0.09)),
      new THREE.MeshBasicMaterial({ color: 0x05070c, transparent: true, opacity: 0.65, depthWrite: false }),
    );
    barBg.position.z = -0.001;
    bar.add(barBg);

    const barFill = new THREE.Mesh(
      geo('bar-fill', () => new THREE.PlaneGeometry(0.86, 0.06)),
      new THREE.MeshBasicMaterial({ color: def.accent, depthWrite: false }),
    );
    barFill.position.z = 0.001;
    bar.add(barFill);
    this.barFill = barFill;

    bar.position.y = Math.max(topY + 0.42, def.centerY + 0.6);
    bar.visible = false;
    bar.renderOrder = 3;
    group.add(bar);
    this.healthBar = bar;
  }

  get hitCenter() {
    return tmpV.set(this.pos.x, this.def.centerY, this.pos.z);
  }

  get headCenter() {
    return tmpV2.set(this.pos.x, this.def.headY, this.pos.z);
  }

  update(dt, ctx) {
    const { player, colliders, half, time } = ctx;

    if (this.spawnTimer > 0) {
      this.spawnTimer = Math.max(0, this.spawnTimer - dt);
      const t = 1 - this.spawnTimer / 0.4;
      const s = (0.15 + 0.85 * (1 - Math.pow(1 - t, 3))) * (this.modelScale || 1);
      this.group.scale.setScalar(s);
    } else if (this.group.scale.x !== (this.modelScale || 1)) {
      this.group.scale.setScalar(this.modelScale || 1);
    }

    if (this.attackCooldown > -0.5) this.attackCooldown -= dt;

    const dx = player.pos.x - this.pos.x;
    const dz = player.pos.z - this.pos.z;
    const dist = Math.hypot(dx, dz) || 0.001;
    const dirX = dx / dist;
    const dirZ = dz / dist;

    let desiredX = 0;
    let desiredZ = 0;
    let speed = this.speed;

    if (player.alive) {
      if (this.def.behavior === 'ranged') {
        this.strafeTimer -= dt;
        if (this.strafeTimer <= 0) {
          this.strafeTimer = 1.4 + Math.random() * 1.8;
          this.strafeDir *= Math.random() < 0.75 ? -1 : 1;
        }
        if (dist > this.def.preferMax) {
          desiredX = dirX;
          desiredZ = dirZ;
        } else if (dist < this.def.preferMin) {
          desiredX = -dirX;
          desiredZ = -dirZ;
        } else {
          desiredX = -dirZ * this.strafeDir;
          desiredZ = dirX * this.strafeDir;
          speed *= 0.75;
        }
      } else {
        desiredX = dirX;
        desiredZ = dirZ;
        if (this.type === 'brute' && dist < 7 && dist > 2) speed *= 1.5;
        if (dist < this.radius + 1.1) speed *= 0.35;
      }
    }

    // небольшое случайное блуждание, чтобы толпа не сливалась в линию
    this.phase += dt;
    desiredX += Math.sin(time * 0.8 + this.phase) * 0.16;
    desiredZ += Math.cos(time * 0.7 + this.phase * 1.3) * 0.16;

    // обход укрытий: если в лоб не пройти — проворачиваем направление
    const desiredLen = Math.hypot(desiredX, desiredZ);
    if (desiredLen > 0.05) {
      const nx = desiredX / desiredLen;
      const nz = desiredZ / desiredLen;
      const probe = this.radius + 1.0;
      const offsets = [0, 0.55, 1.1, 1.75, 2.4];
      let free = false;
      let bestOffset = 0;
      let bestDirX = nx;
      let bestDirZ = nz;
      for (const base of offsets) {
        if (base === 0) {
          if (
            !circleBlocked(this.pos.x + nx * probe, this.pos.z + nz * probe, this.radius, colliders) &&
            !circleBlocked(this.pos.x + nx * probe * 0.5, this.pos.z + nz * probe * 0.5, this.radius, colliders)
          ) {
            free = true;
            bestOffset = 0;
            bestDirX = nx;
            bestDirZ = nz;
            break;
          }
          continue;
        }
        const avoidDir = this.avoidDir === 1 ? 1 : -1;
        for (const sign of [avoidDir, -avoidDir]) {
          const ang = base * sign;
          const cs = Math.cos(ang);
          const sn = Math.sin(ang);
          const rx = nx * cs - nz * sn;
          const rz = nx * sn + nz * cs;
          const px = this.pos.x + rx * probe;
          const pz = this.pos.z + rz * probe;
          if (
            !circleBlocked(px, pz, this.radius, colliders) &&
            !circleBlocked(this.pos.x + rx * probe * 0.5, this.pos.z + rz * probe * 0.5, this.radius, colliders)
          ) {
            free = true;
            bestOffset = sign;
            bestDirX = rx;
            bestDirZ = rz;
            break;
          }
        }
        if (free) break;
      }
      if (free) {
        desiredX = bestDirX * desiredLen;
        desiredZ = bestDirZ * desiredLen;
        if (bestOffset !== 0) this.avoidDir = bestOffset;
      }
    }

    // если застряли — меняем сторону обхода
    this.stuckTimer += dt;
    if (this.stuckTimer > 1.2) {
      const moved = Math.hypot(this.pos.x - this.lastPos.x, this.pos.z - this.lastPos.z);
      if (moved < 0.3 && desiredLen > 0.2) this.avoidDir *= -1;
      this.lastPos.set(this.pos.x, 0, this.pos.z);
      this.stuckTimer = 0;
    }

    const targetVX = desiredX * speed;
    const targetVZ = desiredZ * speed;
    const smooth = Math.min(1, dt * 5.5);
    this.vel.x += (targetVX - this.vel.x) * smooth;
    this.vel.z += (targetVZ - this.vel.z) * smooth;

    this.pos.x += this.vel.x * dt;
    this.pos.z += this.vel.z * dt;

    if (ctx.separation) {
      this.pos.x += ctx.separation.x * dt;
      this.pos.z += ctx.separation.z * dt;
    }

    resolveCircle(this.pos, this.radius, colliders);
    clampToBounds(this.pos, this.radius, half);

    // LOD: далёкие враги анимируются через кадр — на глаз незаметно, а CPU экономит
    this.frameParity = !this.frameParity;
    const farAway = (this.pos.x - player.pos.x) ** 2 + (this.pos.z - player.pos.z) ** 2 > LOD_DISTANCE * LOD_DISTANCE;
    if (!farAway || this.frameParity) {
      // анимация: походка/парение + наклон в поворотах
      const speedRatio = Math.min(1, Math.hypot(this.vel.x, this.vel.z) / Math.max(0.2, this.speed));
      this.walkPhase += dt * (2.5 + 9 * speedRatio);

      let groupY;
      if (this.def.flying) {
        groupY = Math.sin(time * 2.4 + this.phase) * 0.09;
      } else {
        groupY = Math.abs(Math.sin(this.walkPhase)) * 0.06 * speedRatio;
      }

      this.group.position.set(this.pos.x, groupY, this.pos.z);
      this.group.lookAt(player.pos.x, groupY, player.pos.z);

      // наклон корпуса в сторону поворота
      const heading = Math.atan2(dirX, dirZ);
      let turn = 0;
      if (this.prevHeading !== null) {
        turn = heading - this.prevHeading;
        while (turn > Math.PI) turn -= Math.PI * 2;
        while (turn < -Math.PI) turn += Math.PI * 2;
      }
      this.prevHeading = heading;
      const targetBank = Math.max(-0.45, Math.min(0.45, (turn / Math.max(0.001, dt)) * 0.07));
      this.bank += (targetBank - this.bank) * Math.min(1, dt * 8);
      if (Math.abs(this.bank) > 0.002) this.group.rotateZ(this.bank);

      // «дыхание» при ходьбе у тяжёлого
      if (!this.def.flying && this.arms.length) {
        for (let i = 0; i < this.arms.length; i++) {
          this.arms[i].rotation.x = -Math.sin(this.walkPhase + i * Math.PI) * 0.5 * speedRatio;
        }
      }
      if (!this.def.flying && this.legs.length) {
        for (let i = 0; i < this.legs.length; i++) {
          this.legs[i].rotation.x = Math.sin(this.walkPhase + i * Math.PI) * 0.62 * speedRatio;
        }
      }
      if (this.def.flying && this.arms.length) {
        for (let i = 0; i < this.arms.length; i++) {
          this.arms[i].rotation.x = Math.sin(this.walkPhase * 1.4 + i * Math.PI) * 0.12;
        }
      }

      if (this.spinners.length) {
        for (let i = 0; i < this.spinners.length; i++) {
          this.spinners[i].rotation.z += dt * (6 + i * 3);
        }
      }
    }

    // вспышка от попадания
    if (this.flashTimer > 0) {
      this.flashTimer = Math.max(0, this.flashTimer - dt);
      this.bodyMat.emissiveIntensity = 0.22 + this.flashTimer * 9;
    } else if (this.bodyMat.emissiveIntensity !== 0.22) {
      this.bodyMat.emissiveIntensity = 0.22;
    }

    // телеграф выстрела у стрелка
    if (this.def.behavior === 'ranged') {
      const glow = 0.5 + Math.max(0, 1 - this.attackCooldown / 0.6) * 3.5;
      this.accentMat.color.setHex(this.def.accent).multiplyScalar(Math.min(1.6, glow));
    }

    // здоровье
    const frac = this.hp / this.maxHp;
    this.healthBar.visible = frac < 0.999;
    if (this.healthBar.visible) {
      this.barFill.scale.x = Math.max(0.001, frac);
      this.barFill.position.x = -(1 - frac) * 0.43;
      this.healthBar.quaternion.copy(this.group.quaternion).invert().multiply(ctx.camera.quaternion);
    }

    // атаки
    if (!player.alive) return;

    if (this.def.behavior === 'ranged') {
      this.charge += dt;
      if (this.attackCooldown <= 0 && this.charge > 0.35 && dist < 24) {
        this.charge = 0;
        this.attackCooldown = this.def.attackInterval * (0.85 + Math.random() * 0.5);
        ctx.fireProjectile(this, dist);
      }
    } else {
      const contact = this.radius + CONFIG.player.radius + 0.32;
      if (dist < contact && this.attackCooldown <= 0) {
        this.attackCooldown = this.def.attackInterval;
        ctx.damagePlayer(this.damage, dirX, dirZ);
        this.vel.x = -dirX * 3.5;
        this.vel.z = -dirZ * 3.5;
      }
    }
  }

  flash() {
    this.flashTimer = 0.12;
    this.bodyMat.emissiveIntensity = 0.22 + 0.12 * 9;
  }

  dispose() {
    this.scene.remove(this.group);
    this.group.traverse((obj) => {
      if (obj.geometry && !obj.geometry.userData.shared) obj.geometry.dispose();
      if (obj.material) {
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) m.dispose();
      }
    });
  }
}

/** Летающие плазменные снаряды врагов. */
class Projectiles {
  constructor(scene, effects, max = 40) {
    this.effects = effects;
    this.items = [];
    this.cursor = 0;
    const geo = new THREE.SphereGeometry(0.13, 8, 6);
    const glowGeo = new THREE.SphereGeometry(0.26, 8, 6);
    for (let i = 0; i < max; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: 0xffc46b });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.visible = false;
      const glowMat = new THREE.MeshBasicMaterial({
        color: 0xffa03b,
        transparent: true,
        opacity: 0.35,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const glow = new THREE.Mesh(glowGeo, glowMat);
      mesh.add(glow);
      mesh.renderOrder = 4;
      scene.add(mesh);
      this.items.push({ mesh, mat, glowMat, pos: new THREE.Vector3(), vel: new THREE.Vector3(), life: 0, damage: 0, active: false });
    }
  }

  spawn(position, direction, speed, damage, color = 0xffa03b) {
    const item = this.items[this.cursor];
    this.cursor = (this.cursor + 1) % this.items.length;
    item.mesh.position.copy(position);
    item.mesh.visible = true;
    item.pos.copy(position);
    item.vel.copy(direction).normalize().multiplyScalar(speed);
    item.life = 4.2;
    item.damage = damage;
    item.active = true;
    item.mat.color.set(color);
    item.glowMat.color.set(color);
    return item;
  }

  reset() {
    for (const item of this.items) {
      item.active = false;
      item.life = 0;
      item.mesh.visible = false;
    }
  }

  update(dt, { player, colliders, half, onHitPlayer, effects }) {
    for (const item of this.items) {
      if (!item.active) continue;
      item.life -= dt;
      if (item.life <= 0) {
        item.active = false;
        item.mesh.visible = false;
        continue;
      }

      item.pos.addScaledVector(item.vel, dt);
      item.mesh.position.copy(item.pos);

      // стены и препятствия
      if (pointInCollider(item.pos.x, item.pos.z, colliders, 0.05) || item.pos.y < 0.08) {
        effects.burst(item.pos, { count: 10, color: item.mat.color.getHex(), speed: 3.4, size: 0.34, life: 0.32, gravity: 3 });
        item.active = false;
        item.mesh.visible = false;
        continue;
      }

      // игрок
      if (player.alive) {
        const dx = item.pos.x - player.pos.x;
        const dz = item.pos.z - player.pos.z;
        const dy = item.pos.y - (player.pos.y + 0.95);
        if (dx * dx + dz * dz < 0.46 * 0.46 && Math.abs(dy) < 1.05) {
          onHitPlayer(item.damage, item.pos);
          effects.burst(item.pos, { count: 14, color: item.mat.color.getHex(), speed: 4, size: 0.4, life: 0.35, gravity: 4 });
          item.active = false;
          item.mesh.visible = false;
        }
      }
    }
  }
}

export class EnemyManager {
  constructor(scene, effects, audio, world) {
    this.scene = scene;
    this.effects = effects;
    this.audio = audio;
    this.world = world;
    this.enemies = [];
    this.projectiles = new Projectiles(scene, effects);
    this.spawnQueue = [];
    this.spawnTimer = 0;
    this.waveNumber = 1;
    this.onKill = null;
    this.onPlayerDamage = null;
  }

  reset() {
    for (const e of this.enemies) e.dispose();
    this.enemies.length = 0;
    this.projectiles.reset();
    this.spawnQueue.length = 0;
    this.spawnTimer = 0;
  }

  buildWaveList(waveNumber) {
    const n = Math.min(CONFIG.waves.maxCount, CONFIG.waves.firstCount + (waveNumber - 1) * CONFIG.waves.countPerWave);
    const list = [];
    if (waveNumber === 1) {
      for (let i = 0; i < n; i++) list.push('drone');
    } else if (waveNumber === 2) {
      const drones = Math.ceil(n * 0.75);
      for (let i = 0; i < drones; i++) list.push('drone');
      for (let i = 0; i < n - drones; i++) list.push('shooter');
    } else {
      const brutes = waveNumber >= 4 ? Math.min(4, 1 + Math.floor((waveNumber - 4) / 2)) : 0;
      const shooters = Math.max(1, Math.round(n * 0.34));
      const drones = Math.max(1, n - shooters - brutes);
      for (let i = 0; i < drones; i++) list.push('drone');
      for (let i = 0; i < shooters; i++) list.push('shooter');
      for (let i = 0; i < brutes; i++) list.push('brute');
    }
    // перемешиваем, чтобы типы шли вперемешку
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
  }

  queueWave(waveNumber) {
    this.waveNumber = waveNumber;
    this.spawnQueue = this.buildWaveList(waveNumber);
    this.spawnTimer = 0.6;
    return this.spawnQueue.length;
  }

  get queueLength() {
    return this.spawnQueue.length;
  }

  get aliveCount() {
    return this.enemies.length;
  }

  get waveCleared() {
    return this.spawnQueue.length === 0 && this.enemies.length === 0;
  }

  pickSpawn(playerPos) {
    const cands = this.world.spawnCandidates;
    if (!cands.length) return new THREE.Vector3(0, 0, -12);
    let best = null;
    let bestScore = -Infinity;
    for (let attempt = 0; attempt < 12; attempt++) {
      const c = cands[Math.floor(Math.random() * cands.length)];
      const d = Math.hypot(c.x - playerPos.x, c.z - playerPos.z);
      if (d < 9) continue;
      let free = true;
      for (const e of this.enemies) {
        if (Math.hypot(e.pos.x - c.x, e.pos.z - c.z) < 1.8) {
          free = false;
          break;
        }
      }
      if (!free) continue;
      const score = Math.min(d, 24) + Math.random() * 4;
      if (score > bestScore) {
        bestScore = score;
        best = c;
      }
    }
    return best ? best.clone() : cands[Math.floor(Math.random() * cands.length)].clone();
  }

  spawnEnemy(typeKey, position) {
    const enemy = new Enemy(this.scene, typeKey, position, this.waveNumber);
    this.enemies.push(enemy);
    this.effects.spawnBeam(enemy.pos, enemy.def.accent);
    return enemy;
  }

  update(dt, player, camera, time) {
    // спавн из очереди
    if (this.spawnQueue.length > 0) {
      this.spawnTimer -= dt;
      if (this.spawnTimer <= 0 && this.enemies.length < CONFIG.waves.maxAlive) {
        const type = this.spawnQueue.shift();
        const pos = this.pickSpawn(player.pos);
        this.spawnEnemy(type, pos);
        this.spawnTimer = 0.55 + Math.random() * 0.35;
      }
    }

    // расталкивание врагов между собой
    const sepX = new Float32Array(this.enemies.length);
    const sepZ = new Float32Array(this.enemies.length);
    for (let i = 0; i < this.enemies.length; i++) {
      for (let j = i + 1; j < this.enemies.length; j++) {
        const a = this.enemies[i];
        const b = this.enemies[j];
        const dx = b.pos.x - a.pos.x;
        const dz = b.pos.z - a.pos.z;
        const minDist = a.radius + b.radius + 0.15;
        const d2 = dx * dx + dz * dz;
        if (d2 > minDist * minDist || d2 < 1e-6) continue;
        const d = Math.sqrt(d2);
        const push = (minDist - d) / d;
        sepX[i] -= dx * push * 2;
        sepZ[i] -= dz * push * 2;
        sepX[j] += dx * push * 2;
        sepZ[j] += dz * push * 2;
      }
      // отталкивание от игрока
      const a = this.enemies[i];
      const dx = a.pos.x - player.pos.x;
      const dz = a.pos.z - player.pos.z;
      const minDist = a.radius + CONFIG.player.radius;
      const d2 = dx * dx + dz * dz;
      if (d2 < minDist * minDist && d2 > 1e-6) {
        const d = Math.sqrt(d2);
        const push = (minDist - d) / d;
        sepX[i] += dx * push * 4;
        sepZ[i] += dz * push * 4;
      }
    }

    const ctx = {
      player,
      camera,
      colliders: this.world.colliders,
      half: this.world.half,
      time,
      separation: { x: 0, z: 0 },
      fireProjectile: (enemy, dist) => this.fireProjectile(enemy, player, dist),
      damagePlayer: (amount, dirX, dirZ) => {
        if (this.onPlayerDamage) this.onPlayerDamage(amount, dirX, dirZ);
      },
    };

    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const enemy = this.enemies[i];
      ctx.separation = { x: sepX[i] || 0, z: sepZ[i] || 0 };
      enemy.update(dt, ctx);
      if (!enemy.alive) {
        enemy.dispose();
        this.enemies.splice(i, 1);
      }
    }

    this.projectiles.update(dt, {
      player,
      colliders: this.world.colliders,
      half: this.world.half,
      effects: this.effects,
      onHitPlayer: (damage, pos) => {
        this.effects.burst(pos, { count: 8, color: 0xff6b6b, speed: 2.5, size: 0.3, life: 0.25 });
        if (this.onPlayerDamage) this.onPlayerDamage(damage, 0, 0);
      },
    });
  }

  fireProjectile(enemy, player, dist) {
    const origin = new THREE.Vector3(enemy.pos.x, enemy.def.centerY - 0.1, enemy.pos.z);
    const target = new THREE.Vector3(player.pos.x, player.pos.y + 1.05, player.pos.z);
    // предсказание движения игрока
    const travel = Math.min(0.6, dist / enemy.def.projectileSpeed);
    target.x += player.vel.x * travel * 0.65;
    target.z += player.vel.z * travel * 0.65;

    const dir = target.sub(origin).normalize();
    // разброс
    dir.x += (Math.random() - 0.5) * 0.06;
    dir.y += (Math.random() - 0.5) * 0.05;
    dir.z += (Math.random() - 0.5) * 0.06;
    dir.normalize();

    this.projectiles.spawn(origin, dir, enemy.def.projectileSpeed, enemy.def.damage, enemy.def.accent);
    this.effects.burst(origin, { count: 5, color: enemy.def.accent, speed: 1.8, size: 0.22, life: 0.18, gravity: 0 });
    if (this.audio) this.audio.enemyShoot();
  }

  /** Наносит урон конкретному врагу. */
  damage(enemy, amount, headshot) {
    if (!enemy || !enemy.alive) return { killed: false };
    enemy.hp -= amount;
    enemy.flash();
    if (enemy.hp <= 0) {
      enemy.hp = 0;
      enemy.alive = false;
      this.effects.burst(new THREE.Vector3(enemy.pos.x, enemy.def.centerY, enemy.pos.z), {
        count: 30,
        color: enemy.def.accent,
        speed: 7,
        size: 0.55,
        life: 0.85,
        gravity: 7,
        drag: 1.6,
      });
      this.effects.flash(new THREE.Vector3(enemy.pos.x, enemy.def.centerY, enemy.pos.z), {
        color: enemy.def.accent,
        size: 1.6,
        life: 0.22,
      });
      if (this.onKill) this.onKill(enemy, headshot);
      return { killed: true };
    }
    return { killed: false };
  }

  /** Рейкаст по врагам: возвращает ближайшее попадание. */
  hitTest(origin, direction, maxDistance) {
    let best = null;
    let bestT = maxDistance;

    const testSphere = (center, radius) => {
      const ocx = center.x - origin.x;
      const ocy = center.y - origin.y;
      const ocz = center.z - origin.z;
      const tca = ocx * direction.x + ocy * direction.y + ocz * direction.z;
      if (tca < 0) return -1;
      const d2 = ocx * ocx + ocy * ocy + ocz * ocz - tca * tca;
      const r2 = radius * radius;
      if (d2 > r2) return -1;
      const thc = Math.sqrt(Math.max(0, r2 - d2));
      const t = tca - thc;
      return t < 0 ? 0 : t;
    };

    for (const enemy of this.enemies) {
      if (!enemy.alive) continue;
      const bodyCenter = enemy.hitCenter;
      const headCenter = enemy.headCenter;
      const bodyT = testSphere(bodyCenter, enemy.def.hitRadius);
      const headT = testSphere(headCenter, enemy.def.headRadius);

      let t = -1;
      let headshot = false;
      if (headT >= 0 && (bodyT < 0 || headT <= bodyT + 0.05)) {
        t = headT;
        headshot = true;
      } else if (bodyT >= 0) {
        t = bodyT;
      }
      if (t < 0 || t > bestT) continue;
      bestT = t;
      best = { enemy, distance: t, headshot };
    }
    return best;
  }

  /** Ближайший враг в конусе удара — для ножа и размашистых атак. */
  meleeHit(origin, direction, range, coneCos = 0.5) {
    let best = null;
    let bestScore = Infinity;

    for (const enemy of this.enemies) {
      if (!enemy.alive) continue;
      const cx = enemy.pos.x - origin.x;
      const cy = enemy.def.centerY - origin.y;
      const cz = enemy.pos.z - origin.z;
      const dist = Math.hypot(cx, cy, cz);
      if (dist > range + enemy.def.hitRadius) continue;
      const len = dist || 1;
      const dot = (cx * direction.x + cy * direction.y + cz * direction.z) / len;
      if (dot < coneCos) continue;
      const score = Math.max(0, dist - enemy.def.hitRadius);
      if (score < bestScore) {
        bestScore = score;
        best = { enemy, distance: dist, headshot: false, close: dist < 1.6 };
      }
    }
    return best;
  }
}
