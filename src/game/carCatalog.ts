import { assetUrl } from './assetUrl';
import type {
  BodyKitId,
  CarCustomization,
  CarId,
  CarSpec,
  SpoilerId,
  UpgradeKey,
  WheelFinishId,
} from '../types';

export const SHOWROOM_BRANDS: Array<{ id: 'all' | 'progen' | 'bugatti' | 'lamborghini' | 'pagani' | 'legacy'; label: string; tagline: string }> = [
  { id: 'all', label: 'ALL', tagline: 'Full Supercar Vault' },
  { id: 'lamborghini', label: 'LAMBORGHINI', tagline: 'Naturally Aspirated V12' },
  { id: 'progen', label: 'PROGEN', tagline: 'Hybrid Hypercar Division' },
  { id: 'bugatti', label: 'BUGATTI', tagline: 'W16 Quad-Turbo Slot' },
  { id: 'pagani', label: 'PAGANI', tagline: 'Carbon Atelier Slot' },
  { id: 'legacy', label: 'LEGACY', tagline: 'Preserved Working Fleet' },
];

export const PENDING_BRAND_SLOTS: Array<{
  brand: 'bugatti' | 'pagani';
  plannedName: string;
  engineLabel: string;
  audioProfileId: 'bugattiChiron' | 'paganiHuayra';
  note: string;
}> = [
  {
    brand: 'bugatti',
    plannedName: 'Bugatti Hypercar Slot (Chiron / Tourbillon)',
    engineLabel: '8.0L Quad-Turbo W16 — Real CC BY 3.0 Chiron Audio LIVE',
    audioProfileId: 'bugattiChiron',
    note: 'Real Bugatti Chiron W16 multi-RPM WAV loops + rev clip are bundled & playable below! Drop a verified licensed GLB into /assets/models/cars/bugatti/ when ready.',
  },
  {
    brand: 'pagani',
    plannedName: 'Pagani Hypercar Slot (Huayra / Utopia)',
    engineLabel: '6.0L Twin-Turbo V12 — Real CC BY 3.0 Huayra Audio LIVE',
    audioProfileId: 'paganiHuayra',
    note: 'Real Pagani Huayra V12 multi-RPM WAV loops + rev clip are bundled & playable below! Drop a verified licensed GLB into /assets/models/cars/pagani/ when ready.',
  },
];

export const CAR_CATALOG: CarSpec[] = [
  {
    id: 'centenario',
    brand: 'lamborghini',
    name: 'Lamborghini Centenario LP 770-4',
    inspiredBy: 'Lamborghini V12 Hypercar',
    category: 'Hypercar',
    modelPath: assetUrl('/assets/models/cars/'),
    modelFile: 'centenario.glb',
    targetLength: 4.86,
    yawOffset: Math.PI,
    price: 380000,
    unlockLevel: 1,
    soundType: 'v12',
    engineConfigLabel: '6.5L NA V12 (L539)',
    soundPackId: 'user_lambo',
    audioSourceLabel: 'Supplied lambo.zip (mizanstock Lamborghini Urus 7.16s MP3 — single recording, not a full RPM bank)',
    redlineRpm: 8500,
    licenseCredit: 'Lamborghini Centenario LP 770-4 by SDC — CC BY 4.0',
    baseStats: { topSpeedKmh: 350, accel: 94, handling: 90, braking: 92, drift: 72 },
    weightKg: 1520,
    gears: [0, 58, 102, 152, 206, 260, 316, 405],
    defaultPaintId: 'gold',
  },
  {
    id: 'mclarenP1',
    brand: 'progen',
    name: 'Progen P1 GTR',
    inspiredBy: 'Progen Fictional Hybrid Hypercar (McLaren-inspired)',
    category: 'Hypercar',
    modelPath: assetUrl('/assets/models/cars/mclaren/'),
    modelFile: 'scene.gltf',
    targetLength: 4.68,
    price: 550000,
    unlockLevel: 2,
    soundType: 'hybrid',
    engineConfigLabel: '3.8L Twin-Turbo V8 + E-Motor',
    soundPackId: '765lt',
    audioSourceLabel: 'Real CC BY 3.0 McLaren 765LT/720S TT-V8 recording (Wikimedia Commons)',
    redlineRpm: 8500,
    licenseCredit: 'McLaren P1 GTR 2015 by LC Design — CC BY 4.0',
    baseStats: { topSpeedKmh: 368, accel: 98, handling: 97, braking: 98, drift: 68 },
    weightKg: 1440,
    gears: [0, 62, 110, 162, 218, 276, 336, 430],
    defaultPaintId: 'papaya',
  },
  {
    id: 'ferrari458',
    brand: 'legacy',
    name: 'Maranello 458 Spyder',
    inspiredBy: 'Ferrari-Inspired V8 (Preserved)',
    category: 'Exotic',
    modelPath: assetUrl('/assets/models/'),
    modelFile: 'ferrari.glb',
    targetLength: 4.53,
    yawOffset: Math.PI,
    price: 0,
    unlockLevel: 1,
    soundType: 'v8',
    engineConfigLabel: '4.5L Flat-Plane V8 (NA)',
    soundPackId: 'temerario',
    audioSourceLabel: 'APPROXIMATION: CC BY 3.0 flat-plane V8 pack (Temerario Novitec — dedicated Ferrari 458 recording missing)',
    redlineRpm: 9000,
    licenseCredit: 'Ferrari 458 Spider by vicent091036 — CC BY 4.0',
    baseStats: { topSpeedKmh: 315, accel: 78, handling: 82, braking: 84, drift: 70 },
    weightKg: 1430,
    gears: [0, 52, 92, 136, 182, 232, 280, 360],
    defaultPaintId: 'rosso',
    hasBakedAOMap: true,
  },
  {
    id: 'carrera4s',
    brand: 'legacy',
    name: 'Stuttgart 911 Carrera 4S',
    inspiredBy: 'Porsche-Inspired Modern (Preserved)',
    category: 'Supercar',
    modelPath: assetUrl('/assets/models/cars/'),
    modelFile: 'carrera.glb',
    targetLength: 4.52,
    yawOffset: Math.PI,
    price: 195000,
    unlockLevel: 3,
    soundType: 'flat6',
    engineConfigLabel: '3.0L High-Rev Flat-6',
    soundPackId: 'gt3rs',
    audioSourceLabel: 'Real CC BY 3.0 Porsche 911 GT3 RS flat-6 recording (Wikimedia Commons)',
    redlineRpm: 9000,
    licenseCredit: 'Porsche 911 Carrera 4S by Lionsharp Studios — CC BY-SA 4.0',
    baseStats: { topSpeedKmh: 310, accel: 85, handling: 92, braking: 90, drift: 76 },
    weightKg: 1510,
    gears: [0, 54, 94, 138, 186, 238, 286, 360],
    defaultPaintId: 'stealth',
  },
  {
    id: 'porsche930',
    brand: 'legacy',
    name: 'Stuttgart 930 Turbo',
    inspiredBy: 'Porsche-Inspired Classic (Preserved)',
    category: 'Classic Turbo',
    modelPath: assetUrl('/assets/models/cars/'),
    modelFile: '930.glb',
    targetLength: 4.38,
    yawOffset: Math.PI,
    price: 130000,
    unlockLevel: 2,
    soundType: 'flat6',
    engineConfigLabel: '3.3L Turbo Flat-6 (Air-Cooled)',
    soundPackId: 'turbos',
    audioSourceLabel: 'Real CC BY 3.0 Porsche 911 Turbo flat-6 recording (Wikimedia Commons)',
    redlineRpm: 6800,
    licenseCredit: 'Porsche 911 Turbo (930) by Lionsharp — CC BY 4.0',
    baseStats: { topSpeedKmh: 288, accel: 76, handling: 88, braking: 82, drift: 86 },
    weightKg: 1300,
    gears: [0, 50, 88, 130, 176, 225, 272, 335],
    defaultPaintId: 'pearl',
  },
  {
    id: 'r34Gtr',
    brand: 'legacy',
    name: 'Kuro GT-R Spec-V',
    inspiredBy: 'AWD Performance Legend (Preserved)',
    category: 'Tuner',
    modelPath: assetUrl('/assets/models/cars/'),
    modelFile: 'r34.glb',
    targetLength: 4.60,
    yawOffset: Math.PI,
    price: 85000,
    unlockLevel: 2,
    soundType: 'inline6',
    engineConfigLabel: '2.6L Twin-Turbo I6 (RB26DETT)',
    soundPackId: 'turbos',
    audioSourceLabel: 'MISSING RB26 I6 recording (temp duplicate placeholder: shares 911 Turbo pack)',
    redlineRpm: 8000,
    licenseCredit: 'Nissan Skyline GT-R R34 by Lexyc16 — CC BY 4.0',
    baseStats: { topSpeedKmh: 296, accel: 82, handling: 86, braking: 80, drift: 84 },
    weightKg: 1560,
    gears: [0, 48, 86, 128, 174, 224, 272, 345],
    defaultPaintId: 'azure',
  },
  {
    id: 'silviaS15',
    brand: 'legacy',
    name: 'Drift Silvia S15 Pro',
    inspiredBy: 'JDM Drift Coupe (Preserved)',
    category: 'Drift',
    modelPath: assetUrl('/assets/models/cars/'),
    modelFile: 's15.glb',
    targetLength: 4.45,
    yawOffset: Math.PI,
    price: 45000,
    unlockLevel: 1,
    soundType: 'inline6',
    engineConfigLabel: '2.0L Turbo Inline-4 (SR20DET)',
    soundPackId: 'sto',
    audioSourceLabel: 'MISSING SR20 I4 recording (temp mismatch placeholder: Huracán V10 pack — supply I4 audio)',
    redlineRpm: 7600,
    licenseCredit: 'Nissan Silvia S15 by autoNgraphic — CC BY 4.0',
    baseStats: { topSpeedKmh: 278, accel: 70, handling: 76, braking: 74, drift: 96 },
    weightKg: 1240,
    gears: [0, 44, 78, 118, 160, 206, 255, 325],
    defaultPaintId: 'papaya',
  },
];

export const CAR_MAP: Record<CarId, CarSpec> = Object.fromEntries(
  CAR_CATALOG.map((c) => [c.id, c])
) as Record<CarId, CarSpec>;

export const WHEEL_FINISHES: Array<{ id: WheelFinishId; name: string; hex: string; metallic: number; roughness: number; price: number }> = [
  { id: 'silver', name: 'Brushed Alloy', hex: '#d4d8de', metallic: 0.94, roughness: 0.16, price: 0 },
  { id: 'gold', name: 'Forged Gold', hex: '#d9a426', metallic: 0.92, roughness: 0.18, price: 6500 },
  { id: 'obsidian', name: 'Obsidian Matte', hex: '#181a1f', metallic: 0.65, roughness: 0.44, price: 5000 },
  { id: 'bronze', name: 'Track Bronze', hex: '#8b5e3c', metallic: 0.88, roughness: 0.24, price: 7000 },
  { id: 'carbon', name: 'Carbon Aero', hex: '#282c34', metallic: 0.45, roughness: 0.28, price: 11000 },
];

export const SPOILER_OPTIONS: Array<{ id: SpoilerId; name: string; desc: string; price: number; gripBonus: number }> = [
  { id: 'stock', name: 'Stock Clean', desc: 'Factory rear profile', price: 0, gripBonus: 0 },
  { id: 'ducktail', name: 'Carbon Ducktail', desc: '+4% Rear Grip', price: 8500, gripBonus: 0.04 },
  { id: 'gt3', name: 'GT3 Swan-Neck', desc: '+8% Downforce', price: 16500, gripBonus: 0.08 },
  { id: 'hyper', name: 'Active Hyper Wing', desc: '+12% Aero Grip', price: 28000, gripBonus: 0.12 },
];

export const BODYKIT_OPTIONS: Array<{ id: BodyKitId; name: string; desc: string; price: number; aeroBonus: number }> = [
  { id: 'stock', name: 'Factory Body', desc: 'Original lines', price: 0, aeroBonus: 0 },
  { id: 'street', name: 'Street Aero', desc: 'Splitter & skirts', price: 12000, aeroBonus: 0.04 },
  { id: 'widebody', name: 'Widebody GT', desc: 'Splitter, skirts & rear diffuser', price: 26000, aeroBonus: 0.09 },
];

export const UPGRADE_DEFS: Array<{ key: UpgradeKey; name: string; desc: string; costs: [number, number, number] }> = [
  { key: 'engine', name: 'Engine Block', desc: 'Top speed & horsepower', costs: [12000, 26000, 48000] },
  { key: 'turbo', name: 'Twin Turbo', desc: 'Acceleration & boost punch', costs: [15000, 32000, 58000] },
  { key: 'brakes', name: 'Carbon Brakes', desc: 'Stopping power & ABS response', costs: [9000, 19000, 36000] },
  { key: 'suspension', name: 'Coilover Rig', desc: 'Stability & tighter body roll', costs: [10000, 22000, 40000] },
  { key: 'tires', name: 'Semi-Slick Tires', desc: 'Corner grip & wet traction', costs: [11000, 24000, 44000] },
  { key: 'gearbox', name: 'Race Gearbox', desc: 'Faster shifts & gear ratios', costs: [13000, 28000, 50000] },
];

export const CALIPER_SWATCHES = ['#f5be0b', '#ef4444', '#22d3ee', '#22c55e', '#f97316', '#f8fafc', '#a855f7'];

export function createDefaultCustomization(carId: CarId): CarCustomization {
  const spec = CAR_MAP[carId];
  return {
    paintId: spec.defaultPaintId,
    wheelFinish: 'silver',
    spoiler: 'stock',
    bodyKit: 'stock',
    caliperHex: '#f5be0b',
    upgrades: { engine: 0, turbo: 0, brakes: 0, suspension: 0, tires: 0, gearbox: 0 },
  };
}

export function getEffectiveStats(spec: CarSpec, custom: CarCustomization) {
  const u = custom.upgrades;
  const sp = SPOILER_OPTIONS.find((s) => s.id === custom.spoiler)?.gripBonus || 0;
  const bk = BODYKIT_OPTIONS.find((b) => b.id === custom.bodyKit)?.aeroBonus || 0;
  const topSpeedKmh = Math.round(spec.baseStats.topSpeedKmh * (1 + u.engine * 0.055 + u.gearbox * 0.025 + u.turbo * 0.02));
  const accel = Math.min(100, Math.round(spec.baseStats.accel + u.turbo * 5.5 + u.engine * 3.5 + u.gearbox * 2.5));
  const handling = Math.min(100, Math.round(spec.baseStats.handling + u.suspension * 4.5 + u.tires * 4 + (sp + bk) * 45));
  const braking = Math.min(100, Math.round(spec.baseStats.braking + u.brakes * 6.5 + u.tires * 2.5));
  const drift = Math.min(100, Math.round(spec.baseStats.drift + u.turbo * 2 + u.suspension * 2));
  return { topSpeedKmh, accel, handling, braking, drift };
}
