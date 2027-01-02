export type EnvironmentId = 'day' | 'sunset' | 'night' | 'rain';
export type CameraMode = 'chase' | 'cockpit' | 'orbit';
export type DeviceMode = 'pc' | 'mobile';
export type QualityTier = 'very-low' | 'low' | 'medium' | 'high' | 'ultra' | 'maximum';

export type DistrictId =
  | 'beachfront'
  | 'skyscrapers'
  | 'downtown'
  | 'shopping'
  | 'underground'
  | 'marina'
  | 'residential'
  | 'airport'
  | 'bridges'
  | 'beach'
  | 'mountains';

export interface DistrictInfo {
  id: DistrictId;
  name: string;
  shortName: string;
  spawn: [number, number, number]; // x, z, yawRad
  color: string;
}

export type CarBrand = 'lamborghini' | 'progen' | 'bugatti' | 'pagani' | 'legacy';

export type CarId =
  | 'ferrari458'
  | 'silviaS15'
  | 'r34Gtr'
  | 'porsche930'
  | 'carrera4s'
  | 'centenario'
  | 'mclarenP1';

export type EngineSoundType = 'v8' | 'v10' | 'v12' | 'w16' | 'flat6' | 'inline6' | 'hybrid';

export interface VehicleDamageState {
  overall: number; // 0..100 (100 = pristine)
  front: number; // 0..100
  rear: number; // 0..100
  left: number; // 0..100
  right: number; // 0..100
  engine: number; // 0..100
  suspension: number; // 0..100
  brokenHeadlightLeft: boolean;
  brokenHeadlightRight: boolean;
  brokenTaillightLeft: boolean;
  brokenTaillightRight: boolean;
  windshieldCrack: number; // 0..3
  repairCost: number;
}

export type WheelFinishId = 'silver' | 'gold' | 'obsidian' | 'bronze' | 'carbon';
export type SpoilerId = 'stock' | 'ducktail' | 'gt3' | 'hyper';
export type BodyKitId = 'stock' | 'street' | 'widebody';

export interface UpgradeLevels {
  engine: number; // 0..3
  turbo: number;
  brakes: number;
  suspension: number;
  tires: number;
  gearbox: number;
}

export type UpgradeKey = keyof UpgradeLevels;

export interface CarCustomization {
  paintId: string;
  wheelFinish: WheelFinishId;
  spoiler: SpoilerId;
  bodyKit: BodyKitId;
  caliperHex: string;
  upgrades: UpgradeLevels;
}

export interface CarSpec {
  id: CarId;
  brand: CarBrand;
  name: string;
  inspiredBy: string;
  category: 'Exotic' | 'Drift' | 'Tuner' | 'Classic Turbo' | 'Supercar' | 'Hypercar';
  modelPath: string;
  modelFile: string;
  targetLength: number;
  yawOffset?: number;
  price: number;
  unlockLevel: number;
  soundType: EngineSoundType;
  engineConfigLabel: string;
  soundPackId: '765lt' | 'gt3rs' | 'sto' | 'svj' | 'temerario' | 'turbos' | 'chiron' | 'huayra' | 'user_lambo';
  audioSourceLabel: string;
  redlineRpm: number;
  licenseCredit: string;
  baseStats: {
    topSpeedKmh: number;
    accel: number; // 0..100 visual + physics scale
    handling: number;
    braking: number;
    drift: number;
  };
  weightKg: number;
  gears: number[]; // km/h bands
  defaultPaintId: string;
  hasBakedAOMap?: boolean;
}

export interface CarPaintPreset {
  id: string;
  name: string;
  hex: string;
  caliperHex: string;
  metallic: number;
  roughness: number;
  clearCoatRoughness: number;
}

export const CAR_PAINT_PRESETS: CarPaintPreset[] = [
  { id: 'rosso', name: 'Rosso Vice', hex: '#d91420', caliperHex: '#f5be0b', metallic: 0.62, roughness: 0.24, clearCoatRoughness: 0.03 },
  { id: 'verde', name: 'Verde Emerald', hex: '#18a53b', caliperHex: '#f5b800', metallic: 0.78, roughness: 0.24, clearCoatRoughness: 0.03 },
  { id: 'papaya', name: 'Papaya Spark', hex: '#e85d0a', caliperHex: '#18181b', metallic: 0.74, roughness: 0.26, clearCoatRoughness: 0.035 },
  { id: 'azure', name: 'Miami Cobalt', hex: '#0d56b8', caliperHex: '#ef4444', metallic: 0.80, roughness: 0.23, clearCoatRoughness: 0.03 },
  { id: 'pearl', name: 'Bianco Pearl', hex: '#eceef2', caliperHex: '#d91627', metallic: 0.45, roughness: 0.22, clearCoatRoughness: 0.025 },
  { id: 'stealth', name: 'Stealth Satin', hex: '#23272f', caliperHex: '#22d3ee', metallic: 0.85, roughness: 0.46, clearCoatRoughness: 0.22 },
  { id: 'gold', name: 'Solaris Gold', hex: '#d4a017', caliperHex: '#111827', metallic: 0.88, roughness: 0.22, clearCoatRoughness: 0.03 },
  { id: 'violet', name: 'Ultraviolet', hex: '#6d28d9', caliperHex: '#facc15', metallic: 0.82, roughness: 0.24, clearCoatRoughness: 0.03 },
];

export type RaceMode = 'street' | 'highway' | 'drift' | 'timetrial';
export type RaceId = 'street_underground' | 'highway_vice' | 'drift_marina' | 'trial_airport' | 'trial_ridge';

export interface RaceDefinition {
  id: RaceId;
  name: string;
  mode: RaceMode;
  districtId: DistrictId;
  description: string;
  rewardCash: number;
  rewardXp: number;
  timeLimitSec?: number;
  goldTimeSec?: number;
  targetDriftPts?: number;
  rivalsCount: number;
  waypoints: Array<[number, number]>; // [x, z]
  color: string;
}

export interface RaceRivalMarker {
  x: number;
  z: number;
  yaw: number;
  color: string;
  name: string;
}

export interface RaceStatus {
  active: boolean;
  raceId: RaceId | null;
  raceName: string;
  mode: RaceMode | null;
  countdown: number; // >0 = 3..2..1 countdown
  elapsedSec: number;
  timeLimitSec: number;
  checkpointIndex: number;
  totalCheckpoints: number;
  nextWaypoint: [number, number] | null;
  position: number;
  totalRacers: number;
  driftScore: number;
  driftCombo: number;
  finished: boolean;
  resultMedal: 'GOLD' | 'SILVER' | 'BRONZE' | 'WIN' | 'FINISH' | null;
  resultCash: number;
  resultXp: number;
  rivals: RaceRivalMarker[];
}

export interface ManualGraphicsSettings {
  textureQuality: 'low' | 'medium' | 'high' | 'ultra';
  shadowQuality: 'off' | 'low' | 'medium' | 'high' | 'ultra';
  reflectionQuality: 'off' | 'env' | 'planar-low' | 'planar-med' | 'planar-high';
  geometryDetail: 'low' | 'medium' | 'high';
  drawDistance: number; // 700..3600
  antiAliasing: 'off' | 'fxaa' | 'msaa2' | 'msaa4';
  ambientOcclusion: 'off' | 'contact' | 'ssao';
  bloom: boolean;
  volumetricFog: boolean;
  particleQuality: 'low' | 'medium' | 'high' | 'ultra';
  rainQuality: 'off' | 'light' | 'heavy' | 'storm';
  resolutionScale: number; // 0.5..1.5
  postProcessing: boolean;
}

export interface ProgressionState {
  money: number;
  xp: number;
  level: number;
  ownedCars: CarId[];
  selectedCarId: CarId;
  customizations: Partial<Record<CarId, CarCustomization>>;
  bestTimes: Partial<Record<RaceId, number>>;
  bestDrift: Partial<Record<RaceId, number>>;
  racesWon: number;
}

export interface TelemetryData {
  speedKmh: number;
  gear: number;
  rpm: number;
  braking: boolean;
  absActive: boolean;
  drifting: boolean;
  driftAngleDeg: number;
  handbrake: boolean;
  headlights: boolean;
  nitro: boolean;
  nitroFuel: number; // 0..1
  steerAngle: number;
  gripFactor: number;
  surface: string;
  positionX: number;
  positionY: number;
  positionZ: number;
  yaw: number;
  districtId: DistrictId;
  districtName: string;
}

export interface PerfStats {
  backend: 'WebGPU' | 'WebGL2';
  gpuRenderer: string;
  preset: QualityTier;
  fps: number;
  frameTimeMs: number;
  drawCalls: number;
  activeMeshes: number;
  culledChunks: number;
  totalChunks: number;
  totalTriangles: number;
  texturesCount: number;
  resolution: string;
  dpr: number;
  adaptiveScale: number;
  shadowSize: number;
  mirrorActive: boolean;
  drawDistance: number;
  streamScale: number;
  frozenStaticMeshes: number;
  jsHeapMb: number | null;
  gpuMemoryNote: string;
  loadTimeMs: number;
  contextLost: boolean;
}

export interface DrivingInput {
  throttle: number;
  brake: number;
  steer: number;
  handbrake: boolean;
  nitro: boolean;
}

export interface ViceCoastSnapshot {
  telemetry: TelemetryData;
  perf: PerfStats;
  env: EnvironmentId;
  camera: CameraMode;
  paintId: string;
  loaded: boolean;
  loadProgress: number;
  loadStatus: string;
  inGarage: boolean;
  garagePreviewCarId: CarId;
  progression: ProgressionState;
  race: RaceStatus;
  gpsWaypoint: [number, number] | null;
  activeAudioLabel: string;
  eventNotice: string | null;
  damage: VehicleDamageState;
}

export const JAYU_YOUTUBE_URL = 'https://youtube.com/@jayugaming07?si=w1BmTJuivIXi8JIR';
