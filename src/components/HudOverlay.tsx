import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Activity,
  Camera,
  ChevronLeft,
  ChevronRight,
  CloudRain,
  Flag,
  Lightbulb,
  Moon,
  RotateCcw,
  Settings,
  ShieldAlert,
  Smartphone,
  Star,
  Sun,
  Sunset,
  Volume2,
  VolumeX,
  Wrench,
  Zap,
} from 'lucide-react';
import { ENV_ORDER } from '../game/environments';
import {
  CAR_PAINT_PRESETS,
  type CameraMode,
  type DeviceMode,
  type DistrictId,
  type DrivingInput,
  type EnvironmentId,
  type ViceCoastSnapshot,
} from '../types';
import { Minimap } from './Minimap';

interface Props {
  snapshot: ViceCoastSnapshot;
  device: DeviceMode;
  muted: boolean;
  onEnvChange: (env: EnvironmentId) => void;
  onCameraChange: (cam: CameraMode) => void;
  onPaintChange: (id: string) => void;
  onToggleLights: () => void;
  onToggleMute: () => void;
  onResetCar: () => void;
  onTouchInput: (inp: Partial<DrivingInput>) => void;
  onTeleport: (id: DistrictId) => void;
  onOpenGarage: () => void;
  onOpenEvents: () => void;
  onOpenSettings: () => void;
  onTriggerPursuit: () => void;
  onAbortRace: () => void;
}

type TouchAction = 'left' | 'right' | 'gas' | 'brake' | 'hb' | 'nitro';

const ENV_ICON: Record<EnvironmentId, typeof Sun> = {
  day: Sun,
  sunset: Sunset,
  night: Moon,
  rain: CloudRain,
};

const CAM_ORDER: CameraMode[] = ['chase', 'cockpit', 'orbit'];

export function HudOverlay({
  snapshot,
  device,
  muted,
  onEnvChange,
  onCameraChange,
  onPaintChange,
  onToggleLights,
  onToggleMute,
  onResetCar,
  onTouchInput,
  onTeleport,
  onOpenGarage,
  onOpenEvents,
  onOpenSettings,
  onTriggerPursuit,
  onAbortRace,
}: Props) {
  const [showStats, setShowStats] = useState(device === 'pc');
  const [toastName, setToastName] = useState<string | null>(null);
  const [isPortrait, setIsPortrait] = useState(() =>
    typeof window !== 'undefined' ? window.innerHeight > window.innerWidth : false
  );
  const [rotateDismissed, setRotateDismissed] = useState(false);
  const [pressedActions, setPressedActions] = useState<Record<TouchAction, boolean>>({
    left: false,
    right: false,
    gas: false,
    brake: false,
    hb: false,
    nitro: false,
  });

  const activePointersRef = useRef<Map<number, TouchAction>>(new Map());
  const onTouchInputRef = useRef(onTouchInput);
  onTouchInputRef.current = onTouchInput;
  const { telemetry, perf, env, camera, paintId, progression, race, police, eventNotice } = snapshot;

  useEffect(() => {
    setToastName(telemetry.districtName);
    const t = setTimeout(() => setToastName(null), 2400);
    return () => clearTimeout(t);
  }, [telemetry.districtId, telemetry.districtName]);

  useEffect(() => {
    const checkOrient = () => {
      const portrait = window.innerHeight > window.innerWidth;
      setIsPortrait(portrait);
      if (!portrait) setRotateDismissed(false);
    };
    checkOrient();
    window.addEventListener('resize', checkOrient);
    window.addEventListener('orientationchange', checkOrient);
    return () => {
      window.removeEventListener('resize', checkOrient);
      window.removeEventListener('orientationchange', checkOrient);
    };
  }, []);

  const syncMultiTouch = useCallback(() => {
    const counts: Record<TouchAction, number> = {
      left: 0,
      right: 0,
      gas: 0,
      brake: 0,
      hb: 0,
      nitro: 0,
    };
    for (const action of activePointersRef.current.values()) {
      counts[action] += 1;
    }
    const steer = (counts.right > 0 ? 1 : 0) - (counts.left > 0 ? 1 : 0);
    onTouchInputRef.current({
      steer,
      throttle: counts.gas > 0 || counts.nitro > 0 ? 1 : 0,
      brake: counts.brake > 0 ? 1 : 0,
      handbrake: counts.hb > 0,
      nitro: counts.nitro > 0,
    });
    setPressedActions({
      left: counts.left > 0,
      right: counts.right > 0,
      gas: counts.gas > 0,
      brake: counts.brake > 0,
      hb: counts.hb > 0,
      nitro: counts.nitro > 0,
    });
  }, []);

  useEffect(() => {
    if (device !== 'mobile' && activePointersRef.current.size > 0) {
      activePointersRef.current.clear();
      syncMultiTouch();
    }
  }, [device, syncMultiTouch]);

  useEffect(() => {
    const clearAll = () => {
      if (activePointersRef.current.size > 0) {
        activePointersRef.current.clear();
        syncMultiTouch();
      }
    };
    window.addEventListener('blur', clearAll);
    return () => window.removeEventListener('blur', clearAll);
  }, [syncMultiTouch]);

  const bindTouch = (action: TouchAction) => ({
    onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      e.currentTarget.setPointerCapture?.(e.pointerId);
      activePointersRef.current.set(e.pointerId, action);
      syncMultiTouch();
    },
    onPointerUp: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      activePointersRef.current.delete(e.pointerId);
      syncMultiTouch();
    },
    onPointerCancel: (e: React.PointerEvent<HTMLButtonElement>) => {
      activePointersRef.current.delete(e.pointerId);
      syncMultiTouch();
    },
    onLostPointerCapture: (e: React.PointerEvent<HTMLButtonElement>) => {
      activePointersRef.current.delete(e.pointerId);
      syncMultiTouch();
    },
    onContextMenu: (e: React.MouseEvent<HTMLButtonElement>) => e.preventDefault(),
  });

  const cycleCamera = () => {
    const next = CAM_ORDER[(CAM_ORDER.indexOf(camera) + 1) % CAM_ORDER.length];
    onCameraChange(next);
  };

  return (
    <>
      {/* Center-top District Arrival / Reward Notice / Race Countdown */}
      {eventNotice && !(race.active && race.countdown > 0) ? (
        <div className="vc-district-toast vc-toast-gold" id="event-notice-toast">
          {eventNotice}
        </div>
      ) : police.outcomeToast ? (
        <div className="vc-district-toast vc-toast-gold" id="police-outcome-toast">
          {police.outcomeToast}
        </div>
      ) : (
        toastName && !race.active && (
          <div className="vc-district-toast" id="district-toast">
            {toastName}
          </div>
        )
      )}

      {/* Active Race Countdown / Telemetry Banner */}
      {race.active && (
        <div className="vc-race-hud" id="active-race-hud">
          {race.countdown > 0 ? (
            <div className="vc-race-countdown">{race.countdown}</div>
          ) : race.finished ? (
            <div className="vc-race-finish">
              <div className="vc-race-medal">{race.resultMedal}</div>
              <div className="vc-race-sub">
                {race.mode === 'drift' ? `${race.driftScore.toLocaleString()} PTS` : `${race.elapsedSec}s`} • +${race.resultCash.toLocaleString()} • +{race.resultXp} XP
              </div>
              <button className="vc-chip active" onClick={onAbortRace} style={{ marginTop: 6 }}>
                CONTINUE
              </button>
            </div>
          ) : (
            <div className="vc-race-strip">
              <span className="vc-race-title">{race.raceName}</span>
              {race.mode === 'drift' ? (
                <>
                  <span className="vc-race-val">{race.driftScore.toLocaleString()} PTS</span>
                  <span className="vc-race-combo">x{race.driftCombo}</span>
                  <span className="vc-race-time">{Math.max(0, race.timeLimitSec - race.elapsedSec).toFixed(1)}s</span>
                </>
              ) : (
                <>
                  {race.totalRacers > 1 && <span className="vc-race-val">POS {race.position}/{race.totalRacers}</span>}
                  <span className="vc-race-val">CP {race.checkpointIndex}/{race.totalCheckpoints - 1}</span>
                  <span className="vc-race-time">{race.elapsedSec.toFixed(1)}s</span>
                </>
              )}
              <button id="abort-race-btn" className="vc-chip" onClick={onAbortRace}>EXIT</button>
            </div>
          )}
        </div>
      )}

      {/* Wanted Stars & Pursuit Status (top-right below JAYU GAMING badge!) */}
      {police.wantedStars > 0 && (
        <div className={`vc-wanted-bar ${police.evading ? 'evading' : ''}`} id="wanted-hud">
          <div className="vc-stars-row">
            {[1, 2, 3, 4, 5].map((s) => (
              <Star
                key={s}
                size={14}
                fill={s <= police.wantedStars ? '#facc15' : 'transparent'}
                stroke={s <= police.wantedStars ? '#facc15' : 'rgba(255,255,255,0.28)'}
              />
            ))}
          </div>
          <div className="vc-wanted-meta">
            {police.evading
              ? `EVADING • ${Math.round(police.escapeProgress * 100)}%`
              : police.bustProgress > 0.05
              ? `BUSTED! ${Math.round(police.bustProgress * 100)}%`
              : `VCPD ${police.unitsActive} UNITS${police.roadblocksActive > 0 ? ` • ${police.roadblocksActive} RB` : ''}`}
          </div>
          {(police.evading || police.bustProgress > 0.05) && (
            <div className="vc-escape-track">
              <div
                className="vc-escape-fill"
                style={{
                  width: `${(police.evading ? police.escapeProgress : police.bustProgress) * 100}%`,
                  background: police.evading ? '#22c55e' : '#ef4444',
                }}
              />
            </div>
          )}
        </div>
      )}

      <div className="vc-hud-top-left">
        {/* Economy + Core Gameplay Actions */}
        <div className="vc-bar" role="group" aria-label="Gameplay Modes">
          <span className="vc-cash-pill" id="cash-display">${progression.money.toLocaleString()}</span>
          <span className="vc-lv-pill">LV {progression.level}</span>
          <button id="open-garage-btn" className="vc-chip vc-chip-accent" onClick={onOpenGarage} title="Open 3D Showroom Garage (G)">
            <Wrench size={12} /> <span>GARAGE</span>
          </button>
          <button id="open-events-btn" className="vc-chip vc-chip-cyan" onClick={onOpenEvents} title="Street Races & Drift Challenges">
            <Flag size={12} /> <span>RACES</span>
          </button>
          <button
            id="trigger-pursuit-btn"
            className={`vc-chip ${police.wantedStars > 0 ? 'vc-chip-red' : ''}`}
            onClick={onTriggerPursuit}
            title="Escalate VCPD Police Pursuit (P)"
          >
            <ShieldAlert size={12} /> <span>{police.wantedStars > 0 ? `+1★` : 'CHASE'}</span>
          </button>
          <button
            id="open-settings-btn"
            className="vc-chip"
            onClick={onOpenSettings}
            title="Settings & Control Mode"
            aria-label="Open Settings"
          >
            <Settings size={12} /> <span className="vc-hide-mobile">SET</span>
          </button>
        </div>

        {/* Environment Switcher (kept compact on mobile via CSS) */}
        <div className="vc-bar vc-env-bar" role="group" aria-label="Environment">
          {ENV_ORDER.map((id) => {
            const Icon = ENV_ICON[id];
            return (
              <button
                key={id}
                id={`env-${id}`}
                className={`vc-chip ${env === id ? 'active' : ''}`}
                onClick={() => onEnvChange(id)}
              >
                <Icon size={12} />
                <span>{id}</span>
              </button>
            );
          })}
        </div>

        {/* Camera + Utility Controls (desktop row; mobile uses dedicated quick cluster) */}
        {device === 'pc' && (
          <div className="vc-bar" role="group" aria-label="Camera and Tools">
            {CAM_ORDER.map((cm) => (
              <button
                key={cm}
                id={`cam-${cm}`}
                className={`vc-chip ${camera === cm ? 'active' : ''}`}
                onClick={() => onCameraChange(cm)}
              >
                <Camera size={12} />
                <span>{cm}</span>
              </button>
            ))}
            <button
              id="toggle-lights"
              className={`vc-chip ${telemetry.headlights ? 'active' : ''}`}
              onClick={onToggleLights}
              title="Headlights (H)"
            >
              <Lightbulb size={12} />
            </button>
            <button id="reset-car" className="vc-chip" onClick={onResetCar} title="Reset (R)">
              <RotateCcw size={12} />
            </button>
            <button id="toggle-mute" className="vc-chip" onClick={onToggleMute} title="Audio">
              {muted ? <VolumeX size={12} /> : <Volume2 size={12} />}
            </button>
            <button
              id="toggle-stats"
              className={`vc-chip ${showStats ? 'active' : ''}`}
              onClick={() => setShowStats((s) => !s)}
              title="Performance Telemetry"
            >
              <Activity size={12} />
            </button>
          </div>
        )}

        {/* Quick Metallic Paint Swatches (PC only so mobile viewport stays clean) */}
        {device === 'pc' && (
          <div className="vc-bar" style={{ padding: '6px 9px', gap: 7 }} aria-label="Car Paint">
            {CAR_PAINT_PRESETS.slice(0, 6).map((p) => (
              <button
                key={p.id}
                id={`paint-${p.id}`}
                className={`vc-swatch ${paintId === p.id ? 'active' : ''}`}
                style={{ backgroundColor: p.hex }}
                title={p.name}
                onClick={() => onPaintChange(p.id)}
              />
            ))}
          </div>
        )}

        {/* Live Telemetry */}
        {device === 'pc' && showStats && (
          <div className="vc-stats-box" id="perf-stats-panel">
            <div className="vc-stats-row">
              <span>BACKEND / PRESET</span>
              <span className="vc-stats-val">{perf.backend} • {perf.preset.toUpperCase()}</span>
            </div>
            <div className="vc-stats-row">
              <span>FPS / FRAME</span>
              <span className="vc-stats-val">{perf.fps} / {perf.frameTimeMs}ms</span>
            </div>
            <div className="vc-stats-row">
              <span>RES / DPR</span>
              <span className="vc-stats-val">{perf.resolution} • {perf.dpr}×</span>
            </div>
            <div className="vc-stats-row">
              <span>SHADOW / MIRROR</span>
              <span className="vc-stats-val">{perf.shadowSize > 0 ? `${perf.shadowSize}px` : 'OFF'} • {perf.mirrorActive ? 'ON' : 'OFF'}</span>
            </div>
            <div className="vc-stats-row">
              <span>CHUNKS / DRAW</span>
              <span className="vc-stats-val">{perf.totalChunks - perf.culledChunks}/{perf.totalChunks} • {perf.drawDistance}m</span>
            </div>
            {perf.jsHeapMb !== null && (
              <div className="vc-stats-row">
                <span>JS HEAP</span>
                <span className="vc-stats-val">{perf.jsHeapMb} MB</span>
              </div>
            )}
            <div className="vc-stats-row">
              <span>SURF / GRIP</span>
              <span className="vc-stats-val">{telemetry.surface.toUpperCase()} • {telemetry.gripFactor.toFixed(2)}</span>
            </div>
            <div className="vc-stats-row">
              <span>ALT / COORD</span>
              <span className="vc-stats-val">
                {telemetry.positionY.toFixed(1)}m • {Math.round(telemetry.positionX)},{Math.round(telemetry.positionZ)}
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Live Minimap with Police/Rival/Race Radar */}
      <Minimap telemetry={telemetry} race={race} police={police} onTeleport={onTeleport} />

      {/* Speedometer Cluster w/ ABS, DRIFT & NOS Fuel */}
      <div className="vc-speedo" id="speedometer">
        <div className="vc-speedo-badges">
          {telemetry.absActive && <span className="vc-mini-badge abs">ABS</span>}
          {telemetry.drifting && <span className="vc-mini-badge drift">DRIFT {telemetry.driftAngleDeg}°</span>}
          <span className="vc-mini-badge nos">NOS {Math.round(telemetry.nitroFuel * 100)}%</span>
        </div>
        <div>
          <span className="vc-speedo-val">{String(telemetry.speedKmh).padStart(3, '0')}</span>
          <span className="vc-speedo-unit">KM/H</span>
        </div>
        <div className="vc-speedo-gear">{telemetry.gear === 0 ? 'R' : telemetry.gear}</div>
        <div className="vc-rpm-bar">
          <div className="vc-rpm-fill" style={{ width: `${Math.min(100, (telemetry.rpm / 9000) * 100)}%` }} />
        </div>
      </div>

      {/* Desktop Controls Legend */}
      {device === 'pc' && (
        <div className="vc-keys-hint" id="pc-controls-hint">
          <span><kbd>WASD</kbd>/<kbd>Arrows</kbd> Drive</span>
          <span><kbd>SPACE</kbd> Handbrake</span>
          <span><kbd>C</kbd> Cam</span>
          <span><kbd>H</kbd> Headlights</span>
          <span><kbd>MOUSE</kbd> Look</span>
          <span><kbd>SHIFT</kbd> Nitro</span>
          <span><kbd>G</kbd> Garage</span>
          <span><kbd>P</kbd> Chase</span>
        </div>
      )}

      {/* GTA-Style Multi-Touch Mobile Controls (Landscape Two-Thumb Layout) */}
      {device === 'mobile' && (
        <>
          <div className="vc-mobile-actions" id="mobile-quick-actions" role="group" aria-label="Mobile Quick Controls">
            <button
              id="mobile-cam-btn"
              className="vc-touch-btn vc-touch-action"
              onClick={cycleCamera}
              aria-label="Switch Camera"
              title={`Camera: ${camera}`}
            >
              <Camera size={16} />
              <span>{camera.slice(0, 3).toUpperCase()}</span>
            </button>
            <button
              id="mobile-lights-btn"
              className={`vc-touch-btn vc-touch-action ${telemetry.headlights ? 'active' : ''}`}
              onClick={onToggleLights}
              aria-label="Toggle Headlights"
              title="Headlights"
            >
              <Lightbulb size={16} />
              <span>{telemetry.headlights ? 'ON' : 'OFF'}</span>
            </button>
            <button
              id="mobile-settings-btn"
              className="vc-touch-btn vc-touch-action"
              onClick={onOpenSettings}
              aria-label="Open Settings"
              title="Settings"
            >
              <Settings size={16} />
              <span>SET</span>
            </button>
          </div>

          <div className="vc-touch-left" id="mobile-touch-left">
            <button
              id="mobile-steer-left"
              className={`vc-touch-btn vc-touch-steer ${pressedActions.left ? 'pressed' : ''}`}
              aria-label="Steer Left"
              {...bindTouch('left')}
            >
              <ChevronLeft size={30} />
            </button>
            <button
              id="mobile-steer-right"
              className={`vc-touch-btn vc-touch-steer ${pressedActions.right ? 'pressed' : ''}`}
              aria-label="Steer Right"
              {...bindTouch('right')}
            >
              <ChevronRight size={30} />
            </button>
          </div>

          <div className="vc-touch-right" id="mobile-touch-right">
            <div className="vc-touch-aux-col">
              <button
                id="mobile-nitro-btn"
                className={`vc-touch-btn vc-touch-mini ${pressedActions.nitro ? 'pressed' : ''}`}
                aria-label="Nitro"
                {...bindTouch('nitro')}
              >
                <Zap size={16} />
                <span>NOS</span>
              </button>
              <button
                id="mobile-handbrake-btn"
                className={`vc-touch-btn vc-touch-mini vc-touch-hb ${pressedActions.hb ? 'pressed' : ''}`}
                aria-label="Handbrake"
                {...bindTouch('hb')}
              >
                HB
              </button>
            </div>
            <button
              id="mobile-brake-btn"
              className={`vc-touch-btn vc-touch-brake ${pressedActions.brake ? 'pressed' : ''}`}
              aria-label="Brake or Reverse"
              {...bindTouch('brake')}
            >
              <span>BRK</span>
              <span className="vc-touch-sub">REV</span>
            </button>
            <button
              id="mobile-gas-btn"
              className={`vc-touch-btn vc-touch-gas ${pressedActions.gas ? 'pressed' : ''}`}
              aria-label="Accelerate"
              {...bindTouch('gas')}
            >
              <span>GAS</span>
            </button>
          </div>
        </>
      )}

      {/* Landscape Orientation Prompt on Mobile Portrait */}
      {device === 'mobile' && isPortrait && !rotateDismissed && (
        <div className="vc-rotate-overlay" id="mobile-rotate-prompt">
          <div className="vc-rotate-card">
            <Smartphone size={44} className="vc-rotate-icon" />
            <div className="vc-rotate-title">ROTATE TO LANDSCAPE</div>
            <p className="vc-rotate-desc">
              Turn your phone or tablet sideways for the best GTA-style two-thumb steering, pedal spacing, and wide coastal view.
            </p>
            <button className="vc-chip active" onClick={() => setRotateDismissed(true)}>
              CONTINUE IN PORTRAIT
            </button>
          </div>
        </div>
      )}
    </>
  );
}

