import * as THREE from 'three';
import { WORLD_HALF, WORLD_SIZE } from '../core/config.js';
import { getTerrainHeight } from '../core/worldData.js';

const OCEAN_VERT = /* glsl */ `
uniform float uTime;
uniform float uWaveScale;
varying vec3 vWorldPos;
varying vec2 vWorldUv;
varying float vWaveH;

void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  // Multi-directional tropical ocean swell (Gerstner-inspired vertical + subtle lateral sway)
  float w1 = sin(wp.x * 0.032 + uTime * 1.15) * cos(wp.z * 0.024 + uTime * 0.85) * 0.34;
  float w2 = sin(wp.x * 0.075 - wp.z * 0.055 + uTime * 1.75) * 0.14;
  float w3 = cos(wp.z * 0.13 + wp.x * 0.04 + uTime * 2.2) * 0.07;
  float h = (w1 + w2 + w3) * uWaveScale;
  wp.y += h;
  vWaveH = h;
  vWorldPos = wp.xyz;
  vWorldUv = (wp.xz + vec2(${WORLD_HALF.toFixed(1)})) / ${WORLD_SIZE.toFixed(1)};
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const OCEAN_FRAG = /* glsl */ `
uniform sampler2D uDepthMap;
uniform vec3 uShallowColor;
uniform vec3 uDeepColor;
uniform vec3 uSkyHorizon;
uniform vec3 uSkyZenith;
uniform vec3 uSunColor;
uniform vec3 uSunDir;
uniform vec3 uFogColor;
uniform float uFogDensity;
uniform float uTime;
uniform float uWaveScale;

varying vec3 vWorldPos;
varying vec2 vWorldUv;
varying float vWaveH;

// Fast analytic wave normal perturbation for crisp shimmering sun specular
vec3 computeWaterNormal(vec2 p, float t) {
  float eps = 0.6;
  float h0 = sin(p.x * 0.18 + t * 1.9) * cos(p.y * 0.14 - t * 1.4) * 0.22
           + sin(p.x * 0.42 - p.y * 0.31 + t * 2.7) * 0.09
           + cos(p.x * 0.78 + p.y * 0.65 - t * 3.1) * 0.04;
  float hx = sin((p.x + eps) * 0.18 + t * 1.9) * cos(p.y * 0.14 - t * 1.4) * 0.22
           + sin((p.x + eps) * 0.42 - p.y * 0.31 + t * 2.7) * 0.09
           + cos((p.x + eps) * 0.78 + p.y * 0.65 - t * 3.1) * 0.04;
  float hz = sin(p.x * 0.18 + t * 1.9) * cos((p.y + eps) * 0.14 - t * 1.4) * 0.22
           + sin(p.x * 0.42 - (p.y + eps) * 0.31 + t * 2.7) * 0.09
           + cos(p.x * 0.78 + (p.y + eps) * 0.65 - t * 3.1) * 0.04;
  return normalize(vec3(-(hx - h0) * (0.9 + 0.6 * uWaveScale), 1.0, -(hz - h0) * (0.9 + 0.6 * uWaveScale)));
}

void main() {
  // Sample exact terrain depth map (clamped to deep water outside 4x4 km)
  float inside = step(0.0, vWorldUv.x) * step(vWorldUv.x, 1.0) * step(0.0, vWorldUv.y) * step(vWorldUv.y, 1.0);
  float depthSample = texture2D(uDepthMap, clamp(vWorldUv, 0.0, 1.0)).r;
  float depth = mix(1.0, depthSample, inside); // 0 = shore, 1 = >= 8m deep

  vec3 N = computeWaterNormal(vWorldPos.xz, uTime);
  vec3 V = normalize(cameraPosition - vWorldPos);
  vec3 L = normalize(uSunDir);

  // Fresnel reflection factor
  float ndv = max(dot(N, V), 0.0);
  float fresnel = pow(1.0 - ndv, 3.6) * 0.85 + 0.08;

  // Absorption gradient: bright turquoise shallows -> deep Atlantic cobalt
  vec3 waterCol = mix(uShallowColor, uDeepColor, smoothstep(0.02, 0.62, depth));

  // Sky reflection tint
  vec3 R = reflect(-V, N);
  vec3 skyRefl = mix(uSkyHorizon, uSkyZenith, smoothstep(0.0, 0.65, max(R.y, 0.0)));
  vec3 col = mix(waterCol, skyRefl, fresnel);

  // Crisp shimmering sun glints (two lobes: broad sheen + tight sparkling glints)
  vec3 H = normalize(L + V);
  float specBroad = pow(max(dot(N, H), 0.0), 42.0) * 0.45;
  float specSharp = pow(max(dot(N, H), 0.0), 320.0) * 2.6;
  col += uSunColor * (specBroad + specSharp);

  // Animated tropical shore foam & lapping surf waves
  float surfBand = smoothstep(0.18, 0.0, depth);
  float waveLines = 0.5 + 0.5 * sin(depth * 56.0 - uTime * 2.4 + sin(vWorldPos.z * 0.06) * 2.0);
  float foam = surfBand * smoothstep(0.55, 0.92, waveLines) * 0.72;
  foam += smoothstep(0.045, 0.0, depth) * 0.65;
  // Subtle whitecap crest sparkle in storm swells
  foam += smoothstep(0.32, 0.7, vWaveH) * smoothstep(1.2, 2.0, uWaveScale) * 0.28;
  col = mix(col, vec3(0.92, 0.97, 0.98), clamp(foam, 0.0, 0.9));

  // Exponential distance fog matching the sky horizon
  float dist = length(cameraPosition - vWorldPos);
  float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * dist * dist);
  col = mix(col, uFogColor, clamp(fogFactor, 0.0, 1.0));

  float alpha = mix(0.62, 0.97, smoothstep(0.0, 0.16, depth));
  gl_FragColor = vec4(col, alpha);
}
`;

export function createDepthTexture() {
  const size = 256;
  const data = new Uint8Array(size * size * 4);
  for (let iy = 0; iy < size; iy++) {
    const z = (iy / (size - 1)) * WORLD_SIZE - WORLD_HALF;
    for (let ix = 0; ix < size; ix++) {
      const x = (ix / (size - 1)) * WORLD_SIZE - WORLD_HALF;
      const h = getTerrainHeight(x, z);
      const depthNorm = Math.max(0, Math.min(1, -h / 8.0));
      const v = Math.floor(depthNorm * 255);
      const idx = (iy * size + ix) * 4;
      data[idx] = v;
      data[idx + 1] = v;
      data[idx + 2] = v;
      data[idx + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

export class OceanSystem {
  constructor(scene, timePreset, weatherPreset, segments = 96) {
    this.scene = scene;
    this.depthTex = createDepthTexture();
    this.uniforms = {
      uDepthMap: { value: this.depthTex },
      uTime: { value: 0 },
      uWaveScale: { value: weatherPreset.waveHeight },
      uShallowColor: { value: new THREE.Color(timePreset.waterShallow) },
      uDeepColor: { value: new THREE.Color(timePreset.waterDeep) },
      uSkyHorizon: { value: new THREE.Color(timePreset.skyHorizon) },
      uSkyZenith: { value: new THREE.Color(timePreset.skyZenith) },
      uSunColor: { value: new THREE.Color(timePreset.sunColor) },
      uSunDir: { value: new THREE.Vector3(0.5, 0.3, -0.5) },
      uFogColor: { value: new THREE.Color(timePreset.fogColor) },
      uFogDensity: { value: 0.00038 },
    };

    this.material = new THREE.ShaderMaterial({
      vertexShader: OCEAN_VERT,
      fragmentShader: OCEAN_FRAG,
      uniforms: this.uniforms,
      transparent: true,
      depthWrite: true,
    });

    // Extend to 9.5km so water meets the sky horizon seamlessly from any point on the 4x4km map!
    this.mesh = null;
    this.setSegments(segments);
  }

  setSegments(segments) {
    if (this.mesh) {
      this.scene.remove(this.mesh);
      this.mesh.geometry.dispose();
    }
    const geo = new THREE.PlaneGeometry(9600, 9600, segments, segments);
    geo.rotateX(-Math.PI / 2);
    this.mesh = new THREE.Mesh(geo, this.material);
    this.mesh.position.y = 0.0;
    this.mesh.receiveShadow = false;
    this.scene.add(this.mesh);
  }

  syncLighting(timePreset, weatherPreset, sunDir, fogColor, fogDensity) {
    this.uniforms.uShallowColor.value.setHex(timePreset.waterShallow);
    this.uniforms.uDeepColor.value.setHex(timePreset.waterDeep);
    this.uniforms.uSkyHorizon.value.setHex(timePreset.skyHorizon);
    this.uniforms.uSkyZenith.value.setHex(timePreset.skyZenith);
    this.uniforms.uSunColor.value.setHex(timePreset.sunColor);
    this.uniforms.uSunDir.value.copy(sunDir);
    this.uniforms.uFogColor.value.copy(fogColor);
    this.uniforms.uFogDensity.value = fogDensity;
    this.uniforms.uWaveScale.value = weatherPreset.waveHeight;
    if (weatherPreset.rainIntensity > 0.2) {
      this.uniforms.uShallowColor.value.lerp(new THREE.Color(0x285660), 0.55);
      this.uniforms.uDeepColor.value.lerp(new THREE.Color(0x0d2130), 0.6);
      this.uniforms.uSkyHorizon.value.lerp(new THREE.Color(0x526478), 0.5);
    }
  }

  update(dt) {
    this.uniforms.uTime.value += dt;
  }
}
