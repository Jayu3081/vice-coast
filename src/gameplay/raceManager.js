import * as THREE from 'three';
import { getDrivableHeight } from '../core/worldData.js';

export class RaceManager {
  constructor(scene) {
    this.scene = scene;
    this.activeRace = null;
    this.checkpointIdx = 0;
    this.countdown = 0;
    this.elapsed = 0;
    this.driftScore = 0;
    this.maxSpeedKmh = 0;
    this.state = 'idle'; // 'idle' | 'countdown' | 'racing' | 'finished'
    this.result = null;

    this.group = new THREE.Group();
    scene.add(this.group);

    // Glowing vertical checkpoint beacon ring
    const ringGeo = new THREE.TorusGeometry(9.5, 0.45, 10, 32);
    ringGeo.rotateX(Math.PI / 2);
    this.ringMat = new THREE.MeshBasicMaterial({
      color: 0xffc645,
      transparent: true,
      opacity: 0.9,
    });
    this.ringMesh = new THREE.Mesh(ringGeo, this.ringMat);
    this.ringMesh.visible = false;
    this.group.add(this.ringMesh);

    const beamGeo = new THREE.CylinderGeometry(7.2, 8.8, 70, 20, 1, true);
    this.beamMat = new THREE.MeshBasicMaterial({
      color: 0x26f5e4,
      transparent: true,
      opacity: 0.22,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.beamMesh = new THREE.Mesh(beamGeo, this.beamMat);
    this.beamMesh.visible = false;
    this.group.add(this.beamMesh);

    // Next-next checkpoint smaller ghost marker
    this.nextMat = new THREE.MeshBasicMaterial({
      color: 0xff8c42,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    this.nextMesh = new THREE.Mesh(ringGeo, this.nextMat);
    this.nextMesh.scale.setScalar(0.65);
    this.nextMesh.visible = false;
    this.group.add(this.nextMesh);
  }

  startRace(raceDef, teleportFn, setTimeFn) {
    this.activeRace = raceDef;
    this.checkpointIdx = 1; // index 0 is starting grid!
    this.countdown = 3.0;
    this.elapsed = 0;
    this.driftScore = 0;
    this.maxSpeedKmh = 0;
    this.state = 'countdown';
    this.result = null;

    const start = raceDef.checkpoints[0];
    if (setTimeFn && raceDef.timeOfDay) setTimeFn(raceDef.timeOfDay);
    if (teleportFn) teleportFn(start.x, start.z, raceDef.startYaw || 0);
    this.updateMarkers(0);
  }

  cancelRace() {
    this.activeRace = null;
    this.state = 'idle';
    this.ringMesh.visible = false;
    this.beamMesh.visible = false;
    this.nextMesh.visible = false;
  }

  getActiveCheckpoint() {
    if (!this.activeRace || this.state === 'idle' || this.state === 'finished') return null;
    return this.activeRace.checkpoints[this.checkpointIdx] || null;
  }

  updateMarkers(time) {
    const cp = this.getActiveCheckpoint();
    if (!cp) {
      this.ringMesh.visible = false;
      this.beamMesh.visible = false;
      this.nextMesh.visible = false;
      return;
    }
    const y = getDrivableHeight(cp.x, cp.z);
    const isFinish = this.checkpointIdx === this.activeRace.checkpoints.length - 1;
    this.ringMat.color.setHex(isFinish ? 0xff4b6e : 0xffc645);
    this.beamMat.color.setHex(isFinish ? 0xff4b6e : 0x26f5e4);

    this.ringMesh.position.set(cp.x, y + 1.0 + Math.sin(time * 4) * 0.35, cp.z);
    this.ringMesh.visible = true;
    this.beamMesh.position.set(cp.x, y + 35, cp.z);
    this.beamMesh.visible = true;

    const next = this.activeRace.checkpoints[this.checkpointIdx + 1];
    if (next) {
      const ny = getDrivableHeight(next.x, next.z);
      this.nextMesh.position.set(next.x, ny + 0.8, next.z);
      this.nextMesh.visible = true;
    } else {
      this.nextMesh.visible = false;
    }
  }

  update(dt, time, carState, onFinish) {
    if (this.state === 'idle' || this.state === 'finished' || !this.activeRace) return;

    this.updateMarkers(time);

    if (this.state === 'countdown') {
      this.countdown -= dt;
      if (this.countdown <= 0) {
        this.countdown = 0;
        this.state = 'racing';
      }
      return;
    }

    // Active racing!
    this.elapsed += dt;
    if (carState.kmh > this.maxSpeedKmh) this.maxSpeedKmh = carState.kmh;
    if (carState.slipAmount > 0.32 && Math.abs(carState.speed) > 10) {
      this.driftScore += Math.round(carState.slipAmount * Math.abs(carState.speed) * dt * 14);
    }

    const cp = this.getActiveCheckpoint();
    if (!cp) return;
    const dist = Math.hypot(carState.x - cp.x, carState.z - cp.z);
    if (dist < 14.5) {
      this.checkpointIdx++;
      if (this.checkpointIdx >= this.activeRace.checkpoints.length) {
        this.state = 'finished';
        const beatPar = this.elapsed <= this.activeRace.parTime;
        const metDrift = !this.activeRace.driftGoal || this.driftScore >= this.activeRace.driftGoal;
        const metSpeed = !this.activeRace.speedGoalKmh || this.maxSpeedKmh >= this.activeRace.speedGoalKmh;
        const bonus = beatPar ? Math.round(this.activeRace.reward * 0.4) : 0;
        const totalReward = this.activeRace.reward + bonus + (metDrift && this.activeRace.driftGoal ? 15000 : 0) + (metSpeed && this.activeRace.speedGoalKmh ? 10000 : 0);

        this.result = {
          race: this.activeRace,
          time: this.elapsed,
          beatPar,
          driftScore: this.driftScore,
          maxSpeedKmh: this.maxSpeedKmh,
          reward: totalReward,
        };
        this.ringMesh.visible = false;
        this.beamMesh.visible = false;
        this.nextMesh.visible = false;
        if (onFinish) onFinish(this.result);
      }
    }
  }

  getHudSnapshot() {
    if (!this.activeRace || this.state === 'idle') return null;
    return {
      name: this.activeRace.name,
      type: this.activeRace.type,
      state: this.state,
      countdown: Math.ceil(this.countdown),
      elapsed: this.elapsed,
      checkpoint: this.checkpointIdx,
      totalCheckpoints: this.activeRace.checkpoints.length - 1,
      driftScore: this.driftScore,
      maxSpeedKmh: this.maxSpeedKmh,
      parTime: this.activeRace.parTime,
    };
  }
}
