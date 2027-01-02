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
    // шкала энергетиков: 0..CONFIG.energy.max, копится из магазина
    this.energy = 0;
    this.speedBoost = 1;
    // золотой нож: стрейф в прыжке с разгоном и зажатый прыжок
    this.airStrafe = false;
    this.holdJump = false;
    this.jumpBuffer = 0;
    this.jumpHeld = false;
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

    const dirX = this.right.x * move.x + this.forward.x * move.y;
    const dirZ = this.right.z * move.x + this.forward.z * move.y;

    if (!this.onGround && this.airStrafe && move.length > 0.1) {
      // стрейф в прыжке: тянем скорость в сторону нажатия, но вектор не
      // подрезаем до максимума — поэтому при повороте экрана копится разгон
      this.vel.x += dirX * P.airStrafeAccel * dt;
      this.vel.z += dirZ * P.airStrafeAccel * dt;
      const speed = Math.hypot(this.vel.x, this.vel.z);
      const cap = P.walkSpeed * P.airStrafeCap;
      if (speed > cap) {
        const k = cap / speed;
        this.vel.x *= k;
        this.vel.z *= k;
      }
    } else if (this.onGround) {
      const targetX = dirX * maxSpeed;
      const targetZ = dirZ * maxSpeed;
      const rate = 1 - Math.exp(-P.accelGround * dt);
      this.vel.x += (targetX - this.vel.x) * rate;
      this.vel.z += (targetZ - this.vel.z) * rate;
    } else {
      // в воздухе без золотого ножа стрейфа нет: только лёгкая доводка,
      // разогнаться в прыжке нельзя — скорость та же, с какой оттолкнулся
      const targetX = dirX * maxSpeed;
      const targetZ = dirZ * maxSpeed;
      const rate = 1 - Math.exp(-P.airControl * dt);
      this.vel.x += (targetX - this.vel.x) * rate;
      this.vel.z += (targetZ - this.vel.z) * rate;
      const speed = Math.hypot(this.vel.x, this.vel.z);
      if (speed > maxSpeed) {
        const k = maxSpeed / speed;
        this.vel.x *= k;
        this.vel.z *= k;
      }
    }

    // на земле при полной остановке гасим разгон (обычное поведение)
    if (this.onGround && move.length < 0.05) {
      const friction = 1 - Math.exp(-P.friction * dt);
      this.vel.x -= this.vel.x * friction;
      this.vel.z -= this.vel.z * friction;
    }

    // золотой нож: зажатый прыжок держит серию — нажатие запоминается и
    // срабатывает сразу при касании земли
    // прыжок срабатывает на новое нажатие: зажатая кнопка не даёт серию
    // сама по себе — серию умеет только золотой нож
    const pressNow = input.hasAction('jump');
    // состояние удержания приходит из ввода отдельно от одноразового нажатия
    const holdNow = typeof input.isHolding === 'function' ? input.isHolding('jump') : pressNow;
    const jumpPressed = pressNow && !this.jumpHeld;
    this.jumpHeld = holdNow;

    if (this.holdJump) {
      if (holdNow) this.jumpBuffer = P.holdJumpBuffer;
      else if (this.jumpBuffer > 0) this.jumpBuffer = Math.max(0, this.jumpBuffer - dt);
    }

    const wantsJump = jumpPressed || (this.holdJump && (holdNow || this.jumpBuffer > 0));
    if (wantsJump && this.onGround) {
      this.vel.y = P.jumpSpeed;
      this.onGround = false;
      this.jumpBuffer = 0;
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

  /** Возвращает реально снятое здоровье. Брони нет: весь урон идёт в здоровье. */
  damage(amount) {
    if (!this.alive) return 0;
    this.health -= amount;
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

  /** Энергетик: набирает шкалу, выше 75% даёт ускорение (считает main.js). */
  addEnergy(amount) {
    const max = CONFIG.energy.max;
    const before = this.energy;
    this.energy = Math.min(max, this.energy + amount);
    return this.energy - before;
  }

  /** Шкала выше красной отметки — ускорение работает. */
  get energyBoosted() {
    return this.energy > CONFIG.energy.max * CONFIG.energy.boostThreshold;
  }
}
