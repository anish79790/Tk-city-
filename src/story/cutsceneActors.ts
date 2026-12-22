import * as THREE from 'three';
import type { ActorAnimName } from './cutsceneTypes';
import { applyAnimeCelShadingToSubtree } from '../tsukimidai/shared/animeCelShading';
import { batchStaticSubtree } from '../tsukimidai/shared/staticSceneBatcher';
import {
  CharacterFactory,
  type CharacterAnimationName,
  type CharacterExpression,
  type CharacterLodTier,
  type StylizedHumanCharacter,
} from '../tsukimidai/characters/characterFactory';
import type { CharacterOutfitId } from '../config/characters';

/**
 * Interface behind which procedural actors live so cutscene logic stays decoupled
 * from the underlying character rig implementation.
 */
export interface ICutsceneActor {
  readonly id: string;
  readonly root: THREE.Group;
  setPose(x: number, y: number, z: number, yaw: number): void;
  setVisible(visible: boolean): void;
  setAnimation(anim: ActorAnimName, dt: number, elapsed: number): void;
  setTalkBlip?(active: boolean): void;
  setExpression?(expr: CharacterExpression): void;
  setOutfit?(outfit: CharacterOutfitId): void;
  setLod?(lod: CharacterLodTier): void;
  dispose(): void;
}

/**
 * Stylized ~1.3 m anime human actor (Ren / Haru) powered by CharacterFactory.
 * Supports full skeletal animations, blinking, expressions, talk-blip lip movement,
 * swappable day/night/finale outfits, and handheld torch staging for C2.
 */
export class StylisedKidActor implements ICutsceneActor {
  public readonly id: string;
  public readonly root = new THREE.Group();

  private readonly character: StylizedHumanCharacter;
  private readonly handheldTorch = new THREE.Group();
  private readonly ownedGeos: THREE.BufferGeometry[] = [];
  private readonly ownedMats: THREE.Material[] = [];

  private expressionOverride: CharacterExpression | null = null;
  private isTalking = false;

  constructor(variant: 'player' | 'survivor') {
    this.id = variant;
    this.root.name = `cutscene_actor_${variant}`;

    this.character = CharacterFactory.create({
      id: variant,
      outfit: variant === 'survivor' ? 'night' : 'day',
      lod: 'high',
    });
    this.root.add(this.character.root);

    // Torch prop attached to right hand bone socket (visible during hand_torch beat in C2)
    const torchBody = new THREE.Mesh(
      this.trackGeo(new THREE.CylinderGeometry(0.020, 0.016, 0.16, 10)),
      this.trackMat(new THREE.MeshStandardMaterial({ color: '#d95442', roughness: 0.45 }))
    );
    torchBody.rotation.x = Math.PI / 2;
    const torchLens = new THREE.Mesh(
      this.trackGeo(new THREE.CylinderGeometry(0.025, 0.021, 0.028, 10)),
      this.trackMat(
        new THREE.MeshStandardMaterial({
          color: '#fff6d0',
          emissive: '#ffdf8c',
          emissiveIntensity: 1.4,
        })
      )
    );
    torchLens.rotation.x = Math.PI / 2;
    torchLens.position.set(0, 0, 0.09);
    this.handheldTorch.add(torchBody, torchLens);
    this.handheldTorch.position.set(0, -0.02, 0.06);
    this.handheldTorch.visible = false;
    this.character.rightHandAttach.add(this.handheldTorch);
  }

  private trackGeo<T extends THREE.BufferGeometry>(g: T): T {
    this.ownedGeos.push(g);
    return g;
  }

  private trackMat<T extends THREE.Material>(m: T): T {
    this.ownedMats.push(m);
    return m;
  }

  public setPose(x: number, y: number, z: number, yaw: number): void {
    this.root.position.set(x, y, z);
    this.root.rotation.y = yaw;
  }

  public setVisible(visible: boolean): void {
    this.root.visible = visible;
  }

  public setTalkBlip(active: boolean): void {
    this.isTalking = active;
    this.character.setTalkBlip(active);
  }

  public setExpression(expr: CharacterExpression): void {
    this.expressionOverride = expr;
    this.character.setExpression(expr, true);
  }

  public setOutfit(outfit: CharacterOutfitId): void {
    this.character.setOutfit(outfit);
  }

  public setLod(lod: CharacterLodTier): void {
    this.character.setLod(lod);
  }

  public setAnimation(anim: ActorAnimName, dt: number, elapsed: number): void {
    this.handheldTorch.visible = anim === 'hand_torch';

    let mappedAnim: CharacterAnimationName = 'idle';
    let autoExpr: CharacterExpression = this.id === 'survivor' ? 'worried' : 'neutral';

    switch (anim) {
      case 'idle':
        mappedAnim = this.isTalking ? 'talk' : 'idle';
        break;
      case 'walk':
        mappedAnim = 'walk';
        break;
      case 'look':
        mappedAnim = 'look_around';
        autoExpr = 'worried';
        break;
      case 'sit':
        mappedAnim = 'sit';
        break;
      case 'startled':
        mappedAnim = 'scared_idle';
        autoExpr = 'scared';
        break;
      case 'hand_torch':
        mappedAnim = 'hand_torch';
        autoExpr = 'determined';
        break;
    }

    if (!this.expressionOverride) {
      this.character.setExpression(autoExpr, true);
    }
    this.character.setHandPose(anim === 'hand_torch' ? 'fist' : 'open');
    this.character.setAnimation(mappedAnim);
    this.character.update(dt, elapsed);
  }

  public dispose(): void {
    this.character.dispose();
    this.root.parent?.remove(this.root);
    for (const g of this.ownedGeos) g.dispose();
    for (const m of this.ownedMats) m.dispose();
  }
}

/**
 * Lightweight 3D commuter train car for C1 Train Arrival (approaches platform, opens doors,
 * departs with glowing red tail lights into the golden dusk).
 */
export class CutsceneTrainActor implements ICutsceneActor {
  public readonly id = 'train';
  public readonly root = new THREE.Group();
  private readonly doorLeft: THREE.Group;
  private readonly doorRight: THREE.Group;
  private readonly swayStraps: Array<{ pivot: THREE.Group; phase: number }> = [];
  private readonly tailLightMat: THREE.MeshStandardMaterial;
  private readonly ownedGeos: THREE.BufferGeometry[] = [];
  private readonly ownedMats: THREE.Material[] = [];
  private readonly ownedTex: THREE.Texture[] = [];
  private doorOpen01 = 0;
  private swayClock = 0;

  constructor() {
    this.root.name = 'cutscene_train_car';

    // Procedural HD textures for commuter carriage interior & signage
    const floorTex = this.createFloorTex();
    const seatTex = this.createMoquetteSeatTex();
    const adTexA = this.createHangingAdTex('TSUKIMIDAI SUMMER', '月見台 納涼祭', '#2d5c8f', '#f7e5b6');
    const adTexB = this.createHangingAdTex('VALLEY EXPRESS', '夕暮れ各駅停車', '#8c3f36', '#faf1dc');
    const routeMapTex = this.createRouteMapTex();
    const ledSignTex = this.createDoorLedTex();

    // HD Semi-Realistic Anime PBR-Cel Materials
    const extCreamMat = this.trackMat(new THREE.MeshStandardMaterial({ color: '#ece7da', roughness: 0.44, metalness: 0.08 }));
    const extBlueStripeMat = this.trackMat(new THREE.MeshStandardMaterial({ color: '#396b9e', roughness: 0.42, metalness: 0.12 }));
    const extGoldTrimMat = this.trackMat(new THREE.MeshStandardMaterial({ color: '#e4b846', roughness: 0.36, metalness: 0.25 }));
    const roofMat = this.trackMat(new THREE.MeshStandardMaterial({ color: '#78828c', roughness: 0.65, metalness: 0.2 }));
    const underbodyMat = this.trackMat(new THREE.MeshStandardMaterial({ color: '#2b3036', roughness: 0.78, metalness: 0.35 }));
    const steelMat = this.trackMat(new THREE.MeshStandardMaterial({ color: '#bcc6d0', roughness: 0.24, metalness: 0.78 }));
    const chromeMat = this.trackMat(new THREE.MeshStandardMaterial({ color: '#e2e8ee', roughness: 0.16, metalness: 0.88 }));
    const rubberMat = this.trackMat(new THREE.MeshStandardMaterial({ color: '#24272b', roughness: 0.88 }));

    const intWallMat = this.trackMat(new THREE.MeshStandardMaterial({ color: '#f3ede0', emissive: '#ffe6bd', emissiveIntensity: 0.28, roughness: 0.68 }));
    const intLowerPanelMat = this.trackMat(new THREE.MeshStandardMaterial({ color: '#e4dccb', emissive: '#ffdfb0', emissiveIntensity: 0.24, roughness: 0.72 }));
    const intCeilingMat = this.trackMat(new THREE.MeshStandardMaterial({ color: '#faf6ec', emissive: '#ffedd0', emissiveIntensity: 0.34, roughness: 0.62 }));
    const floorMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: floorTex ? '#ffffff' : '#9aa0a6',
        map: floorTex ?? undefined,
        emissive: '#ffdfb0',
        emissiveIntensity: 0.16,
        roughness: 0.74,
      })
    );
    const yellowStripMat = this.trackMat(new THREE.MeshStandardMaterial({ color: '#f2c63b', emissive: '#e5b832', emissiveIntensity: 0.18, roughness: 0.56 }));
    const seatMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: seatTex ? '#ffffff' : '#4a7a5c',
        map: seatTex ?? undefined,
        emissive: '#4d6b52',
        emissiveIntensity: 0.22,
        roughness: 0.86,
      })
    );
    const seatBaseMat = this.trackMat(new THREE.MeshStandardMaterial({ color: '#8e969e', roughness: 0.46, metalness: 0.45 }));
    const woodArmMat = this.trackMat(new THREE.MeshStandardMaterial({ color: '#7d5534', roughness: 0.52 }));
    const blindMat = this.trackMat(new THREE.MeshStandardMaterial({ color: '#dfd3bc', roughness: 0.82 }));
    const strapBandMat = this.trackMat(new THREE.MeshStandardMaterial({ color: '#3b3c40', roughness: 0.82 }));
    const strapRingMat = this.trackMat(new THREE.MeshStandardMaterial({ color: '#f4f2ea', roughness: 0.34 }));
    const glassMat = this.trackMat(
      new THREE.MeshPhysicalMaterial({
        color: '#d8eef8',
        transparent: true,
        opacity: 0.22,
        roughness: 0.08,
        metalness: 0.05,
        depthWrite: false,
      })
    );
    const doorGlassMat = this.trackMat(
      new THREE.MeshPhysicalMaterial({
        color: '#cce4f2',
        transparent: true,
        opacity: 0.28,
        roughness: 0.1,
        depthWrite: false,
      })
    );
    const fluorMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#fffbf0',
        emissive: '#ffefc8',
        emissiveIntensity: 1.45,
        roughness: 0.2,
      })
    );
    const headlightMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#fff6d8',
        emissive: '#ffdf96',
        emissiveIntensity: 2.0,
      })
    );
    this.tailLightMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#ff4444',
        emissive: '#ff2222',
        emissiveIntensity: 2.2,
      })
    );

    const addPart = (
      parent: THREE.Object3D,
      geo: THREE.BufferGeometry,
      mat: THREE.Material,
      x: number,
      y: number,
      z: number,
      castShadow = false
    ): THREE.Mesh => {
      const m = new THREE.Mesh(this.trackGeo(geo), mat);
      m.position.set(x, y, z);
      m.castShadow = castShadow;
      m.receiveShadow = true;
      parent.add(m);
      return m;
    };

    const carLen = 22.0;
    const halfW = 1.33; // Outer wall X = +-1.33, inner wall X = +-1.25
    const floorY = 0.76;
    const ceilY = 3.16;

    // 1. Underframe, bogies & steel wheels (y: 0.0 .. 0.74)
    addPart(this.root, new THREE.BoxGeometry(2.58, 0.24, carLen), underbodyMat, 0, 0.62, 0, true);
    for (const bz of [-7.2, 7.2]) {
      addPart(this.root, new THREE.BoxGeometry(2.1, 0.32, 2.6), underbodyMat, 0, 0.34, bz);
      for (const wz of [-0.88, 0.88]) {
        const axle = addPart(this.root, new THREE.CylinderGeometry(0.06, 0.06, 1.85, 8), underbodyMat, 0, 0.32, bz + wz);
        axle.rotation.z = Math.PI / 2;
        for (const wx of [-0.82, 0.82]) {
          const wheel = addPart(this.root, new THREE.CylinderGeometry(0.32, 0.32, 0.11, 14), steelMat, wx, 0.32, bz + wz);
          wheel.rotation.z = Math.PI / 2;
        }
      }
    }

    // 2. Interior Floor + Yellow Safety Door Thresholds
    addPart(this.root, new THREE.BoxGeometry(2.56, 0.05, carLen - 0.16), floorMat, 0, floorY - 0.025, 0);
    for (const dz of [-7.2, 0, 7.2]) {
      for (const sx of [-1.14, 1.14]) {
        addPart(this.root, new THREE.BoxGeometry(0.24, 0.008, 1.46), yellowStripMat, sx, floorY + 0.004, dz);
      }
    }

    // 3. Curved Ceiling, Recessed Fluorescent Light Strips & Roof AC Pods
    addPart(this.root, new THREE.BoxGeometry(2.68, 0.18, carLen), roofMat, 0, ceilY + 0.14, 0, true);
    addPart(this.root, new THREE.BoxGeometry(1.72, 0.04, carLen - 0.24), intCeilingMat, 0, ceilY, 0);
    // Angled interior ceiling coves along both sides
    for (const side of [-1, 1]) {
      const cove = addPart(this.root, new THREE.BoxGeometry(0.58, 0.04, carLen - 0.24), intCeilingMat, side * 1.04, ceilY - 0.14, 0);
      cove.rotation.z = side * 0.48;
      // Roof HVAC pods outside
      for (const az of [-6.0, 0, 6.0]) {
        addPart(this.root, new THREE.BoxGeometry(1.48, 0.26, 2.65), roofMat, 0, ceilY + 0.34, az, true);
      }
      // Fluorescent interior ceiling light tubes (2 rows)
      for (const lz of [-8.8, -5.4, -2.0, 2.0, 5.4, 8.8]) {
        addPart(this.root, new THREE.BoxGeometry(0.14, 0.04, 1.38), fluorMat, side * 0.44, ceilY - 0.025, lz);
      }
    }
    // Central ceiling AC diffuser duct
    addPart(this.root, new THREE.BoxGeometry(0.36, 0.05, carLen - 1.2), seatBaseMat, 0, ceilY - 0.025, 0);

    // 4. Hollow Layered Side Walls with REAL Open Panoramic Windows (both -X and +X)
    // Door openings are centered at z = -7.2, 0.0, +7.2 (each width 1.44m -> half = 0.72m)
    const wallSegments: Array<[number, number, boolean]> = [
      [-10.9, -7.92, true],  // North end window bay
      [-6.48, -0.72, true],  // Mid-North 2-window bay (Shot 1 camera looks out here!)
      [0.72, 6.48, true],    // Mid-South 2-window bay
      [7.92, 10.9, true],    // South end window bay
    ];

    const buildWindowBay = (side: -1 | 1, zStart: number, zEnd: number) => {
      const len = zEnd - zStart;
      const zMid = (zStart + zEnd) * 0.5;
      const xOut = side * (halfW - 0.025);
      const xIn = side * (halfW - 0.075);

      // Lower solid body wall below windows (y: floorY .. 1.54)
      addPart(this.root, new THREE.BoxGeometry(0.06, 0.80, len), extCreamMat, xOut, floorY + 0.40, zMid, true);
      addPart(this.root, new THREE.BoxGeometry(0.04, 0.78, len), intLowerPanelMat, xIn, floorY + 0.39, zMid);
      // Exterior blue + gold commuter livery stripes
      addPart(this.root, new THREE.BoxGeometry(0.02, 0.34, len + 0.02), extBlueStripeMat, side * (halfW + 0.01), 1.18, zMid);
      addPart(this.root, new THREE.BoxGeometry(0.02, 0.07, len + 0.02), extGoldTrimMat, side * (halfW + 0.015), 1.41, zMid);
      // Brushed aluminum interior window sill
      addPart(this.root, new THREE.BoxGeometry(0.11, 0.035, len), steelMat, side * (halfW - 0.055), 1.55, zMid);

      // Upper wall header above windows (y: 2.66 .. ceilY)
      const headH = ceilY - 2.66;
      addPart(this.root, new THREE.BoxGeometry(0.06, headH, len), extCreamMat, xOut, 2.66 + headH * 0.5, zMid, true);
      addPart(this.root, new THREE.BoxGeometry(0.04, headH, len), intWallMat, xIn, 2.66 + headH * 0.5, zMid);
      addPart(this.root, new THREE.BoxGeometry(0.02, 0.14, len + 0.02), extBlueStripeMat, side * (halfW + 0.01), 2.84, zMid);

      // End corner pillars framing the window bay + center mullion for wide 5.76m bays
      const pillarZs = len > 4.0 ? [zStart + 0.12, zMid, zEnd - 0.12] : [zStart + 0.12, zEnd - 0.12];
      for (const pz of pillarZs) {
        addPart(this.root, new THREE.BoxGeometry(0.09, 1.14, 0.24), extCreamMat, side * (halfW - 0.04), 2.10, pz);
        addPart(this.root, new THREE.BoxGeometry(0.05, 1.14, 0.20), intWallMat, xIn, 2.10, pz);
      }

      // Real recessed transparent glass panes + slim aluminum transom bar + rolled sun blind
      const panes: Array<[number, number]> = len > 4.0
        ? [[zStart + 0.24, zMid - 0.12], [zMid + 0.12, zEnd - 0.24]]
        : [[zStart + 0.24, zEnd - 0.24]];

      for (let i = 0; i < panes.length; i++) {
        const [p0, p1] = panes[i];
        const pw = p1 - p0;
        const pMid = (p0 + p1) * 0.5;
        addPart(this.root, new THREE.BoxGeometry(0.016, 1.08, pw), glassMat, side * (halfW - 0.045), 2.10, pMid);
        // Horizontal brushed-aluminum sash bar
        addPart(this.root, new THREE.BoxGeometry(0.032, 0.032, pw), steelMat, side * (halfW - 0.045), 2.34, pMid);
        // Partially pulled sun-blind at top of window
        const blindDrop = i % 2 === 0 ? 0.18 : 0.09;
        addPart(this.root, new THREE.BoxGeometry(0.016, blindDrop, pw - 0.06), blindMat, side * (halfW - 0.08), 2.64 - blindDrop * 0.5, pMid);
        addPart(this.root, new THREE.BoxGeometry(0.028, 0.025, pw - 0.04), steelMat, side * (halfW - 0.08), 2.64 - blindDrop, pMid);
      }
    };

    for (const side of [-1, 1] as Array<-1 | 1>) {
      for (const [z0, z1] of wallSegments) {
        buildWindowBay(side, z0, z1);
      }
      // Door bay upper headers above doorways (y: 2.74 .. ceilY)
      for (const dz of [-7.2, 0, 7.2]) {
        const headerH = ceilY - 2.74;
        addPart(this.root, new THREE.BoxGeometry(0.08, headerH, 1.44), extCreamMat, side * (halfW - 0.03), 2.74 + headerH * 0.5, dz);
        addPart(this.root, new THREE.BoxGeometry(0.04, headerH, 1.44), intWallMat, side * (halfW - 0.075), 2.74 + headerH * 0.5, dz);
        // Illuminated route map / station display above each doorway inside!
        if (routeMapTex) {
          const mapPlane = new THREE.Mesh(
            this.trackGeo(new THREE.PlaneGeometry(1.16, 0.24)),
            this.trackMat(new THREE.MeshStandardMaterial({ map: routeMapTex, roughness: 0.42 }))
          );
          mapPlane.position.set(side * (halfW - 0.105), 2.94, dz);
          mapPlane.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2;
          this.root.add(mapPlane);
        }
      }
    }

    // Glowing LED destination header specifically above the center +X platform doors (`月見台 TSUKIMIDAI`)
    if (ledSignTex) {
      const ledPanel = new THREE.Mesh(
        this.trackGeo(new THREE.PlaneGeometry(1.12, 0.16)),
        this.trackMat(
          new THREE.MeshStandardMaterial({
            map: ledSignTex,
            emissive: '#ffcf72',
            emissiveMap: ledSignTex,
            emissiveIntensity: 0.9,
            roughness: 0.2,
          })
        )
      );
      ledPanel.position.set(halfW - 0.106, 2.78, 0);
      ledPanel.rotation.y = -Math.PI / 2;
      this.root.add(ledPanel);
    }

    // 5. Detailed Glazed Sliding Stainless Double Doors
    const buildDoorLeaf = (side: -1 | 1): THREE.Group => {
      const leaf = new THREE.Group();
      const w = 0.71;
      const h = 1.98;
      // Lower stainless door body
      addPart(leaf, new THREE.BoxGeometry(0.055, 0.96, w), steelMat, 0, 0.48, 0);
      // Upper stainless frame around recessed transparent door window
      addPart(leaf, new THREE.BoxGeometry(0.055, 0.22, w), steelMat, 0, h - 0.11, 0);
      addPart(leaf, new THREE.BoxGeometry(0.055, 0.80, 0.11), steelMat, 0, 1.36, -w * 0.5 + 0.055);
      addPart(leaf, new THREE.BoxGeometry(0.055, 0.80, 0.11), steelMat, 0, 1.36, w * 0.5 - 0.055);
      // Black rubber window gasket + transparent glass pane
      addPart(leaf, new THREE.BoxGeometry(0.062, 0.82, 0.03), rubberMat, 0, 1.36, -w * 0.5 + 0.11);
      addPart(leaf, new THREE.BoxGeometry(0.062, 0.82, 0.03), rubberMat, 0, 1.36, w * 0.5 - 0.11);
      addPart(leaf, new THREE.BoxGeometry(0.018, 0.78, w - 0.22), doorGlassMat, 0, 1.36, 0);
      // Yellow safety edge stripe on interior face
      addPart(leaf, new THREE.BoxGeometry(0.012, h - 0.08, 0.045), yellowStripMat, -side * 0.03, h * 0.5, 0);
      return leaf;
    };

    // Animated center +X platform doors (z = 0, slide open smoothly in setAnimation!)
    this.doorLeft = buildDoorLeaf(1);
    this.doorLeft.position.set(halfW - 0.04, floorY, -0.36);
    this.doorRight = buildDoorLeaf(1);
    this.doorRight.position.set(halfW - 0.04, floorY, 0.36);
    this.root.add(this.doorLeft, this.doorRight);

    // Closed matching stainless glazed doors on remaining 5 doorway bays
    for (const [side, dz] of [
      [-1, -7.2],
      [-1, 0],
      [-1, 7.2],
      [1, -7.2],
      [1, 7.2],
    ] as Array<[-1 | 1, number]>) {
      for (const zSign of [-1, 1]) {
        const staticLeaf = buildDoorLeaf(side);
        staticLeaf.position.set(side * (halfW - 0.04), floorY, dz + zSign * 0.36);
        this.root.add(staticLeaf);
      }
    }

    // 6. Plush Moss-Green Long Bench Seats + End Partitions + Vertical Stanchions
    const seatBays: Array<[number, number]> = [
      [-10.4, -8.1],
      [-6.25, -0.95],
      [0.95, 6.25],
      [8.1, 10.4],
    ];
    for (const side of [-1, 1] as Array<-1 | 1>) {
      for (const [sz0, sz1] of seatBays) {
        const sLen = sz1 - sz0;
        const sMid = (sz0 + sz1) * 0.5;
        // Metal heater pedestal base
        addPart(this.root, new THREE.BoxGeometry(0.42, 0.32, sLen - 0.06), seatBaseMat, side * 1.02, floorY + 0.16, sMid);
        // Sculpted moss-green moquette seat cushion
        addPart(this.root, new THREE.BoxGeometry(0.48, 0.11, sLen), seatMat, side * 0.99, floorY + 0.375, sMid);
        // Angled plush backrest cushion
        const back = addPart(this.root, new THREE.BoxGeometry(0.11, 0.44, sLen), seatMat, side * 1.18, floorY + 0.62, sMid);
        back.rotation.z = side * 0.14;
        // End divider panels + wooden armrest caps + chrome stanchion poles flanking each doorway!
        for (const ez of [sz0, sz1]) {
          addPart(this.root, new THREE.BoxGeometry(0.50, 0.72, 0.04), intLowerPanelMat, side * 0.99, floorY + 0.42, ez);
          addPart(this.root, new THREE.BoxGeometry(0.52, 0.045, 0.065), woodArmMat, side * 0.99, floorY + 0.79, ez);
          // Full-height chrome vertical stanchion pole
          addPart(this.root, new THREE.CylinderGeometry(0.018, 0.018, ceilY - floorY - 0.08, 10), chromeMat, side * 0.74, (floorY + ceilY) * 0.5, ez);
        }
      }

      // Overhead Chrome Luggage Racks (above windows at y = 2.48)
      for (const [rz0, rz1] of [[-6.3, -0.9], [0.9, 6.3]]) {
        const rLen = rz1 - rz0;
        const rMid = (rz0 + rz1) * 0.5;
        for (const rx of [0.84, 0.96, 1.08, 1.18]) {
          const bar = addPart(this.root, new THREE.CylinderGeometry(0.008, 0.008, rLen, 6), chromeMat, side * rx, 2.50, rMid);
          bar.rotation.x = Math.PI / 2;
        }
        for (const bz of [rz0 + 0.15, rMid, rz1 - 0.15]) {
          addPart(this.root, new THREE.BoxGeometry(0.42, 0.025, 0.03), chromeMat, side * 1.03, 2.49, bz);
        }
      }

      // Overhead Grab Rails + Gently Swaying Tsurikawa Commuter Straps!
      const rail = addPart(this.root, new THREE.CylinderGeometry(0.015, 0.015, carLen - 1.4, 8), chromeMat, side * 0.64, 2.58, 0);
      rail.rotation.x = Math.PI / 2;

      for (let sz = -9.6; sz <= 9.6; sz += 1.6) {
        const pivot = new THREE.Group();
        pivot.position.set(side * 0.64, 2.58, sz);
        // Vertical nylon strap
        addPart(pivot, new THREE.BoxGeometry(0.012, 0.24, 0.028), strapBandMat, 0, -0.12, 0);
        // Circular white plastic commuter grip ring
        const ring = addPart(pivot, new THREE.TorusGeometry(0.056, 0.011, 8, 16), strapRingMat, 0, -0.29, 0);
        ring.rotation.y = Math.PI / 2;
        this.root.add(pivot);
        this.swayStraps.push({ pivot, phase: sz * 0.45 + side * 0.7 });
      }
    }

    // 7. Hanging Vintage Nakazuri Ceiling Ad Posters along Center Aisle
    for (let i = 0; i < 4; i++) {
      const az = -7.8 + i * 5.2;
      const adTex = i % 2 === 0 ? adTexA : adTexB;
      const adMat = this.trackMat(
        new THREE.MeshStandardMaterial({
          color: adTex ? '#ffffff' : '#faf0d8',
          map: adTex ?? undefined,
          roughness: 0.65,
          side: THREE.DoubleSide,
        })
      );
      addPart(this.root, new THREE.BoxGeometry(0.84, 0.022, 0.022), chromeMat, 0, ceilY - 0.06, az);
      addPart(this.root, new THREE.PlaneGeometry(0.76, 0.34), adMat, 0, ceilY - 0.25, az);
    }

    // 8. Front (-Z) & Rear (+Z) Cabin Bulkheads, Gangway Glass Doors, Headlights & Tail Lights
    for (const zSign of [-1, 1] as Array<-1 | 1>) {
      const ez = zSign * (carLen * 0.5 - 0.06);
      // Left & right bulkhead panels flanking central gangway door
      for (const sx of [-0.88, 0.88]) {
        addPart(this.root, new THREE.BoxGeometry(0.84, ceilY - floorY, 0.12), extCreamMat, sx, (floorY + ceilY) * 0.5, ez, true);
        addPart(this.root, new THREE.BoxGeometry(0.80, ceilY - floorY - 0.06, 0.03), intWallMat, sx, (floorY + ceilY) * 0.5, ez - zSign * 0.07);
      }
      // Header above gangway door + lower sill + glazed gangway door
      addPart(this.root, new THREE.BoxGeometry(0.92, 0.46, 0.12), extCreamMat, 0, ceilY - 0.23, ez);
      addPart(this.root, new THREE.BoxGeometry(0.84, 0.96, 0.08), steelMat, 0, floorY + 0.48, ez);
      addPart(this.root, new THREE.BoxGeometry(0.74, 0.94, 0.025), doorGlassMat, 0, floorY + 1.44, ez);
    }

    // Front headlights (-Z) & glowing red tail lights (+Z)
    const lampGeo = this.trackGeo(new THREE.SphereGeometry(0.12, 10, 10));
    for (const tx of [-0.82, 0.82]) {
      const hl = new THREE.Mesh(lampGeo, headlightMat);
      hl.position.set(tx, 1.24, -carLen * 0.5 - 0.02);
      this.root.add(hl);
      const tl = new THREE.Mesh(lampGeo, this.tailLightMat);
      tl.position.set(tx, 1.24, carLen * 0.5 + 0.02);
      this.root.add(tl);
    }

    // 9. Batch all static train geometry (excluding animated sliding doors & hanging straps)
    // before anime cel-shading so C1 renders at high FPS with zero shader-recompilation PointLights.
    const trainBatchExcludes: THREE.Object3D[] = [this.doorLeft, this.doorRight];
    for (const strap of this.swayStraps) {
      trainBatchExcludes.push(strap.pivot);
    }
    batchStaticSubtree(this.root, {
      excludeRoots: trainBatchExcludes,
      trackGeo: (g) => this.ownedGeos.push(g),
    });

    // Apply HD Semi-Realistic Anime PBR-Cel enhancement across the entire train!
    applyAnimeCelShadingToSubtree(this.root, (m) => this.ownedMats.push(m));
  }

  private createFloorTex(): THREE.CanvasTexture | null {
    if (typeof document === 'undefined') return null;
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d');
    if (!ctx) return null;
    ctx.fillStyle = '#9aa1a8';
    ctx.fillRect(0, 0, 256, 256);
    // Non-slip commuter speckled vinyl grain + subtle floor seam lines
    for (let i = 0; i < 650; i++) {
      const x = (i * 53) % 256;
      const y = (i * 97) % 256;
      ctx.fillStyle = i % 3 === 0 ? 'rgba(255,255,255,0.22)' : 'rgba(42,48,56,0.20)';
      ctx.fillRect(x, y, 2, 2);
    }
    ctx.strokeStyle = 'rgba(60,68,76,0.25)';
    ctx.lineWidth = 2;
    ctx.strokeRect(0, 0, 256, 256);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(3, 18);
    this.ownedTex.push(t);
    return t;
  }

  private createMoquetteSeatTex(): THREE.CanvasTexture | null {
    if (typeof document === 'undefined') return null;
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d');
    if (!ctx) return null;
    ctx.fillStyle = '#3f6e52';
    ctx.fillRect(0, 0, 256, 256);
    ctx.fillStyle = '#4c7f60';
    for (let y = 0; y < 256; y += 8) {
      for (let x = 0; x < 256; x += 16) {
        ctx.fillRect(x + ((y / 8) % 2) * 8, y, 6, 4);
      }
    }
    // Subtle vertical seat cushion piping lines
    ctx.strokeStyle = 'rgba(20,42,30,0.38)';
    ctx.lineWidth = 3;
    for (let x = 0; x <= 256; x += 64) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, 256);
      ctx.stroke();
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(1, 5);
    this.ownedTex.push(t);
    return t;
  }

  private createHangingAdTex(en: string, jp: string, accent: string, bg: string): THREE.CanvasTexture | null {
    if (typeof document === 'undefined') return null;
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 128;
    const ctx = c.getContext('2d');
    if (!ctx) return null;
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 256, 128);
    ctx.fillStyle = accent;
    ctx.fillRect(0, 0, 256, 36);
    ctx.strokeStyle = accent;
    ctx.lineWidth = 5;
    ctx.strokeRect(4, 4, 248, 120);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 18px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(en, 128, 25);
    ctx.fillStyle = '#24292e';
    ctx.font = 'bold 28px sans-serif';
    ctx.fillText(jp, 128, 86);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    this.ownedTex.push(t);
    return t;
  }

  private createRouteMapTex(): THREE.CanvasTexture | null {
    if (typeof document === 'undefined') return null;
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 128;
    const ctx = c.getContext('2d');
    if (!ctx) return null;
    ctx.fillStyle = '#faf8f2';
    ctx.fillRect(0, 0, 512, 128);
    ctx.strokeStyle = '#396b9e';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(42, 64);
    ctx.lineTo(470, 64);
    ctx.stroke();
    const stops = ['ASAHI', 'KAWA', 'MORI', 'TSUKIMIDAI'];
    for (let i = 0; i < stops.length; i++) {
      const sx = 64 + i * 128;
      ctx.fillStyle = i === 3 ? '#d9483b' : '#ffffff';
      ctx.strokeStyle = '#27486b';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(sx, 64, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#1f2937';
      ctx.font = 'bold 16px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(stops[i], sx, 102);
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    this.ownedTex.push(t);
    return t;
  }

  private createDoorLedTex(): THREE.CanvasTexture | null {
    if (typeof document === 'undefined') return null;
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 80;
    const ctx = c.getContext('2d');
    if (!ctx) return null;
    ctx.fillStyle = '#181c22';
    ctx.fillRect(0, 0, 512, 80);
    ctx.fillStyle = '#ffbe48';
    ctx.font = 'bold 34px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('NEXT: 月見台  TSUKIMIDAI', 256, 52);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    this.ownedTex.push(t);
    return t;
  }

  private trackGeo<T extends THREE.BufferGeometry>(g: T): T {
    this.ownedGeos.push(g);
    return g;
  }

  private trackMat<T extends THREE.Material>(m: T): T {
    this.ownedMats.push(m);
    return m;
  }

  public setPose(x: number, y: number, z: number, yaw: number): void {
    this.root.position.set(x, y, z);
    this.root.rotation.y = yaw;
  }

  public setVisible(visible: boolean): void {
    this.root.visible = visible;
  }

  public setDoorOpenImmediate(open01: number): void {
    this.doorOpen01 = THREE.MathUtils.clamp(open01, 0, 1);
    this.doorLeft.position.z = -0.36 - this.doorOpen01 * 0.68;
    this.doorRight.position.z = 0.36 + this.doorOpen01 * 0.68;
  }

  public setAnimation(anim: ActorAnimName, dt: number): void {
    const targetOpen = anim === 'startled' || anim === 'hand_torch' ? 1 : 0;
    this.doorOpen01 = THREE.MathUtils.damp(this.doorOpen01, targetOpen, 6.0, dt);
    this.doorLeft.position.z = -0.36 - this.doorOpen01 * 0.68;
    this.doorRight.position.z = 0.36 + this.doorOpen01 * 0.68;

    const moving = anim === 'walk';
    this.swayClock += dt * (moving ? 5.2 : 1.6);
    // Subtle carriage rock while rolling on rails
    this.root.rotation.z = moving ? Math.sin(this.swayClock * 1.1) * 0.005 : 0;
    // Gentle pendulum sway on hanging tsurikawa commuter straps!
    const swayAmp = moving ? 0.14 : 0.025;
    for (let i = 0; i < this.swayStraps.length; i++) {
      const s = this.swayStraps[i];
      s.pivot.rotation.x = Math.sin(this.swayClock + s.phase) * swayAmp;
      s.pivot.rotation.z = Math.cos(this.swayClock * 0.75 + s.phase) * (swayAmp * 0.55);
    }
  }

  public dispose(): void {
    this.root.parent?.remove(this.root);
    for (const g of this.ownedGeos) g.dispose();
    for (const m of this.ownedMats) m.dispose();
    for (const t of this.ownedTex) t.dispose();
  }
}

/**
 * Temporary cutscene staging props (C1 swinging station sign + flickering lamps,
 * C3 framed family photo of child holding a Pocchi doll in House 1 Genkan,
 * C4 torch spotlight illuminating the creature's painted smile).
 */
export class CutsceneStagingProps {
  public readonly outdoorGroup = new THREE.Group();
  public readonly indoorGroup = new THREE.Group();

  private readonly swingingSign: THREE.Group;
  private readonly lampMat: THREE.MeshStandardMaterial;
  private readonly c4Spot: THREE.SpotLight;
  private readonly c4SpotTarget = new THREE.Object3D();
  private readonly ownedGeos: THREE.BufferGeometry[] = [];
  private readonly ownedMats: THREE.Material[] = [];
  private readonly ownedTex: THREE.Texture[] = [];

  private lampFlickerTimer = 0;
  private lampOn = false;

  constructor(townName: string, mascotName: string) {
    this.outdoorGroup.name = 'cutscene_staging_outdoor';
    this.indoorGroup.name = 'cutscene_staging_indoor';
    this.outdoorGroup.visible = false;
    this.indoorGroup.visible = false;

    // 1. C1 Swinging Station Sign & Flickering Platform Lamps (at Tsukimidai Station platform)
    this.swingingSign = new THREE.Group();
    this.swingingSign.position.set(-31.2, 3.05, -24.4);
    const signTex = this.createStationSignTex(townName);
    const signBoard = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(0.06, 0.48, 1.38)),
      this.trackMat(
        new THREE.MeshStandardMaterial({
          color: '#ffffff',
          map: signTex ?? undefined,
          roughness: 0.4,
        })
      )
    );
    signBoard.position.set(0, -0.34, 0);
    this.swingingSign.add(signBoard);
    for (const cz of [-0.48, 0.48]) {
      const rod = new THREE.Mesh(
        this.trackGeo(new THREE.CylinderGeometry(0.012, 0.012, 0.22, 6)),
        this.trackMat(new THREE.MeshStandardMaterial({ color: '#3b424c', metalness: 0.6 }))
      );
      rod.position.set(0, -0.06, cz);
      this.swingingSign.add(rod);
    }
    this.outdoorGroup.add(this.swingingSign);

    this.lampMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#ffe6b0',
        emissive: '#ffcf78',
        emissiveIntensity: 0,
        roughness: 0.25,
      })
    );
    const bulbGeo = this.trackGeo(new THREE.BoxGeometry(0.18, 0.09, 1.25));
    for (const lz of [-29.0, -25.5, -22.0]) {
      const fixture = new THREE.Mesh(bulbGeo, this.lampMat);
      fixture.position.set(-31.4, 3.52, lz);
      this.outdoorGroup.add(fixture);
    }

    // 2. C3 Framed Family Photo of child holding a {mascot} doll (on Genkan shoe cabinet)
    const photoTex = this.createFamilyPhotoTex(mascotName);
    const frameGroup = new THREE.Group();
    frameGroup.position.set(6.92, 1.15, 0.76);
    frameGroup.rotation.y = -Math.PI / 2 - 0.18;
    const frame = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(0.24, 0.28, 0.025)),
      this.trackMat(new THREE.MeshStandardMaterial({ color: '#785134', roughness: 0.55 }))
    );
    const photo = new THREE.Mesh(
      this.trackGeo(new THREE.PlaneGeometry(0.19, 0.23)),
      this.trackMat(
        new THREE.MeshStandardMaterial({
          color: '#ffffff',
          map: photoTex ?? undefined,
          roughness: 0.35,
        })
      )
    );
    photo.position.set(0, 0, 0.014);
    frameGroup.add(frame, photo);
    this.indoorGroup.add(frameGroup);

    // 3. C4 Torch Beam catching the sleeping creature's painted smile
    this.c4Spot = new THREE.SpotLight('#fff0c8', 0, 9.5, Math.PI / 5.5, 0.55, 1.4);
    this.c4Spot.position.set(3.85, 1.25, 4.95);
    this.c4SpotTarget.position.set(2.25, 1.15, 5.55);
    this.c4Spot.target = this.c4SpotTarget;
    this.indoorGroup.add(this.c4Spot, this.c4SpotTarget);
  }

  private createStationSignTex(townName: string): THREE.CanvasTexture | null {
    if (typeof document === 'undefined') return null;
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 192;
    const ctx = c.getContext('2d');
    if (!ctx) return null;
    ctx.fillStyle = '#faf6ec';
    ctx.fillRect(0, 0, 512, 192);
    ctx.fillStyle = '#3a6b9f';
    ctx.fillRect(0, 126, 512, 22);
    ctx.strokeStyle = '#2b2622';
    ctx.lineWidth = 8;
    ctx.strokeRect(4, 4, 504, 184);
    ctx.fillStyle = '#1f2937';
    ctx.font = 'bold 48px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(townName.toUpperCase(), 256, 86);
    ctx.font = 'bold 24px sans-serif';
    ctx.fillStyle = '#475569';
    ctx.fillText('LAST STOP · SERVICE ENDS TONIGHT', 256, 174);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    this.ownedTex.push(t);
    return t;
  }

  private createFamilyPhotoTex(mascotName: string): THREE.CanvasTexture | null {
    if (typeof document === 'undefined') return null;
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 320;
    const ctx = c.getContext('2d');
    if (!ctx) return null;
    // Warm nostalgic sepia-pastel family snapshot
    ctx.fillStyle = '#efe2c8';
    ctx.fillRect(0, 0, 256, 320);
    ctx.fillStyle = '#cfe4f2';
    ctx.fillRect(16, 16, 224, 150);
    ctx.fillStyle = '#9ec47c';
    ctx.fillRect(16, 150, 224, 130);
    // Child silhouette
    ctx.fillStyle = '#ffe0c0';
    ctx.beginPath();
    ctx.arc(105, 130, 28, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#2d2926';
    ctx.beginPath();
    ctx.arc(105, 120, 29, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e8b954';
    ctx.fillRect(76, 158, 58, 92);
    // Cute mascot plush doll in child's arms (round blue-teal head + wide painted smile)
    ctx.fillStyle = '#5da9d6';
    ctx.beginPath();
    ctx.arc(154, 184, 24, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(154, 190, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#23201e';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(154, 192, 10, 0.12 * Math.PI, 0.88 * Math.PI);
    ctx.stroke();
    ctx.fillStyle = '#5c4b3a';
    ctx.font = 'bold 16px serif';
    ctx.textAlign = 'center';
    ctx.fillText(`Summer · ${mascotName}`, 128, 304);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    this.ownedTex.push(t);
    return t;
  }

  private trackGeo<T extends THREE.BufferGeometry>(g: T): T {
    this.ownedGeos.push(g);
    return g;
  }

  private trackMat<T extends THREE.Material>(m: T): T {
    this.ownedMats.push(m);
    return m;
  }

  public triggerLampFlicker(): void {
    this.lampFlickerTimer = 1.4;
    this.lampOn = true;
  }

  public setC4TorchBeam(intensity: number, targetPos?: THREE.Vector3): void {
    this.c4Spot.intensity = intensity;
    if (targetPos) {
      this.c4SpotTarget.position.copy(targetPos);
      this.c4Spot.position.set(targetPos.x + 1.55, targetPos.y + 0.18, targetPos.z - 0.55);
    }
  }

  public reset(): void {
    this.lampFlickerTimer = 0;
    this.lampOn = false;
    this.lampMat.emissiveIntensity = 0;
    this.c4Spot.intensity = 0;
    this.outdoorGroup.visible = false;
    this.indoorGroup.visible = false;
  }

  public update(dt: number, elapsed: number): void {
    // Gentle breeze swing on the C1 station sign
    this.swingingSign.rotation.z = Math.sin(elapsed * 2.15) * 0.085;
    if (this.lampFlickerTimer > 0) {
      this.lampFlickerTimer = Math.max(0, this.lampFlickerTimer - dt);
      const pulse = Math.sin(elapsed * 46) > -0.15 ? 2.4 : 0.15;
      this.lampMat.emissiveIntensity = this.lampFlickerTimer > 0.2 ? pulse : 2.1;
    } else if (this.lampOn) {
      this.lampMat.emissiveIntensity = 2.0;
    }
  }

  public dispose(): void {
    this.outdoorGroup.parent?.remove(this.outdoorGroup);
    this.indoorGroup.parent?.remove(this.indoorGroup);
    for (const g of this.ownedGeos) g.dispose();
    for (const m of this.ownedMats) m.dispose();
    for (const t of this.ownedTex) t.dispose();
  }
}

/**
 * Ultra-Detailed Composite 3D Anime Horror School Ghost Actor for Cutscenes (C3_6).
 * Features a glossy clearcoat porcelain smiling mask, hollow dark eyes with cold eerie pinpricks,
 * sculpted dark flowing hair, layered tattered spectral school/choral cloak, elongated articulated
 * arms & fingers, orbiting Japanese hitodama spirit wisps, and a cold spectral point light aura.
 */
export class CutsceneSchoolGhostActor implements ICutsceneActor {
  public readonly id: 'ghost_hostess' | 'ghost_crooner';
  public readonly root = new THREE.Group();

  private readonly hoverPivot = new THREE.Group();
  private readonly headPivot = new THREE.Group();
  private readonly leftArmPivot = new THREE.Group();
  private readonly rightArmPivot = new THREE.Group();
  private readonly hemRibbons: Array<{ mesh: THREE.Mesh; phase: number; baseRotZ: number }> = [];
  private readonly wisps: Array<{ mesh: THREE.Mesh; radius: number; speed: number; yBase: number; phase: number }> = [];
  private readonly auraLight: THREE.PointLight;
  private readonly robeMat: THREE.MeshStandardMaterial;
  private readonly ownedGeos: THREE.BufferGeometry[] = [];
  private readonly ownedMats: THREE.Material[] = [];
  private readonly ownedTex: THREE.Texture[] = [];

  private basePos = new THREE.Vector3();

  constructor(variant: 'ghost_hostess' | 'ghost_crooner') {
    this.id = variant;
    this.root.name = `cutscene_actor_${variant}`;
    this.root.add(this.hoverPivot);

    const isHostess = variant === 'ghost_hostess';
    const auraHex = isHostess ? '#818cf8' : '#c084fc';
    const robeHex = isHostess ? '#1e2738' : '#261c36';
    const accentHex = isHostess ? '#b91c1c' : '#6d28d9';

    // Procedural 512px HD Porcelain Smiling Ghost Mask Texture
    const maskTex = this.createMaskTexture(isHostess);
    const maskMat = this.trackMat(
      new THREE.MeshPhysicalMaterial({
        color: '#f7f5f0',
        map: maskTex ?? undefined,
        roughness: 0.14,
        metalness: 0.04,
        clearcoat: 1.0,
        clearcoatRoughness: 0.08,
        emissive: isHostess ? '#dbeafe' : '#ede9fe',
        emissiveIntensity: 0.24,
      })
    );
    const hairMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#0e1017',
        roughness: 0.58,
        metalness: 0.08,
      })
    );
    this.robeMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: robeHex,
        emissive: auraHex,
        emissiveIntensity: 0.22,
        roughness: 0.72,
        metalness: 0.05,
        transparent: true,
        opacity: 0.9,
        side: THREE.DoubleSide,
      })
    );
    const collarMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#e5e7eb',
        emissive: '#c7d2fe',
        emissiveIntensity: 0.14,
        roughness: 0.62,
      })
    );
    const accentMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: accentHex,
        emissive: accentHex,
        emissiveIntensity: 0.3,
        roughness: 0.45,
      })
    );
    const paleSkinMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#e6e8ef',
        emissive: '#a5b4fc',
        emissiveIntensity: 0.18,
        roughness: 0.42,
      })
    );
    const wispMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: isHostess ? '#93c5fd' : '#d8b4fe',
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );

    // 1. Sculpted Spectral Flowing Robe Torso & Tapered Lower Shroud
    const torso = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.18, 0.34, 1.15, 16, 1, true)), this.robeMat);
    torso.position.y = 0.88;
    const upperChest = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.19, 0.16, 0.38, 14)), this.robeMat);
    upperChest.position.y = 1.48;
    const shoulders = new THREE.Mesh(this.trackGeo(new THREE.SphereGeometry(0.24, 14, 10)), this.robeMat);
    shoulders.scale.set(1.25, 0.52, 0.78);
    shoulders.position.y = 1.62;
    this.hoverPivot.add(torso, upperChest, shoulders);

    // School Sailor Collar / Choir Stole + Crimson/Violet Ribbon Accent
    const collar = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.22, 0.28, 0.18, 14)), collarMat);
    collar.position.y = 1.63;
    const ribbon = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.14, 0.24, 0.05)), accentMat);
    ribbon.position.set(0, 1.5, 0.19);
    const ribbonL = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.06, 0.26, 0.04)), accentMat);
    ribbonL.position.set(-0.04, 1.38, 0.2);
    ribbonL.rotation.z = 0.18;
    const ribbonR = ribbonL.clone();
    ribbonR.position.x = 0.04;
    ribbonR.rotation.z = -0.18;
    this.hoverPivot.add(collar, ribbon, ribbonL, ribbonR);

    // 6 Independently Swaying Tattered Spectral Hem Ribbons
    const ribbonGeo = this.trackGeo(new THREE.BoxGeometry(0.14, 0.56, 0.025));
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const strip = new THREE.Mesh(ribbonGeo, this.robeMat);
      strip.position.set(Math.cos(a) * 0.28, 0.28, Math.sin(a) * 0.28);
      strip.rotation.y = -a + Math.PI * 0.5;
      this.hoverPivot.add(strip);
      this.hemRibbons.push({ mesh: strip, phase: i * 1.15, baseRotZ: (i % 2 === 0 ? 1 : -1) * 0.08 });
    }

    // 2. Articulated Head Pivot: Pale Neck + Glossy Porcelain Smiling Mask + Dark Flowing Hair
    this.headPivot.position.set(0, 1.72, 0.02);
    const neck = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.06, 0.075, 0.16, 10)), paleSkinMat);
    neck.position.y = 0.04;
    const headMesh = new THREE.Mesh(this.trackGeo(new THREE.SphereGeometry(0.18, 20, 18)), maskMat);
    headMesh.scale.set(0.92, 1.12, 0.96);
    headMesh.position.set(0, 0.22, 0.01);
    headMesh.rotation.y = -Math.PI * 0.5; // Align mask canvas center to +Z face direction!

    // Flowing Dark Hair Dome + Hanging Side Locks framing the eerie mask
    const hairCrown = new THREE.Mesh(this.trackGeo(new THREE.SphereGeometry(0.195, 16, 14, 0, Math.PI * 2, 0, Math.PI * 0.62)), hairMat);
    hairCrown.position.set(0, 0.25, -0.025);
    const hairBack = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.175, 0.23, 0.58, 12, 1, true, Math.PI * 0.55, Math.PI * 0.9)), hairMat);
    hairBack.position.set(0, -0.02, -0.03);
    const lockGeo = this.trackGeo(new THREE.BoxGeometry(0.055, 0.44, 0.07));
    const lockL = new THREE.Mesh(lockGeo, hairMat);
    lockL.position.set(-0.165, 0.08, 0.04);
    lockL.rotation.z = 0.08;
    const lockR = new THREE.Mesh(lockGeo, hairMat);
    lockR.position.set(0.165, 0.08, 0.04);
    lockR.rotation.z = -0.08;
    this.headPivot.add(neck, headMesh, hairCrown, hairBack, lockL, lockR);
    this.hoverPivot.add(this.headPivot);

    // 3. Elongated Articulated Spectral Arms & Ghostly Fingers
    const buildArm = (side: -1 | 1, pivot: THREE.Group) => {
      pivot.position.set(side * 0.26, 1.58, 0);
      const sleeve = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.068, 0.09, 0.48, 10)), this.robeMat);
      sleeve.position.set(0, -0.24, 0);
      const forearm = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.04, 0.032, 0.44, 8)), paleSkinMat);
      forearm.position.set(0, -0.62, 0.04);
      forearm.rotation.x = -0.18;
      const hand = new THREE.Mesh(this.trackGeo(new THREE.SphereGeometry(0.045, 8, 8)), paleSkinMat);
      hand.scale.set(0.85, 1.3, 0.55);
      hand.position.set(0, -0.86, 0.08);
      pivot.add(sleeve, forearm, hand);
      // 3 elongated spectral claw fingers
      const fingerGeo = this.trackGeo(new THREE.CylinderGeometry(0.008, 0.004, 0.13, 6));
      for (let f = -1; f <= 1; f++) {
        const finger = new THREE.Mesh(fingerGeo, paleSkinMat);
        finger.position.set(f * 0.02, -0.95, 0.1);
        finger.rotation.x = -0.25;
        pivot.add(finger);
      }
      this.hoverPivot.add(pivot);
    };
    buildArm(-1, this.leftArmPivot);
    buildArm(1, this.rightArmPivot);

    // 4. Orbiting Japanese Hitodama Spirit Wisps + Cold Spectral PointLight Aura
    const wispGeo = this.trackGeo(new THREE.SphereGeometry(0.065, 10, 10));
    for (let i = 0; i < 5; i++) {
      const w = new THREE.Mesh(wispGeo, wispMat);
      w.userData.__skipAnimeOutline = true;
      this.hoverPivot.add(w);
      this.wisps.push({
        mesh: w,
        radius: 0.52 + (i % 3) * 0.18,
        speed: 1.2 + i * 0.28,
        yBase: 0.45 + i * 0.34,
        phase: (i / 5) * Math.PI * 2,
      });
    }

    this.auraLight = new THREE.PointLight(auraHex, 2.4, 9.5, 1.5);
    this.auraLight.position.set(0, 1.55, 0.42);
    this.hoverPivot.add(this.auraLight);

    applyAnimeCelShadingToSubtree(this.hoverPivot, undefined, { addOutlines: true });
  }

  private createMaskTexture(isHostess: boolean): THREE.CanvasTexture | null {
    if (typeof document === 'undefined') return null;
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 512;
    const ctx = c.getContext('2d');
    if (!ctx) return null;

    // Pale porcelain ivory gradient
    const g = ctx.createRadialGradient(256, 256, 30, 256, 256, 256);
    g.addColorStop(0, '#fcfbf8');
    g.addColorStop(0.7, '#ecebe4');
    g.addColorStop(1, '#cfd3dc');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 512, 512);

    // Subtle shadowed eye hollows + pitch-black empty sockets + pinpoint spectral iris glow
    for (const ex of [212, 300]) {
      const hollow = ctx.createRadialGradient(ex, 224, 6, ex, 224, 34);
      hollow.addColorStop(0, 'rgba(15,18,28,0.88)');
      hollow.addColorStop(0.65, 'rgba(30,36,56,0.36)');
      hollow.addColorStop(1, 'rgba(30,36,56,0.0)');
      ctx.fillStyle = hollow;
      ctx.beginPath();
      ctx.arc(ex, 224, 34, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#07090f';
      ctx.beginPath();
      ctx.ellipse(ex, 224, 17, 22, 0, 0, Math.PI * 2);
      ctx.fill();

      // Tiny piercing eerie spectral pupil pinprick
      ctx.fillStyle = isHostess ? '#93c5fd' : '#e9d5ff';
      ctx.beginPath();
      ctx.arc(ex, 222, 4.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Unnaturally wide unsettling anime horror smile curve
    ctx.strokeStyle = isHostess ? '#521118' : '#181024';
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(192, 294);
    ctx.bezierCurveTo(222, 346, 290, 346, 320, 294);
    ctx.stroke();

    // Fine hairline porcelain crack across forehead
    ctx.strokeStyle = 'rgba(40,42,52,0.42)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(278, 128);
    ctx.lineTo(268, 162);
    ctx.lineTo(282, 188);
    ctx.stroke();

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    this.ownedTex.push(tex);
    return tex;
  }

  private trackGeo<T extends THREE.BufferGeometry>(g: T): T {
    this.ownedGeos.push(g);
    return g;
  }

  private trackMat<T extends THREE.Material>(m: T): T {
    this.ownedMats.push(m);
    return m;
  }

  public setPose(x: number, y: number, z: number, yaw: number): void {
    this.basePos.set(x, y, z);
    this.root.position.set(x, y, z);
    this.root.rotation.y = yaw;
  }

  public setVisible(visible: boolean): void {
    this.root.visible = visible;
    this.auraLight.visible = visible;
  }

  public setAnimation(anim: ActorAnimName, _dt: number, elapsed: number): void {
    // Supernatural levitation bob + tattered robe ripple + orbiting hitodama wisps
    const bob = Math.sin(elapsed * 2.4 + (this.id === 'ghost_hostess' ? 0 : 1.7)) * 0.11;
    this.hoverPivot.position.set(0, 0.18 + bob, 0);
    this.hoverPivot.scale.set(1, 1, 1);
    this.robeMat.opacity = 0.88;
    this.auraLight.intensity = 2.2 + Math.sin(elapsed * 5.2) * 0.45;

    for (const h of this.hemRibbons) {
      h.mesh.rotation.z = h.baseRotZ + Math.sin(elapsed * 3.4 + h.phase) * 0.14;
      h.mesh.rotation.x = Math.cos(elapsed * 2.7 + h.phase) * 0.1;
    }

    const wispSpeedMult = anim === 'ghost_reach' ? 2.4 : anim === 'ghost_head_snap' ? 1.8 : 1.0;
    for (const w of this.wisps) {
      const a = elapsed * w.speed * wispSpeedMult + w.phase;
      w.mesh.position.set(
        Math.cos(a) * w.radius,
        w.yBase + Math.sin(elapsed * 3.2 + w.phase) * 0.14,
        Math.sin(a) * w.radius
      );
      const s = 0.8 + 0.35 * Math.sin(elapsed * 6.0 + w.phase);
      w.mesh.scale.setScalar(s);
    }

    if (anim === 'ghost_head_snap') {
      // Uncanny sharp 48-degree sideways head crack with micro-tremor twitch!
      const twitch = Math.sin(elapsed * 42.0) * 0.045;
      this.headPivot.rotation.set(0.18, Math.sin(elapsed * 6.0) * 0.06, 0.82 + twitch);
      this.leftArmPivot.rotation.set(-0.35, 0, 0.25);
      this.rightArmPivot.rotation.set(-0.42, 0, -0.25);
      this.auraLight.intensity = 3.2 + Math.sin(elapsed * 38.0) * 1.1;
    } else if (anim === 'ghost_reach') {
      // Menacing gliding lunge with elongated spectral hands reaching toward the camera!
      this.headPivot.rotation.set(-0.12, Math.sin(elapsed * 5.5) * 0.08, -0.28 + Math.sin(elapsed * 28.0) * 0.03);
      this.leftArmPivot.rotation.set(-1.38 + Math.sin(elapsed * 4.5) * 0.1, 0.14, 0.12);
      this.rightArmPivot.rotation.set(-1.46 + Math.cos(elapsed * 4.5) * 0.1, -0.14, -0.12);
      this.auraLight.intensity = 3.8 + Math.sin(elapsed * 24.0) * 0.9;
    } else if (anim === 'ghost_vanish') {
      // Rapid spectral static glitch & phase-out stretch!
      const flicker = Math.sin(elapsed * 58.0) > -0.1;
      this.hoverPivot.visible = flicker;
      this.robeMat.opacity = 0.35;
      this.hoverPivot.scale.set(0.82, 1.24, 0.82);
      this.headPivot.rotation.set(0, 0, 0.45);
      this.auraLight.intensity = flicker ? 4.2 : 0.2;
      return;
    } else {
      // 'ghost_hover' / default sinister silent float
      this.headPivot.rotation.set(0.08, Math.sin(elapsed * 1.4) * 0.14, Math.sin(elapsed * 1.9) * 0.16);
      this.leftArmPivot.rotation.set(-0.22 + Math.sin(elapsed * 2.0) * 0.08, 0, 0.14);
      this.rightArmPivot.rotation.set(-0.22 - Math.sin(elapsed * 2.0) * 0.08, 0, -0.14);
    }
    this.hoverPivot.visible = true;
  }

  public dispose(): void {
    this.root.parent?.remove(this.root);
    for (const g of this.ownedGeos) g.dispose();
    for (const m of this.ownedMats) m.dispose();
    for (const t of this.ownedTex) t.dispose();
  }
}
