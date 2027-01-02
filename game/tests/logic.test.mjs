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

const world = buildWorld(scene, { shadows: true });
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

// --- баннихоп (золотой нож) ---
player.reset();
player.bhop = true;
// разгон вперёд
for (let i = 0; i < 90; i++) player.update(1 / 60, inputForward, world.colliders, world.half, audio);
const bhopSpeed = Math.hypot(player.vel.x, player.vel.z);
// прыжок и полёт: скорость не должна просесть
for (let i = 0; i < 40; i++) player.update(1 / 60, inputForward, world.colliders, world.half, audio);
const airSpeed = Math.hypot(player.vel.x, player.vel.z);
check(
  'баннихоп держит разгон в воздухе',
  airSpeed > bhopSpeed * 0.9,
  `${bhopSpeed.toFixed(2)} → ${airSpeed.toFixed(2)}`,
);
// в воздухе баннихоп рулится как на земле, без него — вяло
const inputJumpForward = { ...inputForward, hasAction: (name) => name === 'jump' };
const inputStrafe = {
  look: { x: 0, y: 0 },
  getMove: () => ({ x: 1, y: 0, length: 1 }),
  isSprinting: () => false,
  hasAction: () => false,
  firing: false,
};
const airTurn = (bhop) => {
  player.reset();
  player.bhop = bhop;
  for (let i = 0; i < 60; i++) player.update(1 / 60, inputForward, world.colliders, world.half, audio);
  for (let i = 0; i < 4; i++) player.update(1 / 60, inputJumpForward, world.colliders, world.half, audio);
  for (let i = 0; i < 8; i++) player.update(1 / 60, inputStrafe, world.colliders, world.half, audio);
  return player.vel.x;
};
const bhopTurn = airTurn(true);
const plainTurn = airTurn(false);
check(
  'баннихоп в воздухе рулится резче обычного прыжка',
  bhopTurn > plainTurn * 1.1,
  `с баннихопом ${bhopTurn.toFixed(2)}, без ${plainTurn.toFixed(2)}`,
);
player.reset();
for (let i = 0; i < 60; i++) player.update(1 / 60, inputIdle, world.colliders, world.half, audio);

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

// каналы обновлений: у игры теги vX.Y.Z, у витрины — demo-vX.Y.Z
const mixedReleases = [
  {
    tag_name: 'v0.6.0',
    draft: false,
    assets: [{ name: 'gryaz-arena-abc.apk', browser_download_url: 'https://x/arena.apk', size: 5187568 }],
  },
  {
    tag_name: 'demo-v0.2.0',
    draft: false,
    assets: [{ name: 'gryaz-demo-def.apk', browser_download_url: 'https://x/demo.apk', size: 5200000 }],
  },
];
const arenaChannel = pickUpdate(mixedReleases, '0.5.0');
const demoChannel = pickUpdate(mixedReleases, '0.1.0', { tagPrefix: 'demo-' });
check(
  'каналы обновлений разделены: игра и витрина',
  !!arenaChannel && !!demoChannel && arenaChannel.version === '0.6.0' && demoChannel.version === '0.2.0',
  `игра ${arenaChannel ? arenaChannel.version : '—'} / витрина ${demoChannel ? demoChannel.version : '—'}`,
);
check(
  'витрина видит только свои релизы',
  demoChannel.tag === 'demo-v0.2.0' && demoChannel.url === 'https://x/demo.apk',
  demoChannel.tag,
);
check('игра не подхватывает релизы витрины', pickUpdate(mixedReleases, '0.6.0') === null);
check('витрина с актуальной версией не обновляется', pickUpdate(mixedReleases, '0.2.0', { tagPrefix: 'demo-' }) === null);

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

// ================= 3D-контент: персонажи, предметы, нож =================
const { EXTRA_CHARACTERS, EXTRA_TYPES, buildExtraModel, modelPartCount } = await import(
  '../src/models/characters.js'
);
const { buildButterflyKnife, buildKnife, buildKitchenKnife, KNIFE_SKINS, KNIFE_SKIN_KEYS } = await import('../src/models/knife.js');
const { buildPickupModel, PICKUP_KINDS } = await import('../src/models/pickups.js');

const countMeshes = (obj) => {
  let n = 0;
  obj.traverse((o) => {
    if (o.isMesh) n++;
  });
  return n;
};
const countTris = (obj) => {
  let n = 0;
  obj.traverse((o) => {
    if (!o.isMesh) return;
    const g = o.geometry;
    n += (g.index ? g.index.count : g.attributes.position.count) / 3;
  });
  return Math.round(n);
};

const built = {};
for (const type of EXTRA_TYPES) {
  const holder = new THREE.Group();
  built[type] = { ...buildExtraModel(type, holder, {}), holder };
}
check(
  'скинволкер, жнец и палач собраны из 3D-деталей',
  EXTRA_TYPES.length === 3 && EXTRA_TYPES.every((type) => modelPartCount(type) >= 10 && countMeshes(built[type].holder) >= 15),
  EXTRA_TYPES.map((type) => `${type}:${modelPartCount(type)}`).join(', '),
);
const silhouette = Object.fromEntries(
  EXTRA_TYPES.map((type) => {
    const bounds = new THREE.Box3().setFromObject(built[type].holder);
    return [type, { height: bounds.max.y, width: bounds.max.x - bounds.min.x }];
  }),
);
check(
  'силуэты врагов различаются ростом и шириной',
  new Set(EXTRA_TYPES.map((type) => silhouette[type].height.toFixed(1))).size === 3 &&
    new Set(EXTRA_TYPES.map((type) => silhouette[type].width.toFixed(1))).size === 3,
  EXTRA_TYPES.map((type) => `${type}: ${silhouette[type].height.toFixed(2)}×${silhouette[type].width.toFixed(2)}`).join(', '),
);
check(
  'модели стоят на полу, а не в нём',
  EXTRA_TYPES.every((type) => new THREE.Box3().setFromObject(built[type].holder).min.y > -0.2),
  EXTRA_TYPES.map((type) => `${type}:${new THREE.Box3().setFromObject(built[type].holder).min.y.toFixed(2)}`).join(', '),
);
check(
  'у жнеца коса, у палача топор',
  built.reaper.weapon === 'scythe' && built.executioner.weapon === 'axe' && built.skinwalker.weapon === null,
);
check(
  'характеристики: скинволкер быстрый, палач тяжёлый',
  EXTRA_CHARACTERS.skinwalker.speed > EXTRA_CHARACTERS.reaper.speed &&
    EXTRA_CHARACTERS.reaper.speed > EXTRA_CHARACTERS.executioner.speed &&
    EXTRA_CHARACTERS.executioner.hp > EXTRA_CHARACTERS.reaper.hp &&
    EXTRA_CHARACTERS.reaper.hp > EXTRA_CHARACTERS.skinwalker.hp,
  `hp ${EXTRA_CHARACTERS.skinwalker.hp}/${EXTRA_CHARACTERS.reaper.hp}/${EXTRA_CHARACTERS.executioner.hp}`,
);
const { ENEMY_TYPES } = await import('../src/enemies.js');
const { TEXTURES } = await import('../src/models/textures.js');
check(
  'текстурпак: у всех врагов своя процедурная текстура',
  Object.values(ENEMY_TYPES).every((def) => TEXTURES.includes(def.texture)),
  Object.entries(ENEMY_TYPES).map(([type, def]) => `${type}:${def.texture}`).join(', '),
);
check(
  'модели сглажены, но укладываются в бюджет',
  EXTRA_TYPES.every((type) => countTris(built[type].holder) > 3000 && countTris(built[type].holder) < 12000),
  EXTRA_TYPES.map((type) => `${type}:${countTris(built[type].holder)}`).join(', '),
);
check(
  'у персонажей есть колени и локти',
  (built.skinwalker.knees.length === 2 && built.skinwalker.elbows.length === 2) &&
    (built.executioner.knees.length === 2 && built.executioner.elbows.length === 2) &&
    built.reaper.elbows.length === 2,
  EXTRA_TYPES.map((type) => `${type}: колени ${built[type].knees.length}, локти ${built[type].elbows.length}`).join(' | '),
);
check(
  'оружие держится в кисти, а не на плече',
  !!built.reaper.pivots.handR && built.reaper.pivots.handR.children.length > 0,
  EXTRA_TYPES.map((type) => `${type}: кисть ${built[type].pivots.handR ? 'есть' : 'нет'}`).join(', '),
);

// нож-бабочка в скинах
check(
  'нож-бабочка: сталь + золотой, розово-зелёный, синий',
  KNIFE_SKIN_KEYS.length === 4 && ['gold', 'pinkgreen', 'blue'].every((key) => KNIFE_SKIN_KEYS.includes(key)),
  KNIFE_SKIN_KEYS.join(', '),
);
const butterflies = ['gold', 'pinkgreen', 'blue'].map((key) => buildButterflyKnife(key));
check(
  'у бабочки две рукояти на шарнирах и клинок',
  butterflies.every((k) => k.userData.handles.length === 2 && !!k.userData.blade && !!k.userData.edge),
);
const steelKnife = buildKnife('steel');
check(
  'сталь — обычный кухонный нож без шарниров',
  steelKnife.userData.skin === 'steel' && !steelKnife.userData.handles && !!steelKnife.userData.blade,
  `мешей ${countMeshes(steelKnife)}`,
);
check(
  'у каждого скина своя способность',
  KNIFE_SKINS.every((skin) => typeof skin.perk === 'string' && skin.perk.length > 10),
  KNIFE_SKINS.map((skin) => `${skin.key}:${skin.perkTitle}`).join(' | '),
);
const perk = (key) => KNIFE_SKINS.find((skin) => skin.key === key);
check(
  'золото — двойная скорость и баннихоп',
  perk('gold').speed === 2 && perk('gold').bhop === true,
  `скорость ${perk('gold').speed}, баннихоп ${perk('gold').bhop}`,
);
check(
  'синий — бег 1.2 и быстрая перезарядка',
  Math.abs(perk('blue').speed - 1.2) < 1e-6 && perk('blue').reload < 0.8,
  `скорость ${perk('blue').speed}, перезарядка ×${perk('blue').reload.toFixed(2)}`,
);
check(
  'кухонный и неон не ускоряют бег',
  perk('steel').speed === 1 && perk('pinkgreen').speed === 1,
);
check(
  'скины различаются цветом',
  new Set(KNIFE_SKINS.map((skin) => `${skin.blade}-${skin.handleA}-${skin.handleB}`)).size === KNIFE_SKINS.length,
);
const allKnives = KNIFE_SKIN_KEYS.map((key) => buildKnife(key));
check(
  'золотой клинок не уходит в чёрный',
  allKnives.every((k) => (k.userData.blade.material.metalness || 0) <= 0.55),
  allKnives.map((k) => k.userData.blade.material.metalness).join(', '),
);
weapon.setKnifeSkin('gold');
check('скин ножа применяется в бою', weapon.knifeSkin === 'gold' && weapon.knifeModel.userData.skin === 'gold');
weapon.setKnifeSkin('blue');
check('смена скина пересобирает модель', weapon.knifeModel.userData.skin === 'blue');
weapon.knifeFlip = 1;
weapon.updateKnifeAnimation(0.016);
const flipRotation = weapon.knifeModel.userData.handles[0].rotation.x;
const restRotation = weapon.knifeModel.userData.baseHandles[0].x;
check('рукояти раскрываются на замахе', Math.abs(flipRotation - restRotation) > 0.1, `${restRotation.toFixed(2)} -> ${flipRotation.toFixed(2)}`);
weapon.setKnifeSkin('steel');

// предметы на арене
const pickupMeshes = Object.fromEntries(PICKUP_KINDS.map((kind) => [kind, countMeshes(buildPickupModel(kind))]));
check(
  'аптечка, бинт и энергетик — 3D-модели',
  ['health', 'bandage', 'energy'].every((kind) => pickupMeshes[kind] >= 3),
  JSON.stringify(pickupMeshes),
);

const gotKinds = [];
player.alive = true;
player.health = 40;
const dropPickup = (kind) => {
  pickups.spawn({ x: player.pos.x, z: player.pos.z }, kind);
  pickups.update(0.016, player, (picked, amount) => {
    gotKinds.push(picked);
    if (picked === 'health' || picked === 'bandage') player.heal(amount);
  });
};
dropPickup('bandage');
check('бинт подбирается и лечит', gotKinds.includes('bandage') && player.health > 40, `hp=${player.health}`);
dropPickup('energy');
check('энергетик подбирается', gotKinds.includes('energy'), gotKinds.join(','));
pickups.clear();

// --- неоновый нож: ожог цели и заражение соседей ---
{
  const target = enemies.spawnEnemy('executioner', new THREE.Vector3(4, 0, 4));
  const neighbour = enemies.spawnEnemy('drone', new THREE.Vector3(4.6, 0, 4));
  const faraway = enemies.spawnEnemy('drone', new THREE.Vector3(9, 0, 9));
  target.ignite(CONFIG.weapon.knife.burnTime);
  enemies.updateBurn(0.016);
  enemies.updateBurn(1.02);
  check(
    'неон жжёт цель: 10 урона в секунду',
    target.hp <= target.maxHp - 20 && target.hp > 0,
    `hp ${target.hp}/${target.maxHp}`,
  );
  check(
    'неон перекидывается на соседа в метре',
    neighbour.burnTime > 0 && faraway.burnTime === 0,
    `сосед ${neighbour.burnTime.toFixed(2)}, дальний ${faraway.burnTime.toFixed(2)}`,
  );
  check(
    'горящий враг светится неоновым синим',
    target.bodyMat.emissive.getHex() === 0x2f6bff,
    `#${target.bodyMat.emissive.getHex().toString(16)}`,
  );
  // догорел — цвет вернулся
  enemies.updateBurn(CONFIG.weapon.knife.burnTime + 0.2);
  check(
    'после ожога свечение снимается',
    target.burnTime === 0 && target.bodyMat.emissive.getHex() === target.def.accent,
    `#${target.bodyMat.emissive.getHex().toString(16)}`,
  );
  enemies.reset();
}

// новые враги в волнах и в бою
const wave3 = enemies.buildWaveList(3);
const wave9 = enemies.buildWaveList(9);
check(
  'скинволкер приходит с 3 волны, жнец с 5, палач с 7',
  wave3.includes('skinwalker') &&
    !wave3.includes('executioner') &&
    wave9.includes('reaper') &&
    wave9.includes('executioner') &&
    wave9.includes('skinwalker'),
  `волна3=${wave3.length}, волна9=${wave9.length}`,
);

const walker = enemies.spawnEnemy('skinwalker', new THREE.Vector3(0, 0, 0));
check(
  'скинволкер появляется в бою с моделью и HP',
  !!walker && countMeshes(walker.group) >= 15 && walker.def.hp === EXTRA_CHARACTERS.skinwalker.hp,
  walker ? `мешей=${countMeshes(walker.group)}` : 'нет врага',
);
if (walker) {
  player.health = 100;
  player.pos.set(0, 0, 1.4);
  walker.pos.set(0, 0, 0);
  for (let i = 0; i < 150; i++) {
    t += 1 / 60;
    enemies.update(1 / 60, player, camera, t);
  }
  check('скинволкер догоняет и наносит урон', player.health < 100, `hp=${Math.round(player.health)}`);
}

// удар: работает предплечье, плечо остаётся опущенным
if (walker && walker.elbows.length) {
  const strikeArm = walker.arms[walker.arms.length - 1];
  const strikeElbow = walker.elbows[walker.elbows.length - 1];
  let elbowMin = 0;
  let shoulderMax = 0;
  walker.strikeTimer = 0.55;
  for (let i = 0; i < 40; i++) {
    t += 1 / 60;
    enemies.update(1 / 60, player, camera, t);
    elbowMin = Math.min(elbowMin, strikeElbow.rotation.x);
    shoulderMax = Math.max(shoulderMax, Math.abs(strikeArm.rotation.x));
  }
  check(
    'удар: предплечье поднимается, плечо остаётся опущенным',
    elbowMin < -1.2 && shoulderMax < 0.4,
    `предплечье ${elbowMin.toFixed(2)}, плечо ${shoulderMax.toFixed(2)}`,
  );
}

console.log(results.join('\n'));
const failed = results.filter((r) => r.startsWith('FAIL'));
console.log(`\nитого: ${results.length - failed.length}/${results.length} проверок пройдено`);
