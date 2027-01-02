import * as THREE from 'three';
import {
  CONFIG,
  settings,
  loadSettings,
  saveSettings,
  loadBest,
  saveBest,
  loadStats,
  recordRun,
} from './config.js';
import { buildWorld, EvacZone } from './world.js';
import { Player } from './player.js';
import { WeaponSystem } from './weapon.js';
import { EnemyManager } from './enemies.js';
import { Effects } from './effects.js';
import { Sfx } from './audio.js';
import { Input } from './input.js';
import { UI } from './ui.js';
import {
  buy as buyItem,
  deathReward,
  isEvacWave,
  killReward,
  loadInventory,
  loadWallet,
  nextEvacWave,
  saveInventory,
  saveWallet,
  shopItems,
  waveMultiplier,
} from './economy.js';
import { KNIFE_SKIN_KEYS, knifeSkin } from './models/knife.js';
import { loadTexturePack } from './models/textures.js';
import { Gyro } from './gyro.js';
import { LayoutEditor, applyTouchLayout } from './touchlayout.js';
import { Updater, formatSize } from './updater.js';
import { Lobby } from './lobby.js';
import { APP_VERSION } from './version.js';

// Пресеты графики. pixelBudget — сколько пикселей рендерим всего (а не «во сколько раз»):
// так картинка одинаково быстрая и на 720p, и на 1440p экране.
const QUALITY = {
  low: {
    label: 'Быстрое',
    shadows: false,
    cheap: true, // Lambert вместо PBR + без точечных источников
    pointLights: false,
    pixelBudget: 620000,
    maxDpr: 1,
    antialias: false,
    density: 0.45, // плотность частиц
    shadowSize: 1024,
  },
  medium: {
    label: 'Среднее',
    shadows: false,
    cheap: true,
    pointLights: true,
    pixelBudget: 1050000,
    maxDpr: 1.35,
    antialias: false,
    density: 0.75,
    densityMax: 1100,
    shadowSize: 1024,
  },
  high: {
    label: 'Высокое',
    shadows: true,
    cheap: false,
    pointLights: true,
    pixelBudget: 1850000,
    maxDpr: 1.7,
    antialias: true,
    density: 1,
    densityMax: 1500,
    shadowSize: 2048,
  },
};

class Game {
  constructor() {
    loadSettings();

    this.ui = new UI();
    this.audio = new Sfx();
    this.gyro = new Gyro();
    this.gyro.setStrength(settings.gyro.strength);
    this.gyro.setInvert(settings.gyro.invert);
    this.gyro.setSmoothing(settings.gyro.smoothing);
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
    this.tierName = this.pickTier();
    this.quality = QUALITY[this.tierName];
    this.lowEnd = this.quality.cheap;
    this.perf = { frames: 0, acc: 0, scale: 1, fps: 60, lastFps: 60, slow: 0, fast: 0, renderAcc: 0 };
    this.weaponShown = 'rifle';
    this.crosshairTick = 0;
    // экономика: кошелёк и купленный в лобби инвентарь живут между вылазками
    this.wallet = loadWallet();
    this.inventory = loadInventory();
    this.matchInventory = { medkit: 0, energy: 0 };
    this.matchMoney = 0;
    this.evacOpen = false;
    // на какой волне выход уже показан: чтобы «ДАЛЬШЕ» не открывало его снова
    this.evacTaken = 0;

    this.updater = new Updater({
      currentVersion: APP_VERSION,
      onChange: (state) => this.ui.setUpdateState(state),
    });

    this.ui.setBest(this.best);
    this.ui.syncSettingsUI();

    this.canvas = document.getElementById('game');
    this.initRenderer();
    this.initScene();
    // отдельная сцена лобби: пока игрок в меню, показываем нож на подиуме
    this.lobby = new Lobby();
    this.lobby.setSkin(settings.knifeSkin);
    this.initInput();
    this.bindUI();
    this.onResize();
    if (typeof document !== 'undefined' && document.body) {
      document.body.classList.toggle('perf-low', this.quality.cheap);
    }
    this.updateQualityHint();

    window.addEventListener('resize', () => this.onResize());
    window.addEventListener('orientationchange', () => setTimeout(() => this.onResize(), 220));
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && this.state === 'playing') this.pause();
    });

    this.ui.setVersion(APP_VERSION);
    this.ui.setLobbyStats(loadStats());
    this.ui.setLobbyWeapon(knifeSkin(settings.knifeSkin).label.toUpperCase());
    this.ui.setLobbyPerk(knifeSkin(settings.knifeSkin).perkTitle, knifeSkin(settings.knifeSkin).perk);
    this.ui.setLobbyInput(this.input ? this.input.isTouch : true);
    this.ui.setShop(this.wallet, this.inventory);
    this.ui.setLobbyWallet(this.wallet);
    this.ui.setLobbyGear(this.inventory);
    this.ui.setLobbySpecs();
    this.ui.setEnergyThreshold(CONFIG.energy.boostThreshold);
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

    // гироскоп, включённый в прошлый раз, должен включиться сам:
    // раньше настройка сохранялась, но датчик после перезапуска никто не поднимал
    if (settings.gyro.enabled) this.resumeGyro();

    // из APK — тихо проверяем обновления на GitHub при запуске
    if (this.updater.native) {
      setTimeout(() => this.checkUpdates({ quiet: true }), 2500);
    }
  }

  isTouchDevice() {
    try {
      return !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
    } catch (err) {
      return true;
    }
  }

  /** Какой пресет включать на старте. 'auto' — по железу, дальше подстраивает губернатор FPS. */
  pickTier() {
    const preset = settings.quality;
    if (preset !== 'auto' && QUALITY[preset]) return preset;
    const cores = (typeof navigator !== 'undefined' && navigator.hardwareConcurrency) || 4;
    const mem = (typeof navigator !== 'undefined' && navigator.deviceMemory) || 4;
    if (cores <= 4 || mem <= 2) return 'low';
    return this.isTouchDevice() ? 'medium' : 'high';
  }

  initRenderer() {
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      // MSAA на высокой плотности пикселей стоит очень дорого мобильному GPU
      antialias: this.quality.antialias && !this.isTouchDevice(),
      powerPreference: 'high-performance',
      stencil: false,
      alpha: false,
      depth: true,
    });
    this.renderer.shadowMap.enabled = this.quality.shadows;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.needsUpdate = true;
    this.renderer.toneMapping = this.quality.cheap ? THREE.LinearToneMapping : THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.18;
  }

  initScene() {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x07070f);
    this.scene.fog = new THREE.FogExp2(0x090a16, 0.015);

    this.camera = new THREE.PerspectiveCamera(76, 1, 0.05, 340);
    this.camera.rotation.order = 'YXZ';
    this.scene.add(this.camera);

    this.world = buildWorld(this.scene, {
      shadows: this.quality.shadows,
      cheap: this.quality.cheap,
      pointLights: this.quality.pointLights,
      lowEnd: this.quality.cheap,
    });

    this.effects = new Effects(this.scene, {
      density: this.quality.density,
      max: this.quality.densityMax || 900,
    });
    this.player = new Player(this.camera);
    this.weapon = new WeaponSystem(this.camera, this.audio);
    this.weaponShown = this.weapon.current;
    this.builtCheapMaterials = this.quality.cheap;

    this.enemies = new EnemyManager(this.scene, this.effects, this.audio, this.world);
    this.enemies.onKill = (enemy, headshot) => this.onKill(enemy, headshot);
    this.enemies.onPlayerDamage = (amount, dx, dz) => this.onPlayerDamage(amount, dx, dz);

    // выход эвакуации: открывается на 10, 20, 30… волнах
    this.evac = new EvacZone(this.scene);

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
    on('lobbyShopBtn', () => this.ui.openDrawer('shop'));
    on('evacGoBtn', () => this.extract());
    on('evacSkipBtn', () => this.skipEvac());

    this.ui.onShopBuy = (key) => this.buyShopItem(key);
    this.ui.onUseItem = (key) => this.useItem(key);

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

    this.ui.onLookChange = (patch) => {
      Object.assign(settings.look, patch);
      saveSettings();
      this.ui.syncSettingsUI();
    };
    this.ui.onGyroSmoothing = (value) => {
      settings.gyro.smoothing = Math.max(0, Math.min(0.85, Number(value) || 0));
      this.gyro.setSmoothing(settings.gyro.smoothing);
      saveSettings();
    };
    this.ui.onGyroInvert = (value) => {
      settings.gyro.invert = !!value;
      this.gyro.setInvert(settings.gyro.invert);
      saveSettings();
    };
    this.ui.onSettingsOpen = (tab) => {
      // настройки из боя: сначала пауза, потом общая панель — так игрок
      // не получает урон, пока крутит ползунки
      if (this.state === 'playing') this.pause();
      this.ui.openDrawer(tab || 'controls');
    };
    this.ui.onQuickToggle = (open) => {
      // панель открыта — не даём пальцу стрелять и крутить камеру под ней
      if (this.state === 'playing') this.input.setLookEnabled(!open);
    };

    this.ui.onWeaponSwap = () => this.weapon.toggle();
    this.ui.onKnifeSkin = (key) => this.setKnifeSkin(key);
    this.ui.setKnifeSkin(
      settings.knifeSkin,
      knifeSkin(settings.knifeSkin).label,
      knifeSkin(settings.knifeSkin).perkTitle,
    );
    this.weapon.setKnifeSkin(settings.knifeSkin);
    this.ui.onFpsToggle = (enabled) => {
      settings.showFps = !!enabled;
      saveSettings();
      this.ui.setFpsVisible(!!enabled);
    };
    this.ui.onAutoQuality = () => this.autoDetectQuality();
    this.ui.onCheckUpdate = () => this.checkUpdates();
    this.ui.onDownloadUpdate = () => this.downloadUpdate();
  }

  applyQuality(value, { silent = false } = {}) {
    if (!['auto', 'low', 'medium', 'high'].includes(value)) return;
    settings.quality = value;
    saveSettings();

    this.tierName = this.pickTier();
    this.quality = QUALITY[this.tierName];
    this.lowEnd = this.quality.cheap;
    this.perf.scale = 1;

    // тени, разрешение, плотность частиц и «дешёвый» интерфейс применяем сразу
    const wantShadows = this.quality.shadows;
    if (this.renderer.shadowMap.enabled !== wantShadows) {
      this.renderer.shadowMap.enabled = wantShadows;
      this.renderer.shadowMap.needsUpdate = true;
      this.scene.traverse((obj) => {
        if (!obj.material) return;
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) m.needsUpdate = true;
      });
    }
    this.effects.setDensity(this.quality.density);
    if (typeof document !== 'undefined' && document.body) {
      document.body.classList.toggle('perf-low', this.quality.cheap);
    }

    this.onResize();
    this.updateQualityHint();

    if (!silent) {
      const restart = this.builtCheapMaterials !== this.quality.cheap;
      this.ui.syncSettingsUI();
      this.ui.toast(
        restart ? `${this.quality.label}: часть графики — после перезапуска` : `Графика: ${this.quality.label.toLowerCase()}`,
        2.2,
      );
    }
  }

  updateQualityHint() {
    if (!this.ui) return;
    const ratio = this.perf.lastPixelRatio ? ` · ${Math.round(this.perf.lastPixelRatio * 100)}%` : '';
    const preset = settings.quality === 'auto' ? `авто (${this.quality.label.toLowerCase()})` : this.quality.label.toLowerCase();
    this.ui.setQualityHint(`Пресет: ${preset}${ratio}${this.quality.shadows ? ' · тени' : ' · без теней'}`);
  }

  onResize() {
    if (!this.renderer) return;
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.fov = this.camera.aspect < 1 ? 92 : 76;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
    if (this.lobby) this.lobby.resize(w / h);
    this.applyRenderScale();
    applyTouchLayout();
    this.canvas.style.width = '100%';
    this.canvas.style.height = '100%';
  }

  // ---------------- цикл игры ----------------

  loop(timestamp) {
    requestAnimationFrame(this.loop);
    // свернули вкладку/приложение — вообще ничего не считаем и не рисуем
    if (typeof document !== 'undefined' && document.hidden) {
      this.lastTime = timestamp * 0.001;
      return;
    }
    const now = timestamp * 0.001;
    if (!this.lastTime) this.lastTime = now;
    let dt = now - this.lastTime;
    this.lastTime = now;
    if (dt > 0.06) dt = 0.06;
    if (dt <= 0.0001) dt = 0.0001;

    this.updatePerf(dt);

    if (this.state !== 'playing') {
      // меню и пауза не требуют 60 кадров: экономим батарею и не греем телефон
      this.perf.renderAcc += dt;
      // лобби крутит нож: 30 кадров достаточно, чтобы вращение было плавным,
      // но телефон в меню не грелся
      if (this.perf.renderAcc < 0.033) return;
      dt = Math.min(0.06, this.perf.renderAcc);
      this.perf.renderAcc = 0;
    }

    this.update(dt);
    this.updateShadowTick(dt);
    if (this.state === 'menu' && this.lobby) {
      this.lobby.update(dt);
      this.renderer.render(this.lobby.scene, this.lobby.camera);
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }

  /** Тени пересчитываем ~12 раз в секунду вместо каждого кадра: это целый лишний проход сцены. */
  updateShadowTick(dt) {
    if (!this.renderer || !this.renderer.shadowMap.enabled) return;
    this.perf.shadowAcc = (this.perf.shadowAcc || 0) + dt;
    if (this.perf.shadowAcc < 0.08) return;
    this.perf.shadowAcc = 0;
    this.renderer.shadowMap.needsUpdate = true;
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

    // энергетик: ускорение только пока шкала выше красной отметки (75%)
    const boosted = this.player.energyBoosted;
    // способность ножа работает, только пока нож в руках
    const perk = this.knifePerk();
    this.player.speedBoost = (boosted ? CONFIG.energy.boost : 1) * perk.speed;
    this.player.airStrafe = !!perk.airStrafe;
    this.player.holdJump = !!perk.holdJump;
    this.weapon.reloadSpeed = perk.reload;

    if (this.input.hasAction('medkit')) this.useItem('medkit');
    if (this.input.hasAction('energyDrink')) this.useItem('energy');
    if (look.x !== 0 || look.y !== 0) this.player.addLook(look.x, look.y, this.sensitivity);
    this.gyro.consume(this.player, dt);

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
    this.evac.update(dt);

    this.updateWaves(dt);

    if (this.evacOpen && this.evac.contains(this.player.pos)) {
      this.extract();
      return;
    }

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
    if (!this.enemies.waveCleared) return;

    if (!this.betweenWaves) {
      this.betweenWaves = true;
      this.breakTimer = CONFIG.waves.breakTime;
      this.score += 50 * Math.max(1, this.wave);
      this.audio.waveClear();

      // на 10, 20, 30… волне открывается выход: можно уйти с деньгами
      if (isEvacWave(this.wave) && this.evacTaken !== this.wave) {
        this.openEvac();
        return;
      }
      this.ui.toast(`ВОЛНА ${this.wave} ЗАЧИЩЕНА`, 2.2);
      return;
    }

    // пока выход открыт, передышка не заканчивается: игрок сам решает
    if (this.evacOpen) return;

    this.breakTimer -= dt;
    if (this.breakTimer <= 0) {
      this.betweenWaves = false;
      this.startNextWave();
    }
  }

  /** Открыть выход эвакуации на текущей волне. */
  openEvac() {
    this.evacOpen = true;
    this.evacTaken = this.wave;
    this.evac.show();
    this.ui.setEvacOpen(true, { wave: this.wave, money: this.matchMoney });
    this.ui.toast(`ВОЛНА ${this.wave}: ВЫХОД ОТКРЫТ`, 3);
    this.audio.waveStart();
  }

  /** Закрыть выход и идти дальше. */
  skipEvac() {
    if (!this.evacOpen) return;
    this.evacOpen = false;
    this.evac.hide();
    this.ui.setEvacOpen(false);
    this.betweenWaves = false;
    this.breakTimer = 0.6;
  }

  /** Уйти через эвакуацию: деньги целиком, инвентарь остаётся. */
  extract() {
    if (this.state !== 'playing') return;
    const money = Math.floor(this.matchMoney);
    this.wallet = saveWallet(this.wallet + money);
    this.inventory = saveInventory(this.matchInventory);
    this.endRun('extracted', money);
  }

  /** Купить предмет в лобби. */
  buyShopItem(key) {
    const result = buyItem(this.wallet, this.inventory, key);
    if (!result.ok) {
      this.ui.toast(result.reason === 'не хватает метровалюты' ? 'НЕ ХВАТАЕТ МЕТРОВАЛЮТЫ' : result.reason, 1.8);
      return false;
    }
    this.wallet = saveWallet(result.wallet);
    this.inventory = saveInventory(result.inventory);
    this.ui.setShop(this.wallet, this.inventory);
    this.ui.setLobbyWallet(this.wallet);
    this.ui.toast(`${result.item.label.toUpperCase()} КУПЛЕН`, 1.4);
    return true;
  }

  /** Применить предмет в бою. */
  useItem(key) {
    if (this.state !== 'playing') return false;
    if ((this.matchInventory[key] || 0) <= 0) {
      this.ui.toast(key === 'medkit' ? 'НЕТ АПТЕЧЕК' : 'НЕТ ЭНЕРГЕТИКОВ', 1.2);
      return false;
    }
    if (key === 'medkit') {
      const healed = this.player.heal(CONFIG.shop.medkit.heal);
      if (healed < 1) {
        this.ui.toast('HP ПОЛНОЕ', 1.1);
        return false;
      }
      this.matchInventory.medkit -= 1;
      this.ui.toast(`АПТЕЧКА +${Math.round(healed)} HP`, 1.2);
      this.audio.pickup();
      this.syncHUD();
      return true;
    }
    const added = this.player.addEnergy(CONFIG.shop.energy.charge);
    if (added < 1) {
      this.ui.toast('ШКАЛА ПОЛНАЯ', 1.1);
      return false;
    }
    this.matchInventory.energy -= 1;
    this.ui.toast(`ЭНЕРГЕТИК +${Math.round(added)}`, 1.2);
    this.audio.pickup();
    this.syncHUD();
    return true;
  }

  startNextWave() {
    this.wave += 1;
    this.evacTaken = 0;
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
    if (input.hasAction('knifeSkin')) this.setKnifeSkin();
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

    // неоновый нож поджигает цель: 10 урона в секунду и зараза в радиусе метра
    const perk = this.knifePerk();
    if (perk.burn) {
      const fresh = hit.enemy.ignite(K.burnTime);
      const p = new THREE.Vector3(hit.enemy.pos.x, hit.enemy.def.centerY, hit.enemy.pos.z);
      this.effects.flash(p, { color: 0x2f6bff, size: 2.4, life: 0.2 });
      this.effects.burst(p, { count: 14, color: 0x49d7ff, speed: 4.5, size: 0.3, life: 0.45, gravity: -1.2 });
      if (fresh) this.ui.toast('НЕОНОВЫЙ ОЖОГ', 0.9);
    }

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

    const fps = perf.frames / Math.max(0.001, perf.acc);
    perf.lastFps = fps;
    perf.frames = 0;
    perf.acc = 0;

    if (settings.showFps) this.ui.setFps(fps);
    if (this.state !== 'playing') return;

    // «губернатор»: плавно подстраиваем разрешение, чтобы не было просадок
    if (fps < 48) {
      perf.slow += 1;
      perf.fast = 0;
    } else if (fps > 57) {
      perf.fast += 1;
      perf.slow = 0;
    } else {
      perf.slow = 0;
      perf.fast = 0;
    }

    if (perf.slow >= 2 && perf.scale > 0.5) {
      perf.scale = Math.max(0.5, perf.scale - 0.1);
      perf.slow = 0;
      this.applyRenderScale();
    } else if (perf.fast >= 4 && perf.scale < 1) {
      perf.scale = Math.min(1, perf.scale + 0.05);
      perf.fast = 0;
      this.applyRenderScale();
    }
  }

  /** Разрешение рендера: держим фиксированный бюджет пикселей, а не DPR устройства. */
  applyRenderScale() {
    if (!this.renderer) return;
    const w = Math.max(1, window.innerWidth || 1);
    const h = Math.max(1, window.innerHeight || 1);
    const dpr = Math.min(window.devicePixelRatio || 1, this.quality.maxDpr || 1.5);
    const budget = (this.quality.pixelBudget || 1200000) * this.perf.scale;
    const fit = Math.sqrt(budget / (w * h));
    const ratio = Math.max(0.55, Math.min(dpr, fit));
    if (Math.abs(ratio - (this.perf.lastPixelRatio || 0)) > 0.01) {
      this.renderer.setPixelRatio(ratio);
      this.perf.lastPixelRatio = ratio;
      this.updateQualityHint();
    }
  }

  autoDetectQuality() {
    const fps = this.perf.lastFps || 60;
    const suggested = fps < 42 ? 'low' : fps < 54 ? 'medium' : 'high';
    this.applyQuality(suggested, { silent: true });
    this.ui.syncSettingsUI();
    this.ui.toast(`Графика: ${this.quality.label.toLowerCase()} · ${Math.round(fps)} FPS`, 2.2);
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
    const money = killReward(enemy.type, this.wave);
    this.matchMoney += money;
    this.audio.kill();
    this.ui.addKill(
      `${enemy.def.label || 'Робот'} <b>+${money}${CONFIG.economy.currency}</b>${headshot ? ' ✦' : ''}`,
    );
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

  /**
   * Способность выбранного ножа.
   * Скорость, баннихоп и поджог работают, только пока нож в руках;
   * ускоренная перезарядка — свойство самого ножа, она полезна и с автоматом.
   */
  knifePerk() {
    const skin = knifeSkin(settings.knifeSkin);
    const inHand = this.weapon.isMelee;
    return {
      skin,
      reload: skin.reload || 1,
      speed: inHand ? skin.speed || 1 : 1,
      airStrafe: inHand && !!skin.airStrafe,
      holdJump: inHand && !!skin.holdJump,
      burn: inHand && !!skin.burn,
    };
  }

  /** Смена скина ножа: без аргумента — следующий по кругу. */
  setKnifeSkin(key) {
    let next = key;
    if (!next) {
      const index = KNIFE_SKIN_KEYS.indexOf(settings.knifeSkin);
      next = KNIFE_SKIN_KEYS[(index + 1) % KNIFE_SKIN_KEYS.length];
    }
    const skin = knifeSkin(next);
    settings.knifeSkin = skin.key;
    saveSettings();
    this.weapon.setKnifeSkin(skin.key);
    if (this.lobby) this.lobby.setSkin(skin.key);
    this.ui.setKnifeSkin(skin.key, skin.label, skin.perkTitle);
    this.ui.toast(`НОЖ: ${skin.label.toUpperCase()} — ${skin.perkTitle.toUpperCase()}`, 1.8);
    return skin.key;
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
      money: Math.floor(this.matchMoney),
      energy: this.player.energy,
      maxEnergy: CONFIG.energy.max,
      energyThreshold: CONFIG.energy.boostThreshold,
      energyBoosted: this.player.energyBoosted,
      medkits: this.matchInventory.medkit,
      energyDrinks: this.matchInventory.energy,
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
    this.ui.setQuickOpen(false);
    this.input.setLookEnabled(true);
    this.audio.unlock();
    this.audio.startAmbient();

    this.player.reset();
    this.weapon.reset();
    this.weapon.reloadSpeed = 1;
    this.weaponShown = this.weapon.current;
    this.ui.setWeapon(this.weapon.name, this.weapon.isMelee);
    this.enemies.reset();
    this.effects.reset();
    this.evac.hide();
    this.evacOpen = false;
    this.evacTaken = 0;
    this.ui.setEvacOpen(false);

    // купленное в лобби берём с собой; тратится из матчевой копии
    this.inventory = loadInventory();
    this.matchInventory = { medkit: this.inventory.medkit, energy: this.inventory.energy };
    this.matchMoney = 0;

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
    if (settings.gyro.enabled) {
      if (!this.gyro.enabled) this.resumeGyro();
      this.gyro.recenter();
    }
    applyTouchLayout();
    this.startNextWave();
  }

  pause() {
    if (this.state !== 'playing') return;
    this.ui.setQuickOpen(false);
    this.input.setLookEnabled(true);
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

  /** Поднимает датчик, если он был включён в настройках (без запроса железа заново). */
  async resumeGyro() {
    if (!this.gyro.supported || this.gyro.enabled) return this.gyro.enabled;
    this.gyro.setStrength(settings.gyro.strength);
    this.gyro.setInvert(settings.gyro.invert);
    this.gyro.setSmoothing(settings.gyro.smoothing);
    const ok = await this.gyro.enable();
    if (!ok) {
      // на iOS разрешение выдаётся только по нажатию: настройку не сбрасываем,
      // попробуем ещё раз при старте боя (это уже жест игрока)
      return false;
    }
    this.gyroCheckTimer = 3;
    return true;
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
    this.gyro.setInvert(settings.gyro.invert);
    this.gyro.setSmoothing(settings.gyro.smoothing);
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
    if (this.state === 'over' || this.state === 'extracted') return;
    // убили: на руках остаётся только 5% нафармленного, инвентарь в матче сгорает
    const kept = deathReward(this.matchMoney);
    this.wallet = saveWallet(this.wallet + kept);
    this.inventory = saveInventory({ medkit: 0, energy: 0 });
    this.matchInventory = { medkit: 0, energy: 0 };
    this.endRun('dead', kept);
  }

  /** Общий финал вылазки: экран результатов, рекорды, статистика. */
  endRun(reason, money) {
    this.state = reason === 'extracted' ? 'extracted' : 'over';
    this.evac.hide();
    this.evacOpen = false;
    this.ui.setEvacOpen(false);
    this.input.setEnabled(false);
    this.input.releaseLock();
    this.audio.stopAmbient();
    this.ui.setTouchVisible(false);
    this.ui.showResults({
      wave: this.wave,
      score: this.score,
      kills: this.kills,
      reason,
      money,
      matchMoney: Math.floor(this.matchMoney),
      wallet: this.wallet,
    });
    this.ui.setLobbyWallet(this.wallet);
    this.ui.setShop(this.wallet, this.inventory);
    if (this.score > this.best) {
      this.best = this.score;
      saveBest(this.best);
      this.ui.setBest(this.best);
    }
    this.ui.setLobbyStats(recordRun({ wave: this.wave, kills: this.kills, score: this.score }));
    this.ui.showScreen('over');
  }

  toMenu() {
    this.ui.setQuickOpen(false);
    this.input.setLookEnabled(true);
    this.state = 'menu';
    this.input.setEnabled(false);
    this.input.releaseLock();
    this.audio.stopAmbient();
    this.enemies.reset();
    this.evac.hide();
    this.evacOpen = false;
    this.ui.setEvacOpen(false);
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
    // текстуры из public/textures: если файлов нет — остаются процедурные,
    // поэтому запуск не ждёт загрузку и ничего не ломается
    loadTexturePack().then((loaded) => {
      if (loaded.length) console.info(`текстурпак: ${loaded.join(', ')}`);
    });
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
