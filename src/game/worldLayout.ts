import type { DistrictId, DistrictInfo } from '../types';

export interface RoadSegment {
  id: string;
  x1: number;
  z1: number;
  x2: number;
  z2: number;
  width: number;
  kind: 'boulevard' | 'avenue' | 'bridge' | 'tunnel' | 'runway' | 'mountain' | 'pier';
  peakHeight?: number;
}

export interface AABBCollider {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  label?: string;
}

export const WORLD_DISTRICTS: DistrictInfo[] = [
  { id: 'beachfront', name: 'Beachfront Highway', shortName: 'Beachfront', spawn: [3.2, -28, 0], color: '#22d3ee' },
  { id: 'skyscrapers', name: 'Luxury Skyscraper District', shortName: 'Skyscrapers', spawn: [-76, 8, Math.PI / 2], color: '#f59e0b' },
  { id: 'downtown', name: 'Downtown Business District', shortName: 'Downtown', spawn: [-220, 40, 0], color: '#60a5fa' },
  { id: 'shopping', name: 'Miracle Mile Shopping', shortName: 'Shopping', spawn: [-95, 220, -Math.PI / 2], color: '#f472b6' },
  { id: 'underground', name: 'Underground Racing District', shortName: 'Underground', spawn: [-70, -295, 0], color: '#a855f7' },
  { id: 'marina', name: 'Marina & Yacht Harbour', shortName: 'Marina', spawn: [188, 32, 0], color: '#2dd4bf' },
  { id: 'residential', name: 'Palms Key Luxury Villas', shortName: 'Villas', spawn: [265, -205, -Math.PI / 2], color: '#4ade80' },
  { id: 'airport', name: 'Vice International Airport', shortName: 'Airport', spawn: [-370, -400, 0], color: '#facc15' },
  { id: 'bridges', name: 'Ocean Causeway Bridge', shortName: 'Bridges', spawn: [95, 0, Math.PI / 2], color: '#38bdf8' },
  { id: 'beach', name: 'Vice Coast Beach & Ocean', shortName: 'Beach', spawn: [32, 85, 0], color: '#fde047' },
  { id: 'mountains', name: 'Sierra Vista Ridge Road', shortName: 'Mountains', spawn: [-420, 260, Math.PI], color: '#84cc16' },
];

export const DISTRICT_MAP: Record<DistrictId, DistrictInfo> = Object.fromEntries(
  WORLD_DISTRICTS.map((d) => [d.id, d])
) as Record<DistrictId, DistrictInfo>;

/**
 * Single source of truth for EVERY connected road, bridge, tunnel, runway, and mountain highway.
 * All meshes, elevation sampling, collisions, traffic lights, and the minimap derive from this array.
 */
export const ROAD_NETWORK: RoadSegment[] = [
  // Primary North-South Beachfront Highway (our approved Phase 1 Oceanfront Blvd extended to 840m!)
  { id: 'oceanfront_ns', x1: 0, z1: -420, x2: 0, z2: 420, width: 18, kind: 'boulevard' },

  // North-South Downtown & Skyscraper Connector Avenue
  { id: 'biscayne_ns', x1: -140, z1: -420, x2: -140, z2: 420, width: 16, kind: 'avenue' },

  // West Downtown Financial Avenue
  { id: 'downtown_ns', x1: -220, z1: -180, x2: -220, z2: 420, width: 16, kind: 'avenue' },

  // West Mountain / Countryside Scenic Ridge Highway (connects Downtown north to Airport & south to Shopping!)
  { id: 'ridge_ns', x1: -420, z1: -140, x2: -420, z2: 420, width: 14, kind: 'mountain', peakHeight: 16 },
  { id: 'ridge_south_ew', x1: -420, z1: 420, x2: 0, z2: 420, width: 15, kind: 'avenue' },
  { id: 'ridge_mid_ew', x1: -420, z1: 120, x2: -220, z2: 120, width: 14, kind: 'avenue' },
  { id: 'ridge_north_ew', x1: -420, z1: -140, x2: -220, z2: -140, width: 14, kind: 'avenue' },

  // East-West Major City Cross Boulevards
  { id: 'central_ew', x1: -220, z1: 0, x2: 0, z2: 0, width: 16, kind: 'boulevard' },
  { id: 'shopping_ew', x1: -220, z1: 220, x2: 0, z2: 220, width: 16, kind: 'boulevard' },
  { id: 'mid_north_ew', x1: -220, z1: -180, x2: 0, z2: -180, width: 16, kind: 'boulevard' },
  { id: 'far_south_ew', x1: -220, z1: 420, x2: 0, z2: 420, width: 16, kind: 'avenue' },

  // Underground Racing District (Subterranean Neon Tunnel Loop!)
  { id: 'tunnel_main_ns', x1: -70, z1: -370, x2: -70, z2: -180, width: 16, kind: 'tunnel' },
  { id: 'tunnel_north_ew', x1: -140, z1: -370, x2: 0, z2: -370, width: 15, kind: 'avenue' },
  { id: 'tunnel_loop_ns', x1: -140, z1: -420, x2: -140, z2: -370, width: 15, kind: 'avenue' },
  { id: 'north_link_ew', x1: -140, z1: -420, x2: 0, z2: -420, width: 15, kind: 'avenue' },

  // Airport Access + Massive 320m Drivable Runway!
  { id: 'airport_access_ew', x1: -370, z1: -180, x2: -140, z2: -180, width: 15, kind: 'avenue' },
  { id: 'airport_runway', x1: -370, z1: -450, x2: -370, z2: -130, width: 28, kind: 'runway' },
  { id: 'airport_apron_ew', x1: -450, z1: -290, x2: -290, z2: -290, width: 20, kind: 'avenue' },

  // 3 Elevated Arched Coastal Bridges linking Mainland to Marina & Palms Key Islands!
  { id: 'bridge_center', x1: 0, z1: 0, x2: 185, z2: 0, width: 15, kind: 'bridge', peakHeight: 6.2 },
  { id: 'bridge_south', x1: 0, z1: 220, x2: 185, z2: 220, width: 15, kind: 'bridge', peakHeight: 5.8 },
  { id: 'bridge_north', x1: 0, z1: -180, x2: 185, z2: -180, width: 15, kind: 'bridge', peakHeight: 6.0 },

  // Marina & Yacht Harbour Island Spine + Waterfront Pier Drive
  { id: 'marina_spine_ns', x1: 185, z1: -40, x2: 185, z2: 220, width: 16, kind: 'boulevard' },
  { id: 'marina_north_ew', x1: 185, z1: 0, x2: 270, z2: 0, width: 13, kind: 'avenue' },
  { id: 'marina_south_ew', x1: 185, z1: 220, x2: 270, z2: 220, width: 13, kind: 'avenue' },
  { id: 'marina_east_ns', x1: 270, z1: 0, x2: 270, z2: 220, width: 13, kind: 'avenue' },

  // Luxury Residential Island (Palms Key Villas) connected to Marina via Causeway!
  { id: 'key_connector_ns', x1: 185, z1: -220, x2: 185, z2: -40, width: 14, kind: 'boulevard' },
  { id: 'villa_loop_ew_s', x1: 185, z1: -180, x2: 345, z2: -180, width: 13, kind: 'avenue' },
  { id: 'villa_loop_ew_n', x1: 185, z1: -310, x2: 345, z2: -310, width: 13, kind: 'avenue' },
  { id: 'villa_loop_ns_e', x1: 345, z1: -310, x2: 345, z2: -180, width: 13, kind: 'avenue' },
  { id: 'villa_loop_ns_w', x1: 185, z1: -310, x2: 185, z2: -220, width: 13, kind: 'avenue' },
];

export const INTERSECTION_LIGHTS: Array<{ x: number; z: number; id: string }> = [
  { id: 'int_central_beach', x: 0, z: 0 },
  { id: 'int_shopping_beach', x: 0, z: 220 },
  { id: 'int_north_beach', x: 0, z: -180 },
  { id: 'int_central_bisc', x: -140, z: 0 },
  { id: 'int_shopping_bisc', x: -140, z: 220 },
  { id: 'int_north_bisc', x: -140, z: -180 },
];

export const BRIDGE_SPAN_X1 = 9.0;
export const BRIDGE_SPAN_X2 = 177.0;

/** Smooth arched bridge profile: 0 at both ends, peakHeight at midpoint */
export function bridgeElevation(t: number, peakHeight: number): number {
  const clamped = Math.max(0, Math.min(1, t));
  return Math.sin(clamped * Math.PI) * peakHeight;
}

/** Bridge elevation mapped to exact visual span [BRIDGE_SPAN_X1, BRIDGE_SPAN_X2] */
export function bridgeElevationAtX(x: number, peakHeight: number): number {
  if (x <= BRIDGE_SPAN_X1 || x >= BRIDGE_SPAN_X2) return 0;
  const t = (x - BRIDGE_SPAN_X1) / (BRIDGE_SPAN_X2 - BRIDGE_SPAN_X1);
  return bridgeElevation(t, peakHeight);
}

/** Smooth mountain ridge climb along the west scenic highway (x ≈ -420) */
export function mountainRoadElevation(z: number, peakHeight: number): number {
  // Smooth hill rising between z=-110 and z=+390, flat at ends connecting to z=-140 & z=+420
  if (z <= -110 || z >= 390) return 0;
  const u = (z - -110) / 500;
  const bell = Math.sin(u * Math.PI);
  return bell * bell * peakHeight;
}

/** Evaluate exact continuous mountain terrain height for West Countryside hills (x < -445) */
export function sampleHillHeight(x: number, z: number): number {
  if (x > -442) return 0;
  const dx = Math.min(1, (-442 - x) / 220);
  const w = Math.sin(dx * Math.PI * 0.5);
  const ridge =
    Math.sin(z * 0.011 + 0.4) * 16 +
    Math.cos(x * 0.014 - z * 0.008) * 14 +
    Math.sin(x * 0.025 + z * 0.021) * 7 +
    24;
  return Math.max(0, ridge * w * w);
}

/** Check if (x, z) is on land (mainland, beach, Marina island, Palms Key island) */
export function isOnLand(x: number, z: number): boolean {
  // Mainland west of beach shoreline (x <= 40)
  if (x <= 40 && x >= -720 && z >= -540 && z <= 540) return true;
  // Marina & Yacht Harbour Island
  if (x >= 166 && x <= 298 && z >= -48 && z <= 258) return true;
  // Luxury Residential Island (Palms Key)
  if (x >= 162 && x <= 385 && z >= -348 && z <= -140) return true;
  // Connector causeway between Palms Key & Marina
  if (x >= 168 && x <= 204 && z >= -160 && z <= -40) return true;
  return false;
}

export interface SurfaceSample {
  y: number;
  kind: 'asphalt' | 'bridge' | 'tunnel' | 'runway' | 'mountain' | 'beach' | 'grass' | 'offroad';
  onRoad: boolean;
  district: DistrictInfo;
}

export function getDistrictAt(x: number, z: number): DistrictInfo {
  // Airport
  if (x >= -500 && x <= -255 && z >= -490 && z <= -110) return DISTRICT_MAP.airport;
  // Mountains & Countryside
  if (x <= -385 && z >= -150) return DISTRICT_MAP.mountains;
  // Bridges
  if (x > 28 && x < 164 && (Math.abs(z - 0) < 18 || Math.abs(z - 220) < 18 || Math.abs(z + 180) < 18)) {
    return DISTRICT_MAP.bridges;
  }
  // Luxury Residential Villas (Palms Key)
  if (x >= 158 && z <= -110) return DISTRICT_MAP.residential;
  // Marina & Yacht Harbour
  if (x >= 158 && z > -110) return DISTRICT_MAP.marina;
  // Underground Racing District
  if (x >= -135 && x <= -8 && z <= -195 && z >= -430) return DISTRICT_MAP.underground;
  // Beach & Ocean
  if (x > 19 && x < 165) return DISTRICT_MAP.beach;
  // Shopping District
  if (x >= -240 && x <= -12 && z >= 155) return DISTRICT_MAP.shopping;
  // Downtown Business District
  if (x >= -385 && x <= -128 && z >= -185 && z < 180) return DISTRICT_MAP.downtown;
  // Luxury Skyscraper District
  if (x >= -128 && x <= -10 && z >= -190 && z < 155) return DISTRICT_MAP.skyscrapers;
  return DISTRICT_MAP.beachfront;
}

export function sampleWorldSurface(x: number, z: number): SurfaceSample {
  let bestY = 0;
  let onRoad = false;
  let kind: SurfaceSample['kind'] = 'offroad';

  for (const r of ROAD_NETWORK) {
    const dx = r.x2 - r.x1;
    const dz = r.z2 - r.z1;
    const lenSq = dx * dx + dz * dz;
    const t = lenSq > 0 ? Math.max(0, Math.min(1, ((x - r.x1) * dx + (z - r.z1) * dz) / lenSq)) : 0;
    const px = r.x1 + dx * t;
    const pz = r.z1 + dz * t;
    const dist = Math.hypot(x - px, z - pz);
    if (dist <= r.width * 0.56) {
      onRoad = true;
      if (r.kind === 'bridge') {
        const y = bridgeElevationAtX(x, r.peakHeight || 6);
        if (y > 0.01 && y >= bestY) {
          bestY = y;
          kind = 'bridge';
        } else if (bestY < 0.01) {
          kind = 'asphalt';
        }
      } else if (r.kind === 'mountain') {
        const y = mountainRoadElevation(z, r.peakHeight || 16);
        if (y >= bestY) {
          bestY = y;
          kind = 'mountain';
        }
      } else if (r.kind === 'tunnel') {
        kind = 'tunnel';
        bestY = 0;
      } else if (r.kind === 'runway') {
        kind = 'runway';
        bestY = 0;
      } else {
        kind = 'asphalt';
        if (bestY < 0.01) bestY = 0;
      }
    }
  }

  if (!onRoad) {
    if (x < -442) {
      bestY = sampleHillHeight(x, z);
      kind = 'grass';
    } else if (x > 19 && x <= 42) {
      bestY = -Math.max(0, (x - 19) * 0.032);
      kind = 'beach';
    } else {
      kind = 'offroad';
    }
  }

  return { y: bestY, kind, onRoad, district: getDistrictAt(x, z) };
}

/** Check if (x, z) is allowed to drive (either on a bridge or on valid island/mainland land) */
export function isDrivablePosition(x: number, z: number): boolean {
  // Clamp outer world edge
  if (x < -640 || x > 380 || z < -500 || z > 480) return false;
  // Bridges keep you safe over water strictly within guardrails
  for (const r of ROAD_NETWORK) {
    if (r.kind === 'bridge') {
      if (x >= r.x1 - 2 && x <= r.x2 + 2 && Math.abs(z - r.z1) <= r.width * 0.45) {
        return true;
      }
    }
  }
  return isOnLand(x, z);
}

export interface BuildingFootprint {
  x: number;
  z: number;
  w: number;
  d: number;
  h: number;
  district?: DistrictId;
}

export const BUILDING_FOOTPRINTS: BuildingFootprint[] = [
  // Luxury Skyscraper Row (Oceanfront West)
  { x: -33, z: -135, w: 26, d: 28, h: 72, district: 'skyscrapers' },
  { x: -32, z: -90, w: 24, d: 24, h: 46, district: 'skyscrapers' },
  { x: -34, z: -52, w: 28, d: 26, h: 86, district: 'skyscrapers' },
  { x: -33, z: -22, w: 24, d: 22, h: 98, district: 'skyscrapers' },
  { x: -33, z: 32, w: 24, d: 24, h: 58, district: 'skyscrapers' },
  { x: -35, z: 72, w: 28, d: 28, h: 118, district: 'skyscrapers' },
  { x: -33, z: 114, w: 26, d: 26, h: 74, district: 'skyscrapers' },
  { x: -34, z: 158, w: 28, d: 28, h: 92, district: 'skyscrapers' },
  // Second Row High-Rises
  { x: -96, z: -120, w: 32, d: 30, h: 110, district: 'skyscrapers' },
  { x: -96, z: -60, w: 34, d: 30, h: 138, district: 'skyscrapers' },
  { x: -96, z: 54, w: 34, d: 32, h: 148, district: 'skyscrapers' },
  { x: -96, z: 120, w: 32, d: 30, h: 122, district: 'skyscrapers' },
  // Downtown Business District
  { x: -180, z: -120, w: 28, d: 28, h: 128, district: 'downtown' },
  { x: -180, z: -55, w: 30, d: 26, h: 142, district: 'downtown' },
  { x: -180, z: 52, w: 28, d: 28, h: 158, district: 'downtown' },
  { x: -180, z: 118, w: 30, d: 28, h: 112, district: 'downtown' },
  { x: -268, z: -90, w: 32, d: 32, h: 98, district: 'downtown' },
  { x: -268, z: -15, w: 30, d: 30, h: 134, district: 'downtown' },
  { x: -268, z: 65, w: 32, d: 30, h: 124, district: 'downtown' },
  { x: -268, z: 155, w: 32, d: 28, h: 86, district: 'downtown' },
  // Miracle Mile Shopping District
  { x: -34, z: 268, w: 24, d: 22, h: 18, district: 'shopping' },
  { x: -34, z: 325, w: 24, d: 22, h: 20, district: 'shopping' },
  { x: -34, z: 382, w: 24, d: 22, h: 16, district: 'shopping' },
  { x: -96, z: 270, w: 30, d: 24, h: 22, district: 'shopping' },
  { x: -96, z: 335, w: 30, d: 26, h: 24, district: 'shopping' },
  { x: -180, z: 272, w: 28, d: 24, h: 26, district: 'shopping' },
  { x: -180, z: 345, w: 28, d: 26, h: 28, district: 'shopping' },
  // Marina Yacht Club & Towers
  { x: 228, z: 45, w: 22, d: 32, h: 16, district: 'marina' },
  { x: 228, z: 145, w: 24, d: 28, h: 22, district: 'marina' },
];

/** Resolve smooth sliding collisions against building AABBs & bridge/tunnel walls */
export function resolveCollisions(
  x: number,
  z: number,
  prevX: number,
  prevZ: number,
  radius: number,
  colliders: AABBCollider[]
): { x: number; z: number; hit: boolean } {
  let rx = x;
  let rz = z;
  let hit = false;

  // Keep player on land or inside bridge guardrail corridors
  if (!isDrivablePosition(rx, rz)) {
    if (isDrivablePosition(prevX, rz)) {
      rx = prevX;
      hit = true;
    } else if (isDrivablePosition(rx, prevZ)) {
      rz = prevZ;
      hit = true;
    } else {
      rx = prevX;
      rz = prevZ;
      hit = true;
    }
  }

  // Push out of solid building AABBs cleanly
  for (const box of colliders) {
    const minX = box.minX - radius;
    const maxX = box.maxX + radius;
    const minZ = box.minZ - radius;
    const maxZ = box.maxZ + radius;
    if (rx > minX && rx < maxX && rz > minZ && rz < maxZ) {
      const penLeft = Math.abs(rx - minX);
      const penRight = Math.abs(maxX - rx);
      const penTop = Math.abs(rz - minZ);
      const penBottom = Math.abs(maxZ - rz);
      const m = Math.min(penLeft, penRight, penTop, penBottom);
      if (m === penLeft) rx = minX;
      else if (m === penRight) rx = maxX;
      else if (m === penTop) rz = minZ;
      else rz = maxZ;
      hit = true;
    }
  }

  return { x: rx, z: rz, hit };
}
