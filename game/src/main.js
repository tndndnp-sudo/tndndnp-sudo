import * as THREE from 'three';
import { CONFIG, settings, loadSettings, saveSettings, loadBest, saveBest } from './config.js';
import { buildWorld } from './world.js';
import { Player } from './player.js';
import { WeaponSystem } from './weapon.js';
import { EnemyManager } from './enemies.js';
import { Effects } from './effects.js';
import { Sfx } from './audio.js';
import { Input } from './input.js';
import { UI } from './ui.js';
import { Pickups } from './pickups.js';
import { Gyro } from './gyro.js';
import { LayoutEditor, applyTouchLayout } from './touchlayout.js';
import { Updater, formatSize } from './updater.js';
import { APP_VERSION } from './version.js';

const QUALITY = {
  high: { pixelRatio: 2, shadows: true },
  low: { pixelRatio: 1.15, shadows: false },
};

class Game {
  constructor() {
    loadSettings();

    this.ui = new UI();
    this.audio = new Sfx();
    this.gyro = new Gyro();
    this.gyro.setStrength(settings.gyro.strength);
    this.gyroCheckTimer = 0;
    this.editorBackState = 'menu';
    this.editorHudWasVisible = false;
    this.layoutEditor = new LayoutEditor({ onClose: () => this.onLayoutClosed() });
    this.state = 'menu';
    this.time = 0;
    this.lastTime = 0;
    this.score = 0;
    this.kills = 0;
    this.wave = 0;
    this.waveTotal = 0;
    this.betweenWaves = false;
    this.breakTimer = 0;
    this.best = loadBest();
    this.sensitivity = settings.sensitivity;
    this.quality = QUALITY[settings.quality] || QUALITY.high;
    this.lowEnd = this.detectLowEnd();
    this.perf = { frames: 0, acc: 0, scale: 1, fps: 60, lastFps: 60 };
    this.weaponShown = 'rifle';
    this.crosshairTick = 0;

    this.updater = new Updater({
      currentVersion: APP_VERSION,
      onChange: (state) => this.ui.setUpdateState(state),
    });

    this.ui.setBest(this.best);
    this.ui.syncSettingsUI();

    this.canvas = document.getElementById('game');
    this.initRenderer();
    this.initScene();
    this.initInput();
    this.bindUI();
    this.onResize();

    window.addEventListener('resize', () => this.onResize());
    window.addEventListener('orientationchange', () => setTimeout(() => this.onResize(), 220));
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && this.state === 'playing') this.pause();
    });

    this.ui.setVersion(APP_VERSION);
    this.ui.setWeapon(this.weapon.name, this.weapon.isMelee);
    this.ui.setFpsVisible(!!settings.showFps);
    this.ui.setUpdateState(this.updater);

    this.ui.showScreen('menu');
    this.ui.setHudVisible(false);
    this.ui.setTouchVisible(false);
    applyTouchLayout();

    // камера на «смотровой» позиции для меню
    this.player.applyToCamera();

    this.loop = this.loop.bind(this);
    requestAnimationFrame(this.loop);
    setTimeout(() => this.ui.hideLoader(), 350);

    // из APK — тихо проверяем обновления на GitHub при запуске
    if (this.updater.native) {
      setTimeout(() => this.checkUpdates({ quiet: true }), 2500);
    }
  }

  /** Слабый телефон: меньше тени, меньше пикселей, проще геометрия. */
  detectLowEnd() {
    const cores = (typeof navigator !== 'undefined' && navigator.hardwareConcurrency) || 4;
    const mem = (typeof navigator !== 'undefined' && navigator.deviceMemory) || 4;
    return settings.quality === 'low' || cores <= 4 || mem <= 2;
  }

  initRenderer() {
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      powerPreference: 'high-performance',
      stencil: false,
    });
    this.renderer.shadowMap.enabled = this.quality.shadows;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.18;
  }

  initScene() {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x07070f);
    this.scene.fog = new THREE.FogExp2(0x090a16, 0.015);

    this.camera = new THREE.PerspectiveCamera(76, 1, 0.05, 340);
    this.camera.rotation.order = 'YXZ';
    this.scene.add(this.camera);

    this.world = buildWorld(this.scene, { shadows: this.quality.shadows, lowEnd: this.lowEnd });

    this.effects = new Effects(this.scene);
    this.player = new Player(this.camera);
    this.weapon = new WeaponSystem(this.camera, this.audio);
    this.weaponShown = this.weapon.current;

    this.enemies = new EnemyManager(this.scene, this.effects, this.audio, this.world);
    this.enemies.onKill = (enemy, headshot) => this.onKill(enemy, headshot);
    this.enemies.onPlayerDamage = (amount, dx, dz) => this.onPlayerDamage(amount, dx, dz);

    this.pickups = new Pickups(this.scene, this.effects, this.audio);

    this.raycaster = new THREE.Raycaster();
    this.raycaster.far = CONFIG.weapon.range;
    this.tmpDir = new THREE.Vector3();
    this.tmpVec = new THREE.Vector3();
  }

  initInput() {
    this.input = new Input(this.canvas);
    this.input.onPauseRequest = () => this.togglePause();
    this.input.onTouchDetected = () => {
      const desktopHelp = document.getElementById('helpDesktop');
      const touchHelp = document.getElementById('helpTouch');
      if (desktopHelp) desktopHelp.classList.add('is-hidden');
      if (touchHelp) touchHelp.classList.remove('is-hidden');
      if (this.state === 'playing') this.ui.setTouchVisible(true);
    };
    this.input.onLockChange = (locked, reason) => {
      if (!locked && reason === 'error' && this.state === 'playing') {
        this.ui.toast('Клик по экрану — захват мыши', 2.4);
      }
      if (!locked && !reason && this.state === 'playing') {
        // пользователь вышел из pointer lock (Esc) — уходим в паузу
        this.pause();
      }
    };

    const desktopHelp = document.getElementById('helpDesktop');
    const touchHelp = document.getElementById('helpTouch');
    if (this.input.isTouch) {
      if (desktopHelp) desktopHelp.classList.add('is-hidden');
      if (touchHelp) touchHelp.classList.remove('is-hidden');
    }
  }

  bindUI() {
    const on = (id, handler) => {
      const el = document.getElementById(id);
      if (el) el.addEventListener('click', handler);
    };

    on('playBtn', () => this.startRun());
    on('againBtn', () => this.startRun());
    on('restartBtn', () => this.startRun());
    on('resumeBtn', () => this.resume());
    on('menuBtn', () => this.toMenu());
    on('overMenuBtn', () => this.toMenu());
    on('hudPause', () => this.togglePause());

    this.ui.onSensitivity = (value) => {
      this.sensitivity = value;
      settings.sensitivity = value;
      saveSettings();
    };
    this.ui.onQuality = (value) => this.applyQuality(value);

    this.ui.onGyroToggle = (enabled) => this.toggleGyro(enabled);
    this.ui.onGyroStrength = (value) => {
      settings.gyro.strength = value;
      this.gyro.setStrength(value);
      saveSettings();
    };
    this.ui.onGyroRecenter = () => {
      if (!settings.gyro.enabled) {
        this.ui.toast('Сначала включите гироскоп', 1.6);
        return;
      }
      this.gyro.recenter();
      this.ui.toast('Прицел отцентрован', 1.2);
    };
    this.ui.onCrosshairChange = (patch) => {
      Object.assign(settings.crosshair, patch);
      saveSettings();
      this.ui.applyCrosshair();
    };
    this.ui.onButtonsScale = (scale) => {
      settings.layout.scale = scale;
      applyTouchLayout();
      saveSettings();
    };
    this.ui.onLayoutOpen = () => this.openLayoutEditor();

    this.ui.onWeaponSwap = () => this.weapon.toggle();
    this.ui.onFpsToggle = (enabled) => {
      settings.showFps = !!enabled;
      saveSettings();
      this.ui.setFpsVisible(!!enabled);
    };
    this.ui.onAutoQuality = () => this.autoDetectQuality();
    this.ui.onCheckUpdate = () => this.checkUpdates();
    this.ui.onDownloadUpdate = () => this.downloadUpdate();
  }

  applyQuality(value) {
    if (value !== 'high' && value !== 'low') return;
    settings.quality = value;
    saveSettings();
    this.quality = QUALITY[value];
    this.lowEnd = value === 'low' || this.lowEnd;
    const wantShadows = this.quality.shadows;
    if (this.renderer.shadowMap.enabled !== wantShadows) {
      this.renderer.shadowMap.enabled = wantShadows;
      this.scene.traverse((obj) => {
        if (!obj.material) return;
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) m.needsUpdate = true;
      });
    }
    this.onResize();
  }

  onResize() {
    if (!this.renderer) return;
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.fov = this.camera.aspect < 1 ? 92 : 76;
    this.camera.updateProjectionMatrix();
    this.applyRenderScale();
    this.renderer.setSize(w, h, false);
    applyTouchLayout();
    this.canvas.style.width = '100%';
    this.canvas.style.height = '100%';
  }

  // ---------------- цикл игры ----------------

  loop(timestamp) {
    requestAnimationFrame(this.loop);
    const now = timestamp * 0.001;
    if (!this.lastTime) this.lastTime = now;
    let dt = now - this.lastTime;
    this.lastTime = now;
    if (dt > 0.06) dt = 0.06;
    if (dt <= 0.0001) dt = 0.0001;

    this.updatePerf(dt);
    this.update(dt);
    this.renderer.render(this.scene, this.camera);
  }

  update(dt) {
    this.time += dt;
    this.world.update(dt);

    if (this.state === 'playing') this.updatePlaying(dt);

    this.effects.update(dt);
    this.ui.update(dt);
    this.input.endFrame();

    if (this.gyroCheckTimer > 0) {
      this.gyroCheckTimer -= dt;
      if (this.gyroCheckTimer <= 0) {
        this.gyroCheckTimer = 0;
        if (this.gyro.enabled && !this.gyro.hasData) {
          this.gyro.disable();
          settings.gyro.enabled = false;
          saveSettings();
          this.ui.setGyroToggle(false);
          this.ui.toast('Гироскоп не отвечает на этом устройстве', 2.2);
        }
      }
    }
  }

  updatePlaying(dt) {
    const look = this.input.look;
    if (look.x !== 0 || look.y !== 0) this.player.addLook(look.x, look.y, this.sensitivity);
    this.gyro.consume(this.player);

    this.player.update(dt, this.input, this.world.colliders, this.world.half, this.audio);
    this.player.applyToCamera();

    this.handleWeaponInput();

    if (this.input.hasAction('reload')) this.weapon.startReload();

    this.weapon.update(dt, {
      lookX: look.x,
      lookY: look.y,
      speedRatio: this.player.speedRatio,
      onGround: this.player.onGround,
    });

    if (this.weapon.current !== this.weaponShown) {
      this.weaponShown = this.weapon.current;
      this.ui.setWeapon(this.weapon.name, this.weapon.isMelee);
      this.ui.toast(this.weapon.name, 0.7);
    }

    this.camera.updateMatrixWorld(true);

    if (this.input.firing) {
      const shot = this.weapon.tryFire();
      if (shot) {
        if (shot.type === 'melee') this.resolveMelee();
        else this.resolveShot(shot.spread);
      }
    }

    this.enemies.update(dt, this.player, this.camera, this.time);
    this.pickups.update(dt, this.player, (kind, amount) => this.collectPickup(kind, amount));

    this.updateWaves(dt);

    // подсветка прицела, когда под ним враг
    this.crosshairTick += dt;
    if (this.crosshairTick > 0.1) {
      this.crosshairTick = 0;
      this.updateCrosshairAim();
    }

    if (!this.player.alive) {
      this.gameOver();
      return;
    }

    this.syncHUD();
  }

  updateWaves(dt) {
    if (this.enemies.waveCleared) {
      if (!this.betweenWaves) {
        this.betweenWaves = true;
        this.breakTimer = CONFIG.waves.breakTime;
        this.score += 50 * Math.max(1, this.wave);
        this.ui.toast(`ВОЛНА ${this.wave} ЗАЧИЩЕНА`, 2.2);
        this.audio.waveClear();
        this.pickups.spawnWaveDrops(this.world, this.player);
      } else {
        this.breakTimer -= dt;
        if (this.breakTimer <= 0) {
          this.betweenWaves = false;
          this.startNextWave();
        }
      }
    }
  }

  startNextWave() {
    this.wave += 1;
    this.waveTotal = this.enemies.queueWave(this.wave);
    this.audio.waveStart();
    this.ui.toast(`ВОЛНА ${this.wave}`, 1.6);
  }

  updateCrosshairAim() {
    const origin = this.camera.position;
    const dir = this.tmpDir.set(0, 0, -1).applyQuaternion(this.camera.quaternion).normalize();
    const hit = this.enemies.hitTest(origin, dir, 60);
    this.ui.setCrosshairEnemy(!!hit);
  }

  resolveShot(spread) {
    const origin = this.camera.position.clone();
    const dir = new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion);
    dir.x += (Math.random() - 0.5) * 2 * spread;
    dir.y += (Math.random() - 0.5) * 2 * spread;
    dir.z += (Math.random() - 0.5) * 2 * spread;
    dir.normalize();

    const muzzle = this.weapon.muzzleWorld;

    this.raycaster.set(origin, dir);
    const walls = this.raycaster.intersectObjects(this.world.targets, false);
    const wallDist = walls.length ? walls[0].distance : CONFIG.weapon.range;

    const enemyHit = this.enemies.hitTest(origin, dir, Math.min(wallDist, CONFIG.weapon.range));

    if (enemyHit) {
      const point = origin.clone().addScaledVector(dir, enemyHit.distance);
      const damage = CONFIG.weapon.damage * (enemyHit.headshot ? CONFIG.weapon.headshotMultiplier : 1);
      const killed = this.enemies.damage(enemyHit.enemy, damage, enemyHit.headshot);
      this.effects.tracer(muzzle, point, enemyHit.headshot ? 0xffd257 : 0x9ffcff);
      this.effects.burst(point, {
        count: enemyHit.headshot ? 18 : 11,
        color: enemyHit.enemy.def.accent,
        speed: 5,
        size: 0.38,
        life: 0.4,
        gravity: 4,
      });
      if (enemyHit.headshot) this.audio.headshot();
      else this.audio.hit();
      this.ui.hit(killed.killed ? 'kill' : enemyHit.headshot ? 'head' : 'hit');
    } else if (walls.length) {
      const point = walls[0].point;
      this.effects.tracer(muzzle, point, 0x9ffcff);
      this.effects.burst(point, { count: 8, color: 0xbfe9ff, speed: 3.2, size: 0.28, life: 0.3, gravity: 5 });
    } else {
      const point = origin.clone().addScaledVector(dir, CONFIG.weapon.range);
      this.effects.tracer(muzzle, point, 0x9ffcff, 0.04);
    }

    this.player.addRecoil(CONFIG.weapon.recoilPitch, CONFIG.weapon.recoilYaw);
    this.player.addShake(CONFIG.weapon.shake);
  }

  /** Q / Tab / колесо / кнопка «⇄» — нож или автомат. */
  handleWeaponInput() {
    const input = this.input;
    if (input.hasAction('switchWeapon') || Math.abs(input.wheelDelta) > 30) {
      this.weapon.toggle();
      return;
    }
    if (input.hasAction('weaponRifle')) this.weapon.switchTo('rifle');
    else if (input.hasAction('weaponKnife')) this.weapon.switchTo('knife');
  }

  /** Удар ножом: конус перед камерой, ближайший враг получает урон. */
  resolveMelee() {
    const K = CONFIG.weapon.knife;
    const origin = this.camera.position.clone();
    const dir = new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion).normalize();

    this.player.addRecoil(K.recoilPitch, K.recoilYaw);
    this.player.addShake(K.shake);

    const hit = this.enemies.meleeHit(origin, dir, K.range, K.coneCos);
    const reach = hit ? Math.min(hit.distance, K.range) : Math.min(K.range, 1.2);
    const point = origin.clone().addScaledVector(dir, Math.max(0.6, reach));

    this.effects.flash(point, { color: 0xb04bff, size: 2.1, life: 0.12 });
    this.effects.burst(point, { count: 6, color: 0xd9b6ff, speed: 3, size: 0.22, life: 0.24, gravity: 1.5 });

    if (!hit) return;

    const damage = K.damage * (hit.headshot ? K.headshotMultiplier : 1);
    const killed = this.enemies.damage(hit.enemy, damage, hit.headshot);
    this.effects.burst(new THREE.Vector3(hit.enemy.pos.x, hit.enemy.def.centerY, hit.enemy.pos.z), {
      count: killed.killed ? 22 : 12,
      color: hit.enemy.def.accent,
      speed: 6,
      size: 0.42,
      life: 0.5,
      gravity: 5,
    });
    this.audio.hit();
    this.ui.hit(killed.killed ? 'kill' : 'hit');
    try {
      if (navigator.vibrate) navigator.vibrate(18);
    } catch (err) {
      /* вибрация не критична */
    }
  }

  // ---------------- производительность ----------------

  updatePerf(dt) {
    const perf = this.perf;
    perf.frames += 1;
    perf.acc += dt;
    if (perf.acc < 0.5) return;

    const fps = perf.frames / perf.acc;
    perf.lastFps = fps;
    perf.frames = 0;
    perf.acc = 0;

    if (settings.showFps) this.ui.setFps(fps);

    // авто-разрешение: держим кадры около 50–60, не размывая картинку заранее
    if (this.state !== 'playing') return;
    if (fps < 44 && perf.scale > 0.62) {
      perf.scale = Math.max(0.62, perf.scale - 0.1);
      this.applyRenderScale();
    } else if (fps > 57 && perf.scale < 1) {
      perf.scale = Math.min(1, perf.scale + 0.06);
      this.applyRenderScale();
    }
  }

  applyRenderScale() {
    if (!this.renderer) return;
    const base = Math.min(window.devicePixelRatio || 1, this.quality.pixelRatio);
    this.renderer.setPixelRatio(Math.max(0.6, base * this.perf.scale));
  }

  autoDetectQuality() {
    const fps = this.perf.lastFps;
    const suggested = fps && fps < 45 ? 'low' : 'high';
    this.perf.scale = 1;
    this.applyQuality(suggested);
    this.ui.syncSettingsUI();
    this.ui.toast(suggested === 'low' ? 'Включил быстрое качество' : 'Включил высокое качество', 1.8);
  }

  // ---------------- обновления из APK ----------------

  async checkUpdates({ quiet = false } = {}) {
    const found = await this.updater.check({ quiet });
    if (found) {
      this.ui.toast(`Есть обновление v${found.version}`, 2.6);
      const group = document.getElementById('updatesGroup');
      if (group) group.open = true;
    } else if (!quiet && this.updater.status === 'latest') {
      this.ui.toast('Обновлений нет', 1.6);
    }
    return found;
  }

  async downloadUpdate() {
    if (!this.updater.update) {
      await this.checkUpdates();
      if (!this.updater.update) return;
    }
    const size = formatSize(this.updater.update.size);
    this.ui.toast(size ? `Скачиваю ${size}…` : 'Скачиваю обновление…', 2);
    await this.updater.install();
  }

  onKill(enemy, headshot) {
    this.kills += 1;
    const base = enemy.def.score;
    const bonus = headshot ? 50 : 0;
    this.score += base + bonus;
    this.audio.kill();
    this.ui.addKill(`${enemy.def.label || 'Робот'} <b>+${base + bonus}</b>${headshot ? ' ✦' : ''}`);
  }

  onPlayerDamage(amount, dx, dz) {
    if (this.state !== 'playing') return;
    const applied = this.player.damage(amount);
    if (applied <= 0) return;
    this.ui.damage(applied);
    this.audio.hurt();
    try {
      if (navigator.vibrate) navigator.vibrate(35);
    } catch (err) {
      /* вибрация не критична */
    }
    if (dx || dz) {
      this.player.vel.x += dx * 3.2;
      this.player.vel.z += dz * 3.2;
    }
  }

  collectPickup(kind, amount) {
    if (kind === 'health') {
      const healed = this.player.heal(amount);
      this.ui.toast(`+${Math.round(healed)} HP`, 1.1);
    } else {
      const added = this.player.addArmor(amount);
      this.ui.toast(`+${Math.round(added)} БРОНИ`, 1.1);
    }
  }

  syncHUD() {
    const weapon = this.weapon;
    const remaining = this.enemies.aliveCount + this.enemies.queueLength;
    const cleared = this.waveTotal > 0 ? 1 - remaining / this.waveTotal : 0;

    this.ui.updateHUD({
      wave: this.wave,
      score: this.score,
      health: this.player.health,
      maxHealth: CONFIG.player.maxHealth,
      armor: this.player.armor,
      maxArmor: CONFIG.player.maxArmor,
      ammo: weapon.ammo,
      magSize: weapon.magSize,
      showReloadHint: !weapon.isMelee && (weapon.ammo === 0 || weapon.reloading),
      weaponIsMelee: weapon.isMelee,
      spread: weapon.spread,
      speedRatio: this.player.speedRatio,
      waveTotal: this.waveTotal,
      waveClearedFraction: Math.max(0, Math.min(1, cleared)),
    });
  }

  // ---------------- состояния ----------------

  startRun() {
    this.audio.unlock();
    this.audio.startAmbient();

    this.player.reset();
    this.weapon.reset();
    this.weaponShown = this.weapon.current;
    this.ui.setWeapon(this.weapon.name, this.weapon.isMelee);
    this.enemies.reset();
    this.pickups.clear();
    this.effects.reset();

    this.score = 0;
    this.kills = 0;
    this.wave = 0;
    this.waveTotal = 0;
    this.betweenWaves = false;
    this.breakTimer = 0;
    this.crosshairTick = 0;

    this.state = 'playing';
    this.ui.showScreen(null);
    this.ui.setHudVisible(true);
    this.ui.setTouchVisible(this.input.isTouch);
    this.ui.clearKillFeed();
    this.ui.setCrosshairEnemy(false);
    this.input.setEnabled(true);
    this.player.applyToCamera();
    this.syncHUD();

    if (!this.input.isTouch) this.input.requestLock();
    if (settings.gyro.enabled) this.gyro.recenter();
    applyTouchLayout();
    this.startNextWave();
  }

  pause() {
    if (this.state !== 'playing') return;
    this.state = 'paused';
    this.input.setEnabled(false);
    this.input.releaseLock();
    this.audio.stopAmbient();
    this.ui.showScreen('pause');
    this.ui.setTouchVisible(false);
  }

  resume() {
    if (this.state !== 'paused') return;
    this.state = 'playing';
    this.ui.showScreen(null);
    this.ui.setTouchVisible(this.input.isTouch);
    this.input.setEnabled(true);
    this.audio.startAmbient();
    if (!this.input.isTouch) this.input.requestLock();
    this.gyro.recenter();
  }

  togglePause() {
    if (this.state === 'playing') this.pause();
    else if (this.state === 'paused') this.resume();
  }

  async toggleGyro(enabled) {
    if (!enabled) {
      this.gyro.disable();
      settings.gyro.enabled = false;
      this.gyroCheckTimer = 0;
      saveSettings();
      this.ui.setGyroToggle(false);
      return;
    }

    if (!this.gyro.supported) {
      this.ui.toast('На этом устройстве нет гироскопа', 2.2);
      this.ui.setGyroToggle(false);
      return;
    }

    const ok = await this.gyro.enable();
    if (!ok) {
      this.ui.toast('Доступ к гироскопу не выдан', 2.2);
      this.ui.setGyroToggle(false);
      return;
    }

    this.gyro.setStrength(settings.gyro.strength);
    settings.gyro.enabled = true;
    saveSettings();
    this.ui.setGyroToggle(true);
    this.ui.toast('Гироскоп включён: наклоняйте телефон', 2.2);
    this.gyroCheckTimer = 2.5;
  }

  openLayoutEditor() {
    if (this.layoutEditor.isOpen) return;
    this.editorBackState = this.state === 'paused' ? 'paused' : 'menu';
    this.editorHudWasVisible = this.ui.hud ? !this.ui.hud.classList.contains('is-hidden') : false;
    this.ui.showScreen(null);
    this.ui.setHudVisible(false);
    this.ui.setTouchVisible(true);
    this.layoutEditor.open();
  }

  onLayoutClosed() {
    applyTouchLayout();
    saveSettings();
    if (this.editorBackState === 'paused') {
      this.ui.showScreen('pause');
      this.ui.setTouchVisible(false);
      this.ui.setHudVisible(this.editorHudWasVisible);
    } else {
      this.ui.showScreen('menu');
      this.ui.setTouchVisible(false);
      this.ui.setHudVisible(false);
    }
    this.gyro.recenter();
  }

  gameOver() {
    if (this.state === 'over') return;
    this.state = 'over';
    this.input.setEnabled(false);
    this.input.releaseLock();
    this.audio.stopAmbient();
    this.ui.setTouchVisible(false);
    this.ui.showResults({ wave: this.wave, score: this.score, kills: this.kills });
    if (this.score > this.best) {
      this.best = this.score;
      saveBest(this.best);
      this.ui.setBest(this.best);
    }
    this.ui.showScreen('over');
  }

  toMenu() {
    this.state = 'menu';
    this.input.setEnabled(false);
    this.input.releaseLock();
    this.audio.stopAmbient();
    this.enemies.reset();
    this.pickups.clear();
    this.player.reset();
    this.weapon.reset();
    this.weaponShown = this.weapon.current;
    this.ui.setWeapon(this.weapon.name, this.weapon.isMelee);
    this.ui.showScreen('menu');
    this.ui.setHudVisible(false);
    this.ui.setTouchVisible(false);
    this.ui.clearKillFeed();
  }
}

/**
 * В APK (Capacitor) убираем статус-бар и растягиваем картинку на весь экран.
 * В обычном браузере этот блок просто ничего не делает.
 */
async function setupNativeShell() {
  try {
    const { Capacitor } = await import('@capacitor/core');
    if (!Capacitor.isNativePlatform()) return;
    const { StatusBar } = await import('@capacitor/status-bar');
    await StatusBar.hide();
    await StatusBar.setOverlaysWebView({ overlay: true });
  } catch (err) {
    /* не в Capacitor или плагин недоступен — играем как есть */
  }
}

function boot() {
  setupNativeShell();
  try {
    window.gryazGame = new Game();
  } catch (err) {
    console.error(err);
    const loader = document.getElementById('loader');
    if (loader) {
      loader.innerHTML = `<div style="max-width:340px;text-align:center;line-height:1.5">
        Не удалось запустить 3D-движок.<br /><small style="opacity:.6">${String(err && err.message ? err.message : err)}</small>
      </div>`;
    }
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot);
} else {
  boot();
}
