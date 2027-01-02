import { assetUrl } from './assetUrl';
import {
  Color3,
  DirectionalLight,
  DynamicTexture,
  Effect,
  Mesh,
  MeshBuilder,
  MirrorTexture,
  PBRMaterial,
  Plane,
  PointLight,
  Scene,
  SceneLoader,
  ShaderMaterial,
  ShadowGenerator,
  Texture,
  TransformNode,
  Vector3,
  VertexData,
} from '@babylonjs/core';
import '@babylonjs/loaders/glTF';
import type { EnvPreset } from './environments';
import {
  BRIDGE_SPAN_X1,
  BRIDGE_SPAN_X2,
  bridgeElevationAtX,
  INTERSECTION_LIGHTS,
  mountainRoadElevation,
  ROAD_NETWORK,
  sampleHillHeight,
  type AABBCollider,
} from './worldLayout';

export interface WorldChunk {
  id: string;
  centerX: number;
  centerZ: number;
  radius: number;
  node: TransformNode;
  isDetailOnly: boolean;
}

export interface CoastalWorldHandle {
  skyMat: ShaderMaterial;
  oceanMat: ShaderMaterial;
  roadMat: PBRMaterial;
  wetOverlayMat: PBRMaterial;
  wetOverlayMesh: Mesh;
  mirrorTexture: MirrorTexture | null;
  neonMaterials: Array<{ mat: PBRMaterial; baseColor: Color3; mult: number }>;
  facadeMaterials: PBRMaterial[];
  lampGlassMaterials: PBRMaterial[];
  lampLights: PointLight[];
  palmNodes: Array<{ node: TransformNode; baseRotZ: number; baseRotX: number; phase: number; speed: number }>;
  colliders: AABBCollider[];
  chunks: WorldChunk[];
  frozenStaticMeshes: number;
  applyEnvironment: (preset: EnvPreset, carMeshes: Mesh[]) => void;
  applyGraphicsConfig: (cfg: {
    anisotropy: number;
    reflectionsEnabled: boolean;
    mirrorSize: number;
    mirrorBlurKernel: number;
    mirrorRefreshRate: number;
    streamRadiusScale: number;
  }) => void;
  update: (timeSec: number, sunDir: Vector3, playerX: number, playerZ: number) => { culledChunks: number; totalChunks: number };
}

// ---------- Sky Dome GLSL ----------
Effect.ShadersStore['viceSkyVertexShader'] = `
  precision highp float;
  attribute vec3 position;
  uniform mat4 worldViewProjection;
  varying vec3 vDir;
  void main() {
    vDir = normalize(position);
    gl_Position = worldViewProjection * vec4(position, 1.0);
  }
`;

Effect.ShadersStore['viceSkyFragmentShader'] = `
  precision highp float;
  varying vec3 vDir;
  uniform vec3 uTopColor;
  uniform vec3 uMidColor;
  uniform vec3 uHorizonColor;
  uniform vec3 uSunDir;
  uniform vec3 uSunColor;
  uniform float uSunSize;
  uniform float uTime;
  uniform float uCloudStrength;
  uniform float uStarStrength;

  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
               mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
  }
  float fbm(vec2 p) {
    float v = 0.0, a = 0.5;
    for (int i = 0; i < 4; i++) { v += a * noise(p); p *= 2.07; a *= 0.5; }
    return v;
  }

  void main() {
    vec3 dir = normalize(vDir);
    float h = clamp(dir.y, 0.0, 1.0);
    vec3 col = mix(uHorizonColor, uMidColor, smoothstep(0.0, 0.28, h));
    col = mix(col, uTopColor, smoothstep(0.22, 0.92, h));

    vec3 toSun = normalize(-uSunDir);
    float sunDot = max(dot(dir, toSun), 0.0);
    col += uSunColor * pow(sunDot, 12.0) * 0.36;
    if (uSunSize > 0.001) {
      float disc = smoothstep(1.0 - uSunSize * 0.35, 1.0 - uSunSize * 0.08, sunDot);
      col += uSunColor * disc * 2.2;
      col += uSunColor * pow(sunDot, 64.0) * 0.85;
    }

    if (dir.y > 0.02) {
      vec2 uv = dir.xz / (dir.y + 0.18) * 1.45 + vec2(uTime * 0.008, uTime * 0.003);
      float c = fbm(uv);
      float cloudMask = smoothstep(0.47, 0.78, c) * smoothstep(0.02, 0.22, dir.y);
      vec3 cloudLit = mix(uMidColor * 1.1, uSunColor * 1.15 + uHorizonColor * 0.35, 0.55 + 0.45 * pow(sunDot, 3.0));
      col = mix(col, cloudLit, cloudMask * uCloudStrength);
    }

    if (uStarStrength > 0.01 && dir.y > 0.08) {
      vec2 suv = floor(dir.xz / max(dir.y, 0.15) * 190.0);
      float s = hash(suv);
      if (s > 0.9965) {
        col += vec3(0.85, 0.9, 1.0) * smoothstep(0.08, 0.35, dir.y) * uStarStrength * (0.5 + 0.5 * fract(s * 97.0));
      }
    }

    gl_FragColor = vec4(col, 1.0);
  }
`;

// ---------- 3D Animated Tropical Ocean Shader (4-Wave Gerstner + SSS + Caustics + Multi-Island Foam) ----------
Effect.ShadersStore['viceOceanVertexShader'] = `
  precision highp float;
  attribute vec3 position;
  uniform mat4 world;
  uniform mat4 worldViewProjection;
  uniform float uTime;
  varying vec3 vWorldPos;
  varying vec3 vNormal;
  varying float vWaveH;

  void main() {
    vec3 p = position;
    // 4 non-aligned directional ocean swells for organic non-repeating motion
    float ph1 = p.x * 0.085 + p.z * 0.055 + uTime * 1.15;
    float ph2 = p.x * 0.19 - p.z * 0.135 + uTime * 1.72;
    float ph3 = p.x * 0.048 - p.z * 0.115 - uTime * 0.82;
    float ph4 = p.x * 0.31 + p.z * 0.24 - uTime * 2.25;
    float h = sin(ph1) * 0.22 + sin(ph2) * 0.11 + cos(ph3) * 0.26 + sin(ph4) * 0.05;
    p.y += h;
    vWaveH = h;
    float dx = cos(ph1) * 0.085 * 0.22 + cos(ph2) * 0.19 * 0.11 - sin(ph3) * 0.048 * 0.26 + cos(ph4) * 0.31 * 0.05;
    float dz = cos(ph1) * 0.055 * 0.22 - cos(ph2) * 0.135 * 0.11 + sin(ph3) * 0.115 * 0.26 + cos(ph4) * 0.24 * 0.05;
    vNormal = normalize(vec3(-dx * 3.8, 1.0, -dz * 3.8));
    vec4 wp = world * vec4(p, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = worldViewProjection * vec4(p, 1.0);
  }
`;

Effect.ShadersStore['viceOceanFragmentShader'] = `
  precision highp float;
  varying vec3 vWorldPos;
  varying vec3 vNormal;
  varying float vWaveH;
  uniform vec3 uCamPos;
  uniform vec3 uSunDir;
  uniform vec3 uSunColor;
  uniform vec3 uDeepColor;
  uniform vec3 uShallowColor;
  uniform vec3 uSkyHorizon;
  uniform vec3 uSkyTop;
  uniform float uTime;

  float hash(vec2 p) { return fract(sin(dot(p, vec2(41.1, 289.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
               mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
  }
  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
    for (int i = 0; i < 4; i++) {
      v += a * noise(p);
      p = rot * p * 2.04;
      a *= 0.5;
    }
    return v;
  }

  void main() {
    float dist = length(vWorldPos.xz - uCamPos.xz);
    float detailFade = 1.0 - smoothstep(140.0, 620.0, dist);

    // Dual-layer FBM capillary ripples for crisp sunlit micro-glint
    vec2 uvA = vWorldPos.xz * 0.16 + vec2(uTime * 0.14, -uTime * 0.10);
    vec2 uvB = vWorldPos.xz * 0.42 + vec2(-uTime * 0.11, uTime * 0.16);
    float eps = 0.35;
    float hA = fbm(uvA);
    float hAx = fbm(uvA + vec2(eps, 0.0));
    float hAz = fbm(uvA + vec2(0.0, eps));
    float hB = noise(uvB);
    float hBx = noise(uvB + vec2(eps * 0.7, 0.0));
    float hBz = noise(uvB + vec2(0.0, eps * 0.7));
    vec3 microN = vec3(
      ((hA - hAx) * 1.45 + (hB - hBx) * 0.75) * (0.35 + 0.65 * detailFade),
      0.0,
      ((hA - hAz) * 1.45 + (hB - hBz) * 0.75) * (0.35 + 0.65 * detailFade)
    );
    vec3 N = normalize(vNormal + microN);

    vec3 V = normalize(uCamPos - vWorldPos);
    vec3 L = normalize(-uSunDir);
    vec3 H = normalize(L + V);
    vec3 R = reflect(-V, N);

    // Distance to mainland beach, Marina island, and Palms Key villa island
    float dMain = max(0.0, vWorldPos.x - 32.0);
    float dMarinaX = max(abs(vWorldPos.x - 232.0) - 66.0, 0.0);
    float dMarinaZ = max(abs(vWorldPos.z - 105.0) - 153.0, 0.0);
    float dMarina = length(vec2(dMarinaX, dMarinaZ));
    float dVillaX = max(abs(vWorldPos.x - 273.0) - 111.0, 0.0);
    float dVillaZ = max(abs(vWorldPos.z + 244.0) - 104.0, 0.0);
    float dVilla = length(vec2(dVillaX, dVillaZ));
    float shoreDist = min(dMain, min(dMarina, dVilla));
    float shallowFactor = smoothstep(4.0, 92.0, shoreDist);
    vec3 waterBase = mix(uShallowColor, uDeepColor, shallowFactor);

    // Animated shallow-water seabed caustics shimmer near coast & islands
    float caust1 = abs(noise(vWorldPos.xz * 0.55 + vec2(uTime * 0.25, uTime * 0.18)) - 0.5);
    float caust2 = abs(noise(vWorldPos.xz * 0.72 - vec2(uTime * 0.19, -uTime * 0.22)) - 0.5);
    float caustics = (1.0 - smoothstep(0.0, 0.18, caust1 + caust2)) * (1.0 - shallowFactor) * detailFade;
    waterBase += uShallowColor * caustics * 0.42;

    // Backlit subsurface turquoise glow inside wave crests
    float sss = pow(clamp(dot(V, -L + N * 0.55), 0.0, 1.0), 3.0) * smoothstep(-0.18, 0.36, vWaveH);
    waterBase += mix(uShallowColor, vec3(0.10, 0.85, 0.78), 0.5) * sss * 0.48;

    // Accurate Schlick Fresnel (F0 = 0.02 for water) + zenith-horizon sky reflection
    float ndv = max(dot(N, V), 0.0);
    float fresnel = 0.02 + 0.98 * pow(1.0 - ndv, 4.5);
    vec3 skyRefl = mix(uSkyHorizon, uSkyTop, clamp(pow(max(R.y, 0.0), 0.72), 0.0, 1.0));
    vec3 col = mix(waterBase, skyRefl, clamp(fresnel * 0.88 + 0.08, 0.0, 0.94));

    // Dual specular sun path (sharp glints + soft golden broad sheen)
    float ndh = max(dot(N, H), 0.0);
    float specSharp = pow(ndh, 380.0) * 3.1;
    float specBroad = pow(ndh, 38.0) * 0.24;
    col += uSunColor * (specSharp + specBroad);

    // Multi-island & mainland lapping surf foam + gentle open-water crest whitecaps
    float surfWave = sin(vWorldPos.z * 0.17 + uTime * 1.45) * 1.6 + sin(vWorldPos.x * 0.13 - uTime * 1.1) * 1.0;
    float foamMain = smoothstep(13.5, 1.0, dMain + surfWave);
    float foamIsland = smoothstep(9.0, 0.8, min(dMarina, dVilla) + surfWave * 0.65);
    float foamBand = max(foamMain, foamIsland * 0.82);
    float foamTex = fbm(vWorldPos.xz * 0.52 + vec2(uTime * 0.18, -uTime * 0.09));
    float foam = foamBand * smoothstep(0.28, 0.68, foamTex + foamBand * 0.44);
    float whitecap = smoothstep(0.32, 0.54, vWaveH + foamTex * 0.26) * 0.22 * detailFade;
    vec3 foamCol = mix(uSkyHorizon, vec3(0.96, 0.99, 1.0), 0.78);
    col = mix(col, foamCol, clamp(foam * 0.86 + whitecap, 0.0, 0.92));

    // Atmospheric horizon distance haze
    float fogF = smoothstep(360.0, 920.0, dist);
    col = mix(col, uSkyHorizon, fogF);

    gl_FragColor = vec4(col, mix(0.86, 0.98, shallowFactor));
  }
`;

function createNeonSignTexture(scene: Scene, text: string, subText: string, colorHex: string, bgHex = '#0a0f18'): DynamicTexture {
  const dt = new DynamicTexture(`neon_${text}_${Math.random()}`, { width: 512, height: 192 }, scene, false);
  const ctx = dt.getContext() as CanvasRenderingContext2D;
  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, 512, 192);
  ctx.strokeStyle = colorHex;
  ctx.lineWidth = 8;
  ctx.strokeRect(14, 14, 484, 164);

  ctx.shadowColor = colorHex;
  ctx.shadowBlur = 20;
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 54px "Outfit", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 256, 82);

  ctx.shadowBlur = 10;
  ctx.fillStyle = colorHex;
  ctx.font = '700 22px "Space Mono", monospace';
  ctx.fillText(subText, 256, 138);
  dt.update();
  return dt;
}

function createRunwayTexture(scene: Scene): DynamicTexture {
  const dt = new DynamicTexture('runway_tex', { width: 512, height: 2048 }, scene, false);
  const ctx = dt.getContext() as CanvasRenderingContext2D;
  ctx.fillStyle = '#2a2d32';
  ctx.fillRect(0, 0, 512, 2048);

  // Side solid lines
  ctx.fillStyle = '#eceee8';
  ctx.fillRect(18, 0, 14, 2048);
  ctx.fillRect(480, 0, 14, 2048);

  // Center dashed line
  for (let y = 140; y < 1900; y += 160) {
    ctx.fillRect(246, y, 20, 86);
  }
  // Piano key threshold stripes at both ends
  for (const baseY of [30, 1900]) {
    for (let x = 58; x <= 420; x += 48) {
      ctx.fillRect(x, baseY, 28, 118);
    }
  }
  // Runway numbers "18" and "36"
  ctx.font = 'bold 96px "Space Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('18', 256, 260);
  ctx.save();
  ctx.translate(256, 1790);
  ctx.rotate(Math.PI);
  ctx.fillText('36', 0, 0);
  ctx.restore();

  dt.update();
  return dt;
}

export async function buildCoastalWorld(
  scene: Scene,
  sunLight: DirectionalLight,
  shadowGen: ShadowGenerator,
  initialEnv: EnvPreset,
  onProgress?: (msg: string) => void,
  isMobile = false
): Promise<CoastalWorldHandle> {
  const neonMaterials: Array<{ mat: PBRMaterial; baseColor: Color3; mult: number }> = [];
  const facadeMaterials: PBRMaterial[] = [];
  const facadeMatCache = new Map<string, PBRMaterial>();
  const lampGlassMaterials: PBRMaterial[] = [];
  const lampLights: PointLight[] = [];
  const palmNodes: Array<{ node: TransformNode; baseRotZ: number; baseRotX: number; phase: number; speed: number }> = [];
  const colliders: AABBCollider[] = [];
  const chunks: WorldChunk[] = [];
  const mirrorIncludeMeshes: Mesh[] = [];

  // Traffic signal animated lens sets
  const signalLenses: Array<{ r: PBRMaterial; y: PBRMaterial; g: PBRMaterial; phase: number }> = [];

  const registerChunk = (id: string, cx: number, cz: number, radius: number, isDetailOnly = false): TransformNode => {
    const node = new TransformNode(`chunk_${id}`, scene);
    chunks.push({ id, centerX: cx, centerZ: cz, radius, node, isDetailOnly });
    return node;
  };

  // ---------------- 1. Sky Dome & Ocean ----------------
  const skyDome = MeshBuilder.CreateSphere('sky_dome', { diameter: 2100, segments: 32, sideOrientation: Mesh.BACKSIDE }, scene);
  skyDome.isPickable = false;
  skyDome.infiniteDistance = true;
  const skyMat = new ShaderMaterial(
    'vice_sky_mat',
    scene,
    { vertex: 'viceSky', fragment: 'viceSky' },
    {
      attributes: ['position'],
      uniforms: ['worldViewProjection', 'uTopColor', 'uMidColor', 'uHorizonColor', 'uSunDir', 'uSunColor', 'uSunSize', 'uTime', 'uCloudStrength', 'uStarStrength'],
    }
  );
  skyMat.backFaceCulling = false;
  skyMat.disableDepthWrite = true;
  skyDome.material = skyMat;

  const ocean = MeshBuilder.CreateGround('tropical_ocean', { width: 1400, height: 1800, subdivisions: 64 }, scene);
  ocean.position.set(520, -0.78, 0);
  ocean.isPickable = false;
  const oceanMat = new ShaderMaterial(
    'vice_ocean_mat',
    scene,
    { vertex: 'viceOcean', fragment: 'viceOcean' },
    {
      attributes: ['position'],
      uniforms: ['world', 'worldViewProjection', 'uTime', 'uCamPos', 'uSunDir', 'uSunColor', 'uDeepColor', 'uShallowColor', 'uSkyHorizon', 'uSkyTop'],
      needAlphaBlending: true,
    }
  );
  oceanMat.backFaceCulling = false;
  ocean.material = oceanMat;

  // ---------------- 2. Shared High-Res PBR Materials ----------------
  onProgress?.('Loading PBR road, sand, mountain, marina & facade textures...');
  const roadTexAlbedo = new Texture(assetUrl('/assets/textures/asphalt/boulevard_albedo.jpg'), scene);
  roadTexAlbedo.anisotropicFilteringLevel = 16;
  const roadTexRough = new Texture(assetUrl('/assets/textures/asphalt/boulevard_rough.jpg'), scene);
  const roadTexNorm = new Texture(assetUrl('/assets/textures/asphalt/normal.jpg'), scene);
  roadTexNorm.level = 0.85;

  const roadMat = new PBRMaterial('boulevard_asphalt', scene);
  roadMat.albedoTexture = roadTexAlbedo;
  roadMat.bumpTexture = roadTexNorm;
  roadMat.metallic = 0.04;
  roadMat.roughness = 0.86;
  roadMat.metallicTexture = roadTexRough;
  roadMat.useRoughnessFromMetallicTextureAlpha = false;
  roadMat.useRoughnessFromMetallicTextureGreen = true;
  roadMat.useMetallnessFromMetallicTextureBlue = false;
  roadMat.environmentIntensity = 1.0;

  const swAlbedo = new Texture(
    assetUrl(isMobile ? '/assets/textures/sidewalk/albedo.jpg' : '/assets/textures/env_hd/paver_albedo.jpg'),
    scene
  );
  swAlbedo.uScale = isMobile ? 2.6 : 4.2;
  swAlbedo.vScale = isMobile ? 96 : 120;
  swAlbedo.anisotropicFilteringLevel = isMobile ? 4 : 16;
  const swNorm = new Texture(
    assetUrl(isMobile ? '/assets/textures/sidewalk/normal.jpg' : '/assets/textures/env_hd/paver_normal.jpg'),
    scene
  );
  swNorm.uScale = swAlbedo.uScale;
  swNorm.vScale = swAlbedo.vScale;
  swNorm.level = isMobile ? 1.45 : 1.25;
  const swRough = new Texture(
    assetUrl(isMobile ? '/assets/textures/sidewalk/rough.jpg' : '/assets/textures/env_hd/paver_rough.jpg'),
    scene
  );
  swRough.uScale = swAlbedo.uScale;
  swRough.vScale = swAlbedo.vScale;
  const sidewalkMat = new PBRMaterial('sidewalk_limestone', scene);
  sidewalkMat.albedoTexture = swAlbedo;
  sidewalkMat.bumpTexture = swNorm;
  sidewalkMat.metallicTexture = swRough;
  sidewalkMat.useRoughnessFromMetallicTextureAlpha = false;
  sidewalkMat.useRoughnessFromMetallicTextureGreen = true;
  sidewalkMat.useMetallnessFromMetallicTextureBlue = false;
  sidewalkMat.roughness = 0.82;
  sidewalkMat.metallic = 0.04;
  sidewalkMat.albedoColor = new Color3(0.54, 0.52, 0.50);

  // Shared Ground Contact-AO shadow skirt material so every tower sits firmly grounded on pavement
  const buildingAoTex = new Texture(assetUrl('/assets/textures/env_hd/building_ao.png'), scene);
  buildingAoTex.hasAlpha = true;
  const buildingAoMat = new PBRMaterial('building_contact_ao', scene);
  buildingAoMat.albedoTexture = buildingAoTex;
  buildingAoMat.useAlphaFromAlbedoTexture = true;
  buildingAoMat.unlit = true;
  buildingAoMat.alpha = 0.78;
  buildingAoMat.transparencyMode = PBRMaterial.PBRMATERIAL_ALPHABLEND;
  buildingAoMat.backFaceCulling = false;

  // Sleek anodized bronze/champagne mullion trim (replaces chunky neon yellow lines on stepped towers!)
  const bronzeFinMat = new PBRMaterial('arch_bronze_fin', scene);
  bronzeFinMat.albedoColor = new Color3(0.56, 0.46, 0.34);
  bronzeFinMat.metallic = 0.88;
  bronzeFinMat.roughness = 0.24;

  const curbAlbedo = new Texture(assetUrl('/assets/textures/curb/albedo.jpg'), scene);
  curbAlbedo.uScale = 4;
  curbAlbedo.vScale = 120;
  const curbNorm = new Texture(assetUrl('/assets/textures/curb/normal.jpg'), scene);
  curbNorm.uScale = 4;
  curbNorm.vScale = 120;
  const curbMat = new PBRMaterial('curb_concrete', scene);
  curbMat.albedoTexture = curbAlbedo;
  curbMat.bumpTexture = curbNorm;
  curbMat.roughness = 0.78;
  curbMat.metallic = 0.04;

  const sandAlbedo = new Texture(assetUrl('/assets/textures/sand/albedo.jpg'), scene);
  sandAlbedo.uScale = 10;
  sandAlbedo.vScale = 110;
  const sandNorm = new Texture(assetUrl('/assets/textures/sand/normal.jpg'), scene);
  sandNorm.uScale = 10;
  sandNorm.vScale = 110;
  const sandMat = new PBRMaterial('tropical_sand', scene);
  sandMat.albedoTexture = sandAlbedo;
  sandMat.bumpTexture = sandNorm;
  sandMat.roughness = 0.94;
  sandMat.metallic = 0.0;

  // New Phase 2 district PBR materials
  const grassAlbedo = new Texture(assetUrl('/assets/textures/grass/albedo.jpg'), scene);
  grassAlbedo.uScale = 22;
  grassAlbedo.vScale = 28;
  const grassNorm = new Texture(assetUrl('/assets/textures/grass/normal.jpg'), scene);
  grassNorm.uScale = 22;
  grassNorm.vScale = 28;
  const grassMat = new PBRMaterial('countryside_grass', scene);
  grassMat.albedoTexture = grassAlbedo;
  grassMat.bumpTexture = grassNorm;
  grassMat.roughness = 0.92;
  grassMat.metallic = 0.0;

  const rockAlbedo = new Texture(assetUrl('/assets/textures/rock/albedo.jpg'), scene);
  rockAlbedo.uScale = 18;
  rockAlbedo.vScale = 18;
  const rockNorm = new Texture(assetUrl('/assets/textures/rock/normal.jpg'), scene);
  rockNorm.uScale = 18;
  rockNorm.vScale = 18;
  const rockMat = new PBRMaterial('mountain_rock', scene);
  rockMat.albedoTexture = rockAlbedo;
  rockMat.bumpTexture = rockNorm;
  rockMat.roughness = 0.88;

  const deckAlbedo = new Texture(assetUrl('/assets/textures/wood_deck/albedo.jpg'), scene);
  deckAlbedo.uScale = 3;
  deckAlbedo.vScale = 14;
  const deckNorm = new Texture(assetUrl('/assets/textures/wood_deck/normal.jpg'), scene);
  deckNorm.uScale = 3;
  deckNorm.vScale = 14;
  const deckMat = new PBRMaterial('marina_wood_deck', scene);
  deckMat.albedoTexture = deckAlbedo;
  deckMat.bumpTexture = deckNorm;
  deckMat.roughness = 0.72;
  deckMat.metallic = 0.04;

  const villaAlbedo = new Texture(assetUrl('/assets/textures/villa_stucco/albedo.jpg'), scene);
  villaAlbedo.uScale = 3;
  villaAlbedo.vScale = 3;
  const villaNorm = new Texture(assetUrl('/assets/textures/villa_stucco/normal.jpg'), scene);
  villaNorm.uScale = 3;
  villaNorm.vScale = 3;
  const villaMat = new PBRMaterial('villa_stucco_mat', scene);
  villaMat.albedoTexture = villaAlbedo;
  villaMat.bumpTexture = villaNorm;
  villaMat.albedoColor = new Color3(0.95, 0.92, 0.87);
  villaMat.roughness = 0.68;

  const poolWaterMat = new PBRMaterial('pool_water', scene);
  poolWaterMat.albedoColor = new Color3(0.05, 0.78, 0.9);
  poolWaterMat.emissiveColor = new Color3(0.04, 0.65, 0.85);
  poolWaterMat.emissiveIntensity = 0.35;
  poolWaterMat.roughness = 0.06;
  poolWaterMat.metallic = 0.25;

  const darkTrimMat = new PBRMaterial('arch_trim_dark', scene);
  darkTrimMat.albedoColor = new Color3(0.14, 0.16, 0.19);
  darkTrimMat.metallic = 0.72;
  darkTrimMat.roughness = 0.32;

  const steelMat = new PBRMaterial('steel_bridge_mat', scene);
  steelMat.albedoColor = new Color3(0.76, 0.8, 0.85);
  steelMat.metallic = 0.88;
  steelMat.roughness = 0.26;

  const lobbyAlbedo = new Texture(assetUrl('/assets/textures/lobby/storefront_albedo.jpg'), scene);
  lobbyAlbedo.uScale = 1.5;
  lobbyAlbedo.vScale = 1;
  const lobbyEmissive = new Texture(assetUrl('/assets/textures/lobby/storefront_emissive.jpg'), scene);
  lobbyEmissive.uScale = 1.5;
  lobbyEmissive.vScale = 1;
  const lobbyGlassMat = new PBRMaterial('lobby_glass', scene);
  lobbyGlassMat.albedoTexture = lobbyAlbedo;
  lobbyGlassMat.emissiveTexture = lobbyEmissive;
  lobbyGlassMat.emissiveColor = new Color3(1.0, 0.88, 0.72);
  lobbyGlassMat.emissiveIntensity = 0.35;
  lobbyGlassMat.roughness = 0.14;
  lobbyGlassMat.metallic = 0.48;
  lobbyGlassMat.environmentIntensity = 1.5;

  const whiteStuccoMat = new PBRMaterial('artdeco_stucco', scene);
  whiteStuccoMat.albedoColor = new Color3(0.92, 0.89, 0.85);
  whiteStuccoMat.roughness = 0.72;
  whiteStuccoMat.metallic = 0.04;

  const makeNeonMat = (name: string, hex: string, mult = 1.0): PBRMaterial => {
    const mat = new PBRMaterial(name, scene);
    const c = Color3.FromHexString(hex);
    mat.albedoColor = c;
    mat.emissiveColor = c;
    mat.emissiveIntensity = 0.3;
    mat.unlit = true;
    neonMaterials.push({ mat, baseColor: c, mult });
    return mat;
  };
  const warmSconceSharedMat = makeNeonMat('sconce_shared_warm', '#ffcf86', 1.15);

  // High-res 1024x1024 architectural PBR facades on desktop; lightweight 512x512 ambientCG sets on mobile for VRAM safety
  const facadeIds = ['Facade021A', 'Facade022A', 'Facade023A', 'Facade024A', 'Facade025A'];
  const facadeHdIds = ['MiamiGlass01', 'ChampagneTower02', 'CoastalAqua03', 'ObsidianFinance04', 'TravertineDeco05'];
  const facadeMats = facadeIds.map((fid, i) => {
    const mat = new PBRMaterial(`facade_${isMobile ? fid : facadeHdIds[i]}`, scene);
    const hdId = facadeHdIds[i];
    const col = new Texture(
      assetUrl(isMobile ? `/assets/textures/facades/${fid}/${fid}_1K-JPG_Color.jpg` : `/assets/textures/facades_hd/${hdId}/Color.jpg`),
      scene
    );
    const nrm = new Texture(
      assetUrl(isMobile ? `/assets/textures/facades/${fid}/${fid}_1K-JPG_NormalGL.jpg` : `/assets/textures/facades_hd/${hdId}/NormalGL.jpg`),
      scene
    );
    const rgh = new Texture(
      assetUrl(isMobile ? `/assets/textures/facades/${fid}/${fid}_1K-JPG_Roughness.jpg` : `/assets/textures/facades_hd/${hdId}/Roughness.jpg`),
      scene
    );
    const em = new Texture(
      assetUrl(isMobile ? `/assets/textures/facades/${fid}/night_emission.jpg` : `/assets/textures/facades_hd/${hdId}/Emission.jpg`),
      scene
    );
    col.anisotropicFilteringLevel = isMobile ? 4 : 16;
    nrm.anisotropicFilteringLevel = isMobile ? 2 : 8;
    mat.albedoTexture = col;
    mat.bumpTexture = nrm;
    mat.bumpTexture.level = isMobile ? 1.0 : 1.45;
    mat.metallicTexture = rgh;
    mat.useRoughnessFromMetallicTextureAlpha = false;
    mat.useRoughnessFromMetallicTextureGreen = true;
    mat.metallic = 0.48 + (i % 2) * 0.28;
    mat.roughness = isMobile ? 0.65 : 0.72;
    mat.emissiveTexture = em;
    mat.emissiveColor = new Color3(1, 0.96, 0.88);
    mat.emissiveIntensity = 0.14;
    mat.environmentIntensity = isMobile ? 1.35 : 1.55;
    facadeMaterials.push(mat);
    return mat;
  });

  // ---------------- 3. Mainland Ground, Beach & Island Bases ----------------
  const mainlandGround = MeshBuilder.CreateGround('mainland_base', { width: 780, height: 1120 }, scene);
  mainlandGround.position.set(-370, -0.08, 0);
  mainlandGround.receiveShadows = true;
  mainlandGround.material = grassMat;

  // Tropical Beach along East Coast (x = 18..48)
  const beach = MeshBuilder.CreateGround('beach_sand', { width: 34, height: 1080, subdivisions: 8 }, scene);
  beach.position.set(34, -0.28, 0);
  beach.rotation.z = -0.032;
  beach.receiveShadows = true;
  beach.material = sandMat;

  // Marina Island Base & Palms Key Island Base (top at y = -0.05 so y = 0.005 roads render crisply above!)
  const marinaIsland = MeshBuilder.CreateBox('marina_island_pad', { width: 132, height: 1.6, depth: 306 }, scene);
  marinaIsland.position.set(232, -0.85, 105);
  marinaIsland.receiveShadows = true;
  marinaIsland.material = curbMat;

  const villaIsland = MeshBuilder.CreateBox('palms_key_island_pad', { width: 222, height: 1.6, depth: 208 }, scene);
  villaIsland.position.set(273, -0.85, -244);
  villaIsland.receiveShadows = true;
  villaIsland.material = grassMat;

  const keyConnector = MeshBuilder.CreateBox('key_connector_pad', { width: 36, height: 1.6, depth: 120 }, scene);
  keyConnector.position.set(186, -0.85, -100);
  keyConnector.receiveShadows = true;
  keyConnector.material = curbMat;

  // ---------------- 4. Connected Road Network, Elevated Bridges & Wet-Road Mirror ----------------
  onProgress?.('Building connected roads, 3 arched bridges & runway...');
  const roadMatCache = new Map<number, PBRMaterial>();
  const cloneRoadMat = (_name: string, length: number, width: number): PBRMaterial => {
    const rawRep = Math.max(1, Math.round(length / Math.max(10, width)));
    const repeat = rawRep <= 3 ? rawRep : rawRep <= 8 ? Math.round(rawRep / 2) * 2 : Math.round(rawRep / 4) * 4;
    const cached = roadMatCache.get(repeat);
    if (cached) return cached;
    const m = roadMat.clone(`road_shared_${repeat}`);
    if (m.albedoTexture instanceof Texture) {
      const t = m.albedoTexture.clone();
      t.uScale = 1;
      t.vScale = repeat;
      m.albedoTexture = t;
    }
    if (m.bumpTexture instanceof Texture) {
      const t = m.bumpTexture.clone();
      t.uScale = 1;
      t.vScale = repeat;
      m.bumpTexture = t;
    }
    if (m.metallicTexture instanceof Texture) {
      const t = m.metallicTexture.clone();
      t.uScale = 1;
      t.vScale = repeat;
      m.metallicTexture = t;
    }
    roadMatCache.set(repeat, m);
    return m;
  };

  const runwayMat = new PBRMaterial('airport_runway_mat', scene);
  runwayMat.albedoTexture = createRunwayTexture(scene);
  runwayMat.bumpTexture = new Texture(assetUrl('/assets/textures/runway/normal.jpg'), scene);
  runwayMat.bumpTexture.level = 0.7;
  runwayMat.roughness = 0.78;
  runwayMat.metallic = 0.04;

  const neonBridgeMat = makeNeonMat('neon_bridge_led', '#00f0ff', 0.9);
  const neonTunnelCyan = makeNeonMat('neon_tunnel_cyan', '#00f0ff', 1.35);
  const neonTunnelAmber = makeNeonMat('neon_tunnel_amber', '#ff9d2e', 1.25);

  const makeDoubleSidedMat = (base: PBRMaterial) => {
    base.backFaceCulling = false;
    return base;
  };
  makeDoubleSidedMat(curbMat);
  makeDoubleSidedMat(steelMat);

  /** Builds a smooth continuous triangulated road ribbon with exact unbroken UVs, guardrails, optional LED strips, and skirt/fascia */
  const buildRibbonRoad = (
    name: string,
    pts: Vector3[],
    width: number,
    mat: PBRMaterial,
    opts?: {
      fasciaHeight?: number;
      skirtToY?: number;
      skirtMat?: PBRMaterial;
      railHeight?: number;
      railMat?: PBRMaterial;
      ledMat?: PBRMaterial;
      addToMirror?: boolean;
      repeatLen?: number;
    }
  ): Mesh => {
    const hw = width * 0.5;
    const up = new Vector3(0, 1, 0);
    const repeatLen = opts?.repeatLen ?? Math.max(10, width);

    // Cumulative arc lengths for seamless UV mapping
    const arc: number[] = [0];
    for (let i = 1; i < pts.length; i++) {
      arc.push(arc[i - 1] + Vector3.Distance(pts[i - 1], pts[i]));
    }

    const pos: number[] = [];
    const uvs: number[] = [];
    const idx: number[] = [];

    const rightVecs: Vector3[] = [];
    for (let i = 0; i < pts.length; i++) {
      const prev = pts[Math.max(0, i - 1)];
      const next = pts[Math.min(pts.length - 1, i + 1)];
      const fwd = next.subtract(prev);
      fwd.y = 0;
      if (fwd.lengthSquared() < 1e-6) fwd.set(0, 0, 1);
      fwd.normalize();
      const right = Vector3.Cross(up, fwd).normalize();
      rightVecs.push(right);

      const p = pts[i];
      const lp = p.subtract(right.scale(hw));
      const rp = p.add(right.scale(hw));
      pos.push(lp.x, lp.y, lp.z, rp.x, rp.y, rp.z);
      const v = arc[i] / repeatLen;
      uvs.push(0, v, 1, v);
    }

    for (let i = 0; i < pts.length - 1; i++) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      idx.push(a, b, c, b, d, c);
    }

    mat.backFaceCulling = false;
    const deck = new Mesh(name, scene);
    const vd = new VertexData();
    vd.positions = pos;
    vd.indices = idx;
    vd.uvs = uvs;
    const nrm: number[] = [];
    VertexData.ComputeNormals(pos, idx, nrm);
    vd.normals = nrm;
    vd.applyToMesh(deck);
    deck.material = mat;
    deck.receiveShadows = true;
    if (opts?.addToMirror) mirrorIncludeMeshes.push(deck);

    // Optional continuous side walls / fascia or solid mountain skirt
    const addSideWall = (
      sideName: string,
      sideSign: number,
      offsetFromCenter: number,
      topOffsetY: number,
      bottomYFn: (p: Vector3) => number,
      wallMat: PBRMaterial,
      capWidth = 0
    ) => {
      const wp: number[] = [];
      const wu: number[] = [];
      const wi: number[] = [];
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i];
        const r = rightVecs[i];
        const x = p.x + r.x * sideSign * offsetFromCenter;
        const z = p.z + r.z * sideSign * offsetFromCenter;
        const yt = p.y + topOffsetY;
        const yb = bottomYFn(p);
        wp.push(x, yt, z, x, yb, z);
        const v = arc[i] / 12;
        wu.push(0, v, 1, v);
      }
      for (let i = 0; i < pts.length - 1; i++) {
        const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
        wi.push(a, b, c, b, d, c);
      }
      const wm = new Mesh(sideName, scene);
      const wvd = new VertexData();
      wvd.positions = wp;
      wvd.indices = wi;
      wvd.uvs = wu;
      const wn: number[] = [];
      VertexData.ComputeNormals(wp, wi, wn);
      wvd.normals = wn;
      wvd.applyToMesh(wm);
      wm.material = wallMat;
      wm.receiveShadows = true;

      if (capWidth > 0) {
        const cp: number[] = [];
        const cu: number[] = [];
        const ci: number[] = [];
        for (let i = 0; i < pts.length; i++) {
          const p = pts[i];
          const r = rightVecs[i];
          const ox0 = p.x + r.x * sideSign * (offsetFromCenter - capWidth * 0.5);
          const oz0 = p.z + r.z * sideSign * (offsetFromCenter - capWidth * 0.5);
          const ox1 = p.x + r.x * sideSign * (offsetFromCenter + capWidth * 0.5);
          const oz1 = p.z + r.z * sideSign * (offsetFromCenter + capWidth * 0.5);
          const yt = p.y + topOffsetY;
          cp.push(ox0, yt, oz0, ox1, yt, oz1);
          const v = arc[i] / 12;
          cu.push(0, v, 1, v);
        }
        for (let i = 0; i < pts.length - 1; i++) {
          const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
          ci.push(a, b, c, b, d, c);
        }
        const cap = new Mesh(`${sideName}_cap`, scene);
        const cvd = new VertexData();
        cvd.positions = cp;
        cvd.indices = ci;
        cvd.uvs = cu;
        const cn: number[] = [];
        VertexData.ComputeNormals(cp, ci, cn);
        cvd.normals = cn;
        cvd.applyToMesh(cap);
        cap.material = wallMat;
      }
    };

    if (opts?.skirtToY !== undefined && opts?.skirtMat) {
      opts.skirtMat.backFaceCulling = false;
      for (const side of [-1, 1]) {
        addSideWall(`${name}_skirt_${side}`, side, hw, 0, () => opts.skirtToY!, opts.skirtMat, 0);
      }
    } else if (opts?.fasciaHeight && opts?.skirtMat) {
      for (const side of [-1, 1]) {
        addSideWall(`${name}_fascia_${side}`, side, hw, 0, (p) => p.y - opts.fasciaHeight!, opts.skirtMat, 0);
      }
    }

    if (opts?.railHeight && opts?.railMat) {
      for (const side of [-1, 1]) {
        addSideWall(
          `${name}_rail_${side}`,
          side,
          hw - 0.16,
          opts.railHeight,
          (p) => p.y - 0.05,
          opts.railMat,
          0.32
        );
      }
    }

    if (opts?.ledMat) {
      opts.ledMat.backFaceCulling = false;
      for (const side of [-1, 1]) {
        const lp: number[] = [];
        const li: number[] = [];
        const rH = (opts.railHeight || 0.92) + 0.06;
        for (let i = 0; i < pts.length; i++) {
          const p = pts[i];
          const r = rightVecs[i];
          const ox0 = p.x + r.x * side * (hw - 0.25);
          const oz0 = p.z + r.z * side * (hw - 0.25);
          const ox1 = p.x + r.x * side * (hw - 0.05);
          const oz1 = p.z + r.z * side * (hw - 0.05);
          lp.push(ox0, p.y + rH, oz0, ox1, p.y + rH, oz1);
        }
        for (let i = 0; i < pts.length - 1; i++) {
          const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
          li.push(a, b, c, b, d, c);
        }
        const lm = new Mesh(`${name}_led_${side}`, scene);
        const lvd = new VertexData();
        lvd.positions = lp;
        lvd.indices = li;
        lvd.applyToMesh(lm);
        lm.material = opts.ledMat;
      }
    }

    return deck;
  };

  for (const r of ROAD_NETWORK) {
    const dx = r.x2 - r.x1;
    const dz = r.z2 - r.z1;
    const len = Math.hypot(dx, dz);
    const cx = (r.x1 + r.x2) * 0.5;
    const cz = (r.z1 + r.z2) * 0.5;
    const angle = Math.atan2(dx, dz);

    if (r.kind === 'bridge') {
      // Silky-smooth continuous arched cable-stayed bridge strictly spanning [BRIDGE_SPAN_X1, BRIDGE_SPAN_X2]!
      // Keeps Oceanfront Blvd (x∈[-9,9]) and Marina Spine Blvd (x∈[177,193]) 100% clear!
      const bMat = roadMat.clone(`road_${r.id}`);
      const segs = 36;
      const pts: Vector3[] = [];
      for (let i = 0; i <= segs; i++) {
        const sx = BRIDGE_SPAN_X1 + (i / segs) * (BRIDGE_SPAN_X2 - BRIDGE_SPAN_X1);
        const sy = bridgeElevationAtX(sx, r.peakHeight || 6) + 0.015;
        pts.push(new Vector3(sx, sy, r.z1));
      }
      buildRibbonRoad(`bridge_${r.id}`, pts, r.width, bMat, {
        fasciaHeight: 0.78,
        skirtMat: curbMat,
        railHeight: 0.92,
        railMat: steelMat,
        ledMat: neonBridgeMat,
        addToMirror: true,
        repeatLen: 16,
      });

      // Flush flat asphalt approach aprons linking Oceanfront Blvd & Marina Spine seamlessly under bridge mouths
      const apronMat = cloneRoadMat(`apron_${r.id}`, 10, r.width);
      for (const ax of [5.0, 181.0]) {
        const apron = MeshBuilder.CreateGround(`bridge_apron_${r.id}_${ax}`, { width: r.width, height: 10 }, scene);
        apron.position.set(ax, 0.008, r.z1);
        apron.rotation.y = Math.PI / 2;
        apron.material = apronMat;
        apron.receiveShadows = true;
      }

      // Twin dramatic cable-stayed pylons + tension cables at bridge midpoint!
      const midX = (BRIDGE_SPAN_X1 + BRIDGE_SPAN_X2) * 0.5;
      const peakY = r.peakHeight || 6;
      for (const side of [-1, 1]) {
        const pz = r.z1 + side * (r.width * 0.53);
        const pylon = MeshBuilder.CreateBox(`bridge_pylon_${r.id}_${side}`, { width: 2.0, height: 28, depth: 1.6 }, scene);
        pylon.position.set(midX, peakY + 9.5, pz);
        pylon.material = whiteStuccoMat;
        shadowGen.addShadowCaster(pylon);
        mirrorIncludeMeshes.push(pylon);

        const pier = MeshBuilder.CreateCylinder(`bridge_pier_${r.id}_${side}`, { diameter: 2.3, height: peakY + 6, tessellation: 10 }, scene);
        pier.position.set(midX, (peakY - 2) * 0.5, pz);
        pier.material = curbMat;

        const crown = MeshBuilder.CreateBox(`pylon_led_${r.id}_${side}`, { width: 2.1, height: 0.55, depth: 1.7 }, scene);
        crown.position.set(midX, peakY + 23.2, pz);
        crown.material = neonBridgeMat;

        // Fan of 3 sleek stay cables per side
        for (const anchorOff of [-48, -32, -18, 18, 32, 48]) {
          const topPt = new Vector3(midX, peakY + 21.0 - Math.abs(anchorOff) * 0.08, pz);
          const ax = midX + anchorOff;
          const botPt = new Vector3(ax, bridgeElevationAtX(ax, peakY) + 0.85, pz);
          MeshBuilder.CreateTube(
            `cable_${r.id}_${side}_${anchorOff}`,
            { path: [topPt, botPt], radius: 0.06, tessellation: 4 },
            scene
          ).material = steelMat;
        }
      }
      // Intermediate concrete ocean piers for realism
      for (const ox of [50, 136]) {
        const oy = bridgeElevationAtX(ox, peakY);
        for (const side of [-1, 1]) {
          const sp = MeshBuilder.CreateCylinder(`bridge_subpier_${r.id}_${ox}_${side}`, { diameter: 1.6, height: oy + 2.2, tessellation: 8 }, scene);
          sp.position.set(ox, (oy - 2.2) * 0.5, r.z1 + side * (r.width * 0.36));
          sp.material = curbMat;
        }
      }
      const crossBeam = MeshBuilder.CreateBox(`bridge_cross_${r.id}`, { width: 1.8, height: 1.2, depth: r.width + 1.5 }, scene);
      crossBeam.position.set(midX, peakY + 18.5, r.z1);
      crossBeam.material = whiteStuccoMat;
      continue;
    }

    if (r.kind === 'mountain') {
      // Silky-smooth continuous mountain scenic ridge highway + solid retaining skirt!
      const mMat = roadMat.clone(`road_${r.id}`);
      const segs = 48;
      const pts: Vector3[] = [];
      for (let i = 0; i <= segs; i++) {
        const sz = r.z1 + (i / segs) * dz;
        const sy = mountainRoadElevation(sz, r.peakHeight || 16) + 0.015;
        pts.push(new Vector3(cx, sy, sz));
      }
      buildRibbonRoad(`mountain_${r.id}`, pts, r.width, mMat, {
        skirtToY: -1.2,
        skirtMat: rockMat,
        railHeight: 0.85,
        railMat: steelMat,
        repeatLen: 16,
      });
      continue;
    }

    // Standard flat road, avenue, tunnel floor, or massive airport runway
    const mesh = MeshBuilder.CreateGround(`road_${r.id}`, { width: r.width, height: len + 0.5 }, scene);
    mesh.position.set(cx, r.id === 'oceanfront_ns' ? 0.01 : 0.005, cz);
    mesh.rotation.y = angle;
    mesh.receiveShadows = true;
    mesh.material = r.kind === 'runway' ? runwayMat : cloneRoadMat(`road_mat_${r.id}`, len, r.width);

    if (r.kind === 'tunnel') {
      // Enclosed concrete subterranean racing tunnel with overhead & vertical neon wall light ribs!
      const tWallH = 7.4;
      for (const side of [-1, 1]) {
        const wall = MeshBuilder.CreateBox(`tunnel_wall_${side}`, { width: 1.4, height: tWallH, depth: len }, scene);
        wall.position.set(cx + side * (r.width * 0.5 + 0.5), tWallH * 0.5, cz);
        wall.material = darkTrimMat;
        colliders.push({
          minX: cx + side * (r.width * 0.5 + 0.5) - 0.7,
          maxX: cx + side * (r.width * 0.5 + 0.5) + 0.7,
          minZ: Math.min(r.z1, r.z2),
          maxZ: Math.max(r.z1, r.z2),
        });
      }
      const roof = MeshBuilder.CreateBox('tunnel_roof', { width: r.width + 2.4, height: 1.2, depth: len }, scene);
      roof.position.set(cx, tWallH + 0.5, cz);
      roof.material = darkTrimMat;

      for (let tz = Math.min(r.z1, r.z2) + 12; tz < Math.max(r.z1, r.z2) - 8; tz += 18) {
        const isCyan = Math.round(tz) % 36 === 0;
        const ribMat = isCyan ? neonTunnelCyan : neonTunnelAmber;
        const strip = MeshBuilder.CreateBox(`tunnel_led_${tz}`, { width: r.width - 3.6, height: 0.24, depth: 1.2 }, scene);
        strip.position.set(cx, tWallH - 0.12, tz);
        strip.material = ribMat;

        // Vertical wall accent columns for authentic underground street-race rhythm
        for (const side of [-1, 1]) {
          const rib = MeshBuilder.CreateBox(`tunnel_rib_${tz}_${side}`, { width: 0.28, height: tWallH - 0.5, depth: 0.65 }, scene);
          rib.position.set(cx + side * (r.width * 0.5 - 0.15), (tWallH - 0.5) * 0.5, tz);
          rib.material = ribMat;
        }
      }
      // Start/Finish Arch sign
      const tSign = createNeonSignTexture(scene, 'UNDERGROUND', 'CIRCUIT • SPRINT SECTOR', '#a855f7');
      const tSignMat = new PBRMaterial('tunnel_arch_mat', scene);
      tSignMat.albedoTexture = tSign;
      tSignMat.emissiveTexture = tSign;
      tSignMat.emissiveColor = Color3.White();
      tSignMat.emissiveIntensity = 1.1;
      tSignMat.unlit = true;
      neonMaterials.push({ mat: tSignMat, baseColor: Color3.White(), mult: 1.0 });
      for (const ez of [Math.min(r.z1, r.z2), Math.max(r.z1, r.z2)]) {
        const arch = MeshBuilder.CreateBox(`tunnel_sign_${ez}`, { width: r.width + 1.2, height: 2.2, depth: 0.5 }, scene);
        arch.position.set(cx, tWallH + 1.9, ez);
        arch.material = tSignMat;
      }
    }
  }

  // Real-time planar wet-road MirrorTexture reflection layer (desktop only to prevent iOS Safari WebContent OOM!)
  const wetOverlayMesh = MeshBuilder.CreateGround('wet_road_mirror', { width: 18, height: 840, subdivisions: 1 }, scene);
  wetOverlayMesh.position.set(0, 0.018, 0);
  wetOverlayMesh.receiveShadows = true;
  const mirrorTexture: MirrorTexture | null = isMobile
    ? null
    : new MirrorTexture('wet_road_mirror_tex', 512, scene, true);
  if (mirrorTexture) {
    mirrorTexture.mirrorPlane = new Plane(0, -1, 0, 0);
    mirrorTexture.level = 0.92;
    mirrorTexture.adaptiveBlurKernel = 8;
  }

  const puddleMask = new Texture(assetUrl('/assets/textures/asphalt/puddle_mask.png'), scene);
  puddleMask.uScale = 2.4;
  puddleMask.vScale = 76;
  puddleMask.getAlphaFromRGB = true;

  const wetOverlayMat = new PBRMaterial('wet_road_overlay', scene);
  wetOverlayMat.albedoColor = new Color3(0.02, 0.025, 0.035);
  if (mirrorTexture) {
    wetOverlayMat.reflectionTexture = mirrorTexture;
    wetOverlayMat.emissiveTexture = mirrorTexture;
  }
  wetOverlayMat.metallic = 0.15;
  wetOverlayMat.roughness = 0.04;
  wetOverlayMat.opacityTexture = puddleMask;
  wetOverlayMat.alpha = 0.0;
  wetOverlayMat.transparencyMode = PBRMaterial.PBRMATERIAL_ALPHABLEND;
  wetOverlayMat.environmentIntensity = 1.6;
  wetOverlayMat.emissiveIntensity = 0.0;
  wetOverlayMesh.material = wetOverlayMat;
  wetOverlayMesh.isPickable = false;
  if (isMobile) wetOverlayMesh.setEnabled(false);

  // Crosswalks along Beachfront Blvd
  const cwTex = new Texture(assetUrl('/assets/textures/asphalt/crosswalk.png'), scene);
  cwTex.hasAlpha = true;
  const cwMat = new PBRMaterial('crosswalk_mat', scene);
  cwMat.albedoTexture = cwTex;
  cwMat.useAlphaFromAlbedoTexture = true;
  cwMat.roughness = 0.55;
  for (const cz of [-196, -164, -18, 18, 202, 238]) {
    const cw = MeshBuilder.CreateGround(`crosswalk_${cz}`, { width: 17.6, height: 4.5 }, scene);
    cw.position.set(0, 0.024, cz);
    cw.receiveShadows = true;
    cw.material = cwMat;
  }

  // Split East & West Oceanfront sidewalks cleanly around cross-boulevards & bridge mouths (z = -180, 0, 220)
  const swSpans: Array<[number, number]> = [
    [-420, -189],
    [-171, -9],
    [9, 211],
    [229, 420],
  ];
  for (const [z0, z1] of swSpans) {
    const len = z1 - z0;
    const cz = (z0 + z1) * 0.5;
    const eastSW = MeshBuilder.CreateBox(`sidewalk_east_${z0}`, { width: 9.0, height: 0.22, depth: len }, scene);
    eastSW.position.set(13.5, 0.1, cz);
    eastSW.receiveShadows = true;
    eastSW.material = sidewalkMat;

    const westSW = MeshBuilder.CreateBox(`sidewalk_west_${z0}`, { width: 10.5, height: 0.2, depth: len }, scene);
    westSW.position.set(-14.25, 0.09, cz);
    westSW.receiveShadows = true;
    westSW.material = sidewalkMat;
  }

  // Keep seawall rail open at the 3 bridge mouths (z=0, z=220, z=-180)
  for (let rz = -410; rz <= 410; rz += 24) {
    if (Math.abs(rz - 0) < 16 || Math.abs(rz - 220) < 16 || Math.abs(rz + 180) < 16) continue;
    const sw = MeshBuilder.CreateBox(`seawall_${rz}`, { width: 0.6, height: 0.55, depth: 24 }, scene);
    sw.position.set(18.0, 0.28, rz);
    sw.material = curbMat;
    const rail = MeshBuilder.CreateBox(`rail_${rz}`, { width: 0.08, height: 0.06, depth: 24 }, scene);
    rail.position.set(18.0, 1.0, rz);
    rail.material = steelMat;
  }

  // Crisp concrete sidewalk & curb strips along Downtown & Shopping avenues
  const cityWalkChunk = registerChunk('city_curbs', -140, 100, 480, false);
  for (const ax of [-140, -220]) {
    for (const side of [-1, 1]) {
      for (const [z0, z1] of swSpans) {
        if (ax === -220 && z1 < -180) continue;
        const cz = (Math.max(ax === -220 ? -171 : -420, z0) + z1) * 0.5;
        const len = z1 - Math.max(ax === -220 ? -171 : -420, z0);
        if (len < 6) continue;
        const strip = MeshBuilder.CreateBox(`city_sw_${ax}_${side}_${z0}`, { width: 4.5, height: 0.16, depth: len }, scene);
        strip.position.set(ax + side * 10.25, 0.07, cz);
        strip.parent = cityWalkChunk;
        strip.receiveShadows = true;
        strip.material = sidewalkMat;
      }
    }
  }
  for (const az of [0, 220]) {
    for (const side of [-1, 1]) {
      const strip = MeshBuilder.CreateBox(`shop_sw_${az}_${side}`, { width: 120, height: 0.16, depth: 4.2 }, scene);
      strip.position.set(-76, 0.07, az + side * 10.1);
      strip.parent = cityWalkChunk;
      strip.receiveShadows = true;
      strip.material = sidewalkMat;
    }
  }

  // ---------------- 5. Animated Traffic Signals at Major Intersections ----------------
  const makeSignalMat = (color: Color3) => {
    const m = new PBRMaterial('sig_lens', scene);
    m.albedoColor = color;
    m.emissiveColor = color;
    m.emissiveIntensity = 0.2;
    m.unlit = true;
    return m;
  };
  const sigChunk = registerChunk('traffic_signals', -70, 20, 420, false);
  for (const [si, intr] of INTERSECTION_LIGHTS.entries()) {
    const rMat = makeSignalMat(new Color3(1, 0.1, 0.1));
    const yMat = makeSignalMat(new Color3(1, 0.78, 0.08));
    const gMat = makeSignalMat(new Color3(0.1, 1, 0.35));
    signalLenses.push({ r: rMat, y: yMat, g: gMat, phase: si * 1.4 });

    // Place masts cleanly on sidewalk corners clear of bridge mouths (offset Z ±11.5)
    for (const corner of [
      [-10.8, 11.5],
      [10.8, -11.5],
    ]) {
      const mast = MeshBuilder.CreateCylinder(`sig_mast_${si}_${corner[0]}`, { diameter: 0.28, height: 6.4, tessellation: 8 }, scene);
      mast.position.set(intr.x + corner[0], 3.2, intr.z + corner[1]);
      mast.parent = sigChunk;
      mast.material = darkTrimMat;

      const arm = MeshBuilder.CreateBox(`sig_arm_${si}_${corner[0]}`, { width: 6.2, height: 0.22, depth: 0.22 }, scene);
      arm.position.set(intr.x + corner[0] - Math.sign(corner[0]) * 2.9, 6.1, intr.z + corner[1]);
      arm.parent = sigChunk;
      arm.material = darkTrimMat;

      const box = MeshBuilder.CreateBox(`sig_box_${si}_${corner[0]}`, { width: 0.48, height: 1.4, depth: 0.42 }, scene);
      box.position.set(intr.x + corner[0] - Math.sign(corner[0]) * 5.2, 5.75, intr.z + corner[1]);
      box.parent = sigChunk;
      box.material = darkTrimMat;

      // Double-sided lenses visible from both north and south approaches
      for (const zFace of [-0.21, 0.21]) {
        for (const [ly, lmat] of [
          [6.18, rMat],
          [5.75, yMat],
          [5.32, gMat],
        ] as [number, PBRMaterial][]) {
          const lens = MeshBuilder.CreateSphere(`sig_l_${si}_${corner[0]}_${zFace}_${ly}`, { diameter: 0.24, segments: 6 }, scene);
          lens.position.set(intr.x + corner[0] - Math.sign(corner[0]) * 5.2, ly, intr.z + corner[1] + zFace);
          lens.parent = sigChunk;
          lens.material = lmat;
        }
      }
    }
  }

  // Shared zero-texture-cost architectural PBR materials for AAA Miami silhouettes
  const whiteConcreteMat = new PBRMaterial('arch_white_conc', scene);
  whiteConcreteMat.albedoColor = new Color3(0.76, 0.77, 0.76);
  whiteConcreteMat.roughness = 0.52;
  whiteConcreteMat.metallic = 0.06;

  const pastelCoralMat = new PBRMaterial('arch_artdeco_coral', scene);
  pastelCoralMat.albedoColor = new Color3(0.84, 0.58, 0.62);
  pastelCoralMat.roughness = 0.62;
  pastelCoralMat.metallic = 0.02;

  const pastelMintMat = new PBRMaterial('arch_artdeco_mint', scene);
  pastelMintMat.albedoColor = new Color3(0.70, 0.91, 0.87);
  pastelMintMat.roughness = 0.62;
  pastelMintMat.metallic = 0.02;

  const pastelIvoryMat = new PBRMaterial('arch_artdeco_ivory', scene);
  pastelIvoryMat.albedoColor = new Color3(0.96, 0.93, 0.88);
  pastelIvoryMat.roughness = 0.58;
  pastelIvoryMat.metallic = 0.02;

  const balconyGlassMat = new PBRMaterial('arch_balc_glass', scene);
  balconyGlassMat.albedoColor = new Color3(0.18, 0.42, 0.58);
  balconyGlassMat.metallic = 0.65;
  balconyGlassMat.roughness = 0.08;
  balconyGlassMat.alpha = 0.58;
  balconyGlassMat.transparencyMode = PBRMaterial.PBRMATERIAL_ALPHABLEND;
  balconyGlassMat.environmentIntensity = 1.8;

  const beaconRedMat = new PBRMaterial('arch_beacon_red', scene);
  beaconRedMat.albedoColor = new Color3(1, 0.1, 0.1);
  beaconRedMat.emissiveColor = new Color3(1, 0.08, 0.08);
  beaconRedMat.emissiveIntensity = 3.2;
  beaconRedMat.unlit = true;

  type ArchStyle = 'condo-balcony' | 'stepped-glass' | 'ribbed-spire' | 'art-deco-hotel' | 'twin-fin';

  // ---------------- 6. District Builders (AAA Miami Multi-Part Architecture!) ----------------
  const addTower = (
    parent: TransformNode,
    id: string,
    x: number,
    z: number,
    w: number,
    d: number,
    h: number,
    facadeIdx: number,
    neonHex: string,
    opts?: {
      signText?: string;
      signSub?: string;
      artDeco?: boolean;
      archStyle?: ArchStyle;
      addCollider?: boolean;
      includeMirror?: boolean;
    }
  ) => {
    const tRoot = new TransformNode(`tower_${id}`, scene);
    tRoot.parent = parent;
    tRoot.position.set(x, 0, z);

    const style: ArchStyle =
      opts?.archStyle ??
      (opts?.artDeco
        ? 'art-deco-hotel'
        : (['condo-balcony', 'stepped-glass', 'ribbed-spire', 'twin-fin'][facadeIdx % 4] as ArchStyle));

    const pastelChoices = [pastelCoralMat, pastelMintMat, pastelIvoryMat];
    const trimMat =
      style === 'art-deco-hotel'
        ? pastelChoices[facadeIdx % pastelChoices.length]
        : style === 'ribbed-spire' || style === 'condo-balcony'
        ? whiteConcreteMat
        : darkTrimMat;

    // 1. Stepped Podium + Ground Contact-AO Shadow Skirt + Recessed Illuminated Lobby + Colonnade Pillars + Entrance Marquee
    if (!isMobile) {
      const aoSkirt = MeshBuilder.CreateGround(`ao_${id}`, { width: w + 8.5, height: d + 8.5 }, scene);
      aoSkirt.position.y = 0.035;
      aoSkirt.parent = tRoot;
      aoSkirt.material = buildingAoMat;
      aoSkirt.isPickable = false;
    }
    const podiumH = style === 'art-deco-hotel' ? 6.2 : 9.2;
    const podium = MeshBuilder.CreateBox(`podium_${id}`, { width: w, height: podiumH, depth: d }, scene);
    podium.position.y = podiumH / 2;
    podium.parent = tRoot;
    podium.material = trimMat;
    podium.receiveShadows = true;
    if (opts?.includeMirror) mirrorIncludeMeshes.push(podium);

    const lobby = MeshBuilder.CreateBox(`lobby_${id}`, { width: w + 0.14, height: Math.min(5.6, podiumH - 1.2), depth: d - 3.2 }, scene);
    lobby.position.y = Math.min(5.6, podiumH - 1.2) * 0.5 + 0.1;
    lobby.parent = tRoot;
    lobby.material = lobbyGlassMat;

    // Entrance colonnade pillars facing main avenue (+X)
    const pCount = Math.max(2, Math.floor(d / 6.5));
    for (let pi = 0; pi < pCount; pi++) {
      const pz = -d * 0.4 + (pi / Math.max(1, pCount - 1)) * d * 0.8;
      const col = MeshBuilder.CreateBox(`col_${id}_${pi}`, { width: 0.65, height: podiumH - 0.5, depth: 0.65 }, scene);
      col.position.set(w / 2 + 0.35, (podiumH - 0.5) / 2, pz);
      col.parent = tRoot;
      col.material = style === 'art-deco-hotel' ? whiteConcreteMat : trimMat;
    }

    const nMat = makeNeonMat(`neon_${id}`, neonHex, style === 'art-deco-hotel' ? 1.55 : 1.05);

    const awning = MeshBuilder.CreateBox(`awning_${id}`, { width: 3.4, height: 0.42, depth: d - 2.0 }, scene);
    awning.position.set(w / 2 + 1.45, Math.min(5.8, podiumH - 0.4), 0);
    awning.parent = tRoot;
    awning.material = style === 'art-deco-hotel' ? whiteConcreteMat : darkTrimMat;

    // Glowing marquee trim edge under canopy (Ocean Drive signature from image_5!)
    const awningLed = MeshBuilder.CreateBox(`awn_led_${id}`, { width: 0.18, height: 0.22, depth: d - 1.9 }, scene);
    awningLed.position.set(w / 2 + 3.12, Math.min(5.8, podiumH - 0.4), 0);
    awningLed.parent = tRoot;
    awningLed.material = nMat;
    if (opts?.includeMirror) mirrorIncludeMeshes.push(awningLed);

    // Cached UV-bucketed ambientCG facade
    const fIdx = facadeIdx % facadeMats.length;
    const rawU = Math.max(1, Math.round(d / 12));
    const rawV = Math.max(2, Math.round(h / 18));
    const uRep = rawU <= 3 ? rawU : Math.round(rawU / 2) * 2;
    const vRep = rawV <= 5 ? rawV : Math.round(rawV / 3) * 3;
    const fKey = `${fIdx}_${uRep}_${vRep}`;
    let baseMat = facadeMatCache.get(fKey);
    if (!baseMat) {
      baseMat = facadeMats[fIdx].clone(`fac_${fKey}`);
      for (const texProp of ['albedoTexture', 'bumpTexture', 'metallicTexture', 'emissiveTexture'] as const) {
        const orig = baseMat[texProp];
        if (orig instanceof Texture) {
          const c = orig.clone();
          c.uScale = uRep;
          c.vScale = vRep;
          baseMat[texProp] = c;
        }
      }
      facadeMatCache.set(fKey, baseMat);
      facadeMaterials.push(baseMat);
    }

    const shaftH = Math.max(6, h - podiumH);
    const shaftW = w * (style === 'art-deco-hotel' ? 0.94 : 0.84);
    const shaftD = d * (style === 'art-deco-hotel' ? 0.94 : 0.86);

    if (style === 'twin-fin') {
      // Modern twin-blade waterfront tower linked by skybridge (image_2 & image_4)
      for (const s of [-1, 1]) {
        const blade = MeshBuilder.CreateBox(`blade_${id}_${s}`, { width: shaftW * 0.44, height: shaftH, depth: shaftD * 0.92 }, scene);
        blade.position.set(s * shaftW * 0.27, podiumH + shaftH / 2, 0);
        blade.parent = tRoot;
        blade.material = baseMat;
        if (opts?.includeMirror) {
          shadowGen.addShadowCaster(blade);
          mirrorIncludeMeshes.push(blade);
        }
      }
      const skyBridge = MeshBuilder.CreateBox(`skybr_${id}`, { width: shaftW * 0.22, height: 6.5, depth: shaftD * 0.56 }, scene);
      skyBridge.position.set(0, podiumH + shaftH * 0.62, 0);
      skyBridge.parent = tRoot;
      skyBridge.material = balconyGlassMat;
      const bridgeLed = MeshBuilder.CreateBox(`skybr_led_${id}`, { width: shaftW * 0.24, height: 0.65, depth: shaftD * 0.58 }, scene);
      bridgeLed.position.set(0, podiumH + shaftH * 0.62 + 3.4, 0);
      bridgeLed.parent = tRoot;
      bridgeLed.material = nMat;
    } else {
      const shaft = MeshBuilder.CreateBox(`shaft_${id}`, { width: shaftW, height: shaftH, depth: shaftD }, scene);
      shaft.position.y = podiumH + shaftH / 2;
      shaft.parent = tRoot;
      shaft.material = style === 'art-deco-hotel' ? trimMat : baseMat;
      if (opts?.includeMirror) {
        shadowGen.addShadowCaster(shaft);
        mirrorIncludeMeshes.push(shaft);
      }

      // Overlay crisp illuminated window strip on Art Deco pastel hotels (image_5)
      if (style === 'art-deco-hotel') {
        const winCore = MeshBuilder.CreateBox(`ad_win_${id}`, { width: shaftW + 0.14, height: shaftH * 0.82, depth: shaftD + 0.14 }, scene);
        winCore.position.y = podiumH + shaftH * 0.5;
        winCore.parent = tRoot;
        winCore.material = baseMat;
        // Horizontal Art Deco eyebrow ledges
        const bands = Math.max(2, Math.floor(shaftH / 6.5));
        for (let bi = 1; bi <= bands; bi++) {
          const by = podiumH + (bi / bands) * shaftH * 0.92;
          const ledge = MeshBuilder.CreateBox(`ad_l_${id}_${bi}`, { width: shaftW + 0.9, height: 0.36, depth: shaftD + 0.9 }, scene);
          ledge.position.y = by;
          ledge.parent = tRoot;
          ledge.material = whiteConcreteMat;
        }
      }
    }

    // 2. Signature Architectural Mid-Detail (Wraparound Balconies / Ribs / Vertical Light Blades)
    if (style === 'condo-balcony' && !isMobile) {
      const floorStep = shaftH > 90 ? 11.5 : 8.5;
      const levels = Math.min(10, Math.floor(shaftH / floorStep));
      for (let li = 1; li <= levels; li++) {
        const ly = podiumH + (li / (levels + 0.5)) * shaftH;
        const slab = MeshBuilder.CreateBox(`balc_${id}_${li}`, { width: shaftW + 2.3, height: 0.52, depth: shaftD + 2.3 }, scene);
        slab.position.y = ly;
        slab.parent = tRoot;
        slab.material = whiteConcreteMat;
        // Tinted wraparound balcony glass parapet on hero beachfront towers
        if (opts?.includeMirror && li % 2 === 0) {
          const rail = MeshBuilder.CreateBox(`brail_${id}_${li}`, { width: shaftW + 2.25, height: 1.15, depth: shaftD + 2.25 }, scene);
          rail.position.y = ly + 0.78;
          rail.parent = tRoot;
          rail.material = balconyGlassMat;
        }
      }
    } else if (style === 'ribbed-spire') {
      // Sculpted Miami Biscayne concrete corner ribs (image_3)
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          const rib = MeshBuilder.CreateBox(`rib_${id}_${sx}_${sz}`, { width: 1.8, height: shaftH + 2.2, depth: 1.8 }, scene);
          rib.position.set(sx * (shaftW * 0.5), podiumH + shaftH * 0.5, sz * (shaftD * 0.5));
          rib.parent = tRoot;
          rib.material = whiteConcreteMat;
        }
      }
      // Mid-face vertical structural fins
      if (!isMobile) {
        for (const fz of [-0.22, 0.22]) {
          const fin = MeshBuilder.CreateBox(`vfin_${id}_${fz}`, { width: 0.85, height: shaftH, depth: 0.65 }, scene);
          fin.position.set(shaftW * 0.5 + 0.25, podiumH + shaftH * 0.5, fz * shaftD);
          fin.parent = tRoot;
          fin.material = whiteConcreteMat;
        }
      }
    } else if (style === 'stepped-glass') {
      // Sleek anodized bronze/champagne architectural corner fins (replaces chunky flat yellow strips!)
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          const fin = MeshBuilder.CreateBox(`vfin_sg_${id}_${sx}_${sz}`, { width: 0.72, height: shaftH * 0.98, depth: 0.72 }, scene);
          fin.position.set(sx * (shaftW * 0.5 + 0.08), podiumH + shaftH * 0.49, sz * (shaftD * 0.48));
          fin.parent = tRoot;
          fin.material = bronzeFinMat;
        }
      }
      // Subtle recessed glass sky-lobby deck mid-height with razor-thin architectural LED reveal
      const skyBand = MeshBuilder.CreateBox(`skyb_${id}`, { width: shaftW + 0.55, height: 2.8, depth: shaftD + 0.55 }, scene);
      skyBand.position.y = podiumH + shaftH * 0.56;
      skyBand.parent = tRoot;
      skyBand.material = balconyGlassMat;
      const skyLed = MeshBuilder.CreateBox(`skyl_${id}`, { width: shaftW + 0.72, height: 0.24, depth: shaftD + 0.72 }, scene);
      skyLed.position.y = podiumH + shaftH * 0.56 - 1.45;
      skyLed.parent = tRoot;
      skyLed.material = nMat;
    }

    // 3. Stepped Crown, Mechanical Penthouse, Rooftop Neon Cube & Aviation Spires
    if (style === 'art-deco-hotel') {
      // Ziggurat Art Deco parapet + glowing neon rooftop cube (image_5!)
      const z1 = MeshBuilder.CreateBox(`zig1_${id}`, { width: shaftW * 0.68, height: 3.4, depth: shaftD * 0.56 }, scene);
      z1.position.y = h + 1.7;
      z1.parent = tRoot;
      z1.material = trimMat;
      const zStrip = MeshBuilder.CreateBox(`zstrip_${id}`, { width: shaftW * 0.72, height: 0.52, depth: shaftD * 0.6 }, scene);
      zStrip.position.y = h + 3.2;
      zStrip.parent = tRoot;
      zStrip.material = nMat;
      const cube = MeshBuilder.CreateBox(`rcube_${id}`, { width: 4.2, height: 3.8, depth: 4.2 }, scene);
      cube.position.set(shaftW * 0.16, h + 5.2, 0);
      cube.parent = tRoot;
      cube.material = nMat;
    } else {
      const tier1H = style === 'stepped-glass' ? 11.0 : 7.5;
      const tier1 = MeshBuilder.CreateBox(`crown_${id}`, { width: w * 0.64, height: tier1H, depth: d * 0.66 }, scene);
      tier1.position.y = h + tier1H / 2;
      tier1.parent = tRoot;
      tier1.material = trimMat;
      if (opts?.includeMirror) mirrorIncludeMeshes.push(tier1);

      const strip = MeshBuilder.CreateBox(`nstrip_${id}`, { width: w * 0.66, height: 0.78, depth: d * 0.68 }, scene);
      strip.position.y = h + tier1H - 0.45;
      strip.parent = tRoot;
      strip.material = nMat;
      if (opts?.includeMirror) mirrorIncludeMeshes.push(strip);

      // Upper mechanical penthouse tier + HVAC units
      const tier2H = 5.4;
      const tier2 = MeshBuilder.CreateBox(`pent_${id}`, { width: w * 0.36, height: tier2H, depth: d * 0.38 }, scene);
      tier2.position.y = h + tier1H + tier2H / 2;
      tier2.parent = tRoot;
      tier2.material = darkTrimMat;

      if (!isMobile) {
        // Rooftop HVAC chiller pods flanking mechanical penthouse
        for (const hx of [-1, 1]) {
          const hvac = MeshBuilder.CreateBox(`hvac_${id}_${hx}`, { width: 2.8, height: 1.9, depth: 3.4 }, scene);
          hvac.position.set(hx * (w * 0.24), h + tier1H + 0.95, d * 0.12);
          hvac.parent = tRoot;
          hvac.material = whiteConcreteMat;
        }
        // Rooftop helipad disc with glowing amber perimeter on supertall towers
        if (h >= 100) {
          const pad = MeshBuilder.CreateCylinder(`hpad_${id}`, { diameter: Math.min(w, d) * 0.34, height: 0.45, tessellation: 18 }, scene);
          pad.position.set(0, h + tier1H + 0.25, -d * 0.18);
          pad.parent = tRoot;
          pad.material = darkTrimMat;
          const hRing = MeshBuilder.CreateTorus(`hring_${id}`, { diameter: Math.min(w, d) * 0.31, thickness: 0.26, tessellation: 18 }, scene);
          hRing.position.set(0, h + tier1H + 0.52, -d * 0.18);
          hRing.parent = tRoot;
          hRing.material = beaconRedMat;
        }
      }

      if (style === 'ribbed-spire' || h >= 100) {
        const spireH = h >= 130 ? 28 : 16;
        const spire = MeshBuilder.CreateCylinder(`spire_${id}`, { diameterTop: 0.18, diameterBottom: 0.85, height: spireH, tessellation: 6 }, scene);
        spire.position.y = h + tier1H + tier2H + spireH / 2;
        spire.parent = tRoot;
        spire.material = whiteConcreteMat;
        const beacon = MeshBuilder.CreateSphere(`bcn_${id}`, { diameter: 1.0, segments: 6 }, scene);
        beacon.position.y = h + tier1H + tier2H + spireH + 0.3;
        beacon.parent = tRoot;
        beacon.material = beaconRedMat;
      }
    }

    // Crisp horizontal podium cornice + sky-terrace planters + warm architectural uplight sconces (desktop!)
    if (!isMobile) {
      const cornice = MeshBuilder.CreateBox(`cornice_${id}`, { width: w + 1.15, height: 0.62, depth: d + 1.15 }, scene);
      cornice.position.y = podiumH + 0.12;
      cornice.parent = tRoot;
      cornice.material = whiteConcreteMat;

      // Lush rooftop podium terrace planters along avenue side
      for (const pz of [-0.3, 0.3]) {
        const planter = MeshBuilder.CreateBox(`plt_${id}_${pz}`, { width: 1.6, height: 0.72, depth: 4.4 }, scene);
        planter.position.set(w * 0.46, podiumH + 0.78, pz * d);
        planter.parent = tRoot;
        planter.material = darkTrimMat;
        const hedge = MeshBuilder.CreateBox(`hdg_${id}_${pz}`, { width: 1.25, height: 0.85, depth: 4.0 }, scene);
        hedge.position.set(w * 0.46, podiumH + 1.38, pz * d);
        hedge.parent = tRoot;
        hedge.material = grassMat;
      }

      // Warm exterior facade sconce uplight bars along colonnade facing main road (+X)
      for (const sz of [-0.35, 0.35]) {
        const bar = MeshBuilder.CreateBox(`scb_${id}_${sz}`, { width: 0.22, height: 2.2, depth: 0.22 }, scene);
        bar.position.set(w / 2 + 0.72, 3.4, sz * d);
        bar.parent = tRoot;
        bar.material = warmSconceSharedMat;
      }
    }

    if (opts?.signText) {
      const sTex = createNeonSignTexture(scene, opts.signText, opts.signSub || '', neonHex);
      const sMat = new PBRMaterial(`sign_${id}`, scene);
      sMat.albedoTexture = sTex;
      sMat.emissiveTexture = sTex;
      sMat.emissiveColor = Color3.White();
      sMat.emissiveIntensity = 0.78;
      sMat.unlit = true;
      neonMaterials.push({ mat: sMat, baseColor: Color3.White(), mult: 1.0 });

      const signBoard = MeshBuilder.CreateBox(`sboard_${id}`, { width: 0.65, height: 3.6, depth: Math.min(11, d * 0.48) }, scene);
      signBoard.position.set(w / 2 + 0.48, podiumH + 1.4, 0);
      signBoard.parent = tRoot;
      signBoard.material = sMat;
      if (opts?.includeMirror) mirrorIncludeMeshes.push(signBoard);
    }

    if (opts?.addCollider !== false) {
      colliders.push({ minX: x - w * 0.5, maxX: x + w * 0.5, minZ: z - d * 0.5, maxZ: z + d * 0.5, label: id });
    }
  };

  // --- DISTRICT: Luxury Skyscraper District (Hero Phase 1 Strip) ---
  onProgress?.('Building Luxury Skyscraper & Downtown Districts...');
  const skyChunk = registerChunk('skyscrapers', -60, -10, 420, false);
  const heroTowers: Array<{
    x: number; z: number; w: number; d: number; h: number; fi: number; ne: string;
    s?: string; sub?: string; ad?: boolean; archStyle?: ArchStyle;
  }> = [
    { x: -33, z: -135, w: 26, d: 28, h: 72, fi: 0, ne: '#00f0ff', s: 'AZURE', sub: 'BAY RESIDENCES', archStyle: 'condo-balcony' },
    { x: -32, z: -90, w: 24, d: 24, h: 42, fi: 2, ne: '#ff2f92', s: 'MIRAGE', sub: 'OCEAN DECO HOTEL', ad: true, archStyle: 'art-deco-hotel' },
    { x: -34, z: -52, w: 28, d: 26, h: 88, fi: 4, ne: '#ff9d2e', s: 'SOLARIS', sub: 'OCEAN GRAND', archStyle: 'stepped-glass' },
    { x: -33, z: -22, w: 24, d: 22, h: 102, fi: 1, ne: '#00f0ff', s: 'VICE COAST', sub: 'TOWER ONE', archStyle: 'ribbed-spire' },
    { x: -33, z: 32, w: 24, d: 24, h: 48, fi: 3, ne: '#ff3b7f', s: 'PALM ROYALE', sub: 'CASINO & SPA', ad: true, archStyle: 'art-deco-hotel' },
    { x: -35, z: 72, w: 28, d: 28, h: 122, fi: 2, ne: '#a855f7', s: 'APEX', sub: 'BILLIONAIRE CLUB', archStyle: 'twin-fin' },
    { x: -33, z: 114, w: 26, d: 26, h: 78, fi: 0, ne: '#00ffd5', s: 'CORAL', sub: 'SUITES & MARINA', archStyle: 'condo-balcony' },
    { x: -34, z: 158, w: 28, d: 28, h: 92, fi: 4, ne: '#ff6f2e', s: 'STARLIGHT', sub: 'PENTHOUSES', ad: true, archStyle: 'stepped-glass' },
    // Second row high-rises between Oceanfront & Biscayne
    { x: -96, z: -120, w: 32, d: 30, h: 114, fi: 3, ne: '#00d8ff', archStyle: 'ribbed-spire' },
    { x: -96, z: -60, w: 34, d: 30, h: 142, fi: 2, ne: '#ff2f92', archStyle: 'stepped-glass' },
    { x: -96, z: 54, w: 34, d: 32, h: 154, fi: 1, ne: '#f59e0b', archStyle: 'twin-fin' },
    { x: -96, z: 120, w: 32, d: 30, h: 126, fi: 4, ne: '#00f0ff', archStyle: 'condo-balcony' },
  ];
  for (const [i, t] of heroTowers.entries()) {
    addTower(skyChunk, `hero_${i}`, t.x, t.z, t.w, t.d, t.h, t.fi, t.ne, {
      signText: t.s,
      signSub: t.sub,
      artDeco: t.ad,
      archStyle: t.archStyle,
      includeMirror: i < 8,
    });
  }

  // Elevated Miami Metromover-style Transit Viaduct running along x = -62 (image_2.png!)
  const metroChunk = registerChunk('metromover', -62, 0, 480, false);
  const mDeck = MeshBuilder.CreateBox('metro_deck', { width: 6.2, height: 1.4, depth: 340 }, scene);
  mDeck.position.set(-62, 11.2, 10);
  mDeck.parent = metroChunk;
  mDeck.material = whiteConcreteMat;
  for (const mSide of [-3.18, 3.18]) {
    const mLed = MeshBuilder.CreateBox(`metro_led_${mSide}`, { width: 0.24, height: 0.36, depth: 340 }, scene);
    mLed.position.set(-62 + mSide, 11.4, 10);
    mLed.parent = metroChunk;
    mLed.material = neonTunnelCyan;
  }
  for (let mz = -150; mz <= 170; mz += 32) {
    if (Math.abs(mz) < 12) continue;
    const pier = MeshBuilder.CreateCylinder(`metro_pier_${mz}`, { diameter: 2.1, height: 11.0, tessellation: 8 }, scene);
    pier.position.set(-62, 5.5, mz);
    pier.parent = metroChunk;
    pier.material = whiteConcreteMat;
  }

  // --- DISTRICT: Downtown Business District ---
  const dtChunk = registerChunk('downtown', -180, 40, 420, false);
  const dtTowers: Array<{
    x: number; z: number; w: number; d: number; h: number; fi: number; ne: string;
    s?: string; sub?: string; archStyle?: ArchStyle;
  }> = [
    { x: -180, z: -120, w: 28, d: 28, h: 128, fi: 1, ne: '#38bdf8', archStyle: 'condo-balcony' },
    { x: -180, z: -55, w: 30, d: 26, h: 146, fi: 2, ne: '#f59e0b', archStyle: 'stepped-glass' },
    { x: -180, z: 52, w: 28, d: 28, h: 162, fi: 3, ne: '#00f0ff', s: 'VICE FIN.', sub: 'PLAZA TOWER', archStyle: 'ribbed-spire' },
    { x: -180, z: 118, w: 30, d: 28, h: 114, fi: 0, ne: '#60a5fa', archStyle: 'twin-fin' },
    { x: -268, z: -90, w: 32, d: 32, h: 98, fi: 4, ne: '#a855f7', archStyle: 'condo-balcony' },
    { x: -268, z: -15, w: 30, d: 30, h: 134, fi: 1, ne: '#00ffd5', archStyle: 'ribbed-spire' },
    { x: -268, z: 65, w: 32, d: 30, h: 124, fi: 2, ne: '#ff3b7f', archStyle: 'stepped-glass' },
    { x: -268, z: 155, w: 32, d: 28, h: 86, fi: 3, ne: '#f59e0b', archStyle: 'twin-fin' },
  ];
  for (const [i, t] of dtTowers.entries()) {
    addTower(dtChunk, `dt_${i}`, t.x, t.z, t.w, t.d, t.h, t.fi, t.ne, { signText: t.s, signSub: t.sub, archStyle: t.archStyle });
  }

  // Horizon Construction Cranes (signature Miami skyline detail from image_4.png!)
  if (!isMobile) {
    for (const [ci, cx, cz, ch] of [[0, -252, -140, 128], [1, -110, 168, 118]]) {
      const mast = MeshBuilder.CreateBox(`crane_m_${ci}`, { width: 2.2, height: ch, depth: 2.2 }, scene);
      mast.position.set(cx, ch / 2, cz);
      mast.parent = dtChunk;
      mast.material = beaconRedMat;
      const jib = MeshBuilder.CreateBox(`crane_j_${ci}`, { width: 42, height: 1.6, depth: 1.6 }, scene);
      jib.position.set(cx + 12, ch + 0.8, cz);
      jib.rotation.y = ci * 0.8;
      jib.parent = dtChunk;
      jib.material = whiteConcreteMat;
    }
  }

  // --- DISTRICT: Miracle Mile Shopping District ---
  const shopChunk = registerChunk('shopping', -110, 290, 380, false);
  const boutiques = [
    { x: -34, z: 268, w: 24, d: 22, h: 18, ne: '#f472b6', s: 'VOGUE BAY', sub: 'DESIGNER ROW' },
    { x: -34, z: 325, w: 24, d: 22, h: 20, ne: '#00f0ff', s: 'LUXE MALL', sub: 'GRAND ARCADE' },
    { x: -34, z: 382, w: 24, d: 22, h: 16, ne: '#f59e0b', s: 'AURELIA', sub: 'WATCHES & GOLD' },
    { x: -96, z: 270, w: 30, d: 24, h: 22, ne: '#a855f7', s: 'VERSA', sub: 'BOUTIQUE' },
    { x: -96, z: 335, w: 30, d: 26, h: 24, ne: '#22d3ee', s: 'PALM MALL', sub: 'OPEN AIR PLAZA' },
    { x: -180, z: 272, w: 28, d: 24, h: 26, ne: '#ff6f2e', s: 'MIRACLE', sub: 'GALLERIA' },
    { x: -180, z: 345, w: 28, d: 26, h: 28, ne: '#ff2f92', s: 'ATELIER', sub: 'NIGHT MARKET' },
  ];
  for (const [i, b] of boutiques.entries()) {
    addTower(shopChunk, `shop_${i}`, b.x, b.z, b.w, b.d, b.h, i % 5, b.ne, { signText: b.s, signSub: b.sub, artDeco: true, archStyle: 'art-deco-hotel' });
  }

  // --- DISTRICT: Marina & Yacht Harbour (Starlight Marina) ---
  onProgress?.('Building Starlight Marina & luxury yachts...');
  const marinaChunk = registerChunk('marina', 235, 95, 360, false);
  const hullWhite = new PBRMaterial('yacht_hull_white', scene);
  hullWhite.albedoColor = new Color3(0.95, 0.96, 0.98);
  hullWhite.roughness = 0.14;
  hullWhite.metallic = 0.1;
  hullWhite.clearCoat.isEnabled = true;

  const yachtGlass = new PBRMaterial('yacht_glass', scene);
  yachtGlass.albedoColor = new Color3(0.05, 0.09, 0.14);
  yachtGlass.roughness = 0.05;
  yachtGlass.metallic = 0.4;
  yachtGlass.emissiveColor = new Color3(1.0, 0.86, 0.62);
  yachtGlass.emissiveIntensity = 0.25;

  // Harbormaster Clubhouse (architectural glazing, dark overhang roof, teak terrace & glowing cyan trim)
  const club = MeshBuilder.CreateBox('marina_clubhouse', { width: 22, height: 10.5, depth: 36 }, scene);
  club.position.set(228, 5.25, 45);
  club.parent = marinaChunk;
  club.material = whiteStuccoMat;
  const clubGlassLow = MeshBuilder.CreateBox('marina_club_glass_low', { width: 22.4, height: 4.0, depth: 36.4 }, scene);
  clubGlassLow.position.set(228, 2.5, 45);
  clubGlassLow.parent = marinaChunk;
  clubGlassLow.material = lobbyGlassMat;
  const clubGlassHi = MeshBuilder.CreateBox('marina_club_glass_hi', { width: 22.3, height: 3.2, depth: 36.3 }, scene);
  clubGlassHi.position.set(228, 7.6, 45);
  clubGlassHi.parent = marinaChunk;
  clubGlassHi.material = lobbyGlassMat;
  const clubRoof = MeshBuilder.CreateBox('marina_club_roof', { width: 25, height: 0.75, depth: 39 }, scene);
  clubRoof.position.set(228, 10.85, 45);
  clubRoof.parent = marinaChunk;
  clubRoof.material = darkTrimMat;
  const clubAccent = MeshBuilder.CreateBox('marina_club_accent', { width: 25.1, height: 0.28, depth: 39.1 }, scene);
  clubAccent.position.set(228, 10.35, 45);
  clubAccent.parent = marinaChunk;
  clubAccent.material = makeNeonMat('neon_marina_club', '#2dd4bf', 1.0);
  const hullNavy = new PBRMaterial('yacht_hull_navy', scene);
  hullNavy.albedoColor = new Color3(0.06, 0.14, 0.25);
  hullNavy.roughness = 0.18;
  hullNavy.metallic = 0.22;
  const navRed = makeNeonMat('nav_red', '#ef4444', 1.4);
  const navGreen = makeNeonMat('nav_green', '#22c55e', 1.4);
  const poolGlowMat = makeNeonMat('pool_cove_glow', '#22d3ee', 0.85);
  const warmSoffitMat = makeNeonMat('marina_warm_soffit', '#ffd59c', 0.65);
  const archGlassMat = new PBRMaterial('arch_clear_glass', scene);
  archGlassMat.albedoColor = new Color3(0.08, 0.22, 0.32);
  archGlassMat.roughness = 0.06;
  archGlassMat.metallic = 0.72;
  archGlassMat.alpha = 0.82;
  archGlassMat.clearCoat.isEnabled = true;
  archGlassMat.clearCoat.intensity = 1.0;
  archGlassMat.clearCoat.roughness = 0.04;
  archGlassMat.emissiveColor = new Color3(0.08, 0.16, 0.22);
  archGlassMat.emissiveIntensity = 0.22;

  const clubDeck = MeshBuilder.CreateBox('marina_club_deck', { width: 14, height: 0.24, depth: 42 }, scene);
  clubDeck.position.set(245, 0.08, 45);
  clubDeck.parent = marinaChunk;
  clubDeck.material = deckMat;
  // Architectural terrace columns, pergola louvers, glass balcony rail & rooftop VIP canopy
  if (!isMobile) {
    for (const cz of [27, 36, 45, 54, 63]) {
      const colP = MeshBuilder.CreateCylinder(`club_col_${cz}`, { diameter: 0.65, height: 10.6, tessellation: 10 }, scene);
      colP.position.set(250.5, 5.3, cz);
      colP.parent = marinaChunk;
      colP.material = bronzeFinMat;
    }
    for (let lz = 26; lz <= 64; lz += 3.0) {
      const louver = MeshBuilder.CreateBox(`club_louver_${lz}`, { width: 13.5, height: 0.22, depth: 0.36 }, scene);
      louver.position.set(245.5, 10.95, lz);
      louver.parent = marinaChunk;
      louver.material = bronzeFinMat;
    }
    const soffit = MeshBuilder.CreateBox('club_soffit_glow', { width: 10, height: 0.12, depth: 36 }, scene);
    soffit.position.set(244.5, 10.22, 45);
    soffit.parent = marinaChunk;
    soffit.material = warmSoffitMat;
    const vipCanopy = MeshBuilder.CreateBox('club_vip_canopy', { width: 14, height: 0.45, depth: 22 }, scene);
    vipCanopy.position.set(227, 14.3, 45);
    vipCanopy.parent = marinaChunk;
    vipCanopy.material = darkTrimMat;
    for (const cz of [35, 55]) {
      for (const cx of [221, 233]) {
        const vp = MeshBuilder.CreateBox(`club_vip_post_${cx}_${cz}`, { width: 0.38, height: 3.3, depth: 0.38 }, scene);
        vp.position.set(cx, 12.65, cz);
        vp.parent = marinaChunk;
        vp.material = bronzeFinMat;
      }
    }
    const railEast = MeshBuilder.CreateBox('club_balc_glass', { width: 0.14, height: 1.15, depth: 41.5 }, scene);
    railEast.position.set(251.8, 0.72, 45);
    railEast.parent = marinaChunk;
    railEast.material = archGlassMat;
  }
  colliders.push({ minX: 217, maxX: 239, minZ: 27, maxZ: 63, label: 'marina_club' });
  const clubSign = createNeonSignTexture(scene, 'STARLIGHT', 'MARINA & YACHT CLUB', '#2dd4bf');
  const clubSignMat = new PBRMaterial('marina_sign_mat', scene);
  clubSignMat.albedoTexture = clubSign;
  clubSignMat.emissiveTexture = clubSign;
  clubSignMat.emissiveColor = Color3.White();
  clubSignMat.emissiveIntensity = 0.8;
  clubSignMat.unlit = true;
  neonMaterials.push({ mat: clubSignMat, baseColor: Color3.White(), mult: 0.9 });
  const clubBoard = MeshBuilder.CreateBox('club_board', { width: 0.6, height: 3.2, depth: 12 }, scene);
  clubBoard.position.set(216.7, 9.2, 45);
  clubBoard.parent = marinaChunk;
  clubBoard.material = clubSignMat;

  // 4 Wooden Piers extending out over turquoise bay + Pilings + Bollards + 8 Detailed Multi-Deck Superyachts!
  for (let i = 0; i < 4; i++) {
    const pz = 20 + i * 52;
    const pier = MeshBuilder.CreateBox(`marina_pier_${i}`, { width: 42, height: 0.6, depth: 4.5 }, scene);
    pier.position.set(316, 0.45, pz);
    pier.parent = marinaChunk;
    pier.material = deckMat;
    pier.receiveShadows = true;

    for (const pxOff of [-16, -4, 8, 20]) {
      for (const pSide of [-1.8, 1.8]) {
        const piling = MeshBuilder.CreateCylinder(`pier_pile_${i}_${pxOff}_${pSide}`, { diameter: 0.45, height: 3.2, tessellation: 8 }, scene);
        piling.position.set(316 + pxOff, -0.35, pz + pSide);
        piling.parent = marinaChunk;
        piling.material = darkTrimMat;
        if (!isMobile && pxOff >= -4) {
          const capGlow = MeshBuilder.CreateCylinder(`pier_cap_${i}_${pxOff}_${pSide}`, { diameter: 0.24, height: 0.28, tessellation: 8 }, scene);
          capGlow.position.set(316 + pxOff, 1.38, pz + pSide);
          capGlow.parent = marinaChunk;
          capGlow.material = warmSoffitMat;
        }
      }
    }

    for (const side of [-1, 1]) {
      const yNode = new TransformNode(`yacht_${i}_${side}`, scene);
      yNode.parent = marinaChunk;
      yNode.position.set(318 + (side > 0 ? 5 : -3), 0.1, pz + side * 12.5);
      yNode.rotation.y = (i % 2 === 0 ? 0 : Math.PI) + side * 0.03;

      const hull = MeshBuilder.CreateBox(`yhull_${i}_${side}`, { width: 20, height: 2.3, depth: 6.4 }, scene);
      hull.position.set(-1.5, 0.8, 0);
      hull.parent = yNode;
      hull.material = hullWhite;

      // Navy waterline boot-stripe + stern teak swim platform
      const stripe = MeshBuilder.CreateBox(`ystripe_${i}_${side}`, { width: 20.1, height: 0.58, depth: 6.48 }, scene);
      stripe.position.set(-1.5, 0.05, 0);
      stripe.parent = yNode;
      stripe.material = hullNavy;

      const swimDeck = MeshBuilder.CreateBox(`yswim_${i}_${side}`, { width: 2.8, height: 0.22, depth: 5.8 }, scene);
      swimDeck.position.set(-12.4, 0.16, 0);
      swimDeck.parent = yNode;
      swimDeck.material = deckMat;

      // Tapered pointed yacht bow
      const bow = MeshBuilder.CreateCylinder(`ybow_${i}_${side}`, { diameterTop: 0.25, diameterBottom: 6.4, height: 8.2, tessellation: 4 }, scene);
      bow.rotation.set(0, Math.PI / 4, -Math.PI / 2);
      bow.scaling.set(0.36, 1.0, 1.0);
      bow.position.set(12.5, 0.9, 0);
      bow.parent = yNode;
      bow.material = hullWhite;

      const teakFore = MeshBuilder.CreateBox(`yteak_${i}_${side}`, { width: 17, height: 0.18, depth: 5.8 }, scene);
      teakFore.position.set(0, 1.98, 0);
      teakFore.parent = yNode;
      teakFore.material = deckMat;

      const deck1 = MeshBuilder.CreateBox(`ydeck1_${i}_${side}`, { width: 14, height: 2.0, depth: 4.8 }, scene);
      deck1.position.set(-2.0, 2.9, 0);
      deck1.parent = yNode;
      deck1.material = hullWhite;

      const win1 = MeshBuilder.CreateBox(`ywin_${i}_${side}`, { width: 11.4, height: 1.05, depth: 4.95 }, scene);
      win1.position.set(-1.8, 3.0, 0);
      win1.parent = yNode;
      win1.material = yachtGlass;

      const fly = MeshBuilder.CreateBox(`yfly_${i}_${side}`, { width: 8.5, height: 1.45, depth: 3.4 }, scene);
      fly.position.set(-2.8, 4.5, 0);
      fly.parent = yNode;
      fly.material = hullWhite;

      const flyVisor = MeshBuilder.CreateBox(`yflyv_${i}_${side}`, { width: 4.2, height: 0.72, depth: 3.54 }, scene);
      flyVisor.position.set(-1.1, 4.65, 0);
      flyVisor.parent = yNode;
      flyVisor.material = yachtGlass;

      const radarWing = MeshBuilder.CreateBox(`yradar_${i}_${side}`, { width: 0.9, height: 0.25, depth: 4.2 }, scene);
      radarWing.position.set(-2.2, 6.95, 0);
      radarWing.parent = yNode;
      radarWing.material = hullWhite;

      const mast = MeshBuilder.CreateCylinder(`ymast_${i}_${side}`, { diameterTop: 0.14, diameterBottom: 0.32, height: 5.5, tessellation: 8 }, scene);
      mast.position.set(-2.2, 7.6, 0);
      mast.parent = yNode;
      mast.material = steelMat;

      if (!isMobile) {
        const portL = MeshBuilder.CreateSphere(`yport_${i}_${side}`, { diameter: 0.28, segments: 6 }, scene);
        portL.position.set(-1.0, 5.25, -1.8);
        portL.parent = yNode;
        portL.material = navRed;
        const stbdL = MeshBuilder.CreateSphere(`ystbd_${i}_${side}`, { diameter: 0.28, segments: 6 }, scene);
        stbdL.position.set(-1.0, 5.25, 1.8);
        stbdL.parent = yNode;
        stbdL.material = navGreen;
        const bowRail = MeshBuilder.CreateBox(`yrail_${i}_${side}`, { width: 10, height: 0.08, depth: 0.08 }, scene);
        bowRail.position.set(5.5, 2.55, 2.75);
        bowRail.parent = yNode;
        bowRail.material = steelMat;
        const bowRailL = bowRail.clone(`yraill_${i}_${side}`);
        bowRailL.position.z = -2.75;
      }
    }
  }

  // --- DISTRICT: Luxury Residential Neighbourhood (Palms Key Villas) ---
  const villaChunk = registerChunk('residential', 265, -245, 360, false);
  const villaCoords = [
    [225, -220], [275, -220], [320, -220],
    [225, -272], [275, -272], [320, -272],
    [245, -155], [305, -155],
  ];
  for (const [i, [vx, vz]] of villaCoords.entries()) {
    const vRoot = new TransformNode(`villa_${i}`, scene);
    vRoot.parent = villaChunk;
    vRoot.position.set(vx, 0, vz);

    const floor1 = MeshBuilder.CreateBox(`vf1_${i}`, { width: 22, height: 4.5, depth: 18 }, scene);
    floor1.position.y = 2.25;
    floor1.parent = vRoot;
    floor1.material = villaMat;

    const glassWall = MeshBuilder.CreateBox(`vg_${i}`, { width: 14, height: 3.8, depth: 18.25 }, scene);
    glassWall.position.y = 2.2;
    glassWall.parent = vRoot;
    glassWall.material = archGlassMat;

    const floor2 = MeshBuilder.CreateBox(`vf2_${i}`, { width: 18, height: 4.2, depth: 14 }, scene);
    floor2.position.set(2.5, 6.4, 0);
    floor2.parent = vRoot;
    floor2.material = i % 2 === 0 ? whiteStuccoMat : villaMat;

    const upperGlass = MeshBuilder.CreateBox(`vg2_${i}`, { width: 12, height: 2.8, depth: 14.28 }, scene);
    upperGlass.position.set(2.5, 6.3, 0);
    upperGlass.parent = vRoot;
    upperGlass.material = archGlassMat;

    const roof = MeshBuilder.CreateBox(`vrf_${i}`, { width: 21.5, height: 0.55, depth: 17.2 }, scene);
    roof.position.set(2.5, 8.75, 0);
    roof.parent = vRoot;
    roof.material = darkTrimMat;

    // Cantilevered upper balcony slab + glass balustrade + garage door bay
    const balc = MeshBuilder.CreateBox(`vbalc_${i}`, { width: 18.6, height: 0.34, depth: 3.2 }, scene);
    balc.position.set(2.5, 4.45, 8.6);
    balc.parent = vRoot;
    balc.material = deckMat;
    const garageDoor = MeshBuilder.CreateBox(`vgar_${i}`, { width: 6.2, height: 3.1, depth: 0.25 }, scene);
    garageDoor.position.set(6.8, 1.55, 9.02);
    garageDoor.parent = vRoot;
    garageDoor.material = darkTrimMat;

    if (!isMobile) {
      const balcRail = MeshBuilder.CreateBox(`vbglass_${i}`, { width: 18.5, height: 1.05, depth: 0.12 }, scene);
      balcRail.position.set(2.5, 5.1, 10.1);
      balcRail.parent = vRoot;
      balcRail.material = archGlassMat;
      // Timber privacy slat screen on upper wing
      for (let lx = -5.5; lx <= -3.1; lx += 0.6) {
        const slat = MeshBuilder.CreateBox(`vslat_${i}_${lx}`, { width: 0.16, height: 3.8, depth: 0.26 }, scene);
        slat.position.set(lx, 6.35, 7.25);
        slat.parent = vRoot;
        slat.material = bronzeFinMat;
      }
      // Poolside cabana pergola cleanly beside pool on dry lawn + stone coping border
      const coping = MeshBuilder.CreateBox(`vcop_${i}`, { width: 11.4, height: 0.18, depth: 6.9 }, scene);
      coping.position.set(-4.5, 0.05, 12.5);
      coping.parent = vRoot;
      coping.material = whiteStuccoMat;
      const poolGlow = MeshBuilder.CreateBox(`vpglow_${i}`, { width: 10.2, height: 0.16, depth: 5.7 }, scene);
      poolGlow.position.set(-4.5, 0.07, 12.5);
      poolGlow.parent = vRoot;
      poolGlow.material = poolGlowMat;
      const cabDeck = MeshBuilder.CreateBox(`vcabdeck_${i}`, { width: 6.2, height: 0.14, depth: 6.4 }, scene);
      cabDeck.position.set(-13.8, 0.07, 12.5);
      cabDeck.parent = vRoot;
      cabDeck.material = deckMat;
      const cabRoof = MeshBuilder.CreateBox(`vcab_${i}`, { width: 6.4, height: 0.28, depth: 6.4 }, scene);
      cabRoof.position.set(-13.8, 3.1, 12.5);
      cabRoof.parent = vRoot;
      cabRoof.material = darkTrimMat;
      for (const px of [-16.6, -11.0]) {
        for (const pz of [9.6, 15.4]) {
          const cp = MeshBuilder.CreateBox(`vcpost_${i}_${px}_${pz}`, { width: 0.24, height: 3.05, depth: 0.24 }, scene);
          cp.position.set(px, 1.55, pz);
          cp.parent = vRoot;
          cp.material = bronzeFinMat;
        }
      }
    }

    // Clean stone terrace & driveway connecting villa front to neighborhood road
    const drive = MeshBuilder.CreateBox(`vdrive_${i}`, { width: 7.5, height: 0.08, depth: 26 }, scene);
    drive.position.set(4.5, 0.0, 21);
    drive.parent = vRoot;
    drive.material = curbMat;

    // Glowing turquoise infinity pool!
    const pool = MeshBuilder.CreateBox(`vpool_${i}`, { width: 10, height: 0.14, depth: 5.5 }, scene);
    pool.position.set(-4.5, 0.10, 12.5);
    pool.parent = vRoot;
    pool.material = poolWaterMat;

    colliders.push({ minX: vx - 11, maxX: vx + 11, minZ: vz - 9, maxZ: vz + 9, label: `villa_${i}` });
  }

  // --- DISTRICT: Vice International Airport ---
  onProgress?.('Building Vice International Airport, ATC tower & jets...');
  const airChunk = registerChunk('airport', -370, -295, 420, false);

  // Runway edge lights glowing white/amber/green at night
  const rwWhite = makeNeonMat('rw_white', '#f8fafc', 1.2);
  const rwAmber = makeNeonMat('rw_amber', '#fbbf24', 1.2);
  for (let lz = -442; lz <= -138; lz += 22) {
    for (const side of [-1, 1]) {
      const rl = MeshBuilder.CreateSphere(`rw_light_${lz}_${side}`, { diameter: 0.55, segments: 6 }, scene);
      rl.position.set(-370 + side * 14.8, 0.32, lz);
      rl.parent = airChunk;
      rl.material = lz < -380 || lz > -190 ? rwAmber : rwWhite;
    }
  }

  // Sleek Glass Airport Terminal with Cantilevered Canopy, V-Struts & Curtain Mullions
  const term = MeshBuilder.CreateBox('airport_terminal', { width: 42, height: 14, depth: 120 }, scene);
  term.position.set(-445, 7, -290);
  term.parent = airChunk;
  term.material = whiteStuccoMat;
  const termGlass = MeshBuilder.CreateBox('airport_term_glass', { width: 42.4, height: 9.5, depth: 112 }, scene);
  termGlass.position.set(-445, 6.2, -290);
  termGlass.parent = airChunk;
  termGlass.material = archGlassMat;
  const termCanopy = MeshBuilder.CreateBox('airport_canopy', { width: 14, height: 0.65, depth: 126 }, scene);
  termCanopy.position.set(-419.5, 13.6, -290);
  termCanopy.parent = airChunk;
  termCanopy.material = darkTrimMat;
  if (!isMobile) {
    for (let mz = -342; mz <= -238; mz += 13) {
      const mull = MeshBuilder.CreateBox(`air_mull_${mz}`, { width: 0.55, height: 10.6, depth: 0.42 }, scene);
      mull.position.set(-423.7, 6.3, mz);
      mull.parent = airChunk;
      mull.material = bronzeFinMat;
      const strut = MeshBuilder.CreateCylinder(`air_strut_${mz}`, { diameter: 0.42, height: 14.2, tessellation: 6 }, scene);
      strut.position.set(-416.8, 6.9, mz);
      strut.rotation.z = -0.22;
      strut.parent = airChunk;
      strut.material = steelMat;
    }
    for (let sz = -330; sz <= -250; sz += 26) {
      const sky = MeshBuilder.CreateBox(`air_sky_${sz}`, { width: 18, height: 1.6, depth: 12 }, scene);
      sky.position.set(-445, 14.8, sz);
      sky.parent = airChunk;
      sky.material = archGlassMat;
    }
  }
  const airSign = createNeonSignTexture(scene, 'VICE INTL', 'TERMINAL 1 • DEPARTURES', '#facc15');
  const airSignMat = new PBRMaterial('air_sign_mat', scene);
  airSignMat.albedoTexture = airSign;
  airSignMat.emissiveTexture = airSign;
  airSignMat.emissiveColor = Color3.White();
  airSignMat.emissiveIntensity = 0.85;
  airSignMat.unlit = true;
  neonMaterials.push({ mat: airSignMat, baseColor: Color3.White(), mult: 0.9 });
  const aBoard = MeshBuilder.CreateBox('air_board', { width: 0.8, height: 3.6, depth: 18 }, scene);
  aBoard.position.set(-412.6, 15.6, -290);
  aBoard.parent = airChunk;
  aBoard.material = airSignMat;
  colliders.push({ minX: -466, maxX: -424, minZ: -350, maxZ: -230, label: 'airport_terminal' });

  // Tall Air Traffic Control Tower with Catwalk Gallery & Radar Dome
  const atcShaft = MeshBuilder.CreateCylinder('atc_shaft', { diameterTop: 5.5, diameterBottom: 7.8, height: 38, tessellation: 12 }, scene);
  atcShaft.position.set(-432, 19, -198);
  atcShaft.parent = airChunk;
  atcShaft.material = whiteStuccoMat;
  const atcCab = MeshBuilder.CreateCylinder('atc_cab', { diameterTop: 12.5, diameterBottom: 8.5, height: 5.5, tessellation: 12 }, scene);
  atcCab.position.set(-432, 39.5, -198);
  atcCab.parent = airChunk;
  atcCab.material = archGlassMat;
  const atcCap = MeshBuilder.CreateCylinder('atc_cap', { diameterTop: 13.5, diameterBottom: 13.5, height: 1.2, tessellation: 12 }, scene);
  atcCap.position.set(-432, 42.8, -198);
  atcCap.parent = airChunk;
  atcCap.material = darkTrimMat;
  const atcGallery = MeshBuilder.CreateCylinder('atc_gallery', { diameterTop: 10.6, diameterBottom: 10.2, height: 0.65, tessellation: 12 }, scene);
  atcGallery.position.set(-432, 36.6, -198);
  atcGallery.parent = airChunk;
  atcGallery.material = steelMat;
  const atcDome = MeshBuilder.CreateSphere('atc_radome', { diameter: 3.4, segments: 10 }, scene);
  atcDome.position.set(-432, 45.1, -198);
  atcDome.parent = airChunk;
  atcDome.material = whiteStuccoMat;
  colliders.push({ minX: -437, maxX: -427, minZ: -203, maxZ: -193, label: 'atc_tower' });

  // Hangars (with recessed dark doors, ribs & amber trim) + Grounded Private Business Jets
  const tireMat = new PBRMaterial('jet_tire_mat', scene);
  tireMat.albedoColor = new Color3(0.08, 0.08, 0.09);
  tireMat.roughness = 0.85;
  const cautionMat = makeNeonMat('hangar_caution', '#facc15', 0.65);

  for (let hi = 0; hi < 2; hi++) {
    const hz = -230 - hi * 65;
    const hangar = MeshBuilder.CreateBox(`hangar_${hi}`, { width: 32, height: 13, depth: 36 }, scene);
    hangar.position.set(-306, 6.5, hz);
    hangar.parent = airChunk;
    hangar.material = steelMat;
    const hRoof = MeshBuilder.CreateBox(`hangar_roof_${hi}`, { width: 33.4, height: 0.9, depth: 37.4 }, scene);
    hRoof.position.set(-306, 13.2, hz);
    hRoof.parent = airChunk;
    hRoof.material = darkTrimMat;
    const bayDoor = MeshBuilder.CreateBox(`hangar_door_${hi}`, { width: 0.45, height: 9.8, depth: 27 }, scene);
    bayDoor.position.set(-322.1, 4.9, hz);
    bayDoor.parent = airChunk;
    bayDoor.material = darkTrimMat;
    for (const dzOff of [-9, -3, 3, 9]) {
      const rib = MeshBuilder.CreateBox(`hangar_rib_${hi}_${dzOff}`, { width: 0.58, height: 9.8, depth: 0.35 }, scene);
      rib.position.set(-322.2, 4.9, hz + dzOff);
      rib.parent = airChunk;
      rib.material = steelMat;
    }
    const stripe = MeshBuilder.CreateBox(`hangar_stripe_${hi}`, { width: 0.62, height: 0.42, depth: 28 }, scene);
    stripe.position.set(-322.15, 10.2, hz);
    stripe.parent = airChunk;
    stripe.material = cautionMat;
    colliders.push({ minX: -322, maxX: -290, minZ: hz - 18, maxZ: hz + 18, label: `hangar_${hi}` });

    // Sleek private business jet grounded cleanly on nose & main landing gear!
    const jet = new TransformNode(`private_jet_${hi}`, scene);
    jet.parent = airChunk;
    jet.position.set(-336, 2.05, hz);
    const fuse = MeshBuilder.CreateCylinder(`jfuse_${hi}`, { diameter: 2.8, height: 22, tessellation: 16 }, scene);
    fuse.rotation.z = Math.PI / 2;
    fuse.parent = jet;
    fuse.material = hullWhite;
    const nose = MeshBuilder.CreateCylinder(`jnose_${hi}`, { diameterTop: 0.25, diameterBottom: 2.8, height: 5.5, tessellation: 16 }, scene);
    nose.rotation.z = Math.PI / 2;
    nose.position.x = -13.6;
    nose.parent = jet;
    nose.material = hullWhite;
    const cockpitWin = MeshBuilder.CreateBox(`jcock_${hi}`, { width: 2.4, height: 0.85, depth: 2.2 }, scene);
    cockpitWin.position.set(-10.8, 0.72, 0);
    cockpitWin.parent = jet;
    cockpitWin.material = yachtGlass;
    const cabWin = MeshBuilder.CreateBox(`jcab_${hi}`, { width: 11.5, height: 0.46, depth: 2.9 }, scene);
    cabWin.position.set(-2.5, 0.36, 0);
    cabWin.parent = jet;
    cabWin.material = yachtGlass;
    const wing = MeshBuilder.CreateBox(`jwing_${hi}`, { width: 4.8, height: 0.32, depth: 21 }, scene);
    wing.position.set(0.2, -0.55, 0);
    wing.parent = jet;
    wing.material = hullWhite;
    const tail = MeshBuilder.CreateBox(`jtail_${hi}`, { width: 4.0, height: 5.0, depth: 0.36 }, scene);
    tail.position.set(9.2, 2.4, 0);
    tail.parent = jet;
    tail.material = hullWhite;
    const hStab = MeshBuilder.CreateBox(`jhstab_${hi}`, { width: 2.4, height: 0.22, depth: 7.5 }, scene);
    hStab.position.set(9.6, 4.7, 0);
    hStab.parent = jet;
    hStab.material = hullWhite;
    for (const side of [-1, 1]) {
      const eng = MeshBuilder.CreateCylinder(`jeng_${hi}_${side}`, { diameter: 1.25, height: 3.4, tessellation: 12 }, scene);
      eng.rotation.z = Math.PI / 2;
      eng.position.set(6.5, 0.5, side * 1.9);
      eng.parent = jet;
      eng.material = steelMat;
      // Main landing gear strut + twin rubber tires reaching y = 0 (local y = -2.05)
      const strut = MeshBuilder.CreateCylinder(`jgear_${hi}_${side}`, { diameter: 0.18, height: 1.45, tessellation: 6 }, scene);
      strut.position.set(0.2, -1.25, side * 2.2);
      strut.parent = jet;
      strut.material = steelMat;
      const wheel = MeshBuilder.CreateCylinder(`jwheel_${hi}_${side}`, { diameter: 0.72, height: 0.38, tessellation: 10 }, scene);
      wheel.rotation.x = Math.PI / 2;
      wheel.position.set(0.2, -1.72, side * 2.2);
      wheel.parent = jet;
      wheel.material = tireMat;
    }
    const nStrut = MeshBuilder.CreateCylinder(`jngear_${hi}`, { diameter: 0.16, height: 1.5, tessellation: 6 }, scene);
    nStrut.position.set(-10.2, -1.2, 0);
    nStrut.parent = jet;
    nStrut.material = steelMat;
    const nWheel = MeshBuilder.CreateCylinder(`jnwheel_${hi}`, { diameter: 0.55, height: 0.32, tessellation: 10 }, scene);
    nWheel.rotation.x = Math.PI / 2;
    nWheel.position.set(-10.2, -1.78, 0);
    nWheel.parent = jet;
    nWheel.material = tireMat;
  }

  // --- DISTRICT: Sierra Vista Mountain & Countryside Terrain ---
  onProgress?.('Sculpting Sierra Vista mountain ridge...');
  const mtnChunk = registerChunk('mountains', -560, 120, 620, false);
  const segX = 40;
  const segZ = 56;
  const minX = -710, maxX = -435;
  const minZ = -480, maxZ = 480;
  const positions: number[] = [];
  const indices: number[] = [];
  const uvs: number[] = [];
  for (let iz = 0; iz <= segZ; iz++) {
    const vz = minZ + (iz / segZ) * (maxZ - minZ);
    for (let ix = 0; ix <= segX; ix++) {
      const vx = minX + (ix / segX) * (maxX - minX);
      const vy = sampleHillHeight(vx, vz);
      positions.push(vx, vy - 0.1, vz);
      uvs.push((ix / segX) * 8, (iz / segZ) * 16);
    }
  }
  for (let iz = 0; iz < segZ; iz++) {
    for (let ix = 0; ix < segX; ix++) {
      const a = iz * (segX + 1) + ix;
      const b = a + 1;
      const c = a + (segX + 1);
      const d = c + 1;
      indices.push(a, b, c, b, d, c);
    }
  }
  grassMat.backFaceCulling = false;
  const mtnMesh = new Mesh('sierra_vista_mountains', scene);
  mtnMesh.parent = mtnChunk;
  const vd = new VertexData();
  vd.positions = positions;
  vd.indices = indices;
  vd.uvs = uvs;
  const normals: number[] = [];
  VertexData.ComputeNormals(positions, indices, normals);
  vd.normals = normals;
  vd.applyToMesh(mtnMesh);
  mtnMesh.material = grassMat;
  mtnMesh.receiveShadows = true;

  // Sculpted organic rocky outcrops seated deeply into the mountain hillside (no floating cubes!)
  for (let bz = -60; bz <= 320; bz += 68) {
    const bx = -454 - (bz % 3) * 3.5;
    const baseY = sampleHillHeight(bx, bz);
    const boulder = MeshBuilder.CreateSphere(`cliff_${bz}`, { diameter: 14, segments: 6 }, scene);
    const posArr = boulder.getVerticesData('position');
    if (posArr) {
      for (let k = 0; k < posArr.length; k += 3) {
        const vx = posArr[k], vy = posArr[k + 1], vz = posArr[k + 2];
        const j = 0.78 + 0.34 * Math.sin(vx * 0.45 + bz * 0.11) * Math.cos(vz * 0.41 + vy * 0.33);
        posArr[k] = vx * j * 1.15;
        posArr[k + 1] = vy * j * 0.65;
        posArr[k + 2] = vz * j * 1.35;
      }
      boulder.updateVerticesData('position', posArr);
      boulder.createNormals(false);
    }
    boulder.position.set(bx, Math.max(0, baseY - 1.2), bz);
    boulder.rotation.y = (bz * 0.17) % Math.PI;
    boulder.parent = mtnChunk;
    boulder.material = rockMat;
    boulder.receiveShadows = true;
  }

  // ---------------- 7. Real CC0 Palms, Street Lamps & Detail-LOD Street Furniture ----------------
  onProgress?.('Streaming real CC0 palms & Poly Haven street furniture...');
  const loadNormalized = async (
    path: string,
    file: string,
    targetHeight: number,
    excludeSubstrings: string[] = []
  ): Promise<TransformNode | null> => {
    try {
      const res = await SceneLoader.ImportMeshAsync('', path, file, scene);
      const holder = new TransformNode(`prefab_${file}`, scene);
      const root = res.meshes[0];
      root.parent = holder;
      const keptMeshes: Mesh[] = [];
      for (const m of res.meshes) {
        if (!(m instanceof Mesh) || m.getTotalVertices() === 0) continue;
        const low = m.name.toLowerCase();
        if (excludeSubstrings.some((ex) => low.includes(ex))) {
          m.setEnabled(false);
          m.dispose(false, false);
        } else {
          keptMeshes.push(m);
        }
      }
      holder.computeWorldMatrix(true);
      let minX2 = Infinity, maxX2 = -Infinity, minY2 = Infinity, maxY2 = -Infinity, minZ2 = Infinity, maxZ2 = -Infinity;
      for (const m of keptMeshes) {
        m.computeWorldMatrix(true);
        const bb = m.getBoundingInfo().boundingBox;
        minX2 = Math.min(minX2, bb.minimumWorld.x); maxX2 = Math.max(maxX2, bb.maximumWorld.x);
        minY2 = Math.min(minY2, bb.minimumWorld.y); maxY2 = Math.max(maxY2, bb.maximumWorld.y);
        minZ2 = Math.min(minZ2, bb.minimumWorld.z); maxZ2 = Math.max(maxZ2, bb.maximumWorld.z);
      }
      const h = Math.max(0.01, maxY2 - minY2);
      const s = targetHeight / h;
      root.scaling.set(s, s, s);
      root.position.set(-(minX2 + maxX2) * 0.5 * s, -minY2 * s, -(minZ2 + maxZ2) * 0.5 * s);
      holder.setEnabled(false);
      return holder;
    } catch (e) {
      console.warn('Could not load prefab', path, file, e);
      return null;
    }
  };

  let palmA: TransformNode | null = null;
  let palmB: TransformNode | null = null;
  let lampHead: TransformNode | null = null;
  let benchPrefab: TransformNode | null = null;
  let hydrantPrefab: TransformNode | null = null;
  let trashPrefab: TransformNode | null = null;
  let planterPrefab: TransformNode | null = null;
  let fernPrefab: TransformNode | null = null;

  if (isMobile) {
    // Load sequentially on mobile to minimize peak decode RAM & skip 21MB of tiny street clutter on iOS Safari!
    palmA = await loadNormalized(assetUrl('/assets/models/'), 'palm_tree.glb', 11.4);
    palmB = await loadNormalized(assetUrl('/assets/models/'), 'coconut_palm.glb', 12.6);
    lampHead = await loadNormalized(assetUrl('/assets/models/street_lamp_02/'), 'street_lamp_02.gltf', 0.92);
  } else {
    [palmA, palmB, lampHead, benchPrefab, hydrantPrefab, trashPrefab, planterPrefab, fernPrefab] = await Promise.all([
      loadNormalized(assetUrl('/assets/models/'), 'palm_tree.glb', 11.4),
      loadNormalized(assetUrl('/assets/models/'), 'coconut_palm.glb', 12.6),
      loadNormalized(assetUrl('/assets/models/street_lamp_02/'), 'street_lamp_02.gltf', 0.92),
      loadNormalized(assetUrl('/assets/models/modular_street_seating/'), 'modular_street_seating.gltf', 0.85, ['connector_', 'seat_bench', 'legs_single', 'arm_rest_02']),
      loadNormalized(assetUrl('/assets/models/fire_hydrant/'), 'fire_hydrant.gltf', 0.88, ['_aged']),
      loadNormalized(assetUrl('/assets/models/metal_trash_can/'), 'metal_trash_can.gltf', 0.95, ['_rust']),
      loadNormalized(assetUrl('/assets/models/planter_box_01/'), 'planter_box_01.gltf', 0.62),
      loadNormalized(assetUrl('/assets/models/fern_02/'), 'fern_02.gltf', 0.72),
    ]);
  }

  for (const p of [palmA, palmB]) {
    if (!p) continue;
    p.getChildMeshes().forEach((m) => {
      if (m.material instanceof PBRMaterial) {
        m.material.roughness = 0.68;
        m.material.metallic = 0.0;
        m.material.backFaceCulling = false;
        m.receiveShadows = true;
      }
    });
  }

  const placeClone = (
    prefab: TransformNode | null,
    parent: TransformNode,
    name: string,
    x: number,
    y: number,
    z: number,
    rotY = 0,
    scale = 1,
    castShadow = false,
    includeMirror = false
  ): TransformNode | null => {
    if (!prefab) return null;
    const clone = prefab.clone(name, parent);
    if (!clone) return null;
    clone.setEnabled(true);
    clone.position.set(x, y, z);
    clone.rotation.set(0, rotY, 0);
    clone.scaling.set(scale, scale, scale);
    clone.getChildMeshes().forEach((cm) => {
      if (cm instanceof Mesh && cm.getTotalVertices() > 0 && cm.isEnabled()) {
        cm.receiveShadows = true;
        if (castShadow) shadowGen.addShadowCaster(cm);
        if (includeMirror) mirrorIncludeMeshes.push(cm);
      }
    });
    return clone;
  };

  // Beachfront Hero Palms (always visible for iconic skyline silhouette)
  const heroPalmChunk = registerChunk('beachfront_palms', 0, 0, 520, false);
  // Signature Ocean Drive neon trunk LED wraps (image_5.png) — glow in sunset/night/rain!
  const palmNeonColors = ['#00f0ff', '#ff2f92', '#34d399', '#a855f7'];
  const palmNeonMats = palmNeonColors.map((hx, idx) => makeNeonMat(`palm_neon_${idx}`, hx, 0.95));
  let pi = 0;
  for (let pz = -360; pz <= 360; pz += 22) {
    if (Math.abs(pz - 0) < 15 || Math.abs(pz - 220) < 15 || Math.abs(pz + 180) < 15) continue;
    const useB = pi % 2 === 0;
    const ep = placeClone(useB ? palmB : palmA, heroPalmChunk, `palm_e_${pi}`, 15.2, 0.2, pz, pi * 1.9, 0.9 + (pi % 3) * 0.12, Math.abs(pz) < 140, Math.abs(pz) < 160);
    if (ep) {
      palmNodes.push({ node: ep, baseRotZ: 0.025, baseRotX: 0.015, phase: pi * 0.9, speed: 0.8 });
      if (Math.abs(pz) < 170 && (!isMobile || pi % 2 === 0)) {
        const wrap = MeshBuilder.CreateCylinder(`palm_wrap_e_${pi}`, { diameter: 0.42, height: 3.4, tessellation: 6 }, scene);
        wrap.position.set(15.2, 2.3, pz);
        wrap.parent = heroPalmChunk;
        wrap.material = palmNeonMats[pi % palmNeonMats.length];
        mirrorIncludeMeshes.push(wrap);
      }
    }
    const wp = placeClone(useB ? palmA : palmB, heroPalmChunk, `palm_w_${pi}`, -11.4, 0.18, pz + 10, pi * 2.4, 0.94 + ((pi + 1) % 3) * 0.1, Math.abs(pz) < 140, Math.abs(pz) < 160);
    if (wp) {
      palmNodes.push({ node: wp, baseRotZ: -0.02, baseRotX: 0.015, phase: pi * 1.2 + 1.5, speed: 0.74 });
      if (Math.abs(pz) < 170 && (!isMobile || pi % 2 === 0)) {
        const wrapW = MeshBuilder.CreateCylinder(`palm_wrap_w_${pi}`, { diameter: 0.42, height: 3.4, tessellation: 6 }, scene);
        wrapW.position.set(-11.4, 2.3, pz + 10);
        wrapW.parent = heroPalmChunk;
        wrapW.material = palmNeonMats[(pi + 2) % palmNeonMats.length];
        mirrorIncludeMeshes.push(wrapW);
      }
    }
    pi++;
  }

  // Villa Island & Marina Palms
  for (const [i, [vx, vz]] of villaCoords.entries()) {
    placeClone(palmB, villaChunk, `villa_palm_${i}`, vx - 13, 0, vz + 6, i * 1.4, 0.95);
  }
  for (let mz = -10; mz <= 210; mz += 44) {
    placeClone(palmA, marinaChunk, `marina_palm_${mz}`, 197, 0.02, mz, mz * 0.1, 0.95);
  }
  // Mountain ridge palms/trees
  for (let gz = -40; gz <= 320; gz += 55) {
    const gy = sampleHillHeight(-468, gz);
    placeClone(palmA, mtnChunk, `mtn_palm_${gz}`, -468, gy, gz, gz * 0.2, 1.15);
  }

  // Distance-Streamed Detail-Only Street Furniture Chunks (LOD0 culling keeps GTX 1650 smooth!)
  const detailZones = [
    { id: 'detail_bf_south', zStart: -110, zEnd: -20 },
    { id: 'detail_bf_center', zStart: -20, zEnd: 70 },
    { id: 'detail_bf_north', zStart: 70, zEnd: 170 },
    { id: 'detail_shop', zStart: 240, zEnd: 330 },
  ];
  for (const dz of detailZones) {
    const ch = registerChunk(dz.id, 0, (dz.zStart + dz.zEnd) * 0.5, 135, true);
    for (let sz = dz.zStart; sz <= dz.zEnd; sz += 30) {
      if (Math.abs(sz - 0) < 14 || Math.abs(sz - 220) < 14) continue;
      placeClone(benchPrefab, ch, `bench_${dz.id}_${sz}`, 15.8, 0.2, sz, -Math.PI / 2, 1.0, false);
      placeClone(planterPrefab, ch, `planter_${dz.id}_${sz}`, -12.6, 0.18, sz + 6, 0, 1.15, false);
      placeClone(fernPrefab, ch, `fern_${dz.id}_${sz}`, -12.6, 0.52, sz + 6, sz * 0.3, 1.15, false);
      placeClone(trashPrefab, ch, `trash_${dz.id}_${sz}`, 14.3, 0.2, sz + 11, 0, 1.0, false);
      if (sz === -26 || sz === 10 || sz === 100 || sz === 270) {
        placeClone(hydrantPrefab, ch, `hydrant_${dz.id}_${sz}`, -10.0, 0.18, sz - 4, Math.PI / 2, 1.0, false);
      }
    }
  }

  // Signature Miami Beach Coastal Promenade, Lifeguard Towers, Beach Umbrellas & Glass Bus Shelters
  if (!isMobile) {
    const promChunk = registerChunk('ocean_promenade', 26, 20, 480, true);
    const makePastel = (name: string, hex: string) => {
      const m = new PBRMaterial(name, scene);
      m.albedoColor = Color3.FromHexString(hex);
      m.roughness = 0.62;
      m.metallic = 0.08;
      return m;
    };
    const lgMats = [
      makePastel('lg_coral', '#f47b7b'),
      makePastel('lg_mint', '#5bd6b8'),
      makePastel('lg_aqua', '#3cc6e8'),
      makePastel('lg_sun', '#f6b94e'),
    ];
    const umbWhite = makePastel('umb_white', '#f5f2eb');
    const woodPost = makePastel('lg_wood', '#c8b498');

    // Low weathered limestone seawall coping along Oceanfront promenade (skip bridge cross streets!)
    for (const segZ of [[-260, -196], [-164, -18], [18, 202], [238, 340]]) {
      const len = segZ[1] - segZ[0];
      const midZ = (segZ[0] + segZ[1]) * 0.5;
      const wall = MeshBuilder.CreateBox(`seawall_${midZ}`, { width: 0.72, height: 0.78, depth: len }, scene);
      wall.position.set(17.8, 0.39, midZ);
      wall.parent = promChunk;
      wall.material = curbMat;
      wall.receiveShadows = true;
      const cap = MeshBuilder.CreateBox(`seawall_cap_${midZ}`, { width: 0.96, height: 0.14, depth: len }, scene);
      cap.position.set(17.8, 0.84, midZ);
      cap.parent = promChunk;
      cap.material = sidewalkMat;
    }

    const buoyMat = makePastel('lg_buoy_red', '#e11d48');
    // 4 detailed pastel Miami Beach wooden lifeguard towers on stilts!
    const lgZ = [-120, -48, 66, 152];
    lgZ.forEach((z, idx) => {
      const mat = lgMats[idx % lgMats.length];
      const lt = new TransformNode(`lifeguard_${idx}`, scene);
      lt.parent = promChunk;
      lt.position.set(28.5, -0.32, z);
      // 4 sturdy timber stilts + cross bracing
      for (const sx of [-1.25, 1.25]) {
        for (const sz of [-1.25, 1.25]) {
          const leg = MeshBuilder.CreateBox(`lg_leg_${idx}_${sx}_${sz}`, { width: 0.22, height: 2.35, depth: 0.22 }, scene);
          leg.position.set(sx, 1.17, sz);
          leg.parent = lt;
          leg.material = woodPost;
        }
      }
      // Elevated wooden deck + wraparound safety porch railings
      const deck = MeshBuilder.CreateBox(`lg_deck_${idx}`, { width: 3.6, height: 0.2, depth: 4.0 }, scene);
      deck.position.set(0, 2.35, 0);
      deck.parent = lt;
      deck.material = woodPost;
      for (const rz of [-1.92, 1.92]) {
        const rail = MeshBuilder.CreateBox(`lg_rail_${idx}_${rz}`, { width: 3.6, height: 0.1, depth: 0.1 }, scene);
        rail.position.set(0, 3.15, rz);
        rail.parent = lt;
        rail.material = umbWhite;
        for (const px of [-1.72, 0, 1.72]) {
          const p = MeshBuilder.CreateBox(`lg_rp_${idx}_${rz}_${px}`, { width: 0.1, height: 0.85, depth: 0.1 }, scene);
          p.position.set(px, 2.75, rz);
          p.parent = lt;
          p.material = umbWhite;
        }
      }
      // Booth + recessed dark tinted observation window band + white window trim
      const booth = MeshBuilder.CreateBox(`lg_booth_${idx}`, { width: 2.3, height: 2.15, depth: 2.3 }, scene);
      booth.position.set(0, 3.52, 0);
      booth.parent = lt;
      booth.material = mat;
      const winBand = MeshBuilder.CreateBox(`lg_win_${idx}`, { width: 2.36, height: 0.72, depth: 2.36 }, scene);
      winBand.position.set(0, 3.85, 0);
      winBand.parent = lt;
      winBand.material = darkTrimMat;
      const sill = MeshBuilder.CreateBox(`lg_sill_${idx}`, { width: 2.48, height: 0.08, depth: 2.48 }, scene);
      sill.position.set(0, 3.48, 0);
      sill.parent = lt;
      sill.material = umbWhite;
      // Painted overhanging pitched roof
      const roof = MeshBuilder.CreateBox(`lg_roof_${idx}`, { width: 3.35, height: 0.22, depth: 3.35 }, scene);
      roof.position.set(0, 4.7, 0);
      roof.rotation.z = -0.15;
      roof.parent = lt;
      roof.material = umbWhite;
      // Classic red rescue buoy ring mounted on front-west railing
      const buoy = MeshBuilder.CreateTorus(`lg_buoy_${idx}`, { diameter: 0.62, thickness: 0.14, tessellation: 12 }, scene);
      buoy.position.set(-1.18, 2.95, -1.96);
      buoy.rotation.x = Math.PI / 2;
      buoy.parent = lt;
      buoy.material = buoyMat;
      // Properly anchored wooden stairs running seamlessly from deck edge (-1.75, 2.32) down into sand (-3.95, -0.05)
      const stairLen = 3.25;
      const stairAngle = Math.atan2(2.37, 2.2);
      const stair = MeshBuilder.CreateBox(`lg_stair_${idx}`, { width: 0.16, height: stairLen, depth: 1.05 }, scene);
      stair.position.set(-2.85, 1.15, 0);
      stair.rotation.z = -(Math.PI * 0.5 - stairAngle);
      stair.parent = lt;
      stair.material = woodPost;
      for (const sz of [-0.52, 0.52]) {
        const stringer = MeshBuilder.CreateBox(`lg_str_${idx}_${sz}`, { width: 0.22, height: stairLen + 0.1, depth: 0.1 }, scene);
        stringer.position.set(-2.85, 1.22, sz);
        stringer.rotation.z = -(Math.PI * 0.5 - stairAngle);
        stringer.parent = lt;
        stringer.material = umbWhite;
      }
    });

    // Colorful beach umbrellas along sand
    for (let uz = -150; uz <= 185; uz += 28) {
      if (Math.abs(uz) < 18) continue;
      const bx = 25.5 + ((Math.abs(uz) % 13) * 0.45);
      const pole = MeshBuilder.CreateCylinder(`umb_p_${uz}`, { diameter: 0.08, height: 2.3, tessellation: 6 }, scene);
      pole.position.set(bx, 0.9, uz);
      pole.parent = promChunk;
      pole.material = woodPost;
      const canopy = MeshBuilder.CreateCylinder(`umb_c_${uz}`, { diameterTop: 0.1, diameterBottom: 2.8, height: 0.55, tessellation: 8 }, scene);
      canopy.position.set(bx, 2.05, uz);
      canopy.parent = promChunk;
      canopy.material = lgMats[Math.abs(uz) % lgMats.length];
    }

    // Modern sleek glass-and-steel transit bus shelters along West sidewalk of Oceanfront Blvd
    for (const bsZ of [-72, 24, 128]) {
      const sh = new TransformNode(`bus_shelter_${bsZ}`, scene);
      sh.parent = promChunk;
      sh.position.set(-13.8, 0.18, bsZ);
      const back = MeshBuilder.CreateBox(`bs_back_${bsZ}`, { width: 0.12, height: 2.65, depth: 5.2 }, scene);
      back.position.set(-1.1, 1.32, 0);
      back.parent = sh;
      back.material = balconyGlassMat;
      const roof = MeshBuilder.CreateBox(`bs_roof_${bsZ}`, { width: 2.45, height: 0.16, depth: 5.6 }, scene);
      roof.position.set(-0.05, 2.68, 0);
      roof.parent = sh;
      roof.material = bronzeFinMat;
      for (const pz of [-2.45, 2.45]) {
        const post = MeshBuilder.CreateBox(`bs_post_${bsZ}_${pz}`, { width: 0.14, height: 2.65, depth: 0.14 }, scene);
        post.position.set(-1.1, 1.32, pz);
        post.parent = sh;
        post.material = darkTrimMat;
      }
      const ad = MeshBuilder.CreateBox(`bs_ad_${bsZ}`, { width: 0.18, height: 1.9, depth: 1.15 }, scene);
      ad.position.set(-0.85, 1.15, 2.45);
      ad.parent = sh;
      ad.material = warmSconceSharedMat;
    }

    // Sleek weathered-concrete bridge approach cheek-walls (blends cleanly into bridge parapet curb!)
    for (const bz of [-180, 0, 220]) {
      for (const side of [-1, 1]) {
        const pier = MeshBuilder.CreateBox(`bridge_abut_${bz}_${side}`, { width: 3.4, height: 1.25, depth: 0.9 }, scene);
        pier.position.set(13.6, 0.55, bz + side * 7.8);
        pier.parent = promChunk;
        pier.material = curbMat;
      }
    }
  }

  // Coastal Street Lamps along Oceanfront Blvd
  const poleMat = new PBRMaterial('lamp_pole_metal', scene);
  poleMat.albedoColor = new Color3(0.11, 0.12, 0.14);
  poleMat.metallic = 0.88;
  poleMat.roughness = 0.3;

  const bulbMat = new PBRMaterial('lamp_bulb_glow', scene);
  bulbMat.albedoColor = new Color3(1.0, 0.9, 0.72);
  bulbMat.emissiveColor = new Color3(1.0, 0.82, 0.52);
  bulbMat.emissiveIntensity = 0.2;
  bulbMat.unlit = true;
  lampGlassMaterials.push(bulbMat);

  let li = 0;
  for (let lz = -336; lz <= 336; lz += 34) {
    if (Math.abs(lz - 0) < 15 || Math.abs(lz - 220) < 15 || Math.abs(lz + 180) < 15) continue;
    for (const side of [-1, 1]) {
      const lx = side * 10.35;
      const pole = MeshBuilder.CreateCylinder(`lamp_pole_${li}_${side}`, { diameterTop: 0.11, diameterBottom: 0.22, height: 6.2, tessellation: 8 }, scene);
      pole.position.set(lx, 3.28, lz);
      pole.material = poleMat;
      pole.parent = heroPalmChunk;

      const arm = MeshBuilder.CreateBox(`lamp_arm_${li}_${side}`, { width: 1.5, height: 0.1, depth: 0.1 }, scene);
      arm.position.set(lx - side * 0.65, 6.2, lz);
      arm.material = poleMat;
      arm.parent = heroPalmChunk;

      if (Math.abs(lz) < 120) {
        placeClone(lampHead, heroPalmChunk, `lamp_head_${li}_${side}`, lx - side * 1.25, 5.75, lz, side > 0 ? Math.PI : 0, 1.0, false);
      }

      const bulb = MeshBuilder.CreateSphere(`lamp_bulb_${li}_${side}`, { diameter: 0.28, segments: 6 }, scene);
      bulb.position.set(lx - side * 1.25, 6.08, lz);
      bulb.material = bulbMat;
      bulb.parent = heroPalmChunk;
      if (Math.abs(lz) < 160) mirrorIncludeMeshes.push(bulb);

      if (lz >= -68 && lz <= 68 && side === -1) {
        const pl = new PointLight(`street_pl_${li}`, new Vector3(lx - side * 1.4, 5.6, lz), scene);
        pl.diffuse = new Color3(1.0, 0.8, 0.54);
        pl.specular = new Color3(1.0, 0.86, 0.66);
        pl.range = 34;
        pl.intensity = 0;
        lampLights.push(pl);
      }
    }
    li++;
  }

  if (mirrorTexture) mirrorTexture.renderList = mirrorIncludeMeshes;

  const applyEnvironment = (preset: EnvPreset, carMeshes: Mesh[]) => {
    const sunD = new Vector3(...preset.sunDir).normalize();
    sunLight.direction = sunD;
    sunLight.diffuse = Color3.FromHexString(preset.sunColor);
    sunLight.specular = Color3.FromHexString(preset.sunColor);
    sunLight.intensity = preset.sunIntensity;

    skyMat.setColor3('uTopColor', Color3.FromHexString(preset.skyTop));
    skyMat.setColor3('uMidColor', Color3.FromHexString(preset.skyMid));
    skyMat.setColor3('uHorizonColor', Color3.FromHexString(preset.skyHorizon));
    skyMat.setVector3('uSunDir', sunD);
    skyMat.setColor3('uSunColor', Color3.FromHexString(preset.sunDiscColor));
    skyMat.setFloat('uSunSize', preset.sunDiscSize);
    skyMat.setFloat('uCloudStrength', preset.id === 'rain' ? 0.72 : preset.id === 'sunset' ? 0.56 : 0.4);
    skyMat.setFloat('uStarStrength', preset.id === 'night' ? 0.9 : 0.0);

    oceanMat.setColor3('uDeepColor', Color3.FromHexString(preset.oceanDeep));
    oceanMat.setColor3('uShallowColor', Color3.FromHexString(preset.oceanShallow));
    oceanMat.setColor3('uSkyHorizon', Color3.FromHexString(preset.skyHorizon));
    oceanMat.setColor3('uSkyTop', Color3.FromHexString(preset.skyTop));
    oceanMat.setVector3('uSunDir', sunD);
    oceanMat.setColor3('uSunColor', Color3.FromHexString(preset.sunColor));

    scene.fogMode = Scene.FOGMODE_EXP2;
    scene.fogColor = Color3.FromHexString(preset.fogColor);
    scene.fogDensity = preset.fogDensity * 0.42; // Crisp open-world sightlines across the metropolis

    const facEm = preset.id === 'day' ? 0.08 : preset.id === 'sunset' ? 0.45 : preset.id === 'night' ? 1.35 : 1.55;
    for (const fm of facadeMaterials) fm.emissiveIntensity = facEm;
    lobbyGlassMat.emissiveIntensity = preset.id === 'day' ? 0.16 : preset.id === 'sunset' ? 0.55 : 1.15;
    yachtGlass.emissiveIntensity = preset.id === 'day' ? 0.08 : 0.95;
    poolWaterMat.emissiveIntensity = preset.id === 'day' ? 0.25 : 0.95;

    for (const nm of neonMaterials) nm.mat.emissiveIntensity = preset.neonBoost * nm.mult;
    for (const lm of lampGlassMaterials) lm.emissiveIntensity = preset.streetLightsOn ? 3.2 : 0.15;
    for (const pl of lampLights) pl.intensity = preset.streetLightsOn ? (preset.id === 'rain' ? 28 : 20) : 0;

    roadMat.roughness = 0.86 - preset.wetness * 0.62;
    roadMat.metallic = 0.04 + preset.wetness * 0.22;
    roadMat.albedoColor = new Color3(1 - preset.wetness * 0.34, 1 - preset.wetness * 0.32, 1 - preset.wetness * 0.28);
    roadMat.environmentIntensity = 0.95 + preset.wetness * 0.9;

    const wetAlpha = preset.id === 'rain' ? 0.9 : preset.id === 'night' ? 0.28 : 0.0;
    wetOverlayMat.alpha = wetAlpha;
    wetOverlayMat.emissiveIntensity = preset.id === 'rain' ? 0.95 : preset.id === 'night' ? 0.34 : 0.0;

    lastCarMeshes = carMeshes;
    lastWetAlpha = wetAlpha;
    syncMirrorState();
  };

  let lastCarMeshes: Mesh[] = [];
  let lastWetAlpha = 0;
  let gfxReflectionsEnabled = true;
  let gfxMirrorBlur = 8;
  let gfxMirrorRefresh = 1;
  let gfxStreamScale = 1.0;

  const syncMirrorState = () => {
    const active = Boolean(mirrorTexture) && gfxReflectionsEnabled && lastWetAlpha > 0.01;
    wetOverlayMesh.setEnabled(active);
    if (!mirrorTexture) return;
    if (active) {
      const combined = [...mirrorIncludeMeshes];
      for (const cm of lastCarMeshes) {
        if (!combined.includes(cm)) combined.push(cm);
      }
      mirrorTexture.renderList = combined;
      mirrorTexture.adaptiveBlurKernel = gfxMirrorBlur;
      mirrorTexture.refreshRate = gfxMirrorRefresh;
    } else {
      // Zero planar reflection pass overhead on dry weather or Low/Medium presets!
      mirrorTexture.renderList = [];
      mirrorTexture.refreshRate = 0;
    }
  };

  const applyGraphicsConfig = (cfg: {
    anisotropy: number;
    reflectionsEnabled: boolean;
    mirrorSize: number;
    mirrorBlurKernel: number;
    mirrorRefreshRate: number;
    streamRadiusScale: number;
  }) => {
    gfxReflectionsEnabled = cfg.reflectionsEnabled;
    gfxMirrorBlur = cfg.mirrorBlurKernel;
    gfxMirrorRefresh = cfg.mirrorRefreshRate;
    gfxStreamScale = cfg.streamRadiusScale;

    if (mirrorTexture && cfg.mirrorSize > 0 && mirrorTexture.getSize().width !== cfg.mirrorSize) {
      try {
        mirrorTexture.resize(cfg.mirrorSize);
      } catch {
        // Fallback if backend disallows dynamic RTT resize
      }
    }

    // Scale texture anisotropic filtering globally across world PBR maps
    const aniso = Math.max(1, Math.min(16, cfg.anisotropy));
    for (const tex of scene.textures) {
      if (tex instanceof Texture && tex.name !== 'wet_road_mirror_tex') {
        tex.anisotropicFilteringLevel = aniso;
      }
    }
    syncMirrorState();
  };

  // Freeze static scenery world matrices & disable pickability to slash CPU draw prep overhead
  const palmNodeSet = new Set<object>(palmNodes.map((p) => p.node));
  const isUnderPalm = (node: Mesh): boolean => {
    let cur: { parent: unknown } | null = node;
    while (cur) {
      if (palmNodeSet.has(cur)) return true;
      cur = cur.parent as { parent: unknown } | null;
    }
    return false;
  };
  let frozenStaticMeshes = 0;
  for (const m of scene.meshes) {
    if (!(m instanceof Mesh)) continue;
    const nm = m.name.toLowerCase();
    if (nm.includes('sky') || nm.includes('ocean') || nm.includes('wet_road') || nm.includes('signal') || isUnderPalm(m)) {
      continue;
    }
    m.isPickable = false;
    m.doNotSyncBoundingInfo = false;
    if (!m.skeleton) {
      m.computeWorldMatrix(true);
      m.freezeWorldMatrix();
      frozenStaticMeshes++;
    }
  }

  applyEnvironment(initialEnv, []);

  return {
    skyMat,
    oceanMat,
    roadMat,
    wetOverlayMat,
    wetOverlayMesh,
    mirrorTexture,
    neonMaterials,
    facadeMaterials,
    lampGlassMaterials,
    lampLights,
    palmNodes,
    colliders,
    chunks,
    frozenStaticMeshes,
    applyEnvironment,
    applyGraphicsConfig,
    update: (timeSec: number, sunDir: Vector3, playerX: number, playerZ: number) => {
      skyMat.setFloat('uTime', timeSec);
      oceanMat.setFloat('uTime', timeSec);
      skyMat.setVector3('uSunDir', sunDir);
      oceanMat.setVector3('uSunDir', sunDir);
      const cam = scene.activeCamera;
      if (cam) oceanMat.setVector3('uCamPos', cam.globalPosition);

      // Gentle coastal breeze on palms
      for (const p of palmNodes) {
        p.node.rotation.z = p.baseRotZ + Math.sin(timeSec * p.speed + p.phase) * 0.022;
        p.node.rotation.x = p.baseRotX + Math.cos(timeSec * p.speed * 0.8 + p.phase) * 0.016;
      }

      // Live traffic signal cycle (Red -> Green -> Amber)
      for (const s of signalLenses) {
        const cyc = (timeSec + s.phase) % 12;
        s.r.emissiveIntensity = cyc < 5.5 ? 2.8 : 0.08;
        s.g.emissiveIntensity = cyc >= 5.5 && cyc < 10.5 ? 2.8 : 0.08;
        s.y.emissiveIntensity = cyc >= 10.5 ? 2.8 : 0.08;
      }

      // Distance-based LOD / Chunk Streaming scaled by active graphics preset!
      let culled = 0;
      for (const ch of chunks) {
        const dist = Math.hypot(playerX - ch.centerX, playerZ - ch.centerZ);
        const effectiveRadius = ch.radius * gfxStreamScale;
        const visible = dist <= effectiveRadius;
        if (ch.node.isEnabled() !== visible) {
          ch.node.setEnabled(visible);
        }
        if (!visible) culled++;
      }
      return { culledChunks: culled, totalChunks: chunks.length };
    },
  };
}
