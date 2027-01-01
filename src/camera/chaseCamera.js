import * as THREE from 'three';

export const CAMERA_MODES = [
  { id: 'chase', label: 'Chase', dist: 7.4, height: 2.55, lookAhead: 5.5, baseFov: 56 },
  { id: 'close', label: 'Close', dist: 5.6, height: 2.05, lookAhead: 4.5, baseFov: 60 },
  { id: 'far', label: 'Wide', dist: 10.6, height: 3.7, lookAhead: 7.0, baseFov: 54 },
  { id: 'hood', label: 'Hood', dist: -0.15, height: 1.24, lookAhead: 24.0, baseFov: 66 },
];

export class ChaseCamera {
  constructor(camera) {
    this.camera = camera;
    this.modeIndex = 0;
    this.currentPos = new THREE.Vector3();
    this.currentLook = new THREE.Vector3();
    this.orbitYaw = 0;
    this.orbitPitch = 0;
    this.dragging = false;
    this.idleOrbitAngle = 0.55; // showcase 3/4 rear angle on title screen!
    this.initialized = false;
    this.isShowcasing = true;
    this.snapOverride = null;
  }

  cycleMode() {
    this.modeIndex = (this.modeIndex + 1) % CAMERA_MODES.length;
    this.orbitYaw = 0;
    this.orbitPitch = 0;
    return CAMERA_MODES[this.modeIndex];
  }

  getMode() {
    return CAMERA_MODES[this.modeIndex];
  }

  addOrbitDelta(dx, dy) {
    this.orbitYaw -= dx * 0.0065;
    this.orbitPitch = Math.max(-0.22, Math.min(0.65, this.orbitPitch + dy * 0.005));
  }

  resetSnap(carState) {
    this.initialized = false;
    this.update(0.016, carState, false);
  }

  update(dt, carState, isShowcasing = false) {
    this.isShowcasing = isShowcasing;
    const mode = CAMERA_MODES[this.modeIndex];

    // Gentle scenic showcase orbit around the car on the live 3D title screen
    if (isShowcasing) {
      this.idleOrbitAngle += dt * 0.08;
      // Frame the car in 3/4 rear view looking past palms, Art-Deco hotels, ocean & skyline
      const angle = carState.yaw + 0.52 + Math.sin(this.idleOrbitAngle) * 0.24;
      const dist = 7.8;
      const targetPos = new THREE.Vector3(
        carState.x + Math.sin(angle) * dist,
        carState.y + 2.45 + Math.sin(this.idleOrbitAngle * 0.7) * 0.25,
        carState.z + Math.cos(angle) * dist
      );
      const targetLook = new THREE.Vector3(
        carState.x - Math.sin(carState.yaw) * 4.5,
        carState.y + 1.05,
        carState.z - Math.cos(carState.yaw) * 4.5
      );
      if (!this.initialized) {
        this.currentPos.copy(targetPos);
        this.currentLook.copy(targetLook);
        this.initialized = true;
      } else {
        this.currentPos.lerp(targetPos, Math.min(1, dt * 4.0));
        this.currentLook.lerp(targetLook, Math.min(1, dt * 5.0));
      }
      this.camera.position.copy(this.currentPos);
      this.camera.lookAt(this.currentLook);
      this.camera.fov = 52;
      this.camera.updateProjectionMatrix();
      return;
    }

    // Gently return mouse orbit behind the car when driving forward
    if (!this.dragging && Math.abs(carState.speed) > 2.5) {
      this.orbitYaw *= Math.exp(-dt * 2.2);
      this.orbitPitch *= Math.exp(-dt * 2.5);
    }

    const totalYaw = carState.yaw + this.orbitYaw;
    const speedRatio = Math.min(1, Math.abs(carState.speed) / 72);
    const dynamicDist = mode.id === 'hood' ? mode.dist : mode.dist + speedRatio * 1.6;
    const dynamicFov = mode.baseFov + speedRatio * 15;

    let desiredPos;
    let desiredLook;
    if (mode.id === 'hood') {
      const fx = -Math.sin(carState.yaw);
      const fz = -Math.cos(carState.yaw);
      desiredPos = new THREE.Vector3(
        carState.x + fx * 0.4,
        carState.y + mode.height + carState.chassisHeave,
        carState.z + fz * 0.4
      );
      desiredLook = new THREE.Vector3(
        desiredPos.x + fx * mode.lookAhead,
        desiredPos.y + Math.sin(carState.groundPitch) * 18 - 0.15,
        desiredPos.z + fz * mode.lookAhead
      );
      this.currentPos.copy(desiredPos);
      this.currentLook.copy(desiredLook);
    } else {
      const steerLag = -carState.steerAngle * 0.35;
      const camYaw = totalYaw + steerLag;
      desiredPos = new THREE.Vector3(
        carState.x + Math.sin(camYaw) * dynamicDist,
        carState.y + mode.height + Math.sin(this.orbitPitch) * 3.8 - Math.sin(carState.groundPitch) * 1.6,
        carState.z + Math.cos(camYaw) * dynamicDist
      );
      // Prevent camera from dipping underground or underwater
      if (desiredPos.y < carState.y + 0.9) desiredPos.y = carState.y + 0.9;

      const orbitBlend = Math.min(1, Math.abs(this.orbitYaw) / 0.85);
      const effLookAhead = mode.lookAhead * (1 - orbitBlend);
      desiredLook = new THREE.Vector3(
        carState.x - Math.sin(carState.yaw) * effLookAhead,
        carState.y + (0.88 + 0.27 * (1 - orbitBlend)),
        carState.z - Math.cos(carState.yaw) * effLookAhead
      );

      if (!this.initialized) {
        this.currentPos.copy(desiredPos);
        this.currentLook.copy(desiredLook);
        this.initialized = true;
      } else {
        const posLerp = 1 - Math.exp(-dt * (this.dragging ? 18 : 7.5));
        const lookLerp = 1 - Math.exp(-dt * 12.0);
        this.currentPos.lerp(desiredPos, posLerp);
        this.currentLook.lerp(desiredLook, lookLerp);
      }
    }

    this.camera.position.copy(this.currentPos);
    this.camera.lookAt(this.currentLook);
    if (Math.abs(this.camera.fov - dynamicFov) > 0.05) {
      this.camera.fov += (dynamicFov - this.camera.fov) * Math.min(1, dt * 6);
      this.camera.updateProjectionMatrix();
    }
  }
}
