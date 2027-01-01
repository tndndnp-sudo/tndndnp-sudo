import * as THREE from 'three';

// Прицеливание гироскопом.
//
// Берём абсолютную ориентацию устройства (deviceorientation → кватернион камеры,
// как в DeviceOrientationControls из three.js), достаём из неё направление взгляда
// и каждый кадр добавляем к прицелу только разницу с предыдущим положением.
// Поэтому гироскоп складывается со свайпами и не «дерётся» с пальцем.

const ZEE = new THREE.Vector3(0, 0, 1);
const Q1 = new THREE.Quaternion(-Math.SQRT1_2, 0, 0, Math.SQRT1_2); // -90° вокруг X
const EULER = new THREE.Euler();
const Q0 = new THREE.Quaternion();
const Q = new THREE.Quaternion();
const DIR = new THREE.Vector3();
const D2R = Math.PI / 180;
const MAX_PITCH = 1.35;

function currentScreenAngle() {
  try {
    if (typeof screen !== 'undefined' && screen.orientation && typeof screen.orientation.angle === 'number') {
      return screen.orientation.angle;
    }
  } catch (err) {
    /* ignore */
  }
  if (typeof window !== 'undefined' && typeof window.orientation === 'number') return window.orientation;
  return 0;
}

export class Gyro {
  constructor() {
    this.supported = typeof window !== 'undefined' && 'DeviceOrientationEvent' in window;
    this.enabled = false;
    this.hasData = false;
    this.strength = 1;
    this.lastEventAt = 0;
    this.lastOrientation = null;
    this.dYaw = 0;
    this.dPitch = 0;
    this._hasPrev = false;
    this._prevYaw = 0;
    this._prevPitch = 0;
    this._handler = (event) => this.onOrientation(event);
  }

  /** Включает датчик. Возвращает false, если он недоступен или запрещён. */
  async enable() {
    if (!this.supported) return false;

    const DOE = window.DeviceOrientationEvent;
    if (DOE && typeof DOE.requestPermission === 'function') {
      try {
        const result = await DOE.requestPermission();
        if (result !== 'granted') return false;
      } catch (err) {
        return false;
      }
    }

    if (!this.enabled) {
      window.addEventListener('deviceorientation', this._handler, true);
    }
    this.enabled = true;
    this.hasData = false;
    this._hasPrev = false;
    this.dYaw = 0;
    this.dPitch = 0;
    return true;
  }

  disable() {
    if (typeof window !== 'undefined') {
      window.removeEventListener('deviceorientation', this._handler, true);
    }
    this.enabled = false;
    this.hasData = false;
    this._hasPrev = false;
    this.dYaw = 0;
    this.dPitch = 0;
  }

  setStrength(value) {
    this.strength = Math.max(0.05, Math.min(3, value || 1));
  }

  /** Привязывает текущее положение телефона к текущему прицелу. */
  recenter() {
    this._hasPrev = false;
    this.dYaw = 0;
    this.dPitch = 0;
  }

  onOrientation(event) {
    if (!this.enabled) return;
    const { alpha, beta, gamma } = event;
    if (alpha === null && beta === null && gamma === null) return;

    this.lastEventAt = typeof performance !== 'undefined' ? performance.now() : Date.now();
    this.hasData = true;

    EULER.set((beta || 0) * D2R, (alpha || 0) * D2R, -(gamma || 0) * D2R, 'YXZ');
    Q.setFromEuler(EULER);
    Q.multiply(Q1);
    Q.multiply(Q0.setFromAxisAngle(ZEE, -currentScreenAngle() * D2R));

    DIR.set(0, 0, -1).applyQuaternion(Q);

    const yaw = Math.atan2(-DIR.x, -DIR.z);
    const pitch = Math.asin(Math.max(-1, Math.min(1, DIR.y)));

    if (!this._hasPrev) {
      this._prevYaw = yaw;
      this._prevPitch = pitch;
      this._hasPrev = true;
      return;
    }

    let dYaw = yaw - this._prevYaw;
    while (dYaw > Math.PI) dYaw -= Math.PI * 2;
    while (dYaw < -Math.PI) dYaw += Math.PI * 2;
    const dPitch = pitch - this._prevPitch;

    this._prevYaw = yaw;
    this._prevPitch = pitch;

    // защита от телепортов датчика
    if (Math.abs(dYaw) > 0.6 || Math.abs(dPitch) > 0.6) return;

    this.dYaw += dYaw * this.strength;
    this.dPitch += dPitch * this.strength;
  }

  /** Переносит накопленный поворот на игрока. Возвращает true, если что-то применили. */
  consume(player) {
    if (!this.enabled || !this.hasData) return false;
    if (this.dYaw === 0 && this.dPitch === 0) return false;

    player.yaw += this.dYaw;
    player.pitch = Math.max(-MAX_PITCH, Math.min(MAX_PITCH, player.pitch + this.dPitch));

    this.dYaw = 0;
    this.dPitch = 0;
    return true;
  }
}
