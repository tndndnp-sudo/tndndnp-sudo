// Лобби: отдельная маленькая сцена с бойцом на подиуме.
// Пока игрок в меню, рендерим её вместо арены — так лобби показывает живую
// 3D-фигуру с ножом выбранного скина в руке, а не картинку.

import * as THREE from 'three';
import { buildKnife, knifeSkin } from './models/knife.js';
import { buildOperatorModel } from './models/player.js';

// палитра лобби: тёплый вольфрам + холодная подсветка сзади
const KEY_COLOR = 0xffb066;
const RIM_COLOR = 0x6f8199;

export class Lobby {
  constructor() {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0a0908);
    this.scene.fog = new THREE.Fog(0x0a0908, 4.4, 11);

    this.camera = new THREE.PerspectiveCamera(30, 1, 0.05, 24);
    this.camera.position.set(0.5, 0.8, 3.9);
    this.camera.lookAt(0, 0.28, 0);

    // --- свет: один тёплый ключевой, один холодный контровой, общая заливка
    this.scene.add(new THREE.HemisphereLight(0x9aa4b6, 0x16110c, 0.85));

    const key = new THREE.SpotLight(KEY_COLOR, 42, 10, 0.78, 0.45, 1.4);
    key.position.set(1.7, 3.1, 2.6);
    key.target.position.set(0, 0.35, 0);
    this.scene.add(key);
    this.scene.add(key.target);
    this.key = key;

    const rim = new THREE.DirectionalLight(RIM_COLOR, 1.5);
    rim.position.set(-2.6, 1.2, -2.4);
    this.scene.add(rim);

    const under = new THREE.PointLight(0xff8a4d, 6, 4, 2);
    under.position.set(0, -0.62, 0.4);
    this.scene.add(under);

    // --- подиум: тяжёлый диск с фаской и латунным ободом
    this.floor = new THREE.Group();
    this.scene.add(this.floor);

    const slab = new THREE.Mesh(
      new THREE.CylinderGeometry(1.42, 1.5, 0.14, 56),
      new THREE.MeshStandardMaterial({ color: 0x151310, roughness: 0.82, metalness: 0.35 }),
    );
    slab.position.y = -0.72;
    this.floor.add(slab);

    const brass = new THREE.Mesh(
      new THREE.TorusGeometry(1.44, 0.014, 6, 72),
      new THREE.MeshStandardMaterial({
        color: 0xc08a3e,
        roughness: 0.35,
        metalness: 0.55,
        emissive: 0x40260a,
      }),
    );
    brass.rotation.x = Math.PI / 2;
    brass.position.y = -0.65;
    this.floor.add(brass);

    // насечки по кругу — читаются как разметка на металле
    const notchGeo = new THREE.BoxGeometry(0.05, 0.006, 0.14);
    const notchMat = new THREE.MeshStandardMaterial({ color: 0x2a2620, roughness: 0.9 });
    for (let i = 0; i < 24; i++) {
      const angle = (i / 24) * Math.PI * 2;
      const notch = new THREE.Mesh(notchGeo, notchMat);
      notch.position.set(Math.cos(angle) * 1.2, -0.645, Math.sin(angle) * 1.2);
      notch.rotation.y = -angle;
      this.floor.add(notch);
    }

    // --- пыль в воздухе: медленно всплывает, чтобы сцена не была мёртвой
    const count = 90;
    const positions = new Float32Array(count * 3);
    this.dustSeed = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 4.2;
      positions[i * 3 + 1] = Math.random() * 2.6 - 0.7;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 2.6;
      this.dustSeed[i] = Math.random() * Math.PI * 2;
    }
    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    this.dust = new THREE.Points(
      dustGeo,
      new THREE.PointsMaterial({
        color: 0xffcf9a,
        size: 0.018,
        transparent: true,
        opacity: 0.45,
        depthWrite: false,
        sizeAttenuation: true,
      }),
    );
    this.scene.add(this.dust);

    // --- сам боец: стоит на подиуме, нож в правой руке
    this.holder = new THREE.Group();
    this.scene.add(this.holder);

    this.operator = buildOperatorModel();
    this.operator.group.scale.setScalar(0.95);
    this.operator.group.position.y = -0.65; // ступни на подиуме
    this.holder.add(this.operator.group);

    this.knife = null;
    this.skinKey = null;
    this.spin = 0;
    this.setSkin('steel');

    this.time = 0;
  }

  /** Сколько мешей в фигуре — для тестов и отладки. */
  get operatorMeshes() {
    let count = 0;
    if (this.operator) this.operator.group.traverse((node) => { if (node.isMesh) count += 1; });
    return count;
  }

  /** Меняет нож на выбранный скин. */
  setSkin(key) {
    const skin = knifeSkin(key);
    if (this.skinKey === skin.key && this.knife) return;
    this.skinKey = skin.key;
    if (this.knife) {
      this.holder.remove(this.knife);
      this.knife.traverse((node) => {
        if (node.isMesh && node.material && node.material.dispose) node.material.dispose();
      });
      this.knife = null;
    }
    const knife = buildKnife(skin.key);
    // рукоять в кулаке, клинок смотрит вниз — видно и скин, и хват
    knife.scale.setScalar(1.05);
    knife.rotation.set(0.0, 0.35, -1.1);
    knife.position.set(0, -0.1, 0.02);
    const hand = this.operator && this.operator.pivots ? this.operator.pivots.handR : null;
    (hand || this.holder).add(knife);
    this.knife = knife;
    // подсветка снизу подхватывает цвет скина
    if (this.key) this.key.color.setHex(skin.key === 'gold' ? 0xffd28a : KEY_COLOR);
  }

  resize(aspect) {
    if (!widthOk(aspect)) return;
    this.camera.aspect = aspect;
    // на вертикальном экране отводим камеру, чтобы фигура влезла целиком
    const portrait = aspect < 1;
    this.camera.position.set(portrait ? 0.3 : 0.5, portrait ? 0.78 : 0.8, portrait ? 4.5 : 3.8);
    this.camera.lookAt(0, 0.28, 0);
    this.camera.updateProjectionMatrix();
  }

  update(dt) {
    this.time += dt;
    // фигура не крутится как витрина: медленно покачивается вокруг оси,
    // чтобы было видно и лицо, и рюкзак, и нож в руке
    this.spin += dt * 0.16;
    if (this.holder) {
      this.holder.rotation.y = Math.sin(this.time * 0.34) * 0.55;
      this.holder.position.y = Math.sin(this.time * 1.1) * 0.012;
      this.holder.rotation.z = Math.sin(this.time * 0.7) * 0.012;
    }
    // дыхание: корпус чуть поднимается, руки едут вместе с ним
    if (this.operator) {
      const breath = Math.sin(this.time * 1.5);
      const { pivots } = this.operator;
      if (pivots.armL) pivots.armL.rotation.x = 0.08 + breath * 0.02;
      if (pivots.armR) pivots.armR.rotation.x = 0.18 + breath * 0.02;
      this.operator.group.position.y = -0.65 + breath * 0.006;
    }
    if (this.dust) {
      const pos = this.dust.geometry.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        let y = pos.getY(i) + dt * (0.05 + (i % 5) * 0.012);
        if (y > 2.1) y = -0.7;
        pos.setY(i, y);
        pos.setX(i, pos.getX(i) + Math.sin(this.time * 0.6 + this.dustSeed[i]) * dt * 0.02);
      }
      pos.needsUpdate = true;
    }
  }
}

function widthOk(aspect) {
  return Number.isFinite(aspect) && aspect > 0;
}
