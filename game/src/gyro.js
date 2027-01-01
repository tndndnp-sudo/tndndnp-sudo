import * as THREE from 'three';

// Прицеливание гироскопом.
//
// Берём абсолютную ориентацию устройства (deviceorientation → кватернион камеры,
// как в DeviceOrientationControls из three.js), достаём из неё направление взгляда
// и каждый кадр добавляем к прицелу только разницу с предыдущим положением.
// Поэтому гироскоп складывается со свайпами и не «дерётся» с пальцем.
//
// Оптимизация: обработчик события только запоминает последние числа (это дёшево),
// а вся математика считается один раз за кадр в consume(). Если датчик сыплет
// 100+ событий в секунду, мы всё равно тратим на него не больше одного расчёта
// на кадр и не копим мусор в куче — все векторы созданы заранее.

const ZEE = new THREE.Vector3(0, 0, 1);
const Q1 = new THREE.Quaternion(-Math.SQRT1_2, 0, 0, Math.SQRT1_2); // -90° вокруг X
const EULER = new THREE.Euler();
const Q0 = new THREE.Quaternion();
const Q = new THREE.Quaternion();
const DIR = new THREE.Vector3();
const D2R = Math.PI / 180;
const MAX_PITCH = 1.35;
const DEAD_ZONE = 0.00035; // рад: отсекаем дрожание датчика
const MAX_STEP = 0.6; // рад: скачок ориентации = потеря данных, не телепортируем прицел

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
    this.invert = false;
    this.smoothing = 0;
    this.lastEventAt = 0;
    this.screenAngle = currentScreenAngle() * D2R;

    this.dYaw = 0;
    this.dPitch = 0;
    this._pendingYaw = 0;
    this._pendingPitch = 0;

    this._alpha = 0;
    this._beta = 0;
    this._gamma = 0;
    this._fresh = false;

    this._hasPrev = false;
    this._prevYaw = 0;
    this._prevPitch = 0;

    this._handler = (event) => this.onOrientation(event);
    this._onScreenChange = () => {
      this.screenAngle = currentScreenAngle() * D2R;
    };

    if (typeof window !== 'undefined') {
      window.addEventListener('orientationchange', this._onScreenChange, { passive: true });
    }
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
      // passive: браузер не ждёт наш обработчик и не блокирует прокрутку/жесты
      window.addEventListener('deviceorientation', this._handler, { capture: true, passive: true });
    }
    this.enabled = true;
    this.hasData = false;
    this._fresh = false;
    this._hasPrev = false;
    this.dYaw = 0;
    this.dPitch = 0;
    this._pendingYaw = 0;
    this._pendingPitch = 0;
    this.screenAngle = currentScreenAngle() * D2R;
    return true;
  }

  disable() {
    if (typeof window !== 'undefined') {
      window.removeEventListener('deviceorientation', this._handler, true);
    }
    this.enabled = false;
    this.hasData = false;
    this._fresh = false;
    this._hasPrev = false;
    this.dYaw = 0;
    this.dPitch = 0;
    this._pendingYaw = 0;
    this._pendingPitch = 0;
  }

  setStrength(value) {
    this.strength = Math.max(0.05, Math.min(3, value || 1));
  }

  setInvert(value) {
    this.invert = !!value;
  }

  setSmoothing(value) {
    this.smoothing = Math.max(0, Math.min(0.85, Number(value) || 0));
  }

  /** Привязывает текущее положение телефона к текущему прицелу. */
  recenter() {
    this._hasPrev = false;
    this.dYaw = 0;
    this.dPitch = 0;
    this._pendingYaw = 0;
    this._pendingPitch = 0;
  }

  /** Обработчик события: только запоминаем числа, без математики и без мусора. */
  onOrientation(event) {
    if (!this.enabled) return;
    const alpha = event.alpha;
    const beta = event.beta;
    const gamma = event.gamma;
    if (alpha === null && beta === null && gamma === null) return;

    this._alpha = alpha || 0;
    this._beta = beta || 0;
    this._gamma = gamma || 0;
    this._fresh = true;
    this.hasData = true;
    this.lastEventAt = typeof performance !== 'undefined' ? performance.now() : Date.now();
  }

  /** Пересчитывает поворот из последнего сэмпла (не чаще раза за кадр). */
  _integrate() {
    if (!this._fresh) return false;
    this._fresh = false;

    // Порядок как в DeviceOrientationControls: YXZ + поправка на -90° по X + экран.
    EULER.set(this._beta * D2R, this._alpha * D2R, -this._gamma * D2R, 'YXZ');
    Q.setFromEuler(EULER);
    Q.multiply(Q1);
    Q.multiply(Q0.setFromAxisAngle(ZEE, -this.screenAngle));

    DIR.set(0, 0, -1).applyQuaternion(Q);

    const yaw = Math.atan2(-DIR.x, -DIR.z);
    const sinPitch = DIR.y > 1 ? 1 : DIR.y < -1 ? -1 : DIR.y;
    const pitch = Math.asin(sinPitch);

    if (!this._hasPrev) {
      this._prevYaw = yaw;
      this._prevPitch = pitch;
      this._hasPrev = true;
      return false;
    }

    let dYaw = yaw - this._prevYaw;
    if (dYaw > Math.PI) dYaw -= Math.PI * 2;
    else if (dYaw < -Math.PI) dYaw += Math.PI * 2;
    let dPitch = pitch - this._prevPitch;

    this._prevYaw = yaw;
    this._prevPitch = pitch;

    // скачок датчика (потеря кадров, поворот экрана) — не применяем
    if (dYaw > MAX_STEP || dYaw < -MAX_STEP || dPitch > MAX_STEP || dPitch < -MAX_STEP) return false;

    // мёртвая зона: убираем микро-дрожание, из-за которого картинка «плывёт»
    if (dYaw > -DEAD_ZONE && dYaw < DEAD_ZONE) dYaw = 0;
    if (dPitch > -DEAD_ZONE && dPitch < DEAD_ZONE) dPitch = 0;
    if (dYaw === 0 && dPitch === 0) return false;

    this._pendingYaw += dYaw * this.strength;
    this._pendingPitch += dPitch * this.strength * (this.invert ? -1 : 1);
    return true;
  }

  /**
   * Переносит накопленный поворот на игрока. Вызывается один раз за кадр.
   * Сглаживание не теряет поворот: недокрученное остаётся в pending.
   */
  consume(player, dt = 1 / 60) {
    if (!this.enabled || !this.hasData) return false;
    this._integrate();

    if (this.smoothing > 0 && (this._pendingYaw !== 0 || this._pendingPitch !== 0)) {
      // доля, которую применяем за этот кадр (зависит от dt, чтобы не зависеть от FPS)
      const k = Math.min(1, (1 - this.smoothing) * Math.max(1, dt * 60));
      this.dYaw = this._pendingYaw * k;
      this.dPitch = this._pendingPitch * k;
      this._pendingYaw -= this.dYaw;
      this._pendingPitch -= this.dPitch;
      // остаток не держим слишком долго
      if (Math.abs(this._pendingYaw) < 1e-5) this._pendingYaw = 0;
      if (Math.abs(this._pendingPitch) < 1e-5) this._pendingPitch = 0;
    } else {
      this.dYaw = this._pendingYaw;
      this.dPitch = this._pendingPitch;
      this._pendingYaw = 0;
      this._pendingPitch = 0;
    }

    if (this.dYaw === 0 && this.dPitch === 0) return false;

    player.yaw += this.dYaw;
    const pitch = player.pitch + this.dPitch;
    player.pitch = pitch > MAX_PITCH ? MAX_PITCH : pitch < -MAX_PITCH ? -MAX_PITCH : pitch;

    this.dYaw = 0;
    this.dPitch = 0;
    return true;
  }
}
