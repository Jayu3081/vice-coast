import type { DeviceMode, ManualGraphicsSettings, QualityTier } from '../types';

export const PRESET_ORDER: QualityTier[] = ['very-low', 'low', 'medium', 'high', 'ultra', 'maximum'];

export interface GraphicsPresetConfig {
  id: QualityTier;
  label: string;
  shortHint: string;
  maxDprPc: number;
  maxDprMobile: number;
  shadowEnabled: boolean;
  shadowSizePc: number;
  shadowSizeMobile: number;
  shadowQuality: 'off' | 'low' | 'medium' | 'high';
  shadowRefreshRate: number;
  anisotropy: number;
  reflectionsEnabled: boolean;
  mirrorSize: number;
  mirrorBlurKernel: number;
  mirrorRefreshRate: number;
  drawDistance: number;
  streamRadiusScale: number;
  msaaSamples: number;
  fxaaEnabled: boolean;
  bloomEnabled: boolean;
  sharpenEnabled: boolean;
  particleScale: number;
  thermalFpsFloor: number;
  targetDescription: string;
}

export const GRAPHICS_PRESETS: Record<QualityTier, GraphicsPresetConfig> = {
  'very-low': {
    id: 'very-low',
    label: 'Very Low',
    shortHint: 'Ultra Safe',
    maxDprPc: 0.75,
    maxDprMobile: 0.7,
    shadowEnabled: false,
    shadowSizePc: 512,
    shadowSizeMobile: 512,
    shadowQuality: 'off',
    shadowRefreshRate: 0,
    anisotropy: 1,
    reflectionsEnabled: false,
    mirrorSize: 0,
    mirrorBlurKernel: 0,
    mirrorRefreshRate: 0,
    drawDistance: 720,
    streamRadiusScale: 0.48,
    msaaSamples: 1,
    fxaaEnabled: false,
    bloomEnabled: false,
    sharpenEnabled: false,
    particleScale: 0.2,
    thermalFpsFloor: 20,
    targetDescription: 'Low-end Android phones (2–3GB RAM) & oldest integrated GPUs',
  },
  low: {
    id: 'low',
    label: 'Low',
    shortHint: 'Thermal',
    maxDprPc: 1.0,
    maxDprMobile: 1.0,
    shadowEnabled: false,
    shadowSizePc: 512,
    shadowSizeMobile: 512,
    shadowQuality: 'off',
    shadowRefreshRate: 0,
    anisotropy: 2,
    reflectionsEnabled: false,
    mirrorSize: 0,
    mirrorBlurKernel: 0,
    mirrorRefreshRate: 0,
    drawDistance: 950,
    streamRadiusScale: 0.62,
    msaaSamples: 1,
    fxaaEnabled: true,
    bloomEnabled: false,
    sharpenEnabled: false,
    particleScale: 0.35,
    thermalFpsFloor: 24,
    targetDescription: 'Budget phones, older iPads, integrated GPUs & maximum battery life',
  },
  medium: {
    id: 'medium',
    label: 'Medium',
    shortHint: 'Balanced',
    maxDprPc: 1.15,
    maxDprMobile: 1.05,
    shadowEnabled: true,
    shadowSizePc: 1024,
    shadowSizeMobile: 512,
    shadowQuality: 'low',
    shadowRefreshRate: 2,
    anisotropy: 4,
    reflectionsEnabled: false,
    mirrorSize: 0,
    mirrorBlurKernel: 0,
    mirrorRefreshRate: 0,
    drawDistance: 1300,
    streamRadiusScale: 0.82,
    msaaSamples: 1,
    fxaaEnabled: true,
    bloomEnabled: true,
    sharpenEnabled: false,
    particleScale: 0.65,
    thermalFpsFloor: 27,
    targetDescription: 'Modern phones, iPad Air, older laptops & Intel Iris/UHD graphics',
  },
  high: {
    id: 'high',
    label: 'High',
    shortHint: 'GTX 1650',
    maxDprPc: 1.4,
    maxDprMobile: 1.25,
    shadowEnabled: true,
    shadowSizePc: 1024,
    shadowSizeMobile: 1024,
    shadowQuality: 'medium',
    shadowRefreshRate: 1,
    anisotropy: 8,
    reflectionsEnabled: true,
    mirrorSize: 256,
    mirrorBlurKernel: 10,
    mirrorRefreshRate: 2,
    drawDistance: 1900,
    streamRadiusScale: 1.0,
    msaaSamples: 2,
    fxaaEnabled: true,
    bloomEnabled: true,
    sharpenEnabled: true,
    particleScale: 1.0,
    thermalFpsFloor: 30,
    targetDescription: 'GTX 1650 4GB, GTX 1060, RX 580, Apple M1/M2 & flagship tablets',
  },
  ultra: {
    id: 'ultra',
    label: 'Ultra',
    shortHint: 'RTX / M-Pro',
    maxDprPc: 1.75,
    maxDprMobile: 1.5,
    shadowEnabled: true,
    shadowSizePc: 2048,
    shadowSizeMobile: 1024,
    shadowQuality: 'high',
    shadowRefreshRate: 1,
    anisotropy: 16,
    reflectionsEnabled: true,
    mirrorSize: 512,
    mirrorBlurKernel: 8,
    mirrorRefreshRate: 1,
    drawDistance: 2400,
    streamRadiusScale: 1.28,
    msaaSamples: 4,
    fxaaEnabled: true,
    bloomEnabled: true,
    sharpenEnabled: true,
    particleScale: 1.25,
    thermalFpsFloor: 30,
    targetDescription: 'RTX 2060–3070, RX 6600–6800 & Apple M2/M3 Pro',
  },
  maximum: {
    id: 'maximum',
    label: 'Maximum',
    shortHint: 'Enthusiast',
    maxDprPc: 2.2,
    maxDprMobile: 1.75,
    shadowEnabled: true,
    shadowSizePc: 4096,
    shadowSizeMobile: 2048,
    shadowQuality: 'high',
    shadowRefreshRate: 1,
    anisotropy: 16,
    reflectionsEnabled: true,
    mirrorSize: 1024,
    mirrorBlurKernel: 4,
    mirrorRefreshRate: 1,
    drawDistance: 3200,
    streamRadiusScale: 1.6,
    msaaSamples: 4,
    fxaaEnabled: true,
    bloomEnabled: true,
    sharpenEnabled: true,
    particleScale: 1.5,
    thermalFpsFloor: 30,
    targetDescription: 'RTX 3080/4070+, RX 7900, Apple M3/M4 Max — highest VRAM usage',
  },
};

export interface DeviceCapabilityReport {
  detectedDevice: DeviceMode;
  recommendedPreset: QualityTier;
  gpuRenderer: string;
  browserLabel: string;
  osLabel: string;
  isMobile: boolean;
  isIOS: boolean;
  isSafari: boolean;
  isSoftwareRenderer: boolean;
  memoryGb: number | null;
  cores: number;
  dpr: number;
  reason: string;
}

function probeWebGLRenderer(): string {
  if (typeof document === 'undefined') return 'Unknown';
  try {
    const c = document.createElement('canvas');
    const gl =
      c.getContext('webgl2', { powerPreference: 'high-performance' }) ||
      c.getContext('webgl', { powerPreference: 'high-performance' });
    if (!gl) return 'No WebGL';
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const raw = ext
      ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || '')
      : String(gl.getParameter(gl.RENDERER) || '');
    // Release temp context immediately so iOS Safari never hits context limits!
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return raw || 'WebGL';
  } catch {
    return 'WebGL';
  }
}

export function detectDeviceCapabilities(): DeviceCapabilityReport {
  if (typeof window === 'undefined') {
    return {
      detectedDevice: 'pc',
      recommendedPreset: 'high',
      gpuRenderer: 'Unknown',
      browserLabel: 'Unknown',
      osLabel: 'Unknown',
      isMobile: false,
      isIOS: false,
      isSafari: false,
      isSoftwareRenderer: false,
      memoryGb: null,
      cores: 4,
      dpr: 1,
      reason: 'Default desktop profile',
    };
  }

  const ua = navigator.userAgent || '';
  const coarse = window.matchMedia?.('(pointer: coarse)').matches ?? false;
  const touchPts = navigator.maxTouchPoints || 0;
  const isIPad = /iPad/i.test(ua) || (/Macintosh/i.test(ua) && touchPts > 1);
  const isIPhone = /iPhone|iPod/i.test(ua);
  const isAndroid = /Android/i.test(ua);
  const isIOS = isIPad || isIPhone;
  const isMobile = isIPhone || isIPad || isAndroid || /Mobile/i.test(ua) || (coarse && touchPts > 0);
  const isSafari = /Safari/i.test(ua) && !/Chrome|Chromium|Edg|Android/i.test(ua);

  let browserLabel = 'Browser';
  if (/Edg\//i.test(ua)) browserLabel = 'Edge';
  else if (/Firefox\//i.test(ua)) browserLabel = 'Firefox';
  else if (/Chrome\//i.test(ua) || /CriOS\//i.test(ua)) browserLabel = 'Chrome';
  else if (isSafari) browserLabel = 'Safari';

  let osLabel = 'Desktop';
  if (isIPhone) osLabel = 'iPhone';
  else if (isIPad) osLabel = 'iPad';
  else if (isAndroid) osLabel = 'Android';
  else if (/Windows/i.test(ua)) osLabel = 'Windows';
  else if (/Mac OS X/i.test(ua)) osLabel = 'macOS';
  else if (/Linux/i.test(ua)) osLabel = 'Linux';

  const gpuRenderer = probeWebGLRenderer();
  const rLow = gpuRenderer.toLowerCase();
  const isSoftwareRenderer =
    rLow.includes('swiftshader') || rLow.includes('llvmpipe') || rLow.includes('software');

  const navMem = (navigator as unknown as { deviceMemory?: number }).deviceMemory;
  const memoryGb = typeof navMem === 'number' && navMem > 0 ? navMem : null;
  const cores = navigator.hardwareConcurrency || 4;
  const dpr = Math.min(3, window.devicePixelRatio || 1);

  let recommendedPreset: QualityTier = 'high';
  let reason = 'Mid-tier hardware detected';

  if (isSoftwareRenderer) {
    recommendedPreset = isMobile ? 'low' : 'medium';
    reason = 'Software renderer detected — favoring smooth frame pacing';
  } else if (isMobile) {
    if (isIPad && (cores >= 6 || rLow.includes('apple m'))) {
      recommendedPreset = 'medium';
      reason = 'iPad tablet GPU detected — balanced thermal profile';
    } else if (isIPhone) {
      recommendedPreset = dpr >= 3 && cores >= 6 ? 'medium' : 'low';
      reason = `iPhone Safari (${recommendedPreset === 'medium' ? 'thermal balanced' : 'battery safe'})`;
    } else if (memoryGb !== null && memoryGb <= 2) {
      recommendedPreset = 'very-low';
      reason = `${memoryGb}GB RAM mobile device — Very Low ultra-safe preset`;
    } else if (memoryGb !== null && memoryGb <= 4) {
      recommendedPreset = 'low';
      reason = `${memoryGb}GB RAM mobile device — Low thermal-safe preset`;
    } else if ((memoryGb !== null && memoryGb >= 8) || rLow.includes('adreno 7') || rLow.includes('immortalis')) {
      recommendedPreset = 'medium';
      reason = 'High-end mobile SoC — Medium preset recommended';
    } else {
      recommendedPreset = 'low';
      reason = 'Mobile thermal & battery protection preset';
    }
  } else if (
    /rtx\s*(40\d\d|50\d\d|3080|3090)|rx\s*7900|apple m[34]\s*(max|ultra)/i.test(gpuRenderer)
  ) {
    recommendedPreset = 'maximum';
    reason = 'Flagship GPU detected — Maximum visual fidelity';
  } else if (
    /rtx\s*(2070|2080|3060|3070)|rx\s*(67\d\d|68\d\d|69\d\d|77\d\d|78\d\d)|apple m[23]\s*pro/i.test(gpuRenderer)
  ) {
    recommendedPreset = 'ultra';
    reason = 'High-end GPU detected — Ultra reflections & shadows';
  } else if (
    /gtx\s*(1650|1660|1060|1070|1080)|rtx\s*2060|rx\s*(580|590|5500|5600|5700|6500|6600)|apple m[1234]/i.test(
      gpuRenderer
    )
  ) {
    recommendedPreset = 'high';
    reason = /1650/i.test(gpuRenderer)
      ? 'GTX 1650 4GB class — tuned High preset (1024px PCF, MSAA 2×)'
      : 'Mid-tier GPU detected — High visual quality preset';
  } else if (/intel|uhd|iris|vega|radeon\(tm\)\s*graphics|mali/i.test(gpuRenderer)) {
    recommendedPreset = 'medium';
    reason = 'Integrated GPU detected — Medium preset for steady FPS';
  } else if (memoryGb !== null && memoryGb <= 4) {
    recommendedPreset = 'low';
    reason = '4GB system memory — Low VRAM-safe preset';
  } else {
    recommendedPreset = 'high';
    reason = `${osLabel} ${browserLabel} — High preset recommended`;
  }

  return {
    detectedDevice: isMobile ? 'mobile' : 'pc',
    recommendedPreset,
    gpuRenderer,
    browserLabel,
    osLabel,
    isMobile,
    isIOS,
    isSafari,
    isSoftwareRenderer,
    memoryGb,
    cores,
    dpr,
    reason,
  };
}

export function presetToManualSettings(tier: QualityTier): ManualGraphicsSettings {
  switch (tier) {
    case 'very-low':
      return {
        textureQuality: 'low',
        shadowQuality: 'off',
        reflectionQuality: 'off',
        geometryDetail: 'low',
        drawDistance: 720,
        antiAliasing: 'off',
        ambientOcclusion: 'off',
        bloom: false,
        volumetricFog: false,
        particleQuality: 'low',
        rainQuality: 'light',
        resolutionScale: 0.7,
        postProcessing: false,
      };
    case 'low':
      return {
        textureQuality: 'low',
        shadowQuality: 'off',
        reflectionQuality: 'env',
        geometryDetail: 'low',
        drawDistance: 950,
        antiAliasing: 'fxaa',
        ambientOcclusion: 'contact',
        bloom: false,
        volumetricFog: false,
        particleQuality: 'low',
        rainQuality: 'light',
        resolutionScale: 0.85,
        postProcessing: true,
      };
    case 'medium':
      return {
        textureQuality: 'medium',
        shadowQuality: 'low',
        reflectionQuality: 'env',
        geometryDetail: 'medium',
        drawDistance: 1300,
        antiAliasing: 'fxaa',
        ambientOcclusion: 'contact',
        bloom: true,
        volumetricFog: true,
        particleQuality: 'medium',
        rainQuality: 'heavy',
        resolutionScale: 1.0,
        postProcessing: true,
      };
    case 'high':
      return {
        textureQuality: 'high',
        shadowQuality: 'medium',
        reflectionQuality: 'planar-low',
        geometryDetail: 'high',
        drawDistance: 1900,
        antiAliasing: 'msaa2',
        ambientOcclusion: 'contact',
        bloom: true,
        volumetricFog: true,
        particleQuality: 'high',
        rainQuality: 'storm',
        resolutionScale: 1.0,
        postProcessing: true,
      };
    case 'ultra':
      return {
        textureQuality: 'ultra',
        shadowQuality: 'high',
        reflectionQuality: 'planar-med',
        geometryDetail: 'high',
        drawDistance: 2500,
        antiAliasing: 'msaa4',
        ambientOcclusion: 'ssao',
        bloom: true,
        volumetricFog: true,
        particleQuality: 'ultra',
        rainQuality: 'storm',
        resolutionScale: 1.15,
        postProcessing: true,
      };
    case 'maximum':
      return {
        textureQuality: 'ultra',
        shadowQuality: 'ultra',
        reflectionQuality: 'planar-high',
        geometryDetail: 'high',
        drawDistance: 3400,
        antiAliasing: 'msaa4',
        ambientOcclusion: 'ssao',
        bloom: true,
        volumetricFog: true,
        particleQuality: 'ultra',
        rainQuality: 'storm',
        resolutionScale: 1.35,
        postProcessing: true,
      };
  }
}
