import { useState } from 'react';
import { Monitor, Play, RotateCcw, Smartphone, Volume2, VolumeX, X } from 'lucide-react';
import { ENV_ORDER } from '../game/environments';
import { GRAPHICS_PRESETS, PRESET_ORDER } from '../game/graphicsPresets';
import { JAYU_YOUTUBE_URL, type DeviceMode, type EnvironmentId, type QualityTier } from '../types';

interface Props {
  device: DeviceMode;
  quality: QualityTier;
  recommendedPreset: QualityTier;
  env: EnvironmentId;
  muted: boolean;
  volume: number;
  mouseSensitivity: number;
  onDeviceChange: (d: DeviceMode) => void;
  onQualityChange: (q: QualityTier) => void;
  onEnvChange: (env: EnvironmentId) => void;
  onToggleMute: () => void;
  onVolumeChange: (v: number) => void;
  onSensitivityChange: (s: number) => void;
  onResetProgress: () => void;
  onClose: () => void;
}

export function SettingsModal({
  device,
  quality,
  recommendedPreset,
  env,
  muted,
  volume,
  mouseSensitivity,
  onDeviceChange,
  onQualityChange,
  onEnvChange,
  onToggleMute,
  onVolumeChange,
  onSensitivityChange,
  onResetProgress,
  onClose,
}: Props) {
  const [confirmReset, setConfirmReset] = useState(false);

  return (
    <div className="vc-modal-backdrop" id="settings-modal">
      <div className="vc-settings-card">
        <div className="vc-events-head">
          <div>
            <div className="vc-panel-label" style={{ marginBottom: 2 }}>VICE COAST CONFIGURATION</div>
            <div className="vc-garage-title">SETTINGS &amp; CONTROLS</div>
          </div>
          <button id="settings-close-btn" className="vc-garage-close" onClick={onClose}>
            <X size={15} /> CLOSE
          </button>
        </div>

        <div className="vc-settings-grid">
          <div>
            <div className="vc-section-label" style={{ marginTop: 0 }}>CONTROL MODE</div>
            <div className="vc-device-row" style={{ marginBottom: 14 }}>
              <button
                id="settings-mode-pc"
                className={`vc-select-btn ${device === 'pc' ? 'active' : ''}`}
                onClick={() => onDeviceChange('pc')}
              >
                <Monitor size={15} />
                <span>PC Mode</span>
              </button>
              <button
                id="settings-mode-mobile"
                className={`vc-select-btn ${device === 'mobile' ? 'active' : ''}`}
                onClick={() => onDeviceChange('mobile')}
              >
                <Smartphone size={15} />
                <span>Mobile Touch</span>
              </button>
            </div>

            <div className="vc-section-label">GRAPHICS PRESET</div>
            <div className="vc-quality-row vc-quality-five" style={{ marginBottom: 14 }}>
              {PRESET_ORDER.map((id) => {
                const p = GRAPHICS_PRESETS[id];
                const isRec = id === recommendedPreset;
                return (
                  <button
                    key={id}
                    id={`settings-q-${id}`}
                    className={`vc-q-btn ${quality === id ? 'active' : ''} ${isRec ? 'recommended' : ''}`}
                    onClick={() => onQualityChange(id)}
                    title={p.targetDescription}
                  >
                    {isRec && <span className="vc-rec-dot">REC</span>}
                    {p.label}
                  </button>
                );
              })}
            </div>

            <div className="vc-section-label">WEATHER &amp; TIME</div>
            <div className="vc-quality-row" style={{ marginBottom: 14 }}>
              {ENV_ORDER.map((id) => (
                <button
                  key={id}
                  className={`vc-q-btn ${env === id ? 'active' : ''}`}
                  onClick={() => onEnvChange(id)}
                >
                  {id}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="vc-section-label" style={{ marginTop: 0 }}>AUDIO &amp; CAMERA</div>
            <div className="vc-slider-row">
              <button className="vc-chip active" onClick={onToggleMute} style={{ minWidth: 74, justifyContent: 'center' }}>
                {muted ? <VolumeX size={13} /> : <Volume2 size={13} />}
                <span>{muted ? 'MUTED' : 'SOUND'}</span>
              </button>
              <input
                type="range"
                min={0}
                max={100}
                value={Math.round(volume * 100)}
                onChange={(e) => onVolumeChange(Number(e.target.value) / 100)}
                aria-label="Master Volume"
                className="vc-range"
              />
              <span className="vc-range-val">{Math.round(volume * 100)}%</span>
            </div>

            <div className="vc-slider-row" style={{ marginTop: 10 }}>
              <span className="vc-slider-lbl">MOUSE LOOK</span>
              <input
                type="range"
                min={50}
                max={200}
                value={Math.round(mouseSensitivity * 100)}
                onChange={(e) => onSensitivityChange(Number(e.target.value) / 100)}
                aria-label="Mouse Look Sensitivity"
                className="vc-range"
              />
              <span className="vc-range-val">{mouseSensitivity.toFixed(1)}×</span>
            </div>

            <div className="vc-section-label" style={{ marginTop: 16 }}>
              {device === 'pc' ? 'PC CONTROLS REFERENCE' : 'MOBILE TOUCH REFERENCE'}
            </div>
            <div className="vc-ctrl-ref">
              {device === 'pc' ? (
                <>
                  <div><kbd>WASD</kbd> / <kbd>Arrows</kbd> — Drive &amp; Steer</div>
                  <div><kbd>Space</kbd> — Handbrake / Drift</div>
                  <div><kbd>Shift</kbd> — Nitro Boost</div>
                  <div><kbd>C</kbd> — Switch Camera (Chase / Cockpit / Orbit)</div>
                  <div><kbd>H</kbd> or <kbd>L</kbd> — Toggle Headlights</div>
                  <div><kbd>Mouse Drag</kbd> / <kbd>Wheel</kbd> — Look &amp; Zoom Camera</div>
                  <div><kbd>G</kbd> Garage · <kbd>P</kbd> Police Chase · <kbd>R</kbd> Reset · <kbd>1–4</kbd> Weather</div>
                </>
              ) : (
                <>
                  <div><strong>Left Thumb:</strong> Left &amp; Right steering buttons</div>
                  <div><strong>Right Thumb:</strong> GAS, BRK / Reverse, HB, NOS</div>
                  <div><strong>Top Bar:</strong> Camera, Headlights, Settings, Garage, Races, Chase</div>
                  <div>Supports full multi-touch simultaneous steering + throttle + handbrake.</div>
                </>
              )}
            </div>
          </div>
        </div>

        <div className="vc-settings-foot">
          <a
            href={JAYU_YOUTUBE_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="vc-settings-yt"
          >
            <span className="jayu-badge__icon">
              <Play size={10} fill="currentColor" strokeWidth={0} />
            </span>
            <span>JAYU GAMING on YouTube</span>
          </a>

          {!confirmReset ? (
            <button id="reset-progress-btn" className="vc-chip vc-chip-red" onClick={() => setConfirmReset(true)}>
              <RotateCcw size={12} /> <span>RESET SAVE</span>
            </button>
          ) : (
            <div style={{ display: 'flex', gap: 6 }}>
              <button className="vc-chip" onClick={() => setConfirmReset(false)}>CANCEL</button>
              <button
                id="confirm-reset-progress-btn"
                className="vc-chip vc-chip-red"
                onClick={() => {
                  onResetProgress();
                  setConfirmReset(false);
                }}
              >
                CONFIRM RESET
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
