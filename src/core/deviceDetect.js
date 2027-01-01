// Robust multi-signal device detection (never relies solely on user-agent strings!)
export function detectDeviceInfo() {
  const ua = (navigator.userAgent || '').toLowerCase();
  const platform = (navigator.platform || '').toLowerCase();
  const maxTouch = navigator.maxTouchPoints || 0;
  const coarsePointer = Boolean(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
  const anyCoarse = Boolean(window.matchMedia && window.matchMedia('(any-pointer: coarse)').matches);
  const minScreen = Math.min(window.screen?.width || window.innerWidth, window.screen?.height || window.innerHeight);
  const maxScreen = Math.max(window.screen?.width || window.innerWidth, window.screen?.height || window.innerHeight);
  const hasTouch = maxTouch > 0 || coarsePointer || 'ontouchstart' in window;

  // Detect iPadOS 13+ which reports as MacIntel with multi-touch support
  const isIPadUA = /ipad/.test(ua) || (platform.includes('mac') && maxTouch > 1);
  const isIPhoneUA = /iphone|ipod/.test(ua);
  const isAndroidUA = /android/.test(ua);
  const isWindowsUA = /win/.test(ua) || platform.includes('win');
  const isMacUA = (/macintosh|mac os x/.test(ua) || platform.includes('mac')) && !isIPadUA;

  let deviceType = 'pc';
  let osLabel = 'Desktop PC';

  if (isIPhoneUA) {
    deviceType = 'mobile';
    osLabel = 'iPhone (iOS)';
  } else if (isIPadUA) {
    deviceType = 'mobile';
    osLabel = 'iPad (iPadOS)';
  } else if (isAndroidUA) {
    deviceType = 'mobile';
    osLabel = maxScreen >= 900 && minScreen >= 600 ? 'Android Tablet' : 'Android Phone';
  } else if (isWindowsUA) {
    // Distinguish touch-first small tablets vs Windows PCs/laptops with touchscreens
    if (coarsePointer && maxScreen < 920 && !window.matchMedia('(hover: hover)').matches) {
      deviceType = 'mobile';
      osLabel = 'Windows Tablet';
    } else {
      deviceType = 'pc';
      osLabel = 'Windows PC';
    }
  } else if (isMacUA) {
    deviceType = 'pc';
    osLabel = 'Mac';
  } else if (coarsePointer && maxScreen <= 1180 && hasTouch && !window.matchMedia('(hover: hover)').matches) {
    deviceType = 'mobile';
    osLabel = 'Touch Device';
  } else if (anyCoarse && minScreen < 500) {
    deviceType = 'mobile';
    osLabel = 'Mobile Device';
  } else {
    deviceType = 'pc';
    osLabel = 'PC / Laptop';
  }

  return {
    deviceType, // 'pc' | 'mobile'
    osLabel,
    isIOS: isIPhoneUA || isIPadUA,
    isAndroid: isAndroidUA,
    isMobileHardware: isIPhoneUA || isIPadUA || isAndroidUA || (deviceType === 'mobile'),
    hasTouch,
    screenWidth: window.innerWidth,
    screenHeight: window.innerHeight,
  };
}

export function detectRecommendedPreset(deviceInfo) {
  const isMobile = deviceInfo?.isMobileHardware || deviceInfo?.deviceType === 'mobile';
  const cores = navigator.hardwareConcurrency || 4;
  const mem = navigator.deviceMemory || (isMobile ? 4 : 8);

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
  const isSoftware = /swiftshader|llvmpipe|software/.test(r);

  if (isMobile) {
    // Never force PC Ultra/Maximum on mobile devices!
    if (isSoftware || mem <= 3 || cores <= 4 || /mali-g5[0-2]|mali-t|adreno.*(50[0-9]|610|612)|powervr/.test(r)) {
      return 'low';
    }
    if (
      mem >= 8 &&
      /adreno.*(7[3-9]|8[0-9])|immortalis|mali-g715|mali-g720|apple gpu|a1[5-9]/.test(r)
    ) {
      return 'high';
    }
    return 'medium';
  }

  // PC / Laptop GPU heuristic
  if (isSoftware || mem <= 4) return 'low';
  if (/rtx\s*(40[7-9]0|50[7-9]0|30[8-9]0)|rx\s*(7900|7800|6900)/.test(r)) return 'maximum';
  if (/rtx|rx\s*(6[6-8]|7[6-7])|apple m[2-4]\s*(pro|max)/.test(r)) return 'ultra';
  if (/gtx\s*16[56]0|gtx\s*10[6-8]0|apple m[1-4]|arc/.test(r)) return 'high';
  return 'medium';
}

export function checkWebGL2Support() {
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2', { powerPreference: 'high-performance' });
    return Boolean(gl);
  } catch {
    return false;
  }
}

export const CONTROL_MODE_STORAGE_KEY = 'vice_coast_control_mode';

export function getSavedControlMode() {
  try {
    const v = sessionStorage.getItem(CONTROL_MODE_STORAGE_KEY);
    return v === 'pc' || v === 'mobile' ? v : null;
  } catch {
    return null;
  }
}

export function saveControlMode(mode) {
  try {
    sessionStorage.setItem(CONTROL_MODE_STORAGE_KEY, mode);
  } catch {}
}

export function checkWebGPUSupport() {
  return typeof navigator !== 'undefined' && Boolean(navigator.gpu);
}

export const PRESET_ORDER = ['low', 'medium', 'high', 'ultra', 'maximum'];
