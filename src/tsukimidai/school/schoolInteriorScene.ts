import * as THREE from 'three';
import { ColliderBox } from '../config';
import { GAME_CONFIG, QualityTier, SurfaceTag, TimeOfDayPhase } from '../../config/gameConfig';
import { NAMES } from '../../config/names';
import { HidingSpotDef, PropInteractionManager } from '../../systems/propInteractionSystem';
import { Interactable } from '../../systems/interactable';
import {
  BuildingNavGrid,
  DoorAuditDef,
  FloorNavLink,
  NavAuditReport,
  NavFloorId,
  NavFloorRect,
  RoomAuditDef,
} from '../../systems/navGrid';
import { gameEventBus } from '../../systems/eventBus';
import { House6LoreNotesPropSet } from '../../story/loreNoteProps';
import { batchStaticSubtree } from '../shared/staticSceneBatcher';
import { applyAnimeCelShadingToSubtree, buildWindowSunbeam } from '../shared/animeCelShading';
import {
  buildFurniture,
  computeFurnitureCollider,
  FurnitureKind,
} from '../furniture/furnitureKit';
import {
  FurnitureAuditReport,
  runFurnitureAudit,
} from '../furniture/furnitureAudit';
import { createSchoolTextures, SchoolTextureSet } from './schoolTextures';
import {
  buildAnalyticalBalance,
  buildCorridorHandWashTrough,
  buildDetailedArtStool,
  buildDetailedLabStool,
  buildDetailedLibraryChair,
  buildDetailedOfficeSwivelChair,
  buildDetailedPCWorkstation,
  buildDistillationApparatus,
  buildErlenmeyerFlask,
  buildFireExtinguisherStation,
  buildGraduatedBeaker,
  buildLabFaucetAndGasTap,
  buildLibraryBookCart,
  buildOfficeWaterCooler,
  buildOpticalMicroscope,
  buildOutsideCampusPanorama,
  buildReagentBottle,
  buildStaffPhotocopier,
  buildTestTubeRack,
  buildTrophyDisplayCase,
  buildUmbrellaStand,
  createBorosilicateGlassMat,
  OutsideCampusPanorama,
  SchoolDetailMaterials,
} from './schoolDetailBuilder';

// Walkable Grand Central Staircase exact footprint (1F -> 2F -> 3F continuous ramp)
const STAIR_MIN_X = 26.9;
const STAIR_MAX_X = 33.1;
const STAIR_START_Z = 10.4;
const STAIR_END_Z = 15.6;

export type SchoolPaZone = '1F' | '2F' | '3F' | 'yard' | 'gym';
export type SchoolPaSound = 'chime' | 'song' | 'name_call';

export interface SchoolStateSnapshot {
  generatorOn: boolean;
  openLockers: Record<string, boolean>;
  bellTimerSec: number;
  bellWarningActive: boolean;
  assemblyActive: boolean;
  assemblyRemainingSec: number;
  manualBellCooldownSec: number;
  staffSafeUnlocked: boolean;
  libraryBooksSolved: boolean;
  musicMelodySolved: boolean;
  scienceChemSolved: boolean;
  clockGearsSolved: boolean;
  gearAnglesDeg: [number, number, number];
  lockedBikes: Record<string, boolean>;
  finaleUnlocked: boolean;
  activePaZone: SchoolPaZone | null;
  activePaSound: SchoolPaSound | null;
  activePaRemainingSec: number;
}

export interface SchoolInteriorCallbacks {
  onExitToTown: () => void;
  onPickupPart: (partId: string, label: string) => void;
  onPickupKey: (keyId: string, toastText: string) => void;
  onToast: (msg: string) => void;
  onPlaySfx: (name: string) => void;
  onOpenPaModal: () => void;
  onOpenStaffSafeModal: () => void;
  onOpenLibraryModal: () => void;
  onOpenMusicModal: () => void;
  onOpenScienceModal: () => void;
  onOpenClockGearsModal: () => void;
  onTeleportPlayer: (pos: { x: number; y: number; z: number; yaw?: number }) => void;
  onSchoolBellTriggered: (manual: boolean) => void;
  onAssemblyEnded: () => void;
  onPaBroadcast: (zone: SchoolPaZone, sound: SchoolPaSound, pos: { x: number; y: number; z: number }) => void;
  onCollectLoreNote?: (noteId: string) => string | void;
  onStateChanged: () => void;
  hasKey: (keyId: string) => boolean;
}

interface SchoolDoorDef {
  id: string;
  label: string;
  floor: NavFloorId;
  pivot: THREE.Group;
  center: THREE.Vector3;
  axis: 'x' | 'z';
  width: number;
  open: boolean;
  angle: number;
  targetAngle: number;
  lockedByKey?: string;
  sealed?: boolean;
  collider: ColliderBox;
}

interface SchoolLockerDef {
  id: string;
  index: number;
  floor: NavFloorId;
  doorPivot: THREE.Group;
  pos: THREE.Vector3;
  open: boolean;
  angle: number;
  hideable: boolean;
  hideSpotId?: string;
  lootKey?: string;
  lootPartId?: string;
  lootTaken: boolean;
}

interface SchoolChamberDef {
  id: string;
  label: string;
  kind: 'swing_double' | 'swing_single' | 'slide_drawer';
  pivotA: THREE.Object3D;
  pivotB?: THREE.Object3D;
  closedPos?: THREE.Vector3;
  slideDelta?: THREE.Vector3;
  closedZ?: number;
  slideDist?: number;
  openAngle?: number;
  pos: THREE.Vector3;
  open: boolean;
  progress: number;
  interactive: boolean;
}

interface SchoolPartNode {
  partId: string;
  label: string;
  mesh: THREE.Group;
  pos: THREE.Vector3;
  collected: boolean;
  revealed: boolean;
}

interface SchoolKeyNode {
  keyId: string;
  label: string;
  toastText: string;
  mesh: THREE.Group;
  pos: THREE.Vector3;
  collected: boolean;
}

interface FloorRoomZone {
  id: string;
  name: string;
  floor: NavFloorId;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  surface: SurfaceTag;
}

/**
 * Exact 3.5 m storey heights matching the "Doraemon School – Complete Reference" blueprint:
 * Length 60 m (X: 0..60), Width 18 m (Z: 0..18), 3 Floors × 3.5 m + Rooftop + Clock Tower + Basement Boiler.
 */
export const SCHOOL_Y = {
  BASEMENT: -3.2,
  F1: 0.25,
  F2: 3.75,
  F3: 7.25,
  ROOF: 10.75,
  TOWER: 14.25,
} as const;

export const SCHOOL_PA_ZONE_POSITIONS: Record<SchoolPaZone, { x: number; y: number; z: number; label: string }> = {
  '1F': { x: 30.0, y: SCHOOL_Y.F1 + 0.2, z: 6.0, label: '1F Main Lobby' },
  '2F': { x: 30.0, y: SCHOOL_Y.F2 + 0.2, z: 10.2, label: '2F Mezzanine Corridor' },
  '3F': { x: 30.0, y: SCHOOL_Y.F3 + 0.2, z: 9.0, label: '3F Corridor' },
  yard: { x: 30.0, y: SCHOOL_Y.F1 + 0.2, z: 2.2, label: '1F Entrance Foyer' },
  gym: { x: 30.0, y: SCHOOL_Y.F1 + 0.2, z: 30.0, label: 'Gymnasium' },
};

export const SCHOOL_TELEPORT_POINTS = {
  yard: { x: 30.0, y: SCHOOL_Y.F1, z: 2.2, yaw: Math.PI },
  '1F': { x: 30.0, y: SCHOOL_Y.F1, z: 2.2, yaw: Math.PI },
  '2F': { x: 25.2, y: SCHOOL_Y.F2, z: 10.2, yaw: 0 },
  '3F': { x: 30.0, y: SCHOOL_Y.F3, z: 8.5, yaw: Math.PI },
  basement: { x: 30.0, y: SCHOOL_Y.BASEMENT, z: 13.0, yaw: Math.PI },
  gym: { x: 30.0, y: SCHOOL_Y.F1, z: 25.0, yaw: Math.PI },
  tower: { x: 30.0, y: SCHOOL_Y.TOWER, z: 13.0, yaw: Math.PI },
  roof: { x: 38.0, y: SCHOOL_Y.ROOF, z: 9.0, yaw: -Math.PI * 0.5 },
} as const;

export const SCHOOL_GYM_ASSEMBLY_STAGE_POS = {
  hostess: { x: 28.5, y: SCHOOL_Y.F1, z: 35.5, yaw: Math.PI },
  crooner: { x: 31.5, y: SCHOOL_Y.F1, z: 35.5, yaw: Math.PI },
} as const;

/**
 * Full-HD Rebuilt House 6 ("The Hillside School") Interior Scene — strictly matched to the
 * attached "Doraemon School – Complete Reference" blueprint (60 m × 18 m × 3 floors @ 3.5 m):
 *
 * - NO fake unfinished backyard! Opening the School Front Door drops the player directly
 *   into the 1F Ground Floor Main Lobby (x=30, z=2.2, facing +Z straight at the Grand
 *   Central Staircase, double-height 2F glass/wood mezzanine railings, and iconic round clock).
 * - GROUND FLOOR 1F: Double-Height Main Lobby & Grand Staircase, Class 1-A (NW), Class 1-B (SW),
 *   Staff Room (NE), Admin & Principal's Office (SE).
 * - FIRST FLOOR 2F: Mezzanine Balcony & Central Corridor, Class 2-A (NW), Class 2-B (SW),
 *   Library (NE), Computer Lab (SE).
 * - SECOND FLOOR 3F: Upper Corridor & Staircase, Class 3-A (NW), Class 3-B (SW),
 *   Science Lab (NE), Music / Art Room (SE) with Concert Grand Piano & Art Easels.
 * - Preserves all 8 House 6 parts, 4 keys, 5 puzzles, 20 openable/8 hideable lockers,
 *   6 lore notes, dual-creature patrols, 120s Assembly Bell + Rear Gym Annex, Basement Boiler,
 *   Rooftop, and Clock Tower Gear Room.
 */
export class SchoolInteriorScene {
  public readonly scene: THREE.Scene;
  public readonly root: THREE.Group;
  /** Spawns directly inside 1F Main Lobby facing NORTH (+Z) straight at the Grand Central Staircase & Clock! */
  public readonly spawnPos = { x: 30.0, y: SCHOOL_Y.F1, z: 2.2, yaw: Math.PI };
  public readonly navGrid: BuildingNavGrid;
  public readonly hidingSpots: HidingSpotDef[] = [];
  public readonly propManager = new PropInteractionManager();
  private readonly loreNotes = new House6LoreNotesPropSet();
  private collidersDirty = false;
  private cachedSightBlockers: ColliderBox[] = [];

  private readonly tex: SchoolTextureSet;
  private readonly callbacks: SchoolInteriorCallbacks;
  private readonly staticColliders: ColliderBox[] = [];
  private readonly wallColliders: ColliderBox[] = [];
  private readonly furnitureContainers: THREE.Group[] = [];
  private readonly doors: SchoolDoorDef[] = [];
  private readonly lockers: SchoolLockerDef[] = [];
  private readonly chambers: SchoolChamberDef[] = [];
  private readonly labFlames: THREE.Mesh[] = [];
  private readonly roofFans: THREE.Object3D[] = [];
  private readonly parts = new Map<string, SchoolPartNode>();
  private readonly keys = new Map<string, SchoolKeyNode>();
  private readonly rooms: FloorRoomZone[] = [];
  private readonly roomAuditDefs: RoomAuditDef[] = [];
  private readonly doorAuditDefs: DoorAuditDef[] = [];
  private readonly navFloorRects: NavFloorRect[] = [];

  // Per-floor streaming groups + 3D Outside Campus Panorama visible through real punctured windows!
  private readonly outsidePanorama: OutsideCampusPanorama;
  private readonly streamGroups: Record<
    'basement' | 'f1' | 'gym' | 'f2' | 'f3' | 'roof' | 'tower',
    THREE.Group
  >;
  private readonly pooledPointLights: THREE.PointLight[] = [];
  private readonly ambientLight: THREE.AmbientLight;
  private readonly sunLight: THREE.DirectionalLight;
  private readonly hemiLight: THREE.HemisphereLight;
  private readonly exitSignMats: THREE.MeshStandardMaterial[] = [];
  private readonly principalSealMat: THREE.MeshStandardMaterial;
  private readonly corridorBulbMats: THREE.MeshStandardMaterial[] = [];
  private readonly windowBackdropMat: THREE.MeshBasicMaterial;
  private readonly windowSunbeams: THREE.Mesh[] = [];
  private readonly mascotHeadGroup: THREE.Group;
  private readonly gearMeshes: THREE.Mesh[] = [];
  private readonly generatorIndicatorMat: THREE.MeshStandardMaterial;
  private readonly generatorRotor: THREE.Mesh;

  private quality: QualityTier = 'medium';
  private timeOfDay: TimeOfDayPhase = 'day';
  private deliveredHubPartsCount = 0;
  private cutsceneFlickerTimer = 0;
  private cutsceneGhostMoodActive = false;

  // Dynamic school state
  private generatorOn = false;
  private bellTimerSec: number = GAME_CONFIG.school.bellPeriodSec;
  private bellWarningFired = false;
  private assemblyActive = false;
  private assemblyRemainingSec = 0;
  private manualBellCooldownSec = 0;
  private staffSafeUnlocked = false;
  private libraryBooksSolved = false;
  private musicMelodySolved = false;
  private scienceChemSolved = false;
  private clockGearsSolved = false;
  private gearAnglesDeg: [number, number, number] = [0, 90, 180];
  private lockedBikes: Record<string, boolean> = {};
  private finaleUnlocked = false;
  private activePaZone: SchoolPaZone | null = null;
  private activePaSound: SchoolPaSound | null = null;
  private activePaRemainingSec = 0;
  private lastStreamBucket = '';
  private navOverlayMesh: THREE.Group | null = null;

  constructor(callbacks: SchoolInteriorCallbacks) {
    this.callbacks = callbacks;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#c8e1f5');
    this.scene.fog = new THREE.Fog('#d5e6f4', 52, 145);
    this.root = new THREE.Group();
    this.root.name = 'house6_school_interior_root';
    this.scene.add(this.root);
    this.tex = createSchoolTextures();

    // Real 3D Outside Campus World Panorama (visible right through crystal-clear punctured windows & open-air rooftop!)
    this.outsidePanorama = buildOutsideCampusPanorama(this.tex.poolWater);
    this.root.add(this.outsidePanorama.group);

    this.streamGroups = {
      basement: new THREE.Group(),
      f1: new THREE.Group(),
      gym: new THREE.Group(),
      f2: new THREE.Group(),
      f3: new THREE.Group(),
      roof: new THREE.Group(),
      tower: new THREE.Group(),
    };
    for (const [k, g] of Object.entries(this.streamGroups)) {
      g.name = `school_stream_${k}`;
      this.root.add(g);
    }

    // Nostalgic, Atmospheric Japanese Elementary School PBR Lighting Rig
    this.ambientLight = new THREE.AmbientLight('#eef2fa', 0.42);
    this.scene.add(this.ambientLight);
    this.sunLight = new THREE.DirectionalLight('#fff0d4', 1.42);
    this.sunLight.position.set(18, 42, -26);
    this.scene.add(this.sunLight);
    this.hemiLight = new THREE.HemisphereLight('#cde2f8', '#8a7358', 0.44);
    this.scene.add(this.hemiLight);

    for (let i = 0; i < 4; i++) {
      const pl = new THREE.PointLight('#ffefd4', 0.92, 26, 1.5);
      pl.visible = true;
      this.scene.add(pl);
      this.pooledPointLights.push(pl);
    }

    // =========================================================================
    // ULTRA-HD 4K-GRADE ARCHITECTURAL PBR + CLEARCOAT + ANIME CEL MATERIALS
    // =========================================================================
    const wallWainscotMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      map: this.tex.wallWainscot ?? undefined,
      bumpMap: this.tex.wallWainscotBump ?? undefined,
      bumpScale: 0.018,
      roughness: 0.76,
      metalness: 0.02,
    });
    const wallCreamMat = new THREE.MeshStandardMaterial({ color: '#efe9dc', roughness: 0.78 });
    const wainscotMat = new THREE.MeshStandardMaterial({ color: '#c4b89c', roughness: 0.74 });
    const columnTrimMat = new THREE.MeshStandardMaterial({ color: '#e2dac9', roughness: 0.68 });
    const ceilingMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      map: this.tex.ceilingGrid ?? undefined,
      roughness: 0.86,
    });
    const ceilingPlainMat = new THREE.MeshStandardMaterial({ color: '#f7f5ef', roughness: 0.86 });
    const floorTileMat = new THREE.MeshPhysicalMaterial({
      color: '#ffffff',
      map: this.tex.corridorTile ?? undefined,
      bumpMap: this.tex.corridorTileBump ?? undefined,
      bumpScale: 0.01,
      roughness: 0.22,
      metalness: 0.04,
      clearcoat: 0.65,
      clearcoatRoughness: 0.16,
      envMapIntensity: 0.68,
    });
    const floorWoodMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      map: this.tex.classroomWood ?? undefined,
      bumpMap: this.tex.classroomWoodBump ?? undefined,
      bumpScale: 0.014,
      roughness: 0.44,
      metalness: 0.03,
    });
    const floorLabMat = new THREE.MeshPhysicalMaterial({
      color: '#dfe5ea',
      map: this.tex.corridorTile ?? undefined,
      bumpMap: this.tex.corridorTileBump ?? undefined,
      bumpScale: 0.008,
      roughness: 0.28,
      clearcoat: 0.45,
      clearcoatRoughness: 0.2,
    });
    const floorStaffMat = new THREE.MeshPhysicalMaterial({
      color: '#e0ebe5',
      map: this.tex.corridorTile ?? undefined,
      bumpMap: this.tex.corridorTileBump ?? undefined,
      bumpScale: 0.008,
      roughness: 0.3,
      clearcoat: 0.42,
      clearcoatRoughness: 0.22,
    });
    const floorGymMat = new THREE.MeshPhysicalMaterial({
      color: '#ffffff',
      map: this.tex.gymWood ?? undefined,
      roughness: 0.32,
      clearcoat: 0.55,
      clearcoatRoughness: 0.18,
    });
    const floorConcreteMat = new THREE.MeshStandardMaterial({ color: '#b4b9c0', roughness: 0.84 });
    const stairStepMat = new THREE.MeshStandardMaterial({ color: '#dcd7cd', roughness: 0.58 });
    const woodDoorMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      map: this.tex.doorWoodGlass ?? undefined,
      roughness: 0.48,
      metalness: 0.04,
    });
    const woodOakMat = new THREE.MeshStandardMaterial({ color: '#b4834e', roughness: 0.52, metalness: 0.04 });
    const woodDarkMat = new THREE.MeshStandardMaterial({ color: '#6b4a2e', roughness: 0.58, metalness: 0.04 });
    const metalMat = new THREE.MeshStandardMaterial({ color: '#738294', roughness: 0.3, metalness: 0.65 });
    const chromeMat = new THREE.MeshStandardMaterial({ color: '#dfe7ef', roughness: 0.16, metalness: 0.88 });
    const steelLightMat = new THREE.MeshStandardMaterial({ color: '#cfd9e2', roughness: 0.28, metalness: 0.56 });
    const mintPanelMat = new THREE.MeshStandardMaterial({ color: '#86b89e', roughness: 0.54 });
    const darkIronMat = new THREE.MeshStandardMaterial({ color: '#263445', roughness: 0.38, metalness: 0.52 });
    const pianoBlackMat = new THREE.MeshPhysicalMaterial({
      color: '#0e131a',
      roughness: 0.08,
      metalness: 0.16,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      envMapIntensity: 1.15,
    });
    const brassMat = new THREE.MeshStandardMaterial({ color: '#d9ae52', roughness: 0.24, metalness: 0.84 });
    const orangeStoolMat = new THREE.MeshStandardMaterial({ color: '#f07128', roughness: 0.42 });
    const blueChairMat = new THREE.MeshStandardMaterial({ color: '#2e6eb0', roughness: 0.48 });
    const greenChairMat = new THREE.MeshStandardMaterial({ color: '#3b8c5a', roughness: 0.5 });
    const foliageMat = new THREE.MeshStandardMaterial({ color: '#458f48', roughness: 0.74 });
    const foliageLightMat = new THREE.MeshStandardMaterial({ color: '#62b358', roughness: 0.72 });
    const velvetRedMat = new THREE.MeshStandardMaterial({ color: '#8e1f2b', roughness: 0.84 });
    const curtainCreamMat = new THREE.MeshStandardMaterial({
      color: '#f8f4ea',
      roughness: 0.86,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
    });
    const monitorScreenMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      map: this.tex.monitorScreen ?? undefined,
      emissive: '#38bdf8',
      emissiveIntensity: 0.26,
      roughness: 0.18,
    });
    const glassBalustradeMat = new THREE.MeshPhysicalMaterial({
      color: '#d4eefa',
      roughness: 0.06,
      metalness: 0.04,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      transparent: true,
      opacity: 0.32,
      depthWrite: false,
      envMapIntensity: 1.15,
    });
    this.windowBackdropMat = new THREE.MeshBasicMaterial({
      color: '#f4f1ea',
      map: this.tex.windowBackdrop ?? this.tex.windowPane ?? undefined,
    });
    const windowGlassRealMat = new THREE.MeshPhysicalMaterial({
      color: '#e6f6ff',
      roughness: 0.05,
      metalness: 0.06,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      reflectivity: 0.92,
      transparent: true,
      opacity: 0.13,
      depthWrite: false,
      envMapIntensity: 1.15,
      side: THREE.DoubleSide,
    });
    const borosilicateGlassMat = createBorosilicateGlassMat();
    const rubberBlackMat = new THREE.MeshStandardMaterial({ color: '#1b2028', roughness: 0.82, metalness: 0.05 });
    const ceramicSinkMat = new THREE.MeshPhysicalMaterial({
      color: '#f4f7f9',
      roughness: 0.18,
      clearcoat: 0.85,
      clearcoatRoughness: 0.12,
    });
    const redSafetyMat = new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.32, metalness: 0.25 });
    const roofTileConcreteMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      map: this.tex.roofConcrete ?? undefined,
      roughness: 0.84,
      metalness: 0.02,
    });
    const chainLinkFenceMat = new THREE.MeshStandardMaterial({
      color: '#e2e8f0',
      map: this.tex.chainLinkFence ?? undefined,
      transparent: true,
      alphaTest: 0.18,
      roughness: 0.36,
      metalness: 0.72,
      side: THREE.DoubleSide,
    });
    const bookshelfMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      map: this.tex.bookshelfSpines ?? undefined,
      roughness: 0.7,
    });
    const whiteMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.52 });
    const ceramicPotMat = new THREE.MeshStandardMaterial({ color: '#c47b4e', roughness: 0.64 });

    const detailMats: SchoolDetailMaterials = {
      woodOak: woodOakMat,
      woodDark: woodDarkMat,
      chrome: chromeMat,
      steelLight: steelLightMat,
      darkIron: darkIronMat,
      brass: brassMat,
      white: whiteMat,
      orangeStool: orangeStoolMat,
      blueChair: blueChairMat,
      greenChair: greenChairMat,
      monitorScreen: monitorScreenMat,
      glassClear: windowGlassRealMat,
      borosilicateGlass: borosilicateGlassMat,
      rubberBlack: rubberBlackMat,
      ceramicSink: ceramicSinkMat,
      redSafety: redSafetyMat,
    };

    this.principalSealMat = new THREE.MeshStandardMaterial({
      map: this.tex.mascotSeal ?? undefined,
      color: '#e0f2fe',
      emissive: '#38bdf8',
      emissiveIntensity: 0.35,
      roughness: 0.38,
    });
    this.generatorIndicatorMat = new THREE.MeshStandardMaterial({
      color: '#ef4444',
      emissive: '#ef4444',
      emissiveIntensity: 0.68,
      roughness: 0.35,
    });

    // =========================================================================
    // ARCHITECTURAL BUILDER HELPERS
    // =========================================================================
    const addStaticBox = (
      parent: THREE.Group,
      w: number,
      h: number,
      d: number,
      x: number,
      y: number,
      z: number,
      mat: THREE.Material,
      collidable = true,
      isWall = false
    ): THREE.Mesh => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      m.position.set(x, y, z);
      parent.add(m);
      if (collidable) {
        const box: ColliderBox = {
          minX: x - w * 0.5,
          maxX: x + w * 0.5,
          minY: y - h * 0.5,
          maxY: y + h * 0.5,
          minZ: z - d * 0.5,
          maxZ: z + d * 0.5,
        };
        this.staticColliders.push(box);
        if (isWall) this.wallColliders.push(box);
      }
      return m;
    };

    const registerRoom = (
      id: string,
      name: string,
      floor: NavFloorId,
      minX: number,
      maxX: number,
      minZ: number,
      maxZ: number,
      surface: SurfaceTag,
      anchorX?: number,
      anchorZ?: number
    ) => {
      this.rooms.push({ id, name, floor, minX, maxX, minZ, maxZ, surface });
      this.roomAuditDefs.push({
        id,
        name,
        floor,
        anchor: {
          x: anchorX ?? (minX + maxX) * 0.5,
          z: anchorZ ?? (minZ + maxZ) * 0.5,
        },
        bounds: { minX, maxX, minZ, maxZ },
      });
    };

    const addRoomPlaque = (parent: THREE.Group, text: string, x: number, y: number, z: number, rotY = 0) => {
      if (typeof document === 'undefined') return;
      const c = document.createElement('canvas');
      c.width = 256;
      c.height = 72;
      const ctx = c.getContext('2d');
      if (!ctx) return;
      ctx.fillStyle = '#f8f5ec';
      ctx.fillRect(0, 0, 256, 72);
      ctx.strokeStyle = '#7c5832';
      ctx.lineWidth = 8;
      ctx.strokeRect(4, 4, 248, 64);
      ctx.fillStyle = '#1e293b';
      ctx.font = 'bold 28px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, 128, 37);
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      const mat = new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide });
      const sign = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.2, 0.04), mat);
      sign.position.set(x, y, z);
      sign.rotation.y = rotY;
      parent.add(sign);
    };

    const addWallWithDoor = (opts: {
      parent: THREE.Group;
      floor: NavFloorId;
      floorY: number;
      axis: 'x' | 'z';
      fixedCoord: number;
      start: number;
      end: number;
      doorCenter: number;
      doorWidth?: number;
      doorId: string;
      doorLabel: string;
      plaqueText?: string;
      lockedByKey?: string;
      sealed?: boolean;
      wallMat?: THREE.Material;
    }) => {
      const h = 3.45;
      const th = 0.22;
      const dw = opts.doorWidth ?? 1.45;
      const doorH = 2.24;
      const dStart = opts.doorCenter - dw * 0.5;
      const dEnd = opts.doorCenter + dw * 0.5;
      const wMat = opts.wallMat ?? wallWainscotMat;

      if (opts.axis === 'x') {
        if (dStart > opts.start + 0.05) {
          const w1 = dStart - opts.start;
          addStaticBox(opts.parent, w1, h, th, opts.start + w1 * 0.5, opts.floorY + h * 0.5, opts.fixedCoord, wMat, true, true);
        }
        if (opts.end > dEnd + 0.05) {
          const w2 = opts.end - dEnd;
          addStaticBox(opts.parent, w2, h, th, dEnd + w2 * 0.5, opts.floorY + h * 0.5, opts.fixedCoord, wMat, true, true);
        }
        // Transom header & crisp dark-oak door jambs
        addStaticBox(opts.parent, dw, h - doorH, th, opts.doorCenter, opts.floorY + doorH + (h - doorH) * 0.5, opts.fixedCoord, wallCreamMat, false);
        addStaticBox(opts.parent, 0.08, doorH, th + 0.05, dStart, opts.floorY + doorH * 0.5, opts.fixedCoord, woodDarkMat, false);
        addStaticBox(opts.parent, 0.08, doorH, th + 0.05, dEnd, opts.floorY + doorH * 0.5, opts.fixedCoord, woodDarkMat, false);
        addStaticBox(opts.parent, dw + 0.14, 0.09, th + 0.06, opts.doorCenter, opts.floorY + doorH + 0.04, opts.fixedCoord, woodDarkMat, false);
        if (opts.plaqueText) {
          const plaqueZ = opts.fixedCoord > 9.0 ? opts.fixedCoord - 0.18 : opts.fixedCoord + 0.18;
          addRoomPlaque(opts.parent, opts.plaqueText, opts.doorCenter, opts.floorY + doorH + 0.28, plaqueZ, 0);
        }
      } else {
        if (dStart > opts.start + 0.05) {
          const d1 = dStart - opts.start;
          addStaticBox(opts.parent, th, h, d1, opts.fixedCoord, opts.floorY + h * 0.5, opts.start + d1 * 0.5, wMat, true, true);
        }
        if (opts.end > dEnd + 0.05) {
          const d2 = opts.end - dEnd;
          addStaticBox(opts.parent, th, h, d2, opts.fixedCoord, opts.floorY + h * 0.5, dEnd + d2 * 0.5, wMat, true, true);
        }
        addStaticBox(opts.parent, th, h - doorH, dw, opts.fixedCoord, opts.floorY + doorH + (h - doorH) * 0.5, opts.doorCenter, wallCreamMat, false);
        addStaticBox(opts.parent, th + 0.05, doorH, 0.08, opts.fixedCoord, opts.floorY + doorH * 0.5, dStart, woodDarkMat, false);
        addStaticBox(opts.parent, th + 0.05, doorH, 0.08, opts.fixedCoord, opts.floorY + doorH * 0.5, dEnd, woodDarkMat, false);
        addStaticBox(opts.parent, th + 0.06, 0.09, dw + 0.14, opts.fixedCoord, opts.floorY + doorH + 0.04, opts.doorCenter, woodDarkMat, false);
      }

      const pivot = new THREE.Group();
      if (opts.axis === 'x') {
        pivot.position.set(dStart, opts.floorY, opts.fixedCoord);
      } else {
        pivot.position.set(opts.fixedCoord, opts.floorY, dStart);
      }

      const leafMat = opts.sealed ? darkIronMat : woodDoorMat;
      const leafGeo = opts.axis === 'x' ? new THREE.BoxGeometry(dw - 0.04, doorH - 0.04, 0.07) : new THREE.BoxGeometry(0.07, doorH - 0.04, dw - 0.04);
      const leaf = new THREE.Mesh(leafGeo, leafMat);
      if (opts.axis === 'x') {
        leaf.position.set(dw * 0.5, doorH * 0.5, 0);
      } else {
        leaf.position.set(0, doorH * 0.5, dw * 0.5);
      }
      pivot.add(leaf);

      const knob = new THREE.Mesh(new THREE.SphereGeometry(0.046, 10, 10), brassMat);
      if (opts.axis === 'x') {
        knob.position.set(dw - 0.18, 1.0, 0.065);
      } else {
        knob.position.set(0.065, 1.0, dw - 0.18);
      }
      pivot.add(knob);

      if (opts.sealed) {
        const emblem = new THREE.Mesh(new THREE.PlaneGeometry(0.76, 0.76), this.principalSealMat);
        if (opts.axis === 'x') {
          emblem.position.set(dw * 0.5, 1.38, -0.05);
          emblem.rotation.y = Math.PI;
        } else {
          emblem.position.set(-0.05, 1.38, dw * 0.5);
          emblem.rotation.y = -Math.PI * 0.5;
        }
        pivot.add(emblem);
      }

      opts.parent.add(pivot);

      const center = opts.axis === 'x'
        ? new THREE.Vector3(opts.doorCenter, opts.floorY + 1.15, opts.fixedCoord)
        : new THREE.Vector3(opts.fixedCoord, opts.floorY + 1.15, opts.doorCenter);

      const collider: ColliderBox = opts.axis === 'x'
        ? {
            minX: dStart + 0.03,
            maxX: dEnd - 0.03,
            minY: opts.floorY,
            maxY: opts.floorY + doorH,
            minZ: opts.fixedCoord - 0.11,
            maxZ: opts.fixedCoord + 0.11,
          }
        : {
            minX: opts.fixedCoord - 0.11,
            maxX: opts.fixedCoord + 0.11,
            minY: opts.floorY,
            maxY: opts.floorY + doorH,
            minZ: dStart + 0.03,
            maxZ: dEnd - 0.03,
          };

      this.doors.push({
        id: opts.doorId,
        label: opts.doorLabel,
        floor: opts.floor,
        pivot,
        center,
        axis: opts.axis,
        width: dw,
        open: false,
        angle: 0,
        targetAngle: 0,
        lockedByKey: opts.lockedByKey,
        sealed: opts.sealed,
        collider,
      });

      if (!opts.sealed) {
        this.doorAuditDefs.push({
          id: opts.doorId,
          name: opts.doorLabel,
          floor: opts.floor,
          axis: opts.axis,
          fixedCoord: opts.fixedCoord,
          spanStart: dStart,
          spanEnd: dEnd,
        });
      }
    };

    const addPoster = (
      parent: THREE.Group,
      tex: THREE.Texture | null,
      w: number,
      h: number,
      x: number,
      y: number,
      z: number,
      rotY: number
    ) => {
      if (!tex) return;
      const m = new THREE.Mesh(
        new THREE.PlaneGeometry(w, h),
        new THREE.MeshBasicMaterial({ map: tex })
      );
      m.position.set(x, y, z);
      m.rotation.y = rotY;
      parent.add(m);
    };

    const addExitSign = (parent: THREE.Group, x: number, y: number, z: number, rotY = 0) => {
      const m = new THREE.MeshStandardMaterial({
        map: this.tex.exitSign ?? undefined,
        color: '#ecfdf5',
        emissive: '#10b981',
        emissiveIntensity: 0.56,
        roughness: 0.38,
      });
      this.exitSignMats.push(m);
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.28, 0.07), m);
      box.position.set(x, y, z);
      box.rotation.y = rotY;
      parent.add(box);
    };

    const addCeilingLightStrip = (parent: THREE.Group, x: number, y: number, z: number, w = 2.0) => {
      // Recessed metallic housing + soft glowing warm twin-tube fluorescent diffuser
      addStaticBox(parent, w + 0.14, 0.04, 0.32, x, y + 0.02, z, steelLightMat, false);
      const m = new THREE.MeshStandardMaterial({
        color: '#f5f4ef',
        emissive: '#fff4dc',
        emissiveIntensity: 0.36,
        roughness: 0.28,
      });
      this.corridorBulbMats.push(m);
      const fixture = new THREE.Mesh(new THREE.BoxGeometry(w, 0.05, 0.22), m);
      fixture.position.set(x, y - 0.01, z);
      parent.add(fixture);
    };

    // Sculpted HD Potted Plant in Wooden/Terracotta Planter (matching Main Lobby & Staircase Design!)
    const addPottedPlant = (parent: THREE.Group, x: number, floorY: number, z: number, scale = 1.0) => {
      const pg = new THREE.Group();
      pg.position.set(x, floorY, z);
      pg.scale.setScalar(scale);
      const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.21, 0.48, 12), ceramicPotMat);
      pot.position.y = 0.24;
      const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.31, 0.3, 0.06, 12), woodDarkMat);
      rim.position.y = 0.47;
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.06, 0.55, 8), woodDarkMat);
      trunk.position.y = 0.68;
      pg.add(pot, rim, trunk);
      // Multi-tiered lush anime foliage clusters
      const tufts: Array<[number, number, number, number, boolean]> = [
        [0, 1.02, 0, 0.32, false],
        [-0.22, 0.88, 0.14, 0.22, true],
        [0.24, 0.9, -0.1, 0.23, false],
        [0.06, 1.24, 0.08, 0.24, true],
        [-0.14, 1.12, -0.18, 0.2, false],
      ];
      for (const [fx, fy, fz, r, light] of tufts) {
        const b = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 1), light ? foliageLightMat : foliageMat);
        b.position.set(fx, fy, fz);
        pg.add(b);
      }
      parent.add(pg);
    };

    const addWallClock = (parent: THREE.Group, x: number, y: number, z: number, radius: number, rotY: number) => {
      const g = new THREE.Group();
      g.position.set(x, y, z);
      g.rotation.y = rotY;
      const rim = new THREE.Mesh(new THREE.CylinderGeometry(radius + 0.06, radius + 0.06, 0.09, 28), darkIronMat);
      rim.rotation.x = Math.PI * 0.5;
      g.add(rim);
      const face = new THREE.Mesh(
        new THREE.CircleGeometry(radius, 28),
        this.tex.clockFace ? new THREE.MeshBasicMaterial({ map: this.tex.clockFace }) : new THREE.MeshBasicMaterial({ color: '#ffffff' })
      );
      face.position.z = 0.048;
      g.add(face);
      parent.add(g);
    };

    // REAL SEE-THROUGH 3D ARCHITECTURAL WINDOW (Crystal-Clear Reflective Glass Looking Out at Real 3D Campus World + Deep Aluminum Frame/Mullions/Latches + Oak Sill + Curtains + Sunbeams!)
    const addWindowBand = (
      parent: THREE.Group,
      x: number,
      floorY: number,
      z: number,
      width: number,
      rotY: number,
      height = 1.96,
      withCurtains = false,
      sillOffset = 0.94
    ) => {
      const wg = new THREE.Group();
      wg.position.set(x, floorY + sillOffset + height * 0.5, z);
      wg.rotation.y = rotY;

      // 1. Crystal-Clear Physical Reflective Glass Pane — lets player SEE RIGHT OUTSIDE to 3D trees, sports ground, mountains & sky!
      const glassPane = new THREE.Mesh(new THREE.PlaneGeometry(width - 0.06, height - 0.06), windowGlassRealMat);
      glassPane.position.z = 0.0;
      glassPane.renderOrder = 2;
      glassPane.userData.__skipAnimeOutline = true;
      glassPane.name = 'school_window_glass';
      wg.add(glassPane);

      // 2. Deep Architectural Wall Reveal Casing + Anodized Aluminum Perimeter Frame, Transom Bar & Sliding Mullions
      const frameD = 0.28;
      const topBar = new THREE.Mesh(new THREE.BoxGeometry(width + 0.14, 0.08, frameD), steelLightMat);
      topBar.position.set(0, height * 0.5 + 0.02, 0.0);
      const botTrack = new THREE.Mesh(new THREE.BoxGeometry(width + 0.08, 0.06, frameD), steelLightMat);
      botTrack.position.set(0, -height * 0.5 + 0.01, 0.0);
      const leftJamb = new THREE.Mesh(new THREE.BoxGeometry(0.08, height + 0.08, frameD), steelLightMat);
      leftJamb.position.set(-width * 0.5, 0, 0.0);
      const rightJamb = leftJamb.clone();
      rightJamb.position.x = width * 0.5;
      wg.add(topBar, botTrack, leftJamb, rightJamb);

      // Horizontal transom rail (upper vent sash, authentic Japanese school window!)
      const transomY = height * 0.21;
      const transom = new THREE.Mesh(new THREE.BoxGeometry(width - 0.04, 0.055, 0.075), steelLightMat);
      transom.position.set(0, transomY, 0.01);
      wg.add(transom);

      // Vertical sliding sash mullions + brushed chrome latch handles
      const paneCount = Math.max(2, Math.round(width / 1.35));
      for (let i = 1; i < paneCount; i++) {
        const mx = -width * 0.5 + (i / paneCount) * width;
        const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.052, height - 0.04, 0.068), steelLightMat);
        mullion.position.set(mx, 0, 0.012);
        wg.add(mullion);
        const latch = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.12, 0.03), chromeMat);
        latch.position.set(mx + 0.02, -height * 0.08, 0.052);
        wg.add(latch);
      }

      // 3. Sculpted 3D Beveled Honey-Oak Interior Window Sill
      const sill = new THREE.Mesh(new THREE.BoxGeometry(width + 0.22, 0.068, 0.28), woodOakMat);
      sill.position.set(0, -height * 0.5 - 0.036, 0.09);
      wg.add(sill);

      // 4. Sculpted Pleated Translucent Classroom Curtains + Brushed Steel Curtain Rail
      if (withCurtains) {
        const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, width + 0.3, 8), chromeMat);
        rod.rotation.z = Math.PI * 0.5;
        rod.position.set(0, height * 0.5 + 0.08, 0.17);
        wg.add(rod);
        for (const side of [-1, 1]) {
          for (let fold = 0; fold < 3; fold++) {
            const fx = side * (width * 0.5 - 0.04 - fold * 0.11);
            const fz = 0.155 + (fold % 2 === 0 ? 0.022 : -0.012);
            const pleat = new THREE.Mesh(
              new THREE.CylinderGeometry(0.052, 0.062, height + 0.14, 8),
              curtainCreamMat
            );
            pleat.position.set(fx, -0.02, fz);
            pleat.userData.__skipAnimeOutline = true;
            wg.add(pleat);
          }
        }
      }

      // 5. Soft Golden Japanese Anime Sunlight Shaft pouring inward onto polished floors!
      if (width >= 2.2) {
        const beam = buildWindowSunbeam(width, height, 3.4);
        beam.position.set(0, -height * 0.18, 1.55);
        beam.userData.__noStaticBatch = true;
        wg.add(beam);
        this.windowSunbeams.push(beam);
      }

      parent.add(wg);
    };

    /**
     * Builds a TRUE PUNCTURED Exterior Perimeter Wall with real open window apertures!
     * Solid spandrel below sill + vertical piers between windows + top lintel above windows,
     * leaving the glass openings 100% open to the 3D Outside Campus World behind them!
     */
    const addExteriorWallWithWindows = (opts: {
      parent: THREE.Group;
      floorY: number;
      axis: 'x' | 'z';
      fixedCoord: number;
      start: number;
      end: number;
      inwardRotY: number;
      windows: Array<{ center: number; width: number; sill?: number; height?: number; curtains?: boolean; noWindowFrame?: boolean }>;
      wallMat?: THREE.Material;
    }) => {
      const h = 3.45;
      const th = 0.24;
      const wMat = opts.wallMat ?? wallWainscotMat;
      const sorted = [...opts.windows].sort((a, b) => a.center - b.center);
      let cursor = opts.start;

      const emitSeg = (s0: number, s1: number, y0: number, y1: number) => {
        const len = s1 - s0;
        const segH = y1 - y0;
        if (len < 0.04 || segH < 0.04) return;
        const midS = (s0 + s1) * 0.5;
        const midY = opts.floorY + (y0 + y1) * 0.5;
        if (opts.axis === 'x') {
          addStaticBox(opts.parent, len, segH, th, midS, midY, opts.fixedCoord, wMat, false);
        } else {
          addStaticBox(opts.parent, th, segH, len, opts.fixedCoord, midY, midS, wMat, false);
        }
      };

      for (const win of sorted) {
        const wStart = Math.max(opts.start, win.center - win.width * 0.5);
        const wEnd = Math.min(opts.end, win.center + win.width * 0.5);
        const sill = win.sill ?? 0.94;
        const wh = win.height ?? 2.02;
        if (wStart > cursor + 0.04) {
          emitSeg(cursor, wStart, 0, h);
        }
        // Lower spandrel wall below sill + upper lintel above window head
        emitSeg(wStart, wEnd, 0, sill);
        emitSeg(wStart, wEnd, sill + wh, h);
        if (!win.noWindowFrame) {
          if (opts.axis === 'x') {
            addWindowBand(opts.parent, win.center, opts.floorY, opts.fixedCoord, win.width, opts.inwardRotY, wh, Boolean(win.curtains), sill);
          } else {
            addWindowBand(opts.parent, opts.fixedCoord, opts.floorY, win.center, win.width, opts.inwardRotY, wh, Boolean(win.curtains), sill);
          }
        }
        cursor = Math.max(cursor, wEnd);
      }
      if (opts.end > cursor + 0.04) {
        emitSeg(cursor, opts.end, 0, h);
      }

      // Continuous invisible perimeter wall collider (keeps player safely inside without blocking vision!)
      const totalLen = opts.end - opts.start;
      const midSpan = (opts.start + opts.end) * 0.5;
      const col: ColliderBox =
        opts.axis === 'x'
          ? {
              minX: midSpan - totalLen * 0.5,
              maxX: midSpan + totalLen * 0.5,
              minY: opts.floorY,
              maxY: opts.floorY + h,
              minZ: opts.fixedCoord - th * 0.5,
              maxZ: opts.fixedCoord + th * 0.5,
            }
          : {
              minX: opts.fixedCoord - th * 0.5,
              maxX: opts.fixedCoord + th * 0.5,
              minY: opts.floorY,
              maxY: opts.floorY + h,
              minZ: midSpan - totalLen * 0.5,
              maxZ: midSpan + totalLen * 0.5,
            };
      this.staticColliders.push(col);
      this.wallColliders.push(col);
    };

    /**
     * Builds a TRUE HOLLOW 3D INTERACTIVE CABINET / CHAMBER (Swing Double Doors or Sliding Filing Drawers)
     * filled with visible interior shelves & items (reagent bottles, books, folders!) so opening ANY
     * chamber visibly swings/slides open in 3D!
     */
    const addInteractiveCabinet = (opts: {
      parent: THREE.Group;
      id: string;
      label: string;
      x: number;
      floorY: number;
      z: number;
      rotY: number;
      w?: number;
      h?: number;
      d?: number;
      style: 'wood_books' | 'glass_reagent' | 'steel_filing' | 'glass_office';
    }) => {
      const w = opts.w ?? 1.1;
      const h = opts.h ?? 1.85;
      const d = opts.d ?? 0.46;
      const cg = new THREE.Group();
      cg.position.set(opts.x, opts.floorY, opts.z);
      cg.rotation.y = opts.rotY;
      cg.name = `school_chamber_${opts.id}`;

      const bodyMat =
        opts.style === 'steel_filing'
          ? steelLightMat
          : opts.style === 'glass_reagent' || opts.style === 'wood_books'
            ? woodOakMat
            : whiteMat;
      const innerBackMat = opts.style === 'steel_filing' ? darkIronMat : woodDarkMat;

      // True hollow cabinet carcass: back, left, right, top, bottom + 3 interior shelves!
      const back = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.04), innerBackMat);
      back.position.set(0, h * 0.5, -d * 0.5 + 0.02);
      const sideL = new THREE.Mesh(new THREE.BoxGeometry(0.04, h, d), bodyMat);
      sideL.position.set(-w * 0.5 + 0.02, h * 0.5, 0);
      const sideR = sideL.clone();
      sideR.position.x = w * 0.5 - 0.02;
      const top = new THREE.Mesh(new THREE.BoxGeometry(w + 0.04, 0.045, d + 0.03), bodyMat);
      top.position.set(0, h - 0.022, 0);
      const bot = new THREE.Mesh(new THREE.BoxGeometry(w, 0.06, d), bodyMat);
      bot.position.set(0, 0.03, 0);
      cg.add(back, sideL, sideR, top, bot);

      for (let s = 1; s <= 3; s++) {
        const sy = (s / 4) * h;
        const shelf = new THREE.Mesh(new THREE.BoxGeometry(w - 0.08, 0.028, d - 0.08), bodyMat);
        shelf.position.set(0, sy, -0.01);
        cg.add(shelf);
        // Populate visible 3D interior items on each shelf!
        if (opts.style === 'glass_reagent') {
          const cols = ['#2563eb', '#10b981', '#eab308', '#9333ea', '#ec4899'];
          for (let b = 0; b < 4; b++) {
            const bx = -w * 0.34 + b * (w * 0.22);
            const bottle = buildReagentBottle(borosilicateGlassMat, (b + s) % 2 === 0, cols[(b + s) % cols.length]);
            bottle.scale.setScalar(0.85);
            bottle.position.set(bx, sy + 0.014, 0.0);
            cg.add(bottle);
          }
        } else if (opts.style === 'wood_books' || opts.style === 'glass_office') {
          const cols = ['#c84b31', '#2d6a9f', '#3d8b5b', '#d49a2a', '#6d4c9a'];
          for (let b = 0; b < 6; b++) {
            const book = new THREE.Mesh(
              new THREE.BoxGeometry(0.075, 0.22 + (b % 3) * 0.03, 0.24),
              new THREE.MeshStandardMaterial({ color: cols[(b + s) % cols.length], roughness: 0.72 })
            );
            book.position.set(-w * 0.36 + b * 0.135, sy + 0.13, -0.02);
            cg.add(book);
          }
        }
      }

      const forwardWorld = new THREE.Vector3(0, 0, 1).applyAxisAngle(new THREE.Vector3(0, 1, 0), opts.rotY);
      const interactPos = new THREE.Vector3(opts.x, opts.floorY + 1.05, opts.z).addScaledVector(forwardWorld, d * 0.65);

      if (opts.style === 'steel_filing') {
        // 3 stacked metal filing drawers — middle+upper drawer slides smoothly forward with manila folders!
        const drawerGroup = new THREE.Group();
        drawerGroup.position.set(0, 0.92, d * 0.5 - 0.02);
        const face = new THREE.Mesh(new THREE.BoxGeometry(w - 0.08, 0.42, 0.035), steelLightMat);
        const handle = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.026, 0.035), chromeMat);
        handle.position.set(0, 0.05, 0.03);
        const labelSlot = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.06, 0.012), whiteMat);
        labelSlot.position.set(0, 0.12, 0.02);
        const tray = new THREE.Mesh(new THREE.BoxGeometry(w - 0.14, 0.24, d - 0.1), darkIronMat);
        tray.position.set(0, -0.06, -(d - 0.1) * 0.5);
        drawerGroup.add(face, handle, labelSlot, tray);
        // Manila folders tucked inside sliding drawer
        for (let f = 0; f < 4; f++) {
          const folder = new THREE.Mesh(
            new THREE.BoxGeometry(w - 0.22, 0.22, 0.022),
            new THREE.MeshStandardMaterial({ color: f % 2 === 0 ? '#fde68a' : '#fef3c7', roughness: 0.75 })
          );
          folder.position.set(0, 0.02, -0.08 - f * 0.065);
          drawerGroup.add(folder);
        }
        cg.add(drawerGroup);

        // Static lower & upper drawer faces
        for (const dy of [0.32, 1.48]) {
          const sf = new THREE.Mesh(new THREE.BoxGeometry(w - 0.08, 0.42, 0.035), steelLightMat);
          sf.position.set(0, dy, d * 0.5 - 0.02);
          const sh = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.026, 0.035), chromeMat);
          sh.position.set(0, dy + 0.05, d * 0.5 + 0.01);
          cg.add(sf, sh);
        }

        this.chambers.push({
          id: opts.id,
          label: opts.label,
          kind: 'slide_drawer',
          pivotA: drawerGroup,
          closedPos: drawerGroup.position.clone(),
          slideDelta: new THREE.Vector3(0, 0, 0.36),
          pos: interactPos,
          open: false,
          progress: 0,
          interactive: true,
        });
      } else {
        // Real hinged double doors (glass-framed for reagent/office, solid oak for classroom/library)!
        const doorW = (w - 0.08) * 0.5;
        const doorH = h - 0.12;
        const isGlazed = opts.style === 'glass_reagent' || opts.style === 'glass_office';
        const makeDoorLeaf = (side: -1 | 1): THREE.Group => {
          const piv = new THREE.Group();
          piv.position.set(side * (w * 0.5 - 0.04), 0.06, d * 0.5 - 0.02);
          const cx = -side * (doorW * 0.5);
          if (isGlazed) {
            // 4 perimeter wooden/white stiles + transparent physical glass pane!
            const stL = new THREE.Mesh(new THREE.BoxGeometry(0.055, doorH, 0.034), bodyMat);
            stL.position.set(cx - doorW * 0.5 + 0.028, doorH * 0.5, 0);
            const stR = new THREE.Mesh(new THREE.BoxGeometry(0.055, doorH, 0.034), bodyMat);
            stR.position.set(cx + doorW * 0.5 - 0.028, doorH * 0.5, 0);
            const stT = new THREE.Mesh(new THREE.BoxGeometry(doorW, 0.06, 0.034), bodyMat);
            stT.position.set(cx, doorH - 0.03, 0);
            const stB = new THREE.Mesh(new THREE.BoxGeometry(doorW, 0.12, 0.034), bodyMat);
            stB.position.set(cx, 0.06, 0);
            const pane = new THREE.Mesh(new THREE.PlaneGeometry(doorW - 0.1, doorH - 0.18), borosilicateGlassMat);
            pane.position.set(cx, doorH * 0.5 + 0.02, 0);
            pane.renderOrder = 3;
            pane.userData.__skipAnimeOutline = true;
            piv.add(stL, stR, stT, stB, pane);
          } else {
            const slab = new THREE.Mesh(new THREE.BoxGeometry(doorW - 0.015, doorH, 0.034), bodyMat);
            slab.position.set(cx, doorH * 0.5, 0);
            const trim = new THREE.Mesh(new THREE.BoxGeometry(doorW - 0.1, doorH - 0.22, 0.012), woodDarkMat);
            trim.position.set(cx, doorH * 0.5, 0.018);
            piv.add(slab, trim);
          }
          const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.14, 8), chromeMat);
          knob.position.set(cx - side * (doorW * 0.5 - 0.06), doorH * 0.5, 0.032);
          piv.add(knob);
          return piv;
        };
        const pivL = makeDoorLeaf(-1);
        const pivR = makeDoorLeaf(1);
        cg.add(pivL, pivR);

        this.chambers.push({
          id: opts.id,
          label: opts.label,
          kind: 'swing_double',
          pivotA: pivL,
          pivotB: pivR,
          openAngle: Math.PI * 0.58,
          pos: interactPos,
          open: false,
          progress: 0,
          interactive: true,
        });
      }

      cg.userData.__noStaticBatch = true;
      opts.parent.add(cg);

      // Compute tight axis-aligned collider for the cabinet body
      const rot90 = Math.abs(Math.sin(opts.rotY)) > 0.7;
      const hx = (rot90 ? d : w) * 0.5;
      const hz = (rot90 ? w : d) * 0.5;
      this.staticColliders.push({
        minX: opts.x - hx,
        maxX: opts.x + hx,
        minY: opts.floorY,
        maxY: opts.floorY + h,
        minZ: opts.z - hz,
        maxZ: opts.z + hz,
      });
    };

    const addColumn = (parent: THREE.Group, x: number, baseY: number, z: number, height: number) => {
      addStaticBox(parent, 0.52, height, 0.52, x, baseY + height * 0.5, z, columnTrimMat, true);
      addStaticBox(parent, 0.64, 0.16, 0.64, x, baseY + 0.08, z, woodDarkMat, false);
      addStaticBox(parent, 0.64, 0.14, 0.64, x, baseY + height - 0.07, z, wallCreamMat, false);
    };

    const placeSchoolFurniture = (
      parent: THREE.Group,
      kind: FurnitureKind,
      x: number,
      floorY: number,
      z: number,
      rotY: number,
      roomId: string,
      opts?: { collidable?: boolean; accentColor?: number }
    ): THREE.Group => {
      const group = buildFurniture(kind, {
        floorY,
        roomId,
        expectedFacingYaw: rotY,
        accentColor: opts?.accentColor,
        chalkboardMap: kind === 'blackboard' ? this.tex.chalkboard : undefined,
      });
      const yPos = kind === 'blackboard' ? floorY + 0.95 : floorY;
      group.position.set(x, yPos, z);
      group.rotation.y = rotY;
      parent.add(group);
      this.furnitureContainers.push(group);
      if (opts?.collidable !== false) {
        const col = computeFurnitureCollider(group, 0.04);
        this.staticColliders.push(col);
      }
      return group;
    };

    // =========================================================================
    // STANDARD CLASSROOM BUILDER (Matched to "Classroom (Standard)" Render!)
    // Footprint: 16 m wide (X: 0..16), 7.8 m deep (Z: zMin..zMax)
    // =========================================================================
    const buildStandardClassroom = (
      parent: THREE.Group,
      floorY: number,
      zMin: number,
      zMax: number,
      roomId: string,
      opts?: { is1B?: boolean; hideSpotId?: string; hideLabel?: string }
    ) => {
      const midZ = (zMin + zMax) * 0.5;
      // Warm honey-oak wooden floor slab
      addStaticBox(parent, 15.6, 0.03, zMax - zMin - 0.22, 8.0, floorY + 0.015, midZ, floorWoodMat, false);
      // Raised wooden teacher podium step in front of chalkboard (matching Classroom render!)
      addStaticBox(parent, 1.55, 0.1, 4.4, 1.05, floorY + 0.05, midZ, woodOakMat, false);
      // Huge dark-green chalkboard on West Wall (X = 0.24) + iconic round classroom clock above!
      placeSchoolFurniture(parent, 'blackboard', 0.24, floorY, midZ, Math.PI * 0.5, roomId, {
        collidable: false,
      });
      addWallClock(parent, 0.22, floorY + 2.75, midZ, 0.28, Math.PI * 0.5);
      // Classroom wall PA speaker box above chalkboard right
      addStaticBox(parent, 0.14, 0.34, 0.36, 0.22, floorY + 2.72, midZ + 2.15, woodDarkMat, false);

      // Teacher Podium Desk & Detailed Swivel Chair near West Front Wall (generous 1.5 m aisles!)
      placeSchoolFurniture(parent, 'desk', 2.45, floorY, midZ, Math.PI * 0.5, roomId);
      const teacherChair = buildDetailedLibraryChair(detailMats, blueChairMat);
      teacherChair.position.set(1.74, floorY, midZ);
      teacherChair.rotation.y = Math.PI * 0.5;
      parent.add(teacherChair);
      // Teacher open ledger book + chalk box on desk
      addStaticBox(parent, 0.32, 0.03, 0.44, 2.45, floorY + 0.74, midZ - 0.18, whiteMat, false);

      // 3 columns × 3 rows of clean wooden Student Desks & Chairs facing the chalkboard (-X)
      const colXs = [5.2, 7.6, 10.0];
      const rowZs = [zMin + 1.85, midZ, zMax - 1.85];
      for (const dx of colXs) {
        for (const dz of rowZs) {
          placeSchoolFurniture(parent, 'student_desk', dx, floorY, dz, -Math.PI * 0.5, roomId);
          placeSchoolFurniture(parent, 'student_chair', dx + 0.62, floorY, dz, -Math.PI * 0.5, roomId, { collidable: false });
          // Student notebook on desktop for lived-in HD detail
          addStaticBox(parent, 0.2, 0.018, 0.26, dx - 0.04, floorY + 0.735, dz + 0.05, whiteMat, false);
        }
      }

      // Rear classroom INTERACTIVE double-door storage cabinet + student art pinboard on East Wall (X = 15.5)
      addInteractiveCabinet({
        parent,
        id: `${roomId}_cab`,
        label: `${roomId.replace('school', 'Class ')} Storage Cabinet`,
        x: 15.52,
        floorY,
        z: midZ,
        rotY: -Math.PI * 0.5,
        w: 1.35,
        h: 1.88,
        d: 0.46,
        style: 'wood_books',
      });
      addPoster(parent, this.tex.artPinboard, 2.4, 1.05, 15.78, floorY + 1.65, midZ + 2.1, -Math.PI * 0.5);
      addPottedPlant(parent, 14.6, floorY, zMax > 12 ? zMax - 1.0 : zMin + 1.0, 0.85);

      // Twin overhead fluorescent banks (exterior windows are cleanly cut into the punctured outer walls!)
      addCeilingLightStrip(parent, 5.2, floorY + 3.36, midZ - 1.4, 2.2);
      addCeilingLightStrip(parent, 5.2, floorY + 3.36, midZ + 1.4, 2.2);
      addCeilingLightStrip(parent, 10.8, floorY + 3.36, midZ - 1.4, 2.2);
      addCeilingLightStrip(parent, 10.8, floorY + 3.36, midZ + 1.4, 2.2);

      if (opts?.hideSpotId && opts?.hideLabel) {
        this.hidingSpots.push({
          id: opts.hideSpotId,
          label: opts.hideLabel,
          prompt: opts.hideLabel,
          room: roomId,
          maskKind: 'blanket',
          triggerPos: new THREE.Vector3(3.35, floorY + 0.9, midZ),
          cameraPos: new THREE.Vector3(2.4, floorY + 0.58, midZ),
          exitPos: new THREE.Vector3(3.55, floorY, midZ),
          baseYaw: Math.PI * 0.5,
        });
      }

      if (opts?.is1B) {
        // Animated sliding wooden drawer mounted on Class 1-B Teacher's Desk (slides smoothly in +X!)
        const deskDrawerRoot = new THREE.Group();
        deskDrawerRoot.position.set(2.45, floorY + 0.58, midZ);
        deskDrawerRoot.rotation.y = Math.PI * 0.5;
        deskDrawerRoot.userData.__noStaticBatch = true;
        const deskDrawer = new THREE.Group();
        const dFace = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.16, 0.03), woodOakMat);
        dFace.position.set(0, 0, 0.34);
        const dTray = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.12, 0.42), woodDarkMat);
        dTray.position.set(0, -0.02, 0.12);
        const dHandle = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.024, 0.03), brassMat);
        dHandle.position.set(0, 0, 0.37);
        deskDrawer.add(dFace, dTray, dHandle);
        deskDrawerRoot.add(deskDrawer);
        parent.add(deskDrawerRoot);
        this.chambers.push({
          id: 'h6_chamber_1b_desk',
          label: "Class 1-B Teacher's Desk Drawer",
          kind: 'slide_drawer',
          pivotA: deskDrawer,
          openAngle: 0,
          slideDist: 0.34,
          closedZ: 0,
          pos: new THREE.Vector3(2.85, floorY + 0.72, midZ),
          open: false,
          progress: 0,
          interactive: false,
        });

        // Key #1: Teacher's Desk Key sitting on the chalkboard chalk rail!
        this.registerKey(
          'teacher_desk_key',
          NAMES.keys.teacher_desk_key,
          NAMES.toasts.schoolTeacherKeyFound,
          parent,
          new THREE.Vector3(0.75, floorY + 0.95, midZ),
          '#eab308'
        );
        // Part #2: Inside Classroom 1-B Teacher's Desk Drawer (revealed when unlocked)
        this.registerPart(
          'part_h6_teacher_desk',
          NAMES.parts.teacherDeskPart,
          parent,
          new THREE.Vector3(2.88, floorY + 0.78, midZ),
          false
        );
      }
    };

    // =========================================================================
    // WALKABLE GRAND CENTRAL STAIRCASE FLIGHT (1F -> 2F -> 3F -> ROOFTOP — ZERO BLOCKING!)
    // =========================================================================
    const buildGrandStairFlight = (parent: THREE.Group, baseFloorY: number) => {
      const steps = 16;
      const stairW = STAIR_MAX_X - STAIR_MIN_X; // 6.2 m wide grand staircase
      const startZ = STAIR_START_Z; // 10.4
      const endZ = STAIR_END_Z; // 15.6 (leaves spacious 2.4 m Top Landing Z: 15.6..18.0!)
      const totalH = 3.5;
      const stepDepth = (endZ - startZ) / steps + 0.04;
      for (let s = 0; s < steps; s++) {
        const frac = (s + 0.5) / steps;
        const sz = startZ + frac * (endZ - startZ);
        const sh = ((s + 1) / steps) * totalH;
        // Sculpted pale stone riser + warm honey-oak tread cap + brushed brass anti-slip nosing
        addStaticBox(parent, stairW, 0.34, stepDepth, 30.0, baseFloorY + sh - 0.17, sz, stairStepMat, false);
        addStaticBox(parent, stairW + 0.04, 0.048, stepDepth + 0.03, 30.0, baseFloorY + sh + 0.02, sz, woodOakMat, false);
        addStaticBox(parent, stairW, 0.014, 0.025, 30.0, baseFloorY + sh + 0.048, sz - stepDepth * 0.45, brassMat, false);
      }
      // Sloped structural underside soffit beam (clean architectural finish when viewed from below!)
      const slopeAngle = -Math.atan2(totalH, endZ - startZ);
      const runLen = Math.hypot(endZ - startZ, totalH);
      const soffit = new THREE.Mesh(new THREE.BoxGeometry(stairW + 0.1, 0.24, runLen + 0.15), wallCreamMat);
      soffit.position.set(30.0, baseFloorY + totalH * 0.5 - 0.24, (startZ + endZ) * 0.5);
      soffit.rotation.x = slopeAngle;
      parent.add(soffit);

      // Solid cream plaster stair stringer balustrades + warm oak cap + brushed chrome handrails
      for (const sx of [STAIR_MIN_X - 0.12, STAIR_MAX_X + 0.12]) {
        const wallSide = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.05, runLen), wallCreamMat);
        wallSide.position.set(sx, baseFloorY + 2.02, (startZ + endZ) * 0.5);
        wallSide.rotation.x = slopeAngle;
        parent.add(wallSide);
        const topRail = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.08, runLen + 0.1), woodOakMat);
        topRail.position.set(sx, baseFloorY + 2.57, (startZ + endZ) * 0.5);
        topRail.rotation.x = slopeAngle;
        parent.add(topRail);
        const chromeBar = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, runLen, 8), chromeMat);
        chromeBar.position.set(sx + (sx < 30 ? 0.14 : -0.14), baseFloorY + 2.45, (startZ + endZ) * 0.5);
        chromeBar.rotation.x = Math.PI * 0.5 + slopeAngle;
        parent.add(chromeBar);

        // Thin side stringer wall collider ONLY — center 6.0 m staircase is 100% OPEN & WALKABLE!
        this.staticColliders.push({
          minX: sx - 0.13,
          maxX: sx + 0.13,
          minY: baseFloorY,
          maxY: baseFloorY + 3.45,
          minZ: startZ,
          maxZ: endZ + 0.15,
        });
      }

      // Center brushed-chrome dividing handrail (visual guide, non-blocking)
      const centerRail = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, runLen, 8), chromeMat);
      centerRail.position.set(30.0, baseFloorY + 2.58, (startZ + endZ) * 0.5);
      centerRail.rotation.x = Math.PI * 0.5 + slopeAngle;
      parent.add(centerRail);
      for (let p = 0; p < 4; p++) {
        const pf = (p + 0.25) / 4;
        const pz = startZ + pf * (endZ - startZ);
        const py = baseFloorY + pf * totalH;
        addStaticBox(parent, 0.04, 0.9, 0.04, 30.0, py + 0.45, pz, chromeMat, false);
      }
    };

    // =========================================================================
    // 1. GROUND FLOOR 1F (60 m × 18 m: Double-Height Main Lobby, Class 1-A/1-B, Staff Room, Office)
    // =========================================================================
    const f1 = this.streamGroups.f1;
    // Full polished porcelain-tiled lobby & corridor slab
    addStaticBox(f1, 60.0, 0.2, 18.0, 30.0, SCHOOL_Y.F1 - 0.1, 9.0, floorTileMat, false);
    // Double-height ceiling with OPEN ATRIUM CUTOUT (X: 20..40, Z: 2.6..9.2) AND OPEN STAIRWELL CUTOUT (X: 26.9..33.1, Z: 10.4..15.8)!
    addStaticBox(f1, 20.0, 0.2, 18.0, 10.0, SCHOOL_Y.F1 + 3.45, 9.0, ceilingMat, false);
    addStaticBox(f1, 20.0, 0.2, 18.0, 50.0, SCHOOL_Y.F1 + 3.45, 9.0, ceilingMat, false);
    addStaticBox(f1, 20.0, 0.2, 2.6, 30.0, SCHOOL_Y.F1 + 3.45, 1.3, ceilingMat, false);
    // North ceiling split around stairwell opening (X: 20..26.9, X: 33.1..40, Bridge Z: 9.2..10.4, Top Landing Z: 15.8..18.0)
    addStaticBox(f1, 6.9, 0.2, 8.8, 23.45, SCHOOL_Y.F1 + 3.45, 13.6, ceilingMat, false);
    addStaticBox(f1, 6.9, 0.2, 8.8, 36.55, SCHOOL_Y.F1 + 3.45, 13.6, ceilingMat, false);
    addStaticBox(f1, 6.2, 0.2, 1.2, 30.0, SCHOOL_Y.F1 + 3.45, 9.8, ceilingMat, false);
    addStaticBox(f1, 6.2, 0.2, 2.2, 30.0, SCHOOL_Y.F1 + 3.45, 16.9, ceilingMat, false);

    // Outer 1F PUNCTURED perimeter walls — TRUE SEE-THROUGH WINDOWS looking straight out to 3D Campus World!
    addExteriorWallWithWindows({
      parent: f1,
      floorY: SCHOOL_Y.F1,
      axis: 'x',
      fixedCoord: 0.0,
      start: 0.0,
      end: 60.0,
      inwardRotY: 0,
      windows: [
        { center: 4.0, width: 3.8, curtains: true },
        { center: 8.8, width: 3.8, curtains: true },
        { center: 13.4, width: 3.2, curtains: true },
        { center: 21.8, width: 5.2, sill: 0.45, height: 2.55 },
        { center: 30.0, width: 3.6, sill: 0.06, height: 2.55 }, // Grand Glazed Front Double Doors!
        { center: 38.2, width: 5.2, sill: 0.45, height: 2.55 },
        { center: 49.0, width: 4.0, curtains: true },
        { center: 54.6, width: 3.6, curtains: true },
      ],
    });
    // Dark-blue entrance door stiles & brushed chrome push bars over the glazed entrance aperture
    addStaticBox(f1, 0.12, 2.58, 0.16, 28.18, SCHOOL_Y.F1 + 1.32, 0.08, darkIronMat, false);
    addStaticBox(f1, 0.12, 2.58, 0.16, 30.0, SCHOOL_Y.F1 + 1.32, 0.08, darkIronMat, false);
    addStaticBox(f1, 0.12, 2.58, 0.16, 31.82, SCHOOL_Y.F1 + 1.32, 0.08, darkIronMat, false);
    addStaticBox(f1, 0.06, 0.45, 0.1, 29.76, SCHOOL_Y.F1 + 1.05, 0.18, chromeMat, false);
    addStaticBox(f1, 0.06, 0.45, 0.1, 30.24, SCHOOL_Y.F1 + 1.05, 0.18, chromeMat, false);
    // Entry floor mat inside lobby doors
    addStaticBox(f1, 3.8, 0.025, 1.35, 30.0, SCHOOL_Y.F1 + 0.012, 0.9, darkIronMat, false);

    // North 1F punctured wall (split cleanly around Rear Gym Walkway Door X: 36.4..40.8!)
    addExteriorWallWithWindows({
      parent: f1,
      floorY: SCHOOL_Y.F1,
      axis: 'x',
      fixedCoord: 18.0,
      start: 0.0,
      end: 36.4,
      inwardRotY: Math.PI,
      windows: [
        { center: 4.0, width: 3.8, curtains: true },
        { center: 8.8, width: 3.8, curtains: true },
        { center: 13.4, width: 3.2, curtains: true },
        { center: 30.0, width: 5.2, sill: 1.05, height: 2.1 },
      ],
    });
    addWallWithDoor({
      parent: f1,
      floor: '1F',
      floorY: SCHOOL_Y.F1,
      axis: 'x',
      fixedCoord: 18.0,
      start: 36.4,
      end: 40.8,
      doorCenter: 38.6,
      doorWidth: 1.8,
      doorId: 'h6_door_gym_walkway',
      doorLabel: 'Rear Courtyard & Gym Walkway Door',
      plaqueText: 'GYMNASIUM',
      wallMat: wallWainscotMat,
    });
    addExteriorWallWithWindows({
      parent: f1,
      floorY: SCHOOL_Y.F1,
      axis: 'x',
      fixedCoord: 18.0,
      start: 40.8,
      end: 60.0,
      inwardRotY: Math.PI,
      windows: [
        { center: 48.0, width: 3.8, curtains: true },
        { center: 53.2, width: 3.8, curtains: true },
      ],
    });
    // West & East 1F punctured walls with sunlit corridor-end windows!
    addExteriorWallWithWindows({
      parent: f1,
      floorY: SCHOOL_Y.F1,
      axis: 'z',
      fixedCoord: 0.0,
      start: 0.0,
      end: 18.0,
      inwardRotY: Math.PI * 0.5,
      windows: [{ center: 9.0, width: 2.0, sill: 0.88, height: 2.15 }],
    });
    addExteriorWallWithWindows({
      parent: f1,
      floorY: SCHOOL_Y.F1,
      axis: 'z',
      fixedCoord: 60.0,
      start: 0.0,
      end: 18.0,
      inwardRotY: -Math.PI * 0.5,
      windows: [{ center: 9.0, width: 2.0, sill: 0.88, height: 2.15 }],
    });

    // Wing dividing walls with wide 2.4 m open corridor archways at Z: 7.8..10.2!
    addStaticBox(f1, 0.22, 3.45, 7.8, 16.0, SCHOOL_Y.F1 + 1.725, 3.9, wallWainscotMat, true, true);
    addStaticBox(f1, 0.22, 3.45, 7.8, 16.0, SCHOOL_Y.F1 + 1.725, 14.1, wallWainscotMat, true, true);
    addStaticBox(f1, 0.22, 3.45, 7.8, 44.0, SCHOOL_Y.F1 + 1.725, 3.9, wallWainscotMat, true, true);
    addStaticBox(f1, 0.22, 3.45, 7.8, 44.0, SCHOOL_Y.F1 + 1.725, 14.1, wallWainscotMat, true, true);
    // Archway overhead timber fascia beams for architectural depth
    addStaticBox(f1, 0.3, 0.38, 2.5, 16.0, SCHOOL_Y.F1 + 3.22, 9.0, woodOakMat, false);
    addStaticBox(f1, 0.3, 0.38, 2.5, 44.0, SCHOOL_Y.F1 + 3.22, 9.0, woodOakMat, false);

    // 1F Room Doors along West & East Corridors with overhead plaques!
    addWallWithDoor({ parent: f1, floor: '1F', floorY: SCHOOL_Y.F1, axis: 'x', fixedCoord: 10.2, start: 0.0, end: 16.0, doorCenter: 11.5, doorId: 'h6_door_1a', doorLabel: 'Class 1-A Door', plaqueText: 'CLASS 1-A' });
    addWallWithDoor({ parent: f1, floor: '1F', floorY: SCHOOL_Y.F1, axis: 'x', fixedCoord: 7.8, start: 0.0, end: 16.0, doorCenter: 11.5, doorId: 'h6_door_1b', doorLabel: 'Class 1-B Door', plaqueText: 'CLASS 1-B' });
    addWallWithDoor({ parent: f1, floor: '1F', floorY: SCHOOL_Y.F1, axis: 'x', fixedCoord: 10.2, start: 44.0, end: 60.0, doorCenter: 48.5, doorId: 'h6_door_staff', doorLabel: 'Staff Room Door', plaqueText: 'STAFF ROOM' });
    addWallWithDoor({ parent: f1, floor: '1F', floorY: SCHOOL_Y.F1, axis: 'x', fixedCoord: 7.8, start: 44.0, end: 60.0, doorCenter: 48.5, doorId: 'h6_door_office', doorLabel: 'Admin Office Door', plaqueText: 'OFFICE' });

    // --- GRAND DOUBLE-HEIGHT MAIN LOBBY DETAILS (Exact match to "Main Lobby (Ground Floor)"!) ---
    buildGrandStairFlight(f1, SCHOOL_Y.F1);
    // 4 Grand Double-Height Structural Columns framing the Atrium (matching Lobby render!)
    addColumn(f1, 20.0, SCHOOL_Y.F1, 2.6, 6.9);
    addColumn(f1, 40.0, SCHOOL_Y.F1, 2.6, 6.9);
    addColumn(f1, 20.0, SCHOOL_Y.F1, 9.2, 6.9);
    addColumn(f1, 40.0, SCHOOL_Y.F1, 9.2, 6.9);

    // Lush Potted Ficus Plants flanking the Grand Staircase, Columns & Sunlit Entrance Windows!
    addPottedPlant(f1, 25.4, SCHOOL_Y.F1, 10.7, 1.15);
    addPottedPlant(f1, 34.6, SCHOOL_Y.F1, 10.7, 1.15);
    addPottedPlant(f1, 26.2, SCHOOL_Y.F1, 1.3, 1.0);
    addPottedPlant(f1, 33.8, SCHOOL_Y.F1, 1.3, 1.0);
    addPottedPlant(f1, 18.2, SCHOOL_Y.F1, 1.3, 1.05);
    addPottedPlant(f1, 41.8, SCHOOL_Y.F1, 1.3, 1.05);

    // Rich Lobby & Corridor Amenities (Glass Trophy Display Case, Umbrella Stands, Hand-Wash Troughs, Fire Stations, Notice Boards!)
    const lobbyTrophy = buildTrophyDisplayCase(detailMats);
    lobbyTrophy.position.set(43.45, SCHOOL_Y.F1, 2.1);
    lobbyTrophy.rotation.y = -Math.PI * 0.5;
    f1.add(lobbyTrophy);
    this.staticColliders.push({ minX: 43.1, maxX: 43.9, minY: SCHOOL_Y.F1, maxY: SCHOOL_Y.F1 + 2.1, minZ: 1.25, maxZ: 2.95 });
    // Warm wooden lobby waiting bench beneath east lobby wall (X = 43.3)
    addStaticBox(f1, 0.56, 0.45, 2.2, 43.3, SCHOOL_Y.F1 + 0.225, 5.4, woodOakMat, true);
    addPoster(f1, this.tex.schoolPlaque, 1.85, 0.55, 43.82, SCHOOL_Y.F1 + 2.0, 5.4, -Math.PI * 0.5);
    // Entrance umbrella stands flanking front double doors
    const umbL = buildUmbrellaStand(detailMats);
    umbL.position.set(27.3, SCHOOL_Y.F1, 0.65);
    const umbR = buildUmbrellaStand(detailMats);
    umbR.position.set(32.7, SCHOOL_Y.F1, 0.65);
    f1.add(umbL, umbR);

    // 1F West & East Corridor Japanese Hand-Wash Sinks, Fire Extinguisher Stations & Cork Bulletin Boards
    const sink1W = buildCorridorHandWashTrough(detailMats);
    sink1W.position.set(4.6, SCHOOL_Y.F1, 9.88);
    sink1W.rotation.y = Math.PI;
    const fire1W = buildFireExtinguisherStation(detailMats);
    fire1W.position.set(15.1, SCHOOL_Y.F1, 10.02);
    fire1W.rotation.y = Math.PI;
    const sink1E = buildCorridorHandWashTrough(detailMats);
    sink1E.position.set(55.4, SCHOOL_Y.F1, 9.88);
    sink1E.rotation.y = Math.PI;
    const fire1E = buildFireExtinguisherStation(detailMats);
    fire1E.position.set(45.1, SCHOOL_Y.F1, 10.02);
    fire1E.rotation.y = Math.PI;
    f1.add(sink1W, fire1W, sink1E, fire1E);
    addPoster(f1, this.tex.bulletinBoard, 2.1, 1.15, 4.6, SCHOOL_Y.F1 + 1.65, 7.95, 0);
    addPoster(f1, this.tex.bulletinBoard, 2.1, 1.15, 55.4, SCHOOL_Y.F1 + 1.65, 7.95, 0);

    // Exit signs & Lobby / Corridor overhead lighting strips
    addExitSign(f1, 30.0, SCHOOL_Y.F1 + 2.82, 0.22, 0);
    addExitSign(f1, 38.6, SCHOOL_Y.F1 + 2.68, 17.8, Math.PI);
    addCeilingLightStrip(f1, 22.0, SCHOOL_Y.F1 + 3.35, 13.5, 2.2);
    addCeilingLightStrip(f1, 38.0, SCHOOL_Y.F1 + 3.35, 13.5, 2.2);
    addCeilingLightStrip(f1, 8.0, SCHOOL_Y.F1 + 3.35, 9.0, 2.4);
    addCeilingLightStrip(f1, 52.0, SCHOOL_Y.F1 + 3.35, 9.0, 2.4);

    // Wooden Shoe Locker Bank (Getabako) + Animated Swinging Cubby Door #14 + Daily Attendance Board ("ABSENT: #14")
    addStaticBox(f1, 0.58, 1.48, 1.9, 16.55, SCHOOL_Y.F1 + 0.74, 2.85, woodOakMat, true);
    addStaticBox(f1, 0.58, 1.48, 1.9, 16.55, SCHOOL_Y.F1 + 0.74, 5.55, woodOakMat, true);
    // Hollow center bay around Shoe Locker #14 (Z: 3.8..4.6) so opening #14 reveals real cubby depth!
    addStaticBox(f1, 0.08, 1.48, 0.8, 16.3, SCHOOL_Y.F1 + 0.74, 4.2, woodDarkMat, false);
    addStaticBox(f1, 0.58, 0.55, 0.8, 16.55, SCHOOL_Y.F1 + 0.275, 4.2, woodOakMat, false);
    addStaticBox(f1, 0.58, 0.34, 0.8, 16.55, SCHOOL_Y.F1 + 1.31, 4.2, woodOakMat, false);
    for (let cub = 0; cub < 5; cub++) {
      addStaticBox(f1, 0.04, 1.38, 0.04, 16.86, SCHOOL_Y.F1 + 0.74, 2.35 + cub * 0.92, woodDarkMat, false);
    }
    for (let row = 0; row < 3; row++) {
      addStaticBox(f1, 0.04, 0.04, 4.5, 16.86, SCHOOL_Y.F1 + 0.35 + row * 0.42, 4.2, woodDarkMat, false);
    }
    const shoe14Pivot = new THREE.Group();
    shoe14Pivot.position.set(16.85, SCHOOL_Y.F1 + 0.85, 3.84);
    const shoe14Door = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.54, 0.72), woodOakMat);
    shoe14Door.position.set(0, 0, 0.36);
    const shoe14Plaque = new THREE.Mesh(new THREE.BoxGeometry(0.015, 0.12, 0.22), brassMat);
    shoe14Plaque.position.set(0.025, 0.08, 0.36);
    const shoe14Knob = new THREE.Mesh(new THREE.SphereGeometry(0.024, 8, 8), chromeMat);
    shoe14Knob.position.set(0.035, 0, 0.62);
    shoe14Pivot.add(shoe14Door, shoe14Plaque, shoe14Knob);
    shoe14Pivot.userData.__noStaticBatch = true;
    f1.add(shoe14Pivot);
    this.chambers.push({
      id: 'h6_chamber_shoe14',
      label: 'Shoe Locker #14',
      kind: 'swing_single',
      pivotA: shoe14Pivot,
      openAngle: -Math.PI * 0.62,
      pos: new THREE.Vector3(17.18, SCHOOL_Y.F1 + 0.95, 4.2),
      open: false,
      progress: 0,
      interactive: false,
    });
    addPoster(f1, this.tex.attendanceBoard, 2.05, 1.28, 16.22, SCHOOL_Y.F1 + 2.2, 4.2, Math.PI * 0.5);
    this.registerPart(
      'part_h6_shoe_locker',
      NAMES.parts.shoeLockerPart,
      f1,
      new THREE.Vector3(17.05, SCHOOL_Y.F1 + 0.88, 4.2),
      false
    );

    // 1F Under-Stair Janitor & Utility Niche (holds Fuel Can + Basement Boiler Room Stair Door!)
    addInteractiveCabinet({
      parent: f1,
      id: 'h6_cab_janitor',
      label: 'Janitor Utility Locker',
      x: 24.4,
      floorY: SCHOOL_Y.F1,
      z: 17.52,
      rotY: Math.PI,
      w: 1.15,
      h: 1.72,
      d: 0.48,
      style: 'steel_filing',
    });
    addRoomPlaque(f1, 'BOILER BASEMENT', 25.4, SCHOOL_Y.F1 + 2.25, 16.8, 0);
    this.registerKey(
      'fuel_can',
      NAMES.keys.fuel_can,
      NAMES.toasts.schoolFuelFound,
      f1,
      new THREE.Vector3(25.3, SCHOOL_Y.F1 + 0.45, 16.8),
      '#dc2626'
    );
    this.hidingSpots.push({
      id: 'h6_hide_janitor_alcove',
      label: 'Hide in Under-Stair Janitor Alcove',
      prompt: 'Hide in Under-Stair Janitor Alcove',
      room: 'schoolMainLobby',
      maskKind: 'slats',
      triggerPos: new THREE.Vector3(23.5, SCHOOL_Y.F1 + 1.0, 15.6),
      cameraPos: new THREE.Vector3(22.8, SCHOOL_Y.F1 + 1.05, 16.6),
      exitPos: new THREE.Vector3(23.8, SCHOOL_Y.F1, 15.2),
      baseYaw: 0,
    });

    // Class 1-A & Class 1-B
    buildStandardClassroom(f1, SCHOOL_Y.F1, 10.2, 18.0, 'school1A', {
      hideSpotId: 'h6_hide_desk_1a',
      hideLabel: "Hide under Class 1-A Teacher's Desk",
    });
    buildStandardClassroom(f1, SCHOOL_Y.F1, 0.0, 7.8, 'school1B', {
      is1B: true,
      hideSpotId: 'h6_hide_desk_1b',
      hideLabel: "Hide under Class 1-B Teacher's Desk",
    });

    // --- 1F STAFF ROOM (North-East, X: 44..60, Z: 10.2..18.0 — Exact Match to "Staff Room" render!) ---
    addStaticBox(f1, 15.6, 0.03, 7.5, 52.0, SCHOOL_Y.F1 + 0.015, 14.1, floorStaffMat, false);
    const staffDeskCoords: Array<[number, number]> = [
      [48.5, 13.8], [51.2, 13.8], [54.2, 13.8],
      [48.5, 16.0], [51.2, 16.0], [54.2, 16.0],
    ];
    for (const [sx, sz] of staffDeskCoords) {
      placeSchoolFurniture(f1, 'desk', sx, SCHOOL_Y.F1, sz, 0, 'schoolStaffRoom');
      // Signature sage-mint teacher desk side panels + FULL HD PC Workstation + Ergonomic Swivel Chair!
      addStaticBox(f1, 0.06, 0.72, 0.62, sx + 0.62, SCHOOL_Y.F1 + 0.36, sz, mintPanelMat, false);
      addStaticBox(f1, 0.06, 0.72, 0.62, sx - 0.62, SCHOOL_Y.F1 + 0.36, sz, mintPanelMat, false);
      const pc = buildDetailedPCWorkstation(detailMats, { withTower: false, withSpeakers: false });
      pc.position.set(sx - 0.08, SCHOOL_Y.F1 + 0.74, sz);
      pc.rotation.y = 0;
      f1.add(pc);
      addStaticBox(f1, 0.24, 0.08, 0.28, sx + 0.42, SCHOOL_Y.F1 + 0.77, sz + 0.04, whiteMat, false);
      const staffChair = buildDetailedOfficeSwivelChair(detailMats, greenChairMat);
      staffChair.position.set(sx, SCHOOL_Y.F1, sz + 0.64);
      staffChair.rotation.y = Math.PI;
      f1.add(staffChair);
    }
    // Tall INTERACTIVE Steel Filing Cabinets along East Wall (X = 59.45) — slide open with manila folders!
    const staffCabLabels = ['Staff Student Records Cabinet', 'Staff Attendance Filing Cabinet', 'Staff Exam Archive Cabinet'];
    [12.0, 13.8, 15.6].forEach((cz, ci) => {
      addInteractiveCabinet({
        parent: f1,
        id: `h6_cab_staff_${ci + 1}`,
        label: staffCabLabels[ci],
        x: 59.48,
        floorY: SCHOOL_Y.F1,
        z: cz,
        rotY: -Math.PI * 0.5,
        w: 1.05,
        h: 1.85,
        d: 0.5,
        style: 'steel_filing',
      });
    });
    // Staff Room Photocopier & Water Cooler for realistic functional workplace feel
    const copier = buildStaffPhotocopier(detailMats);
    copier.position.set(45.1, SCHOOL_Y.F1, 12.2);
    copier.rotation.y = Math.PI * 0.5;
    f1.add(copier);
    this.staticColliders.push({ minX: 44.6, maxX: 45.6, minY: SCHOOL_Y.F1, maxY: SCHOOL_Y.F1 + 1.25, minZ: 11.7, maxZ: 12.7 });
    const staffCooler = buildOfficeWaterCooler(detailMats);
    staffCooler.position.set(57.8, SCHOOL_Y.F1, 11.0);
    staffCooler.rotation.y = Math.PI;
    f1.add(staffCooler);

    // Staff Room PA Broadcast Microphone Console on desk (51.2, 13.8)
    addStaticBox(f1, 0.34, 0.14, 0.22, 51.42, SCHOOL_Y.F1 + 0.81, 14.02, darkIronMat, false);
    addStaticBox(f1, 0.032, 0.28, 0.032, 51.42, SCHOOL_Y.F1 + 0.98, 14.02, chromeMat, false);
    // Staff Room Wall Calendar (04-17-29) & TRUE HOLLOW Animated Wall Safe (Part #3)
    addPoster(f1, this.tex.staffCalendar, 1.38, 1.04, 57.2, SCHOOL_Y.F1 + 1.65, 17.84, Math.PI);
    const safeX = 58.6;
    const safeY = SCHOOL_Y.F1 + 1.35;
    const safeZ = 17.65;
    addStaticBox(f1, 0.68, 0.68, 0.05, safeX, safeY, safeZ + 0.14, darkIronMat, false); // safe back
    addStaticBox(f1, 0.05, 0.68, 0.32, safeX - 0.32, safeY, safeZ, darkIronMat, false); // left
    addStaticBox(f1, 0.05, 0.68, 0.32, safeX + 0.32, safeY, safeZ, darkIronMat, false); // right
    addStaticBox(f1, 0.68, 0.05, 0.32, safeX, safeY + 0.32, safeZ, darkIronMat, false); // top
    addStaticBox(f1, 0.68, 0.05, 0.32, safeX, safeY - 0.32, safeZ, darkIronMat, false); // bottom
    const safeDoorPivot = new THREE.Group();
    safeDoorPivot.position.set(safeX + 0.31, safeY, safeZ - 0.16);
    const safeLeaf = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.62, 0.055), darkIronMat);
    safeLeaf.position.set(-0.31, 0, 0);
    const safeDial = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.04, 16), brassMat);
    safeDial.rotation.x = Math.PI * 0.5;
    safeDial.position.set(-0.31, 0.02, -0.04);
    const safeHandle = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.03, 0.04), chromeMat);
    safeHandle.position.set(-0.52, -0.06, -0.04);
    safeDoorPivot.add(safeLeaf, safeDial, safeHandle);
    safeDoorPivot.userData.__noStaticBatch = true;
    f1.add(safeDoorPivot);
    this.chambers.push({
      id: 'h6_chamber_staff_safe',
      label: 'Staff Room Wall Safe',
      kind: 'swing_single',
      pivotA: safeDoorPivot,
      openAngle: Math.PI * 0.65,
      pos: new THREE.Vector3(safeX, safeY, safeZ - 0.25),
      open: false,
      progress: 0,
      interactive: false,
    });
    this.registerPart('part_h6_staff_safe', NAMES.parts.staffSafePart, f1, new THREE.Vector3(58.6, SCHOOL_Y.F1 + 1.35, 17.42), false);
    addCeilingLightStrip(f1, 49.0, SCHOOL_Y.F1 + 3.36, 14.1, 2.6);
    addCeilingLightStrip(f1, 55.0, SCHOOL_Y.F1 + 3.36, 14.1, 2.6);

    // Eye-tracking Mascot Statue on oak pedestal in Staff Room NW corner (signature horror beat!)
    addStaticBox(f1, 0.62, 0.88, 0.62, 45.4, SCHOOL_Y.F1 + 0.44, 16.4, woodDarkMat, true);
    const mascotBody = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.28, 0.62, 12),
      new THREE.MeshStandardMaterial({ color: '#3b82f6', roughness: 0.42 })
    );
    mascotBody.position.set(45.4, SCHOOL_Y.F1 + 1.18, 16.4);
    f1.add(mascotBody);
    this.mascotHeadGroup = new THREE.Group();
    this.mascotHeadGroup.position.set(45.4, SCHOOL_Y.F1 + 1.72, 16.4);
    const mHead = new THREE.Mesh(
      new THREE.SphereGeometry(0.26, 14, 14),
      new THREE.MeshStandardMaterial({ color: '#60a5fa', roughness: 0.35 })
    );
    this.mascotHeadGroup.add(mHead);
    const mEyeMat = new THREE.MeshBasicMaterial({ color: '#111827' });
    const mEyeL = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 8), mEyeMat);
    mEyeL.position.set(-0.09, 0.04, 0.23);
    const mEyeR = mEyeL.clone();
    mEyeR.position.x = 0.09;
    this.mascotHeadGroup.add(mEyeL, mEyeR);
    f1.add(this.mascotHeadGroup);

    this.hidingSpots.push({
      id: 'h6_hide_staff_desk',
      label: 'Hide under Staff Room Desk',
      prompt: 'Hide under Staff Room Desk',
      room: 'schoolStaffRoom',
      maskKind: 'blanket',
      triggerPos: new THREE.Vector3(54.2, SCHOOL_Y.F1 + 0.9, 12.6),
      cameraPos: new THREE.Vector3(54.2, SCHOOL_Y.F1 + 0.56, 13.7),
      exitPos: new THREE.Vector3(54.2, SCHOOL_Y.F1, 12.4),
      baseYaw: Math.PI,
    });

    // --- 1F ADMIN & PRINCIPAL'S OFFICE (South-East, X: 44..60, Z: 0..7.8) ---
    addStaticBox(f1, 15.6, 0.03, 7.5, 52.0, SCHOOL_Y.F1 + 0.015, 3.9, floorStaffMat, false);
    addStaticBox(f1, 4.4, 0.02, 3.0, 47.4, SCHOOL_Y.F1 + 0.035, 2.3, greenChairMat, false); // Visitor carpet
    placeSchoolFurniture(f1, 'desk', 52.5, SCHOOL_Y.F1, 3.6, -Math.PI * 0.5, 'schoolOffice');
    const adminPc = buildDetailedPCWorkstation(detailMats, { withTower: true, withSpeakers: false });
    adminPc.position.set(52.5, SCHOOL_Y.F1 + 0.74, 3.6);
    adminPc.rotation.y = Math.PI * 0.5;
    f1.add(adminPc);
    const adminChair = buildDetailedOfficeSwivelChair(detailMats, blueChairMat);
    adminChair.position.set(53.38, SCHOOL_Y.F1, 3.6);
    adminChair.rotation.y = -Math.PI * 0.5;
    f1.add(adminChair);
    placeSchoolFurniture(f1, 'sofa', 46.8, SCHOOL_Y.F1, 1.4, 0, 'schoolOffice');
    placeSchoolFurniture(f1, 'low_table', 46.8, SCHOOL_Y.F1, 2.8, 0, 'schoolOffice');
    addPottedPlant(f1, 45.2, SCHOOL_Y.F1, 6.8, 0.95);
    const officeCooler = buildOfficeWaterCooler(detailMats);
    officeCooler.position.set(44.95, SCHOOL_Y.F1, 4.6);
    officeCooler.rotation.y = Math.PI * 0.5;
    f1.add(officeCooler);
    // INTERACTIVE First-Aid / Supply Glass Cabinet holding Key #2 (60A Fuse for Basement Generator)
    addInteractiveCabinet({
      parent: f1,
      id: 'h6_cab_office_supply',
      label: 'Office First-Aid & Supply Cabinet',
      x: 55.6,
      floorY: SCHOOL_Y.F1,
      z: 7.22,
      rotY: Math.PI,
      w: 1.25,
      h: 1.88,
      d: 0.46,
      style: 'glass_office',
    });
    this.registerKey(
      'school_fuse',
      NAMES.keys.school_fuse,
      NAMES.toasts.schoolFuseFound,
      f1,
      new THREE.Vector3(55.6, SCHOOL_Y.F1 + 0.95, 6.55),
      '#38bdf8'
    );
    // Sealed Principal's Vault Door on East Wall (X = 58.6)
    addWallWithDoor({
      parent: f1,
      floor: '1F',
      floorY: SCHOOL_Y.F1,
      axis: 'z',
      fixedCoord: 58.6,
      start: 0.2,
      end: 7.6,
      doorCenter: 3.9,
      doorWidth: 1.4,
      doorId: 'h6_door_principal_sealed',
      doorLabel: "Principal's Sealed Vault Door",
      sealed: true,
    });
    addCeilingLightStrip(f1, 51.5, SCHOOL_Y.F1 + 3.36, 3.9, 2.6);

    this.hidingSpots.push({
      id: 'h6_hide_office_curtain',
      label: 'Hide behind Office Partition Curtain',
      prompt: 'Hide behind Office Partition Curtain',
      room: 'schoolOffice',
      maskKind: 'curtain',
      triggerPos: new THREE.Vector3(46.2, SCHOOL_Y.F1 + 1.0, 5.8),
      cameraPos: new THREE.Vector3(45.1, SCHOOL_Y.F1 + 1.1, 6.5),
      exitPos: new THREE.Vector3(46.4, SCHOOL_Y.F1, 5.6),
      baseYaw: Math.PI * 0.5,
    });

    registerRoom('schoolMainLobby', '1F Main Lobby', '1F', 16.0, 44.0, 0.2, 17.8, 'tile', 30.0, 5.0);
    registerRoom('schoolWestCorridor1F', '1F West Corridor', '1F', 0.2, 16.0, 7.8, 10.2, 'tile', 9.0, 9.0);
    registerRoom('schoolEastCorridor1F', '1F East Corridor', '1F', 44.0, 59.8, 7.8, 10.2, 'tile', 51.0, 9.0);
    registerRoom('school1A', 'Class 1-A', '1F', 0.2, 15.8, 10.2, 17.8, 'wood', 11.5, 13.5);
    registerRoom('school1B', 'Class 1-B', '1F', 0.2, 15.8, 0.2, 7.8, 'wood', 11.5, 4.5);
    registerRoom('schoolStaffRoom', 'Staff Room', '1F', 44.2, 59.8, 10.2, 17.8, 'tile', 49.5, 12.0);
    registerRoom('schoolOffice', 'Admin & Principal Office', '1F', 44.2, 58.4, 0.2, 7.8, 'tile', 49.5, 4.5);
    this.navFloorRects.push({ id: 'nav_f1_main', floor: '1F', minX: 0.3, maxX: 59.7, minZ: 0.2, maxZ: 17.8 });

    // =========================================================================
    // 2. FIRST FLOOR 2F (60 m × 18 m: Mezzanine & Corridor, Class 2-A/2-B, Library, Computer Lab)
    // =========================================================================
    const f2 = this.streamGroups.f2;
    // 2F Floor Slabs with GRAND DOUBLE-HEIGHT ATRIUM OVERLOOK (X: 20..40, Z: 2.6..9.2) AND OPEN STAIRWELL CUTOUT (X: 26.9..33.1, Z: 10.4..15.8)!
    addStaticBox(f2, 20.0, 0.16, 18.0, 10.0, SCHOOL_Y.F2 - 0.08, 9.0, floorTileMat, false);
    addStaticBox(f2, 20.0, 0.16, 18.0, 50.0, SCHOOL_Y.F2 - 0.08, 9.0, floorTileMat, false);
    addStaticBox(f2, 20.0, 0.16, 2.6, 30.0, SCHOOL_Y.F2 - 0.08, 1.3, floorTileMat, false);
    addStaticBox(f2, 6.9, 0.16, 8.8, 23.45, SCHOOL_Y.F2 - 0.08, 13.6, floorTileMat, false);
    addStaticBox(f2, 6.9, 0.16, 8.8, 36.55, SCHOOL_Y.F2 - 0.08, 13.6, floorTileMat, false);
    addStaticBox(f2, 6.2, 0.16, 1.2, 30.0, SCHOOL_Y.F2 - 0.08, 9.8, floorTileMat, false);
    addStaticBox(f2, 6.2, 0.16, 2.2, 30.0, SCHOOL_Y.F2 - 0.08, 16.9, floorTileMat, false);
    // 2F Ceiling with OPEN STAIRWELL CUTOUT (X: 26.9..33.1, Z: 10.4..15.8) so players walk smoothly 2F -> 3F!
    addStaticBox(f2, 26.9, 0.2, 18.0, 13.45, SCHOOL_Y.F2 + 3.45, 9.0, ceilingMat, false);
    addStaticBox(f2, 26.9, 0.2, 18.0, 46.55, SCHOOL_Y.F2 + 3.45, 9.0, ceilingMat, false);
    addStaticBox(f2, 6.2, 0.2, 10.4, 30.0, SCHOOL_Y.F2 + 3.45, 5.2, ceilingMat, false);
    addStaticBox(f2, 6.2, 0.2, 2.2, 30.0, SCHOOL_Y.F2 + 3.45, 16.9, ceilingMat, false);

    // 2F Mezzanine Balcony Glass + Warm Oak Handrails + Brushed-Steel Balusters around Atrium Void!
    const buildMezzRail = (w: number, d: number, x: number, z: number) => {
      addStaticBox(f2, w, 0.98, d, x, SCHOOL_Y.F2 + 0.52, z, glassBalustradeMat, true);
      addStaticBox(f2, w + 0.04, 0.08, d + 0.04, x, SCHOOL_Y.F2 + 1.04, z, woodOakMat, false);
      addStaticBox(f2, w + 0.04, 0.1, d + 0.04, x, SCHOOL_Y.F2 + 0.05, z, columnTrimMat, false);
    };
    buildMezzRail(20.0, 0.12, 30.0, 2.6);
    buildMezzRail(20.0, 0.12, 30.0, 9.2);
    buildMezzRail(0.12, 6.6, 20.0, 5.9);
    buildMezzRail(0.12, 6.6, 40.0, 5.9);

    // ICONIC LARGE ROUND CLOCK centered prominently above the Grand Staircase on the 2F North Wall!
    addWallClock(f2, 30.0, SCHOOL_Y.F2 + 2.35, 17.76, 0.68, Math.PI);
    buildGrandStairFlight(f2, SCHOOL_Y.F2);
    addPottedPlant(f2, 25.4, SCHOOL_Y.F2, 10.7, 1.0);
    addPottedPlant(f2, 34.6, SCHOOL_Y.F2, 10.7, 1.0);

    // 2F PUNCTURED outer perimeter walls — crystal-clear windows opening to the 3D Outside Campus World!
    addExteriorWallWithWindows({
      parent: f2,
      floorY: SCHOOL_Y.F2,
      axis: 'x',
      fixedCoord: 0.0,
      start: 0.0,
      end: 60.0,
      inwardRotY: 0,
      windows: [
        { center: 4.0, width: 3.8, curtains: true },
        { center: 8.8, width: 3.8, curtains: true },
        { center: 13.4, width: 3.2, curtains: true },
        { center: 20.5, width: 4.8, height: 2.1 },
        { center: 26.8, width: 4.8, height: 2.1 },
        { center: 33.2, width: 4.8, height: 2.1 },
        { center: 39.5, width: 4.8, height: 2.1 },
        { center: 49.0, width: 4.0, curtains: true },
        { center: 54.8, width: 4.0, curtains: true },
      ],
    });
    addExteriorWallWithWindows({
      parent: f2,
      floorY: SCHOOL_Y.F2,
      axis: 'x',
      fixedCoord: 18.0,
      start: 0.0,
      end: 60.0,
      inwardRotY: Math.PI,
      windows: [
        { center: 4.0, width: 3.8, curtains: true },
        { center: 8.8, width: 3.8, curtains: true },
        { center: 13.4, width: 3.2, curtains: true },
        { center: 30.0, width: 5.2, sill: 1.05, height: 2.1 },
        { center: 47.4, width: 3.9, curtains: true },
      ],
    });
    addExteriorWallWithWindows({
      parent: f2,
      floorY: SCHOOL_Y.F2,
      axis: 'z',
      fixedCoord: 0.0,
      start: 0.0,
      end: 18.0,
      inwardRotY: Math.PI * 0.5,
      windows: [{ center: 9.0, width: 2.0, sill: 0.88, height: 2.15 }],
    });
    addExteriorWallWithWindows({
      parent: f2,
      floorY: SCHOOL_Y.F2,
      axis: 'z',
      fixedCoord: 60.0,
      start: 0.0,
      end: 18.0,
      inwardRotY: -Math.PI * 0.5,
      windows: [{ center: 9.0, width: 2.0, sill: 0.88, height: 2.15 }],
    });

    // 2F Mezzanine & Corridor Amenities (Trophy Display, Hand-Wash Sinks, Fire Extinguishers, Notice Boards)
    const f2Trophy = buildTrophyDisplayCase(detailMats);
    f2Trophy.position.set(16.52, SCHOOL_Y.F2, 4.4);
    f2Trophy.rotation.y = Math.PI * 0.5;
    f2.add(f2Trophy);
    this.staticColliders.push({ minX: 16.1, maxX: 16.9, minY: SCHOOL_Y.F2, maxY: SCHOOL_Y.F2 + 2.1, minZ: 3.55, maxZ: 5.25 });
    const sink2W = buildCorridorHandWashTrough(detailMats);
    sink2W.position.set(4.6, SCHOOL_Y.F2, 9.88);
    sink2W.rotation.y = Math.PI;
    const fire2W = buildFireExtinguisherStation(detailMats);
    fire2W.position.set(15.1, SCHOOL_Y.F2, 10.02);
    fire2W.rotation.y = Math.PI;
    const sink2E = buildCorridorHandWashTrough(detailMats);
    sink2E.position.set(55.4, SCHOOL_Y.F2, 9.88);
    sink2E.rotation.y = Math.PI;
    const fire2E = buildFireExtinguisherStation(detailMats);
    fire2E.position.set(45.1, SCHOOL_Y.F2, 10.02);
    fire2E.rotation.y = Math.PI;
    f2.add(sink2W, fire2W, sink2E, fire2E);
    addPoster(f2, this.tex.bulletinBoard, 2.1, 1.15, 4.6, SCHOOL_Y.F2 + 1.65, 7.95, 0);
    addPoster(f2, this.tex.bulletinBoard, 2.1, 1.15, 55.4, SCHOOL_Y.F2 + 1.65, 7.95, 0);

    addCeilingLightStrip(f2, 24.0, SCHOOL_Y.F2 + 3.36, 1.3, 2.4);
    addCeilingLightStrip(f2, 36.0, SCHOOL_Y.F2 + 3.36, 1.3, 2.4);
    addCeilingLightStrip(f2, 30.0, SCHOOL_Y.F2 + 3.36, 6.0, 3.4); // Atrium overhead skylight strip
    addCeilingLightStrip(f2, 8.0, SCHOOL_Y.F2 + 3.36, 9.0, 2.4);
    addCeilingLightStrip(f2, 52.0, SCHOOL_Y.F2 + 3.36, 9.0, 2.4);

    // 2F Wing dividing walls with wide open 2.4 m corridor archways at Z: 7.8..10.2
    addStaticBox(f2, 0.22, 3.45, 7.8, 16.0, SCHOOL_Y.F2 + 1.725, 3.9, wallWainscotMat, true, true);
    addStaticBox(f2, 0.22, 3.45, 7.8, 16.0, SCHOOL_Y.F2 + 1.725, 14.1, wallWainscotMat, true, true);
    addStaticBox(f2, 0.22, 3.45, 7.8, 44.0, SCHOOL_Y.F2 + 1.725, 3.9, wallWainscotMat, true, true);
    addStaticBox(f2, 0.22, 3.45, 7.8, 44.0, SCHOOL_Y.F2 + 1.725, 14.1, wallWainscotMat, true, true);
    addStaticBox(f2, 0.3, 0.38, 2.5, 16.0, SCHOOL_Y.F2 + 3.22, 9.0, woodOakMat, false);
    addStaticBox(f2, 0.3, 0.38, 2.5, 44.0, SCHOOL_Y.F2 + 3.22, 9.0, woodOakMat, false);

    addWallWithDoor({ parent: f2, floor: '2F', floorY: SCHOOL_Y.F2, axis: 'x', fixedCoord: 10.2, start: 0.0, end: 16.0, doorCenter: 11.5, doorId: 'h6_door_2a', doorLabel: 'Class 2-A Door', plaqueText: 'CLASS 2-A' });
    addWallWithDoor({ parent: f2, floor: '2F', floorY: SCHOOL_Y.F2, axis: 'x', fixedCoord: 7.8, start: 0.0, end: 16.0, doorCenter: 11.5, doorId: 'h6_door_2b', doorLabel: 'Class 2-B Door', plaqueText: 'CLASS 2-B' });
    addWallWithDoor({ parent: f2, floor: '2F', floorY: SCHOOL_Y.F2, axis: 'x', fixedCoord: 10.2, start: 44.0, end: 60.0, doorCenter: 48.5, doorId: 'h6_door_library', doorLabel: 'Library Door', plaqueText: 'LIBRARY' });
    addWallWithDoor({ parent: f2, floor: '2F', floorY: SCHOOL_Y.F2, axis: 'x', fixedCoord: 7.8, start: 44.0, end: 60.0, doorCenter: 48.5, doorId: 'h6_door_computer_lab', doorLabel: 'Computer Lab Door', plaqueText: 'COMPUTER LAB' });

    // Class 2-A & Class 2-B
    buildStandardClassroom(f2, SCHOOL_Y.F2, 10.2, 18.0, 'school2A', {
      hideSpotId: 'h6_hide_desk_2a',
      hideLabel: "Hide under Class 2-A Teacher's Desk",
    });
    buildStandardClassroom(f2, SCHOOL_Y.F2, 0.0, 7.8, 'school2B', {
      hideSpotId: 'h6_hide_desk_2b',
      hideLabel: "Hide under Class 2-B Teacher's Desk",
    });

    // --- 2F LIBRARY (North-East, X: 44..60, Z: 10.2..18.0 — Exact Match to "Library" render!) ---
    addStaticBox(f2, 15.6, 0.03, 7.5, 52.0, SCHOOL_Y.F2 + 0.015, 14.1, floorWoodMat, false);
    // Floor-to-ceiling packed colorful HD bookshelves along East & North walls
    for (const bz of [11.6, 13.7, 15.8]) {
      addStaticBox(f2, 0.54, 2.65, 1.95, 59.45, SCHOOL_Y.F2 + 1.325, bz, bookshelfMat, true);
    }
    for (const bx of [51.2, 53.7, 56.2]) {
      addStaticBox(f2, 2.35, 2.65, 0.54, bx, SCHOOL_Y.F2 + 1.325, 17.55, bookshelfMat, true);
    }
    // Interactive Rare-Book Archive Cabinet + Rolling Book Cart
    addInteractiveCabinet({
      parent: f2,
      id: 'h6_cab_library_archive',
      label: 'Library Rare-Books Cabinet',
      x: 44.52,
      floorY: SCHOOL_Y.F2,
      z: 12.1,
      rotY: Math.PI * 0.5,
      w: 1.25,
      h: 1.9,
      d: 0.46,
      style: 'wood_books',
    });
    const bookCart = buildLibraryBookCart(detailMats);
    bookCart.position.set(51.4, SCHOOL_Y.F2, 11.4);
    f2.add(bookCart);

    // Large Warm Oak Reading Tables with Detailed Tapered-Leg Forest-Green Library Chairs & Open Books!
    for (const tx of [48.5, 54.0]) {
      placeSchoolFurniture(f2, 'dining_table', tx, SCHOOL_Y.F2, 14.2, 0, 'schoolLibrary');
      // Open study books on table
      addStaticBox(f2, 0.34, 0.035, 0.24, tx - 0.32, SCHOOL_Y.F2 + 0.74, 14.08, whiteMat, false);
      addStaticBox(f2, 0.28, 0.035, 0.22, tx + 0.34, SCHOOL_Y.F2 + 0.74, 14.32, blueChairMat, false);
      for (const ox of [-0.52, 0.52]) {
        const chS = buildDetailedLibraryChair(detailMats, greenChairMat);
        chS.position.set(tx + ox, SCHOOL_Y.F2, 13.26);
        chS.rotation.y = 0;
        const chN = buildDetailedLibraryChair(detailMats, greenChairMat);
        chN.position.set(tx + ox, SCHOOL_Y.F2, 15.14);
        chN.rotation.y = Math.PI;
        f2.add(chS, chN);
      }
    }
    addPoster(f2, this.tex.libraryPoster, 1.5, 1.0, 44.22, SCHOOL_Y.F2 + 1.65, 14.2, Math.PI * 0.5);
    addPottedPlant(f2, 45.3, SCHOOL_Y.F2, 16.8, 0.9);
    addCeilingLightStrip(f2, 49.0, SCHOOL_Y.F2 + 3.36, 14.1, 2.6);
    addCeilingLightStrip(f2, 55.0, SCHOOL_Y.F2 + 3.36, 14.1, 2.6);
    this.registerPart('part_h6_library', NAMES.parts.libraryBooksPart, f2, new THREE.Vector3(54.0, SCHOOL_Y.F2 + 1.0, 17.05), false);
    this.hidingSpots.push({
      id: 'h6_hide_library_shelf',
      label: 'Hide in Library Archive Alcove',
      prompt: 'Hide in Library Archive Alcove',
      room: 'schoolLibrary',
      maskKind: 'slats',
      triggerPos: new THREE.Vector3(57.8, SCHOOL_Y.F2 + 1.0, 16.5),
      cameraPos: new THREE.Vector3(58.4, SCHOOL_Y.F2 + 1.12, 16.9),
      exitPos: new THREE.Vector3(57.3, SCHOOL_Y.F2, 16.2),
      baseYaw: -Math.PI * 0.75,
    });

    // --- 2F COMPUTER LAB (South-East, X: 44..60, Z: 0..7.8 — Exact Match to "Computer Lab" render!) ---
    addStaticBox(f2, 15.6, 0.03, 7.5, 52.0, SCHOOL_Y.F2 + 0.015, 3.9, floorLabMat, false);
    // Wide Silver-Framed Whiteboard on East Wall (X = 59.76) + Teacher Desk with HD PC, Swivel Chair & Globe!
    addPoster(f2, this.tex.whiteboard, 4.4, 1.55, 59.76, SCHOOL_Y.F2 + 1.68, 3.9, -Math.PI * 0.5);
    placeSchoolFurniture(f2, 'desk', 57.6, SCHOOL_Y.F2, 6.2, -Math.PI * 0.5, 'schoolComputerLab');
    const teacherLabPc = buildDetailedPCWorkstation(detailMats, { withTower: true, withSpeakers: true });
    teacherLabPc.position.set(57.6, SCHOOL_Y.F2 + 0.74, 5.95);
    teacherLabPc.rotation.y = Math.PI * 0.5;
    f2.add(teacherLabPc);
    const teacherLabChair = buildDetailedOfficeSwivelChair(detailMats, blueChairMat);
    teacherLabChair.position.set(58.42, SCHOOL_Y.F2, 6.15);
    teacherLabChair.rotation.y = -Math.PI * 0.5;
    f2.add(teacherLabChair);
    const globeStand = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 0.14, 10), brassMat);
    globeStand.position.set(57.6, SCHOOL_Y.F2 + 0.8, 6.62);
    const globe = new THREE.Mesh(
      new THREE.SphereGeometry(0.2, 16, 16),
      new THREE.MeshStandardMaterial({ color: '#38bdf8', roughness: 0.35 })
    );
    globe.position.set(57.6, SCHOOL_Y.F2 + 1.02, 6.62);
    f2.add(globeStand, globe);

    // Interactive Server & Software Media Cabinet on West Wall
    addInteractiveCabinet({
      parent: f2,
      id: 'h6_cab_comp_server',
      label: 'Computer Lab Media & Server Cabinet',
      x: 44.52,
      floorY: SCHOOL_Y.F2,
      z: 3.8,
      rotY: Math.PI * 0.5,
      w: 1.15,
      h: 1.85,
      d: 0.5,
      style: 'steel_filing',
    });

    // 3 tidy rows of twin-seat Computer Desks with FULL HD PC Workstations (VESA Monitor, Tower, Keyboard, Mouse, Speakers) & 5-Star Ergonomic Swivel Chairs!
    for (const cx of [47.2, 50.4, 53.6]) {
      for (const cz of [2.1, 5.4]) {
        placeSchoolFurniture(f2, 'desk', cx, SCHOOL_Y.F2, cz, Math.PI * 0.5, 'schoolComputerLab');
        for (const mz of [-0.36, 0.36]) {
          const pc = buildDetailedPCWorkstation(detailMats, { withTower: true, withSpeakers: true });
          pc.position.set(cx, SCHOOL_Y.F2 + 0.74, cz + mz);
          pc.rotation.y = -Math.PI * 0.5; // Monitor faces -X (toward student chair at cx - 0.65)
          f2.add(pc);
          const swChair = buildDetailedOfficeSwivelChair(detailMats, blueChairMat);
          swChair.position.set(cx - 0.65, SCHOOL_Y.F2, cz + mz);
          swChair.rotation.y = Math.PI * 0.5;
          f2.add(swChair);
        }
      }
    }
    addCeilingLightStrip(f2, 49.0, SCHOOL_Y.F2 + 3.36, 3.9, 2.6);
    addCeilingLightStrip(f2, 55.0, SCHOOL_Y.F2 + 3.36, 3.9, 2.6);
    this.hidingSpots.push({
      id: 'h6_hide_comp_desk',
      label: 'Hide under Computer Lab Desk',
      prompt: 'Hide under Computer Lab Desk',
      room: 'schoolComputerLab',
      maskKind: 'blanket',
      triggerPos: new THREE.Vector3(56.6, SCHOOL_Y.F2 + 0.9, 6.2),
      cameraPos: new THREE.Vector3(57.5, SCHOOL_Y.F2 + 0.56, 6.2),
      exitPos: new THREE.Vector3(56.4, SCHOOL_Y.F2, 6.2),
      baseYaw: -Math.PI * 0.5,
    });

    registerRoom('schoolCorridor2F', '2F Central Corridor & Mezzanine', '2F', 16.0, 44.0, 0.2, 17.8, 'tile', 25.2, 10.2);
    registerRoom('schoolWestCorridor2F', '2F West Corridor', '2F', 0.2, 16.0, 7.8, 10.2, 'tile', 9.0, 9.0);
    registerRoom('schoolEastCorridor2F', '2F East Corridor', '2F', 44.0, 59.8, 7.8, 10.2, 'tile', 51.0, 9.0);
    registerRoom('school2A', 'Class 2-A', '2F', 0.2, 15.8, 10.2, 17.8, 'wood', 11.5, 13.5);
    registerRoom('school2B', 'Class 2-B', '2F', 0.2, 15.8, 0.2, 7.8, 'wood', 11.5, 4.5);
    registerRoom('schoolLibrary', '2F Library', '2F', 44.2, 59.8, 10.2, 17.8, 'wood', 49.5, 12.0);
    registerRoom('schoolComputerLab', '2F Computer Lab', '2F', 44.2, 59.8, 0.2, 7.8, 'tile', 49.5, 4.5);
    // Walkable 2F nav rectangles (strictly excluding central atrium void X: 20..40, Z: 2.6..9.2!)
    this.navFloorRects.push(
      { id: 'nav_f2_west', floor: '2F', minX: 0.3, maxX: 19.7, minZ: 0.2, maxZ: 17.8 },
      { id: 'nav_f2_east', floor: '2F', minX: 40.3, maxX: 59.7, minZ: 0.2, maxZ: 17.8 },
      { id: 'nav_f2_south_bridge', floor: '2F', minX: 16.0, maxX: 44.0, minZ: 0.2, maxZ: 2.4 },
      { id: 'nav_f2_north_landing', floor: '2F', minX: 16.0, maxX: 44.0, minZ: 9.4, maxZ: 17.8 }
    );

    // =========================================================================
    // 3. SECOND FLOOR 3F (60 m × 18 m: Corridor, Class 3-A/3-B, Science Lab, Music/Art Room)
    // =========================================================================
    const f3 = this.streamGroups.f3;
    // 3F Floor Slabs with OPEN STAIRWELL CUTOUT (X: 26.9..33.1, Z: 10.4..15.8) so 2F -> 3F Grand Staircase lands cleanly!
    addStaticBox(f3, 26.9, 0.16, 18.0, 13.45, SCHOOL_Y.F3 - 0.08, 9.0, floorTileMat, false);
    addStaticBox(f3, 26.9, 0.16, 18.0, 46.55, SCHOOL_Y.F3 - 0.08, 9.0, floorTileMat, false);
    addStaticBox(f3, 6.2, 0.16, 10.4, 30.0, SCHOOL_Y.F3 - 0.08, 5.2, floorTileMat, false);
    addStaticBox(f3, 6.2, 0.16, 2.2, 30.0, SCHOOL_Y.F3 - 0.08, 16.9, floorTileMat, false);
    // 3F Ceiling WITH OPEN STAIRWELL CUTOUT (X: 26.9..33.1, Z: 10.4..15.8) so 3F -> ROOFTOP Staircase walks straight up!
    addStaticBox(f3, 26.9, 0.2, 18.0, 13.45, SCHOOL_Y.F3 + 3.45, 9.0, ceilingMat, false);
    addStaticBox(f3, 26.9, 0.2, 18.0, 46.55, SCHOOL_Y.F3 + 3.45, 9.0, ceilingMat, false);
    addStaticBox(f3, 6.2, 0.2, 10.4, 30.0, SCHOOL_Y.F3 + 3.45, 5.2, ceilingMat, false);
    addStaticBox(f3, 6.2, 0.2, 2.2, 30.0, SCHOOL_Y.F3 + 3.45, 16.9, ceilingMat, false);

    // 3F PUNCTURED outer perimeter walls — crystal-clear windows opening to 3D Outside Campus World!
    addExteriorWallWithWindows({
      parent: f3,
      floorY: SCHOOL_Y.F3,
      axis: 'x',
      fixedCoord: 0.0,
      start: 0.0,
      end: 60.0,
      inwardRotY: 0,
      windows: [
        { center: 4.0, width: 3.8, curtains: true },
        { center: 8.8, width: 3.8, curtains: true },
        { center: 13.4, width: 3.2, curtains: true },
        { center: 20.5, width: 4.8, height: 2.1 },
        { center: 26.8, width: 4.8, height: 2.1 },
        { center: 33.2, width: 4.8, height: 2.1 },
        { center: 39.5, width: 4.8, height: 2.1 },
        { center: 49.0, width: 4.0, curtains: true },
        { center: 54.8, width: 4.0, curtains: true },
      ],
    });
    addExteriorWallWithWindows({
      parent: f3,
      floorY: SCHOOL_Y.F3,
      axis: 'x',
      fixedCoord: 18.0,
      start: 0.0,
      end: 60.0,
      inwardRotY: Math.PI,
      windows: [
        { center: 4.0, width: 3.8, curtains: true },
        { center: 8.8, width: 3.8, curtains: true },
        { center: 13.4, width: 3.2, curtains: true },
        { center: 30.0, width: 5.2, sill: 1.05, height: 2.1 },
        { center: 48.0, width: 3.8, curtains: true },
        { center: 54.0, width: 3.8, curtains: true },
      ],
    });
    addExteriorWallWithWindows({
      parent: f3,
      floorY: SCHOOL_Y.F3,
      axis: 'z',
      fixedCoord: 0.0,
      start: 0.0,
      end: 18.0,
      inwardRotY: Math.PI * 0.5,
      windows: [{ center: 9.0, width: 2.0, sill: 0.88, height: 2.15 }],
    });
    addExteriorWallWithWindows({
      parent: f3,
      floorY: SCHOOL_Y.F3,
      axis: 'z',
      fixedCoord: 60.0,
      start: 0.0,
      end: 18.0,
      inwardRotY: -Math.PI * 0.5,
      windows: [{ center: 9.0, width: 2.0, sill: 0.88, height: 2.15 }],
    });

    // 3F Corridor Amenities (Hand-Wash Sinks, Fire Stations, Notice Boards, South Study Benches, Trophy Case)
    const f3Trophy = buildTrophyDisplayCase(detailMats);
    f3Trophy.position.set(43.48, SCHOOL_Y.F3, 4.4);
    f3Trophy.rotation.y = -Math.PI * 0.5;
    f3.add(f3Trophy);
    this.staticColliders.push({ minX: 43.1, maxX: 43.9, minY: SCHOOL_Y.F3, maxY: SCHOOL_Y.F3 + 2.1, minZ: 3.55, maxZ: 5.25 });
    addStaticBox(f3, 2.2, 0.45, 0.52, 23.2, SCHOOL_Y.F3 + 0.225, 0.72, woodOakMat, true);
    addStaticBox(f3, 2.2, 0.45, 0.52, 36.8, SCHOOL_Y.F3 + 0.225, 0.72, woodOakMat, true);
    const sink3W = buildCorridorHandWashTrough(detailMats);
    sink3W.position.set(4.6, SCHOOL_Y.F3, 9.88);
    sink3W.rotation.y = Math.PI;
    const fire3W = buildFireExtinguisherStation(detailMats);
    fire3W.position.set(15.1, SCHOOL_Y.F3, 10.02);
    fire3W.rotation.y = Math.PI;
    const sink3E = buildCorridorHandWashTrough(detailMats);
    sink3E.position.set(55.4, SCHOOL_Y.F3, 9.88);
    sink3E.rotation.y = Math.PI;
    const fire3E = buildFireExtinguisherStation(detailMats);
    fire3E.position.set(45.1, SCHOOL_Y.F3, 10.02);
    fire3E.rotation.y = Math.PI;
    f3.add(sink3W, fire3W, sink3E, fire3E);
    addPoster(f3, this.tex.bulletinBoard, 2.1, 1.15, 4.6, SCHOOL_Y.F3 + 1.65, 7.95, 0);
    addPoster(f3, this.tex.bulletinBoard, 2.1, 1.15, 55.4, SCHOOL_Y.F3 + 1.65, 7.95, 0);

    addCeilingLightStrip(f3, 24.0, SCHOOL_Y.F3 + 3.36, 5.5, 2.6);
    addCeilingLightStrip(f3, 36.0, SCHOOL_Y.F3 + 3.36, 5.5, 2.6);
    addCeilingLightStrip(f3, 8.0, SCHOOL_Y.F3 + 3.36, 9.0, 2.4);
    addCeilingLightStrip(f3, 52.0, SCHOOL_Y.F3 + 3.36, 9.0, 2.4);
    addPottedPlant(f3, 25.4, SCHOOL_Y.F3, 10.7, 1.0);
    addPottedPlant(f3, 34.6, SCHOOL_Y.F3, 10.7, 1.0);
    // 100% OPEN & WALKABLE 3F -> ROOFTOP GRAND STAIRCASE (ZERO blocking iron gate, ZERO drop-down glitch!)
    buildGrandStairFlight(f3, SCHOOL_Y.F3);
    addRoomPlaque(f3, 'ROOFTOP TERRACE', 30.0, SCHOOL_Y.F3 + 2.9, 10.2, Math.PI);
    addExitSign(f3, 30.0, SCHOOL_Y.F3 + 2.55, 10.2, Math.PI);

    // 3F Wing dividing walls with wide open 2.4 m corridor archways
    addStaticBox(f3, 0.22, 3.45, 7.8, 16.0, SCHOOL_Y.F3 + 1.725, 3.9, wallWainscotMat, true, true);
    addStaticBox(f3, 0.22, 3.45, 7.8, 16.0, SCHOOL_Y.F3 + 1.725, 14.1, wallWainscotMat, true, true);
    addStaticBox(f3, 0.22, 3.45, 7.8, 44.0, SCHOOL_Y.F3 + 1.725, 3.9, wallWainscotMat, true, true);
    addStaticBox(f3, 0.22, 3.45, 7.8, 44.0, SCHOOL_Y.F3 + 1.725, 14.1, wallWainscotMat, true, true);
    addStaticBox(f3, 0.3, 0.38, 2.5, 16.0, SCHOOL_Y.F3 + 3.22, 9.0, woodOakMat, false);
    addStaticBox(f3, 0.3, 0.38, 2.5, 44.0, SCHOOL_Y.F3 + 3.22, 9.0, woodOakMat, false);

    addWallWithDoor({ parent: f3, floor: '3F', floorY: SCHOOL_Y.F3, axis: 'x', fixedCoord: 10.2, start: 0.0, end: 16.0, doorCenter: 11.5, doorId: 'h6_door_3a', doorLabel: 'Class 3-A Door', plaqueText: 'CLASS 3-A' });
    addWallWithDoor({ parent: f3, floor: '3F', floorY: SCHOOL_Y.F3, axis: 'x', fixedCoord: 7.8, start: 0.0, end: 16.0, doorCenter: 11.5, doorId: 'h6_door_3b', doorLabel: 'Class 3-B Door', plaqueText: 'CLASS 3-B' });
    addWallWithDoor({ parent: f3, floor: '3F', floorY: SCHOOL_Y.F3, axis: 'x', fixedCoord: 10.2, start: 44.0, end: 60.0, doorCenter: 48.5, doorId: 'h6_door_science', doorLabel: 'Science Lab Door', plaqueText: 'SCIENCE LAB' });
    addWallWithDoor({ parent: f3, floor: '3F', floorY: SCHOOL_Y.F3, axis: 'x', fixedCoord: 7.8, start: 44.0, end: 60.0, doorCenter: 48.5, doorId: 'h6_door_music', doorLabel: 'Music / Art Room Door', plaqueText: 'MUSIC / ART' });

    // Class 3-A & Class 3-B
    buildStandardClassroom(f3, SCHOOL_Y.F3, 10.2, 18.0, 'school3A', {
      hideSpotId: 'h6_hide_desk_3a',
      hideLabel: "Hide under Class 3-A Teacher's Desk",
    });
    buildStandardClassroom(f3, SCHOOL_Y.F3, 0.0, 7.8, 'school3B', {
      hideSpotId: 'h6_hide_desk_3b',
      hideLabel: "Hide under Class 3-B Teacher's Desk",
    });

    // --- 3F SCIENCE LAB (North-East, X: 44..60, Z: 10.2..18.0 — ULTRA-REALISTIC CHEMISTRY LAB!) ---
    addStaticBox(f3, 15.6, 0.03, 7.5, 52.0, SCHOOL_Y.F3 + 0.015, 14.1, floorLabMat, false);
    // 3 INTERACTIVE Glass-Front Reagent & Specimen Cabinets along East Wall (openable with glowing reagent bottles inside!)
    const labCabLabels = ['Acids & Titration Reagent Cabinet', 'Organic Solvents Cabinet', 'Lab Glassware & Specimen Cabinet'];
    [12.0, 14.2, 16.4].forEach((cz, ci) => {
      addInteractiveCabinet({
        parent: f3,
        id: `h6_cab_science_${ci + 1}`,
        label: labCabLabels[ci],
        x: 59.48,
        floorY: SCHOOL_Y.F3,
        z: cz,
        rotY: -Math.PI * 0.5,
        w: 1.25,
        h: 1.92,
        d: 0.48,
        style: 'glass_reagent',
      });
    });

    // 3 Large White/Grey Science Lab Workbenches with Ultra-Realistic Borosilicate Glassware, Distillation Rig, Microscope, Analytical Balance, Sinks & 4-Legged Orange Lab Stools!
    const labBenchCoords: Array<[number, number]> = [
      [48.8, 13.8],
      [53.4, 13.8],
      [53.4, 16.2],
    ];
    labBenchCoords.forEach(([bx, bz], benchIdx) => {
      placeSchoolFurniture(f3, 'sink_unit', bx, SCHOOL_Y.F3, bz, 0, 'schoolScienceLab');
      const topY = SCHOOL_Y.F3 + 0.88;
      // Swan-neck chrome lab faucet & dual brass gas tap on every bench
      const faucet = buildLabFaucetAndGasTap(detailMats);
      faucet.position.set(bx - 0.55, topY, bz - 0.14);
      f3.add(faucet);

      if (benchIdx === 0) {
        // Bench 1: Complete Distillation Apparatus (retort stand, boiling flask, glowing blue Bunsen burner, Liebig condenser, receiving flask) + 6-Tube Rack!
        const distil = buildDistillationApparatus(detailMats, '#0ea5e9', this.labFlames);
        distil.position.set(bx + 0.05, topY, bz + 0.02);
        f3.add(distil);
        const rack = buildTestTubeRack(detailMats);
        rack.position.set(bx - 0.3, topY, bz + 0.14);
        f3.add(rack);
        const amberBot = buildReagentBottle(borosilicateGlassMat, true, '#b45309');
        amberBot.position.set(bx + 0.52, topY, bz - 0.12);
        f3.add(amberBot);
      } else if (benchIdx === 1) {
        // Bench 2: 14-Part Optical Microscope + Double-Pan Brass Analytical Balance + Graduated Borosilicate Glassware!
        const micro = buildOpticalMicroscope(detailMats);
        micro.position.set(bx - 0.25, topY, bz + 0.04);
        micro.rotation.y = 0.35;
        const balance = buildAnalyticalBalance(detailMats);
        balance.position.set(bx + 0.3, topY, bz + 0.02);
        const beakerA = buildGraduatedBeaker(borosilicateGlassMat, '#10b981', 0.62, true);
        beakerA.position.set(bx - 0.02, topY, bz - 0.12);
        const flaskB = buildErlenmeyerFlask(borosilicateGlassMat, '#2563eb', 0.52, 0.95);
        flaskB.position.set(bx + 0.55, topY, bz - 0.1);
        f3.add(micro, balance, beakerA, flaskB);
      } else {
        // Bench 3 (Chemistry Mix Puzzle Station): 3 Translucent Borosilicate Erlenmeyer Flasks + 2 Graduated Beakers + Test Tube Rack + Apothecary Reagent Bottles!
        const flask1 = buildErlenmeyerFlask(borosilicateGlassMat, '#2563eb', 0.58, 1.05);
        flask1.position.set(bx - 0.34, topY, bz + 0.08);
        const flask2 = buildErlenmeyerFlask(borosilicateGlassMat, '#eab308', 0.64, 1.0);
        flask2.position.set(bx - 0.1, topY, bz - 0.06);
        const flask3 = buildErlenmeyerFlask(borosilicateGlassMat, '#ec4899', 0.5, 1.12);
        flask3.position.set(bx + 0.16, topY, bz + 0.08);
        const beaker1 = buildGraduatedBeaker(borosilicateGlassMat, '#10b981', 0.58, true);
        beaker1.position.set(bx + 0.38, topY, bz - 0.05);
        const rack2 = buildTestTubeRack(detailMats);
        rack2.position.set(bx + 0.55, topY, bz + 0.1);
        rack2.rotation.y = -0.25;
        const botAmber = buildReagentBottle(borosilicateGlassMat, true, '#92400e');
        botAmber.position.set(bx - 0.45, topY, bz - 0.15);
        const botClear = buildReagentBottle(borosilicateGlassMat, false, '#06b6d4');
        botClear.position.set(bx - 0.28, topY, bz - 0.16);
        f3.add(flask1, flask2, flask3, beaker1, rack2, botAmber, botClear);
      }

      // 4 Detailed 4-Legged Chrome + Footrest Ring + Glossy Orange Cushion Lab Stools per bench!
      for (const sx of [-0.45, 0.45]) {
        for (const szOff of [-0.58, 0.58]) {
          const stool = buildDetailedLabStool(detailMats, orangeStoolMat);
          stool.position.set(bx + sx, SCHOOL_Y.F3, bz + szOff);
          f3.add(stool);
        }
      }
    });
    // HD Periodic Table of Elements + Chemistry Safety Formula Chart on West Wall
    addPoster(f3, this.tex.periodicTable, 2.55, 1.32, 44.22, SCHOOL_Y.F3 + 1.72, 12.6, Math.PI * 0.5);
    addPoster(f3, this.tex.chemChart, 1.55, 1.0, 44.22, SCHOOL_Y.F3 + 1.65, 15.6, Math.PI * 0.5);
    addCeilingLightStrip(f3, 49.0, SCHOOL_Y.F3 + 3.36, 14.1, 2.6);
    addCeilingLightStrip(f3, 55.0, SCHOOL_Y.F3 + 3.36, 14.1, 2.6);
    this.registerPart('part_h6_science', NAMES.parts.scienceChemPart, f3, new THREE.Vector3(53.4, SCHOOL_Y.F3 + 1.18, 16.2), false);
    this.hidingSpots.push({
      id: 'h6_hide_science_bench',
      label: 'Hide under Science Lab Bench',
      prompt: 'Hide under Science Lab Bench',
      room: 'schoolScienceLab',
      maskKind: 'blanket',
      triggerPos: new THREE.Vector3(48.8, SCHOOL_Y.F3 + 0.9, 12.6),
      cameraPos: new THREE.Vector3(48.8, SCHOOL_Y.F3 + 0.56, 13.7),
      exitPos: new THREE.Vector3(48.8, SCHOOL_Y.F3, 12.4),
      baseYaw: Math.PI,
    });

    // --- 3F MUSIC / ART ROOM (South-East, X: 44..60, Z: 0..7.8 — Exact Match to "Music / Art Room" render!) ---
    addStaticBox(f3, 15.6, 0.03, 7.5, 52.0, SCHOOL_Y.F3 + 0.015, 3.9, floorWoodMat, false);

    // Sculpted Concert-Grade Glossy Black Grand Piano with Open Angled Lid, Gold Harp, Keyboard, Pedals & Bench!
    const px = 47.6;
    const pz = 2.8;
    addStaticBox(f3, 1.92, 0.34, 2.18, px, SCHOOL_Y.F3 + 0.88, pz, pianoBlackMat, true);
    addStaticBox(f3, 1.38, 0.34, 0.95, px - 0.25, SCHOOL_Y.F3 + 0.88, pz - 1.38, pianoBlackMat, false);
    // Golden internal piano harp strings plate visible under propped lid!
    addStaticBox(f3, 1.55, 0.04, 1.85, px - 0.05, SCHOOL_Y.F3 + 1.06, pz - 0.2, brassMat, false);
    const pianoLid = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.05, 2.28), pianoBlackMat);
    pianoLid.position.set(px + 0.16, SCHOOL_Y.F3 + 1.44, pz - 0.18);
    pianoLid.rotation.z = -0.36;
    f3.add(pianoLid);
    // Brass lid prop stick
    const lidStick = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.86, 6), brassMat);
    lidStick.position.set(px - 0.65, SCHOOL_Y.F3 + 1.36, pz - 0.1);
    lidStick.rotation.z = -0.18;
    f3.add(lidStick);
    // 3 sculpted black piano legs + brass casters & foot pedal lyre
    for (const [lx, lz] of [[-0.8, 0.92], [0.8, 0.92], [-0.25, -1.58]]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.036, 0.72, 10), pianoBlackMat);
      leg.position.set(px + lx, SCHOOL_Y.F3 + 0.36, pz + lz);
      f3.add(leg);
    }
    addStaticBox(f3, 0.32, 0.56, 0.08, px, SCHOOL_Y.F3 + 0.34, pz + 0.68, pianoBlackMat, false);
    addStaticBox(f3, 0.28, 0.05, 0.18, px, SCHOOL_Y.F3 + 0.08, pz + 0.72, brassMat, false);
    // Ivory & ebony 88-key keyboard + sheet music stand + tufted black bench
    addStaticBox(f3, 1.54, 0.06, 0.28, px, SCHOOL_Y.F3 + 0.82, pz + 1.15, whiteMat, false);
    addStaticBox(f3, 1.44, 0.04, 0.12, px, SCHOOL_Y.F3 + 0.86, pz + 1.07, pianoBlackMat, false);
    addStaticBox(f3, 0.55, 0.34, 0.03, px, SCHOOL_Y.F3 + 1.18, pz + 0.94, whiteMat, false);
    addStaticBox(f3, 0.98, 0.48, 0.42, px, SCHOOL_Y.F3 + 0.24, pz + 1.75, pianoBlackMat, true);

    // Art Studio Corner: 3 Wooden A-Frame Artist Easels with Painted HD Canvases & Detailed 4-Legged Wooden Stools!
    const easelDefs: Array<[number, number, number, THREE.Texture | null]> = [
      [54.2, 3.2, -0.35, this.tex.artPaintingA],
      [56.4, 4.8, -0.55, this.tex.artPaintingB],
      [57.2, 2.4, -0.25, this.tex.artPaintingA],
    ];
    for (const [ex, ez, erot, paintTex] of easelDefs) {
      const eg = new THREE.Group();
      eg.position.set(ex, SCHOOL_Y.F3, ez);
      eg.rotation.y = erot;
      const legL = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.68, 0.05), woodOakMat);
      legL.position.set(-0.28, 0.84, 0);
      legL.rotation.z = -0.14;
      const legR = legL.clone();
      legR.position.x = 0.28;
      legR.rotation.z = 0.14;
      const legBack = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.58, 0.05), woodOakMat);
      legBack.position.set(0, 0.78, -0.38);
      legBack.rotation.x = 0.34;
      const ledge = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.05, 0.09), woodDarkMat);
      ledge.position.set(0, 0.82, 0.08);
      const canvasMat = paintTex
        ? new THREE.MeshBasicMaterial({ map: paintTex })
        : new THREE.MeshStandardMaterial({ color: '#f8fafc' });
      const canvasBoard = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.64, 0.04), canvasMat);
      canvasBoard.position.set(0, 1.16, 0.05);
      canvasBoard.rotation.x = -0.14;
      eg.add(legL, legR, legBack, ledge, canvasBoard);
      f3.add(eg);
      // Detailed 4-legged splayed wooden artist stool right beside easel
      const artStool = buildDetailedArtStool(detailMats);
      artStool.position.set(ex - 0.55, SCHOOL_Y.F3, ez + 0.45);
      f3.add(artStool);
      this.staticColliders.push({
        minX: ex - 0.38,
        maxX: ex + 0.38,
        minY: SCHOOL_Y.F3,
        maxY: SCHOOL_Y.F3 + 1.65,
        minZ: ez - 0.45,
        maxZ: ez + 0.35,
      });
    }
    // Blue Art Pinboard + Framed Watercolor Wall Paintings + Assembly Hymn Melody Sheet + INTERACTIVE Supply Cabinet!
    addPoster(f3, this.tex.artPinboard, 2.8, 1.38, 59.76, SCHOOL_Y.F3 + 1.68, 4.2, -Math.PI * 0.5);
    addPoster(f3, this.tex.artPaintingA, 0.95, 0.72, 46.2, SCHOOL_Y.F3 + 1.75, 7.64, Math.PI);
    addPoster(f3, this.tex.artPaintingB, 0.95, 0.72, 47.4, SCHOOL_Y.F3 + 1.75, 7.64, Math.PI);
    addPoster(f3, this.tex.musicMelodySheet, 1.55, 0.85, 44.22, SCHOOL_Y.F3 + 1.68, 3.6, Math.PI * 0.5);
    addInteractiveCabinet({
      parent: f3,
      id: 'h6_cab_art_supply',
      label: 'Art & Music Supply Cabinet',
      x: 58.6,
      floorY: SCHOOL_Y.F3,
      z: 7.22,
      rotY: Math.PI,
      w: 1.2,
      h: 1.85,
      d: 0.46,
      style: 'wood_books',
    });
    addCeilingLightStrip(f3, 49.0, SCHOOL_Y.F3 + 3.36, 3.9, 2.6);
    addCeilingLightStrip(f3, 55.0, SCHOOL_Y.F3 + 3.36, 3.9, 2.6);

    // Part #5: Music Melody Reward + Key #3: Clock Tower Key tucked neatly by Music/Art Cabinet!
    this.registerPart('part_h6_music', NAMES.parts.musicMelodyPart, f3, new THREE.Vector3(51.2, SCHOOL_Y.F3 + 1.0, 4.0), false);
    this.registerKey(
      'tower_key',
      NAMES.keys.tower_key,
      NAMES.toasts.schoolTowerKeyFound,
      f3,
      new THREE.Vector3(58.6, SCHOOL_Y.F3 + 0.62, 6.45),
      '#f59e0b'
    );
    this.hidingSpots.push({
      id: 'h6_hide_music_art',
      label: 'Hide behind Art Room Canvas Rack',
      prompt: 'Hide behind Art Room Canvas Rack',
      room: 'schoolMusicArtRoom',
      maskKind: 'curtain',
      triggerPos: new THREE.Vector3(45.8, SCHOOL_Y.F3 + 1.0, 6.0),
      cameraPos: new THREE.Vector3(44.9, SCHOOL_Y.F3 + 1.08, 6.8),
      exitPos: new THREE.Vector3(46.0, SCHOOL_Y.F3, 5.8),
      baseYaw: Math.PI * 0.5,
    });

    registerRoom('schoolCorridor3F', '3F Central Corridor', '3F', 16.0, 44.0, 0.2, 17.8, 'tile', 30.0, 6.0);
    registerRoom('schoolWestCorridor3F', '3F West Corridor', '3F', 0.2, 16.0, 7.8, 10.2, 'tile', 9.0, 9.0);
    registerRoom('schoolEastCorridor3F', '3F East Corridor', '3F', 44.0, 59.8, 7.8, 10.2, 'tile', 51.0, 9.0);
    registerRoom('school3A', 'Class 3-A', '3F', 0.2, 15.8, 10.2, 17.8, 'wood', 11.5, 13.5);
    registerRoom('school3B', 'Class 3-B', '3F', 0.2, 15.8, 0.2, 7.8, 'wood', 11.5, 4.5);
    registerRoom('schoolScienceLab', '3F Science Lab', '3F', 44.2, 59.8, 10.2, 17.8, 'tile', 49.5, 12.0);
    registerRoom('schoolMusicArtRoom', '3F Music / Art Room', '3F', 44.2, 59.8, 0.2, 7.8, 'wood', 51.4, 5.6);
    this.navFloorRects.push({ id: 'nav_f3_main', floor: '3F', minX: 0.3, maxX: 59.7, minZ: 0.2, maxZ: 17.8 });

    // =========================================================================
    // 4. TRUE HOLLOW OPENABLE CORRIDOR LOCKERS (ALL 60 Lockers Openable with Real Interior Depth!)
    // =========================================================================
    const buildCorridorLockers = (
      parent: THREE.Group,
      floor: NavFloorId,
      floorY: number,
      startIdx: number,
      hideCount: number
    ) => {
      const lockerMat = new THREE.MeshStandardMaterial({
        color: '#ffffff',
        map: this.tex.lockerVents ?? undefined,
        roughness: 0.42,
        metalness: 0.32,
      });
      const lockerInnerMat = new THREE.MeshStandardMaterial({
        color: '#3c4856',
        roughness: 0.72,
        metalness: 0.22,
      });
      const xs: number[] = [];
      if (floor === '1F') {
        // Leave clear gap around 1F Janitor Niche (X=25) and 1F Gym Walkway Door (X=38.6)
        for (let i = 0; i < 10; i++) xs.push(16.5 + i * 0.72);
        for (let i = 0; i < 3; i++) xs.push(35.2 + i * 0.72);
        for (let i = 0; i < 7; i++) xs.push(40.3 + i * 0.52);
      } else {
        for (let i = 0; i < 10; i++) xs.push(17.2 + i * 0.72);
        for (let i = 0; i < 10; i++) xs.push(35.6 + i * 0.72);
      }

      const bookPalette = ['#dc2626', '#2563eb', '#16a34a', '#d97706', '#7c3aed'];
      for (let i = 0; i < 20; i++) {
        const lx = xs[i];
        const lz = 17.52;
        const idx = startIdx + i + 1;
        const lw = floor === '1F' && i >= 13 ? 0.48 : 0.68;
        const ld = 0.5;
        const lh = 1.92;

        // TRUE HOLLOW 3D LOCKER SHELL (Back, Left, Right, Top, Bottom + Interior Shelf + Books/Bag!)
        addStaticBox(parent, lw, lh, 0.035, lx, floorY + lh * 0.5, lz + ld * 0.5 - 0.018, lockerInnerMat, false);
        addStaticBox(parent, 0.03, lh, ld, lx - lw * 0.5 + 0.015, floorY + lh * 0.5, lz, lockerMat, false);
        addStaticBox(parent, 0.03, lh, ld, lx + lw * 0.5 - 0.015, floorY + lh * 0.5, lz, lockerMat, false);
        addStaticBox(parent, lw, 0.04, ld, lx, floorY + lh - 0.02, lz, lockerMat, false);
        addStaticBox(parent, lw, 0.05, ld, lx, floorY + 0.025, lz, lockerMat, false);
        addStaticBox(parent, lw - 0.06, 0.025, ld - 0.08, lx, floorY + 1.42, lz + 0.02, lockerInnerMat, false);
        // Visible school supplies tucked inside every openable locker!
        const bMat = new THREE.MeshStandardMaterial({ color: bookPalette[idx % bookPalette.length], roughness: 0.68 });
        addStaticBox(parent, lw * 0.42, 0.07, 0.24, lx - lw * 0.1, floorY + 1.465, lz + 0.04, bMat, false);
        if (idx % 2 === 0) {
          addStaticBox(parent, lw * 0.48, 0.34, 0.22, lx + lw * 0.04, floorY + 0.22, lz + 0.04, woodDarkMat, false);
        }
        // Tight outer collider for the locker cabinet footprint
        this.staticColliders.push({
          minX: lx - lw * 0.5,
          maxX: lx + lw * 0.5,
          minY: floorY,
          maxY: floorY + lh,
          minZ: lz - ld * 0.5,
          maxZ: lz + ld * 0.5,
        });

        // Hinged swinging locker door with chrome handle (ALL 60 lockers open smoothly!)
        const doorPivot = new THREE.Group();
        doorPivot.position.set(lx - lw * 0.48, floorY, lz - ld * 0.5 - 0.01);
        const leaf = new THREE.Mesh(new THREE.BoxGeometry(lw - 0.035, lh - 0.06, 0.035), lockerMat);
        leaf.position.set(lw * 0.48, lh * 0.5, 0);
        const handle = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.14, 0.035), chromeMat);
        handle.position.set(lw - 0.09, 1.02, -0.028);
        doorPivot.add(leaf, handle);
        parent.add(doorPivot);

        const isHideable = i < hideCount;
        const lid = `h6_locker_${idx}`;
        this.lockers.push({
          id: lid,
          index: idx,
          floor,
          doorPivot,
          pos: new THREE.Vector3(lx, floorY + 1.0, lz - 0.35),
          open: false,
          angle: 0,
          hideable: isHideable,
          lootTaken: false,
        });
        if (isHideable) {
          this.hidingSpots.push({
            id: `h6_hide_locker_${idx}`,
            label: `Hide inside Locker #${idx}`,
            prompt: `Hide inside Locker #${idx}`,
            room: `schoolCorridor${floor}`,
            maskKind: 'slats',
            triggerPos: new THREE.Vector3(lx, floorY + 1.0, lz - 0.55),
            cameraPos: new THREE.Vector3(lx, floorY + 1.15, lz - 0.05),
            exitPos: new THREE.Vector3(lx, floorY, lz - 0.9),
            baseYaw: Math.PI,
          });
        }
      }
    };
    buildCorridorLockers(f1, '1F', SCHOOL_Y.F1, 0, 3);
    buildCorridorLockers(f2, '2F', SCHOOL_Y.F2, 20, 3);
    buildCorridorLockers(f3, '3F', SCHOOL_Y.F3, 40, 2);

    // =========================================================================
    // 5. REALISTIC OPEN-AIR SCHOOL ROOFTOP TERRACE ("CHHAT" — X: 0..60, Z: 0..18, Y = 10.75)
    //    Walk straight up 3F Grand Stairs into the Rooftop Penthouse & out through the Steel Door!
    // =========================================================================
    const rf = this.streamGroups.roof;
    // Waterproofed concrete tile roof deck WITH OPEN STAIRWELL CUTOUT (X: 26.9..33.1, Z: 10.4..15.8)!
    addStaticBox(rf, 26.9, 0.2, 18.0, 13.45, SCHOOL_Y.ROOF - 0.1, 9.0, roofTileConcreteMat, false);
    addStaticBox(rf, 26.9, 0.2, 18.0, 46.55, SCHOOL_Y.ROOF - 0.1, 9.0, roofTileConcreteMat, false);
    addStaticBox(rf, 6.2, 0.2, 10.4, 30.0, SCHOOL_Y.ROOF - 0.1, 5.2, roofTileConcreteMat, false);
    addStaticBox(rf, 6.2, 0.2, 2.2, 30.0, SCHOOL_Y.ROOF - 0.1, 16.9, roofTileConcreteMat, false);

    // Low concrete parapet curb (0.48 m) + Tall Transparent Japanese School Chain-Link Safety Fence (total 2.25 m) around all 4 edges!
    const buildRoofFenceEdge = (axis: 'x' | 'z', fixed: number, s0: number, s1: number) => {
      const len = s1 - s0;
      const mid = (s0 + s1) * 0.5;
      const curbH = 0.48;
      const fenceH = 1.75;
      const fenceMidY = SCHOOL_Y.ROOF + curbH + fenceH * 0.5;
      if (axis === 'x') {
        addStaticBox(rf, len, curbH, 0.26, mid, SCHOOL_Y.ROOF + curbH * 0.5, fixed, wallCreamMat, false);
        addStaticBox(rf, len, 0.055, 0.055, mid, SCHOOL_Y.ROOF + curbH + fenceH, fixed, chromeMat, false);
        addStaticBox(rf, len, 0.04, 0.04, mid, SCHOOL_Y.ROOF + curbH + fenceH * 0.5, fixed, chromeMat, false);
        const mesh = new THREE.Mesh(new THREE.PlaneGeometry(len, fenceH), chainLinkFenceMat);
        mesh.position.set(mid, fenceMidY, fixed);
        mesh.userData.__skipAnimeOutline = true;
        mesh.renderOrder = 2;
        rf.add(mesh);
        for (let px = s0; px <= s1 + 0.05; px += 3.0) {
          addStaticBox(rf, 0.055, fenceH, 0.055, Math.min(px, s1), fenceMidY, fixed, chromeMat, false);
        }
        this.staticColliders.push({
          minX: s0,
          maxX: s1,
          minY: SCHOOL_Y.ROOF,
          maxY: SCHOOL_Y.ROOF + 2.3,
          minZ: fixed - 0.15,
          maxZ: fixed + 0.15,
        });
      } else {
        addStaticBox(rf, 0.26, curbH, len, fixed, SCHOOL_Y.ROOF + curbH * 0.5, mid, wallCreamMat, false);
        addStaticBox(rf, 0.055, 0.055, len, fixed, SCHOOL_Y.ROOF + curbH + fenceH, mid, chromeMat, false);
        addStaticBox(rf, 0.04, 0.04, len, fixed, SCHOOL_Y.ROOF + curbH + fenceH * 0.5, mid, chromeMat, false);
        const mesh = new THREE.Mesh(new THREE.PlaneGeometry(len, fenceH), chainLinkFenceMat);
        mesh.rotation.y = Math.PI * 0.5;
        mesh.position.set(fixed, fenceMidY, mid);
        mesh.userData.__skipAnimeOutline = true;
        mesh.renderOrder = 2;
        rf.add(mesh);
        for (let pz = s0; pz <= s1 + 0.05; pz += 3.0) {
          addStaticBox(rf, 0.055, fenceH, 0.055, fixed, fenceMidY, Math.min(pz, s1), chromeMat, false);
        }
        this.staticColliders.push({
          minX: fixed - 0.15,
          maxX: fixed + 0.15,
          minY: SCHOOL_Y.ROOF,
          maxY: SCHOOL_Y.ROOF + 2.3,
          minZ: s0,
          maxZ: s1,
        });
      }
    };
    buildRoofFenceEdge('x', 0.0, 0.0, 60.0);
    buildRoofFenceEdge('x', 18.0, 0.0, 26.5);
    buildRoofFenceEdge('x', 18.0, 33.5, 60.0);
    buildRoofFenceEdge('z', 0.0, 0.0, 18.0);
    buildRoofFenceEdge('z', 60.0, 0.0, 18.0);

    // ROOFTOP STAIRWELL PENTHOUSE (X: 26.5..33.5, Z: 10.0..18.0, H: 3.1 m) — Walk straight off 3F stairs & open steel roof door!
    addStaticBox(rf, 7.2, 0.24, 8.2, 30.0, SCHOOL_Y.ROOF + 3.22, 14.0, wallCreamMat, false); // Penthouse roof slab
    addStaticBox(rf, 7.0, 3.1, 0.24, 30.0, SCHOOL_Y.ROOF + 1.55, 10.0, wallCreamMat, true, true); // South wall guards stairwell opening!
    addStaticBox(rf, 0.24, 3.1, 8.0, 26.5, SCHOOL_Y.ROOF + 1.55, 14.0, wallCreamMat, true, true); // West wall (Clock Tower access!)
    addExteriorWallWithWindows({
      parent: rf,
      floorY: SCHOOL_Y.ROOF,
      axis: 'x',
      fixedCoord: 18.0,
      start: 26.5,
      end: 33.5,
      inwardRotY: Math.PI,
      windows: [{ center: 30.0, width: 4.8, sill: 0.95, height: 1.85 }],
      wallMat: wallCreamMat,
    });
    // East Penthouse Wall with Openable Steel Rooftop Access Door at Z = 16.8 (right on the Top Landing!)
    addWallWithDoor({
      parent: rf,
      floor: 'ROOF',
      floorY: SCHOOL_Y.ROOF,
      axis: 'z',
      fixedCoord: 33.5,
      start: 10.0,
      end: 18.0,
      doorCenter: 16.8,
      doorWidth: 1.5,
      doorId: 'h6_door_roof_access',
      doorLabel: 'Rooftop Access Steel Door',
      plaqueText: 'ROOFTOP EXIT',
      wallMat: wallCreamMat,
    });
    // Clock Tower Entrance Door Frame & Plaque on West Penthouse Wall (X = 26.35, Z = 13.0)
    addStaticBox(rf, 0.14, 2.25, 1.35, 26.36, SCHOOL_Y.ROOF + 1.125, 13.0, darkIronMat, false);
    addStaticBox(rf, 0.06, 0.14, 0.06, 26.26, SCHOOL_Y.ROOF + 1.05, 13.48, brassMat, false);
    addRoomPlaque(rf, 'CLOCK TOWER', 26.22, SCHOOL_Y.ROOF + 2.48, 13.0, -Math.PI * 0.5);

    // Iconic Japanese School Rooftop Props: Elevated Water Tank, Spinning HVAC Condenser Units, Wooden Lunch Benches, Utility Shed & Radio Mast!
    // 1. Elevated Cylindrical Water Storage Tank on 4-Legged Steel Frame (X = 11.0, Z = 14.0)
    for (const [tx, tz] of [[-1.1, -1.1], [1.1, -1.1], [-1.1, 1.1], [1.1, 1.1]]) {
      addStaticBox(rf, 0.14, 1.55, 0.14, 11.0 + tx, SCHOOL_Y.ROOF + 0.775, 14.0 + tz, darkIronMat, false);
    }
    addStaticBox(rf, 2.5, 0.12, 2.5, 11.0, SCHOOL_Y.ROOF + 1.55, 14.0, darkIronMat, false);
    const tankCyl = new THREE.Mesh(new THREE.CylinderGeometry(1.18, 1.18, 2.25, 18), steelLightMat);
    tankCyl.position.set(11.0, SCHOOL_Y.ROOF + 2.72, 14.0);
    const tankCap = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.22, 0.25, 18), steelLightMat);
    tankCap.position.set(11.0, SCHOOL_Y.ROOF + 3.96, 14.0);
    rf.add(tankCyl, tankCap);
    this.staticColliders.push({ minX: 9.6, maxX: 12.4, minY: SCHOOL_Y.ROOF, maxY: SCHOOL_Y.ROOF + 4.1, minZ: 12.6, maxZ: 15.4 });

    // 2. 3 Industrial HVAC AC Outdoor Condenser Units with Spinning Fans (X = 18.8, 21.0, 23.2, Z = 15.6)
    for (const acX of [18.8, 21.0, 23.2]) {
      addStaticBox(rf, 1.35, 1.15, 0.85, acX, SCHOOL_Y.ROOF + 0.575, 15.6, steelLightMat, true);
      const grille = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.04, 14), darkIronMat);
      grille.rotation.x = Math.PI * 0.5;
      grille.position.set(acX - 0.18, SCHOOL_Y.ROOF + 0.62, 15.16);
      rf.add(grille);
      const fanPivot = new THREE.Group();
      fanPivot.position.set(acX - 0.18, SCHOOL_Y.ROOF + 0.62, 15.13);
      for (let b = 0; b < 4; b++) {
        const blade = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.09, 0.015), chromeMat);
        blade.rotation.z = (b * Math.PI) / 4;
        fanPivot.add(blade);
      }
      fanPivot.userData.__noStaticBatch = true;
      rf.add(fanPivot);
      this.roofFans.push(fanPivot);
    }

    // 3. 4 Sunlit Wooden Rooftop Lunch Benches facing South vista over the Sports Ground & Town!
    for (const bx of [13.5, 22.0, 38.5, 47.0]) {
      addStaticBox(rf, 2.2, 0.07, 0.48, bx, SCHOOL_Y.ROOF + 0.45, 3.6, woodOakMat, true);
      addStaticBox(rf, 2.2, 0.36, 0.06, bx, SCHOOL_Y.ROOF + 0.72, 3.84, woodOakMat, false);
      addStaticBox(rf, 0.08, 0.45, 0.44, bx - 0.92, SCHOOL_Y.ROOF + 0.225, 3.6, darkIronMat, false);
      addStaticBox(rf, 0.08, 0.45, 0.44, bx + 0.92, SCHOOL_Y.ROOF + 0.225, 3.6, darkIronMat, false);
    }

    // 4. Rooftop Utility Storage Shed (East side) + Radio Antenna Mast + Planter Boxes
    addStaticBox(rf, 3.6, 2.35, 3.0, 51.5, SCHOOL_Y.ROOF + 1.175, 14.5, wallCreamMat, true);
    addStaticBox(rf, 3.9, 0.18, 3.3, 51.5, SCHOOL_Y.ROOF + 2.42, 14.5, darkIronMat, false);
    addStaticBox(rf, 0.08, 4.6, 0.08, 53.0, SCHOOL_Y.ROOF + 4.7, 15.4, chromeMat, false);
    addStaticBox(rf, 1.4, 0.05, 0.05, 53.0, SCHOOL_Y.ROOF + 6.4, 15.4, chromeMat, false);
    addPottedPlant(rf, 35.4, SCHOOL_Y.ROOF, 14.5, 1.1);
    addPottedPlant(rf, 43.0, SCHOOL_Y.ROOF, 14.5, 1.0);

    registerRoom('schoolRooftop', 'School Rooftop Terrace', 'ROOF', 0.4, 59.6, 0.4, 17.6, 'concrete', 36.0, 9.0);
    this.navFloorRects.push(
      { id: 'nav_roof_west', floor: 'ROOF', minX: 0.4, maxX: 26.3, minZ: 0.4, maxZ: 17.6 },
      { id: 'nav_roof_east', floor: 'ROOF', minX: 33.7, maxX: 59.6, minZ: 0.4, maxZ: 17.6 },
      { id: 'nav_roof_south', floor: 'ROOF', minX: 0.4, maxX: 59.6, minZ: 0.4, maxZ: 9.8 },
      { id: 'nav_roof_landing', floor: 'ROOF', minX: 26.7, maxX: 33.8, minZ: 15.7, maxZ: 17.8 }
    );

    // =========================================================================
    // 6. CLOCK TOWER CHAMBER (X: 25..35, Z: 10..18, Y = 14.25) — PART #8 + BELL ROPE
    // =========================================================================
    const tw = this.streamGroups.tower;
    addStaticBox(tw, 10.0, 0.2, 8.0, 30.0, SCHOOL_Y.TOWER - 0.1, 14.0, floorWoodMat, false);
    addStaticBox(tw, 10.0, 0.2, 8.0, 30.0, SCHOOL_Y.TOWER + 3.6, 14.0, woodDarkMat, false);
    addStaticBox(tw, 10.0, 3.6, 0.24, 30.0, SCHOOL_Y.TOWER + 1.8, 10.0, wallCreamMat, true, true);
    addStaticBox(tw, 10.0, 3.6, 0.24, 30.0, SCHOOL_Y.TOWER + 1.8, 18.0, wallCreamMat, true, true);
    addStaticBox(tw, 0.24, 3.6, 8.0, 25.0, SCHOOL_Y.TOWER + 1.8, 14.0, wallCreamMat, true, true);
    addStaticBox(tw, 0.24, 3.6, 8.0, 35.0, SCHOOL_Y.TOWER + 1.8, 14.0, wallCreamMat, true, true);
    addWallClock(tw, 30.0, SCHOOL_Y.TOWER + 2.0, 10.22, 1.15, 0);

    for (let g = 0; g < 3; g++) {
      const gear = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.68, 0.14, 16), brassMat);
      gear.rotation.x = Math.PI * 0.5;
      gear.rotation.z = (this.gearAnglesDeg[g] * Math.PI) / 180;
      gear.position.set(28.2 + g * 1.8, SCHOOL_Y.TOWER + 1.55, 17.55);
      tw.add(gear);
      this.gearMeshes.push(gear);
    }
    this.registerPart('part_h6_clock_tower', NAMES.parts.clockTowerPart, tw, new THREE.Vector3(30.0, SCHOOL_Y.TOWER + 1.0, 16.9), false);

    const bellMesh = new THREE.Mesh(new THREE.ConeGeometry(0.55, 0.85, 14), brassMat);
    bellMesh.position.set(30.0, SCHOOL_Y.TOWER + 2.95, 11.4);
    tw.add(bellMesh);
    const ropeMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 2.2, 8), wainscotMat);
    ropeMesh.position.set(30.0, SCHOOL_Y.TOWER + 1.5, 11.4);
    tw.add(ropeMesh);

    this.hidingSpots.push({
      id: 'h6_hide_tower_alcove',
      label: 'Hide behind Clockwork Frame',
      prompt: 'Hide behind Clockwork Frame',
      room: 'schoolClockTower',
      maskKind: 'slats',
      triggerPos: new THREE.Vector3(26.4, SCHOOL_Y.TOWER + 1.0, 16.2),
      cameraPos: new THREE.Vector3(25.6, SCHOOL_Y.TOWER + 1.1, 16.9),
      exitPos: new THREE.Vector3(26.8, SCHOOL_Y.TOWER, 16.0),
      baseYaw: Math.PI * 0.75,
    });
    registerRoom('schoolClockTower', 'Clock Tower Chamber', 'TOWER', 25.3, 34.7, 10.3, 17.7, 'wood', 30.0, 13.5);
    this.navFloorRects.push({ id: 'nav_tower', floor: 'TOWER', minX: 25.3, maxX: 34.7, minZ: 10.3, maxZ: 17.7 });

    // =========================================================================
    // 7. BASEMENT BOILER ROOM (X: 22..38, Z: 10..18, Y = -3.2) — GENERATOR
    // =========================================================================
    const bm = this.streamGroups.basement;
    addStaticBox(bm, 16.0, 0.2, 8.0, 30.0, SCHOOL_Y.BASEMENT - 0.1, 14.0, floorConcreteMat, false);
    addStaticBox(bm, 16.0, 0.2, 8.0, 30.0, SCHOOL_Y.BASEMENT + 3.2, 14.0, floorConcreteMat, false);
    addStaticBox(bm, 16.0, 3.2, 0.24, 30.0, SCHOOL_Y.BASEMENT + 1.6, 10.0, floorConcreteMat, true, true);
    addStaticBox(bm, 16.0, 3.2, 0.24, 30.0, SCHOOL_Y.BASEMENT + 1.6, 18.0, floorConcreteMat, true, true);
    addStaticBox(bm, 0.24, 3.2, 8.0, 22.0, SCHOOL_Y.BASEMENT + 1.6, 14.0, floorConcreteMat, true, true);
    addStaticBox(bm, 0.24, 3.2, 8.0, 38.0, SCHOOL_Y.BASEMENT + 1.6, 14.0, floorConcreteMat, true, true);
    addCeilingLightStrip(bm, 30.0, SCHOOL_Y.BASEMENT + 3.08, 13.5, 2.4);

    // Backup Diesel Generator (needs fuel_can + school_fuse)
    addStaticBox(bm, 2.6, 1.35, 1.3, 34.0, SCHOOL_Y.BASEMENT + 0.68, 16.2, metalMat, true);
    this.generatorRotor = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.45, 12), brassMat);
    this.generatorRotor.rotation.z = Math.PI * 0.5;
    this.generatorRotor.position.set(35.5, SCHOOL_Y.BASEMENT + 0.72, 16.2);
    bm.add(this.generatorRotor);
    const genLed = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 0.08), this.generatorIndicatorMat);
    genLed.position.set(34.0, SCHOOL_Y.BASEMENT + 1.25, 15.5);
    bm.add(genLed);

    const boiler = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 2.2, 14), darkIronMat);
    boiler.position.set(24.6, SCHOOL_Y.BASEMENT + 1.1, 16.2);
    bm.add(boiler);
    this.staticColliders.push({
      minX: 23.6,
      maxX: 25.6,
      minY: SCHOOL_Y.BASEMENT,
      maxY: SCHOOL_Y.BASEMENT + 2.3,
      minZ: 15.2,
      maxZ: 17.2,
    });
    this.hidingSpots.push({
      id: 'h6_hide_basement_boiler',
      label: 'Hide behind Boiler Tank',
      prompt: 'Hide behind Boiler Tank',
      room: 'schoolBasement',
      maskKind: 'slats',
      triggerPos: new THREE.Vector3(24.6, SCHOOL_Y.BASEMENT + 1.0, 14.5),
      cameraPos: new THREE.Vector3(23.1, SCHOOL_Y.BASEMENT + 1.05, 16.4),
      exitPos: new THREE.Vector3(24.8, SCHOOL_Y.BASEMENT, 14.3),
      baseYaw: Math.PI * 0.5,
    });
    registerRoom('schoolBasement', 'Basement Boiler Room', 'BASEMENT', 22.3, 37.7, 10.3, 17.7, 'concrete', 30.0, 13.0);
    this.navFloorRects.push({ id: 'nav_basement', floor: 'BASEMENT', minX: 22.3, maxX: 37.7, minZ: 10.3, maxZ: 17.7 });

    // =========================================================================
    // 8. REAR GYMNASIUM ANNEX (Behind closed 1F North Door — Assembly Stage + Part #7)
    // =========================================================================
    const gy = this.streamGroups.gym;
    // Covered glazed walkway connecting 1F North Door (X=38.6, Z=18) cleanly to Gym Hall
    addStaticBox(gy, 4.4, 0.2, 4.4, 38.6, SCHOOL_Y.F1 - 0.1, 20.0, floorTileMat, false);
    addStaticBox(gy, 4.4, 0.16, 4.4, 38.6, SCHOOL_Y.F1 + 3.1, 20.0, ceilingPlainMat, false);
    addStaticBox(gy, 0.22, 3.1, 4.2, 36.4, SCHOOL_Y.F1 + 1.55, 20.0, wallWainscotMat, true, true);
    addStaticBox(gy, 0.22, 3.1, 4.2, 40.8, SCHOOL_Y.F1 + 1.55, 20.0, wallWainscotMat, true, true);

    // Main Gym Hall (22 m × 16 m: X: 20..42, Z: 22..38) with hardwood court, hoops & velvet stage curtains!
    addStaticBox(gy, 22.0, 0.2, 16.0, 31.0, SCHOOL_Y.F1 - 0.1, 30.0, floorGymMat, false);
    addStaticBox(gy, 22.0, 0.2, 16.0, 31.0, SCHOOL_Y.F1 + 6.4, 30.0, ceilingPlainMat, false);
    addWallWithDoor({
      parent: gy,
      floor: '1F',
      floorY: SCHOOL_Y.F1,
      axis: 'x',
      fixedCoord: 22.0,
      start: 20.0,
      end: 42.0,
      doorCenter: 38.6,
      doorWidth: 1.8,
      doorId: 'h6_door_gym_entry',
      doorLabel: 'Gymnasium Entrance Doors',
      wallMat: wallWainscotMat,
    });
    addStaticBox(gy, 22.0, 6.4, 0.24, 31.0, SCHOOL_Y.F1 + 3.2, 38.0, wallWainscotMat, true, true);
    addStaticBox(gy, 0.24, 6.4, 16.0, 42.0, SCHOOL_Y.F1 + 3.2, 30.0, wallWainscotMat, true, true);
    addStaticBox(gy, 0.24, 2.9, 16.0, 20.0, SCHOOL_Y.F1 + 4.95, 30.0, wallCreamMat, false);
    // Clerestory gym windows & ceiling light banks + basketball backboards
    addWindowBand(gy, 41.82, SCHOOL_Y.F1 + 2.6, 26.5, 4.8, -Math.PI * 0.5, 1.8, false);
    addWindowBand(gy, 41.82, SCHOOL_Y.F1 + 2.6, 33.5, 4.8, -Math.PI * 0.5, 1.8, false);
    addCeilingLightStrip(gy, 26.0, SCHOOL_Y.F1 + 6.25, 29.0, 3.6);
    addCeilingLightStrip(gy, 36.0, SCHOOL_Y.F1 + 6.25, 29.0, 3.6);
    // Basketball hoop on East Wall
    addStaticBox(gy, 0.08, 1.05, 1.65, 41.5, SCHOOL_Y.F1 + 3.35, 30.0, whiteMat, false);
    const hoopRing = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.025, 8, 16), orangeStoolMat);
    hoopRing.rotation.x = Math.PI * 0.5;
    hoopRing.position.set(41.15, SCHOOL_Y.F1 + 3.0, 30.0);
    gy.add(hoopRing);

    // Raised Assembly Stage with Rich Red Velvet Stage Curtains & Key #4 (Gym Key)!
    addStaticBox(gy, 14.0, 0.65, 3.4, 30.0, SCHOOL_Y.F1 + 0.325, 36.1, woodOakMat, false);
    addStaticBox(gy, 14.2, 0.55, 0.25, 30.0, SCHOOL_Y.F1 + 5.2, 34.45, velvetRedMat, false);
    addStaticBox(gy, 1.6, 4.6, 0.25, 23.6, SCHOOL_Y.F1 + 2.95, 34.45, velvetRedMat, false);
    addStaticBox(gy, 1.6, 4.6, 0.25, 36.4, SCHOOL_Y.F1 + 2.95, 34.45, velvetRedMat, false);
    this.registerKey(
      'gym_key',
      NAMES.keys.gym_key,
      NAMES.toasts.schoolGymKeyFound,
      gy,
      new THREE.Vector3(36.2, SCHOOL_Y.F1 + 1.15, 36.0),
      '#facc15'
    );

    // Gym Equipment Room (West alcove: X: 14..20, Z: 24..34, locked by gym_key) holding Part #7!
    addStaticBox(gy, 6.0, 0.2, 10.0, 17.0, SCHOOL_Y.F1 - 0.1, 29.0, floorConcreteMat, false);
    addStaticBox(gy, 6.0, 0.2, 10.0, 17.0, SCHOOL_Y.F1 + 3.4, 29.0, ceilingPlainMat, false);
    addStaticBox(gy, 6.0, 3.4, 0.22, 17.0, SCHOOL_Y.F1 + 1.7, 24.0, wallCreamMat, true, true);
    addStaticBox(gy, 6.0, 3.4, 0.22, 17.0, SCHOOL_Y.F1 + 1.7, 34.0, wallCreamMat, true, true);
    addStaticBox(gy, 0.22, 3.4, 10.0, 14.0, SCHOOL_Y.F1 + 1.7, 29.0, wallCreamMat, true, true);
    addWallWithDoor({
      parent: gy,
      floor: '1F',
      floorY: SCHOOL_Y.F1,
      axis: 'z',
      fixedCoord: 20.0,
      start: 22.0,
      end: 38.0,
      doorCenter: 29.0,
      doorWidth: 1.5,
      doorId: 'h6_door_gym_equip',
      doorLabel: 'Gym Equipment Room Door',
      lockedByKey: 'gym_key',
      wallMat: wallWainscotMat,
    });
    this.registerPart('part_h6_gym', NAMES.parts.gymEquipPart, gy, new THREE.Vector3(16.6, SCHOOL_Y.F1 + 0.88, 29.0), true);

    this.hidingSpots.push(
      {
        id: 'h6_hide_gym_mat',
        label: 'Hide behind Gym Tumbling Mats',
        prompt: 'Hide behind Gym Tumbling Mats',
        room: 'schoolGym',
        maskKind: 'blanket',
        triggerPos: new THREE.Vector3(23.5, SCHOOL_Y.F1 + 0.9, 25.2),
        cameraPos: new THREE.Vector3(21.4, SCHOOL_Y.F1 + 0.85, 24.2),
        exitPos: new THREE.Vector3(23.8, SCHOOL_Y.F1, 25.4),
        baseYaw: Math.PI * 0.25,
      },
      {
        id: 'h6_hide_gym_stage',
        label: 'Hide behind Assembly Stage Curtain',
        prompt: 'Hide behind Assembly Stage Curtain',
        room: 'schoolGym',
        maskKind: 'curtain',
        triggerPos: new THREE.Vector3(23.2, SCHOOL_Y.F1 + 1.1, 35.8),
        cameraPos: new THREE.Vector3(21.5, SCHOOL_Y.F1 + 1.25, 36.8),
        exitPos: new THREE.Vector3(23.6, SCHOOL_Y.F1, 35.4),
        baseYaw: Math.PI * 0.5,
      }
    );

    registerRoom('schoolGym', 'Gymnasium & Assembly Hall', '1F', 20.2, 41.8, 22.2, 37.8, 'wood', 31.0, 29.0);
    registerRoom('schoolGymEquip', 'Gym Equipment Room', '1F', 14.3, 19.8, 24.3, 33.7, 'concrete', 17.0, 29.0);
    this.navFloorRects.push(
      { id: 'nav_gym_walkway', floor: '1F', minX: 36.6, maxX: 40.6, minZ: 17.8, maxZ: 22.2 },
      { id: 'nav_gym_hall', floor: '1F', minX: 20.2, maxX: 41.8, minZ: 22.2, maxZ: 37.8 },
      { id: 'nav_gym_equip', floor: '1F', minX: 14.3, maxX: 20.2, minZ: 24.3, maxZ: 33.7 }
    );

    // =========================================================================
    // 9. LORE NOTES, PROP MANAGER, NAV GRID & STATIC SCENE BATCHING
    // =========================================================================
    this.root.add(this.loreNotes.root);
    for (const hs of this.hidingSpots) {
      this.propManager.registerHidingSpot(hs);
    }

    const extraFloorLinks: FloorNavLink[] = [
      { fromFloor: '2F', toFloor: '3F', from: { x: 25.0, z: 12.5 }, to: { x: 30.0, z: 7.5 }, width: 3.2, cost: 4.0 },
      { fromFloor: '3F', toFloor: 'TOWER', from: { x: 25.0, z: 12.5 }, to: { x: 30.0, z: 13.5 }, width: 1.6, cost: 5.0 },
      { fromFloor: '3F', toFloor: 'ROOF', from: { x: 40.5, z: 14.5 }, to: { x: 36.0, z: 9.0 }, width: 1.6, cost: 4.5 },
    ];

    this.navGrid = new BuildingNavGrid({
      cellSize: 0.45,
      capsuleRadius: 0.28,
      bounds: { minX: -1.0, maxX: 61.0, minZ: -1.0, maxZ: 39.0 },
      floorRects: this.navFloorRects,
      staticColliders: this.staticColliders,
      stairLink: { bottom: { x: 30.0, z: 8.5 }, top: { x: 25.0, z: 12.5 }, width: 3.2 },
      y1F: SCHOOL_Y.F1,
      y2F: SCHOOL_Y.F2,
      basementLink: { bottom: { x: 30.0, z: 13.0 }, top: { x: 24.4, z: 13.2 }, width: 1.6 },
      yBasement: SCHOOL_Y.BASEMENT,
      extraFloors: [
        { floor: '3F', y: SCHOOL_Y.F3 },
        { floor: 'ROOF', y: SCHOOL_Y.ROOF },
        { floor: 'TOWER', y: SCHOOL_Y.TOWER },
      ],
      extraFloorLinks,
    });

    this.cachedSightBlockers = [...this.wallColliders];

    const excludeSet = new Set<THREE.Object3D>([
      this.mascotHeadGroup,
      this.generatorRotor,
      this.outsidePanorama.group,
      ...this.gearMeshes,
      ...this.doors.map((d) => d.pivot),
      ...this.lockers.map((l) => l.doorPivot),
      ...this.chambers.map((c) => c.pivotA),
      ...this.chambers.filter((c) => c.pivotB).map((c) => c.pivotB!),
      ...this.labFlames,
      ...this.roofFans,
      ...Array.from(this.parts.values()).map((p) => p.mesh),
      ...Array.from(this.keys.values()).map((k) => k.mesh),
      ...this.furnitureContainers,
    ]);
    for (const g of Object.values(this.streamGroups)) {
      batchStaticSubtree(g, { excludeRoots: excludeSet });
      applyAnimeCelShadingToSubtree(g, undefined, { addOutlines: false });
    }

    this.refreshLighting();
    this.updateFloorStreaming(this.spawnPos.y, this.spawnPos.z);
  }

  private registerPart(
    partId: string,
    label: string,
    parent: THREE.Group,
    pos: THREE.Vector3,
    revealed: boolean
  ): void {
    const g = new THREE.Group();
    g.position.copy(pos);
    const core = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.18, 0),
      new THREE.MeshStandardMaterial({
        color: '#38bdf8',
        emissive: '#0ea5e9',
        emissiveIntensity: 0.9,
        roughness: 0.25,
      })
    );
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.24, 0.03, 8, 18),
      new THREE.MeshStandardMaterial({
        color: '#facc15',
        emissive: '#eab308',
        emissiveIntensity: 0.65,
        roughness: 0.3,
      })
    );
    ring.rotation.x = Math.PI * 0.5;
    g.add(core, ring);
    g.visible = revealed;
    parent.add(g);
    this.parts.set(partId, { partId, label, mesh: g, pos: pos.clone(), collected: false, revealed });
  }

  private registerKey(
    keyId: string,
    label: string,
    toastText: string,
    parent: THREE.Group,
    pos: THREE.Vector3,
    colorHex: string
  ): void {
    const g = new THREE.Group();
    g.position.copy(pos);
    const mat = new THREE.MeshStandardMaterial({
      color: colorHex,
      emissive: colorHex,
      emissiveIntensity: 0.45,
      roughness: 0.35,
      metalness: 0.55,
    });
    if (keyId === 'fuel_can') {
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.42, 0.18), mat);
      const spout = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 0.14, 8), mat);
      spout.position.set(0.08, 0.24, 0);
      spout.rotation.z = -0.35;
      g.add(body, spout);
    } else if (keyId === 'school_fuse') {
      const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.24, 10), mat);
      cyl.rotation.z = Math.PI * 0.5;
      g.add(cyl);
    } else {
      const bow = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.02, 6, 12), mat);
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.03, 0.02), mat);
      blade.position.x = 0.14;
      g.add(bow, blade);
    }
    parent.add(g);
    this.keys.set(keyId, { keyId, label, toastText, mesh: g, pos: pos.clone(), collected: false });
  }

  public getColliders(): ColliderBox[] {
    const out = [...this.staticColliders];
    for (const d of this.doors) {
      if (!d.open) out.push(d.collider);
    }
    return out;
  }

  public consumeCollidersDirty(): boolean {
    const d = this.collidersDirty;
    this.collidersDirty = false;
    return d;
  }

  public getSightBlockers(): ColliderBox[] {
    return this.cachedSightBlockers;
  }

  public getRoomAuditDefs(): RoomAuditDef[] {
    return this.roomAuditDefs;
  }

  public getActivePointLightCount(): number {
    let n = 0;
    for (const pl of this.pooledPointLights) {
      if (pl.visible && pl.intensity > 0.01) n++;
    }
    return n;
  }

  public setCollectedLoreNotes(ids: Iterable<string>): void {
    this.loreNotes.setCollectedIds(new Set(ids));
  }

  public setRedAlert(_v: number): void {
    // Reserved for Dev security test rig visual hook
  }

  public openDoorNear(pos: { x: number; y: number; z: number }, radius: number): boolean {
    let opened = false;
    for (let i = 0; i < this.doors.length; i++) {
      const d = this.doors[i];
      if (d.open || d.sealed || d.lockedByKey) continue;
      if (Math.abs(d.center.y - (pos.y + 1.1)) > 2.2) continue;
      const dist = Math.hypot(d.center.x - pos.x, d.center.z - pos.z);
      if (dist <= radius) {
        d.open = true;
        d.targetAngle = Math.PI * 0.48;
        this.collidersDirty = true;
        opened = true;
      }
    }
    return opened;
  }

  public getFloorHeightAt(x: number, z: number, currentY: number): number {
    // Silky-smooth continuous walkable Grand Central Staircase ramp (1F <-> 2F <-> 3F <-> ROOFTOP)!
    // Strict < 1.35 m proximity guard prevents EVER snapping or dropping a floor at top/bottom landings!
    if (
      x >= STAIR_MIN_X - 0.15 &&
      x <= STAIR_MAX_X + 0.15 &&
      z >= STAIR_START_Z - 0.25 &&
      z <= STAIR_END_Z + 0.25 &&
      currentY >= SCHOOL_Y.F1 - 0.5 &&
      currentY <= SCHOOL_Y.ROOF + 0.5
    ) {
      const t = THREE.MathUtils.clamp((z - STAIR_START_Z) / (STAIR_END_Z - STAIR_START_Z), 0, 1);
      const y12 = THREE.MathUtils.lerp(SCHOOL_Y.F1, SCHOOL_Y.F2, t);
      const y23 = THREE.MathUtils.lerp(SCHOOL_Y.F2, SCHOOL_Y.F3, t);
      const y3R = THREE.MathUtils.lerp(SCHOOL_Y.F3, SCHOOL_Y.ROOF, t);
      let bestRampY = y12;
      let bestDiff = Math.abs(currentY - y12);
      for (const cand of [y23, y3R]) {
        const diff = Math.abs(currentY - cand);
        if (diff < bestDiff) {
          bestDiff = diff;
          bestRampY = cand;
        }
      }
      if (bestDiff < 1.35) {
        return bestRampY;
      }
    }

    const floors = [
      SCHOOL_Y.BASEMENT,
      SCHOOL_Y.F1,
      SCHOOL_Y.F2,
      SCHOOL_Y.F3,
      SCHOOL_Y.ROOF,
      SCHOOL_Y.TOWER,
    ];
    let bestY: number = SCHOOL_Y.F1;
    let bestD = Infinity;
    for (const fy of floors) {
      const d = Math.abs(currentY - fy);
      if (d < bestD) {
        bestD = d;
        bestY = fy;
      }
    }
    return bestY;
  }

  public getSurfaceAt(pos: { x: number; y: number; z: number }): SurfaceTag {
    if (
      pos.x >= STAIR_MIN_X &&
      pos.x <= STAIR_MAX_X &&
      pos.z >= STAIR_START_Z &&
      pos.z <= STAIR_END_Z &&
      pos.y >= SCHOOL_Y.F1 - 0.2 &&
      pos.y <= SCHOOL_Y.ROOF + 0.2
    ) {
      return 'stairs';
    }
    const fl = this.yToFloorId(pos.y);
    for (const r of this.rooms) {
      if (r.floor === fl && pos.x >= r.minX && pos.x <= r.maxX && pos.z >= r.minZ && pos.z <= r.maxZ) {
        return r.surface;
      }
    }
    return 'tile';
  }

  public getRoomNameAt(pos: { x: number; y: number; z: number }): string {
    const fl = this.yToFloorId(pos.y);
    for (const r of this.rooms) {
      if (r.floor === fl && pos.x >= r.minX && pos.x <= r.maxX && pos.z >= r.minZ && pos.z <= r.maxZ) {
        return r.name;
      }
    }
    return NAMES.houses.house6;
  }

  public isPlayerInGym(pos: { x: number; y: number; z: number }): boolean {
    return pos.y > -1.0 && pos.y < 2.5 && pos.x >= 19.5 && pos.x <= 42.5 && pos.z >= 21.5 && pos.z <= 38.5;
  }

  public yToFloorId(y: number): NavFloorId {
    if (y < -1.2) return 'BASEMENT';
    if (y < 2.2) return '1F';
    if (y < 5.6) return '2F';
    if (y < 9.1) return '3F';
    if (y < 12.6) return 'ROOF';
    return 'TOWER';
  }

  public getFloorLabel(y: number, z: number): string {
    const fl = this.yToFloorId(y);
    if (fl === '1F' && z >= 21) return 'GYM';
    return fl;
  }

  public updateFloorStreaming(playerY: number, playerZ: number): void {
    const fl = this.yToFloorId(playerY);
    const inGym = fl === '1F' && playerZ >= 18.0;
    const bucket = `${fl}_${inGym ? 'g' : 'm'}`;
    if (bucket === this.lastStreamBucket) return;
    this.lastStreamBucket = bucket;

    this.streamGroups.basement.visible = fl === 'BASEMENT' || fl === '1F';
    this.streamGroups.f1.visible = fl === 'BASEMENT' || fl === '1F' || fl === '2F';
    this.streamGroups.gym.visible = fl === '1F' || fl === '2F' || fl === 'ROOF';
    // Keep 2F & 3F smoothly pre-visible while climbing the walkable Grand Staircases!
    this.streamGroups.f2.visible = fl === '1F' || fl === '2F' || fl === '3F';
    this.streamGroups.f3.visible = fl === '1F' || fl === '2F' || fl === '3F' || fl === 'ROOF' || fl === 'TOWER';
    this.streamGroups.roof.visible = fl === '3F' || fl === 'ROOF' || fl === 'TOWER';
    this.streamGroups.tower.visible = fl === '3F' || fl === 'ROOF' || fl === 'TOWER';
  }

  public applyQualityTier(tier: QualityTier): void {
    this.quality = tier;
    const maxLights = GAME_CONFIG.qualityTiers[tier].maxPointLights;
    for (let i = 0; i < this.pooledPointLights.length; i++) {
      this.pooledPointLights[i].visible = i < maxLights;
    }
  }

  public setTimeOfDay(phase: TimeOfDayPhase): void {
    this.timeOfDay = phase;
    this.cutsceneGhostMoodActive = false;
    this.refreshLighting();
  }

  public triggerCutsceneFlicker(durationSec = 2.4): void {
    this.cutsceneFlickerTimer = Math.max(this.cutsceneFlickerTimer, durationSec);
  }

  public applyCutsceneMood(opts: {
    phase: TimeOfDayPhase;
    sunColor?: string;
    sunIntensity?: number;
    ambientIntensity?: number;
    fogColor?: string;
  } | null): void {
    if (!opts) {
      this.cutsceneGhostMoodActive = false;
      this.cutsceneFlickerTimer = 0;
      this.refreshLighting();
      return;
    }
    this.cutsceneGhostMoodActive = true;
    this.timeOfDay = opts.phase;
    if (opts.fogColor) {
      if (this.scene.background instanceof THREE.Color) this.scene.background.set(opts.fogColor);
      if (this.scene.fog instanceof THREE.Fog) this.scene.fog.color.set(opts.fogColor);
    }
    if (opts.sunColor) this.sunLight.color.set(opts.sunColor);
    if (typeof opts.sunIntensity === 'number') this.sunLight.intensity = opts.sunIntensity;
    if (typeof opts.ambientIntensity === 'number') this.ambientLight.intensity = opts.ambientIntensity;
    const isNight = opts.phase === 'night';
    const isDusk = opts.phase === 'dusk';
    this.hemiLight.color.set(isNight ? '#2a3f66' : isDusk ? '#d9936d' : '#cde2f8');
    this.hemiLight.groundColor.set(isNight ? '#1a1d24' : isDusk ? '#594235' : '#8a7358');
    this.hemiLight.intensity = isNight ? 0.15 : isDusk ? 0.3 : 0.44;
    this.windowBackdropMat.color.set(isNight ? '#1f2f52' : isDusk ? '#e69e6d' : '#f4f1ea');
    this.outsidePanorama.setMood(opts.phase);
    for (const beam of this.windowSunbeams) {
      beam.visible = !isNight;
    }
  }

  public updatePrincipalSealGlow(deliveredPartsCount: number): void {
    this.deliveredHubPartsCount = Math.max(0, Math.min(8, deliveredPartsCount));
    this.principalSealMat.emissiveIntensity = 0.28 + (this.deliveredHubPartsCount / 8) * 2.4;
  }

  private refreshLighting(): void {
    const isDay = this.timeOfDay === 'day';
    const isDusk = this.timeOfDay === 'dusk';
    const skyCol = isDay ? '#c2daf0' : isDusk ? '#cf885e' : '#0f1829';
    if (this.scene.background instanceof THREE.Color) this.scene.background.set(skyCol);
    if (this.scene.fog instanceof THREE.Fog) this.scene.fog.color.set(skyCol);
    this.outsidePanorama.setMood(this.timeOfDay);
    this.sunLight.color.set(isDay ? '#fff0d4' : isDusk ? '#ff9f60' : '#6e94d4');
    this.sunLight.intensity = isDay ? 1.42 : isDusk ? 0.92 : 0.24;
    this.hemiLight.color.set(isDay ? '#cde2f8' : isDusk ? '#d9936d' : '#2a3f66');
    this.hemiLight.groundColor.set(isDay ? '#8a7358' : isDusk ? '#594235' : '#1a1d24');
    this.hemiLight.intensity = isDay ? 0.44 : isDusk ? 0.3 : 0.15;
    this.ambientLight.intensity = this.generatorOn
      ? isDay
        ? 0.54
        : isDusk
          ? 0.38
          : 0.26
      : isDay
        ? 0.38
        : isDusk
          ? 0.22
          : 0.11;
    this.windowBackdropMat.color.set(isDay ? '#f4f1ea' : isDusk ? '#e69e6d' : '#1f2f52');
    for (const beam of this.windowSunbeams) {
      beam.visible = isDay || isDusk;
    }
    for (const m of this.corridorBulbMats) {
      m.emissiveIntensity = this.generatorOn ? 0.95 : isDay ? 0.36 : 0.14;
    }
    this.generatorIndicatorMat.color.set(this.generatorOn ? '#22c55e' : '#ef4444');
    this.generatorIndicatorMat.emissive.set(this.generatorOn ? '#22c55e' : '#ef4444');
  }

  public isGeneratorOn(): boolean {
    return this.generatorOn;
  }

  public setGeneratorOn(on: boolean, silent = false): void {
    this.generatorOn = on;
    this.refreshLighting();
    if (!silent && on) {
      this.callbacks.onPlaySfx('generator_start');
      gameEventBus.emit('noise', {
        position: { x: 34.0, y: SCHOOL_Y.BASEMENT + 0.8, z: 16.2 },
        radius: GAME_CONFIG.school.generatorNoiseRadius,
        source: 'school_generator_start',
        indoor: true,
      });
      this.callbacks.onToast(NAMES.toasts.schoolGeneratorStarted);
    }
    this.callbacks.onStateChanged();
  }

  public isAssemblyActive(): boolean {
    return this.assemblyActive;
  }

  public forceBell(manual = false): boolean {
    if (manual && this.manualBellCooldownSec > 0) {
      this.callbacks.onToast(NAMES.toasts.schoolManualBellCooldown);
      return false;
    }
    this.bellTimerSec = GAME_CONFIG.school.bellPeriodSec;
    this.bellWarningFired = false;
    this.assemblyActive = true;
    this.assemblyRemainingSec = GAME_CONFIG.school.assemblyDurationSec;
    if (manual) {
      this.manualBellCooldownSec = GAME_CONFIG.school.manualBellCooldownSec;
      gameEventBus.emit('noise', {
        position: { x: 30.0, y: SCHOOL_Y.TOWER + 1.0, z: 11.4 },
        radius: GAME_CONFIG.school.manualBellNoiseRadius,
        source: 'school_bell_tower_manual',
        indoor: true,
      });
      this.callbacks.onToast(NAMES.toasts.schoolManualBellPulled);
    } else {
      this.callbacks.onToast(NAMES.toasts.schoolBellRinging);
    }
    this.callbacks.onPlaySfx('school_bell');
    this.callbacks.onSchoolBellTriggered(manual);
    this.callbacks.onStateChanged();
    return true;
  }

  public triggerPaBroadcast(zone: SchoolPaZone, sound: SchoolPaSound): boolean {
    if (!this.generatorOn) {
      this.callbacks.onToast(NAMES.toasts.schoolPaNoPower);
      return false;
    }
    const target = SCHOOL_PA_ZONE_POSITIONS[zone];
    this.activePaZone = zone;
    this.activePaSound = sound;
    this.activePaRemainingSec = GAME_CONFIG.school.paAttractorDurationSec;
    this.callbacks.onPlaySfx(sound === 'song' ? 'pa_song' : sound === 'name_call' ? 'pa_name_call' : 'pa_chime');
    gameEventBus.emit('noise', {
      position: { x: target.x, y: target.y, z: target.z },
      radius: GAME_CONFIG.school.paAttractorRadius,
      source: `school_pa_${sound}_${zone}`,
      indoor: true,
    });
    this.callbacks.onToast(`${NAMES.toasts.schoolPaBroadcast} (${target.label})`);
    this.callbacks.onPaBroadcast(zone, sound, target);
    this.callbacks.onStateChanged();
    return true;
  }

  private setChamberOpen(chamberId: string, open: boolean, instant = false): void {
    const ch = this.chambers.find((c) => c.id === chamberId);
    if (!ch) return;
    ch.open = open;
    if (instant) {
      ch.progress = open ? 1 : 0;
      const openAngle = ch.openAngle ?? 0;
      if (ch.kind === 'swing_double') {
        ch.pivotA.rotation.y = -openAngle * ch.progress;
        if (ch.pivotB) ch.pivotB.rotation.y = openAngle * ch.progress;
      } else if (ch.kind === 'swing_single') {
        ch.pivotA.rotation.y = openAngle * ch.progress;
      } else if (ch.kind === 'slide_drawer') {
        ch.pivotA.position.z = (ch.closedZ ?? 0) + (ch.slideDist ?? 0.32) * ch.progress;
      }
    }
  }

  public solveStaffSafe(): void {
    if (this.staffSafeUnlocked) return;
    this.staffSafeUnlocked = true;
    this.setChamberOpen('h6_chamber_staff_safe', true);
    this.revealPart('part_h6_staff_safe');
    this.callbacks.onPlaySfx('safe_unlock');
    this.callbacks.onToast(NAMES.toasts.schoolStaffSafeUnlocked);
    this.callbacks.onStateChanged();
  }

  public solveLibraryBooks(): void {
    if (this.libraryBooksSolved) return;
    this.libraryBooksSolved = true;
    this.revealPart('part_h6_library');
    this.callbacks.onPlaySfx('book_slide');
    this.callbacks.onToast(NAMES.toasts.schoolLibrarySolved);
    this.callbacks.onStateChanged();
  }

  public solveMusicMelody(): void {
    if (this.musicMelodySolved) return;
    this.musicMelodySolved = true;
    this.revealPart('part_h6_music');
    this.callbacks.onPlaySfx('safe_unlock');
    this.callbacks.onToast(NAMES.toasts.schoolMusicSolved);
    this.callbacks.onStateChanged();
  }

  public solveScienceChemistry(): void {
    if (this.scienceChemSolved) return;
    this.scienceChemSolved = true;
    this.revealPart('part_h6_science');
    this.callbacks.onPlaySfx('chem_vent');
    gameEventBus.emit('noise', {
      position: { x: 53.4, y: SCHOOL_Y.F3 + 1.0, z: 16.2 },
      radius: GAME_CONFIG.school.chemFumeNoise,
      source: 'school_chem_fume',
      indoor: true,
    });
    this.callbacks.onToast(NAMES.toasts.schoolScienceSolved);
    this.callbacks.onStateChanged();
  }

  public setClockGearAngles(angles: [number, number, number], solved: boolean): void {
    this.gearAnglesDeg = [...angles] as [number, number, number];
    for (let i = 0; i < 3; i++) {
      if (this.gearMeshes[i]) {
        this.gearMeshes[i].rotation.z = (this.gearAnglesDeg[i] * Math.PI) / 180;
      }
    }
    if (solved && !this.clockGearsSolved) {
      this.clockGearsSolved = true;
      this.revealPart('part_h6_clock_tower');
      this.callbacks.onPlaySfx('gear_click');
      this.callbacks.onToast(NAMES.toasts.schoolGearsSolved);
    }
    this.callbacks.onStateChanged();
  }

  public revealPart(partId: string): void {
    const p = this.parts.get(partId);
    if (!p) return;
    p.revealed = true;
    p.mesh.visible = !p.collected;
  }

  public syncCollectedParts(collectedIds: Set<string>): void {
    for (const p of this.parts.values()) {
      p.collected = collectedIds.has(p.partId);
      p.mesh.visible = p.revealed && !p.collected;
    }
  }

  public syncOwnedKeys(ownedKeys: Set<string>): void {
    for (const k of this.keys.values()) {
      k.collected = ownedKeys.has(k.keyId);
      k.mesh.visible = !k.collected;
    }
  }

  public unlockAllForDev(): void {
    for (const d of this.doors) {
      if (!d.sealed) d.lockedByKey = undefined;
    }
    this.setGeneratorOn(true, true);
    this.revealPart('part_h6_shoe_locker');
    this.revealPart('part_h6_teacher_desk');
    this.solveStaffSafe();
    this.solveLibraryBooks();
    this.solveMusicMelody();
    this.solveScienceChemistry();
    this.setClockGearAngles([...GAME_CONFIG.school.clockGearTargetsDeg], true);
  }

  public getStateSnapshot(): SchoolStateSnapshot {
    const openLockers: Record<string, boolean> = {};
    for (const l of this.lockers) {
      if (l.open) openLockers[l.id] = true;
    }
    return {
      generatorOn: this.generatorOn,
      openLockers,
      bellTimerSec: this.bellTimerSec,
      bellWarningActive: this.bellWarningFired && !this.assemblyActive,
      assemblyActive: this.assemblyActive,
      assemblyRemainingSec: this.assemblyRemainingSec,
      manualBellCooldownSec: this.manualBellCooldownSec,
      staffSafeUnlocked: this.staffSafeUnlocked,
      libraryBooksSolved: this.libraryBooksSolved,
      musicMelodySolved: this.musicMelodySolved,
      scienceChemSolved: this.scienceChemSolved,
      clockGearsSolved: this.clockGearsSolved,
      gearAnglesDeg: [...this.gearAnglesDeg] as [number, number, number],
      lockedBikes: { ...this.lockedBikes },
      finaleUnlocked: this.finaleUnlocked,
      activePaZone: this.activePaZone,
      activePaSound: this.activePaSound,
      activePaRemainingSec: this.activePaRemainingSec,
    };
  }

  public restoreSaveState(state: {
    propStates?: Record<string, boolean>;
    unlockedProps?: Record<string, boolean>;
    schoolState?: Partial<SchoolStateSnapshot>;
  }): void {
    if (state.propStates) {
      for (const d of this.doors) {
        if (state.propStates[d.id] && !d.sealed) {
          d.open = true;
          d.angle = Math.PI * 0.48;
          d.targetAngle = Math.PI * 0.48;
          d.pivot.rotation.y = d.angle;
        }
      }
      if (state.propStates['h6_shoe_locker_14']) {
        this.revealPart('part_h6_shoe_locker');
        this.setChamberOpen('h6_chamber_shoe14', true, true);
      }
      if (state.propStates['h6_class1b_teacher_desk']) {
        this.revealPart('part_h6_teacher_desk');
        this.setChamberOpen('h6_chamber_1b_desk', true, true);
      }
    }
    if (state.unlockedProps) {
      for (const d of this.doors) {
        if (state.unlockedProps[d.id]) d.lockedByKey = undefined;
      }
    }
    const ss = state.schoolState;
    if (ss) {
      this.generatorOn = Boolean(ss.generatorOn);
      if (typeof ss.bellTimerSec === 'number') this.bellTimerSec = ss.bellTimerSec;
      if (typeof ss.manualBellCooldownSec === 'number') this.manualBellCooldownSec = ss.manualBellCooldownSec;
      this.staffSafeUnlocked = Boolean(ss.staffSafeUnlocked);
      if (this.staffSafeUnlocked) {
        this.revealPart('part_h6_staff_safe');
        this.setChamberOpen('h6_chamber_staff_safe', true, true);
      }
      this.libraryBooksSolved = Boolean(ss.libraryBooksSolved);
      if (this.libraryBooksSolved) this.revealPart('part_h6_library');
      this.musicMelodySolved = Boolean(ss.musicMelodySolved);
      if (this.musicMelodySolved) this.revealPart('part_h6_music');
      this.scienceChemSolved = Boolean(ss.scienceChemSolved);
      if (this.scienceChemSolved) this.revealPart('part_h6_science');
      this.clockGearsSolved = Boolean(ss.clockGearsSolved);
      if (this.clockGearsSolved) this.revealPart('part_h6_clock_tower');
      if (ss.gearAnglesDeg) {
        this.gearAnglesDeg = [...ss.gearAnglesDeg] as [number, number, number];
        for (let i = 0; i < 3; i++) {
          if (this.gearMeshes[i]) this.gearMeshes[i].rotation.z = (this.gearAnglesDeg[i] * Math.PI) / 180;
        }
      }
      if (ss.openLockers) {
        for (const l of this.lockers) {
          if (ss.openLockers[l.id]) {
            l.open = true;
            l.angle = Math.PI * 0.52;
            l.doorPivot.rotation.y = -l.angle;
          }
        }
      }
      if (ss.lockedBikes) this.lockedBikes = { ...ss.lockedBikes };
      this.finaleUnlocked = Boolean(ss.finaleUnlocked);
    }
    this.refreshLighting();
  }

  public exportPropStates(): { propStates: Record<string, boolean>; unlockedProps: Record<string, boolean> } {
    const propStates: Record<string, boolean> = {};
    const unlockedProps: Record<string, boolean> = {};
    for (const d of this.doors) {
      if (d.open) propStates[d.id] = true;
      if (!d.lockedByKey && !d.sealed) unlockedProps[d.id] = true;
    }
    const shoePart = this.parts.get('part_h6_shoe_locker');
    if (shoePart?.revealed) propStates['h6_shoe_locker_14'] = true;
    const deskPart = this.parts.get('part_h6_teacher_desk');
    if (deskPart?.revealed) propStates['h6_class1b_teacher_desk'] = true;
    return { propStates, unlockedProps };
  }

  public update(dt: number, elapsed: number, playerPos: THREE.Vector3): void {
    this.updateFloorStreaming(playerPos.y, playerPos.z);
    this.propManager.update(dt, elapsed, playerPos, false);
    this.loreNotes.update(elapsed);

    // Keep crisp warm daylight/ceiling illumination tracking the player (plus eerie ghost flicker during C3_6!)
    const maxLights = GAME_CONFIG.qualityTiers[this.quality].maxPointLights;
    const fy = this.getFloorHeightAt(playerPos.x, playerPos.z, playerPos.y);
    let flickerMult = 1.0;
    if (this.cutsceneFlickerTimer > 0) {
      this.cutsceneFlickerTimer = Math.max(0, this.cutsceneFlickerTimer - dt);
      const strobe = Math.sin(elapsed * 52.0) * Math.cos(elapsed * 29.0);
      flickerMult = strobe > 0.05 ? 1.35 : 0.08;
      for (const m of this.corridorBulbMats) {
        m.emissiveIntensity = strobe > 0.05 ? 1.12 : 0.04;
      }
    }
    const baseIntensity =
      (this.generatorOn ? 1.35 : this.timeOfDay === 'day' ? 0.92 : this.timeOfDay === 'dusk' ? 0.55 : 0.32) *
      flickerMult;
    for (let i = 0; i < this.pooledPointLights.length; i++) {
      const pl = this.pooledPointLights[i];
      if (i >= maxLights || fy === SCHOOL_Y.ROOF) {
        pl.visible = false;
        pl.intensity = 0;
        continue;
      }
      pl.visible = true;
      const offsetX = (i - (maxLights - 1) * 0.5) * 11.0;
      pl.position.set(THREE.MathUtils.clamp(playerPos.x + offsetX, 3, 57), fy + 2.95, Math.min(35, Math.max(2.5, playerPos.z)));
      pl.color.set(this.cutsceneGhostMoodActive && this.timeOfDay === 'night' ? '#a5b4fc' : '#ffefd4');
      pl.intensity = baseIntensity;
    }

    if (this.manualBellCooldownSec > 0) {
      this.manualBellCooldownSec = Math.max(0, this.manualBellCooldownSec - dt);
    }
    if (this.assemblyActive) {
      this.assemblyRemainingSec -= dt;
      if (this.assemblyRemainingSec <= 0) {
        this.assemblyActive = false;
        this.assemblyRemainingSec = 0;
        this.callbacks.onToast(NAMES.toasts.schoolAssemblySafeResume);
        this.callbacks.onAssemblyEnded();
      }
    } else {
      this.bellTimerSec -= dt;
      if (!this.bellWarningFired && this.bellTimerSec <= GAME_CONFIG.school.bellWarningLeadSec) {
        this.bellWarningFired = true;
        this.callbacks.onPlaySfx('school_bell_warn');
        this.callbacks.onToast(NAMES.toasts.schoolBellWarning);
      }
      if (this.bellTimerSec <= 0) {
        this.forceBell(false);
      }
    }

    if (this.activePaRemainingSec > 0) {
      this.activePaRemainingSec = Math.max(0, this.activePaRemainingSec - dt);
      if (this.activePaRemainingSec <= 0) {
        this.activePaZone = null;
        this.activePaSound = null;
      }
    }

    this.outsidePanorama.update(dt, elapsed);

    for (const d of this.doors) {
      if (Math.abs(d.angle - d.targetAngle) > 0.005) {
        d.angle = THREE.MathUtils.lerp(d.angle, d.targetAngle, Math.min(1, dt * 8));
        d.pivot.rotation.y = d.angle;
      }
    }
    for (const l of this.lockers) {
      const target = l.open ? Math.PI * 0.56 : 0;
      if (Math.abs(l.angle - target) > 0.005) {
        l.angle = THREE.MathUtils.lerp(l.angle, target, Math.min(1, dt * 9));
        l.doorPivot.rotation.y = -l.angle;
      }
    }
    // Smoothly animate ALL interactive & puzzle chambers (double doors, single doors, filing & desk drawers!)
    for (const ch of this.chambers) {
      const target = ch.open ? 1 : 0;
      if (Math.abs(ch.progress - target) > 0.004) {
        ch.progress = THREE.MathUtils.lerp(ch.progress, target, Math.min(1, dt * 8.5));
        const openAngle = ch.openAngle ?? 0;
        if (ch.kind === 'swing_double') {
          ch.pivotA.rotation.y = -openAngle * ch.progress;
          if (ch.pivotB) ch.pivotB.rotation.y = openAngle * ch.progress;
        } else if (ch.kind === 'swing_single') {
          ch.pivotA.rotation.y = openAngle * ch.progress;
        } else if (ch.kind === 'slide_drawer') {
          ch.pivotA.position.z = (ch.closedZ ?? 0) + (ch.slideDist ?? 0.32) * ch.progress;
        }
      }
    }
    // Subtle realistic Bunsen burner blue flame flicker in 3F Science Lab
    for (let i = 0; i < this.labFlames.length; i++) {
      const fl = this.labFlames[i];
      const pulse = 1.0 + Math.sin(elapsed * 22 + i * 2.1) * 0.1 + Math.cos(elapsed * 37 + i) * 0.06;
      fl.scale.set(1.0 + (pulse - 1) * 0.35, pulse, 1.0 + (pulse - 1) * 0.35);
    }
    // Gentle HVAC AC exhaust fan spin on open-air Rooftop Terrace
    for (let i = 0; i < this.roofFans.length; i++) {
      this.roofFans[i].rotation.z += dt * (this.generatorOn ? 7.5 : 1.6);
    }
    for (const p of this.parts.values()) {
      if (p.mesh.visible) {
        p.mesh.rotation.y = elapsed * 2.1;
        p.mesh.position.y = p.pos.y + Math.sin(elapsed * 3.0) * 0.05;
      }
    }
    for (const k of this.keys.values()) {
      if (k.mesh.visible) {
        k.mesh.rotation.y = elapsed * 1.8;
      }
    }
    if (this.generatorOn) {
      this.generatorRotor.rotation.x += dt * 11.0;
    }

    // Staff Room Mascot Statue subtly tracks the player
    if (Math.abs(playerPos.y - SCHOOL_Y.F1) < 2.2) {
      const dx = playerPos.x - 45.4;
      const dz = playerPos.z - 16.4;
      if (Math.hypot(dx, dz) < 11.5) {
        const targetYaw = Math.atan2(dx, dz);
        this.mascotHeadGroup.rotation.y = THREE.MathUtils.lerp(this.mascotHeadGroup.rotation.y, targetYaw, Math.min(1, dt * 3.2));
      }
    }
  }

  public getInteractables(playerPos: THREE.Vector3): Interactable[] {
    const out: Interactable[] = [];
    const range = Math.max(GAME_CONFIG.interaction.indoorMaxRange, 2.2);

    // 1. Main Lobby Front Double Doors — Exit straight back outside to School Campus Steps!
    out.push({
      id: 'h6_exit_gate',
      label: `${NAMES.prompts.exitHouse} (to School Campus)`,
      range: 2.8,
      position: new THREE.Vector3(30.0, SCHOOL_Y.F1 + 1.2, 0.5),
      onInteract: () => {
        this.callbacks.onExitToTown();
        return 'Stepping outside onto the School Front Steps...';
      },
    });

    // 2. All School Doors
    for (const d of this.doors) {
      if (d.center.distanceTo(playerPos) > 6.5) continue;
      out.push({
        id: d.id,
        label: d.sealed
          ? NAMES.prompts.inspectSealedPrincipal
          : d.lockedByKey
            ? `${d.label} (Needs ${NAMES.keys[d.lockedByKey] ?? d.lockedByKey})`
            : d.open
              ? `${NAMES.prompts.closeDoor} (${d.label})`
              : `${NAMES.prompts.openDoor} (${d.label})`,
        range,
        position: d.center,
        onInteract: () => {
          if (d.sealed) {
            this.callbacks.onPlaySfx('door_locked');
            this.callbacks.onToast(`${NAMES.toasts.schoolPrincipalSealed} (${this.deliveredHubPartsCount}/8)`);
            return NAMES.toasts.schoolPrincipalSealed;
          }
          if (d.lockedByKey) {
            if (this.callbacks.hasKey(d.lockedByKey)) {
              const unlockedKey = d.lockedByKey;
              d.lockedByKey = undefined;
              d.open = true;
              d.targetAngle = Math.PI * 0.48;
              this.collidersDirty = true;
              this.callbacks.onPlaySfx('unlock_click');
              this.callbacks.onStateChanged();
              return `Unlocked ${d.label} with ${NAMES.keys[unlockedKey] ?? unlockedKey}!`;
            }
            this.callbacks.onPlaySfx('door_locked');
            return `Locked — needs ${NAMES.keys[d.lockedByKey] ?? d.lockedByKey}.`;
          }
          d.open = !d.open;
          d.targetAngle = d.open ? Math.PI * 0.48 : 0;
          this.collidersDirty = true;
          this.callbacks.onPlaySfx('door_hinge');
          gameEventBus.emit('noise', {
            position: { x: d.center.x, y: d.center.y, z: d.center.z },
            radius: GAME_CONFIG.noiseRadii.hingeDoor,
            source: `door_${d.id}`,
            indoor: true,
          });
          this.callbacks.onStateChanged();
          return d.open ? `Opened ${d.label}.` : `Closed ${d.label}.`;
        },
      });
    }

    // 3. Auxiliary Stair Portals for Basement & Clock Tower (1F <-> 2F <-> 3F <-> ROOFTOP Grand Staircase is 100% WALKABLE!)
    const stairPortals: Array<{
      id: string;
      label: string;
      pos: THREE.Vector3;
      dest: { x: number; y: number; z: number; yaw?: number };
      requiresKey?: string;
    }> = [
      { id: 'h6_st_c_1_b', label: 'Descend Under-Stairs to Basement Boiler Room', pos: new THREE.Vector3(25.4, SCHOOL_Y.F1 + 1.0, 15.0), dest: { x: 30.0, y: SCHOOL_Y.BASEMENT, z: 13.0, yaw: Math.PI } },
      { id: 'h6_st_b_1', label: 'Climb Basement Stairs UP to 1F Lobby', pos: new THREE.Vector3(30.0, SCHOOL_Y.BASEMENT + 1.0, 11.0), dest: { x: 24.4, y: SCHOOL_Y.F1, z: 13.5, yaw: 0 } },
      { id: 'h6_st_c_3_t', label: 'Enter Clock Tower Gear Room & Bell', pos: new THREE.Vector3(25.8, SCHOOL_Y.ROOF + 1.1, 13.0), dest: { x: 30.0, y: SCHOOL_Y.TOWER, z: 13.0, yaw: Math.PI }, requiresKey: 'tower_key' },
      { id: 'h6_st_t_3', label: 'Exit Clock Tower back to Rooftop Terrace', pos: new THREE.Vector3(30.0, SCHOOL_Y.TOWER + 1.0, 11.2), dest: { x: 24.6, y: SCHOOL_Y.ROOF, z: 13.0, yaw: -Math.PI * 0.5 } },
    ];
    for (const sp of stairPortals) {
      if (sp.pos.distanceTo(playerPos) > 5.5) continue;
      out.push({
        id: sp.id,
        label: sp.label,
        range: 2.6,
        position: sp.pos,
        onInteract: () => {
          if (sp.requiresKey && !this.callbacks.hasKey(sp.requiresKey)) {
            this.callbacks.onPlaySfx('door_locked');
            this.callbacks.onToast(NAMES.toasts.schoolTowerLocked);
            return NAMES.toasts.schoolTowerLocked;
          }
          this.callbacks.onPlaySfx('footstep_stairs');
          this.callbacks.onTeleportPlayer(sp.dest);
          return sp.label;
        },
      });
    }

    // 4. ALL 60 True-Hollow Openable Corridor Lockers
    for (const l of this.lockers) {
      if (l.pos.distanceTo(playerPos) > 4.2) continue;
      out.push({
        id: l.id,
        label: l.open
          ? `${NAMES.prompts.closeLocker} #${l.index}`
          : `${NAMES.prompts.openLocker} #${l.index}${l.hideable ? ' (Hideable)' : ''}`,
        range: 2.1,
        position: l.pos,
        onInteract: () => {
          l.open = !l.open;
          this.callbacks.onPlaySfx('locker_clang');
          gameEventBus.emit('noise', {
            position: { x: l.pos.x, y: l.pos.y, z: l.pos.z },
            radius: GAME_CONFIG.school.lockerClangNoise,
            source: `school_locker_${l.index}`,
            indoor: true,
          });
          this.callbacks.onStateChanged();
          return l.open ? `Opened Locker #${l.index} (CLANG!).` : `Closed Locker #${l.index}.`;
        },
      });
    }

    // 4B. ALL Interactive School Chambers (Reagent Cabinets, Filing Drawers, Classroom & Library Cupboards!)
    for (const ch of this.chambers) {
      if (!ch.interactive) continue;
      if (ch.pos.distanceTo(playerPos) > 4.5) continue;
      out.push({
        id: ch.id,
        label: ch.open ? `Close ${ch.label}` : `Open ${ch.label}`,
        range: 2.3,
        position: ch.pos,
        onInteract: () => {
          ch.open = !ch.open;
          this.callbacks.onPlaySfx(ch.kind === 'slide_drawer' ? 'locker_clang' : 'door_hinge');
          this.callbacks.onStateChanged();
          return ch.open ? `Opened ${ch.label}.` : `Closed ${ch.label}.`;
        },
      });
    }

    // 5. Part 1: Main Lobby Shoe Locker #14 ("Absent: #14") — visibly swings open cubby door!
    const p1 = this.parts.get('part_h6_shoe_locker');
    if (p1 && !p1.revealed) {
      out.push({
        id: 'h6_shoe_locker_14',
        label: 'Open Shoe Locker #14 (Absent: #14)',
        range: 2.3,
        position: new THREE.Vector3(17.18, SCHOOL_Y.F1 + 0.95, 4.2),
        onInteract: () => {
          this.callbacks.onPlaySfx('locker_clang');
          this.setChamberOpen('h6_chamber_shoe14', true);
          this.revealPart('part_h6_shoe_locker');
          this.callbacks.onStateChanged();
          return 'Opened Shoe Locker #14 — a glowing relay rests inside!';
        },
      });
    }

    // 6. Part 2: Class 1-B Teacher's Desk Drawer (requires teacher_desk_key) — visibly slides drawer out!
    const p2 = this.parts.get('part_h6_teacher_desk');
    if (p2 && !p2.revealed) {
      out.push({
        id: 'h6_class1b_teacher_desk',
        label: this.callbacks.hasKey('teacher_desk_key')
          ? "Unlock Class 1-B Teacher's Desk Drawer"
          : "Teacher's Desk Drawer (Needs Key from Chalk Box)",
        range: 2.3,
        position: new THREE.Vector3(2.8, SCHOOL_Y.F1 + 0.8, 3.9),
        onInteract: () => {
          if (!this.callbacks.hasKey('teacher_desk_key')) {
            this.callbacks.onPlaySfx('door_locked');
            return 'Locked — check the chalkboard chalk box in Class 1-B.';
          }
          this.callbacks.onPlaySfx('unlock_click');
          this.setChamberOpen('h6_chamber_1b_desk', true);
          this.revealPart('part_h6_teacher_desk');
          this.callbacks.onStateChanged();
          return "Unlocked Teacher's Desk Drawer — Inductor Coil revealed!";
        },
      });
    }

    // 7. Staff Room PA Microphone & Wall Safe (Part 3)
    out.push({
      id: 'h6_staff_pa_mic',
      label: NAMES.prompts.usePaMic,
      range: 2.3,
      position: new THREE.Vector3(51.2, SCHOOL_Y.F1 + 1.0, 14.02),
      onInteract: () => {
        if (!this.generatorOn) {
          this.callbacks.onToast(NAMES.toasts.schoolPaNoPower);
          return NAMES.toasts.schoolPaNoPower;
        }
        this.callbacks.onOpenPaModal();
        return 'Opening School PA Microphone...';
      },
    });
    if (!this.staffSafeUnlocked) {
      out.push({
        id: 'h6_staff_wall_safe',
        label: NAMES.prompts.openStaffSafe,
        range: 2.4,
        position: new THREE.Vector3(58.6, SCHOOL_Y.F1 + 1.35, 17.4),
        onInteract: () => {
          this.callbacks.onOpenStaffSafeModal();
          return 'Inspecting Staff Room Wall Safe (check the 3 circled calendar dates)...';
        },
      });
    }

    // 8. 2F Library 3-Book Shelving Puzzle (Part 4)
    if (!this.libraryBooksSolved) {
      out.push({
        id: 'h6_library_bookshelf',
        label: NAMES.prompts.shelveLibraryBooks,
        range: 2.4,
        position: new THREE.Vector3(54.0, SCHOOL_Y.F2 + 1.2, 17.2),
        onInteract: () => {
          this.callbacks.onOpenLibraryModal();
          return 'Arranging Library Archive Books...';
        },
      });
    }

    // 9. 3F Music / Art Room Concert Grand Piano Puzzle (Part 5, noise 14)
    if (!this.musicMelodySolved) {
      out.push({
        id: 'h6_music_keyboard',
        label: NAMES.prompts.playMusicKeyboard,
        range: 2.6,
        position: new THREE.Vector3(47.6, SCHOOL_Y.F3 + 0.95, 4.2),
        onInteract: () => {
          this.callbacks.onOpenMusicModal();
          return 'Stepping up to the Concert Grand Piano...';
        },
      });
    }

    // 10. 3F Science Lab Chemistry Reagent Mix Station (Part 6, fume noise 6)
    if (!this.scienceChemSolved) {
      out.push({
        id: 'h6_science_mix_bench',
        label: NAMES.prompts.mixChemistry,
        range: 2.5,
        position: new THREE.Vector3(53.4, SCHOOL_Y.F3 + 1.0, 16.2),
        onInteract: () => {
          this.callbacks.onOpenScienceModal();
          return 'Inspecting Science Lab Reagent Station...';
        },
      });
    }

    // 11. Clock Tower Gear Alignment (Part 8) & Manual Bell Rope
    if (!this.clockGearsSolved) {
      out.push({
        id: 'h6_clock_gears',
        label: NAMES.prompts.alignClockGears,
        range: 2.5,
        position: new THREE.Vector3(30.0, SCHOOL_Y.TOWER + 1.45, 17.1),
        onInteract: () => {
          if (!this.generatorOn) {
            this.callbacks.onToast(NAMES.toasts.schoolGearsNoPower);
            return NAMES.toasts.schoolGearsNoPower;
          }
          this.callbacks.onOpenClockGearsModal();
          return 'Inspecting Clock Tower Gear Mechanism...';
        },
      });
    }
    out.push({
      id: 'h6_tower_bell_rope',
      label:
        this.manualBellCooldownSec > 0
          ? `Bell Rope Cooldown (${Math.ceil(this.manualBellCooldownSec)}s)`
          : NAMES.prompts.ringBellRope,
      range: 2.4,
      position: new THREE.Vector3(30.0, SCHOOL_Y.TOWER + 1.35, 11.4),
      onInteract: () => {
        const ok = this.forceBell(true);
        return ok ? NAMES.toasts.schoolManualBellPulled : NAMES.toasts.schoolManualBellCooldown;
      },
    });

    // 12. Basement Boiler Room Generator (needs fuel_can + school_fuse)
    if (!this.generatorOn) {
      out.push({
        id: 'h6_basement_generator',
        label:
          this.callbacks.hasKey('fuel_can') && this.callbacks.hasKey('school_fuse')
            ? NAMES.prompts.startGenerator
            : 'Generator (Needs Fuel Can + 60A Fuse)',
        range: 2.6,
        position: new THREE.Vector3(34.0, SCHOOL_Y.BASEMENT + 0.9, 15.2),
        holdDurationSec: GAME_CONFIG.school.generatorStartHoldSec,
        onInteract: () => {
          if (!this.callbacks.hasKey('fuel_can') || !this.callbacks.hasKey('school_fuse')) {
            this.callbacks.onPlaySfx('door_locked');
            this.callbacks.onToast(NAMES.toasts.schoolGeneratorNeedsParts);
            return NAMES.toasts.schoolGeneratorNeedsParts;
          }
          this.setGeneratorOn(true);
          return NAMES.toasts.schoolGeneratorStarted;
        },
      });
    }

    // 13. Collectible Keys & Revealed Parts
    for (const k of this.keys.values()) {
      if (k.collected) continue;
      if (k.pos.distanceTo(playerPos) > 6.5) continue;
      out.push({
        id: `h6_key_${k.keyId}`,
        label: `${NAMES.prompts.pickupPart} ${k.label}`,
        range: 2.3,
        position: k.pos,
        targetObject: k.mesh,
        onInteract: () => {
          k.collected = true;
          k.mesh.visible = false;
          this.callbacks.onPickupKey(k.keyId, k.toastText);
          return k.toastText;
        },
      });
    }
    for (const p of this.parts.values()) {
      if (p.collected || !p.revealed) continue;
      if (p.pos.distanceTo(playerPos) > 6.5) continue;
      out.push({
        id: p.partId,
        label: `${NAMES.prompts.pickupPart} ${p.label}`,
        range: 2.3,
        position: p.pos,
        targetObject: p.mesh,
        onInteract: () => {
          p.collected = true;
          p.mesh.visible = false;
          this.callbacks.onPickupPart(p.partId, p.label);
          return `Picked up ${p.label}!`;
        },
      });
    }

    // 14. Hiding Spots & 6 House 6 Lore Notes
    this.propManager.collectInteractables(out);
    this.loreNotes.appendInteractables(out, this.callbacks.onCollectLoreNote);

    return out;
  }

  public getPatrolWaypointsForHostess(): Array<{ x: number; y: number; z: number }> {
    return [
      { x: 12.0, y: SCHOOL_Y.F1, z: 9.0 },
      { x: 24.0, y: SCHOOL_Y.F1, z: 6.5 },
      { x: 36.0, y: SCHOOL_Y.F1, z: 6.5 },
      { x: 48.5, y: SCHOOL_Y.F1, z: 9.0 },
      { x: 49.5, y: SCHOOL_Y.F1, z: 12.0 },
      { x: 31.0, y: SCHOOL_Y.F1, z: 28.0 },
    ];
  }

  public getPatrolWaypointsForCrooner(): Array<{ x: number; y: number; z: number }> {
    return [
      { x: 48.0, y: SCHOOL_Y.F2, z: 9.0 },
      { x: 25.2, y: SCHOOL_Y.F2, z: 10.2 },
      { x: 12.0, y: SCHOOL_Y.F2, z: 9.0 },
      { x: 30.0, y: SCHOOL_Y.F3, z: 6.0 },
      { x: 48.0, y: SCHOOL_Y.F3, z: 9.0 },
      { x: 12.0, y: SCHOOL_Y.F3, z: 9.0 },
    ];
  }

  public runLayoutAudit(): NavAuditReport {
    return this.navGrid.auditLayout(
      { floor: '1F', x: 30.0, z: 5.0 },
      this.roomAuditDefs,
      this.doorAuditDefs,
      0.9,
      1.0
    );
  }

  public auditFurniture(autoFixSafe = false): FurnitureAuditReport {
    return runFurnitureAudit(
      {
        buildingName: 'House 6 — The Hillside School',
        root: this.root,
        floorLevels: [
          SCHOOL_Y.BASEMENT,
          SCHOOL_Y.F1,
          SCHOOL_Y.F2,
          SCHOOL_Y.F3,
          SCHOOL_Y.ROOF,
          SCHOOL_Y.TOWER,
        ],
        wallColliders: this.wallColliders,
        doorDefs: this.doorAuditDefs,
      },
      autoFixSafe
    );
  }

  public setNavOverlayVisible(visible: boolean): void {
    if (visible && !this.navOverlayMesh) {
      this.navOverlayMesh = this.navGrid.createDebugOverlayMesh(0.9);
      this.root.add(this.navOverlayMesh);
    }
    if (this.navOverlayMesh) {
      this.navOverlayMesh.visible = visible;
    }
  }

  public dispose(): void {
    this.loreNotes.dispose();
    this.tex.dispose();
  }
}
