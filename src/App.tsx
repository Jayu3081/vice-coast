import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DeviceSelector } from './components/DeviceSelector';
import { EventsModal } from './components/EventsModal';
import { GarageModal } from './components/GarageModal';
import { HudOverlay } from './components/HudOverlay';
import { JayuBadge } from './components/JayuBadge';
import { SettingsModal } from './components/SettingsModal';
import { detectDeviceCapabilities, presetToManualSettings } from './game/graphicsPresets';
import { createInitialProgression } from './game/progressionStore';
import { ViceCoastEngine } from './game/ViceCoastEngine';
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
  type QualityTier,
  type RaceId,
  type UpgradeKey,
  type ViceCoastSnapshot,
} from './types';

const INITIAL_SNAP: ViceCoastSnapshot = {
  telemetry: {
    speedKmh: 0,
    gear: 1,
    rpm: 950,
    braking: false,
    absActive: false,
    drifting: false,
    driftAngleDeg: 0,
    handbrake: false,
    headlights: false,
    nitro: false,
    nitroFuel: 1,
    steerAngle: 0,
    gripFactor: 1,
    surface: 'asphalt',
    positionX: 3.2,
    positionY: 0,
    positionZ: -28,
    yaw: 0,
    districtId: 'beachfront',
    districtName: 'Beachfront Highway',
  },
  perf: {
    backend: 'WebGL2',
    gpuRenderer: 'Standing by...',
    preset: 'high',
    fps: 0,
    frameTimeMs: 0,
    drawCalls: 0,
    activeMeshes: 0,
    culledChunks: 0,
    totalChunks: 0,
    totalTriangles: 0,
    texturesCount: 0,
    resolution: '0×0',
    dpr: 1,
    adaptiveScale: 1,
    shadowSize: 1024,
    mirrorActive: false,
    drawDistance: 1900,
    streamScale: 1,
    frozenStaticMeshes: 0,
    jsHeapMb: null,
    gpuMemoryNote: 'Browser WebGL2/WebGPU does not expose raw GPU VRAM directly',
    loadTimeMs: 0,
    contextLost: false,
  },
  env: 'day',
  camera: 'orbit',
  paintId: CAR_PAINT_PRESETS[0].id,
  loaded: false,
  loadProgress: 0,
  loadStatus: 'Waiting to start...',
  inGarage: false,
  garagePreviewCarId: 'ferrari458',
  progression: createInitialProgression(),
  race: {
    active: false,
    raceId: null,
    raceName: '',
    mode: null,
    countdown: 0,
    elapsedSec: 0,
    timeLimitSec: 0,
    checkpointIndex: 0,
    totalCheckpoints: 0,
    nextWaypoint: null,
    position: 1,
    totalRacers: 1,
    driftScore: 0,
    driftCombo: 1,
    finished: false,
    resultMedal: null,
    resultCash: 0,
    resultXp: 0,
    rivals: [],
  },
  gpsWaypoint: null,
  activeAudioLabel: '',
  eventNotice: null,
  damage: {
    overall: 100,
    front: 100,
    rear: 100,
    left: 100,
    right: 100,
    engine: 100,
    suspension: 100,
    brokenHeadlightLeft: false,
    brokenHeadlightRight: false,
    brokenTaillightLeft: false,
    brokenTaillightRight: false,
    windshieldCrack: 0,
    repairCost: 0,
  },
};

type AppPhase = 'welcome' | 'loading' | 'playing';

export function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<ViceCoastEngine | null>(null);
  const enteredRef = useRef(false);

  const caps = useMemo(() => detectDeviceCapabilities(), []);
  const [phase, setPhase] = useState<AppPhase>('welcome');
  const [snap, setSnap] = useState<ViceCoastSnapshot>(INITIAL_SNAP);
  const [device, setDevice] = useState<DeviceMode>(caps.detectedDevice);
  const [quality, setQuality] = useState<QualityTier>(caps.recommendedPreset);
  const [manualGraphics, setManualGraphics] = useState<ManualGraphicsSettings>(() => presetToManualSettings(caps.recommendedPreset));
  const [showEvents, setShowEvents] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [muted, setMuted] = useState(false);
  const [volume, setVolume] = useState(0.8);
  const [mouseSensitivity, setMouseSensitivity] = useState(1.0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Clean up engine on unmount ONLY if it was actually initialized after PLAY GAME
  useEffect(() => {
    return () => {
      engineRef.current?.dispose();
      engineRef.current = null;
    };
  }, []);

  const handlePlayGame = () => {
    if (engineRef.current || phase !== 'welcome') return;
    const canvas = canvasRef.current;
    if (!canvas) return;

    setPhase('loading');
    const eng = new ViceCoastEngine(canvas, (next) => {
      setSnap(next);
      if (next.loaded && !enteredRef.current) {
        enteredRef.current = true;
        eng.setVolume(volume);
        eng.setMouseSensitivity(mouseSensitivity);
        eng.setMuted(muted);
        eng.enterGame();
        setPhase('playing');
      }
    });
    engineRef.current = eng;

    eng.init(device, quality).catch((err) => {
      console.error('Vice Coast init error:', err);
      setErrorMsg(String(err));
    });
  };

  const handleDevice = (d: DeviceMode) => {
    setDevice(d);
    engineRef.current?.setDeviceAndQuality(d, quality);
  };
  const handleQuality = (q: QualityTier) => {
    setQuality(q);
    setManualGraphics(presetToManualSettings(q));
    engineRef.current?.setDeviceAndQuality(device, q);
  };
  const handleManualGraphics = (patch: Partial<ManualGraphicsSettings>) => {
    setManualGraphics((prev) => {
      const next = { ...prev, ...patch };
      engineRef.current?.applyManualGraphics(next);
      return next;
    });
  };
  const handleSetWaypoint = (wp: [number, number] | null) => engineRef.current?.setGpsWaypoint(wp);
  const handleGarageRev = (active: boolean) => engineRef.current?.setGarageRev(active);
  const handleEnv = (env: EnvironmentId) => void engineRef.current?.setEnvironment(env);
  const handleCam = (cam: CameraMode) => engineRef.current?.setCamera(cam);
  const handlePaint = (id: string) => engineRef.current?.setPaint(id);
  const handleLights = () => engineRef.current?.setHeadlights(!snap.telemetry.headlights);
  const handleMute = () => {
    const next = !muted;
    setMuted(next);
    engineRef.current?.setMuted(next);
  };
  const handleVolume = (v: number) => {
    setVolume(v);
    engineRef.current?.setVolume(v);
    if (v > 0 && muted) {
      setMuted(false);
      engineRef.current?.setMuted(false);
    }
  };
  const handleSensitivity = (s: number) => {
    setMouseSensitivity(s);
    engineRef.current?.setMouseSensitivity(s);
  };
  const handleResetProgress = () => {
    void engineRef.current?.resetProgression();
    setShowSettings(false);
  };
  const handleReset = () => engineRef.current?.resetCar();
  const handleTouch = useCallback((inp: Partial<DrivingInput>) => {
    engineRef.current?.setTouchInput(inp);
  }, []);
  const handleTeleport = (id: DistrictId) => engineRef.current?.teleportToDistrict(id);
  const handleOpenGarage = () => {
    setShowEvents(false);
    setShowSettings(false);
    void engineRef.current?.openGarage();
  };
  const handleCloseGarage = () => void engineRef.current?.closeGarage();
  const handlePreviewCar = (id: CarId) => void engineRef.current?.previewGarageCar(id);
  const handleBuyCar = (id: CarId) => engineRef.current?.buyCar(id);
  const handleCustomize = (patch: Partial<CarCustomization>) => engineRef.current?.applyGarageCustomization(patch);
  const handleBuyUpgrade = (key: UpgradeKey) => engineRef.current?.buyUpgrade(key);
  const handleStartRace = (id: RaceId) => {
    setShowEvents(false);
    setShowSettings(false);
    engineRef.current?.startRace(id);
  };
  const handleAbortRace = () => engineRef.current?.abortRace();


  return (
    <div className={`vc-root ${device === 'mobile' ? 'vc-mobile-mode' : ''}`}>
      {/* Canvas stays mounted cleanly, completely idle until PLAY GAME is pressed */}
      <canvas ref={canvasRef} className="vc-canvas" id="vice-coast-canvas" />
      <JayuBadge />

      {errorMsg && (
        <div
          style={{
            position: 'fixed',
            inset: 24,
            zIndex: 90,
            padding: 20,
            background: 'rgba(12,0,0,0.92)',
            border: '1px solid #ef4444',
            borderRadius: 12,
            color: '#fecaca',
            fontFamily: 'var(--font-mono)',
            fontSize: 12,
          }}
        >
          <strong>Renderer Error:</strong> {errorMsg}
        </div>
      )}

      {snap.perf.contextLost && (
        <div className="vc-rotate-overlay" id="webgl-context-lost">
          <div className="vc-rotate-card">
            <div className="vc-rotate-title">GRAPHICS CONTEXT PAUSED</div>
            <p className="vc-rotate-desc">
              Your device temporarily reclaimed GPU memory. Restoring Vice Coast automatically — or reload if paused.
            </p>
            <button className="vc-chip active" onClick={() => window.location.reload()}>
              RELOAD GAME
            </button>
          </div>
        </div>
      )}

      {phase !== 'playing' && (
        <DeviceSelector
          phase={phase}
          device={device}
          detectedDevice={caps.detectedDevice}
          quality={quality}
          recommendedPreset={caps.recommendedPreset}
          recommendationReason={caps.reason}
          loadProgress={snap.loadProgress}
          loadStatus={snap.loadStatus}
          onDeviceChange={handleDevice}
          onQualityChange={handleQuality}
          onPlayGame={handlePlayGame}
        />
      )}

      {phase === 'playing' && !snap.inGarage && (
        <HudOverlay
          snapshot={snap}
          device={device}
          muted={muted}
          onEnvChange={handleEnv}
          onCameraChange={handleCam}
          onPaintChange={handlePaint}
          onToggleLights={handleLights}
          onToggleMute={handleMute}
          onResetCar={handleReset}
          onTouchInput={handleTouch}
          onTeleport={handleTeleport}
          onOpenGarage={handleOpenGarage}
          onOpenEvents={() => {
            setShowSettings(false);
            setShowEvents(true);
          }}
          onOpenSettings={() => {
            setShowEvents(false);
            setShowSettings(true);
          }}
          onSetWaypoint={handleSetWaypoint}
          onAbortRace={handleAbortRace}
        />
      )}

      {phase === 'playing' && snap.inGarage && (
        <GarageModal
          progression={snap.progression}
          previewCarId={snap.garagePreviewCarId}
          damage={snap.damage}
          onClose={handleCloseGarage}
          onPreviewCar={handlePreviewCar}
          onBuyCar={handleBuyCar}
          onCustomize={handleCustomize}
          onBuyUpgrade={handleBuyUpgrade}
          onRepairCar={() => engineRef.current?.repairCar()}
          onRevEngine={handleGarageRev}
          onPreviewBrandAudio={(pid) => void engineRef.current?.previewBrandAudio(pid)}
        />
      )}

      {phase === 'playing' && showEvents && !snap.inGarage && (
        <EventsModal
          progression={snap.progression}
          onStartRace={handleStartRace}
          onClose={() => setShowEvents(false)}
        />
      )}

      {phase === 'playing' && showSettings && (
        <SettingsModal
          device={device}
          quality={quality}
          recommendedPreset={caps.recommendedPreset}
          manualGraphics={manualGraphics}
          env={snap.env}
          muted={muted}
          volume={volume}
          mouseSensitivity={mouseSensitivity}
          onDeviceChange={handleDevice}
          onQualityChange={handleQuality}
          onManualGraphicsChange={handleManualGraphics}
          onEnvChange={handleEnv}
          onToggleMute={handleMute}
          onVolumeChange={handleVolume}
          onSensitivityChange={handleSensitivity}
          onResetProgress={handleResetProgress}
          onClose={() => setShowSettings(false)}
        />
      )}
    </div>
  );
}

export default App;

