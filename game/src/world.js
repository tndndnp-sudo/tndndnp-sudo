import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CONFIG } from './config.js';
import { circleBlocked } from './physics.js';

export const NEON = {
  cyan: 0x35f0ff,
  pink: 0xff2f7d,
  violet: 0xb04bff,
  lime: 0x3bffa2,
};

// ---------------------------------------------------------------------------
// Оптимизация: вся статика арены (стены, укрытия, колонны, неон, город)
// склеивается в два меша — «структура» и «неон». Вместо ~250 draw call
// получается 2 + пол + ядро + звёзды.
// ---------------------------------------------------------------------------

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _v = new THREE.Vector3();
const _s = new THREE.Vector3(1, 1, 1);

function makeMatrix(x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
  _e.set(rx, ry, rz);
  _q.setFromEuler(_e);
  _v.set(x, y, z);
  _s.set(sx, sy, sz);
  return _m.compose(_v, _q, _s).clone();
}

function colorize(geo, color) {
  const c = new THREE.Color(color);
  const count = geo.attributes.position.count;
  const arr = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    arr[i * 3] = c.r;
    arr[i * 3 + 1] = c.g;
    arr[i * 3 + 2] = c.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return geo;
}

function pushPiece(bucket, geo, color, matrix) {
  geo.applyMatrix4(matrix);
  colorize(geo, color);
  bucket.push(geo);
}

function makeGridTexture() {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  const grad = ctx.createLinearGradient(0, 0, size, size);
  grad.addColorStop(0, '#12141f');
  grad.addColorStop(0.5, '#0d1018');
  grad.addColorStop(1, '#111322');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = 'rgba(90, 130, 190, 0.14)';
  ctx.lineWidth = 1;
  const cell = size / 8;
  for (let i = 0; i <= 8; i++) {
    const p = Math.round(i * cell) + 0.5;
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, size);
    ctx.moveTo(0, p);
    ctx.lineTo(size, p);
    ctx.stroke();
  }

  ctx.strokeStyle = 'rgba(53, 240, 255, 0.30)';
  ctx.lineWidth = 3;
  for (let i = 0; i <= 2; i++) {
    const p = Math.round((i * size) / 2) + 0.5;
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, size);
    ctx.moveTo(0, p);
    ctx.lineTo(size, p);
    ctx.stroke();
  }

  ctx.strokeStyle = 'rgba(255, 47, 125, 0.5)';
  ctx.lineWidth = 2;
  for (let x = 0; x <= 2; x++) {
    for (let y = 0; y <= 2; y++) {
      ctx.beginPath();
      ctx.arc((x * size) / 2, (y * size) / 2, 6, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  for (let i = 0; i < 1400; i++) {
    const a = Math.random() * 0.06;
    ctx.fillStyle = `rgba(${Math.random() > 0.5 ? '150,180,220' : '20,30,50'},${a})`;
    const r = Math.random() * 2.4;
    ctx.fillRect(Math.random() * size, Math.random() * size, r, r);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.repeat.set(6, 6);
  return tex;
}

const PILLARS = [
  [5.5, 5.5],
  [-5.5, 5.5],
  [5.5, -5.5],
  [-5.5, -5.5],
];

const CRATES = [
  { x: 4.6, z: 12, w: 4.2, d: 3, h: 2.3, color: NEON.pink },
  { x: -4.6, z: 12, w: 4.2, d: 3, h: 2.3, color: NEON.cyan },
  { x: 4.6, z: -12, w: 4.2, d: 3, h: 2.3, color: NEON.cyan },
  { x: -4.6, z: -12, w: 4.2, d: 3, h: 2.3, color: NEON.pink },
  { x: 12, z: 4.6, w: 3, d: 4.2, h: 2.3, color: NEON.violet },
  { x: -12, z: -4.6, w: 3, d: 4.2, h: 2.3, color: NEON.violet },
  { x: 12, z: -4.6, w: 3, d: 4.2, h: 2.3, color: NEON.lime },
  { x: -12, z: 4.6, w: 3, d: 4.2, h: 2.3, color: NEON.lime },
];

const CORNERS = [
  { x: 14.5, z: 14.5, w: 6, d: 6, h: 3.2 },
  { x: -14.5, z: 14.5, w: 6, d: 6, h: 3.2 },
  { x: 14.5, z: -14.5, w: 6, d: 6, h: 3.2 },
  { x: -14.5, z: -14.5, w: 6, d: 6, h: 3.2 },
];

const BARRIERS = [
  { x: -5.6, z: 17, w: 5.2, d: 1.1, h: 1.35 },
  { x: 5.6, z: 17, w: 5.2, d: 1.1, h: 1.35 },
  { x: -5.6, z: -17, w: 5.2, d: 1.1, h: 1.35 },
  { x: 5.6, z: -17, w: 5.2, d: 1.1, h: 1.35 },
  { x: 17, z: -5.6, w: 1.1, d: 5.2, h: 1.35 },
  { x: 17, z: 5.6, w: 1.1, d: 5.2, h: 1.35 },
  { x: -17, z: -5.6, w: 1.1, d: 5.2, h: 1.35 },
  { x: -17, z: 5.6, w: 1.1, d: 5.2, h: 1.35 },
];

const WALL_COLOR = 0x222839;
const BLOCK_COLOR = 0x2b3348;
const PILLAR_COLOR = 0x262d42;
const TOWER_COLOR = 0x0b0e18;

/**
 * Точка эвакуации: открывается на 10, 20, 30… волнах.
 * Латунное кольцо на полу, столб света и четыре стойки — без неона,
 * в палитре интерфейса.
 */
export class EvacZone {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.group.visible = false;
    this.active = false;
    this.time = 0;
    // дальний от входа край арены: до выхода надо дойти, а не родиться в нём
    this.position = new THREE.Vector3(0, 0, -18);
    this.radius = 2.1;

    const brass = 0xe6a13c;
    const red = 0xd9482f;

    const ringGeo = new THREE.TorusGeometry(1.9, 0.07, 8, 44);
    this.ringMat = new THREE.MeshBasicMaterial({ color: brass, transparent: true, opacity: 0.9 });
    const ring = new THREE.Mesh(ringGeo, this.ringMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.05;
    this.group.add(ring);
    this.ring = ring;

    const plateGeo = new THREE.CylinderGeometry(1.9, 1.9, 0.03, 32);
    this.plateMat = new THREE.MeshBasicMaterial({
      color: brass,
      transparent: true,
      opacity: 0.16,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const plate = new THREE.Mesh(plateGeo, this.plateMat);
    plate.position.y = 0.04;
    this.group.add(plate);

    const beamGeo = new THREE.CylinderGeometry(1.5, 1.7, 9, 20, 1, true);
    this.beamMat = new THREE.MeshBasicMaterial({
      color: brass,
      transparent: true,
      opacity: 0.1,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    });
    const beam = new THREE.Mesh(beamGeo, this.beamMat);
    beam.position.y = 4.5;
    this.group.add(beam);
    this.beam = beam;

    // четыре стойки по кругу: читается как шлюз, а не как магический круг
    const postGeo = new THREE.BoxGeometry(0.14, 1.5, 0.14);
    const postMat = new THREE.MeshStandardMaterial({ color: 0x2b271f, metalness: 0.3, roughness: 0.7 });
    const capMat = new THREE.MeshBasicMaterial({ color: red });
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const post = new THREE.Mesh(postGeo, postMat);
      post.position.set(Math.cos(a) * 2.05, 0.75, Math.sin(a) * 2.05);
      this.group.add(post);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.08, 0.2), capMat);
      cap.position.set(post.position.x, 1.54, post.position.z);
      this.group.add(cap);
    }

    const light = new THREE.PointLight(brass, 1.4, 12, 2);
    light.position.y = 1.6;
    this.group.add(light);
    this.light = light;

    this.group.position.copy(this.position);
    this.scene.add(this.group);
  }

  show(position) {
    if (position) this.position.copy(position);
    this.group.position.copy(this.position);
    this.group.visible = true;
    this.active = true;
  }

  hide() {
    this.group.visible = false;
    this.active = false;
  }

  /** Игрок внутри зоны? */
  contains(pos) {
    if (!this.active) return false;
    const dx = pos.x - this.position.x;
    const dz = pos.z - this.position.z;
    return dx * dx + dz * dz <= this.radius * this.radius;
  }

  update(dt) {
    if (!this.active) return;
    this.time += dt;
    const pulse = 0.5 + Math.sin(this.time * 2.6) * 0.5;
    this.ringMat.opacity = 0.65 + pulse * 0.3;
    this.plateMat.opacity = 0.1 + pulse * 0.14;
    this.beamMat.opacity = 0.06 + pulse * 0.08;
    this.light.intensity = 1.1 + pulse * 0.9;
    this.ring.rotation.z += dt * 0.5;
  }
}

export function buildWorld(scene, options = {}) {
  const shadows = options.shadows !== false;
  // дешёвые материалы (Lambert вместо PBR) и меньше источников света на слабых устройствах
  const cheap = options.cheap === true;
  const pointLights = options.pointLights !== false;
  const half = CONFIG.arena.half;
  const wallHeight = CONFIG.arena.wallHeight;

  const root = new THREE.Group();
  root.name = 'world';
  scene.add(root);

  const colliders = [];
  const targets = [];
  const animated = [];

  const structure = []; // обычная геометрия с цветами вершин
  const neon = []; // светящиеся элементы

  const addCollider = (x, z, w, d) => {
    colliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2 });
  };

  // ---------- пол ----------
  const gridTex = makeGridTexture();
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(half * 2 + 4, half * 2 + 4),
    cheap
      ? new THREE.MeshLambertMaterial({ map: gridTex, color: 0xeaf0ff })
      : new THREE.MeshStandardMaterial({
      map: gridTex,
      color: 0xeaf0ff,
      roughness: 0.72,
      metalness: 0.22,
    }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = shadows;
  root.add(floor);
  targets.push(floor);

  // ---------- стены ----------
  const wallDefs = [
    { x: 0, z: half + 0.6, w: half * 2 + 2.4, d: 1.2, trim: NEON.cyan },
    { x: 0, z: -half - 0.6, w: half * 2 + 2.4, d: 1.2, trim: NEON.pink },
    { x: half + 0.6, z: 0, w: 1.2, d: half * 2 + 2.4, trim: NEON.cyan },
    { x: -half - 0.6, z: 0, w: 1.2, d: half * 2 + 2.4, trim: NEON.pink },
  ];

  for (const def of wallDefs) {
    pushPiece(
      structure,
      new THREE.BoxGeometry(def.w, wallHeight, def.d),
      WALL_COLOR,
      makeMatrix(def.x, wallHeight / 2, def.z),
    );
    addCollider(def.x, def.z, def.w, def.d);

    const horizontal = def.w > def.d;
    const trimGeo = () =>
      new THREE.BoxGeometry(horizontal ? def.w * 0.98 : 0.12, 0.14, horizontal ? 0.12 : def.d * 0.98);

    pushPiece(neon, trimGeo(), def.trim, makeMatrix(def.x, wallHeight - 0.35, def.z));
    pushPiece(neon, trimGeo(), def.trim, makeMatrix(def.x, 0.35, def.z, 0, 0, 0, 1, 0.6, 1));

    // рёбра на стене
    const ribCount = 6;
    for (let i = 0; i < ribCount; i++) {
      const t = (i / (ribCount - 1) - 0.5) * (horizontal ? def.w : def.d) * 0.9;
      pushPiece(
        structure,
        new THREE.BoxGeometry(horizontal ? 0.4 : 0.5, wallHeight * 0.92, horizontal ? 0.5 : 0.4),
        WALL_COLOR,
        makeMatrix(def.x + (horizontal ? t : 0), wallHeight * 0.46, def.z + (horizontal ? 0 : t)),
      );
    }
  }

  // ---------- укрытия ----------
  const addBoxObstacle = (def, accentColor) => {
    pushPiece(structure, new THREE.BoxGeometry(def.w, def.h, def.d), BLOCK_COLOR, makeMatrix(def.x, def.h / 2, def.z));
    addCollider(def.x, def.z, def.w, def.d);
    if (!accentColor) return;

    pushPiece(
      neon,
      new THREE.BoxGeometry(def.w * 1.02, 0.1, def.d * 1.02),
      accentColor,
      makeMatrix(def.x, def.h, def.z),
    );

    const dx = def.w / 2 - 0.08;
    const dz = def.d / 2 - 0.08;
    for (const [sx, sz] of [
      [1, 1],
      [1, -1],
      [-1, 1],
      [-1, -1],
    ]) {
      pushPiece(
        neon,
        new THREE.BoxGeometry(0.1, def.h * 0.7, 0.1),
        accentColor,
        makeMatrix(def.x + sx * dx, def.h * 0.4, def.z + sz * dz),
      );
    }
  };

  for (const c of CRATES) addBoxObstacle(c, c.color);
  for (const c of CORNERS) addBoxObstacle(c, NEON.violet);
  for (const b of BARRIERS) addBoxObstacle(b, NEON.cyan);

  // ---------- колонны ----------
  for (const [px, pz] of PILLARS) {
    const radius = 1.0;
    const height = 6.6;
    pushPiece(
      structure,
      new THREE.CylinderGeometry(radius, radius * 1.12, height, 12),
      PILLAR_COLOR,
      makeMatrix(px, height / 2, pz),
    );
    pushPiece(neon, new THREE.TorusGeometry(radius * 1.04, 0.055, 6, 20), NEON.cyan, makeMatrix(px, height * 0.72, pz, Math.PI / 2));
    pushPiece(neon, new THREE.CylinderGeometry(radius * 1.3, radius * 1.4, 0.18, 12), NEON.cyan, makeMatrix(px, 0.09, pz));
    addCollider(px, pz, radius * 1.9, radius * 1.9);
  }

  // ---------- центральное ядро ----------
  const core = new THREE.Group();
  const coreBaseGeo = new THREE.CylinderGeometry(2.1, 2.3, 0.3, 24);
  pushPiece(structure, coreBaseGeo, 0x2a3145, makeMatrix(0, 0.15, 0));

  const coreGlass = new THREE.Mesh(
    new THREE.CylinderGeometry(1.05, 1.05, 2.8, 20, 1, true),
    new THREE.MeshBasicMaterial({
      color: NEON.violet,
      transparent: true,
      opacity: 0.32,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  coreGlass.position.y = 1.7;
  core.add(coreGlass);

  const coreHeart = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.62, 1),
    new THREE.MeshBasicMaterial({ color: 0xe6c6ff }),
  );
  coreHeart.position.y = 1.7;
  core.add(coreHeart);

  const coreRing = new THREE.Mesh(
    new THREE.TorusGeometry(1.35, 0.05, 6, 32),
    new THREE.MeshBasicMaterial({ color: NEON.pink }),
  );
  coreRing.position.y = 1.7;
  coreRing.rotation.x = Math.PI / 2.4;
  core.add(coreRing);

  if (pointLights) {
    const coreLight = new THREE.PointLight(NEON.violet, 80, 26, 2);
    coreLight.position.set(0, 2.4, 0);
    core.add(coreLight);
  }

  root.add(core);
  targets.push(coreGlass, coreHeart);
  addCollider(0, 0, 2.4, 2.4);

  animated.push((t) => {
    coreHeart.rotation.y = t * 0.9;
    coreHeart.rotation.x = t * 0.35;
    coreHeart.position.y = 1.7 + Math.sin(t * 1.6) * 0.12;
    coreRing.rotation.z = t * 0.7;
    coreRing.position.y = 1.7 + Math.sin(t * 1.2 + 1) * 0.25;
    coreGlass.material.opacity = 0.26 + Math.sin(t * 2.2) * 0.07;
  });

  // ---------- город за стенами ----------
  for (let i = 0; i < 34; i++) {
    const angle = (i / 34) * Math.PI * 2 + Math.random() * 0.14;
    const dist = 34 + Math.random() * 16;
    const w = 5 + Math.random() * 9;
    const d = 5 + Math.random() * 9;
    const h = 9 + Math.random() * 22;
    const ry = Math.random() * Math.PI;
    pushPiece(
      structure,
      new THREE.BoxGeometry(w, h, d),
      TOWER_COLOR,
      makeMatrix(Math.cos(angle) * dist, h / 2 - 0.5, Math.sin(angle) * dist, 0, ry, 0),
    );

    if (Math.random() > 0.45) {
      const color = [NEON.cyan, NEON.pink, NEON.violet][Math.floor(Math.random() * 3)];
      pushPiece(
        neon,
        new THREE.BoxGeometry(w * 1.01, 0.35, d * 1.01),
        color,
        makeMatrix(Math.cos(angle) * dist, h * (0.35 + Math.random() * 0.5), Math.sin(angle) * dist, 0, ry, 0),
      );
    }
  }

  // ---------- склейка ----------
  const structureGeo = mergeGeometries(structure, false);
  for (const geo of structure) geo.dispose();
  const structureMesh = new THREE.Mesh(
    structureGeo,
    cheap
      ? new THREE.MeshLambertMaterial({ vertexColors: true })
      : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.74, metalness: 0.26 }),
  );
  structureMesh.castShadow = shadows;
  structureMesh.receiveShadow = shadows;
  structureMesh.name = 'arena-structure';
  root.add(structureMesh);
  targets.push(structureMesh);

  const neonGeo = mergeGeometries(neon, false);
  for (const geo of neon) geo.dispose();
  const neonMesh = new THREE.Mesh(neonGeo, new THREE.MeshBasicMaterial({ vertexColors: true }));
  neonMesh.name = 'arena-neon';
  root.add(neonMesh);
  targets.push(neonMesh);

  // ---------- освещение ----------
  const hemi = new THREE.HemisphereLight(0x9db0ff, 0x1a1430, 2.0);
  scene.add(hemi);

  const ambient = new THREE.AmbientLight(0x7f8db3, 0.5);
  scene.add(ambient);

  const sun = new THREE.DirectionalLight(0xe8f0ff, 3.0);
  sun.position.set(16, 26, 12);
  sun.castShadow = shadows;
  if (shadows) {
    const mapSize = options.lowEnd ? 1024 : 2048;
    sun.shadow.mapSize.set(mapSize, mapSize);
    sun.shadow.camera.left = -half - 4;
    sun.shadow.camera.right = half + 4;
    sun.shadow.camera.top = half + 4;
    sun.shadow.camera.bottom = -half - 4;
    sun.shadow.camera.near = 2;
    sun.shadow.camera.far = 80;
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.035;
    sun.shadow.normalBias = 0.03;
  }
  scene.add(sun);

  if (pointLights) {
    const fillPink = new THREE.PointLight(NEON.pink, 60, 30, 2);
    fillPink.position.set(-15, 5, 15);
    scene.add(fillPink);

    const fillCyan = new THREE.PointLight(NEON.cyan, 60, 30, 2);
    fillCyan.position.set(15, 5, -15);
    scene.add(fillCyan);

    animated.push((t) => {
      fillPink.intensity = 58 + Math.sin(t * 1.7) * 12;
      fillCyan.intensity = 58 + Math.cos(t * 1.3) * 12;
    });
  } else {
    // без точечных источников поднимаем общий свет, чтобы арена не стала плоской
    hemi.intensity = 2.5;
    ambient.intensity = 0.8;
  }

  // ---------- небо ----------
  const starCount = cheap ? 240 : 600;
  const starPositions = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i++) {
    const r = 110 + Math.random() * 40;
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(Math.random() * 0.85);
    starPositions[i * 3] = Math.sin(phi) * Math.cos(theta) * r;
    starPositions[i * 3 + 1] = Math.abs(Math.cos(phi)) * r + 8;
    starPositions[i * 3 + 2] = Math.sin(phi) * Math.sin(theta) * r;
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
  const stars = new THREE.Points(
    starGeo,
    new THREE.PointsMaterial({
      color: 0xbfd4ff,
      size: 1.1,
      sizeAttenuation: true,
      transparent: true,
      opacity: 0.75,
      depthWrite: false,
      fog: false,
    }),
  );
  scene.add(stars);

  // ---------- точки спавна врагов ----------
  const spawnCandidates = [];
  for (let ring = 0; ring < 3; ring++) {
    const radius = 9 + ring * 4.5;
    const steps = 12 + ring * 4;
    for (let i = 0; i < steps; i++) {
      const a = (i / steps) * Math.PI * 2 + ring * 0.22;
      const x = Math.cos(a) * radius;
      const z = Math.sin(a) * radius;
      if (Math.abs(x) > half - 1.5 || Math.abs(z) > half - 1.5) continue;
      if (circleBlocked(x, z, 0.9, colliders)) continue;
      spawnCandidates.push(new THREE.Vector3(x, 0, z));
    }
  }

  const clock = { t: 0 };

  return {
    root,
    colliders,
    targets,
    half,
    spawnCandidates,
    /** сколько мешей в статике — для тестов и отладки */
    staticMeshes: [floor, structureMesh, neonMesh],
    update(dt) {
      clock.t += dt;
      for (const fn of animated) fn(clock.t);
    },
  };
}
