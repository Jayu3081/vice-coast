import * as THREE from 'three';

function createLicensePlateTexture(text = 'VICE BU') {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 80;
  const ctx = c.getContext('2d');
  const grad = ctx.createLinearGradient(0, 0, 0, 80);
  grad.addColorStop(0, '#fff7e8');
  grad.addColorStop(1, '#ffdcc4');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 80);
  ctx.strokeStyle = '#ff6b52';
  ctx.lineWidth = 5;
  ctx.strokeRect(4, 4, 248, 72);
  ctx.fillStyle = '#0f5d6b';
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('BILLIONAIRE UNDERGROUND', 128, 22);
  ctx.fillStyle = '#121c28';
  ctx.font = 'bold 34px monospace';
  ctx.fillText(text, 128, 59);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createDashTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 96;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#070b12';
  ctx.fillRect(0, 0, 256, 96);
  // Subtle carbon trim border
  ctx.strokeStyle = '#1ef2e0';
  ctx.lineWidth = 3;
  ctx.strokeRect(4, 4, 248, 88);
  // Glowing digital tachometer arc
  ctx.strokeStyle = '#ff8c42';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.arc(128, 74, 48, Math.PI * 1.1, Math.PI * 1.88);
  ctx.stroke();
  ctx.fillStyle = '#e8f7ff';
  ctx.font = 'bold 28px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('VICE', 128, 56);
  ctx.fillStyle = '#34d6c8';
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.fillText('DIGITAL COCKPIT', 128, 80);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class SportsCarVisual {
  constructor(textures, initialPaint, spec = null, rimFinish = null, neonOpt = null) {
    this.textures = textures;
    this.spec = spec || {
      id: 'vortex_v12',
      archetype: 'wedge',
      wingHeight: 1.18,
      noseLen: 2.28,
      rearLen: 2.24,
      widthScale: 1.0,
      roofHeight: 1.22,
    };

    this.root = new THREE.Group();
    this.chassis = new THREE.Group();
    this.root.add(this.chassis);

    this.paintMat = new THREE.MeshPhysicalMaterial({
      color: initialPaint.hex,
      metalness: initialPaint.metalness,
      roughness: initialPaint.roughness,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      reflectivity: 1.0,
      envMapIntensity: 1.55,
    });

    this.carbonMat = new THREE.MeshStandardMaterial({
      color: 0x15181e,
      metalness: 0.35,
      roughness: 0.4,
    });

    this.trimDarkMat = new THREE.MeshStandardMaterial({
      color: 0x0e1116,
      metalness: 0.18,
      roughness: 0.72,
    });

    this.interiorMat = new THREE.MeshStandardMaterial({
      color: 0x171a20,
      metalness: 0.08,
      roughness: 0.85,
    });

    this.glassMat = new THREE.MeshPhysicalMaterial({
      color: 0x09111b,
      metalness: 0.25,
      roughness: 0.04,
      clearcoat: 1.0,
      transparent: true,
      opacity: 0.72, // semi-transparent so visible cockpit dashboard & steering wheel show cleanly!
      envMapIntensity: 1.55,
    });

    this.chromeMat = new THREE.MeshStandardMaterial({
      color: 0xdce4ea,
      metalness: 0.94,
      roughness: 0.14,
      envMapIntensity: 1.6,
    });

    this.rimMat = new THREE.MeshStandardMaterial({
      color: rimFinish ? rimFinish.hex : 0xd8dfe6,
      metalness: rimFinish ? rimFinish.metalness : 0.94,
      roughness: rimFinish ? rimFinish.roughness : 0.18,
      envMapIntensity: 1.45,
    });

    this.caliperMat = new THREE.MeshStandardMaterial({
      color: 0xe62928,
      metalness: 0.35,
      roughness: 0.3,
    });

    this.tireMat = new THREE.MeshStandardMaterial({
      color: 0x181b20,
      map: textures.tireMap,
      roughness: 0.88,
      metalness: 0.04,
    });

    this.tailBarMat = new THREE.MeshStandardMaterial({
      color: 0x700c14,
      emissive: 0xff1e2d,
      emissiveIntensity: 0.9,
      roughness: 0.2,
    });

    this.headlightMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xfff5e2,
      emissiveIntensity: 0.9,
      roughness: 0.1,
    });

    this.indicatorMatL = new THREE.MeshStandardMaterial({
      color: 0x553300,
      emissive: 0xffa018,
      emissiveIntensity: 0.0,
    });
    this.indicatorMatR = new THREE.MeshStandardMaterial({
      color: 0x553300,
      emissive: 0xffa018,
      emissiveIntensity: 0.0,
    });

    this.reverseMat = new THREE.MeshStandardMaterial({
      color: 0x99a0a8,
      emissive: 0xffffff,
      emissiveIntensity: 0.0,
    });

    this.neonMat = new THREE.MeshBasicMaterial({
      color: neonOpt && neonOpt.hex ? neonOpt.hex : 0x1ef2e0,
      transparent: true,
      opacity: neonOpt && neonOpt.hex ? 0.52 : 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    this.plateTex = createLicensePlateTexture('VICE BU');
    this.dashTex = createDashTexture();
    this.steeringWheel = null;
    this.indicatorTimer = 0;

    this.buildBody(this.spec);
    this.buildCockpit();
    this.wheels = this.buildWheels(this.spec);
    this.buildLights(textures.glowMap);
    this.buildEffects(textures.glowMap);
  }

  rebuildForSpec(spec, paint, rimFinish, neonOpt) {
    this.spec = spec;
    // Clear existing chassis & wheel mounts cleanly
    while (this.chassis.children.length > 0) this.chassis.remove(this.chassis.children[0]);
    for (const w of this.wheels) this.root.remove(w.mount);
    this.root.remove(this.contactShadow);

    this.setPaint(paint);
    this.setRimFinish(rimFinish);
    this.setNeon(neonOpt);
    this.buildBody(spec);
    this.buildCockpit();
    this.wheels = this.buildWheels(spec);
    this.buildLights(this.textures.glowMap);
    this.buildEffects(this.textures.glowMap);
  }

  buildBody(spec) {
    const ch = this.chassis;
    const wScale = spec.widthScale || 1.0;
    const nose = spec.noseLen || 2.28;
    const rear = spec.rearLen || 2.24;
    const roofH = spec.roofHeight || 1.22;
    const arch = spec.archetype || 'wedge';

    // Carbon undertray floor
    const floor = new THREE.Mesh(new THREE.BoxGeometry(1.96 * wScale, 0.16, nose + rear - 0.08), this.carbonMat);
    floor.position.set(0, 0.24, (rear - nose) * 0.5);
    floor.castShadow = true;
    floor.receiveShadow = true;
    ch.add(floor);

    // Sculpted archetype-specific supercar side profile (facing -Z!)
    const sideProfile = new THREE.Shape();
    sideProfile.moveTo(-rear, 0.28);
    sideProfile.lineTo(nose - 0.12, 0.24);
    if (arch === 'hyper') {
      // Bugatti-inspired muscular tall rounded nose & bold rear arch
      sideProfile.quadraticCurveTo(nose + 0.08, 0.38, nose + 0.02, 0.62);
      sideProfile.quadraticCurveTo(nose - 0.25, 0.84, 1.38, 0.86);
      sideProfile.lineTo(0.75, 0.9);
      sideProfile.quadraticCurveTo(0.18, roofH + 0.06, -0.45, roofH + 0.04);
      sideProfile.quadraticCurveTo(-1.15, roofH - 0.06, -1.78, 0.94);
    } else if (arch === 'gt') {
      // Porsche GT3-inspired iconic sloping fastback
      sideProfile.quadraticCurveTo(nose + 0.06, 0.38, nose, 0.6);
      sideProfile.quadraticCurveTo(nose - 0.2, 0.78, 1.4, 0.84);
      sideProfile.lineTo(0.86, 0.88);
      sideProfile.lineTo(0.28, roofH + 0.04);
      sideProfile.quadraticCurveTo(-0.35, roofH + 0.08, -1.05, roofH - 0.12);
      sideProfile.lineTo(-1.95, 0.92);
    } else {
      // Razor-sharp Lamborghini / McLaren / Ferrari / Koenigsegg wedge silhouette
      sideProfile.quadraticCurveTo(nose + 0.06, 0.34, nose + 0.01, 0.56);
      sideProfile.quadraticCurveTo(nose - 0.24, 0.72, 1.46, 0.79);
      sideProfile.lineTo(0.84, 0.85);
      sideProfile.lineTo(0.18, roofH);
      sideProfile.quadraticCurveTo(-0.38, roofH + 0.04, -0.86, roofH - 0.08);
      sideProfile.lineTo(-1.58, 0.92);
    }
    sideProfile.lineTo(-rear + 0.1, 0.9);
    sideProfile.quadraticCurveTo(-rear - 0.04, 0.86, -rear - 0.02, 0.62);
    sideProfile.lineTo(-rear, 0.28);

    const extrudeGeo = new THREE.ExtrudeGeometry(sideProfile, {
      depth: 1.56 * wScale,
      bevelEnabled: true,
      bevelThickness: 0.18,
      bevelSize: 0.08,
      bevelSegments: 4,
      curveSegments: 16,
    });
    extrudeGeo.translate(0, 0, -0.78 * wScale);
    extrudeGeo.rotateY(Math.PI / 2);
    const bodyCore = new THREE.Mesh(extrudeGeo, this.paintMat);
    bodyCore.castShadow = true;
    bodyCore.receiveShadow = true;
    ch.add(bodyCore);

    // Flared front & rear exotic haunches
    const rearHaunch = new THREE.Mesh(
      new THREE.BoxGeometry(2.06 * wScale, 0.44, 1.38),
      this.paintMat
    );
    rearHaunch.position.set(0, 0.63, 1.32);
    rearHaunch.castShadow = true;
    rearHaunch.receiveShadow = true;
    ch.add(rearHaunch);

    const frontHaunch = new THREE.Mesh(
      new THREE.BoxGeometry(1.94 * wScale, 0.32, 1.02),
      this.paintMat
    );
    frontHaunch.position.set(0, 0.54, -1.24);
    frontHaunch.castShadow = true;
    frontHaunch.receiveShadow = true;
    ch.add(frontHaunch);

    // Tinted wraparound cockpit greenhouse (proud of body bevel so dark glass gleams!)
    const glassShape = new THREE.Shape();
    glassShape.moveTo(-1.1, 0.92);
    glassShape.lineTo(0.84, 0.87);
    glassShape.lineTo(0.18, roofH + 0.02);
    glassShape.quadraticCurveTo(-0.34, roofH + 0.05, -0.82, roofH - 0.07);
    glassShape.lineTo(-1.1, 0.92);
    const glassGeo = new THREE.ExtrudeGeometry(glassShape, {
      depth: 1.38 * wScale,
      bevelEnabled: true,
      bevelThickness: 0.09,
      bevelSize: 0.04,
      bevelSegments: 3,
      curveSegments: 12,
    });
    glassGeo.translate(0, 0, -0.69 * wScale);
    glassGeo.rotateY(Math.PI / 2);
    const cabinGlass = new THREE.Mesh(glassGeo, this.glassMat);
    cabinGlass.position.set(0, 0.04, -0.02);
    cabinGlass.scale.set(1.06, 1.03, 1.03);
    ch.add(cabinGlass);
    this.cabinGlassMesh = cabinGlass;

    // Flush panoramic carbon roof spine
    const roofCap = new THREE.Mesh(
      new THREE.BoxGeometry(1.22 * wScale, 0.045, 0.92),
      this.carbonMat
    );
    roofCap.position.set(0, roofH + 0.06, 0.24);
    roofCap.rotation.x = 0.06;
    ch.add(roofCap);
    this.roofCapMesh = roofCap;

    // Front carbon splitter + side skirts + sculpted intakes + wing mirrors
    const splitter = new THREE.Mesh(
      new THREE.BoxGeometry(2.06 * wScale, 0.06, 0.44),
      this.carbonMat
    );
    splitter.position.set(0, 0.2, -nose + 0.06);
    ch.add(splitter);

    for (const side of [-1, 1]) {
      const skirt = new THREE.Mesh(
        new THREE.BoxGeometry(0.14, 0.08, 1.98),
        this.carbonMat
      );
      skirt.position.set(side * 0.99 * wScale, 0.22, -0.02);
      ch.add(skirt);

      const intake = new THREE.Mesh(
        new THREE.BoxGeometry(arch === 'hyper' ? 0.14 : 0.09, 0.3, arch === 'hyper' ? 0.72 : 0.46),
        this.trimDarkMat
      );
      intake.position.set(side * 0.94 * wScale, 0.62, 0.56);
      intake.rotation.y = side * 0.08;
      ch.add(intake);

      // Wing mirror on aero stalk
      const stalk = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.04, 0.07), this.carbonMat);
      stalk.position.set(side * 0.88 * wScale, 0.89, -0.58);
      ch.add(stalk);
      const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.09, 0.16), this.paintMat);
      mirror.position.set(side * 1.0 * wScale, 0.93, -0.54);
      mirror.castShadow = true;
      ch.add(mirror);
    }

    // Engine bay glass louvers
    for (let i = 0; i < 4; i++) {
      const louver = new THREE.Mesh(new THREE.BoxGeometry(1.06 * wScale, 0.03, 0.14), this.carbonMat);
      louver.position.set(0, 1.05 - i * 0.035, 1.02 + i * 0.22);
      louver.rotation.x = 0.2;
      ch.add(louver);
    }

    // Archetype Rear Wing Spoiler
    const wingY = spec.wingHeight || 1.18;
    const wingBlade = new THREE.Mesh(
      new THREE.BoxGeometry(1.96 * wScale, 0.055, arch === 'megacar' ? 0.42 : 0.34),
      this.carbonMat
    );
    wingBlade.position.set(0, wingY, rear - 0.22);
    wingBlade.rotation.x = -0.14;
    wingBlade.castShadow = true;
    ch.add(wingBlade);

    for (const side of [-1, 1]) {
      const pH = Math.max(0.16, wingY - 0.88);
      const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.055, pH, 0.18), this.carbonMat);
      pylon.position.set(side * 0.54 * wScale, 0.89 + pH * 0.5, rear - 0.26);
      pylon.rotation.x = 0.24;
      ch.add(pylon);
      const endplate = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.16, 0.42), this.paintMat);
      endplate.position.set(side * 0.98 * wScale, wingY - 0.02, rear - 0.21);
      ch.add(endplate);
    }

    // Front Cooling Grille (horseshoe accent for hyper!)
    const grille = new THREE.Mesh(
      new THREE.BoxGeometry(arch === 'hyper' ? 0.9 : 1.44 * wScale, arch === 'hyper' ? 0.34 : 0.22, 0.12),
      this.trimDarkMat
    );
    grille.position.set(0, 0.36, -nose - 0.02);
    ch.add(grille);

    const hoodVent = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.03, 0.36), this.trimDarkMat);
    hoodVent.position.set(0, 0.79, -1.42);
    hoodVent.rotation.x = -0.12;
    ch.add(hoodVent);

    // Rear Carbon Diffuser + Vertical Aero Fins
    const diffuser = new THREE.Mesh(
      new THREE.BoxGeometry(1.8 * wScale, 0.28, 0.18),
      this.carbonMat
    );
    diffuser.position.set(0, 0.34, rear - 0.02);
    ch.add(diffuser);
    for (const fx of [-0.58, -0.22, 0.22, 0.58]) {
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.25, 0.26), this.carbonMat);
      fin.position.set(fx * wScale, 0.32, rear + 0.02);
      ch.add(fin);
    }

    // Archetype Exhaust Tip Layout
    const tipGeo = new THREE.CylinderGeometry(0.056, 0.06, 0.18, 16);
    tipGeo.rotateX(Math.PI / 2);
    const boreGeo = new THREE.CylinderGeometry(0.042, 0.042, 0.19, 12);
    boreGeo.rotateX(Math.PI / 2);
    const exhaustXs =
      arch === 'teardrop'
        ? [-0.14, 0.14]
        : arch === 'hyper'
          ? [-0.28, -0.1, 0.1, 0.28]
          : [-0.74 * wScale, -0.58 * wScale, 0.58 * wScale, 0.74 * wScale];
    const exY = arch === 'teardrop' ? 0.64 : 0.36;
    for (const ex of exhaustXs) {
      const tip = new THREE.Mesh(tipGeo, this.chromeMat);
      tip.position.set(ex, exY, rear + 0.05);
      ch.add(tip);
      const bore = new THREE.Mesh(boreGeo, this.trimDarkMat);
      bore.position.set(ex, exY, rear + 0.06);
      ch.add(bore);
    }

    // License Plate
    const plate = new THREE.Mesh(
      new THREE.PlaneGeometry(0.56, 0.175),
      new THREE.MeshStandardMaterial({ map: this.plateTex, roughness: 0.35 })
    );
    plate.position.set(0, 0.54, rear + 0.1);
    ch.add(plate);

    // Front Headlights + Working Amber Turn Indicators!
    for (const side of [-1, 1]) {
      const hMat = this.headlightMat;
      const housing = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.11, 0.18), this.trimDarkMat);
      housing.position.set(side * 0.62 * wScale, 0.58, -nose + 0.03);
      housing.rotation.y = side * -0.14;
      ch.add(housing);

      if (arch === 'gt') {
        // Oval Porsche-inspired dual projector eye
        const orb = new THREE.Mesh(new THREE.SphereGeometry(0.085, 12, 10), hMat);
        orb.scale.set(1.25, 0.75, 0.6);
        orb.position.set(side * 0.62 * wScale, 0.6, -nose - 0.05);
        ch.add(orb);
      } else {
        const hl = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.055, 0.06), hMat);
        hl.position.set(side * 0.62 * wScale, 0.585, -nose - 0.06);
        hl.rotation.y = side * -0.14;
        ch.add(hl);
      }

      // Corner turn indicator strip
      const ind = new THREE.Mesh(
        new THREE.BoxGeometry(0.11, 0.04, 0.06),
        side < 0 ? this.indicatorMatL : this.indicatorMatR
      );
      ind.position.set(side * 0.85 * wScale, 0.56, -nose + 0.02);
      ch.add(ind);
    }

    // Rear Taillights (twin round for Ferrari/sculpted, full LED blade for all others!)
    if (arch === 'sculpted') {
      for (const side of [-1, 1]) {
        for (const off of [0.58, 0.78]) {
          const ring = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.025, 10, 18), this.tailBarMat);
          ring.position.set(side * off * wScale, 0.77, rear + 0.04);
          ch.add(ring);
        }
      }
    } else {
      const tailBar = new THREE.Mesh(new THREE.BoxGeometry(1.74 * wScale, 0.055, 0.08), this.tailBarMat);
      tailBar.position.set(0, 0.78, rear + 0.04);
      ch.add(tailBar);
      for (const side of [-1, 1]) {
        const tailWing = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.09, 0.12), this.tailBarMat);
        tailWing.position.set(side * 0.72 * wScale, 0.78, rear + 0.02);
        tailWing.rotation.y = side * -0.18;
        ch.add(tailWing);
      }
    }

    for (const side of [-1, 1]) {
      const rev = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.04, 0.06), this.reverseMat);
      rev.position.set(side * 0.42, 0.7, rear + 0.06);
      ch.add(rev);

      const rearInd = new THREE.Mesh(
        new THREE.BoxGeometry(0.14, 0.04, 0.06),
        side < 0 ? this.indicatorMatL : this.indicatorMatR
      );
      rearInd.position.set(side * 0.85 * wScale, 0.7, rear + 0.06);
      ch.add(rearInd);
    }
  }

  // Visible interior: dashboard binnacle, glowing digital gauge screen, seats, AND working steering wheel!
  buildCockpit() {
    const ch = this.chassis;
    const dash = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.22, 0.42), this.interiorMat);
    dash.position.set(0, 0.80, -0.58);
    ch.add(dash);

    const centerConsole = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.20, 0.88), this.carbonMat);
    centerConsole.position.set(0, 0.62, -0.02);
    ch.add(centerConsole);

    // Digital gauge screen facing driver (rearward +Z)
    const screen = new THREE.Mesh(
      new THREE.PlaneGeometry(0.26, 0.095),
      new THREE.MeshBasicMaterial({ map: this.dashTex })
    );
    screen.position.set(-0.34, 0.90, -0.365);
    ch.add(screen);

    // Infotainment tablet on center console
    const tablet = new THREE.Mesh(
      new THREE.PlaneGeometry(0.20, 0.12),
      new THREE.MeshBasicMaterial({ color: 0x165e78 })
    );
    tablet.position.set(0, 0.82, -0.35);
    tablet.rotation.x = -0.18;
    ch.add(tablet);

    // Two sculpted sports bucket seats
    for (const sx of [-0.36, 0.36]) {
      const seatBack = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.48, 0.12), this.interiorMat);
      seatBack.position.set(sx, 0.8, 0.48);
      seatBack.rotation.x = 0.18;
      ch.add(seatBack);
      const seatBase = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.12, 0.4), this.interiorMat);
      seatBase.position.set(sx, 0.56, 0.24);
      ch.add(seatBase);
    }

    // Working sports steering wheel (driver side left: x = -0.34)
    const swGroup = new THREE.Group();
    swGroup.position.set(-0.34, 0.87, -0.22);
    swGroup.rotation.x = -0.28;
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.145, 0.025, 12, 26), this.carbonMat);
    swGroup.add(rim);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.032, 14), this.trimDarkMat);
    hub.rotation.x = Math.PI / 2;
    swGroup.add(hub);
    const marker = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.048, 0.042), this.caliperMat);
    marker.position.y = 0.145;
    swGroup.add(marker);
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.028, 0.022), this.rimMat);
    swGroup.add(spoke);
    ch.add(swGroup);
    this.steeringWheel = swGroup;
  }

  setCockpitView(active) {
    if (this.roofCapMesh) this.roofCapMesh.visible = !active;
    if (this.cabinGlassMesh) this.cabinGlassMesh.visible = !active;
  }

  buildWheels(spec) {
    const wScale = spec.widthScale || 1.0;
    const specs = [
      { id: 'FL', x: -0.98 * wScale, z: -1.38, radius: 0.36, width: 0.29, isFront: true },
      { id: 'FR', x: 0.98 * wScale, z: -1.38, radius: 0.36, width: 0.29, isFront: true },
      { id: 'RL', x: -1.02 * wScale, z: 1.38, radius: 0.38, width: 0.34, isFront: false },
      { id: 'RR', x: 1.02 * wScale, z: 1.38, radius: 0.38, width: 0.34, isFront: false },
    ];

    return specs.map((sp) => {
      const mount = new THREE.Group();
      mount.position.set(sp.x, sp.radius, sp.z);
      this.root.add(mount);

      const steerPivot = new THREE.Group();
      mount.add(steerPivot);
      const sideSign = Math.sign(sp.x);

      const caliper = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.22, 0.13), this.caliperMat);
      caliper.position.set(sideSign * 0.02, 0.04, sp.isFront ? 0.15 : -0.15);
      steerPivot.add(caliper);

      const spinGroup = new THREE.Group();
      steerPivot.add(spinGroup);

      const tireGeo = new THREE.CylinderGeometry(sp.radius, sp.radius, sp.width, 28);
      tireGeo.rotateZ(Math.PI / 2);
      const tire = new THREE.Mesh(tireGeo, this.tireMat);
      tire.castShadow = true;
      tire.receiveShadow = true;
      spinGroup.add(tire);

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

      const lipGeo = new THREE.TorusGeometry(rimR, 0.028, 10, 28);
      lipGeo.rotateY(Math.PI / 2);
      const lip = new THREE.Mesh(lipGeo, this.rimMat);
      lip.position.x = outerFaceX + sideSign * 0.018;
      spinGroup.add(lip);

      const spokeGeo = new THREE.BoxGeometry(0.026, rimR * 1.9, 0.036);
      for (let i = 0; i < 5; i++) {
        const spoke = new THREE.Mesh(spokeGeo, this.rimMat);
        spoke.position.x = outerFaceX + sideSign * 0.024;
        spoke.rotation.x = (i / 5) * Math.PI;
        spinGroup.add(spoke);
      }

      const capGeo = new THREE.CylinderGeometry(0.062, 0.062, 0.034, 14);
      capGeo.rotateZ(Math.PI / 2);
      const cap = new THREE.Mesh(capGeo, this.caliperMat);
      cap.position.x = outerFaceX + sideSign * 0.034;
      spinGroup.add(cap);

      return { ...sp, mount, steerPivot, spinGroup };
    });
  }

  buildLights(glowMap) {
    this.headSpots = [];
    this.headGlows = [];
    const nose = this.spec.noseLen || 2.28;
    for (const side of [-1, 1]) {
      const spot = new THREE.SpotLight(0xfff0d4, 0, 115, Math.PI * 0.24, 0.52, 1.3);
      spot.position.set(side * 0.68, 0.66, -nose + 0.12);
      const target = new THREE.Object3D();
      target.position.set(side * 0.85, -0.45, -28);
      this.chassis.add(target);
      spot.target = target;
      this.chassis.add(spot);
      this.headSpots.push(spot);

      const sp = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: glowMap,
          color: 0xfff0d4,
          transparent: true,
          opacity: 0,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      sp.scale.set(1.4, 1.4, 1);
      sp.position.set(side * 0.72, 0.6, -nose - 0.1);
      this.chassis.add(sp);
      this.headGlows.push(sp);
    }

    this.brakeGlows = [];
    const rear = this.spec.rearLen || 2.24;
    for (const side of [-1, 1]) {
      const sp = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: glowMap,
          color: 0xff2233,
          transparent: true,
          opacity: 0.25,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      sp.scale.set(1.15, 0.65, 1);
      sp.position.set(side * 0.68, 0.78, rear + 0.14);
      this.chassis.add(sp);
      this.brakeGlows.push(sp);
    }
  }

  buildEffects(glowMap) {
    const shadowGeo = new THREE.PlaneGeometry(2.6, 5.15);
    shadowGeo.rotateX(-Math.PI / 2);
    const sc = document.createElement('canvas');
    sc.width = 128;
    sc.height = 128;
    const sctx = sc.getContext('2d');
    const g = sctx.createRadialGradient(64, 64, 16, 64, 64, 62);
    g.addColorStop(0.0, 'rgba(0,0,0,0.72)');
    g.addColorStop(0.65, 'rgba(0,0,0,0.34)');
    g.addColorStop(1.0, 'rgba(0,0,0,0.0)');
    sctx.fillStyle = g;
    sctx.fillRect(0, 0, 128, 128);
    this.contactShadow = new THREE.Mesh(
      shadowGeo,
      new THREE.MeshBasicMaterial({
        map: new THREE.CanvasTexture(sc),
        transparent: true,
        depthWrite: false,
        opacity: 0.82,
      })
    );
    this.contactShadow.position.y = 0.04;
    this.root.add(this.contactShadow);

    // Customizable Neon Underglow plane!
    const neonGeo = new THREE.PlaneGeometry(2.55, 4.9);
    neonGeo.rotateX(-Math.PI / 2);
    this.neonPlane = new THREE.Mesh(neonGeo, this.neonMat);
    this.neonPlane.position.y = 0.06;
    this.root.add(this.neonPlane);

    if (!this.smokeGroup) {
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
  }

  setPaint(paint) {
    if (!paint) return;
    this.paintMat.color.setHex(paint.hex);
    this.paintMat.metalness = paint.metalness;
    this.paintMat.roughness = paint.roughness;
  }

  setRimFinish(rim) {
    if (!rim) return;
    this.rimMat.color.setHex(rim.hex);
    this.rimMat.metalness = rim.metalness;
    this.rimMat.roughness = rim.roughness;
  }

  setNeon(neon) {
    if (!neon || !neon.hex) {
      this.neonMat.opacity = 0.0;
    } else {
      this.neonMat.color.setHex(neon.hex);
      this.neonMat.opacity = 0.56;
    }
  }

  syncVisuals(state, dt, headlightsOn, wetness) {
    this.root.position.set(state.x, state.y, state.z);
    this.root.rotation.order = 'YXZ';
    this.root.rotation.y = state.yaw;

    this.chassis.position.y = state.chassisHeave;
    this.chassis.rotation.order = 'ZXY';
    this.chassis.rotation.x = state.pitch + state.groundPitch;
    this.chassis.rotation.z = state.roll + state.groundRoll;

    this.contactShadow.rotation.x = state.groundPitch;
    this.contactShadow.rotation.z = state.groundRoll;
    if (this.neonPlane) {
      this.neonPlane.rotation.x = state.groundPitch;
      this.neonPlane.rotation.z = state.groundRoll;
    }

    // Working interior steering wheel rotates live with steering input!
    if (this.steeringWheel) {
      this.steeringWheel.rotation.z = state.steerAngle * 2.6;
    }

    for (let i = 0; i < this.wheels.length; i++) {
      const w = this.wheels[i];
      w.mount.position.y = w.radius + state.wheelOffsetY[i];
      w.steerPivot.rotation.y = w.isFront ? state.steerAngle : 0;
      w.spinGroup.rotation.x -= state.wheelSpinDelta;
    }

    // Working blinking turn indicators when steering sharply
    this.indicatorTimer += dt;
    const blink = Math.sin(this.indicatorTimer * 12) > 0;
    this.indicatorMatL.emissiveIntensity = state.steerAngle > 0.14 && blink ? 3.2 : 0.0;
    this.indicatorMatR.emissiveIntensity = state.steerAngle < -0.14 && blink ? 3.2 : 0.0;

    // Headlights
    const beamStrength = headlightsOn ? 68 : 0;
    this.headlightMat.emissiveIntensity = headlightsOn ? 3.8 : 0.4;
    for (const s of this.headSpots) {
      s.intensity = beamStrength;
      s.distance = 115;
    }
    for (const g of this.headGlows) g.material.opacity = headlightsOn ? 0.65 : 0.0;

    const braking = state.brake > 0.1 || state.handbrake;
    this.tailBarMat.emissiveIntensity = braking ? 4.4 : headlightsOn ? 1.55 : 0.7;
    for (const bg of this.brakeGlows) {
      bg.material.opacity = braking ? 0.85 : headlightsOn ? 0.35 : 0.12;
      bg.scale.set(braking ? 1.65 : 1.1, braking ? 0.85 : 0.55, 1);
    }
    this.reverseMat.emissiveIntensity = state.gear === -1 ? 2.4 : 0.0;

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
        const wx = state.x + lx * cosY + rearZ * sinY;
        const wz = state.z - lx * sinY + rearZ * cosY;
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
