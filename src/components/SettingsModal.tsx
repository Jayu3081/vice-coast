import { useState } from 'react';
import { Monitor, Play, RotateCcw, SlidersHorizontal, Smartphone, Volume2, VolumeX, X } from 'lucide-react';
import { ENV_ORDER } from '../game/environments';
import { GRAPHICS_PRESETS, PRESET_ORDER } from '../game/graphicsPresets';
import {
  JAYU_YOUTUBE_URL,
  type DeviceMode,
  type EnvironmentId,
  type ManualGraphicsSettings,
  type QualityTier,
} from '../types';

interface Props {
  device: DeviceMode;
  quality: QualityTier;
  recommendedPreset: QualityTier;
  manualGraphics: ManualGraphicsSettings;
  env: EnvironmentId;
  muted: boolean;
  volume: number;
  mouseSensitivity: number;
  onDeviceChange: (d: DeviceMode) => void;
  onQualityChange: (q: QualityTier) => void;
  onManualGraphicsChange: (patch: Partial<ManualGraphicsSettings>) => void;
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
  manualGraphics,
  env,
  muted,
  volume,
  mouseSensitivity,
  onDeviceChange,
  onQualityChange,
  onManualGraphicsChange,
  onEnvChange,
  onToggleMute,
  onVolumeChange,
  onSensitivityChange,
  onResetProgress,
  onClose,
}: Props) {
  const [confirmReset, setConfirmReset] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);

  return (
    <div className="vc-modal-backdrop" id="settings-modal">
      <div className="vc-settings-card vc-settings-wide">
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

            <div className="vc-section-label" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span>GRAPHICS PRESET (6 TIERS)</span>
              <button
                id="toggle-adv-gfx-btn"
                className={`vc-chip ${showAdvanced ? 'active' : ''}`}
                onClick={() => setShowAdvanced((v) => !v)}
              >
                <SlidersHorizontal size={11} /> <span>ADVANCED</span>
              </button>
            </div>
            <div className="vc-quality-row vc-quality-six" style={{ marginBottom: 14 }}>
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
                  <div><kbd>G</kbd> Garage · <kbd>R</kbd> Reset · <kbd>1–4</kbd> Weather</div>
                </>
              ) : (
                <>
                  <div><strong>Left Thumb:</strong> Left &amp; Right steering buttons</div>
                  <div><strong>Right Thumb:</strong> GAS, BRK / Reverse, HB, NOS</div>
                  <div><strong>Top Bar:</strong> Camera, Headlights, Settings, Garage, Races</div>
                  <div>Supports full multi-touch simultaneous steering + throttle + handbrake.</div>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Manual Advanced Graphics Controls */}
        {showAdvanced && (
          <div className="vc-adv-gfx-grid" id="advanced-graphics-panel">
            <label className="vc-adv-item">
              <span>Textures</span>
              <select
                value={manualGraphics.textureQuality}
                onChange={(e) => onManualGraphicsChange({ textureQuality: e.target.value as ManualGraphicsSettings['textureQuality'] })}
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="ultra">Ultra</option>
              </select>
            </label>
            <label className="vc-adv-item">
              <span>Shadows</span>
              <select
                value={manualGraphics.shadowQuality}
                onChange={(e) => onManualGraphicsChange({ shadowQuality: e.target.value as ManualGraphicsSettings['shadowQuality'] })}
              >
                <option value="off">Off</option>
                <option value="low">512px</option>
                <option value="medium">1024px</option>
                <option value="high">2048px</option>
                <option value="ultra">4096px</option>
              </select>
            </label>
            <label className="vc-adv-item">
              <span>Reflections</span>
              <select
                value={manualGraphics.reflectionQuality}
                onChange={(e) => onManualGraphicsChange({ reflectionQuality: e.target.value as ManualGraphicsSettings['reflectionQuality'] })}
              >
                <option value="off">Off</option>
                <option value="env">HDRI Only</option>
                <option value="planar-low">Planar Low</option>
                <option value="planar-med">Planar Med</option>
                <option value="planar-high">Planar High</option>
              </select>
            </label>
            <label className="vc-adv-item">
              <span>Anti-Aliasing</span>
              <select
                value={manualGraphics.antiAliasing}
                onChange={(e) => onManualGraphicsChange({ antiAliasing: e.target.value as ManualGraphicsSettings['antiAliasing'] })}
              >
                <option value="off">Off</option>
                <option value="fxaa">FXAA</option>
                <option value="msaa2">MSAA 2×</option>
                <option value="msaa4">MSAA 4×</option>
              </select>
            </label>
            <label className="vc-adv-item">
              <span>Rain Quality</span>
              <select
                value={manualGraphics.rainQuality}
                onChange={(e) => onManualGraphicsChange({ rainQuality: e.target.value as ManualGraphicsSettings['rainQuality'] })}
              >
                <option value="off">Off</option>
                <option value="light">Light</option>
                <option value="heavy">Heavy</option>
                <option value="storm">Thunderstorm</option>
              </select>
            </label>
            <label className="vc-adv-item">
              <span>Particles</span>
              <select
                value={manualGraphics.particleQuality}
                onChange={(e) => onManualGraphicsChange({ particleQuality: e.target.value as ManualGraphicsSettings['particleQuality'] })}
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="ultra">Ultra</option>
              </select>
            </label>
            <label className="vc-adv-item">
              <span>AO</span>
              <select
                value={manualGraphics.ambientOcclusion}
                onChange={(e) => onManualGraphicsChange({ ambientOcclusion: e.target.value as ManualGraphicsSettings['ambientOcclusion'] })}
              >
                <option value="off">Off</option>
                <option value="contact">Contact AO</option>
                <option value="ssao">SSAO</option>
              </select>
            </label>
            <label className="vc-adv-item">
              <span>Draw Dist ({manualGraphics.drawDistance}m)</span>
              <input
                type="range"
                min={700}
                max={3400}
                step={100}
                value={manualGraphics.drawDistance}
                onChange={(e) => onManualGraphicsChange({ drawDistance: Number(e.target.value) })}
                className="vc-range"
              />
            </label>
            <label className="vc-adv-item">
              <span>Res Scale ({Math.round(manualGraphics.resolutionScale * 100)}%)</span>
              <input
                type="range"
                min={50}
                max={140}
                step={5}
                value={Math.round(manualGraphics.resolutionScale * 100)}
                onChange={(e) => onManualGraphicsChange({ resolutionScale: Number(e.target.value) / 100 })}
                className="vc-range"
              />
            </label>
            <div className="vc-adv-toggles">
              <label><input type="checkbox" checked={manualGraphics.bloom} onChange={(e) => onManualGraphicsChange({ bloom: e.target.checked })} /> Bloom</label>
              <label><input type="checkbox" checked={manualGraphics.volumetricFog} onChange={(e) => onManualGraphicsChange({ volumetricFog: e.target.checked })} /> Fog</label>
              <label><input type="checkbox" checked={manualGraphics.postProcessing} onChange={(e) => onManualGraphicsChange({ postProcessing: e.target.checked })} /> ACES FX</label>
            </div>
          </div>
        )}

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
