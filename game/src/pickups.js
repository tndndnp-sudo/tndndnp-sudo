import * as THREE from 'three';
import { CONFIG } from './config.js';

const KIND_DEFS = {
  health: { color: 0x3bffa2, amount: CONFIG.pickups.healAmount, label: '+35 HP' },
  armor: { color: 0x35c6ff, amount: CONFIG.pickups.armorAmount, label: '+40 брони' },
};

/** Аптечки и броня, которые выпадают после зачистки волны. */
export class Pickups {
  constructor(scene, effects, audio) {
    this.scene = scene;
    this.effects = effects;
    this.audio = audio;
    this.items = [];

    this.coreGeo = new THREE.OctahedronGeometry(0.26, 0);
    this.ringGeo = new THREE.TorusGeometry(0.42, 0.03, 6, 18);
    this.plateGeo = new THREE.CylinderGeometry(0.5, 0.5, 0.04, 16);
    this.materials = {};
    for (const key of Object.keys(KIND_DEFS)) {
      const color = KIND_DEFS[key].color;
      this.materials[key] = {
        core: new THREE.MeshBasicMaterial({ color }),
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
    const core = new THREE.Mesh(this.coreGeo, mats.core);
    core.position.y = 1.0;
    group.add(core);

    const ring = new THREE.Mesh(this.ringGeo, mats.ring);
    ring.position.y = 1.0;
    ring.rotation.x = Math.PI / 2;
    group.add(ring);

    const plate = new THREE.Mesh(this.plateGeo, mats.plate);
    plate.position.y = 0.03;
    group.add(plate);

    group.position.set(position.x, 0, position.z);
    this.scene.add(group);

    this.items.push({
      group,
      core,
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
    const spots = world.spawnCandidates.filter(
      (c) => Math.hypot(c.x - player.pos.x, c.z - player.pos.z) > 4,
    );
    if (!spots.length) return;

    const pick = () => spots[Math.floor(Math.random() * spots.length)];

    const healthSpots = 2;
    for (let i = 0; i < healthSpots; i++) {
      if (Math.random() < 0.85) this.spawn(pick(), 'health');
    }
    if (Math.random() < 0.7) this.spawn(pick(), 'armor');
  }

  update(dt, player, onCollect) {
    for (let i = this.items.length - 1; i >= 0; i--) {
      const item = this.items[i];
      item.life -= dt;
      item.phase += dt;

      item.core.rotation.y += dt * 1.6;
      item.core.rotation.x += dt * 0.9;
      item.core.position.y = 1.0 + Math.sin(item.phase * 2) * 0.09;
      item.ring.rotation.z += dt * 0.8;
      item.ring.position.y = item.core.position.y;
      item.core.scale.setScalar(item.life < 4 ? 0.8 + Math.abs(Math.sin(item.life * 8)) * 0.35 : 1);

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
