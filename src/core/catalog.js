// Single source of truth for VICE COAST: BILLIONAIRE UNDERGROUND
// Original exotic supercar collection, customization, upgrades, races & persistent progression

export const YOUTUBE_CHANNEL_URL = 'https://youtube.com/@jayugaming07?si=w1BmTJuivIXi8JIR';

export const SUPERCAR_CATALOG = [
  {
    id: 'vortex_v12',
    name: 'VORTEX V12',
    inspiration: 'Italian Wedge V12',
    price: 0, // Starter car (unlocked!)
    archetype: 'wedge', // sharp angular Y-signature lights, rear wing
    defaultPaint: 'coral',
    stats: { speed: 86, accel: 84, handling: 82, braking: 83 },
    physics: { topSpeedMs: 88, torqueMult: 1.05, gripMult: 1.02, brakeMult: 1.0 },
    engine: { baseFreq: 52, maxFreq: 215, type: 'sawtooth', secondRatio: 1.5, name: '6.5L NA V12' },
    wingHeight: 1.18,
    noseLen: 2.28,
    rearLen: 2.24,
    widthScale: 1.0,
    roofHeight: 1.22,
  },
  {
    id: 'solaris_765',
    name: 'SOLARIS 765',
    inspiration: 'British Twin-Turbo Track',
    price: 180000,
    archetype: 'teardrop', // sculpted low nose, teardrop canopy, dual high exhaust
    defaultPaint: 'papaya',
    stats: { speed: 91, accel: 90, handling: 93, braking: 90 },
    physics: { topSpeedMs: 93, torqueMult: 1.16, gripMult: 1.14, brakeMult: 1.1 },
    engine: { baseFreq: 48, maxFreq: 196, type: 'sawtooth', secondRatio: 2.0, name: '4.0L TT V8' },
    wingHeight: 1.14,
    noseLen: 2.32,
    rearLen: 2.18,
    widthScale: 1.01,
    roofHeight: 1.18,
  },
  {
    id: 'apex_911',
    name: 'APEX 911 GT',
    inspiration: 'German Flat-6 Coupe',
    price: 210000,
    archetype: 'gt', // wide hips, taller swan-neck GT wing, twin oval headlights
    defaultPaint: 'pearl',
    stats: { speed: 85, accel: 89, handling: 95, braking: 96 },
    physics: { topSpeedMs: 86, torqueMult: 1.14, gripMult: 1.18, brakeMult: 1.18 },
    engine: { baseFreq: 58, maxFreq: 235, type: 'square', secondRatio: 1.98, name: '4.0L Flat-6' },
    wingHeight: 1.32,
    noseLen: 2.12,
    rearLen: 2.22,
    widthScale: 1.03,
    roofHeight: 1.26,
  },
  {
    id: 'corsa_488',
    name: 'CORSA 488',
    inspiration: 'Maranello Mid-Engine V8',
    price: 260000,
    archetype: 'sculpted', // sinuous curves, twin round rear lamps
    defaultPaint: 'rosso',
    stats: { speed: 90, accel: 91, handling: 90, braking: 89 },
    physics: { topSpeedMs: 92, torqueMult: 1.18, gripMult: 1.1, brakeMult: 1.08 },
    engine: { baseFreq: 54, maxFreq: 224, type: 'sawtooth', secondRatio: 1.99, name: '3.9L TT V8' },
    wingHeight: 1.05,
    noseLen: 2.24,
    rearLen: 2.2,
    widthScale: 1.02,
    roofHeight: 1.2,
  },
  {
    id: 'chiron_x',
    name: 'CHIRON X',
    inspiration: 'French Quad-Turbo W16',
    price: 520000,
    archetype: 'hyper', // ultra-wide C-line body, horseshoe grille, quad center exhaust
    defaultPaint: 'sapphire',
    stats: { speed: 99, accel: 95, handling: 88, braking: 92 },
    physics: { topSpeedMs: 108, torqueMult: 1.32, gripMult: 1.1, brakeMult: 1.14 },
    engine: { baseFreq: 42, maxFreq: 175, type: 'triangle', secondRatio: 2.5, name: '8.0L QT W16' },
    wingHeight: 1.08,
    noseLen: 2.3,
    rearLen: 2.34,
    widthScale: 1.07,
    roofHeight: 1.2,
  },
  {
    id: 'valkyrion_rs',
    name: 'VALKYRION RS',
    inspiration: 'Nordic Megacar',
    price: 850000,
    archetype: 'megacar', // wraparound visor canopy, active massive rear wing
    defaultPaint: 'gold',
    stats: { speed: 100, accel: 99, handling: 97, braking: 97 },
    physics: { topSpeedMs: 114, torqueMult: 1.42, gripMult: 1.22, brakeMult: 1.24 },
    engine: { baseFreq: 50, maxFreq: 245, type: 'sawtooth', secondRatio: 2.02, name: '5.0L TT V8' },
    wingHeight: 1.28,
    noseLen: 2.34,
    rearLen: 2.3,
    widthScale: 1.06,
    roofHeight: 1.14,
  },
];

export const PAINT_FINISHES = [
  { id: 'coral', label: 'Vice Coral', hex: 0xe64838, metalness: 0.7, roughness: 0.16, price: 0 },
  { id: 'rosso', label: 'Rosso Corsa', hex: 0xc91822, metalness: 0.68, roughness: 0.14, price: 5000 },
  { id: 'papaya', label: 'Solaris Papaya', hex: 0xff7315, metalness: 0.65, roughness: 0.16, price: 5000 },
  { id: 'gold', label: 'Billionaire Gold', hex: 0xdba52e, metalness: 0.88, roughness: 0.15, price: 12000 },
  { id: 'teal', label: 'Bay Turquoise', hex: 0x119eb0, metalness: 0.75, roughness: 0.16, price: 5000 },
  { id: 'sapphire', label: 'Midnight Sapphire', hex: 0x0f2f63, metalness: 0.86, roughness: 0.14, price: 8000 },
  { id: 'pearl', label: 'Arctic Pearl', hex: 0xf2f6fa, metalness: 0.42, roughness: 0.14, price: 4000 },
  { id: 'emerald', label: 'Emerald Carbon', hex: 0x146e50, metalness: 0.78, roughness: 0.16, price: 6000 },
  { id: 'stealth', label: 'Stealth Matte', hex: 0x1c2026, metalness: 0.25, roughness: 0.46, price: 10000 },
];

export const RIM_FINISHES = [
  { id: 'silver', label: 'Machined Silver', hex: 0xd8dfe6, metalness: 0.94, roughness: 0.18, price: 0 },
  { id: 'black', label: 'Satin Black', hex: 0x1c2026, metalness: 0.68, roughness: 0.34, price: 3000 },
  { id: 'bronze', label: 'Forged Bronze', hex: 0x9c764c, metalness: 0.88, roughness: 0.22, price: 5000 },
  { id: 'gold', label: 'Champagne Gold', hex: 0xd6b05c, metalness: 0.92, roughness: 0.2, price: 7500 },
];

export const NEON_COLORS = [
  { id: 'none', label: 'Off', hex: 0x000000, price: 0 },
  { id: 'cyan', label: 'Ocean Cyan', hex: 0x1ef2e0, price: 4000 },
  { id: 'coral', label: 'Vice Coral', hex: 0xff4b6e, price: 4000 },
  { id: 'gold', label: 'Gold Glow', hex: 0xffc645, price: 6000 },
  { id: 'blue', label: 'Neon Cobalt', hex: 0x2f8cff, price: 4000 },
  { id: 'white', label: 'Ice White', hex: 0xeaf6ff, price: 3500 },
];

export const UPGRADE_DEFS = [
  { id: 'engine', label: 'Engine', maxLevel: 3, costs: [15000, 32000, 60000], desc: 'Top speed & acceleration' },
  { id: 'turbo', label: 'Twin Turbo', maxLevel: 3, costs: [18000, 38000, 72000], desc: 'Explosive launch torque' },
  { id: 'tires', label: 'Slick Tires', maxLevel: 3, costs: [10000, 22000, 42000], desc: 'Cornering & launch grip' },
  { id: 'brakes', label: 'Carbon Brakes', maxLevel: 3, costs: [9000, 20000, 38000], desc: 'Shorter ABS stopping distance' },
  { id: 'suspension', label: 'Track Coilovers', maxLevel: 3, costs: [8000, 18000, 34000], desc: 'Sharper body stability' },
];

// 6 Underground Racing Events aligned precisely with our 4x4 km road network & bridges!
export const RACE_EVENTS = [
  {
    id: 'ocean_sprint',
    name: 'Ocean Drive Sprint',
    type: 'Street Race',
    reward: 35000,
    parTime: 26,
    timeOfDay: 'golden',
    startYaw: 0,
    checkpoints: [
      { x: 580, z: 320 },
      { x: 580, z: 120 },
      { x: 580, z: -120 },
      { x: 580, z: -380 },
      { x: 580, z: -660 },
      { x: 580, z: -900 },
      { x: 430, z: -900 },
    ],
  },
  {
    id: 'bridge_blitz',
    name: 'Vice Bridge Blitz',
    type: 'Highway Race',
    reward: 50000,
    parTime: 24,
    timeOfDay: 'golden',
    startYaw: Math.PI / 2,
    checkpoints: [
      { x: 430, z: 0 },
      { x: 200, z: 0 },
      { x: 0, z: 0 },
      { x: -200, z: 0 },
      { x: -430, z: 0 },
      { x: -710, z: 0 },
      { x: -1010, z: 0 },
      { x: -1330, z: 0 },
    ],
  },
  {
    id: 'downtown_midnight',
    name: 'Downtown Midnight',
    type: 'Checkpoint Run',
    reward: 65000,
    parTime: 36,
    timeOfDay: 'night',
    startYaw: 0,
    checkpoints: [
      { x: -430, z: 600 },
      { x: -430, z: 240 },
      { x: -430, z: -240 },
      { x: -430, z: -600 },
      { x: -710, z: -600 },
      { x: -710, z: -120 },
      { x: -710, z: 300 },
      { x: -710, z: 600 },
      { x: -430, z: 600 },
    ],
  },
  {
    id: 'south_beach_circuit',
    name: 'South Beach Circuit',
    type: 'Lap Race',
    reward: 75000,
    parTime: 44,
    timeOfDay: 'noon',
    startYaw: Math.PI,
    checkpoints: [
      { x: 580, z: 0 },
      { x: 580, z: 450 },
      { x: 580, z: 900 },
      { x: 430, z: 900 },
      { x: 430, z: 450 },
      { x: 430, z: 0 },
      { x: 430, z: -450 },
      { x: 430, z: -900 },
      { x: 580, z: -900 },
      { x: 580, z: 0 },
    ],
  },
  {
    id: 'bayfront_drift',
    name: 'Bayfront Drift King',
    type: 'Drift Challenge',
    reward: 55000,
    parTime: 38,
    driftGoal: 1200,
    timeOfDay: 'night',
    startYaw: 0,
    checkpoints: [
      { x: -430, z: 300 },
      { x: -430, z: 0 },
      { x: -710, z: 0 },
      { x: -710, z: -300 },
      { x: -430, z: -300 },
      { x: -430, z: -600 },
      { x: -710, z: -600 },
      { x: -710, z: 0 },
    ],
  },
  {
    id: 'causeway_speed',
    name: 'Causeway Top Speed',
    type: 'Speed Trial',
    reward: 45000,
    parTime: 18,
    speedGoalKmh: 210,
    timeOfDay: 'dawn',
    startYaw: -Math.PI / 2,
    checkpoints: [
      { x: -430, z: -900 },
      { x: -160, z: -900 },
      { x: 140, z: -900 },
      { x: 430, z: -900 },
    ],
  },
];

const SAVE_KEY = 'vice_coast_bu_profile_v1';

export class PlayerProfile {
  constructor() {
    this.data = this.load();
  }

  defaultData() {
    return {
      cash: 50000,
      ownedCars: ['vortex_v12'],
      activeCar: 'vortex_v12',
      custom: {
        vortex_v12: { paint: 'coral', rim: 'silver', neon: 'none' },
      },
      upgrades: {
        vortex_v12: { engine: 0, turbo: 0, tires: 0, brakes: 0, suspension: 0 },
      },
      bestTimes: {},
      wins: 0,
      pursuitsEscaped: 0,
    };
  }

  load() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return this.defaultData();
      const parsed = JSON.parse(raw);
      return { ...this.defaultData(), ...parsed };
    } catch {
      return this.defaultData();
    }
  }

  save() {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(this.data));
    } catch {}
  }

  getActiveCarSpec() {
    return SUPERCAR_CATALOG.find((c) => c.id === this.data.activeCar) || SUPERCAR_CATALOG[0];
  }

  getCarCustom(carId) {
    if (!this.data.custom[carId]) {
      const spec = SUPERCAR_CATALOG.find((c) => c.id === carId) || SUPERCAR_CATALOG[0];
      this.data.custom[carId] = { paint: spec.defaultPaint || 'coral', rim: 'silver', neon: 'none' };
    }
    return this.data.custom[carId];
  }

  getCarUpgrades(carId) {
    if (!this.data.upgrades[carId]) {
      this.data.upgrades[carId] = { engine: 0, turbo: 0, tires: 0, brakes: 0, suspension: 0 };
    }
    return this.data.upgrades[carId];
  }

  addCash(amount) {
    this.data.cash = Math.max(0, Math.round(this.data.cash + amount));
    this.save();
    return this.data.cash;
  }

  spendCash(amount) {
    if (this.data.cash < amount) return false;
    this.data.cash -= amount;
    this.save();
    return true;
  }

  buyCar(carId) {
    const spec = SUPERCAR_CATALOG.find((c) => c.id === carId);
    if (!spec) return false;
    if (this.data.ownedCars.includes(carId)) {
      this.data.activeCar = carId;
      this.save();
      return true;
    }
    if (!this.spendCash(spec.price)) return false;
    this.data.ownedCars.push(carId);
    this.data.activeCar = carId;
    this.getCarCustom(carId);
    this.getCarUpgrades(carId);
    this.save();
    return true;
  }

  selectCar(carId) {
    if (!this.data.ownedCars.includes(carId)) return false;
    this.data.activeCar = carId;
    this.save();
    return true;
  }

  setCustom(carId, key, valId, price = 0) {
    const cur = this.getCarCustom(carId);
    if (cur[key] === valId) return true;
    if (price > 0 && !this.spendCash(price)) return false;
    cur[key] = valId;
    this.save();
    return true;
  }

  buyUpgrade(carId, upgradeId) {
    const def = UPGRADE_DEFS.find((u) => u.id === upgradeId);
    if (!def) return false;
    const up = this.getCarUpgrades(carId);
    const lvl = up[upgradeId] || 0;
    if (lvl >= def.maxLevel) return false;
    const cost = def.costs[lvl];
    if (!this.spendCash(cost)) return false;
    up[upgradeId] = lvl + 1;
    this.save();
    return true;
  }

  computePhysicsMods(carId) {
    const spec = SUPERCAR_CATALOG.find((c) => c.id === carId) || SUPERCAR_CATALOG[0];
    const up = this.getCarUpgrades(carId);
    return {
      topSpeedMs: spec.physics.topSpeedMs + (up.engine || 0) * 6.5,
      torqueMult: spec.physics.torqueMult * (1 + (up.engine || 0) * 0.08 + (up.turbo || 0) * 0.11),
      gripMult: spec.physics.gripMult * (1 + (up.tires || 0) * 0.09),
      brakeMult: spec.physics.brakeMult * (1 + (up.brakes || 0) * 0.12),
      suspMult: 1 + (up.suspension || 0) * 0.14,
    };
  }
}

export function formatMoney(n) {
  return '$' + Math.round(n).toLocaleString('en-US');
}
