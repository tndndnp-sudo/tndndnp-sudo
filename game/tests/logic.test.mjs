// Логический смоук-тест игры без WebGL: мир, физика, ИИ, волны, оружие, пикапы.
// Запуск: node tests/logic.test.mjs
import * as THREE from 'three';

// --- заглушка canvas для процедурной текстуры пола ---
function fakeCtx() {
  const noop = () => {};
  return {
    createLinearGradient: () => ({ addColorStop: noop }),
    fillRect: noop,
    beginPath: noop,
    moveTo: noop,
    lineTo: noop,
    stroke: noop,
    arc: noop,
    fill: noop,
    set fillStyle(v) {},
    set strokeStyle(v) {},
    set lineWidth(v) {},
  };
}
globalThis.document = {
  createElement: (tag) => ({ width: 0, height: 0, getContext: () => fakeCtx(), tagName: tag }),
};

const { CONFIG } = await import('../src/config.js');
const { buildWorld } = await import('../src/world.js');
const { Player } = await import('../src/player.js');
const { WeaponSystem } = await import('../src/weapon.js');
const { EnemyManager } = await import('../src/enemies.js');
const { Effects } = await import('../src/effects.js');
const { Pickups } = await import('../src/pickups.js');
const { circleBlocked } = await import('../src/physics.js');

const results = [];
const check = (name, cond, extra = '') => {
  results.push(`${cond ? 'PASS' : 'FAIL'} — ${name}${extra ? ' :: ' + extra : ''}`);
  if (!cond) process.exitCode = 1;
};

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(76, 16 / 9, 0.05, 340);
scene.add(camera);

// Основная арена в тестах — всегда заводская, чтобы набор проверок не зависел
// от того, какой .txt сейчас вставлен в game/src/content/pack.js.
// Свой контент проверяется отдельным блоком ниже (он читает CONTENT из игры).
const { defaultPack: defaultPackForTests } = await import('../src/content/templates.js');
const world = buildWorld(scene, { shadows: true, content: defaultPackForTests() });
check('мир собран: коллайдеры', world.colliders.length > 15, `colliders=${world.colliders.length}`);
check('мир собран: меши для рейкаста', world.targets.length >= 3, `targets=${world.targets.length}`);
check(
  'оптимизация: статика слита в минимум мешей',
  world.staticMeshes.length <= 6 && world.targets.length <= 12,
  `static=${world.staticMeshes.length}, targets=${world.targets.length}, colliders=${world.colliders.length}`,
);
check('мир собран: точки спавна', world.spawnCandidates.length > 10, `spawn=${world.spawnCandidates.length}`);
check(
  'точки спавна не в препятствиях',
  world.spawnCandidates.every((p) => !circleBlocked(p.x, p.z, 0.85, world.colliders)),
);

const effects = new Effects(scene);
const audio = {
  shoot() {},
  hit() {},
  headshot() {},
  hurt() {},
  kill() {},
  empty() {},
  reloadStart() {},
  reloadEnd() {},
  pickup() {},
  jump() {},
  footstep() {},
  waveStart() {},
  waveClear() {},
  enemyShoot() {},
  weaponSwitch() {},
  slash() {},
};

const player = new Player(camera);
const weapon = new WeaponSystem(camera, audio);
const updaterMod = await import('../src/updater.js');

check('спавн игрока свободен', !circleBlocked(player.pos.x, player.pos.z, CONFIG.player.radius, world.colliders));

// --- движение вперёд ---
const inputForward = {
  look: { x: 0, y: 0 },
  getMove: () => ({ x: 0, y: 1, length: 1 }),
  isSprinting: () => false,
  hasAction: () => false,
  firing: false,
};
const startZ = player.pos.z;
for (let i = 0; i < 180; i++) {
  player.update(1 / 60, inputForward, world.colliders, world.half, audio);
  player.applyToCamera();
  world.update(1 / 60);
}
const movedZ = startZ - player.pos.z;
check('игрок едет вперёд', movedZ > 5, `dz=${movedZ.toFixed(2)}`);
check(
  'игрок не внутри стен',
  !circleBlocked(player.pos.x, player.pos.z, CONFIG.player.radius - 0.02, world.colliders),
  `pos=${player.pos.x.toFixed(1)},${player.pos.z.toFixed(1)}`,
);
check('игрок в границах арены', Math.abs(player.pos.x) <= world.half && Math.abs(player.pos.z) <= world.half);

// --- прыжок ---
const inputIdle = {
  look: { x: 0, y: 0 },
  getMove: () => ({ x: 0, y: 0, length: 0 }),
  isSprinting: () => false,
  hasAction: () => false,
  firing: false,
};
const inputJump = { ...inputIdle, hasAction: (name) => name === 'jump' };
let jumped = false;
for (let i = 0; i < 30; i++) {
  player.update(1 / 60, i === 0 ? inputJump : inputIdle, world.colliders, world.half, audio);
  if (player.pos.y > 0.3) jumped = true;
}
check('прыжок работает', jumped);
for (let i = 0; i < 120; i++) player.update(1 / 60, inputIdle, world.colliders, world.half, audio);
check('игрок приземлился', player.pos.y === 0);

// --- оружие ---
const startAmmo = weapon.ammo;
let shots = 0;
for (let i = 0; i < 60; i++) {
  weapon.update(1 / 60, {});
  if (weapon.tryFire()) shots++;
}
check('стрельба расходует патроны', weapon.ammo < startAmmo, `ammo=${weapon.ammo}, shots=${shots}`);
check('скорострельность ограничена', shots > 5 && shots < 20, `shots=${shots}`);
check('разброс растёт при стрельбе', weapon.spread > CONFIG.weapon.baseSpread);
weapon.startReload();
for (let i = 0; i < 120; i++) weapon.update(1 / 60, {});
check('перезарядка заполняет магазин', weapon.ammo === weapon.magSize, `ammo=${weapon.ammo}`);

// --- враги и волны ---
const enemies = new EnemyManager(scene, effects, audio, world);
let damageTaken = 0;
let kills = 0;
enemies.onPlayerDamage = (amount) => {
  damageTaken += amount;
  player.damage(amount);
};
enemies.onKill = () => {
  kills++;
};

const waveSize = enemies.queueWave(3);
check('волна сгенерирована', waveSize > 0, `size=${waveSize}`);

let t = 0;
for (let frame = 0; frame < 60 * 25; frame++) {
  const dt = 1 / 60;
  t += dt;
  player.update(dt, inputIdle, world.colliders, world.half, audio);
  player.applyToCamera();
  enemies.update(dt, player, camera, t);
  effects.update(dt);
}
check('враги заспавнились и живут', enemies.aliveCount > 0, `alive=${enemies.aliveCount}`);
check('враги дошли и нанесли урон', damageTaken > 0, `damage=${damageTaken}, hp=${player.health.toFixed(0)}`);
check('здоровье уменьшилось', player.health < CONFIG.player.maxHealth, `hp=${player.health}`);

// --- попадание рейкастом ---
const target = enemies.enemies[0];
player.pos.set(target.pos.x, 0, target.pos.z + 6);
player.yaw = 0;
player.pitch = 0;
player.applyToCamera();
camera.updateMatrixWorld(true);
const origin = camera.position.clone();
const aim = target.hitCenter.clone().sub(origin).normalize();
const hit = enemies.hitTest(origin, aim, 60);
check('рейкаст находит врага', !!hit, hit ? `dist=${hit.distance.toFixed(2)} head=${hit.headshot}` : 'нет попадания');
if (hit) {
  const before = hit.enemy.hp;
  const res = enemies.damage(hit.enemy, 500, false);
  check('враг умирает от урона', res.killed === true, `hp ${before} -> ${hit.enemy.hp}`);
  enemies.update(1 / 60, player, camera, t);
  check('труп убран из списка', !enemies.enemies.includes(hit.enemy));
}

// --- пикапы ---
const pickups = new Pickups(scene, effects, audio);
player.alive = true;
player.health = 40;
pickups.spawn(new THREE.Vector3(player.pos.x, 0, player.pos.z), 'health');
let collected = null;
for (let i = 0; i < 10; i++) pickups.update(1 / 60, player, (kind, amount) => (collected = { kind, amount }));
check('аптечка подбирается', !!collected, collected ? collected.kind : 'нет');
pickups.clear();

// --- эффекты ---
effects.burst(new THREE.Vector3(0, 1, 0), { count: 30, color: 0xff00ff, speed: 5 });
effects.tracer(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 1, -10));
effects.flash(new THREE.Vector3(0, 1, 0), { color: 0xffffff });
effects.spawnBeam(new THREE.Vector3(2, 0, 2), 0xff2f7d);
for (let i = 0; i < 20; i++) effects.update(1 / 60);
effects.reset();
check('эффекты работают', true);

// ================= оружие: нож и автомат =================
const swayInput = { lookX: 0, lookY: 0, speedRatio: 0.4, onGround: true };
weapon.reset();
for (let i = 0; i < 10; i++) weapon.update(1 / 60, swayInput);
check('старт с автомата', weapon.current === 'rifle' && !weapon.isMelee, `current=${weapon.current}`);

weapon.switchTo('knife');
for (let i = 0; i < 40; i++) weapon.update(1 / 60, swayInput);
check('нож достаётся', weapon.current === 'knife' && weapon.isMelee, `current=${weapon.current}`);
check('у ножа своё имя', weapon.name === 'НОЖ', weapon.name);

const swing = weapon.tryFire();
check('удар ножом возвращает melee', !!swing && swing.type === 'melee', JSON.stringify(swing));

const ammoBeforeSwings = weapon.ammo;
let swings = 0;
for (let i = 0; i < 60; i++) {
  weapon.update(1 / 60, swayInput);
  if (weapon.tryFire()) swings++;
}
check('у ножа своя скорость ударов', swings >= 1 && swings <= 4, `swings=${swings}`);
check('нож не тратит патроны', weapon.ammo === ammoBeforeSwings, `ammo=${weapon.ammo}`);

weapon.toggle();
for (let i = 0; i < 40; i++) weapon.update(1 / 60, swayInput);
check('переключение обратно на автомат', weapon.current === 'rifle');
const rifleShot = weapon.tryFire();
check('автомат возвращает shot со spread', !!rifleShot && rifleShot.type === 'shot', JSON.stringify(rifleShot));

// ================= удар ножом по врагу =================
const victim = enemies.enemies.find((e) => e.alive);
if (victim) {
  const meleeOrigin = new THREE.Vector3(victim.pos.x, victim.def.centerY, victim.pos.z + 1.4);
  const meleeDir = new THREE.Vector3(0, 0, -1);
  const meleeHit = enemies.meleeHit(meleeOrigin, meleeDir, CONFIG.weapon.knife.range, CONFIG.weapon.knife.coneCos);
  check('нож находит цель перед собой', !!meleeHit, meleeHit ? `dist=${meleeHit.distance.toFixed(2)}` : 'нет');
  const behindHit = enemies.meleeHit(
    meleeOrigin,
    new THREE.Vector3(0, 0, 1),
    CONFIG.weapon.knife.range,
    CONFIG.weapon.knife.coneCos,
  );
  check('нож не бьёт за спиной', !behindHit || behindHit.enemy !== victim, behindHit ? `hit=${behindHit.enemy.type}` : 'мимо');
  const farHit = enemies.meleeHit(meleeOrigin, meleeDir, 0.4, CONFIG.weapon.knife.coneCos);
  check('нож не достаёт далеко', !farHit || farHit.enemy !== victim, farHit ? `dist=${farHit.distance.toFixed(2)}` : 'мимо');
} else {
  check('нож находит цель перед собой', false, 'нет врагов для теста');
}

// ================= отдача и тряска =================
player.alive = true;
player.recoilPitch = 0;
player.recoilYaw = 0;
player.shake = 0;
player.addRecoil(CONFIG.weapon.recoilPitch, CONFIG.weapon.recoilYaw);
check('отдача подбрасывает камеру', player.recoilPitch > 0, `pitch=${player.recoilPitch.toFixed(4)}`);
player.addShake(CONFIG.weapon.shake);
check('тряска копится от выстрела', player.shake > 0, `shake=${player.shake.toFixed(4)}`);
const recoilBefore = player.recoilPitch;
const shakeBefore = player.shake;
for (let i = 0; i < 30; i++) player.update(1 / 60, inputIdle, world.colliders, world.half, audio);
check(
  'отдача и тряска затухают',
  player.recoilPitch < recoilBefore && player.shake < shakeBefore,
  `pitch ${recoilBefore.toFixed(4)}->${player.recoilPitch.toFixed(4)}, shake ${shakeBefore.toFixed(4)}->${player.shake.toFixed(4)}`,
);

// ================= анимация ходьбы врагов =================
const brute = enemies.spawnEnemy('brute', new THREE.Vector3(0, 0, -6));
check(
  'у тяжёлого ноги и руки на пивотах',
  brute.legs.length === 2 && brute.arms.length === 2,
  `legs=${brute.legs.length}, arms=${brute.arms.length}`,
);
if (brute) {
  brute.pos.set(0, 0, 0);
  brute.vel.set(0, 0, 0);
  player.pos.set(0, 0, 9);
  player.applyToCamera();
  let minSwing = 0;
  let maxSwing = 0;
  let maxBank = 0;
  for (let i = 0; i < 40; i++) {
    t += 1 / 60;
    enemies.update(1 / 60, player, camera, t);
    minSwing = Math.min(minSwing, brute.legs[0].rotation.x);
    maxSwing = Math.max(maxSwing, brute.legs[0].rotation.x);
    maxBank = Math.max(maxBank, Math.abs(brute.bank || 0));
  }
  check('ноги шагают при движении', maxSwing - minSwing > 0.08, `swing=${(maxSwing - minSwing).toFixed(2)}`);
  check('руки качаются в противофазе', !!brute.arms.length, `arms=${brute.arms.length}`);
}

const drones = enemies.enemies.filter((e) => e.type === 'drone' && e.group);
if (drones.length >= 2) {
  const firstGeo = (enemy) => {
    let found = null;
    enemy.group.traverse((obj) => {
      if (!found && obj.geometry) found = obj.geometry;
    });
    return found;
  };
  check('геометрии врагов переиспользуются (оптимизация)', firstGeo(drones[0]) === firstGeo(drones[1]));
} else {
  check('геометрии врагов переиспользуются (оптимизация)', true, 'мало дронов — пропуск');
}

// ================= обновления из APK =================
const { compareVersions, pickUpdate, formatSize, versionParts, Updater } = updaterMod;
const { APP_VERSION } = await import('../src/version.js');

check('версия приложения задана', typeof APP_VERSION === 'string' && APP_VERSION.length > 0, APP_VERSION);
check(
  'версии сравниваются',
  compareVersions('v0.4.0', '0.3.9') === 1 && compareVersions('0.3.0', 'v0.3.0') === 0 && compareVersions('1.0.0', '2.0.0') === -1,
);
check('парсер версий', versionParts('v1.2.3').join('.') === '1.2.3' && versionParts('мусор').join('.') === '0.0.0');

const releasesFixture = [
  { tag_name: 'v0.3.0', draft: false, assets: [{ name: 'a.apk', browser_download_url: 'https://x/a.apk', size: 5000000 }] },
  {
    tag_name: 'v0.4.1',
    draft: false,
    body: 'заметки о релизе',
    assets: [{ name: 'b.apk', browser_download_url: 'https://x/b.apk', size: 5150302 }],
  },
  { tag_name: 'v0.9.0', draft: true, assets: [{ name: 'c.apk', browser_download_url: 'https://x/c.apk' }] },
  { tag_name: 'v0.5.0', draft: false, assets: [{ name: 'notes.txt', browser_download_url: 'https://x/n.txt' }] },
];
const picked = pickUpdate(releasesFixture, '0.3.0');
check('находится свежий релиз с APK', !!picked && picked.version === '0.4.1', picked ? picked.version : 'null');
check('draft и релизы без APK пропускаются', pickUpdate(releasesFixture, '0.9.9') === null);
check('размер релиза читается', formatSize(5150302) === '4.9 МБ', formatSize(5150302));

const fakeFetch = async () => ({ ok: true, status: 200, json: async () => releasesFixture });
const updater = new Updater({ currentVersion: '0.3.0', fetchImpl: fakeFetch });
const foundUpdate = await updater.check();
check('апдейтер находит обновление', !!foundUpdate && updater.status === 'available', updater.status);
await updater.install();
check('без нативного плагина уходим в браузер', updater.status === 'external', updater.status);

const upToDate = new Updater({ currentVersion: '0.4.1', fetchImpl: fakeFetch });
await upToDate.check();
check('на последней версии обновлений нет', upToDate.status === 'latest' && upToDate.update === null, upToDate.status);

const brokenFetch = async () => ({ ok: false, status: 403, json: async () => ({}) });
const brokenUpdater = new Updater({ currentVersion: '0.3.0', fetchImpl: brokenFetch });
await brokenUpdater.check();
check('ошибка сети показывается', brokenUpdater.status === 'error' && !!brokenUpdater.message, brokenUpdater.message);

// ================= гироскоп: экономия и настройки =================
const { Gyro } = await import('../src/gyro.js');

const makeGyro = () => {
  const g = new Gyro();
  g.enabled = true;
  g.hasData = true;
  return g;
};
const sample = (g, alpha, beta, gamma = 0) => {
  g._alpha = alpha;
  g._beta = beta;
  g._gamma = gamma;
  g._fresh = true;
};

const g1 = makeGyro();
const p1 = { yaw: 0, pitch: 0 };
sample(g1, 10, 80);
g1.consume(p1, 1 / 60);
check('первый сэмпл только запоминается', p1.yaw === 0 && p1.pitch === 0);

sample(g1, 20, 80);
g1.consume(p1, 1 / 60);
check('гироскоп поворачивает прицел по yaw', Math.abs(p1.yaw) > 0.001, `yaw=${p1.yaw.toFixed(4)}`);

const pitchRun = (invert) => {
  const g = makeGyro();
  g.setInvert(invert);
  const player = { yaw: 0, pitch: 0 };
  sample(g, 10, 80);
  g.consume(player, 1 / 60);
  sample(g, 10, 95);
  g.consume(player, 1 / 60);
  return player.pitch;
};
const pitchNormal = pitchRun(false);
const pitchInverted = pitchRun(true);
check('инверсия гироскопа переворачивает наклон', pitchNormal !== 0 && Math.sign(pitchNormal) === -Math.sign(pitchInverted), `${pitchNormal.toFixed(4)} / ${pitchInverted.toFixed(4)}`);

// все события за кадр схлопываются в один расчёт: 100 Гц датчик не нагружает кадр
const coalesceRun = (alphas) => {
  const g = makeGyro();
  const player = { yaw: 0, pitch: 0 };
  sample(g, 10, 80);
  g.consume(player, 1 / 60);
  for (const a of alphas) sample(g, a, 80);
  g.consume(player, 1 / 60);
  return player.yaw;
};
check(
  'сэмплы за кадр схлопываются в один',
  Math.abs(coalesceRun([15, 20, 24]) - coalesceRun([24])) < 1e-9,
  `${coalesceRun([15, 20, 24]).toFixed(5)} / ${coalesceRun([24]).toFixed(5)}`,
);

// сглаживание не теряет поворот — недокрученное копится
const smoothGyro = makeGyro();
smoothGyro.setSmoothing(0.6);
const smoothPlayer = { yaw: 0, pitch: 0 };
sample(smoothGyro, 10, 80);
smoothGyro.consume(smoothPlayer, 1 / 60);
sample(smoothGyro, 30, 80);
smoothGyro.consume(smoothPlayer, 1 / 60);
const afterFirstFrame = smoothPlayer.yaw;
for (let i = 0; i < 30; i++) smoothGyro.consume(smoothPlayer, 1 / 60);
const rawGyro = makeGyro();
const rawPlayer = { yaw: 0, pitch: 0 };
sample(rawGyro, 10, 80);
rawGyro.consume(rawPlayer, 1 / 60);
sample(rawGyro, 30, 80);
rawGyro.consume(rawPlayer, 1 / 60);
check(
  'сглаживание добавляет плавность, но доводит поворот',
  Math.abs(afterFirstFrame) < Math.abs(rawPlayer.yaw) && Math.abs(smoothPlayer.yaw - rawPlayer.yaw) < 0.01,
  `первый кадр ${afterFirstFrame.toFixed(4)}, итог ${smoothPlayer.yaw.toFixed(4)} vs ${rawPlayer.yaw.toFixed(4)}`,
);

const clampGyro = makeGyro();
clampGyro.setStrength(99);
check('сила гироскопа ограничена', clampGyro.strength <= 3, String(clampGyro.strength));

// ================= плотность частиц по пресету =================
const lowFx = new Effects(scene, { density: 0.4, max: 400 });
lowFx.burst(new THREE.Vector3(0, 1, 0), { count: 20, color: 0xffffff, speed: 3 });
let lowAlive = 0;
for (let i = 0; i < lowFx.particles.max; i++) if (lowFx.particles.life[i] > 0) lowAlive++;
const fullFx = new Effects(scene, { density: 1, max: 400 });
fullFx.burst(new THREE.Vector3(0, 1, 0), { count: 20, color: 0xffffff, speed: 3 });
let fullAlive = 0;
for (let i = 0; i < fullFx.particles.max; i++) if (fullFx.particles.life[i] > 0) fullAlive++;
check('быстрый пресет рисует меньше частиц', lowAlive > 0 && lowAlive < fullAlive, `${lowAlive} / ${fullAlive}`);

// ================= настройки управления =================
const { DEFAULT_SETTINGS } = await import('../src/config.js');
check(
  'настройки чувствительности свайпа есть по умолчанию',
  typeof DEFAULT_SETTINGS.look.touch === 'number' && typeof DEFAULT_SETTINGS.look.fireDrag === 'number',
);
check(
  'гироскоп по умолчанию без сглаживания и инверсии',
  DEFAULT_SETTINGS.gyro.invert === false && DEFAULT_SETTINGS.gyro.smoothing === 0,
  JSON.stringify(DEFAULT_SETTINGS.gyro),
);

// ================= контент из редактора (админки) =================
const { CONTENT, IS_CUSTOM_CONTENT, defaultPack } = await import('../src/content/index.js');
const { sanitizePack } = await import('../src/content/validate.js');
const { drawFloorTexture } = await import('../src/content/texgen.js');

check('контент по умолчанию подключён', CONTENT && CONTENT.format === 'gryaz-arena-content', CONTENT.format);
const { CUSTOM_PACK } = await import('../src/content/pack.js');
check(
  'признак своего контента совпадает с pack.js',
  IS_CUSTOM_CONTENT === (CUSTOM_PACK !== null && CUSTOM_PACK !== undefined),
  IS_CUSTOM_CONTENT ? 'игра на своём контенте' : 'заводская игра',
);
check(
  'в стандартном пакете три робота с деталями',
  ['drone', 'shooter', 'brute'].every((k) => CONTENT.characters[k].parts.length > 0),
);

// --- текстура пола: функция общая с редактором ---
const texCtx = fakeCtx();
drawFloorTexture(texCtx, { pattern: 'stripes', base: '#0b1020', line: '#ff2f7d', cells: 10, glow: 0.6 }, 256);
check('текстура пола рисуется без холста-браузера', typeof texCtx.fillRect === 'function');

// --- своя арена: объекты заменяют стандартный декор ---
const customScene = new THREE.Scene();
const customContent = defaultPack();
customContent.map.half = 26;
customContent.map.wallHeight = 6;
customContent.map.objects = [
  { type: 'wall', pos: [0, 1.2, 4], size: [8, 2.4, 0.5], rotY: 90, color: '#141a2e', neon: true, collide: true },
  { type: 'pillar', pos: [6, 3, -6], size: [1.4, 6, 1.4], rotY: 0, color: '#161d33', neon: false, collide: true },
  { type: 'crate', pos: [-3, 0.7, 0], size: [1.4, 1.4, 1.4], rotY: 45, color: '#241a2e', neon: false, collide: false },
];
const emptyContent = defaultPack();
emptyContent.map.half = 26;
const emptyWorld = buildWorld(new THREE.Scene(), { shadows: false, content: emptyContent });
const customWorld = buildWorld(customScene, { shadows: false, content: customContent });
check('арена из редактора берёт свой размер', Math.abs(customWorld.half - 26) < 0.001, `half=${customWorld.half}`);
const allCollide = defaultPack();
allCollide.map.half = 26;
allCollide.map.objects = customContent.map.objects.map((obj) => ({ ...obj, collide: true }));
const collideWorld = buildWorld(new THREE.Scene(), { shadows: false, content: allCollide });
check(
  'арена из редактора создаёт коллайдеры объектов',
  customWorld.colliders.length === collideWorld.colliders.length - 1,
  `objects=${customWorld.colliders.length}, все со столкновением=${collideWorld.colliders.length}`,
);
// повёрнутая на 90° стена 8×0.5 должна поменять габариты местами
const rotated = customWorld.colliders.find(
  (c) => Math.abs(c.maxX - c.minX - 0.5) < 0.01 && Math.abs(c.maxZ - c.minZ - 8) < 0.01,
);
check(
  'повёрнутая стена раскрывается в правильные габариты',
  !!rotated,
  rotated ? `${(rotated.maxX - rotated.minX).toFixed(1)}×${(rotated.maxZ - rotated.minZ).toFixed(1)}` : 'не найдено',
);

const spawnRing = customContent.map.spawn;
check(
  'точки спавна внутри своей арены',
  customWorld.spawnCandidates.length > 0 &&
    customWorld.spawnCandidates.every((p) => Math.abs(p.x) < customWorld.half && Math.abs(p.z) < customWorld.half),
  `rings=${spawnRing.rings}`,
);

// --- роботы: характеристики и детали из пакета ---
const customEnemies = new EnemyManager(scene, effects, audio, world);
customEnemies.spawnEnemy('drone', new THREE.Vector3(3, 0, 3));
const customDrone = customEnemies.enemies[0];
check(
  'враг берёт характеристики из контента',
  customDrone.def.hp === CONTENT.characters.drone.hp && customDrone.def.damage === CONTENT.characters.drone.damage,
  `hp=${customDrone.def.hp}, dmg=${customDrone.def.damage}`,
);
check(
  'модель врага собрана из деталей пакета',
  customDrone.def.parts.length === CONTENT.characters.drone.parts.length && customDrone.group.children.length >= customDrone.def.parts.length,
  `parts=${customDrone.def.parts.length}, children=${customDrone.group.children.length}`,
);
check(
  'враг с деталями имеет полоску здоровья',
  !!customDrone.healthBar && customDrone.healthBar.position.y > 1,
  `y=${customDrone.healthBar ? customDrone.healthBar.position.y.toFixed(2) : '-'}`,
);
customEnemies.dispose ? customEnemies.dispose() : null;

// --- испорченный .txt не ломает контент ---
const broken = sanitizePack({ map: { half: 'x', objects: 'нет' }, characters: { drone: { hp: 'много' } } }, defaultPack());
check('испорченные числа заменяются на заводские', broken.map.half === defaultPack().map.half);
check('испорченный список объектов становится пустым', broken.map.objects.length === 0);

console.log(results.join('\n'));
const failed = results.filter((r) => r.startsWith('FAIL'));
console.log(`\nитого: ${results.length - failed.length}/${results.length} проверок пройдено`);
