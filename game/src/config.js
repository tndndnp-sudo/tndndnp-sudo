// Все настроечные константы игры в одном месте — удобно крутить баланс.

export const CONFIG = {
  arena: {
    half: 21.6, // половина размера арены (стены на ±half)
    wallHeight: 7.4,
  },

  player: {
    radius: 0.42,
    eyeHeight: 1.62,
    walkSpeed: 6.6,
    sprintSpeed: 9.5,
    accelGround: 60,
    accelAir: 14,
    friction: 9.5,
    jumpSpeed: 6.9,
    gravity: 24,
    maxHealth: 100,
    maxArmor: 100,
    spawn: { x: 0, z: 19, yaw: 0 },
    stepUpBob: 0.055,
  },

  weapon: {
    damage: 26,
    headshotMultiplier: 2.5,
    fireInterval: 0.104, // ~580 выстрелов в минуту
    magSize: 30,
    reloadTime: 1.5,
    baseSpread: 0.0055,
    spreadPerShot: 0.0072,
    maxSpread: 0.052,
    spreadRecover: 0.11, // доля восстановления за кадр (на секунду)
    range: 140,
    recoilPitch: 0.0135, // подброс камеры за выстрел
    recoilYaw: 0.004,
  },

  waves: {
    firstCount: 4,
    countPerWave: 2,
    maxCount: 24,
    maxAlive: 9,
    breakTime: 4.5,
    hpScalePerWave: 0.075,
    speedScalePerWave: 0.022,
  },

  pickups: {
    healAmount: 35,
    armorAmount: 40,
  },
};

export const SETTINGS_KEY = 'gryaz-arena-settings-v2';
export const BEST_KEY = 'gryaz-arena-best-v1';

export const settings = {
  sensitivity: 1,
  quality: 'high',
};

export function loadSettings() {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (typeof parsed.sensitivity === 'number') settings.sensitivity = clamp(parsed.sensitivity, 0.2, 2.4);
      if (parsed.quality === 'low' || parsed.quality === 'high') settings.quality = parsed.quality;
    }
  } catch (err) {
    /* приватный режим / запрет хранилища — играем на дефолтах */
  }
  return settings;
}

export function saveSettings() {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch (err) {
    /* ignore */
  }
}

export function loadBest() {
  try {
    return parseInt(localStorage.getItem(BEST_KEY) || '0', 10) || 0;
  } catch (err) {
    return 0;
  }
}

export function saveBest(value) {
  try {
    localStorage.setItem(BEST_KEY, String(value));
  } catch (err) {
    /* ignore */
  }
}

export function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}
