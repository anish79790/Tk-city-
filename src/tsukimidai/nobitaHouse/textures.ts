import * as THREE from 'three';
import { QualityPreset } from '../main';

export type NobitaTextureKey =
  | 'tatami'
  | 'ceilingWood'
  | 'plasterCream'
  | 'plasterSage'
  | 'plasterMamaSage'
  | 'plasterMint'
  | 'outdoorStucco'
  | 'woodFloor'
  | 'genkanTile'
  | 'bathTile'
  | 'fusumaNobita'
  | 'fusumaOrange'
  | 'fusumaCreamYellow'
  | 'woodDark'
  | 'woodPine'
  | 'woodSideboard'
  | 'concreteBlockDiamond'
  | 'coralRoof'
  | 'curtainGreen'
  | 'curtainTeal'
  | 'zabutonBlue'
  | 'zabutonPurple'
  | 'windowGlassRefl'
  | 'bookSpineAtlas'
  | 'calendar'
  | 'clockFace'
  | 'newspaper'
  | 'rugPattern'
  | 'artworkWatercolor'
  | 'artworkLandscape'
  | 'artworkMeadow'
  | 'artworkHarbor'
  | 'nameplate'
  | 'louverWood'
  | 'tileGrout'
  | 'enamelGloss'
  | 'woodGrainWear'
  | 'brushedMetal'
  | 'fabricWeave'
  | 'rubberMat';

export interface TextureSlotMeta {
  slot: NobitaTextureKey;
  label: string;
  /** Physical size of one texture tile in meters (width, height) */
  tileW: number;
  tileH: number;
  roughness: number;
  metalness: number;
  bumpScale?: number;
  /** Optional base64 data URI override if external asset sheets A-D are embedded */
  embeddedDataUri?: string;
}

/**
 * TEXTURE_MANIFEST maps every architectural & prop texture slot to its physical tile
 * dimensions, PBR roughness/bump settings, and optional base64 sheet override
 * (automatically falls back to high-detail procedural canvas textures).
 */
export const TEXTURE_MANIFEST: Record<NobitaTextureKey, TextureSlotMeta> = {
  tatami: { slot: 'tatami', label: 'Woven Tatami Mat (1.82x0.91m)', tileW: 1.82, tileH: 0.91, roughness: 0.88, metalness: 0.0, bumpScale: 0.014 },
  ceilingWood: { slot: 'ceilingWood', label: 'Tan Wooden Ceiling Boards', tileW: 0.8, tileH: 0.8, roughness: 0.72, metalness: 0.0, bumpScale: 0.01 },
  plasterCream: { slot: 'plasterCream', label: 'Cream Plaster Wall (#f2e8c8)', tileW: 1.0, tileH: 1.0, roughness: 0.9, metalness: 0.0, bumpScale: 0.008 },
  plasterSage: { slot: 'plasterSage', label: 'Sage-Green Plaster (#d0dcb0)', tileW: 1.0, tileH: 1.0, roughness: 0.9, metalness: 0.0, bumpScale: 0.008 },
  plasterMamaSage: { slot: 'plasterMamaSage', label: 'Mama Room Sage Wall (#a9c28a)', tileW: 1.0, tileH: 1.0, roughness: 0.9, metalness: 0.0, bumpScale: 0.008 },
  plasterMint: { slot: 'plasterMint', label: 'Mint-Green Plaster (#bfe3d6)', tileW: 1.0, tileH: 1.0, roughness: 0.88, metalness: 0.0, bumpScale: 0.008 },
  outdoorStucco: { slot: 'outdoorStucco', label: 'Cream Outdoor Stucco (#efe3c4)', tileW: 2.0, tileH: 2.0, roughness: 0.92, metalness: 0.0, bumpScale: 0.015 },
  woodFloor: { slot: 'woodFloor', label: 'Warm Wood Plank Floor (#c9904f)', tileW: 1.0, tileH: 1.0, roughness: 0.56, metalness: 0.0, bumpScale: 0.012 },
  genkanTile: { slot: 'genkanTile', label: 'Blue-Grey Genkan Grid Tile', tileW: 0.8, tileH: 0.8, roughness: 0.48, metalness: 0.05, bumpScale: 0.01 },
  bathTile: { slot: 'bathTile', label: 'Showa Sky-Blue Ceramic Bath Tile', tileW: 0.9, tileH: 0.9, roughness: 0.24, metalness: 0.06, bumpScale: 0.014 },
  fusumaNobita: { slot: 'fusumaNobita', label: 'Nobita Oshiire Fusuma Panel', tileW: 0.91, tileH: 1.8, roughness: 0.86, metalness: 0.0 },
  fusumaOrange: { slot: 'fusumaOrange', label: 'Orange-Pink Fusuma Door', tileW: 0.9, tileH: 1.8, roughness: 0.84, metalness: 0.0 },
  fusumaCreamYellow: { slot: 'fusumaCreamYellow', label: 'Cream & Yellow Fusuma', tileW: 0.9, tileH: 1.8, roughness: 0.85, metalness: 0.0 },
  woodDark: { slot: 'woodDark', label: 'Dark Red-Brown Wood Grain', tileW: 0.6, tileH: 0.6, roughness: 0.52, metalness: 0.0, bumpScale: 0.01 },
  woodPine: { slot: 'woodPine', label: 'Light Pine Desk Wood (#e8d49a)', tileW: 0.6, tileH: 0.6, roughness: 0.58, metalness: 0.0, bumpScale: 0.008 },
  woodSideboard: { slot: 'woodSideboard', label: 'Warm Sideboard Wood (#c98f5a)', tileW: 0.6, tileH: 0.6, roughness: 0.5, metalness: 0.0, bumpScale: 0.009 },
  concreteBlockDiamond: { slot: 'concreteBlockDiamond', label: 'Concrete Blocks w/ Diamond Cutout', tileW: 1.2, tileH: 1.2, roughness: 0.95, metalness: 0.0, bumpScale: 0.024 },
  coralRoof: { slot: 'coralRoof', label: 'Coral-Red Standing-Seam Roof', tileW: 1.4, tileH: 1.4, roughness: 0.64, metalness: 0.11, bumpScale: 0.022 },
  curtainGreen: { slot: 'curtainGreen', label: 'Green Curtain Fabric Folds', tileW: 0.8, tileH: 1.2, roughness: 0.88, metalness: 0.0, bumpScale: 0.014 },
  curtainTeal: { slot: 'curtainTeal', label: 'Teal Curtain Fabric Folds', tileW: 0.8, tileH: 1.8, roughness: 0.86, metalness: 0.0, bumpScale: 0.014 },
  zabutonBlue: { slot: 'zabutonBlue', label: 'Light Blue Zabuton Fabric', tileW: 0.6, tileH: 0.6, roughness: 0.9, metalness: 0.0 },
  zabutonPurple: { slot: 'zabutonPurple', label: 'Purple Zabuton Fabric', tileW: 0.6, tileH: 0.6, roughness: 0.9, metalness: 0.0 },
  windowGlassRefl: { slot: 'windowGlassRefl', label: 'Anime Glass w/ White Diagonal Streaks', tileW: 1.0, tileH: 1.0, roughness: 0.14, metalness: 0.1 },
  bookSpineAtlas: { slot: 'bookSpineAtlas', label: 'Colorful Book Spine Atlas', tileW: 1.0, tileH: 1.0, roughness: 0.68, metalness: 0.0 },
  calendar: { slot: 'calendar', label: 'Wall Calendar (Purple Header)', tileW: 0.42, tileH: 0.56, roughness: 0.85, metalness: 0.0 },
  clockFace: { slot: 'clockFace', label: 'Square Wall Clock Face', tileW: 0.34, tileH: 0.34, roughness: 0.38, metalness: 0.0 },
  newspaper: { slot: 'newspaper', label: 'Japanese Newspaper Page', tileW: 0.36, tileH: 0.28, roughness: 0.92, metalness: 0.0 },
  rugPattern: { slot: 'rugPattern', label: 'Red-Cream Patterned Rug (3.0x2.2m)', tileW: 3.0, tileH: 2.2, roughness: 0.92, metalness: 0.0, bumpScale: 0.012 },
  artworkWatercolor: { slot: 'artworkWatercolor', label: 'Framed Pastel Watercolor', tileW: 0.7, tileH: 0.5, roughness: 0.72, metalness: 0.0 },
  artworkLandscape: { slot: 'artworkLandscape', label: 'Framed Mountain Landscape', tileW: 0.5, tileH: 0.4, roughness: 0.72, metalness: 0.0 },
  artworkMeadow: { slot: 'artworkMeadow', label: 'Framed Sunny Meadow Art', tileW: 0.5, tileH: 0.4, roughness: 0.72, metalness: 0.0 },
  artworkHarbor: { slot: 'artworkHarbor', label: 'Framed Blue Harbor Art', tileW: 0.45, tileH: 0.55, roughness: 0.72, metalness: 0.0 },
  nameplate: { slot: 'nameplate', label: 'Nobi Gate Nameplate (野比)', tileW: 0.24, tileH: 0.12, roughness: 0.4, metalness: 0.05 },
  louverWood: { slot: 'louverWood', label: 'Tan Wooden Amado Louvre Shutter', tileW: 0.7, tileH: 1.2, roughness: 0.72, metalness: 0.0, bumpScale: 0.02 },
  tileGrout: { slot: 'tileGrout', label: 'Ceramic Tile & Grout Lines', tileW: 0.6, tileH: 0.6, roughness: 0.22, metalness: 0.04, bumpScale: 0.016 },
  enamelGloss: { slot: 'enamelGloss', label: 'Glossy Appliance Enamel', tileW: 0.8, tileH: 0.8, roughness: 0.16, metalness: 0.08, bumpScale: 0.004 },
  woodGrainWear: { slot: 'woodGrainWear', label: 'Worn Showa Oak Wood Grain', tileW: 0.5, tileH: 0.5, roughness: 0.52, metalness: 0.0, bumpScale: 0.012 },
  brushedMetal: { slot: 'brushedMetal', label: 'Brushed Stainless Steel', tileW: 0.5, tileH: 0.5, roughness: 0.28, metalness: 0.84, bumpScale: 0.008 },
  fabricWeave: { slot: 'fabricWeave', label: 'Woven Cotton Fabric', tileW: 0.35, tileH: 0.35, roughness: 0.9, metalness: 0.0, bumpScale: 0.014 },
  rubberMat: { slot: 'rubberMat', label: 'Textured Anti-Slip Rubber', tileW: 0.4, tileH: 0.4, roughness: 0.86, metalness: 0.02, bumpScale: 0.016 },
};

function isMobileTouchDevice(): boolean {
  if (typeof window === 'undefined') return false;
  return Boolean(
    window.matchMedia?.('(pointer: coarse)').matches ||
    (typeof navigator !== 'undefined' && (navigator.maxTouchPoints ?? 0) > 0)
  );
}

function resolutionForQuality(quality: QualityPreset): number {
  if (quality === 'low') return 256;
  if (quality === 'medium') return isMobileTouchDevice() ? 384 : 512;
  // On Android/mobile touch screens, 512px per 0.6-1.8m tile stays razor-sharp while cutting texture RAM/VRAM by 75%
  return isMobileTouchDevice() ? 512 : 1024;
}

function hash2(x: number, y: number): number {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263);
  n = (n ^ (n >>> 13)) * 1274126177;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function drawPlaster(ctx: CanvasRenderingContext2D, s: number, baseHex: string, stains = false): void {
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, s, s);
  const step = Math.max(2, Math.floor(s / 128));
  for (let i = 0; i < 1600; i++) {
    const x = Math.floor(hash2(i, 11) * s);
    const y = Math.floor(hash2(i, 29) * s);
    const r = step + Math.floor(hash2(i, 47) * step * 3);
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,252,242,0.08)' : 'rgba(78,62,42,0.05)';
    ctx.fillRect(x, y, r, r);
  }
  if (stains) {
    // Subtle anime weathering/rain streaks beneath eaves & near foundation
    const topGrad = ctx.createLinearGradient(0, 0, 0, s * 0.28);
    topGrad.addColorStop(0, 'rgba(116, 98, 72, 0.18)');
    topGrad.addColorStop(1, 'rgba(116, 98, 72, 0)');
    ctx.fillStyle = topGrad;
    ctx.fillRect(0, 0, s, s * 0.28);

    // Subtle dampness along lower foundation band
    const botGrad = ctx.createLinearGradient(0, s * 0.78, 0, s);
    botGrad.addColorStop(0, 'rgba(84, 82, 66, 0)');
    botGrad.addColorStop(1, 'rgba(78, 82, 62, 0.14)');
    ctx.fillStyle = botGrad;
    ctx.fillRect(0, s * 0.78, s, s * 0.22);

    for (let i = 0; i < 18; i++) {
      const sx = hash2(i, 71) * s;
      const sy = hash2(i, 83) * s * 0.36;
      const sw = s * (0.01 + hash2(i, 97) * 0.028);
      const sh = s * (0.14 + hash2(i, 103) * 0.32);
      const g = ctx.createLinearGradient(sx, sy, sx, sy + sh);
      g.addColorStop(0, `rgba(114, 96, 70, ${0.08 + hash2(i, 113) * 0.06})`);
      g.addColorStop(1, 'rgba(114, 96, 70, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(sx, sy, sw, sh);
    }

    // Fine mineral stucco aggregate speckle
    const dotSize = Math.max(1, s / 512);
    for (let i = 0; i < 1400; i++) {
      const x = hash2(i, 131) * s;
      const y = hash2(i, 149) * s;
      ctx.fillStyle =
        i % 3 === 0 ? 'rgba(255,250,238,0.11)' : 'rgba(86,74,58,0.08)';
      ctx.fillRect(x, y, dotSize, dotSize);
    }
  }
}

function drawWoodGrain(
  ctx: CanvasRenderingContext2D,
  s: number,
  baseHex: string,
  grainHex: string,
  planks = 0
): void {
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, s, s);

  // Subtle plank tint variation
  if (planks > 0) {
    const pw = s / planks;
    for (let p = 0; p < planks; p++) {
      const alpha = (hash2(p, 5) - 0.5) * 0.08;
      ctx.fillStyle = alpha > 0 ? `rgba(255,245,220,${alpha})` : `rgba(45,25,10,${-alpha})`;
      ctx.fillRect(p * pw, 0, pw, s);
    }
  }

  // Flowing fine wood grain fibers
  ctx.strokeStyle = grainHex;
  ctx.lineWidth = Math.max(1, s / 256);
  const strands = Math.floor(s * 0.28);
  for (let i = 0; i < strands; i++) {
    const x0 = (i / strands) * s;
    ctx.globalAlpha = 0.08 + hash2(i, 19) * 0.14;
    ctx.beginPath();
    ctx.moveTo(x0, 0);
    for (let y = 0; y <= s; y += s / 8) {
      const wob = Math.sin(y * 0.025 + i * 1.3) * (s * 0.008);
      ctx.lineTo(x0 + wob, y);
    }
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  if (planks > 0) {
    const pw = s / planks;
    ctx.strokeStyle = 'rgba(54, 34, 18, 0.42)';
    ctx.lineWidth = Math.max(1.2, s / 220);
    for (let p = 0; p <= planks; p++) {
      const x = p * pw;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, s);
      ctx.stroke();
      // Staggered horizontal butt joint
      const jy = ((p * 0.37 + 0.18) % 1) * s;
      ctx.beginPath();
      ctx.moveTo(x, jy);
      ctx.lineTo(x + pw, jy);
      ctx.stroke();
    }
  }
}

function drawCanvasForSlot(slot: NobitaTextureKey, size: number): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(size, size);
  const s = size;

  switch (slot) {
    case 'tatami': {
      // Woven green-yellow rush mat (1.82 x 0.91 aspect -> draw full mat with top/bottom dark green heri)
      ctx.fillStyle = '#bcdb8b';
      ctx.fillRect(0, 0, s, s);
      // Woven horizontal & vertical igusa rush ribs
      const ribStep = Math.max(2, Math.floor(s / 140));
      for (let y = 0; y < s; y += ribStep) {
        const shade = (y / ribStep) % 2 === 0 ? 'rgba(255,252,210,0.16)' : 'rgba(65,102,42,0.12)';
        ctx.fillStyle = shade;
        ctx.fillRect(0, y, s, Math.max(1, ribStep * 0.5));
      }
      for (let x = 0; x < s; x += ribStep * 4) {
        ctx.fillStyle = 'rgba(72, 108, 48, 0.06)';
        ctx.fillRect(x, 0, Math.max(1, ribStep * 0.6), s);
      }
      // Subtle sun warmth center glow
      const glow = ctx.createRadialGradient(s * 0.5, s * 0.5, s * 0.06, s * 0.5, s * 0.5, s * 0.65);
      glow.addColorStop(0, 'rgba(246, 248, 196, 0.18)');
      glow.addColorStop(1, 'rgba(84, 128, 60, 0.08)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, s, s);

      // Dark green cloth edge bands (heri) along top & bottom edges
      const bandH = Math.max(8, Math.floor(s * 0.055));
      ctx.fillStyle = '#2d5234';
      ctx.fillRect(0, 0, s, bandH);
      ctx.fillRect(0, s - bandH, s, bandH);
      // Subtle brocade pattern on heri
      ctx.strokeStyle = 'rgba(130, 178, 118, 0.32)';
      ctx.lineWidth = Math.max(1, s / 300);
      const step = bandH * 1.1;
      for (let x = 0; x < s; x += step) {
        for (const by of [bandH * 0.5, s - bandH * 0.5]) {
          ctx.beginPath();
          ctx.moveTo(x, by - bandH * 0.25);
          ctx.lineTo(x + step * 0.5, by);
          ctx.lineTo(x, by + bandH * 0.25);
          ctx.lineTo(x - step * 0.5, by);
          ctx.closePath();
          ctx.stroke();
        }
      }
      // Thin dark ink outline on outer seam
      ctx.strokeStyle = '#1e3823';
      ctx.lineWidth = Math.max(1.5, s / 220);
      ctx.strokeRect(1, 1, s - 2, s - 2);
      break;
    }

    case 'ceilingWood': {
      drawWoodGrain(ctx, s, '#ebd39b', '#a87d45', 8);
      // Horizontal dark ceiling ribs (sao-buchi) every 4th strip
      ctx.fillStyle = '#6c4d30';
      const beamH = Math.max(5, Math.floor(s * 0.045));
      ctx.fillRect(0, s * 0.5 - beamH * 0.5, s, beamH);
      ctx.fillRect(0, 0, s, beamH * 0.5);
      ctx.fillRect(0, s - beamH * 0.5, s, beamH * 0.5);
      break;
    }

    case 'plasterCream':
      drawPlaster(ctx, s, '#f2e8c8', false);
      break;
    case 'plasterSage':
      drawPlaster(ctx, s, '#d0dcb0', false);
      break;
    case 'plasterMamaSage':
      drawPlaster(ctx, s, '#a9c28a', false);
      break;
    case 'plasterMint':
      drawPlaster(ctx, s, '#bfe3d6', false);
      break;
    case 'outdoorStucco':
      drawPlaster(ctx, s, '#efe3c4', true);
      break;

    case 'woodFloor':
      drawWoodGrain(ctx, s, '#c9904f', '#784a20', 10);
      break;

    case 'genkanTile': {
      ctx.fillStyle = '#a7b8cc';
      ctx.fillRect(0, 0, s, s);
      const cells = 4;
      const cw = s / cells;
      for (let gx = 0; gx < cells; gx++) {
        for (let gy = 0; gy < cells; gy++) {
          const v = (hash2(gx * 7, gy * 13) - 0.5) * 14;
          ctx.fillStyle = `rgb(${Math.round(167 + v)}, ${Math.round(184 + v)}, ${Math.round(204 + v)})`;
          ctx.fillRect(gx * cw + 2, gy * cw + 2, cw - 4, cw - 4);
        }
      }
      ctx.strokeStyle = '#6f7e90';
      ctx.lineWidth = Math.max(2, s / 160);
      for (let i = 0; i <= cells; i++) {
        const p = i * cw;
        ctx.beginPath();
        ctx.moveTo(p, 0);
        ctx.lineTo(p, s);
        ctx.moveTo(0, p);
        ctx.lineTo(s, p);
        ctx.stroke();
      }
      break;
    }

    case 'fusumaNobita': {
      // Exact REF4 oshiire fusuma: blue-grey border frame, cream-white paper,
      // wide orange-pink horizontal band, and two round blue-grey handle plates (hikite)
      ctx.fillStyle = '#7389a6';
      ctx.fillRect(0, 0, s, s);
      const b = Math.floor(s * 0.045);
      ctx.fillStyle = '#f3f1ea';
      ctx.fillRect(b, b, s - b * 2, s - b * 2);

      // Subtle paper fiber lines
      ctx.fillStyle = 'rgba(180,170,150,0.12)';
      for (let i = 0; i < 120; i++) {
        ctx.fillRect(b, hash2(i, 3) * s, s - b * 2, 1);
      }

      // Orange-pink horizontal band across middle-lower zone (exact REF4 height!)
      const bandTop = s * 0.44;
      const bandH = s * 0.2;
      const grad = ctx.createLinearGradient(0, bandTop, 0, bandTop + bandH);
      grad.addColorStop(0, '#efb196');
      grad.addColorStop(0.5, '#e89d82');
      grad.addColorStop(1, '#e39073');
      ctx.fillStyle = grad;
      ctx.fillRect(b, bandTop, s - b * 2, bandH);
      ctx.strokeStyle = '#8b6f64';
      ctx.lineWidth = Math.max(1.5, s / 260);
      ctx.beginPath();
      ctx.moveTo(b, bandTop);
      ctx.lineTo(s - b, bandTop);
      ctx.moveTo(b, bandTop + bandH);
      ctx.lineTo(s - b, bandTop + bandH);
      ctx.stroke();

      // Round blue-grey handle plates on both left and right edges (REF4)
      for (const hx of [s * 0.14, s * 0.86]) {
        const hy = bandTop + bandH * 0.5;
        const r = s * 0.042;
        ctx.fillStyle = '#60738c';
        ctx.beginPath();
        ctx.arc(hx, hy, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#3c4b5e';
        ctx.beginPath();
        ctx.arc(hx, hy, r * 0.62, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#333b44';
        ctx.lineWidth = Math.max(1.5, s / 280);
        ctx.beginPath();
        ctx.arc(hx, hy, r, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.strokeStyle = '#47566b';
      ctx.lineWidth = Math.max(2, s / 180);
      ctx.strokeRect(1, 1, s - 2, s - 2);
      break;
    }

    case 'fusumaOrange': {
      // Exact REF4 right-wall entrance fusuma (warm salmon/orange-pink + wood frame + round grey handle)
      ctx.fillStyle = '#a0724c';
      ctx.fillRect(0, 0, s, s);
      const b = Math.floor(s * 0.042);
      const grad = ctx.createLinearGradient(0, 0, s, s);
      grad.addColorStop(0, '#f2a586');
      grad.addColorStop(1, '#dc866a');
      ctx.fillStyle = grad;
      ctx.fillRect(b, b, s - b * 2, s - b * 2);

      // Round blue-grey pull handle on left side
      const hx = s * 0.14;
      const hy = s * 0.54;
      const r = s * 0.04;
      ctx.fillStyle = '#7e8fa6';
      ctx.beginPath();
      ctx.arc(hx, hy, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#4a5768';
      ctx.beginPath();
      ctx.arc(hx, hy, r * 0.58, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#4a3524';
      ctx.lineWidth = Math.max(2, s / 180);
      ctx.strokeRect(1, 1, s - 2, s - 2);
      break;
    }

    case 'fusumaCreamYellow': {
      // REF7 Mama's room cream + warm yellow fusuma door
      ctx.fillStyle = '#7d5a3b';
      ctx.fillRect(0, 0, s, s);
      const b = Math.floor(s * 0.042);
      ctx.fillStyle = '#ece3b2';
      ctx.fillRect(b, b, s - b * 2, s - b * 2);
      ctx.fillStyle = '#dfd188';
      ctx.fillRect(b, s * 0.62, s - b * 2, s * 0.38 - b);
      // Recessed vertical finger pull
      ctx.fillStyle = '#6c5338';
      ctx.fillRect(s * 0.11, s * 0.48, s * 0.04, s * 0.12);
      break;
    }

    case 'woodDark':
      drawWoodGrain(ctx, s, '#6d442d', '#3e2314', 0);
      break;
    case 'woodPine':
      drawWoodGrain(ctx, s, '#e8d49a', '#b89858', 0);
      break;
    case 'woodSideboard':
      drawWoodGrain(ctx, s, '#c98f5a', '#8c5a2c', 0);
      break;

    case 'concreteBlockDiamond': {
      // 3 columns (0.4m each = 1.2m) x 6 rows (0.2m each = 1.2m)
      // Aged 1990s poured Japanese concrete blocks with recessed hollow diamond breeze block (sukashi)
      const cols = 3;
      const rows = 6;
      const bw = s / cols;
      const bh = s / rows;
      const mortarW = Math.max(2.5, s / 150);
      const pad = mortarW * 0.56;
      const dotPx = Math.max(1, s / 512);

      // Recessed weathered warm-grey mortar bed base
      ctx.fillStyle = '#9c9284';
      ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 420; i++) {
        const mx = hash2(i, 307) * s;
        const my = hash2(i, 313) * s;
        const mr = (2 + hash2(i, 317) * 5) * dotPx;
        ctx.fillStyle = i % 2 === 0 ? 'rgba(72,66,58,0.18)' : 'rgba(186,178,164,0.14)';
        ctx.fillRect(mx, my, mr, mr);
      }

      const drawHairlineCrack = (
        sx: number,
        sy: number,
        dx: number,
        dy: number,
        segs: number,
        seed: number,
        alpha = 0.36
      ) => {
        const pts: Array<[number, number]> = [[sx, sy]];
        let px = sx;
        let py = sy;
        for (let k = 1; k <= segs; k++) {
          const jitterX = (hash2(seed + k * 13, 19) - 0.5) * (s * 0.014);
          const jitterY = (hash2(seed + k * 23, 29) - 0.5) * (s * 0.014);
          px += dx / segs + jitterX;
          py += dy / segs + jitterY;
          pts.push([px, py]);
        }
        // Subtle sunlit lip next to crack
        ctx.strokeStyle = `rgba(232,226,214,${alpha * 0.55})`;
        ctx.lineWidth = Math.max(0.9, s / 700);
        ctx.beginPath();
        ctx.moveTo(pts[0][0] + dotPx * 0.8, pts[0][1] + dotPx * 0.8);
        for (let k = 1; k < pts.length; k++) ctx.lineTo(pts[k][0] + dotPx * 0.8, pts[k][1] + dotPx * 0.8);
        ctx.stroke();

        // Hairline fissure
        ctx.strokeStyle = `rgba(64,58,50,${alpha})`;
        ctx.lineWidth = Math.max(0.8, s / 720);
        ctx.beginPath();
        ctx.moveTo(pts[0][0], pts[0][1]);
        for (let k = 1; k < pts.length; k++) ctx.lineTo(pts[k][0], pts[k][1]);
        ctx.stroke();
      };

      for (let r = 0; r < rows; r++) {
        const y = r * bh;
        for (let col = 0; col < cols; col++) {
          const x = col * bw;
          const bx = x + pad;
          const by = y + pad;
          const bww = bw - pad * 2;
          const bhh = bh - pad * 2;

          // Aged warm grey-beige cast concrete tone with subtle per-block shift
          const v = (hash2(col * 11, r * 17) - 0.5) * 18;
          const wShift = (hash2(col * 23, r * 29) - 0.5) * 5;
          const cr = Math.round(209 + v + wShift * 0.5);
          const cg = Math.round(200 + v + wShift * 0.2);
          const cb = Math.round(186 + v - wShift * 0.6);

          const faceGrad = ctx.createLinearGradient(0, by, 0, by + bhh);
          faceGrad.addColorStop(0, `rgb(${Math.min(242, cr + 7)}, ${Math.min(236, cg + 6)}, ${Math.min(224, cb + 5)})`);
          faceGrad.addColorStop(0.55, `rgb(${cr}, ${cg}, ${cb})`);
          faceGrad.addColorStop(1, `rgb(${Math.max(120, cr - 10)}, ${Math.max(115, cg - 10)}, ${Math.max(106, cb - 9)})`);
          ctx.fillStyle = faceGrad;
          ctx.fillRect(bx, by, bww, bhh);

          // Mottled internal moisture & dry-concrete patina patches
          for (let p = 0; p < 3; p++) {
            const pcx = bx + hash2(col * 17 + p, r * 37) * bww;
            const pcy = by + hash2(col * 41 + p, r * 53) * bhh;
            const pr = bhh * (0.28 + hash2(p, col * 19 + r * 7) * 0.48);
            const pg = ctx.createRadialGradient(pcx, pcy, pr * 0.08, pcx, pcy, pr);
            const isLight = p % 2 === 1;
            pg.addColorStop(
              0,
              isLight ? 'rgba(232,226,214,0.08)' : 'rgba(92,86,74,0.10)'
            );
            pg.addColorStop(1, 'rgba(92,86,74,0)');
            ctx.fillStyle = pg;
            ctx.fillRect(bx, by, bww, bhh);
          }

          // Soft chamfered concrete edges (sunlit top lip, shaded bottom underside, soft side bevels)
          const topBev = Math.max(2, bhh * 0.085);
          const topBevG = ctx.createLinearGradient(0, by, 0, by + topBev);
          topBevG.addColorStop(0, 'rgba(244,238,226,0.28)');
          topBevG.addColorStop(1, 'rgba(244,238,226,0)');
          ctx.fillStyle = topBevG;
          ctx.fillRect(bx, by, bww, topBev);

          const botBev = Math.max(2, bhh * 0.11);
          const botBevG = ctx.createLinearGradient(0, by + bhh - botBev, 0, by + bhh);
          botBevG.addColorStop(0, 'rgba(72,66,58,0)');
          botBevG.addColorStop(1, 'rgba(66,60,52,0.26)');
          ctx.fillStyle = botBevG;
          ctx.fillRect(bx, by + bhh - botBev, bww, botBev);

          // Soft mortar joint bleed around block perimeter
          const sideBleed = Math.max(2, bww * 0.045);
          const lbG = ctx.createLinearGradient(bx, 0, bx + sideBleed, 0);
          lbG.addColorStop(0, 'rgba(108,100,88,0.22)');
          lbG.addColorStop(1, 'rgba(108,100,88,0)');
          ctx.fillStyle = lbG;
          ctx.fillRect(bx, by, sideBleed, bhh);
          const rbG = ctx.createLinearGradient(bx + bww - sideBleed, 0, bx + bww, 0);
          rbG.addColorStop(0, 'rgba(108,100,88,0)');
          rbG.addColorStop(1, 'rgba(108,100,88,0.24)');
          ctx.fillStyle = rbG;
          ctx.fillRect(bx + bww - sideBleed, by, sideBleed, bhh);

          // Fine multi-scale mineral aggregate speckle & cast-concrete air-void pinholes
          const grainCount = s >= 512 ? 170 : 85;
          for (let k = 0; k < grainCount; k++) {
            const gx = bx + hash2(k * 7 + col, r * 31 + col * 3) * bww;
            const gy = by + hash2(k * 13 + r, col * 41 + r * 5) * bhh;
            const gs = (hash2(k, col * 19 + r * 29) > 0.78 ? 1.8 : 1.0) * dotPx;
            const pick = hash2(k * 3, r * 59 + col * 71);
            if (pick < 0.45) {
              ctx.fillStyle = `rgba(74,68,58,${0.08 + pick * 0.18})`;
            } else if (pick < 0.75) {
              ctx.fillStyle = 'rgba(130,119,102,0.11)';
            } else {
              ctx.fillStyle = 'rgba(242,236,225,0.16)';
            }
            ctx.fillRect(gx, gy, gs, gs);
          }

          // Subtle air-void pinholes typical of poured concrete blocks
          for (let h = 0; h < 10; h++) {
            const hx = bx + (0.06 + hash2(h * 17, col * 53 + r * 11) * 0.88) * bww;
            const hy = by + (0.1 + hash2(h * 29, r * 67 + col * 19) * 0.8) * bhh;
            const hr = (0.7 + hash2(h, col + r * 9) * 0.9) * dotPx;
            ctx.fillStyle = 'rgba(68,62,54,0.26)';
            ctx.beginPath();
            ctx.arc(hx, hy, hr, 0, Math.PI * 2);
            ctx.fill();
          }

          // Occasional subtle efflorescence smudge near top/bottom mortar edge
          if (hash2(col * 47, r * 61) > 0.68) {
            const ex = bx + hash2(col * 13, r * 73) * bww * 0.75;
            const eg = ctx.createRadialGradient(ex, by + bhh * 0.12, 1, ex, by + bhh * 0.12, bhh * 0.34);
            eg.addColorStop(0, 'rgba(236,232,222,0.12)');
            eg.addColorStop(1, 'rgba(236,232,222,0)');
            ctx.fillStyle = eg;
            ctx.fillRect(bx, by, bww, bhh * 0.55);
          }

          // Occasional delicate hairline concrete shrinkage crack
          if (hash2(col * 37, r * 43) > 0.74) {
            const fromTop = hash2(col * 5, r * 7) > 0.5;
            const csx = bx + bww * (0.18 + hash2(col * 19, r * 23) * 0.64);
            const csy = fromTop ? by + 1 : by + bhh - 1;
            const cdx = (hash2(col * 29, r * 31) - 0.5) * bww * 0.22;
            const cdy = (fromTop ? 1 : -1) * bhh * (0.34 + hash2(col * 11, r * 47) * 0.3);
            drawHairlineCrack(csx, csy, cdx, cdy, 5, r * 101 + col * 17, 0.30);
          }

          // Bottom course (r === rows - 1): realistic recessed cast-concrete hollow diamond breeze block (col === 1)
          if (r === rows - 1 && col === 1) {
            const ox = bx + bww * 0.085;
            const oy = by + bhh * 0.125;
            const ow = bww * 0.83;
            const oh = bhh * 0.75;
            const cx = ox + ow * 0.5;
            const cy = oy + oh * 0.5;
            const rx = ow * 0.5;
            const ry = oh * 0.5;
            const wallDepth = Math.max(4, Math.min(ow, oh) * 0.13);

            // Recessed dusty dark hollow cavity background (no flat pure black!)
            const cavBg = ctx.createLinearGradient(0, oy, 0, oy + oh);
            cavBg.addColorStop(0, '#24221f');
            cavBg.addColorStop(0.45, '#312e2a');
            cavBg.addColorStop(0.85, '#3d3a35');
            cavBg.addColorStop(1, '#34312d');
            ctx.fillStyle = cavBg;
            ctx.fillRect(ox, oy, ow, oh);

            // Outer recessed concrete inner-wall bevels framing the hollow opening
            // Top overhang wall (shaded facing downward)
            ctx.fillStyle = '#5c554c';
            ctx.beginPath();
            ctx.moveTo(ox, oy);
            ctx.lineTo(ox + ow, oy);
            ctx.lineTo(ox + ow - wallDepth * 0.9, oy + wallDepth);
            ctx.lineTo(ox + wallDepth * 0.9, oy + wallDepth);
            ctx.closePath();
            ctx.fill();

            // Bottom inner sill (lit catching sunlight!)
            const sillG = ctx.createLinearGradient(0, oy + oh - wallDepth, 0, oy + oh);
            sillG.addColorStop(0, '#a89f90');
            sillG.addColorStop(0.45, '#cbc2b2');
            sillG.addColorStop(1, '#b6ac9c');
            ctx.fillStyle = sillG;
            ctx.beginPath();
            ctx.moveTo(ox, oy + oh);
            ctx.lineTo(ox + ow, oy + oh);
            ctx.lineTo(ox + ow - wallDepth * 0.9, oy + oh - wallDepth);
            ctx.lineTo(ox + wallDepth * 0.9, oy + oh - wallDepth);
            ctx.closePath();
            ctx.fill();

            // Left inner return wall (catches grazing sky/sun bounce)
            ctx.fillStyle = '#8b8275';
            ctx.beginPath();
            ctx.moveTo(ox, oy);
            ctx.lineTo(ox + wallDepth * 0.9, oy + wallDepth);
            ctx.lineTo(ox + wallDepth * 0.9, oy + oh - wallDepth);
            ctx.lineTo(ox, oy + oh);
            ctx.closePath();
            ctx.fill();

            // Right inner return wall (shaded)
            ctx.fillStyle = '#625b51';
            ctx.beginPath();
            ctx.moveTo(ox + ow, oy);
            ctx.lineTo(ox + ow - wallDepth * 0.9, oy + wallDepth);
            ctx.lineTo(ox + ow - wallDepth * 0.9, oy + oh - wallDepth);
            ctx.lineTo(ox + ow, oy + oh);
            ctx.closePath();
            ctx.fill();

            // Cast-concrete corner triangular voids sit dark inside the bevels; now cast the diamond web across the cavity
            const outerRx = rx * 0.98;
            const outerRy = ry * 1.02;
            const midRx = rx * 0.80;
            const midRy = ry * 0.82;
            const innerRx = rx * 0.54;
            const innerRy = ry * 0.53;

            // Cast bevel depth shadow beneath the outer diamond ribs (facing the 4 corner voids)
            // Outer top-left & top-right ribs face UP (lit concrete)
            ctx.fillStyle = '#d0c7b8';
            ctx.beginPath();
            ctx.moveTo(cx, cy - outerRy);
            ctx.lineTo(cx - outerRx, cy);
            ctx.lineTo(cx - midRx, cy);
            ctx.lineTo(cx, cy - midRy);
            ctx.closePath();
            ctx.fill();

            ctx.fillStyle = '#c4baa9';
            ctx.beginPath();
            ctx.moveTo(cx, cy - outerRy);
            ctx.lineTo(cx + outerRx, cy);
            ctx.lineTo(cx + midRx, cy);
            ctx.lineTo(cx, cy - midRy);
            ctx.closePath();
            ctx.fill();

            // Outer bottom-left & bottom-right ribs face DOWN (shaded concrete)
            ctx.fillStyle = '#7b7368';
            ctx.beginPath();
            ctx.moveTo(cx - outerRx, cy);
            ctx.lineTo(cx, cy + outerRy);
            ctx.lineTo(cx, cy + midRy);
            ctx.lineTo(cx - midRx, cy);
            ctx.closePath();
            ctx.fill();

            ctx.fillStyle = '#655e55';
            ctx.beginPath();
            ctx.moveTo(cx + outerRx, cy);
            ctx.lineTo(cx, cy + outerRy);
            ctx.lineTo(cx, cy + midRy);
            ctx.lineTo(cx + midRx, cy);
            ctx.closePath();
            ctx.fill();

            // Central cast-concrete diamond inner throat bevels (opposite facing!)
            // Top-left & top-right inner faces point DOWN toward cavity -> shaded
            ctx.fillStyle = '#5c554c';
            ctx.beginPath();
            ctx.moveTo(cx, cy - midRy);
            ctx.lineTo(cx - midRx, cy);
            ctx.lineTo(cx - innerRx, cy);
            ctx.lineTo(cx, cy - innerRy);
            ctx.closePath();
            ctx.fill();

            ctx.fillStyle = '#4c4740';
            ctx.beginPath();
            ctx.moveTo(cx, cy - midRy);
            ctx.lineTo(cx + midRx, cy);
            ctx.lineTo(cx + innerRx, cy);
            ctx.lineTo(cx, cy - innerRy);
            ctx.closePath();
            ctx.fill();

            // Bottom-left & bottom-right inner faces point UP -> lit weathered grey-beige catching sunlight!
            ctx.fillStyle = '#d3cab9';
            ctx.beginPath();
            ctx.moveTo(cx - midRx, cy);
            ctx.lineTo(cx, cy + midRy);
            ctx.lineTo(cx, cy + innerRy);
            ctx.lineTo(cx - innerRx, cy);
            ctx.closePath();
            ctx.fill();

            ctx.fillStyle = '#c2b9a8';
            ctx.beginPath();
            ctx.moveTo(cx + midRx, cy);
            ctx.lineTo(cx, cy + midRy);
            ctx.lineTo(cx, cy + innerRy);
            ctx.lineTo(cx + innerRx, cy);
            ctx.closePath();
            ctx.fill();

            // Raised front face of the weathered concrete diamond frame (never bright white sticker!)
            const ribOuterRx = rx * 0.89;
            const ribOuterRy = ry * 0.91;
            const ribInnerRx = rx * 0.69;
            const ribInnerRy = ry * 0.70;
            const ribFaceG = ctx.createLinearGradient(0, cy - ribOuterRy, 0, cy + ribOuterRy);
            ribFaceG.addColorStop(0, '#c7beb0');
            ribFaceG.addColorStop(0.5, '#bbb2a3');
            ribFaceG.addColorStop(1, '#a9a091');
            ctx.fillStyle = ribFaceG;
            ctx.beginPath();
            ctx.moveTo(cx, cy - ribOuterRy);
            ctx.lineTo(cx + ribOuterRx, cy);
            ctx.lineTo(cx, cy + ribOuterRy);
            ctx.lineTo(cx - ribOuterRx, cy);
            ctx.closePath();
            ctx.moveTo(cx, cy - ribInnerRy);
            ctx.lineTo(cx - ribInnerRx, cy);
            ctx.lineTo(cx, cy + ribInnerRy);
            ctx.lineTo(cx + ribInnerRx, cy);
            ctx.closePath();
            ctx.fill('evenodd');

            // Subtle dark dusty recessed inner hollow diamond cavity (#3d3a35 -> #24221f)
            const holeG = ctx.createLinearGradient(0, cy - innerRy, 0, cy + innerRy);
            holeG.addColorStop(0, '#24221f');
            holeG.addColorStop(0.42, '#2d2a26');
            holeG.addColorStop(0.82, '#3d3a35');
            holeG.addColorStop(1, '#33302c');
            ctx.fillStyle = holeG;
            ctx.beginPath();
            ctx.moveTo(cx, cy - innerRy);
            ctx.lineTo(cx + innerRx, cy);
            ctx.lineTo(cx, cy + innerRy);
            ctx.lineTo(cx - innerRx, cy);
            ctx.closePath();
            ctx.fill();

            // Soft dusty concrete grain across bevel rims & hollow throat edges
            for (let k = 0; k < 140; k++) {
              const gx = ox + hash2(k * 11, 503) * ow;
              const gy = oy + hash2(k * 17, 509) * oh;
              ctx.fillStyle =
                k % 3 === 0 ? 'rgba(224,218,206,0.12)' : 'rgba(42,38,34,0.18)';
              ctx.fillRect(gx, gy, dotPx, dotPx);
            }

            // Crisp soft AO outline around recessed outer block opening
            ctx.strokeStyle = 'rgba(54,48,42,0.42)';
            ctx.lineWidth = Math.max(1.2, s / 420);
            ctx.strokeRect(ox, oy, ow, oh);

            // Tiny rim shrinkage crack near upper-left corner of the breeze block
            drawHairlineCrack(ox + ow * 0.08, by + 1, -bww * 0.03, bhh * 0.22, 4, 809, 0.34);
            // Subtle rain-wash streaks beneath the opening sill
            for (let k = 0; k < 5; k++) {
              const sx = ox + ow * (0.14 + hash2(k, 821) * 0.72);
              const sw = ow * (0.04 + hash2(k, 827) * 0.08);
              const sg = ctx.createLinearGradient(0, oy + oh, 0, by + bhh);
              sg.addColorStop(0, 'rgba(72,66,56,0.22)');
              sg.addColorStop(1, 'rgba(72,66,56,0)');
              ctx.fillStyle = sg;
              ctx.fillRect(sx, oy + oh, sw, by + bhh - (oy + oh));
            }
          }
        }
      }

      // Soft mortar joint lines with recessed groove center & slight tonal irregularity
      for (let r = 0; r <= rows; r++) {
        const ly = r * bh;
        ctx.strokeStyle = 'rgba(132,122,108,0.52)';
        ctx.lineWidth = mortarW * 1.15;
        ctx.beginPath();
        ctx.moveTo(0, ly);
        ctx.lineTo(s, ly);
        ctx.stroke();

        ctx.strokeStyle = 'rgba(74,68,58,0.42)';
        ctx.lineWidth = Math.max(1.0, mortarW * 0.48);
        ctx.beginPath();
        ctx.moveTo(0, ly);
        ctx.lineTo(s, ly);
        ctx.stroke();
      }
      for (let col = 0; col <= cols; col++) {
        const lx = col * bw;
        ctx.strokeStyle = 'rgba(132,122,108,0.46)';
        ctx.lineWidth = mortarW * 1.1;
        ctx.beginPath();
        ctx.moveTo(lx, 0);
        ctx.lineTo(lx, s);
        ctx.stroke();

        ctx.strokeStyle = 'rgba(74,68,58,0.38)';
        ctx.lineWidth = Math.max(1.0, mortarW * 0.44);
        ctx.beginPath();
        ctx.moveTo(lx, 0);
        ctx.lineTo(lx, s);
        ctx.stroke();
      }

      // Global mottled outdoor rain/moisture patina across courses
      for (let i = 0; i < 16; i++) {
        const px = hash2(i, 601) * s;
        const py = hash2(i, 607) * s;
        const pr = s * (0.08 + hash2(i, 613) * 0.14);
        const pg = ctx.createRadialGradient(px, py, pr * 0.08, px, py, pr);
        const isDamp = i % 3 !== 0;
        pg.addColorStop(
          0,
          isDamp ? 'rgba(84,79,68,0.08)' : 'rgba(218,210,196,0.06)'
        );
        pg.addColorStop(1, 'rgba(84,79,68,0)');
        ctx.fillStyle = pg;
        ctx.fillRect(0, 0, s, s);
      }

      // Subtle vertical rainwater streaks running down below top coping edge
      const topWash = ctx.createLinearGradient(0, 0, 0, s * 0.18);
      topWash.addColorStop(0, 'rgba(84,78,66,0.14)');
      topWash.addColorStop(1, 'rgba(84,78,66,0)');
      ctx.fillStyle = topWash;
      ctx.fillRect(0, 0, s, s * 0.18);

      for (let i = 0; i < 22; i++) {
        const sx = hash2(i, 641) * s;
        const sw = s * (0.008 + hash2(i, 643) * 0.022);
        const sh = s * (0.14 + hash2(i, 647) * 0.34);
        const sg = ctx.createLinearGradient(0, 0, 0, sh);
        sg.addColorStop(0, `rgba(76,72,60,${0.10 + hash2(i, 653) * 0.09})`);
        sg.addColorStop(0.55, 'rgba(86,82,68,0.05)');
        sg.addColorStop(1, 'rgba(86,82,68,0)');
        ctx.fillStyle = sg;
        ctx.fillRect(sx, 0, sw, sh);
      }

      // Faint mossy/damp darkening along the bottom courses
      const mossGrad = ctx.createLinearGradient(0, s * 0.66, 0, s);
      mossGrad.addColorStop(0, 'rgba(66,74,52,0)');
      mossGrad.addColorStop(0.58, 'rgba(66,72,54,0.08)');
      mossGrad.addColorStop(1, 'rgba(58,66,46,0.19)');
      ctx.fillStyle = mossGrad;
      ctx.fillRect(0, s * 0.66, s, s * 0.34);

      for (let i = 0; i < 14; i++) {
        const mx = hash2(i, 701) * s;
        const my = s * (0.76 + hash2(i, 709) * 0.24);
        const mr = s * (0.04 + hash2(i, 719) * 0.09);
        const mg = ctx.createRadialGradient(mx, my, mr * 0.08, mx, my, mr);
        mg.addColorStop(0, 'rgba(62,74,48,0.14)');
        mg.addColorStop(1, 'rgba(62,74,48,0)');
        ctx.fillStyle = mg;
        ctx.fillRect(0, s * 0.64, s, s * 0.36);
      }
      break;
    }

    case 'coralRoof': {
      // Coral-red standing-seam metal / terracotta roof with overlap AO & weathered tonal variation
      ctx.fillStyle = '#d45e49';
      ctx.fillRect(0, 0, s, s);
      const ribs = 8;
      const courses = 6;
      const rw = s / ribs;
      const ch = s / courses;
      const dotPx = Math.max(1, s / 512);

      // Draw each standing-seam pan with subtle per-rib & per-course weathered tonal variation
      for (let i = 0; i < ribs; i++) {
        const x = i * rw;
        const ribTone = (hash2(i * 19, 107) - 0.5) * 16;
        const ribWarm = (hash2(i * 31, 113) - 0.5) * 6;

        for (let row = 0; row < courses; row++) {
          const y = row * ch;
          const tileTone = (hash2(i * 13 + row * 7, 127) - 0.5) * 12;
          const dt = ribTone + tileTone;
          const cr = Math.round(214 + dt + ribWarm * 0.5);
          const cg = Math.round(96 + dt * 0.62);
          const cb = Math.round(75 + dt * 0.48 - ribWarm * 0.3);

          const g = ctx.createLinearGradient(x, 0, x + rw, 0);
          g.addColorStop(0, `rgb(${Math.max(115, cr - 28)}, ${Math.max(42, cg - 18)}, ${Math.max(32, cb - 14)})`);
          g.addColorStop(0.14, `rgb(${Math.min(242, cr + 12)}, ${Math.min(138, cg + 16)}, ${Math.min(118, cb + 14)})`);
          g.addColorStop(0.5, `rgb(${cr}, ${cg}, ${cb})`);
          g.addColorStop(0.86, `rgb(${Math.max(125, cr - 18)}, ${Math.max(48, cg - 12)}, ${Math.max(36, cb - 10)})`);
          g.addColorStop(1, `rgb(${Math.max(98, cr - 48)}, ${Math.max(34, cg - 28)}, ${Math.max(26, cb - 22)})`);
          ctx.fillStyle = g;
          ctx.fillRect(x, y, rw + 0.5, ch + 0.5);
        }

        // Subtle vertical rainwater runoff wash inside the pan valley
        const runoffG = ctx.createLinearGradient(0, 0, 0, s);
        runoffG.addColorStop(0, 'rgba(66,24,18,0.10)');
        runoffG.addColorStop(0.45, 'rgba(66,24,18,0.03)');
        runoffG.addColorStop(1, 'rgba(66,24,18,0.09)');
        ctx.fillStyle = runoffG;
        ctx.fillRect(x + rw * (0.28 + hash2(i, 139) * 0.2), 0, rw * 0.24, s);
      }

      // Horizontal tile/sheet overlap AO shadow lines & sunlit lip highlights
      for (let row = 0; row < courses; row++) {
        const ly = row * ch;
        const aoH = ch * 0.2;
        const aoG = ctx.createLinearGradient(0, ly, 0, ly + aoH);
        aoG.addColorStop(0, 'rgba(62,22,16,0.32)');
        aoG.addColorStop(0.35, 'rgba(72,26,19,0.14)');
        aoG.addColorStop(1, 'rgba(72,26,19,0)');
        ctx.fillStyle = aoG;
        ctx.fillRect(0, ly, s, aoH);

        // Crisp subtle overlap crease line
        ctx.fillStyle = 'rgba(76,26,19,0.46)';
        ctx.fillRect(0, ly, s, Math.max(1.2, s / 420));

        // Sunlit lip just above the overlap seam
        const lipY = ly > 0 ? ly - Math.max(1.5, s / 360) : s - Math.max(1.5, s / 360);
        ctx.fillStyle = 'rgba(255,204,184,0.22)';
        ctx.fillRect(0, lipY, s, Math.max(1.2, s / 420));
      }

      // Raised standing-seam ribs with flanking AO shadows & weathered highlight edge
      const seamDarkW = Math.max(1.8, s / 190);
      const seamLitW = Math.max(2, s / 160);
      for (let i = 0; i < ribs; i++) {
        const x = i * rw;

        // Flanking AO shadow on left & right of rib
        const flankW = rw * 0.11;
        const rAO = ctx.createLinearGradient(x, 0, x + flankW, 0);
        rAO.addColorStop(0, 'rgba(64,22,16,0.24)');
        rAO.addColorStop(1, 'rgba(64,22,16,0)');
        ctx.fillStyle = rAO;
        ctx.fillRect(x, 0, flankW, s);

        if (i > 0) {
          const lAO = ctx.createLinearGradient(x - flankW, 0, x, 0);
          lAO.addColorStop(0, 'rgba(64,22,16,0)');
          lAO.addColorStop(1, 'rgba(64,22,16,0.22)');
          ctx.fillStyle = lAO;
          ctx.fillRect(x - flankW, 0, flankW, s);
        } else {
          const lAO = ctx.createLinearGradient(s - flankW, 0, s, 0);
          lAO.addColorStop(0, 'rgba(64,22,16,0)');
          lAO.addColorStop(1, 'rgba(64,22,16,0.22)');
          ctx.fillStyle = lAO;
          ctx.fillRect(s - flankW, 0, flankW, s);
        }

        // Raised seam shadow crease & weathered highlight
        ctx.fillStyle = '#843124';
        ctx.fillRect(x, 0, seamDarkW, s);

        for (let seg = 0; seg < 12; seg++) {
          const sy = (seg / 12) * s;
          const sh = s / 12 + 0.5;
          const a = 0.62 + hash2(i * 17 + seg, 151) * 0.28;
          ctx.fillStyle = `rgba(242,154,136,${a})`;
          ctx.fillRect(x + seamDarkW * 0.85, sy, seamLitW, sh);
        }
      }

      // Subtle matte oxidation blotches & fine rooftop dust speckle
      for (let i = 0; i < 20; i++) {
        const px = hash2(i, 163) * s;
        const py = hash2(i, 167) * s;
        const pr = s * (0.05 + hash2(i, 173) * 0.11);
        const pg = ctx.createRadialGradient(px, py, pr * 0.1, px, py, pr);
        pg.addColorStop(0, i % 2 === 0 ? 'rgba(84,32,24,0.08)' : 'rgba(245,198,180,0.06)');
        pg.addColorStop(1, 'rgba(84,32,24,0)');
        ctx.fillStyle = pg;
        ctx.fillRect(0, 0, s, s);
      }

      const roofSpecks = s >= 512 ? 900 : 400;
      for (let k = 0; k < roofSpecks; k++) {
        const sx = hash2(k, 181) * s;
        const sy = hash2(k, 191) * s;
        ctx.fillStyle = k % 3 === 0 ? 'rgba(255,216,198,0.09)' : 'rgba(62,24,18,0.11)';
        ctx.fillRect(sx, sy, dotPx, dotPx);
      }
      break;
    }

    case 'curtainGreen':
    case 'curtainTeal': {
      const base = slot === 'curtainGreen' ? '#7dd6a0' : '#4fd1b0';
      const dark = slot === 'curtainGreen' ? '#4fa874' : '#2a9c80';
      const light = slot === 'curtainGreen' ? '#a5e8bf' : '#85e8ce';
      ctx.fillStyle = base;
      ctx.fillRect(0, 0, s, s);
      const folds = 6;
      const fw = s / folds;
      for (let i = 0; i < folds; i++) {
        const x = i * fw;
        const g = ctx.createLinearGradient(x, 0, x + fw, 0);
        g.addColorStop(0, dark);
        g.addColorStop(0.32, light);
        g.addColorStop(0.65, base);
        g.addColorStop(1, dark);
        ctx.fillStyle = g;
        ctx.fillRect(x, 0, fw, s);
      }
      break;
    }

    case 'zabutonBlue':
    case 'zabutonPurple': {
      ctx.fillStyle = slot === 'zabutonBlue' ? '#95cde8' : '#9682bd';
      ctx.fillRect(0, 0, s, s);
      ctx.strokeStyle = slot === 'zabutonBlue' ? 'rgba(40,80,115,0.22)' : 'rgba(55,35,88,0.24)';
      ctx.lineWidth = Math.max(1.5, s / 240);
      const step = s / 12;
      for (let i = 0; i <= 12; i++) {
        ctx.beginPath();
        ctx.moveTo(i * step, 0);
        ctx.lineTo(i * step, s);
        ctx.moveTo(0, i * step);
        ctx.lineTo(s, i * step);
        ctx.stroke();
      }
      break;
    }

    case 'windowGlassRefl': {
      const g = ctx.createLinearGradient(0, 0, 0, s);
      g.addColorStop(0, '#96c5e8');
      g.addColorStop(0.55, '#b6dcf5');
      g.addColorStop(1, '#84b3d9');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, s, s);
      // Iconic anime crisp white diagonal reflection streaks (REF1!)
      ctx.fillStyle = 'rgba(255, 255, 255, 0.58)';
      ctx.beginPath();
      ctx.moveTo(s * 0.14, s);
      ctx.lineTo(s * 0.36, s);
      ctx.lineTo(s * 0.72, 0);
      ctx.lineTo(s * 0.5, 0);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = 'rgba(255, 255, 255, 0.42)';
      ctx.beginPath();
      ctx.moveTo(s * 0.46, s);
      ctx.lineTo(s * 0.55, s);
      ctx.lineTo(s * 0.91, 0);
      ctx.lineTo(s * 0.82, 0);
      ctx.closePath();
      ctx.fill();
      break;
    }

    case 'bookSpineAtlas': {
      const spineColors = [
        '#df5a4f', '#4e89c4', '#6ab572', '#f0c44d', '#9e72b8',
        '#e88d51', '#54a9b5', '#e37ba4', '#f4f0e4', '#556e94',
        '#c9586a', '#7aa856', '#d69c46', '#7282b8', '#c46f4d',
      ];
      const rows = 4;
      const cols = 15;
      const rh = s / rows;
      const cw = s / cols;
      for (let r = 0; r < rows; r++) {
        for (let col = 0; col < cols; col++) {
          const x = col * cw;
          const y = r * rh;
          ctx.fillStyle = spineColors[(r * 5 + col) % spineColors.length];
          ctx.fillRect(x, y, cw, rh);
          // White label band & title bar
          ctx.fillStyle = 'rgba(255,255,255,0.82)';
          ctx.fillRect(x + cw * 0.18, y + rh * 0.14, cw * 0.64, rh * 0.18);
          ctx.fillStyle = 'rgba(35,30,28,0.45)';
          ctx.fillRect(x + cw * 0.34, y + rh * 0.4, cw * 0.32, rh * 0.34);
          ctx.strokeStyle = 'rgba(40,32,26,0.55)';
          ctx.lineWidth = Math.max(1, s / 360);
          ctx.strokeRect(x, y, cw, rh);
        }
      }
      break;
    }

    case 'calendar': {
      // REF4 white wall calendar with purple header & date grid
      ctx.fillStyle = '#faf8f2';
      ctx.fillRect(0, 0, s, s);
      ctx.fillStyle = '#8b74a8';
      ctx.fillRect(0, 0, s, s * 0.2);
      ctx.fillStyle = '#4a3d5c';
      ctx.fillRect(s * 0.1, s * 0.04, s * 0.8, s * 0.04);
      // Month number "4"
      ctx.fillStyle = '#3a3442';
      ctx.font = `bold ${Math.floor(s * 0.16)}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText('4', s * 0.5, s * 0.38);
      // Date grid dots/numbers
      const gx0 = s * 0.12;
      const gy0 = s * 0.46;
      const cellW = (s * 0.76) / 7;
      const cellH = (s * 0.44) / 5;
      for (let r = 0; r < 5; r++) {
        for (let col = 0; col < 7; col++) {
          ctx.fillStyle = col === 0 ? '#d95757' : col === 6 ? '#4f7fc4' : '#4a4642';
          ctx.fillRect(gx0 + col * cellW + cellW * 0.22, gy0 + r * cellH + cellH * 0.25, cellW * 0.52, cellH * 0.45);
        }
      }
      ctx.strokeStyle = '#5c5364';
      ctx.lineWidth = Math.max(2, s / 128);
      ctx.strokeRect(2, 2, s - 4, s - 4);
      break;
    }

    case 'clockFace': {
      // REF6 square wall clock white face with blue hands
      ctx.fillStyle = '#f8f8f5';
      ctx.fillRect(0, 0, s, s);
      ctx.strokeStyle = '#7c8ca3';
      ctx.lineWidth = Math.max(2, s / 90);
      ctx.strokeRect(s * 0.06, s * 0.06, s * 0.88, s * 0.88);
      const cx = s * 0.5;
      const cy = s * 0.5;
      for (let i = 0; i < 12; i++) {
        const ang = (i / 12) * Math.PI * 2;
        const r1 = s * (i % 3 === 0 ? 0.3 : 0.34);
        const r2 = s * 0.4;
        ctx.strokeStyle = '#47556b';
        ctx.lineWidth = Math.max(2, s / (i % 3 === 0 ? 75 : 130));
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(ang) * r1, cy + Math.sin(ang) * r1);
        ctx.lineTo(cx + Math.cos(ang) * r2, cy + Math.sin(ang) * r2);
        ctx.stroke();
      }
      // Blue hour & minute hands
      ctx.strokeStyle = '#4a6fa5';
      ctx.lineCap = 'round';
      ctx.lineWidth = Math.max(3, s / 42);
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx - s * 0.2, cy - s * 0.14);
      ctx.stroke();
      ctx.lineWidth = Math.max(2.5, s / 64);
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + s * 0.26, cy - s * 0.12);
      ctx.stroke();
      ctx.fillStyle = '#384c6b';
      ctx.beginPath();
      ctx.arc(cx, cy, s * 0.036, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'newspaper': {
      ctx.fillStyle = '#efece2';
      ctx.fillRect(0, 0, s, s);
      ctx.fillStyle = '#383634';
      ctx.fillRect(s * 0.08, s * 0.08, s * 0.84, s * 0.12);
      ctx.fillStyle = '#7c848c';
      ctx.fillRect(s * 0.1, s * 0.26, s * 0.36, s * 0.28);
      ctx.fillStyle = '#55524e';
      for (let i = 0; i < 12; i++) {
        ctx.fillRect(s * 0.52, s * (0.26 + i * 0.055), s * 0.38, s * 0.022);
      }
      for (let i = 0; i < 6; i++) {
        ctx.fillRect(s * 0.1, s * (0.6 + i * 0.055), s * 0.36, s * 0.022);
      }
      break;
    }

    case 'rugPattern': {
      // REF3 red-brown-cream Western living room rug
      ctx.fillStyle = '#f2e5cb';
      ctx.fillRect(0, 0, s, s);
      const m1 = s * 0.06;
      const m2 = s * 0.14;
      ctx.fillStyle = '#b95848';
      ctx.fillRect(m1, m1, s - m1 * 2, s - m1 * 2);
      ctx.fillStyle = '#ecdcc0';
      ctx.fillRect(m2, m2, s - m2 * 2, s - m2 * 2);
      ctx.fillStyle = '#c46a52';
      ctx.fillRect(m2 + s * 0.04, m2 + s * 0.04, s - (m2 + s * 0.04) * 2, s - (m2 + s * 0.04) * 2);
      // Central cream diamond medallion
      ctx.fillStyle = '#f0e2c6';
      ctx.beginPath();
      ctx.moveTo(s * 0.5, s * 0.28);
      ctx.lineTo(s * 0.72, s * 0.5);
      ctx.lineTo(s * 0.5, s * 0.72);
      ctx.lineTo(s * 0.28, s * 0.5);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#7d392d';
      ctx.lineWidth = Math.max(2, s / 140);
      ctx.strokeRect(m1, m1, s - m1 * 2, s - m1 * 2);
      ctx.strokeRect(m2, m2, s - m2 * 2, s - m2 * 2);
      break;
    }

    case 'artworkWatercolor': {
      // REF6 framed pastel floral watercolor
      ctx.fillStyle = '#f5f1e6';
      ctx.fillRect(0, 0, s, s);
      const g = ctx.createLinearGradient(0, 0, 0, s);
      g.addColorStop(0, '#eef0e2');
      g.addColorStop(1, '#e8dbc8');
      ctx.fillStyle = g;
      ctx.fillRect(s * 0.12, s * 0.12, s * 0.76, s * 0.76);
      const blobs: Array<[number, number, number, string]> = [
        [0.34, 0.56, 0.14, 'rgba(218, 138, 132, 0.65)'],
        [0.52, 0.48, 0.16, 'rgba(235, 192, 118, 0.65)'],
        [0.66, 0.58, 0.12, 'rgba(148, 180, 126, 0.62)'],
        [0.44, 0.64, 0.12, 'rgba(182, 146, 178, 0.55)'],
      ];
      for (const [bx, by, br, col] of blobs) {
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.arc(s * bx, s * by, s * br, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }

    case 'artworkLandscape': {
      // REF7 framed green hills & mountain landscape
      ctx.fillStyle = '#f0efe6';
      ctx.fillRect(0, 0, s, s);
      ctx.fillStyle = '#b9dce8';
      ctx.fillRect(s * 0.1, s * 0.1, s * 0.8, s * 0.42);
      ctx.fillStyle = '#89b37d';
      ctx.beginPath();
      ctx.moveTo(s * 0.1, s * 0.62);
      ctx.quadraticCurveTo(s * 0.35, s * 0.34, s * 0.6, s * 0.56);
      ctx.quadraticCurveTo(s * 0.78, s * 0.4, s * 0.9, s * 0.62);
      ctx.lineTo(s * 0.9, s * 0.9);
      ctx.lineTo(s * 0.1, s * 0.9);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#6b9460';
      ctx.fillRect(s * 0.1, s * 0.68, s * 0.8, s * 0.22);
      break;
    }

    case 'artworkMeadow': {
      ctx.fillStyle = '#f7f4ec';
      ctx.fillRect(0, 0, s, s);
      ctx.fillStyle = '#a8d6f0';
      ctx.fillRect(s * 0.1, s * 0.1, s * 0.8, s * 0.46);
      ctx.fillStyle = '#92c972';
      ctx.fillRect(s * 0.1, s * 0.54, s * 0.8, s * 0.36);
      ctx.fillStyle = '#e06c58';
      ctx.fillRect(s * 0.56, s * 0.44, s * 0.18, s * 0.16);
      ctx.fillStyle = '#f5d259';
      ctx.beginPath();
      ctx.arc(s * 0.28, s * 0.26, s * 0.08, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'artworkHarbor': {
      ctx.fillStyle = '#f5f4f0';
      ctx.fillRect(0, 0, s, s);
      ctx.fillStyle = '#b4d8ed';
      ctx.fillRect(s * 0.1, s * 0.1, s * 0.8, s * 0.45);
      ctx.fillStyle = '#5c93ba';
      ctx.fillRect(s * 0.1, s * 0.55, s * 0.8, s * 0.35);
      // Sailboat
      ctx.fillStyle = '#fffdf7';
      ctx.beginPath();
      ctx.moveTo(s * 0.48, s * 0.26);
      ctx.lineTo(s * 0.66, s * 0.58);
      ctx.lineTo(s * 0.48, s * 0.58);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#c95c48';
      ctx.fillRect(s * 0.38, s * 0.6, s * 0.28, s * 0.08);
      break;
    }

    case 'nameplate': {
      ctx.fillStyle = '#f0eee8';
      ctx.fillRect(0, 0, s, s);
      ctx.strokeStyle = '#5a626e';
      ctx.lineWidth = Math.max(4, s / 36);
      ctx.strokeRect(s * 0.06, s * 0.06, s * 0.88, s * 0.88);
      ctx.fillStyle = '#2b2826';
      ctx.font = `bold ${Math.floor(s * 0.42)}px serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('野 比', s * 0.5, s * 0.53);
      break;
    }

    case 'louverWood': {
      // REF1 tan wooden horizontal-louvre shutter (amado)
      ctx.fillStyle = '#d4b36a';
      ctx.fillRect(0, 0, s, s);
      const slats = 18;
      const sh = s / slats;
      for (let i = 0; i < slats; i++) {
        const y = i * sh;
        ctx.fillStyle = '#e4c782';
        ctx.fillRect(s * 0.08, y + 1, s * 0.84, sh * 0.55);
        ctx.fillStyle = '#9c7d3c';
        ctx.fillRect(s * 0.08, y + sh * 0.62, s * 0.84, sh * 0.32);
      }
      ctx.strokeStyle = '#7a5d29';
      ctx.lineWidth = Math.max(4, s * 0.06);
      ctx.strokeRect(s * 0.03, s * 0.03, s * 0.94, s * 0.94);
      break;
    }

    case 'bathTile': {
      ctx.fillStyle = '#cfd8dc';
      ctx.fillRect(0, 0, s, s);
      const cells = 10;
      const cell = s / cells;
      const gap = Math.max(2, s * 0.008);
      for (let gy = 0; gy < cells; gy++) {
        for (let gx = 0; gx < cells; gx++) {
          ctx.fillStyle = (gx + gy) % 2 === 0 ? '#7bb4db' : '#d8eff2';
          ctx.fillRect(gx * cell + gap * 0.5, gy * cell + gap * 0.5, cell - gap, cell - gap);
        }
      }
      break;
    }

    case 'tileGrout': {
      ctx.fillStyle = '#c9d2d8';
      ctx.fillRect(0, 0, s, s);
      const cells = 8;
      const cell = s / cells;
      const gap = Math.max(2, s * 0.014);
      for (let gy = 0; gy < cells; gy++) {
        for (let gx = 0; gx < cells; gx++) {
          const v = hash2(gx + 13, gy + 29);
          ctx.fillStyle = v > 0.5 ? '#eef5f7' : '#e4eef2';
          ctx.fillRect(gx * cell + gap * 0.5, gy * cell + gap * 0.5, cell - gap, cell - gap);
          // Specular porcelain glaze sheen corner
          ctx.fillStyle = 'rgba(255,255,255,0.28)';
          ctx.fillRect(gx * cell + gap, gy * cell + gap, (cell - gap * 2) * 0.45, (cell - gap * 2) * 0.18);
        }
      }
      break;
    }

    case 'enamelGloss': {
      const grad = ctx.createLinearGradient(0, 0, s, s);
      grad.addColorStop(0, '#f8f9f5');
      grad.addColorStop(0.5, '#eef1eb');
      grad.addColorStop(1, '#e5e8e1');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, s, s);
      // Very subtle micro-wear speckles
      for (let i = 0; i < 120; i++) {
        const x = hash2(i, 7) * s;
        const y = hash2(i, 19) * s;
        ctx.fillStyle = 'rgba(140, 150, 145, 0.08)';
        ctx.fillRect(x, y, 2, 2);
      }
      break;
    }

    case 'woodGrainWear': {
      ctx.fillStyle = '#c48f5a';
      ctx.fillRect(0, 0, s, s);
      for (let y = 0; y < s; y += 2) {
        const n = Math.sin(y * 0.065) * 0.5 + 0.5;
        ctx.fillStyle = n > 0.5 ? 'rgba(98, 58, 28, 0.16)' : 'rgba(232, 194, 140, 0.14)';
        ctx.fillRect(0, y, s, 2);
      }
      // Edge wear scuffs
      ctx.strokeStyle = 'rgba(246, 224, 185, 0.25)';
      ctx.lineWidth = Math.max(2, s * 0.015);
      ctx.strokeRect(s * 0.02, s * 0.02, s * 0.96, s * 0.96);
      break;
    }

    case 'brushedMetal': {
      ctx.fillStyle = '#cfd6dc';
      ctx.fillRect(0, 0, s, s);
      for (let y = 0; y < s; y += 2) {
        const a = 0.04 + hash2(y, 3) * 0.12;
        ctx.fillStyle = y % 4 === 0 ? `rgba(255,255,255,${a})` : `rgba(85,95,108,${a})`;
        ctx.fillRect(0, y, s, 1.5);
      }
      break;
    }

    case 'fabricWeave': {
      ctx.fillStyle = '#e7e1d5';
      ctx.fillRect(0, 0, s, s);
      const step = Math.max(4, Math.floor(s / 48));
      for (let y = 0; y < s; y += step) {
        for (let x = 0; x < s; x += step) {
          ctx.fillStyle = (x / step + y / step) % 2 === 0 ? 'rgba(130,115,96,0.14)' : 'rgba(255,252,245,0.18)';
          ctx.fillRect(x, y, step - 1, step - 1);
        }
      }
      break;
    }

    case 'rubberMat': {
      ctx.fillStyle = '#55626b';
      ctx.fillRect(0, 0, s, s);
      const step = Math.max(6, Math.floor(s / 24));
      for (let y = step / 2; y < s; y += step) {
        for (let x = step / 2; x < s; x += step) {
          ctx.fillStyle = 'rgba(255,255,255,0.12)';
          ctx.beginPath();
          ctx.arc(x, y, step * 0.22, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      break;
    }
  }

  return c;
}

const GENERATED_SLOT_URLS: Partial<Record<NobitaTextureKey, { url: string; tintOverlay?: string }>> = {
  tatami: { url: new URL('../../assets/images/nobita_tatami_tex_1796774180053.jpg', import.meta.url).href },
  woodFloor: { url: new URL('../../assets/images/nobita_wood_plank_tex_1796774179864.jpg', import.meta.url).href },
  bathTile: { url: new URL('../../assets/images/nobita_bath_tile_tex_1796774181605.jpg', import.meta.url).href },
  plasterCream: { url: new URL('../../assets/images/nobita_plaster_wall_tex_1796774182649.jpg', import.meta.url).href },
  plasterSage: {
    url: new URL('../../assets/images/nobita_plaster_wall_tex_1796774182649.jpg', import.meta.url).href,
    tintOverlay: 'rgba(176, 206, 146, 0.24)',
  },
  plasterMamaSage: {
    url: new URL('../../assets/images/nobita_plaster_wall_tex_1796774182649.jpg', import.meta.url).href,
    tintOverlay: 'rgba(148, 188, 120, 0.34)',
  },
  plasterMint: {
    url: new URL('../../assets/images/nobita_plaster_wall_tex_1796774182649.jpg', import.meta.url).href,
    tintOverlay: 'rgba(155, 214, 198, 0.26)',
  },
  artworkWatercolor: { url: new URL('../../assets/images/nobita_painting_art_1796774182909.jpg', import.meta.url).href },
  artworkMeadow: { url: new URL('../../assets/images/nobita_painting_art_1796774182909.jpg', import.meta.url).href },
};

/**
 * Nobita House Texture & Material Library.
 * Generates quality-scaled procedural canvas textures (256/512/1024) with real-world
 * UV repeats, sRGB color space, anisotropy, optional bump maps, and graceful base64
 * override support.
 */
export class NobitaTextureLibrary {
  private readonly textures: THREE.Texture[] = [];
  private readonly texturesBySlot: Map<NobitaTextureKey, THREE.CanvasTexture[]> = new Map();
  private readonly loadedSlots: Set<NobitaTextureKey> = new Set();
  private readonly materials: Map<string, THREE.Material> = new Map();
  private readonly baseCanvases: Map<NobitaTextureKey, HTMLCanvasElement> = new Map();
  private readonly maxAniso: number;
  private quality: QualityPreset;

  constructor(quality: QualityPreset = 'high', maxAniso = 4) {
    this.quality = quality;
    this.maxAniso = Math.min(8, Math.max(1, maxAniso));
  }

  public getQuality(): QualityPreset {
    return this.quality;
  }

  private getOrBuildCanvas(slot: NobitaTextureKey): HTMLCanvasElement {
    let canvas = this.baseCanvases.get(slot);
    if (!canvas) {
      canvas = drawCanvasForSlot(slot, resolutionForQuality(this.quality));
      this.baseCanvases.set(slot, canvas);
      this.tryLoadGeneratedAsset(slot, canvas);
    }
    return canvas;
  }

  private tryLoadGeneratedAsset(slot: NobitaTextureKey, canvas: HTMLCanvasElement): void {
    if (this.loadedSlots.has(slot)) return;
    if (typeof Image === 'undefined') return;
    const meta = TEXTURE_MANIFEST[slot];
    const gen = GENERATED_SLOT_URLS[slot];
    const srcUrl = meta.embeddedDataUri || gen?.url;
    if (!srcUrl) return;
    this.loadedSlots.add(slot);
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      if (gen?.tintOverlay) {
        ctx.fillStyle = gen.tintOverlay;
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      }
      const list = this.texturesBySlot.get(slot);
      if (list) {
        for (const t of list) t.needsUpdate = true;
      }
    };
    img.src = srcUrl;
  }

  private makeTexture(slot: NobitaTextureKey, repeatX: number, repeatY: number, isLinear = false): THREE.CanvasTexture {
    const canvas = this.getOrBuildCanvas(slot);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = isLinear ? THREE.NoColorSpace : THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
    tex.anisotropy = this.maxAniso;
    tex.needsUpdate = true;

    let list = this.texturesBySlot.get(slot);
    if (!list) {
      list = [];
      this.texturesBySlot.set(slot, list);
    }
    list.push(tex);

    this.textures.push(tex);
    return tex;
  }

  /**
   * Returns a cached MeshStandardMaterial with UV repeats computed from real-world meter dimensions.
   */
  public getMaterial(
    slot: NobitaTextureKey,
    surfaceWidthM?: number,
    surfaceHeightM?: number,
    opts?: {
      doubleSide?: boolean;
      transparent?: boolean;
      opacity?: number;
      emissive?: string;
      emissiveIntensity?: number;
      tint?: string;
    }
  ): THREE.MeshStandardMaterial {
    const meta = TEXTURE_MANIFEST[slot];
    const rx = surfaceWidthM ? Math.max(0.25, Math.round((surfaceWidthM / meta.tileW) * 100) / 100) : 1;
    const ry = surfaceHeightM ? Math.max(0.25, Math.round((surfaceHeightM / meta.tileH) * 100) / 100) : 1;
    const key = `${slot}:${rx}:${ry}:${opts?.doubleSide ? 1 : 0}:${opts?.transparent ? 1 : 0}:${opts?.opacity ?? 1}:${opts?.emissive ?? ''}:${opts?.tint ?? ''}`;

    const existing = this.materials.get(key);
    if (existing) return existing as THREE.MeshStandardMaterial;

    const map = this.makeTexture(slot, rx, ry, false);
    const mat = new THREE.MeshStandardMaterial({
      map,
      color: opts?.tint ? new THREE.Color(opts.tint) : 0xffffff,
      roughness: meta.roughness,
      metalness: meta.metalness,
      side: opts?.doubleSide ? THREE.DoubleSide : THREE.FrontSide,
      transparent: opts?.transparent ?? false,
      opacity: opts?.opacity ?? 1.0,
      emissive: opts?.emissive ? new THREE.Color(opts.emissive) : new THREE.Color(0x000000),
      emissiveIntensity: opts?.emissiveIntensity ?? 0,
    });

    if (meta.bumpScale && this.quality !== 'low') {
      mat.bumpMap = this.makeTexture(slot, rx, ry, true);
      mat.bumpScale = meta.bumpScale;
    }

    this.materials.set(key, mat);
    return mat;
  }

  /** Solid PBR anime-styled material for detailed sub-parts (frames, knobs, ceramics, metals, cushions). */
  public solid(
    hex: string,
    roughness = 0.72,
    metalness = 0.0,
    opts?: {
      doubleSide?: boolean;
      transparent?: boolean;
      opacity?: number;
      emissive?: string;
      emissiveIntensity?: number;
    }
  ): THREE.MeshStandardMaterial {
    const key = `solid:${hex}:${roughness}:${metalness}:${opts?.doubleSide ? 1 : 0}:${opts?.transparent ? 1 : 0}:${opts?.opacity ?? 1}:${opts?.emissive ?? ''}:${opts?.emissiveIntensity ?? 0}`;
    const existing = this.materials.get(key);
    if (existing) return existing as THREE.MeshStandardMaterial;

    const mat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(hex),
      roughness,
      metalness,
      side: opts?.doubleSide ? THREE.DoubleSide : THREE.FrontSide,
      transparent: opts?.transparent ?? false,
      opacity: opts?.opacity ?? 1,
      emissive: opts?.emissive ? new THREE.Color(opts.emissive) : new THREE.Color(0x000000),
      emissiveIntensity: opts?.emissiveIntensity ?? 0,
    });
    this.materials.set(key, mat);
    return mat;
  }

  /**
   * Procedural readable paper/bottle/tin label material (e.g. SHAMPOO, SOY SAUCE, TEA, MANGA).
   * Respects quality tiers (Low caps at 256px and skips gloss).
   */
  public createLabelMaterial(
    title: string,
    subtitle: string,
    bgHex: string,
    accentHex: string,
    textHex = '#23201c'
  ): THREE.MeshStandardMaterial {
    const key = `label:${title}:${subtitle}:${bgHex}:${accentHex}:${textHex}:${this.quality}`;
    const existing = this.materials.get(key);
    if (existing) return existing as THREE.MeshStandardMaterial;

    if (typeof document === 'undefined') {
      const m = new THREE.MeshStandardMaterial({ color: bgHex, roughness: 0.55 });
      this.materials.set(key, m);
      return m;
    }

    const w = this.quality === 'low' ? 128 : 256;
    const h = this.quality === 'low' ? 128 : 256;
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = bgHex;
    ctx.fillRect(0, 0, w, h);

    // Top & bottom color bands
    ctx.fillStyle = accentHex;
    ctx.fillRect(0, 0, w, h * 0.24);
    ctx.fillRect(0, h * 0.84, w, h * 0.16);

    // Inner crisp border
    ctx.strokeStyle = 'rgba(35,32,28,0.28)';
    ctx.lineWidth = Math.max(2, w * 0.015);
    ctx.strokeRect(w * 0.05, h * 0.05, w * 0.9, h * 0.9);

    // Readable bold label title
    ctx.fillStyle = textHex;
    ctx.font = `900 ${Math.floor(h * 0.17)}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(title, w * 0.5, h * 0.48, w * 0.86);

    if (subtitle) {
      ctx.fillStyle = accentHex;
      ctx.font = `700 ${Math.floor(h * 0.11)}px monospace`;
      ctx.fillText(subtitle, w * 0.5, h * 0.68, w * 0.86);
    }

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = this.quality === 'low' ? 1 : this.maxAniso;
    tex.needsUpdate = true;
    this.textures.push(tex);

    const mat = new THREE.MeshStandardMaterial({
      map: tex,
      roughness: this.quality === 'low' ? 0.82 : 0.42,
      metalness: 0.0,
    });
    this.materials.set(key, mat);
    return mat;
  }

  public dispose(): void {
    for (const t of this.textures) t.dispose();
    for (const m of this.materials.values()) m.dispose();
    this.textures.length = 0;
    this.materials.clear();
    this.baseCanvases.clear();
  }
}
