// UI-смоук-тест редактора в jsdom: собранное приложение поднимается,
// вкладки переключаются, кнопки добавляют объекты и детали, импорт/экспорт
// .txt работает.
//
// Запуск: node tests/ui.test.mjs (нужна папка dist — её делает npm run build)

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { JSDOM, VirtualConsole } from 'jsdom';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'dist');
const htmlPath = path.join(dist, 'index.html');

if (!fs.existsSync(htmlPath)) {
  console.error('Нет dist/index.html — сначала соберите проект (npm run build)');
  process.exit(1);
}

const html = fs.readFileSync(htmlPath, 'utf8');
const scriptSrc = [...html.matchAll(/<script[^>]+src="([^"]+)"/g)].map((m) => m[1]).filter((src) => !src.startsWith('http'));
const entry = scriptSrc.map((src) => path.join(dist, src.replace(/^\.\//, ''))).find((file) => fs.existsSync(file));
if (!entry) {
  console.error('В dist/index.html не найден собранный скрипт');
  process.exit(1);
}

// jsdom без WebGL: превью должно само отключиться, интерфейс — работать
const virtualConsole = new VirtualConsole();
const problems = [];
virtualConsole.on('jsdomError', (err) => problems.push(String(err && err.message)));
virtualConsole.on('error', (msg) => problems.push(String(msg)));

const dom = new JSDOM(html, {
  url: 'http://localhost:5174/',
  pretendToBeVisual: true,
  runScripts: 'outside-only',
  virtualConsole,
});

const { window } = dom;
window.scrollTo = () => {};
window.confirm = () => true;

const globals = [
  'window',
  'document',
  'navigator',
  'localStorage',
  'HTMLElement',
  'HTMLCanvasElement',
  'Element',
  'Node',
  'Event',
  'CustomEvent',
  'KeyboardEvent',
  'MouseEvent',
  'getComputedStyle',
  'requestAnimationFrame',
  'cancelAnimationFrame',
  'matchMedia',
  'Blob',
  'File',
  'FileReader',
  'URL',
  'Image',
  'DOMParser',
  'MutationObserver',
  'DocumentFragment',
  'Text',
  'performance',
  'CSS',
];
for (const key of globals) {
  if (window[key] === undefined) continue;
  try {
    Object.defineProperty(globalThis, key, { value: window[key], configurable: true, writable: true });
  } catch (err) {
    /* некоторые глобалы в Node только для чтения — пропускаем */
  }
}
globalThis.confirm = () => true;
globalThis.alert = () => {};

// ------------------------------------------------------------------ харнесс

let passed = 0;
const failures = [];

function test(name, fn) {
  try {
    fn();
    passed += 1;
    console.log(`PASS — ${name}`);
  } catch (err) {
    failures.push(`${name}: ${err.message}`);
    console.log(`FAIL — ${name} :: ${err.message}`);
  }
}

const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => [...document.querySelectorAll(selector)];
const text = (selector) => ($(selector) ? $(selector).textContent.trim() : '');

function must(selector) {
  const node = $(selector);
  if (!node) throw new Error(`не найден элемент ${selector}`);
  return node;
}

function click(node) {
  if (!node) throw new Error('клик по пустому элементу');
  node.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
}

function pick(el, value) {
  el.value = value;
  el.dispatchEvent(new window.Event('input', { bubbles: true }));
  el.dispatchEvent(new window.Event('change', { bubbles: true }));
}

function storedProject() {
  const raw = window.localStorage.getItem('gryaz-editor-project-v1');
  return raw ? JSON.parse(raw) : null;
}

// ------------------------------------------------------------------- старт

await import(entry);
await new Promise((resolve) => setTimeout(resolve, 50));

test('приложение поднялось и показало вкладки', () => {
  if ($$('.tab').length !== 4) throw new Error(`вкладок: ${$$('.tab').length}`);
  if (!must('.view[data-view="map"]').classList.contains('active')) throw new Error('карта не активна');
});

test('без WebGL показывается подсказка вместо 3D', () => {
  const stage = must('#stage');
  if (!stage.textContent.includes('3D-превью')) throw new Error(stage.textContent || 'нет подсказки');
});

test('карточка арены содержит три ползунка', () => {
  const sliders = $$('#card-arena input[type="range"]');
  if (sliders.length !== 3) throw new Error(`ползунков: ${sliders.length}`);
});

test('ползунок размера арены меняет проект', () => {
  const slider = $$('#card-arena input[type="range"]')[0];
  pick(slider, '30');
  const project = storedProject();
  if (!project) throw new Error('проект не сохранился');
  if (Math.abs(project.map.half - 30) > 0.001) throw new Error(`half=${project.map.half}`);
});

test('палитра арены показывает цвета', () => {
  const colors = $$('#card-palette input[type="color"]');
  if (colors.length < 4) throw new Error(`цветов: ${colors.length}`);
});

test('кнопка «+ Блок» добавляет объект', () => {
  const chips = $$('#card-objects .chip');
  const blockChip = chips.find((chip) => chip.textContent.includes('Блок'));
  click(blockChip);
  if (text('#card-objects .counter') !== '1/120') throw new Error(`счётчик: ${text('#card-objects .counter')}`);
  const project = storedProject();
  if (project.map.objects.length !== 1) throw new Error('объект не сохранён');
});

test('после добавления открывается редактор объекта', () => {
  const card = must('#card-object-edit');
  if (card.hasAttribute('hidden')) throw new Error('редактор скрыт');
  const fields = $$('#card-object-edit input[type="number"]');
  if (fields.length < 6) throw new Error(`полей: ${fields.length}`);
});

test('поле X двигает объект', () => {
  const field = $$('#card-object-edit input[type="number"]')[0];
  pick(field, '4.5');
  const project = storedProject();
  if (Math.abs(project.map.objects[0].pos[0] - 4.5) > 0.001) throw new Error(`x=${project.map.objects[0].pos[0]}`);
});

test('переключатель неона включается', () => {
  const toggle = $$('#card-object-edit .switch input[type="checkbox"]')[0];
  toggle.checked = true;
  toggle.dispatchEvent(new window.Event('change', { bubbles: true }));
  const project = storedProject();
  if (project.map.objects[0].neon !== true) throw new Error('неон не включился');
});

test('дубликат объекта появляется в списке', () => {
  const dup = $$('#card-objects .rowitem .iconbtn')[0];
  click(dup);
  if (text('#card-objects .counter') !== '2/120') throw new Error(`счётчик: ${text('#card-objects .counter')}`);
});

test('удаление объекта уменьшает список', () => {
  const rows = $$('#card-objects .rowitem');
  const remove = rows[0].querySelectorAll('.iconbtn')[1];
  click(remove);
  if (text('#card-objects .counter') !== '1/120') throw new Error(`счётчик: ${text('#card-objects .counter')}`);
});

test('вкладка «Роботы» переключается', () => {
  click($$('.tab').find((tab) => tab.dataset.tab === 'robot'));
  if (!must('.view[data-view="robot"]').classList.contains('active')) throw new Error('вкладка не активна');
  if ($$('#card-robots .segments button').length !== 3) throw new Error('нет трёх роботов');
});

test('характеристики показывают выбранного робота', () => {
  const nameInput = must('#card-robot-stats input[type="text"]');
  if (!nameInput.value) throw new Error('пустое имя');
  const hpSlider = $$('#card-robot-stats input[type="range"]')[0];
  pick(hpSlider, '99');
  const project = storedProject();
  if (project.characters.drone.hp !== 99) throw new Error(`hp=${project.characters.drone.hp}`);
});

test('переключение на «Тяжёлого» меняет данные', () => {
  const segments = $$('#card-robots .segments button');
  click(segments[2]);
  const nameInput = must('#card-robot-stats input[type="text"]');
  if (nameInput.value !== 'Тяжёлый') throw new Error(`имя: ${nameInput.value}`);
});

test('кнопка «+ Кольцо» добавляет деталь', () => {
  const before = storedProject().characters.brute.parts.length;
  const ring = $$('#card-parts .chip').find((chip) => chip.textContent.includes('Кольцо'));
  click(ring);
  const after = storedProject().characters.brute.parts.length;
  if (after !== before + 1) throw new Error(`${before} → ${after}`);
});

test('редактор детали показывает форму и слот', () => {
  const card = must('#card-part-edit');
  if (card.hasAttribute('hidden')) throw new Error('скрыт');
  const selects = $$('#card-part-edit select');
  if (selects.length < 2) throw new Error(`списков: ${selects.length}`);
  if (selects[0].options.length !== 6) throw new Error(`форм: ${selects[0].options.length}`);
  if (selects[1].options.length !== 7) throw new Error(`слотов: ${selects[1].options.length}`);
});

test('смена слота детали сохраняется', () => {
  const select = $$('#card-part-edit select')[1];
  pick(select, 'spin');
  const parts = storedProject().characters.brute.parts;
  if (parts[parts.length - 1].slot !== 'spin') throw new Error(parts[parts.length - 1].slot);
});

test('вкладка «Текстура» рисует превью и настройки', () => {
  click($$('.tab').find((tab) => tab.dataset.tab === 'texture'));
  if (!must('#tex-canvas')) throw new Error('нет канвы превью');
  if ($$('#card-tex .chip').length !== 5) throw new Error('нет пяти узоров');
});

test('выбор узора сохраняется', () => {
  const hex = $$('#card-tex .chip').find((chip) => chip.textContent === 'Соты');
  click(hex);
  const project = storedProject();
  if (project.textures.floor.pattern !== 'hex') throw new Error(project.textures.floor.pattern);
});

test('вкладка «Экспорт» отдаёт текст файла', () => {
  click($$('.tab').find((tab) => tab.dataset.tab === 'export'));
  const area = must('#pack-text');
  const data = JSON.parse(area.value);
  if (data.format !== 'gryaz-arena-content') throw new Error(`формат: ${data.format}`);
  if (Math.abs(data.map.half - 30) > 0.001) throw new Error(`half=${data.map.half}`);
  if (data.characters.drone.hp !== 99) throw new Error(`hp=${data.characters.drone.hp}`);
});

test('кнопка скачивания и загрузки на месте', () => {
  const buttons = $$('#card-export .btn').map((b) => b.textContent);
  if (!buttons.some((label) => label.includes('Скачать .txt'))) throw new Error(buttons.join(', '));
  if (!buttons.some((label) => label.includes('Загрузить .txt'))) throw new Error(buttons.join(', '));
  if (!must('#file-input')) throw new Error('нет поля выбора файла');
});

test('кнопка сохранения пишет проект', () => {
  click(must('#btn-save'));
  if (!storedProject()) throw new Error('проекта нет в localStorage');
});

test('битый текст не применяется и показывает ошибку', () => {
  const area = must('#pack-text');
  area.value = '{"format":"gryaz-arena-content", сломано}';
  area.dispatchEvent(new window.Event('input', { bubbles: true }));
  click($$('#card-text .btn').find((button) => button.textContent.includes('Применить')));
  const status = must('#text-status');
  if (!status.classList.contains('error')) throw new Error(`статус: ${status.className} / ${status.textContent}`);
});

test('правильный текст применяется и меняет арену', () => {
  const area = must('#pack-text');
  area.value = JSON.stringify({
    format: 'gryaz-arena-content',
    version: 1,
    name: 'Из файла',
    map: { half: 18, wallHeight: 5, objects: [] },
    textures: { floor: { pattern: 'dots', base: '#101018', line: '#00ffaa', cells: 10, glow: 0.5 } },
  });
  area.dispatchEvent(new window.Event('input', { bubbles: true }));
  click($$('#card-text .btn').find((button) => button.textContent.includes('Применить')));
  const project = storedProject();
  if (Math.abs(project.map.half - 18) > 0.001) throw new Error(`half=${project.map.half}`);
  if (project.textures.floor.pattern !== 'dots') throw new Error(project.textures.floor.pattern);
  if (project.name !== 'Из файла') throw new Error(project.name);
});

test('после импорта карточка арены показывает новое значение', () => {
  click($$('.tab').find((tab) => tab.dataset.tab === 'map'));
  const slider = $$('#card-arena input[type="range"]')[0];
  if (Math.abs(Number(slider.value) - 18) > 0.001) throw new Error(`ползунок: ${slider.value}`);
});

test('сброс возвращает заводской проект', () => {
  click($$('.tab').find((tab) => tab.dataset.tab === 'export'));
  const reset = $$('#card-export .btn').find((button) => button.textContent.includes('Сбросить'));
  click(reset);
  const project = storedProject();
  if (Math.abs(project.map.half - 21.6) > 0.001) throw new Error(`half=${project.map.half}`);
  if (project.map.objects.length !== 0) throw new Error(`объектов: ${project.map.objects.length}`);
});

test('в консоли нет ошибок выполнения', () => {
  const critical = problems.filter((line) => !/Not implemented|WebGL|getContext/i.test(line));
  if (critical.length) throw new Error(critical.slice(0, 3).join(' | '));
});

// ------------------------------------------------------------------- итог

dom.window.close();
console.log('');
if (failures.length) {
  console.log(`провалено: ${failures.length}`);
  for (const line of failures) console.log(` - ${line}`);
  console.log(`итого: ${passed}/${passed + failures.length} проверок пройдено`);
  process.exit(1);
} else {
  console.log(`итого: ${passed}/${passed} проверок пройдено`);
}
