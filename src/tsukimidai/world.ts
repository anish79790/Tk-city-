import * as THREE from 'three';
import {
  ColliderBox,
  LANDMARKS,
  PALETTE,
  createRng,
} from './config';
import { MaterialLibrary } from './materials';
import { GeometryBatcher } from './builders/geometryUtils';
import { getUrayamaHeight } from './landmarks/schoolAndUrayama';
import { UrayamaHillSystem } from './landmarks/urayamaHill';
import { HubShrineProps } from './landmarks/hubShrineProps';
import { StationCorpsesSystem } from './landmarks/stationCorpses';
import { TimeOfDayPhase } from '../config/gameConfig';
import { getUrayamaBridgeHeight, isOnRiverBridge } from './collision';
import { buildOuterSuburbAndHorizon } from './builders/outerSuburb';
import {
  BuiltEntityResult,
  KoiFishAnim,
  applyObjectTransform,
  buildMinimapLiveData,
  buildPolesChunk,
  buildPropsChunk,
  buildRoadsChunk,
  buildSingleEntityObject,
  buildVegetationChunk,
  buildWallsChunk,
  computeObjectWorldBox,
  disposeChunkGeometries,
  transformLocalColliders,
} from './editor/chunkBuilders';
import {
  LayerCategory,
  LayerVisibility,
  MapObject,
  MinimapLiveData,
  WorldLayoutConfig,
} from './editor/types';
import { createDefaultWorldLayout } from './editor/defaultLayout';
import { NobitaHouseSystem } from './nobitaHouse/nobitaHouseSystem';
import { GardenHouseExteriorSystem } from './gardenHouse/gardenHouseExterior';
import { CornerStoreExteriorSystem } from './cornerStore/cornerStoreExterior';
import { MansionExteriorSystem } from './mansion/mansionExterior';
import { SmartHouseExteriorSystem } from './smartHouse/smartHouseExterior';
import { SchoolExteriorSystem } from './school/schoolExterior';
import { freezeStaticMatrices } from './shared/staticSceneBatcher';
import { CutsceneTrainActor } from '../story/cutsceneActors';
import type { QualityPreset } from './main';

export interface WorldBuildResult {
  root: THREE.Group;
  colliders: ColliderBox[];
  kaminariWindow: THREE.Mesh | null;
  getNobitaHouse: () => NobitaHouseSystem | null;
  getGardenHouse: () => GardenHouseExteriorSystem | null;
  getCornerStore: () => CornerStoreExteriorSystem | null;
  getMansion: () => MansionExteriorSystem | null;
  getSmartHouse: () => SmartHouseExteriorSystem | null;
  getSchoolExterior: () => SchoolExteriorSystem | null;
  getHubProps: () => HubShrineProps;
  setTimeOfDay: (phase: TimeOfDayPhase) => void;
  setQuality: (quality: QualityPreset) => void;
  setParkedTrainVisible: (visible: boolean) => void;
  getGroundHeight: (x: number, z: number) => number;
  update: (dt: number, elapsed: number, playerPos?: THREE.Vector3) => void;
  // Unified Registry & Chunked Rebuild API
  getLayout: () => WorldLayoutConfig;
  setLayout: (layout: WorldLayoutConfig) => void;
  getObjectById: (id: string) => MapObject | undefined;
  getEntityGroup: (id: string) => THREE.Group | undefined;
  getObjectWorldBox: (id: string) => THREE.Box3 | null;
  syncObjectTransform: (obj: MapObject) => void;
  rebuildEntity: (obj: MapObject) => void;
  removeEntity: (id: string) => void;
  rebuildChunk: (chunk: 'walls' | 'trees' | 'poles' | 'props' | 'roads') => void;
  rebuildAllEditable: () => void;
  getAllColliders: () => ColliderBox[];
  consumeDynamicCollidersDirty: () => boolean;
  setLayerVisibility: (vis: LayerVisibility) => void;
  getMinimapData: () => MinimapLiveData;
}

/**
 * Builds the static scenic backdrop elements (Urayama hill/moat/trail/summit tree/steps,
 * Railway tracks/sleepers/catenary/crossing/train, River/bank/bridges/far meadow)
 * pixel-for-pixel identical to the original Tsukimidai world.
 */
function buildStaticTerrainAndTransit(mats: MaterialLibrary): {
  group: THREE.Group;
  crossingFlashers: THREE.Mesh[];
  commuterTrain: THREE.Group;
  staticColliders: ColliderBox[];
} {
  const group = new THREE.Group();
  const batch = new GeometryBatcher();
  const staticColliders: ColliderBox[] = [];

  // --- URAYAMA HILL, SHIMMERING MOAT RIVER, STONE EMBANKMENTS & RIVER BOULDERS ---
  const u = LANDMARKS.urayama;
  // Submerged mossy pebble riverbed clearly beneath translucent animated water (zero Z-fighting!)
  const moatBedGeo = new THREE.RingGeometry(u.riverInnerR - 0.5, u.riverOuterR + 0.5, 96, 3);
  moatBedGeo.rotateX(-Math.PI / 2);
  const moatBedMesh = new THREE.Mesh(
    moatBedGeo,
    new THREE.MeshStandardMaterial({ color: '#1f4559', roughness: 0.94, metalness: 0.0 })
  );
  moatBedMesh.position.set(u.x, -0.62, u.z);
  moatBedMesh.receiveShadow = true;
  group.add(moatBedMesh);

  // Animated wave-physics water surface recessed cleanly below the stone embankments (optimized mesh density!)
  const riverRingGeo = new THREE.RingGeometry(u.riverInnerR - 0.05, u.riverOuterR + 0.05, 64, 4);
  riverRingGeo.rotateX(-Math.PI / 2);
  const riverRingMesh = new THREE.Mesh(riverRingGeo, mats.water());
  riverRingMesh.position.set(u.x, -0.09, u.z);
  riverRingMesh.receiveShadow = true;
  group.add(riverRingMesh);

  // Delicate shoreline water-foam bands hugging inner & outer moat embankments
  const foamMat = new THREE.MeshBasicMaterial({
    color: '#e8f9ff',
    transparent: true,
    opacity: 0.36,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  for (const [rIn, rOut] of [
    [u.riverInnerR + 0.08, u.riverInnerR + 0.38],
    [u.riverOuterR - 0.38, u.riverOuterR - 0.08],
  ]) {
    const fGeo = new THREE.RingGeometry(rIn, rOut, 56, 1);
    fGeo.rotateX(-Math.PI / 2);
    const fMesh = new THREE.Mesh(fGeo, foamMat);
    fMesh.position.set(u.x, -0.048, u.z);
    group.add(fMesh);
  }

  // Detailed segmented Japanese stone canal embankments + coping capstones around inner & outer moat edges
  const moatStoneMat = mats.boundaryMasonry('ashlar_stone', '#aca79c');
  const moatCapMat = mats.detailedConcrete('#c7c3b8', 2);
  const moatRockMatA = mats.boundaryMasonry('cobble_stone', '#7c7a74');
  const moatRockMatB = mats.toon('#5d6c55', 'moatMossRock');
  const moatSegs = 48;
  for (const [rad, thick] of [
    [u.riverInnerR, 0.42],
    [u.riverOuterR, 0.48],
  ] as Array<[number, number]>) {
    const segLen = (2 * Math.PI * rad) / moatSegs + 0.16;
    for (let s = 0; s < moatSegs; s++) {
      const ang = (s / moatSegs) * Math.PI * 2;
      const sx = u.x + Math.cos(ang) * rad;
      const sz = u.z + Math.sin(ang) * rad;
      const rotY = -ang;
      batch.addBox(thick, 0.72, segLen, moatStoneMat, sx, -0.18, sz, 0, rotY, 0, false);
      batch.addBox(thick + 0.12, 0.12, segLen, moatCapMat, sx, 0.2, sz, 0, rotY, 0, false);
    }
  }

  // Natural mossy river boulders nestled along the Urayama moat edges (low-poly, zero shadow-map overhead!)
  const moatRng = createRng(90421);
  const rockBaseGeo = new THREE.DodecahedronGeometry(1, 0);
  for (let i = 0; i < 48; i++) {
    const ang = (i / 48) * Math.PI * 2 + (moatRng() - 0.5) * 0.08;
    const isInner = i % 2 === 0;
    const rad = isInner ? u.riverInnerR + 0.22 + moatRng() * 0.52 : u.riverOuterR - 0.22 - moatRng() * 0.52;
    const rx = u.x + Math.cos(ang) * rad;
    const rz = u.z + Math.sin(ang) * rad;
    if (Math.hypot(rx - u.southBridge.x, rz - u.southBridge.z) < 5.2) continue;
    if (Math.hypot(rx - u.eastBridge.x, rz - u.eastBridge.z) < 5.2) continue;
    const sc = 0.24 + moatRng() * 0.34;
    const rGeo = rockBaseGeo.clone();
    rGeo.scale(sc * (1.1 + moatRng() * 0.45), sc * (0.52 + moatRng() * 0.35), sc * (0.95 + moatRng() * 0.4));
    batch.add(
      rGeo,
      i % 3 === 0 ? moatRockMatB : moatRockMatA,
      rx,
      -0.16 + moatRng() * 0.14,
      rz,
      (moatRng() - 0.5) * 0.4,
      moatRng() * Math.PI * 2,
      (moatRng() - 0.5) * 0.4,
      false
    );
  }
  // Sculpted 45 m Urayama Hill, spiral trail, 8 stair sections, landmarks & 3500-tree forest
  // are built by UrayamaHillSystem in buildTsukimidaiWorld.

  // --- RAILWAY, LEVEL CROSSING, COMMUTER TRAIN ---
  const rail = LANDMARKS.railway;
  const railLen = rail.zMax - rail.zMin;
  const railMidZ = (rail.zMin + rail.zMax) * 0.5;
  const railCenterX = (rail.track1X + rail.track2X) * 0.5;
  batch.addBox(6.8, 0.22, railLen, mats.gravel(), railCenterX, 0.11, railMidZ);
  const steelMat = mats.toon('#6c727a', 'steelRail');
  for (const tx of [rail.track1X, rail.track2X]) {
    batch.addBox(0.08, 0.12, railLen, steelMat, tx - 0.52, 0.28, railMidZ);
    batch.addBox(0.08, 0.12, railLen, steelMat, tx + 0.52, 0.28, railMidZ);
  }

  const sleeperCount = Math.floor(railLen / 0.85) * 2;
  const sleeperGeo = new THREE.BoxGeometry(1.75, 0.09, 0.22);
  const sleeperInst = new THREE.InstancedMesh(sleeperGeo, mats.toon('#5d4431', 'sleeper'), sleeperCount);
  sleeperInst.receiveShadow = true;
  const dummy = new THREE.Object3D();
  let sIdx = 0;
  for (const tx of [rail.track1X, rail.track2X]) {
    for (let z = rail.zMin + 0.5; z < rail.zMax - 0.5; z += 0.85) {
      if (sIdx >= sleeperCount) break;
      dummy.position.set(tx, 0.22, z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      sleeperInst.setMatrixAt(sIdx++, dummy.matrix);
    }
  }
  sleeperInst.instanceMatrix.needsUpdate = true;
  sleeperInst.computeBoundingSphere();
  group.add(sleeperInst);

  const catMat = mats.toon('#8c949e', 'catenary');
  const stationPlatMinZ = rail.stationZ - rail.platformLen * 0.5 - 2.5;
  const stationPlatMaxZ = rail.stationZ + rail.platformLen * 0.5 + 2.5;
  for (let z = rail.zMin + 8; z <= rail.zMax - 8; z += 20) {
    // West mast always sits well clear of track2X (-41.8)
    batch.addCylinder(0.14, 0.18, 6.8, 6, catMat, railCenterX - 3.95, 3.4, z, 0, 0, 0, true);
    const skipEastMast =
      (z >= stationPlatMinZ && z <= stationPlatMaxZ) ||
      Math.abs(z - rail.crossingZ) < 4.5;
    if (skipEastMast) {
      // Single-cantilever west mast reaching over both tracks — zero pole on platform or crossing!
      batch.addBox(6.8, 0.18, 0.16, catMat, railCenterX - 0.65, 6.2, z);
    } else {
      // East mast sits well clear of track1X train body (east edge -37.87 vs mast -36.05)
      batch.addCylinder(0.14, 0.18, 6.8, 6, catMat, railCenterX + 4.45, 3.4, z, 0, 0, 0, true);
      batch.addBox(8.6, 0.18, 0.16, catMat, railCenterX + 0.25, 6.2, z);
    }
  }
  const railWireGeo = new THREE.BufferGeometry();
  railWireGeo.setAttribute(
    'position',
    new THREE.Float32BufferAttribute(
      [
        rail.track1X, 5.8, rail.zMin, rail.track1X, 5.8, rail.zMax,
        rail.track2X, 5.8, rail.zMin, rail.track2X, 5.8, rail.zMax,
      ],
      3
    )
  );
  group.add(new THREE.LineSegments(railWireGeo, new THREE.LineBasicMaterial({ color: 0x3a3d42 })));

  // Authentic Japanese Railway Track Safety Fence (concrete base curb + steel posts + top/mid/bottom rails + diamond chain-link + SOLID COLLIDERS!)
  const fencePostMat = mats.toon('#7d8792', 'railFencePost');
  const fenceCurbMat = mats.detailedConcrete('#b8b6b0', 2);
  const fenceWarnMat = mats.hazardStripe();
  const buildRailFenceSpan = (fx: number, zStart: number, zEnd: number) => {
    const spanLen = zEnd - zStart;
    if (spanLen < 0.8) return;
    const zMid = (zStart + zEnd) * 0.5;
    // Solid concrete footing curb along ground
    batch.addBox(0.22, 0.26, spanLen, fenceCurbMat, fx, 0.13, zMid, 0, 0, 0, true);
    // Horizontal top, mid, and lower galvanized rails
    batch.addBox(0.055, 0.055, spanLen, fencePostMat, fx, 1.56, zMid);
    batch.addBox(0.045, 0.045, spanLen, fencePostMat, fx, 0.92, zMid);
    batch.addBox(0.045, 0.045, spanLen, fencePostMat, fx, 0.30, zMid);
    // Vertical steel posts every 2.8m
    for (let z = zStart; z <= zEnd + 0.05; z += 2.8) {
      const pz = Math.min(z, zEnd);
      batch.addCylinder(0.04, 0.045, 1.62, 6, fencePostMat, fx, 0.81, pz, 0, 0, 0, true);
    }
    // End terminal post
    batch.addCylinder(0.05, 0.055, 1.65, 6, fencePostMat, fx, 0.825, zEnd, 0, 0, 0, true);
    // Galvanized diamond chain-link mesh panel
    const panelGeo = new THREE.PlaneGeometry(spanLen, 1.28);
    const panelMesh = new THREE.Mesh(
      panelGeo,
      mats.chainLinkFence(Math.max(1, Math.round(spanLen * 0.65)), 1.3)
    );
    panelMesh.rotation.y = Math.PI * 0.5;
    panelMesh.position.set(fx, 0.93, zMid);
    group.add(panelMesh);

    // Solid impenetrable collider so player can NEVER walk through the railway boundary!
    staticColliders.push({
      minX: fx - 0.26,
      maxX: fx + 0.26,
      minY: 0,
      maxY: 2.2,
      minZ: zStart - 0.1,
      maxZ: zEnd + 0.1,
      label: 'railway_fence',
    });
  };

  const addRailFence = (fx: number, skipStation: boolean) => {
    const gapSouth = rail.crossingZ + 3.1;
    buildRailFenceSpan(fx, gapSouth, rail.zMax);
    // Hazard striped terminal post on south edge of level crossing
    batch.addCylinder(0.07, 0.075, 1.55, 8, fenceWarnMat, fx, 0.78, gapSouth, 0, 0, 0, true);

    if (skipStation) {
      // Leave Tsukimidai Station platform & crossing open on the east side, fence north of station
      const stationNorthEdge = rail.stationZ - rail.platformLen * 0.5 - 0.8;
      buildRailFenceSpan(fx, rail.zMin, stationNorthEdge);
    } else {
      const gapNorth = rail.crossingZ - 3.1;
      buildRailFenceSpan(fx, rail.zMin, gapNorth);
      batch.addCylinder(0.07, 0.075, 1.55, 8, fenceWarnMat, fx, 0.78, gapNorth, 0, 0, 0, true);
    }
  };
  addRailFence(railCenterX - 3.95, false);
  addRailFence(railCenterX + 4.35, true);

  const cz = rail.crossingZ;
  batch.addBox(7.8, 0.28, 4.6, mats.toon('#9e9ea6', 'crossingDeck'), railCenterX, 0.14, cz);
  const hazardMat = mats.hazardStripe();
  const crossingFlashers: THREE.Mesh[] = [];
  const lampGeo = new THREE.SphereGeometry(0.16, 10, 10);
  for (const [cx, czOff, barDir] of [
    [railCenterX + 4.6, cz + 2.6, -1],
    [railCenterX - 4.45, cz - 2.6, 1],
  ] as Array<[number, number, number]>) {
    batch.addCylinder(0.11, 0.13, 3.8, 8, hazardMat, cx, 1.9, czOff, 0, 0, 0, true);
    batch.addBox(1.3, 0.18, 0.08, hazardMat, cx, 3.15, czOff, 0, Math.PI / 2, 0.65);
    batch.addBox(1.3, 0.18, 0.08, hazardMat, cx, 3.15, czOff, 0, Math.PI / 2, -0.65);
    batch.addBox(0.45, 0.95, 0.45, mats.toon('#e8c43c'), cx, 0.48, czOff - barDir * 0.5, 0, 0, 0, true);
    batch.addBox(0.1, 0.12, 3.4, hazardMat, cx, 2.55, czOff - barDir * 1.1, barDir * 0.48, 0, 0, true);
    for (const lz of [-0.32, 0.32]) {
      const flashMat = new THREE.MeshBasicMaterial({ color: 0xff2b2b });
      const lamp = new THREE.Mesh(lampGeo, flashMat);
      lamp.position.set(cx + (barDir > 0 ? -0.18 : 0.18), 2.45, czOff + lz);
      group.add(lamp);
      crossingFlashers.push(lamp);
    }
  }

  const commuterTrain = new THREE.Group();
  const trainBatch = new GeometryBatcher();
  const carLen = 11.5;
  const carW = 2.35;
  const carH = 3.1;
  for (let c = 0; c < 3; c++) {
    const zOff = (c - 1) * (carLen + 0.55);
    trainBatch.addBox(carW, carH, carLen, mats.toon('#f0efe8', 'trainBody'), 0, 0.65 + carH * 0.5, zOff, 0, 0, 0, true);
    trainBatch.addBox(carW + 0.05, 0.55, carLen + 0.04, mats.toon('#3d7ec2', 'trainStripe'), 0, 1.55, zOff);
    trainBatch.addBox(carW + 0.06, 0.16, carLen + 0.04, mats.toon('#f2c844', 'trainTrim'), 0, 1.9, zOff);
    for (let w = -4; w <= 4; w += 2) {
      trainBatch.addBox(carW + 0.06, 0.95, 1.35, mats.windowGlass('#8fb6d4'), 0, 2.55, zOff + w);
    }
    trainBatch.addBox(1.4, 0.35, 2.2, mats.toon('#c2c6cc'), 0, 3.9, zOff - 2.4);
    trainBatch.addBox(1.4, 0.35, 2.2, mats.toon('#c2c6cc'), 0, 3.9, zOff + 2.4);
    trainBatch.addBox(1.8, 0.55, 2.2, mats.toon('#3b3f45'), 0, 0.55, zOff - 3.6);
    trainBatch.addBox(1.8, 0.55, 2.2, mats.toon('#3b3f45'), 0, 0.55, zOff + 3.6);
  }
  commuterTrain.add(trainBatch.build(mats, true, true));
  // Run ambient outbound train on track2X so it never collides with arrival cutscene train on track1X
  commuterTrain.position.set(rail.track2X, 0.25, -45);
  group.add(commuterTrain);

  // --- RIVER, GRASS BANK, STONE STEPS, BRIDGES, FAR MEADOW ---
  const riv = LANDMARKS.river;
  const riverSpanX = 720;
  const riverMidX = 12;
  const bankGeo = new THREE.BoxGeometry(riverSpanX, 0.5, 6.8);
  batch.add(bankGeo, mats.grassGround(PALETTE.grassBank), riverMidX, -0.52, 52.3, 0.18, 0, 0);

  const bankStepMat = mats.toon('#d8d3c9', 'bankStep');
  for (const stairX of [-8.0, 18.0, 48.0]) {
    for (let s = 0; s < 10; s++) {
      batch.addBox(3.0, 0.22, 0.64, bankStepMat, stairX, -0.05 - s * 0.11, 49.2 + s * 0.62);
    }
  }

  const embMat = mats.boundaryMasonry('ashlar_stone', '#bab5ab');
  batch.addBox(riverSpanX, 1.35, 0.62, embMat, riverMidX, -0.78, riv.waterCenterZ - riv.waterWidth * 0.5);
  batch.addBox(riverSpanX, 1.35, 0.62, embMat, riverMidX, -0.78, riv.waterCenterZ + riv.waterWidth * 0.5);
  batch.addBox(riverSpanX, 0.14, 0.76, moatCapMat, riverMidX, -0.08, riv.waterCenterZ - riv.waterWidth * 0.5);
  batch.addBox(riverSpanX, 0.14, 0.76, moatCapMat, riverMidX, -0.08, riv.waterCenterZ + riv.waterWidth * 0.5);
  // Submerged dark riverbed + high-subdivision animated wave-physics water plane + bank foam strips
  batch.addBox(
    riverSpanX,
    0.2,
    riv.waterWidth,
    new THREE.MeshStandardMaterial({ color: '#1f4459', roughness: 0.94 }),
    riverMidX,
    -1.44,
    riv.waterCenterZ
  );
  const riverWaterMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(riverSpanX, riv.waterWidth, 48, 4),
    mats.water()
  );
  riverWaterMesh.rotation.x = -Math.PI / 2;
  riverWaterMesh.position.set(riverMidX, -0.96, riv.waterCenterZ);
  riverWaterMesh.receiveShadow = true;
  group.add(riverWaterMesh);
  for (const bankSign of [-1, 1]) {
    const bankFoam = new THREE.Mesh(
      new THREE.PlaneGeometry(riverSpanX, 0.52),
      foamMat
    );
    bankFoam.rotation.x = -Math.PI / 2;
    bankFoam.position.set(
      riverMidX,
      -0.922,
      riv.waterCenterZ + bankSign * (riv.waterWidth * 0.5 - 0.36)
    );
    group.add(bankFoam);
  }

  const brX = riv.bridgeX;
  const brLen = riv.waterWidth + 9.0;
  batch.addBox(5.8, 0.45, brLen, mats.asphalt(), brX, 0.18, riv.waterCenterZ, 0, 0, 0, true);
  batch.addBox(0.34, 0.95, brLen, mats.toon('#dcd8d0', 'bridgeRail'), brX - 2.85, 0.72, riv.waterCenterZ, 0, 0, 0, true);
  batch.addBox(0.34, 0.95, brLen, mats.toon('#dcd8d0', 'bridgeRail'), brX + 2.85, 0.72, riv.waterCenterZ, 0, 0, 0, true);
  for (const pz of [riv.waterCenterZ - 4.2, riv.waterCenterZ + 4.2]) {
    batch.addBox(4.8, 2.2, 0.9, embMat, brX, -0.9, pz);
  }
  batch.addBox(6.8, 0.55, brLen, mats.toon('#8a929b', 'railBridge'), railCenterX, 0.06, riv.waterCenterZ, 0, 0, 0, true);
  batch.addBox(0.35, 1.45, brLen, mats.toon('#708599', 'railTruss'), railCenterX - 3.3, 0.95, riv.waterCenterZ, 0, 0, 0, true);
  batch.addBox(0.35, 1.45, brLen, mats.toon('#708599', 'railTruss'), railCenterX + 3.3, 0.95, riv.waterCenterZ, 0, 0, 0, true);

  batch.addBox(riverSpanX, 0.5, 290, mats.grassGround(PALETTE.grass), riverMidX, -0.25, 214.5);

  group.add(batch.build(mats, true, true));
  return { group, crossingFlashers, commuterTrain, staticColliders };
}

/**
 * Builds the entire Tsukimidai open-world scene backed by a unified ID-based
 * WorldLayoutConfig registry with chunked live rebuilds.
 */
export function buildTsukimidaiWorld(
  mats: MaterialLibrary,
  initialLayout?: WorldLayoutConfig,
  initialQuality: QualityPreset = 'high'
): WorldBuildResult {
  let currentQuality: QualityPreset = initialQuality;
  const root = new THREE.Group();

  // 1. Photographic Late-Afternoon Atmospheric Sky Dome with Solar Disc, Mie Scattering & Crisp Multi-Scale Clouds
  const skyGeo = new THREE.SphereGeometry(460, 48, 32);
  const sunDirNorm = new THREE.Vector3(-78, 38, 84).normalize();
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uTime: { value: 0 },
      uTopColor: { value: new THREE.Color('#2b5582') },
      uMidColor: { value: new THREE.Color('#6b93b8') },
      uHorizonColor: { value: new THREE.Color('#dfd9ce') },
      uWarmHorizonColor: { value: new THREE.Color('#ecd6bc') },
      uCloudColor: { value: new THREE.Color('#f5efe6') },
      uCloudShadow: { value: new THREE.Color('#8da1b8') },
      uCloudOpacity: { value: 0.86 },
      uSunDir: { value: sunDirNorm.clone() },
      uSunGlowColor: { value: new THREE.Color('#ffe5be') },
      uSunGlowStrength: { value: 0.68 },
      uSkyExposure: { value: 0.95 },
      uNightFactor: { value: 0.0 },
    },
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uTopColor;
      uniform vec3 uMidColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uWarmHorizonColor;
      uniform vec3 uCloudColor;
      uniform vec3 uCloudShadow;
      uniform float uCloudOpacity;
      uniform vec3 uSunDir;
      uniform vec3 uSunGlowColor;
      uniform float uSunGlowStrength;
      uniform float uSkyExposure;
      uniform float uNightFactor;

      varying vec3 vWorldPos;

      float hash21(vec2 p) {
        p = fract(p * vec2(127.1, 311.7));
        p += dot(p, p + 34.23);
        return fract(p.x * p.y);
      }

      float valueNoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        float a = hash21(i);
        float b = hash21(i + vec2(1.0, 0.0));
        float c = hash21(i + vec2(0.0, 1.0));
        float d = hash21(i + vec2(1.0, 1.0));
        return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
      }

      float fbm5(vec2 p) {
        mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
        float sum = 0.0;
        float amp = 0.5;
        for (int i = 0; i < 5; i++) {
          sum += amp * valueNoise(p);
          p = rot * p * 2.03 + vec2(11.3, 7.1);
          amp *= 0.5;
        }
        return sum / 0.96875;
      }

      float fbm4(vec2 p) {
        mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
        float sum = 0.0;
        float amp = 0.5;
        for (int i = 0; i < 4; i++) {
          sum += amp * valueNoise(p);
          p = rot * p * 2.07 + vec2(5.7, 13.4);
          amp *= 0.5;
        }
        return sum / 0.9375;
      }

      float fbm3(vec2 p) {
        mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
        float sum = 0.0;
        float amp = 0.5;
        for (int i = 0; i < 3; i++) {
          sum += amp * valueNoise(p);
          p = rot * p * 2.11 + vec2(9.1, 3.7);
          amp *= 0.5;
        }
        return sum / 0.875;
      }

      // Billowing cauliflower puffs: smooth rounded crests with crisp pinched crevices
      float fbmBillow4(vec2 p) {
        mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
        float sum = 0.0;
        float amp = 0.5;
        for (int i = 0; i < 4; i++) {
          float b = abs(valueNoise(p) * 2.0 - 1.0);
          sum += amp * b;
          p = rot * p * 2.13 + vec2(17.3, 9.2);
          amp *= 0.5;
        }
        return sum / 0.9375;
      }

      float fbmBillow2(vec2 p) {
        mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
        float sum = 0.0;
        float amp = 0.5;
        for (int i = 0; i < 2; i++) {
          float b = abs(valueNoise(p) * 2.0 - 1.0);
          sum += amp * b;
          p = rot * p * 2.17 + vec2(13.7, 5.9);
          amp *= 0.5;
        }
        return sum / 0.75;
      }

      // Crisp high-frequency ridged detail for wispy backlit rim erosion
      float fbmRidged3(vec2 p) {
        mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
        float sum = 0.0;
        float amp = 0.5;
        for (int i = 0; i < 3; i++) {
          float r = 1.0 - abs(valueNoise(p) * 2.0 - 1.0);
          sum += amp * r * r;
          p = rot * p * 2.23 + vec2(21.4, 14.8);
          amp *= 0.5;
        }
        return sum / 0.875;
      }

      // Fast directional shadow height sample sharing the pre-computed domain warp
      float cumulusShadowHeight(vec2 wp) {
        float macro = fbm3(wp * 0.94);
        float shape = smoothstep(0.45, 0.74, macro);
        float billow = fbmBillow2(wp * 2.65 + vec2(1.9, -2.7));
        float carve = mix(0.16, 0.68, billow);
        float eroded = shape - (1.0 - carve) * 0.40 * (1.0 - shape * 0.52);
        return clamp(eroded * 1.12 + billow * 0.24, 0.0, 1.0);
      }

      void main() {
        vec3 dir = normalize(vWorldPos);
        vec3 sDir = normalize(uSunDir);
        float y = clamp(dir.y, 0.0, 1.0);

        // NaN-safe horizontal unit vectors
        float dirXZLen = length(dir.xz);
        vec2 dirXZ = dirXZLen > 1e-4 ? (dir.xz / dirXZLen) : vec2(1.0, 0.0);
        float sunXZLen = length(sDir.xz);
        vec2 sunXZ = sunXZLen > 1e-4 ? (sDir.xz / sunXZLen) : vec2(1.0, 0.0);
        float sunAzimuth = max(dot(dirXZ, sunXZ), 1e-4);

        // Filmic late-afternoon azimuthal warmth toward the sun
        float warmBand = (0.34 + 0.66 * pow(sunAzimuth, 2.4)) * (1.0 - smoothstep(0.0, 0.36, y));
        vec3 horizonBase = mix(uHorizonColor, uWarmHorizonColor, warmBand * 0.72);

        // Desaturated Rayleigh-style vertical gradient
        float midT = pow(max(smoothstep(0.0, 0.42, y), 1e-4), 0.78);
        vec3 col = mix(horizonBase, uMidColor, midT);
        col = mix(col, uTopColor, smoothstep(0.18, 0.84, y));

        // Soft warm mist band hugging the horizon line
        float lowHaze = exp(-y * 10.5);
        col = mix(col, horizonBase, lowHaze * 0.38);

        // Below-horizon fallback fades smoothly into atmospheric mist
        float belowMask = smoothstep(-0.18, 0.0, dir.y);
        col = mix(uHorizonColor * 0.68, col, belowMask);

        // Soft Mie forward-scattering halo & subtle glowing solar disc
        float cosTheta = max(dot(dir, sDir), 1e-4);
        float horizonBoost = 1.0 + 0.58 * exp(-y * 4.5);
        float mieWide = pow(cosTheta, 4.5) * 0.21 * horizonBoost;
        float mieMid = pow(cosTheta, 24.0) * 0.28;
        float mieTight = pow(cosTheta, 180.0) * 0.48;
        float sunDisc = smoothstep(0.9985, 0.99945, cosTheta) * (1.0 - uNightFactor * 0.88);
        float moonDisc = smoothstep(0.9988, 0.99935, cosTheta) * uNightFactor * 0.42;

        float aboveHorizon = smoothstep(-0.02, 0.06, dir.y);
        col += uSunGlowColor * (mieWide + mieMid + mieTight) * uSunGlowStrength * aboveHorizon;
        col += (uSunGlowColor * 1.42 + vec3(0.32)) * sunDisc * (0.62 + 0.52 * uSunGlowStrength) * aboveHorizon;
        col += vec3(0.84, 0.91, 1.0) * moonDisc * aboveHorizon;

        // Subtle crisp starfield at night
        if (uNightFactor > 0.02 && y > 0.04) {
          vec2 starUV = dir.xz / (y + 0.22) * 145.0;
          vec2 sCell = floor(starUV);
          vec2 sLocal = fract(starUV) - 0.5;
          float sRand = hash21(sCell);
          if (sRand > 0.986) {
            float twinkle = 0.68 + 0.32 * sin(uTime * (1.4 + fract(sRand * 37.0) * 2.5) + sRand * 90.0);
            float dist = length(sLocal);
            float star = (1.0 - smoothstep(0.0, 0.18, dist)) * twinkle * smoothstep(0.05, 0.32, y);
            col += vec3(0.86, 0.92, 1.0) * star * uNightFactor * 0.85;
          }
        }

        // Layered photographic procedural clouds projected onto a curved sky dome
        if (uCloudOpacity > 0.01 && dir.y > 0.015) {
          vec3 skyBg = col;
          // Gentler horizon fade starting higher so cloud bottoms dissolve into mist
          float horizonFade = smoothstep(0.045, 0.27, y);
          // Separate vertical atmospheric depth curve for color veiling
          float atmoDepth = smoothstep(0.03, 0.42, y);
          // Local horizon haze blend color (warm mist blended softly with Rayleigh gradient)
          vec3 horizonCol = mix(horizonBase, skyBg, 0.28);
          float cloudPlaneScale = 1.0 / (y + 0.165);
          vec2 baseUV = dir.xz * cloudPlaneScale;
          float cosSun = max(cosTheta, 1e-4);
          float sunForward = pow(cosSun, 3.5);
          float nonNight = 1.0 - uNightFactor;

          // Layer 1: High-altitude wispy cirrus threads & soft ice-crystal veil
          vec2 cirrusUV = baseUV * vec2(0.46, 1.18) + vec2(uTime * 0.0034, uTime * 0.0012);
          float cWarp = fbm3(cirrusUV * 0.95 + vec2(2.4, -1.7)) - 0.5;
          vec2 cWarped = cirrusUV * 1.75 + vec2(cWarp * 0.72, -cWarp * 0.38);
          float cirrusMacro = fbm4(cWarped);
          float cirrusWisps = fbmRidged3(cirrusUV * 4.4 + vec2(cWarp * 0.45, 3.1));
          // Broad gossamer veil + sharper wind-combed streaks
          float cirrusVeil = smoothstep(0.42, 0.80, cirrusMacro) * 0.24;
          float cirrusStreaks = smoothstep(0.48, 0.76, cirrusMacro - (1.0 - cirrusWisps) * 0.26) * 0.32;
          float cirrusAlpha = (cirrusVeil + cirrusStreaks) * smoothstep(0.03, 0.24, y) * uCloudOpacity;
          vec3 cirrusCol = mix(uCloudColor, uSunGlowColor, sunForward * 0.24 * nonNight);
          cirrusCol = mix(horizonCol, cirrusCol, 0.42 + 0.58 * atmoDepth);
          col = mix(col, cirrusCol, clamp(cirrusAlpha * 0.68, 0.0, 0.42));

          // Layer 2: Soft translucent high-altitude altocumulus dappled veil
          vec2 altoUV = baseUV * vec2(1.22, 0.92) + vec2(uTime * 0.0052, uTime * 0.0019);
          vec2 altoWarp = vec2(cWarp * 0.48, -cWarp * 0.32);
          float altoField = fbm4(altoUV * 1.15 + altoWarp + vec2(6.2, -3.4));
          float altoBreak = fbm3(altoUV * 2.85 - altoWarp * 0.7 + vec2(-1.8, 5.3));
          float altoDensity = smoothstep(0.44, 0.76, altoField) * mix(0.28, 1.0, smoothstep(0.28, 0.78, altoBreak));
          float altoLight = clamp(0.62 + (altoField - 0.5) * 0.55 + (1.0 - altoBreak) * 0.22, 0.0, 1.0);
          vec3 altoCol = mix(mix(uCloudShadow, skyBg, 0.25), uCloudColor, smoothstep(0.20, 0.88, altoLight));
          altoCol += uSunGlowColor * pow(cosSun, 5.0) * 0.16 * uSunGlowStrength * nonNight * (1.0 - altoDensity * 0.5);
          altoCol = mix(horizonCol, altoCol, 0.32 + 0.68 * atmoDepth);
          float altoAlpha = altoDensity * 0.30 * horizonFade * uCloudOpacity;
          col = mix(col, altoCol, clamp(altoAlpha, 0.0, 0.34));

          // Layer 3: Airy broken fair-weather cumulus with internal multi-octave translucency
          vec2 drift = vec2(uTime * 0.0072, uTime * 0.0028);
          vec2 cuUV = baseUV * 0.88 + drift;

          // Restrained domain warp keeps silhouettes organic without smearing
          vec2 warp = vec2(
            fbm3(cuUV * 0.54 + vec2(3.1, 1.7)) - 0.5,
            fbm3(cuUV * 0.54 + vec2(8.4, 4.9)) - 0.5
          ) * 0.48;
          vec2 wp = cuUV + warp;

          float macro = fbm5(wp * 0.94);
          // Secondary cellular breakup prevents large flat opaque slabs
          float breakup = fbm3(wp * 1.85 + vec2(-5.4, 3.2));
          float shape = smoothstep(0.45, 0.74, macro);
          shape *= mix(0.62, 1.08, smoothstep(0.24, 0.78, breakup));
          shape = clamp(shape, 0.0, 1.0);

          // Multi-scale cauliflower billow & high-frequency wispy rim erosion
          float billow = fbmBillow4(wp * 2.65 + vec2(1.9, -2.7));
          float micro = fbmRidged3(wp * 5.8 + vec2(-4.2, 6.1));

          float billowCarve = mix(0.16, 0.68, billow);
          float eroded = shape - (1.0 - billowCarve) * 0.40 * (1.0 - shape * 0.52);
          float rimMask = 1.0 - smoothstep(0.04, 0.65, max(eroded, 0.0));
          eroded -= (1.0 - micro) * (0.20 + 0.16 * rimMask);

          // Soft internal translucency breaks up solid opaque centers with airy pockets
          float innerPocket = smoothstep(0.15, 0.85, breakup * 0.55 + billow * 0.30 + micro * 0.15);
          float innerFill = smoothstep(0.18, 0.72, eroded) * mix(0.56, 1.0, innerPocket);
          float height = clamp(eroded * 1.12 + billow * 0.24 + micro * 0.08, 0.0, 1.0);

          // Three-tap directional self-shadowing (softened to avoid harsh dark flat undersides)
          float hSunNear = cumulusShadowHeight(wp + sunXZ * 0.052);
          float hSunMid = cumulusShadowHeight(wp + sunXZ * 0.155);
          float hSunFar = cumulusShadowHeight(wp + sunXZ * 0.32);

          float microRelief = (height - hSunNear) * 1.55;
          float midShade = (height - hSunMid) * 0.90;
          float deepOcc = (height - hSunFar) * 0.38;
          // Gentle thickness cooling instead of heavy dark underside slabbing
          float thicknessCool = innerFill * 0.13;

          float topLight = clamp(
            0.58 + microRelief + midShade + deepOcc - thicknessCool + (1.0 - innerFill) * 0.22,
            0.0,
            1.0
          );

          // Backlit sunlit silver lining concentrated on thin outer edges & translucent pockets
          float thinEdge = smoothstep(0.015, 0.18, eroded) * (1.0 - smoothstep(0.20, 0.64, eroded));
          float pocketGlow = (1.0 - innerFill) * smoothstep(0.04, 0.26, eroded);
          float sunEdgeGlow = (thinEdge + pocketGlow * 0.35) * (0.24 + 0.76 * pow(cosSun, 5.0)) * (1.0 - uNightFactor * 0.78);
          float forwardScatter = pow(cosSun, 8.0) * (1.0 - innerFill * 0.62) * 0.32 * (1.0 - uNightFactor * 0.78);

          // Lift shadow tint gently with ambient skylight so cloud undersides sit inside the sky
          vec3 ambientShadow = mix(uCloudShadow, mix(horizonCol, skyBg, 0.45), 0.26);
          vec3 litCloud = mix(ambientShadow, uCloudColor, smoothstep(0.10, 0.86, topLight));
          // Subtle warm haze highlight on sun-facing crests & wispy rims
          litCloud += uSunGlowColor * (sunEdgeGlow * 0.26 + forwardScatter * 0.74) * uSunGlowStrength;

          // Strong aerial perspective haze blending near lower elevations so clouds sit inside atmosphere
          float cloudAtmoMix = 0.22 + 0.78 * atmoDepth;
          litCloud = mix(horizonCol, litCloud, cloudAtmoMix);

          // Airy, non-opaque multi-octave alpha so flat grey-cream blobs never look pasted on
          float edgeAlpha = smoothstep(0.02, 0.24, eroded);
          float coreAlpha = mix(0.52, 0.80, innerPocket);
          float cuAlpha = clamp(mix(edgeAlpha * 0.56, coreAlpha, innerFill), 0.0, 0.82)
            * smoothstep(0.01, 0.11, eroded)
            * horizonFade
            * uCloudOpacity;
          col = mix(col, litCloud, cuAlpha);
        }

        // Apply calibrated exposure, ACES Filmic tone mapping, and sRGB conversion
        col *= uSkyExposure;
        gl_FragColor = vec4(max(col, vec3(0.0)), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  root.add(new THREE.Mesh(skyGeo, skyMat));

  // Sphere-cluster cloud meshes removed in favor of procedural shader clouds;
  // keep empty hidden group and array so the world interface remains valid.
  const cloudGroup = new THREE.Group();
  cloudGroup.visible = false;
  const clouds: Array<{ group: THREE.Group; speed: number }> = [];
  root.add(cloudGroup);

  // 2. Seamless Endless Town Ground Plane with clean circular cutout around Urayama Moat (ZERO ground/water Z-fighting!)
  const uMoat = LANDMARKS.urayama;
  const gShape = new THREE.Shape();
  gShape.moveTo(-348, -49.2);
  gShape.lineTo(372, -49.2);
  gShape.lineTo(372, 360.6);
  gShape.lineTo(-348, 360.6);
  gShape.closePath();

  const moatHole = new THREE.Path();
  moatHole.absarc(uMoat.x, -uMoat.z, uMoat.riverOuterR - 0.08, 0, Math.PI * 2, true);
  gShape.holes.push(moatHole);

  const northGroundGeo = new THREE.ShapeGeometry(gShape, 64);
  const ngPos = northGroundGeo.getAttribute('position');
  const ngUv = northGroundGeo.getAttribute('uv');
  for (let i = 0; i < ngPos.count; i++) {
    ngUv.setXY(i, (ngPos.getX(i) + 348) / 720, (ngPos.getY(i) + 49.2) / 410);
  }
  ngUv.needsUpdate = true;
  northGroundGeo.rotateX(-Math.PI / 2);

  const northGround = new THREE.Mesh(
    northGroundGeo,
    mats.grassGround(PALETTE.grass)
  );
  northGround.position.set(0, 0, 0);
  northGround.receiveShadow = true;
  root.add(northGround);

  root.add(buildOuterSuburbAndHorizon(mats));
  const {
    group: staticTerrainGroup,
    crossingFlashers,
    commuterTrain,
    staticColliders: staticTerrainColliders,
  } = buildStaticTerrainAndTransit(mats);
  root.add(staticTerrainGroup);

  // Persistent 1-Car Accessible Escape Train Parked on Track 1 at Tsukimidai Station
  // Floor sits at y = 0.12 + 0.76 = 0.88m (flush with station platform), center +X platform doors wide open!
  const parkedStationTrain = new CutsceneTrainActor();
  const ptX = LANDMARKS.railway.track1X;
  const ptZ = LANDMARKS.railway.stationZ;
  parkedStationTrain.setPose(ptX, 0.12, ptZ, 0);
  parkedStationTrain.setDoorOpenImmediate(1.0);
  root.add(parkedStationTrain.root);

  // Hollow walkable interior colliders for the parked 1-car train (center +X doorway z: -0.76..+0.76 wide open!)
  const parkedTrainColliders: ColliderBox[] = [
    // Far (-X) side wall
    { minX: ptX - 1.42, maxX: ptX - 1.16, minY: 0.2, maxY: 3.6, minZ: ptZ - 11.0, maxZ: ptZ + 11.0, label: 'parked_train_west' },
    // Platform-side (+X) wall north of open doorway
    { minX: ptX + 1.16, maxX: ptX + 1.36, minY: 0.2, maxY: 3.6, minZ: ptZ - 11.0, maxZ: ptZ - 0.86, label: 'parked_train_east_n' },
    // Platform-side (+X) wall south of open doorway
    { minX: ptX + 1.16, maxX: ptX + 1.36, minY: 0.2, maxY: 3.6, minZ: ptZ + 0.86, maxZ: ptZ + 11.0, label: 'parked_train_east_s' },
    // North (-Z) & South (+Z) end bulkheads
    { minX: ptX - 1.38, maxX: ptX + 1.38, minY: 0.2, maxY: 3.6, minZ: ptZ - 11.12, maxZ: ptZ - 10.62, label: 'parked_train_end_n' },
    { minX: ptX - 1.38, maxX: ptX + 1.38, minY: 0.2, maxY: 3.6, minZ: ptZ + 10.62, maxZ: ptZ + 11.12, label: 'parked_train_end_s' },
    // Interior bench seat strips (leaving generous 1.48m center aisle + full doorway vestibule completely walkable!)
    { minX: ptX - 1.18, maxX: ptX - 0.76, minY: 0.85, maxY: 1.75, minZ: ptZ - 10.45, maxZ: ptZ - 0.96, label: 'parked_train_seat_wn' },
    { minX: ptX - 1.18, maxX: ptX - 0.76, minY: 0.85, maxY: 1.75, minZ: ptZ + 0.96, maxZ: ptZ + 10.45, label: 'parked_train_seat_ws' },
    { minX: ptX + 0.76, maxX: ptX + 1.18, minY: 0.85, maxY: 1.75, minZ: ptZ - 10.45, maxZ: ptZ - 0.96, label: 'parked_train_seat_en' },
    { minX: ptX + 0.76, maxX: ptX + 1.18, minY: 0.85, maxY: 1.75, minZ: ptZ + 0.96, maxZ: ptZ + 10.45, label: 'parked_train_seat_es' },
  ];
  staticTerrainColliders.push(...parkedTrainColliders);

  // Rebuilt 45 m Urayama Hill System (terrain, 3.45-turn spiral trail, 8 stair sections, landmarks, 3500 forest)
  const urayamaHill = new UrayamaHillSystem(mats, currentQuality);
  root.add(urayamaHill.group);

  // Urayama Hill Shrine Hub Props (Repair Machine + Survivor NPC on 8 m Shrine 1 plateau)
  const hubProps = new HubShrineProps(mats);
  root.add(hubProps.group);

  // Realistic bloody zombie-attack corpses at the railway station (loco pilot inside train + ticket counter/gate victims)
  const stationCorpses = new StationCorpsesSystem();
  root.add(stationCorpses.group);

  // 3. Editable Chunk Containers
  const entitiesContainer = new THREE.Group();
  const wallsContainer = new THREE.Group();
  const vegContainer = new THREE.Group();
  const polesContainer = new THREE.Group();
  const propsContainer = new THREE.Group();
  const roadsContainer = new THREE.Group();
  root.add(roadsContainer);
  root.add(entitiesContainer);
  root.add(wallsContainer);
  root.add(polesContainer);
  root.add(propsContainer);
  root.add(vegContainer);

  // Unified Registry State
  let layout: WorldLayoutConfig = initialLayout ?? createDefaultWorldLayout();
  let layoutVersion = 1;
  let layerVis: LayerVisibility = {
    buildings: true,
    walls: true,
    trees: true,
    props: true,
    roads: true,
  };

  const entityMap = new Map<string, BuiltEntityResult>();
  const entityWorldColliders = new Map<string, ColliderBox[]>();
  let wallCollidersById = new Map<string, ColliderBox[]>();
  let poleCollidersById = new Map<string, ColliderBox[]>();
  let propCollidersById = new Map<string, ColliderBox[]>();
  let kaminariWindowRef: THREE.Mesh | null = null;
  let nobitaHouseRef: NobitaHouseSystem | null = null;
  let gardenHouseRef: GardenHouseExteriorSystem | null = null;
  let cornerStoreRef: CornerStoreExteriorSystem | null = null;
  let mansionRef: MansionExteriorSystem | null = null;
  let smartHouseRef: SmartHouseExteriorSystem | null = null;
  let schoolExteriorRef: SchoolExteriorSystem | null = null;
  let activeKoiFish: KoiFishAnim[] = [];

  const applyEntityVisibility = (obj: MapObject, group: THREE.Group) => {
    const catVis = layerVis[obj.category];
    group.visible = catVis;
    // Also honor 'walls' layer toggle for compound walls inside buildings
    group.traverse((child) => {
      if (child.userData && child.userData.subLayer === 'walls') {
        child.visible = catVis && layerVis.walls;
      }
    });
  };

  const rebuildEntity = (obj: MapObject) => {
    const existing = entityMap.get(obj.id);
    if (existing) {
      if (existing.nobitaHouse) {
        existing.nobitaHouse.dispose();
        if (nobitaHouseRef === existing.nobitaHouse) nobitaHouseRef = null;
      }
      if (existing.gardenHouse) {
        existing.gardenHouse.dispose();
        if (gardenHouseRef === existing.gardenHouse) gardenHouseRef = null;
      }
      if (existing.cornerStore) {
        existing.cornerStore.dispose();
        if (cornerStoreRef === existing.cornerStore) cornerStoreRef = null;
      }
      if (existing.mansion) {
        existing.mansion.dispose();
        if (mansionRef === existing.mansion) mansionRef = null;
      }
      if (existing.smartHouse) {
        existing.smartHouse.dispose();
        if (smartHouseRef === existing.smartHouse) smartHouseRef = null;
      }
      if (existing.schoolExterior) {
        existing.schoolExterior.dispose();
        if (schoolExteriorRef === existing.schoolExterior) schoolExteriorRef = null;
      }
      entitiesContainer.remove(existing.group);
      disposeChunkGeometries(existing.group);
      entityMap.delete(obj.id);
    }
    const built = buildSingleEntityObject(obj, mats, currentQuality);
    entityMap.set(obj.id, built);
    entityWorldColliders.set(obj.id, transformLocalColliders(built.localColliders, obj));
    entitiesContainer.add(built.group);
    applyEntityVisibility(obj, built.group);
    if (built.kaminariWindow) {
      kaminariWindowRef = built.kaminariWindow;
    }
    if (built.nobitaHouse) {
      nobitaHouseRef = built.nobitaHouse;
    }
    if (built.gardenHouse) {
      gardenHouseRef = built.gardenHouse;
    }
    if (built.cornerStore) {
      cornerStoreRef = built.cornerStore;
    }
    if (built.mansion) {
      mansionRef = built.mansion;
    }
    if (built.smartHouse) {
      smartHouseRef = built.smartHouse;
    }
    if (built.schoolExterior) {
      schoolExteriorRef = built.schoolExterior;
    }
    refreshKoiList();
    layoutVersion++;
  };

  const removeEntity = (id: string) => {
    const existing = entityMap.get(id);
    if (existing) {
      if (existing.nobitaHouse) {
        existing.nobitaHouse.dispose();
        if (nobitaHouseRef === existing.nobitaHouse) nobitaHouseRef = null;
      }
      if (existing.gardenHouse) {
        existing.gardenHouse.dispose();
        if (gardenHouseRef === existing.gardenHouse) gardenHouseRef = null;
      }
      if (existing.cornerStore) {
        existing.cornerStore.dispose();
        if (cornerStoreRef === existing.cornerStore) cornerStoreRef = null;
      }
      if (existing.mansion) {
        existing.mansion.dispose();
        if (mansionRef === existing.mansion) mansionRef = null;
      }
      if (existing.smartHouse) {
        existing.smartHouse.dispose();
        if (smartHouseRef === existing.smartHouse) smartHouseRef = null;
      }
      if (existing.schoolExterior) {
        existing.schoolExterior.dispose();
        if (schoolExteriorRef === existing.schoolExterior) schoolExteriorRef = null;
      }
      entitiesContainer.remove(existing.group);
      disposeChunkGeometries(existing.group);
      entityMap.delete(id);
      entityWorldColliders.delete(id);
      refreshKoiList();
      layoutVersion++;
    }
  };

  const syncObjectTransform = (obj: MapObject) => {
    const built = entityMap.get(obj.id);
    if (built) {
      applyObjectTransform(built.group, obj);
      entityWorldColliders.set(obj.id, transformLocalColliders(built.localColliders, obj));
      layoutVersion++;
    }
  };

  const refreshKoiList = () => {
    activeKoiFish = [];
    for (const built of entityMap.values()) {
      if (built.koiFish) {
        activeKoiFish.push(...built.koiFish);
      }
    }
  };

  const replaceContainerChild = (container: THREE.Group, nextChild: THREE.Group) => {
    while (container.children.length > 0) {
      const old = container.children[0];
      container.remove(old);
      disposeChunkGeometries(old);
    }
    container.add(nextChild);
    freezeStaticMatrices(nextChild);
  };

  const rebuildChunk = (chunk: 'walls' | 'trees' | 'poles' | 'props' | 'roads') => {
    if (chunk === 'walls') {
      const res = buildWallsChunk(layout.objects, mats);
      replaceContainerChild(wallsContainer, res.group);
      wallCollidersById = res.collidersById;
      wallsContainer.visible = layerVis.walls;
    } else if (chunk === 'trees') {
      const vegGroup = buildVegetationChunk(layout.objects, mats);
      replaceContainerChild(vegContainer, vegGroup);
      vegContainer.visible = layerVis.trees;
    } else if (chunk === 'poles') {
      const res = buildPolesChunk(layout.objects, mats);
      replaceContainerChild(polesContainer, res.group);
      poleCollidersById = res.collidersById;
      polesContainer.visible = layerVis.props;
    } else if (chunk === 'props') {
      const res = buildPropsChunk(layout.objects, mats);
      replaceContainerChild(propsContainer, res.group);
      propCollidersById = res.collidersById;
      propsContainer.visible = layerVis.props;
    } else if (chunk === 'roads') {
      const rGroup = buildRoadsChunk(layout.objects, mats);
      replaceContainerChild(roadsContainer, rGroup);
      roadsContainer.visible = layerVis.roads;
    }
    layoutVersion++;
  };

  const rebuildAllEditable = () => {
    // Clear entity map
    for (const built of entityMap.values()) {
      if (built.nobitaHouse) built.nobitaHouse.dispose();
      if (built.gardenHouse) built.gardenHouse.dispose();
      if (built.cornerStore) built.cornerStore.dispose();
      if (built.mansion) built.mansion.dispose();
      if (built.smartHouse) built.smartHouse.dispose();
      if (built.schoolExterior) built.schoolExterior.dispose();
      entitiesContainer.remove(built.group);
      disposeChunkGeometries(built.group);
    }
    entityMap.clear();
    entityWorldColliders.clear();
    kaminariWindowRef = null;
    nobitaHouseRef = null;
    gardenHouseRef = null;
    cornerStoreRef = null;
    mansionRef = null;
    smartHouseRef = null;
    schoolExteriorRef = null;

    for (const obj of layout.objects) {
      if (obj.kind === 'house' || obj.kind === 'landmark') {
        const built = buildSingleEntityObject(obj, mats, currentQuality);
        entityMap.set(obj.id, built);
        entityWorldColliders.set(obj.id, transformLocalColliders(built.localColliders, obj));
        entitiesContainer.add(built.group);
        applyEntityVisibility(obj, built.group);
        if (built.kaminariWindow) kaminariWindowRef = built.kaminariWindow;
        if (built.nobitaHouse) nobitaHouseRef = built.nobitaHouse;
        if (built.gardenHouse) gardenHouseRef = built.gardenHouse;
        if (built.cornerStore) cornerStoreRef = built.cornerStore;
        if (built.mansion) mansionRef = built.mansion;
        if (built.smartHouse) smartHouseRef = built.smartHouse;
        if (built.schoolExterior) schoolExteriorRef = built.schoolExterior;
      }
    }
    refreshKoiList();

    rebuildChunk('roads');
    rebuildChunk('walls');
    rebuildChunk('poles');
    rebuildChunk('props');
    rebuildChunk('trees');
  };

  const setLayerVisibility = (vis: LayerVisibility) => {
    layerVis = { ...vis };
    wallsContainer.visible = vis.walls;
    vegContainer.visible = vis.trees;
    polesContainer.visible = vis.props;
    propsContainer.visible = vis.props;
    roadsContainer.visible = vis.roads;
    for (const obj of layout.objects) {
      if (obj.kind === 'house' || obj.kind === 'landmark') {
        const built = entityMap.get(obj.id);
        if (built) applyEntityVisibility(obj, built.group);
      }
    }
  };

  const getAllColliders = (): ColliderBox[] => {
    const out: ColliderBox[] = [];
    for (const arr of entityWorldColliders.values()) out.push(...arr);
    if (nobitaHouseRef) out.push(...nobitaHouseRef.getWorldColliders());
    if (gardenHouseRef) out.push(...gardenHouseRef.getDynamicWorldColliders());
    if (cornerStoreRef) out.push(...cornerStoreRef.getDynamicWorldColliders());
    if (mansionRef) out.push(...mansionRef.getDynamicWorldColliders());
    out.push(...urayamaHill.colliders);
    out.push(...hubProps.colliders);
    out.push(...staticTerrainColliders);
    for (const arr of wallCollidersById.values()) out.push(...arr);
    for (const arr of poleCollidersById.values()) out.push(...arr);
    for (const arr of propCollidersById.values()) out.push(...arr);
    return out;
  };

  const getObjectById = (id: string) => layout.objects.find((o) => o.id === id);

  const getEntityGroup = (id: string) => entityMap.get(id)?.group;

  const getObjectWorldBox = (id: string): THREE.Box3 | null => {
    const obj = getObjectById(id);
    if (!obj) return null;
    return computeObjectWorldBox(obj, entityMap.get(id)?.group);
  };

  // Initial full build from layout
  rebuildAllEditable();

  let cachedSuneoObj: MapObject | undefined;
  let cachedSuneoVersion = -1;

  const getGroundHeight = (x: number, z: number): number => {
    const uBridge = getUrayamaBridgeHeight(x, z);
    if (uBridge !== null) return uBridge;
    const uH = getUrayamaHeight(x, z);
    if (uH > 0.01) return uH;
    // Tsukimidai Station walkable concrete platform + east concourse & south ramps
    const sx = LANDMARKS.railway.stationX;
    const sz = LANDMARKS.railway.stationZ;
    const halfLen = LANDMARKS.railway.platformLen * 0.5;
    const lx = x - sx;
    const lz = z - sz;
    if (lx >= -3.34 && lx <= 1.35 && lz >= -halfLen && lz <= halfLen) {
      return 0.88;
    }
    // Walkable interior floor + 3cm threshold bridge for the 1-car train parked on Track 1
    if (
      x >= ptX - 1.34 &&
      x <= sx - 3.30 &&
      z >= ptZ - 10.85 &&
      z <= ptZ + 10.85
    ) {
      return 0.88;
    }
    // Smooth wide east concourse ramp (local x: +1.35 -> +3.55, z: -2.8..+2.8)
    if (lx > 1.35 && lx <= 3.55 && lz >= -2.8 && lz <= 2.8) {
      const t = 1 - (lx - 1.35) / (3.55 - 1.35);
      return THREE.MathUtils.clamp(t, 0, 1) * 0.88;
    }
    // South end concrete access ramp (local x: -3.25..+1.25, z: +12.0 -> +14.2)
    if (lx >= -3.25 && lx <= 1.25 && lz > halfLen && lz <= halfLen + 2.2) {
      const t = 1 - (lz - halfLen) / 2.2;
      return THREE.MathUtils.clamp(t, 0, 1) * 0.88;
    }
    // Suneo Mansion front marble entrance portico steps (landmark_suneo at 60.0, 8.4)
    if (cachedSuneoVersion !== layoutVersion) {
      cachedSuneoObj = getObjectById('landmark_suneo');
      cachedSuneoVersion = layoutVersion;
    }
    const suneoObj = cachedSuneoObj;
    if (suneoObj) {
      const slx = x - suneoObj.x;
      const slz = z - suneoObj.z;
      if (slx >= -2.25 && slx <= 0.25 && slz >= 1.55 && slz <= 5.45) {
        const t = (slx + 2.2) / 1.95;
        return THREE.MathUtils.clamp(t, 0, 1) * 0.36;
      }
    }
    if (isOnRiverBridge(x, z)) return 0.42;
    if (z > 49.0 && z < 55.5) {
      const t = (z - 49.0) / (55.5 - 49.0);
      return -t * 0.95;
    }
    if (z >= 55.5 && z <= 69.5) return -0.92;
    return 0;
  };

  const update = (dt: number, elapsed: number, playerPos?: THREE.Vector3): void => {
    mats.updateWater(elapsed);
    if (nobitaHouseRef && playerPos) {
      nobitaHouseRef.update(dt, elapsed, playerPos);
    }
    if (gardenHouseRef) {
      gardenHouseRef.update(dt, elapsed, playerPos);
    }
    if (cornerStoreRef) {
      cornerStoreRef.update(dt);
    }
    if (mansionRef) {
      mansionRef.update(dt, elapsed);
    }
    if (smartHouseRef) {
      smartHouseRef.update(dt, elapsed);
    }
    if (schoolExteriorRef) {
      schoolExteriorRef.update(dt, elapsed);
    }
    urayamaHill.update(dt, elapsed, playerPos);
    hubProps.update(dt, elapsed, playerPos);
    const updateKoi = !playerPos || playerPos.z > -18;
    if (updateKoi) {
      for (let i = 0; i < activeKoiFish.length; i++) {
        const k = activeKoiFish[i];
        const ang = elapsed * k.speed + k.phase;
        const nx = k.cx + Math.cos(ang) * k.rx;
        const nz = k.cz + Math.sin(ang) * k.rz;
        const vx = -Math.sin(ang) * k.rx;
        const vz = Math.cos(ang) * k.rz;
        k.mesh.position.set(nx, 0.2, nz);
        k.mesh.rotation.y = Math.atan2(vx, vz);
      }
    }

    // Keep parked Track 1 escape train doors open with subtle idle strap movement when nearby
    if (parkedStationTrain.root.visible) {
      const nearStation =
        !playerPos ||
        (Math.abs(playerPos.x - LANDMARKS.railway.track1X) < 88 &&
          Math.abs(playerPos.z - LANDMARKS.railway.stationZ) < 88);
      if (nearStation) {
        parkedStationTrain.setAnimation('startled', dt);
      }
    }
    stationCorpses.update(elapsed);

    // Track 2 passing commuter trains arriving and departing in alternating directions!
    const travelSpan = 280; // z from -140 to +140
    const tripDur = 22.0;   // seconds per pass (including brief off-screen gap)
    const tripIdx = Math.floor(elapsed / tripDur);
    const tripT = (elapsed % tripDur) / tripDur; // 0..1
    const goingSouth = tripIdx % 2 === 0;
    const trainZ = goingSouth
      ? -travelSpan * 0.5 + tripT * travelSpan
      : travelSpan * 0.5 - tripT * travelSpan;
    commuterTrain.position.z = trainZ;
    commuterTrain.rotation.y = goingSouth ? 0 : Math.PI;

    const trainNear = Math.abs(trainZ - LANDMARKS.railway.crossingZ) < 42;
    const blinkA = Math.floor(elapsed * 3.6) % 2 === 0;
    for (let i = 0; i < crossingFlashers.length; i++) {
      const mat = crossingFlashers[i].material as THREE.MeshBasicMaterial;
      const targetHex = trainNear ? ((i % 2 === 0 ? blinkA : !blinkA) ? 0xff2626 : 0x5c2222) : 0x5c2222;
      if (mat.color.getHex() !== targetHex) {
        mat.color.setHex(targetHex);
      }
    }

    skyMat.uniforms.uTime.value = elapsed;
    for (let i = 0; i < clouds.length; i++) {
      const c = clouds[i];
      c.group.position.x += c.speed * dt;
      if (c.group.position.x > 310) {
        c.group.position.x = -310;
      }
    }
  };

  const setTimeOfDay = (phase: TimeOfDayPhase): void => {
    const u = skyMat.uniforms;
    u.uSunDir.value.copy(sunDirNorm);
    if (phase === 'night') {
      u.uTopColor.value.set('#060d1f');
      u.uMidColor.value.set('#101e3b');
      u.uHorizonColor.value.set('#1f3152');
      u.uWarmHorizonColor.value.set('#26395c');
      u.uCloudColor.value.set('#5b7396');
      u.uCloudShadow.value.set('#192438');
      u.uCloudOpacity.value = 0.58;
      u.uSunGlowColor.value.set('#a8c7f5');
      u.uSunGlowStrength.value = 0.26;
      u.uSkyExposure.value = 1.15;
      u.uNightFactor.value = 1.0;
    } else if (phase === 'dusk') {
      u.uTopColor.value.set('#2b3b6b');
      u.uMidColor.value.set('#a3686f');
      u.uHorizonColor.value.set('#e0a179');
      u.uWarmHorizonColor.value.set('#ffbe7d');
      u.uCloudColor.value.set('#ffd9b3');
      u.uCloudShadow.value.set('#635875');
      u.uCloudOpacity.value = 0.88;
      u.uSunGlowColor.value.set('#ffab66');
      u.uSunGlowStrength.value = 1.1;
      u.uSkyExposure.value = 1.18;
      u.uNightFactor.value = 0.08;
    } else {
      u.uTopColor.value.set('#2b5582');
      u.uMidColor.value.set('#6b93b8');
      u.uHorizonColor.value.set('#dfd9ce');
      u.uWarmHorizonColor.value.set('#ecd6bc');
      u.uCloudColor.value.set('#f5efe6');
      u.uCloudShadow.value.set('#8da1b8');
      u.uCloudOpacity.value = 0.86;
      u.uSunGlowColor.value.set('#ffe5be');
      u.uSunGlowStrength.value = 0.68;
      u.uSkyExposure.value = 0.95;
      u.uNightFactor.value = 0.0;
    }
    mats.setTimeOfDayEmissive(phase);
    urayamaHill.setTimeOfDay(phase);
  };

  return {
    root,
    colliders: getAllColliders(),
    kaminariWindow: kaminariWindowRef,
    getNobitaHouse: () => nobitaHouseRef,
    getGardenHouse: () => gardenHouseRef,
    getCornerStore: () => cornerStoreRef,
    getMansion: () => mansionRef,
    getSmartHouse: () => smartHouseRef,
    getSchoolExterior: () => schoolExteriorRef,
    getHubProps: () => hubProps,
    setTimeOfDay,
    setParkedTrainVisible: (visible: boolean) => {
      parkedStationTrain.setVisible(visible);
    },
    setQuality: (quality: QualityPreset) => {
      currentQuality = quality;
      nobitaHouseRef?.setQuality(quality);
      gardenHouseRef?.setQuality(quality);
      cornerStoreRef?.setQuality(quality);
      mansionRef?.setQuality(quality);
      smartHouseRef?.setQuality(quality);
      urayamaHill.setQuality(quality);
    },
    getGroundHeight,
    update,
    getLayout: () => layout,
    setLayout: (next: WorldLayoutConfig) => {
      layout = next;
      rebuildAllEditable();
    },
    getObjectById,
    getEntityGroup,
    getObjectWorldBox,
    syncObjectTransform,
    rebuildEntity,
    removeEntity,
    rebuildChunk,
    rebuildAllEditable,
    getAllColliders,
    consumeDynamicCollidersDirty: () => {
      const dGarden = gardenHouseRef?.consumeCollidersDirty() ?? false;
      const dStore = cornerStoreRef?.consumeCollidersDirty() ?? false;
      const dMansion = mansionRef?.consumeCollidersDirty() ?? false;
      const dSmart = smartHouseRef?.consumeCollidersDirty() ?? false;
      return dGarden || dStore || dMansion || dSmart;
    },
    setLayerVisibility,
    getMinimapData: () => buildMinimapLiveData(layout.objects, layoutVersion),
  };
}
