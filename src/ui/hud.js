import {
  CAR_PAINTS,
  GRAPHICS_PRESETS,
  TIME_PRESETS,
  WEATHER_PRESETS,
} from '../core/config.js';
import { getDistrictName } from '../core/worldData.js';
import { Minimap } from './minimap.js';

export const TELEPORT_SPOTS = [
  { id: 'ocean-drive', label: 'Ocean Drive', x: 585, z: 350, yaw: 0 },
  { id: 'vice-bridge', label: 'Vice Bridge', x: 380, z: 0, yaw: Math.PI / 2 },
  { id: 'downtown', label: 'Downtown Vice', x: -704, z: 220, yaw: 0 },
  { id: 'beach', label: 'South Beach', x: 705, z: 160, yaw: 0 },
  { id: 'lighthouse', label: 'Lighthouse Pt', x: 678, z: 1380, yaw: -Math.PI / 2 },
  { id: 'suburbs', label: 'Palm Suburbs', x: -1010, z: 920, yaw: 0 },
];

export class HudController {
  constructor(callbacks, options = {}) {
    this.callbacks = callbacks;
    this.minimap = new Minimap(document.getElementById('minimap-canvas'));
    this.speedEl = document.getElementById('hud-speed');
    this.gearEl = document.getElementById('hud-gear');
    this.rpmFillEl = document.getElementById('hud-rpm-fill');
    this.districtEl = document.getElementById('hud-district');
    this.diagEl = document.getElementById('diag-text');
    this.titleOverlay = document.getElementById('title-overlay');
    this.drivingHud = document.getElementById('driving-hud');
    this.drawer = document.getElementById('settings-drawer');
    this.settingsOpen = false;
    this.lastDistrict = '';

    this.bindControls();
    this.populateOptions(options.initialPreset || 'medium', options.initialMode || 'pc');
  }

  bindControls() {
    document.getElementById('btn-drive')?.addEventListener('click', () => {
      this.callbacks.onStartDriving();
    });

    document.getElementById('btn-settings-toggle').addEventListener('click', () => {
      this.toggleSettings();
    });

    document.getElementById('btn-drawer-close').addEventListener('click', () => {
      this.toggleSettings(false);
    });

    document.getElementById('btn-camera').addEventListener('click', () => {
      const mode = this.callbacks.onCycleCamera();
      document.getElementById('btn-camera').textContent = `Camera: ${mode.label} (C)`;
    });

    document.getElementById('btn-lights').addEventListener('click', () => {
      const on = this.callbacks.onToggleLights();
      document.getElementById('btn-lights').classList.toggle('active', on);
    });

    document.getElementById('btn-audio').addEventListener('click', () => {
      const on = this.callbacks.onToggleAudio();
      document.getElementById('btn-audio').textContent = on ? 'Audio: On' : 'Audio: Off';
      document.getElementById('btn-audio').classList.toggle('active', on);
    });

    document.getElementById('btn-minimap-mode').addEventListener('click', () => {
      const nu = this.minimap.toggleNorthUp();
      document.getElementById('btn-minimap-mode').textContent = nu ? 'Map: North-Up' : 'Map: Rotating';
    });

    document.getElementById('btn-reset').addEventListener('click', () => {
      this.callbacks.onResetCar();
    });

    const fsBtn = document.getElementById('btn-fullscreen');
    if (fsBtn) {
      fsBtn.addEventListener('click', () => {
        this.callbacks.onToggleFullscreen();
      });
    }
  }

  populateOptions(initialPreset = 'medium', initialMode = 'pc') {
    const makeChips = (containerId, items, initialId, onSelect) => {
      const el = document.getElementById(containerId);
      if (!el) return;
      el.innerHTML = '';
      for (const item of items) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'chip' + (item.id === initialId ? ' active' : '');
        btn.dataset.id = item.id;
        btn.textContent = item.label;
        btn.title = item.description || item.label;
        btn.addEventListener('click', () => {
          for (const sibling of el.children) sibling.classList.remove('active');
          btn.classList.add('active');
          onSelect(item.id);
        });
        el.appendChild(btn);
      }
    };

    makeChips(
      'opt-control-mode',
      [
        { id: 'pc', label: 'PC (Keyboard + Mouse)', description: 'Hide touch buttons, use WASD / Arrows + Mouse' },
        { id: 'mobile', label: 'Mobile (Touch)', description: 'Show GTA-style multi-touch driving controls' },
      ],
      initialMode,
      (id) => this.callbacks.onSetControlMode(id)
    );
    makeChips('opt-graphics', Object.values(GRAPHICS_PRESETS), initialPreset, (id) =>
      this.callbacks.onSetGraphics(id)
    );
    makeChips('opt-time', Object.values(TIME_PRESETS), 'golden', (id) =>
      this.callbacks.onSetTime(id)
    );
    makeChips('opt-weather', Object.values(WEATHER_PRESETS), 'clear', (id) =>
      this.callbacks.onSetWeather(id)
    );

    const paintEl = document.getElementById('opt-paint');
    paintEl.innerHTML = '';
    for (const p of CAR_PAINTS) {
      const sw = document.createElement('button');
      sw.type = 'button';
      sw.className = 'paint-swatch' + (p.id === 'coral' ? ' active' : '');
      sw.title = p.label;
      sw.style.backgroundColor = `#${p.hex.toString(16).padStart(6, '0')}`;
      sw.addEventListener('click', () => {
        for (const s of paintEl.children) s.classList.remove('active');
        sw.classList.add('active');
        this.callbacks.onSetPaint(p.id);
      });
      paintEl.appendChild(sw);
    }

    const tpEl = document.getElementById('opt-teleport');
    tpEl.innerHTML = '';
    for (const t of TELEPORT_SPOTS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'chip';
      btn.textContent = t.label;
      btn.addEventListener('click', () => {
        this.callbacks.onTeleport(t.x, t.z, t.yaw);
      });
      tpEl.appendChild(btn);
    }
    this.syncControlsLegend(initialMode);
  }

  syncControlsLegend(mode) {
    const el = document.getElementById('controls-legend');
    if (!el) return;
    if (mode === 'mobile') {
      el.textContent =
        'Left thumb: Steer Left / Right. Right thumb: GAS, BRK / REV & DRIFT (HB). Drag open road area to orbit camera. Switch back to PC mode anytime above.';
    } else {
      el.textContent =
        'W/↑: Gas · S/↓: Brake/Rev · A/D: Steer · Space: Drift · C: Camera · H: Lights · T: Weather · N: Time · R: Reset · Mouse Drag: Orbit.';
    }
  }

  syncActiveChip(containerId, activeId) {
    const el = document.getElementById(containerId);
    if (!el) return;
    for (const child of el.children) {
      child.classList.toggle('active', child.dataset.id === activeId);
    }
  }

  setShowcasing(showcasing) {
    this.titleOverlay.classList.toggle('hidden', !showcasing);
    this.drivingHud.classList.toggle('hidden', showcasing);
  }

  toggleSettings(force) {
    this.settingsOpen = force !== undefined ? force : !this.settingsOpen;
    this.drawer.classList.toggle('open', this.settingsOpen);
    return this.settingsOpen;
  }

  update(carState, stats) {
    this.speedEl.textContent = String(carState.kmh).padStart(3, '0');
    this.gearEl.textContent = carState.gear === -1 ? 'R' : String(carState.gear);
    const rpmNorm = Math.max(0, Math.min(1, (carState.rpm - 800) / 7800));
    this.rpmFillEl.style.width = `${(rpmNorm * 100).toFixed(1)}%`;
    this.rpmFillEl.classList.toggle('redline', rpmNorm > 0.86);

    const district = getDistrictName(carState.x, carState.z);
    if (district !== this.lastDistrict) {
      this.lastDistrict = district;
      this.districtEl.textContent = district;
    }

    this.minimap.render(carState);

    if (this.settingsOpen && this.diagEl) {
      this.diagEl.textContent =
        `FPS: ${stats.fps} · Frame: ${stats.frameMs.toFixed(1)} ms\n` +
        `Chunks: ${stats.chunks}/256 · Draws: ${stats.draws} · Tris: ${(stats.tris / 1000).toFixed(1)}k\n` +
        `Pos: ${carState.x.toFixed(0)}, ${carState.y.toFixed(1)}, ${carState.z.toFixed(0)} · Preset: ${stats.preset.toUpperCase()}`;
    }
  }
}
