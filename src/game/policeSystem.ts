import { Color3, MeshBuilder, PBRMaterial, Scene, TransformNode } from '@babylonjs/core';
import { loadAiVehicle, type AiVehicleRig } from './vehicleLoader';
import { sampleWorldSurface } from './worldLayout';
import type { PoliceMarker, PoliceStatus } from '../types';

interface PoliceUnit {
  rig: AiVehicleRig;
  x: number;
  y: number;
  z: number;
  yaw: number;
  speed: number;
}

interface RoadblockProp {
  root: TransformNode;
  x: number;
  z: number;
}

/**
 * Full Vice Coast Police Department (VCPD) Pursuit System:
 * - Real CC BY 4.0 r34.glb black-and-white Police Interceptors with flashing red/blue lightbars & PointLights
 * - 1-5★ Wanted Level escalation
 * - Physical barrier/flare roadblocks across boulevards at 2★+
 * - Outrun / Evading cooldown escape bonuses & Bust mechanic
 */
export class PoliceSystem {
  private scene: Scene;
  private units: PoliceUnit[] = [];
  private roadblocks: RoadblockProp[] = [];
  private wantedStars = 0;
  private heat = 0;
  private evading = false;
  private escapeTimer = 0;
  private bustTimer = 0;
  private outcomeToast: string | null = null;
  private outcomeTimer = 0;
  private spawning = false;
  private barrierMat: PBRMaterial;
  private flareMat: PBRMaterial;

  public onEscaped?: (stars: number, bonusCash: number, xp: number) => void;
  public onBusted?: (fine: number) => void;

  constructor(scene: Scene) {
    this.scene = scene;
    this.barrierMat = new PBRMaterial('rb_barrier_mat', scene);
    this.barrierMat.albedoColor = new Color3(0.95, 0.36, 0.08);
    this.barrierMat.roughness = 0.65;

    this.flareMat = new PBRMaterial('rb_flare_mat', scene);
    this.flareMat.albedoColor = new Color3(1.0, 0.14, 0.08);
    this.flareMat.emissiveColor = new Color3(1.0, 0.18, 0.08);
    this.flareMat.emissiveIntensity = 3.8;
    this.flareMat.unlit = true;
  }

  public triggerWanted(stars: number, playerX: number, playerZ: number, playerYaw: number): void {
    const clamped = Math.max(1, Math.min(5, Math.round(stars)));
    this.wantedStars = Math.max(this.wantedStars, clamped);
    this.heat = Math.max(this.heat, this.wantedStars * 20);
    this.evading = false;
    this.escapeTimer = 0;
    this.bustTimer = 0;
    this.ensureUnits(playerX, playerZ, playerYaw);
    if (this.wantedStars >= 2 && this.roadblocks.length === 0) {
      this.spawnRoadblock(playerX, playerZ, playerYaw);
    }
  }

  public clear(): void {
    this.wantedStars = 0;
    this.heat = 0;
    this.evading = false;
    this.escapeTimer = 0;
    this.bustTimer = 0;
    for (const u of this.units) u.rig.dispose();
    this.units = [];
    for (const rb of this.roadblocks) rb.root.dispose(false, true);
    this.roadblocks = [];
  }

  public addHeat(amount: number, playerX: number, playerZ: number, playerYaw: number): void {
    this.heat = Math.min(100, this.heat + amount);
    const nextStars = this.heat >= 85 ? 5 : this.heat >= 65 ? 4 : this.heat >= 42 ? 3 : this.heat >= 22 ? 2 : this.heat >= 8 ? 1 : 0;
    if (nextStars > this.wantedStars) {
      this.wantedStars = nextStars;
      this.ensureUnits(playerX, playerZ, playerYaw);
      if (this.wantedStars >= 2 && this.roadblocks.length < Math.min(2, this.wantedStars - 1)) {
        this.spawnRoadblock(playerX, playerZ, playerYaw);
      }
    }
  }

  private ensureUnits(px: number, pz: number, pyaw: number): void {
    const desired = this.wantedStars === 0 ? 0 : Math.min(4, Math.max(1, this.wantedStars));
    if (this.units.length >= desired || this.spawning) return;
    this.spawning = true;
    const toSpawn = desired - this.units.length;
    const promises: Array<Promise<PoliceUnit | null>> = [];

    for (let i = 0; i < toSpawn; i++) {
      const idx = this.units.length + i;
      promises.push(
        loadAiVehicle(this.scene, 'r34Gtr', '#0e131b', true, `vcpd_${idx}_${Date.now()}`)
          .then((rig) => {
            if (this.wantedStars === 0) {
              rig.dispose();
              return null;
            }
            const angle = pyaw + Math.PI + (idx - 1) * 0.45;
            const dist = 42 + idx * 18;
            const ux = px + Math.sin(angle) * dist;
            const uz = pz + Math.cos(angle) * dist;
            const s = sampleWorldSurface(ux, uz);
            rig.root.position.set(ux, s.y, uz);
            rig.root.rotation.y = pyaw;
            return { rig, x: ux, y: s.y, z: uz, yaw: pyaw, speed: 18 };
          })
          .catch(() => null)
      );
    }
    Promise.all(promises).then((res) => {
      this.spawning = false;
      for (const u of res) {
        if (u) this.units.push(u);
      }
    });
  }

  private spawnRoadblock(px: number, pz: number, pyaw: number): void {
    const root = new TransformNode(`vcpd_roadblock_${Date.now()}`, this.scene);
    const fx = Math.sin(pyaw);
    const fz = Math.cos(pyaw);
    const rx = px + fx * 115;
    const rz = pz + fz * 115;
    const s = sampleWorldSurface(rx, rz);
    root.position.set(rx, s.y, rz);
    root.rotation.y = pyaw;

    for (const bx of [-4.2, -1.6, 1.6, 4.2]) {
      const bar = MeshBuilder.CreateBox(`rb_${bx}`, { width: 2.2, height: 1.05, depth: 0.7 }, this.scene);
      bar.position.set(bx, 0.52, 0);
      bar.material = this.barrierMat;
      bar.parent = root;

      const flare = MeshBuilder.CreateSphere(`rb_fl_${bx}`, { diameter: 0.42, segments: 6 }, this.scene);
      flare.position.set(bx, 1.25, 0);
      flare.material = this.flareMat;
      flare.parent = root;
    }

    this.roadblocks.push({ root, x: rx, z: rz });
  }

  public update(
    dt: number,
    px: number,
    pz: number,
    pyaw: number,
    playerSpeedKmh: number,
    t: number,
    disabled: boolean
  ): { closestDist: number; hitPlayer: boolean; hitRoadblock: boolean } {
    if (this.outcomeTimer > 0) {
      this.outcomeTimer -= dt;
      if (this.outcomeTimer <= 0) this.outcomeToast = null;
    }

    if (disabled || this.wantedStars === 0) {
      return { closestDist: 999, hitPlayer: false, hitRoadblock: false };
    }

    // Occasional flash pulse on flares
    this.flareMat.emissiveIntensity = 2.6 + Math.sin(t * 10) * 1.4;

    let closest = 999;
    let hitPlayer = false;
    let hitRoadblock = false;

    for (const u of this.units) {
      const dx = px - u.x;
      const dz = pz - u.z;
      const dist = Math.hypot(dx, dz);
      closest = Math.min(closest, dist);

      const targetYaw = Math.atan2(dx, dz);
      let dYaw = targetYaw - u.yaw;
      while (dYaw > Math.PI) dYaw -= Math.PI * 2;
      while (dYaw < -Math.PI) dYaw += Math.PI * 2;
      u.yaw += dYaw * Math.min(1, dt * 3.8);

      const copMaxSpeed = 48 + this.wantedStars * 5.2;
      const targetSpeed = dist > 16 ? copMaxSpeed : Math.max(12, copMaxSpeed * 0.65);
      u.speed += (targetSpeed - u.speed) * Math.min(1, dt * 1.8);
      u.x += Math.sin(u.yaw) * u.speed * dt;
      u.z += Math.cos(u.yaw) * u.speed * dt;

      // Gently respawn extremely distant units behind player to sustain thrilling chase
      if (dist > 260) {
        u.x = px - Math.sin(pyaw) * 85;
        u.z = pz - Math.cos(pyaw) * 85;
        u.yaw = pyaw;
      }

      const surf = sampleWorldSurface(u.x, u.z);
      u.y += (surf.y - u.y) * Math.min(1, dt * 12);
      u.rig.root.position.set(u.x, u.y, u.z);
      u.rig.root.rotation.y = u.yaw;
      u.rig.setFlash(t);

      if (dist < 3.6) {
        hitPlayer = true;
      }
    }

    // Roadblock proximity bump
    for (const rb of this.roadblocks) {
      if (Math.hypot(px - rb.x, pz - rb.z) < 4.5) {
        hitRoadblock = true;
      }
    }

    // Escape / Evading timer vs Bust check
    if (closest > 110 && this.units.length > 0) {
      this.evading = true;
      this.escapeTimer += dt;
      this.bustTimer = 0;
      if (this.escapeTimer >= 7.0) {
        const stars = this.wantedStars;
        const bonus = stars * 15000;
        const xp = stars * 280;
        this.outcomeToast = `ESCAPED! +$${bonus.toLocaleString()}`;
        this.outcomeTimer = 3.8;
        this.clear();
        this.onEscaped?.(stars, bonus, xp);
      }
    } else {
      this.evading = false;
      this.escapeTimer = Math.max(0, this.escapeTimer - dt * 1.4);
      if (closest < 8.5 && playerSpeedKmh < 12) {
        this.bustTimer += dt;
        if (this.bustTimer >= 4.2) {
          this.outcomeToast = 'BUSTED! -$5,000 FINE';
          this.outcomeTimer = 3.8;
          this.clear();
          this.onBusted?.(5000);
        }
      } else {
        this.bustTimer = Math.max(0, this.bustTimer - dt * 1.2);
      }
    }

    return { closestDist: closest, hitPlayer, hitRoadblock };
  }

  public getStatus(t: number): PoliceStatus {
    const units: PoliceMarker[] = this.units.map((u) => ({
      x: u.x,
      z: u.z,
      yaw: u.yaw,
      flash: Math.floor(t * 7.5) % 2 === 0,
    }));
    return {
      wantedStars: this.wantedStars,
      heat: Math.round(this.heat),
      evading: this.evading,
      escapeProgress: Math.min(1, this.escapeTimer / 7.0),
      bustProgress: Math.min(1, this.bustTimer / 4.2),
      unitsActive: this.units.length,
      roadblocksActive: this.roadblocks.length,
      outcomeToast: this.outcomeToast,
      units,
      roadblocks: this.roadblocks.map((r) => [r.x, r.z]),
    };
  }
}
