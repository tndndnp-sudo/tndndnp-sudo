import * as THREE from 'three';
import { CONFIG, clamp } from './config.js';
import { resolveCircle, clampToBounds } from './physics.js';

const P = CONFIG.player;

export class Player {
  constructor(camera) {
    this.camera = camera;
    this.pos = new THREE.Vector3();
    this.vel = new THREE.Vector3();
    this.forward = new THREE.Vector3();
    this.right = new THREE.Vector3();
    this.reset();
  }

  reset() {
    this.pos.set(P.spawn.x, 0, P.spawn.z);
    this.vel.set(0, 0, 0);
    this.yaw = P.spawn.yaw;
    this.pitch = 0;
    this.health = P.maxHealth;
    this.armor = 0;
    this.speedBoost = 1;
    // баннихоп (золотой нож): прыжок не тормозит, в воздухе можно разгоняться
    this.bhop = false;
    this.bhopBuffer = 0;
    this.alive = true;
    this.onGround = true;
    this.bobTime = 0;
    this.bobOffset = 0;
    this.bobRoll = 0;
    this.recoilPitch = 0;
    this.recoilYaw = 0;
    this.shake = 0;
    this.stepAccum = 0;
    this.hurtTimer = 0;
    this.localStrafe = 0;
    this.speedRatio = 0;
    // множитель скорости от энергетика (1 — без ускорения)
    this.speedBoost = 1;
  }

  addLook(dx, dy, sensitivity) {
    this.yaw -= dx * 0.0022 * sensitivity;
    this.pitch -= dy * 0.0022 * sensitivity;
    this.pitch = clamp(this.pitch, -1.35, 1.35);
  }

  addRecoil(pitchKick, yawKick) {
    this.recoilPitch += pitchKick;
    this.recoilYaw += (Math.random() - 0.5) * 2 * yawKick;
  }

  addShake(amount) {
    this.shake = Math.min(0.55, this.shake + amount);
  }

  update(dt, input, colliders, half, audio) {
    const move = input.getMove();

    this.forward.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    this.right.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));

    const sprinting = input.isSprinting() && move.y > 0.15;
    const maxSpeed = (sprinting ? P.sprintSpeed : P.walkSpeed) * this.speedBoost;

    const targetX = (this.right.x * move.x + this.forward.x * move.y) * maxSpeed;
    const targetZ = (this.right.z * move.x + this.forward.z * move.y) * maxSpeed;

    // с баннихопом воздушный разгон почти как на земле — иначе прыжки тормозят
    const accel = this.onGround ? P.accelGround : this.bhop ? P.accelGround * 1.15 : P.accelAir;
    const rate = 1 - Math.exp(-accel * dt);
    this.vel.x += (targetX - this.vel.x) * rate;
    this.vel.z += (targetZ - this.vel.z) * rate;

    // на земле гасим разгон только при полной остановке; с баннихопом
    // трение не съедает скорость — в этом весь смысл
    if (this.onGround && move.length < 0.05 && !this.bhop) {
      const friction = 1 - Math.exp(-P.friction * dt);
      this.vel.x -= this.vel.x * friction;
      this.vel.z -= this.vel.z * friction;
    }

    // баннихоп: нажатие прыжка запоминается и срабатывает в момент касания земли
    if (this.bhop) {
      if (input.hasAction('jump')) this.bhopBuffer = 0.14;
      else if (this.bhopBuffer > 0) this.bhopBuffer = Math.max(0, this.bhopBuffer - dt);
    }

    const wantsJump = input.hasAction('jump') || (this.bhop && this.bhopBuffer > 0);
    if (wantsJump && this.onGround) {
      this.vel.y = P.jumpSpeed;
      this.onGround = false;
      this.bhopBuffer = 0;
      if (audio) audio.jump();
    }

    this.vel.y -= P.gravity * dt;

    // интегрируем
    this.pos.x += this.vel.x * dt;
    this.pos.y += this.vel.y * dt;
    this.pos.z += this.vel.z * dt;

    if (this.pos.y <= 0) {
      if (!this.onGround && this.vel.y < -6) this.addShake(0.08);
      this.pos.y = 0;
      this.vel.y = 0;
      this.onGround = true;
    }

    resolveCircle(this.pos, P.radius, colliders);
    clampToBounds(this.pos, P.radius, half);

    // покачивание камеры и шаги
    const horizSpeed = Math.hypot(this.vel.x, this.vel.z);
    this.speedRatio = clamp(horizSpeed / P.sprintSpeed, 0, 1);

    if (this.onGround && horizSpeed > 0.7) {
      const prev = this.bobTime;
      this.bobTime += dt * (4.4 + this.speedRatio * 4.2);
      if (Math.floor(prev / Math.PI) !== Math.floor(this.bobTime / Math.PI)) {
        if (audio) audio.footstep(0.6 + this.speedRatio * 0.7);
      }
    } else {
      this.bobTime += dt * 1.2;
    }

    const bobAmp = this.onGround ? P.stepUpBob * (0.35 + this.speedRatio) : 0;
    this.bobOffset = Math.sin(this.bobTime * 2) * bobAmp;
    this.bobRoll = Math.cos(this.bobTime) * bobAmp * 0.5;

    this.localStrafe += (move.x - this.localStrafe) * Math.min(1, dt * 8);

    // затухание визуальной отдачи и тряски
    const decay = Math.exp(-dt * 12);
    this.recoilPitch *= decay;
    this.recoilYaw *= decay;
    this.shake *= Math.exp(-dt * 6);
    if (this.hurtTimer > 0) this.hurtTimer = Math.max(0, this.hurtTimer - dt);
  }

  applyToCamera() {
    const shakeX = (Math.random() - 0.5) * this.shake;
    const shakeY = (Math.random() - 0.5) * this.shake;

    this.camera.position.set(
      this.pos.x,
      this.pos.y + P.eyeHeight + this.bobOffset * 0.5 + shakeY,
      this.pos.z,
    );
    this.camera.rotation.set(
      this.pitch + this.recoilPitch + shakeX * 0.6,
      this.yaw + this.recoilYaw,
      -this.localStrafe * 0.018 + this.bobRoll,
    );
    this.camera.rotation.order = 'YXZ';
  }

  get eyePosition() {
    return this.camera.position;
  }

  /** Возвращает реально снятое здоровье. */
  damage(amount) {
    if (!this.alive) return 0;
    let remaining = amount;
    if (this.armor > 0) {
      const absorbed = Math.min(this.armor, remaining * 0.6);
      this.armor -= absorbed;
      remaining -= absorbed;
    }
    this.health -= remaining;
    this.hurtTimer = 0.35;
    this.addShake(0.16 + Math.min(0.2, amount * 0.005));
    if (this.health <= 0) {
      this.health = 0;
      this.alive = false;
    }
    return amount;
  }

  heal(amount) {
    const before = this.health;
    this.health = Math.min(P.maxHealth, this.health + amount);
    return this.health - before;
  }

  addArmor(amount) {
    const before = this.armor;
    this.armor = Math.min(P.maxArmor, this.armor + amount);
    return this.armor - before;
  }
}
