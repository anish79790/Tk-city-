import * as THREE from 'three';
import {
  CreatureArchetypeConfig,
  CreatureArchetypeId,
  DifficultyLevel,
  DifficultyPresetConfig,
  GAME_CONFIG,
  QualityTier,
  TimeOfDayPhase,
} from '../config/gameConfig';
import { ColliderBox } from '../tsukimidai/config';
import { audioEngine } from './audioEngine';
import {
  createDefaultBtDecision,
  createMonsterChaseBehaviorTree,
  MonsterBtContext,
  MonsterBtDecision,
} from './behaviorTree/monsterChaseTree';
import {
  createBehaviorForArchetype,
  createEmptyFrameEffect,
  CreatureArchetypeFrameEffect,
  CreatureBehaviorHost,
  CreaturePropWorldHooks,
  ICreatureBehavior,
  LearnBehavior,
  PerfectionistMemorySnapshot,
} from './creatureBehaviors';
import { createSkinForArchetype, ICreatureSkin } from './creatureSkins';
import {
  CreatureAnimName,
  createFurnitureMonsterVisual,
  ICreatureVisual,
} from './creatureVisuals';
import { GameEventMap, Vec3Like } from './eventBus';
import {
  archetypeToFurnitureMonster,
  computeFurnitureMotionSample,
  FURNITURE_MONSTER_PROFILES,
  FURNITURE_MONSTER_RULES,
  FurnitureMonsterProfile,
  FurnitureMonsterType,
  shouldNoiseTriggerDormantMonster,
} from './furnitureMonsterLogic';
import { BuildingNavGrid, RoomAuditDef } from './navGrid';
import { HidingSpotDef, HidingStateSnapshot } from './propInteractionSystem';
import type { ActiveAttractorInfo } from './attractorSystem';
import type { SecurityAlertSnapshot } from './securityCameraSystem';

export type CreatureState =
  | 'Sleeping'
  | 'Suspicious'
  | 'Investigating'
  | 'Chasing'
  | 'Searching'
  | 'Returning';

export type CreatureRole = 'house_sleeper' | 'night_patrol';

export interface CreatureDebugSnapshot {
  id: string;
  label: string;
  archetypeId: CreatureArchetypeId;
  furnitureType: FurnitureMonsterType;
  behaviorLabel: string;
  statusNote: string;
  state: CreatureState;
  alert01: number;
  indoor: boolean;
  worldPos: { x: number; y: number; z: number };
  headWorldPos: { x: number; y: number; z: number };
  distanceToPlayer: number;
  canSeePlayer: boolean;
  checkingSpotId: string | null;
  visionConeDeg: number;
  visionRangeM: number;
  hearingMult: number;
}

export interface CreatureUpdateContext {
  dt: number;
  elapsed: number;
  timeOfDay: TimeOfDayPhase;
  difficulty: DifficultyLevel;
  playerPos: THREE.Vector3;
  playerEyePos: THREE.Vector3;
  playerIndoor: boolean;
  playerInSafeZone: boolean;
  playerInDarkness: boolean;
  /** Whether the player's flashlight/torch beam is currently turned ON (Collector spots at 2x range) */
  playerTorchOn?: boolean;
  playerHiding: HidingStateSnapshot;
  /** Active walls and closed door colliders that block vision */
  sightBlockers: ColliderBox[];
  /** Indoor navigation grid (when indoor) */
  navGrid?: BuildingNavGrid | null;
  /** Indoor room anchor list for room-by-room Searching */
  rooms?: RoomAuditDef[];
  /** Indoor hiding spots that can be inspected during Searching */
  hidingSpots?: HidingSpotDef[];
  /** Prop/door world hooks for Hostess (Tidy) and Perfectionist (Learn) */
  propWorld?: CreaturePropWorldHooks | null;
  /** Live security camera / laser beam alert snapshot for The Collector (Display) */
  securityAlert?: SecurityAlertSnapshot | null;
  /** Active reusable Attractors (radio, TV, jukebox, music box) in the current space */
  activeAttractors?: ActiveAttractorInfo[];
  /** Floor/terrain height resolver at (x, currentY, z) */
  getFloorHeight: (x: number, currentY: number, z: number) => number;
  /** Opens a closed interior door near creature position; returns true if opened */
  openDoorNear?: (pos: Vec3Like, radius: number) => boolean;
  /** Opens wardrobe/closet/curtain meshes when creature checks a hiding spot */
  openHidingContainer?: (spotId: string) => boolean;
  /** Fired once when a sleeping creature wakes up */
  onWakeUp?: (creature: Creature) => void;
  /** Fired whenever the creature spots the player directly */
  onPlayerSeen?: (creature: Creature) => void;
  /** Fired when creature inspects player's hiding spot and player survives by holding breath */
  onHeldBreathSurvived?: (creature: Creature, spot: HidingSpotDef) => void;
  /** Fired when creature catches the player (grab / failed hide check) */
  onCatchPlayer?: (creature: Creature) => void;
  /** House 5 Smart Home: true when player is standing inside a lit room (Perfectionist vision x1.3) */
  playerInLitRoom?: boolean;
  /** House 5 Smart Home: true when house lights are switched off via Smart Panel (Perfectionist loses sight) */
  allHouseLightsOff?: boolean;
  /** House 5 Smart Home: 4-minute Grandfather Clock patrol routine waypoints */
  routineWaypoints?: ReadonlyArray<{ id: string; room: string; pos: Vec3Like; pauseSec: number }>;
  /** House 5 Smart Home: fired when Perfectionist advances to a routine waypoint (triggers clock chime) */
  onRoutineWaypointChanged?: (idx: number) => void;
  /** House 5 Smart Home: fired when a hiding spot is burned (90 s green check tag) or expires */
  onSpotBurned?: (spotId: string, remainingSec: number) => void;
  /** House 6 School: active Assembly target on the Gym Stage (both creatures drop task & stand facing stage) */
  schoolAssemblyTarget?: { pos: Vec3Like; faceYaw: number } | null;
  /** House 6 School: companion creature for Ally Ping and doorway anti-blocking separation */
  allyCreature?: Creature | null;
  /** House 6 School: callback when this creature enters Chasing and pings its ally */
  onAllyPing?: (from: Creature, targetPos: Vec3Like) => void;
  /** House 6 School: dedicated indoor patrol route so creatures continuously patrol separate wings */
  indoorPatrolWaypoints?: ReadonlyArray<Vec3Like>;
  /** Task 11 Global Story Assist (creatures 15% slower, detection 30% slower) */
  storyAssist?: boolean;
  /** Task 11 New Game+ (+10% creature speed) */
  newGamePlus?: boolean;
  /** Task 11 Finale: throttle AI updates to 2 Hz when farther than this distance (120 m) */
  farAiThrottleRadiusM?: number;
  /** Task 11 Finale: outdoor hill trail waypoints for staged climb archetypes */
  hillPatrolWaypoints?: ReadonlyArray<Vec3Like>;
  /** Task 11 Finale: unstuck node resolver on Urayama hill */
  resolveNearestHillNode?: (pos: Vec3Like) => Vec3Like | null;
}

interface PatrolNode {
  id: string;
  x: number;
  z: number;
  neighbors: readonly string[];
}

const _tmpV1 = new THREE.Vector3();
const _tmpV2 = new THREE.Vector3();
const _tmpDir = new THREE.Vector3();
const _headPos = new THREE.Vector3();

function normalizeAngle(a: number): number {
  let r = a;
  while (r > Math.PI) r -= Math.PI * 2;
  while (r < -Math.PI) r += Math.PI * 2;
  return r;
}

/**
 * Fast 3D ray-vs-AABB slab test for line-of-sight wall & closed door occlusion.
 * Returns true if the segment (p0 -> p1) intersects box b strictly between t in (0.02, 0.98).
 */
export function segmentIntersectsAABB(
  p0x: number,
  p0y: number,
  p0z: number,
  p1x: number,
  p1y: number,
  p1z: number,
  b: ColliderBox
): boolean {
  const dx = p1x - p0x;
  const dy = p1y - p0y;
  const dz = p1z - p0z;

  let tmin = 0.02;
  let tmax = 0.98;

  if (Math.abs(dx) < 1e-6) {
    if (p0x < b.minX || p0x > b.maxX) return false;
  } else {
    const inv = 1 / dx;
    let t1 = (b.minX - p0x) * inv;
    let t2 = (b.maxX - p0x) * inv;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
    }
    tmin = Math.max(tmin, t1);
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return false;
  }

  if (Math.abs(dy) < 1e-6) {
    if (p0y < b.minY || p0y > b.maxY) return false;
  } else {
    const inv = 1 / dy;
    let t1 = (b.minY - p0y) * inv;
    let t2 = (b.maxY - p0y) * inv;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
    }
    tmin = Math.max(tmin, t1);
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return false;
  }

  if (Math.abs(dz) < 1e-6) {
    if (p0z < b.minZ || p0z > b.maxZ) return false;
  } else {
    const inv = 1 / dz;
    let t1 = (b.minZ - p0z) * inv;
    let t2 = (b.maxZ - p0z) * inv;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
    }
    tmin = Math.max(tmin, t1);
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return false;
  }

  return tmax >= tmin;
}

/**
 * Lightweight A* street navigation graph for the outdoor night patrolling creature.
 * Keeps routes strictly along Tsukimidai roads and outside the Urayama Hub safe zone.
 */
export class OutdoorStreetGraph {
  private readonly nodes = new Map<string, PatrolNode>();
  private readonly nodeList: PatrolNode[] = [];

  constructor(nodes: readonly PatrolNode[] = GAME_CONFIG.creature.outdoorPatrolNodes) {
    for (const n of nodes) {
      this.nodes.set(n.id, n);
      this.nodeList.push(n);
    }
  }

  public getNode(id: string): PatrolNode | undefined {
    return this.nodes.get(id);
  }

  public findNearestNode(x: number, z: number): PatrolNode {
    let best = this.nodeList[0];
    let bestD2 = Infinity;
    for (let i = 0; i < this.nodeList.length; i++) {
      const n = this.nodeList[i];
      const d2 = (n.x - x) * (n.x - x) + (n.z - z) * (n.z - z);
      if (d2 < bestD2) {
        bestD2 = d2;
        best = n;
      }
    }
    return best;
  }

  public isInsideHubSafeZone(x: number, z: number): boolean {
    const hub = GAME_CONFIG.hub.shrineCenter;
    const minDist = GAME_CONFIG.hub.safeZoneRadius + GAME_CONFIG.creature.outdoorSafeZoneBufferM;
    return Math.hypot(x - hub.x, z - hub.z) < minDist;
  }

  public findPath(
    fromX: number,
    fromZ: number,
    toX: number,
    toZ: number
  ): Array<{ x: number; y: number; z: number }> {
    let goalX = toX;
    let goalZ = toZ;
    if (this.isInsideHubSafeZone(goalX, goalZ)) {
      goalX = GAME_CONFIG.creature.outdoorHubEntrance.x;
      goalZ = GAME_CONFIG.creature.outdoorHubEntrance.z;
    }

    const startNode = this.findNearestNode(fromX, fromZ);
    const goalNode = this.findNearestNode(goalX, goalZ);

    if (startNode.id === goalNode.id) {
      return [{ x: goalX, y: 0, z: goalZ }];
    }

    const gScore = new Map<string, number>();
    const fScore = new Map<string, number>();
    const cameFrom = new Map<string, string>();
    const open = new Set<string>([startNode.id]);
    const closed = new Set<string>();

    gScore.set(startNode.id, 0);
    fScore.set(startNode.id, Math.hypot(startNode.x - goalNode.x, startNode.z - goalNode.z));

    let found = false;
    while (open.size > 0) {
      let curId = '';
      let bestF = Infinity;
      open.forEach((id) => {
        const f = fScore.get(id) ?? Infinity;
        if (f < bestF) {
          bestF = f;
          curId = id;
        }
      });
      if (!curId) break;
      if (curId === goalNode.id) {
        found = true;
        break;
      }
      open.delete(curId);
      closed.add(curId);

      const cur = this.nodes.get(curId)!;
      const curG = gScore.get(curId) ?? Infinity;

      for (const nbId of cur.neighbors) {
        if (closed.has(nbId)) continue;
        const nb = this.nodes.get(nbId);
        if (!nb || this.isInsideHubSafeZone(nb.x, nb.z)) continue;
        const tentG = curG + Math.hypot(nb.x - cur.x, nb.z - cur.z);
        if (tentG < (gScore.get(nbId) ?? Infinity)) {
          cameFrom.set(nbId, curId);
          gScore.set(nbId, tentG);
          fScore.set(nbId, tentG + Math.hypot(nb.x - goalNode.x, nb.z - goalNode.z));
          open.add(nbId);
        }
      }
    }

    if (!found) {
      return [{ x: goalNode.x, y: 0, z: goalNode.z }];
    }

    const pts: Array<{ x: number; y: number; z: number }> = [];
    let cur: string | undefined = goalNode.id;
    while (cur) {
      const n = this.nodes.get(cur)!;
      pts.push({ x: n.x, y: 0, z: n.z });
      cur = cameFrom.get(cur);
    }
    pts.reverse();

    if (
      Math.hypot(goalX - goalNode.x, goalZ - goalNode.z) > 1.0 &&
      Math.hypot(goalX - goalNode.x, goalZ - goalNode.z) < 14.0 &&
      !this.isInsideHubSafeZone(goalX, goalZ)
    ) {
      pts.push({ x: goalX, y: 0, z: goalZ });
    }
    return pts;
  }
}

/**
 * Modular Creature Kit:
 * Shared uncanny-mascot rig (ICreatureVisual) + swappable ICreatureSkin + pluggable ICreatureBehavior.
 * Supports all 5 Tsukimidai Nights archetypes (Generic, Hostess, Crooner, Collector, Perfectionist, Finale Boss).
 */
export class Creature {
  public readonly id: string;
  public readonly label: string;
  public readonly role: CreatureRole;
  public readonly indoor: boolean;
  public readonly archetypeId: CreatureArchetypeId;
  public readonly furnitureType: FurnitureMonsterType;
  private readonly furnitureProfile: FurnitureMonsterProfile;

  private archetypeCfg: CreatureArchetypeConfig;
  private visual: ICreatureVisual;
  private behavior: ICreatureBehavior;
  private readonly behaviorHost: CreatureBehaviorHost;
  public readonly root = new THREE.Group();

  public readonly position = new THREE.Vector3();
  public yaw = 0;

  private state: CreatureState = 'Sleeping';
  private alertMeter = 0; // 0..1
  private hasEverWoken = false;
  private active = true;
  private hearingMult: number;
  private sightMult: number;
  private visionConeDeg: number;
  private visionRangeM: number;
  private torchRangeMult: number;
  private searchTimeMult: number;
  private alertWakeThreshold: number;
  private alarmResponseMult: number;

  private readonly homePos = new THREE.Vector3();
  private homeYaw = 0;

  // Sensing & chasing memory
  private lastKnownPos = new THREE.Vector3();
  private hasLastKnownPos = false;
  private lastPlayerHeardPos = new THREE.Vector3();
  private hasLastPlayerHeardPos = false;
  private activeAttractorId: string | null = null;
  private attractorLingerTimer = 0;
  private attractorPos = new THREE.Vector3();
  private attractorReached = false;
  private readonly ignoredAttractorIds = new Map<string, number>();
  private canSeePlayerNow = false;
  private loseSightTimer = 0;
  private stateTimer = 0;
  private repathTimer = 0;
  private footstepAccum = 0;
  private currentSpeed = 0;

  // Pathfinding & stuck detection
  private path: Array<{ x: number; y: number; z: number }> = [];
  private pathIndex = 0;
  private stuckCheckPos = new THREE.Vector3();
  private stuckTimer = 0;
  private doorCheckTimer = 0;

  // Searching & hiding-spot inspection
  private searchTargetPos = new THREE.Vector3();
  private hasSearchTarget = false;
  private pendingHideSpot: HidingSpotDef | null = null;
  private inspectHideTimer = 0;
  private readonly checkedSpotCooldowns = new Map<string, number>();

  // Outdoor & school indoor patrol state
  private readonly streetGraph: OutdoorStreetGraph;
  private patrolIdx = 0;
  private indoorPatrolIdx = 0;
  private allyPingCooldownTimer = 0;

  // Grab / caught lock & 0.5s warning rattle -> transform burst state
  private grabbing = false;
  private grabTimer = 0;
  private wakeGraceTimer = 0;
  private pendingTransformBurst = false;
  private wakeTargetState: 'Investigating' | 'Chasing' = 'Investigating';
  private omniscienceChaseTimer = 0;
  private straightChargeSec = 0;
  private lastDesiredYaw = 0;
  private motionElapsed = 0;
  private tvBuzzTimer = 0.6;
  private returningTimer = 0;
  private lastHopOffsetY = 0;
  private lastHopPhase01 = 0;
  private isTraversingStairs = false;
  private stairStartY = 0;
  private stairSegTotalDist = 1;
  private stairTargetWpIndex = -1;
  private lastVisitedRoomId = '';

  // H-IAAC BehaviorTree runtime (velocity lead-intercept chasing + stair/stuck recovery)
  private readonly btRunner = createMonsterChaseBehaviorTree(
    GAME_CONFIG.creature.behaviorTree.selectionMethod,
    GAME_CONFIG.creature.behaviorTree.unstuckCooldownSec
  );
  private readonly btDecision: MonsterBtDecision = createDefaultBtDecision('Sleeping');
  private readonly prevPlayerPosForBt = new THREE.Vector3();
  private readonly estPlayerVel = new THREE.Vector3();
  private hasPrevPlayerPosForBt = false;
  private btSightLostSec = 0;
  private btStuckFlag = false;
  private btActiveNode = 'DormantSleep';

  // Per-frame archetype effect output (vocal tells, Crooner blur/shake/stamina, Collector red alert)
  private frameEffect: CreatureArchetypeFrameEffect = createEmptyFrameEffect();

  // 3D Debug overlay meshes (attached to parent scene)
  private debugGroup: THREE.Group | null = null;
  private debugVisionMesh: THREE.Mesh | null = null;
  private debugVisionMat: THREE.MeshBasicMaterial | null = null;
  private debugHearRing: THREE.LineLoop | null = null;
  private debugHearMat: THREE.LineBasicMaterial | null = null;
  private debugPathLine: THREE.Line | null = null;
  private debugPathMat: THREE.LineBasicMaterial | null = null;
  private debugVisible = false;
  private lastHeardRadius = 6.0;

  constructor(opts: {
    id: string;
    label: string;
    role: CreatureRole;
    indoor: boolean;
    spawnPos: Vec3Like;
    spawnYaw?: number;
    initialState?: CreatureState;
    archetype?: CreatureArchetypeId;
    furnitureType?: FurnitureMonsterType;
    skin?: ICreatureSkin;
    behavior?: ICreatureBehavior;
    visual?: ICreatureVisual;
    streetGraph?: OutdoorStreetGraph;
    hearingMult?: number;
    sightMult?: number;
    searchTimeMult?: number;
    alertWakeThreshold?: number;
    alarmResponseMult?: number;
  }) {
    this.id = opts.id;
    this.label = opts.label;
    this.role = opts.role;
    this.indoor = opts.indoor;
    this.archetypeId = opts.archetype ?? 'generic';
    this.furnitureType = opts.furnitureType ?? archetypeToFurnitureMonster(this.archetypeId);
    this.furnitureProfile = FURNITURE_MONSTER_PROFILES[this.furnitureType];
    this.archetypeCfg = GAME_CONFIG.creature.archetypes[this.archetypeId];

    this.hearingMult = opts.hearingMult ?? this.furnitureProfile.hearingMult;
    this.sightMult = opts.sightMult ?? this.archetypeCfg.sightMultiplier;
    this.visionConeDeg = this.furnitureProfile.visionConeDeg;
    this.visionRangeM = this.furnitureProfile.visionRangeM;
    this.torchRangeMult = this.archetypeCfg.torchRangeMultiplier;
    this.searchTimeMult = opts.searchTimeMult ?? 1.0;
    this.alertWakeThreshold = opts.alertWakeThreshold ?? this.archetypeCfg.alertWakeThreshold;
    this.alarmResponseMult = opts.alarmResponseMult ?? 1.0;

    // Preserve unused skin param cleanly for backward compatibility
    void (opts.skin ?? createSkinForArchetype(this.archetypeId, opts.indoor ? 'indoor' : 'street'));
    this.visual = opts.visual ?? createFurnitureMonsterVisual(this.furnitureType);
    this.behavior = opts.behavior ?? createBehaviorForArchetype(this.archetypeId);
    this.streetGraph = opts.streetGraph ?? new OutdoorStreetGraph();

    this.behaviorHost = {
      creature: this,
      position: this.position,
      indoor: this.indoor,
      getState: () => this.state,
      getAlert01: () => this.alertMeter,
      canSeePlayer: () => this.canSeePlayerNow,
      setTargetAndInvestigate: (pos: Vec3Like, wakeIfSleeping = true) => {
        this.lastKnownPos.set(pos.x, pos.y, pos.z);
        this.hasLastKnownPos = true;
        if (this.state === 'Sleeping') {
          if (wakeIfSleeping) {
            this.wakeIntoInvestigate(this.activeWakeCallback);
          }
        } else {
          this.alertMeter = 1;
          this.pendingHideSpot = null;
          this.inspectHideTimer = 0;
          this.transitionState('Investigating');
          this.repathTimer = 0;
        }
      },
      startRoomSearch: (searchDurationSec?: number) => {
        if (this.state === 'Sleeping') {
          this.hasEverWoken = true;
          this.activeWakeCallback?.(this);
        }
        this.alertMeter = Math.max(this.alertMeter, 0.85);
        this.transitionState('Searching');
        this.stateTimer =
          (searchDurationSec ?? GAME_CONFIG.difficulty.presets.normal.searchTimeSec) *
          this.searchTimeMult;
        this.hasSearchTarget = false;
        this.repathTimer = 0;
      },
      addSearchTime: (extraSec: number) => {
        this.stateTimer = Math.min(45, this.stateTimer + extraSec);
      },
      isSpotOnCooldown: (spotId: string) => this.checkedSpotCooldowns.has(spotId),
      getCurrentSpeed: () => this.currentSpeed,
    };

    this.root.name = `creature_${opts.id}`;
    this.root.add(this.visual.root);

    this.homePos.set(opts.spawnPos.x, opts.spawnPos.y, opts.spawnPos.z);
    this.homeYaw = opts.spawnYaw ?? 0;
    this.position.copy(this.homePos);
    this.yaw = this.homeYaw;
    this.stuckCheckPos.copy(this.homePos);
    this.state = opts.initialState ?? (opts.role === 'house_sleeper' ? 'Sleeping' : 'Investigating');
    if (this.state === 'Searching') {
      this.stateTimer = GAME_CONFIG.difficulty.presets.normal.searchTimeSec * this.searchTimeMult;
    }

    this.syncTransform();
  }

  private activeWakeCallback?: (creature: Creature) => void;

  public getArchetypeId(): CreatureArchetypeId {
    return this.archetypeId;
  }

  public getFurnitureType(): FurnitureMonsterType {
    return this.furnitureType;
  }

  public getFurnitureProfile(): FurnitureMonsterProfile {
    return this.furnitureProfile;
  }

  public isWakeWarningActive(): boolean {
    return this.wakeGraceTimer > 0;
  }

  public getArchetypeConfig(): CreatureArchetypeConfig {
    return this.archetypeCfg;
  }

  public getBehavior(): ICreatureBehavior {
    return this.behavior;
  }

  public getFrameEffect(): CreatureArchetypeFrameEffect {
    return this.frameEffect;
  }

  public getStateTimerRemaining(): number {
    return this.stateTimer;
  }

  /**
   * State 2B — Last Item Collectible Trigger:
   * Automatically awakens ALL dormant furniture monsters in the house, giving them the player's location
   * so they shatter their disguise (0.5 s rattle -> smoke transform burst) and enter Chase Mode together.
   */
  public triggerLastItemAwakening(
    playerPos: Vec3Like,
    staggerSec = 0,
    onWakeUp?: (creature: Creature) => void
  ): void {
    if (!this.active || this.grabbing) return;
    this.lastKnownPos.set(playerPos.x, playerPos.y, playerPos.z);
    this.hasLastKnownPos = true;
    this.omniscienceChaseTimer = FURNITURE_MONSTER_RULES.lastItemOmniscienceSec;
    this.loseSightTimer = FURNITURE_MONSTER_RULES.loseSightGraceSec;
    this.alertMeter = 1;
    this.activeAttractorId = null;
    this.pendingHideSpot = null;
    this.inspectHideTimer = 0;

    if (this.state === 'Sleeping' || this.state === 'Suspicious') {
      this.wakeWithWarning('Chasing', onWakeUp ?? this.activeWakeCallback, staggerSec);
    } else {
      this.hasEverWoken = true;
      this.transitionState('Chasing');
      this.repathTimer = 0;
    }
  }

  /** Swap skin live on the shared uncanny-mascot rig (or future GLB skin adapter). */
  public setSkin(skin: ICreatureSkin): void {
    this.visual.setSkin?.(skin);
  }

  /** Swap pluggable AI behavior component at runtime. */
  public setBehavior(nextBehavior: ICreatureBehavior): void {
    this.behavior = nextBehavior;
    this.behavior.onReset?.();
  }

  /** Swap full visual rig at runtime (e.g., drop in an original GLB AnimationMixer adapter later). */
  public setVisual(nextVisual: ICreatureVisual): void {
    this.root.remove(this.visual.root);
    this.visual.dispose();
    this.visual = nextVisual;
    this.root.add(this.visual.root);
  }

  public setQuality(quality: QualityTier): void {
    this.visual.setQuality(quality);
  }

  public setActive(active: boolean): void {
    this.active = active;
    this.root.visible = active;
    if (this.debugGroup) {
      this.debugGroup.visible = active && this.debugVisible;
    }
  }

  public isActive(): boolean {
    return this.active;
  }

  public getState(): CreatureState {
    return this.state;
  }

  public getAlert01(): number {
    return this.alertMeter;
  }

  public hasWoken(): boolean {
    return this.hasEverWoken;
  }

  public getWakeGraceRemaining(): number {
    return this.wakeGraceTimer;
  }

  public getPath(): ReadonlyArray<{ x: number; y: number; z: number }> {
    return this.path;
  }

  public getActiveAttractorId(): string | null {
    return this.activeAttractorId;
  }

  public getAttractorLingerRemaining(): number {
    return this.attractorLingerTimer;
  }

  public getLastPlayerHeardPos(): { x: number; y: number; z: number } | null {
    if (!this.hasLastPlayerHeardPos) return null;
    return { x: this.lastPlayerHeardPos.x, y: this.lastPlayerHeardPos.y, z: this.lastPlayerHeardPos.z };
  }

  /** Dev-menu & test helper to force any creature state immediately. */
  public forceState(next: CreatureState, targetPos?: Vec3Like): void {
    this.grabbing = false;
    this.grabTimer = 0;
    this.wakeGraceTimer = 0;
    this.pendingTransformBurst = false;
    if (targetPos) {
      this.lastKnownPos.set(targetPos.x, targetPos.y, targetPos.z);
      this.hasLastKnownPos = true;
    }
    const wasDormant = this.state === 'Sleeping';
    this.transitionState(next);
    if (next === 'Sleeping') {
      this.alertMeter = 0;
      this.omniscienceChaseTimer = 0;
      this.visual.setHopState?.(0, 0);
    } else {
      this.hasEverWoken = true;
      this.alertMeter = next === 'Suspicious' ? 0.55 : 1.0;
      if (wasDormant) {
        this.visual.triggerTransformBurst?.();
      }
    }
    if (next === 'Suspicious') {
      this.stateTimer = GAME_CONFIG.creature.suspiciousDurationSec;
    } else if (next === 'Searching') {
      this.stateTimer = FURNITURE_MONSTER_RULES.searchDurationSec;
      this.hasSearchTarget = false;
    } else if (next === 'Chasing') {
      this.loseSightTimer = FURNITURE_MONSTER_RULES.loseSightGraceSec;
    }
    this.repathTimer = 0;
  }

  /** Notifies archetype behavior (e.g. Perfectionist) that the player hid in a spot. */
  public recordPlayerHideSpot(spotId: string, roomId?: string): void {
    this.behavior.onPlayerHidInSpot?.(spotId, roomId);
  }

  public getHeadWorldPosition(out = new THREE.Vector3()): THREE.Vector3 {
    this.root.updateMatrixWorld(true);
    this.visual.headAnchor.getWorldPosition(out);
    return out;
  }

  public setCutsceneHeadTilt(radians: number): void {
    this.visual.setCutsceneHeadTilt?.(radians);
  }

  public updateCutsceneVisual(dt: number): void {
    if (!this.active) return;
    this.visual.updateAnimation('sleep', dt, 0, this.alertMeter);
    this.syncTransform();
  }

  public resetToHome(initialState?: CreatureState): void {
    this.position.copy(this.homePos);
    this.yaw = this.homeYaw;
    this.state = initialState ?? (this.role === 'house_sleeper' ? 'Sleeping' : 'Investigating');
    this.alertMeter = 0;
    this.hasEverWoken = false;
    this.canSeePlayerNow = false;
    this.hasLastKnownPos = false;
    this.hasLastPlayerHeardPos = false;
    this.activeAttractorId = null;
    this.attractorLingerTimer = 0;
    this.attractorReached = false;
    this.ignoredAttractorIds.clear();
    this.loseSightTimer = 0;
    this.stateTimer = 0;
    this.repathTimer = 0;
    this.currentSpeed = 0;
    this.path = [];
    this.pathIndex = 0;
    this.pendingHideSpot = null;
    this.inspectHideTimer = 0;
    this.hasSearchTarget = false;
    this.grabbing = false;
    this.grabTimer = 0;
    this.wakeGraceTimer = 0;
    this.pendingTransformBurst = false;
    this.wakeTargetState = 'Investigating';
    this.omniscienceChaseTimer = 0;
    this.straightChargeSec = 0;
    this.motionElapsed = 0;
    this.returningTimer = 0;
    this.lastHopOffsetY = 0;
    this.lastHopPhase01 = 0;
    this.visual.setHopState?.(0, 0);
    this.patrolIdx = 0;
    this.checkedSpotCooldowns.clear();
    this.stuckCheckPos.copy(this.position);
    this.stuckTimer = 0;
    this.isTraversingStairs = false;
    this.stairTargetWpIndex = -1;
    this.btRunner.reset();
    this.btSightLostSec = 0;
    this.btStuckFlag = false;
    this.hasPrevPlayerPosForBt = false;
    this.estPlayerVel.set(0, 0, 0);
    this.btActiveNode = (initialState ?? 'Sleeping') === 'Sleeping' ? 'DormantSleep' : (initialState ?? 'Sleeping');
    this.frameEffect = createEmptyFrameEffect();
    this.behavior.onReset?.();
    this.syncTransform();
  }

  public getBehaviorTreeTrace(): string {
    return this.btActiveNode;
  }

  public teleportTo(pos: Vec3Like, yaw?: number): void {
    this.position.set(pos.x, pos.y, pos.z);
    if (yaw !== undefined) {
      this.yaw = yaw;
    }
    this.path = [];
    this.pathIndex = 0;
    this.isTraversingStairs = false;
    this.stairTargetWpIndex = -1;
    this.btStuckFlag = false;
    this.stuckCheckPos.copy(this.position);
    this.stuckTimer = 0;
    this.syncTransform();
  }

  public forceWakeAndInvestigate(pos: Vec3Like): void {
    this.hasEverWoken = true;
    this.wakeGraceTimer = 0;
    this.alertMeter = Math.max(this.alertMeter, 0.72);
    this.forceState('Investigating', pos);
  }

  /**
   * Attaches 3D debug meshes (archetype-accurate vision cone, hearing circle, A* path line) to a scene.
   */
  public attachDebugToScene(scene: THREE.Scene): void {
    if (!this.debugGroup) {
      this.debugGroup = new THREE.Group();
      this.debugGroup.name = `creature_debug_${this.id}`;

      const halfAngle = THREE.MathUtils.degToRad(this.visionConeDeg * 0.5);
      const segs = 24;
      const coneVerts: number[] = [];
      for (let i = 0; i < segs; i++) {
        const a0 = -halfAngle + (i / segs) * (halfAngle * 2);
        const a1 = -halfAngle + ((i + 1) / segs) * (halfAngle * 2);
        coneVerts.push(0, 0.08, 0);
        coneVerts.push(Math.sin(a0), 0.08, Math.cos(a0));
        coneVerts.push(Math.sin(a1), 0.08, Math.cos(a1));
      }
      const coneGeo = new THREE.BufferGeometry();
      coneGeo.setAttribute('position', new THREE.Float32BufferAttribute(coneVerts, 3));
      this.debugVisionMat = new THREE.MeshBasicMaterial({
        color: '#2ce874',
        transparent: true,
        opacity: 0.24,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      this.debugVisionMesh = new THREE.Mesh(coneGeo, this.debugVisionMat);
      this.debugGroup.add(this.debugVisionMesh);

      const ringPts: THREE.Vector3[] = [];
      for (let i = 0; i < 32; i++) {
        const ang = (i / 32) * Math.PI * 2;
        ringPts.push(new THREE.Vector3(Math.cos(ang), 0.09, Math.sin(ang)));
      }
      const ringGeo = new THREE.BufferGeometry().setFromPoints(ringPts);
      this.debugHearMat = new THREE.LineBasicMaterial({
        color: '#f5b030',
        transparent: true,
        opacity: 0.65,
      });
      this.debugHearRing = new THREE.LineLoop(ringGeo, this.debugHearMat);
      this.debugGroup.add(this.debugHearRing);

      const pathGeo = new THREE.BufferGeometry();
      pathGeo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(3 * 64), 3));
      pathGeo.setDrawRange(0, 0);
      this.debugPathMat = new THREE.LineBasicMaterial({
        color: '#38bdf8',
        transparent: true,
        opacity: 0.9,
      });
      this.debugPathLine = new THREE.Line(pathGeo, this.debugPathMat);
      this.debugPathLine.frustumCulled = false;
      this.debugGroup.add(this.debugPathLine);
    }

    if (this.debugGroup.parent !== scene) {
      this.debugGroup.parent?.remove(this.debugGroup);
      scene.add(this.debugGroup);
    }
    this.debugGroup.visible = this.active && this.debugVisible;
  }

  public detachDebugFromScene(): void {
    if (this.debugGroup && this.debugGroup.parent) {
      this.debugGroup.parent.remove(this.debugGroup);
    }
  }

  public setDebugVisible(visible: boolean): void {
    this.debugVisible = visible;
    if (this.debugGroup) {
      this.debugGroup.visible = this.active && visible;
    }
  }

  /** House 6 School Ally Ping: when companion enters Chasing, switch to Investigating at that spot. */
  public receiveAllyPing(targetPos: Vec3Like): boolean {
    if (!this.active || this.grabbing || this.state === 'Chasing') return false;
    this.lastKnownPos.set(targetPos.x, targetPos.y, targetPos.z);
    this.hasLastKnownPos = true;
    this.activeAttractorId = null;
    this.pendingHideSpot = null;
    this.alertMeter = Math.max(this.alertMeter, 0.9);
    if (this.state === 'Sleeping') {
      this.hasEverWoken = true;
      this.transitionState('Investigating');
    } else {
      this.transitionState('Investigating');
    }
    this.repathTimer = 0;
    return true;
  }

  /**
   * House 6 School PA System affinity:
   * - Crooner is strongly attracted to 'song'
   * - Hostess is strongly attracted to 'name_call'
   * - Both react mildly to 'chime'
   */
  public handleSchoolPaBroadcast(sound: 'chime' | 'song' | 'name_call', pos: Vec3Like): boolean {
    if (!this.active || this.grabbing || this.state === 'Chasing') return false;
    const isStrong =
      (sound === 'song' && this.archetypeId === 'crooner') ||
      (sound === 'name_call' && this.archetypeId === 'hostess');
    const isMild = sound === 'chime';
    if (!isStrong && !isMild) return false;

    const baseR = GAME_CONFIG.school.paAttractorRadius;
    const effR = baseR * (isStrong ? GAME_CONFIG.school.paStrongAffinityMult : GAME_CONFIG.school.paMildAffinityMult);
    const dist = Math.hypot(pos.x - this.position.x, pos.z - this.position.z);
    if (dist > effR) return false;

    this.activeAttractorId = `school_pa_${sound}`;
    this.attractorPos.set(pos.x, pos.y, pos.z);
    this.attractorLingerTimer = isStrong
      ? GAME_CONFIG.school.paAttractorDurationSec
      : GAME_CONFIG.school.paAttractorDurationSec * 0.45;
    this.attractorReached = false;
    this.lastKnownPos.set(pos.x, pos.y, pos.z);
    this.hasLastKnownPos = true;
    this.alertMeter = Math.max(this.alertMeter, isStrong ? 1.0 : 0.65);
    this.transitionState('Investigating');
    this.repathTimer = 0;
    return true;
  }

  /**
   * Processes a gameEventBus 'noise' event (position, radius, source, indoor).
   * Returns true if the creature heard the noise.
   */
  public onNoiseEvent(
    evt: GameEventMap['noise'],
    difficulty: DifficultyLevel,
    onWakeUp?: (creature: Creature) => void
  ): boolean {
    if (!this.active || this.grabbing) return false;
    if (evt.indoor !== this.indoor) return false;
    if (evt.source === 'creature_door' || evt.source === 'creature_step') return false;

    this.activeWakeCallback = onWakeUp;

    const diff = GAME_CONFIG.difficulty.presets[difficulty];
    const effRadius = Math.max(
      FURNITURE_MONSTER_RULES.minTriggerHearingRangeM,
      evt.radius * diff.hearingMultiplier * this.hearingMult * 1.45
    );
    this.lastHeardRadius = Math.max(3.0, effRadius);

    const dx = evt.position.x - this.position.x;
    const dz = evt.position.z - this.position.z;
    const dy = Math.abs(evt.position.y - this.position.y);
    const floorAtten = this.indoor && dy > 1.8 ? 2.0 : 0;
    const dist = Math.hypot(dx, dz) + floorAtten;

    // State 1 -> State 2A: Dormant furniture ONLY wakes when Noise Radius > Trigger Threshold (5.2 m)
    // Walking calmly (5.0 m) or crouching (2.0 m) produces ZERO reaction, movement, or sound.
    if (this.state === 'Sleeping') {
      const triggered = shouldNoiseTriggerDormantMonster({
        noiseRadiusM: evt.radius,
        distanceM: dist,
        hearingMultiplier: this.hearingMult,
        difficultyHearingMultiplier: diff.hearingMultiplier,
      });
      if (!triggered) return false;
      if (!this.indoor && this.streetGraph.isInsideHubSafeZone(evt.position.x, evt.position.z)) {
        return false;
      }
      this.lastKnownPos.set(evt.position.x, evt.position.y, evt.position.z);
      this.hasLastKnownPos = true;
      this.lastPlayerHeardPos.set(evt.position.x, evt.position.y, evt.position.z);
      this.hasLastPlayerHeardPos = true;
      this.wakeWithWarning('Investigating', onWakeUp);
      return true;
    }

    if (dist > effRadius) return false;

    if (!this.indoor && this.streetGraph.isInsideHubSafeZone(evt.position.x, evt.position.z)) {
      return false;
    }

    // Track last non-attractor player noise position so after lingering at an attractor the creature follows up!
    const srcLower = evt.source.toLowerCase();
    const isAttractorSound =
      srcLower.startsWith('attractor_') ||
      srcLower.includes('radio_warped') ||
      srcLower.includes('tv_static') ||
      srcLower.includes('music_box');
    if (!isAttractorSound) {
      this.lastPlayerHeardPos.set(evt.position.x, evt.position.y, evt.position.z);
      this.hasLastPlayerHeardPos = true;
    }

    // Let archetype behavior intercept or ignore noise (e.g. Crooner distractions, Hostess mess priority)
    if (this.behavior.onNoise) {
      const verdict = this.behavior.onNoise(evt, dist, effRadius, this.behaviorHost);
      if (verdict === 'ignore') return false;
      if (verdict === 'handled') return true;
    }

    this.lastKnownPos.set(evt.position.x, evt.position.y, evt.position.z);
    this.hasLastKnownPos = true;

    if (this.state === 'Suspicious') {
      if (evt.radius > FURNITURE_MONSTER_RULES.noiseTriggerThresholdM) {
        this.wakeWithWarning('Investigating', onWakeUp);
      } else {
        this.stateTimer = GAME_CONFIG.creature.suspiciousDurationSec;
      }
      return true;
    }

    if (this.state === 'Returning' || this.state === 'Searching' || this.state === 'Investigating') {
      // Quiet crouch steps do not redirect an awake monster across the house unless very close
      if (evt.radius <= FURNITURE_MONSTER_RULES.noiseTriggerThresholdM && dist > evt.radius) {
        return false;
      }
      this.alertMeter = 1;
      this.pendingHideSpot = null;
      this.inspectHideTimer = 0;
      this.transitionState('Investigating');
      this.repathTimer = 0;
      return true;
    }

    if (this.state === 'Chasing' && !this.canSeePlayerNow) {
      this.repathTimer = 0;
    }
    return true;
  }

  /**
   * State 2 Warning -> Transform sequence:
   * 1) Vibrates for 0.5 s with creepy metallic rattle ('furniture_rattle')
   * 2) Instantly bursts smoke + spectral glow ('furniture_transform') into Monster Chase Form
   */
  private wakeWithWarning(
    targetState: 'Investigating' | 'Chasing',
    onWakeUp?: (creature: Creature) => void,
    staggerSec = 0
  ): void {
    this.alertMeter = 1;
    const wasFirstWake = !this.hasEverWoken;
    this.hasEverWoken = true;
    this.wakeTargetState = targetState;
    this.wakeGraceTimer = FURNITURE_MONSTER_RULES.warningDurationSec + Math.max(0, staggerSec);
    this.pendingTransformBurst = true;
    this.transitionState(targetState);
    this.repathTimer = 0;
    audioEngine.playSfx('furniture_rattle', this.position, 0.95, 0);
    if (wasFirstWake) {
      onWakeUp?.(this);
    }
  }

  private wakeIntoInvestigate(onWakeUp?: (creature: Creature) => void): void {
    this.wakeWithWarning('Investigating', onWakeUp);
  }

  private transitionState(next: CreatureState): void {
    if (this.state === next) return;
    this.state = next;
    this.stuckTimer = 0;
    this.stuckCheckPos.copy(this.position);
    if (next === 'Returning') {
      this.returningTimer = 0;
    }
    if (next !== 'Searching') {
      this.pendingHideSpot = null;
      this.inspectHideTimer = 0;
      this.hasSearchTarget = false;
    }
    if (next !== 'Chasing') {
      this.straightChargeSec = 0;
    }
  }

  public getEffectiveVisionRange(
    diff: DifficultyPresetConfig,
    playerInDarkness: boolean,
    playerTorchOn = false,
    playerInLitRoom = false,
    allHouseLightsOff = false
  ): number {
    if (this.archetypeId === 'perfectionist' && allHouseLightsOff && !playerTorchOn) {
      return 0;
    }
    const baseRange = this.visionRangeM * this.sightMult * diff.visionRangeMultiplier;
    if (playerTorchOn && this.torchRangeMult > 1.0) {
      // Torchlight spotted from 2x range for The Collector (18 m -> 36 m)
      return baseRange * this.torchRangeMult;
    }
    if (this.archetypeId === 'perfectionist' && playerInLitRoom) {
      return baseRange * GAME_CONFIG.smartHome.motionLightVisionMult;
    }
    return playerInDarkness ? baseRange * GAME_CONFIG.creature.darkVisionFactor : baseRange;
  }

  private evaluateVision(ctx: CreatureUpdateContext, diff: DifficultyPresetConfig): boolean {
    if (ctx.playerIndoor !== this.indoor) return false;
    if (!this.indoor && ctx.playerInSafeZone) return false;
    if (ctx.playerHiding.active && !ctx.playerHiding.transitioning) return false;
    if (this.archetypeId === 'perfectionist' && ctx.allHouseLightsOff && !ctx.playerTorchOn) {
      return false;
    }

    const maxRange = this.getEffectiveVisionRange(
      diff,
      ctx.playerInDarkness,
      Boolean(ctx.playerTorchOn),
      Boolean(ctx.playerInLitRoom),
      Boolean(ctx.allHouseLightsOff)
    );
    if (maxRange <= 0.05) return false;

    const eyeY = this.position.y + this.furnitureProfile.eyeHeightM * (this.indoor ? 0.96 : 1.0);
    const dx = ctx.playerEyePos.x - this.position.x;
    const dy = ctx.playerEyePos.y - eyeY;
    const dz = ctx.playerEyePos.z - this.position.z;
    const dist = Math.hypot(dx, dy, dz);
    if (dist > maxRange) return false;
    if (this.indoor && Math.abs(ctx.playerPos.y - this.position.y) > 2.2) return false;

    const fwdX = Math.sin(this.yaw);
    const fwdZ = Math.cos(this.yaw);
    const horizDist = Math.hypot(dx, dz);
    if (horizDist > 0.25) {
      const cosAng = (dx * fwdX + dz * fwdZ) / horizDist;
      const minCos = Math.cos(THREE.MathUtils.degToRad(this.visionConeDeg * 0.5));
      if (cosAng < minCos) return false;
    }

    const blockers = ctx.sightBlockers;
    for (let i = 0; i < blockers.length; i++) {
      const b = blockers[i];
      if (
        segmentIntersectsAABB(
          this.position.x,
          eyeY,
          this.position.z,
          ctx.playerEyePos.x,
          ctx.playerEyePos.y,
          ctx.playerEyePos.z,
          b
        )
      ) {
        return false;
      }
    }
    return true;
  }

  private farAiAccum = 0;

  /** Task 11 Finale: knockback push (e.g. Summit Boss pushed back 3 m when a correct lantern is lit) */
  public pushBack(fromPos: Vec3Like, distanceM: number, getFloorHeight?: (x: number, y: number, z: number) => number): void {
    const dx = this.position.x - fromPos.x;
    const dz = this.position.z - fromPos.z;
    const len = Math.hypot(dx, dz) || 1;
    this.position.x += (dx / len) * distanceM;
    this.position.z += (dz / len) * distanceM;
    if (getFloorHeight) {
      this.position.y = getFloorHeight(this.position.x, this.position.y, this.position.z);
    }
    this.syncTransform();
  }

  public setSmileScale(scale01: number): void {
    this.visual.setSmileScale?.(scale01);
  }

  public update(ctx: CreatureUpdateContext): CreatureArchetypeFrameEffect {
    this.frameEffect = createEmptyFrameEffect();
    if (!this.active) return this.frameEffect;

    // Performance budget: >120 m away runs AI at 2 Hz instead of every frame
    const throttleR = ctx.farAiThrottleRadiusM ?? 0;
    if (throttleR > 0 && !this.grabbing) {
      const dToP = Math.hypot(
        ctx.playerPos.x - this.position.x,
        ctx.playerPos.z - this.position.z
      );
      if (dToP > throttleR) {
        this.farAiAccum += ctx.dt;
        const stepSec = 1 / Math.max(0.5, GAME_CONFIG.finale.climb.farAiUpdateHz);
        if (this.farAiAccum < stepSec) {
          this.syncTransform();
          return this.frameEffect;
        }
        ctx = { ...ctx, dt: this.farAiAccum };
        this.farAiAccum = 0;
      } else {
        this.farAiAccum = 0;
      }
    }

    this.activeWakeCallback = ctx.onWakeUp;
    const dt = ctx.dt;
    const baseDiff = GAME_CONFIG.difficulty.presets[ctx.difficulty];
    const assistMult = ctx.storyAssist ? GAME_CONFIG.finale.storyAssist.creatureSpeedMult : 1.0;
    const assistDetect = ctx.storyAssist ? GAME_CONFIG.finale.storyAssist.detectionRateMult : 1.0;
    const ngPlusMult = ctx.newGamePlus ? GAME_CONFIG.finale.newGamePlus.creatureSpeedMult : 1.0;
    const diff: DifficultyPresetConfig = {
      ...baseDiff,
      walkSpeedMultiplier: baseDiff.walkSpeedMultiplier * assistMult * ngPlusMult,
      chaseSpeedMultiplier: baseDiff.chaseSpeedMultiplier * assistMult * ngPlusMult,
      alertFillMultiplier: baseDiff.alertFillMultiplier * assistDetect,
      visionRangeMultiplier: baseDiff.visionRangeMultiplier * (ctx.storyAssist ? 0.9 : 1.0),
    };

    if (this.checkedSpotCooldowns.size > 0) {
      this.checkedSpotCooldowns.forEach((t, k) => {
        if (t - dt <= 0) this.checkedSpotCooldowns.delete(k);
        else this.checkedSpotCooldowns.set(k, t - dt);
      });
    }

    if (this.grabbing) {
      this.grabTimer += dt;
      const toPlayerYaw = Math.atan2(
        ctx.playerPos.x - this.position.x,
        ctx.playerPos.z - this.position.z
      );
      this.yaw = this.dampAngle(this.yaw, toPlayerYaw, 18, dt);
      this.currentSpeed = 0;
      this.visual.updateAnimation('grab', dt, 0, 1);
      this.syncTransform();
      this.updateDebugOverlay(diff, ctx.playerInDarkness, Boolean(ctx.playerTorchOn));
      return this.frameEffect;
    }

    if (this.wakeGraceTimer > 0) {
      this.wakeGraceTimer = Math.max(0, this.wakeGraceTimer - dt);
      if (this.hasLastKnownPos) {
        const lookYaw = Math.atan2(
          this.lastKnownPos.x - this.position.x,
          this.lastKnownPos.z - this.position.z
        );
        this.yaw = this.dampAngle(this.yaw, lookYaw, 7.5, dt);
      }
      this.currentSpeed = 0;
      this.visual.updateAnimation('wake', dt, 0, this.alertMeter);
      this.syncTransform();
      if (this.wakeGraceTimer <= 0 && this.pendingTransformBurst) {
        this.pendingTransformBurst = false;
        this.visual.triggerTransformBurst?.();
        audioEngine.playSfx('furniture_transform', this.position, 0.95, 0);
        this.transitionState(this.wakeTargetState);
        this.repathTimer = 0;
      }
      this.updateDebugOverlay(diff, ctx.playerInDarkness, Boolean(ctx.playerTorchOn));
      return this.frameEffect;
    }

    if (this.allyPingCooldownTimer > 0) {
      this.allyPingCooldownTimer = Math.max(0, this.allyPingCooldownTimer - dt);
    }

    // House 6 School Bell & Assembly override: drop task & stand facing Gym Stage when awake!
    if (ctx.schoolAssemblyTarget && this.state !== 'Sleeping') {
      this.activeAttractorId = null;
      this.pendingHideSpot = null;
      const target = ctx.schoolAssemblyTarget.pos;
      const distStage = Math.hypot(target.x - this.position.x, target.z - this.position.z);
      const sameFloor = Math.abs(target.y - this.position.y) < 1.5;
      const walkSpd =
        this.furnitureProfile.walkSpeed *
        diff.walkSpeedMultiplier *
        (this.indoor ? GAME_CONFIG.creature.indoorSpeedMultiplier : 1.0) *
        1.1;
      if (distStage > 1.15 || !sameFloor) {
        this.repathTimer -= dt;
        if (this.repathTimer <= 0) {
          this.repathTimer = 0.65;
          this.computePathTo(target, ctx);
        }
        this.followPath(walkSpd, ctx, false);
        this.visual.updateAnimation('walk', dt, this.currentSpeed, 0.5);
      } else {
        this.currentSpeed = 0;
        this.yaw = this.dampAngle(this.yaw, ctx.schoolAssemblyTarget.faceYaw, 6, dt);
        this.visual.updateAnimation('search', dt, 0, 0.35);
      }
      this.position.y = ctx.getFloorHeight(this.position.x, this.position.y, this.position.z);
      this.syncTransform();
      this.updateDebugOverlay(diff, ctx.playerInDarkness, Boolean(ctx.playerTorchOn));
      return this.frameEffect;
    }

    // State 1 Dormant: 100% blind & motionless normal furniture until woken by noise or Last Item Trigger
    const canEvalVision = this.state !== 'Sleeping';
    this.canSeePlayerNow = canEvalVision ? this.evaluateVision(ctx, diff) : false;

    if (this.canSeePlayerNow) {
      this.lastKnownPos.copy(ctx.playerPos);
      this.hasLastKnownPos = true;
      this.loseSightTimer = FURNITURE_MONSTER_RULES.loseSightGraceSec;
      this.alertMeter = 1;
      if (!this.hasEverWoken) {
        this.hasEverWoken = true;
        ctx.onWakeUp?.(this);
      }
      ctx.onPlayerSeen?.(this);
      if (this.state !== 'Chasing') {
        this.transitionState('Chasing');
        this.repathTimer = 0;
        // House 6 Ally Ping: when one enters Chasing, ping companion to Investigate that position!
        if (ctx.allyCreature && this.allyPingCooldownTimer <= 0) {
          const allyDist = this.position.distanceTo(ctx.allyCreature.position);
          if (allyDist <= GAME_CONFIG.school.allyPingRangeM) {
            this.allyPingCooldownTimer = GAME_CONFIG.school.allyPingCooldownSec;
            if (ctx.allyCreature.receiveAllyPing(ctx.playerPos)) {
              ctx.onAllyPing?.(this, { x: ctx.playerPos.x, y: ctx.playerPos.y, z: ctx.playerPos.z });
            }
          }
        }
      }
    }

    // Track Last-Item Awakening omniscience window (decays quickly if player hides so hiding always works!)
    if (this.omniscienceChaseTimer > 0) {
      const playerHidden = ctx.playerHiding.active && !ctx.playerHiding.transitioning;
      if (playerHidden) {
        this.omniscienceChaseTimer = Math.max(0, this.omniscienceChaseTimer - dt * 8.0);
      } else {
        this.omniscienceChaseTimer = Math.max(0, this.omniscienceChaseTimer - dt);
        if (ctx.playerIndoor === this.indoor) {
          this.lastKnownPos.copy(ctx.playerPos);
          this.hasLastKnownPos = true;
          this.loseSightTimer = Math.max(this.loseSightTimer, 1.5);
        }
      }
    }

    if (this.ignoredAttractorIds.size > 0) {
      this.ignoredAttractorIds.forEach((t, k) => {
        if (t - dt <= 0) this.ignoredAttractorIds.delete(k);
        else this.ignoredAttractorIds.set(k, t - dt);
      });
    }

    // Generic Attractor sensing (radio / TV / jukebox / music box): lures creature, lingers ~20 s, then checks last heard player pos!
    if (ctx.activeAttractors && !this.canSeePlayerNow) {
      const activeList = ctx.activeAttractors;
      if (this.activeAttractorId) {
        const curAtt = activeList.find((a) => a.id === this.activeAttractorId);
        if (!curAtt) {
          // Attractor was switched off -> head to last heard player position if available!
          this.activeAttractorId = null;
          this.attractorLingerTimer = 0;
          this.attractorReached = false;
          if (this.hasLastPlayerHeardPos) {
            this.lastKnownPos.copy(this.lastPlayerHeardPos);
            this.hasLastKnownPos = true;
            this.transitionState('Investigating');
            this.repathTimer = 0;
          }
        } else {
          this.attractorPos.set(curAtt.position.x, curAtt.position.y, curAtt.position.z);
          this.lastKnownPos.copy(this.attractorPos);
          this.hasLastKnownPos = true;
        }
      } else if (activeList.length > 0 && this.state !== 'Chasing') {
        let bestAtt: ActiveAttractorInfo | null = null;
        let bestDist = Infinity;
        for (let i = 0; i < activeList.length; i++) {
          const att = activeList[i];
          if (att.indoor !== this.indoor) continue;
          if (this.ignoredAttractorIds.has(att.id)) continue;
          const effR = att.radius * diff.hearingMultiplier * this.hearingMult;
          const dy = Math.abs(att.position.y - this.position.y);
          const floorAtten = this.indoor && dy > 1.8 ? 2.0 : 0;
          const dist = Math.hypot(att.position.x - this.position.x, att.position.z - this.position.z) + floorAtten;
          if (dist <= effR && dist < bestDist) {
            bestDist = dist;
            bestAtt = att;
          }
        }
        if (bestAtt) {
          this.activeAttractorId = bestAtt.id;
          this.attractorLingerTimer = bestAtt.lingerSec;
          this.attractorReached = false;
          this.attractorPos.set(bestAtt.position.x, bestAtt.position.y, bestAtt.position.z);
          this.lastKnownPos.copy(this.attractorPos);
          this.hasLastKnownPos = true;
          if (this.state === 'Sleeping' || this.state === 'Suspicious') {
            this.wakeIntoInvestigate(ctx.onWakeUp);
          } else {
            this.alertMeter = 1;
            this.transitionState('Investigating');
            this.repathTimer = 0;
          }
        }
      }
    } else if (this.canSeePlayerNow && this.activeAttractorId) {
      // Spotting the player immediately breaks attractor fascination
      this.activeAttractorId = null;
      this.attractorLingerTimer = 0;
      this.attractorReached = false;
    }

    // Run archetype behavior hook (Tidy mess tracking, Sing aura/silence, Display red alert, Learn door locking/routine)
    this.behavior.onUpdate?.(ctx, this.behaviorHost, this.frameEffect);

    // If stalled at a player-locked Smart Door (Perfectionist takes 6 s to unlock), pause movement and face the door
    const stallDoorPos = this.behavior.getStallLookPos?.() ?? null;
    if (stallDoorPos) {
      const faceDoorYaw = Math.atan2(
        stallDoorPos.x - this.position.x,
        stallDoorPos.z - this.position.z
      );
      this.yaw = this.dampAngle(this.yaw, faceDoorYaw, 8, dt);
      this.currentSpeed = 0;
      this.visual.updateAnimation('search', dt, 0, this.alertMeter);
      this.syncTransform();
      this.updateDebugOverlay(diff, ctx.playerInDarkness, Boolean(ctx.playerTorchOn));
      return this.frameEffect;
    }

    const indoorMult = this.indoor ? GAME_CONFIG.creature.indoorSpeedMultiplier : 1.0;
    const walkSpd = this.furnitureProfile.walkSpeed * diff.walkSpeedMultiplier * indoorMult;
    const searchSpd = this.furnitureProfile.searchSpeed * diff.walkSpeedMultiplier * indoorMult;
    const chaseSpd = this.furnitureProfile.chaseSpeed * diff.chaseSpeedMultiplier * indoorMult;

    let anim: CreatureAnimName = 'sleep';
    this.currentSpeed = 0;
    this.lastHopOffsetY = 0;
    this.lastHopPhase01 = 0;

    // Tick H-IAAC BehaviorTree for predictive chase steering & stuck/stair recovery
    const btCfg = GAME_CONFIG.creature.behaviorTree;
    if (this.hasPrevPlayerPosForBt && dt > 1e-4) {
      const ivx = (ctx.playerPos.x - this.prevPlayerPosForBt.x) / dt;
      const ivz = (ctx.playerPos.z - this.prevPlayerPosForBt.z) / dt;
      const mag = Math.hypot(ivx, ivz);
      const clampScale = mag > 8.0 ? 8.0 / mag : 1.0;
      const blend = Math.min(1, dt * 8.0);
      this.estPlayerVel.x = THREE.MathUtils.lerp(this.estPlayerVel.x, ivx * clampScale, blend);
      this.estPlayerVel.z = THREE.MathUtils.lerp(this.estPlayerVel.z, ivz * clampScale, blend);
    }
    this.prevPlayerPosForBt.set(ctx.playerPos.x, ctx.playerPos.y, ctx.playerPos.z);
    this.hasPrevPlayerPosForBt = true;

    if (this.canSeePlayerNow) {
      this.btSightLostSec = 0;
    } else if (this.state === 'Chasing') {
      this.btSightLostSec += dt;
    } else {
      this.btSightLostSec = 0;
    }

    if (btCfg.enabled) {
      const btCtx: MonsterBtContext = {
        dt,
        elapsed: ctx.elapsed,
        state: this.state,
        role: this.role,
        indoor: this.indoor,
        canSeePlayer: this.canSeePlayerNow,
        playerHidden: Boolean(ctx.playerHiding.active && !ctx.playerHiding.transitioning),
        playerInSafeZone: ctx.playerInSafeZone,
        hasNoise: this.hasLastKnownPos && this.state === 'Investigating',
        noiseUrgency: this.alertMeter,
        noiseDist: this.hasLastKnownPos ? this.position.distanceTo(this.lastKnownPos) : 99,
        hasLastKnown: this.hasLastKnownPos,
        lastKnownPos: this.lastKnownPos,
        playerPos: ctx.playerPos,
        playerVel: this.estPlayerVel,
        creaturePos: this.position,
        homePos: this.homePos,
        distToHome: this.position.distanceTo(this.homePos),
        isTraversingStairs: this.isTraversingStairs,
        isStuck: this.btStuckFlag,
        searchRemaining: this.state === 'Searching' ? this.stateTimer : 0,
        alertPct: this.alertMeter,
        chaseLeadSec: btCfg.chaseLeadSec,
        chaseLeadMaxDist: btCfg.chaseLeadMaxDist,
        sightLostSec: this.btSightLostSec,
        maxSightLostChaseSec: Math.max(3.0, this.loseSightTimer + this.btSightLostSec),
        out: this.btDecision,
      };
      this.btRunner.tick(btCtx, dt);
      this.btActiveNode = this.btDecision.activeNode;
      if (this.btDecision.unstuckAction !== 'none') {
        if (this.btDecision.unstuckAction === 'open_door' && this.indoor && ctx.openDoorNear) {
          ctx.openDoorNear(this.position, GAME_CONFIG.creature.doorOpenRange + 0.55);
        } else if (this.btDecision.unstuckAction === 'sidestep' && !this.isTraversingStairs) {
          const sx = this.position.x + Math.cos(this.yaw) * 0.35;
          const sz = this.position.z - Math.sin(this.yaw) * 0.35;
          if (!this.indoor || !ctx.navGrid || ctx.navGrid.isWalkable(sx, this.position.y, sz)) {
            this.position.x = sx;
            this.position.z = sz;
          }
        }
        this.repathTimer = 0;
        this.btStuckFlag = false;
      }
    }

    switch (this.state) {
      case 'Sleeping': {
        // State 1: 100% Dormant Normal Furniture — zero movement, zero sound, even if player walks right past!
        anim = 'sleep';
        this.alertMeter = 0;
        this.yaw = this.dampAngle(this.yaw, this.homeYaw, 6, dt);
        this.visual.setHopState?.(0, 0);
        break;
      }

      case 'Suspicious': {
        anim = 'wake';
        this.stateTimer -= dt;
        if (this.hasLastKnownPos) {
          const lookYaw = Math.atan2(
            this.lastKnownPos.x - this.position.x,
            this.lastKnownPos.z - this.position.z
          );
          this.yaw = this.dampAngle(this.yaw, lookYaw, 6, dt);
        }
        this.alertMeter = Math.max(0, this.alertMeter - diff.alertDrainRate * 0.55 * dt);
        if (this.stateTimer <= 0) {
          if (this.alertMeter >= GAME_CONFIG.creature.alertSuspiciousThreshold) {
            this.wakeIntoInvestigate(ctx.onWakeUp);
          } else if (this.position.distanceTo(this.homePos) > 0.6) {
            this.transitionState('Returning');
            this.repathTimer = 0;
          } else {
            this.transitionState('Sleeping');
          }
        }
        break;
      }

      case 'Investigating': {
        // State 3 Sound Seeking: rush directly to the noise source point!
        anim = 'sprint';
        if (this.activeAttractorId) {
          const distToAtt = Math.hypot(
            this.attractorPos.x - this.position.x,
            this.attractorPos.z - this.position.z
          );
          const sameAttFloor = !this.indoor || Math.abs(this.attractorPos.y - this.position.y) < 1.6;
          if (this.attractorReached || (distToAtt <= 2.1 && sameAttFloor)) {
            this.attractorReached = true;
            this.attractorLingerTimer -= dt;
            anim = 'search';
            const faceAttYaw =
              Math.atan2(this.attractorPos.x - this.position.x, this.attractorPos.z - this.position.z) +
              Math.sin(ctx.elapsed * 1.4) * 0.45;
            this.yaw = this.dampAngle(this.yaw, faceAttYaw, 4.5, dt);
            this.currentSpeed = 0;
            if (this.attractorLingerTimer <= 0) {
              this.ignoredAttractorIds.set(this.activeAttractorId, 16.0);
              this.activeAttractorId = null;
              this.attractorReached = false;
              if (this.hasLastPlayerHeardPos) {
                this.lastKnownPos.copy(this.lastPlayerHeardPos);
                this.hasLastKnownPos = true;
                this.repathTimer = 0;
              } else {
                this.hasLastKnownPos = false;
                this.transitionState('Searching');
                this.stateTimer = FURNITURE_MONSTER_RULES.searchDurationSec;
              }
            }
          } else {
            this.repathTimer -= dt;
            if (this.repathTimer <= 0) {
              this.repathTimer = GAME_CONFIG.creature.repathIntervalSec * 1.4;
              this.computePathTo(this.attractorPos, ctx);
            }
            const arrived = this.followPath(chaseSpd * 0.88, ctx, true);
            if (arrived) {
              this.attractorReached = true;
            }
          }
        } else if (this.role === 'night_patrol' && !this.hasLastKnownPos) {
          anim = 'walk';
          this.updateOutdoorPatrol(ctx, walkSpd);
        } else {
          this.repathTimer -= dt;
          if (this.repathTimer <= 0 && this.hasLastKnownPos) {
            this.repathTimer = GAME_CONFIG.creature.repathIntervalSec * 1.3;
            this.computePathTo(this.lastKnownPos, ctx);
          }
          const arrived = this.followPath(chaseSpd * 0.92, ctx, true);
          if (arrived) {
            this.hasLastKnownPos = false;
            // Reached noise source without seeing player -> enter 60-second Searching Mode!
            this.transitionState('Searching');
            this.stateTimer = FURNITURE_MONSTER_RULES.searchDurationSec;
          }
        }
        break;
      }

      case 'Chasing': {
        anim = 'sprint';
        if (!this.indoor && ctx.playerInSafeZone) {
          this.canSeePlayerNow = false;
          this.hasLastKnownPos = false;
          this.omniscienceChaseTimer = 0;
          this.transitionState('Returning');
          this.repathTimer = 0;
          break;
        }

        const pursuingOtherFloor =
          this.indoor &&
          (this.isTraversingStairs || Math.abs(this.lastKnownPos.y - this.position.y) > 0.65);

        if (!this.canSeePlayerNow && this.omniscienceChaseTimer <= 0) {
          if (pursuingOtherFloor) {
            // Do not abandon chase mid-staircase before reaching the target floor!
            this.loseSightTimer = Math.max(this.loseSightTimer, 2.2);
          } else {
            this.loseSightTimer -= dt;
          }
        }

        this.repathTimer -= dt;
        if (this.repathTimer <= 0) {
          this.repathTimer = GAME_CONFIG.creature.repathIntervalSec;
          const btTarget =
            btCfg.enabled && this.canSeePlayerNow ? this.btDecision.interceptTarget : null;
          const useLead =
            btTarget !== null &&
            (!this.indoor ||
              !ctx.navGrid ||
              ctx.navGrid.isWalkable(btTarget.x, btTarget.y, btTarget.z));
          this.computePathTo(useLead && btTarget ? btTarget : this.lastKnownPos, ctx);
        }

        const arrivedLastSeen = this.followPath(chaseSpd, ctx, true);

        const baseGrabDist = this.indoor
          ? GAME_CONFIG.creature.grabRangeIndoor
          : GAME_CONFIG.creature.grabRangeOutdoor;
        // Haunted Umbrella's long tongue extends grab reach!
        const grabDist = baseGrabDist + this.furnitureProfile.extraGrabReachM;
        const playerDist = Math.hypot(
          ctx.playerPos.x - this.position.x,
          ctx.playerPos.z - this.position.z
        );
        const sameFloor = !this.indoor || Math.abs(ctx.playerPos.y - this.position.y) < 1.3;
        if (
          ctx.playerIndoor === this.indoor &&
          sameFloor &&
          playerDist <= grabDist &&
          !(ctx.playerHiding.active && !ctx.playerHiding.transitioning) &&
          !(!this.indoor && ctx.playerInSafeZone)
        ) {
          this.triggerGrab(ctx);
          break;
        }

        if (
          !this.canSeePlayerNow &&
          this.omniscienceChaseTimer <= 0 &&
          !this.isTraversingStairs &&
          (this.loseSightTimer <= 0 || arrivedLastSeen)
        ) {
          // State 4: Player broke LOS / hid -> 60-second Searching Mode!
          this.transitionState('Searching');
          this.stateTimer = FURNITURE_MONSTER_RULES.searchDurationSec;
        }
        break;
      }

      case 'Searching': {
        // State 4: Wander rooms & check hiding spots for 60 full seconds (1 minute)
        anim = 'search';
        this.stateTimer -= dt;

        if (this.pendingHideSpot) {
          const spot = this.pendingHideSpot;
          const distToSpot = Math.hypot(
            spot.exitPos.x - this.position.x,
            spot.exitPos.z - this.position.z
          );
          const sameFloor = Math.abs(spot.exitPos.y - this.position.y) < 1.5;

          if (distToSpot > 0.72 || !sameFloor) {
            this.repathTimer -= dt;
            if (this.repathTimer <= 0) {
              this.repathTimer = 0.8;
              this.computePathTo(spot.exitPos, ctx);
            }
            const stuckOrArrived = this.followPath(searchSpd, ctx, false);
            if (stuckOrArrived && distToSpot > 1.2) {
              this.checkedSpotCooldowns.set(spot.id, 14);
              this.pendingHideSpot = null;
            }
          } else {
            if (this.inspectHideTimer <= 0) {
              this.inspectHideTimer = 1.65;
              ctx.openHidingContainer?.(spot.id);
            }
            const faceYaw = Math.atan2(
              spot.cameraPos.x - this.position.x,
              spot.cameraPos.z - this.position.z
            );
            this.yaw = this.dampAngle(this.yaw, faceYaw, 9, dt);
            this.inspectHideTimer -= dt;

            if (this.inspectHideTimer <= 0.75) {
              const playerInThisSpot =
                ctx.playerHiding.active && ctx.playerHiding.spotId === spot.id;
              if (playerInThisSpot) {
                if (ctx.playerHiding.holdingBreath && !ctx.playerHiding.breathExhausted) {
                  this.checkedSpotCooldowns.set(spot.id, 18);
                  this.pendingHideSpot = null;
                  this.inspectHideTimer = 0;
                  this.hasSearchTarget = false;
                  ctx.onHeldBreathSurvived?.(this, spot);
                } else {
                  this.pendingHideSpot = null;
                  this.inspectHideTimer = 0;
                  this.triggerGrab(ctx);
                  break;
                }
              } else if (this.inspectHideTimer <= 0) {
                this.checkedSpotCooldowns.set(spot.id, 16);
                const checkedSpot = spot;
                this.pendingHideSpot = null;
                this.hasSearchTarget = false;
                this.behavior.onEmptyHideSpotChecked?.(checkedSpot, this.behaviorHost);
              }
            }
          }
        } else {
          if (!this.hasSearchTarget) {
            this.pickNextSearchObjective(ctx, diff);
          }
          if (this.hasSearchTarget) {
            const arrived = this.followPath(searchSpd, ctx, false);
            if (arrived) {
              this.hasSearchTarget = false;
            }
          }
        }

        if (this.stateTimer <= 0 && !this.grabbing) {
          this.transitionState('Returning');
          this.repathTimer = 0;
        }
        break;
      }

      case 'Returning': {
        anim = 'walk';
        if (this.role === 'night_patrol') {
          this.transitionState('Investigating');
          this.hasLastKnownPos = false;
          this.repathTimer = 0;
          break;
        }
        this.returningTimer += dt;
        this.repathTimer -= dt;
        if (this.repathTimer <= 0) {
          this.repathTimer = 1.2;
          this.computePathTo(this.homePos, ctx);
        }
        const arrivedHome = this.followPath(walkSpd * 0.9, ctx, false);
        // Settle back into Dormant Normal Furniture State upon reaching home (or 26 s safety fallback across stairs)
        if (arrivedHome || this.position.distanceTo(this.homePos) < 0.6 || this.returningTimer >= 26.0) {
          this.position.copy(this.homePos);
          this.yaw = this.homeYaw;
          this.alertMeter = 0;
          this.omniscienceChaseTimer = 0;
          this.returningTimer = 0;
          this.visual.setHopState?.(0, 0);
          this.transitionState('Sleeping');
        }
        break;
      }
    }

    // Multi-monster anti-stacking separation so 5 furniture monsters never clip into one blob
    if (ctx.allyCreature && ctx.allyCreature.isActive() && this.currentSpeed > 0.1) {
      const ady = Math.abs(ctx.allyCreature.position.y - this.position.y);
      if (ady < 1.4) {
        const dx = this.position.x - ctx.allyCreature.position.x;
        const dz = this.position.z - ctx.allyCreature.position.z;
        const d = Math.hypot(dx, dz);
        const minSep = GAME_CONFIG.school.doorwaySeparationDistM;
        if (d > 0.01 && d < minSep) {
          const push = ((minSep - d) / minSep) * dt * 1.65;
          this.position.x += (dx / d) * push;
          this.position.z += (dz / d) * push;
        }
      }
    }

    // Keep floor height synced on flat floors, while letting stair-portal climbs
    // interpolate smoothly from 1F <-> 2F / ATTIC / BASEMENT without snapping back down!
    if (!this.isTraversingStairs) {
      this.position.y = ctx.getFloorHeight(this.position.x, this.position.y, this.position.z);
    }

    // Unique per-monster movement & ambient horror audio (NEVER plays while Sleeping!)
    if (this.state !== 'Sleeping') {
      const pDist = Math.hypot(
        ctx.playerPos.x - this.position.x,
        ctx.playerPos.z - this.position.z
      );
      const audible = ctx.playerIndoor === this.indoor && pDist < 20;

      // Old Box TV periodic electrical buzzing during Chase & Search
      if (this.furnitureType === 'old_tv' && audible) {
        this.tvBuzzTimer -= dt;
        if (this.tvBuzzTimer <= 0) {
          this.tvBuzzTimer = this.state === 'Chasing' ? 0.65 + Math.random() * 0.45 : 1.4 + Math.random() * 0.8;
          const atten = THREE.MathUtils.clamp(1 - pDist / 20, 0.1, 0.95);
          audioEngine.playSfx('monster_tv_buzz', this.position, atten, 0);
        }
      }

      // Stride-based footsteps for non-hoppers (Umbrella plays clog impact on hop landing inside followPath)
      if (this.currentSpeed > 0.3 && this.furnitureProfile.hopPeriodSec <= 0) {
        this.footstepAccum += this.currentSpeed * dt;
        const strideLen = this.furnitureProfile.strideLenM;
        if (this.footstepAccum >= strideLen) {
          this.footstepAccum = 0;
          if (audible) {
            const atten = THREE.MathUtils.clamp(1 - pDist / 20, 0.1, 0.95);
            audioEngine.playSfx(
              this.furnitureProfile.moveSfx,
              this.position,
              atten * (this.state === 'Chasing' ? 1.0 : 0.65),
              0
            );
          }
        }
      }
    }

    this.visual.setHopState?.(this.lastHopOffsetY, this.lastHopPhase01);
    this.visual.updateAnimation(anim, dt, this.currentSpeed, this.alertMeter);
    this.syncTransform();
    this.updateDebugOverlay(diff, ctx.playerInDarkness, Boolean(ctx.playerTorchOn));
    return this.frameEffect;
  }

  private triggerGrab(ctx: CreatureUpdateContext): void {
    if (this.grabbing) return;
    this.grabbing = true;
    this.grabTimer = 0;
    this.currentSpeed = 0;
    ctx.onCatchPlayer?.(this);
  }

  private pickNextSearchObjective(ctx: CreatureUpdateContext, diff: DifficultyPresetConfig): void {
    // 1. Behavior-prioritized hiding spot (e.g., Perfectionist remembers last 3 hiding spots!)
    if (this.indoor && this.behavior.pickSearchSpot) {
      const remembered = this.behavior.pickSearchSpot(ctx, this.behaviorHost);
      if (remembered) {
        this.pendingHideSpot = remembered;
        this.inspectHideTimer = 0;
        this.computePathTo(remembered.exitPos, ctx);
        return;
      }
    }

    // 2. Standard hiding-spot inspection roll
    if (this.indoor && ctx.hidingSpots && ctx.hidingSpots.length > 0) {
      const candidates = ctx.hidingSpots.filter((s) => {
        if (this.checkedSpotCooldowns.has(s.id)) return false;
        const d = Math.hypot(s.exitPos.x - this.position.x, s.exitPos.z - this.position.z);
        const sameFloor = Math.abs(s.exitPos.y - this.position.y) < 1.6;
        return sameFloor && d <= 6.2;
      });
      if (candidates.length > 0 && Math.random() < diff.hidingCheckChance) {
        candidates.sort(
          (a, b) =>
            Math.hypot(a.exitPos.x - this.position.x, a.exitPos.z - this.position.z) -
            Math.hypot(b.exitPos.x - this.position.x, b.exitPos.z - this.position.z)
        );
        const chosen = candidates[Math.floor(Math.random() * Math.min(2, candidates.length))];
        this.pendingHideSpot = chosen;
        this.inspectHideTimer = 0;
        this.computePathTo(chosen.exitPos, ctx);
        return;
      }
    }

    // 3. Behavior-ordered room sweep (e.g., Perfectionist methodical room-by-room order)
    if (this.indoor && this.behavior.pickSearchRoom) {
      const nextRoom = this.behavior.pickSearchRoom(ctx, this.behaviorHost);
      if (nextRoom) {
        const nextY =
          ctx.navGrid?.getFloorY(nextRoom.floor) ?? (nextRoom.floor === '2F' ? 3.35 : 0.25);
        this.searchTargetPos.set(nextRoom.anchor.x, nextY, nextRoom.anchor.z);
        this.hasSearchTarget = true;
        this.computePathTo(this.searchTargetPos, ctx);
        return;
      }
    }

    // 4. Default room anchor / street node search (explore ALL floors & rooms so monsters climb stairs!)
    if (this.indoor && ctx.rooms && ctx.rooms.length > 0) {
      const otherRooms = ctx.rooms.filter((r) => r.id !== this.lastVisitedRoomId);
      const pool = otherRooms.length > 0 ? otherRooms : ctx.rooms;
      const chosen = pool[Math.floor(Math.random() * pool.length)];
      this.lastVisitedRoomId = chosen.id;
      const targetY =
        ctx.navGrid?.getFloorY(chosen.floor) ?? (chosen.floor === '2F' ? 3.35 : 0.25);
      this.searchTargetPos.set(chosen.anchor.x, targetY, chosen.anchor.z);
      this.hasSearchTarget = true;
      this.computePathTo(this.searchTargetPos, ctx);
    } else if (!this.indoor) {
      const nearest = this.streetGraph.findNearestNode(this.position.x, this.position.z);
      const nbId =
        nearest.neighbors[Math.floor(Math.random() * nearest.neighbors.length)] ?? nearest.id;
      const nb = this.streetGraph.getNode(nbId) ?? nearest;
      this.searchTargetPos.set(nb.x, 0, nb.z);
      this.hasSearchTarget = true;
      this.computePathTo(this.searchTargetPos, ctx);
    }
  }

  private updateOutdoorPatrol(ctx: CreatureUpdateContext, walkSpd: number): void {
    const route = GAME_CONFIG.creature.outdoorPatrolRouteIds;
    if (this.path.length === 0 || this.pathIndex >= this.path.length) {
      const playerHeadingNorth =
        !ctx.playerIndoor && !ctx.playerInSafeZone && ctx.playerPos.z < -12;
      let targetNodeId: string;
      if (playerHeadingNorth && Math.random() < 0.6) {
        targetNodeId = Math.random() < 0.55 ? 'st_bridge_lip' : 'st_bridge_approach';
      } else {
        targetNodeId = route[this.patrolIdx % route.length];
        this.patrolIdx = (this.patrolIdx + 1) % route.length;
      }
      const node = this.streetGraph.getNode(targetNodeId);
      if (node) {
        _tmpV1.set(node.x, 0, node.z);
        this.computePathTo(_tmpV1, ctx);
      }
    }
    this.followPath(walkSpd, ctx);
  }

  private computePathTo(goal: Vec3Like, ctx: CreatureUpdateContext): void {
    // Never interrupt an active stair climb mid-flight (prevents snapping back down to 1F!)
    if (this.isTraversingStairs && this.path.length > 0 && this.pathIndex < this.path.length) {
      return;
    }
    this.isTraversingStairs = false;
    this.stairTargetWpIndex = -1;

    if (this.indoor && ctx.navGrid) {
      const nextPath = ctx.navGrid.findPath(this.position, goal);
      if (nextPath.length > 0) {
        this.path = nextPath;
        const skipFirst =
          nextPath.length > 1 &&
          Math.abs(nextPath[1].y - nextPath[0].y) <= 0.45 &&
          Math.hypot(nextPath[0].x - this.position.x, nextPath[0].z - this.position.z) <= 0.25;
        this.pathIndex = skipFirst ? 1 : 0;
        return;
      }
    } else if (!this.indoor) {
      const nextPath = this.streetGraph.findPath(this.position.x, this.position.z, goal.x, goal.z);
      if (nextPath.length > 0) {
        this.path = nextPath;
        this.pathIndex = 0;
        return;
      }
    }
    let gx = goal.x;
    let gz = goal.z;
    if (!this.indoor && this.streetGraph.isInsideHubSafeZone(gx, gz)) {
      gx = GAME_CONFIG.creature.outdoorHubEntrance.x;
      gz = GAME_CONFIG.creature.outdoorHubEntrance.z;
    }
    this.path = [{ x: gx, y: goal.y, z: gz }];
    this.pathIndex = 0;
  }

  private followPath(speed: number, ctx: CreatureUpdateContext, isChasing = false): boolean {
    if (this.path.length === 0 || this.pathIndex >= this.path.length) {
      this.currentSpeed = 0;
      this.isTraversingStairs = false;
      this.stairTargetWpIndex = -1;
      return true;
    }

    const dt = ctx.dt;
    const wp = this.path[this.pathIndex];
    const dx = wp.x - this.position.x;
    const dz = wp.z - this.position.z;
    const dist = Math.hypot(dx, dz);

    // Engage smooth multi-floor stair climb whenever the next waypoint is on a different floor
    if (this.indoor && Math.abs(wp.y - this.position.y) > 0.55) {
      if (!this.isTraversingStairs || this.stairTargetWpIndex !== this.pathIndex) {
        this.isTraversingStairs = true;
        this.stairTargetWpIndex = this.pathIndex;
        this.stairStartY = this.position.y;
        this.stairSegTotalDist = Math.max(0.35, dist);
      }
    }

    const reachRadius = this.isTraversingStairs
      ? GAME_CONFIG.creature.behaviorTree.stairArriveRadius
      : this.pathIndex === this.path.length - 1
        ? 0.36
        : 0.28;
    if (dist <= reachRadius) {
      if (this.isTraversingStairs) {
        // Land cleanly on the destination floor (2F / 1F / ATTIC / BASEMENT)!
        this.position.y = wp.y;
        this.isTraversingStairs = false;
        this.stairTargetWpIndex = -1;
      }
      this.pathIndex++;
      if (this.pathIndex >= this.path.length) {
        this.currentSpeed = 0;
        return true;
      }
      return false;
    }

    const nx = dx / Math.max(1e-5, dist);
    const nz = dz / Math.max(1e-5, dist);

    // Proactively open closed doors both at current position AND 0.85 m ahead along travel vector
    if (this.indoor && ctx.openDoorNear) {
      this.doorCheckTimer -= dt;
      if (this.doorCheckTimer <= 0) {
        this.doorCheckTimer = 0.15;
        const openRange = GAME_CONFIG.creature.doorOpenRange + 0.35;
        ctx.openDoorNear(this.position, openRange);
        _tmpV2.set(this.position.x + nx * 0.85, this.position.y, this.position.z + nz * 0.85);
        ctx.openDoorNear(_tmpV2, openRange);
      }
    }

    const desiredYaw = Math.atan2(nx, nz);

    // Track straight-line charge duration for heavy chargers (Washing Machine & Refrigerator)
    const yawDelta = Math.abs(normalizeAngle(desiredYaw - this.lastDesiredYaw));
    if (isChasing && yawDelta < 0.35) {
      this.straightChargeSec = Math.min(3.5, this.straightChargeSec + dt);
    } else {
      this.straightChargeSec = Math.max(0, this.straightChargeSec - dt * 2.5);
    }
    this.lastDesiredYaw = desiredYaw;

    const prevElapsed = this.motionElapsed;
    this.motionElapsed += dt;
    const sample = computeFurnitureMotionSample({
      profile: this.furnitureProfile,
      baseSpeedMps: speed,
      isChasing,
      elapsedSec: this.motionElapsed,
      prevElapsedSec: prevElapsed,
      straightChargeSec: this.straightChargeSec,
    });

    this.lastHopOffsetY = sample.hopOffsetY;
    this.lastHopPhase01 = sample.hopPhase01;

    // Haunted Umbrella wooden geta clog landing impact SFX
    if (sample.justLanded && this.furnitureProfile.hopPeriodSec > 0) {
      const pDist = Math.hypot(
        ctx.playerPos.x - this.position.x,
        ctx.playerPos.z - this.position.z
      );
      if (ctx.playerIndoor === this.indoor && pDist < 20) {
        const atten = THREE.MathUtils.clamp(1 - pDist / 20, 0.12, 0.95);
        audioEngine.playSfx(
          'monster_umbrella_hop',
          this.position,
          atten * (isChasing ? 1.0 : 0.7),
          0
        );
      }
    }

    const step = Math.min(dist, sample.speedMps * dt);
    let nextX = this.position.x + nx * step;
    let nextZ = this.position.z + nz * step;

    // Old Box TV subtle erratic lateral zig-zag sway (clamped against walls, disabled on narrow stairs)
    if (!this.isTraversingStairs && Math.abs(sample.lateralSwayMps) > 0.01 && dist > 0.55) {
      const perpX = -nz;
      const perpZ = nx;
      const swayStep = sample.lateralSwayMps * dt * 0.45;
      const candX = nextX + perpX * swayStep;
      const candZ = nextZ + perpZ * swayStep;
      if (!this.indoor || !ctx.navGrid || ctx.navGrid.isWalkable(candX, this.position.y, candZ)) {
        nextX = candX;
        nextZ = candZ;
      }
    }

    if (!this.indoor && this.streetGraph.isInsideHubSafeZone(nextX, nextZ)) {
      this.currentSpeed = 0;
      this.path = [];
      this.pathIndex = 0;
      return true;
    }

    this.position.x = nextX;
    this.position.z = nextZ;
    if (this.isTraversingStairs) {
      const remDist = Math.hypot(wp.x - this.position.x, wp.z - this.position.z);
      const progress = THREE.MathUtils.clamp(1 - remDist / Math.max(0.35, this.stairSegTotalDist), 0, 1);
      this.position.y = THREE.MathUtils.lerp(this.stairStartY, wp.y, progress);
    }

    this.currentSpeed = step / Math.max(1e-4, dt);
    this.yaw = this.dampAngle(this.yaw, desiredYaw, this.furnitureProfile.turnLambda, dt);

    this.stuckTimer += dt;
    if (this.stuckTimer >= GAME_CONFIG.creature.stuckWindowSec) {
      const moved = Math.hypot(
        this.position.x - this.stuckCheckPos.x,
        this.position.z - this.stuckCheckPos.z
      );
      this.stuckCheckPos.copy(this.position);
      this.stuckTimer = 0;
      if (moved < GAME_CONFIG.creature.stuckMinMoveM) {
        this.btStuckFlag = true;
        const isFloorStep =
          this.isTraversingStairs || Math.abs(wp.y - this.position.y) > 0.55;
        if (!isFloorStep) {
          this.pathIndex++;
          this.repathTimer = 0;
        } else {
          // Finish stair step onto destination floor instead of freezing or snapping back down
          this.position.set(wp.x, wp.y, wp.z);
          this.pathIndex++;
          this.isTraversingStairs = false;
          this.stairTargetWpIndex = -1;
          this.repathTimer = 0;
        }
        if (this.indoor && ctx.openDoorNear) {
          ctx.openDoorNear(this.position, GAME_CONFIG.creature.doorOpenRange + 0.45);
        }
      }
    }

    return false;
  }

  private dampAngle(current: number, target: number, lambda: number, dt: number): number {
    const diff = normalizeAngle(target - current);
    return current + diff * (1 - Math.exp(-lambda * dt));
  }

  private syncTransform(): void {
    this.root.position.copy(this.position);
    this.root.rotation.y = this.yaw;
  }

  private updateDebugOverlay(
    diff: DifficultyPresetConfig,
    playerInDarkness: boolean,
    playerTorchOn: boolean
  ): void {
    if (!this.debugGroup) return;
    this.debugGroup.visible = this.active && this.debugVisible;
    if (!this.debugGroup.visible) return;

    const activeRange = this.getEffectiveVisionRange(diff, playerInDarkness, playerTorchOn);

    if (this.debugVisionMesh && this.debugVisionMat) {
      this.debugVisionMesh.position.copy(this.position);
      this.debugVisionMesh.rotation.y = this.yaw;
      this.debugVisionMesh.scale.set(activeRange, 1, activeRange);
      this.debugVisionMesh.visible = this.state !== 'Sleeping';
      if (this.state === 'Chasing' || this.frameEffect.redAlert01 > 0) {
        this.debugVisionMat.color.set('#ef4444');
      } else if (
        this.state === 'Searching' ||
        this.state === 'Investigating' ||
        this.state === 'Suspicious'
      ) {
        this.debugVisionMat.color.set('#f59e0b');
      } else {
        this.debugVisionMat.color.set('#22c55e');
      }
    }

    if (this.debugHearRing) {
      this.debugHearRing.position.copy(this.position);
      this.debugHearRing.scale.set(this.lastHeardRadius, 1, this.lastHeardRadius);
    }

    if (this.debugPathLine) {
      const posAttr = this.debugPathLine.geometry.getAttribute('position') as THREE.BufferAttribute;
      const remaining = Math.max(0, this.path.length - this.pathIndex);
      const totalPts = Math.min(64, remaining > 0 ? remaining + 1 : 0);
      if (totalPts >= 2) {
        posAttr.setXYZ(0, this.position.x, this.position.y + 0.18, this.position.z);
        for (let i = 0; i < totalPts - 1; i++) {
          const wp = this.path[this.pathIndex + i];
          posAttr.setXYZ(i + 1, wp.x, wp.y + 0.18, wp.z);
        }
        posAttr.needsUpdate = true;
        this.debugPathLine.geometry.setDrawRange(0, totalPts);
      } else {
        this.debugPathLine.geometry.setDrawRange(0, 0);
      }
    }
  }

  public getPerfectionistMemorySnapshot(): PerfectionistMemorySnapshot | null {
    return this.behavior instanceof LearnBehavior ? this.behavior.getMemorySnapshot() : null;
  }

  public restorePerfectionistMemory(spots: readonly string[], routes: readonly string[]): void {
    if (this.behavior instanceof LearnBehavior) {
      this.behavior.restoreMemory(spots, routes);
    }
  }

  public notifyPerfectionistRoutineBreak(pos: Vec3Like): void {
    if (this.behavior instanceof LearnBehavior) {
      this.behavior.notifyRoutineBreak(pos, this.behaviorHost);
    }
  }

  public getDebugSnapshot(playerPos: THREE.Vector3): CreatureDebugSnapshot {
    this.getHeadWorldPosition(_headPos);
    const dist = Math.hypot(
      playerPos.x - this.position.x,
      playerPos.z - this.position.z
    );
    return {
      id: this.id,
      label: this.label,
      archetypeId: this.archetypeId,
      furnitureType: this.furnitureType,
      behaviorLabel: this.furnitureProfile.roomHint,
      statusNote:
        this.state === 'Sleeping'
          ? `Dormant (${this.furnitureProfile.dormantName})`
          : this.wakeGraceTimer > 0
            ? `Rattling (${this.wakeGraceTimer.toFixed(2)}s)`
            : this.state === 'Searching'
              ? `Searching (${Math.ceil(this.stateTimer)}s left)`
              : this.behavior.getDebugNote?.() ?? this.frameEffect.statusNote,
      state: this.state,
      alert01: this.alertMeter,
      indoor: this.indoor,
      worldPos: { x: this.position.x, y: this.position.y, z: this.position.z },
      headWorldPos: { x: _headPos.x, y: _headPos.y + 0.42, z: _headPos.z },
      distanceToPlayer: dist,
      canSeePlayer: this.canSeePlayerNow,
      checkingSpotId: this.pendingHideSpot?.id ?? null,
      visionConeDeg: this.visionConeDeg,
      visionRangeM: this.visionRangeM * this.sightMult,
      hearingMult: this.hearingMult,
    };
  }

  public dispose(): void {
    this.visual.dispose();
    if (this.debugGroup) {
      this.debugGroup.parent?.remove(this.debugGroup);
      this.debugVisionMesh?.geometry.dispose();
      this.debugVisionMat?.dispose();
      this.debugHearRing?.geometry.dispose();
      this.debugHearMat?.dispose();
      this.debugPathLine?.geometry.dispose();
      this.debugPathMat?.dispose();
      this.debugGroup = null;
    }
  }
}

export { _tmpV1, _tmpV2, _tmpDir };
