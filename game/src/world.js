import * as THREE from 'three';
import { CONFIG } from './config.js';
import { circleBlocked } from './physics.js';

export const NEON = {
  cyan: 0x35f0ff,
  pink: 0xff2f7d,
  violet: 0xb04bff,
  lime: 0x3bffa2,
};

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

  // мелкая сетка 8x8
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

  // крупная сетка 2x2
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

  // акцентные ромбы в узлах
  ctx.strokeStyle = 'rgba(255, 47, 125, 0.5)';
  ctx.lineWidth = 2;
  for (let x = 0; x <= 2; x++) {
    for (let y = 0; y <= 2; y++) {
      ctx.beginPath();
      ctx.arc((x * size) / 2, (y * size) / 2, 6, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  // грязь/потёртости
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

/** Раскладка арены: центральная колоннада + укрытия + углы + низкие барьеры. */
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
  // разорванная линия укрытий: в центре каждой стороны оставлен проход
  { x: -5.6, z: 17, w: 5.2, d: 1.1, h: 1.35 },
  { x: 5.6, z: 17, w: 5.2, d: 1.1, h: 1.35 },
  { x: -5.6, z: -17, w: 5.2, d: 1.1, h: 1.35 },
  { x: 5.6, z: -17, w: 5.2, d: 1.1, h: 1.35 },
  { x: 17, z: -5.6, w: 1.1, d: 5.2, h: 1.35 },
  { x: 17, z: 5.6, w: 1.1, d: 5.2, h: 1.35 },
  { x: -17, z: -5.6, w: 1.1, d: 5.2, h: 1.35 },
  { x: -17, z: 5.6, w: 1.1, d: 5.2, h: 1.35 },
];

export function buildWorld(scene, options = {}) {
  const shadows = options.shadows !== false;
  const half = CONFIG.arena.half;
  const wallHeight = CONFIG.arena.wallHeight;

  const root = new THREE.Group();
  root.name = 'world';
  scene.add(root);

  const colliders = [];
  const targets = [];
  const animated = [];

  const addCollider = (x, z, w, d) => {
    colliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2 });
  };

  // ---------- пол ----------
  const gridTex = makeGridTexture();
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(half * 2 + 4, half * 2 + 4),
    new THREE.MeshStandardMaterial({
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
  const wallMat = new THREE.MeshStandardMaterial({ color: 0x222839, roughness: 0.8, metalness: 0.2 });
  const trimMatCyan = new THREE.MeshBasicMaterial({ color: NEON.cyan });
  const trimMatPink = new THREE.MeshBasicMaterial({ color: NEON.pink });

  const wallDefs = [
    { x: 0, z: half + 0.6, w: half * 2 + 2.4, d: 1.2, trim: trimMatCyan },
    { x: 0, z: -half - 0.6, w: half * 2 + 2.4, d: 1.2, trim: trimMatPink },
    { x: half + 0.6, z: 0, w: 1.2, d: half * 2 + 2.4, trim: trimMatCyan },
    { x: -half - 0.6, z: 0, w: 1.2, d: half * 2 + 2.4, trim: trimMatPink },
  ];

  for (const def of wallDefs) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(def.w, wallHeight, def.d), wallMat);
    wall.position.set(def.x, wallHeight / 2, def.z);
    wall.castShadow = shadows;
    wall.receiveShadow = shadows;
    root.add(wall);
    targets.push(wall);
    addCollider(def.x, def.z, def.w, def.d);

    // светящаяся полоса сверху и подсветка у пола
    const horizontal = def.w > def.d;
    const trimGeo = new THREE.BoxGeometry(
      horizontal ? def.w * 0.98 : 0.12,
      0.14,
      horizontal ? 0.12 : def.d * 0.98,
    );
    const topTrim = new THREE.Mesh(trimGeo, def.trim);
    topTrim.position.set(def.x, wallHeight - 0.35, def.z);
    root.add(topTrim);

    const bottomTrim = new THREE.Mesh(trimGeo, def.trim);
    bottomTrim.position.set(def.x, 0.35, def.z);
    bottomTrim.scale.set(1, 0.6, 1);
    root.add(bottomTrim);

    // рёбра жёсткости на стене — просто для силуэта
    const ribCount = 6;
    for (let i = 0; i < ribCount; i++) {
      const t = (i / (ribCount - 1) - 0.5) * (horizontal ? def.w : def.d) * 0.9;
      const rib = new THREE.Mesh(
        new THREE.BoxGeometry(horizontal ? 0.4 : 0.5, wallHeight * 0.92, horizontal ? 0.5 : 0.4),
        wallMat,
      );
      rib.position.set(
        def.x + (horizontal ? t : 0),
        wallHeight * 0.46,
        def.z + (horizontal ? 0 : t),
      );
      rib.castShadow = shadows;
      root.add(rib);
    }
  }

  // ---------- общие материалы препятствий ----------
  const blockMat = new THREE.MeshStandardMaterial({ color: 0x2b3348, roughness: 0.72, metalness: 0.24 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x14182a, roughness: 0.9, metalness: 0.2 });

  const addBoxObstacle = (def, accentColor) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(def.w, def.h, def.d), blockMat);
    mesh.position.set(def.x, def.h / 2, def.z);
    mesh.castShadow = shadows;
    mesh.receiveShadow = shadows;
    root.add(mesh);
    targets.push(mesh);
    addCollider(def.x, def.z, def.w, def.d);

    if (accentColor) {
      const accentMat = new THREE.MeshBasicMaterial({ color: accentColor });
      // светящаяся кромка сверху
      const rim = new THREE.Mesh(new THREE.BoxGeometry(def.w * 1.02, 0.1, def.d * 1.02), accentMat);
      rim.position.set(def.x, def.h, def.z);
      root.add(rim);

      // вертикальные полосы по углам
      const strip = new THREE.BoxGeometry(0.1, def.h * 0.7, 0.1);
      const dx = def.w / 2 - 0.08;
      const dz = def.d / 2 - 0.08;
      for (const [sx, sz] of [
        [1, 1],
        [1, -1],
        [-1, 1],
        [-1, -1],
      ]) {
        const bar = new THREE.Mesh(strip, accentMat);
        bar.position.set(def.x + sx * dx, def.h * 0.4, def.z + sz * dz);
        root.add(bar);
      }
    }
    return mesh;
  };

  for (const c of CRATES) addBoxObstacle(c, c.color);
  for (const c of CORNERS) addBoxObstacle(c, NEON.violet);
  for (const b of BARRIERS) addBoxObstacle(b, NEON.cyan);

  // ---------- колонны ----------
  const pillarMat = new THREE.MeshStandardMaterial({ color: 0x262d42, roughness: 0.62, metalness: 0.3 });
  const pillarGlow = new THREE.MeshBasicMaterial({ color: NEON.cyan });
  for (const [px, pz] of PILLARS) {
    const radius = 1.0;
    const height = 6.6;
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius * 1.12, height, 12), pillarMat);
    pillar.position.set(px, height / 2, pz);
    pillar.castShadow = shadows;
    pillar.receiveShadow = shadows;
    root.add(pillar);
    targets.push(pillar);

    const ring = new THREE.Mesh(new THREE.TorusGeometry(radius * 1.04, 0.055, 6, 20), pillarGlow);
    ring.position.set(px, height * 0.72, pz);
    ring.rotation.x = Math.PI / 2;
    root.add(ring);

    const base = new THREE.Mesh(new THREE.CylinderGeometry(radius * 1.3, radius * 1.4, 0.18, 12), pillarGlow);
    base.position.set(px, 0.09, pz);
    root.add(base);

    addCollider(px, pz, radius * 1.9, radius * 1.9);
  }

  // ---------- центральное ядро (голограмма) ----------
  const core = new THREE.Group();
  core.position.set(0, 0, 0);

  const coreBase = new THREE.Mesh(
    new THREE.CylinderGeometry(2.1, 2.3, 0.3, 24),
    new THREE.MeshStandardMaterial({ color: 0x2a3145, roughness: 0.55, metalness: 0.35 }),
  );
  coreBase.position.y = 0.15;
  coreBase.receiveShadow = shadows;
  core.add(coreBase);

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

  const coreLight = new THREE.PointLight(NEON.violet, 80, 26, 2);
  coreLight.position.set(0, 2.4, 0);
  core.add(coreLight);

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

  // ---------- освещение ----------
  const hemi = new THREE.HemisphereLight(0x9db0ff, 0x1a1430, 2.0);
  hemi.position.set(0, 20, 0);
  scene.add(hemi);

  const ambient = new THREE.AmbientLight(0x7f8db3, 0.5);
  scene.add(ambient);

  const sun = new THREE.DirectionalLight(0xe8f0ff, 3.0);
  sun.position.set(16, 26, 12);
  sun.castShadow = shadows;
  if (shadows) {
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.left = -half - 4;
    sun.shadow.camera.right = half + 4;
    sun.shadow.camera.top = half + 4;
    sun.shadow.camera.bottom = -half - 4;
    sun.shadow.camera.near = 2;
    sun.shadow.camera.far = 80;
    sun.shadow.bias = -0.0006;
    sun.shadow.normalBias = 0.03;
  }
  scene.add(sun);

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

  // ---------- небо: звёзды и силуэт города ----------
  const starCount = 700;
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

  const cityMat = new THREE.MeshStandardMaterial({ color: 0x0b0e18, roughness: 1, metalness: 0 });
  for (let i = 0; i < 34; i++) {
    const angle = (i / 34) * Math.PI * 2 + Math.random() * 0.14;
    const dist = 34 + Math.random() * 16;
    const w = 5 + Math.random() * 9;
    const d = 5 + Math.random() * 9;
    const h = 9 + Math.random() * 22;
    const tower = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), cityMat);
    tower.position.set(Math.cos(angle) * dist, h / 2 - 0.5, Math.sin(angle) * dist);
    tower.rotation.y = Math.random() * Math.PI;
    root.add(tower);

    if (Math.random() > 0.45) {
      const color = [NEON.cyan, NEON.pink, NEON.violet][Math.floor(Math.random() * 3)];
      const band = new THREE.Mesh(
        new THREE.BoxGeometry(w * 1.01, 0.35, d * 1.01),
        new THREE.MeshBasicMaterial({ color }),
      );
      band.position.set(tower.position.x, h * (0.35 + Math.random() * 0.5), tower.position.z);
      band.rotation.y = tower.rotation.y;
      root.add(band);
    }
  }

  // ---------- кандидаты для спавна врагов ----------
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
    update(dt) {
      clock.t += dt;
      for (const fn of animated) fn(clock.t);
    },
  };
}
