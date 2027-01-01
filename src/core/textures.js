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

export function createProceduralTextures(anisotropy = 4) {
  // 1) Asphalt road texture (subtle aggregate noise + tire polish tracks + lane lines)
  const asphaltCanvas = makeCanvas(512, 512);
  const actx = asphaltCanvas.getContext('2d');
  actx.fillStyle = '#2d3036';
  actx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 16000; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const s = 1 + Math.random() * 2.2;
    const v = 36 + Math.floor(Math.random() * 34);
    actx.fillStyle = `rgb(${v},${v + 1},${v + 4})`;
    actx.fillRect(x, y, s, s);
  }
  // Faint worn tire tracks
  actx.fillStyle = 'rgba(18,20,24,0.22)';
  actx.fillRect(88, 0, 44, 512);
  actx.fillRect(190, 0, 44, 512);
  actx.fillRect(280, 0, 44, 512);
  actx.fillRect(382, 0, 44, 512);
  // Crisp outer white edge lines
  actx.fillStyle = 'rgba(235,235,230,0.88)';
  actx.fillRect(16, 0, 7, 512);
  actx.fillRect(489, 0, 7, 512);
  // Double amber center median line
  actx.fillStyle = 'rgba(242,188,66,0.92)';
  actx.fillRect(247, 0, 6, 512);
  actx.fillRect(259, 0, 6, 512);
  // Dashed white lane dividers
  actx.fillStyle = 'rgba(236,238,240,0.82)';
  for (let y = 24; y < 512; y += 96) {
    actx.fillRect(132, y, 5, 48);
    actx.fillRect(375, y, 5, 48);
  }
  const roadMap = configureRepeat(new THREE.CanvasTexture(asphaltCanvas), 1, 1, true);

  // Asphalt roughness map (adds micro variation & slightly smoother tire paths)
  const roughCanvas = makeCanvas(256, 256);
  const rctx = roughCanvas.getContext('2d');
  rctx.fillStyle = '#cfcfcf';
  rctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 6000; i++) {
    const v = 175 + Math.floor(Math.random() * 68);
    rctx.fillStyle = `rgb(${v},${v},${v})`;
    rctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }
  rctx.fillStyle = 'rgba(130,130,130,0.45)';
  rctx.fillRect(42, 0, 22, 256);
  rctx.fillRect(94, 0, 22, 256);
  rctx.fillRect(140, 0, 22, 256);
  rctx.fillRect(190, 0, 22, 256);
  const roadRoughness = configureRepeat(new THREE.CanvasTexture(roughCanvas), 1, 1, false);

  // Plain dark asphalt (for intersections without overlapping double-yellow bars)
  const interCanvas = makeCanvas(256, 256);
  const ictx = interCanvas.getContext('2d');
  ictx.fillStyle = '#2d3036';
  ictx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 7000; i++) {
    const v = 36 + Math.floor(Math.random() * 34);
    ictx.fillStyle = `rgb(${v},${v + 1},${v + 4})`;
    ictx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }
  const roadPlain = configureRepeat(new THREE.CanvasTexture(interCanvas), 1, 1, true);

  // 2) Tropical Golden Sand texture
  const sandCanvas = makeCanvas(512, 512);
  const sctx = sandCanvas.getContext('2d');
  sctx.fillStyle = '#e7cf9e';
  sctx.fillRect(0, 0, 512, 512);
  // Soft wind ripples
  for (let y = 0; y < 512; y += 6) {
    const alpha = 0.04 + 0.04 * Math.sin(y * 0.28);
    sctx.fillStyle = `rgba(182, 148, 92, ${alpha})`;
    sctx.fillRect(0, y, 512, 3);
  }
  for (let i = 0; i < 14000; i++) {
    const bright = Math.random() > 0.5;
    sctx.fillStyle = bright ? 'rgba(255,244,218,0.22)' : 'rgba(176,142,88,0.18)';
    sctx.fillRect(Math.random() * 512, Math.random() * 512, 1.5, 1.5);
  }
  const sandMap = configureRepeat(new THREE.CanvasTexture(sandCanvas), 28, 28, true);

  // 3) Sidewalk / Coastal Paver texture
  const paverCanvas = makeCanvas(256, 256);
  const pctx = paverCanvas.getContext('2d');
  pctx.fillStyle = '#d8d2c6';
  pctx.fillRect(0, 0, 256, 256);
  pctx.strokeStyle = 'rgba(120,112,98,0.38)';
  pctx.lineWidth = 2;
  for (let y = 0; y <= 256; y += 32) {
    pctx.beginPath();
    pctx.moveTo(0, y);
    pctx.lineTo(256, y);
    pctx.stroke();
    const off = (y / 32) % 2 === 0 ? 0 : 16;
    for (let x = off; x <= 256; x += 32) {
      pctx.beginPath();
      pctx.moveTo(x, y);
      pctx.lineTo(x, y + 32);
      pctx.stroke();
    }
  }
  const paverMap = configureRepeat(new THREE.CanvasTexture(paverCanvas), 8, 8, true);

  // 4) Skyscraper Glass Curtain Wall + Night Emissive Window Map (high-density architectural grid)
  const glassCanvas = makeCanvas(512, 512);
  const glassEmissiveCanvas = makeCanvas(512, 512);
  const gctx = glassCanvas.getContext('2d');
  const gectx = glassEmissiveCanvas.getContext('2d');
  gctx.fillStyle = '#92b2c4';
  gctx.fillRect(0, 0, 512, 512);
  gectx.fillStyle = '#000000';
  gectx.fillRect(0, 0, 512, 512);

  const cols = 24;
  const rows = 36;
  const cw = 512 / cols;
  const rh = 512 / rows;
  for (let r = 0; r < rows; r++) {
    const isMech = r === 12 || r === 24 || r === 35;
    for (let c = 0; c < cols; c++) {
      const shade = 0.66 + Math.random() * 0.34;
      if (isMech) {
        gctx.fillStyle = 'rgba(34,44,54,0.95)';
      } else {
        const b = Math.floor(195 * shade);
        gctx.fillStyle = `rgb(${Math.floor(b * 0.68)},${Math.floor(b * 0.85)},${b})`;
      }
      gctx.fillRect(c * cw + 1.5, r * rh + 1.8, cw - 3, rh - 3);

      // Nighttime office window glow (clustered realistically by floor)
      if (!isMech && Math.random() < (r % 3 === 0 ? 0.44 : 0.24)) {
        const warm = Math.random() < 0.72;
        const alpha = 0.5 + Math.random() * 0.48;
        gectx.fillStyle = warm
          ? `rgba(255, 228, 174, ${alpha})`
          : `rgba(176, 228, 255, ${alpha})`;
        gectx.fillRect(c * cw + 2, r * rh + 2.2, cw - 4, rh - 3.8);
      }
    }
    // Thin reflective aluminum floor spandrel
    gctx.fillStyle = 'rgba(214,226,235,0.88)';
    gctx.fillRect(0, r * rh, 512, 1.6);
  }
  const glassMap = configureRepeat(new THREE.CanvasTexture(glassCanvas), 1, 1, true);
  const glassEmissive = configureRepeat(new THREE.CanvasTexture(glassEmissiveCanvas), 1, 1, true);

  // 5) Art-Deco Hotel Stucco + Sleek Balcony Glass Strip + Emissive
  const decoCanvas = makeCanvas(512, 512);
  const decoEmCanvas = makeCanvas(512, 512);
  const dctx = decoCanvas.getContext('2d');
  const dectx = decoEmCanvas.getContext('2d');
  dctx.fillStyle = '#f5f1ea';
  dctx.fillRect(0, 0, 512, 512);
  dectx.fillStyle = '#000000';
  dectx.fillRect(0, 0, 512, 512);
  const dCols = 14;
  const dRows = 16;
  const dcw = 512 / dCols;
  const drh = 512 / dRows;
  for (let r = 0; r < dRows; r++) {
    // Crisp white Miami horizontal balcony slab + soft underside shadow
    dctx.fillStyle = 'rgba(255,255,255,0.92)';
    dctx.fillRect(0, r * drh, 512, 4.5);
    dctx.fillStyle = 'rgba(56,64,74,0.22)';
    dctx.fillRect(0, r * drh + 4.5, 512, 2.2);
    for (let c = 0; c < dCols; c++) {
      // Recessed cool coastal blue-slate glazing
      const tint = Math.random() * 18;
      dctx.fillStyle = `rgb(${32 + tint}, ${62 + tint}, ${84 + tint})`;
      dctx.fillRect(c * dcw + 4.5, r * drh + 8.5, dcw - 9, drh - 13);
      // Thin frosted glass balcony rail across lower third
      dctx.fillStyle = 'rgba(225,240,248,0.68)';
      dctx.fillRect(c * dcw + 3.5, (r + 1) * drh - 7.5, dcw - 7, 3.2);
      dctx.fillStyle = 'rgba(255,255,255,0.95)';
      dctx.fillRect(c * dcw + 3, (r + 1) * drh - 8.2, dcw - 6, 1.2);
      if (Math.random() < 0.28) {
        dectx.fillStyle = Math.random() < 0.8 ? 'rgba(255,222,164,0.85)' : 'rgba(180,235,255,0.68)';
        dectx.fillRect(c * dcw + 5.5, r * drh + 9.5, dcw - 11, drh - 16);
      }
    }
  }
  const decoMap = configureRepeat(new THREE.CanvasTexture(decoCanvas), 1, 1, true);
  const decoEmissive = configureRepeat(new THREE.CanvasTexture(decoEmCanvas), 1, 1, true);

  // 6) Palm Bark texture
  const barkCanvas = makeCanvas(128, 256);
  const bctx = barkCanvas.getContext('2d');
  bctx.fillStyle = '#8b735a';
  bctx.fillRect(0, 0, 128, 256);
  for (let y = 0; y < 256; y += 12) {
    bctx.fillStyle = 'rgba(62,48,34,0.45)';
    bctx.fillRect(0, y, 128, 4);
    bctx.fillStyle = 'rgba(176,154,128,0.28)';
    bctx.fillRect(0, y + 4, 128, 3);
  }
  const palmBarkMap = configureRepeat(new THREE.CanvasTexture(barkCanvas), 1, 3, true);

  // 7) Tire tread texture
  const tireCanvas = makeCanvas(128, 128);
  const tctx = tireCanvas.getContext('2d');
  tctx.fillStyle = '#1b1d20';
  tctx.fillRect(0, 0, 128, 128);
  tctx.strokeStyle = '#0e0f11';
  tctx.lineWidth = 4;
  for (let y = 0; y < 128; y += 16) {
    tctx.beginPath();
    tctx.moveTo(0, y);
    tctx.lineTo(64, y + 8);
    tctx.lineTo(128, y);
    tctx.stroke();
  }
  const tireMap = configureRepeat(new THREE.CanvasTexture(tireCanvas), 4, 1, true);

  // 8) Wood boardwalk plank texture
  const woodCanvas = makeCanvas(256, 256);
  const wctx = woodCanvas.getContext('2d');
  wctx.fillStyle = '#b48d63';
  wctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 16) {
    const shade = (Math.random() - 0.5) * 26;
    wctx.fillStyle = `rgb(${178 + shade},${138 + shade},${98 + shade})`;
    wctx.fillRect(0, y, 256, 14);
    wctx.fillStyle = 'rgba(65,45,28,0.4)';
    wctx.fillRect(0, y + 14, 256, 2);
  }
  const woodMap = configureRepeat(new THREE.CanvasTexture(woodCanvas), 1, 20, true);

  // 9) Tropical Lawn / Palm Park grass texture
  const grassCanvas = makeCanvas(256, 256);
  const grctx = grassCanvas.getContext('2d');
  grctx.fillStyle = '#4c7b41';
  grctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 6500; i++) {
    grctx.fillStyle = Math.random() > 0.5 ? 'rgba(104,152,72,0.28)' : 'rgba(42,76,34,0.26)';
    grctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 3);
  }
  const grassMap = configureRepeat(new THREE.CanvasTexture(grassCanvas), 20, 20, true);

  // 10) Concrete viaduct / bridge deck
  const concCanvas = makeCanvas(256, 256);
  const cctx = concCanvas.getContext('2d');
  cctx.fillStyle = '#c9c4ba';
  cctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 5000; i++) {
    const v = 175 + Math.floor(Math.random() * 44);
    cctx.fillStyle = `rgba(${v},${v - 2},${v - 6},0.22)`;
    cctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }
  const concreteMap = configureRepeat(new THREE.CanvasTexture(concCanvas), 2, 2, true);

  // 11) Soft radial glow sprite for streetlamps / headlights / neon bloom feel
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
    roadRoughness,
    roadPlain,
    sandMap,
    paverMap,
    glassMap,
    glassEmissive,
    decoMap,
    decoEmissive,
    palmBarkMap,
    tireMap,
    woodMap,
    grassMap,
    concreteMap,
    glowMap,
  };
}
