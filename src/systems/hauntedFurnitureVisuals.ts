import * as THREE from 'three';
import { QualityTier } from '../config/gameConfig';
import { ICreatureSkin } from './creatureSkins';
import { CreatureAnimName, ICreatureVisual } from './creatureVisuals';
import {
  archetypeToFurnitureMonster,
  FurnitureMonsterType,
} from './furnitureMonsterLogic';

interface SmokePuff {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  vx: number;
  vy: number;
  vz: number;
  baseScale: number;
  delay: number;
}

interface HumanArmRig {
  shoulderPivot: THREE.Group;
  forearmPivot: THREE.Group;
}

// ============================================================================
// HIGH-RES PROCEDURAL HORROR & MATERIAL TEXTURES (512x512)
// ============================================================================

/** Realistic pale corpse-flesh texture with bluish veins, grime, bruised knuckles & dark dried streaks */
function createCorpseFleshTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  if (!ctx) return null;

  // Pallid desaturated human flesh base
  ctx.fillStyle = '#c5b4a6';
  ctx.fillRect(0, 0, 256, 256);

  // Mottled livor mortis bruising & skin grime patches
  for (let i = 0; i < 65; i++) {
    const x = (Math.sin(i * 41.3) * 0.5 + 0.5) * 256;
    const y = (Math.cos(i * 67.1) * 0.5 + 0.5) * 256;
    const r = 14 + (i % 7) * 8;
    const g = ctx.createRadialGradient(x, y, 2, x, y, r);
    if (i % 3 === 0) {
      g.addColorStop(0, 'rgba(84, 72, 92, 0.24)');
      g.addColorStop(1, 'rgba(84, 72, 92, 0)');
    } else if (i % 3 === 1) {
      g.addColorStop(0, 'rgba(98, 68, 56, 0.22)');
      g.addColorStop(1, 'rgba(98, 68, 56, 0)');
    } else {
      g.addColorStop(0, 'rgba(218, 206, 194, 0.22)');
      g.addColorStop(1, 'rgba(218, 206, 194, 0)');
    }
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Branching subcutaneous bluish-purple veins
  ctx.strokeStyle = 'rgba(64, 58, 86, 0.42)';
  ctx.lineCap = 'round';
  for (let v = 0; v < 20; v++) {
    let x = ((v * 37) % 256);
    let y = 0;
    ctx.lineWidth = 1.1 + (v % 3) * 0.5;
    ctx.beginPath();
    ctx.moveTo(x, y);
    for (let s = 0; s < 10; s++) {
      x += Math.sin(v * 2.1 + s * 1.4) * 14;
      y += 26;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  // Dried crimson grime streaks near wrist/knuckle zones
  ctx.strokeStyle = 'rgba(92, 16, 18, 0.34)';
  for (let b = 0; b < 14; b++) {
    const x = ((b * 53 + 17) % 240) + 8;
    const y = ((b * 29) % 190) + 12;
    ctx.lineWidth = 1.2 + (b % 3) * 0.8;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.sin(b) * 8, y + 24 + (b % 5) * 9);
    ctx.stroke();
  }

  // Fine organic skin pores
  for (let i = 0; i < 1200; i++) {
    const x = ((i * 73) % 256);
    const y = ((i * 139) % 256);
    ctx.fillStyle = i % 2 === 0 ? 'rgba(48, 36, 32, 0.14)' : 'rgba(240, 232, 224, 0.10)';
    ctx.fillRect(x, y, 1.5, 1.5);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

/** Cracked stained blue porcelain/plush texture for Nobita's House Cursed Blue Mascot */
function createCursedMascotSkinTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#285a76';
  ctx.fillRect(0, 0, 256, 256);

  // Subtle aged plush/porcelain surface grain
  for (let i = 0; i < 1100; i++) {
    const x = (i * 73) % 256;
    const y = (i * 137) % 256;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(14, 24, 34, 0.16)' : 'rgba(182, 200, 210, 0.08)';
    ctx.fillRect(x, y, 2, 1.5);
  }

  // Grime, water stains, mildew & faded chalky patches
  for (let i = 0; i < 85; i++) {
    const x = (Math.sin(i * 31.7) * 0.5 + 0.5) * 256;
    const y = (Math.cos(i * 59.3) * 0.5 + 0.5) * 256;
    const r = 10 + (i % 6) * 9;
    const g = ctx.createRadialGradient(x, y, 1, x, y, r);
    if (i % 3 === 0) {
      g.addColorStop(0, 'rgba(14, 20, 26, 0.44)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
    } else if (i % 3 === 1) {
      g.addColorStop(0, 'rgba(58, 50, 38, 0.28)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
    } else {
      g.addColorStop(0, 'rgba(146, 172, 186, 0.20)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
    }
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Branching hairline porcelain cracks with faint chipped-glaze edge highlight
  ctx.lineCap = 'round';
  for (let k = 0; k < 24; k++) {
    let x = ((k * 43) % 240) + 8;
    let y = ((k * 71) % 240) + 8;
    const pts: Array<[number, number]> = [[x, y]];
    for (let s = 0; s < 5; s++) {
      x += Math.sin(k * 3 + s * 2.1) * 18;
      y += Math.cos(k * 2 + s * 1.9) * 16;
      pts.push([x, y]);
    }
    // Faint pale chipped porcelain highlight adjacent to fissure
    ctx.strokeStyle = 'rgba(182, 198, 204, 0.28)';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    pts.forEach(([px, py], idx) => (idx === 0 ? ctx.moveTo(px + 1.2, py + 1.0) : ctx.lineTo(px + 1.2, py + 1.0)));
    ctx.stroke();

    // Deep dark grime-filled crack
    ctx.strokeStyle = 'rgba(9, 12, 16, 0.82)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    pts.forEach(([px, py], idx) => (idx === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py)));
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

/** Aged yellowed stained plush/felt texture for Cursed Blue Mascot belly & dormant paws */
function createStainedPlushTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#c2b6a0';
  ctx.fillRect(0, 0, 256, 256);

  // Damp mildew, tea-stain & dust patches
  for (let i = 0; i < 60; i++) {
    const x = (Math.sin(i * 29.3) * 0.5 + 0.5) * 256;
    const y = (Math.cos(i * 53.7) * 0.5 + 0.5) * 256;
    const r = 12 + (i % 6) * 10;
    const g = ctx.createRadialGradient(x, y, 2, x, y, r);
    g.addColorStop(0, i % 2 === 0 ? 'rgba(84, 70, 52, 0.30)' : 'rgba(42, 34, 28, 0.24)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Fine worn fabric/plush fiber stipple
  for (let i = 0; i < 1800; i++) {
    const x = (i * 61) % 256;
    const y = (i * 113) % 256;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(48, 40, 30, 0.14)' : 'rgba(232, 224, 206, 0.10)';
    ctx.fillRect(x, y, 2, 1);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

/** 512x512 genuinely terrifying face texture for Nobita's House Cursed Blue Mascot */
function createHorrorMascotFaceTexture(awake: boolean): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  if (!ctx) return null;

  // Stained dirty ivory porcelain muzzle with aged vignette patina
  const bg = ctx.createRadialGradient(256, 248, 28, 256, 256, 276);
  bg.addColorStop(0, awake ? '#d4cbb8' : '#d6cfc0');
  bg.addColorStop(0.64, awake ? '#9e927f' : '#aba292');
  bg.addColorStop(1, '#3e372f');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 512);

  // Subtle grime mottling & crazing patina across porcelain mask
  for (let i = 0; i < 55; i++) {
    const x = (Math.sin(i * 47.1) * 0.5 + 0.5) * 512;
    const y = (Math.cos(i * 73.9) * 0.5 + 0.5) * 512;
    const r = 18 + (i % 6) * 14;
    const g = ctx.createRadialGradient(x, y, 2, x, y, r);
    g.addColorStop(0, i % 2 === 0 ? 'rgba(42, 34, 24, 0.16)' : 'rgba(20, 16, 14, 0.12)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Deep porcelain cracks with chipped glaze highlights
  ctx.lineCap = 'round';
  const cracks = [
    [[148, 86], [174, 140], [160, 198], [186, 244]],
    [[370, 96], [344, 154], [362, 212], [336, 268]],
    [[256, 260], [254, 330]],
    [[82, 310], [134, 336], [172, 326]],
    [[430, 294], [382, 322], [344, 314]],
    [[208, 70], [218, 128], [202, 162]],
    [[310, 82], [296, 134], [312, 166]],
  ];
  for (const line of cracks) {
    ctx.strokeStyle = 'rgba(232, 224, 208, 0.34)';
    ctx.lineWidth = 4.2;
    ctx.beginPath();
    line.forEach(([x, y], idx) => (idx === 0 ? ctx.moveTo(x + 1.5, y + 1.2) : ctx.lineTo(x + 1.5, y + 1.2)));
    ctx.stroke();

    ctx.strokeStyle = 'rgba(18, 13, 12, 0.86)';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    line.forEach(([x, y], idx) => (idx === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
    ctx.stroke();
  }

  // Hollow sunken black eye sockets
  for (const side of [-1, 1]) {
    const ex = 256 + side * 68;
    const ey = 174;
    // Bruised dark orbital rim
    const rim = ctx.createRadialGradient(ex, ey, 28, ex, ey, 72);
    rim.addColorStop(0, 'rgba(6, 4, 8, 0.99)');
    rim.addColorStop(0.65, 'rgba(22, 12, 14, 0.78)');
    rim.addColorStop(1, 'rgba(22, 12, 14, 0)');
    ctx.fillStyle = rim;
    ctx.beginPath();
    ctx.ellipse(ex, ey, 68, 82, side * 0.08, 0, Math.PI * 2);
    ctx.fill();

    // Pitch-black hollow cavity
    ctx.fillStyle = '#050406';
    ctx.beginPath();
    ctx.ellipse(ex, ey, 46, 60, side * 0.06, 0, Math.PI * 2);
    ctx.fill();

    if (awake) {
      // Weeping black ichor streaks running down cheeks
      ctx.fillStyle = 'rgba(10, 6, 8, 0.85)';
      ctx.beginPath();
      ctx.moveTo(ex - 16, ey + 48);
      ctx.quadraticCurveTo(ex - 6, ey + 110, ex - 12, ey + 162);
      ctx.lineTo(ex + 6, ey + 148);
      ctx.quadraticCurveTo(ex + 10, ey + 96, ex + 18, ey + 48);
      ctx.closePath();
      ctx.fill();

      // Hyper-creepy tiny human bloodshot eye staring right out of the black void!
      ctx.fillStyle = '#e7dfcf';
      ctx.beginPath();
      ctx.arc(ex, ey + 4, 24, 0, Math.PI * 2);
      ctx.fill();

      // Ruptured crimson eye veins
      ctx.strokeStyle = 'rgba(165, 18, 22, 0.75)';
      ctx.lineWidth = 1.6;
      for (let v = 0; v < 9; v++) {
        const ang = (v / 9) * Math.PI * 2 + side;
        ctx.beginPath();
        ctx.moveTo(ex + Math.cos(ang) * 23, ey + 4 + Math.sin(ang) * 23);
        ctx.lineTo(ex + Math.cos(ang + 0.15) * 11, ey + 4 + Math.sin(ang + 0.15) * 11);
        ctx.stroke();
      }

      // Dilated pinpoint staring iris + glowing red rim
      ctx.fillStyle = '#5a0e12';
      ctx.beginPath();
      ctx.arc(ex, ey + 4, 11.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#040204';
      ctx.beginPath();
      ctx.arc(ex, ey + 4, 6.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(ex - 4, ey - 1, 2.8, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Dormant: dead dull glassy porcelain doll eyes staring blankly
      ctx.fillStyle = '#9e978b';
      ctx.beginPath();
      ctx.ellipse(ex, ey, 34, 44, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0d0c10';
      ctx.beginPath();
      ctx.arc(ex, ey + 6, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(235, 232, 224, 0.55)';
      ctx.beginPath();
      ctx.arc(ex - 4, ey + 1, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Torn jagged whisker scars on both cheeks
  ctx.strokeStyle = '#1c1718';
  ctx.lineWidth = 4.2;
  ctx.lineCap = 'round';
  for (const side of [-1, 1]) {
    for (let w = -1; w <= 1; w++) {
      ctx.beginPath();
      ctx.moveTo(256 + side * 66, 268 + w * 24);
      ctx.lineTo(256 + side * 195, 254 + w * 40);
      ctx.stroke();
    }
  }

  if (awake) {
    // Grotesquely stretched ear-to-ear unhinged grin with dark gums & stained human teeth!
    ctx.fillStyle = '#120305';
    ctx.beginPath();
    ctx.moveTo(74, 316);
    ctx.quadraticCurveTo(256, 360, 438, 316);
    ctx.quadraticCurveTo(408, 466, 256, 474);
    ctx.quadraticCurveTo(104, 466, 74, 316);
    ctx.closePath();
    ctx.fill();

    // Bleeding raw gum border
    ctx.strokeStyle = '#5c0e14';
    ctx.lineWidth = 10;
    ctx.stroke();

    // Upper & lower rows of irregular yellowed human teeth
    for (let t = 0; t < 15; t++) {
      const u = t / 14;
      const tx = 98 + u * 316;
      const arch = Math.sin(u * Math.PI) * 26;
      const w = 17 + (t % 3) * 3;
      const h = 34 + ((t * 7) % 14);
      ctx.fillStyle = t % 2 === 0 ? '#dcd2b0' : '#bfb187';
      ctx.strokeStyle = '#382a1a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(tx - w * 0.5, 326 + arch * 0.5, w, h, 3);
      ctx.fill();
      ctx.stroke();

      // Lower teeth
      ctx.fillStyle = t % 2 === 1 ? '#d4c8a2' : '#b2a277';
      ctx.beginPath();
      ctx.roundRect(tx - w * 0.48, 432 - h * 0.8 + arch * 0.2, w * 0.94, h * 0.85, 3);
      ctx.fill();
      ctx.stroke();
    }
  } else {
    // Dormant eerily still painted smile
    ctx.strokeStyle = '#2c2424';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(138, 344);
    ctx.quadraticCurveTo(256, 404, 374, 344);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** 512x512 drowned screaming pale corpse face trapped inside Washing Machine drum */
function createHorrorWasherFaceTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#07080b';
  ctx.fillRect(0, 0, 512, 512);

  // Waterlogged pale blue-grey human head emerging from black spin drum
  const fg = ctx.createRadialGradient(256, 248, 22, 256, 256, 215);
  fg.addColorStop(0, '#c6ccc8');
  fg.addColorStop(0.62, '#828b88');
  fg.addColorStop(0.88, '#283034');
  fg.addColorStop(1, '#07080b');
  ctx.fillStyle = fg;
  ctx.beginPath();
  ctx.ellipse(256, 256, 174, 214, 0, 0, Math.PI * 2);
  ctx.fill();

  // Sunken hollow crying sockets + terrified/enraged bloodshot human eyes
  for (const side of [-1, 1]) {
    const ex = 256 + side * 64;
    const ey = 194;
    ctx.fillStyle = '#08090c';
    ctx.beginPath();
    ctx.ellipse(ex, ey, 44, 34, side * 0.14, 0, Math.PI * 2);
    ctx.fill();

    // Glowing wet white eye + crimson veins + dilated staring pupil
    ctx.fillStyle = '#e8eae2';
    ctx.beginPath();
    ctx.ellipse(ex, ey, 26, 20, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#991b1b';
    ctx.lineWidth = 2;
    for (let v = 0; v < 7; v++) {
      const a = (v / 7) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(ex + Math.cos(a) * 24, ey + Math.sin(a) * 18);
      ctx.lineTo(ex + Math.cos(a) * 10, ey + Math.sin(a) * 8);
      ctx.stroke();
    }
    ctx.fillStyle = '#050507';
    ctx.beginPath();
    ctx.arc(ex, ey, 8.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ff3b3b';
    ctx.beginPath();
    ctx.arc(ex, ey, 3.0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Hollow skeletal nasal cavity
  ctx.fillStyle = '#14171a';
  ctx.beginPath();
  ctx.moveTo(256, 224);
  ctx.lineTo(234, 272);
  ctx.lineTo(278, 272);
  ctx.closePath();
  ctx.fill();

  // Wide screaming cavernous mouth filled with jagged human teeth
  ctx.fillStyle = '#0e0204';
  ctx.beginPath();
  ctx.ellipse(256, 366, 86, 84, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#4f1318';
  ctx.lineWidth = 10;
  ctx.stroke();

  for (let t = 0; t < 11; t++) {
    const tx = 186 + t * 14;
    ctx.fillStyle = t % 2 === 0 ? '#dbd3ba' : '#b2a686';
    ctx.fillRect(tx, 290, 11, 30 + (t % 3) * 6);
    ctx.fillRect(tx, 412 - (t % 3) * 5, 11, 28 + (t % 2) * 6);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** 512x512 frostbitten demon-corpse face inside the Refrigerator chasm */
function createHorrorFridgeDemonFaceTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#060a10';
  ctx.fillRect(0, 0, 512, 512);

  // Frost-bitten cyan-pale gaunt human demon face
  const fg = ctx.createRadialGradient(256, 240, 20, 256, 256, 228);
  fg.addColorStop(0, '#c8d8df');
  fg.addColorStop(0.62, '#697f8d');
  fg.addColorStop(0.9, '#19242e');
  fg.addColorStop(1, '#060a10');
  ctx.fillStyle = fg;
  ctx.beginPath();
  ctx.ellipse(256, 256, 194, 224, 0, 0, Math.PI * 2);
  ctx.fill();

  // Deep furrowed demon brow & frost cracks
  ctx.strokeStyle = '#0c1218';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.moveTo(116, 124);
  ctx.lineTo(234, 174);
  ctx.moveTo(396, 124);
  ctx.lineTo(278, 174);
  ctx.stroke();

  // Burning crimson-rimmed frostbitten eyes inside sunken sockets
  for (const side of [-1, 1]) {
    const ex = 256 + side * 78;
    const ey = 186;
    ctx.fillStyle = '#05070a';
    ctx.beginPath();
    ctx.ellipse(ex, ey, 50, 34, side * -0.22, 0, Math.PI * 2);
    ctx.fill();

    const glow = ctx.createRadialGradient(ex, ey, 2, ex, ey, 28);
    glow.addColorStop(0, '#ffffff');
    glow.addColorStop(0.35, '#ff3b3b');
    glow.addColorStop(1, 'rgba(180, 12, 24, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(ex, ey, 28, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#050204';
    ctx.beginPath();
    ctx.arc(ex, ey, 6.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Wide frozen roaring jaw packed with icicle-sharp & human teeth
  ctx.fillStyle = '#0e0206';
  ctx.beginPath();
  ctx.moveTo(92, 304);
  ctx.quadraticCurveTo(256, 336, 420, 304);
  ctx.quadraticCurveTo(388, 456, 256, 464);
  ctx.quadraticCurveTo(124, 456, 92, 304);
  ctx.closePath();
  ctx.fill();

  for (let t = 0; t < 13; t++) {
    const u = t / 12;
    const tx = 114 + u * 284;
    ctx.fillStyle = t % 3 === 0 ? '#d8eef5' : '#cfc5a7';
    ctx.beginPath();
    ctx.moveTo(tx - 10, 314);
    ctx.lineTo(tx, 370 + (t % 2) * 14);
    ctx.lineTo(tx + 10, 314);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(tx - 9, 446);
    ctx.lineTo(tx, 396 - (t % 2) * 12);
    ctx.lineTo(tx + 9, 446);
    ctx.closePath();
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** 512x512 hyper-scary analog-horror staring human corpse face pressed against the Old Box TV glass */
function createZombieTvTexture(altFrame = false): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  if (!ctx) return null;

  // Cold analog VHS CRT phosphor void
  ctx.fillStyle = '#040807';
  ctx.fillRect(0, 0, 512, 512);

  // Heavy CRT snow static grain
  for (let i = 0; i < 4200; i++) {
    const x = (Math.sin(i * 19.3 + (altFrame ? 7 : 0)) * 0.5 + 0.5) * 512;
    const y = (Math.cos(i * 47.9 + (altFrame ? 11 : 0)) * 0.5 + 0.5) * 512;
    const v = 35 + ((i * 29) % 140);
    ctx.fillStyle = `rgba(${v}, ${v + 18}, ${v + 8}, 0.28)`;
    ctx.fillRect(x, y, 4, 2);
  }

  // Gaunt pale analog-horror human face pressed right up against the screen glass
  const fg = ctx.createRadialGradient(256, 250, 26, 256, 256, 224);
  fg.addColorStop(0, altFrame ? '#d2d8cc' : '#c6cec2');
  fg.addColorStop(0.58, '#778376');
  fg.addColorStop(0.86, '#232c28');
  fg.addColorStop(1, 'rgba(4, 8, 7, 0)');
  ctx.fillStyle = fg;
  ctx.beginPath();
  ctx.ellipse(256, 252, 184, 222, 0, 0, Math.PI * 2);
  ctx.fill();

  // Deep gaunt cheekbone hollows & forehead tension lines
  ctx.fillStyle = 'rgba(18, 22, 20, 0.54)';
  ctx.beginPath();
  ctx.ellipse(142, 304, 34, 62, -0.25, 0, Math.PI * 2);
  ctx.ellipse(370, 304, 34, 62, 0.25, 0, Math.PI * 2);
  ctx.fill();

  // Hollow bruised eye sockets with hyper-realistic asymmetric staring human eyes
  for (const side of [-1, 1]) {
    const ex = 256 + side * 74;
    const ey = altFrame ? 190 + side * 6 : 196;

    const rim = ctx.createRadialGradient(ex, ey, 22, ex, ey, 68);
    rim.addColorStop(0, 'rgba(5, 6, 8, 0.98)');
    rim.addColorStop(0.7, 'rgba(28, 20, 24, 0.65)');
    rim.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = rim;
    ctx.beginPath();
    ctx.ellipse(ex, ey, 62, 54, 0, 0, Math.PI * 2);
    ctx.fill();

    // Unblinking wide staring bloodshot sclera
    ctx.fillStyle = '#ecebe0';
    ctx.beginPath();
    ctx.ellipse(ex, ey, 36, altFrame ? 32 : 27, 0, 0, Math.PI * 2);
    ctx.fill();

    // Ruptured crimson capillaries
    ctx.strokeStyle = 'rgba(155, 22, 22, 0.72)';
    ctx.lineWidth = 1.8;
    for (let v = 0; v < 8; v++) {
      const a = (v / 8) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(ex + Math.cos(a) * 34, ey + Math.sin(a) * 26);
      ctx.lineTo(ex + Math.cos(a + 0.1) * 14, ey + Math.sin(a + 0.1) * 10);
      ctx.stroke();
    }

    // Tiny terrified/manic pinpoint pupil staring straight at player!
    ctx.fillStyle = '#241818';
    ctx.beginPath();
    ctx.arc(ex + (altFrame ? side * 3 : 0), ey, 10.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#030203';
    ctx.beginPath();
    ctx.arc(ex + (altFrame ? side * 3 : 0), ey, 5.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(ex - 4, ey - 4, 2.6, 0, Math.PI * 2);
    ctx.fill();
  }

  // Emaciated nose & dark nostrils
  ctx.fillStyle = '#181c1a';
  ctx.beginPath();
  ctx.ellipse(244, 268, 9, 14, 0.25, 0, Math.PI * 2);
  ctx.ellipse(268, 268, 9, 14, -0.25, 0, Math.PI * 2);
  ctx.fill();

  // Unhinged screaming analog-horror jaw
  const mouthH = altFrame ? 96 : 74;
  ctx.fillStyle = '#0a0204';
  ctx.beginPath();
  ctx.ellipse(256, 378, 94, mouthH, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#4a1216';
  ctx.lineWidth = 10;
  ctx.stroke();

  // Yellowed irregular human teeth rows
  for (let t = 0; t < 12; t++) {
    const tx = 174 + t * 14.5;
    ctx.fillStyle = t % 2 === 0 ? '#dbd2b4' : '#b2a684';
    ctx.fillRect(tx, 378 - mouthH + 8, 11, 28 + (t % 3) * 5);
    ctx.fillRect(tx, 378 + mouthH - 34, 11, 26 + ((t + 1) % 3) * 4);
  }

  // CRT horizontal scanlines & VHS glitch tear
  ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
  for (let y = 0; y < 512; y += 6) {
    ctx.fillRect(0, y, 512, 2.5);
  }
  if (altFrame) {
    ctx.fillStyle = 'rgba(180, 255, 220, 0.16)';
    ctx.fillRect(0, 152, 512, 18);
    ctx.fillStyle = 'rgba(220, 40, 40, 0.18)';
    ctx.fillRect(0, 336, 512, 12);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** Powered-off dark reflective CRT glass texture for dormant Old Box TV */
function createTvOffTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  const g = ctx.createRadialGradient(48, 44, 8, 64, 64, 86);
  g.addColorStop(0, '#363c3e');
  g.addColorStop(0.5, '#1d2224');
  g.addColorStop(1, '#101315');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** 512x512 ruptured bloodshot giant human eye for Haunted Umbrella (Kasa-obake) */
function createUmbrellaEyeTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  if (!ctx) return null;

  // Raw crimson eyelid tissue rim
  ctx.fillStyle = '#4a1216';
  ctx.fillRect(0, 0, 512, 512);

  // Jaundiced bloodshot sclera
  const sg = ctx.createRadialGradient(256, 256, 40, 256, 256, 244);
  sg.addColorStop(0, '#faf6e8');
  sg.addColorStop(0.68, '#e3d5b8');
  sg.addColorStop(0.92, '#b04842');
  sg.addColorStop(1, '#4a1216');
  ctx.fillStyle = sg;
  ctx.beginPath();
  ctx.arc(256, 256, 240, 0, Math.PI * 2);
  ctx.fill();

  // Dense spiderweb of ruptured bloodshot capillaries
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * Math.PI * 2;
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(176, 18, 22, 0.78)' : 'rgba(128, 12, 16, 0.56)';
    ctx.lineWidth = 2.0 + (i % 3);
    ctx.beginPath();
    ctx.moveTo(256 + Math.cos(a) * 238, 256 + Math.sin(a) * 238);
    ctx.quadraticCurveTo(
      256 + Math.cos(a + 0.16) * 164,
      256 + Math.sin(a + 0.16) * 164,
      256 + Math.cos(a - 0.08) * 104,
      256 + Math.sin(a - 0.08) * 104
    );
    ctx.stroke();
  }

  // Sickly amber-crimson striated human iris
  const ig = ctx.createRadialGradient(256, 256, 22, 256, 256, 108);
  ig.addColorStop(0, '#2e0808');
  ig.addColorStop(0.45, '#b8241c');
  ig.addColorStop(0.82, '#d48d22');
  ig.addColorStop(1, '#2a0c08');
  ctx.fillStyle = ig;
  ctx.beginPath();
  ctx.arc(256, 256, 108, 0, Math.PI * 2);
  ctx.fill();

  // Iris fibers
  ctx.strokeStyle = 'rgba(30, 8, 6, 0.45)';
  ctx.lineWidth = 2;
  for (let f = 0; f < 44; f++) {
    const a = (f / 44) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(256 + Math.cos(a) * 44, 256 + Math.sin(a) * 44);
    ctx.lineTo(256 + Math.cos(a) * 104, 256 + Math.sin(a) * 104);
    ctx.stroke();
  }

  // Dilated pitch-black staring pupil
  ctx.fillStyle = '#040204';
  ctx.beginPath();
  ctx.arc(256, 256, 46, 0, Math.PI * 2);
  ctx.fill();

  // Wet glistening specular catchlights
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(224, 220, 18, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(286, 286, 8, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** Weathered rust, grime, scratches & dried blood streaks for awakened white appliances */
function createWeatheredEnamelTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#c8cbc8';
  ctx.fillRect(0, 0, 256, 256);

  // Grime, mold & rust patches
  for (let i = 0; i < 70; i++) {
    const x = (Math.sin(i * 39.1) * 0.5 + 0.5) * 256;
    const y = (Math.cos(i * 61.7) * 0.5 + 0.5) * 256;
    const r = 12 + (i % 6) * 10;
    const g = ctx.createRadialGradient(x, y, 2, x, y, r);
    if (i % 3 === 0) {
      g.addColorStop(0, 'rgba(66, 38, 24, 0.42)');
      g.addColorStop(1, 'rgba(66, 38, 24, 0)');
    } else if (i % 3 === 1) {
      g.addColorStop(0, 'rgba(32, 36, 34, 0.34)');
      g.addColorStop(1, 'rgba(32, 36, 34, 0)');
    } else {
      g.addColorStop(0, 'rgba(104, 14, 18, 0.28)');
      g.addColorStop(1, 'rgba(104, 14, 18, 0)');
    }
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Vertical dried blood & rust drips
  for (let d = 0; d < 22; d++) {
    const dx = ((d * 47 + 11) % 240) + 8;
    const dy = ((d * 31) % 150) + 10;
    const len = 30 + (d % 5) * 18;
    ctx.strokeStyle = d % 2 === 0 ? 'rgba(88, 12, 16, 0.55)' : 'rgba(62, 34, 20, 0.48)';
    ctx.lineWidth = 1.6 + (d % 3) * 1.1;
    ctx.beginPath();
    ctx.moveTo(dx, dy);
    ctx.lineTo(dx + Math.sin(d) * 4, dy + len);
    ctx.stroke();
  }

  // Deep claw scratch gouges
  ctx.strokeStyle = 'rgba(20, 18, 22, 0.62)';
  ctx.lineWidth = 1.4;
  for (let s = 0; s < 14; s++) {
    const sx = ((s * 67) % 210) + 16;
    const sy = ((s * 83) % 210) + 16;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx + 26, sy + 18);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

/** Rotting cracked aged wood & dark stain texture for awakened Old Box TV */
function createCrackedWoodTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#4e311d';
  ctx.fillRect(0, 0, 256, 256);

  for (let y = 0; y < 256; y += 6) {
    ctx.strokeStyle = y % 12 === 0 ? 'rgba(20, 10, 6, 0.45)' : 'rgba(96, 62, 36, 0.25)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(85, y + Math.sin(y * 0.2) * 5, 170, y - Math.cos(y * 0.2) * 5, 256, y);
    ctx.stroke();
  }

  // Rot & scorch patches
  for (let i = 0; i < 24; i++) {
    const x = (Math.sin(i * 23.7) * 0.5 + 0.5) * 256;
    const y = (Math.cos(i * 41.9) * 0.5 + 0.5) * 256;
    const r = 18 + (i % 5) * 10;
    const g = ctx.createRadialGradient(x, y, 2, x, y, r);
    g.addColorStop(0, 'rgba(12, 8, 8, 0.58)');
    g.addColorStop(1, 'rgba(12, 8, 8, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** Blood-splattered mildewed tattered oil-paper texture for awakened Haunted Umbrella */
function createTatteredPaperTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#751517';
  ctx.fillRect(0, 0, 256, 256);

  // Dark veins & wet blood stains
  for (let i = 0; i < 42; i++) {
    const x = (Math.sin(i * 33.3) * 0.5 + 0.5) * 256;
    const y = (Math.cos(i * 57.1) * 0.5 + 0.5) * 256;
    const r = 12 + (i % 6) * 8;
    const g = ctx.createRadialGradient(x, y, 1, x, y, r);
    g.addColorStop(0, i % 2 === 0 ? 'rgba(24, 4, 6, 0.64)' : 'rgba(130, 8, 12, 0.42)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Radial bamboo rib shadows
  ctx.strokeStyle = 'rgba(18, 6, 6, 0.6)';
  ctx.lineWidth = 3;
  for (let r = 0; r < 14; r++) {
    const x = (r / 14) * 256;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 256);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

// ============================================================================
// MAIN HAUNTED MONSTER VISUAL CLASS (6 TERRIFYING MONSTERS!)
// ============================================================================

/**
 * High-craft composite 3D procedural Horror Monster visual with realistic anatomical
 * human-like arms, 5-fingered gnarled hands, bare muscular human legs/feet, and
 * 512x512 horror faces.
 *
 * Supports all 6 horror monsters:
 *  0. doraemon_mascot  (Nobita's House: Cursed Blue Mascot with unhinged toothed jaw & human limbs)
 *  1. washing_machine  (Heavy roaring drum with drowned screaming face & muscular human limbs)
 *  2. refrigerator     (Towering frostbitten horned demon face & massive veined human limbs)
 *  3. vacuum_cleaner   (Crawling 4-armed human-limbed horror spider with snapping corpse-goblin head)
 *  4. old_tv           (Vintage CRT with staring analog-horror corpse face & gaunt human limbs)
 *  5. haunted_umbrella (Kasa-obake with giant bloodshot eye, toothed maw, tongue, human arms & bare leg in clog)
 */
export class HauntedFurnitureVisual implements ICreatureVisual {
  public readonly root = new THREE.Group();
  public readonly headAnchor = new THREE.Group();
  public readonly monsterType: FurnitureMonsterType;

  private readonly bodyRig = new THREE.Group();
  private readonly dormantOnlyGroup = new THREE.Group();
  private readonly monsterPartsGroup = new THREE.Group();
  private readonly burstGroup = new THREE.Group();
  private readonly smokePuffs: SmokePuff[] = [];
  private burstRingMesh: THREE.Mesh | null = null;
  private burstRingMat: THREE.MeshBasicMaterial | null = null;
  private burstLightMesh: THREE.Mesh | null = null;
  private burstLightMat: THREE.MeshBasicMaterial | null = null;

  // Articulated rig pivots populated per monster type
  private leftArmPivot: THREE.Group | null = null;
  private leftForearmPivot: THREE.Group | null = null;
  private rightArmPivot: THREE.Group | null = null;
  private rightForearmPivot: THREE.Group | null = null;
  private leftLegPivot: THREE.Group | null = null;
  private rightLegPivot: THREE.Group | null = null;
  private doorPivotA: THREE.Group | null = null;
  private doorPivotB: THREE.Group | null = null;
  private drumSpinner: THREE.Group | null = null;
  private headPivot: THREE.Group | null = null;
  private jawPivot: THREE.Group | null = null;
  private quadLegs: THREE.Group[] = [];
  private neckSegs: THREE.Group[] = [];
  private tongueSegs: THREE.Group[] = [];
  private antennaL: THREE.Group | null = null;
  private antennaR: THREE.Group | null = null;
  private eyeMesh: THREE.Mesh | null = null;
  private tvScreenMat: THREE.MeshStandardMaterial | null = null;
  private tvOffTex: THREE.CanvasTexture | null = null;
  private tvZombieTex: THREE.CanvasTexture | null = null;
  private tvZombieAltTex: THREE.CanvasTexture | null = null;
  private mascotFaceMat: THREE.MeshStandardMaterial | null = null;
  private mascotDormantTex: THREE.CanvasTexture | null = null;
  private mascotAwakeTex: THREE.CanvasTexture | null = null;
  private shellMat: THREE.MeshStandardMaterial | null = null;
  private doorShellMat: THREE.MeshStandardMaterial | null = null;
  private awakenedShellTex: THREE.CanvasTexture | null = null;
  private shellDormantColor: string | null = null;
  private shellAwakeColor: string | null = null;
  private shellDoorDormantColor: string | null = null;
  private shellDormantRoughness: number | null = null;
  private shellAwakeRoughness: number | null = null;
  private emissiveMats: THREE.MeshStandardMaterial[] = [];
  private emissiveTargets: number[] = [];

  // Shared horror flesh materials per instance
  private fleshMat!: THREE.MeshStandardMaterial;
  private nailMat!: THREE.MeshStandardMaterial;
  private bloodTipMat!: THREE.MeshStandardMaterial;
  private rotCuffMat!: THREE.MeshStandardMaterial;
  private bloodToothMat!: THREE.MeshStandardMaterial;
  private darkHairMat!: THREE.MeshStandardMaterial;

  private readonly geometries: THREE.BufferGeometry[] = [];
  private readonly materials: THREE.Material[] = [];
  private readonly textures: THREE.Texture[] = [];
  private readonly castMeshes: THREE.Mesh[] = [];

  private quality: QualityTier = 'medium';
  private phase = 0;
  private transform01 = 0; // 0 = dormant, 1 = full awakened horror monster
  private burstTimer = 0;
  private lastAnim: CreatureAnimName = 'sleep';
  private skinId: string;
  private baseBodyY = 0;
  private tvFlickerTimer = 0;
  private tvAltFrame = false;
  private cutsceneHeadTiltTarget = 0;
  private cutsceneHeadTiltCurrent = 0;
  private externalHopOffsetY = 0;
  private externalHopPhase01 = 0;

  constructor(typeOrSkin: FurnitureMonsterType | ICreatureSkin = 'washing_machine') {
    if (typeof typeOrSkin === 'string') {
      this.monsterType = typeOrSkin;
      this.skinId = `furniture_${typeOrSkin}`;
    } else {
      this.monsterType = archetypeToFurnitureMonster(typeOrSkin.archetypeId);
      this.skinId = `furniture_${this.monsterType}`;
    }

    this.root.name = `haunted_furniture_${this.monsterType}`;
    this.root.add(this.bodyRig);
    this.bodyRig.add(this.dormantOnlyGroup);
    this.bodyRig.add(this.monsterPartsGroup);
    this.root.add(this.burstGroup);

    // Shared anatomical corpse-flesh materials (reused across all human arms, hands, legs & feet)
    const fleshTex = this.trackTex(createCorpseFleshTexture());
    this.fleshMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#c6b3a5',
        map: fleshTex ?? undefined,
        bumpMap: fleshTex ?? undefined,
        bumpScale: 0.008,
        roughness: 0.66,
        metalness: 0.02,
        envMapIntensity: 0.42,
      })
    );
    this.nailMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#190e0f',
        roughness: 0.22,
        metalness: 0.08,
        envMapIntensity: 0.65,
      })
    );
    this.bloodTipMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#450609',
        roughness: 0.12,
        metalness: 0.06,
        envMapIntensity: 0.78,
      })
    );
    this.rotCuffMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#260e10',
        roughness: 0.78,
        metalness: 0.03,
        envMapIntensity: 0.32,
      })
    );
    this.bloodToothMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#cfc398',
        roughness: 0.32,
        metalness: 0.03,
        envMapIntensity: 0.55,
      })
    );
    this.darkHairMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#0e0d11',
        roughness: 0.84,
        metalness: 0.04,
        envMapIntensity: 0.28,
      })
    );

    // Grounded contact shadow disc
    const shadowMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: '#100c12',
        transparent: true,
        opacity: 0.42,
        depthWrite: false,
      })
    );
    const shadowRadius =
      this.monsterType === 'haunted_umbrella'
        ? 0.28
        : this.monsterType === 'vacuum_cleaner'
          ? 0.44
          : 0.54;
    const shadowGeo = this.trackGeo(new THREE.CircleGeometry(shadowRadius, 20));
    shadowGeo.rotateX(-Math.PI / 2);
    const shadowMesh = new THREE.Mesh(shadowGeo, shadowMat);
    shadowMesh.position.set(0, 0.015, 0);
    this.root.add(shadowMesh);

    switch (this.monsterType) {
      case 'doraemon_mascot':
        this.buildDoraemonMascot();
        break;
      case 'washing_machine':
        this.buildWashingMachine();
        break;
      case 'refrigerator':
        this.buildRefrigerator();
        break;
      case 'vacuum_cleaner':
        this.buildVacuumCleaner();
        break;
      case 'old_tv':
        this.buildOldBoxTv();
        break;
      case 'haunted_umbrella':
        this.buildHauntedUmbrella();
        break;
    }

    this.buildTransformBurstPool();
    this.applyTransformBlend(0);
  }

  private trackGeo<T extends THREE.BufferGeometry>(g: T): T {
    this.geometries.push(g);
    return g;
  }

  private trackMat<T extends THREE.Material>(m: T): T {
    this.materials.push(m);
    return m;
  }

  private trackTex<T extends THREE.Texture>(t: T | null): T | null {
    if (t) this.textures.push(t);
    return t;
  }

  private addMesh(
    parent: THREE.Object3D,
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    x = 0,
    y = 0,
    z = 0,
    castShadow = true
  ): THREE.Mesh {
    const m = new THREE.Mesh(this.trackGeo(geo), mat);
    m.position.set(x, y, z);
    m.castShadow = castShadow;
    m.receiveShadow = true;
    if (castShadow) this.castMeshes.push(m);
    parent.add(m);
    return m;
  }

  // ==========================================================================
  // REUSABLE ANATOMICAL REALISTIC HUMAN HORROR LIMB BUILDERS
  // (Sculpted LatheGeometry muscles, elbows/knees, palms, 5 articulated gnarled
  //  fingers with fingernails, bare pale human feet & 5 toes!)
  // ==========================================================================

  private buildHumanHorrorArm(
    side: -1 | 1,
    scale = 1.0,
    lengthScale = 1.0,
    customFlesh?: THREE.Material
  ): HumanArmRig {
    const skin = customFlesh ?? this.fleshMat;
    const shoulderPivot = new THREE.Group();

    // Torn fleshy/dark emergence socket cuff + jagged ripped teeth/sinews where the human arm bursts out!
    const cuff = this.addMesh(
      shoulderPivot,
      new THREE.TorusGeometry(0.088 * scale, 0.028 * scale, 8, 12),
      this.rotCuffMat,
      0,
      0,
      0,
      false
    );
    cuff.rotation.y = Math.PI / 2;
    for (let sp = 0; sp < 6; sp++) {
      const ang = (sp / 6) * Math.PI * 2;
      const shard = this.addMesh(
        shoulderPivot,
        new THREE.ConeGeometry(0.022 * scale, 0.075 * scale, 4),
        this.rotCuffMat,
        side * 0.015 * scale,
        Math.cos(ang) * 0.085 * scale,
        Math.sin(ang) * 0.085 * scale,
        false
      );
      shard.rotation.z = -side * 0.85;
      shard.rotation.x = ang;
    }

    // Deltoid shoulder ball + exposed dark sinew tendon cord
    this.addMesh(
      shoulderPivot,
      new THREE.SphereGeometry(0.084 * scale, 12, 10),
      skin,
      side * 0.03 * scale,
      -0.02 * scale,
      0
    );

    // Sculpted anatomical upper arm (bicep/tricep contour -> elbow pinch)
    const upperLen = 0.36 * scale * lengthScale;
    const upperPts = [
      new THREE.Vector2(0.052 * scale, -upperLen),
      new THREE.Vector2(0.064 * scale, -upperLen * 0.72),
      new THREE.Vector2(0.076 * scale, -upperLen * 0.42),
      new THREE.Vector2(0.078 * scale, -upperLen * 0.15),
      new THREE.Vector2(0.068 * scale, 0),
    ];
    this.addMesh(
      shoulderPivot,
      new THREE.LatheGeometry(upperPts, 12),
      skin,
      side * 0.05 * scale,
      -0.02 * scale,
      0
    );

    // Bony elbow joint & forearm pivot
    const forearmPivot = new THREE.Group();
    forearmPivot.position.set(side * 0.05 * scale, -upperLen - 0.02 * scale, 0);
    shoulderPivot.add(forearmPivot);

    this.addMesh(
      forearmPivot,
      new THREE.SphereGeometry(0.056 * scale, 10, 8),
      skin,
      0,
      0,
      0
    );

    // Sculpted anatomical forearm (brachioradialis muscle swell -> slender bony wrist)
    const foreLen = 0.35 * scale * lengthScale;
    const forePts = [
      new THREE.Vector2(0.036 * scale, -foreLen),
      new THREE.Vector2(0.044 * scale, -foreLen * 0.72),
      new THREE.Vector2(0.062 * scale, -foreLen * 0.32),
      new THREE.Vector2(0.056 * scale, -foreLen * 0.08),
      new THREE.Vector2(0.050 * scale, 0),
    ];
    this.addMesh(
      forearmPivot,
      new THREE.LatheGeometry(forePts, 12),
      skin,
      0,
      0,
      0.012 * scale
    );

    // Wrist joint + flattened sculpted human palm
    const handGroup = new THREE.Group();
    handGroup.position.set(0, -foreLen - 0.015 * scale, 0.018 * scale);
    forearmPivot.add(handGroup);

    const palm = this.addMesh(
      handGroup,
      new THREE.SphereGeometry(0.058 * scale, 10, 8),
      skin,
      0,
      -0.042 * scale,
      0.01 * scale
    );
    palm.scale.set(1.02, 1.18, 0.56);

    // 4 Articulated Gnarled Human Fingers (index, middle, ring, pinky) + dark curved fingernails!
    const fingerSpecs = [
      { x: -0.042, len: 0.105, curl: 0.34 },
      { x: -0.015, len: 0.122, curl: 0.28 },
      { x: 0.014, len: 0.114, curl: 0.32 },
      { x: 0.040, len: 0.092, curl: 0.40 },
    ];
    for (const f of fingerSpecs) {
      const fx = f.x * scale * (side < 0 ? 1 : -1);
      const fLen = f.len * scale;
      // Swollen knuckle
      this.addMesh(
        handGroup,
        new THREE.SphereGeometry(0.014 * scale, 6, 6),
        skin,
        fx,
        -0.096 * scale,
        0.014 * scale,
        false
      );
      // Proximal phalanx
      const prox = this.addMesh(
        handGroup,
        new THREE.CylinderGeometry(0.012 * scale, 0.010 * scale, fLen * 0.55, 7),
        skin,
        fx,
        -0.096 * scale - fLen * 0.26,
        0.022 * scale,
        false
      );
      prox.rotation.x = -f.curl * 0.5;
      // Distal phalanx curled inward like grasping human claws
      const dist = this.addMesh(
        handGroup,
        new THREE.CylinderGeometry(0.0095 * scale, 0.0068 * scale, fLen * 0.52, 7),
        skin,
        fx,
        -0.096 * scale - fLen * 0.72,
        0.042 * scale,
        false
      );
      dist.rotation.x = -f.curl * 1.25;
      // Long blackened blood-dipped curved human fingernail
      const nail = this.addMesh(
        handGroup,
        new THREE.ConeGeometry(0.0080 * scale, 0.044 * scale, 5),
        this.bloodTipMat,
        fx,
        -0.096 * scale - fLen * 1.05,
        0.066 * scale,
        false
      );
      nail.rotation.x = Math.PI - f.curl * 1.65;
    }

    // Opposable Human Thumb with bent joint & nail
    const thumbX = -side * 0.056 * scale;
    const thumbProx = this.addMesh(
      handGroup,
      new THREE.CylinderGeometry(0.015 * scale, 0.012 * scale, 0.056 * scale, 7),
      skin,
      thumbX,
      -0.056 * scale,
      0.036 * scale,
      false
    );
    thumbProx.rotation.set(-0.55, 0, side * 0.55);
    const thumbTip = this.addMesh(
      handGroup,
      new THREE.CylinderGeometry(0.011 * scale, 0.008 * scale, 0.044 * scale, 7),
      skin,
      thumbX - side * 0.022 * scale,
      -0.092 * scale,
      0.062 * scale,
      false
    );
    thumbTip.rotation.set(-0.95, 0, side * 0.22);
    const thumbNail = this.addMesh(
      handGroup,
      new THREE.ConeGeometry(0.0078 * scale, 0.028 * scale, 5),
      this.nailMat,
      thumbX - side * 0.024 * scale,
      -0.116 * scale,
      0.082 * scale,
      false
    );
    thumbNail.rotation.x = Math.PI - 1.1;

    return { shoulderPivot, forearmPivot };
  }

  /** Realistic sculpted bare pale human leg with thigh, knee, muscular calf, ankle, arch & 5 toes */
  private buildHumanHorrorLeg(
    side: -1 | 1,
    scale = 1.0,
    legHeight = 0.58,
    customFlesh?: THREE.Material
  ): THREE.Group {
    const skin = customFlesh ?? this.fleshMat;
    const legPivot = new THREE.Group();

    const thighLen = legHeight * 0.48;
    const calfLen = legHeight * 0.46;

    // Torn emergence hip rim + jagged ripped flesh shards
    const hipCuff = this.addMesh(
      legPivot,
      new THREE.TorusGeometry(0.086 * scale, 0.024 * scale, 7, 10),
      this.rotCuffMat,
      0,
      0,
      0,
      false
    );
    hipCuff.rotation.x = Math.PI / 2;
    for (let sp = 0; sp < 6; sp++) {
      const ang = (sp / 6) * Math.PI * 2;
      const shard = this.addMesh(
        legPivot,
        new THREE.ConeGeometry(0.020 * scale, 0.068 * scale, 4),
        this.rotCuffMat,
        Math.cos(ang) * 0.085 * scale,
        -0.025 * scale,
        Math.sin(ang) * 0.085 * scale,
        false
      );
      shard.rotation.x = Math.PI * 0.88;
    }

    // Sculpted muscular human thigh
    const thighPts = [
      new THREE.Vector2(0.064 * scale, -thighLen),
      new THREE.Vector2(0.078 * scale, -thighLen * 0.65),
      new THREE.Vector2(0.094 * scale, -thighLen * 0.28),
      new THREE.Vector2(0.098 * scale, 0),
    ];
    this.addMesh(legPivot, new THREE.LatheGeometry(thighPts, 12), skin, 0, 0, 0);

    // Bony kneecap
    this.addMesh(
      legPivot,
      new THREE.SphereGeometry(0.066 * scale, 10, 8),
      skin,
      0,
      -thighLen,
      0.016 * scale
    );

    // Sculpted anatomical human calf (gastrocnemius swell -> narrow bony Achilles ankle)
    const calfPts = [
      new THREE.Vector2(0.044 * scale, -calfLen),
      new THREE.Vector2(0.052 * scale, -calfLen * 0.78),
      new THREE.Vector2(0.074 * scale, -calfLen * 0.36),
      new THREE.Vector2(0.066 * scale, -calfLen * 0.10),
      new THREE.Vector2(0.060 * scale, 0),
    ];
    this.addMesh(
      legPivot,
      new THREE.LatheGeometry(calfPts, 12),
      skin,
      0,
      -thighLen,
      -0.008 * scale
    );

    // Bare pale human foot (heel + arched instep + ball of foot + 5 individual toes with nails!)
    const footY = -(thighLen + calfLen);
    // Heel & ankle malleolus
    this.addMesh(
      legPivot,
      new THREE.SphereGeometry(0.048 * scale, 8, 8),
      skin,
      0,
      footY - 0.01 * scale,
      -0.016 * scale
    );
    // Instep / midfoot arch
    const instep = this.addMesh(
      legPivot,
      new THREE.SphereGeometry(0.060 * scale, 10, 8),
      skin,
      0,
      footY - 0.024 * scale,
      0.068 * scale
    );
    instep.scale.set(0.95, 0.56, 1.85);

    // 5 Distinct bare human toes gripping the floor!
    for (let t = 0; t < 5; t++) {
      const innerFirst = side < 0 ? 4 - t : t;
      const tx = (-0.042 + t * 0.021) * scale;
      const isBigToe = innerFirst === 0;
      const toeR = (isBigToe ? 0.014 : 0.0095 - innerFirst * 0.0007) * scale;
      const toeLen = (isBigToe ? 0.048 : 0.042 - innerFirst * 0.004) * scale;
      const toe = this.addMesh(
        legPivot,
        new THREE.CylinderGeometry(toeR * 0.85, toeR, toeLen, 6),
        skin,
        tx,
        footY - 0.036 * scale,
        0.155 * scale + toeLen * 0.35,
        false
      );
      toe.rotation.x = Math.PI * 0.52;
      // Darkened toenail
      const tNail = this.addMesh(
        legPivot,
        new THREE.BoxGeometry(toeR * 1.4, 0.005 * scale, toeR * 1.3),
        this.nailMat,
        tx,
        footY - 0.028 * scale,
        0.168 * scale + toeLen * 0.62,
        false
      );
      tNail.rotation.x = 0.25;
    }

    return legPivot;
  }

  // ==========================================================================
  // 0. NOBITA'S HOUSE: CURSED BLUE MASCOT (DORAEMON-LIKE HORROR MONSTER)
  //    Dormant: creepy slumped dusty vintage blue mascot doll
  //    Awakened: towering unhinged horror with sunken bloodshot human eyes,
  //    stretched tooth-packed snapping jaw, and long gaunt pale human arms & legs!
  // ==========================================================================
  private buildDoraemonMascot(): void {
    const blueTex = this.trackTex(createCursedMascotSkinTexture());
    const plushTex = this.trackTex(createStainedPlushTexture());
    const blueBodyMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#c2cdd4',
        map: blueTex ?? undefined,
        bumpMap: blueTex ?? undefined,
        bumpScale: 0.016,
        roughness: 0.62,
        metalness: 0.04,
        envMapIntensity: 0.46,
      })
    );
    const stainedWhiteMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#c6bca8',
        map: plushTex ?? undefined,
        bumpMap: plushTex ?? undefined,
        bumpScale: 0.008,
        roughness: 0.88,
        metalness: 0.0,
        envMapIntensity: 0.28,
      })
    );
    const frayedRedMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#631418',
        roughness: 0.90,
        metalness: 0.0,
        envMapIntensity: 0.26,
      })
    );
    const noseMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#6e1217',
        roughness: 0.28,
        metalness: 0.06,
        envMapIntensity: 0.58,
      })
    );
    const rustedBellMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#9b7b38',
        roughness: 0.38,
        metalness: 0.72,
        envMapIntensity: 0.75,
      })
    );
    const abyssMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#050304',
        roughness: 0.98,
        metalness: 0.0,
        envMapIntensity: 0.05,
      })
    );
    const bloodEyeGlow = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#1e0406',
        emissive: new THREE.Color('#cc1c1c'),
        emissiveIntensity: 0,
        roughness: 0.06,
        metalness: 0.12,
        envMapIntensity: 0.95,
      })
    );
    this.emissiveMats.push(bloodEyeGlow);
    this.emissiveTargets.push(0.95);

    this.mascotDormantTex = this.trackTex(createHorrorMascotFaceTexture(false));
    this.mascotAwakeTex = this.trackTex(createHorrorMascotFaceTexture(true));
    this.mascotFaceMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#d8d2c6',
        map: this.mascotDormantTex ?? undefined,
        bumpMap: this.mascotDormantTex ?? undefined,
        bumpScale: 0.015,
        roughness: 0.42,
        metalness: 0.03,
        envMapIntensity: 0.56,
      })
    );

    // Core cracked dusty blue mascot torso (sits at y = 0.72 -> lifts onto human legs when awakened!)
    const torsoPts = [
      new THREE.Vector2(0.18, 0.0),
      new THREE.Vector2(0.32, 0.10),
      new THREE.Vector2(0.37, 0.34),
      new THREE.Vector2(0.35, 0.62),
      new THREE.Vector2(0.24, 0.78),
      new THREE.Vector2(0.14, 0.84),
    ];
    this.addMesh(this.bodyRig, new THREE.LatheGeometry(torsoPts, 18), blueBodyMat, 0, 0.24, 0);

    // Stained white belly patch + torn 4D pocket
    const belly = this.addMesh(
      this.bodyRig,
      new THREE.SphereGeometry(0.31, 16, 12),
      stainedWhiteMat,
      0,
      0.62,
      0.14
    );
    belly.scale.set(0.95, 1.05, 0.65);

    // Torn dark 4D pocket chasm
    const pocket = this.addMesh(
      this.bodyRig,
      new THREE.CircleGeometry(0.19, 16, Math.PI, Math.PI),
      abyssMat,
      0,
      0.59,
      0.345,
      false
    );
    pocket.rotation.x = 0.05;

    // Frayed crimson collar + tarnished cracked bell
    const collar = this.addMesh(
      this.bodyRig,
      new THREE.TorusGeometry(0.21, 0.042, 10, 20),
      frayedRedMat,
      0,
      1.04,
      0.02
    );
    collar.rotation.x = Math.PI / 2;
    this.addMesh(this.bodyRig, new THREE.SphereGeometry(0.068, 12, 10), rustedBellMat, 0, 0.98, 0.25);
    this.addMesh(this.bodyRig, new THREE.BoxGeometry(0.09, 0.016, 0.03), abyssMat, 0, 0.96, 0.31, false);

    // Stubby dormant doll limbs (visible ONLY when sleeping/dormant)
    for (const side of [-1, 1] as const) {
      const dArm = this.addMesh(
        this.dormantOnlyGroup,
        new THREE.CylinderGeometry(0.072, 0.066, 0.26, 10),
        blueBodyMat,
        side * 0.38,
        0.74,
        0.04
      );
      dArm.rotation.z = side * 0.45;
      this.addMesh(this.dormantOnlyGroup, new THREE.SphereGeometry(0.082, 10, 8), stainedWhiteMat, side * 0.46, 0.60, 0.06);
      this.addMesh(this.dormantOnlyGroup, new THREE.SphereGeometry(0.125, 12, 8), stainedWhiteMat, side * 0.16, 0.12, 0.08);
    }

    // Large uncanny cracked porcelain head (rotates crookedly when awakened!)
    this.headPivot = new THREE.Group();
    this.headPivot.position.set(0, 1.08, 0.02);
    this.bodyRig.add(this.headPivot);

    // Blue cranium dome
    const cranium = this.addMesh(
      this.headPivot,
      new THREE.SphereGeometry(0.36, 20, 16),
      blueBodyMat,
      0,
      0.32,
      0
    );
    cranium.scale.set(1.04, 1.0, 1.02);

    // Sculpted horror face mask plate mapped with 512x512 sunken bloodshot eyes + stretched grin!
    const faceSphere = this.addMesh(
      this.headPivot,
      new THREE.SphereGeometry(0.348, 20, 16, -Math.PI * 0.42, Math.PI * 0.84, Math.PI * 0.14, Math.PI * 0.72),
      this.mascotFaceMat,
      0,
      0.31,
      0.038
    );
    faceSphere.rotation.y = Math.PI / 2;

    // Cracked dark-crimson bulb nose
    this.addMesh(this.headPivot, new THREE.SphereGeometry(0.056, 12, 10), noseMat, 0, 0.34, 0.39);

    // AWAKENED HORROR PARTS (Erupt out of the mascot on awakening!)
    // 1. Glowing crimson pinpoint retinas deep inside the hollow eye sockets
    const awakeHeadParts = new THREE.Group();
    awakeHeadParts.position.set(0, 1.08, 0.02);
    this.monsterPartsGroup.add(awakeHeadParts);

    for (const side of [-1, 1] as const) {
      this.addMesh(
        awakeHeadParts,
        new THREE.SphereGeometry(0.020, 8, 8),
        bloodEyeGlow,
        side * 0.105,
        0.44,
        0.378,
        false
      );
    }

    // 2. Unhinged protruding lower horror jaw packed with stained jagged human teeth!
    this.jawPivot = new THREE.Group();
    this.jawPivot.position.set(0, 0.18, 0.25);
    this.headPivot.add(this.jawPivot);
    const jawShell = this.addMesh(
      this.jawPivot,
      new THREE.BoxGeometry(0.32, 0.11, 0.22),
      abyssMat,
      0,
      -0.04,
      0.06,
      false
    );
    jawShell.visible = true;
    for (let t = 0; t < 8; t++) {
      const tx = -0.125 + t * 0.036;
      const tooth = this.addMesh(
        this.jawPivot,
        new THREE.ConeGeometry(0.015, 0.052, 5),
        this.bloodToothMat,
        tx,
        0.025,
        0.145,
        false
      );
      tooth.rotation.x = 0.12;
    }

    // 3. Exposed glistening ribs & dark writhing shadow-tendrils oozing out of the torn 4D belly pocket
    for (let r = 0; r < 3; r++) {
      for (const side of [-1, 1] as const) {
        const rib = this.addMesh(
          this.monsterPartsGroup,
          new THREE.TorusGeometry(0.085, 0.014, 6, 10, Math.PI * 0.72),
          this.bloodToothMat,
          side * 0.055,
          0.56 - r * 0.042,
          0.32,
          false
        );
        rib.rotation.set(0.32, side * 0.45, side < 0 ? 0.2 : Math.PI - 0.2);
      }
    }
    for (let t = 0; t < 5; t++) {
      const tx = -0.11 + t * 0.055;
      const tend = this.addMesh(
        this.monsterPartsGroup,
        new THREE.CylinderGeometry(0.012, 0.024, 0.26 + (t % 2) * 0.09, 6),
        abyssMat,
        tx,
        0.50,
        0.39,
        false
      );
      tend.rotation.set(0.45, 0, (t - 2) * 0.16);
    }

    // 4. REALISTIC LONG GAUNT PALE HUMAN ARMS & 5-FINGERED CLAWED HANDS ripping from blue sleeves!
    for (const side of [-1, 1] as const) {
      // Torn blue sleeve shred
      const sleeve = this.addMesh(
        this.monsterPartsGroup,
        new THREE.CylinderGeometry(0.10, 0.13, 0.16, 10),
        blueBodyMat,
        side * 0.36,
        0.88,
        0.02
      );
      sleeve.rotation.z = side * 0.62;

      const armRig = this.buildHumanHorrorArm(side, 0.94, 1.18);
      armRig.shoulderPivot.position.set(side * 0.40, 0.86, 0.02);
      this.monsterPartsGroup.add(armRig.shoulderPivot);
      if (side < 0) {
        this.leftArmPivot = armRig.shoulderPivot;
        this.leftForearmPivot = armRig.forearmPivot;
      } else {
        this.rightArmPivot = armRig.shoulderPivot;
        this.rightForearmPivot = armRig.forearmPivot;
      }
    }

    // 5. REALISTIC BARE PALE HUMAN LEGS & 5-TOED FEET bursting beneath the mascot body!
    for (const side of [-1, 1] as const) {
      const leg = this.buildHumanHorrorLeg(side, 0.96, 0.56);
      leg.position.set(side * 0.17, 0.26, 0.0);
      this.monsterPartsGroup.add(leg);
      if (side < 0) this.leftLegPivot = leg;
      else this.rightLegPivot = leg;
    }

    this.headAnchor.position.set(0, 1.54, 0.24);
    this.bodyRig.add(this.headAnchor);
  }

  // ==========================================================================
  // 1. WASHING MACHINE MONSTER (Drowned screaming face inside drum + realistic
  //    muscular veined human arms/hands/fingers & bare pale human legs/feet!)
  // ==========================================================================
  private buildWashingMachine(): void {
    const enamelMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#d2d5d6',
        roughness: 0.36,
        metalness: 0.14,
        envMapIntensity: 0.52,
      })
    );
    this.shellMat = enamelMat;
    this.awakenedShellTex = this.trackTex(createWeatheredEnamelTexture());
    this.shellDormantColor = '#d2d5d6';
    this.shellAwakeColor = '#9a918a';
    this.shellDormantRoughness = 0.36;
    this.shellAwakeRoughness = 0.52;
    const trimMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#828b92',
        roughness: 0.34,
        metalness: 0.72,
        envMapIntensity: 0.78,
      })
    );
    const panelMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#22272e',
        roughness: 0.44,
        metalness: 0.15,
        envMapIntensity: 0.38,
      })
    );
    const glassMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#162228',
        roughness: 0.08,
        metalness: 0.25,
        envMapIntensity: 0.92,
        transparent: true,
        opacity: 0.68,
      })
    );
    const abyssMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#050406',
        roughness: 0.98,
        metalness: 0.0,
        envMapIntensity: 0.05,
      })
    );
    const steelToothMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#b4bac0',
        roughness: 0.28,
        metalness: 0.78,
        envMapIntensity: 0.80,
      })
    );
    const washerFaceTex = this.trackTex(createHorrorWasherFaceTexture());
    const washerFaceMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#d8ddd8',
        map: washerFaceTex ?? undefined,
        bumpMap: washerFaceTex ?? undefined,
        bumpScale: 0.01,
        emissive: new THREE.Color('#4a6e68'),
        emissiveMap: washerFaceTex ?? undefined,
        emissiveIntensity: 0,
        roughness: 0.30,
        metalness: 0.04,
        envMapIntensity: 0.55,
      })
    );
    this.emissiveMats.push(washerFaceMat);
    this.emissiveTargets.push(0.38);

    // Main cabinet (0.72 x 0.90 x 0.64 m)
    this.addMesh(this.bodyRig, new THREE.BoxGeometry(0.72, 0.90, 0.64), enamelMat, 0, 0.46, 0);
    this.addMesh(this.bodyRig, new THREE.BoxGeometry(0.74, 0.04, 0.66), enamelMat, 0, 0.92, 0);
    this.addMesh(this.bodyRig, new THREE.BoxGeometry(0.68, 0.14, 0.04), panelMat, 0, 0.83, 0.315);
    this.addMesh(this.bodyRig, new THREE.BoxGeometry(0.20, 0.09, 0.045), enamelMat, -0.22, 0.83, 0.32);

    const dial = this.addMesh(
      this.bodyRig,
      new THREE.CylinderGeometry(0.036, 0.04, 0.035, 12),
      trimMat,
      0.04,
      0.83,
      0.34
    );
    dial.rotation.x = Math.PI / 2;

    const btnMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#aeb6be',
        roughness: 0.42,
        metalness: 0.08,
        envMapIntensity: 0.38,
      })
    );
    for (let i = 0; i < 3; i++) {
      this.addMesh(this.bodyRig, new THREE.BoxGeometry(0.032, 0.022, 0.02), btnMat, 0.16 + i * 0.055, 0.83, 0.335, false);
    }

    // Rubber feet (dormant only)
    const footMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#181a1e',
        roughness: 0.92,
        metalness: 0.0,
        envMapIntensity: 0.18,
      })
    );
    for (const fx of [-0.28, 0.28]) {
      for (const fz of [-0.24, 0.24]) {
        this.addMesh(this.dormantOnlyGroup, new THREE.CylinderGeometry(0.032, 0.036, 0.03, 8), footMat, fx, 0.015, fz, false);
      }
    }

    // Dark recessed spin drum cavity
    const cavity = this.addMesh(
      this.bodyRig,
      new THREE.CylinderGeometry(0.245, 0.245, 0.14, 20),
      abyssMat,
      0,
      0.43,
      0.27,
      false
    );
    cavity.rotation.x = Math.PI / 2;

    // Hinged front porthole door (closed when dormant, rips wide open on awakening!)
    this.doorPivotA = new THREE.Group();
    this.doorPivotA.position.set(-0.25, 0.43, 0.33);
    this.bodyRig.add(this.doorPivotA);
    this.addMesh(this.doorPivotA, new THREE.TorusGeometry(0.245, 0.036, 10, 22), trimMat, 0.25, 0, 0);
    const domeGlass = this.addMesh(
      this.doorPivotA,
      new THREE.SphereGeometry(0.22, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.45),
      glassMat,
      0.25,
      0,
      -0.02,
      false
    );
    domeGlass.rotation.x = Math.PI / 2;

    // AWAKENED HORROR PARTS:
    // 1. Drowned screaming pale 3D human head protruding straight out of the black drum cavity!
    const washerSkull = this.addMesh(
      this.monsterPartsGroup,
      new THREE.SphereGeometry(0.228, 22, 16, -Math.PI * 0.45, Math.PI * 0.90, Math.PI * 0.12, Math.PI * 0.76),
      washerFaceMat,
      0,
      0.43,
      0.24,
      false
    );
    washerSkull.rotation.y = Math.PI / 2;
    washerSkull.scale.set(1.0, 1.04, 0.86);

    // Wet matted dark drowned hair locks spilling over the open washer rim
    for (let h = 0; h < 7; h++) {
      const ang = -0.85 + (h / 6) * 1.7;
      const lock = this.addMesh(
        this.monsterPartsGroup,
        new THREE.ConeGeometry(0.030, 0.24 + (h % 2) * 0.07, 5),
        this.darkHairMat,
        Math.sin(ang) * 0.19,
        0.54 + Math.cos(ang) * 0.05,
        0.34,
        false
      );
      lock.rotation.set(0.38, 0, -ang * 0.5 + Math.PI);
    }

    // 2. Spinning jagged bloody teeth ring framing the drowned face
    this.drumSpinner = new THREE.Group();
    this.drumSpinner.position.set(0, 0.43, 0.338);
    this.monsterPartsGroup.add(this.drumSpinner);
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      const tooth = this.addMesh(
        this.drumSpinner,
        new THREE.ConeGeometry(0.024, 0.095, 5),
        i % 3 === 0 ? this.bloodTipMat : steelToothMat,
        Math.cos(a) * 0.23,
        Math.sin(a) * 0.23,
        0.025,
        false
      );
      tooth.rotation.z = a + Math.PI / 2;
    }

    // 3. REALISTIC MUSCULAR VEINED HUMAN HORROR ARMS & 5-FINGERED HANDS ripping from steel sides!
    for (const side of [-1, 1] as const) {
      const armRig = this.buildHumanHorrorArm(side, 1.15, 1.05);
      armRig.shoulderPivot.position.set(side * 0.38, 0.68, 0.04);
      this.monsterPartsGroup.add(armRig.shoulderPivot);
      if (side < 0) {
        this.leftArmPivot = armRig.shoulderPivot;
        this.leftForearmPivot = armRig.forearmPivot;
      } else {
        this.rightArmPivot = armRig.shoulderPivot;
        this.rightForearmPivot = armRig.forearmPivot;
      }
    }

    // 4. REALISTIC BARE PALE MUSCULAR HUMAN LEGS & 5-TOED FEET beneath the cabinet!
    for (const side of [-1, 1] as const) {
      const leg = this.buildHumanHorrorLeg(side, 1.08, 0.46);
      leg.position.set(side * 0.22, 0.06, 0.02);
      this.monsterPartsGroup.add(leg);
      if (side < 0) this.leftLegPivot = leg;
      else this.rightLegPivot = leg;
    }

    this.headAnchor.position.set(0, 0.85, 0.22);
    this.bodyRig.add(this.headAnchor);
  }

  // ==========================================================================
  // 2. REFRIGERATOR MONSTER (Towering horned frostbitten demon-corpse face +
  //    massive veined human arms/hands/fingers & heavy bare human legs/feet!)
  // ==========================================================================
  private buildRefrigerator(): void {
    const bodyMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#d6dad4',
        roughness: 0.34,
        metalness: 0.14,
        envMapIntensity: 0.54,
      })
    );
    const doorMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#dce0da',
        roughness: 0.30,
        metalness: 0.16,
        envMapIntensity: 0.58,
      })
    );
    this.shellMat = bodyMat;
    this.doorShellMat = doorMat;
    this.awakenedShellTex = this.trackTex(createWeatheredEnamelTexture());
    this.shellDormantColor = '#d6dad4';
    this.shellDoorDormantColor = '#dce0da';
    this.shellAwakeColor = '#939e9c';
    this.shellDormantRoughness = 0.34;
    this.shellAwakeRoughness = 0.50;
    const handleMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#8e97a0',
        roughness: 0.28,
        metalness: 0.78,
        envMapIntensity: 0.82,
      })
    );
    const chasmMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#05090f',
        roughness: 0.96,
        metalness: 0.0,
        envMapIntensity: 0.06,
      })
    );
    const hornMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#241718',
        roughness: 0.56,
        metalness: 0.06,
        envMapIntensity: 0.38,
      })
    );
    const frostFaceTex = this.trackTex(createHorrorFridgeDemonFaceTexture());
    const frostFaceMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#dce6ec',
        map: frostFaceTex ?? undefined,
        bumpMap: frostFaceTex ?? undefined,
        bumpScale: 0.01,
        emissive: new THREE.Color('#b03830'),
        emissiveMap: frostFaceTex ?? undefined,
        emissiveIntensity: 0,
        roughness: 0.32,
        metalness: 0.06,
        envMapIntensity: 0.56,
      })
    );
    this.emissiveMats.push(frostFaceMat);
    this.emissiveTargets.push(0.42);

    // Tall Japanese 2-door fridge cabinet (0.76 x 1.72 x 0.68 m)
    this.addMesh(this.bodyRig, new THREE.BoxGeometry(0.76, 1.72, 0.64), bodyMat, 0, 0.88, -0.02);
    this.addMesh(this.bodyRig, new THREE.BoxGeometry(0.68, 1.56, 0.14), chasmMat, 0, 0.88, 0.24, false);

    // Upper freezer hinged door
    this.doorPivotA = new THREE.Group();
    this.doorPivotA.position.set(0.37, 1.44, 0.31);
    this.bodyRig.add(this.doorPivotA);
    this.addMesh(this.doorPivotA, new THREE.BoxGeometry(0.74, 0.50, 0.055), doorMat, -0.37, 0, 0.025);
    this.addMesh(this.doorPivotA, new THREE.BoxGeometry(0.032, 0.26, 0.045), handleMat, -0.68, -0.02, 0.068);

    // Lower main fridge hinged door
    this.doorPivotB = new THREE.Group();
    this.doorPivotB.position.set(-0.37, 0.60, 0.31);
    this.bodyRig.add(this.doorPivotB);
    this.addMesh(this.doorPivotB, new THREE.BoxGeometry(0.74, 1.12, 0.055), doorMat, 0.37, 0, 0.025);
    this.addMesh(this.doorPivotB, new THREE.BoxGeometry(0.032, 0.38, 0.045), handleMat, 0.68, 0.22, 0.068);

    // Base plinth (dormant only)
    const plinthMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#22262b',
        roughness: 0.88,
        metalness: 0.04,
        envMapIntensity: 0.22,
      })
    );
    this.addMesh(this.dormantOnlyGroup, new THREE.BoxGeometry(0.72, 0.04, 0.60), plinthMat, 0, 0.02, -0.01, false);

    // AWAKENED HORROR PARTS:
    // 1. Curved twisted demon horns erupting from roof
    for (const side of [-1, 1] as const) {
      const h1 = this.addMesh(this.monsterPartsGroup, new THREE.ConeGeometry(0.085, 0.36, 9), hornMat, side * 0.28, 1.88, 0.06);
      h1.rotation.set(0.18, 0, -side * 0.45);
      const h2 = this.addMesh(this.monsterPartsGroup, new THREE.ConeGeometry(0.054, 0.30, 8), hornMat, side * 0.43, 2.12, 0.14);
      h2.rotation.set(0.32, 0, -side * 0.12);
    }

    // 2. Frostbitten 3D screaming corpse-demon face glaring from inside the ripped-open freezer chasm!
    const demonHead = this.addMesh(
      this.monsterPartsGroup,
      new THREE.SphereGeometry(0.30, 22, 16, -Math.PI * 0.45, Math.PI * 0.90, Math.PI * 0.12, Math.PI * 0.76),
      frostFaceMat,
      0,
      1.38,
      0.20,
      false
    );
    demonHead.rotation.y = Math.PI / 2;
    demonHead.scale.set(0.95, 1.06, 0.95);

    // 3. Exposed frosty ribcage bones & jagged icicle fangs lining the lower fridge belly chasm
    const icicleMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#b4d4e4',
        roughness: 0.12,
        metalness: 0.10,
        envMapIntensity: 0.92,
      })
    );
    for (let r = 0; r < 5; r++) {
      for (const side of [-1, 1] as const) {
        const rib = this.addMesh(
          this.monsterPartsGroup,
          new THREE.TorusGeometry(0.16, 0.022, 7, 12, Math.PI * 0.72),
          this.bloodToothMat,
          side * 0.11,
          0.42 + r * 0.125,
          0.25,
          false
        );
        rib.rotation.set(0.28, side * 0.55, side < 0 ? 0.16 : Math.PI - 0.16);
      }
    }
    for (let i = 0; i < 7; i++) {
      const tx = -0.27 + i * 0.09;
      const topF = this.addMesh(this.monsterPartsGroup, new THREE.ConeGeometry(0.032, 0.16, 5), icicleMat, tx, 1.04, 0.315, false);
      topF.rotation.x = Math.PI;
      this.addMesh(this.monsterPartsGroup, new THREE.ConeGeometry(0.030, 0.15, 5), icicleMat, tx, 0.24, 0.315, false);
    }

    // 4. REALISTIC TOWERING VEINED HUMAN ARMS & 5-FINGERED CLAWED HANDS!
    for (const side of [-1, 1] as const) {
      const armRig = this.buildHumanHorrorArm(side, 1.24, 1.18);
      armRig.shoulderPivot.position.set(side * 0.40, 1.38, 0.04);
      this.monsterPartsGroup.add(armRig.shoulderPivot);
      if (side < 0) {
        this.leftArmPivot = armRig.shoulderPivot;
        this.leftForearmPivot = armRig.forearmPivot;
      } else {
        this.rightArmPivot = armRig.shoulderPivot;
        this.rightForearmPivot = armRig.forearmPivot;
      }
    }

    // 5. REALISTIC HEAVY BARE HUMAN LEGS & 5-TOED FEET beneath the towering fridge!
    for (const side of [-1, 1] as const) {
      const leg = this.buildHumanHorrorLeg(side, 1.18, 0.50);
      leg.position.set(side * 0.22, 0.06, 0.0);
      this.monsterPartsGroup.add(leg);
      if (side < 0) this.leftLegPivot = leg;
      else this.rightLegPivot = leg;
    }

    this.headAnchor.position.set(0, 1.56, 0.28);
    this.bodyRig.add(this.headAnchor);
  }

  // ==========================================================================
  // 3. VACUUM CLEANER MONSTER (Crawling 4-armed human-limbed horror spider +
  //    writhing hose neck crowned with pale stitched corpse-goblin head!)
  // ==========================================================================
  private buildVacuumCleaner(): void {
    const shellMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#8e2224',
        roughness: 0.32,
        metalness: 0.22,
        envMapIntensity: 0.58,
      })
    );
    const darkPlasticMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#1b1e23',
        roughness: 0.62,
        metalness: 0.08,
        envMapIntensity: 0.30,
      })
    );
    const hoseMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#23272c',
        roughness: 0.82,
        metalness: 0.04,
        envMapIntensity: 0.24,
      })
    );
    const bloodEyeMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#220304',
        emissive: new THREE.Color('#d41c1c'),
        emissiveIntensity: 0,
        roughness: 0.06,
        metalness: 0.12,
        envMapIntensity: 0.95,
      })
    );
    this.emissiveMats.push(bloodEyeMat);
    this.emissiveTargets.push(0.95);

    // Sleek canister body
    const body = this.addMesh(this.bodyRig, new THREE.SphereGeometry(0.24, 16, 12), shellMat, 0, 0.21, 0);
    body.scale.set(0.95, 0.74, 1.48);
    this.addMesh(this.bodyRig, new THREE.BoxGeometry(0.18, 0.04, 0.22), darkPlasticMat, 0, 0.36, -0.05);

    // Side wheels
    for (const side of [-1, 1] as const) {
      const wheel = this.addMesh(
        this.bodyRig,
        new THREE.CylinderGeometry(0.11, 0.11, 0.045, 14),
        darkPlasticMat,
        side * 0.24,
        0.11,
        -0.12
      );
      wheel.rotation.z = Math.PI / 2;
    }

    // Neatly coiled hose + floor wand when dormant
    const dormantHose = this.addMesh(
      this.dormantOnlyGroup,
      new THREE.TorusGeometry(0.22, 0.028, 8, 18, Math.PI * 1.4),
      hoseMat,
      0,
      0.34,
      0.16,
      false
    );
    dormantHose.rotation.x = Math.PI * 0.32;
    const wand = this.addMesh(
      this.dormantOnlyGroup,
      new THREE.CylinderGeometry(0.018, 0.018, 0.82, 8),
      darkPlasticMat,
      0.22,
      0.46,
      0.12,
      false
    );
    wand.rotation.z = -0.14;
    this.addMesh(this.dormantOnlyGroup, new THREE.BoxGeometry(0.24, 0.045, 0.09), darkPlasticMat, 0.26, 0.025, 0.14, false);

    // AWAKENED HORROR PARTS:
    // 1. 4 REALISTIC GAUNT BENT HUMAN ARMS WITH 5-FINGERED HANDS scuttling like a spider!
    const legCoords: Array<[number, number, number]> = [
      [-0.22, 0.18, 0.18],
      [0.22, 0.18, 0.18],
      [-0.22, 0.18, -0.18],
      [0.22, 0.18, -0.18],
    ];
    for (let i = 0; i < legCoords.length; i++) {
      const [lx, ly, lz] = legCoords[i];
      const side: -1 | 1 = lx < 0 ? -1 : 1;
      const legRoot = new THREE.Group();
      legRoot.position.set(lx, ly, lz);
      this.monsterPartsGroup.add(legRoot);

      // Human arm splayed outward & bent down to grip the floor with 5 gnarled fingers!
      const limbRig = this.buildHumanHorrorArm(side, 0.78, 1.05);
      limbRig.shoulderPivot.rotation.z = side * 1.12;
      limbRig.forearmPivot.rotation.z = -side * 1.08;
      limbRig.forearmPivot.rotation.x = lz > 0 ? -0.32 : 0.28;
      legRoot.add(limbRig.shoulderPivot);
      this.quadLegs.push(legRoot);
    }

    // 2. Long segmented corrugated hose neck rearing upward & lunging forward
    let parentObj: THREE.Object3D = this.monsterPartsGroup;
    for (let n = 0; n < 3; n++) {
      const seg = new THREE.Group();
      seg.position.set(0, n === 0 ? 0.30 : 0.26, n === 0 ? 0.22 : 0);
      parentObj.add(seg);
      this.addMesh(seg, new THREE.CylinderGeometry(0.056 - n * 0.004, 0.062 - n * 0.004, 0.28, 10), hoseMat, 0, 0.13, 0);
      for (let r = 0; r < 3; r++) {
        const ring = this.addMesh(seg, new THREE.TorusGeometry(0.062 - n * 0.004, 0.011, 6, 10), darkPlasticMat, 0, 0.05 + r * 0.08, 0, false);
        ring.rotation.x = Math.PI / 2;
      }
      this.neckSegs.push(seg);
      parentObj = seg;
    }

    // 3. Gaunt Pale Corpse-Goblin Head with protruding vertebrae, sunken sockets, ragged hair & snapping teeth!
    this.headPivot = new THREE.Group();
    this.headPivot.position.set(0, 0.27, 0.03);
    parentObj.add(this.headPivot);

    const skull = this.addMesh(this.headPivot, new THREE.SphereGeometry(0.165, 16, 12), this.fleshMat, 0, 0.06, 0.05);
    skull.scale.set(0.92, 1.08, 1.28);

    // Ragged stringy corpse hair locks hanging around the goblin skull
    for (let h = 0; h < 6; h++) {
      const ang = (h / 5 - 0.5) * 2.2;
      const hair = this.addMesh(
        this.headPivot,
        new THREE.ConeGeometry(0.025, 0.22, 5),
        this.darkHairMat,
        Math.sin(ang) * 0.14,
        0.10,
        -0.06 + Math.cos(ang) * 0.06,
        false
      );
      hair.rotation.set(-0.35, 0, Math.PI - ang * 0.4);
    }

    // Gaunt human ears torn outward + sunken dark orbital hollows
    for (const side of [-1, 1] as const) {
      const ear = this.addMesh(this.headPivot, new THREE.ConeGeometry(0.042, 0.16, 6), this.fleshMat, side * 0.14, 0.08, -0.02);
      ear.rotation.z = -side * 1.12;
      // Sunken dark eye socket + staring bloodshot eye
      this.addMesh(this.headPivot, new THREE.SphereGeometry(0.045, 8, 8), this.rotCuffMat, side * 0.062, 0.10, 0.168, false);
      this.addMesh(this.headPivot, new THREE.SphereGeometry(0.024, 8, 8), bloodEyeMat, side * 0.062, 0.10, 0.198, false);
    }

    // Snapping lower corpse jaw packed with yellowed human teeth!
    this.jawPivot = new THREE.Group();
    this.jawPivot.position.set(0, 0.0, 0.09);
    this.headPivot.add(this.jawPivot);
    this.addMesh(this.jawPivot, new THREE.BoxGeometry(0.16, 0.055, 0.16), this.fleshMat, 0, -0.028, 0.06);
    for (let t = 0; t < 6; t++) {
      const tx = -0.062 + t * 0.025;
      this.addMesh(this.jawPivot, new THREE.ConeGeometry(0.011, 0.046, 5), this.bloodToothMat, tx, 0.014, 0.135, false);
      const upT = this.addMesh(this.headPivot, new THREE.ConeGeometry(0.012, 0.048, 5), this.bloodToothMat, tx, 0.016, 0.22, false);
      upT.rotation.x = Math.PI;
    }

    this.headAnchor.position.set(0, 0.88, 0.34);
    this.bodyRig.add(this.headAnchor);
  }

  // ==========================================================================
  // 4. OLD BOX TV MONSTER (Vintage CRT with 512x512 staring corpse face pressed
  //    against glass + long gaunt pale human arms/fingers & bare human legs!)
  // ==========================================================================
  private buildOldBoxTv(): void {
    const woodMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#5e3d24',
        roughness: 0.52,
        metalness: 0.04,
        envMapIntensity: 0.42,
      })
    );
    this.shellMat = woodMat;
    this.awakenedShellTex = this.trackTex(createCrackedWoodTexture());
    this.shellDormantColor = '#5e3d24';
    this.shellAwakeColor = '#9c8674';
    this.shellDormantRoughness = 0.52;
    this.shellAwakeRoughness = 0.72;
    const bezelMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#1e2024',
        roughness: 0.46,
        metalness: 0.12,
        envMapIntensity: 0.36,
      })
    );
    const chromeMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#9aa2aa',
        roughness: 0.28,
        metalness: 0.82,
        envMapIntensity: 0.84,
      })
    );

    this.tvOffTex = this.trackTex(createTvOffTexture());
    this.tvZombieTex = this.trackTex(createZombieTvTexture(false));
    this.tvZombieAltTex = this.trackTex(createZombieTvTexture(true));

    this.tvScreenMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#e8ece8',
        map: this.tvOffTex ?? undefined,
        emissive: new THREE.Color('#000000'),
        emissiveIntensity: 0,
        roughness: 0.08,
        metalness: 0.14,
        envMapIntensity: 0.92,
      })
    );

    // Classic Showa wooden CRT television box
    this.addMesh(this.bodyRig, new THREE.BoxGeometry(0.76, 0.58, 0.52), woodMat, 0, 0.52, 0);
    this.addMesh(this.bodyRig, new THREE.BoxGeometry(0.56, 0.46, 0.04), bezelMat, -0.06, 0.52, 0.255);
    this.addMesh(this.bodyRig, new THREE.PlaneGeometry(0.50, 0.40), this.tvScreenMat, -0.06, 0.52, 0.278, false);

    // Right rotary dials & speaker grille
    for (let d = 0; d < 2; d++) {
      const dial = this.addMesh(
        this.bodyRig,
        new THREE.CylinderGeometry(0.036, 0.038, 0.03, 12),
        chromeMat,
        0.295,
        0.66 - d * 0.11,
        0.27
      );
      dial.rotation.x = Math.PI / 2;
    }
    for (let s = 0; s < 5; s++) {
      this.addMesh(this.bodyRig, new THREE.BoxGeometry(0.088, 0.012, 0.02), bezelMat, 0.295, 0.45 - s * 0.034, 0.262, false);
    }

    // Wooden stand legs (dormant only)
    for (const lx of [-0.30, 0.30]) {
      for (const lz of [-0.18, 0.18]) {
        this.addMesh(this.dormantOnlyGroup, new THREE.CylinderGeometry(0.022, 0.015, 0.23, 8), woodMat, lx, 0.115, lz, false);
      }
    }

    // Rabbit-ear V antennae on top
    this.addMesh(this.bodyRig, new THREE.CylinderGeometry(0.042, 0.052, 0.045, 10), bezelMat, 0, 0.83, 0.04);
    this.antennaL = new THREE.Group();
    this.antennaL.position.set(-0.02, 0.84, 0.04);
    this.antennaL.rotation.z = 0.45;
    this.bodyRig.add(this.antennaL);
    this.addMesh(this.antennaL, new THREE.CylinderGeometry(0.006, 0.008, 0.46, 6), chromeMat, 0, 0.23, 0, false);

    this.antennaR = new THREE.Group();
    this.antennaR.position.set(0.02, 0.84, 0.04);
    this.antennaR.rotation.z = -0.45;
    this.bodyRig.add(this.antennaR);
    this.addMesh(this.antennaR, new THREE.CylinderGeometry(0.006, 0.008, 0.46, 6), chromeMat, 0, 0.23, 0, false);

    // AWAKENED HORROR PARTS:
    // 0. Pale blood-tipped human fingers prying around the CRT screen bezel rim as if crawling out!
    for (const side of [-1, 1] as const) {
      for (let f = 0; f < 4; f++) {
        const fy = 0.42 + f * 0.058;
        const fx = -0.06 + side * 0.255;
        const finger = this.addMesh(
          this.monsterPartsGroup,
          new THREE.CylinderGeometry(0.011, 0.013, 0.075, 6),
          this.fleshMat,
          fx,
          fy,
          0.278,
          false
        );
        finger.rotation.z = side * 1.2;
        finger.rotation.y = side * 0.35;
        const claw = this.addMesh(
          this.monsterPartsGroup,
          new THREE.ConeGeometry(0.009, 0.032, 4),
          this.bloodTipMat,
          fx - side * 0.028,
          fy,
          0.292,
          false
        );
        claw.rotation.z = side * 1.45;
      }
    }

    // 1. REALISTIC LONG GAUNT PALE HUMAN ARMS & 5-FINGERED REACHING HANDS ripping out of wooden TV sides!
    for (const side of [-1, 1] as const) {
      const armRig = this.buildHumanHorrorArm(side, 0.96, 1.18);
      armRig.shoulderPivot.position.set(side * 0.40, 0.56, 0.04);
      this.monsterPartsGroup.add(armRig.shoulderPivot);
      if (side < 0) {
        this.leftArmPivot = armRig.shoulderPivot;
        this.leftForearmPivot = armRig.forearmPivot;
      } else {
        this.rightArmPivot = armRig.shoulderPivot;
        this.rightForearmPivot = armRig.forearmPivot;
      }
    }

    // 2. REALISTIC BARE PALE HUMAN LEGS & 5-TOED FEET beneath the CRT box!
    for (const side of [-1, 1] as const) {
      const leg = this.buildHumanHorrorLeg(side, 0.96, 0.52);
      leg.position.set(side * 0.20, 0.24, 0.0);
      this.monsterPartsGroup.add(leg);
      if (side < 0) this.leftLegPivot = leg;
      else this.rightLegPivot = leg;
    }

    this.headAnchor.position.set(0, 0.88, 0.22);
    this.bodyRig.add(this.headAnchor);
  }

  // ==========================================================================
  // 5. HAUNTED UMBRELLA MONSTER (Kasa-obake with giant ruptured bloodshot eye,
  //    toothed maw, long muscular crimson tongue, 2 gaunt pale human arms with
  //    5 gnarled fingers, and a bare pale human leg & 5-toed foot in wooden clog!)
  // ==========================================================================
  private buildHauntedUmbrella(): void {
    const tatteredTex = this.trackTex(createTatteredPaperTexture());
    const paperRedMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#801c1d',
        roughness: 0.72,
        metalness: 0.02,
        envMapIntensity: 0.28,
        side: THREE.DoubleSide,
      })
    );
    const paperTornAwakeMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#baa29c',
        map: tatteredTex ?? undefined,
        bumpMap: tatteredTex ?? undefined,
        bumpScale: 0.012,
        roughness: 0.78,
        metalness: 0.02,
        envMapIntensity: 0.28,
        side: THREE.DoubleSide,
      })
    );
    const paperCreamMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#bfb59a',
        roughness: 0.82,
        metalness: 0.0,
        envMapIntensity: 0.25,
        side: THREE.DoubleSide,
      })
    );
    const bambooMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#5c4125',
        roughness: 0.56,
        metalness: 0.03,
        envMapIntensity: 0.36,
      })
    );
    const getaWoodMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#7a5835',
        roughness: 0.76,
        metalness: 0.0,
        envMapIntensity: 0.24,
      })
    );
    const strapMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#4e1212',
        roughness: 0.90,
        metalness: 0.0,
        envMapIntensity: 0.20,
      })
    );
    const tongueMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#7e0f1c',
        roughness: 0.12,
        metalness: 0.06,
        envMapIntensity: 0.82,
      })
    );
    const abyssMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#0e0204',
        roughness: 0.98,
        metalness: 0.0,
        envMapIntensity: 0.05,
      })
    );
    const eyeTex = this.trackTex(createUmbrellaEyeTexture());
    const eyeMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#ebe4d6',
        map: eyeTex ?? undefined,
        emissive: new THREE.Color('#9a5c48'),
        emissiveMap: eyeTex ?? undefined,
        emissiveIntensity: 0,
        roughness: 0.06,
        metalness: 0.08,
        envMapIntensity: 0.96,
      })
    );
    this.emissiveMats.push(eyeMat);
    this.emissiveTargets.push(0.28);

    // DORMANT: 100% normal closed traditional wagasa umbrella leaning silently in corner
    const closedCanopy = this.addMesh(
      this.dormantOnlyGroup,
      new THREE.ConeGeometry(0.085, 0.92, 12),
      paperRedMat,
      0,
      0.56,
      0
    );
    closedCanopy.rotation.z = 0.04;
    this.addMesh(this.dormantOnlyGroup, new THREE.CylinderGeometry(0.015, 0.015, 0.16, 8), bambooMat, 0, 1.08, 0, false);
    this.addMesh(this.dormantOnlyGroup, new THREE.CylinderGeometry(0.018, 0.018, 0.16, 8), bambooMat, 0, 0.08, 0, false);

    // AWAKENED HORROR FORM:
    // 1. Wide tattered blood-stained oil-paper Kasa-obake canopy body + jagged torn paper fringe strips
    this.addMesh(this.monsterPartsGroup, new THREE.ConeGeometry(0.56, 0.86, 14, 1, true), paperTornAwakeMat, 0, 1.18, 0);
    this.addMesh(this.monsterPartsGroup, new THREE.CylinderGeometry(0.32, 0.56, 0.15, 14, 1, true), paperCreamMat, 0, 0.81, 0, false);
    for (let f = 0; f < 14; f++) {
      const ang = (f / 14) * Math.PI * 2;
      const strip = this.addMesh(
        this.monsterPartsGroup,
        new THREE.ConeGeometry(0.048, 0.16 + (f % 3) * 0.05, 4),
        paperTornAwakeMat,
        Math.cos(ang) * 0.55,
        0.72,
        Math.sin(ang) * 0.55,
        false
      );
      strip.rotation.x = Math.PI;
      strip.rotation.z = Math.cos(ang) * 0.14;
    }
    this.addMesh(this.monsterPartsGroup, new THREE.CylinderGeometry(0.022, 0.026, 0.98, 8), bambooMat, 0, 1.26, 0);
    this.addMesh(this.monsterPartsGroup, new THREE.ConeGeometry(0.05, 0.16, 8), bambooMat, 0, 1.72, 0, false);

    // 2. Massive bulging ruptured bloodshot human eye on front canopy!
    const eyeGeo = new THREE.SphereGeometry(0.20, 18, 14);
    eyeGeo.rotateY(-Math.PI / 2);
    this.eyeMesh = this.addMesh(this.monsterPartsGroup, eyeGeo, eyeMat, 0, 1.24, 0.30, false);
    this.eyeMesh.scale.set(1.06, 1.0, 0.68);
    // Raw fleshy upper/lower stitched eyelids
    this.addMesh(this.monsterPartsGroup, new THREE.TorusGeometry(0.20, 0.036, 8, 18), this.rotCuffMat, 0, 1.24, 0.32, false);

    // 3. Gaping stitched toothed horror maw directly under the giant eye!
    this.addMesh(this.monsterPartsGroup, new THREE.SphereGeometry(0.18, 12, 10), abyssMat, 0, 0.96, 0.30, false);
    for (let t = 0; t < 7; t++) {
      const tx = -0.11 + t * 0.036;
      const ut = this.addMesh(this.monsterPartsGroup, new THREE.ConeGeometry(0.015, 0.062, 5), this.bloodToothMat, tx, 1.03, 0.44, false);
      ut.rotation.x = Math.PI;
      this.addMesh(this.monsterPartsGroup, new THREE.ConeGeometry(0.014, 0.056, 5), this.bloodToothMat, tx, 0.89, 0.44, false);
    }

    // 4. Long segmented wet muscular crimson tongue whipping forward!
    let tParent: THREE.Object3D = this.monsterPartsGroup;
    for (let s = 0; s < 4; s++) {
      const seg = new THREE.Group();
      seg.position.set(0, s === 0 ? 0.94 : 0, s === 0 ? 0.38 : 0.17);
      tParent.add(seg);
      const tMesh = this.addMesh(
        seg,
        new THREE.CylinderGeometry(0.058 - s * 0.011, 0.066 - s * 0.011, 0.185, 9),
        tongueMat,
        0,
        0,
        0.09,
        false
      );
      tMesh.rotation.x = Math.PI / 2;
      this.tongueSegs.push(seg);
      tParent = seg;
    }

    // 5. REALISTIC GAUNT PALE HUMAN ARMS & 5-FINGERED HANDS reaching from beneath torn canopy!
    for (const side of [-1, 1] as const) {
      const armRig = this.buildHumanHorrorArm(side, 0.88, 1.05);
      armRig.shoulderPivot.position.set(side * 0.36, 0.92, 0.04);
      this.monsterPartsGroup.add(armRig.shoulderPivot);
      if (side < 0) {
        this.leftArmPivot = armRig.shoulderPivot;
        this.leftForearmPivot = armRig.forearmPivot;
      } else {
        this.rightArmPivot = armRig.shoulderPivot;
        this.rightForearmPivot = armRig.forearmPivot;
      }
    }

    // 6. REALISTIC SINGLE BARE PALE HUMAN LEG & 5-TOED FOOT strapped into a wooden Geta clog!
    this.leftLegPivot = this.buildHumanHorrorLeg(1, 0.96, 0.66);
    this.leftLegPivot.position.set(0, 0.80, 0);
    this.monsterPartsGroup.add(this.leftLegPivot);

    // Traditional wooden geta clog strapped under the bare human foot
    this.addMesh(this.leftLegPivot, new THREE.BoxGeometry(0.155, 0.042, 0.31), getaWoodMat, 0, -0.68, 0.06);
    this.addMesh(this.leftLegPivot, new THREE.BoxGeometry(0.15, 0.09, 0.038), getaWoodMat, 0, -0.745, -0.02);
    this.addMesh(this.leftLegPivot, new THREE.BoxGeometry(0.15, 0.09, 0.038), getaWoodMat, 0, -0.745, 0.14);
    const strap = this.addMesh(this.leftLegPivot, new THREE.TorusGeometry(0.064, 0.015, 6, 12, Math.PI), strapMat, 0, -0.65, 0.09, false);
    strap.rotation.y = Math.PI / 2;

    this.headAnchor.position.set(0, 1.38, 0.24);
    this.bodyRig.add(this.headAnchor);
  }

  // ==========================================================================
  // POOLED TRANSFORMATION SMOKE & SPECTRAL GLOW BURST
  // ==========================================================================
  private buildTransformBurstPool(): void {
    const puffGeo = this.trackGeo(new THREE.IcosahedronGeometry(0.24, 1));
    const spectralColor =
      this.monsterType === 'doraemon_mascot'
        ? '#38bdf8'
        : this.monsterType === 'old_tv'
          ? '#6ee7b7'
          : this.monsterType === 'refrigerator'
            ? '#38bdf8'
            : this.monsterType === 'haunted_umbrella'
              ? '#f43f5e'
              : '#c084fc';

    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const mat = this.trackMat(
        new THREE.MeshBasicMaterial({
          color: i % 3 === 0 ? spectralColor : '#1c1824',
          transparent: true,
          opacity: 0,
          depthWrite: false,
        })
      );
      const mesh = new THREE.Mesh(puffGeo, mat);
      mesh.visible = false;
      this.burstGroup.add(mesh);
      this.smokePuffs.push({
        mesh,
        mat,
        vx: Math.cos(a) * (0.65 + (i % 3) * 0.25),
        vy: 0.45 + (i % 4) * 0.34,
        vz: Math.sin(a) * (0.65 + (i % 3) * 0.25),
        baseScale: 0.72 + (i % 3) * 0.32,
        delay: (i % 4) * 0.05,
      });
    }

    const ringGeo = this.trackGeo(new THREE.RingGeometry(0.18, 0.34, 24));
    ringGeo.rotateX(-Math.PI / 2);
    this.burstRingMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: spectralColor,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    this.burstRingMesh = new THREE.Mesh(ringGeo, this.burstRingMat);
    this.burstRingMesh.position.y = 0.06;
    this.burstRingMesh.visible = false;
    this.burstGroup.add(this.burstRingMesh);

    const flashGeo = this.trackGeo(new THREE.SphereGeometry(0.55, 12, 10));
    this.burstLightMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: spectralColor,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      })
    );
    this.burstLightMesh = new THREE.Mesh(flashGeo, this.burstLightMat);
    this.burstLightMesh.position.y = 0.85;
    this.burstLightMesh.visible = false;
    this.burstGroup.add(this.burstLightMesh);
  }

  public triggerTransformBurst(): void {
    this.burstTimer = 1.15;
    for (let i = 0; i < this.smokePuffs.length; i++) {
      const p = this.smokePuffs[i];
      p.mesh.visible = true;
      p.mesh.position.set(0, 0.55, 0);
      p.mesh.scale.setScalar(0.2);
      p.mat.opacity = 0.88;
    }
    if (this.burstRingMesh && this.burstRingMat) {
      this.burstRingMesh.visible = true;
      this.burstRingMesh.scale.setScalar(0.4);
      this.burstRingMat.opacity = 0.9;
    }
    if (this.burstLightMesh && this.burstLightMat) {
      this.burstLightMesh.visible = true;
      this.burstLightMesh.scale.setScalar(0.45);
      this.burstLightMat.opacity = 0.52;
    }
  }

  public setHopState(hopOffsetY: number, hopPhase01: number): void {
    this.externalHopOffsetY = hopOffsetY;
    this.externalHopPhase01 = hopPhase01;
  }

  public getSkinId(): string {
    return this.skinId;
  }

  public setSkin(_skin: ICreatureSkin): void {
    // Each monster keeps its own distinct terrifying silhouette
  }

  public setCutsceneHeadTilt(radians: number): void {
    this.cutsceneHeadTiltTarget = radians;
  }

  public setSmileScale(_smileScale01: number): void {
    // Handled via awake horror face texture & jaw pivot
  }

  public setQuality(quality: QualityTier): void {
    this.quality = quality;
    const cast = quality !== 'low';
    for (let i = 0; i < this.castMeshes.length; i++) {
      this.castMeshes[i].castShadow = cast;
    }
  }

  private applyTransformBlend(t: number): void {
    const awake = t > 0.08;
    this.monsterPartsGroup.visible = awake;
    this.dormantOnlyGroup.visible = t < 0.45;
    if (awake) {
      const s = THREE.MathUtils.clamp((t - 0.08) / 0.92, 0.01, 1);
      this.monsterPartsGroup.scale.setScalar(s);
    }

    // Lift monsters cleanly onto their awakened human legs
    const liftY =
      this.monsterType === 'doraemon_mascot'
        ? 0.28 * t
        : this.monsterType === 'washing_machine'
          ? 0.42 * t
          : this.monsterType === 'refrigerator'
            ? 0.44 * t
            : this.monsterType === 'old_tv'
              ? 0.30 * t
              : this.monsterType === 'vacuum_cleaner'
                ? 0.10 * t
                : 0;
    this.baseBodyY = liftY;

    // Switch Cursed Blue Mascot face from eerie doll to terrifying weeping bloodshot grin
    if (this.mascotFaceMat) {
      const nextTex = t > 0.32 ? this.mascotAwakeTex : this.mascotDormantTex;
      if (this.mascotFaceMat.map !== nextTex) {
        this.mascotFaceMat.map = nextTex;
        this.mascotFaceMat.bumpMap = nextTex;
        this.mascotFaceMat.needsUpdate = true;
      }
    }

    // Switch Old Box TV screen between OFF glass & eerie analog-horror corpse face
    if (this.tvScreenMat) {
      if (t > 0.35) {
        this.tvScreenMat.map = this.tvAltFrame
          ? (this.tvZombieAltTex ?? this.tvZombieTex)
          : this.tvZombieTex;
        this.tvScreenMat.emissive.set('#589e8c');
        this.tvScreenMat.emissiveIntensity = 0.62 * t;
      } else {
        this.tvScreenMat.map = this.tvOffTex;
        this.tvScreenMat.emissive.set('#000000');
        this.tvScreenMat.emissiveIntensity = 0;
      }
      this.tvScreenMat.needsUpdate = true;
    }

    // Swap cabinet/enamel/wood texture between clean harmless furniture & weathered bloodied horror shell
    if (this.shellMat && this.awakenedShellTex) {
      const wantWeathered = t > 0.32;
      const nextMap = wantWeathered ? this.awakenedShellTex : null;
      if (this.shellMat.map !== nextMap) {
        this.shellMat.map = nextMap;
        this.shellMat.bumpMap = nextMap;
        this.shellMat.bumpScale = wantWeathered ? 0.015 : 0;
        if (this.shellDormantRoughness !== null && this.shellAwakeRoughness !== null) {
          this.shellMat.roughness = wantWeathered ? this.shellAwakeRoughness : this.shellDormantRoughness;
        }
        if (this.shellDormantColor && this.shellAwakeColor) {
          this.shellMat.color.set(wantWeathered ? this.shellAwakeColor : this.shellDormantColor);
        }
        this.shellMat.needsUpdate = true;
      }
      if (this.doorShellMat && this.doorShellMat.map !== nextMap) {
        this.doorShellMat.map = nextMap;
        this.doorShellMat.bumpMap = nextMap;
        this.doorShellMat.bumpScale = wantWeathered ? 0.014 : 0;
        if (this.shellDormantRoughness !== null && this.shellAwakeRoughness !== null) {
          this.doorShellMat.roughness = wantWeathered ? this.shellAwakeRoughness : Math.max(0.28, this.shellDormantRoughness - 0.04);
        }
        if (this.shellAwakeColor) {
          this.doorShellMat.color.set(wantWeathered ? this.shellAwakeColor : (this.shellDoorDormantColor ?? '#dce0da'));
        }
        this.doorShellMat.needsUpdate = true;
      }
    }

    for (let i = 0; i < this.emissiveMats.length; i++) {
      const target = this.emissiveTargets[i] ?? (i === 0 ? 0.95 : 0.7);
      this.emissiveMats[i].emissiveIntensity = target * t;
    }
  }

  public updateAnimation(
    anim: CreatureAnimName,
    dt: number,
    moveSpeed: number,
    alert01: number
  ): void {
    const wasDormant = this.lastAnim === 'sleep' || this.lastAnim === 'statue' || this.lastAnim === 'wake';
    const isNowActive =
      anim === 'walk' || anim === 'search' || anim === 'sprint' || anim === 'grab';

    if (wasDormant && isNowActive && this.transform01 < 0.5) {
      this.triggerTransformBurst();
    }
    this.lastAnim = anim;

    const rate =
      anim === 'sprint'
        ? Math.max(8.5, moveSpeed * 3.1)
        : anim === 'walk'
          ? Math.max(5.0, moveSpeed * 2.5)
          : anim === 'search'
            ? 3.8
            : anim === 'wake'
              ? 36.0
              : 1.0;
    this.phase += dt * rate;

    const targetTransform = isNowActive ? 1.0 : 0.0;
    const morphRate = isNowActive ? 16.0 : 6.0;
    const prevT = this.transform01;
    this.transform01 = THREE.MathUtils.damp(this.transform01, targetTransform, morphRate, dt);
    if (Math.abs(this.transform01 - targetTransform) < 0.005) {
      this.transform01 = targetTransform;
    }
    if (Math.abs(this.transform01 - prevT) > 0.001 || isNowActive) {
      this.applyTransformBlend(this.transform01);
    }

    // Update smoke & spectral glow burst
    if (this.burstTimer > 0) {
      this.burstTimer = Math.max(0, this.burstTimer - dt);
      const u = 1 - this.burstTimer / 1.15;
      for (let i = 0; i < this.smokePuffs.length; i++) {
        const p = this.smokePuffs[i];
        const lu = THREE.MathUtils.clamp((u - p.delay) / (1 - p.delay), 0, 1);
        p.mesh.position.set(p.vx * lu, 0.55 + p.vy * lu, p.vz * lu);
        p.mesh.scale.setScalar(p.baseScale * (0.35 + lu * 2.1));
        p.mesh.rotation.y += dt * 2.6;
        p.mat.opacity = Math.max(0, (1 - lu) * 0.85);
        p.mesh.visible = this.burstTimer > 0.01;
      }
      if (this.burstRingMesh && this.burstRingMat) {
        this.burstRingMesh.scale.setScalar(0.5 + u * 3.8);
        this.burstRingMat.opacity = Math.max(0, (1 - u) * 0.85);
        this.burstRingMesh.visible = this.burstTimer > 0.01;
      }
      if (this.burstLightMesh && this.burstLightMat) {
        this.burstLightMesh.scale.setScalar(0.6 + u * 2.2);
        this.burstLightMat.opacity = Math.max(0, (1 - u * 1.6) * 0.55);
        this.burstLightMesh.visible = this.burstTimer > 0.01 && u < 0.65;
      }
    }

    // STATE 1: DORMANT -> 100% motionless!
    if (anim === 'sleep' || anim === 'statue' || anim === 'toy') {
      this.bodyRig.position.set(0, this.baseBodyY, 0);
      this.bodyRig.rotation.set(this.monsterType === 'doraemon_mascot' ? 0.14 : 0, 0, 0);
      if (this.headPivot && this.monsterType === 'doraemon_mascot') {
        this.headPivot.rotation.set(0.28, 0, 0.14);
      }
      if (this.jawPivot) this.jawPivot.rotation.x = 0;
      if (this.doorPivotA) this.doorPivotA.rotation.y = THREE.MathUtils.damp(this.doorPivotA.rotation.y, 0, 10, dt);
      if (this.doorPivotB) this.doorPivotB.rotation.y = THREE.MathUtils.damp(this.doorPivotB.rotation.y, 0, 10, dt);
      if (this.antennaL) this.antennaL.rotation.set(0, 0, 0.45);
      if (this.antennaR) this.antennaR.rotation.set(0, 0, -0.45);
      return;
    }

    // STATE 2: 0.5s WARNING VIBRATION
    if (anim === 'wake') {
      const jitterX = Math.sin(this.phase * 1.9) * 0.028;
      const jitterZ = Math.cos(this.phase * 2.3) * 0.024;
      const rattleTilt = Math.sin(this.phase * 2.7) * 0.055;
      this.bodyRig.position.set(jitterX, this.baseBodyY + Math.abs(Math.sin(this.phase)) * 0.018, jitterZ);
      this.bodyRig.rotation.set(rattleTilt * 0.6, 0, rattleTilt);
      if (this.headPivot && this.monsterType === 'doraemon_mascot') {
        this.headPivot.rotation.set(0.05, Math.sin(this.phase * 1.8) * 0.25, Math.cos(this.phase * 2.2) * 0.32);
      }
      if (this.doorPivotA) {
        this.doorPivotA.rotation.y = Math.sin(this.phase * 1.5) * 0.12;
      }
      if (this.tvScreenMat) {
        const flick = Math.sin(this.phase * 2.1) > 0.1;
        this.tvScreenMat.map = flick ? this.tvZombieTex : this.tvOffTex;
        this.tvScreenMat.emissive.set(flick ? '#589e8c' : '#000000');
        this.tvScreenMat.emissiveIntensity = flick ? 0.45 : 0;
        this.tvScreenMat.needsUpdate = true;
      }
      return;
    }

    // STATE 3 & 4: AWAKENED MONSTER ANIMATIONS
    const s = Math.sin(this.phase);
    const c = Math.cos(this.phase);
    const isChase = anim === 'sprint';
    const isGrab = anim === 'grab';
    const isSearch = anim === 'search';
    const lam = isGrab ? 22 : isChase ? 15 : 10;

    this.cutsceneHeadTiltCurrent = THREE.MathUtils.damp(
      this.cutsceneHeadTiltCurrent,
      this.cutsceneHeadTiltTarget,
      4.0,
      dt
    );

    if (this.monsterType === 'doraemon_mascot') {
      const stompBob = Math.abs(s) * (isChase ? 0.085 : 0.042);
      this.bodyRig.position.set(0, this.baseBodyY + stompBob, 0);
      this.bodyRig.rotation.set(
        THREE.MathUtils.damp(this.bodyRig.rotation.x, isChase ? 0.18 : 0.06, lam, dt),
        THREE.MathUtils.damp(this.bodyRig.rotation.y, isSearch ? Math.sin(this.phase * 0.48) * 0.38 : -s * 0.07, lam, dt),
        THREE.MathUtils.damp(this.bodyRig.rotation.z, s * (isChase ? 0.08 : 0.04), lam, dt)
      );
      // Uncanny crooked head tilt + twitch
      if (this.headPivot) {
        const twitch = isChase ? Math.sin(this.phase * 3.7) * 0.08 : 0;
        this.headPivot.rotation.set(
          THREE.MathUtils.damp(this.headPivot.rotation.x, isChase ? -0.14 : 0.04, lam, dt),
          THREE.MathUtils.damp(this.headPivot.rotation.y, isSearch ? Math.sin(this.phase * 0.72) * 0.48 : twitch, lam, dt),
          THREE.MathUtils.damp(this.headPivot.rotation.z, 0.24 + this.cutsceneHeadTiltCurrent + Math.sin(this.phase * 0.9) * 0.12, lam, dt)
        );
      }
      // Unhinged jaw snapping open during chase/grab!
      if (this.jawPivot) {
        const jawOpen = isGrab ? 0.68 : isChase ? 0.36 + Math.abs(Math.sin(this.phase * 1.9)) * 0.26 : 0.14 + Math.abs(s) * 0.10;
        this.jawPivot.rotation.x = THREE.MathUtils.damp(this.jawPivot.rotation.x, jawOpen, 18, dt);
      }
      if (this.leftArmPivot && this.rightArmPivot && this.leftForearmPivot && this.rightForearmPivot) {
        const armSwing = isGrab ? -1.55 : isChase ? -1.12 - s * 0.62 : -0.42 - s * 0.44;
        const rArmSwing = isGrab ? -1.55 : isChase ? -1.12 + s * 0.62 : -0.42 + s * 0.44;
        this.leftArmPivot.rotation.x = THREE.MathUtils.damp(this.leftArmPivot.rotation.x, armSwing, lam, dt);
        this.rightArmPivot.rotation.x = THREE.MathUtils.damp(this.rightArmPivot.rotation.x, rArmSwing, lam, dt);
        this.leftForearmPivot.rotation.x = THREE.MathUtils.damp(this.leftForearmPivot.rotation.x, isChase ? -0.52 : -0.36, lam, dt);
        this.rightForearmPivot.rotation.x = THREE.MathUtils.damp(this.rightForearmPivot.rotation.x, isChase ? -0.52 : -0.36, lam, dt);
      }
      if (this.leftLegPivot && this.rightLegPivot) {
        this.leftLegPivot.rotation.x = THREE.MathUtils.damp(this.leftLegPivot.rotation.x, s * (isChase ? 0.74 : 0.44), lam, dt);
        this.rightLegPivot.rotation.x = THREE.MathUtils.damp(this.rightLegPivot.rotation.x, -s * (isChase ? 0.74 : 0.44), lam, dt);
      }
    } else if (this.monsterType === 'washing_machine') {
      const stompBob = Math.abs(s) * (isChase ? 0.09 : 0.045);
      this.bodyRig.position.set(0, this.baseBodyY + stompBob, 0);
      this.bodyRig.rotation.set(
        THREE.MathUtils.damp(this.bodyRig.rotation.x, isChase ? 0.16 : 0.05, lam, dt),
        THREE.MathUtils.damp(this.bodyRig.rotation.y, isSearch ? Math.sin(this.phase * 0.5) * 0.35 : -s * 0.08, lam, dt),
        THREE.MathUtils.damp(this.bodyRig.rotation.z, s * (isChase ? 0.085 : 0.04), lam, dt)
      );
      if (this.doorPivotA) {
        this.doorPivotA.rotation.y = THREE.MathUtils.damp(this.doorPivotA.rotation.y, -1.78 + Math.sin(this.phase * 1.8) * 0.18, 12, dt);
      }
      if (this.drumSpinner) {
        this.drumSpinner.rotation.z += dt * (isChase ? 11.0 : 4.2);
      }
      if (this.leftArmPivot && this.rightArmPivot && this.leftForearmPivot && this.rightForearmPivot) {
        const armSwing = isGrab ? -1.48 : isChase ? -1.02 - s * 0.65 : -0.38 - s * 0.42;
        const rArmSwing = isGrab ? -1.48 : isChase ? -1.02 + s * 0.65 : -0.38 + s * 0.42;
        this.leftArmPivot.rotation.x = THREE.MathUtils.damp(this.leftArmPivot.rotation.x, armSwing, lam, dt);
        this.rightArmPivot.rotation.x = THREE.MathUtils.damp(this.rightArmPivot.rotation.x, rArmSwing, lam, dt);
        this.leftForearmPivot.rotation.x = THREE.MathUtils.damp(this.leftForearmPivot.rotation.x, isChase ? -0.68 : -0.42, lam, dt);
        this.rightForearmPivot.rotation.x = THREE.MathUtils.damp(this.rightForearmPivot.rotation.x, isChase ? -0.68 : -0.42, lam, dt);
      }
      if (this.leftLegPivot && this.rightLegPivot) {
        this.leftLegPivot.rotation.x = THREE.MathUtils.damp(this.leftLegPivot.rotation.x, s * (isChase ? 0.72 : 0.42), lam, dt);
        this.rightLegPivot.rotation.x = THREE.MathUtils.damp(this.rightLegPivot.rotation.x, -s * (isChase ? 0.72 : 0.42), lam, dt);
      }
    } else if (this.monsterType === 'refrigerator') {
      const stompBob = Math.abs(s) * (isChase ? 0.08 : 0.04);
      this.bodyRig.position.set(0, this.baseBodyY + stompBob, 0);
      this.bodyRig.rotation.set(
        THREE.MathUtils.damp(this.bodyRig.rotation.x, isChase ? 0.12 : 0.03, lam, dt),
        THREE.MathUtils.damp(this.bodyRig.rotation.y, isSearch ? Math.sin(this.phase * 0.48) * 0.4 : -s * 0.06, lam, dt),
        THREE.MathUtils.damp(this.bodyRig.rotation.z, s * (isChase ? 0.065 : 0.03), lam, dt)
      );
      if (this.doorPivotA) {
        this.doorPivotA.rotation.y = THREE.MathUtils.damp(this.doorPivotA.rotation.y, 1.35 + Math.abs(s) * 0.22, 10, dt);
      }
      if (this.doorPivotB) {
        this.doorPivotB.rotation.y = THREE.MathUtils.damp(this.doorPivotB.rotation.y, -0.78 - Math.abs(c) * 0.22, 10, dt);
      }
      if (this.leftArmPivot && this.rightArmPivot && this.leftForearmPivot && this.rightForearmPivot) {
        const lSw = isGrab ? -1.55 : isChase ? -0.92 - s * 0.58 : -0.32 - s * 0.35;
        const rSw = isGrab ? -1.55 : isChase ? -0.92 + s * 0.58 : -0.32 + s * 0.35;
        this.leftArmPivot.rotation.x = THREE.MathUtils.damp(this.leftArmPivot.rotation.x, lSw, lam, dt);
        this.rightArmPivot.rotation.x = THREE.MathUtils.damp(this.rightArmPivot.rotation.x, rSw, lam, dt);
        this.leftArmPivot.rotation.z = THREE.MathUtils.damp(this.leftArmPivot.rotation.z, -0.16, lam, dt);
        this.rightArmPivot.rotation.z = THREE.MathUtils.damp(this.rightArmPivot.rotation.z, 0.16, lam, dt);
        this.leftForearmPivot.rotation.x = THREE.MathUtils.damp(this.leftForearmPivot.rotation.x, -0.58, lam, dt);
        this.rightForearmPivot.rotation.x = THREE.MathUtils.damp(this.rightForearmPivot.rotation.x, -0.58, lam, dt);
      }
      if (this.leftLegPivot && this.rightLegPivot) {
        this.leftLegPivot.rotation.x = THREE.MathUtils.damp(this.leftLegPivot.rotation.x, s * (isChase ? 0.62 : 0.38), lam, dt);
        this.rightLegPivot.rotation.x = THREE.MathUtils.damp(this.rightLegPivot.rotation.x, -s * (isChase ? 0.62 : 0.38), lam, dt);
      }
    } else if (this.monsterType === 'vacuum_cleaner') {
      const scurryBob = Math.abs(Math.sin(this.phase * 1.6)) * 0.04;
      this.bodyRig.position.set(0, this.baseBodyY + scurryBob, 0);
      this.bodyRig.rotation.set(
        isChase ? 0.08 : 0.02,
        Math.sin(this.phase * 1.1) * 0.08,
        Math.cos(this.phase * 1.4) * 0.07
      );
      for (let i = 0; i < this.quadLegs.length; i++) {
        const leg = this.quadLegs[i];
        const side = i % 2 === 0 ? -1 : 1;
        const phaseOffset = i === 0 || i === 3 ? 0 : Math.PI;
        const swing = Math.sin(this.phase * 1.7 + phaseOffset);
        const lift = Math.max(0, Math.cos(this.phase * 1.7 + phaseOffset));
        leg.rotation.y = swing * (isChase ? 0.58 : 0.36);
        leg.rotation.z = side * lift * 0.34;
      }
      for (let n = 0; n < this.neckSegs.length; n++) {
        const seg = this.neckSegs[n];
        const basePitch = n === 0 ? 0.42 : n === 1 ? 0.28 : 0.14;
        seg.rotation.x = basePitch + Math.sin(this.phase * 1.2 - n * 0.65) * 0.16;
        seg.rotation.y =
          isSearch ? Math.sin(this.phase * 0.65) * 0.34 : Math.cos(this.phase * 1.1 - n * 0.7) * 0.22;
      }
      if (this.jawPivot) {
        this.jawPivot.rotation.x = isGrab
          ? 0.55
          : isChase
            ? 0.22 + Math.abs(Math.sin(this.phase * 2.4)) * 0.36
            : 0.12 + Math.abs(Math.sin(this.phase)) * 0.14;
      }
    } else if (this.monsterType === 'old_tv') {
      const twitch = Math.sin(this.phase * 3.1) * 0.07 + Math.cos(this.phase * 5.7) * 0.04;
      this.bodyRig.position.set(
        Math.sin(this.phase * 2.2) * (isChase ? 0.045 : 0.02),
        this.baseBodyY + Math.abs(s) * (isChase ? 0.075 : 0.035),
        0
      );
      this.bodyRig.rotation.set(
        isChase ? 0.1 + twitch * 0.6 : 0.03,
        isSearch ? Math.sin(this.phase * 0.6) * 0.45 : twitch,
        s * (isChase ? 0.16 : 0.07) + this.cutsceneHeadTiltCurrent
      );
      if (this.antennaL && this.antennaR) {
        this.antennaL.rotation.z = 0.45 + Math.sin(this.phase * 4.5) * 0.22;
        this.antennaR.rotation.z = -0.45 + Math.cos(this.phase * 4.9) * 0.22;
      }
      this.tvFlickerTimer -= dt;
      if (this.tvFlickerTimer <= 0) {
        this.tvFlickerTimer = isChase ? 0.14 + Math.random() * 0.14 : 0.32 + Math.random() * 0.25;
        this.tvAltFrame = !this.tvAltFrame;
        if (this.tvScreenMat) {
          this.tvScreenMat.map = this.tvAltFrame ? this.tvZombieAltTex : this.tvZombieTex;
          this.tvScreenMat.emissiveIntensity = (this.tvAltFrame ? 0.85 : 0.58) * this.transform01;
          this.tvScreenMat.needsUpdate = true;
        }
      }
      if (this.leftArmPivot && this.rightArmPivot && this.leftForearmPivot && this.rightForearmPivot) {
        const flailL = isGrab ? -1.6 : isChase ? -1.2 + Math.sin(this.phase * 2.3) * 0.72 : -0.45 - s * 0.48;
        const flailR = isGrab ? -1.6 : isChase ? -1.2 + Math.cos(this.phase * 2.5) * 0.72 : -0.45 + s * 0.48;
        this.leftArmPivot.rotation.x = THREE.MathUtils.damp(this.leftArmPivot.rotation.x, flailL, lam, dt);
        this.rightArmPivot.rotation.x = THREE.MathUtils.damp(this.rightArmPivot.rotation.x, flailR, lam, dt);
        this.leftArmPivot.rotation.z = -0.25 - Math.abs(s) * 0.32;
        this.rightArmPivot.rotation.z = 0.25 + Math.abs(c) * 0.32;
        this.leftForearmPivot.rotation.x = -0.48 + Math.sin(this.phase * 3.1) * 0.26;
        this.rightForearmPivot.rotation.x = -0.48 + Math.cos(this.phase * 3.3) * 0.26;
      }
      if (this.leftLegPivot && this.rightLegPivot) {
        this.leftLegPivot.rotation.x = s * (isChase ? 0.8 : 0.45);
        this.rightLegPivot.rotation.x = -s * (isChase ? 0.8 : 0.45);
      }
    } else if (this.monsterType === 'haunted_umbrella') {
      const hopY = this.externalHopOffsetY;
      const coilSquash = this.externalHopPhase01 < 0.26 && moveSpeed > 0.1 ? 0.84 : 1.0 + hopY * 0.15;
      this.bodyRig.position.set(0, this.baseBodyY + hopY, 0);
      this.bodyRig.scale.set(1 / Math.sqrt(coilSquash), coilSquash, 1 / Math.sqrt(coilSquash));
      this.bodyRig.rotation.set(
        isChase ? 0.16 - hopY * 0.25 : 0.04,
        isSearch ? Math.sin(this.phase * 0.55) * 0.48 : 0,
        Math.sin(this.phase * 0.9) * 0.08 + this.cutsceneHeadTiltCurrent
      );
      if (this.leftArmPivot && this.rightArmPivot && this.leftForearmPivot && this.rightForearmPivot) {
        const reach = isGrab ? -1.55 : isChase ? -1.05 - s * 0.5 : -0.45 - s * 0.35;
        this.leftArmPivot.rotation.x = THREE.MathUtils.damp(this.leftArmPivot.rotation.x, reach, lam, dt);
        this.rightArmPivot.rotation.x = THREE.MathUtils.damp(this.rightArmPivot.rotation.x, reach + s * 0.4, lam, dt);
        this.leftForearmPivot.rotation.x = -0.55;
        this.rightForearmPivot.rotation.x = -0.55;
      }
      if (this.leftLegPivot) {
        this.leftLegPivot.rotation.x = hopY > 0.05 ? -0.35 : 0.15;
      }
      if (this.eyeMesh) {
        this.eyeMesh.rotation.y = Math.sin(this.phase * 1.1) * 0.28 * (0.5 + alert01 * 0.5);
        this.eyeMesh.rotation.x = Math.cos(this.phase * 0.85) * 0.16;
      }
      for (let i = 0; i < this.tongueSegs.length; i++) {
        const seg = this.tongueSegs[i];
        const whip = isGrab ? 0.12 : isChase ? 0.32 : 0.18;
        seg.rotation.x = -0.06 + Math.sin(this.phase * 2.1 - i * 0.75) * whip;
        seg.rotation.y = Math.cos(this.phase * 1.6 - i * 0.6) * (whip * 0.95);
      }
    }
  }

  public dispose(): void {
    for (let i = 0; i < this.geometries.length; i++) {
      this.geometries[i].dispose();
    }
    for (let i = 0; i < this.materials.length; i++) {
      this.materials[i].dispose();
    }
    for (let i = 0; i < this.textures.length; i++) {
      this.textures[i].dispose();
    }
    this.geometries.length = 0;
    this.materials.length = 0;
    this.textures.length = 0;
    this.castMeshes.length = 0;
  }
}
