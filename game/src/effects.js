import * as THREE from 'three';

/**
 * Пул частиц: искры от попаданий, взрывы роботов, следы плазмы.
 * Один draw call на всё, обновление на CPU.
 */
export class Particles {
  constructor(scene, max = 1200) {
    this.max = max;
    this.cursor = 0;

    this.positions = new Float32Array(max * 3);
    this.colors = new Float32Array(max * 3);
    this.sizes = new Float32Array(max);
    this.alphas = new Float32Array(max);

    this.vx = new Float32Array(max);
    this.vy = new Float32Array(max);
    this.vz = new Float32Array(max);
    this.life = new Float32Array(max);
    this.maxLife = new Float32Array(max);
    this.drag = new Float32Array(max);
    this.gravity = new Float32Array(max);
    this.size0 = new Float32Array(max);

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    geo.setAttribute('aColor', new THREE.BufferAttribute(this.colors, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(this.sizes, 1));
    geo.setAttribute('aAlpha', new THREE.BufferAttribute(this.alphas, 1));
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 200);

    // 1 = полная плотность, 0.5 = половина частиц (быстрый пресет)
    this.density = 1;

    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {},
      vertexShader: /* glsl */ `
        attribute vec3 aColor;
        attribute float aSize;
        attribute float aAlpha;
        varying vec3 vColor;
        varying float vAlpha;
        void main() {
          vColor = aColor;
          vAlpha = aAlpha;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = aSize * (340.0 / max(0.001, -mv.z));
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        varying vec3 vColor;
        varying float vAlpha;
        void main() {
          float d = length(gl_PointCoord - vec2(0.5));
          if (d > 0.5) discard;
          float a = smoothstep(0.5, 0.02, d) * vAlpha;
          gl_FragColor = vec4(vColor * (0.65 + 0.9 * (1.0 - d)), a);
        }
      `,
    });

    this.points = new THREE.Points(geo, mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 5;
    scene.add(this.points);
    this.geo = geo;
    this.tmpColor = new THREE.Color();
  }

  spawn(x, y, z, vx, vy, vz, color, size, life, drag = 1.4, gravity = 0) {
    const i = this.cursor;
    this.cursor = (this.cursor + 1) % this.max;
    const i3 = i * 3;

    this.positions[i3] = x;
    this.positions[i3 + 1] = y;
    this.positions[i3 + 2] = z;

    this.tmpColor.set(color);
    this.colors[i3] = this.tmpColor.r;
    this.colors[i3 + 1] = this.tmpColor.g;
    this.colors[i3 + 2] = this.tmpColor.b;

    this.vx[i] = vx;
    this.vy[i] = vy;
    this.vz[i] = vz;
    this.life[i] = life;
    this.maxLife[i] = life;
    this.drag[i] = drag;
    this.gravity[i] = gravity;
    this.size0[i] = size;
    this.sizes[i] = size;
    this.alphas[i] = 1;
  }

  burst(position, { count = 12, color = 0xffffff, speed = 4, size = 0.5, life = 0.5, gravity = 6, drag = 2.4, spread = 1 } = {}) {
    // плотность частиц задаётся пресетом графики: на слабом телефоне их меньше
    const total = this.density >= 1 ? count : Math.max(1, Math.round(count * this.density));
    for (let i = 0; i < total; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(1 - 2 * Math.random());
      const s = speed * (0.35 + Math.random() * 0.9);
      const vx = Math.sin(phi) * Math.cos(theta) * s * spread;
      const vy = Math.cos(phi) * s * 0.8 + speed * 0.18;
      const vz = Math.sin(phi) * Math.sin(theta) * s * spread;
      this.spawn(
        position.x,
        position.y,
        position.z,
        vx,
        vy,
        vz,
        color,
        size * (0.6 + Math.random() * 0.9),
        life * (0.65 + Math.random() * 0.75),
        drag,
        gravity,
      );
    }
  }

  reset() {
    for (let i = 0; i < this.max; i++) {
      this.life[i] = 0;
      this.alphas[i] = 0;
      this.sizes[i] = 0;
    }
    this.geo.attributes.aAlpha.needsUpdate = true;
    this.geo.attributes.aSize.needsUpdate = true;
  }

  update(dt) {
    const { positions, colors, sizes, alphas, vx, vy, vz, life, maxLife } = this;
    let dirty = false;
    for (let i = 0; i < this.max; i++) {
      if (life[i] <= 0) {
        if (alphas[i] !== 0) {
          alphas[i] = 0;
          sizes[i] = 0;
          dirty = true;
        }
        continue;
      }
      dirty = true;
      life[i] -= dt;
      const i3 = i * 3;
      const dragFactor = Math.max(0, 1 - this.drag[i] * dt);
      vx[i] *= dragFactor;
      vz[i] *= dragFactor;
      vy[i] = vy[i] * dragFactor - this.gravity[i] * dt;
      positions[i3] += vx[i] * dt;
      positions[i3 + 1] += vy[i] * dt;
      positions[i3 + 2] += vz[i] * dt;

      if (positions[i3 + 1] < 0.02) {
        positions[i3 + 1] = 0.02;
        vy[i] *= -0.35;
        vx[i] *= 0.7;
        vz[i] *= 0.7;
      }

      const t = Math.max(0, life[i] / Math.max(0.0001, maxLife[i]));
      alphas[i] = t * t;
      sizes[i] = this.size0[i] * (0.35 + 0.85 * t);
    }
    if (dirty) {
      this.geo.attributes.position.needsUpdate = true;
      this.geo.attributes.aAlpha.needsUpdate = true;
      this.geo.attributes.aSize.needsUpdate = true;
      this.geo.attributes.aColor.needsUpdate = true;
    }
  }
}

/** Трассеры выстрелов — пул отрезков с аддитивным свечением. */
export class Tracers {
  constructor(scene, max = 24) {
    this.max = max;
    this.cursor = 0;
    this.positions = new Float32Array(max * 6);
    this.colors = new Float32Array(max * 6);
    this.life = new Float32Array(max);
    this.maxLife = new Float32Array(max);
    this.base = new Float32Array(max * 3);

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(this.colors, 3));
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 300);

    const mat = new THREE.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    this.lines = new THREE.LineSegments(geo, mat);
    this.lines.frustumCulled = false;
    this.lines.renderOrder = 4;
    scene.add(this.lines);
    this.geo = geo;
    this.color = new THREE.Color();
  }

  fire(from, to, color = 0x9ffcff, life = 0.055) {
    const i = this.cursor;
    this.cursor = (this.cursor + 1) % this.max;
    const i6 = i * 6;
    this.positions[i6] = from.x;
    this.positions[i6 + 1] = from.y;
    this.positions[i6 + 2] = from.z;
    this.positions[i6 + 3] = to.x;
    this.positions[i6 + 4] = to.y;
    this.positions[i6 + 5] = to.z;
    this.color.set(color);
    this.base[i * 3] = this.color.r;
    this.base[i * 3 + 1] = this.color.g;
    this.base[i * 3 + 2] = this.color.b;
    this.life[i] = life;
    this.maxLife[i] = life;
    this.writeColor(i, 1);
  }

  writeColor(i, k) {
    const i6 = i * 6;
    const i3 = i * 3;
    this.colors[i6] = this.base[i3] * k;
    this.colors[i6 + 1] = this.base[i3 + 1] * k;
    this.colors[i6 + 2] = this.base[i3 + 2] * k;
    this.colors[i6 + 3] = this.base[i3] * k * 0.25;
    this.colors[i6 + 4] = this.base[i3 + 1] * k * 0.25;
    this.colors[i6 + 5] = this.base[i3 + 2] * k * 0.25;
  }

  reset() {
    for (let i = 0; i < this.max; i++) {
      this.life[i] = 0;
      const i6 = i * 6;
      for (let k = 0; k < 6; k++) this.colors[i6 + k] = 0;
    }
    this.geo.attributes.color.needsUpdate = true;
  }

  update(dt) {
    let dirty = false;
    for (let i = 0; i < this.max; i++) {
      if (this.life[i] <= 0) continue;
      dirty = true;
      this.life[i] -= dt;
      const t = Math.max(0, this.life[i] / Math.max(0.0001, this.maxLife[i]));
      this.writeColor(i, t);
      if (this.life[i] <= 0) {
        const i6 = i * 6;
        for (let k = 0; k < 6; k++) this.colors[i6 + k] = 0;
      }
    }
    if (dirty) {
      this.geo.attributes.position.needsUpdate = true;
      this.geo.attributes.color.needsUpdate = true;
    }
  }
}

/** Короткая вспышка-свечение (взрыв/подбор) — быстро гаснущий спрайт. */
export class FlashPool {
  constructor(scene, max = 8) {
    this.items = [];
    const geo = new THREE.SphereGeometry(1, 10, 8);
    for (let i = 0; i < max; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.visible = false;
      mesh.renderOrder = 6;
      scene.add(mesh);
      this.items.push({ mesh, life: 0, maxLife: 1, size: 1 });
    }
    this.cursor = 0;
  }

  spawn(position, { color = 0xffffff, size = 1.4, life = 0.18 } = {}) {
    const item = this.items[this.cursor];
    this.cursor = (this.cursor + 1) % this.items.length;
    item.mesh.position.copy(position);
    item.mesh.material.color.set(color);
    item.mesh.visible = true;
    item.mesh.scale.setScalar(size);
    item.life = life;
    item.maxLife = life;
    item.size = size;
  }

  reset() {
    for (const item of this.items) {
      item.life = 0;
      item.mesh.visible = false;
      item.mesh.material.opacity = 0;
    }
  }

  update(dt) {
    for (const item of this.items) {
      if (item.life <= 0) continue;
      item.life -= dt;
      const t = Math.max(0, item.life / item.maxLife);
      item.mesh.material.opacity = t * 0.85;
      item.mesh.scale.setScalar(item.size * (1.4 - 0.5 * t) * (0.6 + 0.4 * t));
      if (item.life <= 0) item.mesh.visible = false;
    }
  }
}

/** Вертикальный луч — эффект появления врага. */
export class BeamPool {
  constructor(scene, max = 10) {
    this.items = [];
    this.cursor = 0;
    const geo = new THREE.CylinderGeometry(0.5, 0.16, 3.6, 12, 1, true);
    for (let i = 0; i < max; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.visible = false;
      mesh.renderOrder = 6;
      scene.add(mesh);
      this.items.push({ mesh, life: 0, maxLife: 1 });
    }
  }

  spawn(position, color = 0xffffff) {
    const item = this.items[this.cursor];
    this.cursor = (this.cursor + 1) % this.items.length;
    item.mesh.position.set(position.x, 1.8, position.z);
    item.mesh.material.color.set(color);
    item.mesh.visible = true;
    item.life = 0.55;
    item.maxLife = 0.55;
  }

  update(dt) {
    for (const item of this.items) {
      if (item.life <= 0) continue;
      item.life -= dt;
      const t = Math.max(0, item.life / item.maxLife);
      const k = 1 - t;
      item.mesh.material.opacity = t * 0.8;
      item.mesh.scale.set(1 - 0.55 * k, 0.5 + 0.7 * k, 1 - 0.55 * k);
      if (item.life <= 0) item.mesh.visible = false;
    }
  }

  reset() {
    for (const item of this.items) {
      item.life = 0;
      item.mesh.visible = false;
      item.mesh.material.opacity = 0;
    }
  }
}

/** Фасад над пулами эффектов — игра общается только с ним. */
export class Effects {
  constructor(scene, { density = 1, max = 1500 } = {}) {
    this.particles = new Particles(scene, max);
    this.particles.density = density;
    this.tracers = new Tracers(scene, 28);
    this.flashes = new FlashPool(scene, 10);
    this.beams = new BeamPool(scene, 10);
  }

  setDensity(density) {
    this.particles.density = Math.max(0.15, Math.min(1, density));
  }

  burst(position, options) {
    this.particles.burst(position, options);
  }

  tracer(from, to, color = 0x9ffcff, life = 0.06) {
    this.tracers.fire(from, to, color, life);
  }

  flash(position, options) {
    this.flashes.spawn(position, options);
  }

  spawnBeam(position, color) {
    this.beams.spawn(position, color);
  }

  update(dt) {
    this.particles.update(dt);
    this.tracers.update(dt);
    this.flashes.update(dt);
    this.beams.update(dt);
  }

  reset() {
    this.particles.reset();
    this.tracers.reset();
    this.flashes.reset();
    this.beams.reset();
  }
}
