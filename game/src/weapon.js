import * as THREE from 'three';
import { CONFIG, clamp } from './config.js';

const W = CONFIG.weapon;

/** Оружие: модель в руках, патроны, перезарядка, отдача, вспышка. */
export class Weapon {
  constructor(camera, audio) {
    this.camera = camera;
    this.audio = audio;

    this.magSize = W.magSize;
    this.ammo = this.magSize;
    this.cooldown = 0;
    this.reloading = false;
    this.reloadTimer = 0;
    this.reloadSoundPlayed = false;
    this.spread = W.baseSpread;
    this.kick = 0;
    this.muzzleTimer = 0;
    this.sway = new THREE.Vector2();
    this.time = 0;
    this.emptyClicked = false;

    this.basePos = new THREE.Vector3(0.26, -0.225, -0.5);

    this.build();
  }

  build() {
    const root = new THREE.Group();
    root.position.copy(this.basePos);
    this.root = root;
    this.camera.add(root);

    const metal = new THREE.MeshStandardMaterial({ color: 0x59637a, roughness: 0.42, metalness: 0.5 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x1c2130, roughness: 0.68, metalness: 0.32 });
    const rubber = new THREE.MeshStandardMaterial({ color: 0x191d26, roughness: 0.95, metalness: 0.05 });
    const glow = new THREE.MeshBasicMaterial({ color: 0xa8fdff });
    const glowPink = new THREE.MeshBasicMaterial({ color: 0xff5fa2 });

    const add = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) => {
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(x, y, z);
      mesh.rotation.set(rx, ry, rz);
      root.add(mesh);
      return mesh;
    };

    // корпус
    add(new THREE.BoxGeometry(0.125, 0.15, 0.46), metal, 0, 0, -0.08);
    add(new THREE.BoxGeometry(0.1, 0.075, 0.2), dark, 0, 0.105, -0.14); // планка
    add(new THREE.BoxGeometry(0.106, 0.086, 0.34), dark, 0, 0.005, -0.42); // цевьё
    add(new THREE.BoxGeometry(0.06, 0.055, 0.06), metal, 0, -0.06, -0.6); // газовая трубка

    // ствол
    add(new THREE.CylinderGeometry(0.026, 0.026, 0.3, 10), metal, 0, 0.02, -0.68, Math.PI / 2, 0, 0);
    add(new THREE.CylinderGeometry(0.042, 0.042, 0.1, 10), dark, 0, 0.02, -0.84, Math.PI / 2, 0, 0);

    // магазин и рукоять
    add(new THREE.BoxGeometry(0.075, 0.19, 0.11), dark, 0, -0.15, -0.1, 0.12, 0, 0);
    add(new THREE.BoxGeometry(0.07, 0.2, 0.09), rubber, 0, -0.15, 0.08, -0.28, 0, 0);
    add(new THREE.BoxGeometry(0.05, 0.06, 0.12), metal, 0, -0.055, 0.02);

    // приклад
    add(new THREE.BoxGeometry(0.06, 0.09, 0.2), dark, 0, 0.0, 0.22);
    add(new THREE.BoxGeometry(0.055, 0.13, 0.05), rubber, 0, -0.01, 0.33);

    // прицел-голограмма
    add(new THREE.BoxGeometry(0.055, 0.055, 0.05), dark, 0, 0.145, -0.2);
    const dot = add(new THREE.BoxGeometry(0.02, 0.02, 0.006), glow, 0, 0.155, -0.175);
    dot.renderOrder = 3;

    // энергоячейка и акценты
    add(new THREE.BoxGeometry(0.09, 0.1, 0.02), glow, 0, -0.01, 0.045, 0, 0, 0);
    add(new THREE.BoxGeometry(0.132, 0.018, 0.3), glowPink, 0, 0.075, -0.1);
    add(new THREE.BoxGeometry(0.014, 0.03, 0.26), glow, 0.064, -0.02, -0.12);
    add(new THREE.BoxGeometry(0.014, 0.03, 0.26), glow, -0.064, -0.02, -0.12);

    // вспышка
    const flashMat = new THREE.MeshBasicMaterial({
      color: 0xcffdff,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const flash = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), flashMat);
    flash.position.set(0, 0.02, -0.9);
    flash.visible = false;
    flash.renderOrder = 6;
    root.add(flash);
    this.flash = flash;

    const flashCore = new THREE.Mesh(
      new THREE.SphereGeometry(0.055, 8, 6),
      new THREE.MeshBasicMaterial({ color: 0xffffff, blending: THREE.AdditiveBlending, depthWrite: false }),
    );
    flashCore.position.copy(flash.position);
    flashCore.visible = false;
    flashCore.renderOrder = 6;
    root.add(flashCore);
    this.flashCore = flashCore;

    // подсветка оружия — чтобы модель читалась в тени
    const viewLight = new THREE.PointLight(0xbfe9ff, 1.2, 2.6, 2);
    viewLight.position.set(0.1, 0.25, 0.35);
    root.add(viewLight);

    this.muzzleLocal = new THREE.Vector3(0, 0.02, -0.92);
  }

  reset() {
    this.ammo = this.magSize;
    this.cooldown = 0;
    this.reloading = false;
    this.reloadTimer = 0;
    this.reloadSoundPlayed = false;
    this.spread = W.baseSpread;
    this.kick = 0;
    this.muzzleTimer = 0;
    this.emptyClicked = false;
    this.root.position.copy(this.basePos);
    this.root.rotation.set(0, 0, 0);
  }

  get muzzleWorld() {
    return this.root.localToWorld(this.muzzleLocal.clone());
  }

  update(dt, { lookX = 0, lookY = 0, speedRatio = 0, onGround = true } = {}) {
    this.time += dt;
    if (this.cooldown > 0) this.cooldown = Math.max(0, this.cooldown - dt);

    // восстановление разброса
    const rec = 1 - Math.exp(-dt * 9);
    this.spread += (W.baseSpread - this.spread) * rec;

    // отдача модели
    this.kick = Math.max(0, this.kick - dt * 9);

    if (this.muzzleTimer > 0) {
      this.muzzleTimer = Math.max(0, this.muzzleTimer - dt);
      const on = this.muzzleTimer > 0;
      this.flash.visible = on;
      this.flashCore.visible = on;
      if (on) {
        const s = 0.7 + Math.random() * 0.7;
        this.flash.scale.setScalar(s);
        this.flash.rotation.z = Math.random() * Math.PI;
        this.flashCore.scale.setScalar(0.8 + Math.random() * 0.5);
      }
    } else {
      this.flash.visible = false;
      this.flashCore.visible = false;
    }

    // перезарядка
    let reloadDip = 0;
    if (this.reloading) {
      this.reloadTimer += dt;
      const t = clamp(this.reloadTimer / W.reloadTime, 0, 1);
      reloadDip = Math.sin(t * Math.PI) * 1.0;
      if (!this.reloadSoundPlayed && t > 0.55) {
        this.reloadSoundPlayed = true;
        if (this.audio) this.audio.reloadEnd();
      }
      if (t >= 1) {
        this.reloading = false;
        this.reloadTimer = 0;
        this.ammo = this.magSize;
        this.emptyClicked = false;
      }
    }

    // покачивание от движения + инерция мыши
    const swayX = clamp(-lookX * 0.0012, -0.04, 0.04);
    const swayY = clamp(-lookY * 0.0012, -0.04, 0.04);
    this.sway.x += (swayX - this.sway.x) * Math.min(1, dt * 9);
    this.sway.y += (swayY - this.sway.y) * Math.min(1, dt * 9);

    const bobAmp = (onGround ? 0.012 : 0.004) * (0.3 + speedRatio);
    const bobX = Math.sin(this.time * 6.2) * bobAmp;
    const bobY = Math.cos(this.time * 12.4) * bobAmp * 0.7;

    this.root.position.set(
      this.basePos.x + bobX + this.sway.x,
      this.basePos.y + bobY + this.sway.y - reloadDip * 0.22,
      this.basePos.z + this.kick * 0.075,
    );
    this.root.rotation.set(
      -this.kick * 0.22 + reloadDip * 0.5 + this.sway.y * 1.2,
      this.sway.x * 1.6 + reloadDip * 0.35,
      reloadDip * 0.35,
    );
  }

  startReload() {
    if (this.reloading || this.ammo >= this.magSize) return false;
    this.reloading = true;
    this.reloadTimer = 0;
    this.reloadSoundPlayed = false;
    if (this.audio) this.audio.reloadStart();
    return true;
  }

  /** Возвращает { spread } если выстрел состоялся. */
  tryFire() {
    if (this.reloading || this.cooldown > 0) return null;

    if (this.ammo <= 0) {
      if (!this.emptyClicked) {
        this.emptyClicked = true;
        if (this.audio) this.audio.empty();
      }
      this.startReload();
      return null;
    }

    this.ammo -= 1;
    this.cooldown = W.fireInterval;
    this.emptyClicked = false;

    const spread = this.spread;
    this.spread = Math.min(W.maxSpread, this.spread + W.spreadPerShot);

    this.kick = 1;
    this.muzzleTimer = 0.045;
    if (this.audio) this.audio.shoot();

    return { spread };
  }

  get reloadProgress() {
    return this.reloading ? clamp(this.reloadTimer / W.reloadTime, 0, 1) : 0;
  }
}
