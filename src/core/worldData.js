import { LAND_HEIGHT, ROAD_SURFACE_Y, WORLD_HALF } from './config.js';

// Deterministic PRNG for repeatable 4x4 km city generation
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hash2D(ix, iz) {
  let n = Math.imul(ix, 374761393) + Math.imul(iz, 668265263);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

// ---------- Bridges (Single Source of Truth) ----------
export const BRIDGES = [
  {
    id: 'north-causeway',
    name: 'North Causeway',
    z: -900,
    xStart: -418,
    xEnd: 418,
    width: 26,
    peakAdd: 9.2, // reaches 11.6m above water
    style: 'causeway',
    towers: [],
  },
  {
    id: 'vice-bridge',
    name: 'Vice Suspension Bridge',
    z: 0,
    xStart: -428,
    xEnd: 428,
    width: 30,
    peakAdd: 14.0, // reaches 16.4m above water
    style: 'suspension',
    towers: [-165, 165],
  },
  {
    id: 'south-bay-bridge',
    name: 'South Bay Bridge',
    z: 900,
    xStart: -418,
    xEnd: 418,
    width: 26,
    peakAdd: 9.2,
    style: 'causeway',
    towers: [],
  },
];

export function getBridgeDeckHeight(bridge, x) {
  if (x <= bridge.xStart || x >= bridge.xEnd) return LAND_HEIGHT;
  const u = (x - bridge.xStart) / (bridge.xEnd - bridge.xStart); // 0..1
  // Smooth arch that stays level at approaches and smoothly peaks at center
  const arch = Math.sin(u * Math.PI);
  return ROAD_SURFACE_Y + bridge.peakAdd * Math.pow(arch, 1.35);
}

export function sampleBridgeAt(x, z, extraWidth = 0) {
  for (let i = 0; i < BRIDGES.length; i++) {
    const b = BRIDGES[i];
    const halfW = b.width * 0.5 + extraWidth;
    if (x >= b.xStart - 2 && x <= b.xEnd + 2 && Math.abs(z - b.z) <= halfW) {
      return { bridge: b, height: getBridgeDeckHeight(b, x) };
    }
  }
  return null;
}

// ---------- Road Network (Single Source of Truth) ----------
// Segments are axis-aligned for crisp intersections, curbs, sidewalks & streaming.
export const ROADS = [];

function addNSRoad(x, zMin, zMax, width, name, lanes, isHighway = false) {
  ROADS.push({ orient: 'NS', x, zMin, zMax, width, name, lanes, isHighway });
}

function addEWRoad(z, xMin, xMax, width, name, lanes, isHighway = false) {
  ROADS.push({ orient: 'EW', z, xMin, xMax, width, name, lanes, isHighway });
}

// Barrier Island (East) — Ocean Beach
addNSRoad(580, -1460, 1460, 22, 'OCEAN DR', 4, false);
addNSRoad(430, -1460, 1460, 22, 'COLLINS AVE', 4, false);
for (const z of [-1380, -900, -600, -300, 0, 300, 600, 900, 1200, 1380]) {
  addEWRoad(z, 420, 590, z === 0 ? 28 : 20, z === 0 ? 'VICE BRIDGE RD' : 'BEACH CROSS ST', z === 0 ? 6 : 2);
}
// Scenic beachfront overlook spur at South Point & North Point
addEWRoad(1380, 580, 690, 16, 'LIGHTHOUSE POINT', 2);
addEWRoad(-1380, 580, 680, 16, 'NORTH PIER RD', 2);

// Mainland (West) — Downtown Vice, Midtown, Suburban Palms, West Hwy
addNSRoad(-430, -1520, 1520, 26, 'BAYFRONT BLVD', 4, true);
addNSRoad(-710, -1520, 1520, 24, 'BRICKELL AVE', 4, false);
addNSRoad(-1010, -1520, 1520, 22, 'PALM AVE', 4, false);
addNSRoad(-1330, -1520, 1520, 28, 'WEST COAST HWY', 6, true);
addNSRoad(-1580, -1200, 1200, 18, 'MARINA RD', 2, false);

for (const z of [-1500, -1200, -900, -600, -300, 0, 300, 600, 900, 1200, 1500]) {
  const isMain = z === 0 || z === -900 || z === 900;
  const xMin = z >= -1200 && z <= 1200 ? -1580 : -1330;
  addEWRoad(
    z,
    xMin,
    -420,
    z === 0 ? 30 : isMain ? 26 : 20,
    z === 0 ? 'VICE BLVD' : z === -900 ? 'NORTH CAUSEWAY' : z === 900 ? 'SOUTH BAY BLVD' : 'AVENUE',
    z === 0 ? 6 : 4,
    isMain
  );
}

// Fast check for whether (x,z) lies on a road or sidewalk buffer
export function isNearRoad(x, z, margin = 0) {
  for (let i = 0; i < ROADS.length; i++) {
    const r = ROADS[i];
    const hw = r.width * 0.5 + margin;
    if (r.orient === 'NS') {
      if (Math.abs(x - r.x) <= hw && z >= r.zMin - hw && z <= r.zMax + hw) return true;
    } else {
      if (Math.abs(z - r.z) <= hw && x >= r.xMin - hw && x <= r.xMax + hw) return true;
    }
  }
  for (let i = 0; i < BRIDGES.length; i++) {
    const b = BRIDGES[i];
    if (x >= b.xStart - margin && x <= b.xEnd + margin && Math.abs(z - b.z) <= b.width * 0.5 + margin) {
      return true;
    }
  }
  return false;
}

// ---------- Island / Shoreline Geometry ----------
function bridgeHeadBlend(z) {
  let b = 0;
  for (let i = 0; i < BRIDGES.length; i++) {
    const d = Math.abs(z - BRIDGES[i].z);
    b = Math.max(b, 1 - smoothstep(45, 165, d));
  }
  return b;
}

// Mainland east waterfront curve (faces bay)
export function mainlandEastShore(z) {
  const wave = Math.sin(z * 0.0028) * 32 + Math.cos(z * 0.0071) * 14;
  return -345 + wave * (1 - bridgeHeadBlend(z));
}

// Mainland west edge curve
export function mainlandWestShore(z) {
  const wave = Math.sin(z * 0.0023 + 1.2) * 55 + Math.cos(z * 0.005) * 20;
  return -1730 + wave;
}

// Barrier island west bay edge
export function islandWestShore(z) {
  const wave = Math.sin(z * 0.0031 + 0.7) * 28 + Math.cos(z * 0.0063) * 11;
  return 345 + wave * (1 - bridgeHeadBlend(z));
}

// Barrier island east shoreline (beach meets Atlantic Ocean)
export function islandEastShore(z) {
  const wave = Math.sin(z * 0.0024 + 0.3) * 42 + Math.cos(z * 0.0058) * 16;
  return 880 + wave;
}

// Returns terrain height excluding bridges (land, sloped beach, ocean floor)
export function getTerrainHeight(x, z) {
  // Subtle rounded capes north/south
  const mainZLimit = 1690 + Math.sin(x * 0.004) * 28;
  const islZLimit = 1580 + Math.cos(x * 0.005) * 22;

  // --- Mainland (West) ---
  const mWest = mainlandWestShore(z);
  const mEast = mainlandEastShore(z);
  const distM_East = mEast - x;
  const distM_West = x - mWest;
  const distM_NS = mainZLimit - Math.abs(z);
  const mDist = Math.min(distM_East, distM_West, distM_NS);

  // --- Barrier Island (East) ---
  const iWest = islandWestShore(z);
  const iEast = islandEastShore(z);
  const distI_West = x - iWest;
  const distI_East = iEast - x;
  const distI_NS = islZLimit - Math.abs(z);
  const iDist = Math.min(distI_West, distI_East, distI_NS);

  let h = -8.5;

  // Mainland seawall/coastal slope
  if (mDist > -95) {
    let mh;
    if (mDist >= 16) {
      mh = LAND_HEIGHT;
      // Gentle scenic mound in west suburban edge away from roads
      const roll = Math.sin(x * 0.006) * Math.cos(z * 0.005) * 0.6;
      if (x < -1400 && Math.abs(z) > 1250) mh += Math.max(0, roll);
    } else if (mDist >= 0) {
      // Crisp seawall drop-off along bayfront
      mh = -0.3 + smoothstep(0, 16, mDist) * (LAND_HEIGHT + 0.3);
    } else {
      mh = -8.5 + smoothstep(-95, 0, mDist) * 8.2;
    }
    if (mh > h) h = mh;
  }

  // Barrier island with wide sloped GOLDEN SAND BEACH on the east side!
  if (iDist > -120) {
    let ih;
    const isEastBeach = distI_East < 270 && x > 600;
    if (isEastBeach && distI_West > 25 && distI_NS > 35) {
      // Smooth wide tropical beach slope from boardwalk down to underwater sandbar
      const t = smoothstep(-120, 260, distI_East);
      // Slight dune undulation near the boardwalk
      const dune = Math.sin(z * 0.025) * 0.25 * smoothstep(110, 220, distI_East) * (1 - smoothstep(220, 260, distI_East));
      ih = -7.5 + t * (LAND_HEIGHT + 7.5) + dune;
      // Clamp cleanly below road edge near Ocean Dr
      if (x < 612) ih = LAND_HEIGHT;
    } else if (iDist >= 14) {
      ih = LAND_HEIGHT;
    } else if (iDist >= 0) {
      ih = -0.4 + smoothstep(0, 14, iDist) * (LAND_HEIGHT + 0.4);
    } else {
      ih = -8.5 + smoothstep(-120, 0, iDist) * 8.1;
    }
    if (ih > h) h = ih;
  }

  return h;
}

// Surface height for vehicle physics (includes elevated bridges!)
export function getDrivableHeight(x, z) {
  const b = sampleBridgeAt(x, z, 2.0);
  if (b) return b.height;
  return getTerrainHeight(x, z);
}

// Approximate water depth (>0 means submerged)
export function getWaterDepth(x, z) {
  return Math.max(0, -getTerrainHeight(x, z));
}

export function getDistrictName(x, z) {
  const b = sampleBridgeAt(x, z, 18);
  if (b) return b.bridge.name.toUpperCase();
  if (x > 640) return 'SOUTH BEACH';
  if (x >= 330) {
    if (z < -950) return 'NORTH BEACH';
    if (z > 950) return 'LIGHTHOUSE POINT';
    return 'OCEAN DRIVE';
  }
  if (x > -330) return 'INTRACOASTAL BAY';
  if (x > -990 && z > -800 && z < 800) return 'DOWNTOWN VICE';
  if (x > -1010 && z <= -800) return 'BAYVIEW NORTH';
  if (x > -1010 && z >= 800) return 'COCONUT GROVE';
  if (x < -1330) return 'WEST MARINA';
  return 'PALM SUBURBS';
}

// ---------- Deterministic Building Layout & Colliders ----------
// Precomputed once (<5ms!) so chunk streaming, minimap footprints, and car collisions ALL agree!
export const BUILDINGS = [];
export const BUILDING_HASH_CELL = 125;
const buildingGrid = new Map();

function addBuildingRecord(rec) {
  const idx = BUILDINGS.length;
  BUILDINGS.push(rec);
  const minCX = Math.floor((rec.x - rec.w * 0.5 - 2) / BUILDING_HASH_CELL);
  const maxCX = Math.floor((rec.x + rec.w * 0.5 + 2) / BUILDING_HASH_CELL);
  const minCZ = Math.floor((rec.z - rec.d * 0.5 - 2) / BUILDING_HASH_CELL);
  const maxCZ = Math.floor((rec.z + rec.d * 0.5 + 2) / BUILDING_HASH_CELL);
  for (let cx = minCX; cx <= maxCX; cx++) {
    for (let cz = minCZ; cz <= maxCZ; cz++) {
      const k = `${cx},${cz}`;
      let list = buildingGrid.get(k);
      if (!list) {
        list = [];
        buildingGrid.set(k, list);
      }
      list.push(idx);
    }
  }
}

export function getNearbyBuildings(x, z) {
  const cx = Math.floor(x / BUILDING_HASH_CELL);
  const cz = Math.floor(z / BUILDING_HASH_CELL);
  const seen = new Set();
  const out = [];
  for (let dx = -1; dx <= 1; dx++) {
    for (let dz = -1; dz <= 1; dz++) {
      const list = buildingGrid.get(`${cx + dx},${cz + dz}`);
      if (!list) continue;
      for (let i = 0; i < list.length; i++) {
        const id = list[i];
        if (!seen.has(id)) {
          seen.add(id);
          out.push(BUILDINGS[id]);
        }
      }
    }
  }
  return out;
}

const ART_DECO_COLORS = [0xf7d8cc, 0xf2e3c6, 0xd4ede8, 0xf5cfd8, 0xe8e2d5, 0xcbe3ee, 0xf7e1b5];
const NEON_COLORS = [0xff6b8a, 0x3ef0df, 0xffaa44, 0x5cc7ff, 0xffe066, 0xff7b54];
const GLASS_COLORS = [0x4c7c9e, 0x3a6484, 0x628ba3, 0x2f4f6b, 0x5b7c8f, 0x7698ab, 0x416078];
const VILLA_COLORS = [0xf4e6d2, 0xf0d6c2, 0xe6e1d3, 0xdde8e0, 0xf2d9cd, 0xefe3b8];

function populateWorldBuildings() {
  const rng = mulberry32(20260601);

  // Helper to check a lot is safe on flat land & clear of roads
  function canPlace(x, z, w, d, margin = 7) {
    const hw = w * 0.5 + margin;
    const hd = d * 0.5 + margin;
    const corners = [
      [x - hw, z - hd],
      [x + hw, z - hd],
      [x - hw, z + hd],
      [x + hw, z + hd],
      [x, z],
    ];
    for (const [cx, cz] of corners) {
      if (Math.abs(cx) > WORLD_HALF - 100 || Math.abs(cz) > WORLD_HALF - 100) return false;
      const h = getTerrainHeight(cx, cz);
      if (h < LAND_HEIGHT - 0.12) return false;
      if (isNearRoad(cx, cz, 4)) return false;
    }
    return !isNearRoad(x, z, Math.max(hw, hd) * 0.6);
  }

  // 1) Ocean Beach Art-Deco Hotel Strip (between Collins x=430 and Ocean Dr x=580)
  const islandBlocksZ = [-1290, -1080, -750, -450, -150, 150, 450, 750, 1050, 1290];
  for (const bz of islandBlocksZ) {
    const count = 2 + Math.floor(rng() * 2);
    const span = bz === -1290 || bz === 1290 ? 130 : 215;
    for (let i = 0; i < count; i++) {
      const d = span / count - 14 - rng() * 6;
      const w = 64 + rng() * 24;
      const x = 505 + (rng() - 0.5) * 14;
      const z = bz - span * 0.5 + (i + 0.5) * (span / count);
      const height = 22 + rng() * 44 + (Math.abs(bz) < 700 ? 18 : 0);
      if (canPlace(x, z, w, d, 5)) {
        addBuildingRecord({
          type: 'artdeco',
          x,
          z,
          w,
          d,
          h: height,
          yBase: LAND_HEIGHT,
          color: ART_DECO_COLORS[Math.floor(rng() * ART_DECO_COLORS.length)],
          neonColor: NEON_COLORS[Math.floor(rng() * NEON_COLORS.length)],
          tierCount: rng() > 0.35 ? 2 : 1,
          hasHelipad: false,
          seed: rng(),
        });
      }
    }
  }

  // 2) Downtown Vice Skyscraper Blocks (x: -430..-710 & -710..-1010)
  const dtRowBands = [
    { xMin: -690, xMax: -455, zone: 'bayfront' },
    { xMin: -985, xMax: -735, zone: 'downtown' },
  ];
  const zBands = [
    [-1470, -1230],
    [-1170, -930],
    [-870, -630],
    [-570, -330],
    [-270, -30],
    [30, 270],
    [330, 570],
    [630, 870],
    [930, 1170],
    [1230, 1470],
  ];

  for (const xb of dtRowBands) {
    for (const [zMin, zMax] of zBands) {
      const zCenter = (zMin + zMax) * 0.5;
      const isCore = Math.abs(zCenter) < 620;
      const cols = isCore ? 2 : 2;
      const rows = 2;
      const bw = xb.xMax - xb.xMin;
      const bd = zMax - zMin;
      const cellW = bw / cols;
      const cellD = bd / rows;

      for (let c = 0; c < cols; c++) {
        for (let r = 0; r < rows; r++) {
          const cx = xb.xMin + (c + 0.5) * cellW;
          const cz = zMin + (r + 0.5) * cellD;
          const distFromCore = Math.hypot(cx + 620, cz) / 1100;
          const w = Math.max(36, cellW - 24 - rng() * 18);
          const d = Math.max(36, cellD - 24 - rng() * 18);

          if (!canPlace(cx, cz, w, d, 5)) continue;

          if (isCore || distFromCore < 0.78) {
            const isTower = rng() < (isCore ? 0.78 : 0.45);
            const h = isTower
              ? 68 + (1 - clamp(distFromCore, 0, 1)) * 112 + rng() * 48
              : 28 + rng() * 34;
            addBuildingRecord({
              type: isTower && rng() > 0.28 ? 'skyscraper' : 'artdeco',
              x: cx,
              z: cz,
              w,
              d,
              h,
              yBase: LAND_HEIGHT,
              color:
                isTower && rng() > 0.28
                  ? GLASS_COLORS[Math.floor(rng() * GLASS_COLORS.length)]
                  : ART_DECO_COLORS[Math.floor(rng() * ART_DECO_COLORS.length)],
              neonColor: NEON_COLORS[Math.floor(rng() * NEON_COLORS.length)],
              tierCount: h > 110 ? 3 : h > 55 ? 2 : 1,
              hasHelipad: h > 105 && rng() > 0.45,
              hasSpire: h > 125 && rng() > 0.45,
              seed: rng(),
            });
          } else {
            // Mid-rise coastal apartments / commercial
            addBuildingRecord({
              type: rng() > 0.4 ? 'artdeco' : 'villa',
              x: cx,
              z: cz,
              w: Math.min(w, 48),
              d: Math.min(d, 48),
              h: 16 + rng() * 26,
              yBase: LAND_HEIGHT,
              color: ART_DECO_COLORS[Math.floor(rng() * ART_DECO_COLORS.length)],
              neonColor: NEON_COLORS[Math.floor(rng() * NEON_COLORS.length)],
              tierCount: 1,
              hasHelipad: false,
              seed: rng(),
            });
          }
        }
      }
    }
  }

  // 3) Suburban Palms & Coastal Villas (x: -1300..-1035 and -1555..-1355)
  const subBands = [
    { xMin: -1298, xMax: -1038, kind: 'villa' },
    { xMin: -1552, xMax: -1358, kind: 'marina' },
  ];
  for (const sb of subBands) {
    for (const [zMin, zMax] of zBands) {
      const cols = sb.kind === 'villa' ? 3 : 2;
      const rows = 3;
      const cellW = (sb.xMax - sb.xMin) / cols;
      const cellD = (zMax - zMin) / rows;
      for (let c = 0; c < cols; c++) {
        for (let r = 0; r < rows; r++) {
          if (rng() < 0.16) continue; // leave open lush yards & palm groves
          const cx = sb.xMin + (c + 0.5) * cellW + (rng() - 0.5) * 6;
          const cz = zMin + (r + 0.5) * cellD + (rng() - 0.5) * 6;
          const w = sb.kind === 'marina' ? 34 + rng() * 14 : 22 + rng() * 11;
          const d = sb.kind === 'marina' ? 32 + rng() * 14 : 22 + rng() * 11;
          if (!canPlace(cx, cz, w, d, 5)) continue;
          addBuildingRecord({
            type: sb.kind === 'marina' && rng() > 0.45 ? 'warehouse' : 'villa',
            x: cx,
            z: cz,
            w,
            d,
            h: sb.kind === 'marina' ? 10 + rng() * 8 : 7.5 + rng() * 5.5,
            yBase: LAND_HEIGHT,
            color: VILLA_COLORS[Math.floor(rng() * VILLA_COLORS.length)],
            neonColor: NEON_COLORS[Math.floor(rng() * NEON_COLORS.length)],
            tierCount: rng() > 0.5 ? 2 : 1,
            hasPool: sb.kind === 'villa' && rng() > 0.4,
            seed: rng(),
          });
        }
      }
    }
  }
}

populateWorldBuildings();

// South Point Lighthouse Landmark (exact world coordinates)
export const LIGHTHOUSE = {
  x: 725,
  z: 1410,
  yBase: LAND_HEIGHT,
  height: 36,
};

// Lifeguard towers along the golden sand beach
export const LIFEGUARD_TOWERS = [];
for (let z = -1120; z <= 1120; z += 320) {
  LIFEGUARD_TOWERS.push({
    x: 735 + Math.sin(z * 0.004) * 18,
    z,
    idx: Math.abs(Math.round(z / 320)),
  });
}
