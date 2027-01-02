// «Грязь: Витрина» — отдельное приложение для просмотра моделей, анимаций и карты.
// Внутри те же three.js-модели, что и в игре, поэтому здесь видно ровно то,
// что игрок встретит в бою.

import * as THREE from 'three';
import { GROUPS, buildSubject, countMeshes, subjectList } from './subjects.js';
import { Updater } from '../../src/updater.js';
import { loadTexturePack } from '../../src/models/textures.js';

const VERSION = typeof __APP_VERSION__ === 'undefined' ? '0.0.0-dev' : __APP_VERSION__;

// ------------------------------------------------------------------ сцена
const canvas = document.getElementById('view');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x07070c);
scene.fog = new THREE.Fog(0x07070c, 22, 62);

const camera = new THREE.PerspectiveCamera(46, 1, 0.05, 260);

// свет: мягкая заливка, ключевой свет с тенью и неоновый контровой
scene.add(new THREE.HemisphereLight(0x9fb4ff, 0x0a0a12, 0.75));

const keyLight = new THREE.DirectionalLight(0xffffff, 2.2);
keyLight.position.set(3.6, 6.4, 4.4);
keyLight.castShadow = true;
keyLight.shadow.mapSize.set(2048, 2048);
keyLight.shadow.camera.left = -7;
keyLight.shadow.camera.right = 7;
keyLight.shadow.camera.top = 9;
keyLight.shadow.camera.bottom = -3;
keyLight.shadow.camera.near = 0.5;
keyLight.shadow.camera.far = 26;
keyLight.shadow.bias = -0.0004;
keyLight.shadow.normalBias = 0.02;
scene.add(keyLight);
scene.add(keyLight.target);

const fillLight = new THREE.DirectionalLight(0x6f8cff, 0.95);
fillLight.position.set(-5, 3, -3.5);
scene.add(fillLight);

const rimLight = new THREE.PointLight(0x9ffcff, 22, 14, 2);
rimLight.position.set(-2.4, 2.8, -3.4);
scene.add(rimLight);

// цветной свет под текущий объект — подчёркивает акцент модели
const accentLight = new THREE.PointLight(0xffffff, 16, 9, 2);
accentLight.position.set(2.2, 1.6, 1.8);
scene.add(accentLight);

// подиум: тёмный диск с неоновым ободом
const pedestal = new THREE.Group();
const disc = new THREE.Mesh(
  new THREE.CylinderGeometry(2.3, 2.4, 0.12, 48),
  new THREE.MeshStandardMaterial({ color: 0x11151f, roughness: 0.55, metalness: 0.35 }),
);
disc.position.y = -0.06;
disc.receiveShadow = true;
pedestal.add(disc);

const ring = new THREE.Mesh(
  new THREE.TorusGeometry(2.34, 0.015, 8, 64),
  new THREE.MeshBasicMaterial({ color: 0x35f0ff, transparent: true, opacity: 0.75 }),
);
ring.rotation.x = Math.PI / 2;
ring.position.y = 0.01;
pedestal.add(ring);

const grid = new THREE.GridHelper(18, 36, 0x1d3b52, 0x122232);
grid.position.y = -0.12;
pedestal.add(grid);
scene.add(pedestal);

// ------------------------------------------------------------ камера-орбита
const orbit = { theta: 0.42, phi: 0.24, radius: 5.6, target: new THREE.Vector3(0, 1.45, 0) };
const limits = { min: 1, max: 20 };

function applyCamera() {
  const cosPhi = Math.cos(orbit.phi);
  camera.position.set(
    orbit.target.x + Math.sin(orbit.theta) * cosPhi * orbit.radius,
    Math.max(0.15, orbit.target.y + Math.sin(orbit.phi) * orbit.radius),
    orbit.target.z + Math.cos(orbit.theta) * cosPhi * orbit.radius,
  );
  camera.lookAt(orbit.target);
}

function resize() {
  const width = window.innerWidth;
  const height = window.innerHeight;
  renderer.setSize(width, height, false);
  camera.aspect = width / Math.max(1, height);
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
resize();
applyCamera();

// один палец — вращение, два — зум
const pointers = new Map();
let pinchStart = 0;

canvas.addEventListener('pointerdown', (event) => {
  canvas.setPointerCapture(event.pointerId);
  pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
  if (pointers.size === 2) pinchStart = pinchDistance();
});

canvas.addEventListener('pointermove', (event) => {
  const prev = pointers.get(event.pointerId);
  if (!prev) return;
  const dx = event.clientX - prev.x;
  const dy = event.clientY - prev.y;
  prev.x = event.clientX;
  prev.y = event.clientY;

  if (pointers.size === 1) {
    orbit.theta -= dx * 0.0075;
    orbit.phi = Math.min(1.32, Math.max(-0.12, orbit.phi + dy * 0.0055));
  } else if (pointers.size === 2 && pinchStart > 0) {
    const dist = pinchDistance();
    if (dist > 0) orbit.radius = clampRadius(orbit.radius * (pinchStart / dist));
    pinchStart = dist;
  }
});

const endPointer = (event) => {
  pointers.delete(event.pointerId);
  if (pointers.size < 2) pinchStart = 0;
};
canvas.addEventListener('pointerup', endPointer);
canvas.addEventListener('pointercancel', endPointer);
canvas.addEventListener('pointerleave', endPointer);

canvas.addEventListener(
  'wheel',
  (event) => {
    event.preventDefault();
    orbit.radius = clampRadius(orbit.radius * (1 + event.deltaY * 0.0011));
  },
  { passive: false },
);

function pinchDistance() {
  const list = Array.from(pointers.values());
  if (list.length < 2) return 0;
  return Math.hypot(list[0].x - list[1].x, list[0].y - list[1].y);
}

function clampRadius(value) {
  return Math.min(limits.max, Math.max(limits.min, value));
}

// --------------------------------------------------------------- состояние
const state = {
  mode: 'idle',
  speed: 1,
  flash: 0,
  rotate: true,
  time: 0,
};

let current = null; // { id, view }

// ------------------------------------------------------------------ каталог
const catalogEl = document.getElementById('catalog');
const infoEl = document.getElementById('info');
const subjects = subjectList();
const buttons = new Map();

for (const group of GROUPS) {
  const items = subjects.filter((item) => item.group === group);
  if (!items.length) continue;
  const title = document.createElement('h4');
  title.textContent = group;
  catalogEl.append(title);
  for (const item of items) {
    const button = document.createElement('button');
    button.textContent = item.label;
    button.dataset.id = item.id;
    button.addEventListener('click', () => openSubject(item.id));
    catalogEl.append(button);
    buttons.set(item.id, button);
  }
}

function openSubject(id) {
  if (current) {
    if (typeof current.view.dispose === 'function') current.view.dispose();
    current = null;
  }

  const view = buildSubject(id, { scene });
  if (!view) return;
  current = { id, view };

  for (const [key, button] of buttons) button.classList.toggle('is-active', key === id);

  // камера под размер объекта
  limits.min = view.camera.min;
  limits.max = view.camera.max;
  orbit.radius = view.camera.distance;
  orbit.phi = view.camera.phi == null ? 0.24 : view.camera.phi;
  orbit.target.set(0, view.camera.targetY, 0);
  orbit.theta = view.kind === 'map' ? 0.9 : 0.42;
  applyCamera();

  accentLight.color.setHex(view.accent || 0xffffff);
  accentLight.intensity = view.kind === 'map' ? 0 : view.kind === 'enemy' ? 20 : 9;

  pedestal.visible = view.kind !== 'map';
  renderInfo(view);
  collidersBtn.disabled = typeof view.setDebug !== 'function';
  if (collidersBtn.disabled) collidersBtn.classList.remove('is-active');
  else if (typeof view.setDebug === 'function') view.setDebug(collidersBtn.classList.contains('is-active'));

  // на карте не нужен «поворот модели» — крутится камера
  rotateBtn.classList.toggle('is-active', state.rotate);
  state.flash = 0;
}

function renderInfo(view) {
  const rows = view.info
    .map((row) => `<div class="row"><span>${row.k}</span><b>${row.v}</b></div>`)
    .join('');
  infoEl.innerHTML = `<h3>${view.label}</h3>${rows}`;
}

// ---------------------------------------------------------------- управление
const modesEl = document.getElementById('modes');
for (const button of modesEl.querySelectorAll('button')) {
  button.addEventListener('click', () => {
    state.mode = button.dataset.mode;
    for (const other of modesEl.querySelectorAll('button')) other.classList.toggle('is-active', other === button);
  });
}

const speedEl = document.getElementById('speed');
const speedValue = document.getElementById('speedValue');
speedEl.addEventListener('input', () => {
  state.speed = (Number(speedEl.value) || 100) / 100;
  speedValue.textContent = `${state.speed.toFixed(1)}×`;
});

const rotateBtn = document.getElementById('rotateBtn');
rotateBtn.addEventListener('click', () => {
  state.rotate = !state.rotate;
  rotateBtn.classList.toggle('is-active', state.rotate);
});

const flashBtn = document.getElementById('flashBtn');
flashBtn.addEventListener('click', () => {
  state.flash = 1;
});

const collidersBtn = document.getElementById('collidersBtn');
collidersBtn.addEventListener('click', () => {
  const on = !collidersBtn.classList.contains('is-active');
  collidersBtn.classList.toggle('is-active', on);
  if (current && typeof current.view.setDebug === 'function') current.view.setDebug(on);
});

// ------------------------------------------------------------- обновления
const updateBtn = document.getElementById('updateBtn');
const updateTitle = document.getElementById('updateTitle');
const updateNote = document.getElementById('updateNote');
const versionLabel = document.getElementById('versionLabel');
versionLabel.textContent = `v${VERSION}`;

const updater = new Updater({
  currentVersion: VERSION,
  tagPrefix: 'demo-',
  onChange: (instance) => paintUpdate(instance),
});

function paintUpdate(instance) {
  const hasUpdate = !!instance.update && instance.status !== 'installing';
  updateBtn.classList.toggle('has-update', hasUpdate);
  if (instance.status === 'checking') {
    updateTitle.textContent = 'ПРОВЕРКА…';
  } else if (instance.status === 'downloading') {
    updateTitle.textContent = `СКАЧИВАНИЕ ${Math.round((instance.progress || 0) * 100)}%`;
  } else if (instance.status === 'installing') {
    updateTitle.textContent = 'УСТАНОВКА…';
  } else if (instance.update) {
    updateTitle.textContent = `ОБНОВИТЬ ДО v${instance.update.version}`;
  } else {
    updateTitle.textContent = 'ОБНОВИТЬ';
  }
  updateNote.textContent = instance.message || 'проверить обновления';
}

updateBtn.addEventListener('click', async () => {
  if (updater.busy) return;
  if (!updater.update) {
    const next = await updater.check();
    if (next) await updater.install();
    return;
  }
  await updater.install();
});

paintUpdate(updater);
setTimeout(() => {
  updater.check({ quiet: true });
}, 1200);

// -------------------------------------------------------------------- цикл
const clock = new THREE.Clock();

function frame() {
  const dt = Math.min(0.05, clock.getDelta());
  state.time += dt;
  if (state.flash > 0) state.flash = Math.max(0, state.flash - dt * 2.6);

  if (current) {
    const view = current.view;
    if (state.rotate) {
      if (view.kind === 'map') orbit.theta += dt * 0.12;
      else view.root.rotation.y += dt * 0.45 * state.speed;
    }
    view.update(dt, state);
  }

  ring.material.opacity = 0.55 + Math.sin(state.time * 2) * 0.2;
  applyCamera();
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}

// стартовый объект — жнец, самый показательный
openSubject('enemy:reaper');
requestAnimationFrame(frame);

// текстурпак витрины: лежит рядом, в demo/public/textures
loadTexturePack().catch(() => {});

// удобно для отладки в браузере
window.showroom = { scene, camera, state, openSubject, updater, countMeshes };
