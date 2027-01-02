// Проверка DOM-части игры (меню, HUD, ввод, гироскоп, раскладка кнопок, прицел)
// в jsdom: загружаем собранный бандл с заглушкой WebGLRenderer.
// Запуск: vite build --config tests/vite.ui.config.mjs && node tests/ui.test.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { JSDOM } from 'jsdom';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const bundlePath = path.join(root, 'tests', '.tmp', 'game.mjs');

if (!fs.existsSync(bundlePath)) {
  console.error('Нет сборки для теста. Запустите: vite build --config tests/vite.ui.config.mjs');
  process.exit(1);
}

const html = fs
  .readFileSync(path.join(root, 'index.html'), 'utf8')
  .replace(/<script[\s\S]*?<\/script>/g, '');

const dom = new JSDOM(html, { url: 'http://localhost:5173/', pretendToBeVisual: true });
const { window } = dom;

// гироскоп должен «существовать»
window.DeviceOrientationEvent = class DeviceOrientationEvent extends window.Event {};

// 2D-контекст для процедурных текстур
const fake2d = () => {
  const noop = () => {};
  return new Proxy(
    {
      createLinearGradient: () => ({ addColorStop: noop }),
      getImageData: () => ({ data: new Uint8ClampedArray(4) }),
    },
    {
      get(target, prop) {
        return prop in target ? target[prop] : noop;
      },
      set() {
        return true;
      },
    },
  );
};
window.HTMLCanvasElement.prototype.getContext = () => fake2d();

// ручной requestAnimationFrame — шагаем кадрами вручную
let rafQueue = [];
let rafId = 0;
window.requestAnimationFrame = (cb) => {
  rafQueue.push(cb);
  return ++rafId;
};
window.cancelAnimationFrame = () => {};

const globals = {
  window,
  document: window.document,
  navigator: window.navigator,
  location: window.location,
  localStorage: window.localStorage,
  requestAnimationFrame: window.requestAnimationFrame,
  cancelAnimationFrame: window.cancelAnimationFrame,
  HTMLElement: window.HTMLElement,
  Element: window.Element,
  Node: window.Node,
  Event: window.Event,
  KeyboardEvent: window.KeyboardEvent,
  MouseEvent: window.MouseEvent,
  PointerEvent: window.PointerEvent || window.MouseEvent,
  CustomEvent: window.CustomEvent,
  DeviceOrientationEvent: window.DeviceOrientationEvent,
  getComputedStyle: window.getComputedStyle.bind(window),
  setTimeout,
  clearTimeout,
  console,
};
for (const [key, value] of Object.entries(globals)) {
  if (value === undefined) continue;
  try {
    Object.defineProperty(globalThis, key, { value, writable: true, configurable: true });
  } catch (err) {
    /* некоторые глобалы только для чтения */
  }
}
window.innerWidth = 1280;
window.innerHeight = 720;
globalThis.innerWidth = 1280;
globalThis.innerHeight = 720;

const errors = [];
const origError = console.error;
console.error = (...args) => {
  errors.push(args.map(String).join(' '));
  origError(...args);
};

await import(bundlePath);

const results = [];
const check = (name, cond, extra = '') => {
  results.push(`${cond ? 'PASS' : 'FAIL'} — ${name}${extra ? ' :: ' + extra : ''}`);
  if (!cond) process.exitCode = 1;
};

const $ = (id) => window.document.getElementById(id);
const text = (id) => ($(id) ? $(id).textContent.trim() : '<нет элемента>');
let now = 0;
const step = (frames = 1, dtMs = 16.7) => {
  for (let i = 0; i < frames; i++) {
    const queue = rafQueue;
    rafQueue = [];
    now += dtMs;
    for (const cb of queue) cb(now);
  }
};
const pointer = (type, { id = 1, x = 0, y = 0 } = {}) => {
  const event = new window.MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y });
  Object.defineProperty(event, 'pointerId', { value: id });
  return event;
};

const game = window.gryazGame;
check('игра создана без исключения', !!game, errors.length ? String(errors[0]).slice(0, 200) : '');
if (!game) {
  console.log(results.join('\n'));
  process.exit(1);
}

check('стартовый экран — меню', !$('menu').classList.contains('is-hidden'));
check('HUD скрыт в меню', $('hud').classList.contains('is-hidden'));

// ---------- лобби ----------
check(
  'в лобби большая кнопка выхода на арену',
  text('playBtn') === 'В БОЙ',
  text('playBtn'),
);
check(
  'в лобби показана версия',
  /^v\d+\.\d+\.\d+/.test(text('lobbyVersion')),
  text('lobbyVersion'),
);
check(
  'в лобби есть статистика профиля',
  /ВЫХОДОВ/.test(text('lobbyRuns')) && !!$('lobbyKills'),
  `${text('lobbyRuns')} · ${text('lobbyKills')}`,
);
check('панель настроек закрыта на старте', $('settingsDrawer').classList.contains('is-hidden'));
$('updatesTab').dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
check('вкладка открыла панель настроек', !$('settingsDrawer').classList.contains('is-hidden'));
const groups = Array.from(window.document.querySelectorAll('#settingsPanel .settings-group'));
check(
  'в панели остался только выбранный раздел',
  groups.filter((group) => !group.hidden).length === 1 && !$('updatesGroup').hidden,
  groups.map((g) => `${g.dataset.tab}${g.hidden ? '·скрыт' : ''}`).join(' '),
);
check('заголовок панели совпадает с вкладкой', text('drawerTitle') === 'ОБНОВЛЕНИЯ', text('drawerTitle'));
$('drawerClose').dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
check('панель закрывается', $('settingsDrawer').classList.contains('is-hidden'));
check(
  'после закрытия разделы снова видны',
  groups.every((group) => !group.hidden),
);

// способности ножей доезжают до игрока и оружия
// смена оружия идёт через таймер анимации, а в меню кадров боя нет —
// поэтому для проверки способностей ставим текущий нож напрямую
const previousWeapon = game.weapon.current;
game.weapon.current = 'knife';
const perkOf = (key) => {
  game.setKnifeSkin(key);
  return game.knifePerk();
};
const goldPerk = perkOf('gold');
check(
  'золотой нож: стрейф в прыжке и зажатый прыжок',
  goldPerk.speed === 1 && goldPerk.airStrafe === true && goldPerk.holdJump === true,
  `скорость ×${goldPerk.speed}, стрейф ${goldPerk.airStrafe}, прыжок ${goldPerk.holdJump}`,
);
const bluePerk = perkOf('blue');
check(
  'синий нож: бег 1.2 и быстрая перезарядка',
  Math.abs(bluePerk.speed - 1.2) < 1e-6 && bluePerk.reload < 0.8,
  `скорость ×${bluePerk.speed}, перезарядка ×${bluePerk.reload.toFixed(2)}`,
);
const steelPerk = perkOf('steel');
game.weapon.current = previousWeapon;
check(
  'кухонный нож: без бонусов',
  steelPerk.speed === 1 &&
    steelPerk.reload === 1 &&
    steelPerk.airStrafe === false &&
    steelPerk.holdJump === false &&
    steelPerk.burn === false,
  `скорость ×${steelPerk.speed}, перезарядка ×${steelPerk.reload}`,
);
game.setKnifeSkin('steel');
check(
  'золото и сталь — разные модели ножа',
  game.weapon.knifeModel.userData.handles === undefined,
  game.weapon.knifeSkin,
);
game.setKnifeSkin('gold');
check('у золота снова бабочка с рукоятями', !!game.weapon.knifeModel.userData.handles);
game.setKnifeSkin('steel');
game.weapon.switchTo('rifle');
step(2);
check(
  'без ножа в руках бонусы не работают',
  Math.abs(game.player.speedBoost - 1) < 1e-6 &&
    game.player.airStrafe === false &&
    game.player.holdJump === false,
  `скорость ${game.player.speedBoost.toFixed(2)}`,
);

// лобби показывает нож в 3D и обновляет скин
check('сцена лобби создана', !!game.lobby && !!game.lobby.knife);
game.setKnifeSkin('gold');
check(
  'смена скина доезжает до лобби',
  game.lobby.skinKey === 'gold' && game.lobby.knife.userData.skin === 'gold',
  `${game.lobby.skinKey} / ${game.lobby.knife.userData.skin}`,
);
game.setKnifeSkin('steel');
step(5);
check('цикл рендера живёт', game.renderer.renders > 0, `renders=${game.renderer.renders}`);

// ---------- старт игры ----------
$('playBtn').dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
step(3);
check('после «ИГРАТЬ» состояние playing', game.state === 'playing', game.state);
check('меню скрыто', $('menu').classList.contains('is-hidden'));
check('HUD показан', !$('hud').classList.contains('is-hidden'));
check('волна 1 в HUD', text('waveValue') === '1', text('waveValue'));
check('патроны 30 в HUD', text('ammoValue') === '30', text('ammoValue'));

// способность ножа применяется в бою
game.weapon.current = 'knife';
game.setKnifeSkin('gold');
step(3);
check(
  'в бою с золотым ножом включается стрейф в прыжке',
  game.player.airStrafe === true && game.player.holdJump === true &&
    Math.abs(game.player.speedBoost - 1) < 1e-6,
  `стрейф ${game.player.airStrafe}, скорость ${game.player.speedBoost.toFixed(2)}`,
);
game.setKnifeSkin('steel');
step(3);
check(
  'с кухонным ножом бонусов нет',
  Math.abs(game.player.speedBoost - 1) < 1e-6 &&
    game.player.airStrafe === false &&
    game.player.holdJump === false,
  `скорость ${game.player.speedBoost.toFixed(2)}`,
);
game.weapon.current = 'rifle';
game.weapon.switchTimer = 0;
game.weapon.switching = false;
step(3);

// зажатая кнопка прыжка: серия только с золотым ножом
const jumpBtn = $('jumpBtn');
const countJumps = () => {
  let jumps = 0;
  let wasAir = false;
  for (let i = 0; i < 140; i++) {
    step(1);
    if (!game.player.onGround) wasAir = true;
    else if (wasAir) {
      jumps += 1;
      wasAir = false;
    }
  }
  return jumps;
};
game.player.pos.y = 0;
game.player.vel.set(0, 0, 0);
game.weapon.current = 'knife';
game.setKnifeSkin('gold');
step(2);
jumpBtn.dispatchEvent(pointer('pointerdown', { id: 7 }));
const goldHeldJumps = countJumps();
jumpBtn.dispatchEvent(pointer('pointerup', { id: 7 }));
step(2);
check(
  'зажатая кнопка прыжка на золотом ноже даёт серию',
  goldHeldJumps >= 3,
  `прыжков ${goldHeldJumps}`,
);
game.setKnifeSkin('steel');
game.player.pos.y = 0;
game.player.vel.set(0, 0, 0);
step(2);
jumpBtn.dispatchEvent(pointer('pointerdown', { id: 8 }));
const steelHeldJumps = countJumps();
jumpBtn.dispatchEvent(pointer('pointerup', { id: 8 }));
step(2);
check(
  'на кухонном ноже зажатая кнопка даёт один прыжок',
  steelHeldJumps === 1,
  `прыжков ${steelHeldJumps}`,
);
game.weapon.current = 'rifle';

// тест про интерфейс, а не про выживание: враги бегают, но не ранят игрока
game.enemies.onPlayerDamage = null;

// ---------- движение клавиатурой ----------
const z0 = game.player.pos.z;
window.dispatchEvent(new window.KeyboardEvent('keydown', { code: 'KeyW' }));
step(60);
window.dispatchEvent(new window.KeyboardEvent('keyup', { code: 'KeyW' }));
check('игрок сдвинулся по W', Math.abs(game.player.pos.z - z0) > 1, `dz=${(game.player.pos.z - z0).toFixed(2)}`);

// ---------- стрельба мышью ----------
const ammo0 = game.weapon.ammo;
game.canvas.dispatchEvent(new window.MouseEvent('mousedown', { button: 0, bubbles: true }));
step(40);
window.dispatchEvent(new window.MouseEvent('mouseup', { button: 0 }));
check('стрельба тратит патроны', game.weapon.ammo < ammo0, `${ammo0} -> ${game.weapon.ammo}`);
check('HUD обновил патроны', text('ammoValue') === String(game.weapon.ammo), text('ammoValue'));

// ---------- перезарядка ----------
window.dispatchEvent(new window.KeyboardEvent('keydown', { code: 'KeyR' }));
step(2);
window.dispatchEvent(new window.KeyboardEvent('keyup', { code: 'KeyR' }));
check('перезарядка запустилась', game.weapon.reloading === true);
step(120);
check('перезарядка завершилась', game.weapon.ammo === 30, `ammo=${game.weapon.ammo}`);

// ---------- смена оружия: нож / автомат ----------
check('в HUD по умолчанию автомат', text('weaponName') === 'АВТОМАТ', text('weaponName'));
window.dispatchEvent(new window.KeyboardEvent('keydown', { code: 'KeyQ' }));
step(2);
window.dispatchEvent(new window.KeyboardEvent('keyup', { code: 'KeyQ' }));
step(30);
check('Q достаёт нож', game.weapon.current === 'knife', game.weapon.current);
check('HUD переключился на нож', text('weaponName') === 'НОЖ', text('weaponName'));
check('у ножа «∞» вместо патронов', text('ammoValue') === '∞', text('ammoValue'));
check('у ножа нет подсказки перезарядки', $('reloadHint').classList.contains('is-hidden'));

$('weaponSwapHud').dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
step(30);
check('кнопка ⇄ возвращает автомат', game.weapon.current === 'rifle', game.weapon.current);
check('HUD снова автомат', text('weaponName') === 'АВТОМАТ', text('weaponName'));

window.dispatchEvent(new window.KeyboardEvent('keydown', { code: 'Digit2' }));
step(2);
window.dispatchEvent(new window.KeyboardEvent('keyup', { code: 'Digit2' }));
step(30);
check('клавиша 2 достаёт нож', game.weapon.current === 'knife', game.weapon.current);

// колесо мыши = смена оружия
const wheelEvent = new window.Event('wheel', { bubbles: true, cancelable: true });
wheelEvent.deltaY = 120;
game.canvas.dispatchEvent(wheelEvent);
step(30);
check('колесо мыши меняет оружие', game.weapon.current === 'rifle', game.weapon.current);

// ---------- враги ----------
step(240);
check('враги заспавнились', game.enemies.aliveCount > 0, `alive=${game.enemies.aliveCount}`);
// Пробуем несколько врагов: на арене есть укрытия, и случайный враг иногда
// стоит за ними — тогда проверяем следующего, а не падаем из-за геометрии.
let shotEnemy = null;
let shotBefore = 0;
for (const candidate of game.enemies.enemies.slice(0, 8)) {
  game.player.pos.set(candidate.pos.x, 0, candidate.pos.z + 5);
  game.player.yaw = 0;
  game.player.pitch = Math.atan2(candidate.def.centerY - (game.player.pos.y + 1.62), 5);
  game.player.applyToCamera();
  game.camera.updateMatrixWorld(true);
  const before = candidate.hp;
  game.score = 500;
  game.resolveShot(0);
  if (candidate.hp < before || !candidate.alive) {
    shotEnemy = candidate;
    shotBefore = before;
    break;
  }
}
check(
  'выстрел наносит урон врагу',
  !!shotEnemy,
  shotEnemy ? `${shotBefore} -> ${shotEnemy.hp}` : 'ни один из врагов не был ранен',
);

// дальше проверяем интерфейс, а не выживание: враги продолжают бегать, но не ранят
game.enemies.onPlayerDamage = null;
game.player.health = 100;
game.player.alive = true;

// ---------- пауза ----------
$('hudPause').dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
step(2);
check(
  'пауза открывает экран',
  game.state === 'paused' && !$('pause').classList.contains('is-hidden'),
  `state=${game.state}, hidden=${$('pause').classList.contains('is-hidden')}, hp=${game.player.health.toFixed(0)}, alive=${game.player.alive}`,
);
check('панель настроек переехала в паузу', $('pauseSettingsHost').contains($('settingsPanel')));
// кнопка «НАСТРОЙКИ» в паузе раскрывает полную панель поверх боя
$('pauseSettingsBtn').dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
check(
  'в паузе настройки открываются панелью',
  !$('settingsDrawer').classList.contains('is-hidden'),
  $('settingsDrawer').className,
);
$('drawerClose').dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
check('панель настроек в паузе закрывается', $('settingsDrawer').classList.contains('is-hidden'));
$('resumeBtn').dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
step(2);
check('продолжение возвращает в игру', game.state === 'playing');

// ---------- гироскоп ----------
const yawBefore = game.player.yaw;
const okGyro = await game.gyro.enable();
check('гироскоп включается', okGyro === true);
const sendOrientation = (alpha, beta, gamma) => {
  const event = new window.Event('deviceorientation');
  Object.assign(event, { alpha, beta, gamma });
  window.dispatchEvent(event);
};
sendOrientation(0, 90, 0);
step(1);
sendOrientation(12, 92, 0);
step(1);
check('гироскоп получает данные', game.gyro.hasData === true);
check('гироскоп двигает прицел', Math.abs(game.player.yaw - yawBefore) > 0.02, `dyaw=${(game.player.yaw - yawBefore).toFixed(3)}`);
const pitchBefore = game.player.pitch;
sendOrientation(12, 100, 0);
step(1);
check('гироскоп двигает по вертикали', Math.abs(game.player.pitch - pitchBefore) > 0.005, `dpitch=${(game.player.pitch - pitchBefore).toFixed(3)}`);
game.gyro.disable();

// ---------- прицел: стиль и цвет ----------
$('crossStyle').value = 'ring';
$('crossStyle').dispatchEvent(new window.Event('change', { bubbles: true }));
check('стиль прицела применился', $('crosshair').dataset.style === 'ring', $('crosshair').dataset.style);
const swatch = $('crossSwatches').querySelectorAll('.swatch')[2];
swatch.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
check(
  'цвет прицела применился',
  $('crosshair').style.getPropertyValue('--ch-color').trim() === swatch.dataset.color,
  $('crosshair').style.getPropertyValue('--ch-color').trim(),
);
$('crossSize').value = '140';
$('crossSize').dispatchEvent(new window.Event('input', { bubbles: true }));
check('размер прицела применился', $('crosshair').style.getPropertyValue('--ch-scale').trim() === '1.4', $('crosshair').style.getPropertyValue('--ch-scale').trim());
check('настройки прицела сохраняются', JSON.parse(window.localStorage.getItem('gryaz-arena-settings-v3')).crosshair.style === 'ring');

// ---------- прицеливание на кнопке «огонь» ----------
const yawFire = game.player.yaw;
$('fireBtn').dispatchEvent(pointer('pointerdown', { x: 900, y: 600 }));
check('кнопка огня включает стрельбу', game.input.firing === true);
$('fireBtn').dispatchEvent(pointer('pointermove', { x: 960, y: 600 }));
check('свайп по кнопке огня копит поворот', Math.abs(game.input.look.x) > 10, `look.x=${game.input.look.x.toFixed(1)}`);
step(2);
check('прицел повернулся от кнопки огня', Math.abs(game.player.yaw - yawFire) > 0.01, `dyaw=${(game.player.yaw - yawFire).toFixed(3)}`);
$('fireBtn').dispatchEvent(pointer('pointerup', { x: 960, y: 600 }));
check('кнопка огня отпущена', game.input.firing === false);

// ---------- раскладка кнопок ----------
check('раскладка применена к кнопкам', $('fireBtn').style.getPropertyValue('--x') !== '', $('fireBtn').style.getPropertyValue('--x'));
$('hudPause').dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
step(1);
$('layoutBtn').dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
step(1);
check('редактор раскладки открылся', !$('layoutEditor').classList.contains('is-hidden') && $('touch').classList.contains('editing'));
const posBefore = { x: 0, y: 0 };
posBefore.x = parseFloat($('fireBtn').style.getPropertyValue('--x'));
$('fireBtn').dispatchEvent(pointer('pointerdown', { x: 1000, y: 500 }));
$('fireBtn').dispatchEvent(pointer('pointermove', { x: 900, y: 400 }));
check(
  'кнопка перетаскивается',
  parseFloat($('fireBtn').style.getPropertyValue('--x')) < posBefore.x,
  `${posBefore.x.toFixed(1)}% -> ${$('fireBtn').style.getPropertyValue('--x')}`,
);
$('fireBtn').dispatchEvent(pointer('pointerup', { x: 900, y: 400 }));
$('layoutDone').dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
step(1);
check('редактор закрылся и вернул паузу', $('layoutEditor').classList.contains('is-hidden') && !$('pause').classList.contains('is-hidden'));
check(
  'новая раскладка сохранилась',
  JSON.parse(window.localStorage.getItem('gryaz-arena-settings-v3')).layout.fire.x < posBefore.x,
);
$('resumeBtn').dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
step(1);

// ---------- удар ножом по врагу ----------
window.dispatchEvent(new window.KeyboardEvent('keydown', { code: 'Digit2' }));
step(2);
window.dispatchEvent(new window.KeyboardEvent('keyup', { code: 'Digit2' }));
step(30);
const meleeVictim = game.enemies.enemies.find((e) => e.alive);
if (meleeVictim) {
  game.player.pos.set(meleeVictim.pos.x, 0, meleeVictim.pos.z + 1.4);
  game.player.yaw = 0;
  game.player.pitch = Math.atan2(meleeVictim.def.centerY - 1.62, 1.4);
  game.player.applyToCamera();
  game.camera.updateMatrixWorld(true);
  // в конусе может оказаться любой враг — важно, что удар кого-то достал
  const hpBeforeMelee = new Map(game.enemies.enemies.map((e) => [e, e.hp]));
  game.resolveMelee();
  step(2);
  const wounded = game.enemies.enemies.some((e) => hpBeforeMelee.has(e) && e.hp < hpBeforeMelee.get(e));
  const vanished = game.enemies.enemies.length < hpBeforeMelee.size;
  check(
    'удар ножом ранит врага',
    wounded || vanished,
    `hp=${meleeVictim.hp}, alive=${game.enemies.enemies.length}/${hpBeforeMelee.size}, weapon=${game.weapon.current}`,
  );
} else {
  check('удар ножом ранит врага', false, 'нет врагов');
}

// ---------- настройка управления прямо в бою ----------
check('панель быстрых настроек скрыта', $('quick').classList.contains('is-hidden'));
$('hudSettings').dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
step(1);
check('шестерёнка открывает панель в бою', !$('quick').classList.contains('is-hidden'));
check('игра при этом не встаёт на паузу', game.state === 'playing', game.state);
check('пока панель открыта, прицел и огонь не работают', game.input.lookEnabled === false);

const setRange = (id, value) => {
  const el = $(id);
  el.value = String(value);
  el.dispatchEvent(new window.Event('input', { bubbles: true }));
};
const setCheck = (id, value) => {
  const el = $(id);
  el.checked = !!value;
  el.dispatchEvent(new window.Event('change', { bubbles: true }));
};

setRange('qSens', 180);
check('чувствительность меняется в бою', Math.abs(game.sensitivity - 1.8) < 1e-6, String(game.sensitivity));
check('ползунок в меню синхронизирован', $('sensInput').value === '180', $('sensInput').value);

setRange('qTouch', 400);
check('чувствительность свайпа меняется в бою', Math.abs(game.input.touchLookScale - 4) < 1e-6, String(game.input.touchLookScale));

setRange('qFireDrag', 60);
check('свайп по кнопке огня настраивается', Math.abs(game.input.fireDragLookScale - 0.6) < 1e-6, String(game.input.fireDragLookScale));

setRange('qGyroStrength', 150);
check('сила гироскопа меняется в бою', Math.abs(game.gyro.strength - 1.5) < 1e-6, String(game.gyro.strength));

setRange('qGyroSmooth', 40);
check('сглаживание гироскопа настраивается', Math.abs(game.gyro.smoothing - 0.4) < 1e-6, String(game.gyro.smoothing));

setCheck('qGyroInvert', true);
check('инверсия гироскопа включается', game.gyro.invert === true);
check('настройки управления сохраняются', JSON.parse(window.localStorage.getItem('gryaz-arena-settings-v3')).gyro.invert === true);

$('quickClose').dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
step(1);
check('крестик закрывает панель', $('quick').classList.contains('is-hidden'));
check('после закрытия прицел снова работает', game.input.lookEnabled === true);

// ---------- пресеты графики ----------
$('hudPause').dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
step(1);
const qualitySelect = $('qualitySelect');
qualitySelect.value = 'low';
qualitySelect.dispatchEvent(new window.Event('change', { bubbles: true }));
step(2);
check('быстрый пресет применяется', game.quality.label === 'Быстрое', game.quality.label);
check('в быстром пресете помечается body', window.document.body.classList.contains('perf-low'));
check('в быстром пресете без теней', game.renderer.shadowMap.enabled === false);
check('подсказка о пресете показана', /Быстр|теней|%/.test(text('qualityHint')), text('qualityHint'));
qualitySelect.value = 'auto';
qualitySelect.dispatchEvent(new window.Event('change', { bubbles: true }));
step(2);
check('авто-пресет возвращается', JSON.parse(window.localStorage.getItem('gryaz-arena-settings-v3')).quality === 'auto');
check('разрешение рендера разумное', game.perf.lastPixelRatio > 0.5 && game.perf.lastPixelRatio <= 2, String(game.perf.lastPixelRatio));
$('resumeBtn').dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
step(1);

// ---------- счётчик FPS и панель обновлений ----------
$('fpsToggle').checked = true;
$('fpsToggle').dispatchEvent(new window.Event('change', { bubbles: true }));
step(40);
check('счётчик FPS включается', !$('fpsCounter').classList.contains('is-hidden'), text('fpsCounter'));
check('FPS считается', /\d+ FPS/.test(text('fpsCounter')), text('fpsCounter'));
check('версия показана в настройках', /^v\d+\.\d+\.\d+/.test(text('versionValue')), text('versionValue'));
check(
  'кнопка смены оружия участвует в раскладке',
  $('switchBtn').style.getPropertyValue('--x') !== '',
  `x=${$('switchBtn').style.getPropertyValue('--x')}`,
);

game.updater.fetchImpl = async () => ({
  ok: true,
  status: 200,
  json: async () => [
    {
      tag_name: 'v99.0.0',
      draft: false,
      body: 'тестовый релиз',
      assets: [{ name: 'gryaz-arena-test.apk', browser_download_url: 'https://example.com/a.apk', size: 5150302 }],
    },
  ],
});
await $('checkUpdateBtn').dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
await new Promise((resolve) => setTimeout(resolve, 30));
step(2);
check('проверка обновлений нашла новую версию', text('updateStatus').includes('99.0.0'), text('updateStatus'));
check('кнопка «Скачать» появилась', !$('downloadUpdateBtn').classList.contains('is-hidden'));
check('в кнопке версия обновления', text('downloadUpdateBtn').includes('99.0.0'), text('downloadUpdateBtn'));

// ---------- брони нет, здоровье и энергия снизу по центру ----------
check('брони в интерфейсе больше нет', !$('armorBar') && !$('armorValue') && !$('buffPill'));
check(
  'здоровье и шкала энергетиков стоят снизу по центру',
  !!$('hpBar') && !!$('energyBar') && !!$('energyMark') && $('hpBar').closest('.center-vitals') === $('energyBar').closest('.center-vitals'),
  $('energyBar') ? $('energyBar').className : 'нет шкалы',
);
check(
  'красная отметка стоит на 75% шкалы',
  $('energyMark').style.left === '75%',
  $('energyMark').style.left || 'нет стиля',
);
check(
  'шкала энергетиков показывает 0 из 200 в начале',
  text('energyValue') === '0',
  `${text('energyValue')} (максимум ${window.__energyMax || ''})`,
);

// ---------- магазин, метровалюта и предметы ----------
window.localStorage.setItem('gryaz-arena-wallet-v1', '3000');
window.localStorage.setItem('gryaz-arena-inventory-v1', '{"medkit":0,"energy":0}');
game.wallet = 3000;
game.inventory = { medkit: 0, energy: 0 };
game.ui.setShop(game.wallet, game.inventory);
check('кошелёк виден в магазине', text('shopWallet').includes('3000'), text('shopWallet'));
check(
  'цены в магазине из конфига',
  text('medPrice').includes('2000') && text('energyPrice').includes('60'),
  `${text('medPrice')} / ${text('energyPrice')}`,
);

const buyMed = window.document.querySelector('[data-shop-buy="medkit"]');
buyMed.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
step(1);
check(
  'аптечка покупается за 2000 и появляется в инвентаре',
  game.wallet === 1000 && game.inventory.medkit === 1,
  `${game.wallet} ʍ, аптечек ${game.inventory.medkit}`,
);
const buyEnergy = window.document.querySelector('[data-shop-buy="energy"]');
buyEnergy.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
step(1);
check(
  'энергетик покупается за 60',
  game.wallet === 940 && game.inventory.energy === 1,
  `${game.wallet} ʍ, энергетиков ${game.inventory.energy}`,
);

// в бою предметы тратятся из матчевой копии
game.startRun();
step(2);
game.matchInventory = { medkit: 1, energy: 1 };
game.player.health = 40;
game.ui.updateHUD({
  wave: 1,
  score: 0,
  health: 40,
  maxHealth: 100,
  money: 250,
  energy: 0,
  maxEnergy: 200,
  energyThreshold: 0.75,
  medkits: 1,
  energyDrinks: 1,
  ammo: 30,
  magSize: 30,
  weaponIsMelee: false,
  spread: 0,
  speedRatio: 0,
  waveClearedFraction: 0,
});
check('аптечек и энергетиков видно в HUD', text('medCount') === '1' && text('energyCount') === '1', `${text('medCount')}/${text('energyCount')}`);
$('useMedBtn').dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
step(1);
check('аптечка лечит в бою и тратится', game.player.health > 40 && game.matchInventory.medkit === 0, `hp=${game.player.health}`);
$('useEnergyBtn').dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
step(1);
check('энергетик набирает 50 к шкале', game.player.energy === 50, `${game.player.energy}/200`);
check('до порога ускорения нет', game.player.speedBoost === 1, `boost=${game.player.speedBoost}`);

game.player.energy = 175;
step(3);
check(
  'выше 75% шкалы включается ускорение ×1.1',
  Math.abs(game.player.speedBoost - 1.1) < 0.001,
  `boost=${game.player.speedBoost}`,
);
check('на шкале видно состояние ускорения', $('energyVital').classList.contains('boosted'));

// ---------- деньги с моба и множитель волны ----------
{
  const before = game.matchMoney;
  game.wave = 1;
  game.onKill({ def: { score: 100, label: 'Дрон' }, type: 'drone' }, false);
  check('с дрона падает 100 метровалюты', game.matchMoney - before === 100, `+${game.matchMoney - before}`);
  game.wave = 10;
  const before10 = game.matchMoney;
  game.onKill({ def: { score: 100, label: 'Дрон' }, type: 'drone' }, false);
  check(
    'на 10 волне награда выросла по множителю',
    game.matchMoney - before10 >= 500,
    `+${game.matchMoney - before10}`,
  );
  game.syncHUD();
  check('деньги видны в HUD', text('moneyValue') === String(Math.floor(game.matchMoney)), text('moneyValue'));
}

// ---------- выход эвакуации ----------
game.wave = 10;
game.betweenWaves = false;
// волна «зачищена» — очередь и живые враги пусты, тогда updateWaves открывает выход
game.enemies.spawnQueue.length = 0;
for (const enemy of [...game.enemies.enemies]) enemy.dispose();
game.enemies.enemies.length = 0;
step(2);
check('на 10 волне открывается эвакуация', game.evacOpen === true && !$('evacPrompt').classList.contains('is-hidden'));
check('выход появился в арене', game.evac.group.visible === true);
$('evacSkipBtn').dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
step(6);
check(
  '«дальше» закрывает выход и не открывает его снова',
  game.evacOpen === false && $('evacPrompt').classList.contains('is-hidden'),
  `evacOpen=${game.evacOpen}`,
);
game.evacTaken = 0;
game.betweenWaves = false;
step(2);
game.player.pos.set(0, 0, game.evac.position.z);
const moneyBeforeEvac = game.matchMoney;
const walletBeforeEvac = game.wallet;
step(2);
check(
  'вход в зону выносит все деньги',
  game.state === 'extracted' && game.wallet === walletBeforeEvac + Math.floor(moneyBeforeEvac),
  `${walletBeforeEvac} + ${Math.floor(moneyBeforeEvac)} = ${game.wallet}`,
);
check('на экране результатов — эвакуация', text('overTitle') === 'ЭВАКУАЦИЯ', text('overTitle'));

// ---------- смерть: 5% на руки, инвентарь сгорает ----------
game.state = 'playing';
game.wallet = 0;
game.matchMoney = 1000;
game.matchInventory = { medkit: 3, energy: 2 };
game.player.alive = false;
game.gameOver();
check(
  'при смерти на руки уходит 5%',
  game.wallet === 50,
  `${game.wallet} ʍ`,
);
check(
  'инвентарь после смерти очищен',
  game.matchInventory.medkit === 0 && game.inventory.medkit === 0,
  `матч ${game.matchInventory.medkit}, запас ${game.inventory.medkit}`,
);
game.player.alive = true;

// ---------- лобби как в референсе: боец, характеристики, магазин ----------
game.toMenu();
step(2);
check(
  'в лобби бренд игры',
  window.document.querySelector('.brand-title').textContent.trim() === 'ГРЯЗЬ',
  window.document.querySelector('.brand-title').textContent.trim(),
);
check('в лобби есть имя бойца', text('lobbyCharName') === 'АРЕНЕЦ', text('lobbyCharName'));
check(
  'характеристики бойца заполнены из конфига',
  text('statHp') === '100' && text('statWalk').includes('6.6') && text('statSprint').includes('9.5'),
  `hp ${text('statHp')}, бег ${text('statWalk')}, рывок ${text('statSprint')}`,
);
check(
  'оружие и нож показаны цифрами',
  text('statRifle').includes('26') && text('statRifle').includes('30') && text('statKnife') === '62',
  `${text('statRifle')} / нож ${text('statKnife')}`,
);
check(
  'шкала энергетиков и эвакуация в характеристиках',
  text('statEnergy').includes('200') && text('statEnergy').includes('75') && text('statEvac').includes('10'),
  `${text('statEnergy')} / ${text('statEvac')}`,
);

window.localStorage.setItem('gryaz-arena-inventory-v1', '{"medkit":2,"energy":3}');
game.inventory = { medkit: 2, energy: 3 };
game.ui.setShop(game.wallet, game.inventory);
check(
  'снаряжение в лобби показывает купленное',
  text('gearMed') === '×2' && text('gearEnergy') === '×3',
  `${text('gearMed')} / ${text('gearEnergy')}`,
);
check('кошелёк виден в шапке лобби', text('lobbyWallet').includes('ʍ'), text('lobbyWallet'));

$('lobbyShopBtn').dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
step(1);
check(
  'кнопка «в магазин» открывает раздел магазина',
  !$('settingsDrawer').classList.contains('is-hidden') &&
    !window.document.querySelector('[data-tab="shop"]').hidden,
  $('drawerTitle').textContent,
);
$('drawerClose').dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
step(1);
// дальше тесты боя: возвращаемся в игру
game.startRun();
step(2);

// ---------- нож и скины ----------
const knifeSwatches = window.document.querySelectorAll('[data-knife-skin]');
check('в настройках четыре скина ножа', knifeSwatches.length === 4, String(knifeSwatches.length));
knifeSwatches[1].dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
step(1);
check(
  'золотой скин применяется в игре',
  game.weapon.knifeSkin === 'gold' && game.weapon.knifeModel.userData.skin === 'gold',
  game.weapon.knifeSkin,
);
check(
  'скин ножа сохранён в настройках',
  JSON.parse(window.localStorage.getItem('gryaz-arena-settings-v3')).knifeSkin === 'gold',
);
check('выбранный скин подсвечен', knifeSwatches[1].classList.contains('active'));
$('knifeSkinBtn').dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
step(1);
check('кнопка листает на следующий скин', game.weapon.knifeSkin === 'pinkgreen', game.weapon.knifeSkin);
game.setKnifeSkin('steel');
step(1);

// ---------- смерть, рекорд, рестарт, меню ----------
game.player.damage(999);
step(3);
check('экран «вы уничтожены»', game.state === 'over' && !$('over').classList.contains('is-hidden'));
check('рекорд сохранён', window.localStorage.getItem('gryaz-arena-best-v1') !== null);
$('againBtn').dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
step(3);
check('рестарт запускает новую игру', game.state === 'playing' && game.wave === 1, `state=${game.state} wave=${game.wave}`);
$('hudPause').dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
step(1);
$('menuBtn').dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
step(2);
check('выход в меню', game.state === 'menu' && !$('menu').classList.contains('is-hidden'));

console.log(results.join('\n'));
const failed = results.filter((r) => r.startsWith('FAIL'));
console.log(`\nитого: ${results.length - failed.length}/${results.length} проверок пройдено`);
if (errors.length) {
  console.log('\nconsole.error за время теста:');
  for (const err of errors.slice(0, 10)) console.log('  -', String(err).slice(0, 300));
}
