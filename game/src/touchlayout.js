import { settings, saveSettings, resetLayout, DEFAULT_SETTINGS, clamp } from './config.js';

// Раскладка тач-кнопок: позиции в процентах от экрана, размер — от vmin.
// Всё хранится в settings.layout и применяется через CSS-переменные.

export const LAYOUT_KEYS = ['fire', 'jump', 'reload', 'switch'];

const ELEMENT_IDS = {
  fire: 'fireBtn',
  jump: 'jumpBtn',
  reload: 'reloadBtn',
  switch: 'switchBtn',
};

export function computeButtonSizes() {
  const vmin = Math.min(window.innerWidth || 1, window.innerHeight || 1);
  const fire = clamp(vmin * 0.155, 74, 120) * settings.layout.scale;
  return {
    fire: Math.round(fire),
    jump: Math.round(fire * 0.62),
    reload: Math.round(fire * 0.62),
    switch: Math.round(fire * 0.62),
  };
}

export function applyTouchLayout() {
  const sizes = computeButtonSizes();
  for (const key of LAYOUT_KEYS) {
    const el = document.getElementById(ELEMENT_IDS[key]);
    if (!el) continue;
    const pos = settings.layout[key] || DEFAULT_SETTINGS.layout[key];
    el.style.setProperty('--x', `${pos.x}%`);
    el.style.setProperty('--y', `${pos.y}%`);
    el.style.setProperty('--size', `${sizes[key]}px`);
  }
}

/** Режим «расставить кнопки»: тянем настоящие кнопки прямо по экрану. */
export class LayoutEditor {
  constructor({ onClose } = {}) {
    this.onClose = onClose;
    this.isOpen = false;
    this.drag = null;

    this.touchLayer = document.getElementById('touch');
    this.root = document.getElementById('layoutEditor');
    this.sizeInput = document.getElementById('layoutSize');
    this.sizeValue = document.getElementById('layoutSizeValue');
    this.resetBtn = document.getElementById('layoutReset');
    this.doneBtn = document.getElementById('layoutDone');

    for (const key of LAYOUT_KEYS) {
      const el = document.getElementById(ELEMENT_IDS[key]);
      if (el) this.bindDrag(el, key);
    }

    if (this.sizeInput) {
      this.sizeInput.addEventListener('input', (e) => {
        const percent = Number(e.target.value) || 100;
        settings.layout.scale = clamp(percent / 100, 0.7, 1.5);
        if (this.sizeValue) this.sizeValue.textContent = `${percent}%`;
        applyTouchLayout();
      });
    }

    if (this.resetBtn) {
      this.resetBtn.addEventListener('click', () => {
        resetLayout();
        if (this.sizeInput) this.sizeInput.value = '100';
        if (this.sizeValue) this.sizeValue.textContent = '100%';
        applyTouchLayout();
      });
    }

    if (this.doneBtn) {
      this.doneBtn.addEventListener('click', () => this.close(true));
    }
  }

  bindDrag(el, key) {
    el.addEventListener('pointerdown', (e) => {
      if (!this.isOpen) return;
      e.preventDefault();
      e.stopPropagation();
      el.setPointerCapture?.(e.pointerId);
      el.classList.add('dragging');
      const pos = settings.layout[key] || DEFAULT_SETTINGS.layout[key];
      this.drag = {
        key,
        id: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        pos: { x: pos.x, y: pos.y },
      };
    });

    el.addEventListener('pointermove', (e) => {
      if (!this.drag || this.drag.id !== e.pointerId || this.drag.key !== key) return;
      e.preventDefault();
      const w = window.innerWidth || 1;
      const h = window.innerHeight || 1;
      const x = clamp(this.drag.pos.x + ((e.clientX - this.drag.startX) / w) * 100, 5, 95);
      const y = clamp(this.drag.pos.y + ((e.clientY - this.drag.startY) / h) * 100, 6, 94);
      settings.layout[key] = { x, y };
      el.style.setProperty('--x', `${x}%`);
      el.style.setProperty('--y', `${y}%`);
    });

    const end = (e) => {
      if (this.drag && this.drag.id !== e.pointerId) return;
      el.classList.remove('dragging');
      this.drag = null;
      saveSettings();
    };
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
  }

  open() {
    if (this.isOpen) return;
    this.isOpen = true;
    if (this.sizeInput) this.sizeInput.value = String(Math.round(settings.layout.scale * 100));
    if (this.sizeValue) this.sizeValue.textContent = `${Math.round(settings.layout.scale * 100)}%`;
    if (this.touchLayer) {
      this.touchLayer.classList.remove('is-hidden');
      this.touchLayer.classList.add('editing');
    }
    if (this.root) this.root.classList.remove('is-hidden');
    applyTouchLayout();
  }

  close(commit = true) {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.drag = null;
    if (commit) saveSettings();
    if (this.touchLayer) this.touchLayer.classList.remove('editing');
    if (this.root) this.root.classList.add('is-hidden');
    for (const key of LAYOUT_KEYS) {
      const el = document.getElementById(ELEMENT_IDS[key]);
      if (el) el.classList.remove('dragging');
    }
    if (this.onClose) this.onClose(commit);
  }
}
