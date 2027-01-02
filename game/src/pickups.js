import * as THREE from 'three';
import { CONFIG } from './config.js';
import { buildPickupModel } from './models/pickups.js';

// Подбираемые предметы: аптечка, бинт, энергетик, броня.
// У каждого своя 3D-модель (models/pickups.js) и своё действие.
const KIND_DEFS = {
  health: { color: 0x3bffa2, amount: CONFIG.pickups.healAmount, label: 'аптечка' },
  bandage: { color: 0xf1e6cf, amount: CONFIG.pickups.bandageAmount, label: 'бинт' },
  energy: { color: 0x35f0ff, amount: CONFIG.pickups.energyTime, label: 'энергетик' },
  armor: { color: 0x35c6ff, amount: CONFIG.pickups.armorAmount, label: 'броня' },
};

export const PICKUP_LABELS = Object.fromEntries(Object.entries(KIND_DEFS).map(([key, def]) => [key, def.label]));

/** Аптечки, бинты, энергетики и броня, которые выпадают после зачистки волны. */
export class Pickups {
  constructor(scene, effects, audio) {
    this.scene = scene;
    this.effects = effects;
    this.audio = audio;
    this.items = [];

    this.ringGeo = new THREE.TorusGeometry(0.42, 0.03, 6, 18);
    this.plateGeo = new THREE.CylinderGeometry(0.5, 0.5, 0.04, 16);
    this.materials = {};
    for (const key of Object.keys(KIND_DEFS)) {
      const color = KIND_DEFS[key].color;
      this.materials[key] = {
        ring: new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85 }),
        plate: new THREE.MeshBasicMaterial({
          color,
          transparent: true,
          opacity: 0.25,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      };
    }
  }

  spawn(position, kind) {
    const def = KIND_DEFS[kind];
    if (!def) return;
    const mats = this.materials[kind];

    const group = new THREE.Group();
    // сама модель: аптечка / рулон бинта / банка энергетика / бронеплита
    const model = buildPickupModel(kind);
    if (model) group.add(model);

    const ring = new THREE.Mesh(this.ringGeo, mats.ring);
    ring.position.y = 0.06;
    ring.rotation.x = Math.PI / 2;
    group.add(ring);

    const plate = new THREE.Mesh(this.plateGeo, mats.plate);
    plate.position.y = 0.03;
    group.add(plate);

    group.position.set(position.x, 0, position.z);
    this.scene.add(group);

    this.items.push({
      group,
      model,
      ring,
      kind,
      amount: def.amount,
      pos: new THREE.Vector3(position.x, 0, position.z),
      life: 34,
      phase: Math.random() * Math.PI * 2,
      collected: false,
    });
  }

  clear() {
    for (const item of this.items) this.scene.remove(item.group);
    this.items.length = 0;
  }

  spawnWaveDrops(world, player) {
    const spots = world.spawnCandidates.filter((c) => Math.hypot(c.x - player.pos.x, c.z - player.pos.z) > 4);
    if (!spots.length) return;

    const pick = () => spots[Math.floor(Math.random() * spots.length)];

    // аптечки и бинты — восстановление здоровья
    for (let i = 0; i < 2; i++) {
      if (Math.random() < 0.85) this.spawn(pick(), 'health');
    }
    if (Math.random() < 0.8) this.spawn(pick(), 'bandage');
    // энергетик ускоряет на время
    if (Math.random() < 0.65) this.spawn(pick(), 'energy');
    if (Math.random() < 0.7) this.spawn(pick(), 'armor');
  }

  update(dt, player, onCollect) {
    for (let i = this.items.length - 1; i >= 0; i--) {
      const item = this.items[i];
      item.life -= dt;
      item.phase += dt;

      // предмет висит над полом, крутится и покачивается
      const hover = 0.95 + Math.sin(item.phase * 2) * 0.09;
      if (item.model) {
        item.model.position.y = hover;
        item.model.rotation.y += dt * 1.1;
        const pop = item.life < 4 ? 0.85 + Math.abs(Math.sin(item.life * 8)) * 0.28 : 1;
        item.model.scale.setScalar(pop);
      }
      item.ring.rotation.z += dt * 0.8;
      item.ring.scale.setScalar(1 + Math.sin(item.phase * 2) * 0.04);

      const dx = item.pos.x - player.pos.x;
      const dz = item.pos.z - player.pos.z;
      if (!item.collected && player.alive && dx * dx + dz * dz < 1.3 * 1.3 && player.pos.y < 2) {
        item.collected = true;
        this.effects.burst(new THREE.Vector3(item.pos.x, 0.9, item.pos.z), {
          count: 16,
          color: KIND_DEFS[item.kind].color,
          speed: 4,
          size: 0.36,
          life: 0.5,
          gravity: 2,
        });
        if (this.audio) this.audio.pickup();
        if (onCollect) onCollect(item.kind, item.amount);
      }

      if (item.life <= 0 || item.collected) {
        this.scene.remove(item.group);
        this.items.splice(i, 1);
      }
    }
  }
}
