const $ = (id) => document.getElementById(id);

/** Всё общение с DOM: HUD, тосты, экраны, настройки. */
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

    this.hitTimer = 0;
    this.flashValue = 0;
    this.toastTimer = 0;
    this.lastGap = -1;

    this.sensInput = $('sensInput');
    this.sensInput2 = $('sensInput2');
    this.sensValue = $('sensValue');
    this.sensValue2 = $('sensValue2');
    this.qualitySelect = $('qualitySelect');
    this.onSensitivity = null;
    this.onQuality = null;

    this.bindSettings();
  }

  bindSettings() {
    const apply = (raw) => {
      const value = parseFloat(raw) / 100;
      if (this.onSensitivity) this.onSensitivity(value);
      const text = value.toFixed(2);
      if (this.sensValue) this.sensValue.textContent = text;
      if (this.sensValue2) this.sensValue2.textContent = text;
      if (this.sensInput) this.sensInput.value = String(Math.round(value * 100));
      if (this.sensInput2) this.sensInput2.value = String(Math.round(value * 100));
    };

    if (this.sensInput) this.sensInput.addEventListener('input', (e) => apply(e.target.value));
    if (this.sensInput2) this.sensInput2.addEventListener('input', (e) => apply(e.target.value));
    if (this.qualitySelect) {
      this.qualitySelect.addEventListener('change', (e) => {
        if (this.onQuality) this.onQuality(e.target.value);
      });
    }
  }

  setSensitivity(value) {
    const text = value.toFixed(2);
    if (this.sensValue) this.sensValue.textContent = text;
    if (this.sensValue2) this.sensValue2.textContent = text;
    if (this.sensInput) this.sensInput.value = String(Math.round(value * 100));
    if (this.sensInput2) this.sensInput2.value = String(Math.round(value * 100));
  }

  setQuality(value) {
    if (this.qualitySelect) this.qualitySelect.value = value;
  }

  setBest(value) {
    if (this.bestValue) this.bestValue.textContent = String(value);
    if (this.bestValue2) this.bestValue2.textContent = String(value);
  }

  showScreen(name) {
    const map = { menu: this.menu, pause: this.pause, over: this.over };
    for (const key of Object.keys(map)) {
      if (!map[key]) continue;
      map[key].classList.toggle('is-hidden', key !== name);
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
      const total = Math.max(1, state.waveTotal);
      const done = Math.min(1, state.waveClearedFraction);
      this.waveProgress.style.width = `${done * 100}%`;
      void total;
    }

    const gap = 5 + state.spread * 320 + state.speedRatio * 4;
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
      if (this.hitTimer <= 0 && this.hitmarker) {
        this.hitmarker.classList.remove('show');
      }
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
