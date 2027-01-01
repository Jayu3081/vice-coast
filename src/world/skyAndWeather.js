import * as THREE from 'three';

const SKY_VERT = /* glsl */ `
varying vec3 vWorldDir;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldDir = normalize(position);
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const SKY_FRAG = /* glsl */ `
uniform vec3 uZenith;
uniform vec3 uMid;
uniform vec3 uHorizon;
uniform vec3 uGlow;
uniform vec3 uSunDir;
uniform vec3 uCloudTint;
uniform vec3 uCloudShadow;
uniform float uTime;
uniform float uCloudCoverage;
uniform float uNightFactor;

varying vec3 vWorldDir;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), f.x),
    mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
    f.y
  );
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
  for (int i = 0; i < 4; i++) {
    v += a * noise(p);
    p = rot * p * 2.04 + vec2(13.1, 7.7);
    a *= 0.5;
  }
  return v;
}

void main() {
  vec3 dir = normalize(vWorldDir);
  float elev = clamp(dir.y, -0.15, 1.0);
  float hFactor = smoothstep(0.0, 0.34, max(elev, 0.0));
  float zFactor = smoothstep(0.22, 0.92, max(elev, 0.0));

  vec3 col = mix(uHorizon, uMid, hFactor);
  col = mix(col, uZenith, zFactor);

  // Horizon scatter glow toward sun
  float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
  float mie = pow(sunDot, 5.0) * (1.0 - smoothstep(0.0, 0.72, max(elev, 0.0))) * 0.65;
  col += uGlow * mie * (1.0 - uCloudCoverage * 0.55);

  // Crisp sun / moon disc + corona
  float disc = smoothstep(0.9985, 0.99945, sunDot) * (1.0 - smoothstep(0.65, 0.95, uCloudCoverage));
  float halo = pow(sunDot, 64.0) * 0.55 * (1.0 - uCloudCoverage * 0.7);
  col += uGlow * (disc * 3.4 + halo);

  // Stars at night above horizon
  if (uNightFactor > 0.25 && elev > 0.06) {
    vec2 sp = floor(dir.xz / max(elev, 0.1) * 145.0);
    float st = hash(sp);
    if (st > 0.9968) {
      float twinkle = 0.65 + 0.35 * sin(uTime * 2.5 + st * 900.0);
      col += vec3(0.88, 0.93, 1.0) * twinkle * smoothstep(0.25, 0.9, uNightFactor) * smoothstep(0.06, 0.35, elev);
    }
  }

  // Procedural layered tropical clouds (fluffy sunlit cumulus across the horizon!)
  if (elev > 0.01) {
    vec2 uv = dir.xz / (elev + 0.14) * 1.15;
    vec2 drift = vec2(uTime * 0.012, uTime * 0.005);
    float n1 = fbm(uv + drift);
    float n2 = fbm(uv * 2.35 - drift * 0.7 + vec2(4.2, -2.8));
    float threshold = 0.66 - uCloudCoverage * 0.42;
    float dens = smoothstep(threshold, threshold + 0.34, n1 * 0.72 + n2 * 0.28);
    // Warm sunlit edge highlight + soft lavender-slate underside
    float lit = clamp(0.28 + 0.78 * (n1 - n2 + 0.42) + pow(sunDot, 2.2) * 0.65, 0.0, 1.0);
    vec3 cCol = mix(uCloudShadow, uCloudTint, lit);
    float horizonFade = smoothstep(0.01, 0.12, elev);
    col = mix(col, cCol, dens * 0.88 * horizonFade);
  }

  // Ground reflection hemisphere below horizon
  if (elev < 0.0) {
    col = mix(uHorizon * 0.78, uZenith * 0.22, smoothstep(0.0, -0.35, elev));
  }

  gl_FragColor = vec4(col, 1.0);
}
`;

export class SkyAndWeather {
  constructor(scene, renderer, initialTime, initialWeather, maxRain = 1500) {
    this.scene = scene;
    this.renderer = renderer;
    this.timePreset = initialTime;
    this.weatherPreset = initialWeather;
    this.sunDir = new THREE.Vector3();
    this.elapsed = 0;
    this.lightningTimer = 4.0;
    this.lightningFlash = 0;
    this.lastEnvUpdate = -999;

    // Sky dome (huge sphere centered on player)
    const skyGeo = new THREE.SphereGeometry(5200, 36, 22);
    this.skyUniforms = {
      uZenith: { value: new THREE.Color(initialTime.skyZenith) },
      uMid: { value: new THREE.Color(initialTime.skyMid) },
      uHorizon: { value: new THREE.Color(initialTime.skyHorizon) },
      uGlow: { value: new THREE.Color(initialTime.skyGlow) },
      uSunDir: { value: new THREE.Vector3(0.5, 0.3, -0.5) },
      uCloudTint: { value: new THREE.Color(initialTime.cloudTint) },
      uCloudShadow: { value: new THREE.Color(initialTime.cloudShadow) },
      uTime: { value: 0 },
      uCloudCoverage: { value: initialWeather.cloudCoverage },
      uNightFactor: { value: initialTime.nightFactor },
    };
    this.skyMat = new THREE.ShaderMaterial({
      vertexShader: SKY_VERT,
      fragmentShader: SKY_FRAG,
      uniforms: this.skyUniforms,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    });
    this.skyMesh = new THREE.Mesh(skyGeo, this.skyMat);
    this.skyMesh.frustumCulled = false;
    this.skyMesh.renderOrder = -10;
    scene.add(this.skyMesh);

    // Dynamic lights
    this.hemiLight = new THREE.HemisphereLight(
      initialTime.hemiSky,
      initialTime.hemiGround,
      initialTime.hemiIntensity
    );
    scene.add(this.hemiLight);

    this.ambientLight = new THREE.AmbientLight(initialTime.ambientColor, initialTime.ambientIntensity);
    scene.add(this.ambientLight);

    this.sunLight = new THREE.DirectionalLight(initialTime.sunColor, initialTime.sunIntensity);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.camera.near = 20;
    this.sunLight.shadow.camera.far = 520;
    const sExtent = 135;
    this.sunLight.shadow.camera.left = -sExtent;
    this.sunLight.shadow.camera.right = sExtent;
    this.sunLight.shadow.camera.top = sExtent;
    this.sunLight.shadow.camera.bottom = -sExtent;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.04;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    scene.add(this.sunLight);
    scene.add(this.sunLight.target);

    // Fog
    this.fog = new THREE.FogExp2(initialTime.fogColor, 0.00038);
    scene.fog = this.fog;

    // PMREM environment scene (renders just sky dome into live reflections!)
    this.pmrem = new THREE.PMREMGenerator(renderer);
    this.pmrem.compileEquirectangularShader();
    this.envScene = new THREE.Scene();
    this.envSkyMesh = new THREE.Mesh(new THREE.SphereGeometry(40, 24, 14), this.skyMat);
    this.envScene.add(this.envSkyMesh);
    this.envRT = null;

    // 3D Rain streaks (Instanced/LineSegments pool anchored around player camera)
    this.maxRain = maxRain;
    this.rainVisibleCount = maxRain;
    this.buildRain(maxRain);

    this.applyPresets(initialTime, initialWeather, 0.00038, 1024, true);
  }

  buildRain(count) {
    if (this.rainMesh) {
      this.scene.remove(this.rainMesh);
      this.rainMesh.geometry.dispose();
    }
    this.rainCount = count;
    const positions = new Float32Array(count * 6);
    this.rainOffsets = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      this.rainOffsets[i * 3 + 0] = (Math.random() - 0.5) * 90;
      this.rainOffsets[i * 3 + 1] = Math.random() * 48;
      this.rainOffsets[i * 3 + 2] = (Math.random() - 0.5) * 90;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.LineBasicMaterial({
      color: 0xcfe4ff,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    this.rainMesh = new THREE.LineSegments(geo, mat);
    this.rainMesh.frustumCulled = false;
    this.rainMesh.visible = false;
    this.scene.add(this.rainMesh);
  }

  applyPresets(timePreset, weatherPreset, baseFogDensity, shadowMapSize, rebuildEnv = false) {
    this.timePreset = timePreset;
    this.weatherPreset = weatherPreset;

    const elevRad = THREE.MathUtils.degToRad(timePreset.sunElevation);
    const azRad = THREE.MathUtils.degToRad(timePreset.sunAzimuth);
    this.sunDir
      .set(
        Math.cos(elevRad) * Math.sin(azRad),
        Math.sin(elevRad),
        Math.cos(elevRad) * Math.cos(azRad)
      )
      .normalize();

    this.skyUniforms.uSunDir.value.copy(this.sunDir);
    this.skyUniforms.uZenith.value.setHex(timePreset.skyZenith);
    this.skyUniforms.uMid.value.setHex(timePreset.skyMid);
    this.skyUniforms.uHorizon.value.setHex(timePreset.skyHorizon);
    this.skyUniforms.uGlow.value.setHex(timePreset.skyGlow);
    this.skyUniforms.uCloudTint.value.setHex(timePreset.cloudTint);
    this.skyUniforms.uCloudShadow.value.setHex(timePreset.cloudShadow);
    this.skyUniforms.uCloudCoverage.value = weatherPreset.cloudCoverage;
    this.skyUniforms.uNightFactor.value = timePreset.nightFactor;

    // Storm darkens zenith & horizon slightly for authentic drama
    if (weatherPreset.rainIntensity > 0.2) {
      this.skyUniforms.uZenith.value.lerp(new THREE.Color(0x1b2633), 0.55);
      this.skyUniforms.uMid.value.lerp(new THREE.Color(0x2f3f52), 0.55);
      this.skyUniforms.uHorizon.value.lerp(new THREE.Color(0x526478), 0.45);
      this.skyUniforms.uCloudTint.value.lerp(new THREE.Color(0x6d7d8f), 0.65);
      this.skyUniforms.uCloudShadow.value.lerp(new THREE.Color(0x1c2530), 0.7);
    }

    const dim = weatherPreset.lightDim;
    this.sunLight.color.setHex(timePreset.sunColor);
    this.sunLight.intensity = timePreset.sunIntensity * dim;
    this.hemiLight.color.setHex(timePreset.hemiSky);
    this.hemiLight.groundColor.setHex(timePreset.hemiGround);
    this.hemiLight.intensity = timePreset.hemiIntensity * (0.72 + 0.28 * dim);
    this.ambientLight.color.setHex(timePreset.ambientColor);
    this.ambientLight.intensity = timePreset.ambientIntensity;

    const fogCol = new THREE.Color(timePreset.fogColor);
    if (weatherPreset.rainIntensity > 0.2) {
      fogCol.lerp(new THREE.Color(0x465566), 0.6);
    } else if (weatherPreset.id === 'mist') {
      fogCol.lerp(new THREE.Color(0xc8d8e2), 0.42);
    }
    this.fog.color.copy(fogCol);
    this.fog.density = baseFogDensity * weatherPreset.fogScale;
    this.renderer.toneMappingExposure = timePreset.exposure * (weatherPreset.rainIntensity > 0.2 ? 0.94 : 1.0);

    if (this.sunLight.shadow.mapSize.x !== shadowMapSize) {
      this.sunLight.shadow.mapSize.set(shadowMapSize, shadowMapSize);
      if (this.sunLight.shadow.map) {
        this.sunLight.shadow.map.dispose();
        this.sunLight.shadow.map = null;
      }
    }

    this.rainMesh.visible = weatherPreset.rainIntensity > 0.05;
    if (rebuildEnv) this.updateEnvironment();
  }

  updateEnvironment() {
    if (this.envRT) this.envRT.dispose();
    this.envRT = this.pmrem.fromScene(this.envScene, 0.02);
    this.scene.environment = this.envRT.texture;
    this.lastEnvUpdate = this.elapsed;
  }

  update(dt, focusPos) {
    this.elapsed += dt;
    this.skyUniforms.uTime.value = this.elapsed;
    this.skyMesh.position.copy(focusPos);

    // Anchor directional shadow frustum smoothly to the car (snapped to texels to reduce shimmering)
    const snap = 2.0;
    const sx = Math.round(focusPos.x / snap) * snap;
    const sz = Math.round(focusPos.z / snap) * snap;
    this.sunLight.target.position.set(sx, 0, sz);
    this.sunLight.position.set(
      sx + this.sunDir.x * 240,
      Math.max(40, this.sunDir.y * 240),
      sz + this.sunDir.z * 240
    );

    // Lightning flash in Tropical Storm
    if (this.weatherPreset.lightning) {
      this.lightningTimer -= dt;
      if (this.lightningTimer <= 0) {
        this.lightningFlash = 1.0;
        this.lightningTimer = 4.5 + Math.random() * 7.5;
      }
      if (this.lightningFlash > 0) {
        this.lightningFlash = Math.max(0, this.lightningFlash - dt * 5.2);
        this.ambientLight.intensity =
          this.timePreset.ambientIntensity + this.lightningFlash * 3.2;
      }
    } else if (this.lightningFlash > 0) {
      this.lightningFlash = 0;
      this.ambientLight.intensity = this.timePreset.ambientIntensity;
    }

    // Update 3D rain streaks around camera
    if (this.rainMesh.visible) {
      const posArr = this.rainMesh.geometry.attributes.position.array;
      const windX = 5.5 * this.weatherPreset.windSpeed;
      const fallSpeed = 38.0;
      const streakLen = 1.45;
      for (let i = 0; i < this.rainCount; i++) {
        let ox = this.rainOffsets[i * 3 + 0] - windX * dt;
        let oy = this.rainOffsets[i * 3 + 1] - fallSpeed * dt;
        let oz = this.rainOffsets[i * 3 + 2] - 2.0 * dt;
        if (oy < -2) oy += 48;
        if (ox < -45) ox += 90;
        if (ox > 45) ox -= 90;
        if (oz < -45) oz += 90;
        if (oz > 45) oz -= 90;
        this.rainOffsets[i * 3 + 0] = ox;
        this.rainOffsets[i * 3 + 1] = oy;
        this.rainOffsets[i * 3 + 2] = oz;

        const wx = focusPos.x + ox;
        const wy = focusPos.y + oy;
        const wz = focusPos.z + oz;
        const k = i * 6;
        posArr[k] = wx;
        posArr[k + 1] = wy;
        posArr[k + 2] = wz;
        posArr[k + 3] = wx + windX * 0.035;
        posArr[k + 4] = wy + streakLen;
        posArr[k + 5] = wz + 0.08;
      }
      this.rainMesh.geometry.attributes.position.needsUpdate = true;
    }
  }
}
