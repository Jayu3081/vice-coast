import * as THREE from 'three';
import { getDrivableHeight, getNearbyBuildings } from '../core/worldData.js';

function createPoliceCruiserMesh(glowMap) {
  const grp = new THREE.Group();
  const blackMat = new THREE.MeshStandardMaterial({ color: 0x11151b, roughness: 0.25, metalness: 0.55 });
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf2f5f8, roughness: 0.25, metalness: 0.35 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x0b131d, roughness: 0.08, metalness: 0.5 });

  // Lower black interceptor body
  const body = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.72, 4.65), blackMat);
  body.position.y = 0.62;
  body.castShadow = true;
  grp.add(body);

  // White side doors & roof cap (classic Miami/Vice PD panda livery!)
  const doors = new THREE.Mesh(new THREE.BoxGeometry(2.04, 0.52, 2.05), whiteMat);
  doors.position.set(0, 0.64, 0.0);
  grp.add(doors);

  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.52, 2.15), glassMat);
  cabin.position.set(0, 1.18, 0.12);
  grp.add(cabin);

  const roof = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.1, 1.85), whiteMat);
  roof.position.set(0, 1.46, 0.12);
  grp.add(roof);

  // Wheels
  const wGeo = new THREE.CylinderGeometry(0.35, 0.35, 0.26, 14);
  wGeo.rotateZ(Math.PI / 2);
  const wMat = new THREE.MeshStandardMaterial({ color: 0x15181c, roughness: 0.9 });
  for (const [wx, wz] of [[-0.98, -1.42], [0.98, -1.42], [-0.98, 1.42], [0.98, 1.42]]) {
    const wh = new THREE.Mesh(wGeo, wMat);
    wh.position.set(wx, 0.35, wz);
    grp.add(wh);
  }

  // Headlights & Taillights
  const hlMat = new THREE.MeshBasicMaterial({ color: 0xfff5de });
  const tlMat = new THREE.MeshBasicMaterial({ color: 0xff2233 });
  for (const sx of [-0.66, 0.66]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.12, 0.08), hlMat);
    hl.position.set(sx, 0.66, -2.34);
    grp.add(hl);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.12, 0.08), tlMat);
    tl.position.set(sx, 0.72, 2.34);
    grp.add(tl);
  }

  // Flashing Red/Blue Rooftop Lightbar!
  const redMat = new THREE.MeshBasicMaterial({ color: 0xff2238 });
  const blueMat = new THREE.MeshBasicMaterial({ color: 0x2288ff });
  const barRed = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.14, 0.22), redMat);
  barRed.position.set(-0.34, 1.58, 0.06);
  grp.add(barRed);
  const barBlue = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.14, 0.22), blueMat);
  barBlue.position.set(0.34, 1.58, 0.06);
  grp.add(barBlue);

  const glowRed = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: glowMap, color: 0xff2238, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false })
  );
  glowRed.scale.set(3.2, 3.2, 1);
  glowRed.position.set(-0.38, 1.66, 0.06);
  grp.add(glowRed);

  const glowBlue = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: glowMap, color: 0x2288ff, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false })
  );
  glowBlue.scale.set(3.2, 3.2, 1);
  glowBlue.position.set(0.38, 1.66, 0.06);
  grp.add(glowBlue);

  return { grp, barRed, barBlue, glowRed, glowBlue };
}

export class PolicePursuitSystem {
  constructor(scene, glowMap) {
    this.scene = scene;
    this.glowMap = glowMap;
    this.active = false;
    this.wantedLevel = 0; // 0..5 stars
    this.escapeTimer = 0;
    this.pursuitDuration = 0;
    this.units = [];
    this.roadblocks = [];
    this.sirenPhase = 0;
    this.autoPursuitEnabled = true;
    this.lastEvent = null;
  }

  startPursuit(carState, stars = 2) {
    this.active = true;
    this.wantedLevel = Math.max(1, Math.min(5, stars));
    this.escapeTimer = 0;
    this.pursuitDuration = 0;
    this.lastEvent = { type: 'started', stars: this.wantedLevel };
    this.ensureUnits(carState);
  }

  clearPursuit() {
    this.active = false;
    this.wantedLevel = 0;
    this.escapeTimer = 0;
    for (const u of this.units) this.scene.remove(u.mesh.grp);
    this.units = [];
    for (const rb of this.roadblocks) this.scene.remove(rb);
    this.roadblocks = [];
  }

  ensureUnits(carState) {
    const desiredCount = Math.min(4, 1 + Math.floor(this.wantedLevel * 0.8));
    while (this.units.length < desiredCount) {
      const idx = this.units.length;
      const angle = carState.yaw + Math.PI + (idx - 0.5) * 0.35;
      const dist = 52 + idx * 24;
      const x = carState.x + Math.sin(angle) * dist;
      const z = carState.z + Math.cos(angle) * dist;
      const y = getDrivableHeight(x, z);
      const mesh = createPoliceCruiserMesh(this.glowMap);
      mesh.grp.position.set(x, y, z);
      this.scene.add(mesh.grp);
      this.units.push({
        mesh,
        x,
        y,
        z,
        yaw: carState.yaw,
        speed: 18,
      });
    }

    // Spawn simple barrier roadblock ahead at 3+ stars
    if (this.wantedLevel >= 3 && this.roadblocks.length === 0) {
      const rbGrp = new THREE.Group();
      const fx = -Math.sin(carState.yaw);
      const fz = -Math.cos(carState.yaw);
      const rx = carState.x + fx * 125;
      const rz = carState.z + fz * 125;
      const ry = getDrivableHeight(rx, rz);
      if (ry > 1.8) {
        const barMat = new THREE.MeshStandardMaterial({ color: 0xff6238, roughness: 0.6 });
        for (let i = -2; i <= 2; i++) {
          const barrier = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.15, 0.55), barMat);
          barrier.position.set(i * 3.1, 0.58, 0);
          rbGrp.add(barrier);
        }
        rbGrp.position.set(rx, ry, rz);
        rbGrp.rotation.y = carState.yaw;
        this.scene.add(rbGrp);
        this.roadblocks.push(rbGrp);
      }
    }
  }

  update(dt, carState, onEscaped) {
    // Optional natural trigger if player blasts over 220 km/h!
    if (!this.active && this.autoPursuitEnabled && carState.kmh > 225) {
      this.startPursuit(carState, 1);
      return;
    }
    if (!this.active) return;

    this.sirenPhase += dt * 11;
    this.pursuitDuration += dt;
    // Escalate wanted stars if player stays in chase long enough
    if (this.pursuitDuration > 25 && this.wantedLevel < 2) this.wantedLevel = 2;
    if (this.pursuitDuration > 55 && this.wantedLevel < 3) this.wantedLevel = 3;
    if (this.pursuitDuration > 90 && this.wantedLevel < 4) this.wantedLevel = 4;
    this.ensureUnits(carState);

    const flashRed = Math.sin(this.sirenPhase) > 0;
    let minDist = Infinity;

    for (let i = 0; i < this.units.length; i++) {
      const u = this.units[i];
      // Strobe red/blue lights!
      u.mesh.glowRed.material.opacity = flashRed ? 0.95 : 0.08;
      u.mesh.glowBlue.material.opacity = flashRed ? 0.08 : 0.95;
      u.mesh.barRed.material.color.setHex(flashRed ? 0xff2238 : 0x33080d);
      u.mesh.barBlue.material.color.setHex(flashRed ? 0x0a1c38 : 0x2299ff);

      // Steer toward player (with slight flank offset so cruisers fan out realistically!)
      const flank = (i % 2 === 0 ? -1 : 1) * (i === 0 ? 0 : 4.5);
      const tx = carState.x + Math.cos(carState.yaw) * flank;
      const tz = carState.z - Math.sin(carState.yaw) * flank;
      const dx = tx - u.x;
      const dz = tz - u.z;
      const dist = Math.hypot(dx, dz);
      minDist = Math.min(minDist, dist);

      // Compute desired yaw (car forward is -Z at yaw=0)
      const desiredYaw = Math.atan2(-dx, -dz);
      let dYaw = desiredYaw - u.yaw;
      while (dYaw > Math.PI) dYaw -= Math.PI * 2;
      while (dYaw < -Math.PI) dYaw += Math.PI * 2;
      u.yaw += dYaw * Math.min(1, dt * 3.8);

      const targetSpeed = Math.min(62 + this.wantedLevel * 4, Math.max(22, dist * 0.65 + carState.speed * 0.55));
      u.speed += (targetSpeed - u.speed) * Math.min(1, dt * 2.2);

      u.x += -Math.sin(u.yaw) * u.speed * dt;
      u.z += -Math.cos(u.yaw) * u.speed * dt;

      // Simple building avoidance pushout
      const near = getNearbyBuildings(u.x, u.z);
      for (const b of near) {
        const hw = b.w * 0.5 + 1.8;
        const hd = b.d * 0.5 + 1.8;
        if (Math.abs(u.x - b.x) < hw && Math.abs(u.z - b.z) < hd) {
          const ox = hw - Math.abs(u.x - b.x);
          const oz = hd - Math.abs(u.z - b.z);
          if (ox < oz) u.x += u.x >= b.x ? ox : -ox;
          else u.z += u.z >= b.z ? oz : -oz;
        }
      }

      const groundY = Math.max(0.2, getDrivableHeight(u.x, u.z));
      u.y += (groundY - u.y) * Math.min(1, dt * 10);
      u.mesh.grp.position.set(u.x, u.y, u.z);
      u.mesh.grp.rotation.y = u.yaw;

      // Gentle bumper collision push if cruiser catches up!
      if (dist < 3.4) {
        carState.vx *= 0.94;
        carState.vz *= 0.94;
      }
    }

    // Escape logic: stay > 145m away for 7 seconds to lose the cops & earn reward!
    if (minDist > 145) {
      this.escapeTimer += dt;
      if (this.escapeTimer >= 7.0) {
        const reward = this.wantedLevel * 15000;
        const stars = this.wantedLevel;
        this.clearPursuit();
        if (onEscaped) onEscaped({ stars, reward });
      }
    } else {
      this.escapeTimer = Math.max(0, this.escapeTimer - dt * 1.4);
    }
  }

  getUnitPositions() {
    return this.units.map((u) => ({ x: u.x, z: u.z }));
  }

  getHudSnapshot() {
    if (!this.active) return null;
    return {
      wantedLevel: this.wantedLevel,
      evading: this.escapeTimer > 0.25,
      escapeProgress: Math.min(1, this.escapeTimer / 7.0),
      unitCount: this.units.length,
    };
  }
}
