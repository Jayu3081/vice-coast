import * as THREE from 'three';
import {
  CHUNK_SIZE,
  CHUNKS_PER_AXIS,
  LAND_HEIGHT,
  ROAD_SURFACE_Y,
  SIDEWALK_Y,
  WORLD_HALF,
  WORLD_SIZE,
} from '../core/config.js';
import {
  BRIDGES,
  BUILDINGS,
  getBridgeDeckHeight,
  getTerrainHeight,
  isNearRoad,
  LIFEGUARD_TOWERS,
  LIGHTHOUSE,
  mulberry32,
  ROADS,
} from '../core/worldData.js';

// Build a single sculpted palm frond cluster geometry for lush tropical silhouettes
function createPalmCrownGeometry() {
  const positions = [];
  const uvs = [];
  const frondCount = 13;
  const segs = 5;

  for (let f = 0; f < frondCount; f++) {
    const yaw = (f / frondCount) * Math.PI * 2 + (f % 2) * 0.12;
    const cosY = Math.cos(yaw);
    const sinY = Math.sin(yaw);
    const layer = f % 3;
    const droop = layer === 0 ? 0.58 : layer === 1 ? 1.15 : 1.7;
    const len = layer === 0 ? 4.2 : layer === 1 ? 5.1 : 4.5;

    for (let s = 0; s < segs; s++) {
      const t0 = s / segs;
      const t1 = (s + 1) / segs;
      const r0 = t0 * len;
      const r1 = t1 * len;
      const y0 = Math.sin(t0 * Math.PI * 0.78) * (1.85 - droop * 0.45) - t0 * t0 * droop * 1.48;
      const y1 = Math.sin(t1 * Math.PI * 0.78) * (1.85 - droop * 0.45) - t1 * t1 * droop * 1.48;
      const w0 = 1.25;
      const w1 = 1.25;

      const toWorld = (rad, side, y) => [
        rad * cosY - side * sinY,
        y - Math.abs(side) * 0.16,
        rad * sinY + side * cosY,
      ];

      const p0L = toWorld(r0, -w0, y0);
      const p0R = toWorld(r0, w0, y0);
      const p1L = toWorld(r1, -w1, y1);
      const p1R = toWorld(r1, w1, y1);

      positions.push(...p0L, ...p0R, ...p1R, ...p0L, ...p1R, ...p1L);
      uvs.push(0, t0, 1, t0, 1, t1, 0, t0, 1, t1, 0, t1);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  return geo;
}

// Slightly curved tropical palm trunk
function createPalmTrunkGeometry() {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.45, 3.6, 0.1),
    new THREE.Vector3(0.95, 7.6, -0.15),
    new THREE.Vector3(1.15, 11.2, 0.05),
  ]);
  const geo = new THREE.TubeGeometry(curve, 8, 0.24, 6, false);
  // Taper top slightly
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const t = Math.max(0, Math.min(1, y / 11.2));
    const center = curve.getPoint(t);
    const scale = 1.28 - t * 0.58;
    pos.setX(i, center.x + (pos.getX(i) - center.x) * scale);
    pos.setZ(i, center.z + (pos.getZ(i) - center.z) * scale);
  }
  geo.computeVertexNormals();
  return geo;
}

function createRoadStripMesh(x, z, width, length, orient, matBase, matRepeatScale) {
  const geo = new THREE.PlaneGeometry(width, length);
  geo.rotateX(-Math.PI / 2);
  if (orient === 'EW') geo.rotateY(Math.PI / 2);
  // Clone repeat per strip only via UV scaling so ALL strips share ONE material/draw batch feel
  const uv = geo.attributes.uv;
  const repeatY = Math.max(1, length / matRepeatScale);
  for (let i = 0; i < uv.count; i++) {
    uv.setY(i, uv.getY(i) * repeatY);
  }
  const mesh = new THREE.Mesh(geo, matBase);
  mesh.position.set(x, ROAD_SURFACE_Y, z);
  mesh.receiveShadow = true;
  return mesh;
}

export class ChunkStreamer {
  constructor(scene, textures, initialRadius = 3, palmDensityScale = 0.85) {
    this.scene = scene;
    this.textures = textures;
    this.chunkRadius = initialRadius;
    this.palmDensityScale = palmDensityScale;
    this.activeChunks = new Map(); // key "cx,cz" -> { group, cx, cz }
    this.lastPlayerChunk = { cx: -999, cz: -999 };
    this.nightFactor = 0.35;
    this.wetness = 0.08;
    this.windSpeed = 1.0;
    this.time = 0;

    // Shared materials (huge draw call & VRAM savings for GTX 1650 4GB!)
    this.mats = {
      road: new THREE.MeshStandardMaterial({
        map: textures.roadMap,
        normalMap: textures.roadNormal,
        normalScale: new THREE.Vector2(0.10, 0.10),
        roughnessMap: textures.roadRoughness,
        roughness: 0.84,
        metalness: 0.06,
        envMapIntensity: 0.95,
      }),
      roadPlain: new THREE.MeshStandardMaterial({
        map: textures.roadPlain,
        normalMap: textures.roadNormal,
        normalScale: new THREE.Vector2(0.09, 0.09),
        roughnessMap: textures.roadRoughness,
        roughness: 0.84,
        metalness: 0.06,
        envMapIntensity: 0.95,
      }),
      sidewalk: new THREE.MeshStandardMaterial({
        map: textures.paverMap,
        normalMap: textures.paverNormal,
        normalScale: new THREE.Vector2(0.45, 0.45),
        color: 0xe6dfd2,
        roughness: 0.88,
        metalness: 0.02,
      }),
      concrete: new THREE.MeshStandardMaterial({
        map: textures.concreteMap,
        color: 0xd4cfc5,
        roughness: 0.85,
        metalness: 0.04,
      }),
      glassTower: new THREE.MeshStandardMaterial({
        map: textures.glassMap,
        normalMap: textures.glassNormal,
        normalScale: new THREE.Vector2(0.65, 0.65),
        emissiveMap: textures.glassEmissive,
        emissive: 0xffd59c,
        emissiveIntensity: 0.45,
        roughness: 0.14,
        metalness: 0.82,
        envMapIntensity: 1.75,
      }),
      artDeco: new THREE.MeshStandardMaterial({
        map: textures.decoMap,
        normalMap: textures.decoNormal,
        normalScale: new THREE.Vector2(0.7, 0.7),
        emissiveMap: textures.decoEmissive,
        emissive: 0xffc688,
        emissiveIntensity: 0.38,
        roughness: 0.56,
        metalness: 0.1,
      }),
      villaWall: new THREE.MeshStandardMaterial({
        color: 0xf6ece0,
        roughness: 0.78,
        metalness: 0.02,
      }),
      roofTerracotta: new THREE.MeshStandardMaterial({
        color: 0xc26242,
        roughness: 0.75,
        metalness: 0.05,
      }),
      warehouse: new THREE.MeshStandardMaterial({
        color: 0x8d959e,
        roughness: 0.68,
        metalness: 0.25,
      }),
      pool: new THREE.MeshStandardMaterial({
        color: 0x22d0de,
        emissive: 0x0a5666,
        emissiveIntensity: 0.25,
        roughness: 0.12,
        metalness: 0.2,
      }),
      palmBark: new THREE.MeshStandardMaterial({
        map: textures.palmBarkMap,
        roughness: 0.92,
      }),
      palmFrond: new THREE.MeshStandardMaterial({
        map: textures.palmFrondMap,
        alphaTest: 0.32,
        color: 0xd8f0c8,
        roughness: 0.62,
        side: THREE.DoubleSide,
      }),
      lampPole: new THREE.MeshStandardMaterial({
        color: 0x2d3540,
        metalness: 0.7,
        roughness: 0.35,
      }),
      lampBulb: new THREE.MeshStandardMaterial({
        color: 0xfff5db,
        emissive: 0xffd185,
        emissiveIntensity: 0.6,
      }),
      steelBridge: new THREE.MeshStandardMaterial({
        color: 0xe6e4de,
        roughness: 0.45,
        metalness: 0.38,
      }),
      cable: new THREE.MeshStandardMaterial({
        color: 0x5c6874,
        metalness: 0.72,
        roughness: 0.35,
      }),
      wood: new THREE.MeshStandardMaterial({
        map: textures.woodMap,
        roughness: 0.88,
      }),
      beacon: new THREE.MeshStandardMaterial({
        color: 0xff3b3b,
        emissive: 0xff2b2b,
        emissiveIntensity: 2.2,
      }),
      hlodGlass: new THREE.MeshStandardMaterial({
        color: 0x4f7894,
        roughness: 0.35,
        metalness: 0.6,
        emissiveMap: textures.glassEmissive,
        emissive: 0xffd292,
        emissiveIntensity: 0.35,
      }),
      hlodDeco: new THREE.MeshStandardMaterial({
        color: 0xe6cfbf,
        roughness: 0.7,
        emissiveMap: textures.decoEmissive,
        emissive: 0xffb885,
        emissiveIntensity: 0.28,
      }),
    };

    // Shared geometries
    this.palmTrunkGeo = createPalmTrunkGeometry();
    this.palmCrownGeo = createPalmCrownGeometry();
    this.unitBox = new THREE.BoxGeometry(1, 1, 1);

    // Pre-index buildings by 250m World Partition chunk!
    this.chunkBuildings = new Map();
    for (let i = 0; i < BUILDINGS.length; i++) {
      const b = BUILDINGS[i];
      const cx = this.worldToChunk(b.x);
      const cz = this.worldToChunk(b.z);
      const key = `${cx},${cz}`;
      if (!this.chunkBuildings.has(key)) this.chunkBuildings.set(key, []);
      this.chunkBuildings.get(key).push(b);
    }

    // Build persistent global layers (always visible across the 4x4km world!)
    this.buildGlobalTerrain();
    this.buildGlobalBridges();
    this.buildGlobalCoastalLandmarks();
    this.buildGlobalHLODSkyline();
    this.lighthouseBeam = null;

    // Pre-allocate swayable palm canopy refs across loaded chunks
    this.swayingCrowns = [];
  }

  worldToChunk(coord) {
    return Math.max(0, Math.min(CHUNKS_PER_AXIS - 1, Math.floor((coord + WORLD_HALF) / CHUNK_SIZE)));
  }

  buildGlobalTerrain() {
    const segs = 160;
    const geo = new THREE.PlaneGeometry(WORLD_SIZE, WORLD_SIZE, segs, segs);
    geo.rotateX(-Math.PI / 2);

    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const c = new THREE.Color();

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const h = getTerrainHeight(x, z);
      pos.setY(i, h);

      // Rich coastal terrain vertex coloring blending seamlessly with sand, ocean & city turf
      const isEastBeach = x > 612 && x < 980;
      if (h < -2.2) {
        c.setHex(0x164c62); // deep ocean floor
      } else if (h < 0.05) {
        c.setHex(0x9a8c6c); // underwater golden sandbar
      } else if (h < 0.65) {
        c.setHex(0xcab485); // damp shoreline sand
      } else if (isEastBeach || h < 1.95) {
        c.setHex(0xecd6a6); // bright golden tropical beach sand
      } else {
        // City / suburban grass vs beachfront boardwalk apron
        if (x > 590 && x <= 640) {
          c.setHex(0xdfd0ad); // dune / sand transition
        } else if (x > -1010 && x < -380 && Math.abs(z) < 760) {
          c.setHex(0x99958c); // dense downtown concrete plaza ground
        } else {
          // Subtle organic lawn variation
          const v = 0.92 + Math.sin(x * 0.025) * Math.cos(z * 0.025) * 0.08;
          c.setRGB(0.32 * v, 0.52 * v, 0.27 * v);
        }
      }
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }

    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();

    const mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.9,
      metalness: 0.02,
      map: this.textures.sandMap,
    });
    // Adjust map repeat gently so terrain grain reads cleanly without strong stripe artifacts
    mat.map = this.textures.concreteMap;
    this.terrainMesh = new THREE.Mesh(geo, mat);
    this.terrainMesh.receiveShadow = true;
    this.scene.add(this.terrainMesh);
  }

  buildGlobalBridges() {
    this.bridgeGroup = new THREE.Group();
    this.scene.add(this.bridgeGroup);

    const lampGlowMat = new THREE.SpriteMaterial({
      map: this.textures.glowMap,
      color: 0xffd592,
      transparent: true,
      opacity: 0.35,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    for (const b of BRIDGES) {
      const segs = 56;
      const len = b.xEnd - b.xStart;
      const halfW = b.width * 0.5;

      // Arched deck top geometry with exact UV along road length
      const deckPos = [];
      const deckUv = [];
      const deckIdx = [];
      const underPos = [];
      const railPos = [];

      for (let i = 0; i <= segs; i++) {
        const u = i / segs;
        const x = b.xStart + u * len;
        const y = getBridgeDeckHeight(b, x);

        deckPos.push(x, y + 0.02, b.z - halfW);
        deckPos.push(x, y + 0.02, b.z + halfW);
        deckUv.push(0, u * (len / 28));
        deckUv.push(1, u * (len / 28));

        // Underside concrete box girder
        underPos.push(x, y - 1.6, b.z - halfW - 1.4);
        underPos.push(x, y - 1.6, b.z + halfW + 1.4);

        if (i < segs) {
          const a = i * 2;
          deckIdx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
        }

        // Guardrail segments & concrete parapets
        if (i < segs) {
          const x2 = b.xStart + ((i + 1) / segs) * len;
          const y2 = getBridgeDeckHeight(b, x2);
          const midX = (x + x2) * 0.5;
          const midY = (y + y2) * 0.5;
          const dx = x2 - x;
          const dy = y2 - y;
          const segLen = Math.hypot(dx, dy) + 0.15;
          const ang = Math.atan2(dy, dx);

          // Structural concrete slab cleanly BELOW asphalt deck surface
          const slab = new THREE.Mesh(
            new THREE.BoxGeometry(segLen, 1.35, b.width + 2.6),
            this.mats.concrete
          );
          slab.position.set(midX, midY - 0.96, b.z);
          slab.rotation.z = ang;
          slab.receiveShadow = true;
          this.bridgeGroup.add(slab);

          for (const side of [-1, 1]) {
            const wall = new THREE.Mesh(
              new THREE.BoxGeometry(segLen, 1.15, 0.9),
              this.mats.steelBridge
            );
            wall.position.set(midX, midY + 0.52, b.z + side * (halfW + 0.3));
            wall.rotation.z = ang;
            wall.castShadow = true;
            this.bridgeGroup.add(wall);
          }

          // Bridge piers descending deep into bay floor
          if (i % 7 === 0 && i > 3 && i < segs - 3) {
            const pierH = Math.max(4, midY + 9);
            for (const side of [-1, 1]) {
              const pier = new THREE.Mesh(
                new THREE.BoxGeometry(3.8, pierH, 3.8),
                this.mats.concrete
              );
              pier.position.set(midX, midY - 1.3 - pierH * 0.5, b.z + side * (halfW * 0.65));
              this.bridgeGroup.add(pier);
            }
            const cap = new THREE.Mesh(
              new THREE.BoxGeometry(4.4, 2.2, b.width + 2.8),
              this.mats.concrete
            );
            cap.position.set(midX, midY - 2.0, b.z);
            this.bridgeGroup.add(cap);
          }

          // Modern highway lamp posts
          if (i % 4 === 0 && i > 1 && i < segs - 1) {
            for (const side of [-1, 1]) {
              const pole = new THREE.Mesh(
                new THREE.CylinderGeometry(0.11, 0.14, 7.2, 6),
                this.mats.lampPole
              );
              pole.position.set(midX, midY + 4.1, b.z + side * (halfW + 0.35));
              this.bridgeGroup.add(pole);

              const glow = new THREE.Sprite(lampGlowMat);
              glow.position.set(midX, midY + 7.6, b.z + side * (halfW - 0.6));
              glow.scale.set(5.5, 5.5, 1);
              this.bridgeGroup.add(glow);
            }
          }
        }
      }
      void underPos;
      void railPos;

      const deckGeo = new THREE.BufferGeometry();
      deckGeo.setAttribute('position', new THREE.Float32BufferAttribute(deckPos, 3));
      deckGeo.setAttribute('uv', new THREE.Float32BufferAttribute(deckUv, 2));
      deckGeo.setIndex(deckIdx);
      deckGeo.computeVertexNormals();
      const deckMesh = new THREE.Mesh(deckGeo, this.mats.road);
      deckMesh.receiveShadow = true;
      this.bridgeGroup.add(deckMesh);

      // Grand Iconic Twin Towers & Catenary Cables for the Central Vice Suspension Bridge!
      if (b.style === 'suspension') {
        const towerTopY = 78;
        const coralMat = new THREE.MeshStandardMaterial({
          color: 0xf4ece4,
          roughness: 0.4,
          metalness: 0.25,
        });
        const accentMat = new THREE.MeshStandardMaterial({
          color: 0x2ec8be,
          emissive: 0x16807b,
          emissiveIntensity: 0.45,
          roughness: 0.35,
        });

        for (const tx of b.towers) {
          const deckY = getBridgeDeckHeight(b, tx);
          const legZ = halfW + 1.5;
          for (const side of [-1, 1]) {
            const leg = new THREE.Mesh(
              new THREE.BoxGeometry(4.6, towerTopY + 8, 3.8),
              coralMat
            );
            leg.position.set(tx, towerTopY * 0.5 - 2, b.z + side * legZ);
            leg.castShadow = true;
            this.bridgeGroup.add(leg);

            // Aviation red beacon on tower pinnacle
            const spire = new THREE.Mesh(
              new THREE.CylinderGeometry(0.18, 0.45, 7, 8),
              this.mats.lampPole
            );
            spire.position.set(tx, towerTopY + 5.5, b.z + side * legZ);
            this.bridgeGroup.add(spire);
            const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.65, 8, 8), this.mats.beacon);
            beacon.position.set(tx, towerTopY + 9.2, b.z + side * legZ);
            this.bridgeGroup.add(beacon);
          }

          // Crossbeams framing the skyline view!
          for (const cy of [deckY + 14, 48, towerTopY - 4]) {
            const beam = new THREE.Mesh(
              new THREE.BoxGeometry(3.6, 4.2, legZ * 2 + 1.5),
              coralMat
            );
            beam.position.set(tx, cy, b.z);
            this.bridgeGroup.add(beam);

            const stripe = new THREE.Mesh(
              new THREE.BoxGeometry(3.9, 0.85, legZ * 2 + 1.8),
              accentMat
            );
            stripe.position.set(tx, cy, b.z);
            this.bridgeGroup.add(stripe);
          }
        }

        // Main sweeping suspension cables + vertical suspenders on both sides
        for (const side of [-1, 1]) {
          const cz = b.z + side * (halfW + 1.5);
          const pts = [];
          // Left span
          for (let i = 0; i <= 10; i++) {
            const t = i / 10;
            const x = THREE.MathUtils.lerp(b.xStart + 25, b.towers[0], t);
            const y = THREE.MathUtils.lerp(getBridgeDeckHeight(b, b.xStart + 25) + 1.8, towerTopY - 1, Math.pow(t, 1.55));
            pts.push(new THREE.Vector3(x, y, cz));
          }
          // Center catenary dip
          for (let i = 1; i <= 16; i++) {
            const t = i / 16;
            const x = THREE.MathUtils.lerp(b.towers[0], b.towers[1], t);
            const sag = Math.sin(t * Math.PI);
            const y = towerTopY - 1 - sag * (towerTopY - 22.5);
            pts.push(new THREE.Vector3(x, y, cz));
          }
          // Right span
          for (let i = 1; i <= 10; i++) {
            const t = i / 10;
            const x = THREE.MathUtils.lerp(b.towers[1], b.xEnd - 25, t);
            const y = THREE.MathUtils.lerp(towerTopY - 1, getBridgeDeckHeight(b, b.xEnd - 25) + 1.8, 1 - Math.pow(1 - t, 1.55));
            pts.push(new THREE.Vector3(x, y, cz));
          }

          const curve = new THREE.CatmullRomCurve3(pts);
          const cableGeo = new THREE.TubeGeometry(curve, 64, 0.42, 6, false);
          this.bridgeGroup.add(new THREE.Mesh(cableGeo, this.mats.cable));

          // Vertical suspender cables
          for (let sx = b.xStart + 52; sx <= b.xEnd - 52; sx += 22) {
            if (Math.abs(sx - b.towers[0]) < 8 || Math.abs(sx - b.towers[1]) < 8) continue;
            const deckY = getBridgeDeckHeight(b, sx);
            // Sample curve approximate height
            let cableY = towerTopY - 1;
            if (sx < b.towers[0]) {
              const t = (sx - (b.xStart + 25)) / (b.towers[0] - (b.xStart + 25));
              cableY = THREE.MathUtils.lerp(getBridgeDeckHeight(b, b.xStart + 25) + 1.8, towerTopY - 1, Math.pow(Math.max(0, t), 1.55));
            } else if (sx > b.towers[1]) {
              const t = (sx - b.towers[1]) / (b.xEnd - 25 - b.towers[1]);
              cableY = THREE.MathUtils.lerp(towerTopY - 1, getBridgeDeckHeight(b, b.xEnd - 25) + 1.8, 1 - Math.pow(1 - Math.min(1, t), 1.55));
            } else {
              const t = (sx - b.towers[0]) / (b.towers[1] - b.towers[0]);
              cableY = towerTopY - 1 - Math.sin(t * Math.PI) * (towerTopY - 22.5);
            }
            const h = cableY - deckY;
            if (h > 2.5) {
              const susp = new THREE.Mesh(
                new THREE.CylinderGeometry(0.11, 0.11, h, 4),
                this.mats.cable
              );
              susp.position.set(sx, deckY + h * 0.5, cz);
              this.bridgeGroup.add(susp);
            }
          }
        }
      }
    }
  }

  buildGlobalCoastalLandmarks() {
    this.landmarks = new THREE.Group();
    this.scene.add(this.landmarks);

    // 1) Long wooden beachfront boardwalk parallel to Ocean Drive
    const bwLen = 2740;
    const boardwalk = new THREE.Mesh(new THREE.BoxGeometry(10, 0.35, bwLen), this.mats.wood);
    boardwalk.position.set(618, LAND_HEIGHT + 0.16, 0);
    boardwalk.receiveShadow = true;
    this.landmarks.add(boardwalk);

    // 2) Colorful Miami-style Lifeguard Towers along South Beach
    const hutColors = [0xff6f7d, 0x3ad0c4, 0xffd166, 0x73c2fb, 0xff9f68];
    for (const lg of LIFEGUARD_TOWERS) {
      const y = getTerrainHeight(lg.x, lg.z);
      const grp = new THREE.Group();
      grp.position.set(lg.x, Math.max(0.6, y), lg.z);
      grp.rotation.y = -0.15;

      const legs = new THREE.Mesh(new THREE.BoxGeometry(3.6, 2.8, 3.6), this.mats.wood);
      legs.position.y = 1.4;
      grp.add(legs);

      const hutMat = new THREE.MeshStandardMaterial({
        color: hutColors[lg.idx % hutColors.length],
        roughness: 0.65,
      });
      const deck = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.32, 5.2), this.mats.wood);
      deck.position.y = 2.85;
      grp.add(deck);

      const cabin = new THREE.Mesh(new THREE.BoxGeometry(3.4, 2.7, 3.4), hutMat);
      cabin.position.y = 4.35;
      cabin.castShadow = true;
      grp.add(cabin);

      const roof = new THREE.Mesh(new THREE.ConeGeometry(3.4, 1.35, 4), this.mats.steelBridge);
      roof.position.y = 6.35;
      roof.rotation.y = Math.PI / 4;
      grp.add(roof);

      this.landmarks.add(grp);
    }

    // 3) South Point Lighthouse
    const lh = new THREE.Group();
    lh.position.set(LIGHTHOUSE.x, LIGHTHOUSE.yBase, LIGHTHOUSE.z);
    const tower = new THREE.Mesh(
      new THREE.CylinderGeometry(3.0, 5.2, LIGHTHOUSE.height, 16),
      new THREE.MeshStandardMaterial({ color: 0xf7f5f0, roughness: 0.65 })
    );
    tower.position.y = LIGHTHOUSE.height * 0.5;
    tower.castShadow = true;
    lh.add(tower);
    // Iconic coral-red stripes
    for (const sy of [9, 21, 31]) {
      const band = new THREE.Mesh(
        new THREE.CylinderGeometry(4.4 - sy * 0.04, 4.65 - sy * 0.04, 4.4, 16),
        new THREE.MeshStandardMaterial({ color: 0xe35444, roughness: 0.6 })
      );
      band.position.y = sy;
      lh.add(band);
    }
    const lantern = new THREE.Mesh(
      new THREE.CylinderGeometry(2.6, 2.6, 4.0, 12),
      new THREE.MeshStandardMaterial({
        color: 0xfff8d8,
        emissive: 0xffd570,
        emissiveIntensity: 2.2,
      })
    );
    lantern.position.y = LIGHTHOUSE.height + 2.0;
    lh.add(lantern);
    const cap = new THREE.Mesh(
      new THREE.ConeGeometry(3.4, 3.2, 12),
      new THREE.MeshStandardMaterial({ color: 0xe35444, roughness: 0.5 })
    );
    cap.position.y = LIGHTHOUSE.height + 5.4;
    lh.add(cap);
    this.landmarks.add(lh);

    // 4) Iconic Coastal Highway Overhead Welcome Arch on Vice Blvd
    const archMat = new THREE.MeshStandardMaterial({
      color: 0xf4ece2,
      roughness: 0.45,
      metalness: 0.25,
    });
    const signTex = (() => {
      const c = document.createElement('canvas');
      c.width = 512;
      c.height = 96;
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#0f6a70';
      ctx.fillRect(0, 0, 512, 96);
      ctx.strokeStyle = '#ff9860';
      ctx.lineWidth = 6;
      ctx.strokeRect(4, 4, 504, 88);
      ctx.fillStyle = '#fff8ee';
      ctx.font = 'bold 32px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('VICE COAST · OCEAN DR', 256, 58);
      const t = new THREE.CanvasTexture(c);
      t.colorSpace = THREE.SRGBColorSpace;
      return t;
    })();
    const gantry = new THREE.Group();
    gantry.position.set(580, LAND_HEIGHT, 230);
    for (const sx of [-12.5, 12.5]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.9, 10.5, 0.9), archMat);
      post.position.set(sx, 5.25, 0);
      gantry.add(post);
    }
    const bar = new THREE.Mesh(new THREE.BoxGeometry(26, 0.72, 0.85), archMat);
    bar.position.set(0, 10.6, 0);
    gantry.add(bar);
    const board = new THREE.Mesh(
      new THREE.BoxGeometry(16.2, 2.75, 0.4),
      new THREE.MeshStandardMaterial({
        map: signTex,
        emissiveMap: signTex,
        emissive: 0xffffff,
        emissiveIntensity: 0.52,
        roughness: 0.35,
      })
    );
    board.position.set(0, 8.85, 0);
    gantry.add(board);
    this.landmarks.add(gantry);

    // 5) Luxury Superyachts & Wooden Marina Piers floating in the Intracoastal Bay!
    this.yachts = [];
    const hullMat = new THREE.MeshPhysicalMaterial({
      color: 0xf6f8fa,
      roughness: 0.16,
      metalness: 0.1,
      clearcoat: 0.9,
    });
    const hullAccentMat = new THREE.MeshStandardMaterial({ color: 0x102a46, roughness: 0.25 });
    const glassYachtMat = new THREE.MeshPhysicalMaterial({
      color: 0x0a141f,
      roughness: 0.05,
      metalness: 0.45,
      clearcoat: 1.0,
    });
    const deckGlowMat = new THREE.MeshStandardMaterial({
      color: 0xfff0cc,
      emissive: 0xffc872,
      emissiveIntensity: 0.9,
    });

    // Two scenic wooden marina piers extending out from Bayfront Blvd & Ocean Beach
    const pierSpots = [
      { x: -305, z: -260, dir: 1 },
      { x: -305, z: 320, dir: 1 },
      { x: 305, z: 260, dir: -1 },
      { x: 305, z: -320, dir: -1 },
    ];
    for (const p of pierSpots) {
      const pier = new THREE.Mesh(new THREE.BoxGeometry(92, 0.7, 7.5), this.mats.wood);
      pier.position.set(p.x + p.dir * 38, 1.35, p.z);
      pier.receiveShadow = true;
      this.landmarks.add(pier);

      // Moor 3 luxury yachts along each pier!
      for (let i = 0; i < 3; i++) {
        const yGrp = new THREE.Group();
        const scale = 0.85 + (i % 2) * 0.35;
        const hull = new THREE.Mesh(new THREE.BoxGeometry(6.8, 2.2, 24), hullMat);
        hull.position.y = 0.8;
        yGrp.add(hull);
        const stripe = new THREE.Mesh(new THREE.BoxGeometry(7.0, 0.45, 22), hullAccentMat);
        stripe.position.y = 1.45;
        yGrp.add(stripe);
        // Sculpted bow wedge
        const bow = new THREE.Mesh(new THREE.ConeGeometry(4.8, 9.5, 4), hullMat);
        bow.rotation.x = -Math.PI / 2;
        bow.rotation.z = Math.PI / 4;
        bow.scale.set(1.0, 1.0, 0.32);
        bow.position.set(0, 1.05, -15.5);
        yGrp.add(bow);
        // Upper salon + dark glass wrap + flybridge deck
        const salon = new THREE.Mesh(new THREE.BoxGeometry(5.6, 2.4, 13.5), hullMat);
        salon.position.set(0, 3.0, 1.0);
        yGrp.add(salon);
        const winBand = new THREE.Mesh(new THREE.BoxGeometry(5.8, 1.05, 11.2), glassYachtMat);
        winBand.position.set(0, 3.1, 0.8);
        yGrp.add(winBand);
        const bridge = new THREE.Mesh(new THREE.BoxGeometry(4.6, 1.6, 7.2), hullMat);
        bridge.position.set(0, 4.9, 1.8);
        yGrp.add(bridge);
        const glow = new THREE.Mesh(new THREE.BoxGeometry(5.85, 0.25, 13.2), deckGlowMat);
        glow.position.set(0, 2.0, 1.0);
        yGrp.add(glow);

        const yx = p.x + p.dir * (18 + i * 28);
        const yz = p.z + (i % 2 === 0 ? -18 : 18);
        yGrp.position.set(yx, 0.15, yz);
        yGrp.rotation.y = p.dir === 1 ? -Math.PI / 2 + 0.1 : Math.PI / 2 - 0.1;
        yGrp.scale.setScalar(scale);
        this.landmarks.add(yGrp);
        this.yachts.push({ mesh: yGrp, phase: i * 1.9 + yx * 0.02 });
      }
    }

    // 6) Club Vice Neon Portal near Ocean Drive North
    const clubArch = new THREE.Group();
    clubArch.position.set(430, LAND_HEIGHT, -260);
    const clubMat = new THREE.MeshStandardMaterial({
      color: 0xff4b8c,
      emissive: 0xff2a7a,
      emissiveIntensity: 1.6,
    });
    const cyanMat = new THREE.MeshStandardMaterial({
      color: 0x26f5e4,
      emissive: 0x16d9c8,
      emissiveIntensity: 1.6,
    });
    for (const sx of [-13.5, 13.5]) {
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.8, 12, 0.8), clubMat);
      col.position.set(sx, 6, 0);
      clubArch.add(col);
    }
    const topNeon = new THREE.Mesh(new THREE.BoxGeometry(28, 0.8, 0.8), cyanMat);
    topNeon.position.set(0, 12, 0);
    clubArch.add(topNeon);
    this.landmarks.add(clubArch);
  }

  animateWaterProps(t) {
    if (!this.yachts) return;
    for (let i = 0; i < this.yachts.length; i++) {
      const y = this.yachts[i];
      y.mesh.position.y = 0.15 + Math.sin(t * 1.1 + y.phase) * 0.18;
      y.mesh.rotation.z = Math.sin(t * 0.85 + y.phase) * 0.024;
      y.mesh.rotation.x = Math.cos(t * 0.72 + y.phase) * 0.015;
    }
  }

  // Persistent low-draw-call HLOD skyline visible across the entire 4x4km bay!
  buildGlobalHLODSkyline() {
    this.hlodByChunk = new Map();
    this.hlodGroup = new THREE.Group();
    this.scene.add(this.hlodGroup);

    const glassTowers = BUILDINGS.filter((b) => b.type === 'skyscraper');
    const decoTowers = BUILDINGS.filter((b) => b.type === 'artdeco');
    const dummy = new THREE.Object3D();
    const col = new THREE.Color();

    const makeHLODBatch = (list, mat) => {
      if (list.length === 0) return null;
      const im = new THREE.InstancedMesh(this.unitBox, mat, list.length);
      im.frustumCulled = false;
      list.forEach((b, idx) => {
        dummy.position.set(b.x, b.yBase + b.h * 0.5, b.z);
        dummy.scale.set(b.w, b.h, b.d);
        dummy.rotation.set(0, 0, 0);
        dummy.updateMatrix();
        im.setMatrixAt(idx, dummy.matrix);
        col.setHex(b.color);
        im.setColorAt(idx, col);

        const ck = `${this.worldToChunk(b.x)},${this.worldToChunk(b.z)}`;
        if (!this.hlodByChunk.has(ck)) this.hlodByChunk.set(ck, []);
        this.hlodByChunk.get(ck).push({ im, idx, b });
      });
      im.instanceMatrix.needsUpdate = true;
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
      this.hlodGroup.add(im);
      return im;
    };

    makeHLODBatch(glassTowers, this.mats.hlodGlass);
    makeHLODBatch(decoTowers, this.mats.hlodDeco);
  }

  setHLODChunkVisible(key, visible) {
    const entries = this.hlodByChunk.get(key);
    if (!entries) return;
    const dummy = new THREE.Object3D();
    const touched = new Set();
    for (const e of entries) {
      if (visible) {
        dummy.position.set(e.b.x, e.b.yBase + e.b.h * 0.5, e.b.z);
        dummy.scale.set(e.b.w, e.b.h, e.b.d);
      } else {
        dummy.position.set(0, -500, 0);
        dummy.scale.set(0.001, 0.001, 0.001);
      }
      dummy.updateMatrix();
      e.im.setMatrixAt(e.idx, dummy.matrix);
      touched.add(e.im);
    }
    for (const im of touched) im.instanceMatrix.needsUpdate = true;
  }

  buildChunk(cx, cz) {
    const key = `${cx},${cz}`;
    const group = new THREE.Group();
    const xMin = cx * CHUNK_SIZE - WORLD_HALF;
    const xMax = xMin + CHUNK_SIZE;
    const zMin = cz * CHUNK_SIZE - WORLD_HALF;
    const zMax = zMin + CHUNK_SIZE;
    const rng = mulberry32(cx * 73856093 ^ cz * 19349663 ^ 91127);

    // 1) Stream road segments intersecting this chunk
    const lampTransforms = [];
    const palmTransforms = [];
    const umbrellaData = [];

    for (let i = 0; i < ROADS.length; i++) {
      const r = ROADS[i];
      if (r.orient === 'NS') {
        if (r.x + r.width < xMin || r.x - r.width > xMax) continue;
        const czMin = Math.max(r.zMin, zMin);
        const czMax = Math.min(r.zMax, zMax);
        if (czMax - czMin < 0.5) continue;
        const len = czMax - czMin;
        const midZ = (czMin + czMax) * 0.5;
        group.add(createRoadStripMesh(r.x, midZ, r.width, len, 'NS', this.mats.road, 24));

        // Sidewalks/curbs along both sides (clipped cleanly away from EW intersections!)
        for (const side of [-1, 1]) {
          const sx = r.x + side * (r.width * 0.5 + 3.1);
          const swMidCheck = (czMin + czMax) * 0.5;
          if (getTerrainHeight(sx, swMidCheck) >= LAND_HEIGHT - 0.15) {
            const subStep = 18;
            let segStart = null;
            for (let sz = czMin; sz <= czMax; sz += subStep) {
              const blocked = ROADS.some(
                (o) =>
                  o.orient === 'EW' &&
                  sz >= o.z - o.width * 0.5 - 2 &&
                  sz <= o.z + o.width * 0.5 + 2 &&
                  sx >= o.xMin - 4 &&
                  sx <= o.xMax + 4
              );
              if (!blocked && segStart === null) segStart = sz;
              if ((blocked || sz + subStep > czMax) && segStart !== null) {
                const segEnd = blocked ? sz : czMax;
                if (segEnd - segStart > 4) {
                  const sLen = segEnd - segStart;
                  const sw = new THREE.Mesh(this.unitBox, this.mats.sidewalk);
                  sw.scale.set(6.0, SIDEWALK_Y - LAND_HEIGHT + 0.06, sLen);
                  sw.position.set(sx, LAND_HEIGHT + (SIDEWALK_Y - LAND_HEIGHT) * 0.5, (segStart + segEnd) * 0.5);
                  sw.receiveShadow = true;
                  group.add(sw);
                }
                segStart = null;
              }
            }
          }
        }

        // Streetlamps & boulevard Royal Palms!
        const firstStep = Math.ceil(czMin / 42) * 42;
        for (let pz = firstStep; pz < czMax; pz += 42) {
          if (r.x === 580 || r.x === -430 || r.x === 430) {
            for (const side of [-1, 1]) {
              const lx = r.x + side * (r.width * 0.5 + 2.4);
              if (getTerrainHeight(lx, pz) >= LAND_HEIGHT - 0.15 && !isNearRoad(lx, pz, 0.2)) {
                lampTransforms.push({ x: lx, y: SIDEWALK_Y, z: pz, armDir: -side });
              }
            }
          }
          // Signature Vice City swaying boulevard palms
          const palmStep = r.x === 580 ? 28 : 42;
          if (Math.abs(pz % palmStep) < 16) {
            for (const side of [-1, 1]) {
              const px = r.x + side * (r.width * 0.5 + 4.9);
              if (getTerrainHeight(px, pz + 11) >= LAND_HEIGHT - 0.15 && !isNearRoad(px, pz + 11, 2.2)) {
                palmTransforms.push({
                  x: px,
                  y: LAND_HEIGHT,
                  z: pz + 11,
                  scale: 0.85 + rng() * 0.45,
                  rot: rng() * Math.PI * 2,
                });
              }
            }
          }
        }
      } else {
        if (r.z + r.width < zMin || r.z - r.width > zMax) continue;
        const cxMin = Math.max(r.xMin, xMin);
        const cxMax = Math.min(r.xMax, xMax);
        if (cxMax - cxMin < 0.5) continue;
        const len = cxMax - cxMin;
        const midX = (cxMin + cxMax) * 0.5;
        group.add(createRoadStripMesh(midX, r.z, r.width, len, 'EW', this.mats.road, 24));

        // Sidewalks clipped cleanly away from ALL NS road corridors (zero bars across Ocean Drive!)
        for (const side of [-1, 1]) {
          const sz = r.z + side * (r.width * 0.5 + 2.7);
          const subStep = 14;
          let segStart = null;
          for (let sx = cxMin; sx <= cxMax; sx += subStep) {
            const blocked = ROADS.some(
              (o) =>
                o.orient === 'NS' &&
                sx >= o.x - o.width * 0.5 - 2 &&
                sx <= o.x + o.width * 0.5 + 2 &&
                sz >= o.zMin - 4 &&
                sz <= o.zMax + 4
            );
            if (!blocked && segStart === null) segStart = sx;
            if ((blocked || sx + subStep > cxMax) && segStart !== null) {
              const segEnd = blocked ? sx : cxMax;
              if (segEnd - segStart > 4 && getTerrainHeight((segStart + segEnd) * 0.5, sz) >= LAND_HEIGHT - 0.15) {
                const sw = new THREE.Mesh(this.unitBox, this.mats.sidewalk);
                sw.scale.set(segEnd - segStart, SIDEWALK_Y - LAND_HEIGHT + 0.06, 5.2);
                sw.position.set((segStart + segEnd) * 0.5, LAND_HEIGHT + (SIDEWALK_Y - LAND_HEIGHT) * 0.5, sz);
                sw.receiveShadow = true;
                group.add(sw);
              }
              segStart = null;
            }
          }
        }
      }
    }

    // Plain dark asphalt intersection caps so yellow lines terminate cleanly!
    for (let i = 0; i < ROADS.length; i++) {
      const a = ROADS[i];
      if (a.orient !== 'NS') continue;
      if (a.x < xMin - 20 || a.x > xMax + 20) continue;
      for (let j = 0; j < ROADS.length; j++) {
        const b = ROADS[j];
        if (b.orient !== 'EW') continue;
        if (b.z < zMin - 20 || b.z > zMax + 20) continue;
        if (a.x >= b.xMin - 15 && a.x <= b.xMax + 15 && b.z >= a.zMin - 15 && b.z <= a.zMax + 15) {
          const cap = new THREE.Mesh(
            new THREE.PlaneGeometry(a.width + 0.8, b.width + 0.8),
            this.mats.roadPlain
          );
          cap.rotation.x = -Math.PI / 2;
          cap.position.set(a.x, ROAD_SURFACE_Y + 0.02, b.z);
          cap.receiveShadow = true;
          group.add(cap);
        }
      }
    }

    // 2) Full-detail Buildings inside this chunk
    const bList = this.chunkBuildings.get(key) || [];
    for (let i = 0; i < bList.length; i++) {
      this.addDetailedBuilding(group, bList[i]);
    }

    // 3) Extra tropical palms on beaches, yards, and parks
    const extraPalms = Math.floor(26 * this.palmDensityScale);
    for (let i = 0; i < extraPalms; i++) {
      const px = xMin + rng() * CHUNK_SIZE;
      const pz = zMin + rng() * CHUNK_SIZE;
      const h = getTerrainHeight(px, pz);
      if (h < 1.2) continue;
      if (isNearRoad(px, pz, 4.5)) continue;
      // Avoid spawning inside buildings
      let blocked = false;
      for (let k = 0; k < bList.length; k++) {
        const b = bList[k];
        if (Math.abs(px - b.x) < b.w * 0.5 + 4 && Math.abs(pz - b.z) < b.d * 0.5 + 4) {
          blocked = true;
          break;
        }
      }
      if (blocked) continue;
      // Slightly sparser on open downtown concrete blocks, lush on beach & suburbs!
      const isBeachEdge = px > 624 && px < 720;
      const isSuburb = px < -1000;
      if (!isBeachEdge && !isSuburb && rng() > 0.35) continue;

      palmTransforms.push({
        x: px,
        y: h - 0.15,
        z: pz,
        scale: isBeachEdge ? 0.78 + rng() * 0.45 : 0.75 + rng() * 0.55,
        rot: rng() * Math.PI * 2,
      });
    }

    // 4) Colorful Beach Umbrellas on Ocean Beach sand!
    if (xMax > 660 && xMin < 820 && Math.abs((zMin + zMax) * 0.5) < 1380) {
      for (let i = 0; i < 14; i++) {
        const ux = 675 + rng() * 110;
        const uz = zMin + rng() * CHUNK_SIZE;
        const h = getTerrainHeight(ux, uz);
        if (h > 0.65 && h < 2.15) {
          umbrellaData.push({ x: ux, y: h, z: uz, colorIdx: i % 4 });
        }
      }
    }

    // Commit Instanced Palm Trees (just 2 draw calls per chunk for dozens of trees!)
    if (palmTransforms.length > 0) {
      const trunks = new THREE.InstancedMesh(this.palmTrunkGeo, this.mats.palmBark, palmTransforms.length);
      const crowns = new THREE.InstancedMesh(this.palmCrownGeo, this.mats.palmFrond, palmTransforms.length);
      trunks.castShadow = true;
      crowns.castShadow = true;
      const d = new THREE.Object3D();
      const leafCol = new THREE.Color();
      palmTransforms.forEach((p, idx) => {
        d.position.set(p.x, p.y, p.z);
        d.rotation.set(0, p.rot, 0);
        d.scale.set(p.scale, p.scale, p.scale);
        d.updateMatrix();
        trunks.setMatrixAt(idx, d.matrix);

        // Crown sits at tip of curved trunk (1.15, 11.2, 0.05) rotated by p.rot
        const cosR = Math.cos(p.rot);
        const sinR = Math.sin(p.rot);
        const lx = 1.15 * p.scale;
        const lz = 0.05 * p.scale;
        d.position.set(
          p.x + lx * cosR + lz * sinR,
          p.y + 11.0 * p.scale,
          p.z - lx * sinR + lz * cosR
        );
        d.updateMatrix();
        crowns.setMatrixAt(idx, d.matrix);

        leafCol.setHSL(0.28 + (idx % 5) * 0.015, 0.42, 0.36 + (idx % 3) * 0.04);
        crowns.setColorAt(idx, leafCol);
      });
      trunks.instanceMatrix.needsUpdate = true;
      crowns.instanceMatrix.needsUpdate = true;
      if (crowns.instanceColor) crowns.instanceColor.needsUpdate = true;
      group.add(trunks);
      group.add(crowns);
    }

    // Commit Instanced Streetlamps (slender poles + overhang arms + warm LED fixtures!)
    if (lampTransforms.length > 0) {
      const poleGeo = new THREE.CylinderGeometry(0.08, 0.13, 8.2, 6);
      const armGeo = new THREE.BoxGeometry(2.3, 0.14, 0.16);
      const headGeo = new THREE.BoxGeometry(0.82, 0.18, 0.38);
      const poles = new THREE.InstancedMesh(poleGeo, this.mats.lampPole, lampTransforms.length);
      const arms = new THREE.InstancedMesh(armGeo, this.mats.lampPole, lampTransforms.length);
      const bulbs = new THREE.InstancedMesh(headGeo, this.mats.lampBulb, lampTransforms.length);
      const d = new THREE.Object3D();
      lampTransforms.forEach((l, idx) => {
        const dir = l.armDir || 1;
        d.position.set(l.x, l.y + 4.1, l.z);
        d.rotation.set(0, 0, 0);
        d.scale.set(1, 1, 1);
        d.updateMatrix();
        poles.setMatrixAt(idx, d.matrix);

        d.position.set(l.x + dir * 1.1, l.y + 8.1, l.z);
        d.rotation.set(0, 0, dir * 0.08);
        d.updateMatrix();
        arms.setMatrixAt(idx, d.matrix);

        d.position.set(l.x + dir * 2.1, l.y + 8.12, l.z);
        d.rotation.set(0, 0, 0);
        d.updateMatrix();
        bulbs.setMatrixAt(idx, d.matrix);
      });
      poles.instanceMatrix.needsUpdate = true;
      arms.instanceMatrix.needsUpdate = true;
      bulbs.instanceMatrix.needsUpdate = true;
      group.add(poles);
      group.add(arms);
      group.add(bulbs);
    }

    // Beach Umbrellas
    const umbColors = [0xff6b5a, 0x20d2c4, 0xffd166, 0xfaf7f0];
    for (const u of umbrellaData) {
      const pole = new THREE.Mesh(
        new THREE.CylinderGeometry(0.06, 0.06, 2.3, 5),
        this.mats.lampPole
      );
      pole.position.set(u.x, u.y + 1.1, u.z);
      group.add(pole);
      const canopy = new THREE.Mesh(
        new THREE.ConeGeometry(2.15, 0.65, 8),
        this.getCachedMaterial('umb', umbColors[u.colorIdx], () =>
          new THREE.MeshStandardMaterial({ color: umbColors[u.colorIdx], roughness: 0.75 })
        )
      );
      canopy.position.set(u.x, u.y + 2.25, u.z);
      canopy.castShadow = true;
      group.add(canopy);
    }

    this.scene.add(group);
    this.activeChunks.set(key, { group, cx, cz });
    this.setHLODChunkVisible(key, false);
  }

  getCachedMaterial(prefix, key, factory) {
    if (!this.matCache) this.matCache = new Map();
    const fullKey = `${prefix}:${key}`;
    let m = this.matCache.get(fullKey);
    if (!m) {
      m = factory();
      this.matCache.set(fullKey, m);
    }
    return m;
  }

  addDetailedBuilding(group, b) {
    const nightI = this.nightFactor;
    if (b.type === 'skyscraper') {
      const mat = this.getCachedMaterial('glass', b.color, () => {
        const m = this.mats.glassTower.clone();
        m.color.setHex(b.color);
        return m;
      });
      mat.emissiveIntensity = 0.2 + nightI * 1.1;

      const podiumH = Math.min(12, b.h * 0.14);
      const podium = new THREE.Mesh(this.unitBox, this.mats.concrete);
      podium.scale.set(b.w, podiumH, b.d);
      podium.position.set(b.x, b.yBase + podiumH * 0.5, b.z);
      podium.receiveShadow = true;
      group.add(podium);

      const mainH = b.h - podiumH;
      const shaft = new THREE.Mesh(this.unitBox, mat);
      shaft.scale.set(b.w * 0.88, mainH, b.d * 0.88);
      shaft.position.set(b.x, b.yBase + podiumH + mainH * 0.5, b.z);
      shaft.castShadow = true;
      shaft.receiveShadow = true;
      group.add(shaft);

      if (b.tierCount >= 2) {
        const crownH = 10 + b.seed * 12;
        const crown = new THREE.Mesh(this.unitBox, mat);
        crown.scale.set(b.w * 0.62, crownH, b.d * 0.62);
        crown.position.set(b.x, b.yBase + b.h + crownH * 0.5, b.z);
        group.add(crown);

        const neonMat = this.getCachedMaterial('neon', b.neonColor, () =>
          new THREE.MeshStandardMaterial({
            color: b.neonColor,
            emissive: b.neonColor,
            emissiveIntensity: 0.7 + nightI * 2.0,
          })
        );
        const neonRing = new THREE.Mesh(this.unitBox, neonMat);
        neonRing.scale.set(b.w * 0.64, 0.75, b.d * 0.64);
        neonRing.position.set(b.x, b.yBase + b.h + crownH - 0.5, b.z);
        group.add(neonRing);

        if (b.hasSpire) {
          const spire = new THREE.Mesh(
            new THREE.CylinderGeometry(0.18, 0.85, 22, 6),
            this.mats.steelBridge
          );
          spire.position.set(b.x, b.yBase + b.h + crownH + 11, b.z);
          group.add(spire);
          const tip = new THREE.Mesh(new THREE.SphereGeometry(0.55, 6, 6), this.mats.beacon);
          tip.position.set(b.x, b.yBase + b.h + crownH + 22.3, b.z);
          group.add(tip);
        }
      }
      if (b.hasHelipad && b.tierCount < 3) {
        const pad = new THREE.Mesh(
          new THREE.CylinderGeometry(6.5, 6.5, 0.4, 16),
          this.mats.lampPole
        );
        pad.position.set(b.x, b.yBase + b.h + 0.2, b.z);
        group.add(pad);
      }
    } else if (b.type === 'artdeco') {
      const mat = this.getCachedMaterial('deco', b.color, () => {
        const m = this.mats.artDeco.clone();
        m.color.setHex(b.color);
        return m;
      });
      mat.emissiveIntensity = 0.16 + nightI * 0.95;

      const body = new THREE.Mesh(this.unitBox, mat);
      body.scale.set(b.w, b.h, b.d);
      body.position.set(b.x, b.yBase + b.h * 0.5, b.z);
      body.castShadow = true;
      body.receiveShadow = true;
      group.add(body);

      const parapet = new THREE.Mesh(this.unitBox, this.mats.steelBridge);
      parapet.scale.set(b.w + 1.0, 1.5, b.d + 1.0);
      parapet.position.set(b.x, b.yBase + b.h + 0.7, b.z);
      group.add(parapet);

      const neonMat = this.getCachedMaterial('neon', b.neonColor, () =>
        new THREE.MeshStandardMaterial({
          color: b.neonColor,
          emissive: b.neonColor,
          emissiveIntensity: 0.7 + nightI * 2.2,
        })
      );
      const neon = new THREE.Mesh(this.unitBox, neonMat);
      neon.scale.set(b.w + 1.4, 0.48, b.d + 1.4);
      neon.position.set(b.x, b.yBase + b.h - 0.1, b.z);
      group.add(neon);

      // Vertical central Art-Deco fin facing Ocean Drive
      const fin = new THREE.Mesh(this.unitBox, this.mats.steelBridge);
      fin.scale.set(3.2, b.h + 4.8, b.d * 0.24);
      fin.position.set(b.x + b.w * 0.45, b.yBase + (b.h + 4.8) * 0.5, b.z);
      group.add(fin);

      // Crisp properly proportioned lobby entrance canopy on east road face!
      const awningMat = this.getCachedMaterial('awn', b.neonColor, () =>
        new THREE.MeshStandardMaterial({ color: b.neonColor, roughness: 0.65 })
      );
      const awning = new THREE.Mesh(this.unitBox, awningMat);
      awning.scale.set(3.6, 0.38, Math.min(26, b.d * 0.48));
      awning.position.set(b.x + b.w * 0.5 + 1.6, b.yBase + 4.2, b.z);
      group.add(awning);
    } else if (b.type === 'villa') {
      const wallMat = this.getCachedMaterial('villa', b.color, () => {
        const m = this.mats.villaWall.clone();
        m.color.setHex(b.color);
        return m;
      });
      const body = new THREE.Mesh(this.unitBox, wallMat);
      body.scale.set(b.w, b.h, b.d);
      body.position.set(b.x, b.yBase + b.h * 0.5, b.z);
      body.castShadow = true;
      body.receiveShadow = true;
      group.add(body);

      const roof = new THREE.Mesh(
        new THREE.ConeGeometry(Math.max(b.w, b.d) * 0.72, 3.8, 4),
        this.mats.roofTerracotta
      );
      roof.position.set(b.x, b.yBase + b.h + 1.85, b.z);
      roof.rotation.y = Math.PI / 4;
      roof.scale.set(b.w / Math.max(b.w, b.d), 1, b.d / Math.max(b.w, b.d));
      group.add(roof);

      if (b.hasPool) {
        const pool = new THREE.Mesh(this.unitBox, this.mats.pool);
        pool.scale.set(9, 0.16, 5.5);
        pool.position.set(b.x + b.w * 0.5 + 5.2, b.yBase + 0.08, b.z);
        group.add(pool);
      }
    } else {
      const body = new THREE.Mesh(this.unitBox, this.mats.warehouse);
      body.scale.set(b.w, b.h, b.d);
      body.position.set(b.x, b.yBase + b.h * 0.5, b.z);
      body.castShadow = true;
      body.receiveShadow = true;
      group.add(body);
    }
  }

  disposeGroup(group) {
    group.traverse((obj) => {
      if (
        obj.isMesh &&
        obj.geometry &&
        obj.geometry !== this.palmTrunkGeo &&
        obj.geometry !== this.palmCrownGeo &&
        obj.geometry !== this.unitBox &&
        !obj.isInstancedMesh
      ) {
        obj.geometry.dispose();
      }
    });
  }

  setStreamingConfig(radius, palmDensityScale) {
    const needRebuild = palmDensityScale !== this.palmDensityScale;
    this.chunkRadius = radius;
    this.palmDensityScale = palmDensityScale;
    if (needRebuild) {
      for (const [key, entry] of this.activeChunks.entries()) {
        this.scene.remove(entry.group);
        this.disposeGroup(entry.group);
        this.setHLODChunkVisible(key, true);
      }
      this.activeChunks.clear();
      this.lastPlayerChunk = { cx: -999, cz: -999 };
    }
  }

  syncAtmosphere(nightFactor, wetness, windSpeed) {
    this.nightFactor = nightFactor;
    this.wetness = wetness;
    this.windSpeed = windSpeed;

    // Wet tropical rain makes asphalt visibly glossy & reflective!
    const roadRough = THREE.MathUtils.lerp(0.84, 0.24, wetness);
    const roadMetal = THREE.MathUtils.lerp(0.06, 0.32, wetness);
    this.mats.road.roughness = roadRough;
    this.mats.road.metalness = roadMetal;
    this.mats.roadPlain.roughness = roadRough;
    this.mats.roadPlain.metalness = roadMetal;
    this.mats.sidewalk.roughness = THREE.MathUtils.lerp(0.88, 0.42, wetness);

    this.mats.glassTower.emissiveIntensity = 0.2 + nightFactor * 1.1;
    this.mats.artDeco.emissiveIntensity = 0.16 + nightFactor * 0.95;
    this.mats.hlodGlass.emissiveIntensity = 0.2 + nightFactor * 1.05;
    this.mats.hlodDeco.emissiveIntensity = 0.16 + nightFactor * 0.9;
    this.mats.lampBulb.emissiveIntensity = 0.35 + nightFactor * 2.8;

    if (this.matCache) {
      for (const [k, m] of this.matCache.entries()) {
        if (k.startsWith('glass:')) m.emissiveIntensity = 0.18 + nightFactor * 1.25;
        else if (k.startsWith('deco:')) m.emissiveIntensity = 0.12 + nightFactor * 0.95;
        else if (k.startsWith('neon:')) m.emissiveIntensity = 0.55 + nightFactor * 2.4;
      }
    }
  }

  update(playerX, playerZ, forceAll = false) {
    const cx = this.worldToChunk(playerX);
    const cz = this.worldToChunk(playerZ);
    if (!forceAll && cx === this.lastPlayerChunk.cx && cz === this.lastPlayerChunk.cz) {
      return;
    }
    this.lastPlayerChunk = { cx, cz };

    const r = this.chunkRadius;
    const needed = new Set();
    for (let dx = -r; dx <= r; dx++) {
      for (let dz = -r; dz <= r; dz++) {
        const ncx = cx + dx;
        const ncz = cz + dz;
        if (ncx < 0 || ncx >= CHUNKS_PER_AXIS || ncz < 0 || ncz >= CHUNKS_PER_AXIS) continue;
        const key = `${ncx},${ncz}`;
        needed.add(key);
        if (!this.activeChunks.has(key)) {
          this.buildChunk(ncx, ncz);
        }
      }
    }

    // Stream out distant chunks & re-enable their HLOD skyline proxy!
    for (const [key, entry] of this.activeChunks.entries()) {
      if (!needed.has(key)) {
        this.scene.remove(entry.group);
        this.disposeGroup(entry.group);
        this.activeChunks.delete(key);
        this.setHLODChunkVisible(key, true);
      }
    }
  }

  getActiveChunkCount() {
    return this.activeChunks.size;
  }
}
