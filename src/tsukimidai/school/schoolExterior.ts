import * as THREE from 'three';
import { ColliderBox, LANDMARKS, PALETTE } from '../config';
import { MaterialLibrary } from '../materials';
import { GeometryBatcher, createBotanicalLeafClusterGeometry } from '../builders/geometryUtils';
import { addCompoundPerimeter } from '../builders/wall';
import {
  applyAnimeCelShadingToSubtree,
  applyArchitecturalGlassFresnel,
} from '../shared/animeCelShading';
import { createSchoolTextures, SchoolTextureSet } from './schoolTextures';

export interface SchoolExteriorSystem {
  group: THREE.Group;
  localColliders: ColliderBox[];
  update: (dt: number, elapsed: number) => void;
  getGateWorldPos: () => THREE.Vector3;
  getFrontDoorWorldPos: () => THREE.Vector3;
  toggleGate: () => boolean;
  isGateOpen: () => boolean;
  getCompareRefCameraPose: (worldOrigin?: THREE.Vector3) => {
    position: THREE.Vector3;
    pos: THREE.Vector3;
    lookAt: THREE.Vector3;
    fov: number;
  };
  dispose: () => void;
}

/**
 * Rebuilt Doraemon School Exterior Campus matching the user's "Doraemon School – Complete Reference":
 * - 3-Storey Cream Main Building (symmetrical left & right wings, rhythmic concrete pilasters,
 *   sky-blue multi-pane window bands on all 3 floors, flat roof with perimeter metal safety railing)
 * - Central Projecting 4-Storey Clock Tower (clean stepped crown cap, large round white/navy clock
 *   with animated hands, grand front concrete canopy portico, 4 wide stone steps, twin blue glass doors)
 * - Large Front Sports Ground / Playground (ochre athletic field with crisp white soccer pitch
 *   markings, center circle, penalty boxes, and twin white soccer goalposts)
 * - Outdoor Blue Swimming Pool on the East side (sky-blue tiled water with lane lines, chrome ladders,
 *   pale deck, chain-link perimeter fence, and cream Pool Changing House with twin slate-blue doors)
 * - Lush Green Campus Gardens, Lawn Borders & Multi-Lobed Anime Trees around perimeter & building
 * - Main South Gate with beveled concrete pillars, school plaque, zebra crosswalk, and hinged
 *   wrought-iron vertical-bar gates (fits cleanly inside LANDMARKS.school without encroaching roads/neighbors!)
 */
export function buildSchoolExterior(mats: MaterialLibrary): SchoolExteriorSystem {
  const sch = LANDMARKS.school;
  const group = new THREE.Group();
  group.name = 'house6_school_exterior';
  const localColliders: ColliderBox[] = [];
  const tex: SchoolTextureSet = createSchoolTextures();

  const batch = new GeometryBatcher();

  // Warm weathered Japanese public school concrete/stucco material palette
  const wallCreamMat = mats.plasterWall('#cfc5b4').clone();
  wallCreamMat.roughness = 0.90;
  wallCreamMat.metalness = 0.01;
  wallCreamMat.envMapIntensity = 0.25;
  const wallTrimMat = mats.detailedConcrete('#a8a090', 2).clone();
  wallTrimMat.roughness = 0.91;
  wallTrimMat.metalness = 0.02;
  wallTrimMat.envMapIntensity = 0.22;
  const wallSplashSkirtMat = mats.detailedConcrete('#7d776c', 3).clone();
  wallSplashSkirtMat.roughness = 0.95;
  wallSplashSkirtMat.metalness = 0.01;
  wallSplashSkirtMat.envMapIntensity = 0.16;
  const sillDripMat = new THREE.MeshStandardMaterial({
    color: '#635d54',
    roughness: 0.95,
    metalness: 0.0,
    envMapIntensity: 0.10,
  });
  const stoneStepMat = mats.toon('#c7c1b6', 'schoolStoneStepRef');
  const darkIronMat = mats.toon('#2e3c4d', 'schoolIronGateRef');
  const doorBlueMat = mats.toon('#35587a', 'schoolDoorBlueRef');
  const frameWhiteMat = mats.toon('#f3f6fa', 'schoolFrameWhiteRef');
  const metalRailMat = mats.toon('#6f7d8c', 'schoolRoofRailRef');
  const roofSlabMat = mats.detailedConcrete('#b4afa4', 4).clone();
  roofSlabMat.roughness = 0.88;
  roofSlabMat.metalness = 0.02;

  // High-resolution procedural textures for smooth real-world weathering, packed schoolyard soil & optical shading
  const makeValueNoise2D = (gridW: number, gridH: number, seedInit: number) => {
    let seed = seedInit >>> 0;
    const rnd = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    const grid = new Float32Array(gridW * gridH);
    for (let i = 0; i < grid.length; i++) grid[i] = rnd();
    const smoothstep = (t: number) => t * t * (3 - 2 * t);
    return (u: number, v: number): number => {
      const gx = ((u % 1) + 1) % 1 * gridW;
      const gy = ((v % 1) + 1) % 1 * gridH;
      const x0 = Math.floor(gx) % gridW;
      const y0 = Math.floor(gy) % gridH;
      const x1 = (x0 + 1) % gridW;
      const y1 = (y0 + 1) % gridH;
      const fx = smoothstep(gx - Math.floor(gx));
      const fy = smoothstep(gy - Math.floor(gy));
      const a = grid[y0 * gridW + x0];
      const b = grid[y0 * gridW + x1];
      const c = grid[y1 * gridW + x0];
      const d = grid[y1 * gridW + x1];
      return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
    };
  };

  const makeCrosswalkWearTex = (): THREE.CanvasTexture => {
    const W = 512;
    const H = 512;
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const ctx = c.getContext('2d')!;
    const img = ctx.createImageData(W, H);
    const data = img.data;

    const nLow = makeValueNoise2D(6, 10, 4219);
    const nMid = makeValueNoise2D(18, 28, 8191);
    const nHigh = makeValueNoise2D(54, 72, 16381);
    let seed = 90013;
    const rnd = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    const smoothstep = (e0: number, e1: number, x: number) => {
      const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
      return t * t * (3 - 2 * t);
    };

    for (let y = 0; y < H; y++) {
      const v = y / (H - 1);
      // Crisp feathered top/bottom end scuffing
      const endFade = Math.max(
        1 - smoothstep(0.0, 0.06, v),
        smoothstep(0.94, 1.0, v)
      );
      for (let x = 0; x < W; x++) {
        const u = x / (W - 1);
        // Crisper multi-octave organic noise blend (zero blocky rectangles)
        const fbm = nLow(u, v) * 0.42 + nMid(u, v) * 0.34 + nHigh(u, v) * 0.24;
        // Fine per-pixel mineral aggregate stippling with sharper micro-contrast
        const grit = (rnd() - 0.5) * 26;
        const speckRoll = rnd();
        const microPit = speckRoll > 0.945 ? -(20 + rnd() * 32) : speckRoll < 0.04 ? (8 + rnd() * 11) : 0;

        // Crisp edge scuffing & asphalt dirt dusting along left & right edges
        const sideEdge = Math.max(
          1 - smoothstep(0.0, 0.075, u),
          smoothstep(0.925, 1.0, u)
        );
        const edgeDust = Math.max(
          1 - smoothstep(0.0, 0.14, u),
          smoothstep(0.86, 1.0, u)
        );
        const edgeWear = Math.min(1, (sideEdge * 0.95 + endFade * 0.80) * (0.58 + nMid(u * 1.25, v * 1.6) * 0.65));

        // Feathered linear tire-track wear bands along stripe length
        const trackA = Math.exp(-Math.pow((u - 0.30) / 0.14, 2));
        const trackB = Math.exp(-Math.pow((u - 0.70) / 0.14, 2));
        const tireWear = (trackA + trackB * 0.88) * (0.48 + 0.52 * nLow(u + 0.2, v * 0.85));

        // Weathered thermoplastic off-white paint (#dad7ce) worn toward dark warm asphalt (#4e4d49) + edge dirt dusting
        const wearAmt = Math.min(0.72, edgeWear * 0.42 + tireWear * 0.18 + Math.max(0, 0.49 - fbm) * 0.32);
        const dustAmt = Math.min(0.38, edgeDust * (0.20 + nHigh(u * 1.4, v * 1.4) * 0.18) + endFade * 0.14);
        let baseR = 218 + (fbm - 0.5) * 26 + grit + microPit;
        let baseG = 215 + (fbm - 0.5) * 25 + grit + microPit;
        let baseB = 206 + (fbm - 0.5) * 23 + grit + microPit;
        // Subtle dusty earth/asphalt grit clinging along outer edges
        baseR = baseR * (1 - dustAmt) + 122 * dustAmt;
        baseG = baseG * (1 - dustAmt) + 114 * dustAmt;
        baseB = baseB * (1 - dustAmt) + 98 * dustAmt;

        const asphaltR = 78 + grit * 0.7;
        const asphaltG = 77 + grit * 0.7;
        const asphaltB = 73 + grit * 0.65;

        const idx = (y * W + x) * 4;
        data[idx] = Math.max(0, Math.min(255, Math.round(baseR * (1 - wearAmt) + asphaltR * wearAmt)));
        data[idx + 1] = Math.max(0, Math.min(255, Math.round(baseG * (1 - wearAmt) + asphaltG * wearAmt)));
        data[idx + 2] = Math.max(0, Math.min(255, Math.round(baseB * (1 - wearAmt) + asphaltB * wearAmt)));
        data[idx + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);

    // Crisp micro-aggregate speckles & dark asphalt grit flecks (sub-pixel to ~1.5px soft circles)
    for (let i = 0; i < 3200; i++) {
      const px = rnd() * W;
      const py = rnd() * H;
      const pr = 0.5 + rnd() * 1.0;
      const dark = rnd() > 0.30;
      ctx.fillStyle = dark
        ? `rgba(60, 58, 54, ${0.05 + rnd() * 0.12})`
        : `rgba(238, 235, 226, ${0.04 + rnd() * 0.08})`;
      ctx.beginPath();
      ctx.arc(px, py, pr, 0, Math.PI * 2);
      ctx.fill();
    }

    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = THREE.ClampToEdgeWrapping;
    t.wrapT = THREE.ClampToEdgeWrapping;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.magFilter = THREE.LinearFilter;
    t.anisotropy = 8;
    t.needsUpdate = true;
    return t;
  };

  const makeSoftStripTex = (r: number, g: number, b: number, peakA: number, seedInit: number): THREE.CanvasTexture => {
    const W = 256;
    const H = 512;
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const ctx = c.getContext('2d')!;
    const img = ctx.createImageData(W, H);
    const data = img.data;
    const nLong = makeValueNoise2D(5, 16, seedInit);
    const nFine = makeValueNoise2D(20, 48, seedInit + 7919);
    let seed = (seedInit * 2654435761) >>> 0;
    const rnd = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    for (let y = 0; y < H; y++) {
      const v = y / (H - 1);
      const vFade = Math.sin(Math.min(1, v / 0.06) * Math.PI * 0.5) * Math.sin(Math.min(1, (1 - v) / 0.06) * Math.PI * 0.5);
      for (let x = 0; x < W; x++) {
        const u = x / (W - 1);
        // Smooth bell-curve cross-section (zero sharp edges or horizontal bar cuts)
        const cross = Math.exp(-Math.pow((u - 0.5) / 0.28, 2));
        const mod = 0.58 + nLong(u, v) * 0.30 + nFine(u, v) * 0.16 + (rnd() - 0.5) * 0.08;
        const alpha = Math.max(0, Math.min(1, cross * vFade * mod * peakA));
        const idx = (y * W + x) * 4;
        data[idx] = r;
        data[idx + 1] = g;
        data[idx + 2] = b;
        data[idx + 3] = Math.round(alpha * 255);
      }
    }
    ctx.putImageData(img, 0, 0);
    const t = new THREE.CanvasTexture(c);
    t.wrapS = THREE.ClampToEdgeWrapping;
    t.wrapT = THREE.ClampToEdgeWrapping;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.magFilter = THREE.LinearFilter;
    t.anisotropy = 8;
    t.needsUpdate = true;
    return t;
  };

  const makeSchoolyardSoilTextures = (): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } => {
    // 1024x512 matches the 28.4m x 14.44m (~1.97:1) sports ground aspect ratio for crisp isotropic grain & zero tiling!
    const W = 1024;
    const H = 512;
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const ctx = c.getContext('2d')!;
    const b = document.createElement('canvas');
    b.width = W;
    b.height = H;
    const bctx = b.getContext('2d')!;

    const img = ctx.createImageData(W, H);
    const data = img.data;
    const bImg = bctx.createImageData(W, H);
    const bData = bImg.data;

    const nMacro = makeValueNoise2D(10, 5, 31337);
    const nMed = makeValueNoise2D(28, 14, 54321);
    const nFine = makeValueNoise2D(84, 42, 77773);
    let seed = 135791;
    const rnd = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    for (let y = 0; y < H; y++) {
      const v = y / (H - 1);
      // Slight subtle darkening toward outer north/south margins (building apron drip & wall shade)
      const edgeDamp = Math.exp(-Math.pow(v / 0.14, 2)) * 0.35 + Math.exp(-Math.pow((1 - v) / 0.12, 2)) * 0.25;
      for (let x = 0; x < W; x++) {
        const u = x / (W - 1);
        const macro = nMacro(u, v);
        const med = nMed(u, v);
        const fine = nFine(u, v);
        const fbm = macro * 0.42 + med * 0.36 + fine * 0.22;

        // Subtle compacted/scuffed darker earth in high-traffic center pitch & goal mouths
        const goalW = Math.exp(-(Math.pow((u - 0.10) / 0.08, 2) + Math.pow((v - 0.50) / 0.20, 2)));
        const goalE = Math.exp(-(Math.pow((u - 0.90) / 0.08, 2) + Math.pow((v - 0.50) / 0.20, 2)));
        const gatePath = Math.exp(-(Math.pow((u - 0.66) / 0.11, 2) + Math.pow((v - 0.88) / 0.26, 2)));
        const dampPatch = Math.max(0, 0.52 - (macro * 0.65 + med * 0.35)) * 1.45;
        const scuff = Math.min(1, goalW * 0.55 + goalE * 0.55 + gatePath * 0.48 + edgeDamp * 0.65 + dampPatch * 0.55);

        // Authentic Japanese packed decomposed-granite (masatsudo) clay-soil palette with deeper tactile grit
        const grit = (rnd() - 0.5) * 24;
        const speckRoll = rnd();
        const mineral = speckRoll > 0.968 ? -(16 + rnd() * 18) : speckRoll < 0.03 ? (10 + rnd() * 12) : 0;
        let r = 188 + (fbm - 0.5) * 38 + grit + mineral;
        let g = 158 + (fbm - 0.5) * 32 + grit * 0.92 + mineral * 0.88;
        let bl = 118 + (fbm - 0.5) * 24 + grit * 0.78 + mineral * 0.72;

        // Blend softly toward darker damp/compacted umber-clay patches
        const dr = 128 + (fine - 0.5) * 18 + grit * 0.7;
        const dg = 105 + (fine - 0.5) * 16 + grit * 0.65;
        const db = 78 + (fine - 0.5) * 12 + grit * 0.58;
        const t = scuff * 0.52;
        r = r * (1 - t) + dr * t;
        g = g * (1 - t) + dg * t;
        bl = bl * (1 - t) + db * t;

        // Subtle dry pale sandy drift flecks on high spots
        const dryHigh = Math.max(0, fbm - 0.62) * 1.35;
        r += dryHigh * 24;
        g += dryHigh * 21;
        bl += dryHigh * 17;

        const idx = (y * W + x) * 4;
        data[idx] = Math.max(0, Math.min(255, Math.round(r)));
        data[idx + 1] = Math.max(0, Math.min(255, Math.round(g)));
        data[idx + 2] = Math.max(0, Math.min(255, Math.round(bl)));
        data[idx + 3] = 255;

        const bv = Math.max(0, Math.min(255, Math.round(128 + (med - 0.5) * 78 + (fine - 0.5) * 86 + grit * 2.1 + mineral * 1.6 - scuff * 24)));
        bData[idx] = bv;
        bData[idx + 1] = bv;
        bData[idx + 2] = bv;
        bData[idx + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    bctx.putImageData(bImg, 0, 0);

    // Subtle soft rake/foot-scuff streaks and crisp rounded mineral pebbles
    ctx.lineCap = 'round';
    for (let i = 0; i < 56; i++) {
      const sy = rnd() * H;
      const sx = rnd() * W * 0.85;
      const len = 34 + rnd() * 108;
      const tilt = (rnd() - 0.5) * 8;
      ctx.strokeStyle = i % 2 === 0 ? 'rgba(104, 82, 56, 0.09)' : 'rgba(226, 208, 178, 0.085)';
      ctx.lineWidth = 3 + rnd() * 6;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + len, sy + tilt);
      ctx.stroke();
    }
    for (let i = 0; i < 2600; i++) {
      const px = rnd() * W;
      const py = rnd() * H;
      const pr = 0.6 + rnd() * 1.6;
      const pick = i % 4;
      ctx.fillStyle =
        pick === 0
          ? 'rgba(92, 72, 50, 0.30)'
          : pick === 1
            ? 'rgba(222, 206, 178, 0.28)'
            : pick === 2
              ? 'rgba(140, 118, 88, 0.24)'
              : 'rgba(116, 102, 84, 0.26)';
      ctx.beginPath();
      ctx.arc(px, py, pr, 0, Math.PI * 2);
      ctx.fill();
      bctx.fillStyle = pick === 0 ? 'rgba(72,72,72,0.52)' : 'rgba(232,232,232,0.48)';
      bctx.beginPath();
      bctx.arc(px, py, pr, 0, Math.PI * 2);
      bctx.fill();
    }

    const map = new THREE.CanvasTexture(c);
    map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = THREE.ClampToEdgeWrapping;
    map.wrapT = THREE.ClampToEdgeWrapping;
    map.minFilter = THREE.LinearMipmapLinearFilter;
    map.magFilter = THREE.LinearFilter;
    map.anisotropy = 8;
    map.needsUpdate = true;

    const bumpMap = new THREE.CanvasTexture(b);
    bumpMap.colorSpace = THREE.NoColorSpace;
    bumpMap.wrapS = THREE.ClampToEdgeWrapping;
    bumpMap.wrapT = THREE.ClampToEdgeWrapping;
    bumpMap.minFilter = THREE.LinearMipmapLinearFilter;
    bumpMap.magFilter = THREE.LinearFilter;
    bumpMap.anisotropy = 8;
    bumpMap.needsUpdate = true;

    return { map, bumpMap };
  };

  const makeExteriorClockDialTex = (): THREE.CanvasTexture => {
    const S = 1024;
    const c = document.createElement('canvas');
    c.width = S;
    c.height = S;
    const ctx = c.getContext('2d')!;
    const cx = S * 0.5;
    const cy = S * 0.5;

    // 1. Weathered off-ivory enameled steel dial grain (multi-octave value noise + subtle mineral speckles)
    const img = ctx.createImageData(S, S);
    const data = img.data;
    const nLow = makeValueNoise2D(10, 10, 4409);
    const nMid = makeValueNoise2D(28, 28, 9221);
    const nHigh = makeValueNoise2D(84, 84, 19843);
    let seed = 73311;
    const rnd = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    for (let y = 0; y < S; y++) {
      const v = y / (S - 1);
      const dy = (y - cy) / (S * 0.5);
      for (let x = 0; x < S; x++) {
        const u = x / (S - 1);
        const dx = (x - cx) / (S * 0.5);
        const rad = Math.min(1, Math.hypot(dx, dy));

        const fbm = nLow(u, v) * 0.52 + nMid(u, v) * 0.30 + nHigh(u, v) * 0.18;
        const grit = (rnd() - 0.5) * 6.5;
        const speckRoll = rnd();
        const pit = speckRoll > 0.992 ? -(10 + rnd() * 14) : speckRoll < 0.005 ? 5 : 0;

        // Recessed radial metallic bezel vignette + weathered top-edge dust/overhang shade
        const vignette = Math.pow(rad, 2.0) * 0.19 + Math.pow(Math.max(0, rad - 0.66) / 0.34, 1.7) * 0.22;
        const bottomDust = Math.max(0, dy + 0.10) * Math.pow(rad, 1.35) * 0.11;
        const topShade = Math.max(0, -dy - 0.18) * (0.14 + Math.pow(rad, 1.1) * 0.14);
        const darken = Math.min(0.46, vignette + bottomDust + topShade);

        // Warm off-ivory enameled steel (#dfd9ca center -> gently weathered slate-bronze #a8a298 rim)
        let r = 224 + (fbm - 0.5) * 14 + grit + pit;
        let g = 218 + (fbm - 0.5) * 14 + grit + pit;
        let b = 203 + (fbm - 0.5) * 13 + grit + pit;

        r = r * (1 - darken) + 104 * darken;
        g = g * (1 - darken) + 102 * darken;
        b = b * (1 - darken) + 96 * darken;

        const idx = (y * S + x) * 4;
        data[idx] = Math.max(0, Math.min(255, Math.round(r)));
        data[idx + 1] = Math.max(0, Math.min(255, Math.round(g)));
        data[idx + 2] = Math.max(0, Math.min(255, Math.round(b)));
        data[idx + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);

    // Subtle weathered top-edge dust/grime pooling drifting gently down behind the glass
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, S * 0.495, 0, Math.PI * 2);
    ctx.clip();
    const topDustGrad = ctx.createLinearGradient(0, 0, 0, S * 0.40);
    topDustGrad.addColorStop(0.0, 'rgba(64, 58, 48, 0.28)');
    topDustGrad.addColorStop(0.32, 'rgba(72, 66, 56, 0.12)');
    topDustGrad.addColorStop(0.75, 'rgba(78, 72, 60, 0.04)');
    topDustGrad.addColorStop(1.0, 'rgba(78, 72, 60, 0.0)');
    ctx.fillStyle = topDustGrad;
    ctx.fillRect(0, 0, S, S * 0.40);

    // Weathered vertical rain & patina streaks drifting downward from the upper bezel lip
    for (let i = 0; i < 26; i++) {
      const sx = cx + (rnd() - 0.5) * S * 0.78;
      const sy = cy - Math.sqrt(Math.max(0.04, 0.94 - Math.pow((sx - cx) / (S * 0.5), 2))) * S * 0.46;
      const len = 56 + rnd() * 155;
      const sg = ctx.createLinearGradient(sx, sy, sx, sy + len);
      sg.addColorStop(0.0, `rgba(68, 62, 52, ${0.10 + rnd() * 0.09})`);
      sg.addColorStop(0.45, `rgba(74, 68, 56, ${0.045 + rnd() * 0.04})`);
      sg.addColorStop(1.0, 'rgba(74, 68, 56, 0.0)');
      ctx.strokeStyle = sg;
      ctx.lineWidth = 4 + rnd() * 9;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + (rnd() - 0.5) * 8, sy + len);
      ctx.stroke();
    }
    ctx.restore();

    // Recessed metallic bezel overhang cast shadow (shifted down slightly from upper lip)
    const lipShadow = ctx.createRadialGradient(cx, cy + S * 0.055, S * 0.34, cx, cy, S * 0.50);
    lipShadow.addColorStop(0.0, 'rgba(18, 22, 28, 0.0)');
    lipShadow.addColorStop(0.68, 'rgba(20, 24, 30, 0.09)');
    lipShadow.addColorStop(0.88, 'rgba(16, 20, 26, 0.28)');
    lipShadow.addColorStop(1.0, 'rgba(10, 14, 20, 0.54)');
    ctx.fillStyle = lipShadow;
    ctx.beginPath();
    ctx.arc(cx, cy, S * 0.50, 0, Math.PI * 2);
    ctx.fill();

    // Fine outer enamel perimeter dust & deep recessed metallic shadow ring
    const outerV = ctx.createRadialGradient(cx, cy, S * 0.34, cx, cy, S * 0.50);
    outerV.addColorStop(0.0, 'rgba(16, 20, 26, 0.0)');
    outerV.addColorStop(0.68, 'rgba(24, 26, 30, 0.12)');
    outerV.addColorStop(0.88, 'rgba(18, 21, 26, 0.36)');
    outerV.addColorStop(1.0, 'rgba(10, 13, 18, 0.68)');
    ctx.fillStyle = outerV;
    ctx.beginPath();
    ctx.arc(cx, cy, S * 0.50, 0, Math.PI * 2);
    ctx.fill();

    // Subtle classic concentric chapter tracks (railroad outer rim + delicate inner ring)
    ctx.strokeStyle = '#1b2430';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(cx, cy, 456, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(30, 40, 52, 0.55)';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(cx, cy, 404, 0, Math.PI * 2);
    ctx.stroke();

    // Slightly deeper crisp 60 minute & 12 bold hour tick marks
    for (let i = 0; i < 60; i++) {
      const a = (i / 60) * Math.PI * 2 - Math.PI * 0.5;
      const major = i % 5 === 0;
      const cardinal = i % 15 === 0;
      const cos = Math.cos(a);
      const sin = Math.sin(a);
      const rOuter = 446;
      const rInner = cardinal ? 372 : major ? 384 : 410;
      ctx.strokeStyle = major ? '#101822' : '#2a3542';
      ctx.lineWidth = cardinal ? 22 : major ? 15 : 6;
      ctx.lineCap = 'butt';
      ctx.beginPath();
      ctx.moveTo(cx + cos * rInner, cy + sin * rInner);
      ctx.lineTo(cx + cos * rOuter, cy + sin * rOuter);
      ctx.stroke();
    }

    // Crisp classic Japanese public-school bold numerals at 12, 3, 6, 9 (NO baked-in static hands!)
    ctx.fillStyle = '#111a24';
    ctx.font = 'bold 92px "Helvetica Neue", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('12', cx, cy - 294);
    ctx.fillText('3', cx + 302, cy + 4);
    ctx.fillText('6', cx, cy + 302);
    ctx.fillText('9', cx - 302, cy + 4);

    // Subtle tiny embossed center washer halo ring under the 3D hub
    const hubG = ctx.createRadialGradient(cx, cy, 24, cx, cy, 62);
    hubG.addColorStop(0.0, 'rgba(30, 32, 34, 0.28)');
    hubG.addColorStop(0.65, 'rgba(30, 32, 34, 0.10)');
    hubG.addColorStop(1.0, 'rgba(30, 32, 34, 0.0)');
    ctx.fillStyle = hubG;
    ctx.beginPath();
    ctx.arc(cx, cy, 62, 0, Math.PI * 2);
    ctx.fill();

    // Very light dusty micro-specks across dial for authentic outdoor aging
    for (let i = 0; i < 650; i++) {
      const ang = rnd() * Math.PI * 2;
      const rr = Math.pow(rnd(), 0.55) * 470;
      const px = cx + Math.cos(ang) * rr;
      const py = cy + Math.sin(ang) * rr;
      const pr = 0.6 + rnd() * 1.4;
      ctx.fillStyle = rnd() > 0.35
        ? `rgba(88, 82, 70, ${0.04 + rnd() * 0.09})`
        : `rgba(245, 242, 232, ${0.04 + rnd() * 0.07})`;
      ctx.beginPath();
      ctx.arc(px, py, pr, 0, Math.PI * 2);
      ctx.fill();
    }

    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    t.needsUpdate = true;
    return t;
  };

  const makeRainStreakTex = (): THREE.CanvasTexture => {
    const W = 256;
    const H = 128;
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const ctx = c.getContext('2d')!;
    const img = ctx.createImageData(W, H);
    const data = img.data;
    const nCol = makeValueNoise2D(18, 3, 6101);
    const nFine = makeValueNoise2D(46, 6, 12007);
    let seed = 88211;
    const rnd = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    for (let y = 0; y < H; y++) {
      const v = y / (H - 1);
      // Soft top drip pooling tapering gently downward into clean plaster (zero bottom box edge)
      const topPool = Math.exp(-Math.pow(v / 0.16, 1.6)) * 0.62;
      const verticalFade = Math.pow(Math.max(0, 1 - v), 1.65);
      for (let x = 0; x < W; x++) {
        const u = x / (W - 1);
        const sideFade = Math.sin(Math.min(1, u / 0.06) * Math.PI * 0.5) * Math.sin(Math.min(1, (1 - u) / 0.06) * Math.PI * 0.5);
        // Stronger rain runoff slightly inward from left & right sill edges where water sheets off concrete
        const cornerRunoff =
          Math.exp(-Math.pow((u - 0.11) / 0.09, 2)) * 0.85 +
          Math.exp(-Math.pow((u - 0.89) / 0.09, 2)) * 0.85;
        const streakMask = Math.pow(nCol(u, v * 0.25) * 0.65 + nFine(u, v * 0.35) * 0.35, 1.55);
        const reach = 0.26 + cornerRunoff * 0.62 + nCol(u * 1.1, 0.2) * 0.42;
        const tail = Math.max(0, 1 - v / Math.max(0.18, reach));
        const alphaRaw = (topPool * (0.45 + 0.55 * nFine(u, 0.1)) + tail * streakMask * (0.46 + cornerRunoff * 0.68)) * verticalFade * sideFade;
        const grit = (rnd() - 0.5) * 0.03;
        const alpha = Math.max(0, Math.min(0.42, (alphaRaw + grit) * 0.42));

        const idx = (y * W + x) * 4;
        // Muted warm soot-umber rainwater grime matching #cfc5b4 plaster naturally
        data[idx] = 74;
        data[idx + 1] = 69;
        data[idx + 2] = 60;
        data[idx + 3] = Math.round(alpha * 255);
      }
    }
    ctx.putImageData(img, 0, 0);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = THREE.ClampToEdgeWrapping;
    t.wrapT = THREE.ClampToEdgeWrapping;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.magFilter = THREE.LinearFilter;
    t.anisotropy = 4;
    t.needsUpdate = true;
    return t;
  };

  const makeClassroomDepthTex = (variant: number): THREE.CanvasTexture => {
    const W = 128;
    const H = 256;
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const ctx = c.getContext('2d')!;

    // Smooth vertical warm/cool interior room-depth gradient (eliminates flat two-tone cutout look!)
    const g = ctx.createLinearGradient(0, 0, 0, H);
    if (variant === 0) {
      // Softly warm-lit ceiling bouncing smoothly down into muted cool-slate classroom floor shadow
      g.addColorStop(0.0, '#2a2e30');
      g.addColorStop(0.14, '#6b6559');
      g.addColorStop(0.32, '#5a5b58');
      g.addColorStop(0.56, '#394654');
      g.addColorStop(0.82, '#23303d');
      g.addColorStop(1.0, '#17222c');
    } else if (variant === 1) {
      // Cool unlit daylight classroom fading subtly from pale ceiling air to deep slate rear
      g.addColorStop(0.0, '#232e39');
      g.addColorStop(0.16, '#4c5c6b');
      g.addColorStop(0.38, '#3f5060');
      g.addColorStop(0.64, '#2a3a4a');
      g.addColorStop(1.0, '#16212c');
    } else if (variant === 2) {
      // Slightly deeper cool-shadowed room / hallway depth
      g.addColorStop(0.0, '#1f262d');
      g.addColorStop(0.18, '#3d454d');
      g.addColorStop(0.46, '#2f3942');
      g.addColorStop(0.76, '#202a33');
      g.addColorStop(1.0, '#131a21');
    } else {
      // Soft warm-neutral room bounce transitioning cleanly to cool navy-grey shadows
      g.addColorStop(0.0, '#32312c');
      g.addColorStop(0.16, '#79705f');
      g.addColorStop(0.36, '#625e55');
      g.addColorStop(0.60, '#3c4855');
      g.addColorStop(1.0, '#1c2631');
    }
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    // Subtle soft horizontal ceiling soffit fluorescent bounce streak (very low contrast)
    const bulb = ctx.createRadialGradient(W * (0.45 + (variant % 2) * 0.14), H * 0.18, 4, W * 0.5, H * 0.22, W * 0.72);
    bulb.addColorStop(0.0, variant === 0 || variant === 3 ? 'rgba(232, 214, 178, 0.24)' : 'rgba(182, 204, 224, 0.16)');
    bulb.addColorStop(1.0, 'rgba(0, 0, 0, 0.0)');
    ctx.fillStyle = bulb;
    ctx.fillRect(0, 0, W, H);

    // Soft vague far-wall/chalkboard & lower desk-band depth hints behind glazing
    const deskBand = ctx.createLinearGradient(0, H * 0.66, 0, H * 0.96);
    deskBand.addColorStop(0.0, 'rgba(18, 26, 34, 0.0)');
    deskBand.addColorStop(0.35, 'rgba(22, 28, 34, 0.22)');
    deskBand.addColorStop(1.0, 'rgba(12, 16, 22, 0.42)');
    ctx.fillStyle = deskBand;
    ctx.fillRect(0, H * 0.66, W, H * 0.34);

    // Soft ambient occlusion vignette along left & right window jambs
    const hAO = ctx.createLinearGradient(0, 0, W, 0);
    hAO.addColorStop(0.0, 'rgba(10, 14, 18, 0.42)');
    hAO.addColorStop(0.18, 'rgba(10, 14, 18, 0.0)');
    hAO.addColorStop(0.82, 'rgba(10, 14, 18, 0.0)');
    hAO.addColorStop(1.0, 'rgba(10, 14, 18, 0.42)');
    ctx.fillStyle = hAO;
    ctx.fillRect(0, 0, W, H);

    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = THREE.ClampToEdgeWrapping;
    t.wrapT = THREE.ClampToEdgeWrapping;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.magFilter = THREE.LinearFilter;
    t.needsUpdate = true;
    return t;
  };

  const makeClockRecessAOTex = (): THREE.CanvasTexture => {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d')!;
    const g = ctx.createRadialGradient(128, 128, 76, 128, 128, 128);
    g.addColorStop(0.0, 'rgba(20, 24, 30, 0.0)');
    g.addColorStop(0.55, 'rgba(20, 24, 30, 0.06)');
    g.addColorStop(0.82, 'rgba(18, 22, 28, 0.28)');
    g.addColorStop(1.0, 'rgba(12, 16, 22, 0.58)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 256);
    const t = new THREE.CanvasTexture(c);
    t.needsUpdate = true;
    return t;
  };

  const makeClockGlassSheenTex = (): THREE.CanvasTexture => {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d')!;
    // Very subtle curved Fresnel sky reflection arc on upper-left quadrant + crisp inner rim highlight
    const sheen = ctx.createLinearGradient(28, 18, 210, 215);
    sheen.addColorStop(0.0, 'rgba(235, 244, 255, 0.18)');
    sheen.addColorStop(0.28, 'rgba(220, 234, 248, 0.07)');
    sheen.addColorStop(0.48, 'rgba(220, 234, 248, 0.0)');
    sheen.addColorStop(1.0, 'rgba(220, 234, 248, 0.0)');
    ctx.fillStyle = sheen;
    ctx.beginPath();
    ctx.arc(128, 128, 124, 0, Math.PI * 2);
    ctx.fill();

    // Subtle crisp diagonal specular sweep mimicking slightly domed protective glass
    ctx.save();
    ctx.beginPath();
    ctx.arc(128, 128, 122, 0, Math.PI * 2);
    ctx.clip();
    const band = ctx.createLinearGradient(40, 20, 145, 130);
    band.addColorStop(0.0, 'rgba(255, 255, 255, 0.0)');
    band.addColorStop(0.46, 'rgba(244, 248, 255, 0.08)');
    band.addColorStop(0.56, 'rgba(255, 255, 255, 0.0)');
    ctx.fillStyle = band;
    ctx.fillRect(0, 0, 256, 256);
    ctx.restore();

    // Thin glossy curved glass rim highlight ring (subtle, NO milky blowout)
    ctx.strokeStyle = 'rgba(238, 246, 255, 0.24)';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(128, 128, 123.5, Math.PI * 0.92, Math.PI * 1.78);
    ctx.stroke();

    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.needsUpdate = true;
    return t;
  };

  const makeWindowFadeTex = (): THREE.CanvasTexture => {
    // Soft vertical gradient blending lowered blinds & upper ceiling shade seamlessly into deep interior
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 128;
    const ctx = c.getContext('2d')!;
    const g = ctx.createLinearGradient(0, 0, 0, 128);
    g.addColorStop(0.0, 'rgba(136, 131, 120, 0.84)');
    g.addColorStop(0.55, 'rgba(116, 113, 105, 0.66)');
    g.addColorStop(0.84, 'rgba(78, 82, 86, 0.26)');
    g.addColorStop(1.0, 'rgba(38, 48, 60, 0.0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 128);
    // Faint horizontal venetian slat texture lines
    for (let y = 5; y < 108; y += 9) {
      ctx.fillStyle = `rgba(56, 58, 56, ${0.15 * (1 - y / 128)})`;
      ctx.fillRect(0, y, 64, 2);
      ctx.fillStyle = `rgba(218, 212, 198, ${0.08 * (1 - y / 128)})`;
      ctx.fillRect(0, y + 2, 64, 1);
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = THREE.ClampToEdgeWrapping;
    t.wrapT = THREE.ClampToEdgeWrapping;
    t.needsUpdate = true;
    return t;
  };

  const crosswalkWearTex = makeCrosswalkWearTex();
  const tireTrackTex = makeSoftStripTex(32, 33, 35, 0.34, 913);
  const curbDustTex = makeSoftStripTex(118, 108, 92, 0.34, 2711);
  const schoolyardSoil = makeSchoolyardSoilTextures();
  const extClockDialTex = makeExteriorClockDialTex();
  const rainStreakTex = makeRainStreakTex();
  const classroomDepthTextures = [0, 1, 2, 3].map((v) => makeClassroomDepthTex(v));
  const clockRecessAOTex = makeClockRecessAOTex();
  const clockGlassSheenTex = makeClockGlassSheenTex();
  const windowFadeTex = makeWindowFadeTex();

  const crosswalkPaintMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    map: crosswalkWearTex,
    roughness: 0.92,
    metalness: 0.0,
    envMapIntensity: 0.08,
  });
  const tireTrackMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    map: tireTrackTex,
    transparent: true,
    opacity: 0.76,
    roughness: 0.98,
    metalness: 0.0,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const curbDustMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    map: curbDustTex,
    transparent: true,
    opacity: 0.84,
    roughness: 0.98,
    metalness: 0.0,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const doorSteelFrameMat = new THREE.MeshStandardMaterial({
    color: '#243a4f',
    roughness: 0.42,
    metalness: 0.54,
  });
  const doorKickSteelMat = new THREE.MeshStandardMaterial({
    color: '#b8c2cc',
    roughness: 0.28,
    metalness: 0.82,
  });
  const porticoSoffitMat = new THREE.MeshStandardMaterial({
    color: '#7f7a72',
    roughness: 0.92,
    metalness: 0.02,
  });
  const clockBezelMat = new THREE.MeshStandardMaterial({
    color: '#2a323b',
    roughness: 0.42,
    metalness: 0.62,
    envMapIntensity: 0.52,
  });
  const clockInnerTrimMat = new THREE.MeshStandardMaterial({
    color: '#46505b',
    roughness: 0.48,
    metalness: 0.56,
    envMapIntensity: 0.48,
  });
  const clockShadowRingMat = new THREE.MeshStandardMaterial({
    color: '#1b222a',
    roughness: 0.92,
    metalness: 0.04,
  });
  const clockRecessAOMat = new THREE.MeshBasicMaterial({
    map: clockRecessAOTex,
    transparent: true,
    depthWrite: false,
  });
  const lobbyCeilingGlowMat = new THREE.MeshStandardMaterial({
    color: '#dcd2ba',
    emissive: '#ebd8a6',
    emissiveIntensity: 0.16,
    roughness: 0.86,
  });
  const contactShadowMat = new THREE.MeshBasicMaterial({
    color: '#1f2326',
    transparent: true,
    opacity: 0.24,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const scuffMat = new THREE.MeshStandardMaterial({
    color: '#4f514f',
    transparent: true,
    opacity: 0.14,
    roughness: 0.98,
    metalness: 0.0,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const soilMulchMat = new THREE.MeshStandardMaterial({
    color: '#4e4135',
    roughness: 0.98,
    metalness: 0.0,
    envMapIntensity: 0.08,
  });
  const lawnMat = mats.grassGround('#639a48');
  const lawnDarkMat = mats.grassGround('#4f823a');
  const shrubOliveMat = mats.botanicalFoliage('bush', 'mid').clone();
  shrubOliveMat.color.set('#ced4b4');
  const shrubSageMat = mats.botanicalFoliage('bush', 'dark').clone();
  shrubSageMat.color.set('#b8ccb2');
  const shrubSunMat = mats.botanicalFoliage('bush', 'sun').clone();
  shrubSunMat.color.set('#dce0be');
  const fieldDirtMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    map: schoolyardSoil.map,
    bumpMap: schoolyardSoil.bumpMap,
    bumpScale: 0.105,
    roughness: 0.97,
    metalness: 0.0,
    envMapIntensity: 0.11,
  });
  const chalkLineMat = mats.toon('#f8f6ee', 'schoolPitchLinesRef');
  const poolDeckMat = mats.detailedConcrete('#d4d0c7', 3);
  const poolHouseDoorMat = mats.toon('#4b6884', 'schoolPoolDoorRef');
  const trunkMat = mats.treeBark('broadleaf');
  const cherryTrunkMat = mats.treeBark('cherry');
  const foliageLightMat = mats.botanicalFoliage('zelkova', 'sun');
  const foliageMidMat = mats.botanicalFoliage('zelkova', 'mid');
  const foliageSakuraMat = mats.botanicalFoliage('sakura', 'mid');
  const foliageMapleMat = mats.botanicalFoliage('maple', 'sun');
  const woodMat = mats.woodSlats('#9a7552');

  // Realistic exterior glazing: Schlick Fresnel sky-horizon reflections with balanced interior depth blend
  const extGlassMat = applyArchitecturalGlassFresnel(
    new THREE.MeshPhysicalMaterial({
      color: '#3d6282',
      transparent: true,
      opacity: 0.54,
      roughness: 0.03,
      metalness: 0.24,
      clearcoat: 1.0,
      clearcoatRoughness: 0.02,
      reflectivity: 1.0,
      envMapIntensity: 1.55,
      depthWrite: false,
    })
  );
  const stairWindowGlassMat = applyArchitecturalGlassFresnel(
    new THREE.MeshPhysicalMaterial({
      color: '#355673',
      transparent: true,
      opacity: 0.58,
      roughness: 0.03,
      metalness: 0.22,
      clearcoat: 1.0,
      clearcoatRoughness: 0.02,
      reflectivity: 1.0,
      envMapIntensity: 1.55,
      depthWrite: false,
    })
  );
  const classroomDepthMats = classroomDepthTextures.map(
    (map, idx) =>
      new THREE.MeshStandardMaterial({
        color: '#ffffff',
        map,
        emissive: idx === 0 || idx === 3 ? '#9a8b6a' : '#2a3846',
        emissiveIntensity: idx === 0 || idx === 3 ? 0.045 : 0.012,
        roughness: 0.92,
        metalness: 0.02,
        envMapIntensity: 0.14,
      })
  );
  const rainStreakMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    map: rainStreakTex,
    transparent: true,
    opacity: 0.78,
    roughness: 0.96,
    metalness: 0.0,
    envMapIntensity: 0.06,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const rainStreakSoftMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    map: rainStreakTex,
    transparent: true,
    opacity: 0.48,
    roughness: 0.96,
    metalness: 0.0,
    envMapIntensity: 0.06,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const downspoutMat = new THREE.MeshStandardMaterial({
    color: '#6b7278',
    roughness: 0.46,
    metalness: 0.54,
    envMapIntensity: 0.48,
  });
  const downspoutStrapMat = new THREE.MeshStandardMaterial({
    color: '#434a50',
    roughness: 0.50,
    metalness: 0.62,
    envMapIntensity: 0.42,
  });
  const paHornMat = new THREE.MeshStandardMaterial({
    color: '#c9cbc6',
    roughness: 0.56,
    metalness: 0.18,
    envMapIntensity: 0.32,
  });
  const paHornInnerMat = new THREE.MeshStandardMaterial({
    color: '#252a30',
    roughness: 0.90,
    metalness: 0.10,
    envMapIntensity: 0.12,
  });
  const utilityBoxMat = new THREE.MeshStandardMaterial({
    color: '#7a8289',
    roughness: 0.48,
    metalness: 0.44,
    envMapIntensity: 0.38,
  });
  const utilityBoxDoorMat = new THREE.MeshStandardMaterial({
    color: '#889098',
    roughness: 0.44,
    metalness: 0.46,
    envMapIntensity: 0.42,
  });
  const fireAlarmRedMat = new THREE.MeshStandardMaterial({
    color: '#9b3530',
    roughness: 0.44,
    metalness: 0.16,
    envMapIntensity: 0.30,
  });
  const clockHardwareMat = new THREE.MeshStandardMaterial({
    color: '#525b64',
    roughness: 0.36,
    metalness: 0.78,
    envMapIntensity: 0.65,
  });
  const clockWasherMat = new THREE.MeshStandardMaterial({
    color: '#bca882',
    roughness: 0.28,
    metalness: 0.80,
    envMapIntensity: 0.80,
  });
  const extInteriorDarkMat = new THREE.MeshStandardMaterial({
    color: '#22303e',
    roughness: 0.94,
    metalness: 0.01,
    envMapIntensity: 0.10,
  });
  const extInteriorCoolMat = new THREE.MeshStandardMaterial({
    color: '#263748',
    roughness: 0.94,
    metalness: 0.01,
    envMapIntensity: 0.10,
  });
  const extInteriorDimMat = new THREE.MeshStandardMaterial({
    color: '#2d2e2b',
    roughness: 0.94,
    metalness: 0.01,
    envMapIntensity: 0.09,
  });
  const extInteriorWarmMat = new THREE.MeshStandardMaterial({
    color: '#56544e',
    emissive: '#9b8c6e',
    emissiveIntensity: 0.025,
    roughness: 0.94,
    metalness: 0.01,
    envMapIntensity: 0.10,
  });
  const extInteriorWarmSoftMat = new THREE.MeshStandardMaterial({
    color: '#5f5b52',
    emissive: '#a89674',
    emissiveIntensity: 0.035,
    roughness: 0.94,
    metalness: 0.01,
    envMapIntensity: 0.10,
  });
  const extInteriorUnlitMat = new THREE.MeshStandardMaterial({
    color: '#46525e',
    roughness: 0.94,
    metalness: 0.01,
    envMapIntensity: 0.09,
  });
  const extCurtainMat = new THREE.MeshStandardMaterial({
    color: '#7a7a76',
    roughness: 0.94,
    metalness: 0.0,
    envMapIntensity: 0.10,
  });
  const extBlindFadeMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    map: windowFadeTex,
    transparent: true,
    opacity: 0.74,
    roughness: 0.92,
    metalness: 0.0,
    envMapIntensity: 0.08,
    depthWrite: false,
  });
  const extAlumFrameMat = new THREE.MeshStandardMaterial({
    color: '#98a6b4',
    roughness: 0.36,
    metalness: 0.52,
    envMapIntensity: 0.55,
  });
  const extChromeMat = new THREE.MeshStandardMaterial({
    color: '#e2e8f0',
    roughness: 0.18,
    metalness: 0.85,
  });

  // Helper to build a TRUE RECESSED 3D ARCHITECTURAL WINDOW BAY on the school exterior facade
  const windowFadeGeos: THREE.PlaneGeometry[] = [];
  const rainStreakGeos: THREE.PlaneGeometry[] = [];
  const windowDepthGeos: THREE.PlaneGeometry[] = [];
  const addExteriorWindowBay = (
    cx: number,
    cy: number,
    cz: number,
    w: number,
    h: number,
    facingDir: 1 | -1,
    opts?: {
      panes?: number;
      curtains?: boolean;
      curtainLeftW?: number;
      curtainRightW?: number;
      sill?: boolean;
      lintel?: boolean;
      blinds?: boolean;
      blindDrop?: number;
      glassMat?: THREE.Material;
      interiorDarkMat?: THREE.Material;
      interiorWarmMat?: THREE.Material;
      depthVariant?: number;
      rainStreakH?: number;
    }
  ) => {
    const dir = facingDir;
    const panes = opts?.panes ?? 3;
    const frameDepth = 0.16;
    const frameCenterZ = cz + dir * 0.05;
    // 1. Deep recessed classroom interior casing + smooth vertical warm/cool room-depth backdrop (zero flat two-tone seam!)
    batch.addBox(w - 0.08, h - 0.08, 0.025, opts?.interiorDarkMat ?? extInteriorDarkMat, cx, cy, cz + dir * 0.012);
    const dIdx = Math.abs(opts?.depthVariant ?? Math.round(cx * 3 + cy * 5)) % classroomDepthMats.length;
    const dGeo = new THREE.PlaneGeometry(w - 0.10, h - 0.10);
    windowDepthGeos.push(dGeo);
    const depthMesh = new THREE.Mesh(dGeo, classroomDepthMats[dIdx]);
    depthMesh.position.set(cx, cy, cz + dir * 0.029);
    if (dir < 0) depthMesh.rotation.y = Math.PI;
    depthMesh.renderOrder = 0;
    depthMesh.userData.__skipAnimeOutline = true;
    group.add(depthMesh);
    if (opts?.blindDrop && opts.blindDrop > 0.02) {
      const clampedDrop = Math.min(0.68, Math.max(0.08, opts.blindDrop));
      const blindH = (h - 0.12) * Math.min(0.76, clampedDrop + 0.10);
      const blindY = cy + (h - 0.12) * 0.5 - blindH * 0.5;
      const bGeo = new THREE.PlaneGeometry(w - 0.14, blindH);
      windowFadeGeos.push(bGeo);
      const blindMesh = new THREE.Mesh(bGeo, extBlindFadeMat);
      blindMesh.position.set(cx, blindY, cz + dir * 0.046);
      if (dir < 0) blindMesh.rotation.y = Math.PI;
      blindMesh.renderOrder = 1;
      blindMesh.userData.__skipAnimeOutline = true;
      group.add(blindMesh);
    } else if (opts?.blinds) {
      const bGeo = new THREE.PlaneGeometry(w - 0.14, h * 0.34);
      windowFadeGeos.push(bGeo);
      const blindMesh = new THREE.Mesh(bGeo, extBlindFadeMat);
      blindMesh.position.set(cx, cy + h * 0.30, cz + dir * 0.044);
      if (dir < 0) blindMesh.rotation.y = Math.PI;
      blindMesh.renderOrder = 1;
      blindMesh.userData.__skipAnimeOutline = true;
      group.add(blindMesh);
    }
    if (opts?.curtains !== false) {
      const clW = opts?.curtainLeftW ?? w * 0.14;
      const crW = opts?.curtainRightW ?? w * 0.14;
      if (clW > 0.02) {
        batch.addBox(clW, h - 0.14, 0.03, extCurtainMat, cx - w * 0.5 + 0.04 + clW * 0.5, cy, cz + dir * 0.04);
      }
      if (crW > 0.02) {
        batch.addBox(crW, h - 0.14, 0.03, extCurtainMat, cx + w * 0.5 - 0.04 - crW * 0.5, cy, cz + dir * 0.04);
      }
    }
    // 2. Deep 3D anodized aluminum perimeter casing + upper horizontal transom + vertical sliding mullions
    batch.addBox(w + 0.08, 0.075, frameDepth, extAlumFrameMat, cx, cy + h * 0.5, frameCenterZ);
    batch.addBox(w + 0.08, 0.075, frameDepth, extAlumFrameMat, cx, cy - h * 0.5, frameCenterZ);
    batch.addBox(0.075, h + 0.08, frameDepth, extAlumFrameMat, cx - w * 0.5, cy, frameCenterZ);
    batch.addBox(0.075, h + 0.08, frameDepth, extAlumFrameMat, cx + w * 0.5, cy, frameCenterZ);
    // Horizontal transom sash rail
    batch.addBox(w - 0.04, 0.055, 0.07, extAlumFrameMat, cx, cy + h * 0.2, cz + dir * 0.085);
    // Vertical sliding mullions
    for (let p = 1; p < panes; p++) {
      const mx = cx - w * 0.5 + (p / panes) * w;
      batch.addBox(0.048, h - 0.06, 0.065, extAlumFrameMat, mx, cy, cz + dir * 0.085);
    }
    // 3. Projecting concrete window sill, under-sill shadow drip bar, vertical rain-streak grime & upper drip lintel
    if (opts?.sill !== false) {
      batch.addBox(w + 0.2, 0.12, 0.24, wallTrimMat, cx, cy - h * 0.5 - 0.06, cz + dir * 0.09);
      batch.addBox(w + 0.14, 0.042, 0.10, sillDripMat, cx, cy - h * 0.5 - 0.14, cz + dir * 0.048);
      const streakH = opts?.rainStreakH ?? (0.56 + (Math.abs(Math.sin(cx * 1.7 + cy * 0.9)) * 0.16));
      const rsGeo = new THREE.PlaneGeometry(w + 0.16, streakH);
      rainStreakGeos.push(rsGeo);
      const rsMesh = new THREE.Mesh(rsGeo, rainStreakMat);
      rsMesh.position.set(cx, cy - h * 0.5 - 0.155 - streakH * 0.5, cz + dir * 0.016);
      if (Math.sin(cx * 3.1 + cy * 1.7) > 0) rsMesh.scale.x = -1;
      if (dir < 0) rsMesh.rotation.y = Math.PI;
      rsMesh.renderOrder = 1;
      rsMesh.userData.__skipAnimeOutline = true;
      group.add(rsMesh);
    }
    if (opts?.lintel) {
      batch.addBox(w + 0.2, 0.11, 0.22, wallTrimMat, cx, cy + h * 0.5 + 0.06, cz + dir * 0.08);
    }
    // 4. Crisp sky-reflective physical glass pane sitting inside the aluminum reveal
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.08, h - 0.08), opts?.glassMat ?? extGlassMat);
    glass.position.set(cx, cy, cz + dir * 0.082);
    if (dir < 0) glass.rotation.y = Math.PI;
    glass.renderOrder = 2;
    glass.userData.__skipAnimeOutline = true;
    group.add(glass);
  };

  const poolWaterMat = tex.poolWater
    ? new THREE.MeshPhysicalMaterial({
        map: tex.poolWater,
        roughness: 0.06,
        metalness: 0.04,
        clearcoat: 1.0,
        clearcoatRoughness: 0.04,
        envMapIntensity: 1.4,
      })
    : mats.toon('#1aa8e8', 'schoolPoolWaterFallback');

  const cw = sch.compoundW; // 44 m (x: -22 .. +22)
  const cd = sch.compoundD; // 29 m (z: -14.5 .. +14.5)
  const gateLocalX = sch.gateX - sch.x; // ~ +2.5 (near center-south)
  const gateLocalZ = cd * 0.5; // +14.5

  // =========================================================================
  // 1. CAMPUS GROUND: LUSH GREEN LAWN BASE + FRONT SPORTS GROUND + CLEAN NON-OVERLAPPING THRESHOLDS
  // =========================================================================
  batch.addBox(cw, 0.06, cd, lawnMat, 0, 0.03, 0);

  // Narrow concrete gate threshold strictly at the south gate opening (Z: 13.78..14.62) — ZERO overlap with dirt field!
  batch.addBox(5.2, 0.056, 0.84, poolDeckMat, gateLocalX, 0.064, gateLocalZ - 0.3);
  // Wide paved concrete apron across front of main school building (Z: -3.90..-0.70) — meets dirt field flush (ZERO trench seam or overlap!)
  batch.addBox(36.0, 0.06, 3.20, poolDeckMat, 0, 0.065, -2.30);

  // Main Sandy Dirt Sports Ground extending cleanly to the gate threshold (Z: -0.7..+13.75, top Y = 0.095 — ZERO z-fighting!)
  const fieldCX = -2.2;
  const fieldCZ = 6.52;
  const fieldW = 28.4;
  const fieldD = 14.44;
  batch.addBox(fieldW, 0.052, fieldD, fieldDirtMat, fieldCX, 0.069, fieldCZ);

  // Crisp White Soccer Pitch Markings (outer rectangle, center line, center circle, penalty boxes)
  const pW = 24.4;
  const pD = 11.4;
  const py = 0.098;
  // Touchlines & goal lines
  batch.addBox(pW, 0.014, 0.12, chalkLineMat, fieldCX, py, fieldCZ - pD * 0.5);
  batch.addBox(pW, 0.014, 0.12, chalkLineMat, fieldCX, py, fieldCZ + pD * 0.5);
  batch.addBox(0.12, 0.014, pD, chalkLineMat, fieldCX - pW * 0.5, py, fieldCZ);
  batch.addBox(0.12, 0.014, pD, chalkLineMat, fieldCX + pW * 0.5, py, fieldCZ);
  // Halfway line
  batch.addBox(0.12, 0.014, pD, chalkLineMat, fieldCX, py, fieldCZ);
  // Center kickoff circle (16-segment ring)
  const circleR = 2.15;
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const segLen = (2 * Math.PI * circleR) / 16 + 0.06;
    batch.addBox(
      segLen,
      0.014,
      0.11,
      chalkLineMat,
      fieldCX + Math.cos(a) * circleR,
      py,
      fieldCZ + Math.sin(a) * circleR,
      0,
      -a + Math.PI * 0.5,
      0
    );
  }
  batch.addCylinder(0.16, 0.16, 0.016, 8, chalkLineMat, fieldCX, py, fieldCZ);
  // West & East Penalty Areas + Goal Boxes
  for (const side of [-1, 1]) {
    const gx = fieldCX + side * (pW * 0.5);
    const penW = 3.8;
    const penD = 6.2;
    const penMidX = gx - side * (penW * 0.5);
    batch.addBox(penW, 0.014, 0.11, chalkLineMat, penMidX, py, fieldCZ - penD * 0.5);
    batch.addBox(penW, 0.014, 0.11, chalkLineMat, penMidX, py, fieldCZ + penD * 0.5);
    batch.addBox(0.11, 0.014, penD, chalkLineMat, gx - side * penW, py, fieldCZ);
    // Goal box
    const gbW = 1.6;
    const gbD = 3.4;
    const gbMidX = gx - side * (gbW * 0.5);
    batch.addBox(gbW, 0.014, 0.1, chalkLineMat, gbMidX, py, fieldCZ - gbD * 0.5);
    batch.addBox(gbW, 0.014, 0.1, chalkLineMat, gbMidX, py, fieldCZ + gbD * 0.5);
    batch.addBox(0.1, 0.014, gbD, chalkLineMat, gx - side * gbW, py, fieldCZ);

    // Sculpted White Tubular Soccer Goalpost (matching Sports Ground reference!)
    const goalX = gx + side * 0.25;
    const goalH = 1.95;
    const goalHalfW = 1.55;
    const goalD = 0.95;
    // Front posts & crossbar
    batch.addCylinder(0.055, 0.055, goalH, 8, frameWhiteMat, goalX, goalH * 0.5 + 0.08, fieldCZ - goalHalfW);
    batch.addCylinder(0.055, 0.055, goalH, 8, frameWhiteMat, goalX, goalH * 0.5 + 0.08, fieldCZ + goalHalfW);
    batch.addCylinder(0.055, 0.055, goalHalfW * 2 + 0.1, 8, frameWhiteMat, goalX, goalH + 0.08, fieldCZ, Math.PI * 0.5, 0, 0);
    // Angled rear net stanchions & ground rail
    batch.addCylinder(0.04, 0.04, goalH * 1.08, 6, frameWhiteMat, goalX + side * (goalD * 0.5), goalH * 0.5 + 0.08, fieldCZ - goalHalfW, 0, 0, -side * 0.42);
    batch.addCylinder(0.04, 0.04, goalH * 1.08, 6, frameWhiteMat, goalX + side * (goalD * 0.5), goalH * 0.5 + 0.08, fieldCZ + goalHalfW, 0, 0, -side * 0.42);
    batch.addCylinder(0.04, 0.04, goalHalfW * 2, 6, frameWhiteMat, goalX + side * goalD, 0.14, fieldCZ, Math.PI * 0.5, 0, 0);
  }

  // =========================================================================
  // 2. OUTDOOR SWIMMING POOL + RECESSED TILED BASIN + ANIMATED WATER + SOLID FENCE
  // =========================================================================
  const poolCX = 16.8;
  const poolCZ = 5.4;
  const poolW = 4.6;
  const poolL = 8.8;
  const deckTopY = 0.28;
  const basinFloorY = 0.02;
  const deckMinX = poolCX - 3.55;
  const deckMaxX = poolCX + 3.55;
  const deckMinZ = poolCZ - poolL * 0.5 - 3.3;
  const deckMaxZ = poolCZ + poolL * 0.5 + 1.45;
  const poolMinX = poolCX - poolW * 0.5;
  const poolMaxX = poolCX + poolW * 0.5;
  const poolMinZ = poolCZ - poolL * 0.5;
  const poolMaxZ = poolCZ + poolL * 0.5;

  // 4-piece elevated pale tiled pool deck framing a genuine recessed water basin (zero deck clipping!)
  const northDeckD = poolMinZ - deckMinZ;
  const southDeckD = deckMaxZ - poolMaxZ;
  const sideDeckW = poolMinX - deckMinX;
  batch.addBox(deckMaxX - deckMinX, deckTopY, northDeckD, poolDeckMat, poolCX, deckTopY * 0.5, deckMinZ + northDeckD * 0.5);
  batch.addBox(deckMaxX - deckMinX, deckTopY, southDeckD, poolDeckMat, poolCX, deckTopY * 0.5, poolMaxZ + southDeckD * 0.5);
  batch.addBox(sideDeckW, deckTopY, poolL, poolDeckMat, deckMinX + sideDeckW * 0.5, deckTopY * 0.5, poolCZ);
  batch.addBox(sideDeckW, deckTopY, poolL, poolDeckMat, poolMaxX + sideDeckW * 0.5, deckTopY * 0.5, poolCZ);

  // Recessed blue ceramic inner pool basin walls + tiled lane-marked pool floor beneath the water!
  const basinWallMat = mats.toon('#2b96c8', 'schoolPoolBasinWall');
  const basinWallH = deckTopY - basinFloorY;
  batch.addBox(poolW + 0.08, basinWallH, 0.08, basinWallMat, poolCX, basinFloorY + basinWallH * 0.5, poolMinZ - 0.02);
  batch.addBox(poolW + 0.08, basinWallH, 0.08, basinWallMat, poolCX, basinFloorY + basinWallH * 0.5, poolMaxZ + 0.02);
  batch.addBox(0.08, basinWallH, poolL + 0.08, basinWallMat, poolMinX - 0.02, basinFloorY + basinWallH * 0.5, poolCZ);
  batch.addBox(0.08, basinWallH, poolL + 0.08, basinWallMat, poolMaxX + 0.02, basinFloorY + basinWallH * 0.5, poolCZ);

  const poolFloorMesh = new THREE.Mesh(new THREE.PlaneGeometry(poolW, poolL), poolWaterMat);
  poolFloorMesh.rotation.x = -Math.PI * 0.5;
  poolFloorMesh.position.set(poolCX, basinFloorY + 0.015, poolCZ);
  poolFloorMesh.receiveShadow = true;
  group.add(poolFloorMesh);

  // Crisp white anti-slip coping rim + blue overflow gutter around water basin
  batch.addBox(poolW + 0.46, 0.08, 0.24, frameWhiteMat, poolCX, deckTopY + 0.04, poolMinZ - 0.12);
  batch.addBox(poolW + 0.46, 0.08, 0.24, frameWhiteMat, poolCX, deckTopY + 0.04, poolMaxZ + 0.12);
  batch.addBox(0.24, 0.08, poolL + 0.46, frameWhiteMat, poolMinX - 0.12, deckTopY + 0.04, poolCZ);
  batch.addBox(0.24, 0.08, poolL + 0.46, frameWhiteMat, poolMaxX + 0.12, deckTopY + 0.04, poolCZ);

  // Animated crystal-clear swimming pool water surface with real-time wave ripples & dancing caustics
  const poolSurfaceMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(poolW, poolL, 20, 36),
    mats.poolWater()
  );
  poolSurfaceMesh.rotation.x = -Math.PI * 0.5;
  poolSurfaceMesh.position.set(poolCX, deckTopY - 0.045, poolCZ);
  poolSurfaceMesh.renderOrder = 1;
  group.add(poolSurfaceMesh);

  // Floating colorful swimming lane divider ropes (white/red/blue buoys across pool length)
  const buoyWhiteMat = mats.toon('#f5f7fa', 'poolBuoyW');
  const buoyRedMat = mats.toon('#e04b4b', 'poolBuoyR');
  const buoyBlueMat = mats.toon('#2d7ec8', 'poolBuoyB');
  for (const laneX of [poolCX - 1.15, poolCX, poolCX + 1.15]) {
    batch.addCylinder(0.012, 0.012, poolL - 0.16, 5, buoyWhiteMat, laneX, deckTopY - 0.03, poolCZ, Math.PI * 0.5, 0, 0);
    for (let bi = 0; bi < 16; bi++) {
      const bz = poolMinZ + 0.35 + (bi / 15) * (poolL - 0.7);
      const bMat = bi < 3 || bi > 12 ? buoyRedMat : bi % 2 === 0 ? buoyWhiteMat : buoyBlueMat;
      batch.addCylinder(0.045, 0.045, 0.16, 6, bMat, laneX, deckTopY - 0.03, bz, Math.PI * 0.5, 0, 0);
    }
  }

  // Starting blocks along north pool coping
  for (const bx of [poolCX - 1.72, poolCX - 0.58, poolCX + 0.58, poolCX + 1.72]) {
    batch.addBox(0.42, 0.24, 0.42, wallTrimMat, bx, deckTopY + 0.14, poolMinZ - 0.32, 0, 0, 0, true);
    batch.addBox(0.46, 0.06, 0.46, doorBlueMat, bx, deckTopY + 0.27, poolMinZ - 0.3, 0.12, 0, 0);
  }

  // Stainless steel curved entry handrails / ladders with rungs on south pool edge
  for (const lx of [poolCX - 1.25, poolCX + 1.25]) {
    const lz = poolMaxZ - 0.05;
    batch.addCylinder(0.032, 0.032, 1.02, 6, extChromeMat, lx - 0.24, deckTopY + 0.32, lz);
    batch.addCylinder(0.032, 0.032, 1.02, 6, extChromeMat, lx + 0.24, deckTopY + 0.32, lz);
    batch.addBox(0.52, 0.045, 0.045, extChromeMat, lx, deckTopY + 0.82, lz);
    batch.addBox(0.46, 0.035, 0.06, extChromeMat, lx, deckTopY + 0.06, lz);
    batch.addBox(0.46, 0.035, 0.06, extChromeMat, lx, deckTopY - 0.14, lz);
  }

  // Cream Plaster Pool Changing / Pump House right behind north end of pool
  const phX = poolCX;
  const phZ = poolCZ - poolL * 0.5 - 2.05;
  batch.addBox(5.4, 2.55, 2.6, wallCreamMat, phX, 1.38, phZ, 0, 0, 0, true);
  batch.addBox(5.75, 0.22, 2.95, roofSlabMat, phX, 2.72, phZ, 0, 0, 0, true);
  // Twin blue-grey locker room doors + transom window
  batch.addBox(0.95, 1.95, 0.08, poolHouseDoorMat, phX - 1.0, 1.08, phZ + 1.32);
  batch.addBox(0.95, 1.95, 0.08, poolHouseDoorMat, phX + 1.0, 1.08, phZ + 1.32);
  addExteriorWindowBay(phX, 1.9, phZ + 1.3, 1.2, 0.46, 1, { panes: 2, curtains: false, sill: false });
  localColliders.push({
    minX: phX - 2.75,
    maxX: phX + 2.75,
    minY: 0,
    maxY: 2.9,
    minZ: phZ - 1.4,
    maxZ: phZ + 1.4,
  });

  // Detailed Galvanized Chain-Link Safety Fence + Concrete Base Curb + SOLID COLLIDERS around ALL 4 pool sides!
  const pfMinX = poolCX - 3.55;
  const pfMaxX = poolCX + 3.55;
  const pfMinZ = phZ - 1.35;
  const pfMaxZ = poolCZ + poolL * 0.5 + 1.45;
  const pfSpanZ = pfMaxZ - pfMinZ;
  const pfSpanX = pfMaxX - pfMinX;
  const pfMidZ = (pfMinZ + pfMaxZ) * 0.5;
  const poolCurbMat = mats.detailedConcrete('#c2bfb7', 2);

  // Concrete base curb around West, East, South & North wings
  batch.addBox(0.22, 0.3, pfSpanZ, poolCurbMat, pfMinX, 0.15, pfMidZ, 0, 0, 0, true);
  batch.addBox(0.22, 0.3, pfSpanZ, poolCurbMat, pfMaxX, 0.15, pfMidZ, 0, 0, 0, true);
  batch.addBox(pfSpanX + 0.22, 0.3, 0.22, poolCurbMat, poolCX, 0.15, pfMaxZ, 0, 0, 0, true);
  batch.addBox(pfSpanX + 0.22, 0.3, 0.22, poolCurbMat, poolCX, 0.15, pfMinZ, 0, 0, 0, true);

  // Vertical steel posts around West, East & South
  for (let z = pfMinZ; z <= pfMaxZ + 0.1; z += 2.25) {
    const pz = Math.min(z, pfMaxZ);
    batch.addCylinder(0.042, 0.046, 2.22, 6, metalRailMat, pfMinX, 1.11, pz, 0, 0, 0, true);
    batch.addCylinder(0.042, 0.046, 2.22, 6, metalRailMat, pfMaxX, 1.11, pz, 0, 0, 0, true);
  }
  for (let x = pfMinX + 1.8; x < pfMaxX - 0.5; x += 1.75) {
    batch.addCylinder(0.042, 0.046, 2.22, 6, metalRailMat, x, 1.11, pfMaxZ, 0, 0, 0, true);
  }

  // Horizontal top, mid, bottom steel rails on all fenced sides
  for (const ry of [0.34, 1.24, 2.16]) {
    batch.addBox(0.055, 0.055, pfSpanZ, metalRailMat, pfMinX, ry, pfMidZ);
    batch.addBox(0.055, 0.055, pfSpanZ, metalRailMat, pfMaxX, ry, pfMidZ);
    batch.addBox(pfSpanX, 0.055, 0.055, metalRailMat, poolCX, ry, pfMaxZ);
  }

  // Galvanized diamond chain-link mesh panels around West, East, South & North flanks
  const addPoolFenceMesh = (w: number, h: number, x: number, y: number, z: number, rotY: number) => {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      mats.chainLinkFence(Math.max(1, Math.round(w * 0.72)), Math.max(1, Math.round(h * 0.72)))
    );
    m.rotation.y = rotY;
    m.position.set(x, y, z);
    m.userData.__skipAnimeOutline = true;
    group.add(m);
  };
  addPoolFenceMesh(pfSpanZ, 1.82, pfMinX, 1.25, pfMidZ, Math.PI * 0.5);
  addPoolFenceMesh(pfSpanZ, 1.82, pfMaxX, 1.25, pfMidZ, Math.PI * 0.5);
  addPoolFenceMesh(pfSpanX, 1.82, poolCX, 1.25, pfMaxZ, 0);
  // Short north wings closing gaps between pool house & side fences
  const northWingW = Math.max(0.4, (pfSpanX - 5.4) * 0.5);
  addPoolFenceMesh(northWingW, 1.82, pfMinX + northWingW * 0.5, 1.25, pfMinZ, 0);
  addPoolFenceMesh(northWingW, 1.82, pfMaxX - northWingW * 0.5, 1.25, pfMinZ, 0);

  // SOLID impenetrable boundary colliders on ALL 4 pool fence sides (player can NEVER walk through!)
  localColliders.push(
    { minX: pfMinX - 0.24, maxX: pfMinX + 0.24, minY: 0, maxY: 2.4, minZ: pfMinZ - 0.1, maxZ: pfMaxZ + 0.1, label: 'pool_fence_w' },
    { minX: pfMaxX - 0.24, maxX: pfMaxX + 0.24, minY: 0, maxY: 2.4, minZ: pfMinZ - 0.1, maxZ: pfMaxZ + 0.1, label: 'pool_fence_e' },
    { minX: pfMinX - 0.1, maxX: pfMaxX + 0.1, minY: 0, maxY: 2.4, minZ: pfMaxZ - 0.24, maxZ: pfMaxZ + 0.24, label: 'pool_fence_s' },
    { minX: pfMinX - 0.1, maxX: pfMaxX + 0.1, minY: 0, maxY: 2.4, minZ: pfMinZ - 0.24, maxZ: pfMinZ + 0.24, label: 'pool_fence_n' }
  );

  // =========================================================================
  // 3. PERIMETER WALL, MAIN GATE WITH PILLARS, IRON LEAVES & ZEBRA CROSSWALK
  // =========================================================================
  const wallBatch = new GeometryBatcher();
  addCompoundPerimeter(wallBatch, mats, {
    cx: 0,
    cz: 0,
    w: cw,
    d: cd,
    height: 1.85,
    gateSide: 'pz',
    gateOffset: gateLocalX,
    gateWidth: 4.8,
    style: 'block',
    ironGate: false,
    addMailbox: false,
    colliders: localColliders,
  });

  // Main Gate Twin Beveled Stone Pillars (matching Main Gate reference!)
  const pillarShadowGeo = new THREE.PlaneGeometry(1.06, 1.06);
  const apronSeamGeo = new THREE.PlaneGeometry(6.0, 0.06);
  for (const side of [-1, 1]) {
    const px = gateLocalX + side * 2.65;
    wallBatch.addBox(0.68, 2.38, 0.68, stoneStepMat, px, 1.19, gateLocalZ, 0, 0, 0, true);
    wallBatch.addBox(0.8, 0.16, 0.8, wallTrimMat, px, 2.42, gateLocalZ, 0, 0, 0, true);
    wallBatch.addBox(0.76, 0.18, 0.76, wallTrimMat, px, 0.09, gateLocalZ);
    // Subtle lower chamfered concrete plinth skirt grounding the pillar
    wallBatch.addBox(0.86, 0.08, 0.86, stoneStepMat, px, 0.04, gateLocalZ);
    // Soft ground contact shadow patch around each gate pillar base
    const pShadow = new THREE.Mesh(pillarShadowGeo, contactShadowMat);
    pShadow.rotation.x = -Math.PI * 0.5;
    pShadow.position.set(px, 0.066, gateLocalZ + 0.06);
    pShadow.renderOrder = 1;
    pShadow.userData.__skipAnimeOutline = true;
    group.add(pShadow);
  }
  const wallMeshGroup = wallBatch.build(mats, true, true);
  wallMeshGroup.userData.subLayer = 'walls';
  group.add(wallMeshGroup);

  // School Nameplate Plaque mounted cleanly on the right gate pillar
  if (tex.schoolPlaque) {
    const plaque = new THREE.Mesh(
      new THREE.PlaneGeometry(0.46, 0.92),
      new THREE.MeshBasicMaterial({ map: tex.schoolPlaque })
    );
    plaque.position.set(gateLocalX + 2.65, 1.38, gateLocalZ + 0.36);
    group.add(plaque);
  }

  // Interactive Hinged Wrought-Iron Vertical-Bar Gate Leaves (default open for clean walkable entry)
  let gateOpen = true;
  let gateSwing = 1.38;
  const gateBarGeo = new THREE.BoxGeometry(0.055, 1.48, 0.055);
  const gateRailGeo = new THREE.BoxGeometry(2.12, 0.08, 0.07);
  const buildGateLeaf = (dir: 1 | -1): THREE.Group => {
    const pivot = new THREE.Group();
    const topRail = new THREE.Mesh(gateRailGeo, darkIronMat);
    topRail.position.set(dir * 1.06, 1.62, 0);
    pivot.add(topRail);
    const midRail = new THREE.Mesh(gateRailGeo, darkIronMat);
    midRail.position.set(dir * 1.06, 0.92, 0);
    pivot.add(midRail);
    const botRail = new THREE.Mesh(gateRailGeo, darkIronMat);
    botRail.position.set(dir * 1.06, 0.24, 0);
    pivot.add(botRail);
    for (let i = 0; i <= 8; i++) {
      const bar = new THREE.Mesh(gateBarGeo, darkIronMat);
      bar.position.set(dir * (0.1 + i * 0.24), 0.93, 0);
      pivot.add(bar);
    }
    return pivot;
  };
  const leftGatePivot = buildGateLeaf(1);
  leftGatePivot.position.set(gateLocalX - 2.34, 0, gateLocalZ - 0.08);
  leftGatePivot.rotation.y = gateSwing;
  group.add(leftGatePivot);

  const rightGatePivot = buildGateLeaf(-1);
  rightGatePivot.position.set(gateLocalX + 2.34, 0, gateLocalZ - 0.08);
  rightGatePivot.rotation.y = -gateSwing;
  group.add(rightGatePivot);

  // Dark weathered asphalt entrance apron walkway leading seamlessly into the main gate
  // (replaces floating crosswalk stripes on bare green grass; meets gate threshold at 14.62 and street curb at 18.08)
  const apronW = 6.0;
  const apronD = 3.64;
  const apronH = 0.064;
  const apronGeo = new THREE.BoxGeometry(apronW, apronH, apronD);
  {
    const pos = apronGeo.getAttribute('position');
    const norm = apronGeo.getAttribute('normal');
    const uv = apronGeo.getAttribute('uv');
    for (let i = 0; i < pos.count; i++) {
      if (Math.abs(norm.getY(i)) > 0.5) {
        uv.setXY(i, (pos.getX(i) + apronW * 0.5) / 2.8, (pos.getZ(i) + apronD * 0.5) / 2.8);
      }
    }
    uv.needsUpdate = true;
  }
  const apronMesh = new THREE.Mesh(apronGeo, mats.asphalt());
  apronMesh.position.set(gateLocalX, 0.030, gateLocalZ + 1.80); // top Y = 0.062 (above grass 0.0 & verge 0.029, below curb 0.088 & threshold 0.092)
  apronMesh.receiveShadow = true;
  apronMesh.userData.__skipAnimeOutline = true;
  group.add(apronMesh);

  // Beveled concrete side edge curbs + expansion shadow seams + faint dust strips framing the asphalt entrance apron (clear of gate pillars)
  const curbDustGeo = new THREE.PlaneGeometry(0.46, 3.24);
  const tireTrackGeo = new THREE.PlaneGeometry(0.62, 3.52);
  for (const side of [-1, 1]) {
    const curbX = gateLocalX + side * (apronW * 0.5 + 0.09);
    batch.addBox(0.20, 0.084, 3.24, stoneStepMat, curbX, 0.042, gateLocalZ + 1.96);
    batch.addBox(0.14, 0.018, 3.22, wallTrimMat, curbX, 0.091, gateLocalZ + 1.96);
    // Subtle dark contact seam right along inner curb edge on asphalt
    const seamStrip = new THREE.Mesh(apronSeamGeo, contactShadowMat);
    seamStrip.rotation.x = -Math.PI * 0.5;
    seamStrip.rotation.z = Math.PI * 0.5;
    seamStrip.scale.set(0.54, 1.0, 1.0);
    seamStrip.position.set(gateLocalX + side * (apronW * 0.5 - 0.03), 0.064, gateLocalZ + 1.96);
    seamStrip.renderOrder = 1;
    seamStrip.userData.__skipAnimeOutline = true;
    group.add(seamStrip);
    // Faint dusty grit accumulation strip drifting inward from each side curb
    const dustStrip = new THREE.Mesh(curbDustGeo, curbDustMat);
    dustStrip.rotation.x = -Math.PI * 0.5;
    dustStrip.position.set(gateLocalX + side * (apronW * 0.5 - 0.24), 0.0648, gateLocalZ + 1.96);
    dustStrip.renderOrder = 1;
    dustStrip.userData.__skipAnimeOutline = true;
    group.add(dustStrip);
  }
  // Subtle contact-shadow expansion seam where apron meets concrete gate threshold
  const gateThresholdSeam = new THREE.Mesh(apronSeamGeo, contactShadowMat);
  gateThresholdSeam.rotation.x = -Math.PI * 0.5;
  gateThresholdSeam.position.set(gateLocalX, 0.064, gateLocalZ + 0.14);
  gateThresholdSeam.renderOrder = 1;
  gateThresholdSeam.userData.__skipAnimeOutline = true;
  group.add(gateThresholdSeam);

  // Weathered off-white zebra pedestrian crosswalk markings flush on top of asphalt apron
  const stripeGeo = new THREE.BoxGeometry(0.56, 0.008, 2.35);
  for (let s = 0; s < 5; s++) {
    const stripe = new THREE.Mesh(stripeGeo, crosswalkPaintMat);
    stripe.position.set(gateLocalX - 1.9 + s * 0.95, 0.066, gateLocalZ + 1.85); // bottom = 0.062, top = 0.070
    stripe.receiveShadow = true;
    stripe.userData.__skipAnimeOutline = true;
    group.add(stripe);
  }
  // Subtle transverse foot-traffic scuff bands softly weathering the crosswalk stripes
  const scuffGeo = new THREE.PlaneGeometry(5.1, 0.42);
  for (const [sz, so] of [
    [gateLocalZ + 1.48, 0.16],
    [gateLocalZ + 2.22, 0.12],
  ] as const) {
    const scuff = new THREE.Mesh(scuffGeo, scuffMat);
    scuff.rotation.x = -Math.PI * 0.5;
    scuff.rotation.z = so * 0.08;
    scuff.position.set(gateLocalX, 0.0712, sz);
    scuff.renderOrder = 2;
    scuff.userData.__skipAnimeOutline = true;
    group.add(scuff);
  }
  // Two subtle dark longitudinal tire-track wear strips crossing over the crosswalk stripes toward the gate
  for (const txOff of [-0.92, 0.92]) {
    const track = new THREE.Mesh(tireTrackGeo, tireTrackMat);
    track.rotation.x = -Math.PI * 0.5;
    track.position.set(gateLocalX + txOff, 0.0718, gateLocalZ + 1.86);
    track.renderOrder = 3;
    track.userData.__skipAnimeOutline = true;
    group.add(track);
  }

  // =========================================================================
  // 4. 3-STOREY MAIN SCHOOL BUILDING + CENTRAL 4-STOREY CLOCK TOWER
  //    (Matched to Top-Left Front Elevation & Top View Map!)
  // =========================================================================
  const bW = 35.4;
  const bD = 9.4;
  const floorH = 3.5;
  const bH = floorH * 3; // 10.5 m exact 3 floors
  const plinthH = 0.55;
  const bZ = -cd * 0.5 + bD * 0.5 + 1.25; // -8.55 (leaves green garden strip behind building)
  const roofY = plinthH + bH; // 11.05

  // Main concrete base plinth, weathered #7d776c base splash wall skirt & 3-storey cream building volume
  batch.addBox(bW + 0.5, plinthH, bD + 0.5, stoneStepMat, 0, plinthH * 0.5, bZ, 0, 0, 0, true);
  batch.addBox(bW + 0.56, 0.24, bD + 0.56, wallSplashSkirtMat, 0, 0.12, bZ);
  batch.addBox(bW, bH, bD, wallCreamMat, 0, plinthH + bH * 0.5, bZ, 0, 0, 0, true);
  // Subtle damp-splash skirting band along lower facade walls (rear, ends, and front wings outside central entrance)
  batch.addBox(bW + 0.06, 0.28, 0.06, wallSplashSkirtMat, 0, plinthH + 0.14, bZ - bD * 0.5 - 0.01);
  batch.addBox(0.06, 0.28, bD + 0.06, wallSplashSkirtMat, -bW * 0.5 - 0.01, plinthH + 0.14, bZ);
  batch.addBox(0.06, 0.28, bD + 0.06, wallSplashSkirtMat, bW * 0.5 + 0.01, plinthH + 0.14, bZ);
  for (const side of [-1, 1]) {
    const wingSkirtW = (bW - 5.4) * 0.5;
    const wingSkirtX = side * (2.7 + wingSkirtW * 0.5);
    batch.addBox(wingSkirtW, 0.28, 0.06, wallSplashSkirtMat, wingSkirtX, plinthH + 0.14, bZ + bD * 0.5 + 0.01);
  }

  // Crisp horizontal stringcourse floor ledges (between 1F/2F, 2F/3F, and roof cornice) + subtle drip shadow bars
  for (let f = 1; f <= 3; f++) {
    const ly = plinthH + f * floorH;
    batch.addBox(bW + 0.36, 0.24, bD + 0.36, wallTrimMat, 0, ly, bZ, 0, 0, 0, true);
    batch.addBox(bW + 0.18, 0.055, bD + 0.18, sillDripMat, 0, ly - 0.145, bZ);
  }

  // Flat Roof Slab + Cream Concrete Parapet + Continuous Metallic Rooftop Safety Fence!
  batch.addBox(bW + 0.2, 0.16, bD + 0.2, roofSlabMat, 0, roofY + 0.08, bZ);
  batch.addBox(bW + 0.34, 0.62, 0.28, wallCreamMat, 0, roofY + 0.36, bZ + bD * 0.5, 0, 0, 0, true);
  batch.addBox(bW + 0.34, 0.62, 0.28, wallCreamMat, 0, roofY + 0.36, bZ - bD * 0.5, 0, 0, 0, true);
  batch.addBox(0.28, 0.62, bD + 0.34, wallCreamMat, -bW * 0.5, roofY + 0.36, bZ, 0, 0, 0, true);
  batch.addBox(0.28, 0.62, bD + 0.34, wallCreamMat, bW * 0.5, roofY + 0.36, bZ, 0, 0, 0, true);

  // Rooftop perimeter metal safety railing (seen clearly along top of both wings in reference!)
  const railBaseY = roofY + 0.66;
  const railTopY = railBaseY + 0.95;
  for (const side of [-1, 1]) {
    const rxStart = side * 3.2;
    const rxEnd = side * (bW * 0.5 - 0.15);
    const wingLen = Math.abs(rxEnd - rxStart);
    const wingMidX = (rxStart + rxEnd) * 0.5;
    for (const rz of [bZ + bD * 0.5 - 0.08, bZ - bD * 0.5 + 0.08]) {
      batch.addBox(wingLen, 0.055, 0.055, metalRailMat, wingMidX, railTopY, rz);
      batch.addBox(wingLen, 0.04, 0.04, metalRailMat, wingMidX, railBaseY + 0.48, rz);
      const posts = 8;
      for (let p = 0; p <= posts; p++) {
        const px = rxStart + (rxEnd - rxStart) * (p / posts);
        batch.addBox(0.045, 0.98, 0.045, metalRailMat, px, railBaseY + 0.49, rz);
      }
    }
  }
  // End rooftop rails
  for (const side of [-1, 1]) {
    const ex = side * (bW * 0.5 - 0.08);
    batch.addBox(0.055, 0.055, bD, metalRailMat, ex, railTopY, bZ);
    batch.addBox(0.04, 0.04, bD, metalRailMat, ex, railBaseY + 0.48, bZ);
  }

  // --- CENTRAL PROJECTING 4-STOREY CLOCK TOWER (Articulated Japanese School Design) ---
  const towerW = 5.4;
  const towerD = 6.2;
  const towerH = bH + 3.9; // rises one storey cleanly above the 3F roof
  const towerZ = bZ + bD * 0.5 - towerD * 0.5 + 1.15;
  const towerFrontZ = towerZ + towerD * 0.5;
  const towerTopY = plinthH + towerH;

  batch.addBox(towerW, towerH, towerD, wallCreamMat, 0, plinthH + towerH * 0.5, towerZ, 0, 0, 0, true);
  // Corner pilasters framing all four vertical edges of the clock tower
  for (const sx of [-1, 1]) {
    batch.addBox(0.38, towerH, 0.34, wallTrimMat, sx * (towerW * 0.5 - 0.16), plinthH + towerH * 0.5, towerFrontZ + 0.03);
    batch.addBox(0.38, towerH, 0.34, wallTrimMat, sx * (towerW * 0.5 - 0.16), plinthH + towerH * 0.5, towerZ - towerD * 0.5 - 0.03);
  }
  // Wrapping horizontal stringcourse & frieze trim bands breaking up the tower mass
  for (const bandY of [plinthH + floorH, plinthH + floorH * 2, plinthH + floorH * 3, towerTopY - 3.42]) {
    batch.addBox(towerW + 0.24, 0.18, towerD + 0.24, wallTrimMat, 0, bandY, towerZ);
  }
  // Subtle recessed architectural trim frame flanking the upper clock bay
  for (const sx of [-1, 1]) {
    batch.addBox(0.14, 3.16, 0.12, wallTrimMat, sx * 2.02, towerTopY - 1.76, towerFrontZ + 0.05);
  }
  // Lower crown drip molding, stepped cornice cap & dark metal parapet coping
  batch.addBox(towerW + 0.32, 0.16, towerD + 0.32, wallTrimMat, 0, towerTopY - 0.10, towerZ);
  batch.addBox(towerW + 0.52, 0.30, towerD + 0.52, wallTrimMat, 0, towerTopY + 0.15, towerZ, 0, 0, 0, true);
  batch.addBox(towerW - 0.38, 0.40, towerD - 0.38, wallCreamMat, 0, towerTopY + 0.46, towerZ, 0, 0, 0, true);
  batch.addBox(towerW - 0.06, 0.14, towerD - 0.06, wallTrimMat, 0, towerTopY + 0.69, towerZ);
  batch.addBox(towerW + 0.04, 0.05, towerD + 0.04, darkIronMat, 0, towerTopY + 0.78, towerZ);

  // Large Iconic Round Clock on Upper Tower Face (Extruded dark metallic bezel + recessed shadow ring + animated hands)
  const clockY = towerTopY - 1.66;
  const clockBaseZ = towerFrontZ + 0.03;

  // Concrete mounting collar ring flush against the tower facade
  const clockCollarGeo = new THREE.CylinderGeometry(1.56, 1.60, 0.08, 40);
  const clockCollar = new THREE.Mesh(clockCollarGeo, wallTrimMat);
  clockCollar.rotation.x = Math.PI * 0.5;
  clockCollar.position.set(0, clockY, clockBaseZ + 0.01);
  clockCollar.receiveShadow = true;
  group.add(clockCollar);

  // 12 tiny perimeter steel mounting screw heads anchoring the clock bezel collar to the tower
  const clockScrewGeo = new THREE.CylinderGeometry(0.025, 0.030, 0.024, 8);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const screw = new THREE.Mesh(clockScrewGeo, clockHardwareMat);
    screw.rotation.x = Math.PI * 0.5;
    screw.position.set(Math.cos(a) * 1.535, clockY + Math.sin(a) * 1.535, clockBaseZ + 0.056);
    screw.userData.__skipAnimeOutline = true;
    group.add(screw);
  }

  // Extruded dark anodized outer bezel barrel sleeve (gives crisp 3D depth from oblique angles)
  const clockBarrelGeo = new THREE.CylinderGeometry(1.485, 1.498, 0.21, 44, 1, true);
  const clockBarrel = new THREE.Mesh(clockBarrelGeo, clockBezelMat);
  clockBarrel.rotation.x = Math.PI * 0.5;
  clockBarrel.position.set(0, clockY, clockBaseZ + 0.105);
  clockBarrel.castShadow = true;
  group.add(clockBarrel);

  // Recessed weathered off-ivory enameled steel clock dial (NO baked static hands, crisp ticks & subtle dust vignette)
  const clockDiscGeo = new THREE.CircleGeometry(1.34, 48);
  const clockFaceMat = new THREE.MeshStandardMaterial({
    map: extClockDialTex,
    color: '#ffffff',
    roughness: 0.78,
    metalness: 0.02,
    emissive: '#000000',
    emissiveIntensity: 0.0,
    envMapIntensity: 0.12,
  });
  const clockDisc = new THREE.Mesh(clockDiscGeo, clockFaceMat);
  clockDisc.position.set(0, clockY, clockBaseZ + 0.08);
  clockDisc.receiveShadow = true;
  clockDisc.userData.__skipAnimeOutline = true;
  group.add(clockDisc);

  // Subtle radial bezel recess AO shading softly darkening the outer rim of the clock dial
  const clockRecessAOGeo = new THREE.CircleGeometry(1.345, 48);
  const clockRecessAO = new THREE.Mesh(clockRecessAOGeo, clockRecessAOMat);
  clockRecessAO.position.set(0, clockY, clockBaseZ + 0.088);
  clockRecessAO.renderOrder = 1;
  clockRecessAO.userData.__skipAnimeOutline = true;
  group.add(clockRecessAO);

  // Recessed dark inner shadow ring around the clock dial edge
  const clockShadowGeo = new THREE.TorusGeometry(1.345, 0.036, 10, 48);
  const clockShadowRing = new THREE.Mesh(clockShadowGeo, clockShadowRingMat);
  clockShadowRing.position.set(0, clockY, clockBaseZ + 0.115);
  clockShadowRing.userData.__skipAnimeOutline = true;
  group.add(clockShadowRing);

  // Machined stepped inner bezel chamfer ring for crisp architectural housing relief
  const clockInnerTrimGeo = new THREE.TorusGeometry(1.375, 0.028, 12, 48);
  const clockInnerTrim = new THREE.Mesh(clockInnerTrimGeo, clockInnerTrimMat);
  clockInnerTrim.position.set(0, clockY, clockBaseZ + 0.165);
  clockInnerTrim.userData.__skipAnimeOutline = true;
  group.add(clockInnerTrim);

  // Slim satin dark anodized front bezel rim lip projecting forward around the recessed dial
  const clockBezelGeo = new THREE.TorusGeometry(1.43, 0.068, 16, 48);
  const clockBezel = new THREE.Mesh(clockBezelGeo, clockBezelMat);
  clockBezel.position.set(0, clockY, clockBaseZ + 0.195);
  clockBezel.castShadow = true;
  clockBezel.userData.__skipAnimeOutline = true;
  group.add(clockBezel);

  // Glossy protective dome glaze seated cleanly in front of the hands, washer & hub cap (NO milky blowout)
  const clockGlassMat = new THREE.MeshPhysicalMaterial({
    color: '#a8c2d8',
    transparent: true,
    opacity: 0.10,
    roughness: 0.06,
    metalness: 0.08,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    envMapIntensity: 0.85,
    depthWrite: false,
  });
  const clockGlassGeo = new THREE.CircleGeometry(1.35, 48);
  const clockGlass = new THREE.Mesh(clockGlassGeo, clockGlassMat);
  clockGlass.position.set(0, clockY, clockBaseZ + 0.186);
  clockGlass.renderOrder = 2;
  clockGlass.userData.__skipAnimeOutline = true;
  group.add(clockGlass);

  // Subtle glossy curved glass rim highlight ring + soft Fresnel sky sheen overlay
  const clockGlassSheenMat = new THREE.MeshBasicMaterial({
    map: clockGlassSheenTex,
    transparent: true,
    opacity: 0.88,
    depthWrite: false,
  });
  const clockGlassSheenGeo = new THREE.CircleGeometry(1.345, 48);
  const clockGlassSheen = new THREE.Mesh(clockGlassSheenGeo, clockGlassSheenMat);
  clockGlassSheen.position.set(0, clockY, clockBaseZ + 0.190);
  clockGlassSheen.renderOrder = 3;
  clockGlassSheen.userData.__skipAnimeOutline = true;
  group.add(clockGlassSheen);

  const clockGlassRimMat = new THREE.MeshPhysicalMaterial({
    color: '#d8e8f6',
    transparent: true,
    opacity: 0.22,
    roughness: 0.05,
    metalness: 0.18,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    envMapIntensity: 0.95,
    depthWrite: false,
  });
  const clockGlassRimGeo = new THREE.TorusGeometry(1.335, 0.013, 10, 56);
  const clockGlassRim = new THREE.Mesh(clockGlassRimGeo, clockGlassRimMat);
  clockGlassRim.position.set(0, clockY, clockBaseZ + 0.190);
  clockGlassRim.renderOrder = 3;
  clockGlassRim.userData.__skipAnimeOutline = true;
  group.add(clockGlassRim);

  // Crisp dark-charcoal tapered metallic blade clock hands with counterweight tails (razor-legible under sunlight)
  const clockHandMat = new THREE.MeshStandardMaterial({
    color: '#141a22',
    roughness: 0.34,
    metalness: 0.55,
    envMapIntensity: 0.45,
  });
  const makeTaperedHandGeo = (
    tipLen: number,
    tailLen: number,
    baseHalfW: number,
    tipHalfW: number,
    tailHalfW: number,
    depth: number
  ): THREE.ExtrudeGeometry => {
    const s = new THREE.Shape();
    s.moveTo(-tailHalfW, -tailLen);
    s.lineTo(tailHalfW, -tailLen);
    s.lineTo(baseHalfW, 0.03);
    s.lineTo(tipHalfW, tipLen);
    s.lineTo(0, tipLen + tipHalfW * 2.2);
    s.lineTo(-tipHalfW, tipLen);
    s.lineTo(-baseHalfW, 0.03);
    s.closePath();
    const g = new THREE.ExtrudeGeometry(s, {
      depth,
      bevelEnabled: true,
      bevelThickness: 0.004,
      bevelSize: 0.003,
      bevelSegments: 1,
    });
    g.translate(0, 0, -depth * 0.5);
    return g;
  };

  const hourHandGeo = makeTaperedHandGeo(0.68, 0.16, 0.044, 0.011, 0.022, 0.022);
  const hourHandPivot = new THREE.Group();
  hourHandPivot.position.set(0, clockY, clockBaseZ + 0.118);
  const hourHand = new THREE.Mesh(hourHandGeo, clockHandMat);
  hourHand.userData.__skipAnimeOutline = true;
  hourHandPivot.add(hourHand);
  hourHandPivot.rotation.z = -Math.PI * 0.35;
  group.add(hourHandPivot);

  const minHandGeo = makeTaperedHandGeo(0.98, 0.20, 0.031, 0.008, 0.017, 0.020);
  const minHandPivot = new THREE.Group();
  minHandPivot.position.set(0, clockY, clockBaseZ + 0.142);
  const minHand = new THREE.Mesh(minHandGeo, clockHandMat);
  minHand.userData.__skipAnimeOutline = true;
  minHandPivot.add(minHand);
  minHandPivot.rotation.z = Math.PI * 0.15;
  group.add(minHandPivot);

  // Subtle thin satin brass/steel center washer highlight framing the clock hub cap behind the glass
  const clockWasherGeo = new THREE.CylinderGeometry(0.112, 0.118, 0.012, 24);
  const clockWasher = new THREE.Mesh(clockWasherGeo, clockWasherMat);
  clockWasher.rotation.x = Math.PI * 0.5;
  clockWasher.position.set(0, clockY, clockBaseZ + 0.155);
  clockWasher.userData.__skipAnimeOutline = true;
  group.add(clockWasher);

  // Slim metallic center hub cap + warm brass/steel center pin highlight covering hand pivots
  const clockHubGeo = new THREE.CylinderGeometry(0.068, 0.076, 0.028, 20);
  const clockHub = new THREE.Mesh(clockHubGeo, clockHandMat);
  clockHub.rotation.x = Math.PI * 0.5;
  clockHub.position.set(0, clockY, clockBaseZ + 0.162);
  clockHub.userData.__skipAnimeOutline = true;
  group.add(clockHub);

  const clockHubCapGeo = new THREE.CylinderGeometry(0.030, 0.034, 0.018, 16);
  const clockHubCap = new THREE.Mesh(clockHubCapGeo, clockWasherMat);
  clockHubCap.rotation.x = Math.PI * 0.5;
  clockHubCap.position.set(0, clockY, clockBaseZ + 0.171);
  clockHubCap.userData.__skipAnimeOutline = true;
  group.add(clockHubCap);

  // Subtle under-cornice & under-clock rainwater weathering streaks on the cream tower facade
  const towerCrownStreakGeo = new THREE.PlaneGeometry(towerW - 0.9, 0.72);
  rainStreakGeos.push(towerCrownStreakGeo);
  const towerCrownStreak = new THREE.Mesh(towerCrownStreakGeo, rainStreakSoftMat);
  towerCrownStreak.position.set(0, towerTopY - 0.54, towerFrontZ + 0.018);
  towerCrownStreak.renderOrder = 1;
  towerCrownStreak.userData.__skipAnimeOutline = true;
  group.add(towerCrownStreak);

  const clockCollarStreakGeo = new THREE.PlaneGeometry(2.05, 0.68);
  rainStreakGeos.push(clockCollarStreakGeo);
  const clockCollarStreak = new THREE.Mesh(clockCollarStreakGeo, rainStreakSoftMat);
  clockCollarStreak.position.set(0, clockY - 1.56 - 0.30, towerFrontZ + 0.018);
  clockCollarStreak.renderOrder = 1;
  clockCollarStreak.userData.__skipAnimeOutline = true;
  group.add(clockCollarStreak);

  // Twin slim painted-steel vertical rainwater downspouts anchored flush down left & right seams of the clock tower
  // (clear of stringcourses at ±2.82, portico trim at Z=-2.81, steps at Z=-2.70, and planter beds at ±4.10)
  const apronTopY = 0.095;
  const dsBottomY = apronTopY + 0.18;
  const dsTopY = towerTopY - 0.16;
  const dsH = dsTopY - dsBottomY;
  const dsZ = towerFrontZ - 0.26;
  const dsPipeGeo = new THREE.CylinderGeometry(0.056, 0.056, dsH, 10);
  const dsCollarGeo = new THREE.CylinderGeometry(0.068, 0.068, 0.056, 10);
  const dsStrapArmGeo = new THREE.BoxGeometry(0.22, 0.044, 0.042);
  const dsWallPlateGeo = new THREE.BoxGeometry(0.025, 0.115, 0.088);
  const dsHopperGeo = new THREE.BoxGeometry(0.22, 0.24, 0.22);
  const dsHopperNeckGeo = new THREE.CylinderGeometry(0.09, 0.062, 0.14, 10);
  const dsElbowGeo = new THREE.CylinderGeometry(0.058, 0.058, 0.24, 10);
  const dsBootCuffGeo = new THREE.CylinderGeometry(0.070, 0.076, 0.06, 10);
  const dsSplashBlockGeo = new THREE.BoxGeometry(0.38, 0.055, 0.30);
  const dsSplashShadowGeo = new THREE.PlaneGeometry(0.48, 0.38);
  const strapHeights = [1.3, 3.1, 4.9, 6.6, 8.4, 10.1, 11.9, 13.7];

  for (const sx of [-1, 1]) {
    const dsX = sx * (towerW * 0.5 + 0.20);
    // Main vertical painted-steel pipe
    const pipe = new THREE.Mesh(dsPipeGeo, downspoutMat);
    pipe.position.set(dsX, dsBottomY + dsH * 0.5, dsZ);
    pipe.castShadow = true;
    pipe.receiveShadow = true;
    pipe.userData.__skipAnimeOutline = true;
    group.add(pipe);

    // Upper collector hopper funnel box anchored beneath crown cornice
    const hopper = new THREE.Mesh(dsHopperGeo, downspoutStrapMat);
    hopper.position.set(sx * (towerW * 0.5 + 0.14), towerTopY - 0.18, dsZ);
    hopper.castShadow = true;
    hopper.userData.__skipAnimeOutline = true;
    group.add(hopper);

    const neck = new THREE.Mesh(dsHopperNeckGeo, downspoutMat);
    neck.position.set(dsX, towerTopY - 0.34, dsZ);
    neck.userData.__skipAnimeOutline = true;
    group.add(neck);

    // Wall mounting straps & standoff brackets flush into tower side wall (clear of stringcourse bands!)
    for (const sy of strapHeights) {
      const collar = new THREE.Mesh(dsCollarGeo, downspoutStrapMat);
      collar.position.set(dsX, sy, dsZ);
      collar.userData.__skipAnimeOutline = true;
      group.add(collar);

      const arm = new THREE.Mesh(dsStrapArmGeo, downspoutStrapMat);
      arm.position.set(sx * (towerW * 0.5 + 0.095), sy, dsZ);
      arm.userData.__skipAnimeOutline = true;
      group.add(arm);

      const plate = new THREE.Mesh(dsWallPlateGeo, downspoutStrapMat);
      plate.position.set(sx * (towerW * 0.5 + 0.012), sy, dsZ);
      plate.userData.__skipAnimeOutline = true;
      group.add(plate);
    }

    // Bottom angled drain boot discharging cleanly onto a concrete splash block on the apron
    const elbow = new THREE.Mesh(dsElbowGeo, downspoutMat);
    elbow.rotation.z = sx * 0.90;
    elbow.position.set(dsX + sx * 0.085, apronTopY + 0.14, dsZ);
    elbow.castShadow = true;
    elbow.userData.__skipAnimeOutline = true;
    group.add(elbow);

    const cuff = new THREE.Mesh(dsBootCuffGeo, downspoutStrapMat);
    cuff.rotation.z = sx * 0.90;
    cuff.position.set(dsX + sx * 0.165, apronTopY + 0.092, dsZ);
    cuff.userData.__skipAnimeOutline = true;
    group.add(cuff);

    const splashBlock = new THREE.Mesh(dsSplashBlockGeo, wallTrimMat);
    splashBlock.position.set(dsX + sx * 0.22, apronTopY + 0.0275, dsZ);
    splashBlock.castShadow = true;
    splashBlock.receiveShadow = true;
    splashBlock.userData.__skipAnimeOutline = true;
    group.add(splashBlock);

    const splashShadow = new THREE.Mesh(dsSplashShadowGeo, contactShadowMat);
    splashShadow.rotation.x = -Math.PI * 0.5;
    splashShadow.position.set(dsX + sx * 0.22, apronTopY + 0.004, dsZ);
    splashShadow.renderOrder = 1;
    splashShadow.userData.__skipAnimeOutline = true;
    group.add(splashShadow);
  }

  // Clock Tower 2F & 3F Centered Staircase Recessed 3D Window Bays (sky-reflective glazing + varied upper blinds)
  for (let floor = 1; floor <= 2; floor++) {
    const wy = plinthH + floor * floorH + 1.85;
    addExteriorWindowBay(0, wy, towerFrontZ, 2.55, 1.98, 1, {
      panes: 3,
      curtains: false,
      blinds: true,
      blindDrop: floor === 1 ? 0.24 : 0.36,
      sill: true,
      lintel: true,
      glassMat: stairWindowGlassMat,
      depthVariant: floor === 1 ? 1 : 2,
      rainStreakH: 0.62,
      interiorDarkMat: floor === 1 ? extInteriorDarkMat : extInteriorCoolMat,
      interiorWarmMat: floor === 1 ? extInteriorWarmMat : extInteriorUnlitMat,
    });
  }

  // --- GRAND FRONT ENTRANCE CANOPY PORTICO + 4 WIDE STONE STEPS + RECESSED ARCHITECTURAL DOUBLE DOORS ---
  const porticoW = 8.4;
  const porticoD = 2.4;
  const porticoTopY = plinthH + 3.25;
  const stepRiserH = (plinthH - apronTopY) / 4;
  const step0TopY = apronTopY + stepRiserH;
  // Flat overhanging cream concrete canopy with crisp fascia edge & shadowed recessed soffit underneath
  batch.addBox(porticoW, 0.42, porticoD, wallCreamMat, 0, porticoTopY, towerFrontZ + porticoD * 0.5, 0, 0, 0, true);
  batch.addBox(porticoW + 0.22, 0.12, porticoD + 0.22, wallTrimMat, 0, porticoTopY + 0.22, towerFrontZ + porticoD * 0.5);
  batch.addBox(porticoW - 0.34, 0.04, porticoD - 0.26, porticoSoffitMat, 0, porticoTopY - 0.215, towerFrontZ + porticoD * 0.5);
  batch.addBox(1.8, 0.04, 0.38, lobbyCeilingGlowMat, 0, porticoTopY - 0.225, towerFrontZ + 1.05);
  // 4 clean square portico columns grounded firmly on bottom landing step (zero floating gap!)
  const colZ = towerFrontZ + porticoD - 0.56;
  const colBaseH = 0.18;
  const colCapH = 0.14;
  const colCapTopY = porticoTopY - 0.215;
  const colShaftBottomY = step0TopY + colBaseH;
  const colShaftTopY = colCapTopY - colCapH;
  const colShaftH = colShaftTopY - colShaftBottomY;
  for (const cx of [-3.75, -1.95, 1.95, 3.75]) {
    batch.addBox(0.42, colBaseH, 0.42, wallTrimMat, cx, step0TopY + colBaseH * 0.5, colZ);
    batch.addBox(0.32, colShaftH, 0.32, wallCreamMat, cx, colShaftBottomY + colShaftH * 0.5, colZ);
    batch.addBox(0.40, colCapH, 0.40, wallTrimMat, cx, colCapTopY - colCapH * 0.5, colZ);
  }
  // 4 Clean Non-Overlapping Stacked Pale-Grey Stone Entrance Steps (flush to towerFrontZ, inside apron, zero z-fighting!)
  const porticoStepGeos: THREE.BoxGeometry[] = [];
  for (let st = 0; st < 4; st++) {
    // st = 0 (bottom widest slab resting on apronTopY) .. st = 3 (top landing flush at plinthH)
    const stepW = 8.10 - st * 0.38;
    const stepD = 1.98 - st * 0.38;
    const stepY = apronTopY + st * stepRiserH + stepRiserH * 0.5;
    const stepZ = towerFrontZ + 0.002 + stepD * 0.5;
    const sGeo = new THREE.BoxGeometry(stepW, stepRiserH, stepD);
    porticoStepGeos.push(sGeo);
    const sMesh = new THREE.Mesh(sGeo, stoneStepMat);
    sMesh.position.set(0, stepY, stepZ);
    sMesh.castShadow = true;
    sMesh.receiveShadow = true;
    sMesh.userData.__skipAnimeOutline = true;
    group.add(sMesh);
  }

  // Crisp Architectural Recessed Double Entrance Doors (dark slate-blue steel frames, dark lobby interior depth,
  // translucent reflective upper glass, brushed stainless push-bars & kickplates)
  // 1. Deep shadowed lobby backing + subtle high ceiling strip inside vestibule
  batch.addBox(3.60, 2.60, 0.03, extInteriorDarkMat, 0, plinthH + 1.30, towerFrontZ + 0.015);
  batch.addBox(2.6, 0.12, 0.025, lobbyCeilingGlowMat, 0, plinthH + 2.38, towerFrontZ + 0.035);
  // 2. Heavy projecting dark slate-blue steel outer portal casing creating a 3D recessed reveal
  batch.addBox(0.16, 2.74, 0.24, doorSteelFrameMat, -1.86, plinthH + 1.37, towerFrontZ + 0.12);
  batch.addBox(0.16, 2.74, 0.24, doorSteelFrameMat, 1.86, plinthH + 1.37, towerFrontZ + 0.12);
  batch.addBox(3.88, 0.16, 0.24, doorSteelFrameMat, 0, plinthH + 2.66, towerFrontZ + 0.12);
  batch.addBox(3.56, 0.09, 0.20, doorSteelFrameMat, 0, plinthH + 2.18, towerFrontZ + 0.12);
  batch.addBox(0.08, 0.42, 0.16, doorSteelFrameMat, 0, plinthH + 2.41, towerFrontZ + 0.11);
  // Brushed stainless steel threshold sill plate
  batch.addBox(3.80, 0.045, 0.26, doorKickSteelMat, 0, plinthH + 0.022, towerFrontZ + 0.13);
  // Center meeting mullion strip
  batch.addBox(0.06, 2.12, 0.11, doorSteelFrameMat, 0, plinthH + 1.09, towerFrontZ + 0.105);

  // 3. Twin recessed door leaves with steel framing, lower solid kick panels, kickplates, push-bars & reflective glazing
  for (const dx of [-0.89, 0.89]) {
    const sign = dx < 0 ? -1 : 1;
    // Vertical stiles & top/mid horizontal rails
    batch.addBox(0.13, 2.11, 0.09, doorSteelFrameMat, dx - 0.775, plinthH + 1.09, towerFrontZ + 0.095);
    batch.addBox(0.13, 2.11, 0.09, doorSteelFrameMat, dx + 0.775, plinthH + 1.09, towerFrontZ + 0.095);
    batch.addBox(1.68, 0.12, 0.09, doorSteelFrameMat, dx, plinthH + 2.08, towerFrontZ + 0.095);
    batch.addBox(1.68, 0.14, 0.09, doorSteelFrameMat, dx, plinthH + 0.98, towerFrontZ + 0.095);
    // Lower solid slate-blue steel panel + brushed stainless kickplate
    batch.addBox(1.48, 0.86, 0.06, doorSteelFrameMat, dx, plinthH + 0.49, towerFrontZ + 0.095);
    batch.addBox(1.44, 0.24, 0.022, doorKickSteelMat, dx, plinthH + 0.17, towerFrontZ + 0.132);
    // Brushed stainless horizontal push-bar + mounting standoffs
    batch.addBox(1.12, 0.055, 0.04, doorKickSteelMat, dx, plinthH + 1.00, towerFrontZ + 0.205);
    batch.addBox(0.04, 0.04, 0.08, doorKickSteelMat, dx - 0.48, plinthH + 1.00, towerFrontZ + 0.165);
    batch.addBox(0.04, 0.04, 0.08, doorKickSteelMat, dx + 0.48, plinthH + 1.00, towerFrontZ + 0.165);
    // Vertical brushed chrome meeting pull handle near center stile
    batch.addBox(0.042, 0.44, 0.055, extChromeMat, sign * 0.19, plinthH + 1.28, towerFrontZ + 0.185);
    // Translucent reflective upper door leaf glass pane
    const dGlass = new THREE.Mesh(new THREE.PlaneGeometry(1.42, 0.98), extGlassMat);
    dGlass.position.set(dx, plinthH + 1.54, towerFrontZ + 0.115);
    dGlass.renderOrder = 2;
    dGlass.userData.__skipAnimeOutline = true;
    group.add(dGlass);
    // Upper transom reflective glass pane above door leaf
    const tGlass = new THREE.Mesh(new THREE.PlaneGeometry(1.68, 0.36), extGlassMat);
    tGlass.position.set(dx, plinthH + 2.41, towerFrontZ + 0.115);
    tGlass.renderOrder = 2;
    tGlass.userData.__skipAnimeOutline = true;
    group.add(tGlass);
  }

  // Authentic Japanese school portico wall fixtures tucked cleanly beneath overhang beside entry doors
  const porticoSoffitY = porticoTopY - 0.215;
  const fixtureConduitGeos: THREE.BufferGeometry[] = [];
  const trackFixMesh = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, parent: THREE.Object3D = group) => {
    fixtureConduitGeos.push(geo);
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    if (rx || ry || rz) m.rotation.set(rx, ry, rz);
    m.castShadow = true;
    m.receiveShadow = true;
    m.userData.__skipAnimeOutline = true;
    parent.add(m);
    return m;
  };

  // Left flanking wall (X = -2.14): wall-mounted outdoor PA speaker / paging horn + compact intercom unit
  const paX = -2.14;
  const paY = plinthH + 2.46;
  trackFixMesh(new THREE.BoxGeometry(0.14, 0.16, 0.024), downspoutStrapMat, paX, paY, towerFrontZ + 0.014);
  trackFixMesh(new THREE.BoxGeometry(0.042, 0.042, 0.13), downspoutStrapMat, paX, paY, towerFrontZ + 0.08);
  const paHornGroup = new THREE.Group();
  paHornGroup.position.set(paX, paY - 0.02, towerFrontZ + 0.15);
  paHornGroup.rotation.set(0.32, -0.18, 0);
  group.add(paHornGroup);
  trackFixMesh(new THREE.CylinderGeometry(0.062, 0.056, 0.10, 12), paHornMat, 0, 0, 0.01, Math.PI * 0.5, 0, 0, paHornGroup);
  const paHornBellGeo = new THREE.CylinderGeometry(0.142, 0.056, 0.18, 4);
  paHornBellGeo.rotateY(Math.PI * 0.25);
  trackFixMesh(paHornBellGeo, paHornMat, 0, 0, 0.145, Math.PI * 0.5, 0, 0, paHornGroup);
  trackFixMesh(new THREE.PlaneGeometry(0.182, 0.182), paHornInnerMat, 0, 0, 0.236, 0, 0, 0, paHornGroup);
  trackFixMesh(new THREE.CylinderGeometry(0.022, 0.032, 0.055, 8), paHornMat, 0, 0, 0.215, Math.PI * 0.5, 0, 0, paHornGroup);
  // Thin vertical painted-steel conduit connecting PA horn & small intercom box up into portico soffit
  const leftConduitTopH = porticoSoffitY - (paY + 0.05);
  trackFixMesh(new THREE.CylinderGeometry(0.014, 0.014, leftConduitTopH, 8), downspoutMat, paX, paY + 0.05 + leftConduitTopH * 0.5, towerFrontZ + 0.02);
  const intercomY = plinthH + 1.32;
  const leftConduitLowH = (paY - 0.06) - (intercomY + 0.10);
  trackFixMesh(new THREE.CylinderGeometry(0.012, 0.012, leftConduitLowH, 8), downspoutMat, paX, intercomY + 0.10 + leftConduitLowH * 0.5, towerFrontZ + 0.02);
  trackFixMesh(new THREE.BoxGeometry(0.13, 0.20, 0.052), utilityBoxDoorMat, paX, intercomY, towerFrontZ + 0.03);
  trackFixMesh(new THREE.BoxGeometry(0.09, 0.075, 0.012), paHornInnerMat, paX, intercomY + 0.035, towerFrontZ + 0.058);
  trackFixMesh(new THREE.CylinderGeometry(0.014, 0.014, 0.014, 10), clockHardwareMat, paX, intercomY - 0.052, towerFrontZ + 0.058, Math.PI * 0.5, 0, 0);

  // Right flanking wall (X = +2.14): grey enameled electrical utility cabinet + muted-red fire-alarm box + conduit
  const utilX = 2.14;
  const utilY = plinthH + 1.38;
  trackFixMesh(new THREE.BoxGeometry(0.27, 0.38, 0.105), utilityBoxMat, utilX, utilY, towerFrontZ + 0.055);
  trackFixMesh(new THREE.BoxGeometry(0.24, 0.35, 0.016), utilityBoxDoorMat, utilX, utilY, towerFrontZ + 0.112);
  // Subtle latch handle, keyhole & upper louver vents
  trackFixMesh(new THREE.BoxGeometry(0.018, 0.062, 0.022), clockHardwareMat, utilX - 0.088, utilY, towerFrontZ + 0.126);
  trackFixMesh(new THREE.BoxGeometry(0.14, 0.012, 0.008), paHornInnerMat, utilX, utilY + 0.115, towerFrontZ + 0.121);
  trackFixMesh(new THREE.BoxGeometry(0.14, 0.012, 0.008), paHornInnerMat, utilX, utilY + 0.088, towerFrontZ + 0.121);
  // Small muted-red Japanese school fire-alarm call/indicator box mounted cleanly above utility box
  const alarmY = plinthH + 1.72;
  trackFixMesh(new THREE.BoxGeometry(0.12, 0.12, 0.055), fireAlarmRedMat, utilX, alarmY, towerFrontZ + 0.032);
  trackFixMesh(new THREE.CylinderGeometry(0.028, 0.028, 0.014, 12), paHornInnerMat, utilX, alarmY, towerFrontZ + 0.062, Math.PI * 0.5, 0, 0);
  // Vertical galvanized conduit pipe rising cleanly up behind portico soffit with two saddle clips
  const rightConduitH = porticoSoffitY - (utilY + 0.19);
  trackFixMesh(new THREE.CylinderGeometry(0.016, 0.016, rightConduitH, 8), downspoutMat, utilX, utilY + 0.19 + rightConduitH * 0.5, towerFrontZ + 0.02);
  trackFixMesh(new THREE.BoxGeometry(0.055, 0.022, 0.032), downspoutStrapMat, utilX, utilY + 0.85, towerFrontZ + 0.02);
  trackFixMesh(new THREE.BoxGeometry(0.055, 0.022, 0.032), downspoutStrapMat, utilX, utilY + 1.48, towerFrontZ + 0.02);

  // Neat row of 6 pairs of indoor shoes tucked neatly beside the portico edge (for C3_6 beat!)
  const shoeWhiteMat = mats.toon('#f2f4f7', 'schoolShoeWhiteRef');
  const shoeToeMat = mats.toon('#2d5fa8', 'schoolShoeToeRef');
  for (let p = 0; p < 6; p++) {
    const px = -3.35 + p * 0.34;
    batch.addBox(0.09, 0.06, 0.21, shoeWhiteMat, px, plinthH + 0.03, towerFrontZ + 0.58);
    batch.addBox(0.085, 0.045, 0.07, shoeToeMat, px, plinthH + 0.035, towerFrontZ + 0.66);
  }

  // --- SYMMETRICAL MULTI-BAY RECESSED 3D REALISTIC WINDOW BANDS + PILASTERS (BOTH WINGS, 3 FLOORS!) ---
  const baysPerWing = 5;
  const wingInnerX = towerW * 0.5 + 0.45; // 3.15
  const wingOuterX = bW * 0.5 - 0.55; // 17.15
  const baySpan = (wingOuterX - wingInnerX) / baysPerWing; // 2.8 m per bay
  const winW = baySpan - 0.42; // 2.38 m wide window per bay
  const winH = 1.92;

  for (const side of [-1, 1]) {
    // Rhythmic vertical pilasters framing every window bay on front & rear facades
    for (let b = 0; b <= baysPerWing; b++) {
      const px = side * (wingInnerX + b * baySpan);
      batch.addBox(0.32, bH, 0.22, wallTrimMat, px, plinthH + bH * 0.5, bZ + bD * 0.5 + 0.04);
      batch.addBox(0.32, bH, 0.22, wallTrimMat, px, plinthH + bH * 0.5, bZ - bD * 0.5 - 0.04);
    }
    // Subtle weathering rain-streak bands beneath front & rear 3F roof cornice
    const wingSpanW = wingOuterX - wingInnerX;
    const wingCenterX = side * ((wingInnerX + wingOuterX) * 0.5);
    const wingCorniceStreakGeo = new THREE.PlaneGeometry(wingSpanW - 0.4, 0.52);
    rainStreakGeos.push(wingCorniceStreakGeo);
    const wingFrontStreak = new THREE.Mesh(wingCorniceStreakGeo, rainStreakSoftMat);
    wingFrontStreak.position.set(wingCenterX, plinthH + bH - 0.42, bZ + bD * 0.5 + 0.016);
    if (side < 0) wingFrontStreak.scale.x = -1;
    wingFrontStreak.renderOrder = 1;
    wingFrontStreak.userData.__skipAnimeOutline = true;
    group.add(wingFrontStreak);

    const wingRearStreak = new THREE.Mesh(wingCorniceStreakGeo, rainStreakSoftMat);
    wingRearStreak.position.set(wingCenterX, plinthH + bH - 0.42, bZ - bD * 0.5 - 0.016);
    wingRearStreak.rotation.y = Math.PI;
    wingRearStreak.renderOrder = 1;
    wingRearStreak.userData.__skipAnimeOutline = true;
    group.add(wingRearStreak);

    // 3 floors x 5 recessed 3D window bays per wing (Front + Rear) with lived-in blind, curtain & warm/cool depth variation
    const interiorDarkPool = [extInteriorDarkMat, extInteriorCoolMat, extInteriorDimMat];
    const interiorWarmPool = [extInteriorWarmMat, extInteriorUnlitMat, extInteriorWarmSoftMat];
    const blindPattern = [0.0, 0.34, 0.50, 0.0, 0.22, 0.44, 0.0, 0.28, 0.56, 0.16];
    for (let floor = 0; floor < 3; floor++) {
      const wy = plinthH + floor * floorH + 1.88;
      for (let b = 0; b < baysPerWing; b++) {
        const wx = side * (wingInnerX + (b + 0.5) * baySpan);
        const hFront = ((side > 0 ? 5 : 1) + floor * 7 + b * 3) % 10;
        const hRear = ((side > 0 ? 2 : 6) + floor * 5 + b * 7) % 10;
        const clFront = winW * (0.10 + ((hFront * 3) % 5) * 0.02);
        const crFront = winW * (0.10 + ((hFront * 2 + 1) % 5) * 0.02);
        const clRear = winW * (0.10 + ((hRear * 3) % 5) * 0.02);
        const crRear = winW * (0.10 + ((hRear * 2 + 1) % 5) * 0.02);
        addExteriorWindowBay(wx, wy, bZ + bD * 0.5, winW, winH, 1, {
          panes: 3,
          curtains: true,
          curtainLeftW: clFront,
          curtainRightW: crFront,
          blindDrop: blindPattern[hFront],
          sill: true,
          depthVariant: (floor * 3 + b + (side > 0 ? 1 : 0)) % 4,
          interiorDarkMat: interiorDarkPool[(floor + b + (side > 0 ? 1 : 0)) % 3],
          interiorWarmMat: interiorWarmPool[(hFront + floor) % 3],
        });
        addExteriorWindowBay(wx, wy, bZ - bD * 0.5, winW, winH, -1, {
          panes: 3,
          curtains: true,
          curtainLeftW: clRear,
          curtainRightW: crRear,
          blindDrop: blindPattern[hRear],
          sill: true,
          depthVariant: (floor * 2 + b + (side > 0 ? 3 : 1)) % 4,
          interiorDarkMat: interiorDarkPool[(floor + b + (side > 0 ? 2 : 1)) % 3],
          interiorWarmMat: interiorWarmPool[(hRear + floor) % 3],
        });
      }
    }
  }

  // Main building solid collider (leaves front portico steps walkable!)
  localColliders.push({
    minX: -bW * 0.5,
    maxX: bW * 0.5,
    minY: 0,
    maxY: towerTopY + 1.0,
    minZ: bZ - bD * 0.5,
    maxZ: towerFrontZ + 0.1,
  });

  // =========================================================================
  // 5. CAMPUS GARDENS, FLANKING HEDGES, REALISTIC LEAFY TREES & WEST GARDEN SWING
  // =========================================================================
  const campusCanopyGeo = createBotanicalLeafClusterGeometry();
  const addCampusTree = (x: number, z: number, scale = 1.0, idx = 0) => {
    const h = 3.8 * scale;
    const isSakura = idx % 3 === 0;
    const isMaple = idx % 3 === 2;
    const bMat = isSakura ? cherryTrunkMat : trunkMat;
    const cMatMid = isSakura ? foliageSakuraMat : isMaple ? foliageMapleMat : foliageMidMat;
    const cMatSun = isSakura ? foliageSakuraMat : isMaple ? foliageMapleMat : foliageLightMat;

    // Tapered matte fissured-bark trunk + 4 forked limbs
    batch.addCylinder(0.14 * scale, 0.25 * scale, h * 0.56, 9, bMat, x, h * 0.28, z);
    for (let bi = 0; bi < 4; bi++) {
      const a = bi * 1.57 + idx * 0.7;
      const tilt = 0.68 + (bi % 2) * 0.14;
      const bLen = 1.05 * scale;
      batch.addCylinder(
        0.05 * scale,
        0.1 * scale,
        bLen,
        7,
        bMat,
        x + Math.cos(a) * 0.34 * scale,
        h * 0.52 + Math.cos(tilt) * bLen * 0.42,
        z + Math.sin(a) * 0.34 * scale,
        Math.sin(a) * tilt,
        a,
        -Math.cos(a) * tilt
      );
    }

    // Layered curved alpha-cutout botanical leaf clusters (ZERO Minecraft boxes!)
    const offsets: Array<[number, number, number, number, THREE.Material]> = [
      [0, h * 0.74, 0, 1.28, cMatMid],
      [0.68 * scale, h * 0.84, 0.32 * scale, 1.02, cMatSun],
      [-0.64 * scale, h * 0.80, -0.36 * scale, 1.04, cMatMid],
      [0.22 * scale, h * 0.98, -0.45 * scale, 0.92, cMatSun],
      [-0.28 * scale, h * 0.92, 0.54 * scale, 0.96, cMatSun],
    ];
    for (let k = 0; k < offsets.length; k++) {
      const [ox, oy, oz, rad, mat] = offsets[k];
      const m = new THREE.Mesh(campusCanopyGeo, mat);
      m.position.set(x + ox, oy, z + oz);
      m.scale.set(rad * scale, rad * 0.84 * scale, rad * scale);
      m.rotation.y = idx * 1.3 + k * 1.1;
      m.castShadow = true;
      m.receiveShadow = true;
      m.userData.__skipAnimeOutline = true;
      group.add(m);
    }
  };

  // Grounded Japanese schoolyard planter beds with multi-layered organic olive/sage botanical shrub clusters
  const shrubMats = [shrubOliveMat, shrubSageMat, shrubSunMat];
  const addShrubCluster = (x: number, y: number, z: number, sx: number, sy: number, sz: number, mat: THREE.Material, rotY: number) => {
    const m = new THREE.Mesh(campusCanopyGeo, mat);
    m.position.set(x, y, z);
    m.scale.set(sx, sy, sz);
    m.rotation.y = rotY;
    m.castShadow = true;
    m.receiveShadow = true;
    m.userData.__skipAnimeOutline = true;
    group.add(m);
  };
  for (const side of [-1, 1]) {
    const bedCX = side * 10.4;
    const bedCZ = -3.12;
    const bedLen = 12.6;
    const bedD = 0.96;
    // Low concrete planter border framing soil mulch (flush against building plinth Z=-3.60, seated on apron Y=0.095)
    batch.addBox(bedLen - 0.24, 0.14, bedD - 0.12, soilMulchMat, bedCX, 0.095 + 0.07, bedCZ - 0.06);
    batch.addBox(bedLen, 0.18, 0.12, wallTrimMat, bedCX, 0.095 + 0.09, bedCZ + bedD * 0.5 - 0.06);
    batch.addBox(0.12, 0.18, bedD - 0.12, wallTrimMat, bedCX - bedLen * 0.5 + 0.06, 0.095 + 0.09, bedCZ - 0.06);
    batch.addBox(0.12, 0.18, bedD - 0.12, wallTrimMat, bedCX + bedLen * 0.5 - 0.06, 0.095 + 0.09, bedCZ - 0.06);

    // Dense lower & upper overlapping organic leaf clusters (trimmed natural silhouette, zero box edges!)
    const baseCount = 16;
    for (let i = 0; i < baseCount; i++) {
      const t = i / (baseCount - 1);
      const jitter = Math.sin(i * 2.3 + side * 1.7);
      const sx = side * (4.55 + t * 11.7) + jitter * 0.08;
      const sz = bedCZ + Math.cos(i * 1.9 + side) * 0.14;
      const baseScale = 0.44 + ((i * 7 + (side > 0 ? 3 : 0)) % 5) * 0.032;
      addShrubCluster(
        sx,
        0.52 + (i % 3) * 0.04,
        sz,
        baseScale * 1.18,
        baseScale * 0.78,
        baseScale * 0.96,
        shrubMats[(i + (side > 0 ? 1 : 0)) % 3],
        i * 1.37 + side * 0.8
      );
      if (i < baseCount - 1) {
        const tx = side * (4.55 + (t + 0.5 / (baseCount - 1)) * 11.7) - jitter * 0.06;
        const tz = bedCZ - Math.sin(i * 2.1 + side * 0.9) * 0.12;
        const topScale = 0.34 + ((i * 5 + (side > 0 ? 2 : 1)) % 4) * 0.03;
        addShrubCluster(
          tx,
          0.74 + ((i + 1) % 3) * 0.04,
          tz,
          topScale * 1.14,
          topScale * 0.72,
          topScale * 0.92,
          shrubMats[(i + 2 + (side > 0 ? 0 : 1)) % 3],
          i * 2.09 + 0.5
        );
      }
    }
  }
  // Low manicured west garden turf bed with organic shrubs flanking the swing (keeps swing 100% clear)
  batch.addBox(1.2, 0.06, 11.5, lawnDarkMat, -19.5, 0.09, 6.2);
  for (let i = 0; i < 6; i++) {
    const gz = i < 3 ? 1.2 + i * 1.1 : 9.4 + (i - 3) * 0.95;
    addShrubCluster(
      -19.55 + Math.sin(i * 2.1) * 0.14,
      0.46 + (i % 2) * 0.06,
      gz,
      0.52,
      0.42,
      0.56,
      shrubMats[i % 3],
      i * 1.5
    );
  }

  // Perimeter & courtyard trees (verified clear of building walls, pool fence, walkways & main gate!)
  const treeSpots: Array<[number, number, number]> = [
    [-19.2, -9.0, 1.10],
    [-19.2, -2.6, 1.02],
    [-19.2, 2.2, 0.95],
    [-19.2, 11.4, 1.10],
    [-15.8, 12.2, 0.94],
    [-11.4, 12.2, 0.94],
    [10.2, 12.2, 0.96],
    [19.5, -11.4, 1.04],
    [19.5, -5.2, 0.98],
  ];
  treeSpots.forEach(([tx, tz, ts], idx) => {
    addCampusTree(tx, tz, ts, idx);
  });

  // Gently Moving Swing tucked cleanly in the West Garden Nook (keeps C3_6 beat intact without cluttering field!)
  const swX = -19.0;
  const swZ = 6.8;
  const swingBlue = mats.toon('#5d8eb8', 'schoolSwingBlueRef');
  batch.addCylinder(0.045, 0.045, 2.9, 6, swingBlue, swX - 0.55, 1.42, swZ - 1.1, 0, 0, -0.2);
  batch.addCylinder(0.045, 0.045, 2.9, 6, swingBlue, swX + 0.55, 1.42, swZ - 1.1, 0, 0, 0.2);
  batch.addCylinder(0.045, 0.045, 2.9, 6, swingBlue, swX - 0.55, 1.42, swZ + 1.1, 0, 0, -0.2);
  batch.addCylinder(0.045, 0.045, 2.9, 6, swingBlue, swX + 0.55, 1.42, swZ + 1.1, 0, 0, 0.2);
  batch.addCylinder(0.05, 0.05, 2.35, 6, swingBlue, swX, 2.8, swZ, Math.PI * 0.5, 0, 0);

  const movingSwingPivot = new THREE.Group();
  movingSwingPivot.position.set(swX, 2.78, swZ);
  const seatMesh = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.06, 0.48), woodMat);
  seatMesh.position.set(0, -2.1, 0);
  movingSwingPivot.add(seatMesh);
  for (const cz of [-0.18, 0.18]) {
    const chain = new THREE.Mesh(new THREE.BoxGeometry(0.024, 2.1, 0.024), metalRailMat);
    chain.position.set(0, -1.05, cz);
    movingSwingPivot.add(chain);
  }
  group.add(movingSwingPivot);

  group.add(batch.build(mats, true, true));
  applyAnimeCelShadingToSubtree(group, undefined, { addOutlines: true });

  return {
    group,
    localColliders,
    update: (dt: number, elapsed: number) => {
      // Gentle eerie swing sway
      movingSwingPivot.rotation.z = Math.sin(elapsed * 1.65) * 0.22;
      // Smooth clock hands
      minHandPivot.rotation.z = -elapsed * 0.04;
      hourHandPivot.rotation.z = -Math.PI * 0.35 - elapsed * 0.0033;
      // Smooth wrought-iron gate swing
      const targetSwing = gateOpen ? 1.38 : 0.0;
      gateSwing += (targetSwing - gateSwing) * Math.min(1, dt * 6.0);
      leftGatePivot.rotation.y = gateSwing;
      rightGatePivot.rotation.y = -gateSwing;
    },
    getGateWorldPos: () => {
      group.updateMatrixWorld(true);
      return group.localToWorld(new THREE.Vector3(gateLocalX, 1.15, gateLocalZ));
    },
    getFrontDoorWorldPos: () => {
      group.updateMatrixWorld(true);
      return group.localToWorld(new THREE.Vector3(0, 1.25, towerFrontZ + 1.55));
    },
    toggleGate: () => {
      gateOpen = !gateOpen;
      return gateOpen;
    },
    isGateOpen: () => gateOpen,
    getCompareRefCameraPose: (worldOrigin?: THREE.Vector3) => {
      const o = worldOrigin ?? group.getWorldPosition(new THREE.Vector3());
      const position = new THREE.Vector3(o.x, o.y + 6.2, o.z + 25.5);
      return {
        position,
        pos: position,
        lookAt: new THREE.Vector3(o.x, o.y + 6.5, o.z - 8.5),
        fov: 48,
      };
    },
    dispose: () => {
      tex.dispose();
      crosswalkWearTex.dispose();
      tireTrackTex.dispose();
      curbDustTex.dispose();
      schoolyardSoil.map.dispose();
      schoolyardSoil.bumpMap.dispose();
      extClockDialTex.dispose();
      rainStreakTex.dispose();
      for (const t of classroomDepthTextures) t.dispose();
      clockRecessAOTex.dispose();
      clockGlassSheenTex.dispose();
      windowFadeTex.dispose();
      gateBarGeo.dispose();
      gateRailGeo.dispose();
      apronGeo.dispose();
      stripeGeo.dispose();
      pillarShadowGeo.dispose();
      apronSeamGeo.dispose();
      curbDustGeo.dispose();
      tireTrackGeo.dispose();
      scuffGeo.dispose();
      for (const g of porticoStepGeos) g.dispose();
      for (const g of windowFadeGeos) g.dispose();
      for (const g of rainStreakGeos) g.dispose();
      for (const g of windowDepthGeos) g.dispose();
      for (const g of fixtureConduitGeos) g.dispose();
      campusCanopyGeo.dispose();
      clockCollarGeo.dispose();
      clockScrewGeo.dispose();
      clockBarrelGeo.dispose();
      clockDiscGeo.dispose();
      clockRecessAOGeo.dispose();
      clockShadowGeo.dispose();
      clockInnerTrimGeo.dispose();
      clockBezelGeo.dispose();
      clockGlassGeo.dispose();
      clockGlassSheenGeo.dispose();
      clockGlassRimGeo.dispose();
      hourHandGeo.dispose();
      minHandGeo.dispose();
      clockWasherGeo.dispose();
      clockHubGeo.dispose();
      clockHubCapGeo.dispose();
      dsPipeGeo.dispose();
      dsCollarGeo.dispose();
      dsStrapArmGeo.dispose();
      dsWallPlateGeo.dispose();
      dsHopperGeo.dispose();
      dsHopperNeckGeo.dispose();
      dsElbowGeo.dispose();
      dsBootCuffGeo.dispose();
      dsSplashBlockGeo.dispose();
      dsSplashShadowGeo.dispose();
      wallCreamMat.dispose();
      wallTrimMat.dispose();
      wallSplashSkirtMat.dispose();
      sillDripMat.dispose();
      roofSlabMat.dispose();
      fieldDirtMat.dispose();
      crosswalkPaintMat.dispose();
      tireTrackMat.dispose();
      curbDustMat.dispose();
      doorSteelFrameMat.dispose();
      doorKickSteelMat.dispose();
      porticoSoffitMat.dispose();
      clockBezelMat.dispose();
      clockInnerTrimMat.dispose();
      clockShadowRingMat.dispose();
      clockRecessAOMat.dispose();
      clockFaceMat.dispose();
      clockGlassMat.dispose();
      clockGlassSheenMat.dispose();
      clockGlassRimMat.dispose();
      clockHandMat.dispose();
      clockHardwareMat.dispose();
      clockWasherMat.dispose();
      rainStreakMat.dispose();
      rainStreakSoftMat.dispose();
      downspoutMat.dispose();
      downspoutStrapMat.dispose();
      paHornMat.dispose();
      paHornInnerMat.dispose();
      utilityBoxMat.dispose();
      utilityBoxDoorMat.dispose();
      fireAlarmRedMat.dispose();
      lobbyCeilingGlowMat.dispose();
      contactShadowMat.dispose();
      scuffMat.dispose();
      soilMulchMat.dispose();
      shrubOliveMat.dispose();
      shrubSageMat.dispose();
      shrubSunMat.dispose();
      extGlassMat.dispose();
      stairWindowGlassMat.dispose();
      for (const m of classroomDepthMats) m.dispose();
      extInteriorDarkMat.dispose();
      extInteriorCoolMat.dispose();
      extInteriorDimMat.dispose();
      extInteriorWarmMat.dispose();
      extInteriorWarmSoftMat.dispose();
      extInteriorUnlitMat.dispose();
      extCurtainMat.dispose();
      extBlindFadeMat.dispose();
      extAlumFrameMat.dispose();
      extChromeMat.dispose();
      if (poolWaterMat instanceof THREE.MeshStandardMaterial) poolWaterMat.dispose();
    },
  };
}
