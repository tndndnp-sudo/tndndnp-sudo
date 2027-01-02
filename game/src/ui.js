import { CONFIG, settings } from './config.js';

const $ = (id) => document.getElementById(id);

/** Всё общение с DOM: HUD, тосты, экраны, настройки, прицел. */
export class UI {
  constructor() {
    this.hud = $('hud');
    this.menu = $('menu');
    this.pause = $('pause');
    this.over = $('over');
    this.loader = $('loader');

    this.waveValue = $('waveValue');
    this.scoreValue = $('scoreValue');
    this.waveProgress = $('waveProgress');
    this.hpValue = $('hpValue');
    this.hpBar = $('hpBar');
    this.hpVital = this.hpBar ? this.hpBar.closest('.vital') : null;
    this.moneyValue = $('moneyValue');
    this.energyValue = $('energyValue');
    this.energyBar = $('energyBar');
    this.energyMark = $('energyMark');
    this.energyVital = $('energyVital');
    this.medCount = $('medCount');
    this.energyCount = $('energyCount');
    this.useMedBtn = $('useMedBtn');
    this.useEnergyBtn = $('useEnergyBtn');
    this.evacPrompt = $('evacPrompt');
    this.evacSub = $('evacSub');
    this.lobbyWallet = $('lobbyWallet');
    this.lobbyWallet2 = $('lobbyWallet2');
    this.lobbyCharName = $('lobbyCharName');
    this.lobbyCharClass = $('lobbyCharClass');
    this.gearMed = $('gearMed');
    this.gearEnergy = $('gearEnergy');
    this.lobbyShopBtn = $('lobbyShopBtn');
    this.lobbySpecIds = {
      hp: $('statHp'),
      walk: $('statWalk'),
      sprint: $('statSprint'),
      jump: $('statJump'),
      rifle: $('statRifle'),
      knife: $('statKnife'),
      energy: $('statEnergy'),
      evac: $('statEvac'),
    };
    this.ammoValue = $('ammoValue');
    this.ammoBar = $('ammoBar');
    this.ammoBlock = $('ammoBlock');
    this.ammoMax = document.querySelector('.ammo-max');
    this.reloadHint = $('reloadHint');
    this.crosshair = $('crosshair');
    this.hitmarker = $('hitmarker');
    this.damageFlashEl = $('damageFlash');
    this.toastEl = $('toast');
    this.killFeedEl = $('killFeed');
    this.bestValue = $('bestValue');
    this.bestValue2 = $('bestValue2');

    this.finalWave = $('finalWave');
    this.finalScore = $('finalScore');
    this.finalKills = $('finalKills');
    this.finalMoney = $('finalMoney');
    this.finalMoneyLabel = $('finalMoneyLabel');
    this.finalWallet = $('finalWallet');
    this.overTitle = $('overTitle');
    this.overNote = $('overNote');

    // магазин
    this.shopWallet = $('shopWallet');
    this.medPrice = $('medPrice');
    this.energyPrice = $('energyPrice');
    this.medStock = $('medStock');
    this.energyStock = $('energyStock');
    this.shopButtons = Array.prototype.slice.call(document.querySelectorAll('[data-shop-buy]'));

    this.touch = $('touch');

    // настройки
    this.settingsPanel = $('settingsPanel');
    this.pauseSettingsHost = $('pauseSettingsHost');
    this.panelHome = this.settingsPanel
      ? { parent: this.settingsPanel.parentNode, next: this.settingsPanel.nextSibling }
      : null;
    this.sensInput = $('sensInput');
    this.sensValue = $('sensValue');
    this.qualitySelect = $('qualitySelect');
    this.gyroToggle = $('gyroToggle');
    this.gyroStrength = $('gyroStrength');
    this.gyroStrengthValue = $('gyroStrengthValue');
    this.gyroRecenterBtn = $('gyroRecenter');
    this.crossStyle = $('crossStyle');
    this.crossSize = $('crossSize');
    this.crossSizeValue = $('crossSizeValue');
    this.crossSwatches = $('crossSwatches');
    this.swatches = this.crossSwatches ? Array.from(this.crossSwatches.querySelectorAll('.swatch')) : [];
    this.buttonsScale = $('buttonsScale');
    this.buttonsScaleValue = $('buttonsScaleValue');
    this.layoutBtn = $('layoutBtn');

    // оружие, fps, обновления
    this.knifeSkinsHost = $('knifeSkins');
    this.knifeSkinBtn = $('knifeSkinBtn');
    this.weaponChip = $('weaponChip');
    this.weaponName = $('weaponName');
    this.weaponSwapHud = $('weaponSwapHud');
    this.knifeSwatches = this.knifeSkinsHost ? Array.from(this.knifeSkinsHost.querySelectorAll('.swatch')) : [];
    this.fpsCounter = $('fpsCounter');
    this.fpsToggle = $('fpsToggle');
    this.autoQualityBtn = $('autoQualityBtn');
    this.versionValue = $('versionValue');
    this.checkUpdateBtn = $('checkUpdateBtn');
    this.downloadUpdateBtn = $('downloadUpdateBtn');
    this.updateStatus = $('updateStatus');
    this.updateProgress = $('updateProgress');
    this.updateProgressBar = $('updateProgressBar');

    // быстрая настройка управления прямо в бою
    this.quick = $('quick');
    this.quickOpenBtn = $('hudSettings');
    this.quickCloseBtn = $('quickClose');
    this.qSens = $('qSens');
    this.qSensValue = $('qSensValue');
    this.qTouch = $('qTouch');
    this.qTouchValue = $('qTouchValue');
    this.qFireDrag = $('qFireDrag');
    this.qFireDragValue = $('qFireDragValue');
    this.qGyro = $('qGyro');
    this.qGyroStrength = $('qGyroStrength');
    this.qGyroStrengthValue = $('qGyroStrengthValue');
    this.qGyroSmooth = $('qGyroSmooth');
    this.qGyroSmoothValue = $('qGyroSmoothValue');
    this.qGyroInvert = $('qGyroInvert');
    this.qRecenter = $('qRecenter');
    this.qButtons = $('qButtons');

    // управление в меню/паузе
    this.touchLook = $('touchLook');
    this.touchLookValue = $('touchLookValue');
    this.fireDragLook = $('fireDragLook');
    this.fireDragLookValue = $('fireDragLookValue');
    this.gyroSmooth = $('gyroSmooth');
    this.gyroSmoothValue = $('gyroSmoothValue');
    this.gyroInvert = $('gyroInvert');
    this.qualityHint = $('qualityHint');

    this.onSensitivity = null;
    this.onQuality = null;
    this.onGyroToggle = null;
    this.onGyroStrength = null;
    this.onGyroRecenter = null;
    this.onCrosshairChange = null;
    this.onButtonsScale = null;
    this.onLayoutOpen = null;
    this.onWeaponSwap = null;
    this.onKnifeSkin = null;
    this.onFpsToggle = null;
    this.onAutoQuality = null;
    this.onCheckUpdate = null;
    this.onDownloadUpdate = null;
    this.onLookChange = null;
    this.onGyroSmoothing = null;
    this.onGyroInvert = null;
    this.onQuickToggle = null;
    this.onSettingsOpen = null;

    // лобби: подписи, выдвижная панель, вкладки
    this.lobbyVersion = $('lobbyVersion');
    this.lobbyQuality = $('lobbyQuality');
    this.lobbyGyro = $('lobbyGyro');
    this.lobbySens = $('lobbySens');
    this.lobbyInput = $('lobbyInput');
    this.lobbyRuns = $('lobbyRuns');
    this.lobbyBestWave = $('lobbyBestWave');
    this.lobbyKills = $('lobbyKills');
    this.lobbyLastRun = $('lobbyLastRun');
    this.lobbyWeapon = $('lobbyWeapon');
    this.lobbyPerk = $('lobbyPerk');
    this.lobbyPerkText = $('lobbyPerkText');
    this.drawer = $('settingsDrawer');
    this.drawerTitle = $('drawerTitle');
    this.drawerCloseBtn = $('drawerClose');
    this.drawerBackdrop = $('drawerBackdrop');
    this.drawerTabs = Array.prototype.slice.call(document.querySelectorAll('[data-drawer]'));
    this.pauseSettingsBtn = $('pauseSettingsBtn');
    this.settingsGroups = this.settingsPanel
      ? Array.prototype.slice.call(this.settingsPanel.querySelectorAll('.settings-group'))
      : [];
    this.footHint = $('footHint');

    this.hitTimer = 0;
    this.hudCache = {};
    this.flashValue = 0;
    this.toastTimer = 0;
    this.lastGap = -1;

    this.bindSettings();
    this.bindLobby();
    this.applyCrosshair();
  }

  // ---------------- настройки ----------------

  bindSettings() {
    if (this.sensInput) {
      this.sensInput.addEventListener('input', (e) => {
        this.emitSensitivity((Number(e.target.value) || 100) / 100);
      });
    }

    if (this.qualitySelect) {
      this.qualitySelect.addEventListener('change', (e) => {
        if (this.onQuality) this.onQuality(e.target.value);
      });
    }

    if (this.gyroToggle) {
      this.gyroToggle.addEventListener('change', (e) => {
        if (this.onGyroToggle) this.onGyroToggle(!!e.target.checked);
      });
    }

    if (this.gyroStrength) {
      this.gyroStrength.addEventListener('input', (e) => {
        this.emitGyroStrength((Number(e.target.value) || 100) / 100);
      });
    }

    if (this.gyroRecenterBtn) {
      this.gyroRecenterBtn.addEventListener('click', () => {
        if (this.onGyroRecenter) this.onGyroRecenter();
      });
    }

    if (this.crossStyle) {
      this.crossStyle.addEventListener('change', (e) => {
        if (this.onCrosshairChange) this.onCrosshairChange({ style: e.target.value });
      });
    }

    if (this.crossSize) {
      this.crossSize.addEventListener('input', (e) => {
        const percent = Number(e.target.value) || 100;
        if (this.crossSizeValue) this.crossSizeValue.textContent = `${percent}%`;
        if (this.onCrosshairChange) this.onCrosshairChange({ size: percent / 100 });
      });
    }

    for (const swatch of this.swatches) {
      swatch.addEventListener('click', () => {
        if (this.onCrosshairChange) this.onCrosshairChange({ color: swatch.dataset.color });
      });
    }

    if (this.buttonsScale) {
      this.buttonsScale.addEventListener('input', (e) => {
        const percent = Number(e.target.value) || 100;
        if (this.buttonsScaleValue) this.buttonsScaleValue.textContent = `${percent}%`;
        if (this.onButtonsScale) this.onButtonsScale(percent / 100);
      });
    }

    if (this.layoutBtn) {
      this.layoutBtn.addEventListener('click', () => {
        if (this.onLayoutOpen) this.onLayoutOpen();
      });
    }

    if (this.weaponSwapHud) {
      this.weaponSwapHud.addEventListener('click', (e) => {
        e.preventDefault();
        if (this.onWeaponSwap) this.onWeaponSwap();
      });
    }

    for (const swatch of this.knifeSwatches) {
      swatch.addEventListener('click', () => {
        if (this.onKnifeSkin) this.onKnifeSkin(swatch.dataset.knifeSkin);
      });
    }

    if (this.knifeSkinBtn) {
      this.knifeSkinBtn.addEventListener('click', () => {
        if (this.onKnifeSkin) this.onKnifeSkin();
      });
    }

    if (this.fpsToggle) {
      this.fpsToggle.addEventListener('change', (e) => {
        if (this.onFpsToggle) this.onFpsToggle(!!e.target.checked);
      });
    }

    if (this.autoQualityBtn) {
      this.autoQualityBtn.addEventListener('click', () => {
        if (this.onAutoQuality) this.onAutoQuality();
      });
    }

    if (this.checkUpdateBtn) {
      this.checkUpdateBtn.addEventListener('click', () => {
        if (this.onCheckUpdate) this.onCheckUpdate();
      });
    }

    if (this.downloadUpdateBtn) {
      this.downloadUpdateBtn.addEventListener('click', () => {
        if (this.onDownloadUpdate) this.onDownloadUpdate();
      });
    }

    // --- быстрая панель в бою ---
    if (this.quickOpenBtn) {
      this.quickOpenBtn.addEventListener('click', () => this.toggleQuick());
    }
    if (this.quickCloseBtn) {
      this.quickCloseBtn.addEventListener('click', () => this.setQuickOpen(false));
    }
    if (this.qRecenter) {
      this.qRecenter.addEventListener('click', () => {
        if (this.onGyroRecenter) this.onGyroRecenter();
      });
    }
    if (this.qButtons) {
      this.qButtons.addEventListener('click', () => {
        this.setQuickOpen(false);
        if (this.onLayoutOpen) this.onLayoutOpen();
      });
    }

    const bindPair = (slider, output, handler, divisor = 100, digits = 2) => {
      if (!slider) return;
      const show = (raw) => {
        const value = Number(raw) / divisor;
        if (output) output.textContent = value.toFixed(digits);
        return value;
      };
      slider.addEventListener('input', (e) => {
        const value = show(e.target.value);
        if (handler) handler(value);
      });
      show(slider.value);
    };

    bindPair(this.qSens, this.qSensValue, (v) => this.emitSensitivity(v));
    bindPair(this.touchLook, this.touchLookValue, (v) => this.emitLook({ touch: v }), 100, 1);
    bindPair(this.qTouch, this.qTouchValue, (v) => this.emitLook({ touch: v }), 100, 1);
    bindPair(this.qFireDrag, this.qFireDragValue, (v) => this.emitLook({ fireDrag: v }));
    bindPair(this.fireDragLook, this.fireDragLookValue, (v) => this.emitLook({ fireDrag: v }));
    bindPair(this.qGyroStrength, this.qGyroStrengthValue, (v) => this.emitGyroStrength(v));
    bindPair(this.gyroSmooth, this.gyroSmoothValue, (v) => this.emitGyroSmoothing(v));
    bindPair(this.qGyroSmooth, this.qGyroSmoothValue, (v) => this.emitGyroSmoothing(v));

    const bindToggle = (el, handler) => {
      if (!el) return;
      el.addEventListener('change', () => handler(!!el.checked));
    };
    bindToggle(this.qGyro, (v) => {
      if (this.onGyroToggle) this.onGyroToggle(v);
    });
    bindToggle(this.gyroInvert, (v) => this.emitGyroInvert(v));
    bindToggle(this.qGyroInvert, (v) => this.emitGyroInvert(v));
  }

  emitSensitivity(value) {
    this.setSensValue(value);
    if (this.onSensitivity) this.onSensitivity(value);
  }

  emitLook(patch) {
    if (this.onLookChange) this.onLookChange(patch);
  }

  emitGyroStrength(value) {
    this.setGyroStrengthValue(value);
    if (this.onGyroStrength) this.onGyroStrength(value);
  }

  emitGyroSmoothing(value) {
    this.setGyroSmoothValue(value);
    if (this.onGyroSmoothing) this.onGyroSmoothing(value);
  }

  emitGyroInvert(value) {
    if (this.gyroInvert) this.gyroInvert.checked = !!value;
    if (this.qGyroInvert) this.qGyroInvert.checked = !!value;
    if (this.onGyroInvert) this.onGyroInvert(value);
  }

  // ---------------- быстрая панель в бою ----------------

  get quickOpen() {
    return !!(this.quick && !this.quick.classList.contains('is-hidden'));
  }

  toggleQuick() {
    this.setQuickOpen(!this.quickOpen);
  }

  setQuickOpen(open) {
    if (!this.quick) return;
    this.quick.classList.toggle('is-hidden', !open);
    if (this.onQuickToggle) this.onQuickToggle(!!open);
  }

  // ---------------- оружие / fps / обновления ----------------

  /** Активный скин ножа: подсвечивает выбранный кружок и подпись кнопки. */
  setKnifeSkin(key, label, perkTitle) {
    for (const swatch of this.knifeSwatches) {
      swatch.classList.toggle('active', swatch.dataset.knifeSkin === key);
    }
    if (this.knifeSkinBtn && label) this.knifeSkinBtn.textContent = `НОЖ: ${label.toUpperCase()} · K`;
    if (label) this.setLobbyWeapon(label.toUpperCase());
    if (perkTitle) {
      const skin = this.knifeSwatches.find((s) => s.dataset.knifeSkin === key);
      this.setLobbyPerk(perkTitle, skin ? skin.dataset.perk : '');
    }
  }

  /** Подпись способности выбранного ножа в лобби. */
  setLobbyPerk(title, text) {
    if (this.lobbyPerk && title) this.lobbyPerk.textContent = title;
    if (this.lobbyPerkText && text) this.lobbyPerkText.textContent = text;
  }

  setWeapon(name, isMelee) {
    if (this.weaponName) this.weaponName.textContent = name;
    if (this.weaponChip) this.weaponChip.classList.toggle('knife', !!isMelee);
  }

  setFpsVisible(visible) {
    if (this.fpsCounter) this.fpsCounter.classList.toggle('is-hidden', !visible);
    if (this.fpsToggle) this.fpsToggle.checked = !!visible;
  }

  setFps(value) {
    if (this.fpsCounter) this.fpsCounter.textContent = `${Math.max(0, Math.round(value))} FPS`;
  }

  setVersion(version) {
    if (this.versionValue) this.versionValue.textContent = `v${version}`;
    if (this.lobbyVersion) this.lobbyVersion.textContent = `v${version}`;
  }

  /** Отрисовка состояния апдейтера (см. updater.js). */
  setUpdateState(state) {
    if (!state) return;
    const { status, message, update, progress } = state;

    if (this.updateStatus) {
      this.updateStatus.textContent = message || '';
      this.updateStatus.classList.toggle('ok', status === 'latest' || status === 'installing');
      this.updateStatus.classList.toggle('err', status === 'error');
    }

    if (this.updateProgress) this.updateProgress.classList.toggle('is-hidden', status !== 'downloading');
    if (this.updateProgressBar) {
      this.updateProgressBar.style.width = `${Math.round(Math.max(0, Math.min(1, progress || 0)) * 100)}%`;
    }

    if (this.downloadUpdateBtn) {
      const show = !!update && (status === 'available' || status === 'error' || status === 'external');
      this.downloadUpdateBtn.classList.toggle('is-hidden', !show);
      this.downloadUpdateBtn.textContent = update ? `СКАЧАТЬ v${update.version}` : 'СКАЧАТЬ';
      this.downloadUpdateBtn.disabled = status === 'checking' || status === 'downloading';
    }

    if (this.checkUpdateBtn) {
      this.checkUpdateBtn.disabled = status === 'checking' || status === 'downloading';
      this.checkUpdateBtn.textContent = status === 'checking' ? 'ПРОВЕРЯЕМ…' : 'ПРОВЕРИТЬ';
    }
  }

  setSensValue(value) {
    const text = Number(value).toFixed(2);
    if (this.lobbySens) this.lobbySens.textContent = text;
    if (this.sensValue) this.sensValue.textContent = text;
    if (this.qSensValue) this.qSensValue.textContent = text;
    if (this.sensInput) this.sensInput.value = String(Math.round(value * 100));
    if (this.qSens) this.qSens.value = String(Math.round(value * 100));
  }

  setGyroStrengthValue(value) {
    const text = Number(value).toFixed(2);
    if (this.gyroStrengthValue) this.gyroStrengthValue.textContent = text;
    if (this.qGyroStrengthValue) this.qGyroStrengthValue.textContent = text;
    if (this.gyroStrength) this.gyroStrength.value = String(Math.round(value * 100));
    if (this.qGyroStrength) this.qGyroStrength.value = String(Math.round(value * 100));
  }

  setGyroSmoothValue(value) {
    const text = Number(value).toFixed(2);
    if (this.gyroSmoothValue) this.gyroSmoothValue.textContent = text;
    if (this.qGyroSmoothValue) this.qGyroSmoothValue.textContent = text;
    if (this.gyroSmooth) this.gyroSmooth.value = String(Math.round(value * 100));
    if (this.qGyroSmooth) this.qGyroSmooth.value = String(Math.round(value * 100));
  }

  setTouchLookValue(value) {
    if (this.touchLookValue) this.touchLookValue.textContent = Number(value).toFixed(1);
    if (this.qTouchValue) this.qTouchValue.textContent = Number(value).toFixed(1);
    if (this.touchLook) this.touchLook.value = String(Math.round(value * 100));
    if (this.qTouch) this.qTouch.value = String(Math.round(value * 100));
  }

  setFireDragValue(value) {
    const text = Number(value).toFixed(2);
    if (this.fireDragLookValue) this.fireDragLookValue.textContent = text;
    if (this.qFireDragValue) this.qFireDragValue.textContent = text;
    if (this.fireDragLook) this.fireDragLook.value = String(Math.round(value * 100));
    if (this.qFireDrag) this.qFireDrag.value = String(Math.round(value * 100));
  }

  setQualityHint(text) {
    if (this.qualityHint) this.qualityHint.textContent = text || '';
  }

  /** Подтягивает значения контролов из settings. */
  syncSettingsUI() {
    const cfg = settings;
    if (this.qualitySelect) this.qualitySelect.value = cfg.quality;
    this.setSensValue(cfg.sensitivity);
    this.setGyroStrengthValue(cfg.gyro.strength);
    this.setGyroSmoothValue(cfg.gyro.smoothing);
    this.setTouchLookValue(cfg.look.touch);
    this.setFireDragValue(cfg.look.fireDrag);
    if (this.gyroToggle) this.gyroToggle.checked = !!cfg.gyro.enabled;
    if (this.qGyro) this.qGyro.checked = !!cfg.gyro.enabled;
    if (this.gyroInvert) this.gyroInvert.checked = !!cfg.gyro.invert;
    if (this.qGyroInvert) this.qGyroInvert.checked = !!cfg.gyro.invert;
    if (this.crossStyle) this.crossStyle.value = cfg.crosshair.style;
    if (this.crossSize) this.crossSize.value = String(Math.round(cfg.crosshair.size * 100));
    if (this.crossSizeValue) this.crossSizeValue.textContent = `${Math.round(cfg.crosshair.size * 100)}%`;
    if (this.buttonsScale) this.buttonsScale.value = String(Math.round(cfg.layout.scale * 100));
    if (this.buttonsScaleValue) this.buttonsScaleValue.textContent = `${Math.round(cfg.layout.scale * 100)}%`;
    if (this.fpsToggle) this.fpsToggle.checked = !!cfg.showFps;
    this.syncLobbyMeta();
    this.applyCrosshair();
  }

  applyCrosshair() {
    if (!this.crosshair) return;
    const cfg = settings.crosshair;
    this.crosshair.dataset.style = cfg.style;
    this.crosshair.style.setProperty('--ch-color', cfg.color);
    this.crosshair.style.setProperty('--ch-scale', String(cfg.size));
    for (const swatch of this.swatches) {
      const same = String(swatch.dataset.color).toLowerCase() === String(cfg.color).toLowerCase();
      swatch.classList.toggle('active', same);
    }
  }

  setGyroToggle(value) {
    if (this.gyroToggle) this.gyroToggle.checked = !!value;
  }

  setBest(value) {
    if (this.bestValue) this.bestValue.textContent = String(value);
    if (this.bestValue2) this.bestValue2.textContent = String(value);
  }

  // ---------------- экраны ----------------

  // ---------------- лобби ----------------

  bindLobby() {
    for (const btn of this.shopButtons) {
      btn.addEventListener('click', () => {
        if (this.onShopBuy) this.onShopBuy(btn.dataset.shopBuy);
      });
    }
    if (this.useMedBtn) {
      this.useMedBtn.addEventListener('click', () => {
        if (this.onUseItem) this.onUseItem('medkit');
      });
    }
    if (this.useEnergyBtn) {
      this.useEnergyBtn.addEventListener('click', () => {
        if (this.onUseItem) this.onUseItem('energy');
      });
    }
    for (const tab of this.drawerTabs) {
      tab.addEventListener('click', () => this.openDrawer(tab.dataset.drawer));
    }
    if (this.drawerCloseBtn) this.drawerCloseBtn.addEventListener('click', () => this.closeDrawer());
    if (this.pauseSettingsBtn) {
      this.pauseSettingsBtn.addEventListener('click', () => {
        if (this.onSettingsOpen) this.onSettingsOpen('controls');
        else this.openDrawer('controls');
      });
    }
    if (this.drawerBackdrop) this.drawerBackdrop.addEventListener('click', () => this.closeDrawer());
    const dup = document.getElementById('knifeSkinBtnInDrawer');
    if (dup) {
      dup.addEventListener('click', () => {
        if (this.onKnifeSkin) this.onKnifeSkin();
      });
    }
  }

  /** Открывает панель настроек и оставляет в ней только нужный раздел. */
  openDrawer(tab) {
    if (!this.drawer) return;
    this.drawer.classList.remove('is-hidden');
    for (const group of this.settingsGroups) {
      const matches = !tab || group.dataset.tab === tab;
      group.hidden = !matches;
      if (matches) group.open = true;
    }
    for (const btn of this.drawerTabs) {
      btn.classList.toggle('active', !!tab && btn.dataset.drawer === tab);
    }
    if (this.drawerTitle) {
      const titles = {
        controls: 'УПРАВЛЕНИЕ',
        view: 'ПРИЦЕЛ И НОЖ',
        graphics: 'ГРАФИКА',
        shop: 'МАГАЗИН',
        updates: 'ОБНОВЛЕНИЯ',
      };
      this.drawerTitle.textContent = titles[tab] || 'НАСТРОЙКИ';
    }
    if (this.footHint) {
      this.footHint.textContent = 'Настройки сохраняются сами';
    }
    this.syncSettingsUI();
  }

  closeDrawer() {
    if (!this.drawer) return;
    this.drawer.classList.add('is-hidden');
    for (const btn of this.drawerTabs) btn.classList.remove('active');
    for (const group of this.settingsGroups) group.hidden = false;
  }

  get drawerOpen() {
    return !!(this.drawer && !this.drawer.classList.contains('is-hidden'));
  }

  /** Подписи в лобби: качество, гироскоп, чувствительность, ввод. */
  syncLobbyMeta() {
    const cfg = settings;
    const qualityLabels = { auto: 'АВТО', low: 'БЫСТРО', medium: 'СРЕДНЕ', high: 'ВЫСОКО' };
    if (this.lobbyQuality) this.lobbyQuality.textContent = qualityLabels[cfg.quality] || 'АВТО';
    if (this.lobbyGyro) this.lobbyGyro.textContent = cfg.gyro.enabled ? 'ВКЛ' : 'ВЫКЛ';
    if (this.lobbySens) this.lobbySens.textContent = Number(cfg.sensitivity).toFixed(2);
  }

  setLobbyInput(isTouch) {
    if (this.lobbyInput) this.lobbyInput.textContent = isTouch ? 'КАСАНИЕ' : 'МЫШЬ И КЛАВИША';
  }

  setLobbyWeapon(text) {
    if (this.lobbyWeapon && text) this.lobbyWeapon.textContent = text;
  }

  /** Статистика из localStorage: выходы, лучшая волна, убийства, последний бой. */
  setLobbyStats(stats) {
    if (!stats) return;
    if (this.lobbyRuns) this.lobbyRuns.textContent = `${stats.runs} ВЫХОДОВ`;
    if (this.lobbyBestWave) this.lobbyBestWave.textContent = String(stats.bestWave || 0);
    if (this.lobbyKills) this.lobbyKills.textContent = String(stats.kills || 0);
    if (this.lobbyLastRun) {
      this.lobbyLastRun.textContent = stats.runs
        ? `ВОЛНА ${stats.lastWave || 0} · ${stats.lastScore || 0}`
        : '—';
    }
  }

  showScreen(name) {
    const map = { menu: this.menu, pause: this.pause, over: this.over };
    for (const key of Object.keys(map)) {
      if (!map[key]) continue;
      map[key].classList.toggle('is-hidden', key !== name);
    }

    // панель настроек переезжает в тот экран, который сейчас открыт
    if (this.settingsPanel) {
      if (name === 'pause' && this.pauseSettingsHost) {
        this.pauseSettingsHost.appendChild(this.settingsPanel);
      } else if (this.panelHome && this.panelHome.parent) {
        this.panelHome.parent.insertBefore(this.settingsPanel, this.panelHome.next);
      }
      if (name) this.syncSettingsUI();
    }
    this.closeDrawer();
    if (name === 'menu') this.syncLobbyMeta();
  }

  setHudVisible(visible) {
    if (this.hud) this.hud.classList.toggle('is-hidden', !visible);
  }

  setTouchVisible(visible) {
    if (this.touch) this.touch.classList.toggle('is-hidden', !visible);
  }

  hideLoader() {
    if (!this.loader) return;
    this.loader.classList.add('hide');
    setTimeout(() => this.loader && this.loader.remove(), 400);
  }

  // ---------------- HUD ----------------

  updateHUD(state) {
    // каждый HUD-кадр пишем в DOM только изменившиеся значения: лишние записи
    // в стили заставляют WebView пересчитывать раскладку и роняют FPS на телефоне
    const cache = this.hudCache;

    if (cache.wave !== state.wave) {
      cache.wave = state.wave;
      if (this.waveValue) this.waveValue.textContent = String(state.wave);
    }
    if (cache.score !== state.score) {
      cache.score = state.score;
      if (this.scoreValue) this.scoreValue.textContent = String(state.score);
    }

    const money = Math.max(0, Math.floor(state.money || 0));
    if (cache.money !== money) {
      cache.money = money;
      if (this.moneyValue) this.moneyValue.textContent = String(money);
    }

    const hpFrac = Math.max(0, state.health / state.maxHealth);
    const hpRounded = Math.round(hpFrac * 200) / 200;
    if (cache.hpFrac !== hpRounded) {
      cache.hpFrac = hpRounded;
      if (this.hpBar) this.hpBar.style.width = `${hpFrac * 100}%`;
      if (this.hpVital) this.hpVital.classList.toggle('low', hpFrac <= 0.35);
    }
    const hpValue = String(Math.max(0, Math.ceil(state.health)));
    if (cache.hpValue !== hpValue) {
      cache.hpValue = hpValue;
      if (this.hpValue) this.hpValue.textContent = hpValue;
    }

    // шкала энергетиков: 0..200, ускорение — только выше красной отметки
    const maxEnergy = state.maxEnergy || 200;
    const energyFrac = Math.max(0, Math.min(1, (state.energy || 0) / maxEnergy));
    const energyRounded = Math.round(energyFrac * 200) / 200;
    if (cache.energyFrac !== energyRounded) {
      cache.energyFrac = energyRounded;
      if (this.energyBar) this.energyBar.style.width = `${energyFrac * 100}%`;
    }
    if (cache.energyBoosted !== !!state.energyBoosted) {
      cache.energyBoosted = !!state.energyBoosted;
      if (this.energyVital) this.energyVital.classList.toggle('boosted', !!state.energyBoosted);
    }
    const energyValue = String(Math.max(0, Math.round(state.energy || 0)));
    if (cache.energyValue !== energyValue) {
      cache.energyValue = energyValue;
      if (this.energyValue) this.energyValue.textContent = energyValue;
    }
    if (state.energyThreshold != null) this.setEnergyThreshold(state.energyThreshold);

    const medkits = Math.max(0, state.medkits || 0);
    if (cache.medkits !== medkits) {
      cache.medkits = medkits;
      if (this.medCount) this.medCount.textContent = String(medkits);
      if (this.useMedBtn) this.useMedBtn.classList.toggle('empty', medkits <= 0);
    }
    const drinks = Math.max(0, state.energyDrinks || 0);
    if (cache.drinks !== drinks) {
      cache.drinks = drinks;
      if (this.energyCount) this.energyCount.textContent = String(drinks);
      if (this.useEnergyBtn) this.useEnergyBtn.classList.toggle('empty', drinks <= 0);
    }

    const melee = !!state.weaponIsMelee;
    if (cache.ammoKey !== `${melee}:${state.ammo}:${state.magSize}`) {
      cache.ammoKey = `${melee}:${state.ammo}:${state.magSize}`;
      if (this.ammoValue) this.ammoValue.textContent = melee ? '∞' : String(state.ammo);
      if (this.ammoMax) this.ammoMax.textContent = melee ? '' : `/ ${state.magSize}`;
      if (this.ammoBar) this.ammoBar.style.width = melee ? '100%' : `${(state.ammo / state.magSize) * 100}%`;
      if (this.ammoBlock) this.ammoBlock.classList.toggle('empty', !melee && state.ammo === 0);
    }

    if (cache.reloadHint !== state.showReloadHint) {
      cache.reloadHint = state.showReloadHint;
      if (this.reloadHint) this.reloadHint.classList.toggle('is-hidden', !state.showReloadHint);
    }

    if (this.waveProgress) {
      const done = Math.min(1, Math.max(0, state.waveClearedFraction));
      const rounded = Math.round(done * 100);
      if (cache.waveDone !== rounded) {
        cache.waveDone = rounded;
        this.waveProgress.style.width = `${done * 100}%`;
      }
    }

    const gap = (5 + state.spread * 320) * settings.crosshair.size + state.speedRatio * 4;
    if (Math.abs(gap - this.lastGap) > 0.4) {
      this.lastGap = gap;
      if (this.crosshair) this.crosshair.style.setProperty('--gap', `${gap.toFixed(1)}px`);
    }
  }

  setCrosshairEnemy(isEnemy) {
    if (this.crosshair) this.crosshair.classList.toggle('enemy', !!isEnemy);
  }

  hit(kind = 'hit') {
    if (!this.hitmarker) return;
    this.hitmarker.classList.toggle('head', kind === 'head');
    this.hitmarker.classList.toggle('kill', kind === 'kill');
    this.hitmarker.classList.add('show');
    this.hitTimer = kind === 'kill' ? 0.26 : 0.13;
  }

  damage(amount) {
    this.flashValue = Math.min(0.9, this.flashValue + 0.28 + amount * 0.005);
    if (this.damageFlashEl) this.damageFlashEl.style.opacity = String(this.flashValue);
  }

  toast(text, duration = 1.8) {
    if (!this.toastEl) return;
    this.toastEl.textContent = text;
    this.toastEl.classList.add('show');
    this.toastTimer = duration;
  }

  addKill(text) {
    if (!this.killFeedEl) return;
    const div = document.createElement('div');
    div.innerHTML = text;
    this.killFeedEl.appendChild(div);
    while (this.killFeedEl.children.length > 4) this.killFeedEl.removeChild(this.killFeedEl.firstChild);
    setTimeout(() => {
      if (div.parentNode) div.parentNode.removeChild(div);
    }, 2600);
  }

  clearKillFeed() {
    if (this.killFeedEl) this.killFeedEl.innerHTML = '';
  }

  showResults({ wave, score, kills, reason = 'dead', money = 0, matchMoney = 0, wallet = 0 }) {
    if (this.finalWave) this.finalWave.textContent = String(wave);
    if (this.finalScore) this.finalScore.textContent = String(score);
    if (this.finalKills) this.finalKills.textContent = String(kills);
    const evacuated = reason === 'extracted';
    if (this.overTitle) this.overTitle.textContent = evacuated ? 'ЭВАКУАЦИЯ' : 'ВЫ УНИЧТОЖЕНЫ';
    if (this.finalMoneyLabel) this.finalMoneyLabel.textContent = evacuated ? 'Вынесено' : 'Осталось 5%';
    if (this.finalMoney) this.finalMoney.textContent = `${matchMoney} → ${money} ʍ`;
    if (this.finalWallet) this.finalWallet.textContent = `${wallet} ʍ`;
    if (this.overNote) {
      this.overNote.textContent = evacuated
        ? 'Ушёл через выход: метровалюта и остаток инвентаря при тебе.'
        : `Нафармлено ${matchMoney} ʍ, на руках осталось ${money} ʍ, инвентарь очищен.`;
    }
  }

  /** Красная отметка порога ускорения на шкале энергетиков. */
  setEnergyThreshold(frac) {
    const left = Math.max(0, Math.min(1, Number(frac) || 0)) * 100;
    if (this.energyMark && this.energyMark.dataset.left !== String(left)) {
      this.energyMark.dataset.left = String(left);
      this.energyMark.style.left = `${left}%`;
    }
  }

  /** Кошелёк и остатки инвентаря в магазине и профиле. */
  setShop(wallet, inventory = {}) {
    const currency = CONFIG.economy.currency;
    const money = Math.max(0, Math.floor(wallet || 0));
    if (this.shopWallet) this.shopWallet.textContent = `${money} ${currency}`;
    if (this.lobbyWallet) this.lobbyWallet.textContent = `${money} ${currency}`;
    if (this.medPrice) this.medPrice.textContent = `${CONFIG.shop.medkit.price} ${currency}`;
    if (this.energyPrice) this.energyPrice.textContent = `${CONFIG.shop.energy.price} ${currency}`;
    const medkits = Math.max(0, inventory.medkit || 0);
    const drinks = Math.max(0, inventory.energy || 0);
    if (this.medStock) this.medStock.textContent = `×${medkits}`;
    if (this.energyStock) this.energyStock.textContent = `×${drinks}`;
    this.setLobbyGear(inventory);
    if (this.lobbyWallet2) this.lobbyWallet2.textContent = `${money} ${currency}`;
    for (const btn of this.shopButtons) {
      const item = CONFIG.shop[btn.dataset.shopBuy];
      btn.disabled = !!item && money < item.price;
    }
  }

  setLobbyWallet(wallet) {
    const text = `${Math.max(0, Math.floor(wallet || 0))} ʍ`;
    if (this.lobbyWallet) this.lobbyWallet.textContent = text;
    if (this.lobbyWallet2) this.lobbyWallet2.textContent = text;
  }

  /** Снаряжение в лобби: сколько аптечек и энергетиков куплено. */
  setLobbyGear(inventory = {}) {
    if (this.gearMed) this.gearMed.textContent = `×${Math.max(0, inventory.medkit || 0)}`;
    if (this.gearEnergy) this.gearEnergy.textContent = `×${Math.max(0, inventory.energy || 0)}`;
  }

  /** Характеристики бойца и мира — всё из CONFIG, без магии в разметке. */
  setLobbySpecs() {
    const ids = this.lobbySpecIds;
    if (!ids) return;
    const set = (el, text) => {
      if (el) el.textContent = text;
    };
    const speed = (value) => `${value.toFixed(1)} м/с`;
    set(ids.hp, String(CONFIG.player.maxHealth));
    set(ids.walk, speed(CONFIG.player.walkSpeed));
    set(ids.sprint, speed(CONFIG.player.sprintSpeed));
    set(ids.jump, speed(CONFIG.player.jumpSpeed));
    set(ids.rifle, `${CONFIG.weapon.damage} · ${CONFIG.weapon.magSize} · ${CONFIG.weapon.reloadTime} с`);
    set(ids.knife, String(CONFIG.weapon.knife.damage));
    set(
      ids.energy,
      `${CONFIG.energy.max} · ${Math.round(CONFIG.energy.boostThreshold * 100)}% → ×${CONFIG.energy.boost}`,
    );
    set(ids.evac, `каждая ${CONFIG.economy.evacEveryWaves}-я`);
  }

  /** Плашка выхода эвакуации в бою. */
  setEvacOpen(open, info = {}) {
    if (this.evacPrompt) this.evacPrompt.classList.toggle('is-hidden', !open);
    if (open && this.evacSub) {
      this.evacSub.textContent = `Выход открыт: ${info.money || 0} ʍ уйдёт с тобой, волна ${info.wave || 0}`;
    }
  }

  update(dt) {
    if (this.hitTimer > 0) {
      this.hitTimer -= dt;
      if (this.hitTimer <= 0 && this.hitmarker) this.hitmarker.classList.remove('show');
    }

    if (this.flashValue > 0) {
      this.flashValue = Math.max(0, this.flashValue - dt * 1.6);
      if (this.damageFlashEl) this.damageFlashEl.style.opacity = String(this.flashValue);
    }

    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0 && this.toastEl) this.toastEl.classList.remove('show');
    }
  }
}
