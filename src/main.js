import * as THREE from 'three';
import {
  CAR_PAINTS,
  GRAPHICS_PRESETS,
  SPAWN_POINT,
  TIME_PRESETS,
  WEATHER_PRESETS,
} from './core/config.js';
import { createProceduralTextures } from './core/textures.js';
import { SkyAndWeather } from './world/skyAndWeather.js';
import { OceanSystem } from './world/ocean.js';
import { ChunkStreamer } from './world/chunkStreamer.js';
import { SportsCarVisual } from './vehicle/sportsCar.js';
import { CarPhysics } from './vehicle/physics.js';
import { CarAudio } from './vehicle/audio.js';
import { ChaseCamera } from './camera/chaseCamera.js';
import { HudController } from './ui/hud.js';
import { TouchControls } from './ui/touchControls.js';

const canvas = document.getElementById('game-canvas');

// ---------- WebGL2 Check ----------
function detectWebGL2Support() {
  try {
    const testCanvas = document.createElement('canvas');
    const gl = testCanvas.getContext('webgl2', { powerPreference: 'high-performance' });
    return Boolean(gl);
  } catch {
    return false;
  }
}

if (!detectWebGL2Support()) {
  const fb = document.getElementById('webgl-fallback');
  if (fb) fb.classList.remove('hidden');
  throw new Error('WebGL2 is not supported on this device.');
}

// ---------- Auto Graphics Preset Detection ----------
function detectRecommendedPreset() {
  const isTouch = TouchControls.isTouchDevice();
  const cores = navigator.hardwareConcurrency || 4;
  const mem = navigator.deviceMemory || (isTouch ? 4 : 8);
  let rendererStr = '';
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2');
    if (gl) {
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      if (ext) rendererStr = String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || '');
    }
  } catch {}

  const r = rendererStr.toLowerCase();
  const isSoftware = r.includes('swiftshader') || r.includes('llvmpipe') || r.includes('software');
  if (isTouch) {
    // Mid-range vs low-end vs flagship Android GPU heuristic
    if (isSoftware || mem <= 3 || cores <= 4 || /mali-g5[0-2]|mali-t|adreno.*(50[0-9]|610|612)|powervr/i.test(r)) {
      return 'low';
    }
    if (mem >= 8 && /adreno.*(7[3-9]|8[0-9])|immortalis|mali-g715|mali-g720|apple/i.test(r)) {
      return 'high';
    }
    return 'medium';
  }
  return 'medium'; // GTX 1650 desktop target default
}

const autoPresetKey = detectRecommendedPreset();
let currentPresetKey = autoPresetKey;
let currentTimeKey = 'golden';
let currentWeatherKey = 'clear';
let headlightsOn = false;
let isShowcasing = true;
let appPaused = false;

// ---------- Renderer & Scene ----------
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: GRAPHICS_PRESETS[currentPresetKey].antialias,
  powerPreference: 'high-performance',
  preserveDrawingBuffer: false,
});
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = TIME_PRESETS[currentTimeKey].exposure;
renderer.shadowMap.enabled = GRAPHICS_PRESETS[currentPresetKey].shadowsEnabled;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, GRAPHICS_PRESETS[currentPresetKey].pixelRatio));

const scene = new THREE.Scene();

const camera = new THREE.PerspectiveCamera(56, window.innerWidth / window.innerHeight, 0.25, 6500);
const chaseCam = new ChaseCamera(camera);

// ---------- Offline Procedural PBR Textures ----------
const textures = createProceduralTextures();

// ---------- Atmosphere, Sky, Lighting & Weather ----------
const skyWeather = new SkyAndWeather(
  scene,
  renderer,
  TIME_PRESETS[currentTimeKey],
  WEATHER_PRESETS[currentWeatherKey],
  GRAPHICS_PRESETS[currentPresetKey].rainCount
);

// ---------- Custom GLSL Animated Tropical Ocean ----------
const ocean = new OceanSystem(
  scene,
  TIME_PRESETS[currentTimeKey],
  WEATHER_PRESETS[currentWeatherKey],
  GRAPHICS_PRESETS[currentPresetKey].oceanSegments
);
ocean.syncLighting(
  TIME_PRESETS[currentTimeKey],
  WEATHER_PRESETS[currentWeatherKey],
  skyWeather.sunDir,
  skyWeather.fog.color,
  skyWeather.fog.density
);

// ---------- 4x4 km Chunk-Streamed World (World Partition Equivalent) ----------
const streamer = new ChunkStreamer(
  scene,
  textures,
  GRAPHICS_PRESETS[currentPresetKey].chunkRadius,
  GRAPHICS_PRESETS[currentPresetKey].palmDensityScale
);

// ---------- Realistic Sports Car, Physics & Audio ----------
const physics = new CarPhysics();
const carVisual = new SportsCarVisual(textures, CAR_PAINTS[0]);
scene.add(carVisual.root);
scene.add(carVisual.smokeGroup);
const audio = new CarAudio();

// Stream initial chunks around spawn point immediately so frame 1 is complete!
streamer.update(physics.state.x, physics.state.z, true);
streamer.syncAtmosphere(
  TIME_PRESETS[currentTimeKey].nightFactor,
  WEATHER_PRESETS[currentWeatherKey].wetness,
  WEATHER_PRESETS[currentWeatherKey].windSpeed
);

// Apply active presets cleanly
function applyWorldAtmosphere(rebuildEnv = false) {
  const preset = GRAPHICS_PRESETS[currentPresetKey];
  const tp = TIME_PRESETS[currentTimeKey];
  const wp = WEATHER_PRESETS[currentWeatherKey];
  skyWeather.applyPresets(tp, wp, preset.fogDensity, preset.shadowMapSize, rebuildEnv);
  ocean.syncLighting(tp, wp, skyWeather.sunDir, skyWeather.fog.color, skyWeather.fog.density);
  streamer.syncAtmosphere(tp.nightFactor, wp.wetness, wp.windSpeed);
  if (tp.nightFactor > 0.65 || wp.rainIntensity > 0.4) {
    headlightsOn = true;
    const btn = document.getElementById('btn-lights');
    if (btn) btn.classList.add('active');
  }
}

function setGraphicsPreset(key) {
  if (!GRAPHICS_PRESETS[key]) return;
  currentPresetKey = key;
  const p = GRAPHICS_PRESETS[key];
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, p.pixelRatio));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = p.shadowsEnabled;
  ocean.setSegments(p.oceanSegments);
  skyWeather.buildRain(p.rainCount);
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

function startDriving() {
  if (!isShowcasing) return;
  isShowcasing = false;
  hud.setShowcasing(false);
  chaseCam.resetSnap(physics.state);
  audio.unlock();
}

// ---------- HUD Controller ----------
const hud = new HudController({
  onStartDriving: startDriving,
  onSetGraphics: setGraphicsPreset,
  onSetTime: setTimePreset,
  onSetWeather: setWeatherPreset,
  onSetPaint: setCarPaint,
  onTeleport: (x, z, yaw) => {
    teleportCar(x, z, yaw);
    if (isShowcasing) startDriving();
  },
  onCycleCamera: () => chaseCam.cycleMode(),
  onToggleLights: () => {
    headlightsOn = !headlightsOn;
    return headlightsOn;
  },
  onToggleAudio: () => {
    audio.setEnabled(!audio.enabled);
    return audio.enabled;
  },
  onResetCar: () => {
    teleportCar(SPAWN_POINT.x, SPAWN_POINT.z, SPAWN_POINT.yaw);
  },
});

// Auto-headlights on at Golden Hour for sleek tail/DRL look!
headlightsOn = true;
document.getElementById('btn-lights').classList.add('active');
hud.syncActiveChip('opt-graphics', currentPresetKey);

// ---------- GTA-Style Mobile Multi-Touch Controls ----------
const touchControls = new TouchControls({
  onCycleCamera: () => {
    const mode = chaseCam.cycleMode();
    document.getElementById('btn-camera').textContent = `Camera: ${mode.label} (C)`;
    return mode;
  },
  onToggleLights: () => {
    headlightsOn = !headlightsOn;
    document.getElementById('btn-lights').classList.toggle('active', headlightsOn);
    return headlightsOn;
  },
  onToggleSettings: () => {
    hud.toggleSettings();
  },
});
touchControls.syncLightsButton(headlightsOn);
touchControls.setVisible(TouchControls.isTouchDevice());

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
  if (isShowcasing && (k === 'Enter' || k === 'KeyW' || k === 'ArrowUp' || k === 'Space')) {
    startDriving();
    return;
  }
  if (k === 'Escape') {
    hud.toggleSettings();
  } else if (k === 'KeyC') {
    const mode = chaseCam.cycleMode();
    document.getElementById('btn-camera').textContent = `Camera: ${mode.label} (C)`;
    const lbl = document.getElementById('touch-cam-label');
    if (lbl) lbl.textContent = mode.label;
  } else if (k === 'KeyH') {
    headlightsOn = !headlightsOn;
    document.getElementById('btn-lights').classList.toggle('active', headlightsOn);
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

// Mouse / touch drag orbit look strictly on the 3D canvas (tracked by pointerId so multi-touch buttons stay independent!)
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
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, GRAPHICS_PRESETS[currentPresetKey].pixelRatio));
});

// Handle Android WebView / browser app pause & resume cleanly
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
  const tc = touchControls.getInput();
  const steer = Math.max(-1, Math.min(1, kbLeft - kbRight + tc.steer));
  return {
    throttle: Math.max(kbThrottle, tc.throttle),
    brake: Math.max(kbBrake, tc.brake),
    steer, // positive = turn left (+yaw in Three.js)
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

function animate(now) {
  requestAnimationFrame(animate);
  if (appPaused) {
    lastTime = now;
    return;
  }
  const rawDt = Math.min(0.08, Math.max(0.001, (now - lastTime) / 1000));
  lastTime = now;

  // Fixed-timestep vehicle physics for deterministic handling across any FPS!
  const input = readInput();
  const wetness = WEATHER_PRESETS[currentWeatherKey].wetness;
  accum += rawDt;
  let substeps = 0;
  while (accum >= fixedStep && substeps < 4) {
    physics.step(fixedStep, input, wetness);
    accum -= fixedStep;
    substeps++;
  }

  // Update world streaming & animated systems
  streamer.update(physics.state.x, physics.state.z);
  carVisual.syncVisuals(physics.state, rawDt, headlightsOn, wetness);
  chaseCam.update(rawDt, physics.state, isShowcasing);
  skyWeather.update(rawDt, camera.position);
  ocean.update(rawDt);
  audio.update(physics.state);

  renderer.render(scene, camera);

  // Performance metrics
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

requestAnimationFrame(animate);

// ---------- Verification & Diagnostics Hook ----------
window.__VICE_COAST__ = {
  startDriving,
  teleportCar,
  setTimePreset,
  setWeatherPreset,
  setGraphicsPreset,
  setCarPaint,
  setTouchControlsVisible(v) {
    touchControls.setVisible(v);
  },
  setCameraMode(idx) {
    chaseCam.modeIndex = idx % 4;
    chaseCam.resetSnap(physics.state);
  },
  toggleSettings(open) {
    return hud.toggleSettings(open);
  },
  setOrbit(yaw, pitch) {
    chaseCam.orbitYaw = yaw;
    chaseCam.orbitPitch = pitch;
    chaseCam.initialized = false;
  },
  getState() {
    return {
      car: { ...physics.state },
      stats: { ...stats },
      preset: currentPresetKey,
      autoPreset: autoPresetKey,
      touchVisible: touchControls.visible,
      time: currentTimeKey,
      weather: currentWeatherKey,
      headlightsOn,
      isShowcasing,
      cameraMode: chaseCam.getMode().id,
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
    renderer.render(scene, camera);
    return { ...physics.state };
  },
};
