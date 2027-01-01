import {
  CAR_PAINTS,
  GRAPHICS_PRESETS,
  TIME_PRESETS,
  WEATHER_PRESETS,
} from '../core/config.js';
import {
  formatMoney,
  NEON_COLORS,
  PAINT_FINISHES,
  RACE_EVENTS,
  RIM_FINISHES,
  SUPERCAR_CATALOG,
  UPGRADE_DEFS,
} from '../core/catalog.js';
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
    this.profile = options.profile;
    this.minimap = new Minimap(document.getElementById('minimap-canvas'));
    this.speedEl = document.getElementById('hud-speed');
    this.gearEl = document.getElementById('hud-gear');
    this.rpmFillEl = document.getElementById('hud-rpm-fill');
    this.districtEl = document.getElementById('hud-district');
    this.cashEl = document.getElementById('hud-cash');
    this.wantedEl = document.getElementById('hud-wanted');
    this.diagEl = document.getElementById('diag-text');
    this.titleOverlay = document.getElementById('title-overlay');
    this.drivingHud = document.getElementById('driving-hud');
    this.drawer = document.getElementById('settings-drawer');
    this.garageModal = document.getElementById('garage-modal');
    this.raceModal = document.getElementById('race-modal');
    this.raceBanner = document.getElementById('hud-race-banner');
    this.raceBannerTitle = document.getElementById('race-banner-title');
    this.raceBannerMeta = document.getElementById('race-banner-meta');
    this.countdownEl = document.getElementById('hud-countdown');
    this.toastEl = document.getElementById('hud-toast');
    this.toastTimer = null;

    this.settingsOpen = false;
    this.garageOpen = false;
    this.racesOpen = false;
    this.lastDistrict = '';

    this.bindControls();
    this.populateOptions(options.initialPreset || 'medium', options.initialMode || 'pc');
    this.syncCash();
  }

  bindControls() {
    document.getElementById('btn-drive')?.addEventListener('click', () => this.callbacks.onStartDriving());
    document.getElementById('btn-settings-toggle')?.addEventListener('click', () => this.toggleSettings());
    document.getElementById('btn-drawer-close')?.addEventListener('click', () => this.toggleSettings(false));

    document.getElementById('btn-garage-open')?.addEventListener('click', () => this.toggleGarage());
    document.getElementById('btn-garage-close')?.addEventListener('click', () => this.toggleGarage(false));
    document.getElementById('btn-races-open')?.addEventListener('click', () => this.toggleRaces());
    document.getElementById('btn-races-close')?.addEventListener('click', () => this.toggleRaces(false));
    document.getElementById('btn-pursuit-toggle')?.addEventListener('click', () => this.callbacks.onTogglePursuit());
    document.getElementById('btn-start-pursuit-modal')?.addEventListener('click', () => {
      this.toggleRaces(false);
      this.callbacks.onStartPursuit();
    });
    document.getElementById('btn-clear-pursuit-modal')?.addEventListener('click', () => this.callbacks.onClearPursuit());
    document.getElementById('btn-race-cancel')?.addEventListener('click', () => this.callbacks.onCancelRace());

    document.getElementById('btn-camera')?.addEventListener('click', () => {
      const mode = this.callbacks.onCycleCamera();
      document.getElementById('btn-camera').textContent = `Camera: ${mode.label} (C)`;
    });
    document.getElementById('btn-lights')?.addEventListener('click', () => {
      const on = this.callbacks.onToggleLights();
      document.getElementById('btn-lights').classList.toggle('active', on);
    });
    document.getElementById('btn-audio')?.addEventListener('click', () => {
      const on = this.callbacks.onToggleAudio();
      document.getElementById('btn-audio').textContent = on ? 'Audio: On' : 'Audio: Off';
      document.getElementById('btn-audio').classList.toggle('active', on);
    });
    document.getElementById('btn-minimap-mode')?.addEventListener('click', () => {
      const nu = this.minimap.toggleNorthUp();
      document.getElementById('btn-minimap-mode').textContent = nu ? 'Map: North-Up' : 'Map: Rotating';
    });
    document.getElementById('btn-reset')?.addEventListener('click', () => this.callbacks.onResetCar());
    document.getElementById('btn-fullscreen')?.addEventListener('click', () => this.callbacks.onToggleFullscreen());

    // Granular graphics dropdown bindings
    const bindSelect = (id, key) => {
      const el = document.getElementById(id);
      if (!el) return;
      el.addEventListener('change', () => {
        this.callbacks.onSetGranular(key, Number(el.value));
      });
    };
    bindSelect('sel-textures', 'anisotropy');
    bindSelect('sel-shadows', 'shadowMapSize');
    bindSelect('sel-reflections', 'envResolution');
    bindSelect('sel-drawdist', 'chunkRadius');
    bindSelect('sel-resolution', 'pixelRatio');
    bindSelect('sel-bloom', 'bloomStrength');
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
        { id: 'pc', label: 'PC (Keyboard + Mouse)', description: 'Hide touch buttons' },
        { id: 'mobile', label: 'Mobile (Touch)', description: 'Show GTA-style touch buttons' },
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

    const tpEl = document.getElementById('opt-teleport');
    if (tpEl) {
      tpEl.innerHTML = '';
      for (const t of TELEPORT_SPOTS) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'chip';
        btn.textContent = t.label;
        btn.addEventListener('click', () => this.callbacks.onTeleport(t.x, t.z, t.yaw));
        tpEl.appendChild(btn);
      }
    }

    this.syncGranularUI(GRAPHICS_PRESETS[initialPreset]);
    this.syncControlsLegend(initialMode);
    this.renderGarage();
    this.renderRaces();
    void CAR_PAINTS;
  }

  syncGranularUI(preset) {
    if (!preset) return;
    const setVal = (id, val) => {
      const el = document.getElementById(id);
      if (el) el.value = String(val);
    };
    setVal('sel-textures', preset.anisotropy);
    setVal('sel-shadows', preset.shadowsEnabled ? preset.shadowMapSize : 0);
    setVal('sel-reflections', preset.envResolution);
    setVal('sel-drawdist', preset.chunkRadius);
    setVal('sel-resolution', preset.pixelRatio);
    setVal('sel-bloom', preset.bloom ? preset.bloomStrength : 0);
  }

  setPresetWarning(show) {
    document.getElementById('preset-warning')?.classList.toggle('hidden', !show);
  }

  renderGarage() {
    if (!this.profile) return;
    const p = this.profile;
    const cashEl = document.getElementById('garage-cash');
    if (cashEl) cashEl.textContent = formatMoney(p.data.cash);
    this.syncCash();

    // Supercars list
    const listEl = document.getElementById('garage-cars-list');
    if (listEl) {
      listEl.innerHTML = '';
      for (const car of SUPERCAR_CATALOG) {
        const owned = p.data.ownedCars.includes(car.id);
        const active = p.data.activeCar === car.id;
        const card = document.createElement('div');
        card.className = 'car-card' + (active ? ' active' : '');
        card.innerHTML = `
          <div class="card-top">
            <div>
              <div class="card-name">${car.name}</div>
              <div class="card-sub">${car.inspiration} · ${car.engine.name}</div>
            </div>
            <button type="button" class="chip ${active ? 'active' : ''}">${active ? 'Active' : owned ? 'Select' : formatMoney(car.price)}</button>
          </div>
          <div class="card-stats">
            <div>Speed<div class="stat-bar"><div class="stat-fill" style="width:${car.stats.speed}%"></div></div></div>
            <div>Accel<div class="stat-bar"><div class="stat-fill" style="width:${car.stats.accel}%"></div></div></div>
            <div>Handling<div class="stat-bar"><div class="stat-fill" style="width:${car.stats.handling}%"></div></div></div>
            <div>Braking<div class="stat-bar"><div class="stat-fill" style="width:${car.stats.braking}%"></div></div></div>
          </div>
        `;
        card.querySelector('button').addEventListener('click', () => {
          this.callbacks.onGarageCarAction(car.id);
          this.renderGarage();
        });
        listEl.appendChild(card);
      }
    }

    const activeId = p.data.activeCar;
    const custom = p.getCarCustom(activeId);

    // Paint Finishes
    const paintEl = document.getElementById('garage-paints');
    if (paintEl) {
      paintEl.innerHTML = '';
      for (const pt of PAINT_FINISHES) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'chip' + (custom.paint === pt.id ? ' active' : '');
        btn.textContent = pt.price > 0 && custom.paint !== pt.id ? `${pt.label} (${formatMoney(pt.price)})` : pt.label;
        btn.addEventListener('click', () => {
          this.callbacks.onGarageCustom('paint', pt.id, pt.price);
          this.renderGarage();
        });
        paintEl.appendChild(btn);
      }
    }

    // Rim Finishes
    const rimEl = document.getElementById('garage-rims');
    if (rimEl) {
      rimEl.innerHTML = '';
      for (const r of RIM_FINISHES) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'chip' + (custom.rim === r.id ? ' active' : '');
        btn.textContent = r.price > 0 && custom.rim !== r.id ? `${r.label} (${formatMoney(r.price)})` : r.label;
        btn.addEventListener('click', () => {
          this.callbacks.onGarageCustom('rim', r.id, r.price);
          this.renderGarage();
        });
        rimEl.appendChild(btn);
      }
    }

    // Neon Underglow
    const neonEl = document.getElementById('garage-neons');
    if (neonEl) {
      neonEl.innerHTML = '';
      for (const n of NEON_COLORS) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'chip' + (custom.neon === n.id ? ' active' : '');
        btn.textContent = n.price > 0 && custom.neon !== n.id ? `${n.label} (${formatMoney(n.price)})` : n.label;
        btn.addEventListener('click', () => {
          this.callbacks.onGarageCustom('neon', n.id, n.price);
          this.renderGarage();
        });
        neonEl.appendChild(btn);
      }
    }

    // Performance Upgrades
    const upEl = document.getElementById('garage-upgrades');
    if (upEl) {
      upEl.innerHTML = '';
      const ups = p.getCarUpgrades(activeId);
      for (const def of UPGRADE_DEFS) {
        const lvl = ups[def.id] || 0;
        const isMax = lvl >= def.maxLevel;
        const cost = isMax ? 0 : def.costs[lvl];
        const row = document.createElement('div');
        row.className = 'upgrade-row';
        row.innerHTML = `
          <div>
            <div class="card-name">${def.label} <span style="color:#ffd07a">Lv.${lvl}/${def.maxLevel}</span></div>
            <div class="card-sub">${def.desc}</div>
          </div>
          <button type="button" class="chip ${isMax ? 'active' : ''}" ${isMax ? 'disabled' : ''}>
            ${isMax ? 'MAX' : formatMoney(cost)}
          </button>
        `;
        if (!isMax) {
          row.querySelector('button').addEventListener('click', () => {
            this.callbacks.onGarageUpgrade(def.id);
            this.renderGarage();
          });
        }
        upEl.appendChild(row);
      }
    }
  }

  renderRaces() {
    const listEl = document.getElementById('races-list');
    if (!listEl) return;
    listEl.innerHTML = '';
    for (const r of RACE_EVENTS) {
      const best = this.profile?.data?.bestTimes?.[r.id];
      const card = document.createElement('div');
      card.className = 'race-card';
      card.innerHTML = `
        <div class="card-top">
          <div>
            <div class="card-name">${r.name}</div>
            <div class="card-sub">${r.type} · Par ${r.parTime}s${best ? ` · Best ${best.toFixed(1)}s` : ''}</div>
          </div>
          <button type="button" class="chip active">Race · ${formatMoney(r.reward)}</button>
        </div>
      `;
      card.querySelector('button').addEventListener('click', () => {
        this.toggleRaces(false);
        this.callbacks.onStartRace(r);
      });
      listEl.appendChild(card);
    }
  }

  syncCash() {
    if (this.cashEl && this.profile) {
      this.cashEl.textContent = formatMoney(this.profile.data.cash);
    }
  }

  showToast(msg, ms = 3200) {
    if (!this.toastEl) return;
    this.toastEl.textContent = msg;
    this.toastEl.classList.remove('hidden');
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => {
      this.toastEl.classList.add('hidden');
    }, ms);
  }

  syncControlsLegend(mode) {
    const el = document.getElementById('controls-legend');
    if (!el) return;
    if (mode === 'mobile') {
      el.textContent =
        'Left thumb: Steer ◀/▶. Right thumb: GAS, BRK/REV & DRIFT (HB). Top bar: Garage, Races, Camera, Lights, Menu. Drag road to orbit camera.';
    } else {
      el.textContent =
        'W/↑: Gas · S/↓: Brake/Rev · A/D: Steer · Space: Drift · C: Camera/Cockpit · H: Lights · G: Garage · V: Races · P: Pursuit · R: Reset.';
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
    this.titleOverlay?.classList.toggle('hidden', !showcasing);
    this.drivingHud?.classList.toggle('hidden', showcasing);
  }

  toggleSettings(force) {
    this.settingsOpen = force !== undefined ? force : !this.settingsOpen;
    if (this.settingsOpen) {
      this.toggleGarage(false);
      this.toggleRaces(false);
    }
    this.drawer.classList.toggle('open', this.settingsOpen);
    return this.settingsOpen;
  }

  toggleGarage(force) {
    this.garageOpen = force !== undefined ? force : !this.garageOpen;
    if (this.garageOpen) {
      this.toggleSettings(false);
      this.toggleRaces(false);
      this.renderGarage();
    }
    this.garageModal?.classList.toggle('hidden', !this.garageOpen);
    this.callbacks.onGarageVisibilityChanged?.(this.garageOpen);
    return this.garageOpen;
  }

  toggleRaces(force) {
    this.racesOpen = force !== undefined ? force : !this.racesOpen;
    if (this.racesOpen) {
      this.toggleSettings(false);
      this.toggleGarage(false);
      this.renderRaces();
    }
    this.raceModal?.classList.toggle('hidden', !this.racesOpen);
    return this.racesOpen;
  }

  update(carState, stats, overlay = null) {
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

    // Wanted Stars display
    if (this.wantedEl) {
      const police = overlay?.police;
      if (police) {
        this.wantedEl.classList.remove('hidden');
        this.wantedEl.textContent =
          '★'.repeat(police.wantedLevel) +
          '☆'.repeat(Math.max(0, 5 - police.wantedLevel)) +
          (police.evading ? `  EVADING ${Math.round(police.escapeProgress * 100)}%` : '');
      } else {
        this.wantedEl.classList.add('hidden');
      }
    }

    // Active Race Banner & Countdown
    const race = overlay?.race;
    if (race && this.raceBanner) {
      this.raceBanner.classList.remove('hidden');
      this.raceBannerTitle.textContent = race.name;
      const extra =
        race.type === 'Drift Challenge'
          ? ` · Drift ${race.driftScore}`
          : race.type === 'Speed Trial'
            ? ` · Max ${race.maxSpeedKmh} km/h`
            : '';
      this.raceBannerMeta.textContent = `CP ${race.checkpoint}/${race.totalCheckpoints} · ${race.elapsed.toFixed(1)}s${extra}`;
      if (this.countdownEl) {
        if (race.state === 'countdown') {
          this.countdownEl.classList.remove('hidden');
          this.countdownEl.textContent = race.countdown > 0 ? String(race.countdown) : 'GO!';
        } else {
          this.countdownEl.classList.add('hidden');
        }
      }
    } else {
      this.raceBanner?.classList.add('hidden');
      this.countdownEl?.classList.add('hidden');
    }

    this.minimap.render(carState, overlay);

    if (this.settingsOpen && this.diagEl) {
      this.diagEl.textContent =
        `FPS: ${stats.fps} · Frame: ${stats.frameMs.toFixed(1)} ms · API: ${stats.api}\n` +
        `Chunks: ${stats.chunks}/256 · Draws: ${stats.draws} · Tris: ${(stats.tris / 1000).toFixed(1)}k\n` +
        `Pos: ${carState.x.toFixed(0)}, ${carState.y.toFixed(1)}, ${carState.z.toFixed(0)} · Preset: ${stats.preset.toUpperCase()}`;
    }
  }
}
