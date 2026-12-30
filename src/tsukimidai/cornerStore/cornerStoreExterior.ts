import * as THREE from 'three';
import { ColliderBox } from '../config';
import { MaterialLibrary } from '../materials';
import { QualityPreset } from '../main';
import { GAME_CONFIG } from '../../config/gameConfig';
import { audioEngine } from '../../systems/audioEngine';
import { Interactable } from '../../systems/interactable';
import { CornerStoreTextureSet, createCornerStoreTextures } from './cornerStoreTextures';
import { buildSlattedDeliveryCrate } from '../shared/detailedHouseProps';
import {
  applyAnimeCelShadingToSubtree,
  applyArchitecturalGlassFresnel,
  makeAnimeToonMaterial,
} from '../shared/animeCelShading';
import { batchStaticSubtree } from '../shared/staticSceneBatcher';

/**
 * The Corner Store (House 3, id: 'house3_store', Takeshi Goda's Home / Gian's House & Shop) Exterior System.
 * Rebuilt element-by-element to match Blueprint 2C (Front View, Rear View, Side View):
 * - Traditional 2-storey Japanese house + neighborhood corner shop in warm beige plaster (#f2e2c4)
 *   with crisp dark-brown timber corner beams, horizontal belt trim, and grey concrete block yard walls
 * - Grey-green Japanese Kawara clay tile 2F front-facing gable roof (#6d766e) + full-width 1F tiled eaves (hisashi)
 * - Crisp green-and-white vertical striped slanted shop awning (#4ca358 / #fafaf4) across the storefront
 * - Wide wooden-framed sliding glass shopfront doors (with animated Front Rolling Shutter over main entry bay)
 *   and outdoor wooden produce/snack display stands stocked with colorful 3D goods
 * - Right-side front wooden residential door with upper glass pane + warm porch lantern
 * - 2F front-left bedroom window & front-right sliding window with dark-brown slatted wooden balcony
 * - Open East Side Family Genkan entrance, side alley gate, and fenced Rear Delivery Yard with Back Door.
 */
export class CornerStoreExteriorSystem {
  public readonly group = new THREE.Group();
  public readonly localColliders: ColliderBox[] = [];

  public static readonly MIN_X = -4.6;
  public static readonly MAX_X = 9.4;
  public static readonly MIN_Z = -5.2;
  public static readonly MAX_Z = 4.8;
  public static readonly CENTER_X = 2.4;
  public static readonly WIDTH = 14.0;
  public static readonly DEPTH = 10.0;

  private texSet: CornerStoreTextureSet;
  private quality: QualityPreset;

  private readonly wallPlasterMat: THREE.MeshStandardMaterial;
  private readonly kawaraRoofMat: THREE.MeshStandardMaterial;
  private readonly awningMat: THREE.MeshStandardMaterial;
  private readonly signMat: THREE.MeshStandardMaterial;
  private readonly shutterMat: THREE.MeshStandardMaterial;
  private readonly crateMat: THREE.MeshStandardMaterial;
  private weatheredShutterTex: THREE.CanvasTexture | null = null;
  private awningWeaveBumpTex: THREE.CanvasTexture | null = null;
  private weatheredSignTex: THREE.CanvasTexture | null = null;
  private readonly extraDisposables: Array<{ dispose: () => void }> = [];

  // Animated Front Rolling Shutter
  private readonly shutterMesh: THREE.Mesh;
  private shutterOpen = false;
  private shutterLerp = 0;

  // Side alley gate (East walkway)
  private readonly sideGatePivot = new THREE.Group();
  private sideGateOpen = true;
  private sideGateLerp = 1;
  private collidersDirty = false;

  // Entry doors in local coordinates (UNCHANGED so main.ts & town pathing remain 100% synced!)
  private readonly frontShutterLocal = new THREE.Vector3(-1.8, 1.15, CornerStoreExteriorSystem.MAX_Z + 0.15);
  private readonly sideGenkanLocal = new THREE.Vector3(CornerStoreExteriorSystem.MAX_X + 0.15, 1.1, 3.2);
  private readonly backDoorLocal = new THREE.Vector3(-2.4, 1.1, CornerStoreExteriorSystem.MIN_Z - 0.15);

  private readonly frontOutsideLocal = new THREE.Vector3(-1.8, 0.0, CornerStoreExteriorSystem.MAX_Z + 1.9);
  private readonly sideGenkanOutsideLocal = new THREE.Vector3(CornerStoreExteriorSystem.MAX_X + 1.35, 0.0, 3.2);
  private readonly backOutsideLocal = new THREE.Vector3(-2.4, 0.0, CornerStoreExteriorSystem.MIN_Z - 1.4);

  constructor(mats: MaterialLibrary, quality: QualityPreset = 'medium') {
    this.group.name = 'corner_store_exterior';
    this.quality = quality;
    this.texSet = createCornerStoreTextures(quality);

    // =========================================================================
    // MATERIALS (Exact Blueprint 2C / 2E palette!)
    // =========================================================================
    this.wallPlasterMat = makeAnimeToonMaterial({
      color: this.texSet.beigeExteriorPlaster ? '#ffffff' : '#f4e5c8',
      map: this.texSet.beigeExteriorPlaster,
    });
    this.kawaraRoofMat = makeAnimeToonMaterial({
      color: this.texSet.greyGreenKawara ? '#ffffff' : '#737d75',
      map: this.texSet.greyGreenKawara,
      bumpMap: this.texSet.roofTilesBump,
      bumpScale: 0.035,
    });

    // Procedural outdoor canvas fabric weave + vertical stitched panel seam bump map
    if (typeof document !== 'undefined') {
      const wSize = 512;
      const wc = document.createElement('canvas');
      wc.width = wSize;
      wc.height = wSize;
      const wCtx = wc.getContext('2d');
      if (wCtx) {
        wCtx.fillStyle = '#808080';
        wCtx.fillRect(0, 0, wSize, wSize);
        // Fine orthogonal warp/weft canvas threads (boosted for golden-hour raking light)
        const step = 4;
        for (let y = 0; y < wSize; y += step) {
          wCtx.fillStyle = (y / step) % 2 === 0 ? 'rgba(232, 232, 232, 0.38)' : 'rgba(38, 38, 38, 0.36)';
          wCtx.fillRect(0, y, wSize, 2);
        }
        for (let x = 0; x < wSize; x += step) {
          wCtx.fillStyle = (x / step) % 2 === 0 ? 'rgba(240, 240, 240, 0.34)' : 'rgba(34, 34, 34, 0.32)';
          wCtx.fillRect(x, 0, 2, wSize);
        }
        // Subtle alternating weave dimple variation for tactile cotton-duck grain
        let wSeed = 7731;
        const wRand = () => {
          wSeed = (wSeed * 1664525 + 1013904223) >>> 0;
          return wSeed / 4294967296;
        };
        for (let i = 0; i < 2200; i++) {
          const rx = Math.floor(wRand() * wSize);
          const ry = Math.floor(wRand() * wSize);
          const shade = wRand() > 0.5 ? 184 : 76;
          wCtx.fillStyle = `rgba(${shade}, ${shade}, ${shade}, 0.28)`;
          wCtx.fillRect(rx, ry, 2, 2);
        }
        // Vertical stitched seams aligned to the 12 awning stripes
        const stripes = 12;
        const sw = wSize / stripes;
        for (let i = 0; i < stripes; i++) {
          const sx = i * sw;
          wCtx.fillStyle = 'rgba(22, 22, 22, 0.65)';
          wCtx.fillRect(sx - 1, 0, 2, wSize);
          wCtx.fillStyle = 'rgba(236, 236, 236, 0.44)';
          wCtx.fillRect(sx + 2, 0, 2, wSize);
          // Gentle convex crown highlight across each cloth panel
          const pGrad = wCtx.createLinearGradient(sx, 0, sx + sw, 0);
          pGrad.addColorStop(0.0, 'rgba(52, 52, 52, 0.22)');
          pGrad.addColorStop(0.5, 'rgba(220, 220, 220, 0.18)');
          pGrad.addColorStop(1.0, 'rgba(52, 52, 52, 0.22)');
          wCtx.fillStyle = pGrad;
          wCtx.fillRect(sx, 0, sw, wSize);
        }
        // Subtle diagonal fabric tension wrinkles near bottom corners & mid-span
        for (let k = 0; k < 22; k++) {
          const x0 = wRand() * wSize;
          const y0 = 60 + wRand() * (wSize - 120);
          const len = 32 + wRand() * 88;
          const ang = (wRand() - 0.5) * 0.45 + Math.PI * 0.5;
          wCtx.strokeStyle = k % 2 === 0 ? 'rgba(228, 228, 228, 0.18)' : 'rgba(34, 34, 34, 0.20)';
          wCtx.lineWidth = 3 + wRand() * 5;
          wCtx.beginPath();
          wCtx.moveTo(x0, y0);
          wCtx.lineTo(x0 + Math.cos(ang) * len, y0 + Math.sin(ang) * len);
          wCtx.stroke();
        }
        this.awningWeaveBumpTex = new THREE.CanvasTexture(wc);
        this.awningWeaveBumpTex.wrapS = THREE.ClampToEdgeWrapping;
        this.awningWeaveBumpTex.wrapT = THREE.ClampToEdgeWrapping;
        if (quality === 'high') this.awningWeaveBumpTex.anisotropy = 8;
        this.awningWeaveBumpTex.needsUpdate = true;
        this.extraDisposables.push(this.awningWeaveBumpTex);
      }
    }

    this.awningMat = makeAnimeToonMaterial({
      color: this.texSet.greenWhiteAwning ? '#869081' : '#4f5d51',
      map: this.texSet.greenWhiteAwning,
      ...(this.awningWeaveBumpTex ? { bumpMap: this.awningWeaveBumpTex, bumpScale: 0.048 } : {}),
      roughness: 0.96,
      metalness: 0.0,
    });
    this.awningMat.side = THREE.FrontSide;
    this.awningMat.needsUpdate = true;
    this.weatheredSignTex = null;
    this.signMat = makeAnimeToonMaterial({
      color: this.texSet.signboard ? '#eee5d4' : '#d8bf82',
      map: this.texSet.signboard,
      roughness: 0.88,
      metalness: 0.02,
    });

    // Darker, weathered rolling shutter texture (#6a717a base tone + vertical rain-grime streaks + lower splash dust)
    if (typeof document !== 'undefined') {
      const shCanvas = document.createElement('canvas');
      shCanvas.width = 512;
      shCanvas.height = 512;
      const shCtx = shCanvas.getContext('2d');
      if (shCtx) {
        const slats = 26;
        const sh = 512 / slats;
        for (let i = 0; i < slats; i++) {
          const y = i * sh;
          const slatShift = ((i * 19) % 9) - 4;
          const g = shCtx.createLinearGradient(0, y, 0, y + sh);
          g.addColorStop(0.0, `rgb(${120 + slatShift}, ${128 + slatShift}, ${137 + slatShift})`);
          g.addColorStop(0.38, `rgb(${106 + slatShift}, ${113 + slatShift}, ${122 + slatShift})`);
          g.addColorStop(0.82, `rgb(${78 + slatShift}, ${84 + slatShift}, ${92 + slatShift})`);
          g.addColorStop(1.0, `rgb(${54 + slatShift}, ${59 + slatShift}, ${66 + slatShift})`);
          shCtx.fillStyle = g;
          shCtx.fillRect(0, y, 512, sh);
        }
        // Subtle vertical rain-grime streaks from shutter hood & side guide tracks
        let sSeed = 4217;
        const sRand = () => {
          sSeed = (sSeed * 1664525 + 1013904223) >>> 0;
          return sSeed / 4294967296;
        };
        for (let k = 0; k < 56; k++) {
          const sx = sRand() * 512;
          const sw = 2 + sRand() * 11;
          const shLen = 90 + sRand() * 410;
          const alpha = 0.035 + sRand() * 0.085;
          const sg = shCtx.createLinearGradient(0, 0, 0, shLen);
          sg.addColorStop(0.0, `rgba(38, 40, 44, ${alpha * 1.25})`);
          sg.addColorStop(0.6, `rgba(46, 44, 40, ${alpha})`);
          sg.addColorStop(1.0, 'rgba(46, 44, 40, 0.0)');
          shCtx.fillStyle = sg;
          shCtx.fillRect(sx, 0, sw, shLen);
        }
        // Edge grime along left/right steel guide tracks
        for (const [x0, x1] of [[0, 48], [512, 464]] as const) {
          const eg = shCtx.createLinearGradient(x0, 0, x1, 0);
          eg.addColorStop(0.0, 'rgba(28, 30, 32, 0.28)');
          eg.addColorStop(1.0, 'rgba(28, 30, 32, 0.0)');
          shCtx.fillStyle = eg;
          shCtx.fillRect(Math.min(x0, x1), 0, 48, 512);
        }
        // Top shutter-box shadow lip
        const topShad = shCtx.createLinearGradient(0, 0, 0, 56);
        topShad.addColorStop(0.0, 'rgba(18, 20, 22, 0.42)');
        topShad.addColorStop(1.0, 'rgba(18, 20, 22, 0.0)');
        shCtx.fillStyle = topShad;
        shCtx.fillRect(0, 0, 512, 56);
        // Bottom street-dust splash, grit scuffs & darker reinforced pull-bar band
        const botDirt = shCtx.createLinearGradient(0, 320, 0, 512);
        botDirt.addColorStop(0.0, 'rgba(66, 58, 48, 0.0)');
        botDirt.addColorStop(0.6, 'rgba(62, 54, 44, 0.22)');
        botDirt.addColorStop(1.0, 'rgba(38, 34, 28, 0.46)');
        shCtx.fillStyle = botDirt;
        shCtx.fillRect(0, 320, 512, 192);
        // Mottled rainwater splash blotches across the lower 30%
        for (let k = 0; k < 44; k++) {
          const bx = sRand() * 512;
          const by = 365 + sRand() * 135;
          const rx = 5 + sRand() * 20;
          const ry = 2 + sRand() * 9;
          const alpha = 0.05 + sRand() * 0.11;
          shCtx.fillStyle = sRand() > 0.35
            ? `rgba(52, 46, 38, ${alpha})`
            : `rgba(116, 108, 96, ${alpha * 0.7})`;
          shCtx.beginPath();
          shCtx.ellipse(bx, by, rx, ry, (sRand() - 0.5) * 0.25, 0, Math.PI * 2);
          shCtx.fill();
        }
        // Subtle horizontal & diagonal shoe/crate scuff marks near the bottom rail
        for (let k = 0; k < 28; k++) {
          const x0 = sRand() * 490;
          const y0 = 408 + sRand() * 88;
          const len = 8 + sRand() * 28;
          const dy = (sRand() - 0.5) * 6;
          shCtx.strokeStyle = sRand() > 0.4
            ? `rgba(34, 32, 30, ${0.12 + sRand() * 0.16})`
            : `rgba(148, 152, 158, ${0.08 + sRand() * 0.10})`;
          shCtx.lineWidth = 1 + sRand() * 1.6;
          shCtx.beginPath();
          shCtx.moveTo(x0, y0);
          shCtx.lineTo(x0 + len, y0 + dy);
          shCtx.stroke();
        }
        // Fine lower street-grit speckle band
        for (let k = 0; k < 260; k++) {
          const gx = sRand() * 512;
          const gy = 390 + Math.pow(sRand(), 0.7) * 116;
          const gs = 1 + sRand() * 2.2;
          shCtx.fillStyle = sRand() > 0.45
            ? `rgba(42, 37, 31, ${0.14 + sRand() * 0.22})`
            : `rgba(130, 122, 110, ${0.10 + sRand() * 0.14})`;
          shCtx.fillRect(gx, gy, gs, gs * (0.7 + sRand() * 0.8));
        }
        // Subtle hand-grime smudges around center pull handle and twin side lock zones
        for (const [cxSmudge, cySmudge, rad] of [[256, 438, 34], [48, 438, 20], [464, 438, 20]] as const) {
          const sg = shCtx.createRadialGradient(cxSmudge, cySmudge, 4, cxSmudge, cySmudge, rad);
          sg.addColorStop(0.0, 'rgba(26, 26, 28, 0.24)');
          sg.addColorStop(1.0, 'rgba(26, 26, 28, 0.0)');
          shCtx.fillStyle = sg;
          shCtx.beginPath();
          shCtx.arc(cxSmudge, cySmudge, rad, 0, Math.PI * 2);
          shCtx.fill();
        }
        // Darker bottom reinforced rail shadow band & rubber gasket edge
        shCtx.fillStyle = 'rgba(34, 38, 44, 0.56)';
        shCtx.fillRect(0, 482, 512, 16);
        shCtx.fillStyle = 'rgba(20, 22, 24, 0.78)';
        shCtx.fillRect(0, 498, 512, 14);

        this.weatheredShutterTex = new THREE.CanvasTexture(shCanvas);
        this.weatheredShutterTex.colorSpace = THREE.SRGBColorSpace;
        this.weatheredShutterTex.wrapS = THREE.ClampToEdgeWrapping;
        this.weatheredShutterTex.wrapT = THREE.ClampToEdgeWrapping;
        if (quality === 'high') this.weatheredShutterTex.anisotropy = 8;
        this.weatheredShutterTex.needsUpdate = true;
        this.extraDisposables.push(this.weatheredShutterTex);
      }
    }
    this.shutterMat = new THREE.MeshStandardMaterial({
      color: this.weatheredShutterTex ? '#ffffff' : '#6a717a',
      ...(this.weatheredShutterTex
        ? { map: this.weatheredShutterTex }
        : this.texSet.rollingShutter
          ? { map: this.texSet.rollingShutter }
          : {}),
      ...(this.texSet.rollingShutterBump ? { bumpMap: this.texSet.rollingShutterBump, bumpScale: 0.036 } : {}),
      roughness: 0.66,
      metalness: 0.34,
    });
    this.crateMat = makeAnimeToonMaterial({
      color: this.texSet.woodCrate ? '#a68b67' : '#8e6f4a',
      map: this.texSet.woodCrate,
      roughness: 0.90,
      metalness: 0.0,
    });

    // Procedural weathered concrete sidewalk texture (crisp aggregate grit, narrow sharp expansion joints, subtle base dirt gradient)
    let frontSidewalkTex: THREE.CanvasTexture | null = null;
    let walkwayConcreteTex: THREE.CanvasTexture | null = null;
    let concreteGritBumpTex: THREE.CanvasTexture | null = null;
    if (typeof document !== 'undefined') {
      const makeConcreteCanvas = (w: number, h: number, includeWallDirt: boolean): THREE.CanvasTexture | null => {
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        const ctx = c.getContext('2d');
        if (!ctx) return null;
        ctx.fillStyle = '#bab4a9';
        ctx.fillRect(0, 0, w, h);

        // Weathering mottling & boosted mineral aggregate grit so slabs don't read as flat grey
        let seed = includeWallDirt ? 9123 : 5511;
        const rand = () => {
          seed = (seed * 1664525 + 1013904223) >>> 0;
          return seed / 4294967296;
        };
        for (let i = 0; i < (includeWallDirt ? 90 : 48); i++) {
          const x = rand() * w;
          const y = rand() * h;
          const r = 16 + rand() * 48;
          const tone = rand() > 0.5 ? 'rgba(88, 82, 74, 0.085)' : 'rgba(222, 216, 204, 0.075)';
          ctx.fillStyle = tone;
          ctx.beginPath();
          ctx.arc(x, y, r, 0, Math.PI * 2);
          ctx.fill();
        }
        // Fine dark/light exposed-sand & pebble grit speckles
        const gritCount = includeWallDirt ? 4800 : 2000;
        for (let i = 0; i < gritCount; i++) {
          const x = rand() * w;
          const y = rand() * h;
          const sz = rand() > 0.86 ? 2 : 1;
          ctx.fillStyle = rand() > 0.46
            ? `rgba(62, 58, 52, ${0.10 + rand() * 0.12})`
            : `rgba(232, 228, 218, ${0.08 + rand() * 0.10})`;
          ctx.fillRect(x, y, sz, sz);
        }
        // Subtle trowel drag micro-streaks for poured-concrete tooth
        for (let i = 0; i < (includeWallDirt ? 180 : 60); i++) {
          const x = rand() * w;
          const y = rand() * h;
          const len = 10 + rand() * 28;
          ctx.fillStyle = rand() > 0.5 ? 'rgba(72, 68, 60, 0.045)' : 'rgba(228, 224, 214, 0.04)';
          ctx.fillRect(x, y, len, 1);
        }

        // Narrow, crisp realistic saw-cut concrete expansion joints (tight bevel + sharp dark crevice)
        const cols = includeWallDirt ? 6 : 2;
        const rows = 2;
        for (let i = 1; i < cols; i++) {
          const x = Math.round((w * i) / cols);
          // Very tight recessed lip shadow (only ±3px instead of wide blurry streaks)
          const jGrad = ctx.createLinearGradient(x - 3, 0, x + 3, 0);
          jGrad.addColorStop(0.0, 'rgba(42, 38, 32, 0.0)');
          jGrad.addColorStop(0.5, 'rgba(34, 31, 26, 0.24)');
          jGrad.addColorStop(1.0, 'rgba(42, 38, 32, 0.0)');
          ctx.fillStyle = jGrad;
          ctx.fillRect(x - 3, 0, 6, h);
          // Crisp dark saw-cut joint line
          ctx.strokeStyle = 'rgba(36, 33, 28, 0.78)';
          ctx.lineWidth = includeWallDirt ? 1.6 : 1.3;
          ctx.beginPath();
          ctx.moveTo(x + 0.5, 0);
          ctx.lineTo(x + 0.5, h);
          ctx.stroke();
          // Sharp sunlit chamfer highlight on adjacent slab edge
          ctx.strokeStyle = 'rgba(228, 224, 212, 0.34)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(x + 2, 0);
          ctx.lineTo(x + 2, h);
          ctx.stroke();
          // Sparse tiny moss/dirt flecks tucked tightly inside the crevice
          for (let m = 0; m < (includeWallDirt ? 14 : 6); m++) {
            const my = rand() * h;
            const mx = x + (rand() - 0.5) * 3.0;
            const rx = 0.8 + rand() * 1.4;
            const ry = 1.5 + rand() * 4.0;
            ctx.fillStyle = rand() > 0.42
              ? `rgba(54, 64, 38, ${0.18 + rand() * 0.20})`
              : `rgba(40, 35, 28, ${0.18 + rand() * 0.18})`;
            ctx.beginPath();
            ctx.ellipse(mx, my, rx, ry, (rand() - 0.5) * 0.25, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        for (let j = 1; j < rows; j++) {
          const y = Math.round((h * j) / rows);
          const jGradH = ctx.createLinearGradient(0, y - 3, 0, y + 3);
          jGradH.addColorStop(0.0, 'rgba(42, 38, 32, 0.0)');
          jGradH.addColorStop(0.5, 'rgba(32, 29, 24, 0.22)');
          jGradH.addColorStop(1.0, 'rgba(42, 38, 32, 0.0)');
          ctx.fillStyle = jGradH;
          ctx.fillRect(0, y - 3, w, 6);
          ctx.strokeStyle = 'rgba(36, 33, 28, 0.74)';
          ctx.lineWidth = includeWallDirt ? 1.5 : 1.2;
          ctx.beginPath();
          ctx.moveTo(0, y + 0.5);
          ctx.lineTo(w, y + 0.5);
          ctx.stroke();
          ctx.strokeStyle = 'rgba(228, 224, 212, 0.30)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(0, y + 2);
          ctx.lineTo(w, y + 2);
          ctx.stroke();
          for (let m = 0; m < (includeWallDirt ? 20 : 8); m++) {
            const mx = rand() * w;
            const my = y + (rand() - 0.5) * 2.8;
            const rx = 1.5 + rand() * 4.0;
            const ry = 0.8 + rand() * 1.4;
            ctx.fillStyle = rand() > 0.40
              ? `rgba(54, 64, 38, ${0.16 + rand() * 0.18})`
              : `rgba(40, 35, 28, ${0.16 + rand() * 0.18})`;
            ctx.beginPath();
            ctx.ellipse(mx, my, rx, ry, (rand() - 0.5) * 0.2, 0, Math.PI * 2);
            ctx.fill();
          }
        }

        if (includeWallDirt) {
          // Canvas y=0 maps to -Z (storefront base wall/plinth edge) on BoxGeometry +Y face
          const baseGrad = ctx.createLinearGradient(0, 0, 0, h * 0.52);
          baseGrad.addColorStop(0.0, 'rgba(32, 28, 22, 0.56)');
          baseGrad.addColorStop(0.22, 'rgba(44, 40, 32, 0.30)');
          baseGrad.addColorStop(0.55, 'rgba(54, 50, 40, 0.10)');
          baseGrad.addColorStop(1.0, 'rgba(62, 56, 48, 0.0)');
          ctx.fillStyle = baseGrad;
          ctx.fillRect(0, 0, w, h * 0.52);
          // Subtle shaded moss & damp dirt specks hugging the storefront threshold wall line
          for (let m = 0; m < 44; m++) {
            const mx = rand() * w;
            const my = Math.pow(rand(), 2.0) * h * 0.20;
            const rx = 3 + rand() * 12;
            const ry = 1.5 + rand() * 4.5;
            ctx.fillStyle = rand() > 0.42
              ? `rgba(48, 60, 35, ${0.12 + rand() * 0.16})`
              : `rgba(38, 33, 26, ${0.14 + rand() * 0.18})`;
            ctx.beginPath();
            ctx.ellipse(mx, my, rx, ry, (rand() - 0.5) * 0.25, 0, Math.PI * 2);
            ctx.fill();
          }
          // Subtle rain drip-line stain directly beneath the awning front lip (~y = h * 0.49)
          const dripY = h * 0.50;
          const dripGrad = ctx.createLinearGradient(0, dripY - 8, 0, dripY + 10);
          dripGrad.addColorStop(0.0, 'rgba(44, 40, 32, 0.0)');
          dripGrad.addColorStop(0.5, 'rgba(44, 42, 34, 0.12)');
          dripGrad.addColorStop(1.0, 'rgba(44, 40, 32, 0.0)');
          ctx.fillStyle = dripGrad;
          ctx.fillRect(w * 0.03, dripY - 8, w * 0.62, 18);
          // Foot-traffic wear / oil scuff blotches in front of shutter threshold
          for (let s = 0; s < 16; s++) {
            const sx = w * (0.14 + rand() * 0.34);
            const sy = h * (0.08 + rand() * 0.36);
            ctx.fillStyle = `rgba(42, 38, 32, ${0.06 + rand() * 0.09})`;
            ctx.beginPath();
            ctx.ellipse(sx, sy, 8 + rand() * 18, 4 + rand() * 10, (rand() - 0.5) * 0.8, 0, Math.PI * 2);
            ctx.fill();
          }
          // Subtle crisp hairline cracks off expansion seams
          ctx.strokeStyle = 'rgba(40, 36, 30, 0.42)';
          ctx.lineWidth = 0.9;
          for (let cIdx = 1; cIdx < cols; cIdx += 2) {
            let cxP = Math.round((w * cIdx) / cols);
            let cyP = h * (0.25 + rand() * 0.5);
            ctx.beginPath();
            ctx.moveTo(cxP, cyP);
            for (let seg = 0; seg < 6; seg++) {
              cxP += (cIdx % 4 === 1 ? 1 : -1) * (5 + rand() * 12);
              cyP += (rand() - 0.5) * 12;
              ctx.lineTo(cxP, cyP);
            }
            ctx.stroke();
          }
          // Subtle curb-edge wear along street side (y=h)
          const curbGrad = ctx.createLinearGradient(0, h * 0.84, 0, h);
          curbGrad.addColorStop(0.0, 'rgba(52, 48, 40, 0.0)');
          curbGrad.addColorStop(1.0, 'rgba(48, 46, 38, 0.24)');
          ctx.fillStyle = curbGrad;
          ctx.fillRect(0, h * 0.84, w, h * 0.16);
        }

        const tex = new THREE.CanvasTexture(c);
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.wrapS = includeWallDirt ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
        tex.wrapT = includeWallDirt ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
        if (!includeWallDirt) tex.repeat.set(2, 4);
        if (quality === 'high') tex.anisotropy = 8;
        tex.needsUpdate = true;
        this.extraDisposables.push(tex);
        return tex;
      };
      frontSidewalkTex = makeConcreteCanvas(1024, 256, true);
      walkwayConcreteTex = makeConcreteCanvas(256, 256, false);

      // Subtle concrete aggregate grit bump map for poured-slab tooth under raking sunlight
      const gbCanvas = document.createElement('canvas');
      gbCanvas.width = 256;
      gbCanvas.height = 256;
      const gbCtx = gbCanvas.getContext('2d');
      if (gbCtx) {
        gbCtx.fillStyle = '#808080';
        gbCtx.fillRect(0, 0, 256, 256);
        let gbSeed = 6421;
        const gbRand = () => {
          gbSeed = (gbSeed * 1664525 + 1013904223) >>> 0;
          return gbSeed / 4294967296;
        };
        for (let i = 0; i < 6200; i++) {
          const x = Math.floor(gbRand() * 256);
          const y = Math.floor(gbRand() * 256);
          const sz = gbRand() > 0.82 ? 2 : 1;
          const v = 76 + Math.floor(gbRand() * 108);
          gbCtx.fillStyle = `rgb(${v},${v},${v})`;
          gbCtx.fillRect(x, y, sz, sz);
        }
        concreteGritBumpTex = new THREE.CanvasTexture(gbCanvas);
        concreteGritBumpTex.wrapS = THREE.RepeatWrapping;
        concreteGritBumpTex.wrapT = THREE.RepeatWrapping;
        concreteGritBumpTex.repeat.set(6, 2);
        if (quality === 'high') concreteGritBumpTex.anisotropy = 4;
        concreteGritBumpTex.needsUpdate = true;
        this.extraDisposables.push(concreteGritBumpTex);
      }
    }

    const darkTimberMat = new THREE.MeshStandardMaterial({ color: '#5c3c24', roughness: 0.78 });
    const lightWoodMat = new THREE.MeshStandardMaterial({ color: '#c89660', roughness: 0.74 });
    const weatheredCedarMat = new THREE.MeshStandardMaterial({ color: '#6b5138', roughness: 0.88, metalness: 0.0 });
    const woodDoorMat = new THREE.MeshStandardMaterial({ color: '#a87244', roughness: 0.70 });
    const ridgeCapMat = new THREE.MeshStandardMaterial({ color: '#4d5650', roughness: 0.66 });
    const shutterRubberMat = new THREE.MeshStandardMaterial({ color: '#1d1f21', roughness: 0.94, metalness: 0.04 });
    const shutterBottomRailMat = new THREE.MeshStandardMaterial({ color: '#454b52', roughness: 0.62, metalness: 0.44 });
    const shutterHandleMat = new THREE.MeshStandardMaterial({ color: '#9aa2ab', roughness: 0.34, metalness: 0.72 });
    const shutterRecessMat = new THREE.MeshStandardMaterial({ color: '#24282d', roughness: 0.86, metalness: 0.25 });
    const shutterLockBrassMat = new THREE.MeshStandardMaterial({ color: '#b5a278', roughness: 0.32, metalness: 0.78 });
    const shutterKeyslotMat = new THREE.MeshStandardMaterial({ color: '#121315', roughness: 0.92, metalness: 0.1 });
    const awningCreaseShadowMat = new THREE.MeshBasicMaterial({
      color: '#1e251d',
      transparent: true,
      opacity: 0.36,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const concreteMat = new THREE.MeshStandardMaterial({
      color: walkwayConcreteTex ? '#ffffff' : '#b9b3a7',
      ...(walkwayConcreteTex ? { map: walkwayConcreteTex } : {}),
      ...(concreteGritBumpTex ? { bumpMap: concreteGritBumpTex, bumpScale: 0.012 } : {}),
      roughness: 0.96,
    });
    const frontSidewalkMat = new THREE.MeshStandardMaterial({
      color: frontSidewalkTex ? '#ffffff' : '#b9b3a7',
      ...(frontSidewalkTex ? { map: frontSidewalkTex } : {}),
      ...(concreteGritBumpTex ? { bumpMap: concreteGritBumpTex, bumpScale: 0.015 } : {}),
      roughness: 0.96,
    });
    const plinthConcreteMat = new THREE.MeshStandardMaterial({ color: '#736f67', roughness: 0.93 });
    const plinthLipMat = new THREE.MeshStandardMaterial({ color: '#5c5851', roughness: 0.94 });
    const mortarSeamMat = new THREE.MeshBasicMaterial({
      color: '#4a4338',
      transparent: true,
      opacity: 0.46,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    // Narrow crisp saw-cut concrete expansion joint overlay (replaces blurry wide dark smear)
    let mossSeamTex: THREE.CanvasTexture | null = null;
    if (typeof document !== 'undefined') {
      const mc = document.createElement('canvas');
      mc.width = 64;
      mc.height = 512;
      const mCtx = mc.getContext('2d');
      if (mCtx) {
        mCtx.clearRect(0, 0, 64, 512);
        const bg = mCtx.createLinearGradient(0, 0, 64, 0);
        bg.addColorStop(0.0, 'rgba(38, 34, 28, 0.0)');
        bg.addColorStop(0.32, 'rgba(40, 36, 30, 0.08)');
        bg.addColorStop(0.45, 'rgba(30, 27, 22, 0.72)');
        bg.addColorStop(0.55, 'rgba(30, 27, 22, 0.72)');
        bg.addColorStop(0.68, 'rgba(224, 218, 206, 0.16)');
        bg.addColorStop(1.0, 'rgba(38, 34, 28, 0.0)');
        mCtx.fillStyle = bg;
        mCtx.fillRect(0, 0, 64, 512);
        let mSeed = 2819;
        const mRand = () => {
          mSeed = (mSeed * 1664525 + 1013904223) >>> 0;
          return mSeed / 4294967296;
        };
        for (let k = 0; k < 64; k++) {
          const my = mRand() * 512;
          const mx = 32 + (mRand() - 0.5) * 10;
          const rx = 1.2 + mRand() * 3.0;
          const ry = 2 + mRand() * 6;
          mCtx.fillStyle = mRand() > 0.38
            ? `rgba(50, 64, 34, ${0.18 + mRand() * 0.20})`
            : `rgba(34, 29, 22, ${0.18 + mRand() * 0.20})`;
          mCtx.beginPath();
          mCtx.ellipse(mx, my, rx, ry, (mRand() - 0.5) * 0.25, 0, Math.PI * 2);
          mCtx.fill();
        }
        mossSeamTex = new THREE.CanvasTexture(mc);
        mossSeamTex.colorSpace = THREE.SRGBColorSpace;
        mossSeamTex.wrapS = THREE.ClampToEdgeWrapping;
        mossSeamTex.wrapT = THREE.RepeatWrapping;
        mossSeamTex.needsUpdate = true;
        this.extraDisposables.push(mossSeamTex);
      }
    }
    const mossSeamMat = new THREE.MeshBasicMaterial({
      color: mossSeamTex ? '#ffffff' : '#3a422b',
      ...(mossSeamTex ? { map: mossSeamTex } : {}),
      transparent: true,
      opacity: mossSeamTex ? 0.78 : 0.36,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const dripLineMat = new THREE.MeshBasicMaterial({
      color: mossSeamTex ? '#989a8d' : '#4a473a',
      ...(mossSeamTex ? { map: mossSeamTex } : {}),
      transparent: true,
      opacity: mossSeamTex ? 0.20 : 0.14,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const blockWallMat = new THREE.MeshStandardMaterial({ color: '#e8decb', roughness: 0.94 });
    const blockCapMat = new THREE.MeshStandardMaterial({ color: '#cfc1a9', roughness: 0.92 });
    const stoneStepMat = new THREE.MeshStandardMaterial({ color: '#a8a399', roughness: 0.88 });
    const metalMat = new THREE.MeshStandardMaterial({ color: '#5d6670', roughness: 0.50, metalness: 0.46 });
    const fenceWoodMat = new THREE.MeshStandardMaterial({ color: '#8c6744', roughness: 0.82 });

    // Muted aged dark-oak/cedar crate grain bump + weathered materials (#624c35) & dark-emerald bottle glass
    let crateGrainBumpTex: THREE.CanvasTexture | null = null;
    if (typeof document !== 'undefined') {
      const cg = document.createElement('canvas');
      cg.width = 128;
      cg.height = 128;
      const cgCtx = cg.getContext('2d');
      if (cgCtx) {
        cgCtx.fillStyle = '#808080';
        cgCtx.fillRect(0, 0, 128, 128);
        let cSeed = 8821;
        const cRand = () => {
          cSeed = (cSeed * 1664525 + 1013904223) >>> 0;
          return cSeed / 4294967296;
        };
        for (let y = 0; y < 128; y += 2) {
          const v = 96 + Math.floor(cRand() * 64);
          cgCtx.fillStyle = `rgb(${v},${v},${v})`;
          cgCtx.fillRect(0, y, 128, 2);
        }
        for (let k = 0; k < 28; k++) {
          const x = cRand() * 128;
          const y = cRand() * 128;
          const len = 18 + cRand() * 54;
          cgCtx.fillStyle = cRand() > 0.5 ? 'rgba(42, 42, 42, 0.35)' : 'rgba(195, 195, 195, 0.25)';
          cgCtx.fillRect(x, y, len, 1);
        }
        crateGrainBumpTex = new THREE.CanvasTexture(cg);
        crateGrainBumpTex.wrapS = THREE.RepeatWrapping;
        crateGrainBumpTex.wrapT = THREE.RepeatWrapping;
        crateGrainBumpTex.needsUpdate = true;
        this.extraDisposables.push(crateGrainBumpTex);
      }
    }
    const weatheredCrateWoodMat = new THREE.MeshStandardMaterial({
      color: '#624c35',
      ...(crateGrainBumpTex ? { bumpMap: crateGrainBumpTex, bumpScale: 0.016 } : {}),
      roughness: 0.93,
      metalness: 0.0,
    });
    const weatheredCrateDarkWoodMat = new THREE.MeshStandardMaterial({
      color: '#433322',
      ...(crateGrainBumpTex ? { bumpMap: crateGrainBumpTex, bumpScale: 0.018 } : {}),
      roughness: 0.95,
      metalness: 0.0,
    });
    const emeraldBottleMat = new THREE.MeshPhysicalMaterial({
      color: '#1e4527',
      roughness: 0.18,
      metalness: 0.08,
      clearcoat: 0.85,
      clearcoatRoughness: 0.18,
    });
    const bottleCapMat = new THREE.MeshStandardMaterial({ color: '#8f3c32', roughness: 0.52, metalness: 0.22 });
    this.extraDisposables.push(
      weatheredCedarMat,
      shutterRubberMat,
      shutterBottomRailMat,
      shutterHandleMat,
      shutterRecessMat,
      shutterLockBrassMat,
      shutterKeyslotMat,
      awningCreaseShadowMat,
      weatheredCrateWoodMat,
      weatheredCrateDarkWoodMat,
      emeraldBottleMat,
      bottleCapMat,
      frontSidewalkMat,
      mortarSeamMat,
      mossSeamMat,
      dripLineMat
    );

    // Soft feathered ground-contact AO gradient texture (darkens where walls & props meet sidewalk)
    let groundAoTex: THREE.CanvasTexture | null = null;
    if (typeof document !== 'undefined') {
      const aoCanvas = document.createElement('canvas');
      aoCanvas.width = 4;
      aoCanvas.height = 64;
      const aoCtx = aoCanvas.getContext('2d');
      if (aoCtx) {
        const aoGrad = aoCtx.createLinearGradient(0, 0, 0, 64);
        aoGrad.addColorStop(0.0, 'rgba(20, 17, 14, 0.48)');
        aoGrad.addColorStop(0.30, 'rgba(24, 21, 17, 0.26)');
        aoGrad.addColorStop(0.68, 'rgba(28, 24, 20, 0.08)');
        aoGrad.addColorStop(1.0, 'rgba(28, 24, 20, 0.0)');
        aoCtx.fillStyle = aoGrad;
        aoCtx.fillRect(0, 0, 4, 64);
        groundAoTex = new THREE.CanvasTexture(aoCanvas);
        groundAoTex.wrapS = THREE.ClampToEdgeWrapping;
        groundAoTex.wrapT = THREE.ClampToEdgeWrapping;
        groundAoTex.needsUpdate = true;
        this.extraDisposables.push(groundAoTex);
      }
    }
    const groundAoMat = new THREE.MeshBasicMaterial({
      color: groundAoTex ? '#ffffff' : '#1c1814',
      transparent: true,
      opacity: groundAoTex ? 1.0 : 0.30,
      ...(groundAoTex ? { map: groundAoTex } : {}),
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    const propAoMat = new THREE.MeshBasicMaterial({
      color: '#1b1713',
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    // Strong dark feathered square contact AO skirt directly underneath wooden bottle crates
    let crateAoTex: THREE.CanvasTexture | null = null;
    if (typeof document !== 'undefined') {
      const caSize = 128;
      const caCanvas = document.createElement('canvas');
      caCanvas.width = caSize;
      caCanvas.height = caSize;
      const caCtx = caCanvas.getContext('2d');
      if (caCtx) {
        caCtx.clearRect(0, 0, caSize, caSize);
        const radGrad = caCtx.createRadialGradient(
          caSize * 0.5,
          caSize * 0.5,
          caSize * 0.14,
          caSize * 0.5,
          caSize * 0.5,
          caSize * 0.50
        );
        radGrad.addColorStop(0.0, 'rgba(14, 11, 8, 0.78)');
        radGrad.addColorStop(0.45, 'rgba(18, 14, 10, 0.56)');
        radGrad.addColorStop(0.76, 'rgba(22, 18, 14, 0.20)');
        radGrad.addColorStop(1.0, 'rgba(22, 18, 14, 0.0)');
        caCtx.fillStyle = radGrad;
        caCtx.fillRect(0, 0, caSize, caSize);
        // Tighter rectangular shadow core directly hugging the square crate base footprint
        caCtx.fillStyle = 'rgba(12, 9, 7, 0.42)';
        const inset = Math.round(caSize * 0.22);
        const core = caSize - inset * 2;
        caCtx.fillRect(inset, inset, core, core);
        crateAoTex = new THREE.CanvasTexture(caCanvas);
        crateAoTex.wrapS = THREE.ClampToEdgeWrapping;
        crateAoTex.wrapT = THREE.ClampToEdgeWrapping;
        crateAoTex.needsUpdate = true;
        this.extraDisposables.push(crateAoTex);
      }
    }
    const crateAoMat = new THREE.MeshBasicMaterial({
      color: crateAoTex ? '#ffffff' : '#120e0b',
      transparent: true,
      opacity: crateAoTex ? 1.0 : 0.46,
      ...(crateAoTex ? { map: crateAoTex } : {}),
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    });
    this.extraDisposables.push(crateAoMat);

    const glassMat = new THREE.MeshPhysicalMaterial({
      color: '#cbe8fa',
      roughness: 0.1,
      metalness: 0.08,
      transparent: true,
      opacity: 0.44,
      clearcoat: 0.85,
    });
    const skyWindowGlassMat = applyArchitecturalGlassFresnel(
      new THREE.MeshPhysicalMaterial({
        color: '#213344',
        emissive: '#000000',
        emissiveIntensity: 0,
        roughness: 0.18,
        metalness: 0.14,
        transparent: true,
        opacity: 0.50,
        depthWrite: false,
        clearcoat: 0.45,
        clearcoatRoughness: 0.20,
        envMapIntensity: 0.46,
      })
    );
    const frostedDoorGlassMat = new THREE.MeshPhysicalMaterial({
      color: '#b8d2e2',
      roughness: 0.28,
      metalness: 0.06,
      clearcoat: 0.6,
    });
    const winInteriorBackMat = new THREE.MeshStandardMaterial({
      color: '#191512',
      emissive: '#1e1812',
      emissiveIntensity: 0.03,
      roughness: 0.98,
    });
    const winSashMat = new THREE.MeshStandardMaterial({
      color: '#a6a094',
      roughness: 0.58,
      metalness: 0.16,
    });
    const amadoPanelMat = new THREE.MeshStandardMaterial({ color: '#6e4e34', roughness: 0.82 });
    const amadoSlatMat = new THREE.MeshStandardMaterial({ color: '#8a6443', roughness: 0.78 });
    const warmInteriorMat = new THREE.MeshStandardMaterial({
      color: '#fae6ba',
      emissive: '#ecc478',
      emissiveIntensity: 0.34,
      roughness: 0.72,
    });
    const shopBackWallMat = new THREE.MeshStandardMaterial({
      color: '#2a2118',
      emissive: '#2b2016',
      emissiveIntensity: 0.04,
      roughness: 0.97,
    });
    const shopShadowBandMat = new THREE.MeshStandardMaterial({
      color: '#19130d',
      roughness: 0.98,
    });
    const shopCeilMat = new THREE.MeshStandardMaterial({
      color: '#261e17',
      roughness: 0.96,
    });
    const shopShelfWoodMat = new THREE.MeshStandardMaterial({
      color: '#634329',
      roughness: 0.82,
    });
    const curtainMat = new THREE.MeshStandardMaterial({ color: '#8d8374', roughness: 0.95 });
    const curtainFoldMat = new THREE.MeshStandardMaterial({ color: '#6c6356', roughness: 0.96 });
    const lampGlowMat = new THREE.MeshStandardMaterial({
      color: '#fffbe6',
      emissive: '#ffe298',
      emissiveIntensity: 1.15,
      roughness: 0.25,
    });
    const bushDarkMat = new THREE.MeshStandardMaterial({ color: '#488844', roughness: 0.88 });
    const bushLightMat = new THREE.MeshStandardMaterial({ color: '#64aa58', roughness: 0.86 });

    const cx = CornerStoreExteriorSystem.CENTER_X; // 2.4
    const minX = CornerStoreExteriorSystem.MIN_X; // -4.6
    const maxX = CornerStoreExteriorSystem.MAX_X; // +9.4
    const minZ = CornerStoreExteriorSystem.MIN_Z; // -5.2
    const maxZ = CornerStoreExteriorSystem.MAX_Z; // +4.8

    const addMesh = (
      geo: THREE.BufferGeometry,
      mat: THREE.Material,
      x: number,
      y: number,
      z: number,
      rx = 0,
      ry = 0,
      rz = 0,
      castShadow = true
    ): THREE.Mesh => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      m.rotation.set(rx, ry, rz);
      m.castShadow = castShadow;
      m.receiveShadow = true;
      this.group.add(m);
      return m;
    };

    const addCollider = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) => {
      this.localColliders.push({
        minX: Math.min(x0, x1),
        maxX: Math.max(x0, x1),
        minY: y0,
        maxY: y1,
        minZ: Math.min(z0, z1),
        maxZ: Math.max(z0, z1),
      });
    };

    const buildWindow = (
      wx: number,
      wy: number,
      wz: number,
      w: number,
      h: number,
      side: 'front' | 'back' | 'west' | 'east',
      panes = 2,
      opts?: { shutterBox?: 'left' | 'right' }
    ) => {
      const g = new THREE.Group();
      g.position.set(wx, wy, wz);
      if (side === 'back') g.rotation.y = Math.PI;
      else if (side === 'west') g.rotation.y = -Math.PI / 2;
      else if (side === 'east') g.rotation.y = Math.PI / 2;

      const addW = (
        geo: THREE.BufferGeometry,
        mat: THREE.Material,
        x: number,
        y: number,
        z: number,
        castShadow = true,
        skipOutline = false,
        rx = 0,
        rz = 0
      ) => {
        const m = new THREE.Mesh(geo, mat);
        m.position.set(x, y, z);
        if (rx !== 0) m.rotation.x = rx;
        if (rz !== 0) m.rotation.z = rz;
        m.castShadow = castShadow;
        m.receiveShadow = true;
        if (skipOutline) m.userData.__skipAnimeOutline = true;
        g.add(m);
        return m;
      };

      const ft = 0.075;
      // 4-sided hollow dark-timber outer casing (no solid slab covering the opening!)
      addW(new THREE.BoxGeometry(ft, h + ft * 2, 0.18), darkTimberMat, -w * 0.5 - ft * 0.5, 0, 0.07);
      addW(new THREE.BoxGeometry(ft, h + ft * 2, 0.18), darkTimberMat, w * 0.5 + ft * 0.5, 0, 0.07);
      addW(new THREE.BoxGeometry(w + ft * 2 + 0.08, 0.10, 0.21), darkTimberMat, 0, h * 0.5 + 0.05, 0.085);
      addW(new THREE.BoxGeometry(w + ft * 2 + 0.14, 0.075, 0.24), darkTimberMat, 0, -h * 0.5 - 0.038, 0.10);

      // Deep recessed dark-warm interior backing + taller upper shadow valance under lintel
      addW(new THREE.BoxGeometry(w, h, 0.014), winInteriorBackMat, 0, 0, -0.005, false, true);
      addW(new THREE.BoxGeometry(w, 0.20, 0.014), shopCeilMat, 0, h * 0.5 - 0.10, 0.012, false, true);

      // Darker pleated cream-taupe interior curtains visible subtly behind blue-charcoal glass
      const cw = w * 0.23;
      for (const dir of [-1, 1]) {
        const cxCurtain = dir * (w * 0.5 - cw * 0.5 - 0.01);
        addW(new THREE.BoxGeometry(cw, h - 0.04, 0.016), curtainMat, cxCurtain, 0, 0.020, false, true);
        addW(new THREE.BoxGeometry(cw * 0.22, h - 0.04, 0.016), curtainFoldMat, cxCurtain - dir * cw * 0.24, 0, 0.029, false, true);
        addW(new THREE.BoxGeometry(cw * 0.18, h - 0.04, 0.016), curtainFoldMat, cxCurtain + dir * cw * 0.22, 0, 0.029, false, true);
      }

      // Crisp weathered staggered sliding window sashes + recessed mullions + deep blue-charcoal glass panes
      const paneW = w / panes;
      const sf = 0.054;
      for (let i = 0; i < panes; i++) {
        const px = -w * 0.5 + (i + 0.5) * paneW;
        const sz = i % 2 === 0 ? 0.068 : 0.098;
        const innerH = h - 0.02;
        addW(new THREE.BoxGeometry(sf, innerH, 0.032), winSashMat, px - paneW * 0.5 + sf * 0.5, 0, sz, false, true);
        addW(new THREE.BoxGeometry(sf, innerH, 0.032), winSashMat, px + paneW * 0.5 - sf * 0.5, 0, sz, false, true);
        addW(new THREE.BoxGeometry(paneW, sf, 0.032), winSashMat, px, h * 0.5 - sf * 0.5 - 0.01, sz, false, true);
        addW(new THREE.BoxGeometry(paneW, sf * 1.25, 0.032), winSashMat, px, -h * 0.5 + sf * 0.625 + 0.01, sz, false, true);
        // Slim middle muntin bar
        addW(new THREE.BoxGeometry(paneW - sf * 1.4, 0.030, 0.026), winSashMat, px, 0.05, sz, false, true);
        // Deep reflective blue-charcoal glass pane recessed inside the sash opening
        const glassW = paneW - sf * 1.8;
        const glassH = h - sf * 2.3;
        addW(new THREE.PlaneGeometry(glassW, glassH), skyWindowGlassMat, px, 0.006, sz, false, true);
        if (i < panes - 1) {
          addW(new THREE.BoxGeometry(0.022, 0.10, 0.018), metalMat, px + paneW * 0.5 - sf * 0.5, -0.04, sz + 0.018, false, true);
        }
      }

      // Optional side-parked Japanese wooden amado shutter box (tobukuro) with louvered slats & guide tracks
      if (opts?.shutterBox) {
        const dir = opts.shutterBox === 'left' ? -1 : 1;
        const sbW = 0.58;
        const sbH = h + 0.12;
        const sbD = 0.14;
        const sbX = dir * (w * 0.5 + ft + 0.04 + sbW * 0.5);
        const sbZ = 0.07;
        // Solid recessed backing panel inside shutter box frame
        addW(new THREE.BoxGeometry(sbW - 0.04, sbH - 0.04, sbD * 0.72), amadoPanelMat, sbX, 0, sbZ - 0.01);
        // Perimeter timber box rails
        const bt = 0.048;
        addW(new THREE.BoxGeometry(bt, sbH, sbD), darkTimberMat, sbX - sbW * 0.5 + bt * 0.5, 0, sbZ);
        addW(new THREE.BoxGeometry(bt, sbH, sbD), darkTimberMat, sbX + sbW * 0.5 - bt * 0.5, 0, sbZ);
        addW(new THREE.BoxGeometry(sbW, bt, sbD + 0.02), darkTimberMat, sbX, sbH * 0.5 - bt * 0.5, sbZ + 0.01);
        addW(new THREE.BoxGeometry(sbW, bt, sbD + 0.02), darkTimberMat, sbX, -sbH * 0.5 + bt * 0.5, sbZ + 0.01);
        // Horizontal slatted wood louvers
        const slatCount = Math.max(8, Math.floor((sbH - 0.18) / 0.11));
        const slatStep = (sbH - 0.18) / slatCount;
        for (let s = 0; s < slatCount; s++) {
          const sy = -sbH * 0.5 + 0.09 + (s + 0.5) * slatStep;
          addW(new THREE.BoxGeometry(sbW - bt * 2 - 0.02, 0.058, 0.024), amadoSlatMat, sbX, sy, sbZ + sbD * 0.36, false, true, 0.34);
        }
        // Top & bottom rain-shutter guide rails linking shutter box across the window
        const railSpan = w + ft * 2 + sbW + 0.08;
        const railCx = dir * ((sbW + 0.04) * 0.5);
        addW(new THREE.BoxGeometry(railSpan, 0.032, 0.045), metalMat, railCx, h * 0.5 + 0.09, 0.14, false, true);
        addW(new THREE.BoxGeometry(railSpan, 0.028, 0.048), metalMat, railCx, -h * 0.5 - 0.018, 0.16, false, true);
      }

      this.group.add(g);
    };

    // =========================================================================
    // 1. PAVED FORECOURT, SIDE WALKWAY & REAR DELIVERY YARD
    // =========================================================================
    addMesh(new THREE.BoxGeometry(15.8, 0.08, 3.2), frontSidewalkMat, cx + 0.4, 0.04, maxZ + 1.55, 0, 0, 0, false);
    addMesh(new THREE.BoxGeometry(2.2, 0.07, 13.4), concreteMat, maxX + 1.1, 0.035, -0.4, 0, 0, 0, false);
    addMesh(new THREE.BoxGeometry(14.4, 0.07, 3.4), concreteMat, cx, 0.035, minZ - 1.7, 0, 0, 0, false);
    addMesh(new THREE.BoxGeometry(15.8, 0.1, 0.16), stoneStepMat, cx + 0.4, 0.05, maxZ + 3.12, 0, 0, 0, false);

    // Narrow crisp saw-cut expansion seam strips across the front sidewalk slab + tight threshold crevice
    const seamGeoZ = new THREE.PlaneGeometry(0.028, 3.18);
    seamGeoZ.rotateX(-Math.PI * 0.5);
    for (let i = 1; i < 6; i++) {
      const sx = cx + 0.4 - 7.9 + (15.8 * i) / 6;
      const sm = addMesh(seamGeoZ, mossSeamMat, sx, 0.082, maxZ + 1.55, 0, 0, 0, false);
      sm.receiveShadow = false;
      sm.userData.__skipAnimeOutline = true;
    }
    const seamGeoX = new THREE.PlaneGeometry(0.028, 15.76);
    seamGeoX.rotateX(-Math.PI * 0.5);
    seamGeoX.rotateY(Math.PI * 0.5);
    const smMid = addMesh(seamGeoX, mossSeamMat, cx + 0.4, 0.082, maxZ + 1.55, 0, 0, 0, false);
    smMid.receiveShadow = false;
    smMid.userData.__skipAnimeOutline = true;
    // Tight dark crevice seam tucked right along the storefront threshold base
    const threshSeamGeo = new THREE.PlaneGeometry(0.065, 14.3);
    threshSeamGeo.rotateX(-Math.PI * 0.5);
    threshSeamGeo.rotateY(Math.PI * 0.5);
    const smThresh = addMesh(threshSeamGeo, mossSeamMat, cx, 0.083, maxZ + 0.14, 0, 0, 0, false);
    smThresh.receiveShadow = false;
    smThresh.userData.__skipAnimeOutline = true;
    // Faint rain drip-line stain directly beneath the awning front scalloped lip
    const dripGeo = new THREE.PlaneGeometry(0.14, 9.6);
    dripGeo.rotateX(-Math.PI * 0.5);
    dripGeo.rotateY(Math.PI * 0.5);
    const smDrip = addMesh(dripGeo, dripLineMat, 0.15, 0.0825, maxZ + 1.62, 0, 0, 0, false);
    smDrip.receiveShadow = false;
    smDrip.userData.__skipAnimeOutline = true;

    // =========================================================================
    // 2. MAIN BUILDING VOLUMES (BLUEPRINT 2C — TRADITIONAL JAPANESE 2F HOUSE + SHOP)
    // =========================================================================
    // Weathered concrete foundation plinth (#736f67, roughness 0.93) + subtle drip lip + vertical joint seams
    addMesh(new THREE.BoxGeometry(14.16, 0.28, 10.16), plinthConcreteMat, cx, 0.14, -0.2);
    addMesh(new THREE.BoxGeometry(14.22, 0.045, 10.22), plinthLipMat, cx, 0.285, -0.2, 0, 0, 0, false);
    for (const jx of [-2.4, 0.2, 2.8, 5.4, 8.0]) {
      const jm = addMesh(new THREE.PlaneGeometry(0.025, 0.24), mortarSeamMat, jx, 0.17, maxZ + 0.084, 0, 0, 0, false);
      jm.receiveShadow = false;
      jm.userData.__skipAnimeOutline = true;
    }
    // Low weathered concrete splash band anchoring flat lower plaster facades (clear of doors/storefront)
    addMesh(new THREE.BoxGeometry(1.78, 0.18, 0.06), plinthConcreteMat, 5.56, 0.39, maxZ + 0.03, 0, 0, 0, false);
    addMesh(new THREE.BoxGeometry(1.54, 0.18, 0.06), plinthConcreteMat, 8.62, 0.39, maxZ + 0.03, 0, 0, 0, false);
    addMesh(new THREE.BoxGeometry(0.06, 0.18, 9.96), plinthConcreteMat, minX - 0.03, 0.39, -0.2, 0, 0, 0, false);
    addMesh(new THREE.BoxGeometry(13.96, 0.18, 0.06), plinthConcreteMat, cx, 0.39, minZ - 0.03, 0, 0, 0, false);

    // Subtle dark ground-contact AO shadow & dirt skirts along storefront, shutter track, and walls
    const addAoSkirt = (w: number, d: number, x: number, y: number, z: number, ry = 0) => {
      const geo = new THREE.PlaneGeometry(w, d);
      geo.rotateX(-Math.PI * 0.5);
      const m = addMesh(geo, groundAoMat, x, y, z, 0, ry, 0, false);
      m.receiveShadow = false;
      m.userData.__skipAnimeOutline = true;
      return m;
    };
    addAoSkirt(14.5, 0.88, cx, 0.084, maxZ + 0.50, 0);
    addAoSkirt(10.6, 0.50, maxX + 0.30, 0.074, -0.2, Math.PI * 0.5);
    addAoSkirt(14.4, 0.52, cx, 0.074, minZ - 0.33, Math.PI);
    addAoSkirt(10.2, 0.44, minX - 0.28, 0.074, -0.2, -Math.PI * 0.5);

    // 2A. 1F Full-Width Shop & Family Living Volume with TRUE HOLLOW Recessed Storefront Alcove!
    // Rear 1F volume sits cleanly behind z = +3.85 so storefront showcase (x: -4.35..+4.65, z: +3.85..+4.80) is 100% hollow & open!
    addMesh(new THREE.BoxGeometry(14.0, 3.04, 9.05), this.wallPlasterMat, cx, 1.8, -0.675);
    // East residential front wing (x: +4.65..+9.40, z: +3.85..+4.80)
    addMesh(new THREE.BoxGeometry(4.75, 3.04, 0.95), this.wallPlasterMat, 7.025, 1.8, 4.325);
    // West corner front pillar (x: -4.60..-4.35, z: +3.85..+4.80) & upper storefront transom header (y: 2.62..3.32)
    addMesh(new THREE.BoxGeometry(0.25, 3.04, 0.95), this.wallPlasterMat, -4.475, 1.8, 4.325);
    addMesh(new THREE.BoxGeometry(9.0, 0.70, 0.95), this.wallPlasterMat, 0.15, 2.97, 4.325);
    // Dark-brown corner & intermediate structural timber pilasters (1F)
    for (const px of [minX + 0.08, 4.92, maxX - 0.08]) {
      addMesh(new THREE.BoxGeometry(0.18, 3.08, 0.18), darkTimberMat, px, 1.8, maxZ - 0.04);
      addMesh(new THREE.BoxGeometry(0.18, 3.08, 0.18), darkTimberMat, px, 1.8, minZ + 0.04);
    }

    // 2B. 2F Slightly Set-Back Bedroom Volume (x: -3.5..+8.4, z: -4.5..+3.95, y: 3.32..6.26)
    const uMinX = -3.5;
    const uMaxX = 8.4;
    const uMinZ = -4.5;
    const uMaxZ = 3.95;
    const uW = uMaxX - uMinX; // 11.9
    const uD = uMaxZ - uMinZ; // 8.45
    const uCx = (uMinX + uMaxX) * 0.5; // 2.45
    const uCz = (uMinZ + uMaxZ) * 0.5; // -0.275
    addMesh(new THREE.BoxGeometry(uW, 2.94, uD), this.wallPlasterMat, uCx, 4.79, uCz);

    // Dark-brown timber corner posts & horizontal fascia trim on 2F
    for (const px of [uMinX + 0.07, uMaxX - 0.07]) {
      for (const pz of [uMinZ + 0.07, uMaxZ - 0.07]) {
        addMesh(new THREE.BoxGeometry(0.16, 2.96, 0.16), darkTimberMat, px, 4.79, pz);
      }
    }
    addMesh(new THREE.BoxGeometry(uW + 0.14, 0.14, uD + 0.14), darkTimberMat, uCx, 6.24, uCz);
    addMesh(new THREE.BoxGeometry(14.12, 0.14, 10.12), darkTimberMat, cx, 3.3, -0.2);

    // Main building solid collider
    addCollider(minX, maxX, 0, 6.8, minZ, maxZ);

    // =========================================================================
    // 3. GREY-GREEN KAWARA TILED ROOFS (BLUEPRINT 2C SIGNATURE SILHOUETTE!)
    // =========================================================================
    // 3A. Full-Width 1F Kawara Tiled Eaves / Skirt Roof wrapping all 4 sides!
    // Front 1F tiled eaves above the shopfront & residential door
    addMesh(new THREE.BoxGeometry(14.7, 0.16, 1.38), this.kawaraRoofMat, cx, 3.42, maxZ + 0.42, 0.28, 0, 0);
    addMesh(new THREE.BoxGeometry(14.74, 0.09, 0.09), darkTimberMat, cx, 3.2, maxZ + 1.08, 0, 0, 0, false);
    // Rear 1F tiled eaves
    addMesh(new THREE.BoxGeometry(14.7, 0.16, 1.15), this.kawaraRoofMat, cx, 3.44, minZ - 0.3, -0.26, 0, 0);
    // West & East 1F tiled skirt roofs tucked cleanly between front & rear eaves (zero corner protrusion!)
    addMesh(new THREE.BoxGeometry(1.62, 0.16, 9.5), this.kawaraRoofMat, minX + 0.48, 3.39, -0.2, 0, 0, 0.24);
    addMesh(new THREE.BoxGeometry(0.09, 0.09, 9.52), darkTimberMat, minX - 0.31, 3.19, -0.2, 0, 0, 0, false);
    addMesh(new THREE.BoxGeometry(1.56, 0.16, 9.5), this.kawaraRoofMat, maxX - 0.45, 3.39, -0.2, 0, 0, -0.24);
    addMesh(new THREE.BoxGeometry(0.09, 0.09, 9.52), darkTimberMat, maxX + 0.31, 3.2, -0.2, 0, 0, 0, false);

    // 3B. 2F Front-Facing Traditional Gable Roof (ridge runs N-S along Z, slopes shed West & East!)
    const roofBaseY = 6.26;
    const roofPeakH = 2.08;
    const halfSpanX = uW * 0.5 + 0.85; // 6.8 m half-span with generous Japanese eaves
    const slopeLen = Math.hypot(halfSpanX, roofPeakH);
    const slopeAng = Math.atan2(roofPeakH, halfSpanX);
    const roofLenZ = uD + 1.25; // 9.7 m

    // West slope & East slope
    addMesh(
      new THREE.BoxGeometry(slopeLen, 0.18, roofLenZ),
      this.kawaraRoofMat,
      uCx - halfSpanX * 0.5,
      roofBaseY + roofPeakH * 0.5,
      uCz,
      0,
      0,
      slopeAng
    );
    addMesh(
      new THREE.BoxGeometry(slopeLen, 0.18, roofLenZ),
      this.kawaraRoofMat,
      uCx + halfSpanX * 0.5,
      roofBaseY + roofPeakH * 0.5,
      uCz,
      0,
      0,
      -slopeAng
    );
    // Prominent Kawara ridge cap & end finials (onigawara)
    addMesh(new THREE.BoxGeometry(0.36, 0.26, roofLenZ + 0.18), ridgeCapMat, uCx, roofBaseY + roofPeakH + 0.12, uCz);
    addMesh(new THREE.BoxGeometry(0.46, 0.36, 0.18), ridgeCapMat, uCx, roofBaseY + roofPeakH + 0.16, uCz + roofLenZ * 0.5 + 0.06);
    addMesh(new THREE.BoxGeometry(0.46, 0.36, 0.18), ridgeCapMat, uCx, roofBaseY + roofPeakH + 0.16, uCz - roofLenZ * 0.5 - 0.06);

    // Front & Rear Beige Plaster Gable Triangles + Dark-Brown Bargeboards
    const gableShape = new THREE.Shape();
    gableShape.moveTo(-uW * 0.5, 0);
    gableShape.lineTo(uW * 0.5, 0);
    gableShape.lineTo(0, roofPeakH - 0.08);
    gableShape.closePath();
    const gableGeo = new THREE.ExtrudeGeometry(gableShape, { depth: 0.22, bevelEnabled: false });
    addMesh(gableGeo, this.wallPlasterMat, uCx, roofBaseY, uMaxZ - 0.22);
    addMesh(gableGeo, this.wallPlasterMat, uCx, roofBaseY, uMinZ);

    // Front & Rear dark-brown bargeboards
    for (const bz of [uCz + roofLenZ * 0.5 - 0.04, uCz - roofLenZ * 0.5 + 0.04]) {
      addMesh(
        new THREE.BoxGeometry(slopeLen + 0.1, 0.16, 0.1),
        darkTimberMat,
        uCx - halfSpanX * 0.5,
        roofBaseY + roofPeakH * 0.5 - 0.04,
        bz,
        0,
        0,
        slopeAng
      );
      addMesh(
        new THREE.BoxGeometry(slopeLen + 0.1, 0.16, 0.1),
        darkTimberMat,
        uCx + halfSpanX * 0.5,
        roofBaseY + roofPeakH * 0.5 - 0.04,
        bz,
        0,
        0,
        -slopeAng
      );
    }

    // =========================================================================
    // 4. FRONT STOREFRONT FACADE (BLUEPRINT 2C FRONT VIEW!)
    // =========================================================================
    const shopMinX = -4.35;
    const shopMaxX = 4.65;
    const shopW = shopMaxX - shopMinX; // 9.0 m
    const shopCx = (shopMinX + shopMaxX) * 0.5; // +0.15

    // 4A. Weathered Matte Curved/Sagging Green-and-White Striped Fabric Shop Awning (Blueprint 2C Front View!)
    // Built as continuous curved catenary canvas with subtle inter-rafter billowing, rolled front lip, side flaps & weave bump
    const awningW = shopW + 0.38;
    const awningZ0 = maxZ + 0.015;
    const awningZFront = maxZ + 1.565;
    const awningY0 = 2.92;
    const awningYFrontTop = 2.505;
    const valanceBotY = 2.32;
    const rollR = 0.062;
    const segX = 48;
    const segSlope = 14;
    const segRoll = 5;
    const segVal = 4;
    const totalRows = segSlope + segRoll + segVal;

    // Sample profile helper at longitudinal fraction u in [0,1] and row index r in [0, totalRows]
    const evalAwningPoint = (u: number, r: number, inset = 0): { x: number; y: number; z: number; v: number } => {
      const x = shopCx + (u - 0.5) * awningW;
      // Subtle catenary sag between wall bar & front bar + gentle billowing between 3 internal support bays
      const bayFrac = (u * 3) % 1;
      const stripeWave = Math.sin(u * 12 * Math.PI * 2);
      const clothBillow = (tSpan: number) => {
        const s = Math.sin(tSpan * Math.PI);
        const catenary = -0.095 * Math.pow(s, 0.88);
        const baySag = -0.026 * Math.sin(bayFrac * Math.PI) * s;
        const seamRipple = 0.0045 * stripeWave * s;
        return catenary + baySag + seamRipple;
      };

      if (r <= segSlope) {
        const t = r / segSlope;
        const z = awningZ0 + (awningZFront - awningZ0) * t;
        const y = awningY0 + (awningYFrontTop - awningY0) * t + clothBillow(t) - inset;
        return { x, y, z, v: 1 - t * 0.72 };
      }
      if (r <= segSlope + segRoll) {
        const k = (r - segSlope) / segRoll;
        const ang = Math.PI * 0.5 * (1 - k); // pi/2 (up) -> 0 (forward)
        const rad = Math.max(0.015, rollR - inset);
        const cy = awningYFrontTop - rollR;
        const cz = awningZFront;
        const y = cy + Math.sin(ang) * rad;
        const z = cz + Math.cos(ang) * rad + 0.004 * Math.sin(u * 12 * Math.PI * 2) * k;
        return { x, y, z, v: 0.28 - k * 0.10 };
      }
      const kv = (r - segSlope - segRoll) / segVal;
      const zWave = 0.007 * Math.sin(u * 24 * Math.PI) * kv;
      const z = awningZFront + Math.max(0.015, rollR - inset) + zWave;
      const y = (awningYFrontTop - rollR) + (valanceBotY - (awningYFrontTop - rollR)) * kv;
      return { x, y, z, v: 0.18 - kv * 0.18 };
    };

    const buildAwningSheetGeo = (inset: number, flipWinding: boolean): THREE.BufferGeometry => {
      const positions: number[] = [];
      const uvs: number[] = [];
      const indices: number[] = [];
      const stride = segX + 1;
      for (let r = 0; r <= totalRows; r++) {
        for (let i = 0; i <= segX; i++) {
          const u = i / segX;
          const pt = evalAwningPoint(u, r, inset);
          positions.push(pt.x, pt.y, pt.z);
          uvs.push(u, pt.v);
        }
      }
      for (let r = 0; r < totalRows; r++) {
        for (let i = 0; i < segX; i++) {
          const a = r * stride + i;
          const b = a + 1;
          const c = (r + 1) * stride + i;
          const d = c + 1;
          if (!flipWinding) {
            indices.push(a, c, b, b, c, d);
          } else {
            indices.push(a, b, c, b, d, c);
          }
        }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      geo.setIndex(indices);
      geo.computeVertexNormals();
      this.extraDisposables.push(geo);
      return geo;
    };

    const awningShell = addMesh(buildAwningSheetGeo(0, false), this.awningMat, 0, 0, 0, 0, 0, 0, true);
    awningShell.userData.__skipAnimeOutline = true;

    // Dark matte canvas underside shadow lining so looking under the awning shows authentic fabric depth
    const awningUnderMat = new THREE.MeshStandardMaterial({
      color: '#343c32',
      roughness: 0.98,
      metalness: 0.0,
      side: THREE.FrontSide,
    });
    this.extraDisposables.push(awningUnderMat);
    const awningLining = addMesh(buildAwningSheetGeo(0.018, true), awningUnderMat, 0, 0, 0, 0, 0, 0, false);
    awningLining.userData.__skipAnimeOutline = true;

    // Curved fabric side gussets following the exact catenary top sag profile on left & right ends
    const sideFlapMat = makeAnimeToonMaterial({
      color: '#465445',
      ...(this.awningWeaveBumpTex ? { bumpMap: this.awningWeaveBumpTex, bumpScale: 0.042 } : {}),
      roughness: 0.96,
      metalness: 0.0,
      side: THREE.DoubleSide,
    });
    this.extraDisposables.push(sideFlapMat);
    for (const sideIdx of [0, 1]) {
      const uSide = sideIdx === 0 ? 0 : 1;
      const shape = new THREE.Shape();
      // Shape lives in local (z - awningZ0, y) plane; rotated Y by -PI/2 so +X maps to +Z
      const pWallTop = evalAwningPoint(uSide, 0, 0);
      shape.moveTo(pWallTop.z - awningZ0, pWallTop.y);
      for (let r = 1; r <= totalRows; r++) {
        const pt = evalAwningPoint(uSide, r, 0);
        shape.lineTo(pt.z - awningZ0, pt.y);
      }
      shape.lineTo(awningZFront + rollR - awningZ0, valanceBotY);
      shape.lineTo(0, 2.50);
      shape.closePath();
      const flapGeo = new THREE.ShapeGeometry(shape);
      flapGeo.rotateY(-Math.PI * 0.5);
      this.extraDisposables.push(flapGeo);
      const flap = addMesh(
        flapGeo,
        sideFlapMat,
        shopCx + (uSide - 0.5) * awningW,
        0,
        awningZ0,
        0,
        0,
        0,
        true
      );
      flap.userData.__skipAnimeOutline = true;
    }

    // Subtle dark wall-mounting aluminum batten strip & 2 intermediate under-awning rafters
    const wallBar = addMesh(
      new THREE.BoxGeometry(awningW + 0.04, 0.055, 0.045),
      metalMat,
      shopCx,
      awningY0,
      awningZ0 + 0.01,
      0,
      0,
      0,
      false
    );
    wallBar.userData.__skipAnimeOutline = true;
    for (const frac of [1 / 3, 2 / 3]) {
      const rx = shopCx + (frac - 0.5) * awningW;
      const rLen = Math.hypot(awningZFront - awningZ0, awningY0 - awningYFrontTop);
      const rafter = addMesh(
        new THREE.CylinderGeometry(0.016, 0.016, rLen, 6),
        metalMat,
        rx,
        (awningY0 + awningYFrontTop) * 0.5 - 0.095,
        (awningZ0 + awningZFront) * 0.5,
        Math.atan2(awningZFront - awningZ0, awningYFrontTop - awningY0),
        0,
        0,
        false
      );
      rafter.userData.__skipAnimeOutline = true;
    }

    // Subtle fold crease shadow strip along the rolled awning front lip following the gentle fabric wave
    const creaseGeo = new THREE.PlaneGeometry(awningW, 0.044, segX, 1);
    const cPos = creaseGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < cPos.count; i++) {
      const u = (cPos.getX(i) / awningW) + 0.5;
      cPos.setZ(i, 0.004 * Math.sin(u * 12 * Math.PI * 2));
    }
    creaseGeo.computeVertexNormals();
    this.extraDisposables.push(creaseGeo);
    const awningCrease = addMesh(
      creaseGeo,
      awningCreaseShadowMat,
      shopCx,
      2.448,
      awningZFront + rollR + 0.003,
      0,
      0,
      0,
      false
    );
    awningCrease.receiveShadow = false;
    awningCrease.userData.__skipAnimeOutline = true;

    // Realistic scalloped valance edge shadow trim matching the 12 weathered awning stripes
    if (typeof document !== 'undefined') {
      const scW = 1024;
      const scH = 64;
      const scCanvas = document.createElement('canvas');
      scCanvas.width = scW;
      scCanvas.height = scH;
      const scCtx = scCanvas.getContext('2d');
      if (scCtx) {
        scCtx.clearRect(0, 0, scW, scH);
        const stripes = 12;
        const lobes = 24; // 2 crisp scalloped lobes per awning stripe
        const stripeW = scW / stripes;
        const lobeW = scW / lobes;
        const lobeR = lobeW * 0.5;
        const lobeCy = 36;

        // Build continuous scalloped clip path
        scCtx.save();
        scCtx.beginPath();
        scCtx.moveTo(0, 0);
        scCtx.lineTo(scW, 0);
        scCtx.lineTo(scW, lobeCy);
        for (let i = lobes - 1; i >= 0; i--) {
          const cxLobe = (i + 0.5) * lobeW;
          scCtx.arc(cxLobe, lobeCy, lobeR, 0, Math.PI, false);
        }
        scCtx.closePath();
        scCtx.clip();

        // Fill alternating matte green/off-white stripes matching greenWhiteAwning
        for (let i = 0; i < stripes; i++) {
          scCtx.fillStyle = i % 2 === 0 ? '#4ca358' : '#fafaf4';
          scCtx.fillRect(i * stripeW, 0, stripeW + 1, scH);
          scCtx.fillStyle = 'rgba(32, 64, 38, 0.16)';
          scCtx.fillRect(i * stripeW, 0, 3, scH);
        }
        // Subtle darkening shadow gradient toward bottom scalloped hem
        const hemGrad = scCtx.createLinearGradient(0, 0, 0, scH);
        hemGrad.addColorStop(0.0, 'rgba(20, 26, 20, 0.28)');
        hemGrad.addColorStop(0.38, 'rgba(20, 26, 20, 0.04)');
        hemGrad.addColorStop(0.74, 'rgba(18, 24, 18, 0.20)');
        hemGrad.addColorStop(1.0, 'rgba(14, 18, 14, 0.48)');
        scCtx.fillStyle = hemGrad;
        scCtx.fillRect(0, 0, scW, scH);
        scCtx.restore();

        // Crisp dark woven piping / shadow trim stroke along the scalloped lower edge
        scCtx.beginPath();
        scCtx.moveTo(0, lobeCy);
        for (let i = 0; i < lobes; i++) {
          const cxLobe = (i + 0.5) * lobeW;
          scCtx.arc(cxLobe, lobeCy, lobeR - 1.5, Math.PI, 0, true);
        }
        scCtx.strokeStyle = 'rgba(24, 30, 22, 0.84)';
        scCtx.lineWidth = 5;
        scCtx.stroke();

        // Fine inner stitch line slightly above the piping
        scCtx.beginPath();
        scCtx.moveTo(0, lobeCy - 4);
        for (let i = 0; i < lobes; i++) {
          const cxLobe = (i + 0.5) * lobeW;
          scCtx.arc(cxLobe, lobeCy - 4, lobeR - 7, Math.PI, 0, true);
        }
        scCtx.strokeStyle = 'rgba(22, 28, 20, 0.36)';
        scCtx.lineWidth = 1.6;
        scCtx.stroke();

        const scallopTex = new THREE.CanvasTexture(scCanvas);
        scallopTex.colorSpace = THREE.SRGBColorSpace;
        scallopTex.wrapS = THREE.ClampToEdgeWrapping;
        scallopTex.wrapT = THREE.ClampToEdgeWrapping;
        if (this.quality === 'high') scallopTex.anisotropy = 8;
        scallopTex.needsUpdate = true;

        const scallopMat = makeAnimeToonMaterial({
          color: '#869081',
          map: scallopTex,
          ...(this.awningWeaveBumpTex ? { bumpMap: this.awningWeaveBumpTex, bumpScale: 0.040 } : {}),
          side: THREE.DoubleSide,
          roughness: 0.96,
          metalness: 0.0,
        });
        scallopMat.alphaTest = 0.45;
        scallopMat.needsUpdate = true;
        this.extraDisposables.push(scallopTex, scallopMat);

        // Softly waved scalloped hem geometry matching the valance bottom fabric ripple
        const scGeo = new THREE.PlaneGeometry(awningW, 0.165, segX, 2);
        const sPos = scGeo.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < sPos.count; i++) {
          const u = (sPos.getX(i) / awningW) + 0.5;
          const vDown = (0.0825 - sPos.getY(i)) / 0.165; // 0 top, 1 bottom
          const zRip = 0.007 * Math.sin(u * 24 * Math.PI) + 0.009 * Math.sin(u * 24 * Math.PI + 0.6) * vDown;
          sPos.setZ(i, zRip);
        }
        scGeo.computeVertexNormals();
        this.extraDisposables.push(scGeo);
        const scallopTrim = addMesh(
          scGeo,
          scallopMat,
          shopCx,
          2.242,
          awningZFront + rollR + 0.001,
          0,
          0,
          0,
          false
        );
        scallopTrim.userData.__skipAnimeOutline = true;
      }
    }

    // Sleek under-awning steel side support arms anchored flush to outer pilasters + crossbar tucked behind valance
    const armY0 = 2.28;
    const armZ0 = maxZ + 0.09;
    const armY1 = 2.48;
    const armZ1 = maxZ + 1.54;
    const armDy = armY1 - armY0;
    const armDz = armZ1 - armZ0;
    const armLen = Math.hypot(armDy, armDz);
    const armRx = Math.atan2(armDz, armDy);
    for (const ax of [shopMinX + 0.14, shopMaxX - 0.14]) {
      const arm = addMesh(
        new THREE.CylinderGeometry(0.022, 0.022, armLen, 8),
        metalMat,
        ax,
        (armY0 + armY1) * 0.5,
        (armZ0 + armZ1) * 0.5,
        armRx,
        0,
        0,
        false
      );
      arm.userData.__skipAnimeOutline = true;
      const flange = addMesh(new THREE.BoxGeometry(0.09, 0.14, 0.05), metalMat, ax, armY0, maxZ + 0.08, 0, 0, 0, false);
      flange.userData.__skipAnimeOutline = true;
    }
    const frontValanceBar = addMesh(
      new THREE.CylinderGeometry(0.02, 0.02, shopW - 0.22, 8),
      metalMat,
      shopCx,
      armY1,
      armZ1,
      0,
      0,
      Math.PI * 0.5,
      false
    );
    frontValanceBar.userData.__skipAnimeOutline = true;

    // Wooden shop signboard ("剛田商店") shifted ~1.15m leftward toward shop entrance center
    // Framed with recessed dark-wood perimeter rails & overhanging top shadow lip so it reads as aged timber
    const signX = shopCx - 1.15;
    addMesh(new THREE.BoxGeometry(3.2, 0.44, 0.09), darkTimberMat, signX, 3.24, maxZ + 1.15);
    addMesh(new THREE.PlaneGeometry(3.04, 0.34), this.signMat, signX, 3.24, maxZ + 1.199, 0, 0, 0, false);
    // Physical overhanging dark-wood top rain-cap shadow lip, bottom rail & side stiles
    addMesh(new THREE.BoxGeometry(3.26, 0.056, 0.14), darkTimberMat, signX, 3.438, maxZ + 1.175);
    addMesh(new THREE.BoxGeometry(3.22, 0.050, 0.125), darkTimberMat, signX, 3.042, maxZ + 1.168);
    addMesh(new THREE.BoxGeometry(0.09, 0.44, 0.125), darkTimberMat, signX - 1.56, 3.24, maxZ + 1.168);
    addMesh(new THREE.BoxGeometry(0.09, 0.44, 0.125), darkTimberMat, signX + 1.56, 3.24, maxZ + 1.168);
    const signLipShadowMat = new THREE.MeshBasicMaterial({
      color: '#18120c',
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    this.extraDisposables.push(signLipShadowMat);
    const signLipShadow = addMesh(new THREE.PlaneGeometry(3.04, 0.052), signLipShadowMat, signX, 3.384, maxZ + 1.202, 0, 0, 0, false);
    signLipShadow.receiveShadow = false;
    signLipShadow.userData.__skipAnimeOutline = true;
    for (const bx of [signX - 1.05, signX + 1.05]) {
      addMesh(new THREE.BoxGeometry(0.08, 0.08, 0.28), darkTimberMat, bx, 3.3, maxZ + 0.98, 0, 0, 0, false);
    }

    // 4B. Wide Wooden-Framed Sliding Glass Storefront Doors + Deep Shaded 3D Shop Interior!
    // 4-sided hollow outer frame (NO solid cover blocking the 3D interior!)
    addMesh(new THREE.BoxGeometry(0.14, 2.48, 0.18), darkTimberMat, shopMinX + 0.07, 1.38, maxZ + 0.04, 0, 0, 0, false);
    addMesh(new THREE.BoxGeometry(0.14, 2.48, 0.18), darkTimberMat, shopMaxX - 0.07, 1.38, maxZ + 0.04, 0, 0, 0, false);
    addMesh(new THREE.BoxGeometry(shopW, 0.14, 0.18), darkTimberMat, shopCx, 2.55, maxZ + 0.04, 0, 0, 0, false);
    addMesh(new THREE.BoxGeometry(shopW, 0.10, 0.18), darkTimberMat, shopCx, 0.22, maxZ + 0.04, 0, 0, 0, false);

    // Shaded warm-umber shop interior back wall, floor & ceiling recessed deep at z = maxZ - 0.88!
    const alcoveBackZ = maxZ - 0.88;
    const alcoveMidZ = maxZ - 0.44;
    const shopBack = addMesh(new THREE.BoxGeometry(shopW - 0.16, 2.34, 0.05), shopBackWallMat, shopCx, 1.40, alcoveBackZ, 0, 0, 0, false);
    shopBack.userData.__skipAnimeOutline = true;
    addMesh(new THREE.BoxGeometry(shopW - 0.16, 0.06, 0.92), shopShelfWoodMat, shopCx, 0.29, alcoveMidZ, 0, 0, 0, false);
    const shopCeil = addMesh(new THREE.BoxGeometry(shopW - 0.16, 0.05, 0.92), shopCeilMat, shopCx, 2.52, alcoveMidZ, 0, 0, 0, false);
    shopCeil.userData.__skipAnimeOutline = true;
    // Softly recessed overhead fluorescent showcase tube (toned down to avoid harsh reflections)
    const shopTubeMat = new THREE.MeshStandardMaterial({
      color: '#cbc0a6',
      emissive: new THREE.Color('#c8ae76'),
      emissiveIntensity: 0.18,
      roughness: 0.52,
    });
    const shopTube = addMesh(new THREE.BoxGeometry(shopW - 1.2, 0.038, 0.055), shopTubeMat, shopCx, 2.46, maxZ - 0.58, 0, 0, 0, false);
    shopTube.userData.__skipAnimeOutline = true;

    // Dark side-jamb occlusion walls inside the recessed showcase alcove so outer bays read with deep shadow
    const alcoveSideGeo = new THREE.BoxGeometry(0.04, 2.28, 0.90);
    const leftSideWall = addMesh(alcoveSideGeo, shopShadowBandMat, shopMinX + 0.10, 1.40, alcoveMidZ, 0, 0, 0, false);
    const rightSideWall = addMesh(alcoveSideGeo, shopShadowBandMat, shopMaxX - 0.10, 1.40, alcoveMidZ, 0, 0, 0, false);
    leftSideWall.userData.__skipAnimeOutline = true;
    rightSideWall.userData.__skipAnimeOutline = true;

    // Realistic lived-in Japanese grocery goods: deep matte pantry tones + dark glass bottles + subtle labels
    const dispMats = [
      '#7b352a', // deep terracotta
      '#8c6228', // dark amber-ochre
      '#2b3f56', // deep navy
      '#45583c', // muted olive
      '#78432a', // burnt sienna
      '#543943', // dark plum-brown
      '#3b4039', // aged tea charcoal
      '#947542', // kraft mustard
    ].map((hex) => new THREE.MeshStandardMaterial({ color: hex, roughness: 0.72 }));
    const bottleMats = [
      new THREE.MeshStandardMaterial({ color: '#4c2612', roughness: 0.22, metalness: 0.12 }), // amber glass
      new THREE.MeshStandardMaterial({ color: '#243c23', roughness: 0.24, metalness: 0.10 }), // olive glass
      new THREE.MeshStandardMaterial({ color: '#1f364c', roughness: 0.24, metalness: 0.10 }), // cobalt slate
      new THREE.MeshStandardMaterial({ color: '#1c3e26', roughness: 0.20, metalness: 0.12 }), // emerald tea/sake
    ];
    const rearGoodsMat = new THREE.MeshStandardMaterial({ color: '#211a14', roughness: 0.94 });
    const rearGoodsMidMat = new THREE.MeshStandardMaterial({ color: '#2d231b', roughness: 0.92 });
    const labelCreamMat = new THREE.MeshStandardMaterial({ color: '#bfb59f', roughness: 0.80 });
    const labelAccentMat = new THREE.MeshStandardMaterial({ color: '#944132', roughness: 0.76 });
    const labelNavyMat = new THREE.MeshStandardMaterial({ color: '#334d64', roughness: 0.76 });
    const labelGoldMat = new THREE.MeshStandardMaterial({ color: '#9c7e42', roughness: 0.62, metalness: 0.25 });
    const canMetalMat = new THREE.MeshStandardMaterial({ color: '#8f9396', roughness: 0.42, metalness: 0.56 });
    const capDarkMat = new THREE.MeshStandardMaterial({ color: '#3a322b', roughness: 0.52, metalness: 0.30 });
    const capBrassMat = new THREE.MeshStandardMaterial({ color: '#927848', roughness: 0.46, metalness: 0.38 });
    const priceRailMat = new THREE.MeshStandardMaterial({ color: '#8c8475', roughness: 0.58, metalness: 0.22 });
    const priceTagMat = new THREE.MeshStandardMaterial({ color: '#c4baa4', roughness: 0.82 });
    const saleTagMat = new THREE.MeshStandardMaterial({ color: '#a8533f', roughness: 0.78 });

    // Rounded-shoulder LatheGeometry bottles (tall slim beverage bottle + classic soy/sauce bottle)
    const slimBottlePts = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.036, 0.0),
      new THREE.Vector2(0.039, 0.012),
      new THREE.Vector2(0.039, 0.148),
      new THREE.Vector2(0.035, 0.178),
      new THREE.Vector2(0.025, 0.208),
      new THREE.Vector2(0.016, 0.236),
      new THREE.Vector2(0.015, 0.272),
      new THREE.Vector2(0.019, 0.280),
      new THREE.Vector2(0.016, 0.292),
      new THREE.Vector2(0.0, 0.292),
    ];
    const tallBottleGeo = new THREE.LatheGeometry(slimBottlePts, 10);
    const chubbyBottlePts = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.044, 0.0),
      new THREE.Vector2(0.047, 0.012),
      new THREE.Vector2(0.047, 0.118),
      new THREE.Vector2(0.042, 0.148),
      new THREE.Vector2(0.027, 0.174),
      new THREE.Vector2(0.018, 0.198),
      new THREE.Vector2(0.018, 0.224),
      new THREE.Vector2(0.021, 0.232),
      new THREE.Vector2(0.017, 0.240),
      new THREE.Vector2(0.0, 0.240),
    ];
    const chubbyBottleGeo = new THREE.LatheGeometry(chubbyBottlePts, 10);
    const bottleCapGeo = new THREE.CylinderGeometry(0.017, 0.018, 0.022, 10);
    const tallLblGeo = new THREE.CylinderGeometry(0.0405, 0.0405, 0.068, 10);
    const tallNeckFoilGeo = new THREE.CylinderGeometry(0.0175, 0.020, 0.032, 10);
    const chubbyLblGeo = new THREE.CylinderGeometry(0.0485, 0.0485, 0.056, 10);

    const canBodyGeo = new THREE.CylinderGeometry(0.034, 0.034, 0.096, 10);
    const canRimGeo = new THREE.CylinderGeometry(0.0355, 0.0355, 0.010, 10);
    const canLblGeo = new THREE.CylinderGeometry(0.035, 0.035, 0.056, 10);
    const snackBotGeo = new THREE.BoxGeometry(0.185, 0.115, 0.125);
    const snackTopGeo = new THREE.BoxGeometry(0.165, 0.105, 0.112);
    const snackLblGeo = new THREE.BoxGeometry(0.14, 0.032, 0.128);
    const snackTopLblGeo = new THREE.BoxGeometry(0.122, 0.030, 0.116);
    const boxGeo = new THREE.BoxGeometry(0.19, 0.22, 0.13);
    const slimBoxGeo = new THREE.BoxGeometry(0.14, 0.25, 0.12);
    const tallBoxGeo = new THREE.BoxGeometry(0.17, 0.28, 0.13);
    const rearBoxGeo = new THREE.BoxGeometry(0.19, 0.23, 0.12);
    const rearBottleGeo = new THREE.CylinderGeometry(0.034, 0.038, 0.25, 6);
    const lblBandGeo = new THREE.BoxGeometry(0.13, 0.038, 0.134);
    const lblTrimGeo = new THREE.BoxGeometry(0.11, 0.016, 0.136);
    const shelfGeo = new THREE.BoxGeometry(shopW - 0.34, 0.042, 0.48);
    const railGeo = new THREE.BoxGeometry(shopW - 0.34, 0.026, 0.026);
    const priceStripGeo = new THREE.BoxGeometry(shopW - 0.36, 0.016, 0.010);
    const priceCardGeo = new THREE.BoxGeometry(0.058, 0.015, 0.008);
    const shelfShadowBackGeo = new THREE.BoxGeometry(shopW - 0.26, 0.28, 0.02);
    const shelfShadowSoffitGeo = new THREE.BoxGeometry(shopW - 0.34, 0.022, 0.34);

    const shelfZ = maxZ - 0.56;
    const uprightXs = [shopMinX + 0.22, -2.1, 0.15, 2.4, shopMaxX - 0.22];
    // Vertical shelf bay uprights for grounded cabinet depth
    for (const sx of uprightXs) {
      const upright = addMesh(new THREE.BoxGeometry(0.055, 2.15, 0.48), shopShelfWoodMat, sx, 1.38, shelfZ, 0, 0, 0, false);
      upright.userData.__skipAnimeOutline = true;
    }

    for (let si = 0; si < 3; si++) {
      const shelfY = [0.84, 1.36, 1.88][si];
      const boardTopY = shelfY + 0.021;
      const sBoard = addMesh(shelfGeo, shopShelfWoodMat, shopCx, shelfY, shelfZ, 0, 0, 0, false);
      sBoard.userData.__skipAnimeOutline = true;
      // Dark under-shelf shadow soffit + rear-wall occlusion band so depth darkens strongly behind front row
      const sSoffit = addMesh(shelfShadowSoffitGeo, shopShadowBandMat, shopCx, shelfY - 0.030, shelfZ - 0.08, 0, 0, 0, false);
      const sBackShade = addMesh(shelfShadowBackGeo, shopShadowBandMat, shopCx, shelfY - 0.13, alcoveBackZ + 0.036, 0, 0, 0, false);
      sSoffit.userData.__skipAnimeOutline = true;
      sBackShade.userData.__skipAnimeOutline = true;
      // Dark timber lip + slim metal price-rail channel
      const sRail = addMesh(railGeo, darkTimberMat, shopCx, shelfY - 0.008, shelfZ + 0.236, 0, 0, 0, false);
      const sPriceRail = addMesh(priceStripGeo, priceRailMat, shopCx, shelfY - 0.004, shelfZ + 0.252, 0, 0, 0, false);
      sRail.userData.__skipAnimeOutline = true;
      sPriceRail.userData.__skipAnimeOutline = true;

      // Populate each bay cleanly between uprights so goods never clip wood dividers
      for (let bi = 0; bi < uprightXs.length - 1; bi++) {
        const bayL = uprightXs[bi] + 0.18;
        const bayR = uprightXs[bi + 1] - 0.18;
        const count = bi === 1 || bi === 2 ? 6 : 5;
        const step = (bayR - bayL) / (count - 1);
        for (let ii = 0; ii < count; ii++) {
          const seed = si * 31 + bi * 13 + ii * 7;
          const jitterX = (((seed * 17) % 11) - 5) * 0.005;
          const gx = bayL + ii * step + jitterX;
          const gz = shelfZ + 0.055 + (((seed * 23) % 7) - 3) * 0.010;
          const kind = (si + bi * 2 + ii) % 5;
          const rotY = (((seed * 19) % 9) - 4) * 0.025;

          // Subtle price card snapped onto the front rail under most items
          if (seed % 3 !== 0) {
            const pCard = addMesh(
              priceCardGeo,
              seed % 7 === 0 ? saleTagMat : priceTagMat,
              gx,
              shelfY - 0.004,
              shelfZ + 0.259,
              0,
              0,
              0,
              false
            );
            pCard.userData.__skipAnimeOutline = true;
          }

          // Multi-layered darkened rear-row silhouette stock behind the front row for deep interior shadow
          const rMat = seed % 2 === 0 ? rearGoodsMat : rearGoodsMidMat;
          if ((seed + bi) % 3 === 0) {
            const rb = addMesh(rearBottleGeo, rMat, gx - 0.04, boardTopY + 0.125, shelfZ - 0.15, 0, 0, 0, false);
            const rb2 = addMesh(rearBottleGeo, rearGoodsMat, gx + 0.04, boardTopY + 0.125, shelfZ - 0.21, 0, 0, 0, false);
            rb.userData.__skipAnimeOutline = true;
            rb2.userData.__skipAnimeOutline = true;
          } else {
            const rBox = addMesh(rearBoxGeo, rMat, gx + 0.02, boardTopY + 0.115, shelfZ - 0.16, 0, -rotY * 0.5, 0, false);
            rBox.userData.__skipAnimeOutline = true;
          }

          if (kind === 0) {
            // Pair of slim tall rounded-shoulder beverage bottles (tea/sake/soda) with neck foil & paper label
            const bMat = bottleMats[(seed + bi) % bottleMats.length];
            const bMat2 = bottleMats[(seed + bi + 1) % bottleMats.length];
            const cMat = seed % 2 === 0 ? capDarkMat : capBrassMat;
            const bOffsets = ii % 2 === 0 ? [-0.045, 0.045] : [0];
            bOffsets.forEach((dx, bIdx) => {
              const bm = bIdx === 0 ? bMat : bMat2;
              const bx = gx + dx;
              const bz = gz + (bIdx === 1 ? -0.028 : 0);
              const body = addMesh(tallBottleGeo, bm, bx, boardTopY, bz, 0, 0, 0, false);
              const cap = addMesh(bottleCapGeo, cMat, bx, boardTopY + 0.292, bz, 0, 0, 0, false);
              const lbl = addMesh(tallLblGeo, bIdx === 0 ? labelCreamMat : labelAccentMat, bx, boardTopY + 0.095, bz, 0, 0, 0, false);
              const foil = addMesh(tallNeckFoilGeo, bIdx === 0 ? labelGoldMat : capDarkMat, bx, boardTopY + 0.258, bz, 0, 0, 0, false);
              body.userData.__skipAnimeOutline = true;
              cap.userData.__skipAnimeOutline = true;
              lbl.userData.__skipAnimeOutline = true;
              foil.userData.__skipAnimeOutline = true;
            });
          } else if (kind === 1) {
            // Canned goods pyramid (6-can triangular stack with metallic rim lids & wrap labels)
            const gMat = dispMats[seed % dispMats.length];
            const lMat = seed % 2 === 0 ? labelCreamMat : labelGoldMat;
            const canCoords: Array<[number, number]> = [
              [-0.072, 0], [0, 0], [0.072, 0],
              [-0.036, 0.098], [0.036, 0.098],
              [0, 0.196],
            ];
            for (const [cxOff, cyOff] of canCoords) {
              const can = addMesh(canBodyGeo, gMat, gx + cxOff, boardTopY + 0.048 + cyOff, gz, 0, 0, 0, false);
              const rimT = addMesh(canRimGeo, canMetalMat, gx + cxOff, boardTopY + 0.094 + cyOff, gz, 0, 0, 0, false);
              const clbl = addMesh(canLblGeo, lMat, gx + cxOff, boardTopY + 0.048 + cyOff, gz, 0, 0, 0, false);
              can.userData.__skipAnimeOutline = true;
              rimT.userData.__skipAnimeOutline = true;
              clbl.userData.__skipAnimeOutline = true;
            }
          } else if (kind === 2) {
            // Stacked snack / biscuit boxes (2-high slightly offset realistic shelf stack)
            const gMat = dispMats[(seed + 2) % dispMats.length];
            const gMatTop = dispMats[(seed + 4) % dispMats.length];
            const botBox = addMesh(snackBotGeo, gMat, gx, boardTopY + 0.058, gz, 0, rotY, 0, false);
            const botLbl = addMesh(snackLblGeo, labelCreamMat, gx, boardTopY + 0.062, gz, 0, rotY, 0, false);
            const topBox = addMesh(snackTopGeo, gMatTop, gx + 0.008, boardTopY + 0.168, gz - 0.006, 0, -rotY * 1.4, 0, false);
            const topLbl = addMesh(snackTopLblGeo, labelAccentMat, gx + 0.008, boardTopY + 0.172, gz - 0.006, 0, -rotY * 1.4, 0, false);
            botBox.userData.__skipAnimeOutline = true;
            botLbl.userData.__skipAnimeOutline = true;
            topBox.userData.__skipAnimeOutline = true;
            topLbl.userData.__skipAnimeOutline = true;
          } else if (kind === 3) {
            // Classic rounded-shoulder chubby soy-sauce / oil bottle
            const bMat = bottleMats[(seed + 2) % bottleMats.length];
            const body = addMesh(chubbyBottleGeo, bMat, gx, boardTopY, gz, 0, 0, 0, false);
            const cap = addMesh(bottleCapGeo, seed % 3 === 0 ? capBrassMat : labelAccentMat, gx, boardTopY + 0.240, gz, 0, 0, 0, false);
            const lbl = addMesh(chubbyLblGeo, labelCreamMat, gx, boardTopY + 0.076, gz, 0, 0, 0, false);
            body.userData.__skipAnimeOutline = true;
            cap.userData.__skipAnimeOutline = true;
            lbl.userData.__skipAnimeOutline = true;
          } else {
            // Varied grocery boxes (standard / slim / tall) with smaller crisp dual-tone label band
            const gMat = dispMats[(seed + si * 3) % dispMats.length];
            const useTall = ii % 2 === 0;
            const useSlim = !useTall && bi % 2 === 1;
            const gGeo = useTall ? tallBoxGeo : useSlim ? slimBoxGeo : boxGeo;
            const bH = useTall ? 0.28 : useSlim ? 0.25 : 0.22;
            const bMesh = addMesh(gGeo, gMat, gx, boardTopY + bH * 0.5, gz, 0, rotY, 0, false);
            const lMesh = addMesh(lblBandGeo, labelCreamMat, gx, boardTopY + bH * 0.56, gz, 0, rotY, 0, false);
            const aMesh = addMesh(
              lblTrimGeo,
              seed % 2 === 0 ? labelAccentMat : labelNavyMat,
              gx,
              boardTopY + bH * 0.56 - 0.028,
              gz,
              0,
              rotY,
              0,
              false
            );
            const sScaleX = useSlim ? 0.72 : useTall ? 0.88 : 0.96;
            const sScaleZ = useSlim ? 0.92 : 1.0;
            lMesh.scale.set(sScaleX, 1, sScaleZ);
            aMesh.scale.set(sScaleX, 1, sScaleZ);
            bMesh.userData.__skipAnimeOutline = true;
            lMesh.userData.__skipAnimeOutline = true;
            aMesh.userData.__skipAnimeOutline = true;
          }
        }
      }
    }
    // Top-shelf wall shadow band directly beneath shop ceiling
    const topShadeBand = addMesh(shelfShadowBackGeo, shopShadowBandMat, shopCx, 2.38, alcoveBackZ + 0.036, 0, 0, 0, false);
    topShadeBand.userData.__skipAnimeOutline = true;

    // Clean, glare-free storefront plate glass (replaces harsh diagonal-streak mats.showcaseGlass())
    let cleanShopGlassTex: THREE.CanvasTexture | null = null;
    if (typeof document !== 'undefined') {
      const gc = document.createElement('canvas');
      gc.width = 512;
      gc.height = 256;
      const gCtx = gc.getContext('2d');
      if (gCtx) {
        gCtx.clearRect(0, 0, 512, 256);
        // Barely-there cool tinted plate glass film
        gCtx.fillStyle = 'rgba(182, 210, 224, 0.09)';
        gCtx.fillRect(0, 0, 512, 256);
        // Soft awning overhang shadow gradient darkening the top portion of the storefront glass
        const topShad = gCtx.createLinearGradient(0, 0, 0, 96);
        topShad.addColorStop(0.0, 'rgba(16, 20, 18, 0.34)');
        topShad.addColorStop(0.55, 'rgba(18, 22, 20, 0.14)');
        topShad.addColorStop(1.0, 'rgba(18, 22, 20, 0.0)');
        gCtx.fillStyle = topShad;
        gCtx.fillRect(0, 0, 512, 96);
        // Ultra-subtle feathered sky-sheen reflection (low alpha, no harsh painted diagonal white stripes)
        const sheen = gCtx.createLinearGradient(0, 0, 512, 256);
        sheen.addColorStop(0.0, 'rgba(225, 240, 250, 0.04)');
        sheen.addColorStop(0.28, 'rgba(230, 244, 255, 0.08)');
        sheen.addColorStop(0.45, 'rgba(230, 244, 255, 0.0)');
        sheen.addColorStop(0.76, 'rgba(225, 240, 250, 0.05)');
        sheen.addColorStop(1.0, 'rgba(225, 240, 250, 0.0)');
        gCtx.fillStyle = sheen;
        gCtx.fillRect(0, 0, 512, 256);
        // Subtle lower street-dust haze near the cedar kickpanel
        const botHaze = gCtx.createLinearGradient(0, 210, 0, 256);
        botHaze.addColorStop(0.0, 'rgba(120, 114, 102, 0.0)');
        botHaze.addColorStop(1.0, 'rgba(92, 86, 76, 0.16)');
        gCtx.fillStyle = botHaze;
        gCtx.fillRect(0, 210, 512, 46);
        cleanShopGlassTex = new THREE.CanvasTexture(gc);
        cleanShopGlassTex.colorSpace = THREE.SRGBColorSpace;
        cleanShopGlassTex.wrapS = THREE.ClampToEdgeWrapping;
        cleanShopGlassTex.wrapT = THREE.ClampToEdgeWrapping;
        cleanShopGlassTex.needsUpdate = true;
        this.extraDisposables.push(cleanShopGlassTex);
      }
    }
    const cleanShopGlassMat = new THREE.MeshPhysicalMaterial({
      color: '#ffffff',
      ...(cleanShopGlassTex ? { map: cleanShopGlassTex } : {}),
      roughness: 0.22,
      metalness: 0.08,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
      clearcoat: 0.30,
      clearcoatRoughness: 0.26,
      envMapIntensity: 0.32,
    });
    this.extraDisposables.push(
      cleanShopGlassMat,
      shopTubeMat,
      rearGoodsMidMat,
      labelGoldMat,
      canMetalMat,
      tallBottleGeo,
      chubbyBottleGeo,
      canBodyGeo,
      canRimGeo,
      canLblGeo,
      snackBotGeo,
      snackTopGeo,
      snackLblGeo,
      snackTopLblGeo,
      rearBottleGeo,
      tallLblGeo,
      tallNeckFoilGeo,
      chubbyLblGeo
    );
    const clearShopGlass = new THREE.Mesh(
      new THREE.PlaneGeometry(shopW - 0.22, 2.24),
      cleanShopGlassMat
    );
    clearShopGlass.position.set(shopCx, 1.40, maxZ + 0.10);
    clearShopGlass.castShadow = false;
    clearShopGlass.receiveShadow = false;
    clearShopGlass.renderOrder = 3;
    clearShopGlass.userData.__skipAnimeOutline = true;
    this.group.add(clearShopGlass);
    void glassMat;
    void mats;
    for (const mx of [-2.85, -1.1, 0.65, 2.4, 4.15]) {
      addMesh(new THREE.BoxGeometry(0.08, 2.34, 0.10), weatheredCedarMat, mx, 1.38, maxZ + 0.11, 0, 0, 0, false);
    }
    // Weathered warm dark-cedar storefront kickpanel (#6b5138, r=0.88) with dark sill cap, bottom splash trim & plank seams
    addMesh(new THREE.BoxGeometry(shopW - 0.18, 0.42, 0.09), weatheredCedarMat, shopCx, 0.44, maxZ + 0.11, 0, 0, 0, false);
    const kickCap = addMesh(new THREE.BoxGeometry(shopW - 0.16, 0.042, 0.115), darkTimberMat, shopCx, 0.655, maxZ + 0.115, 0, 0, 0, false);
    const kickBase = addMesh(new THREE.BoxGeometry(shopW - 0.16, 0.055, 0.11), darkTimberMat, shopCx, 0.255, maxZ + 0.112, 0, 0, 0, false);
    kickCap.userData.__skipAnimeOutline = true;
    kickBase.userData.__skipAnimeOutline = true;
    for (let px = shopMinX + 0.65; px < shopMaxX - 0.35; px += 0.55) {
      const seam = addMesh(new THREE.BoxGeometry(0.014, 0.36, 0.012), darkTimberMat, px, 0.45, maxZ + 0.156, 0, 0, 0, false);
      seam.userData.__skipAnimeOutline = true;
    }

    // 4C. Animated Front Rolling Shutter over main shop entry bay (x = -1.8, width 3.6 m)
    const shutterW = 3.6;
    const shutterH = 2.34;
    const shutterX = -1.8;
    // Grounded weathered concrete threshold bar beneath shutter & side guide tracks
    addMesh(new THREE.BoxGeometry(shutterW + 0.22, 0.12, 0.20), plinthConcreteMat, shutterX, 0.14, maxZ + 0.14, 0, 0, 0, false);
    addMesh(new THREE.BoxGeometry(shutterW + 0.22, 0.24, 0.26), metalMat, shutterX, 2.6, maxZ + 0.14);
    // Anodized steel side guide tracks framing the rolling shutter
    for (const sx of [shutterX - shutterW * 0.5 - 0.03, shutterX + shutterW * 0.5 + 0.03]) {
      addMesh(new THREE.BoxGeometry(0.065, shutterH, 0.10), metalMat, sx, 1.36, maxZ + 0.14, 0, 0, 0, false);
    }
    this.shutterMesh = addMesh(
      new THREE.BoxGeometry(shutterW, shutterH, 0.07),
      this.shutterMat,
      shutterX,
      1.36,
      maxZ + 0.15
    );

    // Attach realistic rolling shutter hardware directly to shutterMesh so it moves seamlessly with open/close animation
    const addShutterPart = (
      geo: THREE.BufferGeometry,
      mat: THREE.Material,
      x: number,
      y: number,
      z: number,
      rx = 0
    ) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      if (rx !== 0) m.rotation.x = rx;
      m.castShadow = false;
      m.receiveShadow = true;
      m.userData.__skipAnimeOutline = true;
      this.shutterMesh.add(m);
      return m;
    };
    const shBotY = -shutterH * 0.5;
    // 1) Dark rubber bottom weather gasket strip sealing flush against the concrete threshold
    addShutterPart(new THREE.BoxGeometry(shutterW, 0.044, 0.094), shutterRubberMat, 0, shBotY + 0.022, 0.005);
    // 2) Reinforced painted-steel bottom rail & crisp front L-lip ridge
    addShutterPart(new THREE.BoxGeometry(shutterW - 0.01, 0.115, 0.088), shutterBottomRailMat, 0, shBotY + 0.098, 0.004);
    addShutterPart(new THREE.BoxGeometry(shutterW - 0.02, 0.020, 0.022), shutterHandleMat, 0, shBotY + 0.150, 0.048);
    // 3) Recessed center anodized steel lift handle / pull bar
    const handleY = shBotY + 0.34;
    addShutterPart(new THREE.BoxGeometry(0.48, 0.135, 0.018), shutterBottomRailMat, 0, handleY, 0.039);
    addShutterPart(new THREE.BoxGeometry(0.39, 0.082, 0.022), shutterRecessMat, 0, handleY, 0.041);
    addShutterPart(new THREE.BoxGeometry(0.36, 0.024, 0.024), shutterHandleMat, 0, handleY + 0.012, 0.052);
    for (const rxRivet of [-0.215, 0.215]) {
      addShutterPart(new THREE.CylinderGeometry(0.009, 0.009, 0.024, 8), shutterHandleMat, rxRivet, handleY, 0.045, Math.PI * 0.5);
    }
    // 4) Twin small keyed lock cylinders near left/right side edges
    const lockOffsetX = shutterW * 0.5 - 0.34;
    for (const lx of [-lockOffsetX, lockOffsetX]) {
      addShutterPart(new THREE.BoxGeometry(0.115, 0.090, 0.018), shutterBottomRailMat, lx, handleY, 0.038);
      addShutterPart(new THREE.CylinderGeometry(0.025, 0.025, 0.022, 12), shutterHandleMat, lx, handleY, 0.046, Math.PI * 0.5);
      addShutterPart(new THREE.CylinderGeometry(0.016, 0.016, 0.024, 12), shutterLockBrassMat, lx, handleY, 0.048, Math.PI * 0.5);
      addShutterPart(new THREE.BoxGeometry(0.005, 0.020, 0.026), shutterKeyslotMat, lx, handleY, 0.049);
    }

    // 4D. Outdoor Wooden Produce & Snack Display Stand on Right Side of Storefront (Blueprint 2C Front View!)
    // Positioned at x: 1.9..4.3 so it never blocks the shutter entry at x = -1.8!
    const standX = 3.15;
    const standZ = maxZ + 0.56;
    const standAo = addMesh(new THREE.PlaneGeometry(2.58, 0.86), propAoMat, standX, 0.085, standZ, -Math.PI * 0.5, 0, 0, false);
    standAo.receiveShadow = false;
    standAo.userData.__skipAnimeOutline = true;
    addMesh(new THREE.BoxGeometry(2.35, 0.78, 0.64), lightWoodMat, standX, 0.47, standZ);
    addMesh(new THREE.BoxGeometry(2.42, 0.06, 0.7), darkTimberMat, standX, 0.87, standZ);
    // Slanted top produce bins with colorful 3D fruit & snack boxes
    const produceCols = ['#e6543c', '#f5b836', '#5cb456', '#f28238', '#d94862', '#649ed6'];
    for (let b = 0; b < 5; b++) {
      const bx = standX - 0.9 + b * 0.45;
      addMesh(new THREE.BoxGeometry(0.38, 0.16, 0.52), this.crateMat, bx, 0.96, standZ, 0.16, 0, 0);
      const pMat = new THREE.MeshStandardMaterial({ color: produceCols[b % produceCols.length], roughness: 0.55 });
      for (let k = 0; k < 3; k++) {
        addMesh(new THREE.SphereGeometry(0.075, 8, 8), pMat, bx - 0.08 + k * 0.08, 1.06, standZ + (k % 2 ? 0.08 : -0.06), 0, 0, 0, false);
      }
    }
    addCollider(standX - 1.22, standX + 1.22, 0, 1.2, maxZ + 0.14, maxZ + 0.94);

    // Helper wrapping buildSlattedDeliveryCrate so slats use weathered aged cedar (#8e6f4a, r=0.90)
    // and bottles use deep dark-emerald beer/ramune glass (#1e4527, r=0.18, m=0.08) with tiny caps
    const buildWeatheredCrate = (crateHex: number, size: number): THREE.Group => {
      const crate = buildSlattedDeliveryCrate(crateHex, size);
      const replaced = new Set<THREE.Material>();
      crate.traverse((child) => {
        if (!(child instanceof THREE.Mesh)) return;
        const oldMat = child.material;
        if (child.geometry instanceof THREE.LatheGeometry) {
          child.material = emeraldBottleMat;
          child.castShadow = false;
        } else if (child.geometry instanceof THREE.CylinderGeometry) {
          child.material = bottleCapMat;
          child.scale.set(0.86, 0.72, 0.86);
          child.position.y -= 0.004;
          child.castShadow = false;
        } else if (oldMat instanceof THREE.MeshStandardMaterial) {
          child.material = oldMat.color.getHex() === 0x8a6134 ? weatheredCrateDarkWoodMat : weatheredCrateWoodMat;
        }
        if (oldMat instanceof THREE.Material && oldMat !== child.material) {
          replaced.add(oldMat);
        }
      });
      for (const m of replaced) m.dispose();
      return crate;
    };

    // Left corner slatted delivery crates (clear of the shutter entry!)
    const crateAo = addMesh(new THREE.PlaneGeometry(0.76, 0.76), propAoMat, -4.35, 0.085, maxZ + 0.56, -Math.PI * 0.5, 0, 0, false);
    crateAo.receiveShadow = false;
    crateAo.userData.__skipAnimeOutline = true;
    const extCrate1 = buildWeatheredCrate(0x8e6f4a, 0.56);
    extCrate1.position.set(-4.35, 0.08, maxZ + 0.56);
    extCrate1.rotation.y = 0.05;
    this.group.add(extCrate1);
    const extCrate2 = buildWeatheredCrate(0x8e6f4a, 0.56);
    extCrate2.position.set(-4.34, 0.6, maxZ + 0.55);
    extCrate2.rotation.y = -0.04;
    this.group.add(extCrate2);
    addCollider(-4.72, -3.96, 0, 1.18, maxZ + 0.22, maxZ + 0.9);

    // 4E. Right-Side Front Residential Entrance Door (Blueprint 2C Front View!)
    const frontResDoorX = 7.15;
    const stepAo = addMesh(new THREE.PlaneGeometry(1.76, 0.88), propAoMat, frontResDoorX, 0.085, maxZ + 0.40, -Math.PI * 0.5, 0, 0, false);
    stepAo.receiveShadow = false;
    stepAo.userData.__skipAnimeOutline = true;
    addMesh(new THREE.BoxGeometry(1.58, 0.16, 0.72), stoneStepMat, frontResDoorX, 0.12, maxZ + 0.36, 0, 0, 0, false);
    addMesh(new THREE.BoxGeometry(1.38, 2.28, 0.16), darkTimberMat, frontResDoorX, 1.32, maxZ + 0.05);
    addMesh(new THREE.BoxGeometry(1.12, 2.1, 0.09), woodDoorMat, frontResDoorX, 1.3, maxZ + 0.09);
    // Upper frosted glass window pane + brass handle
    addMesh(new THREE.BoxGeometry(0.76, 0.72, 0.06), frostedDoorGlassMat, frontResDoorX, 1.78, maxZ + 0.12, 0, 0, 0, false);
    addMesh(new THREE.BoxGeometry(0.05, 0.72, 0.08), darkTimberMat, frontResDoorX, 1.78, maxZ + 0.13, 0, 0, 0, false);
    addMesh(new THREE.BoxGeometry(0.04, 0.2, 0.06), metalMat, frontResDoorX - 0.42, 1.18, maxZ + 0.15, 0, 0, 0, false);
    // Warm porch wall lantern beside front residential door
    addMesh(new THREE.BoxGeometry(0.2, 0.32, 0.2), darkTimberMat, frontResDoorX + 0.92, 2.08, maxZ + 0.14);
    addMesh(new THREE.BoxGeometry(0.14, 0.22, 0.14), lampGlowMat, frontResDoorX + 0.92, 2.08, maxZ + 0.14, 0, 0, 0, false);

    // =========================================================================
    // 5. 2F FRONT WINDOWS & WOODEN SLATTED BALCONY (BLUEPRINT 2C FRONT VIEW!)
    // =========================================================================
    // 2F Front-Left Window (above shop) with side-parked louvered wooden amado shutter box
    buildWindow(-0.65, 4.92, uMaxZ + 0.02, 2.65, 1.36, 'front', 2, { shutterBox: 'left' });

    // 2F Front-Right Sliding Glass Window + Slatted Dark-Brown Wooden Balcony
    const balX = 4.65;
    const balW = 4.55;
    const balY = 3.88;
    const balD = 1.05;
    const balZ = uMaxZ + balD * 0.5;
    buildWindow(balX, 4.96, uMaxZ + 0.02, 3.35, 1.84, 'front', 2);
    // Balcony deck & railing
    addMesh(new THREE.BoxGeometry(balW, 0.12, balD), darkTimberMat, balX, balY, balZ);
    addMesh(new THREE.BoxGeometry(balW + 0.06, 0.08, 0.09), darkTimberMat, balX, balY + 0.92, uMaxZ + balD - 0.04);
    addMesh(new THREE.BoxGeometry(balW, 0.06, 0.06), darkTimberMat, balX, balY + 0.12, uMaxZ + balD - 0.04);
    for (const bx of [balX - balW * 0.5 + 0.05, balX + balW * 0.5 - 0.05]) {
      addMesh(new THREE.BoxGeometry(0.08, 0.94, balD), darkTimberMat, bx, balY + 0.47, balZ);
    }
    for (let rx = balX - balW * 0.5 + 0.22; rx <= balX + balW * 0.5 - 0.2; rx += 0.2) {
      addMesh(new THREE.BoxGeometry(0.048, 0.76, 0.042), lightWoodMat, rx, balY + 0.52, uMaxZ + balD - 0.04, 0, 0, 0, false);
    }

    // 2F & 1F Rear and Side Windows (Blueprint 2C Rear View & Side View!)
    buildWindow(0.1, 4.92, uMinZ - 0.02, 2.2, 1.28, 'back', 2);
    buildWindow(4.8, 4.92, uMinZ - 0.02, 2.2, 1.28, 'back', 2);
    buildWindow(4.9, 1.85, minZ - 0.02, 2.4, 1.26, 'back', 2); // Kitchen north window
    buildWindow(0.8, 2.1, minZ - 0.02, 1.35, 0.82, 'back', 2); // High bathroom/toilet north window

    // West & East Side Windows (Blueprint 2C Side View!)
    buildWindow(uMinX - 0.02, 4.92, -0.35, 2.2, 1.26, 'west', 2);
    buildWindow(minX - 0.02, 1.75, -0.6, 2.5, 1.56, 'west', 2); // Living room wide window
    buildWindow(uMaxX + 0.02, 4.92, -0.35, 2.2, 1.26, 'east', 2);

    // =========================================================================
    // 6. EAST SIDE FAMILY GENKAN ENTRANCE (OPEN AT START), BLOCK WALLS & ALLEY GATE
    // =========================================================================
    addMesh(new THREE.BoxGeometry(1.22, 0.13, 2.25), this.kawaraRoofMat, maxX + 0.56, 2.58, 3.2, 0, 0, -0.26);
    for (const bz of [2.25, 4.15]) {
      addMesh(new THREE.BoxGeometry(0.86, 0.08, 0.08), darkTimberMat, maxX + 0.44, 2.44, bz);
    }
    addMesh(new THREE.BoxGeometry(0.78, 0.18, 1.58), stoneStepMat, maxX + 0.39, 0.12, 3.2, 0, 0, 0, false);
    addMesh(new THREE.BoxGeometry(0.18, 2.18, 1.44), darkTimberMat, maxX + 0.04, 1.24, 3.2);
    addMesh(new THREE.BoxGeometry(0.08, 2.0, 1.16), warmInteriorMat, maxX + 0.08, 1.2, 3.2, 0, 0, 0, false);
    addMesh(new THREE.BoxGeometry(0.1, 2.0, 0.66), woodDoorMat, maxX + 0.14, 1.2, 3.6);
    for (let sz = 3.34; sz <= 3.86; sz += 0.1) {
      addMesh(new THREE.BoxGeometry(0.12, 1.72, 0.025), darkTimberMat, maxX + 0.15, 1.22, sz, 0, 0, 0, false);
    }
    addMesh(new THREE.BoxGeometry(0.22, 0.34, 0.22), darkTimberMat, maxX + 0.2, 2.18, 2.32);
    addMesh(new THREE.BoxGeometry(0.16, 0.24, 0.16), lampGlowMat, maxX + 0.2, 2.18, 2.32, 0, 0, 0, false);

    // East alley concrete block post + interactive wooden swing gate at z = maxZ
    addMesh(new THREE.BoxGeometry(0.24, 1.48, 0.24), blockWallMat, maxX + 0.16, 0.74, maxZ + 0.05);
    addMesh(new THREE.BoxGeometry(0.24, 1.48, 0.24), blockWallMat, maxX + 1.85, 0.74, maxZ + 0.05);
    this.sideGatePivot.position.set(maxX + 1.74, 0.0, maxZ + 0.05);
    const gateLeaf = new THREE.Mesh(new THREE.BoxGeometry(1.42, 1.18, 0.09), fenceWoodMat);
    gateLeaf.position.set(-0.71, 0.68, 0);
    gateLeaf.castShadow = true;
    gateLeaf.receiveShadow = true;
    this.sideGatePivot.add(gateLeaf);
    this.sideGatePivot.rotation.y = 1.42;
    this.group.add(this.sideGatePivot);

    // Decorative green anime bushes flanking front-left and front-right corners (clear of doors/gate!)
    const addBush = (bx: number, bz: number, s = 1.0) => {
      addMesh(new THREE.SphereGeometry(0.56 * s, 10, 8), bushDarkMat, bx, 0.42 * s, bz, 0, 0, 0, false);
      addMesh(new THREE.SphereGeometry(0.42 * s, 10, 8), bushLightMat, bx + 0.26 * s, 0.56 * s, bz + 0.14 * s, 0, 0, 0, false);
      addMesh(new THREE.SphereGeometry(0.36 * s, 10, 8), bushLightMat, bx - 0.22 * s, 0.36 * s, bz - 0.12 * s, 0, 0, 0, false);
    };
    addBush(minX - 0.65, maxZ + 0.55, 1.05);
    addBush(maxX + 1.85, maxZ + 0.85, 0.92);

    // =========================================================================
    // 6B. AUTHENTIC EXTERIOR UTILITIES: DOWNSPOUT, AC CONDENSER & PVC SLIMDUCT
    // =========================================================================
    const pvcPipeMat = new THREE.MeshStandardMaterial({ color: '#8f9396', roughness: 0.62, metalness: 0.16 });
    const pvcPipeDarkMat = new THREE.MeshStandardMaterial({ color: '#5c6166', roughness: 0.58, metalness: 0.34 });
    const drainGrateMat = new THREE.MeshStandardMaterial({ color: '#42464a', roughness: 0.72, metalness: 0.52 });
    const acBodyMat = new THREE.MeshStandardMaterial({ color: '#d2ccbe', roughness: 0.74, metalness: 0.16 });
    const acLidMat = new THREE.MeshStandardMaterial({ color: '#b4aea0', roughness: 0.78, metalness: 0.18 });
    const acCavityMat = new THREE.MeshStandardMaterial({ color: '#1d1f22', roughness: 0.94, metalness: 0.12 });
    const acBladeMat = new THREE.MeshStandardMaterial({ color: '#383d42', roughness: 0.68, metalness: 0.25 });
    const slimductMat = new THREE.MeshStandardMaterial({ color: '#dad4c6', roughness: 0.64, metalness: 0.04 });
    const slimductClampMat = new THREE.MeshStandardMaterial({ color: '#aba596', roughness: 0.68, metalness: 0.08 });
    const hoseMat = new THREE.MeshStandardMaterial({ color: '#6b6f72', roughness: 0.86, metalness: 0.05 });

    // (a) Left-corner vertical PVC/galvanized rainwater downspout + eave gutter + hopper + wall straps + kick-out shoe
    const gutterX = minX - 0.34;
    const pipeX = minX - 0.085;
    const pipeZ = maxZ - 0.08;
    // West 1F half-round eave rain gutter feeding forward to the front-left corner hopper (open top bowl)
    const gutterMat = new THREE.MeshStandardMaterial({
      color: '#5c6166',
      roughness: 0.58,
      metalness: 0.34,
      side: THREE.DoubleSide,
    });
    this.extraDisposables.push(gutterMat);
    const westGutterGeo = new THREE.CylinderGeometry(0.052, 0.052, 9.54, 10, 1, true, -Math.PI * 0.5, Math.PI);
    westGutterGeo.rotateX(Math.PI * 0.5);
    const westGutter = addMesh(westGutterGeo, gutterMat, gutterX, 3.165, -0.2, 0, 0, 0, false);
    westGutter.userData.__skipAnimeOutline = true;
    // Collector hopper box (shusuki) tucked cleanly beneath west eave corner
    const hopper = addMesh(new THREE.BoxGeometry(0.14, 0.14, 0.15), pvcPipeDarkMat, gutterX + 0.02, 3.09, pipeZ, 0, 0, 0, false);
    hopper.userData.__skipAnimeOutline = true;
    // Curved S-bend swan-neck connecting outer eave hopper inward to wall-mounted vertical pipe
    const swanCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(gutterX + 0.03, 3.04, pipeZ),
      new THREE.Vector3(gutterX + 0.06, 2.94, pipeZ),
      new THREE.Vector3(pipeX - 0.04, 2.86, pipeZ),
      new THREE.Vector3(pipeX, 2.74, pipeZ),
    ]);
    const swanGeo = new THREE.TubeGeometry(swanCurve, 12, 0.036, 10, false);
    const swanMesh = addMesh(swanGeo, pvcPipeMat, 0, 0, 0, 0, 0, 0, true);
    swanMesh.userData.__skipAnimeOutline = true;
    // Main vertical downspout shaft running tightly down the left exterior corner pilaster
    const downspoutShaft = addMesh(
      new THREE.CylinderGeometry(0.036, 0.036, 2.50, 10),
      pvcPipeMat,
      pipeX,
      1.49,
      pipeZ,
      0,
      0,
      0,
      true
    );
    downspoutShaft.userData.__skipAnimeOutline = true;
    // Pipe coupling sleeve ring mid-height
    const coupling = addMesh(new THREE.CylinderGeometry(0.043, 0.043, 0.075, 10), pvcPipeDarkMat, pipeX, 1.56, pipeZ, 0, 0, 0, false);
    coupling.userData.__skipAnimeOutline = true;
    // 4 galvanized wall strap brackets (denden) anchoring the downspout to the corner timber pilaster
    for (const by of [2.62, 2.02, 1.34, 0.68]) {
      const strapBand = addMesh(new THREE.CylinderGeometry(0.044, 0.044, 0.034, 10), pvcPipeDarkMat, pipeX, by, pipeZ, 0, 0, 0, false);
      const strapStand = addMesh(new THREE.BoxGeometry(0.085, 0.030, 0.050), pvcPipeDarkMat, pipeX + 0.048, by, pipeZ, 0, 0, 0, false);
      strapBand.userData.__skipAnimeOutline = true;
      strapStand.userData.__skipAnimeOutline = true;
    }
    // Curved bottom kick-out shoe diverting rainwater cleanly forward onto the concrete corner drain grate (clear of crates!)
    const kickCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(pipeX, 0.25, pipeZ),
      new THREE.Vector3(pipeX, 0.175, pipeZ + 0.025),
      new THREE.Vector3(pipeX, 0.135, pipeZ + 0.105),
      new THREE.Vector3(pipeX, 0.118, pipeZ + 0.185),
    ]);
    const kickGeo = new THREE.TubeGeometry(kickCurve, 10, 0.037, 10, false);
    const kickShoe = addMesh(kickGeo, pvcPipeMat, 0, 0, 0, 0, 0, 0, true);
    kickShoe.userData.__skipAnimeOutline = true;
    // Concrete sidewalk splash curb & slotted cast-iron drain grate beneath the kick-out shoe
    const drainX = pipeX;
    const drainZ = pipeZ + 0.24;
    const splashBlock = addMesh(new THREE.BoxGeometry(0.28, 0.024, 0.30), plinthConcreteMat, drainX, 0.090, drainZ, 0, 0, 0, false);
    const drainRim = addMesh(new THREE.BoxGeometry(0.22, 0.012, 0.22), drainGrateMat, drainX, 0.104, drainZ, 0, 0, 0, false);
    splashBlock.userData.__skipAnimeOutline = true;
    drainRim.userData.__skipAnimeOutline = true;
    for (let s = -3; s <= 3; s++) {
      const slot = addMesh(new THREE.BoxGeometry(0.17, 0.008, 0.012), acCavityMat, drainX, 0.111, drainZ + s * 0.024, 0, 0, 0, false);
      slot.userData.__skipAnimeOutline = true;
    }
    const drainMoss = addMesh(new THREE.PlaneGeometry(0.36, 0.42), dripLineMat, drainX, 0.084, drainZ, -Math.PI * 0.5, 0, 0, false);
    drainMoss.receiveShadow = false;
    drainMoss.userData.__skipAnimeOutline = true;

    // (b) Weathered outdoor AC condenser unit tucked cleanly on the 1F west wall under the eave
    const acZ = 3.15;
    const acX = minX - 0.24;
    const acPad = addMesh(new THREE.BoxGeometry(0.56, 0.08, 1.06), plinthConcreteMat, acX - 0.02, 0.04, acZ, 0, 0, 0, false);
    acPad.userData.__skipAnimeOutline = true;
    // Two concrete mounting riser blocks
    for (const fz of [acZ - 0.28, acZ + 0.28]) {
      const foot = addMesh(new THREE.BoxGeometry(0.34, 0.09, 0.10), stoneStepMat, acX, 0.125, fz, 0, 0, 0, true);
      foot.userData.__skipAnimeOutline = true;
    }
    // Condenser painted steel cabinet + slightly weathered overhanging top lid
    const acBody = addMesh(new THREE.BoxGeometry(0.30, 0.56, 0.78), acBodyMat, acX, 0.45, acZ, 0, 0, 0, true);
    const acLid = addMesh(new THREE.BoxGeometry(0.33, 0.036, 0.82), acLidMat, acX, 0.735, acZ, 0, 0, 0, false);
    acBody.userData.__skipAnimeOutline = true;
    acLid.userData.__skipAnimeOutline = true;
    // Recessed dark fan cavity, angled 3-blade rotor & protective horizontal wire grille on -X face
    const fanZ = acZ - 0.11;
    const fanY = 0.455;
    const fanFaceX = acX - 0.152;
    const fanCavity = addMesh(
      new THREE.CylinderGeometry(0.205, 0.205, 0.014, 18),
      acCavityMat,
      fanFaceX + 0.004,
      fanY,
      fanZ,
      0,
      0,
      Math.PI * 0.5,
      false
    );
    fanCavity.userData.__skipAnimeOutline = true;
    const fanHub = addMesh(
      new THREE.CylinderGeometry(0.044, 0.044, 0.022, 10),
      acBladeMat,
      fanFaceX,
      fanY,
      fanZ,
      0,
      0,
      Math.PI * 0.5,
      false
    );
    fanHub.userData.__skipAnimeOutline = true;
    for (let bi = 0; bi < 3; bi++) {
      const ang = (bi * Math.PI * 2) / 3 + 0.4;
      const blade = addMesh(
        new THREE.BoxGeometry(0.014, 0.15, 0.068),
        acBladeMat,
        fanFaceX + 0.002,
        fanY + Math.cos(ang) * 0.105,
        fanZ + Math.sin(ang) * 0.105,
        ang,
        0.18,
        0,
        false
      );
      blade.userData.__skipAnimeOutline = true;
    }
    for (let gi = -4; gi <= 4; gi++) {
      const bar = addMesh(
        new THREE.BoxGeometry(0.008, 0.008, 0.39),
        pvcPipeDarkMat,
        fanFaceX - 0.008,
        fanY + gi * 0.046,
        fanZ,
        0,
        0,
        0,
        false
      );
      bar.userData.__skipAnimeOutline = true;
    }
    // Side valve cover box & rear cooling intake slats
    const valveBox = addMesh(new THREE.BoxGeometry(0.14, 0.22, 0.085), pvcPipeMat, acX + 0.03, 0.30, acZ + 0.425, 0, 0, 0, false);
    valveBox.userData.__skipAnimeOutline = true;
    for (let li = 0; li < 6; li++) {
      const slat = addMesh(new THREE.BoxGeometry(0.22, 0.014, 0.016), acLidMat, acX, 0.25 + li * 0.075, acZ - 0.395, 0, 0, 0, false);
      slat.userData.__skipAnimeOutline = true;
    }

    // (c) Ivory PVC Slimduct refrigerant conduit duct running from 1F AC unit up over the 1F west roof onto visible 2F west wall
    const ductZ = 3.46;
    const duct1FX = minX - 0.042;
    const duct2FX = uMinX - 0.068;
    // Vertical 1F Slimduct riser tucked tightly against west plaster wall
    const duct1F = addMesh(new THREE.BoxGeometry(0.068, 2.74, 0.082), slimductMat, duct1FX, 1.76, ductZ, 0, 0, 0, true);
    duct1F.userData.__skipAnimeOutline = true;
    for (const cy of [0.85, 1.55, 2.25, 2.95]) {
      const clamp = addMesh(new THREE.BoxGeometry(0.084, 0.032, 0.104), slimductClampMat, duct1FX, cy, ductZ, 0, 0, 0, false);
      clamp.userData.__skipAnimeOutline = true;
    }
    // Copper-insulated service elbow loop linking condenser valve box to 1F Slimduct base
    const loopCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(acX + 0.05, 0.28, acZ + 0.46),
      new THREE.Vector3(duct1FX - 0.04, 0.26, ductZ + 0.04),
      new THREE.Vector3(duct1FX, 0.44, ductZ),
    ]);
    const loopGeo = new THREE.TubeGeometry(loopCurve, 10, 0.026, 8, false);
    const loopMesh = addMesh(loopGeo, slimductClampMat, 0, 0, 0, 0, 0, 0, false);
    loopMesh.userData.__skipAnimeOutline = true;
    // Sloped roof-hugging Slimduct transition across the 1F west Kawara skirt roof
    const ductRoof = addMesh(
      new THREE.BoxGeometry(1.14, 0.068, 0.088),
      slimductMat,
      (duct1FX + duct2FX) * 0.5,
      3.511,
      ductZ,
      0,
      0,
      0.24,
      false
    );
    ductRoof.userData.__skipAnimeOutline = true;
    const roofElbow = addMesh(new THREE.BoxGeometry(0.11, 0.11, 0.104), slimductClampMat, duct1FX - 0.02, 3.31, ductZ, 0, 0, 0, false);
    const roofFlash = addMesh(new THREE.BoxGeometry(0.138, 0.125, 0.116), pvcPipeDarkMat, duct2FX - 0.004, 3.63, ductZ, 0, 0, 0, false);
    roofElbow.userData.__skipAnimeOutline = true;
    roofFlash.userData.__skipAnimeOutline = true;
    // Visible 2F west-wall vertical Slimduct run + saddle clamps + wall-entry cap hood (offset cleanly outside stucco wall & corner post)
    const duct2F = addMesh(new THREE.BoxGeometry(0.108, 1.11, 0.094), slimductMat, duct2FX, 4.165, ductZ, 0, 0, 0, true);
    duct2F.userData.__skipAnimeOutline = true;
    for (const cy of [3.85, 4.38]) {
      const clamp2 = addMesh(new THREE.BoxGeometry(0.132, 0.036, 0.114), slimductClampMat, duct2FX - 0.001, cy, ductZ, 0, 0, 0, false);
      clamp2.userData.__skipAnimeOutline = true;
    }
    const wallHood = addMesh(new THREE.BoxGeometry(0.138, 0.135, 0.12), slimductMat, duct2FX - 0.004, 4.72, ductZ, 0, 0, 0, false);
    wallHood.userData.__skipAnimeOutline = true;
    // Corrugated flexible drain hose running neatly alongside the 2F Slimduct and down the 1F wall onto the concrete pad
    const drainHoseCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(duct2FX - 0.01, 4.66, ductZ + 0.074),
      new THREE.Vector3(duct2FX - 0.01, 3.68, ductZ + 0.074),
      new THREE.Vector3(duct1FX - 0.02, 3.36, ductZ + 0.068),
      new THREE.Vector3(duct1FX - 0.01, 0.56, ductZ + 0.068),
      new THREE.Vector3(acX - 0.06, 0.16, ductZ + 0.12),
      new THREE.Vector3(acX - 0.12, 0.092, ductZ + 0.16),
    ]);
    const drainHoseGeo = new THREE.TubeGeometry(drainHoseCurve, 22, 0.013, 8, false);
    const drainHose = addMesh(drainHoseGeo, hoseMat, 0, 0, 0, 0, 0, 0, false);
    drainHose.userData.__skipAnimeOutline = true;

    this.extraDisposables.push(
      pvcPipeMat,
      pvcPipeDarkMat,
      drainGrateMat,
      acBodyMat,
      acLidMat,
      acCavityMat,
      acBladeMat,
      slimductMat,
      slimductClampMat,
      hoseMat,
      westGutterGeo,
      swanGeo,
      kickGeo,
      loopGeo,
      drainHoseGeo
    );

    // =========================================================================
    // 7. REAR DELIVERY YARD, BACK DOOR & CONCRETE BLOCK PERIMETER WALL
    // =========================================================================
    addMesh(new THREE.BoxGeometry(1.24, 2.14, 0.16), darkTimberMat, -2.4, 1.2, minZ - 0.04);
    addMesh(new THREE.BoxGeometry(1.04, 1.98, 0.1), woodDoorMat, -2.4, 1.18, minZ - 0.08);
    addMesh(new THREE.BoxGeometry(1.48, 0.12, 0.85), this.kawaraRoofMat, -2.4, 2.44, minZ - 0.36, -0.22, 0, 0);
    addMesh(new THREE.BoxGeometry(1.24, 0.16, 0.72), stoneStepMat, -2.4, 0.1, minZ - 0.36, 0, 0, 0, false);

    // Neat grey concrete block rear & side perimeter walls (Blueprint 2C!)
    addMesh(new THREE.BoxGeometry(11.6, 1.32, 0.16), blockWallMat, 1.2, 0.68, minZ - 3.2);
    addMesh(new THREE.BoxGeometry(11.68, 0.08, 0.22), blockCapMat, 1.2, 1.36, minZ - 3.2);
    addCollider(-4.6, 7.0, 0, 1.4, minZ - 3.3, minZ - 3.1);

    addMesh(new THREE.BoxGeometry(0.16, 1.32, 3.25), blockWallMat, minX, 0.68, minZ - 1.6);
    addMesh(new THREE.BoxGeometry(0.22, 0.08, 3.3), blockCapMat, minX, 1.36, minZ - 1.6);
    addCollider(minX - 0.1, minX + 0.1, 0, 1.4, minZ - 3.25, minZ);

    addMesh(new THREE.BoxGeometry(0.16, 1.32, 13.0), blockWallMat, maxX + 1.95, 0.68, -1.7);
    addMesh(new THREE.BoxGeometry(0.22, 0.08, 13.08), blockCapMat, maxX + 1.95, 1.36, -1.7);
    addCollider(maxX + 1.85, maxX + 2.08, 0, 1.4, minZ - 3.2, maxZ);

    const rCrate1 = buildWeatheredCrate(0x8e6f4a, 0.56);
    rCrate1.position.set(1.6, 0.07, minZ - 0.65);
    this.group.add(rCrate1);
    const rCrate2 = buildWeatheredCrate(0x8e6f4a, 0.56);
    rCrate2.position.set(1.64, 0.58, minZ - 0.63);
    rCrate2.rotation.y = 0.14;
    this.group.add(rCrate2);
    const rCrate3 = buildWeatheredCrate(0x8e6f4a, 0.56);
    rCrate3.position.set(2.35, 0.07, minZ - 0.62);
    rCrate3.rotation.y = -0.09;
    this.group.add(rCrate3);

    // Merge static architectural/crate meshes by material before anime outline pass (identical visuals, far fewer draw calls)
    batchStaticSubtree(this.group, {
      excludeRoots: [this.shutterMesh, this.sideGatePivot],
    });

    // Upgrade remaining matte architectural, foliage & display stand meshes to crisp 3D anime cel-shading
    applyAnimeCelShadingToSubtree(this.group);
  }

  private toWorld(local: THREE.Vector3): THREE.Vector3 {
    this.group.updateMatrixWorld(true);
    return local.clone().applyMatrix4(this.group.matrixWorld);
  }

  public setShutterOpen(open: boolean): void {
    this.shutterOpen = open;
  }

  public isShutterOpen(): boolean {
    return this.shutterOpen;
  }

  public getFrontShutterWorldPos(): THREE.Vector3 {
    return this.toWorld(this.frontShutterLocal);
  }

  public getSideGenkanWorldPos(): THREE.Vector3 {
    return this.toWorld(this.sideGenkanLocal);
  }

  public getBackDoorWorldPos(): THREE.Vector3 {
    return this.toWorld(this.backDoorLocal);
  }

  public getSpawnOutsidePos(exitKind: 'front' | 'side' | 'back' = 'side'): {
    pos: THREE.Vector3;
    yaw: number;
  } {
    if (exitKind === 'front') {
      return { pos: this.toWorld(this.frontOutsideLocal), yaw: Math.PI };
    }
    if (exitKind === 'back') {
      return { pos: this.toWorld(this.backOutsideLocal), yaw: 0 };
    }
    return { pos: this.toWorld(this.sideGenkanOutsideLocal), yaw: -Math.PI * 0.5 };
  }

  public getCompareRefCameraPose(): { pos: THREE.Vector3; lookAt: THREE.Vector3; fov: number } {
    const camPos = this.toWorld(new THREE.Vector3(2.2, 2.3, CornerStoreExteriorSystem.MAX_Z + 14.4));
    const lookAt = this.toWorld(new THREE.Vector3(2.2, 3.4, CornerStoreExteriorSystem.MAX_Z));
    return { pos: camPos, lookAt, fov: 46 };
  }

  public collectStoreInteractables(out: Interactable[]): void {
    const gateWorld = this.toWorld(
      new THREE.Vector3(CornerStoreExteriorSystem.MAX_X + 1.0, 0.85, CornerStoreExteriorSystem.MAX_Z + 0.05)
    );
    out.push({
      id: 'h3_ext_side_gate',
      label: this.sideGateOpen ? 'Close Side Alley Gate' : 'Open Side Alley Gate',
      range: 2.2,
      position: gateWorld,
      targetObject: this.sideGatePivot,
      action: 'custom',
      onInteract: () => {
        this.sideGateOpen = !this.sideGateOpen;
        this.collidersDirty = true;
        audioEngine.playSfx('gate_creak', gateWorld, 0.85, GAME_CONFIG.noiseRadii.gardenGate);
        return this.sideGateOpen ? 'Opened the side alley gate.' : 'Closed the side alley gate.';
      },
    });
  }

  public consumeCollidersDirty(): boolean {
    const v = this.collidersDirty;
    this.collidersDirty = false;
    return v;
  }

  public getDynamicWorldColliders(): ColliderBox[] {
    const out: ColliderBox[] = [];
    const offset = this.toWorld(new THREE.Vector3(0, 0, 0));
    if (!this.sideGateOpen && this.sideGateLerp < 0.45) {
      out.push({
        minX: offset.x + CornerStoreExteriorSystem.MAX_X + 0.15,
        maxX: offset.x + CornerStoreExteriorSystem.MAX_X + 1.85,
        minY: 0,
        maxY: 1.35,
        minZ: offset.z + CornerStoreExteriorSystem.MAX_Z - 0.1,
        maxZ: offset.z + CornerStoreExteriorSystem.MAX_Z + 0.2,
      });
    }
    return out;
  }

  public setQuality(quality: QualityPreset): void {
    if (this.quality === quality) return;
    this.quality = quality;
    const prev = this.texSet;
    this.texSet = createCornerStoreTextures(quality);
    const apply = (
      mat: THREE.MeshToonMaterial | THREE.MeshStandardMaterial,
      map: THREE.CanvasTexture | null,
      bump?: THREE.CanvasTexture | null
    ) => {
      mat.map = map;
      if (bump !== undefined) mat.bumpMap = bump;
      mat.needsUpdate = true;
    };
    apply(this.wallPlasterMat, this.texSet.beigeExteriorPlaster);
    apply(this.kawaraRoofMat, this.texSet.greyGreenKawara, this.texSet.roofTilesBump);
    apply(this.awningMat, this.texSet.greenWhiteAwning, this.awningWeaveBumpTex);
    apply(this.signMat, this.texSet.signboard);
    apply(this.shutterMat, this.weatheredShutterTex ?? this.texSet.rollingShutter, this.texSet.rollingShutterBump);
    apply(this.crateMat, this.texSet.woodCrate);
    prev.dispose();
  }

  public update(dt: number): void {
    const shutterTarget = this.shutterOpen ? 1 : 0;
    if (Math.abs(this.shutterLerp - shutterTarget) > 0.002) {
      this.shutterLerp += (shutterTarget - this.shutterLerp) * Math.min(1, dt * 3.5);
      const sy = Math.max(0.06, 1 - this.shutterLerp * 0.94);
      this.shutterMesh.scale.y = sy;
      this.shutterMesh.position.y = 2.53 - (2.34 * sy) * 0.5;
    }

    const gateTarget = this.sideGateOpen ? 1 : 0;
    if (Math.abs(this.sideGateLerp - gateTarget) > 0.002) {
      const prevOpen = this.sideGateLerp >= 0.45;
      this.sideGateLerp += (gateTarget - this.sideGateLerp) * Math.min(1, dt * 6.5);
      this.sideGatePivot.rotation.y = THREE.MathUtils.lerp(0, 1.42, this.sideGateLerp);
      if ((this.sideGateLerp >= 0.45) !== prevOpen) this.collidersDirty = true;
    }
  }

  public dispose(): void {
    this.texSet.dispose();
    for (const d of this.extraDisposables) d.dispose();
    this.extraDisposables.length = 0;
  }
}
