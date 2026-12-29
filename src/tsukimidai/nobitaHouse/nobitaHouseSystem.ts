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

function createSlopeWallGeometry(
  w: number,
  hLeft: number,
  hRight: number,
  d: number
): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-w * 0.5, 0);
  shape.lineTo(w * 0.5, 0);
  shape.lineTo(w * 0.5, hRight);
  shape.lineTo(-w * 0.5, hLeft);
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
  private readonly customDisposables: Array<{ dispose(): void }> = [];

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
    applyAnimeCelShadingToSubtree(this.root, undefined, { addOutlines: false });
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

  private createSeamlessStuccoMaterial(): THREE.MeshStandardMaterial {
    const size = this.quality === 'low' ? 256 : 512;
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d')!;
    // Uniform warm cream Japanese stucco without any top-eave soot or bottom-edge stain band
    ctx.fillStyle = '#efe3c4';
    ctx.fillRect(0, 0, size, size);

    const b = document.createElement('canvas');
    b.width = size;
    b.height = size;
    const bctx = b.getContext('2d')!;
    bctx.fillStyle = '#808080';
    bctx.fillRect(0, 0, size, size);

    const hash = (i: number, salt: number) => {
      let n = Math.imul(i + 1, 374761393) + Math.imul(salt, 668265263);
      n = (n ^ (n >>> 13)) * 1274126177;
      return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
    };
    const drawWrappedDot = (
      target: CanvasRenderingContext2D,
      x: number,
      y: number,
      r: number,
      fill: string
    ) => {
      target.fillStyle = fill;
      for (const ox of [-size, 0, size]) {
        if (x + ox + r < 0 || x + ox - r > size) continue;
        for (const oy of [-size, 0, size]) {
          if (y + oy + r < 0 || y + oy - r > size) continue;
          target.fillRect(x + ox, y + oy, r, r);
        }
      }
    };

    // Soft large-scale periodic plaster tonal variation so large walls feel organic yet uniform
    for (let i = 0; i < 64; i++) {
      const cx = hash(i, 3) * size;
      const cy = hash(i, 7) * size;
      const rad = size * (0.08 + hash(i, 13) * 0.12);
      const warm = i % 2 === 0;
      for (const ox of [-size, 0, size]) {
        if (cx + ox + rad < 0 || cx + ox - rad > size) continue;
        for (const oy of [-size, 0, size]) {
          if (cy + oy + rad < 0 || cy + oy - rad > size) continue;
          const g = ctx.createRadialGradient(cx + ox, cy + oy, 0, cx + ox, cy + oy, rad);
          g.addColorStop(0, warm ? 'rgba(255,250,236,0.035)' : 'rgba(130,112,86,0.028)');
          g.addColorStop(1, 'rgba(239,227,196,0)');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(cx + ox, cy + oy, rad, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    // Fine periodic trowel grain
    const step = Math.max(1, Math.floor(size / 256));
    const specks = this.quality === 'low' ? 900 : 2200;
    for (let i = 0; i < specks; i++) {
      const x = Math.floor(hash(i, 19) * size);
      const y = Math.floor(hash(i, 29) * size);
      const r = step + Math.floor(hash(i, 41) * step * 2);
      const light = i % 2 === 0;
      drawWrappedDot(ctx, x, y, r, light ? 'rgba(255,252,242,0.055)' : 'rgba(105,88,62,0.042)');
      drawWrappedDot(bctx, x, y, r, light ? 'rgba(155,155,155,0.22)' : 'rgba(105,105,105,0.22)');
    }

    const map = new THREE.CanvasTexture(c);
    map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = THREE.RepeatWrapping;
    map.wrapT = THREE.RepeatWrapping;
    map.anisotropy = 4;
    map.needsUpdate = true;

    const mat = new THREE.MeshStandardMaterial({
      map,
      color: 0xffffff,
      roughness: 0.92,
      metalness: 0.0,
    });
    this.customDisposables.push(map, mat);

    if (this.quality !== 'low') {
      const bumpMap = new THREE.CanvasTexture(b);
      bumpMap.colorSpace = THREE.NoColorSpace;
      bumpMap.wrapS = THREE.RepeatWrapping;
      bumpMap.wrapT = THREE.RepeatWrapping;
      bumpMap.anisotropy = 4;
      bumpMap.needsUpdate = true;
      mat.bumpMap = bumpMap;
      mat.bumpScale = 0.011;
      this.customDisposables.push(bumpMap);
    }

    return mat;
  }

  private applyWorldStuccoUVs(mesh: THREE.Mesh, tileMeters = 2.4): void {
    const geo = mesh.geometry;
    const pos = geo.getAttribute('position');
    let norm = geo.getAttribute('normal');
    if (!norm) {
      geo.computeVertexNormals();
      norm = geo.getAttribute('normal');
    }
    const uv = geo.getAttribute('uv');
    if (!pos || !norm || !uv) return;

    mesh.updateMatrix();
    const rotMat = new THREE.Matrix3().setFromMatrix4(mesh.matrix);
    const wp = new THREE.Vector3();
    const wn = new THREE.Vector3();
    const invTile = 1 / tileMeters;

    for (let i = 0; i < pos.count; i++) {
      wp.set(pos.getX(i), pos.getY(i), pos.getZ(i)).applyMatrix4(mesh.matrix);
      wn.set(norm.getX(i), norm.getY(i), norm.getZ(i)).applyMatrix3(rotMat);
      const ax = Math.abs(wn.x);
      const ay = Math.abs(wn.y);
      const az = Math.abs(wn.z);
      if (ay > ax && ay > az) {
        uv.setXY(i, wp.x * invTile, wp.z * invTile);
      } else if (ax >= az) {
        uv.setXY(i, wp.z * invTile, wp.y * invTile);
      } else {
        uv.setXY(i, wp.x * invTile, wp.y * invTile);
      }
    }
    uv.needsUpdate = true;
  }

  private buildExteriorAndCompound(): void {
    const stuccoMat = this.createSeamlessStuccoMaterial();
    const addStuccoBox = (
      parent: THREE.Object3D,
      w: number,
      h: number,
      d: number,
      x: number,
      y: number,
      z: number,
      castShadow = true,
      receiveShadow = true
    ): THREE.Mesh => {
      const m = addBoxMesh(parent, w, h, d, stuccoMat, x, y, z, castShadow, receiveShadow);
      this.applyWorldStuccoUVs(m);
      return m;
    };
    const addStuccoMesh = (
      parent: THREE.Object3D,
      geo: THREE.BufferGeometry,
      x: number,
      y: number,
      z: number,
      rotY = 0
    ): THREE.Mesh => {
      const m = new THREE.Mesh(geo, stuccoMat);
      m.position.set(x, y, z);
      m.rotation.y = rotY;
      m.castShadow = true;
      m.receiveShadow = true;
      this.applyWorldStuccoUVs(m);
      parent.add(m);
      return m;
    };

    // Weathered Japanese painted galvanized steel / terracotta slate tint (#d8604b * #c5e2ee -> #a65445 base)
    const roofMat = (w: number, h: number) =>
      this.tex.getMaterial('coralRoof', w, h, { doubleSide: true, tint: '#c5e2ee' });
    const fasciaMat = this.tex.solid('#6e5645', 0.78, 0.06);
    const rakeCapMat = this.tex.solid('#8f483a', 0.64, 0.16);
    const soffitMat = this.tex.solid('#3f3732', 0.9);
    const ridgeMat = this.tex.solid('#8d4437', 0.62, 0.16);
    const copperMat = this.tex.solid('#8d6d60', 0.48, 0.30);
    const doorRedBrown = this.tex.solid('#9e4c36', 0.56);
    const doorWood = this.tex.solid('#cf7848', 0.58);
    const alumMat = this.tex.solid('#8e9aa6', 0.28, 0.68);
    const sashMat = this.tex.solid('#c4cdd6', 0.32, 0.52);
    const sillShadowMat = this.tex.solid('#6d7782', 0.55, 0.42);
    const foundationMat = this.tex.solid('#9fa6ad', 0.9);
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: '#1e2c3a',
      roughness: 0.05,
      metalness: 0.34,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      reflectivity: 1.0,
      envMapIntensity: 1.25,
      transparent: true,
      opacity: 0.72,
      emissive: new THREE.Color('#ffdca0'),
      emissiveIntensity: 0.0,
    });
    const sideGlassMat = new THREE.MeshPhysicalMaterial({
      color: '#1c2936',
      roughness: 0.05,
      metalness: 0.36,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      reflectivity: 1.0,
      envMapIntensity: 1.2,
      emissive: new THREE.Color('#ffdca0'),
      emissiveIntensity: 0.0,
    });
    this.exteriorWindowMats.push(glassMat, sideGlassMat);

    // --- 1. Solid 1F & 2F Stucco Volumes (clean, watertight, zero interior clipping!) ---
    addBoxMesh(this.exteriorGroup, HOUSE_W + 0.16, 0.32, HOUSE_D + 0.16, foundationMat, HOUSE_W * 0.5, 0.16, zp(HOUSE_D * 0.5), false, true);
    addStuccoBox(this.exteriorGroup, HOUSE_W, H_1F, HOUSE_D, HOUSE_W * 0.5, H_1F * 0.5, zp(HOUSE_D * 0.5));
    // Solid collider around main 1F body (prevents ever walking into/through exterior shell)
    this.addExtCollider(-0.08, HOUSE_W + 0.08, 0, H_1F + 0.4, -0.08, HOUSE_D + 0.08);

    // 2F main volume (set back 1.0m behind 1F front hisashi gable, REF1 & REF2!)
    // Overlap 0.03m down into the 1F wall top (preserving world-space UVs) so zero daylight/shadow seam leaks at H_1F
    const f2Overlap = 0.03;
    const f2H = H_2F - H_1F + f2Overlap;
    const f2MidY = H_1F - f2Overlap + f2H * 0.5;
    addStuccoBox(this.exteriorGroup, 7.2, f2H, HOUSE_D - 1.0, 3.6, f2MidY, zp(1.0 + (HOUSE_D - 1.0) * 0.5));
    // 2F right staircase wing
    addStuccoBox(this.exteriorGroup, 2.8, f2H, HOUSE_D - 2.6, 8.6, f2MidY, zp(2.6 + (HOUSE_D - 2.6) * 0.5));

    // --- 2. Lower Right 1F Wing (Toilet / Bath / Wash bump-out, REF2) ---
    const wingW = 1.65;
    const wingD = 4.9;
    const wingH = 2.7;
    const wingMidX = HOUSE_W + wingW * 0.5;
    const wingCenterZ = zp(4.9);
    addStuccoBox(this.exteriorGroup, wingW, wingH, wingD, wingMidX, wingH * 0.5, wingCenterZ);
    addBoxMesh(this.exteriorGroup, wingW, 0.28, wingD + 0.08, foundationMat, HOUSE_W + 0.09 + wingW * 0.5, 0.14, wingCenterZ, false, true);
    this.addExtCollider(HOUSE_W, HOUSE_W + wingW + 0.06, 0, wingH + 0.3, 2.4, 7.4);
    for (const wz of [3.4, 4.7, 6.0]) {
      this.addFramedSideWindow(
        this.exteriorGroup,
        HOUSE_W + wingW,
        1.55,
        zp(wz),
        0.58,
        1.0,
        1,
        sideGlassMat,
        sashMat,
        sillShadowMat,
        { panes: 1, horizontalMullion: true }
      );
    }
    const wingPeak = 0.48;
    const wingOverhang = 0.30;
    const wingZOver = 0.24;
    const wingAng = Math.atan2(wingPeak, wingW * 0.5);
    const wingCos = Math.cos(wingAng);
    const wingSin = Math.sin(wingAng);
    const wingRun = wingW * 0.5 + wingOverhang;
    const wingSlopeDist = wingRun / wingCos;
    const wingSlabT = 0.10;
    const wingRoofZFront = 4.9 - wingD * 0.5 - wingZOver;
    const wingRoofZRear = 4.9 + wingD * 0.5 + wingZOver;
    const wingRoofD = wingRoofZRear - wingRoofZFront;
    // Tuck gable prism strictly below roof underside (>= 0.03m clearance) so zero coplanar triangles fight
    addStuccoMesh(this.roofGroup, createGablePrismGeometry(wingW - 0.14, wingPeak - 0.04, wingD), wingMidX, wingH, wingCenterZ);
    // Left & right roof slabs stop cleanly 0.02m short of peak and stay clear of horizontal fascia
    const wingSlabLen = wingSlopeDist - 0.015;
    const wingSlabS = 0.02 + wingSlabLen * 0.5;
    const wingSlabX = wingSlabS * wingCos;
    const wingSlabY = wingH + wingPeak - wingSlabS * wingSin;
    const wingRoofL = addBoxMesh(
      this.roofGroup,
      wingSlabLen,
      wingSlabT,
      wingRoofD,
      roofMat(wingRoofD, wingSlabLen),
      wingMidX - wingSlabX - wingSlabT * 0.5 * wingSin,
      wingSlabY + wingSlabT * 0.5 * wingCos,
      wingCenterZ
    );
    wingRoofL.rotation.z = wingAng;
    const wingRoofR = addBoxMesh(
      this.roofGroup,
      wingSlabLen,
      wingSlabT,
      wingRoofD,
      roofMat(wingRoofD, wingSlabLen),
      wingMidX + wingSlabX + wingSlabT * 0.5 * wingSin,
      wingSlabY + wingSlabT * 0.5 * wingCos,
      wingCenterZ
    );
    wingRoofR.rotation.z = -wingAng;
    addBoxMesh(
      this.roofGroup,
      0.20,
      0.13,
      wingRoofD + 0.20,
      ridgeMat,
      wingMidX,
      wingH + wingPeak + wingSlabT / wingCos + 0.055,
      wingCenterZ
    );
    // Wing front/rear bargeboard fascia (sleek weathered timber flush to roof edge) + integrated terracotta rake cap
    const wingFasciaLen = wingSlabLen + 0.02;
    const wingFasciaS = wingSlabS;
    const wingFasciaX = wingFasciaS * wingCos;
    const wingFasciaY = wingH + wingPeak - wingFasciaS * wingSin;
    const wingFasciaH = wingSlabT + 0.07;
    const wingFasciaN = wingSlabT * 0.5 - 0.03;
    const wingCapN = wingSlabT - 0.004;
    for (const fz of [zp(wingRoofZFront - 0.004), zp(wingRoofZRear + 0.004)]) {
      const wFL = addBoxMesh(
        this.roofGroup,
        wingFasciaLen,
        wingFasciaH,
        0.068,
        fasciaMat,
        wingMidX - wingFasciaX - wingFasciaN * wingSin,
        wingFasciaY + wingFasciaN * wingCos,
        fz
      );
      wFL.rotation.z = wingAng;
      const wCapL = addBoxMesh(
        this.roofGroup,
        wingFasciaLen + 0.01,
        0.036,
        0.078,
        rakeCapMat,
        wingMidX - wingFasciaX - wingCapN * wingSin,
        wingFasciaY + wingCapN * wingCos,
        fz
      );
      wCapL.rotation.z = wingAng;
      const wFR = addBoxMesh(
        this.roofGroup,
        wingFasciaLen,
        wingFasciaH,
        0.068,
        fasciaMat,
        wingMidX + wingFasciaX + wingFasciaN * wingSin,
        wingFasciaY + wingFasciaN * wingCos,
        fz
      );
      wFR.rotation.z = -wingAng;
      const wCapR = addBoxMesh(
        this.roofGroup,
        wingFasciaLen + 0.01,
        0.036,
        0.078,
        rakeCapMat,
        wingMidX + wingFasciaX + wingCapN * wingSin,
        wingFasciaY + wingCapN * wingCos,
        fz
      );
      wCapR.rotation.z = -wingAng;
    }
    const wingSoffitLen = wingSlopeDist - 0.02;
    const wingSoffitS = 0.04 + wingSoffitLen * 0.5;
    const wingSoffitX = wingSoffitS * wingCos;
    const wingSoffitY = wingH + wingPeak - wingSoffitS * wingSin;
    const wingSoffitN = -0.055;
    for (const [sz, sd] of [
      [zp(wingRoofZFront + 0.155), 0.27],
      [zp(wingRoofZRear - 0.155), 0.27],
    ] as Array<[number, number]>) {
      const wSL = addBoxMesh(
        this.roofGroup,
        wingSoffitLen,
        0.04,
        sd,
        soffitMat,
        wingMidX - wingSoffitX - wingSoffitN * wingSin,
        wingSoffitY + wingSoffitN * wingCos,
        sz,
        false,
        false
      );
      wSL.rotation.z = wingAng;
      const wSR = addBoxMesh(
        this.roofGroup,
        wingSoffitLen,
        0.04,
        sd,
        soffitMat,
        wingMidX + wingSoffitX + wingSoffitN * wingSin,
        wingSoffitY + wingSoffitN * wingCos,
        sz,
        false,
        false
      );
      wSR.rotation.z = -wingAng;
    }
    const wingEaveY = wingH - wingOverhang * (wingPeak / (wingW * 0.5));
    addBoxMesh(
      this.roofGroup,
      wingOverhang + 0.04,
      0.04,
      wingRoofD - 0.04,
      soffitMat,
      HOUSE_W + wingW + wingOverhang * 0.5,
      wingEaveY - 0.055,
      wingCenterZ,
      false,
      false
    );
    addBoxMesh(
      this.roofGroup,
      0.065,
      0.145,
      wingRoofD - 0.02,
      fasciaMat,
      HOUSE_W + wingW + wingOverhang + wingSlabT * wingSin + 0.01,
      wingEaveY + 0.015,
      wingCenterZ
    );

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
    addStuccoBox(
      this.exteriorGroup,
      annexW,
      annexH,
      annexD,
      annexW * 0.5,
      annexH * 0.5,
      zp(annexZMid)
    );
    this.addExtCollider(-0.06, annexW + 0.06, 0, annexH + 0.3, annexZ0 - 0.04, annexZ0 + annexD + 0.06);

    // Lean-to standing-seam roof sloping cleanly toward the back garden
    const annexRoofSlopeLen = Math.hypot(annexD + 0.52, 0.55);
    const annexRoof = addBoxMesh(
      this.roofGroup,
      annexW + 0.45,
      0.1,
      annexRoofSlopeLen,
      roofMat(annexW + 0.45, annexRoofSlopeLen),
      annexW * 0.5,
      annexH + 0.32,
      zp(annexZMid + 0.12)
    );
    annexRoof.rotation.x = -0.17;
    // Closed stucco gable wedge tucked strictly below annexRoof underside so zero Z-fighting
    addStuccoMesh(
      this.roofGroup,
      createSlopeWallGeometry(annexD, 0.01, 0.50, annexW),
      annexW * 0.5,
      annexH,
      zp(annexZMid),
      -Math.PI / 2
    );
    addBoxMesh(this.roofGroup, annexW + 0.48, 0.11, 0.06, fasciaMat, annexW * 0.5, annexH + 0.03, zp(annexZ0 + annexD + 0.41));
    // Weathered copper gutter cleanly offset outside rear annex fascia
    addBoxMesh(this.roofGroup, annexW + 0.44, 0.07, 0.07, copperMat, annexW * 0.5, annexH - 0.035, zp(annexZ0 + annexD + 0.48));

    // Recessed framed rear windows on Rear Annex back wall (Toilet / Washroom / Bathroom)
    for (const [wx, ww] of [
      [0.75, 0.6],
      [2.65, 0.92],
      [5.7, 1.25],
    ] as Array<[number, number]>) {
      const rz = zp(annexZ0 + annexD);
      addBoxMesh(this.exteriorGroup, ww - 0.06, 0.78, 0.02, this.tex.solid('#26323c', 0.92), wx, 1.62, rz - 0.01, false, false);
      addBoxMesh(this.exteriorGroup, ww - 0.08, 0.76, 0.016, sideGlassMat, wx, 1.62, rz - 0.032, false, false);
      // 4-sided pale aluminum perimeter frame + horizontal mullion
      addBoxMesh(this.exteriorGroup, ww + 0.08, 0.048, 0.08, sashMat, wx, 1.62 + 0.415, rz - 0.04, false, false);
      addBoxMesh(this.exteriorGroup, ww + 0.08, 0.048, 0.08, sashMat, wx, 1.62 - 0.415, rz - 0.04, false, false);
      addBoxMesh(this.exteriorGroup, 0.048, 0.80, 0.08, sashMat, wx - ww * 0.5 - 0.016, 1.62, rz - 0.04, false, false);
      addBoxMesh(this.exteriorGroup, 0.048, 0.80, 0.08, sashMat, wx + ww * 0.5 + 0.016, 1.62, rz - 0.04, false, false);
      addBoxMesh(this.exteriorGroup, ww - 0.06, 0.026, 0.03, sashMat, wx, 1.62, rz - 0.04, false, false);
      // Projecting lintel & sill
      addBoxMesh(this.exteriorGroup, ww + 0.14, 0.052, 0.13, sashMat, wx, 1.62 + 0.46, rz - 0.065, false, false);
      addBoxMesh(this.exteriorGroup, ww + 0.16, 0.058, 0.15, sashMat, wx, 1.62 - 0.465, rz - 0.075, false, false);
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
    // Frosted muted slate-blue slat sidelight (0.42 x 2.0m) on right of door
    addBoxMesh(
      this.exteriorGroup,
      0.42,
      1.98,
      0.06,
      this.tex.solid('#5d768a', 0.28, 0.08, { transparent: true, opacity: 0.86 }),
      doorX + 0.64,
      1.02,
      doorZ + 0.05,
      false,
      false
    );
    for (let sy = 0.26; sy < 1.96; sy += 0.2) {
      addBoxMesh(this.exteriorGroup, 0.42, 0.025, 0.075, doorRedBrown, doorX + 0.64, sy, doorZ + 0.06, false, false);
    }
    // Weathered terracotta-slate entrance awning with underside shadow soffit, drip trim & steel brackets
    const awSteelMat = this.tex.solid('#383e46', 0.42, 0.58);
    const awSoffitMat = this.tex.solid('#2b2928', 0.88, 0.12);
    const awning = addBoxMesh(this.exteriorGroup, 1.88, 0.105, 0.72, roofMat(1.88, 0.72), doorX + 0.15, 2.58, zp(-0.34));
    awning.rotation.x = 0.22;
    const awningSoffit = addBoxMesh(this.exteriorGroup, 1.84, 0.032, 0.66, awSoffitMat, doorX + 0.15, 2.525, zp(-0.328), false, false);
    awningSoffit.rotation.x = 0.22;
    addBoxMesh(this.exteriorGroup, 1.92, 0.115, 0.055, fasciaMat, doorX + 0.15, 2.50, zp(-0.69));
    for (const bx of [doorX + 0.15 - 0.84, doorX + 0.15 + 0.84]) {
      addBoxMesh(this.exteriorGroup, 0.032, 0.28, 0.028, awSteelMat, bx, 2.49, zp(-0.02), false, false);
      const p0y = 2.36;
      const p0z = zp(-0.02);
      const p1y = 2.525 - 0.016 * Math.cos(0.22) - 0.24 * Math.sin(0.22);
      const p1z = zp(-0.328) - 0.016 * Math.sin(0.22) + 0.24 * Math.cos(0.22);
      const dy = p1y - p0y;
      const dz = p1z - p0z;
      const brace = addBoxMesh(this.exteriorGroup, 0.028, 0.026, Math.hypot(dy, dz), awSteelMat, bx, (p0y + p1y) * 0.5, (p0z + p1z) * 0.5, false, false);
      brace.rotation.x = -Math.atan2(dy, dz);
    }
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

    // --- 3B. Lived-In Front Stucco Utility Details (Wall-Mounted AC Condenser + Meter Box) ---
    {
      const acWeatherCanvas = document.createElement('canvas');
      acWeatherCanvas.width = 256;
      acWeatherCanvas.height = 192;
      const actx = acWeatherCanvas.getContext('2d')!;
      actx.fillStyle = '#ddd9ce';
      actx.fillRect(0, 0, 256, 192);
      // Subtle top rain-dust weathering & lower edge grime
      const topG = actx.createLinearGradient(0, 0, 0, 44);
      topG.addColorStop(0, 'rgba(92,86,74,0.28)');
      topG.addColorStop(1, 'rgba(92,86,74,0)');
      actx.fillStyle = topG;
      actx.fillRect(0, 0, 256, 44);
      const botG = actx.createLinearGradient(0, 152, 0, 192);
      botG.addColorStop(0, 'rgba(84,78,68,0)');
      botG.addColorStop(1, 'rgba(84,78,68,0.22)');
      actx.fillStyle = botG;
      actx.fillRect(0, 152, 256, 40);
      // Subtle vertical rain streaks & panel seam line
      for (let i = 0; i < 28; i++) {
        const sx = Math.abs((Math.sin(i * 43.7) * 43758.5) % 1) * 256;
        actx.fillStyle = i % 2 === 0 ? 'rgba(95,88,76,0.08)' : 'rgba(255,252,244,0.07)';
        actx.fillRect(sx, 0, 1.5 + (i % 3), 192);
      }
      actx.fillStyle = 'rgba(70,66,58,0.34)';
      actx.fillRect(178, 0, 2, 192);
      actx.fillRect(0, 16, 256, 1.5);
      // Subtle service louver lines on right panel
      for (let ly = 44; ly <= 132; ly += 10) {
        actx.fillStyle = 'rgba(62,60,55,0.28)';
        actx.fillRect(194, ly, 46, 3);
      }
      const acCabinetTex = new THREE.CanvasTexture(acWeatherCanvas);
      acCabinetTex.colorSpace = THREE.SRGBColorSpace;
      acCabinetTex.needsUpdate = true;
      const acCabinetMat = new THREE.MeshStandardMaterial({
        map: acCabinetTex,
        roughness: 0.72,
        metalness: 0.08,
      });
      this.customDisposables.push(acCabinetTex, acCabinetMat);

      const acDarkMat = this.tex.solid('#252a30', 0.82, 0.25);
      const acGrilleWireMat = this.tex.solid('#464e56', 0.56, 0.45);
      const acRubberMat = this.tex.solid('#232527', 0.94, 0.04);
      const acBracketMat = this.tex.solid('#5e666e', 0.54, 0.52);
      const pvcConduitMat = this.tex.solid('#dfd7c4', 0.62, 0.04);
      const pvcClampMat = this.tex.solid('#6e747a', 0.58, 0.35);

      const acX = 6.80;
      const acY = 2.04;
      const acZFrontWall = zp(0);
      const acDepth = 0.28;
      const acZCenter = acZFrontWall + 0.05 + acDepth * 0.5; // 5cm stand-off from wall

      // Soft contact AO shadow behind AC unit on stucco wall
      const wallAoCanvas = document.createElement('canvas');
      wallAoCanvas.width = 128;
      wallAoCanvas.height = 96;
      const wactx = wallAoCanvas.getContext('2d')!;
      const wgrad = wactx.createRadialGradient(64, 48, 12, 64, 48, 58);
      wgrad.addColorStop(0, 'rgba(32,28,22,0.34)');
      wgrad.addColorStop(0.65, 'rgba(32,28,22,0.14)');
      wgrad.addColorStop(1, 'rgba(32,28,22,0)');
      wactx.fillStyle = wgrad;
      wactx.fillRect(0, 0, 128, 96);
      const wallAoTex = new THREE.CanvasTexture(wallAoCanvas);
      wallAoTex.colorSpace = THREE.SRGBColorSpace;
      const wallAoMat = new THREE.MeshStandardMaterial({
        map: wallAoTex,
        transparent: true,
        depthWrite: false,
        roughness: 1.0,
        metalness: 0.0,
        polygonOffset: true,
        polygonOffsetFactor: -1,
      });
      this.customDisposables.push(wallAoTex, wallAoMat);
      const wallAoGeo = new THREE.PlaneGeometry(0.92, 0.68);
      this.customDisposables.push(wallAoGeo);
      const wallAoMesh = new THREE.Mesh(wallAoGeo, wallAoMat);
      wallAoMesh.position.set(acX, acY - 0.02, acZFrontWall + 0.004);
      wallAoMesh.castShadow = false;
      wallAoMesh.receiveShadow = false;
      wallAoMesh.userData.__noCastShadow = true;
      wallAoMesh.userData.__skipAnimeOutline = true;
      this.exteriorGroup.add(wallAoMesh);

      // Wall-mounted steel L-brackets & black rubber isolator feet
      for (const lx of [acX - 0.24, acX + 0.24]) {
        addBoxMesh(this.exteriorGroup, 0.042, 0.34, 0.026, acBracketMat, lx, acY - 0.36, acZFrontWall + 0.013, true, true);
        addBoxMesh(this.exteriorGroup, 0.044, 0.032, 0.34, acBracketMat, lx, acY - 0.285, acZFrontWall + 0.17, true, true);
        const brDiag = addBoxMesh(this.exteriorGroup, 0.024, 0.024, 0.30, acBracketMat, lx, acY - 0.39, acZFrontWall + 0.125, false, false);
        brDiag.rotation.x = -0.78;
        // Rubber mounting foot block
        addBoxMesh(this.exteriorGroup, 0.056, 0.034, 0.24, acRubberMat, lx, acY - 0.258, acZCenter, false, true);
      }

      // Main weathered off-white condenser cabinet + subtle overhanging top lid cap
      addBoxMesh(this.exteriorGroup, 0.70, 0.49, acDepth, acCabinetMat, acX, acY, acZCenter, true, true);
      addBoxMesh(this.exteriorGroup, 0.72, 0.026, acDepth + 0.02, acCabinetMat, acX, acY + 0.252, acZCenter + 0.004, true, true);

      // Recessed dark fan cavity, angled fan blades, circular bezel ring & horizontal protective grille
      const fanX = acX - 0.11;
      const fanZ = acZCenter + acDepth * 0.5 + 0.006;
      const fanRecess = new THREE.Mesh(new THREE.CylinderGeometry(0.185, 0.185, 0.022, 18), acDarkMat);
      fanRecess.rotation.x = Math.PI * 0.5;
      fanRecess.position.set(fanX, acY - 0.005, fanZ);
      fanRecess.userData.__skipAnimeOutline = true;
      this.exteriorGroup.add(fanRecess);
      const fanHub = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.046, 0.028, 12), acGrilleWireMat);
      fanHub.rotation.x = Math.PI * 0.5;
      fanHub.position.set(fanX, acY - 0.005, fanZ + 0.006);
      this.exteriorGroup.add(fanHub);
      const bladeGeo = new THREE.BoxGeometry(0.145, 0.058, 0.008);
      this.customDisposables.push(bladeGeo);
      for (let bi = 0; bi < 3; bi++) {
        const ang = bi * ((Math.PI * 2) / 3) + 0.4;
        const bl = new THREE.Mesh(bladeGeo, acGrilleWireMat);
        bl.position.set(fanX + Math.cos(ang) * 0.092, acY - 0.005 + Math.sin(ang) * 0.092, fanZ + 0.005);
        bl.rotation.set(0.18, 0.12, ang + 0.2);
        this.exteriorGroup.add(bl);
      }
      const fanRing = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.011, 8, 22), acGrilleWireMat);
      fanRing.position.set(fanX, acY - 0.005, fanZ + 0.014);
      this.exteriorGroup.add(fanRing);
      for (let gi = -3; gi <= 3; gi++) {
        const gy = gi * 0.048;
        const halfLen = Math.sqrt(Math.max(0.01, 0.186 * 0.186 - gy * gy));
        addBoxMesh(this.exteriorGroup, halfLen * 2, 0.009, 0.009, acGrilleWireMat, fanX, acY - 0.005 + gy, fanZ + 0.016, false, false);
      }
      // Subtle vertical grille dividers
      for (const gx of [-0.075, 0.075]) {
        addBoxMesh(this.exteriorGroup, 0.008, 0.34, 0.008, acGrilleWireMat, fanX + gx, acY - 0.005, fanZ + 0.015, false, false);
      }

      // Side refrigerant valve cover & insulated ivory PVC conduit pipe running up the right edge
      addBoxMesh(this.exteriorGroup, 0.068, 0.19, 0.10, acCabinetMat, acX + 0.382, acY - 0.08, acZCenter - 0.04, true, true);
      const conduitCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(acX + 0.40, acY - 0.04, acZCenter - 0.04),
        new THREE.Vector3(acX + 0.445, acY + 0.06, acZFrontWall + 0.055),
        new THREE.Vector3(acX + 0.455, acY + 0.32, acZFrontWall + 0.042),
        new THREE.Vector3(acX + 0.455, 2.98, acZFrontWall + 0.042),
        new THREE.Vector3(acX + 0.455, 3.04, acZFrontWall + 0.002),
      ]);
      const conduitGeo = new THREE.TubeGeometry(conduitCurve, 18, 0.029, 8, false);
      this.customDisposables.push(conduitGeo);
      const conduitMesh = new THREE.Mesh(conduitGeo, pvcConduitMat);
      conduitMesh.castShadow = true;
      conduitMesh.receiveShadow = true;
      this.exteriorGroup.add(conduitMesh);
      // Wall clamp straps & round entry flange cap
      for (const cy of [2.30, 2.62, 2.90]) {
        addBoxMesh(this.exteriorGroup, 0.082, 0.024, 0.064, pvcClampMat, acX + 0.455, cy, acZFrontWall + 0.036, false, false);
      }
      const wallCap = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.058, 0.034, 10), pvcConduitMat);
      wallCap.rotation.x = Math.PI * 0.5;
      wallCap.position.set(acX + 0.455, 3.04, acZFrontWall + 0.017);
      this.exteriorGroup.add(wallCap);

      // Compact grey steel electric meter box with curved conduit tube tucked cleanly at the right-side stucco corner
      const meterMat = this.tex.solid('#7c848c', 0.50, 0.48);
      const meterHoodMat = this.tex.solid('#626970', 0.48, 0.54);
      const meterGlassMat = this.tex.solid('#263038', 0.24, 0.42);
      const meterX = 9.78;
      const meterY = 1.88;
      addBoxMesh(this.exteriorGroup, 0.22, 0.34, 0.11, meterMat, meterX, meterY, acZFrontWall + 0.055, true, true);
      addBoxMesh(this.exteriorGroup, 0.24, 0.032, 0.135, meterHoodMat, meterX, meterY + 0.175, acZFrontWall + 0.065, false, false);
      addBoxMesh(this.exteriorGroup, 0.13, 0.11, 0.014, meterGlassMat, meterX, meterY + 0.055, acZFrontWall + 0.111, false, false);
      addBoxMesh(this.exteriorGroup, 0.028, 0.052, 0.022, acBracketMat, meterX + 0.072, meterY - 0.075, acZFrontWall + 0.114, false, false);
      const meterPipeCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(meterX, meterY - 0.17, acZFrontWall + 0.048),
        new THREE.Vector3(meterX, meterY - 0.30, acZFrontWall + 0.032),
        new THREE.Vector3(meterX + 0.055, meterY - 0.44, acZFrontWall + 0.026),
        new THREE.Vector3(meterX + 0.065, 0.32, acZFrontWall + 0.026),
      ]);
      const meterPipeGeo = new THREE.TubeGeometry(meterPipeCurve, 14, 0.014, 7, false);
      this.customDisposables.push(meterPipeGeo);
      const meterPipe = new THREE.Mesh(meterPipeGeo, pvcClampMat);
      meterPipe.castShadow = true;
      this.exteriorGroup.add(meterPipe);
      for (const mcy of [1.22, 0.72]) {
        addBoxMesh(this.exteriorGroup, 0.046, 0.022, 0.036, acBracketMat, meterX + 0.065, mcy, acZFrontWall + 0.024, false, false);
      }
    }

    // --- 4. Realistic Recessed Dual-Track Sliding Exterior Windows + Awnings + Louvre Shutters ---
    // 1F front wide sliding window (Seating Room, 1.9x1.2m) — deep blue-charcoal glass over soft cream curtains
    this.addExteriorWindow(this.exteriorGroup, 5.2, 1.75, zp(-0.04), 1.9, 1.2, glassMat, alumMat, roofMat(2.1, 0.48), true, 'left', '#d9ccb4');
    // 2F Nobita front aluminum 2x2 sliding window (1.8x1.15m) — soft cream curtains behind dark reflective glass
    this.addExteriorWindow(this.exteriorGroup, 4.9, H_1F + 1.5, zp(0.96), 1.8, 1.15, glassMat, alumMat, roofMat(2.0, 0.46), true, 'left', '#cfc4ae');
    // 2F right side window (REF2) — recessed dual-pane sliding window
    this.addFramedSideWindow(
      this.exteriorGroup,
      7.2,
      H_1F + 1.5,
      zp(1.85),
      1.12,
      1.0,
      1,
      sideGlassMat,
      sashMat,
      sillShadowMat,
      { panes: 2 }
    );
    // 2F stair wing right window (REF2) — recessed framed window with mullion
    this.addFramedSideWindow(
      this.exteriorGroup,
      HOUSE_W,
      H_1F + 1.48,
      zp(5.6),
      0.74,
      0.92,
      1,
      sideGlassMat,
      sashMat,
      sillShadowMat,
      { panes: 1, horizontalMullion: true }
    );
    // 1F left wide engawa sliding glass patio doors — recessed dual-pane sliding doors
    this.addFramedSideWindow(
      this.exteriorGroup,
      0.0,
      1.26,
      zp(2.2),
      2.32,
      1.92,
      -1,
      sideGlassMat,
      sashMat,
      sillShadowMat,
      { panes: 2 }
    );

    // --- 5. Weathered Terracotta-Slate Standing-Seam Roofs, Solid Gables, Dark Soffits, Fascia, TV Antenna & Copper Gutters ---
    const r2HalfW = 3.6;
    const r2Overhang = 0.42;
    const r2ZFront = 0.64;
    const r2ZRear = 8.56;
    const r2D = r2ZRear - r2ZFront; // 7.92m
    const r2ZCenter = zp((r2ZFront + r2ZRear) * 0.5); // zp(4.6)
    const r2Peak = 1.7;
    const r2SlabT = 0.11;
    const r2SlopeAng = Math.atan2(r2Peak, r2HalfW);
    const r2Cos = Math.cos(r2SlopeAng);
    const r2Sin = Math.sin(r2SlopeAng);
    const r2Run = r2HalfW + r2Overhang;
    const r2SlopeDist = r2Run / r2Cos;

    // Tuck gable prism strictly below roof underside (>= 0.032m perp clearance) so zero coplanar faces fight
    addStuccoMesh(
      this.roofGroup,
      createGablePrismGeometry(r2HalfW * 2 - 0.16, r2Peak - 0.04, HOUSE_D - 1.0),
      3.6,
      H_2F,
      zp(1.0 + (HOUSE_D - 1.0) * 0.5)
    );
    addBoxMesh(this.roofGroup, 0.68, 0.24, 0.08, this.tex.getMaterial('louverWood', 0.68, 0.24), 3.6, H_2F + 0.98, zp(0.96));

    // Roof slabs start 0.025m downslope from peak (covered by ridge cap) & stop inside horizontal fascia
    const r2SlabLen = r2SlopeDist - 0.02;
    const r2SlabS = 0.025 + r2SlabLen * 0.5;
    const r2SlabX = r2SlabS * r2Cos;
    const r2SlabY = H_2F + r2Peak - r2SlabS * r2Sin;
    const roof2L = addBoxMesh(
      this.roofGroup,
      r2SlabLen,
      r2SlabT,
      r2D,
      roofMat(r2D, r2SlabLen),
      3.6 - r2SlabX - r2SlabT * 0.5 * r2Sin,
      r2SlabY + r2SlabT * 0.5 * r2Cos,
      r2ZCenter
    );
    roof2L.rotation.z = r2SlopeAng;
    const roof2R = addBoxMesh(
      this.roofGroup,
      r2SlabLen,
      r2SlabT,
      r2D,
      roofMat(r2D, r2SlabLen),
      3.6 + r2SlabX + r2SlabT * 0.5 * r2Sin,
      r2SlabY + r2SlabT * 0.5 * r2Cos,
      r2ZCenter
    );
    roof2R.rotation.z = -r2SlopeAng;
    // Ridge cap spans 0.10m proud of roof front/rear (0.04m proud of bargeboards) and sits cleanly above peak
    addBoxMesh(
      this.roofGroup,
      0.24,
      0.15,
      r2D + 0.20,
      ridgeMat,
      3.6,
      H_2F + r2Peak + r2SlabT / r2Cos + 0.065,
      r2ZCenter
    );

    // Front & rear bargeboard fascia (sleek weathered timber flush to roof edge) + integrated terracotta rake cap
    const r2FasciaLen = r2SlabLen + 0.02;
    const r2FasciaS = r2SlabS;
    const r2FasciaX = r2FasciaS * r2Cos;
    const r2FasciaY = H_2F + r2Peak - r2FasciaS * r2Sin;
    const r2FasciaH = r2SlabT + 0.07;
    const r2FasciaN = r2SlabT * 0.5 - 0.03;
    const r2CapN = r2SlabT - 0.004;
    for (const fz of [zp(r2ZFront - 0.004), zp(r2ZRear + 0.004)]) {
      const fL = addBoxMesh(
        this.roofGroup,
        r2FasciaLen,
        r2FasciaH,
        0.068,
        fasciaMat,
        3.6 - r2FasciaX - r2FasciaN * r2Sin,
        r2FasciaY + r2FasciaN * r2Cos,
        fz
      );
      fL.rotation.z = r2SlopeAng;
      const cL = addBoxMesh(
        this.roofGroup,
        r2FasciaLen + 0.01,
        0.038,
        0.08,
        rakeCapMat,
        3.6 - r2FasciaX - r2CapN * r2Sin,
        r2FasciaY + r2CapN * r2Cos,
        fz
      );
      cL.rotation.z = r2SlopeAng;
      const fR = addBoxMesh(
        this.roofGroup,
        r2FasciaLen,
        r2FasciaH,
        0.068,
        fasciaMat,
        3.6 + r2FasciaX + r2FasciaN * r2Sin,
        r2FasciaY + r2FasciaN * r2Cos,
        fz
      );
      fR.rotation.z = -r2SlopeAng;
      const cR = addBoxMesh(
        this.roofGroup,
        r2FasciaLen + 0.01,
        0.038,
        0.08,
        rakeCapMat,
        3.6 + r2FasciaX + r2CapN * r2Sin,
        r2FasciaY + r2CapN * r2Cos,
        fz
      );
      cR.rotation.z = -r2SlopeAng;
    }
    // Recessed dark sloped soffits (strictly 0.035m below roof underside, tucked well behind bargeboard front/rear faces)
    const r2SoffitLen = r2SlopeDist - 0.02;
    const r2SoffitS = 0.04 + r2SoffitLen * 0.5;
    const r2SoffitX = r2SoffitS * r2Cos;
    const r2SoffitY = H_2F + r2Peak - r2SoffitS * r2Sin;
    const r2SoffitN = -0.055;
    for (const [sz, sd] of [
      [zp(0.855), 0.39],
      [zp(8.445), 0.19],
    ] as Array<[number, number]>) {
      const sL = addBoxMesh(
        this.roofGroup,
        r2SoffitLen,
        0.04,
        sd,
        soffitMat,
        3.6 - r2SoffitX - r2SoffitN * r2Sin,
        r2SoffitY + r2SoffitN * r2Cos,
        sz,
        false,
        false
      );
      sL.rotation.z = r2SlopeAng;
      const sR = addBoxMesh(
        this.roofGroup,
        r2SoffitLen,
        0.04,
        sd,
        soffitMat,
        3.6 + r2SoffitX + r2SoffitN * r2Sin,
        r2SoffitY + r2SoffitN * r2Cos,
        sz,
        false,
        false
      );
      sR.rotation.z = -r2SlopeAng;
    }
    // Horizontal side eave soffit & fascia along left (snug flush to roof edge) and right (stopped clear of east wing)
    const r2EaveY = H_2F - r2Overhang * (r2Peak / r2HalfW);
    const r2EaveEdgeX = r2Overhang + r2SlabT * r2Sin;
    addBoxMesh(
      this.roofGroup,
      r2Overhang + 0.04,
      0.04,
      r2D - 0.04,
      soffitMat,
      -r2Overhang * 0.5,
      r2EaveY - 0.055,
      r2ZCenter,
      false,
      false
    );
    addBoxMesh(
      this.roofGroup,
      0.065,
      0.15,
      r2D - 0.02,
      fasciaMat,
      -r2EaveEdgeX - 0.01,
      r2EaveY + 0.02,
      r2ZCenter
    );
    addBoxMesh(
      this.roofGroup,
      r2Overhang + 0.04,
      0.04,
      1.66,
      soffitMat,
      7.2 + r2Overhang * 0.5,
      r2EaveY - 0.055,
      zp(1.49),
      false,
      false
    );
    addBoxMesh(
      this.roofGroup,
      0.065,
      0.15,
      1.66,
      fasciaMat,
      7.2 + r2EaveEdgeX + 0.01,
      r2EaveY + 0.02,
      zp(1.49)
    );

    // 2F Secondary East Wing Roof — watertight sloped stucco upper wall + dark soffits + eave fascia
    const eastAng = 0.26;
    const eastCos = Math.cos(eastAng);
    const eastSin = Math.sin(eastAng);
    const eastTan = Math.tan(eastAng);
    const eastLeftX = 7.06;
    const eastWallLeftX = 7.20; // flush with 2F main volume seam so zero rear overlap with gable2F
    const eastWallRightX = HOUSE_W; // 10.0
    const eastOverhang = 0.40;
    const eastEaveX = eastWallRightX + eastOverhang;
    const eastWallD = HOUSE_D - 2.6; // 5.8 (zPlan 2.6..8.4)
    const eastZFront = 2.40;
    const eastZRear = 8.60;
    const eastRoofD = eastZRear - eastZFront; // 6.20
    const eastZCenter = zp((eastZFront + eastZRear) * 0.5); // zp(5.5)
    const eastSlabT = 0.11;
    const eastRightTopY = H_2F + 0.20;
    const eastLeftTopY = eastRightTopY + (eastWallRightX - eastLeftX) * eastTan;
    const eastEaveUnderY = eastRightTopY - eastOverhang * eastTan;

    // Solid closed stucco upper wall/gable tucked >= 0.035m below r2East underside (zero coplanar seams!)
    const eastWallW = eastWallRightX - eastWallLeftX;
    const eastWallLeftTopY = eastRightTopY + (eastWallRightX - eastWallLeftX) * eastTan;
    addStuccoMesh(
      this.roofGroup,
      createSlopeWallGeometry(eastWallW, eastWallLeftTopY - H_2F - 0.04, eastRightTopY - H_2F - 0.04, eastWallD),
      (eastWallLeftX + eastWallRightX) * 0.5,
      H_2F,
      eastZCenter
    );

    const eastRoofLen = (eastEaveX - eastLeftX) / eastCos + 0.01;
    const eastMidX = (eastLeftX + eastEaveX) * 0.5;
    const eastMidUnderY = eastRightTopY + (eastWallRightX - eastMidX) * eastTan;
    const r2East = addBoxMesh(
      this.roofGroup,
      eastRoofLen,
      eastSlabT,
      eastRoofD,
      roofMat(eastRoofD, eastRoofLen),
      eastMidX + eastSlabT * 0.5 * eastSin,
      eastMidUnderY + eastSlabT * 0.5 * eastCos,
      eastZCenter
    );
    r2East.rotation.z = -eastAng;
    addBoxMesh(
      this.roofGroup,
      0.22,
      0.15,
      eastRoofD + 0.18,
      ridgeMat,
      eastLeftX,
      eastLeftTopY + eastSlabT / eastCos + 0.055,
      eastZCenter
    );

    // Front & rear sloped bargeboard fascia (sleek weathered timber flush to roof edge) + integrated terracotta rake cap
    const eastFasciaLen = eastRoofLen + 0.02;
    const eastFasciaH = eastSlabT + 0.07;
    const eastFasciaN = eastSlabT * 0.5 - 0.03;
    const eastCapN = eastSlabT - 0.004;
    for (const fz of [zp(eastZFront - 0.004), zp(eastZRear + 0.004)]) {
      const eF = addBoxMesh(
        this.roofGroup,
        eastFasciaLen,
        eastFasciaH,
        0.068,
        fasciaMat,
        eastMidX + eastFasciaN * eastSin,
        eastMidUnderY + eastFasciaN * eastCos,
        fz
      );
      eF.rotation.z = -eastAng;
      const eCap = addBoxMesh(
        this.roofGroup,
        eastFasciaLen + 0.01,
        0.038,
        0.08,
        rakeCapMat,
        eastMidX + eastCapN * eastSin,
        eastMidUnderY + eastCapN * eastCos,
        fz
      );
      eCap.rotation.z = -eastAng;
    }
    const eastSoffitN = -0.055;
    for (const sz of [zp(eastZFront + 0.13), zp(eastZRear - 0.13)]) {
      const eS = addBoxMesh(
        this.roofGroup,
        eastRoofLen - 0.02,
        0.04,
        0.22,
        soffitMat,
        eastMidX + eastSoffitN * eastSin,
        eastMidUnderY + eastSoffitN * eastCos,
        sz,
        false,
        false
      );
      eS.rotation.z = -eastAng;
    }
    addBoxMesh(
      this.roofGroup,
      eastOverhang + 0.04,
      0.04,
      eastRoofD - 0.04,
      soffitMat,
      eastWallRightX + eastOverhang * 0.5,
      eastEaveUnderY - 0.055,
      eastZCenter,
      false,
      false
    );
    addBoxMesh(
      this.roofGroup,
      0.065,
      0.145,
      eastRoofD - 0.02,
      fasciaMat,
      eastEaveX + 0.015,
      eastEaveUnderY + 0.015,
      eastZCenter
    );

    // 1F Front-Gable Hisashi Roof (REF1 & REF2) — cleanly separated gable, roof, fascia & dark soffits
    const hHalfW = 3.6;
    const hOverhang = 0.40;
    const hPeak = 1.18;
    const hBaseY = H_1F - 0.08;
    const hSlabT = 0.10;
    const hSlopeAng = Math.atan2(hPeak, hHalfW);
    const hCos = Math.cos(hSlopeAng);
    const hSin = Math.sin(hSlopeAng);
    const hRun = hHalfW + hOverhang;
    const hSlopeDist = hRun / hCos;
    const hZFront = -0.50;
    const hZRear = 1.80;
    const hRoofD = hZRear - hZFront; // 2.30
    const hZCenter = zp((hZFront + hZRear) * 0.5); // zp(0.65)
    addStuccoMesh(
      this.roofGroup,
      createGablePrismGeometry(hHalfW * 2 - 0.16, hPeak - 0.04, 1.55),
      4.9,
      hBaseY,
      zp(0.75)
    );
    addBoxMesh(this.roofGroup, 0.58, 0.2, 0.08, this.tex.getMaterial('louverWood', 0.58, 0.2), 4.9, H_1F + 0.56, zp(-0.04));

    const hSlabLen = hSlopeDist - 0.02;
    const hSlabS = 0.025 + hSlabLen * 0.5;
    const hSlabX = hSlabS * hCos;
    const hSlabY = hBaseY + hPeak - hSlabS * hSin;
    const hisashiL = addBoxMesh(
      this.roofGroup,
      hSlabLen,
      hSlabT,
      hRoofD,
      roofMat(hRoofD, hSlabLen),
      4.9 - hSlabX - hSlabT * 0.5 * hSin,
      hSlabY + hSlabT * 0.5 * hCos,
      hZCenter
    );
    hisashiL.rotation.z = hSlopeAng;
    const hisashiR = addBoxMesh(
      this.roofGroup,
      hSlabLen,
      hSlabT,
      hRoofD,
      roofMat(hRoofD, hSlabLen),
      4.9 + hSlabX + hSlabT * 0.5 * hSin,
      hSlabY + hSlabT * 0.5 * hCos,
      hZCenter
    );
    hisashiR.rotation.z = -hSlopeAng;
    addBoxMesh(
      this.roofGroup,
      0.22,
      0.14,
      hRoofD + 0.18,
      ridgeMat,
      4.9,
      hBaseY + hPeak + hSlabT / hCos + 0.06,
      hZCenter
    );
    const hFasciaLen = hSlabLen + 0.02;
    const hFasciaS = hSlabS;
    const hFasciaX = hFasciaS * hCos;
    const hFasciaY = hBaseY + hPeak - hFasciaS * hSin;
    const hFasciaH = hSlabT + 0.07;
    const hFasciaN = hSlabT * 0.5 - 0.03;
    const hCapN = hSlabT - 0.004;
    const hFasciaL = addBoxMesh(
      this.roofGroup,
      hFasciaLen,
      hFasciaH,
      0.068,
      fasciaMat,
      4.9 - hFasciaX - hFasciaN * hSin,
      hFasciaY + hFasciaN * hCos,
      zp(hZFront - 0.004)
    );
    hFasciaL.rotation.z = hSlopeAng;
    const hCapL = addBoxMesh(
      this.roofGroup,
      hFasciaLen + 0.01,
      0.038,
      0.08,
      rakeCapMat,
      4.9 - hFasciaX - hCapN * hSin,
      hFasciaY + hCapN * hCos,
      zp(hZFront - 0.004)
    );
    hCapL.rotation.z = hSlopeAng;
    const hFasciaR = addBoxMesh(
      this.roofGroup,
      hFasciaLen,
      hFasciaH,
      0.068,
      fasciaMat,
      4.9 + hFasciaX + hFasciaN * hSin,
      hFasciaY + hFasciaN * hCos,
      zp(hZFront - 0.004)
    );
    hFasciaR.rotation.z = -hSlopeAng;
    const hCapR = addBoxMesh(
      this.roofGroup,
      hFasciaLen + 0.01,
      0.038,
      0.08,
      rakeCapMat,
      4.9 + hFasciaX + hCapN * hSin,
      hFasciaY + hCapN * hCos,
      zp(hZFront - 0.004)
    );
    hCapR.rotation.z = -hSlopeAng;
    const hSoffitLen = hSlopeDist - 0.02;
    const hSoffitS = 0.04 + hSoffitLen * 0.5;
    const hSoffitX = hSoffitS * hCos;
    const hSoffitY = hBaseY + hPeak - hSoffitS * hSin;
    const hSoffitN = -0.055;
    const hSoffitL = addBoxMesh(
      this.roofGroup,
      hSoffitLen,
      0.04,
      0.48,
      soffitMat,
      4.9 - hSoffitX - hSoffitN * hSin,
      hSoffitY + hSoffitN * hCos,
      zp(-0.24),
      false,
      false
    );
    hSoffitL.rotation.z = hSlopeAng;
    const hSoffitR = addBoxMesh(
      this.roofGroup,
      hSoffitLen,
      0.04,
      0.48,
      soffitMat,
      4.9 + hSoffitX + hSoffitN * hSin,
      hSoffitY + hSoffitN * hCos,
      zp(-0.24),
      false,
      false
    );
    hSoffitR.rotation.z = -hSlopeAng;

    const frontEaveL = addBoxMesh(this.roofGroup, 2.2, 0.09, 1.5, roofMat(2.2, 1.5), 0.75, H_1F + 0.04, zp(0.55));
    frontEaveL.rotation.x = 0.26;
    const frontEaveR = addBoxMesh(this.roofGroup, 2.90, 0.10, 2.30, roofMat(2.90, 2.30), 8.68, H_1F + 0.06, zp(1.55));
    frontEaveR.rotation.z = -0.24;
    // Stucco infill wedge tucked strictly below frontEaveR underside and clear of 2F wing front face
    addStuccoMesh(
      this.roofGroup,
      createSlopeWallGeometry(1.48, 0.33, 0.01, 2.12),
      7.95,
      H_1F - 0.01,
      zp(1.50)
    );
    const fEaveRFascia = addBoxMesh(this.roofGroup, 2.92, 0.15, 0.068, fasciaMat, 8.68, H_1F + 0.035, zp(0.398));
    fEaveRFascia.rotation.z = -0.24;
    const fEaveRCap = addBoxMesh(this.roofGroup, 2.93, 0.036, 0.08, rakeCapMat, 8.69, H_1F + 0.106, zp(0.398));
    fEaveRCap.rotation.z = -0.24;
    const fEaveRSoffit = addBoxMesh(this.roofGroup, 2.86, 0.04, 0.26, soffitMat, 8.68, H_1F - 0.035, zp(0.55), false, false);
    fEaveRSoffit.rotation.z = -0.24;
    addBoxMesh(this.roofGroup, 0.18, 0.13, 2.44, ridgeMat, 7.26, H_1F + 0.44, zp(1.55));
    addBoxMesh(this.roofGroup, 0.065, 0.15, 2.26, fasciaMat, 10.105, H_1F - 0.285, zp(1.55));

    // Rooftop TV Antenna (REF1)
    const antMat = this.tex.solid('#55606e', 0.35, 0.72);
    addBoxMesh(this.roofGroup, 0.04, 1.55, 0.04, antMat, 2.6, H_2F + r2Peak + 0.72, zp(2.6), false, false);
    addBoxMesh(this.roofGroup, 0.03, 0.03, 1.35, antMat, 2.6, H_2F + r2Peak + 1.35, zp(2.6), false, false);
    for (let ai = -2; ai <= 2; ai++) {
      addBoxMesh(this.roofGroup, 0.88 - Math.abs(ai) * 0.1, 0.02, 0.02, antMat, 2.6, H_2F + r2Peak + 1.35, zp(2.6 + ai * 0.28), false, false);
    }

    // Weathered Copper Gutters & Downspouts (hugging refined fascia outer faces cleanly!)
    addBoxMesh(this.roofGroup, 0.075, 0.075, r2D - 0.06, copperMat, -r2EaveEdgeX - 0.078, r2EaveY - 0.035, r2ZCenter);
    addBoxMesh(this.roofGroup, 0.075, 0.075, 1.62, copperMat, 7.2 + r2EaveEdgeX + 0.078, r2EaveY - 0.035, zp(1.49));
    addBoxMesh(this.roofGroup, 0.075, 0.075, eastRoofD - 0.06, copperMat, eastEaveX + 0.082, eastEaveUnderY - 0.035, eastZCenter);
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

    // Grounded Japanese residential curb planter clusters (weathered terracotta + muted slate-blue ceramic + contact AO decal)
    // Placed flush on top of the concrete apron (y = 0.036), tucked snugly against the wall base (zero floating/clipping!)
    const apronTopY = 0.036;
    const makeTerracottaMat = () => {
      const c = document.createElement('canvas');
      c.width = 128;
      c.height = 128;
      const ctx = c.getContext('2d')!;
      ctx.fillStyle = '#a95d41';
      ctx.fillRect(0, 0, 128, 128);
      // Damp darkened base & subtle pale mineral efflorescence band near rim
      const g = ctx.createLinearGradient(0, 0, 0, 128);
      g.addColorStop(0.0, 'rgba(218,198,176,0.22)');
      g.addColorStop(0.22, 'rgba(218,198,176,0.0)');
      g.addColorStop(0.68, 'rgba(72,40,28,0.0)');
      g.addColorStop(1.0, 'rgba(54,32,22,0.42)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 128, 128);
      for (let i = 0; i < 220; i++) {
        const px = Math.abs((Math.sin(i * 61.3) * 43758.5) % 1) * 128;
        const py = Math.abs((Math.cos(i * 113.7) * 43758.5) % 1) * 128;
        ctx.fillStyle = i % 3 === 0 ? 'rgba(226,204,180,0.16)' : 'rgba(68,38,24,0.16)';
        ctx.fillRect(px, py, 2 + (i % 4), 2 + (i % 3));
      }
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.needsUpdate = true;
      const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.92, metalness: 0.0 });
      this.customDisposables.push(tex, mat);
      return mat;
    };
    const terracottaMat = makeTerracottaMat();
    const slateCeramicMat = this.tex.solid('#4e6678', 0.36, 0.06);
    const potSoilMat = this.tex.solid('#2f2116', 0.98);
    const potLeafA = new THREE.MeshStandardMaterial({ color: '#334e2a', roughness: 0.92, metalness: 0, side: THREE.DoubleSide });
    const potLeafB = new THREE.MeshStandardMaterial({ color: '#4d6a3c', roughness: 0.92, metalness: 0, side: THREE.DoubleSide });
    const potLeafDark = new THREE.MeshStandardMaterial({ color: '#2b4226', roughness: 0.94, metalness: 0, side: THREE.DoubleSide });
    const weedMatA = new THREE.MeshStandardMaterial({ color: '#465e39', roughness: 0.96, metalness: 0, side: THREE.DoubleSide });
    const weedMatB = new THREE.MeshStandardMaterial({ color: '#587046', roughness: 0.96, metalness: 0, side: THREE.DoubleSide });
    const bloomMat = new THREE.MeshStandardMaterial({ color: '#e6a0b2', roughness: 0.88, metalness: 0, side: THREE.DoubleSide });
    const budCreamMat = new THREE.MeshStandardMaterial({ color: '#ece6d4', roughness: 0.86, metalness: 0, side: THREE.DoubleSide });
    this.customDisposables.push(potLeafA, potLeafB, potLeafDark, weedMatA, weedMatB, bloomMat, budCreamMat);

    // Subtle damp/dirt contact AO decal texture (symmetric radial footprint so orientation is exact on all walls!)
    const makePotAoMat = () => {
      const c = document.createElement('canvas');
      c.width = 128;
      c.height = 128;
      const ctx = c.getContext('2d')!;
      ctx.clearRect(0, 0, 128, 128);
      const g = ctx.createRadialGradient(64, 64, 14, 64, 64, 60);
      g.addColorStop(0.0, 'rgba(24,20,14,0.62)');
      g.addColorStop(0.52, 'rgba(38,32,24,0.34)');
      g.addColorStop(0.82, 'rgba(48,40,30,0.12)');
      g.addColorStop(1.0, 'rgba(48,40,30,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 128, 128);
      // Fine soil/grit flecks hugging saucer base
      for (let i = 0; i < 65; i++) {
        const ang = i * 2.39996;
        const rad = 24 + ((i * 19) % 30);
        const dx = 64 + Math.cos(ang) * rad;
        const dy = 64 + Math.sin(ang) * rad;
        ctx.fillStyle = i % 2 === 0 ? 'rgba(54,42,28,0.36)' : 'rgba(30,26,18,0.28)';
        ctx.fillRect(dx, dy, 2 + (i % 3), 2);
      }
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.needsUpdate = true;
      const mat = new THREE.MeshStandardMaterial({
        map: tex,
        transparent: true,
        depthWrite: false,
        roughness: 1.0,
        metalness: 0.0,
        polygonOffset: true,
        polygonOffsetFactor: -1,
      });
      this.customDisposables.push(tex, mat);
      return mat;
    };
    const potAoMat = makePotAoMat();
    const bigAoGeo = new THREE.PlaneGeometry(0.36, 0.34);
    bigAoGeo.rotateX(-Math.PI * 0.5);
    const smallAoGeo = new THREE.PlaneGeometry(0.28, 0.26);
    smallAoGeo.rotateX(-Math.PI * 0.5);
    const bridgeAoGeo = new THREE.PlaneGeometry(0.46, 0.24);
    bridgeAoGeo.rotateX(-Math.PI * 0.5);

    const saucerGeo = new THREE.CylinderGeometry(0.118, 0.104, 0.022, 12);
    const potGeo = new THREE.CylinderGeometry(0.128, 0.088, 0.225, 12);
    const potLipGeo = new THREE.CylinderGeometry(0.140, 0.130, 0.038, 12);
    const soilGeo = new THREE.CylinderGeometry(0.116, 0.120, 0.026, 10);
    // Smaller squat muted slate-blue ceramic planter geometries
    const blueSaucerGeo = new THREE.CylinderGeometry(0.086, 0.076, 0.018, 12);
    const bluePotGeo = new THREE.CylinderGeometry(0.094, 0.072, 0.145, 12);
    const blueLipGeo = new THREE.CylinderGeometry(0.100, 0.094, 0.028, 12);
    const blueSoilGeo = new THREE.CylinderGeometry(0.084, 0.088, 0.022, 10);

    const leafBladeGeo = createCurvedLeafBladeGeometry(0.22, 0.068, 0.10);
    const leafInnerGeo = createCurvedLeafBladeGeometry(0.15, 0.054, 0.125);
    const blueLeafGeo = createCurvedLeafBladeGeometry(0.135, 0.044, 0.075);
    const petalGeo = createCurvedLeafBladeGeometry(0.042, 0.030, 0.012);
    const weedBladeGeo = createCurvedLeafBladeGeometry(0.12, 0.028, 0.075);
    this.customDisposables.push(
      bigAoGeo, smallAoGeo, bridgeAoGeo, saucerGeo, potGeo, potLipGeo, soilGeo,
      blueSaucerGeo, bluePotGeo, blueLipGeo, blueSoilGeo,
      leafBladeGeo, leafInnerGeo, blueLeafGeo, petalGeo, weedBladeGeo
    );

    const addCurbPlanterCluster = (
      ax: number,
      azPlan: number,
      alongAxis: 'x' | 'z',
      wallOutSign: 1 | -1,
      variant: number,
      withBloom: boolean
    ) => {
      const side = variant % 2 === 0 ? 1 : -1;
      const dx = alongAxis === 'x' ? 0.24 * side : -wallOutSign * 0.022;
      const dzP = alongAxis === 'x' ? -wallOutSign * 0.022 : 0.24 * side;

      const worldZ = zp(azPlan);
      const secX = ax + dx;
      const secWorldZ = zp(azPlan + dzP);

      // Damp/dirt contact AO decals directly beneath both pots plus soft bridging shadow toward the wall base
      const aoBig = new THREE.Mesh(bigAoGeo, potAoMat);
      aoBig.position.set(ax, apronTopY + 0.0025, worldZ);
      aoBig.castShadow = false;
      aoBig.receiveShadow = false;
      aoBig.userData.__noCastShadow = true;
      aoBig.userData.__skipAnimeOutline = true;
      this.compoundGroup.add(aoBig);

      const aoSmall = new THREE.Mesh(smallAoGeo, potAoMat);
      aoSmall.position.set(secX, apronTopY + 0.0028, secWorldZ);
      aoSmall.castShadow = false;
      aoSmall.receiveShadow = false;
      aoSmall.userData.__noCastShadow = true;
      aoSmall.userData.__skipAnimeOutline = true;
      this.compoundGroup.add(aoSmall);

      const aoBridge = new THREE.Mesh(bridgeAoGeo, potAoMat);
      const wallBias = -wallOutSign * 0.032;
      aoBridge.position.set(
        (ax + secX) * 0.5 + (alongAxis === 'z' ? wallBias : 0),
        apronTopY + 0.002,
        (worldZ + secWorldZ) * 0.5 + (alongAxis === 'x' ? -wallBias : 0)
      );
      if (alongAxis === 'z') aoBridge.rotation.y = Math.PI * 0.5;
      aoBridge.castShadow = false;
      aoBridge.receiveShadow = false;
      aoBridge.userData.__noCastShadow = true;
      aoBridge.userData.__skipAnimeOutline = true;
      this.compoundGroup.add(aoBridge);

      // Primary weathered terracotta pot seated flush on apronTopY
      const saucer = new THREE.Mesh(saucerGeo, terracottaMat);
      saucer.position.set(ax, apronTopY + 0.011, worldZ);
      saucer.receiveShadow = true;
      this.compoundGroup.add(saucer);

      const pot = new THREE.Mesh(potGeo, terracottaMat);
      pot.position.set(ax, apronTopY + 0.018 + 0.1125, worldZ);
      pot.castShadow = true;
      pot.receiveShadow = true;
      this.compoundGroup.add(pot);

      const lip = new THREE.Mesh(potLipGeo, terracottaMat);
      lip.position.set(ax, apronTopY + 0.018 + 0.214, worldZ);
      lip.castShadow = true;
      this.compoundGroup.add(lip);

      const soil = new THREE.Mesh(soilGeo, potSoilMat);
      soil.position.set(ax, apronTopY + 0.018 + 0.228, worldZ);
      this.compoundGroup.add(soil);

      // Layered botanical foliage: 7 outer arched blades + 4 inner upright blades
      for (let li = 0; li < 11; li++) {
        const isInner = li >= 7;
        const leaf = new THREE.Mesh(
          isInner ? leafInnerGeo : leafBladeGeo,
          isInner ? potLeafB : li % 2 === 0 ? potLeafA : potLeafDark
        );
        leaf.position.set(ax, apronTopY + 0.252, worldZ);
        leaf.rotation.set(
          isInner ? -0.42 : -0.14 - (li % 2) * 0.08,
          ((isInner ? li - 7 : li) / (isInner ? 4 : 7)) * Math.PI * 2 + variant * 0.8,
          0
        );
        leaf.castShadow = true;
        this.compoundGroup.add(leaf);
      }

      if (withBloom) {
        for (let p = 0; p < 4; p++) {
          const pet = new THREE.Mesh(petalGeo, bloomMat);
          pet.position.set(ax + 0.024, apronTopY + 0.42, worldZ - 0.012);
          pet.rotation.set(0.24, p * (Math.PI * 0.5) + variant, 0);
          this.compoundGroup.add(pet);
        }
      }

      // Secondary smaller muted slate-blue ceramic planter tucked snugly beside the terracotta pot
      const bSaucer = new THREE.Mesh(blueSaucerGeo, slateCeramicMat);
      bSaucer.position.set(secX, apronTopY + 0.009, secWorldZ);
      bSaucer.receiveShadow = true;
      this.compoundGroup.add(bSaucer);

      const bPot = new THREE.Mesh(bluePotGeo, slateCeramicMat);
      bPot.position.set(secX, apronTopY + 0.016 + 0.0725, secWorldZ);
      bPot.castShadow = true;
      bPot.receiveShadow = true;
      this.compoundGroup.add(bPot);

      const bLip = new THREE.Mesh(blueLipGeo, slateCeramicMat);
      bLip.position.set(secX, apronTopY + 0.016 + 0.142, secWorldZ);
      bLip.castShadow = true;
      this.compoundGroup.add(bLip);

      const bSoil = new THREE.Mesh(blueSoilGeo, potSoilMat);
      bSoil.position.set(secX, apronTopY + 0.016 + 0.152, secWorldZ);
      this.compoundGroup.add(bSoil);

      for (let bi = 0; bi < 7; bi++) {
        const bLeaf = new THREE.Mesh(blueLeafGeo, bi % 2 === 0 ? potLeafB : potLeafA);
        bLeaf.position.set(secX, apronTopY + 0.172, secWorldZ);
        bLeaf.rotation.set(-0.22 - (bi % 3) * 0.12, (bi / 7) * Math.PI * 2 + variant * 1.3, 0);
        bLeaf.castShadow = true;
        this.compoundGroup.add(bLeaf);
      }
      if (!withBloom) {
        for (let p = 0; p < 3; p++) {
          const bud = new THREE.Mesh(petalGeo, budCreamMat);
          bud.scale.setScalar(0.75);
          bud.position.set(secX - 0.016, apronTopY + 0.285, secWorldZ + 0.01);
          bud.rotation.set(0.32, p * ((Math.PI * 2) / 3) + variant, 0);
          this.compoundGroup.add(bud);
        }
      }
    };

    const addWallBaseWeed = (wx: number, wzPlan: number, idx: number) => {
      const wz = zp(wzPlan);
      for (let b = 0; b < 3; b++) {
        const blade = new THREE.Mesh(weedBladeGeo, (idx + b) % 2 === 0 ? weedMatA : weedMatB);
        blade.position.set(wx + (b - 1) * 0.04, apronTopY + 0.002, wz);
        blade.rotation.set(-0.22, idx * 1.1 + b * 2.05, 0);
        this.compoundGroup.add(blade);
      }
    };

    // Tucked snugly against the front wall base (wall outer face at cFrontZ - 0.12; apron extends to cFrontZ - 0.43)
    for (const [idx, px] of [-2.2, 0.5, 3.4, 6.2, 10.8].entries()) {
      addCurbPlanterCluster(px, cFrontZ - 0.275, 'x', -1, idx, idx % 2 === 0);
    }
    for (let x = cMinX + 0.8; x <= cMaxX - 0.8; x += 1.45) {
      if (x > 7.4 && x < 9.8) continue;
      addWallBaseWeed(x, cFrontZ - 0.18, Math.round(x * 3));
    }
    for (const [idx, pz] of [-1.4, 2.2, 6.0, 9.8, 13.0].entries()) {
      addCurbPlanterCluster(cMinX - 0.275, pz, 'z', -1, idx + 1, idx % 2 === 1);
      addCurbPlanterCluster(cMaxX + 0.275, pz + 0.5, 'z', 1, idx + 2, idx % 2 === 0);
    }
    for (let pz = cFrontZ + 1.1; pz <= cBackZ - 1.1; pz += 1.75) {
      addWallBaseWeed(cMinX - 0.18, pz, Math.round(pz * 2));
      addWallBaseWeed(cMaxX + 0.18, pz + 0.35, Math.round(pz * 2 + 5));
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
    const yardGrassMat = this.mats ? this.mats.grassGround('#567342') : this.tex.solid('#567342', 0.95);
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
      new THREE.MeshStandardMaterial({ color: '#415b33', roughness: 0.92, metalness: 0, side: THREE.DoubleSide }),
      new THREE.MeshStandardMaterial({ color: '#516c3e', roughness: 0.90, metalness: 0, side: THREE.DoubleSide }),
      new THREE.MeshStandardMaterial({ color: '#617d4b', roughness: 0.90, metalness: 0, side: THREE.DoubleSide }),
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
      // Subtle vertical canopy gradient: shaded lower olive base -> soft forest-sage upper tips
      const grad = ctx.createLinearGradient(0, 0, 0, 256);
      grad.addColorStop(0.0, bright);
      grad.addColorStop(0.52, mid);
      grad.addColorStop(1.0, dark);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 256, 256);

      // Soft translucent foliage depth puffs (no crisp camo blobs!)
      for (let i = 0; i < 160; i++) {
        const x = Math.abs((Math.sin(i * 53.7 + 1.3) * 43758.5) % 1) * 256;
        const y = Math.abs((Math.cos(i * 119.1 + 0.7) * 43758.5) % 1) * 256;
        const r = 10 + (i % 5) * 4.5;
        const isUpper = y < 120;
        ctx.fillStyle = i % 3 === 0 ? dark : isUpper ? bright : mid;
        ctx.globalAlpha = 0.14 + (i % 4) * 0.04;
        for (const ox of [-256, 0, 256]) {
          if (x + ox + r < 0 || x + ox - r > 256) continue;
          ctx.beginPath();
          ctx.arc(x + ox, y, r, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Fine overlapping directional leaf flecks for subtle organic texture
      for (let i = 0; i < 640; i++) {
        const x = Math.abs((Math.sin(i * 91.7 + 2.1) * 43758.5) % 1) * 256;
        const y = Math.abs((Math.cos(i * 173.3 + 4.9) * 43758.5) % 1) * 256;
        const ang = (i * 1.9) % (Math.PI * 2);
        const rx = 3.2 + (i % 4) * 1.0;
        const ry = 1.6 + (i % 3) * 0.55;
        const toneRoll = (i + Math.floor((1 - y / 256) * 2)) % 5;
        ctx.fillStyle = toneRoll === 0 ? dark : toneRoll >= 3 ? bright : mid;
        ctx.globalAlpha = 0.28 + (i % 3) * 0.09;
        for (const ox of [-256, 0, 256]) {
          if (x + ox + rx < 0 || x + ox - rx > 256) continue;
          ctx.save();
          ctx.translate(x + ox, y);
          ctx.rotate(ang);
          ctx.beginPath();
          ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }
      ctx.globalAlpha = 1.0;
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.ClampToEdgeWrapping;
      tex.repeat.set(1, 1);
      tex.needsUpdate = true;
      const mat = new THREE.MeshStandardMaterial({
        map: tex,
        roughness: 0.93,
        metalness: 0.0,
      });
      this.customDisposables.push(tex, mat);
      return mat;
    };
    const shrubMatDark = makeYardCrownMat('#24321e', '#32442a', '#425736');
    const shrubMatMid = makeYardCrownMat('#2c3d25', '#3d5133', '#506643');
    const shrubMatSun = makeYardCrownMat('#3b4e31', '#506443', '#6a7d57');
    // Indexed SphereGeometry with multi-frequency asymmetric organic displacement & slightly grounded underside
    const leafCrownGeo = new THREE.SphereGeometry(1.0, 14, 11);
    {
      const pos = leafCrownGeo.getAttribute('position');
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        const y = pos.getY(i);
        const z = pos.getZ(i);
        const n1 = Math.sin(x * 3.4 + y * 2.3) * Math.cos(z * 3.1 - y * 1.9);
        const n2 = Math.sin(z * 5.2 - x * 4.1) * 0.06;
        const disp = 1.0 + n1 * 0.14 + n2;
        const flatBase = y < 0 ? 0.68 : 0.92;
        pos.setXYZ(i, x * disp, y * disp * flatBase, z * disp);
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
      tufts = 4,
      castShadow = false
    ) => {
      const count = Math.max(2, Math.min(5, tufts));
      for (let t = 0; t < count; t++) {
        const a = t * 2.39996 + cx * 1.9 + czPlan * 1.3 + cy * 0.7;
        const rad = t === 0 ? 0 : 0.28 + ((t * 17) % 10) * 0.022;
        const lobeSquash = 0.86 + ((t * 7) % 5) * 0.07;
        const m = new THREE.Mesh(leafCrownGeo, mat);
        m.position.set(
          cx + Math.cos(a) * rx * rad,
          cy + (t === 0 ? 0.05 : t % 2 === 0 ? 0.07 : -0.09) * ry,
          zp(czPlan + Math.sin(a) * rz * rad)
        );
        const sc = t === 0 ? 0.88 : 0.56 + ((t * 13) % 7) * 0.04;
        m.scale.set(rx * sc * lobeSquash, ry * sc, rz * sc * (1.84 - lobeSquash));
        m.rotation.set((t - 1.5) * 0.14, a, (t % 2 === 0 ? 0.10 : -0.10));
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

    // Looser, irregular layered olive-sage shrub near entrance gate (breaks bowling-ball sphere stack silhouette!)
    addBoxMesh(this.exteriorGroup, 1.34, 0.08, 1.26, mulchSoilMat, 7.22, 0.04, zp(-2.1), false, true);
    for (let si = 0; si < 8; si++) {
      const sa = (si / 8) * Math.PI * 2;
      const st = new THREE.Mesh(borderRockGeo, granitePaverMat);
      st.position.set(7.22 + Math.cos(sa) * 0.64, 0.075, zp(-2.1 + Math.sin(sa) * 0.60));
      st.scale.set(1.2, 0.65, 1.0);
      st.receiveShadow = true;
      this.exteriorGroup.add(st);
    }
    // Diverging woody stems & crooked inner branches visible through airy gaps
    for (const [ox, oz, rx, rz, sy] of [
      [-0.04, 0.02, 0.14, 0.08, 0.78],
      [-0.18, 0.10, -0.18, -0.34, 0.66],
      [0.12, -0.08, 0.24, 0.28, 0.68],
      [-0.08, -0.16, -0.32, 0.14, 0.56],
      [0.06, 0.16, 0.30, -0.18, 0.52],
    ] as Array<[number, number, number, number, number]>) {
      const stem = new THREE.Mesh(branchStemGeo, trunkMat);
      stem.position.set(7.20 + ox, 0.28 * sy + 0.06, zp(-2.1 + oz));
      stem.scale.set(0.68, sy, 0.68);
      stem.rotation.set(rx, ox * 4, rz);
      this.exteriorGroup.add(stem);
    }
    // Sculpted irregular flattened olive-sage bough geometry (organic pinched edges, zero round balls!)
    const boughGeo = new THREE.IcosahedronGeometry(1.0, 1);
    {
      const bp = boughGeo.getAttribute('position');
      for (let i = 0; i < bp.count; i++) {
        const x = bp.getX(i);
        const y = bp.getY(i);
        const z = bp.getZ(i);
        const lump =
          1.0 +
          Math.sin(x * 4.3 + y * 2.1 - z * 3.7) * 0.24 +
          Math.cos(z * 5.1 + x * 2.9) * 0.14;
        const padSquash = y < 0 ? 0.36 : 0.52;
        bp.setXYZ(i, x * lump * 1.18, y * lump * padSquash, z * lump * 0.96);
      }
      boughGeo.computeVertexNormals();
    }
    const bushSprigGeo = createCurvedLeafBladeGeometry(0.19, 0.062, 0.09);
    const bushSprigMatDark = new THREE.MeshStandardMaterial({ color: '#334529', roughness: 0.94, metalness: 0, side: THREE.DoubleSide });
    const bushSprigMatMid = new THREE.MeshStandardMaterial({ color: '#4c5f3d', roughness: 0.92, metalness: 0, side: THREE.DoubleSide });
    const bushSprigMatSun = new THREE.MeshStandardMaterial({ color: '#697b55', roughness: 0.90, metalness: 0, side: THREE.DoubleSide });
    this.customDisposables.push(boughGeo, bushSprigGeo, bushSprigMatDark, bushSprigMatMid, bushSprigMatSun);

    // Staggered horizontal olive-sage boughs with airy gaps (kept <= 7.66 walkway edge)
    const bushPads: Array<[number, number, number, number, number, number, number, number, THREE.Material, THREE.Material]> = [
      // Lower shaded olive skirts
      [6.96, 0.31, -1.96, 0.34, 0.24, 0.28, 0.12, 0.4, shrubMatDark, bushSprigMatDark],
      [7.36, 0.33, -2.26, 0.30, 0.22, 0.26, -0.10, 1.8, shrubMatDark, bushSprigMatDark],
      [7.18, 0.36, -1.78, 0.28, 0.22, 0.24, 0.08, 2.9, shrubMatDark, bushSprigMatDark],
      // Spreading irregular mid-tier olive-sage boughs
      [6.82, 0.56, -2.14, 0.32, 0.22, 0.27, -0.16, 0.9, shrubMatMid, bushSprigMatMid],
      [7.34, 0.54, -2.02, 0.27, 0.20, 0.24, 0.18, 2.2, shrubMatMid, bushSprigMatMid],
      [7.14, 0.66, -2.32, 0.29, 0.21, 0.25, -0.14, 4.1, shrubMatMid, bushSprigMatMid],
      [7.02, 0.72, -1.88, 0.25, 0.19, 0.22, 0.22, 5.0, shrubMatMid, bushSprigMatMid],
      // Airy sunlit sage-olive outer/upper twig sprays
      [6.88, 0.86, -2.08, 0.22, 0.17, 0.20, -0.20, 1.3, shrubMatSun, bushSprigMatSun],
      [7.28, 0.88, -2.16, 0.21, 0.16, 0.19, 0.16, 3.6, shrubMatSun, bushSprigMatSun],
      [7.08, 1.02, -2.04, 0.19, 0.15, 0.17, -0.12, 0.5, shrubMatSun, bushSprigMatSun],
    ];
    for (let pi = 0; pi < bushPads.length; pi++) {
      const [bx, by, bzP, sx, sy, sz, tilt, rotY, bMat, sMat] = bushPads[pi];
      const pad = new THREE.Mesh(boughGeo, bMat);
      pad.position.set(bx, by, zp(bzP));
      pad.scale.set(sx, sy, sz);
      pad.rotation.set(tilt, rotY, -tilt * 0.6);
      pad.castShadow = false;
      pad.receiveShadow = true;
      this.exteriorGroup.add(pad);
      // Individual protruding leaf sprigs around pad edges to soften silhouette organically
      for (let li = 0; li < 4; li++) {
        const la = rotY + li * 1.57 + pi * 0.65;
        const sprig = new THREE.Mesh(bushSprigGeo, sMat);
        sprig.position.set(
          bx + Math.cos(la) * sx * 0.82,
          by + (li % 2 === 0 ? 0.04 : -0.02),
          zp(bzP + Math.sin(la) * sz * 0.82)
        );
        sprig.rotation.set(-0.34 - (li % 2) * 0.22, la, (li % 2 === 0 ? 0.14 : -0.14));
        sprig.castShadow = false;
        this.exteriorGroup.add(sprig);
      }
    }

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
      oStem.position.set(sx, 0.32, zp(sz));
      oStem.scale.y = 0.68;
      this.exteriorGroup.add(oStem);
    }
    // Smaller multi-layered asymmetric olive/forest-sage mounds inside corner planter
    addLeafCluster(10.35, 0.38, -2.12, 0.62, 0.34, 0.56, shrubMatDark, 5, false);
    addLeafCluster(11.02, 0.42, -1.84, 0.58, 0.34, 0.52, shrubMatDark, 4, false);
    addLeafCluster(10.12, 0.62, -1.82, 0.48, 0.32, 0.46, shrubMatMid, 4, false);
    addLeafCluster(10.88, 0.68, -1.68, 0.46, 0.32, 0.44, shrubMatMid, 4, false);
    addLeafCluster(10.52, 0.86, -2.02, 0.40, 0.28, 0.38, shrubMatSun, 3, false);
    addLeafCluster(10.96, 0.90, -1.76, 0.34, 0.24, 0.32, shrubMatSun, 3, false);
    const whiteFlowerMat = this.tex.solid('#fcfaf2', 0.75);
    const pinkAzaleaMat = this.tex.solid('#f285ae', 0.75);
    const softYellowMat = this.tex.solid('#fae078', 0.75);
    for (let i = 0; i < 16; i++) {
      const a = i * 1.42;
      const fx = 10.58 + Math.cos(a) * 0.62;
      const fy = 0.60 + (i % 4) * 0.14;
      const fzP = -1.90 + Math.sin(a) * 0.46;
      const fMat = i % 5 === 0 ? softYellowMat : i % 3 === 0 ? pinkAzaleaMat : whiteFlowerMat;
      addMultiPetalFlower(fx, fy, fzP, fMat, 0.42, a, 1.05);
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
      hStem.position.set(bx, 0.19, zp(bz));
      hStem.scale.y = 0.85;
      this.exteriorGroup.add(hStem);
      addLeafCluster(bx, 0.28, bz, 0.38, 0.24, 0.36, i % 2 === 0 ? shrubMatDark : shrubMatMid, 4, false);
      addLeafCluster(bx + 0.05, 0.44, bz + 0.04, 0.28, 0.20, 0.26, shrubMatSun, 3, false);
      // Detailed multi-floret hydrangea blossom heads nestled on foliage!
      const hMat = hydMats[i % hydMats.length];
      for (let b = 0; b < 3; b++) {
        const ba = b * 2.1 + i * 0.9;
        addHydrangeaUmbel(bx + Math.cos(ba) * 0.16, 0.50 + (b % 2) * 0.07, bz + Math.sin(ba) * 0.14, hMat, i * 3 + b);
      }
      if (i % 2 === 0) {
        const edgeRock = new THREE.Mesh(borderRockGeo, granitePaverMat);
        edgeRock.position.set(-1.72, 0.08, zp(bz + 0.25));
        edgeRock.scale.set(1.2, 0.62, 1.0);
        this.exteriorGroup.add(edgeRock);
      }
    }

    // Weathered Concrete Utility Pole + Galvanized Curved Tubular Arm + Dark-Rimmed Cobra-Head Street Lamp (REF2)
    const poleX = 11.8;
    const poleZ = zp(cFrontZ + 0.18);
    const makeWeatheredConcreteMat = () => {
      const c = document.createElement('canvas');
      c.width = 128;
      c.height = 512;
      const ctx = c.getContext('2d')!;
      ctx.fillStyle = '#88867f';
      ctx.fillRect(0, 0, 128, 512);
      // Subtle vertical moisture & mineral streaking (darker near ground)
      const baseGrad = ctx.createLinearGradient(0, 0, 0, 512);
      baseGrad.addColorStop(0.0, 'rgba(150, 148, 140, 0.18)');
      baseGrad.addColorStop(0.68, 'rgba(120, 118, 111, 0.05)');
      baseGrad.addColorStop(1.0, 'rgba(72, 70, 64, 0.42)');
      ctx.fillStyle = baseGrad;
      ctx.fillRect(0, 0, 128, 512);
      for (let i = 0; i < 42; i++) {
        const sx = Math.abs((Math.sin(i * 47.3) * 43758.5) % 1) * 128;
        const sw = 1.5 + (i % 4) * 1.2;
        const sh = 90 + (i % 5) * 65;
        const sy = Math.abs((Math.cos(i * 83.1) * 43758.5) % 1) * (512 - sh);
        ctx.fillStyle = i % 2 === 0 ? 'rgba(92, 90, 84, 0.16)' : 'rgba(156, 154, 146, 0.12)';
        ctx.fillRect(sx, sy, sw, sh);
      }
      // Fine aggregate concrete speckle
      for (let i = 0; i < 1400; i++) {
        const px = Math.abs((Math.sin(i * 12.9898) * 43758.5) % 1) * 128;
        const py = Math.abs((Math.cos(i * 78.233) * 43758.5) % 1) * 512;
        ctx.fillStyle = i % 3 === 0 ? 'rgba(68, 66, 61, 0.22)' : 'rgba(176, 173, 165, 0.18)';
        ctx.fillRect(px, py, 2, 2);
      }
      // Faint cast formwork horizontal bands
      ctx.fillStyle = 'rgba(78, 76, 71, 0.16)';
      for (const ry of [120, 240, 360, 448]) {
        ctx.fillRect(0, ry, 128, 2);
      }
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.ClampToEdgeWrapping;
      tex.needsUpdate = true;
      const mat = new THREE.MeshStandardMaterial({
        map: tex,
        roughness: 0.94,
        metalness: 0.0,
      });
      this.customDisposables.push(tex, mat);
      return mat;
    };
    const poleMat = makeWeatheredConcreteMat();
    const plinthMat = this.tex.solid('#77756e', 0.95);
    const poleMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.145, 7.6, 14), poleMat);
    poleMesh.position.set(poleX, 3.8, poleZ);
    poleMesh.castShadow = true;
    poleMesh.receiveShadow = true;
    this.exteriorGroup.add(poleMesh);
    // Stepped concrete base collar plinth + moisture ring + top cap
    const basePlinth = new THREE.Mesh(new THREE.CylinderGeometry(0.195, 0.235, 0.18, 14), plinthMat);
    basePlinth.position.set(poleX, 0.09, poleZ);
    basePlinth.castShadow = true;
    basePlinth.receiveShadow = true;
    this.exteriorGroup.add(basePlinth);
    const baseCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.162, 0.188, 0.15, 14), poleMat);
    baseCollar.position.set(poleX, 0.255, poleZ);
    baseCollar.castShadow = true;
    baseCollar.receiveShadow = true;
    this.exteriorGroup.add(baseCollar);
    const poleCap = new THREE.Mesh(new THREE.CylinderGeometry(0.112, 0.106, 0.055, 14), plinthMat);
    poleCap.position.set(poleX, 7.61, poleZ);
    this.exteriorGroup.add(poleCap);

    // Galvanized steel mounting clamp bands + spine plate + bolt bosses
    const galvSteelMat = this.tex.solid('#8b939a', 0.42, 0.64);
    const darkBoltMat = this.tex.solid('#4b525a', 0.48, 0.68);
    for (const cy of [4.94, 5.18]) {
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.129, 0.131, 0.052, 14), galvSteelMat);
      band.position.set(poleX, cy, poleZ);
      band.castShadow = true;
      this.exteriorGroup.add(band);
      addBoxMesh(this.exteriorGroup, 0.03, 0.03, 0.05, darkBoltMat, poleX + 0.128, cy, poleZ + 0.035, false, false);
      addBoxMesh(this.exteriorGroup, 0.03, 0.03, 0.05, darkBoltMat, poleX - 0.128, cy, poleZ + 0.035, false, false);
    }
    addBoxMesh(this.exteriorGroup, 0.078, 0.34, 0.072, galvSteelMat, poleX, 5.06, poleZ + 0.138, true, true);

    // Sleek curved galvanized tubular arm + lower tension brace strut
    const armCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(poleX, 5.03, poleZ + 0.145),
      new THREE.Vector3(poleX, 5.34, poleZ + 0.36),
      new THREE.Vector3(poleX, 5.56, poleZ + 0.66),
      new THREE.Vector3(poleX, 5.61, poleZ + 0.96),
    ]);
    const armGeo = new THREE.TubeGeometry(armCurve, 18, 0.025, 10, false);
    const armMesh = new THREE.Mesh(armGeo, galvSteelMat);
    armMesh.castShadow = true;
    armMesh.receiveShadow = true;
    this.exteriorGroup.add(armMesh);
    const braceCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(poleX, 4.94, poleZ + 0.155),
      new THREE.Vector3(poleX, 5.18, poleZ + 0.32),
      new THREE.Vector3(poleX, 5.40, poleZ + 0.44),
    ]);
    const braceGeo = new THREE.TubeGeometry(braceCurve, 10, 0.013, 8, false);
    const braceMesh = new THREE.Mesh(braceGeo, galvSteelMat);
    braceMesh.castShadow = true;
    this.exteriorGroup.add(braceMesh);

    // Aerodynamic dark-rimmed cobra-head fixture with recessed warm frosted diffuser lens
    const fixtureMat = this.tex.solid('#2e343c', 0.44, 0.60);
    const fixtureTopMat = this.tex.solid('#3e4650', 0.48, 0.56);
    const headZ = poleZ + 1.12;
    // Neck socket collar where galvanized arm enters housing
    const neckCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.044, 0.16, 10), fixtureMat);
    neckCollar.rotation.x = Math.PI * 0.5;
    neckCollar.position.set(poleX, 5.61, poleZ + 0.95);
    this.exteriorGroup.add(neckCollar);
    // Streamlined cobra-head hood (tapered teardrop shell via scaled smooth Lathe/Sphere)
    const hoodGroup = new THREE.Group();
    hoodGroup.position.set(poleX, 5.605, headZ);
    const hoodShell = new THREE.Mesh(new THREE.SphereGeometry(0.16, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), fixtureTopMat);
    hoodShell.scale.set(0.84, 0.52, 1.56);
    hoodShell.position.set(0, 0.004, 0.02);
    hoodShell.castShadow = true;
    hoodGroup.add(hoodShell);
    // Aerodynamic dark lower bezel rim framing the recessed lens cavity
    const rimRing = new THREE.Mesh(new THREE.CylinderGeometry(0.132, 0.128, 0.052, 16), fixtureMat);
    rimRing.scale.set(0.92, 1.0, 1.62);
    rimRing.position.set(0, -0.022, 0.025);
    rimRing.castShadow = true;
    hoodGroup.add(rimRing);
    // Dark recessed interior reflector skirt (prevents bright side bleed)
    const recessMat = this.tex.solid('#1e2228', 0.72, 0.35);
    const recessBack = new THREE.Mesh(new THREE.CylinderGeometry(0.112, 0.112, 0.016, 14), recessMat);
    recessBack.scale.set(0.90, 1.0, 1.58);
    recessBack.position.set(0, -0.018, 0.025);
    hoodGroup.add(recessBack);
    // Photocell sensor nub on upper rear hood
    const photocell = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.024, 0.036, 10), darkBoltMat);
    photocell.position.set(0, 0.072, -0.10);
    hoodGroup.add(photocell);
    // Recessed warm frosted diffuser lens tucked cleanly inside the dark outer rim bezel (bottom -0.045 vs rim -0.048)
    const streetLampGlow = this.tex.solid('#ffefc4', 0.28, 0, { emissive: '#ffd884', emissiveIntensity: 0.35 });
    this.lampGlowMats.push(streetLampGlow);
    const lensMesh = new THREE.Mesh(new THREE.SphereGeometry(0.104, 14, 8, 0, Math.PI * 2, Math.PI * 0.5, Math.PI * 0.5), streetLampGlow);
    lensMesh.scale.set(0.88, 0.20, 1.52);
    lensMesh.position.set(0, -0.024, 0.025);
    hoodGroup.add(lensMesh);
    this.exteriorGroup.add(hoodGroup);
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
    curtainColor = '#d8cdb8'
  ): void {
    // Deep recessed outer casing + exterior aluminum sill
    addBoxMesh(parent, w + 0.12, 0.07, 0.16, alumMat, cx, cy + h * 0.5 + 0.01, cz + 0.02, false, false);
    addBoxMesh(parent, w + 0.14, 0.08, 0.19, alumMat, cx, cy - h * 0.5 - 0.01, cz + 0.03, false, false);
    addBoxMesh(parent, 0.07, h + 0.06, 0.16, alumMat, cx - w * 0.5 - 0.01, cy, cz + 0.02, false, false);
    addBoxMesh(parent, 0.07, h + 0.06, 0.16, alumMat, cx + w * 0.5 + 0.01, cy, cz + 0.02, false, false);

    // Dark warm shadowed interior backing + soft cream sheer lace & draped curtains behind reflective glass
    const roomBackMat = this.tex.solid('#261f1a', 0.94);
    const sheerLaceMat = this.tex.solid('#cfc6b4', 0.86);
    const curtainMat = this.tex.solid(curtainColor, 0.88);
    addBoxMesh(parent, w - 0.06, h - 0.06, 0.02, roomBackMat, cx, cy, cz - 0.028, false, false);
    addBoxMesh(parent, w * 0.56, h - 0.1, 0.012, sheerLaceMat, cx, cy, cz - 0.010, false, false);
    addBoxMesh(parent, w * 0.22, h - 0.08, 0.014, curtainMat, cx - w * 0.35, cy, cz + 0.004, false, false);
    addBoxMesh(parent, w * 0.22, h - 0.08, 0.014, curtainMat, cx + w * 0.35, cy, cz + 0.004, false, false);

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
    addSash(cx - w * 0.245, cz + 0.028);
    addSash(cx + w * 0.245, cz + 0.058);
    // Silver crescent lock latch on center meeting rail
    addBoxMesh(parent, 0.03, 0.09, 0.02, this.tex.solid('#d7dde3', 0.25, 0.8), cx, cy + 0.04, cz + 0.080, false, false);

    if (hasAwning) {
      const awW = w + 0.28;
      const awD = 0.46;
      const awT = 0.088;
      const awAng = 0.26;
      const awCos = Math.cos(awAng);
      const awSin = Math.sin(awAng);
      const awY = cy + h * 0.5 + 0.16;
      const awZ = cz + 0.215;
      const steelMat = this.tex.solid('#383e46', 0.42, 0.58);
      const soffitMat = this.tex.solid('#262423', 0.90, 0.10);

      // Thickened sloped architectural awning hood slab (rear tucked cleanly inside stucco seam)
      const aw = addBoxMesh(parent, awW, awT, awD, awningMat, cx, awY, awZ);
      aw.rotation.x = awAng;

      // Dark underside shadow soffit tucked snugly beneath the hood slab
      const awSoffit = addBoxMesh(
        parent,
        awW - 0.04,
        0.032,
        awD - 0.03,
        soffitMat,
        cx,
        awY - 0.052 * awCos,
        awZ - 0.052 * awSin,
        false,
        false
      );
      awSoffit.rotation.x = awAng;

      // Dark-steel front drip fascia lip & top wall flashing bar
      const lipOffZ = awD * 0.5 + 0.008;
      const lipOffY = -0.012;
      const awLip = addBoxMesh(
        parent,
        awW + 0.02,
        0.108,
        0.042,
        steelMat,
        cx,
        awY + lipOffY * awCos - lipOffZ * awSin,
        awZ + lipOffY * awSin + lipOffZ * awCos
      );
      awLip.rotation.x = awAng;
      addBoxMesh(
        parent,
        awW + 0.03,
        0.052,
        0.042,
        steelMat,
        cx,
        awY + (awD * 0.5 - 0.01) * awSin + 0.036,
        cz + 0.020,
        false,
        false
      );

      // Slim dark-steel side cheek flanges hugging left & right edges + diagonal wall-mounted stay brackets
      for (const side of [-1, 1] as const) {
        const edgeX = cx + side * (awW * 0.5 - 0.014);
        const cheek = addBoxMesh(
          parent,
          0.028,
          0.098,
          awD + 0.01,
          steelMat,
          edgeX,
          awY - 0.022 * awCos,
          awZ - 0.022 * awSin
        );
        cheek.rotation.x = awAng;

        const brX = cx + side * (awW * 0.5 - 0.075);
        // Vertical wall mounting bar
        addBoxMesh(parent, 0.032, 0.24, 0.026, steelMat, brX, cy + h * 0.5 + 0.04, cz + 0.016, false, false);
        // Exact diagonal steel support strut from bottom of wall bar up to hood soffit underside
        const p0y = cy + h * 0.5 - 0.06;
        const p0z = cz + 0.02;
        const p1y = awY - 0.06 * awCos - 0.14 * awSin;
        const p1z = awZ - 0.06 * awSin + 0.14 * awCos;
        const dy = p1y - p0y;
        const dz = p1z - p0z;
        const strutLen = Math.hypot(dy, dz);
        const strut = addBoxMesh(
          parent,
          0.026,
          0.026,
          strutLen,
          steelMat,
          brX,
          (p0y + p1y) * 0.5,
          (p0z + p1z) * 0.5,
          false,
          false
        );
        strut.rotation.x = -Math.atan2(dy, dz);
      }
    }
    if (shutterSide) {
      const sx = shutterSide === 'left' ? cx - w * 0.5 - 0.38 : cx + w * 0.5 + 0.38;
      addBoxMesh(parent, 0.7, h + 0.08, 0.08, this.tex.getMaterial('louverWood', 0.7, h + 0.08), sx, cy, cz + 0.06);
      addBoxMesh(parent, 0.74, 0.05, 0.1, this.tex.solid('#9e7548', 0.7), sx, cy + h * 0.5 + 0.06, cz + 0.06, false, false);
      addBoxMesh(parent, 0.74, 0.05, 0.1, this.tex.solid('#9e7548', 0.7), sx, cy - h * 0.5 - 0.06, cz + 0.06, false, false);
    }
  }

  private addFramedSideWindow(
    parent: THREE.Object3D,
    wallX: number,
    cy: number,
    cz: number,
    zWidth: number,
    h: number,
    faceDir: 1 | -1,
    glassMat: THREE.Material,
    sashMat: THREE.Material,
    sillShadowMat: THREE.Material,
    opts: { panes?: 1 | 2; horizontalMullion?: boolean } = {}
  ): void {
    const panes = opts.panes ?? 1;
    const frameT = 0.052;
    const frameD = 0.088;
    const backMat = this.tex.solid('#202b34', 0.94);

    // Shadowed interior backing recessed flush against the wall
    addBoxMesh(parent, 0.02, h - 0.08, zWidth - 0.08, backMat, wallX + faceDir * 0.01, cy, cz, false, false);

    // 4-sided outer pale aluminum perimeter casing (leaves glass completely open & recessed!)
    addBoxMesh(parent, frameD, frameT, zWidth + 0.08, sashMat, wallX + faceDir * (frameD * 0.5), cy + h * 0.5 - frameT * 0.5 + 0.01, cz, false, false);
    addBoxMesh(parent, frameD, frameT, zWidth + 0.08, sashMat, wallX + faceDir * (frameD * 0.5), cy - h * 0.5 + frameT * 0.5 - 0.01, cz, false, false);
    addBoxMesh(parent, frameD, h + 0.02, frameT, sashMat, wallX + faceDir * (frameD * 0.5), cy, cz - zWidth * 0.5 - 0.012, false, false);
    addBoxMesh(parent, frameD, h + 0.02, frameT, sashMat, wallX + faceDir * (frameD * 0.5), cy, cz + zWidth * 0.5 + 0.012, false, false);

    // Sash & dark reflective glazing layers
    const innerH = h - frameT * 2 + 0.02;
    if (panes === 2) {
      const sashW = zWidth * 0.505;
      const sashT = 0.036;
      const addSash = (sz: number, xOff: number) => {
        const sx = wallX + faceDir * xOff;
        addBoxMesh(parent, 0.016, innerH - 0.04, sashW - 0.04, glassMat, sx, cy, sz, false, false);
        addBoxMesh(parent, 0.032, sashT, sashW, sashMat, sx + faceDir * 0.004, cy + innerH * 0.5 - sashT * 0.5, sz, false, false);
        addBoxMesh(parent, 0.032, sashT, sashW, sashMat, sx + faceDir * 0.004, cy - innerH * 0.5 + sashT * 0.5, sz, false, false);
        addBoxMesh(parent, 0.032, innerH, sashT, sashMat, sx + faceDir * 0.004, cy, sz - sashW * 0.5 + sashT * 0.5, false, false);
        addBoxMesh(parent, 0.032, innerH, sashT, sashMat, sx + faceDir * 0.004, cy, sz + sashW * 0.5 - sashT * 0.5, false, false);
        addBoxMesh(parent, 0.024, 0.026, sashW - 0.04, sashMat, sx + faceDir * 0.008, cy + 0.03, sz, false, false);
      };
      addSash(cz - zWidth * 0.24, 0.028);
      addSash(cz + zWidth * 0.24, 0.048);
      // Center vertical meeting mullion + tiny silver lock latch
      addBoxMesh(parent, 0.036, innerH, 0.04, sashMat, wallX + faceDir * 0.044, cy, cz, false, false);
      addBoxMesh(parent, 0.02, 0.08, 0.03, this.tex.solid('#d7dde3', 0.25, 0.8), wallX + faceDir * 0.068, cy + 0.04, cz, false, false);
    } else {
      const innerW = zWidth - 0.02;
      const sx = wallX + faceDir * 0.032;
      const barT = 0.034;
      addBoxMesh(parent, 0.016, innerH - 0.03, innerW - 0.03, glassMat, sx, cy, cz, false, false);
      addBoxMesh(parent, 0.030, barT, innerW, sashMat, sx + faceDir * 0.004, cy + innerH * 0.5 - barT * 0.5, cz, false, false);
      addBoxMesh(parent, 0.030, barT, innerW, sashMat, sx + faceDir * 0.004, cy - innerH * 0.5 + barT * 0.5, cz, false, false);
      addBoxMesh(parent, 0.030, innerH, barT, sashMat, sx + faceDir * 0.004, cy, cz - innerW * 0.5 + barT * 0.5, false, false);
      addBoxMesh(parent, 0.030, innerH, barT, sashMat, sx + faceDir * 0.004, cy, cz + innerW * 0.5 - barT * 0.5, false, false);
      if (opts.horizontalMullion) {
        addBoxMesh(parent, 0.030, 0.026, innerW - 0.02, sashMat, sx + faceDir * 0.008, cy + 0.02, cz, false, false);
      }
      addBoxMesh(parent, 0.02, 0.065, 0.026, this.tex.solid('#d7dde3', 0.25, 0.8), wallX + faceDir * 0.056, cy - 0.04, cz + innerW * 0.32, false, false);
    }

    // Small projecting drip lintel (top) & sloped/projecting sill (bottom) with underside shadow lip
    addBoxMesh(parent, 0.136, 0.056, zWidth + 0.14, sashMat, wallX + faceDir * 0.068, cy + h * 0.5 + 0.028, cz, false, false);
    addBoxMesh(parent, 0.156, 0.062, zWidth + 0.16, sashMat, wallX + faceDir * 0.078, cy - h * 0.5 - 0.030, cz, false, false);
    addBoxMesh(parent, 0.132, 0.018, zWidth + 0.14, sillShadowMat, wallX + faceDir * 0.066, cy - h * 0.5 - 0.066, cz, false, false);
  }

  public setQuality(quality: QualityPreset): void {
    if (this.quality === quality) return;
    this.quality = quality;
    this.applyShadowFlags();
  }

  private applyShadowFlags(): void {
    const shadowsOn = this.quality !== 'low';
    this.root.traverse((obj) => {
      if (
        (obj instanceof THREE.Mesh || obj instanceof THREE.InstancedMesh) &&
        !obj.userData.__animeOutline &&
        !obj.userData.__noCastShadow
      ) {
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
    for (const d of this.customDisposables) d.dispose();
    this.customDisposables.length = 0;
    this.tex.dispose();
  }
}
