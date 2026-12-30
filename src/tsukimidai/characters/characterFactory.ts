import * as THREE from 'three';
import {
  CHARACTER_CONFIGS,
  getCharacterConfig,
  type CharacterAccessory,
  type CharacterBottomStyle,
  type CharacterConfig,
  type CharacterHairStyle,
  type CharacterOutfitId,
  type CharacterOutfitPalette,
} from '../../config/characters';
import {
  ensureHumanoidGltfCached,
  RealisticHumanoidInstance,
} from './realisticHumanoidRig';

export type CharacterExpression =
  | 'neutral'
  | 'happy'
  | 'scared'
  | 'worried'
  | 'surprised'
  | 'determined';

export type CharacterMouthShape =
  | 'neutral'
  | 'smile'
  | 'openA'
  | 'openO'
  | 'worried'
  | 'unsettling_smile';

export type CharacterHandPose = 'open' | 'fist' | 'point';

export type CharacterAnimationName =
  | 'idle'
  | 'walk'
  | 'run'
  | 'crouch_walk'
  | 'scared_idle'
  | 'talk'
  | 'look_around'
  | 'sit'
  | 'hand_torch';

export type CharacterLodTier = 'high' | 'medium' | 'low';

export interface CharacterCreateOptions {
  id: string;
  skin?: string;
  hair?: CharacterHairStyle;
  hairColor?: string;
  outfit?: CharacterOutfitId;
  age?: number;
  accessories?: CharacterAccessory[];
  lod?: CharacterLodTier;
  onFootstep?: () => void;
}

export interface CharacterRenderStats {
  id: string;
  lod: CharacterLodTier;
  triangles: number;
  drawCalls: number;
  boneCount: number;
  heightM: number;
}

// ---------------------------------------------------------------------------
// Bone indices (shared skeleton layout across all 3 LODs)
// ---------------------------------------------------------------------------
const BONE = {
  HIPS: 0,
  SPINE: 1,
  CHEST: 2,
  NECK: 3,
  HEAD: 4,
  L_SHOULDER: 5,
  L_UPPER_ARM: 6,
  L_FOREARM: 7,
  L_HAND: 8,
  L_FINGERS: 9,
  R_SHOULDER: 10,
  R_UPPER_ARM: 11,
  R_FOREARM: 12,
  R_HAND: 13,
  R_FINGERS: 14,
  L_THIGH: 15,
  L_SHIN: 16,
  L_FOOT: 17,
  R_THIGH: 18,
  R_SHIN: 19,
  R_FOOT: 20,
} as const;

const BONE_NAMES = [
  'hips',
  'spine',
  'chest',
  'neck',
  'head',
  'lShoulder',
  'lUpperArm',
  'lForearm',
  'lHand',
  'lFingers',
  'rShoulder',
  'rUpperArm',
  'rForearm',
  'rHand',
  'rFingers',
  'lThigh',
  'lShin',
  'lFoot',
  'rThigh',
  'rShin',
  'rFoot',
] as const;

// ---------------------------------------------------------------------------
// Real Human Face Photo Registry (unique photorealistic portrait textures)
// ---------------------------------------------------------------------------
interface FacePhotoSpec {
  url: string;
  /** Normalized source crop rect inside the 1:1 portrait JPG to eliminate background/collar bleed. */
  crop: { x: number; y: number; w: number; h: number };
  /** Normalized Y coordinate (0=top, 1=bottom) of eye center inside the cropped region. */
  eyeYNorm: number;
  /** Horizontal offset (0..0.5) of each eye from center inside the cropped region. */
  eyeOffsetXNorm: number;
  /** Normalized Y coordinate (0=top, 1=bottom) of mouth center inside the cropped region. */
  mouthYNorm: number;
  /** Sample point on the cheek (in original photo normalized coords) for seamless 3D skin matching. */
  cheekSample: { x: number; y: number };
}

const FACE_PHOTO_SPECS: Record<string, FacePhotoSpec> = {
  player: {
    url: new URL('../../assets/images/player_face_photo_1797765457907.jpg', import.meta.url).href,
    crop: { x: 0.18, y: 0.20, w: 0.64, h: 0.73 },
    eyeYNorm: 0.37,
    eyeOffsetXNorm: 0.22,
    mouthYNorm: 0.75,
    cheekSample: { x: 0.34, y: 0.59 },
  },
  survivor: {
    url: new URL('../../assets/images/survivor_face_photo_1797765461655.jpg', import.meta.url).href,
    crop: { x: 0.20, y: 0.19, w: 0.60, h: 0.71 },
    eyeYNorm: 0.35,
    eyeOffsetXNorm: 0.21,
    mouthYNorm: 0.72,
    cheekSample: { x: 0.35, y: 0.56 },
  },
  classmate: {
    url: new URL('../../assets/images/classmate_face_photo_1797765460497.jpg', import.meta.url).href,
    crop: { x: 0.23, y: 0.19, w: 0.54, h: 0.57 },
    eyeYNorm: 0.39,
    eyeOffsetXNorm: 0.19,
    mouthYNorm: 0.74,
    cheekSample: { x: 0.36, y: 0.54 },
  },
  runner: {
    url: new URL('../../assets/images/runner_face_photo_1797765460549.jpg', import.meta.url).href,
    crop: { x: 0.24, y: 0.20, w: 0.52, h: 0.54 },
    eyeYNorm: 0.39,
    eyeOffsetXNorm: 0.20,
    mouthYNorm: 0.72,
    cheekSample: { x: 0.36, y: 0.53 },
  },
};

let sharedPhotoScratch: HTMLCanvasElement | null = null;
function getPhotoScratchCanvas(size: number): HTMLCanvasElement {
  if (!sharedPhotoScratch) {
    sharedPhotoScratch = document.createElement('canvas');
  }
  if (sharedPhotoScratch.width !== size || sharedPhotoScratch.height !== size) {
    sharedPhotoScratch.width = size;
    sharedPhotoScratch.height = size;
  }
  return sharedPhotoScratch;
}

interface LoadedFaceAsset {
  img: HTMLImageElement;
  matchedSkinHex: string;
}

const faceImageCache = new Map<string, LoadedFaceAsset | null>();
const faceImageWaiters = new Map<string, Array<(asset: LoadedFaceAsset | null) => void>>();

function sampleAverageCheekHex(img: HTMLImageElement, sample: { x: number; y: number }, fallbackHex: string): string {
  try {
    const tmp = document.createElement('canvas');
    tmp.width = 64;
    tmp.height = 64;
    const tctx = tmp.getContext('2d');
    if (!tctx) return fallbackHex;
    tctx.drawImage(img, 0, 0, 64, 64);
    let rSum = 0;
    let gSum = 0;
    let bSum = 0;
    let count = 0;
    // Sample symmetric cheek patches so lighting averages smoothly
    const pts = [sample.x, 1 - sample.x];
    for (const pxNorm of pts) {
      const cx = Math.round(pxNorm * 63);
      const cy = Math.round(sample.y * 63);
      const data = tctx.getImageData(Math.max(0, cx - 2), Math.max(0, cy - 2), 5, 5).data;
      for (let i = 0; i < data.length; i += 4) {
        rSum += data[i];
        gSum += data[i + 1];
        bSum += data[i + 2];
        count++;
      }
    }
    if (count === 0) return fallbackHex;
    const r = Math.round(rSum / count);
    const g = Math.round(gSum / count);
    const b = Math.round(bSum / count);
    const sampled = new THREE.Color().setRGB(r / 255, g / 255, b / 255, THREE.SRGBColorSpace);
    const fallback = new THREE.Color(fallbackHex);
    // Slight warm blend with config baseline keeps limbs natural & prevents shadow shift
    sampled.lerp(fallback, 0.14);
    return `#${sampled.getHexString()}`;
  } catch {
    return fallbackHex;
  }
}

function loadFacePhotoAsset(
  charId: string,
  fallbackSkinHex: string,
  onReady: (asset: LoadedFaceAsset | null) => void
): void {
  const spec = FACE_PHOTO_SPECS[charId] ?? FACE_PHOTO_SPECS.player;
  if (!spec || typeof Image === 'undefined') {
    onReady(null);
    return;
  }
  if (faceImageCache.has(charId)) {
    onReady(faceImageCache.get(charId) ?? null);
    return;
  }
  const waiters = faceImageWaiters.get(charId);
  if (waiters) {
    waiters.push(onReady);
    return;
  }
  faceImageWaiters.set(charId, [onReady]);

  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.decoding = 'async';
  img.onload = () => {
    const asset: LoadedFaceAsset = {
      img,
      matchedSkinHex: sampleAverageCheekHex(img, spec.cheekSample, fallbackSkinHex),
    };
    faceImageCache.set(charId, asset);
    const list = faceImageWaiters.get(charId) ?? [];
    faceImageWaiters.delete(charId);
    for (const cb of list) cb(asset);
  };
  img.onerror = () => {
    faceImageCache.set(charId, null);
    const list = faceImageWaiters.get(charId) ?? [];
    faceImageWaiters.delete(charId);
    for (const cb of list) cb(null);
  };
  img.src = spec.url;
}

// ---------------------------------------------------------------------------
// Atlas UV regions (1024x1024 canvas; UV v=1 is top, v=0 is bottom)
// ---------------------------------------------------------------------------
// Top-left quadrant (x: 0..512, y: 0..512) => u: [0..0.5], v: [0.5..1.0] = High-Res Real Face Photo
// Top-right quadrant (x: 512..1024, y: 0..512) => 4x4 grid of 128x128 PBR material swatches
// Bottom-left (x: 0..512, y: 512..1024) => Detailed woven shirt/jacket torso texture
// Bottom-right (x: 512..1024, y: 512..1024) => Realistic layered hair strand texture

const ATLAS_SIZE = 1024;
const FACE_QUAD = 512;
const SWATCH_CELL = 128;

type AtlasSlot =
  | 'face'
  | 'skin'
  | 'hair'
  | 'shirt'
  | 'shirtAccent'
  | 'collar'
  | 'bottom'
  | 'sock'
  | 'shoe'
  | 'sole'
  | 'scarf'
  | 'leather'
  | 'metal'
  | 'glassesFrame'
  | 'glassesLens'
  | 'cap'
  | 'torchGlow'
  | 'torsoDetail';

interface UvRect {
  u0: number;
  v0: number;
  u1: number;
  v1: number;
}

function swatchRect(col: number, row: number): UvRect {
  // Right-top quadrant: x in [512..1024], y in [0..512] (4x4 grid, inset 8px to avoid bleed)
  const px0 = 512 + col * SWATCH_CELL + 8;
  const px1 = 512 + (col + 1) * SWATCH_CELL - 8;
  const py0 = row * SWATCH_CELL + 8;
  const py1 = (row + 1) * SWATCH_CELL - 8;
  return {
    u0: px0 / ATLAS_SIZE,
    u1: px1 / ATLAS_SIZE,
    v0: 1 - py1 / ATLAS_SIZE,
    v1: 1 - py0 / ATLAS_SIZE,
  };
}

const ATLAS_UVS: Record<AtlasSlot, UvRect> = {
  face: { u0: 0.008, v0: 0.508, u1: 0.492, v1: 0.992 },
  torsoDetail: { u0: 0.008, v0: 0.008, u1: 0.492, v1: 0.492 },
  hair: { u0: 0.508, v0: 0.008, u1: 0.992, v1: 0.492 },
  skin: swatchRect(0, 0),
  shirt: swatchRect(1, 0),
  shirtAccent: swatchRect(2, 0),
  collar: swatchRect(3, 0),
  bottom: swatchRect(0, 1),
  sock: swatchRect(1, 1),
  shoe: swatchRect(2, 1),
  sole: swatchRect(3, 1),
  scarf: swatchRect(0, 2),
  leather: swatchRect(1, 2),
  metal: swatchRect(2, 2),
  glassesFrame: swatchRect(3, 2),
  glassesLens: swatchRect(0, 3),
  cap: swatchRect(1, 3),
  torchGlow: swatchRect(2, 3),
};

// Shared procedural PBR roughness map aligned identically with ATLAS_UVS (NoColorSpace!)
let sharedRoughnessMap: THREE.CanvasTexture | null = null;
function getCharacterRoughnessMap(): THREE.CanvasTexture | null {
  if (sharedRoughnessMap) return sharedRoughnessMap;
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = ATLAS_SIZE;
  c.height = ATLAS_SIZE;
  const ctx = c.getContext('2d');
  if (!ctx) return null;

  const gray = (v: number) => {
    const n = Math.round(THREE.MathUtils.clamp(v, 0, 1) * 255);
    return `rgb(${n},${n},${n})`;
  };

  // Base matte cloth fallback
  ctx.fillStyle = gray(0.86);
  ctx.fillRect(0, 0, ATLAS_SIZE, ATLAS_SIZE);

  // Face photo quadrant: realistic natural human skin roughness (subtle T-zone sheen!)
  ctx.fillStyle = gray(0.62);
  ctx.fillRect(0, 0, FACE_QUAD, FACE_QUAD);
  const tZone = ctx.createRadialGradient(256, 215, 22, 256, 235, 165);
  tZone.addColorStop(0, gray(0.46));
  tZone.addColorStop(0.55, gray(0.58));
  tZone.addColorStop(1, gray(0.68));
  ctx.fillStyle = tZone;
  ctx.fillRect(0, 0, FACE_QUAD, FACE_QUAD);

  // Torso cloth quadrant: authentic woven cotton/fabric matte finish
  ctx.fillStyle = gray(0.88);
  ctx.fillRect(0, 512, 512, 512);
  ctx.fillStyle = gray(0.82);
  for (let y = 512; y < 1024; y += 6) {
    ctx.fillRect(0, y, 512, 2);
  }

  // Hair quadrant: healthy natural hair fiber sheen
  ctx.fillStyle = gray(0.48);
  ctx.fillRect(512, 512, 512, 512);
  for (let x = 512; x < 1024; x += 6) {
    ctx.fillStyle = x % 12 === 0 ? gray(0.38) : gray(0.56);
    ctx.fillRect(x, 512, 2, 512);
  }

  const fillSwatchRough = (col: number, row: number, r: number) => {
    ctx.fillStyle = gray(r);
    ctx.fillRect(512 + col * SWATCH_CELL, row * SWATCH_CELL, SWATCH_CELL, SWATCH_CELL);
  };
  fillSwatchRough(0, 0, 0.62); // skin
  fillSwatchRough(1, 0, 0.88); // shirt
  fillSwatchRough(2, 0, 0.88); // shirtAccent
  fillSwatchRough(3, 0, 0.84); // collar
  fillSwatchRough(0, 1, 0.90); // bottom trousers/skirt
  fillSwatchRough(1, 1, 0.92); // sock knit
  fillSwatchRough(2, 1, 0.50); // shoe leather/synthetic
  fillSwatchRough(3, 1, 0.80); // rubber sole
  fillSwatchRough(0, 2, 0.94); // scarf wool
  fillSwatchRough(1, 2, 0.52); // leather satchel/belt
  fillSwatchRough(2, 2, 0.24); // metal buckle/torch
  fillSwatchRough(3, 2, 0.32); // glasses frame
  fillSwatchRough(0, 3, 0.12); // glasses lens
  fillSwatchRough(1, 3, 0.88); // cap fabric
  fillSwatchRough(2, 3, 0.20); // torch glow glass

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.NoColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  sharedRoughnessMap = tex;
  return tex;
}

// ---------------------------------------------------------------------------
// Skinned Geometry Builder (merges all parts into 1 SkinnedMesh + 1 Outline)
// ---------------------------------------------------------------------------
interface PartBuildSpec {
  geo: THREE.BufferGeometry;
  slot: AtlasSlot;
  boneA: number;
  boneB?: number;
  weightA?: number;
  /** Optional vertical blend: vertices lerp from boneA at yMin to boneB at yMax. */
  blendY?: { yMin: number; yMax: number; boneLow: number; boneHigh: number };
  /** Whether to include this part in the inverted-hull cel outline mesh. */
  outline?: boolean;
  /** Outline extrusion thickness in metres (default 0.0048). */
  outlineThickness?: number;
}

class SkinnedPartCollector {
  private readonly positions: number[] = [];
  private readonly normals: number[] = [];
  private readonly uvs: number[] = [];
  private readonly skinIndices: number[] = [];
  private readonly skinWeights: number[] = [];
  private readonly indices: number[] = [];
  private vertexCursor = 0;

  private readonly outPositions: number[] = [];
  private readonly outNormals: number[] = [];
  private readonly outSkinIndices: number[] = [];
  private readonly outSkinWeights: number[] = [];
  private readonly outIndices: number[] = [];
  private outVertexCursor = 0;

  public add(spec: PartBuildSpec): void {
    const geo = spec.geo.index ? spec.geo : spec.geo;
    const posAttr = geo.getAttribute('position');
    if (!posAttr) return;
    if (!geo.getAttribute('normal')) {
      geo.computeVertexNormals();
    }
    const normAttr = geo.getAttribute('normal');
    const uvAttr = geo.getAttribute('uv');
    const rect = ATLAS_UVS[spec.slot];

    const vCount = posAttr.count;
    const baseVertex = this.vertexCursor;
    const includeOutline = spec.outline !== false;
    const outBase = this.outVertexCursor;
    const thickness = spec.outlineThickness ?? 0.0046;

    // For outline extrusion, compute averaged normals at shared positions so hard seams never crack
    let smoothNorms: Float32Array | null = null;
    if (includeOutline) {
      smoothNorms = new Float32Array(vCount * 3);
      const map = new Map<string, [number, number, number]>();
      for (let i = 0; i < vCount; i++) {
        const key = `${Math.round(posAttr.getX(i) * 2000)},${Math.round(posAttr.getY(i) * 2000)},${Math.round(posAttr.getZ(i) * 2000)}`;
        const nx = normAttr.getX(i);
        const ny = normAttr.getY(i);
        const nz = normAttr.getZ(i);
        const cur = map.get(key);
        if (cur) {
          cur[0] += nx;
          cur[1] += ny;
          cur[2] += nz;
        } else {
          map.set(key, [nx, ny, nz]);
        }
      }
      for (let i = 0; i < vCount; i++) {
        const key = `${Math.round(posAttr.getX(i) * 2000)},${Math.round(posAttr.getY(i) * 2000)},${Math.round(posAttr.getZ(i) * 2000)}`;
        const s = map.get(key)!;
        const len = Math.hypot(s[0], s[1], s[2]) || 1;
        smoothNorms[i * 3] = s[0] / len;
        smoothNorms[i * 3 + 1] = s[1] / len;
        smoothNorms[i * 3 + 2] = s[2] / len;
      }
    }

    for (let i = 0; i < vCount; i++) {
      const px = posAttr.getX(i);
      const py = posAttr.getY(i);
      const pz = posAttr.getZ(i);
      const nx = normAttr.getX(i);
      const ny = normAttr.getY(i);
      const nz = normAttr.getZ(i);

      this.positions.push(px, py, pz);
      this.normals.push(nx, ny, nz);

      const uRaw = uvAttr ? THREE.MathUtils.clamp(uvAttr.getX(i), 0, 1) : 0.5;
      const vRaw = uvAttr ? THREE.MathUtils.clamp(uvAttr.getY(i), 0, 1) : 0.5;
      this.uvs.push(
        THREE.MathUtils.lerp(rect.u0, rect.u1, uRaw),
        THREE.MathUtils.lerp(rect.v0, rect.v1, vRaw)
      );

      let b0 = spec.boneA;
      let b1 = spec.boneB ?? 0;
      let w0 = spec.weightA ?? 1;
      let w1 = spec.boneB !== undefined ? 1 - w0 : 0;

      if (spec.blendY) {
        const t = THREE.MathUtils.clamp(
          (py - spec.blendY.yMin) / Math.max(0.0001, spec.blendY.yMax - spec.blendY.yMin),
          0,
          1
        );
        b0 = spec.blendY.boneLow;
        b1 = spec.blendY.boneHigh;
        w0 = 1 - t;
        w1 = t;
      }

      this.skinIndices.push(b0, b1, 0, 0);
      this.skinWeights.push(w0, w1, 0, 0);

      if (includeOutline && smoothNorms) {
        const snx = smoothNorms[i * 3];
        const sny = smoothNorms[i * 3 + 1];
        const snz = smoothNorms[i * 3 + 2];
        this.outPositions.push(px + snx * thickness, py + sny * thickness, pz + snz * thickness);
        this.outNormals.push(snx, sny, snz);
        this.outSkinIndices.push(b0, b1, 0, 0);
        this.outSkinWeights.push(w0, w1, 0, 0);
      }
    }

    if (geo.index) {
      const idxAttr = geo.index;
      for (let i = 0; i < idxAttr.count; i++) {
        const idx = idxAttr.getX(i);
        this.indices.push(baseVertex + idx);
        if (includeOutline) this.outIndices.push(outBase + idx);
      }
    } else {
      for (let i = 0; i < vCount; i++) {
        this.indices.push(baseVertex + i);
        if (includeOutline) this.outIndices.push(outBase + i);
      }
    }

    this.vertexCursor += vCount;
    if (includeOutline) this.outVertexCursor += vCount;
    spec.geo.dispose();
  }

  public finalize(): { bodyGeo: THREE.BufferGeometry; outlineGeo: THREE.BufferGeometry } {
    const bodyGeo = new THREE.BufferGeometry();
    bodyGeo.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
    bodyGeo.setAttribute('normal', new THREE.Float32BufferAttribute(this.normals, 3));
    bodyGeo.setAttribute('uv', new THREE.Float32BufferAttribute(this.uvs, 2));
    bodyGeo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(this.skinIndices, 4));
    bodyGeo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(this.skinWeights, 4));
    bodyGeo.setIndex(this.indices);
    bodyGeo.computeBoundingBox();
    bodyGeo.computeBoundingSphere();

    const outlineGeo = new THREE.BufferGeometry();
    outlineGeo.setAttribute('position', new THREE.Float32BufferAttribute(this.outPositions, 3));
    outlineGeo.setAttribute('normal', new THREE.Float32BufferAttribute(this.outNormals, 3));
    outlineGeo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(this.outSkinIndices, 4));
    outlineGeo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(this.outSkinWeights, 4));
    outlineGeo.setIndex(this.outIndices);
    outlineGeo.computeBoundingBox();
    outlineGeo.computeBoundingSphere();

    return { bodyGeo, outlineGeo };
  }
}

// ---------------------------------------------------------------------------
// Geometry Helpers
// ---------------------------------------------------------------------------
function transformGeo(
  geo: THREE.BufferGeometry,
  tx: number,
  ty: number,
  tz: number,
  rx = 0,
  ry = 0,
  rz = 0,
  sx = 1,
  sy = 1,
  sz = 1
): THREE.BufferGeometry {
  if (sx !== 1 || sy !== 1 || sz !== 1) geo.scale(sx, sy, sz);
  if (rx !== 0) geo.rotateX(rx);
  if (ry !== 0) geo.rotateY(ry);
  if (rz !== 0) geo.rotateZ(rz);
  if (tx !== 0 || ty !== 0 || tz !== 0) geo.translate(tx, ty, tz);
  return geo;
}

/**
 * Shared anatomical displacement for the realistic 3D human head:
 * sculpted brow ridge, soft eye-socket recesses, cheekbones, realistic nose bridge/tip,
 * subtle lip fullness, tapered jawline, and rounded chin — shared identically by both
 * the base head skull and the planar-UV photo face patch so zero seam or Z-fighting occurs!
 */
function sculptRealisticHeadVertex(x: number, y: number, z: number): [number, number, number] {
  // Subtle natural human skull shape (slightly narrower jaw, rounded cranium)
  let sx = x;
  let sy = y;
  let sz = z;
  if (sy < 0) {
    const t = THREE.MathUtils.clamp(-sy / 0.118, 0, 1);
    sx *= 1 - t * 0.27;
    sz *= 1 - t * 0.16;
    if (sz > 0) {
      // Defined anatomical jawline & subtle chin projection
      sz += t * (1 - t * 0.38) * 0.014;
    }
  } else {
    const t = THREE.MathUtils.clamp(sy / 0.118, 0, 1);
    sx *= 1 + Math.sin(t * Math.PI) * 0.025;
  }

  let rx = sx * 0.94;
  let ry = sy * 1.07;
  let rz = sz * 1.02;

  // Front-face anatomical relief (matches exact planar photo UV projection coordinates!)
  if (rz > 0.04) {
    const ax = Math.abs(rx);
    // 1. Subtle brow ridge fullness (y ≈ +0.038)
    const brow = Math.exp(-Math.pow((ry - 0.038) / 0.015, 2)) * Math.exp(-Math.pow(ax / 0.056, 2));
    rz += brow * 0.004;

    // 2. Soft eye-socket recesses (|x| ≈ 0.031, y ≈ +0.019)
    const eyeRecess =
      Math.exp(-Math.pow((ax - 0.031) / 0.019, 2)) *
      Math.exp(-Math.pow((ry - 0.019) / 0.014, 2));
    rz -= eyeRecess * 0.0045;

    // 3. Sculpted cheekbones (|x| ≈ 0.044, y ≈ -0.006)
    const cheek =
      Math.exp(-Math.pow((ax - 0.044) / 0.024, 2)) *
      Math.exp(-Math.pow((ry + 0.006) / 0.020, 2));
    rz += cheek * 0.0045;

    // 4. Realistic anatomical nose bridge & tip (centered x = 0, peak at y = -0.020)
    const noseBridge =
      Math.exp(-Math.pow(ax / 0.013, 2)) *
      Math.exp(-Math.pow((ry - 0.004) / 0.026, 2));
    const noseTip =
      Math.exp(-Math.pow(ax / 0.0145, 2)) *
      Math.exp(-Math.pow((ry + 0.021) / 0.013, 2));
    const nostrilWing =
      Math.exp(-Math.pow((ax - 0.014) / 0.0085, 2)) *
      Math.exp(-Math.pow((ry + 0.024) / 0.008, 2));
    rz += noseBridge * 0.010 + noseTip * 0.016 + nostrilWing * 0.006;

    // 5. Gentle mouth / lips contour (y ≈ -0.056)
    const lips =
      Math.exp(-Math.pow(ax / 0.024, 2)) *
      Math.exp(-Math.pow((ry + 0.056) / 0.012, 2));
    rz += lips * 0.0045;

    // 6. Soft chin projection (y ≈ -0.098)
    const chin =
      Math.exp(-Math.pow(ax / 0.024, 2)) *
      Math.exp(-Math.pow((ry + 0.098) / 0.016, 2));
    rz += chin * 0.006;
  }

  return [rx, ry, rz];
}

/** Realistic contoured 3D human head mesh with brow, cheekbones, nose, lips & jaw relief. */
function createSculptedHeadGeo(segW: number, segH: number): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(0.116, segW, segH);
  const pos = geo.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const [nx, ny, nz] = sculptRealisticHeadVertex(pos.getX(i), pos.getY(i), pos.getZ(i));
    pos.setXYZ(i, nx, ny, nz);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Curved front face patch matching the exact sculpted head relief,
 * mapped with linear planar-front orthographic UVs (ZERO spherical distortion,
 * ZERO horizontal mirroring) so DSLR portrait photos wrap crisply onto the 3D head!
 */
function createSculptedFacePatchGeo(segW: number, segH: number): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(
    0.1174,
    segW,
    segH,
    -Math.PI * 0.37,
    Math.PI * 0.74,
    Math.PI * 0.19,
    Math.PI * 0.62
  );
  // Rotate so phi center aligns straight forward with +Z (viewer's left = -X, viewer's right = +X)
  geo.rotateY(Math.PI / 2);
  const pos = geo.getAttribute('position');
  const uv = geo.getAttribute('uv');
  for (let i = 0; i < pos.count; i++) {
    const [nx, ny, nz] = sculptRealisticHeadVertex(pos.getX(i), pos.getY(i), pos.getZ(i));
    // Push outward cleanly by 1.3mm along forward-hemisphere direction to avoid Z-fighting
    const invLen = 1 / (Math.hypot(nx, ny, nz) || 1);
    const fx = nx + nx * invLen * 0.0014;
    const fy = ny + ny * invLen * 0.0014;
    const fz = nz + nz * invLen * 0.0014;
    pos.setXYZ(i, fx, fy, fz);

    // Orthographic front-camera projection UV:
    // -X (viewer's LEFT) => u = 0, +X (viewer's RIGHT) => u = 1
    // yBot = -0.114 => v = 0, yTop = +0.098 => v = 1
    const u = THREE.MathUtils.clamp((fx + 0.096) / 0.192, 0.005, 0.995);
    const v = THREE.MathUtils.clamp((fy + 0.114) / 0.212, 0.005, 0.995);
    uv.setXY(i, u, v);
  }
  geo.computeVertexNormals();
  return geo;
}

/** Fluted pleated skirt geometry around the waist/hips. */
function createPleatedSkirtGeo(radialSegs: number): THREE.BufferGeometry {
  const geo = new THREE.CylinderGeometry(0.118, 0.188, 0.24, radialSegs, 3, false);
  const pos = geo.getAttribute('position');
  const pleats = 14;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const ang = Math.atan2(z, x);
    const r = Math.hypot(x, z);
    if (r > 0.02) {
      // Deeper pleats toward the hem (y = -0.12)
      const hemFactor = THREE.MathUtils.clamp((0.12 - y) / 0.24, 0, 1);
      const ripple = 1 + Math.sin(ang * pleats) * 0.055 * hemFactor;
      // Slightly oval waist/hips (wider in X than Z)
      pos.setXYZ(i, x * ripple * 1.06, y, z * ripple * 0.88);
    }
  }
  geo.computeVertexNormals();
  return geo;
}

/** Curved tapered hair lock (bang / side lock / ponytail strand). */
function createHairLockGeo(radius: number, length: number, segs: number, curveZ = 0.018): THREE.BufferGeometry {
  const geo = new THREE.ConeGeometry(radius, length, segs, 3);
  // Tip at bottom (-Y)
  geo.rotateX(Math.PI);
  const pos = geo.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const t = THREE.MathUtils.clamp((length * 0.5 - y) / length, 0, 1); // 0 at root, 1 at tip
    pos.setXYZ(i, x * 1.15, y, z * 0.55 - t * t * curveZ);
  }
  geo.computeVertexNormals();
  return geo;
}

/** Smooth organically contoured anatomical limb (thigh, calf, bicep, forearm) via LatheGeometry instead of raw cylinders. */
function createContouredLimbGeo(
  rTop: number,
  rMid: number,
  rBot: number,
  height: number,
  segs: number,
  scaleX = 1.0,
  scaleZ = 1.0
): THREE.BufferGeometry {
  const halfH = height * 0.5;
  const pts = [
    new THREE.Vector2(rBot * 0.92, -halfH),
    new THREE.Vector2(rBot, -halfH * 0.72),
    new THREE.Vector2(THREE.MathUtils.lerp(rBot, rMid, 0.72), -halfH * 0.25),
    new THREE.Vector2(rMid, halfH * 0.16),
    new THREE.Vector2(THREE.MathUtils.lerp(rMid, rTop, 0.75), halfH * 0.65),
    new THREE.Vector2(rTop, halfH),
  ];
  const geo = new THREE.LatheGeometry(pts, segs);
  if (scaleX !== 1 || scaleZ !== 1) geo.scale(scaleX, 1, scaleZ);
  geo.computeVertexNormals();
  return geo;
}

/** Organic sculpted shirt/jacket torso with natural waist taper, ribcage fullness, subtle spine S-curve & shoulder breadth. */
function createSculptedTorsoGeo(radial: number, isAdult: boolean): THREE.BufferGeometry {
  const shoulderW = isAdult ? 0.148 : 0.136;
  const chestW = isAdult ? 0.140 : 0.130;
  const waistW = isAdult ? 0.114 : 0.110;
  const pts = [
    new THREE.Vector2(isAdult ? 0.126 : 0.118, -0.185),
    new THREE.Vector2(waistW, -0.105),
    new THREE.Vector2(THREE.MathUtils.lerp(waistW, chestW, 0.45), -0.015),
    new THREE.Vector2(chestW, 0.08),
    new THREE.Vector2(shoulderW, 0.148),
    new THREE.Vector2(0.118, 0.188),
  ];
  const geo = new THREE.LatheGeometry(pts, radial);
  geo.scale(isAdult ? 1.18 : 1.12, 1.0, 0.80);
  const pos = geo.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    let z = pos.getZ(i);
    // Subtle anatomical ribcage forward & gentle lower-back lumbar arch
    z += Math.sin((y + 0.185) / 0.373 * Math.PI * 1.4 - 0.5) * 0.010;
    // Slight realistic pectoral/chest contour
    if (z > 0.03 && y > 0.02 && y < 0.14) {
      const pec = Math.exp(-Math.pow((Math.abs(x) - 0.055) / 0.055, 2)) * Math.exp(-Math.pow((y - 0.08) / 0.055, 2));
      z += pec * 0.012;
    }
    pos.setZ(i, z);
  }
  geo.computeVertexNormals();
  return geo;
}

// ---------------------------------------------------------------------------
// Build the complete character geometry for a given LOD tier
// ---------------------------------------------------------------------------
function buildCharacterGeometryForLod(
  cfg: CharacterConfig,
  hairStyle: CharacterHairStyle,
  accessories: CharacterAccessory[],
  lod: CharacterLodTier
): { bodyGeo: THREE.BufferGeometry; outlineGeo: THREE.BufferGeometry } {
  const col = new SkinnedPartCollector();

  // High smooth anatomical tessellation so characters look like sculpted real humans
  const radial = lod === 'high' ? 20 : lod === 'medium' ? 12 : 8;
  const headSegW = lod === 'high' ? 32 : lod === 'medium' ? 18 : 10;
  const headSegH = lod === 'high' ? 26 : lod === 'medium' ? 14 : 8;
  const limbSegs = lod === 'high' ? 14 : lod === 'medium' ? 9 : 6;
  const fingerCount = lod === 'low' ? 1 : 4; // Sculpted 4 fingers + thumb on High & Medium!
  const detailOutlines = false; // No cartoon ink outlines — photorealistic PBR shading!

  const hasAcc = (a: CharacterAccessory) => accessories.includes(a);

  // =========================================================================
  // 1. LEGS, SOCKS & DETAILED SHOES (y: 0.00 .. 0.56)
  // =========================================================================
  for (const side of [-1, 1] as const) {
    const sx = side * 0.082;
    const bThigh = side < 0 ? BONE.L_THIGH : BONE.R_THIGH;
    const bShin = side < 0 ? BONE.L_SHIN : BONE.R_SHIN;
    const bFoot = side < 0 ? BONE.L_FOOT : BONE.R_FOOT;

    const isFullTrousers = cfg.id === 'survivor';

    // Upper thigh (sculpted contoured anatomical trouser/leg silhouette!)
    if (isFullTrousers) {
      col.add({
        geo: transformGeo(createContouredLimbGeo(0.070, 0.066, 0.056, 0.28, limbSegs, 1.0, 1.05), sx, 0.42, 0),
        slot: 'bottom',
        boneA: bThigh,
        blendY: { yMin: 0.40, yMax: 0.56, boneLow: bThigh, boneHigh: BONE.HIPS },
        outline: detailOutlines,
      });
    } else if (cfg.bottomStyle === 'shorts') {
      // Shorts leg cuff
      col.add({
        geo: transformGeo(createContouredLimbGeo(0.068, 0.066, 0.062, 0.16, limbSegs), sx, 0.48, 0),
        slot: 'bottom',
        boneA: bThigh,
        blendY: { yMin: 0.42, yMax: 0.56, boneLow: bThigh, boneHigh: BONE.HIPS },
        outline: detailOutlines,
      });
      // Lower thigh skin
      col.add({
        geo: transformGeo(createContouredLimbGeo(0.051, 0.049, 0.043, 0.14, limbSegs), sx, 0.35, 0),
        slot: 'skin',
        boneA: bThigh,
        outline: detailOutlines,
      });
    } else {
      // Full bare sculpted thigh beneath pleated skirt
      col.add({
        geo: transformGeo(createContouredLimbGeo(0.058, 0.053, 0.043, 0.26, limbSegs), sx, 0.42, 0),
        slot: 'skin',
        boneA: bThigh,
        outline: detailOutlines,
      });
    }

    // Knee cap sphere for clean bend articulation
    col.add({
      geo: transformGeo(new THREE.SphereGeometry(isFullTrousers ? 0.055 : 0.044, limbSegs, Math.max(6, limbSegs - 3)), sx, 0.295, 0.005),
      slot: isFullTrousers ? 'bottom' : 'skin',
      boneA: bThigh,
      boneB: bShin,
      weightA: 0.5,
      outline: false,
    });

    if (isFullTrousers) {
      // Full contoured field trouser shin down to hiking boot collar + cuffed hem
      col.add({
        geo: transformGeo(createContouredLimbGeo(0.054, 0.052, 0.045, 0.18, limbSegs), sx, 0.21, -0.002),
        slot: 'bottom',
        boneA: bShin,
        outline: detailOutlines,
      });
      if (lod !== 'low') {
        col.add({
          geo: transformGeo(new THREE.TorusGeometry(0.047, 0.008, 6, limbSegs), sx, 0.125, 0, Math.PI / 2),
          slot: 'bottom',
          boneA: bShin,
          outline: false,
        });
      }
      // Tall leather hiking boot upper shaft
      col.add({
        geo: transformGeo(createContouredLimbGeo(0.046, 0.045, 0.044, 0.075, limbSegs), sx, 0.095, 0.002),
        slot: 'shoe',
        boneA: bShin,
        outline: detailOutlines,
      });
    } else {
      // Sculpted natural calf contour (subtle gastrocnemius curve tapering to ankle!)
      col.add({
        geo: transformGeo(createContouredLimbGeo(0.044, 0.046, 0.036, 0.13, limbSegs, 0.96, 1.06), sx, 0.23, -0.003),
        slot: 'skin',
        boneA: bShin,
        outline: detailOutlines,
      });

      // Ribbed crew sock + folded top cuff
      col.add({
        geo: transformGeo(createContouredLimbGeo(0.041, 0.039, 0.036, 0.11, limbSegs), sx, 0.115, 0),
        slot: 'sock',
        boneA: bShin,
        outline: detailOutlines,
      });
      if (lod !== 'low') {
        col.add({
          geo: transformGeo(new THREE.TorusGeometry(0.040, 0.008, 6, limbSegs), sx, 0.17, 0, Math.PI / 2),
          slot: 'sock',
          boneA: bShin,
          outline: false,
        });
      }
    }

    // Rounded Sculpted Sneaker / Hiking Boot (exact ground contact at minY = 0.000, zero hard box corners!)
    col.add({
      geo: transformGeo(new THREE.CylinderGeometry(0.049, 0.051, 0.024, limbSegs), sx, 0.012, 0.034, 0, 0, 0, 1.0, 1.0, 2.25),
      slot: 'sole',
      boneA: bFoot,
      outline: detailOutlines,
    });
    // Rounded sculpted shoe upper body
    col.add({
      geo: transformGeo(
        new THREE.SphereGeometry(0.050, limbSegs, 8, 0, Math.PI * 2, 0, Math.PI * 0.56),
        sx,
        0.022,
        0.042,
        0,
        0,
        0,
        0.96,
        isFullTrousers ? 1.38 : 1.18,
        2.15
      ),
      slot: 'shoe',
      boneA: bFoot,
      outline: detailOutlines,
    });
    // Padded shoe collar & tongue detail
    if (lod !== 'low') {
      col.add({
        geo: transformGeo(new THREE.SphereGeometry(0.036, limbSegs, 6), sx, 0.072, 0.048, -0.32, 0, 0, 0.92, 0.62, 1.05),
        slot: isFullTrousers ? 'shoe' : 'sole',
        boneA: bFoot,
        outline: false,
      });
    }
  }

  // =========================================================================
  // 2. PELVIS / SHORTS OR PLEATED SKIRT + LAYERED SHIRT TORSO (y: 0.46 .. 0.99)
  // =========================================================================
  // Pelvis / hip volume
  col.add({
    geo: transformGeo(new THREE.CylinderGeometry(0.118, 0.126, 0.13, radial), 0, 0.56, 0, 0, 0, 0, 1.12, 1.0, 0.86),
    slot: 'bottom',
    boneA: BONE.HIPS,
    outline: detailOutlines,
  });

  if (cfg.bottomStyle === 'skirt') {
    col.add({
      geo: transformGeo(createPleatedSkirtGeo(lod === 'high' ? 24 : 14), 0, 0.50, 0),
      slot: 'bottom',
      boneA: BONE.HIPS,
      outline: detailOutlines,
    });
  }

  // Organic sculpted shirt/jacket torso (natural waist-to-ribcage-to-shoulder anatomical taper!)
  col.add({
    geo: transformGeo(createSculptedTorsoGeo(radial, cfg.id === 'survivor'), 0, 0.785, 0),
    slot: 'torsoDetail',
    boneA: BONE.SPINE,
    blendY: { yMin: 0.62, yMax: 0.92, boneLow: BONE.SPINE, boneHigh: BONE.CHEST },
    outline: detailOutlines,
  });

  // Shirt bottom hem band
  col.add({
    geo: transformGeo(new THREE.CylinderGeometry(0.124, 0.128, 0.048, radial), 0, 0.615, 0, 0, 0, 0, 1.12, 1.0, 0.83),
    slot: 'shirtAccent',
    boneA: BONE.SPINE,
    boneB: BONE.HIPS,
    weightA: 0.65,
    outline: detailOutlines,
  });

  // Shoulder yoke dome for smooth anime silhouette
  col.add({
    geo: transformGeo(
      new THREE.SphereGeometry(0.134, radial, 6, 0, Math.PI * 2, 0, Math.PI * 0.5),
      0,
      0.925,
      0,
      0,
      0,
      0,
      1.15,
      0.52,
      0.82
    ),
    slot: 'shirt',
    boneA: BONE.CHEST,
    outline: detailOutlines,
  });

  // Turned-down Shirt Collar + V-lapels
  col.add({
    geo: transformGeo(new THREE.CylinderGeometry(0.068, 0.088, 0.056, radial), 0, 0.975, 0.004, 0, 0, 0, 1.05, 1.0, 0.96),
    slot: 'collar',
    boneA: BONE.CHEST,
    boneB: BONE.NECK,
    weightA: 0.85,
    outline: detailOutlines,
  });
  if (lod !== 'low') {
    for (const side of [-1, 1] as const) {
      col.add({
        geo: transformGeo(
          new THREE.BoxGeometry(0.058, 0.062, 0.022),
          side * 0.052,
          0.955,
          0.086,
          -0.25,
          side * -0.32,
          side * 0.34
        ),
        slot: 'collar',
        boneA: BONE.CHEST,
        outline: false,
      });
    }
  }

  // Optional knitted scarf / ribbon bow around collar
  const defaultPalette = cfg.outfits[cfg.defaultOutfit];
  if (defaultPalette.scarfHex || cfg.id === 'survivor' || cfg.id === 'player') {
    if (cfg.id === 'survivor' || cfg.bottomStyle === 'skirt') {
      // Snug layered wrap around neck collar
      col.add({
        geo: transformGeo(
          new THREE.TorusGeometry(0.076, 0.022, 8, radial),
          0,
          0.972,
          0.008,
          Math.PI / 2,
          0,
          0,
          1.12,
          0.96,
          1.0
        ),
        slot: 'scarf',
        boneA: BONE.CHEST,
        outline: detailOutlines,
      });
      col.add({
        geo: transformGeo(
          new THREE.TorusGeometry(0.082, 0.018, 7, radial),
          0,
          0.948,
          0.014,
          Math.PI / 2 + 0.08,
          0,
          0,
          1.14,
          0.92,
          0.95
        ),
        slot: 'scarf',
        boneA: BONE.CHEST,
        outline: false,
      });
      // Softly contoured tucked scarf fold resting flush on chest
      col.add({
        geo: transformGeo(
          new THREE.CylinderGeometry(0.022, 0.016, 0.115, 7),
          -0.036,
          0.895,
          0.098,
          0.14,
          0.12,
          0.16,
          1.35,
          1.0,
          0.52
        ),
        slot: 'scarf',
        boneA: BONE.CHEST,
        outline: detailOutlines,
      });
    }
  }

  // =========================================================================
  // 3. ARMS, SLEEVES, CUFFS & SCULPTED 4-FINGER + THUMB HANDS
  // =========================================================================
  for (const side of [-1, 1] as const) {
    const bSh = side < 0 ? BONE.L_SHOULDER : BONE.R_SHOULDER;
    const bUp = side < 0 ? BONE.L_UPPER_ARM : BONE.R_UPPER_ARM;
    const bFo = side < 0 ? BONE.L_FOREARM : BONE.R_FOREARM;
    const bHa = side < 0 ? BONE.L_HAND : BONE.R_HAND;
    const bFi = side < 0 ? BONE.L_FINGERS : BONE.R_FINGERS;
    const ax = side * 0.19;

    // Shoulder sleeve cap
    col.add({
      geo: transformGeo(new THREE.SphereGeometry(0.056, limbSegs, Math.max(5, limbSegs - 2)), side * 0.168, 0.925, 0),
      slot: 'shirt',
      boneA: bSh,
      boneB: bUp,
      weightA: 0.45,
      outline: detailOutlines,
    });

    // Sculpted upper arm / sleeve
    col.add({
      geo: transformGeo(createContouredLimbGeo(0.050, 0.048, 0.041, 0.175, limbSegs), ax, 0.835, 0),
      slot: 'shirt',
      boneA: bUp,
      outline: detailOutlines,
    });

    // Sleeve cuff accent
    if (lod !== 'low') {
      col.add({
        geo: transformGeo(new THREE.CylinderGeometry(0.044, 0.045, 0.026, limbSegs), ax, 0.752, 0),
        slot: 'shirtAccent',
        boneA: bUp,
        outline: false,
      });
    }

    // Elbow joint sphere
    col.add({
      geo: transformGeo(new THREE.SphereGeometry(0.036, limbSegs, 6), ax, 0.74, 0),
      slot: cfg.id === 'survivor' ? 'shirt' : 'skin',
      boneA: bUp,
      boneB: bFo,
      weightA: 0.5,
      outline: false,
    });

    // Sculpted contoured forearm (long-sleeve coat for survivor, short-sleeve skin for kids)
    const forearmSlot: AtlasSlot = cfg.id === 'survivor' ? 'shirt' : 'skin';
    col.add({
      geo: transformGeo(createContouredLimbGeo(0.038, 0.037, 0.027, 0.155, limbSegs), ax, 0.66, 0),
      slot: forearmSlot,
      boneA: bFo,
      outline: detailOutlines,
    });

    // Sculpted Organic Rounded Hand Palm (zero box hand!)
    col.add({
      geo: transformGeo(new THREE.SphereGeometry(0.028, 10, 8), ax, 0.562, 0.004, 0, 0, 0, 0.88, 1.02, 0.52),
      slot: 'skin',
      boneA: bHa,
      outline: detailOutlines,
      outlineThickness: 0.0032,
    });

    // Thumb (slightly angled inward toward +Z)
    col.add({
      geo: transformGeo(
        new THREE.CapsuleGeometry(0.0085, 0.022, 3, 5),
        ax - side * 0.024,
        0.556,
        0.014,
        0.35,
        0,
        side * 0.55
      ),
      slot: 'skin',
      boneA: bHa,
      outline: false,
    });

    // Sculpted 4 fingers (High & Medium) or single mitten block (Low)
    if (fingerCount === 4) {
      const fLen = [0.030, 0.035, 0.032, 0.025];
      for (let fi = 0; fi < 4; fi++) {
        const fx = ax + side * (-0.017 + fi * 0.0113);
        const len = fLen[fi];
        col.add({
          geo: transformGeo(
            new THREE.CapsuleGeometry(0.0062, len * 0.58, 2, 4),
            fx,
            0.532 - len * 0.42,
            0.005
          ),
          slot: 'skin',
          boneA: bFi,
          outline: false,
        });
      }
    } else {
      col.add({
        geo: transformGeo(new THREE.BoxGeometry(0.042, 0.036, 0.018), ax, 0.522, 0.005),
        slot: 'skin',
        boneA: bFi,
        outline: false,
      });
    }
  }

  // =========================================================================
  // 4. NECK, SCULPTED HEAD, REAL PHOTO FACE PATCH, EARS & NATURAL HAIR
  // =========================================================================
  // Anatomical tapered neck + trapezius collarbone base
  col.add({
    geo: transformGeo(createContouredLimbGeo(0.041, 0.044, 0.052, 0.115, limbSegs, 0.96, 1.0), 0, 1.015, 0.002),
    slot: 'skin',
    boneA: BONE.NECK,
    blendY: { yMin: 0.96, yMax: 1.04, boneLow: BONE.CHEST, boneHigh: BONE.NECK },
    outline: detailOutlines,
  });
  if (lod !== 'low') {
    for (const side of [-1, 1] as const) {
      col.add({
        geo: transformGeo(
          new THREE.CapsuleGeometry(0.022, 0.095, 3, 6),
          side * 0.072,
          0.965,
          -0.004,
          0,
          0,
          side * 1.18
        ),
        slot: 'shirt',
        boneA: BONE.CHEST,
        outline: false,
      });
    }
  }

  const headY = 1.152;
  // Sculpted Realistic 3D Human Head (matches face patch vertex relief identically!)
  col.add({
    geo: transformGeo(createSculptedHeadGeo(headSegW, headSegH), 0, headY, 0.004),
    slot: 'skin',
    boneA: BONE.HEAD,
    outline: detailOutlines,
    outlineThickness: 0.0052,
  });

  // Contoured Front Face Patch (orthographic-projected UV mapped to unique real photo!)
  col.add({
    geo: transformGeo(createSculptedFacePatchGeo(Math.max(16, headSegW - 2), Math.max(12, headSegH - 2)), 0, headY, 0.004),
    slot: 'face',
    boneA: BONE.HEAD,
    outline: false,
  });

  // Realistic sculpted outer ears with soft helix rim
  for (const side of [-1, 1] as const) {
    col.add({
      geo: transformGeo(
        new THREE.SphereGeometry(0.022, 9, 8),
        side * 0.106,
        headY - 0.004,
        -0.008,
        0,
        side * -0.18,
        side * -0.14,
        0.46,
        1.16,
        0.82
      ),
      slot: 'skin',
      boneA: BONE.HEAD,
      outline: detailOutlines,
      outlineThickness: 0.003,
    });
    if (lod === 'high') {
      col.add({
        geo: transformGeo(
          new THREE.TorusGeometry(0.015, 0.0045, 5, 10, Math.PI * 1.35),
          side * 0.111,
          headY - 0.002,
          -0.010,
          0,
          side * (Math.PI * 0.45),
          side * -0.20,
          0.9,
          1.25,
          1.0
        ),
        slot: 'skin',
        boneA: BONE.HEAD,
        outline: false,
      });
    }
  }

  // Layered Sculpted Realistic Hair (4 distinct hairstyles — framed cleanly above brows so real photo faces shine unobstructed!)
  const hairSeg = lod === 'high' ? 18 : lod === 'medium' ? 12 : 8;
  const lockSeg = lod === 'high' ? 7 : 5;

  // Base sculpted hair crown cap sitting slightly higher so forehead & brows stay clearly visible
  col.add({
    geo: transformGeo(
      new THREE.SphereGeometry(0.123, hairSeg, Math.max(8, hairSeg - 4), 0, Math.PI * 2, 0, Math.PI * 0.56),
      0,
      headY + 0.028,
      -0.012,
      -0.18,
      0,
      0,
      1.01,
      1.04,
      1.06
    ),
    slot: 'hair',
    boneA: BONE.HEAD,
    outline: detailOutlines,
    outlineThickness: 0.0054,
  });

  // Back hair volume covering occiput & nape
  col.add({
    geo: transformGeo(
      new THREE.SphereGeometry(0.118, hairSeg, 10),
      0,
      headY - 0.012,
      -0.056,
      0,
      0,
      0,
      0.96,
      1.02,
      0.72
    ),
    slot: 'hair',
    boneA: BONE.HEAD,
    outline: detailOutlines,
  });

  if (hairStyle === 'messy_short') {
    // Natural swept textured fringe sitting high above the real photo eyebrows
    const bangs: Array<[number, number, number, number, number, number]> = [
      [-0.072, 0.094, 0.078, 0.34, 0.38, 0.068],
      [-0.036, 0.104, 0.092, 0.24, 0.22, 0.062],
      [0.006, 0.108, 0.094, -0.14, -0.06, 0.058],
      [0.044, 0.102, 0.090, -0.26, -0.24, 0.064],
      [0.076, 0.092, 0.074, -0.36, -0.40, 0.066],
    ];
    for (const [bx, by, bz, rz, ry, len] of bangs) {
      col.add({
        geo: transformGeo(createHairLockGeo(0.025, len, lockSeg, 0.016), bx, headY + by, bz, -0.28, ry, rz),
        slot: 'hair',
        boneA: BONE.HEAD,
        outline: detailOutlines,
        outlineThickness: 0.0038,
      });
    }
    // Natural tapered sideburns framing temples cleanly
    for (const side of [-1, 1] as const) {
      col.add({
        geo: transformGeo(createHairLockGeo(0.020, 0.092, lockSeg, 0.010), side * 0.104, headY + 0.024, 0.022, 0, side * 0.26, side * -0.10),
        slot: 'hair',
        boneA: BONE.HEAD,
        outline: detailOutlines,
        outlineThickness: 0.0035,
      });
    }
  } else if (hairStyle === 'side_part') {
    // Classic adult swept side-part hair leaving forehead & brow clearly visible
    const bangs: Array<[number, number, number, number, number, number]> = [
      [-0.074, 0.090, 0.076, 0.36, 0.34, 0.072],
      [-0.030, 0.104, 0.092, 0.44, 0.16, 0.068],
      [0.022, 0.108, 0.093, -0.34, -0.10, 0.064],
      [0.066, 0.095, 0.080, -0.40, -0.30, 0.068],
    ];
    for (const [bx, by, bz, rz, ry, len] of bangs) {
      col.add({
        geo: transformGeo(createHairLockGeo(0.027, len, lockSeg, 0.016), bx, headY + by, bz, -0.26, ry, rz),
        slot: 'hair',
        boneA: BONE.HEAD,
        outline: detailOutlines,
        outlineThickness: 0.0038,
      });
    }
    for (const side of [-1, 1] as const) {
      col.add({
        geo: transformGeo(createHairLockGeo(0.022, 0.105, lockSeg, 0.012), side * 0.106, headY + 0.016, 0.016, 0, side * 0.22, side * -0.06),
        slot: 'hair',
        boneA: BONE.HEAD,
        outline: detailOutlines,
        outlineThickness: 0.0035,
      });
    }
  } else if (hairStyle === 'bob_cut') {
    // Sleek face-framing chin-length bob curtains with soft high parted fringe
    for (const [i, rz] of [[-2, 0.34], [-1, 0.24], [1, -0.24], [2, -0.34]] as const) {
      col.add({
        geo: transformGeo(
          createHairLockGeo(0.026, 0.068, lockSeg, 0.014),
          i * 0.032,
          headY + 0.102 - Math.abs(i) * 0.008,
          0.092 - Math.abs(i) * 0.014,
          -0.28,
          -i * 0.16,
          rz
        ),
        slot: 'hair',
        boneA: BONE.HEAD,
        outline: detailOutlines,
        outlineThickness: 0.0036,
      });
    }
    // Chin-length bob side curtains tucked cleanly beside cheeks (never covering real photo eyes!)
    for (const side of [-1, 1] as const) {
      col.add({
        geo: transformGeo(
          new THREE.CapsuleGeometry(0.034, 0.155, 5, lockSeg + 3),
          side * 0.114,
          headY - 0.028,
          -0.006,
          0.08,
          0,
          side * 0.14,
          0.84,
          1.0,
          1.22
        ),
        slot: 'hair',
        boneA: BONE.HEAD,
        outline: detailOutlines,
        outlineThickness: 0.0044,
      });
    }
    // Full rounded back bob skirt
    col.add({
      geo: transformGeo(
        new THREE.CylinderGeometry(0.114, 0.128, 0.165, hairSeg),
        0,
        headY - 0.044,
        -0.042,
        0.12,
        0,
        0,
        1.02,
        1.0,
        0.78
      ),
      slot: 'hair',
      boneA: BONE.HEAD,
      outline: detailOutlines,
    });
  } else if (hairStyle === 'ponytail') {
    // Pulled-back athletic swept hairline + tied high ponytail in back
    for (const [bx, by, bz, rz, len] of [
      [-0.064, 0.094, 0.082, 0.34, 0.066],
      [-0.018, 0.106, 0.094, 0.18, 0.056],
      [0.028, 0.104, 0.092, -0.22, 0.058],
      [0.068, 0.092, 0.080, -0.34, 0.066],
    ] as const) {
      col.add({
        geo: transformGeo(createHairLockGeo(0.024, len, lockSeg, 0.014), bx, headY + by, bz, -0.28, 0, rz),
        slot: 'hair',
        boneA: BONE.HEAD,
        outline: detailOutlines,
        outlineThickness: 0.0036,
      });
    }
    // Hair tie ring at back crown
    col.add({
      geo: transformGeo(new THREE.TorusGeometry(0.028, 0.010, 6, 12), 0, headY + 0.046, -0.124, 0.4),
      slot: 'scarf',
      boneA: BONE.HEAD,
      outline: false,
    });
    // Flowing layered ponytail clusters sweeping down the back
    col.add({
      geo: transformGeo(createHairLockGeo(0.046, 0.24, lockSeg + 2, -0.045), 0, headY - 0.042, -0.178, 0.36, 0, 0),
      slot: 'hair',
      boneA: BONE.HEAD,
      outline: detailOutlines,
      outlineThickness: 0.0046,
    });
    for (const side of [-1, 1] as const) {
      col.add({
        geo: transformGeo(createHairLockGeo(0.027, 0.19, lockSeg, -0.032), side * 0.032, headY - 0.036, -0.170, 0.32, side * 0.22, side * -0.14),
        slot: 'hair',
        boneA: BONE.HEAD,
        outline: false,
      });
    }
  }

  // =========================================================================
  // 5. ACCESSORIES (glasses, bag, cap, torch_strap) — aligned to real photos!
  // =========================================================================
  if (hasAcc('glasses')) {
    const gy = headY + 0.020; // Aligned cleanly with survivor's photographed eyes!
    const gz = 0.118;
    for (const side of [-1, 1] as const) {
      // Slim metallic frame rim
      col.add({
        geo: transformGeo(new THREE.TorusGeometry(0.023, 0.0028, 6, 16), side * 0.035, gy, gz, 0, side * -0.14, 0, 1.12, 0.86, 1.0),
        slot: 'glassesFrame',
        boneA: BONE.HEAD,
        outline: false,
      });
      // Temple arm back to ear
      col.add({
        geo: transformGeo(new THREE.BoxGeometry(0.0032, 0.004, 0.105), side * 0.063, gy + 0.003, gz - 0.056, 0, side * 0.34),
        slot: 'glassesFrame',
        boneA: BONE.HEAD,
        outline: false,
      });
    }
    // Bridge bar
    col.add({
      geo: transformGeo(new THREE.BoxGeometry(0.024, 0.0035, 0.0035), 0, gy + 0.004, gz + 0.004),
      slot: 'glassesFrame',
      boneA: BONE.HEAD,
      outline: false,
    });
  }

  if (hasAcc('cap')) {
    // Sporty cap crown & curved visor sitting snugly atop hair
    col.add({
      geo: transformGeo(
        new THREE.SphereGeometry(0.135, hairSeg, 7, 0, Math.PI * 2, 0, Math.PI * 0.48),
        0,
        headY + 0.038,
        -0.004,
        -0.12,
        0,
        0,
        1.03,
        0.96,
        1.05
      ),
      slot: 'cap',
      boneA: BONE.HEAD,
      outline: detailOutlines,
      outlineThickness: 0.0042,
    });
    // Cap visor bill projecting forward (+Z)
    col.add({
      geo: transformGeo(
        new THREE.CylinderGeometry(0.105, 0.115, 0.014, 10, 1, false, -Math.PI * 0.45, Math.PI * 0.9),
        0,
        headY + 0.068,
        0.098,
        0.16,
        0,
        0,
        1.05,
        1.0,
        1.15
      ),
      slot: 'cap',
      boneA: BONE.HEAD,
      outline: detailOutlines,
      outlineThickness: 0.0036,
    });
    // Crown button
    col.add({
      geo: transformGeo(new THREE.SphereGeometry(0.012, 6, 5), 0, headY + 0.168, -0.018),
      slot: 'collar',
      boneA: BONE.HEAD,
      outline: false,
    });
  }

  if (hasAcc('bag')) {
    // Cross-body explorer shoulder strap + leather/canvas side satchel + brass clasp
    col.add({
      geo: transformGeo(
        new THREE.TorusGeometry(0.195, 0.014, 6, 18),
        0,
        0.79,
        0.004,
        0,
        0,
        0.58,
        0.86,
        1.12,
        0.64
      ),
      slot: 'leather',
      boneA: BONE.CHEST,
      boneB: BONE.SPINE,
      weightA: 0.65,
      outline: false,
    });
    // Satchel body resting on left hip/side
    col.add({
      geo: transformGeo(new THREE.BoxGeometry(0.088, 0.165, 0.145), -0.175, 0.615, -0.015, 0, 0, 0.12),
      slot: 'leather',
      boneA: BONE.HIPS,
      boneB: BONE.SPINE,
      weightA: 0.7,
      outline: detailOutlines,
      outlineThickness: 0.0038,
    });
    // Flap & brass clasp
    col.add({
      geo: transformGeo(new THREE.BoxGeometry(0.022, 0.036, 0.034), -0.222, 0.625, 0.0),
      slot: 'metal',
      boneA: BONE.HIPS,
      outline: false,
    });
  }

  if (hasAcc('torch_strap')) {
    // Utility belt + clipped mini-torch on right hip (ready for night exploration!)
    col.add({
      geo: transformGeo(new THREE.CylinderGeometry(0.130, 0.130, 0.032, radial), 0, 0.605, 0, 0, 0, 0, 1.12, 1.0, 0.85),
      slot: 'leather',
      boneA: BONE.HIPS,
      outline: false,
    });
    // Belt buckle
    col.add({
      geo: transformGeo(new THREE.BoxGeometry(0.036, 0.038, 0.018), 0, 0.605, 0.112),
      slot: 'metal',
      boneA: BONE.HIPS,
      outline: false,
    });
    // Clipped aluminum flashlight cylinder + glowing lens cap on right hip
    col.add({
      geo: transformGeo(new THREE.CylinderGeometry(0.018, 0.015, 0.12, 8), 0.155, 0.59, 0.03, 0.35, 0, -0.22),
      slot: 'metal',
      boneA: BONE.HIPS,
      outline: detailOutlines,
      outlineThickness: 0.0028,
    });
    col.add({
      geo: transformGeo(new THREE.CylinderGeometry(0.021, 0.018, 0.018, 8), 0.168, 0.535, 0.052, 0.35, 0, -0.22),
      slot: 'torchGlow',
      boneA: BONE.HIPS,
      outline: false,
    });
  }

  return col.finalize();
}

// ---------------------------------------------------------------------------
// Skeleton Builder (bind pose matches exact geometry coordinates above!)
// ---------------------------------------------------------------------------
function createCharacterSkeleton(): { skeleton: THREE.Skeleton; bones: THREE.Bone[] } {
  const bones: THREE.Bone[] = BONE_NAMES.map((name) => {
    const b = new THREE.Bone();
    b.name = name;
    return b;
  });

  // Relative local offsets from parent bone
  bones[BONE.HIPS].position.set(0, 0.56, 0);

  bones[BONE.SPINE].position.set(0, 0.12, 0);
  bones[BONE.HIPS].add(bones[BONE.SPINE]);

  bones[BONE.CHEST].position.set(0, 0.16, 0);
  bones[BONE.SPINE].add(bones[BONE.CHEST]);

  bones[BONE.NECK].position.set(0, 0.13, 0);
  bones[BONE.CHEST].add(bones[BONE.NECK]);

  bones[BONE.HEAD].position.set(0, 0.09, 0);
  bones[BONE.NECK].add(bones[BONE.HEAD]);

  // Left arm chain
  bones[BONE.L_SHOULDER].position.set(-0.125, 0.085, 0);
  bones[BONE.CHEST].add(bones[BONE.L_SHOULDER]);
  bones[BONE.L_UPPER_ARM].position.set(-0.065, -0.005, 0);
  bones[BONE.L_SHOULDER].add(bones[BONE.L_UPPER_ARM]);
  bones[BONE.L_FOREARM].position.set(0, -0.18, 0);
  bones[BONE.L_UPPER_ARM].add(bones[BONE.L_FOREARM]);
  bones[BONE.L_HAND].position.set(0, -0.16, 0);
  bones[BONE.L_FOREARM].add(bones[BONE.L_HAND]);
  bones[BONE.L_FINGERS].position.set(0, -0.045, 0.005);
  bones[BONE.L_HAND].add(bones[BONE.L_FINGERS]);

  // Right arm chain
  bones[BONE.R_SHOULDER].position.set(0.125, 0.085, 0);
  bones[BONE.CHEST].add(bones[BONE.R_SHOULDER]);
  bones[BONE.R_UPPER_ARM].position.set(0.065, -0.005, 0);
  bones[BONE.R_SHOULDER].add(bones[BONE.R_UPPER_ARM]);
  bones[BONE.R_FOREARM].position.set(0, -0.18, 0);
  bones[BONE.R_UPPER_ARM].add(bones[BONE.R_FOREARM]);
  bones[BONE.R_HAND].position.set(0, -0.16, 0);
  bones[BONE.R_FOREARM].add(bones[BONE.R_HAND]);
  bones[BONE.R_FINGERS].position.set(0, -0.045, 0.005);
  bones[BONE.R_HAND].add(bones[BONE.R_FINGERS]);

  // Left leg chain
  bones[BONE.L_THIGH].position.set(-0.082, -0.02, 0);
  bones[BONE.HIPS].add(bones[BONE.L_THIGH]);
  bones[BONE.L_SHIN].position.set(0, -0.245, 0);
  bones[BONE.L_THIGH].add(bones[BONE.L_SHIN]);
  bones[BONE.L_FOOT].position.set(0, -0.235, 0);
  bones[BONE.L_SHIN].add(bones[BONE.L_FOOT]);

  // Right leg chain
  bones[BONE.R_THIGH].position.set(0.082, -0.02, 0);
  bones[BONE.HIPS].add(bones[BONE.R_THIGH]);
  bones[BONE.R_SHIN].position.set(0, -0.245, 0);
  bones[BONE.R_THIGH].add(bones[BONE.R_SHIN]);
  bones[BONE.R_FOOT].position.set(0, -0.235, 0);
  bones[BONE.R_SHIN].add(bones[BONE.R_FOOT]);

  bones[BONE.HIPS].updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton(bones);
  return { skeleton, bones };
}

// ---------------------------------------------------------------------------
// Dynamic 512x512 Character Atlas Painter (Face + Outfit + Hair Sheen)
// ---------------------------------------------------------------------------
function shadeHex(hex: string, factor: number): string {
  const c = new THREE.Color(hex);
  c.multiplyScalar(factor);
  return `#${c.getHexString()}`;
}

function paintOutfitRegion(
  ctx: CanvasRenderingContext2D,
  cfg: CharacterConfig,
  skinTone: string,
  hairColor: string,
  palette: CharacterOutfitPalette
): void {
  const fillSwatch = (col: number, row: number, hex: string, stripeHex?: string, noiseAmt = 0.04) => {
    const x = 512 + col * SWATCH_CELL;
    const y = row * SWATCH_CELL;
    ctx.fillStyle = hex;
    ctx.fillRect(x, y, SWATCH_CELL, SWATCH_CELL);
    // Realistic subtle material shading & depth gradient
    const grad = ctx.createLinearGradient(x, y, x, y + SWATCH_CELL);
    grad.addColorStop(0, 'rgba(255,255,255,0.06)');
    grad.addColorStop(1, 'rgba(18,14,22,0.10)');
    ctx.fillStyle = grad;
    ctx.fillRect(x, y, SWATCH_CELL, SWATCH_CELL);
    // Micro fabric / grain weave lines
    if (noiseAmt > 0) {
      ctx.fillStyle = `rgba(255,255,255,${noiseAmt * 0.6})`;
      for (let wy = y + 3; wy < y + SWATCH_CELL; wy += 6) {
        ctx.fillRect(x, wy, SWATCH_CELL, 1.5);
      }
      ctx.fillStyle = `rgba(0,0,0,${noiseAmt * 0.7})`;
      for (let wx = x + 3; wx < x + SWATCH_CELL; wx += 7) {
        ctx.fillRect(wx, y, 1.5, SWATCH_CELL);
      }
    }
    if (stripeHex) {
      ctx.fillStyle = stripeHex;
      for (let sy = y + 12; sy < y + SWATCH_CELL - 8; sy += 28) {
        ctx.fillRect(x, sy, SWATCH_CELL, 10);
      }
    }
  };

  fillSwatch(0, 0, skinTone, undefined, 0.015);
  fillSwatch(1, 0, palette.shirtHex, palette.stripedShirt ? palette.shirtAccentHex : undefined, 0.045);
  fillSwatch(2, 0, palette.shirtAccentHex, undefined, 0.045);
  fillSwatch(3, 0, palette.collarHex, undefined, 0.04);
  fillSwatch(0, 1, palette.bottomHex, undefined, 0.055);
  fillSwatch(1, 1, palette.sockHex, undefined, 0.065);
  fillSwatch(2, 1, palette.shoeHex, undefined, 0.03);
  fillSwatch(3, 1, palette.soleHex, undefined, 0.04);
  fillSwatch(0, 2, palette.scarfHex ?? '#d46b50', undefined, 0.08);
  fillSwatch(1, 2, '#5e3d28', undefined, 0.04); // Rich pebbled saddle leather
  fillSwatch(2, 2, '#cfd6de', undefined, 0.01); // Brushed steel / aluminum
  fillSwatch(3, 2, '#242026', undefined, 0.01); // Glasses rim metal
  fillSwatch(0, 3, '#cde3f2', undefined, 0.0); // Glass lens tint
  fillSwatch(1, 3, palette.shirtHex, undefined, 0.045); // Cap twill
  fillSwatch(2, 3, '#fff0b3', undefined, 0.0); // Torch lens glow

  // Realistic sneaker/boot eyelets & criss-cross laces painted onto shoe swatch (col 2, row 1)
  ctx.strokeStyle = palette.soleHex;
  ctx.lineWidth = 4.5;
  ctx.lineCap = 'round';
  for (let i = 0; i < 4; i++) {
    const ly = 128 + 30 + i * 20;
    ctx.beginPath();
    ctx.moveTo(512 + 256 + 34, ly);
    ctx.lineTo(512 + 256 + 94, ly + 8);
    ctx.moveTo(512 + 256 + 94, ly);
    ctx.lineTo(512 + 256 + 34, ly + 8);
    ctx.stroke();
  }

  // Bottom-left quadrant (0..512, 512..1024): High-Res Torso Shirt/Jacket Fabric Detail
  const clothGrad = ctx.createLinearGradient(0, 512, 0, 1024);
  clothGrad.addColorStop(0, shadeHex(palette.shirtHex, 1.05));
  clothGrad.addColorStop(0.55, palette.shirtHex);
  clothGrad.addColorStop(1, shadeHex(palette.shirtHex, 0.85));
  ctx.fillStyle = clothGrad;
  ctx.fillRect(0, 512, 512, 512);

  // Fine woven textile warp & weft grain
  ctx.fillStyle = 'rgba(255,255,255,0.032)';
  for (let wy = 514; wy < 1024; wy += 5) {
    ctx.fillRect(0, wy, 512, 2);
  }
  ctx.fillStyle = 'rgba(0,0,0,0.036)';
  for (let wx = 2; wx < 512; wx += 6) {
    ctx.fillRect(wx, 512, 2, 512);
  }

  if (palette.stripedShirt) {
    ctx.fillStyle = palette.shirtAccentHex;
    for (let sy = 544; sy < 1000; sy += 56) {
      ctx.fillRect(0, sy, 512, 20);
    }
  }
  // Natural vertical fabric drape shadows
  ctx.strokeStyle = shadeHex(palette.shirtHex, 0.78);
  ctx.lineWidth = 5.5;
  for (const fx of [76, 164, 348, 436]) {
    ctx.beginPath();
    ctx.moveTo(fx, 572);
    ctx.quadraticCurveTo(fx + 10, 770, fx - 6, 992);
    ctx.stroke();
  }
  // Tailored button placket / storm flap & realistic horn/brass buttons (centered at x = 256)
  ctx.fillStyle = shadeHex(palette.shirtHex, 0.86);
  ctx.fillRect(236, 540, 40, 464);
  ctx.strokeStyle = shadeHex(palette.shirtHex, 0.68);
  ctx.lineWidth = 2.6;
  ctx.strokeRect(236, 540, 40, 464);
  ctx.fillStyle = cfg.id === 'survivor' ? '#c9a66b' : palette.collarHex;
  for (const by of [616, 708, 800, 892]) {
    ctx.beginPath();
    ctx.arc(256, by, 7.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.28)';
    ctx.lineWidth = 1.6;
    ctx.stroke();
  }
  // Tailored chest cargo pockets with buttoned flaps & double stitching
  const pockets = cfg.id === 'survivor' ? [136, 304] : [308];
  for (const px of pockets) {
    ctx.fillStyle = shadeHex(palette.shirtHex, 0.92);
    ctx.fillRect(px, 660, 72, 76);
    ctx.strokeStyle = shadeHex(palette.shirtHex, 0.66);
    ctx.lineWidth = 3.2;
    ctx.strokeRect(px, 660, 72, 76);
    ctx.fillStyle = shadeHex(palette.shirtHex, 0.83);
    ctx.fillRect(px - 2, 656, 76, 26);
    ctx.strokeRect(px - 2, 656, 76, 26);
    ctx.fillStyle = cfg.id === 'survivor' ? '#c9a66b' : palette.collarHex;
    ctx.beginPath();
    ctx.arc(px + 36, 672, 4.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Bottom-right quadrant (512..1024, 512..1024): High-Res Realistic Layered Hair Strands
  const hGrad = ctx.createLinearGradient(512, 512, 512, 1024);
  hGrad.addColorStop(0.0, shadeHex(hairColor, 1.02));
  hGrad.addColorStop(0.26, cfg.hairHighlight);
  hGrad.addColorStop(0.50, hairColor);
  hGrad.addColorStop(1.0, shadeHex(hairColor, 0.68));
  ctx.fillStyle = hGrad;
  ctx.fillRect(512, 512, 512, 512);

  // Dense fine hair fiber micro-strands (light sheen & deep shadow fibers)
  for (let hx = 516; hx < 1022; hx += 4) {
    ctx.strokeStyle = hx % 12 === 0 ? 'rgba(255,255,255,0.11)' : 'rgba(0,0,0,0.18)';
    ctx.lineWidth = hx % 16 === 0 ? 2.4 : 1.4;
    ctx.beginPath();
    ctx.moveTo(hx, 514);
    ctx.quadraticCurveTo(hx + ((hx % 24) - 12) * 0.45, 768, hx + ((hx % 18) - 9) * 0.35, 1022);
    ctx.stroke();
  }
}

/**
 * Composites the real DSLR portrait photo cleanly onto the 512x512 face atlas quadrant
 * with soft elliptical edge feathering so the photo blends invisibly into the 3D head's skin!
 * Layers subtle non-destructive blink eyelids & talk-blip mouth modulation on top.
 */
function paintPhotoFaceRegion(
  ctx: CanvasRenderingContext2D,
  charId: string,
  asset: LoadedFaceAsset,
  expression: CharacterExpression,
  mouth: CharacterMouthShape,
  blink01: number
): boolean {
  const spec = FACE_PHOTO_SPECS[charId] ?? FACE_PHOTO_SPECS.player;
  if (!spec) return false;

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, FACE_QUAD, FACE_QUAD);
  ctx.clip();

  // Fill seamless edge base with photo-matched cheek skin tone
  ctx.fillStyle = asset.matchedSkinHex;
  ctx.fillRect(0, 0, FACE_QUAD, FACE_QUAD);

  // Reuse module-level scratch canvas (zero allocations on blink/talk!)
  const off = getPhotoScratchCanvas(FACE_QUAD);
  const octx = off.getContext('2d');
  if (!octx) {
    ctx.restore();
    return false;
  }
  octx.clearRect(0, 0, FACE_QUAD, FACE_QUAD);

  const iw = asset.img.naturalWidth || asset.img.width;
  const ih = asset.img.naturalHeight || asset.img.height;
  if (iw <= 0 || ih <= 0) {
    ctx.restore();
    return false;
  }

  const sx = spec.crop.x * iw;
  const sy = spec.crop.y * ih;
  const sw = spec.crop.w * iw;
  const sh = spec.crop.h * ih;
  octx.drawImage(asset.img, sx, sy, sw, sh, 0, 0, FACE_QUAD, FACE_QUAD);

  // Soft elliptical alpha mask melts forehead, temples, jaw, and chin invisibly into 3D skin
  octx.globalCompositeOperation = 'destination-in';
  const mask = octx.createRadialGradient(256, 256, 152, 256, 256, 252);
  mask.addColorStop(0.0, 'rgba(255,255,255,1.0)');
  mask.addColorStop(0.76, 'rgba(255,255,255,1.0)');
  mask.addColorStop(0.92, 'rgba(255,255,255,0.55)');
  mask.addColorStop(1.0, 'rgba(255,255,255,0.0)');
  octx.fillStyle = mask;
  octx.fillRect(0, 0, FACE_QUAD, FACE_QUAD);
  octx.globalCompositeOperation = 'source-over';

  ctx.drawImage(off, 0, 0);

  // Subtle natural expression tint (preserves crisp real photo underneath!)
  if (expression === 'scared') {
    ctx.fillStyle = 'rgba(190, 205, 225, 0.14)';
    ctx.fillRect(0, 0, FACE_QUAD, FACE_QUAD);
  } else if (expression === 'happy') {
    ctx.fillStyle = 'rgba(255, 196, 176, 0.08)';
    ctx.fillRect(0, 0, FACE_QUAD, FACE_QUAD);
  }

  // Subtle natural eyelid blink right over each character's actual photographed eyes
  const eyeY = spec.eyeYNorm * FACE_QUAD;
  const eyeDx = spec.eyeOffsetXNorm * FACE_QUAD;
  if (blink01 > 0.45) {
    for (const ex of [256 - eyeDx, 256 + eyeDx]) {
      ctx.fillStyle = asset.matchedSkinHex;
      ctx.beginPath();
      ctx.ellipse(ex, eyeY, 44, 22, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(38, 26, 24, 0.85)';
      ctx.lineWidth = 5.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(ex - 38, eyeY + 2);
      ctx.quadraticCurveTo(ex, eyeY + 11, ex + 38, eyeY + 2);
      ctx.stroke();
    }
  }

  // Subtle lip-sync mouth modulation during speech / surprise (never ruins neutral real photo!)
  const mouthY = spec.mouthYNorm * FACE_QUAD;
  if (mouth === 'openA' || mouth === 'openO') {
    const rx = mouth === 'openA' ? 28 : 19;
    const ry = mouth === 'openA' ? 18 : 17;
    ctx.fillStyle = 'rgba(58, 22, 24, 0.82)';
    ctx.beginPath();
    ctx.ellipse(256, mouthY + 4, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(242, 232, 226, 0.65)';
    ctx.beginPath();
    ctx.ellipse(256, mouthY - ry * 0.42 + 4, rx * 0.68, 4.5, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
  return true;
}

function paintAnimeFaceRegion(
  ctx: CanvasRenderingContext2D,
  cfg: CharacterConfig,
  skinTone: string,
  hairColor: string,
  expression: CharacterExpression,
  mouth: CharacterMouthShape,
  blink01: number,
  lookX: number,
  lookY: number
): void {
  // Fallback painted face inside top-left 512x512 quadrant (scaled 2x cleanly until real photo finishes loading!)
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, FACE_QUAD, FACE_QUAD);
  ctx.clip();
  ctx.scale(2, 2);

  // Warm sculpted skin base with soft temple, forehead & jaw contour shading
  const skinGrad = ctx.createRadialGradient(128, 134, 18, 128, 128, 148);
  skinGrad.addColorStop(0, shadeHex(skinTone, 1.03));
  skinGrad.addColorStop(0.72, skinTone);
  skinGrad.addColorStop(1, shadeHex(skinTone, 0.88));
  ctx.fillStyle = skinGrad;
  ctx.fillRect(0, 0, 256, 256);

  // Soft upper hair-cast brow shadow
  const browShade = ctx.createLinearGradient(0, 0, 0, 86);
  browShade.addColorStop(0, 'rgba(138, 86, 66, 0.20)');
  browShade.addColorStop(1, 'rgba(138, 86, 66, 0.0)');
  ctx.fillStyle = browShade;
  ctx.fillRect(0, 0, 256, 86);

  // Subtle natural cheek warmth (soft radial gradient instead of flat ovals)
  const blushAlpha = expression === 'happy' ? 0.30 : expression === 'scared' ? 0.12 : 0.22;
  for (const bx of [68, 188]) {
    const blush = ctx.createRadialGradient(bx, 154, 2, bx, 154, 28);
    blush.addColorStop(0, cfg.blushTone);
    blush.addColorStop(1, 'rgba(240,150,140,0.0)');
    ctx.globalAlpha = blushAlpha;
    ctx.fillStyle = blush;
    ctx.beginPath();
    ctx.arc(bx, 154, 28, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1.0;

  // Eyes (left center x=83, right center x=173, y=126)
  const isRealisticNpc = cfg.id === 'survivor';
  const eyeScaleY =
    (isRealisticNpc ? 0.84 : 1.0) *
    (expression === 'surprised' ? 1.14 : expression === 'scared' ? 1.06 : expression === 'determined' ? 0.88 : 1.0);
  const irisScale = expression === 'scared' ? 0.78 : expression === 'surprised' ? 0.86 : isRealisticNpc ? 0.86 : 1.0;
  const pupilOffX = THREE.MathUtils.clamp(lookX, -1, 1) * 6.5;
  const pupilOffY = THREE.MathUtils.clamp(lookY, -1, 1) * 4.5;

  const isClosedHappy = expression === 'happy' && blink01 < 0.2;
  const isBlinking = blink01 > 0.45;

  for (let ei = 0; ei < 2; ei++) {
    const side = ei === 0 ? -1 : 1;
    const ex = ei === 0 ? 83 : 173;
    const ey = 126;

    // Subtle upper eye-socket crease for depth
    ctx.strokeStyle = shadeHex(skinTone, 0.76);
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(ex, ey + 2, 22, Math.PI * 1.18, Math.PI * 1.82);
    ctx.stroke();

    if (isBlinking) {
      // Closed blink arc
      ctx.strokeStyle = '#251d1b';
      ctx.lineWidth = 4.0;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(ex - 19, ey + 2);
      ctx.quadraticCurveTo(ex, ey + 8, ex + 19, ey + 2);
      ctx.stroke();
    } else if (isClosedHappy) {
      // Joyful curved smile eyes (^ ^)
      ctx.strokeStyle = '#251d1b';
      ctx.lineWidth = 4.4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(ex - 19, ey + 5);
      ctx.quadraticCurveTo(ex, ey - 12, ex + 19, ey + 5);
      ctx.stroke();
    } else {
      // Refined almond sclera with subtle off-white natural shading
      const rx = isRealisticNpc ? 20 : 21;
      const ry = 21.5 * eyeScaleY;
      const scleraGrad = ctx.createLinearGradient(ex, ey - ry, ex, ey + ry);
      scleraGrad.addColorStop(0, '#dde1e8');
      scleraGrad.addColorStop(0.28, '#ffffff');
      scleraGrad.addColorStop(1, '#f7f4f0');
      ctx.fillStyle = scleraGrad;
      ctx.beginPath();
      ctx.ellipse(ex, ey, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();

      // Clip iris & pupil inside sclera
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(ex, ey, rx - 0.8, ry - 0.8, 0, 0, Math.PI * 2);
      ctx.clip();

      // Multi-layered iris with dark limbal ring & sunlit lower bounce
      const ix = ex + pupilOffX;
      const iy = ey + 1.5 + pupilOffY;
      const irX = 13.0 * irisScale;
      const irY = 16.0 * irisScale * eyeScaleY;

      const irisGrad = ctx.createLinearGradient(ix, iy - irY, ix, iy + irY);
      irisGrad.addColorStop(0, shadeHex(cfg.eyeColor, 0.45));
      irisGrad.addColorStop(0.52, cfg.eyeColor);
      irisGrad.addColorStop(0.85, shadeHex(cfg.eyeColor, 1.38));
      irisGrad.addColorStop(1, shadeHex(cfg.eyeColor, 1.55));
      ctx.fillStyle = irisGrad;
      ctx.beginPath();
      ctx.ellipse(ix, iy, irX, irY, 0, 0, Math.PI * 2);
      ctx.fill();

      // Subtle dark limbal iris ring
      ctx.strokeStyle = shadeHex(cfg.eyeColor, 0.36);
      ctx.lineWidth = 2.0;
      ctx.stroke();

      // Crisp dark pupil
      ctx.fillStyle = '#151218';
      ctx.beginPath();
      ctx.ellipse(ix, iy + 0.5, irX * 0.48, irY * 0.50, 0, 0, Math.PI * 2);
      ctx.fill();

      // Warm lower iris crescent glow
      ctx.fillStyle = 'rgba(255, 235, 192, 0.34)';
      ctx.beginPath();
      ctx.ellipse(ix, iy + irY * 0.50, irX * 0.52, irY * 0.22, 0, 0, Math.PI * 2);
      ctx.fill();

      // Crisp natural specular catchlights
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(ix - 4.6 * irisScale, iy - 5.2 * irisScale, 3.8 * irisScale, 0, Math.PI * 2);
      ctx.arc(ix + 4.4 * irisScale, iy + 5.2 * irisScale, 2.0 * irisScale, 0, Math.PI * 2);
      ctx.fill();

      // Soft upper eyelid cast shadow across sclera & iris
      ctx.fillStyle = 'rgba(26,18,30,0.18)';
      ctx.fillRect(ex - 25, ey - ry - 2, 50, 9);

      ctx.restore();

      // Graceful tapered upper lash curve + subtle lower lash rim
      ctx.strokeStyle = '#201819';
      ctx.lineWidth = isRealisticNpc ? 4.0 : 4.8;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.ellipse(ex, ey, rx + 0.5, ry + 0.4, 0, Math.PI * 1.07, Math.PI * 1.93);
      ctx.stroke();

      ctx.lineWidth = 1.6;
      ctx.strokeStyle = 'rgba(55, 38, 34, 0.48)';
      ctx.beginPath();
      ctx.ellipse(ex, ey, rx * 0.86, ry * 0.96, 0, Math.PI * 0.20, Math.PI * 0.80);
      ctx.stroke();
    }

    // Feathered natural expressive eyebrows
    ctx.strokeStyle = shadeHex(hairColor, 0.88);
    ctx.lineWidth = isRealisticNpc ? 3.8 : 4.0;
    ctx.lineCap = 'round';
    ctx.beginPath();
    if (expression === 'determined') {
      ctx.moveTo(ex - side * 18, ey - 28);
      ctx.quadraticCurveTo(ex, ey - 30, ex + side * 18, ey - 36);
    } else if (expression === 'worried' || expression === 'scared') {
      ctx.moveTo(ex - side * 18, ey - 37);
      ctx.quadraticCurveTo(ex, ey - 32, ex + side * 18, ey - 26);
    } else if (expression === 'surprised') {
      ctx.moveTo(ex - 17, ey - 37);
      ctx.quadraticCurveTo(ex, ey - 45, ex + 17, ey - 36);
    } else if (expression === 'happy') {
      ctx.moveTo(ex - 16, ey - 34);
      ctx.quadraticCurveTo(ex, ey - 40, ex + 16, ey - 33);
    } else {
      ctx.moveTo(ex - 16, ey - 32);
      ctx.quadraticCurveTo(ex, ey - 36, ex + 16, ey - 31);
    }
    ctx.stroke();
  }

  // Sculpted subtle nose bridge + tip shadow & highlight dot
  ctx.strokeStyle = shadeHex(skinTone, 0.74);
  ctx.lineWidth = 2.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(127, 138);
  ctx.lineTo(129, 153);
  ctx.lineTo(124, 156);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255, 246, 236, 0.42)';
  ctx.beginPath();
  ctx.arc(128, 151, 2.2, 0, Math.PI * 2);
  ctx.fill();

  // 6 Distinct Mouth Shapes with subtle natural lip tone (centered at x=128, y=182)
  ctx.strokeStyle = '#7e473c';
  ctx.fillStyle = '#a8474c';
  ctx.lineWidth = 3.0;
  ctx.lineCap = 'round';

  switch (mouth) {
    case 'neutral':
      ctx.beginPath();
      ctx.moveTo(114, 184);
      ctx.quadraticCurveTo(128, 186, 142, 184);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(186, 118, 98, 0.40)';
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(121, 190);
      ctx.quadraticCurveTo(128, 192, 135, 190);
      ctx.stroke();
      break;
    case 'smile':
      ctx.beginPath();
      ctx.moveTo(110, 180);
      ctx.quadraticCurveTo(128, 194, 146, 180);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(186, 118, 98, 0.42)';
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(120, 193);
      ctx.quadraticCurveTo(128, 196, 136, 193);
      ctx.stroke();
      break;
    case 'openA':
      ctx.beginPath();
      ctx.ellipse(128, 186, 12.5, 10.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#e07a7a';
      ctx.beginPath();
      ctx.ellipse(128, 191, 7.5, 4.2, 0, 0, Math.PI * 2);
      ctx.fill();
      break;
    case 'openO':
      ctx.beginPath();
      ctx.ellipse(128, 186, 8.2, 10.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      break;
    case 'worried':
      ctx.beginPath();
      ctx.moveTo(113, 188);
      ctx.quadraticCurveTo(128, 179, 143, 188);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(186, 118, 98, 0.36)';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(121, 193);
      ctx.quadraticCurveTo(128, 195, 135, 193);
      ctx.stroke();
      break;
    case 'unsettling_smile':
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(98, 176);
      ctx.quadraticCurveTo(128, 206, 158, 176);
      ctx.quadraticCurveTo(128, 184, 98, 176);
      ctx.fill();
      ctx.strokeStyle = '#3b1d20';
      ctx.lineWidth = 3.2;
      ctx.stroke();
      break;
  }

  ctx.restore();
}

// ---------------------------------------------------------------------------
// StylizedHumanCharacter runtime instance
// ---------------------------------------------------------------------------
export class StylizedHumanCharacter {
  public readonly id: string;
  public readonly config: CharacterConfig;
  public readonly root = new THREE.Group();
  public readonly bones: THREE.Bone[];
  public readonly skeleton: THREE.Skeleton;

  private readonly bodyMeshes: Record<CharacterLodTier, THREE.SkinnedMesh>;
  private readonly outlineMeshes: Record<'high' | 'medium', THREE.SkinnedMesh>;
  private readonly bodyMat: THREE.MeshStandardMaterial;
  private readonly outlineMat: THREE.MeshBasicMaterial;
  private readonly atlasCanvas: HTMLCanvasElement | null = null;
  private readonly atlasCtx: CanvasRenderingContext2D | null = null;
  private readonly atlasTex: THREE.CanvasTexture | null = null;
  private readonly ownedGeos: THREE.BufferGeometry[] = [];

  private skinTone: string;
  private readonly hairColor: string;
  private readonly hairStyle: CharacterHairStyle;
  private readonly accessories: CharacterAccessory[];
  private readonly scaleFactor: number;
  private facePhotoAsset: LoadedFaceAsset | null = null;
  private glbRig: RealisticHumanoidInstance | null = null;
  private readonly explicitSkin?: string;
  private disposed = false;

  private currentLod: CharacterLodTier = 'high';
  private currentOutfit: CharacterOutfitId;
  private currentExpression: CharacterExpression = 'neutral';
  private currentMouth: CharacterMouthShape = 'neutral';
  private currentHandPose: CharacterHandPose = 'open';
  private currentAnim: CharacterAnimationName = 'idle';

  private blinkTimer = 3.4;
  private blinkDuration = 0;
  private lastBlinkDrawn = 0;
  private eyeLookX = 0;
  private eyeLookY = 0;
  private faceDirty = true;

  private talkBlipActive = false;
  private talkBlipClock = 0;
  private animTime = 0;
  private lastStepSign = 0;
  private onFootstep?: () => void;

  // Optional right-hand attach anchor (for lantern or handheld torch during cutscenes / gameplay!)
  public readonly rightHandAttach = new THREE.Group();

  constructor(opts: CharacterCreateOptions) {
    const cfg = getCharacterConfig(opts.id);
    this.id = opts.id;
    this.config = cfg;
    this.skinTone = opts.skin ?? cfg.skinTone;
    this.explicitSkin = opts.skin;
    this.hairColor = opts.hairColor ?? cfg.hairColor;
    this.hairStyle = opts.hair ?? cfg.hairStyle;
    this.accessories = opts.accessories ?? [...cfg.accessories];
    this.currentOutfit = opts.outfit ?? cfg.defaultOutfit;
    this.onFootstep = opts.onFootstep;

    const targetHeight = opts.age ?? cfg.ageHeight;
    this.scaleFactor = targetHeight / 1.3;
    this.root.name = `stylized_char_${opts.id}`;
    this.root.scale.setScalar(this.scaleFactor);

    // 1. Dynamic 1024x1024 High-Resolution Character Canvas Atlas
    if (typeof document !== 'undefined') {
      const c = document.createElement('canvas');
      c.width = ATLAS_SIZE;
      c.height = ATLAS_SIZE;
      const ctx = c.getContext('2d');
      if (ctx) {
        this.atlasCanvas = c;
        this.atlasCtx = ctx;
        paintOutfitRegion(ctx, cfg, this.skinTone, this.hairColor, cfg.outfits[this.currentOutfit]);
        paintAnimeFaceRegion(ctx, cfg, this.skinTone, this.hairColor, 'neutral', 'neutral', 0, 0, 0);
        const tex = new THREE.CanvasTexture(c);
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = 8;
        tex.needsUpdate = true;
        this.atlasTex = tex;

        // Async-load unique photorealistic DSLR face portrait texture & auto-match body skin!
        loadFacePhotoAsset(cfg.id, this.skinTone, (asset) => {
          if (!asset || this.disposed || !this.atlasCtx || !this.atlasTex) return;
          this.facePhotoAsset = asset;
          // Auto-match neck/ears/arms/hands/legs skin swatch to the photographed cheek tone!
          if (!opts.skin) {
            this.skinTone = asset.matchedSkinHex;
            paintOutfitRegion(
              this.atlasCtx,
              this.config,
              this.skinTone,
              this.hairColor,
              this.config.outfits[this.currentOutfit]
            );
          }
          this.flushFaceTexture();
        });
      }
    }

    // 2. Realistic PBR Material (roughnessMap drives matte cloth vs natural skin vs glossy hair!)
    const roughMap = getCharacterRoughnessMap();
    this.bodyMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      map: this.atlasTex ?? undefined,
      roughnessMap: roughMap ?? undefined,
      roughness: roughMap ? 1.0 : 0.78,
      metalness: 0.04,
      envMapIntensity: 0.55,
      emissive: new THREE.Color('#fff5ea'),
      emissiveMap: this.atlasTex ?? undefined,
      emissiveIntensity: 0.04,
    });
    this.outlineMat = new THREE.MeshBasicMaterial({
      color: '#2c242c',
      side: THREE.BackSide,
      visible: false,
      transparent: true,
      opacity: 0,
      colorWrite: false,
      depthWrite: false,
    });

    // 3. Shared Skeleton
    const { skeleton, bones } = createCharacterSkeleton();
    this.skeleton = skeleton;
    this.bones = bones;
    this.root.add(bones[BONE.HIPS]);

    // Right hand attachment socket (e.g., Shrine lantern or cutscene torch)
    this.rightHandAttach.position.set(0, -0.04, 0.03);
    bones[BONE.R_HAND].add(this.rightHandAttach);

    // 4. Build all 3 LOD SkinnedMeshes (bound to the same single Skeleton!)
    const highBuilt = buildCharacterGeometryForLod(cfg, this.hairStyle, this.accessories, 'high');
    const medBuilt = buildCharacterGeometryForLod(cfg, this.hairStyle, this.accessories, 'medium');
    const lowBuilt = buildCharacterGeometryForLod(cfg, this.hairStyle, this.accessories, 'low');

    this.ownedGeos.push(
      highBuilt.bodyGeo,
      highBuilt.outlineGeo,
      medBuilt.bodyGeo,
      medBuilt.outlineGeo,
      lowBuilt.bodyGeo,
      lowBuilt.outlineGeo
    );

    const makeSkinned = (geo: THREE.BufferGeometry, mat: THREE.Material, castShadow: boolean) => {
      const m = new THREE.SkinnedMesh(geo, mat);
      m.bind(skeleton);
      m.castShadow = castShadow;
      m.receiveShadow = false;
      m.frustumCulled = false;
      this.root.add(m);
      return m;
    };

    this.bodyMeshes = {
      high: makeSkinned(highBuilt.bodyGeo, this.bodyMat, true),
      medium: makeSkinned(medBuilt.bodyGeo, this.bodyMat, true),
      low: makeSkinned(lowBuilt.bodyGeo, this.bodyMat, false),
    };
    this.outlineMeshes = {
      high: makeSkinned(highBuilt.outlineGeo, this.outlineMat, false),
      medium: makeSkinned(medBuilt.outlineGeo, this.outlineMat, false),
    };
    // No cartoon outlines rendered on realistic photo-mapped humans (1 draw call!)
    this.outlineMeshes.high.visible = false;
    this.outlineMeshes.medium.visible = false;

    this.setLod(opts.lod ?? 'high');
    this.faceDirty = false;

    // 5. Load & mount the real ready-made 67-bone rigged GLB human body (Ready Player Me)!
    // Replaces procedural fallback immediately on load (0ms instant clone on subsequent NPCs).
    const mountRealGlb = () => {
      if (this.disposed || this.glbRig) return;
      const rig = RealisticHumanoidInstance.createIfReady(
        this.config,
        this.hairStyle,
        this.hairColor,
        this.accessories,
        this.config.outfits[this.currentOutfit],
        1.3, // Root scaleFactor handles targetHeight (1.30m kids / 1.62m adult survivor)!
        this.explicitSkin
      );
      if (!rig) return;
      this.glbRig = rig;
      this.root.add(rig.container);
      // Hide procedural placeholder body permanently now that the real 3D human GLB is live!
      this.bodyMeshes.high.visible = false;
      this.bodyMeshes.medium.visible = false;
      this.bodyMeshes.low.visible = false;
      this.outlineMeshes.high.visible = false;
      this.outlineMeshes.medium.visible = false;
      // Re-attach handheld torch/lantern socket onto the upright palm grip anchor so it hangs straight down
      this.rightHandAttach.position.set(0, 0, 0);
      this.rightHandAttach.rotation.set(0, 0, 0);
      rig.rightHandGripAnchor.add(this.rightHandAttach);
      rig.updatePose(this.currentAnim, this.animTime, this.blinkDuration > 0, undefined, undefined, this.currentHandPose);
    };
    ensureHumanoidGltfCached((ready) => {
      if (ready) mountRealGlb();
    });
  }

  public setLod(tier: CharacterLodTier): void {
    this.currentLod = tier;
    if (this.glbRig) {
      this.bodyMeshes.high.visible = false;
      this.bodyMeshes.medium.visible = false;
      this.bodyMeshes.low.visible = false;
      this.outlineMeshes.high.visible = false;
      this.outlineMeshes.medium.visible = false;
      return;
    }
    this.bodyMeshes.high.visible = tier === 'high';
    this.bodyMeshes.medium.visible = tier === 'medium';
    this.bodyMeshes.low.visible = tier === 'low';
    this.outlineMeshes.high.visible = false;
    this.outlineMeshes.medium.visible = false;
  }

  public getLod(): CharacterLodTier {
    return this.currentLod;
  }

  public setOutfit(outfit: CharacterOutfitId): void {
    if (this.currentOutfit === outfit) return;
    this.currentOutfit = outfit;
    if (this.glbRig) {
      this.glbRig.setOutfit(this.config.outfits[outfit]);
    }
    if (this.atlasCtx && this.atlasTex) {
      paintOutfitRegion(
        this.atlasCtx,
        this.config,
        this.skinTone,
        this.hairColor,
        this.config.outfits[outfit]
      );
      this.atlasTex.needsUpdate = true;
    }
  }

  public getOutfit(): CharacterOutfitId {
    return this.currentOutfit;
  }

  public setExpression(expr: CharacterExpression, syncMouth = true): void {
    if (this.currentExpression === expr && !syncMouth) return;
    this.currentExpression = expr;
    if (syncMouth) {
      if (expr === 'happy') this.currentMouth = 'smile';
      else if (expr === 'scared' || expr === 'surprised') this.currentMouth = 'openO';
      else if (expr === 'worried') this.currentMouth = 'worried';
      else this.currentMouth = 'neutral';
    }
    this.faceDirty = true;
    this.flushFaceTexture();
  }

  public getExpression(): CharacterExpression {
    return this.currentExpression;
  }

  public setMouthShape(mouth: CharacterMouthShape): void {
    if (this.currentMouth === mouth) return;
    this.currentMouth = mouth;
    this.faceDirty = true;
    this.flushFaceTexture();
  }

  public getMouthShape(): CharacterMouthShape {
    return this.currentMouth;
  }

  public setHandPose(pose: CharacterHandPose): void {
    this.currentHandPose = pose;
  }

  public setAnimation(anim: CharacterAnimationName): void {
    this.currentAnim = anim;
  }

  public getAnimation(): CharacterAnimationName {
    return this.currentAnim;
  }

  public setTalkBlip(active: boolean): void {
    if (this.talkBlipActive === active) return;
    this.talkBlipActive = active;
    if (!active) {
      this.faceDirty = true;
      this.flushFaceTexture();
    }
  }

  public setEyeLookTarget(lookX: number, lookY: number): void {
    const cx = THREE.MathUtils.clamp(lookX, -1, 1);
    const cy = THREE.MathUtils.clamp(lookY, -1, 1);
    if (Math.abs(cx - this.eyeLookX) > 0.04 || Math.abs(cy - this.eyeLookY) > 0.04) {
      this.eyeLookX = cx;
      this.eyeLookY = cy;
      this.faceDirty = true;
    }
  }

  public setFootstepCallback(cb?: () => void): void {
    this.onFootstep = cb;
  }

  private flushFaceTexture(): void {
    if (!this.atlasCtx || !this.atlasTex) return;
    const blink01 = this.blinkDuration > 0 ? 1 : 0;
    let mouthToDraw = this.currentMouth;
    if (this.talkBlipActive) {
      const phase = Math.floor(this.talkBlipClock * 9) % 3;
      mouthToDraw = phase === 0 ? 'openA' : phase === 1 ? 'openO' : this.currentMouth;
    }
    const paintedPhoto =
      this.facePhotoAsset &&
      paintPhotoFaceRegion(
        this.atlasCtx,
        this.config.id,
        this.facePhotoAsset,
        this.currentExpression,
        mouthToDraw,
        blink01
      );
    if (!paintedPhoto) {
      paintAnimeFaceRegion(
        this.atlasCtx,
        this.config,
        this.skinTone,
        this.hairColor,
        this.currentExpression,
        mouthToDraw,
        blink01,
        this.eyeLookX,
        this.eyeLookY
      );
    }
    this.atlasTex.needsUpdate = true;
    this.faceDirty = false;
  }

  /** Advance procedural skeletal animation, natural blinking (3–5 s), talk blips, and footstep sync. */
  public update(dt: number, elapsed?: number, headYawOverride?: number, headPitchOverride?: number): void {
    const safeDt = Math.min(0.05, Math.max(0, dt));
    this.animTime += safeDt;
    const t = elapsed ?? this.animTime;

    // 1. Natural blinking every 3–5 s
    this.blinkTimer -= safeDt;
    if (this.blinkTimer <= 0) {
      this.blinkDuration = 0.13;
      this.blinkTimer = 3.0 + ((Math.sin(t * 11.7 + this.id.length) * 0.5 + 0.5) * 2.0);
    }
    if (this.blinkDuration > 0) {
      this.blinkDuration = Math.max(0, this.blinkDuration - safeDt);
    }
    const curBlink = this.blinkDuration > 0 ? 1 : 0;
    if (curBlink !== this.lastBlinkDrawn) {
      this.lastBlinkDrawn = curBlink;
      this.faceDirty = true;
    }

    // 2. Talk-blip mouth oscillation
    if (this.talkBlipActive) {
      const prevStep = Math.floor(this.talkBlipClock * 9);
      this.talkBlipClock += safeDt;
      if (Math.floor(this.talkBlipClock * 9) !== prevStep) {
        this.faceDirty = true;
      }
    }
    if (this.faceDirty && !this.glbRig) {
      this.flushFaceTexture();
    }

    // Drive the real ready-made 67-bone GLB humanoid skeleton when loaded!
    if (this.glbRig) {
      if (this.currentAnim === 'walk') this.checkFootstep(Math.sin(t * 6.8));
      else if (this.currentAnim === 'run') this.checkFootstep(Math.sin(t * 11.2));
      this.glbRig.updatePose(this.currentAnim, t, curBlink > 0, headYawOverride, headPitchOverride, this.currentHandPose);
      return;
    }

    // 3. Reset bone transforms to clean bind pose before layering procedural motion
    const b = this.bones;
    b[BONE.HIPS].position.set(0, 0.56, 0);
    b[BONE.HIPS].rotation.set(0, 0, 0);
    b[BONE.SPINE].rotation.set(0, 0, 0);
    b[BONE.CHEST].rotation.set(0, 0, 0);
    b[BONE.NECK].rotation.set(0, 0, 0);
    b[BONE.HEAD].rotation.set(0, 0, 0);
    b[BONE.L_SHOULDER].rotation.set(0, 0, 0);
    b[BONE.R_SHOULDER].rotation.set(0, 0, 0);
    b[BONE.L_UPPER_ARM].rotation.set(0, 0, 0.10);
    b[BONE.R_UPPER_ARM].rotation.set(0, 0, -0.10);
    b[BONE.L_FOREARM].rotation.set(-0.08, 0, 0);
    b[BONE.R_FOREARM].rotation.set(-0.08, 0, 0);
    b[BONE.L_HAND].rotation.set(0, 0, 0);
    b[BONE.R_HAND].rotation.set(0, 0, 0);
    b[BONE.L_THIGH].rotation.set(0, 0, 0);
    b[BONE.R_THIGH].rotation.set(0, 0, 0);
    b[BONE.L_SHIN].rotation.set(0, 0, 0);
    b[BONE.R_SHIN].rotation.set(0, 0, 0);
    b[BONE.L_FOOT].rotation.set(0, 0, 0);
    b[BONE.R_FOOT].rotation.set(0, 0, 0);

    // Apply hand pose on finger bones
    const fingerCurl = this.currentHandPose === 'fist' ? -1.35 : this.currentHandPose === 'point' ? -0.45 : -0.16;
    b[BONE.L_FINGERS].rotation.set(fingerCurl, 0, 0);
    b[BONE.R_FINGERS].rotation.set(fingerCurl, 0, 0);

    // 4. Procedural skeletal animation states (all 8 + hand_torch)
    switch (this.currentAnim) {
      case 'idle': {
        const breath = Math.sin(t * 2.1);
        const shift = Math.sin(t * 0.85);
        b[BONE.HIPS].position.x = shift * 0.012;
        b[BONE.HIPS].position.y = 0.56 + breath * 0.008;
        b[BONE.HIPS].rotation.z = shift * 0.025;
        b[BONE.CHEST].rotation.x = breath * 0.028;
        b[BONE.L_UPPER_ARM].rotation.z = 0.11 + breath * 0.025;
        b[BONE.R_UPPER_ARM].rotation.z = -0.11 - breath * 0.025;
        b[BONE.L_FOREARM].rotation.x = -0.14;
        b[BONE.R_FOREARM].rotation.x = -0.14;
        b[BONE.HEAD].rotation.y = Math.sin(t * 0.65) * 0.10;
        b[BONE.HEAD].rotation.x = Math.sin(t * 1.1) * 0.03;
        break;
      }

      case 'walk': {
        const w = t * 6.8;
        const s = Math.sin(w);
        const c = Math.cos(w);
        this.checkFootstep(s);
        b[BONE.HIPS].position.y = 0.555 + Math.abs(s) * 0.028;
        b[BONE.HIPS].rotation.y = s * 0.07;
        b[BONE.SPINE].rotation.x = 0.06;
        b[BONE.CHEST].rotation.y = -s * 0.08;
        // Legs + natural knee bend on recovery phase
        b[BONE.L_THIGH].rotation.x = s * 0.52;
        b[BONE.R_THIGH].rotation.x = -s * 0.52;
        b[BONE.L_SHIN].rotation.x = Math.max(0, -c) * 0.62;
        b[BONE.R_SHIN].rotation.x = Math.max(0, c) * 0.62;
        b[BONE.L_FOOT].rotation.x = -s * 0.18;
        b[BONE.R_FOOT].rotation.x = s * 0.18;
        // Counter-swinging arms
        b[BONE.L_UPPER_ARM].rotation.x = -s * 0.44;
        b[BONE.R_UPPER_ARM].rotation.x = s * 0.44;
        b[BONE.L_FOREARM].rotation.x = -0.22 - Math.max(0, -s) * 0.25;
        b[BONE.R_FOREARM].rotation.x = -0.22 - Math.max(0, s) * 0.25;
        b[BONE.HEAD].rotation.y = Math.sin(w * 0.5) * 0.05;
        break;
      }

      case 'run': {
        const w = t * 11.2;
        const s = Math.sin(w);
        const c = Math.cos(w);
        this.checkFootstep(s);
        b[BONE.HIPS].position.y = 0.535 + Math.abs(s) * 0.052;
        b[BONE.HIPS].rotation.y = s * 0.12;
        b[BONE.SPINE].rotation.x = 0.22;
        b[BONE.CHEST].rotation.y = -s * 0.14;
        b[BONE.HEAD].rotation.x = -0.14;
        // Energetic stride
        b[BONE.L_THIGH].rotation.x = s * 0.88 - 0.12;
        b[BONE.R_THIGH].rotation.x = -s * 0.88 - 0.12;
        b[BONE.L_SHIN].rotation.x = 0.25 + Math.max(0, -c) * 1.05;
        b[BONE.R_SHIN].rotation.x = 0.25 + Math.max(0, c) * 1.05;
        b[BONE.L_FOOT].rotation.x = -s * 0.25;
        b[BONE.R_FOOT].rotation.x = s * 0.25;
        // Pumping elbows
        b[BONE.L_UPPER_ARM].rotation.x = -s * 0.82;
        b[BONE.R_UPPER_ARM].rotation.x = s * 0.82;
        b[BONE.L_FOREARM].rotation.x = -1.15;
        b[BONE.R_FOREARM].rotation.x = -1.15;
        break;
      }

      case 'crouch_walk': {
        const w = t * 4.8;
        const s = Math.sin(w);
        const c = Math.cos(w);
        b[BONE.HIPS].position.y = 0.42 + Math.abs(s) * 0.016;
        b[BONE.SPINE].rotation.x = 0.28;
        b[BONE.CHEST].rotation.x = 0.12;
        b[BONE.HEAD].rotation.x = -0.32;
        b[BONE.L_THIGH].rotation.x = -0.68 + s * 0.34;
        b[BONE.R_THIGH].rotation.x = -0.68 - s * 0.34;
        b[BONE.L_SHIN].rotation.x = 0.82 + Math.max(0, -c) * 0.26;
        b[BONE.R_SHIN].rotation.x = 0.82 + Math.max(0, c) * 0.26;
        b[BONE.L_UPPER_ARM].rotation.x = -0.32 - s * 0.22;
        b[BONE.R_UPPER_ARM].rotation.x = -0.32 + s * 0.22;
        b[BONE.L_FOREARM].rotation.x = -0.65;
        b[BONE.R_FOREARM].rotation.x = -0.65;
        break;
      }

      case 'scared_idle': {
        const shiver = Math.sin(t * 22.0) * 0.014;
        const breath = Math.sin(t * 4.4);
        b[BONE.HIPS].position.y = 0.535 + breath * 0.010;
        b[BONE.SPINE].rotation.x = 0.14;
        b[BONE.CHEST].rotation.z = shiver;
        b[BONE.L_SHOULDER].rotation.z = -0.18;
        b[BONE.R_SHOULDER].rotation.z = 0.18;
        b[BONE.L_UPPER_ARM].rotation.set(-0.55, 0.28, 0.22);
        b[BONE.R_UPPER_ARM].rotation.set(-0.58, -0.28, -0.22);
        b[BONE.L_FOREARM].rotation.x = -1.12;
        b[BONE.R_FOREARM].rotation.x = -1.16;
        b[BONE.L_THIGH].rotation.x = -0.18;
        b[BONE.R_THIGH].rotation.x = -0.18;
        b[BONE.L_SHIN].rotation.x = 0.24;
        b[BONE.R_SHIN].rotation.x = 0.24;
        b[BONE.HEAD].rotation.y = Math.sin(t * 2.2) * 0.32;
        b[BONE.HEAD].rotation.x = -0.06 + Math.sin(t * 3.1) * 0.04;
        break;
      }

      case 'talk': {
        const g1 = Math.sin(t * 3.6);
        const g2 = Math.cos(t * 2.5);
        b[BONE.HIPS].position.y = 0.56 + Math.sin(t * 2.4) * 0.008;
        b[BONE.CHEST].rotation.y = g2 * 0.08;
        b[BONE.HEAD].rotation.x = Math.sin(t * 4.2) * 0.09;
        b[BONE.HEAD].rotation.y = g2 * 0.12;
        // Expressive speaking gestures
        b[BONE.L_UPPER_ARM].rotation.set(-0.42 + g1 * 0.16, 0.15, 0.20);
        b[BONE.R_UPPER_ARM].rotation.set(-0.54 - g2 * 0.22, -0.15, -0.22);
        b[BONE.L_FOREARM].rotation.x = -0.82 + g1 * 0.22;
        b[BONE.R_FOREARM].rotation.x = -0.95 + g2 * 0.28;
        break;
      }

      case 'look_around': {
        const scan = Math.sin(t * 1.35);
        b[BONE.HIPS].position.y = 0.56 + Math.sin(t * 2.0) * 0.007;
        b[BONE.CHEST].rotation.y = scan * 0.22;
        b[BONE.NECK].rotation.y = scan * 0.18;
        b[BONE.HEAD].rotation.y = scan * 0.42;
        b[BONE.HEAD].rotation.x = -0.10 + Math.sin(t * 0.85) * 0.10;
        b[BONE.R_UPPER_ARM].rotation.set(-0.22, 0, -0.14);
        b[BONE.R_FOREARM].rotation.x = -0.35;
        break;
      }

      case 'sit': {
        b[BONE.HIPS].position.y = 0.34;
        b[BONE.SPINE].rotation.x = 0.05;
        b[BONE.L_THIGH].rotation.x = -1.36;
        b[BONE.R_THIGH].rotation.x = -1.32;
        b[BONE.L_SHIN].rotation.x = 1.34;
        b[BONE.R_SHIN].rotation.x = 1.30;
        b[BONE.L_UPPER_ARM].rotation.set(-0.42, 0.12, 0.16);
        b[BONE.R_UPPER_ARM].rotation.set(-0.42, -0.12, -0.16);
        b[BONE.L_FOREARM].rotation.x = -0.58;
        b[BONE.R_FOREARM].rotation.x = -0.58;
        b[BONE.HEAD].rotation.y = Math.sin(t * 0.7) * 0.12;
        b[BONE.HEAD].rotation.x = 0.06;
        break;
      }

      case 'hand_torch': {
        b[BONE.HIPS].position.y = 0.56 + Math.sin(t * 2.0) * 0.008;
        b[BONE.R_UPPER_ARM].rotation.set(-0.78, -0.10, -0.10);
        b[BONE.R_FOREARM].rotation.x = -0.62;
        b[BONE.L_UPPER_ARM].rotation.set(-0.18, 0, 0.12);
        b[BONE.L_FOREARM].rotation.x = -0.25;
        b[BONE.HEAD].rotation.x = 0.04;
        break;
      }
    }

    if (headYawOverride !== undefined) {
      b[BONE.HEAD].rotation.y = headYawOverride;
    }
    if (headPitchOverride !== undefined) {
      b[BONE.HEAD].rotation.x = headPitchOverride;
    }
  }

  private checkFootstep(sineVal: number): void {
    const sign = sineVal >= 0 ? 1 : -1;
    if (this.lastStepSign !== 0 && sign !== this.lastStepSign) {
      this.onFootstep?.();
    }
    this.lastStepSign = sign;
  }

  public getStats(): CharacterRenderStats {
    if (this.glbRig) {
      const st = this.glbRig.getStats();
      return {
        id: this.id,
        lod: this.currentLod,
        triangles: st.triangles,
        drawCalls: st.drawCalls,
        boneCount: st.boneCount,
        heightM: Number((1.3 * this.scaleFactor).toFixed(2)),
      };
    }
    const activeBody = this.bodyMeshes[this.currentLod];
    const bodyTris = activeBody.geometry.index
      ? activeBody.geometry.index.count / 3
      : (activeBody.geometry.getAttribute('position')?.count ?? 0) / 3;

    return {
      id: this.id,
      lod: this.currentLod,
      triangles: Math.round(bodyTris),
      drawCalls: 1,
      boneCount: this.bones.length,
      heightM: Number((1.3 * this.scaleFactor).toFixed(2)),
    };
  }

  public dispose(): void {
    this.disposed = true;
    this.glbRig?.dispose();
    this.glbRig = null;
    this.root.parent?.remove(this.root);
    for (const g of this.ownedGeos) g.dispose();
    this.bodyMat.dispose();
    this.outlineMat.dispose();
    this.atlasTex?.dispose();
  }
}

export class CharacterFactory {
  public static create(opts: CharacterCreateOptions): StylizedHumanCharacter {
    return new StylizedHumanCharacter(opts);
  }

  public static getAllConfigs(): CharacterConfig[] {
    return Object.values(CHARACTER_CONFIGS);
  }
}
