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
import { CAR_MAP, WHEEL_FINISHES } from './carCatalog';
import type {
  BodyKitId,
  CarCustomization,
  CarId,
  CarPaintPreset,
  SpoilerId,
  WheelFinishId,
} from '../types';

// Local Draco WASM decoder (zero external CDN requests)
DracoCompression.Configuration = {
  decoder: {
    wasmUrl: assetUrl('/draco/draco_wasm_wrapper_gltf.js'),
    wasmBinaryUrl: assetUrl('/draco/draco_decoder_gltf.wasm'),
    fallbackUrl: assetUrl('/draco/draco_decoder_gltf.js'),
  },
};

export interface HeroCarRig {
  carId: CarId;
  root: TransformNode;
  bodyPivot: TransformNode;
  steeringWheel: TransformNode | null;
  steeringWheelAxis: 'z' | 'y' | 'x';
  wheelsFront: TransformNode[];
  wheelsRear: TransformNode[];
  wheelSteerFront: TransformNode[];
  wheelSpinFront: TransformNode[];
  wheelSpinRear: TransformNode[];
  wheelbaseM: number;
  trackWidthM: number;
  boundsSize: { width: number; height: number; length: number };
  bodyMaterials: PBRMaterial[];
  rimMaterials: PBRMaterial[];
  caliperMaterials: PBRMaterial[];
  headlightMat: PBRMaterial;
  taillightMat: PBRMaterial;
  headlightSpots: SpotLight[];
  shadowCasters: Mesh[];
  cockpitAnchor: TransformNode;
  cockpitLocalOffset: Vector3;
  dashboardTex: DynamicTexture;
  aoPlane: Mesh;
  updateDashboard: (speedKmh: number, gear: number, rpm: number, nitro: boolean, absActive?: boolean) => void;
  applyCustomization: (paint: CarPaintPreset, custom: CarCustomization) => void;
  setPaint: (preset: CarPaintPreset) => void;
  setWheelFinish: (finish: WheelFinishId) => void;
  setCaliperColor: (hex: string) => void;
  setSpoiler: (id: SpoilerId) => void;
  setBodyKit: (id: BodyKitId) => void;
  setLights: (
    headlightsOn: boolean,
    braking: boolean,
    boost?: number,
    dmg?: { hlLeftOk?: boolean; hlRightOk?: boolean; tlOk?: boolean; flicker?: boolean }
  ) => void;
  setEnvironmentBoost: (intensity: number) => void;
  setWetness: (wet: number) => void;
  dispose: () => void;
}

export interface AiVehicleRig {
  root: TransformNode;
  wheels: TransformNode[];
  taillightMat: PBRMaterial;
  dispose: () => void;
}

const MCLAREN_PAINT_MATS = new Set(['.014', '.005', '.008', '.024', '.016', 'material.014', 'material.012', '.038', '.040']);

function makeContactAO(scene: Scene, root: TransformNode, useFerrariPng: boolean, width: number, length: number): Mesh {
  const aoPlane = MeshBuilder.CreateGround('car_ao_shadow', { width, height: length }, scene);
  aoPlane.parent = root;
  aoPlane.position.y = 0.018;
  aoPlane.isPickable = false;

  const aoDyn = new DynamicTexture(`car_ao_dyn_${Math.random()}`, { width: 256, height: 512 }, scene, false);
  aoDyn.hasAlpha = true;

  const drawFallbackAO = () => {
    const ctx = aoDyn.getContext() as CanvasRenderingContext2D;
    ctx.clearRect(0, 0, 256, 512);
    const g = ctx.createRadialGradient(128, 256, 26, 128, 256, 224);
    g.addColorStop(0, 'rgba(0,0,0,0.88)');
    g.addColorStop(0.55, 'rgba(0,0,0,0.50)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 512);
    aoDyn.update();
  };
  drawFallbackAO();

  if (useFerrariPng) {
    const aoImg = new Image();
    aoImg.crossOrigin = 'anonymous';
    aoImg.src = assetUrl('/assets/textures/ferrari_ao.png');
    aoImg.onload = () => {
      try {
        const ctx = aoDyn.getContext() as CanvasRenderingContext2D;
        ctx.clearRect(0, 0, 256, 512);
        ctx.drawImage(aoImg, 0, 0, 256, 512);
        const imgData = ctx.getImageData(0, 0, 256, 512);
        const d = imgData.data;
        for (let i = 0; i < d.length; i += 4) {
          const luma = d[i];
          d[i] = 0;
          d[i + 1] = 0;
          d[i + 2] = 0;
          d[i + 3] = Math.min(235, Math.max(0, Math.round((255 - luma) * 0.92)));
        }
        ctx.putImageData(imgData, 0, 0);
        aoDyn.update();
      } catch {
        // Keep gradient fallback
      }
    };
  }

  const aoMat = new PBRMaterial(`car_ao_mat_${Math.random()}`, scene);
  aoMat.albedoTexture = aoDyn;
  aoMat.useAlphaFromAlbedoTexture = true;
  aoMat.unlit = true;
  aoPlane.material = aoMat;
  return aoPlane;
}

/** Measures bounding box of a list of meshes in their parent transform frame */
function measureBounds(meshes: Mesh[]): { min: Vector3; max: Vector3; size: Vector3; center: Vector3 } {
  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  for (const m of meshes) {
    m.computeWorldMatrix(true);
    const b = m.getBoundingInfo().boundingBox;
    minX = Math.min(minX, b.minimumWorld.x);
    minY = Math.min(minY, b.minimumWorld.y);
    minZ = Math.min(minZ, b.minimumWorld.z);
    maxX = Math.max(maxX, b.maximumWorld.x);
    maxY = Math.max(maxY, b.maximumWorld.y);
    maxZ = Math.max(maxZ, b.maximumWorld.z);
  }
  const min = new Vector3(minX, minY, minZ);
  const max = new Vector3(maxX, maxY, maxZ);
  return { min, max, size: max.subtract(min), center: min.add(max).scale(0.5) };
}

/** Builds visible 3D Spoiler attachments cleanly anchored to exact car rear deck */
function buildSpoilerParts(
  scene: Scene,
  parent: TransformNode,
  carbonMat: PBRMaterial,
  paintMat: PBRMaterial,
  halfW: number,
  rearZ: number,
  deckY: number
): Record<SpoilerId, TransformNode> {
  const empty = new TransformNode('spoiler_stock', scene);
  empty.parent = parent;

  const duck = new TransformNode('spoiler_ducktail', scene);
  duck.parent = parent;
  const lip = MeshBuilder.CreateBox('sp_duck_lip', { width: halfW * 1.62, height: 0.11, depth: 0.24 }, scene);
  lip.position.set(0, deckY + 0.04, rearZ + 0.14);
  lip.rotation.x = -0.45;
  lip.material = carbonMat;
  lip.parent = duck;

  const gt3 = new TransformNode('spoiler_gt3', scene);
  gt3.parent = parent;
  const blade = MeshBuilder.CreateBox('sp_gt3_blade', { width: halfW * 1.62, height: 0.048, depth: 0.28 }, scene);
  blade.position.set(0, deckY + 0.19, rearZ + 0.18);
  blade.rotation.x = 0.12;
  blade.material = carbonMat;
  blade.parent = gt3;
  for (const s of [-1, 1]) {
    const pylon = MeshBuilder.CreateBox(`sp_gt3_py_${s}`, { width: 0.04, height: 0.22, depth: 0.12 }, scene);
    pylon.position.set(s * halfW * 0.44, deckY + 0.08, rearZ + 0.22);
    pylon.rotation.x = 0.22;
    pylon.material = carbonMat;
    pylon.parent = gt3;
    const ep = MeshBuilder.CreateBox(`sp_gt3_ep_${s}`, { width: 0.025, height: 0.16, depth: 0.34 }, scene);
    ep.position.set(s * halfW * 0.81, deckY + 0.19, rearZ + 0.18);
    ep.material = paintMat;
    ep.parent = gt3;
  }

  const hyper = new TransformNode('spoiler_hyper', scene);
  hyper.parent = parent;
  const bladeLow = MeshBuilder.CreateBox('sp_hyp_low', { width: halfW * 1.72, height: 0.048, depth: 0.32 }, scene);
  bladeLow.position.set(0, deckY + 0.24, rearZ + 0.16);
  bladeLow.rotation.x = 0.15;
  bladeLow.material = carbonMat;
  bladeLow.parent = hyper;
  const bladeHi = MeshBuilder.CreateBox('sp_hyp_hi', { width: halfW * 1.72, height: 0.04, depth: 0.18 }, scene);
  bladeHi.position.set(0, deckY + 0.34, rearZ + 0.08);
  bladeHi.rotation.x = 0.26;
  bladeHi.material = carbonMat;
  bladeHi.parent = hyper;
  for (const s of [-1, 1]) {
    const p1 = MeshBuilder.CreateBox(`sp_hyp_py_${s}`, { width: 0.045, height: 0.32, depth: 0.14 }, scene);
    p1.position.set(s * halfW * 0.40, deckY + 0.11, rearZ + 0.22);
    p1.rotation.x = 0.24;
    p1.material = carbonMat;
    p1.parent = hyper;
    const ep = MeshBuilder.CreateBox(`sp_hyp_ep_${s}`, { width: 0.03, height: 0.24, depth: 0.38 }, scene);
    ep.position.set(s * halfW * 0.86, deckY + 0.27, rearZ + 0.14);
    ep.material = paintMat;
    ep.parent = hyper;
  }

  return { stock: empty, ducktail: duck, gt3, hyper };
}

/** Builds visible 3D Body Kit aero parts (splitter, side skirts, canards, rear diffuser fins) */
function buildBodyKitParts(
  scene: Scene,
  parent: TransformNode,
  carbonMat: PBRMaterial,
  halfW: number,
  frontZ: number,
  rearZ: number
): Record<BodyKitId, TransformNode> {
  const empty = new TransformNode('bk_stock', scene);
  empty.parent = parent;

  const street = new TransformNode('bk_street', scene);
  street.parent = parent;
  const splitter = MeshBuilder.CreateBox('bk_splitter', { width: halfW * 1.98, height: 0.045, depth: 0.38 }, scene);
  splitter.position.set(0, 0.11, frontZ - 0.05);
  splitter.material = carbonMat;
  splitter.parent = street;
  for (const s of [-1, 1]) {
    const skirt = MeshBuilder.CreateBox(`bk_skirt_${s}`, { width: 0.16, height: 0.05, depth: Math.abs(frontZ - rearZ) * 0.52 }, scene);
    skirt.position.set(s * (halfW + 0.04), 0.12, 0);
    skirt.material = carbonMat;
    skirt.parent = street;
  }

  const wide = new TransformNode('bk_widebody', scene);
  wide.parent = parent;
  const wSplit = MeshBuilder.CreateBox('bk_w_splitter', { width: halfW * 2.16, height: 0.055, depth: 0.48 }, scene);
  wSplit.position.set(0, 0.10, frontZ - 0.02);
  wSplit.material = carbonMat;
  wSplit.parent = wide;
  for (const s of [-1, 1]) {
    const wSkirt = MeshBuilder.CreateBox(`bk_w_skirt_${s}`, { width: 0.24, height: 0.06, depth: Math.abs(frontZ - rearZ) * 0.56 }, scene);
    wSkirt.position.set(s * (halfW + 0.09), 0.11, 0);
    wSkirt.material = carbonMat;
    wSkirt.parent = wide;
    const canard = MeshBuilder.CreateBox(`bk_canard_${s}`, { width: 0.16, height: 0.035, depth: 0.34 }, scene);
    canard.position.set(s * (halfW + 0.05), 0.28, frontZ - 0.28);
    canard.rotation.set(0.22, s * 0.2, s * -0.18);
    canard.material = carbonMat;
    canard.parent = wide;
  }
  const diffBase = MeshBuilder.CreateBox('bk_diff', { width: halfW * 1.56, height: 0.05, depth: 0.34 }, scene);
  diffBase.position.set(0, 0.14, rearZ + 0.06);
  diffBase.material = carbonMat;
  diffBase.parent = wide;
  for (const fx of [-0.52, -0.26, 0, 0.26, 0.52]) {
    const fin = MeshBuilder.CreateBox(`bk_fin_${fx}`, { width: 0.03, height: 0.22, depth: 0.34 }, scene);
    fin.position.set(fx * halfW * 0.9, 0.22, rearZ + 0.08);
    fin.material = carbonMat;
    fin.parent = wide;
  }

  return { stock: empty, street, widebody: wide };
}

export async function loadVehicle(
  scene: Scene,
  shadowGen: ShadowGenerator,
  carId: CarId,
  initialPaint: CarPaintPreset,
  initialCustom: CarCustomization,
  onProgress?: (msg: string) => void
): Promise<HeroCarRig> {
  const spec = CAR_MAP[carId];
  onProgress?.(`Loading ${spec.name}...`);

  const root = new TransformNode(`hero_car_${carId}_root`, scene);
  const bodyPivot = new TransformNode(`hero_car_${carId}_pivot`, scene);
  bodyPivot.parent = root;

  const result = await SceneLoader.ImportMeshAsync('', spec.modelPath, spec.modelFile, scene);
  const importedRoot = result.meshes[0];
  const orient = new TransformNode(`${carId}_orient`, scene);
  orient.parent = bodyPivot;
  importedRoot.parent = orient;

  const allMeshes = result.meshes.filter((m): m is Mesh => m instanceof Mesh && m.getTotalVertices() > 0);
  const allNodes: Node[] = [...result.transformNodes, ...result.meshes];

  // Auto-detect orientation & scale cleanly to spec.targetLength (m) with nose pointing +Z
  orient.computeWorldMatrix(true);
  const rawBounds = measureBounds(allMeshes);
  const rawLenZ = rawBounds.size.z;
  const rawLenX = rawBounds.size.x;
  const longest = Math.max(rawLenZ, rawLenX, 0.01);
  const scale = spec.targetLength / longest;

  let baseYaw = spec.yawOffset ?? 0;
  if (spec.yawOffset === undefined) {
    if (rawLenX > rawLenZ * 1.2) baseYaw = Math.PI / 2;
    else baseYaw = 0; // Standardized cars from hunghdvn/car-racing face +Z or check wheels below
  }

  orient.scaling.setAll(scale);
  orient.rotation.y = baseYaw;
  orient.computeWorldMatrix(true);

  const scaledBounds = measureBounds(allMeshes);
  orient.position.set(
    -scaledBounds.center.x,
    -scaledBounds.min.y,
    -scaledBounds.center.z
  );
  orient.computeWorldMatrix(true);

  const finalBounds = measureBounds(allMeshes);

  // Locate wheel pivot nodes (supports both ferrari.glb & standardized wheel-*-lr & mclaren WHEELS_*)
  const findNode = (names: string[]): TransformNode | null => {
    for (const n of names) {
      const hit = allNodes.find((x) => x.name === n || x.name.toLowerCase() === n.toLowerCase());
      if (hit) return hit as TransformNode;
    }
    return null;
  };

  let steeringWheel = findNode(['steering_wheel', 'movsteer_1.0_7']);
  let wheelsFront: TransformNode[] = [];
  let wheelsRear: TransformNode[] = [];

  if (carId === 'ferrari458') {
    wheelsFront = [findNode(['wheel_fl']), findNode(['wheel_fr'])].filter((x): x is TransformNode => Boolean(x));
    wheelsRear = [findNode(['wheel_rl']), findNode(['wheel_rr'])].filter((x): x is TransformNode => Boolean(x));
  } else if (carId === 'mclarenP1') {
    const ws = ['WHEELS_11.001', 'WHEELS_11.003', 'WHEELS_11.004', 'WHEELS_11.005']
      .map((n) => findNode([n]))
      .filter((x): x is TransformNode => Boolean(x));
    ws.forEach((w) => {
      const pos = w.getAbsolutePosition();
      if (pos.z >= 0) wheelsFront.push(w);
      else wheelsRear.push(w);
    });
  } else {
    wheelsFront = [findNode(['wheel-fl-lr']), findNode(['wheel-fr-lr'])].filter((x): x is TransformNode => Boolean(x));
    wheelsRear = [findNode(['wheel-rl-lr']), findNode(['wheel-rr-lr'])].filter((x): x is TransformNode => Boolean(x));
  }

  // Remove baked rotationQuaternion on steering wheel so local spin works smoothly
  if (steeringWheel && steeringWheel.rotationQuaternion) {
    const euler = steeringWheel.rotationQuaternion.toEulerAngles();
    steeringWheel.rotationQuaternion = null;
    steeringWheel.rotation.copyFrom(euler);
  }
  const steeringWheelAxis: 'z' | 'y' | 'x' = carId === 'ferrari458' ? 'y' : 'z';

  // Helper: wrap a wheel node (and any children) in exact wheel-center steerPivot -> spinPivot under bodyPivot
  // Fixes BOTH quaternion-locked glTF wheels (Ferrari) AND origin-at-0,0,0 wheels (Centenario/Porsche/R34/S15/McLaren)!
  const wrapWheel = (node: TransformNode, label: string): { steer: TransformNode; spin: TransformNode; localPos: Vector3 } => {
    const childMeshes = [
      ...(node instanceof Mesh && node.getTotalVertices() > 0 ? [node] : []),
      ...node.getChildMeshes(false).filter((m): m is Mesh => m instanceof Mesh && m.getTotalVertices() > 0),
    ];
    bodyPivot.computeWorldMatrix(true);
    const center = childMeshes.length > 0 ? measureBounds(childMeshes).center : node.getAbsolutePosition().clone();
    const invParent = bodyPivot.getWorldMatrix().clone().invert();
    const localCenter = Vector3.TransformCoordinates(center, invParent);

    const steer = new TransformNode(`steer_${carId}_${label}`, scene);
    steer.parent = bodyPivot;
    steer.position.copyFrom(localCenter);

    const spin = new TransformNode(`spin_${carId}_${label}`, scene);
    spin.parent = steer;
    spin.position.set(0, 0, 0);

    node.setParent(spin);
    return { steer, spin, localPos: localCenter };
  };

  // Sort front & rear wheels left-to-right (x < 0 left, x > 0 right)
  const frontWrapped = wheelsFront.map((w, i) => wrapWheel(w, `f${i}`)).sort((a, b) => a.localPos.x - b.localPos.x);
  const rearWrapped = wheelsRear.map((w, i) => wrapWheel(w, `r${i}`)).sort((a, b) => a.localPos.x - b.localPos.x);
  const wheelSteerFront = frontWrapped.map((w) => w.steer);
  const wheelSpinFront = frontWrapped.map((w) => w.spin);
  const wheelSpinRear = rearWrapped.map((w) => w.spin);

  const wheelbaseM =
    frontWrapped.length > 0 && rearWrapped.length > 0
      ? Math.max(2.1, Math.abs(frontWrapped[0].localPos.z - rearWrapped[0].localPos.z))
      : 2.65;
  const trackWidthM =
    frontWrapped.length >= 2
      ? Math.max(1.3, Math.abs(frontWrapped[1].localPos.x - frontWrapped[0].localPos.x))
      : 1.68;

  // Build upgraded automotive PBR materials
  const bodyMaterial = new PBRMaterial(`paint_${carId}`, scene);
  bodyMaterial.albedoColor = Color3.FromHexString(initialPaint.hex);
  bodyMaterial.metallic = Math.min(0.76, initialPaint.metallic);
  bodyMaterial.roughness = Math.max(0.18, initialPaint.roughness);
  bodyMaterial.clearCoat.isEnabled = true;
  bodyMaterial.clearCoat.intensity = 1.0;
  bodyMaterial.clearCoat.roughness = initialPaint.clearCoatRoughness;
  bodyMaterial.clearCoat.indexOfRefraction = 1.52;
  bodyMaterial.environmentIntensity = 1.55;
  bodyMaterial.twoSidedLighting = carId === 'ferrari458';
  bodyMaterial.backFaceCulling = carId !== 'ferrari458';

  const glassMaterial = new PBRMaterial(`glass_${carId}`, scene);
  glassMaterial.albedoColor = new Color3(0.04, 0.06, 0.09);
  glassMaterial.metallic = 0.1;
  glassMaterial.roughness = 0.03;
  glassMaterial.alpha = 0.36;
  glassMaterial.transparencyMode = PBRMaterial.PBRMATERIAL_ALPHABLEND;
  glassMaterial.clearCoat.isEnabled = true;
  glassMaterial.clearCoat.intensity = 1.0;
  glassMaterial.clearCoat.roughness = 0.02;
  glassMaterial.environmentIntensity = 2.0;

  const rimMaterial = new PBRMaterial(`rim_${carId}`, scene);
  rimMaterial.albedoColor = new Color3(0.84, 0.86, 0.89);
  rimMaterial.metallic = 0.94;
  rimMaterial.roughness = 0.16;
  rimMaterial.environmentIntensity = 1.5;

  const tireMaterial = new PBRMaterial(`tire_${carId}`, scene);
  tireMaterial.albedoColor = new Color3(0.045, 0.047, 0.05);
  tireMaterial.metallic = 0.0;
  tireMaterial.roughness = 0.80;

  const caliperMaterial = new PBRMaterial(`caliper_${carId}`, scene);
  caliperMaterial.albedoColor = Color3.FromHexString(initialCustom.caliperHex);
  caliperMaterial.metallic = 0.48;
  caliperMaterial.roughness = 0.22;
  caliperMaterial.clearCoat.isEnabled = true;
  caliperMaterial.clearCoat.roughness = 0.05;

  const carbonMaterial = new PBRMaterial(`carbon_${carId}`, scene);
  carbonMaterial.albedoColor = new Color3(0.055, 0.06, 0.072);
  carbonMaterial.metallic = 0.34;
  carbonMaterial.roughness = 0.28;
  carbonMaterial.clearCoat.isEnabled = true;
  carbonMaterial.clearCoat.intensity = 0.85;
  carbonMaterial.clearCoat.roughness = 0.06;

  const trimDarkMaterial = new PBRMaterial(`trim_${carId}`, scene);
  trimDarkMaterial.albedoColor = new Color3(0.055, 0.058, 0.065);
  trimDarkMaterial.metallic = 0.28;
  trimDarkMaterial.roughness = 0.44;

  const chromeMaterial = new PBRMaterial(`chrome_${carId}`, scene);
  chromeMaterial.albedoColor = new Color3(0.92, 0.94, 0.96);
  chromeMaterial.metallic = 1.0;
  chromeMaterial.roughness = 0.05;

  const brakeDiscMaterial = new PBRMaterial(`disc_${carId}`, scene);
  brakeDiscMaterial.albedoColor = new Color3(0.50, 0.52, 0.55);
  brakeDiscMaterial.metallic = 0.92;
  brakeDiscMaterial.roughness = 0.24;

  const leatherDarkMaterial = new PBRMaterial(`leather_${carId}`, scene);
  leatherDarkMaterial.albedoColor = new Color3(0.055, 0.056, 0.062);
  leatherDarkMaterial.roughness = 0.62;

  const headlightMat = new PBRMaterial(`hl_${carId}`, scene);
  headlightMat.albedoColor = new Color3(0.95, 0.97, 1.0);
  headlightMat.emissiveColor = new Color3(0.88, 0.94, 1.0);
  headlightMat.emissiveIntensity = 0.65;

  const taillightMat = new PBRMaterial(`tl_${carId}`, scene);
  taillightMat.albedoColor = new Color3(0.85, 0.04, 0.05);
  taillightMat.emissiveColor = new Color3(1.0, 0.06, 0.05);
  taillightMat.emissiveIntensity = 1.1;

  const bodyMaterials: PBRMaterial[] = [bodyMaterial];
  const rimMaterials: PBRMaterial[] = [rimMaterial];
  const caliperMaterials: PBRMaterial[] = [caliperMaterial];
  const shadowCasters: Mesh[] = [];

  for (const m of allMeshes) {
    const n = m.name.toLowerCase();
    const mn = (m.material?.name || '').toLowerCase();
    m.receiveShadows = false;

    if (carId === 'ferrari458') {
      if (n === 'body' || mn === 'body_color') {
        m.material = bodyMaterial;
        shadowCasters.push(m);
      } else if (n === 'glass' || mn === 'glass_gray' || mn === 'projector_glass') {
        m.material = glassMaterial;
      } else if (n.startsWith('rim_') || n === 'centre' || n === 'nuts' || n === 'metal' || n === 'steering_metal') {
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
      } else if (n === 'leather' || n === 'steering_leather' || n === 'interior_light') {
        m.material = leatherDarkMaterial;
      } else if (n === 'trim' || n === 'grills' || n === 'wipers' || n === 'plastic_gray' || n === 'interior_dark' || n === 'carpet' || n === 'blue') {
        m.material = trimDarkMaterial;
      }
    } else if (carId === 'mclarenP1') {
      if (MCLAREN_PAINT_MATS.has(mn)) {
        m.material = bodyMaterial;
        shadowCasters.push(m);
      } else if (mn === '.004') {
        m.material = glassMaterial;
      } else if (mn === 'crbn_jante.002') {
        m.material = rimMaterial;
      } else if (mn === '.030') {
        m.material = taillightMat;
      } else {
        shadowCasters.push(m);
      }
    } else {
      // Standardized GLB material hooks from hunghdvn/car-racing (centenario, 930, carrera, r34, s15)
      if (mn === 'paint-0') {
        m.material = bodyMaterial;
        shadowCasters.push(m);
      } else if (mn === 'caliper-paint' || n.includes('caliper')) {
        m.material = caliperMaterial;
      } else if (mn === 'brake-disc' || n.includes('brake')) {
        m.material = brakeDiscMaterial;
      } else if (mn.startsWith('glass')) {
        m.material = glassMaterial;
      } else if (mn === '930_rim' || mn === 'crbn_jante' || mn === 'blitz03' || mn === 'silver') {
        m.material = rimMaterial;
      } else if (mn === '930_tire' || mn === 'rubber' || mn === 'tire32' || mn === 'pneu.005') {
        m.material = tireMaterial;
        shadowCasters.push(m);
      } else {
        if (m.material instanceof PBRMaterial) {
          m.material.environmentIntensity = 1.25;
        }
        shadowCasters.push(m);
      }
    }
  }

  for (const sc of shadowCasters.slice(0, 28)) {
    shadowGen.addShadowCaster(sc, false);
  }

  // Contact AO shadow plane
  const aoPlane = makeContactAO(
    scene,
    root,
    Boolean(spec.hasBakedAOMap),
    finalBounds.size.x * 1.32,
    finalBounds.size.z * 1.15
  );

  // Build visible 3D Spoiler & Body Kit attachments anchored to car's exact dimensions
  const halfW = Math.max(0.84, finalBounds.size.x * 0.46);
  const frontZ = finalBounds.max.z;
  const rearZ = finalBounds.min.z;
  const deckY = Math.min(1.06, finalBounds.max.y * 0.72);

  const spoilers = buildSpoilerParts(scene, bodyPivot, carbonMaterial, bodyMaterial, halfW, rearZ, deckY);
  const bodyKits = buildBodyKitParts(scene, bodyPivot, carbonMaterial, halfW, frontZ, rearZ);

  // Headlight SpotLight projectors
  const hlLeft = new SpotLight(
    `hl_l_${carId}`,
    new Vector3(-halfW * 0.72, 0.72, frontZ - 0.12),
    new Vector3(-0.04, -0.14, 1.0),
    0.76,
    7,
    scene
  );
  hlLeft.parent = bodyPivot;
  hlLeft.diffuse = new Color3(0.92, 0.96, 1.0);
  hlLeft.range = 72;
  hlLeft.intensity = 0;

  const hlRight = new SpotLight(
    `hl_r_${carId}`,
    new Vector3(halfW * 0.72, 0.72, frontZ - 0.12),
    new Vector3(0.04, -0.14, 1.0),
    0.76,
    7,
    scene
  );
  hlRight.parent = bodyPivot;
  hlRight.diffuse = new Color3(0.92, 0.96, 1.0);
  hlRight.range = 72;
  hlRight.intensity = 0;

  // Cockpit anchor + live digital cluster
  const cockpitLocalOffset = new Vector3(carId === 'mclarenP1' ? 0 : -0.35, Math.min(1.08, finalBounds.max.y * 0.76), 0.05);
  const cockpitAnchor = new TransformNode(`cockpit_${carId}`, scene);
  cockpitAnchor.parent = bodyPivot;
  cockpitAnchor.position.copyFrom(cockpitLocalOffset);

  const dashboardTex = new DynamicTexture(`dash_${carId}`, { width: 512, height: 192 }, scene, false);
  dashboardTex.hasAlpha = true;
  const dashPlane = MeshBuilder.CreatePlane(`dash_screen_${carId}`, { width: 0.28, height: 0.105 }, scene);
  dashPlane.parent = bodyPivot;
  dashPlane.position.set(carId === 'mclarenP1' ? 0 : -0.35, Math.min(0.90, finalBounds.max.y * 0.63), 0.52);
  dashPlane.rotation.x = 0.22;
  dashPlane.rotation.y = Math.PI;
  const dashMat = new PBRMaterial(`dash_mat_${carId}`, scene);
  dashMat.albedoTexture = dashboardTex;
  dashMat.emissiveTexture = dashboardTex;
  dashMat.emissiveIntensity = 1.6;
  dashMat.unlit = true;
  dashMat.useAlphaFromAlbedoTexture = true;
  dashPlane.material = dashMat;

  const updateDashboard = (speedKmh: number, gear: number, rpm: number, nitro: boolean, absActive = false) => {
    const ctx = dashboardTex.getContext() as CanvasRenderingContext2D;
    ctx.clearRect(0, 0, 512, 192);
    ctx.fillStyle = 'rgba(8, 12, 20, 0.92)';
    ctx.beginPath();
    ctx.roundRect(10, 10, 492, 172, 22);
    ctx.fill();
    ctx.strokeStyle = absActive ? '#ef4444' : nitro ? '#38bdf8' : 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 4;
    ctx.stroke();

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

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 88px "Space Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText(String(Math.round(speedKmh)).padStart(3, '0'), 210, 138);
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.font = 'bold 22px "Outfit", sans-serif';
    ctx.fillText(absActive ? 'ABS ACTIVE' : 'KM/H', 210, 168);

    ctx.fillStyle = '#f59e0b';
    ctx.font = 'bold 92px "Space Mono", monospace';
    ctx.fillText(gear === 0 ? 'R' : String(gear), 415, 138);
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.font = 'bold 22px "Outfit", sans-serif';
    ctx.fillText('GEAR', 415, 168);
    dashboardTex.update();
  };
  updateDashboard(0, 1, 950, false);

  const setPaint = (preset: CarPaintPreset) => {
    for (const bm of bodyMaterials) {
      bm.albedoColor = Color3.FromHexString(preset.hex);
      bm.metallic = Math.min(0.84, preset.metallic);
      bm.roughness = Math.max(0.18, preset.roughness);
      bm.clearCoat.roughness = preset.clearCoatRoughness;
    }
  };
  const setWheelFinish = (finish: WheelFinishId) => {
    const wf = WHEEL_FINISHES.find((w) => w.id === finish) || WHEEL_FINISHES[0];
    for (const rm of rimMaterials) {
      rm.albedoColor = Color3.FromHexString(wf.hex);
      rm.metallic = wf.metallic;
      rm.roughness = wf.roughness;
    }
  };
  const setCaliperColor = (hex: string) => {
    for (const cm of caliperMaterials) {
      cm.albedoColor = Color3.FromHexString(hex);
    }
  };
  const setSpoiler = (id: SpoilerId) => {
    (Object.keys(spoilers) as SpoilerId[]).forEach((k) => {
      spoilers[k].setEnabled(k === id);
    });
  };
  const setBodyKit = (id: BodyKitId) => {
    (Object.keys(bodyKits) as BodyKitId[]).forEach((k) => {
      bodyKits[k].setEnabled(k === id);
    });
  };
  const applyCustomization = (paint: CarPaintPreset, custom: CarCustomization) => {
    setPaint(paint);
    setWheelFinish(custom.wheelFinish);
    setCaliperColor(custom.caliperHex);
    setSpoiler(custom.spoiler);
    setBodyKit(custom.bodyKit);
  };
  applyCustomization(initialPaint, initialCustom);

  return {
    carId,
    root,
    bodyPivot,
    steeringWheel,
    steeringWheelAxis,
    wheelsFront,
    wheelsRear,
    wheelSteerFront,
    wheelSpinFront,
    wheelSpinRear,
    wheelbaseM,
    trackWidthM,
    boundsSize: { width: finalBounds.size.x, height: finalBounds.size.y, length: finalBounds.size.z },
    bodyMaterials,
    rimMaterials,
    caliperMaterials,
    headlightMat,
    taillightMat,
    headlightSpots: [hlLeft, hlRight],
    shadowCasters,
    cockpitAnchor,
    cockpitLocalOffset,
    dashboardTex,
    aoPlane,
    updateDashboard,
    applyCustomization,
    setPaint,
    setWheelFinish,
    setCaliperColor,
    setSpoiler,
    setBodyKit,
    setLights: (headlightsOn: boolean, braking: boolean, boost = 0, dmg) => {
      const hlLeftOk = dmg?.hlLeftOk ?? true;
      const hlRightOk = dmg?.hlRightOk ?? true;
      const tlOk = dmg?.tlOk ?? true;
      const flick = dmg?.flicker ? 0.25 : 1.0;
      const anyHl = hlLeftOk || hlRightOk;
      headlightMat.emissiveIntensity = headlightsOn && anyHl ? 3.2 * (hlLeftOk && hlRightOk ? 1 : 0.55) * flick : anyHl ? 0.45 : 0.02;
      hlLeft.intensity = headlightsOn && hlLeftOk ? (11 + boost * 4) * flick : 0;
      hlRight.intensity = headlightsOn && hlRightOk ? (11 + boost * 4) * flick : 0;
      taillightMat.emissiveIntensity = !tlOk ? 0.04 : braking ? 5.0 : headlightsOn ? 2.1 : 0.55;
    },
    setEnvironmentBoost: (intensity: number) => {
      bodyMaterial.environmentIntensity = intensity;
      glassMaterial.environmentIntensity = intensity * 1.28;
      rimMaterial.environmentIntensity = intensity * 0.96;
      chromeMaterial.environmentIntensity = intensity * 1.15;
    },
    setWetness: (wet: number) => {
      bodyMaterial.clearCoat.roughness = Math.max(0.015, 0.035 * (1 - wet * 0.55));
      tireMaterial.roughness = 0.78 - wet * 0.48;
    },
    dispose: () => {
      hlLeft.dispose();
      hlRight.dispose();
      dashboardTex.dispose();
      root.dispose(false, true);
    },
  };
}

/** Loads a real high-detail CC BY 4.0 GLB vehicle for AI street race rivals */
export async function loadAiVehicle(
  scene: Scene,
  carId: CarId,
  paintHex: string,
  _unusedLegacyFlag: boolean,
  label: string
): Promise<AiVehicleRig> {
  const spec = CAR_MAP[carId];
  const root = new TransformNode(`ai_${label}_${Math.random().toString(36).slice(2, 6)}`, scene);

  const res = await SceneLoader.ImportMeshAsync('', spec.modelPath, spec.modelFile, scene);
  const orient = new TransformNode(`ai_orient_${label}`, scene);
  orient.parent = root;
  res.meshes[0].parent = orient;

  const meshes = res.meshes.filter((m): m is Mesh => m instanceof Mesh && m.getTotalVertices() > 0);
  orient.computeWorldMatrix(true);
  const b = measureBounds(meshes);
  const longest = Math.max(b.size.x, b.size.z, 0.01);
  const s = spec.targetLength / longest;
  orient.scaling.setAll(s);
  orient.rotation.y = spec.yawOffset ?? 0;
  orient.computeWorldMatrix(true);
  const b2 = measureBounds(meshes);
  orient.position.set(-b2.center.x, -b2.min.y, -b2.center.z);

  const paintMat = new PBRMaterial(`ai_paint_${label}`, scene);
  paintMat.albedoColor = Color3.FromHexString(paintHex);
  paintMat.metallic = 0.72;
  paintMat.roughness = 0.22;
  paintMat.clearCoat.isEnabled = true;
  paintMat.clearCoat.intensity = 0.9;
  paintMat.backFaceCulling = false;

  const taillightMat = new PBRMaterial(`ai_tl_${label}`, scene);
  taillightMat.albedoColor = new Color3(0.9, 0.06, 0.06);
  taillightMat.emissiveColor = new Color3(1.0, 0.08, 0.06);
  taillightMat.emissiveIntensity = 1.6;

  for (const m of meshes) {
    const mn = (m.material?.name || '').toLowerCase();
    const n = m.name.toLowerCase();
    if (mn === 'paint-0' || n === 'body' || mn === 'body_color') {
      m.material = paintMat;
    } else if (n === 'lights_red' || mn === 'taillight_glass') {
      m.material = taillightMat;
    }
  }

  return {
    root,
    wheels: [],
    taillightMat,
    dispose: () => {
      root.dispose(false, true);
    },
  };
}
