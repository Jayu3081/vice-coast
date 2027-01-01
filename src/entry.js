import {
  checkWebGL2Support,
  detectDeviceInfo,
  detectRecommendedPreset,
  getSavedControlMode,
  saveControlMode,
} from './core/deviceDetect.js';
import { GRAPHICS_PRESETS } from './core/config.js';

const welcomeScreen = document.getElementById('welcome-screen');
const loadingScreen = document.getElementById('loading-screen');
const fallbackScreen = document.getElementById('webgl-fallback');
const cardPc = document.getElementById('select-pc');
const cardMobile = document.getElementById('select-mobile');
const badgePc = document.getElementById('badge-pc');
const badgeMobile = document.getElementById('badge-mobile');
const detectedLabel = document.getElementById('detected-device-label');
const instructionsBox = document.getElementById('welcome-instructions');
const presetSummary = document.getElementById('welcome-preset-summary');
const btnPlay = document.getElementById('btn-play-game');
const loadBarFill = document.getElementById('load-bar-fill');
const loadStatus = document.getElementById('load-status');
const loadPercent = document.getElementById('load-percent');

const deviceInfo = detectDeviceInfo();
const savedMode = getSavedControlMode();
let selectedMode = savedMode || deviceInfo.deviceType;
let launching = false;

const PC_CONTROLS_HTML = `
  <div class="ctrl-pill"><kbd>W / ↑</kbd> Accelerate</div>
  <div class="ctrl-pill"><kbd>S / ↓</kbd> Brake / Reverse</div>
  <div class="ctrl-pill"><kbd>A / D</kbd> Steer</div>
  <div class="ctrl-pill"><kbd>Space</kbd> Handbrake</div>
  <div class="ctrl-pill"><kbd>C</kbd> Camera</div>
  <div class="ctrl-pill"><kbd>H</kbd> Lights</div>
  <div class="ctrl-pill"><kbd>T</kbd> Weather</div>
  <div class="ctrl-pill"><kbd>N</kbd> Time</div>
  <div class="ctrl-pill"><kbd>R</kbd> Reset Car</div>
  <div class="ctrl-pill"><kbd>Drag</kbd> Orbit View</div>
`;

const MOBILE_CONTROLS_HTML = `
  <div class="ctrl-pill"><span class="ctrl-dot teal"></span> Left Thumb: Steer ◀ / ▶</div>
  <div class="ctrl-pill"><span class="ctrl-dot teal"></span> Right Thumb: GAS Pedal</div>
  <div class="ctrl-pill"><span class="ctrl-dot coral"></span> BRK / Reverse Pedal</div>
  <div class="ctrl-pill"><span class="ctrl-dot gold"></span> DRIFT / Handbrake</div>
  <div class="ctrl-pill">Top-Right: Camera · Lights · Menu</div>
  <div class="ctrl-pill">Rotate to Landscape for Best View</div>
`;

function updateSelectionUI(mode) {
  selectedMode = mode;
  saveControlMode(mode);
  cardPc.classList.toggle('selected', mode === 'pc');
  cardMobile.classList.toggle('selected', mode === 'mobile');
  cardPc.setAttribute('aria-pressed', mode === 'pc' ? 'true' : 'false');
  cardMobile.setAttribute('aria-pressed', mode === 'mobile' ? 'true' : 'false');

  instructionsBox.innerHTML = mode === 'pc' ? PC_CONTROLS_HTML : MOBILE_CONTROLS_HTML;

  // Show device-appropriate recommended graphics tier
  const previewPreset = detectRecommendedPreset({
    ...deviceInfo,
    isMobileHardware: deviceInfo.isMobileHardware || mode === 'mobile',
  });
  const p = GRAPHICS_PRESETS[previewPreset];
  presetSummary.textContent = `Recommended Graphics: ${p.label.toUpperCase()} (${p.description})`;
}

// Show detected device & auto-highlight matching card
detectedLabel.textContent = `Detected: ${deviceInfo.osLabel}`;
badgePc.classList.toggle('visible', deviceInfo.deviceType === 'pc');
badgeMobile.classList.toggle('visible', deviceInfo.deviceType === 'mobile');
updateSelectionUI(selectedMode);

cardPc.addEventListener('click', () => updateSelectionUI('pc'));
cardMobile.addEventListener('click', () => updateSelectionUI('mobile'));

// Keyboard shortcut on welcome screen
window.addEventListener('keydown', (e) => {
  if (launching || welcomeScreen.classList.contains('hidden')) return;
  if (e.code === 'ArrowLeft') updateSelectionUI('pc');
  else if (e.code === 'ArrowRight') updateSelectionUI('mobile');
  else if (e.code === 'Enter' || e.code === 'Space') {
    e.preventDefault();
    startLoadingGame();
  }
});

function setProgress(pct, label) {
  const clamped = Math.max(0, Math.min(100, Math.round(pct)));
  loadBarFill.style.width = `${clamped}%`;
  loadPercent.textContent = `${clamped}%`;
  if (label) loadStatus.textContent = label;
}

async function startLoadingGame() {
  if (launching) return;
  launching = true;

  if (!checkWebGL2Support()) {
    welcomeScreen.classList.add('hidden');
    fallbackScreen.classList.remove('hidden');
    return;
  }

  // Smooth transition to professional loading screen
  welcomeScreen.classList.add('hidden');
  loadingScreen.classList.remove('hidden');
  setProgress(6, 'Checking WebGL2 & graphics capabilities...');

  const recommendedPreset = detectRecommendedPreset({
    ...deviceInfo,
    isMobileHardware: deviceInfo.isMobileHardware || selectedMode === 'mobile',
  });

  // Attempt landscape orientation hint on mobile when user presses PLAY GAME
  if (selectedMode === 'mobile' && screen.orientation && screen.orientation.lock) {
    screen.orientation.lock('landscape').catch(() => {});
  }

  try {
    setProgress(12, 'Downloading 3D engine...');
    const { launchViceCoast } = await import('./game.js');
    await launchViceCoast({
      mode: selectedMode,
      preset: recommendedPreset,
      deviceInfo,
      onProgress: setProgress,
    });
    // Fade out loading screen cleanly into the live 3D Ocean Drive world!
    setTimeout(() => {
      loadingScreen.classList.add('hidden');
    }, 180);
  } catch (err) {
    console.error('Failed to launch VICE COAST:', err);
    loadStatus.textContent = 'Unable to start 3D engine. Please refresh or update your browser.';
    loadBarFill.style.background = '#ff4757';
  }
}

btnPlay.addEventListener('click', startLoadingGame);

// Expose tiny welcome/pre-load diagnostic hook for automated testing
window.__VICE_COAST_ENTRY__ = {
  getDeviceInfo: () => deviceInfo,
  getSelectedMode: () => selectedMode,
  selectMode: (m) => updateSelectionUI(m),
  play: () => startLoadingGame(),
};
