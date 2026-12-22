import * as THREE from 'three';
import { ColliderBox, LANDMARKS } from '../config';
import { MaterialLibrary } from '../materials';
import { addBicycle } from '../builders/props';
import { GeometryBatcher } from '../builders/geometryUtils';
import { applyAnimeCelShadingToSubtree } from '../shared/animeCelShading';
import { batchStaticSubtree } from '../shared/staticSceneBatcher';
import { createSmartHouseTextures, SmartHouseTextureBundle } from './smartHouseTextures';
import type { QualityPreset } from '../main';

/**
 * House 5 ("The Smart House", id: house5_smart) modern Japanese exterior.
 * Sits on the existing LANDMARKS.dekisugi compound plot (-20.6, 20.8),
 * facing North (-Z) toward the residential street.
 *
 * Elements matched to Task 9 Section A:
 * - Crisp white modern walls, dark navy-blue roof, glass skylight
 * - Large clean architectural windows with slim slate frames
 * - 2F front balcony with glass railing, brass/white telescope & climbable trellis
 * - Modern horizontal-slat fence + neatly trimmed hedge perimeter
 * - Gate pillar with live intercom screen, aluminum mailbox, smart-lock LED
 * - Two parked bicycles on the front apron
 * - Garden side door & garage-side utility bin
 */
export class SmartHouseExteriorSystem {
  public readonly group = new THREE.Group();
  public readonly localColliders: ColliderBox[] = [];

  private readonly textures: SmartHouseTextureBundle;
  private readonly frontDoorLedMat: THREE.MeshBasicMaterial;
  private readonly intercomGlowMat: THREE.MeshBasicMaterial;
  private readonly skylightMat: THREE.MeshStandardMaterial;
  private readonly dynamicObjects = new Set<THREE.Object3D>();
  private gatePivot: THREE.Group | null = null;
  private gateOpen = true;
  private gateAngle = -1.35;
  private collidersDirty = false;
  private frontUnlocked = false;
  private currentQuality: QualityPreset;

  // Plot center is (0,0,0) in local group space -> world (-20.6, 0, 20.8)
  private readonly compW = LANDMARKS.dekisugi.compoundW; // 14.6
  private readonly compD = LANDMARKS.dekisugi.compoundD; // 12.4
  private readonly houseW = 10.8;
  private readonly houseD = 8.6;
  private readonly houseZ = 0.8; // shifted slightly south so front yard apron is spacious on -Z

  constructor(mats: MaterialLibrary, quality: QualityPreset = 'high') {
    this.group.name = 'SmartHouseExterior';
    this.currentQuality = quality;
    this.textures = createSmartHouseTextures();

    this.frontDoorLedMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
    this.intercomGlowMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
    this.skylightMat = new THREE.MeshStandardMaterial({
      color: 0xaedcff,
      emissive: 0x264b75,
      emissiveIntensity: 0.25,
      roughness: 0.14,
      metalness: 0.12,
    });

    this.buildYardAndCompound(mats);
    this.buildModernHouseVolume(mats);
    this.buildBalconyTelescopeAndTrellis();
    this.buildParkedBicyclesAndSideProps(mats);

    batchStaticSubtree(this.group, {
      excludeRoots: Array.from(this.dynamicObjects),
    });
    applyAnimeCelShadingToSubtree(this.group);
    this.setQuality(this.currentQuality);
  }

  private addCollider(minX: number, minY: number, minZ: number, maxX: number, maxY: number, maxZ: number): void {
    this.localColliders.push({ minX, minY, minZ, maxX, maxY, maxZ });
  }

  private addBox(
    parent: THREE.Object3D,
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    mat: THREE.Material,
    castShadow = true,
    receiveShadow = true
  ): THREE.Mesh {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    m.castShadow = castShadow;
    m.receiveShadow = receiveShadow;
    parent.add(m);
    return m;
  }

  private buildYardAndCompound(mats: MaterialLibrary): void {
    const hw = this.compW * 0.5; // 7.3
    const hd = this.compD * 0.5; // 6.2
    const gateX = 1.8; // North gate at local (1.8, -6.2) -> world (-18.8, 14.6)
    const gateHalfW = 1.25;

    const grassMat = new THREE.MeshStandardMaterial({ color: 0x6ea858, roughness: 0.92 });
    const paverMat = new THREE.MeshStandardMaterial({ color: 0xd9dde2, roughness: 0.82 });
    const stoneTrimMat = new THREE.MeshStandardMaterial({ color: 0x8f99a6, roughness: 0.78 });
    const hedgeMat = new THREE.MeshStandardMaterial({ color: 0x386e39, roughness: 0.88 });
    const fenceBaseMat = new THREE.MeshStandardMaterial({ color: 0xdfe4ea, roughness: 0.75 });
    const fenceSlatMat = new THREE.MeshStandardMaterial({ color: 0x3b4859, roughness: 0.48, metalness: 0.3 });
    const aluminumMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.32, metalness: 0.65 });

    // Lawn pad & clean architectural concrete front apron + walkway to genkan
    this.addBox(this.group, this.compW, 0.08, this.compD, 0, 0.04, 0, grassMat, false, true);
    // Front concrete walkway from North gate (1.8, -6.2) to front door (1.8, -3.5)
    this.addBox(this.group, 2.4, 0.09, 3.0, gateX, 0.055, -4.75, paverMat, false, true);
    // Bike parking concrete pad on NW front yard
    this.addBox(this.group, 4.4, 0.09, 2.2, -3.4, 0.055, -4.6, paverMat, false, true);
    // Stepping stones along West garden side path
    for (let z = -3.0; z <= 4.6; z += 1.15) {
      this.addBox(this.group, 0.9, 0.09, 0.65, -6.2, 0.055, z, stoneTrimMat, false, true);
    }

    const wallGroup = new THREE.Group();
    wallGroup.userData.subLayer = 'walls';
    this.group.add(wallGroup);

    // North perimeter: modern concrete low wall + horizontal dark steel fence + trimmed hedge inside
    const northLeftStart = -hw;
    const northLeftEnd = gateX - gateHalfW; // 0.55
    const northLeftLen = northLeftEnd - northLeftStart;
    const northLeftCx = (northLeftStart + northLeftEnd) * 0.5;
    this.addBox(wallGroup, northLeftLen, 0.45, 0.22, northLeftCx, 0.225, -hd, fenceBaseMat);
    for (let i = 0; i < 4; i++) {
      this.addBox(wallGroup, northLeftLen - 0.1, 0.1, 0.06, northLeftCx, 0.58 + i * 0.15, -hd, fenceSlatMat);
    }
    // Neatly clipped hedge tucked behind the left front fence
    this.addBox(wallGroup, northLeftLen - 0.5, 0.92, 0.42, northLeftCx, 0.48, -hd + 0.36, hedgeMat);
    this.addCollider(northLeftStart, 0, -hd - 0.15, northLeftEnd, 1.3, -hd + 0.55);

    const northRightStart = gateX + gateHalfW; // 3.05
    const northRightEnd = hw; // 7.3
    const northRightLen = northRightEnd - northRightStart;
    const northRightCx = (northRightStart + northRightEnd) * 0.5;
    this.addBox(wallGroup, northRightLen, 0.45, 0.22, northRightCx, 0.225, -hd, fenceBaseMat);
    for (let i = 0; i < 4; i++) {
      this.addBox(wallGroup, northRightLen - 0.1, 0.1, 0.06, northRightCx, 0.58 + i * 0.15, -hd, fenceSlatMat);
    }
    this.addBox(wallGroup, northRightLen - 0.4, 0.92, 0.42, northRightCx, 0.48, -hd + 0.36, hedgeMat);
    this.addCollider(northRightStart, 0, -hd - 0.15, northRightEnd, 1.3, -hd + 0.55);

    // East, West, South perimeter fences + hedges
    // East wall (+X)
    this.addBox(wallGroup, 0.22, 0.48, this.compD, hw, 0.24, 0, fenceBaseMat);
    for (let i = 0; i < 4; i++) {
      this.addBox(wallGroup, 0.06, 0.1, this.compD - 0.2, hw, 0.62 + i * 0.15, 0, fenceSlatMat);
    }
    this.addBox(wallGroup, 0.42, 1.05, this.compD - 0.6, hw - 0.36, 0.54, 0, hedgeMat);
    this.addCollider(hw - 0.55, 0, -hd, hw + 0.15, 1.4, hd);

    // West wall (-X)
    this.addBox(wallGroup, 0.22, 0.48, this.compD, -hw, 0.24, 0, fenceBaseMat);
    for (let i = 0; i < 4; i++) {
      this.addBox(wallGroup, 0.06, 0.1, this.compD - 0.2, -hw, 0.62 + i * 0.15, 0, fenceSlatMat);
    }
    this.addBox(wallGroup, 0.42, 1.05, this.compD - 0.6, -hw + 0.36, 0.54, 0, hedgeMat);
    this.addCollider(-hw - 0.15, 0, -hd, -hw + 0.55, 1.4, hd);

    // South wall (+Z)
    this.addBox(wallGroup, this.compW, 0.48, 0.22, 0, 0.24, hd, fenceBaseMat);
    for (let i = 0; i < 4; i++) {
      this.addBox(wallGroup, this.compW - 0.2, 0.1, 0.06, 0, 0.62 + i * 0.15, hd, fenceSlatMat);
    }
    this.addBox(wallGroup, this.compW - 0.6, 1.08, 0.42, 0, 0.56, hd - 0.36, hedgeMat);
    this.addCollider(-hw, 0, hd - 0.55, hw, 1.4, hd + 0.15);

    // Gate pillars with Intercom screen & Mailbox (Task 9A!)
    const pillarMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.45 });
    // Left Gate Pillar (holds Intercom & Mailbox facing street -Z)
    this.addBox(wallGroup, 0.48, 1.55, 0.38, gateX - gateHalfW - 0.14, 0.775, -hd, pillarMat);
    // Right Gate Pillar
    this.addBox(wallGroup, 0.38, 1.45, 0.34, gateX + gateHalfW + 0.12, 0.725, -hd, pillarMat);

    // Intercom unit on Left Gate Pillar (facing North -Z)
    const intercomX = gateX - gateHalfW - 0.14;
    this.addBox(wallGroup, 0.24, 0.34, 0.06, intercomX, 1.24, -hd - 0.21, aluminumMat, false, false);
    const screenMat = this.textures.intercomScreen
      ? new THREE.MeshStandardMaterial({
          map: this.textures.intercomScreen,
          emissive: 0x1e40af,
          emissiveIntensity: 0.35,
          roughness: 0.2,
        })
      : this.intercomGlowMat;
    const screenMesh = this.addBox(wallGroup, 0.18, 0.14, 0.02, intercomX, 1.3, -hd - 0.245, screenMat, false, false);
    this.dynamicObjects.add(screenMesh);
    const ledDot = this.addBox(wallGroup, 0.04, 0.04, 0.02, intercomX + 0.06, 1.15, -hd - 0.245, this.intercomGlowMat, false, false);
    this.dynamicObjects.add(ledDot);

    // Brushed aluminum Mailbox inset below the intercom
    this.addBox(wallGroup, 0.36, 0.24, 0.22, intercomX, 0.84, -hd - 0.2, aluminumMat);
    this.addBox(wallGroup, 0.28, 0.04, 0.03, intercomX, 0.9, -hd - 0.31, fenceSlatMat, false, false);
    // Clean nameplate
    this.addBox(wallGroup, 0.28, 0.1, 0.03, gateX + gateHalfW + 0.12, 1.22, -hd - 0.18, aluminumMat, false, false);

    // Interactive swinging modern slat gate hinged on the left pillar (wide open by default, 2.5m clear walkway!)
    const gatePivot = new THREE.Group();
    gatePivot.position.set(gateX - gateHalfW + 0.08, 0, -hd + 0.04);
    gatePivot.rotation.y = this.gateAngle;
    const leafW = gateHalfW * 1.92;
    this.addBox(gatePivot, leafW, 0.07, 0.06, leafW * 0.5, 0.22, 0, fenceSlatMat);
    this.addBox(gatePivot, leafW, 0.07, 0.06, leafW * 0.5, 1.18, 0, fenceSlatMat);
    this.addBox(gatePivot, 0.06, 1.02, 0.06, 0.04, 0.7, 0, fenceSlatMat);
    this.addBox(gatePivot, 0.06, 1.02, 0.06, leafW - 0.04, 0.7, 0, fenceSlatMat);
    for (let s = 0; s < 4; s++) {
      this.addBox(gatePivot, leafW - 0.12, 0.09, 0.04, leafW * 0.5, 0.4 + s * 0.2, 0, fenceSlatMat);
    }
    this.addBox(gatePivot, 0.05, 0.22, 0.09, leafW - 0.14, 0.85, 0, aluminumMat, false, false);
    this.group.add(gatePivot);
    this.dynamicObjects.add(gatePivot);
    this.gatePivot = gatePivot;

    // Unused ref to avoid lint complaints if mats isn't needed elsewhere
    void mats;
  }

  private buildModernHouseVolume(mats: MaterialLibrary): void {
    const whiteWallMat = new THREE.MeshStandardMaterial({
      color: 0xf7f9fc,
      map: this.textures.whitePlaster ?? undefined,
      roughness: 0.74,
    });
    const accentSlateMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.55 });
    const navyRoofMat = new THREE.MeshStandardMaterial({
      color: 0x1f355c,
      map: this.textures.navyRoof ?? undefined,
      roughness: 0.52,
      metalness: 0.15,
    });
    const foundationMat = new THREE.MeshStandardMaterial({ color: 0x9aa4b2, roughness: 0.85 });
    const glassMat = mats.windowGlass('#8ec5e8');
    const frameMat = new THREE.MeshStandardMaterial({ color: 0x263244, roughness: 0.35, metalness: 0.55 });
    const doorWoodMat = new THREE.MeshStandardMaterial({ color: 0x2c3b4f, roughness: 0.42, metalness: 0.25 });
    const handleMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.25, metalness: 0.8 });

    const hz = this.houseZ; // +0.8
    const w = this.houseW; // 10.8 (-5.4..+5.4)
    const d = this.houseD; // 8.6 (-3.5..+5.1)

    // Concrete foundation plinth
    this.addBox(this.group, w + 0.2, 0.32, d + 0.2, 0, 0.16, hz, foundationMat);

    // 1F crisp white main body (y = 0.32..3.32)
    this.addBox(this.group, w, 3.0, d, 0, 1.82, hz, whiteWallMat);
    // 2F crisp white main body (y = 3.32..6.22), slightly cantilevered on East for architectural interest
    this.addBox(this.group, w, 2.9, d - 0.3, 0, 4.77, hz + 0.15, whiteWallMat);
    // Subtle dark-slate horizontal architectural belt between 1F and 2F
    this.addBox(this.group, w + 0.14, 0.16, d + 0.1, 0, 3.34, hz, accentSlateMat);

    // Modern dark navy-blue pitched roof (two-tier sleek shed/gable roof) + skylight
    // Main roof deck base
    this.addBox(this.group, w + 0.65, 0.28, d + 0.65, 0, 6.32, hz, navyRoofMat);
    // Sloped dark-blue roof upper prism (angled cleanly toward North street)
    const roofSlopeGeo = new THREE.BoxGeometry(w + 0.5, 0.24, d * 0.58);
    const northSlope = new THREE.Mesh(roofSlopeGeo, navyRoofMat);
    northSlope.position.set(0, 6.96, hz - d * 0.24);
    northSlope.rotation.x = -0.26;
    northSlope.castShadow = true;
    northSlope.receiveShadow = true;
    this.group.add(northSlope);

    const southSlope = new THREE.Mesh(roofSlopeGeo, navyRoofMat);
    southSlope.position.set(0, 6.96, hz + d * 0.24);
    southSlope.rotation.x = 0.26;
    southSlope.castShadow = true;
    southSlope.receiveShadow = true;
    this.group.add(southSlope);

    // Gable end triangles (clean white architectural infill)
    const gableShape = new THREE.Shape();
    gableShape.moveTo(-d * 0.5, 0);
    gableShape.lineTo(d * 0.5, 0);
    gableShape.lineTo(0, 1.22);
    gableShape.closePath();
    const gableGeo = new THREE.ExtrudeGeometry(gableShape, { depth: 0.16, bevelEnabled: false });
    gableGeo.rotateY(Math.PI / 2);
    for (const gx of [-w * 0.5, w * 0.5 - 0.16]) {
      const gm = new THREE.Mesh(gableGeo, whiteWallMat);
      gm.position.set(gx, 6.26, hz);
      gm.castShadow = true;
      this.group.add(gm);
    }

    // Prominent modern Glass Skylight on the North roof slope!
    const skylightGroup = new THREE.Group();
    skylightGroup.position.set(1.2, 7.12, hz - 1.65);
    skylightGroup.rotation.x = -0.26;
    this.addBox(skylightGroup, 2.7, 0.18, 1.75, 0, 0, 0, frameMat);
    const skyGlass = this.addBox(skylightGroup, 2.48, 0.14, 1.54, 0, 0.05, 0, this.skylightMat, false, false);
    this.dynamicObjects.add(skyGlass);
    // Mullions across skylight
    this.addBox(skylightGroup, 0.06, 0.16, 1.56, -0.62, 0.06, 0, frameMat, false, false);
    this.addBox(skylightGroup, 0.06, 0.16, 1.56, 0.62, 0.06, 0, frameMat, false, false);
    this.group.add(skylightGroup);

    // Front Genkan Smart-Lock Door + Cantilevered Modern Porch Canopy (facing -Z at x = 1.8)
    const frontZ = hz - d * 0.5; // -3.5
    this.addBox(this.group, 2.4, 0.16, 1.15, 1.8, 2.72, frontZ - 0.55, accentSlateMat);
    this.addBox(this.group, 1.55, 2.28, 0.12, 1.8, 1.46, frontZ - 0.04, frameMat);
    this.addBox(this.group, 1.18, 2.16, 0.1, 1.8, 1.44, frontZ - 0.08, doorWoodMat);
    // Vertical frosted glass sidelight strip on smart door
    this.addBox(this.group, 0.18, 1.78, 0.11, 1.44, 1.48, frontZ - 0.085, glassMat, false, false);
    // Smart keypad handle + status LED on front door
    this.addBox(this.group, 0.08, 0.44, 0.06, 2.22, 1.24, frontZ - 0.15, handleMat, false, false);
    const doorLed = this.addBox(this.group, 0.05, 0.05, 0.03, 2.22, 1.52, frontZ - 0.15, this.frontDoorLedMat, false, false);
    this.dynamicObjects.add(doorLed);
    // Genkan wall intercom next to door
    this.addBox(this.group, 0.22, 0.28, 0.06, 2.74, 1.42, frontZ - 0.05, frameMat, false, false);
    this.addBox(this.group, 0.16, 0.12, 0.02, 2.74, 1.46, frontZ - 0.085, this.intercomGlowMat, false, false);
    // Porch step
    this.addBox(this.group, 2.2, 0.18, 0.72, 1.8, 0.15, frontZ - 0.36, foundationMat);

    // Large clean architectural windows (North, East, West, South facades)
    const addCleanWindow = (
      x: number,
      y: number,
      z: number,
      winW: number,
      winH: number,
      rotY: number,
      mullions = 1
    ) => {
      const wg = new THREE.Group();
      wg.position.set(x, y, z);
      wg.rotation.y = rotY;
      this.addBox(wg, winW + 0.14, winH + 0.14, 0.1, 0, 0, 0, frameMat, false, false);
      this.addBox(wg, winW, winH, 0.06, 0, 0, 0.03, glassMat, false, false);
      for (let i = 1; i <= mullions; i++) {
        const mx = -winW * 0.5 + (winW / (mullions + 1)) * i;
        this.addBox(wg, 0.05, winH, 0.09, mx, 0, 0.03, frameMat, false, false);
      }
      this.group.add(wg);
    };

    // North facade (-Z) large clean windows
    addCleanWindow(-2.6, 1.72, frontZ - 0.03, 3.2, 1.75, Math.PI, 2); // Living picture window
    addCleanWindow(4.05, 1.72, frontZ - 0.03, 1.65, 1.6, Math.PI, 1); // Study front window
    addCleanWindow(-2.2, 4.75, frontZ + 0.12, 3.4, 2.0, Math.PI, 2); // 2F Library balcony slider
    addCleanWindow(2.9, 4.75, frontZ + 0.12, 2.4, 1.65, Math.PI, 1); // 2F Dekisugi's room window

    // East facade (+X)
    const eastX = w * 0.5;
    addCleanWindow(eastX + 0.03, 1.75, hz - 1.8, 2.0, 1.5, Math.PI / 2, 1); // Study side
    addCleanWindow(eastX + 0.03, 1.75, hz + 2.2, 1.8, 1.25, Math.PI / 2, 1); // Home Lab high window
    addCleanWindow(eastX + 0.03, 4.75, hz - 1.6, 1.9, 1.45, Math.PI / 2, 1); // Dekisugi east
    addCleanWindow(eastX + 0.03, 4.75, hz + 2.0, 2.0, 1.45, Math.PI / 2, 1); // Parents east

    // West facade (-X)
    const westX = -w * 0.5;
    addCleanWindow(westX - 0.03, 1.75, hz - 1.7, 2.2, 1.55, -Math.PI / 2, 1); // Living west
    addCleanWindow(westX - 0.03, 1.75, hz + 2.1, 1.7, 1.2, -Math.PI / 2, 1); // Kitchen west
    addCleanWindow(westX - 0.03, 4.75, hz - 1.5, 2.2, 1.55, -Math.PI / 2, 1); // Library west

    // South facade (+Z) + Garden Side Door
    const backZ = hz + d * 0.5; // +5.1
    addCleanWindow(2.6, 1.75, backZ + 0.03, 2.2, 1.35, 0, 1);
    addCleanWindow(2.4, 4.75, backZ - 0.12, 2.6, 1.5, 0, 1);
    // Garden Side Door on SW back wall
    this.addBox(this.group, 1.15, 2.12, 0.12, -3.1, 1.38, backZ + 0.04, frameMat);
    this.addBox(this.group, 0.96, 2.0, 0.1, -3.1, 1.36, backZ + 0.07, doorWoodMat);
    this.addBox(this.group, 0.56, 0.9, 0.11, -3.1, 1.62, backZ + 0.08, glassMat, false, false);

    // Solid building collider (keeps player cleanly outside exterior shell)
    this.addCollider(-w * 0.5 - 0.12, 0, frontZ - 0.12, w * 0.5 + 0.12, 7.5, backZ + 0.12);
  }

  private buildBalconyTelescopeAndTrellis(): void {
    const frontZ = this.houseZ - this.houseD * 0.5; // -3.5
    const deckMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.72 });
    const railMat = new THREE.MeshStandardMaterial({ color: 0x2c3b4f, roughness: 0.35, metalness: 0.65 });
    const glassRailMat = new THREE.MeshStandardMaterial({
      color: 0xbfe3f8,
      transparent: true,
      opacity: 0.48,
      roughness: 0.12,
      metalness: 0.1,
    });
    const telescopeTubeMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.25, metalness: 0.4 });
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xd4a938, roughness: 0.3, metalness: 0.75 });
    const trellisMat = new THREE.MeshStandardMaterial({ color: 0x3b4d63, roughness: 0.5, metalness: 0.35 });

    // 2F Cantilevered Modern Balcony across North-West & Center (-4.9 .. +0.6, z = -4.9 .. -3.5)
    const balW = 5.5;
    const balD = 1.45;
    const balX = -2.15;
    const balY = 3.42;
    const balZ = frontZ - balD * 0.5; // -4.225

    this.addBox(this.group, balW, 0.2, balD, balX, balY, balZ, deckMat);
    // Glass & steel balustrade
    const railH = 1.05;
    const railY = balY + 0.1 + railH * 0.5;
    this.addBox(this.group, balW, railH - 0.1, 0.05, balX, railY, frontZ - balD + 0.04, glassRailMat, false, false);
    this.addBox(this.group, balW + 0.06, 0.06, 0.08, balX, balY + railH + 0.1, frontZ - balD + 0.04, railMat);
    // Side glass rails
    this.addBox(this.group, 0.05, railH - 0.1, balD, balX - balW * 0.5 + 0.04, railY, balZ, glassRailMat, false, false);
    this.addBox(this.group, 0.08, 0.06, balD, balX - balW * 0.5 + 0.04, balY + railH + 0.1, balZ, railMat);
    this.addBox(this.group, 0.05, railH - 0.1, balD, balX + balW * 0.5 - 0.04, railY, balZ, glassRailMat, false, false);
    this.addBox(this.group, 0.08, 0.06, balD, balX + balW * 0.5 - 0.04, balY + railH + 0.1, balZ, railMat);
    // Vertical balcony posts
    for (let px = balX - balW * 0.5 + 0.04; px <= balX + balW * 0.5 - 0.02; px += 1.35) {
      this.addBox(this.group, 0.06, railH, 0.06, px, railY, frontZ - balD + 0.04, railMat);
    }

    // Mounted Telescope silhouette on Balcony!
    const teleGroup = new THREE.Group();
    teleGroup.position.set(-2.9, balY + 0.1, balZ - 0.08);
    // Tripod legs
    for (let i = 0; i < 3; i++) {
      const ang = (i * Math.PI * 2) / 3 + 0.4;
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.02, 1.08, 6), railMat);
      leg.position.set(Math.cos(ang) * 0.22, 0.5, Math.sin(ang) * 0.22);
      leg.rotation.z = -Math.cos(ang) * 0.28;
      leg.rotation.x = Math.sin(ang) * 0.28;
      teleGroup.add(leg);
    }
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.06, 0.92, 10), telescopeTubeMat);
    tube.position.set(0, 1.12, -0.05);
    tube.rotation.x = Math.PI * 0.3;
    tube.rotation.z = 0.25;
    teleGroup.add(tube);
    const lensRing = new THREE.Mesh(new THREE.CylinderGeometry(0.092, 0.092, 0.1, 10), brassMat);
    lensRing.position.set(-0.08, 1.35, -0.35);
    lensRing.rotation.x = Math.PI * 0.3;
    lensRing.rotation.z = 0.25;
    teleGroup.add(lensRing);
    this.group.add(teleGroup);

    // Climbable Balcony Trellis on the West-North corner (Balcony -> Front-West lawn)
    const tx = -4.92;
    const tz = frontZ - 0.85;
    this.addBox(this.group, 0.07, 3.5, 0.07, tx, 1.85, tz - 0.28, trellisMat);
    this.addBox(this.group, 0.07, 3.5, 0.07, tx, 1.85, tz + 0.28, trellisMat);
    for (let ry = 0.45; ry <= 3.35; ry += 0.36) {
      this.addBox(this.group, 0.05, 0.05, 0.62, tx, ry, tz, trellisMat, false, false);
    }
  }

  private buildParkedBicyclesAndSideProps(mats: MaterialLibrary): void {
    // Two neatly parked bicycles on the front concrete apron (Task 9A!)
    const bikeBatch = new GeometryBatcher();
    addBicycle(bikeBatch, mats, -4.3, -4.65, Math.PI * 0.08, '#2b6cb0');
    addBicycle(bikeBatch, mats, -2.85, -4.55, -Math.PI * 0.06, '#edf2f7');
    this.group.add(bikeBatch.build(mats, true, true));

    // Modern stainless bike stand bar
    const standMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.3, metalness: 0.7 });
    this.addBox(this.group, 2.6, 0.06, 0.06, -3.55, 0.35, -5.25, standMat, false, false);
    this.addBox(this.group, 0.06, 0.36, 0.06, -4.8, 0.18, -5.25, standMat, false, false);
    this.addBox(this.group, 0.06, 0.36, 0.06, -2.3, 0.18, -5.25, standMat, false, false);

    // Garage-side weatherproof utility bin on West side path
    const binMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.6 });
    const binLidMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45 });
    this.addBox(this.group, 0.72, 0.78, 0.56, -5.95, 0.43, 2.8, binMat);
    this.addBox(this.group, 0.78, 0.09, 0.62, -5.95, 0.86, 2.8, binLidMat);
  }

  public setFrontDoorUnlocked(unlocked: boolean): void {
    this.frontUnlocked = unlocked;
    this.frontDoorLedMat.color.setHex(unlocked ? 0x22c55e : 0xef4444);
  }

  public isFrontDoorUnlocked(): boolean {
    return this.frontUnlocked;
  }

  public toggleGate(): boolean {
    this.gateOpen = !this.gateOpen;
    return this.gateOpen;
  }

  public isGateOpen(): boolean {
    return this.gateOpen;
  }

  public getGatePillarWorldPos(): THREE.Vector3 {
    this.group.updateMatrixWorld(true);
    return this.group.localToWorld(new THREE.Vector3(0.45, 1.15, -this.compD * 0.5));
  }

  public getFrontDoorWorldPos(): THREE.Vector3 {
    this.group.updateMatrixWorld(true);
    const local = new THREE.Vector3(1.8, 1.15, -4.15);
    return this.group.localToWorld(local);
  }

  public getGateEntryWorldPos(): THREE.Vector3 {
    this.group.updateMatrixWorld(true);
    const local = new THREE.Vector3(1.8, 0, -6.7);
    return this.group.localToWorld(local);
  }

  public getGardenSideDoorWorldPos(): THREE.Vector3 {
    this.group.updateMatrixWorld(true);
    const local = new THREE.Vector3(-3.1, 1.15, 5.55);
    return this.group.localToWorld(local);
  }

  public getTrellisLandingWorldPos(): THREE.Vector3 {
    this.group.updateMatrixWorld(true);
    const local = new THREE.Vector3(-5.7, 0, -4.4);
    return this.group.localToWorld(local);
  }

  /** Ideal hero camera framing for the Dev "Compare with REF (H5)" overlay button. */
  public getCompareRefCameraPose(): { pos: THREE.Vector3; target: THREE.Vector3 } {
    const pos = this.group.localToWorld(new THREE.Vector3(4.2, 3.2, -13.6));
    const target = this.group.localToWorld(new THREE.Vector3(-0.4, 2.8, 0.5));
    return { pos, target };
  }

  public consumeCollidersDirty(): boolean {
    const dirty = this.collidersDirty;
    this.collidersDirty = false;
    return dirty;
  }

  public setQuality(quality: QualityPreset): void {
    this.currentQuality = quality;
    const allowShadows = quality !== 'low';
    this.group.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.castShadow = allowShadows && obj.castShadow;
        obj.receiveShadow = allowShadows;
      }
    });
  }

  public update(dt: number, elapsed: number): void {
    // Gentle modern intercom screen pulse
    const pulse = 0.72 + Math.sin(elapsed * 2.4) * 0.28;
    this.skylightMat.emissiveIntensity = 0.2 + pulse * 0.12;
    if (this.gatePivot) {
      const targetAngle = this.gateOpen ? -1.35 : 0;
      this.gateAngle += (targetAngle - this.gateAngle) * Math.min(1, dt * 6.0);
      this.gatePivot.rotation.y = this.gateAngle;
    }
  }

  public dispose(): void {
    this.textures.dispose();
    this.frontDoorLedMat.dispose();
    this.intercomGlowMat.dispose();
    this.skylightMat.dispose();
  }
}
