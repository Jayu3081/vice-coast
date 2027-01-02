import { Monitor, Play, Smartphone } from 'lucide-react';
import { GRAPHICS_PRESETS, PRESET_ORDER } from '../game/graphicsPresets';
import { JAYU_YOUTUBE_URL, type DeviceMode, type QualityTier } from '../types';

interface Props {
  phase: 'welcome' | 'loading';
  device: DeviceMode;
  detectedDevice: DeviceMode;
  quality: QualityTier;
  recommendedPreset: QualityTier;
  recommendationReason: string;
  loadProgress: number;
  loadStatus: string;
  onDeviceChange: (d: DeviceMode) => void;
  onQualityChange: (q: QualityTier) => void;
  onPlayGame: () => void;
}

export function DeviceSelector({
  phase,
  device,
  detectedDevice,
  quality,
  recommendedPreset,
  recommendationReason,
  loadProgress,
  loadStatus,
  onDeviceChange,
  onQualityChange,
  onPlayGame,
}: Props) {
  return (
    <div className="vc-welcome-root" id="welcome-screen">
      {/* Pure CSS + Vector Animated Coastal Horizon (0 MB 3D assets downloaded before PLAY GAME!) */}
      <div className="vc-welcome-sky" aria-hidden="true" />
      <div className="vc-welcome-sun" aria-hidden="true" />
      <div className="vc-welcome-grid" aria-hidden="true" />
      <div className="vc-welcome-vignette" aria-hidden="true" />

      <div className="vc-welcome-inner">
        <div className="vc-welcome-brand">
          <div className="vc-welcome-eyebrow">OPEN-WORLD BROWSER SUPERCAR EXPERIENCE</div>
          <h1 className="vc-welcome-title">
            VICE COAST<span className="vc-title-colon">:</span>
          </h1>
          <div className="vc-welcome-subtitle">BILLIONAIRE UNDERGROUND</div>
          <p className="vc-welcome-desc">
            Explore a connected tropical coastal metropolis, customize 7 licensed supercars in the 3D penthouse garage,
            race AI rivals through neon tunnels, and outrun the VCPD — directly in your browser.
          </p>

          <a
            id="welcome-youtube-link"
            href={JAYU_YOUTUBE_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="vc-welcome-yt"
          >
            <span className="jayu-badge__icon">
              <Play size={10} fill="currentColor" strokeWidth={0} />
            </span>
            <span>Subscribe to JAYU GAMING on YouTube</span>
          </a>
        </div>

        <div className="vc-welcome-card" id="device-selector-card">
          {phase === 'welcome' ? (
            <>
              <div className="vc-panel-label">CHOOSE YOUR DEVICE</div>
              <div className="vc-device-cards">
                <button
                  id="select-device-pc"
                  type="button"
                  className={`vc-dev-card ${device === 'pc' ? 'active' : ''}`}
                  onClick={() => onDeviceChange('pc')}
                >
                  {detectedDevice === 'pc' && <span className="vc-detected-pill">AUTO-DETECTED</span>}
                  <Monitor size={24} />
                  <strong>PLAY ON PC</strong>
                  <span>WASD / Arrows · Mouse · Space</span>
                </button>

                <button
                  id="select-device-mobile"
                  type="button"
                  className={`vc-dev-card ${device === 'mobile' ? 'active' : ''}`}
                  onClick={() => onDeviceChange('mobile')}
                >
                  {detectedDevice === 'mobile' && <span className="vc-detected-pill">AUTO-DETECTED</span>}
                  <Smartphone size={24} />
                  <strong>PLAY ON MOBILE</strong>
                  <span>Multi-Touch · Landscape · Two-Thumb</span>
                </button>
              </div>

              <div className="vc-panel-label">GRAPHICS PRESET</div>
              <div className="vc-quality-row vc-quality-five">
                {PRESET_ORDER.map((id) => {
                  const p = GRAPHICS_PRESETS[id];
                  const isRec = id === recommendedPreset;
                  return (
                    <button
                      key={id}
                      id={`quality-${id}`}
                      type="button"
                      className={`vc-q-btn ${quality === id ? 'active' : ''} ${isRec ? 'recommended' : ''}`}
                      onClick={() => onQualityChange(id)}
                      title={p.targetDescription}
                    >
                      {isRec && <span className="vc-rec-dot">REC</span>}
                      <div>{p.label}</div>
                      <div className="vc-q-hint">{p.shortHint}</div>
                    </button>
                  );
                })}
              </div>
              <div className="vc-detect-reason" id="preset-recommendation">
                Auto-recommended: <strong>{GRAPHICS_PRESETS[recommendedPreset].label}</strong> — {recommendationReason}
              </div>

              <button id="play-game-btn" type="button" className="vc-play-btn" onClick={onPlayGame}>
                <Play size={16} fill="currentColor" strokeWidth={0} />
                <span>PLAY GAME</span>
              </button>

              <div className="vc-welcome-note">
                No installation required · 3D assets download only after pressing PLAY GAME.
              </div>
              <div className="vc-attribution-line">
                Licensed Assets: CC BY 4.0 / CC BY-SA 4.0 (vicent091036, SDC, LC Design, Lionsharp, Lexyc16, autoNgraphic) · Poly Haven &amp; ambientCG (CC0)
              </div>
            </>
          ) : (
            <div className="vc-loading-box" id="asset-loading-panel">
              <div className="vc-panel-label">INITIALIZING {device === 'pc' ? 'PC DESKTOP' : 'MOBILE TOUCH'} MODE</div>
              <div className="vc-loading-title">LOADING VICE COAST</div>
              <div className="vc-progress-bar" style={{ height: 6, margin: '16px 0 8px' }}>
                <div className="vc-progress-fill" style={{ width: `${Math.min(100, loadProgress)}%` }} />
              </div>
              <div className="vc-progress-status">
                <span>{loadStatus}</span>
                <span>{Math.round(loadProgress)}%</span>
              </div>

              <div className="vc-load-controls-tip">
                {device === 'pc' ? (
                  <>
                    <strong>PC Controls:</strong> <kbd>WASD</kbd>/<kbd>Arrows</kbd> Drive · <kbd>Space</kbd> Handbrake · <kbd>C</kbd> Camera · <kbd>H</kbd> Headlights · <kbd>Mouse</kbd> Look · <kbd>G</kbd> Garage
                  </>
                ) : (
                  <>
                    <strong>Mobile Controls:</strong> Rotate to landscape for two-thumb steering (left), GAS / BRK / HB / NOS (right), Camera, Headlights &amp; Settings.
                  </>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
