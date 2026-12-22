import * as THREE from 'three';
import { ColliderBox, PALETTE } from '../config';
import { MaterialLibrary } from '../materials';
import { GeometryBatcher, createCurvedLeafBladeGeometry } from './geometryUtils';

export type CompoundWallStyle = 'block' | 'brick' | 'ashlar' | 'cobble' | 'iron_stone' | 'wood' | 'hedge';

export interface WallSegmentParams {
  x1: number;
  z1: number;
  x2: number;
  z2: number;
  height?: number;
  thickness?: number;
  style?: CompoundWallStyle;
  wallColor?: string;
  addCollider?: boolean;
  /** Optional outward base dressing: 1 = (+normal), -1 = (-normal), 2 = both sides, 0 = none */
  baseGreenerySide?: 0 | 1 | -1 | 2;
}

/** Deterministic 0..1 hash for organic wall-base plant/weed placement */
function wallHash(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

/**
 * Adds a richly detailed realistic potted plant (terracotta rolled-rim pot, ceramic pot, or
 * rectangular wooden planter trough) with dark soil, slender stems, fanned arched individual
 * leaf blades, and delicate multi-petal garden flowers — ZERO blocky dodecahedrons!
 */
export function addDetailedPottedPlant(
  batcher: GeometryBatcher,
  mats: MaterialLibrary,
  opts: {
    x: number;
    z: number;
    baseY?: number;
    rotY?: number;
    scale?: number;
    seed?: number;
    variant?: 'terracotta' | 'ceramic' | 'trough';
  }
): void {
  const { x, z, baseY = 0, rotY = 0, scale = 1.0, seed = 1, variant = 'terracotta' } = opts;

  const h1 = wallHash(seed * 13.7 + 3.1);
  const h2 = wallHash(seed * 29.3 + 7.9);
  const h3 = wallHash(seed * 47.1 + 11.3);

  const potTerraMat = mats.toon('#b96643', 'potTerraStone');
  const potWarmClayMat = mats.toon('#a86e4a', 'potClayStone');
  const potGlazeCreamMat = mats.toon('#cfc2aa', 'potCreamStone');
  const potGlazeSageMat = mats.toon('#768976', 'potSageStone');
  const troughWoodMat = mats.realWoodFence('#7b573b');
  const potSoilMat = mats.toon('#473526', 'potSoilDirt');

  const leafDarkMat = mats.toonDouble('#396935');
  const leafMidMat = mats.toonDouble('#4e8742');
  const leafBrightMat = mats.toonDouble('#6ea54f');
  const stemMat = mats.toon('#426b36', 'potStemGrass');

  const bloomMats = [
    mats.toonDouble('#e88ba5'),
    mats.toonDouble('#f2e6c9'),
    mats.toonDouble('#eab94e'),
    mats.toonDouble('#d96857'),
    mats.toonDouble('#a58be0'),
  ];

  const ux = Math.cos(rotY);
  const uz = -Math.sin(rotY);

  const addLeafRosette = (cx: number, cy: number, cz: number, plantScale: number, localSeed: number) => {
    const bladeCount = 9 + Math.floor(wallHash(localSeed * 19) * 4);
    for (let i = 0; i < bladeCount; i++) {
      const hb = wallHash(localSeed * 31 + i * 17);
      const isInner = i >= bladeCount - 3;
      const ang = (i / bladeCount) * Math.PI * 2 + hb * 0.45;
      const len = (isInner ? 0.145 : 0.205 + hb * 0.065) * plantScale;
      const wid = (isInner ? 0.052 : 0.064 + hb * 0.022) * plantScale;
      const arch = (isInner ? 0.125 : 0.085 + hb * 0.045) * plantScale;
      const pitch = isInner ? -0.38 : -0.14 - hb * 0.16;
      const leafMat = isInner ? leafBrightMat : i % 3 === 0 ? leafDarkMat : leafMidMat;
      batcher.add(
        createCurvedLeafBladeGeometry(len, wid, arch),
        leafMat,
        cx,
        cy + 0.008,
        cz,
        pitch,
        ang,
        0
      );
    }

    // 2-3 delicate multi-petal flower stems rising above the leaf rosette on ~60% of pots
    if (wallHash(localSeed * 53 + 2) > 0.38) {
      const bMat = bloomMats[Math.floor(wallHash(localSeed * 71) * bloomMats.length) % bloomMats.length];
      const centerMat = mats.toon('#f2cf57', 'flowerCenterGrass');
      const stemCount = 2 + (wallHash(localSeed * 83) > 0.5 ? 1 : 0);
      for (let f = 0; f < stemCount; f++) {
        const hf = wallHash(localSeed * 97 + f * 23);
        const fa = hf * Math.PI * 2 + f * 2.1;
        const fr = (0.03 + hf * 0.045) * plantScale;
        const sh = (0.17 + hf * 0.085) * plantScale;
        const fx = cx + Math.cos(fa) * fr;
        const fz = cz + Math.sin(fa) * fr;
        batcher.addCylinder(0.005 * plantScale, 0.007 * plantScale, sh, 4, stemMat, fx, cy + sh * 0.5, fz, (hf - 0.5) * 0.2, 0, (hf - 0.5) * 0.2);

        const fy = cy + sh + 0.006;
        // 4 radiating curved tiny petals + golden pollen center
        for (let p = 0; p < 4; p++) {
          const pa = fa + (p * Math.PI) / 2;
          batcher.add(
            createCurvedLeafBladeGeometry(0.044 * plantScale, 0.032 * plantScale, 0.012 * plantScale),
            bMat,
            fx,
            fy,
            fz,
            0.22,
            pa,
            0
          );
        }
        batcher.addSphere(0.011 * plantScale, 5, 4, centerMat, fx, fy + 0.008 * plantScale, fz);
      }
    }
  };

  if (variant === 'trough') {
    // Cozy Japanese rectangular wooden / clay balcony-style planter trough (like reference left side!)
    const tw = 0.56 * scale;
    const th = 0.21 * scale;
    const td = 0.22 * scale;
    const mat = h1 > 0.45 ? troughWoodMat : potTerraMat;
    const rimMat = h1 > 0.45 ? mats.toon('#5c3f29', 'troughTrimBark') : potWarmClayMat;
    // Foot rails + main trough + rolled top rim + recessed dark soil bed
    batcher.addBox(tw - 0.06, 0.025, td - 0.04, rimMat, x, baseY + 0.0125, z, 0, rotY, 0);
    batcher.addBox(tw, th - 0.03, td, mat, x, baseY + 0.025 + (th - 0.03) * 0.5, z, 0, rotY, 0, true);
    batcher.addBox(tw + 0.035, 0.032 * scale, td + 0.035, rimMat, x, baseY + th - 0.014 * scale, z, 0, rotY, 0);
    batcher.addBox(tw - 0.04, 0.02, td - 0.04, potSoilMat, x, baseY + th - 0.006, z, 0, rotY, 0);

    // Two lush leafy clumps inside the rectangular trough
    addLeafRosette(x - ux * (tw * 0.24), baseY + th - 0.004, z - uz * (tw * 0.24), scale * 0.88, seed + 11);
    addLeafRosette(x + ux * (tw * 0.24), baseY + th - 0.004, z + uz * (tw * 0.24), scale * 0.82, seed + 29);
  } else {
    // Classic tapered Japanese terracotta or glazed ceramic pot with saucer + rolled lip + domed soil
    const potH = (variant === 'ceramic' ? 0.25 : 0.22) * scale;
    const topR = (variant === 'ceramic' ? 0.132 : 0.128) * scale;
    const botR = topR * 0.68;
    const potMat =
      variant === 'ceramic'
        ? h2 > 0.5
          ? potGlazeCreamMat
          : potGlazeSageMat
        : h2 > 0.45
          ? potTerraMat
          : potWarmClayMat;

    // Matching base saucer dish
    batcher.addCylinder(topR * 0.86, topR * 0.78, 0.024 * scale, 10, potMat, x, baseY + 0.012 * scale, z);
    // Tapered pot body
    batcher.addCylinder(topR, botR, potH, 10, potMat, x, baseY + 0.018 * scale + potH * 0.5, z, 0, 0, 0, true);
    // Rolled top rim collar + decorative mid-ring
    batcher.addCylinder(topR * 1.11, topR * 1.04, 0.042 * scale, 10, potMat, x, baseY + 0.018 * scale + potH - 0.016 * scale, z);
    // Slightly domed dark potting soil
    batcher.addCylinder(topR * 0.90, topR * 0.96, 0.022 * scale, 8, potSoilMat, x, baseY + 0.018 * scale + potH + 0.002, z);

    addLeafRosette(x, baseY + 0.018 * scale + potH + 0.005, z, scale * (0.95 + h3 * 0.2), seed + 5);
  }
}

/**
 * Places realistic Japanese potted plants (gamle & wooden troughs) and subtle grass/weed tufts
 * cleanly OUTSIDE compound walls (with strict clearance from wall faces, pilasters, and corners
 * so zero pots ever clip half-inside walls). Strictly non-colliding.
 */
export function addWallBaseGreeneryAndPots(
  batcher: GeometryBatcher,
  mats: MaterialLibrary,
  opts: {
    x1: number;
    z1: number;
    x2: number;
    z2: number;
    baseY?: number;
    thickness?: number;
    /** +1 uses outward normal (-dz/len, +dx/len), -1 uses opposite, 2 dresses both sides */
    side?: 1 | -1 | 2;
  }
): void {
  const { x1, z1, x2, z2, baseY = 0, thickness = 0.24, side = 1 } = opts;
  const dx = x2 - x1;
  const dz = z2 - z1;
  const len = Math.hypot(dx, dz);
  if (len < 1.8) return;

  const ux = dx / len;
  const uz = dz / len;
  const nx = -uz;
  const nz = ux;
  const rotY = -Math.atan2(dz, dx);

  const weedMatA = mats.toonDouble('#527c3d');
  const weedMatB = mats.toonDouble('#68914d');
  const weedMatDry = mats.toonDouble('#7f9354');

  const sides: Array<1 | -1> = side === 2 ? [1, -1] : [side];
  const baseSeed = Math.round(x1 * 13.7 + z1 * 29.3 + x2 * 7.1 + z2 * 19.9);

  // Pilaster positions along the wall (must keep pots strictly clear of protruding pillars!)
  const pillarCount = Math.floor(len / 4.2);
  const pillarDists: number[] = [];
  for (let i = 1; i < pillarCount; i++) {
    pillarDists.push((i / pillarCount) * len);
  }
  const nearPillar = (d: number) => pillarDists.some((pd) => Math.abs(d - pd) < 0.56);

  for (const s of sides) {
    const outX = nx * s;
    const outZ = nz * s;

    // 1. Subtle low individual grass-blade tufts hugging the concrete curb seam
    const weedSpacing = 1.28;
    const weedCount = Math.floor((len - 0.9) / weedSpacing);
    for (let i = 0; i <= weedCount; i++) {
      const h1 = wallHash(baseSeed + i * 17.3 + s * 53);
      if (h1 < 0.28) continue;
      const dist = 0.55 + (i + (h1 - 0.5) * 0.45) * weedSpacing;
      if (dist < 0.48 || dist > len - 0.48 || nearPillar(dist)) continue;

      const h2 = wallHash(baseSeed + i * 31.1 + s * 11);
      const off = thickness * 0.5 + 0.08 + h2 * 0.05;
      const wx = x1 + ux * dist + outX * off;
      const wz = z1 + uz * dist + outZ * off;
      const wMat = h2 < 0.42 ? weedMatA : h2 < 0.78 ? weedMatB : weedMatDry;

      const bladeCount = h1 > 0.65 ? 4 : 3;
      for (let b = 0; b < bladeCount; b++) {
        const hb = wallHash(baseSeed + i * 47 + b * 19 + s * 7);
        const blen = 0.09 + hb * 0.085;
        const bwid = 0.024 + hb * 0.014;
        const bang = rotY + (b - 1.5) * 0.72 + (hb - 0.5) * 0.4 + (s < 0 ? Math.PI : 0);
        batcher.add(
          createCurvedLeafBladeGeometry(blen, bwid, 0.055 + hb * 0.04),
          wMat,
          wx + ux * ((b - 1) * 0.03),
          baseY + 0.005,
          wz + uz * ((b - 1) * 0.03),
          -0.25,
          bang,
          0
        );
      }
    }

    // 2. Realistic potted plants & wooden troughs placed cleanly OUTSIDE the wall (ZERO clipping!)
    const potStart = 1.15;
    const potEnd = len - 1.15;
    if (potEnd > potStart) {
      let cursor = potStart + wallHash(baseSeed + s * 91) * 0.9;
      let pIdx = 0;
      while (cursor <= potEnd) {
        if (nearPillar(cursor)) {
          cursor += 0.75;
          continue;
        }
        const hp = wallHash(baseSeed + pIdx * 43.7 + s * 29);
        const hp2 = wallHash(baseSeed + pIdx * 71.3 + s * 13);
        const potScale = 0.88 + hp * 0.24;
        const variant: 'terracotta' | 'ceramic' | 'trough' =
          hp2 > 0.72 && cursor > potStart + 0.35 && cursor < potEnd - 0.35
            ? 'trough'
            : hp2 > 0.36
              ? 'terracotta'
              : 'ceramic';

        // Strict outward clearance: wall half-thickness + pot radius + 12cm air gap (never embeds in wall!)
        const potFootprintHalf = variant === 'trough' ? 0.135 * potScale : 0.15 * potScale;
        const potOffset = thickness * 0.5 + potFootprintHalf + 0.12;

        const px = x1 + ux * cursor + outX * potOffset;
        const pz = z1 + uz * cursor + outZ * potOffset;

        addDetailedPottedPlant(batcher, mats, {
          x: px,
          z: pz,
          baseY,
          rotY,
          scale: potScale,
          seed: baseSeed + pIdx * 37 + s * 13,
          variant,
        });

        // Cozy smaller companion pot next to single pots (still strictly outside wall!)
        if (variant !== 'trough' && hp > 0.58 && cursor + 0.42 <= potEnd && !nearPillar(cursor + 0.36)) {
          const cScale = 0.72;
          const cOffset = thickness * 0.5 + 0.145 * cScale + 0.12;
          addDetailedPottedPlant(batcher, mats, {
            x: x1 + ux * (cursor + 0.36) + outX * cOffset,
            z: z1 + uz * (cursor + 0.36) + outZ * cOffset,
            baseY,
            rotY,
            scale: cScale,
            seed: baseSeed + pIdx * 61 + s * 23,
            variant: 'terracotta',
          });
        }

        cursor += 3.1 + wallHash(baseSeed + pIdx * 59.1 + s * 17) * 1.9;
        pIdx++;
      }
    }
  }
}

/**
 * Adds a detailed, ultra-matte Japanese residential boundary wall segment between (x1, z1) and (x2, z2):
 * supports unique styles ('block', 'brick', 'ashlar', 'cobble', 'iron_stone', 'wood', 'hedge') with
 * bump-mapped individual bricks/stones/cedar planks, 3D plinths, coping slabs, and pilasters.
 */
export function addWallSegment(
  batcher: GeometryBatcher,
  mats: MaterialLibrary,
  params: WallSegmentParams,
  colliders?: ColliderBox[]
): void {
  const {
    x1,
    z1,
    x2,
    z2,
    height = 1.68,
    thickness = 0.24,
    style = 'block',
    wallColor = PALETTE.blockWall,
    addCollider = true,
    baseGreenerySide = 0,
  } = params;

  const dx = x2 - x1;
  const dz = z2 - z1;
  const len = Math.hypot(dx, dz);
  if (len < 0.25) return;

  const cx = (x1 + x2) * 0.5;
  const cz = (z1 + z2) * 0.5;
  const rotY = -Math.atan2(dz, dx);

  if (style === 'block') {
    const blockMat = mats.boundaryMasonry('concrete_block', wallColor);
    const capMat = mats.toon('#bdb3a0', 'wallCapStone');
    const plinthMat = mats.toon('#9e9688', 'wallPlinthStone');

    const plinthH = 0.16;
    const bodyH = Math.max(0.4, height - plinthH - 0.08);
    // Raised matte stone plinth base
    batcher.addBox(len + 0.02, plinthH, thickness + 0.04, plinthMat, cx, plinthH * 0.5, cz, 0, rotY, 0);
    // Main concrete block wall with bump-mapped recessed mortar lines
    batcher.addBox(len, bodyH, thickness, blockMat, cx, plinthH + bodyH * 0.5, cz, 0, rotY, 0, true);
    // Overhanging beveled coping cap slab
    batcher.addBox(len + 0.07, 0.08, thickness + 0.08, capMat, cx, height - 0.04, cz, 0, rotY, 0, true);

    const pillarCount = Math.floor(len / 4.2);
    for (let i = 1; i < pillarCount; i++) {
      const t = i / pillarCount;
      const px = x1 + dx * t;
      const pz = z1 + dz * t;
      batcher.addBox(0.28, height + 0.04, thickness + 0.08, blockMat, px, (height + 0.04) * 0.5, pz, 0, rotY, 0);
      batcher.addBox(0.34, 0.07, thickness + 0.14, capMat, px, height + 0.075, pz, 0, rotY, 0);
    }
  } else if (style === 'brick') {
    // Authentic Japanese warm Oya volcanic dressed stone (replaces un-Japanese red brick!)
    const oyaStoneMat = mats.boundaryMasonry('ashlar_stone', '#c4bcac');
    const capMat = mats.toon('#8a8478', 'brickCapStone');
    const plinthMat = mats.toon('#8e887d', 'brickPlinthStone');

    const plinthH = 0.22;
    const bodyH = Math.max(0.4, height - plinthH - 0.09);
    batcher.addBox(len + 0.02, plinthH, thickness + 0.05, plinthMat, cx, plinthH * 0.5, cz, 0, rotY, 0);
    batcher.addBox(len, bodyH, thickness + 0.02, oyaStoneMat, cx, plinthH + bodyH * 0.5, cz, 0, rotY, 0, true);
    batcher.addBox(len + 0.08, 0.09, thickness + 0.09, capMat, cx, height - 0.045, cz, 0, rotY, 0, true);

    const pillarCount = Math.floor(len / 4.0);
    for (let i = 1; i < pillarCount; i++) {
      const t = i / pillarCount;
      const px = x1 + dx * t;
      const pz = z1 + dz * t;
      batcher.addBox(0.32, height + 0.06, thickness + 0.1, oyaStoneMat, px, (height + 0.06) * 0.5, pz, 0, rotY, 0);
      batcher.addBox(0.38, 0.08, thickness + 0.16, capMat, px, height + 0.1, pz, 0, rotY, 0);
    }
  } else if (style === 'ashlar') {
    const ashlarMat = mats.boundaryMasonry('ashlar_stone');
    const capMat = mats.toon('#7d7a73', 'ashlarCapStone');
    const plinthH = 0.18;
    const bodyH = Math.max(0.4, height - plinthH - 0.09);
    batcher.addBox(len + 0.04, plinthH, thickness + 0.06, capMat, cx, plinthH * 0.5, cz, 0, rotY, 0);
    batcher.addBox(len, bodyH, thickness + 0.03, ashlarMat, cx, plinthH + bodyH * 0.5, cz, 0, rotY, 0, true);
    batcher.addBox(len + 0.1, 0.095, thickness + 0.11, capMat, cx, height - 0.045, cz, 0, rotY, 0, true);

    const pillarCount = Math.floor(len / 3.8);
    for (let i = 1; i < pillarCount; i++) {
      const t = i / pillarCount;
      const px = x1 + dx * t;
      const pz = z1 + dz * t;
      batcher.addBox(0.34, height + 0.08, thickness + 0.12, ashlarMat, px, (height + 0.08) * 0.5, pz, 0, rotY, 0);
      batcher.addBox(0.4, 0.08, thickness + 0.18, capMat, px, height + 0.12, pz, 0, rotY, 0);
    }
  } else if (style === 'cobble') {
    const cobbleMat = mats.boundaryMasonry('cobble_stone');
    const capMat = mats.toon('#8a8275', 'cobbleCapStone');
    const bodyH = Math.max(0.4, height - 0.09);
    batcher.addBox(len, bodyH, thickness + 0.06, cobbleMat, cx, bodyH * 0.5, cz, 0, rotY, 0, true);
    batcher.addBox(len + 0.08, 0.09, thickness + 0.13, capMat, cx, height - 0.045, cz, 0, rotY, 0, true);

    const pillarCount = Math.floor(len / 4.2);
    for (let i = 1; i < pillarCount; i++) {
      const t = i / pillarCount;
      const px = x1 + dx * t;
      const pz = z1 + dz * t;
      batcher.addBox(0.34, height + 0.05, thickness + 0.12, cobbleMat, px, (height + 0.05) * 0.5, pz, 0, rotY, 0);
      batcher.addBox(0.4, 0.075, thickness + 0.18, capMat, px, height + 0.085, pz, 0, rotY, 0);
    }
  } else if (style === 'iron_stone') {
    // Iconic Japanese dressed-stone lower boundary + dark matte forged-iron vertical fence (matches reference right side!)
    const stoneMat = mats.boundaryMasonry('ashlar_stone');
    const capMat = mats.toon('#8c8880', 'ironStoneCapStone');
    const ironMat = mats.toon('#2a2f36', 'forgedIronDark');

    const baseH = Math.max(0.76, height * 0.56);
    const fenceH = Math.max(0.45, height - baseH);

    // Lower stone wall + dressed granite coping ledge
    batcher.addBox(len, baseH - 0.07, thickness + 0.02, stoneMat, cx, (baseH - 0.07) * 0.5, cz, 0, rotY, 0, true);
    batcher.addBox(len + 0.07, 0.075, thickness + 0.09, capMat, cx, baseH - 0.032, cz, 0, rotY, 0, true);

    // Upper forged-iron horizontal rails + fine vertical pickets
    batcher.addBox(len - 0.06, 0.042, 0.048, ironMat, cx, baseH + fenceH - 0.04, cz, 0, rotY, 0);
    batcher.addBox(len - 0.06, 0.036, 0.045, ironMat, cx, baseH + 0.08, cz, 0, rotY, 0);

    const picketCount = Math.max(4, Math.floor(len / 0.16));
    for (let b = 1; b < picketCount; b++) {
      const t = b / picketCount;
      batcher.addBox(
        0.024,
        fenceH - 0.06,
        0.024,
        ironMat,
        x1 + dx * t,
        baseH + fenceH * 0.5,
        z1 + dz * t,
        0,
        rotY,
        0
      );
    }

    // Tall masonry stone piers framing the iron sections
    const pierCount = Math.max(2, Math.floor(len / 3.6) + 1);
    for (let i = 0; i < pierCount; i++) {
      const t = i / (pierCount - 1);
      const px = x1 + dx * t;
      const pz = z1 + dz * t;
      batcher.addBox(0.32, height + 0.06, thickness + 0.1, stoneMat, px, (height + 0.06) * 0.5, pz, 0, rotY, 0, true);
      batcher.addBox(0.38, 0.075, thickness + 0.16, capMat, px, height + 0.095, pz, 0, rotY, 0);
    }
  } else if (style === 'wood') {
    // Authentic weathered Japanese cedar vertical plank fence on stone curb with posts, rails & rain-cap
    const woodMat = mats.realWoodFence('#865f40');
    const postMat = mats.realWoodFence('#5d402a');
    const stoneCurbMat = mats.boundaryMasonry('ashlar_stone', '#9a948a');

    const curbH = 0.28;
    const panelH = Math.max(0.55, height - curbH - 0.07);
    batcher.addBox(len, curbH, thickness, stoneCurbMat, cx, curbH * 0.5, cz, 0, rotY, 0, true);
    batcher.addBox(len, panelH, 0.075, woodMat, cx, curbH + panelH * 0.5, cz, 0, rotY, 0, true);
    // Horizontal cedar structural stringer rails (adds crisp 3D shadow depth)
    batcher.addBox(len, 0.065, 0.11, postMat, cx, curbH + 0.18, cz, 0, rotY, 0);
    batcher.addBox(len, 0.065, 0.11, postMat, cx, curbH + panelH - 0.18, cz, 0, rotY, 0);
    // Overhanging wooden rain-cap rooflet along top of fence
    batcher.addBox(len + 0.08, 0.075, 0.18, postMat, cx, height - 0.035, cz, 0, rotY, 0, true);

    const posts = Math.max(2, Math.floor(len / 2.1) + 1);
    for (let i = 0; i < posts; i++) {
      const t = i / (posts - 1);
      const px = x1 + dx * t;
      const pz = z1 + dz * t;
      batcher.addBox(0.125, height + 0.04, 0.14, postMat, px, (height + 0.04) * 0.5, pz, 0, rotY, 0);
    }
  } else {
    // Lush trimmed leafy hedge on dressed stone curb with layered natural foliage texture
    const curbMat = mats.boundaryMasonry('ashlar_stone', '#a49e92');
    const hedgeMat = mats.foliageLeaves('#437d3a', '#295628', '#68a64d', 'hedgeFoliage');
    batcher.addBox(len, 0.30, 0.34, curbMat, cx, 0.15, cz, 0, rotY, 0, true);
    batcher.addBox(len, height - 0.28, 0.48, hedgeMat, cx, 0.30 + (height - 0.28) * 0.5, cz, 0, rotY, 0, true);
    // Subtle leafy crown tufts along top edge to break straight geometric line
    const tufts = Math.max(2, Math.floor(len / 1.1));
    for (let i = 0; i < tufts; i++) {
      const t = (i + 0.5) / tufts;
      const tx = x1 + dx * t;
      const tz = z1 + dz * t;
      const hT = wallHash(tx * 11 + tz * 23);
      batcher.add(
        createCurvedLeafBladeGeometry(0.24, 0.14, 0.12),
        mats.toonDouble(hT > 0.5 ? '#5c9646' : '#437939'),
        tx,
        height - 0.02,
        tz,
        -0.3,
        rotY + hT * 6.28,
        0
      );
    }
  }

  if (baseGreenerySide !== 0) {
    addWallBaseGreeneryAndPots(batcher, mats, {
      x1,
      z1,
      x2,
      z2,
      baseY: 0,
      thickness: style === 'hedge' ? 0.48 : style === 'ashlar' || style === 'cobble' ? thickness + 0.08 : thickness + 0.04,
      side: baseGreenerySide,
    });
  }

  if (addCollider && colliders) {
    const pad = thickness * 0.5 + 0.15;
    colliders.push({
      minX: Math.min(x1, x2) - pad,
      maxX: Math.max(x1, x2) + pad,
      minY: 0,
      maxY: height,
      minZ: Math.min(z1, z2) - pad,
      maxZ: Math.max(z1, z2) + pad,
    });
  }
}

/**
 * Adds a compound perimeter wall around a centered rectangle with one gate opening.
 * Dresses the street/gate-facing side with potted plants so pots never clip into adjacent neighbor walls.
 */
export function addCompoundPerimeter(
  batcher: GeometryBatcher,
  mats: MaterialLibrary,
  opts: {
    cx: number;
    cz: number;
    w: number;
    d: number;
    height: number;
    gateSide: 'pz' | 'nz' | 'px' | 'nx';
    gateOffset?: number;
    gateWidth?: number;
    style?: CompoundWallStyle;
    ironGate?: boolean;
    addMailbox?: boolean;
    colliders?: ColliderBox[];
  }
): void {
  const {
    cx,
    cz,
    w,
    d,
    height,
    gateSide,
    gateOffset = 0,
    gateWidth = 2.0,
    style = 'block',
    ironGate = false,
    addMailbox = true,
    colliders,
  } = opts;

  const x0 = cx - w * 0.5;
  const x1 = cx + w * 0.5;
  const z0 = cz - d * 0.5;
  const z1 = cz + d * 0.5;

  const addSideWithOptionalGate = (
    ax: number,
    az: number,
    bx: number,
    bz: number,
    hasGate: boolean
  ) => {
    if (!hasGate) {
      // Interior/side compound walls skip external pots so nothing clips into adjacent compounds
      addWallSegment(batcher, mats, { x1: ax, z1: az, x2: bx, z2: bz, height, style, baseGreenerySide: 0 }, colliders);
      return;
    }
    const len = Math.hypot(bx - ax, bz - az);
    const ux = (bx - ax) / len;
    const uz = (bz - az) / len;
    const mid = len * 0.5 + gateOffset;
    const gStart = Math.max(0.45, mid - gateWidth * 0.5);
    const gEnd = Math.min(len - 0.45, mid + gateWidth * 0.5);

    if (gStart > 0.35) {
      addWallSegment(
        batcher,
        mats,
        { x1: ax, z1: az, x2: ax + ux * gStart, z2: az + uz * gStart, height, style, baseGreenerySide: 1 },
        colliders
      );
    }
    if (len - gEnd > 0.35) {
      addWallSegment(
        batcher,
        mats,
        { x1: ax + ux * gEnd, z1: az + uz * gEnd, x2: bx, z2: bz, height, style, baseGreenerySide: 1 },
        colliders
      );
    }

    // Two detailed masonry/wood gate pillars matching the compound's unique boundary style
    const p1x = ax + ux * gStart;
    const p1z = az + uz * gStart;
    const p2x = ax + ux * gEnd;
    const p2z = az + uz * gEnd;
    const pillarMat =
      style === 'brick'
        ? mats.boundaryMasonry('ashlar_stone', '#c4bcac')
        : style === 'ashlar' || style === 'iron_stone'
          ? mats.boundaryMasonry('ashlar_stone')
          : style === 'cobble'
            ? mats.boundaryMasonry('cobble_stone')
            : style === 'wood'
              ? mats.realWoodFence('#5e412b')
              : mats.boundaryMasonry('concrete_block', PALETTE.blockWall);
    const capMat = mats.toon('#8f887b', 'gateCapStone');
    const pillarW = ironGate ? 0.44 : 0.34;
    const pillarH = height + (ironGate ? 0.36 : 0.16);
    batcher.addBox(pillarW, pillarH, pillarW, pillarMat, p1x, pillarH * 0.5, p1z, 0, 0, 0, true);
    batcher.addBox(pillarW, pillarH, pillarW, pillarMat, p2x, pillarH * 0.5, p2z, 0, 0, 0, true);

    // Beveled stone pillar caps
    batcher.addBox(pillarW + 0.08, 0.075, pillarW + 0.08, capMat, p1x, pillarH + 0.038, p1z);
    batcher.addBox(pillarW + 0.08, 0.075, pillarW + 0.08, capMat, p2x, pillarH + 0.038, p2z);

    // Outward normal for nameplate & mailbox placement (strictly outside pillar face)
    const outX = -uz;
    const outZ = ux;
    const rotY = -Math.atan2(bz - az, bx - ax);
    const faceDist = pillarW * 0.5 + 0.025;
    batcher.addBox(
      0.24,
      0.11,
      0.03,
      mats.toon('#efe7d6', 'wallTrimStone'),
      p1x + outX * faceDist,
      Math.min(1.38, pillarH * 0.74),
      p1z + outZ * faceDist,
      0,
      rotY,
      0
    );

    if (addMailbox) {
      const mMat = mats.toon(style === 'wood' ? '#3d5a47' : '#c94338', 'mailbox');
      batcher.addBox(
        0.24,
        0.34,
        0.16,
        mMat,
        p2x + outX * (pillarW * 0.5 + 0.08),
        Math.min(1.22, height * 0.72),
        p2z + outZ * (pillarW * 0.5 + 0.08),
        0,
        rotY,
        0
      );
    }

    if (ironGate) {
      const ironMat = mats.toon('#2a2f36', 'ironGate');
      const gx = (p1x + p2x) * 0.5;
      const gz = (p1z + p2z) * 0.5;
      const gw = gateWidth - 0.36;
      batcher.addBox(gw, 0.07, 0.055, ironMat, gx, height * 0.86, gz, 0, rotY, 0);
      batcher.addBox(gw, 0.07, 0.055, ironMat, gx, 0.26, gz, 0, rotY, 0);
      const bars = Math.max(5, Math.floor(gw / 0.22));
      for (let b = 0; b <= bars; b++) {
        const bt = (b / bars - 0.5) * gw;
        batcher.addBox(0.04, height * 0.88, 0.04, ironMat, gx + ux * bt, height * 0.48, gz + uz * bt, 0, rotY, 0);
      }
    }
  };

  addSideWithOptionalGate(x0, z1, x1, z1, gateSide === 'pz');
  addSideWithOptionalGate(x1, z0, x0, z0, gateSide === 'nz');
  addSideWithOptionalGate(x1, z1, x1, z0, gateSide === 'px');
  addSideWithOptionalGate(x0, z0, x0, z1, gateSide === 'nx');
}
