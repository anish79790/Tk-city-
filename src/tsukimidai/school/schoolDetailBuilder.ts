import * as THREE from 'three';
import { TimeOfDayPhase } from '../../config/gameConfig';
import { createBotanicalLeafClusterGeometry } from '../builders/geometryUtils';

/**
 * Shared Ultra-HD Material Palette for High-Detail School Furniture, PCs, Chemistry Glassware,
 * Corridor Amenities, Rooftop Terrace Props, and 3D Outside Campus Panorama.
 */
export interface SchoolDetailMaterials {
  woodOak: THREE.Material;
  woodDark: THREE.Material;
  chrome: THREE.Material;
  steelLight: THREE.Material;
  darkIron: THREE.Material;
  brass: THREE.Material;
  white: THREE.Material;
  orangeStool: THREE.Material;
  blueChair: THREE.Material;
  greenChair: THREE.Material;
  monitorScreen: THREE.Material;
  glassClear: THREE.Material;
  borosilicateGlass: THREE.Material;
  rubberBlack: THREE.Material;
  ceramicSink: THREE.Material;
  redSafety: THREE.Material;
}

export function createBorosilicateGlassMat(): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({
    color: '#e8f7ff',
    roughness: 0.04,
    metalness: 0.04,
    clearcoat: 1.0,
    clearcoatRoughness: 0.02,
    reflectivity: 0.98,
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
    envMapIntensity: 1.8,
    side: THREE.DoubleSide,
  });
}

// =============================================================================
// 1. ULTRA-DETAILED CHAIRS & STOOLS (Swivel PC Chair, Library Chair, Lab Stool, Art Stool)
//    All bottom-center pivoted (local minY === 0), facing +Z!
// =============================================================================

/**
 * 16-part Ergonomic Office / Computer Lab / Staff Swivel Chair:
 * 5-star rolling base + 5 caster wheels + chrome gas-lift piston + sculpted seat cushion
 * + curved lumbar backrest + brushed steel back spine + twin sculpted armrests!
 */
export function buildDetailedOfficeSwivelChair(
  mats: SchoolDetailMaterials,
  fabricMat: THREE.Material
): THREE.Group {
  const g = new THREE.Group();
  g.name = 'school_detailed_swivel_chair';

  // 5-star caster spider base + 5 rolling wheels
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.048, 0.06, 10), mats.darkIron);
  hub.position.y = 0.09;
  g.add(hub);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.026, 0.25), mats.darkIron);
    arm.position.set(Math.sin(a) * 0.125, 0.075, Math.cos(a) * 0.125);
    arm.rotation.y = a;
    arm.rotation.x = 0.12;
    g.add(arm);

    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.028, 10), mats.rubberBlack);
    wheel.rotation.z = Math.PI * 0.5;
    wheel.position.set(Math.sin(a) * 0.235, 0.026, Math.cos(a) * 0.235);
    g.add(wheel);
  }

  // Pneumatic chrome gas-lift cylinder + under-seat tilt mechanism + lever
  const pistonOuter = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.032, 0.22, 10), mats.darkIron);
  pistonOuter.position.y = 0.2;
  const pistonChrome = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.14, 10), mats.chrome);
  pistonChrome.position.y = 0.34;
  const tiltBox = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.048, 0.18), mats.darkIron);
  tiltBox.position.y = 0.41;
  const lever = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.15, 6), mats.chrome);
  lever.rotation.z = Math.PI * 0.45;
  lever.position.set(0.12, 0.39, 0.02);
  g.add(pistonOuter, pistonChrome, tiltBox, lever);

  // Sculpted padded seat pan + contoured foam cushion
  const seatPan = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.024, 0.44), mats.darkIron);
  seatPan.position.set(0, 0.435, 0.01);
  const seatCushion = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.058, 0.43), fabricMat);
  seatCushion.position.set(0, 0.472, 0.02);
  const frontLip = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.44, 8), fabricMat);
  frontLip.rotation.z = Math.PI * 0.5;
  frontLip.position.set(0, 0.472, 0.235);
  g.add(seatPan, seatCushion, frontLip);

  // Curved steel backrest spine + sculpted lumbar cushion + top frame
  const spineLower = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.032, 0.24), mats.darkIron);
  spineLower.position.set(0, 0.42, -0.13);
  const spineVert = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.36, 0.032), mats.darkIron);
  spineVert.position.set(0, 0.6, -0.245);
  spineVert.rotation.x = -0.1;
  const backShell = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.38, 0.028), mats.darkIron);
  backShell.position.set(0, 0.72, -0.232);
  backShell.rotation.x = -0.1;
  const backCushion = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.36, 0.044), fabricMat);
  backCushion.position.set(0, 0.72, -0.205);
  backCushion.rotation.x = -0.1;
  g.add(spineLower, spineVert, backShell, backCushion);

  // Twin curved T-armrests with padded caps
  for (const sx of [-0.235, 0.235]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.19, 0.034), mats.darkIron);
    post.position.set(sx, 0.535, 0.0);
    const pad = new THREE.Mesh(new THREE.BoxGeometry(0.054, 0.026, 0.25), mats.rubberBlack);
    pad.position.set(sx, 0.635, 0.02);
    g.add(post, pad);
  }

  return g;
}

/**
 * 13-part Detailed Wooden & Cushioned Library Reading Chair (4 tapered legs, stretchers,
 * beveled oak seat frame, upholstered green cushion, twin back stiles & curved slats!).
 */
export function buildDetailedLibraryChair(
  mats: SchoolDetailMaterials,
  cushionMat: THREE.Material
): THREE.Group {
  const g = new THREE.Group();
  g.name = 'school_detailed_library_chair';

  // 4 tapered oak legs + side & rear stretchers
  for (const sx of [-0.185, 0.185]) {
    const fLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.016, 0.44, 8), mats.woodOak);
    fLeg.position.set(sx, 0.22, 0.18);
    const bLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.017, 0.86, 8), mats.woodOak);
    bLeg.position.set(sx, 0.43, -0.19);
    bLeg.rotation.x = -0.06;
    const stretcher = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.36, 6), mats.woodDark);
    stretcher.rotation.x = Math.PI * 0.5;
    stretcher.position.set(sx, 0.15, -0.005);
    g.add(fLeg, bLeg, stretcher);
  }
  const frontStretcher = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.36, 6), mats.woodDark);
  frontStretcher.rotation.z = Math.PI * 0.5;
  frontStretcher.position.set(0, 0.15, 0.18);
  g.add(frontStretcher);

  // Wooden seat apron + plush upholstered cushion
  const apron = new THREE.Mesh(new THREE.BoxGeometry(0.43, 0.042, 0.43), mats.woodOak);
  apron.position.set(0, 0.435, 0.0);
  const cushion = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.048, 0.39), cushionMat);
  cushion.position.set(0, 0.472, 0.01);
  // Sculpted cushioned backrest panel + top wooden rail
  const backPad = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.25, 0.042), cushionMat);
  backPad.position.set(0, 0.72, -0.195);
  backPad.rotation.x = -0.06;
  const topRail = new THREE.Mesh(new THREE.BoxGeometry(0.41, 0.042, 0.036), mats.woodOak);
  topRail.position.set(0, 0.855, -0.205);
  g.add(apron, cushion, backPad, topRail);

  return g;
}

/**
 * 11-part Detailed Science Lab Stool (4 splayed chrome tubular legs, rubber floor caps,
 * welded circular chrome footrest ring, thick padded orange circular seat!).
 */
export function buildDetailedLabStool(
  mats: SchoolDetailMaterials,
  seatTopMat?: THREE.Material
): THREE.Group {
  const g = new THREE.Group();
  g.name = 'school_detailed_lab_stool';

  // 4 splayed tubular steel legs + black rubber floor ferrules
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI * 0.25;
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.014, 0.54, 8), mats.chrome);
    leg.position.set(Math.cos(a) * 0.145, 0.265, Math.sin(a) * 0.145);
    leg.rotation.z = Math.cos(a) * 0.15;
    leg.rotation.x = -Math.sin(a) * 0.15;
    g.add(leg);

    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.02, 0.025, 8), mats.rubberBlack);
    cap.position.set(Math.cos(a) * 0.185, 0.012, Math.sin(a) * 0.185);
    g.add(cap);
  }

  // Welded circular footrest ring + under-seat flange
  const footRing = new THREE.Mesh(new THREE.TorusGeometry(0.165, 0.012, 8, 20), mats.chrome);
  footRing.rotation.x = Math.PI * 0.5;
  footRing.position.y = 0.175;
  const underFlange = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.11, 0.024, 14), mats.darkIron);
  underFlange.position.y = 0.51;
  // Thick round cushioned orange lab seat with bevel trim
  const seatTrim = new THREE.Mesh(new THREE.CylinderGeometry(0.182, 0.185, 0.028, 18), mats.darkIron);
  seatTrim.position.y = 0.532;
  const seatTop = new THREE.Mesh(
    new THREE.CylinderGeometry(0.178, 0.182, 0.048, 18),
    seatTopMat ?? mats.orangeStool
  );
  seatTop.position.y = 0.562;
  g.add(footRing, underFlange, seatTrim, seatTop);

  return g;
}

/**
 * 9-part Detailed Wooden Artist Stool (4 splayed tapered oak legs, twin cross-stretchers, thick turned wood seat).
 */
export function buildDetailedArtStool(mats: SchoolDetailMaterials): THREE.Group {
  const g = new THREE.Group();
  g.name = 'school_detailed_art_stool';
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI * 0.25;
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.015, 0.45, 8), mats.woodOak);
    leg.position.set(Math.cos(a) * 0.135, 0.22, Math.sin(a) * 0.135);
    leg.rotation.z = Math.cos(a) * 0.14;
    leg.rotation.x = -Math.sin(a) * 0.14;
    g.add(leg);
  }
  const braceA = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.29, 6), mats.woodDark);
  braceA.rotation.z = Math.PI * 0.5;
  braceA.position.y = 0.14;
  const braceB = braceA.clone();
  braceB.rotation.y = Math.PI * 0.5;
  braceB.position.y = 0.165;
  const seat = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.172, 0.042, 16), mats.woodOak);
  seat.position.y = 0.448;
  g.add(braceA, braceB, seat);
  return g;
}

// =============================================================================
// 2. ULTRA-DETAILED PC WORKSTATION (Widescreen Monitor + VESA Stand + Mid-Tower PC
//    with Tempered Glass & Glowing LED Fan + Mechanical Keyboard + Mouse + Pad + Speakers!)
//    Local Y=0 sits directly on the desktop surface (y = floorY + 0.72), facing +Z!
// =============================================================================
export function buildDetailedPCWorkstation(
  mats: SchoolDetailMaterials,
  opts?: { withTower?: boolean; withSpeakers?: boolean }
): THREE.Group {
  const g = new THREE.Group();
  g.name = 'school_detailed_pc_workstation';

  const ledCyanMat = new THREE.MeshStandardMaterial({
    color: '#38bdf8',
    emissive: '#0ea5e9',
    emissiveIntensity: 1.4,
    roughness: 0.2,
  });
  const ledGreenMat = new THREE.MeshStandardMaterial({
    color: '#4ade80',
    emissive: '#22c55e',
    emissiveIntensity: 1.5,
    roughness: 0.2,
  });

  // 1. Brushed Aluminum Monitor Base Foot + Angled VESA Neck + Slim-Bezel 24" IPS Monitor
  const basePlate = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.012, 0.15), mats.steelLight);
  basePlate.position.set(0, 0.006, -0.14);
  const standNeck = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.19, 0.026), mats.steelLight);
  standNeck.position.set(0, 0.105, -0.175);
  standNeck.rotation.x = 0.12;
  const vesaMount = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.095, 0.022), mats.darkIron);
  vesaMount.position.set(0, 0.215, -0.165);
  // Thin monitor housing + lower chin bezel + crisp glowing OS screen + power LED
  const bezel = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.33, 0.024), mats.darkIron);
  bezel.position.set(0, 0.255, -0.145);
  bezel.rotation.x = -0.04;
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.505, 0.288), mats.monitorScreen);
  screen.position.set(0, 0.262, -0.132);
  screen.rotation.x = -0.04;
  const powerLed = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.006, 0.006), ledGreenMat);
  powerLed.position.set(0.22, 0.104, -0.132);
  g.add(basePlate, standNeck, vesaMount, bezel, screen, powerLed);

  // 2. Detailed Sculpted Mechanical Keyboard (angled deck + 3 distinct keycap clusters!)
  const kbBase = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.016, 0.135), mats.darkIron);
  kbBase.position.set(-0.04, 0.01, 0.065);
  kbBase.rotation.x = 0.08;
  const keysMain = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.01, 0.098), mats.steelLight);
  keysMain.position.set(-0.095, 0.02, 0.068);
  keysMain.rotation.x = 0.08;
  const keysArrows = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.01, 0.042), mats.steelLight);
  keysArrows.position.set(0.062, 0.018, 0.092);
  keysArrows.rotation.x = 0.08;
  const keysNum = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.01, 0.096), mats.steelLight);
  keysNum.position.set(0.118, 0.02, 0.068);
  keysNum.rotation.x = 0.08;
  g.add(kbBase, keysMain, keysArrows, keysNum);

  // 3. Stitched Mouse Pad + Sculpted Ergonomic Mouse with Scroll Wheel
  const mousePad = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.005, 0.16), mats.rubberBlack);
  mousePad.position.set(0.24, 0.0025, 0.075);
  const mouseBody = new THREE.Mesh(new THREE.SphereGeometry(0.032, 10, 8), mats.darkIron);
  mouseBody.scale.set(0.95, 0.56, 1.45);
  mouseBody.position.set(0.24, 0.018, 0.075);
  const scrollWheel = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.012, 6), mats.chrome);
  scrollWheel.rotation.z = Math.PI * 0.5;
  scrollWheel.position.set(0.24, 0.033, 0.052);
  g.add(mousePad, mouseBody, scrollWheel);

  // 4. Optional Mid-Tower Desktop PC Case (Tempered Glass Side + Glowing Cyan Cooling Fan + Front USB/Power Strip!)
  if (opts?.withTower !== false) {
    const towerX = -0.38;
    const towerZ = -0.05;
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(0.175, 0.37, 0.36), mats.darkIron);
    chassis.position.set(towerX, 0.19, towerZ);
    const frontBezel = new THREE.Mesh(new THREE.BoxGeometry(0.165, 0.355, 0.018), mats.rubberBlack);
    frontBezel.position.set(towerX, 0.19, towerZ + 0.184);
    const ledStrip = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.28, 0.01), ledCyanMat);
    ledStrip.position.set(towerX + 0.065, 0.195, towerZ + 0.192);
    const glassSide = new THREE.Mesh(new THREE.PlaneGeometry(0.29, 0.3), mats.borosilicateGlass);
    glassSide.rotation.y = Math.PI * 0.5;
    glassSide.position.set(towerX + 0.09, 0.195, towerZ - 0.01);
    const fanRing = new THREE.Mesh(new THREE.TorusGeometry(0.042, 0.007, 6, 14), ledCyanMat);
    fanRing.rotation.y = Math.PI * 0.5;
    fanRing.position.set(towerX + 0.086, 0.24, towerZ + 0.07);
    const footL = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.014, 0.04), mats.rubberBlack);
    footL.position.set(towerX, 0.007, towerZ + 0.12);
    const footR = footL.clone();
    footR.position.z = towerZ - 0.12;
    g.add(chassis, frontBezel, ledStrip, glassSide, fanRing, footL, footR);
  }

  // 5. Optional Compact Stereo Desktop Speakers flanking the monitor
  if (opts?.withSpeakers) {
    for (const sx of [-0.31, 0.31]) {
      const spk = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.135, 0.075), mats.darkIron);
      spk.position.set(sx, 0.068, -0.11);
      const cone = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.018, 0.01, 10), mats.steelLight);
      cone.rotation.x = Math.PI * 0.5;
      cone.position.set(sx, 0.078, -0.07);
      g.add(spk, cone);
    }
  }

  return g;
}

// =============================================================================
// 3. ULTRA-REALISTIC CHEMISTRY / SCIENCE LAB INSTRUMENTS & BOROSILICATE GLASSWARE!
//    Uses LatheGeometry profiles + MeshPhysicalMaterial borosilicate glass + glowing
//    translucent chemical liquids + meniscus + graduation rings + Bunsen flame + Microscope!
// =============================================================================

let cachedErlenmeyerGeo: THREE.LatheGeometry | null = null;
let cachedBeakerGeo: THREE.LatheGeometry | null = null;
let cachedRoundFlaskGeo: THREE.LatheGeometry | null = null;
let cachedTestTubeGeo: THREE.LatheGeometry | null = null;
let cachedReagentBottleGeo: THREE.LatheGeometry | null = null;

function getLabGeometries() {
  if (!cachedErlenmeyerGeo) {
    cachedErlenmeyerGeo = new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.0, 0.0),
        new THREE.Vector2(0.068, 0.0),
        new THREE.Vector2(0.074, 0.014),
        new THREE.Vector2(0.024, 0.155),
        new THREE.Vector2(0.024, 0.215),
        new THREE.Vector2(0.031, 0.228),
      ],
      20
    );
  }
  if (!cachedBeakerGeo) {
    cachedBeakerGeo = new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.0, 0.0),
        new THREE.Vector2(0.056, 0.0),
        new THREE.Vector2(0.06, 0.01),
        new THREE.Vector2(0.06, 0.155),
        new THREE.Vector2(0.067, 0.164),
      ],
      20
    );
  }
  if (!cachedRoundFlaskGeo) {
    const pts: THREE.Vector2[] = [];
    for (let i = 0; i <= 12; i++) {
      const a = -Math.PI * 0.5 + (i / 12) * (Math.PI * 0.86);
      pts.push(new THREE.Vector2(Math.max(0.001, Math.cos(a) * 0.068), 0.068 + Math.sin(a) * 0.068));
    }
    pts.push(new THREE.Vector2(0.022, 0.15));
    pts.push(new THREE.Vector2(0.022, 0.215));
    pts.push(new THREE.Vector2(0.029, 0.225));
    cachedRoundFlaskGeo = new THREE.LatheGeometry(pts, 20);
  }
  if (!cachedTestTubeGeo) {
    const pts: THREE.Vector2[] = [];
    for (let i = 0; i <= 6; i++) {
      const a = -Math.PI * 0.5 + (i / 6) * (Math.PI * 0.5);
      pts.push(new THREE.Vector2(Math.max(0.001, Math.cos(a) * 0.016), 0.016 + Math.sin(a) * 0.016));
    }
    pts.push(new THREE.Vector2(0.016, 0.165));
    pts.push(new THREE.Vector2(0.02, 0.172));
    cachedTestTubeGeo = new THREE.LatheGeometry(pts, 14);
  }
  if (!cachedReagentBottleGeo) {
    cachedReagentBottleGeo = new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.0, 0.0),
        new THREE.Vector2(0.044, 0.0),
        new THREE.Vector2(0.046, 0.125),
        new THREE.Vector2(0.022, 0.155),
        new THREE.Vector2(0.022, 0.185),
        new THREE.Vector2(0.027, 0.194),
      ],
      16
    );
  }
  return {
    erlenmeyer: cachedErlenmeyerGeo,
    beaker: cachedBeakerGeo,
    roundFlask: cachedRoundFlaskGeo,
    testTube: cachedTestTubeGeo,
    reagentBottle: cachedReagentBottleGeo,
  };
}

function makeLiquidMat(hex: string): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({
    color: hex,
    emissive: hex,
    emissiveIntensity: 0.22,
    roughness: 0.08,
    metalness: 0.0,
    clearcoat: 1.0,
    transparent: true,
    opacity: 0.82,
  });
}

export function buildErlenmeyerFlask(
  glassMat: THREE.Material,
  liquidHex: string,
  fillRatio = 0.55,
  scale = 1.0
): THREE.Group {
  const { erlenmeyer } = getLabGeometries();
  const g = new THREE.Group();
  g.scale.setScalar(scale);

  // Inner tapered liquid volume + meniscus glow
  const liqH = 0.015 + fillRatio * 0.125;
  const topR = THREE.MathUtils.lerp(0.068, 0.022, fillRatio * 0.86);
  const liqMat = makeLiquidMat(liquidHex);
  const liq = new THREE.Mesh(new THREE.CylinderGeometry(topR, 0.066, liqH, 16), liqMat);
  liq.position.y = liqH * 0.5 + 0.008;
  g.add(liq);

  // Outer borosilicate glass shell
  const glass = new THREE.Mesh(erlenmeyer, glassMat);
  glass.renderOrder = 3;
  glass.userData.__skipAnimeOutline = true;
  g.add(glass);

  // White volumetric measurement tick rings
  const tickMat = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.72 });
  for (const ty of [0.055, 0.095, 0.13]) {
    const tr = THREE.MathUtils.lerp(0.072, 0.026, (ty - 0.01) / 0.15);
    const tick = new THREE.Mesh(new THREE.TorusGeometry(tr + 0.001, 0.0016, 4, 16, Math.PI * 0.6), tickMat);
    tick.rotation.x = Math.PI * 0.5;
    tick.position.y = ty;
    g.add(tick);
  }
  return g;
}

export function buildGraduatedBeaker(
  glassMat: THREE.Material,
  liquidHex: string,
  fillRatio = 0.62,
  withStirRod = false
): THREE.Group {
  const { beaker } = getLabGeometries();
  const g = new THREE.Group();
  const liqH = 0.015 + fillRatio * 0.125;
  const liq = new THREE.Mesh(new THREE.CylinderGeometry(0.054, 0.054, liqH, 16), makeLiquidMat(liquidHex));
  liq.position.y = liqH * 0.5 + 0.008;
  g.add(liq);

  const glass = new THREE.Mesh(beaker, glassMat);
  glass.renderOrder = 3;
  glass.userData.__skipAnimeOutline = true;
  g.add(glass);

  if (withStirRod) {
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.22, 6), glassMat);
    rod.position.set(0.015, 0.115, 0);
    rod.rotation.z = -0.24;
    g.add(rod);
  }
  return g;
}

export function buildTestTubeRack(mats: SchoolDetailMaterials): THREE.Group {
  const { testTube } = getLabGeometries();
  const g = new THREE.Group();
  // Wooden upper & lower rack rails + side supports
  const base = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.018, 0.075), mats.woodOak);
  base.position.y = 0.009;
  const topBar = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.016, 0.07), mats.woodOak);
  topBar.position.y = 0.115;
  const postL = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.12, 0.068), mats.woodDark);
  postL.position.set(-0.148, 0.064, 0);
  const postR = postL.clone();
  postR.position.x = 0.148;
  g.add(base, topBar, postL, postR);

  const tubeColors = ['#2563eb', '#9333ea', '#eab308', '#10b981', '#ec4899', '#f97316'];
  for (let i = 0; i < 6; i++) {
    const tx = -0.11 + i * 0.044;
    const fillH = 0.065 + ((i * 19) % 5) * 0.014;
    const liq = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, fillH, 10), makeLiquidMat(tubeColors[i]));
    liq.position.set(tx, 0.026 + fillH * 0.5, 0);
    const tube = new THREE.Mesh(testTube, mats.borosilicateGlass);
    tube.position.set(tx, 0.016, 0);
    tube.renderOrder = 3;
    tube.userData.__skipAnimeOutline = true;
    g.add(liq, tube);
    // Rubber stopper on alternating tubes
    if (i % 2 === 0) {
      const stopper = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.013, 0.026, 8), mats.rubberBlack);
      stopper.position.set(tx, 0.188, 0);
      g.add(stopper);
    }
  }
  return g;
}

/**
 * Complete Heating & Distillation Apparatus:
 * Cast-iron retort stand + vertical chrome rod + bosshead clamp + Round-Bottom Boiling Flask
 * + Brass Bunsen Burner with glowing dual-cone blue flame + Tripod Wire Gauze + Liebig Glass Condenser
 * + Receiving Erlenmeyer Flask!
 */
export function buildDistillationApparatus(
  mats: SchoolDetailMaterials,
  boilingHex = '#0ea5e9',
  outFlames?: THREE.Mesh[]
): THREE.Group {
  const { roundFlask } = getLabGeometries();
  const g = new THREE.Group();

  // Retort stand heavy cast-iron base + vertical steel rod
  const standBase = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.022, 0.15), mats.darkIron);
  standBase.position.set(-0.18, 0.011, 0);
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.62, 8), mats.chrome);
  rod.position.set(-0.24, 0.32, 0);
  const bosshead = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.032, 0.036), mats.darkIron);
  bosshead.position.set(-0.24, 0.36, 0);
  const clampArm = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.13, 6), mats.chrome);
  clampArm.rotation.z = Math.PI * 0.5;
  clampArm.position.set(-0.17, 0.36, 0);
  const neckCollar = new THREE.Mesh(new THREE.TorusGeometry(0.026, 0.005, 6, 12), mats.chrome);
  neckCollar.rotation.x = Math.PI * 0.5;
  neckCollar.position.set(-0.1, 0.36, 0);
  g.add(standBase, rod, bosshead, clampArm, neckCollar);

  // Brass Bunsen Burner + Air-Collar + Dual-Cone Glowing Blue Flame
  const bBase = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.052, 0.022, 12), mats.darkIron);
  bBase.position.set(-0.1, 0.011, 0);
  const bTube = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.013, 0.125, 10), mats.brass);
  bTube.position.set(-0.1, 0.08, 0);
  const bCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.024, 10), mats.chrome);
  bCollar.position.set(-0.1, 0.045, 0);
  const outerFlame = new THREE.Mesh(
    new THREE.ConeGeometry(0.017, 0.068, 10),
    new THREE.MeshBasicMaterial({ color: '#38bdf8', transparent: true, opacity: 0.72 })
  );
  outerFlame.position.set(-0.1, 0.175, 0);
  outerFlame.userData.__skipAnimeOutline = true;
  const innerFlame = new THREE.Mesh(
    new THREE.ConeGeometry(0.009, 0.042, 8),
    new THREE.MeshBasicMaterial({ color: '#e0f2fe', transparent: true, opacity: 0.92 })
  );
  innerFlame.position.set(-0.1, 0.162, 0);
  innerFlame.userData.__skipAnimeOutline = true;
  g.add(bBase, bTube, bCollar, outerFlame, innerFlame);
  if (outFlames) outFlames.push(outerFlame, innerFlame);

  // Wire Gauze Tripod over Bunsen Burner
  const gauze = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.072, 0.008, 12), mats.steelLight);
  gauze.position.set(-0.1, 0.215, 0);
  g.add(gauze);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const tLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.22, 6), mats.darkIron);
    tLeg.position.set(-0.1 + Math.cos(a) * 0.062, 0.108, Math.sin(a) * 0.062);
    g.add(tLeg);
  }

  // Round-Bottom Boiling Flask with Glowing Boiling Reagent
  const liqSphere = new THREE.Mesh(new THREE.SphereGeometry(0.058, 14, 12), makeLiquidMat(boilingHex));
  liqSphere.scale.set(1, 0.78, 1);
  liqSphere.position.set(-0.1, 0.278, 0);
  const flask = new THREE.Mesh(roundFlask, mats.borosilicateGlass);
  flask.position.set(-0.1, 0.222, 0);
  flask.renderOrder = 3;
  flask.userData.__skipAnimeOutline = true;
  const stopper = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.02, 0.028, 10), mats.rubberBlack);
  stopper.position.set(-0.1, 0.445, 0);
  g.add(liqSphere, flask, stopper);

  // Angled Liebig Glass Condenser Jacket + Inner Glass Vapor Tube + Receiving Flask
  const condenserOuter = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.34, 12), mats.borosilicateGlass);
  condenserOuter.position.set(0.075, 0.34, 0);
  condenserOuter.rotation.z = 1.02;
  condenserOuter.renderOrder = 3;
  condenserOuter.userData.__skipAnimeOutline = true;
  const condenserInner = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.42, 8), mats.chrome);
  condenserInner.position.set(0.075, 0.34, 0);
  condenserInner.rotation.z = 1.02;
  const condenserStand = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.34, 6), mats.chrome);
  condenserStand.position.set(0.08, 0.17, -0.05);
  const condenserFoot = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.016, 0.1), mats.darkIron);
  condenserFoot.position.set(0.08, 0.008, -0.05);
  const receiving = buildErlenmeyerFlask(mats.borosilicateGlass, '#10b981', 0.45, 0.85);
  receiving.position.set(0.24, 0, 0);
  g.add(condenserOuter, condenserInner, condenserStand, condenserFoot, receiving);

  return g;
}

/**
 * 14-part Analytical Compound Optical Microscope (horseshoe base, curved C-arm,
 * mechanical stage with glass slide, triple objective turret, angled ocular tube, focus knobs!).
 */
export function buildOpticalMicroscope(mats: SchoolDetailMaterials): THREE.Group {
  const g = new THREE.Group();
  const base = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.026, 0.19), mats.darkIron);
  base.position.set(0, 0.013, 0);
  const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.028, 0.11, 10), mats.darkIron);
  pillar.position.set(0, 0.07, -0.055);
  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.21, 0.044), mats.white);
  arm.position.set(0, 0.19, -0.068);
  arm.rotation.x = 0.22;
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.068, 0.11), mats.white);
  head.position.set(0, 0.285, -0.015);
  // Mechanical stage + specimen slide + condenser mirror
  const stage = new THREE.Mesh(new THREE.BoxGeometry(0.125, 0.014, 0.125), mats.rubberBlack);
  stage.position.set(0, 0.135, 0.012);
  const slide = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.004, 0.024), mats.borosilicateGlass);
  slide.position.set(0, 0.145, 0.012);
  const mirror = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.008, 12), mats.chrome);
  mirror.rotation.x = 0.45;
  mirror.position.set(0, 0.058, 0.012);
  // Revolving triple objective turret + 3 chrome/brass objective barrels
  const turret = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.038, 0.024, 12), mats.darkIron);
  turret.position.set(0, 0.238, 0.014);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const obj = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.007, 0.045, 8), i === 0 ? mats.brass : mats.chrome);
    obj.position.set(Math.sin(a) * 0.016, 0.205, 0.014 + Math.cos(a) * 0.016);
    g.add(obj);
  }
  // Angled eyepiece drawtube + ocular lens rim
  const eyepiece = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.018, 0.125, 10), mats.darkIron);
  eyepiece.position.set(0, 0.355, 0.025);
  eyepiece.rotation.x = 0.48;
  const ocular = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.017, 0.024, 10), mats.chrome);
  ocular.position.set(0, 0.408, 0.055);
  ocular.rotation.x = 0.48;
  // Twin brass coarse/fine focus knobs on arm flanks
  for (const sx of [-0.032, 0.032]) {
    const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.018, 10), mats.brass);
    knob.rotation.z = Math.PI * 0.5;
    knob.position.set(sx, 0.155, -0.06);
    g.add(knob);
  }

  g.add(base, pillar, arm, head, stage, slide, mirror, turret, eyepiece, ocular);
  return g;
}

/**
 * Amber & Clear Apothecary Reagent Bottles with Ground-Glass Stoppers & Formula Labels!
 */
export function buildReagentBottle(
  glassMat: THREE.Material,
  amber: boolean,
  liquidHex: string
): THREE.Group {
  const { reagentBottle } = getLabGeometries();
  const g = new THREE.Group();
  const bottleMat = amber
    ? new THREE.MeshPhysicalMaterial({
        color: '#92400e',
        roughness: 0.08,
        clearcoat: 1.0,
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
      })
    : glassMat;
  const liq = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.085, 12), makeLiquidMat(liquidHex));
  liq.position.y = 0.048;
  const body = new THREE.Mesh(reagentBottle, bottleMat);
  body.renderOrder = 3;
  body.userData.__skipAnimeOutline = true;
  const stopper = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.016, 0.03, 8), glassMat);
  stopper.position.y = 0.205;
  const label = new THREE.Mesh(
    new THREE.CylinderGeometry(0.047, 0.047, 0.052, 12, 1, true, -0.9, 1.8),
    new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.75, side: THREE.DoubleSide })
  );
  label.position.y = 0.072;
  g.add(liq, body, stopper, label);
  return g;
}

/**
 * Double-Pan Brass Analytical Balance Scale (Science Lab centerpiece!)
 */
export function buildAnalyticalBalance(mats: SchoolDetailMaterials): THREE.Group {
  const g = new THREE.Group();
  const base = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.032, 0.14), mats.woodDark);
  base.position.y = 0.016;
  const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.018, 0.25, 10), mats.brass);
  pillar.position.y = 0.155;
  const beam = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.014, 0.016), mats.brass);
  beam.position.y = 0.278;
  for (const sx of [-0.125, 0.125]) {
    const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.0025, 0.0025, 0.14, 6), mats.chrome);
    chain.position.set(sx, 0.205, 0);
    const pan = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.04, 0.012, 14), mats.brass);
    pan.position.set(sx, 0.132, 0);
    g.add(chain, pan);
  }
  g.add(base, pillar, beam);
  return g;
}

/**
 * Swan-Neck Chrome Lab Faucet + Dual Gas Nozzle Manifold for Science Lab Workbenches.
 */
export function buildLabFaucetAndGasTap(mats: SchoolDetailMaterials): THREE.Group {
  const g = new THREE.Group();
  const riser = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.018, 0.24, 8), mats.chrome);
  riser.position.y = 0.12;
  const arch = new THREE.Mesh(new THREE.TorusGeometry(0.068, 0.012, 8, 14, Math.PI), mats.chrome);
  arch.position.set(0.068, 0.24, 0);
  const spout = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.009, 0.06, 8), mats.chrome);
  spout.position.set(0.136, 0.21, 0);
  const handle = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.014, 0.014), mats.chrome);
  handle.position.set(0, 0.06, 0.032);
  // Twin yellow/brass gas hose barbs beside faucet
  const gasBase = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.018, 0.09, 8), mats.brass);
  gasBase.position.set(-0.12, 0.045, 0);
  const gasNoz = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.008, 0.055, 6), mats.brass);
  gasNoz.rotation.x = Math.PI * 0.4;
  gasNoz.position.set(-0.12, 0.075, 0.035);
  g.add(riser, arch, spout, handle, gasBase, gasNoz);
  return g;
}

// =============================================================================
// 4. SCHOOL CORRIDOR & ROOM AMENITY PROPS (Trophy Case, Hand-Wash Sink Trough,
//    Fire Extinguisher, Photocopier, Water Cooler, Book Cart, Umbrella Stand!)
// =============================================================================

export function buildTrophyDisplayCase(mats: SchoolDetailMaterials): THREE.Group {
  const g = new THREE.Group();
  // Lower oak cabinet base + glass vitrine pillars + top oak canopy + 2 glass shelves
  const base = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.68, 0.52), mats.woodOak);
  base.position.y = 0.34;
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.1, 0.56), mats.woodDark);
  canopy.position.y = 2.02;
  const backPanel = new THREE.Mesh(new THREE.BoxGeometry(1.68, 1.32, 0.04), mats.woodDark);
  backPanel.position.set(0, 1.34, -0.23);
  g.add(base, canopy, backPanel);

  for (const sx of [-0.83, 0.83]) {
    for (const sz of [-0.23, 0.23]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.34, 0.05), mats.woodDark);
      post.position.set(sx, 1.34, sz);
      g.add(post);
    }
  }
  const glassFront = new THREE.Mesh(new THREE.PlaneGeometry(1.62, 1.28), mats.borosilicateGlass);
  glassFront.position.set(0, 1.34, 0.24);
  glassFront.renderOrder = 3;
  glassFront.userData.__skipAnimeOutline = true;
  const shelf = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.022, 0.42), mats.borosilicateGlass);
  shelf.position.set(0, 1.28, 0);
  g.add(glassFront, shelf);

  // Sculpted Golden Championship Trophy Cups & Plaques on both shelves!
  for (const [tx, ty, s] of [
    [-0.5, 0.69, 1.0],
    [0.0, 0.69, 1.25],
    [0.5, 0.69, 0.95],
    [-0.42, 1.3, 0.9],
    [0.12, 1.3, 1.15],
    [0.56, 1.3, 0.85],
  ] as Array<[number, number, number]>) {
    const ped = new THREE.Mesh(new THREE.BoxGeometry(0.11 * s, 0.06 * s, 0.11 * s), mats.darkIron);
    ped.position.set(tx, ty + 0.03 * s, 0);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.015 * s, 0.025 * s, 0.09 * s, 8), mats.brass);
    stem.position.set(tx, ty + 0.1 * s, 0);
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.075 * s, 0.035 * s, 0.14 * s, 12), mats.brass);
    cup.position.set(tx, ty + 0.21 * s, 0);
    g.add(ped, stem, cup);
  }
  return g;
}

export function buildCorridorHandWashTrough(mats: SchoolDetailMaterials): THREE.Group {
  const g = new THREE.Group();
  // Tiled concrete pedestal + stainless steel school sink basin + backsplash + 3 chrome faucets + mirror!
  const legL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.66, 0.44), mats.ceramicSink);
  legL.position.set(-0.78, 0.33, 0);
  const legR = legL.clone();
  legR.position.x = 0.78;
  const basinOuter = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.22, 0.5), mats.ceramicSink);
  basinOuter.position.set(0, 0.76, 0);
  const basinInner = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.04, 0.38), mats.steelLight);
  basinInner.position.set(0, 0.86, 0);
  const backsplash = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.38, 0.05), mats.ceramicSink);
  backsplash.position.set(0, 1.04, -0.225);
  const mirrorFrame = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.68, 0.03), mats.steelLight);
  mirrorFrame.position.set(0, 1.58, -0.23);
  const mirrorGlass = new THREE.Mesh(
    new THREE.PlaneGeometry(1.58, 0.6),
    new THREE.MeshPhysicalMaterial({ color: '#dbeafe', metalness: 0.92, roughness: 0.06, envMapIntensity: 1.5 })
  );
  mirrorGlass.position.set(0, 1.58, -0.21);
  g.add(legL, legR, basinOuter, basinInner, backsplash, mirrorFrame, mirrorGlass);

  for (const fx of [-0.55, 0, 0.55]) {
    const tap = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.14, 8), mats.chrome);
    tap.rotation.x = Math.PI * 0.5;
    tap.position.set(fx, 0.99, -0.14);
    const spout = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.05, 8), mats.chrome);
    spout.position.set(fx, 0.96, -0.08);
    g.add(tap, spout);
  }
  return g;
}

export function buildFireExtinguisherStation(mats: SchoolDetailMaterials): THREE.Group {
  const g = new THREE.Group();
  const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.15, 0.03, 12), mats.redSafety);
  stand.position.y = 0.015;
  const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.088, 0.46, 12), mats.redSafety);
  tank.position.y = 0.26;
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.088, 12, 8), mats.redSafety);
  dome.scale.y = 0.55;
  dome.position.y = 0.49;
  const valve = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.028, 0.08, 8), mats.brass);
  valve.position.y = 0.56;
  const handle = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.018, 0.022), mats.darkIron);
  handle.position.set(0.04, 0.59, 0);
  const hose = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.34, 6), mats.rubberBlack);
  hose.position.set(-0.085, 0.38, 0.03);
  hose.rotation.z = 0.14;
  // Wall alarm bell box above
  const alarm = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.34, 0.07), mats.redSafety);
  alarm.position.set(0, 1.38, -0.06);
  const bell = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.04, 12), mats.chrome);
  bell.rotation.x = Math.PI * 0.5;
  bell.position.set(0, 1.44, -0.01);
  g.add(stand, tank, dome, valve, handle, hose, alarm, bell);
  return g;
}

export function buildStaffPhotocopier(mats: SchoolDetailMaterials): THREE.Group {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.88, 0.64), mats.white);
  body.position.y = 0.46;
  const baseDark = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.14, 0.6), mats.darkIron);
  baseDark.position.y = 0.07;
  const tray1 = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.14, 0.04), mats.steelLight);
  tray1.position.set(0, 0.28, 0.325);
  const tray2 = tray1.clone();
  tray2.position.y = 0.46;
  const scannerLid = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.09, 0.56), mats.steelLight);
  scannerLid.position.set(0, 0.945, -0.02);
  const controlPanel = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.04, 0.14), mats.darkIron);
  controlPanel.position.set(0.2, 0.91, 0.28);
  controlPanel.rotation.x = 0.35;
  const sideTray = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.02, 0.34), mats.steelLight);
  sideTray.position.set(-0.5, 0.72, 0);
  sideTray.rotation.z = 0.2;
  g.add(body, baseDark, tray1, tray2, scannerLid, controlPanel, sideTray);
  return g;
}

export function buildOfficeWaterCooler(mats: SchoolDetailMaterials): THREE.Group {
  const g = new THREE.Group();
  const cabinet = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.92, 0.36), mats.white);
  cabinet.position.y = 0.46;
  const recess = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.22, 0.1), mats.darkIron);
  recess.position.set(0, 0.72, 0.14);
  const tapBlue = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.05, 0.03), mats.blueChair);
  tapBlue.position.set(-0.05, 0.78, 0.18);
  const tapRed = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.05, 0.03), mats.redSafety);
  tapRed.position.set(0.05, 0.78, 0.18);
  const jug = new THREE.Mesh(new THREE.CylinderGeometry(0.135, 0.135, 0.38, 14), mats.borosilicateGlass);
  jug.position.y = 1.13;
  const water = new THREE.Mesh(new THREE.CylinderGeometry(0.124, 0.124, 0.26, 12), makeLiquidMat('#38bdf8'));
  water.position.y = 1.07;
  g.add(cabinet, recess, tapBlue, tapRed, water, jug);
  return g;
}

export function buildLibraryBookCart(mats: SchoolDetailMaterials): THREE.Group {
  const g = new THREE.Group();
  for (const sx of [-0.36, 0.36]) {
    const endFrame = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.88, 0.42), mats.steelLight);
    endFrame.position.set(sx, 0.48, 0);
    g.add(endFrame);
    for (const sz of [-0.16, 0.16]) {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.026, 10), mats.rubberBlack);
      wheel.rotation.z = Math.PI * 0.5;
      wheel.position.set(sx, 0.04, sz);
      g.add(wheel);
    }
  }
  const bookCols = ['#c84b31', '#2d6a9f', '#3d8b5b', '#d49a2a', '#6d4c9a', '#b84a62'];
  for (const sy of [0.24, 0.56]) {
    const shelf = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.028, 0.4), mats.steelLight);
    shelf.position.y = sy;
    g.add(shelf);
    for (let b = 0; b < 8; b++) {
      const bm = new THREE.Mesh(
        new THREE.BoxGeometry(0.055, 0.2 + (b % 3) * 0.025, 0.22),
        new THREE.MeshStandardMaterial({ color: bookCols[(b + Math.round(sy * 5)) % bookCols.length], roughness: 0.72 })
      );
      bm.position.set(-0.26 + b * 0.072, sy + 0.115, 0);
      g.add(bm);
    }
  }
  return g;
}

export function buildUmbrellaStand(mats: SchoolDetailMaterials): THREE.Group {
  const g = new THREE.Group();
  const base = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.04, 0.28), mats.darkIron);
  base.position.y = 0.02;
  const topFrame = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.03, 0.28), mats.chrome);
  topFrame.position.y = 0.54;
  for (const sx of [-0.32, 0.32]) {
    for (const sz of [-0.12, 0.12]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.54, 6), mats.chrome);
      post.position.set(sx, 0.27, sz);
      g.add(post);
    }
  }
  const umbCols = ['#ef4444', '#3b82f6', '#eab308', '#10b981', '#f8fafc'];
  for (let i = 0; i < 5; i++) {
    const ux = -0.22 + i * 0.11;
    const shaft = new THREE.Mesh(
      new THREE.CylinderGeometry(0.026, 0.014, 0.66, 8),
      new THREE.MeshStandardMaterial({ color: umbCols[i], roughness: 0.62 })
    );
    shaft.position.set(ux, 0.38, (i % 2 === 0 ? 0.03 : -0.03));
    shaft.rotation.z = (i - 2) * 0.05;
    const crook = new THREE.Mesh(new THREE.TorusGeometry(0.028, 0.008, 6, 10, Math.PI), mats.woodDark);
    crook.position.set(ux + 0.02, 0.72, (i % 2 === 0 ? 0.03 : -0.03));
    g.add(shaft, crook);
  }
  g.add(base, topFrame);
  return g;
}

// =============================================================================
// 5. REAL 3D OUTSIDE CAMPUS WORLD PANORAMA (Visible right through the real punctured
//    School Interior Windows & from the Open-Air Rooftop Terrace with TRUE 3D PARALLAX!)
// =============================================================================
export interface OutsideCampusPanorama {
  group: THREE.Group;
  update: (dt: number, elapsed: number) => void;
  setMood: (phase: TimeOfDayPhase) => void;
}

export function buildOutsideCampusPanorama(poolWaterTex: THREE.Texture | null): OutsideCampusPanorama {
  const group = new THREE.Group();
  group.name = 'school_outside_3d_panorama';

  // 1. Huge Makoto Shinkai Sky Dome surrounding the entire 60x18 m building
  const skyGeo = new THREE.SphereGeometry(132, 32, 20);
  const posAttr = skyGeo.attributes.position;
  const skyColors = new Float32Array(posAttr.count * 3);
  const cTop = new THREE.Color('#1d72c9');
  const cMid = new THREE.Color('#6ec0f7');
  const cHor = new THREE.Color('#e2f4ff');
  const cBot = new THREE.Color('#9bd08a');
  const tmpC = new THREE.Color();
  for (let i = 0; i < posAttr.count; i++) {
    const y = posAttr.getY(i);
    const h = THREE.MathUtils.clamp((y + 18) / 118, 0, 1);
    if (h > 0.55) {
      tmpC.lerpColors(cMid, cTop, (h - 0.55) / 0.45);
    } else if (h > 0.18) {
      tmpC.lerpColors(cHor, cMid, (h - 0.18) / 0.37);
    } else {
      tmpC.lerpColors(cBot, cHor, h / 0.18);
    }
    skyColors[i * 3] = tmpC.r;
    skyColors[i * 3 + 1] = tmpC.g;
    skyColors[i * 3 + 2] = tmpC.b;
  }
  skyGeo.setAttribute('color', new THREE.BufferAttribute(skyColors, 3));
  const skyMat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false });
  const skyDome = new THREE.Mesh(skyGeo, skyMat);
  skyDome.position.set(30, 4, 9);
  group.add(skyDome);

  // Radiant Sun Disc in the South-West Sky
  const sunDiscMat = new THREE.MeshBasicMaterial({ color: '#fff9db', fog: false });
  const sunDisc = new THREE.Mesh(new THREE.SphereGeometry(6.5, 16, 16), sunDiscMat);
  sunDisc.position.set(-14, 52, -78);
  group.add(sunDisc);

  // 2. Drifting 3D Volumetric Cumulus Clouds floating all around the horizon!
  const cloudMat = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.92, fog: false });
  const cloudGroups: Array<{ grp: THREE.Group; baseX: number; speed: number }> = [];
  const cloudSpots: Array<[number, number, number, number]> = [
    [-25, 32, -55, 1.5], [22, 38, -68, 1.8], [76, 30, -52, 1.4],
    [-35, 34, 48, 1.5], [18, 42, 68, 2.0], [72, 35, 58, 1.6],
    [-62, 28, 10, 1.4], [116, 32, 12, 1.5], [42, 46, -42, 1.2],
  ];
  for (let i = 0; i < cloudSpots.length; i++) {
    const [cx, cy, cz, s] = cloudSpots[i];
    const cg = new THREE.Group();
    cg.position.set(cx, cy, cz);
    const puffs: Array<[number, number, number, number]> = [
      [-4.2, 0.2, 0, 3.0], [-1.6, 1.4, 0.4, 3.8], [1.8, 1.0, -0.3, 3.6], [4.4, 0.1, 0.2, 2.8], [0, -0.4, 0.6, 3.2],
    ];
    for (const [px, py, pz, r] of puffs) {
      const m = new THREE.Mesh(new THREE.SphereGeometry(r * s, 10, 8), cloudMat);
      m.position.set(px * s, py * s, pz * s);
      m.scale.set(1.2, 0.72, 0.9);
      cg.add(m);
    }
    group.add(cg);
    cloudGroups.push({ grp: cg, baseX: cx, speed: 0.35 + (i % 4) * 0.15 });
  }

  // 3. Exterior Ground Plane + Sunlit South Schoolyard Sports Ground + Swimming Pool!
  const grassMat = new THREE.MeshLambertMaterial({ color: '#6ba84f' });
  const dirtMat = new THREE.MeshLambertMaterial({ color: '#d8b989' });
  const chalkMat = new THREE.MeshBasicMaterial({ color: '#f8f6ee' });
  const wallMat = new THREE.MeshLambertMaterial({ color: '#ddd5c5' });
  const trunkMat = new THREE.MeshLambertMaterial({ color: '#6e4f37' });
  const foliageA = new THREE.MeshLambertMaterial({ color: '#458e3e' });
  const foliageB = new THREE.MeshLambertMaterial({ color: '#60b04d' });
  const sakuraMat = new THREE.MeshLambertMaterial({ color: '#f9a8d4' });

  // Outer campus lawn surrounds building (placed slightly below 1F floor at Y = -0.18 so it NEVER pokes indoors!)
  const lawnGround = new THREE.Mesh(new THREE.PlaneGeometry(240, 220), grassMat);
  lawnGround.rotation.x = -Math.PI * 0.5;
  lawnGround.position.set(30, -0.18, 9);
  group.add(lawnGround);

  // South Schoolyard Ochre Athletic Field (Z: -32..-4, X: 2..52) visible right outside ALL South Windows!
  const field = new THREE.Mesh(new THREE.PlaneGeometry(46, 26), dirtMat);
  field.rotation.x = -Math.PI * 0.5;
  field.position.set(27, -0.1, -18.5);
  group.add(field);

  // White soccer pitch touchlines & twin white soccer goalposts
  const addLine = (w: number, d: number, x: number, z: number) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), chalkMat);
    m.rotation.x = -Math.PI * 0.5;
    m.position.set(x, -0.07, z);
    group.add(m);
  };
  addLine(40, 0.24, 27, -29.5);
  addLine(40, 0.24, 27, -7.5);
  addLine(0.24, 22, 7, -18.5);
  addLine(0.24, 22, 47, -18.5);
  addLine(0.24, 22, 27, -18.5);

  const goalMat = new THREE.MeshLambertMaterial({ color: '#f8fafc' });
  for (const gx of [6.8, 47.2]) {
    const p1 = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 2.4, 6), goalMat);
    p1.position.set(gx, 1.1, -21.0);
    const p2 = p1.clone();
    p2.position.z = -16.0;
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 5.1, 6), goalMat);
    bar.rotation.x = Math.PI * 0.5;
    bar.position.set(gx, 2.3, -18.5);
    group.add(p1, p2, bar);
  }

  // East Outdoor Shimmering Blue Swimming Pool (visible from East & South-East windows + Rooftop!)
  const poolDeck = new THREE.Mesh(new THREE.BoxGeometry(10.5, 0.2, 16.5), new THREE.MeshLambertMaterial({ color: '#dcdad3' }));
  poolDeck.position.set(57.5, -0.08, -16.5);
  const poolWater = new THREE.Mesh(
    new THREE.PlaneGeometry(7.6, 13.4),
    new THREE.MeshBasicMaterial({ color: '#38bdf8', map: poolWaterTex ?? undefined })
  );
  poolWater.rotation.x = -Math.PI * 0.5;
  poolWater.position.set(57.5, 0.04, -16.5);
  group.add(poolDeck, poolWater);

  // Concrete Perimeter Compound Wall along South Schoolyard
  const sWall = new THREE.Mesh(new THREE.BoxGeometry(72, 2.2, 0.4), wallMat);
  sWall.position.set(30, 0.95, -34.5);
  group.add(sWall);

  // 4. Rolling 3D Urayama Mountain Hills (North, East & West horizons — authentic anime hills!)
  const hillMatA = new THREE.MeshLambertMaterial({ color: '#4c9248' });
  const hillMatB = new THREE.MeshLambertMaterial({ color: '#5fa464' });
  const hillSpecs: Array<[number, number, number, number, number, boolean]> = [
    [10, 62, 34, 18, 22, false],
    [48, 68, 38, 23, 24, true],
    [88, 42, 32, 17, 26, false],
    [-34, 38, 30, 16, 24, true],
    [98, -18, 26, 13, 24, true],
    [-42, -24, 28, 14, 24, false],
  ];
  for (const [hx, hz, rx, ry, rz, light] of hillSpecs) {
    const hill = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 10), light ? hillMatB : hillMatA);
    hill.scale.set(rx, ry, rz);
    hill.position.set(hx, -2.5, hz);
    group.add(hill);
  }

  // 5. Lush 3D Realistic Leafy Schoolyard & Sakura Trees right outside the windows (ZERO dodecahedrons!)
  const outsideLeafGeo = createBotanicalLeafClusterGeometry();
  const makeOutsideLeafMat = (c1: string, c2: string, c3: string) => {
    const cv = document.createElement('canvas');
    cv.width = 256;
    cv.height = 256;
    const c2d = cv.getContext('2d')!;
    c2d.clearRect(0, 0, 256, 256);
    for (let i = 0; i < 64; i++) {
      const h1 = Math.abs((Math.sin(i * 127.1 + 7) * 43758.5) % 1);
      const h2 = Math.abs((Math.sin(i * 311.7 + 13) * 43758.5) % 1);
      const rad = Math.sqrt(h1) * 96;
      const ang = h2 * Math.PI * 2;
      c2d.save();
      c2d.translate(128 + Math.cos(ang) * rad, 124 + Math.sin(ang) * rad * 0.92);
      c2d.rotate(ang);
      c2d.fillStyle = i < 20 ? c1 : i < 46 ? c2 : c3;
      c2d.beginPath();
      c2d.moveTo(-18, 0);
      c2d.bezierCurveTo(-5, -10, 8, -9, 20, 0);
      c2d.bezierCurveTo(8, 9, -5, 10, -18, 0);
      c2d.closePath();
      c2d.fill();
      c2d.restore();
    }
    const tx = new THREE.CanvasTexture(cv);
    tx.colorSpace = THREE.SRGBColorSpace;
    return new THREE.MeshStandardMaterial({
      map: tx,
      alphaTest: 0.42,
      side: THREE.DoubleSide,
      roughness: 0.94,
      metalness: 0.0,
    });
  };
  const outsideGreenMat = makeOutsideLeafMat('#295929', '#45873b', '#75b554');
  const outsideSakuraMat = makeOutsideLeafMat('#d988a5', '#f3b7cd', '#fce4ee');
  void foliageA;
  void foliageB;
  void sakuraMat;
  const addOutsideTree = (x: number, z: number, scale: number, sakura = false) => {
    const h = 4.6 * scale;
    const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.18 * scale, 0.28 * scale, h * 0.52, 8), trunkMat);
    tr.position.set(x, h * 0.25 - 0.15, z);
    const fMat = sakura ? outsideSakuraMat : outsideGreenMat;
    const c1 = new THREE.Mesh(outsideLeafGeo, fMat);
    c1.scale.set(1.65 * scale, 1.25 * scale, 1.65 * scale);
    c1.position.set(x, h * 0.68, z);
    const c2 = new THREE.Mesh(outsideLeafGeo, fMat);
    c2.scale.set(1.32 * scale, 1.05 * scale, 1.32 * scale);
    c2.position.set(x + 0.7 * scale, h * 0.84, z + 0.4 * scale);
    c2.rotation.y = 1.2;
    const c3 = new THREE.Mesh(outsideLeafGeo, fMat);
    c3.scale.set(1.25 * scale, 1.0 * scale, 1.25 * scale);
    c3.position.set(x - 0.65 * scale, h * 0.78, z - 0.45 * scale);
    c3.rotation.y = 2.5;
    group.add(tr, c1, c2, c3);
  };

  const outsideTrees: Array<[number, number, number, boolean]> = [
    // South schoolyard & courtyard trees (visible outside 1F/2F/3F South windows!)
    [-6, -5.5, 1.2, true], [4, -4.5, 1.05, false], [16, -5.2, 1.15, true],
    [44, -5.0, 1.15, false], [56, -4.8, 1.2, true], [67, -6.0, 1.1, false],
    [-4, -18, 1.35, false], [-3, -31, 1.25, true], [14, -32.5, 1.15, false],
    [44, -32.5, 1.2, true], [64, -29, 1.3, false],
    // West side garden trees (visible outside West Corridor & Classrooms!)
    [-7.5, 3.5, 1.15, false], [-8.5, 9.5, 1.25, true], [-7.5, 15.5, 1.1, false], [-14, 11, 1.4, false],
    // East side garden trees (visible outside East Corridor, Staff, Library, Labs!)
    [67.5, 3.5, 1.2, true], [68.5, 9.5, 1.15, false], [67.5, 15.5, 1.25, false], [74, 10, 1.45, false],
    // North rear trees & hillside foreground (visible outside North Classrooms, Staff, Library, Science Lab & Stairwell!)
    [4, 24.5, 1.3, false], [14, 25.5, 1.25, true], [23, 27.5, 1.2, false],
    [48, 25.5, 1.35, false], [57, 24.5, 1.25, true], [65, 25.0, 1.3, false],
    [8, 36, 1.6, false], [54, 38, 1.65, false],
  ];
  for (const [tx, tz, ts, sak] of outsideTrees) {
    addOutsideTree(tx, tz, ts, sak);
  }

  // 6. Distant Tsukimidai Neighborhood Houses outside the perimeter wall (authentic anime town skyline!)
  const houseWalls = ['#f5efe4', '#ede5d6', '#e8eef5', '#f2e4dc'];
  const roofCols = ['#334e6e', '#7c3f34', '#3b5e4c', '#4a5568'];
  const housePositions: Array<[number, number, number]> = [
    [-16, -44, 0], [4, -46, 0.1], [24, -48, -0.05], [46, -46, 0.08], [68, -44, -0.1],
    [-22, -14, Math.PI * 0.5], [-24, 6, Math.PI * 0.5], [82, -12, -Math.PI * 0.5], [84, 12, -Math.PI * 0.5],
  ];
  housePositions.forEach(([hx, hz, rot], idx) => {
    const hw = new THREE.Mesh(
      new THREE.BoxGeometry(8.5, 5.2, 6.8),
      new THREE.MeshLambertMaterial({ color: houseWalls[idx % houseWalls.length] })
    );
    hw.position.set(hx, 2.4, hz);
    hw.rotation.y = rot;
    const hr = new THREE.Mesh(
      new THREE.ConeGeometry(6.4, 2.8, 4),
      new THREE.MeshLambertMaterial({ color: roofCols[idx % roofCols.length] })
    );
    hr.position.set(hx, 6.3, hz);
    hr.rotation.y = rot + Math.PI * 0.25;
    group.add(hw, hr);
  });

  // Skip anime outlines on distant outdoor panorama so sky/clouds stay silky-smooth & fast!
  group.traverse((obj) => {
    obj.userData.__skipAnimeOutline = true;
    obj.userData.__noStaticBatch = true;
  });

  const setMood = (phase: TimeOfDayPhase) => {
    if (phase === 'day') {
      skyMat.color.set('#ffffff');
      cloudMat.color.set('#ffffff');
      cloudMat.opacity = 0.92;
      sunDiscMat.color.set('#fff9db');
      sunDisc.visible = true;
    } else if (phase === 'dusk') {
      skyMat.color.set('#f5a97f');
      cloudMat.color.set('#ffd4b0');
      cloudMat.opacity = 0.85;
      sunDiscMat.color.set('#ff8844');
      sunDisc.visible = true;
    } else {
      skyMat.color.set('#1a2847');
      cloudMat.color.set('#3b4e73');
      cloudMat.opacity = 0.55;
      sunDiscMat.color.set('#e2e8f0');
      sunDisc.visible = true;
    }
  };

  return {
    group,
    update: (_dt: number, elapsed: number) => {
      for (const c of cloudGroups) {
        c.grp.position.x = c.baseX + Math.sin(elapsed * 0.03 * c.speed) * 12.0;
      }
    },
    setMood,
  };
}
