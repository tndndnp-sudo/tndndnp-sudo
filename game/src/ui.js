import { settings } from './config.js';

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
    this.armorValue = $('armorValue');
    this.armorBar = $('armorBar');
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

    this.onSensitivity = null;
    this.onQuality = null;
    this.onGyroToggle = null;
    this.onGyroStrength = null;
    this.onGyroRecenter = null;
    this.onCrosshairChange = null;
    this.onButtonsScale = null;
    this.onLayoutOpen = null;

    this.hitTimer = 0;
    this.flashValue = 0;
    this.toastTimer = 0;
    this.lastGap = -1;

    this.bindSettings();
    this.applyCrosshair();
  }

  // ---------------- настройки ----------------

  bindSettings() {
    if (this.sensInput) {
      this.sensInput.addEventListener('input', (e) => {
        const value = (Number(e.target.value) || 100) / 100;
        if (this.sensValue) this.sensValue.textContent = value.toFixed(2);
        if (this.onSensitivity) this.onSensitivity(value);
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
        const value = (Number(e.target.value) || 100) / 100;
        if (this.gyroStrengthValue) this.gyroStrengthValue.textContent = value.toFixed(2);
        if (this.onGyroStrength) this.onGyroStrength(value);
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
  }

  /** Подтягивает значения контролов из settings. */
  syncSettingsUI() {
    const cfg = settings;
    if (this.sensInput) this.sensInput.value = String(Math.round(cfg.sensitivity * 100));
    if (this.sensValue) this.sensValue.textContent = cfg.sensitivity.toFixed(2);
    if (this.qualitySelect) this.qualitySelect.value = cfg.quality;
    if (this.gyroToggle) this.gyroToggle.checked = !!cfg.gyro.enabled;
    if (this.gyroStrength) this.gyroStrength.value = String(Math.round(cfg.gyro.strength * 100));
    if (this.gyroStrengthValue) this.gyroStrengthValue.textContent = cfg.gyro.strength.toFixed(2);
    if (this.crossStyle) this.crossStyle.value = cfg.crosshair.style;
    if (this.crossSize) this.crossSize.value = String(Math.round(cfg.crosshair.size * 100));
    if (this.crossSizeValue) this.crossSizeValue.textContent = `${Math.round(cfg.crosshair.size * 100)}%`;
    if (this.buttonsScale) this.buttonsScale.value = String(Math.round(cfg.layout.scale * 100));
    if (this.buttonsScaleValue) this.buttonsScaleValue.textContent = `${Math.round(cfg.layout.scale * 100)}%`;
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
    if (this.waveValue) this.waveValue.textContent = String(state.wave);
    if (this.scoreValue) this.scoreValue.textContent = String(state.score);

    const hpFrac = Math.max(0, state.health / state.maxHealth);
    if (this.hpBar) this.hpBar.style.width = `${hpFrac * 100}%`;
    if (this.hpValue) this.hpValue.textContent = String(Math.max(0, Math.ceil(state.health)));
    if (this.hpVital) this.hpVital.classList.toggle('low', hpFrac <= 0.35);

    const armorFrac = Math.max(0, state.armor / state.maxArmor);
    if (this.armorBar) this.armorBar.style.width = `${armorFrac * 100}%`;
    if (this.armorValue) this.armorValue.textContent = String(Math.max(0, Math.round(state.armor)));

    if (this.ammoValue) this.ammoValue.textContent = String(state.ammo);
    if (this.ammoMax) this.ammoMax.textContent = `/ ${state.magSize}`;
    if (this.ammoBar) this.ammoBar.style.width = `${(state.ammo / state.magSize) * 100}%`;
    if (this.ammoBlock) this.ammoBlock.classList.toggle('empty', state.ammo === 0);

    if (this.reloadHint) this.reloadHint.classList.toggle('is-hidden', !state.showReloadHint);

    if (this.waveProgress) {
      const done = Math.min(1, Math.max(0, state.waveClearedFraction));
      this.waveProgress.style.width = `${done * 100}%`;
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

  showResults({ wave, score, kills }) {
    if (this.finalWave) this.finalWave.textContent = String(wave);
    if (this.finalScore) this.finalScore.textContent = String(score);
    if (this.finalKills) this.finalKills.textContent = String(kills);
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
