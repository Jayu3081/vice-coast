import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import {
  CAR_PAINTS,
  GRAPHICS_PRESETS,
  SPAWN_POINT,
  TIME_PRESETS,
  WEATHER_PRESETS,
} from './core/config.js';
import { applyTextureAnisotropy, createProceduralTextures } from './core/textures.js';
import { saveControlMode } from './core/deviceDetect.js';
import { SkyAndWeather } from './world/skyAndWeather.js';
import { OceanSystem } from './world/ocean.js';
import { ChunkStreamer } from './world/chunkStreamer.js';
import { SportsCarVisual } from './vehicle/sportsCar.js';
import { CarPhysics } from './vehicle/physics.js';
import { CarAudio } from './vehicle/audio.js';
import { ChaseCamera } from './camera/chaseCamera.js';
import { HudController } from './ui/hud.js';
import { TouchControls } from './ui/touchControls.js';

function nextFrame() {
  return new Promise((resolve) => requestAnimationFrame(() => resolve()));
}

function getEffectivePixelRatio(preset, isMobileModeOrHardware) {
  const cap = isMobileModeOrHardware ? preset.mobilePixelRatioCap : preset.pixelRatio;
  return Math.min(window.devicePixelRatio || 1, cap);
}

export async function launchViceCoast({
  mode = 'pc',
  preset = 'medium',
  deviceInfo,
  onProgress = () => {},
}) {
  const canvas = document.getElementById('game-canvas');
  let currentMode = mode === 'mobile' ? 'mobile' : 'pc';
  let currentPresetKey = GRAPHICS_PRESETS[preset] ? preset : 'medium';
  let currentTimeKey = 'golden';
  let currentWeatherKey = 'clear';
  let headlightsOn = true;
  let isShowcasing = false;
  let appPaused = false;
  let contextLost = false;

  const isMobileHardware = Boolean(deviceInfo?.isMobileHardware);

  onProgress(22, 'Initializing WebGL2 renderer...');
  await nextFrame();

  const initialPreset = GRAPHICS_PRESETS[currentPresetKey];
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: initialPreset.antialias,
    powerPreference: 'high-performance',
    preserveDrawingBuffer: false,
  });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = TIME_PRESETS[currentTimeKey].exposure;
  renderer.shadowMap.enabled = initialPreset.shadowsEnabled;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(getEffectivePixelRatio(initialPreset, isMobileHardware));

  const maxAniso = renderer.capabilities.getMaxAnisotropy ? renderer.capabilities.getMaxAnisotropy() : 8;

  // Handle WebGL context loss/recovery gracefully on mobile Safari/Chrome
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
    0.25,
    initialPreset.farClip
  );
  const chaseCam = new ChaseCamera(camera);

  // Subtle UnrealBloom post-processing for HIGH / ULTRA / MAXIMUM (zero cost on LOW / MEDIUM!)
  let composer = null;
  let bloomPass = null;
  function ensureComposer() {
    if (!composer) {
      composer = new EffectComposer(renderer);
      composer.addPass(new RenderPass(scene, camera));
      bloomPass = new UnrealBloomPass(
        new THREE.Vector2(window.innerWidth, window.innerHeight),
        initialPreset.bloomStrength || 0.22,
        0.38,
        0.92
      );
      composer.addPass(bloomPass);
      composer.addPass(new OutputPass());
    }
    const p = GRAPHICS_PRESETS[currentPresetKey];
    if (bloomPass) {
      bloomPass.strength = p.bloomStrength || 0.22;
      bloomPass.enabled = Boolean(p.bloom);
    }
    composer.setPixelRatio(getEffectivePixelRatio(p, isMobileHardware));
    composer.setSize(window.innerWidth, window.innerHeight);
  }
  if (initialPreset.bloom) {
    ensureComposer();
  }

  onProgress(38, 'Generating offline PBR textures...');
  await nextFrame();
  const textures = createProceduralTextures(Math.min(initialPreset.anisotropy, maxAniso));

  onProgress(54, 'Building tropical sky, lighting & reflections...');
  await nextFrame();
  const skyWeather = new SkyAndWeather(
    scene,
    renderer,
    TIME_PRESETS[currentTimeKey],
    WEATHER_PRESETS[currentWeatherKey],
    initialPreset.rainCount
  );

  onProgress(68, 'Generating animated ocean shaders...');
  await nextFrame();
  const ocean = new OceanSystem(
    scene,
    TIME_PRESETS[currentTimeKey],
    WEATHER_PRESETS[currentWeatherKey],
    initialPreset.oceanSegments
  );
  ocean.syncLighting(
    TIME_PRESETS[currentTimeKey],
    WEATHER_PRESETS[currentWeatherKey],
    skyWeather.sunDir,
    skyWeather.fog.color,
    skyWeather.fog.density
  );

  onProgress(82, 'Streaming 4×4 KM coastal city & bridges...');
  await nextFrame();
  const streamer = new ChunkStreamer(
    scene,
    textures,
    initialPreset.chunkRadius,
    initialPreset.palmDensityScale
  );

  const physics = new CarPhysics();
  streamer.update(physics.state.x, physics.state.z, true);
  streamer.syncAtmosphere(
    TIME_PRESETS[currentTimeKey].nightFactor,
    WEATHER_PRESETS[currentWeatherKey].wetness,
    WEATHER_PRESETS[currentWeatherKey].windSpeed
  );

  onProgress(93, 'Assembling sports car & physics...');
  await nextFrame();
  const carVisual = new SportsCarVisual(textures, CAR_PAINTS[0]);
  scene.add(carVisual.root);
  scene.add(carVisual.smokeGroup);
  const audio = new CarAudio();

  function applyWorldAtmosphere(rebuildEnv = false) {
    const p = GRAPHICS_PRESETS[currentPresetKey];
    const tp = TIME_PRESETS[currentTimeKey];
    const wp = WEATHER_PRESETS[currentWeatherKey];
    skyWeather.applyPresets(tp, wp, p.fogDensity, p.shadowMapSize, rebuildEnv);
    ocean.syncLighting(tp, wp, skyWeather.sunDir, skyWeather.fog.color, skyWeather.fog.density);
    streamer.syncAtmosphere(tp.nightFactor, wp.wetness, wp.windSpeed);
    if (tp.nightFactor > 0.65 || wp.rainIntensity > 0.4) {
      headlightsOn = true;
      document.getElementById('btn-lights')?.classList.add('active');
      touchControls.syncLightsButton(true);
    }
  }

  function setGraphicsPreset(key) {
    if (!GRAPHICS_PRESETS[key]) return;
    currentPresetKey = key;
    const p = GRAPHICS_PRESETS[key];
    const pr = getEffectivePixelRatio(p, isMobileHardware);
    renderer.setPixelRatio(pr);
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.shadowMap.enabled = p.shadowsEnabled;
    camera.far = p.farClip;
    camera.updateProjectionMatrix();
    applyTextureAnisotropy(textures, p.anisotropy, maxAniso);
    ocean.setSegments(p.oceanSegments);
    skyWeather.buildRain(p.rainCount);
    if (p.bloom) ensureComposer();
    streamer.setStreamingConfig(p.chunkRadius, p.palmDensityScale);
    streamer.update(physics.state.x, physics.state.z, true);
    applyWorldAtmosphere(false);
    hud.syncActiveChip('opt-graphics', key);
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

  function setCarPaint(key) {
    const found = CAR_PAINTS.find((p) => p.id === key);
    if (found) carVisual.setPaint(found);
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
      if (el.requestFullscreen) {
        el.requestFullscreen().catch(() => {});
      } else if (el.webkitRequestFullscreen) {
        try { el.webkitRequestFullscreen(); } catch {}
      }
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
      onSetTime: setTimePreset,
      onSetWeather: setWeatherPreset,
      onSetPaint: setCarPaint,
      onTeleport: (x, z, yaw) => {
        teleportCar(x, z, yaw);
      },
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
      onResetCar: () => {
        teleportCar(SPAWN_POINT.x, SPAWN_POINT.z, SPAWN_POINT.yaw);
      },
      onToggleFullscreen: toggleFullscreen,
    },
    { initialPreset: currentPresetKey, initialMode: currentMode }
  );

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
    onToggleSettings: () => {
      hud.toggleSettings();
    },
  });

  document.getElementById('btn-lights')?.classList.add('active');
  touchControls.syncLightsButton(headlightsOn);
  touchControls.setVisible(currentMode === 'mobile');
  hud.setShowcasing(false); // Welcome screen already handled PLAY GAME!
  chaseCam.resetSnap(physics.state);

  // Try unlocking WebAudio on the first interaction after entering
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
      hud.toggleSettings();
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

  // Mouse / touch drag orbit look strictly on the 3D canvas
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
    const p = GRAPHICS_PRESETS[currentPresetKey];
    const pr = getEffectivePixelRatio(p, isMobileHardware);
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
    if (audio.ctx && audio.ctx.state === 'running') {
      audio.ctx.suspend().catch(() => {});
    }
  }

  function resumeApp() {
    appPaused = false;
    lastTime = performance.now();
    accum = 0;
    if (audio.enabled && audio.ctx && audio.ctx.state === 'suspended') {
      audio.ctx.resume().catch(() => {});
    }
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) pauseApp();
    else resumeApp();
  });
  window.addEventListener('blur', pauseApp);
  window.addEventListener('focus', resumeApp);
  window.__VICE_COAST_BACK__ = () => {
    if (hud.settingsOpen) {
      hud.toggleSettings(false);
      return true;
    }
    return false;
  };

  function readInput() {
    if (isShowcasing) {
      return { throttle: 0, brake: 0, steer: 0, handbrake: false };
    }
    const kbThrottle = keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0;
    const kbBrake = keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0;
    const kbLeft = keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0;
    const kbRight = keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0;
    const kbHB = keys.has('Space');
    const tc = currentMode === 'mobile' ? touchControls.getInput() : { throttle: 0, brake: 0, steer: 0, handbrake: false };
    return {
      throttle: Math.max(kbThrottle, tc.throttle),
      brake: Math.max(kbBrake, tc.brake),
      steer: Math.max(-1, Math.min(1, kbLeft - kbRight + tc.steer)),
      handbrake: kbHB || tc.handbrake,
    };
  }

  // ---------- Main Render Loop ----------
  let lastTime = performance.now();
  let accum = 0;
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
  };

  function renderFrame() {
    if (contextLost) return;
    const p = GRAPHICS_PRESETS[currentPresetKey];
    if (p.bloom && composer) {
      composer.render();
    } else {
      renderer.render(scene, camera);
    }
  }

  function animate(now) {
    requestAnimationFrame(animate);
    if (appPaused) {
      lastTime = now;
      return;
    }
    const rawDt = Math.min(0.08, Math.max(0.001, (now - lastTime) / 1000));
    lastTime = now;

    const input = readInput();
    const wetness = WEATHER_PRESETS[currentWeatherKey].wetness;
    accum += rawDt;
    let substeps = 0;
    while (accum >= fixedStep && substeps < 4) {
      physics.step(fixedStep, input, wetness);
      accum -= fixedStep;
      substeps++;
    }

    streamer.update(physics.state.x, physics.state.z);
    carVisual.syncVisuals(physics.state, rawDt, headlightsOn, wetness);
    chaseCam.update(rawDt, physics.state, isShowcasing);
    skyWeather.update(rawDt, camera.position);
    ocean.update(rawDt);
    audio.update(physics.state);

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

    hud.update(physics.state, stats);
  }

  // Warm up one complete frame behind the loading screen before revealing!
  onProgress(98, 'Entering Ocean Drive...');
  await nextFrame();
  carVisual.syncVisuals(physics.state, 0.016, headlightsOn, WEATHER_PRESETS[currentWeatherKey].wetness);
  skyWeather.update(0.016, camera.position);
  renderFrame();
  onProgress(100, 'Ready!');

  requestAnimationFrame(animate);

  // ---------- Verification & Diagnostics API ----------
  const api = {
    startDriving: () => {
      isShowcasing = false;
      hud.setShowcasing(false);
    },
    teleportCar,
    setControlMode,
    setTimePreset,
    setWeatherPreset,
    setGraphicsPreset,
    setCarPaint,
    setTouchControlsVisible: (v) => setControlMode(v ? 'mobile' : 'pc'),
    setCameraMode(idx) {
      chaseCam.modeIndex = idx % 4;
      chaseCam.resetSnap(physics.state);
    },
    toggleSettings: (open) => hud.toggleSettings(open),
    setOrbit(yaw, pitch) {
      chaseCam.orbitYaw = yaw;
      chaseCam.orbitPitch = pitch;
      chaseCam.initialized = false;
    },
    getState() {
      return {
        car: { ...physics.state },
        stats: { ...stats },
        mode: currentMode,
        preset: currentPresetKey,
        touchVisible: touchControls.visible,
        time: currentTimeKey,
        weather: currentWeatherKey,
        headlightsOn,
        cameraMode: chaseCam.getMode().id,
        bloomActive: Boolean(GRAPHICS_PRESETS[currentPresetKey].bloom && composer),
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
      chaseCam.resetSnap(physics.state);
      skyWeather.update(0.016, camera.position);
      renderFrame();
      return { ...physics.state };
    },
  };

  window.__VICE_COAST__ = api;
  return api;
}
