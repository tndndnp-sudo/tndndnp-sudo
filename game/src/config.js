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
    spawn: { x: 0, z: 19, yaw: 0 },
    stepUpBob: 0.055,
    // золотой нож: в прыжке можно стрейфить и понемногу разгоняться
    airControl: 3.2, // в воздухе без золотого ножа почти нет управления
    airStrafeAccel: 24,
    airStrafeCap: 2.15, // потолок разгона, чтобы не улететь через арену
    holdJumpBuffer: 0.14,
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
    shake: 0.055, // тряска камеры на выстрел
    knife: {
      damage: 62,
      headshotMultiplier: 1.3,
      fireInterval: 0.46,
      range: 2.7,
      coneCos: 0.5, // насколько широко бьёт замах
      recoilPitch: 0.006,
      recoilYaw: 0.003,
      shake: 0.11,
      // неоновый нож: урон приходит через секунду после удара, потом раз в секунду
      burnTime: 4,
      burnDps: 10,
      burnRadius: 1,
      burnDelay: 1,
    },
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

  // Шкала энергетиков: 0..200. Энергетик из магазина набирает 50,
  // ускорение включается, только когда шкала выше 75% (красная отметка).
  energy: {
    max: 200,
    perDrink: 50,
    boostThreshold: 0.75,
    boost: 1.1,
  },

  // Магазин в лобби: цены в метровалюте (ʍ).
  shop: {
    medkit: { label: 'Аптечка', price: 2000, heal: 50 },
    energy: { label: 'Энергетик', price: 60, charge: 50 },
  },

  // Экономика вылазки.
  economy: {
    currency: 'ʍ',
    // сколько метровалюты падает с моба
    killReward: {
      drone: 100,
      shooter: 150,
      skinwalker: 300,
      brute: 300,
      reaper: 450,
      executioner: 450,
    },
    // рост награды: с каждой волны множитель умножается на шаг своей полосы
    waveGrowth: [
      { upTo: 10, step: 1.2 },
      { upTo: 20, step: 1.15 },
      { upTo: 30, step: 1.1 },
      { upTo: 50, step: 1.07 },
      { upTo: Infinity, step: 1.05 },
    ],
    deathKeep: 0.05, // при смерти на руках остаётся 5% нафармленного
    evacEveryWaves: 10, // выход эвакуации на 10, 20, 30…
  },

  // Броня убрана: урон идёт сразу в здоровье.
};

export const SETTINGS_KEY = 'gryaz-arena-settings-v3';
export const WALLET_KEY = 'gryaz-arena-wallet-v1';
export const INVENTORY_KEY = 'gryaz-arena-inventory-v1';
export const LEGACY_SETTINGS_KEY = 'gryaz-arena-settings-v2';
export const BEST_KEY = 'gryaz-arena-best-v1';

/** Значения по умолчанию: от них считается и «Сброс». */
export const DEFAULT_SETTINGS = {
  sensitivity: 1,
  // auto | low | medium | high — «auto» сам подбирает уровень по FPS
  quality: 'auto',
  // чувствительность тач-управления: свайп по экрану и свайп по кнопке огня
  look: { touch: 2.4, fireDrag: 1.15 },
  gyro: { enabled: false, strength: 1, invert: false, smoothing: 0 },
  crosshair: { style: 'crossdot', color: '#9ffcff', size: 1 },
  // скин ножа-бабочки: steel | gold | pinkgreen | blue
  knifeSkin: 'steel',
  showFps: false,
  layout: {
    scale: 1,
    fire: { x: 86, y: 79 },
    jump: { x: 89, y: 54 },
    reload: { x: 68, y: 85 },
    switch: { x: 70, y: 62 },
  },
};

const clone = (value) => JSON.parse(JSON.stringify(value));

export const settings = clone(DEFAULT_SETTINGS);

/** Копирует только известные ключи нужного типа — мусор из localStorage не пролезет. */
function assignKnown(target, source) {
  if (!source || typeof source !== 'object') return;
  for (const key of Object.keys(target)) {
    const next = source[key];
    if (next === undefined || next === null) continue;
    if (typeof target[key] === 'object' && !Array.isArray(target[key])) {
      assignKnown(target[key], next);
    } else if (typeof next === typeof target[key]) {
      target[key] = next;
    }
  }
}

function clampAll() {
  settings.sensitivity = clamp(settings.sensitivity, 0.2, 2.4);
  settings.look.touch = clamp(Number(settings.look.touch) || DEFAULT_SETTINGS.look.touch, 0.6, 5);
  settings.look.fireDrag = clamp(Number(settings.look.fireDrag) || DEFAULT_SETTINGS.look.fireDrag, 0.2, 2.5);
  settings.gyro.strength = clamp(settings.gyro.strength, 0.3, 2);
  settings.gyro.smoothing = clamp(Number(settings.gyro.smoothing) || 0, 0, 0.85);
  settings.gyro.invert = !!settings.gyro.invert;
  settings.crosshair.size = clamp(settings.crosshair.size, 0.6, 1.7);
  if (!['cross', 'crossdot', 'dot', 'ring'].includes(settings.crosshair.style)) {
    settings.crosshair.style = DEFAULT_SETTINGS.crosshair.style;
  }
  if (!/^#[0-9a-f]{6}$/i.test(settings.crosshair.color)) {
    settings.crosshair.color = DEFAULT_SETTINGS.crosshair.color;
  }
  settings.layout.scale = clamp(settings.layout.scale, 0.7, 1.5);
  for (const key of ['fire', 'jump', 'reload', 'switch']) {
    const pos = settings.layout[key] || (settings.layout[key] = clone(DEFAULT_SETTINGS.layout[key]));
    pos.x = clamp(Number(pos.x) || DEFAULT_SETTINGS.layout[key].x, 4, 96);
    pos.y = clamp(Number(pos.y) || DEFAULT_SETTINGS.layout[key].y, 4, 96);
  }
  if (!['auto', 'low', 'medium', 'high'].includes(settings.quality)) settings.quality = 'auto';
  if (!['steel', 'gold', 'pinkgreen', 'blue'].includes(settings.knifeSkin)) {
    settings.knifeSkin = DEFAULT_SETTINGS.knifeSkin;
  }
}

export function loadSettings() {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (raw) assignKnown(settings, JSON.parse(raw));
    else {
      // миграция со старой версии настроек
      const legacy = localStorage.getItem(LEGACY_SETTINGS_KEY);
      if (legacy) {
        const parsed = JSON.parse(legacy);
        if (typeof parsed.sensitivity === 'number') settings.sensitivity = parsed.sensitivity;
        if (parsed.quality) settings.quality = parsed.quality;
      }
    }
  } catch (err) {
    /* приватный режим / запрет хранилища — играем на дефолтах */
  }
  clampAll();
  return settings;
}

export function resetLayout() {
  settings.layout = clone(DEFAULT_SETTINGS.layout);
  return settings.layout;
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

/** Счётчики лобби: сколько было выходов на арену, сколько убито, лучшая волна. */
export const STATS_KEY = 'gryaz-arena-stats-v1';

const EMPTY_STATS = { runs: 0, kills: 0, bestWave: 0, lastWave: 0, lastKills: 0, lastScore: 0 };

export function loadStats() {
  try {
    const raw = localStorage.getItem(STATS_KEY);
    if (!raw) return { ...EMPTY_STATS };
    const parsed = JSON.parse(raw);
    return { ...EMPTY_STATS, ...parsed };
  } catch (err) {
    return { ...EMPTY_STATS };
  }
}

export function saveStats(stats) {
  try {
    localStorage.setItem(STATS_KEY, JSON.stringify(stats));
  } catch (err) {
    /* ignore */
  }
}

/** Дописывает результат боя в счётчики и возвращает новое состояние. */
export function recordRun({ wave = 0, kills = 0, score = 0 } = {}) {
  const stats = loadStats();
  stats.runs += 1;
  stats.kills += Math.max(0, Math.round(kills));
  stats.bestWave = Math.max(stats.bestWave, Math.round(wave));
  stats.lastWave = Math.round(wave);
  stats.lastKills = Math.round(kills);
  stats.lastScore = Math.round(score);
  saveStats(stats);
  return stats;
}

export function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}
