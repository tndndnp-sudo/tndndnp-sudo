// Подписи и мелкие чистые функции интерфейса редактора.
// Здесь нет DOM — этот файл покрыт тестами (editor/tests/logic.test.mjs).

import { OBJECT_TYPES } from './store.js';
import { CHARACTER_KEYS } from '../../game/src/content/templates.js';

export const SHAPE_LABELS = {
  box: 'Куб',
  sphere: 'Сфера',
  icosa: 'Кристалл',
  cylinder: 'Цилиндр',
  cone: 'Конус',
  torus: 'Кольцо',
};

export const SLOT_LABELS = {
  body: 'Корпус',
  head: 'Голова',
  armL: 'Рука Л',
  armR: 'Рука П',
  legL: 'Нога Л',
  legR: 'Нога П',
  spin: 'Вращение',
};

export const PATTERN_LABELS = {
  grid: 'Сетка',
  stripes: 'Полосы',
  dots: 'Точки',
  noise: 'Шум',
  hex: 'Соты',
};

export const ROBOT_LABELS = {
  drone: 'Дрон',
  shooter: 'Стрелок',
  brute: 'Тяжёлый',
};

/** Короткая подпись типа объекта («Блок», «Колонна»…). */
export function objectLabel(type) {
  return (OBJECT_TYPES[type] && OBJECT_TYPES[type].label) || 'Объект';
}

/** Какие поля размера показывать для формы детали. */
export function sizeFields(shape) {
  switch (shape) {
    case 'sphere':
    case 'icosa':
      return [{ index: 0, label: 'Диаметр' }];
    case 'cylinder':
    case 'cone':
      return [
        { index: 0, label: 'Диаметр' },
        { index: 1, label: 'Высота' },
      ];
    case 'torus':
      return [
        { index: 0, label: 'Радиус' },
        { index: 1, label: 'Толщина' },
      ];
    default:
      return [
        { index: 0, label: 'Ширина' },
        { index: 1, label: 'Высота' },
        { index: 2, label: 'Глубина' },
      ];
  }
}

/** Число без лишних нулей: 2 → «2», 2.50 → «2.5». */
export function fmt(value, digits = 2) {
  const n = Number(value);
  if (!Number.isFinite(n)) return '0';
  return String(Number(n.toFixed(digits)));
}

export function sizeText(size) {
  return `${fmt(size[0], 1)}×${fmt(size[1], 1)}×${fmt(size[2], 1)}`;
}

/** Подпись объекта в списке: тип + позиция. */
export function objectSummary(object) {
  return `${fmt(object.pos[0], 1)} · ${fmt(object.pos[2], 1)}`;
}

/** Подпись детали робота в списке. */
export function partSummary(part) {
  return `${SHAPE_LABELS[part.shape] || 'Куб'} · ${SLOT_LABELS[part.slot] || 'Корпус'}`;
}

/** Ввод из <input type=number> → безопасное число в границах. */
export function parseNumber(text, min, max, fallback = min) {
  const raw = String(text === undefined || text === null ? '' : text).trim().replace(',', '.');
  if (!raw) return fallback;
  const value = Number(raw);
  if (!Number.isFinite(value)) return fallback;
  return value < min ? min : value > max ? max : value;
}

/** Сколько всего собрано — для карточки экспорта и подсказок. */
export function packStats(pack) {
  const objects = pack.map.objects.length;
  let parts = 0;
  for (const key of CHARACTER_KEYS) parts += pack.characters[key].parts.length;
  return {
    objects,
    parts,
    robots: CHARACTER_KEYS.length,
    text: `объектов: ${objects} · деталей: ${parts} · роботов: ${CHARACTER_KEYS.length}`,
  };
}

/** Короткое описание робота для подсказки на сцене. */
export function robotSummary(robot) {
  return `${robot.name} · HP ${robot.hp} · скорость ${fmt(robot.speed, 1)} · урон ${robot.damage}`;
}
