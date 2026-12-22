import * as THREE from 'three';
import { ColliderBox } from '../config';
import { createCurvedLeafBladeGeometry } from '../builders/geometryUtils';
import { MaterialLibrary } from '../materials';
import { QualityPreset } from '../main';
import { GAME_CONFIG } from '../../config/gameConfig';
import { NAMES } from '../../config/names';
import { audioEngine } from '../../systems/audioEngine';
import { Interactable } from '../../systems/interactable';
import { HidingSpotDef } from '../../systems/propInteractionSystem';
import { createGardenHouseTextures, GardenHouseTextureSet } from './gardenHouseTextures';
import { applyAnimeCelShadingToSubtree, makeAnimeToonMaterial } from '../shared/animeCelShading';
import { batchStaticSubtree } from '../shared/staticSceneBatcher';

interface ExteriorKnockablePot {
  id: string;
  label: string;
  mesh: THREE.Group;
  homePos: THREE.Vector3;
  velocity: THREE.Vector3;
  angVel: THREE.Vector3;
  floorY: number;
  sleeping: boolean;
  knocked: boolean;
}

/**
 * The Garden House (House 2, id: 'house2_garden') Exterior & Garden System.
 * Rebuilt element-by-element to match REF-S1:
 * - 14.0 m compound width (Left Wing 3 m, Main Block 7 m, Right Wing 4 m; depth 9 m)
 * - Pale mint-green plaster (#bfe0cc) with subtle water-stain streaks; bluer-green right wing (#a9d3c4)
 * - Terracotta/orange clay tile gable roof (#c8643c) with ridge perpendicular to road, darker ridge cap, tan bargeboards
 * - 2F navy-framed 2x2 windows (#2d4a8a) with pale-green open shutters (0.5x1.3 m) & orange tile awnings (0.25 m deep)
 * - Salmon-red entrance door (#d9686a) with small glass pane, metal handle, vertical-slat wood panels, navy transom, orange canopy & 2 stone steps
 * - Fieldstone (0.55 m) + yellow-cream plaster (0.40 m) compound wall, stone gate pillars (0.45 m, 1.3 m high), dark-blue iron gate (0.8 m), white neighbor wall on right
 * - Cone cypress (2.4 m), rounded bush (1.4 m), big leafy tree far right (6 m), hedge far left, concrete utility pole + cross-arm + wires on left
 * - Flower beds moved strictly behind the wall on the side/rear garden; rear lean-to annex + Back Door, Engawa exit, greenhouse nook, locked Garden Shed (#9), pond, bird bath & wind chimes preserved.
 */
export class GardenHouseExteriorSystem {
  public readonly group = new THREE.Group();
  public readonly localColliders: ColliderBox[] = [];

  private texSet: GardenHouseTextureSet;
  private quality: QualityPreset;
  private readonly mintWallMat: THREE.MeshStandardMaterial;
  private readonly rightWingWallMat: THREE.MeshStandardMaterial;
  private readonly yellowWallMat: THREE.MeshStandardMaterial;
  private readonly fieldstoneMat: THREE.MeshStandardMaterial;
  private readonly clayRoofMat: THREE.MeshStandardMaterial;
  private readonly woodSlatMat: THREE.MeshStandardMaterial;

  private readonly gatePivot = new THREE.Group();
  private gateOpen = false;
  private gateLerp = 0;

  private readonly shedDoorPivot = new THREE.Group();
  private shedUnlocked = false;
  private shedOpen = false;
  private shedLerp = 0;
  private shedShakeTimer = 0;
  private collidersDirty = false;

  private readonly windChimePivots: THREE.Group[] = [];
  private chimeAmbientTimer = 5.0;

  private readonly pots: ExteriorKnockablePot[] = [];
  private wateringCanMesh: THREE.Group | null = null;
  private wateringCanTipped = false;

  private readonly posterCanvasTex: THREE.CanvasTexture | null;

  // Compound & Facade reference constants (House-local, +Z faces the street)
  public static readonly COMPOUND_WIDTH = 14.0;
  public static readonly FRONT_WALL_Z = 6.55;
  public static readonly MAIN_FRONT_Z = 3.25;
  public static readonly MAIN_BACK_Z = -5.75; // depth = 9.0 m

  // Local coordinates of the 3 House 2 exterior entry doors (aligned with Blueprint 1A & 1C)
  private readonly frontDoorLocal = new THREE.Vector3(-2.35, 1.05, 3.34);
  private readonly backDoorLocal = new THREE.Vector3(4.62, 1.05, -2.05);
  private readonly engawaDoorLocal = new THREE.Vector3(-4.62, 1.05, 0.25);

  private readonly frontOutsideLocal = new THREE.Vector3(-2.35, 0.0, 4.95);
  private readonly backOutsideLocal = new THREE.Vector3(5.65, 0.0, -2.05);
  private readonly engawaOutsideLocal = new THREE.Vector3(-5.65, 0.0, 0.25);

  // Shed hiding spot (Hiding Spot #9) in local coords (rear-center-west yard at (-2.05, -6.02), cleanly clear of rear wall & house wall!)
  private readonly shedHideLocalTrigger = new THREE.Vector3(-0.96, 0.9, -6.02);
  private readonly shedHideLocalCam = new THREE.Vector3(-1.95, 1.18, -6.02);
  private readonly shedHideLocalExit = new THREE.Vector3(-0.72, 0.0, -6.02);
  private readonly greenhouseGlassGroup = new THREE.Group();
  private readonly mats: MaterialLibrary;

  constructor(mats: MaterialLibrary, quality: QualityPreset = 'medium') {
    this.mats = mats;
    this.group.name = 'garden_house_exterior';
    this.quality = quality;
    this.texSet = createGardenHouseTextures(quality);

    // =========================================================================
    // MATERIALS (Minamoto Residence Blueprint 1C — warm yellow-beige plaster, orange-yellow tiles, dark brown trim)
    // =========================================================================
    const mintWallMat = makeAnimeToonMaterial({
      color: this.texSet.beigePlaster ? '#ffffff' : '#f4e3b8',
      map: this.texSet.beigePlaster,
    });
    const rightWingWallMat = makeAnimeToonMaterial({
      color: this.texSet.beigePlaster ? '#ffffff' : '#eed8a8',
      map: this.texSet.beigePlaster,
    });
    const yellowWallMat = makeAnimeToonMaterial({
      color: this.texSet.concreteBlock ? '#ffffff' : '#eae0ce',
      map: this.texSet.concreteBlock,
      roughness: 0.94,
    });
    const fieldstoneMat = makeAnimeToonMaterial({
      color: this.texSet.concreteBlock ? '#ffffff' : '#e4d8c3',
      map: this.texSet.concreteBlock,
      roughness: 0.94,
    });
    const clayRoofMat = makeAnimeToonMaterial({
      color: this.texSet.orangeYellowTiles ? '#ffffff' : '#e59a44',
      map: this.texSet.orangeYellowTiles,
      bumpMap: this.texSet.clayTilesBump,
      bumpScale: 0.025,
    });
    const ridgeCapMat = new THREE.MeshStandardMaterial({ color: '#b56724', roughness: 0.58 });
    const bargeboardMat = new THREE.MeshStandardMaterial({ color: '#593e2b', roughness: 0.72 });
    const navyFrameMat = new THREE.MeshStandardMaterial({ color: '#593e2b', roughness: 0.55, metalness: 0.08 });
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: '#5f87a6',
      roughness: 0.06,
      metalness: 0.16,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      reflectivity: 0.95,
    });
    const reflectionMat = new THREE.MeshBasicMaterial({
      color: '#f2faff',
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
    });
    const salmonDoorMat = new THREE.MeshStandardMaterial({ color: '#865836', roughness: 0.58 });
    const darkFrameMat = new THREE.MeshStandardMaterial({ color: '#563c29', roughness: 0.74 });
    const woodSlatMat = makeAnimeToonMaterial({
      color: this.texSet.woodSlats ? '#ffffff' : '#856044',
      map: this.texSet.woodSlats,
      bumpMap: this.texSet.woodSlatsBump,
      bumpScale: 0.02,
    });
    this.mintWallMat = mintWallMat;
    this.rightWingWallMat = rightWingWallMat;
    this.yellowWallMat = yellowWallMat;
    this.fieldstoneMat = fieldstoneMat;
    this.clayRoofMat = clayRoofMat;
    this.woodSlatMat = woodSlatMat;
    const whitePlasterMat = new THREE.MeshStandardMaterial({ color: '#f4f6f2', roughness: 0.85 });
    const stoneCapMat = new THREE.MeshStandardMaterial({ color: '#cfc1a9', roughness: 0.94 });
    const concreteMat = new THREE.MeshStandardMaterial({ color: '#ccc6bb', roughness: 0.94 });
    const darkStoneMat = new THREE.MeshStandardMaterial({ color: '#82807a', roughness: 0.86 });
    const metalMat = new THREE.MeshStandardMaterial({ color: '#788690', roughness: 0.34, metalness: 0.68 });
    const ironGateMat = new THREE.MeshStandardMaterial({ color: '#32508a', roughness: 0.42, metalness: 0.52 });
    const cedarMat = new THREE.MeshStandardMaterial({ color: '#b48c60', roughness: 0.78 });
    const darkWoodMat = new THREE.MeshStandardMaterial({ color: '#6b4f3a', roughness: 0.78 });
    const terracottaMat = new THREE.MeshStandardMaterial({ color: '#d06c42', roughness: 0.8 });
    const soilMat = new THREE.MeshStandardMaterial({ color: '#6c513a', roughness: 0.92 });
    const grassMat = new THREE.MeshStandardMaterial({ color: '#88bc64', roughness: 0.9 });
    const pathConcreteMat = new THREE.MeshStandardMaterial({ color: '#dcd6ca', roughness: 0.88 });

    // =========================================================================
    // 0. COMPOUND GROUND BASE (14.0 m wide x 14.1 m deep)
    // =========================================================================
    const yardFloor = new THREE.Mesh(new THREE.BoxGeometry(14.0, 0.06, 14.1), grassMat);
    yardFloor.position.set(0, 0.01, -0.5);
    yardFloor.receiveShadow = true;
    this.group.add(yardFloor);

    // Front concrete approach path aligned straight from front gate to left-center wooden front door (Blueprint 1C)
    const frontPath = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.07, 3.6), pathConcreteMat);
    frontPath.position.set(-2.35, 0.018, 4.95);
    frontPath.receiveShadow = true;
    this.group.add(frontPath);

    // =========================================================================
    // 1. MAIN 2-STOREY SUBURBAN HOUSE BODY (Blueprint 1C: 9.0 m wide x 8.0 m deep, yellow-beige plaster)
    // =========================================================================
    const mainW = 9.0; // x in [-4.5, +4.5]
    const mainD = 8.0; // z in [-4.75, +3.25]
    const mainH = 5.65;
    const backZ = GardenHouseExteriorSystem.MAIN_FRONT_Z - mainD; // -4.75
    const mainCenterZ = (GardenHouseExteriorSystem.MAIN_FRONT_Z + backZ) * 0.5; // -0.75

    const mainBody = new THREE.Mesh(new THREE.BoxGeometry(mainW, mainH, mainD), mintWallMat);
    mainBody.position.set(0, mainH * 0.5, mainCenterZ);
    mainBody.castShadow = true;
    mainBody.receiveShadow = true;
    this.group.add(mainBody);

    // Concrete foundation plinth
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(mainW + 0.12, 0.3, mainD + 0.12), concreteMat);
    plinth.position.set(0, 0.15, mainCenterZ);
    this.group.add(plinth);

    // Dark-brown horizontal timber belt course separating 1F & 2F (matching Blueprint 1C!)
    const beltTrim = new THREE.Mesh(new THREE.BoxGeometry(mainW + 0.08, 0.12, mainD + 0.08), darkFrameMat);
    beltTrim.position.set(0, 2.86, mainCenterZ);
    this.group.add(beltTrim);

    this.localColliders.push({
      minX: -mainW * 0.5,
      maxX: mainW * 0.5,
      minY: 0,
      maxY: mainH,
      minZ: backZ,
      maxZ: GardenHouseExteriorSystem.MAIN_FRONT_Z,
    });

    // Side Gable Pediment Triangles (ridge runs parallel to road along X, matching Blueprint 1C Front/Rear/Side views!)
    const gablePeakRise = 1.65; // Peak at y = 7.30 m
    const gableShape = new THREE.Shape();
    gableShape.moveTo(-mainD * 0.5, 0);
    gableShape.lineTo(mainD * 0.5, 0);
    gableShape.lineTo(0, gablePeakRise);
    gableShape.closePath();
    const gableGeo = new THREE.ExtrudeGeometry(gableShape, { depth: mainW, bevelEnabled: false });
    gableGeo.rotateY(Math.PI / 2);
    gableGeo.translate(-mainW * 0.5, mainH, mainCenterZ);
    const gableMesh = new THREE.Mesh(gableGeo, mintWallMat);
    gableMesh.castShadow = true;
    gableMesh.receiveShadow = true;
    this.group.add(gableMesh);

    // Main Gable Roof Slopes (front slope & rear slope, orange-yellow clay tiles, ridge parallel to road!)
    const roofAngle = Math.atan2(gablePeakRise, mainD * 0.5);
    const roofOverhangX = 0.55;
    const roofOverhangZ = 0.55;
    const slopeHalfRun = mainD * 0.5 + roofOverhangZ;
    const slopeLen = slopeHalfRun / Math.cos(roofAngle);
    const roofLenX = mainW + roofOverhangX * 2;
    const peakY = mainH + gablePeakRise + 0.14;

    const frontSlope = new THREE.Mesh(new THREE.BoxGeometry(roofLenX, 0.16, slopeLen), clayRoofMat);
    frontSlope.position.set(0, peakY - (slopeHalfRun * 0.5) * Math.tan(roofAngle), mainCenterZ + slopeHalfRun * 0.5);
    frontSlope.rotation.x = roofAngle;
    frontSlope.castShadow = true;
    frontSlope.receiveShadow = true;
    this.group.add(frontSlope);

    const rearSlope = new THREE.Mesh(new THREE.BoxGeometry(roofLenX, 0.16, slopeLen), clayRoofMat);
    rearSlope.position.set(0, peakY - (slopeHalfRun * 0.5) * Math.tan(roofAngle), mainCenterZ - slopeHalfRun * 0.5);
    rearSlope.rotation.x = -roofAngle;
    rearSlope.castShadow = true;
    rearSlope.receiveShadow = true;
    this.group.add(rearSlope);

    // Darker orange-brown ridge cap running along X at peak
    const ridgeCap = new THREE.Mesh(new THREE.BoxGeometry(roofLenX + 0.1, 0.22, 0.3), ridgeCapMat);
    ridgeCap.position.set(0, peakY + 0.08, mainCenterZ);
    this.group.add(ridgeCap);

    // Dark-brown bargeboards on left & right gable ends
    for (const bx of [-mainW * 0.5 - roofOverhangX, mainW * 0.5 + roofOverhangX]) {
      const bF = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.18, slopeLen + 0.06), bargeboardMat);
      bF.position.set(bx, peakY - (slopeHalfRun * 0.5) * Math.tan(roofAngle) - 0.02, mainCenterZ + slopeHalfRun * 0.5);
      bF.rotation.x = roofAngle;
      this.group.add(bF);
      const bR = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.18, slopeLen + 0.06), bargeboardMat);
      bR.position.set(bx, peakY - (slopeHalfRun * 0.5) * Math.tan(roofAngle) - 0.02, mainCenterZ - slopeHalfRun * 0.5);
      bR.rotation.x = -roofAngle;
      this.group.add(bR);
    }

    // Full-width 1F Tiled Eaves Overhang (hisashi) on Front (+Z) & Rear (-Z), matching Blueprint 1C!
    const buildFullEave = (zFace: number, sign: 1 | -1) => {
      const eaveD = 0.85;
      const eave = new THREE.Mesh(new THREE.BoxGeometry(mainW + 0.8, 0.13, eaveD), clayRoofMat);
      eave.position.set(0, 2.95, zFace + sign * (eaveD * 0.45));
      eave.rotation.x = sign * 0.24;
      eave.castShadow = true;
      this.group.add(eave);
      const fascia = new THREE.Mesh(new THREE.BoxGeometry(mainW + 0.84, 0.09, 0.06), darkFrameMat);
      fascia.position.set(0, 2.83, zFace + sign * (eaveD - 0.02));
      this.group.add(fascia);
    };
    buildFullEave(GardenHouseExteriorSystem.MAIN_FRONT_Z, 1);
    buildFullEave(backZ, -1);

    // Rain gutters & downspouts
    const gutterMat = new THREE.MeshStandardMaterial({ color: '#6b675f', roughness: 0.7 });
    for (const gx of [-4.56, 4.56]) {
      const ds = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 5.5, 8), gutterMat);
      ds.position.set(gx, 2.75, GardenHouseExteriorSystem.MAIN_FRONT_Z + 0.02);
      this.group.add(ds);
    }

    // =========================================================================
    // 2. WINDOWS HELPER (Dark-brown frames + pale sky glass + optional pink/cream curtains inside!)
    // =========================================================================
    const pinkCurtainMat = new THREE.MeshStandardMaterial({
      color: this.texSet.pinkCurtain ? '#ffffff' : '#f7b8cf',
      ...(this.texSet.pinkCurtain ? { map: this.texSet.pinkCurtain } : {}),
      roughness: 0.84,
    });
    const creamCurtainMat = new THREE.MeshStandardMaterial({ color: '#f7efd8', roughness: 0.86 });

    const buildFramedWindow = (
      x: number,
      y: number,
      z: number,
      w: number,
      h: number,
      cols: number,
      rows: number,
      rotY = 0,
      curtainKind: 'none' | 'pink' | 'cream' = 'none'
    ): THREE.Group => {
      const wg = new THREE.Group();
      wg.position.set(x, y, z);
      wg.rotation.y = rotY;
      const t = 0.075;
      const d = 0.1;
      const top = new THREE.Mesh(new THREE.BoxGeometry(w, t, d), navyFrameMat);
      top.position.y = h * 0.5 - t * 0.5;
      wg.add(top);
      const bot = new THREE.Mesh(new THREE.BoxGeometry(w + 0.06, t * 1.15, d + 0.04), navyFrameMat);
      bot.position.y = -h * 0.5 + t * 0.5;
      wg.add(bot);
      const left = new THREE.Mesh(new THREE.BoxGeometry(t, h, d), navyFrameMat);
      left.position.x = -w * 0.5 + t * 0.5;
      wg.add(left);
      const right = new THREE.Mesh(new THREE.BoxGeometry(t, h, d), navyFrameMat);
      right.position.x = w * 0.5 - t * 0.5;
      wg.add(right);

      if (curtainKind !== 'none') {
        const cMat = curtainKind === 'pink' ? pinkCurtainMat : creamCurtainMat;
        const cW = (w - t * 2) * 0.34;
        for (const sx of [-1, 1]) {
          const drape = new THREE.Mesh(new THREE.PlaneGeometry(cW, h - t * 1.6), cMat);
          drape.position.set(sx * ((w - t * 2) * 0.5 - cW * 0.5), 0, 0.005);
          wg.add(drape);
        }
      }

      const pane = new THREE.Mesh(new THREE.PlaneGeometry(w - t * 1.4, h - t * 1.4), glassMat);
      pane.position.z = 0.016;
      wg.add(pane);
      const refl = new THREE.Mesh(new THREE.PlaneGeometry((w - t * 2) * 0.32, h - t * 2), reflectionMat);
      refl.position.set(-w * 0.14, 0, 0.022);
      refl.rotation.z = -0.18;
      wg.add(refl);

      for (let c = 1; c < cols; c++) {
        const mx = -w * 0.5 + (w * c) / cols;
        const bar = new THREE.Mesh(new THREE.BoxGeometry(0.048, h - t, 0.06), navyFrameMat);
        bar.position.set(mx, 0, 0.024);
        wg.add(bar);
      }
      for (let r = 1; r < rows; r++) {
        const my = -h * 0.5 + (h * r) / rows;
        const bar = new THREE.Mesh(new THREE.BoxGeometry(w - t, 0.048, 0.06), navyFrameMat);
        bar.position.set(0, my, 0.024);
        wg.add(bar);
      }
      this.group.add(wg);
      return wg;
    };

    const frontZ = GardenHouseExteriorSystem.MAIN_FRONT_Z + 0.02;

    // =========================================================================
    // 3. FRONT FACADE (Garden Side — Blueprint 1C)
    // =========================================================================
    // 2F Front Left: Shizuka's Bedroom window with pastel-pink curtains!
    buildFramedWindow(-2.05, 4.22, frontZ, 2.15, 1.32, 2, 1, 0, 'pink');
    // 2F Front Right: Wide bedroom/living upper window with warm cream curtains
    buildFramedWindow(2.05, 4.22, frontZ, 2.15, 1.32, 2, 1, 0, 'cream');

    // 1F Front Left-Center: Warm Wooden Entrance Door (Blueprint 1C)
    const porchX = -2.35;
    const porchZ = GardenHouseExteriorSystem.MAIN_FRONT_Z;
    const doorSurround = new THREE.Mesh(new THREE.BoxGeometry(1.38, 2.26, 0.14), darkFrameMat);
    doorSurround.position.set(porchX, 1.28, porchZ + 0.02);
    this.group.add(doorSurround);
    const doorLeaf = new THREE.Mesh(new THREE.BoxGeometry(1.06, 2.08, 0.08), salmonDoorMat);
    doorLeaf.position.set(porchX, 1.22, porchZ + 0.07);
    doorLeaf.castShadow = true;
    this.group.add(doorLeaf);
    const doorGlassTrim = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.68, 0.03), darkFrameMat);
    doorGlassTrim.position.set(porchX, 1.62, porchZ + 0.105);
    this.group.add(doorGlassTrim);
    const doorGlassPane = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.56), glassMat);
    doorGlassPane.position.set(porchX, 1.62, porchZ + 0.125);
    this.group.add(doorGlassPane);
    const doorHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.12, 8), metalMat);
    doorHandle.rotation.z = Math.PI / 2;
    doorHandle.position.set(porchX + 0.34, 1.12, porchZ + 0.135);
    this.group.add(doorHandle);
    // Two concrete entrance steps
    const step1 = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.14, 0.66), concreteMat);
    step1.position.set(porchX, 0.07, porchZ + 0.45);
    this.group.add(step1);
    const step2 = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.14, 0.36), stoneCapMat);
    step2.position.set(porchX, 0.21, porchZ + 0.22);
    this.group.add(step2);

    // 1F Front Center & Right: Two wide sliding glass windows (Living Room / Tatami Room)
    buildFramedWindow(0.35, 1.48, frontZ, 2.05, 1.78, 2, 1, 0, 'cream');
    buildFramedWindow(2.95, 1.48, frontZ, 2.05, 1.78, 2, 1, 0, 'cream');

    // Framed Recital Poster neatly beside the porch (featured in Cutscene C3-2!)
    this.posterCanvasTex = this.createRecitalPosterTexture();
    const posterFrame = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.86, 0.045), darkWoodMat);
    posterFrame.position.set(-1.18, 1.54, porchZ + 0.03);
    this.group.add(posterFrame);
    const posterFace = new THREE.Mesh(
      new THREE.PlaneGeometry(0.52, 0.76),
      new THREE.MeshStandardMaterial({
        map: this.posterCanvasTex ?? undefined,
        color: this.posterCanvasTex ? '#ffffff' : '#f7f1df',
        roughness: 0.65,
      })
    );
    posterFace.position.set(-1.18, 1.54, porchZ + 0.056);
    this.group.add(posterFace);

    // =========================================================================
    // 4. BALCONY SIDE (West Face x = -4.5 — Blueprint 1C "Balcony Side"!)
    // =========================================================================
    const balcW = 1.25;
    const balcD = 4.4;
    const balcX = -mainW * 0.5 - balcW * 0.5;
    const balcZ = 0.25;
    const balcSlab = new THREE.Mesh(new THREE.BoxGeometry(balcW, 0.18, balcD), concreteMat);
    balcSlab.position.set(balcX, 3.24, balcZ);
    balcSlab.castShadow = true;
    this.group.add(balcSlab);
    // Dark-brown wooden balcony railing with vertical pickets
    const railY = 4.22;
    const railOuter = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, balcD), darkFrameMat);
    railOuter.position.set(-mainW * 0.5 - balcW + 0.05, railY, balcZ);
    this.group.add(railOuter);
    for (const endZ of [balcZ - balcD * 0.5 + 0.05, balcZ + balcD * 0.5 - 0.05]) {
      const endRail = new THREE.Mesh(new THREE.BoxGeometry(balcW, 0.08, 0.08), darkFrameMat);
      endRail.position.set(balcX, railY, endZ);
      this.group.add(endRail);
    }
    for (let i = 0; i <= 14; i++) {
      const pz = balcZ - balcD * 0.5 + 0.12 + (i * (balcD - 0.24)) / 14;
      const picket = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.92, 0.05), darkFrameMat);
      picket.position.set(-mainW * 0.5 - balcW + 0.05, 3.74, pz);
      this.group.add(picket);
    }
    // 2F Balcony sliding glass doors & 1F Tatami/Engawa sliding garden door below
    buildFramedWindow(-mainW * 0.5 - 0.02, 4.28, balcZ, 2.35, 1.92, 2, 1, -Math.PI / 2, 'pink');
    buildFramedWindow(-mainW * 0.5 - 0.02, 1.38, balcZ, 2.2, 1.98, 2, 1, -Math.PI / 2, 'cream');
    const engawaDeck = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.28, 2.6), cedarMat);
    engawaDeck.position.set(-mainW * 0.5 - 0.36, 0.14, balcZ);
    this.group.add(engawaDeck);

    // =========================================================================
    // 5. OPPOSITE SIDE (East Face x = +4.5 — Blueprint 1C "Opposite Side" + Kitchen Back Door!)
    // =========================================================================
    buildFramedWindow(mainW * 0.5 + 0.02, 4.22, -0.75, 1.85, 1.28, 2, 1, Math.PI / 2, 'cream');
    buildFramedWindow(mainW * 0.5 + 0.02, 1.48, 0.85, 1.95, 1.42, 2, 1, Math.PI / 2, 'cream');
    // East Kitchen Back Door (locked -> Garden Key, matches Blueprint 1A Kitchen east door!)
    const backDoorFrame = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.1, 1.06), darkFrameMat);
    backDoorFrame.position.set(mainW * 0.5 + 0.02, 1.05, -2.05);
    this.group.add(backDoorFrame);
    const backDoorLeaf = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.96, 0.92), cedarMat);
    backDoorLeaf.position.set(mainW * 0.5 + 0.06, 1.02, -2.05);
    this.group.add(backDoorLeaf);
    const backDoorKnob = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 8), metalMat);
    backDoorKnob.position.set(mainW * 0.5 + 0.12, 0.98, -1.73);
    this.group.add(backDoorKnob);
    const backStep = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.16, 1.2), concreteMat);
    backStep.position.set(mainW * 0.5 + 0.34, 0.08, -2.05);
    this.group.add(backStep);

    // =========================================================================
    // 6. REAR FACADE (z = -4.75 — Blueprint 1C "Rear View"!)
    // =========================================================================
    buildFramedWindow(-2.05, 4.22, backZ - 0.02, 1.85, 1.28, 2, 1, Math.PI, 'cream');
    buildFramedWindow(2.05, 4.22, backZ - 0.02, 1.85, 1.28, 2, 1, Math.PI, 'cream');
    buildFramedWindow(1.85, 1.48, backZ - 0.02, 2.1, 1.38, 2, 1, Math.PI, 'none'); // Kitchen rear window
    buildFramedWindow(-2.35, 1.82, backZ - 0.02, 1.05, 0.68, 2, 1, Math.PI, 'none'); // Bathroom high window
    buildFramedWindow(-0.35, 1.82, backZ - 0.02, 0.95, 0.68, 2, 1, Math.PI, 'none'); // Washroom window

    // =========================================================================
    // 7. NEAT LIGHT-GREY CONCRETE BLOCK GARDEN WALL (Blueprint 1C Front & Sides!)
    // =========================================================================
    const wallZ = GardenHouseExteriorSystem.FRONT_WALL_Z;
    const blockWallH = 1.54;
    const wallThick = 0.24;
    const addCompoundWallSeg = (x1: number, x2: number) => {
      const w = x2 - x1;
      const cx = (x1 + x2) * 0.5;
      const wall = new THREE.Mesh(new THREE.BoxGeometry(w, blockWallH, wallThick), yellowWallMat);
      wall.position.set(cx, blockWallH * 0.5, wallZ);
      wall.castShadow = true;
      wall.receiveShadow = true;
      this.group.add(wall);

      const cap = new THREE.Mesh(new THREE.BoxGeometry(w + 0.06, 0.075, wallThick + 0.08), stoneCapMat);
      cap.position.set(cx, blockWallH + 0.036, wallZ);
      this.group.add(cap);

      this.localColliders.push({
        minX: x1,
        maxX: x2,
        minY: 0,
        maxY: blockWallH + 0.12,
        minZ: wallZ - wallThick * 0.6,
        maxZ: wallZ + wallThick * 0.6,
      });
    };

    // Gate opening centered at x = -2.35 (matches front wooden door!)
    addCompoundWallSeg(-7.0, -3.55);
    addCompoundWallSeg(-1.15, 6.65);

    // Realistic potted plants (gamle) placed strictly OUTSIDE Shizuka's front wall (wallZ + 0.38 => ZERO clipping!)
    const baseLeafA = new THREE.MeshStandardMaterial({ color: '#3f7339', roughness: 0.94, metalness: 0, side: THREE.DoubleSide });
    const baseLeafB = new THREE.MeshStandardMaterial({ color: '#619b4c', roughness: 0.94, metalness: 0, side: THREE.DoubleSide });
    const basePotCream = new THREE.MeshStandardMaterial({ color: '#cfc1aa', roughness: 0.95, metalness: 0 });
    const baseSoilMat = new THREE.MeshStandardMaterial({ color: '#4a3727', roughness: 0.97, metalness: 0 });
    const baseBloomMat = new THREE.MeshStandardMaterial({ color: '#ec9ab2', roughness: 0.88, metalness: 0, side: THREE.DoubleSide });
    const baseLeafBladeGeo = createCurvedLeafBladeGeometry(0.20, 0.064, 0.09);
    const baseInnerBladeGeo = createCurvedLeafBladeGeometry(0.14, 0.048, 0.115);
    const baseWeedGeo = createCurvedLeafBladeGeometry(0.115, 0.026, 0.07);
    const basePetalGeo = createCurvedLeafBladeGeometry(0.044, 0.03, 0.012);
    for (const [idx, px] of [-5.8, -4.3, 0.2, 2.7, 5.2].entries()) {
      const pMat = idx % 2 === 0 ? terracottaMat : basePotCream;
      const pz = wallZ + 0.38;
      const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.122, 0.084, 0.22, 10), pMat);
      pot.position.set(px, 0.11, pz);
      pot.castShadow = true;
      this.group.add(pot);
      const lip = new THREE.Mesh(new THREE.CylinderGeometry(0.135, 0.126, 0.038, 10), pMat);
      lip.position.set(px, 0.205, pz);
      this.group.add(lip);
      const soil = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.114, 0.02, 8), baseSoilMat);
      soil.position.set(px, 0.224, pz);
      this.group.add(soil);
      for (let li = 0; li < 9; li++) {
        const isInner = li >= 6;
        const blade = new THREE.Mesh(isInner ? baseInnerBladeGeo : baseLeafBladeGeo, li % 2 === 0 ? baseLeafA : baseLeafB);
        blade.position.set(px, 0.228, pz);
        blade.rotation.set(isInner ? -0.35 : -0.14, (li / 9) * Math.PI * 2 + idx, 0);
        blade.castShadow = true;
        this.group.add(blade);
      }
      if (idx % 2 === 0) {
        for (let p = 0; p < 4; p++) {
          const pet = new THREE.Mesh(basePetalGeo, baseBloomMat);
          pet.position.set(px, 0.39, pz);
          pet.rotation.set(0.2, p * Math.PI * 0.5 + idx, 0);
          this.group.add(pet);
        }
      }
    }
    for (const wx of [-6.4, -5.0, -3.9, -0.5, 1.4, 3.8, 6.0]) {
      for (let b = 0; b < 3; b++) {
        const tuft = new THREE.Mesh(baseWeedGeo, b % 2 === 0 ? baseLeafA : baseLeafB);
        tuft.position.set(wx + (b - 1) * 0.035, 0.006, wallZ + 0.21);
        tuft.rotation.set(-0.2, wx + b * 2.1, 0);
        this.group.add(tuft);
      }
    }

    // Two tall dressed stone gate pillars framing the entrance path at x = -3.35 & -1.35
    for (const px of [-3.35, -1.35]) {
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.44, 1.76, 0.44), fieldstoneMat);
      pillar.position.set(px, 0.88, wallZ);
      pillar.castShadow = true;
      pillar.receiveShadow = true;
      this.group.add(pillar);
      const pCap = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.085, 0.52), stoneCapMat);
      pCap.position.set(px, 1.80, wallZ);
      this.group.add(pCap);
      this.localColliders.push({
        minX: px - 0.24,
        maxX: px + 0.24,
        minY: 0,
        maxY: 1.86,
        minZ: wallZ - 0.24,
        maxZ: wallZ + 0.24,
      });
    }

    // Narrow iron gate leaf hinged on left pillar (leaves wide 1.2m clear walk path beside it)
    this.gatePivot.position.set(-3.12, 0, wallZ);
    const gateW = 0.78;
    const gateH = 1.32;
    const gateTopBar = new THREE.Mesh(new THREE.BoxGeometry(gateW, 0.04, 0.04), ironGateMat);
    gateTopBar.position.set(gateW * 0.5, gateH, 0);
    this.gatePivot.add(gateTopBar);
    const gateBotBar = new THREE.Mesh(new THREE.BoxGeometry(gateW, 0.04, 0.04), ironGateMat);
    gateBotBar.position.set(gateW * 0.5, 0.14, 0);
    this.gatePivot.add(gateBotBar);
    const gateMidBar = new THREE.Mesh(new THREE.BoxGeometry(gateW, 0.03, 0.03), ironGateMat);
    gateMidBar.position.set(gateW * 0.5, 0.72, 0);
    this.gatePivot.add(gateMidBar);
    for (let b = 0; b < 7; b++) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.024, gateH - 0.1, 0.024), ironGateMat);
      bar.position.set(0.04 + (b * (gateW - 0.08)) / 6, gateH * 0.5 + 0.05, 0);
      this.gatePivot.add(bar);
    }
    this.group.add(this.gatePivot);
    this.gateOpen = true;
    this.gateLerp = 1;
    this.gatePivot.rotation.y = -1.45;

    // White plaster neighbor boundary wall on the far right
    const rightWhiteWall = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.2, 0.24), whitePlasterMat);
    rightWhiteWall.position.set(7.95, 0.6, wallZ + 0.06);
    this.group.add(rightWhiteWall);
    const rightWhiteCap = new THREE.Mesh(new THREE.BoxGeometry(2.66, 0.07, 0.3), stoneCapMat);
    rightWhiteCap.position.set(7.95, 1.23, wallZ + 0.06);
    this.group.add(rightWhiteCap);
    this.localColliders.push({
      minX: 6.65,
      maxX: 9.25,
      minY: 0,
      maxY: 1.3,
      minZ: wallZ - 0.1,
      maxZ: wallZ + 0.22,
    });

    // Side & Rear Compound Concrete Block Perimeter Fences
    const sideFenceL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.08, 14.1), yellowWallMat);
    sideFenceL.position.set(-7.0, 0.54, -0.5);
    this.group.add(sideFenceL);
    const rearFence = new THREE.Mesh(new THREE.BoxGeometry(14.0, 1.08, 0.18), yellowWallMat);
    rearFence.position.set(0, 0.54, -7.55);
    this.group.add(rearFence);
    this.localColliders.push(
      { minX: -7.12, maxX: -6.88, minY: 0, maxY: 1.15, minZ: -7.55, maxZ: wallZ },
      { minX: -7.0, maxX: 7.0, minY: 0, maxY: 1.15, minZ: -7.68, maxZ: -7.42 }
    );

    // =========================================================================
    // 8. PLANTS (EXACT REF-S1: Cone cypress 2.4 m, rounded bush 1.4 m, big leafy tree 6 m far right, hedge far left)
    // =========================================================================
    this.buildRefS1Plants();

    // =========================================================================
    // 9. CONCRETE UTILITY POLE WITH CROSS-ARM & WIRES AT LEFT (REF-S1 Street Element)
    // =========================================================================
    this.buildStreetUtilityPole(concreteMat, metalMat);

    // =========================================================================
    // 10. SIDE & REAR GARDEN ONLY (Instanced flower beds behind wall, paths, greenhouse, shed #9, bird bath, pond, wind chimes)
    // =========================================================================
    this.buildSideAndRearFlowerBeds(soilMat);
    this.buildSteppingStonePaths(stoneCapMat);
    this.buildGreenhouseNook(cedarMat, glassMat, terracottaMat, soilMat, metalMat);
    this.buildGardenShed(cedarMat, darkWoodMat, clayRoofMat, metalMat);
    this.buildBirdBathAndPond(stoneCapMat, darkStoneMat);

    // Furin Wind Chimes hanging under front eaves & rear engawa
    this.buildWindChime(-1.55, 2.55, porchZ + 0.72);
    this.buildWindChime(5.05, 2.45, -1.1);

    // Merge static architectural & garden meshes by material before anime outline pass
    const batchExcludes: Array<THREE.Object3D | null> = [
      this.gatePivot,
      this.shedDoorPivot,
      this.wateringCanMesh,
      this.greenhouseGlassGroup,
      ...this.windChimePivots,
    ];
    for (const p of this.pots) batchExcludes.push(p.mesh);
    batchStaticSubtree(this.group, { excludeRoots: batchExcludes });

    // Upgrade remaining matte architectural & foliage meshes to crisp 3D anime cel-shading
    applyAnimeCelShadingToSubtree(this.group);
  }

  private buildRefS1Plants(): void {
    const darkGreen = new THREE.MeshStandardMaterial({ color: '#396834', roughness: 0.9 });
    const midGreen = new THREE.MeshStandardMaterial({ color: '#4f8642', roughness: 0.88 });
    const lightGreen = new THREE.MeshStandardMaterial({ color: '#6ca44f', roughness: 0.86 });

    // Procedural furrowed Japanese bark texture (organic vertical ridges & natural wood grain)
    const makeBarkMat = () => {
      const c = document.createElement('canvas');
      c.width = 256;
      c.height = 256;
      const ctx = c.getContext('2d')!;
      ctx.fillStyle = '#5e4633';
      ctx.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 42; i++) {
        const x = (i / 42) * 256 + Math.sin(i * 3.1) * 4;
        ctx.strokeStyle = i % 3 === 0 ? 'rgba(34, 24, 16, 0.52)' : i % 3 === 1 ? 'rgba(116, 92, 68, 0.36)' : 'rgba(66, 52, 38, 0.42)';
        ctx.lineWidth = 3 + (i % 4) * 1.5;
        ctx.beginPath();
        ctx.moveTo(x, 0);
        for (let y = 0; y <= 256; y += 32) {
          ctx.lineTo(x + Math.sin(y * 0.04 + i) * 4.5, y);
        }
        ctx.stroke();
      }
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(2, 3);
      return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.94, metalness: 0.0 });
    };
    const trunkMat = makeBarkMat();

    // Volumetric multi-lobe organic foliage geometry (smooth natural clusters with leaf depth, zero flat X-card gaps)
    const makeGardenCrownMat = (darkHex: string, midHex: string, lightHex: string) => {
      const c = document.createElement('canvas');
      c.width = 256;
      c.height = 256;
      const ctx = c.getContext('2d')!;
      ctx.fillStyle = midHex;
      ctx.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 360; i++) {
        const x = Math.abs((Math.sin(i * 91.7) * 43758.5) % 1) * 256;
        const y = Math.abs((Math.cos(i * 173.3) * 43758.5) % 1) * 256;
        const ang = (i * 1.7) % (Math.PI * 2);
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(ang);
        ctx.fillStyle = i % 3 === 0 ? darkHex : i % 3 === 1 ? lightHex : midHex;
        ctx.beginPath();
        ctx.ellipse(0, 0, 12, 6.2, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(2, 2);
      tex.needsUpdate = true;
      return new THREE.MeshStandardMaterial({
        map: tex,
        roughness: 0.90,
        metalness: 0.0,
      });
    };
    const gardenLeafDark = makeGardenCrownMat('#224923', '#31642f', '#4b863d');
    const gardenLeafMid = makeGardenCrownMat('#2b5a2a', '#458239', '#6aa84a');
    const gardenLeafSun = makeGardenCrownMat('#3b7333', '#5c9d43', '#8bc45a');
    const coreFoliageGeo = new THREE.IcosahedronGeometry(1.0, 2);
    {
      const pos = coreFoliageGeo.getAttribute('position');
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        const y = pos.getY(i);
        const z = pos.getZ(i);
        const n1 = Math.sin(x * 3.9 + y * 2.8) * Math.cos(z * 3.5 - y * 2.2);
        const n2 = Math.sin(x * 7.4 - z * 6.3 + y * 5.1) * 0.45;
        const disp = 1.0 + (n1 * 0.65 + n2 * 0.35) * 0.16;
        pos.setXYZ(i, x * disp, (y < 0 ? y * 0.88 : y * 1.03) * disp, z * disp);
      }
      coreFoliageGeo.computeVertexNormals();
    }

    // Seamless volumetric canopy cluster: multi-lobe undulating leaf masses hugging forked limbs tightly
    const addGardenLeafCluster = (
      parent: THREE.Group,
      cx: number,
      cy: number,
      cz: number,
      rad: number,
      mat: THREE.Material,
      tufts = 3
    ) => {
      const leafMat = mat === darkGreen ? gardenLeafDark : mat === lightGreen ? gardenLeafSun : gardenLeafMid;
      const core = new THREE.Mesh(coreFoliageGeo, leafMat);
      core.position.set(cx, cy, cz);
      core.scale.set(rad * 0.98, rad * 0.84, rad * 0.98);
      core.rotation.set(cx * 0.4, cy * 0.9, cz * 0.35);
      core.castShadow = true;
      core.receiveShadow = true;
      parent.add(core);

      const count = Math.max(2, Math.min(4, tufts));
      for (let t = 0; t < count; t++) {
        const a = t * 2.39996 + cx * 1.7 + cy;
        const off = 0.28 * rad;
        const lobe = new THREE.Mesh(coreFoliageGeo, t % 2 === 0 ? leafMat : gardenLeafMid);
        lobe.position.set(
          cx + Math.cos(a) * off,
          cy + (t % 2 === 0 ? 0.14 : -0.10) * rad,
          cz + Math.sin(a) * off
        );
        const lr = rad * (0.64 - t * 0.04);
        lobe.scale.set(lr, lr * 0.86, lr);
        lobe.rotation.set(0.2 * Math.sin(a), a, 0.18 * Math.cos(a));
        lobe.castShadow = true;
        lobe.receiveShadow = true;
        parent.add(lobe);
      }
    };

    // Helper: organic root-flared LatheGeometry trunk + forked branches reaching cleanly into canopy core
    const buildOrganicTreeTrunk = (
      parent: THREE.Group,
      baseR: number,
      topR: number,
      trunkH: number,
      branchCount: number,
      branchLen: number,
      branchStartY: number
    ) => {
      const pts = [
        new THREE.Vector2(baseR * 1.48, 0.0),
        new THREE.Vector2(baseR * 1.18, trunkH * 0.14),
        new THREE.Vector2(baseR * 0.94, trunkH * 0.42),
        new THREE.Vector2(THREE.MathUtils.lerp(baseR, topR, 0.56), trunkH * 0.74),
        new THREE.Vector2(topR, trunkH),
      ];
      const trunk = new THREE.Mesh(new THREE.LatheGeometry(pts, 12), trunkMat);
      trunk.castShadow = true;
      trunk.receiveShadow = true;
      parent.add(trunk);

      // Visible root buttresses anchoring the trunk cleanly into the soil
      for (let r = 0; r < 4; r++) {
        const ra = r * (Math.PI * 0.5) + 0.35;
        const root = new THREE.Mesh(new THREE.CylinderGeometry(baseR * 0.24, baseR * 0.44, baseR * 1.45, 7), trunkMat);
        root.position.set(Math.cos(ra) * baseR * 0.78, baseR * 0.22, Math.sin(ra) * baseR * 0.78);
        root.rotation.set(Math.sin(ra) * 0.85, ra, -Math.cos(ra) * 0.85);
        root.castShadow = true;
        parent.add(root);
      }

      // Primary limbs + secondary forked sub-branches ending inside the lower foliage core
      const bGeo = new THREE.CylinderGeometry(topR * 0.36, topR * 0.76, branchLen, 8);
      bGeo.translate(0, branchLen * 0.48, 0);
      const subGeo = new THREE.CylinderGeometry(topR * 0.18, topR * 0.38, branchLen * 0.55, 6);
      subGeo.translate(0, branchLen * 0.26, 0);

      for (let bi = 0; bi < branchCount; bi++) {
        const a = (bi / branchCount) * Math.PI * 2 + 0.28;
        const tilt = 0.48 + (bi % 2) * 0.14;
        const by = branchStartY + (bi % 3) * (trunkH * 0.06);
        const branchPivot = new THREE.Group();
        branchPivot.position.set(0, by, 0);
        branchPivot.rotation.set(Math.sin(a) * tilt, a, -Math.cos(a) * tilt);
        const br = new THREE.Mesh(bGeo, trunkMat);
        br.castShadow = true;
        branchPivot.add(br);

        for (const fSide of [-1, 1]) {
          const sub = new THREE.Mesh(subGeo, trunkMat);
          sub.position.set(0, branchLen * 0.50, 0);
          sub.rotation.set(0.28, fSide * 0.58, fSide * 0.44);
          sub.castShadow = true;
          branchPivot.add(sub);
        }
        parent.add(branchPivot);
      }
    };

    // 1. SCULPTED GARDEN CYPRESS (2.4 m tall) right of entrance door (x = +2.35, z = +4.85)
    const cypress = new THREE.Group();
    cypress.position.set(2.35, 0, 4.85);
    buildOrganicTreeTrunk(cypress, 0.11, 0.04, 1.45, 4, 0.34, 0.52);
    for (const [r, y, ox, m] of [
      [0.64, 0.78, 0.0, darkGreen],
      [0.56, 1.24, 0.02, midGreen],
      [0.46, 1.68, -0.02, midGreen],
      [0.34, 2.12, 0.0, lightGreen],
    ] as Array<[number, number, number, THREE.Material]>) {
      addGardenLeafCluster(cypress, ox, y, 0, r, m, 3);
    }
    this.group.add(cypress);
    this.localColliders.push({ minX: 1.85, maxX: 2.85, minY: 0, maxY: 2.4, minZ: 4.35, maxZ: 5.35 });

    // Low companion leafy shrub right beside cypress
    const lowShrub = new THREE.Group();
    lowShrub.position.set(3.45, 0, 5.45);
    addGardenLeafCluster(lowShrub, 0, 0.46, 0, 0.56, darkGreen, 3);
    addGardenLeafCluster(lowShrub, 0.30, 0.40, 0.08, 0.44, midGreen, 2);
    addGardenLeafCluster(lowShrub, -0.24, 0.42, -0.06, 0.42, lightGreen, 2);
    this.group.add(lowShrub);

    // 2. NATURAL LEAFY BUSH (1.4 m tall) left of entrance path (kept clear of gate at x = -2.35!)
    const bushL = new THREE.Group();
    bushL.position.set(-4.55, 0, 5.15);
    addGardenLeafCluster(bushL, 0.0, 0.58, 0.0, 0.62, darkGreen, 3);
    addGardenLeafCluster(bushL, -0.38, 0.52, 0.10, 0.48, midGreen, 2);
    addGardenLeafCluster(bushL, 0.38, 0.50, 0.12, 0.46, midGreen, 2);
    addGardenLeafCluster(bushL, 0.04, 0.92, -0.04, 0.44, lightGreen, 2);
    this.group.add(bushL);
    this.localColliders.push({ minX: -5.2, maxX: -3.9, minY: 0, maxY: 1.4, minZ: 4.55, maxZ: 5.75 });

    // Mid-height natural branched leafy tree behind left wall (trunk + branches embedded seamlessly inside crown!)
    const leftTree = new THREE.Group();
    leftTree.position.set(-5.7, 0, 4.95);
    buildOrganicTreeTrunk(leftTree, 0.18, 0.085, 2.05, 5, 0.82, 1.28);
    addGardenLeafCluster(leftTree, 0.0, 2.10, 0.0, 1.02, darkGreen, 3);
    addGardenLeafCluster(leftTree, -0.58, 1.98, 0.22, 0.78, midGreen, 3);
    addGardenLeafCluster(leftTree, 0.56, 2.04, 0.18, 0.76, midGreen, 3);
    addGardenLeafCluster(leftTree, 0.06, 2.08, -0.52, 0.74, midGreen, 3);
    addGardenLeafCluster(leftTree, -0.18, 2.62, 0.12, 0.74, lightGreen, 3);
    addGardenLeafCluster(leftTree, 0.22, 2.68, -0.08, 0.68, lightGreen, 3);
    this.group.add(leftTree);

    // 3. SHIZUKA'S ICONIC FRONT GARDEN TREE (6.0 m tall, overhanging wall — lush & seamlessly branched!)
    const bigTree = new THREE.Group();
    bigTree.position.set(7.75, 0, 4.25);
    buildOrganicTreeTrunk(bigTree, 0.34, 0.16, 3.25, 6, 1.48, 1.95);
    addGardenLeafCluster(bigTree, 0.0, 3.25, 0.0, 1.56, darkGreen, 4);
    addGardenLeafCluster(bigTree, -1.08, 3.18, 0.38, 1.24, midGreen, 3);
    addGardenLeafCluster(bigTree, 1.04, 3.30, 0.30, 1.22, midGreen, 3);
    addGardenLeafCluster(bigTree, 0.14, 3.28, -1.02, 1.18, midGreen, 3);
    addGardenLeafCluster(bigTree, -0.16, 3.26, 0.98, 1.16, midGreen, 3);
    addGardenLeafCluster(bigTree, -0.64, 4.28, 0.20, 1.20, lightGreen, 3);
    addGardenLeafCluster(bigTree, 0.58, 4.42, -0.14, 1.14, lightGreen, 3);
    addGardenLeafCluster(bigTree, 0.0, 4.98, 0.0, 1.00, lightGreen, 3);
    this.group.add(bigTree);

    // 4. LEAFY HEDGE AT FAR LEFT (x in [-8.3, -7.0], z = +6.55)
    for (let h = 0; h < 3; h++) {
      addGardenLeafCluster(this.group, -8.1 + h * 0.42, 0.56, GardenHouseExteriorSystem.FRONT_WALL_Z - 0.1, 0.48, darkGreen, 2);
      addGardenLeafCluster(this.group, -8.1 + h * 0.42, 0.94, GardenHouseExteriorSystem.FRONT_WALL_Z - 0.1, 0.42, midGreen, 2);
    }
  }

  private buildStreetUtilityPole(concreteMat: THREE.Material, metalMat: THREE.Material): void {
    const poleX = -6.65;
    const poleZ = GardenHouseExteriorSystem.FRONT_WALL_Z + 0.38;
    const poleH = 8.4;

    const poleGroup = new THREE.Group();
    poleGroup.position.set(poleX, 0, poleZ);

    // Tapered concrete shaft
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.17, poleH, 10), concreteMat);
    shaft.position.y = poleH * 0.5;
    shaft.castShadow = true;
    poleGroup.add(shaft);

    // Metal mounting bands & climbing pegs
    for (let y = 2.4; y <= 6.4; y += 0.8) {
      const peg = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.18, 6), metalMat);
      peg.rotation.z = Math.PI / 2;
      peg.position.set(y % 1.6 < 0.8 ? 0.14 : -0.14, y, 0);
      poleGroup.add(peg);
    }

    // Steel cross-arm near top (slightly angled like REF-S1)
    const crossArm = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.08, 0.08), metalMat);
    crossArm.position.set(0, 7.15, 0);
    crossArm.rotation.y = 0.25;
    poleGroup.add(crossArm);

    const brace = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.04, 0.04), metalMat);
    brace.position.set(0, 6.82, 0);
    brace.rotation.z = 0.42;
    poleGroup.add(brace);

    // White ceramic insulators
    const insMat = new THREE.MeshStandardMaterial({ color: '#ecefe8', roughness: 0.25 });
    for (const ix of [-0.58, -0.24, 0.24, 0.58]) {
      const ins = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 0.09, 8), insMat);
      ins.position.set(ix, 7.23, 0);
      poleGroup.add(ins);
    }

    // Overhead street power lines (subtle dark catenary wires extending left & right)
    const wireMat = new THREE.LineBasicMaterial({ color: '#2b3036', transparent: true, opacity: 0.72 });
    const wireOffsets = [
      { y: 7.26, z: -0.04 },
      { y: 7.24, z: 0.04 },
      { y: 6.72, z: 0.0 },
    ];
    for (const w of wireOffsets) {
      // Rightward span across the front sky
      const curveR = new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(0, w.y, w.z),
        new THREE.Vector3(9.5, w.y - 0.55, w.z),
        new THREE.Vector3(19.0, w.y, w.z)
      );
      poleGroup.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(curveR.getPoints(16)), wireMat));
      // Leftward span
      const curveL = new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(0, w.y, w.z),
        new THREE.Vector3(-4.5, w.y - 0.3, w.z),
        new THREE.Vector3(-9.0, w.y, w.z)
      );
      poleGroup.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(curveL.getPoints(10)), wireMat));
    }

    this.group.add(poleGroup);
    this.localColliders.push({
      minX: poleX - 0.22,
      maxX: poleX + 0.22,
      minY: 0,
      maxY: 3.5,
      minZ: poleZ - 0.22,
      maxZ: poleZ + 0.22,
    });
  }

  private buildSideAndRearFlowerBeds(soilMat: THREE.Material): void {
    // STRICTLY BEHIND THE COMPOUND WALL on the side & rear garden (NO front roses or front flowerbeds!)
    const borderMat = new THREE.MeshStandardMaterial({ color: '#8f6b49', roughness: 0.88 });
    const beds: Array<{ cx: number; cz: number; w: number; d: number; count: number }> = [
      { cx: -5.4, cz: 3.5, w: 2.2, d: 1.0, count: 28 },
      { cx: 5.5, cz: 3.85, w: 2.2, d: 1.0, count: 28 },
      { cx: 4.5, cz: -6.35, w: 3.2, d: 1.1, count: 34 },
      { cx: 1.35, cz: -7.22, w: 2.5, d: 0.68, count: 24 },
    ];

    for (const b of beds) {
      const rim = new THREE.Mesh(new THREE.BoxGeometry(b.w + 0.14, 0.14, b.d + 0.14), borderMat);
      rim.position.set(b.cx, 0.07, b.cz);
      rim.receiveShadow = true;
      this.group.add(rim);
      const soil = new THREE.Mesh(new THREE.BoxGeometry(b.w, 0.16, b.d), soilMat);
      soil.position.set(b.cx, 0.08, b.cz);
      soil.receiveShadow = true;
      this.group.add(soil);
    }

    const totalFlowers = beds.reduce((sum, b) => sum + b.count, 0);
    const stemGeo = new THREE.CylinderGeometry(0.015, 0.02, 0.32, 5);
    const stemMat = new THREE.MeshStandardMaterial({ color: '#467d42', roughness: 0.85 });
    const stemInst = new THREE.InstancedMesh(stemGeo, stemMat, totalFlowers);

    // Tilt blossom discs so ALL flowers unmistakably face toward the house center!
    const bloomGeo = new THREE.ConeGeometry(0.095, 0.07, 6);
    bloomGeo.rotateX(Math.PI * 0.42);
    const bloomMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.6 });
    const bloomInst = new THREE.InstancedMesh(bloomGeo, bloomMat, totalFlowers);

    const palette = [
      new THREE.Color('#7cb8e8'), // Hydrangea blue
      new THREE.Color('#b697e8'), // Hydrangea lavender
      new THREE.Color('#f78fb3'), // Pink
      new THREE.Color('#fff5e4'), // Cream
      new THREE.Color('#f8d66d'), // Soft yellow
    ];
    const dummy = new THREE.Object3D();
    let idx = 0;
    let seed = 7711;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    for (const b of beds) {
      for (let i = 0; i < b.count; i++) {
        const fx = b.cx + (rand() - 0.5) * (b.w - 0.22);
        const fz = b.cz + (rand() - 0.5) * (b.d - 0.22);
        const hScale = 0.78 + rand() * 0.45;
        const yawToHouse = Math.atan2(0 - fx, -1.2 - fz);

        dummy.position.set(fx, 0.14 + 0.15 * hScale, fz);
        dummy.rotation.set(0, yawToHouse, 0);
        dummy.scale.set(1, hScale, 1);
        dummy.updateMatrix();
        stemInst.setMatrixAt(idx, dummy.matrix);

        dummy.position.set(fx, 0.16 + 0.32 * hScale, fz);
        dummy.rotation.set(0, yawToHouse + Math.PI, 0);
        dummy.scale.setScalar(0.85 + rand() * 0.35);
        dummy.updateMatrix();
        bloomInst.setMatrixAt(idx, dummy.matrix);
        bloomInst.setColorAt(idx, palette[idx % palette.length]);
        idx++;
      }
    }
    stemInst.instanceMatrix.needsUpdate = true;
    bloomInst.instanceMatrix.needsUpdate = true;
    if (bloomInst.instanceColor) bloomInst.instanceColor.needsUpdate = true;
    stemInst.computeBoundingSphere();
    bloomInst.computeBoundingSphere();
    this.group.add(stemInst, bloomInst);
  }

  private buildSteppingStonePaths(stoneMat: THREE.Material): void {
    const stoneCoords: Array<[number, number, number]> = [
      // West side path from front yard to greenhouse, shed & back door
      [-1.4, 4.35, 0.36],
      [-2.6, 4.25, 0.35],
      [-3.85, 3.9, 0.36],
      [-4.6, 3.1, 0.35],
      [-4.6, -2.5, 0.36],
      [-4.5, -3.5, 0.36],
      [-4.55, -4.5, 0.38],
      [-4.45, -5.5, 0.36],
      [-4.15, -6.75, 0.36],
      // Rear path connecting West Yard -> Shed Door -> East Side -> Engawa
      [-3.1, -7.12, 0.32],
      [-1.9, -7.12, 0.32],
      [-0.75, -6.55, 0.34],
      [-0.68, -6.02, 0.36],
      [0.45, -6.35, 0.36],
      [2.0, -6.45, 0.36],
      [3.6, -7.15, 0.34],
      [5.4, -6.7, 0.36],
      [6.45, -5.6, 0.38],
      [6.6, -4.5, 0.38],
      [7.15, -3.4, 0.36],
    ];
    const stepGeo = new THREE.CylinderGeometry(1, 1.05, 0.07, 8);
    const stepInst = new THREE.InstancedMesh(stepGeo, stoneMat, stoneCoords.length);
    stepInst.receiveShadow = true;
    const dummy = new THREE.Object3D();
    stoneCoords.forEach(([sx, sz, rad], idx) => {
      dummy.position.set(sx, 0.038, sz);
      dummy.rotation.set(0, idx * 0.7, 0);
      dummy.scale.set(rad, 1, rad * 0.85);
      dummy.updateMatrix();
      stepInst.setMatrixAt(idx, dummy.matrix);
    });
    stepInst.instanceMatrix.needsUpdate = true;
    stepInst.computeBoundingSphere();
    this.group.add(stepInst);
  }

  private buildGreenhouseNook(
    woodMat: THREE.Material,
    glassMat: THREE.Material,
    terracottaMat: THREE.Material,
    soilMat: THREE.Material,
    metalMat: THREE.Material
  ): void {
    void glassMat;
    const gx = -5.70;
    const gz = -6.04;
    const gh = new THREE.Group();
    gh.position.set(gx, 0, gz);

    const clearGlassMat = this.mats.showcaseGlass();
    const curbMat = this.mats.detailedConcrete('#b4b0a6', 2);
    const darkCedarMat = this.mats.woodSlats('#6e4c32');
    const creamPotMat = new THREE.MeshStandardMaterial({ color: '#e6dfd0', roughness: 0.72 });
    const leafDarkMat = new THREE.MeshStandardMaterial({ color: '#2f6a34', roughness: 0.84 });
    const leafBrightMat = new THREE.MeshStandardMaterial({ color: '#4d9646', roughness: 0.8 });
    const brassMat = new THREE.MeshStandardMaterial({ color: '#cfa24a', roughness: 0.32, metalness: 0.65 });
    const zincMat = new THREE.MeshStandardMaterial({ color: '#8a98a4', roughness: 0.34, metalness: 0.58 });
    const burlapMat = new THREE.MeshStandardMaterial({ color: '#bfa174', roughness: 0.92 });

    // 1. Raised concrete garden curb & gravel drainage floor
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.10, 1.98), curbMat);
    plinth.position.set(0, 0.05, 0);
    plinth.receiveShadow = true;
    gh.add(plinth);
    const gravelFloor = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.03, 1.82), this.mats.gravel());
    gravelFloor.position.set(0, 0.11, 0);
    gravelFloor.receiveShadow = true;
    gh.add(gravelFloor);

    // 2. Detailed timber flower-shade carpentry (posts, top plates, pitched rafters, mullions & corner knee braces)
    const posts: Array<[number, number, number]> = [
      [-0.74, -0.88, 2.26],
      [-0.74, 0.88, 2.26],
      [0.74, -0.88, 1.98],
      [0.74, 0.88, 1.98],
    ];
    for (const [px, pz, ph] of posts) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.085, ph, 0.085), woodMat);
      post.position.set(px, 0.10 + ph * 0.5, pz);
      post.castShadow = true;
      gh.add(post);
      // Corner timber base bracket
      const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.14, 0.11), metalMat);
      shoe.position.set(px, 0.16, pz);
      gh.add(shoe);
    }
    // Horizontal eaves beams, mid-wall wainscot rails & lattice back-slats
    const backBeam = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.10, 1.92), darkCedarMat);
    backBeam.position.set(-0.74, 2.34, 0);
    gh.add(backBeam);
    const frontBeam = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.10, 1.92), darkCedarMat);
    frontBeam.position.set(0.74, 2.06, 0);
    gh.add(frontBeam);
    // Low timber kick-walls along west & north sides
    const backKick = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.44, 1.76), woodMat);
    backKick.position.set(-0.74, 0.32, 0);
    gh.add(backKick);
    const northKick = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.44, 0.07), woodMat);
    northKick.position.set(0, 0.32, -0.88);
    gh.add(northKick);
    // Mid-height mullions on back & north glass walls
    for (const mz of [-0.30, 0.30]) {
      const mul = new THREE.Mesh(new THREE.BoxGeometry(0.045, 1.82, 0.045), woodMat);
      mul.position.set(-0.74, 1.42, mz);
      gh.add(mul);
    }
    for (const mx of [-0.24, 0.26]) {
      const mul = new THREE.Mesh(new THREE.BoxGeometry(0.045, 1.62, 0.045), woodMat);
      mul.position.set(mx, 1.32, -0.88);
      gh.add(mul);
    }
    // Sloped roof rafters + front decorative scalloped eaves fascia
    const roofTilt = -0.185;
    for (const rz of [-0.88, -0.44, 0, 0.44, 0.88]) {
      const rafter = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.07, 0.055), darkCedarMat);
      rafter.position.set(0.02, 2.22, rz);
      rafter.rotation.z = roofTilt;
      rafter.castShadow = true;
      gh.add(rafter);
    }
    const frontFascia = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.14, 2.04), woodMat);
    frontFascia.position.set(0.86, 2.02, 0);
    gh.add(frontFascia);
    // Diagonal wooden knee braces at front posts
    for (const bz of [-0.88, 0.88]) {
      const brace = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.42, 0.055), darkCedarMat);
      brace.position.set(0.56, 1.94, bz);
      brace.rotation.z = -0.78;
      gh.add(brace);
    }

    // 3. Crystal-clear glass conservatory roof & walls (separate group excluded from static batching!)
    this.greenhouseGlassGroup.position.set(gx, 0, gz);
    const addPane = (w: number, h: number, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) => {
      const pane = new THREE.Mesh(new THREE.PlaneGeometry(w, h), clearGlassMat);
      pane.position.set(x, y, z);
      pane.rotation.set(rx, ry, rz);
      pane.castShadow = false;
      pane.receiveShadow = false;
      pane.renderOrder = 3;
      pane.userData.__skipAnimeOutline = true;
      this.greenhouseGlassGroup.add(pane);
    };
    addPane(1.72, 1.80, -0.74, 1.44, 0, 0, Math.PI * 0.5, 0); // West glass wall
    addPane(1.44, 1.62, 0, 1.35, -0.88, 0, 0, 0); // North glass wall
    addPane(1.78, 2.00, 0.02, 2.255, 0, -Math.PI * 0.5, 0, roofTilt); // Pitched skylight glass roof
    this.group.add(this.greenhouseGlassGroup);

    // 4. Two-tier slatted wooden potting bench + upper plant shelf + gardening tools
    for (let s = 0; s < 5; s++) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.036, 1.66), woodMat);
      slat.position.set(-0.56 + s * 0.13, 0.80, 0);
      gh.add(slat);
    }
    // Lower storage rack slats
    for (let s = 0; s < 4; s++) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.03, 1.56), darkCedarMat);
      slat.position.set(-0.54 + s * 0.135, 0.28, 0);
      gh.add(slat);
    }
    for (const lz of [-0.74, 0.74]) {
      for (const lx of [-0.58, -0.04]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.72, 0.06), darkCedarMat);
        leg.position.set(lx, 0.44, lz);
        gh.add(leg);
      }
    }
    // Upper display shelf mounted along back wall for hanging & trailing flowers
    const upperShelf = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.036, 1.62), woodMat);
    upperShelf.position.set(-0.54, 1.48, 0);
    gh.add(upperShelf);
    for (const bz of [-0.62, 0, 0.62]) {
      const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.04, 0.04), darkCedarMat);
      bracket.position.set(-0.56, 1.38, bz);
      bracket.rotation.z = 0.55;
      gh.add(bracket);
    }
    // Burlap potting-soil sack + stacked spare clay pots + hand trowel on lower rack
    const soilBag = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.24, 0.38), burlapMat);
    soilBag.position.set(-0.34, 0.42, -0.44);
    soilBag.rotation.y = 0.15;
    gh.add(soilBag);
    for (let sp = 0; sp < 3; sp++) {
      const spare = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.07, 0.13, 9), terracottaMat);
      spare.position.set(-0.32, 0.36 + sp * 0.055, 0.42);
      gh.add(spare);
    }
    // Small hand trowel lying beside pots on the bench
    const trowelHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.017, 0.12, 6), darkCedarMat);
    trowelHandle.position.set(-0.14, 0.835, 0.04);
    trowelHandle.rotation.set(0, 0.5, Math.PI * 0.5);
    gh.add(trowelHandle);
    const trowelBlade = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.014, 0.055), zincMat);
    trowelBlade.position.set(-0.05, 0.832, -0.01);
    trowelBlade.rotation.y = 0.5;
    gh.add(trowelBlade);

    // Helper: builds a rich multi-petal potted flower with rimmed pot, stems, radial leaves & detailed blooms!
    const stemGeo = new THREE.CylinderGeometry(0.008, 0.011, 0.19, 5);
    const leafGeo = new THREE.BoxGeometry(0.085, 0.012, 0.038);
    const petalGeo = new THREE.BoxGeometry(0.048, 0.012, 0.028);
    const centerGeo = new THREE.SphereGeometry(0.019, 6, 5);
    const buildDetailedFlowerPot = (
      potMat: THREE.Material,
      bloomHex: string,
      centerHex: string,
      scale = 1.0,
      tallSpike = false
    ): THREE.Group => {
      const pg = new THREE.Group();
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.115 * scale, 0.082 * scale, 0.19 * scale, 10), potMat);
      body.position.y = 0.095 * scale;
      pg.add(body);
      // Rolled terracotta pot rim lip
      const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.128 * scale, 0.120 * scale, 0.036 * scale, 10), potMat);
      rim.position.y = 0.182 * scale;
      pg.add(rim);
      const soil = new THREE.Mesh(new THREE.CylinderGeometry(0.108 * scale, 0.108 * scale, 0.022 * scale, 10), soilMat);
      soil.position.y = 0.19 * scale;
      pg.add(soil);

      const bloomMat = new THREE.MeshStandardMaterial({ color: bloomHex, roughness: 0.58 });
      const centerMat = new THREE.MeshStandardMaterial({ color: centerHex, roughness: 0.65 });
      // Radial foliage rosette leaves fanning around pot rim
      for (let li = 0; li < 7; li++) {
        const ang = (li / 7) * Math.PI * 2 + scale;
        const lf = new THREE.Mesh(leafGeo, li % 2 === 0 ? leafDarkMat : leafBrightMat);
        lf.position.set(Math.cos(ang) * 0.068 * scale, 0.225 * scale, Math.sin(ang) * 0.068 * scale);
        lf.rotation.set(0, -ang, 0.34);
        lf.scale.setScalar(scale * 1.1);
        pg.add(lf);
      }
      // 3 angled stems with multi-petal flowers (or lavender floral spikes!)
      const stemOffsets: Array<[number, number, number]> = [
        [0, 0, 0.28],
        [-0.045, 0.035, 0.24],
        [0.048, -0.032, 0.25],
      ];
      for (let si = 0; si < stemOffsets.length; si++) {
        const [ox, oz, topY] = stemOffsets[si];
        const st = new THREE.Mesh(stemGeo, leafDarkMat);
        st.position.set(ox * scale, (0.19 + (topY - 0.19) * 0.5) * scale, oz * scale);
        st.rotation.set(oz * 2.2, 0, -ox * 2.2);
        st.scale.setScalar(scale);
        pg.add(st);

        if (tallSpike) {
          for (let sp = 0; sp < 4; sp++) {
            const bud = new THREE.Mesh(centerGeo, bloomMat);
            bud.position.set(ox * 1.25 * scale, (topY + sp * 0.035) * scale, oz * 1.25 * scale);
            bud.scale.set(0.85 * scale, 1.35 * scale, 0.85 * scale);
            pg.add(bud);
          }
        } else {
          const head = new THREE.Group();
          head.position.set(ox * 1.35 * scale, (topY + 0.05) * scale, oz * 1.35 * scale);
          head.rotation.set(oz * 1.8, si * 1.1, -ox * 1.8);
          for (let pi = 0; pi < 6; pi++) {
            const pa = (pi / 6) * Math.PI * 2;
            const pet = new THREE.Mesh(petalGeo, bloomMat);
            pet.position.set(Math.cos(pa) * 0.034 * scale, 0, Math.sin(pa) * 0.034 * scale);
            pet.rotation.set(0, -pa, -0.18);
            pet.scale.setScalar(scale);
            head.add(pet);
          }
          const core = new THREE.Mesh(centerGeo, centerMat);
          core.scale.setScalar(scale);
          head.add(core);
          pg.add(head);
        }
      }
      return pg;
    };

    // 5 decorative potted flowers arranged neatly on the upper shelf & bench back!
    const decoPots: Array<[number, number, number, string, string, number, boolean, boolean]> = [
      [-0.54, 1.50, -0.58, '#f47ca8', '#ffe066', 0.88, false, false],
      [-0.54, 1.50, -0.18, '#72b6f0', '#fff7d6', 0.92, false, true],
      [-0.54, 1.50, 0.22, '#ffd44c', '#b85c24', 0.86, false, false],
      [-0.54, 1.50, 0.60, '#a482e8', '#e6d8ff', 0.88, true, true],
      [-0.44, 0.82, -0.02, '#ff7a6b', '#ffdf6b', 0.94, false, true],
    ];
    for (const [px, py, pz, col, ctr, sc, spike, useCream] of decoPots) {
      const dp = buildDetailedFlowerPot(useCream ? creamPotMat : terracottaMat, col, ctr, sc, spike);
      dp.position.set(px, py, pz);
      gh.add(dp);
    }

    this.group.add(gh);
    this.localColliders.push({
      minX: gx - 0.82,
      maxX: gx + 0.06,
      minY: 0,
      maxY: 2.35,
      minZ: gz - 0.98,
      maxZ: gz + 0.98,
    });

    // 5. Three interactive knockable potted flowers (kept with exact IDs & physics!)
    const potConfigs: Array<{
      id: string;
      label: string;
      x: number;
      y: number;
      z: number;
      floorY: number;
      bloomHex: string;
      centerHex: string;
      spike: boolean;
    }> = [
      { id: 'gh_pot_1', label: 'Terracotta Pot (Marigold)', x: gx - 0.16, y: 0.82, z: gz - 0.56, floorY: 0.12, bloomHex: '#f59c24', centerHex: '#b34c18', spike: false },
      { id: 'gh_pot_2', label: 'Terracotta Pot (Lavender)', x: gx - 0.16, y: 0.82, z: gz - 0.14, floorY: 0.12, bloomHex: '#9c78e4', centerHex: '#dfd0ff', spike: true },
      { id: 'gh_pot_3', label: 'Clay Planter Pot (Hydrangea)', x: gx + 0.34, y: 0.12, z: gz + 0.62, floorY: 0.12, bloomHex: '#69b4f2', centerHex: '#eef8ff', spike: false },
    ];
    for (const pc of potConfigs) {
      const pg = buildDetailedFlowerPot(terracottaMat, pc.bloomHex, pc.centerHex, 1.0, pc.spike);
      pg.position.set(pc.x, pc.y, pc.z);
      this.group.add(pg);
      this.pots.push({
        id: pc.id,
        label: pc.label,
        mesh: pg,
        homePos: pg.position.clone(),
        velocity: new THREE.Vector3(),
        angVel: new THREE.Vector3(),
        floorY: pc.floorY,
        sleeping: true,
        knocked: false,
      });
    }

    // 6. Detailed vintage galvanized-zinc & brass gardening watering can (jouro) sitting prominently on the potting bench!
    const can = new THREE.Group();
    can.position.set(gx - 0.18, 0.82, gz + 0.44);
    can.rotation.y = 0.42;
    // Tapered metal tank body + embossed decorative brass ribs
    const canBody = new THREE.Mesh(new THREE.CylinderGeometry(0.108, 0.122, 0.25, 14), zincMat);
    canBody.position.y = 0.125;
    canBody.castShadow = true;
    can.add(canBody);
    for (const ry of [0.055, 0.195]) {
      const rib = new THREE.Mesh(new THREE.TorusGeometry(0.116, 0.008, 6, 16), brassMat);
      rib.position.y = ry;
      rib.rotation.x = Math.PI * 0.5;
      can.add(rib);
    }
    // Half-dome splash hood over front top of tank + open fill aperture rim
    const topRim = new THREE.Mesh(new THREE.TorusGeometry(0.106, 0.009, 6, 16), brassMat);
    topRim.position.y = 0.25;
    topRim.rotation.x = Math.PI * 0.5;
    can.add(topRim);
    const hood = new THREE.Mesh(
      new THREE.CylinderGeometry(0.106, 0.106, 0.016, 12, 1, false, -Math.PI * 0.5, Math.PI),
      zincMat
    );
    hood.position.y = 0.252;
    can.add(hood);
    // Long tapered spout + diagonal brace strut + flared brass perforated shower rose head
    const spout = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.036, 0.34, 10), zincMat);
    spout.position.set(0.20, 0.18, 0);
    spout.rotation.z = -0.86;
    can.add(spout);
    const spoutBrace = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.13, 6), brassMat);
    spoutBrace.position.set(0.145, 0.23, 0);
    spoutBrace.rotation.z = 0.45;
    can.add(spoutBrace);
    const roseNeck = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.018, 0.055, 12), brassMat);
    roseNeck.position.set(0.34, 0.30, 0);
    roseNeck.rotation.z = -0.86;
    can.add(roseNeck);
    const roseFace = new THREE.Mesh(
      new THREE.CircleGeometry(0.042, 12),
      new THREE.MeshStandardMaterial({ color: '#7d5f28', roughness: 0.45, metalness: 0.6 })
    );
    roseFace.position.set(0.362, 0.32, 0);
    roseFace.rotation.y = Math.PI * 0.5;
    roseFace.rotation.x = -0.7;
    can.add(roseFace);
    // Curved rear pouring D-handle + arched top carrying bail handle
    const rearHandle = new THREE.Mesh(new THREE.TorusGeometry(0.088, 0.012, 6, 14, Math.PI), zincMat);
    rearHandle.position.set(-0.105, 0.135, 0);
    rearHandle.rotation.z = Math.PI * 0.5;
    can.add(rearHandle);
    const topBail = new THREE.Mesh(new THREE.TorusGeometry(0.108, 0.010, 6, 14, Math.PI), brassMat);
    topBail.position.set(0, 0.245, 0);
    can.add(topBail);

    this.group.add(can);
    this.wateringCanMesh = can;
  }

  private buildGardenShed(
    cedarMat: THREE.Material,
    darkWoodMat: THREE.Material,
    roofMat: THREE.Material,
    metalMat: THREE.Material
  ): void {
    // Positioned cleanly in the open rear-center-west yard (-2.05, -6.02):
    // >= 0.53m clear from rear boundary wall (z=-7.55), >= 0.36m clear from house rear wall (z=-4.75),
    // and >= 1.70m clear walkway to the greenhouse nook (-5.70, -6.04).
    const sx = -2.05;
    const sz = -6.02;
    const shed = new THREE.Group();
    shed.position.set(sx, 0, sz);

    // Concrete block footings & elevated timber floor
    const footingMat = this.mats.detailedConcrete('#a8a69e', 2);
    for (const fx of [-0.62, 0.62]) {
      for (const fz of [-0.62, 0.62]) {
        const foot = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.12, 0.24), footingMat);
        foot.position.set(fx, 0.06, fz);
        shed.add(foot);
      }
    }
    const floor = new THREE.Mesh(new THREE.BoxGeometry(1.58, 0.1, 1.56), darkWoodMat);
    floor.position.set(0, 0.13, 0);
    shed.add(floor);
    // Front threshold step facing East (+X) into the open center yard
    const step = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.12, 1.04), footingMat);
    step.position.set(0.92, 0.06, 0);
    shed.add(step);

    // Back, north, south & proper front left/right jamb walls + door lintel framing the 0.94m doorway
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.12, 1.58), cedarMat);
    backWall.position.set(-0.76, 1.19, 0);
    shed.add(backWall);
    const northWall = new THREE.Mesh(new THREE.BoxGeometry(1.56, 2.12, 0.12), cedarMat);
    northWall.position.set(0, 1.19, -0.73);
    shed.add(northWall);
    const southWall = new THREE.Mesh(new THREE.BoxGeometry(1.56, 2.12, 0.12), cedarMat);
    southWall.position.set(0, 1.19, 0.73);
    shed.add(southWall);
    // Front wall jambs flanking the 0.94m door + upper header lintel
    const frontJambN = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.12, 0.32), cedarMat);
    frontJambN.position.set(0.74, 1.19, -0.63);
    shed.add(frontJambN);
    const frontJambS = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.12, 0.32), cedarMat);
    frontJambS.position.set(0.74, 1.19, 0.63);
    shed.add(frontJambS);
    const frontHeader = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.24, 1.00), darkWoodMat);
    frontHeader.position.set(0.74, 2.13, 0);
    shed.add(frontHeader);

    // Sloped overhanging shingled roof + fascia eaves (strictly clear of rear boundary wall & house eaves!)
    const roof = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.14, 1.82), roofMat);
    roof.position.set(0.03, 2.31, 0);
    roof.rotation.z = -0.14;
    shed.add(roof);

    // Coiled garden hose & rake neatly stowed inside
    const hoseMat = new THREE.MeshStandardMaterial({ color: '#3b8c52', roughness: 0.65 });
    const hose = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.036, 8, 16), hoseMat);
    hose.position.set(-0.64, 1.05, 0.36);
    hose.rotation.y = Math.PI / 2;
    shed.add(hose);

    const rakeShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.42, 6), darkWoodMat);
    rakeShaft.position.set(-0.60, 0.84, -0.34);
    rakeShaft.rotation.z = 0.08;
    shed.add(rakeShaft);
    const rakeHead = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.06, 0.32), metalMat);
    rakeHead.position.set(-0.56, 1.54, -0.34);
    shed.add(rakeHead);

    // Wooden step ladder leaned neatly against WEST back exterior wall (clear of both boundary wall & house wall!)
    for (const railZ of [-0.18, 0.16]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.98, 0.055), darkWoodMat);
      rail.position.set(-1.00, 0.98, railZ);
      rail.rotation.z = -0.20;
      shed.add(rail);
    }
    for (let r = 0; r < 6; r++) {
      const rung = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.34), cedarMat);
      rung.position.set(-1.15 + r * 0.062, 0.28 + r * 0.28, -0.01);
      shed.add(rung);
    }

    // Hinged paneled wooden shed door with cross-brace & padlock
    this.shedDoorPivot.position.set(0.74, 0.14, -0.47);
    const doorMesh = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.88, 0.94), darkWoodMat);
    doorMesh.position.set(0, 0.95, 0.47);
    this.shedDoorPivot.add(doorMesh);
    const doorBrace = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.1, 0.82), cedarMat);
    doorBrace.position.set(0.05, 0.95, 0.47);
    this.shedDoorPivot.add(doorBrace);
    const padlock = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.09, 0.06), metalMat);
    padlock.position.set(0.06, 0.91, 0.86);
    this.shedDoorPivot.add(padlock);
    shed.add(this.shedDoorPivot);

    // Detailed Japanese AC outdoor unit + slim-duct conduit mounted neatly on Shizuka's west house wall
    const acGroup = new THREE.Group();
    acGroup.position.set(-4.72, 0.36, -2.35);
    const acBox = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.58, 0.78), this.mats.acUnitFront());
    acGroup.add(acBox);
    const acPad = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.08, 0.84), footingMat);
    acPad.position.set(0, -0.32, 0);
    acGroup.add(acPad);
    const acDuct = new THREE.Mesh(new THREE.BoxGeometry(0.07, 2.25, 0.08), footingMat);
    acDuct.position.set(0.16, 1.15, 0.34);
    acGroup.add(acDuct);
    this.group.add(acGroup);

    this.group.add(shed);
    this.localColliders.push(
      { minX: sx - 0.84, maxX: sx - 0.68, minY: 0, maxY: 2.35, minZ: sz - 0.80, maxZ: sz + 0.80 },
      { minX: sx - 0.80, maxX: sx + 0.80, minY: 0, maxY: 2.35, minZ: sz - 0.80, maxZ: sz - 0.66 },
      { minX: sx - 0.80, maxX: sx + 0.80, minY: 0, maxY: 2.35, minZ: sz + 0.66, maxZ: sz + 0.80 }
    );
  }

  private buildBirdBathAndPond(stoneMat: THREE.Material, darkStoneMat: THREE.Material): void {
    // Bird Bath tucked neatly in rear-east corner of garden
    const bathGroup = new THREE.Group();
    bathGroup.position.set(5.82, 0, -6.15);
    const bathBase = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, 0.14, 10), stoneMat);
    bathBase.position.y = 0.07;
    bathGroup.add(bathBase);
    const bathPed = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.15, 0.68, 10), stoneMat);
    bathPed.position.y = 0.45;
    bathGroup.add(bathPed);
    const bathBowl = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.18, 0.14, 14), stoneMat);
    bathBowl.position.y = 0.82;
    bathGroup.add(bathBowl);
    const bathWater = new THREE.Mesh(
      new THREE.CircleGeometry(0.3, 14),
      this.mats.water()
    );
    bathWater.rotation.x = -Math.PI / 2;
    bathWater.position.y = 0.895;
    bathGroup.add(bathWater);
    this.group.add(bathGroup);
    this.localColliders.push({ minX: 5.45, maxX: 6.19, minY: 0, maxY: 0.95, minZ: -6.52, maxZ: -5.78 });

    // Japanese Koi Fish Pond placed 100% OUTSIDE in the east side garden (clear of house wall at x=4.5 & east wall at x=7.0!)
    const pondGroup = new THREE.Group();
    pondGroup.position.set(5.72, 0, -3.55);

    // Dark recessed stone pond bed beneath translucent animated water
    const pondBed = new THREE.Mesh(
      new THREE.CircleGeometry(0.78, 22),
      new THREE.MeshStandardMaterial({ color: '#1b3f4f', roughness: 0.95 })
    );
    pondBed.rotation.x = -Math.PI / 2;
    pondBed.scale.set(0.92, 1.18, 1);
    pondBed.position.y = 0.025;
    pondGroup.add(pondBed);

    // Animated shimmering pond water surface
    const pondWater = new THREE.Mesh(new THREE.CircleGeometry(0.76, 24), this.mats.water());
    pondWater.rotation.x = -Math.PI / 2;
    pondWater.scale.set(0.92, 1.18, 1);
    pondWater.position.y = 0.085;
    pondGroup.add(pondWater);

    // Natural layered mossy river stones encircling the pond rim
    const mossStoneMat = this.mats.toon('#5d7054', 'shizukaPondMoss');
    for (let i = 0; i < 14; i++) {
      const ang = (i / 14) * Math.PI * 2;
      const rock = new THREE.Mesh(
        new THREE.DodecahedronGeometry(0.14 + (i % 3) * 0.035, 0),
        i % 3 === 0 ? mossStoneMat : i % 2 === 0 ? stoneMat : darkStoneMat
      );
      rock.position.set(Math.cos(ang) * 0.74, 0.11, Math.sin(ang) * 0.93);
      rock.scale.set(1.15, 0.62, 1.05);
      rock.rotation.y = ang * 1.3;
      pondGroup.add(rock);
    }

    // Floating green lily pads + pale pink lotus blooms
    const padMat = new THREE.MeshStandardMaterial({ color: '#3b7d3b', roughness: 0.78 });
    const lotusMat = new THREE.MeshStandardMaterial({ color: '#f7b4c8', roughness: 0.65 });
    const pads: Array<[number, number, number, boolean]> = [
      [-0.24, -0.34, 0.15, true],
      [-0.08, -0.46, 0.12, false],
      [0.26, 0.36, 0.16, true],
      [0.12, 0.48, 0.11, false],
    ];
    for (const [px, pz, pr, hasLotus] of pads) {
      const pad = new THREE.Mesh(new THREE.CircleGeometry(pr, 10, 0.25, Math.PI * 1.85), padMat);
      pad.rotation.x = -Math.PI / 2;
      pad.rotation.z = px * 5;
      pad.position.set(px, 0.095, pz);
      pondGroup.add(pad);
      if (hasLotus) {
        const lotus = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.06, 6), lotusMat);
        lotus.rotation.x = Math.PI;
        lotus.position.set(px, 0.125, pz);
        pondGroup.add(lotus);
      }
    }

    // 2 bright miniature orange-and-white Japanese koi fish visible in the clear pond water
    const koiOrange = new THREE.MeshStandardMaterial({ color: '#f06424', roughness: 0.35 });
    const koiGold = new THREE.MeshStandardMaterial({ color: '#f5b832', roughness: 0.35 });
    for (const [kx, kz, kRot, kMat] of [
      [-0.14, 0.08, 0.6, koiOrange],
      [0.18, -0.16, -2.1, koiGold],
    ] as Array<[number, number, number, THREE.Material]>) {
      const koi = new THREE.Group();
      const body = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), kMat);
      body.scale.set(0.75, 0.55, 2.2);
      koi.add(body);
      const tail = new THREE.Mesh(new THREE.ConeGeometry(0.036, 0.08, 4), kMat);
      tail.rotation.x = Math.PI * 0.5;
      tail.position.set(0, 0, -0.11);
      koi.add(tail);
      koi.position.set(kx, 0.068, kz);
      koi.rotation.y = kRot;
      pondGroup.add(koi);
    }

    this.group.add(pondGroup);
  }

  private buildWindChime(x: number, y: number, z: number): void {
    const pivot = new THREE.Group();
    pivot.position.set(x, y, z);
    const bellMat = new THREE.MeshStandardMaterial({
      color: '#a8e4f5',
      roughness: 0.14,
      metalness: 0.18,
      transparent: true,
      opacity: 0.75,
    });
    const bell = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 8), bellMat);
    bell.position.y = -0.1;
    pivot.add(bell);
    const strip = new THREE.Mesh(
      new THREE.PlaneGeometry(0.045, 0.22),
      new THREE.MeshStandardMaterial({ color: '#f7d979', side: THREE.DoubleSide, roughness: 0.8 })
    );
    strip.position.y = -0.28;
    pivot.add(strip);
    this.group.add(pivot);
    this.windChimePivots.push(pivot);
  }

  private createRecitalPosterTexture(): THREE.CanvasTexture | null {
    if (typeof document === 'undefined') return null;
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 340;
    const ctx = c.getContext('2d');
    if (!ctx) return null;

    ctx.fillStyle = '#faf3e1';
    ctx.fillRect(0, 0, 256, 340);
    ctx.strokeStyle = '#6d5846';
    ctx.lineWidth = 8;
    ctx.strokeRect(10, 10, 236, 320);
    ctx.strokeStyle = '#c89b3c';
    ctx.lineWidth = 2;
    ctx.strokeRect(20, 20, 216, 300);

    ctx.fillStyle = '#3b4a3f';
    ctx.font = 'bold 18px serif';
    ctx.textAlign = 'center';
    ctx.fillText('SPRING RECITAL', 128, 62);
    ctx.fillStyle = '#7c5d3a';
    ctx.font = 'bold 13px sans-serif';
    ctx.fillText('TSUKIMIDAI HALL', 128, 86);

    ctx.fillStyle = '#2b2622';
    ctx.fillRect(58, 118, 140, 74);
    for (let k = 0; k < 7; k++) {
      ctx.fillStyle = '#fffef8';
      ctx.fillRect(62 + k * 19, 122, 17, 66);
    }
    for (const bk of [0, 1, 3, 4, 5]) {
      ctx.fillStyle = '#1f1c1a';
      ctx.fillRect(74 + bk * 19, 122, 11, 39);
    }

    ctx.fillStyle = '#b9822c';
    ctx.font = 'bold 28px serif';
    ctx.fillText('♪   ♫   ♪', 128, 232);

    ctx.fillStyle = '#473d33';
    ctx.font = 'bold 12px serif';
    ctx.fillText('NOCTURNE IN G · OP. 12', 128, 268);
    ctx.font = '11px monospace';
    ctx.fillText('OPENING · 17:00', 128, 294);

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  private toWorld(local: THREE.Vector3): THREE.Vector3 {
    this.group.updateMatrixWorld(true);
    return local.clone().applyMatrix4(this.group.matrixWorld);
  }

  /**
   * Exact camera pose for Dev "Compare with REF-S1":
   * 14 m in front of the compound wall, eye height 1.6 m, FOV 45 deg.
   * Positioned slightly right (+X) so the main block's right face & two tall 2F windows show cleanly like REF-S1.
   */
  public getCompareRefCameraPose(): { pos: THREE.Vector3; lookAt: THREE.Vector3; fov: number } {
    const camPos = this.toWorld(new THREE.Vector3(3.8, 1.6, GardenHouseExteriorSystem.FRONT_WALL_Z + 14.0));
    const lookAt = this.toWorld(new THREE.Vector3(-0.35, 3.5, GardenHouseExteriorSystem.MAIN_FRONT_Z));
    return { pos: camPos, lookAt, fov: 45 };
  }

  public setQuality(quality: QualityPreset): void {
    if (this.quality === quality) return;
    this.quality = quality;
    const prev = this.texSet;
    this.texSet = createGardenHouseTextures(quality);
    const apply = (
      mat: THREE.MeshToonMaterial | THREE.MeshStandardMaterial,
      map: THREE.CanvasTexture | null,
      bump?: THREE.CanvasTexture | null
    ) => {
      mat.map = map;
      if (bump !== undefined) mat.bumpMap = bump;
      mat.needsUpdate = true;
    };
    apply(this.mintWallMat, this.texSet.beigePlaster);
    apply(this.rightWingWallMat, this.texSet.beigePlaster);
    apply(this.yellowWallMat, this.texSet.concreteBlock);
    apply(this.fieldstoneMat, this.texSet.concreteBlock);
    apply(this.clayRoofMat, this.texSet.orangeYellowTiles, this.texSet.clayTilesBump);
    apply(this.woodSlatMat, this.texSet.woodSlats, this.texSet.woodSlatsBump);
    prev.dispose();
  }

  public getFrontDoorWorldPos(): THREE.Vector3 {
    return this.toWorld(this.frontDoorLocal);
  }

  public getBackDoorWorldPos(): THREE.Vector3 {
    return this.toWorld(this.backDoorLocal);
  }

  public getEngawaDoorWorldPos(): THREE.Vector3 {
    return this.toWorld(this.engawaDoorLocal);
  }

  public getSpawnOutsidePos(exitKind: 'front' | 'back' | 'engawa' = 'front'): {
    pos: THREE.Vector3;
    yaw: number;
  } {
    if (exitKind === 'back') {
      return { pos: this.toWorld(this.backOutsideLocal), yaw: Math.PI * 0.5 };
    }
    if (exitKind === 'engawa') {
      return { pos: this.toWorld(this.engawaOutsideLocal), yaw: -Math.PI * 0.5 };
    }
    return { pos: this.toWorld(this.frontOutsideLocal), yaw: Math.PI };
  }

  public getShedHidingSpotWorld(): HidingSpotDef {
    return {
      id: 'h2_hide_garden_shed',
      room: NAMES.rooms.gardenShed,
      label: 'Garden Shed',
      prompt: 'Hide inside Garden Shed',
      triggerPos: this.toWorld(this.shedHideLocalTrigger),
      cameraPos: this.toWorld(this.shedHideLocalCam),
      exitPos: this.toWorld(this.shedHideLocalExit),
      baseYaw: -Math.PI * 0.5,
      maskKind: 'slats',
      radius: 2.1,
    };
  }

  public setShedUnlocked(unlocked: boolean): void {
    this.shedUnlocked = unlocked;
    if (unlocked && !this.shedOpen) {
      this.shedOpen = true;
    }
    this.collidersDirty = true;
  }

  public consumeCollidersDirty(): boolean {
    const v = this.collidersDirty;
    this.collidersDirty = false;
    return v;
  }

  public isShedUnlocked(): boolean {
    return this.shedUnlocked;
  }

  public collectGardenInteractables(
    out: Interactable[],
    opts: {
      hasGardenKey: boolean;
      onUnlockShed: () => void;
      onEnterShedHide: (spot: HidingSpotDef) => void;
    }
  ): void {
    // 1. Iron Gate at left-center concrete block wall opening
    const gatePos = this.toWorld(new THREE.Vector3(-2.73, 0.65, GardenHouseExteriorSystem.FRONT_WALL_Z));
    out.push({
      id: 'h2_ext_garden_gate',
      label: this.gateOpen ? 'Close Iron Gate' : 'Open Iron Gate',
      range: 2.2,
      position: gatePos,
      targetObject: this.gatePivot,
      action: 'custom',
      onInteract: () => {
        this.gateOpen = !this.gateOpen;
        this.collidersDirty = true;
        audioEngine.playSfx('gate_creak', gatePos, 0.9, GAME_CONFIG.noiseRadii.gardenGate);
        return this.gateOpen ? 'Swung open the iron garden gate.' : 'Latched the iron garden gate.';
      },
    });

    // 2. Garden Shed Door (locked -> Garden Key)
    const shedDoorPos = this.toWorld(new THREE.Vector3(-1.29, 1.05, -6.02));
    out.push({
      id: 'h2_ext_garden_shed_door',
      label: !this.shedUnlocked
        ? opts.hasGardenKey
          ? 'Unlock Garden Shed (Garden Key)'
          : 'Garden Shed (Locked)'
        : this.shedOpen
          ? 'Close Garden Shed'
          : 'Open Garden Shed',
      range: 2.2,
      position: shedDoorPos,
      targetObject: this.shedDoorPivot,
      action: 'custom',
      onInteract: () => {
        if (!this.shedUnlocked) {
          if (opts.hasGardenKey) {
            this.shedUnlocked = true;
            this.shedOpen = true;
            this.collidersDirty = true;
            audioEngine.playSfx('unlock_click', shedDoorPos, 0.95, GAME_CONFIG.noiseRadii.gentle);
            opts.onUnlockShed();
            return 'Unlocked the Garden Shed with the Garden Key!';
          }
          this.shedShakeTimer = 0.34;
          audioEngine.playSfx('door_locked', shedDoorPos, 0.9, GAME_CONFIG.noiseRadii.gentle);
          return NAMES.toasts.lockedNeedsGardenKey;
        }
        this.shedOpen = !this.shedOpen;
        this.collidersDirty = true;
        audioEngine.playSfx('door_hinge', shedDoorPos, 0.85, GAME_CONFIG.noiseRadii.hingeDoor);
        return this.shedOpen ? 'Opened the Garden Shed.' : 'Closed the Garden Shed.';
      },
    });

    // 3. Garden Shed Hiding Spot (#9)
    if (this.shedUnlocked && this.shedOpen) {
      const spot = this.getShedHidingSpotWorld();
      out.push({
        id: spot.id,
        label: spot.prompt,
        range: 2.1,
        position: spot.triggerPos,
        action: 'custom',
        onInteract: () => {
          opts.onEnterShedHide(spot);
          return 'Hiding inside the Garden Shed.';
        },
      });
    }

    // 4. Greenhouse Knockable Flower Pots
    for (const p of this.pots) {
      const pWorld = this.toWorld(p.mesh.position);
      out.push({
        id: p.id,
        label: `Knock ${p.label}`,
        range: 1.9,
        position: pWorld,
        targetObject: p.mesh,
        action: 'custom',
        onInteract: () => {
          p.sleeping = false;
          p.knocked = true;
          p.velocity.set(1.4 + Math.random() * 0.8, 1.3, (Math.random() - 0.5) * 1.4);
          p.angVel.set(5.5, 4.2, -5.0);
          audioEngine.playSfx('prop_crash_glass', pWorld, 0.88, GAME_CONFIG.noiseRadii.knockedPropMax);
          return `Knocked over ${p.label}!`;
        },
      });
    }

    // 5. Greenhouse Watering Can
    if (this.wateringCanMesh) {
      const canWorld = this.toWorld(this.wateringCanMesh.position);
      out.push({
        id: 'h2_ext_watering_can',
        label: this.wateringCanTipped ? 'Right Watering Can' : 'Tip Watering Can',
        range: 1.9,
        position: canWorld,
        targetObject: this.wateringCanMesh,
        action: 'custom',
        onInteract: () => {
          this.wateringCanTipped = !this.wateringCanTipped;
          this.wateringCanMesh!.rotation.z = this.wateringCanTipped ? -1.1 : 0;
          audioEngine.playSfx('water_tap', canWorld, 0.72, GAME_CONFIG.noiseRadii.normal);
          return this.wateringCanTipped ? 'Tipped the metal watering can.' : 'Set the watering can upright.';
        },
      });
    }

    // 6. Front Porch Wind Chime
    const chimeWorld = this.toWorld(new THREE.Vector3(-1.55, 2.25, GardenHouseExteriorSystem.MAIN_FRONT_Z + 0.72));
    out.push({
      id: 'h2_ext_wind_chime',
      label: 'Brush Wind Chime',
      range: 2.3,
      position: chimeWorld,
      action: 'custom',
      onInteract: () => {
        audioEngine.playSfx('wind_chime', chimeWorld, 0.95, GAME_CONFIG.noiseRadii.windChime);
        return 'The glass wind chime rings softly in the breeze.';
      },
    });
  }

  public getDynamicWorldColliders(): ColliderBox[] {
    const out: ColliderBox[] = [];
    const offset = this.toWorld(new THREE.Vector3(0, 0, 0));
    if (!this.gateOpen && this.gateLerp < 0.45) {
      out.push({
        minX: offset.x - 3.12,
        maxX: offset.x - 2.34,
        minY: 0,
        maxY: 1.0,
        minZ: offset.z + GardenHouseExteriorSystem.FRONT_WALL_Z - 0.08,
        maxZ: offset.z + GardenHouseExteriorSystem.FRONT_WALL_Z + 0.08,
      });
    }
    if (!this.shedOpen && this.shedLerp < 0.45) {
      out.push({
        minX: offset.x - 1.63,
        maxX: offset.x - 1.47,
        minY: 0,
        maxY: 2.15,
        minZ: offset.z - 7.30,
        maxZ: offset.z - 6.26,
      });
    }
    return out;
  }

  public update(dt: number, elapsed: number, playerWorldPos?: THREE.Vector3): void {
    const gateTarget = this.gateOpen ? 1 : 0;
    if (Math.abs(this.gateLerp - gateTarget) > 0.002) {
      const prevOpen = this.gateLerp >= 0.45;
      this.gateLerp += (gateTarget - this.gateLerp) * Math.min(1, dt * 7);
      this.gatePivot.rotation.y = THREE.MathUtils.lerp(0, -1.45, this.gateLerp);
      if ((this.gateLerp >= 0.45) !== prevOpen) this.collidersDirty = true;
    }

    const shedTarget = this.shedOpen ? 1 : 0;
    if (Math.abs(this.shedLerp - shedTarget) > 0.002) {
      const prevOpen = this.shedLerp >= 0.45;
      this.shedLerp += (shedTarget - this.shedLerp) * Math.min(1, dt * 6.5);
      this.shedDoorPivot.rotation.y = THREE.MathUtils.lerp(0, -1.65, this.shedLerp);
      if ((this.shedLerp >= 0.45) !== prevOpen) this.collidersDirty = true;
    }
    if (this.shedShakeTimer > 0) {
      this.shedShakeTimer = Math.max(0, this.shedShakeTimer - dt);
      this.shedDoorPivot.position.z =
        this.shedShakeTimer > 0 ? -0.5 + Math.sin(this.shedShakeTimer * 76) * 0.015 : -0.5;
    }

    for (let i = 0; i < this.windChimePivots.length; i++) {
      this.windChimePivots[i].rotation.z = Math.sin(elapsed * 2.1 + i * 1.4) * 0.14;
      this.windChimePivots[i].rotation.x = Math.cos(elapsed * 1.6 + i) * 0.08;
    }
    if (playerWorldPos) {
      this.chimeAmbientTimer -= dt;
      if (this.chimeAmbientTimer <= 0) {
        const dx = this.group.position.x - playerWorldPos.x;
        const dz = this.group.position.z - playerWorldPos.z;
        if (dx * dx + dz * dz < 144.0) {
          const centerW = this.toWorld(new THREE.Vector3(0, 0, 2.5));
          if (centerW.distanceTo(playerWorldPos) < 11.0) {
            this.chimeAmbientTimer = 7.5 + Math.random() * 6.0;
            audioEngine.playSfx('wind_chime', centerW, 0.45);
          } else {
            this.chimeAmbientTimer = 1.0;
          }
        } else {
          this.chimeAmbientTimer = 1.5;
        }
      }
    }

    const subDt = Math.min(dt, 0.04);
    for (const p of this.pots) {
      if (p.sleeping) continue;
      p.velocity.y -= 14.5 * subDt;
      p.mesh.position.addScaledVector(p.velocity, subDt);
      p.mesh.rotation.x += p.angVel.x * subDt;
      p.mesh.rotation.y += p.angVel.y * subDt;
      p.mesh.rotation.z += p.angVel.z * subDt;
      if (p.mesh.position.y <= p.floorY + 0.06) {
        p.mesh.position.y = p.floorY + 0.06;
        p.velocity.y = Math.abs(p.velocity.y) > 0.9 ? Math.abs(p.velocity.y) * 0.28 : 0;
        p.velocity.x *= 0.72;
        p.velocity.z *= 0.72;
        p.angVel.multiplyScalar(0.7);
        if (p.velocity.lengthSq() < 0.02) {
          p.sleeping = true;
        }
      }
    }
  }

  public dispose(): void {
    this.posterCanvasTex?.dispose();
    this.texSet.dispose();
  }
}
