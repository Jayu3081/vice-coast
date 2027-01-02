import {
  Color3,
  Color4,
  DynamicTexture,
  Mesh,
  MeshBuilder,
  PBRMaterial,
  ParticleSystem,
  Scene,
  Texture,
  TransformNode,
  Vector3,
} from '@babylonjs/core';
import type { VehicleDamageState } from '../types';

export interface DamageImpactResult {
  zone: 'front' | 'rear' | 'left' | 'right';
  severity: number; // 0..1
  amount: number; // integrity points subtracted
  glassShattered: boolean;
  lightBroken: boolean;
}

export interface DamagePhysicsMultipliers {
  enginePowerMul: number;
  gripMul: number;
  brakeMul: number;
  steerPull: number;
  headlightLeftOk: boolean;
  headlightRightOk: boolean;
  taillightLeftOk: boolean;
  taillightRightOk: boolean;
  headlightFlicker: boolean;
}

export function createPristineDamage(): VehicleDamageState {
  return {
    overall: 100,
    front: 100,
    rear: 100,
    left: 100,
    right: 100,
    engine: 100,
    suspension: 100,
    brokenHeadlightLeft: false,
    brokenHeadlightRight: false,
    brokenTaillightLeft: false,
    brokenTaillightRight: false,
    windshieldCrack: 0,
    repairCost: 0,
  };
}

/**
 * Real-time multi-zone vehicle damage system:
 * - Tracks 6 integrity zones (front/rear/left/right/engine/suspension)
 * - Renders procedural cracked windshield, paint scrape/dent decals, and sagging bumper/bonnet trim
 * - Fires metallic spark, glass shard, debris bursts + continuous engine bay smoke/steam when damaged
 * - Computes honest handling/engine/grip penalties until repaired in Garage
 */
export class VehicleDamageSystem {
  private scene: Scene;
  private state: VehicleDamageState = createPristineDamage();
  private attachedRoot: TransformNode | null = null;
  private damageGroup: TransformNode | null = null;

  // Visual overlays attached per active hero car
  private crackPlane: Mesh | null = null;
  private crackTex: DynamicTexture | null = null;
  private frontScuff: Mesh | null = null;
  private rearScuff: Mesh | null = null;
  private leftScuff: Mesh | null = null;
  private rightScuff: Mesh | null = null;
  private frontDentBar: Mesh | null = null;
  private rearDentBar: Mesh | null = null;
  private bonnetLip: Mesh | null = null;

  // Particle emitters (world-space)
  private sparkBurst: ParticleSystem | null = null;
  private debrisBurst: ParticleSystem | null = null;
  private glassBurst: ParticleSystem | null = null;
  private engineSmoke: ParticleSystem | null = null;

  private lastImpactMs = 0;
  private carHalfW = 0.96;
  private carHalfL = 2.25;
  private carHeight = 1.18;

  constructor(scene: Scene) {
    this.scene = scene;
    this.initParticles();
  }

  private initParticles(): void {
    // Crisp glowing spark streak texture
    const sc = document.createElement('canvas');
    sc.width = 32;
    sc.height = 32;
    const sctx = sc.getContext('2d')!;
    const sg = sctx.createRadialGradient(16, 16, 1, 16, 16, 14);
    sg.addColorStop(0, 'rgba(255,250,210,1)');
    sg.addColorStop(0.45, 'rgba(255,165,30,0.9)');
    sg.addColorStop(1, 'rgba(255,80,0,0)');
    sctx.fillStyle = sg;
    sctx.fillRect(0, 0, 32, 32);
    const sparkTex = new Texture(sc.toDataURL(), this.scene);

    const sp = new ParticleSystem('dmg_sparks', 180, this.scene);
    sp.particleTexture = sparkTex;
    sp.emitter = new Vector3(0, -100, 0);
    sp.minSize = 0.08;
    sp.maxSize = 0.24;
    sp.minLifeTime = 0.14;
    sp.maxLifeTime = 0.42;
    sp.gravity = new Vector3(0, -18, 0);
    sp.direction1 = new Vector3(-5.5, 1.5, -5.5);
    sp.direction2 = new Vector3(5.5, 6.2, 5.5);
    sp.color1 = new Color4(1.0, 0.92, 0.55, 1.0);
    sp.color2 = new Color4(1.0, 0.45, 0.08, 0.95);
    sp.colorDead = new Color4(0.8, 0.15, 0.0, 0.0);
    sp.emitRate = 0;
    sp.blendMode = ParticleSystem.BLENDMODE_ADD;
    sp.start();
    this.sparkBurst = sp;

    // Carbon/paint debris chips
    const dc = document.createElement('canvas');
    dc.width = 16;
    dc.height = 16;
    const dctx = dc.getContext('2d')!;
    dctx.fillStyle = '#3b3f46';
    dctx.fillRect(2, 3, 11, 9);
    const debTex = new Texture(dc.toDataURL(), this.scene);

    const db = new ParticleSystem('dmg_debris', 120, this.scene);
    db.particleTexture = debTex;
    db.emitter = new Vector3(0, -100, 0);
    db.minSize = 0.06;
    db.maxSize = 0.16;
    db.minLifeTime = 0.4;
    db.maxLifeTime = 1.0;
    db.gravity = new Vector3(0, -22, 0);
    db.direction1 = new Vector3(-4.2, 2.2, -4.2);
    db.direction2 = new Vector3(4.2, 5.8, 4.2);
    db.color1 = new Color4(0.25, 0.25, 0.28, 1);
    db.color2 = new Color4(0.65, 0.68, 0.74, 0.95);
    db.colorDead = new Color4(0.2, 0.2, 0.2, 0);
    db.emitRate = 0;
    db.start();
    this.debrisBurst = db;

    // Glass fragment sparkles
    const gc = document.createElement('canvas');
    gc.width = 16;
    gc.height = 16;
    const gctx = gc.getContext('2d')!;
    gctx.fillStyle = 'rgba(215,240,255,0.95)';
    gctx.beginPath();
    gctx.moveTo(8, 1);
    gctx.lineTo(15, 10);
    gctx.lineTo(5, 15);
    gctx.closePath();
    gctx.fill();
    const glassTex = new Texture(gc.toDataURL(), this.scene);

    const gb = new ParticleSystem('dmg_glass', 80, this.scene);
    gb.particleTexture = glassTex;
    gb.emitter = new Vector3(0, -100, 0);
    gb.minSize = 0.05;
    gb.maxSize = 0.14;
    gb.minLifeTime = 0.35;
    gb.maxLifeTime = 0.85;
    gb.gravity = new Vector3(0, -16, 0);
    gb.direction1 = new Vector3(-3.8, 2.0, -3.8);
    gb.direction2 = new Vector3(3.8, 4.8, 3.8);
    gb.color1 = new Color4(0.88, 0.96, 1.0, 0.95);
    gb.color2 = new Color4(0.68, 0.88, 1.0, 0.75);
    gb.colorDead = new Color4(0.8, 0.92, 1.0, 0);
    gb.emitRate = 0;
    gb.start();
    this.glassBurst = gb;

    // Engine bay steam / smoke plume (appears when engine < 55%)
    const mc = document.createElement('canvas');
    mc.width = 64;
    mc.height = 64;
    const mctx = mc.getContext('2d')!;
    const mg = mctx.createRadialGradient(32, 32, 4, 32, 32, 30);
    mg.addColorStop(0, 'rgba(225,228,232,0.52)');
    mg.addColorStop(0.5, 'rgba(130,136,144,0.28)');
    mg.addColorStop(1, 'rgba(80,84,92,0)');
    mctx.fillStyle = mg;
    mctx.fillRect(0, 0, 64, 64);
    const smokeTex = new Texture(mc.toDataURL(), this.scene);

    const es = new ParticleSystem('dmg_engine_smoke', 90, this.scene);
    es.particleTexture = smokeTex;
    es.emitter = new Vector3(0, -100, 0);
    es.minEmitBox = new Vector3(-0.38, 0.0, -0.2);
    es.maxEmitBox = new Vector3(0.38, 0.14, 0.25);
    es.minSize = 0.28;
    es.maxSize = 0.72;
    es.addSizeGradient(0, 0.28);
    es.addSizeGradient(1, 1.35);
    es.minLifeTime = 0.5;
    es.maxLifeTime = 1.2;
    es.gravity = new Vector3(0, 1.8, 0);
    es.direction1 = new Vector3(-0.5, 1.4, -1.2);
    es.direction2 = new Vector3(0.5, 2.5, -0.4);
    es.color1 = new Color4(0.86, 0.88, 0.90, 0.38);
    es.color2 = new Color4(0.26, 0.27, 0.30, 0.32);
    es.colorDead = new Color4(0.2, 0.2, 0.24, 0);
    es.emitRate = 0;
    es.start();
    this.engineSmoke = es;
  }

  private makeScuffTexture(name: string): DynamicTexture {
    const dt = new DynamicTexture(name, { width: 256, height: 128 }, this.scene, false);
    dt.hasAlpha = true;
    const ctx = dt.getContext() as CanvasRenderingContext2D;
    ctx.clearRect(0, 0, 256, 128);
    // Realistic diagonal scratch & dent bruising pattern
    for (let i = 0; i < 16; i++) {
      ctx.strokeStyle = i % 3 === 0 ? 'rgba(205,212,222,0.72)' : 'rgba(18,20,24,0.82)';
      ctx.lineWidth = 1.5 + Math.random() * 4.5;
      ctx.beginPath();
      const sy = 18 + Math.random() * 92;
      ctx.moveTo(16 + Math.random() * 45, sy);
      ctx.lineTo(180 + Math.random() * 62, sy + (Math.random() - 0.5) * 32);
      ctx.stroke();
    }
    const dg = ctx.createRadialGradient(128, 64, 6, 128, 64, 88);
    dg.addColorStop(0, 'rgba(10,12,16,0.68)');
    dg.addColorStop(0.6, 'rgba(28,32,38,0.28)');
    dg.addColorStop(1, 'rgba(28,32,38,0)');
    ctx.fillStyle = dg;
    ctx.fillRect(0, 0, 256, 128);
    dt.update();
    return dt;
  }

  private drawWindshieldCracks(level: number): void {
    if (!this.crackTex) return;
    const ctx = this.crackTex.getContext() as CanvasRenderingContext2D;
    ctx.clearRect(0, 0, 512, 256);
    if (level <= 0) {
      this.crackTex.update();
      return;
    }
    const drawSpider = (cx: number, cy: number, rays: number, rad: number) => {
      ctx.strokeStyle = 'rgba(235,248,255,0.85)';
      ctx.lineWidth = 2.2;
      for (let i = 0; i < rays; i++) {
        const a = (i / rays) * Math.PI * 2 + (Math.random() - 0.5) * 0.28;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        let px = cx;
        let py = cy;
        const segs = 4;
        for (let s = 1; s <= segs; s++) {
          const r = (rad * s) / segs;
          const jitter = (Math.random() - 0.5) * 0.16;
          px = cx + Math.cos(a + jitter) * r;
          py = cy + Math.sin(a + jitter) * r;
          ctx.lineTo(px, py);
        }
        ctx.stroke();
      }
      ctx.lineWidth = 1.2;
      ctx.strokeStyle = 'rgba(210,238,255,0.58)';
      for (let ring = 1; ring <= level; ring++) {
        ctx.beginPath();
        ctx.arc(cx, cy, rad * 0.26 * ring, 0, Math.PI * 2);
        ctx.stroke();
      }
    };
    drawSpider(165, 130, 10 + level * 2, 55 + level * 22);
    if (level >= 2) drawSpider(340, 118, 12, 62 + level * 18);
    if (level >= 3) drawSpider(252, 160, 16, 125);
    this.crackTex.update();
  }

  public attachToCar(bodyPivot: TransformNode, carLength: number, carWidth = 1.92, carHeight = 1.18): void {
    this.detach();
    this.attachedRoot = bodyPivot;
    this.carHalfW = Math.max(0.84, carWidth * 0.49);
    this.carHalfL = Math.max(2.05, carLength * 0.48);
    this.carHeight = Math.max(1.05, carHeight);

    const grp = new TransformNode('vehicle_damage_group', this.scene);
    grp.parent = bodyPivot;
    this.damageGroup = grp;

    // 1. Cracked windshield overlay plane
    this.crackTex = new DynamicTexture('dmg_windshield_crack', { width: 512, height: 256 }, this.scene, false);
    this.crackTex.hasAlpha = true;
    const crackMat = new PBRMaterial('dmg_crack_mat', this.scene);
    crackMat.albedoTexture = this.crackTex;
    crackMat.emissiveTexture = this.crackTex;
    crackMat.emissiveIntensity = 0.35;
    crackMat.useAlphaFromAlbedoTexture = true;
    crackMat.backFaceCulling = false;
    crackMat.roughness = 0.15;

    const cp = MeshBuilder.CreatePlane('dmg_crack_plane', { width: this.carHalfW * 1.38, height: 0.56 }, this.scene);
    cp.parent = grp;
    cp.position.set(0, this.carHeight * 0.72, 0.76);
    cp.rotation.x = 1.05;
    cp.material = crackMat;
    cp.isPickable = false;
    this.crackPlane = cp;

    // 2. Scuff / paint scrape decals on all 4 sides
    const scuffTex = this.makeScuffTexture('dmg_scuff_tex');
    const makeScuffMat = (name: string) => {
      const m = new PBRMaterial(name, this.scene);
      m.albedoTexture = scuffTex;
      m.useAlphaFromAlbedoTexture = true;
      m.roughness = 0.85;
      m.metallic = 0.2;
      m.backFaceCulling = false;
      m.alpha = 0;
      return m;
    };

    this.frontScuff = MeshBuilder.CreatePlane('dmg_scuff_f', { width: this.carHalfW * 1.48, height: 0.42 }, this.scene);
    this.frontScuff.parent = grp;
    this.frontScuff.position.set(0, 0.44, this.carHalfL + 0.04);
    this.frontScuff.rotation.y = Math.PI;
    this.frontScuff.material = makeScuffMat('dmg_sf_mat');

    this.rearScuff = MeshBuilder.CreatePlane('dmg_scuff_r', { width: this.carHalfW * 1.48, height: 0.42 }, this.scene);
    this.rearScuff.parent = grp;
    this.rearScuff.position.set(0, 0.52, -this.carHalfL - 0.04);
    this.rearScuff.material = makeScuffMat('dmg_sr_mat');

    this.leftScuff = MeshBuilder.CreatePlane('dmg_scuff_l', { width: this.carHalfL * 1.15, height: 0.44 }, this.scene);
    this.leftScuff.parent = grp;
    this.leftScuff.position.set(-this.carHalfW - 0.04, 0.48, 0);
    this.leftScuff.rotation.y = Math.PI / 2;
    this.leftScuff.material = makeScuffMat('dmg_sl_mat');

    this.rightScuff = MeshBuilder.CreatePlane('dmg_scuff_ri', { width: this.carHalfL * 1.15, height: 0.44 }, this.scene);
    this.rightScuff.parent = grp;
    this.rightScuff.position.set(this.carHalfW + 0.04, 0.48, 0);
    this.rightScuff.rotation.y = -Math.PI / 2;
    this.rightScuff.material = makeScuffMat('dmg_sri_mat');

    // 3. Crumpled / drooping bumper trim & popped hood carbon lip (visible on moderate-heavy crashes)
    const dentMat = new PBRMaterial('dmg_dent_mat', this.scene);
    dentMat.albedoColor = new Color3(0.11, 0.12, 0.14);
    dentMat.metallic = 0.6;
    dentMat.roughness = 0.68;

    this.frontDentBar = MeshBuilder.CreateBox('dmg_front_bumper_sag', { width: this.carHalfW * 1.55, height: 0.09, depth: 0.16 }, this.scene);
    this.frontDentBar.parent = grp;
    this.frontDentBar.position.set(0, 0.24, this.carHalfL + 0.02);
    this.frontDentBar.material = dentMat;
    this.frontDentBar.setEnabled(false);

    this.rearDentBar = MeshBuilder.CreateBox('dmg_rear_bumper_sag', { width: this.carHalfW * 1.5, height: 0.09, depth: 0.15 }, this.scene);
    this.rearDentBar.parent = grp;
    this.rearDentBar.position.set(0, 0.28, -this.carHalfL - 0.02);
    this.rearDentBar.material = dentMat;
    this.rearDentBar.setEnabled(false);

    this.bonnetLip = MeshBuilder.CreateBox('dmg_bonnet_buckled', { width: this.carHalfW * 1.18, height: 0.055, depth: 0.58 }, this.scene);
    this.bonnetLip.parent = grp;
    this.bonnetLip.position.set(0, 0.78, this.carHalfL * 0.56);
    this.bonnetLip.rotation.x = -0.22;
    this.bonnetLip.material = dentMat;
    this.bonnetLip.setEnabled(false);

    this.syncVisuals();
  }

  public detach(): void {
    this.damageGroup?.dispose(false, true);
    this.damageGroup = null;
    this.crackPlane = null;
    this.crackTex?.dispose();
    this.crackTex = null;
    this.frontScuff = null;
    this.rearScuff = null;
    this.leftScuff = null;
    this.rightScuff = null;
    this.frontDentBar = null;
    this.rearDentBar = null;
    this.bonnetLip = null;
    this.attachedRoot = null;
  }

  public applyImpact(
    impactSpeedMs: number,
    localX: number, // negative = left, positive = right
    localZ: number, // positive = front, negative = rear
    worldHitPos: Vector3
  ): DamageImpactResult | null {
    const now = performance.now();
    if (impactSpeedMs < 2.6 || now - this.lastImpactMs < 130) return null;
    this.lastImpactMs = now;

    const severity = Math.max(0.08, Math.min(1.0, (impactSpeedMs - 2.2) / 36));
    const amount = Math.round(severity * 28 + 2.5);

    // Determine primary impact zone from local impact vector
    let zone: 'front' | 'rear' | 'left' | 'right';
    if (Math.abs(localZ) >= Math.abs(localX) * 0.85) {
      zone = localZ >= 0 ? 'front' : 'rear';
    } else {
      zone = localX < 0 ? 'left' : 'right';
    }

    const st = this.state;
    st[zone] = Math.max(0, st[zone] - amount);
    if (zone === 'front') {
      st.engine = Math.max(0, st.engine - Math.round(amount * 0.85));
      st.suspension = Math.max(0, st.suspension - Math.round(amount * 0.45));
    } else if (zone === 'rear') {
      st.engine = Math.max(0, st.engine - Math.round(amount * 0.25));
      st.suspension = Math.max(0, st.suspension - Math.round(amount * 0.35));
    } else {
      st.suspension = Math.max(0, st.suspension - Math.round(amount * 0.65));
    }

    // Break lights & crack windshield progressively based on severity and zone integrity
    let lightBroken = false;
    let glassShattered = false;
    if (zone === 'front') {
      if (st.front < 72 && (localX <= 0.15 || st.front < 45) && !st.brokenHeadlightLeft) {
        st.brokenHeadlightLeft = true;
        lightBroken = true;
      }
      if (st.front < 68 && (localX >= -0.15 || st.front < 40) && !st.brokenHeadlightRight) {
        st.brokenHeadlightRight = true;
        lightBroken = true;
      }
      const nextCrack = st.front < 28 ? 3 : st.front < 55 ? 2 : st.front < 78 && severity > 0.32 ? 1 : st.windshieldCrack;
      if (nextCrack > st.windshieldCrack) {
        st.windshieldCrack = nextCrack;
        glassShattered = true;
      }
    } else if (zone === 'rear') {
      if (st.rear < 72 && localX <= 0.15 && !st.brokenTaillightLeft) {
        st.brokenTaillightLeft = true;
        lightBroken = true;
      }
      if (st.rear < 68 && localX >= -0.15 && !st.brokenTaillightRight) {
        st.brokenTaillightRight = true;
        lightBroken = true;
      }
    } else if (severity > 0.48 && st.windshieldCrack < 2) {
      st.windshieldCrack = Math.min(3, st.windshieldCrack + 1);
      glassShattered = true;
    }

    this.recomputeOverall();
    this.syncVisuals();
    this.fireBurst(worldHitPos, severity, glassShattered || lightBroken);

    return { zone, severity, amount, glassShattered, lightBroken };
  }

  private recomputeOverall(): void {
    const st = this.state;
    const avg = (st.front + st.rear + st.left + st.right + st.engine * 1.4 + st.suspension * 1.2) / 6.6;
    st.overall = Math.max(0, Math.min(100, Math.round(avg)));
    const lost = 100 - st.overall;
    const lightsBroken =
      (st.brokenHeadlightLeft ? 1 : 0) +
      (st.brokenHeadlightRight ? 1 : 0) +
      (st.brokenTaillightLeft ? 1 : 0) +
      (st.brokenTaillightRight ? 1 : 0);
    st.repairCost = lost === 0 && lightsBroken === 0 && st.windshieldCrack === 0
      ? 0
      : Math.round(lost * 115 + lightsBroken * 450 + st.windshieldCrack * 650);
  }

  private syncVisuals(): void {
    const st = this.state;
    const setScuffAlpha = (m: Mesh | null, dmgPct: number) => {
      if (!m || !(m.material instanceof PBRMaterial)) return;
      const a = dmgPct >= 92 ? 0 : Math.min(0.92, ((100 - dmgPct) / 65) * 0.92);
      m.material.alpha = a;
      m.setEnabled(a > 0.03);
    };
    setScuffAlpha(this.frontScuff, st.front);
    setScuffAlpha(this.rearScuff, st.rear);
    setScuffAlpha(this.leftScuff, st.left);
    setScuffAlpha(this.rightScuff, st.right);

    if (this.frontDentBar) {
      this.frontDentBar.setEnabled(st.front < 68);
      this.frontDentBar.rotation.z = st.front < 38 ? 0.11 : 0.04;
      this.frontDentBar.position.y = st.front < 38 ? 0.17 : 0.23;
    }
    if (this.rearDentBar) {
      this.rearDentBar.setEnabled(st.rear < 68);
      this.rearDentBar.rotation.z = st.rear < 38 ? -0.10 : -0.04;
      this.rearDentBar.position.y = st.rear < 38 ? 0.21 : 0.27;
    }
    if (this.bonnetLip) {
      this.bonnetLip.setEnabled(st.front < 45);
      this.bonnetLip.rotation.x = st.front < 25 ? -0.34 : -0.19;
    }
    if (this.crackPlane) {
      this.crackPlane.setEnabled(st.windshieldCrack > 0);
      this.drawWindshieldCracks(st.windshieldCrack);
    }
  }

  private fireBurst(pos: Vector3, severity: number, glass: boolean): void {
    const emitAt = (ps: ParticleSystem | null, count: number) => {
      if (!ps) return;
      ps.emitter = pos.clone().add(new Vector3(0, 0.45, 0));
      ps.manualEmitCount = Math.round(count);
    };
    emitAt(this.sparkBurst, 14 + severity * 44);
    emitAt(this.debrisBurst, 6 + severity * 26);
    if (glass) emitAt(this.glassBurst, 14 + severity * 24);
  }

  public update(carPos: Vector3, carYaw: number, speedMs: number, timeSec: number): void {
    if (!this.engineSmoke) return;
    const eng = this.state.engine;
    if (eng < 58 && this.attachedRoot) {
      const fx = Math.sin(carYaw);
      const fz = Math.cos(carYaw);
      this.engineSmoke.emitter = new Vector3(
        carPos.x + fx * (this.carHalfL * 0.58),
        carPos.y + 0.78,
        carPos.z + fz * (this.carHalfL * 0.58)
      );
      const intensity = (58 - eng) / 58;
      this.engineSmoke.emitRate = Math.round(14 + intensity * 46 + Math.min(20, speedMs * 0.5));
      if (eng < 28) {
        this.engineSmoke.color1 = new Color4(0.18, 0.19, 0.22, 0.58);
      } else {
        this.engineSmoke.color1 = new Color4(0.86, 0.88, 0.90, 0.36);
      }
      // Subtle warning flickers baked cleanly into caller
      void timeSec;
    } else {
      this.engineSmoke.emitRate = 0;
    }
  }

  public getPhysicsMultipliers(timeSec: number): DamagePhysicsMultipliers {
    const st = this.state;
    const engNorm = st.engine / 100;
    const suspNorm = st.suspension / 100;
    const asym = (st.right - st.left) / 100;
    const enginePowerMul = 0.62 + 0.38 * Math.pow(engNorm, 0.85);
    const gripMul = 0.68 + 0.32 * Math.pow(suspNorm, 0.9);
    const brakeMul = 0.72 + 0.28 * suspNorm;
    const steerPull = st.suspension < 75 ? asym * 0.085 : 0;
    const headlightFlicker = st.front < 52 && Math.sin(timeSec * 31) > 0.72;
    return {
      enginePowerMul,
      gripMul,
      brakeMul,
      steerPull,
      headlightLeftOk: !st.brokenHeadlightLeft,
      headlightRightOk: !st.brokenHeadlightRight,
      taillightLeftOk: !st.brokenTaillightLeft,
      taillightRightOk: !st.brokenTaillightRight,
      headlightFlicker,
    };
  }

  public repair(): void {
    this.state = createPristineDamage();
    this.syncVisuals();
    if (this.engineSmoke) this.engineSmoke.emitRate = 0;
  }

  public getState(): VehicleDamageState {
    return { ...this.state };
  }

  public dispose(): void {
    this.detach();
    this.sparkBurst?.dispose();
    this.debrisBurst?.dispose();
    this.glassBurst?.dispose();
    this.engineSmoke?.dispose();
  }
}
