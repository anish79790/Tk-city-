import * as THREE from 'three';
import { ColliderBox, PALETTE, RoofType, createRng } from '../config';
import { MaterialLibrary } from '../materials';
import {
  GeometryBatcher,
  createGableRoofGeometry,
  createHipRoofGeometry,
} from './geometryUtils';
import { addCompoundPerimeter } from './wall';

export interface HouseParams {
  x: number;
  z: number;
  width: number;
  depth: number;
  floors: 1 | 2;
  roofType: RoofType;
  roofColor: string;
  wallColor: string;
  wallStyle?: 'plaster' | 'wood';
  rotationY?: number; // 0 = front faces +Z
  hasBalcony?: boolean;
  hasFuton?: boolean;
  hasChimney?: boolean;
  hasVerandaRoof?: boolean;
  hasSkylight?: boolean;
  trimColor?: string;
  compound?: {
    w: number;
    d: number;
    offsetX?: number;
    offsetZ?: number;
    wallHeight?: number;
    gateSide?: 'pz' | 'nz' | 'px' | 'nx';
    gateOffset?: number;
    gateWidth?: number;
    style?: 'block' | 'brick' | 'ashlar' | 'cobble' | 'iron_stone' | 'wood' | 'hedge';
    ironGate?: boolean;
    yardGround?: 'grass' | 'dirt' | 'concrete';
  };
  seed?: number;
  skipFrontWindowOnNegX?: boolean; // Used for Kaminari-san's separate named kaminariWindow
}

/**
 * Parametric Japanese suburban house builder.
 * Every house produces >= 25 distinct architectural sub-meshes (foundation, 1F/2F walls
 * with setbacks, eaves/fascia/ridge, gutters+downspouts, framed windows+sills+sunshades,
 * sliding glass veranda door, recessed front door+canopy+doorstep, nameplate, outdoor AC
 * compressor, utility meter box, 2F balcony+railing+optional futon, chimney/antenna, gate
 * & perimeter wall), all merged cleanly by material + thin BackSide anime outlines.
 */
export function buildHouse(
  params: HouseParams,
  mats: MaterialLibrary,
  colliders: ColliderBox[]
): THREE.Group {
  const {
    x,
    z,
    width,
    depth,
    floors,
    roofType,
    roofColor,
    wallColor,
    wallStyle = 'plaster',
    rotationY = 0,
    hasBalcony = floors === 2,
    hasFuton = false,
    hasChimney = false,
    hasVerandaRoof = false,
    hasSkylight = false,
    trimColor = PALETTE.woodTrim,
    compound,
    seed = 42,
    skipFrontWindowOnNegX = false,
  } = params;

  const rng = createRng(seed);
  const root = new THREE.Group();
  root.position.set(x, 0, z);

  const houseGroup = new THREE.Group();
  houseGroup.rotation.y = rotationY;

  const batch = new GeometryBatcher();

  // +11% taller authentic Japanese 2-story proportions for cinematic street POV
  const floorH = 3.34;
  const foundH = 0.44;
  const f1H = floorH;
  const f2H = floors === 2 ? floorH : 0;
  const wallTopY = foundH + f1H + f2H;

  const wallMat = wallStyle === 'wood' ? mats.woodSlats(wallColor) : mats.plasterWall(wallColor);
  const roofMat = mats.roofTiles(roofColor);
  const foundMat = mats.detailedConcrete('#a19e99', 2);
  const darkFrameMat = mats.toon(trimColor, 'trim');
  const glassMat = mats.windowGlass(PALETTE.windowGlass);
  const metalMat = mats.toon('#6d747d', 'gutterMetal');
  const alumMat = mats.toon('#b4bcc4', 'alumSash');
  const doorMat = mats.toon(wallStyle === 'wood' ? '#583b26' : '#7b5336', 'frontDoor');
  const acBodyMat = mats.toon('#e5e4dd', 'acUnitBody');
  const acCapMat = mats.toon('#d8d8d0', 'acUnitCap');
  const acFrontMat = mats.acUnitFront();
  const ductMat = mats.toon('#dedad0', 'acSlimDuct');
  const darkMat = mats.toon('#34383e', 'darkDetail');
  const brassMat = mats.toon('#c49b4a', 'brassHardware');
  const tileStepMat = mats.toon('#7f695b', 'genkanTile');
  const shutterMat = mats.toon('#6f7479', 'tobukuroShutter');
  const lanternGlowMat = mats.emissive('#ffebb3', 0.45);

  // 1. Concrete Foundation Strip (基礎) + Metal Base Drip Flashing (水切り) + Air Vent Grilles (床下換気口)
  batch.addBox(width + 0.14, foundH, depth + 0.14, foundMat, 0, foundH * 0.5, 0, 0, 0, 0, true);
  // Crisp galvanized metal mizukiri drip flashing separating foundation from wall siding
  batch.addBox(width + 0.18, 0.045, depth + 0.18, metalMat, 0, foundH + 0.015, 0);
  // Under-floor concrete ventilation grilles on front, back, and sides
  for (const vx of [-width * 0.34, 0, width * 0.34]) {
    // Front & Back vents
    batch.addBox(0.46, 0.17, 0.03, darkMat, vx, foundH * 0.56, depth * 0.5 + 0.075);
    batch.addBox(0.5, 0.21, 0.02, metalMat, vx, foundH * 0.56, depth * 0.5 + 0.068);
    for (let s = -2; s <= 2; s++) {
      batch.addBox(0.022, 0.15, 0.035, alumMat, vx + s * 0.08, foundH * 0.56, depth * 0.5 + 0.082);
    }
    batch.addBox(0.46, 0.17, 0.03, darkMat, vx, foundH * 0.56, -depth * 0.5 - 0.075);
  }
  for (const vz of [-depth * 0.28, depth * 0.28]) {
    batch.addBox(0.03, 0.17, 0.46, darkMat, width * 0.5 + 0.075, foundH * 0.56, vz);
    batch.addBox(0.03, 0.17, 0.46, darkMat, -width * 0.5 - 0.075, foundH * 0.56, vz);
  }

  // 2. 1F Wall Volume
  batch.addBox(width, f1H, depth, wallMat, 0, foundH + f1H * 0.5, 0, 0, 0, 0, true);

  // Corner vertical trim boards (Japanese hashira / siding corner guards)
  const trimW = 0.12;
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      batch.addBox(
        trimW,
        f1H + (floors === 2 ? f2H : 0),
        trimW,
        darkFrameMat,
        sx * (width * 0.5 - 0.02),
        foundH + (f1H + f2H) * 0.5,
        sz * (depth * 0.5 - 0.02)
      );
    }
  }

  // Horizontal belt band (幕板) with metal drip cap between 1F and 2F
  if (floors === 2) {
    batch.addBox(width + 0.14, 0.17, depth + 0.14, darkFrameMat, 0, foundH + f1H, 0);
    batch.addBox(width + 0.18, 0.035, depth + 0.18, metalMat, 0, foundH + f1H + 0.095, 0);
  }

  // 3. 2F Wall Volume (slight realistic setback on front/side for architectural depth)
  const f2SetbackZ = floors === 2 && depth >= 6.4 ? 0.45 : 0;
  const f2W = width;
  const f2D = depth - f2SetbackZ;
  const f2Z = -f2SetbackZ * 0.5;
  if (floors === 2) {
    batch.addBox(f2W, f2H, f2D, wallMat, 0, foundH + f1H + f2H * 0.5, f2Z, 0, 0, 0, true);
    // Generous overhanging tiled skirt roof (下屋) over 1F front bump-out
    if (f2SetbackZ > 0.1 || hasVerandaRoof) {
      const leanD = Math.max(1.18, f2SetbackZ + 0.85);
      const leanW = width + 0.96;
      const leanZ = depth * 0.5 - leanD * 0.5 + 0.48;
      batch.addBox(leanW, 0.14, leanD, roofMat, 0, foundH + f1H + 0.08, leanZ, 0.24, 0, 0, true);
      batch.addBox(leanW - 0.08, 0.05, leanD - 0.08, mats.toon(PALETTE.woodMid, 'eavesSoffit'), 0, foundH + f1H + 0.01, leanZ, 0.24, 0, 0);
      batch.addBox(leanW, 0.11, 0.08, darkFrameMat, 0, foundH + f1H - 0.05, leanZ + leanD * 0.48);
      // Lower skirt eaves rain gutter
      batch.addCylinder(0.042, 0.042, leanW, 6, metalMat, 0, foundH + f1H - 0.09, leanZ + leanD * 0.52, 0, 0, Math.PI / 2);
    }
  }

  // 4. Roof Volume + Deep 0.85m Japanese Overhanging Eaves + Wooden Soffits + Fascia + Onigawara Ridge End-Caps
  const eaves = 0.85;
  const roofW = f2W + eaves * 2;
  const roofD = f2D + eaves * 2;
  const roofBaseY = wallTopY - 0.04;
  const roofH = roofType === 'flat' ? 0.62 : Math.min(3.05, Math.max(1.75, roofD * 0.31));
  const soffitWoodMat = mats.toon(PALETTE.woodMid, 'roofSoffitWood');

  if (roofType === 'gable') {
    batch.add(createGableRoofGeometry(roofW, roofH, roofD), roofMat, 0, roofBaseY, f2Z, 0, 0, 0, true);
    batch.addBox(roofW - 0.08, 0.08, roofD - 0.08, soffitWoodMat, 0, roofBaseY - 0.03, f2Z, 0, 0, 0, true);
    batch.addBox(roofW + 0.16, 0.2, 0.28, darkFrameMat, 0, roofBaseY + roofH + 0.04, f2Z, 0, 0, 0, true);
    // Sculpted ceramic onigawara ridge end caps on both gable ends
    batch.addBox(0.18, 0.34, 0.34, darkMat, -roofW * 0.5 - 0.06, roofBaseY + roofH + 0.1, f2Z);
    batch.addBox(0.18, 0.34, 0.34, darkMat, roofW * 0.5 + 0.06, roofBaseY + roofH + 0.1, f2Z);
    batch.addBox(roofW + 0.1, 0.15, 0.1, darkFrameMat, 0, roofBaseY - 0.01, f2Z + roofD * 0.5);
    batch.addBox(roofW + 0.1, 0.15, 0.1, darkFrameMat, 0, roofBaseY - 0.01, f2Z - roofD * 0.5);
  } else if (roofType === 'hip') {
    batch.add(createHipRoofGeometry(roofW, roofH, roofD, 0.5), roofMat, 0, roofBaseY, f2Z, 0, 0, 0, true);
    batch.addBox(roofW - 0.08, 0.08, roofD - 0.08, soffitWoodMat, 0, roofBaseY - 0.03, f2Z, 0, 0, 0, true);
    batch.addBox(roofW * 0.52, 0.2, 0.28, darkFrameMat, 0, roofBaseY + roofH + 0.04, f2Z, 0, 0, 0, true);
    batch.addBox(0.18, 0.32, 0.32, darkMat, -roofW * 0.26, roofBaseY + roofH + 0.1, f2Z);
    batch.addBox(0.18, 0.32, 0.32, darkMat, roofW * 0.26, roofBaseY + roofH + 0.1, f2Z);
    batch.addBox(roofW + 0.08, 0.14, 0.09, darkFrameMat, 0, roofBaseY - 0.01, f2Z + roofD * 0.5);
    batch.addBox(roofW + 0.08, 0.14, 0.09, darkFrameMat, 0, roofBaseY - 0.01, f2Z - roofD * 0.5);
  } else if (roofType === 'irimoya') {
    const skirtH = roofH * 0.48;
    const crownH = roofH * 0.62;
    batch.add(createHipRoofGeometry(roofW + 0.28, skirtH, roofD + 0.28, 0.68), roofMat, 0, roofBaseY, f2Z, 0, 0, 0, true);
    batch.addBox(roofW + 0.18, 0.08, roofD + 0.18, soffitWoodMat, 0, roofBaseY - 0.03, f2Z, 0, 0, 0, true);
    batch.add(createGableRoofGeometry(roofW * 0.74, crownH, roofD * 0.7), roofMat, 0, roofBaseY + skirtH * 0.85, f2Z, 0, 0, 0, true);
    batch.addBox(roofW * 0.78, 0.22, 0.28, darkFrameMat, 0, roofBaseY + skirtH * 0.85 + crownH + 0.04, f2Z, 0, 0, 0, true);
    batch.addBox(0.18, 0.34, 0.34, darkMat, -roofW * 0.38, roofBaseY + skirtH * 0.85 + crownH + 0.12, f2Z);
    batch.addBox(0.18, 0.34, 0.34, darkMat, roofW * 0.38, roofBaseY + skirtH * 0.85 + crownH + 0.12, f2Z);
  } else {
    batch.addBox(roofW, 0.28, roofD, roofMat, 0, roofBaseY + 0.2, f2Z, 0.07, 0, 0, true);
    batch.addBox(roofW - 0.12, 0.07, roofD - 0.12, soffitWoodMat, 0, roofBaseY + 0.04, f2Z, 0.07, 0, 0);
    batch.addBox(roofW + 0.06, 0.26, 0.14, darkFrameMat, 0, roofBaseY + 0.34, f2Z + roofD * 0.5 - 0.05);
    batch.addBox(roofW + 0.06, 0.26, 0.14, darkFrameMat, 0, roofBaseY + 0.34, f2Z - roofD * 0.5 + 0.05);
    batch.addBox(0.14, 0.26, roofD, darkFrameMat, -roofW * 0.5 + 0.05, roofBaseY + 0.34, f2Z);
    batch.addBox(0.14, 0.26, roofD, darkFrameMat, roofW * 0.5 - 0.05, roofBaseY + 0.34, f2Z);
  }

  // Optional Skylight (Dekisugi's modern roof)
  if (hasSkylight) {
    batch.addBox(2.2, 0.26, 1.5, darkFrameMat, 0.8, roofBaseY + 0.45, f2Z - 0.3, 0.07, 0, 0, true);
    batch.addBox(1.9, 0.28, 1.2, glassMat, 0.8, roofBaseY + 0.48, f2Z - 0.3, 0.07, 0, 0);
  }

  // 5. Rain Gutters (雨樋) + Collector Hoppers + Strapped Downspouts + Drainage Catch Basins (雨水桝)
  batch.addCylinder(0.055, 0.055, roofW, 6, metalMat, 0, roofBaseY - 0.05, f2Z + roofD * 0.5 + 0.04, 0, 0, Math.PI / 2);
  batch.addCylinder(0.055, 0.055, roofW, 6, metalMat, 0, roofBaseY - 0.05, f2Z - roofD * 0.5 - 0.04, 0, 0, Math.PI / 2);
  const pipeH = wallTopY - 0.14;
  const addDownspout = (px: number, pz: number, sideSignX: number) => {
    // Collector hopper box under eaves
    batch.addBox(0.14, 0.14, 0.14, metalMat, px, pipeH + 0.04, pz);
    // Vertical pipe
    batch.addCylinder(0.044, 0.044, pipeH, 8, metalMat, px, pipeH * 0.5 + 0.04, pz);
    // Horizontal wall mounting straps (デンデン) every 1.25m
    for (let sy = 0.8; sy < pipeH - 0.3; sy += 1.25) {
      batch.addBox(0.12, 0.04, 0.11, darkMat, px - sideSignX * 0.03, sy, pz);
    }
    // Bottom discharge elbow & concrete catch basin
    batch.addBox(0.16, 0.09, 0.1, metalMat, px + sideSignX * 0.05, 0.12, pz);
    batch.addBox(0.32, 0.08, 0.32, foundMat, px + sideSignX * 0.08, 0.04, pz);
    batch.addBox(0.24, 0.09, 0.24, darkMat, px + sideSignX * 0.08, 0.042, pz);
  };
  addDownspout(width * 0.5 + 0.075, depth * 0.5 - 0.18, 1);
  addDownspout(-width * 0.5 - 0.075, -depth * 0.5 + 0.18, -1);

  // Warm wooden casing & aluminum sash materials for authentic Japanese windows
  const woodWindowFrameMat = mats.toon('#8b6242', 'woodWinFrameBark');
  const woodWindowSillMat = mats.toon('#6f4c32', 'woodWinSillBark');
  const recessShadowMat = mats.toon('#2b2520', 'winRecessShadowBark');

  // Helper: authentic Japanese double-sliding window (アルミサッシ + 戸袋 storm shutter box + bracketed 庇 visor)
  const addWindow = (
    wx: number,
    wy: number,
    wz: number,
    w: number,
    h: number,
    rotY: number,
    withSunshade = true,
    withShutterBox = false
  ) => {
    const nx = Math.sin(rotY);
    const nz = Math.cos(rotY);
    const tx = Math.cos(rotY);
    const tz = -Math.sin(rotY);
    const jambThick = 0.085;
    const casingDepth = 0.19;
    const halfPaneW = w * 0.5;

    // Deep shadowed inner recess cavity
    batch.addBox(w + 0.04, h + 0.04, 0.025, recessShadowMat, wx + nx * 0.012, wy, wz + nz * 0.012, 0, rotY, 0);

    // Double-sliding overlapping sash panes (left pane slightly recessed, right pane slightly forward!)
    // Left sliding pane + slim aluminum sash perimeter
    const lx = wx + nx * 0.032 - tx * (halfPaneW * 0.5);
    const lz = wz + nz * 0.032 - tz * (halfPaneW * 0.5);
    batch.addBox(halfPaneW + 0.02, h - 0.04, 0.022, glassMat, lx, wy, lz, 0, rotY, 0);
    batch.addBox(halfPaneW + 0.02, 0.036, 0.036, alumMat, lx, wy + h * 0.5 - 0.025, lz, 0, rotY, 0);
    batch.addBox(halfPaneW + 0.02, 0.042, 0.036, alumMat, lx, wy - h * 0.5 + 0.025, lz, 0, rotY, 0);
    batch.addBox(0.034, h - 0.02, 0.036, alumMat, lx - tx * (halfPaneW * 0.5 - 0.015), wy, lz - tz * (halfPaneW * 0.5 - 0.015), 0, rotY, 0);

    // Right sliding pane + aluminum sash perimeter (overlaps left pane at center stile!)
    const rx = wx + nx * 0.056 + tx * (halfPaneW * 0.5);
    const rz = wz + nz * 0.056 + tz * (halfPaneW * 0.5);
    batch.addBox(halfPaneW + 0.02, h - 0.04, 0.022, glassMat, rx, wy, rz, 0, rotY, 0);
    batch.addBox(halfPaneW + 0.02, 0.036, 0.036, alumMat, rx, wy + h * 0.5 - 0.025, rz, 0, rotY, 0);
    batch.addBox(halfPaneW + 0.02, 0.042, 0.036, alumMat, rx, wy - h * 0.5 + 0.025, rz, 0, rotY, 0);
    batch.addBox(0.034, h - 0.02, 0.036, alumMat, rx + tx * (halfPaneW * 0.5 - 0.015), wy, rz + tz * (halfPaneW * 0.5 - 0.015), 0, rotY, 0);

    // Overlapping central meeting stile + tiny crescent sash lock latch (クレセント錠)
    batch.addBox(0.048, h - 0.02, 0.052, alumMat, wx + nx * 0.052, wy, wz + nz * 0.052, 0, rotY, 0);
    batch.addBox(0.028, 0.065, 0.028, darkMat, wx + nx * 0.072, wy - 0.04, wz + nz * 0.072, 0, rotY, 0);
    // Optional horizontal transom mullion on tall windows
    if (h >= 1.25) {
      batch.addBox(w - 0.03, 0.034, 0.044, alumMat, wx + nx * 0.054, wy + h * 0.24, wz + nz * 0.054, 0, rotY, 0);
    }

    // 4-sided protruding 3D wooden casing surround
    const jambCenterOut = casingDepth * 0.5;
    batch.addBox(
      jambThick,
      h + jambThick * 2,
      casingDepth,
      woodWindowFrameMat,
      wx + nx * jambCenterOut - tx * (w * 0.5 + jambThick * 0.5),
      wy,
      wz + nz * jambCenterOut - tz * (w * 0.5 + jambThick * 0.5),
      0,
      rotY,
      0,
      true
    );
    batch.addBox(
      jambThick,
      h + jambThick * 2,
      casingDepth,
      woodWindowFrameMat,
      wx + nx * jambCenterOut + tx * (w * 0.5 + jambThick * 0.5),
      wy,
      wz + nz * jambCenterOut + tz * (w * 0.5 + jambThick * 0.5),
      0,
      rotY,
      0,
      true
    );
    batch.addBox(
      w + jambThick * 2 + 0.06,
      jambThick,
      casingDepth + 0.02,
      woodWindowFrameMat,
      wx + nx * (jambCenterOut + 0.01),
      wy + h * 0.5 + jambThick * 0.5,
      wz + nz * (jambCenterOut + 0.01),
      0,
      rotY,
      0,
      true
    );
    // Deep wooden sill + crisp overhanging aluminum drip lip (水切り)
    batch.addBox(
      w + jambThick * 2 + 0.14,
      0.088,
      casingDepth + 0.09,
      woodWindowSillMat,
      wx + nx * (jambCenterOut + 0.045),
      wy - h * 0.5 - 0.05,
      wz + nz * (jambCenterOut + 0.045),
      0,
      rotY,
      0,
      true
    );
    batch.addBox(
      w + jambThick * 2 + 0.16,
      0.024,
      casingDepth + 0.11,
      alumMat,
      wx + nx * (jambCenterOut + 0.055),
      wy - h * 0.5 - 0.006,
      wz + nz * (jambCenterOut + 0.055),
      0,
      rotY,
      0
    );

    // Authentic Japanese side storm-shutter box (戸袋 tobukuro) with horizontal corrugated slats
    if (withShutterBox) {
      const sbW = Math.min(0.72, w * 0.48);
      const sbOut = 0.12;
      const sbCenterOffset = w * 0.5 + jambThick + sbW * 0.5 + 0.02;
      const sbx = wx + nx * sbOut + tx * sbCenterOffset;
      const sbz = wz + nz * sbOut + tz * sbCenterOffset;
      // Outer shutter housing box
      batch.addBox(sbW, h + 0.14, 0.16, darkFrameMat, sbx, wy, sbz, 0, rotY, 0, true);
      // Corrugated steel shutter front panel + horizontal slat ribs
      batch.addBox(sbW - 0.06, h + 0.06, 0.03, shutterMat, sbx + nx * 0.075, wy, sbz + nz * 0.075, 0, rotY, 0);
      const slats = Math.max(4, Math.floor(h / 0.22));
      for (let s = 0; s < slats; s++) {
        const sy = wy - h * 0.42 + (s / Math.max(1, slats - 1)) * (h * 0.84);
        batch.addBox(sbW - 0.08, 0.028, 0.02, alumMat, sbx + nx * 0.09, sy, sbz + nz * 0.09, 0, rotY, 0);
      }
      // Top & bottom aluminum storm-shutter runner tracks spanning the window
      batch.addBox(w + sbW + 0.22, 0.032, 0.06, alumMat, wx + nx * 0.16 + tx * (sbW * 0.5), wy + h * 0.5 + 0.09, wz + nz * 0.16 + tz * (sbW * 0.5), 0, rotY, 0);
      batch.addBox(w + sbW + 0.22, 0.032, 0.06, alumMat, wx + nx * 0.16 + tx * (sbW * 0.5), wy - h * 0.5 - 0.09, wz + nz * 0.16 + tz * (sbW * 0.5), 0, rotY, 0);
    }

    // Overhanging tiled/metal sunshade visor (庇 hisashi) with angled wooden brackets
    if (withSunshade) {
      const visorW = w + (withShutterBox ? 0.96 : 0.44);
      const visorShift = withShutterBox ? 0.28 : 0;
      const vx = wx + nx * 0.24 + tx * visorShift;
      const vz = wz + nz * 0.24 + tz * visorShift;
      batch.addBox(visorW, 0.075, 0.44, roofMat, vx, wy + h * 0.5 + 0.16, vz, 0.19 * nz, rotY, -0.19 * nx, true);
      batch.addBox(visorW - 0.06, 0.032, 0.38, soffitWoodMat, vx - nx * 0.01, wy + h * 0.5 + 0.12, vz - nz * 0.01, 0.19 * nz, rotY, -0.19 * nx);
      // Pair of crisp wooden support brackets under the visor ends
      for (const side of [-1, 1]) {
        const bx = wx + nx * 0.16 + tx * (visorShift + side * (visorW * 0.44));
        const bz = wz + nz * 0.16 + tz * (visorShift + side * (visorW * 0.44));
        batch.addBox(0.055, 0.2, 0.26, woodWindowSillMat, bx, wy + h * 0.5 + 0.02, bz, 0, rotY, 0);
      }
    }
  };

  // Helper: Ultra-detailed Japanese AC Outdoor Unit (室外機) with rubber feet, fan grille, valve box, slim-duct & drain hose
  const addDetailedAcUnit = (
    ux: number,
    uy: number,
    uz: number,
    rotY: number,
    pipeHeight: number
  ) => {
    const nx = Math.sin(rotY);
    const nz = Math.cos(rotY);
    const tx = Math.cos(rotY);
    const tz = -Math.sin(rotY);
    const cw = 0.80;
    const ch = 0.56;
    const cd = 0.32;

    // 2 heavy concrete/rubber mounting blocks (架台ブロック) elevating unit off ground/balcony
    for (const side of [-0.26, 0.26]) {
      batch.addBox(0.11, 0.09, cd + 0.06, darkMat, ux + tx * side, uy + 0.045, uz + tz * side, 0, rotY, 0, true);
    }
    // Main enameled cabinet body
    const bodyY = uy + 0.09 + ch * 0.5;
    batch.addBox(cw, ch, cd, acBodyMat, ux, bodyY, uz, 0, rotY, 0, true);
    // Overhanging stamped metal top cap lid (天板)
    batch.addBox(cw + 0.03, 0.042, cd + 0.03, acCapMat, ux, uy + 0.09 + ch + 0.012, uz, 0, rotY, 0, true);
    // High-detail 512x512 front louver & circular propeller fan grille panel (clean & unobstructed)
    batch.addBox(cw - 0.02, ch - 0.03, 0.025, acFrontMat, ux + nx * (cd * 0.5 + 0.008), bodyY, uz + nz * (cd * 0.5 + 0.008), 0, rotY, 0);
    // Subtle 3D protective horizontal guard ribs over the left circular fan chamber for close-up depth
    for (let gi = -2; gi <= 2; gi++) {
      const barW = 0.34 - Math.abs(gi) * 0.045;
      batch.addBox(barW, 0.012, 0.016, acCapMat, ux + nx * (cd * 0.5 + 0.022) - tx * 0.11, bodyY + gi * 0.068, uz + nz * (cd * 0.5 + 0.022) - tz * 0.11, 0, rotY, 0);
    }
    // Side service valve protective cover (バルブカバー) on right side
    batch.addBox(0.08, 0.24, 0.16, acCapMat, ux + tx * (cw * 0.5 + 0.03), uy + 0.24, uz + tz * (cw * 0.5 + 0.03), 0, rotY, 0);

    // Insulated beige Slim-Duct (スリムダクト) refrigerant piping running back to wall & straight up
    const ductX = ux + tx * (cw * 0.5 + 0.06) - nx * (cd * 0.5 + 0.05);
    const ductZ = uz + tz * (cw * 0.5 + 0.06) - nz * (cd * 0.5 + 0.05);
    // Flexible loop connector from side valve to vertical wall duct
    batch.addBox(0.1, 0.075, cd * 0.65, ductMat, ux + tx * (cw * 0.5 + 0.06) - nx * 0.06, uy + 0.24, uz + tz * (cw * 0.5 + 0.06) - nz * 0.06, 0, rotY, 0);
    // Vertical wall-mounted slim-duct raceway + dark wall saddle clamps + top penetration hood
    if (pipeHeight > 0.3) {
      batch.addBox(0.085, pipeHeight, 0.075, ductMat, ductX, uy + 0.24 + pipeHeight * 0.5, ductZ, 0, rotY, 0);
      for (let py = 0.55; py < pipeHeight - 0.15; py += 0.65) {
        batch.addBox(0.105, 0.032, 0.085, metalMat, ductX, uy + 0.24 + py, ductZ, 0, rotY, 0);
      }
      // Wall penetration hood (ウォールコーナー) at top
      batch.addBox(0.12, 0.14, 0.12, ductMat, ductX, uy + 0.24 + pipeHeight, ductZ, 0, rotY, 0);
    }
    // Thin corrugated grey drain hose leading down to ground
    batch.addCylinder(0.016, 0.016, 0.34, 6, metalMat, ux + tx * (cw * 0.5 + 0.04) + nx * 0.04, uy + 0.09, uz + tz * (cw * 0.5 + 0.04) + nz * 0.04, 0.45 * nz, 0, -0.45 * nx);
  };

  // 6. Front Facade (+Z): Authentic Recessed Japanese Genkan Porch + Tiled Step + Lantern + Intercom + Bracketed Canopy
  const doorX = -width * 0.26;
  const frontZ = depth * 0.5;
  // Two-tier tiled entrance threshold (玄関タイルステップ)
  batch.addBox(1.74, 0.18, 0.96, foundMat, doorX, 0.09, frontZ + 0.42, 0, 0, 0, true);
  batch.addBox(1.56, 0.16, 0.78, tileStepMat, doorX, 0.25, frontZ + 0.34, 0, 0, 0, true);
  // Deep doorway recess surround + top transom fanlight (欄間ガラス)
  batch.addBox(1.36, 2.46, 0.2, darkFrameMat, doorX, foundH + 1.23, frontZ + 0.05, 0, 0, 0, true);
  batch.addBox(1.14, 0.24, 0.05, glassMat, doorX, foundH + 2.26, frontZ + 0.08);
  batch.addBox(1.16, 0.05, 0.12, alumMat, doorX, foundH + 2.13, frontZ + 0.09);
  // Detailed Japanese timber front door leaf with vertical lattice glass slit, brass handle, mail slot & kickplate
  batch.addBox(1.12, 2.1, 0.11, doorMat, doorX, foundH + 1.05, frontZ + 0.06);
  // Vertical glass slit with wooden lattice bars (格子)
  batch.addBox(0.24, 1.38, 0.04, glassMat, doorX - 0.22, foundH + 1.22, frontZ + 0.105);
  batch.addBox(0.28, 0.032, 0.05, darkFrameMat, doorX - 0.22, foundH + 1.92, frontZ + 0.11);
  batch.addBox(0.28, 0.032, 0.05, darkFrameMat, doorX - 0.22, foundH + 0.52, frontZ + 0.11);
  for (let gy = 0.72; gy <= 1.72; gy += 0.25) {
    batch.addBox(0.24, 0.024, 0.055, darkFrameMat, doorX - 0.22, foundH + gy, frontZ + 0.112);
  }
  // Vertical stainless pull handle & lock plate + chrome mailbox slot + lower scuff kickplate
  batch.addBox(0.04, 0.36, 0.06, brassMat, doorX + 0.36, foundH + 1.04, frontZ + 0.14);
  batch.addBox(0.08, 0.18, 0.03, metalMat, doorX + 0.36, foundH + 1.04, frontZ + 0.12);
  batch.addBox(0.28, 0.075, 0.03, alumMat, doorX + 0.18, foundH + 0.78, frontZ + 0.125);
  batch.addBox(1.1, 0.12, 0.025, metalMat, doorX, foundH + 0.08, frontZ + 0.12);

  // Detailed Japanese porch wall lantern (玄関灯) with iron bracket, pitched cap & glowing frosted glass
  batch.addBox(0.08, 0.22, 0.08, darkMat, doorX + 0.80, foundH + 1.98, frontZ + 0.04);
  batch.addBox(0.16, 0.20, 0.15, lanternGlowMat, doorX + 0.80, foundH + 1.95, frontZ + 0.12);
  batch.addBox(0.22, 0.05, 0.21, darkMat, doorX + 0.80, foundH + 2.07, frontZ + 0.12);
  batch.addBox(0.18, 0.035, 0.17, darkMat, doorX + 0.80, foundH + 1.84, frontZ + 0.12);
  // Traditional Japanese wooden nameplate (表札) & intercom doorbell (インターホン)
  batch.addBox(0.11, 0.24, 0.035, mats.toon('#f2e6ce', 'nameplateWood'), doorX + 0.80, foundH + 1.48, frontZ + 0.03);
  batch.addBox(0.13, 0.18, 0.05, darkMat, doorX + 0.80, foundH + 1.18, frontZ + 0.035);
  batch.addBox(0.08, 0.06, 0.055, alumMat, doorX + 0.80, foundH + 1.22, frontZ + 0.04);
  batch.addBox(0.045, 0.045, 0.06, brassMat, doorX + 0.80, foundH + 1.13, frontZ + 0.04);

  // Detailed front door canopy (玄関庇) with tiled roof, timber soffit, fascia & angled knee-brackets
  batch.addBox(2.04, 0.12, 1.12, roofMat, doorX, foundH + 2.64, frontZ + 0.52, 0.2, 0, 0, true);
  batch.addBox(1.94, 0.05, 1.02, soffitWoodMat, doorX, foundH + 2.57, frontZ + 0.50, 0.2, 0, 0);
  batch.addBox(2.04, 0.09, 0.07, darkFrameMat, doorX, foundH + 2.48, frontZ + 1.05);
  batch.addBox(0.08, 0.42, 0.08, darkFrameMat, doorX - 0.84, foundH + 2.34, frontZ + 0.34, -0.58, 0, 0);
  batch.addBox(0.08, 0.42, 0.08, darkFrameMat, doorX + 0.84, foundH + 2.34, frontZ + 0.34, -0.58, 0, 0);

  // 7. 1F Authentic Overlapping Sliding Glass Terrace Door (掃き出し窓 / Engawa) + Storm Shutter Pocket
  const slideX = width * 0.18;
  const slideW = Math.min(2.3, width * 0.36);
  const slideH = 1.98;
  const slideY = foundH + slideH * 0.5;
  const halfSlideW = slideW * 0.5;
  batch.addBox(slideW + 0.04, slideH + 0.04, 0.03, recessShadowMat, slideX, slideY, frontZ + 0.014);
  // Left & right offset sliding terrace glass doors with lower aluminum kick rails
  batch.addBox(halfSlideW + 0.02, slideH - 0.06, 0.026, glassMat, slideX - halfSlideW * 0.5, slideY, frontZ + 0.036);
  batch.addBox(halfSlideW + 0.02, 0.14, 0.038, alumMat, slideX - halfSlideW * 0.5, foundH + 0.08, frontZ + 0.038);
  batch.addBox(halfSlideW + 0.02, slideH - 0.06, 0.026, glassMat, slideX + halfSlideW * 0.5, slideY, frontZ + 0.064);
  batch.addBox(halfSlideW + 0.02, 0.14, 0.038, alumMat, slideX + halfSlideW * 0.5, foundH + 0.08, frontZ + 0.066);
  // Central overlapping meeting stile + handle latch + horizontal mid-rail
  batch.addBox(0.056, slideH, 0.062, alumMat, slideX, slideY, frontZ + 0.054);
  batch.addBox(0.032, 0.14, 0.036, darkMat, slideX + 0.02, slideY - 0.05, frontZ + 0.084);
  // Protruding 3D wooden casing jambs, top lintel & bottom aluminum track
  batch.addBox(0.1, slideH + 0.16, 0.19, woodWindowFrameMat, slideX - halfSlideW - 0.05, slideY, frontZ + 0.095, 0, 0, 0, true);
  batch.addBox(0.1, slideH + 0.16, 0.19, woodWindowFrameMat, slideX + halfSlideW + 0.05, slideY, frontZ + 0.095, 0, 0, 0, true);
  batch.addBox(slideW + 0.24, 0.11, 0.21, woodWindowSillMat, slideX, foundH + slideH + 0.06, frontZ + 0.105, 0, 0, 0, true);
  batch.addBox(slideW + 0.12, 0.04, 0.14, alumMat, slideX, foundH + 0.02, frontZ + 0.08);
  // Side storm-shutter pocket (戸袋) neatly beside terrace door
  if (slideX + halfSlideW + 0.72 < width * 0.48) {
    const tbx = slideX + halfSlideW + 0.44;
    batch.addBox(0.64, slideH + 0.12, 0.16, darkFrameMat, tbx, slideY, frontZ + 0.1, 0, 0, 0, true);
    batch.addBox(0.56, slideH + 0.04, 0.03, shutterMat, tbx, slideY, frontZ + 0.175);
    for (let s = 0; s < 8; s++) {
      batch.addBox(0.54, 0.026, 0.02, alumMat, tbx, foundH + 0.18 + s * 0.23, frontZ + 0.19);
    }
  }
  // Two-tone stepped garden stone threshold (沓脱石) beneath sliding terrace door
  batch.addBox(slideW + 0.26, 0.22, 0.68, foundMat, slideX, 0.11, frontZ + 0.34, 0, 0, 0, true);
  batch.addBox(slideW + 0.12, 0.14, 0.54, tileStepMat, slideX, 0.27, frontZ + 0.27);

  // 8. 2F Front Windows + Detailed Japanese Balcony + Slatted Balusters + Monohoshi Laundry Pole + Compact 2F AC
  if (floors === 2) {
    const f2FrontZ = f2Z + f2D * 0.5;
    const f2WinY = foundH + f1H + 1.4;
    addWindow(-width * 0.24, f2WinY, f2FrontZ, 1.35, 1.15, 0, true, true);
    addWindow(width * 0.22, f2WinY, f2FrontZ, 1.72, 1.56, 0, false, false);

    if (hasBalcony) {
      const balW = Math.min(width * 0.58, 3.95);
      const balD = 1.12;
      const balX = width * 0.18;
      const balY = foundH + f1H + 0.08;
      const balZ = f2FrontZ + balD * 0.5;
      // Floor slab + outer metal drip flashing + concrete underside corbels
      batch.addBox(balW, 0.16, balD, foundMat, balX, balY, balZ, 0, 0, 0, true);
      batch.addBox(balW + 0.04, 0.04, balD + 0.04, metalMat, balX, balY - 0.08, balZ, 0, 0, 0, true);
      for (const cx of [-balW * 0.36, 0, balW * 0.36]) {
        batch.addBox(0.14, 0.22, balD * 0.7, foundMat, balX + cx, balY - 0.17, f2FrontZ + balD * 0.35, 0, 0, 0, true);
      }
      // Lower solid wall parapet + crisp aluminum coping cap (outlined!)
      batch.addBox(balW, 0.54, 0.09, wallMat, balX, balY + 0.34, balZ + balD * 0.5 - 0.045, 0, 0, 0, true);
      batch.addBox(balW + 0.06, 0.05, 0.13, alumMat, balX, balY + 0.62, balZ + balD * 0.5 - 0.045, 0, 0, 0, true);
      // Side lower parapet walls
      batch.addBox(0.09, 0.54, balD, wallMat, balX - balW * 0.5 + 0.045, balY + 0.34, balZ, 0, 0, 0, true);
      batch.addBox(0.09, 0.54, balD, wallMat, balX + balW * 0.5 - 0.045, balY + 0.34, balZ, 0, 0, 0, true);
      // Upper aluminum handrail + mid rail + dense vertical balusters
      batch.addBox(balW + 0.06, 0.06, 0.075, alumMat, balX, balY + 1.02, balZ + balD * 0.5 - 0.045, 0, 0, 0, true);
      batch.addBox(0.06, 0.06, balD, alumMat, balX - balW * 0.5 + 0.045, balY + 1.02, balZ, 0, 0, 0, true);
      batch.addBox(0.06, 0.06, balD, alumMat, balX + balW * 0.5 - 0.045, balY + 1.02, balZ, 0, 0, 0, true);
      const railCount = Math.max(7, Math.floor(balW / 0.28));
      for (let i = 0; i < railCount; i++) {
        const rx = balX - balW * 0.46 + (i / (railCount - 1)) * balW * 0.92;
        batch.addBox(0.032, 0.40, 0.032, alumMat, rx, balY + 0.82, balZ + balD * 0.5 - 0.045);
      }
      // Protective sloped aluminum/tile balcony rain visor overhead
      batch.addBox(balW + 0.26, 0.07, 0.78, roofMat, balX, balY + 2.34, f2FrontZ + 0.38, 0.22, 0, 0, true);

      // Authentic Japanese Monohoshi (物干し) laundry drying brackets & stainless pole!
      const poleY = balY + 1.56;
      const poleZ = balZ + 0.16;
      for (const side of [-1, 1]) {
        const px = balX + side * (balW * 0.40);
        batch.addBox(0.045, 0.05, 0.42, alumMat, px, poleY, f2FrontZ + 0.24);
        batch.addBox(0.04, 0.26, 0.04, alumMat, px, poleY - 0.12, f2FrontZ + 0.14, 0.65, 0, 0);
      }
      batch.addCylinder(0.022, 0.022, balW * 0.88, 8, alumMat, balX, poleY + 0.02, poleZ, 0, 0, Math.PI / 2);

      // Potted terracotta flower planter box on balcony ledge with rounded multi-cluster foliage!
      const planterX = balX + balW * 0.26;
      const planterZ = balZ + balD * 0.5 + 0.05;
      batch.addBox(0.68, 0.18, 0.20, mats.toon('#b96643', 'houseBalcPot'), planterX, balY + 0.94, planterZ, 0, 0, 0, true);
      batch.addBox(0.72, 0.04, 0.23, mats.toon('#9f5233', 'houseBalcPotRim'), planterX, balY + 1.03, planterZ, 0, 0, 0, false);
      const bLeafMat = mats.foliageLeaves('#4a8e3b', '#2e5d28', '#73b854', 'houseBalcLeaf');
      for (const [lx, ly, lr] of [[-0.22, 1.09, 0.115], [-0.08, 1.13, 0.125], [0.08, 1.12, 0.120], [0.22, 1.09, 0.110]] as const) {
        batch.addSphere(lr, 8, 6, bLeafMat, planterX + lx, balY + ly, planterZ + 0.01, 0, 0, 0, true);
      }
      const bFlowerMat = mats.toon(rng() > 0.5 ? '#f27c9d' : '#f7cf4c', rng() > 0.5 ? 'balcFlPink' : 'balcFlYel');
      for (const fo of [-0.18, 0, 0.18]) {
        batch.addSphere(0.052, 7, 5, bFlowerMat, planterX + fo, balY + 1.21, planterZ + 0.04, 0, 0, 0, true);
      }

      // Detailed curved draped futon (布団) or realistic hanging shirt & pleated towels on hangers
      if (hasFuton) {
        const futonColors = ['#f09ea7', '#99c4e8', '#f5e19d', '#ffffff'];
        const fCol = futonColors[Math.floor(rng() * futonColors.length)];
        const fMat = mats.toon(fCol, 'futon');
        const fTrimMat = mats.toon('#fbf7ef', 'futonTrim');
        const fx = balX - 0.34;
        const fzRail = balZ + balD * 0.5 - 0.02;
        // Rounded quilted fold crest curving over the handrail
        batch.addCylinder(0.115, 0.115, 1.16, 12, fMat, fx, balY + 1.05, fzRail, 0, 0, Math.PI / 2, true);
        // Sculpted draped quilted vertical pleats hanging softly down front & back
        for (let pi = 0; pi < 5; pi++) {
          const px = fx - 0.44 + pi * 0.22;
          const flare = (pi % 2 === 0 ? 0.015 : -0.010);
          batch.addBox(0.24, 0.58, 0.095, fMat, px, balY + 0.78, fzRail + 0.075 + flare, -0.07, 0, 0, true);
          batch.addBox(0.24, 0.44, 0.085, fMat, px, balY + 0.85, fzRail - 0.075 - flare * 0.6, 0.06, 0, 0, false);
        }
        // Soft stitched horizontal hem & trim border + rounded laundry clips
        batch.addBox(1.16, 0.05, 0.045, fTrimMat, fx, balY + 0.52, fzRail + 0.10, -0.07, 0, 0, false);
        for (const cx of [-0.42, 0.42]) {
          batch.addCylinder(0.028, 0.036, 0.11, 8, mats.toon('#f4f4f2'), fx + cx, balY + 1.16, fzRail + 0.02, 0, 0, 0, true);
        }
      } else if (rng() > 0.45) {
        // Hanging shirt on wire hanger + wavy pleated towel draped on the monohoshi pole
        const shirtCol = rng() > 0.5 ? '#8ec3e8' : '#f2c894';
        const towelCol = rng() > 0.5 ? '#f5f5f2' : '#d8a6c4';
        const shirtMat = mats.toon(shirtCol, 'balcShirt');
        const towelMat = mats.toon(towelCol, 'balcTowel');
        const sx = balX - 0.40;
        // Curved hanger hook + sloped shoulder arms
        batch.addCylinder(0.009, 0.009, 0.10, 6, alumMat, sx, poleY - 0.04, poleZ);
        batch.addCylinder(0.009, 0.009, 0.22, 6, alumMat, sx - 0.09, poleY - 0.11, poleZ, 0, 0, 1.24);
        batch.addCylinder(0.009, 0.009, 0.22, 6, alumMat, sx + 0.09, poleY - 0.11, poleZ, 0, 0, -1.24);
        // Sculpted hanging shirt torso, rounded collar & sleeves
        batch.addCylinder(0.11, 0.145, 0.42, 10, shirtMat, sx, poleY - 0.35, poleZ, 0.05, 0, 0.03, true);
        batch.addCylinder(0.068, 0.072, 0.045, 10, mats.toon('#faf7f0', 'shirtCollar'), sx, poleY - 0.13, poleZ);
        batch.addCylinder(0.048, 0.058, 0.19, 8, shirtMat, sx - 0.16, poleY - 0.26, poleZ, 0, 0, 0.56, true);
        batch.addCylinder(0.048, 0.058, 0.19, 8, shirtMat, sx + 0.16, poleY - 0.26, poleZ, 0, 0, -0.56, true);
        // Draped folded towel curving cleanly over the pole with wavy pleats
        const tx = balX + 0.18;
        batch.addCylinder(0.036, 0.036, 0.36, 10, towelMat, tx, poleY + 0.02, poleZ, 0, 0, Math.PI / 2, true);
        for (let pi = 0; pi < 3; pi++) {
          const ox = -0.11 + pi * 0.11;
          batch.addBox(0.125, 0.42, 0.028, towelMat, tx + ox, poleY - 0.20, poleZ + 0.028 + (pi % 2) * 0.012, -0.05, 0, 0, true);
          batch.addBox(0.125, 0.34, 0.028, towelMat, tx + ox, poleY - 0.16, poleZ - 0.028, 0.05, 0, 0, false);
        }
      }

      // Compact 2F AC outdoor unit sitting neatly on the right balcony corner!
      if (balW >= 2.8) {
        addDetailedAcUnit(balX + balW * 0.5 - 0.52, balY + 0.08, f2FrontZ + 0.24, 0, 1.35);
      }
    }
  }

  // 9. Side & Back Windows (East +X, West -X, Back -Z) with selective storm-shutter boxes
  const w1Y = foundH + 1.45;
  const w2Y = foundH + f1H + 1.4;
  // Back (-Z)
  addWindow(-width * 0.22, w1Y, -depth * 0.5, 1.25, 1.1, Math.PI, true, false);
  addWindow(width * 0.22, w1Y, -depth * 0.5, 1.25, 1.1, Math.PI, true, false);
  if (floors === 2) {
    addWindow(-width * 0.22, w2Y, f2Z - f2D * 0.5, 1.25, 1.1, Math.PI, true, false);
    addWindow(width * 0.22, w2Y, f2Z - f2D * 0.5, 1.25, 1.1, Math.PI, true, false);
  }
  // East (+X)
  addWindow(width * 0.5, w1Y, 0.15, 1.28, 1.1, Math.PI / 2, true, true);
  if (floors === 2) {
    addWindow(width * 0.5, w2Y, f2Z, 1.28, 1.1, Math.PI / 2, true, false);
  }
  // West (-X)
  if (!skipFrontWindowOnNegX) {
    addWindow(-width * 0.5, w1Y, 0.35, 1.25, 1.1, -Math.PI / 2, true, true);
  }
  if (floors === 2) {
    addWindow(-width * 0.5, w2Y, f2Z, 1.25, 1.1, -Math.PI / 2, true, false);
  }

  // 10. Ground-Level Detailed Japanese Outdoor AC Unit (室外機) on +X side with slim-duct pipe
  addDetailedAcUnit(width * 0.5 + 0.22, 0, -depth * 0.26, Math.PI / 2, floors === 2 ? 2.55 : 2.05);

  // 11. Detailed Japanese Electric & Gas Utility Meter Station (電気メーター・ガスメーター) on -X side
  const meterX = -width * 0.5;
  const meterZ = depth * 0.30;
  // Electric meter enclosure + weather hood + recessed dark glass dial + vertical conduit pipe
  batch.addBox(0.14, 0.36, 0.26, mats.toon('#d8dde2', 'elecMeter'), meterX - 0.07, 1.62, meterZ, 0, 0, 0, true);
  batch.addBox(0.18, 0.04, 0.28, metalMat, meterX - 0.08, 1.81, meterZ);
  batch.addCylinder(0.085, 0.085, 0.05, 10, darkMat, meterX - 0.135, 1.65, meterZ, 0, 0, Math.PI / 2);
  batch.addCylinder(0.022, 0.022, 1.6, 6, metalMat, meterX - 0.045, 0.82, meterZ + 0.07);
  batch.addCylinder(0.022, 0.022, 1.1, 6, metalMat, meterX - 0.045, 2.34, meterZ - 0.06);
  // Separate ivory/grey Japanese Gas Meter (ガスメーター) mounted slightly lower beside electric meter
  const gasZ = meterZ - 0.52;
  batch.addBox(0.18, 0.28, 0.22, mats.toon('#c8ccd0', 'gasMeter'), meterX - 0.11, 1.22, gasZ, 0, 0, 0, true);
  batch.addBox(0.04, 0.08, 0.12, darkMat, meterX - 0.195, 1.26, gasZ);
  batch.addCylinder(0.02, 0.02, 1.28, 6, metalMat, meterX - 0.11, 0.64, gasZ - 0.06);
  batch.addCylinder(0.02, 0.02, 0.52, 6, metalMat, meterX - 0.11, 1.54, gasZ + 0.06);

  // Exterior Japanese Garden Water Faucet (立水栓 / 外水栓) near front-right corner of house
  const tapX = width * 0.5 + 0.32;
  const tapZ = depth * 0.5 - 0.62;
  batch.addBox(0.46, 0.11, 0.40, foundMat, tapX, 0.055, tapZ, 0, 0, 0, true);
  batch.addBox(0.36, 0.06, 0.30, darkMat, tapX, 0.095, tapZ);
  batch.addBox(0.11, 0.72, 0.11, foundMat, tapX - 0.14, 0.38, tapZ, 0, 0, 0, true);
  batch.addBox(0.12, 0.035, 0.035, brassMat, tapX - 0.04, 0.64, tapZ);
  batch.addBox(0.03, 0.07, 0.03, brassMat, tapX + 0.01, 0.61, tapZ);
  batch.addBox(0.07, 0.025, 0.025, brassMat, tapX - 0.04, 0.68, tapZ);

  // 12. Optional Roof Chimney / Vent Pipe / TV Yagi Antenna
  if (hasChimney) {
    batch.addBox(0.55, 1.2, 0.55, mats.toon('#8f7f73'), -width * 0.26, roofBaseY + roofH * 0.75, f2Z - 0.4, 0, 0, 0, true);
    batch.addBox(0.68, 0.14, 0.68, darkFrameMat, -width * 0.26, roofBaseY + roofH * 0.75 + 0.62, f2Z - 0.4);
  } else if (rng() > 0.45) {
    // Classic Japanese rooftop VHF/UHF Yagi TV antenna mast
    const antY = roofBaseY + roofH + 0.7;
    batch.addCylinder(0.03, 0.03, 1.4, 6, metalMat, width * 0.16, antY, f2Z);
    batch.addBox(1.1, 0.04, 0.04, metalMat, width * 0.16, antY + 0.55, f2Z);
    batch.addBox(0.04, 0.04, 0.75, metalMat, width * 0.16 - 0.38, antY + 0.55, f2Z);
    batch.addBox(0.04, 0.04, 0.55, metalMat, width * 0.16, antY + 0.55, f2Z);
    batch.addBox(0.04, 0.04, 0.4, metalMat, width * 0.16 + 0.36, antY + 0.55, f2Z);
  }

  houseGroup.add(batch.build(mats, true, true));
  root.add(houseGroup);

  // World-space collider for the main building footprint
  const cosR = Math.abs(Math.cos(rotationY));
  const sinR = Math.abs(Math.sin(rotationY));
  const halfX = (width * cosR + depth * sinR) * 0.5;
  const halfZ = (width * sinR + depth * cosR) * 0.5;
  colliders.push({
    minX: x - halfX,
    maxX: x + halfX,
    minY: 0,
    maxY: wallTopY + roofH,
    minZ: z - halfZ,
    maxZ: z + halfZ,
  });

  // 13. Compound Yard + Capped Block Wall / Wooden Fence / Hedge + Gate
  if (compound) {
    const compBatch = new GeometryBatcher();
    const ox = compound.offsetX ?? 0;
    const oz = compound.offsetZ ?? 0;
    const yardMat =
      compound.yardGround === 'dirt'
        ? mats.dirtGround(PALETTE.dirt, false)
        : compound.yardGround === 'concrete'
          ? mats.toon('#d8d6d0', 'yardConcrete')
          : mats.grassGround(PALETTE.grass);

    // Subtle raised yard pad
    compBatch.addBox(compound.w, 0.06, compound.d, yardMat, ox, 0.03, oz);

    // Perimeter wall in local space (colliders shifted to world space)
    const localColliders: ColliderBox[] = [];
    addCompoundPerimeter(
      compBatch,
      mats,
      {
        cx: ox,
        cz: oz,
        w: compound.w,
        d: compound.d,
        height: compound.wallHeight ?? 1.68,
        gateSide: compound.gateSide ?? 'pz',
        gateOffset: compound.gateOffset ?? 0,
        gateWidth: compound.gateWidth ?? 2.25,
        style: compound.style ?? 'block',
        ironGate: compound.ironGate ?? false,
        addMailbox: true,
        colliders: localColliders,
      }
    );

    for (const lc of localColliders) {
      colliders.push({
        minX: lc.minX + x,
        maxX: lc.maxX + x,
        minY: lc.minY,
        maxY: lc.maxY,
        minZ: lc.minZ + z,
        maxZ: lc.maxZ + z,
      });
    }

    root.add(compBatch.build(mats, true, true));
  }

  return root;
}
