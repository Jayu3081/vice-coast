import { useEffect, useRef, useState } from 'react';
import { Navigation } from 'lucide-react';
import { RACE_MAP } from '../game/raceSystem';
import { BUILDING_FOOTPRINTS, ROAD_NETWORK, WORLD_DISTRICTS } from '../game/worldLayout';
import type { DistrictId, RaceStatus, TelemetryData } from '../types';

interface Props {
  telemetry: TelemetryData;
  race: RaceStatus;
  gpsWaypoint: [number, number] | null;
  onTeleport: (id: DistrictId) => void;
  onSetWaypoint: (wp: [number, number] | null) => void;
}

/**
 * GTA 6-style perspective-projected GPS minimap rendered live from real worldLayout road & building data.
 * Matches user reference image.png: soft slate/taupe roads, dark blue-grey 3D building footprints,
 * glowing magenta/pink GPS route ribbon, pink destination pin, left-edge N compass circle,
 * top-left distance readout, rounded crisp white border, and circular black player arrow badge.
 */
export function Minimap({ telemetry, race, gpsWaypoint, onTeleport, onSetWaypoint }: Props) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [showWarp, setShowWarp] = useState(false);

  // Active target: race next waypoint > user GPS waypoint > subtle nearest landmark
  const activeTarget: [number, number] | null =
    race.active && race.nextWaypoint
      ? race.nextWaypoint
      : gpsWaypoint
      ? gpsWaypoint
      : [188, 32]; // Default scenic route hint to Starlight Marina Harbour

  const distMeters = activeTarget
    ? Math.hypot(activeTarget[0] - telemetry.positionX, activeTarget[1] - telemetry.positionZ)
    : 0;
  const distMiles = (distMeters / 1609.34).toFixed(2);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const W = canvas.width;
    const H = canvas.height;
    ctx.clearRect(0, 0, W, H);

    const px = telemetry.positionX;
    const pz = telemetry.positionZ;
    const yaw = telemetry.yaw;
    const fwdX = Math.sin(yaw);
    const fwdZ = Math.cos(yaw);
    const rightX = Math.cos(yaw);
    const rightZ = -Math.sin(yaw);

    // Perspective projection helper: world (wx, wz) -> heading-up GPS screen (sx, sy)
    // Player sits at bottom-center (0.5 * W, 0.78 * H) facing UP along screen -Y.
    const camAnchorY = H * 0.78;
    const camX = W * 0.5;
    const scaleBase = W / 245; // crisp ~245m street-level width
    const project = (wx: number, wz: number): [number, number, number] => {
      const dx = wx - px;
      const dz = wz - pz;
      // Local heading-up coordinates: lx = right (+), ly = forward (+)
      const lx = dx * rightX + dz * rightZ;
      const ly = dx * fwdX + dz * fwdZ;
      // Gentle perspective foreshortening inspired by GTA 6 GPS minimap
      const depth = Math.max(-75, Math.min(340, ly));
      const persp = 1 / (1 + Math.max(-0.22, depth * 0.0029));
      const sx = camX + lx * scaleBase * persp;
      const sy = camAnchorY - ly * scaleBase * 0.82 * persp;
      return [sx, sy, persp];
    };

    // Rounded clip matching crisp outer border
    const r = 24;
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(0, 0, W, H, r);
    ctx.clip();

    // Base coastal ocean gradient inspired by reference xx2e63lqgpmh1.png (turquoise shallow -> deep coastal teal)
    const waterGrad = ctx.createLinearGradient(0, 0, W, H);
    waterGrad.addColorStop(0, '#5a8f9a');
    waterGrad.addColorStop(0.45, '#3b737f');
    waterGrad.addColorStop(1, '#265360');
    ctx.fillStyle = waterGrad;
    ctx.fillRect(0, 0, W, H);

    // Subtle frosted coastal island/palm watermark emblem in top-left corner (reference xx2e63lqgpmh1.png)
    ctx.save();
    ctx.globalAlpha = 0.24;
    ctx.fillStyle = '#d8e9ee';
    ctx.beginPath();
    ctx.arc(36, 36, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#3b737f';
    ctx.beginPath();
    ctx.arc(36, 44, 15, Math.PI, 0);
    ctx.fill();
    ctx.fillRect(22, 34, 28, 3);
    ctx.fillRect(24, 40, 24, 2.5);
    ctx.restore();

    // Helper to fill a world rectangle polygon projected through perspective
    const fillWorldRect = (x0: number, z0: number, x1: number, z1: number, color: string) => {
      const corners = [
        project(x0, z0),
        project(x1, z0),
        project(x1, z1),
        project(x0, z1),
      ];
      ctx.beginPath();
      ctx.moveTo(corners[0][0], corners[0][1]);
      for (let i = 1; i < 4; i++) ctx.lineTo(corners[i][0], corners[i][1]);
      ctx.closePath();
      ctx.fillStyle = color;
      ctx.fill();
    };

    // Mainland, curved sandy shoreline foam, ridge park & islands (real worldLayout coordinates)
    fillWorldRect(-620, -540, 26, 520, '#858d91'); // Mainland city ground
    // Curved tropical shoreline surf band (shallow foam edge)
    fillWorldRect(18, -540, 50, 520, 'rgba(218, 238, 242, 0.36)');
    fillWorldRect(18, -540, 42, 520, '#bcae9d'); // Sandy beachfront
    fillWorldRect(-620, -140, -430, 480, '#6d8274'); // Sierra Vista ridge park
    fillWorldRect(166, -48, 298, 258, '#858d91'); // Marina Island
    fillWorldRect(162, -348, 385, -140, '#748a7a'); // Palms Key Villa Island
    fillWorldRect(168, -160, 204, -40, '#858d91'); // Connector causeway

    // Subtle grass/sidewalk medians behind roads
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Draw road dark borders / curbs first for crisp figure-ground separation
    for (const seg of ROAD_NETWORK) {
      const p1 = project(seg.x1, seg.z1);
      const p2 = project(seg.x2, seg.z2);
      const avgP = (p1[2] + p2[2]) * 0.5;
      const rw = Math.max(4, seg.width * scaleBase * avgP * 0.92);
      ctx.beginPath();
      ctx.moveTo(p1[0], p1[1]);
      ctx.lineTo(p2[0], p2[1]);
      ctx.strokeStyle = '#5e6268';
      ctx.lineWidth = rw + 5.5;
      ctx.stroke();
    }

    // Draw smooth lighter grey-taupe road surfaces (image.png style!)
    for (const seg of ROAD_NETWORK) {
      const p1 = project(seg.x1, seg.z1);
      const p2 = project(seg.x2, seg.z2);
      const avgP = (p1[2] + p2[2]) * 0.5;
      const rw = Math.max(3.5, seg.width * scaleBase * avgP * 0.92);
      ctx.beginPath();
      ctx.moveTo(p1[0], p1[1]);
      ctx.lineTo(p2[0], p2[1]);
      ctx.strokeStyle =
        seg.kind === 'runway'
          ? '#96999e'
          : seg.kind === 'bridge'
          ? '#a9b3bc'
          : seg.kind === 'tunnel'
          ? '#9591a3'
          : seg.kind === 'mountain'
          ? '#98a391'
          : '#adb0b3';
      ctx.lineWidth = rw;
      ctx.stroke();

      // Subtle center median line on major boulevards
      if (seg.kind === 'boulevard' || seg.kind === 'bridge') {
        ctx.beginPath();
        ctx.moveTo(p1[0], p1[1]);
        ctx.lineTo(p2[0], p2[1]);
        ctx.strokeStyle = 'rgba(85,88,92,0.45)';
        ctx.lineWidth = Math.max(1.2, rw * 0.14);
        ctx.stroke();
      }
    }

    // Draw extruded dark slate-blue building blocks from real BUILDING_FOOTPRINTS (back-to-front sorted!)
    const sortedBldgs = BUILDING_FOOTPRINTS.map((b) => {
      const dx = b.x - px;
      const dz = b.z - pz;
      const distSq = dx * dx + dz * dz;
      const forward = dx * fwdX + dz * fwdZ;
      return { b, distSq, forward };
    })
      .filter((item) => item.distSq < 340 * 340)
      .sort((a, b) => b.forward - a.forward);

    for (const { b } of sortedBldgs) {
      const x0 = b.x - b.w * 0.5;
      const x1 = b.x + b.w * 0.5;
      const z0 = b.z - b.d * 0.5;
      const z1 = b.z + b.d * 0.5;
      const base = [project(x0, z0), project(x1, z0), project(x1, z1), project(x0, z1)];
      const lift = Math.min(18, b.h * 0.11);

      // Soft cast shadow on street
      ctx.beginPath();
      ctx.moveTo(base[0][0] + 4, base[0][1] + 4);
      for (let i = 1; i < 4; i++) ctx.lineTo(base[i][0] + 4, base[i][1] + 4);
      ctx.closePath();
      ctx.fillStyle = 'rgba(28, 36, 46, 0.34)';
      ctx.fill();

      // Side walls
      ctx.beginPath();
      ctx.moveTo(base[0][0], base[0][1]);
      for (let i = 1; i < 4; i++) ctx.lineTo(base[i][0], base[i][1]);
      ctx.closePath();
      ctx.fillStyle = '#4e5b6e';
      ctx.fill();

      // Slightly elevated rooftop face (true pseudo-3D block look matching image.png!)
      ctx.beginPath();
      ctx.moveTo(base[0][0], base[0][1] - lift);
      for (let i = 1; i < 4; i++) ctx.lineTo(base[i][0], base[i][1] - lift);
      ctx.closePath();
      ctx.fillStyle = '#627187';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.16)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    // Active Race Route OR Glowing Magenta GPS Waypoint Ribbon (image.png signature!)
    const drawMagentaRoute = (pts: Array<[number, number]>, mainColor = '#ff5db1') => {
      if (pts.length < 2) return;
      ctx.save();
      ctx.beginPath();
      pts.forEach(([wx, wz], i) => {
        const [sx, sy] = project(wx, wz);
        if (i === 0) ctx.moveTo(sx, sy);
        else ctx.lineTo(sx, sy);
      });
      // Outer soft glow
      ctx.strokeStyle = 'rgba(255, 93, 177, 0.42)';
      ctx.lineWidth = 14;
      ctx.stroke();
      // Main ribbon
      ctx.strokeStyle = mainColor;
      ctx.lineWidth = 7.5;
      ctx.stroke();
      // Bright inner sheen
      ctx.strokeStyle = '#ff9dd1';
      ctx.lineWidth = 2.4;
      ctx.stroke();
      ctx.restore();
    };

    if (race.active && race.raceId) {
      const def = RACE_MAP[race.raceId];
      if (def) {
        drawMagentaRoute(def.waypoints, '#ff5db1');
      }
    } else if (activeTarget) {
      // Smooth curved 2-segment Manhattan-friendly route guiding driver along avenues
      const tx = activeTarget[0];
      const tz = activeTarget[1];
      const midX = Math.abs(tx - px) > 35 ? tx : px;
      const midZ = Math.abs(tz - pz) > 35 ? pz : tz;
      drawMagentaRoute([
        [px, pz],
        [px, midZ],
        [midX, midZ],
        [tx, tz],
      ]);
    }

    // AI Race Rivals
    for (const rv of race.rivals) {
      const [rx, ry] = project(rv.x, rv.z);
      ctx.fillStyle = rv.color;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(rx, ry, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Player circular black badge with crisp white navigation chevron (image.png!)
    ctx.save();
    ctx.translate(camX, camAnchorY);
    ctx.fillStyle = '#090b0f';
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 17, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(0, -10);
    ctx.lineTo(7, 8);
    ctx.lineTo(0, 4.2);
    ctx.lineTo(-7, 8);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    ctx.restore();
  }, [telemetry.positionX, telemetry.positionZ, telemetry.yaw, race, activeTarget]);

  // Compute compass N badge position orbiting left-to-top smoothly based on heading
  const northAngle = Math.PI - telemetry.yaw; // radians relative to screen center
  const nLeft = 50 + Math.sin(northAngle) * 48;
  const nTop = 50 - Math.cos(northAngle) * 44;

  // Pink destination pin clamped neatly on top/edge of minimap border when far away
  const destScreenPos = (() => {
    if (!activeTarget) return null;
    const dx = activeTarget[0] - telemetry.positionX;
    const dz = activeTarget[1] - telemetry.positionZ;
    const lx = dx * Math.cos(telemetry.yaw) - dz * Math.sin(telemetry.yaw);
    const ly = dx * Math.sin(telemetry.yaw) + dz * Math.cos(telemetry.yaw);
    const angle = Math.atan2(lx, ly);
    const clampedX = Math.max(8, Math.min(92, 50 + Math.sin(angle) * 44));
    const clampedY = Math.max(0, Math.min(90, 50 - Math.cos(angle) * 50));
    return { left: `${clampedX}%`, top: `${clampedY}%` };
  })();

  return (
    <div className="vc-minimap-gta6" id="minimap-panel">
      <div className="vc-minimap-frame">
        <canvas ref={canvasRef} width={452} height={304} className="vc-minimap-canvas-gta6" id="minimap-canvas" />

        {/* Distance Readout (top-left inside map, image.png style!) */}
        {activeTarget && (
          <div className="vc-minimap-dist" id="minimap-distance">
            {distMiles} mi
          </div>
        )}

        {/* Quick district name pill (top-right inside map, opens MAP warp/waypoint menu) */}
        <button
          id="toggle-warp-menu"
          className="vc-minimap-map-btn"
          onClick={() => setShowWarp((s) => !s)}
          title={`${telemetry.districtName} — Open District Map & GPS`}
        >
          <Navigation size={10} />
          <span>MAP</span>
        </button>

        {/* Glowing Pink Destination Dot pinned on route border (image.png!) */}
        {destScreenPos && (
          <div
            className="vc-minimap-dest-pin"
            style={{ left: destScreenPos.left, top: destScreenPos.top }}
            title="GPS Destination"
          />
        )}

        {/* Circular Black North Compass Badge (image.png!) */}
        <div
          className="vc-minimap-north"
          style={{ left: `${Math.max(-2, Math.min(98, nLeft))}%`, top: `${Math.max(4, Math.min(92, nTop))}%` }}
        >
          N
        </div>
      </div>

      <div className="vc-minimap-loc-bar">{telemetry.districtName}</div>

      {showWarp && (
        <div className="vc-warp-grid" id="district-warp-menu">
          {WORLD_DISTRICTS.map((d) => (
            <button
              key={d.id}
              id={`warp-${d.id}`}
              className={`vc-warp-btn ${telemetry.districtId === d.id ? 'active' : ''}`}
              onClick={() => {
                onSetWaypoint([d.spawn[0], d.spawn[1]]);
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
