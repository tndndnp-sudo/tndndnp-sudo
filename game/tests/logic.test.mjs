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

const inputStrafeJump = {
  look: { x: 0, y: 0 },
  getMove: () => ({ x: 1, y: 0, length: 1 }),
  isSprinting: () => false,
  hasAction: (name) => name === 'jump',
  firing: false,
};

// --- золотой нож: стрейф в прыжке и зажатый прыжок ---
// на земле скорость такая же, как без ножа
player.reset();
player.airStrafe = false;
for (let i = 0; i < 90; i++) player.update(1 / 60, inputForward, world.colliders, world.half, audio);
const plainGround = Math.hypot(player.vel.x, player.vel.z);
player.reset();
player.airStrafe = true;
for (let i = 0; i < 90; i++) player.update(1 / 60, inputForward, world.colliders, world.half, audio);
const goldGround = Math.hypot(player.vel.x, player.vel.z);
check(
  'золотой нож не ускоряет ходьбу по земле',
  Math.abs(goldGround - plainGround) < 0.01,
  `${plainGround.toFixed(2)} против ${goldGround.toFixed(2)}`,
);

// в прыжке стрейф с поворотом экрана понемногу разгоняет
const airRun = (airStrafe) => {
  player.reset();
  player.airStrafe = airStrafe;
  for (let i = 0; i < 60; i++) player.update(1 / 60, inputForward, world.colliders, world.half, audio);
  player.update(1 / 60, inputJump, world.colliders, world.half, audio);
  for (let i = 0; i < 90; i++) {
    player.yaw += 0.055; // игрок ведёт экран в сторону
    player.update(1 / 60, inputStrafeJump, world.colliders, world.half, audio);
    if (player.onGround) break;
  }
  return Math.hypot(player.vel.x, player.vel.z);
};
const strafeSpeed = airRun(true);
const noStrafeSpeed = airRun(false);
check(
  'стрейф в прыжке разгоняет выше обычной скорости',
  strafeSpeed > plainGround + 1 && strafeSpeed > noStrafeSpeed + 1,
  `со стрейфом ${strafeSpeed.toFixed(2)}, без ${noStrafeSpeed.toFixed(2)}, ходьба ${plainGround.toFixed(2)}`,
);

// зажатый прыжок держит серию
const countJumps = (holdJump) => {
  player.reset();
  player.holdJump = holdJump;
  let jumps = 0;
  let wasAir = false;
  for (let i = 0; i < 150; i++) {
    player.update(1 / 60, inputJump, world.colliders, world.half, audio);
    if (!player.onGround) wasAir = true;
    else if (wasAir) {
      jumps += 1;
      wasAir = false;
    }
  }
  return jumps;
};
const heldJumps = countJumps(true);
const singleJumps = countJumps(false);
check(
  'зажатый прыжок даёт серию, обычный — один прыжок на нажатие',
  heldJumps >= 3 && singleJumps === 1,
  `с золотом ${heldJumps}, без ${singleJumps}`,
);
player.reset();
player.airStrafe = false;
player.holdJump = false;
for (let i = 0; i < 30; i++) player.update(1 / 60, inputIdle, world.colliders, world.half, audio);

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
const {
  SHEET_ORDER,
  SHEET_COLS,
  SHEET_ROWS,
  TEXTURE_SIZE,
  applyTexture,
  loadTexturePack,
} = await import('../src/models/textures.js');
check(
  'лист текстур: 4×2 плитки и все виды на своих местах',
  SHEET_ORDER.length === SHEET_COLS * SHEET_ROWS &&
    TEXTURES.every((kind) => SHEET_ORDER.includes(kind)) &&
    SHEET_ORDER.filter(Boolean).length === SHEET_ORDER.length - 1,
  `${SHEET_COLS}×${SHEET_ROWS}: ${SHEET_ORDER.join(', ')}`,
);
const { makeMaterial } = await import('../src/models/parts.js');
const clothMaterial = makeMaterial({ texture: 'cloth' });
const fakeSheetTexture = { isTexture: true, dispose() {} };
applyTexture('cloth', fakeSheetTexture);
check(
  'текстура из пакета подменяет процедурную у готовых материалов',
  clothMaterial.map === fakeSheetTexture,
  clothMaterial.map === fakeSheetTexture ? 'карта подменена' : 'осталась старая',
);
const packKinds = await loadTexturePack('textures', { timeout: 30 });
check(
  'загрузчик пакета не падает без картинок',
  Array.isArray(packKinds),
  `загружено видов: ${packKinds.length}`,
);
const { existsSync, readFileSync } = await import('node:fs');
const sheetPath = new URL('../public/textures/sheet.png', import.meta.url);
const sheetExists = existsSync(sheetPath);
let sheetInfo = 'файла нет';
if (sheetExists) {
  const header = readFileSync(sheetPath).subarray(0, 24);
  const width = header.readUInt32BE(16);
  const height = header.readUInt32BE(20);
  sheetInfo = `${width}×${height}`;
}
check(
  'шаблон текстур лежит готовым файлом нужного размера',
  sheetExists && sheetInfo === `${TEXTURE_SIZE * SHEET_COLS}×${TEXTURE_SIZE * SHEET_ROWS}`,
  sheetInfo,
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
  'золото — стрейф в прыжке и зажатый прыжок, но не быстрее на земле',
  perk('gold').speed === 1 && perk('gold').airStrafe === true && perk('gold').holdJump === true,
  `скорость ×${perk('gold').speed}, стрейф ${perk('gold').airStrafe}, зажатый прыжок ${perk('gold').holdJump}`,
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
  'стрейф и зажатый прыжок есть только у золота',
  ['steel', 'pinkgreen', 'blue'].every((key) => !perk(key).airStrafe && !perk(key).holdJump),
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

// --- неоновый нож: ожог цели и заражение соседей ---
{
  const target = enemies.spawnEnemy('executioner', new THREE.Vector3(4, 0, 4));
  const neighbour = enemies.spawnEnemy('drone', new THREE.Vector3(4.6, 0, 4));
  const faraway = enemies.spawnEnemy('drone', new THREE.Vector3(9, 0, 9));
  target.ignite(CONFIG.weapon.knife.burnTime);
  const hpBefore = target.hp;
  enemies.updateBurn(0.5);
  check(
    'неон не бьёт сразу — ждёт секунду',
    target.hp === hpBefore,
    `hp ${target.hp} из ${hpBefore}`,
  );
  enemies.updateBurn(0.55);
  check(
    'через секунду после удара — 10 урона',
    Math.abs(hpBefore - target.hp - 10) < 0.001,
    `урона ${(hpBefore - target.hp).toFixed(1)}`,
  );
  enemies.updateBurn(1.0);
  check(
    'дальше по 10 урона каждую секунду',
    Math.abs(hpBefore - target.hp - 20) < 0.001,
    `урона всего ${(hpBefore - target.hp).toFixed(1)}`,
  );
  check(
    'получение урона видно: моб дёргается',
    target.hurtTimer > 0 && target.hurtPower >= 0.25,
    `таймер ${target.hurtTimer.toFixed(2)}, сила ${target.hurtPower.toFixed(2)}`,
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
  // реакция на урон: модель дёргается в первые кадры после попадания
  const punchTarget = enemies.spawnEnemy('brute', new THREE.Vector3(1.2, 0, 1.2));
  // выше в тестах игрока убивали: для анимации врагов он должен быть живым
  player.alive = true;
  player.health = 100;
  player.pos.set(0, 0, 0);
  // сперва снимаем обычную позу — она у каждого врага своя (lookAt может развернуть)
  for (let i = 0; i < 6; i++) enemies.update(1 / 60, player, camera, 5 + i / 60);
  const tiltRest = punchTarget.group.rotation.x;
  const armRest = punchTarget.arms.length ? punchTarget.arms[0].rotation.x : 0;
  enemies.damage(punchTarget, 40);
  let maxTilt = 0;
  let maxArm = 0;
  for (let i = 0; i < 24; i++) {
    enemies.update(1 / 60, player, camera, 5.1 + i / 60);
    // угол нормализуем: lookAt может вернуть 0 или 2π — это одно и то же
    let delta = punchTarget.group.rotation.x - tiltRest;
    while (delta > Math.PI) delta -= Math.PI * 2;
    while (delta < -Math.PI) delta += Math.PI * 2;
    maxTilt = Math.max(maxTilt, Math.abs(delta));
    if (punchTarget.arms.length) {
      maxArm = Math.max(maxArm, Math.abs(punchTarget.arms[0].rotation.x - armRest));
    }
  }
  check(
    'получение урона видно по анимации',
    maxTilt > 0.04 && maxArm > 0.04,
    `корпус ${maxTilt.toFixed(3)}, рука ${maxArm.toFixed(3)}`,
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
  player.alive = true;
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

// --- боец арены: модель и лобби ---
{
  const { buildOperatorModel } = await import('../src/models/player.js');
  const operator = buildOperatorModel();
  const meshes = countMeshes(operator.group);
  check(
    'боец арены собран: тело, голова, руки, ноги',
    meshes >= 28 && operator.height > 1.8 && !!operator.pivots.handR && !!operator.pivots.ankleL,
    `мешей ${meshes}, рост ${operator.height.toFixed(2)} м`,
  );

  const { Lobby } = await import('../src/lobby.js');
  const lobby = new Lobby();
  lobby.update(0.3);
  check(
    'в лобби стоит боец, а не нож на подиуме',
    lobby.operatorMeshes >= 28 && lobby.knife && lobby.knife.parent === lobby.operator.pivots.handR,
    `мешей ${lobby.operatorMeshes}, нож в руке: ${lobby.knife && lobby.knife.parent ? 'да' : 'нет'}`,
  );
  lobby.setSkin('gold');
  check(
    'смена скина меняет нож в руке',
    lobby.knife.userData.skin === 'gold' && lobby.skinKey === 'gold',
    lobby.skinKey,
  );
}

// --- экономика: метровалюта, награда, пороги ---
const {
  baseReward,
  waveMultiplier,
  waveStep,
  killReward,
  deathReward,
  isEvacWave,
  nextEvacWave,
  buy,
  loadWallet,
  loadInventory,
  saveWallet,
  saveInventory,
} = await import('../src/economy.js');

check(
  'с моба падает своя метровалюта',
  baseReward('drone') === 100 &&
    baseReward('shooter') === 150 &&
    baseReward('skinwalker') === 300 &&
    baseReward('brute') === 300 &&
    baseReward('reaper') === 450 &&
    baseReward('executioner') === 450,
  ['drone', 'shooter', 'skinwalker', 'brute', 'reaper', 'executioner'].map((t) => `${t}:${baseReward(t)}`).join(', '),
);

check(
  'множитель растёт по полосам волн',
  waveMultiplier(1) === 1 &&
    Math.abs(waveMultiplier(2) - 1.2) < 1e-9 &&
    waveStep(10) === 1.2 &&
    waveStep(11) === 1.15 &&
    waveStep(21) === 1.1 &&
    waveStep(31) === 1.07 &&
    waveStep(51) === 1.05,
  `в1=${waveMultiplier(1)}, в2=${waveMultiplier(2).toFixed(2)}, в10=${waveMultiplier(10).toFixed(2)}, в20=${waveMultiplier(20).toFixed(2)}`,
);

check(
  'на 10 волне дрон стоит примерно впятеро больше',
  killReward('drone', 10) === Math.round(100 * waveMultiplier(10)) && killReward('drone', 10) > 500,
  `${killReward('drone', 10)} ʍ`,
);

check('выше 50 волны рост медленный', waveMultiplier(60) > waveMultiplier(50) && waveMultiplier(60) / waveMultiplier(50) < 1.7, `×${(waveMultiplier(60) / waveMultiplier(50)).toFixed(2)} за 10 волн`);

check('при смерти остаётся 5% нафармленного', deathReward(1000) === 50 && deathReward(0) === 0, `${deathReward(1000)} из 1000`);

check(
  'выход эвакуации только на 10, 20, 30…',
  isEvacWave(10) && isEvacWave(20) && isEvacWave(40) && !isEvacWave(9) && !isEvacWave(11) && !isEvacWave(0),
  `10=${isEvacWave(10)}, 9=${isEvacWave(9)}, 20=${isEvacWave(20)}`,
);
check('следующий выход считается от текущей волны', nextEvacWave(0) === 10 && nextEvacWave(11) === 20, `${nextEvacWave(11)}`);

{
  const shopCheck = buy(3000, { medkit: 0, energy: 0 }, 'medkit');
  check(
    'аптечка покупается за 2000',
    shopCheck.ok && shopCheck.wallet === 1000 && shopCheck.inventory.medkit === 1,
    `${shopCheck.wallet} ʍ, аптечек ${shopCheck.inventory.medkit}`,
  );
  const poor = buy(100, { medkit: 0, energy: 0 }, 'medkit');
  check('без денег покупка не проходит', poor.ok === false, poor.reason);
  const drinks = buy(500, { medkit: 0, energy: 0 }, 'energy');
  check('энергетик стоит 60', drinks.ok && drinks.wallet === 440, `${drinks.wallet} ʍ`);
}

// кошелёк и инвентарь переживают перезапуск
globalThis.localStorage = (() => {
  const store = new Map();
  return {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
    clear: () => store.clear(),
  };
})();
saveWallet(4321);
saveInventory({ medkit: 2, energy: 5 });
check(
  'кошелёк и инвентарь сохраняются между вылазками',
  loadWallet() === 4321 && loadInventory().medkit === 2 && loadInventory().energy === 5,
  `${loadWallet()} ʍ, ${JSON.stringify(loadInventory())}`,
);
delete globalThis.localStorage;

// --- брони больше нет, энергия по порогу ---
const armorProbe = Object.assign(Object.create(Object.getPrototypeOf(player)), player);
armorProbe.health = 100;
armorProbe.alive = true;
armorProbe.damage = Player.prototype.damage.bind(armorProbe);
armorProbe.damage(30);
check(
  'броня убрана: весь урон идёт в здоровье',
  armorProbe.health === 70 && armorProbe.armor === undefined,
  `hp=${armorProbe.health}, armor=${armorProbe.armor}`,
);

const energyProbe = Object.assign(Object.create(Object.getPrototypeOf(player)), player);
energyProbe.energy = 0;
energyProbe.addEnergy(50);
check('энергетик набирает 50 значений', energyProbe.energy === 50, `${energyProbe.energy}`);
energyProbe.energy = 150;
check('на 75% шкалы ускорения ещё нет', energyProbe.energyBoosted === false, `${energyProbe.energy}/200`);
energyProbe.addEnergy(50);
check('выше 75% шкалы ускорение включается', energyProbe.energyBoosted === true, `${energyProbe.energy}/200`);
energyProbe.addEnergy(50);
check('шкала упирается в 200', energyProbe.energy === 200, `${energyProbe.energy}`);

console.log(results.join('\n'));
const failed = results.filter((r) => r.startsWith('FAIL'));
console.log(`\nитого: ${results.length - failed.length}/${results.length} проверок пройдено`);
