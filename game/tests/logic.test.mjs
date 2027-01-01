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
const { Weapon } = await import('../src/weapon.js');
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
check('мир собран: меши для рейкаста', world.targets.length > 15, `targets=${world.targets.length}`);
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
};

const player = new Player(camera);
const weapon = new Weapon(camera, audio);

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

console.log(results.join('\n'));
const failed = results.filter((r) => r.startsWith('FAIL'));
console.log(`\nитого: ${results.length - failed.length}/${results.length} проверок пройдено`);
