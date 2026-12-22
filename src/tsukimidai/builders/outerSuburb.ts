import * as THREE from 'three';
import { GENERIC_ROOF_COLORS, GENERIC_WALL_COLORS, LANDMARKS, PALETTE, createRng } from '../config';
import { MaterialLibrary } from '../materials';
import {
  createGableRoofGeometry,
  createHipRoofGeometry,
} from './geometryUtils';

interface OuterHouseItem {
  x: number;
  z: number;
  w: number;
  h: number;
  d: number;
  rotY: number;
  roofBucket: number;
  wallBucket: number;
  isHip: boolean;
}

/**
 * Endless suburban continuation around Tsukimidai (instanced lower-detail houses,
 * continuation roads, distant hills & mountain silhouette).
 */
export function buildOuterSuburbAndHorizon(mats: MaterialLibrary): THREE.Group {
  const group = new THREE.Group();
  const rng = createRng(424242);

  const coreMinX = -76;
  const coreMaxX = 104;
  const coreMinZ = -70;
  const coreMaxZ = 48;

  const outerMinX = coreMinX - 115;
  const outerMaxX = coreMaxX + 115;
  const outerMinZ = coreMinZ - 115;
  const outerMaxZ = coreMaxZ + 125;

  const blockPitchX = 36.0;
  const blockPitchZ = 34.0;
  const laneW = 4.6;

  const roadBoxGeo = new THREE.BoxGeometry(1, 0.04, 1);
  const asphaltMat = mats.asphalt();
  const roadMatrices: THREE.Matrix4[] = [];
  const dummy = new THREE.Object3D();

  const uMtn = LANDMARKS.urayama;
  const uClearR = uMtn.riverOuterR + 10.5;

  const pushHorizRoadSpan = (x0: number, x1: number, z: number) => {
    const len = x1 - x0;
    if (len < 4) return;
    dummy.position.set((x0 + x1) * 0.5, 0.025, z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(len, 1, laneW);
    dummy.updateMatrix();
    roadMatrices.push(dummy.matrix.clone());
  };

  for (let gz = outerMinZ; gz <= outerMaxZ; gz += blockPitchZ) {
    if (gz > 46 && gz < 88) continue;
    const dzU = Math.abs(gz - uMtn.z);
    const uHalfSpan = dzU < uClearR ? Math.sqrt(Math.max(0, uClearR * uClearR - dzU * dzU)) + 3.0 : 0;

    if (gz >= coreMinZ && gz <= coreMaxZ) {
      const westMax = uHalfSpan > 0 ? Math.min(coreMinX, uMtn.x - uHalfSpan) : coreMinX;
      const eastMin = uHalfSpan > 0 ? Math.max(coreMaxX, uMtn.x + uHalfSpan) : coreMaxX;
      pushHorizRoadSpan(outerMinX, westMax, gz);
      pushHorizRoadSpan(eastMin, outerMaxX, gz);
    } else if (uHalfSpan > 0) {
      pushHorizRoadSpan(outerMinX, uMtn.x - uHalfSpan, gz);
      pushHorizRoadSpan(uMtn.x + uHalfSpan, outerMaxX, gz);
    } else {
      pushHorizRoadSpan(outerMinX, outerMaxX, gz);
    }
  }

  for (let gx = outerMinX; gx <= outerMaxX; gx += blockPitchX) {
    if (Math.abs(gx - LANDMARKS.railway.track1X) < 9) continue;
    let northEnd = gx >= coreMinX && gx <= coreMaxX ? coreMinZ : 48;
    const dxU = Math.abs(gx - uMtn.x);
    if (dxU < uClearR) {
      const uHalfZ = Math.sqrt(Math.max(0, uClearR * uClearR - dxU * dxU)) + 3.0;
      northEnd = Math.min(northEnd, uMtn.z - uHalfZ);
    }
    if (northEnd > outerMinZ + 4) {
      const lenN = northEnd - outerMinZ;
      dummy.position.set(gx, 0.022, outerMinZ + lenN * 0.5);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(laneW, 1, lenN);
      dummy.updateMatrix();
      roadMatrices.push(dummy.matrix.clone());
    }
    const southStart = 92;
    if (outerMaxZ > southStart + 4) {
      const lenS = outerMaxZ - southStart;
      dummy.position.set(gx, 0.022, southStart + lenS * 0.5);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(laneW, 1, lenS);
      dummy.updateMatrix();
      roadMatrices.push(dummy.matrix.clone());
    }
  }

  if (roadMatrices.length > 0) {
    const roadInst = new THREE.InstancedMesh(roadBoxGeo, asphaltMat, roadMatrices.length);
    roadInst.receiveShadow = true;
    for (let i = 0; i < roadMatrices.length; i++) roadInst.setMatrixAt(i, roadMatrices[i]);
    roadInst.instanceMatrix.needsUpdate = true;
    roadInst.computeBoundingSphere();
    group.add(roadInst);
  }

  const houses: OuterHouseItem[] = [];
  const treeCoords: Array<{ x: number; y: number; z: number; s: number }> = [];
  const roofBuckets = 6;
  const wallBuckets = 4;

  for (let bx = outerMinX; bx < outerMaxX; bx += blockPitchX) {
    for (let bz = outerMinZ; bz < outerMaxZ; bz += blockPitchZ) {
      const innerMinX = bx + laneW * 0.5 + 1.2;
      const innerMaxX = bx + blockPitchX - laneW * 0.5 - 1.2;
      const innerMinZ = bz + laneW * 0.5 + 1.2;
      const innerMaxZ = bz + blockPitchZ - laneW * 0.5 - 1.2;

      const cellW = (innerMaxX - innerMinX) / 3;
      const cellD = (innerMaxZ - innerMinZ) / 3;

      for (let c = 0; c < 3; c++) {
        for (let r = 0; r < 3; r++) {
          const x = innerMinX + (c + 0.5) * cellW + (rng() - 0.5) * 0.9;
          const z = innerMinZ + (r + 0.5) * cellD + (rng() - 0.5) * 0.9;

          if (x > coreMinX - 3 && x < coreMaxX + 3 && z > coreMinZ - 3 && z < coreMaxZ + 3) continue;
          if (z > 44 && z < 94) continue;
          if (Math.abs(x - LANDMARKS.railway.track1X) < 10) continue;
          if (Math.hypot(x - LANDMARKS.urayama.x, z - LANDMARKS.urayama.z) < LANDMARKS.urayama.riverOuterR + 9.0) continue;

          const w = 6.2 + rng() * 2.2;
          const d = 5.4 + rng() * 1.9;
          const h = rng() > 0.25 ? 5.6 + rng() * 0.6 : 3.2 + rng() * 0.4;
          houses.push({
            x,
            z,
            w,
            h,
            d,
            rotY: rng() > 0.5 ? 0 : Math.PI / 2,
            roofBucket: Math.floor(rng() * roofBuckets),
            wallBucket: Math.floor(rng() * wallBuckets),
            isHip: rng() > 0.55,
          });
          if (rng() > 0.55) {
            treeCoords.push({ x: x + (rng() - 0.5) * 5.2, y: 0, z: z + (rng() - 0.5) * 4.8, s: 0.9 + rng() * 0.5 });
          }
        }
      }
    }
  }

  const wallGeo = new THREE.BoxGeometry(1, 1, 1);
  for (let b = 0; b < wallBuckets; b++) {
    const items = houses.filter((h) => h.wallBucket === b);
    if (items.length === 0) continue;
    const wallColor = GENERIC_WALL_COLORS[b % GENERIC_WALL_COLORS.length];
    const inst = new THREE.InstancedMesh(wallGeo, mats.outerHouseFacade(wallColor), items.length);
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      dummy.position.set(it.x, it.h * 0.5, it.z);
      dummy.rotation.set(0, it.rotY, 0);
      dummy.scale.set(it.w, it.h, it.d);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    }
    inst.instanceMatrix.needsUpdate = true;
    inst.computeBoundingSphere();
    group.add(inst);
  }

  // Subtle instanced dark-grey roof ridge caps & eaves overhang bands so distant roofs read crisply
  const ridgeGeo = new THREE.BoxGeometry(1.06, 0.14, 0.18);
  const ridgeMat = mats.toon('#474c54', 'outerRoofRidge');
  const ridgeInst = new THREE.InstancedMesh(ridgeGeo, ridgeMat, houses.length);
  for (let i = 0; i < houses.length; i++) {
    const it = houses[i];
    dummy.position.set(it.x, it.h + 1.9, it.z);
    dummy.rotation.set(0, it.rotY, 0);
    dummy.scale.set(it.isHip ? it.w * 0.58 : it.w * 1.06, 1, 1);
    dummy.updateMatrix();
    ridgeInst.setMatrixAt(i, dummy.matrix);
  }
  ridgeInst.instanceMatrix.needsUpdate = true;
  ridgeInst.computeBoundingSphere();
  group.add(ridgeInst);

  const gableGeo = createGableRoofGeometry(1.16, 1.0, 1.16);
  const hipGeo = createHipRoofGeometry(1.16, 1.0, 1.16);
  for (let b = 0; b < roofBuckets; b++) {
    for (const isHip of [false, true]) {
      const items = houses.filter((h) => h.roofBucket === b && h.isHip === isHip);
      if (items.length === 0) continue;
      const roofCol = GENERIC_ROOF_COLORS[b % GENERIC_ROOF_COLORS.length];
      const inst = new THREE.InstancedMesh(isHip ? hipGeo : gableGeo, mats.roofTiles(roofCol), items.length);
      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        dummy.position.set(it.x, it.h, it.z);
        dummy.rotation.set(0, it.rotY, 0);
        dummy.scale.set(it.w, 1.9, it.d);
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
      }
      inst.instanceMatrix.needsUpdate = true;
      inst.computeBoundingSphere();
      group.add(inst);
    }
  }

  if (treeCoords.length > 0) {
    const trunkGeo = new THREE.CylinderGeometry(0.13, 0.26, 2.25, 8);
    trunkGeo.translate(0, 1.125, 0);
    const trunkInst = new THREE.InstancedMesh(trunkGeo, mats.treeBark('broadleaf'), treeCoords.length);
    const crownGeo = new THREE.IcosahedronGeometry(1.0, 2);
    const pos = crownGeo.getAttribute('position');
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      const n = Math.sin(x * 3.8 + y * 2.7) * Math.cos(z * 3.4 - y * 2.1);
      const disp = 1.0 + n * 0.16;
      pos.setXYZ(i, x * disp, y * disp * 0.86, z * disp);
    }
    crownGeo.computeVertexNormals();
    const clusterMat = mats.toon(PALETTE.treeGreenA, 'suburbCrown');
    const clustersPerTree = 4;
    const crownInst = new THREE.InstancedMesh(crownGeo, clusterMat, treeCoords.length * clustersPerTree);
    const offsets: Array<[number, number, number, number, number]> = [
      [0.0, 2.25, 0.0, 1.48, 1.18],
      [0.78, 2.12, 0.32, 1.08, 0.92],
      [-0.72, 2.18, -0.28, 1.04, 0.90],
      [0.10, 2.86, -0.12, 0.98, 0.84],
    ];
    let ci = 0;
    for (let i = 0; i < treeCoords.length; i++) {
      const t = treeCoords[i];
      const ry = i * 0.9;
      const cr = Math.cos(ry);
      const sr = Math.sin(ry);
      dummy.position.set(t.x, 0, t.z);
      dummy.rotation.set(0, ry, 0);
      dummy.scale.setScalar(t.s);
      dummy.updateMatrix();
      trunkInst.setMatrixAt(i, dummy.matrix);

      for (let k = 0; k < clustersPerTree; k++) {
        const [ox, oy, oz, scXZ, scY] = offsets[k];
        dummy.position.set(t.x + (ox * cr - oz * sr) * t.s, oy * t.s, t.z + (ox * sr + oz * cr) * t.s);
        dummy.rotation.set(k * 0.35, ry + k * 1.2, k * 0.25);
        dummy.scale.set(scXZ * t.s, scY * t.s, scXZ * t.s);
        dummy.updateMatrix();
        crownInst.setMatrixAt(ci++, dummy.matrix);
      }
    }
    trunkInst.instanceMatrix.needsUpdate = true;
    trunkInst.computeBoundingSphere();
    crownInst.instanceMatrix.needsUpdate = true;
    crownInst.computeBoundingSphere();
    group.add(trunkInst);
    group.add(crownInst);
  }

  // Distant rolling forested hills on the horizon
  const hillGeo = new THREE.ConeGeometry(1, 1, 7);
  const hillMat = mats.toon('#9cb893', 'distantHill');
  const hillCount = 26;
  const hillInst = new THREE.InstancedMesh(hillGeo, hillMat, hillCount);
  for (let i = 0; i < hillCount; i++) {
    const ang = (i / hillCount) * Math.PI * 2;
    const rad = 250 + (i % 3) * 35;
    const hx = 12 + Math.cos(ang) * rad;
    const hz = 0 + Math.sin(ang) * rad;
    const hh = 26 + (i % 4) * 12;
    const hw = 58 + (i % 3) * 22;
    dummy.position.set(hx, hh * 0.42, hz);
    dummy.rotation.set(0, i * 0.5, 0);
    dummy.scale.set(hw, hh, hw);
    dummy.updateMatrix();
    hillInst.setMatrixAt(i, dummy.matrix);
  }
  hillInst.instanceMatrix.needsUpdate = true;
  hillInst.computeBoundingSphere();
  group.add(hillInst);

  return group;
}
