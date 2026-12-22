import * as THREE from 'three';
import { ColliderBox, LANDMARKS, PALETTE } from '../config';
import { MaterialLibrary } from '../materials';
import { GeometryBatcher, createBotanicalLeafClusterGeometry } from '../builders/geometryUtils';
import { addCompoundPerimeter } from '../builders/wall';
import { applyAnimeCelShadingToSubtree } from '../shared/animeCelShading';
import { createSchoolTextures, SchoolTextureSet } from './schoolTextures';

export interface SchoolExteriorSystem {
  group: THREE.Group;
  localColliders: ColliderBox[];
  update: (dt: number, elapsed: number) => void;
  getGateWorldPos: () => THREE.Vector3;
  getFrontDoorWorldPos: () => THREE.Vector3;
  toggleGate: () => boolean;
  isGateOpen: () => boolean;
  getCompareRefCameraPose: (worldOrigin?: THREE.Vector3) => {
    position: THREE.Vector3;
    pos: THREE.Vector3;
    lookAt: THREE.Vector3;
    fov: number;
  };
  dispose: () => void;
}

/**
 * Rebuilt Doraemon School Exterior Campus matching the user's "Doraemon School – Complete Reference":
 * - 3-Storey Cream Main Building (symmetrical left & right wings, rhythmic concrete pilasters,
 *   sky-blue multi-pane window bands on all 3 floors, flat roof with perimeter metal safety railing)
 * - Central Projecting 4-Storey Clock Tower (clean stepped crown cap, large round white/navy clock
 *   with animated hands, grand front concrete canopy portico, 4 wide stone steps, twin blue glass doors)
 * - Large Front Sports Ground / Playground (ochre athletic field with crisp white soccer pitch
 *   markings, center circle, penalty boxes, and twin white soccer goalposts)
 * - Outdoor Blue Swimming Pool on the East side (sky-blue tiled water with lane lines, chrome ladders,
 *   pale deck, chain-link perimeter fence, and cream Pool Changing House with twin slate-blue doors)
 * - Lush Green Campus Gardens, Lawn Borders & Multi-Lobed Anime Trees around perimeter & building
 * - Main South Gate with beveled concrete pillars, school plaque, zebra crosswalk, and hinged
 *   wrought-iron vertical-bar gates (fits cleanly inside LANDMARKS.school without encroaching roads/neighbors!)
 */
export function buildSchoolExterior(mats: MaterialLibrary): SchoolExteriorSystem {
  const sch = LANDMARKS.school;
  const group = new THREE.Group();
  group.name = 'house6_school_exterior';
  const localColliders: ColliderBox[] = [];
  const tex: SchoolTextureSet = createSchoolTextures();

  const batch = new GeometryBatcher();

  // Warm anime school material palette matched to reference sheet
  const wallCreamMat = mats.plasterWall('#e8dfd0');
  const wallTrimMat = mats.toon('#d2c8b6', 'schoolTrimRef');
  const stoneStepMat = mats.toon('#cfc9be', 'schoolStoneStepRef');
  const darkIronMat = mats.toon('#2e3c4d', 'schoolIronGateRef');
  const doorBlueMat = mats.toon('#35587a', 'schoolDoorBlueRef');
  const frameWhiteMat = mats.toon('#f3f6fa', 'schoolFrameWhiteRef');
  const metalRailMat = mats.toon('#6f7d8c', 'schoolRoofRailRef');
  const roofSlabMat = mats.toon('#c4bfb4', 'schoolRoofDeckRef');
  const lawnMat = mats.grassGround('#639a48');
  const lawnDarkMat = mats.grassGround('#4f823a');
  const hedgeMat = mats.botanicalFoliage('bush', 'mid');
  const fieldDirtMat = mats.dirtGround('#d8b989', false);
  const chalkLineMat = mats.toon('#f8f6ee', 'schoolPitchLinesRef');
  const poolDeckMat = mats.detailedConcrete('#d4d0c7', 3);
  const poolHouseDoorMat = mats.toon('#4b6884', 'schoolPoolDoorRef');
  const trunkMat = mats.treeBark('broadleaf');
  const cherryTrunkMat = mats.treeBark('cherry');
  const foliageLightMat = mats.botanicalFoliage('zelkova', 'sun');
  const foliageMidMat = mats.botanicalFoliage('zelkova', 'mid');
  const foliageSakuraMat = mats.botanicalFoliage('sakura', 'mid');
  const foliageMapleMat = mats.botanicalFoliage('maple', 'sun');
  const woodMat = mats.woodSlats('#9a7552');

  // Realistic exterior glazing: translucent sky-reflective glass over warm classroom interior depth!
  const extGlassMat = new THREE.MeshPhysicalMaterial({
    color: '#9fd0f5',
    transparent: true,
    opacity: 0.44,
    roughness: 0.04,
    metalness: 0.14,
    clearcoat: 1.0,
    clearcoatRoughness: 0.03,
    envMapIntensity: 1.75,
    depthWrite: false,
  });
  const extInteriorDarkMat = new THREE.MeshStandardMaterial({
    color: '#2c3d52',
    roughness: 0.9,
    metalness: 0.02,
  });
  const extInteriorWarmMat = new THREE.MeshStandardMaterial({
    color: '#d9c9a3',
    emissive: '#f5dfa6',
    emissiveIntensity: 0.24,
    roughness: 0.82,
  });
  const extCurtainMat = mats.toon('#ebe5d5', 'schoolExtCurtainRef');
  const extAlumFrameMat = new THREE.MeshStandardMaterial({
    color: '#c9d4e0',
    roughness: 0.26,
    metalness: 0.65,
  });
  const extChromeMat = new THREE.MeshStandardMaterial({
    color: '#e2e8f0',
    roughness: 0.18,
    metalness: 0.85,
  });

  // Helper to build a TRUE RECESSED 3D ARCHITECTURAL WINDOW BAY on the school exterior facade
  const addExteriorWindowBay = (
    cx: number,
    cy: number,
    cz: number,
    w: number,
    h: number,
    facingDir: 1 | -1,
    opts?: { panes?: number; curtains?: boolean; sill?: boolean; lintel?: boolean }
  ) => {
    const dir = facingDir;
    const panes = opts?.panes ?? 3;
    const frameDepth = 0.16;
    const frameCenterZ = cz + dir * 0.05;
    // 1. Warm-lit interior classroom depth backing (lower room shadow + upper warm ceiling glow + optional pleated curtains)
    batch.addBox(w - 0.08, h - 0.08, 0.025, extInteriorDarkMat, cx, cy, cz + dir * 0.014);
    batch.addBox(w - 0.16, h * 0.28, 0.025, extInteriorWarmMat, cx, cy + h * 0.3, cz + dir * 0.028);
    if (opts?.curtains !== false) {
      batch.addBox(w * 0.14, h - 0.14, 0.03, extCurtainMat, cx - w * 0.4, cy, cz + dir * 0.04);
      batch.addBox(w * 0.14, h - 0.14, 0.03, extCurtainMat, cx + w * 0.4, cy, cz + dir * 0.04);
    }
    // 2. Deep 3D anodized aluminum perimeter casing + upper horizontal transom + vertical sliding mullions
    batch.addBox(w + 0.08, 0.075, frameDepth, extAlumFrameMat, cx, cy + h * 0.5, frameCenterZ);
    batch.addBox(w + 0.08, 0.075, frameDepth, extAlumFrameMat, cx, cy - h * 0.5, frameCenterZ);
    batch.addBox(0.075, h + 0.08, frameDepth, extAlumFrameMat, cx - w * 0.5, cy, frameCenterZ);
    batch.addBox(0.075, h + 0.08, frameDepth, extAlumFrameMat, cx + w * 0.5, cy, frameCenterZ);
    // Horizontal transom sash rail
    batch.addBox(w - 0.04, 0.055, 0.07, extAlumFrameMat, cx, cy + h * 0.2, cz + dir * 0.085);
    // Vertical sliding mullions
    for (let p = 1; p < panes; p++) {
      const mx = cx - w * 0.5 + (p / panes) * w;
      batch.addBox(0.048, h - 0.06, 0.065, extAlumFrameMat, mx, cy, cz + dir * 0.085);
    }
    // 3. Projecting concrete window sill & upper drip lintel
    if (opts?.sill !== false) {
      batch.addBox(w + 0.2, 0.12, 0.24, wallTrimMat, cx, cy - h * 0.5 - 0.06, cz + dir * 0.09);
    }
    if (opts?.lintel) {
      batch.addBox(w + 0.2, 0.11, 0.22, wallTrimMat, cx, cy + h * 0.5 + 0.06, cz + dir * 0.08);
    }
    // 4. Translucent sky-reflective physical glass pane sitting inside the aluminum reveal
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.08, h - 0.08), extGlassMat);
    glass.position.set(cx, cy, cz + dir * 0.082);
    if (dir < 0) glass.rotation.y = Math.PI;
    glass.renderOrder = 2;
    glass.userData.__skipAnimeOutline = true;
    group.add(glass);
  };

  const poolWaterMat = tex.poolWater
    ? new THREE.MeshPhysicalMaterial({
        map: tex.poolWater,
        roughness: 0.06,
        metalness: 0.04,
        clearcoat: 1.0,
        clearcoatRoughness: 0.04,
        envMapIntensity: 1.4,
      })
    : mats.toon('#1aa8e8', 'schoolPoolWaterFallback');

  const cw = sch.compoundW; // 44 m (x: -22 .. +22)
  const cd = sch.compoundD; // 29 m (z: -14.5 .. +14.5)
  const gateLocalX = sch.gateX - sch.x; // ~ +2.5 (near center-south)
  const gateLocalZ = cd * 0.5; // +14.5

  // =========================================================================
  // 1. CAMPUS GROUND: LUSH GREEN LAWN BASE + FRONT SPORTS GROUND + CLEAN NON-OVERLAPPING THRESHOLDS
  // =========================================================================
  batch.addBox(cw, 0.06, cd, lawnMat, 0, 0.03, 0);

  // Narrow concrete gate threshold strictly at the south gate opening (Z: 13.78..14.62) — ZERO overlap with dirt field!
  batch.addBox(5.2, 0.056, 0.84, poolDeckMat, gateLocalX, 0.064, gateLocalZ - 0.3);
  // Wide paved concrete apron across front of main school building (Z: -3.9..-1.0) — strictly clear of dirt field!
  batch.addBox(36.0, 0.06, 2.9, poolDeckMat, 0, 0.065, -2.45);

  // Main Sandy Dirt Sports Ground extending cleanly to the gate threshold (Z: -0.7..+13.75, top Y = 0.095 — ZERO z-fighting!)
  const fieldCX = -2.2;
  const fieldCZ = 6.52;
  const fieldW = 28.4;
  const fieldD = 14.44;
  batch.addBox(fieldW, 0.052, fieldD, fieldDirtMat, fieldCX, 0.069, fieldCZ);

  // Crisp White Soccer Pitch Markings (outer rectangle, center line, center circle, penalty boxes)
  const pW = 24.4;
  const pD = 11.4;
  const py = 0.098;
  // Touchlines & goal lines
  batch.addBox(pW, 0.014, 0.12, chalkLineMat, fieldCX, py, fieldCZ - pD * 0.5);
  batch.addBox(pW, 0.014, 0.12, chalkLineMat, fieldCX, py, fieldCZ + pD * 0.5);
  batch.addBox(0.12, 0.014, pD, chalkLineMat, fieldCX - pW * 0.5, py, fieldCZ);
  batch.addBox(0.12, 0.014, pD, chalkLineMat, fieldCX + pW * 0.5, py, fieldCZ);
  // Halfway line
  batch.addBox(0.12, 0.014, pD, chalkLineMat, fieldCX, py, fieldCZ);
  // Center kickoff circle (16-segment ring)
  const circleR = 2.15;
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const segLen = (2 * Math.PI * circleR) / 16 + 0.06;
    batch.addBox(
      segLen,
      0.014,
      0.11,
      chalkLineMat,
      fieldCX + Math.cos(a) * circleR,
      py,
      fieldCZ + Math.sin(a) * circleR,
      0,
      -a + Math.PI * 0.5,
      0
    );
  }
  batch.addCylinder(0.16, 0.16, 0.016, 8, chalkLineMat, fieldCX, py, fieldCZ);
  // West & East Penalty Areas + Goal Boxes
  for (const side of [-1, 1]) {
    const gx = fieldCX + side * (pW * 0.5);
    const penW = 3.8;
    const penD = 6.2;
    const penMidX = gx - side * (penW * 0.5);
    batch.addBox(penW, 0.014, 0.11, chalkLineMat, penMidX, py, fieldCZ - penD * 0.5);
    batch.addBox(penW, 0.014, 0.11, chalkLineMat, penMidX, py, fieldCZ + penD * 0.5);
    batch.addBox(0.11, 0.014, penD, chalkLineMat, gx - side * penW, py, fieldCZ);
    // Goal box
    const gbW = 1.6;
    const gbD = 3.4;
    const gbMidX = gx - side * (gbW * 0.5);
    batch.addBox(gbW, 0.014, 0.1, chalkLineMat, gbMidX, py, fieldCZ - gbD * 0.5);
    batch.addBox(gbW, 0.014, 0.1, chalkLineMat, gbMidX, py, fieldCZ + gbD * 0.5);
    batch.addBox(0.1, 0.014, gbD, chalkLineMat, gx - side * gbW, py, fieldCZ);

    // Sculpted White Tubular Soccer Goalpost (matching Sports Ground reference!)
    const goalX = gx + side * 0.25;
    const goalH = 1.95;
    const goalHalfW = 1.55;
    const goalD = 0.95;
    // Front posts & crossbar
    batch.addCylinder(0.055, 0.055, goalH, 8, frameWhiteMat, goalX, goalH * 0.5 + 0.08, fieldCZ - goalHalfW);
    batch.addCylinder(0.055, 0.055, goalH, 8, frameWhiteMat, goalX, goalH * 0.5 + 0.08, fieldCZ + goalHalfW);
    batch.addCylinder(0.055, 0.055, goalHalfW * 2 + 0.1, 8, frameWhiteMat, goalX, goalH + 0.08, fieldCZ, Math.PI * 0.5, 0, 0);
    // Angled rear net stanchions & ground rail
    batch.addCylinder(0.04, 0.04, goalH * 1.08, 6, frameWhiteMat, goalX + side * (goalD * 0.5), goalH * 0.5 + 0.08, fieldCZ - goalHalfW, 0, 0, -side * 0.42);
    batch.addCylinder(0.04, 0.04, goalH * 1.08, 6, frameWhiteMat, goalX + side * (goalD * 0.5), goalH * 0.5 + 0.08, fieldCZ + goalHalfW, 0, 0, -side * 0.42);
    batch.addCylinder(0.04, 0.04, goalHalfW * 2, 6, frameWhiteMat, goalX + side * goalD, 0.14, fieldCZ, Math.PI * 0.5, 0, 0);
  }

  // =========================================================================
  // 2. OUTDOOR SWIMMING POOL + RECESSED TILED BASIN + ANIMATED WATER + SOLID FENCE
  // =========================================================================
  const poolCX = 16.8;
  const poolCZ = 5.4;
  const poolW = 4.6;
  const poolL = 8.8;
  const deckTopY = 0.28;
  const basinFloorY = 0.02;
  const deckMinX = poolCX - 3.55;
  const deckMaxX = poolCX + 3.55;
  const deckMinZ = poolCZ - poolL * 0.5 - 3.3;
  const deckMaxZ = poolCZ + poolL * 0.5 + 1.45;
  const poolMinX = poolCX - poolW * 0.5;
  const poolMaxX = poolCX + poolW * 0.5;
  const poolMinZ = poolCZ - poolL * 0.5;
  const poolMaxZ = poolCZ + poolL * 0.5;

  // 4-piece elevated pale tiled pool deck framing a genuine recessed water basin (zero deck clipping!)
  const northDeckD = poolMinZ - deckMinZ;
  const southDeckD = deckMaxZ - poolMaxZ;
  const sideDeckW = poolMinX - deckMinX;
  batch.addBox(deckMaxX - deckMinX, deckTopY, northDeckD, poolDeckMat, poolCX, deckTopY * 0.5, deckMinZ + northDeckD * 0.5);
  batch.addBox(deckMaxX - deckMinX, deckTopY, southDeckD, poolDeckMat, poolCX, deckTopY * 0.5, poolMaxZ + southDeckD * 0.5);
  batch.addBox(sideDeckW, deckTopY, poolL, poolDeckMat, deckMinX + sideDeckW * 0.5, deckTopY * 0.5, poolCZ);
  batch.addBox(sideDeckW, deckTopY, poolL, poolDeckMat, poolMaxX + sideDeckW * 0.5, deckTopY * 0.5, poolCZ);

  // Recessed blue ceramic inner pool basin walls + tiled lane-marked pool floor beneath the water!
  const basinWallMat = mats.toon('#2b96c8', 'schoolPoolBasinWall');
  const basinWallH = deckTopY - basinFloorY;
  batch.addBox(poolW + 0.08, basinWallH, 0.08, basinWallMat, poolCX, basinFloorY + basinWallH * 0.5, poolMinZ - 0.02);
  batch.addBox(poolW + 0.08, basinWallH, 0.08, basinWallMat, poolCX, basinFloorY + basinWallH * 0.5, poolMaxZ + 0.02);
  batch.addBox(0.08, basinWallH, poolL + 0.08, basinWallMat, poolMinX - 0.02, basinFloorY + basinWallH * 0.5, poolCZ);
  batch.addBox(0.08, basinWallH, poolL + 0.08, basinWallMat, poolMaxX + 0.02, basinFloorY + basinWallH * 0.5, poolCZ);

  const poolFloorMesh = new THREE.Mesh(new THREE.PlaneGeometry(poolW, poolL), poolWaterMat);
  poolFloorMesh.rotation.x = -Math.PI * 0.5;
  poolFloorMesh.position.set(poolCX, basinFloorY + 0.015, poolCZ);
  poolFloorMesh.receiveShadow = true;
  group.add(poolFloorMesh);

  // Crisp white anti-slip coping rim + blue overflow gutter around water basin
  batch.addBox(poolW + 0.46, 0.08, 0.24, frameWhiteMat, poolCX, deckTopY + 0.04, poolMinZ - 0.12);
  batch.addBox(poolW + 0.46, 0.08, 0.24, frameWhiteMat, poolCX, deckTopY + 0.04, poolMaxZ + 0.12);
  batch.addBox(0.24, 0.08, poolL + 0.46, frameWhiteMat, poolMinX - 0.12, deckTopY + 0.04, poolCZ);
  batch.addBox(0.24, 0.08, poolL + 0.46, frameWhiteMat, poolMaxX + 0.12, deckTopY + 0.04, poolCZ);

  // Animated crystal-clear swimming pool water surface with real-time wave ripples & dancing caustics
  const poolSurfaceMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(poolW, poolL, 20, 36),
    mats.poolWater()
  );
  poolSurfaceMesh.rotation.x = -Math.PI * 0.5;
  poolSurfaceMesh.position.set(poolCX, deckTopY - 0.045, poolCZ);
  poolSurfaceMesh.renderOrder = 1;
  group.add(poolSurfaceMesh);

  // Floating colorful swimming lane divider ropes (white/red/blue buoys across pool length)
  const buoyWhiteMat = mats.toon('#f5f7fa', 'poolBuoyW');
  const buoyRedMat = mats.toon('#e04b4b', 'poolBuoyR');
  const buoyBlueMat = mats.toon('#2d7ec8', 'poolBuoyB');
  for (const laneX of [poolCX - 1.15, poolCX, poolCX + 1.15]) {
    batch.addCylinder(0.012, 0.012, poolL - 0.16, 5, buoyWhiteMat, laneX, deckTopY - 0.03, poolCZ, Math.PI * 0.5, 0, 0);
    for (let bi = 0; bi < 16; bi++) {
      const bz = poolMinZ + 0.35 + (bi / 15) * (poolL - 0.7);
      const bMat = bi < 3 || bi > 12 ? buoyRedMat : bi % 2 === 0 ? buoyWhiteMat : buoyBlueMat;
      batch.addCylinder(0.045, 0.045, 0.16, 6, bMat, laneX, deckTopY - 0.03, bz, Math.PI * 0.5, 0, 0);
    }
  }

  // Starting blocks along north pool coping
  for (const bx of [poolCX - 1.72, poolCX - 0.58, poolCX + 0.58, poolCX + 1.72]) {
    batch.addBox(0.42, 0.24, 0.42, wallTrimMat, bx, deckTopY + 0.14, poolMinZ - 0.32, 0, 0, 0, true);
    batch.addBox(0.46, 0.06, 0.46, doorBlueMat, bx, deckTopY + 0.27, poolMinZ - 0.3, 0.12, 0, 0);
  }

  // Stainless steel curved entry handrails / ladders with rungs on south pool edge
  for (const lx of [poolCX - 1.25, poolCX + 1.25]) {
    const lz = poolMaxZ - 0.05;
    batch.addCylinder(0.032, 0.032, 1.02, 6, extChromeMat, lx - 0.24, deckTopY + 0.32, lz);
    batch.addCylinder(0.032, 0.032, 1.02, 6, extChromeMat, lx + 0.24, deckTopY + 0.32, lz);
    batch.addBox(0.52, 0.045, 0.045, extChromeMat, lx, deckTopY + 0.82, lz);
    batch.addBox(0.46, 0.035, 0.06, extChromeMat, lx, deckTopY + 0.06, lz);
    batch.addBox(0.46, 0.035, 0.06, extChromeMat, lx, deckTopY - 0.14, lz);
  }

  // Cream Plaster Pool Changing / Pump House right behind north end of pool
  const phX = poolCX;
  const phZ = poolCZ - poolL * 0.5 - 2.05;
  batch.addBox(5.4, 2.55, 2.6, wallCreamMat, phX, 1.38, phZ, 0, 0, 0, true);
  batch.addBox(5.75, 0.22, 2.95, roofSlabMat, phX, 2.72, phZ, 0, 0, 0, true);
  // Twin blue-grey locker room doors + transom window
  batch.addBox(0.95, 1.95, 0.08, poolHouseDoorMat, phX - 1.0, 1.08, phZ + 1.32);
  batch.addBox(0.95, 1.95, 0.08, poolHouseDoorMat, phX + 1.0, 1.08, phZ + 1.32);
  addExteriorWindowBay(phX, 1.9, phZ + 1.3, 1.2, 0.46, 1, { panes: 2, curtains: false, sill: false });
  localColliders.push({
    minX: phX - 2.75,
    maxX: phX + 2.75,
    minY: 0,
    maxY: 2.9,
    minZ: phZ - 1.4,
    maxZ: phZ + 1.4,
  });

  // Detailed Galvanized Chain-Link Safety Fence + Concrete Base Curb + SOLID COLLIDERS around ALL 4 pool sides!
  const pfMinX = poolCX - 3.55;
  const pfMaxX = poolCX + 3.55;
  const pfMinZ = phZ - 1.35;
  const pfMaxZ = poolCZ + poolL * 0.5 + 1.45;
  const pfSpanZ = pfMaxZ - pfMinZ;
  const pfSpanX = pfMaxX - pfMinX;
  const pfMidZ = (pfMinZ + pfMaxZ) * 0.5;
  const poolCurbMat = mats.detailedConcrete('#c2bfb7', 2);

  // Concrete base curb around West, East, South & North wings
  batch.addBox(0.22, 0.3, pfSpanZ, poolCurbMat, pfMinX, 0.15, pfMidZ, 0, 0, 0, true);
  batch.addBox(0.22, 0.3, pfSpanZ, poolCurbMat, pfMaxX, 0.15, pfMidZ, 0, 0, 0, true);
  batch.addBox(pfSpanX + 0.22, 0.3, 0.22, poolCurbMat, poolCX, 0.15, pfMaxZ, 0, 0, 0, true);
  batch.addBox(pfSpanX + 0.22, 0.3, 0.22, poolCurbMat, poolCX, 0.15, pfMinZ, 0, 0, 0, true);

  // Vertical steel posts around West, East & South
  for (let z = pfMinZ; z <= pfMaxZ + 0.1; z += 2.25) {
    const pz = Math.min(z, pfMaxZ);
    batch.addCylinder(0.042, 0.046, 2.22, 6, metalRailMat, pfMinX, 1.11, pz, 0, 0, 0, true);
    batch.addCylinder(0.042, 0.046, 2.22, 6, metalRailMat, pfMaxX, 1.11, pz, 0, 0, 0, true);
  }
  for (let x = pfMinX + 1.8; x < pfMaxX - 0.5; x += 1.75) {
    batch.addCylinder(0.042, 0.046, 2.22, 6, metalRailMat, x, 1.11, pfMaxZ, 0, 0, 0, true);
  }

  // Horizontal top, mid, bottom steel rails on all fenced sides
  for (const ry of [0.34, 1.24, 2.16]) {
    batch.addBox(0.055, 0.055, pfSpanZ, metalRailMat, pfMinX, ry, pfMidZ);
    batch.addBox(0.055, 0.055, pfSpanZ, metalRailMat, pfMaxX, ry, pfMidZ);
    batch.addBox(pfSpanX, 0.055, 0.055, metalRailMat, poolCX, ry, pfMaxZ);
  }

  // Galvanized diamond chain-link mesh panels around West, East, South & North flanks
  const addPoolFenceMesh = (w: number, h: number, x: number, y: number, z: number, rotY: number) => {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      mats.chainLinkFence(Math.max(1, Math.round(w * 0.72)), Math.max(1, Math.round(h * 0.72)))
    );
    m.rotation.y = rotY;
    m.position.set(x, y, z);
    m.userData.__skipAnimeOutline = true;
    group.add(m);
  };
  addPoolFenceMesh(pfSpanZ, 1.82, pfMinX, 1.25, pfMidZ, Math.PI * 0.5);
  addPoolFenceMesh(pfSpanZ, 1.82, pfMaxX, 1.25, pfMidZ, Math.PI * 0.5);
  addPoolFenceMesh(pfSpanX, 1.82, poolCX, 1.25, pfMaxZ, 0);
  // Short north wings closing gaps between pool house & side fences
  const northWingW = Math.max(0.4, (pfSpanX - 5.4) * 0.5);
  addPoolFenceMesh(northWingW, 1.82, pfMinX + northWingW * 0.5, 1.25, pfMinZ, 0);
  addPoolFenceMesh(northWingW, 1.82, pfMaxX - northWingW * 0.5, 1.25, pfMinZ, 0);

  // SOLID impenetrable boundary colliders on ALL 4 pool fence sides (player can NEVER walk through!)
  localColliders.push(
    { minX: pfMinX - 0.24, maxX: pfMinX + 0.24, minY: 0, maxY: 2.4, minZ: pfMinZ - 0.1, maxZ: pfMaxZ + 0.1, label: 'pool_fence_w' },
    { minX: pfMaxX - 0.24, maxX: pfMaxX + 0.24, minY: 0, maxY: 2.4, minZ: pfMinZ - 0.1, maxZ: pfMaxZ + 0.1, label: 'pool_fence_e' },
    { minX: pfMinX - 0.1, maxX: pfMaxX + 0.1, minY: 0, maxY: 2.4, minZ: pfMaxZ - 0.24, maxZ: pfMaxZ + 0.24, label: 'pool_fence_s' },
    { minX: pfMinX - 0.1, maxX: pfMaxX + 0.1, minY: 0, maxY: 2.4, minZ: pfMinZ - 0.24, maxZ: pfMinZ + 0.24, label: 'pool_fence_n' }
  );

  // =========================================================================
  // 3. PERIMETER WALL, MAIN GATE WITH PILLARS, IRON LEAVES & ZEBRA CROSSWALK
  // =========================================================================
  const wallBatch = new GeometryBatcher();
  addCompoundPerimeter(wallBatch, mats, {
    cx: 0,
    cz: 0,
    w: cw,
    d: cd,
    height: 1.85,
    gateSide: 'pz',
    gateOffset: gateLocalX,
    gateWidth: 4.8,
    style: 'block',
    ironGate: false,
    addMailbox: false,
    colliders: localColliders,
  });

  // Main Gate Twin Beveled Stone Pillars (matching Main Gate reference!)
  for (const side of [-1, 1]) {
    const px = gateLocalX + side * 2.65;
    wallBatch.addBox(0.68, 2.38, 0.68, stoneStepMat, px, 1.19, gateLocalZ, 0, 0, 0, true);
    wallBatch.addBox(0.8, 0.16, 0.8, wallTrimMat, px, 2.42, gateLocalZ, 0, 0, 0, true);
    wallBatch.addBox(0.76, 0.18, 0.76, wallTrimMat, px, 0.09, gateLocalZ);
  }
  const wallMeshGroup = wallBatch.build(mats, true, true);
  wallMeshGroup.userData.subLayer = 'walls';
  group.add(wallMeshGroup);

  // School Nameplate Plaque mounted cleanly on the right gate pillar
  if (tex.schoolPlaque) {
    const plaque = new THREE.Mesh(
      new THREE.PlaneGeometry(0.46, 0.92),
      new THREE.MeshBasicMaterial({ map: tex.schoolPlaque })
    );
    plaque.position.set(gateLocalX + 2.65, 1.38, gateLocalZ + 0.36);
    group.add(plaque);
  }

  // Interactive Hinged Wrought-Iron Vertical-Bar Gate Leaves (default open for clean walkable entry)
  let gateOpen = true;
  let gateSwing = 1.38;
  const gateBarGeo = new THREE.BoxGeometry(0.055, 1.48, 0.055);
  const gateRailGeo = new THREE.BoxGeometry(2.12, 0.08, 0.07);
  const buildGateLeaf = (dir: 1 | -1): THREE.Group => {
    const pivot = new THREE.Group();
    const topRail = new THREE.Mesh(gateRailGeo, darkIronMat);
    topRail.position.set(dir * 1.06, 1.62, 0);
    pivot.add(topRail);
    const midRail = new THREE.Mesh(gateRailGeo, darkIronMat);
    midRail.position.set(dir * 1.06, 0.92, 0);
    pivot.add(midRail);
    const botRail = new THREE.Mesh(gateRailGeo, darkIronMat);
    botRail.position.set(dir * 1.06, 0.24, 0);
    pivot.add(botRail);
    for (let i = 0; i <= 8; i++) {
      const bar = new THREE.Mesh(gateBarGeo, darkIronMat);
      bar.position.set(dir * (0.1 + i * 0.24), 0.93, 0);
      pivot.add(bar);
    }
    return pivot;
  };
  const leftGatePivot = buildGateLeaf(1);
  leftGatePivot.position.set(gateLocalX - 2.34, 0, gateLocalZ - 0.08);
  leftGatePivot.rotation.y = gateSwing;
  group.add(leftGatePivot);

  const rightGatePivot = buildGateLeaf(-1);
  rightGatePivot.position.set(gateLocalX + 2.34, 0, gateLocalZ - 0.08);
  rightGatePivot.rotation.y = -gateSwing;
  group.add(rightGatePivot);

  // White Zebra Pedestrian Crosswalk outside the Main Gate (matching Top View map!)
  for (let s = 0; s < 5; s++) {
    batch.addBox(0.55, 0.016, 2.2, chalkLineMat, gateLocalX - 1.9 + s * 0.95, 0.025, gateLocalZ + 1.6);
  }

  // =========================================================================
  // 4. 3-STOREY MAIN SCHOOL BUILDING + CENTRAL 4-STOREY CLOCK TOWER
  //    (Matched to Top-Left Front Elevation & Top View Map!)
  // =========================================================================
  const bW = 35.4;
  const bD = 9.4;
  const floorH = 3.5;
  const bH = floorH * 3; // 10.5 m exact 3 floors
  const plinthH = 0.55;
  const bZ = -cd * 0.5 + bD * 0.5 + 1.25; // -8.55 (leaves green garden strip behind building)
  const roofY = plinthH + bH; // 11.05

  // Main concrete base plinth & 3-storey cream building volume
  batch.addBox(bW + 0.5, plinthH, bD + 0.5, stoneStepMat, 0, plinthH * 0.5, bZ, 0, 0, 0, true);
  batch.addBox(bW, bH, bD, wallCreamMat, 0, plinthH + bH * 0.5, bZ, 0, 0, 0, true);

  // Crisp horizontal stringcourse floor ledges (between 1F/2F, 2F/3F, and roof cornice)
  for (let f = 1; f <= 3; f++) {
    const ly = plinthH + f * floorH;
    batch.addBox(bW + 0.36, 0.24, bD + 0.36, wallTrimMat, 0, ly, bZ, 0, 0, 0, true);
  }

  // Flat Roof Slab + Cream Concrete Parapet + Continuous Metallic Rooftop Safety Fence!
  batch.addBox(bW + 0.2, 0.16, bD + 0.2, roofSlabMat, 0, roofY + 0.08, bZ);
  batch.addBox(bW + 0.34, 0.62, 0.28, wallCreamMat, 0, roofY + 0.36, bZ + bD * 0.5, 0, 0, 0, true);
  batch.addBox(bW + 0.34, 0.62, 0.28, wallCreamMat, 0, roofY + 0.36, bZ - bD * 0.5, 0, 0, 0, true);
  batch.addBox(0.28, 0.62, bD + 0.34, wallCreamMat, -bW * 0.5, roofY + 0.36, bZ, 0, 0, 0, true);
  batch.addBox(0.28, 0.62, bD + 0.34, wallCreamMat, bW * 0.5, roofY + 0.36, bZ, 0, 0, 0, true);

  // Rooftop perimeter metal safety railing (seen clearly along top of both wings in reference!)
  const railBaseY = roofY + 0.66;
  const railTopY = railBaseY + 0.95;
  for (const side of [-1, 1]) {
    const rxStart = side * 3.2;
    const rxEnd = side * (bW * 0.5 - 0.15);
    const wingLen = Math.abs(rxEnd - rxStart);
    const wingMidX = (rxStart + rxEnd) * 0.5;
    for (const rz of [bZ + bD * 0.5 - 0.08, bZ - bD * 0.5 + 0.08]) {
      batch.addBox(wingLen, 0.055, 0.055, metalRailMat, wingMidX, railTopY, rz);
      batch.addBox(wingLen, 0.04, 0.04, metalRailMat, wingMidX, railBaseY + 0.48, rz);
      const posts = 8;
      for (let p = 0; p <= posts; p++) {
        const px = rxStart + (rxEnd - rxStart) * (p / posts);
        batch.addBox(0.045, 0.98, 0.045, metalRailMat, px, railBaseY + 0.49, rz);
      }
    }
  }
  // End rooftop rails
  for (const side of [-1, 1]) {
    const ex = side * (bW * 0.5 - 0.08);
    batch.addBox(0.055, 0.055, bD, metalRailMat, ex, railTopY, bZ);
    batch.addBox(0.04, 0.04, bD, metalRailMat, ex, railBaseY + 0.48, bZ);
  }

  // --- CENTRAL PROJECTING 4-STOREY CLOCK TOWER (Clean Japanese School Design!) ---
  const towerW = 5.4;
  const towerD = 6.2;
  const towerH = bH + 3.9; // rises one storey cleanly above the 3F roof
  const towerZ = bZ + bD * 0.5 - towerD * 0.5 + 1.15;
  const towerFrontZ = towerZ + towerD * 0.5;

  batch.addBox(towerW, towerH, towerD, wallCreamMat, 0, plinthH + towerH * 0.5, towerZ, 0, 0, 0, true);
  // Subtle corner pilasters on clock tower
  for (const sx of [-1, 1]) {
    batch.addBox(0.38, towerH, 0.34, wallTrimMat, sx * (towerW * 0.5 - 0.16), plinthH + towerH * 0.5, towerFrontZ + 0.02);
  }
  // Clean stepped crown cornice at top of clock tower (matching top-left reference!)
  const towerTopY = plinthH + towerH;
  batch.addBox(towerW + 0.46, 0.32, towerD + 0.46, wallTrimMat, 0, towerTopY + 0.16, towerZ, 0, 0, 0, true);
  batch.addBox(towerW - 0.4, 0.38, towerD - 0.4, wallCreamMat, 0, towerTopY + 0.46, towerZ, 0, 0, 0, true);
  batch.addBox(towerW - 0.1, 0.14, towerD - 0.1, wallTrimMat, 0, towerTopY + 0.68, towerZ);

  // Large Iconic Round Clock on Upper Tower Face + Animated Hands
  const clockY = towerTopY - 1.58;
  const clockZ = towerFrontZ + 0.12;
  // Dark slate outer frame bezel
  const clockRim = new THREE.Mesh(
    new THREE.CylinderGeometry(1.48, 1.48, 0.14, 28),
    darkIronMat
  );
  clockRim.rotation.x = Math.PI * 0.5;
  clockRim.position.set(0, clockY, clockZ - 0.04);
  group.add(clockRim);

  const clockDisc = new THREE.Mesh(
    new THREE.CircleGeometry(1.36, 28),
    tex.clockFace ? new THREE.MeshBasicMaterial({ map: tex.clockFace }) : mats.clockFace()
  );
  clockDisc.position.set(0, clockY, clockZ + 0.04);
  group.add(clockDisc);

  const hourHandPivot = new THREE.Group();
  hourHandPivot.position.set(0, clockY, clockZ + 0.07);
  const hourHand = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.72, 0.04), darkIronMat);
  hourHand.position.y = 0.28;
  hourHandPivot.add(hourHand);
  hourHandPivot.rotation.z = -Math.PI * 0.35;
  group.add(hourHandPivot);

  const minHandPivot = new THREE.Group();
  minHandPivot.position.set(0, clockY, clockZ + 0.09);
  const minHand = new THREE.Mesh(new THREE.BoxGeometry(0.075, 1.04, 0.04), darkIronMat);
  minHand.position.y = 0.44;
  minHandPivot.add(minHand);
  minHandPivot.rotation.z = Math.PI * 0.15;
  group.add(minHandPivot);

  // Clock Tower 2F & 3F Centered Staircase Recessed 3D Window Bays
  for (let floor = 1; floor <= 2; floor++) {
    const wy = plinthH + floor * floorH + 1.85;
    addExteriorWindowBay(0, wy, towerFrontZ, 2.55, 1.98, 1, {
      panes: 3,
      curtains: false,
      sill: true,
      lintel: true,
    });
  }

  // --- GRAND FRONT ENTRANCE CANOPY PORTICO + 4 WIDE STONE STEPS + TWIN REALISTIC GLAZED DOORS ---
  const porticoW = 8.4;
  const porticoD = 2.4;
  const porticoTopY = plinthH + 3.25;
  // Flat overhanging cream concrete canopy with crisp fascia edge
  batch.addBox(porticoW, 0.42, porticoD, wallCreamMat, 0, porticoTopY, towerFrontZ + porticoD * 0.5, 0, 0, 0, true);
  batch.addBox(porticoW + 0.2, 0.12, porticoD + 0.2, wallTrimMat, 0, porticoTopY + 0.22, towerFrontZ + porticoD * 0.5);
  // 4 clean square portico columns
  for (const cx of [-3.75, -1.95, 1.95, 3.75]) {
    batch.addBox(0.32, 3.18, 0.32, wallCreamMat, cx, plinthH + 1.56, towerFrontZ + porticoD - 0.24);
  }
  // 4 Wide Graduated Pale-Grey Stone Entrance Steps leading up to doors
  for (let st = 0; st < 4; st++) {
    const stepH = (plinthH / 4) * (4 - st);
    const stepD = 1.15 + st * 0.42;
    batch.addBox(6.8 + st * 0.32, stepH, stepD, stoneStepMat, 0, stepH * 0.5, towerFrontZ + 0.72 + st * 0.21);
  }
  // Twin Dark-Blue Framed Glass Double Entrance Doors with Warm Lit Lobby Interior Depth + Chrome Push Bars!
  batch.addBox(3.68, 2.6, 0.14, doorBlueMat, 0, plinthH + 1.3, towerFrontZ + 0.04);
  batch.addBox(3.2, 2.25, 0.04, extInteriorWarmMat, 0, plinthH + 1.35, towerFrontZ + 0.11);
  // Center double-door stile & chrome push handles
  batch.addBox(0.11, 2.52, 0.16, doorBlueMat, 0, plinthH + 1.28, towerFrontZ + 0.12);
  batch.addBox(0.055, 0.48, 0.08, extChromeMat, -0.22, plinthH + 1.15, towerFrontZ + 0.21);
  batch.addBox(0.055, 0.48, 0.08, extChromeMat, 0.22, plinthH + 1.15, towerFrontZ + 0.21);
  for (const dx of [-0.84, 0.84]) {
    const dGlass = new THREE.Mesh(new THREE.PlaneGeometry(1.38, 1.95), extGlassMat);
    dGlass.position.set(dx, plinthH + 1.38, towerFrontZ + 0.165);
    dGlass.renderOrder = 2;
    dGlass.userData.__skipAnimeOutline = true;
    group.add(dGlass);
    batch.addBox(1.42, 0.05, 0.06, extAlumFrameMat, dx, plinthH + 1.95, towerFrontZ + 0.165);
  }
  // Neat row of 6 pairs of indoor shoes tucked neatly beside the portico edge (for C3_6 beat!)
  const shoeWhiteMat = mats.toon('#f2f4f7', 'schoolShoeWhiteRef');
  const shoeToeMat = mats.toon('#2d5fa8', 'schoolShoeToeRef');
  for (let p = 0; p < 6; p++) {
    const px = -3.35 + p * 0.34;
    batch.addBox(0.09, 0.06, 0.21, shoeWhiteMat, px, plinthH + 0.03, towerFrontZ + 0.58);
    batch.addBox(0.085, 0.045, 0.07, shoeToeMat, px, plinthH + 0.035, towerFrontZ + 0.66);
  }

  // --- SYMMETRICAL MULTI-BAY RECESSED 3D REALISTIC WINDOW BANDS + PILASTERS (BOTH WINGS, 3 FLOORS!) ---
  const baysPerWing = 5;
  const wingInnerX = towerW * 0.5 + 0.45; // 3.15
  const wingOuterX = bW * 0.5 - 0.55; // 17.15
  const baySpan = (wingOuterX - wingInnerX) / baysPerWing; // 2.8 m per bay
  const winW = baySpan - 0.42; // 2.38 m wide window per bay
  const winH = 1.92;

  for (const side of [-1, 1]) {
    // Rhythmic vertical pilasters framing every window bay on front & rear facades
    for (let b = 0; b <= baysPerWing; b++) {
      const px = side * (wingInnerX + b * baySpan);
      batch.addBox(0.32, bH, 0.22, wallTrimMat, px, plinthH + bH * 0.5, bZ + bD * 0.5 + 0.04);
      batch.addBox(0.32, bH, 0.22, wallTrimMat, px, plinthH + bH * 0.5, bZ - bD * 0.5 - 0.04);
    }
    // 3 floors x 5 recessed 3D window bays per wing (Front + Rear)
    for (let floor = 0; floor < 3; floor++) {
      const wy = plinthH + floor * floorH + 1.88;
      for (let b = 0; b < baysPerWing; b++) {
        const wx = side * (wingInnerX + (b + 0.5) * baySpan);
        addExteriorWindowBay(wx, wy, bZ + bD * 0.5, winW, winH, 1, {
          panes: 3,
          curtains: true,
          sill: true,
        });
        addExteriorWindowBay(wx, wy, bZ - bD * 0.5, winW, winH, -1, {
          panes: 3,
          curtains: true,
          sill: true,
        });
      }
    }
  }

  // Main building solid collider (leaves front portico steps walkable!)
  localColliders.push({
    minX: -bW * 0.5,
    maxX: bW * 0.5,
    minY: 0,
    maxY: towerTopY + 1.0,
    minZ: bZ - bD * 0.5,
    maxZ: towerFrontZ + 0.1,
  });

  // =========================================================================
  // 5. CAMPUS GARDENS, FLANKING HEDGES, REALISTIC LEAFY TREES & WEST GARDEN SWING
  // =========================================================================
  const campusCanopyGeo = createBotanicalLeafClusterGeometry();
  const addCampusTree = (x: number, z: number, scale = 1.0, idx = 0) => {
    const h = 3.8 * scale;
    const isSakura = idx % 3 === 0;
    const isMaple = idx % 3 === 2;
    const bMat = isSakura ? cherryTrunkMat : trunkMat;
    const cMatMid = isSakura ? foliageSakuraMat : isMaple ? foliageMapleMat : foliageMidMat;
    const cMatSun = isSakura ? foliageSakuraMat : isMaple ? foliageMapleMat : foliageLightMat;

    // Tapered matte fissured-bark trunk + 4 forked limbs
    batch.addCylinder(0.14 * scale, 0.25 * scale, h * 0.56, 9, bMat, x, h * 0.28, z);
    for (let bi = 0; bi < 4; bi++) {
      const a = bi * 1.57 + idx * 0.7;
      const tilt = 0.68 + (bi % 2) * 0.14;
      const bLen = 1.05 * scale;
      batch.addCylinder(
        0.05 * scale,
        0.1 * scale,
        bLen,
        7,
        bMat,
        x + Math.cos(a) * 0.34 * scale,
        h * 0.52 + Math.cos(tilt) * bLen * 0.42,
        z + Math.sin(a) * 0.34 * scale,
        Math.sin(a) * tilt,
        a,
        -Math.cos(a) * tilt
      );
    }

    // Layered curved alpha-cutout botanical leaf clusters (ZERO Minecraft boxes!)
    const offsets: Array<[number, number, number, number, THREE.Material]> = [
      [0, h * 0.74, 0, 1.28, cMatMid],
      [0.68 * scale, h * 0.84, 0.32 * scale, 1.02, cMatSun],
      [-0.64 * scale, h * 0.80, -0.36 * scale, 1.04, cMatMid],
      [0.22 * scale, h * 0.98, -0.45 * scale, 0.92, cMatSun],
      [-0.28 * scale, h * 0.92, 0.54 * scale, 0.96, cMatSun],
    ];
    for (let k = 0; k < offsets.length; k++) {
      const [ox, oy, oz, rad, mat] = offsets[k];
      const m = new THREE.Mesh(campusCanopyGeo, mat);
      m.position.set(x + ox, oy, z + oz);
      m.scale.set(rad * scale, rad * 0.84 * scale, rad * scale);
      m.rotation.y = idx * 1.3 + k * 1.1;
      m.castShadow = true;
      m.receiveShadow = true;
      m.userData.__skipAnimeOutline = true;
      group.add(m);
    }
  };

  // Sculpted hedges & lush realistic trees framing building wings, west garden, and perimeter
  batch.addBox(12.2, 0.72, 0.7, mats.toon('#478038', 'schoolCampusHedgeRef'), -10.4, 0.4, -3.5);
  batch.addBox(12.2, 0.72, 0.7, mats.toon('#478038', 'schoolCampusHedgeRef'), 10.4, 0.4, -3.5);
  batch.addBox(1.2, 0.45, 11.5, lawnDarkMat, -19.5, 0.24, 6.2);

  // Perimeter & courtyard trees (verified clear of building walls, pool fence, walkways & main gate!)
  const treeSpots: Array<[number, number, number]> = [
    [-19.2, -9.0, 1.10],
    [-19.2, -2.6, 1.02],
    [-19.2, 2.2, 0.95],
    [-19.2, 11.4, 1.10],
    [-15.8, 12.2, 0.94],
    [-11.4, 12.2, 0.94],
    [10.2, 12.2, 0.96],
    [19.5, -11.4, 1.04],
    [19.5, -5.2, 0.98],
  ];
  treeSpots.forEach(([tx, tz, ts], idx) => {
    addCampusTree(tx, tz, ts, idx);
  });
  void hedgeMat;

  // Gently Moving Swing tucked cleanly in the West Garden Nook (keeps C3_6 beat intact without cluttering field!)
  const swX = -19.0;
  const swZ = 6.8;
  const swingBlue = mats.toon('#5d8eb8', 'schoolSwingBlueRef');
  batch.addCylinder(0.045, 0.045, 2.9, 6, swingBlue, swX - 0.55, 1.42, swZ - 1.1, 0, 0, -0.2);
  batch.addCylinder(0.045, 0.045, 2.9, 6, swingBlue, swX + 0.55, 1.42, swZ - 1.1, 0, 0, 0.2);
  batch.addCylinder(0.045, 0.045, 2.9, 6, swingBlue, swX - 0.55, 1.42, swZ + 1.1, 0, 0, -0.2);
  batch.addCylinder(0.045, 0.045, 2.9, 6, swingBlue, swX + 0.55, 1.42, swZ + 1.1, 0, 0, 0.2);
  batch.addCylinder(0.05, 0.05, 2.35, 6, swingBlue, swX, 2.8, swZ, Math.PI * 0.5, 0, 0);

  const movingSwingPivot = new THREE.Group();
  movingSwingPivot.position.set(swX, 2.78, swZ);
  const seatMesh = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.06, 0.48), woodMat);
  seatMesh.position.set(0, -2.1, 0);
  movingSwingPivot.add(seatMesh);
  for (const cz of [-0.18, 0.18]) {
    const chain = new THREE.Mesh(new THREE.BoxGeometry(0.024, 2.1, 0.024), metalRailMat);
    chain.position.set(0, -1.05, cz);
    movingSwingPivot.add(chain);
  }
  group.add(movingSwingPivot);

  group.add(batch.build(mats, true, true));
  applyAnimeCelShadingToSubtree(group, undefined, { addOutlines: true });

  return {
    group,
    localColliders,
    update: (dt: number, elapsed: number) => {
      // Gentle eerie swing sway
      movingSwingPivot.rotation.z = Math.sin(elapsed * 1.65) * 0.22;
      // Smooth clock hands
      minHandPivot.rotation.z = -elapsed * 0.04;
      hourHandPivot.rotation.z = -Math.PI * 0.35 - elapsed * 0.0033;
      // Smooth wrought-iron gate swing
      const targetSwing = gateOpen ? 1.38 : 0.0;
      gateSwing += (targetSwing - gateSwing) * Math.min(1, dt * 6.0);
      leftGatePivot.rotation.y = gateSwing;
      rightGatePivot.rotation.y = -gateSwing;
    },
    getGateWorldPos: () => {
      group.updateMatrixWorld(true);
      return group.localToWorld(new THREE.Vector3(gateLocalX, 1.15, gateLocalZ));
    },
    getFrontDoorWorldPos: () => {
      group.updateMatrixWorld(true);
      return group.localToWorld(new THREE.Vector3(0, 1.25, towerFrontZ + 1.55));
    },
    toggleGate: () => {
      gateOpen = !gateOpen;
      return gateOpen;
    },
    isGateOpen: () => gateOpen,
    getCompareRefCameraPose: (worldOrigin?: THREE.Vector3) => {
      const o = worldOrigin ?? group.getWorldPosition(new THREE.Vector3());
      const position = new THREE.Vector3(o.x, o.y + 6.2, o.z + 25.5);
      return {
        position,
        pos: position,
        lookAt: new THREE.Vector3(o.x, o.y + 6.5, o.z - 8.5),
        fov: 48,
      };
    },
    dispose: () => {
      tex.dispose();
      gateBarGeo.dispose();
      gateRailGeo.dispose();
      extGlassMat.dispose();
      extInteriorDarkMat.dispose();
      extInteriorWarmMat.dispose();
      extAlumFrameMat.dispose();
      extChromeMat.dispose();
      if (poolWaterMat instanceof THREE.MeshStandardMaterial) poolWaterMat.dispose();
    },
  };
}
