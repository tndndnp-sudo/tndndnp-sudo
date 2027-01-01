// «Грязь: Редактор» — точка входа интерфейса.
// Четыре вкладки: Карта / Роботы / Текстура / Экспорт.
// Всё, что делает пользователь, живёт в localStorage; «Скачать .txt» отдаёт
// файл, который игра применяет (game/src/content/pack.js).

import './style.css';
import {
  createStore,
  serialize,
  parse,
  fileName,
  OBJECT_TYPES,
  MAX_OBJECTS,
  MAX_PARTS,
} from './store.js';
import {
  PATTERNS,
  SHAPES,
  SLOTS,
  CHARACTER_KEYS,
} from '../../game/src/content/templates.js';
import { drawFloorTexture } from '../../game/src/content/texgen.js';
import { createPreview } from './preview.js';
import { saveTextFile, copyText, readTextFile } from './exporters.js';
import {
  PATTERN_LABELS,
  ROBOT_LABELS,
  SHAPE_LABELS,
  SLOT_LABELS,
  fmt,
  objectLabel,
  objectSummary,
  packStats,
  parseNumber,
  partSummary,
  sizeFields,
  sizeText,
} from './format.js';

// ------------------------------------------------------------------ хелперы

const $ = (id) => document.getElementById(id);

function el(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (value === undefined || value === null || value === false) continue;
    if (key === 'class') node.className = value;
    else if (key === 'text') node.textContent = String(value);
    else if (key.startsWith('on') && typeof value === 'function') node.addEventListener(key.slice(2), value);
    else if (key === 'style' && typeof value === 'object') Object.assign(node.style, value);
    else if (value === true) node.setAttribute(key, '');
    else node.setAttribute(key, String(value));
  }
  for (const child of [].concat(children)) {
    if (child === null || child === undefined || child === false) continue;
    node.append(child.nodeType ? child : document.createTextNode(String(child)));
  }
  return node;
}

function clear(node) {
  while (node.firstChild) node.removeChild(node.firstChild);
  return node;
}

function heading(text, extra) {
  return el('div', { class: 'card-head' }, [el('h2', { text }), extra || null]);
}

// --------------------------------------------------------------- состояние

const store = createStore();
store.load();
const project = () => store.project;
const preview = createPreview($('canvas'));

let currentTab = 'map';
let selectedObjectId = null;
let selectedRobot = CHARACTER_KEYS[0];
let selectedPartIndex = -1;

let toastTimer = 0;
function toast(text) {
  const node = $('toast');
  node.textContent = text;
  node.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => node.classList.remove('show'), 1900);
}

let previewTimer = 0;
const pending = { map: false, robot: false };

function schedulePreview(kind = 'all') {
  if (kind === 'map' || kind === 'all') pending.map = true;
  if (kind === 'robot' || kind === 'all') pending.robot = true;
  clearTimeout(previewTimer);
  previewTimer = setTimeout(() => {
    if (!preview) return;
    if (pending.map) preview.setPack(project());
    if (pending.robot) preview.setRobot(project().characters[selectedRobot]);
    preview.setSelected(selectedObjectId);
    pending.map = false;
    pending.robot = false;
  }, 120);
}

function changed(kind = 'all') {
  schedulePreview(kind);
  updateStageInfo();
  updateCounters();
  if (currentTab === 'export') syncText({ force: false });
}

// ------------------------------------------------------------------ поля

function slider({ label, min, max, step = 1, value, display, onInput }) {
  const valueNode = el('span', { class: 'field-value' });
  const input = el('input', { type: 'range', min, max, step });
  input.value = String(value);
  const show = () => {
    valueNode.textContent = display ? display(Number(input.value)) : fmt(input.value, 2);
  };
  show();
  input.addEventListener('input', () => {
    show();
    onInput(parseNumber(input.value, min, max, value));
  });
  return el('div', { class: 'field' }, [
    el('div', { class: 'field-head' }, [el('span', { class: 'field-label', text: label }), valueNode]),
    input,
  ]);
}

function colorRow({ label, value, onInput }) {
  const input = el('input', { type: 'color' });
  input.value = value;
  input.addEventListener('input', () => onInput(input.value));
  return el('div', { class: 'swatch-row' }, [el('span', { class: 'field-label', text: label }), input]);
}

function toggleRow({ label, value, onChange }) {
  const input = el('input', { type: 'checkbox' });
  input.checked = !!value;
  input.addEventListener('change', () => onChange(input.checked));
  return el('label', { class: 'switch' }, [
    el('span', { class: 'field-label', text: label }),
    input,
    el('span', { class: 'track' }),
  ]);
}

function selectRow({ label, options, value, onChange }) {
  const select = el('select');
  for (const [key, text] of options) {
    const option = el('option', { value: key, text });
    if (key === value) option.selected = true;
    select.append(option);
  }
  select.addEventListener('change', () => onChange(select.value));
  return el('div', { class: 'mini' }, [el('label', { text: label }), select]);
}

function textRow({ label, value, maxlength = 40, onChange }) {
  const input = el('input', { type: 'text', maxlength });
  input.value = value;
  input.addEventListener('change', () => onChange(input.value));
  return el('div', { class: 'mini' }, [el('label', { text: label }), input]);
}

function numField({ label, value, min, max, step = 0.1, onChange }) {
  const input = el('input', { type: 'number', inputmode: 'decimal', min, max, step });
  input.value = String(fmt(value, 2));
  let current = value;
  input.addEventListener('input', () => {
    current = parseNumber(input.value, min, max, value);
    onChange(current);
  });
  input.addEventListener('blur', () => {
    input.value = String(fmt(current, 2));
  });
  return el('div', { class: 'mini' }, [el('label', { text: label }), input]);
}

function chips(items, active, onPick) {
  return el(
    'div',
    { class: 'chips' },
    items.map(([key, label]) =>
      el('button', {
        type: 'button',
        class: `chip${key === active ? ' active' : ''}`,
        text: label,
        onclick: () => onPick(key),
      }),
    ),
  );
}

function iconButton(symbol, title, onclick, danger = false) {
  return el('button', { type: 'button', class: `iconbtn${danger ? ' danger' : ''}`, title, text: symbol, onclick });
}

// ------------------------------------------------------------------- карта

function buildArena() {
  const card = clear($('card-arena'));
  const map = project().map;
  card.append(
    heading('Арена'),
    slider({
      label: 'Размер арены',
      min: 12,
      max: 40,
      step: 0.5,
      value: map.half,
      display: (v) => `${fmt(v, 1)} м половина`,
      onInput: (v) => {
        store.setMap({ half: v });
        changed();
      },
    }),
    slider({
      label: 'Высота стен',
      min: 3,
      max: 14,
      step: 0.2,
      value: map.wallHeight,
      display: (v) => `${fmt(v, 1)} м`,
      onInput: (v) => {
        store.setMap({ wallHeight: v });
        changed();
      },
    }),
    slider({
      label: 'Туман',
      min: 0,
      max: 0.05,
      step: 0.001,
      value: map.fog,
      display: (v) => fmt(v * 1000, 0),
      onInput: (v) => {
        store.setMap({ fog: v });
        changed();
      },
    }),
    el('div', {
      class: 'hint',
      text: `Итоговый размер: ${fmt(map.half * 2, 1)} × ${fmt(map.half * 2, 1)} м. Стены выше — укрытий больше, но обзор хуже.`,
    }),
  );
}

function buildPalette() {
  const card = clear($('card-palette'));
  const palette = project().map.palette;
  const rows = [
    ['line', 'Линии и неон пола'],
    ['wall', 'Стены'],
    ['neon', 'Неон стен'],
    ['sky', 'Небо и туман'],
  ];
  card.append(heading('Цвета арены'));
  for (const [key, label] of rows) {
    card.append(
      colorRow({
        label,
        value: palette[key],
        onInput: (value) => {
          store.setMap({ palette: { [key]: value } });
          changed();
        },
      }),
    );
  }
}

function buildSpawn() {
  const card = clear($('card-spawn'));
  const spawn = project().map.spawn;
  card.append(
    heading('Где появляются роботы'),
    slider({
      label: 'Первый круг',
      min: 3,
      max: 30,
      step: 0.5,
      value: spawn.startRadius,
      display: (v) => `${fmt(v, 1)} м`,
      onInput: (v) => {
        store.setMap({ spawn: { startRadius: v } });
        changed();
      },
    }),
    slider({
      label: 'Шаг между кругами',
      min: 1,
      max: 10,
      step: 0.5,
      value: spawn.ringStep,
      display: (v) => `${fmt(v, 1)} м`,
      onInput: (v) => {
        store.setMap({ spawn: { ringStep: v } });
        changed();
      },
    }),
    slider({
      label: 'Кругов',
      min: 1,
      max: 6,
      step: 1,
      value: spawn.rings,
      display: (v) => `${fmt(v, 0)}`,
      onInput: (v) => {
        store.setMap({ spawn: { rings: Math.round(v) } });
        changed();
      },
    }),
    el('div', { class: 'hint', text: 'Роботы выходят с этих кругов, поэтому не заставляйте их стенами целиком.' }),
  );
}

function buildObjects() {
  const card = clear($('card-objects'));
  const objects = project().map.objects;

  card.append(heading('Объекты', el('span', { class: 'counter', text: `${objects.length}/${MAX_OBJECTS}` })));

  card.append(
    el(
      'div',
      { class: 'chips' },
      Object.entries(OBJECT_TYPES).map(([key, preset]) =>
        el('button', {
          type: 'button',
          class: 'chip',
          text: `+ ${preset.label}`,
          onclick: () => {
            if (objects.length >= MAX_OBJECTS) {
              toast(`Больше ${MAX_OBJECTS} объектов нельзя`);
              return;
            }
            const created = store.addObject(key);
            if (created) {
              selectedObjectId = created.id;
              buildObjects();
              buildObjectEdit();
              changed();
              preview?.setSelected(selectedObjectId);
              toast(`${preset.label} добавлен`);
            }
          },
        }),
      ),
    ),
  );

  if (!objects.length) {
    card.append(
      el('div', {
        class: 'empty',
        text: 'Пока пусто — игра построит стандартную арену. Добавьте объект, и арена станет вашей.',
      }),
    );
    return;
  }

  const list = el('div', { class: 'list' });
  objects.forEach((object, index) => {
    const row = el(
      'div',
      {
        class: `rowitem${object.id === selectedObjectId ? ' active' : ''}`,
        onclick: () => {
          selectedObjectId = object.id;
          buildObjects();
          buildObjectEdit();
          preview?.setSelected(selectedObjectId);
        },
      },
      [
        el('span', { class: 'dot', style: { background: object.color, color: object.color } }),
        el('span', { class: 'name', text: `${index + 1}. ${objectLabel(object.type)}` }),
        el('span', { class: 'meta', text: objectSummary(object) }),
        iconButton('⧉', 'Дублировать', (event) => {
          event.stopPropagation();
          const copy = store.duplicateObject(object.id);
          if (copy) {
            selectedObjectId = copy.id;
            buildObjects();
            buildObjectEdit();
            changed();
          }
        }),
        iconButton(
          '✕',
          'Удалить',
          (event) => {
            event.stopPropagation();
            store.removeObject(object.id);
            if (selectedObjectId === object.id) selectedObjectId = null;
            buildObjects();
            buildObjectEdit();
            changed();
          },
          true,
        ),
      ],
    );
    list.append(row);
  });
  card.append(list);
}

function buildObjectEdit() {
  const card = clear($('card-object-edit'));
  const object = project().map.objects.find((o) => o.id === selectedObjectId);
  if (!object) {
    card.hidden = true;
    return;
  }
  card.hidden = false;

  const set = (patch) => {
    store.updateObject(object.id, patch);
    changed();
  };
  const setPos = (index, value) => {
    const pos = [...object.pos];
    pos[index] = value;
    set({ pos });
  };
  const setSize = (index, value) => {
    const size = [...object.size];
    size[index] = value;
    set({ size });
  };

  const label = objectLabel(object.type);
  card.append(heading(label, el('span', { class: 'counter', text: 'выбран' })));

  card.append(
    el('div', { class: 'grid c3' }, [
      numField({ label: 'X', value: object.pos[0], min: -40, max: 40, step: 0.5, onChange: (v) => setPos(0, v) }),
      numField({ label: 'Z', value: object.pos[2], min: -40, max: 40, step: 0.5, onChange: (v) => setPos(2, v) }),
      numField({ label: 'Высота центра', value: object.pos[1], min: 0, max: 20, step: 0.1, onChange: (v) => setPos(1, v) }),
    ]),
    el('div', { class: 'grid c3' }, [
      numField({ label: object.type === 'pillar' ? 'Диаметр' : 'Ширина', value: object.size[0], min: 0.2, max: 20, step: 0.1, onChange: (v) => setSize(0, v) }),
      numField({ label: 'Высота', value: object.size[1], min: 0.2, max: 20, step: 0.1, onChange: (v) => setSize(1, v) }),
      numField({ label: object.type === 'pillar' ? 'Диаметр' : 'Глубина', value: object.size[2], min: 0.2, max: 20, step: 0.1, onChange: (v) => setSize(2, v) }),
    ]),
    slider({
      label: 'Поворот',
      min: -180,
      max: 180,
      step: 5,
      value: object.rot[0] || 0,
      display: (v) => `${fmt(v, 0)}°`,
      onInput: (v) => {
        set({ rot: [v, 0, 0] });
        preview?.setSelected(object.id);
      },
    }),
    colorRow({ label: 'Цвет', value: object.color, onInput: (value) => set({ color: value }) }),
    toggleRow({ label: 'Неоновая кромка', value: object.neon, onChange: (value) => set({ neon: value }) }),
    toggleRow({
      label: 'Столкновение (нельзя пройти)',
      value: object.collide,
      onChange: (value) => set({ collide: value }),
    }),
    el('div', { class: 'grid c2' }, [
      el('button', {
        type: 'button',
        class: 'btn wide ghost',
        text: 'Дублировать',
        onclick: () => {
          const copy = store.duplicateObject(object.id);
          if (copy) {
            selectedObjectId = copy.id;
            buildObjects();
            buildObjectEdit();
            changed();
          }
        },
      }),
      el('button', {
        type: 'button',
        class: 'btn wide danger',
        text: 'Удалить',
        onclick: () => {
          store.removeObject(object.id);
          selectedObjectId = null;
          buildObjects();
          buildObjectEdit();
          changed();
        },
      }),
    ]),
  );
}

// ------------------------------------------------------------------ роботы

function buildRobots() {
  const card = clear($('card-robots'));
  card.append(heading('Кого редактируем'));
  card.append(
    el(
      'div',
      { class: 'segments' },
      CHARACTER_KEYS.map((key) =>
        el('button', {
          type: 'button',
          class: key === selectedRobot ? 'active' : '',
          text: ROBOT_LABELS[key] || key,
          onclick: () => {
            selectedRobot = key;
            selectedPartIndex = -1;
            buildRobots();
            buildRobotStats();
            buildParts();
            buildPartEdit();
            preview?.setRobot(project().characters[key]);
            updateStageInfo();
          },
        }),
      ),
    ),
  );
  card.append(el('div', { class: 'hint', text: 'Модель собирается из деталей: двигайте их, красьте и включайте свечение. Слот задаёт анимацию.' }));
}

function buildRobotStats() {
  const card = clear($('card-robot-stats'));
  const robot = project().characters[selectedRobot];
  const set = (patch) => {
    store.setCharacter(selectedRobot, patch);
    changed('robot');
    preview?.setRobot(project().characters[selectedRobot]);
  };

  card.append(heading('Характеристики'));
  card.append(textRow({ label: 'Имя', value: robot.name, maxlength: 24, onChange: (value) => set({ name: value }) }));

  card.append(
    slider({
      label: 'Здоровье',
      min: 10,
      max: 1200,
      step: 1,
      value: robot.hp,
      display: (v) => `${fmt(v, 0)} HP`,
      onInput: (v) => set({ hp: Math.round(v) }),
    }),
    slider({
      label: 'Скорость',
      min: 0.5,
      max: 10,
      step: 0.1,
      value: robot.speed,
      display: (v) => `${fmt(v, 1)} м/с`,
      onInput: (v) => set({ speed: v }),
    }),
    slider({
      label: 'Урон',
      min: 1,
      max: 80,
      step: 1,
      value: robot.damage,
      display: (v) => `${fmt(v, 0)}`,
      onInput: (v) => set({ damage: Math.round(v) }),
    }),
    slider({
      label: 'Размер модели',
      min: 0.5,
      max: 2.5,
      step: 0.05,
      value: robot.scale,
      display: (v) => `×${fmt(v, 2)}`,
      onInput: (v) => set({ scale: v }),
    }),
  );

  card.append(el('h2', { text: 'Попадания' }));
  card.append(
    el('div', { class: 'grid c2' }, [
      numField({ label: 'Радиус попадания', value: robot.hitRadius, min: 0.2, max: 3, step: 0.05, onChange: (v) => set({ hitRadius: v }) }),
      numField({ label: 'Радиус головы', value: robot.headRadius, min: 0.1, max: 2, step: 0.05, onChange: (v) => set({ headRadius: v }) }),
      numField({ label: 'Центр тела (Y)', value: robot.centerY, min: 0.2, max: 6, step: 0.05, onChange: (v) => set({ centerY: v }) }),
      numField({ label: 'Голова (Y)', value: robot.headY, min: 0.2, max: 6, step: 0.05, onChange: (v) => set({ headY: v }) }),
    ]),
  );

  card.append(
    colorRow({ label: 'Цвет корпуса', value: robot.bodyColor, onInput: (value) => set({ bodyColor: value }) }),
    colorRow({ label: 'Акцент', value: robot.accent, onInput: (value) => set({ accent: value }) }),
  );
  card.append(el('div', { class: 'hint', text: 'Точка на оси — центр попаданий. Красная метка на модели показывает высоту головы.' }));
}

function buildParts() {
  const card = clear($('card-parts'));
  const robot = project().characters[selectedRobot];

  card.append(heading('Детали', el('span', { class: 'counter', text: `${robot.parts.length}/${MAX_PARTS}` })));

  card.append(
    el(
      'div',
      { class: 'chips' },
      SHAPES.map((shape) =>
        el('button', {
          type: 'button',
          class: 'chip',
          text: `+ ${SHAPE_LABELS[shape]}`,
          onclick: () => {
            if (robot.parts.length >= MAX_PARTS) {
              toast(`Больше ${MAX_PARTS} деталей нельзя`);
              return;
            }
            store.addPart(selectedRobot, shape);
            selectedPartIndex = robot.parts.length - 1;
            buildParts();
            buildPartEdit();
            changed('robot');
            preview?.setRobot(project().characters[selectedRobot]);
          },
        }),
      ),
    ),
  );

  if (!robot.parts.length) {
    card.append(el('div', { class: 'empty', text: 'Деталей нет — робот будет невидимым. Добавьте хотя бы корпус.' }));
    return;
  }

  const list = el('div', { class: 'list' });
  robot.parts.forEach((part, index) => {
    list.append(
      el(
        'div',
        {
          class: `rowitem${index === selectedPartIndex ? ' active' : ''}`,
          onclick: () => {
            selectedPartIndex = index;
            buildParts();
            buildPartEdit();
          },
        },
        [
          el('span', { class: 'dot', style: { background: part.color, color: part.color } }),
          el('span', { class: 'name', text: `${index + 1}. ${partSummary(part)}` }),
          el('span', { class: 'meta', text: sizeText(part.size) }),
          iconButton('⧉', 'Дублировать', (event) => {
            event.stopPropagation();
            if (robot.parts.length >= MAX_PARTS) {
              toast(`Больше ${MAX_PARTS} деталей нельзя`);
              return;
            }
            const copy = { ...part, size: [...part.size], pos: [...part.pos], rot: [...part.rot] };
            robot.parts.push(copy);
            selectedPartIndex = robot.parts.length - 1;
            store.touch();
            buildParts();
            buildPartEdit();
            changed('robot');
            preview?.setRobot(project().characters[selectedRobot]);
          }),
          iconButton(
            '✕',
            'Удалить',
            (event) => {
              event.stopPropagation();
              store.removePart(selectedRobot, index);
              if (selectedPartIndex >= index) selectedPartIndex = Math.max(-1, selectedPartIndex - 1);
              buildParts();
              buildPartEdit();
              changed('robot');
              preview?.setRobot(project().characters[selectedRobot]);
            },
            true,
          ),
        ],
      ),
    );
  });
  card.append(list);
}

function buildPartEdit() {
  const card = clear($('card-part-edit'));
  const robot = project().characters[selectedRobot];
  const part = robot.parts[selectedPartIndex];
  if (!part) {
    card.hidden = true;
    return;
  }
  card.hidden = false;

  const set = (patch) => {
    store.updatePart(selectedRobot, selectedPartIndex, patch);
    changed('robot');
    preview?.setRobot(project().characters[selectedRobot]);
  };
  const setPos = (index, value) => {
    const pos = [...part.pos];
    pos[index] = value;
    set({ pos });
  };
  const setSize = (index, value) => {
    const size = [...part.size];
    size[index] = value;
    set({ size });
  };
  const setRot = (index, value) => {
    const rot = [...part.rot];
    rot[index] = value;
    set({ rot });
  };

  card.append(heading(`Деталь ${selectedPartIndex + 1}`, el('span', { class: 'counter', text: SHAPE_LABELS[part.shape] })));

  card.append(
    el('div', { class: 'grid c2' }, [
      selectRow({
        label: 'Форма',
        value: part.shape,
        options: SHAPES.map((shape) => [shape, SHAPE_LABELS[shape]]),
        onChange: (value) => {
          set({ shape: value });
          buildParts();
          buildPartEdit();
        },
      }),
      selectRow({
        label: 'Слот (анимация)',
        value: part.slot,
        options: SLOTS.map((slot) => [slot, SLOT_LABELS[slot]]),
        onChange: (value) => {
          set({ slot: value });
          buildParts();
          buildPartEdit();
        },
      }),
    ]),
  );

  card.append(
    el('div', { class: 'grid c3' }, [
      numField({ label: 'X', value: part.pos[0], min: -12, max: 12, step: 0.05, onChange: (v) => setPos(0, v) }),
      numField({ label: 'Y', value: part.pos[1], min: 0, max: 12, step: 0.05, onChange: (v) => setPos(1, v) }),
      numField({ label: 'Z', value: part.pos[2], min: -12, max: 12, step: 0.05, onChange: (v) => setPos(2, v) }),
    ]),
  );

  card.append(
    el(
      'div',
      { class: 'grid c3' },
      sizeFields(part.shape).map((field) =>
        numField({
          label: field.label,
          value: part.size[field.index],
          min: 0.02,
          max: 12,
          step: 0.02,
          onChange: (v) => setSize(field.index, v),
        }),
      ),
    ),
  );

  card.append(el('h2', { text: 'Наклон, °' }));
  card.append(
    slider({ label: 'X (вперёд)', min: -180, max: 180, step: 5, value: part.rot[0], display: (v) => `${fmt(v, 0)}°`, onInput: (v) => setRot(0, v) }),
    slider({ label: 'Y (вокруг)', min: -180, max: 180, step: 5, value: part.rot[1], display: (v) => `${fmt(v, 0)}°`, onInput: (v) => setRot(1, v) }),
    slider({ label: 'Z (вбок)', min: -180, max: 180, step: 5, value: part.rot[2], display: (v) => `${fmt(v, 0)}°`, onInput: (v) => setRot(2, v) }),
  );

  card.append(
    colorRow({ label: 'Цвет', value: part.color, onInput: (value) => set({ color: value }) }),
    toggleRow({ label: 'Свечение', value: part.glow, onChange: (value) => set({ glow: value }) }),
    el('div', { class: 'grid c2' }, [
      el('button', {
        type: 'button',
        class: 'btn wide ghost',
        text: 'Дублировать',
        onclick: () => {
          if (robot.parts.length >= MAX_PARTS) {
            toast(`Больше ${MAX_PARTS} деталей нельзя`);
            return;
          }
          robot.parts.push({ ...part, size: [...part.size], pos: [...part.pos], rot: [...part.rot] });
          selectedPartIndex = robot.parts.length - 1;
          store.touch();
          buildParts();
          buildPartEdit();
          changed('robot');
        },
      }),
      el('button', {
        type: 'button',
        class: 'btn wide danger',
        text: 'Удалить',
        onclick: () => {
          store.removePart(selectedRobot, selectedPartIndex);
          selectedPartIndex = -1;
          buildParts();
          buildPartEdit();
          changed('robot');
          preview?.setRobot(project().characters[selectedRobot]);
        },
      }),
    ]),
  );
}

// --------------------------------------------------------------- текстура

function drawTexturePreview() {
  const canvas = $('tex-canvas');
  if (!canvas) return;
  canvas.width = 384;
  canvas.height = 384;
  const ctx = canvas.getContext('2d');
  if (ctx) drawFloorTexture(ctx, project().textures.floor, 384);
}

function buildTexture() {
  const card = clear($('card-tex-preview'));
  card.append(heading('Как выглядит пол'));
  const canvas = el('canvas', { id: 'tex-canvas' });
  card.append(el('div', { class: 'tex-preview' }, [canvas]), el('div', { class: 'hint', text: 'Так текстура ляжет на арену (плитка повторяется 6×6).' }));

  const controls = clear($('card-tex'));
  const tex = project().textures.floor;
  const set = (patch) => {
    store.setTexture(patch);
    drawTexturePreview();
    changed();
  };

  controls.append(heading('Узор'));
  controls.append(
    chips(
      PATTERNS.map((pattern) => [pattern, PATTERN_LABELS[pattern]]),
      tex.pattern,
      (pattern) => {
        set({ pattern });
        buildTexture();
      },
    ),
  );
  controls.append(
    slider({
      label: 'Клеток в текстуре',
      min: 4,
      max: 48,
      step: 1,
      value: tex.cells,
      display: (v) => `${fmt(v, 0)}`,
      onInput: (v) => set({ cells: Math.round(v) }),
    }),
    slider({
      label: 'Свечение линий',
      min: 0,
      max: 1,
      step: 0.05,
      value: tex.glow,
      display: (v) => `${Math.round(v * 100)}%`,
      onInput: (v) => set({ glow: v }),
    }),
    colorRow({ label: 'Основа', value: tex.base, onInput: (value) => set({ base: value }) }),
    colorRow({ label: 'Линии', value: tex.line, onInput: (value) => set({ line: value }) }),
  );

  drawTexturePreview();
}

// ---------------------------------------------------------------- экспорт

let textEdited = false;

function syncText({ force = false } = {}) {
  const area = $('pack-text');
  if (!area) return;
  if (!force && textEdited) return;
  area.value = serialize(project());
  textEdited = false;
  const status = $('text-status');
  if (status) {
    status.className = 'status';
    status.textContent = `Текст обновлён из проекта · ${packStats(project()).text}`;
  }
}

function buildExport() {
  const card = clear($('card-export'));
  const stats = packStats(project());

  card.append(heading('Готовый файл'));
  card.append(
    textRow({
      label: 'Название проекта',
      value: project().name,
      maxlength: 60,
      onChange: (value) => {
        project().name = value || 'Моя арена';
        store.touch();
        buildExport();
        changed();
      },
    }),
  );
  card.append(el('div', { class: 'hint', text: `Файл: ${fileName(project())}` }));
  card.append(el('div', { class: 'hint', text: stats.text }));

  card.append(
    el('button', {
      type: 'button',
      class: 'btn wide primary',
      text: 'Скачать .txt',
      onclick: () => download(),
    }),
    el('button', {
      type: 'button',
      class: 'btn wide ghost',
      text: 'Скопировать текст',
      onclick: async () => {
        textEdited = false;
        const ok = await copyText(serialize(project()));
        toast(ok ? 'Текст скопирован' : 'Не получилось скопировать');
      },
    }),
    el('button', {
      type: 'button',
      class: 'btn wide ghost',
      text: 'Загрузить .txt с телефона',
      onclick: () => $('file-input')?.click(),
    }),
    el('button', {
      type: 'button',
      class: 'btn wide danger',
      text: 'Сбросить к заводским',
      onclick: () => {
        if (!confirm('Удалить свою карту, роботов и текстуру?')) return;
        store.reset();
        selectedObjectId = null;
        selectedPartIndex = -1;
        buildEverything();
        preview?.setPack(project());
        preview?.setRobot(project().characters[selectedRobot]);
        toast('Всё сброшено');
      },
    }),
  );

  card.append(
    el('div', {
      class: 'hint',
      text: 'Отправьте этот .txt в чат — и арена, роботы и текстура появятся в игре. Один файл = весь контент.',
    }),
  );

  const file = el('input', { type: 'file', accept: '.txt,text/plain,application/json', id: 'file-input', style: { display: 'none' } });
  file.addEventListener('change', async () => {
    const picked = file.files && file.files[0];
    if (!picked) return;
    try {
      const text = await readTextFile(picked);
      applyImported(text);
      toast('Файл загружен');
    } catch (err) {
      toast(err.message || 'Не получилось прочитать файл');
    } finally {
      file.value = '';
    }
  });
  card.append(file);
}

function buildText() {
  const card = clear($('card-text'));
  card.append(heading('Текст файла'));
  const area = el('textarea', { id: 'pack-text', spellcheck: 'false' });
  area.value = serialize(project());
  area.addEventListener('input', () => {
    textEdited = true;
  });
  card.append(area);
  card.append(
    el('div', { class: 'grid c2' }, [
      el('button', {
        type: 'button',
        class: 'btn wide ghost',
        text: 'Обновить из проекта',
        onclick: () => {
          textEdited = false;
          syncText({ force: true });
          toast('Текст обновлён');
        },
      }),
      el('button', {
        type: 'button',
        class: 'btn wide primary',
        text: 'Применить текст',
        onclick: () => applyImported(area.value),
      }),
    ]),
  );
  const status = el('div', { class: 'status', id: 'text-status' });
  card.append(status);
  card.append(el('div', { class: 'hint', text: 'Можно вставить сюда .txt, который вы отредактировали вручную, — редактор проверит и применит значения.' }));
}

function applyImported(text) {
  try {
    const pack = parse(text);
    store.replace(pack);
    textEdited = false;
    selectedObjectId = null;
    selectedPartIndex = -1;
    buildEverything();
    preview?.setPack(project());
    preview?.setRobot(project().characters[selectedRobot]);
    preview?.setSelected(null);
    toast('Проект загружен');
  } catch (err) {
    const status = $('text-status');
    if (status) {
      status.className = 'status error';
      status.textContent = err.message || 'Ошибка в файле';
    }
    toast(err.message || 'Ошибка в файле');
  }
}

async function download() {
  textEdited = false;
  const text = serialize(project());
  const name = fileName(project());
  try {
    const how = await saveTextFile(text, name);
    if (how === 'cancel') {
      toast('Сохранение отменено');
    } else if (how === 'share') {
      toast('Выберите, куда отправить .txt');
    } else {
      toast(`Файл ${name} скачивается`);
    }
  } catch (err) {
    const ok = await copyText(text);
    toast(ok ? 'Не вышло сохранить — текст скопирован в буфер' : err.message || 'Ошибка сохранения');
  }
}

// ------------------------------------------------------------- общий каркас

function buildEverything() {
  buildArena();
  buildPalette();
  buildSpawn();
  buildObjects();
  buildObjectEdit();
  buildRobots();
  buildRobotStats();
  buildParts();
  buildPartEdit();
  buildTexture();
  buildExport();
  buildText();
  updateCounters();
  updateStageInfo();
}

function updateCounters() {
  const nodes = document.querySelectorAll('#card-objects .counter');
  if (nodes.length) nodes[0].textContent = `${project().map.objects.length}/${MAX_OBJECTS}`;
  const partNodes = document.querySelectorAll('#card-parts .counter');
  if (partNodes.length) partNodes[0].textContent = `${project().characters[selectedRobot].parts.length}/${MAX_PARTS}`;
}

function updateStageInfo() {
  const info = clear($('stage-info'));
  if (currentTab === 'robot') {
    const robot = project().characters[selectedRobot];
    info.append(
      el('span', { class: 'pill' }, [el('b', { text: ROBOT_LABELS[selectedRobot] || selectedRobot })]),
      el('span', { class: 'pill', text: `HP ${robot.hp}` }),
      el('span', { class: 'pill', text: `деталей ${robot.parts.length}` }),
    );
    return;
  }
  if (currentTab === 'map') {
    const map = project().map;
    info.append(
      el('span', { class: 'pill', text: `${fmt(map.half * 2, 1)} × ${fmt(map.half * 2, 1)} м` }),
      el('span', { class: 'pill', text: `объектов ${map.objects.length}` }),
    );
  }
}

function switchTab(tab) {
  currentTab = tab;
  for (const node of document.querySelectorAll('.tab')) {
    node.classList.toggle('active', node.dataset.tab === tab);
  }
  for (const node of document.querySelectorAll('.view')) {
    node.classList.toggle('active', node.dataset.view === tab);
  }
  const stage = $('stage');
  stage.hidden = tab === 'texture' || tab === 'export';

  if (tab === 'map') {
    preview?.setMode('map');
    preview?.setPack(project());
    preview?.setSelected(selectedObjectId);
    preview?.resize();
  } else if (tab === 'robot') {
    preview?.setRobot(project().characters[selectedRobot]);
    preview?.setMode('robot');
    preview?.resize();
  } else if (tab === 'texture') {
    drawTexturePreview();
  } else if (tab === 'export') {
    if (!textEdited) syncText({ force: true });
  }
  updateStageInfo();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function bindChrome() {
  for (const node of document.querySelectorAll('.tab')) {
    node.addEventListener('click', () => switchTab(node.dataset.tab));
  }
  $('btn-save').addEventListener('click', () => {
    store.save();
    toast('Сохранено на телефоне');
  });
  $('btn-download').addEventListener('click', () => download());
}

// ------------------------------------------------------------------- старт

function start() {
  bindChrome();
  buildEverything();

  if (preview) {
    preview.setPack(project());
    preview.setRobot(project().characters[selectedRobot]);
    preview.setMode('map');
    preview.resetCamera();
  } else {
    const stage = $('stage');
    stage.append(
      el('div', {
        class: 'empty',
        style: { position: 'absolute', inset: 'auto 12px 12px 12px' },
        text: '3D-превью недоступно на этом устройстве, но редактор работает.',
      }),
    );
  }

  switchTab('map');
  window.addEventListener('resize', () => preview?.resize());
  window.addEventListener('beforeunload', () => store.save());
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', start);
} else {
  start();
}
