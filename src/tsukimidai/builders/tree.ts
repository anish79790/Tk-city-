import * as THREE from 'three';
import { MaterialLibrary } from '../materials';

export type TreeVariant = 'round' | 'pine' | 'cherry';

interface InstanceTransform {
  x: number;
  y: number;
  z: number;
  sx: number;
  sy: number;
  sz: number;
  ry: number;
}

/** Merge multiple BufferGeometries (positions + normals + uvs) into one instanced-ready geometry. */
function mergeSimpleGeos(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  let cursor = 0;

  for (const raw of geos) {
    const g = raw.index ? raw : raw.toNonIndexed();
    if (!g.getAttribute('normal')) g.computeVertexNormals();
    const pos = g.getAttribute('position');
    const norm = g.getAttribute('normal');
    const uv = g.getAttribute('uv');
    for (let i = 0; i < pos.count; i++) {
      positions.push(pos.getX(i), pos.getY(i), pos.getZ(i));
      normals.push(norm.getX(i), norm.getY(i), norm.getZ(i));
      uvs.push(uv ? uv.getX(i) : 0.5, uv ? uv.getY(i) : 0.5);
    }
    if (g.index) {
      const idx = g.index;
      for (let i = 0; i < idx.count; i++) {
        indices.push(cursor + idx.getX(i));
      }
    } else {
      for (let i = 0; i < pos.count; i++) {
        indices.push(cursor + i);
      }
    }
    cursor += pos.count;
    raw.dispose();
  }

  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  out.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  out.setIndex(indices);
  out.computeBoundingSphere();
  return out;
}

/** Root-flared tapered trunk with 4 forked branches reaching seamlessly into the foliage crown! */
function createBranchedTrunkGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  // Main bole normalized from y = -0.5 to y = +0.5 (plus upper branches reaching up to +0.86!)
  const bolePts = [
    new THREE.Vector2(1.42, -0.50),
    new THREE.Vector2(1.12, -0.34),
    new THREE.Vector2(0.92, -0.05),
    new THREE.Vector2(0.76, 0.28),
    new THREE.Vector2(0.56, 0.56),
  ];
  parts.push(new THREE.LatheGeometry(bolePts, 10));

  // 4 forked angled branches extending upward & outward into the canopy so trunk & leaves connect seamlessly
  for (let b = 0; b < 4; b++) {
    const ang = b * (Math.PI * 0.5) + 0.45;
    const br = new THREE.CylinderGeometry(0.24, 0.48, 0.62, 7);
    br.translate(0, 0.28, 0);
    br.rotateZ(0.58);
    br.rotateY(ang);
    br.translate(0, 0.26 + (b % 2) * 0.08, 0);
    parts.push(br);
  }
  return mergeSimpleGeos(parts);
}

/** Sculpted organic bumpy foliage cluster (zero smooth geometric spheres!) */
function createOrganicCanopyGeometry(detail = 2, bumpAmp = 0.16): THREE.BufferGeometry {
  const geo = new THREE.IcosahedronGeometry(1.0, detail);
  const pos = geo.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const n1 = Math.sin(x * 3.8 + y * 2.7) * Math.cos(z * 3.4 - y * 2.1);
    const n2 = Math.sin(x * 7.2 - z * 6.5 + y * 5.3) * 0.45;
    const disp = 1.0 + (n1 * 0.65 + n2 * 0.35) * bumpAmp;
    // Slightly fuller base & softer rounded top like natural Japanese zelkova/camphor foliage
    const yShape = y < 0 ? y * 0.88 : y * 1.04;
    pos.setXYZ(i, x * disp, yShape * disp, z * disp);
  }
  geo.computeVertexNormals();
  return geo;
}

/** Layered ruffled pine/cedar tier geometry (organic drooping needle boughs, zero flat cones!) */
function createLayeredPineTierGeometry(): THREE.BufferGeometry {
  const geo = new THREE.ConeGeometry(1.0, 1.0, 12, 3);
  const pos = geo.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const r = Math.hypot(x, z);
    if (r > 0.05) {
      const ang = Math.atan2(z, x);
      const bough = 1.0 + Math.sin(ang * 6.0 + y * 2.5) * 0.14;
      const droop = y < -0.1 ? -Math.abs(Math.sin(ang * 6.0)) * 0.08 : 0;
      pos.setXYZ(i, x * bough, y + droop, z * bough);
    }
  }
  geo.computeVertexNormals();
  return geo;
}

/** Procedural furrowed bark texture for all town/forest trees */
function createTreeBarkTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  ctx.fillStyle = '#6b4e38';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 48; i++) {
    const x = (i / 48) * 256;
    ctx.strokeStyle = i % 3 === 0 ? 'rgba(34, 22, 14, 0.48)' : i % 3 === 1 ? 'rgba(130, 102, 74, 0.34)' : 'rgba(62, 46, 32, 0.38)';
    ctx.lineWidth = 2.5 + (i % 4) * 1.4;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    for (let y = 0; y <= 256; y += 32) {
      ctx.lineTo(x + Math.sin(y * 0.05 + i) * 4, y);
    }
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

/** Deterministic pseudo-random value in [0, 1) for reproducible procedural textures */
function seededRand(seed: number): number {
  const s = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function parseHexRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const full = clean.length === 3 ? clean.replace(/(.)/g, '$1$1') : clean;
  const n = parseInt(full, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function mixRgb(
  a: [number, number, number],
  b: [number, number, number],
  t: number
): [number, number, number] {
  const k = Math.max(0, Math.min(1, t));
  return [
    Math.round(a[0] + (b[0] - a[0]) * k),
    Math.round(a[1] + (b[1] - a[1]) * k),
    Math.round(a[2] + (b[2] - a[2]) * k),
  ];
}

function rgbStr(rgb: [number, number, number], alpha = 1): string {
  return alpha >= 1
    ? `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`
    : `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${alpha.toFixed(3)})`;
}

/** Draw a callback wrapped across tile edges so CanvasTexture repeats seamlessly */
function drawWrapped(
  ctx: CanvasRenderingContext2D,
  size: number,
  x: number,
  y: number,
  margin: number,
  draw: (ox: number, oy: number) => void
): void {
  const dxs = [0];
  const dys = [0];
  if (x < margin) dxs.push(size);
  else if (x > size - margin) dxs.push(-size);
  if (y < margin) dys.push(size);
  else if (y > size - margin) dys.push(-size);
  for (const dx of dxs) {
    for (const dy of dys) {
      ctx.save();
      ctx.translate(x + dx, y + dy);
      draw(x + dx, y + dy);
      ctx.restore();
    }
  }
}

type FoliageStyle = 'leaf' | 'needle' | 'petal';

/** Procedural layered Japanese botanical canopy texture (seamless, no flat polka dots) */
function createDappledFoliageTexture(
  baseHex: string,
  darkHex: string,
  lightHex: string,
  style: FoliageStyle = 'leaf'
): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  if (!ctx) return null;

  const base = parseHexRgb(baseHex);
  const dark = parseHexRgb(darkHex);
  const light = parseHexRgb(lightHex);
  const deepShadow = mixRgb(dark, [14, 18, 12], 0.34);
  const midLow = mixRgb(dark, base, 0.48);
  const midHigh = mixRgb(base, light, 0.42);
  const warmTip = mixRgb(light, [238, 226, 188], style === 'petal' ? 0.14 : 0.18);

  // Rich shaded under-canopy ground fill so gaps between leaves stay deep and organic
  ctx.fillStyle = rgbStr(mixRgb(dark, base, 0.35));
  ctx.fillRect(0, 0, size, size);

  // Pass 1: Soft mottled macro-depth clouds simulating inner branch cavities & layered boughs
  for (let i = 0; i < 46; i++) {
    const x = seededRand(i * 3.1 + 1.3) * size;
    const y = seededRand(i * 3.7 + 7.9) * size;
    const r = 46 + seededRand(i * 5.3 + 2.1) * 76;
    const tone = i % 3 === 0 ? deepShadow : i % 3 === 1 ? base : dark;
    const alpha = i % 3 === 0 ? 0.44 : 0.28;
    drawWrapped(ctx, size, x, y, r, () => {
      const grad = ctx.createRadialGradient(0, 0, r * 0.08, 0, 0, r);
      grad.addColorStop(0, rgbStr(tone, alpha));
      grad.addColorStop(1, rgbStr(tone, 0));
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  const drawLeafBlade = (len: number, wid: number, veinColor: string | null) => {
    ctx.beginPath();
    ctx.moveTo(-len * 0.45, 0);
    ctx.quadraticCurveTo(-len * 0.05, -wid, len * 0.55, 0);
    ctx.quadraticCurveTo(-len * 0.05, wid, -len * 0.45, 0);
    ctx.closePath();
    ctx.fill();
    if (veinColor) {
      ctx.strokeStyle = veinColor;
      ctx.lineWidth = Math.max(0.7, wid * 0.14);
      ctx.beginPath();
      ctx.moveTo(-len * 0.38, 0);
      ctx.lineTo(len * 0.42, 0);
      ctx.stroke();
    }
  };

  const drawNeedleTuft = (len: number, count: number, width: number) => {
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    for (let k = 0; k < count; k++) {
      const frac = count === 1 ? 0 : k / (count - 1) - 0.5;
      const a = frac * 1.15;
      const l = len * (0.76 + Math.cos(frac * 2.2) * 0.24);
      ctx.beginPath();
      ctx.moveTo(-len * 0.18, 0);
      ctx.lineTo(Math.cos(a) * l, Math.sin(a) * l);
      ctx.stroke();
    }
  };

  const drawPetalCluster = (rad: number, count: number) => {
    for (let k = 0; k < count; k++) {
      const a = (k / count) * Math.PI * 2;
      ctx.save();
      ctx.rotate(a);
      ctx.translate(rad * 0.46, 0);
      ctx.beginPath();
      ctx.moveTo(-rad * 0.42, 0);
      ctx.bezierCurveTo(-rad * 0.12, -rad * 0.44, rad * 0.52, -rad * 0.36, rad * 0.52, 0);
      ctx.bezierCurveTo(rad * 0.52, rad * 0.36, -rad * 0.12, rad * 0.44, -rad * 0.42, 0);
      ctx.fill();
      ctx.restore();
    }
  };

  // Helper to paint a layered cluster pass with organic tonal jitter & soft alpha
  const paintLayer = (
    layerSeed: number,
    clusters: number,
    leavesPerCluster: number,
    minLen: number,
    maxLen: number,
    paletteA: [number, number, number],
    paletteB: [number, number, number],
    alphaMin: number,
    alphaMax: number,
    sunPocketOnly: boolean,
    withVein: boolean
  ) => {
    for (let i = 0; i < clusters; i++) {
      const cx = seededRand(layerSeed + i * 11.3) * size;
      const cy = seededRand(layerSeed + i * 17.9 + 4.1) * size;

      // Natural dappled sunlit pocket mask so highlights pool organically across sub-crowns
      if (sunPocketOnly) {
        const u = (cx / size) * Math.PI * 2;
        const v = (cy / size) * Math.PI * 2;
        const pocket =
          Math.sin(u * 2.0 + 0.6) * Math.cos(v * 2.0 - 0.4) +
          Math.sin(u * 3.0 - v * 2.0 + 1.2) * 0.5;
        if (pocket < 0.08) continue;
      }

      const spread = style === 'needle' ? 18 : 22;
      const baseAng = seededRand(layerSeed + i * 23.7 + 9.2) * Math.PI * 2;
      const clusterMix = seededRand(layerSeed + i * 31.1);

      for (let j = 0; j < leavesPerCluster; j++) {
        const s = layerSeed + i * 97.3 + j * 13.7;
        const rOff = seededRand(s + 1.1) * spread;
        const aOff = baseAng + (seededRand(s + 2.3) - 0.5) * 2.4;
        const lx = ((cx + Math.cos(aOff) * rOff) % size + size) % size;
        const ly = ((cy + Math.sin(aOff) * rOff) % size + size) % size;
        const rot = aOff + (seededRand(s + 3.7) - 0.5) * 0.9;
        const len = minLen + seededRand(s + 4.9) * (maxLen - minLen);
        const wid = len * (0.34 + seededRand(s + 5.7) * 0.14);

        const col = mixRgb(paletteA, paletteB, Math.min(1, Math.max(0, clusterMix * 0.65 + seededRand(s + 6.3) * 0.35)));
        const alpha = alphaMin + seededRand(s + 7.1) * (alphaMax - alphaMin);
        const margin = maxLen + 4;

        drawWrapped(ctx, size, lx, ly, margin, () => {
          ctx.rotate(rot);
          if (style === 'needle') {
            ctx.strokeStyle = rgbStr(col, alpha);
            drawNeedleTuft(len * 0.9, 5 + (j % 3), 1.5 + seededRand(s + 8.3) * 1.1);
          } else if (style === 'petal') {
            ctx.fillStyle = rgbStr(col, alpha);
            drawPetalCluster(len * 0.42, 5);
          } else {
            ctx.fillStyle = rgbStr(col, alpha);
            const vein = withVein && j % 2 === 0 ? rgbStr(mixRgb(col, warmTip, 0.35), alpha * 0.45) : null;
            drawLeafBlade(len, wid, vein);
          }
        });
      }
    }
  };

  // Pass 2: Deep inner moss / pine / rose shadow sprigs
  paintLayer(101, 88, 5, 16, 26, deepShadow, dark, 0.55, 0.82, false, false);
  // Pass 3: Lower shadowed undergrowth foliage
  paintLayer(207, 108, 5, 14, 24, dark, midLow, 0.62, 0.88, false, false);
  // Pass 4: Muted natural midtone botanical layer
  paintLayer(319, 118, 5, 12, 22, midLow, base, 0.65, 0.90, false, style === 'leaf');
  // Pass 5: Upper olive-sage secondary layer
  paintLayer(431, 84, 4, 11, 20, base, midHigh, 0.56, 0.84, false, style === 'leaf');
  // Pass 6: Subtle warm sunlit leaf tips pooled in organic canopy pockets
  paintLayer(547, 72, 4, 10, 18, midHigh, warmTip, 0.42, 0.72, true, false);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/**
 * High-performance InstancedMesh vegetation registry.
 * Renders 600+ organic branched trees (with root-flared furrowed trunks, forked limbs
 * embedded cleanly into multi-lobe leaf-textured canopies), bushes, and flower clusters.
 */
export class VegetationRegistry {
  private readonly trunks: InstanceTransform[] = [];
  private readonly roundA: InstanceTransform[] = [];
  private readonly roundB: InstanceTransform[] = [];
  private readonly pineCones: InstanceTransform[] = [];
  private readonly cherryBlossoms: InstanceTransform[] = [];
  private readonly bushes: InstanceTransform[] = [];
  private readonly flowersPink: InstanceTransform[] = [];
  private readonly flowersYellow: InstanceTransform[] = [];
  private readonly flowersRed: InstanceTransform[] = [];

  public addTree(
    x: number,
    y: number,
    z: number,
    scale = 1.0,
    variant: TreeVariant = 'round',
    rotY = 0
  ): void {
    const s = scale;
    // Branched trunk seats inside the lower canopy core so limbs & leaves connect seamlessly
    this.trunks.push({
      x,
      y: y + 1.06 * s,
      z,
      sx: 0.23 * s,
      sy: 2.12 * s,
      sz: 0.23 * s,
      ry: rotY,
    });

    if (variant === 'round') {
      // Dense 5-lobe organic canopy enveloping upper trunk & forked limbs from every angle
      this.roundA.push({
        x,
        y: y + 2.38 * s,
        z,
        sx: 1.62 * s,
        sy: 1.36 * s,
        sz: 1.62 * s,
        ry: rotY,
      });
      const c1 = Math.cos(rotY);
      const s1 = Math.sin(rotY);
      this.roundB.push({
        x: x + c1 * 0.64 * s,
        y: y + 2.18 * s,
        z: z + s1 * 0.64 * s,
        sx: 1.08 * s,
        sy: 0.96 * s,
        sz: 1.08 * s,
        ry: rotY + 1.1,
      });
      this.roundB.push({
        x: x - c1 * 0.60 * s,
        y: y + 2.24 * s,
        z: z - s1 * 0.54 * s,
        sx: 1.04 * s,
        sy: 0.92 * s,
        sz: 1.04 * s,
        ry: rotY + 2.3,
      });
      this.roundB.push({
        x: x - s1 * 0.56 * s,
        y: y + 2.20 * s,
        z: z + c1 * 0.56 * s,
        sx: 1.02 * s,
        sy: 0.90 * s,
        sz: 1.02 * s,
        ry: rotY + 3.1,
      });
      this.roundB.push({
        x: x + s1 * 0.34 * s,
        y: y + 2.92 * s,
        z: z - c1 * 0.34 * s,
        sx: 0.98 * s,
        sy: 0.88 * s,
        sz: 0.98 * s,
        ry: rotY + 4.2,
      });
    } else if (variant === 'pine') {
      // Layered drooping-bough cedar/pine
      this.pineCones.push({ x, y: y + 2.00 * s, z, sx: 1.42 * s, sy: 1.74 * s, sz: 1.42 * s, ry: rotY });
      this.pineCones.push({ x, y: y + 2.96 * s, z, sx: 1.10 * s, sy: 1.54 * s, sz: 1.10 * s, ry: rotY + 0.5 });
      this.pineCones.push({ x, y: y + 3.82 * s, z, sx: 0.76 * s, sy: 1.22 * s, sz: 0.76 * s, ry: rotY + 1.0 });
    } else {
      // Cherry blossom tree (4 lush sakura lobes wrapping forked branches seamlessly)
      this.cherryBlossoms.push({ x, y: y + 2.42 * s, z, sx: 1.68 * s, sy: 1.36 * s, sz: 1.68 * s, ry: rotY });
      this.cherryBlossoms.push({
        x: x + 0.68 * s,
        y: y + 2.18 * s,
        z: z + 0.42 * s,
        sx: 1.16 * s,
        sy: 1.00 * s,
        sz: 1.16 * s,
        ry: rotY,
      });
      this.cherryBlossoms.push({
        x: x - 0.66 * s,
        y: y + 2.24 * s,
        z: z - 0.34 * s,
        sx: 1.12 * s,
        sy: 0.96 * s,
        sz: 1.12 * s,
        ry: rotY + 1.2,
      });
      this.cherryBlossoms.push({
        x: x - 0.16 * s,
        y: y + 2.86 * s,
        z: z + 0.28 * s,
        sx: 1.04 * s,
        sy: 0.90 * s,
        sz: 1.04 * s,
        ry: rotY + 2.4,
      });
    }
  }

  public addBush(x: number, y: number, z: number, scale = 1.0): void {
    this.bushes.push({
      x,
      y: y + 0.42 * scale,
      z,
      sx: 0.76 * scale,
      sy: 0.54 * scale,
      sz: 0.76 * scale,
      ry: (x * 1.7 + z * 2.3) % 6.28,
    });
  }

  public addExactTree(
    x: number,
    y: number,
    z: number,
    crownDiameterM: number,
    heightM: number,
    shape: 'round' | 'cone' | 'pine' | 'cherry' | 'hedge',
    trunkVisible: boolean,
    rotY = 0
  ): void {
    const rad = Math.max(0.4, crownDiameterM * 0.5);
    const h = Math.max(0.6, heightM);

    if (shape === 'hedge' || (!trunkVisible && h <= 1.35 && shape === 'round')) {
      this.bushes.push({
        x,
        y: y + h * 0.46,
        z,
        sx: rad,
        sy: h * 0.54,
        sz: rad,
        ry: rotY,
      });
      return;
    }

    if (trunkVisible) {
      const trunkH = Math.max(0.70, h * 0.44);
      this.trunks.push({
        x,
        y: y + trunkH * 0.5,
        z,
        sx: Math.max(0.12, rad * 0.14),
        sy: trunkH,
        sz: Math.max(0.12, rad * 0.14),
        ry: rotY,
      });
    }

    if (shape === 'cone' || shape === 'pine') {
      this.pineCones.push({ x, y: y + h * 0.40, z, sx: rad, sy: h * 0.62, sz: rad, ry: rotY });
      this.pineCones.push({ x, y: y + h * 0.66, z, sx: rad * 0.76, sy: h * 0.5, sz: rad * 0.76, ry: rotY + 0.6 });
      this.pineCones.push({ x, y: y + h * 0.88, z, sx: rad * 0.48, sy: h * 0.34, sz: rad * 0.48, ry: rotY + 1.2 });
    } else if (shape === 'cherry') {
      const cy = y + (trunkVisible ? h * 0.58 : h * 0.52);
      this.cherryBlossoms.push({ x, y: cy, z, sx: rad * 1.02, sy: h * 0.48, sz: rad * 1.02, ry: rotY });
      this.cherryBlossoms.push({ x: x + rad * 0.36, y: cy - h * 0.08, z: z + rad * 0.20, sx: rad * 0.72, sy: h * 0.38, sz: rad * 0.72, ry: rotY + 1.0 });
      this.cherryBlossoms.push({ x: x - rad * 0.34, y: cy - h * 0.06, z: z - rad * 0.18, sx: rad * 0.70, sy: h * 0.36, sz: rad * 0.70, ry: rotY + 2.2 });
    } else {
      const cy = y + (trunkVisible ? h * 0.58 : h * 0.5);
      const sy = trunkVisible ? h * 0.46 : h * 0.52;
      this.roundA.push({ x, y: cy, z, sx: rad * 1.02, sy, sz: rad * 1.02, ry: rotY });
      const c1 = Math.cos(rotY);
      const s1 = Math.sin(rotY);
      this.roundB.push({ x: x + c1 * rad * 0.36, y: cy - sy * 0.16, z: z + s1 * rad * 0.36, sx: rad * 0.72, sy: sy * 0.76, sz: rad * 0.72, ry: rotY + 1.1 });
      this.roundB.push({ x: x - c1 * rad * 0.34, y: cy - sy * 0.10, z: z - s1 * rad * 0.30, sx: rad * 0.68, sy: sy * 0.72, sz: rad * 0.68, ry: rotY + 2.2 });
    }
  }

  public addFlowerCluster(
    x: number,
    y: number,
    z: number,
    color: 'pink' | 'yellow' | 'red',
    scale = 1.0
  ): void {
    const item: InstanceTransform = {
      x,
      y: y + 0.22 * scale,
      z,
      sx: 0.32 * scale,
      sy: 0.26 * scale,
      sz: 0.32 * scale,
      ry: (x * 3.1 + z * 1.9) % 6.28,
    };
    if (color === 'pink') this.flowersPink.push(item);
    else if (color === 'yellow') this.flowersYellow.push(item);
    else this.flowersRed.push(item);
  }

  public build(mats: MaterialLibrary): THREE.Group {
    const group = new THREE.Group();
    const dummy = new THREE.Object3D();

    const emitInstanced = (
      geo: THREE.BufferGeometry,
      mat: THREE.Material,
      items: InstanceTransform[],
      castShadow: boolean
    ) => {
      if (items.length === 0) {
        geo.dispose();
        return;
      }
      const mesh = new THREE.InstancedMesh(geo, mat, items.length);
      mesh.castShadow = castShadow;
      mesh.receiveShadow = true;

      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        dummy.position.set(it.x, it.y, it.z);
        dummy.rotation.set(0, it.ry, 0);
        dummy.scale.set(it.sx, it.sy, it.sz);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
      group.add(mesh);
    };

    const trunkGeo = createBranchedTrunkGeometry();
    const canopyGeo = createOrganicCanopyGeometry(2, 0.17);
    const pineGeo = createLayeredPineTierGeometry();
    const flowerGeo = new THREE.DodecahedronGeometry(1.0, 0);

    const barkTex = createTreeBarkTexture();
    const trunkMat = new THREE.MeshStandardMaterial({
      color: '#7a593e',
      map: barkTex ?? undefined,
      bumpMap: barkTex ?? undefined,
      bumpScale: 0.045,
      roughness: 0.94,
      metalness: 0.0,
      envMapIntensity: 0.18,
    });
    const foliageA = { base: '#3d593a', dark: '#223422', light: '#6b7b4b' };
    const foliageB = { base: '#4d6641', dark: '#2b3e27', light: '#808e59' };
    const pineCol = { base: '#2c4532', dark: '#17271c', light: '#4d6346' };
    const cherryCol = { base: '#ddb3bf', dark: '#9f6f7e', light: '#f3dfe4' };
    const bushCol = { base: '#3b5635', dark: '#203320', light: '#687a49' };

    const foliageATex = createDappledFoliageTexture(foliageA.base, foliageA.dark, foliageA.light, 'leaf');
    const foliageBTex = createDappledFoliageTexture(foliageB.base, foliageB.dark, foliageB.light, 'leaf');
    const pineTex = createDappledFoliageTexture(pineCol.base, pineCol.dark, pineCol.light, 'needle');
    const cherryTex = createDappledFoliageTexture(cherryCol.base, cherryCol.dark, cherryCol.light, 'petal');
    const bushTex = createDappledFoliageTexture(bushCol.base, bushCol.dark, bushCol.light, 'leaf');

    const makeLeafMat = (tex: THREE.CanvasTexture | null, fallbackHex: string) =>
      new THREE.MeshStandardMaterial({
        color: tex ? '#ffffff' : fallbackHex,
        map: tex ?? undefined,
        roughness: 0.94,
        metalness: 0.0,
        envMapIntensity: 0.18,
      });

    emitInstanced(trunkGeo, trunkMat, this.trunks, true);
    emitInstanced(canopyGeo, makeLeafMat(foliageATex, foliageA.base), this.roundA, true);
    emitInstanced(canopyGeo.clone(), makeLeafMat(foliageBTex, foliageB.base), this.roundB, true);
    emitInstanced(pineGeo, makeLeafMat(pineTex, pineCol.base), this.pineCones, true);
    emitInstanced(canopyGeo.clone(), makeLeafMat(cherryTex, cherryCol.base), this.cherryBlossoms, true);
    emitInstanced(canopyGeo.clone(), makeLeafMat(bushTex, bushCol.base), this.bushes, true);
    emitInstanced(flowerGeo, mats.toon('#f285a8', 'flowerPink'), this.flowersPink, false);
    emitInstanced(flowerGeo.clone(), mats.toon('#f5d04c', 'flowerYellow'), this.flowersYellow, false);
    emitInstanced(flowerGeo.clone(), mats.toon('#e45555', 'flowerRed'), this.flowersRed, false);

    return group;
  }
}
