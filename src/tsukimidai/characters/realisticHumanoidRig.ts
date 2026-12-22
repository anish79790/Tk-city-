import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkinnedScene } from 'three/examples/jsm/utils/SkeletonUtils.js';
import type {
  CharacterAccessory,
  CharacterConfig,
  CharacterHairStyle,
  CharacterOutfitPalette,
} from '../../config/characters';
import { getSharedAnimeOutlineMaterial } from '../shared/animeCelShading';

export interface RpmFaceLandmarkSpec {
  url: string;
  /** Normalized eye coordinates in original 1:1 portrait JPG (0..1, origin top-left). */
  leftEye: { x: number; y: number };
  rightEye: { x: number; y: number };
  /** Normalized mouth center in original 1:1 portrait JPG (0..1, origin top-left). */
  mouth: { x: number; y: number };
  /** Cheek sample point for seamless skin matching across head, ears, neck & hands. */
  cheekSample: { x: number; y: number };
}

/**
 * Exact 3-point facial landmarks matching each unique photorealistic portrait JPG.
 * Aligned onto Wolf3D_Head's actual measured vertex UV coordinates:
 *   EyeRight (viewer's LEFT):  u=0.4224, v=0.2994 => (432.5, 306.6)
 *   EyeLeft  (viewer's RIGHT): u=0.5758, v=0.2988 => (589.6, 306.0)
 *   NoseTip:                   u=0.4995, v=0.3987 => (511.5, 408.3)
 *   MouthCenter:               u=0.4984, v=0.4759 => (510.4, 487.3)
 *   Chin:                      u=0.4972, v=0.5630 => (509.1, 576.5)
 */
const RPM_FACE_UV = {
  size: 1024,
  leftEyePx: { x: 432.5, y: 306.6 },
  rightEyePx: { x: 589.6, y: 306.0 },
  midEyePx: { x: 511.0, y: 306.3 },
  interEyePx: 157.1,
  mouthY: 487.3,
  eyeToMouthPx: 181.0,
} as const;

export const RPM_FACE_SPECS: Record<string, RpmFaceLandmarkSpec> = {
  player: {
    url: new URL('../../assets/images/player_face_photo_1797765457907.jpg', import.meta.url).href,
    leftEye: { x: 0.355, y: 0.470 },
    rightEye: { x: 0.645, y: 0.470 },
    mouth: { x: 0.500, y: 0.750 },
    cheekSample: { x: 0.34, y: 0.59 },
  },
  survivor: {
    url: new URL('../../assets/images/survivor_face_photo_1797765461655.jpg', import.meta.url).href,
    leftEye: { x: 0.365, y: 0.440 },
    rightEye: { x: 0.635, y: 0.440 },
    mouth: { x: 0.500, y: 0.705 },
    cheekSample: { x: 0.35, y: 0.56 },
  },
  classmate: {
    url: new URL('../../assets/images/classmate_face_photo_1797765460497.jpg', import.meta.url).href,
    leftEye: { x: 0.398, y: 0.408 },
    rightEye: { x: 0.602, y: 0.408 },
    mouth: { x: 0.500, y: 0.610 },
    cheekSample: { x: 0.36, y: 0.54 },
  },
  runner: {
    url: new URL('../../assets/images/runner_face_photo_1797765460549.jpg', import.meta.url).href,
    leftEye: { x: 0.408, y: 0.408 },
    rightEye: { x: 0.592, y: 0.408 },
    mouth: { x: 0.500, y: 0.590 },
    cheekSample: { x: 0.36, y: 0.53 },
  },
};

const HUMANOID_GLB_URL = '/models/humanoid_base.glb';

// ---------------------------------------------------------------------------
// Singleton GLB & Processed Texture Caches
// ---------------------------------------------------------------------------
let gltfPromise: Promise<GLTF | null> | null = null;
const faceImgCache = new Map<string, HTMLImageElement | null>();
const faceImgWaiters = new Map<string, Array<(img: HTMLImageElement | null) => void>>();

// Shared neutral grayscale cloth textures (stripped of source wedding-suit colors & boutonniere!)
let cleanTopTexCache: THREE.CanvasTexture | null = null;
let cleanBottomTexCache: THREE.CanvasTexture | null = null;
let cleanShoeTexCache: THREE.CanvasTexture | null = null;
let hairStrandTexCache = new Map<string, THREE.CanvasTexture>();
let cachedSkinnedNpcOutlineMat: THREE.MeshLambertMaterial | null = null;

/** Shared GPU-skinned BackSide anime ink outline matching the town's cel outlines on animated GLB NPCs. */
export function getSkinnedNpcOutlineMaterial(width = 0.0046): THREE.MeshLambertMaterial {
  if (cachedSkinnedNpcOutlineMat && Math.abs(width - 0.0046) < 0.0002) return cachedSkinnedNpcOutlineMat;
  const mat = new THREE.MeshLambertMaterial({
    color: new THREE.Color('#000000'),
    emissive: new THREE.Color('#130f0e'),
    emissiveIntensity: 1.0,
    side: THREE.BackSide,
    polygonOffset: true,
    polygonOffsetFactor: 1.5,
    polygonOffsetUnits: 1.5,
  });
  mat.customProgramCacheKey = () => `npc_skinned_ink_outline_v2_${width.toFixed(4)}`;
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      transformed += normalize(objectNormal) * ${width.toFixed(4)};`
    );
  };
  if (Math.abs(width - 0.0046) < 0.0002) cachedSkinnedNpcOutlineMat = mat;
  return mat;
}

export function loadBaseHumanoidGltf(): Promise<GLTF | null> {
  if (typeof window === 'undefined' || typeof fetch === 'undefined') {
    return Promise.resolve(null);
  }
  if (!gltfPromise) {
    gltfPromise = new Promise<GLTF | null>((resolve) => {
      const loader = new GLTFLoader();
      loader.load(
        HUMANOID_GLB_URL,
        (gltf) => resolve(gltf),
        undefined,
        () => resolve(null)
      );
    });
  }
  return gltfPromise;
}

function loadPortraitImage(charId: string, cb: (img: HTMLImageElement | null) => void): void {
  const spec = RPM_FACE_SPECS[charId] ?? RPM_FACE_SPECS.player;
  if (!spec || typeof Image === 'undefined') {
    cb(null);
    return;
  }
  if (faceImgCache.has(charId)) {
    cb(faceImgCache.get(charId) ?? null);
    return;
  }
  const waiters = faceImgWaiters.get(charId);
  if (waiters) {
    waiters.push(cb);
    return;
  }
  faceImgWaiters.set(charId, [cb]);
  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.decoding = 'async';
  img.onload = () => {
    faceImgCache.set(charId, img);
    const list = faceImgWaiters.get(charId) ?? [];
    faceImgWaiters.delete(charId);
    for (const fn of list) fn(img);
  };
  img.onerror = () => {
    faceImgCache.set(charId, null);
    const list = faceImgWaiters.get(charId) ?? [];
    faceImgWaiters.delete(charId);
    for (const fn of list) fn(null);
  };
  img.src = spec.url;
}

/** Sample average cheek color from a real portrait JPG (balanced with fallback config tone). */
function sampleCheekSkinHex(
  img: HTMLImageElement,
  sample: { x: number; y: number },
  fallbackHex: string
): string {
  try {
    const tmp = document.createElement('canvas');
    tmp.width = 64;
    tmp.height = 64;
    const tctx = tmp.getContext('2d');
    if (!tctx) return fallbackHex;
    tctx.drawImage(img, 0, 0, 64, 64);
    let r = 0;
    let g = 0;
    let b = 0;
    let n = 0;
    for (const pxNorm of [sample.x, 1 - sample.x]) {
      const cx = Math.round(pxNorm * 63);
      const cy = Math.round(sample.y * 63);
      const d = tctx.getImageData(Math.max(0, cx - 2), Math.max(0, cy - 2), 5, 5).data;
      for (let i = 0; i < d.length; i += 4) {
        r += d[i];
        g += d[i + 1];
        b += d[i + 2];
        n++;
      }
    }
    if (n === 0) return fallbackHex;
    const col = new THREE.Color().setRGB(r / (n * 255), g / (n * 255), b / (n * 255), THREE.SRGBColorSpace);
    col.lerp(new THREE.Color(fallbackHex), 0.12);
    return `#${col.getHexString()}`;
  } catch {
    return fallbackHex;
  }
}

/**
 * Converts a source GLB diffuse texture into a high-detail neutral grayscale fabric/leather map
 * so multiplying by any character's outfit color gives rich, natural, non-tinted PBR clothing!
 * When `maskBoutonniere` is true, cleanly removes the pink flower & green leaf on the source lapel.
 */
function buildNeutralFabricTexture(
  sourceTex: THREE.Texture | null,
  maskBoutonniere: boolean
): THREE.CanvasTexture | null {
  if (!sourceTex || !sourceTex.image || typeof document === 'undefined') return null;
  const img = sourceTex.image as HTMLImageElement | HTMLCanvasElement | ImageBitmap;
  const w = 512;
  const h = 512;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (!ctx) return null;

  ctx.drawImage(img as CanvasImageSource, 0, 0, w, h);

  // Convert to balanced luminous grayscale so material.color faithfully dyes the fabric
  const idata = ctx.getImageData(0, 0, w, h);
  const d = idata.data;
  for (let i = 0; i < d.length; i += 4) {
    const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
    // Lift dark source areas cleanly so navy/olive/red outfits keep rich weave detail
    const mapped = Math.min(255, Math.max(115, 138 + lum * 0.48));
    d[i] = mapped;
    d[i + 1] = mapped;
    d[i + 2] = mapped;
  }
  ctx.putImageData(idata, 0, 0);

  if (maskBoutonniere) {
    // Softly paint neutral woven texture over the pink lapel rose & green leaf islands
    ctx.fillStyle = '#cfcfcf';
    ctx.fillRect(0, h * 0.60, w * 0.24, h * 0.40);
    ctx.fillRect(0, 0, w * 0.18, h * 0.24);
  }

  // Add subtle micro fabric cross-weave grain
  ctx.fillStyle = 'rgba(255,255,255,0.035)';
  for (let y = 0; y < h; y += 4) ctx.fillRect(0, y, w, 1);
  ctx.fillStyle = 'rgba(0,0,0,0.04)';
  for (let x = 0; x < w; x += 4) ctx.fillRect(x, 0, 1, h);

  const tex = new THREE.CanvasTexture(c);
  tex.flipY = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

/** Realistic fine-stranded hair texture shared per hair color+highlight pair. */
function getHairStrandTexture(baseHex: string, highlightHex: string): THREE.CanvasTexture | null {
  const key = `${baseHex}|${highlightHex}`;
  const cached = hairStrandTexCache.get(key);
  if (cached) return cached;
  if (typeof document === 'undefined') return null;

  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  if (!ctx) return null;

  const g = ctx.createLinearGradient(0, 0, 0, 512);
  g.addColorStop(0.0, baseHex);
  g.addColorStop(0.32, highlightHex);
  g.addColorStop(0.58, baseHex);
  g.addColorStop(1.0, '#18141a');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 512);

  for (let x = 0; x < 512; x += 3) {
    ctx.strokeStyle = x % 9 === 0 ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.22)';
    ctx.lineWidth = x % 12 === 0 ? 2.0 : 1.1;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.quadraticCurveTo(x + ((x % 18) - 9) * 0.45, 256, x + ((x % 14) - 7) * 0.3, 512);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  hairStrandTexCache.set(key, tex);
  return tex;
}

/**
 * Generates a realistic 1024x1024 Wolf3D_Head baseColor texture (flipY = false!)
 * by landmark-warping each character's unique real DSLR portrait photo directly onto
 * the real GLB head UV map:
 *   - Photo left/right eyes snap onto (432.5, 306.6) & (589.6, 306.0)
 *   - Photo nose snaps onto Wolf3D_Head's real 3D nose tip (511.5, 408.3)
 *   - Photo mouth snaps onto Wolf3D_Head's real 3D lips (510.4, 487.3)
 *   - Soft oval feathering melts edges seamlessly into the photo-matched skin tone
 *   - Clean alpha-blended eyelid cutouts keep the real 3D glossy eyeballs shining clearly!
 */
function buildRpmPhotoHeadTexture(
  baseSkinTex: THREE.Texture | null,
  charId: string,
  portraitImg: HTMLImageElement,
  matchedSkinHex: string
): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const spec = RPM_FACE_SPECS[charId] ?? RPM_FACE_SPECS.player;
  const S = RPM_FACE_UV.size;

  const canvas = document.createElement('canvas');
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  // 1. Base seamless skin color matching the photographed cheek tone
  ctx.fillStyle = matchedSkinHex;
  ctx.fillRect(0, 0, S, S);

  // Subtle ambient crease/ear/nostril shading from original GLB head texture blended softly
  if (baseSkinTex?.image) {
    ctx.save();
    ctx.globalAlpha = 0.28;
    ctx.globalCompositeOperation = 'multiply';
    ctx.drawImage(baseSkinTex.image as CanvasImageSource, 0, 0, S, S);
    ctx.restore();
  }

  // 2. Landmark-aligned warp of the real DSLR portrait photo onto Wolf3D_Head UV coordinates
  const iw = portraitImg.naturalWidth || portraitImg.width;
  const ih = portraitImg.naturalHeight || portraitImg.height;
  if (iw > 0 && ih > 0) {
    const srcLeftEyeX = spec.leftEye.x * iw;
    const srcRightEyeX = spec.rightEye.x * iw;
    const srcEyeMidX = (srcLeftEyeX + srcRightEyeX) * 0.5;
    const srcEyeY = ((spec.leftEye.y + spec.rightEye.y) * 0.5) * ih;
    const srcMouthY = spec.mouth.y * ih;

    const srcInterEye = Math.max(10, srcRightEyeX - srcLeftEyeX);
    const srcEyeToMouth = Math.max(10, srcMouthY - srcEyeY);

    // 2-axis exact landmark scaling: fits inter-eye distance AND eye-to-mouth height onto Wolf3D_Head!
    const scaleX = RPM_FACE_UV.interEyePx / srcInterEye;
    const scaleY = RPM_FACE_UV.eyeToMouthPx / srcEyeToMouth;

    const drawW = iw * scaleX;
    const drawH = ih * scaleY;
    const drawX = RPM_FACE_UV.midEyePx.x - srcEyeMidX * scaleX;
    const drawY = RPM_FACE_UV.midEyePx.y - srcEyeY * scaleY;

    // Render photo onto offscreen canvas with soft oval face mask (zero hair/shirt/border bleed!)
    const off = document.createElement('canvas');
    off.width = S;
    off.height = S;
    const octx = off.getContext('2d');
    if (octx) {
      octx.drawImage(portraitImg, drawX, drawY, drawW, drawH);

      // Soft feathered facial mask centered over brows, eyes, nose, cheeks, lips & chin
      octx.globalCompositeOperation = 'destination-in';
      const faceMask = octx.createRadialGradient(511, 392, 130, 511, 392, 248);
      faceMask.addColorStop(0.0, 'rgba(255,255,255,1.0)');
      faceMask.addColorStop(0.68, 'rgba(255,255,255,1.0)');
      faceMask.addColorStop(0.86, 'rgba(255,255,255,0.58)');
      faceMask.addColorStop(1.0, 'rgba(255,255,255,0.0)');
      octx.fillStyle = faceMask;
      octx.save();
      // Slightly oval horizontally to include cheeks & jaw naturally without hitting ears
      octx.translate(511, 392);
      octx.scale(0.95, 1.12);
      octx.translate(-511, -392);
      octx.fillRect(100, 50, 824, 700);
      octx.restore();

      // Trim above forehead hairline so photo hair never creeps onto the top skull
      octx.globalCompositeOperation = 'destination-in';
      const topFade = octx.createLinearGradient(0, 145, 0, 225);
      topFade.addColorStop(0.0, 'rgba(255,255,255,0.0)');
      topFade.addColorStop(1.0, 'rgba(255,255,255,1.0)');
      octx.fillStyle = topFade;
      octx.fillRect(0, 0, S, 240);
      octx.fillStyle = 'rgba(255,255,255,1.0)';
      octx.fillRect(0, 240, S, S - 240);

      // Soften bottom jaw/neck blend right below the chin (y ≈ 577)
      const botFade = octx.createLinearGradient(0, 558, 0, 622);
      botFade.addColorStop(0.0, 'rgba(255,255,255,1.0)');
      botFade.addColorStop(1.0, 'rgba(255,255,255,0.0)');
      octx.fillStyle = botFade;
      octx.fillRect(0, 558, S, 70);
      octx.clearRect(0, 628, S, S - 628);

      // Paint composited real photo onto base skin canvas
      octx.globalCompositeOperation = 'source-over';
      ctx.drawImage(off, 0, 0);
    }

    // Soft natural eyeliner/lash rim right along the real sculpted eye openings
    for (const ex of [RPM_FACE_UV.leftEyePx.x, RPM_FACE_UV.rightEyePx.x]) {
      const ey = RPM_FACE_UV.midEyePx.y;
      ctx.strokeStyle = 'rgba(30, 22, 20, 0.55)';
      ctx.lineWidth = 4.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.ellipse(ex, ey, 34, 15, 0, Math.PI * 1.12, Math.PI * 1.88);
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.flipY = false; // CRITICAL for glTF UVs!
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

/** Realistic high-detail eye texture (sclera, crisp iris fibers, limbal ring, dark pupil) for EyeLeft/EyeRight. */
function buildRealisticEyeTexture(eyeHex: string): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const S = 256;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const ctx = c.getContext('2d');
  if (!ctx) return null;

  // Natural warm off-white sclera
  const sc = ctx.createRadialGradient(128, 128, 30, 128, 128, 128);
  sc.addColorStop(0.0, '#fbfaf7');
  sc.addColorStop(0.75, '#f0ece6');
  sc.addColorStop(1.0, '#dfd4cc');
  ctx.fillStyle = sc;
  ctx.fillRect(0, 0, S, S);

  // Ready Player Me Eye UV centers the iris dead-center at (0.5, 0.5)
  const cx = 128;
  const cy = 128;
  const irisR = 46;

  // Dark limbal ring
  ctx.fillStyle = '#141218';
  ctx.beginPath();
  ctx.arc(cx, cy, irisR + 2, 0, Math.PI * 2);
  ctx.fill();

  // Radial iris color
  const col = new THREE.Color(eyeHex);
  const bright = `#${col.clone().multiplyScalar(1.38).getHexString()}`;
  const dark = `#${col.clone().multiplyScalar(0.42).getHexString()}`;
  const ig = ctx.createRadialGradient(cx, cy, 10, cx, cy, irisR);
  ig.addColorStop(0.0, dark);
  ig.addColorStop(0.35, bright);
  ig.addColorStop(0.78, eyeHex);
  ig.addColorStop(1.0, dark);
  ctx.fillStyle = ig;
  ctx.beginPath();
  ctx.arc(cx, cy, irisR, 0, Math.PI * 2);
  ctx.fill();

  // Subtle iris striations
  ctx.strokeStyle = 'rgba(255,255,255,0.16)';
  ctx.lineWidth = 1.4;
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * 16, cy + Math.sin(a) * 16);
    ctx.lineTo(cx + Math.cos(a) * (irisR - 2), cy + Math.sin(a) * (irisR - 2));
    ctx.stroke();
  }

  // Deep pupil + soft catchlight glint
  ctx.fillStyle = '#0c0b0f';
  ctx.beginPath();
  ctx.arc(cx, cy, 17, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = 'rgba(255,255,255,0.88)';
  ctx.beginPath();
  ctx.arc(cx - 14, cy - 15, 6.5, 0, Math.PI * 2);
  ctx.arc(cx + 12, cy + 12, 3.0, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.flipY = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/** Tapered realistic hair lock geometry. */
function makeHairLockGeo(r: number, len: number, curveZ = 0.016): THREE.BufferGeometry {
  const g = new THREE.ConeGeometry(r, len, 7, 3);
  g.rotateX(Math.PI);
  const pos = g.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const t = THREE.MathUtils.clamp((len * 0.5 - y) / len, 0, 1);
    pos.setX(i, pos.getX(i) * 1.18);
    pos.setZ(i, pos.getZ(i) * 0.52 - t * t * curveZ);
  }
  g.computeVertexNormals();
  return g;
}

interface BoneRestInfo {
  bone: THREE.Object3D;
  restLocalQ: THREE.Quaternion;
  restWorldQ: THREE.Quaternion;
  restPos: THREE.Vector3;
}

export class RealisticHumanoidInstance {
  public readonly container = new THREE.Group();
  public readonly headBone: THREE.Object3D | null;
  public readonly rightHandBone: THREE.Object3D | null;
  /** Upright container-space anchor synced to the curled right-hand palm so hanging props always obey gravity. */
  public readonly rightHandGripAnchor = new THREE.Group();
  public readonly eyeLeftMesh: THREE.Mesh | null;
  public readonly eyeRightMesh: THREE.Mesh | null;

  private readonly bones = new Map<string, BoneRestInfo>();
  private readonly hipsInfo: BoneRestInfo | null = null;
  private readonly headMat: THREE.MeshStandardMaterial | null = null;
  private readonly bodyMat: THREE.MeshStandardMaterial | null = null;
  private readonly topMat: THREE.MeshStandardMaterial | null = null;
  private readonly bottomMat: THREE.MeshStandardMaterial | null = null;
  private readonly shoeMat: THREE.MeshStandardMaterial | null = null;
  private readonly eyeMat: THREE.MeshStandardMaterial | null = null;
  private readonly ownedGeos: THREE.BufferGeometry[] = [];
  private readonly ownedMats: THREE.Material[] = [];
  private readonly ownedTex: THREE.Texture[] = [];
  private readonly baseSkinTexRef: THREE.Texture | null = null;
  private readonly cfg: CharacterConfig;

  private readonly tmpParentWQ = new THREE.Quaternion();
  private readonly tmpInvParentWQ = new THREE.Quaternion();
  private readonly tmpDelta = new THREE.Quaternion();
  private readonly tmpEuler = new THREE.Euler(0, 0, 0, 'YXZ');
  private readonly tmpLocalDelta = new THREE.Quaternion();
  private readonly tmpOutQ = new THREE.Quaternion();
  private readonly tmpPalmPos = new THREE.Vector3();
  private readonly tmpGripLocal = new THREE.Vector3();

  private triangleCount = 0;
  private drawCallCount = 0;
  private boneCount = 0;
  private lastBlink = false;
  private eyelidBlinkGroup: THREE.Group | null = null;

  private constructor(
    gltf: GLTF,
    cfg: CharacterConfig,
    hairStyle: CharacterHairStyle,
    hairColor: string,
    accessories: CharacterAccessory[],
    palette: CharacterOutfitPalette,
    targetHeight: number,
    explicitSkin?: string
  ) {
    this.cfg = cfg;
    this.container.name = `rpm_humanoid_${cfg.id}`;

    // Clone rigged skeleton cleanly so every character instance animates independently!
    const cloned = cloneSkinnedScene(gltf.scene);
    this.container.add(cloned);
    this.rightHandGripAnchor.name = 'rpm_right_hand_grip_anchor';
    this.container.add(this.rightHandGripAnchor);

    // Measure raw standing height (1.833m) & ground contact (minY ≈ 0) to scale accurately to targetHeight!
    cloned.updateMatrixWorld(true);
    const scaleFactor = targetHeight / 1.833;
    cloned.scale.setScalar(scaleFactor);
    cloned.position.set(0, 0.001 * scaleFactor, 0);

    // Capture clean neutral grayscale fabric maps ONCE from the source GLB
    let srcTopMap: THREE.Texture | null = null;
    let srcBottomMap: THREE.Texture | null = null;
    let srcShoeMap: THREE.Texture | null = null;

    let headMesh: THREE.SkinnedMesh | null = null;
    let bodyMesh: THREE.SkinnedMesh | null = null;
    let topMesh: THREE.SkinnedMesh | null = null;
    let bottomMesh: THREE.SkinnedMesh | null = null;
    let shoeMesh: THREE.SkinnedMesh | null = null;
    let eyeL: THREE.Mesh | null = null;
    let eyeR: THREE.Mesh | null = null;

    cloned.traverse((obj) => {
      if ((obj as THREE.Bone).isBone) {
        this.boneCount++;
      }
      if ((obj as THREE.Mesh).isMesh) {
        const m = obj as THREE.SkinnedMesh;
        m.castShadow = true;
        m.receiveShadow = false;
        m.frustumCulled = false;

        if (m.name === 'Wolf3D_Headwear' || m.name === 'Wolf3D_Beard') {
          m.visible = false; // Replace cowboy hat & heavy beard with unique fitted hair & photo face!
          return;
        }
        if (m.name === 'Wolf3D_Head') headMesh = m;
        else if (m.name === 'Wolf3D_Body') bodyMesh = m;
        else if (m.name === 'Wolf3D_Outfit_Top') {
          topMesh = m;
          srcTopMap = (m.material as THREE.MeshStandardMaterial).map;
        } else if (m.name === 'Wolf3D_Outfit_Bottom') {
          bottomMesh = m;
          srcBottomMap = (m.material as THREE.MeshStandardMaterial).map;
        } else if (m.name === 'Wolf3D_Outfit_Footwear') {
          shoeMesh = m;
          srcShoeMap = (m.material as THREE.MeshStandardMaterial).map;
        } else if (m.name === 'EyeLeft') eyeL = m;
        else if (m.name === 'EyeRight') eyeR = m;

        const g = m.geometry;
        if (g.index) this.triangleCount += g.index.count / 3;
        else if (g.getAttribute('position')) this.triangleCount += g.getAttribute('position').count / 3;
        this.drawCallCount++;
      }
    });

    if (!cleanTopTexCache) cleanTopTexCache = buildNeutralFabricTexture(srcTopMap, true);
    if (!cleanBottomTexCache) cleanBottomTexCache = buildNeutralFabricTexture(srcBottomMap, false);
    if (!cleanShoeTexCache) cleanShoeTexCache = buildNeutralFabricTexture(srcShoeMap, false);

    // Clone materials per character instance so outfits/skin never bleed across NPCs!
    const clonePbrMat = (mesh: THREE.Mesh | null, opts: Partial<THREE.MeshStandardMaterialParameters>) => {
      if (!mesh) return null;
      const src = mesh.material as THREE.MeshStandardMaterial;
      const mat = src.clone();
      Object.assign(mat, opts);
      mat.needsUpdate = true;
      mesh.material = mat;
      this.ownedMats.push(mat);
      return mat;
    };

    const skinHex = explicitSkin ?? cfg.skinTone;
    if (headMesh) {
      this.baseSkinTexRef = ((headMesh as THREE.SkinnedMesh).material as THREE.MeshStandardMaterial).map;
    }

    this.headMat = clonePbrMat(headMesh, {
      color: new THREE.Color('#ffffff'),
      roughness: 0.62,
      metalness: 0.0,
      emissive: new THREE.Color('#fff4ea'),
      emissiveIntensity: 0.14,
    });
    if (this.headMat && this.headMat.map) {
      this.headMat.emissiveMap = this.headMat.map;
    }

    this.bodyMat = clonePbrMat(bodyMesh, {
      color: new THREE.Color(skinHex),
      roughness: 0.66,
      metalness: 0.0,
      emissive: new THREE.Color(skinHex),
      emissiveIntensity: 0.10,
    });

    this.topMat = clonePbrMat(topMesh, {
      map: cleanTopTexCache ?? undefined,
      normalMap: null,
      color: new THREE.Color(palette.shirtHex),
      roughness: 0.86,
      metalness: 0.02,
      emissive: new THREE.Color(palette.shirtHex),
      emissiveIntensity: 0.08,
    });

    this.bottomMat = clonePbrMat(bottomMesh, {
      map: cleanBottomTexCache ?? undefined,
      color: new THREE.Color(palette.bottomHex),
      roughness: 0.88,
      metalness: 0.02,
      emissive: new THREE.Color(palette.bottomHex),
      emissiveIntensity: 0.06,
    });

    this.shoeMat = clonePbrMat(shoeMesh, {
      map: cleanShoeTexCache ?? undefined,
      color: new THREE.Color(palette.shoeHex),
      roughness: 0.56,
      metalness: 0.05,
    });

    // High-detail realistic eye texture for real 3D recessed eyeballs
    const eyeTex = buildRealisticEyeTexture(cfg.eyeColor);
    if (eyeTex) this.ownedTex.push(eyeTex);
    this.eyeMat = clonePbrMat(eyeL, {
      map: eyeTex ?? undefined,
      color: new THREE.Color('#ffffff'),
      roughness: 0.12,
      metalness: 0.05,
      emissive: new THREE.Color('#f4f4f8'),
      emissiveIntensity: 0.18,
    });
    if (eyeR && this.eyeMat) {
      (eyeR as THREE.Mesh).material = this.eyeMat;
    }

    this.eyeLeftMesh = eyeL;
    this.eyeRightMesh = eyeR;

    // Attach crisp animated GPU-skinned anime ink outlines to body, head & clothes so NPCs match the cel-shaded world!
    const skinnedOutlineMat = getSkinnedNpcOutlineMaterial(0.0046);
    const headOutlineMat = getSkinnedNpcOutlineMaterial(0.0032);
    const attachSkinnedOutline = (src: THREE.SkinnedMesh | null, oMat: THREE.Material) => {
      if (!src || !src.parent || !src.isSkinnedMesh) return;
      const hull = new THREE.SkinnedMesh(src.geometry, oMat);
      hull.name = `${src.name}_ink_outline`;
      hull.bind(src.skeleton, src.bindMatrix);
      hull.position.copy(src.position);
      hull.quaternion.copy(src.quaternion);
      hull.scale.copy(src.scale);
      hull.castShadow = false;
      hull.receiveShadow = false;
      hull.frustumCulled = false;
      hull.userData.__animeOutline = true;
      hull.raycast = () => {};
      src.parent.add(hull);
    };
    attachSkinnedOutline(headMesh, headOutlineMat);
    attachSkinnedOutline(bodyMesh, skinnedOutlineMat);
    attachSkinnedOutline(topMesh, skinnedOutlineMat);
    attachSkinnedOutline(bottomMesh, skinnedOutlineMat);
    attachSkinnedOutline(shoeMesh, skinnedOutlineMat);

    // Cache rest transforms for clean character-space procedural animation!
    this.container.updateMatrixWorld(true);
    const trackedBones = [
      'Hips',
      'Spine',
      'Spine1',
      'Spine2',
      'Neck',
      'Head',
      'LeftShoulder',
      'LeftArm',
      'LeftForeArm',
      'LeftHand',
      'RightShoulder',
      'RightArm',
      'RightForeArm',
      'RightHand',
      'RightHandThumb1',
      'RightHandThumb2',
      'RightHandThumb3',
      'RightHandIndex1',
      'RightHandIndex2',
      'RightHandIndex3',
      'RightHandMiddle1',
      'RightHandMiddle2',
      'RightHandMiddle3',
      'RightHandRing1',
      'RightHandRing2',
      'RightHandRing3',
      'RightHandPinky1',
      'RightHandPinky2',
      'RightHandPinky3',
      'LeftUpLeg',
      'LeftLeg',
      'LeftFoot',
      'RightUpLeg',
      'RightLeg',
      'RightFoot',
    ];
    for (const nm of trackedBones) {
      const bone = cloned.getObjectByName(nm);
      if (bone) {
        const wq = new THREE.Quaternion();
        bone.getWorldQuaternion(wq);
        this.bones.set(nm, {
          bone,
          restLocalQ: bone.quaternion.clone(),
          restWorldQ: wq,
          restPos: bone.position.clone(),
        });
      }
    }
    this.hipsInfo = this.bones.get('Hips') ?? null;
    this.headBone = this.bones.get('Head')?.bone ?? null;
    this.rightHandBone = this.bones.get('RightHand')?.bone ?? null;

    // Fit realistic textured hair & accessories directly onto the real GLB bones!
    this.attachHairAndAccessories(hairStyle, hairColor, accessories, palette);

    // Load & landmark-warp the unique real DSLR human portrait photo onto Wolf3D_Head!
    loadPortraitImage(cfg.id, (img) => {
      if (!img || !this.headMat) return;
      const spec = RPM_FACE_SPECS[cfg.id] ?? RPM_FACE_SPECS.player;
      const matchedSkin = explicitSkin ?? sampleCheekSkinHex(img, spec.cheekSample, cfg.skinTone);
      const photoTex = buildRpmPhotoHeadTexture(this.baseSkinTexRef, cfg.id, img, matchedSkin);
      if (!photoTex) return;
      this.ownedTex.push(photoTex);
      this.headMat.map = photoTex;
      this.headMat.emissiveMap = photoTex;
      this.headMat.emissive = new THREE.Color('#fff5ea');
      this.headMat.emissiveIntensity = 0.16;
      this.headMat.needsUpdate = true;

      if (this.bodyMat) {
        this.bodyMat.color.set(matchedSkin);
        this.bodyMat.emissive.set(matchedSkin);
        this.bodyMat.needsUpdate = true;
      }
      if (this.eyelidBlinkGroup) {
        const lidChild = this.eyelidBlinkGroup.children[0] as THREE.Mesh | undefined;
        const lm = lidChild?.material as THREE.MeshStandardMaterial | undefined;
        if (lm) {
          lm.color.set(matchedSkin);
          lm.needsUpdate = true;
        }
      }
    });
  }

  public static createIfReady(
    cfg: CharacterConfig,
    hairStyle: CharacterHairStyle,
    hairColor: string,
    accessories: CharacterAccessory[],
    palette: CharacterOutfitPalette,
    targetHeight: number,
    explicitSkin?: string
  ): RealisticHumanoidInstance | null {
    // Only synchronous when already loaded; otherwise caller triggers loadBaseHumanoidGltf().then(...)
    if (!cachedGltfSync) return null;
    return new RealisticHumanoidInstance(
      cachedGltfSync,
      cfg,
      hairStyle,
      hairColor,
      accessories,
      palette,
      targetHeight,
      explicitSkin
    );
  }

  private attachHairAndAccessories(
    hairStyle: CharacterHairStyle,
    hairColor: string,
    accessories: CharacterAccessory[],
    palette: CharacterOutfitPalette
  ): void {
    const head = this.headBone;
    if (head) {
      // Hair mounted in Head bone's local coordinates (note Head bone is ~y=1.62 world in RPM bind pose;
      // compute exact offset from Head world pos to Wolf3D_Head crown center (0, 1.735, 0.020)!)
      const hairGroup = new THREE.Group();
      hairGroup.name = 'rpm_fitted_hair';
      // Convert RPM world skull center (0, 1.745, 0.024) relative to Head bone rest transform
      const skullLocal = new THREE.Vector3(0, 1.748, 0.015);
      const scale = this.container.children[0]?.scale.x || 1;
      skullLocal.multiplyScalar(scale);
      this.container.updateMatrixWorld(true);
      head.worldToLocal(skullLocal);
      // Since head sits rotated slightly forward, orient hair cleanly in character-up frame
      const headInvWQ = new THREE.Quaternion();
      head.getWorldQuaternion(headInvWQ);
      headInvWQ.invert();
      hairGroup.position.copy(skullLocal);
      hairGroup.quaternion.copy(headInvWQ);

      const hairTex = getHairStrandTexture(hairColor, this.cfg.hairHighlight);
      const hairMat = new THREE.MeshStandardMaterial({
        color: '#ffffff',
        map: hairTex ?? undefined,
        roughness: 0.48,
        metalness: 0.06,
      });
      this.ownedMats.push(hairMat);

      const hairOutlineMat = getSharedAnimeOutlineMaterial();
      const addHairPart = (geo: THREE.BufferGeometry, px: number, py: number, pz: number, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) => {
        this.ownedGeos.push(geo);
        const mesh = new THREE.Mesh(geo, hairMat);
        mesh.position.set(px, py, pz);
        mesh.rotation.set(rx, ry, rz);
        mesh.scale.set(sx, sy, sz);
        mesh.castShadow = true;
        hairGroup.add(mesh);

        const hull = new THREE.Mesh(geo, hairOutlineMat);
        hull.position.set(px, py, pz);
        hull.rotation.set(rx, ry, rz);
        hull.scale.set(sx * 1.035, sy * 1.035, sz * 1.035);
        hull.castShadow = false;
        hull.receiveShadow = false;
        hull.userData.__animeOutline = true;
        hull.raycast = () => {};
        hairGroup.add(hull);
      };

      // Base sculpted hair crown snugly hugging Wolf3D_Head (raised gently off forehead)
      addHairPart(
        new THREE.SphereGeometry(0.106, 22, 16, 0, Math.PI * 2, 0, Math.PI * 0.52),
        0,
        0.018,
        -0.016,
        -0.20,
        0,
        0,
        1.01,
        1.01,
        1.12
      );
      // Smooth back occiput volume
      addHairPart(
        new THREE.SphereGeometry(0.102, 18, 12),
        0,
        -0.020,
        -0.056,
        0,
        0,
        0,
        0.95,
        1.06,
        0.80
      );

      // Soft rounded hair tuft helper (no spiky horns poking off the head!)
      const addRoundedSweep = (
        r: number,
        len: number,
        px: number,
        py: number,
        pz: number,
        rx: number,
        ry: number,
        rz: number,
        sx = 1.0,
        sy = 1.0,
        sz = 0.62
      ) => {
        addHairPart(new THREE.CapsuleGeometry(r, len, 6, 12), px, py, pz, rx, ry, rz, sx, sy, sz);
      };

      if (hairStyle === 'messy_short') {
        // Soft layered crown tufts hugging the skull curvature
        addRoundedSweep(0.026, 0.050, -0.048, 0.078, 0.042, 0.58, 0.20, 0.62, 1.1, 1.0, 0.72);
        addRoundedSweep(0.028, 0.056, -0.012, 0.088, 0.048, 0.62, -0.10, 0.22, 1.15, 1.0, 0.72);
        addRoundedSweep(0.027, 0.052, 0.028, 0.084, 0.046, 0.58, -0.18, -0.30, 1.15, 1.0, 0.70);
        addRoundedSweep(0.025, 0.048, 0.056, 0.072, 0.038, 0.54, -0.26, -0.66, 1.08, 1.0, 0.68);
        // Gentle curved front fringe (broken up, never a flat bar)
        addRoundedSweep(0.017, 0.034, -0.032, 0.062, 0.080, 0.14, 0.28, 0.92, 1.0, 1.0, 0.62);
        addRoundedSweep(0.018, 0.038, 0.018, 0.065, 0.083, 0.12, -0.20, -0.98, 1.0, 1.0, 0.62);
        // Soft side hair & natural tapered sideburns hugging temples
        for (const side of [-1, 1] as const) {
          addRoundedSweep(0.022, 0.066, side * 0.086, 0.008, -0.002, 0.06, side * 0.12, side * -0.08, 0.72, 1.0, 1.18);
        }
      } else if (hairStyle === 'side_part') {
        // Natural smooth parted crown swept neatly across the forehead (zero horns!)
        addHairPart(new THREE.SphereGeometry(0.098, 20, 14), 0.012, 0.048, 0.002, -0.16, 0, -0.08, 1.02, 0.68, 1.04);
        // Right swept wave curving softly along the brow line from the left part
        addRoundedSweep(0.024, 0.074, 0.024, 0.072, 0.068, 0.26, -0.22, -1.16, 1.05, 1.0, 0.68);
        addRoundedSweep(0.021, 0.056, 0.054, 0.058, 0.058, 0.18, -0.40, -0.68, 1.0, 1.0, 0.66);
        // Left smaller neatly tucked side sweep above left temple
        addRoundedSweep(0.021, 0.054, -0.050, 0.064, 0.058, 0.20, 0.36, 0.76, 1.0, 1.0, 0.66);
        // Smooth tucked sides & clean rounded sideburns in front of ears
        for (const side of [-1, 1] as const) {
          addRoundedSweep(0.020, 0.072, side * 0.087, 0.006, 0.004, 0.06, side * 0.14, side * -0.06, 0.68, 1.0, 1.15);
        }
      } else if (hairStyle === 'bob_cut') {
        // Smooth soft-parted curved bangs
        addRoundedSweep(0.020, 0.050, -0.036, 0.068, 0.074, 0.16, 0.28, 1.06, 1.0, 1.0, 0.64);
        addRoundedSweep(0.020, 0.050, 0.036, 0.068, 0.074, 0.16, -0.28, -1.06, 1.0, 1.0, 0.64);
        for (const side of [-1, 1] as const) {
          addHairPart(
            new THREE.CapsuleGeometry(0.030, 0.145, 5, 10),
            side * 0.095,
            -0.048,
            -0.010,
            0.08,
            0,
            side * 0.12,
            0.84,
            1.0,
            1.28
          );
        }
        addHairPart(
          new THREE.CylinderGeometry(0.096, 0.112, 0.155, 18),
          0,
          -0.062,
          -0.050,
          0.10,
          0,
          0,
          1.0,
          1.0,
          0.78
        );
      } else if (hairStyle === 'ponytail') {
        // Smooth swept-back top & subtle side-part bangs
        addRoundedSweep(0.020, 0.048, -0.038, 0.068, 0.072, 0.18, 0.30, 1.02, 1.0, 1.0, 0.62);
        addRoundedSweep(0.020, 0.048, 0.038, 0.068, 0.072, 0.18, -0.30, -1.02, 1.0, 1.0, 0.62);
        const tieMat = new THREE.MeshStandardMaterial({ color: palette.scarfHex ?? '#c94c4c', roughness: 0.72 });
        this.ownedMats.push(tieMat);
        const tieGeo = new THREE.TorusGeometry(0.024, 0.008, 6, 12);
        this.ownedGeos.push(tieGeo);
        const tie = new THREE.Mesh(tieGeo, tieMat);
        tie.position.set(0, 0.024, -0.116);
        tie.rotation.x = 0.4;
        hairGroup.add(tie);
        // Smooth rounded ponytail drop (no sharp cone spike)
        addHairPart(new THREE.CapsuleGeometry(0.032, 0.155, 6, 12), 0, -0.050, -0.156, 0.34, 0, 0, 0.92, 1.0, 0.86);
      }

      // Glasses (Survivor) cleanly clear of Wolf3D_Head NoseBridge (z = 0.113 -> gy = -0.018, gz = 0.125!)
      if (accessories.includes('glasses')) {
        const frameMat = new THREE.MeshStandardMaterial({ color: '#1b181f', roughness: 0.28, metalness: 0.68 });
        const lensMat = new THREE.MeshStandardMaterial({
          color: '#dcebf7',
          transparent: true,
          opacity: 0.18,
          roughness: 0.08,
          metalness: 0.25,
          depthWrite: false,
          side: THREE.DoubleSide,
        });
        this.ownedMats.push(frameMat, lensMat);

        const gy = -0.018;
        const gz = 0.125;
        const rimGeo = new THREE.TorusGeometry(0.0235, 0.0026, 8, 22);
        const lensGeo = new THREE.CircleGeometry(0.0225, 18);
        const dx = 0.086 - 0.060;
        const dz = (gz - 0.003) - 0.002;
        const armLen = Math.hypot(dx, dz);
        const armYaw = Math.atan2(dx, dz);
        const armGeo = new THREE.BoxGeometry(0.0026, 0.0032, armLen);
        this.ownedGeos.push(rimGeo, lensGeo, armGeo);

        for (const side of [-1, 1] as const) {
          const rim = new THREE.Mesh(rimGeo, frameMat);
          rim.position.set(side * 0.0335, gy, gz);
          rim.scale.set(1.18, 0.88, 1.0);
          rim.rotation.y = side * -0.10;
          hairGroup.add(rim);

          const lens = new THREE.Mesh(lensGeo, lensMat);
          lens.position.set(side * 0.0335, gy, gz - 0.001);
          lens.scale.set(1.16, 0.86, 1.0);
          lens.rotation.y = side * -0.10;
          hairGroup.add(lens);

          // Temple arm runs cleanly from outer rim hinge (±0.060, gz-0.003) outward to ear (±0.086, 0.002)
          const arm = new THREE.Mesh(armGeo, frameMat);
          arm.position.set(side * 0.073, gy + 0.002, (gz - 0.003 + 0.002) * 0.5);
          arm.rotation.y = -side * armYaw;
          hairGroup.add(arm);
        }

        const brGeo = new THREE.BoxGeometry(0.018, 0.0030, 0.0032);
        this.ownedGeos.push(brGeo);
        const br = new THREE.Mesh(brGeo, frameMat);
        br.position.set(0, gy + 0.007, gz + 0.003);
        hairGroup.add(br);
      }

      // Sporty Cap (Runner) fitted neatly atop hair crown
      if (accessories.includes('cap')) {
        const capMat = new THREE.MeshStandardMaterial({ color: palette.shirtHex, roughness: 0.86 });
        this.ownedMats.push(capMat);
        const domeGeo = new THREE.SphereGeometry(0.112, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.48);
        this.ownedGeos.push(domeGeo);
        const dome = new THREE.Mesh(domeGeo, capMat);
        dome.position.set(0, 0.018, -0.010);
        dome.rotation.x = -0.10;
        dome.scale.set(1.02, 0.96, 1.12);
        dome.castShadow = true;
        hairGroup.add(dome);
        const domeHull = new THREE.Mesh(domeGeo, hairOutlineMat);
        domeHull.position.copy(dome.position);
        domeHull.rotation.copy(dome.rotation);
        domeHull.scale.set(1.055, 0.995, 1.155);
        domeHull.userData.__animeOutline = true;
        domeHull.raycast = () => {};
        hairGroup.add(domeHull);

        const visorGeo = new THREE.CylinderGeometry(0.088, 0.098, 0.010, 14, 1, false, -Math.PI * 0.44, Math.PI * 0.88);
        this.ownedGeos.push(visorGeo);
        const visor = new THREE.Mesh(visorGeo, capMat);
        visor.position.set(0, 0.048, 0.072);
        visor.rotation.x = 0.14;
        visor.scale.set(1.04, 1.0, 1.18);
        visor.castShadow = true;
        hairGroup.add(visor);
      }

      // Subtle skin-toned blinking eyelids positioned directly over EyeLeft/EyeRight sockets
      const eyelidGroup = new THREE.Group();
      eyelidGroup.visible = false;
      const lidMat = new THREE.MeshStandardMaterial({
        color: this.cfg.skinTone,
        roughness: 0.64,
      });
      this.ownedMats.push(lidMat);
      const lidGeo = new THREE.SphereGeometry(0.0185, 10, 8);
      this.ownedGeos.push(lidGeo);
      for (const side of [-1, 1] as const) {
        const lid = new THREE.Mesh(lidGeo, lidMat);
        lid.position.set(side * 0.0305, -0.022, 0.097);
        lid.scale.set(1.16, 0.56, 0.78);
        eyelidGroup.add(lid);
      }
      this.eyelidBlinkGroup = eyelidGroup;
      hairGroup.add(eyelidGroup);

      head.add(hairGroup);
    }

    // Explorer Satchel Bag attached to Hips bone
    if (accessories.includes('bag') && this.hipsInfo) {
      const hips = this.hipsInfo.bone;
      const bagMat = new THREE.MeshStandardMaterial({ color: '#5c3c26', roughness: 0.56, metalness: 0.05 });
      const brassMat = new THREE.MeshStandardMaterial({ color: '#d0b474', roughness: 0.30, metalness: 0.80 });
      this.ownedMats.push(bagMat, brassMat);

      const bagGroup = new THREE.Group();
      const bagGeo = new THREE.BoxGeometry(0.085, 0.165, 0.155);
      this.ownedGeos.push(bagGeo);
      const bag = new THREE.Mesh(bagGeo, bagMat);
      bag.position.set(-0.215, -0.04, -0.01);
      bag.rotation.z = 0.12;
      bag.castShadow = true;
      bagGroup.add(bag);
      const bagHull = new THREE.Mesh(bagGeo, getSharedAnimeOutlineMaterial());
      bagHull.position.copy(bag.position);
      bagHull.rotation.copy(bag.rotation);
      bagHull.scale.setScalar(1.06);
      bagHull.userData.__animeOutline = true;
      bagHull.raycast = () => {};
      bagGroup.add(bagHull);

      const claspGeo = new THREE.BoxGeometry(0.018, 0.032, 0.030);
      this.ownedGeos.push(claspGeo);
      const clasp = new THREE.Mesh(claspGeo, brassMat);
      clasp.position.set(-0.262, -0.03, 0.0);
      bagGroup.add(clasp);

      hips.add(bagGroup);
    }
  }

  public setOutfit(palette: CharacterOutfitPalette): void {
    if (this.topMat) {
      this.topMat.color.set(palette.shirtHex);
      this.topMat.emissive.set(palette.shirtHex);
      this.topMat.needsUpdate = true;
    }
    if (this.bottomMat) {
      this.bottomMat.color.set(palette.bottomHex);
      this.bottomMat.emissive.set(palette.bottomHex);
      this.bottomMat.needsUpdate = true;
    }
    if (this.shoeMat) {
      this.shoeMat.color.set(palette.shoeHex);
      this.shoeMat.needsUpdate = true;
    }
  }

  /** Apply a character-root-space Euler delta cleanly onto a Mixamo bone's rest orientation. */
  private setBoneDelta(name: string, rx: number, ry: number, rz: number): void {
    const info = this.bones.get(name);
    if (!info) return;
    const parent = info.bone.parent;
    this.tmpEuler.set(rx, ry, rz, 'YXZ');
    this.tmpDelta.setFromEuler(this.tmpEuler);
    if (parent) {
      parent.getWorldQuaternion(this.tmpParentWQ);
      this.tmpInvParentWQ.copy(this.tmpParentWQ).invert();
      this.tmpLocalDelta.copy(this.tmpInvParentWQ).multiply(this.tmpDelta).multiply(this.tmpParentWQ);
      this.tmpOutQ.copy(this.tmpLocalDelta).multiply(info.restLocalQ);
    } else {
      this.tmpOutQ.copy(this.tmpDelta).multiply(info.restLocalQ);
    }
    info.bone.quaternion.copy(this.tmpOutQ);
  }

  private setLocalFingerCurl(name: string, rx: number, ry = 0, rz = 0): void {
    const info = this.bones.get(name);
    if (!info) return;
    this.tmpEuler.set(rx, ry, rz, 'XYZ');
    this.tmpLocalDelta.setFromEuler(this.tmpEuler);
    info.bone.quaternion.copy(info.restLocalQ).multiply(this.tmpLocalDelta);
  }

  public updatePose(
    anim: string,
    t: number,
    blinking: boolean,
    headYawOverride?: number,
    headPitchOverride?: number,
    handPose = 'open'
  ): void {
    // Reset all bones to clean rest pose before layering procedural motion
    for (const info of this.bones.values()) {
      info.bone.quaternion.copy(info.restLocalQ);
      info.bone.position.copy(info.restPos);
    }

    // Natural eyelid blink overlay directly over the 3D eye sockets (never shifts eyeball origin!)
    if (blinking !== this.lastBlink) {
      this.lastBlink = blinking;
      if (this.eyelidBlinkGroup) this.eyelidBlinkGroup.visible = blinking;
    }

    // Natural relaxed shoulder drop from A-pose toward realistic resting arms
    const armDrop = 0.56;
    const hips = this.hipsInfo;

    switch (anim) {
      case 'idle': {
        const breath = Math.sin(t * 2.1);
        const shift = Math.sin(t * 0.85);
        if (hips) hips.bone.position.y = hips.restPos.y + breath * 0.008;
        this.setBoneDelta('Hips', 0, shift * 0.03, shift * 0.015);
        this.setBoneDelta('Spine1', breath * 0.025, 0, 0);
        this.setBoneDelta('LeftArm', 0, 0, -armDrop - breath * 0.02);
        this.setBoneDelta('RightArm', 0, 0, armDrop + breath * 0.02);
        this.setBoneDelta('LeftForeArm', -0.14, 0, 0);
        this.setBoneDelta('RightForeArm', -0.14, 0, 0);
        this.setBoneDelta('Head', Math.sin(t * 1.1) * 0.03, Math.sin(t * 0.65) * 0.09, 0);
        break;
      }

      case 'walk': {
        const w = t * 6.8;
        const s = Math.sin(w);
        const c = Math.cos(w);
        if (hips) hips.bone.position.y = hips.restPos.y - 0.01 + Math.abs(s) * 0.026;
        this.setBoneDelta('Hips', 0, s * 0.06, 0);
        this.setBoneDelta('Spine', 0.05, -s * 0.05, 0);
        // Legs: negative X swings forward (+Z), positive X bends knee backward (-Z)
        this.setBoneDelta('LeftUpLeg', -s * 0.48, 0, 0);
        this.setBoneDelta('RightUpLeg', s * 0.48, 0, 0);
        this.setBoneDelta('LeftLeg', Math.max(0, -c) * 0.56, 0, 0);
        this.setBoneDelta('RightLeg', Math.max(0, c) * 0.56, 0, 0);
        this.setBoneDelta('LeftFoot', s * 0.16, 0, 0);
        this.setBoneDelta('RightFoot', -s * 0.16, 0, 0);
        // Counter-swinging arms
        this.setBoneDelta('LeftArm', s * 0.42, 0, -armDrop);
        this.setBoneDelta('RightArm', -s * 0.42, 0, armDrop);
        this.setBoneDelta('LeftForeArm', -0.22 - Math.max(0, -s) * 0.24, 0, 0);
        this.setBoneDelta('RightForeArm', -0.22 - Math.max(0, s) * 0.24, 0, 0);
        break;
      }

      case 'run': {
        const w = t * 11.2;
        const s = Math.sin(w);
        const c = Math.cos(w);
        if (hips) hips.bone.position.y = hips.restPos.y - 0.03 + Math.abs(s) * 0.05;
        this.setBoneDelta('Hips', 0, s * 0.11, 0);
        this.setBoneDelta('Spine', 0.16, -s * 0.10, 0);
        this.setBoneDelta('Head', -0.10, 0, 0);
        this.setBoneDelta('LeftUpLeg', -s * 0.80 - 0.12, 0, 0);
        this.setBoneDelta('RightUpLeg', s * 0.80 - 0.12, 0, 0);
        this.setBoneDelta('LeftLeg', 0.22 + Math.max(0, -c) * 0.96, 0, 0);
        this.setBoneDelta('RightLeg', 0.22 + Math.max(0, c) * 0.96, 0, 0);
        this.setBoneDelta('LeftArm', s * 0.78, 0, -armDrop);
        this.setBoneDelta('RightArm', -s * 0.78, 0, armDrop);
        this.setBoneDelta('LeftForeArm', -1.05, 0, 0);
        this.setBoneDelta('RightForeArm', -1.05, 0, 0);
        break;
      }

      case 'crouch_walk': {
        const w = t * 4.8;
        const s = Math.sin(w);
        const c = Math.cos(w);
        if (hips) hips.bone.position.y = hips.restPos.y * 0.76 + Math.abs(s) * 0.015;
        this.setBoneDelta('Spine', 0.22, 0, 0);
        this.setBoneDelta('Head', -0.24, 0, 0);
        this.setBoneDelta('LeftUpLeg', -0.62 - s * 0.30, 0, 0);
        this.setBoneDelta('RightUpLeg', -0.62 + s * 0.30, 0, 0);
        this.setBoneDelta('LeftLeg', 0.76 + Math.max(0, -c) * 0.24, 0, 0);
        this.setBoneDelta('RightLeg', 0.76 + Math.max(0, c) * 0.24, 0, 0);
        this.setBoneDelta('LeftArm', -0.28 + s * 0.20, 0, -armDrop);
        this.setBoneDelta('RightArm', -0.28 - s * 0.20, 0, armDrop);
        this.setBoneDelta('LeftForeArm', -0.62, 0, 0);
        this.setBoneDelta('RightForeArm', -0.62, 0, 0);
        break;
      }

      case 'scared_idle': {
        const shiver = Math.sin(t * 22.0) * 0.012;
        if (hips) hips.bone.position.y = hips.restPos.y - 0.025;
        this.setBoneDelta('Spine', 0.12, 0, shiver);
        this.setBoneDelta('LeftArm', -0.52, -0.20, -armDrop + 0.15);
        this.setBoneDelta('RightArm', -0.55, 0.20, armDrop - 0.15);
        this.setBoneDelta('LeftForeArm', -1.05, 0, 0);
        this.setBoneDelta('RightForeArm', -1.08, 0, 0);
        this.setBoneDelta('LeftUpLeg', -0.15, 0, 0);
        this.setBoneDelta('RightUpLeg', -0.15, 0, 0);
        this.setBoneDelta('LeftLeg', 0.20, 0, 0);
        this.setBoneDelta('RightLeg', 0.20, 0, 0);
        this.setBoneDelta('Head', -0.05, Math.sin(t * 2.1) * 0.28, 0);
        break;
      }

      case 'talk': {
        const g1 = Math.sin(t * 3.6);
        const g2 = Math.cos(t * 2.5);
        this.setBoneDelta('Spine1', 0, g2 * 0.07, 0);
        this.setBoneDelta('Head', Math.sin(t * 4.2) * 0.07, g2 * 0.12, 0);
        this.setBoneDelta('LeftArm', -0.36 + g1 * 0.14, 0, -armDrop + 0.10);
        this.setBoneDelta('RightArm', -0.46 - g2 * 0.18, 0, armDrop - 0.10);
        this.setBoneDelta('LeftForeArm', -0.78 + g1 * 0.20, 0, 0);
        this.setBoneDelta('RightForeArm', -0.92 + g2 * 0.24, 0, 0);
        break;
      }

      case 'look_around': {
        const scan = Math.sin(t * 1.35);
        this.setBoneDelta('Spine1', 0, scan * 0.20, 0);
        this.setBoneDelta('Neck', 0, scan * 0.16, 0);
        this.setBoneDelta('Head', -0.08 + Math.sin(t * 0.85) * 0.08, scan * 0.36, 0);
        this.setBoneDelta('LeftArm', 0, 0, -armDrop);
        this.setBoneDelta('RightArm', -0.18, 0, armDrop);
        this.setBoneDelta('RightForeArm', -0.30, 0, 0);
        break;
      }

      case 'sit': {
        if (hips) hips.bone.position.y = hips.restPos.y * 0.62;
        this.setBoneDelta('LeftUpLeg', -1.35, 0, 0);
        this.setBoneDelta('RightUpLeg', -1.32, 0, 0);
        this.setBoneDelta('LeftLeg', 1.32, 0, 0);
        this.setBoneDelta('RightLeg', 1.28, 0, 0);
        this.setBoneDelta('LeftArm', -0.38, 0, -armDrop + 0.08);
        this.setBoneDelta('RightArm', -0.38, 0, armDrop - 0.08);
        this.setBoneDelta('LeftForeArm', -0.56, 0, 0);
        this.setBoneDelta('RightForeArm', -0.56, 0, 0);
        this.setBoneDelta('Head', 0.05, Math.sin(t * 0.7) * 0.10, 0);
        break;
      }

      case 'hand_torch': {
        this.setBoneDelta('LeftArm', -0.10, 0, -armDrop);
        this.setBoneDelta('LeftForeArm', -0.18, 0, 0);
        this.setBoneDelta('RightArm', -0.68, 0.12, armDrop * 0.42);
        this.setBoneDelta('RightForeArm', -0.92, 0, 0);
        this.setBoneDelta('RightHand', 0, 0, 0);
        this.setBoneDelta('Head', 0.03, 0, 0);
        break;
      }
    }

    // Curl right-hand fingers snugly into a grip fist when holding the lantern or in fist pose
    if (anim === 'hand_torch' || handPose === 'fist') {
      this.setLocalFingerCurl('RightHandThumb1', 0.45, 0.35, -0.55);
      this.setLocalFingerCurl('RightHandThumb2', 0.75);
      this.setLocalFingerCurl('RightHandThumb3', 0.45);
      for (const f of ['Index', 'Middle', 'Ring', 'Pinky']) {
        this.setLocalFingerCurl(`RightHand${f}1`, 1.15);
        this.setLocalFingerCurl(`RightHand${f}2`, 1.25);
        this.setLocalFingerCurl(`RightHand${f}3`, 0.75);
      }
    }

    if (headYawOverride !== undefined || headPitchOverride !== undefined) {
      this.setBoneDelta('Head', headPitchOverride ?? 0, headYawOverride ?? 0, 0);
    }

    // Keep upright right-hand grip anchor locked to the closed palm cavity so hanging props obey gravity
    if (this.rightHandBone) {
      this.container.updateMatrixWorld(true);
      this.tmpPalmPos.set(0, 0.112, 0.032);
      this.rightHandBone.localToWorld(this.tmpPalmPos);
      this.tmpGripLocal.copy(this.tmpPalmPos);
      this.container.worldToLocal(this.tmpGripLocal);
      this.rightHandGripAnchor.position.copy(this.tmpGripLocal);
      this.rightHandGripAnchor.rotation.set(0, 0, 0);
    }
  }

  public getStats(): { triangles: number; drawCalls: number; boneCount: number } {
    return {
      triangles: Math.round(this.triangleCount),
      drawCalls: Math.max(1, this.drawCallCount),
      boneCount: this.boneCount,
    };
  }

  public dispose(): void {
    this.container.parent?.remove(this.container);
    for (const g of this.ownedGeos) g.dispose();
    for (const m of this.ownedMats) m.dispose();
    for (const tx of this.ownedTex) tx.dispose();
  }
}

// Keep synchronous cache reference updated once loader resolves so subsequent clones mount instantly!
let cachedGltfSync: GLTF | null = null;
export function ensureHumanoidGltfCached(cb: (ready: boolean) => void): void {
  if (cachedGltfSync) {
    cb(true);
    return;
  }
  loadBaseHumanoidGltf().then((gltf) => {
    if (gltf) {
      cachedGltfSync = gltf;
      cb(true);
    } else {
      cb(false);
    }
  });
}
