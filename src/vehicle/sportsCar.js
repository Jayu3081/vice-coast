import * as THREE from 'three';

function createLicensePlateTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 80;
  const ctx = c.getContext('2d');
  const grad = ctx.createLinearGradient(0, 0, 0, 80);
  grad.addColorStop(0, '#fff7e8');
  grad.addColorStop(1, '#ffe0cc');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 80);
  ctx.strokeStyle = '#ff6b52';
  ctx.lineWidth = 5;
  ctx.strokeRect(4, 4, 248, 72);
  ctx.fillStyle = '#1b5f73';
  ctx.font = 'bold 14px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('SUNSHINE STATE', 128, 22);
  ctx.fillStyle = '#142230';
  ctx.font = 'bold 38px monospace';
  ctx.fillText('VICE 06', 128, 60);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class SportsCarVisual {
  constructor(textures, initialPaint) {
    this.root = new THREE.Group();
    this.chassis = new THREE.Group(); // pitches & rolls on suspension!
    this.root.add(this.chassis);

    this.paintMat = new THREE.MeshPhysicalMaterial({
      color: initialPaint.hex,
      metalness: initialPaint.metalness,
      roughness: initialPaint.roughness,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      reflectivity: 1.0,
      envMapIntensity: 1.35,
    });

    this.carbonMat = new THREE.MeshStandardMaterial({
      color: 0x16191f,
      metalness: 0.35,
      roughness: 0.42,
    });

    this.trimDarkMat = new THREE.MeshStandardMaterial({
      color: 0x101318,
      metalness: 0.15,
      roughness: 0.72,
    });

    this.glassMat = new THREE.MeshPhysicalMaterial({
      color: 0x0a111a,
      metalness: 0.35,
      roughness: 0.05,
      clearcoat: 1.0,
      transparent: true,
      opacity: 0.96,
      envMapIntensity: 1.45,
    });

    this.chromeMat = new THREE.MeshStandardMaterial({
      color: 0xdce4ea,
      metalness: 0.94,
      roughness: 0.14,
      envMapIntensity: 1.5,
    });

    this.rimMat = new THREE.MeshStandardMaterial({
      color: 0xcfd6dc,
      metalness: 0.9,
      roughness: 0.2,
      envMapIntensity: 1.35,
    });

    this.caliperMat = new THREE.MeshStandardMaterial({
      color: 0xe02826,
      metalness: 0.3,
      roughness: 0.35,
    });

    this.tireMat = new THREE.MeshStandardMaterial({
      color: 0x1b1e23,
      map: textures.tireMap,
      roughness: 0.88,
      metalness: 0.04,
    });

    this.tailBarMat = new THREE.MeshStandardMaterial({
      color: 0x700c14,
      emissive: 0xff1e2d,
      emissiveIntensity: 0.8,
      roughness: 0.2,
    });

    this.headlightMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xfff4df,
      emissiveIntensity: 0.6,
      roughness: 0.1,
    });

    this.reverseMat = new THREE.MeshStandardMaterial({
      color: 0x99a0a8,
      emissive: 0xffffff,
      emissiveIntensity: 0.0,
    });

    this.buildBody();
    this.wheels = this.buildWheels();
    this.buildLights(textures.glowMap);
    this.buildEffects(textures.glowMap);
  }

  buildBody() {
    const ch = this.chassis;
    // Lower carbon chassis floor / undertray (prevents looking through car)
    const floor = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.16, 4.44), this.carbonMat);
    floor.position.set(0, 0.24, 0);
    floor.castShadow = true;
    floor.receiveShadow = true;
    ch.add(floor);

    // Sculpted main body profile along Z axis (car faces -Z!)
    const sideProfile = new THREE.Shape();
    // Draw in (x = -z, y = height): front is right (+2.24), rear is left (-2.24)
    sideProfile.moveTo(-2.22, 0.28);
    sideProfile.lineTo(2.14, 0.24);
    sideProfile.quadraticCurveTo(2.3, 0.34, 2.26, 0.56); // nose cone tip
    sideProfile.quadraticCurveTo(2.05, 0.72, 1.48, 0.8); // low hood slope
    sideProfile.lineTo(0.84, 0.86); // cowl base
    sideProfile.lineTo(0.18, 1.2); // sleek windshield rake
    sideProfile.quadraticCurveTo(-0.35, 1.24, -0.82, 1.14); // coupe roof curve
    sideProfile.lineTo(-1.58, 0.94); // fastback engine cover
    sideProfile.lineTo(-2.12, 0.9); // rear deck tail
    sideProfile.quadraticCurveTo(-2.26, 0.86, -2.24, 0.62); // rear fascia
    sideProfile.lineTo(-2.22, 0.28);

    const extrudeGeo = new THREE.ExtrudeGeometry(sideProfile, {
      depth: 1.56,
      bevelEnabled: true,
      bevelThickness: 0.18,
      bevelSize: 0.08,
      bevelSegments: 4,
      curveSegments: 16,
    });
    // Map profile X -> -Z so front points toward -Z
    extrudeGeo.translate(0, 0, -0.78);
    extrudeGeo.rotateY(Math.PI / 2);
    const bodyCore = new THREE.Mesh(extrudeGeo, this.paintMat);
    bodyCore.castShadow = true;
    bodyCore.receiveShadow = true;
    ch.add(bodyCore);

    // Flared Front & Rear Haunches (gives wide exotic stance!)
    const rearHaunchGeo = new THREE.BoxGeometry(2.06, 0.44, 1.38);
    const rearHaunchL = new THREE.Mesh(rearHaunchGeo, this.paintMat);
    rearHaunchL.position.set(0, 0.64, 1.34);
    rearHaunchL.scale.set(1.0, 1.0, 1.0);
    rearHaunchL.castShadow = true;
    rearHaunchL.receiveShadow = true;
    ch.add(rearHaunchL);

    const frontHaunchGeo = new THREE.BoxGeometry(1.94, 0.32, 1.02);
    const frontHaunch = new THREE.Mesh(frontHaunchGeo, this.paintMat);
    frontHaunch.position.set(0, 0.54, -1.24);
    frontHaunch.castShadow = true;
    frontHaunch.receiveShadow = true;
    ch.add(frontHaunch);

    // Tinted aerodynamic cabin glass shell (sits slightly proud of upper profile)
    const glassShape = new THREE.Shape();
    glassShape.moveTo(-1.12, 0.92);
    glassShape.lineTo(0.84, 0.87);
    glassShape.lineTo(0.18, 1.22);
    glassShape.quadraticCurveTo(-0.34, 1.26, -0.78, 1.15);
    glassShape.lineTo(-1.12, 0.92);
    const glassGeo = new THREE.ExtrudeGeometry(glassShape, {
      depth: 1.34,
      bevelEnabled: true,
      bevelThickness: 0.09,
      bevelSize: 0.04,
      bevelSegments: 3,
      curveSegments: 12,
    });
    glassGeo.translate(0, 0, -0.67);
    glassGeo.rotateY(Math.PI / 2);
    const cabinGlass = new THREE.Mesh(glassGeo, this.glassMat);
    cabinGlass.position.set(0, 0.04, -0.02);
    cabinGlass.scale.set(1.07, 1.03, 1.04);
    ch.add(cabinGlass);

    // Flush panoramic carbon roof strip (integrated smoothly with coupe curve)
    const roofCap = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.045, 0.92), this.carbonMat);
    roofCap.position.set(0, 1.255, 0.24);
    roofCap.rotation.x = 0.07;
    ch.add(roofCap);

    // Dark interior headrest silhouettes behind glass
    for (const sx of [-0.36, 0.36]) {
      const seat = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.34, 0.14), this.trimDarkMat);
      seat.position.set(sx, 0.9, 0.34);
      ch.add(seat);
    }

    // Front carbon splitter + side skirts
    const splitter = new THREE.Mesh(new THREE.BoxGeometry(2.04, 0.06, 0.44), this.carbonMat);
    splitter.position.set(0, 0.2, -2.2);
    ch.add(splitter);

    for (const side of [-1, 1]) {
      const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.08, 1.98), this.carbonMat);
      skirt.position.set(side * 0.99, 0.22, -0.02);
      ch.add(skirt);

      // Sleek sculpted side exotic air intake blade behind doors
      const intake = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.28, 0.44), this.trimDarkMat);
      intake.position.set(side * 0.94, 0.62, 0.56);
      intake.rotation.y = side * 0.08;
      ch.add(intake);

      const intakeBlade = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.24, 0.05), this.paintMat);
      intakeBlade.position.set(side * 0.96, 0.62, 0.46);
      intakeBlade.rotation.x = -0.22;
      ch.add(intakeBlade);

      // Sculpted wing mirror on stalk
      const stalk = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.04, 0.07), this.carbonMat);
      stalk.position.set(side * 0.88, 0.89, -0.58);
      ch.add(stalk);
      const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.09, 0.16), this.paintMat);
      mirror.position.set(side * 1.0, 0.93, -0.54);
      mirror.castShadow = true;
      ch.add(mirror);
    }

    // Engine bay louvered dark glass cover
    for (let i = 0; i < 4; i++) {
      const louver = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.03, 0.14), this.carbonMat);
      louver.position.set(0, 1.07 - i * 0.035, 1.02 + i * 0.22);
      louver.rotation.x = 0.2;
      ch.add(louver);
    }

    // Sculpted GT Rear Wing Spoiler (carbon swan-neck!)
    const wingBlade = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.055, 0.34), this.carbonMat);
    wingBlade.position.set(0, 1.18, 2.02);
    wingBlade.rotation.x = -0.14;
    wingBlade.castShadow = true;
    ch.add(wingBlade);

    for (const side of [-1, 1]) {
      const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.28, 0.18), this.carbonMat);
      pylon.position.set(side * 0.54, 1.03, 1.98);
      pylon.rotation.x = 0.25;
      ch.add(pylon);
      // Slim aerodynamic wing endplate
      const endplate = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.14, 0.38), this.paintMat);
      endplate.position.set(side * 0.97, 1.16, 2.03);
      ch.add(endplate);
    }

    // Front Cooling Grille + Hood Vent
    const grille = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.22, 0.12), this.trimDarkMat);
    grille.position.set(0, 0.36, -2.31);
    ch.add(grille);

    const hoodVent = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.03, 0.36), this.trimDarkMat);
    hoodVent.position.set(0, 0.8, -1.42);
    hoodVent.rotation.x = -0.12;
    ch.add(hoodVent);

    // Rear Carbon Diffuser + Vertical Aero Fins
    const diffuser = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.26, 0.18), this.carbonMat);
    diffuser.position.set(0, 0.34, 2.22);
    ch.add(diffuser);
    for (const fx of [-0.58, -0.22, 0.22, 0.58]) {
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.24, 0.26), this.carbonMat);
      fin.position.set(fx, 0.32, 2.25);
      ch.add(fin);
    }

    // Quad Metallic Exhaust Tips
    const tipGeo = new THREE.CylinderGeometry(0.055, 0.06, 0.18, 16);
    tipGeo.rotateX(Math.PI / 2);
    const boreGeo = new THREE.CylinderGeometry(0.042, 0.042, 0.19, 12);
    boreGeo.rotateX(Math.PI / 2);
    for (const ex of [-0.74, -0.58, 0.58, 0.74]) {
      const tip = new THREE.Mesh(tipGeo, this.chromeMat);
      tip.position.set(ex, 0.36, 2.28);
      ch.add(tip);
      const bore = new THREE.Mesh(boreGeo, this.trimDarkMat);
      bore.position.set(ex, 0.36, 2.29);
      ch.add(bore);
    }

    // License Plate (Rear)
    const plateMat = new THREE.MeshStandardMaterial({
      map: createLicensePlateTexture(),
      roughness: 0.35,
      metalness: 0.1,
    });
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.175), plateMat);
    plate.position.set(0, 0.54, 2.33);
    ch.add(plate);

    // Front Headlights (proud dark housing + twin sharp LED blades cleanly outside nose bevel!)
    for (const side of [-1, 1]) {
      const housing = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.11, 0.18), this.trimDarkMat);
      housing.position.set(side * 0.62, 0.58, -2.26);
      housing.rotation.y = side * -0.14;
      ch.add(housing);

      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.055, 0.06), this.headlightMat);
      hl.position.set(side * 0.62, 0.585, -2.35);
      hl.rotation.y = side * -0.14;
      ch.add(hl);
    }

    // Rear Full-Width LED Taillight Bar + Twin Corner Blades
    const tailBar = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.055, 0.08), this.tailBarMat);
    tailBar.position.set(0, 0.78, 2.28);
    ch.add(tailBar);

    for (const side of [-1, 1]) {
      const tailWing = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.09, 0.12), this.tailBarMat);
      tailWing.position.set(side * 0.72, 0.78, 2.26);
      tailWing.rotation.y = side * -0.18;
      ch.add(tailWing);

      const rev = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.04, 0.06), this.reverseMat);
      rev.position.set(side * 0.42, 0.7, 2.29);
      ch.add(rev);
    }
  }

  buildWheels() {
    const specs = [
      { id: 'FL', x: -0.98, z: -1.38, radius: 0.36, width: 0.29, isFront: true },
      { id: 'FR', x: 0.98, z: -1.38, radius: 0.36, width: 0.29, isFront: true },
      { id: 'RL', x: -1.02, z: 1.38, radius: 0.38, width: 0.34, isFront: false },
      { id: 'RR', x: 1.02, z: 1.38, radius: 0.38, width: 0.34, isFront: false },
    ];

    return specs.map((sp) => {
      const mount = new THREE.Group(); // moves vertically with suspension!
      mount.position.set(sp.x, sp.radius, sp.z);
      this.root.add(mount);

      const steerPivot = new THREE.Group(); // rotates around Y for steering
      mount.add(steerPivot);

      const sideSign = Math.sign(sp.x);

      // Non-spinning brake rotor & red caliper
      const caliper = new THREE.Mesh(
        new THREE.BoxGeometry(0.11, 0.22, 0.13),
        this.caliperMat
      );
      caliper.position.set(sideSign * 0.02, 0.04, sp.isFront ? 0.15 : -0.15);
      steerPivot.add(caliper);

      const spinGroup = new THREE.Group(); // spins around X matching rolling speed
      steerPivot.add(spinGroup);

      // Tire cylinder
      const tireGeo = new THREE.CylinderGeometry(sp.radius, sp.radius, sp.width, 28);
      tireGeo.rotateZ(Math.PI / 2);
      const tire = new THREE.Mesh(tireGeo, this.tireMat);
      tire.castShadow = true;
      tire.receiveShadow = true;
      spinGroup.add(tire);

      // Outer face sits proud of solid tire sidewall (±width * 0.5) so spokes & rotors read crisply!
      const rimR = sp.radius * 0.69;
      const outerFaceX = sideSign * (sp.width * 0.506);
      const rimGeo = new THREE.CylinderGeometry(rimR, rimR, 0.014, 24);
      rimGeo.rotateZ(Math.PI / 2);
      const rim = new THREE.Mesh(rimGeo, this.trimDarkMat);
      rim.position.x = outerFaceX;
      spinGroup.add(rim);

      const rotorGeo = new THREE.CylinderGeometry(sp.radius * 0.48, sp.radius * 0.48, 0.016, 22);
      rotorGeo.rotateZ(Math.PI / 2);
      const rotor = new THREE.Mesh(rotorGeo, this.chromeMat);
      rotor.position.x = outerFaceX + sideSign * 0.008;
      spinGroup.add(rotor);

      // Machined outer alloy lip ring
      const lipGeo = new THREE.TorusGeometry(rimR, 0.028, 10, 28);
      lipGeo.rotateY(Math.PI / 2);
      const lip = new THREE.Mesh(lipGeo, this.rimMat);
      lip.position.x = outerFaceX + sideSign * 0.018;
      spinGroup.add(lip);

      // 10 crisp metallic alloy spokes
      const spokeGeo = new THREE.BoxGeometry(0.026, rimR * 1.9, 0.036);
      for (let i = 0; i < 5; i++) {
        const spoke = new THREE.Mesh(spokeGeo, this.rimMat);
        spoke.position.x = outerFaceX + sideSign * 0.024;
        spoke.rotation.x = (i / 5) * Math.PI;
        spinGroup.add(spoke);
      }

      // Red center-lock cap
      const capGeo = new THREE.CylinderGeometry(0.062, 0.062, 0.034, 14);
      capGeo.rotateZ(Math.PI / 2);
      const cap = new THREE.Mesh(capGeo, this.caliperMat);
      cap.position.x = outerFaceX + sideSign * 0.034;
      spinGroup.add(cap);

      return { ...sp, mount, steerPivot, spinGroup };
    });
  }

  buildLights(glowMap) {
    // Two real SpotLight headlight beams projecting forward (-Z)
    this.headSpots = [];
    this.headGlows = [];
    for (const side of [-1, 1]) {
      const spot = new THREE.SpotLight(0xfff0d4, 0, 75, Math.PI * 0.22, 0.55, 1.35);
      spot.position.set(side * 0.68, 0.66, -2.15);
      const target = new THREE.Object3D();
      target.position.set(side * 0.8, -0.4, -26);
      this.chassis.add(target);
      spot.target = target;
      this.chassis.add(spot);
      this.headSpots.push(spot);

      // Soft headlight halo sprite
      const spriteMat = new THREE.SpriteMaterial({
        map: glowMap,
        color: 0xfff0d4,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const sp = new THREE.Sprite(spriteMat);
      sp.scale.set(1.4, 1.4, 1);
      sp.position.set(side * 0.72, 0.62, -2.28);
      this.chassis.add(sp);
      this.headGlows.push(sp);
    }

    // Brake glow sprites on taillights
    this.brakeGlows = [];
    for (const side of [-1, 1]) {
      const sm = new THREE.SpriteMaterial({
        map: glowMap,
        color: 0xff2233,
        transparent: true,
        opacity: 0.25,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const sp = new THREE.Sprite(sm);
      sp.scale.set(1.15, 0.65, 1);
      sp.position.set(side * 0.68, 0.78, 2.38);
      this.chassis.add(sp);
      this.brakeGlows.push(sp);
    }
  }

  buildEffects(glowMap) {
    // Grounded contact shadow blob directly underneath chassis (makes car sit crisply on asphalt even on Low!)
    const shadowGeo = new THREE.PlaneGeometry(2.55, 5.1);
    shadowGeo.rotateX(-Math.PI / 2);
    const shadowCanvas = document.createElement('canvas');
    shadowCanvas.width = 128;
    shadowCanvas.height = 128;
    const sctx = shadowCanvas.getContext('2d');
    const g = sctx.createRadialGradient(64, 64, 16, 64, 64, 62);
    g.addColorStop(0.0, 'rgba(0,0,0,0.68)');
    g.addColorStop(0.65, 'rgba(0,0,0,0.34)');
    g.addColorStop(1.0, 'rgba(0,0,0,0.0)');
    sctx.fillStyle = g;
    sctx.fillRect(0, 0, 128, 128);
    const shadowTex = new THREE.CanvasTexture(shadowCanvas);
    const shadowMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.8,
    });
    this.contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
    this.contactShadow.position.y = 0.04;
    this.root.add(this.contactShadow);

    // Lightweight tire smoke / rain spray pool (added to scene by main)
    this.smokeParticles = [];
    this.smokeGroup = new THREE.Group();
    const pMatBase = new THREE.SpriteMaterial({
      map: glowMap,
      color: 0xe6e8eb,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    for (let i = 0; i < 36; i++) {
      const sp = new THREE.Sprite(pMatBase.clone());
      sp.visible = false;
      this.smokeGroup.add(sp);
      this.smokeParticles.push({ sprite: sp, life: 0, maxLife: 1, vx: 0, vy: 0, vz: 0, size: 1 });
    }
    this.smokeCursor = 0;
    this.smokeEmitAccum = 0;
  }

  setPaint(paint) {
    this.paintMat.color.setHex(paint.hex);
    this.paintMat.metalness = paint.metalness;
    this.paintMat.roughness = paint.roughness;
  }

  syncVisuals(state, dt, headlightsOn, wetness) {
    // Position & yaw root
    this.root.position.set(state.x, state.y, state.z);
    this.root.rotation.order = 'YXZ';
    this.root.rotation.y = state.yaw;

    // Suspension pitch, roll, heave & road slope on chassis
    this.chassis.position.y = state.chassisHeave;
    this.chassis.rotation.order = 'ZXY';
    this.chassis.rotation.x = state.pitch + state.groundPitch;
    this.chassis.rotation.z = state.roll + state.groundRoll;

    // Contact shadow tracks slightly under car on slope
    this.contactShadow.rotation.x = state.groundPitch;
    this.contactShadow.rotation.z = state.groundRoll;

    // Wheel steering, spinning & vertical spring compression!
    for (let i = 0; i < this.wheels.length; i++) {
      const w = this.wheels[i];
      w.mount.position.y = w.radius + state.wheelOffsetY[i];
      w.steerPivot.rotation.y = w.isFront ? state.steerAngle : 0;
      w.spinGroup.rotation.x -= state.wheelSpinDelta;
    }

    // Headlights
    const beamStrength = headlightsOn ? 68 : 0;
    this.headlightMat.emissiveIntensity = headlightsOn ? 3.8 : 0.4;
    for (const s of this.headSpots) {
      s.intensity = beamStrength;
      s.distance = 110;
    }
    for (const g of this.headGlows) g.material.opacity = headlightsOn ? 0.65 : 0.0;

    // Brake & reverse lights
    const braking = state.brake > 0.1 || state.handbrake;
    this.tailBarMat.emissiveIntensity = braking ? 4.2 : headlightsOn ? 1.5 : 0.65;
    for (const bg of this.brakeGlows) {
      bg.material.opacity = braking ? 0.85 : headlightsOn ? 0.35 : 0.12;
      bg.scale.set(braking ? 1.65 : 1.1, braking ? 0.85 : 0.55, 1);
    }
    this.reverseMat.emissiveIntensity = state.gear === -1 ? 2.2 : 0.0;

    // Tire smoke (drift/burnout) & wet spray in rain
    const emitRate =
      state.slipAmount > 0.35 ? 28 : wetness > 0.5 && Math.abs(state.speed) > 12 ? 18 : 0;
    if (emitRate > 0) {
      this.smokeEmitAccum += dt * emitRate;
      const rearZ = 1.45;
      while (this.smokeEmitAccum >= 1) {
        this.smokeEmitAccum -= 1;
        const side = Math.random() > 0.5 ? 1.0 : -1.0;
        const sinY = Math.sin(state.yaw);
        const cosY = Math.cos(state.yaw);
        const lx = side * 1.02;
        const lz = rearZ;
        const wx = state.x + lx * cosY + lz * sinY;
        const wz = state.z - lx * sinY + lz * cosY;
        const p = this.smokeParticles[this.smokeCursor];
        this.smokeCursor = (this.smokeCursor + 1) % this.smokeParticles.length;
        p.life = 0;
        p.maxLife = state.slipAmount > 0.35 ? 0.65 + Math.random() * 0.35 : 0.35 + Math.random() * 0.2;
        p.size = state.slipAmount > 0.35 ? 0.6 : 0.45;
        p.vx = (Math.random() - 0.5) * 1.5;
        p.vy = 0.8 + Math.random() * 1.4;
        p.vz = (Math.random() - 0.5) * 1.5;
        p.sprite.position.set(wx, state.y + 0.25, wz);
        p.sprite.material.color.setHex(state.slipAmount > 0.35 ? 0xdde0e4 : 0xc0d6e4);
        p.sprite.visible = true;
      }
    }

    for (let i = 0; i < this.smokeParticles.length; i++) {
      const p = this.smokeParticles[i];
      if (!p.sprite.visible) continue;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.sprite.visible = false;
        continue;
      }
      const t = p.life / p.maxLife;
      p.sprite.position.x += p.vx * dt;
      p.sprite.position.y += p.vy * dt;
      p.sprite.position.z += p.vz * dt;
      const sc = p.size + t * 2.1;
      p.sprite.scale.set(sc, sc, 1);
      p.sprite.material.opacity = (1 - t) * (state.slipAmount > 0.35 ? 0.42 : 0.24);
    }
  }
}
