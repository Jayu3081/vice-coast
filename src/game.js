import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import {
  GRAPHICS_PRESETS,
  SPAWN_POINT,
  TIME_PRESETS,
  WEATHER_PRESETS,
} from './core/config.js';
import {
  formatMoney,
  NEON_COLORS,
  PAINT_FINISHES,
  PlayerProfile,
  RACE_EVENTS,
  RIM_FINISHES,
  SUPERCAR_CATALOG,
} from './core/catalog.js';
import { applyTextureAnisotropy, createProceduralTextures } from './core/textures.js';
import {
  checkWebGPUSupport,
  PRESET_ORDER,
  saveControlMode,
} from './core/deviceDetect.js';
import { SkyAndWeather } from './world/skyAndWeather.js';
import { OceanSystem } from './world/ocean.js';
import { ChunkStreamer } from './world/chunkStreamer.js';
import { SportsCarVisual } from './vehicle/sportsCar.js';
import { CarPhysics } from './vehicle/physics.js';
import { CarAudio } from './vehicle/audio.js';
import { ChaseCamera } from './camera/chaseCamera.js';
import { HudController } from './ui/hud.js';
import { TouchControls } from './ui/touchControls.js';
import { RaceManager } from './gameplay/raceManager.js';
import { PolicePursuitSystem } from './gameplay/policeAI.js';

function nextFrame() {
  return new Promise((resolve) => requestAnimationFrame(() => resolve()));
}

function getEffectivePixelRatio(pixelRatioVal, isMobileHardware) {
  const cap = isMobileHardware ? Math.min(pixelRatioVal, 1.5) : pixelRatioVal;
  return Math.min(window.devicePixelRatio || 1, cap);
}

export async function launchViceCoast({
  mode = 'pc',
  preset = 'medium',
  deviceInfo,
  onProgress = () => {},
}) {
  const canvas = document.getElementById('game-canvas');
  const recommendedPreset = GRAPHICS_PRESETS[preset] ? preset : 'medium';
  let currentMode = mode === 'mobile' ? 'mobile' : 'pc';
  let currentPresetKey = recommendedPreset;
  let currentTimeKey = 'golden';
  let currentWeatherKey = 'clear';
  let headlightsOn = true;
  let isShowcasing = false;
  let inGarage = false;
  let appPaused = false;
  let contextLost = false;

  // Mutable active graphics state supporting granular overrides!
  let gfx = { ...GRAPHICS_PRESETS[currentPresetKey] };
  const isMobileHardware = Boolean(deviceInfo?.isMobileHardware);
  const webGpuSupported = checkWebGPUSupport();
  const apiLabel = webGpuSupported ? 'WebGL2 (WebGPU Ready)' : 'WebGL2';

  const profile = new PlayerProfile();

  onProgress(20, 'Initializing WebGL2 renderer...');
  await nextFrame();

  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: gfx.antialias,
    powerPreference: 'high-performance',
    preserveDrawingBuffer: false,
  });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = TIME_PRESETS[currentTimeKey].exposure;
  renderer.shadowMap.enabled = gfx.shadowsEnabled;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(getEffectivePixelRatio(gfx.pixelRatio, isMobileHardware));

  const maxAniso = renderer.capabilities.getMaxAnisotropy ? renderer.capabilities.getMaxAnisotropy() : 8;

  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    contextLost = true;
  });
  canvas.addEventListener('webglcontextrestored', () => {
    contextLost = false;
    applyWorldAtmosphere(true);
  });

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(
    56,
    window.innerWidth / window.innerHeight,
    0.12,
    gfx.farClip
  );
  const chaseCam = new ChaseCamera(camera);

  let composer = null;
  let bloomPass = null;
  function ensureComposer() {
    if (!composer) {
      composer = new EffectComposer(renderer);
      composer.addPass(new RenderPass(scene, camera));
      bloomPass = new UnrealBloomPass(
        new THREE.Vector2(window.innerWidth, window.innerHeight),
        gfx.bloomStrength || 0.22,
        0.38,
        0.92
      );
      composer.addPass(bloomPass);
      composer.addPass(new OutputPass());
    }
    if (bloomPass) {
      bloomPass.strength = gfx.bloomStrength || 0;
      bloomPass.enabled = gfx.bloomStrength > 0.01;
    }
    composer.setPixelRatio(getEffectivePixelRatio(gfx.pixelRatio, isMobileHardware));
    composer.setSize(window.innerWidth, window.innerHeight);
  }
  if (gfx.bloom) ensureComposer();

  onProgress(36, 'Generating PBR normal & puddle maps...');
  await nextFrame();
  const textures = createProceduralTextures(Math.min(gfx.anisotropy, maxAniso));

  onProgress(52, 'Building atmospheric sky & reflections...');
  await nextFrame();
  const skyWeather = new SkyAndWeather(
    scene,
    renderer,
    TIME_PRESETS[currentTimeKey],
    WEATHER_PRESETS[currentWeatherKey],
    gfx.rainCount
  );

  onProgress(66, 'Generating ocean wave & foam shaders...');
  await nextFrame();
  const ocean = new OceanSystem(
    scene,
    TIME_PRESETS[currentTimeKey],
    WEATHER_PRESETS[currentWeatherKey],
    gfx.oceanSegments
  );
  ocean.syncLighting(
    TIME_PRESETS[currentTimeKey],
    WEATHER_PRESETS[currentWeatherKey],
    skyWeather.sunDir,
    skyWeather.fog.color,
    skyWeather.fog.density
  );

  onProgress(80, 'Streaming 4×4 KM city, marinas & superyachts...');
  await nextFrame();
  const streamer = new ChunkStreamer(scene, textures, gfx.chunkRadius, gfx.palmDensityScale);

  const physics = new CarPhysics();
  streamer.update(physics.state.x, physics.state.z, true);
  streamer.syncAtmosphere(
    TIME_PRESETS[currentTimeKey].nightFactor,
    WEATHER_PRESETS[currentWeatherKey].wetness,
    WEATHER_PRESETS[currentWeatherKey].windSpeed
  );

  onProgress(92, 'Assembling exotic supercar & cockpit...');
  await nextFrame();
  const activeSpec = profile.getActiveCarSpec();
  const activeCustom = profile.getCarCustom(activeSpec.id);
  const paintObj = PAINT_FINISHES.find((p) => p.id === activeCustom.paint) || PAINT_FINISHES[0];
  const rimObj = RIM_FINISHES.find((r) => r.id === activeCustom.rim) || RIM_FINISHES[0];
  const neonObj = NEON_COLORS.find((n) => n.id === activeCustom.neon) || NEON_COLORS[0];

  const carVisual = new SportsCarVisual(textures, paintObj, activeSpec, rimObj, neonObj);
  scene.add(carVisual.root);
  scene.add(carVisual.smokeGroup);
  physics.applyVehicleMods(profile.computePhysicsMods(activeSpec.id));

  const audio = new CarAudio();
  audio.setEngineProfile(activeSpec.engine);

  // Underground Racing & Police Pursuit systems
  const raceManager = new RaceManager(scene);
  const policeSystem = new PolicePursuitSystem(scene, textures.glowMap);

  function applyActiveVehicleVisuals() {
    const spec = profile.getActiveCarSpec();
    const cust = profile.getCarCustom(spec.id);
    const pObj = PAINT_FINISHES.find((p) => p.id === cust.paint) || PAINT_FINISHES[0];
    const rObj = RIM_FINISHES.find((r) => r.id === cust.rim) || RIM_FINISHES[0];
    const nObj = NEON_COLORS.find((n) => n.id === cust.neon) || NEON_COLORS[0];
    carVisual.rebuildForSpec(spec, pObj, rObj, nObj);
    physics.applyVehicleMods(profile.computePhysicsMods(spec.id));
    audio.setEngineProfile(spec.engine);
  }

  function applyWorldAtmosphere(rebuildEnv = false) {
    const tp = TIME_PRESETS[currentTimeKey];
    const wp = WEATHER_PRESETS[currentWeatherKey];
    skyWeather.applyPresets(tp, wp, gfx.fogDensity, gfx.shadowMapSize, rebuildEnv);
    ocean.syncLighting(tp, wp, skyWeather.sunDir, skyWeather.fog.color, skyWeather.fog.density);
    streamer.syncAtmosphere(tp.nightFactor, wp.wetness, wp.windSpeed);
    if (tp.nightFactor > 0.65 || wp.rainIntensity > 0.4) {
      headlightsOn = true;
      document.getElementById('btn-lights')?.classList.add('active');
      touchControls.syncLightsButton(true);
    }
  }

  function updatePresetWarning() {
    const curIdx = PRESET_ORDER.indexOf(currentPresetKey);
    const recIdx = PRESET_ORDER.indexOf(recommendedPreset);
    hud.setPresetWarning(curIdx > recIdx);
  }

  function setGraphicsPreset(key) {
    if (!GRAPHICS_PRESETS[key]) return;
    currentPresetKey = key;
    gfx = { ...GRAPHICS_PRESETS[key] };
    const pr = getEffectivePixelRatio(gfx.pixelRatio, isMobileHardware);
    renderer.setPixelRatio(pr);
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.shadowMap.enabled = gfx.shadowsEnabled;
    camera.far = gfx.farClip;
    camera.updateProjectionMatrix();
    applyTextureAnisotropy(textures, gfx.anisotropy, maxAniso);
    ocean.setSegments(gfx.oceanSegments);
    skyWeather.buildRain(gfx.rainCount);
    if (gfx.bloom) ensureComposer();
    else if (bloomPass) bloomPass.enabled = false;
    streamer.setStreamingConfig(gfx.chunkRadius, gfx.palmDensityScale);
    streamer.update(physics.state.x, physics.state.z, true);
    applyWorldAtmosphere(false);
    hud.syncActiveChip('opt-graphics', key);
    hud.syncGranularUI(gfx);
    updatePresetWarning();
  }

  function setGranularSetting(key, value) {
    if (key === 'anisotropy') {
      gfx.anisotropy = value;
      applyTextureAnisotropy(textures, value, maxAniso);
    } else if (key === 'shadowMapSize') {
      gfx.shadowsEnabled = value > 0;
      gfx.shadowMapSize = Math.max(512, value || 512);
      renderer.shadowMap.enabled = gfx.shadowsEnabled;
      applyWorldAtmosphere(false);
    } else if (key === 'envResolution') {
      gfx.envResolution = value;
      applyWorldAtmosphere(true);
    } else if (key === 'chunkRadius') {
      gfx.chunkRadius = value;
      streamer.setStreamingConfig(value, gfx.palmDensityScale);
      streamer.update(physics.state.x, physics.state.z, true);
    } else if (key === 'pixelRatio') {
      gfx.pixelRatio = value;
      const pr = getEffectivePixelRatio(value, isMobileHardware);
      renderer.setPixelRatio(pr);
      renderer.setSize(window.innerWidth, window.innerHeight);
      if (composer) {
        composer.setPixelRatio(pr);
        composer.setSize(window.innerWidth, window.innerHeight);
      }
    } else if (key === 'bloomStrength') {
      gfx.bloomStrength = value;
      gfx.bloom = value > 0;
      if (gfx.bloom) ensureComposer();
      else if (bloomPass) bloomPass.enabled = false;
    }
  }

  function setTimePreset(key) {
    if (!TIME_PRESETS[key]) return;
    currentTimeKey = key;
    applyWorldAtmosphere(true);
    hud.syncActiveChip('opt-time', key);
  }

  function setWeatherPreset(key) {
    if (!WEATHER_PRESETS[key]) return;
    currentWeatherKey = key;
    applyWorldAtmosphere(true);
    hud.syncActiveChip('opt-weather', key);
  }

  function teleportCar(x, z, yaw = 0) {
    physics.reset(x, z, yaw);
    streamer.update(x, z, true);
    chaseCam.resetSnap(physics.state);
  }

  function toggleFullscreen() {
    const doc = document;
    const el = doc.documentElement;
    if (!doc.fullscreenElement && !doc.webkitFullscreenElement) {
      if (el.requestFullscreen) el.requestFullscreen().catch(() => {});
      else if (el.webkitRequestFullscreen) { try { el.webkitRequestFullscreen(); } catch {} }
      if (screen.orientation && screen.orientation.lock) {
        screen.orientation.lock('landscape').catch(() => {});
      }
    } else if (doc.exitFullscreen) {
      doc.exitFullscreen().catch(() => {});
    } else if (doc.webkitExitFullscreen) {
      try { doc.webkitExitFullscreen(); } catch {}
    }
  }

  function setControlMode(newMode) {
    const target = newMode === 'mobile' ? 'mobile' : 'pc';
    currentMode = target;
    saveControlMode(target);
    touchControls.setVisible(target === 'mobile');
    hud.syncActiveChip('opt-control-mode', target);
    hud.syncControlsLegend(target);
    keys.clear();
    touchControls.resetAll();
  }

  // ---------- HUD Controller ----------
  const hud = new HudController(
    {
      onStartDriving: () => {
        isShowcasing = false;
        hud.setShowcasing(false);
        audio.unlock();
      },
      onSetControlMode: setControlMode,
      onSetGraphics: setGraphicsPreset,
      onSetGranular: setGranularSetting,
      onSetTime: setTimePreset,
      onSetWeather: setWeatherPreset,
      onTeleport: (x, z, yaw) => teleportCar(x, z, yaw),
      onCycleCamera: () => {
        const m = chaseCam.cycleMode();
        const lbl = document.getElementById('touch-cam-label');
        if (lbl) lbl.textContent = m.label;
        return m;
      },
      onToggleLights: () => {
        headlightsOn = !headlightsOn;
        touchControls.syncLightsButton(headlightsOn);
        return headlightsOn;
      },
      onToggleAudio: () => {
        audio.setEnabled(!audio.enabled);
        return audio.enabled;
      },
      onResetCar: () => teleportCar(SPAWN_POINT.x, SPAWN_POINT.z, SPAWN_POINT.yaw),
      onToggleFullscreen: toggleFullscreen,
      onGarageVisibilityChanged: (open) => {
        inGarage = open;
        if (!open) chaseCam.resetSnap(physics.state);
      },
      onGarageCarAction: (carId) => {
        const wasOwned = profile.data.ownedCars.includes(carId);
        if (profile.buyCar(carId)) {
          applyActiveVehicleVisuals();
          const spec = SUPERCAR_CATALOG.find((c) => c.id === carId);
          hud.showToast(wasOwned ? `Selected ${spec.name}` : `Unlocked ${spec.name}!`, 2400);
        } else {
          hud.showToast('Not enough cash! Win Underground Races to earn $.', 2600);
        }
      },
      onGarageCustom: (key, valId, price) => {
        const cur = profile.getCarCustom(profile.data.activeCar);
        const already = cur[key] === valId;
        if (!already && profile.setCustom(profile.data.activeCar, key, valId, price)) {
          const pObj = PAINT_FINISHES.find((p) => p.id === (key === 'paint' ? valId : cur.paint));
          const rObj = RIM_FINISHES.find((r) => r.id === (key === 'rim' ? valId : cur.rim));
          const nObj = NEON_COLORS.find((n) => n.id === (key === 'neon' ? valId : cur.neon));
          carVisual.setPaint(pObj);
          carVisual.setRimFinish(rObj);
          carVisual.setNeon(nObj);
        } else if (!already) {
          hud.showToast('Not enough cash for this customization.', 2200);
        }
      },
      onGarageUpgrade: (upgradeId) => {
        if (profile.buyUpgrade(profile.data.activeCar, upgradeId)) {
          physics.applyVehicleMods(profile.computePhysicsMods(profile.data.activeCar));
          hud.showToast(`Upgraded ${upgradeId.toUpperCase()}!`, 2000);
        } else {
          hud.showToast('Not enough cash for upgrade.', 2200);
        }
      },
      onStartRace: (raceDef) => {
        policeSystem.clearPursuit();
        raceManager.startRace(raceDef, teleportCar, setTimePreset);
        hud.showToast(`${raceDef.name} — GET READY!`, 2200);
      },
      onCancelRace: () => {
        raceManager.cancelRace();
        hud.showToast('Race cancelled.', 1800);
      },
      onTogglePursuit: () => {
        if (policeSystem.active) {
          policeSystem.clearPursuit();
          hud.showToast('Pursuit cleared.', 1800);
        } else {
          policeSystem.startPursuit(physics.state, 2);
          hud.showToast('2-STAR PURSUIT! Evade Vice PD to earn $30,000!', 2800);
        }
      },
      onStartPursuit: () => {
        policeSystem.startPursuit(physics.state, 2);
        hud.showToast('2-STAR PURSUIT! Evade Vice PD!', 2600);
      },
      onClearPursuit: () => {
        policeSystem.clearPursuit();
        hud.showToast('Wanted level cleared.', 1800);
      },
    },
    { initialPreset: currentPresetKey, initialMode: currentMode, profile }
  );
  updatePresetWarning();

  const touchControls = new TouchControls({
    onCycleCamera: () => {
      const m = chaseCam.cycleMode();
      const b = document.getElementById('btn-camera');
      if (b) b.textContent = `Camera: ${m.label} (C)`;
      return m;
    },
    onToggleLights: () => {
      headlightsOn = !headlightsOn;
      document.getElementById('btn-lights')?.classList.toggle('active', headlightsOn);
      return headlightsOn;
    },
    onToggleSettings: () => hud.toggleSettings(),
    onToggleGarage: () => hud.toggleGarage(),
    onToggleRaces: () => hud.toggleRaces(),
  });

  document.getElementById('btn-lights')?.classList.add('active');
  touchControls.syncLightsButton(headlightsOn);
  touchControls.setVisible(currentMode === 'mobile');
  hud.setShowcasing(false);
  chaseCam.resetSnap(physics.state);
  audio.unlock();

  // ---------- Input Handling ----------
  const keys = new Set();
  const weatherKeys = Object.keys(WEATHER_PRESETS);
  const timeKeys = Object.keys(TIME_PRESETS);

  window.addEventListener('keydown', (e) => {
    const k = e.code;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(k)) {
      e.preventDefault();
    }
    keys.add(k);
    if (e.repeat) return;

    if (k === 'Escape') {
      if (hud.garageOpen) hud.toggleGarage(false);
      else if (hud.racesOpen) hud.toggleRaces(false);
      else hud.toggleSettings();
    } else if (k === 'KeyG') {
      hud.toggleGarage();
    } else if (k === 'KeyV') {
      hud.toggleRaces();
    } else if (k === 'KeyP') {
      if (policeSystem.active) {
        policeSystem.clearPursuit();
        hud.showToast('Pursuit cleared.', 1800);
      } else {
        policeSystem.startPursuit(physics.state, 2);
        hud.showToast('2-STAR PURSUIT! Evade Vice PD!', 2600);
      }
    } else if (k === 'KeyC') {
      const m = chaseCam.cycleMode();
      const btn = document.getElementById('btn-camera');
      if (btn) btn.textContent = `Camera: ${m.label} (C)`;
      const lbl = document.getElementById('touch-cam-label');
      if (lbl) lbl.textContent = m.label;
    } else if (k === 'KeyH') {
      headlightsOn = !headlightsOn;
      document.getElementById('btn-lights')?.classList.toggle('active', headlightsOn);
      touchControls.syncLightsButton(headlightsOn);
    } else if (k === 'KeyR') {
      teleportCar(SPAWN_POINT.x, SPAWN_POINT.z, SPAWN_POINT.yaw);
    } else if (k === 'KeyT') {
      const idx = (weatherKeys.indexOf(currentWeatherKey) + 1) % weatherKeys.length;
      setWeatherPreset(weatherKeys[idx]);
    } else if (k === 'KeyN') {
      const idx = (timeKeys.indexOf(currentTimeKey) + 1) % timeKeys.length;
      setTimePreset(timeKeys[idx]);
    }
  });

  window.addEventListener('keyup', (e) => keys.delete(e.code));

  let orbitPointerId = null;
  let lastMouseX = 0;
  let lastMouseY = 0;
  canvas.addEventListener('pointerdown', (e) => {
    if (orbitPointerId !== null) return;
    orbitPointerId = e.pointerId;
    chaseCam.dragging = true;
    lastMouseX = e.clientX;
    lastMouseY = e.clientY;
  });
  window.addEventListener('pointermove', (e) => {
    if (!chaseCam.dragging || e.pointerId !== orbitPointerId) return;
    const dx = e.clientX - lastMouseX;
    const dy = e.clientY - lastMouseY;
    lastMouseX = e.clientX;
    lastMouseY = e.clientY;
    chaseCam.addOrbitDelta(dx, dy);
  });
  const endOrbit = (e) => {
    if (e.pointerId !== orbitPointerId) return;
    orbitPointerId = null;
    chaseCam.dragging = false;
  };
  window.addEventListener('pointerup', endOrbit);
  window.addEventListener('pointercancel', endOrbit);

  window.addEventListener('resize', () => {
    const pr = getEffectivePixelRatio(gfx.pixelRatio, isMobileHardware);
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(pr);
    renderer.setSize(window.innerWidth, window.innerHeight);
    if (composer) {
      composer.setPixelRatio(pr);
      composer.setSize(window.innerWidth, window.innerHeight);
    }
  });

  function pauseApp() {
    appPaused = true;
    keys.clear();
    touchControls.resetAll();
    orbitPointerId = null;
    chaseCam.dragging = false;
    if (audio.ctx && audio.ctx.state === 'running') audio.ctx.suspend().catch(() => {});
  }

  function resumeApp() {
    appPaused = false;
    lastTime = performance.now();
    accum = 0;
    if (audio.enabled && audio.ctx && audio.ctx.state === 'suspended') audio.ctx.resume().catch(() => {});
  }

  document.addEventListener('visibilitychange', () => (document.hidden ? pauseApp() : resumeApp()));
  window.addEventListener('blur', pauseApp);
  window.addEventListener('focus', resumeApp);
  window.__VICE_COAST_BACK__ = () => {
    if (hud.garageOpen) { hud.toggleGarage(false); return true; }
    if (hud.racesOpen) { hud.toggleRaces(false); return true; }
    if (hud.settingsOpen) { hud.toggleSettings(false); return true; }
    return false;
  };

  function readInput() {
    if (isShowcasing || inGarage || raceManager.state === 'countdown') {
      return { throttle: 0, brake: 0, steer: 0, handbrake: false };
    }
    const kbThrottle = keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0;
    const kbBrake = keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0;
    const kbLeft = keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0;
    const kbRight = keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0;
    const kbHB = keys.has('Space');
    const tc =
      currentMode === 'mobile'
        ? touchControls.getInput()
        : { throttle: 0, brake: 0, steer: 0, handbrake: false };
    return {
      throttle: Math.max(kbThrottle, tc.throttle),
      brake: Math.max(kbBrake, tc.brake),
      steer: Math.max(-1, Math.min(1, kbLeft - kbRight + tc.steer)),
      handbrake: kbHB || tc.handbrake,
    };
  }

  let lastTime = performance.now();
  let accum = 0;
  let elapsedWorld = 0;
  const fixedStep = 1 / 60;
  let fpsFrames = 0;
  let fpsTime = 0;
  const stats = {
    fps: 60,
    frameMs: 16.6,
    chunks: streamer.getActiveChunkCount(),
    draws: 0,
    tris: 0,
    preset: currentPresetKey,
    api: apiLabel,
  };

  function renderFrame() {
    if (contextLost) return;
    if (gfx.bloom && composer) composer.render();
    else renderer.render(scene, camera);
  }

  function animate(now) {
    requestAnimationFrame(animate);
    if (appPaused) {
      lastTime = now;
      return;
    }
    const rawDt = Math.min(0.08, Math.max(0.001, (now - lastTime) / 1000));
    lastTime = now;
    elapsedWorld += rawDt;

    const input = readInput();
    const wetness = WEATHER_PRESETS[currentWeatherKey].wetness;
    accum += rawDt;
    let substeps = 0;
    while (accum >= fixedStep && substeps < 4) {
      if (!inGarage) physics.step(fixedStep, input, wetness);
      accum -= fixedStep;
      substeps++;
    }

    // Update Race Manager & Police Pursuit AI
    raceManager.update(rawDt, elapsedWorld, physics.state, (res) => {
      profile.addCash(res.reward);
      profile.data.wins = (profile.data.wins || 0) + 1;
      const prevBest = profile.data.bestTimes[res.race.id];
      if (!prevBest || res.time < prevBest) profile.data.bestTimes[res.race.id] = res.time;
      profile.save();
      hud.syncCash();
      hud.showToast(
        `${res.race.name} COMPLETE! ${res.time.toFixed(1)}s · +${formatMoney(res.reward)}`,
        4800
      );
    });

    if (!inGarage) {
      policeSystem.update(rawDt, physics.state, (esc) => {
        profile.addCash(esc.reward);
        profile.data.pursuitsEscaped = (profile.data.pursuitsEscaped || 0) + 1;
        profile.save();
        hud.syncCash();
        hud.showToast(`ESCAPED ${esc.stars}-STAR PURSUIT! +${formatMoney(esc.reward)}`, 4200);
      });
    }
    audio.setSirenActive(policeSystem.active);

    streamer.update(physics.state.x, physics.state.z);
    streamer.animateWaterProps(elapsedWorld);
    carVisual.syncVisuals(physics.state, rawDt, headlightsOn, wetness);
    carVisual.setCockpitView(!inGarage && !isShowcasing && chaseCam.getMode().id === 'cockpit');
    chaseCam.update(rawDt, physics.state, isShowcasing, inGarage);
    skyWeather.update(rawDt, camera.position);
    ocean.update(rawDt);
    audio.update(physics.state, rawDt);

    renderFrame();

    fpsFrames++;
    fpsTime += rawDt;
    if (fpsTime >= 0.4) {
      stats.fps = Math.round(fpsFrames / fpsTime);
      stats.frameMs = (fpsTime / fpsFrames) * 1000;
      fpsFrames = 0;
      fpsTime = 0;
    }
    stats.chunks = streamer.getActiveChunkCount();
    stats.draws = renderer.info.render.calls;
    stats.tris = renderer.info.render.triangles;
    stats.preset = currentPresetKey;

    hud.update(physics.state, stats, {
      checkpoint: raceManager.getActiveCheckpoint(),
      race: raceManager.getHudSnapshot(),
      policeUnits: policeSystem.getUnitPositions(),
      police: policeSystem.getHudSnapshot(),
      time: elapsedWorld,
    });
  }

  onProgress(98, 'Entering Vice Coast...');
  await nextFrame();
  carVisual.syncVisuals(physics.state, 0.016, headlightsOn, WEATHER_PRESETS[currentWeatherKey].wetness);
  skyWeather.update(0.016, camera.position);
  renderFrame();
  onProgress(100, 'Ready!');

  requestAnimationFrame(animate);

  const api = {
    startDriving: () => { isShowcasing = false; hud.setShowcasing(false); },
    teleportCar,
    setControlMode,
    setTimePreset,
    setWeatherPreset,
    setGraphicsPreset,
    setGranularSetting,
    toggleGarage: (open) => hud.toggleGarage(open),
    toggleRaces: (open) => hud.toggleRaces(open),
    toggleSettings: (open) => hud.toggleSettings(open),
    startPursuit: (stars = 2) => policeSystem.startPursuit(physics.state, stars),
    clearPursuit: () => policeSystem.clearPursuit(),
    startRaceById: (id) => {
      const def = RACE_EVENTS.find((r) => r.id === id) || null;
      if (def) raceManager.startRace(def, teleportCar, setTimePreset);
    },
    selectSupercar: (carId) => {
      profile.data.ownedCars.includes(carId) || profile.data.ownedCars.push(carId);
      profile.selectCar(carId);
      applyActiveVehicleVisuals();
    },
    setCameraMode(idx) {
      chaseCam.modeIndex = idx % 5;
      carVisual.setCockpitView(!inGarage && !isShowcasing && chaseCam.getMode().id === 'cockpit');
      chaseCam.resetSnap(physics.state);
    },
    setOrbit(yaw, pitch) {
      chaseCam.orbitYaw = yaw;
      chaseCam.orbitPitch = pitch;
      chaseCam.initialized = false;
    },
    getState() {
      return {
        car: { ...physics.state },
        activeCarId: profile.data.activeCar,
        cash: profile.data.cash,
        stats: { ...stats },
        mode: currentMode,
        preset: currentPresetKey,
        touchVisible: touchControls.visible,
        time: currentTimeKey,
        weather: currentWeatherKey,
        headlightsOn,
        cameraMode: chaseCam.getMode().id,
        bloomActive: Boolean(gfx.bloom && composer),
        policeActive: policeSystem.active,
        wantedLevel: policeSystem.wantedLevel,
        raceState: raceManager.state,
        webGpuSupported,
      };
    },
    simulateDrive(seconds, inputOverride) {
      const steps = Math.round(seconds * 60);
      const wetness = WEATHER_PRESETS[currentWeatherKey].wetness;
      for (let i = 0; i < steps; i++) {
        physics.step(1 / 60, inputOverride, wetness);
      }
      streamer.update(physics.state.x, physics.state.z);
      carVisual.syncVisuals(physics.state, 1 / 60, headlightsOn, wetness);
      carVisual.setCockpitView(!inGarage && !isShowcasing && chaseCam.getMode().id === 'cockpit');
      chaseCam.resetSnap(physics.state);
      skyWeather.update(0.016, camera.position);
      renderFrame();
      return { ...physics.state };
    },
  };

  window.__VICE_COAST__ = api;
  return api;
}
