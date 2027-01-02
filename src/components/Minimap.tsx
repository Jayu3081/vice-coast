import { useEffect, useRef, useState } from 'react';
import { MapPin, Navigation } from 'lucide-react';
import { RACE_MAP } from '../game/raceSystem';
import { ROAD_NETWORK, WORLD_DISTRICTS } from '../game/worldLayout';
import type { DistrictId, PoliceStatus, RaceStatus, TelemetryData } from '../types';

interface Props {
  telemetry: TelemetryData;
  race: RaceStatus;
  police: PoliceStatus;
  onTeleport: (id: DistrictId) => void;
}

export function Minimap({ telemetry, race, police, onTeleport }: Props) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [showWarp, setShowWarp] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const W = canvas.width;
    const H = canvas.height;
    ctx.clearRect(0, 0, W, H);

    // Ocean background
    ctx.fillStyle = '#082032';
    ctx.fillRect(0, 0, W, H);

    const toMap = (wx: number, wz: number): [number, number] => {
      const u = (wx + 560) / 970;
      const v = 1 - (wz + 500) / 970;
      return [u * W, v * H];
    };

    // Mainland green-slate footprint
    const [mx0, my0] = toMap(-560, 470);
    const [mx1, my1] = toMap(36, -500);
    ctx.fillStyle = '#18242e';
    ctx.fillRect(mx0, my0, mx1 - mx0, my1 - my0);

    // Beach strip
    const [bx0, by0] = toMap(18, 470);
    const [bx1, by1] = toMap(42, -500);
    ctx.fillStyle = '#4e4430';
    ctx.fillRect(bx0, by0, bx1 - bx0, by1 - by0);

    // Mountain ridge contour zone
    const [hx0, hy0] = toMap(-560, 460);
    const [hx1, hy1] = toMap(-430, -140);
    ctx.fillStyle = '#1e3026';
    ctx.fillRect(hx0, hy0, hx1 - hx0, hy1 - hy0);

    // Marina Island
    const [ix0, iy0] = toMap(166, 258);
    const [ix1, iy1] = toMap(298, -48);
    ctx.fillStyle = '#253340';
    ctx.fillRect(ix0, iy0, ix1 - ix0, iy1 - iy0);

    // Palms Key Villa Island
    const [vx0, vy0] = toMap(162, -140);
    const [vx1, vy1] = toMap(385, -348);
    ctx.fillStyle = '#1f362c';
    ctx.fillRect(vx0, vy0, vx1 - vx0, vy1 - vy0);

    // Draw every connected road segment
    for (const r of ROAD_NETWORK) {
      const [x1, y1] = toMap(r.x1, r.z1);
      const [x2, y2] = toMap(r.x2, r.z2);
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.lineCap = 'round';
      if (r.kind === 'runway') {
        ctx.strokeStyle = '#9ca3af';
        ctx.lineWidth = 6;
      } else if (r.kind === 'bridge') {
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 4;
      } else if (r.kind === 'tunnel') {
        ctx.strokeStyle = '#c084fc';
        ctx.lineWidth = 4;
      } else if (r.kind === 'mountain') {
        ctx.strokeStyle = '#a3e635';
        ctx.lineWidth = 3;
      } else {
        ctx.strokeStyle = '#cbd5e1';
        ctx.lineWidth = 3;
      }
      ctx.stroke();
    }

    // Active race route polyline & pulsing checkpoint gate!
    if (race.active && race.raceId) {
      const def = RACE_MAP[race.raceId];
      if (def) {
        ctx.beginPath();
        def.waypoints.forEach((wp, i) => {
          const [rx, ry] = toMap(wp[0], wp[1]);
          if (i === 0) ctx.moveTo(rx, ry);
          else ctx.lineTo(rx, ry);
        });
        ctx.strokeStyle = def.color;
        ctx.lineWidth = 2.4;
        ctx.stroke();
      }
      if (race.nextWaypoint) {
        const [cx, cy] = toMap(race.nextWaypoint[0], race.nextWaypoint[1]);
        ctx.strokeStyle = '#facc15';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(cx, cy, 5, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    // District landmark dots
    for (const d of WORLD_DISTRICTS) {
      const [dx, dy] = toMap(d.spawn[0], d.spawn[1]);
      ctx.fillStyle = d.color;
      ctx.beginPath();
      ctx.arc(dx, dy, 2.0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Police Roadblocks (orange X)
    for (const [bx, bz] of police.roadblocks) {
      const [rx, ry] = toMap(bx, bz);
      ctx.strokeStyle = '#fb923c';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(rx - 3.5, ry - 3.5);
      ctx.lineTo(rx + 3.5, ry + 3.5);
      ctx.moveTo(rx + 3.5, ry - 3.5);
      ctx.lineTo(rx - 3.5, ry + 3.5);
      ctx.stroke();
    }

    // AI Race Rivals (amber dots)
    for (const rv of race.rivals) {
      const [rx, ry] = toMap(rv.x, rv.z);
      ctx.fillStyle = rv.color;
      ctx.strokeStyle = '#000';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(rx, ry, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Flashing AI Police Units (red/blue dots)
    for (const pu of police.units) {
      const [ux, uy] = toMap(pu.x, pu.z);
      ctx.fillStyle = pu.flash ? '#ef4444' : '#3b82f6';
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.arc(ux, uy, 3.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Player live rotating arrow
    const [px, py] = toMap(telemetry.positionX, telemetry.positionZ);
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(telemetry.yaw);
    ctx.fillStyle = '#ef2d3d';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(0, -7);
    ctx.lineTo(5, 5);
    ctx.lineTo(0, 2.5);
    ctx.lineTo(-5, 5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }, [telemetry.positionX, telemetry.positionZ, telemetry.yaw, race, police]);

  return (
    <div className="vc-minimap-wrap" id="minimap-panel">
      <div className="vc-minimap-header">
        <span className="vc-minimap-loc">
          <MapPin size={11} />
          {telemetry.districtName}
        </span>
        <button
          id="toggle-warp-menu"
          className="vc-warp-toggle"
          onClick={() => setShowWarp((s) => !s)}
          title="Quick-Travel Districts"
        >
          <Navigation size={10} />
          <span>MAP</span>
        </button>
      </div>

      <canvas ref={canvasRef} width={226} height={152} className="vc-minimap-canvas" id="minimap-canvas" />

      {showWarp && (
        <div className="vc-warp-grid" id="district-warp-menu">
          {WORLD_DISTRICTS.map((d) => (
            <button
              key={d.id}
              id={`warp-${d.id}`}
              className={`vc-warp-btn ${telemetry.districtId === d.id ? 'active' : ''}`}
              onClick={() => {
                onTeleport(d.id);
                setShowWarp(false);
              }}
            >
              <span className="vc-warp-dot" style={{ background: d.color }} />
              {d.shortName}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
