// Весь звук синтезируется на лету через WebAudio — никаких внешних файлов,
// поэтому APK остаётся маленьким, а игра работает офлайн.

export class Sfx {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.noise = null;
    this.enabled = true;
    this.ambient = null;
    this.lastFootstep = 0;
  }

  /** Вызывается по первому жесту пользователя. */
  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) {
        this.enabled = false;
        return;
      }
      this.ctx = new AC();
      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.value = -14;
      comp.knee.value = 22;
      comp.ratio.value = 6;
      comp.attack.value = 0.002;
      comp.release.value = 0.2;
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.55;
      this.master.connect(comp);
      comp.connect(this.ctx.destination);
      this.noise = this.makeNoise(0.6);
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
  }

  makeNoise(seconds) {
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * seconds));
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    return buffer;
  }

  now() {
    return this.ctx.currentTime;
  }

  env(gainNode, peak, attack, decay, start) {
    const g = gainNode.gain;
    g.cancelScheduledValues(start);
    g.setValueAtTime(0.0001, start);
    g.exponentialRampToValueAtTime(Math.max(peak, 0.0002), start + attack);
    g.exponentialRampToValueAtTime(0.0001, start + attack + decay);
  }

  noiseBurst({ peak = 0.4, attack = 0.002, decay = 0.12, freq = 1200, q = 1, type = 'bandpass', sweepTo = 0 }) {
    if (!this.ctx || !this.enabled) return;
    const t = this.now();
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const filter = this.ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.setValueAtTime(freq, t);
    filter.Q.value = q;
    if (sweepTo > 0) filter.frequency.exponentialRampToValueAtTime(sweepTo, t + attack + decay);
    const gain = this.ctx.createGain();
    this.env(gain, peak, attack, decay, t);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    src.start(t);
    src.stop(t + attack + decay + 0.05);
  }

  tone({ freq = 440, endFreq = 0, type = 'sine', peak = 0.3, attack = 0.005, decay = 0.15, detune = 0 }) {
    if (!this.ctx || !this.enabled) return;
    const t = this.now();
    const osc = this.ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (endFreq > 0) osc.frequency.exponentialRampToValueAtTime(endFreq, t + attack + decay);
    if (detune) osc.detune.value = detune;
    const gain = this.ctx.createGain();
    this.env(gain, peak, attack, decay, t);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(t);
    osc.stop(t + attack + decay + 0.05);
  }

  shoot() {
    this.noiseBurst({ peak: 0.32, attack: 0.001, decay: 0.09, freq: 2200, sweepTo: 500, q: 0.9 });
    this.tone({ freq: 260, endFreq: 68, type: 'sawtooth', peak: 0.22, attack: 0.001, decay: 0.11 });
    this.tone({ freq: 1400, endFreq: 400, type: 'square', peak: 0.08, attack: 0.001, decay: 0.05 });
  }

  enemyShoot() {
    this.tone({ freq: 900, endFreq: 220, type: 'sawtooth', peak: 0.12, attack: 0.005, decay: 0.16 });
  }

  hit() {
    this.noiseBurst({ peak: 0.16, attack: 0.001, decay: 0.05, freq: 3200, q: 2 });
    this.tone({ freq: 720, endFreq: 420, type: 'triangle', peak: 0.1, attack: 0.001, decay: 0.06 });
  }

  headshot() {
    this.hit();
    this.tone({ freq: 1500, endFreq: 1900, type: 'sine', peak: 0.16, attack: 0.001, decay: 0.1 });
  }

  kill() {
    this.noiseBurst({ peak: 0.3, attack: 0.004, decay: 0.3, freq: 900, sweepTo: 120, q: 0.7 });
    this.tone({ freq: 180, endFreq: 40, type: 'square', peak: 0.16, attack: 0.004, decay: 0.3 });
    this.tone({ freq: 640, endFreq: 1280, type: 'triangle', peak: 0.08, attack: 0.01, decay: 0.18 });
  }

  hurt() {
    this.noiseBurst({ peak: 0.24, attack: 0.002, decay: 0.18, freq: 320, q: 0.8, type: 'lowpass' });
    this.tone({ freq: 120, endFreq: 52, type: 'sine', peak: 0.22, attack: 0.002, decay: 0.22 });
  }

  empty() {
    this.noiseBurst({ peak: 0.12, attack: 0.001, decay: 0.03, freq: 2600, q: 3, type: 'highpass' });
  }

  weaponSwitch() {
    this.noiseBurst({ peak: 0.1, attack: 0.001, decay: 0.04, freq: 1750, q: 2.4 });
    this.tone({ freq: 420, endFreq: 250, type: 'square', peak: 0.05, attack: 0.002, decay: 0.07 });
  }

  slash() {
    this.noiseBurst({ peak: 0.2, attack: 0.002, decay: 0.13, freq: 1200, sweepTo: 3400, q: 1.4, type: 'bandpass' });
    this.tone({ freq: 700, endFreq: 300, type: 'triangle', peak: 0.08, attack: 0.002, decay: 0.1 });
  }

  reloadStart() {
    this.noiseBurst({ peak: 0.14, attack: 0.001, decay: 0.05, freq: 1500, q: 2 });
    this.tone({ freq: 300, endFreq: 180, type: 'square', peak: 0.07, attack: 0.002, decay: 0.08 });
  }

  reloadEnd() {
    this.noiseBurst({ peak: 0.16, attack: 0.001, decay: 0.05, freq: 2000, q: 2.4 });
    this.tone({ freq: 520, endFreq: 760, type: 'triangle', peak: 0.1, attack: 0.002, decay: 0.09 });
  }

  pickup() {
    this.tone({ freq: 680, endFreq: 1020, type: 'sine', peak: 0.18, attack: 0.005, decay: 0.12 });
    this.tone({ freq: 1020, endFreq: 1360, type: 'sine', peak: 0.12, attack: 0.06, decay: 0.12 });
  }

  waveStart() {
    const notes = [220, 277, 330, 440];
    notes.forEach((f, i) => {
      if (!this.ctx) return;
      const t = this.now() + i * 0.11;
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, t);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.14, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
      osc.connect(gain);
      gain.connect(this.master);
      osc.start(t);
      osc.stop(t + 0.4);
    });
  }

  waveClear() {
    const notes = [523, 659, 784];
    notes.forEach((f, i) => {
      if (!this.ctx) return;
      const t = this.now() + i * 0.09;
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.12, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
      osc.connect(gain);
      gain.connect(this.master);
      osc.start(t);
      osc.stop(t + 0.35);
    });
  }

  footstep(intensity = 1) {
    if (!this.ctx || !this.enabled) return;
    this.noiseBurst({ peak: 0.055 * intensity, attack: 0.002, decay: 0.07, freq: 220, q: 0.9, type: 'lowpass' });
  }

  jump() {
    this.noiseBurst({ peak: 0.07, attack: 0.002, decay: 0.09, freq: 420, q: 0.8, type: 'lowpass' });
  }

  /** Фоновый гул арены. */
  startAmbient() {
    if (!this.ctx || this.ambient || !this.enabled) return;
    const t = this.now();
    const lowpass = this.ctx.createBiquadFilter();
    lowpass.type = 'lowpass';
    lowpass.frequency.value = 260;
    lowpass.Q.value = 2;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.075, t + 1.2);

    const oscA = this.ctx.createOscillator();
    oscA.type = 'sawtooth';
    oscA.frequency.value = 55;
    const oscB = this.ctx.createOscillator();
    oscB.type = 'sawtooth';
    oscB.frequency.value = 55.4;
    const oscC = this.ctx.createOscillator();
    oscC.type = 'sine';
    oscC.frequency.value = 110;

    // медленная пульсация
    const lfo = this.ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.value = 0.13;
    const lfoGain = this.ctx.createGain();
    lfoGain.gain.value = 0.028;
    lfo.connect(lfoGain);
    lfoGain.connect(gain.gain);

    oscA.connect(lowpass);
    oscB.connect(lowpass);
    oscC.connect(lowpass);
    lowpass.connect(gain);
    gain.connect(this.master);

    oscA.start(t);
    oscB.start(t);
    oscC.start(t);
    lfo.start(t);

    this.ambient = { oscA, oscB, oscC, lfo, gain };
  }

  stopAmbient() {
    if (!this.ambient || !this.ctx) return;
    const { oscA, oscB, oscC, lfo, gain } = this.ambient;
    const t = this.now();
    try {
      gain.gain.cancelScheduledValues(t);
      gain.gain.setValueAtTime(gain.gain.value || 0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.4);
      oscA.stop(t + 0.45);
      oscB.stop(t + 0.45);
      oscC.stop(t + 0.45);
      lfo.stop(t + 0.45);
    } catch (err) {
      /* ignore */
    }
    this.ambient = null;
  }

  setPaused(paused) {
    if (!this.ctx) return;
    if (paused) this.stopAmbient();
    else this.startAmbient();
  }
}
