import { assetUrl } from './assetUrl';
import {
  Color3,
  DracoCompression,
  DynamicTexture,
  Mesh,
  MeshBuilder,
  Node,
  PBRMaterial,
  Scene,
  SceneLoader,
  ShadowGenerator,
  SpotLight,
  Texture,
  TransformNode,
  Vector3,
} from '@babylonjs/core';
import '@babylonjs/loaders/glTF';
import type { CarPaintPreset } from '../types';

export interface HeroCarRig {
  root: TransformNode;
  bodyPivot: TransformNode;
  steeringWheel: TransformNode | null;
  wheelsFront: TransformNode[];
  wheelsRear: TransformNode[];
  bodyMaterial: PBRMaterial;
  caliperMaterial: PBRMaterial;
  headlightMat: PBRMaterial;
  taillightMat: PBRMaterial;
  headlightSpots: SpotLight[];
  shadowCasters: Mesh[];
  cockpitAnchor: TransformNode;
  dashboardTex: DynamicTexture;
  aoPlane: Mesh;
  updateDashboard: (speedKmh: number, gear: number, rpm: number, nitro: boolean) => void;
  setPaint: (preset: CarPaintPreset) => void;
  setLights: (headlightsOn: boolean, braking: boolean, boost?: number) => void;
  setEnvironmentBoost: (intensity: number) => void;
  setWetness: (wet: number) => void;
}

// Configure local Draco WASM decoder (zero external CDN requests)
DracoCompression.Configuration = {
  decoder: {
    wasmUrl: assetUrl('/draco/draco_wasm_wrapper_gltf.js'),
    wasmBinaryUrl: assetUrl('/draco/draco_decoder_gltf.wasm'),
    fallbackUrl: assetUrl('/draco/draco_decoder_gltf.js'),
  },
};

export async function loadHeroCar(
  scene: Scene,
  shadowGen: ShadowGenerator,
  initialPaint: CarPaintPreset,
  onProgress?: (msg: string) => void
): Promise<HeroCarRig> {
  onProgress?.('Loading Draco supercar mesh (CC BY 4.0)...');

  const root = new TransformNode('hero_car_root', scene);
  const bodyPivot = new TransformNode('hero_car_body_pivot', scene);
  bodyPivot.parent = root;

  const result = await SceneLoader.ImportMeshAsync('', assetUrl('/assets/models/'), 'ferrari.glb', scene);

  const importedRoot = result.meshes[0];
  importedRoot.parent = bodyPivot;

  // Normalize handedness/facing: inspect GLB nodes.
  // ferrari.glb faces -Z in Three.js (right-handed). Babylon's glTF loader converts RH->LH by negating Z on __root__.
  // Rotate bodyPivot children cleanly so car nose points toward +Z in car local space.
  const gltfInner = new TransformNode('ferrari_orient', scene);
  gltfInner.parent = bodyPivot;
  importedRoot.parent = gltfInner;
  gltfInner.rotation.y = Math.PI; // Nose points +Z (down the boulevard toward the skyline)

  // Compute exact wheel/chassis height and seat tires cleanly at y = 0
  scene.render();
  gltfInner.computeWorldMatrix(true);
  const allMeshes = result.meshes.filter((m): m is Mesh => m instanceof Mesh && m.getTotalVertices() > 0);
  let minY = Infinity;
  for (const m of allMeshes) {
    m.computeWorldMatrix(true);
    const b = m.getBoundingInfo().boundingBox;
    if (b.minimumWorld.y < minY) minY = b.minimumWorld.y;
  }
  if (isFinite(minY)) {
    gltfInner.position.y -= minY;
  }

  // Automotive metallic micro-flake normal map
  const flakeTex = new Texture(assetUrl('/assets/textures/car/flake_normal.png'), scene);
  flakeTex.uScale = 28;
  flakeTex.vScale = 28;
  flakeTex.level = 0.14;

  // --- Premium Multi-Layer Automotive PBR Materials ---
  const bodyMaterial = new PBRMaterial('car_paint_body', scene);
  bodyMaterial.albedoColor = Color3.FromHexString(initialPaint.hex);
  bodyMaterial.metallic = Math.min(0.68, initialPaint.metallic);
  bodyMaterial.roughness = Math.max(0.18, initialPaint.roughness);
  bodyMaterial.clearCoat.isEnabled = true;
  bodyMaterial.clearCoat.intensity = 1.0;
  bodyMaterial.clearCoat.roughness = initialPaint.clearCoatRoughness;
  bodyMaterial.clearCoat.indexOfRefraction = 1.52;
  bodyMaterial.environmentIntensity = 1.55;
  bodyMaterial.twoSidedLighting = true;
  bodyMaterial.backFaceCulling = false;

  const glassMaterial = new PBRMaterial('car_glass', scene);
  glassMaterial.albedoColor = new Color3(0.04, 0.06, 0.09);
  glassMaterial.metallic = 0.08;
  glassMaterial.roughness = 0.025;
  glassMaterial.alpha = 0.34;
  glassMaterial.transparencyMode = PBRMaterial.PBRMATERIAL_ALPHABLEND;
  glassMaterial.clearCoat.isEnabled = true;
  glassMaterial.clearCoat.intensity = 1.0;
  glassMaterial.clearCoat.roughness = 0.02;
  glassMaterial.environmentIntensity = 2.0;

  const rimMaterial = new PBRMaterial('car_rims_alloy', scene);
  rimMaterial.albedoColor = new Color3(0.84, 0.86, 0.89);
  rimMaterial.metallic = 0.94;
  rimMaterial.roughness = 0.16;
  rimMaterial.environmentIntensity = 1.5;

  const tireMaterial = new PBRMaterial('car_tire_rubber', scene);
  tireMaterial.albedoColor = new Color3(0.045, 0.047, 0.05);
  tireMaterial.metallic = 0.0;
  tireMaterial.roughness = 0.80;
  tireMaterial.environmentIntensity = 0.8;

  const brakeDiscMaterial = new PBRMaterial('car_brake_disc', scene);
  brakeDiscMaterial.albedoColor = new Color3(0.50, 0.52, 0.55);
  brakeDiscMaterial.metallic = 0.92;
  brakeDiscMaterial.roughness = 0.24;

  const caliperMaterial = new PBRMaterial('car_brake_caliper', scene);
  caliperMaterial.albedoColor = Color3.FromHexString(initialPaint.caliperHex);
  caliperMaterial.metallic = 0.45;
  caliperMaterial.roughness = 0.22;
  caliperMaterial.clearCoat.isEnabled = true;
  caliperMaterial.clearCoat.roughness = 0.05;

  const carbonMaterial = new PBRMaterial('car_carbon_fiber', scene);
  carbonMaterial.albedoColor = new Color3(0.06, 0.065, 0.075);
  carbonMaterial.metallic = 0.32;
  carbonMaterial.roughness = 0.30;
  carbonMaterial.clearCoat.isEnabled = true;
  carbonMaterial.clearCoat.intensity = 0.8;
  carbonMaterial.clearCoat.roughness = 0.07;

  const trimDarkMaterial = new PBRMaterial('car_trim_dark', scene);
  trimDarkMaterial.albedoColor = new Color3(0.055, 0.058, 0.065);
  trimDarkMaterial.metallic = 0.28;
  trimDarkMaterial.roughness = 0.44;

  const chromeMaterial = new PBRMaterial('car_chrome', scene);
  chromeMaterial.albedoColor = new Color3(0.92, 0.94, 0.96);
  chromeMaterial.metallic = 1.0;
  chromeMaterial.roughness = 0.05;
  chromeMaterial.environmentIntensity = 1.8;

  const leatherDarkMaterial = new PBRMaterial('car_leather_dark', scene);
  leatherDarkMaterial.albedoColor = new Color3(0.055, 0.056, 0.062);
  leatherDarkMaterial.metallic = 0.0;
  leatherDarkMaterial.roughness = 0.62;
  leatherDarkMaterial.sheen.isEnabled = true;
  leatherDarkMaterial.sheen.intensity = 0.3;

  const leatherAccentMaterial = new PBRMaterial('car_leather_charcoal', scene);
  leatherAccentMaterial.albedoColor = new Color3(0.09, 0.092, 0.10);
  leatherAccentMaterial.metallic = 0.0;
  leatherAccentMaterial.roughness = 0.56;
  leatherAccentMaterial.sheen.isEnabled = true;
  leatherAccentMaterial.sheen.intensity = 0.28;

  const headlightMat = new PBRMaterial('car_headlight_led', scene);
  headlightMat.albedoColor = new Color3(0.95, 0.97, 1.0);
  headlightMat.emissiveColor = new Color3(0.88, 0.93, 1.0);
  headlightMat.emissiveIntensity = 0.55;
  headlightMat.roughness = 0.1;
  headlightMat.metallic = 0.2;

  const taillightMat = new PBRMaterial('car_taillight_led', scene);
  taillightMat.albedoColor = new Color3(0.85, 0.04, 0.05);
  taillightMat.emissiveColor = new Color3(1.0, 0.06, 0.05);
  taillightMat.emissiveIntensity = 1.1;
  taillightMat.roughness = 0.12;
  taillightMat.metallic = 0.1;

  const shadowCasters: Mesh[] = [];

  // Re-assign upgraded PBR materials by glTF mesh/material name
  for (const m of allMeshes) {
    const n = m.name.toLowerCase();
    const mn = (m.material?.name || '').toLowerCase();
    // Avoid harsh self-shadow acne across curved single-sided body panels
    m.receiveShadows = false;

    if (n === 'body' || mn === 'body_color') {
      m.material = bodyMaterial;
      shadowCasters.push(m);
    } else if (n === 'glass' || mn === 'glass_gray' || mn === 'projector_glass') {
      m.material = glassMaterial;
    } else if (n.startsWith('rim_') || n === 'centre' || n === 'nuts') {
      m.material = rimMaterial;
    } else if (n === 'tire' || mn === 'tires') {
      m.material = tireMaterial;
      shadowCasters.push(m);
    } else if (n === 'brake' || n === 'brakes') {
      m.material = brakeDiscMaterial;
    } else if (n === 'yellow_trim' || mn === 'ferrari_yellow') {
      m.material = caliperMaterial;
    } else if (n.includes('carbon') || mn === 'carbon_fiber') {
      m.material = carbonMaterial;
    } else if (n === 'lights' || n === 'leds') {
      m.material = headlightMat;
    } else if (n === 'lights_red' || mn === 'taillight_glass') {
      m.material = taillightMat;
    } else if (n === 'chrome' || mn === 'metal_chrome') {
      m.material = chromeMaterial;
    } else if (n === 'leather' || n === 'steering_leather') {
      m.material = leatherDarkMaterial;
    } else if (n === 'interior_light') {
      m.material = leatherAccentMaterial;
    } else if (n === 'trim' || n === 'grills' || n === 'wipers' || n === 'plastic_gray' || n === 'interior_dark' || n === 'carpet' || n === 'blue') {
      m.material = trimDarkMaterial;
    } else if (n === 'metal' || n === 'steering_metal') {
      m.material = rimMaterial;
    }
  }

  // Locate wheel pivot transform nodes and steering wheel
  const findNodeByName = (name: string): TransformNode | null => {
    const allNodes: Node[] = [...result.transformNodes, ...result.meshes];
    const hit = allNodes.find((x) => x.name === name);
    return (hit as TransformNode) || null;
  };

  const wfl = findNodeByName('wheel_fl');
  const wfr = findNodeByName('wheel_fr');
  const wrl = findNodeByName('wheel_rl');
  const wrr = findNodeByName('wheel_rr');
  const steeringWheel = findNodeByName('steering_wheel');

  const wheelsFront = [wfl, wfr].filter((w): w is TransformNode => Boolean(w));
  const wheelsRear = [wrl, wrr].filter((w): w is TransformNode => Boolean(w));

  for (const sc of shadowCasters) {
    shadowGen.addShadowCaster(sc, true);
  }

  // Baked soft contact ambient-occlusion shadow directly beneath the supercar (ferrari_ao.png)
  const aoPlane = MeshBuilder.CreateGround('car_ao_shadow', { width: 2.68, height: 5.25 }, scene);
  aoPlane.parent = root;
  aoPlane.position.y = 0.018;
  aoPlane.position.z = 0.0;
  const aoMat = new PBRMaterial('car_ao_mat', scene);
  aoMat.albedoColor = new Color3(0, 0, 0);
  aoMat.unlit = true;
  const aoTex = new Texture(assetUrl('/assets/textures/ferrari_ao.png'), scene);
  aoTex.hasAlpha = true;
  // Convert white-to-black AO PNG into opacity alpha mask using inverted luma texture
  aoMat.opacityTexture = aoTex;
  aoMat.opacityTexture.getAlphaFromRGB = true;
  aoMat.alphaMode = 2; // ALPHA_COMBINE
  // Actually create an inverted alpha canvas so black center = opaque shadow, white border = transparent
  aoTex.dispose();
  const aoImg = new Image();
  aoImg.crossOrigin = 'anonymous';
  aoImg.src = assetUrl('/assets/textures/ferrari_ao.png');
  const aoDyn = new DynamicTexture('car_ao_dyn', { width: 512, height: 1024 }, scene, false);
  aoDyn.hasAlpha = true;
  const drawFallbackAO = () => {
    const ctx = aoDyn.getContext() as CanvasRenderingContext2D;
    ctx.clearRect(0, 0, 512, 1024);
    const g = ctx.createRadialGradient(256, 512, 60, 256, 512, 460);
    g.addColorStop(0, 'rgba(0,0,0,0.88)');
    g.addColorStop(0.55, 'rgba(0,0,0,0.48)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.save();
    ctx.scale(1.0, 1.0);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 512, 1024);
    ctx.restore();
    aoDyn.update();
  };
  drawFallbackAO();
  aoImg.onload = () => {
    const ctx = aoDyn.getContext() as CanvasRenderingContext2D;
    ctx.clearRect(0, 0, 512, 1024);
    ctx.drawImage(aoImg, 0, 0, 512, 1024);
    const imgData = ctx.getImageData(0, 0, 512, 1024);
    const d = imgData.data;
    for (let i = 0; i < d.length; i += 4) {
      const luma = d[i]; // white=255 (no shadow), black=0 (full shadow)
      d[i] = 0;
      d[i + 1] = 0;
      d[i + 2] = 0;
      d[i + 3] = Math.min(235, Math.max(0, Math.round((255 - luma) * 0.92)));
    }
    ctx.putImageData(imgData, 0, 0);
    aoDyn.update();
  };
  aoMat.albedoTexture = aoDyn;
  aoMat.useAlphaFromAlbedoTexture = true;
  aoPlane.material = aoMat;
  aoPlane.isPickable = false;
  aoPlane.renderingGroupId = 0;

  // Real Dual SpotLight Headlight Projectors (bright beams down night & wet roads!)
  const hlLeft = new SpotLight(
    'car_hl_left',
    new Vector3(-0.72, 0.72, 2.05),
    new Vector3(-0.04, -0.14, 1.0),
    0.72,
    8,
    scene
  );
  hlLeft.parent = bodyPivot;
  hlLeft.diffuse = new Color3(0.92, 0.96, 1.0);
  hlLeft.specular = new Color3(1.0, 1.0, 1.0);
  hlLeft.range = 65;
  hlLeft.intensity = 0;

  const hlRight = new SpotLight(
    'car_hl_right',
    new Vector3(0.72, 0.72, 2.05),
    new Vector3(0.04, -0.14, 1.0),
    0.72,
    8,
    scene
  );
  hlRight.parent = bodyPivot;
  hlRight.diffuse = new Color3(0.92, 0.96, 1.0);
  hlRight.specular = new Color3(1.0, 1.0, 1.0);
  hlRight.range = 65;
  hlRight.intensity = 0;

  // Driver cockpit camera anchor (left-hand drive Ferrari 458 Spider)
  const cockpitAnchor = new TransformNode('cockpit_anchor', scene);
  cockpitAnchor.parent = bodyPivot;
  cockpitAnchor.position.set(-0.36, 0.96, -0.02);

  // Subtle floating digital cluster mounted cleanly behind steering wheel for crisp cockpit telemetry
  const dashboardTex = new DynamicTexture('cockpit_dash_tex', { width: 512, height: 192 }, scene, false);
  dashboardTex.hasAlpha = true;
  const dashPlane = MeshBuilder.CreatePlane('cockpit_dash_screen', { width: 0.28, height: 0.105 }, scene);
  dashPlane.parent = bodyPivot;
  dashPlane.position.set(-0.355, 0.805, 0.45);
  dashPlane.rotation.x = 0.22;
  dashPlane.rotation.y = Math.PI;
  const dashMat = new PBRMaterial('cockpit_dash_mat', scene);
  dashMat.albedoTexture = dashboardTex;
  dashMat.emissiveTexture = dashboardTex;
  dashMat.emissiveIntensity = 1.6;
  dashMat.unlit = true;
  dashMat.useAlphaFromAlbedoTexture = true;
  dashPlane.material = dashMat;

  const updateDashboard = (speedKmh: number, gear: number, rpm: number, nitro: boolean) => {
    const ctx = dashboardTex.getContext() as CanvasRenderingContext2D;
    ctx.clearRect(0, 0, 512, 192);
    ctx.fillStyle = 'rgba(8, 12, 20, 0.92)';
    ctx.beginPath();
    ctx.roundRect(10, 10, 492, 172, 22);
    ctx.fill();
    ctx.strokeStyle = nitro ? '#38bdf8' : 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 4;
    ctx.stroke();

    // RPM bar
    const bars = 24;
    const filled = Math.round(Math.min(1, rpm / 9000) * bars);
    for (let i = 0; i < bars; i++) {
      ctx.fillStyle =
        i >= filled
          ? 'rgba(255,255,255,0.12)'
          : i > 18
          ? '#ff2d3d'
          : i > 13
          ? '#f59e0b'
          : nitro
          ? '#38bdf8'
          : '#22c55e';
      ctx.fillRect(36 + i * 18.5, 28, 13, 20);
    }

    // Speed
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 88px "Space Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText(String(Math.round(speedKmh)).padStart(3, '0'), 210, 138);
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.font = 'bold 22px "Outfit", sans-serif';
    ctx.fillText('KM/H', 210, 168);

    // Gear
    ctx.fillStyle = '#f59e0b';
    ctx.font = 'bold 92px "Space Mono", monospace';
    ctx.fillText(gear === 0 ? 'R' : String(gear), 415, 138);
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.font = 'bold 22px "Outfit", sans-serif';
    ctx.fillText('GEAR', 415, 168);

    dashboardTex.update();
  };
  updateDashboard(0, 1, 950, false);

  return {
    root,
    bodyPivot,
    steeringWheel,
    wheelsFront,
    wheelsRear,
    bodyMaterial,
    caliperMaterial,
    headlightMat,
    taillightMat,
    headlightSpots: [hlLeft, hlRight],
    shadowCasters,
    cockpitAnchor,
    dashboardTex,
    aoPlane,
    updateDashboard,
    setPaint: (preset: CarPaintPreset) => {
      bodyMaterial.albedoColor = Color3.FromHexString(preset.hex);
      bodyMaterial.metallic = Math.min(0.68, preset.metallic);
      bodyMaterial.roughness = Math.max(0.18, preset.roughness);
      bodyMaterial.clearCoat.roughness = preset.clearCoatRoughness;
      caliperMaterial.albedoColor = Color3.FromHexString(preset.caliperHex);
    },
    setLights: (headlightsOn: boolean, braking: boolean, boost = 0) => {
      headlightMat.emissiveIntensity = headlightsOn ? 3.2 : 0.35;
      hlLeft.intensity = headlightsOn ? 24 + boost * 8 : 0;
      hlRight.intensity = headlightsOn ? 24 + boost * 8 : 0;
      taillightMat.emissiveIntensity = braking ? 4.8 : headlightsOn ? 2.1 : 0.4;
    },
    setEnvironmentBoost: (intensity: number) => {
      bodyMaterial.environmentIntensity = intensity;
      glassMaterial.environmentIntensity = intensity * 1.28;
      rimMaterial.environmentIntensity = intensity * 0.96;
      chromeMaterial.environmentIntensity = intensity * 1.15;
    },
    setWetness: (wet: number) => {
      // Wet rain film deepens clearcoat reflection & lowers roughness slightly
      bodyMaterial.clearCoat.roughness = Math.max(0.015, 0.035 * (1 - wet * 0.55));
      tireMaterial.roughness = 0.78 - wet * 0.48;
      flakeTex.level = 0.14 * (1 - wet * 0.25);
    },
  };
}
