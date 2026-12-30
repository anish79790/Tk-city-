import * as THREE from 'three';
import { type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkinnedScene } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { LANDMARKS } from '../config';
import {
  getSkinnedNpcOutlineMaterial,
  loadBaseHumanoidGltf,
} from '../characters/realisticHumanoidRig';

type CorpsePoseKind = 'loco_pilot' | 'ticket_worker' | 'gate_passenger';

interface CorpsePlacementSpec {
  id: CorpsePoseKind;
  x: number;
  y: number;
  z: number;
  rotY: number;
  height: number;
  topHex: string;
  bottomHex: string;
  shoeHex: string;
  skinHex: string;
  bloodPoolRadius: number;
  wallSplatter?: { x: number; y: number; z: number; rotY: number; w: number; h: number };
}

function createContactAoTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const S = 256;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const ctx = c.getContext('2d');
  if (!ctx) return null;

  ctx.clearRect(0, 0, S, S);
  const cx = S * 0.5;
  const cy = S * 0.5;
  const g = ctx.createRadialGradient(cx, cy, S * 0.06, cx, cy, S * 0.48);
  g.addColorStop(0.0, 'rgba(8, 8, 10, 0.58)');
  g.addColorStop(0.38, 'rgba(10, 10, 12, 0.38)');
  g.addColorStop(0.72, 'rgba(12, 12, 14, 0.14)');
  g.addColorStop(1.0, 'rgba(12, 12, 14, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, S, S);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function createHairTexture(baseHex: string, seed: number): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const S = 256;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const ctx = c.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, S, S);

  const rng = (i: number) => {
    const x = Math.sin(seed * 53.7 + i * 191.3) * 28411.7;
    return x - Math.floor(x);
  };

  // Fine matte desaturated hair strand streaks so skull cap never reads as a smooth plastic egg
  for (let i = 0; i < 420; i++) {
    const x = rng(i) * S;
    const len = 36 + rng(i + 17) * 90;
    const y0 = rng(i + 31) * S;
    const shade = rng(i + 47) > 0.5 ? 'rgba(12, 11, 11, 0.42)' : 'rgba(58, 52, 48, 0.24)';
    ctx.strokeStyle = shade;
    ctx.lineWidth = 1 + rng(i + 61) * 1.4;
    ctx.beginPath();
    ctx.moveTo(x, y0);
    ctx.lineTo(x + (rng(i + 73) - 0.5) * 6, y0 + len);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function createBloodPoolTexture(seed: number, elongated = false): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const S = 512;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const ctx = c.getContext('2d');
  if (!ctx) return null;

  ctx.clearRect(0, 0, S, S);
  const rng = (i: number) => {
    const x = Math.sin(seed * 127.1 + i * 311.7) * 43758.5453;
    return x - Math.floor(x);
  };

  const cx = S * 0.5;
  const cy = S * 0.5;
  const lobeCount = elongated ? 14 : 12;

  // Deep dried burgundy-charcoal stain base (overlapping soft feathered irregular lobes, NO bright pink/red rim)
  for (let i = 0; i < lobeCount; i++) {
    const ang = (i / lobeCount) * Math.PI * 2 + rng(i) * 0.72;
    const dist = (elongated ? 62 : 42) * (0.35 + rng(i + 19) * 0.65);
    const rx = (elongated ? 114 : 84) + rng(i + 41) * 52;
    const ry = (elongated ? 48 : 74) + rng(i + 67) * 40;
    const bx = cx + Math.cos(ang) * dist * (elongated ? 1.38 : 0.96);
    const by = cy + Math.sin(ang) * dist * (elongated ? 0.62 : 0.96);

    const g = ctx.createRadialGradient(bx, by, rx * 0.05, bx, by, Math.max(rx, ry));
    g.addColorStop(0.0, 'rgba(38, 12, 13, 0.86)');
    g.addColorStop(0.48, 'rgba(43, 13, 14, 0.72)');
    g.addColorStop(0.78, 'rgba(36, 14, 15, 0.34)');
    g.addColorStop(1.0, 'rgba(28, 12, 12, 0.0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(bx, by, rx, ry, ang * 0.38, 0, Math.PI * 2);
    ctx.fill();
  }

  // Dark coagulated charcoal-burgundy center soak
  const core = ctx.createRadialGradient(cx, cy, 6, cx, cy, elongated ? 112 : 96);
  core.addColorStop(0.0, 'rgba(24, 9, 10, 0.92)');
  core.addColorStop(0.46, 'rgba(43, 13, 14, 0.78)');
  core.addColorStop(0.82, 'rgba(34, 12, 13, 0.24)');
  core.addColorStop(1.0, 'rgba(26, 10, 11, 0.0)');
  ctx.fillStyle = core;
  ctx.beginPath();
  ctx.ellipse(cx, cy, elongated ? 118 : 96, elongated ? 62 : 84, 0.12, 0, Math.PI * 2);
  ctx.fill();

  // Subtle weathered edge drying specks (feathered, never bright red dots)
  for (let i = 0; i < 36; i++) {
    const ang = rng(i + 101) * Math.PI * 2;
    const rad = 104 + rng(i + 157) * 96;
    const dx = cx + Math.cos(ang) * rad * (elongated ? 1.12 : 0.94);
    const dy = cy + Math.sin(ang) * rad * (elongated ? 0.72 : 0.94);
    const r = 3 + rng(i + 211) * 10;
    const dg = ctx.createRadialGradient(dx, dy, 0.5, dx, dy, r * 1.4);
    dg.addColorStop(0.0, 'rgba(43, 13, 14, 0.55)');
    dg.addColorStop(1.0, 'rgba(34, 12, 12, 0.0)');
    ctx.fillStyle = dg;
    ctx.beginPath();
    ctx.ellipse(dx, dy, r * 1.4, r * 0.85, ang, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function createWallSplatterTexture(seed: number): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const S = 256;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  ctx.clearRect(0, 0, S, S);
  const rng = (i: number) => {
    const x = Math.sin(seed * 73.1 + i * 197.3) * 29483.123;
    return x - Math.floor(x);
  };

  // Dried muted burgundy-charcoal drag smears + subtle gravity streaks
  for (let i = 0; i < 8; i++) {
    const x = 44 + rng(i) * 168;
    const y = 42 + rng(i + 11) * 86;
    const r = 10 + rng(i + 23) * 20;
    const sg = ctx.createRadialGradient(x, y, 2, x, y, r * 1.3);
    sg.addColorStop(0.0, `rgba(${34 + Math.round(rng(i + 31) * 16)}, 11, 12, ${0.58 + rng(i + 47) * 0.2})`);
    sg.addColorStop(1.0, 'rgba(32, 11, 12, 0.0)');
    ctx.fillStyle = sg;
    ctx.beginPath();
    ctx.ellipse(x, y, r * 1.2, r * 1.35, rng(i + 53) * 0.8, 0, Math.PI * 2);
    ctx.fill();

    const dripLen = 28 + rng(i + 61) * 90;
    const dg = ctx.createLinearGradient(x, y, x, y + dripLen);
    dg.addColorStop(0, 'rgba(40, 12, 13, 0.62)');
    dg.addColorStop(1, 'rgba(28, 10, 11, 0.0)');
    ctx.fillStyle = dg;
    ctx.fillRect(x - 2.5 - rng(i + 79) * 2, y, 4 + rng(i + 83) * 3, dripLen);
  }

  // Muted dried mist specks
  for (let i = 0; i < 24; i++) {
    const x = 26 + rng(i + 110) * 204;
    const y = 24 + rng(i + 140) * 172;
    const r = 1.5 + rng(i + 170) * 4.2;
    ctx.fillStyle = 'rgba(43, 13, 14, 0.45)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/** Paint a weathered, slightly stained matte transit uniform or jacket texture (zero bright plastic red). */
function createBloodyClothingTexture(baseHex: string, seed: number): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const S = 256;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const ctx = c.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, S, S);

  // Subtle fabric weave & dust variation
  ctx.fillStyle = 'rgba(0,0,0,0.09)';
  for (let y = 0; y < S; y += 3) ctx.fillRect(0, y, S, 1);
  ctx.fillStyle = 'rgba(255,255,255,0.03)';
  for (let x = 0; x < S; x += 5) ctx.fillRect(x, 0, 1, S);

  const rng = (i: number) => {
    const x = Math.sin(seed * 91.7 + i * 263.3) * 31991.5;
    return x - Math.floor(x);
  };

  // Subtle grime & muted dark fold shading
  for (let i = 0; i < 16; i++) {
    const gx = rng(i + 51) * S;
    const gy = rng(i + 71) * S;
    const rad = 28 + rng(i + 91) * 52;
    const gg = ctx.createRadialGradient(gx, gy, rad * 0.1, gx, gy, rad);
    gg.addColorStop(0.0, i % 2 === 0 ? 'rgba(18, 18, 20, 0.28)' : 'rgba(62, 58, 52, 0.14)');
    gg.addColorStop(1.0, 'rgba(18, 18, 20, 0.0)');
    ctx.fillStyle = gg;
    ctx.beginPath();
    ctx.arc(gx, gy, rad, 0, Math.PI * 2);
    ctx.fill();
  }

  // Restrained deep dried burgundy-charcoal stains (never bright red blobs or cartoon slash stripes)
  for (let i = 0; i < 6; i++) {
    const bx = rng(i) * S;
    const by = rng(i + 17) * S;
    const rad = 18 + rng(i + 37) * 38;
    const g = ctx.createRadialGradient(bx, by, rad * 0.08, bx, by, rad);
    g.addColorStop(0.0, 'rgba(38, 12, 13, 0.56)');
    g.addColorStop(0.65, 'rgba(43, 13, 14, 0.30)');
    g.addColorStop(1.0, 'rgba(43, 13, 14, 0.0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(bx, by, rad, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.flipY = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/** Generate a desaturated matte pale face with subtle bruising and dried burgundy-charcoal staining. */
function createCorpseFaceTexture(skinHex: string, baseSkinTex: THREE.Texture | null): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const S = 512;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const ctx = c.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = skinHex;
  ctx.fillRect(0, 0, S, S);
  if (baseSkinTex?.image) {
    ctx.save();
    ctx.globalAlpha = 0.44;
    ctx.globalCompositeOperation = 'multiply';
    ctx.drawImage(baseSkinTex.image as CanvasImageSource, 0, 0, S, S);
    ctx.restore();
  }

  // Subtle dark bruised eye sockets (Wolf3D_Head UV coordinates at 512px)
  for (const ex of [216, 295]) {
    const g = ctx.createRadialGradient(ex, 153, 5, ex, 153, 28);
    g.addColorStop(0.0, 'rgba(28, 22, 24, 0.78)');
    g.addColorStop(0.6, 'rgba(48, 36, 38, 0.36)');
    g.addColorStop(1.0, 'rgba(48, 36, 38, 0.0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(ex, 153, 28, 0, Math.PI * 2);
    ctx.fill();
  }

  // Restrained dried burgundy-charcoal staining near mouth, nose & temple
  for (const [bx, by, rx, ry] of [
    [255, 250, 26, 38],
    [244, 270, 14, 38],
    [266, 264, 12, 30],
    [256, 208, 8, 20],
    [194, 134, 20, 28],
    [255, 322, 52, 32],
  ] as const) {
    const g = ctx.createRadialGradient(bx, by, 3, bx, by, Math.max(rx, ry));
    g.addColorStop(0.0, 'rgba(38, 12, 13, 0.76)');
    g.addColorStop(0.68, 'rgba(43, 13, 14, 0.42)');
    g.addColorStop(1.0, 'rgba(43, 13, 14, 0.0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(bx, by, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Darkened mouth
  ctx.fillStyle = '#1f1011';
  ctx.beginPath();
  ctx.ellipse(255, 244, 16, 7, 0.05, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.flipY = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Horror environmental storytelling props at Tsukimidai Station:
 * 1. Loco Pilot corpse collapsed inside the stopped Track 1 train (uniform, peaked cap, dropped flashlight, blood drag trail)
 * 2. Ticket Counter victim sprawled against the wooden booth apron (blood pool, wall splatter, dropped briefcase)
 * 3. Station Gate victim collapsed just outside the north ticket gate reaching toward the open EXIT!
 * Uses the real ready-made 67-bone `/models/humanoid_base.glb` skeleton with GPU-skinned anime ink outlines.
 */
export class StationCorpsesSystem {
  public readonly group = new THREE.Group();
  private readonly ownedGeos: THREE.BufferGeometry[] = [];
  private readonly ownedMats: THREE.Material[] = [];
  private readonly ownedTex: THREE.Texture[] = [];
  private flickerLight: THREE.PointLight | null = null;
  private disposed = false;

  constructor() {
    this.group.name = 'tsukimidai_station_corpses';
    const sx = LANDMARKS.railway.stationX;
    const sz = LANDMARKS.railway.stationZ;
    const ptX = LANDMARKS.railway.track1X;
    const ptZ = LANDMARKS.railway.stationZ;

    const specs: CorpsePlacementSpec[] = [
      // 1. Loco Pilot sprawled flat on the open concrete platform straight in front of the open train doorway (y=0.88 flat!)
      {
        id: 'loco_pilot',
        x: ptX + 2.40, // world -36.80 (local x=-2.30): >0.6m clear of train edge, >1.5m clear of column!
        y: 0.88,
        z: ptZ + 0.0,  // world -25.50: right across from the open train door!
        rotY: 0.14,    // oriented mostly along Z so arms/legs stay cleanly on flat platform
        height: 1.72,
        topHex: '#1f2e45', // JR driver navy jacket
        bottomHex: '#18202c',
        shoeHex: '#141313',
        skinHex: '#a9aea2',
        bloodPoolRadius: 1.12,
      },
      // 2. Ticket counter victim collapsed flat on OPEN PLAZA GROUND clear of counter wall, stairs, gate post & bollards (y=0.0 flat!)
      {
        id: 'ticket_worker',
        x: sx + 6.45, // world -28.05: clear of stairs (+3.56), gate post (+4.64), bollard (+5.55,-2.45) & neighbor wall (-24.2)!
        y: 0.0,
        z: sz - 1.92, // world -27.42: >0.8m south of ticket counter wall (-28.24) & clear of main exit center lane!
        rotY: Math.PI * 0.46, // lying along X so head & feet never touch wall (-28.24) or exit center lane (-25.5)
        height: 1.68,
        topHex: '#2f323a', // charcoal suit
        bottomHex: '#202229',
        shoeHex: '#181414',
        skinHex: '#aeb0a2',
        bloodPoolRadius: 1.18,
        wallSplatter: {
          x: sx + 3.68,
          y: 0.56,
          z: sz - 2.72, // flush in front of the ticket booth wooden apron (maxZ = -2.74)
          rotY: 0,
          w: 1.75,
          h: 1.05,
        },
      },
      // 3. Fallen passenger collapsed flat on the open lit platform walkway south of the doorway (y=0.88 flat!)
      {
        id: 'gate_passenger',
        x: sx - 1.95, // world -36.45: >1.1m clear of train edge, >1.1m clear of column, >2.0m clear of bench!
        y: 0.88,
        z: sz + 3.45, // world -22.05: open central platform walkway
        rotY: -0.18,
        height: 1.60,
        topHex: '#63272c', // burgundy cardigan
        bottomHex: '#24262e',
        shoeHex: '#2c1e1a',
        skinHex: '#b4b0a3',
        bloodPoolRadius: 1.06,
      },
    ];

    // Add persistent ground blood pools & storytelling props immediately (visible even before GLB resolves)
    for (let i = 0; i < specs.length; i++) {
      this.addBloodAndProps(specs[i], i + 1);
    }

    // Bloody drag streak pouring straight from inside the open train cab across the doorway threshold to the loco pilot
    this.addBloodDragDecal(ptX + 0.15, 0.88, ptZ - 0.10, ptX + 2.40, 0.88, ptZ + 0.08, 0.64, 17);
    // Bloody drag streak on the platform leading from the open doorway toward the fallen passenger
    this.addBloodDragDecal(ptX + 2.38, 0.88, ptZ + 0.65, sx - 1.92, 0.88, sz + 2.85, 0.44, 23);
    // Bloody drag streak across the flat ground from the blood-splattered ticket counter window out to the ticket victim!
    this.addBloodDragDecal(sx + 4.10, 0.0, sz - 2.66, sx + 6.20, 0.0, sz - 1.94, 0.56, 29);

    // Load the real ready-made human GLB body asynchronously & pose all 3 corpses cleanly
    loadBaseHumanoidGltf().then((gltf) => {
      if (!gltf || this.disposed) return;
      for (let i = 0; i < specs.length; i++) {
        this.spawnRealisticCorpse(gltf, specs[i], i + 1);
      }
    });
  }

  private addBloodAndProps(spec: CorpsePlacementSpec, seed: number): void {
    // 1. Glossy wet dark-crimson blood pool decal
    const poolTex = createBloodPoolTexture(seed * 7.3, spec.id === 'loco_pilot');
    if (poolTex) this.ownedTex.push(poolTex);
    const poolMat = new THREE.MeshStandardMaterial({
      map: poolTex ?? undefined,
      color: '#ffffff',
      transparent: true,
      roughness: 0.14,
      metalness: 0.08,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    this.ownedMats.push(poolMat);
    const poolGeo = new THREE.PlaneGeometry(spec.bloodPoolRadius * 2.1, spec.bloodPoolRadius * 1.9);
    this.ownedGeos.push(poolGeo);
    const pool = new THREE.Mesh(poolGeo, poolMat);
    pool.rotation.x = -Math.PI / 2;
    pool.rotation.z = seed * 1.1;
    pool.position.set(spec.x, spec.y + 0.015, spec.z);
    pool.renderOrder = 2;
    pool.userData.__skipAnimeOutline = true;
    this.group.add(pool);

    // 2. Vertical blood splatter decal on the wooden ticket counter apron
    if (spec.wallSplatter) {
      const ws = spec.wallSplatter;
      const wTex = createWallSplatterTexture(seed * 13.7);
      if (wTex) this.ownedTex.push(wTex);
      const wMat = new THREE.MeshStandardMaterial({
        map: wTex ?? undefined,
        transparent: true,
        roughness: 0.18,
        metalness: 0.05,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      });
      this.ownedMats.push(wMat);
      const wGeo = new THREE.PlaneGeometry(ws.w, ws.h);
      this.ownedGeos.push(wGeo);
      const splat = new THREE.Mesh(wGeo, wMat);
      splat.position.set(ws.x, ws.y, ws.z);
      splat.rotation.y = ws.rotY;
      splat.renderOrder = 2;
      splat.userData.__skipAnimeOutline = true;
      this.group.add(splat);
    }

    // 3. Unique storytelling props beside each dead body
    if (spec.id === 'loco_pilot') {
      // Knocked-off Japanese Railway Driver peaked cap with gold band & glossy visor
      const capGroup = new THREE.Group();
      const capNavy = new THREE.MeshStandardMaterial({ color: '#1a273c', roughness: 0.72 });
      const goldBand = new THREE.MeshStandardMaterial({ color: '#e2bd55', roughness: 0.32, metalness: 0.78 });
      const visorBlack = new THREE.MeshStandardMaterial({ color: '#121214', roughness: 0.22, metalness: 0.2 });
      this.ownedMats.push(capNavy, goldBand, visorBlack);

      const crownGeo = new THREE.CylinderGeometry(0.118, 0.095, 0.075, 16);
      const bandGeo = new THREE.CylinderGeometry(0.097, 0.097, 0.022, 16);
      const visorGeo = new THREE.CylinderGeometry(0.092, 0.102, 0.012, 14, 1, false, -Math.PI * 0.42, Math.PI * 0.84);
      this.ownedGeos.push(crownGeo, bandGeo, visorGeo);

      const crown = new THREE.Mesh(crownGeo, capNavy);
      crown.position.y = 0.045;
      const band = new THREE.Mesh(bandGeo, goldBand);
      band.position.y = 0.018;
      const visor = new THREE.Mesh(visorGeo, visorBlack);
      visor.position.set(0, 0.008, 0.032);
      visor.rotation.x = 0.15;
      capGroup.add(crown, band, visor);
      capGroup.position.set(spec.x + 0.32, spec.y + 0.04, spec.z - 0.56);
      capGroup.rotation.set(0.12, 0.65, -0.25);
      this.group.add(capGroup);

      // Dropped brass conductor flashlight illuminating the blood pool eerily
      const flashBodyMat = new THREE.MeshStandardMaterial({ color: '#2b2f36', roughness: 0.42, metalness: 0.72 });
      const lensMat = new THREE.MeshBasicMaterial({ color: '#ffd996' });
      this.ownedMats.push(flashBodyMat, lensMat);
      const fGeo = new THREE.CylinderGeometry(0.026, 0.022, 0.18, 10);
      const lGeo = new THREE.CircleGeometry(0.026, 10);
      this.ownedGeos.push(fGeo, lGeo);
      const flash = new THREE.Mesh(fGeo, flashBodyMat);
      flash.position.set(spec.x + 0.42, spec.y + 0.026, spec.z + 0.44);
      flash.rotation.set(Math.PI / 2, 0, 0.55);
      this.group.add(flash);

      // Subtle eerie flickering horror point light over the blood-soaked loco pilot
      const ptLight = new THREE.PointLight('#ff4433', 1.25, 6.2, 2.0);
      ptLight.position.set(spec.x + 0.18, spec.y + 0.68, spec.z + 0.12);
      this.flickerLight = ptLight;
      this.group.add(ptLight);
    } else if (spec.id === 'ticket_worker') {
      // Dropped dark leather briefcase + scattered white paper tickets
      const caseMat = new THREE.MeshStandardMaterial({ color: '#3b281e', roughness: 0.52, metalness: 0.08 });
      const paperMat = new THREE.MeshStandardMaterial({ color: '#ece7db', roughness: 0.88, side: THREE.DoubleSide });
      this.ownedMats.push(caseMat, paperMat);
      const cGeo = new THREE.BoxGeometry(0.42, 0.30, 0.10);
      const pGeo = new THREE.PlaneGeometry(0.11, 0.06);
      this.ownedGeos.push(cGeo, pGeo);

      const brief = new THREE.Mesh(cGeo, caseMat);
      brief.position.set(spec.x - 0.54, spec.y + 0.052, spec.z + 0.24);
      brief.rotation.set(Math.PI / 2 - 0.04, 0.38, 0.12);
      brief.castShadow = true;
      this.group.add(brief);

      for (const [dx, dz, ry] of [
        [-0.36, 0.48, 0.4],
        [-0.18, 0.58, 1.1],
        [0.44, 0.34, -0.7],
        [0.24, 0.64, 0.2],
      ] as const) {
        const ticket = new THREE.Mesh(pGeo, paperMat);
        ticket.position.set(spec.x + dx, spec.y + 0.018, spec.z + dz);
        ticket.rotation.set(-Math.PI / 2, 0, ry);
        this.group.add(ticket);
      }
    } else if (spec.id === 'gate_passenger') {
      // Dropped folded red umbrella beside passenger reaching toward EXIT
      const umbMat = new THREE.MeshStandardMaterial({ color: '#8f242c', roughness: 0.68 });
      const handleMat = new THREE.MeshStandardMaterial({ color: '#2b1e16', roughness: 0.48 });
      this.ownedMats.push(umbMat, handleMat);
      const uGeo = new THREE.CylinderGeometry(0.016, 0.042, 0.78, 8);
      this.ownedGeos.push(uGeo);
      const umb = new THREE.Mesh(uGeo, umbMat);
      umb.position.set(spec.x - 0.18, spec.y + 0.036, spec.z + 0.50);
      umb.rotation.set(Math.PI / 2, 0, 1.12);
      this.group.add(umb);
    }
  }

  private addBloodDragDecal(
    x0: number,
    y0: number,
    z0: number,
    x1: number,
    _y1: number,
    z1: number,
    width: number,
    seed: number
  ): void {
    const tex = createBloodPoolTexture(seed, true);
    if (tex) this.ownedTex.push(tex);
    const mat = new THREE.MeshStandardMaterial({
      map: tex ?? undefined,
      transparent: true,
      opacity: 0.78,
      roughness: 0.18,
      metalness: 0.06,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    this.ownedMats.push(mat);
    const len = Math.hypot(x1 - x0, z1 - z0);
    const geo = new THREE.PlaneGeometry(len, width);
    this.ownedGeos.push(geo);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set((x0 + x1) * 0.5, y0 + 0.012, (z0 + z1) * 0.5);
    mesh.rotation.x = -Math.PI / 2;
    mesh.rotation.z = -Math.atan2(z1 - z0, x1 - x0);
    mesh.renderOrder = 1;
    mesh.userData.__skipAnimeOutline = true;
    this.group.add(mesh);
  }

  private spawnRealisticCorpse(gltf: GLTF, spec: CorpsePlacementSpec, seed: number): void {
    const holder = new THREE.Group();
    holder.name = `station_corpse_${spec.id}`;
    const cloned = cloneSkinnedScene(gltf.scene);
    holder.add(cloned);

    const scaleFactor = spec.height / 1.833;
    cloned.scale.setScalar(scaleFactor);

    // Strip cowboy hat & beard on corpses so uniform/silhouette reads authentically
    const topTex = createBloodyClothingTexture(spec.topHex, seed * 11.3);
    const botTex = createBloodyClothingTexture(spec.bottomHex, seed * 19.7);
    if (topTex) this.ownedTex.push(topTex);
    if (botTex) this.ownedTex.push(botTex);

    const outlineMat = getSkinnedNpcOutlineMaterial(0.0044);
    const headOutlineMat = getSkinnedNpcOutlineMaterial(0.0030);

    const skinsToOutline: THREE.SkinnedMesh[] = [];
    let headMesh: THREE.SkinnedMesh | null = null;
    cloned.traverse((obj) => {
      if (!(obj as THREE.Mesh).isMesh) return;
      const m = obj as THREE.SkinnedMesh;
      m.castShadow = true;
      m.receiveShadow = true;
      m.frustumCulled = false;

      if (m.name === 'Wolf3D_Headwear' || m.name === 'Wolf3D_Beard') {
        m.visible = false;
        return;
      }

      const srcMat = m.material as THREE.MeshStandardMaterial;
      if (m.name === 'Wolf3D_Head') {
        headMesh = m;
        const cFaceTex = createCorpseFaceTexture(spec.skinHex, srcMat.map);
        if (cFaceTex) this.ownedTex.push(cFaceTex);
        const hm = srcMat.clone();
        hm.map = cFaceTex ?? srcMat.map;
        hm.color.set('#b8b4ab');
        hm.roughness = 0.82;
        hm.metalness = 0.0;
        hm.emissive?.set('#000000');
        hm.emissiveIntensity = 0;
        hm.needsUpdate = true;
        m.material = hm;
        this.ownedMats.push(hm);
      } else if (m.name === 'Wolf3D_Body') {
        const bm = srcMat.clone();
        bm.color.set(spec.skinHex);
        bm.roughness = 0.82;
        bm.metalness = 0.0;
        bm.emissive?.set('#000000');
        bm.emissiveIntensity = 0;
        bm.needsUpdate = true;
        m.material = bm;
        this.ownedMats.push(bm);
      } else if (m.name === 'Wolf3D_Outfit_Top') {
        const tm = srcMat.clone();
        tm.map = topTex ?? null;
        tm.normalMap = null;
        tm.color.set('#d2cfc9');
        tm.roughness = 0.90;
        tm.metalness = 0.0;
        tm.emissive?.set('#000000');
        tm.emissiveIntensity = 0;
        tm.needsUpdate = true;
        m.material = tm;
        this.ownedMats.push(tm);
      } else if (m.name === 'Wolf3D_Outfit_Bottom') {
        const pm = srcMat.clone();
        pm.map = botTex ?? null;
        pm.color.set('#d2cfc9');
        pm.roughness = 0.92;
        pm.metalness = 0.0;
        pm.emissive?.set('#000000');
        pm.emissiveIntensity = 0;
        pm.needsUpdate = true;
        m.material = pm;
        this.ownedMats.push(pm);
      } else if (m.name === 'Wolf3D_Outfit_Footwear') {
        const sm = srcMat.clone();
        sm.color.set(spec.shoeHex);
        sm.roughness = 0.62;
        sm.metalness = 0.04;
        sm.emissive?.set('#000000');
        sm.emissiveIntensity = 0;
        sm.needsUpdate = true;
        m.material = sm;
        this.ownedMats.push(sm);
      } else if (m.name === 'EyeLeft' || m.name === 'EyeRight') {
        const em = new THREE.MeshStandardMaterial({ color: '#b8b2a6', roughness: 0.28, metalness: 0.0 });
        m.material = em;
        this.ownedMats.push(em);
      }

      if (m.isSkinnedMesh && m.name !== 'EyeLeft' && m.name !== 'EyeRight') {
        skinsToOutline.push(m);
      }
    });

    // Retain hidden hull placeholders (comic BackSide outlines disabled for realistic PBR rendering)
    for (const s of skinsToOutline) {
      if (!s.parent) continue;
      const hull = new THREE.SkinnedMesh(s.geometry, s === headMesh ? headOutlineMat : outlineMat);
      hull.bind(s.skeleton, s.bindMatrix);
      hull.position.copy(s.position);
      hull.quaternion.copy(s.quaternion);
      hull.scale.copy(s.scale);
      hull.visible = false;
      hull.castShadow = false;
      hull.receiveShadow = false;
      hull.frustumCulled = false;
      hull.userData.__animeOutline = true;
      hull.raycast = () => {};
      s.parent.add(hull);
    }

    // Add simple dark hair dome on top of corpse head so none appear eerily bald
    const headBone = cloned.getObjectByName('Head');
    if (headBone) {
      const hairColor = spec.id === 'loco_pilot' ? '#1c191a' : spec.id === 'ticket_worker' ? '#241c18' : '#2c1816';
      const hairMat = new THREE.MeshStandardMaterial({ color: hairColor, roughness: 0.78, metalness: 0.0 });
      this.ownedMats.push(hairMat);
      const hairGeo = new THREE.SphereGeometry(0.108, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.54);
      const hairOutlineGeo = new THREE.SphereGeometry(0.114, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.55);
      const hairOutlineMat = new THREE.MeshBasicMaterial({
        color: '#110d0c',
        side: THREE.BackSide,
        visible: false,
        transparent: true,
        opacity: 0,
        colorWrite: false,
        depthWrite: false,
      });
      this.ownedGeos.push(hairGeo, hairOutlineGeo);
      this.ownedMats.push(hairOutlineMat);
      const hairMesh = new THREE.Mesh(hairGeo, hairMat);
      const hairOutline = new THREE.Mesh(hairOutlineGeo, hairOutlineMat);
      hairOutline.visible = false;
      hairOutline.userData.__animeOutline = true;
      hairOutline.raycast = () => {};
      hairMesh.add(hairOutline);
      const skull = new THREE.Vector3(0, 1.755, 0.004).multiplyScalar(scaleFactor);
      cloned.updateMatrixWorld(true);
      headBone.worldToLocal(skull);
      hairMesh.position.copy(skull);
      hairMesh.rotation.x = -0.22;
      hairMesh.scale.set(1.02, 1.0, 1.12);
      headBone.add(hairMesh);
    }

    // Apply creepy collapsed zombie-attack limb pose in local bone space
    const tiltLocal = (name: string, rx: number, ry: number, rz: number) => {
      const b = cloned.getObjectByName(name);
      if (!b) return;
      const e = new THREE.Euler(rx, ry, rz, 'XYZ');
      const dq = new THREE.Quaternion().setFromEuler(e);
      b.quaternion.multiply(dq);
    };

    if (spec.id === 'loco_pilot') {
      // Sprawled flat on back across concrete platform, limbs limp & resting completely flush on ground
      cloned.rotation.set(-Math.PI * 0.5, 0, 0.06);
      tiltLocal('Spine', 0.0, 0.08, 0);
      tiltLocal('Head', 0.0, 0.36, -0.06);
      tiltLocal('LeftArm', 0.0, 0, -0.34);
      tiltLocal('LeftForeArm', 0.0, 0, 0.22);
      tiltLocal('RightArm', 0.0, 0, 0.68);
      tiltLocal('RightForeArm', 0.0, 0, -0.18);
      tiltLocal('LeftUpLeg', 0.0, 0, -0.14);
      tiltLocal('LeftLeg', -0.04, 0, 0);
      tiltLocal('RightUpLeg', 0.0, 0, 0.16);
      tiltLocal('RightLeg', -0.06, 0, 0);
    } else if (spec.id === 'ticket_worker') {
      // Collapsed flat on back on open plaza ground outside counter, legs sprawled naturally low
      cloned.rotation.set(-Math.PI * 0.5, 0, -0.10);
      tiltLocal('Spine1', 0.0, -0.08, 0.06);
      tiltLocal('Head', 0.0, -0.40, 0.10);
      tiltLocal('LeftArm', 0.0, 0, -0.64);
      tiltLocal('LeftForeArm', 0.0, 0, 0.12);
      tiltLocal('RightArm', 0.0, 0, 0.34);
      tiltLocal('RightForeArm', 0.0, 0, -0.10);
      tiltLocal('LeftUpLeg', -0.06, 0.18, -0.16);
      tiltLocal('LeftLeg', 0.04, 0, 0);
      tiltLocal('RightUpLeg', 0.0, 0, 0.18);
      tiltLocal('RightLeg', 0.0, 0, 0);
    } else {
      // Collapsed face-down flat on platform walkway reaching limp arm forward
      cloned.rotation.set(Math.PI * 0.5, 0, -0.04);
      tiltLocal('Head', 0.0, 0.62, 0.04);
      tiltLocal('RightArm', 0.0, 0, 1.15);
      tiltLocal('RightForeArm', 0.0, 0, -0.10);
      tiltLocal('LeftArm', 0.0, 0, -0.46);
      tiltLocal('LeftForeArm', 0.0, 0, 0.16);
      tiltLocal('LeftUpLeg', 0.0, 0, -0.14);
      tiltLocal('LeftLeg', 0.0, 0, 0);
      tiltLocal('RightUpLeg', 0.0, 0, 0.10);
      tiltLocal('RightLeg', 0.0, 0, 0);
    }

    // Place horizontally & compute EXACT posed SkinnedMesh vertex world minY (fixes Box3 unskinned T-pose float bug!)
    holder.position.set(spec.x, spec.y, spec.z);
    holder.rotation.y = spec.rotY;
    holder.updateMatrixWorld(true);

    let minVertexY = Infinity;
    const tmpV = new THREE.Vector3();
    holder.traverse((obj) => {
      const sm = obj as THREE.SkinnedMesh;
      if (!sm.isSkinnedMesh || sm.userData.__animeOutline) return;
      const posAttr = sm.geometry.getAttribute('position');
      if (!posAttr) return;
      sm.skeleton.update();
      const stride = Math.max(1, Math.floor(posAttr.count / 450));
      for (let vi = 0; vi < posAttr.count; vi += stride) {
        tmpV.fromBufferAttribute(posAttr, vi);
        sm.applyBoneTransform(vi, tmpV);
        tmpV.applyMatrix4(sm.matrixWorld);
        if (tmpV.y < minVertexY) minVertexY = tmpV.y;
      }
    });
    if (Number.isFinite(minVertexY)) {
      // Press torso/clothes ~1.2cm flush into the wet blood pool on concrete -> ZERO millimeter air gap!
      holder.position.y += spec.y + 0.004 - minVertexY;
    } else {
      const box = new THREE.Box3().setFromObject(holder);
      if (!box.isEmpty()) holder.position.y += spec.y + 0.004 - box.min.y;
    }
    holder.updateMatrixWorld(true);

    this.group.add(holder);
  }

  public update(elapsed: number): void {
    if (this.flickerLight) {
      // Subtle dying-flashlight flicker inside the stopped train
      const pulse = Math.sin(elapsed * 7.3) * Math.sin(elapsed * 19.1);
      this.flickerLight.intensity = pulse > 0.55 ? 0.35 : 1.25 + Math.sin(elapsed * 3.1) * 0.18;
    }
  }

  public dispose(): void {
    this.disposed = true;
    for (const g of this.ownedGeos) g.dispose();
    for (const m of this.ownedMats) m.dispose();
    for (const t of this.ownedTex) t.dispose();
  }
}
