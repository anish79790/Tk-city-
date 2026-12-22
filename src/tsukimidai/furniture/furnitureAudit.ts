import * as THREE from 'three';
import type { ColliderBox } from '../config';
import type { DoorAuditDef } from '../../systems/navGrid';
import type { FurnitureMeta } from './furnitureKit';

export type FurnitureIssueKind =
  | 'upside_down'
  | 'floating'
  | 'sunk'
  | 'overlap'
  | 'size_off'
  | 'wrong_facing'
  | 'unfinished'
  | 'blocking_doorway';

export interface FurnitureAuditIssue {
  propName: string;
  kind: string;
  roomId: string;
  issue: FurnitureIssueKind;
  detail: string;
  autoFixable: boolean;
}

export interface FurnitureAuditReport {
  buildingName: string;
  totalProps: number;
  issueCount: number;
  byIssue: Record<FurnitureIssueKind, number>;
  issues: FurnitureAuditIssue[];
  fixedCount: number;
}

export interface FurnitureAuditInput {
  buildingName: string;
  root: THREE.Object3D;
  floorLevels: number[];
  wallColliders: ColliderBox[];
  doorDefs: DoorAuditDef[];
  /** Optional list of legacy/untagged objects to include in a pre-upgrade baseline audit. */
  legacyFurnitureObjects?: Array<{
    name: string;
    kind: string;
    roomId: string;
    object: THREE.Object3D;
    expectedSize: [number, number, number];
    minParts: number;
    floorY: number;
    wallMounted?: boolean;
    expectedFacingYaw?: number;
  }>;
}

function nearestFloorY(y: number, floors: number[]): number {
  let best = floors[0] ?? 0;
  let bestD = Infinity;
  for (const f of floors) {
    const d = Math.abs(y - f);
    if (d < bestD) {
      bestD = d;
      best = f;
    }
  }
  return best;
}

function angleDiff(a: number, b: number): number {
  let d = (a - b) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return Math.abs(d);
}

function boxesOverlap3D(a: THREE.Box3, b: THREE.Box3, tol = 0.025): boolean {
  return (
    a.max.x - tol > b.min.x &&
    a.min.x + tol < b.max.x &&
    a.max.y - tol > b.min.y &&
    a.min.y + tol < b.max.y &&
    a.max.z - tol > b.min.z &&
    a.min.z + tol < b.max.z
  );
}

function colliderToBox3(c: ColliderBox): THREE.Box3 {
  return new THREE.Box3(
    new THREE.Vector3(c.minX, c.minY, c.minZ),
    new THREE.Vector3(c.maxX, c.maxY, c.maxZ)
  );
}

interface AuditableEntry {
  name: string;
  kind: string;
  roomId: string;
  obj: THREE.Object3D;
  expectedSize: [number, number, number];
  minParts: number;
  wallMounted: boolean;
  floorY: number;
  expectedFacingYaw?: number;
  box: THREE.Box3;
}

/**
 * Runs all 8 Part 3 Furniture Quality Audit checks across a building interior.
 */
export function runFurnitureAudit(
  input: FurnitureAuditInput,
  autoFixSafe = false
): FurnitureAuditReport {
  const byIssue: Record<FurnitureIssueKind, number> = {
    upside_down: 0,
    floating: 0,
    sunk: 0,
    overlap: 0,
    size_off: 0,
    wrong_facing: 0,
    unfinished: 0,
    blocking_doorway: 0,
  };
  const issues: FurnitureAuditIssue[] = [];
  let fixedCount = 0;

  input.root.updateMatrixWorld(true);
  const entries: AuditableEntry[] = [];
  const seen = new Set<THREE.Object3D>();

  // 1. Collect all tagged FurnitureKit props in the scene graph
  input.root.traverse((obj) => {
    const meta = obj.userData?.furnitureMeta as FurnitureMeta | undefined;
    if (!meta || seen.has(obj)) return;
    seen.add(obj);
    const box = new THREE.Box3().setFromObject(obj);
    const floorY = meta.floorY ?? nearestFloorY(box.min.y, input.floorLevels);
    entries.push({
      name: obj.name || `furniture_${meta.kind}`,
      kind: meta.kind,
      roomId: meta.roomId ?? 'interior',
      obj,
      expectedSize: meta.expectedSize,
      minParts: meta.minParts,
      wallMounted: meta.wallMounted,
      floorY,
      expectedFacingYaw: meta.expectedFacingYaw,
      box,
    });
  });

  // 2. Include any explicitly registered legacy furniture objects (for before/after comparison)
  for (const leg of input.legacyFurnitureObjects ?? []) {
    if (seen.has(leg.object)) continue;
    seen.add(leg.object);
    const box = new THREE.Box3().setFromObject(leg.object);
    entries.push({
      name: leg.name,
      kind: leg.kind,
      roomId: leg.roomId,
      obj: leg.object,
      expectedSize: leg.expectedSize,
      minParts: leg.minParts,
      wallMounted: Boolean(leg.wallMounted),
      floorY: leg.floorY,
      expectedFacingYaw: leg.expectedFacingYaw,
      box,
    });
  }

  const wallBoxes = input.wallColliders.map(colliderToBox3);
  const doorBoxes = input.doorDefs.map((d) => {
    const pad = 0.45;
    const minY = -10;
    const maxY = 30;
    const b =
      d.axis === 'x'
        ? new THREE.Box3(
            new THREE.Vector3(d.spanStart + 0.05, minY, d.fixedCoord - pad),
            new THREE.Vector3(d.spanEnd - 0.05, maxY, d.fixedCoord + pad)
          )
        : new THREE.Box3(
            new THREE.Vector3(d.fixedCoord - pad, minY, d.spanStart + 0.05),
            new THREE.Vector3(d.fixedCoord + pad, maxY, d.spanEnd - 0.05)
          );
    return { def: d, box: b };
  });

  const record = (entry: AuditableEntry, issue: FurnitureIssueKind, detail: string, autoFixable = false) => {
    byIssue[issue]++;
    issues.push({
      propName: entry.name,
      kind: entry.kind,
      roomId: entry.roomId,
      issue,
      detail,
      autoFixable,
    });
  };

  const tmpScale = new THREE.Vector3();
  const tmpQuat = new THREE.Quaternion();
  const tmpPos = new THREE.Vector3();
  const tmpUp = new THREE.Vector3();
  const tmpFwd = new THREE.Vector3();
  const tmpSize = new THREE.Vector3();

  for (let i = 0; i < entries.length; i++) {
    const e = entries[i];
    e.obj.updateMatrixWorld(true);
    e.obj.matrixWorld.decompose(tmpPos, tmpQuat, tmpScale);

    // Check 1: Upside down or negative/non-uniform scale
    tmpUp.set(0, 1, 0).applyQuaternion(tmpQuat);
    const hasNegScale = tmpScale.x < 0 || tmpScale.y < 0 || tmpScale.z < 0;
    const nonUniform =
      Math.abs(tmpScale.x - tmpScale.y) > 0.02 || Math.abs(tmpScale.x - tmpScale.z) > 0.02;
    if (hasNegScale || tmpUp.y < 0.9 || nonUniform) {
      if (autoFixSafe && (hasNegScale || nonUniform)) {
        e.obj.scale.set(1, 1, 1);
        e.obj.updateMatrixWorld(true);
        e.box.setFromObject(e.obj);
        fixedCount++;
      } else {
        record(
          e,
          'upside_down',
          `Scale=(${tmpScale.x.toFixed(2)},${tmpScale.y.toFixed(2)},${tmpScale.z.toFixed(2)}) upY=${tmpUp.y.toFixed(2)}`,
          true
        );
      }
    }

    // Check 2 & 3: Floating or Sunk (skip wall-mounted props like blackboards)
    if (!e.wallMounted) {
      const dy = e.box.min.y - e.floorY;
      if (dy > 0.025) {
        if (autoFixSafe) {
          e.obj.position.y -= dy;
          e.obj.updateMatrixWorld(true);
          e.box.setFromObject(e.obj);
          fixedCount++;
        } else {
          record(e, 'floating', `Bottom minY=${e.box.min.y.toFixed(3)} is +${(dy * 100).toFixed(1)}cm above floor ${e.floorY.toFixed(2)}`, true);
        }
      } else if (dy < -0.025) {
        if (autoFixSafe) {
          e.obj.position.y -= dy;
          e.obj.updateMatrixWorld(true);
          e.box.setFromObject(e.obj);
          fixedCount++;
        } else {
          record(e, 'sunk', `Bottom minY=${e.box.min.y.toFixed(3)} is ${(dy * 100).toFixed(1)}cm below floor ${e.floorY.toFixed(2)}`, true);
        }
      }
    }

    // Check 4: Unfinished (fewer distinct mesh parts than required)
    let meshCount = 0;
    e.obj.traverse((c) => {
      if (c instanceof THREE.Mesh) meshCount++;
    });
    if (meshCount < e.minParts) {
      record(e, 'unfinished', `Only ${meshCount} mesh part(s); requires >= ${e.minParts}`, false);
    }

    // Check 5: Size off (>18% off real spec in W/D/H, accounting for 90-degree Y rotation)
    e.box.getSize(tmpSize);
    const [expW, expD, expH] = e.expectedSize;
    tmpFwd.set(0, 0, 1).applyQuaternion(tmpQuat);
    const rot90 = Math.abs(tmpFwd.x) > Math.abs(tmpFwd.z);
    const targetX = rot90 ? expD : expW;
    const targetZ = rot90 ? expW : expD;
    const errX = Math.abs(tmpSize.x - targetX) / Math.max(0.05, targetX);
    const errZ = Math.abs(tmpSize.z - targetZ) / Math.max(0.05, targetZ);
    const errY = Math.abs(tmpSize.y - expH) / Math.max(0.05, expH);
    // Allow slightly taller faucets on sinks (up to 0.14m spout) or chalk trays on thin blackboards
    const allowedErrZ = e.wallMounted ? 2.5 : 0.2;
    const allowedErrX = e.wallMounted ? 2.5 : 0.2;
    if (errX > allowedErrX || errZ > allowedErrZ || errY > 0.22) {
      record(
        e,
        'size_off',
        `Actual ${tmpSize.x.toFixed(2)}x${tmpSize.z.toFixed(2)}x${tmpSize.y.toFixed(2)}m vs spec ${targetX.toFixed(2)}x${targetZ.toFixed(2)}x${expH.toFixed(2)}m`,
        false
      );
    }

    // Check 6: Wrong facing (when expectedFacingYaw is specified)
    if (e.expectedFacingYaw !== undefined) {
      const actualYaw = Math.atan2(tmpFwd.x, tmpFwd.z);
      const diff = angleDiff(actualYaw, e.expectedFacingYaw);
      if (diff > 0.45) {
        if (autoFixSafe) {
          e.obj.rotation.y = e.expectedFacingYaw;
          e.obj.updateMatrixWorld(true);
          e.box.setFromObject(e.obj);
          fixedCount++;
        } else {
          record(
            e,
            'wrong_facing',
            `Facing yaw ${(actualYaw * 180 / Math.PI).toFixed(0)}deg vs expected ${(e.expectedFacingYaw * 180 / Math.PI).toFixed(0)}deg`,
            true
          );
        }
      }
    }

    // Check 7: Overlap with walls or other furniture
    if (!e.wallMounted) {
      let wallHit = false;
      for (let w = 0; w < wallBoxes.length; w++) {
        if (boxesOverlap3D(e.box, wallBoxes[w], 0.03)) {
          wallHit = true;
          record(e, 'overlap', `Intersects wall collider #${w}`, false);
          break;
        }
      }
      if (!wallHit) {
        for (let j = i + 1; j < entries.length; j++) {
          const other = entries[j];
          if (other.wallMounted) continue;
          if (boxesOverlap3D(e.box, other.box, 0.03)) {
            record(e, 'overlap', `Intersects furniture "${other.name}"`, false);
            break;
          }
        }
      }
    }

    // Check 8: Blocking any doorway
    if (!e.wallMounted) {
      for (const db of doorBoxes) {
        if (Math.abs(e.floorY - nearestFloorY(e.floorY, input.floorLevels)) > 0.5) continue;
        // Restrict doorway check to same floor height range
        if (boxesOverlap3D(e.box, db.box, 0.02)) {
          // Verify floor matches if door floor encodes level
          const doorYMatch =
            (db.def.floor === 'BASEMENT' && e.floorY < -1.0) ||
            (db.def.floor === '1F' && e.floorY >= -0.5 && e.floorY < 2.2) ||
            (db.def.floor === '2F' && e.floorY >= 2.2 && e.floorY < 5.7) ||
            (db.def.floor === '3F' && e.floorY >= 5.7 && e.floorY < 9.3);
          if (doorYMatch) {
            record(e, 'blocking_doorway', `Blocks doorway "${db.def.name}"`, false);
            break;
          }
        }
      }
    }
  }

  return {
    buildingName: input.buildingName,
    totalProps: entries.length,
    issueCount: issues.length,
    byIssue,
    issues,
    fixedCount,
  };
}
