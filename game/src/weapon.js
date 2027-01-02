import * as THREE from 'three';
import { buildButterflyKnife, knifeSkin, KNIFE_SKINS } from './models/knife.js';
import { settings } from './config.js';
import { CONFIG, clamp } from './config.js';

const W = CONFIG.weapon;
const K = CONFIG.weapon.knife;

const SWITCH_TIME = 0.19; // опустить/поднять модель при смене оружия

/**
 * Оружие игрока: автомат и нож.
 * Модели живут в руках (дочерние объекты камеры), стрельба/удары считаются в main.js.
 */
export class WeaponSystem {
  constructor(camera, audio) {
    this.camera = camera;
    this.audio = audio;

    this.current = 'rifle';
    this.pending = null;
    this.switchTimer = 0;
    this.switching = false;

    this.ammo = W.magSize;
    this.magSize = W.magSize;
    this.cooldown = 0;
    this.reloading = false;
    this.reloadTimer = 0;
    this.reloadSoundPlayed = false;
    // 1 — обычная перезарядка, меньше 1 — ускоренная энергетиком
    this.reloadSpeed = 1;
    this.spread = W.baseSpread;
    this.emptyClicked = false;

    this.kick = 0;
    this.muzzleTimer = 0;
    this.swingTimer = 0;
    this.sway = new THREE.Vector2();
    this.time = 0;

    this.basePos = {
      rifle: new THREE.Vector3(0.26, -0.225, -0.5),
      knife: new THREE.Vector3(0.3, -0.3, -0.52),
    };

    this.models = {};
    this.buildRifle();
    this.buildKnife();
    this.updateVisibility();
  }

  // ------------------------------------------------------------------ модели

  addPart(root, geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    mesh.rotation.set(rx, ry, rz);
    root.add(mesh);
    return mesh;
  }

  makeMaterials() {
    return {
      metal: new THREE.MeshStandardMaterial({ color: 0x59637a, roughness: 0.42, metalness: 0.5 }),
      dark: new THREE.MeshStandardMaterial({ color: 0x1c2130, roughness: 0.68, metalness: 0.32 }),
      rubber: new THREE.MeshStandardMaterial({ color: 0x191d26, roughness: 0.95, metalness: 0.05 }),
      glow: new THREE.MeshBasicMaterial({ color: 0xa8fdff }),
      glowPink: new THREE.MeshBasicMaterial({ color: 0xff5fa2 }),
    };
  }

  buildRifle() {
    const root = new THREE.Group();
    root.position.copy(this.basePos.rifle);
    this.camera.add(root);
    this.models.rifle = root;

    const { metal, dark, rubber, glow, glowPink } = this.makeMaterials();

    this.addPart(root, new THREE.BoxGeometry(0.125, 0.15, 0.46), metal, 0, 0, -0.08);
    this.addPart(root, new THREE.BoxGeometry(0.1, 0.075, 0.2), dark, 0, 0.105, -0.14);
    this.addPart(root, new THREE.BoxGeometry(0.106, 0.086, 0.34), dark, 0, 0.005, -0.42);
    this.addPart(root, new THREE.BoxGeometry(0.06, 0.055, 0.06), metal, 0, -0.06, -0.6);
    this.addPart(root, new THREE.CylinderGeometry(0.026, 0.026, 0.3, 10), metal, 0, 0.02, -0.68, Math.PI / 2);
    this.addPart(root, new THREE.CylinderGeometry(0.042, 0.042, 0.1, 10), dark, 0, 0.02, -0.84, Math.PI / 2);
    this.addPart(root, new THREE.BoxGeometry(0.075, 0.19, 0.11), dark, 0, -0.15, -0.1, 0.12);
    this.addPart(root, new THREE.BoxGeometry(0.07, 0.2, 0.09), rubber, 0, -0.15, 0.08, -0.28);
    this.addPart(root, new THREE.BoxGeometry(0.05, 0.06, 0.12), metal, 0, -0.055, 0.02);
    this.addPart(root, new THREE.BoxGeometry(0.06, 0.09, 0.2), dark, 0, 0, 0.22);
    this.addPart(root, new THREE.BoxGeometry(0.055, 0.13, 0.05), rubber, 0, -0.01, 0.33);
    this.addPart(root, new THREE.BoxGeometry(0.055, 0.055, 0.05), dark, 0, 0.145, -0.2);
    this.addPart(root, new THREE.BoxGeometry(0.02, 0.02, 0.006), glow, 0, 0.155, -0.175);
    this.addPart(root, new THREE.BoxGeometry(0.09, 0.1, 0.02), glow, 0, -0.01, 0.045);
    this.addPart(root, new THREE.BoxGeometry(0.132, 0.018, 0.3), glowPink, 0, 0.075, -0.1);
    this.addPart(root, new THREE.BoxGeometry(0.014, 0.03, 0.26), glow, 0.064, -0.02, -0.12);
    this.addPart(root, new THREE.BoxGeometry(0.014, 0.03, 0.26), glow, -0.064, -0.02, -0.12);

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

    const viewLight = new THREE.PointLight(0xbfe9ff, 1.2, 2.6, 2);
    viewLight.position.set(0.1, 0.25, 0.35);
    root.add(viewLight);

    this.muzzleLocal = new THREE.Vector3(0, 0.02, -0.92);
  }

  buildKnife() {
    const root = new THREE.Group();
    root.position.copy(this.basePos.knife);
    root.rotation.set(-0.12, -0.28, 0.22);
    this.camera.add(root);
    this.models.knife = root;

    this.applyKnifeSkin(settings.knifeSkin, root);

    const viewLight = new THREE.PointLight(0xd8f6ff, 0.9, 2.4, 2);
    viewLight.position.set(0.1, 0.25, 0.3);
    root.add(viewLight);

    this.models.knife.userData.baseRotation = root.rotation.clone();
  }

  /** Пересобирает нож-бабочку в выбранном скине. */
  applyKnifeSkin(skinKey = 'steel', root = this.models.knife) {
    if (!root) return null;
    if (this.knifeModel) {
      root.remove(this.knifeModel);
      this.knifeModel.traverse((node) => {
        if (!node.material) return;
        const list = Array.isArray(node.material) ? node.material : [node.material];
        for (const m of list) {
          if (m.userData && m.userData.shared) continue;
          m.dispose();
        }
      });
    }
    this.knifeSkin = knifeSkin(skinKey).key;
    const model = buildButterflyKnife(this.knifeSkin);
    root.add(model);
    this.knifeModel = model;
    this.knifeFlip = 0;
    return model;
  }

  /** Смена скина ножа из настроек — применяется сразу. */
  setKnifeSkin(skinKey) {
    if (this.knifeModel && skinKey === this.knifeSkin) return this.knifeSkin;
    this.applyKnifeSkin(skinKey);
    return this.knifeSkin;
  }

  get knifeSkinLabel() {
    return knifeSkin(this.knifeSkin).label;
  }

  /**
   * Анимация рукоятей бабочки: на замахе они «раскрываются».
   * @param {number} dt
   */
  updateKnifeAnimation(dt) {
    const model = this.knifeModel;
    if (!model || !model.userData.handles) return;
    this.knifeFlip = Math.max(0, (this.knifeFlip || 0) - dt * 2.6);
    const [handleA, handleB] = model.userData.handles;
    const [baseA, baseB] = model.userData.baseHandles;
    const swing = Math.sin(this.knifeFlip * Math.PI);
    handleA.rotation.x = baseA.x + swing * 1.35;
    handleB.rotation.x = baseB.x - swing * 1.35;
    handleA.rotation.z = baseA.z + swing * 0.25;
    handleB.rotation.z = baseB.z - swing * 0.25;
  }

  updateVisibility() {
    for (const key of Object.keys(this.models)) {
      this.models[key].visible = key === this.current;
    }
  }

  // ------------------------------------------------------------------ логика

  get def() {
    return this.current === 'knife' ? K : W;
  }

  get isMelee() {
    return this.current === 'knife';
  }

  get name() {
    return this.isMelee ? 'НОЖ' : 'АВТОМАТ';
  }

  get reloadDuration() {
    return W.reloadTime / (this.reloadSpeed || 1);
  }

  get reloadProgress() {
    return this.reloading ? clamp(this.reloadTimer / this.reloadDuration, 0, 1) : 0;
  }

  get muzzleWorld() {
    return this.models.rifle.localToWorld(this.muzzleLocal.clone());
  }

  reset() {
    this.current = 'rifle';
    this.pending = null;
    this.switching = false;
    this.switchTimer = 0;
    this.ammo = this.magSize;
    this.cooldown = 0;
    this.reloading = false;
    this.reloadTimer = 0;
    this.reloadSoundPlayed = false;
    this.spread = W.baseSpread;
    this.kick = 0;
    this.muzzleTimer = 0;
    this.swingTimer = 0;
    this.emptyClicked = false;
    for (const key of Object.keys(this.models)) {
      this.models[key].position.copy(this.basePos[key]);
      this.models[key].rotation.set(0, 0, 0);
    }
    this.models.knife.rotation.copy(this.models.knife.userData.baseRotation);
    this.updateVisibility();
  }

  switchTo(name) {
    if (name !== 'rifle' && name !== 'knife') return false;
    if (name === this.current && !this.switching) return false;
    if (this.switching) return false;
    this.pending = name;
    this.switching = true;
    this.switchTimer = 0;
    this.reloading = false;
    this.reloadTimer = 0;
    this.muzzleTimer = 0;
    this.swingTimer = 0;
    if (this.audio) this.audio.weaponSwitch();
    return true;
  }

  toggle() {
    return this.switchTo(this.current === 'rifle' ? 'knife' : 'rifle');
  }

  startReload() {
    if (this.isMelee || this.reloading || this.ammo >= this.magSize || this.switching) return false;
    this.reloading = true;
    this.reloadTimer = 0;
    this.reloadSoundPlayed = false;
    if (this.audio) this.audio.reloadStart();
    return true;
  }

  /** Возвращает { type: 'shot', spread } | { type: 'melee' } | null */
  tryFire() {
    if (this.switching || this.cooldown > 0) return null;

    if (this.isMelee) {
      this.cooldown = K.fireInterval;
      this.swingTimer = 0.32;
      this.kick = 0.6;
      this.knifeFlip = 1;
      if (this.audio) this.audio.slash();
      return { type: 'melee' };
    }

    if (this.reloading) return null;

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

    return { type: 'shot', spread };
  }

  update(dt, { lookX = 0, lookY = 0, speedRatio = 0, onGround = true } = {}) {
    this.time += dt;
    if (this.cooldown > 0) this.cooldown = Math.max(0, this.cooldown - dt);

    const rec = 1 - Math.exp(-dt * 9);
    this.spread += (W.baseSpread - this.spread) * rec;

    this.kick = Math.max(0, this.kick - dt * 9);
    if (this.swingTimer > 0) this.swingTimer = Math.max(0, this.swingTimer - dt);

    if (this.muzzleTimer > 0) {
      this.muzzleTimer = Math.max(0, this.muzzleTimer - dt);
      const on = this.muzzleTimer > 0;
      this.flash.visible = on;
      this.flashCore.visible = on;
      if (on) {
        this.flash.scale.setScalar(0.7 + Math.random() * 0.7);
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
      const t = clamp(this.reloadTimer / this.reloadDuration, 0, 1);
      reloadDip = Math.sin(t * Math.PI);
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

    // смена оружия: сначала опускаем, потом поднимаем новое
    let switchDip = 0;
    if (this.switching) {
      this.switchTimer += dt;
      const half = SWITCH_TIME;
      if (this.switchTimer < half) {
        switchDip = this.switchTimer / half;
      } else {
        if (this.pending) {
          this.current = this.pending;
          this.pending = null;
          this.updateVisibility();
        }
        switchDip = 1 - Math.min(1, (this.switchTimer - half) / half);
        if (this.switchTimer >= half * 2) {
          this.switching = false;
          this.switchTimer = 0;
          switchDip = 0;
        }
      }
    }

    // покачивание
    const swayX = clamp(-lookX * 0.0012, -0.04, 0.04);
    const swayY = clamp(-lookY * 0.0012, -0.04, 0.04);
    this.sway.x += (swayX - this.sway.x) * Math.min(1, dt * 9);
    this.sway.y += (swayY - this.sway.y) * Math.min(1, dt * 9);

    const bobAmp = (onGround ? 0.012 : 0.004) * (0.3 + speedRatio);
    const bobX = Math.sin(this.time * 6.2) * bobAmp;
    const bobY = Math.cos(this.time * 12.4) * bobAmp * 0.7;

    const model = this.models[this.current];
    const base = this.basePos[this.current];

    model.position.set(
      base.x + bobX + this.sway.x,
      base.y + bobY + this.sway.y - reloadDip * 0.22 - switchDip * 0.42,
      base.z + this.kick * 0.075,
    );
    model.rotation.set(
      -this.kick * 0.22 + reloadDip * 0.5 + this.sway.y * 1.2 + switchDip * 0.9,
      this.sway.x * 1.6 + reloadDip * 0.35,
      reloadDip * 0.35,
    );

    if (this.isMelee) {
      // замах ножом: рубящее движение по дуге
      const baseRot = model.userData.baseRotation;
      model.rotation.set(baseRot.x, baseRot.y, baseRot.z);
      if (this.swingTimer > 0) {
        const t = 1 - this.swingTimer / 0.32;
        const slash = Math.sin(Math.PI * t);
        model.rotation.z = baseRot.z + slash * 1.25;
        model.rotation.x = baseRot.x - slash * 0.55;
        model.rotation.y = baseRot.y + slash * 0.5;
        model.position.x = base.x + bobX + this.sway.x - slash * 0.14;
        model.position.z = base.z - slash * 0.12;
        model.position.y = base.y + bobY + this.sway.y - switchDip * 0.42 - slash * 0.05;
      } else {
        // лёгкий «вдох» в покое
        model.rotation.z = baseRot.z + Math.sin(this.time * 1.8) * 0.02;
      }
      this.updateKnifeAnimation(dt);
    }
  }
}
