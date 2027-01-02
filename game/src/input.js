// Клавиатура + мышь (pointer lock) + тач-управление (стик, свайп, кнопки).

import { settings } from './config.js';

const KEY_ACTIONS = {
  Space: 'jump',
  KeyF: 'medkit',
  KeyG: 'energyDrink',
  KeyR: 'reload',
  KeyQ: 'switchWeapon',
  KeyK: 'knifeSkin',
  Tab: 'switchWeapon',
  Digit1: 'weaponRifle',
  Digit2: 'weaponKnife',
  Escape: 'pause',
  KeyP: 'pause',
};

export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.keys = new Set();
    this.look = { x: 0, y: 0 };
    // actions — одноразовые действия на текущий кадр (очищаются в endFrame),
    // held — что палец/клавиша держит прямо сейчас (для зажатого прыжка)
    this.actions = new Set();
    this.held = new Set();
    this.firing = false;
    this.locked = false;
    this.lookMode = 'pointer';
    this.enabled = false;
    const coarse = !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
    const noHover = !!(window.matchMedia && window.matchMedia('(hover: none)').matches);
    this.isTouch = coarse || noHover;
    this.onTouchDetected = null;

    this.moveX = 0;
    this.moveY = 0;
    this.fireDrag = { active: false, id: null, lastX: 0, lastY: 0 };
    // колесо мыши = быстрая смена оружия
    this.wheelDelta = 0;
    // выключается, пока открыта панель быстрых настроек в бою
    this.lookEnabled = true;

    this.stick = { active: false, id: null, originX: 0, originY: 0, x: 0, y: 0 };
    this.lookPointer = { active: false, id: null, lastX: 0, lastY: 0 };

    this.onLockChange = null;
    this.onPauseRequest = null;

    window.addEventListener(
      'touchstart',
      () => {
        if (this.isTouch) return;
        this.isTouch = true;
        if (this.onTouchDetected) this.onTouchDetected();
      },
      { passive: true },
    );

    this.bindKeyboard();
    this.bindMouse();
    this.bindTouch();
  }

  setEnabled(value) {
    this.enabled = value;
    if (!value) {
      this.keys.clear();
      this.held.clear();
      this.firing = false;
      this.moveX = 0;
      this.moveY = 0;
      this.stick.active = false;
      this.stick.id = null;
      this.stick.x = 0;
      this.stick.y = 0;
      this.lookPointer.active = false;
      this.lookPointer.id = null;
      this.fireDrag.active = false;
      this.fireDrag.id = null;
      const base = document.getElementById('stickBase');
      if (base) {
        base.classList.remove('active');
        const knob = document.getElementById('stickKnob');
        if (knob) knob.style.transform = '';
      }
    }
  }

  bindKeyboard() {
    window.addEventListener('keydown', (e) => {
      if (!this.enabled) return;
      const action = KEY_ACTIONS[e.code];
      if (action) {
        e.preventDefault();
        if (action === 'pause') {
          if (this.onPauseRequest) this.onPauseRequest();
          return;
        }
        this.held.add(action);
        // автоповтор клавиатуры не должен выглядеть как новые нажатия
        if (!e.repeat) this.actions.add(action);
        return;
      }
      if (e.code === 'Space') e.preventDefault();
      this.keys.add(e.code);
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
      const action = KEY_ACTIONS[e.code];
      if (action) this.held.delete(action);
    });

    window.addEventListener('blur', () => {
      this.keys.clear();
      this.held.clear();
      this.firing = false;
    });
  }

  bindMouse() {
    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    this.canvas.addEventListener('mousedown', (e) => {
      if (!this.enabled || this.isTouch || !this.lookEnabled) return;
      if (e.button === 0) {
        this.firing = true;
        this.actions.add('fireDown');
      }
      if (!this.locked && this.lookMode === 'pointer') this.requestLock();
    });

    window.addEventListener('mouseup', (e) => {
      if (e.button === 0) this.firing = false;
    });

    this.canvas.addEventListener(
      'wheel',
      (e) => {
        if (!this.enabled) return;
        e.preventDefault();
        this.wheelDelta += e.deltaY;
      },
      { passive: false },
    );

    window.addEventListener('mousemove', (e) => {
      if (!this.enabled || !this.lookEnabled) return;
      if (!this.locked && this.lookMode !== 'free') return;
      this.look.x += e.movementX || 0;
      this.look.y += e.movementY || 0;
    });

    document.addEventListener('pointerlockchange', () => {
      this.locked = document.pointerLockElement === this.canvas;
      if (this.onLockChange) this.onLockChange(this.locked);
    });

    document.addEventListener('pointerlockerror', () => {
      this.lookMode = 'free';
      if (this.onLockChange) this.onLockChange(false, 'error');
    });
  }

  requestLock() {
    if (!this.canvas.requestPointerLock) {
      this.lookMode = 'free';
      return;
    }
    try {
      const result = this.canvas.requestPointerLock();
      if (result && typeof result.catch === 'function') {
        result.catch(() => {
          this.lookMode = 'free';
          if (this.onLockChange) this.onLockChange(false, 'error');
        });
      }
    } catch (err) {
      this.lookMode = 'free';
      if (this.onLockChange) this.onLockChange(false, 'error');
    }
  }

  releaseLock() {
    if (document.pointerLockElement) document.exitPointerLock();
  }

  bindTouch() {
    const stickZone = document.getElementById('stickZone');
    const stickBase = document.getElementById('stickBase');
    const stickKnob = document.getElementById('stickKnob');
    const lookZone = document.getElementById('lookZone');
    const fireBtn = document.getElementById('fireBtn');
    const jumpBtn = document.getElementById('jumpBtn');
    const reloadBtn = document.getElementById('reloadBtn');

    const resetStick = () => {
      this.stick.active = false;
      this.stick.id = null;
      this.stick.x = 0;
      this.stick.y = 0;
      this.moveX = 0;
      this.moveY = 0;
      if (stickBase) {
        stickBase.classList.remove('active');
        stickKnob.style.transform = '';
      }
    };

    if (stickZone && stickBase && stickKnob) {
      stickZone.addEventListener('pointerdown', (e) => {
        if (!this.enabled) return;
        e.preventDefault();
        this.stick.active = true;
        this.stick.id = e.pointerId;
        this.stick.originX = e.clientX;
        this.stick.originY = e.clientY;
        this.stick.x = 0;
        this.stick.y = 0;
        stickZone.setPointerCapture?.(e.pointerId);
        stickBase.style.left = `${e.clientX}px`;
        stickBase.style.top = `${e.clientY}px`;
        stickBase.classList.add('active');
      });

      stickZone.addEventListener('pointermove', (e) => {
        if (!this.stick.active || e.pointerId !== this.stick.id) return;
        e.preventDefault();
        const maxRadius = 62;
        let dx = e.clientX - this.stick.originX;
        let dy = e.clientY - this.stick.originY;
        const len = Math.hypot(dx, dy);
        if (len > maxRadius) {
          dx = (dx / len) * maxRadius;
          dy = (dy / len) * maxRadius;
        }
        stickKnob.style.transform = `translate(${dx}px, ${dy}px)`;
        const dead = 6;
        const nx = Math.abs(dx) < dead ? 0 : dx / maxRadius;
        const ny = Math.abs(dy) < dead ? 0 : dy / maxRadius;
        this.moveX = nx;
        this.moveY = -ny; // вверх по экрану = вперёд
      });

      const endStick = (e) => {
        if (e.pointerId !== this.stick.id) return;
        resetStick();
      };
      stickZone.addEventListener('pointerup', endStick);
      stickZone.addEventListener('pointercancel', endStick);
    }

    if (lookZone) {
      lookZone.addEventListener('pointerdown', (e) => {
        if (!this.enabled) return;
        e.preventDefault();
        this.lookPointer.active = true;
        this.lookPointer.id = e.pointerId;
        this.lookPointer.lastX = e.clientX;
        this.lookPointer.lastY = e.clientY;
        lookZone.setPointerCapture?.(e.pointerId);
      });

      lookZone.addEventListener('pointermove', (e) => {
        if (!this.lookEnabled) return;
        if (!this.lookPointer.active || e.pointerId !== this.lookPointer.id) return;
        e.preventDefault();
        const dx = e.clientX - this.lookPointer.lastX;
        const dy = e.clientY - this.lookPointer.lastY;
        this.lookPointer.lastX = e.clientX;
        this.lookPointer.lastY = e.clientY;
        this.look.x += dx * this.touchLookScale;
        this.look.y += dy * this.touchLookScale;
      });

      const endLook = (e) => {
        if (e.pointerId !== this.lookPointer.id) return;
        this.lookPointer.active = false;
        this.lookPointer.id = null;
      };
      lookZone.addEventListener('pointerup', endLook);
      lookZone.addEventListener('pointercancel', endLook);
    }

    if (fireBtn) {
      fireBtn.addEventListener('pointerdown', (e) => {
        if (!this.enabled || !this.lookEnabled) return;
        e.preventDefault();
        this.firing = true;
        this.actions.add('fireDown');
        fireBtn.setPointerCapture?.(e.pointerId);
        this.fireDrag.active = true;
        this.fireDrag.id = e.pointerId;
        this.fireDrag.lastX = e.clientX;
        this.fireDrag.lastY = e.clientY;
      });

      // палец на кнопке огня: движение по ней = поворот камеры
      fireBtn.addEventListener('pointermove', (e) => {
        if (!this.lookEnabled) return;
        if (!this.fireDrag.active || e.pointerId !== this.fireDrag.id) return;
        e.preventDefault();
        const dx = e.clientX - this.fireDrag.lastX;
        const dy = e.clientY - this.fireDrag.lastY;
        this.fireDrag.lastX = e.clientX;
        this.fireDrag.lastY = e.clientY;
        const k = this.touchLookScale * this.fireDragLookScale;
        this.look.x += dx * k;
        this.look.y += dy * k;
      });

      const stopFire = (e) => {
        this.firing = false;
        if (!e || e.pointerId === undefined || e.pointerId === this.fireDrag.id) {
          this.fireDrag.active = false;
          this.fireDrag.id = null;
        }
      };
      fireBtn.addEventListener('pointerup', stopFire);
      fireBtn.addEventListener('pointercancel', stopFire);
      fireBtn.addEventListener('pointerleave', (e) => {
        // с захватом указателя событие приходит только если палец реально ушёл
        if (!fireBtn.hasPointerCapture?.(e.pointerId)) stopFire(e);
      });
    }

    if (jumpBtn) {
      const releaseJump = (e) => {
        if (!e || e.pointerId === undefined || this.jumpPointer === e.pointerId) {
          this.jumpPointer = null;
          this.held.delete('jump');
        }
      };
      jumpBtn.addEventListener('pointerdown', (e) => {
        if (!this.enabled) return;
        e.preventDefault();
        this.jumpPointer = e.pointerId;
        // захватываем палец: если он чуть сползёт с кнопки, удержание не сорвётся
        if (jumpBtn.setPointerCapture && e.pointerId !== undefined) {
          try {
            jumpBtn.setPointerCapture(e.pointerId);
          } catch (err) {
            /* браузер может отказать — удержание всё равно работает */
          }
        }
        this.actions.add('jump');
        // держим палец — держим и действие: на золотом ноже это серия прыжков
        this.held.add('jump');
      });
      jumpBtn.addEventListener('pointerup', releaseJump);
      jumpBtn.addEventListener('pointercancel', releaseJump);
      jumpBtn.addEventListener('pointerleave', releaseJump);
    }

    if (reloadBtn) {
      reloadBtn.addEventListener('pointerdown', (e) => {
        if (!this.enabled) return;
        e.preventDefault();
        this.actions.add('reload');
      });
    }

    const switchBtn = document.getElementById('switchBtn');
    if (switchBtn) {
      switchBtn.addEventListener('pointerdown', (e) => {
        if (!this.enabled) return;
        e.preventDefault();
        this.actions.add('switchWeapon');
      });
    }
  }

  /** Чувствительность свайпа по экрану — читается на лету из настроек. */
  get touchLookScale() {
    return settings.look.touch;
  }

  /** Чувствительность свайпа по кнопке «огонь» (прицеливание не отпуская палец). */
  get fireDragLookScale() {
    return settings.look.fireDrag;
  }

  /** Итоговый вектор движения: x — вправо, y — вперёд, длина ≤ 1. */
  getMove() {
    let x = 0;
    let y = 0;
    const k = this.keys;
    if (k.has('KeyW') || k.has('ArrowUp')) y += 1;
    if (k.has('KeyS') || k.has('ArrowDown')) y -= 1;
    if (k.has('KeyD') || k.has('ArrowRight')) x += 1;
    if (k.has('KeyA') || k.has('ArrowLeft')) x -= 1;

    if (this.stick.active && (Math.abs(this.moveX) > 0.001 || Math.abs(this.moveY) > 0.001)) {
      x = this.moveX;
      y = this.moveY;
    }

    const len = Math.hypot(x, y);
    if (len > 1) {
      x /= len;
      y /= len;
    }
    return { x, y, length: Math.min(1, len) };
  }

  isSprinting() {
    if (this.isTouch) return Math.hypot(this.moveX, this.moveY) > 0.85;
    return this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
  }

  /** Пока открыта панель настроек, прицел и огонь не работают. */
  setLookEnabled(enabled) {
    this.lookEnabled = !!enabled;
    if (!this.lookEnabled) {
      this.firing = false;
      this.fireDrag.active = false;
      this.fireDrag.id = null;
      this.lookPointer.active = false;
      this.lookPointer.id = null;
      this.look.x = 0;
      this.look.y = 0;
    }
  }

  hasAction(name) {
    return this.actions.has(name);
  }

  /** Держится ли действие прямо сейчас (палец на кнопке, клавиша зажата). */
  isHolding(name) {
    return this.held.has(name);
  }

  endFrame() {
    this.look.x = 0;
    this.look.y = 0;
    this.actions.clear();
    // held не чистим: это состояние удержания, а не одноразовый ввод
    this.wheelDelta = 0;
  }
}
