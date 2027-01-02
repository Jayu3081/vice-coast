import {
  Color3,
  MeshBuilder,
  PBRMaterial,
  PointLight,
  Scene,
  TransformNode,
  Vector3,
} from '@babylonjs/core';

export interface GarageStageHandle {
  origin: Vector3;
  root: TransformNode;
  setActive: (active: boolean) => void;
  update: (dt: number, t: number) => void;
}

/**
 * Isolated Luxury Penthouse Showroom Turntable positioned cleanly at (0, 140, 0)
 * so the player can inspect all 7 supercars, paint finishes, wheels, spoilers & body kits live in 3D!
 */
export function buildGarageStage(scene: Scene): GarageStageHandle {
  const origin = new Vector3(0, 140, 0);
  const root = new TransformNode('garage_showroom_stage', scene);
  root.position.copyFrom(origin);

  // Dark obsidian studio floor
  const floor = MeshBuilder.CreateCylinder('garage_floor', { diameter: 34, height: 0.4, tessellation: 48 }, scene);
  floor.position.y = -0.22;
  floor.parent = root;
  const floorMat = new PBRMaterial('garage_floor_mat', scene);
  floorMat.albedoColor = new Color3(0.04, 0.045, 0.06);
  floorMat.metallic = 0.65;
  floorMat.roughness = 0.16;
  floorMat.clearCoat.isEnabled = true;
  floorMat.clearCoat.intensity = 1.0;
  floorMat.clearCoat.roughness = 0.06;
  floor.material = floorMat;

  // Raised circular turntable pedestal
  const disc = MeshBuilder.CreateCylinder('garage_turntable', { diameter: 7.4, height: 0.14, tessellation: 48 }, scene);
  disc.position.y = -0.07;
  disc.parent = root;
  const discMat = new PBRMaterial('garage_turntable_mat', scene);
  discMat.albedoColor = new Color3(0.09, 0.10, 0.13);
  discMat.metallic = 0.78;
  discMat.roughness = 0.12;
  disc.material = discMat;

  // Glowing cyan turntable ring
  const ring = MeshBuilder.CreateTorus('garage_ring_cyan', { diameter: 7.6, thickness: 0.09, tessellation: 64 }, scene);
  ring.position.y = 0.01;
  ring.parent = root;
  const ringMat = new PBRMaterial('garage_ring_mat', scene);
  ringMat.albedoColor = new Color3(0.14, 0.85, 0.98);
  ringMat.emissiveColor = new Color3(0.14, 0.85, 0.98);
  ringMat.emissiveIntensity = 2.4;
  ringMat.unlit = true;
  ring.material = ringMat;

  // Enclosed architectural dark cyclorama cylinder
  const wall = MeshBuilder.CreateCylinder('garage_cyclorama', { diameter: 33, height: 14, tessellation: 48, sideOrientation: 1 }, scene);
  wall.position.y = 6.8;
  wall.parent = root;
  const wallMat = new PBRMaterial('garage_wall_mat', scene);
  wallMat.albedoColor = new Color3(0.035, 0.042, 0.058);
  wallMat.metallic = 0.15;
  wallMat.roughness = 0.72;
  wallMat.backFaceCulling = false;
  wall.material = wallMat;

  // Overhead studio softbox ring & warm amber accent bar
  const topRing = MeshBuilder.CreateTorus('garage_softbox_ring', { diameter: 10.5, thickness: 0.22, tessellation: 48 }, scene);
  topRing.position.y = 5.4;
  topRing.parent = root;
  const softMat = new PBRMaterial('garage_softbox_mat', scene);
  softMat.albedoColor = new Color3(0.95, 0.97, 1.0);
  softMat.emissiveColor = new Color3(0.95, 0.97, 1.0);
  softMat.emissiveIntensity = 2.6;
  softMat.unlit = true;
  topRing.material = softMat;

  const amberMat = new PBRMaterial('garage_amber_mat', scene);
  amberMat.albedoColor = new Color3(0.98, 0.62, 0.08);
  amberMat.emissiveColor = new Color3(0.98, 0.62, 0.08);
  amberMat.emissiveIntensity = 2.1;
  amberMat.unlit = true;

  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const col = MeshBuilder.CreateBox(`garage_accent_${i}`, { width: 0.18, height: 7.5, depth: 0.18 }, scene);
    col.position.set(Math.cos(a) * 14.5, 3.75, Math.sin(a) * 14.5);
    col.parent = root;
    col.material = i % 2 === 0 ? ringMat : amberMat;
  }

  // Dedicated bright studio 3-point lighting
  const keyLight = new PointLight('garage_key', new Vector3(5.5, 5.2, 6.2), scene);
  keyLight.parent = root;
  keyLight.diffuse = new Color3(1.0, 0.98, 0.94);
  keyLight.specular = new Color3(1, 1, 1);
  keyLight.range = 40;
  keyLight.intensity = 65;

  const fillLight = new PointLight('garage_fill', new Vector3(-6.2, 3.6, -4.5), scene);
  fillLight.parent = root;
  fillLight.diffuse = new Color3(0.65, 0.85, 1.0);
  fillLight.range = 36;
  fillLight.intensity = 38;

  const rimLight = new PointLight('garage_rim', new Vector3(0.5, 4.2, -7.2), scene);
  rimLight.parent = root;
  rimLight.diffuse = new Color3(1.0, 0.8, 0.55);
  rimLight.range = 36;
  rimLight.intensity = 32;

  root.setEnabled(false);

  return {
    origin,
    root,
    setActive: (active: boolean) => {
      root.setEnabled(active);
    },
    update: (_dt: number, t: number) => {
      if (!root.isEnabled()) return;
      ringMat.emissiveIntensity = 2.1 + Math.sin(t * 2.2) * 0.35;
    },
  };
}
