import * as THREE from 'three';
import {
  ColliderBox,
  INTERSECTIONS,
  LANDMARKS,
  PALETTE,
  SHOP_AWNING_COLORS,
} from '../config';
import { MaterialLibrary } from '../materials';
import {
  GeometryBatcher,
  createBotanicalLeafClusterGeometry,
  createCedarFrondClusterGeometry,
  createGableRoofGeometry,
  createPineNeedleFanGeometry,
} from '../builders/geometryUtils';
import { buildHouse } from '../builders/house';
import { addCompoundPerimeter, addWallBaseGreeneryAndPots } from '../builders/wall';
import {
  addBicycle,
  addCartoonCar,
  addGarbageStation,
  addPostbox,
  addStoneLantern,
  addVendingMachine,
} from '../builders/props';
import {
  MapObject,
  MinimapLiveData,
  WallObjectParams,
} from './types';
import { NobitaHouseSystem } from '../nobitaHouse/nobitaHouseSystem';
import { GardenHouseExteriorSystem } from '../gardenHouse/gardenHouseExterior';
import { CornerStoreExteriorSystem } from '../cornerStore/cornerStoreExterior';
import { MansionExteriorSystem } from '../mansion/mansionExterior';
import { SmartHouseExteriorSystem } from '../smartHouse/smartHouseExterior';
import { buildSchoolExterior, SchoolExteriorSystem } from '../school/schoolExterior';
import type { QualityPreset } from '../main';

export interface KoiFishAnim {
  mesh: THREE.Object3D;
  cx: number;
  cz: number;
  rx: number;
  rz: number;
  speed: number;
  phase: number;
}

export interface BuiltEntityResult {
  group: THREE.Group;
  localColliders: ColliderBox[];
  koiFish?: KoiFishAnim[];
  kaminariWindow?: THREE.Mesh;
  nobitaHouse?: NobitaHouseSystem;
  gardenHouse?: GardenHouseExteriorSystem;
  cornerStore?: CornerStoreExteriorSystem;
  mansion?: MansionExteriorSystem;
  smartHouse?: SmartHouseExteriorSystem;
  schoolExterior?: SchoolExteriorSystem;
}

/**
 * Disposes only BufferGeometries inside a rebuilt chunk so shared MaterialLibrary
 * materials stay valid and GPU memory never leaks across edits.
 */
export function disposeChunkGeometries(root: THREE.Object3D): void {
  root.traverse((obj) => {
    if (
      obj instanceof THREE.Mesh ||
      obj instanceof THREE.InstancedMesh ||
      obj instanceof THREE.LineSegments
    ) {
      obj.geometry.dispose();
    }
  });
}

/**
 * Transforms an array of local-space AABB colliders by an object's world position,
 * rotationY, scale, and mirror state into world-space AABB colliders.
 */
export function transformLocalColliders(
  localColliders: ColliderBox[],
  obj: MapObject
): ColliderBox[] {
  const sx = (obj.mirrored ? -1 : 1) * obj.scaleX;
  const sy = obj.scaleY;
  const sz = obj.scaleZ;
  const cosR = Math.cos(obj.rotY);
  const sinR = Math.sin(obj.rotY);

  const out: ColliderBox[] = [];
  for (let i = 0; i < localColliders.length; i++) {
    const b = localColliders[i];
    const xs = [b.minX * sx, b.maxX * sx];
    const zs = [b.minZ * sz, b.maxZ * sz];
    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    for (let xi = 0; xi < 2; xi++) {
      for (let zi = 0; zi < 2; zi++) {
        const lx = xs[xi];
        const lz = zs[zi];
        const wx = obj.x + lx * cosR + lz * sinR;
        const wz = obj.z - lx * sinR + lz * cosR;
        if (wx < minX) minX = wx;
        if (wx > maxX) maxX = wx;
        if (wz < minZ) minZ = wz;
        if (wz > maxZ) maxZ = wz;
      }
    }
    const y0 = obj.y + b.minY * sy;
    const y1 = obj.y + b.maxY * sy;
    out.push({
      minX,
      maxX,
      minY: Math.min(y0, y1),
      maxY: Math.max(y0, y1),
      minZ,
      maxZ,
    });
  }
  return out;
}

/**
 * Helper to apply MapObject transform (position, rotationY, scale + mirror) to a THREE.Group.
 */
export function applyObjectTransform(group: THREE.Object3D, obj: MapObject): void {
  group.position.set(obj.x, obj.y, obj.z);
  group.rotation.set(0, obj.rotY, 0);
  group.scale.set(
    obj.mirrored ? -obj.scaleX : obj.scaleX,
    obj.scaleY,
    obj.scaleZ
  );
  group.updateMatrixWorld(true);
}

/**
 * Adds a wall sub-span with tight AABB colliders (subdivided along diagonal segments
 * so angled walls never create oversized invisible blocking boxes!).
 */
function pushSegmentColliders(
  x1: number,
  z1: number,
  x2: number,
  z2: number,
  minY: number,
  maxY: number,
  thickness: number,
  colliders: ColliderBox[]
): void {
  const dx = x2 - x1;
  const dz = z2 - z1;
  const len = Math.hypot(dx, dz);
  if (len < 0.15) return;
  const pad = thickness * 0.5 + 0.14;

  // Axis-aligned fast path (matches original wall collider 1:1)
  if (Math.abs(dx) < 0.15 || Math.abs(dz) < 0.15) {
    colliders.push({
      minX: Math.min(x1, x2) - pad,
      maxX: Math.max(x1, x2) + pad,
      minY,
      maxY,
      minZ: Math.min(z1, z2) - pad,
      maxZ: Math.max(z1, z2) + pad,
    });
    return;
  }

  // Diagonal wall: tile tight 1.1m boxes along the span so player can walk cleanly beside it
  const steps = Math.max(2, Math.ceil(len / 1.1));
  for (let i = 0; i < steps; i++) {
    const t0 = i / steps;
    const t1 = (i + 1) / steps;
    const ax = x1 + dx * t0;
    const az = z1 + dz * t0;
    const bx = x1 + dx * t1;
    const bz = z1 + dz * t1;
    colliders.push({
      minX: Math.min(ax, bx) - pad,
      maxX: Math.max(ax, bx) + pad,
      minY,
      maxY,
      minZ: Math.min(az, bz) - pad,
      maxZ: Math.max(az, bz) + pad,
    });
  }
}

/**
 * Renders a single solid wall sub-span into a GeometryBatcher supporting all 5 styles:
 * concrete block, stone, wooden fence, trimmed hedge, and iron fence.
 */
function addEditableWallSpan(
  batch: GeometryBatcher,
  mats: MaterialLibrary,
  x1: number,
  z1: number,
  x2: number,
  z2: number,
  baseY: number,
  params: WallObjectParams,
  colliders: ColliderBox[]
): void {
  const dx = x2 - x1;
  const dz = z2 - z1;
  const len = Math.hypot(dx, dz);
  if (len < 0.2) return;

  const cx = (x1 + x2) * 0.5;
  const cz = (z1 + z2) * 0.5;
  const rotY = -Math.atan2(dz, dx);
  const h = Math.max(0.35, params.height);
  const th = Math.max(0.08, params.thickness);
  const style = params.wallStyle;
  const wallColor = params.wallColor ?? PALETTE.blockWall;

  if (style === 'block') {
    const blockMat = mats.concreteBlock(wallColor);
    const capMat = mats.toon(PALETTE.blockCap, 'wallCapStone');
    const trimMat = mats.toon('#d9ccb5', 'wallTrimStone');
    const bodyH = params.hasCap ? Math.max(0.25, h - 0.065) : h;
    batch.addBox(len, bodyH, th, blockMat, cx, baseY + bodyH * 0.5, cz, 0, rotY, 0, true);
    if (params.hasCap) {
      batch.addBox(len + 0.02, 0.024, th + 0.025, trimMat, cx, baseY + bodyH - 0.008, cz, 0, rotY, 0);
      batch.addBox(len + 0.06, 0.06, th + 0.065, capMat, cx, baseY + h - 0.03, cz, 0, rotY, 0, true);
    }
    const pillarCount = Math.floor(len / 4.5);
    for (let i = 1; i < pillarCount; i++) {
      const t = i / pillarCount;
      batch.addBox(0.28, h + 0.04, th + 0.08, blockMat, x1 + dx * t, baseY + (h + 0.04) * 0.5, z1 + dz * t, 0, rotY, 0);
      batch.addBox(0.34, 0.07, th + 0.14, capMat, x1 + dx * t, baseY + h + 0.075, z1 + dz * t, 0, rotY, 0);
    }
  } else if (style === 'stone' || style === 'ashlar' || style === 'cobble' || style === 'brick') {
    const variant = style === 'cobble' ? 'cobble_stone' : 'ashlar_stone';
    const stoneMat = mats.boundaryMasonry(variant, style === 'brick' ? '#c4bcac' : undefined);
    const capMat = mats.toon(style === 'brick' ? '#8a8478' : '#827c72', 'stoneCapStone');
    const bodyH = params.hasCap ? Math.max(0.25, h - 0.1) : h;
    batch.addBox(len, bodyH, th + 0.06, stoneMat, cx, baseY + bodyH * 0.5, cz, 0, rotY, 0, true);
    if (params.hasCap) {
      batch.addBox(len + 0.1, 0.1, th + 0.14, capMat, cx, baseY + h - 0.045, cz, 0, rotY, 0, true);
    }
    const pillarCount = Math.max(2, Math.floor(len / 3.8) + 1);
    for (let i = 0; i < pillarCount; i++) {
      const t = i / (pillarCount - 1);
      batch.addBox(0.34, h + 0.08, th + 0.12, stoneMat, x1 + dx * t, baseY + (h + 0.08) * 0.5, z1 + dz * t, 0, rotY, 0);
      batch.addBox(0.4, 0.08, th + 0.18, capMat, x1 + dx * t, baseY + h + 0.12, z1 + dz * t, 0, rotY, 0);
    }
  } else if (style === 'iron_stone') {
    const stoneMat = mats.boundaryMasonry('ashlar_stone');
    const capMat = mats.toon('#8c8880', 'ironStoneCapStone');
    const ironMat = mats.toon('#2a2f36', 'ironFence');
    const baseH = Math.max(0.75, h * 0.56);
    const fenceH = Math.max(0.4, h - baseH);
    batch.addBox(len, baseH - 0.07, th + 0.02, stoneMat, cx, baseY + (baseH - 0.07) * 0.5, cz, 0, rotY, 0, true);
    batch.addBox(len + 0.07, 0.075, th + 0.09, capMat, cx, baseY + baseH - 0.032, cz, 0, rotY, 0, true);
    batch.addBox(len - 0.06, 0.042, 0.048, ironMat, cx, baseY + baseH + fenceH - 0.04, cz, 0, rotY, 0);
    batch.addBox(len - 0.06, 0.036, 0.045, ironMat, cx, baseY + baseH + 0.08, cz, 0, rotY, 0);
    const bars = Math.max(4, Math.floor(len / 0.16));
    for (let i = 1; i < bars; i++) {
      const t = i / bars;
      batch.addBox(0.024, fenceH - 0.06, 0.024, ironMat, x1 + dx * t, baseY + baseH + fenceH * 0.5, z1 + dz * t, 0, rotY, 0);
    }
    const piers = Math.max(2, Math.floor(len / 3.6) + 1);
    for (let i = 0; i < piers; i++) {
      const t = i / (piers - 1);
      batch.addBox(0.32, h + 0.06, th + 0.1, stoneMat, x1 + dx * t, baseY + (h + 0.06) * 0.5, z1 + dz * t, 0, rotY, 0, true);
      batch.addBox(0.38, 0.075, th + 0.16, capMat, x1 + dx * t, baseY + h + 0.095, z1 + dz * t, 0, rotY, 0);
    }
  } else if (style === 'wood') {
    const woodMat = mats.realWoodFence('#865f40');
    const postMat = mats.realWoodFence('#5d402a');
    const curbH = Math.min(0.28, h * 0.25);
    batch.addBox(len, curbH, th, mats.boundaryMasonry('ashlar_stone', '#9a948a'), cx, baseY + curbH * 0.5, cz, 0, rotY, 0);
    batch.addBox(len, Math.max(0.2, h - curbH - 0.06), 0.08, woodMat, cx, baseY + curbH + (h - curbH - 0.06) * 0.5, cz, 0, rotY, 0, true);
    batch.addBox(len, 0.06, 0.11, postMat, cx, baseY + curbH + 0.18, cz, 0, rotY, 0);
    batch.addBox(len, 0.06, 0.11, postMat, cx, baseY + h - 0.24, cz, 0, rotY, 0);
    if (params.hasCap || true) {
      batch.addBox(len + 0.08, 0.075, 0.18, postMat, cx, baseY + h - 0.03, cz, 0, rotY, 0, true);
    }
    const posts = Math.max(2, Math.floor(len / 2.1) + 1);
    for (let i = 0; i < posts; i++) {
      const t = i / (posts - 1);
      batch.addBox(0.125, h + 0.04, 0.14, postMat, x1 + dx * t, baseY + (h + 0.04) * 0.5, z1 + dz * t, 0, rotY, 0);
    }
  } else if (style === 'hedge') {
    const curbH = Math.min(0.28, h * 0.24);
    batch.addBox(len, curbH, Math.max(0.34, th + 0.12), mats.boundaryMasonry('ashlar_stone', '#a49e92'), cx, baseY + curbH * 0.5, cz, 0, rotY, 0);
    batch.addBox(len, Math.max(0.25, h - curbH + 0.04), Math.max(0.48, th + 0.26), mats.foliageLeaves('#437d3a', '#295628', '#68a64d', 'hedgeEdit'), cx, baseY + curbH + (h - curbH) * 0.5, cz, 0, rotY, 0, true);
  } else {
    // Iron fence on dressed stone plinth
    const ironMat = mats.toon('#2a2f36', 'ironFence');
    const plinthH = Math.min(0.42, h * 0.34);
    batch.addBox(len, plinthH, th + 0.04, mats.boundaryMasonry('ashlar_stone'), cx, baseY + plinthH * 0.5, cz, 0, rotY, 0, true);
    batch.addBox(len, 0.05, 0.05, ironMat, cx, baseY + h - 0.05, cz, 0, rotY, 0);
    batch.addBox(len, 0.05, 0.05, ironMat, cx, baseY + plinthH + 0.09, cz, 0, rotY, 0);
    const bars = Math.max(3, Math.floor(len / 0.18));
    const barH = Math.max(0.2, h - plinthH);
    for (let i = 0; i <= bars; i++) {
      const t = i / bars;
      batch.addBox(0.03, barH, 0.03, ironMat, x1 + dx * t, baseY + plinthH + barH * 0.5, z1 + dz * t, 0, rotY, 0);
    }
    if (params.hasCap) {
      batch.addBox(0.26, h + 0.1, 0.26, mats.boundaryMasonry('ashlar_stone'), x1, baseY + (h + 0.1) * 0.5, z1, 0, rotY, 0);
      batch.addBox(0.26, h + 0.1, 0.26, mats.boundaryMasonry('ashlar_stone'), x2, baseY + (h + 0.1) * 0.5, z2, 0, rotY, 0);
    }
  }

  addWallBaseGreeneryAndPots(batch, mats, {
    x1,
    z1,
    x2,
    z2,
    baseY,
    thickness: style === 'hedge' ? Math.max(0.48, th) : th + 0.06,
    side: 1,
  });

  pushSegmentColliders(x1, z1, x2, z2, baseY, baseY + h, style === 'hedge' ? Math.max(0.45, th) : th, colliders);
}

/**
 * Builds the entire standalone/drawn walls chunk + exact colliders (broken at gates & doors!).
 */
export function buildWallsChunk(
  objects: MapObject[],
  mats: MaterialLibrary
): { group: THREE.Group; collidersById: Map<string, ColliderBox[]> } {
  const batch = new GeometryBatcher();
  const collidersById = new Map<string, ColliderBox[]>();

  for (const obj of objects) {
    if (obj.kind !== 'wall' || !obj.wall) continue;
    const w = obj.wall;
    const wallCols: ColliderBox[] = [];
    const dx = w.x2 - w.x1;
    const dz = w.z2 - w.z1;
    const totalLen = Math.hypot(dx, dz);
    if (totalLen < 0.2) {
      collidersById.set(obj.id, wallCols);
      continue;
    }
    const ux = dx / totalLen;
    const uz = dz / totalLen;
    const rotY = -Math.atan2(dz, dx);

    const openings = [...(w.openings || [])].sort((a, b) => a.offset - b.offset);
    let cursor = 0;
    const scaledParams: WallObjectParams = {
      ...w,
      height: w.height * obj.scaleY,
      thickness: w.thickness * obj.scaleZ,
    };

    for (const op of openings) {
      const start = Math.max(cursor + 0.1, Math.min(totalLen - 0.3, op.offset - op.width * 0.5));
      const end = Math.max(start + 0.3, Math.min(totalLen - 0.1, op.offset + op.width * 0.5));
      if (start - cursor > 0.2) {
        addEditableWallSpan(
          batch,
          mats,
          w.x1 + ux * cursor,
          w.z1 + uz * cursor,
          w.x1 + ux * start,
          w.z1 + uz * start,
          obj.y,
          scaledParams,
          wallCols
        );
      }

      // Render gate pillars or doorway frame at the opening (walkable!)
      const p1x = w.x1 + ux * start;
      const p1z = w.z1 + uz * start;
      const p2x = w.x1 + ux * end;
      const p2z = w.z1 + uz * end;
      const pH = scaledParams.height + (op.type === 'gate' ? 0.22 : 0.08);
      const pillarMat = mats.toon(op.type === 'gate' ? PALETTE.blockCap : PALETTE.woodDark, 'openingPillar');
      const pSize = op.type === 'gate' ? 0.32 : 0.18;
      batch.addBox(pSize, pH, pSize, pillarMat, p1x, obj.y + pH * 0.5, p1z, 0, rotY, 0, true);
      batch.addBox(pSize, pH, pSize, pillarMat, p2x, obj.y + pH * 0.5, p2z, 0, rotY, 0, true);

      if (op.type === 'gate') {
        // Gate cap tops & subtle open swinging iron leaf folded inward so passage stays open
        batch.addBox(pSize + 0.08, 0.09, pSize + 0.08, mats.toon('#7d7870'), p1x, obj.y + pH + 0.04, p1z, 0, rotY, 0);
        batch.addBox(pSize + 0.08, 0.09, pSize + 0.08, mats.toon('#7d7870'), p2x, obj.y + pH + 0.04, p2z, 0, rotY, 0);
      } else {
        // Doorway overhead lintel beam (if wall is tall enough)
        if (scaledParams.height >= 1.9) {
          const midX = (p1x + p2x) * 0.5;
          const midZ = (p1z + p2z) * 0.5;
          batch.addBox(end - start + 0.18, 0.16, pSize + 0.06, pillarMat, midX, obj.y + pH - 0.06, midZ, 0, rotY, 0, true);
        }
      }
      cursor = end;
    }

    if (totalLen - cursor > 0.2) {
      addEditableWallSpan(
        batch,
        mats,
        w.x1 + ux * cursor,
        w.z1 + uz * cursor,
        w.x2,
        w.z2,
        obj.y,
        scaledParams,
        wallCols
      );
    }

    collidersById.set(obj.id, wallCols);
  }

  return { group: batch.build(mats, true, true), collidersById };
}

/**
 * Sculpted gnarly root-and-bark trunk geometry (Y: 0..1) with deep organic bark fluting & buttress root knuckles.
 */
function createFlaredTrunkGeometry(): THREE.BufferGeometry {
  const geo = new THREE.CylinderGeometry(0.42, 1.0, 1.0, 12, 7, false);
  geo.translate(0, 0.5, 0);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let vx = pos.getX(i);
    const vy = pos.getY(i);
    let vz = pos.getZ(i);
    const ang = Math.atan2(vz, vx);
    // Pronounced buttress root knuckles near ground + gnarly organic bark fluting + natural S-crook
    const rootFlare =
      vy < 0.34
        ? 1.0 + Math.pow((0.34 - vy) / 0.34, 1.65) * (0.58 + 0.28 * Math.cos(ang * 5 + 0.4) + 0.14 * Math.sin(ang * 3))
        : 1.0;
    const barkRib = 1.0 + Math.sin(ang * 7 + vy * 5.2) * 0.085 + Math.cos(ang * 11 - vy * 3.8) * 0.045;
    const upperSwell = vy > 0.78 ? 1.0 + (vy - 0.78) * 0.38 : 1.0;
    const crookX = Math.sin(vy * Math.PI * 1.15) * 0.17 + Math.sin(vy * Math.PI * 2.3) * 0.045;
    const crookZ = Math.cos(vy * Math.PI * 0.9) * 0.08 - 0.08;
    vx = vx * rootFlare * barkRib * upperSwell + crookX;
    vz = vz * rootFlare * barkRib * upperSwell + crookZ;
    pos.setXYZ(i, vx, vy, vz);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Organic gnarled tapered wooden branch geometry (Y: 0..1 from pivot base to tip) with natural crook & bark irregularity.
 */
function createBranchGeometry(): THREE.BufferGeometry {
  const geo = new THREE.CylinderGeometry(0.32, 0.96, 1.0, 8, 5, false);
  geo.translate(0, 0.5, 0);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vy = pos.getY(i);
    const vz = pos.getZ(i);
    const ang = Math.atan2(vz, vx);
    const gnarl = 1.0 + Math.sin(ang * 5 + vy * 6.5) * 0.095;
    const elbowX = Math.sin(vy * Math.PI * 1.1) * 0.15 + Math.sin(vy * Math.PI * 2.4) * 0.05;
    const elbowZ = Math.sin(vy * Math.PI * 1.7) * 0.07;
    pos.setXYZ(i, vx * gnarl + elbowX, vy, vz * gnarl + elbowZ);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Curved alpha-cutout botanical leaf-spray cluster geometry (12 intersecting cupped leaf cards
 * with spherical-blended normals — crisp individual leaves & dappled shadows, ZERO Minecraft boxes!).
 */
function createOrganicCanopyGeometry(): THREE.BufferGeometry {
  return createBotanicalLeafClusterGeometry();
}

/**
 * Layered horizontal Japanese Kuromatsu pine-needle fan spray geometry.
 */
function createPinePadGeometry(): THREE.BufferGeometry {
  return createPineNeedleFanGeometry();
}

/**
 * Feathery layered conifer frond tier geometry (Japanese Sugi cedar & Hinoki cypress).
 */
function createConiferBoughGeometry(): THREE.BufferGeometry {
  return createCedarFrondClusterGeometry();
}

/**
 * Segmented Japanese bamboo culm with raised internode rings (Y: 0..1).
 */
function createBambooCulmGeometry(): THREE.BufferGeometry {
  const geo = new THREE.CylinderGeometry(0.76, 1.0, 1.0, 7, 6, false);
  geo.translate(0, 0.5, 0);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vy = pos.getY(i);
    const vz = pos.getZ(i);
    const nodeRing = Math.abs((vy * 5.0) % 1.0 - 0.5) < 0.09 ? 1.14 : 1.0;
    const sway = Math.pow(vy, 1.6) * 0.22;
    pos.setXYZ(i, vx * nodeRing + sway, vy, vz * nodeRing);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds the entire instanced Vegetation chunk with lush, multi-species Studio Ghibli / Doraemon
 * 3D anime trees: flared trunks, forked V-branches, 3-tone layered cel-shaded canopies,
 * cherry blossoms, persimmon fruits, cloud-pruned pines, scalloped cedars, and crisp 3D anime ink outlines.
 */
export function buildVegetationChunk(
  objects: MapObject[],
  mats: MaterialLibrary
): THREE.Group {
  interface InstT {
    x: number;
    y: number;
    z: number;
    sx: number;
    sy: number;
    sz: number;
    rx?: number;
    ry: number;
    rz?: number;
  }

  // Species-specific realistic bark & wood layers (no flat plastic trunks!)
  const trunksWarm: InstT[] = [];
  const trunksDark: InstT[] = []; // Kuromatsu Black Pine
  const trunksCedar: InstT[] = []; // Sugi Cedar / Hinoki Cypress
  const trunksCherry: InstT[] = []; // Sakura lenticel bark
  const branchesWarm: InstT[] = [];
  const branchesDark: InstT[] = [];
  const branchesCherry: InstT[] = [];
  const bambooStalks: InstT[] = [];

  // 3-Tone Broadleaf Foliage (Shadowed lower -> Vibrant mid -> Sunlit crown)
  const leafShadow: InstT[] = [];
  const leafMid: InstT[] = [];
  const leafSun: InstT[] = [];

  // Oak / Camphor rich emerald-lime tones
  const oakShadow: InstT[] = [];
  const oakMid: InstT[] = [];
  const oakSun: InstT[] = [];

  // Sunlit Maple / Golden Ginkgo tones
  const mapleMid: InstT[] = [];
  const mapleSun: InstT[] = [];
  const autumnCrimson: InstT[] = [];

  // Sakura Cherry Blossom (3-tone rose shadow -> pastel pink -> sunlit cream-pink)
  const cherryShadow: InstT[] = [];
  const cherryMid: InstT[] = [];
  const cherrySun: InstT[] = [];

  // Evergreen Conifers & Cloud Pines
  const pinePadsDark: InstT[] = [];
  const pinePadsMid: InstT[] = [];
  const cedarDark: InstT[] = [];
  const cedarSun: InstT[] = [];
  const cypressSpires: InstT[] = [];
  const bambooLeaves: InstT[] = [];

  // Bushes, Persimmon Fruits & Garden Flowers
  const bushesDark: InstT[] = [];
  const bushesSun: InstT[] = [];
  const persimmons: InstT[] = [];
  const flowersPink: InstT[] = [];
  const flowersYellow: InstT[] = [];
  const flowersRed: InstT[] = [];

  const pushForkedBranches = (
    target: InstT[],
    x: number,
    baseY: number,
    z: number,
    sx: number,
    sy: number,
    sz: number,
    rotY: number,
    count: number,
    lenMul = 1.0,
    tilt = 0.68
  ) => {
    const sAvg = (sx + sz) * 0.5;
    for (let bi = 0; bi < count; bi++) {
      const ang = rotY + (bi * Math.PI * 2) / count + 0.35 + ((bi % 2) * 0.16 - 0.08);
      const bLen = (1.18 + (bi % 2) * 0.28) * sy * lenMul;
      const bRad = 0.115 * sAvg;
      const startY = baseY + (bi % 3) * 0.14 * sy;
      const startX = x + Math.cos(ang) * 0.07 * sx;
      const startZ = z + Math.sin(ang) * 0.07 * sz;
      const bTilt = tilt + (bi % 2) * 0.12;
      target.push({
        x: startX,
        y: startY,
        z: startZ,
        sx: bRad,
        sy: bLen,
        sz: bRad,
        rx: Math.sin(ang) * bTilt,
        ry: ang,
        rz: -Math.cos(ang) * bTilt,
      });

      // Secondary forked twig splitting off halfway up each main limb so branches peek visibly through leaves!
      const forkDist = bLen * 0.62;
      const forkX = startX + Math.cos(ang) * Math.sin(bTilt) * forkDist;
      const forkY = startY + Math.cos(bTilt) * forkDist;
      const forkZ = startZ + Math.sin(ang) * Math.sin(bTilt) * forkDist;
      for (const side of [-1, 1]) {
        const subAng = ang + side * 0.58;
        const subTilt = Math.min(1.12, bTilt + 0.16);
        target.push({
          x: forkX,
          y: forkY,
          z: forkZ,
          sx: bRad * 0.56,
          sy: bLen * 0.56,
          sz: bRad * 0.56,
          rx: Math.sin(subAng) * subTilt,
          ry: subAng,
          rz: -Math.cos(subAng) * subTilt,
        });
      }
    }
  };

  for (const obj of objects) {
    if (obj.kind !== 'tree' || !obj.tree) continue;
    const { subtype, baseScale } = obj.tree;
    const sx = baseScale * obj.scaleX;
    const sy = baseScale * obj.scaleY;
    const sz = baseScale * obj.scaleZ;
    const sAvg = (sx + sz) * 0.5;
    const { x, y, z, rotY } = obj;

    // Deterministic species/silhouette hash from world coordinates
    const seed = Math.abs(Math.sin(x * 12.9898 + z * 78.233) * 43758.5453);
    const frac = seed - Math.floor(seed);

    if (subtype === 'bush') {
      const r0 = rotY || frac * Math.PI * 2;
      bushesDark.push({ x, y: y + 0.36 * sy, z, sx: 0.78 * sx, sy: 0.48 * sy, sz: 0.78 * sz, ry: r0 });
      bushesSun.push({
        x: x + Math.cos(r0) * 0.18 * sx,
        y: y + 0.58 * sy,
        z: z + Math.sin(r0) * 0.18 * sz,
        sx: 0.52 * sx,
        sy: 0.36 * sy,
        sz: 0.52 * sz,
        ry: r0 + 1.1,
      });
      continue;
    }

    if (subtype === 'flower_pink' || subtype === 'flower_yellow' || subtype === 'flower_red') {
      const r0 = rotY || frac * Math.PI * 2;
      // Leafy base + bright blossom crown
      bushesDark.push({ x, y: y + 0.14 * sy, z, sx: 0.32 * sx, sy: 0.18 * sy, sz: 0.32 * sz, ry: r0 });
      const item: InstT = {
        x,
        y: y + 0.25 * sy,
        z,
        sx: 0.28 * sx,
        sy: 0.22 * sy,
        sz: 0.28 * sz,
        ry: r0,
      };
      if (subtype === 'flower_pink') flowersPink.push(item);
      else if (subtype === 'flower_yellow') flowersYellow.push(item);
      else flowersRed.push(item);
      continue;
    }

    if (subtype === 'bamboo') {
      const offsets: Array<[number, number, number]> = [
        [0, 0, 1.02],
        [0.36 * sx, 0.24 * sz, 0.88],
        [-0.3 * sx, -0.22 * sz, 0.94],
        [0.14 * sx, -0.34 * sz, 0.8],
      ];
      const cosR = Math.cos(rotY);
      const sinR = Math.sin(rotY);
      for (let bi = 0; bi < offsets.length; bi++) {
        const [ox, oz, hMul] = offsets[bi];
        const bx = x + ox * cosR - oz * sinR;
        const bz = z + ox * sinR + oz * cosR;
        const h = 4.35 * sy * hMul;
        bambooStalks.push({
          x: bx,
          y,
          z: bz,
          sx: 0.08 * sx,
          sy: h,
          sz: 0.08 * sz,
          ry: rotY + bi * 1.4,
        });
        bambooLeaves.push({
          x: bx + (bi - 1.5) * 0.18 * sx,
          y: y + h * 0.86,
          z: bz + (bi % 2 === 0 ? 0.14 : -0.14) * sz,
          sx: 0.92 * sx,
          sy: 0.44 * sy,
          sz: 0.92 * sz,
          ry: rotY + bi * 2.1,
        });
        bambooLeaves.push({
          x: bx + 0.12 * sx,
          y: y + h * 1.02,
          z: bz,
          sx: 0.66 * sx,
          sy: 0.36 * sy,
          sz: 0.66 * sz,
          ry: rotY + bi * 1.3 + 0.6,
        });
      }
      continue;
    }

    const c1 = Math.cos(rotY);
    const s1 = Math.sin(rotY);
    const c2 = Math.cos(rotY + 2.09);
    const s2 = Math.sin(rotY + 2.09);
    const c3 = Math.cos(rotY + 4.18);
    const s3 = Math.sin(rotY + 4.18);

    // Helper to populate airy, multi-cluster natural leafy canopies perched over visible branches
    const pushLeafyCrown = (
      lowArr: InstT[],
      midArr: InstT[],
      sunArr: InstT[],
      baseH: number,
      spread: number,
      crownScale: number
    ) => {
      // Lower shaded leafy boughs around limb undersides (leaving trunk fork visible!)
      for (let k = 0; k < 3; k++) {
        const a = rotY + k * 2.094 + 0.3;
        lowArr.push({
          x: x + Math.cos(a) * spread * 0.62 * sAvg,
          y: y + (baseH + 0.15 + (k % 2) * 0.16) * sy,
          z: z + Math.sin(a) * spread * 0.62 * sAvg,
          sx: (1.08 + (k % 2) * 0.14) * crownScale * sx,
          sy: 0.78 * crownScale * sy,
          sz: (1.04 + ((k + 1) % 2) * 0.14) * crownScale * sz,
          ry: a + 0.7,
        });
      }
      // Mid-tier spreading leafy branch-tip sprays (5 organic asymmetric clusters)
      for (let k = 0; k < 5; k++) {
        const a = rotY + k * 1.256 + 0.15;
        const r = spread * (0.88 + (k % 2) * 0.22) * sAvg;
        midArr.push({
          x: x + Math.cos(a) * r,
          y: y + (baseH + 0.52 + (k % 3) * 0.18) * sy,
          z: z + Math.sin(a) * r,
          sx: (0.94 + (k % 2) * 0.16) * crownScale * sx,
          sy: (0.74 + (k % 3) * 0.08) * crownScale * sy,
          sz: (0.92 + ((k + 1) % 2) * 0.14) * crownScale * sz,
          rx: Math.sin(a) * 0.14,
          ry: a + 1.4,
          rz: -Math.cos(a) * 0.14,
        });
      }
      // Upper sunlit leafy crown sprigs (4 dappled sunlit clusters catching golden sunlight)
      for (let k = 0; k < 4; k++) {
        const a = rotY + k * 1.57 + 0.65;
        const r = k === 0 ? spread * 0.18 * sAvg : spread * 0.52 * sAvg;
        const topY = k === 0 ? baseH + 1.32 : baseH + 1.02 + (k % 2) * 0.18;
        sunArr.push({
          x: x + Math.cos(a) * r,
          y: y + topY * sy,
          z: z + Math.sin(a) * r,
          sx: (k === 0 ? 1.02 : 0.82) * crownScale * sx,
          sy: (k === 0 ? 0.80 : 0.66) * crownScale * sy,
          sz: (k === 0 ? 0.98 : 0.80) * crownScale * sz,
          ry: a + 2.1,
        });
      }
    };

    if (subtype === 'round') {
      // Natural branched neighborhood broadleaf trees (Keyaki Zelkova / Camphor / Persimmon / Ginkgo)
      const trunkH = 2.25 * sy;
      const trunkR = 0.24 * sx;
      trunksWarm.push({ x, y, z, sx: trunkR, sy: trunkH, sz: trunkR, ry: rotY });
      pushForkedBranches(branchesWarm, x, y + trunkH * 0.66, z, sx, sy, sz, rotY, 4, 1.15, 0.72);

      const isGinkgo = frac >= 0.88;
      const isPersimmon = frac >= 0.72 && frac < 0.88;
      const isCamphor = frac >= 0.46 && frac < 0.72;

      const lowArr = isCamphor ? oakShadow : leafShadow;
      const midArr = isGinkgo ? mapleMid : isCamphor ? oakMid : leafMid;
      const sunArr = isGinkgo ? mapleSun : isCamphor ? oakSun : leafSun;

      pushLeafyCrown(lowArr, midArr, sunArr, 2.45, 1.16, 1.0);

      if (isPersimmon) {
        // Scattered bright orange Japanese persimmon fruits nestled in the foliage!
        for (let fi = 0; fi < 5; fi++) {
          const fa = rotY + fi * 1.26;
          persimmons.push({
            x: x + Math.cos(fa) * 1.22 * sAvg,
            y: y + (2.75 + (fi % 3) * 0.28) * sy,
            z: z + Math.sin(fa) * 1.22 * sAvg,
            sx: 0.11 * sx,
            sy: 0.1 * sy,
            sz: 0.11 * sz,
            ry: fa,
          });
        }
      }
    } else if (subtype === 'oak') {
      // Grand sunlit broadleaf Japanese Oak — wide gnarled trunk + 5 spreading limbs + rich layered leafy canopy
      const trunkH = 2.18 * sy;
      const trunkR = 0.30 * sx;
      trunksWarm.push({ x, y, z, sx: trunkR, sy: trunkH, sz: trunkR, ry: rotY });
      pushForkedBranches(branchesWarm, x, y + trunkH * 0.64, z, sx, sy, sz, rotY, 5, 1.32, 0.78);
      pushLeafyCrown(oakShadow, oakMid, oakSun, 2.48, 1.38, 1.14);
    } else if (subtype === 'maple') {
      // Japanese Momiji Maple — graceful visible forked limbs + airy bright leafy sprays
      const trunkH = 2.15 * sy;
      trunksWarm.push({ x, y, z, sx: 0.21 * sx, sy: trunkH, sz: 0.21 * sz, ry: rotY });
      pushForkedBranches(branchesWarm, x, y + trunkH * 0.66, z, sx, sy, sz, rotY, 4, 1.18, 0.76);

      const isAutumnAccent = frac > 0.74;
      const midTarget = isAutumnAccent ? autumnCrimson : mapleMid;
      pushLeafyCrown(leafShadow, midTarget, mapleSun, 2.42, 1.12, 0.94);
    } else if (subtype === 'cedar') {
      // Japanese Sugi Cedar — fibrous reddish cedar bark + 5 scalloped evergreen frond tiers
      const trunkH = 2.8 * sy;
      trunksCedar.push({ x, y, z, sx: 0.24 * sx, sy: trunkH, sz: 0.24 * sz, ry: rotY });
      cedarDark.push({ x, y: y + 1.98 * sy, z, sx: 1.46 * sx, sy: 1.52 * sy, sz: 1.46 * sz, ry: rotY });
      cedarDark.push({ x, y: y + 2.86 * sy, z, sx: 1.22 * sx, sy: 1.42 * sy, sz: 1.22 * sz, ry: rotY + 0.55 });
      cedarSun.push({ x, y: y + 3.68 * sy, z, sx: 0.96 * sx, sy: 1.3 * sy, sz: 0.96 * sz, ry: rotY + 1.1 });
      cedarSun.push({ x, y: y + 4.42 * sy, z, sx: 0.7 * sx, sy: 1.15 * sy, sz: 0.7 * sz, ry: rotY + 1.65 });
      cedarSun.push({ x, y: y + 5.05 * sy, z, sx: 0.44 * sx, sy: 0.95 * sy, sz: 0.44 * sz, ry: rotY + 2.2 });
    } else if (subtype === 'cypress') {
      // Slender sculpted Japanese Hinoki Cypress — fibrous cedar bark + 3 tapered frond tiers
      const trunkH = 2.35 * sy;
      trunksCedar.push({ x, y, z, sx: 0.18 * sx, sy: trunkH, sz: 0.18 * sz, ry: rotY });
      cypressSpires.push({ x, y: y + 2.15 * sy, z, sx: 0.96 * sx, sy: 2.05 * sy, sz: 0.96 * sz, ry: rotY });
      cypressSpires.push({ x, y: y + 3.28 * sy, z, sx: 0.76 * sx, sy: 1.85 * sy, sz: 0.76 * sz, ry: rotY + 0.8 });
      cedarSun.push({ x, y: y + 4.28 * sy, z, sx: 0.52 * sx, sy: 1.48 * sy, sz: 0.52 * sz, ry: rotY + 1.6 });
    } else if (subtype === 'cone') {
      // Multi-tiered sculpted hillside conifer
      const trunkH = 2.15 * sy;
      trunksCedar.push({ x, y, z, sx: 0.22 * sx, sy: trunkH, sz: 0.22 * sz, ry: rotY });
      cedarDark.push({ x, y: y + 2.05 * sy, z, sx: 1.28 * sx, sy: 1.7 * sy, sz: 1.28 * sz, ry: rotY });
      cedarSun.push({ x, y: y + 3.15 * sy, z, sx: 0.94 * sx, sy: 1.55 * sy, sz: 0.94 * sz, ry: rotY + 0.9 });
      cedarSun.push({ x, y: y + 4.05 * sy, z, sx: 0.58 * sx, sy: 1.2 * sy, sz: 0.58 * sz, ry: rotY + 1.8 });
    } else if (subtype === 'pine') {
      // Iconic Japanese Kuromatsu (Black Pine) — scaly pine bark, spreading crooked limbs + terraced needle sprays!
      const trunkH = 2.35 * sy;
      trunksDark.push({ x, y, z, sx: 0.25 * sx, sy: trunkH, sz: 0.25 * sz, ry: rotY });
      pushForkedBranches(branchesDark, x, y + trunkH * 0.66, z, sx, sy, sz, rotY, 4, 1.32, 0.94);

      pinePadsDark.push({ x: x + c1 * 1.12 * sAvg, y: y + 2.42 * sy, z: z + s1 * 1.12 * sAvg, sx: 1.18 * sx, sy: 0.95 * sy, sz: 1.18 * sz, ry: rotY });
      pinePadsDark.push({ x: x + c2 * 1.05 * sAvg, y: y + 2.78 * sy, z: z + s2 * 1.05 * sAvg, sx: 1.12 * sx, sy: 0.90 * sy, sz: 1.12 * sz, ry: rotY + 1.4 });
      pinePadsMid.push({ x: x + c3 * 0.96 * sAvg, y: y + 3.16 * sy, z: z + s3 * 0.96 * sAvg, sx: 1.06 * sx, sy: 0.88 * sy, sz: 1.06 * sz, ry: rotY + 2.6 });
      pinePadsMid.push({ x: x - c1 * 0.62 * sAvg, y: y + 3.54 * sy, z: z - s1 * 0.62 * sAvg, sx: 1.02 * sx, sy: 0.84 * sy, sz: 1.02 * sz, ry: rotY + 0.7 });
      pinePadsMid.push({ x: x + c1 * 0.22 * sAvg, y: y + 4.08 * sy, z: z + s1 * 0.22 * sAvg, sx: 0.92 * sx, sy: 0.78 * sy, sz: 0.92 * sz, ry: rotY + 2.0 });
    } else {
      // Japanese Somei-Yoshino Sakura Cherry Blossom — horizontal lenticel cherry bark, wide forked limbs + dense blossoms!
      const trunkH = 2.22 * sy;
      trunksCherry.push({ x, y, z, sx: 0.26 * sx, sy: trunkH, sz: 0.26 * sz, ry: rotY });
      pushForkedBranches(branchesCherry, x, y + trunkH * 0.64, z, sx, sy, sz, rotY, 5, 1.25, 0.76);
      pushLeafyCrown(cherryShadow, cherryMid, cherrySun, 2.48, 1.28, 1.08);
    }
  }

  const group = new THREE.Group();
  const dummy = new THREE.Object3D();

  const emitInstanced = (
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    items: InstT[],
    castShadow: boolean,
    _withOutline = false
  ) => {
    if (items.length === 0) {
      geo.dispose();
      return;
    }
    const mesh = new THREE.InstancedMesh(geo, mat, items.length);
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;
    mesh.userData.__skipAnimeOutline = true;
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      dummy.position.set(it.x, it.y, it.z);
      dummy.rotation.set(it.rx ?? 0, it.ry, it.rz ?? 0);
      dummy.scale.set(it.sx, it.sy, it.sz);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
    group.add(mesh);
  };

  const trunkGeo = createFlaredTrunkGeometry();
  const branchGeo = createBranchGeometry();
  const canopyGeo = createOrganicCanopyGeometry();
  const pinePadGeo = createPinePadGeometry();
  const coniferGeo = createConiferBoughGeometry();
  const bambooGeo = createBambooCulmGeometry();
  const flowerGeo = new THREE.DodecahedronGeometry(1.0, 0);
  const fruitGeo = new THREE.IcosahedronGeometry(1.0, 1);

  // Realistic fissured matte bark & branches + bold anime ink outlines on every trunk, limb, and fruit!
  const barkBroadleaf = mats.treeBark('broadleaf');
  const barkPine = mats.treeBark('dark_pine');
  const barkCedar = mats.treeBark('cedar');
  const barkCherry = mats.treeBark('cherry');
  emitInstanced(trunkGeo, barkBroadleaf, trunksWarm, true, true);
  emitInstanced(trunkGeo.clone(), barkPine, trunksDark, true, true);
  emitInstanced(trunkGeo.clone(), barkCedar, trunksCedar, true, true);
  emitInstanced(trunkGeo.clone(), barkCherry, trunksCherry, true, true);
  // Branches & sunlit canopy highlight puffs skip shadow-map passes (primary dark canopy + trunks already cast rich full tree shadows!)
  emitInstanced(branchGeo, barkBroadleaf, branchesWarm, false, true);
  emitInstanced(branchGeo.clone(), barkPine, branchesDark, false, true);
  emitInstanced(branchGeo.clone(), barkCherry, branchesCherry, false, true);
  emitInstanced(bambooGeo, mats.toon('#6eb04d', 'bambooStalkGrass'), bambooStalks, false, true);

  // 1. Japanese Zelkova (Keyaki) — crisp veined serrated elliptical leaves (3 sunlit layers)
  emitInstanced(canopyGeo, mats.botanicalFoliage('zelkova', 'dark'), leafShadow, true, false);
  emitInstanced(canopyGeo.clone(), mats.botanicalFoliage('zelkova', 'mid'), leafMid, false, false);
  emitInstanced(canopyGeo.clone(), mats.botanicalFoliage('zelkova', 'sun'), leafSun, false, false);

  // 2. Japanese Oak / Camphor — broad veined deep-to-emerald leaves (3 sunlit layers)
  emitInstanced(canopyGeo.clone(), mats.botanicalFoliage('oak', 'dark'), oakShadow, true, false);
  emitInstanced(canopyGeo.clone(), mats.botanicalFoliage('oak', 'mid'), oakMid, false, false);
  emitInstanced(canopyGeo.clone(), mats.botanicalFoliage('oak', 'sun'), oakSun, false, false);

  // 3. Japanese Maple (Momiji) — distinct 5-lobed palmate star leaves (green summer & crimson autumn)
  emitInstanced(canopyGeo.clone(), mats.botanicalFoliage('maple', 'mid'), mapleMid, true, false);
  emitInstanced(canopyGeo.clone(), mats.botanicalFoliage('maple', 'sun'), mapleSun, false, false);
  emitInstanced(canopyGeo.clone(), mats.botanicalFoliage('maple_red', 'mid'), autumnCrimson, true, false);

  // 4. Japanese Sakura (Cherry Blossom) — 5-petal pink blossoms + fresh spring leaves
  emitInstanced(canopyGeo.clone(), mats.botanicalFoliage('sakura', 'dark'), cherryShadow, true, false);
  emitInstanced(canopyGeo.clone(), mats.botanicalFoliage('sakura', 'mid'), cherryMid, false, false);
  emitInstanced(canopyGeo.clone(), mats.botanicalFoliage('sakura', 'sun'), cherrySun, false, false);

  // 5. Japanese Kuromatsu Black Pine (radiating needle sunbursts), 6. Sugi Cedar & Hinoki Cypress (feathery fronds) + Bamboo lance leaves
  emitInstanced(pinePadGeo, mats.botanicalFoliage('pine', 'dark'), pinePadsDark, true, false);
  emitInstanced(pinePadGeo.clone(), mats.botanicalFoliage('pine', 'mid'), pinePadsMid, false, false);
  emitInstanced(coniferGeo, mats.botanicalFoliage('cedar', 'dark'), cedarDark, true, false);
  emitInstanced(coniferGeo.clone(), mats.botanicalFoliage('cedar', 'mid'), cedarSun, false, false);
  emitInstanced(coniferGeo.clone(), mats.botanicalFoliage('cedar', 'sun'), cypressSpires, true, false);
  emitInstanced(pinePadGeo.clone(), mats.botanicalFoliage('bamboo', 'mid'), bambooLeaves, false, false);

  // Lush Botanical Bushes, Persimmon Fruits & Garden Flowers
  emitInstanced(canopyGeo.clone(), mats.botanicalFoliage('bush', 'dark'), bushesDark, false, false);
  emitInstanced(canopyGeo.clone(), mats.botanicalFoliage('bush', 'sun'), bushesSun, false, false);
  emitInstanced(fruitGeo, mats.toon('#ee7b2f', 'persimmonFruit'), persimmons, false, true);
  emitInstanced(flowerGeo, mats.toon('#f285a8', 'flowerPink'), flowersPink, false, true);
  emitInstanced(flowerGeo.clone(), mats.toon('#f5d04c', 'flowerYellow'), flowersYellow, false, true);
  emitInstanced(flowerGeo.clone(), mats.toon('#e45555', 'flowerRed'), flowersRed, false, true);

  return group;
}

/**
 * Strips any auto-generated BackSide anime outline mesh from a built GeometryBatcher group
 * and marks all remaining solid meshes so downstream passes never re-attach ink outlines.
 */
function stripBatchOutlines(group: THREE.Group): THREE.Group {
  for (let i = group.children.length - 1; i >= 0; i--) {
    const child = group.children[i];
    if (child.userData?.__animeOutline) {
      if (child instanceof THREE.Mesh) child.geometry.dispose();
      group.remove(child);
    } else if (child instanceof THREE.Mesh) {
      child.userData.__skipAnimeOutline = true;
    }
  }
  return group;
}

/**
 * Adds a sleek Japanese residential cobra-head streetlamp fixture extending along local +X
 * rotated around Y by `yaw` (no BackSide cartoon outlines).
 */
function addCobraHeadLamp(
  batch: GeometryBatcher,
  mountMat: THREE.Material,
  hoodMat: THREE.Material,
  trimMat: THREE.Material,
  lensMat: THREE.Material,
  originX: number,
  originY: number,
  originZ: number,
  yaw: number,
  armLen: number,
  armRise: number,
  withStrut: boolean
): void {
  const pushLocal = (
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    tx = 0,
    ty = 0,
    tz = 0,
    rz = 0
  ) => {
    if (rz !== 0) geo.rotateZ(rz);
    if (tx !== 0 || ty !== 0 || tz !== 0) geo.translate(tx, ty, tz);
    geo.rotateY(yaw);
    batch.add(geo, mat, originX, originY, originZ, 0, 0, 0, false);
  };

  // Mounting clamp plate flush to pole + hex mounting bolts
  if (withStrut) {
    pushLocal(new THREE.BoxGeometry(0.038, 0.38, 0.12), trimMat, 0.012, -0.11, 0);
    for (const by of [0.025, -0.245]) {
      for (const bz of [-0.038, 0.038]) {
        const boltGeo = new THREE.CylinderGeometry(0.011, 0.011, 0.024, 6);
        boltGeo.rotateZ(Math.PI * 0.5);
        pushLocal(boltGeo, mountMat, 0.034, by, bz);
      }
    }
    // Lower gusset bracket pinning brace rod to plate
    pushLocal(new THREE.BoxGeometry(0.045, 0.055, 0.055), trimMat, 0.026, -0.26, 0);
  } else {
    pushLocal(new THREE.CylinderGeometry(0.058, 0.066, 0.12, 10), trimMat, 0, -0.02, 0);
    for (const bz of [-0.056, 0.056]) {
      const boltGeo = new THREE.CylinderGeometry(0.010, 0.010, 0.026, 6);
      boltGeo.rotateX(Math.PI * 0.5);
      pushLocal(boltGeo, mountMat, 0.01, -0.02, bz);
    }
  }

  // Smooth upswept tubular gooseneck arm
  const armCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.0, 0.0, 0),
    new THREE.Vector3(armLen * 0.28, armRise * 0.56, 0),
    new THREE.Vector3(armLen * 0.68, armRise * 0.98, 0),
    new THREE.Vector3(armLen, armRise, 0),
  ]);
  pushLocal(new THREE.TubeGeometry(armCurve, 14, 0.024, 8, false), mountMat);

  // Subtle lower diagonal brace rod on longer utility-pole bracket arms + clamp collar
  if (withStrut) {
    const braceStart = new THREE.Vector3(0.026, -0.26, 0);
    const braceEnd = new THREE.Vector3(armLen * 0.56, armRise * 0.84, 0);
    const braceDir = new THREE.Vector3().subVectors(braceEnd, braceStart);
    const braceLen = braceDir.length();
    const braceMid = new THREE.Vector3().addVectors(braceStart, braceEnd).multiplyScalar(0.5);
    const braceAngle = Math.atan2(braceDir.y, braceDir.x) - Math.PI * 0.5;
    pushLocal(
      new THREE.CylinderGeometry(0.012, 0.012, braceLen, 6),
      mountMat,
      braceMid.x,
      braceMid.y,
      0,
      braceAngle
    );
    // Clamping collar wrapping arm where brace attaches
    const collarGeo = new THREE.CylinderGeometry(0.032, 0.032, 0.05, 8);
    collarGeo.rotateZ(Math.PI * 0.5 + 0.28);
    pushLocal(collarGeo, trimMat, braceEnd.x, braceEnd.y + 0.018, 0);
  }

  // Sleek aerodynamic cobra-head housing pitched slightly downward for roadway throw
  const headPitch = -0.11;
  const hoodShape = new THREE.Shape();
  hoodShape.moveTo(-0.02, -0.02);
  hoodShape.lineTo(0.09, -0.024);
  hoodShape.lineTo(0.35, -0.014);
  hoodShape.quadraticCurveTo(0.39, -0.008, 0.378, 0.014);
  hoodShape.quadraticCurveTo(0.28, 0.062, 0.14, 0.056);
  hoodShape.quadraticCurveTo(0.03, 0.048, -0.02, 0.024);
  hoodShape.closePath();

  const hoodGeo = new THREE.ExtrudeGeometry(hoodShape, {
    depth: 0.142,
    bevelEnabled: true,
    bevelThickness: 0.016,
    bevelSize: 0.012,
    bevelSegments: 2,
    curveSegments: 10,
  });
  hoodGeo.translate(0, 0, -0.071);
  hoodGeo.rotateZ(headPitch);
  pushLocal(hoodGeo, hoodMat, armLen - 0.01, armRise, 0);

  // Dark anodized neck sleeve clamping hood to tubular arm + dual side clamp bolts
  const neckGeo = new THREE.CylinderGeometry(0.030, 0.034, 0.082, 10);
  neckGeo.rotateZ(Math.PI * 0.5 + headPitch);
  pushLocal(neckGeo, trimMat, armLen - 0.018, armRise + 0.002, 0);
  for (const bz of [-0.032, 0.032]) {
    const nbGeo = new THREE.CylinderGeometry(0.008, 0.008, 0.018, 6);
    nbGeo.rotateX(Math.PI * 0.5);
    nbGeo.rotateZ(headPitch);
    pushLocal(nbGeo, mountMat, armLen - 0.022, armRise + 0.002, bz);
  }

  // Top cooling rib cap + tiny photocell sensor nub
  const ribGeo = new THREE.BoxGeometry(0.17, 0.014, 0.068);
  ribGeo.rotateZ(headPitch);
  pushLocal(ribGeo, trimMat, armLen + 0.14, armRise + 0.056, 0);

  const sensorGeo = new THREE.CylinderGeometry(0.014, 0.015, 0.026, 8);
  sensorGeo.rotateZ(headPitch);
  pushLocal(sensorGeo, trimMat, armLen + 0.055, armRise + 0.062, 0);

  // Recessed anodized optical bezel rim framing the frosted warm diffuser lens underneath
  const addHeadBox = (
    w: number,
    h: number,
    d: number,
    mat: THREE.Material,
    lx: number,
    ly: number,
    lz: number
  ) => {
    const g = new THREE.BoxGeometry(w, h, d);
    g.translate(lx, ly, lz);
    g.rotateZ(headPitch);
    pushLocal(g, mat, armLen - 0.01, armRise, 0);
  };
  addHeadBox(0.24, 0.016, 0.016, trimMat, 0.22, -0.044, -0.060);
  addHeadBox(0.24, 0.016, 0.016, trimMat, 0.22, -0.044, 0.060);
  addHeadBox(0.020, 0.016, 0.136, trimMat, 0.105, -0.044, 0);
  addHeadBox(0.022, 0.016, 0.136, trimMat, 0.335, -0.044, 0);

  // Recessed frosted warm diffuser lens seated cleanly inside optical chamber bezel
  const lensGeo = new THREE.SphereGeometry(1.0, 12, 8);
  lensGeo.scale(0.112, 0.016, 0.052);
  lensGeo.translate(0.22, -0.041, 0);
  lensGeo.rotateZ(headPitch);
  pushLocal(lensGeo, lensMat, armLen - 0.01, armRise, 0);
}

/**
 * Builds all utility poles and sagging catenary power cables connecting poles in each chain.
 */
export function buildPolesChunk(
  objects: MapObject[],
  mats: MaterialLibrary
): { group: THREE.Group; collidersById: Map<string, ColliderBox[]> } {
  const group = new THREE.Group();
  const batch = new GeometryBatcher();
  const collidersById = new Map<string, ColliderBox[]>();

  const poleMat = mats.detailedConcrete('#8c8a83', 2);
  const footCollarMat = mats.detailedConcrete('#6c6a64', 1);
  const armMat = new THREE.MeshStandardMaterial({
    color: '#3b424a',
    metalness: 0.50,
    roughness: 0.62,
  });
  const galvSteelMat = new THREE.MeshStandardMaterial({
    color: '#889098',
    metalness: 0.65,
    roughness: 0.44,
  });
  const insMat = new THREE.MeshStandardMaterial({
    color: '#dce2e8',
    metalness: 0.08,
    roughness: 0.22,
  });
  const transMat = new THREE.MeshStandardMaterial({
    color: '#3f4750',
    metalness: 0.28,
    roughness: 0.72,
  });
  const transTrimMat = new THREE.MeshStandardMaterial({
    color: '#2f363e',
    metalness: 0.38,
    roughness: 0.68,
  });
  const transWeatherMat = new THREE.MeshStandardMaterial({
    color: '#4e4b45',
    metalness: 0.16,
    roughness: 0.88,
  });
  const transLabelMat = new THREE.MeshStandardMaterial({
    color: '#c6cacd',
    metalness: 0.06,
    roughness: 0.78,
  });
  const lampHoodMat = new THREE.MeshStandardMaterial({
    color: '#8f969e',
    metalness: 0.44,
    roughness: 0.52,
  });
  const lampLensMat = new THREE.MeshStandardMaterial({
    color: '#fff3d0',
    emissive: new THREE.Color('#ffd180'),
    emissiveIntensity: 0.75,
    roughness: 0.20,
    metalness: 0.04,
  });
  // Soft dark insulated Japanese overhead neighborhood cables (batched 4-sided tubes so WebGL never breaks them into 1px aliased lines)
  const wireMat = new THREE.MeshStandardMaterial({
    color: '#262a2f',
    roughness: 0.82,
    metalness: 0.10,
  });

  const wirePositions: number[] = [];
  const wireNormals: number[] = [];
  const wireIndices: number[] = [];
  const radialSegs = 4;
  const ringCos: number[] = [];
  const ringSin: number[] = [];
  for (let s = 0; s < radialSegs; s++) {
    const ang = (s / radialSegs) * Math.PI * 2;
    ringCos.push(Math.cos(ang));
    ringSin.push(Math.sin(ang));
  }

  const addCatenary = (
    ax: number,
    ay: number,
    az: number,
    bx: number,
    by: number,
    bz: number,
    sag = 0.58,
    radius = 0.016
  ) => {
    const segs = 14;
    const clampedSag = Math.max(0.48, Math.min(0.88, sag));
    const ptsX = new Float32Array(segs + 1);
    const ptsY = new Float32Array(segs + 1);
    const ptsZ = new Float32Array(segs + 1);
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      // Smooth parabolic catenary curve: 0 at poles, exact clampedSag at midpoint
      const drop = 4 * t * (1 - t) * clampedSag;
      ptsX[i] = ax + (bx - ax) * t;
      ptsY[i] = ay + (by - ay) * t - drop;
      ptsZ[i] = az + (bz - az) * t;
    }

    const baseVert = wirePositions.length / 3;
    for (let i = 0; i <= segs; i++) {
      const i0 = Math.max(0, i - 1);
      const i1 = Math.min(segs, i + 1);
      let tx = ptsX[i1] - ptsX[i0];
      let ty = ptsY[i1] - ptsY[i0];
      let tz = ptsZ[i1] - ptsZ[i0];
      const tLen = Math.hypot(tx, ty, tz) || 1;
      tx /= tLen;
      ty /= tLen;
      tz /= tLen;

      // Right-handed frame (U, V, T) so tube rings never twist along horizontal spans
      const useAltUp = Math.abs(ty) > 0.92;
      const rx = useAltUp ? 1 : 0;
      const ry = useAltUp ? 0 : 1;
      const rz = 0;
      let ux = ry * tz - rz * ty;
      let uy = rz * tx - rx * tz;
      let uz = rx * ty - ry * tx;
      const uLen = Math.hypot(ux, uy, uz) || 1;
      ux /= uLen;
      uy /= uLen;
      uz /= uLen;
      const vx = ty * uz - tz * uy;
      const vy = tz * ux - tx * uz;
      const vz = tx * uy - ty * ux;

      const px = ptsX[i];
      const py = ptsY[i];
      const pz = ptsZ[i];
      for (let s = 0; s < radialSegs; s++) {
        const c = ringCos[s];
        const sn = ringSin[s];
        const nx = c * ux + sn * vx;
        const ny = c * uy + sn * vy;
        const nz = c * uz + sn * vz;
        wirePositions.push(px + nx * radius, py + ny * radius, pz + nz * radius);
        wireNormals.push(nx, ny, nz);
      }
    }

    for (let i = 0; i < segs; i++) {
      const r0 = baseVert + i * radialSegs;
      const r1 = r0 + radialSegs;
      for (let s = 0; s < radialSegs; s++) {
        const sNext = (s + 1) % radialSegs;
        const a = r0 + s;
        const b = r0 + sNext;
        const c = r1 + s;
        const d = r1 + sNext;
        wireIndices.push(a, b, c, b, d, c);
      }
    }
  };

  // Group poles by chainId for wire connections
  const chains = new Map<string, MapObject[]>();
  const poles = objects.filter((o) => o.kind === 'pole' && o.pole);
  for (const p of poles) {
    const cid = p.pole!.chainId;
    if (cid !== 'custom') {
      let arr = chains.get(cid);
      if (!arr) {
        arr = [];
        chains.set(cid, arr);
      }
      arr.push(p);
    }
  }
  for (const arr of chains.values()) {
    arr.sort((a, b) => a.pole!.chainIndex - b.pole!.chainIndex);
  }

  const addInsulatorCap = (ix: number, iy: number, iz: number, scale = 1.0) => {
    // Dark steel mounting pin
    batch.addCylinder(0.015 * scale, 0.019 * scale, 0.07 * scale, 8, armMat, ix, iy + 0.035 * scale, iz);
    // Lower glazed porcelain skirt
    batch.addCylinder(0.044 * scale, 0.060 * scale, 0.048 * scale, 10, insMat, ix, iy + 0.078 * scale, iz);
    // Waist neck
    batch.addCylinder(0.028 * scale, 0.034 * scale, 0.036 * scale, 10, insMat, ix, iy + 0.114 * scale, iz);
    // Upper porcelain shed disc + rounded cap
    batch.addCylinder(0.040 * scale, 0.052 * scale, 0.034 * scale, 10, insMat, ix, iy + 0.138 * scale, iz);
    batch.addSphere(0.028 * scale, 10, 6, insMat, ix, iy + 0.156 * scale, iz);
  };

  for (const obj of poles) {
    const px = obj.x;
    const py = obj.y;
    const pz = obj.z;
    const dirAngle = obj.rotY;
    const poleH = 8.4 * obj.scaleY;
    const rTop = 0.11 * obj.scaleX;
    const rBot = 0.17 * obj.scaleX;
    const perpX = -Math.cos(dirAngle);
    const perpZ = Math.sin(dirAngle);
    const outX = Math.cos(dirAngle);
    const outZ = -Math.sin(dirAngle);
    const poleRAt = (dy: number) => rBot + (rTop - rBot) * Math.max(0, Math.min(1, dy / poleH));

    // Smoothly rounded 14-segment weathered concrete shaft
    batch.addCylinder(rTop, rBot, poleH, 14, poleMat, px, py + poleH * 0.5, pz);

    // Pole foot collar plinth + galvanized steel base band
    batch.addCylinder(
      poleRAt(0.18) + 0.018,
      rBot + 0.028,
      0.18,
      14,
      footCollarMat,
      px,
      py + 0.09,
      pz
    );
    batch.addCylinder(
      poleRAt(0.28) + 0.011,
      poleRAt(0.21) + 0.011,
      0.07,
      14,
      galvSteelMat,
      px,
      py + 0.245,
      pz
    );

    // Flush-fitted hazard safety wrap band
    const hazCenter = 1.3 * obj.scaleY;
    const hazHalf = 0.45 * obj.scaleY;
    batch.addCylinder(
      poleRAt(hazCenter + hazHalf) + 0.006,
      poleRAt(hazCenter - hazHalf) + 0.006,
      hazHalf * 2,
      14,
      mats.hazardStripe(),
      px,
      py + hazCenter,
      pz
    );

    // Galvanized steel top cap & upper collar bands
    batch.addCylinder(rTop + 0.012, rTop + 0.012, 0.055, 14, galvSteelMat, px, py + poleH - 0.09, pz);
    batch.addCylinder(rTop * 0.88, rTop + 0.014, 0.045, 14, galvSteelMat, px, py + poleH + 0.015, pz);

    const addSteelBand = (dy: number, h = 0.062) => {
      batch.addCylinder(
        poleRAt(dy + h * 0.5) + 0.012,
        poleRAt(dy - h * 0.5) + 0.012,
        h,
        14,
        galvSteelMat,
        px,
        py + dy,
        pz
      );
    };

    // Upper & lower weathered dark-steel crossarms + mounting collars + diagonal brace struts
    const upperY = poleH - 0.55;
    const lowerY = poleH - 1.35;
    const rackY = poleH - 2.15;

    addSteelBand(upperY, 0.08);
    addSteelBand(lowerY, 0.075);
    addSteelBand(rackY, 0.055);

    batch.addBox(1.62 * obj.scaleX, 0.075, 0.082, armMat, px, py + upperY, pz, 0, dirAngle, 0);
    batch.addBox(1.38 * obj.scaleX, 0.072, 0.078, armMat, px, py + lowerY, pz, 0, dirAngle, 0);
    // Small telecom rack bracket lower on the pole
    batch.addBox(0.55 * obj.scaleX, 0.055, 0.055, armMat, px, py + rackY, pz, 0, dirAngle, 0);

    for (const s of [-1, 1]) {
      batch.addBeam(
        0.022,
        0.022,
        armMat,
        px + perpX * s * 0.06,
        py + upperY - 0.42,
        pz + perpZ * s * 0.06,
        px + perpX * s * 0.50 * obj.scaleX,
        py + upperY - 0.03,
        pz + perpZ * s * 0.50 * obj.scaleX,
        0.02,
        false
      );
      batch.addBeam(
        0.02,
        0.02,
        armMat,
        px + perpX * s * 0.06,
        py + lowerY - 0.36,
        pz + perpZ * s * 0.06,
        px + perpX * s * 0.42 * obj.scaleX,
        py + lowerY - 0.03,
        pz + perpZ * s * 0.42 * obj.scaleX,
        0.02,
        false
      );
    }

    // Glazed porcelain pin insulators on upper & lower crossarms
    for (const off of [-0.64, 0, 0.64]) {
      addInsulatorCap(
        px + perpX * off * obj.scaleX,
        py + upperY + 0.036,
        pz + perpZ * off * obj.scaleX,
        1.0
      );
    }
    for (const off of [-0.50, 0.50]) {
      addInsulatorCap(
        px + perpX * off * obj.scaleX,
        py + lowerY + 0.034,
        pz + perpZ * off * obj.scaleX,
        0.86
      );
    }

    if (obj.pole!.hasTransformer) {
      const txY = poleH - 2.10;
      const txOff = 0.40;
      const tx = px + perpX * txOff;
      const tz = pz + perpZ * txOff;

      // Upper & lower galvanized pole mounting bands + dark-steel brackets
      addSteelBand(txY + 0.22, 0.055);
      addSteelBand(txY - 0.22, 0.055);
      batch.addBox(0.32, 0.052, 0.09, transTrimMat, px + perpX * 0.16, py + txY + 0.22, pz + perpZ * 0.16, 0, dirAngle, 0);
      batch.addBox(0.32, 0.052, 0.09, transTrimMat, px + perpX * 0.16, py + txY - 0.22, pz + perpZ * 0.16, 0, dirAngle, 0);

      // Matte dark-grey cylindrical utility tank + weathering bands + overhanging bolted rim collar & domed lid
      batch.addCylinder(0.24, 0.24, 0.70, 16, transMat, tx, py + txY, tz);
      batch.addCylinder(0.243, 0.243, 0.068, 16, transWeatherMat, tx, py + txY + 0.275, tz);
      batch.addCylinder(0.243, 0.243, 0.082, 16, transWeatherMat, tx, py + txY - 0.282, tz);
      batch.addCylinder(0.258, 0.258, 0.044, 16, transTrimMat, tx, py + txY + 0.355, tz);
      batch.addCylinder(0.20, 0.248, 0.036, 16, transTrimMat, tx, py + txY + 0.391, tz);
      batch.addCylinder(0.252, 0.252, 0.032, 16, transTrimMat, tx, py + txY - 0.345, tz);
      batch.addCylinder(0.247, 0.247, 0.028, 16, transTrimMat, tx, py + txY + 0.04, tz);

      // 8 hex flange bolts seated around the top lid rim collar + 4 rim clamp lugs
      for (let bi = 0; bi < 8; bi++) {
        const bAng = -dirAngle + (bi * Math.PI * 2) / 8 + Math.PI / 8;
        batch.addCylinder(
          0.011,
          0.011,
          0.022,
          6,
          galvSteelMat,
          tx + Math.cos(bAng) * 0.244,
          py + txY + 0.382,
          tz + Math.sin(bAng) * 0.244
        );
      }
      for (let ci = 0; ci < 4; ci++) {
        const cAng = -dirAngle + (ci * Math.PI) / 2;
        batch.addBox(
          0.022,
          0.072,
          0.034,
          galvSteelMat,
          tx + Math.cos(cAng) * 0.260,
          py + txY + 0.342,
          tz + Math.sin(cAng) * 0.260,
          0,
          -cAng,
          0
        );
      }

      // Subtle vertical cooling fin ribs around outer flanks
      for (const angOff of [-0.55, 0.55, -2.55, 2.55]) {
        const ang = -dirAngle + angOff;
        batch.addBox(
          0.028,
          0.56,
          0.048,
          transTrimMat,
          tx + Math.cos(ang) * 0.238,
          py + txY - 0.01,
          tz + Math.sin(ang) * 0.238,
          0,
          -ang,
          0
        );
      }

      // Twin compact HV porcelain bushings on top lid
      for (const bOff of [-0.085, 0.085]) {
        const bx = tx + outX * bOff;
        const bz = tz + outZ * bOff;
        batch.addCylinder(0.024, 0.032, 0.11, 8, insMat, bx, py + txY + 0.445, bz);
        batch.addCylinder(0.032, 0.036, 0.022, 8, insMat, bx, py + txY + 0.475, bz);
      }

      // Faint utility rating/label plate on the outward face of the tank
      batch.addBox(
        0.012,
        0.13,
        0.16,
        transTrimMat,
        tx + perpX * 0.242,
        py + txY + 0.14,
        tz + perpZ * 0.242,
        0,
        dirAngle,
        0
      );
      batch.addBox(
        0.014,
        0.11,
        0.14,
        transLabelMat,
        tx + perpX * 0.246,
        py + txY + 0.14,
        tz + perpZ * 0.246,
        0,
        dirAngle,
        0
      );
    }

    if (obj.pole!.hasLamp) {
      const lampY = 5.6 * obj.scaleY;
      const lampPoleR = poleRAt(lampY);
      addSteelBand(lampY, 0.068);
      addSteelBand(lampY - 0.26, 0.052);
      addCobraHeadLamp(
        batch,
        armMat,
        lampHoodMat,
        transTrimMat,
        lampLensMat,
        px - perpX * lampPoleR,
        py + lampY,
        pz - perpZ * lampPoleR,
        dirAngle,
        0.92,
        0.22,
        true
      );
    }

    const r = 0.25 * Math.max(obj.scaleX, obj.scaleZ);
    collidersById.set(obj.id, [
      { minX: px - r, maxX: px + r, minY: py, maxY: py + poleH, minZ: pz - r, maxZ: pz + r },
    ]);
  }

  for (const arr of chains.values()) {
    for (let i = 0; i < arr.length - 1; i++) {
      const a = arr[i];
      const b = arr[i + 1];
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const len = Math.hypot(dx, dz);
      if (len > 48 || len < 0.5) continue;
      const perpX = -dz / len;
      const perpZ = dx / len;
      const ha = a.y + 8.4 * a.scaleY;
      const hb = b.y + 8.4 * b.scaleY;
      const spanSag = Math.max(0.50, Math.min(0.76, 0.34 + len * 0.018));
      // 3 upper high-voltage dark insulated overhead lines
      for (const off of [-0.62, 0.0, 0.62]) {
        addCatenary(
          a.x + perpX * off,
          ha - 0.40,
          a.z + perpZ * off,
          b.x + perpX * off,
          hb - 0.40,
          b.z + perpZ * off,
          spanSag * 0.96,
          0.018
        );
      }
      // 2 lower distribution dark insulated wires
      for (const off of [-0.48, 0.48]) {
        addCatenary(
          a.x + perpX * off,
          ha - 1.24,
          a.z + perpZ * off,
          b.x + perpX * off,
          hb - 1.24,
          b.z + perpZ * off,
          spanSag,
          0.016
        );
      }
      // Twin-strand lower telecom bundle sagging gracefully along the lane
      addCatenary(a.x + perpX * 0.14, ha - 2.12, a.z + perpZ * 0.14, b.x + perpX * 0.14, hb - 2.12, b.z + perpZ * 0.14, spanSag * 1.12, 0.015);
      addCatenary(a.x - perpX * 0.14, ha - 2.18, a.z - perpZ * 0.14, b.x - perpX * 0.14, hb - 2.18, b.z - perpZ * 0.14, spanSag * 1.16, 0.015);
    }
  }

  group.add(stripBatchOutlines(batch.build(mats, true, true)));
  if (wirePositions.length > 0) {
    const wireGeo = new THREE.BufferGeometry();
    wireGeo.setAttribute('position', new THREE.Float32BufferAttribute(wirePositions, 3));
    wireGeo.setAttribute('normal', new THREE.Float32BufferAttribute(wireNormals, 3));
    wireGeo.setIndex(wireIndices);
    const wireMesh = new THREE.Mesh(wireGeo, wireMat);
    wireMesh.castShadow = false;
    wireMesh.receiveShadow = false;
    wireMesh.frustumCulled = false;
    wireMesh.userData.__skipAnimeOutline = true;
    group.add(wireMesh);
  }

  return { group, collidersById };
}

/**
 * Builds all editable street props chunk (vending machines, postboxes, mailboxes,
 * garbage stations, bicycles, cars, signs, lamps, lanterns, pipes, planks, crates, benches, rocks).
 */
export function buildPropsChunk(
  objects: MapObject[],
  mats: MaterialLibrary
): { group: THREE.Group; collidersById: Map<string, ColliderBox[]> } {
  const root = new THREE.Group();
  const collidersById = new Map<string, ColliderBox[]>();

  for (const obj of objects) {
    if (obj.kind !== 'prop' || !obj.prop) continue;
    const batch = new GeometryBatcher();
    const localCols: ColliderBox[] = [];
    const { subtype, color } = obj.prop;

    if (subtype === 'vending_red' || subtype === 'vending_blue') {
      addVendingMachine(batch, mats, 0, 0, 0, subtype === 'vending_red' ? 'red' : 'blue', localCols);
    } else if (subtype === 'postbox') {
      addPostbox(batch, mats, 0, 0, 0);
      localCols.push({ minX: -0.28, maxX: 0.28, minY: 0, maxY: 1.4, minZ: -0.28, maxZ: 0.28 });
    } else if (subtype === 'mailbox') {
      batch.addCylinder(0.05, 0.06, 1.0, 6, mats.toon('#7d7870'), 0, 0.5, 0);
      batch.addBox(0.28, 0.36, 0.22, mats.toon(color || '#cf4638', 'mailbox'), 0, 1.12, 0, 0, 0, 0, true);
      localCols.push({ minX: -0.2, maxX: 0.2, minY: 0, maxY: 1.3, minZ: -0.2, maxZ: 0.2 });
    } else if (subtype === 'garbage') {
      addGarbageStation(batch, mats, 0, 0, 0);
      localCols.push({ minX: -0.62, maxX: 0.62, minY: 0, maxY: 0.65, minZ: -0.45, maxZ: 0.45 });
    } else if (subtype === 'bicycle') {
      addBicycle(batch, mats, 0, 0, 0, color || '#5587c4');
    } else if (subtype === 'car_sedan' || subtype === 'car_kei') {
      addCartoonCar(
        batch,
        mats,
        0,
        0,
        0,
        color || (subtype === 'car_kei' ? '#e6d08a' : '#8fb2cf'),
        subtype === 'car_kei',
        localCols
      );
    } else if (subtype === 'sign') {
      const poleMat = mats.toon('#969ca3', 'signPole');
      batch.addCylinder(0.04, 0.04, 2.2, 6, poleMat, 0, 1.1, 0);
      batch.addCylinder(0.28, 0.28, 0.06, 12, mats.toon('#6a99c4'), 0, 2.15, 0, Math.PI / 2, 0, 0, true);
      batch.addBox(0.32, 0.42, 0.06, mats.toon('#f5f3ec'), 0, 1.45, 0);
      localCols.push({ minX: -0.2, maxX: 0.2, minY: 0, maxY: 2.3, minZ: -0.2, maxZ: 0.2 });
    } else if (subtype === 'lamp') {
      const poleMat = new THREE.MeshStandardMaterial({
        color: '#4e555e',
        metalness: 0.50,
        roughness: 0.58,
      });
      const trimMat = new THREE.MeshStandardMaterial({
        color: '#2f363e',
        metalness: 0.42,
        roughness: 0.64,
      });
      const hoodMat = new THREE.MeshStandardMaterial({
        color: '#8f969e',
        metalness: 0.44,
        roughness: 0.52,
      });
      const lensMat = new THREE.MeshStandardMaterial({
        color: '#fff3d0',
        emissive: new THREE.Color('#ffd180'),
        emissiveIntensity: 0.75,
        roughness: 0.20,
        metalness: 0.04,
      });
      batch.addCylinder(0.048, 0.082, 4.18, 12, poleMat, 0, 2.09, 0);
      batch.addCylinder(0.092, 0.112, 0.22, 12, trimMat, 0, 0.11, 0);
      batch.addCylinder(0.081, 0.085, 0.055, 12, trimMat, 0, 1.02, 0);
      addCobraHeadLamp(batch, poleMat, hoodMat, trimMat, lensMat, 0, 4.16, 0, -Math.PI * 0.5, 0.64, 0.18, false);
      localCols.push({ minX: -0.18, maxX: 0.18, minY: 0, maxY: 4.2, minZ: -0.18, maxZ: 0.18 });
    } else if (subtype === 'lantern') {
      addStoneLantern(batch, mats, 0, 0, 0, 1.0);
      localCols.push({ minX: -0.32, maxX: 0.32, minY: 0, maxY: 1.5, minZ: -0.32, maxZ: 0.32 });
    } else if (subtype === 'pipes') {
      const pipeOuterR = 0.6;
      const pipeInnerR = 0.48;
      const pipeLen = 2.2;
      const pipeMat = mats.toon('#cfc8bc', 'concretePipe');
      const pipeDarkMat = mats.toon('#918b80', 'concretePipeInner');
      const pipeShape = new THREE.Shape();
      pipeShape.absarc(0, 0, pipeOuterR, 0, Math.PI * 2, false);
      const pipeHole = new THREE.Path();
      pipeHole.absarc(0, 0, pipeInnerR, 0, Math.PI * 2, true);
      pipeShape.holes.push(pipeHole);
      const makePipe = (py: number, pz: number) => {
        const geo = new THREE.ExtrudeGeometry(pipeShape, { depth: pipeLen, bevelEnabled: false, curveSegments: 16 });
        geo.rotateY(Math.PI / 2);
        geo.translate(-pipeLen * 0.5, 0, 0);
        batch.add(geo, pipeMat, 0, py, pz, 0, 0, 0, true);
        batch.addCylinder(pipeInnerR - 0.01, pipeInnerR - 0.01, pipeLen - 0.08, 14, pipeDarkMat, 0, py, pz, 0, 0, Math.PI / 2);
      };
      makePipe(pipeOuterR, -0.64);
      makePipe(pipeOuterR, 0.64);
      makePipe(pipeOuterR + 1.04, 0);
      localCols.push({ minX: -1.2, maxX: 1.2, minY: 0, maxY: 2.3, minZ: -1.3, maxZ: 1.3 });
    } else if (subtype === 'planks') {
      const plankMat = mats.woodSlats('#be9360');
      for (let i = 0; i < 4; i++) {
        batch.addBox(2.6, 0.11, 0.3, plankMat, 0, 0.08 + i * 0.12, (i % 2) * 0.18, 0, 0.12 - i * 0.03, 0, true);
      }
    } else if (subtype === 'crate') {
      batch.addBox(0.9, 0.55, 0.68, mats.woodSlats('#b3844e'), 0, 0.28, 0, 0, 0, 0, true);
      batch.addBox(0.76, 0.22, 0.54, mats.toon('#e05a3e', 'produce_0'), 0, 0.6, 0);
      localCols.push({ minX: -0.45, maxX: 0.45, minY: 0, maxY: 0.68, minZ: -0.35, maxZ: 0.35 });
    } else if (subtype === 'bench') {
      const woodMat = mats.woodSlats('#a87a4c');
      const ironMat = mats.toon('#3d424a', 'benchIron');
      batch.addBox(1.8, 0.1, 0.52, woodMat, 0, 0.48, 0, 0, 0, 0, true);
      batch.addBox(1.8, 0.36, 0.09, woodMat, 0, 0.78, -0.22, -0.15, 0, 0, true);
      batch.addBox(0.1, 0.48, 0.46, ironMat, -0.72, 0.24, 0);
      batch.addBox(0.1, 0.48, 0.46, ironMat, 0.72, 0.24, 0);
      localCols.push({ minX: -0.92, maxX: 0.92, minY: 0, maxY: 0.9, minZ: -0.32, maxZ: 0.32 });
    } else if (subtype === 'rock') {
      batch.add(new THREE.DodecahedronGeometry(0.65, 0), mats.toon('#9e9b94', 'pondRock'), 0, 0.42, 0, 0, 0, 0, true);
      localCols.push({ minX: -0.58, maxX: 0.58, minY: 0, maxY: 0.85, minZ: -0.58, maxZ: 0.58 });
    }

    const g = subtype === 'lamp'
      ? stripBatchOutlines(batch.build(mats, true, true))
      : batch.build(mats, true, true);
    applyObjectTransform(g, obj);
    root.add(g);
    collidersById.set(obj.id, transformLocalColliders(localCols, obj));
  }

  return { group: root, collidersById };
}

const featheredAsphaltPatchCache = new WeakMap<MaterialLibrary, THREE.MeshStandardMaterial>();

/**
 * Generates a soft feathered Japanese asphalt utility-patch material without a hard black border,
 * dissolving irregularly into the underlying tarmac like worn poured-bitumen repair asphalt.
 */
function getFeatheredAsphaltPatchMaterial(mats: MaterialLibrary): THREE.MeshStandardMaterial {
  const existing = featheredAsphaltPatchCache.get(mats);
  if (existing) return existing;

  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const b = document.createElement('canvas');
  b.width = size;
  b.height = size;
  const bctx = b.getContext('2d')!;

  const img = ctx.createImageData(size, size);
  const bimg = bctx.createImageData(size, size);
  const data = img.data;
  const bdata = bimg.data;

  const hash2 = (x: number, y: number, s = 0): number => {
    const n = Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453123;
    return n - Math.floor(n);
  };
  const valueNoise = (x: number, y: number, cell: number, seed: number): number => {
    const gx = x / cell;
    const gy = y / cell;
    const x0 = Math.floor(gx);
    const y0 = Math.floor(gy);
    const fx = gx - x0;
    const fy = gy - y0;
    const ux = fx * fx * (3 - 2 * fx);
    const uy = fy * fy * (3 - 2 * fy);
    const a = hash2(x0, y0, seed);
    const b0 = hash2(x0 + 1, y0, seed);
    const c0 = hash2(x0, y0 + 1, seed);
    const d0 = hash2(x0 + 1, y0 + 1, seed);
    return (a + (b0 - a) * ux) + ((c0 + (d0 - c0) * ux) - (a + (b0 - a) * ux)) * uy;
  };
  const smoothstep = (e0: number, e1: number, x: number): number => {
    const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
    return t * t * (3 - 2 * t);
  };

  const half = 0.74;
  const rCorner = 0.28;

  for (let y = 0; y < size; y++) {
    const ny = ((y + 0.5) / size) * 2 - 1;
    for (let x = 0; x < size; x++) {
      const nx = ((x + 0.5) / size) * 2 - 1;
      const idx = (y * size + x) * 4;

      // Soft rounded-rect signed distance with organic weathered edge jitter
      const qx = Math.max(0, Math.abs(nx) - (half - rCorner));
      const qy = Math.max(0, Math.abs(ny) - (half - rCorner));
      const dist = Math.hypot(qx, qy) - rCorner;
      const wobble =
        (valueNoise(x, y, 36, 17) - 0.5) * 0.09 +
        (valueNoise(x, y, 14, 41) - 0.5) * 0.05 +
        Math.sin(nx * 5.2 + ny * 3.8) * 0.025;
      const d = dist + wobble;

      // Smooth alpha feather to 0 well before quad edge (zero rectangle border or clipping)
      const alphaNorm = 1.0 - smoothstep(-0.05, 0.10, d);
      const a = Math.round(alphaNorm * 0.78 * 255);

      const nMacro = valueNoise(x, y, 40, 7) - 0.5;
      const nMid = valueNoise(x, y, 12, 23) - 0.5;
      const chip = hash2(x, y, 109);
      const subChip = hash2(x >> 1, y >> 1, 167);

      // Slightly cooler/newer bitumen tone matched closely to road asphalt (#43474d)
      let r = 61 + nMacro * 12 + nMid * 7;
      let g = 65 + nMacro * 12 + nMid * 7;
      let bl = 71 + nMacro * 13 + nMid * 7;
      let bv = 128 + nMid * 18;

      if (chip > 0.87) {
        const s = 9 + (chip - 0.87) * 145;
        r += s * 0.96;
        g += s * 0.98;
        bl += s * 1.02;
        bv += 46;
      } else if (chip < 0.24) {
        const dp = 8 + (0.24 - chip) * 48;
        r -= dp;
        g -= dp;
        bl -= dp;
        bv -= 44;
      } else {
        const gm = (chip - 0.5) * 14;
        r += gm;
        g += gm;
        bl += gm;
        bv += gm * 1.8;
      }
      if (subChip > 0.92) {
        r += 5;
        g += 5;
        bl += 6;
        bv += 20;
      } else if (subChip < 0.08) {
        r -= 6;
        g -= 6;
        bl -= 6;
        bv -= 18;
      }

      // Very gentle broken tar-blend darkening along the feathered edge (never a solid black outline)
      const nSeam = valueNoise(x, y, 18, 63);
      const seamBell = Math.exp(-((d / 0.06) ** 2)) * (0.45 + 0.55 * nSeam);
      const seamMul = 1.0 - seamBell * 0.16;

      data[idx] = Math.max(0, Math.min(255, Math.round(r * seamMul)));
      data[idx + 1] = Math.max(0, Math.min(255, Math.round(g * seamMul)));
      data[idx + 2] = Math.max(0, Math.min(255, Math.round(bl * seamMul)));
      data[idx + 3] = a;

      // Fade bump relief smoothly to neutral 128 at outer edges
      const bumpVal = Math.round(128 + (bv - 128) * alphaNorm);
      const bClamped = Math.max(0, Math.min(255, bumpVal));
      bdata[idx] = bClamped;
      bdata[idx + 1] = bClamped;
      bdata[idx + 2] = bClamped;
      bdata[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  bctx.putImageData(bimg, 0, 0);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;

  const bumpTex = new THREE.CanvasTexture(b);
  bumpTex.wrapS = THREE.ClampToEdgeWrapping;
  bumpTex.wrapT = THREE.ClampToEdgeWrapping;
  bumpTex.needsUpdate = true;

  const mat = new THREE.MeshStandardMaterial({
    map: tex,
    bumpMap: bumpTex,
    bumpScale: 0.028,
    roughness: 0.91,
    metalness: 0.01,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  featheredAsphaltPatchCache.set(mats, mat);
  return mat;
}

/**
 * Builds the editable roads chunk using the exact road segments in layout + intersection decals/mirrors.
 */
export function buildRoadsChunk(objects: MapObject[], mats: MaterialLibrary): THREE.Group {
  const group = new THREE.Group();
  const batch = new GeometryBatcher();
  const patchBatch = new GeometryBatcher();

  const asphaltMat = mats.asphalt();
  const patchMat = getFeatheredAsphaltPatchMaterial(mats);
  const curbMat = mats.detailedConcrete(PALETTE.curb, 1);
  const drainMat = mats.drainageConcrete();
  const grateMat = mats.drainGrate();
  const vergeMat = mats.dirtGround('#616a56', false);
  const whiteLineMat = mats.roadPaint();
  const manholeMat = mats.manholeCover();
  const poleMat = mats.toon('#8a9099', 'mirrorPole');
  const orangeHoodMat = mats.toon('#e87830', 'mirrorHood');
  const mirrorFaceMat = mats.toon('#d8ebf7', 'mirrorGlass');

  /** Creates a BoxGeometry with true 1:1 world-meter UVs so 220m roads & curbs NEVER stretch textures or bump maps */
  const createMeterUvBox = (
    w: number,
    h: number,
    d: number,
    tileU: number,
    tileV: number,
    alignAlongZ = false,
    offsetU = 0,
    offsetV = 0
  ): THREE.BoxGeometry => {
    const geo = new THREE.BoxGeometry(w, h, d);
    const pos = geo.getAttribute('position');
    const norm = geo.getAttribute('normal');
    const uv = geo.getAttribute('uv');
    for (let i = 0; i < pos.count; i++) {
      const px = pos.getX(i);
      const py = pos.getY(i);
      const pz = pos.getZ(i);
      const nx = Math.abs(norm.getX(i));
      const ny = Math.abs(norm.getY(i));
      if (ny > 0.5) {
        if (alignAlongZ) {
          uv.setXY(i, (px + w * 0.5 + offsetU) / tileU, (pz + d * 0.5 + offsetV) / tileV);
        } else {
          uv.setXY(i, (pz + d * 0.5 + offsetU) / tileU, (px + w * 0.5 + offsetV) / tileV);
        }
      } else if (nx > 0.5) {
        uv.setXY(i, (pz + d * 0.5) / tileV, (py + h * 0.5) / tileU);
      } else {
        uv.setXY(i, (px + w * 0.5) / tileV, (py + h * 0.5) / tileU);
      }
    }
    uv.needsUpdate = true;
    return geo;
  };

  const hashNum = (n: number): number => {
    const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
    return s - Math.floor(s);
  };

  // Precompute axis-aligned road extents so gutters, curbs, and concrete sidewalk verges
  // wrap flush around every intersection corner without exposing raw green grass cutouts.
  interface AxisRoadInfo {
    id: string;
    isX: boolean;
    width: number;
    vergeW: number;
    hasCurb: boolean;
    minAlong: number;
    maxAlong: number;
    minCross: number;
    maxCross: number;
  }
  const drainW = 0.26;
  const curbW = 0.12;
  const getVergeW = (id: string, width: number): number =>
    id === 'road_urayama_approach' ? 0.45 : id === 'road_shopping_x' ? 2.0 : width >= 4.4 ? 1.35 : 1.1;

  const axisRoads: AxisRoadInfo[] = [];
  for (const o of objects) {
    if (o.kind !== 'road' || !o.road || Math.abs(o.rotY) > 0.01) continue;
    const rIsX = o.road.axis === 'x';
    const rLen = o.road.length * (rIsX ? o.scaleX : o.scaleZ);
    const rWid = o.road.width * (rIsX ? o.scaleZ : o.scaleX);
    const alongCenter = rIsX ? o.x : o.z;
    const crossCenter = rIsX ? o.z : o.x;
    axisRoads.push({
      id: o.id,
      isX: rIsX,
      width: rWid,
      vergeW: getVergeW(o.id, rWid),
      hasCurb: Boolean(o.road.curbNeg || o.road.curbPos),
      minAlong: alongCenter - rLen * 0.5,
      maxAlong: alongCenter + rLen * 0.5,
      minCross: crossCenter - rWid * 0.5,
      maxCross: crossCenter + rWid * 0.5,
    });
  }

  for (let objIdx = 0; objIdx < objects.length; objIdx++) {
    const obj = objects[objIdx];
    if (obj.kind !== 'road' || !obj.road) continue;
    const seg = obj.road;
    const isX = seg.axis === 'x';
    const len = seg.length * (isX ? obj.scaleX : obj.scaleZ);
    const width = seg.width * (isX ? obj.scaleZ : obj.scaleX);
    const w = isX ? len : width;
    const d = isX ? width : len;
    const roadY = isX ? 0.035 : 0.03;

    // Meter-scaled road asphalt deck (1 texture tile = 2.8m x 2.8m -> razor-sharp aggregate bump relief!)
    const roadDeckGeo = createMeterUvBox(w, 0.04, d, 2.8, 2.8, true, obj.x, obj.z);

    // If rotated custom angle, use a child group; otherwise batch cleanly for zero draw-call bloat
    if (Math.abs(obj.rotY) > 0.01) {
      const subBatch = new GeometryBatcher();
      subBatch.add(roadDeckGeo, asphaltMat, 0, roadY, 0);
      if (seg.hasEdgeLines) {
        const edgeOffset = width * 0.5 - 0.17;
        if (isX) {
          subBatch.add(createMeterUvBox(len, 0.008, 0.09, 0.4, 2.2, false), whiteLineMat, 0, roadY + 0.023, -edgeOffset);
          subBatch.add(createMeterUvBox(len, 0.008, 0.09, 0.4, 2.2, false), whiteLineMat, 0, roadY + 0.023, edgeOffset);
        } else {
          subBatch.add(createMeterUvBox(0.09, 0.008, len, 0.4, 2.2, true), whiteLineMat, -edgeOffset, roadY + 0.023, 0);
          subBatch.add(createMeterUvBox(0.09, 0.008, len, 0.4, 2.2, true), whiteLineMat, edgeOffset, roadY + 0.023, 0);
        }
      }
      const g = subBatch.build(mats, false, true);
      g.position.set(obj.x, obj.y, obj.z);
      g.rotation.y = obj.rotY;
      group.add(g);
      continue;
    }

    batch.add(roadDeckGeo, asphaltMat, obj.x, roadY, obj.z);

    // Collect intersection cutouts along this road so markings & patches stop neatly at junctions
    const junctionGaps: Array<[number, number]> = [];
    for (const inter of INTERSECTIONS) {
      const perpDist = isX ? Math.abs(inter.z - obj.z) : Math.abs(inter.x - obj.x);
      if (perpDist < width * 0.9 + 1.2) {
        const along = isX ? inter.x : inter.z;
        const isWideCross =
          !isX && (Math.abs(inter.z - -11.0) < 1.0 || Math.abs(inter.z - 35.5) < 1.0);
        const gapHalf = isWideCross ? 3.25 : 2.55;
        junctionGaps.push([along - gapHalf, along + gapHalf]);
      }
    }

    const isInsideJunction = (coord: number, pad = 0.6): boolean => {
      for (const [ga, gb] of junctionGaps) {
        if (coord >= ga - pad && coord <= gb + pad) return true;
      }
      return false;
    };

    // Crisp weathered roadside white edge lines (broken neatly across intersections!)
    if (seg.hasEdgeLines) {
      const edgeOffset = width * 0.5 - 0.17;
      const start = (isX ? obj.x : obj.z) - len * 0.5;
      const end = (isX ? obj.x : obj.z) + len * 0.5;
      const sortedGaps = [...junctionGaps].sort((a, b) => a[0] - b[0]);
      const emitLineRun = (a: number, b: number) => {
        const segL = b - a;
        if (segL <= 0.45) return;
        const mid = a + segL * 0.5;
        if (isX) {
          batch.add(createMeterUvBox(segL, 0.008, 0.09, 0.4, 2.2, false), whiteLineMat, mid, roadY + 0.023, obj.z - edgeOffset);
          batch.add(createMeterUvBox(segL, 0.008, 0.09, 0.4, 2.2, false), whiteLineMat, mid, roadY + 0.023, obj.z + edgeOffset);
        } else {
          batch.add(createMeterUvBox(0.09, 0.008, segL, 0.4, 2.2, true), whiteLineMat, obj.x - edgeOffset, roadY + 0.023, mid);
          batch.add(createMeterUvBox(0.09, 0.008, segL, 0.4, 2.2, true), whiteLineMat, obj.x + edgeOffset, roadY + 0.023, mid);
        }
      };
      let cursor = start;
      for (const [ga, gb] of sortedGaps) {
        if (ga > cursor + 0.45) emitLineRun(cursor, Math.min(ga, end));
        cursor = Math.max(cursor, gb);
      }
      if (end > cursor + 0.45) emitLineRun(cursor, end);
    }

    // Authentic dashed white centerline on wider Japanese collector avenues (main_x, shopping_x)
    if (width >= 4.4 && len >= 30) {
      const start = (isX ? obj.x : obj.z) - len * 0.5 + 3.5;
      const end = (isX ? obj.x : obj.z) + len * 0.5 - 3.5;
      for (let p = start; p < end; p += 5.4) {
        if (isInsideJunction(p, 1.8)) continue;
        // Skip railway crossing zone on main_x
        if (isX && Math.abs(obj.z - -11.0) < 1.2 && p > -45.5 && p < -35.5) continue;
        if (isX) {
          batch.add(createMeterUvBox(2.4, 0.008, 0.10, 0.4, 2.4, false), whiteLineMat, p, roadY + 0.023, obj.z);
        } else {
          batch.add(createMeterUvBox(0.10, 0.008, 2.4, 0.4, 2.4, true), whiteLineMat, obj.x, roadY + 0.023, p);
        }
      }
    }

    // Realistic Japanese utility-trench asphalt repair patches scattered naturally along the road (breaks up uniformity!)
    const patchCount = Math.floor(len / 19);
    for (let pi = 0; pi < patchCount; pi++) {
      const seed = objIdx * 97 + pi * 31 + 13;
      const t = (pi + 0.25 + hashNum(seed) * 0.55) / Math.max(1, patchCount);
      const alongWorld = (isX ? obj.x : obj.z) - len * 0.5 + t * len;
      if (isInsideJunction(alongWorld, 1.4)) continue;
      if (isX && Math.abs(obj.z - -11.0) < 1.2 && alongWorld > -45 && alongWorld < -36) continue;

      const pLen = 1.6 + hashNum(seed + 5) * 3.1;
      const pWid = Math.min(width * 0.48, 0.72 + hashNum(seed + 11) * 0.85);
      const latSign = hashNum(seed + 17) > 0.5 ? 1 : -1;
      const latOff = latSign * (0.35 + hashNum(seed + 23) * Math.max(0.15, width * 0.5 - pWid * 0.5 - 0.52));

      const px = isX ? alongWorld : obj.x + latOff;
      const pz = isX ? obj.z + latOff : alongWorld;
      const pw = isX ? pLen : pWid;
      const pd = isX ? pWid : pLen;
      patchBatch.add(
        new THREE.PlaneGeometry(pw * 1.15, pd * 1.15),
        patchMat,
        px,
        roadY + 0.0215,
        pz,
        -Math.PI / 2,
        0,
        0
      );
    }

    // Cozy Japanese gali roadside edge:
    // asphalt -> sunken concrete drainage border (sokko, 0.26m) + slotted grates -> slim concrete curb (0.12m) -> matte concrete verge
    const vergeW = getVergeW(obj.id, width);
    const drainOff = width * 0.5 + drainW * 0.5;
    const curbOff = width * 0.5 + drainW + curbW * 0.5;
    const vergeOff = width * 0.5 + drainW + curbW + vergeW * 0.5;

    const emitLayerRuns = (
      start: number,
      end: number,
      rawGaps: Array<[number, number]>,
      emitPiece: (a: number, b: number) => void
    ) => {
      const sorted = [...rawGaps].sort((a, b) => a[0] - b[0]);
      let cursor = start;
      for (const [ga, gb] of sorted) {
        if (ga > cursor + 0.02) {
          emitPiece(cursor, Math.min(ga, end));
        }
        cursor = Math.max(cursor, gb);
      }
      if (end > cursor + 0.02) {
        emitPiece(cursor, end);
      }
    };

    const emitBrokenCurb = (sideSign: -1 | 1) => {
      const start = (isX ? obj.x : obj.z) - len * 0.5;
      const end = (isX ? obj.x : obj.z) + len * 0.5;
      const baseFixed = isX ? obj.z : obj.x;
      const drainCoord = baseFixed + sideSign * drainOff;
      const curbCoord = baseFixed + sideSign * curbOff;
      const vergeCoord = baseFixed + sideSign * vergeOff;
      const sideProbe = baseFixed + sideSign * (width * 0.5 + 0.35);

      const baseGaps: Array<[number, number]> = [];
      // Railway crossing cutout along main_x
      if (isX && Math.abs(obj.z - -11.0) < 1.2) {
        baseGaps.push([-44.5, -36.5]);
      }
      // Keep Empty Lot's open south dirt entrance flush with road_mid_x
      if (isX && obj.id === 'road_mid_x' && sideSign === -1) {
        baseGaps.push([-7.6, 6.2]);
      }
      // Keep Urayama approach open on north side of north_x
      if (isX && obj.id === 'road_north_x' && sideSign === -1) {
        baseGaps.push([-2.7, 1.1]);
      }

      const drainGaps: Array<[number, number]> = [...baseGaps];
      const curbGaps: Array<[number, number]> = [...baseGaps];
      const vergeGaps: Array<[number, number]> = [...baseGaps];
      const grateGaps: Array<[number, number]> = [...junctionGaps, ...baseGaps];

      // Build exact non-overlapping L-wrap corner cutouts against every perpendicular road
      // that actually reaches this side (handles 4-way crossings and T-junctions cleanly).
      for (const cr of axisRoads) {
        if (cr.isX === isX) continue;
        if (cr.maxCross < start - 0.5 || cr.minCross > end + 0.5) continue;
        if (sideProbe < cr.minAlong || sideProbe > cr.maxAlong) continue;

        if (!cr.hasCurb) {
          drainGaps.push([cr.minCross, cr.maxCross]);
          curbGaps.push([cr.minCross, cr.maxCross]);
          vergeGaps.push([cr.minCross, cr.maxCross]);
        } else if (isX) {
          // X-road gutter meets Z-road asphalt; curb meets Z-road gutter; verge meets Z-road curb
          drainGaps.push([cr.minCross, cr.maxCross]);
          curbGaps.push([cr.minCross - drainW, cr.maxCross + drainW]);
          vergeGaps.push([cr.minCross - drainW - curbW, cr.maxCross + drainW + curbW]);
        } else {
          // Z-road gutter meets X-road gutter; curb meets X-road curb; verge meets X-road verge
          drainGaps.push([cr.minCross - drainW, cr.maxCross + drainW]);
          curbGaps.push([cr.minCross - drainW - curbW, cr.maxCross + drainW + curbW]);
          vergeGaps.push([
            cr.minCross - drainW - curbW - cr.vergeW,
            cr.maxCross + drainW + curbW + cr.vergeW,
          ]);
        }
        grateGaps.push([cr.minCross - 0.75, cr.maxCross + 0.75]);
      }

      // 1. Concrete drainage channel border (sokko) with meter-scaled slab joints
      emitLayerRuns(start, end, drainGaps, (a, b) => {
        const pieceLen = b - a;
        const mid = a + pieceLen * 0.5;
        if (isX) {
          batch.add(createMeterUvBox(pieceLen, 0.032, drainW, drainW, 1.8, false), drainMat, mid, 0.028, drainCoord);
        } else {
          batch.add(createMeterUvBox(drainW, 0.032, pieceLen, drainW, 1.8, true), drainMat, drainCoord, 0.028, mid);
        }
      });

      // 2. Slim concrete curb (patla concrete curb) with meter-scaled concrete pores
      emitLayerRuns(start, end, curbGaps, (a, b) => {
        const pieceLen = b - a;
        const mid = a + pieceLen * 0.5;
        if (isX) {
          batch.add(createMeterUvBox(pieceLen, 0.088, curbW, 1.6, 1.6, false), curbMat, mid, 0.044, curbCoord);
        } else {
          batch.add(createMeterUvBox(curbW, 0.088, pieceLen, 1.6, 1.6, true), curbMat, curbCoord, 0.044, mid);
        }
      });

      // 3. Weathered grey-olive mossy-earth street shoulder verge erasing bright green grass strips between curb, corners & compound walls
      emitLayerRuns(start, end, vergeGaps, (a, b) => {
        const pieceLen = b - a;
        const mid = a + pieceLen * 0.5;
        if (isX) {
          batch.add(createMeterUvBox(pieceLen, 0.024, vergeW, 7.7, 7.7, false), vergeMat, mid, 0.017, vergeCoord);
        } else {
          batch.add(createMeterUvBox(vergeW, 0.024, pieceLen, 7.7, 7.7, true), vergeMat, vergeCoord, 0.017, mid);
        }
      });

      // Periodic slotted metal/slate drainage grates nestled inside the drainage border (clear of corners)
      emitLayerRuns(start, end, grateGaps, (a, b) => {
        if (b - a <= 2.6) return;
        const grateStep = 3.4;
        for (let g = a + 1.4; g <= b - 1.2; g += grateStep) {
          if (isX) {
            batch.addBox(0.52, 0.014, drainW - 0.05, grateMat, g, 0.046, drainCoord);
          } else {
            batch.addBox(drainW - 0.05, 0.014, 0.52, grateMat, drainCoord, 0.046, g);
          }
        }
      });
    };

    if (seg.curbNeg) emitBrokenCurb(-1);
    if (seg.curbPos) emitBrokenCurb(1);

    // Embossed cast-iron Japanese municipal manhole covers along streets
    const count = Math.floor(len / 26);
    for (let i = 0; i < count; i++) {
      const along = -len * 0.42 + i * 26 + (hashNum(objIdx * 43 + i * 19) - 0.5) * 4.0;
      const worldAlong = (isX ? obj.x : obj.z) + along;
      if (isInsideJunction(worldAlong, 0.9)) continue;
      const mx = isX ? worldAlong : obj.x + 0.36;
      const mz = isX ? obj.z + 0.32 : worldAlong;
      batch.addCylinder(0.36, 0.36, 0.016, 16, manholeMat, mx, roadY + 0.022, mz);
    }
  }

  // Intersection details: weathered Tomare stop markings, Japanese crosswalk zebra stripes at main junctions & convex traffic mirrors
  const tomareMat = mats.tomareMarking();
  const tomareGeo = new THREE.PlaneGeometry(1.35, 1.72);
  for (const inter of INTERSECTIONS) {
    if (inter.stopDirs) {
      for (const dir of inter.stopDirs) {
        const decal = new THREE.Mesh(tomareGeo, tomareMat);
        decal.rotation.x = -Math.PI / 2;
        if (dir === 'pz') {
          decal.position.set(inter.x + 0.42, 0.07, inter.z + 2.65);
        } else if (dir === 'nz') {
          decal.position.set(inter.x - 0.42, 0.07, inter.z - 2.65);
          decal.rotation.z = Math.PI;
        } else if (dir === 'px') {
          decal.position.set(inter.x + 2.65, 0.07, inter.z - 0.42);
          decal.rotation.z = Math.PI / 2;
        } else {
          decal.position.set(inter.x - 2.65, 0.07, inter.z + 0.42);
          decal.rotation.z = -Math.PI / 2;
        }
        group.add(decal);
      }
    }

    // Crisp weathered crosswalk zebra stripes on main east-west avenue junctions (main_x z=-11, shopping_x z=35.5)
    const isMainJunction = Math.abs(inter.z - -11.0) < 1.0 || Math.abs(inter.z - 35.5) < 1.0;
    if (isMainJunction) {
      for (const sideX of [-2.85, 2.85]) {
        for (let bar = -1.65; bar <= 1.66; bar += 0.66) {
          batch.add(
            createMeterUvBox(1.35, 0.008, 0.30, 0.4, 1.4, false),
            whiteLineMat,
            inter.x + sideX,
            0.059,
            inter.z + bar
          );
        }
      }
    }

    if (inter.mirrorCorner) {
      const [mx, mz] = inter.mirrorCorner;
      const aimAngle = Math.atan2(inter.x - mx, inter.z - mz);
      batch.addCylinder(0.045, 0.055, 3.2, 8, poleMat, mx, 1.6, mz);
      batch.addCylinder(0.38, 0.38, 0.08, 12, orangeHoodMat, mx, 3.05, mz, Math.PI / 2, aimAngle, 0, true);
      batch.addCylinder(0.3, 0.3, 0.04, 12, mirrorFaceMat, mx + Math.sin(aimAngle) * 0.05, 3.05, mz + Math.cos(aimAngle) * 0.05, Math.PI / 2, aimAngle, 0);
    }
  }

  group.add(batch.build(mats, false, true));
  group.add(stripBatchOutlines(patchBatch.build(mats, false, true)));
  return group;
}

/**
 * Builds an individual editable Building / Landmark entity group in LOCAL space
 * (centered around its anchor) so moving/rotating/scaling/mirroring needs zero rebuild!
 */
export function buildSingleEntityObject(
  obj: MapObject,
  mats: MaterialLibrary,
  quality: QualityPreset = 'high'
): BuiltEntityResult {
  const localColliders: ColliderBox[] = [];

  // Generic / Custom House
  if (obj.kind === 'house' && obj.house) {
    const g = buildHouse(
      {
        ...obj.house,
        x: 0,
        z: 0,
        rotationY: 0,
      },
      mats,
      localColliders
    );
    // Tag compound wall mesh child (child 1 if compound exists) for walls layer toggling
    if (obj.house.compound && g.children.length >= 2) {
      g.children[1].userData.subLayer = 'walls';
    }
    g.userData.objectId = obj.id;
    applyObjectTransform(g, obj);
    return { group: g, localColliders };
  }

  // Landmarks & Hero Buildings
  const subtype = obj.landmark?.subtype;
  const group = new THREE.Group();
  group.userData.objectId = obj.id;

  if (subtype === 'emptyLot') {
    const lot = LANDMARKS.emptyLot;
    const hd = lot.innerD * 0.5;
    const batch = new GeometryBatcher();
    batch.addBox(lot.innerW + 0.4, 0.05, lot.innerD + 1.2, mats.dirtGround(PALETTE.dirt, true), 0, 0.025, 0.4);
    batch.addBox(lot.innerW - 0.8, 0.025, 2.2, mats.dirtGround(PALETTE.dirt, false), 0, 0.036, hd + 1.1);
    group.add(batch.build(mats, true, true));
  } else if (subtype === 'emptyLotPipes') {
    const batch = new GeometryBatcher();
    const pipeOuterR = 0.6;
    const pipeInnerR = 0.48;
    const pipeLen = 2.2;
    const pipeMat = mats.toon('#cfc8bc', 'concretePipe');
    const pipeDarkMat = mats.toon('#918b80', 'concretePipeInner');
    const pipeShape = new THREE.Shape();
    pipeShape.absarc(0, 0, pipeOuterR, 0, Math.PI * 2, false);
    const pipeHole = new THREE.Path();
    pipeHole.absarc(0, 0, pipeInnerR, 0, Math.PI * 2, true);
    pipeShape.holes.push(pipeHole);
    const makeHollowPipe = (py: number, pz: number) => {
      const geo = new THREE.ExtrudeGeometry(pipeShape, { depth: pipeLen, bevelEnabled: false, curveSegments: 16 });
      geo.rotateY(Math.PI / 2);
      geo.translate(-pipeLen * 0.5, 0, 0);
      batch.add(geo, pipeMat, 0, py, pz, 0, 0, 0, true);
      batch.addCylinder(pipeInnerR - 0.01, pipeInnerR - 0.01, pipeLen - 0.08, 14, pipeDarkMat, 0, py, pz, 0, 0, Math.PI / 2);
    };
    makeHollowPipe(pipeOuterR, -0.64);
    makeHollowPipe(pipeOuterR, 0.64);
    makeHollowPipe(pipeOuterR + 1.04, 0);
    localColliders.push({ minX: -1.2, maxX: 1.2, minY: 0, maxY: 2.3, minZ: -1.3, maxZ: 1.3 });
    group.add(batch.build(mats, true, true));
  } else if (subtype === 'emptyLotPlanks') {
    const batch = new GeometryBatcher();
    const plankMat = mats.woodSlats('#be9360');
    for (let i = 0; i < 4; i++) {
      batch.addBox(2.6, 0.11, 0.3, plankMat, 0, 0.08 + i * 0.12, (i % 2) * 0.18, 0, 0.12 - i * 0.03, 0, true);
    }
    group.add(batch.build(mats, true, true));
  } else if (subtype === 'kaminari') {
    const kam = LANDMARKS.kaminari;
    const lotRight = LANDMARKS.emptyLot.x + LANDMARKS.emptyLot.innerW * 0.5;
    const kamHouse = buildHouse(
      {
        x: 0,
        z: 0,
        width: kam.width,
        depth: kam.depth,
        floors: 2,
        roofType: 'irimoya',
        roofColor: PALETTE.kaminariRoof,
        wallColor: PALETTE.woodDark,
        wallStyle: 'wood',
        trimColor: '#5c4330',
        rotationY: 0,
        hasBalcony: false,
        hasVerandaRoof: true,
        skipFrontWindowOnNegX: true,
        seed: 1002,
      },
      mats,
      localColliders
    );
    group.add(kamHouse);

    // Kaminari's yard grass pad
    const kxMin = lotRight + 0.2 - kam.x;
    const kxMax = kam.compoundW * 0.5;
    const padBatch = new GeometryBatcher();
    padBatch.addBox(kxMax - kxMin, 0.05, kam.compoundD, mats.grassGround('#83b363'), (kxMin + kxMax) * 0.5, 0.025, -kam.z);
    group.add(padBatch.build(mats, false, true));

    // Breakable window mesh
    const winFrameGeo = new THREE.BoxGeometry(0.14, 1.4, 1.56);
    const kaminariWindow = new THREE.Mesh(winFrameGeo, mats.windowGlass('#a9cde3'));
    kaminariWindow.name = 'kaminariWindow';
    kaminariWindow.position.set(-kam.width * 0.5 - 0.04, 2.05, 0.5);
    kaminariWindow.castShadow = true;
    const latticeMat = mats.toon('#5a422f', 'kaminariLattice');
    for (const dz of [-0.48, 0, 0.48]) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.4, 0.05), latticeMat);
      bar.position.set(0, 0, dz);
      kaminariWindow.add(bar);
    }
    for (const dy of [-0.38, 0, 0.38]) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.05, 1.56), latticeMat);
      bar.position.set(0, dy, 0);
      kaminariWindow.add(bar);
    }
    group.add(kaminariWindow);
    applyObjectTransform(group, obj);
    return { group, localColliders, kaminariWindow };
  } else if (subtype === 'nobita') {
    const nobitaHouse = new NobitaHouseSystem(quality, mats);
    group.add(nobitaHouse.root);
    applyObjectTransform(group, obj);
    return { group, localColliders: [], nobitaHouse };
  } else if (subtype === 'nobitaShed') {
    const batch = new GeometryBatcher();
    const concreteMat = mats.detailedConcrete('#a9a8a2', 2);
    const bodyMat = mats.plasterWall('#efe6d5');
    const trimWood = mats.woodSlats('#6e4e34');
    const doorWood = mats.woodSlats('#8f6847');
    const railMetal = mats.toon('#7d8792', 'shedMetal');
    const gutterMat = mats.toon('#5d656e', 'shedGutter');
    // Concrete block footings elevating storeroom slightly above soil
    for (const fx of [-1.18, 0, 1.18]) {
      for (const fz of [-0.92, 0.92]) {
        batch.addBox(0.32, 0.16, 0.32, concreteMat, fx, 0.08, fz, 0, 0, 0, true);
      }
    }
    // Lower concrete sill & main plaster storeroom body
    batch.addBox(2.76, 0.12, 2.16, concreteMat, 0, 0.2, 0, 0, 0, 0, true);
    batch.addBox(2.68, 2.04, 2.08, bodyMat, 0, 1.24, 0, 0, 0, 0, true);
    // Corner wooden structural posts & top/bottom wainscot rail
    for (const cx of [-1.34, 1.34]) {
      for (const cz of [-1.04, 1.04]) {
        batch.addBox(0.09, 2.08, 0.09, trimWood, cx, 1.24, cz, 0, 0, 0, true);
      }
    }
    batch.addBox(2.74, 0.08, 2.14, trimWood, 0, 2.22, 0);
    // Front concrete threshold step (+Z is shed front)
    batch.addBox(1.56, 0.14, 0.42, concreteMat, 0, 0.07, 1.24, 0, 0, 0, true);
    // Recessed double sliding storeroom doors with aluminum top/bottom tracks & vertical pulls
    batch.addBox(1.54, 1.94, 0.08, trimWood, 0, 1.22, 1.04);
    batch.addBox(1.58, 0.06, 0.11, railMetal, 0, 2.18, 1.08);
    batch.addBox(1.58, 0.05, 0.11, railMetal, 0, 0.26, 1.08);
    // Left & right sliding door leaves (staggered depth)
    batch.addBox(0.72, 1.84, 0.045, doorWood, -0.34, 1.22, 1.065);
    batch.addBox(0.72, 1.84, 0.045, doorWood, 0.34, 1.22, 1.095);
    // Recessed vertical metal handles & brass padlock hasp
    batch.addBox(0.035, 0.22, 0.035, railMetal, -0.06, 1.18, 1.11);
    batch.addBox(0.035, 0.22, 0.035, railMetal, 0.06, 1.18, 1.135);
    // Small high frosted-glass utility window on front right & louvered vent on side
    batch.addBox(0.46, 0.34, 0.06, trimWood, 0.98, 1.78, 1.05);
    batch.addBox(0.38, 0.26, 0.04, mats.windowGlass('#6f8fa8'), 0.98, 1.78, 1.07);
    batch.addBox(0.05, 0.32, 0.48, railMetal, -1.36, 1.86, 0);
    // Overhanging Japanese tiled gable roof + eaves fascia + front rain gutter & downspout
    batch.add(createGableRoofGeometry(3.26, 0.86, 2.66), mats.roofTiles(PALETTE.nobitaRoof), 0, 2.24, 0, 0, 0, 0, true);
    batch.addBox(3.22, 0.09, 0.09, gutterMat, 0, 2.22, 1.36);
    batch.addBox(3.22, 0.09, 0.09, gutterMat, 0, 2.22, -1.36);
    batch.addCylinder(0.035, 0.035, 2.2, 6, gutterMat, 1.44, 1.12, 1.22);
    localColliders.push({ minX: -1.46, maxX: 1.46, minY: 0, maxY: 3.0, minZ: -1.16, maxZ: 1.28 });
    group.add(batch.build(mats, true, true));
  } else if (subtype === 'suneo') {
    const mansion = new MansionExteriorSystem(mats, quality);
    group.add(mansion.group);
    localColliders.push(...mansion.localColliders);
    applyObjectTransform(group, obj);
    return { group, localColliders, koiFish: mansion.koiFish, mansion };
  } else if (subtype === 'suneoGarage') {
    // Included inside rebuilt MansionExteriorSystem (6x6 attached garage, purple sedan silhouette)
    return { group, localColliders };
  } else if (subtype === 'suneoPond') {
    // Included inside rebuilt MansionExteriorSystem (koi pond, arched bridge, fountain, 3 lanterns, pine)
    return { group, localColliders };
  } else if (subtype === 'shizuka') {
    const gardenHouse = new GardenHouseExteriorSystem(mats);
    group.add(gardenHouse.group);
    localColliders.push(...gardenHouse.localColliders);
    applyObjectTransform(group, obj);
    return { group, localColliders, gardenHouse };
  } else if (subtype === 'shizukaFlowers') {
    // Removed per Task 5B REF-S1 (flower beds now live strictly behind the wall on the side/rear garden)
    return { group, localColliders };
  } else if (subtype === 'shizukaNeighborDark') {
    const sDark = LANDMARKS.shizukaNeighborDark;
    const h = buildHouse(
      {
        x: 0,
        z: 0,
        width: sDark.width,
        depth: sDark.depth,
        floors: 2,
        roofType: 'irimoya',
        roofColor: '#5c626b',
        wallColor: '#7c5e46',
        wallStyle: 'wood',
        trimColor: '#5c4432',
        rotationY: 0,
        hasBalcony: false,
        compound: {
          w: sDark.compoundW,
          d: sDark.compoundD,
          wallHeight: 1.05,
          gateSide: 'pz',
          gateWidth: 2.3,
          style: 'wood',
          yardGround: 'dirt',
        },
        seed: 2055,
      },
      mats,
      localColliders
    );
    if (h.children.length >= 2) h.children[1].userData.subLayer = 'walls';
    group.add(h);
  } else if (subtype === 'gian') {
    const cornerStore = new CornerStoreExteriorSystem(mats, quality);
    group.add(cornerStore.group);
    localColliders.push(...cornerStore.localColliders);
    applyObjectTransform(group, obj);
    return { group, localColliders, cornerStore };
  } else if (subtype === 'dekisugi') {
    const smartHouse = new SmartHouseExteriorSystem(mats, quality);
    group.add(smartHouse.group);
    localColliders.push(...smartHouse.localColliders);
    applyObjectTransform(group, obj);
    return { group, localColliders, smartHouse };
  } else if (subtype === 'school') {
    const schoolExterior = buildSchoolExterior(mats);
    group.add(schoolExterior.group);
    localColliders.push(...schoolExterior.localColliders);
    applyObjectTransform(group, obj);
    return { group, localColliders, schoolExterior };
  } else if (subtype === 'urayamaShrine') {
    const batch = new GeometryBatcher();
    const stonePlinthMat = mats.boundaryMasonry('ashlar_stone', '#bab4a6');
    const stoneStepMat = mats.detailedConcrete('#d8d3c6', 2);
    const stoneDarkMat = mats.toon('#706b62', 'urayamaShrineStoneDark');
    const cedarMat = mats.woodSlats('#845635');
    const darkWoodMat = mats.toon('#563721', 'urayamaShrineDarkWood');
    const lightWoodMat = mats.toon('#b08354', 'urayamaShrineLightWood');
    const plasterMat = mats.plasterWall('#f3ecdd');
    const vermilionMat = mats.toon('#c83d2f', 'urayamaShrineVermilion');
    const goldMat = mats.toon('#dfb654', 'urayamaShrineGold');
    const darkInteriorMat = mats.toon('#261d17', 'urayamaShrineInterior');
    const roofTileMat = mats.roofTiles(PALETTE.shrineRoof);
    const ropeMat = mats.toon('#e4ca82', 'urayamaShrineShimenawa');
    const paperMat = mats.toon('#fcf9f0', 'urayamaShrineShide');

    // Center of shrine hall anchored cleanly at (-0.4, 0, -0.7) inside the 7.2x6.6 terrace
    const sx = -0.4;
    const sz = -0.7;

    // 1. Stepped carved granite foundation (Kidan) + beveled top coping + 4 grand front stone steps
    batch.addBox(7.2, 2.15, 6.6, stonePlinthMat, 0, -0.95, 0, 0, 0, 0, true);
    batch.addBox(7.42, 0.14, 6.82, stoneStepMat, 0, 0.16, 0, 0, 0, 0, false);
    // Raised inner stone shrine dais
    batch.addBox(5.2, 0.44, 4.2, stonePlinthMat, sx, 0.42, sz, 0, 0, 0, true);
    batch.addBox(5.36, 0.10, 4.36, stoneStepMat, sx, 0.66, sz, 0, 0, 0, false);
    // 4 Front carved granite approach steps + low cheek walls
    for (let st = 0; st < 4; st++) {
      batch.addBox(2.05, 0.15, 0.34, stoneStepMat, sx, 0.25 + st * 0.14, sz + 2.68 - st * 0.26, 0, 0, 0, false);
    }
    for (const side of [-1.14, 1.14]) {
      batch.addBox(0.22, 0.56, 1.15, stoneDarkMat, sx + side, 0.46, sz + 2.34, 0, 0, 0, false);
    }

    // 2. Elevated Cedar Wood Veranda (Engawa) + Stilt Supports + Vermilion Koran Railings & Brass Giboshi Caps
    const deckY = 0.88;
    batch.addBox(4.85, 0.16, 3.85, cedarMat, sx, deckY, sz + 0.08, 0, 0, 0, true);
    for (const px of [-2.22, -1.04, 1.04, 2.22]) {
      // Short support stilts under front veranda edge
      batch.addCylinder(0.075, 0.085, 0.34, 8, darkWoodMat, sx + px, 0.72, sz + 1.88, 0, 0, 0, false);
      // Vermilion railing posts + gilded brass giboshi finials
      batch.addCylinder(0.06, 0.065, 0.76, 8, vermilionMat, sx + px, deckY + 0.44, sz + 1.88, 0, 0, 0, false);
      batch.add(new THREE.SphereGeometry(0.078, 8, 6), goldMat, sx + px, deckY + 0.86, sz + 1.88, 0, 0, 0, false);
    }
    for (const side of [-2.22, 2.22]) {
      // Back corner railing posts
      batch.addCylinder(0.06, 0.065, 0.76, 8, vermilionMat, sx + side, deckY + 0.44, sz - 1.72, 0, 0, 0, false);
      batch.add(new THREE.SphereGeometry(0.078, 8, 6), goldMat, sx + side, deckY + 0.86, sz - 1.72, 0, 0, 0, false);
      // Side double vermilion rails
      batch.addBox(0.085, 0.085, 3.66, vermilionMat, sx + side, deckY + 0.68, sz + 0.08, 0, 0, 0, false);
      batch.addBox(0.065, 0.065, 3.66, vermilionMat, sx + side, deckY + 0.38, sz + 0.08, 0, 0, 0, false);
    }
    // Front left & right vermilion railings flanking open entrance stairs
    for (const side of [-1, 1]) {
      batch.addBox(1.26, 0.085, 0.085, vermilionMat, sx + side * 1.63, deckY + 0.68, sz + 1.88, 0, 0, 0, false);
      batch.addBox(1.26, 0.065, 0.065, vermilionMat, sx + side * 1.63, deckY + 0.38, sz + 1.88, 0, 0, 0, false);
    }

    // 3. Sanctuary Hall (Haiden): Warm Cream Plaster + Cedar Wainscot + Structural Timber Pillars + Recessed Koushi-do Lattice Doors
    batch.addBox(3.62, 2.28, 2.52, plasterMat, sx, deckY + 1.22, sz - 0.28, 0, 0, 0, true);
    batch.addBox(3.68, 0.92, 2.58, cedarMat, sx, deckY + 0.54, sz - 0.28, 0, 0, 0, false);
    // Horizontal dark wood nageshi tie-beams around perimeter
    batch.addBox(3.74, 0.14, 2.64, darkWoodMat, sx, deckY + 1.04, sz - 0.28, 0, 0, 0, false);
    batch.addBox(3.74, 0.16, 2.64, darkWoodMat, sx, deckY + 2.24, sz - 0.28, 0, 0, 0, false);

    // Corner & bay structural round columns
    for (const px of [-1.80, -0.96, 0.96, 1.80]) {
      batch.addCylinder(0.10, 0.115, 2.38, 10, vermilionMat, sx + px, deckY + 1.26, sz + 0.98, 0, 0, 0, true);
    }
    for (const px of [-1.80, 1.80]) {
      batch.addCylinder(0.10, 0.115, 2.38, 10, darkWoodMat, sx + px, deckY + 1.26, sz - 1.54, 0, 0, 0, false);
    }

    // Deeply recessed traditional wooden lattice sliding doors (Koushi-do) with dark inner sanctuary depth
    batch.addBox(1.86, 1.88, 0.10, darkInteriorMat, sx, deckY + 1.06, sz + 0.96, 0, 0, 0, false);
    for (let li = -4; li <= 4; li++) {
      batch.addBox(0.05, 1.86, 0.05, lightWoodMat, sx + li * 0.22, deckY + 1.06, sz + 1.01, 0, 0, 0, false);
    }
    for (const ly of [0.46, 0.92, 1.38, 1.82]) {
      batch.addBox(1.88, 0.05, 0.05, lightWoodMat, sx, deckY + ly, sz + 1.01, 0, 0, 0, false);
    }
    // Side decorative lattice windows (left & right walls)
    for (const side of [-1, 1]) {
      batch.addBox(0.08, 0.84, 1.12, darkInteriorMat, sx + side * 1.82, deckY + 1.54, sz - 0.28, 0, 0, 0, false);
      for (let wi = -2; wi <= 2; wi++) {
        batch.addBox(0.05, 0.84, 0.045, lightWoodMat, sx + side * 1.85, deckY + 1.54, sz - 0.28 + wi * 0.22, 0, 0, 0, false);
      }
    }

    // Proud front porch columns supporting projecting Kohai entrance roof + overhead beam + gilded Hengaku shrine plaque
    for (const px of [-1.06, 1.06]) {
      batch.addCylinder(0.095, 0.11, 2.32, 10, vermilionMat, sx + px, deckY + 1.22, sz + 1.78, 0, 0, 0, true);
      batch.addBox(0.24, 0.12, 0.24, stoneDarkMat, sx + px, deckY + 0.10, sz + 1.78, 0, 0, 0, false);
    }
    batch.addBox(2.58, 0.16, 0.18, vermilionMat, sx, deckY + 2.28, sz + 1.78, 0, 0, 0, true);
    batch.addBox(0.74, 0.48, 0.08, darkInteriorMat, sx, deckY + 2.12, sz + 1.86, 0, 0, 0, false);
    batch.addBox(0.60, 0.34, 0.04, goldMat, sx, deckY + 2.12, sz + 1.90, 0, 0, 0, false);

    // 4. Sweeping Multi-Tiered Gabled Japanese Shrine Roof (Shinmei / Irimoya) + Rafters + Chigi Finials + Katsuogi Ridge Logs!
    batch.add(createGableRoofGeometry(5.65, 1.85, 4.15), roofTileMat, sx, deckY + 2.36, sz - 0.22, 0, 0, 0, true);
    // Projecting sloped front Kohai canopy roof + carved gable trim
    batch.addBox(3.10, 0.16, 1.65, roofTileMat, sx, deckY + 2.52, sz + 1.56, 0.34, 0, 0, true);
    // Exposed wooden eaves rafters (Taruki) beneath front overhang
    for (let ri = -5; ri <= 5; ri++) {
      batch.addBox(0.065, 0.075, 1.45, lightWoodMat, sx + ri * 0.26, deckY + 2.40, sz + 1.52, 0.34, 0, 0, false);
    }
    // Heavy carved dark main ridge beam + 5 horizontal Katsuogi ridge logs + 2 pairs of crossed Chigi roof finials with gold tips!
    batch.addBox(5.88, 0.24, 0.38, darkWoodMat, sx, deckY + 4.18, sz - 0.22, 0, 0, 0, true);
    for (const kx of [-1.45, -0.72, 0, 0.72, 1.45]) {
      batch.addCylinder(0.11, 0.11, 1.05, 8, darkWoodMat, sx + kx, deckY + 4.38, sz - 0.22, Math.PI * 0.5, 0, 0, false);
      batch.addCylinder(0.116, 0.116, 0.10, 8, goldMat, sx + kx, deckY + 4.38, sz - 0.22 + 0.48, Math.PI * 0.5, 0, 0, false);
      batch.addCylinder(0.116, 0.116, 0.10, 8, goldMat, sx + kx, deckY + 4.38, sz - 0.22 - 0.48, Math.PI * 0.5, 0, 0, false);
    }
    for (const cxEnd of [-2.18, 2.18]) {
      for (const tilt of [-0.52, 0.52]) {
        batch.addBox(0.13, 1.32, 0.16, lightWoodMat, sx + cxEnd, deckY + 4.36, sz - 0.22, tilt, 0, 0, true);
      }
    }

    // 5. Sacred Shinto Accents: Braided Shimenawa Rope + White Shide Streamers + Brass Suzu Bell + Saisen-bako Offering Box + Stone Lanterns
    batch.addCylinder(0.105, 0.075, 2.25, 10, ropeMat, sx, deckY + 2.08, sz + 1.82, 0, 0, Math.PI * 0.5, false);
    for (const shx of [-0.72, -0.36, 0, 0.36, 0.72]) {
      batch.addBox(0.11, 0.26, 0.025, paperMat, sx + shx, deckY + 1.86, sz + 1.86, 0, 0, 0.20, false);
      batch.addBox(0.10, 0.22, 0.025, paperMat, sx + shx + 0.03, deckY + 1.64, sz + 1.86, 0, 0, -0.20, false);
    }
    // Gilded brass Suzu bell + thick braided red-white pull cord
    batch.add(new THREE.SphereGeometry(0.15, 12, 10), goldMat, sx, deckY + 1.92, sz + 1.56, 0, 0, 0, false);
    batch.addCylinder(0.055, 0.068, 1.18, 8, mats.toon('#ebe2ce', 'urayamaShrineBellCord'), sx, deckY + 1.24, sz + 1.56, 0, 0, 0, false);
    batch.addCylinder(0.062, 0.062, 0.24, 8, vermilionMat, sx, deckY + 1.06, sz + 1.56, 0, 0, 0, false);
    // Detailed slatted wooden Saisen-bako offering box at top of steps
    batch.addBox(1.48, 0.64, 0.62, darkWoodMat, sx, deckY + 0.38, sz + 1.48, 0, 0, 0, true);
    batch.addBox(1.38, 0.06, 0.50, darkInteriorMat, sx, deckY + 0.71, sz + 1.48, 0, 0, 0, false);
    for (let sl = -2; sl <= 2; sl++) {
      batch.addBox(1.34, 0.045, 0.045, lightWoodMat, sx, deckY + 0.74, sz + 1.48 + sl * 0.09, 0, 0, 0, false);
    }
    // Flanking carved stone Toro lanterns on front terrace corners
    addStoneLantern(batch, mats, sx - 2.65, 0.22, sz + 2.35, 1.05);
    addStoneLantern(batch, mats, sx + 2.65, 0.22, sz + 2.35, 1.05);

    localColliders.push({ minX: sx - 2.45, maxX: sx + 2.45, minY: 0, maxY: 5.4, minZ: sz - 1.95, maxZ: sz + 1.85 });
    group.add(batch.build(mats, true, true));
  } else if (subtype === 'urayamaTorii') {
    const batch = new GeometryBatcher();
    const toriiMat = mats.toon(PALETTE.toriiRed, 'toriiRed');
    batch.addCylinder(0.16, 0.2, 3.5, 8, toriiMat, -1.35, 1.75, 0, 0, 0, 0, true);
    batch.addCylinder(0.16, 0.2, 3.5, 8, toriiMat, 1.35, 1.75, 0, 0, 0, 0, true);
    batch.addBox(4.2, 0.28, 0.34, toriiMat, 0, 3.55, 0, 0, 0, 0, true);
    batch.addBox(4.5, 0.14, 0.42, mats.toon('#2e2a28'), 0, 3.74, 0);
    batch.addBox(3.4, 0.2, 0.22, toriiMat, 0, 2.85, 0, 0, 0, 0, true);
    batch.addBox(0.36, 0.55, 0.28, mats.toon('#2d2926'), 0, 3.18, 0);
    addStoneLantern(batch, mats, -2.3, 0, 0, 1.0);
    addStoneLantern(batch, mats, 2.3, 0, 0, 1.0);
    localColliders.push({ minX: -1.6, maxX: -1.1, minY: 0, maxY: 3.6, minZ: -0.25, maxZ: 0.25 });
    localColliders.push({ minX: 1.1, maxX: 1.6, minY: 0, maxY: 3.6, minZ: -0.25, maxZ: 0.25 });
    group.add(batch.build(mats, true, true));
  } else if (subtype === 'urayamaSouthBridge' || subtype === 'urayamaEastBridge') {
    const batch = new GeometryBatcher();
    const woodDeck = mats.woodSlats('#a87a4c');
    const woodRail = mats.toon('#7d5533', 'bridgeWoodPost');
    const borderTimber = mats.toon('#694a30', 'bridgeBorderWoodBark');
    const borderStone = mats.toon('#9a958b', 'bridgeBorderStone');
    const borderStoneDark = mats.toon('#7a756c', 'bridgeBorderStoneCurb');
    const segs = 7;
    const span = 5.8;
    const width = 2.8;
    for (let i = 0; i < segs; i++) {
      const t = (i + 0.5) / segs - 0.5;
      const localZ = t * span;
      const archY = 0.25 + Math.cos(t * Math.PI) * 0.72;
      const slope = -Math.sin(t * Math.PI) * 0.35;
      batch.addBox(width, 0.18, span / segs + 0.08, woodDeck, 0, archY, localZ, slope, 0, 0, true);
      for (const side of [-1, 1]) {
        const rx = side * (width * 0.46);
        batch.addBox(0.12, 0.9, 0.12, woodRail, rx, archY + 0.45, localZ);
        batch.addBox(0.12, 0.1, span / segs + 0.12, woodRail, rx, archY + 0.88, localZ, slope, 0, 0);
      }
    }
    // Slim matte stone & weathered-timber transition border where the bridge meets the dirt path at both ends
    for (const endSign of [-1, 1]) {
      const slopeTilt = -endSign * 0.18;
      // Thin weathered timber sleeper cap flush against the bridge deck end
      batch.addBox(width + 0.10, 0.18, 0.16, borderTimber, 0, 0.16, endSign * 2.98, slopeTilt * 0.8, 0, 0, true);
      // Slim beveled matte stone threshold border grounded firmly into the dirt approach
      batch.addBox(width + 0.32, 0.26, 0.28, borderStone, 0, 0.07, endSign * 3.19, slopeTilt, 0, 0, true);
      // Low matte stone cheek-curb blocks framing left & right edges of the bridge-to-dirt seam
      for (const side of [-1, 1]) {
        batch.addBox(0.24, 0.32, 0.48, borderStoneDark, side * (width * 0.5 + 0.06), 0.11, endSign * 3.08, slopeTilt * 0.5, 0, 0, true);
      }
      // 4 thin flat matte granite stepping border stones feathering smoothly into the dirt path
      for (const sx of [-1.02, -0.34, 0.34, 1.02]) {
        batch.addBox(0.56, 0.10, 0.24, borderStoneDark, sx, 0.03, endSign * 3.45, slopeTilt * 0.6, 0, 0, false);
      }
    }
    group.add(batch.build(mats, true, true));
  } else if (subtype === 'station') {
    const rail = LANDMARKS.railway;
    const halfLen = rail.platformLen * 0.5;
    const platH = 0.88;
    const batch = new GeometryBatcher();

    const concMat = mats.detailedConcrete('#a6a39c', 3);
    const concDarkMat = mats.detailedConcrete('#7d7b76', 3);
    const yellowTenjiMat = new THREE.MeshStandardMaterial({
      color: '#b8952e',
      roughness: 0.88,
      metalness: 0.03,
    });
    const steelBlueMat = new THREE.MeshStandardMaterial({
      color: '#4e5864',
      metalness: 0.48,
      roughness: 0.50,
    });
    const darkSteelMat = new THREE.MeshStandardMaterial({
      color: '#343b43',
      metalness: 0.54,
      roughness: 0.54,
    });
    const baseFlangeMat = new THREE.MeshStandardMaterial({
      color: '#454e58',
      metalness: 0.65,
      roughness: 0.44,
    });
    const anchorBoltMat = new THREE.MeshStandardMaterial({
      color: '#939ca6',
      metalness: 0.78,
      roughness: 0.34,
    });
    const weldBeadMat = new THREE.MeshStandardMaterial({
      color: '#2c3239',
      metalness: 0.58,
      roughness: 0.62,
    });
    const chromeMat = new THREE.MeshStandardMaterial({
      color: '#b7c0c9',
      metalness: 0.72,
      roughness: 0.36,
    });
    const woodBenchMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      map: mats.woodSlats('#725a43').map ?? undefined,
      roughness: 0.88,
      metalness: 0.02,
    });
    const plasterMat = mats.plasterWall('#dedad0');
    const wainscotMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      map: mats.woodSlats('#6e553e').map ?? undefined,
      roughness: 0.86,
      metalness: 0.02,
    });
    const canopyRoofMat = new THREE.MeshStandardMaterial({
      color: '#667887',
      roughness: 0.46,
      metalness: 0.14,
    });
    const canopySoffitMat = new THREE.MeshStandardMaterial({
      color: '#6e7680',
      roughness: 0.62,
      metalness: 0.16,
      emissive: new THREE.Color('#3c4652'),
      emissiveIntensity: 0.18,
    });
    const canopyPurlinMat = new THREE.MeshStandardMaterial({
      color: '#56606b',
      roughness: 0.56,
      metalness: 0.30,
      emissive: new THREE.Color('#27303a'),
      emissiveIntensity: 0.12,
    });
    const aluHousingMat = new THREE.MeshStandardMaterial({
      color: '#c4ccd4',
      roughness: 0.38,
      metalness: 0.34,
      emissive: new THREE.Color('#4c545e'),
      emissiveIntensity: 0.12,
    });
    const glassMat = mats.windowGlass('#7f9fb3');
    const lampMat = new THREE.MeshStandardMaterial({
      color: '#f2ead4',
      emissive: new THREE.Color('#ffe5b0'),
      emissiveIntensity: 0.45,
      roughness: 0.28,
      metalness: 0.04,
    });
    const canopyLampMat = new THREE.MeshStandardMaterial({
      color: '#fff2d6',
      emissive: new THREE.Color('#fff2d6'),
      emissiveIntensity: 1.15,
      roughness: 0.22,
      metalness: 0.02,
    });
    const gateGreenMat = new THREE.MeshStandardMaterial({
      color: '#3ca363',
      emissive: new THREE.Color('#2d9654'),
      emissiveIntensity: 0.35,
      roughness: 0.38,
      metalness: 0.08,
    });
    const shelterRoofMat = new THREE.MeshStandardMaterial({
      color: '#667887',
      roughness: 0.46,
      metalness: 0.10,
      transparent: true,
      opacity: 0.80,
    });

    // 1. Walkable Concrete Platform (local x: -3.32..+1.35 -> world -37.82..-33.15, flush beside track1X train doors!)
    batch.addBox(4.67, platH, rail.platformLen, concMat, -0.985, platH * 0.5, 0, 0, 0, 0, true);
    // Track-side dark concrete coping lip + weathered ochre tactile Braille safety strip (tenji blocks!)
    batch.addBox(0.22, 0.14, rail.platformLen + 0.04, concDarkMat, -3.28, platH - 0.05, 0);
    batch.addBox(0.30, 0.03, rail.platformLen - 0.8, yellowTenjiMat, -2.90, platH + 0.015, 0);
    // Subtle dark concrete base plinth along east platform edge
    batch.addBox(0.14, platH, rail.platformLen, concDarkMat, 1.32, platH * 0.5, 0);

    // 2. Detailed Japanese Railway Concrete Staircases (East Concourse + South Access)
    // Multi-step concrete risers, beveled dark-granite nosings, anti-slip brass strips, solid cheek curb walls,
    // top/bottom tactile yellow tenji landing strips, drainage grates & dual-tier brushed stainless handrails!
    // (getGroundHeight() stays a smooth slope underneath so walking/running up & down never snags!)
    const eastSteps = 6;
    const eastRunTotal = 2.22;
    const eastStepRun = eastRunTotal / eastSteps;
    const eastStepRise = platH / eastSteps;
    const eastSlope = Math.atan2(platH, eastRunTotal);
    const eastRampLen = Math.hypot(eastRunTotal, platH);
    const brassStripMat = new THREE.MeshStandardMaterial({
      color: '#a88a3c',
      metalness: 0.62,
      roughness: 0.44,
    });
    const grateMat = new THREE.MeshStandardMaterial({
      color: '#3d4248',
      metalness: 0.62,
      roughness: 0.58,
    });
    const plazaTileMat = mats.detailedConcrete('#b4b0a7', 6);
    const curbCapMat = mats.detailedConcrete('#918e87', 2);

    // East Staircase: local x from +1.34 (y=0.88) down to +3.56 (y=0.0), width z: -2.70..+2.70
    for (let s = 0; s < eastSteps; s++) {
      const stepTopY = platH - s * eastStepRise;
      const sx = 1.34 + (s + 0.5) * eastStepRun;
      // Solid grounded concrete riser body
      batch.addBox(eastStepRun + 0.03, stepTopY, 5.40, concMat, sx, stepTopY * 0.5, 0, 0, 0, 0, true);
      // Beveled dark-granite tread nosing lip projecting 2cm over riser shadow line
      batch.addBox(eastStepRun + 0.05, 0.038, 5.42, concDarkMat, sx + 0.012, stepTopY - 0.014, 0, 0, 0, 0, true);
      // Anti-slip brushed brass nosing grip strip along step front edge
      batch.addBox(0.052, 0.012, 5.10, brassStripMat, sx + eastStepRun * 0.5 - 0.02, stepTopY + 0.008, 0, 0, 0, 0, false);
    }
    // Tactile yellow tenji warning landing pads at top & bottom of East stairs
    batch.addBox(0.32, 0.024, 5.04, yellowTenjiMat, 1.18, platH + 0.012, 0, 0, 0, 0, true);
    batch.addBox(0.34, 0.024, 5.04, yellowTenjiMat, 3.74, 0.012, 0, 0, 0, 0, true);
    // Cast-iron storm drainage grate trench flush across foot of stairs
    batch.addBox(0.24, 0.026, 5.36, grateMat, 3.98, 0.013, 0, 0, 0, 0, true);
    // Solid sloped concrete cheek-curb side walls with chamfered granite coping caps (z = +-2.76)
    for (const rz of [-2.76, 2.76]) {
      const cheekShape = new THREE.Shape();
      cheekShape.moveTo(0, 0);
      cheekShape.lineTo(eastRunTotal + 0.08, 0);
      cheekShape.lineTo(eastRunTotal + 0.08, 0.24);
      cheekShape.lineTo(0, platH + 0.22);
      cheekShape.closePath();
      const cheekGeo = new THREE.ExtrudeGeometry(cheekShape, { depth: 0.22, bevelEnabled: false });
      cheekGeo.translate(0, 0, -0.11);
      batch.addGeometry(cheekGeo, concDarkMat, 1.34, 0, rz, 0, 0, 0, true);
      // Coping stone cap on sloped cheek wall
      batch.addBox(eastRampLen + 0.14, 0.055, 0.27, curbCapMat, 2.46, platH * 0.5 + 0.24, rz, 0, 0, -eastSlope, true);
      // Dual-tier brushed stainless steel handrails (top grab rail + safety mid rail + vertical balusters + flange plates!)
      batch.addCylinder(0.026, 0.026, eastRampLen + 0.18, 10, chromeMat, 2.46, platH * 0.5 + 0.94, rz, 0, 0, Math.PI / 2 - eastSlope, true);
      batch.addCylinder(0.018, 0.018, eastRampLen + 0.16, 8, chromeMat, 2.46, platH * 0.5 + 0.62, rz, 0, 0, Math.PI / 2 - eastSlope, true);
      for (const frac of [0.02, 0.34, 0.66, 0.98]) {
        const px = 1.38 + frac * eastRunTotal;
        const baseY = platH * (1 - frac) + 0.24;
        batch.addCylinder(0.026, 0.026, 0.72, 8, chromeMat, px, baseY + 0.36, rz, 0, 0, 0, true);
        batch.addCylinder(0.058, 0.058, 0.032, 8, darkSteelMat, px, baseY + 0.016, rz, 0, 0, 0, true);
        batch.addSphere(0.034, 8, 6, chromeMat, px, baseY + 0.72, rz, 0, 0, 0, true);
      }
    }
    // Center dividing stainless handrail anchored strictly on stairs edge leaving two wide 2.55m stair lanes!
    batch.addCylinder(0.024, 0.024, eastRampLen + 0.12, 10, chromeMat, 2.46, platH * 0.5 + 0.86, 0, 0, 0, Math.PI / 2 - eastSlope, true);
    for (const frac of [0.04, 0.50, 0.96]) {
      const px = 1.38 + frac * eastRunTotal;
      const baseY = platH * (1 - frac);
      batch.addCylinder(0.024, 0.024, 0.86, 8, chromeMat, px, baseY + 0.43, 0, 0, 0, 0, true);
      batch.addCylinder(0.056, 0.056, 0.03, 8, darkSteelMat, px, baseY + 0.015, 0, 0, 0, 0, true);
    }

    // South End Detailed Concrete Staircase: z from +halfLen (y=0.88) down to +halfLen+2.22 (y=0.0), x in [-3.15, +1.2]
    const southSteps = 6;
    const southStepRun = eastRunTotal / southSteps;
    const southSlope = Math.atan2(platH, eastRunTotal);
    for (let s = 0; s < southSteps; s++) {
      const stepTopY = platH - s * eastStepRise;
      const sz = halfLen + (s + 0.5) * southStepRun;
      batch.addBox(4.35, stepTopY, southStepRun + 0.03, concMat, -0.975, stepTopY * 0.5, sz, 0, 0, 0, true);
      batch.addBox(4.37, 0.038, southStepRun + 0.05, concDarkMat, -0.975, stepTopY - 0.014, sz + 0.012, 0, 0, 0, true);
      batch.addBox(4.05, 0.012, 0.052, brassStripMat, -0.975, stepTopY + 0.008, sz + southStepRun * 0.5 - 0.02, 0, 0, 0, false);
    }
    batch.addBox(4.02, 0.024, 0.32, yellowTenjiMat, -0.975, platH + 0.012, halfLen - 0.18, 0, 0, 0, true);
    batch.addBox(4.02, 0.024, 0.34, yellowTenjiMat, -0.975, 0.012, halfLen + eastRunTotal + 0.18, 0, 0, 0, true);
    for (const rx of [-3.21, 1.26]) {
      const sCheekShape = new THREE.Shape();
      sCheekShape.moveTo(0, 0);
      sCheekShape.lineTo(eastRunTotal + 0.08, 0);
      sCheekShape.lineTo(eastRunTotal + 0.08, 0.24);
      sCheekShape.lineTo(0, platH + 0.22);
      sCheekShape.closePath();
      const sCheekGeo = new THREE.ExtrudeGeometry(sCheekShape, { depth: 0.22, bevelEnabled: false });
      sCheekGeo.translate(0, 0, -0.11);
      sCheekGeo.rotateY(-Math.PI / 2);
      batch.addGeometry(sCheekGeo, concDarkMat, rx, 0, halfLen, 0, 0, 0, true);
      batch.addBox(0.27, 0.055, eastRampLen + 0.14, curbCapMat, rx, platH * 0.5 + 0.24, halfLen + 1.12, southSlope, 0, 0, true);
      batch.addCylinder(0.024, 0.024, eastRampLen + 0.14, 8, chromeMat, rx, platH * 0.5 + 0.90, halfLen + 1.12, Math.PI / 2 + southSlope, 0, 0, true);
      for (const frac of [0.04, 0.50, 0.96]) {
        const pz = halfLen + frac * eastRunTotal;
        const baseY = platH * (1 - frac) + 0.24;
        batch.addCylinder(0.024, 0.024, 0.68, 8, chromeMat, rx, baseY + 0.34, pz, 0, 0, 0, true);
        batch.addCylinder(0.054, 0.054, 0.03, 8, darkSteelMat, rx, baseY + 0.015, pz, 0, 0, 0, true);
      }
    }

    // Wide Open Interlocking Concrete Station East Plaza Paving (local x: +3.55..+10.22, z: -10.5..+9.5 -> world -30.95..-24.28!)
    batch.addBox(6.65, 0.03, 19.6, plazaTileMat, 6.90, 0.015, -0.5, 0, 0, 0, false);
    // Decorative tactile yellow guidance strip straight out the exit gate across the wide station plaza
    batch.addBox(5.6, 0.024, 0.34, yellowTenjiMat, 6.85, 0.022, 0.0, 0, 0, 0, false);
    // Slim brushed steel plaza perimeter bollards flanking the entrance corridor (zero obstruction!)
    for (const bz of [-2.45, 2.45]) {
      batch.addCylinder(0.065, 0.075, 0.86, 8, darkSteelMat, 5.55, 0.43, bz, 0, 0, 0, true);
      batch.addCylinder(0.068, 0.068, 0.08, 8, yellowTenjiMat, 5.55, 0.72, bz, 0, 0, 0, true);
      batch.addCylinder(0.052, 0.052, 0.07, 8, lampMat, 5.55, 0.86, bz, 0, 0, 0, true);
    }

    // 3. Detailed Painted Steel Truss Platform Canopy + Light-Grey Soffit + Recessed Fluorescent Fixtures
    const canopyLen = rail.platformLen - 1.2;
    const canopyCx = -0.85;
    const canopyCy = 3.92;
    const canopyTilt = 0.07;
    const canopyCos = Math.cos(canopyTilt);
    const canopySin = Math.sin(canopyTilt);
    const addCanopyPart = (
      w: number,
      h: number,
      d: number,
      mat: THREE.Material,
      u: number,
      v: number,
      z: number
    ) => {
      batch.addBox(
        w,
        h,
        d,
        mat,
        canopyCx + u * canopyCos - v * canopySin,
        canopyCy + u * canopySin + v * canopyCos,
        z,
        0,
        0,
        canopyTilt,
        false
      );
    };
    batch.addBox(5.15, 0.18, canopyLen, canopyRoofMat, canopyCx, canopyCy, 0, 0, 0, canopyTilt, false);
    // Crisp painted-steel light-grey underside ceiling soffit panels segmented per structural bay
    const soffitBays: Array<[number, number]> = [
      [-11.32, -10.06],
      [-9.94, -6.06],
      [-5.94, -2.06],
      [-1.94, 1.94],
      [2.06, 5.94],
      [6.06, 9.94],
      [10.06, 11.32],
    ];
    for (const [z0, z1] of soffitBays) {
      addCanopyPart(4.94, 0.032, z1 - z0, canopySoffitMat, 0, -0.106, (z0 + z1) * 0.5);
    }
    // Longitudinal cross-purlin structural ribs running along Z (flush between soffit and cross-girders)
    for (const pu of [-2.26, -1.54, -0.82, 0.62, 1.34, 2.06]) {
      addCanopyPart(0.06, 0.046, canopyLen - 0.14, canopyPurlinMat, pu, -0.145, 0);
    }
    // Fascia gutter trim along both canopy edges
    batch.addBox(0.10, 0.20, rail.platformLen - 1.1, steelBlueMat, -3.38, 3.71, 0);
    batch.addBox(0.10, 0.20, rail.platformLen - 1.1, steelBlueMat, 1.68, 4.04, 0);
    // Feathered dark ground-contact AO shadow textures & material helpers (skip BackSide outlines & static batching)
    const makeFeatheredAoTex = (mode: 'square' | 'rect', maxAlpha: number): THREE.CanvasTexture => {
      const w = 128;
      const h = mode === 'rect' ? 256 : 128;
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d')!;
      ctx.clearRect(0, 0, w, h);
      const img = ctx.createImageData(w, h);
      const data = img.data;
      // Signed-distance feathered rounded box for soft realistic ambient occlusion under plinths & benches
      const halfBoxX = mode === 'rect' ? 0.34 : 0.38;
      const halfBoxY = mode === 'rect' ? 0.54 : 0.38;
      const cornerR = mode === 'rect' ? 0.14 : 0.12;
      const feather = mode === 'rect' ? 0.42 : 0.50;
      for (let py = 0; py < h; py++) {
        const ny = (py + 0.5) / h * 2 - 1;
        for (let px = 0; px < w; px++) {
          const nx = (px + 0.5) / w * 2 - 1;
          const qx = Math.abs(nx) - (halfBoxX - cornerR);
          const qy = Math.abs(ny) - (halfBoxY - cornerR);
          const dist =
            Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) +
            Math.min(Math.max(qx, qy), 0) -
            cornerR;
          const t = Math.max(0, Math.min(1, 1 - dist / feather));
          const smooth = t * t * (3 - 2 * t);
          const idx = (py * w + px) * 4;
          data[idx] = 14;
          data[idx + 1] = 18;
          data[idx + 2] = 24;
          data[idx + 3] = Math.round(smooth * maxAlpha * 255);
        }
      }
      ctx.putImageData(img, 0, 0);
      const tex = new THREE.CanvasTexture(canvas);
      tex.needsUpdate = true;
      return tex;
    };
    const colAoMat = new THREE.MeshBasicMaterial({
      map: makeFeatheredAoTex('square', 0.42),
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const benchAoMat = new THREE.MeshBasicMaterial({
      map: makeFeatheredAoTex('rect', 0.34),
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const benchFootAoMat = new THREE.MeshBasicMaterial({
      map: makeFeatheredAoTex('square', 0.28),
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const addContactAoPad = (
      x: number,
      y: number,
      z: number,
      w: number,
      d: number,
      mat: THREE.MeshBasicMaterial
    ) => {
      const geo = new THREE.PlaneGeometry(w, d);
      geo.rotateX(-Math.PI / 2);
      const pad = new THREE.Mesh(geo, mat);
      pad.position.set(x, y, z);
      pad.castShadow = false;
      pad.receiveShadow = false;
      pad.renderOrder = 1;
      pad.userData.__skipAnimeOutline = true;
      pad.userData.__noStaticBatch = true;
      group.add(pad);
    };
    const makeChamferFrustumGeo = (topSize: number, botSize: number, height: number): THREE.BufferGeometry => {
      const raw = new THREE.CylinderGeometry(
        topSize * Math.SQRT1_2,
        botSize * Math.SQRT1_2,
        height,
        4
      );
      const flat = raw.toNonIndexed();
      raw.dispose();
      flat.computeVertexNormals();
      return flat;
    };
    const makeHexGeo = (radius: number, height: number): THREE.BufferGeometry => {
      const raw = new THREE.CylinderGeometry(radius, radius, height, 6);
      const flat = raw.toNonIndexed();
      raw.dispose();
      flat.computeVertexNormals();
      return flat;
    };
    const makeGussetGeo = (pts: Array<[number, number]>, thickness: number): THREE.BufferGeometry => {
      const shape = new THREE.Shape();
      shape.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) {
        shape.lineTo(pts[i][0], pts[i][1]);
      }
      shape.closePath();
      const raw = new THREE.ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: false });
      raw.translate(0, 0, -thickness * 0.5);
      const flat = raw.toNonIndexed();
      raw.dispose();
      flat.computeVertexNormals();
      return flat;
    };

    // 6 Steel H-columns with beveled stepped concrete plinths, bolted base flanges, gussets, splice brackets & knee braces
    const colX = -0.35;
    const girderCx = -0.45;
    const girderCy = 3.72;
    const girderTilt = 0.07;
    const girderH = 0.12;
    const girderCos = Math.cos(girderTilt);
    const girderTan = Math.tan(girderTilt);
    const girderBotAt = (x: number): number =>
      girderCy + (x - girderCx) * girderTan - (girderH * 0.5) / girderCos;
    const plinthTopY = platH + 0.162;
    const plateTopY = plinthTopY + 0.022;
    const colTopY = girderBotAt(colX) - 0.018;
    const colH = colTopY - plateTopY;
    const colMidY = (plateTopY + colTopY) * 0.5;

    for (const dz of [-10, -6, -2, 2, 6, 10]) {
      // Feathered ground-contact AO shadow pad flush on platform concrete beneath column plinth
      addContactAoPad(colX, platH + 0.004, dz, 0.84, 0.84, colAoMat);

      // Beveled stepped concrete plinth (2 crisp chamfered tiers grounded at platH)
      batch.addBox(0.40, 0.068, 0.40, concDarkMat, colX, platH + 0.034, dz, 0, 0, 0, false);
      batch.addGeometry(
        makeChamferFrustumGeo(0.36, 0.40, 0.020),
        concDarkMat,
        colX,
        platH + 0.078,
        dz,
        0,
        Math.PI / 4,
        0,
        false
      );
      batch.addBox(0.335, 0.048, 0.335, curbCapMat, colX, platH + 0.112, dz, 0, 0, 0, false);
      batch.addGeometry(
        makeChamferFrustumGeo(0.296, 0.335, 0.026),
        curbCapMat,
        colX,
        platH + 0.149,
        dz,
        0,
        Math.PI / 4,
        0,
        false
      );

      // Steel base flange plate (metalness 0.65, roughness 0.44) + weld collar + 4 base stiffener fins
      batch.addBox(0.268, 0.022, 0.268, baseFlangeMat, colX, plinthTopY + 0.011, dz, 0, 0, 0, false);
      batch.addBox(0.174, 0.012, 0.174, weldBeadMat, colX, plateTopY + 0.006, dz, 0, 0, 0, false);
      for (const sx of [-1, 1]) {
        batch.addGeometry(
          makeGussetGeo(
            [
              [0, 0],
              [sx * 0.044, 0],
              [0, 0.115],
            ],
            0.014
          ),
          baseFlangeMat,
          colX + sx * 0.080,
          plateTopY,
          dz,
          0,
          0,
          0,
          false
        );
      }
      for (const sz of [-1, 1]) {
        batch.addGeometry(
          makeGussetGeo(
            [
              [0, 0],
              [sz * 0.056, 0],
              [0, 0.105],
            ],
            0.014
          ),
          baseFlangeMat,
          colX,
          plateTopY,
          dz + sz * 0.020,
          0,
          -Math.PI / 2,
          0,
          false
        );
      }

      // 4 hex anchor bolts (flat washer + hex nut + exposed stud) sitting cleanly on base flange corners
      for (const bx of [-0.105, 0.105]) {
        for (const bz of [-0.105, 0.105]) {
          batch.addCylinder(0.019, 0.019, 0.006, 12, baseFlangeMat, colX + bx, plateTopY + 0.003, dz + bz, 0, 0, 0, false);
          batch.addGeometry(
            makeHexGeo(0.0145, 0.018),
            anchorBoltMat,
            colX + bx,
            plateTopY + 0.015,
            dz + bz,
            0,
            Math.PI / 6,
            0,
            false
          );
          batch.addCylinder(0.0085, 0.0085, 0.015, 8, anchorBoltMat, colX + bx, plateTopY + 0.0315, dz + bz, 0, 0, 0, false);
        }
      }

      // True steel H-column section (central web + west/east flanges matching exact 0.16 x 0.164 envelope)
      batch.addBox(0.040, colH, 0.132, steelBlueMat, colX, colMidY, dz, 0, 0, 0, false);
      batch.addBox(0.022, colH, 0.164, steelBlueMat, colX - 0.069, colMidY, dz, 0, 0, 0, false);
      batch.addBox(0.022, colH, 0.164, steelBlueMat, colX + 0.069, colMidY, dz, 0, 0, 0, false);

      // Overhead tilted steel cross-girder, cap plate, weld fillets & bolted side web splice cheek plates
      batch.addBox(3.9, girderH, 0.10, steelBlueMat, girderCx, girderCy, dz, 0, 0, girderTilt, false);
      const topCapY = girderBotAt(colX) - 0.010;
      batch.addBox(0.26, 0.020, 0.19, baseFlangeMat, colX, topCapY, dz, 0, 0, girderTilt, false);
      for (const sx of [-0.080, 0.080]) {
        batch.addBox(0.016, 0.012, 0.168, weldBeadMat, colX + sx, girderBotAt(colX + sx) - 0.022, dz, 0, 0, girderTilt, false);
      }
      for (const sideZ of [-1, 1]) {
        const spliceZ = dz + sideZ * 0.057;
        batch.addBox(0.28, 0.165, 0.014, baseFlangeMat, colX, girderBotAt(colX) + 0.025, spliceZ, 0, 0, girderTilt, false);
        for (const ox of [-0.095, 0.095]) {
          for (const oy of [-0.040, 0.044]) {
            const boltX = colX + ox * girderCos - oy * Math.sin(girderTilt);
            const boltY = girderBotAt(colX) + 0.025 + ox * Math.sin(girderTilt) + oy * girderCos;
            batch.addGeometry(
              makeHexGeo(0.0105, 0.016),
              anchorBoltMat,
              boltX,
              boltY,
              spliceZ + sideZ * 0.008,
              Math.PI / 2,
              0,
              0,
              false
            );
          }
        }
      }

      // Diagonal steel knee braces (true Y-frame connecting H-column flanges to tilted cross-girder underside)
      // Bottom of east joint sits at y=3.36 so z=+2 clears the mini LED marquee top (3.34)!
      const kneeBraces: Array<{ side: -1 | 1; ax: number; ay: number; bx: number; clipBotY: number; clipTopY: number }> = [
        { side: -1, ax: colX - 0.08, ay: 3.32, bx: -1.14, clipBotY: 3.22, clipTopY: 3.55 },
        { side: 1, ax: colX + 0.08, ay: 3.36, bx: 0.44, clipBotY: 3.345, clipTopY: 3.60 },
      ];
      for (const kb of kneeBraces) {
        const by = girderBotAt(kb.bx) - 0.008;
        const dx = kb.bx - kb.ax;
        const dy = by - kb.ay;
        const len = Math.hypot(dx, dy);
        const ux = dx / len;
        const uy = dy / len;
        const braceAngle = Math.atan2(dy, dx);

        // Brace strut
        batch.addBeam(0.064, 0.072, steelBlueMat, kb.ax, kb.ay, dz, kb.bx, by, dz, 0.02, false);

        // Column-side vertical mounting clip angle + 2 hex bolts + angled steel gusset plate
        const clipMidY = (kb.clipBotY + kb.clipTopY) * 0.5;
        const clipH = kb.clipTopY - kb.clipBotY;
        const clipX = kb.ax + kb.side * 0.008;
        batch.addBox(0.018, clipH, 0.145, baseFlangeMat, clipX, clipMidY, dz, 0, 0, 0, false);
        for (const bz of [-0.048, 0.048]) {
          batch.addGeometry(
            makeHexGeo(0.0095, 0.014),
            anchorBoltMat,
            clipX + kb.side * 0.010,
            clipMidY,
            dz + bz,
            0,
            0,
            Math.PI / 2,
            false
          );
        }
        batch.addGeometry(
          makeGussetGeo(
            [
              [kb.ax, kb.clipBotY],
              [kb.ax, kb.clipTopY],
              [kb.ax + kb.side * 0.24, kb.ay + 0.18],
              [kb.ax + kb.side * 0.23, kb.ay + 0.04],
            ],
            0.016
          ),
          baseFlangeMat,
          0,
          0,
          dz,
          0,
          0,
          0,
          false
        );
        // Column-end twin bolted splice cheek plates straddling the knee brace
        for (const sideZ of [-1, 1]) {
          const cz = dz + sideZ * 0.039;
          batch.addBox(
            0.16,
            0.088,
            0.012,
            baseFlangeMat,
            kb.ax + ux * 0.115,
            kb.ay + uy * 0.115,
            cz,
            0,
            0,
            braceAngle,
            false
          );
          for (const d of [0.075, 0.155]) {
            batch.addGeometry(
              makeHexGeo(0.0095, 0.014),
              anchorBoltMat,
              kb.ax + ux * d,
              kb.ay + uy * d,
              cz + sideZ * 0.008,
              Math.PI / 2,
              0,
              0,
              false
            );
          }
        }

        // Girder-side angled steel gusset plate tucked flush under tilted cross-girder
        const gxInner = kb.bx - kb.side * 0.17;
        const gxOuter = kb.bx + kb.side * 0.17;
        batch.addGeometry(
          makeGussetGeo(
            [
              [gxInner, girderBotAt(gxInner) + 0.004],
              [gxOuter, girderBotAt(gxOuter) + 0.004],
              [kb.bx + kb.side * 0.04, by - 0.11],
              [kb.bx - kb.side * 0.18, by - 0.14],
            ],
            0.016
          ),
          baseFlangeMat,
          0,
          0,
          dz,
          0,
          0,
          0,
          false
        );
        // Girder-end twin bolted splice cheek plates straddling the knee brace
        for (const sideZ of [-1, 1]) {
          const cz = dz + sideZ * 0.039;
          batch.addBox(
            0.16,
            0.088,
            0.012,
            baseFlangeMat,
            kb.bx - ux * 0.11,
            by - uy * 0.11,
            cz,
            0,
            0,
            braceAngle,
            false
          );
          for (const d of [0.07, 0.15]) {
            batch.addGeometry(
              makeHexGeo(0.0095, 0.014),
              anchorBoltMat,
              kb.bx - ux * d,
              by - uy * d,
              cz + sideZ * 0.008,
              Math.PI / 2,
              0,
              0,
              false
            );
          }
        }
      }

      // Narrow column collider (0.24 x 0.24m — leaves > 1.7m clear walkway on BOTH sides!)
      localColliders.push({
        minX: -0.47,
        maxX: -0.23,
        minY: platH,
        maxY: platH + 3.0,
        minZ: dz - 0.12,
        maxZ: dz + 0.12,
      });
    }
    // Recessed warm fluorescent linear fixtures inside brushed-aluminum diffuser housings along canopy spine
    const spineU = -0.10;
    for (const lz of [-8, -4, 0, 4, 8]) {
      addCanopyPart(0.34, 0.046, 1.88, aluHousingMat, spineU, -0.145, lz);
      addCanopyPart(0.032, 0.044, 1.88, aluHousingMat, spineU - 0.145, -0.190, lz);
      addCanopyPart(0.032, 0.044, 1.88, aluHousingMat, spineU + 0.145, -0.190, lz);
      addCanopyPart(0.322, 0.044, 0.045, aluHousingMat, spineU, -0.190, lz - 0.9175);
      addCanopyPart(0.322, 0.044, 0.045, aluHousingMat, spineU, -0.190, lz + 0.9175);
      addCanopyPart(0.028, 0.038, 1.79, aluHousingMat, spineU, -0.187, lz);
      addCanopyPart(0.095, 0.034, 1.79, canopyLampMat, spineU - 0.068, -0.185, lz);
      addCanopyPart(0.095, 0.034, 1.79, canopyLampMat, spineU + 0.068, -0.185, lz);
    }

    // 4. Hanging Luminous Station Nameplate (`月見台 TSUKIMIDAI`), Analog Clock, Overhead LED Departure Boards & Detailed Timetable Cabinet
    batch.addBox(2.85, 0.82, 0.12, mats.signboard('月見台  TSUKIMIDAI', '#f8fafc', '#1e3c5c', '#3c73ad'), -0.35, 2.98, 0, 0, Math.PI / 2, 0, true);
    batch.addCylinder(0.018, 0.018, 0.52, 6, chromeMat, -0.35, 3.55, -0.95);
    batch.addCylinder(0.018, 0.018, 0.52, 6, chromeMat, -0.35, 3.55, 0.95);
    // Retro analog station clock hanging at z = -4.0
    batch.addCylinder(0.24, 0.24, 0.09, 14, darkSteelMat, -0.35, 3.10, -4.0, 0, 0, Math.PI / 2);
    batch.addCylinder(0.20, 0.20, 0.105, 14, lampMat, -0.35, 3.10, -4.0, 0, 0, Math.PI / 2);

    // Overhead Dual-Sided LED Departure Signboard under Platform Canopy (z = -2.0, visible in C1 platform pan)
    const ledMat = mats.stationDepartureLed();
    const timetableMat = mats.stationTimetable();
    const fareChartMat = mats.stationFareChart();
    batch.addBox(0.14, 0.62, 1.88, darkSteelMat, -0.35, 2.96, -2.0, 0, 0, 0, true);
    batch.addBox(0.02, 0.54, 1.78, ledMat, -0.275, 2.96, -2.0, 0, Math.PI / 2, 0);
    batch.addBox(0.02, 0.54, 1.78, ledMat, -0.425, 2.96, -2.0, 0, -Math.PI / 2, 0);
    batch.addBox(0.18, 0.05, 1.94, chromeMat, -0.35, 3.28, -2.0);
    batch.addCylinder(0.018, 0.018, 0.42, 6, chromeMat, -0.35, 3.48, -2.55);
    batch.addCylinder(0.018, 0.018, 0.42, 6, chromeMat, -0.35, 3.48, -1.45);

    // Detailed Platform Column Timetable Cabinet (z = +2.0): brushed steel housing, rain visor, mini LED header & leaflet tray
    batch.addBox(0.10, 1.12, 0.92, darkSteelMat, -0.22, platH + 1.48, 2.0, 0, 0, 0, true);
    batch.addBox(0.02, 1.00, 0.84, timetableMat, -0.165, platH + 1.48, 2.0, 0, Math.PI / 2, 0);
    batch.addBox(0.18, 0.04, 0.98, chromeMat, -0.19, platH + 2.06, 2.0, 0, 0, -0.12);
    // Overhead mini LED departure marquee above timetable cabinet
    batch.addBox(0.11, 0.36, 0.92, darkSteelMat, -0.22, platH + 2.28, 2.0);
    batch.addBox(0.02, 0.30, 0.84, ledMat, -0.16, platH + 2.28, 2.0, 0, Math.PI / 2, 0);
    // Pocket timetable leaflet box below main frame
    batch.addBox(0.11, 0.16, 0.34, chromeMat, -0.18, platH + 0.84, 2.24);
    batch.addBox(0.08, 0.12, 0.28, lampMat, -0.17, platH + 0.88, 2.24);

    // 5. Detailed Platform Benches, Beverage Vending Machine & Recycling Bin (small accurate colliders!)
    for (const bz of [-5.2, 5.2]) {
      // Slatted wooden platform bench facing track (-X) on east side of platform (local x = +0.72)
      batch.addBox(0.54, 0.06, 2.15, woodBenchMat, 0.72, platH + 0.44, bz, 0, 0, 0, true);
      batch.addBox(0.06, 0.44, 2.15, woodBenchMat, 0.97, platH + 0.72, bz, 0, 0, 0.12, true);
      for (const lz of [-0.88, 0, 0.88]) {
        batch.addBox(0.48, 0.44, 0.07, darkSteelMat, 0.74, platH + 0.22, bz + lz);
        batch.addBox(0.50, 0.05, 0.06, darkSteelMat, 0.74, platH + 0.64, bz + lz);
      }
      localColliders.push({
        minX: 0.42,
        maxX: 1.04,
        minY: platH,
        maxY: platH + 0.95,
        minZ: bz - 1.08,
        maxZ: bz + 1.08,
      });
    }
    // Detailed 3D Illuminated Japanese Drink Vending Machine + Companion Recycling Bin on North platform (facing -X toward passengers!)
    addVendingMachine(batch, mats, 0.82, -8.25, -Math.PI / 2, 'red', undefined, platH);
    localColliders.push({
      minX: 0.40,
      maxX: 1.24,
      minY: platH,
      maxY: platH + 1.96,
      minZ: -8.84,
      maxZ: -7.24,
    });

    // 6. North Wing: Realistic Glazed Ticket Office & Counter Booth (local x: +1.55..+4.90, z: -8.8..-2.86)
    // Solid building shell behind recessed counter alcove so clerk booth & counter glass have genuine 3D depth!
    batch.addBox(3.35, 3.35, 5.45, plasterMat, 3.22, 1.675, -6.08, 0, 0, 0, true);
    batch.addBox(3.40, 1.05, 5.50, wainscotMat, 3.22, 0.525, -6.08);
    // Side & top wall framing around south counter alcove (z = -3.36..-2.86)
    batch.addBox(1.16, 3.35, 0.52, plasterMat, 2.13, 1.675, -3.12, 0, 0, 0, true);
    batch.addBox(1.20, 1.05, 0.54, wainscotMat, 2.13, 0.525, -3.12);
    batch.addBox(0.24, 3.35, 0.52, plasterMat, 4.78, 1.675, -3.12, 0, 0, 0, true);
    batch.addBox(0.26, 1.05, 0.54, wainscotMat, 4.78, 0.525, -3.12);
    // Lower counter apron wall under teller sill (x = 2.71..4.66, y = 0..1.02)
    batch.addBox(1.96, 1.02, 0.48, wainscotMat, 3.68, 0.51, -3.10, 0, 0, 0, true);
    // Upper header lintel wall above teller glass (y = 2.24..3.35)
    batch.addBox(1.96, 1.11, 0.52, plasterMat, 3.68, 2.795, -3.12, 0, 0, 0, true);
    batch.addBox(3.85, 0.32, 6.45, canopyRoofMat, 3.22, 3.48, -5.85, 0, 0, -0.08, false);

    // Warm Lit Clerk Interior Booth Details inside Alcove (z = -3.35..-2.96)
    batch.addBox(
      1.88,
      1.24,
      0.06,
      new THREE.MeshStandardMaterial({ color: '#dfd6c2', roughness: 0.88, metalness: 0.02 }),
      3.68,
      1.64,
      -3.34
    );
    batch.addBox(1.88, 0.06, 0.32, woodBenchMat, 3.68, 0.99, -3.16);
    // Clerk POS ticket terminal + CRT monitor + desk pass-rack + warm brass task lamp
    batch.addBox(0.34, 0.28, 0.24, darkSteelMat, 3.18, 1.16, -3.16);
    batch.addBox(
      0.30,
      0.22,
      0.03,
      new THREE.MeshStandardMaterial({
        color: '#4d91bd',
        emissive: new THREE.Color('#3b7da8'),
        emissiveIntensity: 0.35,
        roughness: 0.28,
        metalness: 0.08,
      }),
      3.18,
      1.18,
      -3.03
    );
    batch.addBox(0.24, 0.16, 0.18, chromeMat, 3.55, 1.10, -3.14);
    batch.addCylinder(0.025, 0.025, 0.26, 8, chromeMat, 4.24, 1.15, -3.15);
    batch.addCylinder(0.08, 0.12, 0.09, 10, lampMat, 4.24, 1.30, -3.12);
    // Interior booth fluorescent strip tucked behind upper header
    batch.addBox(1.65, 0.05, 0.10, lampMat, 3.68, 2.20, -3.12);

    // Teller Countertop Sill, Stainless Coin Tray, Framed Glass Windows & Circular Talk Grilles (z = -2.86..-2.78)
    batch.addBox(1.98, 0.075, 0.42, woodBenchMat, 3.68, 1.02, -2.92, 0, 0, 0, true);
    batch.addBox(1.98, 0.02, 0.43, darkSteelMat, 3.68, 0.975, -2.92);
    // Brushed stainless coin pass-through tray centered on sill
    batch.addBox(0.36, 0.02, 0.22, chromeMat, 3.68, 1.065, -2.84);
    // Dual sliding glass panes leaving open 12cm pass-through gap above sill (y = 1.16..2.22)
    batch.addBox(0.92, 1.04, 0.04, glassMat, 3.20, 1.70, -2.90);
    batch.addBox(0.92, 1.04, 0.04, glassMat, 4.16, 1.70, -2.90);
    // Brushed steel mullions & center frame post
    for (const mx of [2.72, 3.68, 4.65]) {
      batch.addBox(0.045, 1.18, 0.07, darkSteelMat, mx, 1.65, -2.90);
    }
    batch.addBox(1.96, 0.045, 0.07, darkSteelMat, 3.68, 2.22, -2.90);
    // Two circular chrome speaker / talk grilles mounted on glass
    for (const gx of [3.20, 4.16]) {
      batch.addCylinder(0.085, 0.085, 0.055, 14, chromeMat, gx, 1.56, -2.89, Math.PI / 2, 0, 0);
      batch.addCylinder(0.062, 0.062, 0.062, 12, darkSteelMat, gx, 1.56, -2.89, Math.PI / 2, 0, 0);
    }

    // Illuminated Ticket Office Fascia Signboard above Counter (`きっぷうりば · TICKETS`)
    batch.addBox(2.95, 0.44, 0.09, mats.signboard('きっぷうりば · TICKETS & INFO', '#1b3858', '#ffffff', '#b8952e'), 3.22, 2.58, -2.84, 0, 0, 0, true);
    batch.addBox(3.04, 0.05, 0.22, darkSteelMat, 3.22, 2.82, -2.80);

    // Automated IC Card / Ticket Vending Kiosk + Framed Route & Fare Map on Left Bay (x = 2.13)
    batch.addBox(1.06, 0.56, 0.06, darkSteelMat, 2.13, 2.18, -2.84);
    batch.addBox(0.98, 0.48, 0.07, fareChartMat, 2.13, 2.18, -2.83);
    // IC Ticket Machine casing & touchscreen
    batch.addBox(
      0.76,
      1.56,
      0.24,
      new THREE.MeshStandardMaterial({ color: '#365470', metalness: 0.36, roughness: 0.52 }),
      2.13,
      0.78,
      -2.84,
      0,
      0,
      0,
      true
    );
    batch.addBox(0.68, 0.20, 0.25, mats.signboard('IC · きっぷ', '#183754', '#ffffff', '#3ca363'), 2.13, 1.44, -2.83);
    batch.addBox(
      0.42,
      0.32,
      0.03,
      new THREE.MeshStandardMaterial({
        color: '#5399c4',
        emissive: new THREE.Color('#4184ad'),
        emissiveIntensity: 0.35,
        roughness: 0.26,
        metalness: 0.08,
      }),
      2.04,
      1.08,
      -2.71
    );
    batch.addBox(
      0.16,
      0.14,
      0.03,
      new THREE.MeshStandardMaterial({ color: '#2b6e4d', roughness: 0.44, metalness: 0.12 }),
      2.36,
      0.94,
      -2.71
    );
    batch.addBox(0.54, 0.12, 0.08, chromeMat, 2.13, 0.66, -2.70);

    // Street-facing office window on East facade (x = +4.91)
    batch.addBox(0.10, 1.35, 2.4, glassMat, 4.91, 1.85, -5.85);
    batch.addBox(0.18, 0.10, 2.6, woodBenchMat, 4.92, 1.15, -5.85);
    localColliders.push({
      minX: 1.52,
      maxX: 4.94,
      minY: 0,
      maxY: 3.6,
      minZ: -8.85,
      maxZ: -2.74,
    });

    // 7. Center Walk-Through Concourse Canopy, Overhead LED Departure Display & Kaisatsu Gates (z: -2.72..+2.85)
    // Elevated entrance portico roof overhead (y = 3.55..4.10) + Station Signboard facing plaza!
    batch.addBox(3.85, 0.28, 6.2, canopyRoofMat, 3.28, 3.72, 0, 0, 0, -0.06, false);
    {
      const cTilt = -0.06;
      const cCos = Math.cos(cTilt);
      const cSin = Math.sin(cTilt);
      batch.addBox(3.74, 0.032, 6.06, canopySoffitMat, 3.28 - -0.156 * cSin, 3.72 + -0.156 * cCos, 0, 0, 0, cTilt, false);
      for (const pu of [-1.24, 0, 1.24]) {
        batch.addBox(
          0.055,
          0.044,
          5.98,
          canopyPurlinMat,
          3.28 + pu * cCos - -0.194 * cSin,
          3.72 + pu * cSin + -0.194 * cCos,
          0,
          0,
          0,
          cTilt,
          false
        );
      }
    }
    batch.addBox(0.16, 0.86, 4.4, mats.signboard('月見台駅  TSUKIMIDAI STA.', '#2d5c8e', '#ffffff', '#b8952e'), 5.15, 3.32, 0, 0, Math.PI / 2, 0, true);
    // Dual-Sided Overhead Concourse LED Departure Signboard above walkway (y = 2.94 — well above player height!)
    batch.addBox(1.88, 0.60, 0.14, darkSteelMat, 3.35, 2.94, -0.95, 0, 0, 0, true);
    batch.addBox(1.78, 0.52, 0.02, ledMat, 3.35, 2.94, -0.875);
    batch.addBox(1.78, 0.52, 0.02, ledMat, 3.35, 2.94, -1.025, 0, Math.PI, 0);
    batch.addCylinder(0.018, 0.018, 0.44, 6, chromeMat, 2.72, 3.46, -0.95);
    batch.addCylinder(0.018, 0.018, 0.44, 6, chromeMat, 3.98, 3.46, -0.95);
    // Two slim portico corner pillars at z = +-2.85 (x = +4.95)
    for (const pz of [-2.82, 2.82]) {
      batch.addBox(0.24, 3.58, 0.24, darkSteelMat, 4.95, 1.79, pz, 0, 0, 0, true);
      localColliders.push({ minX: 4.82, maxX: 5.08, minY: 0, maxY: 3.6, minZ: pz - 0.14, maxZ: pz + 0.14 });
    }
    // 2 Brushed-Stainless Kaisatsu Ticket Gate Posts flanking the wide 3.0m clear center exit corridor!
    // Leaves z: -1.50..+1.50 completely unobstructed straight off the East Exit Ramp onto the plaza!
    for (const gz of [-1.85, 1.85]) {
      batch.addBox(1.18, 0.92, 0.28, chromeMat, 4.05, 0.46, gz, 0, 0, 0, true);
      batch.addBox(1.20, 0.06, 0.30, darkSteelMat, 4.05, 0.95, gz, 0, 0, 0, true);
      batch.addBox(0.06, 0.14, 0.16, gateGreenMat, 4.66, 0.82, gz);
      localColliders.push({
        minX: 3.46,
        maxX: 4.64,
        minY: 0,
        maxY: 1.0,
        minZ: gz - 0.14,
        maxZ: gz + 0.14,
      });
    }
    // Overhead illuminated yellow/dark EXIT sign pointing straight out toward Tsukimidai Town plaza!
    batch.addBox(0.08, 0.40, 1.48, mats.signboard('出口  EXIT  →', '#b8952e', '#1b2028', '#1b2028'), 3.92, 2.74, 0.0, 0, -Math.PI / 2, 0, true);
    batch.addCylinder(0.016, 0.016, 0.66, 6, chromeMat, 3.92, 3.24, -0.52);
    batch.addCylinder(0.016, 0.016, 0.66, 6, chromeMat, 3.92, 3.24, 0.52);

    // 8. South Wing: Open Covered Waiting Bench, Freestanding Schedule Kiosk & Notice Board (local x: +1.6..+4.8, z: +3.0..+6.8)
    batch.addBox(3.4, 0.22, 4.1, canopyRoofMat, 3.25, 3.42, 4.85, 0, 0, -0.08, false);
    {
      const sTilt = -0.08;
      const sCos = Math.cos(sTilt);
      const sSin = Math.sin(sTilt);
      batch.addBox(3.28, 0.030, 3.96, canopySoffitMat, 3.25 - -0.125 * sSin, 3.42 + -0.125 * sCos, 4.85, 0, 0, sTilt, false);
      for (const pu of [-1.10, 0, 1.10]) {
        batch.addBox(
          0.05,
          0.04,
          3.90,
          canopyPurlinMat,
          3.25 + pu * sCos - -0.160 * sSin,
          3.42 + pu * sSin + -0.160 * sCos,
          4.85,
          0,
          0,
          sTilt,
          false
        );
      }
    }
    batch.addBox(0.18, 3.35, 0.18, darkSteelMat, 4.85, 1.675, 6.65, 0, 0, 0, true);
    batch.addBox(0.18, 3.35, 0.18, darkSteelMat, 1.72, 1.675, 6.65, 0, 0, 0, true);
    // Town notice board & waiting bench against south pillar line (leaves walk path completely open!)
    batch.addBox(2.4, 1.25, 0.12, mats.signboard('TSUKIMIDAI TOWN MAP', '#f7f2e4', '#38485a', '#6ea26a'), 3.28, 1.68, 6.65, 0, 0, 0, true);
    batch.addBox(2.15, 0.06, 0.48, woodBenchMat, 3.28, 0.44, 6.18, 0, 0, 0, true);
    for (const bx of [2.42, 3.28, 4.14]) {
      batch.addBox(0.07, 0.44, 0.44, darkSteelMat, bx, 0.22, 6.18);
    }
    localColliders.push({ minX: 1.62, maxX: 4.94, minY: 0, maxY: 2.5, minZ: 5.92, maxZ: 6.78 });

    // Freestanding Illuminated Schedule & Fare Kiosk (x = +2.15, z = +3.55 — south of ramp, clear of walkways!)
    for (const kz of [3.08, 4.02]) {
      batch.addCylinder(0.038, 0.038, 2.25, 8, chromeMat, 2.15, 1.125, kz);
      batch.addBox(0.14, 0.06, 0.14, darkSteelMat, 2.15, 0.03, kz);
    }
    batch.addBox(0.14, 1.06, 0.90, darkSteelMat, 2.15, 1.56, 3.55, 0, 0, 0, true);
    batch.addBox(0.02, 0.96, 0.82, timetableMat, 2.075, 1.56, 3.55, 0, -Math.PI / 2, 0);
    batch.addBox(0.02, 0.96, 0.82, fareChartMat, 2.225, 1.56, 3.55, 0, Math.PI / 2, 0);
    batch.addBox(0.52, 0.10, 1.22, darkSteelMat, 2.15, 2.24, 3.55, 0, 0, 0, true);
    batch.addBox(0.36, 0.04, 1.04, lampMat, 2.15, 2.18, 3.55);
    batch.addBox(0.24, 0.14, 0.56, chromeMat, 2.15, 0.96, 3.55);
    localColliders.push({ minX: 1.98, maxX: 2.32, minY: 0, maxY: 2.30, minZ: 3.00, maxZ: 4.10 });

    // 9. Covered Bicycle Parking Shelter (Churinjo) neatly set on the widened East Plaza side (ZERO wall overlap!)
    // Local coords: x: +7.35..+9.35 (world -27.15..-25.15, >1.0m clear of neighbor wall at -24.2!), z: +0.55..+4.95 (world -24.95..-20.55)
    batch.addBox(2.08, 0.07, 4.5, shelterRoofMat, 8.35, 2.38, 2.75, 0, 0, -0.10, true);
    batch.addBox(0.08, 0.11, 4.56, steelBlueMat, 7.34, 2.46, 2.75, 0, 0, 0, true);
    batch.addBox(0.08, 0.11, 4.56, steelBlueMat, 9.36, 2.28, 2.75, 0, 0, 0, true);
    // Support posts strictly on back (+X) edge leaving entire plaza front wide open for bicycles & walking!
    for (const bz of [0.70, 2.75, 4.80]) {
      batch.addCylinder(0.048, 0.048, 2.34, 8, steelBlueMat, 9.20, 1.17, bz, 0, 0, 0, true);
      batch.addCylinder(0.095, 0.11, 0.08, 8, darkSteelMat, 9.20, 0.04, bz, 0, 0, 0, true);
      batch.addBox(1.90, 0.06, 0.06, steelBlueMat, 8.35, 2.33, bz, 0, 0, -0.10, true);
    }
    // Painted concrete parking pad, yellow stall stripes & chrome front wheel-lock rack
    batch.addBox(1.96, 0.025, 4.35, concMat, 8.35, 0.028, 2.75, 0, 0, 0, true);
    for (const szStripe of [1.10, 2.50, 3.90]) {
      batch.addBox(1.65, 0.012, 0.06, yellowTenjiMat, 8.28, 0.045, szStripe, 0, 0, 0, false);
    }
    batch.addBox(0.08, 0.16, 3.9, chromeMat, 9.02, 0.10, 2.75, 0, 0, 0, true);
    batch.addBox(0.68, 0.24, 0.05, mats.signboard('駐輪場  BIKE', '#2e5c8a', '#ffffff', '#b8952e'), 8.35, 2.60, 0.56, 0, 0, 0, true);

    // 10. West Track-Edge Safety Guard split around the parked train's open center doorway (z: -0.86..+0.86 wide open!)
    localColliders.push(
      {
        minX: -3.55,
        maxX: -3.34,
        minY: 0,
        maxY: 2.2,
        minZ: -halfLen,
        maxZ: -0.86,
      },
      {
        minX: -3.55,
        maxX: -3.34,
        minY: 0,
        maxY: 2.2,
        minZ: 0.86,
        maxZ: halfLen,
      }
    );
    // Clear yellow/steel boarding threshold bridge plate flush across the open train doorway!
    batch.addBox(0.56, 0.04, 1.66, yellowTenjiMat, -3.26, platH + 0.015, 0, 0, 0, 0, true);
    batch.addBox(0.46, 0.025, 1.54, darkSteelMat, -3.26, platH + 0.022, 0, 0, 0, 0, false);

    group.add(stripBatchOutlines(batch.build(mats, true, true)));
  } else if (subtype === 'baseball') {
    const batch = new GeometryBatcher();
    batch.addBox(17.5, 0.08, 17.5, mats.dirtGround(PALETTE.sand, false), 0, 0.03, 4.5, 0, Math.PI / 4, 0);
    batch.addCylinder(1.3, 1.7, 0.22, 12, mats.dirtGround(PALETTE.sand, false), 0, 0.1, 4.5);
    const baseMat = mats.toon('#fafafa', 'basePlate');
    batch.addBox(0.68, 0.08, 0.68, baseMat, 0, 0.09, -6.0, 0, Math.PI / 4, 0);
    batch.addBox(0.68, 0.08, 0.68, baseMat, 10.2, 0.09, 4.2);
    batch.addBox(0.68, 0.08, 0.68, baseMat, 0, 0.09, 14.4);
    batch.addBox(0.68, 0.08, 0.68, baseMat, -10.2, 0.09, 4.2);
    batch.addBox(0.18, 0.04, 26.0, baseMat, 9.2, 0.08, 3.2, 0, Math.PI / 4, 0);
    batch.addBox(0.18, 0.04, 26.0, baseMat, -9.2, 0.08, 3.2, 0, -Math.PI / 4, 0);
    const backstopMat = mats.toon('#8a939c', 'backstop');
    for (let i = -3; i <= 3; i++) {
      batch.addCylinder(0.06, 0.06, 4.0, 6, backstopMat, i * 1.55, 2.0, -8.4 + Math.abs(i) * 0.44);
    }
    batch.addBox(9.4, 0.1, 0.1, backstopMat, 0, 3.95, -8.1);
    batch.addBox(9.4, 3.3, 0.06, mats.toonDouble('#a5b2bc'), 0, 2.0, -8.1);
    localColliders.push({ minX: -4.8, maxX: 4.8, minY: 0, maxY: 4.0, minZ: -8.5, maxZ: -7.9 });
    group.add(batch.build(mats, true, true));
  } else if (subtype === 'shop' && obj.landmark?.shopParams) {
    const sp = obj.landmark.shopParams;
    const batch = new GeometryBatcher();
    const wallMat = mats.plasterWall(sp.wallColor);
    const roofMat = mats.roofTiles(sp.roofColor);
    const sw = sp.width;
    const sd = sp.depth;
    const sh = sp.height;
    const fz = -sd * 0.5; // Front facade faces -Z toward the shopping street

    // Categorize shop by name for authentic interior display, noren, lantern, and street props
    const upName = sp.shopName.toUpperCase();
    const shopCat: 'produce' | 'bakery' | 'books' | 'flowers' | 'market' | 'cafe' | 'pharmacy' | 'sushi' =
      upName.includes('VEGETABLE') || upName.includes('RICE')
        ? 'produce'
        : upName.includes('BAKERY') || upName.includes('SWEETS')
          ? 'bakery'
          : upName.includes('BOOK') || upName.includes('STATIONERY')
            ? 'books'
            : upName.includes('FLOWER')
              ? 'flowers'
              : upName.includes('CAFE')
                ? 'cafe'
                : upName.includes('SUSHI') || upName.includes('TOFU')
                  ? 'sushi'
                  : upName.includes('BUTCHER') || upName.includes('FISH')
                    ? 'market'
                    : 'pharmacy';

    const concMat = mats.detailedConcrete('#9e9b95', 2);
    const tileMat = mats.toon(sp.shopIndex % 2 === 0 ? '#78695d' : '#6c7379', 'shopKickTile');
    const woodDarkMat = mats.toon('#5a3f2b', 'shopDarkWood');
    const woodMidMat = mats.toon('#8e6440', 'shopMidWood');
    const alumMat = mats.toon('#b7bfc7', 'shopAlum');
    const metalMat = mats.toon('#5c636b', 'shopMetal');
    const darkMat = mats.toon('#2d3136', 'shopDarkIron');
    const shutterMat = mats.toon('#8e949a', 'shopShutter');
    const glassMat = mats.windowGlass('#8ab0cc');
    const shopDispMat = mats.shopInteriorDisplay(shopCat, sp.awningColor);
    const norenMat = mats.toon(sp.awningColor, `noren_${sp.shopIndex % 7}`);
    const awningValanceMat = mats.toon(sp.awningColor, `valance_${sp.shopIndex % 7}`);
    const warmGlowMat = mats.emissive('#ffebb8', 0.65);
    const lanternMat = mats.emissive(shopCat === 'sushi' ? '#e6503c' : '#fff0c8', 0.55);
    const acBodyMat = mats.toon('#e4e3dc', 'shopAcBody');
    const acFrontMat = mats.acUnitFront();
    const ductMat = mats.toon('#dcd8ce', 'shopAcDuct');

    // Pre-compute 1F entrance & vitrine coordinates so we carve a TRUE hollow 3D showcase alcove out of the 1F wall!
    const frontInnerW = sw - 0.54;
    const doorOnLeft = Boolean(sp.hasVending) || sp.shopIndex % 2 === 0;
    const doorW = 1.48;
    const doorH = 2.18;
    const availW = sp.hasVending ? frontInnerW - 1.02 : frontInnerW;
    const leftEdge = -frontInnerW * 0.5;
    const doorX = doorOnLeft ? leftEdge + doorW * 0.5 + 0.08 : leftEdge + availW - doorW * 0.5 - 0.08;
    const winW = Math.max(1.55, availW - doorW - 0.28);
    const winX = doorOnLeft ? doorX + doorW * 0.5 + 0.14 + winW * 0.5 : doorX - doorW * 0.5 - 0.14 - winW * 0.5;
    const vitrineDepth = 0.62;
    const winH = 1.66;
    const winY = 0.68 + winH * 0.5;
    const splitY = 2.66;

    // 1. Concrete Foundation Curb + Split 2-Story Shotengai Building Volume (TRUE open hollow 1F vitrine recess!)
    batch.addBox(sw - 0.08, 0.24, sd + 0.08, concMat, 0, 0.12, 0, 0, 0, 0, true);
    // 2F full-depth upper block (y: splitY .. sh)
    const f2H = Math.max(0.5, sh - splitY);
    batch.addBox(sw - 0.14, f2H, sd, wallMat, 0, splitY + f2H * 0.5, 0, 0, 0, 0, true);
    // 1F rear volume set back cleanly behind the vitrine (z: fz + vitrineDepth .. +sd/2)
    const rearD = Math.max(1.0, sd - vitrineDepth);
    batch.addBox(sw - 0.14, splitY, rearD, wallMat, 0, splitY * 0.5, vitrineDepth * 0.5, 0, 0, 0, true);
    // 1F front side walls flanking the hollow vitrine opening (never blocking the showcase interior!)
    const wallMinX = -(sw - 0.14) * 0.5;
    const wallMaxX = (sw - 0.14) * 0.5;
    const vitMinX = winX - winW * 0.5;
    const vitMaxX = winX + winW * 0.5;
    const frontSliceZ = fz + vitrineDepth * 0.5;
    if (vitMinX - wallMinX > 0.04) {
      const lw = vitMinX - wallMinX;
      batch.addBox(lw, splitY, vitrineDepth, wallMat, wallMinX + lw * 0.5, splitY * 0.5, frontSliceZ, 0, 0, 0, true);
    }
    if (wallMaxX - vitMaxX > 0.04) {
      const rw = wallMaxX - vitMaxX;
      batch.addBox(rw, splitY, vitrineDepth, wallMat, vitMaxX + rw * 0.5, splitY * 0.5, frontSliceZ, 0, 0, 0, true);
    }
    // Lower knee wall & upper header strip framing the vitrine opening cleanly
    batch.addBox(winW, 0.68, vitrineDepth, wallMat, winX, 0.34, frontSliceZ, 0, 0, 0, false);
    const topBandH = Math.max(0.05, splitY - (0.68 + winH));
    batch.addBox(winW, topBandH, vitrineDepth, wallMat, winX, 0.68 + winH + topBandH * 0.5, frontSliceZ, 0, 0, 0, false);

    // Architectural vertical side facade pilasters & 1F/2F horizontal divider molding
    batch.addBox(0.20, sh, 0.14, concMat, -sw * 0.5 + 0.15, sh * 0.5, fz - 0.04, 0, 0, 0, true);
    batch.addBox(0.20, sh, 0.14, concMat, sw * 0.5 - 0.15, sh * 0.5, fz - 0.04, 0, 0, 0, true);
    batch.addBox(sw - 0.08, 0.16, 0.16, woodDarkMat, 0, 3.06, fz - 0.06);

    // 2. Roof Parapet / Sloped Tiled Roof Cap + Front Coping Trim + Corner Downspout
    batch.addBox(sw + 0.04, 0.36, sd + 0.34, roofMat, 0, sh + 0.14, -0.05, -0.06, 0, 0, true);
    batch.addBox(sw + 0.08, 0.14, 0.18, metalMat, 0, sh + 0.30, fz - 0.14, 0, 0, 0, true);
    // Rain gutter & strapped downspout on left corner
    batch.addCylinder(0.05, 0.05, sw, 6, metalMat, 0, sh - 0.02, fz - 0.22, 0, 0, Math.PI / 2);
    batch.addCylinder(0.04, 0.04, sh - 0.1, 6, metalMat, -sw * 0.5 + 0.14, sh * 0.5, fz - 0.12);
    for (let dy = 0.8; dy < sh - 0.6; dy += 1.4) {
      batch.addBox(0.11, 0.04, 0.1, darkMat, -sw * 0.5 + 0.14, dy, fz - 0.08);
    }

    // 3. Framed Vintage Enamel Main Signboard (看板) + 2 Gooseneck Wall Spotlights
    const signY = sh - 0.72;
    const signW = sw - 0.52;
    batch.addBox(signW + 0.12, 1.06, 0.14, woodDarkMat, 0, signY, fz - 0.06, 0, 0, 0, true);
    batch.addBox(signW, 0.94, 0.06, mats.signboard(sp.shopName, '#faf4e6', '#2f261f', sp.awningColor), 0, signY, fz - 0.12, 0, Math.PI, 0, true);
    // Pair of curved black-iron gooseneck wall lamps lighting the signboard
    for (const lx of [-signW * 0.32, signW * 0.32]) {
      batch.addBox(0.05, 0.05, 0.52, darkMat, lx, signY + 0.56, fz - 0.32);
      batch.addBox(0.05, 0.18, 0.05, darkMat, lx, signY + 0.48, fz - 0.56);
      batch.addCylinder(0.07, 0.12, 0.09, 8, darkMat, lx, signY + 0.38, fz - 0.56, 0.22, 0, 0);
      batch.addCylinder(0.05, 0.05, 0.04, 8, warmGlowMat, lx, signY + 0.34, fz - 0.55);
    }

    // 4. Projecting Vertical Japanese Blade Sign (突き出し看板) on 2F corner
    const bladeSide = sp.shopIndex % 2 === 0 ? -1 : 1;
    const bladeX = bladeSide * (sw * 0.43);
    batch.addBox(0.06, 0.06, 0.58, darkMat, bladeX, 4.92, fz - 0.28);
    batch.addBox(0.06, 0.06, 0.58, darkMat, bladeX, 3.88, fz - 0.28);
    batch.addBox(0.11, 1.32, 0.44, mats.bladeSign(sp.shopName, sp.awningColor), bladeX, 4.40, fz - 0.42, 0, 0, 0, true);

    // 5. Rolled Steel Security Shutter Housing (シャッターボックス) & Side Guide Tracks
    batch.addBox(frontInnerW + 0.16, 0.34, 0.24, shutterMat, 0, 2.74, fz - 0.10, 0, 0, 0, true);
    batch.addBox(frontInnerW + 0.18, 0.05, 0.26, metalMat, 0, 2.57, fz - 0.10);
    batch.addBox(0.07, 2.58, 0.12, metalMat, -frontInnerW * 0.5 - 0.04, 1.29, fz - 0.06);
    batch.addBox(0.07, 2.58, 0.12, metalMat, frontInnerW * 0.5 + 0.04, 1.29, fz - 0.06);

    // 6. Sloped Striped Canvas Awning (テント) + Vertical Scalloped Valance + Angled Iron Support Arms
    const awnW = sw - 0.24;
    batch.addBox(awnW, 0.09, 1.42, mats.stripedAwning(sp.awningColor), 0, 2.76, fz - 0.70, -0.26, 0, 0, true);
    // Crisp hanging front valance flap & white bottom accent band
    batch.addBox(awnW, 0.24, 0.045, awningValanceMat, 0, 2.47, fz - 1.38, 0, 0, 0, true);
    batch.addBox(awnW + 0.01, 0.04, 0.052, mats.toon('#faf6ee', 'awningTrim'), 0, 2.36, fz - 1.38);
    // Dark-iron tubular support brackets anchored back to facade
    for (const sx of [-awnW * 0.44, awnW * 0.44]) {
      batch.addCylinder(0.024, 0.024, 1.36, 6, darkMat, sx, 2.56, fz - 0.68, Math.PI / 2, 0, 0);
      batch.addCylinder(0.02, 0.02, 0.74, 6, darkMat, sx, 2.36, fz - 0.42, 0.96, 0, 0);
    }

    // 7. 1F Storefront Split: Sliding Glass Entrance Door + Split Noren Curtains AND Warm-Lit Showcase Window

    // 7a. Sliding Glass Shop Entrance Door (引き戸) + Concrete Step + Split Noren Curtains (暖簾)
    batch.addBox(doorW + 0.16, 0.10, 0.46, concMat, doorX, 0.05, fz - 0.22);
    batch.addBox(doorW + 0.14, doorH + 0.14, 0.16, woodDarkMat, doorX, doorH * 0.5 + 0.07, fz - 0.04, 0, 0, 0, true);
    // Double overlapping sliding glass door panels
    batch.addBox(doorW * 0.49, doorH - 0.08, 0.03, glassMat, doorX - doorW * 0.24, doorH * 0.5 + 0.06, fz - 0.03);
    batch.addBox(doorW * 0.49, doorH - 0.08, 0.03, glassMat, doorX + doorW * 0.24, doorH * 0.5 + 0.06, fz - 0.06);
    // Lower wooden/aluminum kick panels & vertical handles
    batch.addBox(doorW, 0.46, 0.05, woodMidMat, doorX, 0.28, fz - 0.07);
    batch.addBox(0.05, doorH, 0.06, alumMat, doorX, doorH * 0.5 + 0.06, fz - 0.07);
    batch.addBox(0.035, 0.34, 0.05, darkMat, doorX - 0.11, 1.08, fz - 0.095);
    batch.addBox(0.035, 0.34, 0.05, darkMat, doorX + 0.11, 1.08, fz - 0.095);
    // Hanging bamboo rod with round end-caps & 4 gently curved draped Japanese Noren panels!
    const norenY = doorH - 0.02;
    batch.addCylinder(0.022, 0.022, doorW + 0.26, 8, woodMidMat, doorX, norenY + 0.06, fz - 0.20, 0, 0, Math.PI / 2, true);
    batch.addSphere(0.028, 7, 6, darkMat, doorX - (doorW * 0.5 + 0.13), norenY + 0.06, fz - 0.20);
    batch.addSphere(0.028, 7, 6, darkMat, doorX + (doorW * 0.5 + 0.13), norenY + 0.06, fz - 0.20);
    batch.addBox(0.04, 0.04, 0.22, darkMat, doorX - doorW * 0.52, norenY + 0.06, fz - 0.10);
    batch.addBox(0.04, 0.04, 0.22, darkMat, doorX + doorW * 0.52, norenY + 0.06, fz - 0.10);
    const norenCount = 4;
    const panelW = (doorW - 0.10) / norenCount - 0.035;
    for (let n = 0; n < norenCount; n++) {
      const nx = doorX - (doorW - 0.10) * 0.5 + panelW * 0.5 + n * (panelW + 0.035);
      const waveOff = (n % 2 === 0 ? 0.012 : -0.008);
      // Curved top rod sleeve + draped slightly undulating cloth panel
      batch.addCylinder(0.026, 0.026, panelW, 8, norenMat, nx, norenY + 0.055, fz - 0.20, 0, 0, Math.PI / 2, true);
      const nShape = new THREE.Shape();
      nShape.moveTo(-0.01, 0.0);
      nShape.quadraticCurveTo(0.026 + waveOff, -0.24, 0.038 + waveOff, -0.52);
      nShape.lineTo(0.014 + waveOff, -0.52);
      nShape.quadraticCurveTo(0.002 + waveOff, -0.24, -0.024, 0.0);
      nShape.closePath();
      const nGeo = new THREE.ExtrudeGeometry(nShape, { depth: panelW, bevelEnabled: false });
      nGeo.rotateY(Math.PI / 2);
      nGeo.translate(-panelW * 0.5, 0, 0);
      batch.addGeometry(nGeo, norenMat, nx, norenY + 0.04, fz - 0.20, 0, 0, 0, true);
      // Crisp white monogram accent patch on draped panel
      batch.addBox(panelW * 0.48, 0.11, 0.016, mats.toon('#faf5e8', 'norenMark'), nx, norenY - 0.22, fz - 0.225 - waveOff, -0.09, 0, 0);
    }

    // 7b. REAL 3D Recessed Illuminated Showcase Vitrine (ショーウィンドウ) with Vivid 3D Goods Behind Crystal-Clear Plate Glass!
    const showcaseGlassMat = mats.showcaseGlass();
    const vitrineWallMat = mats.toon('#faf2e0', 'vitrineInnerWall');
    const shelfWoodMat = mats.toon('#b98852', 'vitrineShelfWood');
    // Lower tiled wainscot base + protruding display window sill
    batch.addBox(winW + 0.16, 0.62, 0.16, tileMat, winX, 0.31, fz - 0.06, 0, 0, 0, true);
    batch.addBox(winW + 0.22, 0.08, 0.26, woodMidMat, winX, 0.64, fz - 0.11, 0, 0, 0, true);
    // Outer 4-sided deep storefront vitrine frame (open hollow center — never blocks the 3D interior!)
    const frameD = 0.18;
    batch.addBox(0.09, winH + 0.14, frameD, woodDarkMat, winX - winW * 0.5 - 0.04, winY, fz - 0.05, 0, 0, 0, true);
    batch.addBox(0.09, winH + 0.14, frameD, woodDarkMat, winX + winW * 0.5 + 0.04, winY, fz - 0.05, 0, 0, 0, true);
    batch.addBox(winW + 0.18, 0.09, frameD, woodDarkMat, winX, winY + winH * 0.5 + 0.04, fz - 0.05, 0, 0, 0, true);
    batch.addBox(winW + 0.18, 0.07, frameD, woodDarkMat, winX, winY - winH * 0.5 - 0.03, fz - 0.05, 0, 0, 0, true);
    // Recessed 3D hollow showcase interior box (completely clear of solid walls!)
    const backZ = fz + vitrineDepth - 0.04;
    const midInnerZ = fz + vitrineDepth * 0.5;
    // Warm-lit shop interior backdrop set deep behind the 3D shelves!
    batch.addBox(winW - 0.04, winH - 0.04, 0.04, shopDispMat, winX, winY, backZ, 0, Math.PI, 0);
    // Bright warm interior lining, floor plinth, ceiling & glowing overhead showcase lamp tube
    batch.addBox(0.04, winH - 0.04, vitrineDepth, vitrineWallMat, winX - winW * 0.5 + 0.02, winY, midInnerZ);
    batch.addBox(0.04, winH - 0.04, vitrineDepth, vitrineWallMat, winX + winW * 0.5 - 0.02, winY, midInnerZ);
    batch.addBox(winW - 0.04, 0.05, vitrineDepth, shelfWoodMat, winX, 0.70, midInnerZ);
    batch.addBox(winW - 0.04, 0.05, vitrineDepth, vitrineWallMat, winX, 0.68 + winH - 0.02, midInnerZ);
    batch.addBox(winW - 0.30, 0.042, 0.06, warmGlowMat, winX, 0.68 + winH - 0.06, fz + 0.16);

    // 3 Tiers of REAL 3D Interior Shelves + Category-Specific 3D Merchandise using 6 shared palette materials (cuts ~220 draw calls!)
    const shelfCount = Math.max(3, Math.min(5, Math.floor((winW - 0.24) / 0.36)));
    const shelfSpan = winW - 0.28;
    const shelfYs = [0.74, 1.24, 1.72];
    const shelfZ = fz + 0.25;
    for (let si = 1; si < shelfYs.length; si++) {
      batch.addBox(winW - 0.12, 0.036, 0.36, shelfWoodMat, winX, shelfYs[si] - 0.02, shelfZ);
    }
    const goodsPal = [
      mats.toon('#e4503e', 'shopGoodsRed'),
      mats.toon('#f3be3b', 'shopGoodsGold'),
      mats.toon('#4ca354', 'shopGoodsGreen'),
      mats.toon('#4c8cc9', 'shopGoodsBlue'),
      mats.toon('#eb823c', 'shopGoodsOrange'),
      mats.toon('#fbf6ea', 'shopGoodsCream'),
    ];
    for (let si = 0; si < shelfYs.length; si++) {
      const sy = shelfYs[si];
      for (let k = 0; k < shelfCount; k++) {
        const t = shelfCount === 1 ? 0.5 : k / (shelfCount - 1);
        const gx = winX - shelfSpan * 0.5 + t * shelfSpan;
        const mA = goodsPal[(k + si) % 5];
        const mB = goodsPal[(k + si + 2) % 5];
        const mCream = goodsPal[5];
        if (shopCat === 'bakery') {
          batch.addBox(0.24, 0.04, 0.24, shelfWoodMat, gx, sy + 0.02, shelfZ);
          if ((k + si) % 3 === 0) {
            batch.addCylinder(0.088, 0.088, 0.11, 8, mCream, gx, sy + 0.095, shelfZ);
            batch.addSphere(0.030, 6, 5, goodsPal[0], gx, sy + 0.165, shelfZ);
          } else {
            batch.addSphere(0.075, 6, 5, goodsPal[4], gx - 0.045, sy + 0.085, shelfZ - 0.02);
            batch.addSphere(0.068, 6, 5, goodsPal[1], gx + 0.048, sy + 0.080, shelfZ + 0.02);
          }
        } else if (shopCat === 'produce') {
          batch.addBox(0.26, 0.09, 0.25, shelfWoodMat, gx, sy + 0.045, shelfZ, -0.14, 0, 0);
          batch.addSphere(0.058, 6, 5, mA, gx - 0.055, sy + 0.125, shelfZ);
          batch.addSphere(0.058, 6, 5, mA, gx + 0.055, sy + 0.125, shelfZ);
          batch.addSphere(0.054, 6, 5, mA, gx, sy + 0.165, shelfZ + 0.02);
          batch.addBox(0.075, 0.05, 0.012, goodsPal[1], gx, sy + 0.12, shelfZ - 0.13);
        } else if (shopCat === 'books') {
          for (let bi = -2; bi <= 2; bi++) {
            const bh = 0.19 + ((k + bi + si + 5) % 3) * 0.045;
            batch.addBox(0.044, bh, 0.16, goodsPal[(k + bi + si + 6) % 6], gx + bi * 0.05, sy + bh * 0.5, shelfZ);
          }
        } else if (shopCat === 'flowers') {
          batch.addCylinder(0.072, 0.052, 0.14, 7, k % 2 === 0 ? goodsPal[4] : mCream, gx, sy + 0.07, shelfZ);
          batch.addSphere(0.096, 6, 5, goodsPal[2], gx, sy + 0.19, shelfZ);
          batch.addSphere(0.050, 6, 5, mA, gx - 0.032, sy + 0.255, shelfZ - 0.02);
          batch.addSphere(0.046, 6, 5, mB, gx + 0.038, sy + 0.245, shelfZ + 0.02);
        } else if (shopCat === 'cafe') {
          if ((k + si) % 2 === 0) {
            batch.addCylinder(0.078, 0.078, 0.018, 7, mCream, gx, sy + 0.01, shelfZ);
            batch.addCylinder(0.048, 0.038, 0.076, 7, mCream, gx, sy + 0.054, shelfZ);
            batch.addCylinder(0.046, 0.046, 0.15, 7, woodDarkMat, gx + 0.11, sy + 0.075, shelfZ + 0.04);
          } else {
            batch.addBox(0.22, 0.03, 0.18, shelfWoodMat, gx, sy + 0.015, shelfZ);
            batch.addCylinder(0.070, 0.070, 0.095, 7, goodsPal[1], gx, sy + 0.078, shelfZ);
          }
        } else if (shopCat === 'sushi') {
          batch.addBox(0.24, 0.035, 0.16, shelfWoodMat, gx, sy + 0.025, shelfZ);
          batch.addBox(0.062, 0.042, 0.085, mCream, gx - 0.06, sy + 0.06, shelfZ);
          batch.addBox(0.066, 0.024, 0.095, goodsPal[0], gx - 0.06, sy + 0.086, shelfZ);
          batch.addBox(0.062, 0.042, 0.085, mCream, gx + 0.05, sy + 0.06, shelfZ);
          batch.addBox(0.066, 0.024, 0.095, goodsPal[4], gx + 0.05, sy + 0.086, shelfZ);
          if (k % 2 === 0) {
            batch.addCylinder(0.024, 0.046, 0.15, 7, goodsPal[3], gx + 0.13, sy + 0.075, shelfZ + 0.04);
          }
        } else {
          batch.addBox(0.115, 0.19 + (k % 2) * 0.05, 0.115, mA, gx - 0.06, sy + 0.105, shelfZ);
          batch.addCylinder(0.046, 0.050, 0.175, 7, mB, gx + 0.065, sy + 0.088, shelfZ);
          batch.addCylinder(0.036, 0.036, 0.036, 7, mCream, gx + 0.065, sy + 0.185, shelfZ);
        }
      }
    }

    // Dedicated crystal-clear transparent plate glass pane OUTSIDE batch (never shadowed, never outlined!)
    const vitGlassMesh = new THREE.Mesh(new THREE.PlaneGeometry(winW - 0.04, winH - 0.04), showcaseGlassMat);
    vitGlassMesh.position.set(winX, winY, fz - 0.075);
    vitGlassMesh.rotation.y = Math.PI;
    vitGlassMesh.castShadow = false;
    vitGlassMesh.receiveShadow = false;
    vitGlassMesh.renderOrder = 3;
    vitGlassMesh.userData.__skipAnimeOutline = true;
    group.add(vitGlassMesh);
    // Slim aluminum vertical & top transom mullions dividing the plate glass cleanly
    batch.addBox(0.036, winH, 0.044, alumMat, winX, winY, fz - 0.092);
    batch.addBox(winW, 0.034, 0.044, alumMat, winX, winY + winH * 0.28, fz - 0.092);

    // 8. 2F Living-Quarters Facade: Full Projecting Japanese Veranda Balcony + Recessed Sliding Doors + Planters + Laundry Pole + AC Unit
    const balcY = 3.22;
    const balcW = sw - 0.50;
    const balcD = 0.94;
    const balcRailH = 0.94;
    const f2DoorW = Math.min(2.35, sw * 0.46);
    const f2DoorH = 1.88;
    const f2DoorX = -bladeSide * 0.24;
    const f2DoorY = balcY + 0.08 + f2DoorH * 0.5;

    // Cantilevered concrete balcony floor slab + underside support corbels + front drip fascia
    batch.addBox(balcW, 0.14, balcD, concMat, 0, balcY, fz - balcD * 0.5, 0, 0, 0, true);
    batch.addBox(balcW + 0.04, 0.06, 0.08, woodDarkMat, 0, balcY - 0.06, fz - balcD, 0, 0, 0, true);
    for (const bx of [-balcW * 0.38, 0, balcW * 0.38]) {
      batch.addBox(0.14, 0.20, balcD * 0.72, concMat, bx, balcY - 0.16, fz - balcD * 0.36, 0, 0, 0, true);
    }

    // Balcony railing: alternating solid half-parapet + open vertical aluminum balusters with crisp handrail
    const railFrontZ = fz - balcD + 0.05;
    const useSolidLower = sp.shopIndex % 2 === 0;
    if (useSolidLower) {
      batch.addBox(balcW, 0.42, 0.08, wallMat, 0, balcY + 0.28, railFrontZ, 0, 0, 0, true);
      batch.addBox(balcW + 0.04, 0.05, 0.11, alumMat, 0, balcY + 0.50, railFrontZ, 0, 0, 0, true);
    }
    // Top & mid aluminum handrails + side return rails
    batch.addBox(balcW + 0.04, 0.055, 0.06, alumMat, 0, balcY + balcRailH, railFrontZ, 0, 0, 0, true);
    batch.addBox(balcW, 0.032, 0.036, alumMat, 0, balcY + balcRailH * 0.58, railFrontZ, 0, 0, 0, false);
    for (const sideSgn of [-1, 1]) {
      const sx = sideSgn * (balcW * 0.5);
      batch.addBox(0.055, 0.055, balcD, alumMat, sx, balcY + balcRailH, fz - balcD * 0.5, 0, 0, 0, true);
      batch.addBox(0.045, balcRailH, 0.045, alumMat, sx, balcY + balcRailH * 0.5, railFrontZ, 0, 0, 0, true);
      batch.addBox(0.04, balcRailH, 0.04, alumMat, sx, balcY + balcRailH * 0.5, fz - balcD * 0.5, 0, 0, 0, false);
    }
    const spCount = Math.max(8, Math.round(balcW * 2.2));
    const balStartY = useSolidLower ? balcY + 0.50 : balcY + 0.07;
    const balSpanH = balcY + balcRailH - balStartY;
    for (let s = 1; s < spCount - 1; s++) {
      const rx = -balcW * 0.48 + (s / (spCount - 1)) * balcW * 0.96;
      batch.addBox(0.026, balSpanH, 0.026, alumMat, rx, balStartY + balSpanH * 0.5, railFrontZ);
    }

    // Full-height 2F recessed sliding veranda glass doors (掃き出し窓) + shutter pocket (雨戸袋) + tiled visor eave
    batch.addBox(f2DoorW + 0.18, f2DoorH + 0.14, 0.16, woodDarkMat, f2DoorX, f2DoorY, fz - 0.04, 0, 0, 0, true);
    batch.addBox(f2DoorW * 0.5, f2DoorH - 0.06, 0.028, glassMat, f2DoorX - f2DoorW * 0.24, f2DoorY, fz - 0.04);
    batch.addBox(f2DoorW * 0.5, f2DoorH - 0.06, 0.028, glassMat, f2DoorX + f2DoorW * 0.24, f2DoorY, fz - 0.07);
    batch.addBox(0.048, f2DoorH, 0.052, alumMat, f2DoorX, f2DoorY, fz - 0.072);
    batch.addBox(f2DoorW, 0.042, 0.052, alumMat, f2DoorX, f2DoorY - 0.12, fz - 0.072);
    // Wooden sliding shutter pocket (tobukuro) beside the veranda door
    const shutterSide = f2DoorX >= 0 ? 1 : -1;
    const shutterX = f2DoorX + shutterSide * (f2DoorW * 0.5 + 0.26);
    if (Math.abs(shutterX) < sw * 0.44) {
      batch.addBox(0.36, f2DoorH + 0.06, 0.12, woodMidMat, shutterX, f2DoorY, fz - 0.05, 0, 0, 0, true);
    }
    // Overhanging 2F sloped eave visor protecting the balcony
    batch.addBox(balcW + 0.24, 0.07, 0.72, roofMat, 0, f2DoorY + f2DoorH * 0.5 + 0.16, fz - 0.34, -0.22, 0, 0, true);

    // Lively Japanese balcony life details: flower planter boxes, potted greens, airing futon/laundry pole, and 2F AC unit!
    const planterMat = mats.toon('#b56442', 'balcPlanterPot');
    const balcLeafMat = mats.foliageLeaves('#4a8d3c', '#2e5d28', '#70b453', 'balcPlanterLeaf');
    const bloomCols = ['#f27b9a', '#f7cf4c', '#e65b4a', '#a984e8'];
    const bloomMat = mats.toon(bloomCols[sp.shopIndex % bloomCols.length], `balcBloom_${sp.shopIndex % 4}`);
    // Hanging terracotta flower planter box on balcony front rail with sculpted rounded leaf clusters & trailing blooms!
    const planX = -bladeSide * (balcW * 0.22);
    batch.addBox(0.76, 0.20, 0.22, planterMat, planX, balcY + balcRailH - 0.04, railFrontZ - 0.08, 0, 0, 0, true);
    batch.addBox(0.80, 0.045, 0.25, mats.toon('#9a4f30', 'balcPlanterRim'), planX, balcY + balcRailH + 0.06, railFrontZ - 0.08, 0, 0, 0, true);
    for (const [lx, ly, lr] of [
      [-0.26, 0.14, 0.125],
      [-0.09, 0.18, 0.135],
      [0.09, 0.17, 0.130],
      [0.26, 0.13, 0.120],
    ] as const) {
      batch.addSphere(lr, 8, 6, balcLeafMat, planX + lx, balcY + balcRailH + ly, railFrontZ - 0.09, 0, 0, 0, true);
    }
    for (let fl = -1; fl <= 1; fl++) {
      batch.addSphere(0.058, 8, 6, bloomMat, planX + fl * 0.21, balcY + balcRailH + 0.24, railFrontZ - 0.13, 0, 0, 0, true);
    }

    // Detailed curved draped futon OR varied hanging shirts/pants/pleated towels on hangers!
    if (sp.shopIndex % 2 === 1) {
      const futonCols = ['#f4c96b', '#8bc2e8', '#eb9694', '#a8d69c'];
      const futonMat = mats.toon(futonCols[sp.shopIndex % futonCols.length], `shopFuton_${sp.shopIndex % 4}`);
      const futonTrimMat = mats.toon('#fbf7ef', 'futonTrim');
      const fx = bladeSide * (balcW * 0.18);
      // Rounded quilted top fold curving naturally over the balcony rail
      batch.addCylinder(0.115, 0.115, 1.18, 12, futonMat, fx, balcY + balcRailH + 0.04, railFrontZ, 0, 0, Math.PI / 2, true);
      // Sculpted draped quilted pleats front & back (zero stiff box slab!)
      for (let pi = 0; pi < 5; pi++) {
        const px = fx - 0.44 + pi * 0.22;
        const flare = pi % 2 === 0 ? 0.016 : -0.010;
        batch.addBox(0.24, 0.54, 0.09, futonMat, px, balcY + balcRailH - 0.22, railFrontZ - 0.075 - flare, 0.08, 0, 0, true);
        batch.addBox(0.24, 0.42, 0.085, futonMat, px, balcY + balcRailH - 0.16, railFrontZ + 0.075 + flare * 0.6, -0.06, 0, 0, false);
      }
      batch.addBox(1.16, 0.05, 0.045, futonTrimMat, fx, balcY + balcRailH - 0.46, railFrontZ - 0.10, 0.08, 0, 0, false);
      // Pair of rounded laundry clips gripping top fold
      for (const cx of [-0.42, 0.42]) {
        batch.addCylinder(0.028, 0.036, 0.11, 8, futonTrimMat, fx + cx, balcY + balcRailH + 0.14, railFrontZ - 0.02, 0, 0, 0, true);
      }
    } else {
      // Chrome laundry drying pole (物干し竿) with support brackets, shirt on wire hanger, pleated towel & trousers!
      const poleY = balcY + 1.48;
      const poleZ = fz - 0.56;
      for (const side of [-1, 1]) {
        batch.addBox(0.04, 0.04, 0.46, alumMat, side * (balcW * 0.34), poleY - 0.01, fz - 0.34);
      }
      batch.addCylinder(0.018, 0.018, balcW * 0.74, 8, alumMat, 0, poleY, poleZ, 0, 0, Math.PI / 2, true);
      const towelCols = ['#fcf8ee', '#98c8eb', '#f5b3a6'];
      const matShirt = mats.toon(towelCols[(sp.shopIndex + 1) % 3], `balcShirt_${(sp.shopIndex + 1) % 3}`);
      const matTowel = mats.toon(towelCols[sp.shopIndex % 3], `towel_${sp.shopIndex % 3}`);
      const matPants = mats.toon('#4c6078', 'balcJeans');

      // Item 1: Hanging shirt on curved wire hanger
      const sX = -0.58;
      batch.addCylinder(0.008, 0.008, 0.09, 6, alumMat, sX, poleY - 0.04, poleZ);
      batch.addCylinder(0.008, 0.008, 0.21, 6, alumMat, sX - 0.09, poleY - 0.10, poleZ, 0, 0, 1.24);
      batch.addCylinder(0.008, 0.008, 0.21, 6, alumMat, sX + 0.09, poleY - 0.10, poleZ, 0, 0, -1.24);
      batch.addCylinder(0.11, 0.145, 0.42, 10, matShirt, sX, poleY - 0.34, poleZ, 0.06, 0, 0.02, true);
      batch.addCylinder(0.065, 0.070, 0.042, 10, mats.toon('#faf7f0', 'balcCollar'), sX, poleY - 0.12, poleZ);
      batch.addCylinder(0.048, 0.056, 0.18, 8, matShirt, sX - 0.155, poleY - 0.25, poleZ, 0, 0, 0.56, true);
      batch.addCylinder(0.048, 0.056, 0.18, 8, matShirt, sX + 0.155, poleY - 0.25, poleZ, 0, 0, -0.56, true);

      // Item 2: Draped wavy pleated towel curving cleanly over the pole
      const tX = 0.0;
      batch.addCylinder(0.036, 0.036, 0.38, 10, matTowel, tX, poleY, poleZ, 0, 0, Math.PI / 2, true);
      for (let pi = 0; pi < 3; pi++) {
        const ox = -0.115 + pi * 0.115;
        batch.addBox(0.13, 0.44, 0.028, matTowel, tX + ox, poleY - 0.22, poleZ - 0.028 - (pi % 2) * 0.014, 0.06, 0, 0, true);
        batch.addBox(0.13, 0.36, 0.028, matTowel, tX + ox, poleY - 0.18, poleZ + 0.028, -0.05, 0, 0, false);
      }

      // Item 3: Hanging pair of trousers on pinch-bar hanger
      const pX = 0.58;
      batch.addCylinder(0.008, 0.008, 0.09, 6, alumMat, pX, poleY - 0.04, poleZ);
      batch.addCylinder(0.010, 0.010, 0.30, 6, darkMat, pX, poleY - 0.09, poleZ, 0, 0, Math.PI / 2);
      batch.addBox(0.28, 0.14, 0.075, matPants, pX, poleY - 0.16, poleZ, 0.04, 0, 0, true);
      batch.addCylinder(0.062, 0.056, 0.40, 8, matPants, pX - 0.078, poleY - 0.40, poleZ - 0.01, 0.06, 0, 0.04, true);
      batch.addCylinder(0.062, 0.056, 0.40, 8, matPants, pX + 0.078, poleY - 0.40, poleZ + 0.01, 0.04, 0, -0.04, true);
    }

    // 2F Japanese AC Outdoor Unit (室外機) sitting cleanly on concrete feet on balcony corner + slim-duct!
    const acX = bladeSide * (balcW * 0.36);
    const acY = balcY + 0.12;
    batch.addBox(0.10, 0.08, 0.32, concMat, acX - 0.24, acY, fz - 0.24);
    batch.addBox(0.10, 0.08, 0.32, concMat, acX + 0.24, acY, fz - 0.24);
    batch.addBox(0.72, 0.50, 0.28, acBodyMat, acX, acY + 0.29, fz - 0.24, 0, 0, 0, true);
    batch.addBox(0.70, 0.47, 0.025, acFrontMat, acX, acY + 0.29, fz - 0.385, 0, Math.PI, 0);
    batch.addBox(0.075, 0.85, 0.065, ductMat, acX + bladeSide * 0.40, acY + 0.58, fz - 0.05);

    // Back 2F window with clean wooden frame & drip sill
    batch.addBox(sw * 0.48, 1.15, 0.16, woodDarkMat, 0, 4.35, sd * 0.5 + 0.04, 0, 0, 0, true);
    batch.addBox(sw * 0.44, 1.08, 0.04, glassMat, 0, 4.35, sd * 0.5 + 0.09);
    batch.addBox(sw * 0.54, 0.07, 0.20, woodMidMat, 0, 3.74, sd * 0.5 + 0.09, 0, 0, 0, true);

    // 9. Category-Specific Authentic Street Props (positioned cleanly away from vending machine & bicycle!)
    // 9a. Sculpted ribbed paper Chochin lantern suspended under awning beside doorway
    if (shopCat === 'sushi' || shopCat === 'produce' || shopCat === 'bakery' || shopCat === 'cafe') {
      const lx = doorX + (doorOnLeft ? -doorW * 0.54 : doorW * 0.54);
      const ly = 2.18;
      const lz = fz - 0.72;
      batch.addCylinder(0.008, 0.008, 0.34, 6, darkMat, lx, ly + 0.31, lz);
      const lPts = [
        new THREE.Vector2(0.088, -0.15),
        new THREE.Vector2(0.132, -0.09),
        new THREE.Vector2(0.148, 0.0),
        new THREE.Vector2(0.132, 0.09),
        new THREE.Vector2(0.088, 0.15),
      ];
      batch.addGeometry(new THREE.LatheGeometry(lPts, 14), lanternMat, lx, ly, lz, 0, 0, 0, true);
      batch.addCylinder(0.095, 0.105, 0.036, 12, darkMat, lx, ly + 0.16, lz, 0, 0, 0, true);
      batch.addCylinder(0.105, 0.095, 0.036, 12, darkMat, lx, ly - 0.16, lz, 0, 0, 0, true);
      batch.addCylinder(0.014, 0.004, 0.085, 6, mats.toon('#c94c4c', 'lanternTassel'), lx, ly - 0.22, lz);
    }

    // 9b. Tiered slatted wooden display stand beneath window filled with sculpted rounded fruits/breads/bouquets!
    if (shopCat === 'produce' || shopCat === 'flowers' || shopCat === 'bakery' || shopCat === 'market') {
      const rackW = Math.min(1.55, winW - 0.18);
      const rackZ = fz - 0.40;
      // Angled wooden frame legs & slats (no solid chunky block!)
      for (const sx of [-rackW * 0.44, rackW * 0.44]) {
        batch.addBox(0.06, 0.56, 0.06, woodDarkMat, winX + sx, 0.28, rackZ + 0.18, 0, 0, 0, true);
        batch.addBox(0.06, 0.42, 0.06, woodDarkMat, winX + sx, 0.21, rackZ - 0.18, 0, 0, 0, true);
      }
      batch.addBox(rackW + 0.06, 0.05, 0.62, woodDarkMat, winX, 0.50, rackZ, -0.22, 0, 0, true);
      const goodsCols =
        shopCat === 'flowers'
          ? ['#e55b72', '#f3c647', '#b270d4']
          : shopCat === 'bakery'
            ? ['#d8913a', '#c9782c', '#e6b45c']
            : ['#dc4836', '#65a846', '#f2a43b'];
      for (let g = 0; g < 3; g++) {
        const gx = winX - rackW * 0.32 + g * (rackW * 0.32);
        const bw = rackW * 0.27;
        const gMat = mats.toon(goodsCols[g], `shopGood_${shopCat}_${g}`);
        // Open-rim slatted wooden basket
        batch.addBox(bw, 0.03, 0.34, mats.woodSlats('#be9360'), gx, 0.55, rackZ, -0.22, 0, 0, true);
        for (const side of [-1, 1]) {
          batch.addBox(0.025, 0.12, 0.34, mats.woodSlats('#a97d4b'), gx + side * (bw * 0.5 - 0.012), 0.61, rackZ, -0.22, 0, 0, true);
        }
        batch.addBox(bw, 0.12, 0.025, mats.woodSlats('#a97d4b'), gx, 0.57, rackZ - 0.16, -0.22, 0, 0, true);
        batch.addBox(bw, 0.12, 0.025, mats.woodSlats('#a97d4b'), gx, 0.64, rackZ + 0.16, -0.22, 0, 0, true);
        // Sculpted rounded produce/bread/flower clusters heaped inside basket
        if (shopCat === 'bakery') {
          batch.addCylinder(0.042, 0.042, bw * 0.68, 8, gMat, gx, 0.66, rackZ - 0.03, -0.22, 0, Math.PI / 2, true);
          batch.addCylinder(0.038, 0.038, bw * 0.62, 8, gMat, gx, 0.68, rackZ + 0.06, -0.22, 0, Math.PI / 2, true);
        } else if (shopCat === 'flowers') {
          batch.addSphere(0.088, 8, 6, balcLeafMat, gx, 0.66, rackZ, 0, 0, 0, true);
          batch.addSphere(0.052, 7, 5, gMat, gx - 0.045, 0.72, rackZ - 0.03, 0, 0, 0, true);
          batch.addSphere(0.050, 7, 5, gMat, gx + 0.048, 0.71, rackZ + 0.02, 0, 0, 0, true);
        } else {
          for (const [ox, oz] of [[-0.06, -0.04], [0.06, -0.04], [0.0, 0.05]] as const) {
            batch.addSphere(0.058, 8, 6, gMat, gx + ox, 0.64, rackZ + oz, 0, 0, 0, true);
          }
          batch.addSphere(0.054, 8, 6, gMat, gx, 0.71, rackZ, 0, 0, 0, true);
        }
        // Little yellow price tag card
        batch.addBox(0.14, 0.095, 0.016, mats.toon('#fff2a6', 'priceTag'), gx, 0.71, rackZ - 0.19, -0.25, 0, 0, true);
      }
    } else {
      // A-frame wooden sidewalk menu / sale chalkboard stand (立て看板) cleanly positioned in front of display window
      const standX = winX;
      const standZ = fz - 0.52;
      batch.addBox(0.56, 0.86, 0.05, woodDarkMat, standX, 0.44, standZ - 0.11, -0.18, 0, 0, true);
      batch.addBox(0.56, 0.86, 0.05, woodDarkMat, standX, 0.44, standZ + 0.11, 0.18, 0, 0);
      batch.addBox(0.46, 0.68, 0.025, mats.toon(shopCat === 'cafe' ? '#243a2e' : '#f4efe2', 'aframeBoard'), standX, 0.46, standZ - 0.135, -0.18, 0, 0);
    }

    // 10. Existing optional street vending machine, bicycle & wooden crate (kept cleanly separated)
    if (sp.hasVending) {
      addVendingMachine(batch, mats, sw * 0.36, fz - 0.48, Math.PI, sp.hasVending);
    }
    if (sp.hasBicycle) {
      const bikeX = doorOnLeft ? sw * 0.26 : -sw * 0.26;
      if (!sp.hasVending || bikeX < 0) {
        addBicycle(batch, mats, bikeX, fz - 0.92, Math.PI / 2, sp.awningColor);
      } else {
        addBicycle(batch, mats, -sw * 0.30, fz - 0.92, Math.PI / 2, sp.awningColor);
      }
    }
    if (sp.hasCrate && shopCat !== 'produce' && shopCat !== 'flowers' && shopCat !== 'bakery' && shopCat !== 'market') {
      batch.addBox(0.68, 0.44, 0.50, mats.woodSlats('#be9360'), doorOnLeft ? sw * 0.36 : -sw * 0.36, 0.22, fz - 0.42, 0, 0.08, 0);
    }

    localColliders.push({ minX: -sw * 0.5, maxX: sw * 0.5, minY: 0, maxY: sh, minZ: -sd * 0.5, maxZ: sd * 0.5 });
    group.add(batch.build(mats, true, true));
  }

  applyObjectTransform(group, obj);
  return { group, localColliders };
}

/**
 * Computes an accurate world-space bounding box for ANY MapObject for fast
 * raycasting selection, marquee drag-box selection, and yellow selection outline.
 */
export function computeObjectWorldBox(
  obj: MapObject,
  entityGroup?: THREE.Object3D
): THREE.Box3 {
  if (entityGroup) {
    entityGroup.updateMatrixWorld(true);
    const b = new THREE.Box3().setFromObject(entityGroup);
    if (!b.isEmpty()) return b;
  }

  if (obj.kind === 'wall' && obj.wall) {
    const w = obj.wall;
    const pad = Math.max(0.25, w.thickness * 0.6 * obj.scaleZ);
    return new THREE.Box3(
      new THREE.Vector3(Math.min(w.x1, w.x2) - pad, obj.y, Math.min(w.z1, w.z2) - pad),
      new THREE.Vector3(Math.max(w.x1, w.x2) + pad, obj.y + w.height * obj.scaleY, Math.max(w.z1, w.z2) + pad)
    );
  }

  if (obj.kind === 'tree' && obj.tree) {
    const s = obj.tree.baseScale;
    const sx = s * obj.scaleX;
    const sy = s * obj.scaleY;
    const sz = s * obj.scaleZ;
    if (obj.tree.subtype === 'bush') {
      return new THREE.Box3(
        new THREE.Vector3(obj.x - 0.8 * sx, obj.y, obj.z - 0.8 * sz),
        new THREE.Vector3(obj.x + 0.8 * sx, obj.y + 1.0 * sy, obj.z + 0.8 * sz)
      );
    }
    if (obj.tree.subtype.startsWith('flower')) {
      return new THREE.Box3(
        new THREE.Vector3(obj.x - 0.45 * sx, obj.y, obj.z - 0.45 * sz),
        new THREE.Vector3(obj.x + 0.45 * sx, obj.y + 0.6 * sy, obj.z + 0.45 * sz)
      );
    }
    const r = 1.65 * Math.max(sx, sz);
    const h = obj.tree.subtype === 'pine' || obj.tree.subtype === 'cone' ? 4.6 * sy : 4.2 * sy;
    return new THREE.Box3(
      new THREE.Vector3(obj.x - r, obj.y, obj.z - r),
      new THREE.Vector3(obj.x + r, obj.y + h, obj.z + r)
    );
  }

  if (obj.kind === 'pole') {
    return new THREE.Box3(
      new THREE.Vector3(obj.x - 0.65 * obj.scaleX, obj.y, obj.z - 0.65 * obj.scaleZ),
      new THREE.Vector3(obj.x + 0.65 * obj.scaleX, obj.y + 8.6 * obj.scaleY, obj.z + 0.65 * obj.scaleZ)
    );
  }

  if (obj.kind === 'road' && obj.road) {
    const isX = obj.road.axis === 'x';
    const hw = (isX ? obj.road.length * obj.scaleX : obj.road.width * obj.scaleX) * 0.5;
    const hd = (isX ? obj.road.width * obj.scaleZ : obj.road.length * obj.scaleZ) * 0.5;
    return new THREE.Box3(
      new THREE.Vector3(obj.x - hw, obj.y, obj.z - hd),
      new THREE.Vector3(obj.x + hw, obj.y + 0.3, obj.z + hd)
    );
  }

  if (obj.kind === 'prop' && obj.prop) {
    const st = obj.prop.subtype;
    let hx = 0.7;
    let hy = 1.5;
    let hz = 0.7;
    if (st === 'car_sedan') { hx = 2.1; hy = 1.5; hz = 2.1; }
    else if (st === 'car_kei') { hx = 1.7; hy = 1.6; hz = 1.7; }
    else if (st === 'vending_red' || st === 'vending_blue') { hx = 0.6; hy = 1.9; hz = 0.6; }
    else if (st === 'pipes') { hx = 1.3; hy = 2.3; hz = 1.3; }
    else if (st === 'planks') { hx = 1.4; hy = 0.65; hz = 0.6; }
    else if (st === 'lamp') { hx = 0.5; hy = 4.3; hz = 0.8; }
    else if (st === 'sign') { hx = 0.4; hy = 2.4; hz = 0.4; }
    else if (st === 'bench') { hx = 1.0; hy = 1.0; hz = 0.5; }
    return new THREE.Box3(
      new THREE.Vector3(obj.x - hx * obj.scaleX, obj.y, obj.z - hz * obj.scaleZ),
      new THREE.Vector3(obj.x + hx * obj.scaleX, obj.y + hy * obj.scaleY, obj.z + hz * obj.scaleZ)
    );
  }

  return new THREE.Box3(
    new THREE.Vector3(obj.x - 1, obj.y, obj.z - 1),
    new THREE.Vector3(obj.x + 1, obj.y + 2, obj.z + 1)
  );
}

/**
 * Extracts live minimap geometry (buildings, walls, roads) from the active layout
 * so every map edit updates the minimap instantaneously!
 */
export function buildMinimapLiveData(objects: MapObject[], version: number): MinimapLiveData {
  const buildings: MinimapLiveData['buildings'] = [];
  const walls: MinimapLiveData['walls'] = [];
  const roads: MinimapLiveData['roads'] = [];

  for (const obj of objects) {
    if (obj.kind === 'house' && obj.house) {
      const cosR = Math.abs(Math.cos(obj.rotY));
      const sinR = Math.abs(Math.sin(obj.rotY));
      const bw = obj.house.width * obj.scaleX;
      const bd = obj.house.depth * obj.scaleZ;
      buildings.push({
        id: obj.id,
        x: obj.x,
        z: obj.z,
        w: bw * cosR + bd * sinR,
        d: bw * sinR + bd * cosR,
        color: obj.house.roofColor,
        kind: 'house',
      });
    } else if (obj.kind === 'landmark' && obj.landmark) {
      const st = obj.landmark.subtype;
      if (st === 'shop' && obj.landmark.shopParams) {
        const sp = obj.landmark.shopParams;
        buildings.push({
          id: obj.id,
          x: obj.x,
          z: obj.z,
          w: sp.width * obj.scaleX,
          d: sp.depth * obj.scaleZ,
          color: sp.roofColor,
          kind: 'shop',
        });
      } else if (st === 'nobita') {
        buildings.push({ id: obj.id, x: obj.x, z: obj.z, w: LANDMARKS.nobita.width * obj.scaleX, d: LANDMARKS.nobita.depth * obj.scaleZ, color: PALETTE.nobitaRoof, kind: 'landmark' });
      } else if (st === 'kaminari') {
        buildings.push({ id: obj.id, x: obj.x, z: obj.z, w: LANDMARKS.kaminari.width * obj.scaleX, d: LANDMARKS.kaminari.depth * obj.scaleZ, color: PALETTE.kaminariRoof, kind: 'landmark' });
      } else if (st === 'shizuka') {
        buildings.push({ id: obj.id, x: obj.x, z: obj.z, w: LANDMARKS.shizuka.width * obj.scaleX, d: LANDMARKS.shizuka.depth * obj.scaleZ, color: PALETTE.shizukaRoof, kind: 'landmark' });
      } else if (st === 'shizukaNeighborDark') {
        buildings.push({ id: obj.id, x: obj.x, z: obj.z, w: LANDMARKS.shizukaNeighborDark.width * obj.scaleX, d: LANDMARKS.shizukaNeighborDark.depth * obj.scaleZ, color: '#5c626b', kind: 'house' });
      } else if (st === 'suneo') {
        buildings.push({ id: obj.id, x: obj.x, z: obj.z, w: LANDMARKS.suneo.width * obj.scaleX, d: LANDMARKS.suneo.depth * obj.scaleZ, color: PALETTE.suneoRoof, kind: 'landmark' });
      } else if (st === 'gian') {
        buildings.push({ id: obj.id, x: obj.x, z: obj.z, w: LANDMARKS.gian.width * obj.scaleX, d: LANDMARKS.gian.depth * obj.scaleZ, color: PALETTE.gianRoof, kind: 'landmark' });
      } else if (st === 'dekisugi') {
        buildings.push({ id: obj.id, x: obj.x, z: obj.z, w: LANDMARKS.dekisugi.width * obj.scaleX, d: LANDMARKS.dekisugi.depth * obj.scaleZ, color: PALETTE.dekisugiRoof, kind: 'landmark' });
      } else if (st === 'school') {
        buildings.push({ id: obj.id, x: obj.x, z: obj.z, w: LANDMARKS.school.compoundW * obj.scaleX, d: LANDMARKS.school.compoundD * obj.scaleZ, color: '#e0c58f', kind: 'landmark' });
      } else if (st === 'station') {
        buildings.push({ id: obj.id, x: obj.x, z: obj.z, w: 6.5 * obj.scaleX, d: LANDMARKS.railway.platformLen * obj.scaleZ, color: PALETTE.stationCanopy, kind: 'landmark' });
      } else if (st === 'emptyLot') {
        buildings.push({ id: obj.id, x: obj.x, z: obj.z, w: LANDMARKS.emptyLot.innerW * obj.scaleX, d: LANDMARKS.emptyLot.innerD * obj.scaleZ, color: PALETTE.dirt, kind: 'landmark' });
      }
    } else if (obj.kind === 'wall' && obj.wall) {
      walls.push({
        id: obj.id,
        x1: obj.wall.x1,
        z1: obj.wall.z1,
        x2: obj.wall.x2,
        z2: obj.wall.z2,
        style: obj.wall.wallStyle,
      });
    } else if (obj.kind === 'road' && obj.road) {
      const isX = obj.road.axis === 'x';
      roads.push({
        id: obj.id,
        x: obj.x,
        z: obj.z,
        w: isX ? obj.road.length * obj.scaleX : obj.road.width * obj.scaleX,
        d: isX ? obj.road.width * obj.scaleZ : obj.road.length * obj.scaleZ,
      });
    }
  }

  return { buildings, walls, roads, version };
}

export { SHOP_AWNING_COLORS };
