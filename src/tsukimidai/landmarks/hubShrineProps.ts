import * as THREE from 'three';
import { ColliderBox } from '../config';
import { GAME_CONFIG } from '../../config/gameConfig';
import { NAMES } from '../../config/names';
import { Interactable } from '../../systems/interactable';
import { getUrayamaHeight } from './schoolAndUrayama';
import { MaterialLibrary } from '../materials';
import { CharacterFactory, type StylizedHumanCharacter } from '../characters/characterFactory';

interface SlotVisual {
  coreMesh: THREE.Mesh;
  coreMat: THREE.MeshStandardMaterial;
  ledMat: THREE.MeshStandardMaterial;
  animLerp: number;
  filled: boolean;
  baseY: number;
}

/**
 * Grounded composite 3D Repair Machine + Stylized Survivor NPC at Urayama Hill Shrine.
 * Zero real PointLights — uses emissive indicators only so mobile GPU budget stays intact.
 */
export class HubShrineProps {
  public readonly group = new THREE.Group();
  public readonly colliders: ColliderBox[] = [];

  private readonly machineGroup = new THREE.Group();
  private readonly npcGroup = new THREE.Group();
  private survivorChar!: StylizedHumanCharacter;
  private readonly npcLanternPivot = new THREE.Group();
  private npcHeadYaw = 0;
  private npcHeadPitch = 0;
  private readonly machinePos: THREE.Vector3;
  private readonly npcPos: THREE.Vector3;
  private readonly dishGroup = new THREE.Group();

  private readonly partSlots: SlotVisual[] = [];
  private readonly stageLedMats: THREE.MeshStandardMaterial[] = [];
  private coreBeaconMat!: THREE.MeshStandardMaterial;
  private midStageHaloMat!: THREE.MeshStandardMaterial;
  private currentRepairProgress = 0;
  private attachPulseTimer = 0;

  constructor(mats: MaterialLibrary) {
    const mp = GAME_CONFIG.hub.machinePos;
    const my = getUrayamaHeight(mp.x, mp.z);
    this.machinePos = new THREE.Vector3(mp.x, my, mp.z);

    const np = GAME_CONFIG.hub.npcPos;
    const ny = getUrayamaHeight(np.x, np.z);
    this.npcPos = new THREE.Vector3(np.x, ny, np.z);

    this.buildRepairMachine(mats);
    this.buildSurvivorNpc(mats);

    this.group.add(this.machineGroup);
    this.group.add(this.npcGroup);

    // Compact ground colliders so player doesn't clip through machine or NPC
    this.colliders.push(
      {
        minX: mp.x - 0.72,
        maxX: mp.x + 0.72,
        minY: my - 0.4,
        maxY: my + 2.2,
        minZ: mp.z - 0.65,
        maxZ: mp.z + 0.65,
      },
      {
        minX: np.x - 0.42,
        maxX: np.x + 0.42,
        minY: ny - 0.4,
        maxY: ny + 1.8,
        minZ: np.z - 0.42,
        maxZ: np.z + 0.42,
      }
    );
  }

  private createChassisTexture(): THREE.CanvasTexture | null {
    if (typeof document === 'undefined') return null;
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 512;
    const ctx = c.getContext('2d');
    if (!ctx) return null;

    const grad = ctx.createLinearGradient(0, 0, 0, 512);
    grad.addColorStop(0, '#455b66');
    grad.addColorStop(0.5, '#374952');
    grad.addColorStop(1, '#29373f');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 512);

    // Subtle brushed steel grain
    for (let y = 0; y < 512; y += 3) {
      ctx.fillStyle = y % 6 === 0 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.04)';
      ctx.fillRect(0, y, 512, 1.5);
    }

    // Subtle mountain damp/grime weathering along lower housing edge
    const grime = ctx.createLinearGradient(0, 380, 0, 512);
    grime.addColorStop(0, 'rgba(38, 44, 34, 0)');
    grime.addColorStop(1, 'rgba(34, 40, 30, 0.34)');
    ctx.fillStyle = grime;
    ctx.fillRect(0, 380, 512, 132);

    ctx.strokeStyle = '#1d282f';
    ctx.lineWidth = 4;
    ctx.strokeRect(18, 18, 476, 476);
    ctx.strokeRect(36, 42, 440, 210);
    ctx.strokeRect(36, 272, 440, 150);
    ctx.strokeStyle = 'rgba(188,214,226,0.18)';
    ctx.lineWidth = 2;
    ctx.strokeRect(39, 45, 434, 204);

    const rivetPts = [
      [50, 56], [462, 56], [50, 238], [462, 238],
      [50, 286], [462, 286], [50, 408], [462, 408],
      [256, 56], [256, 238],
    ];
    for (const [rx, ry] of rivetPts) {
      ctx.fillStyle = '#202b32';
      ctx.beginPath();
      ctx.arc(rx + 1.5, ry + 1.5, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#7e939e';
      ctx.beginPath();
      ctx.arc(rx, ry, 4.8, 0, Math.PI * 2);
      ctx.fill();
    }

    for (let ly = 296; ly <= 392; ly += 16) {
      ctx.fillStyle = '#182228';
      ctx.fillRect(72, ly, 152, 8);
      ctx.fillRect(288, ly, 152, 8);
      ctx.fillStyle = 'rgba(166,192,204,0.18)';
      ctx.fillRect(72, ly + 8, 152, 2);
      ctx.fillRect(288, ly + 8, 152, 2);
    }

    ctx.fillStyle = '#b68e46';
    ctx.fillRect(166, 252, 180, 28);
    ctx.strokeStyle = '#4e3816';
    ctx.lineWidth = 2;
    ctx.strokeRect(166, 252, 180, 28);
    ctx.fillStyle = '#23190c';
    ctx.font = 'bold 16px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('高圧波動修復機 MK-IV', 256, 267);

    ctx.save();
    ctx.beginPath();
    ctx.rect(20, 444, 472, 34);
    ctx.clip();
    ctx.fillStyle = '#b99034';
    ctx.fillRect(20, 444, 472, 34);
    ctx.fillStyle = '#202427';
    for (let hx = -20; hx < 540; hx += 36) {
      ctx.beginPath();
      ctx.moveTo(hx, 444);
      ctx.lineTo(hx + 18, 444);
      ctx.lineTo(hx + 2, 478);
      ctx.lineTo(hx - 16, 478);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(36, 38, 30, 0.22)';
    ctx.fillRect(20, 444, 472, 34);
    ctx.restore();

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  }

  private createOscilloscopeTexture(): THREE.CanvasTexture | null {
    if (typeof document === 'undefined') return null;
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 160;
    const ctx = c.getContext('2d');
    if (!ctx) return null;

    const bg = ctx.createRadialGradient(128, 80, 12, 128, 80, 140);
    bg.addColorStop(0, '#103b39');
    bg.addColorStop(1, '#06191a');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 256, 160);

    ctx.strokeStyle = 'rgba(64, 214, 184, 0.22)';
    ctx.lineWidth = 1;
    for (let x = 16; x < 256; x += 24) {
      ctx.beginPath();
      ctx.moveTo(x, 8);
      ctx.lineTo(x, 152);
      ctx.stroke();
    }
    for (let y = 16; y < 160; y += 22) {
      ctx.beginPath();
      ctx.moveTo(8, y);
      ctx.lineTo(248, y);
      ctx.stroke();
    }

    ctx.strokeStyle = '#48ffd5';
    ctx.lineWidth = 3.5;
    ctx.shadowColor = '#38f5cc';
    ctx.shadowBlur = 8;
    ctx.beginPath();
    for (let x = 12; x <= 244; x += 4) {
      const y = 84 + Math.sin(x * 0.068) * 28 * Math.sin(((x - 12) / 232) * Math.PI);
      if (x === 12) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();

    ctx.strokeStyle = '#ffbe55';
    ctx.lineWidth = 2;
    ctx.shadowBlur = 4;
    ctx.beginPath();
    for (let x = 12; x <= 244; x += 4) {
      const y = 84 + Math.cos(x * 0.11) * 14;
      if (x === 12) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();

    ctx.shadowBlur = 0;
    ctx.fillStyle = '#9efce8';
    ctx.font = 'bold 14px monospace';
    ctx.fillText('FREQ 442.8Hz', 14, 24);
    ctx.fillStyle = '#ffd16e';
    ctx.fillText('SYNC', 202, 24);
    ctx.fillStyle = 'rgba(158, 252, 232, 0.72)';
    ctx.font = '11px monospace';
    ctx.fillText('HARMONIC CORE ARRAY', 14, 146);

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  private createGaugeTexture(): THREE.CanvasTexture | null {
    if (typeof document === 'undefined') return null;
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext('2d');
    if (!ctx) return null;

    ctx.fillStyle = '#efe7d2';
    ctx.beginPath();
    ctx.arc(64, 64, 60, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#3c3124';
    ctx.lineWidth = 4;
    ctx.stroke();

    ctx.strokeStyle = '#c83b2b';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.arc(64, 64, 46, -0.45, 0.42);
    ctx.stroke();

    ctx.strokeStyle = '#25211c';
    ctx.lineWidth = 2.5;
    for (let i = 0; i <= 8; i++) {
      const a = Math.PI * 0.75 + (i / 8) * Math.PI * 1.5;
      ctx.beginPath();
      ctx.moveTo(64 + Math.cos(a) * 38, 64 + Math.sin(a) * 38);
      ctx.lineTo(64 + Math.cos(a) * 50, 64 + Math.sin(a) * 50);
      ctx.stroke();
    }

    ctx.strokeStyle = '#b82a1e';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(64, 64);
    ctx.lineTo(94, 38);
    ctx.stroke();
    ctx.fillStyle = '#2a241f';
    ctx.beginPath();
    ctx.arc(64, 64, 7, 0, Math.PI * 2);
    ctx.fill();

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  private buildRepairMachine(mats: MaterialLibrary): void {
    const mg = this.machineGroup;
    mg.position.copy(this.machinePos);
    mg.rotation.y = 0.38;

    const stoneMat = mats.boundaryMasonry('ashlar_stone', '#7d8279').clone();
    stoneMat.color.set('#c4c9be');
    stoneMat.roughness = 0.92;
    stoneMat.metalness = 0.0;
    stoneMat.envMapIntensity = 0.18;
    const chassisTex = this.createChassisTexture();
    const chassisMat = new THREE.MeshStandardMaterial({
      color: '#ccd6da',
      map: chassisTex ?? undefined,
      roughness: 0.56,
      metalness: 0.34,
      envMapIntensity: 0.42,
    });
    const steelMat = new THREE.MeshStandardMaterial({
      color: '#4a565e',
      roughness: 0.46,
      metalness: 0.58,
      envMapIntensity: 0.48,
    });
    const brassMat = new THREE.MeshStandardMaterial({
      color: '#b88c42',
      roughness: 0.38,
      metalness: 0.68,
      envMapIntensity: 0.55,
    });
    const copperMat = new THREE.MeshStandardMaterial({
      color: '#9e5a34',
      roughness: 0.42,
      metalness: 0.68,
      envMapIntensity: 0.52,
    });
    const darkMetalMat = new THREE.MeshStandardMaterial({
      color: '#242b30',
      roughness: 0.56,
      metalness: 0.52,
      envMapIntensity: 0.36,
    });
    const rubberConduitMat = new THREE.MeshStandardMaterial({
      color: '#1e2326',
      roughness: 0.90,
      metalness: 0.04,
      envMapIntensity: 0.16,
    });
    const ceramicMat = new THREE.MeshStandardMaterial({
      color: '#cfc6b4',
      roughness: 0.68,
      metalness: 0.02,
      envMapIntensity: 0.24,
    });
    const glassJacketMat = mats.showcaseGlass();

    const oscTex = this.createOscilloscopeTexture();
    const screenMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      map: oscTex ?? undefined,
      roughness: 0.18,
      emissive: new THREE.Color('#42f5ce'),
      emissiveMap: oscTex ?? undefined,
      emissiveIntensity: 0.85,
    });
    const gaugeTex = this.createGaugeTexture();
    const gaugeMat = new THREE.MeshStandardMaterial({
      map: gaugeTex ?? undefined,
      roughness: 0.25,
    });

    // Grounded stepped ashlar stone plinth + bolted dark-steel anchor skid
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.52, 1.44), stoneMat);
    plinth.position.set(0, -0.08, 0);
    plinth.receiveShadow = true;
    plinth.castShadow = true;
    mg.add(plinth);

    const skidFrame = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.10, 1.14), darkMetalMat);
    skidFrame.position.set(0, 0.21, 0);
    skidFrame.receiveShadow = true;
    mg.add(skidFrame);

    for (const sx of [-0.64, 0.64]) {
      for (const sz of [-0.48, 0.48]) {
        const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.036, 0.06, 6), steelMat);
        bolt.position.set(sx, 0.28, sz);
        mg.add(bolt);
      }
    }

    // Layered non-boxy armored generator core + cylindrical corner bumper columns
    const lowerCore = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.46, 0.90), darkMetalMat);
    lowerCore.position.set(0, 0.48, 0);
    lowerCore.castShadow = true;
    lowerCore.receiveShadow = true;
    mg.add(lowerCore);

    const upperHousing = new THREE.Mesh(new THREE.BoxGeometry(1.10, 0.60, 0.82), chassisMat);
    upperHousing.position.set(0, 0.94, -0.02);
    upperHousing.castShadow = true;
    upperHousing.receiveShadow = true;
    mg.add(upperHousing);

    for (const cx of [-0.55, 0.55]) {
      for (const cz of [-0.41, 0.39]) {
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.058, 1.04, 10), steelMat);
        col.position.set(cx, 0.74, cz);
        mg.add(col);
      }
    }

    // Slanted beveled operator control console deck + protective brass roll-bar
    const deckRear = new THREE.Mesh(new THREE.BoxGeometry(1.04, 0.28, 0.48), darkMetalMat);
    deckRear.position.set(0, 1.36, -0.16);
    deckRear.castShadow = true;
    mg.add(deckRear);

    const deckSlope = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.16, 0.46), steelMat);
    deckSlope.position.set(0, 1.32, 0.16);
    deckSlope.rotation.x = 0.42;
    deckSlope.castShadow = true;
    mg.add(deckSlope);

    const rollBarCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.56, 1.22, -0.34),
      new THREE.Vector3(-0.54, 1.56, -0.32),
      new THREE.Vector3(0.54, 1.56, -0.32),
      new THREE.Vector3(0.56, 1.22, -0.34),
    ]);
    const rollBar = new THREE.Mesh(new THREE.TubeGeometry(rollBarCurve, 18, 0.024, 8, false), brassMat);
    mg.add(rollBar);

    // Glowing recessed CRT Oscilloscope screen with dark hood
    const crtHood = new THREE.Mesh(new THREE.BoxGeometry(0.50, 0.28, 0.08), darkMetalMat);
    crtHood.position.set(-0.22, 1.38, 0.25);
    crtHood.rotation.x = -0.22;
    mg.add(crtHood);

    const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.43, 0.23), screenMat);
    screen.position.set(-0.22, 1.38, 0.294);
    screen.rotation.x = -0.22;
    mg.add(screen);

    // Twin round brass-bezeled analog pressure gauges + rotary calibration dials
    for (const gx of [0.16, 0.38]) {
      const bezel = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.086, 0.045, 16), brassMat);
      bezel.rotation.x = Math.PI / 2 - 0.35;
      bezel.position.set(gx, 1.40, 0.22);
      mg.add(bezel);

      const face = new THREE.Mesh(new THREE.CircleGeometry(0.068, 16), gaugeMat);
      face.rotation.x = -0.35;
      face.position.set(gx, 1.408, 0.246);
      mg.add(face);
    }
    for (let ki = 0; ki < 4; ki++) {
      const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.028, 0.032, 10), ki % 2 === 0 ? brassMat : darkMetalMat);
      knob.rotation.x = Math.PI / 2 - 0.42;
      knob.position.set(0.06 + ki * 0.11, 1.26, 0.34);
      mg.add(knob);
    }

    // Twin side Clear-Glass-Jacketed Copper Resonance Coils + curved braided power conduits
    this.midStageHaloMat = new THREE.MeshStandardMaterial({
      color: '#52606b',
      roughness: 0.22,
      metalness: 0.52,
      emissive: new THREE.Color('#ffbd4a'),
      emissiveIntensity: 0.0,
    });
    for (const side of [-1, 1]) {
      const cx = side * 0.72;
      const cz = -0.04;
      const capBot = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.16, 0.11, 14), ceramicMat);
      capBot.position.set(cx, 0.36, cz);
      mg.add(capBot);
      const capTop = new THREE.Mesh(new THREE.CylinderGeometry(0.135, 0.145, 0.10, 14), ceramicMat);
      capTop.position.set(cx, 1.16, cz);
      mg.add(capTop);
      const crown = new THREE.Mesh(new THREE.SphereGeometry(0.095, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), brassMat);
      crown.position.set(cx, 1.20, cz);
      mg.add(crown);

      const coreRod = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.74, 12), copperMat);
      coreRod.position.set(cx, 0.76, cz);
      mg.add(coreRod);
      for (let wi = 0; wi < 5; wi++) {
        const wy = 0.49 + wi * 0.135;
        const isMid = wi === 2;
        const coilRing = new THREE.Mesh(
          new THREE.TorusGeometry(isMid ? 0.112 : 0.098, isMid ? 0.026 : 0.020, 8, 16),
          isMid ? this.midStageHaloMat : copperMat
        );
        coilRing.rotation.x = Math.PI / 2;
        coilRing.position.set(cx, wy, cz);
        mg.add(coilRing);
      }

      const glassCyl = new THREE.Mesh(new THREE.CylinderGeometry(0.132, 0.132, 0.72, 16, 1, true), glassJacketMat);
      glassCyl.position.set(cx, 0.76, cz);
      glassCyl.renderOrder = 3;
      glassCyl.userData.__skipAnimeOutline = true;
      mg.add(glassCyl);

      for (const by of [0.46, 1.06]) {
        const arm = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.055, 0.08), darkMetalMat);
        arm.position.set(side * 0.58, by, cz);
        mg.add(arm);
      }

      const conduitCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(cx, 0.34, cz + 0.06),
        new THREE.Vector3(cx + side * 0.08, 0.25, cz + 0.28),
        new THREE.Vector3(side * 0.50, 0.32, 0.36),
        new THREE.Vector3(side * 0.44, 0.46, 0.38),
      ]);
      const conduit = new THREE.Mesh(new THREE.TubeGeometry(conduitCurve, 14, 0.026, 8, false), rubberConduitMat);
      mg.add(conduit);
    }

    // Telescoping Mast + Sculpted LatheGeometry Parabolic Signal Dish + Tripod Feedhorn & Faceted Beacon
    const mastBase = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 0.16, 12), brassMat);
    mastBase.position.set(0.30, 1.54, -0.18);
    mg.add(mastBase);
    const mastLower = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.078, 0.44, 12), steelMat);
    mastLower.position.set(0.30, 1.78, -0.18);
    mg.add(mastLower);
    const mastCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.080, 0.080, 0.06, 12), brassMat);
    mastCollar.position.set(0.30, 1.98, -0.18);
    mg.add(mastCollar);
    const mastUpper = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.054, 0.30, 10), darkMetalMat);
    mastUpper.position.set(0.30, 2.10, -0.18);
    mg.add(mastUpper);

    this.dishGroup.position.set(0.30, 2.24, -0.18);
    const dishPts = [
      new THREE.Vector2(0.02, 0.0),
      new THREE.Vector2(0.12, 0.02),
      new THREE.Vector2(0.24, 0.075),
      new THREE.Vector2(0.34, 0.16),
      new THREE.Vector2(0.37, 0.19),
      new THREE.Vector2(0.34, 0.195),
      new THREE.Vector2(0.10, 0.045),
      new THREE.Vector2(0.02, 0.025),
    ];
    const dishMat = new THREE.MeshStandardMaterial({
      color: '#bd9146',
      roughness: 0.36,
      metalness: 0.68,
      envMapIntensity: 0.55,
      side: THREE.DoubleSide,
    });
    const dish = new THREE.Mesh(new THREE.LatheGeometry(dishPts, 20), dishMat);
    dish.rotation.x = Math.PI * 0.36;
    dish.castShadow = true;
    this.dishGroup.add(dish);

    const dishRim = new THREE.Mesh(new THREE.TorusGeometry(0.355, 0.016, 8, 22), steelMat);
    dishRim.position.set(0, 0.08, 0.165);
    dishRim.rotation.x = Math.PI * 0.36 - Math.PI * 0.5;
    this.dishGroup.add(dishRim);

    const beaconPos = new THREE.Vector3(0, 0.15, 0.22);
    for (let si = 0; si < 3; si++) {
      const ang = (si / 3) * Math.PI * 2 + 0.3;
      const start = new THREE.Vector3(Math.cos(ang) * 0.28, 0.06 + Math.sin(ang) * 0.10, 0.14 - Math.sin(ang) * 0.06);
      const strutCurve = new THREE.LineCurve3(start, beaconPos);
      const strut = new THREE.Mesh(new THREE.TubeGeometry(strutCurve, 2, 0.010, 6, false), darkMetalMat);
      this.dishGroup.add(strut);
    }

    this.coreBeaconMat = new THREE.MeshStandardMaterial({
      color: '#d8f6ff',
      roughness: 0.16,
      metalness: 0.15,
      emissive: new THREE.Color('#48e5ff'),
      emissiveIntensity: 0.35,
    });
    const beacon = new THREE.Mesh(new THREE.OctahedronGeometry(0.085, 1), this.coreBeaconMat);
    beacon.position.copy(beaconPos);
    this.dishGroup.add(beacon);
    mg.add(this.dishGroup);

    // 3 Machined Hexagonal Brass Gadget Part Sockets on the front bay
    const slotXs = [-0.34, 0.0, 0.34];
    for (let i = 0; i < 3; i++) {
      const sx = slotXs[i];
      const bayRecess = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.32, 0.12), darkMetalMat);
      bayRecess.position.set(sx, 0.74, 0.42);
      mg.add(bayRecess);

      const hexDock = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.112, 0.055, 6), steelMat);
      hexDock.rotation.x = Math.PI / 2;
      hexDock.position.set(sx, 0.74, 0.475);
      mg.add(hexDock);

      const collar = new THREE.Mesh(new THREE.TorusGeometry(0.078, 0.018, 8, 16), brassMat);
      collar.position.set(sx, 0.74, 0.505);
      mg.add(collar);

      const coreMat = new THREE.MeshStandardMaterial({
        color: '#62e0ff',
        roughness: 0.18,
        metalness: 0.25,
        emissive: new THREE.Color('#38d8ff'),
        emissiveIntensity: 0.0,
      });
      const coreMesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.072, 0), coreMat);
      coreMesh.position.set(sx, 0.74, 0.52);
      coreMesh.visible = false;
      mg.add(coreMesh);

      const ledBezel = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.040, 0.03, 10), brassMat);
      ledBezel.rotation.x = Math.PI / 2;
      ledBezel.position.set(sx, 0.96, 0.445);
      mg.add(ledBezel);

      const ledMat = new THREE.MeshStandardMaterial({
        color: '#344047',
        roughness: 0.25,
        emissive: new THREE.Color('#5ef29d'),
        emissiveIntensity: 0.0,
      });
      const led = new THREE.Mesh(new THREE.SphereGeometry(0.026, 8, 8), ledMat);
      led.position.set(sx, 0.96, 0.462);
      mg.add(led);

      this.partSlots.push({
        coreMesh,
        coreMat,
        ledMat,
        animLerp: 0,
        filled: false,
        baseY: 0.74,
      });
    }

    // 6-stage recessed repair meter housing + LED bar on upper front panel
    const meterBar = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.08, 0.05), darkMetalMat);
    meterBar.position.set(0, 1.12, 0.425);
    mg.add(meterBar);
    for (let s = 0; s < GAME_CONFIG.hub.totalRepairStages; s++) {
      const stMat = new THREE.MeshStandardMaterial({
        color: '#2d373d',
        roughness: 0.25,
        emissive: new THREE.Color('#ffcf5c'),
        emissiveIntensity: 0.0,
      });
      const stLed = new THREE.Mesh(new THREE.BoxGeometry(0.078, 0.044, 0.035), stMat);
      stLed.position.set(-0.32 + s * 0.128, 1.12, 0.45);
      mg.add(stLed);
      this.stageLedMats.push(stMat);
    }
  }

  private createAnimeFaceTexture(): THREE.CanvasTexture | null {
    if (typeof document === 'undefined') return null;
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 512;
    const ctx = c.getContext('2d');
    if (!ctx) return null;

    // Warm anime skin base with subtle cheek glow & forehead shading
    ctx.fillStyle = '#f6d5bc';
    ctx.fillRect(0, 0, 512, 512);

    const topShade = ctx.createLinearGradient(0, 0, 0, 210);
    topShade.addColorStop(0, 'rgba(218, 165, 132, 0.32)');
    topShade.addColorStop(1, 'rgba(246, 213, 188, 0.0)');
    ctx.fillStyle = topShade;
    ctx.fillRect(0, 0, 512, 210);

    // Front face occupies u in [0.15..0.85] centered at x=256, y=268 (mapped via front face uv)
    const cx = 256;
    const eyeY = 264;
    const eyeDx = 62;

    // Soft anime cheek blush
    for (const side of [-1, 1]) {
      const bx = cx + side * (eyeDx + 10);
      const blush = ctx.createRadialGradient(bx, eyeY + 46, 4, bx, eyeY + 46, 36);
      blush.addColorStop(0, 'rgba(235, 125, 108, 0.34)');
      blush.addColorStop(1, 'rgba(235, 125, 108, 0.0)');
      ctx.fillStyle = blush;
      ctx.beginPath();
      ctx.arc(bx, eyeY + 46, 36, 0, Math.PI * 2);
      ctx.fill();
    }

    // Expressive Japanese anime eyes
    for (const side of [-1, 1]) {
      const ex = cx + side * eyeDx;

      // Sclera (clean oval)
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.ellipse(ex, eyeY, 27, 25, 0, 0, Math.PI * 2);
      ctx.fill();

      // Rich warm amber-brown anime iris gradient
      const irisGrad = ctx.createLinearGradient(ex, eyeY - 22, ex, eyeY + 22);
      irisGrad.addColorStop(0, '#2a1d18');
      irisGrad.addColorStop(0.45, '#593927');
      irisGrad.addColorStop(1, '#9d6b3e');
      ctx.fillStyle = irisGrad;
      ctx.beginPath();
      ctx.ellipse(ex, eyeY + 1, 18.5, 21, 0, 0, Math.PI * 2);
      ctx.fill();

      // Deep pupil
      ctx.fillStyle = '#1b1210';
      ctx.beginPath();
      ctx.ellipse(ex, eyeY + 1, 9.5, 11.5, 0, 0, Math.PI * 2);
      ctx.fill();

      // Warm lower iris crescent glow
      ctx.fillStyle = 'rgba(238, 190, 115, 0.55)';
      ctx.beginPath();
      ctx.ellipse(ex, eyeY + 11, 10, 4.5, 0, 0, Math.PI * 2);
      ctx.fill();

      // Crisp upper-left & lower-right anime specular catchlights
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.ellipse(ex - 7.5, eyeY - 8.5, 6.2, 5.2, -0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(ex + 8, eyeY + 9, 2.8, 0, Math.PI * 2);
      ctx.fill();

      // Bold upper eyelash arch + subtle lower lash line
      ctx.strokeStyle = '#231917';
      ctx.lineWidth = 6.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(ex, eyeY + 6, 30, Math.PI * 1.13, Math.PI * 1.87);
      ctx.stroke();

      ctx.lineWidth = 2.2;
      ctx.strokeStyle = '#6b473a';
      ctx.beginPath();
      ctx.arc(ex, eyeY - 5, 25, Math.PI * 0.22, Math.PI * 0.78);
      ctx.stroke();

      // Friendly expressive eyebrow
      ctx.strokeStyle = '#332621';
      ctx.lineWidth = 5.2;
      ctx.beginPath();
      ctx.moveTo(ex - 26 * side, eyeY - 40);
      ctx.quadraticCurveTo(ex, eyeY - 49, ex + 24 * side, eyeY - 37);
      ctx.stroke();
    }

    // Subtle anime nose line + highlight dot
    ctx.strokeStyle = '#c48f6e';
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - 2, eyeY + 30);
    ctx.lineTo(cx + 3, eyeY + 46);
    ctx.lineTo(cx - 4, eyeY + 49);
    ctx.stroke();

    // Warm friendly reassuring anime smile
    ctx.strokeStyle = '#8b4d3f';
    ctx.lineWidth = 4.2;
    ctx.beginPath();
    ctx.moveTo(cx - 26, eyeY + 78);
    ctx.quadraticCurveTo(cx, eyeY + 94, cx + 26, eyeY + 78);
    ctx.stroke();
    // Subtle lower lip shadow
    ctx.strokeStyle = 'rgba(196, 128, 104, 0.45)';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(cx - 10, eyeY + 96);
    ctx.quadraticCurveTo(cx, eyeY + 99, cx + 10, eyeY + 96);
    ctx.stroke();

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  }

  private createLanternPaperTexture(): THREE.CanvasTexture | null {
    if (typeof document === 'undefined') return null;
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d');
    if (!ctx) return null;

    const grad = ctx.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, '#e8b86a');
    grad.addColorStop(0.5, '#f5e4b8');
    grad.addColorStop(1, '#dfa650');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);

    // Subtle horizontal bamboo ribs on traditional Japanese paper lantern (chochin)
    ctx.strokeStyle = 'rgba(128, 76, 30, 0.36)';
    ctx.lineWidth = 3;
    for (let y = 24; y < 256; y += 28) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(256, y);
      ctx.stroke();
    }

    // Weathered vermilion shrine crest stripe
    ctx.fillStyle = 'rgba(158, 60, 45, 0.78)';
    ctx.fillRect(0, 8, 256, 12);
    ctx.fillRect(0, 236, 256, 12);

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  private buildSurvivorNpc(mats: MaterialLibrary): void {
    const ng = this.npcGroup;
    ng.position.copy(this.npcPos);
    ng.rotation.y = -0.35;

    // Grounded subtle contact shadow disc under feet
    const shadowDisc = new THREE.Mesh(
      new THREE.CircleGeometry(0.36, 18),
      new THREE.MeshBasicMaterial({ color: '#1b241d', transparent: true, opacity: 0.32, depthWrite: false })
    );
    shadowDisc.rotation.x = -Math.PI / 2;
    shadowDisc.position.set(0, 0.02, 0);
    ng.add(shadowDisc);

    // Stylized rigged anime Survivor (Haru) from centralized CharacterFactory (<=2 draw calls!)
    this.survivorChar = CharacterFactory.create({
      id: 'survivor',
      outfit: 'night',
      lod: 'high',
    });
    this.survivorChar.setExpression('worried', true);
    this.survivorChar.setAnimation('hand_torch');
    this.survivorChar.setHandPose('fist');
    ng.add(this.survivorChar.root);

    // Detailed Japanese Chochin/Andon Paper Lantern suspended from right hand socket
    const brassMat = new THREE.MeshStandardMaterial({
      color: '#b88c42',
      roughness: 0.42,
      metalness: 0.64,
      envMapIntensity: 0.5,
    });
    const scarfMat = new THREE.MeshStandardMaterial({
      color: '#9e3c2d',
      roughness: 0.94,
      metalness: 0.0,
      envMapIntensity: 0.18,
    });
    const lanternPaperTex = this.createLanternPaperTexture();
    const lanternGlowMat = new THREE.MeshStandardMaterial({
      color: '#fff1c9',
      map: lanternPaperTex ?? undefined,
      roughness: 0.82,
      metalness: 0.0,
      envMapIntensity: 0.22,
      emissive: new THREE.Color('#ffbe55'),
      emissiveMap: lanternPaperTex ?? undefined,
      emissiveIntensity: 0.9,
    });
    const lanternWoodMat = new THREE.MeshStandardMaterial({
      color: '#4a382b',
      roughness: 0.88,
      metalness: 0.0,
      envMapIntensity: 0.18,
    });

    this.npcLanternPivot.position.set(0, 0, 0);
    // Horizontal wooden/brass hand grip bar + hanging hook loop dropping straight down from palm
    const handleBar = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.085, 10), lanternWoodMat);
    handleBar.rotation.z = Math.PI / 2;
    handleBar.position.set(0, 0, 0);
    this.npcLanternPivot.add(handleBar);

    const bail = new THREE.Mesh(new THREE.TorusGeometry(0.036, 0.0055, 8, 16, Math.PI), brassMat);
    bail.rotation.z = Math.PI;
    bail.position.set(0, -0.004, 0);
    this.npcLanternPivot.add(bail);

    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.0045, 0.0045, 0.060, 6), brassMat);
    cord.position.set(0, -0.068, 0);
    this.npcLanternPivot.add(cord);

    const capTop = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.068, 0.022, 14), lanternWoodMat);
    capTop.position.set(0, -0.105, 0);
    this.npcLanternPivot.add(capTop);

    const lanternBodyPts = [
      new THREE.Vector2(0.058, 0.0),
      new THREE.Vector2(0.078, 0.045),
      new THREE.Vector2(0.084, 0.10),
      new THREE.Vector2(0.078, 0.155),
      new THREE.Vector2(0.058, 0.20),
    ];
    const lanternBody = new THREE.Mesh(new THREE.LatheGeometry(lanternBodyPts, 16), lanternGlowMat);
    lanternBody.position.set(0, -0.305, 0);
    this.npcLanternPivot.add(lanternBody);

    const capBot = new THREE.Mesh(new THREE.CylinderGeometry(0.064, 0.054, 0.022, 14), lanternWoodMat);
    capBot.position.set(0, -0.315, 0);
    this.npcLanternPivot.add(capBot);

    const tassel = new THREE.Mesh(new THREE.ConeGeometry(0.015, 0.054, 8), scarfMat);
    tassel.position.set(0, -0.352, 0);
    this.npcLanternPivot.add(tassel);

    this.survivorChar.rightHandAttach.add(this.npcLanternPivot);
  }

  public setProgress(attachedInCurrentStage: number, repairProgress: number): void {
    const allComplete = repairProgress >= GAME_CONFIG.hub.totalRepairStages;
    const filledSlots = allComplete ? this.partSlots.length : Math.min(this.partSlots.length, attachedInCurrentStage);
    for (let i = 0; i < this.partSlots.length; i++) {
      const slot = this.partSlots[i];
      const shouldFill = i < filledSlots;
      slot.filled = shouldFill;
      if (shouldFill) {
        slot.coreMesh.visible = true;
        if (slot.animLerp < 0.01) slot.animLerp = 1;
        slot.coreMat.emissiveIntensity = 1.1;
        slot.ledMat.emissiveIntensity = 1.3;
      } else {
        slot.coreMesh.visible = false;
        slot.animLerp = 0;
        slot.coreMat.emissiveIntensity = 0;
        slot.ledMat.emissiveIntensity = 0;
      }
    }

    this.currentRepairProgress = repairProgress;
    for (let s = 0; s < this.stageLedMats.length; s++) {
      this.stageLedMats[s].emissiveIntensity = s < repairProgress ? 1.5 : 0.0;
    }
    if (this.midStageHaloMat) {
      this.midStageHaloMat.emissiveIntensity = repairProgress >= 3 ? 1.35 : 0.0;
    }
  }

  public triggerAttachAnimation(attachedNowTotal: number, repairProgress: number): void {
    this.attachPulseTimer = 1.8;
    this.currentRepairProgress = repairProgress;
    const allComplete = repairProgress >= GAME_CONFIG.hub.totalRepairStages;
    const filledSlots = allComplete ? this.partSlots.length : Math.min(this.partSlots.length, attachedNowTotal);
    for (let i = 0; i < this.partSlots.length; i++) {
      const slot = this.partSlots[i];
      const shouldFill = i < filledSlots;
      if (shouldFill && !slot.filled) {
        slot.filled = true;
        slot.coreMesh.visible = true;
        slot.animLerp = 0.01; // animate sliding into the socket!
      }
      if (shouldFill) {
        slot.coreMat.emissiveIntensity = 1.35;
        slot.ledMat.emissiveIntensity = 1.5;
      }
    }
    for (let s = 0; s < this.stageLedMats.length; s++) {
      this.stageLedMats[s].emissiveIntensity = s < repairProgress ? 1.5 : 0.0;
    }
    if (this.midStageHaloMat) {
      this.midStageHaloMat.emissiveIntensity = repairProgress >= 3 ? 1.8 : 0.0;
    }
  }

  public update(dt: number, elapsed: number, playerPos?: THREE.Vector3): void {
    // Gentle dish sweep and beacon pulse
    this.dishGroup.rotation.y = Math.sin(elapsed * 0.55) * 0.42;
    const allComplete = this.currentRepairProgress >= GAME_CONFIG.hub.totalRepairStages;
    if (allComplete) {
      // Repair 6/6: Machine glows bright and rock-steady (Task 10E)
      this.coreBeaconMat.emissiveIntensity = 2.6 + (this.attachPulseTimer > 0 ? 0.6 : 0);
      if (this.midStageHaloMat) {
        this.midStageHaloMat.emissiveIntensity = 2.15 + (this.attachPulseTimer > 0 ? 0.4 : 0);
      }
    } else {
      const filledCount = this.partSlots.filter((s) => s.filled).length;
      const stageBonus = this.currentRepairProgress >= 3 ? 0.55 : 0;
      const baseBeacon = 0.3 + filledCount * 0.35 + stageBonus + (this.attachPulseTimer > 0 ? 1.1 : 0);
      this.coreBeaconMat.emissiveIntensity = baseBeacon + Math.sin(elapsed * 3.2) * 0.16;
      if (this.midStageHaloMat && this.currentRepairProgress >= 3) {
        this.midStageHaloMat.emissiveIntensity = 1.15 + Math.sin(elapsed * 2.6) * 0.35 + (this.attachPulseTimer > 0 ? 0.8 : 0);
      }
    }

    if (this.attachPulseTimer > 0) {
      this.attachPulseTimer = Math.max(0, this.attachPulseTimer - dt);
    }

    // Animate newly attached parts sliding & locking into their sockets
    for (let i = 0; i < this.partSlots.length; i++) {
      const slot = this.partSlots[i];
      if (!slot.filled) continue;
      if (slot.animLerp < 1) {
        slot.animLerp = Math.min(1, slot.animLerp + dt * 2.2);
      }
      const ease = 1 - Math.pow(1 - slot.animLerp, 3);
      slot.coreMesh.position.y = slot.baseY + (1 - ease) * 0.42;
      slot.coreMesh.position.z = 0.52 + (1 - ease) * 0.38;
      slot.coreMesh.rotation.y = elapsed * 1.4 + i * 1.1;
      slot.coreMesh.rotation.x = Math.sin(elapsed * 1.1 + i) * 0.25;
    }

    // Gentle lantern pendulum sway, natural blinking & smooth head tracking on CharacterFactory rig
    this.npcLanternPivot.rotation.z = Math.sin(elapsed * 1.8) * 0.085;
    this.npcLanternPivot.rotation.x = Math.cos(elapsed * 1.45) * 0.05;

    let targetYaw = 0;
    let targetPitch = 0;
    if (playerPos) {
      const dist = this.npcPos.distanceTo(playerPos);
      if (dist < 12) {
        const angToPlayer = Math.atan2(playerPos.x - this.npcPos.x, playerPos.z - this.npcPos.z);
        targetYaw = THREE.MathUtils.clamp(
          Math.atan2(Math.sin(angToPlayer - this.npcGroup.rotation.y), Math.cos(angToPlayer - this.npcGroup.rotation.y)),
          -0.82,
          0.82
        );
        targetPitch = THREE.MathUtils.clamp((this.npcPos.y + 1.2 - playerPos.y) * 0.06, -0.18, 0.18);
        this.survivorChar.setEyeLookTarget(targetYaw * 0.6, -targetPitch);
      } else {
        this.survivorChar.setEyeLookTarget(0, 0);
      }
    }
    this.npcHeadYaw = THREE.MathUtils.lerp(this.npcHeadYaw, targetYaw, Math.min(1, dt * 4.2));
    this.npcHeadPitch = THREE.MathUtils.lerp(this.npcHeadPitch, targetPitch, Math.min(1, dt * 3.5));
    this.survivorChar.setOutfit(allComplete ? 'finale' : 'night');
    this.survivorChar.update(dt, elapsed, this.npcHeadYaw, this.npcHeadPitch);
  }

  public getInteractables(opts: {
    carriedCount: number;
    onAttachParts: () => string;
    onTalkNpc: () => string;
  }): Interactable[] {
    const out: Interactable[] = [];
    const range = Math.max(GAME_CONFIG.interaction.maxRange, 2.5);

    if (opts.carriedCount > 0) {
      out.push({
        id: 'hub_repair_machine',
        label: `${NAMES.prompts.attachParts} (${opts.carriedCount})`,
        range,
        position: new THREE.Vector3(this.machinePos.x, this.machinePos.y + 1.05, this.machinePos.z),
        targetObject: this.machineGroup,
        onInteract: opts.onAttachParts,
      });
    }

    out.push({
      id: 'hub_survivor_npc',
      label: `${NAMES.prompts.talkNpc} to ${NAMES.survivorNpc}`,
      range,
      position: new THREE.Vector3(this.npcPos.x, this.npcPos.y + 1.35, this.npcPos.z),
      targetObject: this.npcGroup,
      onInteract: opts.onTalkNpc,
    });

    return out;
  }
}
