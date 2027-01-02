// Оффлайн-превью модели: рендерит сцену в PNG без WebGL.
// Нужен, чтобы проверить пропорции и позу бойца в лобби, не запуская браузер.
//
// Запуск: node tools/preview-model.mjs [файл.png]
// Рисует только геометрию: цвет материала + простое освещение, с z-буфером.

// Превью рендерит ту же сцену, что видит игрок в лобби: подиум, свет, боец.
import * as THREE from 'three';
import { writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';

const WIDTH = Number(process.env.PREVIEW_W || 900);
const HEIGHT = Number(process.env.PREVIEW_H || 620);
const BG = { r: 10, g: 9, b: 8 };

const out = process.argv[2] || 'preview.png';

const { Lobby } = await import('../src/lobby.js');

const lobby = new Lobby();
lobby.resize(WIDTH / HEIGHT);
lobby.update(0.4);
const scene = lobby.scene;
const camera = lobby.camera;
scene.updateMatrixWorld(true);
camera.updateMatrixWorld(true);
camera.updateProjectionMatrix();

const viewProj = new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);

const buffer = new Uint8Array(WIDTH * HEIGHT * 3);
const depth = new Float32Array(WIDTH * HEIGHT).fill(Infinity);
for (let i = 0; i < WIDTH * HEIGHT; i++) {
  buffer[i * 3] = BG.r;
  buffer[i * 3 + 1] = BG.g;
  buffer[i * 3 + 2] = BG.b;
}

const light = new THREE.Vector3(0.5, 0.9, 0.7).normalize();
const tmpA = new THREE.Vector3();
const tmpB = new THREE.Vector3();
const tmpC = new THREE.Vector3();
const tmpN = new THREE.Vector3();
const ndcA = new THREE.Vector4();
const ndcB = new THREE.Vector4();
const ndcC = new THREE.Vector4();

const toScreen = (v, target) => ({
  x: ((target.x / target.w) * 0.5 + 0.5) * WIDTH,
  y: (0.5 - (target.y / target.w) * 0.5) * HEIGHT,
  w: target.w,
});

function shade(color, normal) {
  const lambert = 0.32 + 0.68 * Math.max(0, normal.dot(light));
  const rim = 0.12 * Math.max(0, -normal.z);
  return {
    r: Math.min(255, Math.round(color.r * 255 * (lambert + rim))),
    g: Math.min(255, Math.round(color.g * 255 * (lambert + rim))),
    b: Math.min(255, Math.round(color.b * 255 * (lambert + rim))),
  };
}

function drawTriangle(p0, p1, p2, color, worldNormal) {
  const minX = Math.max(0, Math.floor(Math.min(p0.x, p1.x, p2.x)));
  const maxX = Math.min(WIDTH - 1, Math.ceil(Math.max(p0.x, p1.x, p2.x)));
  const minY = Math.max(0, Math.floor(Math.min(p0.y, p1.y, p2.y)));
  const maxY = Math.min(HEIGHT - 1, Math.ceil(Math.max(p0.y, p1.y, p2.y)));
  if (maxX < minX || maxY < minY) return;
  const area = (p1.x - p0.x) * (p2.y - p0.y) - (p2.x - p0.x) * (p1.y - p0.y);
  if (Math.abs(area) < 1e-9) return;
  const lit = shade(color, worldNormal);
  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const px = x + 0.5;
      const py = y + 0.5;
      const w0 = ((p1.x - p0.x) * (py - p0.y) - (px - p0.x) * (p1.y - p0.y)) / area;
      const w1 = ((px - p0.x) * (p2.y - p0.y) - (p2.x - p0.x) * (py - p0.y)) / area;
      const w2 = 1 - w0 - w1;
      if (w0 < 0 || w1 < 0 || w2 < 0) continue;
      const z = p0.z * w2 + p1.z * w1 + p2.z * w0;
      const index = y * WIDTH + x;
      if (z >= depth[index]) continue;
      depth[index] = z;
      buffer[index * 3] = lit.r;
      buffer[index * 3 + 1] = lit.g;
      buffer[index * 3 + 2] = lit.b;
    }
  }
}

let triangles = 0;
scene.traverse((node) => {
  if (!node.isMesh || !node.geometry) return;
  const geometry = node.geometry;
  const position = geometry.getAttribute('position');
  if (!position) return;
  const index = geometry.getIndex();
  const material = Array.isArray(node.material) ? node.material[0] : node.material;
  const color = material && material.color ? material.color : new THREE.Color(0x888888);
  const normalMatrix = new THREE.Matrix3().getNormalMatrix(node.matrixWorld);
  const count = index ? index.count : position.count;
  for (let i = 0; i < count; i += 3) {
    const ia = index ? index.getX(i) : i;
    const ib = index ? index.getX(i + 1) : i + 1;
    const ic = index ? index.getX(i + 2) : i + 2;
    tmpA.fromBufferAttribute(position, ia).applyMatrix4(node.matrixWorld);
    tmpB.fromBufferAttribute(position, ib).applyMatrix4(node.matrixWorld);
    tmpC.fromBufferAttribute(position, ic).applyMatrix4(node.matrixWorld);
    tmpN.copy(tmpB).sub(tmpA).cross(new THREE.Vector3().copy(tmpC).sub(tmpA)).normalize();
    if (tmpN.lengthSq() < 1e-9) continue;

    ndcA.set(tmpA.x, tmpA.y, tmpA.z, 1).applyMatrix4(viewProj);
    ndcB.set(tmpB.x, tmpB.y, tmpB.z, 1).applyMatrix4(viewProj);
    ndcC.set(tmpC.x, tmpC.y, tmpC.z, 1).applyMatrix4(viewProj);
    if (ndcA.w <= 0 || ndcB.w <= 0 || ndcC.w <= 0) continue;

    const sa = toScreen(tmpA, ndcA);
    const sb = toScreen(tmpB, ndcB);
    const sc = toScreen(tmpC, ndcC);
    // расстояние до камеры у каждой вершины: без этого грани одной детали
    // перекрывают друг друга неправильно
    sa.z = tmpA.distanceTo(camera.position);
    sb.z = tmpB.distanceTo(camera.position);
    sc.z = tmpC.distanceTo(camera.position);

    // нормаль в мировых координатах: материал плоский, считаем по граням
    const worldNormal = tmpN.clone().applyMatrix3(normalMatrix).normalize();
    // задние грани не рисуем, кроме тех, что смотрят от камеры
    const toCamera = new THREE.Vector3().copy(camera.position).sub(tmpA).normalize();
    if (worldNormal.dot(toCamera) < -0.02 && material.side !== THREE.DoubleSide) continue;
    const normalForLight = worldNormal.dot(toCamera) < 0 ? worldNormal.clone().negate() : worldNormal;
    drawTriangle(sa, sb, sc, color, normalForLight);
    triangles += 1;
  }
});

// --- PNG
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();
const crc32 = (buf) => {
  let crc = 0xffffffff;
  for (const byte of buf) crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
};
const chunk = (type, data) => {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([length, body, crc]);
};

const rgba = Buffer.alloc(WIDTH * HEIGHT * 4);
for (let i = 0; i < WIDTH * HEIGHT; i++) {
  rgba[i * 4] = buffer[i * 3];
  rgba[i * 4 + 1] = buffer[i * 3 + 1];
  rgba[i * 4 + 2] = buffer[i * 3 + 2];
  rgba[i * 4 + 3] = 255;
}
const stride = WIDTH * 4;
const raw = Buffer.alloc((stride + 1) * HEIGHT);
for (let y = 0; y < HEIGHT; y++) {
  raw[y * (stride + 1)] = 0;
  rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
}
const header = Buffer.alloc(13);
header.writeUInt32BE(WIDTH, 0);
header.writeUInt32BE(HEIGHT, 4);
header[8] = 8;
header[9] = 6;
const png = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  chunk('IHDR', header),
  chunk('IDAT', deflateSync(raw, { level: 9 })),
  chunk('IEND', Buffer.alloc(0)),
]);
writeFileSync(out, png);
console.log(`${out}: ${WIDTH}×${HEIGHT}, треугольников ${triangles}`);
