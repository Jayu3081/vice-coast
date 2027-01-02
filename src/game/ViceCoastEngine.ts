import {
  ArcRotateCamera,
  Color3,
  Color4,
  DefaultRenderingPipeline,
  DirectionalLight,
  Engine,
  FreeCamera,
  HDRCubeTexture,
  HemisphericLight,
  ParticleSystem,
  Scene,
  SceneInstrumentation,
  ShadowGenerator,
  Texture,
  Vector3,
  WebGPUEngine,
} from '@babylonjs/core';
import type { AbstractEngine } from '@babylonjs/core';
import { AudioEngine } from './audioEngine';
import { buildCoastalWorld, type CoastalWorldHandle } from './buildCoastalWorld';
import {
  BODYKIT_OPTIONS,
  CAR_MAP,
  getEffectiveStats,
  SPOILER_OPTIONS,
  UPGRADE_DEFS,
  WHEEL_FINISHES,
} from './carCatalog';
import { ENV_PRESETS } from './environments';
import { buildGarageStage, type GarageStageHandle } from './garageStage';
import { GRAPHICS_PRESETS, presetToManualSettings } from './graphicsPresets';
import { loadProgression, saveProgression, addReward, createInitialProgression, ensureCustomization } from './progressionStore';
import { RaceSystem } from './raceSystem';
import { VehicleDamageSystem } from './damageSystem';
import { loadVehicle, type HeroCarRig } from './vehicleLoader';
import { DISTRICT_MAP, resolveCollisions, sampleWorldSurface } from './worldLayout';
import {
  CAR_PAINT_PRESETS,
  type CameraMode,
  type CarCustomization,
  type CarId,
  type DeviceMode,
  type DistrictId,
  type DrivingInput,
  type EnvironmentId,
  type ManualGraphicsSettings,
  type PerfStats,
  type ProgressionState,
  type QualityTier,
  type RaceId,
  type UpgradeKey,
  type ViceCoastSnapshot,
} from '../types';

declare global {
  interface Window {
    __VICE_COAST__?: {
      ready: boolean;
      setEnv: (id: EnvironmentId) => Promise<void>;
      setCamera: (mode: CameraMode) => void;
      setQuality: (preset: QualityTier) => void;
      setOrbit: (alphaDeg: number, betaDeg: number, radius: number, targetOffset?: [number, number, number]) => void;
      setFixedCamera: (pos: [number, number, number], target: [number, number, number], fov?: number) => void;
      setPaint: (id: string) => void;
      setInput: (inp: Partial<DrivingInput>) => void;
      setHeadlights: (on: boolean) => void;
      teleport: (id: DistrictId) => void;
      resetCar: () => void;
      openGarage: (carId?: CarId) => Promise<void>;
      closeGarage: () => Promise<void>;
      previewCar: (carId: CarId) => Promise<void>;
      setCustomization: (patch: Partial<CarCustomization>) => void;
      buyCar: (carId: CarId) => boolean;
      buyUpgrade: (key: UpgradeKey) => boolean;
      repairCar: () => boolean;
      simulateImpact: (speedMs: number, localX: number, localZ: number) => void;
      getChaseCamMetrics: () => { dist: number; height: number; fov: number; speedKmh: number };
      getCockpitCamMetrics: () => { localX: number; localY: number; localZ: number; fov: number; pitchDeg: number; yawDeg: number; speedKmh: number };
      getRaceRivalPositions: () => Array<{ name: string; x: number; z: number }>;
      setCarPose: (x: number, z: number, yaw: number, vx?: number, vz?: number) => void;
      previewBrandAudio: (profileId: string) => Promise<void>;
      getAudioDiagnostics: () => ReturnType<AudioEngine['getDiagnostics']>;
      startRace: (id: RaceId) => void;
      abortRace: () => void;
      getStats: () => ViceCoastSnapshot;
    };
  }
}

export class ViceCoastEngine {
  private canvas: HTMLCanvasElement;
  private engine!: AbstractEngine;
  private scene!: Scene;
  private backend: 'WebGPU' | 'WebGL2' = 'WebGL2';
  private gpuRenderer = 'Unknown';
  private hemiLight!: HemisphericLight;
  private sunLight!: DirectionalLight;
  private shadowGen!: ShadowGenerator;
  private pipeline: DefaultRenderingPipeline | null = null;
  private glowLayer: { intensity: number } | null = null;
  private world!: CoastalWorldHandle;
  private garageStage!: GarageStageHandle;
  private car!: HeroCarRig;
  private garagePreviewRig: HeroCarRig | null = null;
  private audio = new AudioEngine();
  private raceSystem!: RaceSystem;
  private damageSystem!: VehicleDamageSystem;
  private manualGraphics: ManualGraphicsSettings = presetToManualSettings('high');
  private gpsWaypoint: [number, number] | null = null;
  private garageRevActive = false;
  private garageRevRpm = 1000;
  private thunderTimer = 7.5;
  private lightningFlash = 0;
  private camShake = 0;

  private chaseCam!: FreeCamera;
  private cockpitCam!: FreeCamera;
  private orbitCam!: ArcRotateCamera;
  private qaCam!: FreeCamera;

  private hdriCache = new Map<EnvironmentId, HDRCubeTexture>();
  private rainSystem: ParticleSystem | null = null;
  private sprayLeft: ParticleSystem | null = null;
  private sprayRight: ParticleSystem | null = null;
  private smokeLeft: ParticleSystem | null = null;
  private smokeRight: ParticleSystem | null = null;
  private instrumentation: SceneInstrumentation | null = null;

  // Persistent progression
  private progression: ProgressionState = loadProgression();

  // Vehicle physics state
  private carPos = new Vector3(3.2, 0, -28);
  private carYaw = 0; // 0 = facing +Z
  private velX = 0;
  private velZ = 0;
  private speed = 0; // signed forward speed m/s
  private driftAngleDeg = 0;
  private drifting = false;
  private absActive = false;
  private nitroFuel = 1.0;
  private gripFactor = 1.0;
  private surfaceKind = 'asphalt';
  private steerAngle = 0;
  private wheelSpin = 0;
  private pitch = 0;
  private roll = 0;
  private suspY = 0;
  private suspVel = 0;
  private prevGroundY = 0;
  private gear = 1;
  private rpm = 950;
  private shiftDip = 0;
  private headlightsOn = false;
  private rainEnabled = false;

  // Inputs
  private keys = new Set<string>();
  private touchInput: DrivingInput = { throttle: 0, brake: 0, steer: 0, handbrake: false, nitro: false };
  private qaInputOverride: Partial<DrivingInput> | null = null;

  // Modes
  private currentEnv: EnvironmentId = 'day';
  private currentCam: CameraMode = 'orbit';
  private qualityTier: QualityTier = 'high';
  private deviceMode: DeviceMode = 'pc';
  private inGame = false;
  private inGarage = false;
  private garagePreviewCarId: CarId = this.progression.selectedCarId;
  private disposed = false;
  private switchingCar = false;

  // Phase 5 optimization, thermal governor & stability state
  private adaptiveScale = 1.0;
  private particleScale = 1.0;
  private shadowSizeActive = 1024;
  private thermalWindowMs = 0;
  private thermalFrames = 0;
  private thermalSlowWindows = 0;
  private loadStartMs = 0;
  private loadTimeMs = 0;
  private tabHidden = false;
  private contextLost = false;
  private frozenStaticMeshes = 0;

  private loadProgress = 0;
  private loadStatus = 'Initializing renderer...';
  private onSnapshot: (snap: ViceCoastSnapshot) => void;
  private lastUiEmit = 0;
  private dashTimer = 0;
  private totalTime = 0;
  private chaseCamPos = new Vector3(3.2, 2.3, -35.5);
  private totalTrianglesCache = 0;
  private currentDistrictId: DistrictId = 'beachfront';
  private currentDistrictName = 'Beachfront Highway';
  private culledChunks = 0;
  private totalChunks = 0;
  private eventNotice: string | null = null;
  private noticeTimer = 0;

  // Mouse camera look & zoom state (Chase / Cockpit modes)
  private mouseYawOffset = 0;
  private mousePitchOffset = 0;
  private mouseDragging = false;
  private lastMouseX = 0;
  private lastMouseY = 0;
  private mouseSensitivity = 1.0;
  private chaseDistOffset = 0;

  constructor(canvas: HTMLCanvasElement, onSnapshot: (snap: ViceCoastSnapshot) => void) {
    this.canvas = canvas;
    this.onSnapshot = onSnapshot;
  }

  public async init(deviceMode: DeviceMode, quality: QualityTier): Promise<void> {
    this.deviceMode = deviceMode;
    this.qualityTier = quality;
    this.loadStartMs = performance.now();
    this.emitSnapshot(false);

    const cfg = GRAPHICS_PRESETS[quality];
    const isIOS = /iPhone|iPad|iPod/i.test(navigator.userAgent || '') || (/Macintosh/i.test(navigator.userAgent || '') && (navigator.maxTouchPoints || 0) > 1);
    const isMobileEngine = this.deviceMode === 'mobile' || isIOS || /Android/i.test(navigator.userAgent || '');
    const forceWebGL2 = isMobileEngine || new URLSearchParams(window.location.search).get('backend') === 'webgl2';
    let initializedWebGPU = false;

    if (!forceWebGL2 && typeof navigator !== 'undefined' && 'gpu' in navigator) {
      try {
        const adapter = await (navigator as unknown as { gpu: { requestAdapter: () => Promise<unknown | null> } }).gpu.requestAdapter();
        if (adapter) {
          const wgpu = new WebGPUEngine(this.canvas, {
            antialias: quality !== 'low',
            adaptToDeviceRatio: true,
            powerPreference: 'high-performance',
          });
          await wgpu.initAsync();
          this.engine = wgpu;
          this.backend = 'WebGPU';
          this.gpuRenderer = 'WebGPU Adapter';
          initializedWebGPU = true;
        }
      } catch (e) {
        console.warn('WebGPU init failed, falling back cleanly to WebGL2:', e);
      }
    }

    if (!initializedWebGPU) {
      const glEngine = new Engine(this.canvas, true, {
        alpha: false,
        preserveDrawingBuffer: false,
        stencil: true,
        antialias: isMobileEngine || quality !== 'low',
        powerPreference: isMobileEngine ? 'default' : 'high-performance',
        failIfMajorPerformanceCaveat: false,
      });
      this.engine = glEngine;
      this.backend = 'WebGL2';
      try {
        const info = glEngine.getGlInfo();
        this.gpuRenderer = info?.renderer || 'WebGL2';
      } catch {
        this.gpuRenderer = 'WebGL2';
      }
    }

    this.applyResolutionScaling();

    this.scene = new Scene(this.engine);
    this.scene.clearColor = new Color4(0.32, 0.54, 0.78, 1.0);
    this.scene.useRightHandedSystem = false;
    this.scene.blockMaterialDirtyMechanism = false;
    this.instrumentation = new SceneInstrumentation(this.scene);
    this.instrumentation.captureFrameTime = true;

    this.updateLoad(10, `Renderer ready (${this.backend}). Creating lighting & cameras...`);

    this.hemiLight = new HemisphericLight('hemi_sky', new Vector3(0, 1, 0), this.scene);
    this.sunLight = new DirectionalLight('sun_dir', new Vector3(-0.48, -0.78, 0.38).normalize(), this.scene);
    this.sunLight.position = new Vector3(45, 70, -40);
    this.shadowSizeActive = this.resolveShadowSize();
    this.shadowGen = new ShadowGenerator(isMobileEngine ? Math.min(512, this.shadowSizeActive) : this.shadowSizeActive, this.sunLight);
    this.shadowGen.usePercentageCloserFiltering = true;
    this.shadowGen.filteringQuality =
      cfg.shadowQuality === 'high'
        ? ShadowGenerator.QUALITY_HIGH
        : cfg.shadowQuality === 'medium'
        ? ShadowGenerator.QUALITY_MEDIUM
        : ShadowGenerator.QUALITY_LOW;
    this.shadowGen.bias = 0.0008;
    this.shadowGen.normalBias = 0.03;
    this.sunLight.shadowEnabled = cfg.shadowEnabled;

    // Cameras (keep maxZ >= 2400 so 1050m-radius sky dome never clips; chunk streaming enforces cfg.drawDistance!)
    const safeFar = Math.max(2400, cfg.drawDistance);
    this.chaseCam = new FreeCamera('chase_cam', new Vector3(3.2, 2.08, -34.2), this.scene);
    this.chaseCam.minZ = 0.15;
    this.chaseCam.maxZ = safeFar;
    this.chaseCam.fov = 0.88;

    this.cockpitCam = new FreeCamera('cockpit_cam', new Vector3(2.84, 1.02, -28.18), this.scene);
    this.cockpitCam.minZ = 0.05;
    this.cockpitCam.maxZ = safeFar;
    this.cockpitCam.fov = 1.04;

    this.orbitCam = new ArcRotateCamera('orbit_cam', -Math.PI * 0.72, 1.34, 6.2, new Vector3(3.2, 0.75, -28), this.scene);
    this.orbitCam.lowerRadiusLimit = 2.4;
    this.orbitCam.upperRadiusLimit = 32;
    this.orbitCam.lowerBetaLimit = 0.22;
    this.orbitCam.upperBetaLimit = Math.PI * 0.485;
    this.orbitCam.wheelPrecision = 26;
    this.orbitCam.minZ = 0.1;
    this.orbitCam.maxZ = safeFar;
    this.orbitCam.attachControl(this.canvas, true);

    this.qaCam = new FreeCamera('qa_cam', new Vector3(3.2, 2.0, -36), this.scene);
    this.qaCam.minZ = 0.08;
    this.qaCam.maxZ = safeFar;

    this.scene.activeCamera = this.orbitCam;

    // Always enable direct PBR ACES tone mapping; only attach DefaultRenderingPipeline on desktop!
    // Skipping DefaultRenderingPipeline on iOS/mobile renders straight to the hardware backbuffer
    // (eliminates blank-canvas post-process FBO bugs on iOS WebKit & cuts VRAM dramatically).
    this.scene.imageProcessingConfiguration.toneMappingEnabled = true;
    this.scene.imageProcessingConfiguration.toneMappingType = 1;
    if (!isMobileEngine) {
      this.pipeline = new DefaultRenderingPipeline('vice_pipeline', true, this.scene, [
        this.chaseCam,
        this.cockpitCam,
        this.orbitCam,
        this.qaCam,
      ]);
      this.pipeline.samples = cfg.msaaSamples;
      this.pipeline.fxaaEnabled = cfg.fxaaEnabled;
      this.pipeline.bloomEnabled = cfg.bloomEnabled;
      this.pipeline.bloomKernel = 48;
      this.pipeline.bloomScale = 0.5;
      this.pipeline.imageProcessingEnabled = true;
      this.pipeline.imageProcessing.toneMappingEnabled = true;
      this.pipeline.imageProcessing.toneMappingType = 1;
      this.pipeline.sharpenEnabled = cfg.sharpenEnabled;
      this.pipeline.sharpen.edgeAmount = 0.22;
      // Keep GlowLayer disabled by default so HDR DefaultRenderingPipeline bloomThreshold handles neon halos cleanly
      // without washing out white limestone sidewalks, car speculars, or doubling full-scene pass cost on GTX 1650!
      this.glowLayer = null;
    } else {
      this.pipeline = null;
      this.glowLayer = null;
    }

    this.updateLoad(24, 'Building Vice Coast open-world metropolis...');
    this.world = await buildCoastalWorld(
      this.scene,
      this.sunLight,
      this.shadowGen,
      ENV_PRESETS[this.currentEnv],
      (msg) => this.updateLoad(Math.min(58, this.loadProgress + 7), msg),
      isMobileEngine
    );
    this.frozenStaticMeshes = this.world.frozenStaticMeshes;

    // Build luxury showroom stage, race engine & real-time vehicle damage system
    this.garageStage = buildGarageStage(this.scene);
    this.raceSystem = new RaceSystem(this.scene);
    this.damageSystem = new VehicleDamageSystem(this.scene);
    this.raceSystem.onBeep = (f, d) => this.audio.playTone(f, d, 'triangle', 0.08);
    this.raceSystem.onFinish = (def, medal, cash, xp, timeSec, driftPts) => {
      if (medal === 'WIN' || medal === 'GOLD') this.progression.racesWon += 1;
      if (def.mode === 'drift') {
        const prev = this.progression.bestDrift[def.id] || 0;
        if (driftPts > prev) this.progression.bestDrift[def.id] = driftPts;
      } else {
        const prev = this.progression.bestTimes[def.id];
        if (!prev || timeSec < prev) this.progression.bestTimes[def.id] = Number(timeSec.toFixed(2));
      }
      const res = addReward(this.progression, cash, xp);
      this.showNotice(
        res.leveledUp
          ? `${medal}! +$${cash.toLocaleString()} • LEVEL ${res.newLevel}!`
          : `${medal}! +$${cash.toLocaleString()} • +${xp} XP`
      );
      this.emitSnapshot(true);
    };

    // Load player's selected supercar
    this.updateLoad(66, `Loading ${CAR_MAP[this.progression.selectedCarId].name}...`);
    this.car = await this.spawnPlayerCar(this.progression.selectedCarId);
    this.car.root.position.copyFrom(this.carPos);
    this.car.root.rotation.y = this.carYaw;
    this.damageSystem.attachToCar(
      this.car.bodyPivot,
      this.car.boundsSize.length,
      this.car.boundsSize.width,
      this.car.boundsSize.height
    );
    void this.audio.selectCar(this.car.carId, false);

    this.totalTrianglesCache = this.scene.meshes.reduce((acc, m) => acc + Math.round(m.getTotalIndices() / 3), 0);
    this.setupWeatherParticles();

    this.updateLoad(86, 'Loading coastal HDRI lighting probe...');
    await this.setEnvironment(this.currentEnv);

    // Apply complete 5-tier preset settings (anisotropy, mirror RTT, shadow refresh, streaming scale, particles)
    this.applyGraphicsPreset(this.qualityTier);

    // Release redundant CPU-side texture ArrayBuffers on desktop ONLY after GPU upload settles
    if (!isMobileEngine) {
      setTimeout(() => {
        if (!this.disposed) {
          try {
            this.scene.cleanCachedTextureBuffer();
          } catch {
            // Non-fatal
          }
        }
      }, 8000);
    }

    this.bindEvents();
    this.registerQaHook();

    this.loadTimeMs = Math.round(performance.now() - this.loadStartMs);
    this.updateLoad(100, 'Ready.');
    this.emitSnapshot(true);

    let renderErrShown = false;
    this.engine.runRenderLoop(() => {
      if (this.disposed || this.tabHidden || this.contextLost) return;
      const dt = Math.min(0.05, Math.max(0.001, this.engine.getDeltaTime() / 1000));
      try {
        this.tick(dt);
        this.scene.render();
      } catch (err) {
        if (!renderErrShown) {
          renderErrShown = true;
          console.error('Vice Coast render error:', err);
          this.showNotice(`Render error: ${err instanceof Error ? err.message : String(err)}`, 8.0);
          this.emitSnapshot(true);
        }
      }
    });
  }

  private async spawnPlayerCar(carId: CarId): Promise<HeroCarRig> {
    const custom = ensureCustomization(this.progression, carId);
    const paint = CAR_PAINT_PRESETS.find((p) => p.id === custom.paintId) || CAR_PAINT_PRESETS[0];
    return loadVehicle(this.scene, this.shadowGen, carId, paint, custom);
  }

  private showNotice(msg: string, duration = 3.4): void {
    this.eventNotice = msg;
    this.noticeTimer = duration;
  }

  private resolveShadowSize(): number {
    const cfg = GRAPHICS_PRESETS[this.qualityTier];
    return this.deviceMode === 'mobile' ? cfg.shadowSizeMobile : cfg.shadowSizePc;
  }

  private applyResolutionScaling(): void {
    const cfg = GRAPHICS_PRESETS[this.qualityTier];
    const maxDpr = this.deviceMode === 'mobile' ? cfg.maxDprMobile : cfg.maxDprPc;
    const baseDpr = Math.min(window.devicePixelRatio || 1, maxDpr);
    const targetDpr = Math.max(0.6, baseDpr * this.adaptiveScale);
    this.engine.setHardwareScalingLevel(1 / targetDpr);
  }

  public applyGraphicsPreset(preset: QualityTier): void {
    this.qualityTier = preset;
    this.manualGraphics = presetToManualSettings(preset);
    this.adaptiveScale = 1.0;
    this.thermalWindowMs = 0;
    this.thermalFrames = 0;
    this.thermalSlowWindows = 0;

    if (!this.engine || !this.scene) return;
    const cfg = GRAPHICS_PRESETS[preset];
    this.particleScale = cfg.particleScale;

    this.applyResolutionScaling();

    // Update draw distance on all cameras (keep maxZ >= 2400 so 1050m-radius sky dome never clips)
    const safeFar = Math.max(2400, cfg.drawDistance);
    for (const cam of [this.chaseCam, this.cockpitCam, this.orbitCam, this.qaCam]) {
      if (cam) cam.maxZ = safeFar;
    }

    // Update post-processing pipeline (keep mobile/iOS off MSAA/bloom RTTs to stay safely under Safari Jetsam limit)
    const isMob = this.deviceMode === 'mobile' || /iPhone|iPad|iPod|Android/i.test(navigator.userAgent || '');
    if (this.pipeline) {
      this.pipeline.samples = isMob ? 1 : cfg.msaaSamples;
      this.pipeline.fxaaEnabled = cfg.fxaaEnabled;
      this.pipeline.bloomEnabled = !isMob && cfg.bloomEnabled;
      this.pipeline.sharpenEnabled = !isMob && cfg.sharpenEnabled;
    }
    if (this.glowLayer) {
      this.glowLayer.intensity = !isMob && cfg.bloomEnabled ? 0.34 : 0.0;
    }

    // Update directional shadows (cap mobile/iOS shadow map at 512px for Safari Jetsam VRAM safety!)
    const desiredShadowSize = isMob ? Math.min(512, this.resolveShadowSize()) : this.resolveShadowSize();
    this.sunLight.shadowEnabled = cfg.shadowEnabled;
    if (this.shadowGen) {
      const shadowMap = this.shadowGen.getShadowMap();
      if (cfg.shadowEnabled && shadowMap && shadowMap.getSize().width !== desiredShadowSize) {
        try {
          shadowMap.resize(desiredShadowSize);
        } catch {
          // Backend fallback
        }
      }
      this.shadowSizeActive = cfg.shadowEnabled ? desiredShadowSize : 0;
      this.shadowGen.filteringQuality =
        cfg.shadowQuality === 'high'
          ? ShadowGenerator.QUALITY_HIGH
          : cfg.shadowQuality === 'medium'
          ? ShadowGenerator.QUALITY_MEDIUM
          : ShadowGenerator.QUALITY_LOW;
      if (shadowMap) {
        shadowMap.refreshRate = cfg.shadowEnabled ? Math.max(1, cfg.shadowRefreshRate) : 0;
      }
    }

    // Update world reflections, anisotropy, and chunk streaming cull radius
    this.world?.applyGraphicsConfig({
      anisotropy: cfg.anisotropy,
      reflectionsEnabled: cfg.reflectionsEnabled,
      mirrorSize: cfg.mirrorSize,
      mirrorBlurKernel: cfg.mirrorBlurKernel,
      mirrorRefreshRate: cfg.mirrorRefreshRate,
      streamRadiusScale: cfg.streamRadiusScale,
    });

    // Update rain particle emit rate immediately
    if (this.rainSystem) {
      this.rainSystem.emitRate = Math.round(1150 * this.particleScale);
    }

    this.emitSnapshot(true);
  }

  public applyManualGraphics(settings: ManualGraphicsSettings): void {
    this.manualGraphics = { ...settings };
    if (!this.engine || !this.scene) return;
    const isMob = this.deviceMode === 'mobile' || /iPhone|iPad|iPod|Android/i.test(navigator.userAgent || '');
    const maxDpr = isMob ? 1.5 : 2.2;
    const targetDpr = Math.max(0.5, Math.min(maxDpr, (window.devicePixelRatio || 1) * settings.resolutionScale));
    this.engine.setHardwareScalingLevel(1 / targetDpr);

    const safeFar = Math.max(2400, settings.drawDistance);
    for (const cam of [this.chaseCam, this.cockpitCam, this.orbitCam, this.qaCam]) {
      if (cam) cam.maxZ = safeFar;
    }

    this.scene.imageProcessingConfiguration.toneMappingEnabled = settings.postProcessing;
    if (this.pipeline) {
      this.pipeline.imageProcessingEnabled = settings.postProcessing;
      this.pipeline.fxaaEnabled = settings.antiAliasing !== 'off';
      this.pipeline.samples = isMob ? 1 : settings.antiAliasing === 'msaa4' ? 4 : settings.antiAliasing === 'msaa2' ? 2 : 1;
      this.pipeline.bloomEnabled = !isMob && settings.bloom;
    }
    if (this.glowLayer) {
      this.glowLayer.intensity = !isMob && settings.bloom ? 0.34 : 0.0;
    }

    if (this.inGarage || !settings.volumetricFog) {
      this.scene.fogMode = Scene.FOGMODE_NONE;
    } else {
      this.scene.fogMode = Scene.FOGMODE_EXP2;
      this.scene.fogDensity = ENV_PRESETS[this.currentEnv].fogDensity * 0.42;
    }

    if (this.car?.aoPlane) {
      this.car.aoPlane.isVisible = settings.ambientOcclusion !== 'off' && this.currentCam !== 'cockpit';
    }

    const pMap = { low: 0.3, medium: 0.65, high: 1.0, ultra: 1.45 } as const;
    this.particleScale = pMap[settings.particleQuality];

    const shMap = { off: 0, low: 512, medium: 1024, high: 2048, ultra: 4096 } as const;
    const desiredSh = isMob ? Math.min(512, shMap[settings.shadowQuality]) : shMap[settings.shadowQuality];
    this.sunLight.shadowEnabled = desiredSh > 0;
    if (this.shadowGen) {
      const sm = this.shadowGen.getShadowMap();
      if (desiredSh > 0 && sm && sm.getSize().width !== desiredSh) {
        try { sm.resize(desiredSh); } catch { /* fallback */ }
      }
      this.shadowSizeActive = desiredSh;
    }

    const anisoMap = { low: 1, medium: 4, high: 8, ultra: 16 } as const;
    const refMap = { off: 0, env: 0, 'planar-low': 256, 'planar-med': 512, 'planar-high': 1024 } as const;
    const mirrorSz = isMob ? 0 : refMap[settings.reflectionQuality];
    this.world?.applyGraphicsConfig({
      anisotropy: anisoMap[settings.textureQuality],
      reflectionsEnabled: mirrorSz > 0,
      mirrorSize: mirrorSz,
      mirrorBlurKernel: mirrorSz >= 512 ? 6 : 10,
      mirrorRefreshRate: mirrorSz >= 512 ? 1 : 2,
      streamRadiusScale: Math.max(0.48, Math.min(1.8, settings.drawDistance / 1800)),
    });
    this.emitSnapshot(true);
  }

  public setGpsWaypoint(wp: [number, number] | null): void {
    this.gpsWaypoint = wp;
    this.emitSnapshot(true);
  }

  public setGarageRev(active: boolean): void {
    this.garageRevActive = active;
    if (active) this.audio.start();
  }

  public async previewBrandAudio(profileId: string): Promise<void> {
    this.audio.start();
    await this.audio.selectCar(profileId, true);
    this.showNotice(
      profileId === 'bugattiChiron'
        ? 'AUDIO PREVIEW: Bugatti Chiron 8.0L W16 (CC BY 3.0)'
        : profileId === 'paganiHuayra'
        ? 'AUDIO PREVIEW: Pagani Huayra 6.0L TT-V12 (CC BY 3.0)'
        : `AUDIO PREVIEW: ${profileId}`,
      3.5
    );
    this.emitSnapshot(true);
  }

  public setDeviceAndQuality(device: DeviceMode, quality: QualityTier): void {
    this.deviceMode = device;
    this.applyGraphicsPreset(quality);
  }

  public enterGame(): void {
    this.inGame = true;
    this.engine?.resize();
    this.audio.start();
    this.setCamera('chase');
    this.emitSnapshot(true);
  }

  // ---------------- GARAGE SHOWROOM & CUSTOMIZATION ----------------
  public async openGarage(initialCarId?: CarId): Promise<void> {
    if (this.inGarage || this.switchingCar) return;
    this.inGarage = true;
    this.garageStage.setActive(true);
    this.speed = 0;
    this.velX = 0;
    this.velZ = 0;
    this.garagePreviewCarId = initialCarId || this.progression.selectedCarId;

    this.scene.fogMode = Scene.FOGMODE_NONE;
    this.car.root.setEnabled(false);

    this.orbitCam.target.copyFrom(this.garageStage.origin).addInPlace(new Vector3(0, 0.72, 0));
    this.orbitCam.alpha = -Math.PI * 0.74;
    this.orbitCam.beta = 1.34;
    this.orbitCam.radius = 5.6;
    this.orbitCam.attachControl(this.canvas, true);
    this.scene.activeCamera = this.orbitCam;
    this.emitSnapshot(true);

    await this.loadGaragePreview(this.garagePreviewCarId);
    this.emitSnapshot(true);
  }

  public async closeGarage(): Promise<void> {
    if (!this.inGarage) return;
    this.inGarage = false;
    this.garageRevActive = false;
    this.garageStage.setActive(false);

    if (this.garagePreviewRig) {
      this.garagePreviewRig.dispose();
      this.garagePreviewRig = null;
    }

    // Swap player's active road car if selection changed
    if (this.car.carId !== this.progression.selectedCarId) {
      this.switchingCar = true;
      this.damageSystem?.detach();
      const old = this.car;
      this.car = await this.spawnPlayerCar(this.progression.selectedCarId);
      old.dispose();
      this.damageSystem?.repair();
      this.damageSystem?.attachToCar(
        this.car.bodyPivot,
        this.car.boundsSize.length,
        this.car.boundsSize.width,
        this.car.boundsSize.height
      );
      void this.audio.selectCar(this.car.carId, true);
      this.switchingCar = false;
    } else {
      const custom = ensureCustomization(this.progression, this.car.carId);
      const paint = CAR_PAINT_PRESETS.find((p) => p.id === custom.paintId) || CAR_PAINT_PRESETS[0];
      this.car.applyCustomization(paint, custom);
    }

    this.car.root.setEnabled(true);
    this.car.root.position.copyFrom(this.carPos);
    this.car.root.rotation.y = this.carYaw;
    await this.setEnvironment(this.currentEnv);
    this.setCamera('chase');
    this.emitSnapshot(true);
  }

  private async loadGaragePreview(carId: CarId): Promise<void> {
    this.switchingCar = true;
    void this.audio.selectCar(carId, true);
    if (this.garagePreviewRig) {
      this.garagePreviewRig.dispose();
      this.garagePreviewRig = null;
    }
    const custom = ensureCustomization(this.progression, carId);
    const paint = CAR_PAINT_PRESETS.find((p) => p.id === custom.paintId) || CAR_PAINT_PRESETS[0];
    const rig = await loadVehicle(this.scene, this.shadowGen, carId, paint, custom);
    if (this.garagePreviewCarId !== carId || !this.inGarage) {
      rig.dispose();
      this.switchingCar = false;
      return;
    }
    this.garagePreviewRig = rig;
    this.garagePreviewRig.root.position.copyFrom(this.garageStage.origin);
    this.garagePreviewRig.root.rotation.y = Math.PI * 0.2;
    this.garagePreviewRig.setEnvironmentBoost(1.65);
    this.garagePreviewRig.setLights(true, false, 0);
    this.switchingCar = false;
  }

  public async previewGarageCar(carId: CarId): Promise<void> {
    if (!this.inGarage) return;
    this.garagePreviewCarId = carId;
    if (this.progression.ownedCars.includes(carId)) {
      this.progression.selectedCarId = carId;
      saveProgression(this.progression);
    }
    this.emitSnapshot(true);
    await this.loadGaragePreview(carId);
    this.emitSnapshot(true);
  }

  public buyCar(carId: CarId): boolean {
    const spec = CAR_MAP[carId];
    if (this.progression.ownedCars.includes(carId)) {
      this.progression.selectedCarId = carId;
      saveProgression(this.progression);
      this.emitSnapshot(true);
      return true;
    }
    if (this.progression.level < spec.unlockLevel) {
      this.showNotice(`Requires Level ${spec.unlockLevel} to unlock`);
      this.emitSnapshot(true);
      return false;
    }
    if (this.progression.money < spec.price) {
      this.showNotice(`Need $${(spec.price - this.progression.money).toLocaleString()} more`);
      this.emitSnapshot(true);
      return false;
    }
    this.progression.money -= spec.price;
    this.progression.ownedCars.push(carId);
    this.progression.selectedCarId = carId;
    ensureCustomization(this.progression, carId);
    saveProgression(this.progression);
    this.audio.playTone(784, 0.2, 'triangle', 0.09);
    this.showNotice(`Purchased ${spec.name}!`);
    this.emitSnapshot(true);
    return true;
  }

  public applyGarageCustomization(patch: Partial<CarCustomization>): void {
    const carId = this.inGarage ? this.garagePreviewCarId : this.car.carId;
    const custom = ensureCustomization(this.progression, carId);
    const owned = this.progression.ownedCars.includes(carId);

    // Charge cosmetic parts when owning car & choosing a paid new item
    if (owned) {
      let cost = 0;
      if (patch.wheelFinish && patch.wheelFinish !== custom.wheelFinish) {
        cost += WHEEL_FINISHES.find((w) => w.id === patch.wheelFinish)?.price || 0;
      }
      if (patch.spoiler && patch.spoiler !== custom.spoiler) {
        cost += SPOILER_OPTIONS.find((s) => s.id === patch.spoiler)?.price || 0;
      }
      if (patch.bodyKit && patch.bodyKit !== custom.bodyKit) {
        cost += BODYKIT_OPTIONS.find((b) => b.id === patch.bodyKit)?.price || 0;
      }
      if (cost > 0 && this.progression.money < cost) {
        this.showNotice(`Need $${cost.toLocaleString()} for this part`);
        this.emitSnapshot(true);
        return;
      }
      this.progression.money -= cost;
    }

    Object.assign(custom, patch);
    saveProgression(this.progression);

    const paint = CAR_PAINT_PRESETS.find((p) => p.id === custom.paintId) || CAR_PAINT_PRESETS[0];
    const targetRig = this.inGarage ? this.garagePreviewRig : this.car;
    targetRig?.applyCustomization(paint, custom);
    this.emitSnapshot(true);
  }

  public buyUpgrade(key: UpgradeKey): boolean {
    const carId = this.inGarage ? this.garagePreviewCarId : this.car.carId;
    if (!this.progression.ownedCars.includes(carId)) {
      this.showNotice('Purchase vehicle first');
      this.emitSnapshot(true);
      return false;
    }
    const custom = ensureCustomization(this.progression, carId);
    const curLv = custom.upgrades[key];
    if (curLv >= 3) return false;
    const def = UPGRADE_DEFS.find((d) => d.key === key)!;
    const cost = def.costs[curLv];
    if (this.progression.money < cost) {
      this.showNotice(`Need $${cost.toLocaleString()} for ${def.name} Lv.${curLv + 1}`);
      this.emitSnapshot(true);
      return false;
    }
    this.progression.money -= cost;
    custom.upgrades[key] = curLv + 1;
    saveProgression(this.progression);
    this.audio.playTone(660, 0.14, 'triangle', 0.08);
    this.showNotice(`${def.name} upgraded to Lv.${curLv + 1}!`);
    this.emitSnapshot(true);
    return true;
  }

  public repairCar(): boolean {
    const dmg = this.damageSystem?.getState();
    if (!dmg || dmg.repairCost === 0) {
      this.showNotice('VEHICLE ALREADY PRISTINE (100%)');
      this.emitSnapshot(true);
      return true;
    }
    const charge = this.progression.money >= dmg.repairCost ? dmg.repairCost : 0;
    this.progression.money -= charge;
    saveProgression(this.progression);
    this.damageSystem?.repair();
    this.audio.playTone(880, 0.16, 'triangle', 0.09);
    setTimeout(() => this.audio.playTone(1174, 0.18, 'triangle', 0.08), 90);
    this.showNotice(charge > 0 ? `REPAIRED TO 100% (-$${charge.toLocaleString()})` : 'EMERGENCY REPAIR TO 100%');
    this.emitSnapshot(true);
    return true;
  }

  // ---------------- RACING ----------------
  public startRace(id: RaceId): void {
    if (this.inGarage) void this.closeGarage();
    const startPose = this.raceSystem.start(id);
    this.carPos.set(startPose.spawnX, startPose.spawnY, startPose.spawnZ);
    this.carYaw = startPose.spawnYaw;
    this.velX = 0;
    this.velZ = 0;
    this.speed = 0;
    this.nitroFuel = 1.0;
    this.car.root.position.copyFrom(this.carPos);
    this.car.root.rotation.y = this.carYaw;
    this.chaseCamPos.set(
      this.carPos.x - Math.sin(this.carYaw) * 6.8,
      this.carPos.y + 2.2,
      this.carPos.z - Math.cos(this.carYaw) * 6.8
    );
    this.setCamera('chase');
    this.showNotice('RACE STARTING — GET READY!');
    this.emitSnapshot(true);
  }

  public abortRace(): void {
    this.raceSystem.abort();
    this.emitSnapshot(true);
  }

  // ---------------- ENVIRONMENT & CAMERA ----------------
  private async getOrLoadHdri(id: EnvironmentId): Promise<HDRCubeTexture> {
    const cached = this.hdriCache.get(id);
    if (cached) return cached;
    const preset = ENV_PRESETS[id];
    const isMob = this.deviceMode === 'mobile' || /iPhone|iPad|iPod|Android/i.test(navigator.userAgent || '');
    const tex = new HDRCubeTexture(preset.hdri, this.scene, isMob ? 128 : 256, false, !isMob, false, true);
    await new Promise<void>((resolve) => {
      const done = () => resolve();
      tex.onLoadObservable.addOnce(done);
      setTimeout(done, 4500);
    });
    this.hdriCache.set(id, tex);
    return tex;
  }

  public async setEnvironment(id: EnvironmentId): Promise<void> {
    this.currentEnv = id;
    const preset = ENV_PRESETS[id];
    const hdri = await this.getOrLoadHdri(id);
    this.scene.environmentTexture = hdri;
    this.scene.environmentIntensity = preset.envIntensity;

    this.hemiLight.diffuse = Color3.FromHexString(preset.hemiSky);
    this.hemiLight.groundColor = Color3.FromHexString(preset.hemiGround);
    this.hemiLight.intensity = preset.hemiIntensity;

    this.scene.imageProcessingConfiguration.exposure = preset.exposure;
    this.scene.imageProcessingConfiguration.contrast = preset.contrast;
    if (this.pipeline) {
      this.pipeline.imageProcessing.exposure = preset.exposure;
      this.pipeline.imageProcessing.contrast = preset.contrast;
      this.pipeline.bloomWeight = preset.bloomWeight;
      this.pipeline.bloomThreshold = preset.bloomThreshold;
    }

    this.headlightsOn = preset.headlightsDefault;
    this.rainEnabled = preset.rain;

    this.world.applyEnvironment(preset, this.car ? this.car.shadowCasters : []);
    if (this.inGarage) {
      this.scene.fogMode = Scene.FOGMODE_NONE;
    }
    if (this.car) {
      this.car.setEnvironmentBoost(preset.carEnvBoost);
      this.car.setWetness(preset.wetness);
      this.car.setLights(this.headlightsOn, false, 0);
    }

    if (this.rainSystem) {
      if (this.rainEnabled && !this.inGarage) this.rainSystem.start();
      else this.rainSystem.stop();
    }
    this.emitSnapshot(true);
  }

  public setCamera(mode: CameraMode): void {
    this.currentCam = mode;
    if (mode === 'chase') {
      this.orbitCam.detachControl();
      this.scene.activeCamera = this.chaseCam;
      this.car.aoPlane.isVisible = true;
    } else if (mode === 'cockpit') {
      this.orbitCam.detachControl();
      this.scene.activeCamera = this.cockpitCam;
      this.car.aoPlane.isVisible = false;
    } else {
      this.orbitCam.target.copyFrom(this.carPos).addInPlace(new Vector3(0, 0.72, 0));
      this.orbitCam.attachControl(this.canvas, true);
      this.scene.activeCamera = this.orbitCam;
      this.car.aoPlane.isVisible = true;
    }
    this.emitSnapshot(true);
  }

  public setPaint(paintId: string): void {
    this.applyGarageCustomization({ paintId });
  }

  public setHeadlights(on: boolean): void {
    this.headlightsOn = on;
    this.car.setLights(on, false, 0);
    this.emitSnapshot(true);
  }

  public setMuted(muted: boolean): void {
    this.audio.setMuted(muted);
  }

  public setVolume(v: number): void {
    this.audio.setVolume(Math.max(0, Math.min(1, v)));
  }

  public setMouseSensitivity(s: number): void {
    this.mouseSensitivity = Math.max(0.4, Math.min(2.4, s));
  }

  public async resetProgression(): Promise<void> {
    if (this.inGarage) await this.closeGarage();
    this.raceSystem.abort();
    this.progression = createInitialProgression();
    saveProgression(this.progression);

    if (this.car.carId !== this.progression.selectedCarId) {
      this.switchingCar = true;
      this.damageSystem?.detach();
      const old = this.car;
      this.car = await this.spawnPlayerCar(this.progression.selectedCarId);
      old.dispose();
      this.damageSystem?.repair();
      this.damageSystem?.attachToCar(
        this.car.bodyPivot,
        this.car.boundsSize.length,
        this.car.boundsSize.width,
        this.car.boundsSize.height
      );
      void this.audio.selectCar(this.car.carId, true);
      this.switchingCar = false;
    } else {
      this.damageSystem?.repair();
      const custom = ensureCustomization(this.progression, this.car.carId);
      const paint = CAR_PAINT_PRESETS.find((p) => p.id === custom.paintId) || CAR_PAINT_PRESETS[0];
      this.car.applyCustomization(paint, custom);
    }
    this.teleportToDistrict('beachfront');
    this.showNotice('SAVE DATA RESET TO DEFAULT');
    this.emitSnapshot(true);
  }

  public setTouchInput(partial: Partial<DrivingInput>): void {
    Object.assign(this.touchInput, partial);
  }

  public teleportToDistrict(id: DistrictId): void {
    const info = DISTRICT_MAP[id];
    if (!info) return;
    const [tx, tz, tyaw] = info.spawn;
    const surf = sampleWorldSurface(tx, tz);
    this.carPos.set(tx, surf.y, tz);
    this.carYaw = tyaw;
    this.velX = 0;
    this.velZ = 0;
    this.speed = 0;
    this.steerAngle = 0;
    this.pitch = 0;
    this.roll = 0;
    this.gear = 1;
    this.rpm = 950;
    this.currentDistrictId = surf.district.id;
    this.currentDistrictName = surf.district.name;
    this.car.root.position.copyFrom(this.carPos);
    this.car.root.rotation.y = this.carYaw;
    this.car.bodyPivot.rotation.set(0, 0, 0);
    const fx = Math.sin(tyaw);
    const fz = Math.cos(tyaw);
    this.chaseCamPos.set(tx - fx * 6.8, surf.y + 2.35, tz - fz * 6.8);
    this.orbitCam.target.copyFrom(this.carPos).addInPlace(new Vector3(0, 0.72, 0));
    this.emitSnapshot(true);
  }

  public resetCar(): void {
    this.teleportToDistrict('beachfront');
  }

  private setupWeatherParticles(): void {
    const c = document.createElement('canvas');
    c.width = 16;
    c.height = 128;
    const ctx = c.getContext('2d')!;
    const g = ctx.createLinearGradient(0, 0, 0, 128);
    g.addColorStop(0, 'rgba(200,225,255,0)');
    g.addColorStop(0.5, 'rgba(200,225,255,0.68)');
    g.addColorStop(1, 'rgba(215,235,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(5, 0, 6, 128);
    const rainTex = new Texture(c.toDataURL(), this.scene);

    const ps = new ParticleSystem('rain_streaks', Math.round(1400 * Math.max(0.4, this.particleScale)), this.scene);
    ps.particleTexture = rainTex;
    ps.emitter = this.carPos.clone().add(new Vector3(0, 18, 0));
    ps.minEmitBox = new Vector3(-22, 0, -24);
    ps.maxEmitBox = new Vector3(22, 2, 26);
    ps.color1 = new Color4(0.75, 0.88, 1.0, 0.55);
    ps.color2 = new Color4(0.65, 0.8, 1.0, 0.35);
    ps.colorDead = new Color4(0.6, 0.78, 0.95, 0.0);
    ps.minSize = 0.25;
    ps.maxSize = 0.45;
    ps.minScaleY = 5.5;
    ps.maxScaleY = 9.0;
    ps.minScaleX = 0.08;
    ps.maxScaleX = 0.14;
    ps.minLifeTime = 0.42;
    ps.maxLifeTime = 0.65;
    ps.emitRate = Math.round(1150 * this.particleScale);
    ps.gravity = new Vector3(0, -32, 0);
    ps.direction1 = new Vector3(-0.8, -32, -1.5);
    ps.direction2 = new Vector3(0.8, -36, 0.5);
    ps.billboardMode = ParticleSystem.BILLBOARDMODE_Y;
    this.rainSystem = ps;

    // Shared soft wispy puff texture for wet spray & drift tire smoke
    const mCanvas = document.createElement('canvas');
    mCanvas.width = 64;
    mCanvas.height = 64;
    const mc = mCanvas.getContext('2d')!;
    const mg = mc.createRadialGradient(32, 32, 2, 32, 32, 30);
    mg.addColorStop(0, 'rgba(220,224,230,0.42)');
    mg.addColorStop(0.45, 'rgba(205,212,222,0.18)');
    mg.addColorStop(1, 'rgba(200,208,220,0)');
    mc.fillStyle = mg;
    mc.fillRect(0, 0, 64, 64);
    const mistTex = new Texture(mCanvas.toDataURL(), this.scene);

    const makeEmit = (name: string, xOff: number, isSmoke: boolean) => {
      const sp = new ParticleSystem(name, 120, this.scene);
      sp.particleTexture = mistTex;
      sp.blendMode = ParticleSystem.BLENDMODE_STANDARD;
      sp.emitter = this.carPos.clone();
      sp.minEmitBox = new Vector3(xOff - 0.14, 0.04, -1.65);
      sp.maxEmitBox = new Vector3(xOff + 0.14, 0.18, -1.3);
      sp.minSize = isSmoke ? 0.35 : 0.18;
      sp.maxSize = isSmoke ? 0.85 : 0.44;
      sp.addSizeGradient(0, isSmoke ? 0.42 : 0.25);
      sp.addSizeGradient(1, isSmoke ? 1.45 : 0.72);
      sp.minLifeTime = isSmoke ? 0.45 : 0.22;
      sp.maxLifeTime = isSmoke ? 0.95 : 0.45;
      sp.emitRate = 0;
      sp.gravity = new Vector3(0, isSmoke ? 0.9 : 0.4, 0);
      sp.direction1 = new Vector3(xOff * 0.22, 0.35, -1.6);
      sp.direction2 = new Vector3(xOff * 0.45, 0.95, -2.8);
      if (isSmoke) {
        sp.color1 = new Color4(0.84, 0.86, 0.89, 0.24);
        sp.color2 = new Color4(0.68, 0.72, 0.78, 0.15);
        sp.colorDead = new Color4(0.66, 0.7, 0.76, 0);
      } else {
        sp.color1 = new Color4(0.85, 0.9, 0.96, 0.22);
        sp.color2 = new Color4(0.75, 0.82, 0.92, 0.14);
        sp.colorDead = new Color4(0.75, 0.82, 0.92, 0);
      }
      sp.start();
      return sp;
    };
    this.sprayLeft = makeEmit('tire_spray_l', -0.92, false);
    this.sprayRight = makeEmit('tire_spray_r', 0.92, false);
    this.smokeLeft = makeEmit('drift_smoke_l', -0.92, true);
    this.smokeRight = makeEmit('drift_smoke_r', 0.92, true);
  }

  private sampleInput(): DrivingInput {
    const kbThrottle = this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0;
    const kbBrake = this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0;
    const kbLeft = this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : 0;
    const kbRight = this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0;
    const kbHandbrake = this.keys.has('Space');
    const kbNitro = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');

    let gpThrottle = 0, gpBrake = 0, gpSteer = 0, gpHand = false;
    const pads = navigator.getGamepads?.() || [];
    const pad = pads.find((p) => p && p.connected);
    if (pad) {
      gpThrottle = pad.buttons[7]?.value || 0;
      gpBrake = pad.buttons[6]?.value || 0;
      gpSteer = Math.abs(pad.axes[0] || 0) > 0.12 ? pad.axes[0] : 0;
      gpHand = Boolean(pad.buttons[0]?.pressed || pad.buttons[1]?.pressed);
    }

    const base: DrivingInput = {
      throttle: Math.max(kbThrottle, this.touchInput.throttle, gpThrottle),
      brake: Math.max(kbBrake, this.touchInput.brake, gpBrake),
      steer: Math.max(-1, Math.min(1, kbRight - kbLeft + this.touchInput.steer + gpSteer)),
      handbrake: kbHandbrake || this.touchInput.handbrake || gpHand,
      nitro: kbNitro || this.touchInput.nitro,
    };

    if (this.qaInputOverride) return { ...base, ...this.qaInputOverride };
    return base;
  }

  private tick(dt: number): void {
    this.totalTime += dt;

    if (this.noticeTimer > 0) {
      this.noticeTimer -= dt;
      if (this.noticeTimer <= 0) this.eventNotice = null;
    }

    // Garage Showroom Turntable Loop
    if (this.inGarage) {
      this.garageStage.update(dt, this.totalTime);
      if (this.garagePreviewRig) {
        this.garagePreviewRig.root.rotation.y += dt * 0.24;
      }
      const gSpec = CAR_MAP[this.garagePreviewCarId];
      const targetRev = this.garageRevActive ? gSpec.redlineRpm * 0.96 : 1020;
      const revRate = this.garageRevActive ? 7.2 : 4.2;
      this.garageRevRpm += (targetRev - this.garageRevRpm) * Math.min(1, dt * revRate);
      this.audio.update({
        rpm: this.garageRevRpm,
        throttle: this.garageRevActive ? 1.0 : 0.0,
        speedKmh: 0,
        rainIntensity: 0,
        driftSlip: 0,
        braking: false,
        interior: false,
        garageRevActive: this.garageRevActive,
      });
      const now = performance.now();
      if (now - this.lastUiEmit > 120) {
        this.lastUiEmit = now;
        this.emitSnapshot(true);
      }
      return;
    }

    const inp = this.sampleInput();
    const spec = CAR_MAP[this.car.carId];
    const custom = ensureCustomization(this.progression, this.car.carId);
    const eff = getEffectiveStats(spec, custom);

    const curSurf = sampleWorldSurface(this.carPos.x, this.carPos.z);
    this.surfaceKind = curSurf.kind;

    // Real-time vehicle damage multipliers (engine/suspension/tire consequences)
    const dmgMul = this.damageSystem.getPhysicsMultipliers(this.totalTime);

    // Tire grip & downforce curve
    const baseGrip = curSurf.kind === 'beach' ? 0.62 : curSurf.kind === 'grass' ? 0.72 : this.rainEnabled ? 0.80 : 1.0;
    const handlingBonus = (eff.handling - 70) * 0.0045;
    this.gripFactor = Math.max(0.42, Math.min(1.25, (baseGrip + handlingBonus) * dmgMul.gripMul));

    const raceFrozen = this.raceSystem.isFrozen();
    const usingNitro = !raceFrozen && inp.nitro && this.nitroFuel > 0.02 && inp.throttle > 0.05;
    if (usingNitro) this.nitroFuel = Math.max(0, this.nitroFuel - dt * 0.28);
    else this.nitroFuel = Math.min(1, this.nitroFuel + dt * (this.drifting ? 0.16 : 0.06));

    // Lateral/longitudinal slip-angle drift vehicle physics
    const prevFwdX = Math.sin(this.carYaw);
    const prevFwdZ = Math.cos(this.carYaw);
    const prevFwdVel = this.velX * prevFwdX + this.velZ * prevFwdZ;

    const maxSpeedMs = (eff.topSpeedKmh / 3.6) * (usingNitro ? 1.18 : 1.0) * dmgMul.enginePowerMul;
    const accelForce = (11.5 + eff.accel * 0.145) * (usingNitro ? 1.55 : 1.0) * Math.min(1.1, this.gripFactor) * dmgMul.enginePowerMul;
    const brakeForce = (24 + eff.braking * 0.20) * dmgMul.brakeMul;

    if (!raceFrozen) {
      const targetSteer = (inp.steer + dmgMul.steerPull) * 0.52 * (1 - Math.min(0.60, Math.abs(prevFwdVel) / 92));
      this.steerAngle += (targetSteer - this.steerAngle) * Math.min(1, dt * 10.0);

      const turnFactor = Math.min(1, Math.abs(prevFwdVel) / 5.5) * Math.sign(prevFwdVel || 1);
      const driftMul = inp.handbrake && Math.abs(prevFwdVel) > 6 ? 1.65 : 1.0;
      const wetSlip = this.rainEnabled ? 1.18 : 1.0;
      this.carYaw += this.steerAngle * turnFactor * (2.15 + custom.upgrades.suspension * 0.08) * driftMul * wetSlip * dt;
    } else {
      this.steerAngle = inp.steer * 0.35;
    }

    // Project previous world momentum onto the NEW rotated heading basis so turning creates genuine lateral slip!
    const nFwdX = Math.sin(this.carYaw);
    const nFwdZ = Math.cos(this.carYaw);
    const nRightX = Math.cos(this.carYaw);
    const nRightZ = -Math.sin(this.carYaw);

    let fwdVel = this.velX * nFwdX + this.velZ * nFwdZ;
    let latVel = this.velX * nRightX + this.velZ * nRightZ;

    this.absActive = false;
    if (!raceFrozen) {
      if (inp.throttle > 0.01) {
        fwdVel += accelForce * inp.throttle * dt;
      } else if (inp.brake > 0.01) {
        if (fwdVel > 1.0) {
          // Real ABS pulse modulation at high speed prevents wheel lockup!
          const absPulse = fwdVel > 10 ? (0.86 + Math.sin(this.totalTime * 34) * 0.14) : 1.0;
          this.absActive = fwdVel > 10 && inp.brake > 0.65;
          fwdVel -= brakeForce * inp.brake * absPulse * dt;
        } else {
          fwdVel -= 14 * inp.brake * dt;
        }
      } else {
        const drag = curSurf.onRoad ? 0.24 : 0.56;
        const rollD = Math.min(Math.abs(fwdVel), (4.6 + Math.abs(fwdVel) * drag) * dt);
        fwdVel -= Math.sign(fwdVel) * rollD;
      }

      if (inp.handbrake && Math.abs(fwdVel) > 4) {
        fwdVel -= Math.sign(fwdVel) * Math.min(Math.abs(fwdVel), 11 * dt);
      }

      fwdVel = Math.max(-18, Math.min(maxSpeedMs, fwdVel));

      // Lateral tire grip damping (soft during handbrake/rain so power-slides hold angle cleanly)
      const latDamp = inp.handbrake ? 1.45 : this.rainEnabled ? 3.8 : 7.2 * this.gripFactor;
      latVel *= Math.exp(-latDamp * dt);
    } else {
      fwdVel = 0;
      latVel = 0;
    }

    this.velX = nFwdX * fwdVel + nRightX * latVel;
    this.velZ = nFwdZ * fwdVel + nRightZ * latVel;
    this.speed = fwdVel;

    const totalSpeed = Math.hypot(this.velX, this.velZ);
    this.driftAngleDeg = totalSpeed > 4 ? Math.min(72, Math.abs(Math.atan2(latVel, Math.max(1, Math.abs(fwdVel)))) * (180 / Math.PI)) : 0;
    this.drifting = this.driftAngleDeg > 8.5 && totalSpeed > 7.5;

    const prevX = this.carPos.x;
    const prevZ = this.carPos.z;
    const nextX = prevX + this.velX * dt;
    const nextZ = prevZ + this.velZ * dt;

    const res = resolveCollisions(nextX, nextZ, prevX, prevZ, 1.35, this.world.colliders);
    this.carPos.x = res.x;
    this.carPos.z = res.z;
    if (res.hit) {
      const impactSpd = totalSpeed;
      const moveX = res.x - nextX;
      const moveZ = res.z - nextZ;
      const ml = Math.hypot(moveX, moveZ) || 1;
      const hitWorldX = this.carPos.x - (moveX / ml) * 1.15;
      const hitWorldZ = this.carPos.z - (moveZ / ml) * 1.15;
      const relX = hitWorldX - this.carPos.x;
      const relZ = hitWorldZ - this.carPos.z;
      const locX = relX * nRightX + relZ * nRightZ;
      const locZ = relX * nFwdX + relZ * nFwdZ;

      this.velX *= 0.54;
      this.velZ *= 0.54;
      this.suspVel -= Math.min(18, impactSpd * 0.45);
      const dmgHit = this.damageSystem.applyImpact(impactSpd, locX, locZ, new Vector3(hitWorldX, this.carPos.y + 0.5, hitWorldZ));
      if (dmgHit) {
        this.camShake = Math.min(0.42, this.camShake + dmgHit.severity * 0.36);
        this.audio.playCollisionImpact(dmgHit.severity, dmgHit.glassShattered || dmgHit.lightBroken);
        if (dmgHit.severity > 0.35) {
          this.showNotice(dmgHit.lightBroken ? `${dmgHit.zone.toUpperCase()} IMPACT • LIGHT BROKEN` : `IMPACT — ${dmgHit.zone.toUpperCase()} DAMAGE`, 2.0);
        }
      }
    }

    // Dynamic Suspension Spring-Damper over elevation & bridge crests!
    const surf = sampleWorldSurface(this.carPos.x, this.carPos.z);
    const aheadSurf = sampleWorldSurface(this.carPos.x + nFwdX * 2.4, this.carPos.z + nFwdZ * 2.4);
    const groundDelta = surf.y - this.prevGroundY;
    this.prevGroundY = surf.y;

    const stiffness = 120 + custom.upgrades.suspension * 28;
    const damping = 16 + custom.upgrades.suspension * 2.5;
    this.suspVel += (-stiffness * this.suspY - damping * this.suspVel - groundDelta * 45) * dt;
    this.suspY = Math.max(-0.14, Math.min(0.14, this.suspY + this.suspVel * dt));

    this.carPos.y += (surf.y - this.carPos.y) * Math.min(1, dt * 14);
    const roadPitch = Math.atan2(surf.y - aheadSurf.y, 2.4);
    this.currentDistrictId = surf.district.id;
    this.currentDistrictName = surf.district.name;

    const suspRollScale = Math.max(0.55, 1.0 - custom.upgrades.suspension * 0.14);
    const targetPitch =
      roadPitch +
      (inp.throttle > 0.05 && this.speed >= 0 ? -0.024 : inp.brake > 0.05 && this.speed > 1 ? 0.036 : 0) *
        (usingNitro ? 1.38 : 1.0) *
        suspRollScale;
    const targetRoll = -this.steerAngle * Math.min(1, Math.abs(this.speed) / 18) * 0.095 * suspRollScale;
    this.pitch += (targetPitch - this.pitch) * Math.min(1, dt * 8.5);
    this.roll += (targetRoll - this.roll) * Math.min(1, dt * 7.5);

    // Update Racing System FIRST so Player <-> Rival anti-tunneling impulses apply before rendering
    const speedKmh = totalSpeed * 3.6;
    const raceHits = this.raceSystem.update(
      dt,
      this.carPos.x,
      this.carPos.z,
      this.carYaw,
      this.velX,
      this.velZ,
      speedKmh,
      this.driftAngleDeg,
      this.totalTime
    );
    for (const hit of raceHits) {
      this.carPos.x += hit.pushX;
      this.carPos.z += hit.pushZ;
      this.velX += hit.dvx;
      this.velZ += hit.dvz;
      this.speed = this.velX * nFwdX + this.velZ * nFwdZ;
      const dHit = this.damageSystem.applyImpact(
        hit.impactSpeedMs,
        hit.localX,
        hit.localZ,
        new Vector3(hit.hitX, hit.hitY, hit.hitZ)
      );
      if (dHit) {
        this.camShake = Math.min(0.45, this.camShake + dHit.severity * 0.34);
        this.audio.playCollisionImpact(dHit.severity, dHit.glassShattered || dHit.lightBroken);
      } else if (hit.impactSpeedMs > 1.5) {
        this.audio.playCollisionImpact(Math.min(0.3, hit.impactSpeedMs * 0.05), false);
      }
    }

    this.car.root.position.set(this.carPos.x, this.carPos.y + this.suspY * 0.45, this.carPos.z);
    this.car.root.rotation.y = this.carYaw;
    this.car.bodyPivot.rotation.set(this.pitch, 0, this.roll);

    // Wheel spin & TRUE Ackermann steering geometry (kingpin steerPivot -> axle spinPivot)
    this.wheelSpin += (this.speed / 0.34) * dt;
    const baseSteer = this.steerAngle * 1.18;
    const absSteer = Math.abs(baseSteer);
    const L = this.car.wheelbaseM || 2.65;
    const W = this.car.trackWidthM || 1.68;
    let leftSteer = baseSteer;
    let rightSteer = baseSteer;
    if (absSteer > 0.008) {
      const turnRadius = L / Math.tan(absSteer);
      const innerA = Math.atan(L / Math.max(0.8, turnRadius - W * 0.5));
      const outerA = Math.atan(L / (turnRadius + W * 0.5));
      if (baseSteer > 0) {
        leftSteer = outerA;
        rightSteer = innerA;
      } else {
        leftSteer = -innerA;
        rightSteer = -outerA;
      }
    }
    if (this.car.wheelSteerFront.length >= 2) {
      this.car.wheelSteerFront[0].rotation.y = leftSteer;
      this.car.wheelSteerFront[1].rotation.y = rightSteer;
    } else if (this.car.wheelSteerFront.length === 1) {
      this.car.wheelSteerFront[0].rotation.y = baseSteer;
    }
    for (const spf of this.car.wheelSpinFront) {
      spf.rotation.x = this.wheelSpin;
    }
    for (const spr of this.car.wheelSpinRear) {
      spr.rotation.x = this.wheelSpin;
    }
    if (this.car.steeringWheel) {
      const swRot = -this.steerAngle * 2.4;
      if (this.car.steeringWheelAxis === 'y') this.car.steeringWheel.rotation.y = swRot;
      else if (this.car.steeringWheelAxis === 'x') this.car.steeringWheel.rotation.x = swRot;
      else this.car.steeringWheel.rotation.z = swRot;
    }

    // Per-car Gearbox & Shift Dip (upshift & downshift throttle-blip audio!)
    const gearBands = spec.gears;
    let g = 1;
    if (this.speed < -0.5) {
      g = 0;
    } else {
      for (let i = 1; i <= 7; i++) {
        if (speedKmh >= (gearBands[i - 1] || 0)) g = i;
      }
    }
    if (g !== this.gear && g > 0 && this.gear > 0) {
      const isDownshift = g < this.gear;
      this.shiftDip = isDownshift ? 0.14 : 0.35;
      this.audio.playGearShift(isDownshift);
    }
    this.gear = g;
    this.shiftDip = Math.max(0, this.shiftDip - dt * 2.2);
    const gMin = g === 0 ? 0 : gearBands[g - 1];
    const gMax = g === 0 ? 50 : gearBands[g] || 380;
    const frac = Math.max(0, Math.min(1, (speedKmh - gMin) / Math.max(10, gMax - gMin)));
    this.rpm = (1100 + frac * (spec.redlineRpm - 1200) + (inp.throttle > 0.1 && speedKmh < 3 ? 2200 : 0)) * (1 - this.shiftDip * 0.25);

    const braking = inp.brake > 0.08 && this.speed > 0.5;
    this.car.setLights(this.headlightsOn, braking, usingNitro ? 1 : 0, {
      hlLeftOk: dmgMul.headlightLeftOk,
      hlRightOk: dmgMul.headlightRightOk,
      tlOk: dmgMul.taillightLeftOk || dmgMul.taillightRightOk,
      flicker: dmgMul.headlightFlicker,
    });
    this.damageSystem.update(this.carPos, this.carYaw, totalSpeed, this.totalTime);

    // Rain, wet spray & drift tire smoke particles
    if (this.rainSystem && this.rainEnabled) {
      (this.rainSystem.emitter as Vector3).set(this.carPos.x, this.carPos.y + 16, this.carPos.z + nFwdZ * 4);
    }
    const pMul = this.particleScale * (this.adaptiveScale < 0.85 ? 0.72 : 1.0);
    const sprayRate = this.rainEnabled ? Math.max(0, (speedKmh - 15) * 1.4 * pMul) : 0;
    const smokeRate = this.drifting ? Math.min(95 * pMul, this.driftAngleDeg * 2.8 * pMul) : 0;
    if (this.sprayLeft && this.sprayRight) {
      (this.sprayLeft.emitter as Vector3).set(this.carPos.x - nFwdX * 1.4 - nRightX * 0.88, this.carPos.y + 0.12, this.carPos.z - nFwdZ * 1.4 - nRightZ * 0.88);
      (this.sprayRight.emitter as Vector3).set(this.carPos.x - nFwdX * 1.4 + nRightX * 0.88, this.carPos.y + 0.12, this.carPos.z - nFwdZ * 1.4 + nRightZ * 0.88);
      this.sprayLeft.emitRate = sprayRate;
      this.sprayRight.emitRate = sprayRate;
    }
    if (this.smokeLeft && this.smokeRight) {
      (this.smokeLeft.emitter as Vector3).set(this.carPos.x - nFwdX * 1.45 - nRightX * 0.88, this.carPos.y + 0.14, this.carPos.z - nFwdZ * 1.45 - nRightZ * 0.88);
      (this.smokeRight.emitter as Vector3).set(this.carPos.x - nFwdX * 1.45 + nRightX * 0.88, this.carPos.y + 0.14, this.carPos.z - nFwdZ * 1.45 + nRightZ * 0.88);
      this.smokeLeft.emitRate = smokeRate;
      this.smokeRight.emitRate = smokeRate;
    }

    // Adaptive Mobile Thermal Governor: gently steps resolution down during sustained slow frames
    if (this.deviceMode === 'mobile' && this.inGame && !this.inGarage) {
      this.thermalWindowMs += dt * 1000;
      this.thermalFrames += 1;
      if (this.thermalWindowMs >= 2500) {
        const avgFps = (this.thermalFrames * 1000) / this.thermalWindowMs;
        const floor = GRAPHICS_PRESETS[this.qualityTier].thermalFpsFloor;
        if (avgFps < floor * 0.85) {
          this.thermalSlowWindows += 1;
          if (this.thermalSlowWindows >= 2 && this.adaptiveScale > 0.68) {
            this.adaptiveScale = Math.max(0.68, Number((this.adaptiveScale - 0.12).toFixed(2)));
            this.applyResolutionScaling();
            this.thermalSlowWindows = 0;
          }
        } else if (avgFps > floor * 1.25 && this.adaptiveScale < 1.0) {
          this.adaptiveScale = Math.min(1.0, Number((this.adaptiveScale + 0.08).toFixed(2)));
          this.applyResolutionScaling();
          this.thermalSlowWindows = 0;
        } else {
          this.thermalSlowWindows = 0;
        }
        this.thermalWindowMs = 0;
        this.thermalFrames = 0;
      }
    }

    this.dashTimer += dt;
    if (this.dashTimer > 0.06) {
      this.dashTimer = 0;
      this.car.updateDashboard(speedKmh, this.gear, this.rpm, usingNitro, this.absActive);
    }

    // Thunderstorm lightning flashes & rolling thunder audio when rainQuality === 'storm'
    const rQual = this.manualGraphics.rainQuality;
    const rainActive = this.rainEnabled && rQual !== 'off';
    const rainIntensity = rainActive ? (rQual === 'storm' ? 1.0 : rQual === 'heavy' ? 0.72 : 0.42) : 0;
    if (rainActive && rQual === 'storm' && !this.inGarage) {
      this.thunderTimer -= dt;
      if (this.thunderTimer <= 0) {
        this.thunderTimer = 8.5 + Math.random() * 11.0;
        this.lightningFlash = 1.0;
        this.audio.playThunder();
      }
      if (this.lightningFlash > 0) {
        this.lightningFlash = Math.max(0, this.lightningFlash - dt * 3.8);
        this.hemiLight.intensity = ENV_PRESETS[this.currentEnv].hemiIntensity + this.lightningFlash * 2.2;
      }
    }
    if (this.rainSystem) {
      this.rainSystem.emitRate = rainActive ? 1200 * rainIntensity * this.particleScale : 0;
    }

    // Closest passing rival Doppler data
    const raceStat = this.raceSystem.getStatus(this.carPos.x, this.carPos.z);
    let rivalDoppler = 0;
    for (const rv of raceStat.rivals) {
      const d = Math.hypot(rv.x - this.carPos.x, rv.z - this.carPos.z);
      if (d < 45) rivalDoppler = Math.max(rivalDoppler, 1 - d / 45);
    }

    const driftSlip = this.drifting ? Math.min(1, (this.driftAngleDeg - 8) / 28) : 0;
    this.audio.update({
      rpm: this.rpm,
      throttle: inp.throttle,
      speedKmh,
      rainIntensity,
      driftSlip,
      braking,
      interior: this.currentCam === 'cockpit',
      rivalDoppler,
      rivalApproachSpeed: this.speed * 0.4,
    });

    // Gently auto-recenter mouse look while driving forward
    if (!this.mouseDragging && totalSpeed > 3) {
      const decay = Math.exp(-dt * 2.4);
      this.mouseYawOffset *= decay;
      this.mousePitchOffset *= decay;
      if (Math.abs(this.mouseYawOffset) < 0.002) this.mouseYawOffset = 0;
      if (Math.abs(this.mousePitchOffset) < 0.002) this.mousePitchOffset = 0;
    }

    // Decay collision camera shake smoothly
    if (this.camShake > 0.001) {
      this.camShake *= Math.exp(-dt * 11.0);
    } else {
      this.camShake = 0;
    }

    // Update cameras — LOCKED follow distance, height & FOV (NO speed-based zoom-out!)
    if (this.scene.activeCamera === this.chaseCam) {
      const lookYaw = this.carYaw + this.mouseYawOffset;
      const lookFwdX = Math.sin(lookYaw);
      const lookFwdZ = Math.cos(lookYaw);
      const dist = Math.max(4.0, Math.min(11.5, 6.2 + this.chaseDistOffset));
      const height = Math.max(1.25, Math.min(4.6, 2.08 + this.mousePitchOffset * 2.4));
      const shakeX = this.camShake > 0 ? (Math.random() - 0.5) * this.camShake : 0;
      const shakeY = this.camShake > 0 ? (Math.random() - 0.5) * this.camShake * 0.7 : 0;
      const desired = new Vector3(
        this.carPos.x - lookFwdX * dist + shakeX,
        this.carPos.y + height + shakeY,
        this.carPos.z - lookFwdZ * dist
      );
      this.chaseCamPos = Vector3.Lerp(this.chaseCamPos, desired, Math.min(1, dt * (this.mouseDragging ? 18.0 : 14.0)));
      // Clamp horizontal distance rigidly so hard acceleration never stretches camera lag
      const offX = this.chaseCamPos.x - this.carPos.x;
      const offZ = this.chaseCamPos.z - this.carPos.z;
      const curHoriz = Math.hypot(offX, offZ) || dist;
      if (Math.abs(curHoriz - dist) > 0.02) {
        const s = dist / curHoriz;
        this.chaseCamPos.x = this.carPos.x + offX * s;
        this.chaseCamPos.z = this.carPos.z + offZ * s;
      }
      this.chaseCamPos.y = desired.y;
      this.chaseCam.position.copyFrom(this.chaseCamPos);
      this.chaseCam.setTarget(
        new Vector3(
          this.carPos.x + lookFwdX * 6.5,
          this.carPos.y + 0.92 - this.mousePitchOffset * 1.1,
          this.carPos.z + lookFwdZ * 6.5
        )
      );
      this.chaseCam.fov = 0.88;
    } else if (this.scene.activeCamera === this.cockpitCam) {
      // Compute driver eye position SYNCHRONOUSLY from carPos + carYaw + fixed cockpitLocalOffset!
      // Eliminates stale getAbsolutePosition() lag (which zoomed backward 1–3m out of the car at high speed)
      // and eliminates acceleration squat/brake dive/suspension pitch-roll shifting the eye or horizon.
      const loc = this.car.cockpitLocalOffset;
      const cosY = Math.cos(this.carYaw);
      const sinY = Math.sin(this.carYaw);
      const eyeX = this.carPos.x + loc.x * cosY + loc.z * sinY;
      const eyeY = this.carPos.y + loc.y;
      const eyeZ = this.carPos.z - loc.x * sinY + loc.z * cosY;
      const headYaw = this.carYaw + Math.max(-1.1, Math.min(1.1, this.mouseYawOffset));
      const headPitch = Math.max(-0.35, Math.min(0.35, this.mousePitchOffset));
      this.cockpitCam.position.set(eyeX, eyeY, eyeZ);
      this.cockpitCam.setTarget(
        new Vector3(
          eyeX + Math.sin(headYaw) * 22,
          eyeY - 0.14 - headPitch * 12,
          eyeZ + Math.cos(headYaw) * 22
        )
      );
      this.cockpitCam.fov = 1.04;
    } else if (this.scene.activeCamera === this.orbitCam && !this.inGame) {
      this.orbitCam.alpha += dt * 0.12;
      this.orbitCam.target.copyFrom(this.carPos).addInPlace(new Vector3(0, 0.72, 0));
    }

    const stream = this.world.update(this.totalTime, this.sunLight.direction, this.carPos.x, this.carPos.z);
    this.culledChunks = stream.culledChunks;
    this.totalChunks = stream.totalChunks;

    this.sunLight.position.set(
      this.carPos.x - this.sunLight.direction.x * 48,
      this.carPos.y + Math.max(22, -this.sunLight.direction.y * 55),
      this.carPos.z - this.sunLight.direction.z * 48
    );

    const now = performance.now();
    if (now - this.lastUiEmit > 90) {
      this.lastUiEmit = now;
      this.emitSnapshot(true);
    }
  }

  private bindEvents(): void {
    const onKeyDown = (e: KeyboardEvent) => {
      this.keys.add(e.code);
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
      if (e.code === 'KeyC' && !this.inGarage) {
        const order: CameraMode[] = ['chase', 'cockpit', 'orbit'];
        this.setCamera(order[(order.indexOf(this.currentCam) + 1) % order.length]);
      } else if (e.code === 'KeyH' || e.code === 'KeyL') {
        this.setHeadlights(!this.headlightsOn);
      } else if (e.code === 'KeyR' && !this.inGarage) {
        this.resetCar();
      } else if (e.code === 'KeyG') {
        if (this.inGarage) void this.closeGarage();
        else void this.openGarage();
      } else if (e.code === 'Digit1') {
        void this.setEnvironment('day');
      } else if (e.code === 'Digit2') {
        void this.setEnvironment('sunset');
      } else if (e.code === 'Digit3') {
        void this.setEnvironment('night');
      } else if (e.code === 'Digit4') {
        void this.setEnvironment('rain');
      }
    };
    const onKeyUp = (e: KeyboardEvent) => this.keys.delete(e.code);
    const onResize = () => this.engine.resize();
    const onOrient = () => setTimeout(() => { if (!this.disposed) this.engine?.resize(); }, 220);

    // Mouse look & wheel zoom for Chase / Cockpit cameras (ignores touch pointers for clean multi-touch UI)
    const onPointerDown = (e: PointerEvent) => {
      if (e.pointerType === 'touch' || this.inGarage || this.currentCam === 'orbit') return;
      this.mouseDragging = true;
      this.lastMouseX = e.clientX;
      this.lastMouseY = e.clientY;
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!this.mouseDragging || e.pointerType === 'touch' || this.inGarage || this.currentCam === 'orbit') return;
      const dx = e.clientX - this.lastMouseX;
      const dy = e.clientY - this.lastMouseY;
      this.lastMouseX = e.clientX;
      this.lastMouseY = e.clientY;
      this.mouseYawOffset += dx * 0.0055 * this.mouseSensitivity;
      this.mousePitchOffset = Math.max(-0.55, Math.min(0.65, this.mousePitchOffset + dy * 0.004 * this.mouseSensitivity));
    };
    const onPointerUp = (e: PointerEvent) => {
      if (e.pointerType !== 'touch') this.mouseDragging = false;
    };
    const onWheel = (e: WheelEvent) => {
      if (this.inGarage || this.currentCam !== 'chase') return;
      this.chaseDistOffset = Math.max(-2.2, Math.min(4.5, this.chaseDistOffset + e.deltaY * 0.003));
    };

    const onVisibility = () => {
      this.tabHidden = document.hidden;
      if (this.tabHidden) {
        this.keys.clear();
        this.mouseDragging = false;
      }
    };
    const onContextLost = (e: Event) => {
      e.preventDefault();
      this.contextLost = true;
      this.emitSnapshot(true);
    };
    const onContextRestored = () => {
      this.contextLost = false;
      this.applyGraphicsPreset(this.qualityTier);
      this.emitSnapshot(true);
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', onOrient);
    document.addEventListener('visibilitychange', onVisibility);
    this.canvas.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    this.canvas.addEventListener('wheel', onWheel, { passive: true });
    this.canvas.addEventListener('webglcontextlost', onContextLost);
    this.canvas.addEventListener('webglcontextrestored', onContextRestored);

    this.scene.onDisposeObservable.addOnce(() => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('orientationchange', onOrient);
      document.removeEventListener('visibilitychange', onVisibility);
      this.canvas.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      this.canvas.removeEventListener('wheel', onWheel);
      this.canvas.removeEventListener('webglcontextlost', onContextLost);
      this.canvas.removeEventListener('webglcontextrestored', onContextRestored);
    });
  }

  private registerQaHook(): void {
    window.__VICE_COAST__ = {
      ready: true,
      setEnv: async (id) => this.setEnvironment(id),
      setCamera: (mode) => this.setCamera(mode),
      setQuality: (preset) => this.applyGraphicsPreset(preset),
      setOrbit: (alphaDeg, betaDeg, radius, targetOffset) => {
        this.currentCam = 'orbit';
        this.scene.activeCamera = this.orbitCam;
        this.orbitCam.alpha = (alphaDeg * Math.PI) / 180;
        this.orbitCam.beta = (betaDeg * Math.PI) / 180;
        this.orbitCam.radius = radius;
        const off = targetOffset ? new Vector3(...targetOffset) : new Vector3(0, 0.72, 0);
        const base = this.inGarage ? this.garageStage.origin : this.carPos;
        this.orbitCam.target.copyFrom(base).addInPlace(off);
      },
      setFixedCamera: (pos, target, fov = 0.88) => {
        this.qaCam.position.set(...pos);
        this.qaCam.setTarget(new Vector3(...target));
        this.qaCam.fov = fov;
        this.scene.activeCamera = this.qaCam;
      },
      setPaint: (id) => this.setPaint(id),
      setInput: (inp) => {
        this.qaInputOverride = Object.keys(inp).length > 0 ? inp : null;
      },
      setHeadlights: (on) => this.setHeadlights(on),
      teleport: (id) => this.teleportToDistrict(id),
      resetCar: () => this.resetCar(),
      openGarage: async (carId) => this.openGarage(carId),
      closeGarage: async () => this.closeGarage(),
      previewCar: async (carId) => this.previewGarageCar(carId),
      setCustomization: (patch) => this.applyGarageCustomization(patch),
      buyCar: (carId) => this.buyCar(carId),
      buyUpgrade: (key) => this.buyUpgrade(key),
      repairCar: () => this.repairCar(),
      simulateImpact: (speedMs, localX, localZ) => {
        const hitPos = new Vector3(this.carPos.x + localX, this.carPos.y + 0.6, this.carPos.z + localZ);
        const hit = this.damageSystem.applyImpact(speedMs, localX, localZ, hitPos);
        if (hit) {
          this.camShake = Math.min(0.42, this.camShake + hit.severity * 0.36);
          this.audio.playCollisionImpact(hit.severity, hit.glassShattered || hit.lightBroken);
        }
        this.emitSnapshot(true);
      },
      getChaseCamMetrics: () => {
        const dist = Math.hypot(this.chaseCam.position.x - this.carPos.x, this.chaseCam.position.z - this.carPos.z);
        const height = this.chaseCam.position.y - this.carPos.y;
        return {
          dist: Number(dist.toFixed(3)),
          height: Number(height.toFixed(3)),
          fov: Number(this.chaseCam.fov.toFixed(3)),
          speedKmh: Math.round(Math.hypot(this.velX, this.velZ) * 3.6),
        };
      },
      getCockpitCamMetrics: () => {
        const dx = this.cockpitCam.position.x - this.carPos.x;
        const dy = this.cockpitCam.position.y - this.carPos.y;
        const dz = this.cockpitCam.position.z - this.carPos.z;
        const cosY = Math.cos(this.carYaw);
        const sinY = Math.sin(this.carYaw);
        const localX = dx * cosY - dz * sinY;
        const localZ = dx * sinY + dz * cosY;
        const fwd = this.cockpitCam.getForwardRay().direction;
        const pitchDeg = Math.asin(Math.max(-1, Math.min(1, fwd.y))) * (180 / Math.PI);
        const yawDeg = (Math.atan2(fwd.x, fwd.z) - this.carYaw) * (180 / Math.PI);
        return {
          localX: Number(localX.toFixed(4)),
          localY: Number(dy.toFixed(4)),
          localZ: Number(localZ.toFixed(4)),
          fov: Number(this.cockpitCam.fov.toFixed(4)),
          pitchDeg: Number(pitchDeg.toFixed(3)),
          yawDeg: Number((((yawDeg + 540) % 360) - 180).toFixed(3)),
          speedKmh: Math.round(Math.hypot(this.velX, this.velZ) * 3.6),
        };
      },
      getRaceRivalPositions: () => this.raceSystem.getStatus(this.carPos.x, this.carPos.z).rivals.map((r) => ({ name: r.name, x: r.x, z: r.z })),
      setCarPose: (x, z, yaw, vx = 0, vz = 0) => {
        const surf = sampleWorldSurface(x, z);
        this.carPos.set(x, surf.y, z);
        this.carYaw = yaw;
        this.velX = vx;
        this.velZ = vz;
        this.speed = vx * Math.sin(yaw) + vz * Math.cos(yaw);
        this.car.root.position.copyFrom(this.carPos);
        this.car.root.rotation.y = this.carYaw;
      },
      previewBrandAudio: async (profileId) => this.previewBrandAudio(profileId),
      getAudioDiagnostics: () => this.audio.getDiagnostics(),
      startRace: (id) => this.startRace(id),
      abortRace: () => this.abortRace(),
      getStats: () => this.buildSnapshot(true),
    };
  }

  private updateLoad(progress: number, status: string): void {
    this.loadProgress = progress;
    this.loadStatus = status;
    this.emitSnapshot(false);
  }

  private buildSnapshot(loaded: boolean): ViceCoastSnapshot {
    const cfg = GRAPHICS_PRESETS[this.qualityTier];
    const perfMem = (performance as unknown as { memory?: { usedJSHeapSize?: number } }).memory;
    const jsHeapMb =
      perfMem && typeof perfMem.usedJSHeapSize === 'number'
        ? Number((perfMem.usedJSHeapSize / (1024 * 1024)).toFixed(1))
        : null;

    const rawFps = this.engine ? this.engine.getFps() : 0;
    const safeFps = Number.isFinite(rawFps) ? Math.min(240, Math.max(0, Math.round(rawFps))) : 0;

    const perf: PerfStats = {
      backend: this.backend,
      gpuRenderer: this.gpuRenderer,
      preset: this.qualityTier,
      fps: safeFps,
      frameTimeMs: this.instrumentation ? Number(this.instrumentation.frameTimeCounter.lastSecAverage.toFixed(1)) : 0,
      drawCalls: this.scene ? this.scene.getActiveMeshes().length : 0,
      activeMeshes: this.scene ? this.scene.getActiveMeshes().length : 0,
      culledChunks: this.culledChunks,
      totalChunks: this.totalChunks,
      totalTriangles: this.totalTrianglesCache,
      texturesCount: this.scene ? this.scene.textures.length : 0,
      resolution: this.engine ? `${this.engine.getRenderWidth()}×${this.engine.getRenderHeight()}` : '0×0',
      dpr: Number((1 / (this.engine?.getHardwareScalingLevel() || 1)).toFixed(2)),
      adaptiveScale: this.adaptiveScale,
      shadowSize: this.shadowSizeActive,
      mirrorActive: Boolean(this.world?.wetOverlayMesh?.isEnabled()),
      drawDistance: cfg.drawDistance,
      streamScale: cfg.streamRadiusScale,
      frozenStaticMeshes: this.frozenStaticMeshes,
      jsHeapMb,
      gpuMemoryNote: 'Browser WebGL2/WebGPU does not expose raw GPU VRAM directly',
      loadTimeMs: this.loadTimeMs,
      contextLost: this.contextLost,
    };

    const activeCustom = ensureCustomization(this.progression, this.car?.carId || this.progression.selectedCarId);

    return {
      telemetry: {
        speedKmh: Math.round(Math.hypot(this.velX, this.velZ) * 3.6),
        gear: this.gear,
        rpm: Math.round(this.rpm),
        braking: this.sampleInput().brake > 0.08 && this.speed > 0.5,
        absActive: this.absActive,
        drifting: this.drifting,
        driftAngleDeg: Math.round(this.driftAngleDeg),
        handbrake: this.sampleInput().handbrake,
        headlights: this.headlightsOn,
        nitro: this.sampleInput().nitro && this.nitroFuel > 0.02,
        nitroFuel: Number(this.nitroFuel.toFixed(2)),
        steerAngle: this.steerAngle,
        gripFactor: Number(this.gripFactor.toFixed(2)),
        surface: this.surfaceKind,
        positionX: this.carPos.x,
        positionY: this.carPos.y,
        positionZ: this.carPos.z,
        yaw: this.carYaw,
        districtId: this.currentDistrictId,
        districtName: this.currentDistrictName,
      },
      perf,
      env: this.currentEnv,
      camera: this.currentCam,
      paintId: activeCustom.paintId,
      loaded,
      loadProgress: this.loadProgress,
      loadStatus: this.loadStatus,
      inGarage: this.inGarage,
      garagePreviewCarId: this.garagePreviewCarId,
      progression: { ...this.progression, ownedCars: [...this.progression.ownedCars], customizations: { ...this.progression.customizations } },
      race: this.raceSystem ? this.raceSystem.getStatus(this.carPos.x, this.carPos.z) : {
        active: false, raceId: null, raceName: '', mode: null, countdown: 0, elapsedSec: 0, timeLimitSec: 0,
        checkpointIndex: 0, totalCheckpoints: 0, nextWaypoint: null, position: 1, totalRacers: 1,
        driftScore: 0, driftCombo: 1, finished: false, resultMedal: null, resultCash: 0, resultXp: 0, rivals: [],
      },
      gpsWaypoint: this.gpsWaypoint,
      activeAudioLabel: this.audio.getActiveAudioLabel(),
      eventNotice: this.eventNotice,
      damage: this.damageSystem ? this.damageSystem.getState() : {
        overall: 100, front: 100, rear: 100, left: 100, right: 100, engine: 100, suspension: 100,
        brokenHeadlightLeft: false, brokenHeadlightRight: false, brokenTaillightLeft: false, brokenTaillightRight: false,
        windshieldCrack: 0, repairCost: 0,
      },
    };
  }

  private emitSnapshot(loaded: boolean): void {
    this.onSnapshot(this.buildSnapshot(loaded));
  }

  public dispose(): void {
    this.disposed = true;
    this.damageSystem?.dispose();
    this.audio.dispose();
    this.scene?.dispose();
    this.engine?.dispose();
  }
}
