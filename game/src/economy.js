// Экономика вылазки: метровалюта (ʍ), награда за мобов, рост по волнам,
// кошелёк и инвентарь в localStorage.
//
// Правила (см. CONFIG.economy):
//   • с моба падает своя сумма (дрон 100 … палач 450);
//   • с каждой следующей волны сумма умножается на шаг своей полосы:
//     волны 2–10 ×1.2, 11–20 ×1.15, 21–30 ×1.1, 31–50 ×1.07, дальше ×1.05;
//   • выжил и вышел через эвакуацию — забираешь всё нафармленное;
//   • убили — на руках остаётся 5%, инвентарь в матче сгорает.

import { CONFIG, WALLET_KEY, INVENTORY_KEY } from './config.js';

const ECON = CONFIG.economy;

const storage = () => {
  try {
    if (typeof localStorage === 'undefined' || !localStorage) return null;
    return localStorage;
  } catch (err) {
    return null;
  }
};

/** Шаг роста награды на конкретной волне. */
export function waveStep(wave) {
  const w = Math.max(2, Math.floor(wave) || 0);
  for (const band of ECON.waveGrowth) {
    if (w <= band.upTo) return band.step;
  }
  return 1;
}

const multiplierCache = new Map();

/**
 * Множитель награды на волне: на первой — 1, дальше умножается на шаг полосы.
 * Волна 10 — примерно ×5.2, волна 20 — ×20.9, волна 30 — ×54.
 */
export function waveMultiplier(wave) {
  const w = Math.max(1, Math.floor(wave) || 1);
  if (multiplierCache.has(w)) return multiplierCache.get(w);
  let value = 1;
  for (let i = 2; i <= w; i++) value *= waveStep(i);
  multiplierCache.set(w, value);
  return value;
}

/** Базовая награда за тип моба (без множителя волны). */
export function baseReward(type) {
  return ECON.killReward[type] || 0;
}

/** Сколько метровалюты упадёт с моба на этой волне. */
export function killReward(type, wave) {
  return Math.round(baseReward(type) * waveMultiplier(wave));
}

/** Награда при смерти: только часть нафармленного. */
export function deathReward(matchMoney) {
  return Math.floor(Math.max(0, matchMoney) * ECON.deathKeep);
}

/** Волны, на которых открывается выход эвакуации: 10, 20, 30… */
export function isEvacWave(wave) {
  return wave > 0 && wave % ECON.evacEveryWaves === 0;
}

/** Ближайшая волна с эвакуацией (для подсказки в лобби). */
export function nextEvacWave(wave) {
  const every = ECON.evacEveryWaves;
  return (Math.floor(Math.max(0, wave) / every) + 1) * every;
}

const emptyInventory = () => ({ medkit: 0, energy: 0 });

const toCount = (value) => {
  const n = Math.floor(Number(value));
  return Number.isFinite(n) && n > 0 ? n : 0;
};

export function loadWallet() {
  const store = storage();
  if (!store) return 0;
  return toCount(store.getItem(WALLET_KEY));
}

export function saveWallet(value) {
  const store = storage();
  const amount = toCount(value);
  if (store) store.setItem(WALLET_KEY, String(amount));
  return amount;
}

export function loadInventory() {
  const store = storage();
  const inv = emptyInventory();
  if (!store) return inv;
  try {
    const raw = JSON.parse(store.getItem(INVENTORY_KEY) || '{}');
    inv.medkit = toCount(raw.medkit);
    inv.energy = toCount(raw.energy);
  } catch (err) {
    /* мусор в хранилище — начинаем с пустого инвентаря */
  }
  return inv;
}

export function saveInventory(inventory) {
  const store = storage();
  const clean = { medkit: toCount(inventory && inventory.medkit), energy: toCount(inventory && inventory.energy) };
  if (store) store.setItem(INVENTORY_KEY, JSON.stringify(clean));
  return clean;
}

/**
 * Покупка в лобби. Возвращает новое состояние кошелька и инвентаря,
 * либо { ok: false, reason } — если денег не хватает.
 */
export function buy(wallet, inventory, key) {
  const item = CONFIG.shop[key];
  if (!item) return { ok: false, reason: 'нет такого товара' };
  if (wallet < item.price) return { ok: false, reason: 'не хватает метровалюты' };
  const nextWallet = wallet - item.price;
  const nextInventory = { ...emptyInventory(), ...inventory };
  nextInventory[key] = toCount(nextInventory[key]) + 1;
  return { ok: true, wallet: nextWallet, inventory: nextInventory, item };
}

/** Цена и подпись товара для магазина в лобби. */
export function shopItems() {
  return Object.entries(CONFIG.shop).map(([key, item]) => ({ key, ...item }));
}
