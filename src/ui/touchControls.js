// Multi-touch GTA-style mobile driving controls using pointerId tracking
// Supports simultaneous steering + acceleration/braking + handbrake without dropped inputs
export class TouchControls {
  constructor(callbacks) {
    this.callbacks = callbacks;
    this.container = document.getElementById('touch-controls');
    this.activePointers = new Map(); // pointerId -> action name
    this.state = {
      left: false,
      right: false,
      gas: false,
      brake: false,
      handbrake: false,
    };
    this.visible = false;
    this.bind();
  }

  static isTouchDevice() {
    if (typeof window === 'undefined') return false;
    const ua = navigator.userAgent || '';
    const isMobileUA = /Android|iPhone|iPad|iPod|Mobile/i.test(ua);
    const coarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
    return isMobileUA || coarse || navigator.maxTouchPoints > 0;
  }

  setVisible(show) {
    this.visible = Boolean(show);
    if (this.container) {
      this.container.classList.toggle('active', this.visible);
    }
    document.body.classList.toggle('touch-mode', this.visible);
    if (!this.visible) this.resetAll();
  }

  bind() {
    if (!this.container) return;

    const holdMap = [
      ['touch-left', 'left'],
      ['touch-right', 'right'],
      ['touch-gas', 'gas'],
      ['touch-brake', 'brake'],
      ['touch-handbrake', 'handbrake'],
    ];

    for (const [id, action] of holdMap) {
      const btn = document.getElementById(id);
      if (!btn) continue;

      const onDown = (e) => {
        e.preventDefault();
        e.stopPropagation();
        try {
          btn.setPointerCapture(e.pointerId);
        } catch {}
        this.activePointers.set(e.pointerId, { action, btn });
        this.recomputeState();
        if (navigator.vibrate) {
          try { navigator.vibrate(10); } catch {}
        }
      };

      const onUp = (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.activePointers.delete(e.pointerId);
        this.recomputeState();
      };

      btn.addEventListener('pointerdown', onDown, { passive: false });
      btn.addEventListener('pointerup', onUp, { passive: false });
      btn.addEventListener('pointercancel', onUp, { passive: false });
      btn.addEventListener('lostpointercapture', onUp, { passive: false });
      btn.addEventListener('contextmenu', (e) => e.preventDefault());
    }

    const bindTap = (id, fn) => {
      const el = document.getElementById(id);
      if (!el) return;
      el.addEventListener(
        'pointerdown',
        (e) => {
          e.preventDefault();
          e.stopPropagation();
          el.classList.add('pressed');
          setTimeout(() => el.classList.remove('pressed'), 120);
          fn(el);
        },
        { passive: false }
      );
      el.addEventListener('contextmenu', (e) => e.preventDefault());
    };

    bindTap('touch-cam', () => {
      const mode = this.callbacks.onCycleCamera();
      const label = document.getElementById('touch-cam-label');
      if (label && mode) label.textContent = mode.label;
    });

    bindTap('touch-lights', (el) => {
      const on = this.callbacks.onToggleLights();
      el.classList.toggle('toggled-on', on);
    });

    bindTap('touch-settings', () => {
      this.callbacks.onToggleSettings();
    });

    bindTap('touch-garage', () => {
      this.callbacks.onToggleGarage?.();
    });

    bindTap('touch-races', () => {
      this.callbacks.onToggleRaces?.();
    });
  }

  recomputeState() {
    this.state.left = false;
    this.state.right = false;
    this.state.gas = false;
    this.state.brake = false;
    this.state.handbrake = false;

    const pressedIds = new Set();
    for (const entry of this.activePointers.values()) {
      this.state[entry.action] = true;
      pressedIds.add(entry.btn.id);
    }

    for (const id of ['touch-left', 'touch-right', 'touch-gas', 'touch-brake', 'touch-handbrake']) {
      const btn = document.getElementById(id);
      if (btn) btn.classList.toggle('pressed', pressedIds.has(id));
    }
  }

  syncLightsButton(on) {
    const el = document.getElementById('touch-lights');
    if (el) el.classList.toggle('toggled-on', Boolean(on));
  }

  resetAll() {
    this.activePointers.clear();
    this.recomputeState();
  }

  getInput() {
    return {
      throttle: this.state.gas ? 1 : 0,
      brake: this.state.brake ? 1 : 0,
      steer: (this.state.left ? 1 : 0) - (this.state.right ? 1 : 0),
      handbrake: this.state.handbrake,
    };
  }
}
