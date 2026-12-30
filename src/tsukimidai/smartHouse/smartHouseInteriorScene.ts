import * as THREE from 'three';
import { ColliderBox } from '../config';
import {
  GAME_CONFIG,
  HOUSE5_WALL_SWITCH_CONFIGS,
  QualityTier,
  SurfaceTag,
  TimeOfDayPhase,
} from '../../config/gameConfig';
import { NAMES } from '../../config/names';
import { audioEngine } from '../../systems/audioEngine';
import { gameEventBus } from '../../systems/eventBus';
import { attractorManager } from '../../systems/attractorSystem';
import { Interactable } from '../../systems/interactable';
import {
  HidingMaskKind,
  InteractableSummary,
  PropInteractionManager,
} from '../../systems/propInteractionSystem';
import type { CreaturePropWorldHooks } from '../../systems/creatureBehaviors';
import type { Vec3Like } from '../../systems/eventBus';
import {
  SwitchValidationResult,
  SwitchValidationStatus,
} from '../nobitaHouse/nobitaInteriorScene';
import {
  BuildingNavGrid,
  DoorAuditDef,
  NavAuditReport,
  NavFloorRect,
  RoomAuditDef,
} from '../../systems/navGrid';
import {
  addDoorFrameTrim,
  addWallTrimRuns,
  applyAnimeCelShadingToSubtree,
} from '../shared/animeCelShading';
import { batchStaticSubtree } from '../shared/staticSceneBatcher';
import {
  InteriorExteriorVista,
  VISTA_LIGHTING_PRESETS,
} from '../shared/interiorExteriorVista';
import {
  buildFurniture,
  computeFurnitureCollider,
  FurnitureKind,
} from '../furniture/furnitureKit';
import {
  FurnitureAuditReport,
  runFurnitureAudit,
} from '../furniture/furnitureAudit';
import { House5LoreNotesPropSet } from '../../story/loreNoteProps';
import { createSmartHouseTextures, SmartHouseTextureBundle } from './smartHouseTextures';

// ============================================================================
// House 5 ("The Smart House", id: house5_smart) Canonical Blueprint Constants
// Footprint: 12.8 m (X: 0..12.8) x 10.6 m (Z: 0..10.6) + North 2F Balcony (Z: -1.8..0)
// Levels: Basement (-2.55 m), 1F (0.25 m), 2F (3.35 m), Attic Crawl Space (6.35 m)
// ============================================================================
const W_HOUSE = 12.8;
const D_HOUSE = 10.6;
const Y_B = -2.55;
const Y_1F = 0.25;
const Y_2F = 3.35;
const Y_ATTIC = 6.35;

// 1F -> 2F Main Stair (x: 4.84..5.92, rises +Z from z=5.95 to z=9.35)
const STAIR_1F_MIN_X = 4.84;
const STAIR_1F_MAX_X = 5.92;
const STAIR_1F_START_Z = 5.95;
const STAIR_1F_END_Z = 9.35;

// 1F -> Basement Stair (z: 9.42..10.50, descends -X from x=5.90 to x=2.75)
const STAIR_B_MIN_Z = 9.42;
const STAIR_B_MAX_Z = 10.50;
const STAIR_B_TOP_X = 5.90;
const STAIR_B_BOT_X = 2.75;

export interface SmartRoomLightInfo {
  id: string;
  roomId: string;
  label: string;
  floor: 'BASEMENT' | '1F' | '2F' | 'ATTIC';
  isOn: boolean;
  isMotionControlled: boolean;
  sensorDisabled: boolean;
}

export interface SmartDoorInfo {
  id: string;
  label: string;
  floor: 'BASEMENT' | '1F' | '2F';
  isOpen: boolean;
  smartLocked: boolean;
  requiresLabKeypad?: boolean;
  labKeypadUnlocked?: boolean;
}

export interface SmartHomePanelSnapshot {
  panelUnlocked: boolean;
  speakerChimeEnabled: boolean;
  motionSensorsEnabled: boolean;
  blindsClosed: boolean;
  activeDecoyRoomId: string | null;
  decoyRemainingSec: number;
  lights: SmartRoomLightInfo[];
  doors: SmartDoorInfo[];
  scheduleText: Array<{ time: string; room: string; note: string }>;
  currentRoutineIndex: number;
}

export interface SmartHouseSaveState {
  propStates: Record<string, boolean>;
  unlockedProps: Record<string, boolean>;
  keysOwned: string[];
  smartState: {
    panelUnlocked: boolean;
    speakerChimeEnabled: boolean;
    motionSensorsEnabled: boolean;
    disabledSensorIds: string[];
    roomLights: Record<string, boolean>;
    smartDoorLocks: Record<string, boolean>;
    blindsClosed: boolean;
    trophyLifted: boolean;
    robotAssembled: boolean;
    robotInstalledParts: string[];
    telescopeAligned: boolean;
    fusesInstalled: Record<string, string>;
    atticHatchOpen: boolean;
  };
}

export interface SmartHouseBuildOptions {
  quality?: QualityTier;
  timeOfDay?: TimeOfDayPhase;
  alreadyCollectedParts?: Set<string>;
  collectedLoreNotes?: Set<string>;
  savedState?: Partial<SmartHouseSaveState>;
  onPartPickup?: (partId: string, label: string) => void;
  onExitFront?: () => void;
  onExitGarden?: () => void;
  onExitTrellis?: () => void;
  onToast?: (msg: string) => void;
  onStateChanged?: () => void;
  onCollectLoreNote?: (noteId: string) => string | void;
  onOpenSmartPanel?: () => void;
  onOpenLabKeypad?: () => void;
  onOpenStudySafe?: () => void;
  onOpenTelescope?: () => void;
  onOpenFuseBox?: () => void;
  onCreatureRoutineBreak?: (reason: 'decoy' | 'locked_door', pos: THREE.Vector3) => void;
}

interface RoomLightAnchor {
  id: string;
  roomId: string;
  label: string;
  floor: 'BASEMENT' | '1F' | '2F' | 'ATTIC';
  pos: THREE.Vector3;
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  color: number;
  dayIntensity: number;
  nightIntensity: number;
  distance: number;
  isOn: boolean;
  isMotionControlled: boolean;
  sensorId?: string;
  motionTimerSec: number;
  bulbMat: THREE.MeshStandardMaterial;
  poolMat: THREE.MeshBasicMaterial;
}

interface MotionSensorEntry {
  id: string;
  label: string;
  lampId: string;
  roomId: string;
  pos: THREE.Vector3;
  mesh: THREE.Group;
  ledMat: THREE.MeshBasicMaterial;
  disabled: boolean;
}

interface SmartDoorEntry {
  id: string;
  label: string;
  floor: 'BASEMENT' | '1F' | '2F';
  pivot: THREE.Group;
  center: THREE.Vector3;
  closedYaw: number;
  openYaw: number;
  isOpen: boolean;
  lerp: number;
  smartLocked: boolean;
  requiresLabKeypad?: boolean;
  labKeypadUnlocked?: boolean;
  rattleTimer: number;
  ledMat: THREE.MeshBasicMaterial;
  colliderIndex: number;
  closedBox: ColliderBox;
}

interface WallSwitchEntry {
  id: string;
  roomId: string;
  wallId: string;
  lampId: string;
  label: string;
  floor: 'BASEMENT' | '1F' | '2F';
  worldPos: THREE.Vector3;
  normal: THREE.Vector3;
  plateObj: THREE.Group;
  rocker: THREE.Mesh;
  validationStatus: SwitchValidationStatus;
  wallDistM: number;
}

interface CollectiblePartMesh {
  id: string;
  label: string;
  room: string;
  mesh: THREE.Group;
  pos: THREE.Vector3;
  collected: boolean;
  unlocked: () => boolean;
}

interface BurnedTagEntry {
  spotId: string;
  group: THREE.Group;
  remainingSec: number;
}

export const PERFECTIONIST_ROUTINE_WAYPOINTS: ReadonlyArray<{
  id: string;
  time: string;
  room: string;
  note: string;
  pos: { x: number; y: number; z: number };
  pauseSec: number;
}> = [
  {
    id: 'wp_study',
    time: '0:00',
    room: '1F Study',
    note: 'Metronome posture check at desk',
    pos: { x: 10.1, y: Y_1F, z: 2.35 },
    pauseSec: 22,
  },
  {
    id: 'wp_hall_kitchen',
    time: '0:45',
    room: '1F Central Hall & Kitchen',
    note: 'Checks Smart Panel & kitchen island',
    pos: { x: 3.3, y: Y_1F, z: 5.6 },
    pauseSec: 20,
  },
  {
    id: 'wp_living_clock',
    time: '1:30',
    room: '1F Living & Grandfather Clock',
    note: 'Inspects aquarium & clock pendulum',
    pos: { x: 2.8, y: Y_1F, z: 2.6 },
    pauseSec: 22,
  },
  {
    id: 'wp_2f_library',
    time: '2:15',
    room: '2F Library & Balcony Door',
    note: 'Scans bookshelves & star chart',
    pos: { x: 2.6, y: Y_2F, z: 3.1 },
    pauseSec: 20,
  },
  {
    id: 'wp_2f_dekisugi',
    time: '3:00',
    room: "2F Dekisugi's Room",
    note: 'Checks desk drawer & medal shelf',
    pos: { x: 10.3, y: Y_2F, z: 2.6 },
    pauseSec: 18,
  },
  {
    id: 'wp_basement',
    time: '3:35',
    room: 'Utility Basement',
    note: 'Verifies fuse box & water heater',
    pos: { x: 2.4, y: Y_B, z: 7.4 },
    pauseSec: 18,
  },
];

export class SmartHouseInteriorScene {
  public readonly scene = new THREE.Scene();
  public readonly navGrid: BuildingNavGrid;
  public readonly propManager: PropInteractionManager;
  public readonly loreNotes: House5LoreNotesPropSet;

  private readonly textures: SmartHouseTextureBundle;
  private readonly exteriorVista: InteriorExteriorVista;
  private readonly opts: SmartHouseBuildOptions;
  private quality: QualityTier;
  private timeOfDay: TimeOfDayPhase;

  private readonly staticColliders: ColliderBox[] = [];
  private readonly wallSightBlockers: ColliderBox[] = [];
  private readonly furnitureRoot = new THREE.Group();
  private readonly dynamicObjects = new Set<THREE.Object3D>();
  private readonly ownedGeos: THREE.BufferGeometry[] = [];
  private readonly ownedMats: THREE.Material[] = [];

  private readonly roomLights: RoomLightAnchor[] = [];
  private readonly motionSensors: MotionSensorEntry[] = [];
  private readonly wallSwitches: WallSwitchEntry[] = [];
  private readonly doors: SmartDoorEntry[] = [];
  private readonly parts: CollectiblePartMesh[] = [];
  private readonly blindsMeshes: THREE.Mesh[] = [];
  private readonly burnedTags = new Map<string, BurnedTagEntry>();

  private readonly ambientLight: THREE.AmbientLight;
  private readonly hemiLight: THREE.HemisphereLight;
  private readonly sunLight: THREE.DirectionalLight;
  private readonly pointLightPool: THREE.PointLight[] = [];

  // Smart-home & puzzle states
  private readonly keysOwned = new Set<string>();
  private panelUnlocked = false;
  private speakerChimeEnabled = true;
  private motionSensorsEnabled = true;
  private blindsClosed = false;
  private trophyLifted = false;
  private labKeypadUnlocked = false;
  private studySafeUnlocked = false;
  private dekisugiDrawerUnlocked = false;
  private kitchenDrawerOpened = false;
  private kitchenCabinetOpen = false;
  private aquariumHatchOpen = false;
  private robotAssembled = false;
  private readonly robotInstalledParts = new Set<string>();
  private telescopeAligned = false;
  private readonly fusesInstalled: Record<string, string> = {};
  private atticHatchOpen = false;
  private activeDecoyRoomId: string | null = null;
  private decoyRemainingSec = 0;
  private currentRoutineIndex = 0;

  // Dynamic animated refs
  private pendulumPivot = new THREE.Group();
  private kitchenCabinetDoorPivot = new THREE.Group();
  private dekisugiDrawerMesh = new THREE.Group();
  private kitchenDrawerMesh = new THREE.Group();
  private trophyMesh = new THREE.Group();
  private aquariumHatchPivot = new THREE.Group();
  private safeDoorPivot = new THREE.Group();
  private telescopeTubePivot = new THREE.Group();
  private atticLadderGroup = new THREE.Group();
  private robotAssembledVisual = new THREE.Group();
  private smartSpeakerLedMat!: THREE.MeshBasicMaterial;
  private smartPanelMesh!: THREE.Mesh;
  private fuseBoxLedMat!: THREE.MeshBasicMaterial;

  // Pickupable loose item meshes
  private drawerKeyMesh!: THREE.Group;
  private hexKeyMesh!: THREE.Group;
  private robotArmMesh!: THREE.Group;
  private robotBatteryMesh!: THREE.Group;
  private robotCircuitMesh!: THREE.Group;
  private fuseAMesh!: THREE.Group;
  private fuseBMesh!: THREE.Group;
  private fuseCMesh!: THREE.Group;

  // Cached colliders & sight blockers for zero-allocation frames
  private collidersDirty = true;
  private cachedColliders: ColliderBox[] = [];
  private cachedSightBlockers: ColliderBox[] = [];
  private navDebugMesh: THREE.Group | null = null;

  private readonly wallMeta: Array<{
    id: string;
    floor: 'BASEMENT' | '1F' | '2F';
    minX: number;
    maxX: number;
    minY: number;
    maxY: number;
    minZ: number;
    maxZ: number;
  }> = [];

  private readonly roomAuditDefs: RoomAuditDef[] = [];
  private readonly doorAuditDefs: DoorAuditDef[] = [];

  private readonly defaultPlayerPos = new THREE.Vector3(6.4, Y_1F, 1.0);
  private readonly prevPlayerPos = new THREE.Vector3(6.4, Y_1F, 1.0);
  private readonly nearestLightBuf: Array<{ l: RoomLightAnchor; dist2: number }> = [];

  constructor(opts: SmartHouseBuildOptions = {}) {
    this.opts = opts;
    this.quality = opts.quality ?? 'high';
    this.timeOfDay = opts.timeOfDay ?? 'day';
    this.textures = createSmartHouseTextures();

    // Restore saved state before building visuals so initial states match
    if (opts.savedState?.keysOwned) {
      for (const k of opts.savedState.keysOwned) this.keysOwned.add(k);
    }
    const ss = opts.savedState?.smartState;
    if (ss) {
      this.panelUnlocked = Boolean(ss.panelUnlocked);
      this.speakerChimeEnabled = ss.speakerChimeEnabled ?? true;
      this.motionSensorsEnabled = ss.motionSensorsEnabled ?? true;
      this.blindsClosed = Boolean(ss.blindsClosed);
      this.trophyLifted = Boolean(ss.trophyLifted);
      this.robotAssembled = Boolean(ss.robotAssembled);
      for (const p of ss.robotInstalledParts ?? []) this.robotInstalledParts.add(p);
      this.telescopeAligned = Boolean(ss.telescopeAligned);
      Object.assign(this.fusesInstalled, ss.fusesInstalled ?? {});
      this.atticHatchOpen = Boolean(ss.atticHatchOpen);
    }
    const unlocked = opts.savedState?.unlockedProps ?? {};
    this.labKeypadUnlocked = Boolean(unlocked.h5_door_lab);
    this.studySafeUnlocked = Boolean(unlocked.h5_study_safe);
    this.dekisugiDrawerUnlocked = Boolean(unlocked.h5_dekisugi_drawer);
    this.aquariumHatchOpen = Boolean(unlocked.h5_aquarium_hatch);
    this.kitchenCabinetOpen = Boolean(this.panelUnlocked || unlocked.h5_kitchen_smart_cabinet);

    this.scene.background = new THREE.Color('#d6e2f0');

    // Lighting setup (crisp modern-architectural PBR contrast + 4-light pool)
    const preset = VISTA_LIGHTING_PRESETS[this.timeOfDay];
    this.ambientLight = new THREE.AmbientLight(0xedf2f8, 0.1);
    this.scene.add(this.ambientLight);
    this.hemiLight = new THREE.HemisphereLight(0xdbeafe, 0x646e78, 0.28);
    this.scene.add(this.hemiLight);
    this.sunLight = new THREE.DirectionalLight(preset.sunHex, preset.sunIntensity * 0.96);
    this.sunLight.position.set(...preset.sunPos);
    this.scene.add(this.sunLight);

    for (let i = 0; i < 4; i++) {
      const pl = new THREE.PointLight(0xf6fbff, 0, 9.5, 1.5);
      this.scene.add(pl);
      this.pointLightPool.push(pl);
    }

    this.exteriorVista = new InteriorExteriorVista({
      theme: 'garden',
      houseMinX: 0,
      houseMaxX: W_HOUSE,
      houseMinZ: 0,
      houseMaxZ: D_HOUSE,
      groundY: Y_1F - 0.25,
    });
    this.scene.add(this.exteriorVista.root);
    this.dynamicObjects.add(this.exteriorVista.root);

    this.propManager = new PropInteractionManager();

    this.furnitureRoot.name = 'House5FurnitureRoot';
    this.scene.add(this.furnitureRoot);
    this.dynamicObjects.add(this.furnitureRoot);

    this.buildArchitectureShell();
    this.buildSmartDoors();
    this.buildLightsAndMotionSensors();
    this.buildWallSwitches();
    this.buildFurnitureAndPuzzles();
    this.buildHidingSpots();
    this.buildCollectibleParts(opts.alreadyCollectedParts);

    this.loreNotes = new House5LoreNotesPropSet();
    this.loreNotes.setDrawerNoteRevealed(this.dekisugiDrawerUnlocked);
    if (opts.collectedLoreNotes) {
      this.loreNotes.setCollectedIds(opts.collectedLoreNotes);
    }
    this.scene.add(this.loreNotes.root);
    this.dynamicObjects.add(this.loreNotes.root);

    // Apply saved room light & smart door lock states
    if (ss?.roomLights) {
      for (const l of this.roomLights) {
        if (typeof ss.roomLights[l.id] === 'boolean') {
          l.isOn = ss.roomLights[l.id];
          this.refreshLampVisual(l);
        }
      }
    }
    if (ss?.smartDoorLocks) {
      for (const d of this.doors) {
        if (typeof ss.smartDoorLocks[d.id] === 'boolean') {
          d.smartLocked = ss.smartDoorLocks[d.id];
          this.refreshDoorLed(d);
        }
      }
    }
    if (ss?.disabledSensorIds) {
      const dis = new Set(ss.disabledSensorIds);
      for (const s of this.motionSensors) {
        if (dis.has(s.id)) {
          s.disabled = true;
          s.ledMat.color.setHex(0x475569);
        }
      }
    }
    this.applyBlindsVisual();

    // Build 4-level BuildingNavGrid (BASEMENT, 1F, 2F, ATTIC)
    const floorRects: NavFloorRect[] = [
      { id: '1f_main', floor: '1F', minX: 0.14, maxX: W_HOUSE - 0.14, minZ: 0.14, maxZ: D_HOUSE - 0.14 },
      { id: '2f_west', floor: '2F', minX: 0.14, maxX: 4.8, minZ: 0.14, maxZ: D_HOUSE - 0.14 },
      { id: '2f_north_hall', floor: '2F', minX: 4.8, maxX: 8.2, minZ: 0.14, maxZ: 5.95 },
      { id: '2f_east_landing', floor: '2F', minX: 5.98, maxX: 8.2, minZ: 5.95, maxZ: D_HOUSE - 0.14 },
      { id: '2f_south_landing', floor: '2F', minX: 4.8, maxX: 8.2, minZ: 9.35, maxZ: D_HOUSE - 0.14 },
      { id: '2f_east_rooms', floor: '2F', minX: 8.2, maxX: W_HOUSE - 0.14, minZ: 0.14, maxZ: D_HOUSE - 0.14 },
      { id: '2f_balcony', floor: '2F', minX: 0.5, maxX: 6.9, minZ: -1.68, maxZ: 0.14 },
      { id: 'b_utility', floor: 'BASEMENT', minX: 0.25, maxX: 5.88, minZ: 5.28, maxZ: 10.45 },
      { id: 'attic_crawl', floor: 'ATTIC', minX: 5.85, maxX: 9.55, minZ: 6.25, maxZ: 9.55 },
    ];

    // Static colliders excluding the 1F->2F stairwell interior so nav grid walks cleanly onto the stair link
    const navColliders = this.staticColliders.filter(
      (b) => !(b.maxY <= Y_1F + 0.05 && b.minY >= Y_B + 2.4)
    );

    this.navGrid = new BuildingNavGrid({
      cellSize: 0.1,
      capsuleRadius: GAME_CONFIG.player.capsuleRadius * GAME_CONFIG.player.indoorPlayerScale,
      bounds: { minX: 0, maxX: W_HOUSE, minZ: -1.8, maxZ: D_HOUSE },
      floorRects,
      staticColliders: navColliders,
      y1F: Y_1F,
      y2F: Y_2F,
      yBasement: Y_B,
      yAttic: Y_ATTIC,
      stairLink: {
        bottom: { x: 5.38, z: 5.55 },
        top: { x: 5.38, z: 9.88 },
        width: 1.08,
      },
      basementLink: {
        bottom: { x: 2.35, z: 9.95 },
        top: { x: 6.45, z: 9.95 },
        width: 1.05,
      },
      atticLink: {
        bottom: { x: 7.05, z: 7.85 },
        top: { x: 7.05, z: 7.85 },
        width: 1.0,
      },
    });

    batchStaticSubtree(this.scene, {
      excludeRoots: Array.from(this.dynamicObjects),
      trackGeo: (g) => this.ownedGeos.push(g),
    });
    applyAnimeCelShadingToSubtree(this.scene, undefined, { addOutlines: false });
    this.setTimeOfDay(this.timeOfDay);
    this.validateWallSwitches();
    this.markCollidersDirty();
  }

  private trackGeo<T extends THREE.BufferGeometry>(g: T): T {
    this.ownedGeos.push(g);
    return g;
  }

  private trackMat<T extends THREE.Material>(m: T): T {
    this.ownedMats.push(m);
    return m;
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
    collider = false,
    sightBlocker = false
  ): THREE.Mesh {
    const mesh = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(w, h, d)), mat);
    mesh.position.set(x, y, z);
    mesh.receiveShadow = true;
    parent.add(mesh);
    if (collider) {
      const box: ColliderBox = {
        minX: x - w * 0.5,
        minY: y - h * 0.5,
        minZ: z - d * 0.5,
        maxX: x + w * 0.5,
        maxY: y + h * 0.5,
        maxZ: z + d * 0.5,
      };
      this.staticColliders.push(box);
      if (sightBlocker) this.wallSightBlockers.push(box);
    }
    return mesh;
  }

  private addWallRun(
    id: string,
    floor: 'BASEMENT' | '1F' | '2F',
    x1: number,
    z1: number,
    x2: number,
    z2: number,
    baseY: number,
    height: number,
    thickness: number,
    mat: THREE.Material,
    openings: Array<{ s: number; e: number; h: number }> = []
  ): void {
    const isHoriz = Math.abs(z1 - z2) < 0.001;
    const start = isHoriz ? Math.min(x1, x2) : Math.min(z1, z2);
    const end = isHoriz ? Math.max(x1, x2) : Math.max(z1, z2);
    const sorted = [...openings].sort((a, b) => a.s - b.s);
    let cursor = start;

    const pushSeg = (segS: number, segE: number, segMinY: number, segMaxY: number, isDoorHeader = false) => {
      const len = segE - segS;
      const h = segMaxY - segMinY;
      if (len < 0.02 || h < 0.02) return;
      const mid = (segS + segE) * 0.5;
      const midY = (segMinY + segMaxY) * 0.5;
      const w = isHoriz ? len : thickness;
      const d = isHoriz ? thickness : len;
      const cx = isHoriz ? mid : x1;
      const cz = isHoriz ? z1 : mid;
      this.addBox(this.scene, w, h, d, cx, midY, cz, mat, !isDoorHeader, !isDoorHeader);
      if (!isDoorHeader) {
        this.wallMeta.push({
          id,
          floor,
          minX: cx - w * 0.5,
          maxX: cx + w * 0.5,
          minY: segMinY,
          maxY: segMaxY,
          minZ: cz - d * 0.5,
          maxZ: cz + d * 0.5,
        });
      }
    };

    for (const op of sorted) {
      if (op.s > cursor + 0.02) {
        pushSeg(cursor, op.s, baseY, baseY + height, false);
      }
      // Header above doorway
      if (op.h < height - 0.05) {
        pushSeg(op.s, op.e, baseY + op.h, baseY + height, true);
      }
      cursor = Math.max(cursor, op.e);
    }
    if (end > cursor + 0.02) {
      pushSeg(cursor, end, baseY, baseY + height, false);
    }

    // Subtle crisp modern baseboards
    const baseboardMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.6 })
    );
    const crownMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0xdbe4ef, roughness: 0.7 })
    );
    addWallTrimRuns(this.scene, {
      axis: isHoriz ? 'x' : 'z',
      fixedCoord: isHoriz ? z1 : x1,
      wallThickness: thickness,
      spanStart: start,
      spanEnd: end,
      yFloor: baseY,
      yCeil: baseY + height,
      baseboardMat,
      crownMat,
      openings: sorted.map((o) => ({ s: o.s, e: o.e })),
      trackGeo: (g) => this.trackGeo(g),
    });
  }

  private buildArchitectureShell(): void {
    const T = 0.14;
    const H1 = 2.95;
    const H2 = 2.85;
    const HB = 2.65;

    const whiteWallMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xf6f8fb,
        map: this.textures.whitePlaster ?? undefined,
        roughness: 0.72,
      })
    );
    const accentWallMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0xeaf0f6, roughness: 0.75 }));
    const labWallMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0xf1f6fa, roughness: 0.65 }));
    const basementWallMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x8f97a0,
        map: this.textures.basementConcrete ?? undefined,
        roughness: 0.88,
      })
    );
    const oakMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xe3d4bc,
        map: this.textures.lightOakFloor ?? undefined,
        roughness: 0.64,
      })
    );
    const tileMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xeff3f7,
        map: this.textures.kitchenTile ?? undefined,
        roughness: 0.45,
      })
    );
    const labFloorMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xe6eff6,
        map: this.textures.labTileFloor ?? undefined,
        roughness: 0.4,
      })
    );
    const ceilingMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0xeaeef3, roughness: 0.86 }));
    const glassMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xaad8f5,
        transparent: true,
        opacity: 0.36,
        roughness: 0.12,
      })
    );
    const frameMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0x263447, roughness: 0.4, metalness: 0.5 }));
    const stairWoodMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0xcab08c, roughness: 0.62 }));
    const railMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.38, metalness: 0.55 }));

    // ---- 1F FLOOR SLABS ----
    // Main Living/Dining/Study/Hall Oak
    this.addBox(this.scene, 4.8, 0.25, 5.2, 2.4, Y_1F - 0.125, 2.6, oakMat); // Living
    this.addBox(this.scene, 4.8, 0.25, 4.1, 2.4, Y_1F - 0.125, 7.25, tileMat); // Kitchen
    this.addBox(this.scene, 2.75, 0.25, 1.3, 1.375, Y_1F - 0.125, 9.95, tileMat); // Pantry / Garden exit alcove
    this.addBox(this.scene, 3.2, 0.25, 2.0, 6.4, Y_1F - 0.125, 1.0, tileMat); // Genkan tile
    this.addBox(this.scene, 3.2, 0.25, 2.6, 6.4, Y_1F - 0.125, 3.3, oakMat); // Central hall
    this.addBox(this.scene, 8.0, 0.25, 1.2, 8.8, Y_1F - 0.125, 5.2, oakMat); // Cross hall
    this.addBox(this.scene, 4.8, 0.25, 4.6, 10.4, Y_1F - 0.125, 2.3, oakMat); // Study
    this.addBox(this.scene, 4.0, 0.25, 4.8, 10.8, Y_1F - 0.125, 8.2, labFloorMat); // Home Lab
    this.addBox(this.scene, 1.65, 0.25, 4.8, 7.975, Y_1F - 0.125, 8.2, tileMat); // Wet rooms
    this.addBox(this.scene, 2.35, 0.25, 4.8, 5.975, Y_1F - 0.125, 8.2, oakMat); // Stair base + South hall

    // ---- 1F OUTER WALLS ----
    // North outer wall z=0 (Front smart-lock entrance at x=5.85..7.05)
    this.addWallRun('h5_1f_north', '1F', 0, 0, W_HOUSE, 0, Y_1F, H1, T, whiteWallMat, [
      { s: 5.85, e: 7.05, h: 2.25 },
    ]);
    // Front door decorative glass/frame panel (solid door slab behind exit trigger)
    this.addBox(this.scene, 1.2, 2.25, 0.1, 6.45, Y_1F + 1.125, 0.02, frameMat, true, true);
    // South outer wall z=10.6 (Garden side door at x=1.35..2.45)
    this.addWallRun('h5_1f_south', '1F', 0, D_HOUSE, W_HOUSE, D_HOUSE, Y_1F, H1, T, whiteWallMat, [
      { s: 1.35, e: 2.45, h: 2.2 },
    ]);
    this.addBox(this.scene, 1.1, 2.2, 0.1, 1.9, Y_1F + 1.1, D_HOUSE - 0.02, frameMat, true, true);
    // West outer wall x=0
    this.addWallRun('h5_1f_west', '1F', 0, 0, 0, D_HOUSE, Y_1F, H1, T, whiteWallMat);
    // East outer wall x=12.8
    this.addWallRun('h5_1f_east', '1F', W_HOUSE, 0, W_HOUSE, D_HOUSE, Y_1F, H1, T, whiteWallMat);

    // ---- 1F INTERIOR PARTITIONS ----
    // Living/Kitchen <-> Genkan/Hall at x=4.8
    this.addWallRun('h5_living_east', '1F', 4.8, 0, 4.8, D_HOUSE, Y_1F, H1, T, whiteWallMat, [
      { s: 2.1, e: 3.65, h: 2.4 }, // Wide arch Living <-> Hall
      { s: 4.6, e: 5.72, h: 2.2 }, // Kitchen Smart Door
    ]);
    // Genkan/Hall <-> Study at x=8.0 (z: 0..4.6)
    this.addWallRun('h5_study_west', '1F', 8.0, 0, 8.0, 4.6, Y_1F, H1, T, whiteWallMat, [
      { s: 2.15, e: 3.27, h: 2.2 }, // Study West Smart Door
    ]);
    // Study <-> Cross-Hall at z=4.6 (x: 8.0..12.8)
    this.addWallRun('h5_study_south', '1F', 8.0, 4.6, W_HOUSE, 4.6, Y_1F, H1, T, whiteWallMat, [
      { s: 9.2, e: 10.32, h: 2.2 }, // Study South Smart Door
    ]);
    // Cross-Hall <-> Home Lab at z=5.8 (x: 8.8..12.8)
    this.addWallRun('h5_lab_north', '1F', 8.8, 5.8, W_HOUSE, 5.8, Y_1F, H1, T, labWallMat, [
      { s: 9.65, e: 10.77, h: 2.2 }, // Lab Keypad Smart Door
    ]);
    // Wet Room East wall (separates Wet Rooms from Home Lab) at x=8.8 (z: 5.8..10.6)
    this.addWallRun('h5_wet_east', '1F', 8.8, 5.8, 8.8, D_HOUSE, Y_1F, H1, T, labWallMat);
    // Wet Room West wall at x=7.15 (z: 5.8..10.6)
    this.addWallRun('h5_wet_west', '1F', 7.15, 5.8, 7.15, D_HOUSE, Y_1F, H1, T, whiteWallMat, [
      { s: 5.95, e: 7.01, h: 2.15 }, // Toilet Smart Door
      { s: 7.35, e: 8.41, h: 2.15 }, // Washroom Smart Door
    ]);
    // Wet Room North wall at z=5.8 (x: 7.15..8.8)
    this.addWallRun('h5_wet_north', '1F', 7.15, 5.8, 8.8, 5.8, Y_1F, H1, T, whiteWallMat);
    // Toilet / Washroom divider at z=7.2 (x: 7.15..8.8)
    this.addWallRun('h5_toilet_south', '1F', 7.15, 7.2, 8.8, 7.2, Y_1F, H1, T, whiteWallMat);
    // Washroom / Bathroom divider at z=8.8 (x: 7.15..8.8)
    this.addWallRun('h5_bath_north', '1F', 7.15, 8.8, 8.8, 8.8, Y_1F, H1, T, whiteWallMat, [
      { s: 7.30, e: 8.36, h: 2.15 }, // Bathroom Smart Door
    ]);
    // Kitchen / Basement Stairwell enclosure: North wall at z=9.30 (x: 2.75..4.8) & West cap at x=2.75 (z: 9.30..10.6)
    this.addWallRun('h5_bstair_north', '1F', 2.75, 9.30, 4.8, 9.30, Y_1F, H1, T, whiteWallMat);
    this.addWallRun('h5_bstair_west', '1F', 2.75, 9.30, 2.75, D_HOUSE, Y_1F, H1, T, whiteWallMat);
    // Stair East partition wall x=5.95 (z: 5.95..10.6) with opening for Under-Stairs Hide & Basement Door!
    this.addWallRun('h5_stair_east', '1F', 5.95, 5.95, 5.95, D_HOUSE, Y_1F, H1, T, whiteWallMat, [
      { s: 8.05, e: 9.15, h: 1.85 }, // Under-stairs closet alcove
      { s: 9.42, e: 10.48, h: 2.15 }, // Basement Smart Door
    ]);

    // ---- 1F -> 2F MAIN STAIRCASE ----
    const stepCount1F = 14;
    const run1F = (STAIR_1F_END_Z - STAIR_1F_START_Z) / stepCount1F;
    const rise1F = (Y_2F - Y_1F) / stepCount1F;
    for (let i = 0; i < stepCount1F; i++) {
      const sz = STAIR_1F_START_Z + (i + 0.5) * run1F;
      const sy = Y_1F + (i + 0.5) * rise1F;
      this.addBox(this.scene, 1.08, rise1F, run1F + 0.02, 5.38, sy, sz, stairWoodMat, false, false);
    }

    // ---- 2F FLOOR SLABS (with clean cutout over main stair x:4.8..5.95, z:5.95..9.35) ----
    this.addBox(this.scene, 4.8, 0.16, D_HOUSE, 2.4, Y_2F - 0.08, D_HOUSE * 0.5, oakMat); // Library + Storage
    this.addBox(this.scene, 3.4, 0.16, 5.95, 6.5, Y_2F - 0.08, 2.975, oakMat); // 2F North Skylight Hall
    this.addBox(this.scene, 2.25, 0.16, 3.4, 7.075, Y_2F - 0.08, 7.65, oakMat); // 2F East Landing beside stair
    this.addBox(this.scene, 3.4, 0.16, 1.25, 6.5, Y_2F - 0.08, 9.975, oakMat); // 2F South Landing
    this.addBox(this.scene, 4.6, 0.16, D_HOUSE, 10.5, Y_2F - 0.08, D_HOUSE * 0.5, oakMat); // Dekisugi + Parents
    // 2F Balcony deck (x: 0.4..7.0, z: -1.8..0)
    this.addBox(this.scene, 6.6, 0.18, 1.8, 3.7, Y_2F - 0.09, -0.9, tileMat);
    // 2F Stairwell safety railings
    this.addBox(this.scene, 0.06, 0.96, 3.4, 5.95, Y_2F + 0.48, 7.65, railMat, true, false);
    this.addBox(this.scene, 1.15, 0.96, 0.06, 5.38, Y_2F + 0.48, 5.95, railMat, true, false);
    // 2F Balcony glass railings
    this.addBox(this.scene, 6.6, 1.05, 0.08, 3.7, Y_2F + 0.525, -1.76, glassMat, true, false);
    this.addBox(this.scene, 0.08, 1.05, 1.8, 0.44, Y_2F + 0.525, -0.9, glassMat, true, false);
    this.addBox(this.scene, 0.08, 1.05, 1.8, 6.96, Y_2F + 0.525, -0.9, glassMat, true, false);

    // ---- 2F OUTER WALLS ----
    this.addWallRun('h5_2f_north', '2F', 0, 0, W_HOUSE, 0, Y_2F, H2, T, whiteWallMat, [
      { s: 1.85, e: 3.01, h: 2.2 }, // Library Balcony Door
      { s: 5.4, e: 6.56, h: 2.2 }, // 2F Hall Balcony Door
    ]);
    this.addWallRun('h5_2f_south', '2F', 0, D_HOUSE, W_HOUSE, D_HOUSE, Y_2F, H2, T, whiteWallMat);
    this.addWallRun('h5_2f_west', '2F', 0, 0, 0, D_HOUSE, Y_2F, H2, T, whiteWallMat);
    this.addWallRun('h5_2f_east', '2F', W_HOUSE, 0, W_HOUSE, D_HOUSE, Y_2F, H2, T, whiteWallMat);

    // ---- 2F INTERIOR PARTITIONS ----
    // Library / Storage East wall at x=4.8
    this.addWallRun('h5_2f_library_east', '2F', 4.8, 0, 4.8, D_HOUSE, Y_2F, H2, T, whiteWallMat, [
      { s: 2.45, e: 3.57, h: 2.2 }, // Library Smart Door
      { s: 9.42, e: 10.50, h: 2.15 }, // Walk-in Storage Smart Door
    ]);
    // Library / Storage divider at z=7.2 (x: 0..4.8)
    this.addWallRun('h5_2f_library_south', '2F', 0, 7.2, 4.8, 7.2, Y_2F, H2, T, accentWallMat);
    // Dekisugi / Parents West wall at x=8.2
    this.addWallRun('h5_2f_dekisugi_west', '2F', 8.2, 0, 8.2, 5.2, Y_2F, H2, T, whiteWallMat, [
      { s: 2.45, e: 3.55, h: 2.2 }, // Dekisugi Smart Door
    ]);
    this.addWallRun('h5_2f_parents_west', '2F', 8.2, 5.2, 8.2, D_HOUSE, Y_2F, H2, T, whiteWallMat, [
      { s: 6.45, e: 7.55, h: 2.2 }, // Parents Smart Door
    ]);
    // Dekisugi / Parents divider at z=5.2 (x: 8.2..12.8)
    this.addWallRun('h5_2f_dekisugi_south', '2F', 8.2, 5.2, W_HOUSE, 5.2, Y_2F, H2, T, whiteWallMat);

    // ---- 2F CEILING + SKYLIGHT + ATTIC CRAWL SPACE (Y_ATTIC = 6.35) ----
    this.addBox(this.scene, W_HOUSE, 0.16, D_HOUSE, W_HOUSE * 0.5, Y_2F + H2 + 0.08, D_HOUSE * 0.5, ceilingMat);
    // Glowing skylight pane above 2F North Hall
    const skylightGlow = this.trackMat(
      new THREE.MeshBasicMaterial({ color: 0xcbe8ff })
    );
    this.addBox(this.scene, 2.4, 0.06, 1.7, 6.5, Y_2F + H2 - 0.01, 2.4, skylightGlow);
    // Attic Crawl Space enclosure (x: 5.7..9.7, z: 6.1..9.7, Y_ATTIC = 6.35..7.95)
    const atticWoodMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0x9b8061, roughness: 0.85 }));
    this.addBox(this.scene, 4.0, 0.14, 3.6, 7.7, Y_ATTIC - 0.07, 7.9, atticWoodMat);
    this.addBox(this.scene, 4.0, 0.14, 3.6, 7.7, Y_ATTIC + 1.65, 7.9, atticWoodMat);
    this.addBox(this.scene, 4.0, 1.65, 0.14, 7.7, Y_ATTIC + 0.82, 6.1, atticWoodMat, true, true);
    this.addBox(this.scene, 4.0, 1.65, 0.14, 7.7, Y_ATTIC + 0.82, 9.7, atticWoodMat, true, true);
    this.addBox(this.scene, 0.14, 1.65, 3.6, 5.7, Y_ATTIC + 0.82, 7.9, atticWoodMat, true, true);
    this.addBox(this.scene, 0.14, 1.65, 3.6, 9.7, Y_ATTIC + 0.82, 7.9, atticWoodMat, true, true);

    // ---- BASEMENT UTILITY ROOM (Y_B = -2.55, x: 0.15..6.0, z: 5.2..10.6) ----
    this.addBox(this.scene, 6.0, 0.2, 5.4, 3.05, Y_B - 0.1, 7.9, basementWallMat);
    this.addWallRun('h5_b_north', 'BASEMENT', 0.15, 5.2, 6.0, 5.2, Y_B, HB, T, basementWallMat);
    this.addWallRun('h5_b_south', 'BASEMENT', 0.15, 10.6, 6.0, 10.6, Y_B, HB, T, basementWallMat);
    this.addWallRun('h5_b_west', 'BASEMENT', 0.15, 5.2, 0.15, 10.6, Y_B, HB, T, basementWallMat);
    this.addWallRun('h5_b_east', 'BASEMENT', 6.0, 5.2, 6.0, 10.6, Y_B, HB, T, basementWallMat);
    // Basement ceiling slab (covering x: 0.15..6.0, z: 5.2..9.35 so stair opening stays clear!)
    this.addBox(this.scene, 5.9, 0.18, 4.2, 3.05, Y_B + HB + 0.08, 7.25, basementWallMat);

    // 1F -> Basement Stair treads (descend -X from x=5.90 to x=2.75 along z=9.42..10.50)
    const stepCountB = 12;
    const runB = (STAIR_B_TOP_X - STAIR_B_BOT_X) / stepCountB;
    const riseB = (Y_1F - Y_B) / stepCountB;
    for (let i = 0; i < stepCountB; i++) {
      const sx = STAIR_B_TOP_X - (i + 0.5) * runB;
      const sy = Y_1F - (i + 0.5) * riseB;
      this.addBox(this.scene, runB + 0.02, riseB, 1.04, sx, sy, 9.96, basementWallMat, false, false);
    }

    // ---- WINDOW PANELS + SMART BLINDS ----
    const blindMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.7 }));
    const addSmartWindow = (x: number, y: number, z: number, w: number, h: number, rotY: number) => {
      const g = new THREE.Group();
      g.position.set(x, y, z);
      g.rotation.y = rotY;
      this.addBox(g, w, h, 0.04, 0, 0, 0, glassMat);
      const blind = this.addBox(g, w - 0.06, h - 0.06, 0.03, 0, 0, 0.05, blindMat);
      this.dynamicObjects.add(blind);
      this.blindsMeshes.push(blind);
      this.scene.add(g);
    };
    addSmartWindow(2.4, Y_1F + 1.55, 0.12, 2.8, 1.65, 0); // Living North
    addSmartWindow(10.6, Y_1F + 1.55, 0.12, 2.0, 1.5, 0); // Study North
    addSmartWindow(0.12, Y_1F + 1.55, 3.2, 2.0, 1.5, Math.PI / 2); // Living West
    addSmartWindow(10.5, Y_2F + 1.5, 0.12, 2.2, 1.5, 0); // Dekisugi North
    addSmartWindow(0.12, Y_2F + 1.5, 3.2, 2.2, 1.5, Math.PI / 2); // Library West

    // Register room audit definitions (every room checked by auditLayout!)
    this.roomAuditDefs.push(
      { id: 'smartGenkan', name: NAMES.rooms.smartGenkan, floor: '1F', anchor: { x: 6.4, z: 1.1 }, bounds: { minX: 4.8, maxX: 8.0, minZ: 0.2, maxZ: 2.0 } },
      { id: 'smartHall', name: NAMES.rooms.smartHall, floor: '1F', anchor: { x: 6.4, z: 3.3 }, bounds: { minX: 4.8, maxX: 8.0, minZ: 2.0, maxZ: 5.8 } },
      { id: 'smartLiving', name: NAMES.rooms.smartLiving, floor: '1F', anchor: { x: 2.8, z: 2.8 }, bounds: { minX: 0.2, maxX: 4.8, minZ: 0.2, maxZ: 5.2 } },
      { id: 'smartKitchen', name: NAMES.rooms.smartKitchen, floor: '1F', anchor: { x: 3.7, z: 5.5 }, bounds: { minX: 0.2, maxX: 4.8, minZ: 5.2, maxZ: 9.2 } },
      { id: 'smartStudy', name: NAMES.rooms.smartStudy, floor: '1F', anchor: { x: 10.1, z: 2.4 }, bounds: { minX: 8.0, maxX: 12.6, minZ: 0.2, maxZ: 4.6 } },
      { id: 'homeLab', name: NAMES.rooms.homeLab, floor: '1F', anchor: { x: 10.5, z: 7.5 }, bounds: { minX: 8.8, maxX: 12.6, minZ: 5.8, maxZ: 10.4 } },
      { id: 'smartToilet', name: NAMES.rooms.smartToilet, floor: '1F', anchor: { x: 7.78, z: 6.5 }, bounds: { minX: 7.2, maxX: 8.75, minZ: 5.85, maxZ: 7.15 } },
      { id: 'smartWashroom', name: NAMES.rooms.smartWashroom, floor: '1F', anchor: { x: 7.78, z: 8.0 }, bounds: { minX: 7.2, maxX: 8.75, minZ: 7.25, maxZ: 8.75 } },
      { id: 'smartBathroom', name: NAMES.rooms.smartBathroom, floor: '1F', anchor: { x: 7.82, z: 9.35 }, bounds: { minX: 7.2, maxX: 8.75, minZ: 8.85, maxZ: 10.4 } },
      { id: 'smartLanding2F', name: NAMES.rooms.smartLanding2F, floor: '2F', anchor: { x: 6.8, z: 3.1 }, bounds: { minX: 4.8, maxX: 8.2, minZ: 0.2, maxZ: 10.4 } },
      { id: 'dekisugiRoom', name: NAMES.rooms.dekisugiRoom, floor: '2F', anchor: { x: 10.1, z: 2.8 }, bounds: { minX: 8.2, maxX: 12.6, minZ: 0.2, maxZ: 5.2 } },
      { id: 'smartParentsRoom', name: NAMES.rooms.smartParentsRoom, floor: '2F', anchor: { x: 9.45, z: 7.2 }, bounds: { minX: 8.2, maxX: 12.6, minZ: 5.2, maxZ: 10.4 } },
      { id: 'smartLibrary', name: NAMES.rooms.smartLibrary, floor: '2F', anchor: { x: 2.6, z: 3.1 }, bounds: { minX: 0.2, maxX: 4.8, minZ: 0.2, maxZ: 7.2 } },
      { id: 'smartStorage', name: NAMES.rooms.smartStorage, floor: '2F', anchor: { x: 2.8, z: 9.2 }, bounds: { minX: 0.2, maxX: 4.8, minZ: 7.2, maxZ: 10.4 } },
      { id: 'smartBalcony', name: NAMES.rooms.smartBalcony, floor: '2F', anchor: { x: 4.2, z: -0.9 }, bounds: { minX: 0.5, maxX: 6.9, minZ: -1.65, maxZ: 0.0 } },
      { id: 'smartBasement', name: NAMES.rooms.smartBasement, floor: 'BASEMENT', anchor: { x: 2.4, z: 7.4 }, bounds: { minX: 0.25, maxX: 5.85, minZ: 5.3, maxZ: 10.4 } },
      { id: 'smartAttic', name: NAMES.rooms.smartAttic, floor: 'ATTIC', anchor: { x: 7.6, z: 7.9 }, bounds: { minX: 5.85, maxX: 9.55, minZ: 6.25, maxZ: 9.55 } }
    );
  }

  private buildSmartDoors(): void {
    const doorWoodMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0xe6edf5, roughness: 0.45 }));
    const doorTrimMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.35, metalness: 0.5 }));
    const handleMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.25, metalness: 0.8 }));

    const addSmartDoor = (cfg: {
      id: string;
      label: string;
      floor: 'BASEMENT' | '1F' | '2F';
      axis: 'x' | 'z'; // 'x' = opening along Z at fixed X; 'z' = opening along X at fixed Z
      hingeX: number;
      hingeZ: number;
      width: number;
      height: number;
      baseY: number;
      openDir: 1 | -1;
      requiresLabKeypad?: boolean;
      initiallyLocked?: boolean;
    }) => {
      const pivot = new THREE.Group();
      pivot.position.set(cfg.hingeX, cfg.baseY, cfg.hingeZ);
      this.dynamicObjects.add(pivot);

      // Door leaf extends along local +X from hinge (0 -> width)
      const leaf = new THREE.Mesh(
        this.trackGeo(new THREE.BoxGeometry(cfg.width - 0.04, cfg.height - 0.04, 0.055)),
        doorWoodMat
      );
      leaf.position.set(cfg.width * 0.5, cfg.height * 0.5, 0);
      pivot.add(leaf);

      // Modern handle + Smart Lock LED bar on BOTH sides of leaf (green = open, red = locked)
      const ledMat = this.trackMat(
        new THREE.MeshBasicMaterial({ color: cfg.initiallyLocked ? 0xef4444 : 0x22c55e })
      );
      for (const side of [-1, 1]) {
        const handle = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.14, 0.035, 0.04)), handleMat);
        handle.position.set(cfg.width - 0.14, 1.02, side * 0.042);
        pivot.add(handle);
        const housing = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.08, 0.16, 0.025)), doorTrimMat);
        housing.position.set(cfg.width - 0.14, 1.24, side * 0.038);
        pivot.add(housing);
        const led = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.045, 0.045, 0.015)), ledMat);
        led.position.set(cfg.width - 0.14, 1.27, side * 0.052);
        pivot.add(led);
      }

      // IMPORTANT: axis==='x' (wall at fixed X, opening spans +Z) MUST use closedYaw = -Math.PI/2
      // because rotating local +X by -90 deg around Y maps +X -> +Z!
      const closedYaw = cfg.axis === 'x' ? -Math.PI * 0.5 : 0;
      const openYaw = closedYaw + cfg.openDir * (Math.PI * 0.48);
      pivot.rotation.y = closedYaw;
      this.scene.add(pivot);

      const cx = cfg.axis === 'x' ? cfg.hingeX : cfg.hingeX + cfg.width * 0.5;
      const cz = cfg.axis === 'x' ? cfg.hingeZ + cfg.width * 0.5 : cfg.hingeZ;
      const center = new THREE.Vector3(cx, cfg.baseY + 1.15, cz);

      const frameTrimMat = this.trackMat(
        new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.55 })
      );
      addDoorFrameTrim(this.scene, {
        axis: cfg.axis === 'x' ? 'z' : 'x',
        fixedCoord: cfg.axis === 'x' ? cfg.hingeX : cfg.hingeZ,
        wallThickness: 0.14,
        spanStart: cfg.axis === 'x' ? cfg.hingeZ : cfg.hingeX,
        spanEnd: (cfg.axis === 'x' ? cfg.hingeZ : cfg.hingeX) + cfg.width,
        yFloor: cfg.baseY,
        doorHeight: cfg.height,
        trimMat: frameTrimMat,
        trackGeo: (g) => this.trackGeo(g),
      });

      const closedBox: ColliderBox =
        cfg.axis === 'x'
          ? {
              minX: cfg.hingeX - 0.08,
              maxX: cfg.hingeX + 0.08,
              minY: cfg.baseY,
              maxY: cfg.baseY + cfg.height,
              minZ: cfg.hingeZ,
              maxZ: cfg.hingeZ + cfg.width,
            }
          : {
              minX: cfg.hingeX,
              maxX: cfg.hingeX + cfg.width,
              minY: cfg.baseY,
              maxY: cfg.baseY + cfg.height,
              minZ: cfg.hingeZ - 0.08,
              maxZ: cfg.hingeZ + 0.08,
            };

      this.doors.push({
        id: cfg.id,
        label: cfg.label,
        floor: cfg.floor,
        pivot,
        center,
        closedYaw,
        openYaw,
        isOpen: false,
        lerp: 0,
        smartLocked: Boolean(cfg.initiallyLocked),
        requiresLabKeypad: cfg.requiresLabKeypad,
        labKeypadUnlocked: cfg.requiresLabKeypad ? this.labKeypadUnlocked : true,
        rattleTimer: 0,
        ledMat,
        colliderIndex: -1,
        closedBox,
      });

      this.doorAuditDefs.push({
        id: cfg.id,
        name: cfg.label,
        floor: cfg.floor,
        axis: cfg.axis === 'x' ? 'z' : 'x',
        fixedCoord: cfg.axis === 'x' ? cfg.hingeX : cfg.hingeZ,
        spanStart: cfg.axis === 'x' ? cfg.hingeZ : cfg.hingeX,
        spanEnd: (cfg.axis === 'x' ? cfg.hingeZ : cfg.hingeX) + cfg.width,
      });
    };

    // 1F Smart Doors
    addSmartDoor({ id: 'h5_door_kitchen', label: 'Kitchen Smart Door', floor: '1F', axis: 'x', hingeX: 4.8, hingeZ: 4.6, width: 1.12, height: 2.2, baseY: Y_1F, openDir: 1 });
    addSmartDoor({ id: 'h5_door_study_west', label: 'Study Hall Door', floor: '1F', axis: 'x', hingeX: 8.0, hingeZ: 2.15, width: 1.12, height: 2.2, baseY: Y_1F, openDir: -1 });
    addSmartDoor({ id: 'h5_door_study_south', label: 'Study Corridor Door', floor: '1F', axis: 'z', hingeX: 9.2, hingeZ: 4.6, width: 1.12, height: 2.2, baseY: Y_1F, openDir: 1 });
    addSmartDoor({
      id: 'h5_door_lab',
      label: 'Home Lab Keypad Door',
      floor: '1F',
      axis: 'z',
      hingeX: 9.65,
      hingeZ: 5.8,
      width: 1.12,
      height: 2.2,
      baseY: Y_1F,
      openDir: -1,
      requiresLabKeypad: true,
      initiallyLocked: !this.labKeypadUnlocked,
    });
    addSmartDoor({ id: 'h5_door_toilet', label: 'Toilet Door', floor: '1F', axis: 'x', hingeX: 7.15, hingeZ: 5.95, width: 1.06, height: 2.15, baseY: Y_1F, openDir: 1 });
    addSmartDoor({ id: 'h5_door_washroom', label: 'Washroom Door', floor: '1F', axis: 'x', hingeX: 7.15, hingeZ: 7.35, width: 1.06, height: 2.15, baseY: Y_1F, openDir: 1 });
    addSmartDoor({ id: 'h5_door_bathroom', label: 'Bathroom Door', floor: '1F', axis: 'z', hingeX: 7.30, hingeZ: 8.8, width: 1.06, height: 2.15, baseY: Y_1F, openDir: -1 });
    addSmartDoor({ id: 'h5_door_basement', label: 'Basement Utility Door', floor: '1F', axis: 'x', hingeX: 5.95, hingeZ: 9.42, width: 1.06, height: 2.15, baseY: Y_1F, openDir: 1 });

    // 2F Smart Doors
    addSmartDoor({ id: 'h5_door_dekisugi', label: "Dekisugi's Room Door", floor: '2F', axis: 'x', hingeX: 8.2, hingeZ: 2.45, width: 1.1, height: 2.2, baseY: Y_2F, openDir: -1 });
    addSmartDoor({ id: 'h5_door_parents', label: "Parents' Room Door", floor: '2F', axis: 'x', hingeX: 8.2, hingeZ: 6.45, width: 1.1, height: 2.2, baseY: Y_2F, openDir: -1 });
    addSmartDoor({ id: 'h5_door_library', label: 'Library Door', floor: '2F', axis: 'x', hingeX: 4.8, hingeZ: 2.45, width: 1.12, height: 2.2, baseY: Y_2F, openDir: 1 });
    addSmartDoor({ id: 'h5_door_storage', label: 'Walk-in Storage Door', floor: '2F', axis: 'x', hingeX: 4.8, hingeZ: 9.42, width: 1.08, height: 2.15, baseY: Y_2F, openDir: 1 });
    addSmartDoor({ id: 'h5_door_balcony_lib', label: 'Library Balcony Door', floor: '2F', axis: 'z', hingeX: 1.85, hingeZ: 0.0, width: 1.16, height: 2.2, baseY: Y_2F, openDir: 1 });
    addSmartDoor({ id: 'h5_door_balcony_hall', label: 'Hall Balcony Door', floor: '2F', axis: 'z', hingeX: 5.4, hingeZ: 0.0, width: 1.16, height: 2.2, baseY: Y_2F, openDir: 1 });

    // Also audit the wide Living <-> Hall arch
    this.doorAuditDefs.push({
      id: 'h5_arch_living',
      name: 'Living-Hall Archway',
      floor: '1F',
      axis: 'z',
      fixedCoord: 4.8,
      spanStart: 2.1,
      spanEnd: 3.65,
    });
  }

  private buildLightsAndMotionSensors(): void {
    const addRoomLight = (cfg: {
      id: string;
      roomId: string;
      label: string;
      floor: 'BASEMENT' | '1F' | '2F' | 'ATTIC';
      x: number;
      y: number;
      z: number;
      bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
      isMotionControlled?: boolean;
      sensorId?: string;
      defaultOn?: boolean;
    }) => {
      const bulbMat = this.trackMat(
        new THREE.MeshStandardMaterial({
          color: 0xe8eff6,
          emissive: 0xd9e8f6,
          emissiveIntensity: cfg.defaultOn ? 0.38 : 0,
          roughness: 0.42,
        })
      );
      const fixture = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.24, 0.24, 0.06, 12)), bulbMat);
      fixture.position.set(cfg.x, cfg.y, cfg.z);
      this.dynamicObjects.add(fixture);
      this.scene.add(fixture);

      const poolMat = this.trackMat(
        new THREE.MeshBasicMaterial({
          color: 0xe4eef8,
          transparent: true,
          opacity: cfg.defaultOn ? 0.045 : 0,
          depthWrite: false,
        })
      );
      const floorY = cfg.floor === 'BASEMENT' ? Y_B : cfg.floor === '2F' ? Y_2F : cfg.floor === 'ATTIC' ? Y_ATTIC : Y_1F;
      const pool = new THREE.Mesh(this.trackGeo(new THREE.CircleGeometry(1.4, 14)), poolMat);
      pool.rotation.x = -Math.PI / 2;
      pool.position.set(cfg.x, floorY + 0.012, cfg.z);
      this.dynamicObjects.add(pool);
      this.scene.add(pool);

      this.roomLights.push({
        id: cfg.id,
        roomId: cfg.roomId,
        label: cfg.label,
        floor: cfg.floor,
        pos: new THREE.Vector3(cfg.x, cfg.y - 0.15, cfg.z),
        bounds: cfg.bounds,
        color: 0xecf3fb,
        dayIntensity: 1.38,
        nightIntensity: 2.05,
        distance: 9.2,
        isOn: Boolean(cfg.defaultOn),
        isMotionControlled: Boolean(cfg.isMotionControlled),
        sensorId: cfg.sensorId,
        motionTimerSec: cfg.defaultOn && cfg.isMotionControlled ? 8 : 0,
        bulbMat,
        poolMat,
      });
    };

    // Motion-controlled zones (Hall, Stairs, Kitchen) — Task 9C!
    addRoomLight({ id: 'h5_lamp_hall', roomId: 'smartHall', label: 'Central Hall (Motion)', floor: '1F', x: 6.4, y: Y_1F + 2.88, z: 3.4, bounds: { minX: 4.8, maxX: 8.8, minZ: 1.9, maxZ: 5.8 }, isMotionControlled: true, sensorId: 'h5_sensor_hall', defaultOn: false });
    addRoomLight({ id: 'h5_lamp_stairs', roomId: 'smartLanding2F', label: 'Stairs & 2F Landing (Motion)', floor: '2F', x: 6.6, y: Y_2F + 2.78, z: 7.4, bounds: { minX: 4.8, maxX: 8.2, minZ: 5.2, maxZ: 10.6 }, isMotionControlled: true, sensorId: 'h5_sensor_stairs', defaultOn: false });
    addRoomLight({ id: 'h5_lamp_kitchen', roomId: 'smartKitchen', label: 'Smart Kitchen (Motion)', floor: '1F', x: 2.4, y: Y_1F + 2.88, z: 7.2, bounds: { minX: 0, maxX: 4.8, minZ: 5.0, maxZ: 10.6 }, isMotionControlled: true, sensorId: 'h5_sensor_kitchen', defaultOn: false });

    // Standard smart-controlled rooms
    addRoomLight({ id: 'h5_lamp_genkan', roomId: 'smartGenkan', label: 'Genkan', floor: '1F', x: 6.4, y: Y_1F + 2.88, z: 1.0, bounds: { minX: 4.8, maxX: 8.0, minZ: 0, maxZ: 2.0 }, defaultOn: true });
    addRoomLight({ id: 'h5_lamp_living', roomId: 'smartLiving', label: 'Living Room', floor: '1F', x: 2.4, y: Y_1F + 2.88, z: 2.6, bounds: { minX: 0, maxX: 4.8, minZ: 0, maxZ: 5.2 }, defaultOn: true });
    addRoomLight({ id: 'h5_lamp_study', roomId: 'smartStudy', label: 'Study', floor: '1F', x: 10.4, y: Y_1F + 2.88, z: 2.3, bounds: { minX: 8.0, maxX: 12.8, minZ: 0, maxZ: 4.6 }, defaultOn: true });
    addRoomLight({ id: 'h5_lamp_lab', roomId: 'homeLab', label: 'Home Lab', floor: '1F', x: 10.8, y: Y_1F + 2.88, z: 8.2, bounds: { minX: 8.8, maxX: 12.8, minZ: 5.8, maxZ: 10.6 }, defaultOn: true });
    addRoomLight({ id: 'h5_lamp_wet', roomId: 'smartWashroom', label: 'Wet Rooms', floor: '1F', x: 7.95, y: Y_1F + 2.88, z: 8.0, bounds: { minX: 7.15, maxX: 8.8, minZ: 5.8, maxZ: 10.6 }, defaultOn: false });
    addRoomLight({ id: 'h5_lamp_dekisugi', roomId: 'dekisugiRoom', label: "Dekisugi's Room", floor: '2F', x: 10.4, y: Y_2F + 2.78, z: 2.6, bounds: { minX: 8.2, maxX: 12.8, minZ: 0, maxZ: 5.2 }, defaultOn: true });
    addRoomLight({ id: 'h5_lamp_parents', roomId: 'smartParentsRoom', label: "Parents' Room", floor: '2F', x: 10.4, y: Y_2F + 2.78, z: 7.9, bounds: { minX: 8.2, maxX: 12.8, minZ: 5.2, maxZ: 10.6 }, defaultOn: false });
    addRoomLight({ id: 'h5_lamp_library', roomId: 'smartLibrary', label: 'Library', floor: '2F', x: 2.4, y: Y_2F + 2.78, z: 3.4, bounds: { minX: 0, maxX: 4.8, minZ: 0, maxZ: 7.2 }, defaultOn: true });
    addRoomLight({ id: 'h5_lamp_basement', roomId: 'smartBasement', label: 'Basement Utility', floor: 'BASEMENT', x: 3.0, y: Y_B + 2.58, z: 7.4, bounds: { minX: 0.15, maxX: 6.0, minZ: 5.2, maxZ: 10.6 }, defaultOn: true });

    // Physical Unscrewable Wall Motion Sensors (3 s hold to disable!)
    const housingMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.4 }));
    const domeMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.25 }));

    const addSensor = (id: string, label: string, lampId: string, roomId: string, x: number, y: number, z: number) => {
      const grp = new THREE.Group();
      grp.position.set(x, y, z);
      this.dynamicObjects.add(grp);
      grp.add(new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.14, 0.18, 0.08)), housingMat));
      const dome = new THREE.Mesh(this.trackGeo(new THREE.SphereGeometry(0.05, 8, 8)), domeMat);
      dome.position.set(0, -0.02, 0.04);
      grp.add(dome);
      const ledMat = this.trackMat(new THREE.MeshBasicMaterial({ color: 0xfacc15 }));
      const led = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.03, 0.03, 0.02)), ledMat);
      led.position.set(0, 0.05, 0.042);
      grp.add(led);
      this.scene.add(grp);
      this.motionSensors.push({ id, label, lampId, roomId, pos: new THREE.Vector3(x, y, z), mesh: grp, ledMat, disabled: false });
    };

    addSensor('h5_sensor_hall', 'Hall Motion Sensor', 'h5_lamp_hall', 'smartHall', 7.86, Y_1F + 1.85, 3.65);
    addSensor('h5_sensor_kitchen', 'Kitchen Motion Sensor', 'h5_lamp_kitchen', 'smartKitchen', 4.66, Y_1F + 1.85, 6.25);
    addSensor('h5_sensor_stairs', 'Stairs Motion Sensor', 'h5_lamp_stairs', 'smartLanding2F', 8.06, Y_2F + 1.85, 8.25);
  }

  private buildWallSwitches(): void {
    const plateMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35 }));
    const rockerMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.3 }));

    for (const cfg of HOUSE5_WALL_SWITCH_CONFIGS) {
      const grp = new THREE.Group();
      grp.position.set(cfg.position.x, cfg.position.y, cfg.position.z);
      const normal = new THREE.Vector3(cfg.normal.x, cfg.normal.y, cfg.normal.z).normalize();
      const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal);
      grp.quaternion.copy(quat);

      const plate = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.09, 0.14, 0.014)), plateMat);
      grp.add(plate);
      const rocker = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.04, 0.06, 0.02)), rockerMat);
      rocker.position.set(0, 0, 0.008);
      grp.add(rocker);
      this.dynamicObjects.add(grp);
      this.scene.add(grp);

      this.wallSwitches.push({
        id: cfg.id,
        roomId: cfg.roomId,
        wallId: cfg.wallId,
        lampId: cfg.lampId,
        label: cfg.label,
        floor: cfg.floor,
        worldPos: new THREE.Vector3(cfg.position.x, cfg.position.y, cfg.position.z),
        normal,
        plateObj: grp,
        rocker,
        validationStatus: 'OK',
        wallDistM: 0.01,
      });
    }
  }

  private buildFurnitureAndPuzzles(): void {
    const slateMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.45 }));
    const whiteCabMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0xf4f7fb, roughness: 0.38 }));
    const counterTopMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.28 }));
    const darkWoodMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0x5c4230, roughness: 0.58 }));
    const goldMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.25, metalness: 0.8 }));
    const steelMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.32, metalness: 0.72 }));
    const glassMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0x67e8f9, transparent: true, opacity: 0.42, roughness: 0.1 }));
    const waterMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0x0ea5e9, transparent: true, opacity: 0.52, roughness: 0.15 }));
    const accentBlueMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.35 }));
    const redMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.4 }));
    const greenMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.4 }));

    // ---- GENKAN: Intercom Screen + Shoe Bench ----
    this.addBox(this.scene, 0.32, 0.26, 0.05, 7.65, Y_1F + 1.45, 0.14, slateMat);
    const interScreenMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        map: this.textures.intercomScreen ?? undefined,
        color: 0xffffff,
        emissive: 0x1d4ed8,
        emissiveIntensity: 0.35,
      })
    );
    this.addBox(this.scene, 0.26, 0.18, 0.02, 7.65, Y_1F + 1.46, 0.17, interScreenMat);
    this.addBox(this.scene, 1.0, 0.46, 0.38, 5.42, Y_1F + 0.23, 0.45, whiteCabMat, true, false);

    // ---- CENTRAL HALL: WALL SMART PANEL (PIN 4827) + CERTIFICATES WALL ----
    this.addBox(this.scene, 0.06, 0.34, 0.46, 7.88, Y_1F + 1.44, 1.72, slateMat);
    const panelScreenMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        map: this.textures.smartPanelScreen ?? undefined,
        color: 0xffffff,
        emissive: 0x0284c7,
        emissiveIntensity: 0.42,
      })
    );
    this.smartPanelMesh = this.addBox(this.scene, 0.02, 0.28, 0.4, 7.84, Y_1F + 1.44, 1.72, panelScreenMat);
    this.dynamicObjects.add(this.smartPanelMesh);

    // Certificates Wall along Hall East (above waist height, zero walk obstruction)
    const certMat = this.trackMat(
      new THREE.MeshStandardMaterial({ map: this.textures.certificatesWall ?? undefined, color: 0xffffff, roughness: 0.5 })
    );
    this.addBox(this.scene, 0.03, 0.72, 1.35, 7.9, Y_1F + 1.78, 3.92, certMat);

    // Helper to place a standardized FurnitureKit piece cleanly on its floor with tight collider
    const placeKit = (
      kind: FurnitureKind,
      x: number,
      floorY: number,
      z: number,
      rotY: number,
      roomId: string,
      opts: {
        primaryColor?: number;
        secondaryColor?: number;
        accentColor?: number;
        woodColor?: number;
        metalColor?: number;
        addCollider?: boolean;
      } = {}
    ) => {
      const f = buildFurniture(kind, {
        ...opts,
        floorY,
        roomId,
        expectedFacingYaw: rotY,
      });
      f.position.set(x, floorY, z);
      f.rotation.y = rotY;
      this.furnitureRoot.add(f);
      if (opts.addCollider !== false) {
        this.staticColliders.push(computeFurnitureCollider(f, 0.02));
      }
      return f;
    };

    // ---- 1F LIVING ROOM: TV with Stand, Aquarium (Part 4), Grandfather Clock, Smart Speaker, Sofa, Lamp ----
    // TV with Stand flush 0.02 m from West wall (x=0.07 + 0.20 + 0.02 = 0.29), facing +X into Living Room
    placeKit('tv_with_stand', 0.29, Y_1F, 1.32, Math.PI / 2, 'smartLiving', {
      woodColor: 0x475569,
      secondaryColor: 0x334155,
    });

    // Glass Aquarium (x = 0.45, z = 4.0) with Filter Compartment Hatch -> Part 4 (Hex Key)
    this.addBox(this.scene, 0.62, 0.76, 1.35, 0.45, Y_1F + 0.38, 4.0, whiteCabMat, true, false);
    this.addBox(this.scene, 0.54, 0.62, 1.25, 0.45, Y_1F + 1.07, 4.0, glassMat);
    this.addBox(this.scene, 0.48, 0.5, 1.18, 0.45, Y_1F + 1.02, 4.0, waterMat);
    // Filter hatch on top of aquarium
    this.aquariumHatchPivot.position.set(0.22, Y_1F + 1.39, 4.0);
    this.dynamicObjects.add(this.aquariumHatchPivot);
    const hatchLid = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.46, 0.05, 0.62)), slateMat);
    hatchLid.position.set(0.23, 0.025, 0);
    this.aquariumHatchPivot.add(hatchLid);
    if (this.aquariumHatchOpen) this.aquariumHatchPivot.rotation.z = 1.2;
    this.scene.add(this.aquariumHatchPivot);

    // Modern 3-Cushion Sofa facing the West TV Wall (-X), with >= 1.1 m walkways all around!
    placeKit('sofa', 2.65, Y_1F, 1.32, -Math.PI / 2, 'smartLiving', {
      primaryColor: 0xe6dfd3,
      accentColor: 0xc2b8a8,
      secondaryColor: 0x3b4859,
    });
    // Low Coffee Table cleanly between TV and Sofa (0.95m walkways around)
    placeKit('low_table', 1.45, Y_1F, 1.32, Math.PI / 2, 'smartLiving', {
      woodColor: 0x9c7b57,
      secondaryColor: 0x5c4632,
      addCollider: false,
    });
    // Floor Lamp in NE living room corner
    placeKit('lamp', 3.45, Y_1F, 0.42, 0, 'smartLiving', {
      secondaryColor: 0x334155,
      addCollider: false,
    });

    // Grandfather Clock (x = 4.38, z = 0.65) with swinging brass pendulum!
    this.addBox(this.scene, 0.5, 2.15, 0.44, 4.42, Y_1F + 1.075, 0.65, darkWoodMat, true, true);
    const dial = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.16, 0.16, 0.03, 14)), whiteCabMat);
    dial.rotation.z = Math.PI / 2;
    dial.position.set(4.16, Y_1F + 1.72, 0.65);
    this.scene.add(dial);
    this.pendulumPivot.position.set(4.16, Y_1F + 1.38, 0.65);
    this.dynamicObjects.add(this.pendulumPivot);
    const pRod = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.02, 0.62, 0.02)), goldMat);
    pRod.position.set(0, -0.31, 0);
    this.pendulumPivot.add(pRod);
    const pBob = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.08, 0.08, 0.03, 12)), goldMat);
    pBob.rotation.z = Math.PI / 2;
    pBob.position.set(0, -0.62, 0);
    this.pendulumPivot.add(pBob);
    this.scene.add(this.pendulumPivot);

    // Smart Speaker Cylinder on sleek console stand (x = 4.44, z = 1.65)
    this.addBox(this.scene, 0.36, 0.78, 0.44, 4.48, Y_1F + 0.39, 1.65, whiteCabMat, true, false);
    const speakerBody = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.09, 0.09, 0.24, 12)), slateMat);
    speakerBody.position.set(4.46, Y_1F + 0.9, 1.65);
    this.scene.add(speakerBody);
    this.smartSpeakerLedMat = this.trackMat(
      new THREE.MeshBasicMaterial({ color: this.speakerChimeEnabled ? 0x38bdf8 : 0x475569 })
    );
    const speakerRing = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.092, 0.092, 0.025, 12)), this.smartSpeakerLedMat);
    speakerRing.position.set(4.46, Y_1F + 1.01, 1.65);
    this.dynamicObjects.add(speakerRing);
    this.scene.add(speakerRing);

    // ---- 1F KITCHEN: Fridge, Sink Unit, Stove, Counter (West wall flush 0.02 m), Dining Table & 2 Chairs ----
    placeKit('fridge', 0.42, Y_1F, 5.58, Math.PI / 2, 'smartKitchen');
    placeKit('sink_unit', 0.39, Y_1F, 6.55, Math.PI / 2, 'smartKitchen');
    placeKit('stove', 0.37, Y_1F, 7.52, Math.PI / 2, 'smartKitchen');
    placeKit('counter', 0.39, Y_1F, 8.5, Math.PI / 2, 'smartKitchen');

    // Kitchen Drawer holding Hex Key (slides +X when opened)
    this.kitchenDrawerMesh.position.set(0.62, Y_1F + 0.68, 6.4);
    this.dynamicObjects.add(this.kitchenDrawerMesh);
    this.kitchenDrawerMesh.add(new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.32, 0.16, 0.54)), whiteCabMat));
    this.scene.add(this.kitchenDrawerMesh);
    this.hexKeyMesh = this.buildSmallKeyVisual(0x94a3b8);
    this.hexKeyMesh.position.set(0.82, Y_1F + 0.72, 6.4);
    this.hexKeyMesh.visible = this.kitchenDrawerOpened && !this.keysOwned.has('hex_key');
    this.dynamicObjects.add(this.hexKeyMesh);
    this.scene.add(this.hexKeyMesh);

    // Smart-Locked Kitchen Cabinet (West wall at z = 7.75, opens after Smart Panel PIN -> Part 1!)
    this.addBox(this.scene, 0.42, 0.72, 0.78, 0.36, Y_1F + 1.62, 7.75, whiteCabMat);
    this.kitchenCabinetDoorPivot.position.set(0.57, Y_1F + 1.62, 7.38);
    this.dynamicObjects.add(this.kitchenCabinetDoorPivot);
    const kDoor = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.04, 0.68, 0.74)), accentBlueMat);
    kDoor.position.set(0, 0, 0.37);
    this.kitchenCabinetDoorPivot.add(kDoor);
    if (this.kitchenCabinetOpen) this.kitchenCabinetDoorPivot.rotation.y = -1.45;
    this.scene.add(this.kitchenCabinetDoorPivot);

    // Dining Table & 2 Facing Chairs (centered cleanly with >1.0 m walkways all around!)
    placeKit('dining_table', 2.85, Y_1F, 7.15, Math.PI / 2, 'smartKitchen', {
      woodColor: 0xb99164,
      secondaryColor: 0x5c4632,
    });
    placeKit('chair', 2.08, Y_1F, 7.15, Math.PI / 2, 'smartKitchen', {
      woodColor: 0xb99164,
      secondaryColor: 0x5c4632,
      primaryColor: 0xdbe4ef,
      addCollider: false,
    });
    placeKit('chair', 3.62, Y_1F, 7.15, -Math.PI / 2, 'smartKitchen', {
      woodColor: 0xb99164,
      secondaryColor: 0x5c4632,
      primaryColor: 0xdbe4ef,
      addCollider: false,
    });

    // Garage-Side Utility Bin (in rear kitchen garden-door alcove x = 2.42, z = 9.75 -> holds fuse_b!)
    this.addBox(this.scene, 0.46, 0.58, 0.46, 2.42, Y_1F + 0.29, 9.75, slateMat, true, false);
    this.fuseBMesh = this.buildFuseVisual(0xf59e0b);
    this.fuseBMesh.position.set(2.42, Y_1F + 0.62, 9.75);
    this.fuseBMesh.visible = !this.keysOwned.has('fuse_b');
    this.dynamicObjects.add(this.fuseBMesh);
    this.scene.add(this.fuseBMesh);

    // ---- 1F STUDY: Executive Desk + Chair (Exam Math 98), Bookshelf, Trophy Wall (Lab Code 7319), Keypad Safe (294 -> Part 5), Circuit Board ----
    placeKit('desk', 11.45, Y_1F, 0.88, 0, 'smartStudy', {
      woodColor: 0x7a593d,
      secondaryColor: 0x453121,
    });
    placeKit('chair', 11.45, Y_1F, 1.54, Math.PI, 'smartStudy', {
      woodColor: 0x7a593d,
      secondaryColor: 0x453121,
      primaryColor: 0x3b4d63,
      addCollider: false,
    });
    // Readable Exam Paper #1 (Math: 98) on Study desk
    const exam1Mat = this.trackMat(
      new THREE.MeshStandardMaterial({ map: this.textures.examMath ?? undefined, color: 0xffffff })
    );
    const exam1 = this.addBox(this.scene, 0.28, 0.015, 0.36, 11.12, Y_1F + 0.73, 0.88, exam1Mat);
    exam1.rotation.y = 0.18;

    // Robot Circuit Board sitting on Study desk right side
    this.robotCircuitMesh = this.buildSmallModuleVisual(0x22c55e);
    this.robotCircuitMesh.position.set(11.78, Y_1F + 0.76, 0.84);
    this.robotCircuitMesh.visible = !this.keysOwned.has('robot_circuit') && !this.robotInstalledParts.has('robot_circuit');
    this.dynamicObjects.add(this.robotCircuitMesh);
    this.scene.add(this.robotCircuitMesh);

    // Study Bookshelf flush 0.02 m against East wall (x = 12.73 - 0.15 - 0.02 = 12.56, z = 2.55)
    placeKit('bookshelf', 12.56, Y_1F, 2.55, -Math.PI / 2, 'smartStudy', {
      woodColor: 0x5c4632,
      secondaryColor: 0x334155,
    });

    // Trophy Shelf along South Study wall (x = 11.55, z = 4.28) with Largest Trophy hiding Lab Code 7319!
    this.addBox(this.scene, 1.65, 0.92, 0.42, 11.55, Y_1F + 0.46, 4.28, darkWoodMat, true, false);
    for (const tx of [11.0, 12.05]) {
      const smallCup = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.08, 0.05, 0.24, 10)), goldMat);
      smallCup.position.set(tx, Y_1F + 1.06, 4.28);
      this.scene.add(smallCup);
    }
    this.trophyMesh.position.set(11.55, Y_1F + 0.94, 4.28);
    this.dynamicObjects.add(this.trophyMesh);
    const bigBase = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.22, 0.12, 0.22)), slateMat);
    bigBase.position.y = 0.06;
    this.trophyMesh.add(bigBase);
    const bigCup = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.14, 0.07, 0.34, 12)), goldMat);
    bigCup.position.y = 0.28;
    this.trophyMesh.add(bigCup);
    if (this.trophyLifted) {
      this.trophyMesh.position.x += 0.26;
      this.trophyMesh.rotation.y = 0.45;
    }
    this.scene.add(this.trophyMesh);

    // Study Keypad Safe (x = 8.48, z = 0.52 -> code 294 -> Part 5!)
    this.addBox(this.scene, 0.56, 0.62, 0.52, 8.48, Y_1F + 0.31, 0.52, slateMat, true, false);
    this.safeDoorPivot.position.set(8.22, Y_1F + 0.31, 0.78);
    this.dynamicObjects.add(this.safeDoorPivot);
    const safeDoor = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.5, 0.52, 0.05)), steelMat);
    safeDoor.position.set(0.25, 0, 0);
    this.safeDoorPivot.add(safeDoor);
    if (this.studySafeUnlocked) this.safeDoorPivot.rotation.y = -1.5;
    this.scene.add(this.safeDoorPivot);

    // ---- 1F HOME LAB (x: 8.8..12.8, z: 5.8..10.6): Counters + Lab Sink, Microscope, Centrifuge, Rocket Stand (Part 2), Robot Kit (Part 3), fuse_a ----
    placeKit('counter', 12.41, Y_1F, 6.95, -Math.PI / 2, 'homeLab');
    placeKit('counter', 12.41, Y_1F, 8.22, -Math.PI / 2, 'homeLab');
    placeKit('sink_unit', 12.41, Y_1F, 9.5, -Math.PI / 2, 'homeLab');
    // Microscope
    this.addBox(this.scene, 0.16, 0.06, 0.2, 12.32, Y_1F + 0.88, 6.75, slateMat);
    this.addBox(this.scene, 0.05, 0.28, 0.05, 12.36, Y_1F + 1.03, 6.75, steelMat);
    // Centrifuge
    const cent = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.18, 0.2, 0.22, 12)), whiteCabMat);
    cent.position.set(12.35, Y_1F + 0.96, 7.38);
    this.scene.add(cent);

    // Robot Kit Assembly Station on Lab Counter (z = 8.45 -> Part 3!)
    this.addBox(this.scene, 0.44, 0.04, 0.62, 12.35, Y_1F + 0.87, 8.35, accentBlueMat);
    this.robotAssembledVisual.position.set(12.35, Y_1F + 0.89, 8.35);
    this.dynamicObjects.add(this.robotAssembledVisual);
    const rTorso = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.24, 0.3, 0.2)), whiteCabMat);
    rTorso.position.y = 0.18;
    this.robotAssembledVisual.add(rTorso);
    const rHead = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.2, 0.18, 0.18)), accentBlueMat);
    rHead.position.y = 0.42;
    this.robotAssembledVisual.add(rHead);
    this.robotAssembledVisual.visible = this.robotAssembled;
    this.scene.add(this.robotAssembledVisual);

    // Model Rocket Stand on South Lab Counter (x = 10.6, z = 10.21 -> Part 2!)
    placeKit('counter', 10.6, Y_1F, 10.21, Math.PI, 'homeLab');
    const rocketBody = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.08, 0.11, 0.78, 12)), whiteCabMat);
    rocketBody.position.set(10.6, Y_1F + 1.24, 10.21);
    this.scene.add(rocketBody);
    const rocketCone = new THREE.Mesh(this.trackGeo(new THREE.ConeGeometry(0.085, 0.24, 12)), redMat);
    rocketCone.position.set(10.6, Y_1F + 1.74, 10.21);
    this.scene.add(rocketCone);

    // 15A Fuse (fuse_a) on Lab sink counter
    this.fuseAMesh = this.buildFuseVisual(0x38bdf8);
    this.fuseAMesh.position.set(12.35, Y_1F + 0.89, 9.15);
    this.fuseAMesh.visible = !this.keysOwned.has('fuse_a');
    this.dynamicObjects.add(this.fuseAMesh);
    this.scene.add(this.fuseAMesh);

    // ---- 1F WET ROOMS: Multi-part Toilet, Bathroom Sink, Deep Bathtub ----
    placeKit('toilet', 8.36, Y_1F, 6.45, -Math.PI / 2, 'smartBathroom', { addCollider: false });
    placeKit('bathroom_sink', 8.48, Y_1F, 7.9, -Math.PI / 2, 'smartBathroom');
    placeKit('bathtub', 7.98, Y_1F, 10.13, Math.PI, 'smartBathroom', { addCollider: false });

    // ---- 2F DEKISUGI'S ROOM (x: 8.2..12.8, z: 0..5.2): Desk + Chair + Locked Drawer (PIN Note), Timetable, Medal Bookshelf, Single Bed ----
    placeKit('desk', 11.0, Y_2F, 0.42, 0, 'dekisugiRoom', {
      woodColor: 0xc29e74,
      secondaryColor: 0x475569,
    });
    placeKit('chair', 11.0, Y_2F, 1.08, Math.PI, 'dekisugiRoom', {
      woodColor: 0xc29e74,
      secondaryColor: 0x475569,
      primaryColor: 0x38bdf8,
      addCollider: false,
    });
    // Locked desk drawer front visual
    this.dekisugiDrawerMesh.position.set(11.37, Y_2F + 0.55, 0.72);
    this.dynamicObjects.add(this.dekisugiDrawerMesh);
    this.dekisugiDrawerMesh.add(new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.36, 0.16, 0.06)), accentBlueMat));
    if (this.dekisugiDrawerUnlocked) this.dekisugiDrawerMesh.position.z += 0.24;
    this.scene.add(this.dekisugiDrawerMesh);

    // Timetable on North Wall above desk
    const ttMat = this.trackMat(
      new THREE.MeshStandardMaterial({ map: this.textures.timetable ?? undefined, color: 0xffffff })
    );
    this.addBox(this.scene, 1.05, 0.76, 0.03, 11.0, Y_2F + 1.56, 0.14, ttMat);

    // Medal Bookshelf along East wall (x = 12.56, z = 2.35) -> holds Desk Drawer Key & Science 100 exam!
    placeKit('bookshelf', 12.56, Y_2F, 2.35, -Math.PI / 2, 'dekisugiRoom', {
      woodColor: 0xe2e8f0,
      secondaryColor: 0x64748b,
    });
    for (let i = 0; i < 4; i++) {
      const medal = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.055, 0.055, 0.02, 10)), goldMat);
      medal.rotation.z = Math.PI / 2;
      medal.position.set(12.39, Y_2F + 1.24, 2.02 + i * 0.22);
      this.scene.add(medal);
    }
    this.drawerKeyMesh = this.buildSmallKeyVisual(0xfacc15);
    this.drawerKeyMesh.position.set(12.42, Y_2F + 1.09, 2.66);
    this.drawerKeyMesh.visible = !this.keysOwned.has('dekisugi_drawer_key');
    this.dynamicObjects.add(this.drawerKeyMesh);
    this.scene.add(this.drawerKeyMesh);

    const exam2Mat = this.trackMat(
      new THREE.MeshStandardMaterial({ map: this.textures.examScience ?? undefined, color: 0xffffff })
    );
    this.addBox(this.scene, 0.26, 0.015, 0.34, 12.45, Y_2F + 1.07, 2.15, exam2Mat);

    // Dekisugi's Single Bed (SE corner, flush 0.02 m from walls -> Hide #9 Under Bed)
    placeKit('bed', 11.68, Y_2F, 4.6, -Math.PI / 2, 'dekisugiRoom', {
      woodColor: 0xc29e74,
      secondaryColor: 0x475569,
      accentColor: 0x2563eb,
    });

    // ---- 2F PARENTS' ROOM (x: 8.2..12.8, z: 5.2..10.6): Bed, Armchair, Lamp, Parents' Wardrobe (Hide #1) ----
    placeKit('bed', 11.68, Y_2F, 7.25, -Math.PI / 2, 'smartParentsRoom', {
      woodColor: 0x6e4e35,
      secondaryColor: 0x453121,
      accentColor: 0x475569,
    });
    placeKit('lamp', 12.36, Y_2F, 8.38, -Math.PI / 2, 'smartParentsRoom', {
      secondaryColor: 0x453121,
      addCollider: false,
    });
    placeKit('armchair', 11.95, Y_2F, 10.06, Math.PI, 'smartParentsRoom', {
      primaryColor: 0xd9cfc1,
      accentColor: 0x8b7e6d,
      secondaryColor: 0x453121,
    });
    // Parents' Wardrobe (South wall x = 9.35, z = 10.26 -> Hide #1)
    placeKit('wardrobe', 9.35, Y_2F, 10.26, Math.PI, 'smartParentsRoom', {
      woodColor: 0x475569,
      secondaryColor: 0x334155,
    });

    // ---- 2F LIBRARY (x: 0..4.8, z: 0..7.2): 3 Bookshelves, Sliding Ladder, Star Chart, Reading Table + Chair, Robot Arm, fuse_c, Exam History 96 ----
    for (const sz of [1.45, 3.6, 5.75]) {
      placeKit('bookshelf', 0.24, Y_2F, sz, Math.PI / 2, 'smartLibrary', {
        woodColor: 0x475569,
        secondaryColor: 0x1e293b,
      });
    }
    // Sliding Library Ladder rail & ladder (south-west shelf -> Hide #4 Behind Ladder Shelf!)
    this.addBox(this.scene, 0.06, 0.06, 5.8, 0.56, Y_2F + 1.82, 3.6, steelMat);
    this.addBox(this.scene, 0.06, 1.82, 0.06, 0.68, Y_2F + 0.91, 5.45, darkWoodMat);
    this.addBox(this.scene, 0.06, 1.82, 0.06, 0.68, Y_2F + 0.91, 5.95, darkWoodMat);

    // Library Star Chart poster on South Library Wall (z = 7.06, x = 2.6)
    const chartMat = this.trackMat(
      new THREE.MeshStandardMaterial({ map: this.textures.starChart ?? undefined, color: 0xffffff, emissive: 0x0c2448, emissiveIntensity: 0.3 })
    );
    this.addBox(this.scene, 1.35, 0.96, 0.04, 2.6, Y_2F + 1.55, 7.06, chartMat);

    // Library Reading Table & Chair (against East wall x = 4.28, z = 5.45, clear of center!)
    placeKit('dining_table', 4.28, Y_2F, 5.45, -Math.PI / 2, 'smartLibrary', {
      woodColor: 0x7c583c,
      secondaryColor: 0x453121,
    });
    placeKit('chair', 3.52, Y_2F, 5.45, Math.PI / 2, 'smartLibrary', {
      woodColor: 0x7c583c,
      secondaryColor: 0x453121,
      primaryColor: 0x475569,
      addCollider: false,
    });
    // Readable Exam Paper #3 (History: 96)
    const exam3Mat = this.trackMat(
      new THREE.MeshStandardMaterial({ map: this.textures.examHistory ?? undefined, color: 0xffffff })
    );
    this.addBox(this.scene, 0.28, 0.015, 0.36, 4.18, Y_2F + 0.73, 5.15, exam3Mat);
    // Robot Arm on Library table
    this.robotArmMesh = this.buildSmallModuleVisual(0x38bdf8);
    this.robotArmMesh.position.set(4.22, Y_2F + 0.76, 5.88);
    this.robotArmMesh.visible = !this.keysOwned.has('robot_arm') && !this.robotInstalledParts.has('robot_arm');
    this.dynamicObjects.add(this.robotArmMesh);
    this.scene.add(this.robotArmMesh);
    // 30A Fuse (fuse_c) tucked in Library drawer tray on South wall
    this.addBox(this.scene, 0.76, 0.68, 0.44, 2.6, Y_2F + 0.34, 6.82, whiteCabMat, true, false);
    this.fuseCMesh = this.buildFuseVisual(0xef4444);
    this.fuseCMesh.position.set(2.6, Y_2F + 0.72, 6.82);
    this.fuseCMesh.visible = !this.keysOwned.has('fuse_c');
    this.dynamicObjects.add(this.fuseCMesh);
    this.scene.add(this.fuseCMesh);

    // ---- 2F WALK-IN STORAGE (x: 0..4.8, z: 7.2..10.6): 2 Wardrobes + Low Storage Table ----
    placeKit('wardrobe', 0.34, Y_2F, 8.15, Math.PI / 2, 'smartLibrary', {
      woodColor: 0x64748b,
      secondaryColor: 0x475569,
    });
    placeKit('wardrobe', 0.34, Y_2F, 9.35, Math.PI / 2, 'smartLibrary', {
      woodColor: 0x64748b,
      secondaryColor: 0x475569,
    });
    placeKit('low_table', 2.2, Y_2F, 7.72, 0, 'smartLibrary', {
      woodColor: 0x7c583c,
      secondaryColor: 0x453121,
    });

    // ---- 2F BALCONY: Mounted Telescope (Part 6) + Trellis Exit ----
    const teleBase = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.06, 0.22, 1.02, 8)), slateMat);
    teleBase.position.set(2.4, Y_2F + 0.51, -1.05);
    this.scene.add(teleBase);
    this.telescopeTubePivot.position.set(2.4, Y_2F + 1.06, -1.05);
    this.dynamicObjects.add(this.telescopeTubePivot);
    const tube = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.08, 0.06, 0.92, 12)), whiteCabMat);
    tube.rotation.x = Math.PI * 0.3;
    this.telescopeTubePivot.add(tube);
    const brassRing = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.092, 0.092, 0.1, 12)), goldMat);
    brassRing.position.set(0, 0.26, -0.34);
    brassRing.rotation.x = Math.PI * 0.3;
    this.telescopeTubePivot.add(brassRing);
    if (this.telescopeAligned) {
      this.telescopeTubePivot.rotation.y = (135 * Math.PI) / 180;
    }
    this.scene.add(this.telescopeTubePivot);

    // Balcony Trellis top frame (x = 0.78, z = -1.15)
    this.addBox(this.scene, 0.1, 1.15, 0.65, 0.52, Y_2F + 0.58, -1.15, slateMat);

    // ---- 2F ATTIC CEILING HATCH (x = 7.05, z = 7.85) ----
    this.addBox(this.scene, 0.96, 0.08, 0.96, 7.05, Y_2F + 2.82, 7.85, slateMat);
    this.atticLadderGroup.position.set(7.05, Y_2F, 7.85);
    this.dynamicObjects.add(this.atticLadderGroup);
    for (const lx of [-0.26, 0.26]) {
      const rail = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.05, 2.85, 0.06)), steelMat);
      rail.position.set(lx, 1.42, 0);
      this.atticLadderGroup.add(rail);
    }
    for (let ry = 0.32; ry < 2.75; ry += 0.34) {
      const rung = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.52, 0.04, 0.05)), steelMat);
      rung.position.set(0, ry, 0);
      this.atticLadderGroup.add(rung);
    }
    this.atticLadderGroup.visible = this.atticHatchOpen;
    this.scene.add(this.atticLadderGroup);

    // ---- BASEMENT UTILITY ROOM: Fuse Box, Water Heater (Hide #11), Old Bicycle, Tool Bench (robot_battery) ----
    // Fuse Box on North Basement wall (x = 1.85, z = 5.34)
    this.addBox(this.scene, 0.56, 0.68, 0.16, 1.85, Y_B + 1.38, 5.34, slateMat);
    this.fuseBoxLedMat = this.trackMat(
      new THREE.MeshBasicMaterial({ color: this.atticHatchOpen ? 0x22c55e : 0xef4444 })
    );
    const fLed = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.08, 0.08, 0.04)), this.fuseBoxLedMat);
    fLed.position.set(1.85, Y_B + 1.62, 5.44);
    this.dynamicObjects.add(fLed);
    this.scene.add(fLed);

    // Tall Water Heater Tank (NW Basement corner x = 0.78, z = 6.0 -> Hide #11 Water Heater Gap)
    const tank = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.36, 0.36, 1.82, 14)), steelMat);
    tank.position.set(0.78, Y_B + 0.91, 6.0);
    this.scene.add(tank);
    this.staticColliders.push({ minX: 0.4, maxX: 1.16, minY: Y_B, maxY: Y_B + 1.85, minZ: 5.62, maxZ: 6.38 });

    // Old Bicycle propped along NE Basement wall (x = 4.9, z = 6.1)
    this.addBox(this.scene, 1.35, 0.78, 0.32, 4.9, Y_B + 0.42, 6.05, accentBlueMat, true, false);

    // Basement Washing Machine (flush 0.02 m from North utility wall, clear of water heater & fuse box)
    placeKit('washing_machine', 3.35, Y_B, 5.65, 0, 'smartBasement');

    // Basement Tool Workbench (multi-part counter along East wall -> holds robot_battery!)
    placeKit('counter', 5.56, Y_B, 7.95, -Math.PI / 2, 'smartBasement');
    this.robotBatteryMesh = this.buildSmallModuleVisual(0xfacc15);
    this.robotBatteryMesh.position.set(5.48, Y_B + 0.89, 7.85);
    this.robotBatteryMesh.visible = !this.keysOwned.has('robot_battery') && !this.robotInstalledParts.has('robot_battery');
    this.dynamicObjects.add(this.robotBatteryMesh);
    this.scene.add(this.robotBatteryMesh);

    // Attic Part Box visual inside Attic Crawl Space
    this.addBox(this.scene, 0.65, 0.45, 0.55, 8.65, Y_ATTIC + 0.225, 7.9, greenMat, true, false);
  }

  private buildSmallKeyVisual(hex: number): THREE.Group {
    const g = new THREE.Group();
    const m = this.trackMat(new THREE.MeshStandardMaterial({ color: hex, emissive: hex, emissiveIntensity: 0.35, metalness: 0.8, roughness: 0.2 }));
    const ring = new THREE.Mesh(this.trackGeo(new THREE.TorusGeometry(0.035, 0.01, 6, 10)), m);
    ring.rotation.x = Math.PI / 2;
    g.add(ring);
    const blade = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.08, 0.012, 0.018)), m);
    blade.position.x = 0.06;
    g.add(blade);
    return g;
  }

  private buildSmallModuleVisual(hex: number): THREE.Group {
    const g = new THREE.Group();
    const m = this.trackMat(new THREE.MeshStandardMaterial({ color: hex, emissive: hex, emissiveIntensity: 0.4, roughness: 0.3, metalness: 0.5 }));
    g.add(new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.18, 0.08, 0.14)), m));
    return g;
  }

  private buildFuseVisual(hex: number): THREE.Group {
    const g = new THREE.Group();
    const bodyMat = this.trackMat(new THREE.MeshStandardMaterial({ color: hex, emissive: hex, emissiveIntensity: 0.38, roughness: 0.25 }));
    const capMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.85, roughness: 0.2 }));
    const cyl = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.032, 0.032, 0.14, 10)), bodyMat);
    cyl.rotation.z = Math.PI / 2;
    g.add(cyl);
    for (const sx of [-0.07, 0.07]) {
      const cap = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.035, 0.035, 0.03, 10)), capMat);
      cap.rotation.z = Math.PI / 2;
      cap.position.x = sx;
      g.add(cap);
    }
    return g;
  }

  private buildHidingSpots(): void {
    // 11 hiding spots across all 3 levels (Task 9D requires 10+)
    // Each spot also gets a 3D green check-tag mesh for Perfectionist's 90 s burned-spot indicator!
    const spots: Array<{
      id: string;
      room: string;
      label: string;
      maskKind: HidingMaskKind;
      lowEye?: boolean;
      hidePos: [number, number, number];
      exitPos: [number, number, number];
      lookDir: [number, number, number];
      tagPos: [number, number, number];
    }> = [
      { id: 'h5_hide_parents_wardrobe', room: NAMES.rooms.smartParentsRoom, label: "Parents' Wardrobe", maskKind: 'slats', hidePos: [9.35, Y_2F, 10.0], exitPos: [9.35, Y_2F, 9.15], lookDir: [0, 0, -1], tagPos: [9.35, Y_2F + 1.65, 9.75] },
      { id: 'h5_hide_walkin_storage', room: NAMES.rooms.smartLibrary, label: 'Walk-in Storage Shelf', maskKind: 'slats', hidePos: [1.1, Y_2F, 9.65], exitPos: [1.85, Y_2F, 9.45], lookDir: [1, 0, 0], tagPos: [0.82, Y_2F + 1.5, 9.65] },
      { id: 'h5_hide_study_desk', room: NAMES.rooms.smartStudy, label: 'Under Study Desk', maskKind: 'blanket', lowEye: true, hidePos: [11.45, Y_1F, 0.95], exitPos: [11.45, Y_1F, 1.85], lookDir: [0, 0, 1], tagPos: [11.45, Y_1F + 0.88, 1.35] },
      { id: 'h5_hide_library_ladder', room: NAMES.rooms.smartLibrary, label: 'Behind Library Ladder Shelf', maskKind: 'slats', hidePos: [1.05, Y_2F, 5.7], exitPos: [1.75, Y_2F, 5.7], lookDir: [1, 0, 0], tagPos: [0.86, Y_2F + 1.55, 5.7] },
      { id: 'h5_hide_lab_cabinet', room: NAMES.rooms.homeLab, label: 'Lab Storage Cabinet', maskKind: 'slats', hidePos: [9.25, Y_1F, 9.85], exitPos: [9.85, Y_1F, 9.25], lookDir: [1, 0, -1], tagPos: [9.25, Y_1F + 1.55, 9.6] },
      { id: 'h5_hide_under_stairs', room: NAMES.rooms.smartHall, label: 'Under-Stairs Closet', maskKind: 'slats', hidePos: [5.4, Y_1F, 8.6], exitPos: [6.45, Y_1F, 8.6], lookDir: [1, 0, 0], tagPos: [5.92, Y_1F + 1.45, 8.6] },
      { id: 'h5_hide_living_curtains', room: NAMES.rooms.smartLiving, label: 'Living Window Curtains', maskKind: 'curtain', hidePos: [0.65, Y_1F, 0.65], exitPos: [1.35, Y_1F, 1.2], lookDir: [1, 0, 1], tagPos: [0.65, Y_1F + 1.55, 0.45] },
      { id: 'h5_hide_kitchen_pantry', room: NAMES.rooms.smartKitchen, label: 'Kitchen Pantry Closet', maskKind: 'slats', hidePos: [0.65, Y_1F, 9.95], exitPos: [1.38, Y_1F, 9.55], lookDir: [1, 0, -1], tagPos: [0.65, Y_1F + 1.55, 9.45] },
      { id: 'h5_hide_dekisugi_bed', room: NAMES.rooms.dekisugiRoom, label: "Under Dekisugi's Bed", maskKind: 'blanket', lowEye: true, hidePos: [11.4, Y_2F, 4.45], exitPos: [10.35, Y_2F, 3.85], lookDir: [-1, 0, -1], tagPos: [10.65, Y_2F + 0.72, 4.35] },
      { id: 'h5_hide_bathroom_tub', room: NAMES.rooms.smartBathroom, label: 'Bathroom Deep Tub', maskKind: 'tub', lowEye: true, hidePos: [7.98, Y_1F, 10.18], exitPos: [7.82, Y_1F, 9.42], lookDir: [0, 0, -1], tagPos: [7.98, Y_1F + 0.95, 9.86] },
      { id: 'h5_hide_basement_heater', room: NAMES.rooms.smartBasement, label: 'Basement Water Heater Gap', maskKind: 'slats', hidePos: [0.78, Y_B, 6.85], exitPos: [1.55, Y_B, 7.0], lookDir: [1, 0, 0], tagPos: [0.95, Y_B + 1.35, 6.45] },
    ];

    const tagBgMat = this.trackMat(new THREE.MeshBasicMaterial({ color: 0x16a34a }));
    const tagCheckMat = this.trackMat(new THREE.MeshBasicMaterial({ color: 0xffffff }));

    for (const s of spots) {
      const baseYaw = Math.atan2(-s.lookDir[0], -s.lookDir[2]);
      this.propManager.registerHidingSpot({
        id: s.id,
        room: s.room,
        label: s.label,
        prompt: `Hide: ${s.label}`,
        triggerPos: new THREE.Vector3(s.exitPos[0], s.exitPos[1] + 1.0, s.exitPos[2]),
        cameraPos: new THREE.Vector3(
          s.hidePos[0],
          s.hidePos[1] + (s.lowEye ? 0.55 : 1.15),
          s.hidePos[2]
        ),
        exitPos: new THREE.Vector3(...s.exitPos),
        baseYaw,
        maskKind: s.maskKind,
        radius: 2.15,
      });

      // Visible 3D green check tag (appears when Perfectionist burns this spot for 90 s!)
      const tagGrp = new THREE.Group();
      tagGrp.position.set(...s.tagPos);
      tagGrp.add(new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.18, 0.18, 0.04)), tagBgMat));
      const checkA = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.03, 0.08, 0.05)), tagCheckMat);
      checkA.position.set(-0.03, -0.015, 0);
      checkA.rotation.z = 0.7;
      tagGrp.add(checkA);
      const checkB = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.03, 0.13, 0.05)), tagCheckMat);
      checkB.position.set(0.025, 0.005, 0);
      checkB.rotation.z = -0.65;
      tagGrp.add(checkB);
      tagGrp.visible = false;
      this.dynamicObjects.add(tagGrp);
      this.scene.add(tagGrp);
      this.burnedTags.set(s.id, { spotId: s.id, group: tagGrp, remainingSec: 0 });
    }
  }

  private buildCollectibleParts(alreadyCollected?: Set<string>): void {
    const coreMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0ea5e9,
        emissiveIntensity: 0.75,
        roughness: 0.2,
        metalness: 0.65,
      })
    );
    const ringMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xfacc15,
        emissive: 0xeab308,
        emissiveIntensity: 0.45,
        metalness: 0.8,
        roughness: 0.2,
      })
    );

    const defs: Array<{
      id: string;
      label: string;
      room: string;
      pos: [number, number, number];
      unlocked: () => boolean;
    }> = [
      { id: 'part_h5_kitchen_panel', label: NAMES.parts.kitchenPanelPart, room: 'smartKitchen', pos: [0.46, Y_1F + 1.56, 7.75], unlocked: () => this.kitchenCabinetOpen },
      { id: 'part_h5_rocket', label: NAMES.parts.rocketPart, room: 'homeLab', pos: [10.6, Y_1F + 1.38, 10.02], unlocked: () => this.labKeypadUnlocked },
      { id: 'part_h5_robot', label: NAMES.parts.robotKitPart, room: 'homeLab', pos: [12.15, Y_1F + 1.52, 8.45], unlocked: () => this.robotAssembled },
      { id: 'part_h5_aquarium', label: NAMES.parts.aquariumPart, room: 'smartLiving', pos: [0.48, Y_1F + 1.48, 4.0], unlocked: () => this.aquariumHatchOpen },
      { id: 'part_h5_safe', label: NAMES.parts.studySafePart, room: 'smartStudy', pos: [8.48, Y_1F + 0.34, 0.58], unlocked: () => this.studySafeUnlocked },
      { id: 'part_h5_telescope', label: NAMES.parts.telescopePart, room: 'smartBalcony', pos: [2.4, Y_2F + 1.32, -1.05], unlocked: () => this.telescopeAligned },
      { id: 'part_h5_attic', label: NAMES.parts.atticFusePart, room: 'smartAttic', pos: [8.65, Y_ATTIC + 0.58, 7.9], unlocked: () => this.atticHatchOpen },
    ];

    for (const d of defs) {
      const grp = new THREE.Group();
      grp.position.set(...d.pos);
      grp.add(new THREE.Mesh(this.trackGeo(new THREE.OctahedronGeometry(0.11, 0)), coreMat));
      const ring = new THREE.Mesh(this.trackGeo(new THREE.TorusGeometry(0.14, 0.022, 8, 16)), ringMat);
      ring.rotation.x = Math.PI / 2;
      grp.add(ring);
      const collected = Boolean(alreadyCollected?.has(d.id));
      grp.visible = !collected && d.unlocked();
      this.dynamicObjects.add(grp);
      this.scene.add(grp);
      this.parts.push({
        id: d.id,
        label: d.label,
        room: d.room,
        mesh: grp,
        pos: new THREE.Vector3(...d.pos),
        collected,
        unlocked: d.unlocked,
      });
    }
  }

  private refreshLampVisual(l: RoomLightAnchor): void {
    l.bulbMat.color.setHex(l.isOn ? 0xe8eff6 : 0x526072);
    l.bulbMat.emissiveIntensity = l.isOn
      ? this.timeOfDay === 'day'
        ? 0.32
        : this.timeOfDay === 'dusk'
          ? 0.52
          : 0.62
      : 0;
    l.poolMat.opacity = l.isOn
      ? this.timeOfDay === 'day'
        ? 0.032
        : this.timeOfDay === 'dusk'
          ? 0.062
          : 0.08
      : 0;
  }

  private refreshDoorLed(d: SmartDoorEntry): void {
    const locked = d.smartLocked || (d.requiresLabKeypad && !d.labKeypadUnlocked);
    d.ledMat.color.setHex(locked ? 0xef4444 : 0x22c55e);
  }

  private applyBlindsVisual(): void {
    for (const m of this.blindsMeshes) {
      m.visible = this.blindsClosed;
    }
  }

  private markCollidersDirty(): void {
    this.collidersDirty = true;
  }

  private rebuildColliderCaches(): void {
    this.cachedColliders = [...this.staticColliders];
    this.cachedSightBlockers = [...this.wallSightBlockers];
    for (const d of this.doors) {
      if (d.lerp < 0.45) {
        this.cachedColliders.push(d.closedBox);
        this.cachedSightBlockers.push(d.closedBox);
      }
    }
    this.collidersDirty = false;
  }

  public getColliders(): ColliderBox[] {
    if (this.collidersDirty) this.rebuildColliderCaches();
    return this.cachedColliders;
  }

  public getSightBlockers(): ColliderBox[] {
    if (this.collidersDirty) this.rebuildColliderCaches();
    return this.cachedSightBlockers;
  }

  public consumeCollidersDirty(): boolean {
    const d = this.collidersDirty;
    if (d) this.rebuildColliderCaches();
    return d;
  }

  // ---- FLOOR HEIGHT & SURFACE DETECTION ----
  public getFloorHeight(x: number, z: number, currentY = Y_1F): number {
    // Attic Crawl Space elevation when player is already up in the attic
    if (currentY > Y_2F + 2.1 && x >= 5.7 && x <= 9.7 && z >= 6.1 && z <= 9.7) {
      return Y_ATTIC;
    }
    // 1F -> 2F Main Stair ramp
    if (x >= STAIR_1F_MIN_X - 0.08 && x <= STAIR_1F_MAX_X + 0.08 && z >= STAIR_1F_START_Z - 0.1 && z <= STAIR_1F_END_Z + 0.1 && currentY >= Y_1F - 0.35) {
      const t = THREE.MathUtils.clamp((z - STAIR_1F_START_Z) / (STAIR_1F_END_Z - STAIR_1F_START_Z), 0, 1);
      return THREE.MathUtils.lerp(Y_1F, Y_2F, t);
    }
    // 1F -> Basement Stair ramp
    if (z >= STAIR_B_MIN_Z - 0.08 && z <= STAIR_B_MAX_Z + 0.08 && x >= STAIR_B_BOT_X - 0.1 && x <= STAIR_B_TOP_X + 0.1 && currentY < Y_2F - 0.9) {
      const t = THREE.MathUtils.clamp((STAIR_B_TOP_X - x) / (STAIR_B_TOP_X - STAIR_B_BOT_X), 0, 1);
      return THREE.MathUtils.lerp(Y_1F, Y_B, t);
    }
    if (currentY < Y_1F - 1.0 && x >= 0.1 && x <= 6.0 && z >= 5.15 && z <= 10.6) {
      return Y_B;
    }
    if (currentY > Y_1F + 1.8) {
      return Y_2F;
    }
    return Y_1F;
  }

  public getSurfaceAt(x: number, z: number, y = Y_1F): SurfaceTag {
    if (y > Y_2F + 2.0) return 'wood';
    if (y < Y_1F - 1.0) return 'concrete';
    if (x >= STAIR_1F_MIN_X && x <= STAIR_1F_MAX_X && z >= STAIR_1F_START_Z && z <= STAIR_1F_END_Z) return 'stairs';
    if (z >= STAIR_B_MIN_Z && z <= STAIR_B_MAX_Z && x >= STAIR_B_BOT_X && x <= STAIR_B_TOP_X && y < Y_2F - 0.9) return 'stairs';
    if (y < Y_1F + 1.5 && ((x < 4.8 && z > 5.0) || (x > 7.1 && z > 5.7))) return 'tile';
    return 'wood';
  }

  public getSpawnPos(entry: 'front' | 'garden' = 'front'): { pos: THREE.Vector3; yaw: number } {
    if (entry === 'garden') {
      return { pos: new THREE.Vector3(1.9, Y_1F, 9.75), yaw: 0 };
    }
    return { pos: new THREE.Vector3(6.45, Y_1F, 0.95), yaw: Math.PI };
  }

  // ---- SMART-HOME PANEL API & PUZZLE CALLBACKS ----
  public isPlayerInLitRoom(pos: THREE.Vector3): boolean {
    const floor = pos.y > Y_2F + 2.0 ? 'ATTIC' : pos.y > Y_1F + 1.8 ? '2F' : pos.y < Y_1F - 1.0 ? 'BASEMENT' : '1F';
    for (const l of this.roomLights) {
      if (!l.isOn || l.floor !== floor) continue;
      if (pos.x >= l.bounds.minX && pos.x <= l.bounds.maxX && pos.z >= l.bounds.minZ && pos.z <= l.bounds.maxZ) {
        return true;
      }
    }
    return false;
  }

  public areAllHouseLightsOff(): boolean {
    return this.roomLights.every((l) => !l.isOn);
  }

  public getSmartPanelSnapshot(): SmartHomePanelSnapshot {
    return {
      panelUnlocked: this.panelUnlocked,
      speakerChimeEnabled: this.speakerChimeEnabled,
      motionSensorsEnabled: this.motionSensorsEnabled,
      blindsClosed: this.blindsClosed,
      activeDecoyRoomId: this.activeDecoyRoomId,
      decoyRemainingSec: this.decoyRemainingSec,
      lights: this.roomLights.map((l) => {
        const sensor = l.sensorId ? this.motionSensors.find((s) => s.id === l.sensorId) : undefined;
        return {
          id: l.id,
          roomId: l.roomId,
          label: l.label,
          floor: l.floor,
          isOn: l.isOn,
          isMotionControlled: l.isMotionControlled,
          sensorDisabled: !this.motionSensorsEnabled || Boolean(sensor?.disabled),
        };
      }),
      doors: this.doors.map((d) => ({
        id: d.id,
        label: d.label,
        floor: d.floor,
        isOpen: d.isOpen,
        smartLocked: d.smartLocked,
        requiresLabKeypad: d.requiresLabKeypad,
        labKeypadUnlocked: d.labKeypadUnlocked,
      })),
      scheduleText: PERFECTIONIST_ROUTINE_WAYPOINTS.map((w) => ({
        time: w.time,
        room: w.room,
        note: w.note,
      })),
      currentRoutineIndex: this.currentRoutineIndex,
    };
  }

  public setCurrentRoutineIndex(idx: number): void {
    if (this.currentRoutineIndex !== idx) {
      this.currentRoutineIndex = idx;
      // Grandfather clock chimes whenever the Perfectionist shifts routine rooms!
      audioEngine.playSfx('clock_chime', { x: 4.42, y: Y_1F + 1.6, z: 0.65 }, 0.85);
    }
  }

  public unlockSmartPanelWithPin(pin: string): boolean {
    if (pin.trim() !== GAME_CONFIG.smartHome.panelPin) {
      audioEngine.playSfx('door_locked', undefined, 0.7);
      return false;
    }
    this.panelUnlocked = true;
    this.kitchenCabinetOpen = true;
    audioEngine.playSfx('smart_chime', undefined, 0.85);
    this.refreshPartVisibility();
    this.opts.onToast?.(NAMES.toasts.smartPanelUnlocked);
    this.opts.onStateChanged?.();
    return true;
  }

  public setRoomLight(lampId: string, on: boolean): void {
    const l = this.roomLights.find((r) => r.id === lampId);
    if (!l) return;
    l.isOn = on;
    l.motionTimerSec = on ? GAME_CONFIG.smartHome.motionLightAutoOffSec : 0;
    this.refreshLampVisual(l);
    audioEngine.playSfx('light_switch', l.pos, 0.6);
    this.opts.onStateChanged?.();
  }

  public setAllHouseLights(on: boolean): void {
    for (const l of this.roomLights) {
      l.isOn = on;
      l.motionTimerSec = on ? GAME_CONFIG.smartHome.motionLightAutoOffSec : 0;
      this.refreshLampVisual(l);
    }
    audioEngine.playSfx('light_switch', undefined, 0.7);
    this.opts.onStateChanged?.();
  }

  public setMotionSensorsEnabled(enabled: boolean): void {
    this.motionSensorsEnabled = enabled;
    for (const s of this.motionSensors) {
      s.ledMat.color.setHex(enabled && !s.disabled ? 0xfacc15 : 0x475569);
    }
    audioEngine.playSfx('keypad_beep', undefined, 0.65);
    this.opts.onStateChanged?.();
  }

  public setSmartDoorLocked(doorId: string, locked: boolean, fromCreature = false): void {
    const d = this.doors.find((x) => x.id === doorId);
    if (!d) return;
    d.smartLocked = locked;
    if (locked && d.isOpen) {
      d.isOpen = false;
      this.markCollidersDirty();
    }
    this.refreshDoorLed(d);
    audioEngine.playSfx('smart_lock_click', d.center, 0.75);
    if (fromCreature && locked) {
      gameEventBus.emit('noise', {
        position: { x: d.center.x, y: d.center.y, z: d.center.z },
        radius: GAME_CONFIG.noiseRadii.smartDoorAutoLock,
        source: 'smart_door_auto_lock',
        indoor: true,
      });
    }
    if (!fromCreature && locked) {
      this.opts.onCreatureRoutineBreak?.('locked_door', d.center.clone());
    }
    this.opts.onStateChanged?.();
  }

  public setBlindsClosed(closed: boolean): void {
    this.blindsClosed = closed;
    this.applyBlindsVisual();
    audioEngine.playSfx('curtain_slide', undefined, 0.7);
    this.opts.onStateChanged?.();
  }

  public setSpeakerChimeEnabled(enabled: boolean): void {
    this.speakerChimeEnabled = enabled;
    this.smartSpeakerLedMat.color.setHex(enabled ? 0x38bdf8 : 0x475569);
    audioEngine.playSfx('keypad_beep', undefined, 0.65);
    this.opts.onStateChanged?.();
  }

  public triggerSpeakerDecoyInRoom(roomId: string): boolean {
    const light = this.roomLights.find((l) => l.roomId === roomId) ?? this.roomLights[0];
    if (!light) return false;
    this.activeDecoyRoomId = roomId;
    this.decoyRemainingSec = GAME_CONFIG.smartHome.speakerDecoyDurationSec;
    const pos = light.pos.clone();
    pos.y = light.floor === 'BASEMENT' ? Y_B + 0.9 : light.floor === '2F' ? Y_2F + 0.9 : Y_1F + 0.9;

    attractorManager.register({
      id: 'h5_smart_speaker_decoy',
      kind: 'music_box',
      label: `Smart Speaker (${light.label})`,
      houseId: 'house5_smart',
      indoor: true,
      position: pos,
      radius: GAME_CONFIG.smartHome.speakerDecoyRadius,
      active: true,
      lingerSec: GAME_CONFIG.smartHome.speakerDecoyDurationSec,
    });
    attractorManager.setActive('h5_smart_speaker_decoy', true);
    audioEngine.playSfx('smart_speaker_music', pos, 0.9);
    gameEventBus.emit('noise', {
      position: { x: pos.x, y: pos.y, z: pos.z },
      radius: GAME_CONFIG.noiseRadii.smartSpeakerDecoy,
      source: 'smart_speaker_decoy',
      indoor: true,
    });
    this.opts.onCreatureRoutineBreak?.('decoy', pos);
    this.opts.onToast?.(NAMES.toasts.smartSpeakerDecoy);
    return true;
  }

  public triggerEntranceSpeakerChime(doorPos: THREE.Vector3): void {
    if (!this.speakerChimeEnabled) return;
    audioEngine.playSfx('smart_chime', doorPos, 0.9);
    gameEventBus.emit('noise', {
      position: { x: doorPos.x, y: doorPos.y, z: doorPos.z },
      radius: GAME_CONFIG.noiseRadii.smartSpeakerChime,
      source: 'smart_speaker_entrance_chime',
      indoor: true,
    });
    this.opts.onToast?.(NAMES.toasts.smartSpeakerChime);
  }

  public unlockLabKeypad(code: string): boolean {
    if (code.trim() !== GAME_CONFIG.smartHome.labKeypadCode) {
      audioEngine.playSfx('door_locked', undefined, 0.7);
      return false;
    }
    this.labKeypadUnlocked = true;
    const labDoor = this.doors.find((d) => d.id === 'h5_door_lab');
    if (labDoor) {
      labDoor.labKeypadUnlocked = true;
      labDoor.smartLocked = false;
      labDoor.isOpen = true;
      this.refreshDoorLed(labDoor);
      this.markCollidersDirty();
    }
    this.refreshPartVisibility();
    audioEngine.playSfx('smart_chime', undefined, 0.85);
    this.opts.onToast?.(NAMES.toasts.labKeypadUnlocked);
    this.opts.onStateChanged?.();
    return true;
  }

  public unlockStudySafe(code: string): boolean {
    if (code.trim() !== GAME_CONFIG.smartHome.studySafeCode) {
      audioEngine.playSfx('door_locked', undefined, 0.7);
      return false;
    }
    this.studySafeUnlocked = true;
    this.refreshPartVisibility();
    audioEngine.playSfx('safe_unlock', undefined, 0.85);
    this.opts.onToast?.(NAMES.toasts.studySafeUnlocked);
    this.opts.onStateChanged?.();
    return true;
  }

  public setTelescopeAligned(): void {
    if (this.telescopeAligned) return;
    this.telescopeAligned = true;
    this.telescopeTubePivot.rotation.y = (GAME_CONFIG.smartHome.telescopeTarget.azimuthDeg * Math.PI) / 180;
    this.refreshPartVisibility();
    audioEngine.playSfx('telescope_click', undefined, 0.9);
    this.opts.onToast?.(NAMES.toasts.telescopeAligned);
    this.opts.onStateChanged?.();
  }

  public getFuseBoxSnapshot(): {
    ownedFuses: string[];
    installed: Record<string, string>;
    restored: boolean;
  } {
    const ownedFuses = ['fuse_a', 'fuse_b', 'fuse_c'].filter((f) => this.keysOwned.has(f));
    return {
      ownedFuses,
      installed: { ...this.fusesInstalled },
      restored: this.atticHatchOpen,
    };
  }

  public installFuseInSlot(slotId: string, fuseId: string): { ok: boolean; allRestored: boolean } {
    if (!this.keysOwned.has(fuseId)) return { ok: false, allRestored: this.atticHatchOpen };
    // Remove fuse from any other slot first
    for (const [s, f] of Object.entries(this.fusesInstalled)) {
      if (f === fuseId) delete this.fusesInstalled[s];
    }
    this.fusesInstalled[slotId] = fuseId;
    audioEngine.playSfx('fuse_snap', undefined, 0.8);

    const allMatch = GAME_CONFIG.smartHome.fuseSlots.every(
      (slot) => this.fusesInstalled[slot.slotId] === slot.expectedFuseId
    );
    if (allMatch && !this.atticHatchOpen) {
      this.atticHatchOpen = true;
      this.atticLadderGroup.visible = true;
      this.fuseBoxLedMat.color.setHex(0x22c55e);
      this.refreshPartVisibility();
      audioEngine.playSfx('attic_hatch_open', { x: 7.05, y: Y_2F + 2.4, z: 7.85 }, 0.95);
      gameEventBus.emit('noise', {
        position: { x: 7.05, y: Y_2F + 1.0, z: 7.85 },
        radius: GAME_CONFIG.noiseRadii.fuseAtticHatch,
        source: 'attic_hatch_open',
        indoor: true,
      });
      this.opts.onToast?.(NAMES.toasts.fuseBoxRestored);
    }
    this.opts.onStateChanged?.();
    return { ok: true, allRestored: this.atticHatchOpen };
  }

  public setSpotBurnedTag(spotId: string, remainingSec: number): void {
    const entry = this.burnedTags.get(spotId);
    if (!entry) return;
    entry.remainingSec = Math.max(0, remainingSec);
    entry.group.visible = entry.remainingSec > 0.05;
  }

  public devGrantAllKeysAndCodes(): void {
    for (const k of ['dekisugi_drawer_key', 'hex_key', 'robot_arm', 'robot_battery', 'robot_circuit', 'fuse_a', 'fuse_b', 'fuse_c']) {
      this.keysOwned.add(k);
    }
    this.panelUnlocked = true;
    this.kitchenCabinetOpen = true;
    this.labKeypadUnlocked = true;
    this.trophyLifted = true;
    this.dekisugiDrawerUnlocked = true;
    this.loreNotes.setDrawerNoteRevealed(true);
    const labDoor = this.doors.find((d) => d.id === 'h5_door_lab');
    if (labDoor) {
      labDoor.labKeypadUnlocked = true;
      labDoor.smartLocked = false;
      this.refreshDoorLed(labDoor);
    }
    this.drawerKeyMesh.visible = false;
    this.hexKeyMesh.visible = false;
    this.robotArmMesh.visible = false;
    this.robotBatteryMesh.visible = false;
    this.robotCircuitMesh.visible = false;
    this.fuseAMesh.visible = false;
    this.fuseBMesh.visible = false;
    this.fuseCMesh.visible = false;
    this.refreshPartVisibility();
    this.opts.onStateChanged?.();
  }

  private refreshPartVisibility(): void {
    for (const p of this.parts) {
      p.mesh.visible = !p.collected && p.unlocked();
    }
  }

  public syncCollectedParts(collectedIds: Set<string>): void {
    for (const p of this.parts) {
      if (collectedIds.has(p.id)) {
        p.collected = true;
      }
    }
    this.refreshPartVisibility();
  }

  public grantKey(keyId: string): void {
    this.keysOwned.add(keyId);
    if (keyId === 'dekisugi_drawer_key') this.drawerKeyMesh.visible = false;
    else if (keyId === 'hex_key') this.hexKeyMesh.visible = false;
    else if (keyId === 'robot_arm') this.robotArmMesh.visible = false;
    else if (keyId === 'robot_battery') this.robotBatteryMesh.visible = false;
    else if (keyId === 'robot_circuit') this.robotCircuitMesh.visible = false;
    else if (keyId === 'fuse_a') this.fuseAMesh.visible = false;
    else if (keyId === 'fuse_b') this.fuseBMesh.visible = false;
    else if (keyId === 'fuse_c') this.fuseCMesh.visible = false;
  }

  public isTelescopeAligned(): boolean {
    return this.telescopeAligned;
  }

  public getRoomAuditDefs(): RoomAuditDef[] {
    return this.roomAuditDefs;
  }

  public getRoomName(x: number, z: number, y: number): string {
    if (y >= Y_ATTIC - 0.6) return 'Attic Crawl Space';
    const floor = y <= -1.0 ? 'BASEMENT' : y >= 2.2 ? '2F' : '1F';
    for (const r of this.roomAuditDefs) {
      if (r.floor !== floor) continue;
      if (x >= r.bounds.minX && x <= r.bounds.maxX && z >= r.bounds.minZ && z <= r.bounds.maxZ) {
        return r.name;
      }
    }
    if (floor === '2F' && z < 0.05) return '2F Balcony';
    return floor === 'BASEMENT' ? 'Basement Utility' : floor === '2F' ? '2F Landing' : '1F Hall';
  }

  public getActivePointLightCount(): number {
    let n = 0;
    for (const l of this.roomLights) {
      if (l.isOn) n++;
    }
    return n;
  }

  public openDoorNear(pos: Vec3Like, maxDist: number): boolean {
    return this.getCreaturePropHooks().openDoorNear!(pos, maxDist);
  }

  public setRedAlert(_alert01: number): void {
    // House 5 uses crisp white smart lighting; red-alert tint is reserved for Collector dev spawns
  }

  public getCurrentRoutineRoomName(): string {
    const wp = PERFECTIONIST_ROUTINE_WAYPOINTS[this.currentRoutineIndex % PERFECTIONIST_ROUTINE_WAYPOINTS.length];
    return wp ? wp.room : 'Living / Dining';
  }

  public exportSaveState(): SmartHouseSaveState {
    const roomLights: Record<string, boolean> = {};
    for (const l of this.roomLights) roomLights[l.id] = l.isOn;
    const smartDoorLocks: Record<string, boolean> = {};
    for (const d of this.doors) smartDoorLocks[d.id] = d.smartLocked;
    return {
      propStates: {},
      unlockedProps: {
        h5_door_lab: this.labKeypadUnlocked,
        h5_study_safe: this.studySafeUnlocked,
        h5_dekisugi_drawer: this.dekisugiDrawerUnlocked,
        h5_aquarium_hatch: this.aquariumHatchOpen,
        h5_kitchen_smart_cabinet: this.kitchenCabinetOpen,
      },
      keysOwned: Array.from(this.keysOwned),
      smartState: {
        panelUnlocked: this.panelUnlocked,
        speakerChimeEnabled: this.speakerChimeEnabled,
        motionSensorsEnabled: this.motionSensorsEnabled,
        disabledSensorIds: this.motionSensors.filter((s) => s.disabled).map((s) => s.id),
        roomLights,
        smartDoorLocks,
        blindsClosed: this.blindsClosed,
        trophyLifted: this.trophyLifted,
        robotAssembled: this.robotAssembled,
        robotInstalledParts: Array.from(this.robotInstalledParts),
        telescopeAligned: this.telescopeAligned,
        fusesInstalled: { ...this.fusesInstalled },
        atticHatchOpen: this.atticHatchOpen,
      },
    };
  }

  public getSmartDoorEntries(): ReadonlyArray<{ id: string; center: THREE.Vector3; isOpen: boolean; smartLocked: boolean }> {
    return this.doors;
  }

  public getCreaturePropHooks(): CreaturePropWorldHooks {
    return {
      getMesses: () => [],
      tidyMessNear: () => false,
      closeDoorBehind: (pos: Vec3Like, prevPos: Vec3Like, radius: number) => {
        for (const d of this.doors) {
          if (!d.isOpen) continue;
          const curDist = Math.hypot(d.center.x - pos.x, d.center.z - pos.z);
          const prevDist = Math.hypot(d.center.x - prevPos.x, d.center.z - prevPos.z);
          if (Math.abs(d.center.y - pos.y) < 1.8 && curDist <= radius && prevDist < curDist) {
            d.isOpen = false;
            this.markCollidersDirty();
            return true;
          }
        }
        return false;
      },
      lockDoorBehind: (pos: Vec3Like, prevPos: Vec3Like, radius: number) => {
        let best: SmartDoorEntry | null = null;
        let bestD = radius;
        for (const d of this.doors) {
          if (d.smartLocked) continue;
          if (Math.abs(d.center.y - pos.y) > 1.8) continue;
          const dist = Math.hypot(d.center.x - pos.x, d.center.z - pos.z);
          const prevDist = Math.hypot(d.center.x - prevPos.x, d.center.z - prevPos.z);
          if (dist < bestD && (prevDist < dist || d.isOpen)) {
            bestD = dist;
            best = d;
          }
        }
        if (!best) return false;
        this.setSmartDoorLocked(best.id, true, true);
        return true;
      },
      isDoorLockedNear: (pos: Vec3Like, maxDist: number) => {
        for (const d of this.doors) {
          if (!d.smartLocked && !(d.requiresLabKeypad && !d.labKeypadUnlocked)) continue;
          if (Math.abs(d.center.y - pos.y) > 1.8) continue;
          const dist = Math.hypot(d.center.x - pos.x, d.center.z - pos.z);
          if (dist <= maxDist) {
            return { doorId: d.id, pos: { x: d.center.x, y: d.center.y, z: d.center.z } };
          }
        }
        return null;
      },
      unlockDoorByCreature: (doorId: string) => {
        const d = this.doors.find((x) => x.id === doorId);
        if (!d) return false;
        d.smartLocked = false;
        d.isOpen = true;
        this.refreshDoorLed(d);
        this.markCollidersDirty();
        audioEngine.playSfx('smart_lock_click', d.center, 0.75);
        return true;
      },
      openDoorNear: (pos: Vec3Like, maxDist: number) => {
        for (const d of this.doors) {
          if (d.isOpen || d.smartLocked || (d.requiresLabKeypad && !d.labKeypadUnlocked)) continue;
          if (Math.abs(d.center.y - pos.y) > 1.8) continue;
          const dist = Math.hypot(d.center.x - pos.x, d.center.z - pos.z);
          if (dist <= maxDist) {
            d.isOpen = true;
            this.markCollidersDirty();
            audioEngine.playSfx('door_hinge', d.center, 0.6);
            return true;
          }
        }
        return false;
      },
    };
  }

  public isAllHouseLightsOff(): boolean {
    for (let i = 0; i < this.roomLights.length; i++) {
      if (this.roomLights[i].isOn) return false;
    }
    return true;
  }

  // ---- INTERACTABLES ----
  public getInteractables(playerPos?: THREE.Vector3): Interactable[] {
    const out: Interactable[] = [];

    // 1. Exits (Front Smart Door, Garden Side Door, 2F Balcony Trellis)
    out.push({
      id: 'h5_exit_front',
      label: `${NAMES.prompts.exitHouse} (Front Smart Door)`,
      range: 2.2,
      position: new THREE.Vector3(6.45, Y_1F + 1.2, 0.2),
      action: 'exitHouse',
      onInteract: () => {
        this.triggerEntranceSpeakerChime(new THREE.Vector3(6.45, Y_1F + 1.2, 0.35));
        this.opts.onExitFront?.();
      },
    });
    out.push({
      id: 'h5_exit_garden',
      label: `${NAMES.prompts.exitHouse} (Garden Side Door)`,
      range: 2.2,
      position: new THREE.Vector3(1.9, Y_1F + 1.2, D_HOUSE - 0.25),
      action: 'exitHouse',
      onInteract: () => {
        this.triggerEntranceSpeakerChime(new THREE.Vector3(1.9, Y_1F + 1.2, D_HOUSE - 0.3));
        this.opts.onExitGarden?.();
      },
    });
    out.push({
      id: 'h5_exit_trellis',
      label: NAMES.prompts.climbBalconyTrellis,
      range: 2.2,
      position: new THREE.Vector3(0.75, Y_2F + 1.0, -1.15),
      action: 'exitHouse',
      onInteract: () => {
        audioEngine.playSfx('trellis_creak', undefined, 0.85);
        gameEventBus.emit('noise', {
          position: { x: 0.75, y: Y_2F, z: -1.15 },
          radius: GAME_CONFIG.noiseRadii.balconyTrellis,
          source: 'balcony_trellis',
          indoor: true,
        });
        this.opts.onExitTrellis?.();
      },
    });

    // 2. Wall Smart Panel (1F Hall)
    out.push({
      id: 'h5_smart_panel',
      label: NAMES.prompts.openSmartPanel,
      range: 2.1,
      position: new THREE.Vector3(7.84, Y_1F + 1.44, 1.72),
      targetObject: this.smartPanelMesh,
      onInteract: () => {
        audioEngine.playSfx('keypad_beep', undefined, 0.6);
        this.opts.onOpenSmartPanel?.();
      },
    });

    // 3. Smart Doors (open/close OR Lab Keypad OR 2 s Manual Override Latch!)
    for (const d of this.doors) {
      if (d.requiresLabKeypad && !d.labKeypadUnlocked) {
        out.push({
          id: d.id,
          label: `${NAMES.prompts.useLabKeypad} (${d.label})`,
          range: 2.1,
          position: d.center,
          targetObject: d.pivot,
          onInteract: () => {
            d.rattleTimer = 0.32;
            audioEngine.playSfx('keypad_beep', d.center, 0.6);
            this.opts.onOpenLabKeypad?.();
          },
        });
      } else if (d.smartLocked) {
        out.push({
          id: d.id,
          label: `${NAMES.prompts.manualOverrideDoor} (${d.label})`,
          range: 2.1,
          position: d.center,
          targetObject: d.pivot,
          holdDurationSec: GAME_CONFIG.smartHome.manualOverrideHoldSec,
          onInteract: () => {
            d.smartLocked = false;
            d.isOpen = true;
            this.refreshDoorLed(d);
            this.markCollidersDirty();
            audioEngine.playSfx('smart_lock_click', d.center, 0.8);
            gameEventBus.emit('noise', {
              position: { x: d.center.x, y: d.center.y, z: d.center.z },
              radius: GAME_CONFIG.noiseRadii.smartDoorOverride,
              source: 'smart_door_override',
              indoor: true,
            });
            this.opts.onToast?.(NAMES.toasts.smartDoorOverridden);
            this.opts.onStateChanged?.();
          },
        });
      } else {
        out.push({
          id: d.id,
          label: `${d.isOpen ? NAMES.prompts.closeDoor : NAMES.prompts.openDoor} (${d.label})`,
          range: 2.1,
          position: d.center,
          targetObject: d.pivot,
          onInteract: () => {
            d.isOpen = !d.isOpen;
            this.markCollidersDirty();
            audioEngine.playSfx('door_hinge', d.center, 0.7);
            gameEventBus.emit('noise', {
              position: { x: d.center.x, y: d.center.y, z: d.center.z },
              radius: GAME_CONFIG.noiseRadii.hingeDoor,
              source: 'door',
              indoor: true,
            });
          },
        });
      }
    }

    // 4. Unscrewable Motion Sensors (hold 3 s!)
    for (const s of this.motionSensors) {
      if (s.disabled) continue;
      out.push({
        id: s.id,
        label: `${NAMES.prompts.unscrewMotionSensor} (${s.label})`,
        range: 2.1,
        position: s.pos,
        targetObject: s.mesh,
        holdDurationSec: GAME_CONFIG.smartHome.sensorUnscrewHoldSec,
        onInteract: () => {
          s.disabled = true;
          s.ledMat.color.setHex(0x475569);
          audioEngine.playSfx('screw_unscrew', s.pos, 0.75);
          gameEventBus.emit('noise', {
            position: { x: s.pos.x, y: s.pos.y, z: s.pos.z },
            radius: GAME_CONFIG.noiseRadii.sensorUnscrew,
            source: 'sensor_unscrew',
            indoor: true,
          });
          this.opts.onToast?.(NAMES.toasts.motionSensorDisabled);
          this.opts.onStateChanged?.();
        },
      });
    }

    // 5. Wall Light Switches
    for (const sw of this.wallSwitches) {
      out.push({
        id: sw.id,
        label: `${NAMES.prompts.toggleLight} (${sw.label})`,
        range: 2.0,
        position: sw.worldPos,
        targetObject: sw.plateObj,
        onInteract: () => {
          const l = this.roomLights.find((x) => x.id === sw.lampId);
          if (!l) return;
          this.setRoomLight(l.id, !l.isOn);
        },
      });
    }

    // 6. Puzzle Interactions
    if (!this.dekisugiDrawerUnlocked) {
      out.push({
        id: 'h5_dekisugi_drawer',
        label: 'Unlock Spotless Desk Drawer',
        range: 2.0,
        position: new THREE.Vector3(10.65, Y_2F + 0.65, 1.05),
        targetObject: this.dekisugiDrawerMesh,
        onInteract: () => {
          if (!this.keysOwned.has('dekisugi_drawer_key')) {
            audioEngine.playSfx('door_locked', undefined, 0.7);
            this.opts.onToast?.('Locked — look beside the gold medals on the shelf for the Desk Drawer Key.');
            return;
          }
          this.dekisugiDrawerUnlocked = true;
          this.dekisugiDrawerMesh.position.z += 0.26;
          this.loreNotes.setDrawerNoteRevealed(true);
          audioEngine.playSfx('unlock_click', undefined, 0.8);
          this.opts.onToast?.('Desk drawer unlocked! A yellow Smart-Panel PIN sticky note is tucked inside.');
          this.opts.onStateChanged?.();
        },
      });
    }

    if (!this.keysOwned.has('dekisugi_drawer_key')) {
      out.push({
        id: 'h5_pick_drawer_key',
        label: `Pick up ${NAMES.keys.dekisugi_drawer_key}`,
        range: 2.0,
        position: this.drawerKeyMesh.position,
        targetObject: this.drawerKeyMesh,
        onInteract: () => {
          this.keysOwned.add('dekisugi_drawer_key');
          this.drawerKeyMesh.visible = false;
          audioEngine.playSfx('key_pickup', undefined, 0.85);
          this.opts.onToast?.(NAMES.toasts.drawerKeyFound);
          this.opts.onStateChanged?.();
        },
      });
    }

    if (!this.kitchenDrawerOpened) {
      out.push({
        id: 'h5_kitchen_drawer',
        label: 'Open Kitchen Utility Drawer',
        range: 2.0,
        position: new THREE.Vector3(0.75, Y_1F + 0.72, 6.4),
        targetObject: this.kitchenDrawerMesh,
        onInteract: () => {
          this.kitchenDrawerOpened = true;
          this.kitchenDrawerMesh.position.x += 0.24;
          if (!this.keysOwned.has('hex_key')) this.hexKeyMesh.visible = true;
          audioEngine.playSfx('drawer_slide', undefined, 0.75);
        },
      });
    } else if (!this.keysOwned.has('hex_key')) {
      out.push({
        id: 'h5_pick_hex_key',
        label: `Pick up ${NAMES.keys.hex_key}`,
        range: 2.0,
        position: this.hexKeyMesh.position,
        targetObject: this.hexKeyMesh,
        onInteract: () => {
          this.keysOwned.add('hex_key');
          this.hexKeyMesh.visible = false;
          audioEngine.playSfx('key_pickup', undefined, 0.85);
          this.opts.onToast?.(NAMES.toasts.hexKeyFound);
          this.opts.onStateChanged?.();
        },
      });
    }

    if (!this.aquariumHatchOpen) {
      out.push({
        id: 'h5_aquarium_hatch',
        label: NAMES.prompts.openAquariumHatch,
        range: 2.1,
        position: new THREE.Vector3(0.55, Y_1F + 1.38, 4.0),
        targetObject: this.aquariumHatchPivot,
        onInteract: () => {
          if (!this.keysOwned.has('hex_key')) {
            audioEngine.playSfx('door_locked', undefined, 0.65);
            this.opts.onToast?.(NAMES.toasts.aquariumNeedsHexKey);
            return;
          }
          this.aquariumHatchOpen = true;
          this.aquariumHatchPivot.rotation.z = 1.25;
          this.refreshPartVisibility();
          audioEngine.playSfx('water_splash_mild', { x: 0.5, y: Y_1F + 1.3, z: 4.0 }, 0.8);
          gameEventBus.emit('noise', {
            position: { x: 0.5, y: Y_1F + 1.3, z: 4.0 },
            radius: GAME_CONFIG.noiseRadii.aquariumHatch,
            source: 'aquarium_hatch',
            indoor: true,
          });
          this.opts.onToast?.(NAMES.toasts.aquariumOpened);
          this.opts.onStateChanged?.();
        },
      });
    }

    out.push({
      id: 'h5_study_trophy',
      label: this.trophyLifted ? 'Read Code Under Trophy (7319)' : NAMES.prompts.inspectTrophy,
      range: 2.1,
      position: new THREE.Vector3(11.55, Y_1F + 1.15, 4.28),
      targetObject: this.trophyMesh,
      onInteract: () => {
        if (!this.trophyLifted) {
          this.trophyLifted = true;
          this.trophyMesh.position.x += 0.26;
          this.trophyMesh.rotation.y = 0.45;
          audioEngine.playSfx('tidy_prop', undefined, 0.7);
          this.opts.onStateChanged?.();
        }
        this.opts.onToast?.(NAMES.toasts.trophyCodeFound);
      },
    });

    if (!this.studySafeUnlocked) {
      out.push({
        id: 'h5_study_safe',
        label: NAMES.prompts.useStudySafe,
        range: 2.1,
        position: new THREE.Vector3(8.48, Y_1F + 0.45, 0.75),
        targetObject: this.safeDoorPivot,
        onInteract: () => {
          audioEngine.playSfx('keypad_beep', undefined, 0.6);
          this.opts.onOpenStudySafe?.();
        },
      });
    }

    out.push({
      id: 'h5_read_exam_math',
      label: 'Read Math Exam Paper (Study Desk)',
      range: 2.0,
      position: new THREE.Vector3(10.95, Y_1F + 0.8, 0.92),
      onInteract: () => {
        audioEngine.playSfx('note_pickup', undefined, 0.55);
        this.opts.onToast?.(`Exam Paper #1 (Study): Mathematics = ${GAME_CONFIG.smartHome.examScores.math}`);
      },
    });
    out.push({
      id: 'h5_read_exam_history',
      label: 'Read History Exam Paper (Library Table)',
      range: 2.0,
      position: new THREE.Vector3(4.12, Y_2F + 0.8, 5.15),
      onInteract: () => {
        audioEngine.playSfx('note_pickup', undefined, 0.55);
        this.opts.onToast?.(`Exam Paper #3 (Library): History = ${GAME_CONFIG.smartHome.examScores.history}`);
      },
    });
    out.push({
      id: 'h5_read_star_chart',
      label: 'Inspect Library Star Chart',
      range: 2.2,
      position: new THREE.Vector3(2.6, Y_2F + 1.5, 6.95),
      onInteract: () => {
        const t = GAME_CONFIG.smartHome.telescopeTarget;
        this.opts.onToast?.(`Star Chart: Aim Balcony Telescope at ${t.starName} — Azimuth ${t.azimuthDeg}° / Elevation ${t.elevationDeg}°`);
      },
    });

    const addPickup = (id: string, keyId: string, mesh: THREE.Group, toastMsg: string) => {
      if (this.keysOwned.has(keyId) || this.robotInstalledParts.has(keyId)) return;
      out.push({
        id,
        label: `Pick up ${NAMES.keys[keyId]}`,
        range: 2.0,
        position: mesh.position,
        targetObject: mesh,
        onInteract: () => {
          this.keysOwned.add(keyId);
          mesh.visible = false;
          audioEngine.playSfx('key_pickup', undefined, 0.8);
          this.opts.onToast?.(`${toastMsg} (${NAMES.keys[keyId]})`);
          this.opts.onStateChanged?.();
        },
      });
    };
    addPickup('h5_pick_robot_arm', 'robot_arm', this.robotArmMesh, NAMES.toasts.robotPartFound);
    addPickup('h5_pick_robot_battery', 'robot_battery', this.robotBatteryMesh, NAMES.toasts.robotPartFound);
    addPickup('h5_pick_robot_circuit', 'robot_circuit', this.robotCircuitMesh, NAMES.toasts.robotPartFound);
    addPickup('h5_pick_fuse_a', 'fuse_a', this.fuseAMesh, NAMES.toasts.fuseFound);
    addPickup('h5_pick_fuse_b', 'fuse_b', this.fuseBMesh, NAMES.toasts.fuseFound);
    addPickup('h5_pick_fuse_c', 'fuse_c', this.fuseCMesh, NAMES.toasts.fuseFound);

    if (!this.robotAssembled) {
      const hasAll3 =
        (this.keysOwned.has('robot_arm') || this.robotInstalledParts.has('robot_arm')) &&
        (this.keysOwned.has('robot_battery') || this.robotInstalledParts.has('robot_battery')) &&
        (this.keysOwned.has('robot_circuit') || this.robotInstalledParts.has('robot_circuit'));
      out.push({
        id: 'h5_lab_robot_bench',
        label: hasAll3 ? NAMES.prompts.assembleRobot : 'Inspect Robot Kit Bench (Need 3 Parts)',
        range: 2.1,
        position: new THREE.Vector3(12.0, Y_1F + 1.02, 8.45),
        holdDurationSec: hasAll3 ? GAME_CONFIG.smartHome.robotAssembleHoldSec : undefined,
        onInteract: () => {
          if (!hasAll3) {
            this.opts.onToast?.(NAMES.toasts.robotMissingParts);
            return;
          }
          this.robotInstalledParts.add('robot_arm');
          this.robotInstalledParts.add('robot_battery');
          this.robotInstalledParts.add('robot_circuit');
          this.robotAssembled = true;
          this.robotAssembledVisual.visible = true;
          this.refreshPartVisibility();
          audioEngine.playSfx('robot_assemble', { x: 12.0, y: Y_1F + 1.0, z: 8.45 }, 0.9);
          gameEventBus.emit('noise', {
            position: { x: 12.0, y: Y_1F + 1.0, z: 8.45 },
            radius: GAME_CONFIG.noiseRadii.robotAssemble,
            source: 'robot_assemble',
            indoor: true,
          });
          this.opts.onToast?.(NAMES.toasts.robotAssembled);
          this.opts.onStateChanged?.();
        },
      });
    }

    if (!this.telescopeAligned) {
      out.push({
        id: 'h5_balcony_telescope',
        label: NAMES.prompts.useTelescope,
        range: 2.2,
        position: new THREE.Vector3(2.4, Y_2F + 1.1, -1.05),
        targetObject: this.telescopeTubePivot,
        onInteract: () => {
          this.opts.onOpenTelescope?.();
        },
      });
    }

    out.push({
      id: 'h5_basement_fuse_box',
      label: NAMES.prompts.useFuseBox,
      range: 2.1,
      position: new THREE.Vector3(1.85, Y_B + 1.38, 5.45),
      onInteract: () => {
        this.opts.onOpenFuseBox?.();
      },
    });

    out.push({
      id: 'h5_attic_hatch_up',
      label: this.atticHatchOpen ? NAMES.prompts.climbAtticHatch : 'Attic Hatch (Unpowered — Check Basement Fuse Box)',
      range: 2.4,
      position: new THREE.Vector3(7.05, Y_2F + 1.5, 7.85),
      onInteract: () => {
        if (!this.atticHatchOpen) {
          audioEngine.playSfx('door_locked', undefined, 0.65);
          this.opts.onToast?.(NAMES.toasts.atticHatchNoPower);
          return;
        }
        return 'TELEPORT_ATTIC_UP';
      },
    });
    if (playerPos && playerPos.y > Y_2F + 2.0) {
      out.push({
        id: 'h5_attic_hatch_down',
        label: 'Climb Down to 2F Landing',
        range: 2.5,
        position: new THREE.Vector3(7.05, Y_ATTIC + 0.5, 7.85),
        onInteract: () => 'TELEPORT_ATTIC_DOWN',
      });
    }

    // 7. Collectible Parts (all 7!)
    for (const p of this.parts) {
      if (p.collected || !p.unlocked()) continue;
      out.push({
        id: p.id,
        label: `${NAMES.prompts.pickupPart} ${p.label}`,
        range: 2.2,
        position: p.pos,
        targetObject: p.mesh,
        onInteract: () => {
          p.collected = true;
          p.mesh.visible = false;
          audioEngine.playSfx('part_pickup', p.pos, 0.9);
          this.opts.onPartPickup?.(p.id, p.label);
        },
      });
    }

    // 8. Hiding Spots (11) & Props via PropInteractionManager
    this.propManager.collectInteractables(out);

    // 9. Lore Notes (5)
    this.loreNotes.appendInteractables(out, this.opts.onCollectLoreNote);

    return out;
  }

  public getInteractableSummary(): InteractableSummary {
    const hidingCount = this.propManager.hidingSpots.length;
    const total = this.getInteractables().length;
    return {
      totalInteractables: total,
      totalKnockables: this.propManager.knockables.length,
      totalHidingSpots: hidingCount,
      byRoom: this.roomAuditDefs.map((r) => ({
        room: r.name,
        total: this.propManager.hidingSpots.filter((h) => h.room === r.name).length + 1,
        knockable: 0,
        hiding: this.propManager.hidingSpots.filter((h) => h.room === r.name).length,
      })),
    };
  }

  public auditLayout(): NavAuditReport {
    return this.navGrid.auditLayout(
      { floor: '1F', x: 6.45, z: 1.0 },
      this.roomAuditDefs,
      this.doorAuditDefs
    );
  }

  public auditFurniture(autoFixSafe = false): FurnitureAuditReport {
    return runFurnitureAudit(
      {
        buildingName: 'House 5 — The Smart House',
        root: this.furnitureRoot,
        floorLevels: [Y_B, Y_1F, Y_2F, Y_ATTIC],
        wallColliders: this.wallMeta.map((w) => ({
          minX: w.minX,
          maxX: w.maxX,
          minY: w.minY,
          maxY: w.maxY,
          minZ: w.minZ,
          maxZ: w.maxZ,
        })),
        doorDefs: this.doorAuditDefs,
      },
      autoFixSafe
    );
  }

  public validateWallSwitches(): SwitchValidationResult[] {
    const out: SwitchValidationResult[] = [];
    for (const sw of this.wallSwitches) {
      let minDist = Infinity;
      for (const w of this.wallMeta) {
        if (w.floor !== sw.floor) continue;
        const cx = THREE.MathUtils.clamp(sw.worldPos.x, w.minX, w.maxX);
        const cy = THREE.MathUtils.clamp(sw.worldPos.y, w.minY, w.maxY);
        const cz = THREE.MathUtils.clamp(sw.worldPos.z, w.minZ, w.maxZ);
        const d = Math.hypot(sw.worldPos.x - cx, sw.worldPos.y - cy, sw.worldPos.z - cz);
        if (d < minDist) minDist = d;
      }
      sw.wallDistM = Number.isFinite(minDist) ? minDist : 0.01;
      sw.validationStatus = sw.wallDistM <= 0.08 ? 'OK' : 'SNAPPED';
      out.push({
        id: sw.id,
        roomId: sw.roomId,
        label: sw.label,
        wallId: sw.wallId,
        status: sw.validationStatus,
        wallDistM: Math.round(sw.wallDistM * 1000) / 1000,
        position: { x: sw.worldPos.x, y: sw.worldPos.y, z: sw.worldPos.z },
        normal: { x: sw.normal.x, y: sw.normal.y, z: sw.normal.z },
      });
    }
    return out;
  }

  public setShowWalkableGrid(enabled: boolean): void {
    if (enabled && !this.navDebugMesh) {
      this.navDebugMesh = this.navGrid.createDebugOverlayMesh(0.9);
      this.scene.add(this.navDebugMesh);
    }
    if (this.navDebugMesh) this.navDebugMesh.visible = enabled;
  }

  public setTimeOfDay(phase: TimeOfDayPhase): void {
    this.timeOfDay = phase;
    const preset = VISTA_LIGHTING_PRESETS[phase];
    if (phase === 'night') {
      this.scene.background = new THREE.Color('#0e1624');
      this.ambientLight.color.setHex(0x6b82a8);
      this.ambientLight.intensity = 0.08;
      this.hemiLight.color.setHex(0x3b5278);
      this.hemiLight.groundColor.setHex(0x1c212c);
      this.hemiLight.intensity = 0.15;
      this.sunLight.color.setHex(0x7ea0d8);
      this.sunLight.intensity = preset.sunIntensity * 0.42;
    } else if (phase === 'dusk') {
      this.scene.background = new THREE.Color('#322636');
      this.ambientLight.color.setHex(0xd9b8a0);
      this.ambientLight.intensity = 0.09;
      this.hemiLight.color.setHex(0xf0a680);
      this.hemiLight.groundColor.setHex(0x3a3238);
      this.hemiLight.intensity = 0.2;
      this.sunLight.color.setHex(preset.sunHex);
      this.sunLight.intensity = preset.sunIntensity * 0.72;
    } else {
      this.scene.background = new THREE.Color('#d6e2f0');
      this.ambientLight.color.setHex(0xedf2f8);
      this.ambientLight.intensity = 0.1;
      this.hemiLight.color.setHex(0xdbeafe);
      this.hemiLight.groundColor.setHex(0x646e78);
      this.hemiLight.intensity = 0.28;
      this.sunLight.color.setHex(preset.sunHex);
      this.sunLight.intensity = preset.sunIntensity * 0.96;
    }
    this.sunLight.position.set(...preset.sunPos);
    this.exteriorVista.setTimeOfDay(phase);
    for (const l of this.roomLights) this.refreshLampVisual(l);
  }

  public setQuality(quality: QualityTier): void {
    this.quality = quality;
  }

  public update(dt: number, elapsed: number, playerPos?: THREE.Vector3, playerSprinting = false): void {
    const pPos = playerPos ?? this.defaultPlayerPos;
    const movedDist = pPos.distanceTo(this.prevPlayerPos);
    this.prevPlayerPos.copy(pPos);

    this.propManager.update(dt, elapsed);
    this.loreNotes.update(elapsed);

    // Grandfather clock pendulum swing (smooth 0.5 Hz)
    this.pendulumPivot.rotation.x = Math.sin(elapsed * Math.PI) * 0.22;

    // Decoy countdown
    if (this.decoyRemainingSec > 0) {
      this.decoyRemainingSec = Math.max(0, this.decoyRemainingSec - dt);
      if (this.decoyRemainingSec <= 0) {
        this.activeDecoyRoomId = null;
      }
    }

    // Motion Lights update (Hall, Stairs, Kitchen)
    const pFloor = pPos.y > Y_2F + 2.0 ? 'ATTIC' : pPos.y > Y_1F + 1.8 ? '2F' : pPos.y < Y_1F - 1.0 ? 'BASEMENT' : '1F';
    for (const l of this.roomLights) {
      if (!l.isMotionControlled) continue;
      const sensor = l.sensorId ? this.motionSensors.find((s) => s.id === l.sensorId) : undefined;
      const sensorActive = this.motionSensorsEnabled && !(sensor?.disabled);
      const inside =
        l.floor === pFloor &&
        pPos.x >= l.bounds.minX &&
        pPos.x <= l.bounds.maxX &&
        pPos.z >= l.bounds.minZ &&
        pPos.z <= l.bounds.maxZ;
      if (sensorActive && inside && (playerSprinting || movedDist > 0.012)) {
        if (!l.isOn) {
          l.isOn = true;
          this.refreshLampVisual(l);
          audioEngine.playSfx('light_switch', l.pos, 0.4);
        }
        l.motionTimerSec = GAME_CONFIG.smartHome.motionLightAutoOffSec;
      } else if (l.isOn && l.motionTimerSec > 0) {
        l.motionTimerSec = Math.max(0, l.motionTimerSec - dt);
        if (l.motionTimerSec <= 0 && !inside) {
          l.isOn = false;
          this.refreshLampVisual(l);
        }
      }
    }

    // Door animations + locked-door rattle feedback
    for (const d of this.doors) {
      const target = d.isOpen ? 1 : 0;
      if (Math.abs(d.lerp - target) > 0.002) {
        const prevOpen = d.lerp >= 0.45;
        d.lerp += (target - d.lerp) * Math.min(1, dt * 8.0);
        d.pivot.rotation.y = THREE.MathUtils.lerp(d.closedYaw, d.openYaw, d.lerp);
        if ((d.lerp >= 0.45) !== prevOpen) this.markCollidersDirty();
      } else if (d.rattleTimer > 0) {
        d.rattleTimer = Math.max(0, d.rattleTimer - dt);
        d.pivot.rotation.y = d.closedYaw + Math.sin(elapsed * 45) * 0.04 * (d.rattleTimer / 0.35);
      }
    }

    // Kitchen cabinet & Safe door smooth swings
    const kcTarget = this.kitchenCabinetOpen ? -1.45 : 0;
    this.kitchenCabinetDoorPivot.rotation.y += (kcTarget - this.kitchenCabinetDoorPivot.rotation.y) * Math.min(1, dt * 7);
    const safeTarget = this.studySafeUnlocked ? -1.5 : 0;
    this.safeDoorPivot.rotation.y += (safeTarget - this.safeDoorPivot.rotation.y) * Math.min(1, dt * 7);

    // Floating part rotation
    for (let i = 0; i < this.parts.length; i++) {
      const p = this.parts[i];
      if (!p.collected && p.mesh.visible) {
        p.mesh.rotation.y = elapsed * 1.9 + i;
        p.mesh.position.y = p.pos.y + Math.sin(elapsed * 2.8 + i) * 0.03;
      }
    }

    // Burned spot green check tag gentle hover
    for (const entry of this.burnedTags.values()) {
      if (entry.group.visible) {
        entry.group.rotation.y = Math.sin(elapsed * 2.4) * 0.25;
      }
    }

    // Zero-GC nearest-N point light pool assignment
    const maxLights = GAME_CONFIG.qualityTiers[this.quality].maxPointLights;
    const buf = this.nearestLightBuf;
    let count = 0;
    for (let i = 0; i < this.roomLights.length; i++) {
      const l = this.roomLights[i];
      if (!l.isOn) continue;
      const dist2 = l.pos.distanceToSquared(pPos);
      if (count < buf.length) {
        buf[count].l = l;
        buf[count].dist2 = dist2;
      } else {
        buf.push({ l, dist2 });
      }
      count++;
    }
    for (let i = 1; i < count; i++) {
      const cl = buf[i].l;
      const cd = buf[i].dist2;
      let j = i - 1;
      while (j >= 0 && buf[j].dist2 > cd) {
        buf[j + 1].l = buf[j].l;
        buf[j + 1].dist2 = buf[j].dist2;
        j--;
      }
      buf[j + 1].l = cl;
      buf[j + 1].dist2 = cd;
    }
    for (let i = 0; i < this.pointLightPool.length; i++) {
      const pl = this.pointLightPool[i];
      if (i < count && i < maxLights) {
        const l = buf[i].l;
        pl.position.copy(l.pos);
        pl.color.setHex(l.color);
        pl.distance = l.distance;
        pl.intensity =
          this.timeOfDay === 'day'
            ? l.dayIntensity
            : this.timeOfDay === 'dusk'
              ? (l.dayIntensity + l.nightIntensity) * 0.5
              : l.nightIntensity;
      } else {
        pl.intensity = 0;
      }
    }
  }

  public dispose(): void {
    attractorManager.clearForHouse('house5_smart');
    this.loreNotes.dispose();
    this.exteriorVista.dispose();
    this.textures.dispose();
    for (const g of this.ownedGeos) g.dispose();
    for (const m of this.ownedMats) m.dispose();
  }
}
