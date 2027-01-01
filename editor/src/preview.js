// 3D-превью редактора: арена из «Карты» и робот из «Роботов».
// Сцена намеренно лёгкая (нет теней, нет пост-обработки): всё должно
// крутиться на телефоне без лагов. Рисуем ~30 кадров в секунду и только
// когда что-то изменилось.

import * as THREE from 'three';
import { drawFloorTexture } from '../../game/src/content/texgen.js';

const TEX_SIZE = 512;
const FPS_CAP = 30;

function disposeGroup(group) {
  group.traverse((node) => {
    if (node.geometry && !node.geometry.userData.shared) node.geometry.dispose();
    if (node.material) {
      const list = Array.isArray(node.material) ? node.material : [node.material];
      for (const mat of list) {
        if (mat.map) mat.map.dispose();
        mat.dispose();
      }
    }
  });
  group.clear();
}

export function createPreview(canvas, options = {}) {
  if (!canvas) return null;
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
  } catch (err) {
    return null;
  }
  if (!renderer.getContext || !renderer.getContext()) return null;

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(52, 1, 0.1, 400);
  const orbit = { yaw: 0.6, pitch: 0.5, dist: 30, targetY: 0.8 };
  const lookAt = new THREE.Vector3(0, 0.8, 0);

  scene.add(new THREE.HemisphereLight(0xa9d8ff, 0x0a0a14, 1.15));
  const sun = new THREE.DirectionalLight(0xffffff, 1.7);
  sun.position.set(9, 16, 7);
  scene.add(sun);
  const rim = new THREE.DirectionalLight(0x35a0ff, 0.55);
  rim.position.set(-10, 6, -8);
  scene.add(rim);

  const world = new THREE.Group();
  scene.add(world);

  const arenaGroup = new THREE.Group();
  const robotGroup = new THREE.Group();
  const gizmoGroup = new THREE.Group();
  world.add(arenaGroup, robotGroup, gizmoGroup);

  const selection = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1)),
    new THREE.LineBasicMaterial({ color: 0x35f0ff, transparent: true, opacity: 0.95 }),
  );
  selection.visible = false;
  world.add(selection);

  let mode = 'map';
  let dirty = true;
  let pack = null;
  let robot = null;
  let selectedId = null;
  let spinners = [];
  let legs = [];
  let floorTexture = null;
  let running = true;
  let lastFrame = 0;
  let rafId = 0;

  function markDirty() {
    dirty = true;
  }

  function applyCamera() {
    const sinPitch = Math.sin(orbit.pitch);
    camera.position.set(
      Math.cos(orbit.yaw) * orbit.dist * sinPitch,
      Math.cos(orbit.pitch) * orbit.dist,
      Math.sin(orbit.yaw) * orbit.dist * sinPitch,
    );
    lookAt.set(0, orbit.targetY, 0);
    camera.lookAt(lookAt);
  }

  function floorCanvas() {
    const surface = document.createElement('canvas');
    surface.width = TEX_SIZE;
    surface.height = TEX_SIZE;
    const ctx = surface.getContext('2d');
    if (ctx) drawFloorTexture(ctx, pack.textures.floor, TEX_SIZE);
    return surface;
  }

  function buildArena() {
    disposeGroup(arenaGroup);
    if (floorTexture) {
      floorTexture.dispose();
      floorTexture = null;
    }
    if (!pack) return;

    const map = pack.map;
    const half = map.half;
    const wallHeight = map.wallHeight;
    const palette = map.palette;

    // фон меняем только на вкладке карты: у робота своя тёмная студия
    if (mode === 'map') scene.background = new THREE.Color(palette.sky);

    floorTexture = new THREE.CanvasTexture(floorCanvas());
    floorTexture.colorSpace = THREE.SRGBColorSpace;
    floorTexture.wrapS = THREE.RepeatWrapping;
    floorTexture.wrapT = THREE.RepeatWrapping;
    floorTexture.repeat.set(4, 4);
    floorTexture.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());

    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(half * 2, half * 2),
      new THREE.MeshStandardMaterial({ map: floorTexture, color: 0xeaf0ff, roughness: 0.92, metalness: 0.05 }),
    );
    floor.rotation.x = -Math.PI / 2;
    arenaGroup.add(floor);

    // стены
    const wallMat = new THREE.MeshStandardMaterial({ color: palette.wall, roughness: 0.7, metalness: 0.2 });
    const trimMat = new THREE.MeshBasicMaterial({ color: palette.neon });
    const wallGeoX = new THREE.BoxGeometry(half * 2 + 2.4, wallHeight, 1.2);
    const wallGeoZ = new THREE.BoxGeometry(1.2, wallHeight, half * 2 + 2.4);
    const walls = [
      [wallGeoX, 0, half + 0.6, palette.neon],
      [wallGeoX, 0, -half - 0.6, palette.line],
      [wallGeoZ, half + 0.6, 0, palette.line],
      [wallGeoZ, -half - 0.6, 0, palette.neon],
    ];
    for (const [geo, x, z] of walls) {
      const wall = new THREE.Mesh(geo, wallMat);
      wall.position.set(x, wallHeight / 2, z);
      arenaGroup.add(wall);

      const trim = new THREE.Mesh(new THREE.BoxGeometry(
        Math.max(0.08, geo.parameters.width * 1.004),
        0.12,
        Math.max(0.08, geo.parameters.depth * 1.004),
      ), trimMat);
      trim.position.set(x, wallHeight * 0.62, z);
      arenaGroup.add(trim);
    }

    // кольца спавна
    const spawn = map.spawn;
    for (let i = 0; i < spawn.rings; i++) {
      const radius = spawn.startRadius + i * spawn.ringStep;
      if (radius > half - 0.4) break;
      const points = [];
      const segments = 64;
      for (let s = 0; s < segments; s++) {
        const a = (s / segments) * Math.PI * 2;
        points.push(new THREE.Vector3(Math.cos(a) * radius, 0.03, Math.sin(a) * radius));
      }
      const ring = new THREE.LineLoop(
        new THREE.BufferGeometry().setFromPoints(points),
        new THREE.LineBasicMaterial({ color: palette.line, transparent: true, opacity: 0.35 }),
      );
      arenaGroup.add(ring);
    }

    // объекты
    for (const obj of map.objects) {
      const [x, y, z] = obj.pos;
      const [w, h, d] = obj.size;
      const rotY = ((obj.rot[0] || 0) * Math.PI) / 180;
      const material = new THREE.MeshStandardMaterial({ color: obj.color, roughness: 0.65, metalness: 0.25 });
      const geo = obj.type === 'pillar'
        ? new THREE.CylinderGeometry(w / 2, (w / 2) * 1.12, h, 14)
        : new THREE.BoxGeometry(w, h, d);
      const mesh = new THREE.Mesh(geo, material);
      mesh.position.set(x, y, z);
      mesh.rotation.y = rotY;
      mesh.userData.id = obj.id;
      arenaGroup.add(mesh);

      if (obj.neon) {
        const ring = new THREE.Mesh(
          obj.type === 'pillar'
            ? new THREE.TorusGeometry((w / 2) * 1.02, 0.05, 6, 20)
            : new THREE.BoxGeometry(w * 1.02, 0.1, d * 1.02),
          new THREE.MeshBasicMaterial({ color: palette.neon }),
        );
        ring.position.set(x, y + h / 2 + (obj.type === 'pillar' ? 0 : 0.02), z);
        if (obj.type === 'pillar') ring.rotation.x = Math.PI / 2;
        ring.rotation.y = rotY;
        arenaGroup.add(ring);
      }
    }

    updateSelection();
    markDirty();
  }

  function buildRobot() {
    disposeGroup(robotGroup);
    spinners = [];
    legs = [];
    if (!robot) return;

    const accent = robot.accent;
    const bodyMat = new THREE.MeshStandardMaterial({
      color: robot.bodyColor,
      emissive: accent,
      emissiveIntensity: 0.18,
      roughness: 0.5,
      metalness: 0.35,
      flatShading: true,
    });
    const mats = new Map();
    const materialFor = (color, glow) => {
      const key = `${glow ? 'g' : 's'}${color}`;
      if (key === `s${robot.bodyColor}`) return bodyMat;
      let mat = mats.get(key);
      if (!mat) {
        mat = glow
          ? new THREE.MeshBasicMaterial({ color })
          : new THREE.MeshStandardMaterial({ color, emissive: accent, emissiveIntensity: 0.12, roughness: 0.55, metalness: 0.3, flatShading: true });
        mats.set(key, mat);
      }
      return mat;
    };

    const geometryFor = (part) => {
      const a = part.size[0];
      const b = part.size[1];
      const c = part.size[2];
      switch (part.shape) {
        case 'sphere':
          return new THREE.SphereGeometry(a / 2, 14, 10);
        case 'icosa':
          return new THREE.IcosahedronGeometry(a / 2, 0);
        case 'cylinder':
          return new THREE.CylinderGeometry(a / 2, a / 2, b, 12);
        case 'cone':
          return new THREE.ConeGeometry(a / 2, b, 12);
        case 'torus':
          return new THREE.TorusGeometry(a, Math.max(0.008, b), 8, 20);
        default:
          return new THREE.BoxGeometry(a, b, c);
      }
    };

    for (const part of robot.parts) {
      const mesh = new THREE.Mesh(geometryFor(part), materialFor(part.color, part.glow));
      mesh.rotation.set(
        ((part.rot[0] || 0) * Math.PI) / 180,
        ((part.rot[1] || 0) * Math.PI) / 180,
        ((part.rot[2] || 0) * Math.PI) / 180,
      );

      if (part.slot === 'legL' || part.slot === 'legR' || part.slot === 'armL' || part.slot === 'armR') {
        const pivot = new THREE.Group();
        pivot.position.set(part.pos[0], part.pos[1], part.pos[2]);
        mesh.position.set(0, -part.size[1] / 2, 0);
        pivot.add(mesh);
        robotGroup.add(pivot);
        if (part.slot === 'legL' || part.slot === 'legR') legs.push(pivot);
        else spinners.push(pivot);
      } else {
        mesh.position.set(part.pos[0], part.pos[1], part.pos[2]);
        robotGroup.add(mesh);
        if (part.slot === 'spin') spinners.push(mesh);
      }
    }

    robotGroup.scale.setScalar(robot.scale || 1);

    // «блин» под роботом вместо настоящей тени
    const shadow = new THREE.Mesh(
      new THREE.CircleGeometry(0.85 * (robot.scale || 1), 24),
      new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.35 }),
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.012;
    robotGroup.add(shadow);

    // ось высоты робота — чтобы видеть, где центр попаданий
    const marker = new THREE.Mesh(
      new THREE.SphereGeometry(0.05, 8, 6),
      new THREE.MeshBasicMaterial({ color: 0xff2f7d }),
    );
    marker.position.set(0, robot.centerY, 0);
    robotGroup.add(marker);

    markDirty();
  }

  function updateSelection() {
    if (mode !== 'map' || !pack || !selectedId) {
      selection.visible = false;
      return;
    }
    const obj = pack.map.objects.find((o) => o.id === selectedId);
    if (!obj) {
      selection.visible = false;
      return;
    }
    selection.visible = true;
    selection.scale.set(obj.size[0] * 1.06, obj.size[1] * 1.06, obj.size[2] * 1.06);
    selection.position.set(obj.pos[0], obj.pos[1], obj.pos[2]);
    selection.rotation.y = ((obj.rot[0] || 0) * Math.PI) / 180;
    markDirty();
  }

  // Камера запоминается отдельно для каждой вкладки: возвращаясь на «Карту»,
  // не приходится заново крутить сцену.
  const savedCamera = { map: null, robot: null };

  function applyMode() {
    arenaGroup.visible = mode === 'map';
    robotGroup.visible = mode === 'robot';
    gizmoGroup.visible = false;

    if (mode === 'robot') {
      scene.background = new THREE.Color('#07070f');
      orbit.dist = 4.6 * (robot ? robot.scale || 1 : 1);
      orbit.targetY = Math.max(0.8, (robot ? robot.centerY : 1.2) - 0.15);
      orbit.pitch = savedCamera.robot ? savedCamera.robot.pitch : 0.34;
      orbit.yaw = savedCamera.robot ? savedCamera.robot.yaw : 0.5;
    } else if (pack) {
      scene.background = new THREE.Color(pack.map.palette.sky);
      orbit.dist = Math.max(16, pack.map.half * 2.5);
      orbit.targetY = 0.8;
      orbit.pitch = savedCamera.map ? savedCamera.map.pitch : 0.52;
      orbit.yaw = savedCamera.map ? savedCamera.map.yaw : 0.6;
    }

    applyCamera();
    updateSelection();
    markDirty();
  }

  function resize() {
    const parent = canvas.parentElement;
    const width = Math.max(1, parent ? parent.clientWidth : canvas.clientWidth);
    const height = Math.max(1, parent ? parent.clientHeight : canvas.clientHeight);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    markDirty();
  }

  // ------------------------------------------------------------- управление
  const pointers = new Map();
  let pinchStart = 0;
  let distStart = 0;

  function onPointerDown(event) {
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    canvas.setPointerCapture?.(event.pointerId);
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      pinchStart = Math.hypot(a.x - b.x, a.y - b.y);
      distStart = orbit.dist;
    }
  }

  function onPointerMove(event) {
    const prev = pointers.get(event.pointerId);
    if (!prev) return;
    const dx = event.clientX - prev.x;
    const dy = event.clientY - prev.y;
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });

    if (pointers.size >= 2 && pinchStart > 0) {
      const [a, b] = [...pointers.values()];
      const distance = Math.hypot(a.x - b.x, a.y - b.y);
      const factor = pinchStart / Math.max(1, distance);
      orbit.dist = Math.min(140, Math.max(2.2, distStart * factor));
      applyCamera();
      markDirty();
      return;
    }

    orbit.yaw -= dx * 0.0065;
    orbit.pitch = Math.min(1.25, Math.max(0.12, orbit.pitch - dy * 0.005));
    applyCamera();
    markDirty();
  }

  function onPointerUp(event) {
    pointers.delete(event.pointerId);
    if (pointers.size < 2) pinchStart = 0;
  }

  function onWheel(event) {
    event.preventDefault();
    orbit.dist = Math.min(140, Math.max(2.2, orbit.dist * (1 + Math.sign(event.deltaY) * 0.08)));
    applyCamera();
    markDirty();
  }

  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('pointercancel', onPointerUp);
  canvas.addEventListener('pointerleave', onPointerUp);
  canvas.addEventListener('wheel', onWheel, { passive: false });

  let resizeObserver = null;
  if (typeof ResizeObserver !== 'undefined' && canvas.parentElement) {
    resizeObserver = new ResizeObserver(() => resize());
    resizeObserver.observe(canvas.parentElement);
  }
  resize();
  applyCamera();

  // --------------------------------------------------------------- рендер
  let spinAngle = 0;
  let legPhase = 0;

  function frame(time) {
    if (!running) return;
    rafId = requestAnimationFrame(frame);
    if (time - lastFrame < 1000 / FPS_CAP) return;
    const dt = Math.min(0.1, (time - lastFrame) / 1000 || 0.03);
    lastFrame = time;

    let animate = false;
    if (mode === 'robot') {
      spinAngle += dt * 3.2;
      legPhase += dt * 1.6;
      for (const spin of spinners) spin.rotation.y = spinAngle;
      legs.forEach((leg, index) => {
        leg.rotation.x = Math.sin(legPhase + index * Math.PI) * 0.25;
      });
      animate = spinners.length > 0 || legs.length > 0;
    }

    if (!dirty && !animate) return;
    dirty = false;
    renderer.render(scene, camera);
  }
  rafId = requestAnimationFrame(frame);

  return {
    setMode(next) {
      if (next !== 'map' && next !== 'robot') return;
      if (mode === next) {
        markDirty();
        return;
      }
      savedCamera[mode] = { yaw: orbit.yaw, pitch: orbit.pitch };
      mode = next;
      applyMode();
    },
    /** Пересобрать арену (правки карты) — камеру не трогаем. */
    setPack(next) {
      pack = next;
      buildArena();
    },
    /** Пересобрать робота (правки модели) — камеру не трогаем. */
    setRobot(next) {
      robot = next;
      buildRobot();
    },
    setSelected(id) {
      selectedId = id;
      updateSelection();
    },
    /** Вернуть камеру к обзорному ракурсу текущей вкладки. */
    resetCamera() {
      savedCamera[mode] = null;
      applyMode();
    },
    resize,
    invalidate: markDirty,
    dispose() {
      running = false;
      cancelAnimationFrame(rafId);
      if (resizeObserver) resizeObserver.disconnect();
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('pointercancel', onPointerUp);
      canvas.removeEventListener('pointerleave', onPointerUp);
      canvas.removeEventListener('wheel', onWheel);
      disposeGroup(arenaGroup);
      disposeGroup(robotGroup);
      if (floorTexture) floorTexture.dispose();
      selection.geometry.dispose();
      selection.material.dispose();
      renderer.dispose();
    },
  };
}
