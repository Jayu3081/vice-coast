import * as THREE from 'three';

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function configureRepeat(tex, rx = 1, ry = 1, isColor = true, anisotropy = 4) {
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(rx, ry);
  tex.anisotropy = anisotropy;
  if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function applyTextureAnisotropy(textures, anisotropy, maxSupported = 16) {
  const val = Math.max(1, Math.min(anisotropy, maxSupported));
  for (const tex of Object.values(textures)) {
    if (tex && tex.isTexture) {
      tex.anisotropy = val;
      tex.needsUpdate = true;
    }
  }
}

// Convert a grayscale height canvas into a true tangent-space normalMap!
function heightCanvasToNormalTexture(heightCanvas, strength = 2.0, anisotropy = 4) {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const hctx = heightCanvas.getContext('2d');
  const src = hctx.getImageData(0, 0, w, h).data;
  const outCanvas = makeCanvas(w, h);
  const octx = outCanvas.getContext('2d');
  const out = octx.createImageData(w, h);
  const dst = out.data;

  const sample = (x, y) => {
    const wx = ((x % w) + w) % w;
    const wy = ((y % h) + h) % h;
    return src[(wy * w + wx) * 4] / 255;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dx = (sample(x + 1, y) - sample(x - 1, y)) * strength;
      const dy = (sample(x, y + 1) - sample(x, y - 1)) * strength;
      const dz = 1.0;
      const invLen = 1 / Math.sqrt(dx * dx + dy * dy + dz * dz);
      const idx = (y * w + x) * 4;
      dst[idx] = Math.floor((-dx * invLen * 0.5 + 0.5) * 255);
      dst[idx + 1] = Math.floor((-dy * invLen * 0.5 + 0.5) * 255);
      dst[idx + 2] = Math.floor((dz * invLen * 0.5 + 0.5) * 255);
      dst[idx + 3] = 255;
    }
  }
  octx.putImageData(out, 0, 0);
  return configureRepeat(new THREE.CanvasTexture(outCanvas), 1, 1, false, anisotropy);
}

export function createProceduralTextures(anisotropy = 4) {
  // 1) High-detail Asphalt + Mineral Grain Normal Map + Puddle Roughness Map
  const roadSize = 512;
  const asphaltCanvas = makeCanvas(roadSize, roadSize);
  const asphaltHeight = makeCanvas(256, 256);
  const actx = asphaltCanvas.getContext('2d');
  const ahctx = asphaltHeight.getContext('2d');

  actx.fillStyle = '#282b31';
  actx.fillRect(0, 0, roadSize, roadSize);
  ahctx.fillStyle = '#808080';
  ahctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 24000; i++) {
    const x = Math.random() * roadSize;
    const y = Math.random() * roadSize;
    const v = 34 + Math.floor(Math.random() * 26);
    actx.fillStyle = `rgb(${v},${v + 1},${v + 3})`;
    actx.fillRect(x, y, 1.4, 1.4);
    if (i < 16000) {
      const hv = 118 + Math.floor(Math.random() * 20);
      ahctx.fillStyle = `rgb(${hv},${hv},${hv})`;
      ahctx.fillRect(Math.random() * 256, Math.random() * 256, 1, 1);
    }
  }
  // Tire polish tracks + subtle asphalt tar seams
  actx.fillStyle = 'rgba(14,16,20,0.22)';
  for (const tx of [86, 188, 280, 382]) actx.fillRect(tx, 0, 44, roadSize);
  actx.fillStyle = 'rgba(14,15,18,0.34)';
  actx.fillRect(0, 178, roadSize, 2);
  actx.fillRect(0, 412, roadSize, 2);
  // Crisp outer white lines + double amber center median + dashed lane dividers
  actx.fillStyle = 'rgba(238,240,236,0.92)';
  actx.fillRect(14, 0, 8, roadSize);
  actx.fillRect(490, 0, 8, roadSize);
  actx.fillStyle = 'rgba(244,188,60,0.94)';
  actx.fillRect(246, 0, 7, roadSize);
  actx.fillRect(259, 0, 7, roadSize);
  actx.fillStyle = 'rgba(240,242,244,0.88)';
  for (let y = 20; y < roadSize; y += 96) {
    actx.fillRect(131, y, 5.5, 48);
    actx.fillRect(375, y, 5.5, 48);
  }
  const roadMap = configureRepeat(new THREE.CanvasTexture(asphaltCanvas), 1, 1, true, anisotropy);
  const roadNormal = heightCanvasToNormalTexture(asphaltHeight, 0.48, anisotropy);

  // Asphalt roughness map with subtle tire sheen & soft puddle variation
  const roughCanvas = makeCanvas(256, 256);
  const rctx = roughCanvas.getContext('2d');
  rctx.fillStyle = '#dcdcdc';
  rctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 6500; i++) {
    const v = 202 + Math.floor(Math.random() * 26);
    rctx.fillStyle = `rgb(${v},${v},${v})`;
    rctx.fillRect(Math.random() * 256, Math.random() * 256, 1.5, 1.5);
  }
  for (const tx of [42, 94, 140, 190]) {
    rctx.fillStyle = 'rgba(170,170,170,0.38)';
    rctx.fillRect(tx, 0, 22, 256);
  }
  // Soft organic puddle basins revealed smoothly in rain/storm
  for (let p = 0; p < 5; p++) {
    const px = 32 + Math.random() * 192;
    const py = 32 + Math.random() * 192;
    const pr = 22 + Math.random() * 26;
    const g = rctx.createRadialGradient(px, py, 4, px, py, pr);
    g.addColorStop(0, 'rgba(95,95,95,0.42)');
    g.addColorStop(1, 'rgba(215,215,215,0.0)');
    rctx.fillStyle = g;
    rctx.fillRect(px - pr, py - pr, pr * 2, pr * 2);
  }
  const roadRoughness = configureRepeat(new THREE.CanvasTexture(roughCanvas), 1, 1, false, anisotropy);

  // Plain asphalt (for intersections) + Crosswalk Zebra Stripe texture!
  const interCanvas = makeCanvas(256, 256);
  const ictx = interCanvas.getContext('2d');
  ictx.fillStyle = '#282b31';
  ictx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 8000; i++) {
    const v = 30 + Math.floor(Math.random() * 38);
    ictx.fillStyle = `rgb(${v},${v + 1},${v + 4})`;
    ictx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }
  // Subtle crisp zebra crosswalk borders along all 4 edges!
  ictx.fillStyle = 'rgba(232,235,236,0.75)';
  for (let s = 18; s < 238; s += 20) {
    ictx.fillRect(s, 6, 10, 18);
    ictx.fillRect(s, 232, 10, 18);
    ictx.fillRect(6, s, 18, 10);
    ictx.fillRect(232, s, 18, 10);
  }
  const roadPlain = configureRepeat(new THREE.CanvasTexture(interCanvas), 1, 1, true, anisotropy);

  // 2) Tropical Golden Sand with wind-rippled Normal Map
  const sandCanvas = makeCanvas(512, 512);
  const sandHeight = makeCanvas(256, 256);
  const sctx = sandCanvas.getContext('2d');
  const shctx = sandHeight.getContext('2d');
  sctx.fillStyle = '#e7cf9e';
  sctx.fillRect(0, 0, 512, 512);
  shctx.fillStyle = '#808080';
  shctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 512; y += 6) {
    const a = 0.04 + 0.04 * Math.sin(y * 0.28);
    sctx.fillStyle = `rgba(176,142,88,${a})`;
    sctx.fillRect(0, y, 512, 3);
    if (y < 256) {
      const hv = Math.floor(128 + Math.sin(y * 0.24) * 32);
      shctx.fillStyle = `rgb(${hv},${hv},${hv})`;
      shctx.fillRect(0, y, 256, 3);
    }
  }
  for (let i = 0; i < 16000; i++) {
    sctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,244,218,0.24)' : 'rgba(176,142,88,0.2)';
    sctx.fillRect(Math.random() * 512, Math.random() * 512, 1.5, 1.5);
  }
  const sandMap = configureRepeat(new THREE.CanvasTexture(sandCanvas), 28, 28, true, anisotropy);
  const sandNormal = heightCanvasToNormalTexture(sandHeight, 1.3, anisotropy);
  sandNormal.repeat.set(28, 28);

  // 3) Sidewalk / Coastal Limestone Pavers + Normal Map
  const paverCanvas = makeCanvas(256, 256);
  const paverHeight = makeCanvas(256, 256);
  const pctx = paverCanvas.getContext('2d');
  const phctx = paverHeight.getContext('2d');
  pctx.fillStyle = '#dbd5c9';
  pctx.fillRect(0, 0, 256, 256);
  phctx.fillStyle = '#c8c8c8';
  phctx.fillRect(0, 0, 256, 256);
  pctx.strokeStyle = 'rgba(105,98,86,0.44)';
  phctx.strokeStyle = '#303030';
  pctx.lineWidth = 2;
  phctx.lineWidth = 3;
  for (let y = 0; y <= 256; y += 32) {
    pctx.beginPath(); pctx.moveTo(0, y); pctx.lineTo(256, y); pctx.stroke();
    phctx.beginPath(); phctx.moveTo(0, y); phctx.lineTo(256, y); phctx.stroke();
    const off = (y / 32) % 2 === 0 ? 0 : 16;
    for (let x = off; x <= 256; x += 32) {
      pctx.beginPath(); pctx.moveTo(x, y); pctx.lineTo(x, y + 32); pctx.stroke();
      phctx.beginPath(); phctx.moveTo(x, y); phctx.lineTo(x, y + 32); phctx.stroke();
    }
  }
  const paverMap = configureRepeat(new THREE.CanvasTexture(paverCanvas), 8, 8, true, anisotropy);
  const paverNormal = heightCanvasToNormalTexture(paverHeight, 1.8, anisotropy);
  paverNormal.repeat.set(8, 8);

  // 4) Skyscraper Glass Curtain Wall + Mullion Normal Map + Night Emissive Map
  const glassCanvas = makeCanvas(512, 512);
  const glassEmissiveCanvas = makeCanvas(512, 512);
  const glassHeight = makeCanvas(256, 256);
  const gctx = glassCanvas.getContext('2d');
  const gectx = glassEmissiveCanvas.getContext('2d');
  const ghctx = glassHeight.getContext('2d');
  gctx.fillStyle = '#88acc0';
  gctx.fillRect(0, 0, 512, 512);
  gectx.fillStyle = '#000000';
  gectx.fillRect(0, 0, 512, 512);
  ghctx.fillStyle = '#e0e0e0'; // raised mullions
  ghctx.fillRect(0, 0, 256, 256);

  const cols = 24;
  const rows = 36;
  const cw = 512 / cols;
  const rh = 512 / rows;
  for (let r = 0; r < rows; r++) {
    const isMech = r === 12 || r === 24 || r === 35;
    for (let c = 0; c < cols; c++) {
      const shade = 0.64 + Math.random() * 0.36;
      if (isMech) {
        gctx.fillStyle = 'rgba(28,36,46,0.96)';
      } else {
        const b = Math.floor(204 * shade);
        gctx.fillStyle = `rgb(${Math.floor(b * 0.65)},${Math.floor(b * 0.84)},${b})`;
      }
      gctx.fillRect(c * cw + 1.5, r * rh + 1.8, cw - 3, rh - 3);
      // Recessed glass in normal map
      ghctx.fillStyle = isMech ? '#404040' : '#707070';
      ghctx.fillRect((c * cw + 1.5) * 0.5, (r * rh + 1.8) * 0.5, (cw - 3) * 0.5, (rh - 3) * 0.5);

      if (!isMech && Math.random() < (r % 3 === 0 ? 0.44 : 0.24)) {
        const warm = Math.random() < 0.72;
        const alpha = 0.52 + Math.random() * 0.46;
        gectx.fillStyle = warm
          ? `rgba(255, 228, 174, ${alpha})`
          : `rgba(170, 226, 255, ${alpha})`;
        gectx.fillRect(c * cw + 2, r * rh + 2.2, cw - 4, rh - 3.8);
      }
    }
    gctx.fillStyle = 'rgba(218,230,238,0.92)';
    gctx.fillRect(0, r * rh, 512, 1.8);
  }
  const glassMap = configureRepeat(new THREE.CanvasTexture(glassCanvas), 1, 1, true, anisotropy);
  const glassEmissive = configureRepeat(new THREE.CanvasTexture(glassEmissiveCanvas), 1, 1, true, anisotropy);
  const glassNormal = heightCanvasToNormalTexture(glassHeight, 2.2, anisotropy);

  // 5) Art-Deco Hotel Stucco + Recessed Balcony Normal Map + Night Emissive
  const decoCanvas = makeCanvas(512, 512);
  const decoEmCanvas = makeCanvas(512, 512);
  const decoHeight = makeCanvas(256, 256);
  const dctx = decoCanvas.getContext('2d');
  const dectx = decoEmCanvas.getContext('2d');
  const dhctx = decoHeight.getContext('2d');
  dctx.fillStyle = '#f6f2eb';
  dctx.fillRect(0, 0, 512, 512);
  dectx.fillStyle = '#000000';
  dectx.fillRect(0, 0, 512, 512);
  dhctx.fillStyle = '#c8c8c8';
  dhctx.fillRect(0, 0, 256, 256);

  const dCols = 14;
  const dRows = 16;
  const dcw = 512 / dCols;
  const drh = 512 / dRows;
  for (let r = 0; r < dRows; r++) {
    dctx.fillStyle = 'rgba(255,255,255,0.95)';
    dctx.fillRect(0, r * drh, 512, 4.5);
    dhctx.fillStyle = '#ffffff';
    dhctx.fillRect(0, r * drh * 0.5, 256, 3);
    dctx.fillStyle = 'rgba(48,56,66,0.28)';
    dctx.fillRect(0, r * drh + 4.5, 512, 2.4);
    for (let c = 0; c < dCols; c++) {
      const tint = Math.random() * 18;
      dctx.fillStyle = `rgb(${28 + tint},${58 + tint},${82 + tint})`;
      dctx.fillRect(c * dcw + 4.5, r * drh + 8.5, dcw - 9, drh - 13);
      dhctx.fillStyle = '#404040';
      dhctx.fillRect((c * dcw + 4.5) * 0.5, (r * drh + 8.5) * 0.5, (dcw - 9) * 0.5, (drh - 13) * 0.5);
      dctx.fillStyle = 'rgba(225,240,248,0.68)';
      dctx.fillRect(c * dcw + 3.5, (r + 1) * drh - 7.5, dcw - 7, 3.2);
      if (Math.random() < 0.28) {
        dectx.fillStyle = Math.random() < 0.8 ? 'rgba(255,222,164,0.88)' : 'rgba(180,235,255,0.72)';
        dectx.fillRect(c * dcw + 5.5, r * drh + 9.5, dcw - 11, drh - 16);
      }
    }
  }
  const decoMap = configureRepeat(new THREE.CanvasTexture(decoCanvas), 1, 1, true, anisotropy);
  const decoEmissive = configureRepeat(new THREE.CanvasTexture(decoEmCanvas), 1, 1, true, anisotropy);
  const decoNormal = heightCanvasToNormalTexture(decoHeight, 2.6, anisotropy);

  // 6) Feathered Palm Bark + Serrated Alpha-Cutout Palm Frond Texture!
  const barkCanvas = makeCanvas(128, 256);
  const bctx = barkCanvas.getContext('2d');
  bctx.fillStyle = '#8b735a';
  bctx.fillRect(0, 0, 128, 256);
  for (let y = 0; y < 256; y += 10) {
    bctx.fillStyle = 'rgba(54,42,30,0.52)';
    bctx.fillRect(0, y, 128, 3.5);
    bctx.fillStyle = 'rgba(184,160,132,0.32)';
    bctx.fillRect(0, y + 3.5, 128, 3);
  }
  const palmBarkMap = configureRepeat(new THREE.CanvasTexture(barkCanvas), 1, 4, true, anisotropy);

  const frondCanvas = makeCanvas(128, 256);
  const fctx = frondCanvas.getContext('2d');
  fctx.clearRect(0, 0, 128, 256);
  // Central stem
  fctx.strokeStyle = '#3f6e2e';
  fctx.lineWidth = 4;
  fctx.beginPath();
  fctx.moveTo(64, 256);
  fctx.lineTo(64, 8);
  fctx.stroke();
  // Individual feathered serrated leaflets on both sides!
  for (let y = 248; y > 16; y -= 8) {
    const t = 1 - y / 256;
    const span = Math.sin(Math.pow(t, 0.72) * Math.PI) * 58 + 6;
    for (const side of [-1, 1]) {
      const gCol = Math.floor(110 + t * 38 + Math.random() * 14);
      fctx.fillStyle = `rgb(${Math.floor(42 + t * 24)},${gCol},${Math.floor(32 + t * 14)})`;
      fctx.beginPath();
      fctx.moveTo(64, y);
      fctx.quadraticCurveTo(64 + side * span * 0.55, y - 5, 64 + side * span, y - 13);
      fctx.quadraticCurveTo(64 + side * span * 0.5, y + 1, 64, y + 4);
      fctx.closePath();
      fctx.fill();
    }
  }
  const palmFrondMap = new THREE.CanvasTexture(frondCanvas);
  palmFrondMap.colorSpace = THREE.SRGBColorSpace;
  palmFrondMap.anisotropy = anisotropy;

  // 7) Tire Tread
  const tireCanvas = makeCanvas(128, 128);
  const tctx = tireCanvas.getContext('2d');
  tctx.fillStyle = '#181b20';
  tctx.fillRect(0, 0, 128, 128);
  tctx.strokeStyle = '#090a0d';
  tctx.lineWidth = 4;
  for (let y = 0; y < 128; y += 16) {
    tctx.beginPath();
    tctx.moveTo(0, y); tctx.lineTo(64, y + 8); tctx.lineTo(128, y);
    tctx.stroke();
  }
  const tireMap = configureRepeat(new THREE.CanvasTexture(tireCanvas), 4, 1, true, anisotropy);

  // 8) Boardwalk / Yacht Deck Wood
  const woodCanvas = makeCanvas(256, 256);
  const wctx = woodCanvas.getContext('2d');
  wctx.fillStyle = '#b48d63';
  wctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 16) {
    const shade = (Math.random() - 0.5) * 26;
    wctx.fillStyle = `rgb(${178 + shade},${138 + shade},${98 + shade})`;
    wctx.fillRect(0, y, 256, 14);
    wctx.fillStyle = 'rgba(65,45,28,0.42)';
    wctx.fillRect(0, y + 14, 256, 2);
  }
  const woodMap = configureRepeat(new THREE.CanvasTexture(woodCanvas), 1, 20, true, anisotropy);

  // 9) Grass & Concrete
  const grassCanvas = makeCanvas(256, 256);
  const grctx = grassCanvas.getContext('2d');
  grctx.fillStyle = '#4c7b41';
  grctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 6500; i++) {
    grctx.fillStyle = Math.random() > 0.5 ? 'rgba(104,152,72,0.28)' : 'rgba(42,76,34,0.26)';
    grctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 3);
  }
  const grassMap = configureRepeat(new THREE.CanvasTexture(grassCanvas), 20, 20, true, anisotropy);

  const concCanvas = makeCanvas(256, 256);
  const cctx = concCanvas.getContext('2d');
  cctx.fillStyle = '#cac5bb';
  cctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 6000; i++) {
    const v = 172 + Math.floor(Math.random() * 48);
    cctx.fillStyle = `rgba(${v},${v - 2},${v - 6},0.22)`;
    cctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }
  const concreteMap = configureRepeat(new THREE.CanvasTexture(concCanvas), 2, 2, true, anisotropy);

  // 10) Soft Radial Glow Sprite
  const glowCanvas = makeCanvas(128, 128);
  const glctx = glowCanvas.getContext('2d');
  const grad = glctx.createRadialGradient(64, 64, 2, 64, 64, 62);
  grad.addColorStop(0.0, 'rgba(255,255,255,1.0)');
  grad.addColorStop(0.28, 'rgba(255,244,210,0.55)');
  grad.addColorStop(0.65, 'rgba(255,210,145,0.12)');
  grad.addColorStop(1.0, 'rgba(255,200,120,0.0)');
  glctx.fillStyle = grad;
  glctx.fillRect(0, 0, 128, 128);
  const glowMap = new THREE.CanvasTexture(glowCanvas);
  glowMap.colorSpace = THREE.SRGBColorSpace;

  return {
    roadMap,
    roadNormal,
    roadRoughness,
    roadPlain,
    sandMap,
    sandNormal,
    paverMap,
    paverNormal,
    glassMap,
    glassEmissive,
    glassNormal,
    decoMap,
    decoEmissive,
    decoNormal,
    palmBarkMap,
    palmFrondMap,
    tireMap,
    woodMap,
    grassMap,
    concreteMap,
    glowMap,
  };
}
