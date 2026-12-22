import * as THREE from 'three';
import { ColliderBox } from '../config';
import { QualityPreset } from '../main';
import { GAME_CONFIG, TimeOfDayPhase } from '../../config/gameConfig';
import { audioEngine } from '../../systems/audioEngine';
import { NobitaTextureLibrary } from './textures';
import { MaterialLibrary } from '../materials';
import { createCurvedLeafBladeGeometry } from '../builders/geometryUtils';
import { applyAnimeCelShadingToSubtree } from '../shared/animeCelShading';
import { batchStaticSubtree } from '../shared/staticSceneBatcher';

export type NobitaViewPreset =
  | 'ref1'
  | 'ref2'
  | 'ref3'
  | 'ref4'
  | 'ref5'
  | 'ref6'
  | 'ref7';

export interface NobitaPreviewPose {
  id: NobitaViewPreset;
  label: string;
  position: THREE.Vector3;
  lookAt: THREE.Vector3;
  fov: number;
  isInterior: boolean;
  requiresCutaway: boolean;
}

export interface NobitaInteractable {
  id: string;
  prompt: string;
  message: string;
  worldPos: THREE.Vector3;
  radius: number;
  action: 'enterHouse' | 'exitHouse' | 'custom';
  onTrigger?: () => string;
}

// Spacious exterior footprint centered inside the full 15.7m x 14.4m green compound plot
const HOUSE_W = 10.0;
const HOUSE_D = 8.4;
const H_1F = 3.3;
const H_2F = 6.0;

function zp(zPlan: number): number {
  return HOUSE_D - zPlan;
}

function addBoxMesh(
  parent: THREE.Object3D,
  w: number,
  h: number,
  d: number,
  mat: THREE.Material,
  x: number,
  y: number,
  z: number,
  castShadow = true,
  receiveShadow = true
): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = castShadow;
  m.receiveShadow = receiveShadow;
  parent.add(m);
  return m;
}

function createGablePrismGeometry(w: number, h: number, d: number): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-w * 0.5, 0);
  shape.lineTo(w * 0.5, 0);
  shape.lineTo(0, h);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: d, bevelEnabled: false });
  geo.translate(0, 0, -d * 0.5);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Lightweight Outdoor Nobita's House Exterior (REF1 & REF2):
 * - Zero interior geometry/lights loaded in the outdoor world (keeps phone RAM & battery low!).
 * - Full generous green compound plot (~15.7m x 14.4m) with diamond-cutout concrete block walls,
 *   auto-opening navy iron gate, "野比" nameplate, concrete walkway, trees, shrubs, engawa & garden.
 * - Walking up to the front entrance door triggers GTA-style entry into the dedicated interior scene.
 */
export class NobitaHouseSystem {
  public readonly root = new THREE.Group();
  private readonly houseLocalGroup = new THREE.Group();
  private readonly exteriorGroup = new THREE.Group();
  private readonly compoundGroup = new THREE.Group();
  private readonly roofGroup = new THREE.Group();

  private readonly tex: NobitaTextureLibrary;
  private readonly mats: MaterialLibrary | undefined;
  private quality: QualityPreset;
  private nightMode = false;
  private collidersDirty = true;

  private readonly exteriorWindowMats: THREE.MeshStandardMaterial[] = [];
  private readonly lampGlowMats: THREE.MeshStandardMaterial[] = [];

  // Animated front garden iron gate (aligned flush with lane_z_22 road edge)
  private gatePivot: THREE.Group | null = null;
  private gateCurrent = 0;
  private gateTarget = 0;
  private gateColliderIdx = -1;
  private readonly gateLocalCenter = new THREE.Vector3(8.6, 0.7, zp(-3.48));

  private readonly exteriorColliders: Array<{ box: ColliderBox; enabled: boolean }> = [];
  private readonly tmpVec = new THREE.Vector3();
  private readonly invHouseMatrix = new THREE.Matrix4();

  constructor(quality: QualityPreset = 'high', mats?: MaterialLibrary, maxAniso = 4) {
    this.quality = quality;
    this.mats = mats;
    this.tex = new NobitaTextureLibrary(quality, maxAniso);

    // Orient so front facade (zPlan = 0) faces WEST (-X) directly onto lane_z_22,
    // and +X runs North -> South (left-to-right when facing the house from the road, matching REF1/REF2!).
    this.houseLocalGroup.position.set(5.4, 0, -4.4);
    this.houseLocalGroup.rotation.y = -Math.PI / 2;
    this.root.add(this.houseLocalGroup);

    this.houseLocalGroup.add(this.exteriorGroup);
    this.compoundGroup.userData.subLayer = 'walls';
    this.houseLocalGroup.add(this.compoundGroup);
    this.houseLocalGroup.add(this.roofGroup);

    this.buildExteriorAndCompound();
    batchStaticSubtree(this.exteriorGroup);
    batchStaticSubtree(this.compoundGroup, { excludeRoots: [this.gatePivot] });
    batchStaticSubtree(this.roofGroup);
    applyAnimeCelShadingToSubtree(this.root);
    this.applyShadowFlags();
  }

  private addExtCollider(
    minX: number,
    maxX: number,
    minY: number,
    maxY: number,
    zPlanA: number,
    zPlanB: number
  ): number {
    const z1 = zp(zPlanA);
    const z2 = zp(zPlanB);
    this.exteriorColliders.push({
      box: {
        minX: Math.min(minX, maxX),
        maxX: Math.max(minX, maxX),
        minY: Math.min(minY, maxY),
        maxY: Math.max(minY, maxY),
        minZ: Math.min(z1, z2),
        maxZ: Math.max(z1, z2),
      },
      enabled: true,
    });
    return this.exteriorColliders.length - 1;
  }

  private buildExteriorAndCompound(): void {
    const stucco = (w: number, h: number) => this.tex.getMaterial('outdoorStucco', w, h);
    const roofMat = (w: number, h: number) => this.tex.getMaterial('coralRoof', w, h, { doubleSide: true });
    const fasciaMat = this.tex.solid('#d9b6b0', 0.72);
    const ridgeMat = this.tex.solid('#c74d3b', 0.56, 0.14);
    const copperMat = this.tex.solid('#c48978', 0.45, 0.28);
    const doorRedBrown = this.tex.solid('#9e4c36', 0.56);
    const doorWood = this.tex.solid('#cf7848', 0.58);
    const alumMat = this.tex.solid('#8e9aa6', 0.28, 0.68);
    const foundationMat = this.tex.solid('#9fa6ad', 0.9);
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: '#5d86a6',
      roughness: 0.06,
      metalness: 0.16,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      reflectivity: 0.95,
      transparent: true,
      opacity: 0.62,
      emissive: new THREE.Color('#ffdca0'),
      emissiveIntensity: 0.0,
    });
    this.exteriorWindowMats.push(glassMat);

    // --- 1. Solid 1F & 2F Stucco Volumes (clean, watertight, zero interior clipping!) ---
    addBoxMesh(this.exteriorGroup, HOUSE_W + 0.16, 0.32, HOUSE_D + 0.16, foundationMat, HOUSE_W * 0.5, 0.16, zp(HOUSE_D * 0.5), false, true);
    addBoxMesh(this.exteriorGroup, HOUSE_W, H_1F, HOUSE_D, stucco(HOUSE_W, H_1F), HOUSE_W * 0.5, H_1F * 0.5, zp(HOUSE_D * 0.5));
    // Solid collider around main 1F body (prevents ever walking into/through exterior shell)
    this.addExtCollider(-0.08, HOUSE_W + 0.08, 0, H_1F + 0.4, -0.08, HOUSE_D + 0.08);

    // 2F main volume (set back 1.0m behind 1F front hisashi gable, REF1 & REF2!)
    const f2H = H_2F - H_1F;
    const f2MidY = H_1F + f2H * 0.5;
    addBoxMesh(this.exteriorGroup, 7.2, f2H, HOUSE_D - 1.0, stucco(7.2, f2H), 3.6, f2MidY, zp(1.0 + (HOUSE_D - 1.0) * 0.5));
    // 2F right staircase wing
    addBoxMesh(this.exteriorGroup, 2.8, f2H, HOUSE_D - 2.6, stucco(2.8, f2H), 8.6, f2MidY, zp(2.6 + (HOUSE_D - 2.6) * 0.5));

    // --- 2. Lower Right 1F Wing (Toilet / Bath / Wash bump-out, REF2) ---
    const wingW = 1.65;
    const wingD = 4.9;
    const wingH = 2.7;
    addBoxMesh(this.exteriorGroup, wingW, wingH, wingD, stucco(wingD, wingH), HOUSE_W + wingW * 0.5, wingH * 0.5, zp(4.9));
    addBoxMesh(this.exteriorGroup, wingW, 0.28, wingD + 0.08, foundationMat, HOUSE_W + 0.09 + wingW * 0.5, 0.14, zp(4.9), false, true);
    this.addExtCollider(HOUSE_W, HOUSE_W + wingW + 0.06, 0, wingH + 0.3, 2.4, 7.4);
    for (const wz of [3.4, 4.7, 6.0]) {
      addBoxMesh(this.exteriorGroup, 0.08, 1.0, 0.54, alumMat, HOUSE_W + wingW + 0.01, 1.55, zp(wz), false, false);
      addBoxMesh(this.exteriorGroup, 0.09, 0.88, 0.44, glassMat, HOUSE_W + wingW + 0.018, 1.55, zp(wz), false, false);
    }
    const wingRoofL = addBoxMesh(this.roofGroup, 1.32, 0.1, wingD + 0.5, roofMat(wingD + 0.5, 1.32), HOUSE_W + 0.52, wingH + 0.46, zp(4.9));
    wingRoofL.rotation.z = 0.42;
    const wingRoofR = addBoxMesh(this.roofGroup, 1.32, 0.1, wingD + 0.5, roofMat(wingD + 0.5, 1.32), HOUSE_W + 1.42, wingH + 0.46, zp(4.9));
    wingRoofR.rotation.z = -0.42;
    addBoxMesh(this.roofGroup, 0.16, 0.12, wingD + 0.52, ridgeMat, HOUSE_W + 0.97, wingH + 0.76, zp(4.9));
    const wingGable = new THREE.Mesh(createGablePrismGeometry(wingW + 0.08, 0.76, wingD), stucco(wingW, 0.8));
    wingGable.position.set(HOUSE_W + wingW * 0.5, wingH, zp(4.9));
    this.roofGroup.add(wingGable);

    // --- 2B. Rear Annex (x 0..7.4, zPlan 8.4..11.6, lean-to coral roof, matching stucco, east garden door!) ---
    const annexW = 7.4;
    const annexD = 3.2;
    const annexH = 2.65;
    const annexZ0 = HOUSE_D; // 8.4
    const annexZMid = annexZ0 + annexD * 0.5; // 10.0
    addBoxMesh(
      this.exteriorGroup,
      annexW + 0.12,
      0.28,
      annexD - 0.02,
      foundationMat,
      annexW * 0.5,
      0.14,
      zp(annexZMid + 0.075),
      false,
      true
    );
    addBoxMesh(
      this.exteriorGroup,
      annexW,
      annexH,
      annexD,
      stucco(annexW, annexH),
      annexW * 0.5,
      annexH * 0.5,
      zp(annexZMid)
    );
    this.addExtCollider(-0.06, annexW + 0.06, 0, annexH + 0.3, annexZ0 - 0.04, annexZ0 + annexD + 0.06);

    // Lean-to standing-seam coral roof sloping cleanly toward the back garden
    const annexRoofSlopeLen = Math.hypot(annexD + 0.52, 0.55);
    const annexRoof = addBoxMesh(
      this.roofGroup,
      annexW + 0.45,
      0.1,
      annexRoofSlopeLen,
      roofMat(annexW + 0.45, annexRoofSlopeLen),
      annexW * 0.5,
      annexH + 0.28,
      zp(annexZMid + 0.12)
    );
    annexRoof.rotation.x = -0.17;
    addBoxMesh(this.roofGroup, annexW + 0.48, 0.08, 0.06, fasciaMat, annexW * 0.5, annexH + 0.02, zp(annexZ0 + annexD + 0.34));
    // Copper gutter along back edge of rear annex
    addBoxMesh(this.roofGroup, annexW + 0.44, 0.07, 0.07, copperMat, annexW * 0.5, annexH - 0.03, zp(annexZ0 + annexD + 0.37));

    // Frosted rear windows on Rear Annex back wall (Toilet / Washroom / Bathroom)
    for (const [wx, ww] of [
      [0.75, 0.6],
      [2.65, 0.92],
      [5.7, 1.25],
    ] as Array<[number, number]>) {
      addBoxMesh(this.exteriorGroup, ww + 0.08, 0.88, 0.08, alumMat, wx, 1.62, zp(annexZ0 + annexD + 0.02), false, false);
      addBoxMesh(this.exteriorGroup, ww, 0.78, 0.09, glassMat, wx, 1.62, zp(annexZ0 + annexD + 0.025), false, false);
    }

    // Back door to garden at east end of Rear Annex corridor (x = 7.4, zPlan = 8.92)
    const backDoorZ = zp(annexZ0 + 0.55);
    addBoxMesh(this.exteriorGroup, 0.1, 2.18, 1.12, doorRedBrown, annexW + 0.02, 1.14, backDoorZ);
    addBoxMesh(this.exteriorGroup, 0.07, 2.02, 0.96, doorWood, annexW + 0.04, 1.06, backDoorZ);
    addBoxMesh(this.exteriorGroup, 0.05, 0.46, 0.42, glassMat, annexW + 0.06, 1.52, backDoorZ, false, false);
    addBoxMesh(this.exteriorGroup, 0.08, 0.14, 0.05, this.tex.solid('#d4b158', 0.28, 0.78), annexW + 0.08, 1.0, backDoorZ - 0.34, false, false);
    // Concrete garden step & small rain awning over back door
    addBoxMesh(this.exteriorGroup, 0.62, 0.18, 1.24, foundationMat, annexW + 0.34, 0.09, backDoorZ, false, true);
    const backAwning = addBoxMesh(this.exteriorGroup, 0.62, 0.07, 1.32, roofMat(1.32, 0.62), annexW + 0.32, 2.28, backDoorZ);
    backAwning.rotation.z = -0.22;

    // --- 3. Front Entrance Door Assembly (REF1 & REF2 — GTA Enter Trigger!) ---
    const doorX = 8.6;
    const doorZ = zp(-0.04);
    addBoxMesh(this.exteriorGroup, 1.62, 2.48, 0.12, doorRedBrown, doorX + 0.15, 1.24, doorZ);
    // Orange-brown wooden entrance door (0.95 x 2.05m) with square glass pane & handle
    addBoxMesh(this.exteriorGroup, 0.94, 2.02, 0.08, doorWood, doorX - 0.12, 1.02, doorZ + 0.05);
    addBoxMesh(this.exteriorGroup, 0.44, 0.46, 0.04, glassMat, doorX - 0.12, 1.48, doorZ + 0.08, false, false);
    addBoxMesh(this.exteriorGroup, 0.48, 0.04, 0.05, doorRedBrown, doorX - 0.12, 1.72, doorZ + 0.08, false, false);
    addBoxMesh(this.exteriorGroup, 0.48, 0.04, 0.05, doorRedBrown, doorX - 0.12, 1.24, doorZ + 0.08, false, false);
    addBoxMesh(this.exteriorGroup, 0.05, 0.16, 0.08, this.tex.solid('#d4b158', 0.28, 0.78), doorX + 0.24, 0.98, doorZ + 0.09, false, false);
    // Transom glass above door
    addBoxMesh(this.exteriorGroup, 1.48, 0.28, 0.05, glassMat, doorX + 0.15, 2.24, doorZ + 0.06, false, false);
    // Frosted blue-slat sidelight (0.42 x 2.0m) on right of door
    addBoxMesh(
      this.exteriorGroup,
      0.42,
      1.98,
      0.06,
      this.tex.solid('#84b5d6', 0.28, 0.06, { transparent: true, opacity: 0.85 }),
      doorX + 0.64,
      1.02,
      doorZ + 0.05,
      false,
      false
    );
    for (let sy = 0.26; sy < 1.96; sy += 0.2) {
      addBoxMesh(this.exteriorGroup, 0.42, 0.025, 0.075, doorRedBrown, doorX + 0.64, sy, doorZ + 0.06, false, false);
    }
    // Coral-red entrance awning
    const awning = addBoxMesh(this.exteriorGroup, 1.88, 0.1, 0.7, roofMat(1.88, 0.7), doorX + 0.15, 2.58, zp(-0.34));
    awning.rotation.x = 0.22;
    addBoxMesh(this.exteriorGroup, 1.92, 0.08, 0.05, fasciaMat, doorX + 0.15, 2.5, zp(-0.68));
    // Warm framed Japanese porch lantern beside genkan door
    const porchLamp = this.tex.solid('#fff3d4', 0.3, 0, { emissive: '#ffdf96', emissiveIntensity: 0.45 });
    this.lampGlowMats.push(porchLamp);
    const bronzeMat = this.tex.solid('#3b3733', 0.45, 0.48);
    addBoxMesh(this.exteriorGroup, 0.18, 0.04, 0.16, bronzeMat, doorX - 0.76, 2.08, zp(-0.08), false, false);
    addBoxMesh(this.exteriorGroup, 0.18, 0.03, 0.16, bronzeMat, doorX - 0.76, 1.84, zp(-0.08), false, false);
    addBoxMesh(this.exteriorGroup, 0.13, 0.20, 0.11, porchLamp, doorX - 0.76, 1.96, zp(-0.08), false, false);

    // Classic Nobi house front rain downspout & wooden futon/laundry rail under 2F Nobita window!
    const gutterIron = this.tex.solid('#5d656d', 0.48, 0.38);
    const spoutMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, H_1F - 0.1, 7), gutterIron);
    spoutMesh.position.set(0.18, (H_1F - 0.1) * 0.5, zp(-0.08));
    this.exteriorGroup.add(spoutMesh);
    for (const cy of [0.7, 1.65, 2.55]) {
      addBoxMesh(this.exteriorGroup, 0.10, 0.035, 0.10, bronzeMat, 0.18, cy, zp(-0.05), false, false);
    }
    // Authentic Nobi house 2F wooden window sill trim (no protruding balcony or railing)
    addBoxMesh(this.exteriorGroup, 1.96, 0.055, 0.14, fasciaMat, 4.9, H_1F + 0.89, zp(0.92), false, false);

    // --- 4. Realistic Recessed Dual-Track Sliding Exterior Windows + Awnings + Louvre Shutters ---
    // 1F front wide sliding window (Seating Room, 1.9x1.2m)
    this.addExteriorWindow(this.exteriorGroup, 5.2, 1.75, zp(-0.04), 1.9, 1.2, glassMat, alumMat, roofMat(2.1, 0.48), true, 'left', '#d8c9a8');
    // 2F Nobita front aluminum 2x2 sliding window (1.8x1.15m) + green curtains visible inside + shutter on left
    this.addExteriorWindow(this.exteriorGroup, 4.9, H_1F + 1.5, zp(0.96), 1.8, 1.15, glassMat, alumMat, roofMat(2.0, 0.46), true, 'left', '#66a469');
    // 2F right side window (REF2)
    addBoxMesh(this.exteriorGroup, 0.12, 1.0, 1.12, alumMat, 7.22, H_1F + 1.5, zp(1.85), false, false);
    addBoxMesh(this.exteriorGroup, 0.04, 0.88, 0.98, this.tex.solid('#3a4854', 0.85), 7.21, H_1F + 1.5, zp(1.85), false, false);
    addBoxMesh(this.exteriorGroup, 0.04, 0.88, 0.5, glassMat, 7.25, H_1F + 1.5, zp(1.62), false, false);
    addBoxMesh(this.exteriorGroup, 0.04, 0.88, 0.5, glassMat, 7.28, H_1F + 1.5, zp(2.08), false, false);
    // 2F stair wing right window (REF2)
    addBoxMesh(this.exteriorGroup, 0.12, 0.9, 0.72, alumMat, HOUSE_W + 0.02, H_1F + 1.48, zp(5.6), false, false);
    addBoxMesh(this.exteriorGroup, 0.04, 0.78, 0.58, this.tex.solid('#3a4854', 0.85), HOUSE_W + 0.01, H_1F + 1.48, zp(5.6), false, false);
    addBoxMesh(this.exteriorGroup, 0.04, 0.78, 0.58, glassMat, HOUSE_W + 0.05, H_1F + 1.48, zp(5.6), false, false);
    // 1F left wide engawa sliding glass patio doors
    addBoxMesh(this.exteriorGroup, 0.12, 1.92, 2.32, alumMat, -0.02, 1.26, zp(2.2), false, false);
    addBoxMesh(this.exteriorGroup, 0.04, 1.8, 2.16, this.tex.solid('#4b5d4e', 0.85), -0.01, 1.26, zp(2.2), false, false);
    addBoxMesh(this.exteriorGroup, 0.04, 1.78, 1.1, glassMat, -0.05, 1.26, zp(1.68), false, false);
    addBoxMesh(this.exteriorGroup, 0.04, 1.78, 1.1, glassMat, -0.08, 1.26, zp(2.72), false, false);
    addBoxMesh(this.exteriorGroup, 0.06, 1.8, 0.05, alumMat, -0.06, 1.26, zp(2.2), false, false);

    // --- 5. Coral-Red Standing-Seam Roofs, Fascia, Attic Vents, TV Antenna & Copper Gutters ---
    const r2W = 7.9;
    const r2D = HOUSE_D - 0.4;
    const r2Peak = 1.7;
    const r2SlopeLen = Math.hypot(r2W * 0.5 + 0.35, r2Peak);
    const r2SlopeAng = Math.atan2(r2Peak, r2W * 0.5);

    const gable2F = new THREE.Mesh(createGablePrismGeometry(7.22, r2Peak, HOUSE_D - 1.0), stucco(7.2, 1.7));
    gable2F.position.set(3.6, H_2F, zp(1.0 + (HOUSE_D - 1.0) * 0.5));
    gable2F.castShadow = true;
    gable2F.receiveShadow = true;
    this.roofGroup.add(gable2F);
    addBoxMesh(this.roofGroup, 0.68, 0.24, 0.08, this.tex.getMaterial('louverWood', 0.68, 0.24), 3.6, H_2F + 0.98, zp(0.96));

    const roof2L = addBoxMesh(this.roofGroup, r2SlopeLen, 0.11, r2D, roofMat(r2D, r2SlopeLen), 3.6 - r2W * 0.25 - 0.12, H_2F + r2Peak * 0.5 + 0.06, zp(4.6));
    roof2L.rotation.z = r2SlopeAng;
    const roof2R = addBoxMesh(this.roofGroup, r2SlopeLen, 0.11, r2D, roofMat(r2D, r2SlopeLen), 3.6 + r2W * 0.25 + 0.12, H_2F + r2Peak * 0.5 + 0.06, zp(4.6));
    roof2R.rotation.z = -r2SlopeAng;
    addBoxMesh(this.roofGroup, 0.22, 0.14, r2D + 0.06, ridgeMat, 3.6, H_2F + r2Peak + 0.12, zp(4.6));
    const fascia2L = addBoxMesh(this.roofGroup, r2SlopeLen, 0.16, 0.06, fasciaMat, 3.6 - r2W * 0.25 - 0.12, H_2F + r2Peak * 0.5, zp(0.6));
    fascia2L.rotation.z = r2SlopeAng;
    const fascia2R = addBoxMesh(this.roofGroup, r2SlopeLen, 0.16, 0.06, fasciaMat, 3.6 + r2W * 0.25 + 0.12, H_2F + r2Peak * 0.5, zp(0.6));
    fascia2R.rotation.z = -r2SlopeAng;

    // 2F Secondary East Wing Roof
    const r2East = addBoxMesh(this.roofGroup, 3.6, 0.11, 6.2, roofMat(6.2, 3.6), 8.65, H_2F + 0.62, zp(5.5));
    r2East.rotation.z = -0.26;
    addBoxMesh(this.roofGroup, 0.18, 0.12, 6.24, ridgeMat, 7.05, H_2F + 1.06, zp(5.5));

    // 1F Front-Gable Hisashi Roof (REF1 & REF2)
    const hGableW = 7.3;
    const hPeak = 1.18;
    const hSlopeLen = Math.hypot(hGableW * 0.5 + 0.35, hPeak);
    const hSlopeAng = Math.atan2(hPeak, hGableW * 0.5);
    const hisashiGable = new THREE.Mesh(createGablePrismGeometry(hGableW - 0.1, hPeak, 1.55), stucco(hGableW, 1.15));
    hisashiGable.position.set(4.9, H_1F - 0.08, zp(0.75));
    this.roofGroup.add(hisashiGable);
    addBoxMesh(this.roofGroup, 0.58, 0.2, 0.08, this.tex.getMaterial('louverWood', 0.58, 0.2), 4.9, H_1F + 0.56, zp(-0.04));

    const hisashiL = addBoxMesh(this.roofGroup, hSlopeLen, 0.1, 2.35, roofMat(2.35, hSlopeLen), 4.9 - hGableW * 0.25 - 0.1, H_1F + hPeak * 0.5, zp(0.65));
    hisashiL.rotation.z = hSlopeAng;
    const hisashiR = addBoxMesh(this.roofGroup, hSlopeLen, 0.1, 2.35, roofMat(2.35, hSlopeLen), 4.9 + hGableW * 0.25 + 0.1, H_1F + hPeak * 0.5, zp(0.65));
    hisashiR.rotation.z = -hSlopeAng;
    addBoxMesh(this.roofGroup, 0.2, 0.12, 2.4, ridgeMat, 4.9, H_1F + hPeak + 0.05, zp(0.65));
    const frontEaveL = addBoxMesh(this.roofGroup, 2.2, 0.09, 1.5, roofMat(2.2, 1.5), 0.75, H_1F + 0.04, zp(0.55));
    frontEaveL.rotation.x = 0.26;
    const frontEaveR = addBoxMesh(this.roofGroup, 2.95, 0.10, 2.35, roofMat(2.95, 2.35), 8.68, H_1F + 0.06, zp(1.55));
    frontEaveR.rotation.z = -0.24;
    addBoxMesh(this.roofGroup, 0.16, 0.12, 2.38, ridgeMat, 7.26, H_1F + 0.42, zp(1.55));
    addBoxMesh(this.roofGroup, 0.06, 0.14, 2.36, fasciaMat, 10.10, H_1F - 0.28, zp(1.55));

    // Rooftop TV Antenna (REF1)
    const antMat = this.tex.solid('#55606e', 0.35, 0.72);
    addBoxMesh(this.roofGroup, 0.04, 1.55, 0.04, antMat, 2.6, H_2F + r2Peak + 0.72, zp(2.6), false, false);
    addBoxMesh(this.roofGroup, 0.03, 0.03, 1.35, antMat, 2.6, H_2F + r2Peak + 1.35, zp(2.6), false, false);
    for (let ai = -2; ai <= 2; ai++) {
      addBoxMesh(this.roofGroup, 0.88 - Math.abs(ai) * 0.1, 0.02, 0.02, antMat, 2.6, H_2F + r2Peak + 1.35, zp(2.6 + ai * 0.28), false, false);
    }

    // Pink-Copper Gutters & Downspouts (REF2)
    addBoxMesh(this.roofGroup, 0.08, 0.08, r2D, copperMat, -0.35, H_2F - 0.02, zp(4.6));
    addBoxMesh(this.roofGroup, 0.08, 0.08, r2D, copperMat, 7.55, H_2F - 0.02, zp(4.6));
    for (const [dx, dz, dh] of [
      [7.26, 1.05, 6.0],
      [10.05, 2.75, 6.0],
      [-0.04, 0.08, 3.25],
      [11.7, 2.45, 2.75],
    ] as Array<[number, number, number]>) {
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, dh, 8), copperMat);
      pipe.position.set(dx, dh * 0.5, zp(dz));
      this.exteriorGroup.add(pipe);
    }

    // --- 6. Wooden Engawa Veranda on Left ---
    addBoxMesh(this.exteriorGroup, 1.15, 0.08, 3.6, this.tex.getMaterial('woodFloor', 3.6, 1.15), -0.58, 0.26, zp(2.2));
    for (const ez of [0.6, 2.2, 3.8]) {
      addBoxMesh(this.exteriorGroup, 0.09, 0.24, 0.09, this.tex.solid('#7c5534', 0.72), -1.04, 0.12, zp(ez));
    }
    addBoxMesh(this.exteriorGroup, 0.5, 0.14, 1.2, this.tex.solid('#b4bcc4', 0.88), -1.28, 0.07, zp(2.2), false, true);

    // --- 7. Full Compound Wall FLUSH TO ALL FOUR NARROWED LANES (zero green strip & zero road overlap!) ---
    // Exact world transform from layout placement (30.5, 0, -0.4) + houseLocalGroup (5.4, 0, -4.4, rotY=-pi/2):
    // worldX = 27.5 + zPlan, worldZ = -4.8 + localX
    // road_lane_z_22 east curb = 23.90 => cFrontZ = -3.48 (wall center 24.02, outer face 23.91)
    // road_lane_z_44 west curb = 42.10 => cBackZ  = 14.48 (wall center 41.98, outer face 42.09)
    // road_main_x   south curb = -8.30 => cMinX   = -3.38 (wall center -8.18, outer face -8.29)
    // road_mid_x    north curb =  8.10 => cMaxX   = 12.78 (wall center  7.98, outer face  8.09)
    const cMinX = -3.68;
    const cMaxX = 13.14;
    const cFrontZ = -3.76;
    const cBackZ = 14.74;
    const wallH = 1.58;
    const wallT = 0.24;
    const blockCapMat = this.tex.solid('#c8bba4', 0.96);
    const blockTrimMat = this.tex.solid('#d7cab3', 0.96);
    const curbConcreteMat = this.tex.solid('#c6c0b6', 0.96);

    const addCompoundWallSeg = (x1: number, zPlan1: number, x2: number, zPlan2: number) => {
      const len = Math.hypot(x2 - x1, zPlan2 - zPlan1);
      if (len < 0.05) return;
      const mx = (x1 + x2) * 0.5;
      const mz = (zPlan1 + zPlan2) * 0.5;
      const wallMat = this.tex.getMaterial('concreteBlockDiamond', len, wallH);
      const isAlongX = Math.abs(x2 - x1) >= Math.abs(zPlan2 - zPlan1);
      const bw = isAlongX ? len : wallT;
      const bd = isAlongX ? wallT : len;
      addBoxMesh(this.compoundGroup, bw, wallH, bd, wallMat, mx, wallH * 0.5, zp(mz));
      // Subtle warm shadow reveal + beveled top coping border
      addBoxMesh(this.compoundGroup, bw + 0.02, 0.025, bd + 0.02, blockTrimMat, mx, wallH - 0.008, zp(mz));
      addBoxMesh(this.compoundGroup, bw + 0.065, 0.068, bd + 0.065, blockCapMat, mx, wallH + 0.034, zp(mz));
      this.addExtCollider(mx - bw * 0.5, mx + bw * 0.5, 0, wallH + 0.15, mz - bd * 0.5, mz + bd * 0.5);
    };

    // Concrete drainage gutter / curb aprons outside all 4 walls (split around gate & non-overlapping at corners -> zero Z-fighting!)
    const fApronLW = 7.66 - (cMinX - 0.43);
    addBoxMesh(this.exteriorGroup, fApronLW, 0.036, 0.42, curbConcreteMat, (cMinX - 0.43 + 7.66) * 0.5, 0.018, zp(cFrontZ - 0.22), false, true);
    const fApronRW = (cMaxX + 0.43) - 9.54;
    addBoxMesh(this.exteriorGroup, fApronRW, 0.036, 0.42, curbConcreteMat, (9.54 + cMaxX + 0.43) * 0.5, 0.018, zp(cFrontZ - 0.22), false, true);
    addBoxMesh(this.exteriorGroup, cMaxX - cMinX + 0.86, 0.036, 0.42, curbConcreteMat, (cMinX + cMaxX) * 0.5, 0.018, zp(cBackZ + 0.22), false, true);
    addBoxMesh(this.exteriorGroup, 0.42, 0.036, cBackZ - cFrontZ - 0.02, curbConcreteMat, cMinX - 0.22, 0.018, zp((cFrontZ + cBackZ) * 0.5), false, true);
    addBoxMesh(this.exteriorGroup, 0.42, 0.036, cBackZ - cFrontZ - 0.02, curbConcreteMat, cMaxX + 0.22, 0.018, zp((cFrontZ + cBackZ) * 0.5), false, true);

    // Generous 1.45m front gate opening aligned with front door (x 7.88..9.33)
    addCompoundWallSeg(cMinX, cFrontZ, 7.88, cFrontZ);
    addCompoundWallSeg(9.33, cFrontZ, cMaxX, cFrontZ);
    addCompoundWallSeg(cMinX, cFrontZ, cMinX, cBackZ);
    addCompoundWallSeg(cMaxX, cFrontZ, cMaxX, cBackZ);
    addCompoundWallSeg(cMinX, cBackZ, cMaxX, cBackZ);

    // Realistic potted plants (chhote gamle) placed strictly OUTSIDE Nobita's walls (ZERO wall clipping!)
    const potMats = [
      this.tex.solid('#ba6844', 0.95),
      this.tex.solid('#d1c2ab', 0.95),
      this.tex.solid('#7c8e7a', 0.95),
    ];
    const potSoilMat = this.tex.solid('#4b3828', 0.97);
    const potLeafA = new THREE.MeshStandardMaterial({ color: '#3f7339', roughness: 0.94, metalness: 0, side: THREE.DoubleSide });
    const potLeafB = new THREE.MeshStandardMaterial({ color: '#5f9a4b', roughness: 0.94, metalness: 0, side: THREE.DoubleSide });
    const weedMatA = new THREE.MeshStandardMaterial({ color: '#537e40', roughness: 0.96, metalness: 0, side: THREE.DoubleSide });
    const weedMatB = new THREE.MeshStandardMaterial({ color: '#6b9450', roughness: 0.96, metalness: 0, side: THREE.DoubleSide });
    const bloomMat = new THREE.MeshStandardMaterial({ color: '#ec9ab1', roughness: 0.88, metalness: 0, side: THREE.DoubleSide });
    const saucerGeo = new THREE.CylinderGeometry(0.11, 0.095, 0.022, 10);
    const potGeo = new THREE.CylinderGeometry(0.122, 0.084, 0.215, 10);
    const potLipGeo = new THREE.CylinderGeometry(0.136, 0.126, 0.04, 10);
    const soilGeo = new THREE.CylinderGeometry(0.11, 0.116, 0.022, 8);
    const leafBladeGeo = createCurvedLeafBladeGeometry(0.21, 0.066, 0.095);
    const leafInnerGeo = createCurvedLeafBladeGeometry(0.145, 0.052, 0.12);
    const petalGeo = createCurvedLeafBladeGeometry(0.045, 0.032, 0.012);
    const weedBladeGeo = createCurvedLeafBladeGeometry(0.12, 0.028, 0.075);

    const addWallBasePot = (px: number, pzPlan: number, variant: number, withBloom: boolean) => {
      const pMat = potMats[variant % potMats.length];
      const worldZ = zp(pzPlan);
      const saucer = new THREE.Mesh(saucerGeo, pMat);
      saucer.position.set(px, 0.011, worldZ);
      this.compoundGroup.add(saucer);

      const pot = new THREE.Mesh(potGeo, pMat);
      pot.position.set(px, 0.125, worldZ);
      pot.castShadow = true;
      pot.receiveShadow = true;
      this.compoundGroup.add(pot);

      const lip = new THREE.Mesh(potLipGeo, pMat);
      lip.position.set(px, 0.218, worldZ);
      this.compoundGroup.add(lip);

      const soil = new THREE.Mesh(soilGeo, potSoilMat);
      soil.position.set(px, 0.236, worldZ);
      this.compoundGroup.add(soil);

      // 9 arched individual botanical leaf blades fanning cleanly out of the soil
      for (let li = 0; li < 9; li++) {
        const isInner = li >= 6;
        const leaf = new THREE.Mesh(isInner ? leafInnerGeo : leafBladeGeo, li % 2 === 0 ? potLeafA : potLeafB);
        leaf.position.set(px, 0.242, worldZ);
        leaf.rotation.set(isInner ? -0.36 : -0.14, (li / 9) * Math.PI * 2 + variant * 0.7, 0);
        leaf.castShadow = true;
        this.compoundGroup.add(leaf);
      }

      if (withBloom) {
        for (let p = 0; p < 4; p++) {
          const pet = new THREE.Mesh(petalGeo, bloomMat);
          pet.position.set(px + 0.02, 0.405, worldZ - 0.015);
          pet.rotation.set(0.22, p * (Math.PI * 0.5) + variant, 0);
          this.compoundGroup.add(pet);
        }
      }
    };

    const addWallBaseWeed = (wx: number, wzPlan: number, idx: number) => {
      const wz = zp(wzPlan);
      for (let b = 0; b < 3; b++) {
        const blade = new THREE.Mesh(weedBladeGeo, (idx + b) % 2 === 0 ? weedMatA : weedMatB);
        blade.position.set(wx + (b - 1) * 0.04, 0.008, wz);
        blade.rotation.set(-0.22, idx * 1.1 + b * 2.05, 0);
        this.compoundGroup.add(blade);
      }
    };

    // Strict 0.37m outward offset from wall centerline (wall half 0.12 + pot radius 0.136 + 11.4cm clear gap!)
    for (const [idx, px] of [-2.2, 0.5, 3.4, 6.2, 10.8].entries()) {
      addWallBasePot(px, cFrontZ - 0.37, idx, idx % 2 === 0);
    }
    for (let x = cMinX + 0.8; x <= cMaxX - 0.8; x += 1.45) {
      if (x > 7.4 && x < 9.8) continue;
      addWallBaseWeed(x, cFrontZ - 0.21, Math.round(x * 3));
    }
    for (const [idx, pz] of [-1.4, 2.2, 6.0, 9.8, 13.0].entries()) {
      addWallBasePot(cMinX - 0.37, pz, idx + 1, idx % 2 === 1);
      addWallBasePot(cMaxX + 0.37, pz + 0.5, idx + 2, idx % 2 === 0);
    }
    for (let pz = cFrontZ + 1.1; pz <= cBackZ - 1.1; pz += 1.75) {
      addWallBaseWeed(cMinX - 0.21, pz, Math.round(pz * 2));
      addWallBaseWeed(cMaxX + 0.21, pz + 0.35, Math.round(pz * 2 + 5));
    }

    // Gatepost Nameplate ("野比") & Steel Mail Slot right of gate
    addBoxMesh(this.compoundGroup, 0.25, 0.14, 0.03, this.tex.getMaterial('nameplate', 0.25, 0.14), 9.75, 1.24, zp(cFrontZ - 0.13), false, false);
    addBoxMesh(this.compoundGroup, 0.36, 0.075, 0.05, this.tex.solid('#5d6875', 0.4, 0.55), 9.75, 1.04, zp(cFrontZ - 0.13), false, false);
    addBoxMesh(this.compoundGroup, 0.3, 0.025, 0.06, this.tex.solid('#262b33', 0.5), 9.75, 1.04, zp(cFrontZ - 0.14), false, false);

    // Animated Swing Navy Iron Gate (1.35m wide, scaled to match taller 1.58m wall)
    const gatePivot = new THREE.Group();
    gatePivot.position.set(7.92, 0.04, zp(cFrontZ));
    this.compoundGroup.add(gatePivot);
    this.gatePivot = gatePivot;
    const navyIron = this.tex.solid('#2e4d6b', 0.42, 0.6);
    addBoxMesh(gatePivot, 1.36, 0.05, 0.05, navyIron, 0.68, 1.38, 0);
    addBoxMesh(gatePivot, 1.36, 0.05, 0.05, navyIron, 0.68, 0.08, 0);
    addBoxMesh(gatePivot, 0.05, 1.38, 0.05, navyIron, 0.025, 0.72, 0);
    addBoxMesh(gatePivot, 0.05, 1.38, 0.05, navyIron, 1.34, 0.72, 0);
    for (let gx = 0.16; gx < 1.28; gx += 0.12) {
      addBoxMesh(gatePivot, 0.024, 1.28, 0.024, navyIron, gx, 0.73, 0, false, false);
    }
    this.gateColliderIdx = this.addExtCollider(7.88, 9.33, 0, 1.55, cFrontZ - 0.16, cFrontZ + 0.16);

    // Rich Organic Textured Summer Grass Lawn + Crisp Japanese Granite Flagstones + Lush 3D Grass Tufts!
    const yardGrassMat = this.mats ? this.mats.grassGround('#63a446') : this.tex.solid('#63a446', 0.95);
    const mulchSoilMat = this.mats ? this.mats.dirtGround('#5a422f', false) : this.tex.solid('#543d2c', 0.96);
    const granitePaverMat = this.mats
      ? this.mats.boundaryMasonry('ashlar_stone', '#d6d1c6')
      : this.tex.solid('#d4cfc4', 0.92);
    const graniteEdgeMat = this.tex.solid('#b3ada0', 0.95);
    const woodBorderMat = this.tex.solid('#6e4e34', 0.88);

    // Textured lush green compound grass base across the Nobi garden (strictly below walkways/aprons -> zero coplanar overlap!)
    addBoxMesh(
      this.exteriorGroup,
      cMaxX - cMinX - 0.24,
      0.024,
      cBackZ - cFrontZ - 0.24,
      yardGrassMat,
      (cMinX + cMaxX) * 0.5,
      0.012,
      zp((cFrontZ + cBackZ) * 0.5),
      false,
      true
    );

    // Neat wooden-edged flowerbed planters along front seating-room base & west garden edge (mulch soil stays tidy!)
    const addFlowerBed = (bx: number, bzPlan: number, bw: number, bd: number) => {
      addBoxMesh(this.exteriorGroup, bw, 0.07, bd, mulchSoilMat, bx, 0.044, zp(bzPlan), false, true);
      addBoxMesh(this.exteriorGroup, bw + 0.08, 0.11, 0.06, woodBorderMat, bx, 0.058, zp(bzPlan - bd * 0.5), false, true);
      addBoxMesh(this.exteriorGroup, bw + 0.08, 0.11, 0.06, woodBorderMat, bx, 0.058, zp(bzPlan + bd * 0.5), false, true);
      addBoxMesh(this.exteriorGroup, 0.06, 0.11, bd, woodBorderMat, bx - bw * 0.5, 0.058, zp(bzPlan), false, true);
      addBoxMesh(this.exteriorGroup, 0.06, 0.11, bd, woodBorderMat, bx + bw * 0.5, 0.058, zp(bzPlan), false, true);
    };
    addFlowerBed(3.6, -0.42, 4.8, 0.58);

    // Seamless non-overlapping entrance walkway from street curb through gate straight to stone doorstep!
    addBoxMesh(this.exteriorGroup, 1.88, 0.048, 3.92, graniteEdgeMat, 8.6, 0.024, zp(-2.03), false, true);
    addBoxMesh(this.exteriorGroup, 1.72, 0.068, 3.86, curbConcreteMat, 8.6, 0.034, zp(-2.02), false, true);
    // Solid granite entrance doorstep bridging walkway to the front house sill
    addBoxMesh(this.exteriorGroup, 1.78, 0.16, 0.44, granitePaverMat, 8.6, 0.08, zp(-0.30), false, true);
    for (const jz of [-3.35, -2.55, -1.75, -0.95]) {
      addBoxMesh(this.exteriorGroup, 1.66, 0.008, 0.024, this.tex.solid('#8e887d', 0.96), 8.6, 0.071, zp(jz), false, false);
    }

    // Crisp flat-sawn pale Japanese granite garden flagstones (clean rectangular tobi-ishi pavers flush in grass!)
    const paverSteps: Array<[number, number, number, number, number]> = [
      [7.18, -1.15, 0.62, 0.42, 0.0],
      [6.32, -1.24, 0.58, 0.40, 0.04],
      [5.44, -1.28, 0.64, 0.42, -0.03],
      [4.56, -1.30, 0.56, 0.40, 0.02],
      [3.68, -1.26, 0.62, 0.42, -0.02],
      [2.80, -1.18, 0.58, 0.40, 0.05],
      [1.92, -1.04, 0.60, 0.42, 0.08],
      [1.04, -0.82, 0.58, 0.40, 0.14],
      [0.18, -0.48, 0.56, 0.42, 0.25],
      [-0.66, -0.02, 0.44, 0.58, 0.12],
      [-0.96, 0.78, 0.42, 0.60, -0.02],
      [-0.98, 1.62, 0.44, 0.62, 0.02],
      [-0.98, 2.48, 0.42, 0.58, -0.03],
      [-0.96, 3.30, 0.44, 0.56, 0.01],
    ];
    for (const [sx, szP, pw, pd, rot] of paverSteps) {
      const base = addBoxMesh(this.exteriorGroup, pw + 0.05, 0.024, pd + 0.05, graniteEdgeMat, sx, 0.022, zp(szP), false, true);
      base.rotation.y = rot;
      const top = addBoxMesh(this.exteriorGroup, pw, 0.026, pd, granitePaverMat, sx, 0.032, zp(szP), false, true);
      top.rotation.y = rot;
    }

    // Lush 3D garden grass blade tufts & tiny white/yellow lawn clover flowers across the yard!
    const lawnBladeGeo = createCurvedLeafBladeGeometry(0.15, 0.032, 0.082);
    const lawnGrassMats = [
      new THREE.MeshStandardMaterial({ color: '#4c8e3a', roughness: 0.92, metalness: 0, side: THREE.DoubleSide }),
      new THREE.MeshStandardMaterial({ color: '#69ad48', roughness: 0.90, metalness: 0, side: THREE.DoubleSide }),
      new THREE.MeshStandardMaterial({ color: '#7fc157', roughness: 0.90, metalness: 0, side: THREE.DoubleSide }),
    ];
    const cloverWhiteMat = new THREE.MeshStandardMaterial({ color: '#fffdf2', roughness: 0.82, metalness: 0 });
    const cloverYellowMat = new THREE.MeshStandardMaterial({ color: '#f8d84c', roughness: 0.82, metalness: 0 });
    const cloverGeo = new THREE.CircleGeometry(0.034, 6);
    cloverGeo.rotateX(-Math.PI * 0.5);
    const tuftSpots: Array<[number, number]> = [
      [-2.1, -2.5], [-1.2, -2.7], [0.2, -2.6], [1.6, -2.8], [3.1, -2.7], [4.7, -2.6], [6.2, -2.7], [10.4, -2.4], [11.6, -1.8],
      [-2.0, -1.4], [-0.4, -1.8], [1.4, -1.9], [3.4, -2.0], [5.4, -2.0], [6.9, -2.1], [10.6, -0.6], [11.8, 0.4],
      [-2.2, 0.2], [-2.1, 1.5], [-2.2, 3.1], [-2.0, 4.6], [-1.8, 6.2], [-2.3, 8.2], [-1.5, 10.2],
      [0.6, -0.1], [2.4, -0.5], [4.2, -0.6], [6.0, -0.6], [11.2, 2.2], [11.6, 4.8], [11.0, 7.6],
      [2.2, 11.4], [4.8, 11.8], [7.5, 11.5], [9.8, 11.2],
    ];
    for (let ti = 0; ti < tuftSpots.length; ti++) {
      const [tx, tzP] = tuftSpots[ti];
      const tz = zp(tzP);
      for (let b = 0; b < 5; b++) {
        const blade = new THREE.Mesh(lawnBladeGeo, lawnGrassMats[(ti + b) % lawnGrassMats.length]);
        const ang = (b / 5) * Math.PI * 2 + ti * 0.7;
        blade.position.set(tx + Math.cos(ang) * 0.045, 0.025, tz + Math.sin(ang) * 0.045);
        blade.rotation.set(-0.24 - (b % 2) * 0.14, ang, 0);
        const sc = 0.78 + ((ti * 7 + b * 3) % 5) * 0.12;
        blade.scale.set(sc, sc, sc);
        this.exteriorGroup.add(blade);
      }
      if (ti % 3 === 0) {
        const fl = new THREE.Mesh(cloverGeo, ti % 6 === 0 ? cloverYellowMat : cloverWhiteMat);
        fl.position.set(tx + 0.08, 0.062, tz - 0.06);
        this.exteriorGroup.add(fl);
      }
    }

    // Classic Japanese outdoor garden water tap & stone basin beside the front-west corner of the house!
    const tapPost = addBoxMesh(this.exteriorGroup, 0.12, 0.72, 0.12, curbConcreteMat, -0.26, 0.36, zp(-0.55), false, true);
    void tapPost;
    const brassTapMat = this.tex.solid('#c89c44', 0.35, 0.65);
    const tapSpout = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.12, 6), brassTapMat);
    tapSpout.rotation.z = Math.PI * 0.5;
    tapSpout.position.set(-0.36, 0.60, zp(-0.55));
    this.exteriorGroup.add(tapSpout);
    addBoxMesh(this.exteriorGroup, 0.42, 0.16, 0.38, curbConcreteMat, -0.46, 0.08, zp(-0.55), false, true);
    addBoxMesh(this.exteriorGroup, 0.30, 0.04, 0.26, this.tex.solid('#3a4a52', 0.5), -0.46, 0.15, zp(-0.55), false, false);

    // --- 8. Garden Trees, Layered Botanical Shrubs, Detailed Multi-Petal Oleander & Hydrangeas ---
    const makeYardCrownMat = (dark: string, mid: string, bright: string) => {
      const c = document.createElement('canvas');
      c.width = 256;
      c.height = 256;
      const ctx = c.getContext('2d')!;
      ctx.fillStyle = mid;
      ctx.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 320; i++) {
        const x = Math.abs((Math.sin(i * 91.7) * 43758.5) % 1) * 256;
        const y = Math.abs((Math.cos(i * 173.3) * 43758.5) % 1) * 256;
        const ang = (i * 1.7) % (Math.PI * 2);
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(ang);
        ctx.fillStyle = i % 3 === 0 ? dark : i % 3 === 1 ? bright : mid;
        ctx.beginPath();
        ctx.ellipse(0, 0, 12, 6, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(2, 2);
      tex.needsUpdate = true;
      return new THREE.MeshStandardMaterial({
        map: tex,
        roughness: 0.91,
        metalness: 0.0,
      });
    };
    const shrubMatDark = makeYardCrownMat('#254d26', '#386f34', '#549144');
    const shrubMatMid = makeYardCrownMat('#316330', '#4d8d3f', '#75b551');
    const shrubMatSun = makeYardCrownMat('#447d39', '#67a94b', '#98cf63');
    const leafCrownGeo = new THREE.IcosahedronGeometry(1.0, 2);
    {
      const pos = leafCrownGeo.getAttribute('position');
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        const y = pos.getY(i);
        const z = pos.getZ(i);
        const n = Math.sin(x * 3.8 + y * 2.7) * Math.cos(z * 3.4 - y * 2.1);
        const disp = 1.0 + n * 0.16;
        pos.setXYZ(i, x * disp, y * disp * 0.86, z * disp);
      }
      leafCrownGeo.computeVertexNormals();
    }
    const addLeafCluster = (
      cx: number,
      cy: number,
      czPlan: number,
      rx: number,
      ry: number,
      rz: number,
      mat: THREE.Material,
      tufts = 3,
      castShadow = false
    ) => {
      const count = Math.max(2, Math.min(3, tufts));
      for (let t = 0; t < count; t++) {
        const a = t * 2.39996 + cx * 1.7 + cy * 0.9;
        const rad = t === 0 ? 0 : 0.24;
        const m = new THREE.Mesh(leafCrownGeo, mat);
        m.position.set(
          cx + Math.cos(a) * rx * rad,
          cy + (t === 0 ? 0.04 : t % 2 === 0 ? 0.08 : -0.06) * ry,
          zp(czPlan + Math.sin(a) * rz * rad)
        );
        const sc = t === 0 ? 0.92 : 0.68;
        m.scale.set(rx * sc, ry * sc, rz * sc);
        m.rotation.set((t - 1) * 0.18, a, (t % 2 === 0 ? 0.12 : -0.12));
        m.castShadow = castShadow;
        m.receiveShadow = true;
        this.exteriorGroup.add(m);
      }
    };

    const borderWoodMat = this.mats ? this.mats.woodSlats('#735034') : this.tex.solid('#755337', 0.88);
    const trunkMat = this.mats ? this.mats.treeBark('broadleaf') : this.tex.solid('#63442d', 0.96);

    // Detailed Japanese AC Outdoor Unit + Slim-Duct Conduit on East wall beside wing
    const acBodyMat = this.tex.solid('#e7e4dc', 0.56);
    const acGrilleMat = this.tex.solid('#3a4048', 0.72);
    const acFootMat = this.tex.solid('#999c9f', 0.88);
    addBoxMesh(this.exteriorGroup, 0.36, 0.08, 0.82, acFootMat, HOUSE_W + wingW + 0.22, 0.04, zp(6.72), false, true);
    addBoxMesh(this.exteriorGroup, 0.32, 0.56, 0.76, acBodyMat, HOUSE_W + wingW + 0.22, 0.36, zp(6.72), true, true);
    const acFan = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.21, 0.03, 14), acGrilleMat);
    acFan.rotation.z = Math.PI * 0.5;
    acFan.position.set(HOUSE_W + wingW + 0.38, 0.38, zp(6.82));
    this.exteriorGroup.add(acFan);
    addBoxMesh(this.exteriorGroup, 0.07, 2.05, 0.08, acBodyMat, HOUSE_W + wingW + 0.06, 1.38, zp(6.32), false, false);

    // Shared small stone & multi-petal flower geometries (zero per-loop geometry allocation!)
    const borderRockGeo = new THREE.DodecahedronGeometry(0.11, 0);
    const gardenPetalGeo = new THREE.BoxGeometry(0.056, 0.012, 0.034);
    const floretGeo = new THREE.BoxGeometry(0.042, 0.014, 0.042);
    const stamenGeo = new THREE.SphereGeometry(0.018, 5, 4);
    const stamenGoldMat = this.tex.solid('#f5c94c', 0.7);
    const stemThinGeo = new THREE.CylinderGeometry(0.014, 0.022, 0.42, 5);
    const branchStemGeo = new THREE.CylinderGeometry(0.032, 0.056, 0.88, 6);

    const addMultiPetalFlower = (
      fx: number,
      fy: number,
      fzPlan: number,
      petalMat: THREE.Material,
      tiltX: number,
      rotY: number,
      scale = 1.0
    ) => {
      const fg = new THREE.Group();
      fg.position.set(fx, fy, zp(fzPlan));
      fg.rotation.set(tiltX, rotY, 0);
      for (let p = 0; p < 5; p++) {
        const pa = (p / 5) * Math.PI * 2;
        const pet = new THREE.Mesh(gardenPetalGeo, petalMat);
        pet.position.set(Math.cos(pa) * 0.036 * scale, 0, Math.sin(pa) * 0.036 * scale);
        pet.rotation.set(0, -pa, -0.22);
        pet.scale.setScalar(scale);
        fg.add(pet);
      }
      const st = new THREE.Mesh(stamenGeo, stamenGoldMat);
      st.scale.setScalar(scale);
      fg.add(st);
      this.exteriorGroup.add(fg);
    };

    const addHydrangeaUmbel = (fx: number, fy: number, fzPlan: number, mat: THREE.Material, seedIdx: number) => {
      const ug = new THREE.Group();
      ug.position.set(fx, fy, zp(fzPlan));
      // Cluster of 6 angled 4-petal hydrangea florets forming a rich natural rounded blossom head!
      const offsets: Array<[number, number, number, number, number]> = [
        [0, 0.042, 0, 0, 0],
        [0.052, 0.014, 0.022, 0.35, 0.4],
        [-0.052, 0.014, 0.024, 0.35, -0.4],
        [0.024, 0.012, -0.050, -0.35, 1.1],
        [-0.032, 0.012, -0.046, -0.35, -1.1],
        [0, 0.018, 0.054, 0.42, 0.2],
      ];
      for (let fi = 0; fi < offsets.length; fi++) {
        const [ox, oy, oz, rx, ry] = offsets[fi];
        const fl = new THREE.Mesh(floretGeo, mat);
        fl.position.set(ox, oy, oz);
        fl.rotation.set(rx, ry + seedIdx, (fi % 2 === 0 ? 1 : -1) * 0.25);
        ug.add(fl);
      }
      const centerDot = new THREE.Mesh(stamenGeo, stamenGoldMat);
      centerDot.position.y = 0.048;
      centerDot.scale.setScalar(0.65);
      ug.add(centerDot);
      this.exteriorGroup.add(ug);
    };

    // Layered natural evergreen garden shrub near entrance gate (with textured stone ring & dark soil bed)
    addBoxMesh(this.exteriorGroup, 1.34, 0.08, 1.26, mulchSoilMat, 7.25, 0.04, zp(-2.1), false, true);
    for (let si = 0; si < 8; si++) {
      const sa = (si / 8) * Math.PI * 2;
      const st = new THREE.Mesh(borderRockGeo, granitePaverMat);
      st.position.set(7.25 + Math.cos(sa) * 0.66, 0.075, zp(-2.1 + Math.sin(sa) * 0.62));
      st.scale.set(1.2, 0.65, 1.0);
      st.receiveShadow = true;
      this.exteriorGroup.add(st);
    }
    for (const [ox, oz, tilt] of [
      [0, 0, 0.06],
      [-0.14, 0.08, -0.22],
      [0.14, -0.06, 0.24],
    ]) {
      const stem = new THREE.Mesh(branchStemGeo, trunkMat);
      stem.position.set(7.25 + ox, 0.44, zp(-2.1 + oz));
      stem.rotation.z = tilt;
      this.exteriorGroup.add(stem);
    }
    addLeafCluster(7.25, 0.72, -2.1, 0.68, 0.52, 0.64, shrubMatDark, 4, false);
    addLeafCluster(7.22, 1.18, -2.08, 0.56, 0.46, 0.54, shrubMatMid, 4, false);
    addLeafCluster(7.28, 1.56, -2.12, 0.42, 0.36, 0.40, shrubMatSun, 3, false);

    // Tall natural branched 5.4m leafy tree on front-left inside the yard (primary dark crown casts shadow!)
    const treeTrunk = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.27, 2.55, 8), trunkMat);
    treeTrunk.position.set(-1.55, 1.27, zp(-2.3));
    treeTrunk.castShadow = true;
    this.exteriorGroup.add(treeTrunk);
    const bGeo = new THREE.CylinderGeometry(0.055, 0.11, 1.45, 6);
    bGeo.translate(0, 0.72, 0);
    for (let bi = 0; bi < 4; bi++) {
      const ang = bi * 1.57 + 0.42;
      const limb = new THREE.Mesh(bGeo, trunkMat);
      limb.position.set(-1.55, 1.95 + (bi % 2) * 0.22, zp(-2.3));
      limb.rotation.set(Math.sin(ang) * 0.68, ang, -Math.cos(ang) * 0.68);
      this.exteriorGroup.add(limb);
    }
    addLeafCluster(-1.55, 3.05, -2.3, 1.25, 0.76, 1.22, shrubMatDark, 4, true);
    addLeafCluster(-0.52, 3.28, -1.92, 1.04, 0.72, 0.98, shrubMatMid, 4, false);
    addLeafCluster(-2.48, 3.22, -2.45, 1.02, 0.70, 0.96, shrubMatMid, 4, false);
    addLeafCluster(-1.42, 3.35, -3.18, 0.98, 0.68, 0.95, shrubMatMid, 4, false);
    addLeafCluster(-1.72, 3.26, -1.36, 0.94, 0.68, 0.92, shrubMatMid, 4, false);
    addLeafCluster(-1.18, 4.18, -2.18, 1.05, 0.72, 1.02, shrubMatSun, 4, false);
    addLeafCluster(-2.02, 4.02, -2.42, 0.88, 0.64, 0.86, shrubMatSun, 3, false);
    addLeafCluster(-1.52, 4.65, -2.26, 0.78, 0.56, 0.76, shrubMatSun, 3, false);

    // Rich Detailed White & Rose Oleander/Azalea Corner Flower Bed right of gate (multi-petal blooms + textured mulch!)
    addBoxMesh(this.exteriorGroup, 2.24, 0.1, 1.68, mulchSoilMat, 10.65, 0.05, zp(-1.95), false, true);
    addBoxMesh(this.exteriorGroup, 2.32, 0.14, 0.09, borderWoodMat, 10.65, 0.07, zp(-1.10), false, true);
    addBoxMesh(this.exteriorGroup, 0.09, 0.14, 1.76, borderWoodMat, 9.50, 0.07, zp(-1.95), false, true);
    for (const [sx, sz] of [
      [10.25, -2.05],
      [10.75, -1.85],
      [11.1, -1.75],
    ]) {
      const oStem = new THREE.Mesh(branchStemGeo, trunkMat);
      oStem.position.set(sx, 0.42, zp(sz));
      this.exteriorGroup.add(oStem);
    }
    addLeafCluster(10.55, 0.82, -2.05, 0.94, 0.62, 0.86, shrubMatDark, 4, false);
    addLeafCluster(11.12, 1.06, -1.72, 0.76, 0.58, 0.72, shrubMatMid, 4, false);
    addLeafCluster(10.12, 1.48, -1.72, 0.74, 0.56, 0.70, shrubMatSun, 3, false);
    const whiteFlowerMat = this.tex.solid('#fcfaf2', 0.75);
    const pinkAzaleaMat = this.tex.solid('#f285ae', 0.75);
    const softYellowMat = this.tex.solid('#fae078', 0.75);
    for (let i = 0; i < 16; i++) {
      const a = i * 1.42;
      const fx = 10.58 + Math.cos(a) * 0.72;
      const fy = 0.88 + (i % 4) * 0.23;
      const fzP = -1.88 + Math.sin(a) * 0.56;
      const fMat = i % 5 === 0 ? softYellowMat : i % 3 === 0 ? pinkAzaleaMat : whiteFlowerMat;
      addMultiPetalFlower(fx, fy, fzP, fMat, 0.42, a, 1.15);
    }

    // Lush Detailed Hydrangea & Fern Garden Bed along Left Engawa (textured soil, timber edging & multi-floret blooms!)
    addBoxMesh(this.exteriorGroup, 1.18, 0.09, 4.78, mulchSoilMat, -2.18, 0.045, zp(2.55), false, true);
    addBoxMesh(this.exteriorGroup, 0.09, 0.14, 4.86, borderWoodMat, -1.58, 0.07, zp(2.55), false, true);
    addBoxMesh(this.exteriorGroup, 1.26, 0.14, 0.09, borderWoodMat, -2.18, 0.07, zp(0.18), false, true);
    addBoxMesh(this.exteriorGroup, 1.26, 0.14, 0.09, borderWoodMat, -2.18, 0.07, zp(4.92), false, true);
    const hydBlue = this.tex.solid('#6d97e8', 0.76);
    const hydLav = this.tex.solid('#a28ce6', 0.76);
    const hydPink = this.tex.solid('#e88cb8', 0.76);
    const hydMats = [hydBlue, hydLav, hydPink];
    for (let i = 0; i < 6; i++) {
      const bz = 0.62 + i * 0.78;
      const bx = -2.22 + (i % 2 === 0 ? -0.06 : 0.08);
      const hStem = new THREE.Mesh(stemThinGeo, trunkMat);
      hStem.position.set(bx, 0.22, zp(bz));
      this.exteriorGroup.add(hStem);
      addLeafCluster(bx, 0.34, bz, 0.48, 0.34, 0.46, i % 2 === 0 ? shrubMatDark : shrubMatMid, 3, false);
      addLeafCluster(bx + 0.06, 0.56, bz + 0.04, 0.36, 0.26, 0.34, shrubMatSun, 3, false);
      // Detailed multi-floret hydrangea blossom heads!
      const hMat = hydMats[i % hydMats.length];
      for (let b = 0; b < 3; b++) {
        const ba = b * 2.1 + i * 0.9;
        addHydrangeaUmbel(bx + Math.cos(ba) * 0.18, 0.62 + (b % 2) * 0.09, bz + Math.sin(ba) * 0.16, hMat, i * 3 + b);
      }
      if (i % 2 === 0) {
        const edgeRock = new THREE.Mesh(borderRockGeo, granitePaverMat);
        edgeRock.position.set(-1.72, 0.08, zp(bz + 0.25));
        edgeRock.scale.set(1.2, 0.62, 1.0);
        this.exteriorGroup.add(edgeRock);
      }
    }

    // Concrete Utility Pole + Grey Angled Street Lamp tucked neatly inside front-right wall corner (REF2)
    const poleMat = this.tex.solid('#a7aeb8', 0.88);
    const poleMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 7.6, 10), poleMat);
    poleMesh.position.set(11.8, 3.8, zp(cFrontZ + 0.18));
    poleMesh.castShadow = true;
    this.exteriorGroup.add(poleMesh);
    const lampArm = addBoxMesh(this.exteriorGroup, 0.12, 0.12, 1.05, this.tex.solid('#8e98a4', 0.45, 0.35), 11.8, 5.25, zp(cFrontZ - 0.26));
    lampArm.rotation.x = -0.52;
    const streetLampGlow = this.tex.solid('#fff2cc', 0.3, 0, { emissive: '#ffdf96', emissiveIntensity: 0.35 });
    this.lampGlowMats.push(streetLampGlow);
    addBoxMesh(this.exteriorGroup, 0.16, 0.05, 0.36, streetLampGlow, 11.8, 5.42, zp(cFrontZ - 0.62), false, false);
  }

  private addExteriorWindow(
    parent: THREE.Object3D,
    cx: number,
    cy: number,
    cz: number,
    w: number,
    h: number,
    glassMat: THREE.Material,
    alumMat: THREE.Material,
    awningMat: THREE.Material,
    hasAwning: boolean,
    shutterSide?: 'left' | 'right',
    curtainColor = '#66a469'
  ): void {
    // Deep recessed outer casing + exterior aluminum sill
    addBoxMesh(parent, w + 0.12, 0.07, 0.16, alumMat, cx, cy + h * 0.5 + 0.01, cz + 0.02, false, false);
    addBoxMesh(parent, w + 0.14, 0.08, 0.19, alumMat, cx, cy - h * 0.5 - 0.01, cz + 0.03, false, false);
    addBoxMesh(parent, 0.07, h + 0.06, 0.16, alumMat, cx - w * 0.5 - 0.01, cy, cz + 0.02, false, false);
    addBoxMesh(parent, 0.07, h + 0.06, 0.16, alumMat, cx + w * 0.5 + 0.01, cy, cz + 0.02, false, false);

    // Subtle shadowed room interior + sheer lace + pleated curtains visible behind the glass (adds real depth!)
    const roomBackMat = this.tex.solid('#2f3942', 0.94);
    const sheerLaceMat = this.tex.solid('#ece9df', 0.82);
    const curtainMat = this.tex.solid(curtainColor, 0.85);
    addBoxMesh(parent, w - 0.06, h - 0.06, 0.02, roomBackMat, cx, cy, cz - 0.025, false, false);
    addBoxMesh(parent, w * 0.56, h - 0.1, 0.015, sheerLaceMat, cx, cy, cz - 0.012, false, false);
    addBoxMesh(parent, w * 0.22, h - 0.08, 0.025, curtainMat, cx - w * 0.35, cy, cz - 0.002, false, false);
    addBoxMesh(parent, w * 0.22, h - 0.08, 0.025, curtainMat, cx + w * 0.35, cy, cz - 0.002, false, false);

    // Two stepped overlapping sliding aluminum sashes (back sash left, front sash right)
    const sashW = w * 0.51;
    const sashH = h - 0.08;
    const addSash = (sx: number, sz: number) => {
      addBoxMesh(parent, sashW, 0.04, 0.035, alumMat, sx, cy + sashH * 0.5 - 0.02, sz, false, false);
      addBoxMesh(parent, sashW, 0.04, 0.035, alumMat, sx, cy - sashH * 0.5 + 0.02, sz, false, false);
      addBoxMesh(parent, 0.04, sashH, 0.035, alumMat, sx - sashW * 0.5 + 0.02, cy, sz, false, false);
      addBoxMesh(parent, 0.04, sashH, 0.035, alumMat, sx + sashW * 0.5 - 0.02, cy, sz, false, false);
      addBoxMesh(parent, sashW - 0.04, 0.028, 0.025, alumMat, sx, cy + 0.04, sz, false, false);
      addBoxMesh(parent, sashW - 0.06, sashH - 0.06, 0.012, glassMat, sx, cy, sz, false, false);
    };
    addSash(cx - w * 0.245, cz + 0.022);
    addSash(cx + w * 0.245, cz + 0.052);
    // Silver crescent lock latch on center meeting rail
    addBoxMesh(parent, 0.03, 0.09, 0.02, this.tex.solid('#d7dde3', 0.25, 0.8), cx, cy + 0.04, cz + 0.072, false, false);

    if (hasAwning) {
      const aw = addBoxMesh(parent, w + 0.24, 0.06, 0.4, awningMat, cx, cy + h * 0.5 + 0.13, cz + 0.18);
      aw.rotation.x = 0.28;
    }
    if (shutterSide) {
      const sx = shutterSide === 'left' ? cx - w * 0.5 - 0.38 : cx + w * 0.5 + 0.38;
      addBoxMesh(parent, 0.7, h + 0.08, 0.08, this.tex.getMaterial('louverWood', 0.7, h + 0.08), sx, cy, cz + 0.06);
      addBoxMesh(parent, 0.74, 0.05, 0.1, this.tex.solid('#9e7548', 0.7), sx, cy + h * 0.5 + 0.06, cz + 0.06, false, false);
      addBoxMesh(parent, 0.74, 0.05, 0.1, this.tex.solid('#9e7548', 0.7), sx, cy - h * 0.5 - 0.06, cz + 0.06, false, false);
    }
  }

  public setQuality(quality: QualityPreset): void {
    if (this.quality === quality) return;
    this.quality = quality;
    this.applyShadowFlags();
  }

  private applyShadowFlags(): void {
    const shadowsOn = this.quality !== 'low';
    this.root.traverse((obj) => {
      if ((obj instanceof THREE.Mesh || obj instanceof THREE.InstancedMesh) && !obj.userData.__animeOutline) {
        obj.castShadow = shadowsOn;
      }
    });
  }

  public setTimeOfDay(phase: TimeOfDayPhase): void {
    this.nightMode = phase === 'night';
    const winGlow = phase === 'night' ? 0.95 : phase === 'dusk' ? 0.48 : 0.0;
    const lampGlow = phase === 'night' ? 1.65 : phase === 'dusk' ? 0.95 : 0.35;
    for (const m of this.exteriorWindowMats) {
      m.emissive.set(phase === 'dusk' ? '#ffbb73' : '#ffdca0');
      m.emissiveIntensity = winGlow;
    }
    for (const m of this.lampGlowMats) {
      m.emissiveIntensity = lampGlow;
    }
  }

  public setNightMode(night: boolean): void {
    this.setTimeOfDay(night ? 'night' : 'day');
  }

  public isNightMode(): boolean {
    return this.nightMode;
  }

  public consumeCollidersDirty(): boolean {
    const d = this.collidersDirty;
    this.collidersDirty = false;
    return d;
  }

  public getFrontDoorWorldPos(): THREE.Vector3 {
    this.houseLocalGroup.updateMatrixWorld(true);
    return new THREE.Vector3(8.5, 1.0, zp(-0.2)).applyMatrix4(this.houseLocalGroup.matrixWorld);
  }

  public getBackDoorWorldPos(): THREE.Vector3 {
    this.houseLocalGroup.updateMatrixWorld(true);
    return new THREE.Vector3(7.65, 1.0, zp(8.95)).applyMatrix4(this.houseLocalGroup.matrixWorld);
  }

  public getSpawnOutsideDoorPos(): { x: number; z: number; yaw: number } {
    this.houseLocalGroup.updateMatrixWorld(true);
    const p = new THREE.Vector3(8.6, 0, zp(-1.25)).applyMatrix4(this.houseLocalGroup.matrixWorld);
    return { x: p.x, z: p.z, yaw: -Math.PI / 2 }; // facing West toward road/gate
  }

  public getSpawnOutsideBackDoorPos(): { x: number; z: number; yaw: number } {
    this.houseLocalGroup.updateMatrixWorld(true);
    const p = new THREE.Vector3(8.65, 0, zp(8.95)).applyMatrix4(this.houseLocalGroup.matrixWorld);
    return { x: p.x, z: p.z, yaw: 0 }; // facing into backyard garden
  }

  public getWorldColliders(): ColliderBox[] {
    this.houseLocalGroup.updateMatrixWorld(true);
    const mat = this.houseLocalGroup.matrixWorld;
    const out: ColliderBox[] = [];

    for (let i = 0; i < this.exteriorColliders.length; i++) {
      if (!this.exteriorColliders[i].enabled) continue;
      const b = this.exteriorColliders[i].box;
      let minX = Infinity;
      let maxX = -Infinity;
      let minY = Infinity;
      let maxY = -Infinity;
      let minZ = Infinity;
      let maxZ = -Infinity;
      const xs = [b.minX, b.maxX];
      const ys = [b.minY, b.maxY];
      const zs = [b.minZ, b.maxZ];
      for (let xi = 0; xi < 2; xi++) {
        for (let yi = 0; yi < 2; yi++) {
          for (let zi = 0; zi < 2; zi++) {
            this.tmpVec.set(xs[xi], ys[yi], zs[zi]).applyMatrix4(mat);
            if (this.tmpVec.x < minX) minX = this.tmpVec.x;
            if (this.tmpVec.x > maxX) maxX = this.tmpVec.x;
            if (this.tmpVec.y < minY) minY = this.tmpVec.y;
            if (this.tmpVec.y > maxY) maxY = this.tmpVec.y;
            if (this.tmpVec.z < minZ) minZ = this.tmpVec.z;
            if (this.tmpVec.z > maxZ) maxZ = this.tmpVec.z;
          }
        }
      }
      out.push({ minX, maxX, minY, maxY, minZ, maxZ });
    }
    return out;
  }

  public findNearestInteractable(playerWorldPos: THREE.Vector3): NobitaInteractable | null {
    const doorWp = this.getFrontDoorWorldPos();
    const dist = Math.hypot(playerWorldPos.x - doorWp.x, playerWorldPos.z - doorWp.z);
    if (dist <= 2.6) {
      return {
        id: 'nobita_enter_door',
        prompt: "Enter Nobita's House",
        message: "Entering Nobita's House...",
        worldPos: doorWp,
        radius: 2.6,
        action: 'enterHouse',
      };
    }
    const backWp = this.getBackDoorWorldPos();
    const backDist = Math.hypot(playerWorldPos.x - backWp.x, playerWorldPos.z - backWp.z);
    if (backDist <= 2.4) {
      return {
        id: 'nobita_enter_back_door',
        prompt: "Enter Nobita's Rear Annex",
        message: "Entering via the back door...",
        worldPos: backWp,
        radius: 2.4,
        action: 'enterHouse',
      };
    }
    return null;
  }

  public update(dt: number, _elapsed: number, playerWorldPos: THREE.Vector3): void {
    if (!this.gatePivot) return;
    this.houseLocalGroup.updateMatrixWorld(true);
    this.invHouseMatrix.copy(this.houseLocalGroup.matrixWorld).invert();
    const playerLocal = this.tmpVec.copy(playerWorldPos).applyMatrix4(this.invHouseMatrix);

    const horizDist = Math.hypot(playerLocal.x - this.gateLocalCenter.x, playerLocal.z - this.gateLocalCenter.z);
    const prevGateTarget = this.gateTarget;
    if (horizDist <= 2.4) this.gateTarget = 1;
    else if (horizDist > 3.8) this.gateTarget = 0;
    if (this.gateTarget !== prevGateTarget) {
      const gateWorldPos = this.gateLocalCenter.clone().applyMatrix4(this.houseLocalGroup.matrixWorld);
      audioEngine.playSfx('door_hinge', gateWorldPos, 0.7, GAME_CONFIG.noiseRadii.hingeDoor);
    }

    if (Math.abs(this.gateCurrent - this.gateTarget) > 0.001) {
      const step = dt / 0.3;
      this.gateCurrent =
        this.gateCurrent < this.gateTarget
          ? Math.min(this.gateTarget, this.gateCurrent + step)
          : Math.max(this.gateTarget, this.gateCurrent - step);
      const eased = this.gateCurrent * this.gateCurrent * (3 - 2 * this.gateCurrent);
      this.gatePivot.rotation.y = eased * Math.PI * 0.52;

      if (this.gateColliderIdx >= 0) {
        const shouldCollide = this.gateCurrent < 0.45;
        if (this.exteriorColliders[this.gateColliderIdx].enabled !== shouldCollide) {
          this.exteriorColliders[this.gateColliderIdx].enabled = shouldCollide;
          this.collidersDirty = true;
        }
      }
    }
  }

  public getExteriorPreviewPose(preset: 'ref1' | 'ref2'): NobitaPreviewPose {
    this.houseLocalGroup.updateMatrixWorld(true);
    const toWorld = (x: number, y: number, zPlan: number) =>
      new THREE.Vector3(x, y, zp(zPlan)).applyMatrix4(this.houseLocalGroup.matrixWorld);
    if (preset === 'ref1') {
      return {
        id: 'ref1',
        label: 'REF1 · Front Exterior',
        position: toWorld(5.8, 2.3, -9.2),
        lookAt: toWorld(5.0, 2.7, 0.5),
        fov: 46,
        isInterior: false,
        requiresCutaway: false,
      };
    }
    return {
      id: 'ref2',
      label: 'REF2 · Front-Right Corner',
      position: toWorld(14.2, 2.6, -8.6),
      lookAt: toWorld(6.0, 2.8, 2.2),
      fov: 46,
      isInterior: false,
      requiresCutaway: false,
    };
  }

  public dispose(): void {
    this.tex.dispose();
  }
}
