import { WORLD_HALF, WORLD_SIZE } from '../core/config.js';
import {
  BRIDGES,
  BUILDINGS,
  getTerrainHeight,
  LIGHTHOUSE,
  ROADS,
} from '../core/worldData.js';

// Pre-render the entire 4x4 km static map once onto an offscreen canvas for blazing-fast 60 FPS GTA-style minimap!
export class Minimap {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.northUp = false;
    this.mapRes = 1024;
    this.mapCanvas = document.createElement('canvas');
    this.mapCanvas.width = this.mapRes;
    this.mapCanvas.height = this.mapRes;
    this.bakeWorldMap();
  }

  toMap(x, z) {
    return [
      ((x + WORLD_HALF) / WORLD_SIZE) * this.mapRes,
      ((z + WORLD_HALF) / WORLD_SIZE) * this.mapRes,
    ];
  }

  bakeWorldMap() {
    const ctx = this.mapCanvas.getContext('2d');
    const res = this.mapRes;

    // 1) Ocean & Terrain raster (sampled directly from getTerrainHeight!)
    const img = ctx.createImageData(res, res);
    const d = img.data;
    const step = 2; // 512x512 sampled cleanly then filled 2x2
    for (let py = 0; py < res; py += step) {
      const z = (py / res) * WORLD_SIZE - WORLD_HALF;
      for (let px = 0; px < res; px += step) {
        const x = (px / res) * WORLD_SIZE - WORLD_HALF;
        const h = getTerrainHeight(x, z);
        let r, g, b;
        if (h < -2.2) {
          r = 16; g = 58; b = 86; // deep ocean
        } else if (h < 0.05) {
          r = 26; g = 108; b = 130; // shallow turquoise bay
        } else if (h < 2.05) {
          r = 214; g = 190; b = 142; // golden sand beach
        } else if (x > -1010 && x < -350 && Math.abs(z) < 760) {
          r = 56; g = 62; b = 68; // downtown concrete block
        } else {
          r = 62; g = 88; b = 68; // coastal tropical park/suburb
        }
        for (let oy = 0; oy < step; oy++) {
          for (let ox = 0; ox < step; ox++) {
            const idx = ((py + oy) * res + (px + ox)) * 4;
            d[idx] = r;
            d[idx + 1] = g;
            d[idx + 2] = b;
            d[idx + 3] = 255;
          }
        }
      }
    }
    ctx.putImageData(img, 0, 0);

    // 2) Subtle building footprints (classic GTA radar style!)
    const scale = res / WORLD_SIZE;
    for (let i = 0; i < BUILDINGS.length; i++) {
      const b = BUILDINGS[i];
      const [mx, mz] = this.toMap(b.x - b.w * 0.5, b.z - b.d * 0.5);
      ctx.fillStyle = b.type === 'skyscraper' ? 'rgba(130, 148, 166, 0.72)' : 'rgba(116, 122, 126, 0.62)';
      ctx.fillRect(mx, mz, Math.max(2, b.w * scale), Math.max(2, b.d * scale));
    }

    // 3) Crisp Road Network
    ctx.lineCap = 'square';
    for (let i = 0; i < ROADS.length; i++) {
      const r = ROADS[i];
      const pxW = Math.max(2.6, r.width * scale);
      ctx.strokeStyle = r.isHighway ? '#c8ccd0' : '#9ca3a9';
      ctx.lineWidth = pxW;
      ctx.beginPath();
      if (r.orient === 'NS') {
        const [x, z1] = this.toMap(r.x, r.zMin);
        const [, z2] = this.toMap(r.x, r.zMax);
        ctx.moveTo(x, z1);
        ctx.lineTo(x, z2);
      } else {
        const [x1, z] = this.toMap(r.xMin, r.z);
        const [x2] = this.toMap(r.xMax, r.z);
        ctx.moveTo(x1, z);
        ctx.lineTo(x2, z);
      }
      ctx.stroke();

      // Subtle dark curb center accent on wide highways
      if (r.isHighway) {
        ctx.strokeStyle = 'rgba(34, 38, 42, 0.45)';
        ctx.lineWidth = 0.8;
        ctx.stroke();
      }
    }

    // 4) Iconic Bridges highlighted cleanly
    for (const b of BRIDGES) {
      const [x1, z] = this.toMap(b.xStart, b.z);
      const [x2] = this.toMap(b.xEnd, b.z);
      ctx.strokeStyle = b.style === 'suspension' ? '#f5b572' : '#d6dae0';
      ctx.lineWidth = Math.max(4.5, b.width * scale);
      ctx.beginPath();
      ctx.moveTo(x1, z);
      ctx.lineTo(x2, z);
      ctx.stroke();
    }

    // 5) South Point Lighthouse marker
    const [lx, lz] = this.toMap(LIGHTHOUSE.x, LIGHTHOUSE.z);
    ctx.fillStyle = '#ff6b52';
    ctx.beginPath();
    ctx.arc(lx, lz, 4.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.4;
    ctx.stroke();
  }

  toggleNorthUp() {
    this.northUp = !this.northUp;
    return this.northUp;
  }

  render(carState, overlay = null) {
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;
    const cx = w * 0.5;
    const cy = h * 0.56;

    const speedRatio = Math.min(1, Math.abs(carState.speed) / 72);
    const zoom = 1.38 - speedRatio * 0.42;

    ctx.save();
    ctx.clearRect(0, 0, w, h);

    ctx.fillStyle = '#103a56';
    ctx.fillRect(0, 0, w, h);

    const [px, pz] = this.toMap(carState.x, carState.z);

    ctx.save();
    ctx.translate(cx, cy);
    if (!this.northUp) {
      ctx.rotate(carState.yaw);
    }
    ctx.scale(zoom, zoom);
    ctx.drawImage(this.mapCanvas, -px, -pz);

    // Draw glowing race checkpoint route line & target pip
    if (overlay && overlay.checkpoint) {
      const [cpx, cpz] = this.toMap(overlay.checkpoint.x, overlay.checkpoint.z);
      ctx.strokeStyle = '#ffc645';
      ctx.lineWidth = 2.6 / zoom;
      ctx.setLineDash([4 / zoom, 3 / zoom]);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(cpx - px, cpz - pz);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#ffc645';
      ctx.beginPath();
      ctx.arc(cpx - px, cpz - pz, 5.2 / zoom, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#121820';
      ctx.lineWidth = 1.2 / zoom;
      ctx.stroke();
    }

    // Draw flashing red/blue police pursuit blips
    if (overlay && overlay.policeUnits && overlay.policeUnits.length > 0) {
      const redPhase = Math.sin((overlay.time || 0) * 14) > 0;
      for (const u of overlay.policeUnits) {
        const [ux, uz] = this.toMap(u.x, u.z);
        ctx.fillStyle = redPhase ? '#ff2a42' : '#2c8eff';
        ctx.beginPath();
        ctx.arc(ux - px, uz - pz, 4.4 / zoom, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.1 / zoom;
        ctx.stroke();
      }
    }
    ctx.restore();

    // Subtle edge vignette for crisp contrast
    const vig = ctx.createRadialGradient(cx, h * 0.5, w * 0.25, cx, h * 0.5, w * 0.68);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(8,14,22,0.45)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, w, h);

    // Directional player arrow chevron (GTA-style crisp white with dark outline)
    ctx.save();
    ctx.translate(cx, cy);
    if (this.northUp) {
      ctx.rotate(-carState.yaw);
    }
    ctx.beginPath();
    ctx.moveTo(0, -10.5);
    ctx.lineTo(7.5, 8);
    ctx.lineTo(0, 4.2);
    ctx.lineTo(-7.5, 8);
    ctx.closePath();
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#121820';
    ctx.stroke();
    ctx.restore();

    // Dynamic North Compass pip along perimeter
    const northAngle = this.northUp ? -Math.PI / 2 : -Math.PI / 2 + carState.yaw;
    const rx = Math.cos(northAngle) * (w * 0.42);
    const ry = Math.sin(northAngle) * (h * 0.41);
    const nx = Math.max(14, Math.min(w - 14, w * 0.5 + rx));
    const ny = Math.max(14, Math.min(h - 14, h * 0.5 + ry));
    ctx.fillStyle = 'rgba(14, 18, 26, 0.88)';
    ctx.beginPath();
    ctx.arc(nx, ny, 9.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 198, 120, 0.85)';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 10px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('N', nx, ny + 0.5);

    ctx.restore();
  }
}
