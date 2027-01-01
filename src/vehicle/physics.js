import { SPAWN_POINT, WATER_LEVEL } from '../core/config.js';
import {
  BRIDGES,
  getDrivableHeight,
  getNearbyBuildings,
  LIGHTHOUSE,
  sampleBridgeAt,
} from '../core/worldData.js';

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

const GEAR_RATIOS = [3.4, 2.32, 1.72, 1.32, 1.04, 0.86, 0.72]; // 7-speed DCT sports gearbox
const MAX_SPEED_MS = 86; // ~310 km/h top speed

export class CarPhysics {
  constructor() {
    this.mods = {
      topSpeedMs: MAX_SPEED_MS,
      torqueMult: 1.0,
      gripMult: 1.0,
      brakeMult: 1.0,
      suspMult: 1.0,
    };
    this.reset(SPAWN_POINT.x, SPAWN_POINT.z, SPAWN_POINT.yaw);
  }

  applyVehicleMods(mods) {
    if (!mods) return;
    this.mods = { ...this.mods, ...mods };
  }

  reset(x, z, yaw = 0) {
    const h = getDrivableHeight(x, z);
    this.state = {
      x,
      y: h,
      z,
      yaw,
      vx: 0,
      vz: 0,
      vy: 0,
      speed: 0, // signed forward speed (m/s)
      kmh: 0,
      lateralSpeed: 0,
      steerAngle: 0,
      throttle: 0,
      brake: 0,
      handbrake: false,
      gear: 1, // -1 reverse, 1..7 forward
      rpm: 950,
      shiftCooldown: 0,
      // Suspension & attitude
      chassisHeave: 0,
      chassisHeaveVel: 0,
      pitch: 0,
      pitchVel: 0,
      roll: 0,
      rollVel: 0,
      groundPitch: 0,
      groundRoll: 0,
      wheelOffsetY: [0, 0, 0, 0], // FL, FR, RL, RR
      wheelSpinDelta: 0,
      slipAmount: 0,
      grounded: true,
      inShallowWater: false,
    };
  }

  step(dt, input, wetness = 0.08) {
    const s = this.state;
    const clampedDt = Math.min(dt, 0.05);

    const throttle = input.throttle;
    const brake = input.brake;
    const handbrake = input.handbrake;
    s.throttle = throttle;
    s.brake = brake;
    s.handbrake = handbrake;

    // Forward & Right unit vectors (car faces -Z at yaw=0)
    const fwdX = -Math.sin(s.yaw);
    const fwdZ = -Math.cos(s.yaw);
    const rightX = Math.cos(s.yaw);
    const rightZ = -Math.sin(s.yaw);

    // Decompose velocity into car local frame
    let vFwd = s.vx * fwdX + s.vz * fwdZ;
    let vLat = s.vx * rightX + s.vz * rightZ;

    // Surface grip modifier (beach sand & wet storm rain slightly lower grip for realistic fun!)
    const groundY = getDrivableHeight(s.x, s.z);
    const onBridge = sampleBridgeAt(s.x, s.z, 0.5) !== null;
    const onSand = !onBridge && s.x > 640 && groundY < 2.35;
    const grip = (onSand ? 0.78 : 1.0) * (1.0 - wetness * 0.24) * (this.mods.gripMult || 1.0);

    // Speed-sensitive steering angle (nimble parking, silky planted stability at 100-300 km/h!)
    const absSpd = Math.abs(vFwd);
    const maxSteer = THREE_LERP(0.48, 0.085, Math.pow(clamp(absSpd / 46, 0, 1), 0.72));
    const targetSteer = input.steer * maxSteer;
    const steerRate = Math.abs(targetSteer) > Math.abs(s.steerAngle) ? 6.2 : 9.2;
    s.steerAngle += (targetSteer - s.steerAngle) * Math.min(1, steerRate * clampedDt);

    // Automatic 7-speed gearbox + reverse logic
    s.shiftCooldown = Math.max(0, s.shiftCooldown - clampedDt);
    let driveForce = 0;
    let brakeForce = 0;

    if (throttle > 0.05) {
      if (s.gear < 1 && vFwd < 1.2) {
        s.gear = 1;
      }
      const gearIdx = clamp(s.gear - 1, 0, GEAR_RATIOS.length - 1);
      const gearTorque = (10.6 + GEAR_RATIOS[gearIdx] * 4.4) * (this.mods.torqueMult || 1.0);
      const topMs = this.mods.topSpeedMs || MAX_SPEED_MS;
      const spdFactor = 1.0 - clamp(vFwd / topMs, 0, 0.96);
      driveForce = throttle * gearTorque * (0.42 + 0.58 * spdFactor) * Math.min(1.25, grip);
    }

    if (brake > 0.05) {
      if (vFwd > 1.2) {
        // Progressive ABS braking
        brakeForce = brake * 22.5 * (this.mods.brakeMult || 1.0) * Math.min(1.25, grip);
      } else {
        // Reverse gear
        s.gear = -1;
        if (vFwd > -18) {
          driveForce = -brake * 11.5 * Math.min(1.25, grip);
        }
      }
    }

    // Natural rolling resistance + aerodynamic drag
    const drag = 0.0022 * vFwd * absSpd + 0.42 * vFwd + (onSand ? 0.95 * Math.sign(vFwd) * clamp(absSpd, 0, 1) : 0);
    const prevVFwd = vFwd;
    vFwd += (driveForce - drag) * clampedDt;

    if (brakeForce > 0) {
      const decel = brakeForce * clampedDt;
      if (absSpd <= decel) vFwd = 0;
      else vFwd -= Math.sign(vFwd) * decel;
    }

    if (handbrake) {
      const hbDecel = 14.5 * clampedDt;
      if (absSpd <= hbDecel) vFwd = 0;
      else vFwd -= Math.sign(vFwd) * hbDecel;
    }

    // Shift points & smooth RPM readout (1st~62, 2nd~95, 3rd~132, 4th~175, 5th~220, 6th~268, 7th~310 km/h)
    if (s.gear >= 1) {
      const wheelRpm = absSpd * 116 * GEAR_RATIOS[s.gear - 1];
      const targetRpm = clamp(950 + wheelRpm, 950, 8600);
      s.rpm += (targetRpm - s.rpm) * Math.min(1, clampedDt * 12);
      if (s.shiftCooldown <= 0) {
        if (s.rpm > 7850 && s.gear < 7 && throttle > 0.2) {
          s.gear++;
          s.rpm *= 0.68;
          s.shiftCooldown = 0.28;
        } else if (s.rpm < 3100 && s.gear > 1) {
          s.gear--;
          s.shiftCooldown = 0.2;
        }
      }
      if (absSpd < 0.8 && throttle < 0.05) s.gear = 1;
    } else {
      const targetRpm = clamp(980 + absSpd * 310, 980, 6200);
      s.rpm += (targetRpm - s.rpm) * Math.min(1, clampedDt * 10);
    }

    // Turning / yaw rate from bicycle model blended with drift oversteer
    const dirSign = vFwd >= -0.2 ? 1 : -1;
    const wheelbase = 2.76;
    const turnBlend = clamp(absSpd / 2.2, 0, 1);
    const bicycleYaw = (vFwd / wheelbase) * Math.tan(s.steerAngle) * 1.18;
    const driftBoost = handbrake ? 1.48 : 1.0;
    const yawRate = bicycleYaw * turnBlend * driftBoost * (absSpd > 0.15 ? 1 : 0);
    s.yaw += yawRate * clampedDt;

    // Lateral tire grip (Pacejka-inspired: high grip at small slip, fun slide during handbrake/wet)
    const latStiffness = (handbrake ? 1.9 : 8.4) * grip;
    const latDamp = Math.exp(-latStiffness * clampedDt);
    vLat *= latDamp;

    // Add gentle outward centrifugal slip on aggressive corners
    const latAccel = vFwd * yawRate;
    if (Math.abs(latAccel) > 10 * grip) {
      vLat -= Math.sign(latAccel) * (Math.abs(latAccel) - 10 * grip) * clampedDt * 0.24;
    }

    s.slipAmount = clamp(
      (Math.abs(vLat) / 5.5) + (handbrake && absSpd > 8 ? 0.65 : 0) + (throttle > 0.85 && absSpd < 10 ? 0.45 : 0),
      0,
      1.2
    );

    // Reconstruct world velocity from updated yaw!
    const nFwdX = -Math.sin(s.yaw);
    const nFwdZ = -Math.cos(s.yaw);
    const nRightX = Math.cos(s.yaw);
    const nRightZ = -Math.sin(s.yaw);

    // Subtle steering momentum carry so drifting feels weighty and natural
    s.vx = nFwdX * vFwd + nRightX * vLat;
    s.vz = nFwdZ * vFwd + nRightZ * vLat;

    // Integrate position
    s.x += s.vx * clampedDt;
    s.z += s.vz * clampedDt;

    // World outer boundary safety clamp (4x4 km coastal horizon)
    const limit = 1920;
    if (s.x < -limit) { s.x = -limit; s.vx = Math.abs(s.vx) * 0.3; }
    if (s.x > limit) { s.x = limit; s.vx = -Math.abs(s.vx) * 0.3; }
    if (s.z < -limit) { s.z = -limit; s.vz = Math.abs(s.vz) * 0.3; }
    if (s.z > limit) { s.z = limit; s.vz = -Math.abs(s.vz) * 0.3; }

    // Collisions with buildings & lighthouse
    this.resolveBuildingCollisions(s);

    // Bridge guardrail collision so player stays safely on elevated bridges!
    this.resolveBridgeGuardrails(s);

    // Vertical ground / bridge / shallow water handling
    const targetH = getDrivableHeight(s.x, s.z);
    s.inShallowWater = targetH < WATER_LEVEL + 0.15;
    if (targetH < WATER_LEVEL - 1.15) {
      // Soft buoyancy barrier prevents driving into deep abyss & gently slows
      s.vx *= 0.88;
      s.vz *= 0.88;
      if (targetH < WATER_LEVEL - 1.85) {
        // Push slightly back toward nearest island shore
        const backDirX = s.x < 0 ? -1 : 1;
        if (Math.abs(s.x) < 340) s.x += backDirX * 1.6;
        else if (s.x > 880) s.x -= 1.6;
        else if (s.x < -1700) s.x += 1.6;
        else s.z -= Math.sign(s.z) * 1.6;
      }
    }

    const effectiveGround = Math.max(WATER_LEVEL - 0.6, targetH);
    const dy = effectiveGround - s.y;
    if (s.y <= effectiveGround + 0.14 && s.vy <= 0.5) {
      s.y = effectiveGround;
      s.vy = 0;
      s.grounded = true;
      if (dy > 0.02) {
        s.chassisHeaveVel -= Math.min(2.2, dy * 6.5);
      }
    } else {
      s.grounded = false;
      s.vy -= 22.0 * clampedDt;
      s.y += s.vy * clampedDt;
      if (s.y < effectiveGround) {
        s.chassisHeaveVel -= Math.min(2.8, Math.abs(s.vy) * 0.25);
        s.y = effectiveGround;
        s.vy = 0;
        s.grounded = true;
      }
    }

    // 4-Corner road height sampling -> real road slope & independent wheel travel!
    const wheelCoords = [
      [-0.98, -1.38],
      [0.98, -1.38],
      [-1.02, 1.38],
      [1.02, 1.38],
    ];
    const wh = [];
    for (let i = 0; i < 4; i++) {
      const [lx, lz] = wheelCoords[i];
      const wx = s.x + lx * nRightX - lz * nFwdX;
      const wz = s.z + lx * nRightZ - lz * nFwdZ;
      wh.push(Math.max(WATER_LEVEL - 0.6, getDrivableHeight(wx, wz)));
    }
    const frontAvg = (wh[0] + wh[1]) * 0.5;
    const rearAvg = (wh[2] + wh[3]) * 0.5;
    const leftAvg = (wh[0] + wh[2]) * 0.5;
    const rightAvg = (wh[1] + wh[3]) * 0.5;

    const targetGPitch = clamp(Math.atan2(frontAvg - rearAvg, 2.76), -0.25, 0.25);
    const targetGRoll = clamp(Math.atan2(rightAvg - leftAvg, 1.98), -0.25, 0.25);
    s.groundPitch += (targetGPitch - s.groundPitch) * Math.min(1, clampedDt * 14);
    s.groundRoll += (targetGRoll - s.groundRoll) * Math.min(1, clampedDt * 14);

    // Spring-damper body pitch (squat on launch, nose-dive on brake!) & cornering roll
    const longAccel = clamp((vFwd - prevVFwd) / clampedDt, -26, 22);
    const targetPitch = clamp(longAccel * 0.0046, -0.075, 0.085); // positive nose-up on accel!
    const targetRoll = clamp(latAccel * 0.0048, -0.085, 0.085);

    const kP = 58.0;
    const cP = 11.5;
    s.pitchVel += ((targetPitch - s.pitch) * kP - s.pitchVel * cP) * clampedDt;
    s.pitch += s.pitchVel * clampedDt;

    const kR = 64.0;
    const cR = 11.0;
    s.rollVel += ((targetRoll - s.roll) * kR - s.rollVel * cR) * clampedDt;
    s.roll += s.rollVel * clampedDt;

    // Subtle vertical heave bounce over asphalt/bridge/sand transitions
    const roadRipple = s.grounded && !onBridge ? Math.sin(s.x * 0.7 + s.z * 0.65) * Math.min(1, absSpd / 45) * (onSand ? 0.032 : 0.008) : 0;
    s.chassisHeaveVel += ((roadRipple - s.chassisHeave) * 72.0 - s.chassisHeaveVel * 11.0) * clampedDt;
    s.chassisHeave = clamp(s.chassisHeave + s.chassisHeaveVel * clampedDt, -0.1, 0.1);

    // Independent per-wheel vertical offset matching terrain + counter-body roll/pitch
    for (let i = 0; i < 4; i++) {
      const localDiff = clamp(wh[i] - s.y, -0.12, 0.12);
      s.wheelOffsetY[i] = localDiff;
    }

    // Update speed telemetry & wheel spin delta
    s.speed = vFwd;
    s.lateralSpeed = vLat;
    s.kmh = Math.round(absSpd * 3.6);
    s.wheelSpinDelta = (vFwd * clampedDt) / 0.37;
    void dirSign;
  }

  resolveBuildingCollisions(s) {
    const carR = 1.45;
    const buildings = getNearbyBuildings(s.x, s.z);
    for (let i = 0; i < buildings.length; i++) {
      const b = buildings[i];
      const hw = b.w * 0.5 + carR;
      const hd = b.d * 0.5 + carR;
      const dx = s.x - b.x;
      const dz = s.z - b.z;
      if (Math.abs(dx) < hw && Math.abs(dz) < hd) {
        const ox = hw - Math.abs(dx);
        const oz = hd - Math.abs(dz);
        if (ox < oz) {
          s.x += dx >= 0 ? ox : -ox;
          s.vx *= -0.35;
          s.vz *= 0.82;
        } else {
          s.z += dz >= 0 ? oz : -oz;
          s.vz *= -0.35;
          s.vx *= 0.82;
        }
      }
    }

    // South Lighthouse collision cylinder
    const ldx = s.x - LIGHTHOUSE.x;
    const ldz = s.z - LIGHTHOUSE.z;
    const lDist = Math.hypot(ldx, ldz);
    const minL = 7.2;
    if (lDist < minL && lDist > 0.001) {
      const nx = ldx / lDist;
      const nz = ldz / lDist;
      s.x = LIGHTHOUSE.x + nx * minL;
      s.z = LIGHTHOUSE.z + nz * minL;
      s.vx *= 0.5;
      s.vz *= 0.5;
    }
  }

  resolveBridgeGuardrails(s) {
    for (let i = 0; i < BRIDGES.length; i++) {
      const b = BRIDGES[i];
      if (s.x > b.xStart + 4 && s.x < b.xEnd - 4) {
        const halfRoad = b.width * 0.5 - 1.7;
        const dz = s.z - b.z;
        if (Math.abs(dz) < b.width * 0.5 + 3.5 && Math.abs(dz) > halfRoad && s.y > 1.8) {
          s.z = b.z + Math.sign(dz) * halfRoad;
          s.vz *= -0.3;
          s.vx *= 0.92;
        }
      }
    }
  }
}

function THREE_LERP(a, b, t) {
  return a + (b - a) * t;
}
