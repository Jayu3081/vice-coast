import { Color3, Mesh, MeshBuilder, PBRMaterial, Scene, TransformNode } from '@babylonjs/core';
import { loadAiVehicle, type AiVehicleRig } from './vehicleLoader';
import { sampleWorldSurface } from './worldLayout';
import type { CarId, RaceDefinition, RaceId, RaceRivalMarker, RaceStatus } from '../types';

export const RACE_EVENTS: RaceDefinition[] = [
  {
    id: 'street_underground',
    name: 'Underground Neon Circuit',
    mode: 'street',
    districtId: 'underground',
    description: 'High-speed tunnel blast straight out onto Oceanfront Blvd against 3 street rivals.',
    rewardCash: 35000,
    rewardXp: 650,
    rivalsCount: 3,
    color: '#a855f7',
    waypoints: [
      [-70, -350],
      [-70, -250],
      [-70, -180],
      [0, -180],
      [0, -60],
      [0, 80],
      [0, 220],
      [-140, 220],
      [-140, 0],
    ],
  },
  {
    id: 'highway_vice',
    name: 'Oceanfront Highway Sprint',
    mode: 'highway',
    districtId: 'beachfront',
    description: 'Blast north past the skyline, cross the arched Causeway Bridge into Starlight Marina.',
    rewardCash: 45000,
    rewardXp: 850,
    rivalsCount: 3,
    color: '#22d3ee',
    waypoints: [
      [0, -160],
      [0, -60],
      [0, 0],
      [92, 0],
      [185, 0],
      [185, 110],
      [185, 220],
      [270, 220],
      [270, 60],
    ],
  },
  {
    id: 'drift_marina',
    name: 'Miracle Mile Drift Jam',
    mode: 'drift',
    districtId: 'shopping',
    description: 'Hold high slip angles down Miracle Mile & Downtown boulevards before time expires.',
    rewardCash: 30000,
    rewardXp: 600,
    timeLimitSec: 75,
    targetDriftPts: 6000,
    rivalsCount: 0,
    color: '#f472b6',
    waypoints: [
      [-50, 220],
      [-140, 220],
      [-140, 120],
      [-220, 120],
      [-220, 220],
      [-140, 320],
      [0, 320],
    ],
  },
  {
    id: 'trial_airport',
    name: 'Vice Intl Runway Time Trial',
    mode: 'timetrial',
    districtId: 'airport',
    description: 'Flat-out 320m airport runway blast & apron loop against the stopwatch.',
    rewardCash: 25000,
    rewardXp: 500,
    timeLimitSec: 55,
    goldTimeSec: 28,
    rivalsCount: 0,
    color: '#facc15',
    waypoints: [
      [-370, -410],
      [-370, -290],
      [-370, -170],
      [-310, -290],
      [-370, -290],
      [-370, -430],
    ],
  },
  {
    id: 'trial_ridge',
    name: 'Sierra Vista Ridge Attack',
    mode: 'timetrial',
    districtId: 'mountains',
    description: 'Climb the sweeping mountain ridge highway at speed with precision braking.',
    rewardCash: 40000,
    rewardXp: 780,
    timeLimitSec: 60,
    goldTimeSec: 32,
    rivalsCount: 0,
    color: '#84cc16',
    waypoints: [
      [-420, -120],
      [-420, 20],
      [-420, 160],
      [-420, 280],
      [-420, 410],
      [-280, 420],
      [-140, 420],
    ],
  },
];

export const RACE_MAP: Record<RaceId, RaceDefinition> = Object.fromEntries(
  RACE_EVENTS.map((r) => [r.id, r])
) as Record<RaceId, RaceDefinition>;

export interface RaceCollisionEvent {
  pushX: number; // Position correction to apply to player
  pushZ: number;
  dvx: number; // Velocity impulse to apply to player
  dvz: number;
  impactSpeedMs: number;
  localX: number;
  localZ: number;
  hitX: number;
  hitY: number;
  hitZ: number;
  rivalName: string;
}

interface ActiveRival {
  name: string;
  carId: CarId;
  color: string;
  rig: AiVehicleRig;
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  yaw: number;
  wpIdx: number;
  speed: number;
  maxSpeed: number;
  laneOffset: number;
  dynamicLaneOffset: number;
  overtakeTimer: number;
}

const RIVAL_ROSTER: Array<{ name: string; carId: CarId; color: string; pace: number }> = [
  { name: 'VEX', carId: 'centenario', color: '#f59e0b', pace: 0.94 },
  { name: 'KAI', carId: 'r34Gtr', color: '#0ea5e9', pace: 0.87 },
  { name: 'NOVA', carId: 'porsche930', color: '#ec4899', pace: 0.82 },
];

export class RaceSystem {
  private scene: Scene;
  private gateRoot: TransformNode;
  private gateMat: PBRMaterial;
  private gateBeaconMat: PBRMaterial;
  private activeDef: RaceDefinition | null = null;
  private rivals: ActiveRival[] = [];
  private checkpointIdx = 0;
  private countdown = 0;
  private lastCountdownBeep = 4;
  private elapsedSec = 0;
  private driftScore = 0;
  private driftCombo = 1;
  private comboDecay = 0;
  private finished = false;
  private resultMedal: RaceStatus['resultMedal'] = null;
  private resultCash = 0;
  private resultXp = 0;
  private spawningRivals = false;

  public onFinish?: (def: RaceDefinition, medal: RaceStatus['resultMedal'], cash: number, xp: number, timeSec: number, driftPts: number) => void;
  public onBeep?: (freq: number, dur?: number) => void;

  constructor(scene: Scene) {
    this.scene = scene;
    this.gateRoot = new TransformNode('race_checkpoint_gate', scene);

    this.gateMat = new PBRMaterial('race_gate_mat', scene);
    this.gateMat.albedoColor = new Color3(0.14, 0.88, 1.0);
    this.gateMat.emissiveColor = new Color3(0.14, 0.88, 1.0);
    this.gateMat.emissiveIntensity = 2.6;
    this.gateMat.alpha = 0.72;
    this.gateMat.unlit = true;

    this.gateBeaconMat = new PBRMaterial('race_beacon_mat', scene);
    this.gateBeaconMat.albedoColor = new Color3(1.0, 0.78, 0.14);
    this.gateBeaconMat.emissiveColor = new Color3(1.0, 0.78, 0.14);
    this.gateBeaconMat.emissiveIntensity = 1.6;
    this.gateBeaconMat.alpha = 0.24;
    this.gateBeaconMat.transparencyMode = PBRMaterial.PBRMATERIAL_ALPHABLEND;
    this.gateBeaconMat.unlit = true;

    const ring = MeshBuilder.CreateTorus('cp_ring', { diameter: 14, thickness: 0.45, tessellation: 28 }, scene);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.35;
    ring.material = this.gateMat;
    ring.parent = this.gateRoot;

    const beam = MeshBuilder.CreateCylinder('cp_beam', { diameter: 13.8, height: 6.2, tessellation: 24, cap: Mesh.NO_CAP }, scene);
    beam.position.y = 3.1;
    beam.material = this.gateBeaconMat;
    this.gateBeaconMat.alpha = 0.08;
    beam.parent = this.gateRoot;

    const pillarL = MeshBuilder.CreateBox('cp_pil_l', { width: 0.42, height: 6.6, depth: 0.42 }, scene);
    pillarL.position.set(-7, 3.3, 0);
    pillarL.material = this.gateMat;
    pillarL.parent = this.gateRoot;

    const pillarR = MeshBuilder.CreateBox('cp_pil_r', { width: 0.42, height: 6.6, depth: 0.42 }, scene);
    pillarR.position.set(7, 3.3, 0);
    pillarR.material = this.gateMat;
    pillarR.parent = this.gateRoot;

    const archTop = MeshBuilder.CreateBox('cp_arch', { width: 14.8, height: 0.46, depth: 0.56 }, scene);
    archTop.position.set(0, 6.6, 0);
    archTop.material = this.gateMat;
    archTop.parent = this.gateRoot;

    const archSub = MeshBuilder.CreateBox('cp_arch_sub', { width: 13.4, height: 0.16, depth: 0.2 }, scene);
    archSub.position.set(0, 5.9, 0);
    archSub.material = this.gateBeaconMat;
    archSub.parent = this.gateRoot;

    this.gateRoot.setEnabled(false);
  }

  public start(id: RaceId): { spawnX: number; spawnY: number; spawnZ: number; spawnYaw: number } {
    this.abort();
    const def = RACE_MAP[id];
    this.activeDef = def;
    this.checkpointIdx = 1; // Start at waypoint[0], race to waypoint[1]!
    this.countdown = 3.0;
    this.lastCountdownBeep = 4;
    this.elapsedSec = 0;
    this.driftScore = 0;
    this.driftCombo = 1;
    this.comboDecay = 0;
    this.finished = false;
    this.resultMedal = null;
    this.resultCash = 0;
    this.resultXp = 0;

    const c = Color3.FromHexString(def.color);
    this.gateMat.albedoColor = c;
    this.gateMat.emissiveColor = c;
    this.gateBeaconMat.albedoColor = c;
    this.gateBeaconMat.emissiveColor = c;

    const [sx, sz] = def.waypoints[0];
    const [nx, nz] = def.waypoints[1];
    const spawnYaw = Math.atan2(nx - sx, nz - sz);
    const surf = sampleWorldSurface(sx, sz);

    this.positionGate();
    this.gateRoot.setEnabled(true);

    // Spawn real high-detail CC BY 4.0 AI rival cars for street/highway races
    if (def.rivalsCount > 0 && !this.spawningRivals) {
      this.spawningRivals = true;
      const rx = Math.cos(spawnYaw);
      const rz = -Math.sin(spawnYaw);
      const fx = Math.sin(spawnYaw);
      const fz = Math.cos(spawnYaw);
      const count = Math.min(def.rivalsCount, RIVAL_ROSTER.length);
      Promise.all(
        RIVAL_ROSTER.slice(0, count).map(async (r, i) => {
          try {
            const rig = await loadAiVehicle(this.scene, r.carId, r.color, false, `rival_${r.name}`);
            if (!this.activeDef || this.activeDef.id !== def.id) {
              rig.dispose();
              return null;
            }
            const laneOffset = i === 0 ? -3.8 : i === 1 ? 3.8 : 0;
            const backOff = i === 2 ? -7.2 : -0.6;
            const ix = sx + rx * laneOffset + fx * backOff;
            const iz = sz + rz * laneOffset + fz * backOff;
            const s = sampleWorldSurface(ix, iz);
            rig.root.position.set(ix, s.y, iz);
            rig.root.rotation.y = spawnYaw;
            return {
              name: r.name,
              carId: r.carId,
              color: r.color,
              rig,
              x: ix,
              y: s.y,
              z: iz,
              vx: 0,
              vz: 0,
              yaw: spawnYaw,
              wpIdx: 1,
              speed: 0,
              maxSpeed: (def.mode === 'highway' ? 68 : 60) * r.pace,
              laneOffset: (i - 1) * 3.1,
              dynamicLaneOffset: (i - 1) * 3.1,
              overtakeTimer: 0,
            } satisfies ActiveRival;
          } catch {
            return null;
          }
        })
      ).then((loaded) => {
        this.spawningRivals = false;
        this.rivals = loaded.filter((x): x is ActiveRival => Boolean(x));
      });
    }

    return { spawnX: sx, spawnY: surf.y, spawnZ: sz, spawnYaw };
  }

  public abort(): void {
    this.activeDef = null;
    this.finished = false;
    this.gateRoot.setEnabled(false);
    for (const r of this.rivals) {
      r.rig.dispose();
    }
    this.rivals = [];
  }

  public isFrozen(): boolean {
    return Boolean(this.activeDef && !this.finished && this.countdown > 0);
  }

  private positionGate(): void {
    if (!this.activeDef) return;
    const wp = this.activeDef.waypoints[Math.min(this.checkpointIdx, this.activeDef.waypoints.length - 1)];
    const prev = this.activeDef.waypoints[Math.max(0, this.checkpointIdx - 1)];
    const surf = sampleWorldSurface(wp[0], wp[1]);
    this.gateRoot.position.set(wp[0], surf.y, wp[1]);
    this.gateRoot.rotation.y = Math.atan2(wp[0] - prev[0], wp[1] - prev[1]);
  }

  private getVehicleCircles(x: number, z: number, yaw: number): Array<[number, number]> {
    const fx = Math.sin(yaw);
    const fz = Math.cos(yaw);
    // 3 circles along centerline covering real ~4.6m length x ~1.9m width snugly (no inflated box!)
    return [
      [x - fx * 1.32, z - fz * 1.32],
      [x, z],
      [x + fx * 1.32, z + fz * 1.32],
    ];
  }

  public update(
    dt: number,
    playerX: number,
    playerZ: number,
    playerYaw: number,
    playerVx: number,
    playerVz: number,
    playerSpeedKmh: number,
    driftAngleDeg: number,
    t: number
  ): RaceCollisionEvent[] {
    const collisions: RaceCollisionEvent[] = [];
    if (!this.activeDef || this.finished) return collisions;

    this.gateMat.emissiveIntensity = 2.2 + Math.sin(t * 5) * 0.5;

    if (this.countdown > 0) {
      this.countdown = Math.max(0, this.countdown - dt);
      const sec = Math.ceil(this.countdown);
      if (sec < this.lastCountdownBeep) {
        this.lastCountdownBeep = sec;
        this.onBeep?.(sec === 0 ? 880 : 440, sec === 0 ? 0.35 : 0.16);
      }
      return collisions;
    }

    this.elapsedSec += dt;

    // Drift challenge scoring (angle * speed * combo multiplier)
    if (this.activeDef.mode === 'drift') {
      if (driftAngleDeg > 9 && playerSpeedKmh > 25) {
        const pts = driftAngleDeg * (playerSpeedKmh / 40) * 1.45 * this.driftCombo * dt * 2.2;
        this.driftScore += pts;
        this.driftCombo = Math.min(5, +(this.driftCombo + dt * 0.35).toFixed(2));
        this.comboDecay = 1.8;
      } else if (this.comboDecay > 0) {
        this.comboDecay -= dt;
        if (this.comboDecay <= 0) this.driftCombo = 1;
      }
      if (this.activeDef.timeLimitSec && this.elapsedSec >= this.activeDef.timeLimitSec) {
        this.completeRace(playerX, playerZ);
        return collisions;
      }
    }

    // Check time limit on time trials
    if (this.activeDef.mode === 'timetrial' && this.activeDef.timeLimitSec && this.elapsedSec >= this.activeDef.timeLimitSec) {
      this.completeRace(playerX, playerZ);
      return collisions;
    }

    // Look-ahead AI overtaking & dynamic lane selection + 8-substep SWEPT anti-tunneling collision resolution
    const SUBSTEPS = 8;
    const subDt = dt / SUBSTEPS;
    const CIRCLE_R = 0.96; // Exact half-width of a supercar (~1.92m wide)
    const MIN_DIST = CIRCLE_R * 2.0;

    // Rewind player to start of frame (t) so BOTH player & AI sweep continuously across [t, t+dt] with zero tunneling!
    let simPx = playerX - playerVx * dt;
    let simPz = playerZ - playerVz * dt;
    let simPvx = playerVx;
    let simPvz = playerVz;
    let maxImpact: RaceCollisionEvent | null = null;

    // 1. Compute desired overtaking lane offsets once per frame (measured strictly from road centerline!)
    for (let i = 0; i < this.rivals.length; i++) {
      const r = this.rivals[i];
      const wp = this.activeDef.waypoints[Math.min(r.wpIdx, this.activeDef.waypoints.length - 1)];
      const prevWp = this.activeDef.waypoints[Math.max(0, r.wpIdx - 1)];
      const segDx = wp[0] - prevWp[0];
      const segDz = wp[1] - prevWp[1];
      const segLen = Math.hypot(segDx, segDz) || 1;
      const segRightX = segDz / segLen;
      const segRightZ = -segDx / segLen;

      const fx = Math.sin(r.yaw);
      const fz = Math.cos(r.yaw);
      let desiredLane = r.laneOffset;
      let speedCapMul = 1.0;

      // Check proximity to player + other rivals ahead
      const obstacles: Array<{ ox: number; oz: number; ospeed: number }> = [
        { ox: playerX, oz: playerZ, ospeed: Math.hypot(playerVx, playerVz) },
      ];
      for (let j = 0; j < this.rivals.length; j++) {
        if (j === i) continue;
        obstacles.push({ ox: this.rivals[j].x, oz: this.rivals[j].z, ospeed: this.rivals[j].speed });
      }

      for (const ob of obstacles) {
        const relX = ob.ox - r.x;
        const relZ = ob.oz - r.z;
        const ahead = relX * fx + relZ * fz;
        const lateral = relX * segRightX + relZ * segRightZ;
        if (ahead > -3.5 && ahead < 30 && Math.abs(lateral) < 3.6) {
          // Compute obstacle lane strictly relative to road centerline, then pick clear opposite side!
          const obLane = (ob.ox - prevWp[0]) * segRightX + (ob.oz - prevWp[1]) * segRightZ;
          const dodgeDir = obLane > 1.2 ? -1 : obLane < -1.2 ? 1 : (lateral >= 0 ? -1 : 1);
          const candidate = Math.max(-6.2, Math.min(6.2, obLane + dodgeDir * 4.5));
          desiredLane = candidate;
          r.overtakeTimer = 1.05;
          // Gently check up if very close directly nose-to-tail so AI avoids ramming blindly
          if (ahead > 0 && ahead < 9.0 && Math.abs(lateral) < 2.35 && ob.ospeed < r.speed + 2) {
            speedCapMul = Math.min(speedCapMul, 0.68);
          }
        }
      }

      if (r.overtakeTimer > 0) {
        r.overtakeTimer -= dt;
      } else {
        desiredLane = r.laneOffset;
      }
      r.dynamicLaneOffset += (desiredLane - r.dynamicLaneOffset) * Math.min(1, dt * 4.2);

      const tx = wp[0] + segRightX * r.dynamicLaneOffset;
      const tz = wp[1] + segRightZ * r.dynamicLaneOffset;
      const dx = tx - r.x;
      const dz = tz - r.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 14 && r.wpIdx < this.activeDef.waypoints.length - 1) {
        r.wpIdx++;
      }

      const targetYaw = Math.atan2(dx, dz);
      let dYaw = targetYaw - r.yaw;
      while (dYaw > Math.PI) dYaw -= Math.PI * 2;
      while (dYaw < -Math.PI) dYaw += Math.PI * 2;
      r.yaw += dYaw * Math.min(1, dt * 4.6);

      const cornerFactor = Math.max(0.55, 1 - Math.abs(dYaw) * 0.45);
      const tgtSpeed = r.maxSpeed * cornerFactor * speedCapMul;
      r.speed += (tgtSpeed - r.speed) * Math.min(1, dt * 1.6);
      r.vx = Math.sin(r.yaw) * r.speed;
      r.vz = Math.cos(r.yaw) * r.speed;
    }

    // 2. Integrate BOTH player & rivals in lockstep across 8 swept substeps (anti-tunneling)
    const pRightX = Math.cos(playerYaw);
    const pRightZ = -Math.sin(playerYaw);
    const pFwdX = Math.sin(playerYaw);
    const pFwdZ = Math.cos(playerYaw);

    for (let s = 0; s < SUBSTEPS; s++) {
      simPx += simPvx * subDt;
      simPz += simPvz * subDt;
      for (const r of this.rivals) {
        r.x += r.vx * subDt;
        r.z += r.vz * subDt;
      }

      // Rival <-> Rival separation & elastic bounce
      for (let i = 0; i < this.rivals.length; i++) {
        for (let j = i + 1; j < this.rivals.length; j++) {
          const a = this.rivals[i];
          const b = this.rivals[j];
          if (Math.abs(a.x - b.x) > 7 || Math.abs(a.z - b.z) > 7) continue;
          const ca = this.getVehicleCircles(a.x, a.z, a.yaw);
          const cb = this.getVehicleCircles(b.x, b.z, b.yaw);
          let bestOverlap = 0;
          let bnx = 0;
          let bnz = 0;
          for (const [ax, az] of ca) {
            for (const [bx, bz] of cb) {
              const dx = ax - bx;
              const dz = az - bz;
              const d = Math.hypot(dx, dz);
              if (d < MIN_DIST && d > 0.0001) {
                const ov = MIN_DIST - d;
                if (ov > bestOverlap) {
                  bestOverlap = ov;
                  bnx = dx / d;
                  bnz = dz / d;
                }
              }
            }
          }
          if (bestOverlap > 0) {
            const sep = bestOverlap * 0.52;
            a.x += bnx * sep;
            a.z += bnz * sep;
            b.x -= bnx * sep;
            b.z -= bnz * sep;
            const rvx = a.vx - b.vx;
            const rvz = a.vz - b.vz;
            const vn = rvx * bnx + rvz * bnz;
            if (vn < 0) {
              const imp = -vn * 0.68;
              a.vx += bnx * imp;
              a.vz += bnz * imp;
              b.vx -= bnx * imp;
              b.vz -= bnz * imp;
              a.speed = Math.max(4, a.vx * Math.sin(a.yaw) + a.vz * Math.cos(a.yaw));
              b.speed = Math.max(4, b.vx * Math.sin(b.yaw) + b.vz * Math.cos(b.yaw));
            }
          }
        }
      }

      // Player <-> Rival continuous collision resolution
      const pCircles = this.getVehicleCircles(simPx, simPz, playerYaw);
      for (const r of this.rivals) {
        if (Math.abs(simPx - r.x) > 7 || Math.abs(simPz - r.z) > 7) continue;
        const rCircles = this.getVehicleCircles(r.x, r.z, r.yaw);
        let bestOverlap = 0;
        let bnx = 0;
        let bnz = 0;
        let hitX = (simPx + r.x) * 0.5;
        let hitZ = (simPz + r.z) * 0.5;
        for (const [px, pz] of pCircles) {
          for (const [rx, rz] of rCircles) {
            const dx = px - rx;
            const dz = pz - rz;
            const d = Math.hypot(dx, dz);
            if (d < MIN_DIST && d > 0.0001) {
              const ov = MIN_DIST - d;
              if (ov > bestOverlap) {
                bestOverlap = ov;
                bnx = dx / d;
                bnz = dz / d;
                hitX = (px + rx) * 0.5;
                hitZ = (pz + rz) * 0.5;
              }
            }
          }
        }
        if (bestOverlap > 0) {
          // Physically separate BOTH vehicles (zero pass-through!)
          const pShare = 0.54;
          const rShare = 0.46;
          simPx += bnx * bestOverlap * pShare;
          simPz += bnz * bestOverlap * pShare;
          r.x -= bnx * bestOverlap * rShare;
          r.z -= bnz * bestOverlap * rShare;

          const rvx = simPvx - r.vx;
          const rvz = simPvz - r.vz;
          const relNormal = rvx * bnx + rvz * bnz;
          let impactSpd = 0;
          if (relNormal < 0) {
            impactSpd = -relNormal;
            const restitution = 0.36;
            const impulse = -(1 + restitution) * relNormal * 0.5;
            const clampedImp = Math.min(24, impulse);
            simPvx += bnx * clampedImp;
            simPvz += bnz * clampedImp;
            r.vx -= bnx * clampedImp;
            r.vz -= bnz * clampedImp;
            r.speed = Math.max(0, r.vx * Math.sin(r.yaw) + r.vz * Math.cos(r.yaw));
            // Slight lateral nudge on rival steering away from contact
            r.dynamicLaneOffset = Math.max(-6.2, Math.min(6.2, r.dynamicLaneOffset - bnx * 1.4));
            r.overtakeTimer = 1.05;
          } else {
            // Side-to-side scrape pushing
            impactSpd = Math.max(2.8, Math.hypot(rvx, rvz) * 0.45);
          }

          const relHitX = hitX - simPx;
          const relHitZ = hitZ - simPz;
          const localX = relHitX * pRightX + relHitZ * pRightZ;
          const localZ = relHitX * pFwdX + relHitZ * pFwdZ;

          if (!maxImpact || impactSpd > maxImpact.impactSpeedMs) {
            maxImpact = {
              pushX: 0,
              pushZ: 0,
              dvx: simPvx - playerVx,
              dvz: simPvz - playerVz,
              impactSpeedMs: impactSpd,
              localX,
              localZ,
              hitX,
              hitY: r.y + 0.55,
              hitZ,
              rivalName: r.name,
            };
          }
        }
      }
    }

    if (maxImpact) {
      maxImpact.pushX = Math.max(-2.4, Math.min(2.4, simPx - playerX));
      maxImpact.pushZ = Math.max(-2.4, Math.min(2.4, simPz - playerZ));
      maxImpact.dvx = Math.max(-26, Math.min(26, simPvx - playerVx));
      maxImpact.dvz = Math.max(-26, Math.min(26, simPvz - playerVz));
      collisions.push(maxImpact);
    }

    // Sync rival meshes cleanly
    for (const r of this.rivals) {
      const rs = sampleWorldSurface(r.x, r.z);
      r.y += (rs.y - r.y) * Math.min(1, dt * 12);
      r.rig.root.position.set(r.x, r.y, r.z);
      r.rig.root.rotation.y = r.yaw;
    }

    // Player checkpoint gate detection
    const wp = this.activeDef.waypoints[this.checkpointIdx];
    const distToWp = Math.hypot(simPx - wp[0], simPz - wp[1]);
    if (distToWp < 12.5) {
      this.onBeep?.(660, 0.14);
      if (this.checkpointIdx < this.activeDef.waypoints.length - 1) {
        this.checkpointIdx++;
        this.positionGate();
      } else {
        if (this.activeDef.mode === 'drift') {
          this.checkpointIdx = 0;
          this.positionGate();
        } else {
          this.completeRace(simPx, simPz);
        }
      }
    }

    return collisions;
  }

  private computePosition(playerX: number, playerZ: number): number {
    if (!this.activeDef || this.rivals.length === 0) return 1;
    const wp = this.activeDef.waypoints[Math.min(this.checkpointIdx, this.activeDef.waypoints.length - 1)];
    const pDist = Math.hypot(playerX - wp[0], playerZ - wp[1]);
    const pProg = this.checkpointIdx * 10000 - pDist;
    let rank = 1;
    for (const r of this.rivals) {
      const rwp = this.activeDef.waypoints[Math.min(r.wpIdx, this.activeDef.waypoints.length - 1)];
      const rDist = Math.hypot(r.x - rwp[0], r.z - rwp[1]);
      const rProg = r.wpIdx * 10000 - rDist;
      if (rProg > pProg) rank++;
    }
    return rank;
  }

  private completeRace(playerX = 0, playerZ = 0): void {
    if (!this.activeDef) return;
    this.finished = true;
    this.gateRoot.setEnabled(false);

    let medal: RaceStatus['resultMedal'] = 'FINISH';
    let cash = Math.round(this.activeDef.rewardCash * 0.45);
    let xp = Math.round(this.activeDef.rewardXp * 0.5);

    if (this.activeDef.mode === 'drift') {
      const tgt = this.activeDef.targetDriftPts || 5000;
      if (this.driftScore >= tgt) {
        medal = 'GOLD';
        cash = this.activeDef.rewardCash + Math.round(this.driftScore * 1.2);
        xp = this.activeDef.rewardXp;
      } else if (this.driftScore >= tgt * 0.6) {
        medal = 'SILVER';
        cash = Math.round(this.activeDef.rewardCash * 0.72);
        xp = Math.round(this.activeDef.rewardXp * 0.75);
      } else {
        medal = 'BRONZE';
      }
    } else if (this.activeDef.mode === 'timetrial') {
      const g = this.activeDef.goldTimeSec || 30;
      if (this.elapsedSec <= g) {
        medal = 'GOLD';
        cash = this.activeDef.rewardCash;
        xp = this.activeDef.rewardXp;
      } else if (this.elapsedSec <= g * 1.28) {
        medal = 'SILVER';
        cash = Math.round(this.activeDef.rewardCash * 0.7);
        xp = Math.round(this.activeDef.rewardXp * 0.75);
      } else {
        medal = 'BRONZE';
      }
    } else {
      const pos = this.computePosition(playerX, playerZ);
      if (pos === 1) {
        medal = 'WIN';
        cash = this.activeDef.rewardCash;
        xp = this.activeDef.rewardXp;
      } else if (pos === 2) {
        medal = 'SILVER';
        cash = Math.round(this.activeDef.rewardCash * 0.72);
        xp = Math.round(this.activeDef.rewardXp * 0.75);
      } else {
        medal = 'BRONZE';
      }
    }

    this.resultMedal = medal;
    this.resultCash = cash;
    this.resultXp = xp;
    this.onBeep?.(medal === 'WIN' || medal === 'GOLD' ? 988 : 523, 0.4);
    this.onFinish?.(this.activeDef, medal, cash, xp, this.elapsedSec, Math.round(this.driftScore));
  }

  public getStatus(playerX: number, playerZ: number): RaceStatus {
    const rivals: RaceRivalMarker[] = this.rivals.map((r) => ({
      x: r.x,
      z: r.z,
      yaw: r.yaw,
      color: r.color,
      name: r.name,
    }));
    const wp = this.activeDef ? this.activeDef.waypoints[Math.min(this.checkpointIdx, this.activeDef.waypoints.length - 1)] : null;
    return {
      active: Boolean(this.activeDef),
      raceId: this.activeDef?.id || null,
      raceName: this.activeDef?.name || '',
      mode: this.activeDef?.mode || null,
      countdown: Math.ceil(this.countdown),
      elapsedSec: Number(this.elapsedSec.toFixed(1)),
      timeLimitSec: this.activeDef?.timeLimitSec || 0,
      checkpointIndex: this.checkpointIdx,
      totalCheckpoints: this.activeDef?.waypoints.length || 0,
      nextWaypoint: wp,
      position: this.computePosition(playerX, playerZ),
      totalRacers: 1 + this.rivals.length,
      driftScore: Math.round(this.driftScore),
      driftCombo: Number(this.driftCombo.toFixed(1)),
      finished: this.finished,
      resultMedal: this.resultMedal,
      resultCash: this.resultCash,
      resultXp: this.resultXp,
      rivals,
    };
  }
}
