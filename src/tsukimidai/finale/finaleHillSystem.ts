import * as THREE from 'three';
import {
  CreatureArchetypeId,
  DifficultyLevel,
  GAME_CONFIG,
  QualityTier,
  TutorialKey,
} from '../../config/gameConfig';
import { formatStoryText, NAMES } from '../../config/names';
import { audioEngine } from '../../systems/audioEngine';
import { ActiveAttractorInfo } from '../../systems/attractorSystem';
import { Creature } from '../../systems/creature';
import { createSkinForArchetype } from '../../systems/creatureSkins';
import { MascotCreatureVisual } from '../../systems/creatureVisuals';
import { Vec3Like } from '../../systems/eventBus';
import { HidingSpotDef, HidingStateSnapshot } from '../../systems/propInteractionSystem';
import { ColliderBox } from '../config';
import {
  getUrayamaClimbNodes,
  getUrayamaHillHeight,
  getUrayamaHillSlope,
  getUrayamaHubTrailU,
  getUrayamaSummitCenter,
  getUrayamaTrailPointAtU,
} from '../landmarks/urayamaHill';

export interface FinaleInteractablePrompt {
  id: string;
  kind: 'trail_gate' | 'trail_lantern' | 'summit_lantern' | 'summit_altar';
  label: string;
  position: THREE.Vector3;
}

export interface FinaleHudSnapshot {
  active: boolean;
  checkpointIndex: number;
  totalCheckpoints: number;
  altitudeProgress01: number;
  bossActive: boolean;
  bossDefeated: boolean;
  litLanternCount: number;
  totalLanterns: number;
  nextHintHouseLabel: string;
  hasCassetteRecorder: boolean;
  wrongPhraseChaseSec: number;
  searchlightWarning: boolean;
  singBlur01: number;
  nearestCreatureDist: number;
  staminaDrainMult: number;
  threat: 'calm' | 'tension' | 'chase';
}

export interface FinaleHillCallbacks {
  onCheckpointReached?: (checkpointIndex: number) => void;
  onSummitEntered?: () => void;
  onSummitBossDefeated?: () => void;
  onAltarActivated?: () => void;
  onCaughtByFinaleCreature?: (creatureId: string) => void;
  onToast?: (msg: string) => void;
  onTutorial?: (key: TutorialKey) => void;
  onAlarmTriggered?: () => void;
  onDistractionUsed?: () => void;
  onWrongPhraseChaseSurvived?: () => void;
  onSummonSummitCreatureSeen?: () => void;
}

interface TrailCheckpointEntry {
  index: number; // 1..4
  u: number;
  pos: THREE.Vector3;
  yaw: number;
  reached: boolean;
  lanternMat: THREE.MeshStandardMaterial;
}

interface TrailGateEntry {
  id: string;
  u: number;
  pos: THREE.Vector3;
  yaw: number;
  closed: boolean;
  pivot: THREE.Group;
  collider: ColliderBox;
  lastClosedByHostessSec: number;
}

interface TrailLanternEntry {
  id: string;
  u: number;
  pos: THREE.Vector3;
  lit: boolean;
  litRemainingSec: number;
  flameMat: THREE.MeshStandardMaterial;
  flameMesh: THREE.Mesh;
}

interface SearchlightTowerEntry {
  id: string;
  u: number;
  pos: THREE.Vector3;
  baseYaw: number;
  sweepPhase: number;
  headGroup: THREE.Group;
  coneMat: THREE.MeshBasicMaterial;
  active: boolean;
  alertCooldown: number;
}

interface SummitLanternEntry {
  index: number; // 0..5 physical ring index
  houseId: string;
  symbol: string;
  houseLabel: string;
  clue: string;
  pos: THREE.Vector3;
  lit: boolean;
  flameMat: THREE.MeshStandardMaterial;
  flameMesh: THREE.Mesh;
  ringMesh: THREE.Mesh;
}

function createSymbolDecalTexture(symbol: string, label: string, accentHex = '#fde68a'): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  ctx.fillStyle = '#1d1a17';
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 10;
  ctx.strokeRect(14, 14, 228, 228);
  ctx.fillStyle = accentHex;
  ctx.font = 'bold 104px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(symbol, 128, 114);
  ctx.fillStyle = '#f1f5f9';
  ctx.font = 'bold 24px system-ui, sans-serif';
  ctx.fillText(label.slice(0, 16), 128, 206);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Task 11 Finale 3D System on Urayama Hill:
 * - Hub-to-Summit torii lanterns & 4 trail rest-stop checkpoints
 * - 3 Trail Gates (Hostess closes, player reopens noise 4 or bypasses)
 * - 6 Trail Decoy Lanterns (lures Crooner & hill creatures, Hostess snuffs)
 * - 3 Rotating Searchlight Towers (1 on Low tier; spots player -> alerts Collector)
 * - 14 Hill Hiding Spots (hollow logs, bushes, culverts, rock overhangs, shrine crawlspace, firewood)
 * - 4 Staged Climb Archetypes (Hostess, Crooner, Collector, Perfectionist; 2 active max on Low tier)
 * - Summit Arena (14 m plateau): 6 Symbol Lanterns, Tree Streamers, Altar, 3 Hiding Rocks, 3.4 m Mascot Boss
 */
export class FinaleHillSystem {
  public readonly group = new THREE.Group();
  public readonly hidingSpots: HidingSpotDef[] = [];
  public readonly activeGateColliders: ColliderBox[] = [];

  private readonly callbacks: FinaleHillCallbacks;
  private readonly hubU: number;
  private readonly summitCenter: THREE.Vector3;
  private readonly climbNodes: Array<{ x: number; y: number; z: number; u: number }>;

  private readonly checkpoints: TrailCheckpointEntry[] = [];
  private readonly trailGates: TrailGateEntry[] = [];
  private readonly trailLanterns: TrailLanternEntry[] = [];
  private readonly searchlights: SearchlightTowerEntry[] = [];
  private readonly summitLanterns: SummitLanternEntry[] = [];
  private readonly summitRocks: Array<{ spotId: string; pos: THREE.Vector3 }> = [];
  private readonly streamerMeshes: THREE.Mesh[] = [];
  private readonly guideLanternGroup = new THREE.Group();
  private readonly goldStreamerGroup = new THREE.Group();

  private readonly altarGroup = new THREE.Group();
  private readonly altarPos = new THREE.Vector3();
  private altarSlotMesh!: THREE.Mesh;
  private altarSlotMat!: THREE.MeshStandardMaterial;
  private altarOpen = false;

  // Climb creatures (all 4 archetypes staged outdoors)
  private readonly climbCreatures: Creature[] = [];
  private readonly climbCreatureHomeUs: number[] = [];

  // Giant 3.4 m Summit Boss (Mascot)
  private readonly bossVisual: MascotCreatureVisual;
  private readonly bossRoot = new THREE.Group();
  private readonly bossPos = new THREE.Vector3();
  private bossYaw = 0;
  private bossActive = false;
  private bossDefeated = false;
  private bossKneeling = false;
  private bossToyMode = false;
  private bossPulseTimer = GAME_CONFIG.finale.boss.sensePulseIntervalSec;
  private bossRockCheckTimer = GAME_CONFIG.finale.boss.rockCheckIntervalSec;
  private bossCheckingRockIdx = -1;
  private bossTargetPos = new THREE.Vector3();
  private readonly bossPulseRing: THREE.Mesh;
  private readonly bossPulseMat: THREE.MeshBasicMaterial;
  private bossPulseWave = 1.0;

  // State
  private finaleActive = false;
  private quality: QualityTier = 'high';
  private checkpointIndex = 0; // 0=hub start, 1..4=trail CPs, 5=summit arena
  private summitIntroTriggered = false;
  private visitedHouseOrder: string[] = [...GAME_CONFIG.finale.boss.defaultHouseOrder];
  private litOrderProgress = 0;
  private hasCassetteRecorder = false;
  private wrongPhraseChaseTimer = 0;
  private searchlightWarningTimer = 0;
  private singBlur01 = 0;

  // Perfectionist hill hiding-spot memory
  private readonly perfectionistUsedSpots: string[] = [];
  private readonly spotTagMeshes = new Map<string, THREE.Mesh>();

  // Pooled materials/geometries for disposal
  private readonly disposableGeos: THREE.BufferGeometry[] = [];
  private readonly disposableMats: THREE.Material[] = [];
  private readonly disposableTexs: THREE.Texture[] = [];

  constructor(callbacks: FinaleHillCallbacks = {}) {
    this.callbacks = callbacks;
    this.group.name = 'finale_hill_system';
    this.hubU = getUrayamaHubTrailU();
    const sc = getUrayamaSummitCenter();
    this.summitCenter = new THREE.Vector3(sc.x, sc.y, sc.z);
    this.climbNodes = getUrayamaClimbNodes(42);

    this.buildGuideLanterns();
    this.buildCheckpoints();
    this.buildTrailGates();
    this.buildTrailLanterns();
    this.buildSearchlightTowers();
    this.buildHillHidingSpots();
    this.buildSummitArena();

    // Giant 3.4 m Summit Mascot Boss
    const bossSkin = createSkinForArchetype('generic');
    this.bossVisual = new MascotCreatureVisual(bossSkin);
    const bossScale = GAME_CONFIG.finale.boss.scaleFactor; // ~1.79 -> 3.4 m tall
    this.bossVisual.root.scale.setScalar(bossScale);
    this.bossRoot.add(this.bossVisual.root);
    this.bossPos.set(sc.x, sc.y, sc.z - 2.4);
    this.bossRoot.position.copy(this.bossPos);
    this.bossRoot.visible = false;
    this.group.add(this.bossRoot);

    // Expanding 6-second sense pulse ring around Boss
    const ringGeo = new THREE.RingGeometry(0.6, 0.95, 36);
    ringGeo.rotateX(-Math.PI / 2);
    this.bossPulseMat = new THREE.MeshBasicMaterial({
      color: '#fda4af',
      transparent: true,
      opacity: 0.0,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.bossPulseRing = new THREE.Mesh(ringGeo, this.bossPulseMat);
    this.bossPulseRing.position.set(sc.x, sc.y + 0.14, sc.z - 2.4);
    this.bossPulseRing.visible = false;
    this.group.add(this.bossPulseRing);
    this.disposableGeos.push(ringGeo);
    this.disposableMats.push(this.bossPulseMat);

    // 4 Staged Outdoor Climb Creatures (Hostess, Crooner, Collector, Perfectionist)
    this.buildClimbCreatures();

    this.group.visible = false;
  }

  private trackGeo<T extends THREE.BufferGeometry>(g: T): T {
    this.disposableGeos.push(g);
    return g;
  }

  private trackMat<T extends THREE.Material>(m: T): T {
    this.disposableMats.push(m);
    return m;
  }

  private mapClimbU(fraction01: number): number {
    return this.hubU + (0.945 - this.hubU) * Math.max(0.02, Math.min(0.98, fraction01));
  }

  private buildGuideLanterns(): void {
    const postGeo = this.trackGeo(new THREE.CylinderGeometry(0.06, 0.08, 1.45, 7));
    const headGeo = this.trackGeo(new THREE.BoxGeometry(0.24, 0.3, 0.24));
    const postMat = this.trackMat(new THREE.MeshStandardMaterial({ color: '#8f2e24', roughness: 0.72 }));
    const glowMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#fff3c4',
        emissive: new THREE.Color('#ffaa44'),
        emissiveIntensity: 1.3,
        roughness: 0.3,
      })
    );

    // 10 vermilion torii guide lanterns pointing up from Hub plateau toward the trail
    for (let i = 0; i < 10; i++) {
      const u = this.hubU + (0.14 * i) / 9;
      const pt = getUrayamaTrailPointAtU(u);
      const side = i % 2 === 0 ? 1 : -1;
      const nx = -pt.tz;
      const nz = pt.tx;
      const lx = pt.x + nx * side * 1.9;
      const lz = pt.z + nz * side * 1.9;
      const ly = getUrayamaHillHeight(lx, lz);
      const post = new THREE.Mesh(postGeo, postMat);
      post.position.set(lx, ly + 0.72, lz);
      const head = new THREE.Mesh(headGeo, glowMat);
      head.position.set(lx, ly + 1.56, lz);
      this.guideLanternGroup.add(post, head);
    }
    this.group.add(this.guideLanternGroup);
  }

  private buildCheckpoints(): void {
    const benchMat = this.trackMat(new THREE.MeshStandardMaterial({ color: '#6b4d33', roughness: 0.84 }));
    const stoneMat = this.trackMat(new THREE.MeshStandardMaterial({ color: '#78716c', roughness: 0.9 }));
    const benchGeo = this.trackGeo(new THREE.BoxGeometry(1.5, 0.14, 0.45));
    const legGeo = this.trackGeo(new THREE.BoxGeometry(0.14, 0.44, 0.4));
    const pillarGeo = this.trackGeo(new THREE.CylinderGeometry(0.14, 0.2, 1.35, 8));
    const orbGeo = this.trackGeo(new THREE.BoxGeometry(0.32, 0.36, 0.32));

    const fractions = [0.22, 0.44, 0.68, 0.88];
    fractions.forEach((frac, i) => {
      const u = this.mapClimbU(frac);
      const pt = getUrayamaTrailPointAtU(u);
      const nx = -pt.tz;
      const nz = pt.tx;
      const yaw = Math.atan2(pt.tx, pt.tz);

      const bx = pt.x + nx * 1.85;
      const bz = pt.z + nz * 1.85;
      const by = getUrayamaHillHeight(bx, bz);

      const cpGroup = new THREE.Group();
      cpGroup.position.set(bx, by, bz);
      cpGroup.rotation.y = yaw;

      const seat = new THREE.Mesh(benchGeo, benchMat);
      seat.position.set(0, 0.48, 0);
      const legL = new THREE.Mesh(legGeo, benchMat);
      legL.position.set(-0.56, 0.22, 0);
      const legR = new THREE.Mesh(legGeo, benchMat);
      legR.position.set(0.56, 0.22, 0);

      const pillar = new THREE.Mesh(pillarGeo, stoneMat);
      pillar.position.set(1.05, 0.68, 0);
      const lanternMat = this.trackMat(
        new THREE.MeshStandardMaterial({
          color: '#cbd5e1',
          emissive: new THREE.Color('#64748b'),
          emissiveIntensity: 0.25,
          roughness: 0.35,
        })
      );
      const orb = new THREE.Mesh(orbGeo, lanternMat);
      orb.position.set(1.05, 1.5, 0);
      cpGroup.add(seat, legL, legR, pillar, orb);
      this.group.add(cpGroup);

      this.checkpoints.push({
        index: i + 1,
        u,
        pos: new THREE.Vector3(pt.x, pt.y, pt.z),
        yaw,
        reached: false,
        lanternMat,
      });
    });
  }

  private buildTrailGates(): void {
    const postGeo = this.trackGeo(new THREE.BoxGeometry(0.16, 1.85, 0.16));
    const railGeo = this.trackGeo(new THREE.BoxGeometry(2.1, 0.12, 0.08));
    const woodMat = this.trackMat(new THREE.MeshStandardMaterial({ color: '#5c4028', roughness: 0.82 }));
    const latchMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#f59e0b',
        emissive: new THREE.Color('#b45309'),
        emissiveIntensity: 0.4,
        roughness: 0.35,
      })
    );
    const latchGeo = this.trackGeo(new THREE.BoxGeometry(0.16, 0.16, 0.14));

    const gateFracs = [0.29, 0.52, 0.74];
    gateFracs.forEach((frac, idx) => {
      const u = this.mapClimbU(frac);
      const pt = getUrayamaTrailPointAtU(u);
      const yaw = Math.atan2(pt.tx, pt.tz);

      const gRoot = new THREE.Group();
      gRoot.position.set(pt.x, pt.y, pt.z);
      gRoot.rotation.y = yaw;

      // Left & right timber posts (leaves a narrow 0.85 m side forest bypass outside the right post!)
      const postL = new THREE.Mesh(postGeo, woodMat);
      postL.position.set(-1.1, 0.92, 0);
      const postR = new THREE.Mesh(postGeo, woodMat);
      postR.position.set(1.1, 0.92, 0);
      gRoot.add(postL, postR);

      const pivot = new THREE.Group();
      pivot.position.set(-1.05, 0, 0);
      const topBar = new THREE.Mesh(railGeo, woodMat);
      topBar.position.set(1.05, 1.25, 0);
      const midBar = new THREE.Mesh(railGeo, woodMat);
      midBar.position.set(1.05, 0.72, 0);
      const latch = new THREE.Mesh(latchGeo, latchMat);
      latch.position.set(1.96, 1.0, 0.06);
      pivot.add(topBar, midBar, latch);
      // Start open (swung outward); Hostess closes gates behind her!
      pivot.rotation.y = -Math.PI * 0.48;
      gRoot.add(pivot);
      this.group.add(gRoot);

      const col: ColliderBox = {
        minX: pt.x - 1.05,
        maxX: pt.x + 1.05,
        minY: pt.y,
        maxY: pt.y + 1.9,
        minZ: pt.z - 0.55,
        maxZ: pt.z + 0.55,
      };
      this.trailGates.push({
        id: `finale_gate_${idx + 1}`,
        u,
        pos: new THREE.Vector3(pt.x, pt.y, pt.z),
        yaw,
        closed: false,
        pivot,
        collider: col,
        lastClosedByHostessSec: -99,
      });
    });
  }

  private buildTrailLanterns(): void {
    const stoneMat = this.trackMat(new THREE.MeshStandardMaterial({ color: '#6b6a65', roughness: 0.88 }));
    const baseGeo = this.trackGeo(new THREE.CylinderGeometry(0.16, 0.24, 0.92, 6));
    const capGeo = this.trackGeo(new THREE.ConeGeometry(0.32, 0.24, 6));
    const flameGeo = this.trackGeo(new THREE.OctahedronGeometry(0.14, 0));

    const lanternFracs = [0.16, 0.35, 0.48, 0.62, 0.76, 0.85];
    lanternFracs.forEach((frac, idx) => {
      const u = this.mapClimbU(frac);
      const pt = getUrayamaTrailPointAtU(u);
      const nx = -pt.tz;
      const nz = pt.tx;
      const side = idx % 2 === 0 ? -1 : 1;
      const x = pt.x + nx * side * 1.65;
      const z = pt.z + nz * side * 1.65;
      const y = getUrayamaHillHeight(x, z);

      const g = new THREE.Group();
      g.position.set(x, y, z);
      const base = new THREE.Mesh(baseGeo, stoneMat);
      base.position.y = 0.46;
      const cap = new THREE.Mesh(capGeo, stoneMat);
      cap.position.y = 1.24;
      const flameMat = this.trackMat(
        new THREE.MeshStandardMaterial({
          color: '#fde68a',
          emissive: new THREE.Color('#ff9d2e'),
          emissiveIntensity: 0.0,
          roughness: 0.25,
        })
      );
      const flameMesh = new THREE.Mesh(flameGeo, flameMat);
      flameMesh.position.y = 1.02;
      flameMesh.visible = false;
      g.add(base, cap, flameMesh);
      this.group.add(g);

      this.trailLanterns.push({
        id: `finale_trail_lantern_${idx + 1}`,
        u,
        pos: new THREE.Vector3(x, y + 0.9, z),
        lit: false,
        litRemainingSec: 0,
        flameMat,
        flameMesh,
      });
    });
  }

  private buildSearchlightTowers(): void {
    const woodMat = this.trackMat(new THREE.MeshStandardMaterial({ color: '#4c3828', roughness: 0.85 }));
    const lampMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#fef08a',
        emissive: new THREE.Color('#fde047'),
        emissiveIntensity: 1.5,
        roughness: 0.2,
      })
    );
    const poleGeo = this.trackGeo(new THREE.CylinderGeometry(0.14, 0.22, 4.4, 7));
    const headGeo = this.trackGeo(new THREE.CylinderGeometry(0.24, 0.34, 0.56, 10));
    headGeo.rotateX(Math.PI / 2);
    const coneLen = GAME_CONFIG.finale.climb.searchlightRangeM;
    const coneRad = Math.tan(THREE.MathUtils.degToRad(GAME_CONFIG.finale.climb.searchlightHalfAngleDeg)) * coneLen;
    const coneGeo = this.trackGeo(new THREE.ConeGeometry(coneRad, coneLen, 16, 1, true));
    coneGeo.translate(0, -coneLen * 0.5, 0);
    coneGeo.rotateX(-Math.PI / 2);

    const towerFracs = [0.34, 0.58, 0.8];
    towerFracs.forEach((frac, idx) => {
      const u = this.mapClimbU(frac);
      const pt = getUrayamaTrailPointAtU(u);
      const nx = -pt.tz;
      const nz = pt.tx;
      const tx = pt.x + nx * 4.2;
      const tz = pt.z + nz * 4.2;
      const ty = getUrayamaHillHeight(tx, tz);

      const towerRoot = new THREE.Group();
      towerRoot.position.set(tx, ty, tz);

      const pole = new THREE.Mesh(poleGeo, woodMat);
      pole.position.y = 2.2;
      towerRoot.add(pole);

      const headGroup = new THREE.Group();
      headGroup.position.y = 4.35;
      const baseYaw = Math.atan2(pt.x - tx, pt.z - tz);
      headGroup.rotation.y = baseYaw;
      headGroup.rotation.x = 0.24; // angled downward onto the trail

      const head = new THREE.Mesh(headGeo, lampMat);
      const coneMat = this.trackMat(
        new THREE.MeshBasicMaterial({
          color: '#fef08a',
          transparent: true,
          opacity: 0.14,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      const coneMesh = new THREE.Mesh(coneGeo, coneMat);
      headGroup.add(head, coneMesh);
      towerRoot.add(headGroup);
      this.group.add(towerRoot);

      this.searchlights.push({
        id: `finale_searchlight_${idx + 1}`,
        u,
        pos: new THREE.Vector3(tx, ty + 4.35, tz),
        baseYaw,
        sweepPhase: idx * 2.1,
        headGroup,
        coneMat,
        active: true,
        alertCooldown: 0,
      });
    });
  }

  private buildHillHidingSpots(): void {
    // 14 diverse hill hiding spots (hollow logs, bush clusters, drainage culvert, rock overhangs, shrine crawlspace, firewood stack)
    const specs: Array<{ frac: number; side: number; kind: string; label: string }> = [
      { frac: 0.08, side: 1, kind: 'log', label: 'Hollow Cedar Log' },
      { frac: 0.14, side: -1, kind: 'bush', label: 'Dense Azalea Bush' },
      { frac: 0.21, side: 1, kind: 'rock', label: 'Mossy Rock Overhang' },
      { frac: 0.27, side: -1, kind: 'culvert', label: 'Stone Drainage Culvert' },
      { frac: 0.33, side: 1, kind: 'firewood', label: 'Stacked Firewood Rack' },
      { frac: 0.4, side: -1, kind: 'bush', label: 'Fern & Bamboo Cluster' },
      { frac: 0.46, side: 1, kind: 'shrine', label: 'Roadside Shrine Crawlspace' },
      { frac: 0.53, side: -1, kind: 'log', label: 'Fallen Pine Trunk' },
      { frac: 0.6, side: 1, kind: 'rock', label: 'Boulder Alcove' },
      { frac: 0.66, side: -1, kind: 'bush', label: 'Deep Cedar Thicket' },
      { frac: 0.72, side: 1, kind: 'culvert', label: 'Trailside Culvert Pipe' },
      { frac: 0.79, side: -1, kind: 'firewood', label: 'Timber Shed Stack' },
      { frac: 0.85, side: 1, kind: 'log', label: 'Old Hollow Stump' },
      { frac: 0.91, side: -1, kind: 'rock', label: 'Upper Ridge Overhang' },
    ];

    const logGeo = this.trackGeo(new THREE.CylinderGeometry(0.62, 0.68, 2.2, 10, 1, true));
    logGeo.rotateZ(Math.PI / 2);
    const bushGeo = this.trackGeo(new THREE.DodecahedronGeometry(0.95, 1));
    const rockGeo = this.trackGeo(new THREE.DodecahedronGeometry(1.15, 0));
    const boxGeo = this.trackGeo(new THREE.BoxGeometry(1.45, 1.1, 1.15));
    const tagGeo = this.trackGeo(new THREE.BoxGeometry(0.32, 0.22, 0.04));

    const logMat = this.trackMat(new THREE.MeshStandardMaterial({ color: '#4a3525', roughness: 0.9, side: THREE.DoubleSide }));
    const bushMat = this.trackMat(new THREE.MeshStandardMaterial({ color: '#1f4529', roughness: 0.92 }));
    const rockMat = this.trackMat(new THREE.MeshStandardMaterial({ color: '#57534e', roughness: 0.94 }));
    const woodMat = this.trackMat(new THREE.MeshStandardMaterial({ color: '#6e4e2e', roughness: 0.86 }));
    const tagMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#22c55e',
        emissive: new THREE.Color('#16a34a'),
        emissiveIntensity: 0.85,
      })
    );

    specs.forEach((sp, idx) => {
      const u = this.mapClimbU(sp.frac);
      const pt = getUrayamaTrailPointAtU(u);
      const nx = -pt.tz;
      const nz = pt.tx;
      const hx = pt.x + nx * sp.side * 2.25;
      const hz = pt.z + nz * sp.side * 2.25;
      const hy = getUrayamaHillHeight(hx, hz);
      const faceTrailYaw = Math.atan2(pt.x - hx, pt.z - hz);

      const holder = new THREE.Group();
      holder.position.set(hx, hy, hz);
      holder.rotation.y = faceTrailYaw;

      let mesh: THREE.Mesh;
      if (sp.kind === 'log' || sp.kind === 'culvert') {
        mesh = new THREE.Mesh(logGeo, sp.kind === 'culvert' ? rockMat : logMat);
        mesh.position.y = 0.6;
      } else if (sp.kind === 'bush') {
        mesh = new THREE.Mesh(bushGeo, bushMat);
        mesh.position.y = 0.72;
        mesh.scale.set(1.2, 0.9, 1.1);
      } else if (sp.kind === 'rock') {
        mesh = new THREE.Mesh(rockGeo, rockMat);
        mesh.position.y = 0.85;
        mesh.scale.set(1.3, 0.85, 1.05);
      } else {
        mesh = new THREE.Mesh(boxGeo, woodMat);
        mesh.position.y = 0.56;
      }
      holder.add(mesh);

      // Perfectionist green learned-spot tag (hidden until Perfectionist learns this spot)
      const tag = new THREE.Mesh(tagGeo, tagMat);
      tag.position.set(0, 1.55, 0);
      tag.visible = false;
      holder.add(tag);
      this.group.add(holder);

      const spotId = `finale_hide_${idx + 1}`;
      this.spotTagMeshes.set(spotId, tag);
      this.hidingSpots.push({
        id: spotId,
        room: 'Urayama Hill Trail',
        label: sp.label,
        prompt: `Hide · ${sp.label}`,
        triggerPos: new THREE.Vector3(hx, hy + 0.9, hz),
        cameraPos: new THREE.Vector3(hx, hy + 0.82, hz),
        exitPos: new THREE.Vector3(pt.x, pt.y, pt.z),
        baseYaw: faceTrailYaw,
        maskKind: sp.kind === 'bush' ? 'curtain' : 'slats',
      });
    });
  }

  private buildSummitArena(): void {
    const sc = this.summitCenter;
    const ringR = GAME_CONFIG.finale.boss.lanternRingRadiusM; // 5.1 m inside 14 m plateau

    const pillarGeo = this.trackGeo(new THREE.CylinderGeometry(0.24, 0.34, 1.38, 6));
    const capGeo = this.trackGeo(new THREE.ConeGeometry(0.46, 0.34, 6));
    const flameGeo = this.trackGeo(new THREE.OctahedronGeometry(0.2, 1));
    const decalGeo = this.trackGeo(new THREE.PlaneGeometry(0.46, 0.46));
    const ringGeo = this.trackGeo(new THREE.RingGeometry(0.44, 0.58, 18));
    ringGeo.rotateX(-Math.PI / 2);

    const stoneMat = this.trackMat(new THREE.MeshStandardMaterial({ color: '#5b5852', roughness: 0.9 }));

    // 6 Lantern Pillars arranged around the summit tree
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2 + Math.PI / 6;
      const lx = sc.x + Math.cos(ang) * ringR;
      const lz = sc.z + Math.sin(ang) * ringR;
      const ly = getUrayamaHillHeight(lx, lz);
      const houseId = this.visitedHouseOrder[i] ?? GAME_CONFIG.finale.boss.defaultHouseOrder[i];
      const info = NAMES.finale.houseSymbolLabels[houseId] ?? {
        symbol: `${i + 1}`,
        short: `House ${i + 1}`,
        clue: `Lantern ${i + 1}`,
      };

      const pGroup = new THREE.Group();
      pGroup.position.set(lx, ly, lz);
      pGroup.rotation.y = Math.atan2(sc.x - lx, sc.z - lz);

      const pillar = new THREE.Mesh(pillarGeo, stoneMat);
      pillar.position.y = 0.69;
      const cap = new THREE.Mesh(capGeo, stoneMat);
      cap.position.y = 1.72;

      const flameMat = this.trackMat(
        new THREE.MeshStandardMaterial({
          color: '#fef08a',
          emissive: new THREE.Color('#ffae33'),
          emissiveIntensity: 0.0,
          roughness: 0.2,
        })
      );
      const flameMesh = new THREE.Mesh(flameGeo, flameMat);
      flameMesh.position.y = 1.48;
      flameMesh.visible = false;

      const symTex = createSymbolDecalTexture(info.symbol, info.short);
      const decalMat = this.trackMat(
        new THREE.MeshBasicMaterial({
          ...(symTex ? { map: symTex } : {}),
          color: symTex ? '#ffffff' : '#fde68a',
        })
      );
      if (symTex) this.disposableTexs.push(symTex);
      const decalFront = new THREE.Mesh(decalGeo, decalMat);
      decalFront.position.set(0, 0.95, 0.34);
      const decalBack = new THREE.Mesh(decalGeo, decalMat);
      decalBack.position.set(0, 0.95, -0.34);
      decalBack.rotation.y = Math.PI;

      const ringMat = this.trackMat(
        new THREE.MeshBasicMaterial({
          color: '#fbbf24',
          transparent: true,
          opacity: 0.45,
          side: THREE.DoubleSide,
        })
      );
      const ringMesh = new THREE.Mesh(ringGeo, ringMat);
      ringMesh.position.y = 0.06;

      pGroup.add(pillar, cap, flameMesh, decalFront, decalBack, ringMesh);
      this.group.add(pGroup);

      this.summitLanterns.push({
        index: i,
        houseId,
        symbol: info.symbol,
        houseLabel: info.short,
        clue: info.clue,
        pos: new THREE.Vector3(lx, ly + 1.0, lz),
        lit: false,
        flameMat,
        flameMesh,
        ringMesh,
      });
    }

    // 6 Paper Streamer Banners hanging around the summit tree trunk showing the 6 house order symbols
    const streamerGeo = this.trackGeo(new THREE.PlaneGeometry(0.62, 1.55));
    for (let i = 0; i < 6; i++) {
      const houseId = this.visitedHouseOrder[i] ?? GAME_CONFIG.finale.boss.defaultHouseOrder[i];
      const info = NAMES.finale.houseSymbolLabels[houseId] ?? { symbol: `${i + 1}`, short: `House ${i + 1}` };
      const ang = (i / 6) * Math.PI * 2;
      const tex = createSymbolDecalTexture(`${i + 1}:${info.symbol}`, info.short, '#fef08a');
      if (tex) this.disposableTexs.push(tex);
      const mat = this.trackMat(
        new THREE.MeshStandardMaterial({
          ...(tex ? { map: tex } : {}),
          color: '#fffbeb',
          emissive: new THREE.Color('#fbbf24'),
          emissiveIntensity: 0.35,
          side: THREE.DoubleSide,
          roughness: 0.7,
        })
      );
      const banner = new THREE.Mesh(streamerGeo, mat);
      banner.position.set(sc.x + Math.cos(ang) * 2.1, sc.y + 3.45, sc.z + Math.sin(ang) * 2.1);
      banner.lookAt(sc.x + Math.cos(ang) * 8, sc.y + 3.45, sc.z + Math.sin(ang) * 8);
      this.group.add(banner);
      this.streamerMeshes.push(banner);
    }

    // Gold streamers (shown during E2 Keep the Wish)
    const goldMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#facc15',
        emissive: new THREE.Color('#eab308'),
        emissiveIntensity: 0.85,
        side: THREE.DoubleSide,
      })
    );
    const goldGeo = this.trackGeo(new THREE.PlaneGeometry(0.24, 3.6));
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const gMesh = new THREE.Mesh(goldGeo, goldMat);
      gMesh.position.set(sc.x + Math.cos(a) * 3.8, sc.y + 4.4, sc.z + Math.sin(a) * 3.8);
      gMesh.rotation.y = -a;
      this.goldStreamerGroup.add(gMesh);
    }
    this.goldStreamerGroup.visible = false;
    this.group.add(this.goldStreamerGroup);

    // Glowing Altar at the roots of the ancient tree
    this.altarPos.set(sc.x, sc.y, sc.z + 1.55);
    this.altarGroup.position.copy(this.altarPos);
    const altarBase = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(1.4, 0.92, 0.92)),
      stoneMat
    );
    altarBase.position.y = 0.46;
    this.altarSlotMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#38bdf8',
        emissive: new THREE.Color('#0284c7'),
        emissiveIntensity: 0.45,
        roughness: 0.25,
      })
    );
    this.altarSlotMesh = new THREE.Mesh(
      this.trackGeo(new THREE.CylinderGeometry(0.24, 0.24, 0.14, 16)),
      this.altarSlotMat
    );
    this.altarSlotMesh.position.y = 0.96;
    this.altarGroup.add(altarBase, this.altarSlotMesh);
    this.group.add(this.altarGroup);

    // 3 Summit Hiding Rocks (Mascot inspects every 20 s)
    const boulderGeo = this.trackGeo(new THREE.DodecahedronGeometry(1.18, 0));
    const rockMat = this.trackMat(new THREE.MeshStandardMaterial({ color: '#52525b', roughness: 0.92 }));
    const rockAngles = [0.65, 2.55, 4.75];
    rockAngles.forEach((ang, idx) => {
      const rx = sc.x + Math.cos(ang) * 6.15;
      const rz = sc.z + Math.sin(ang) * 6.15;
      const ry = getUrayamaHillHeight(rx, rz);
      const rock = new THREE.Mesh(boulderGeo, rockMat);
      rock.position.set(rx, ry + 0.85, rz);
      rock.scale.set(1.25, 0.92, 1.05);
      this.group.add(rock);

      const spotId = `summit_hide_rock_${idx + 1}`;
      const pos = new THREE.Vector3(rx, ry, rz);
      this.summitRocks.push({ spotId, pos });
      const inX = sc.x + Math.cos(ang) * 4.9;
      const inZ = sc.z + Math.sin(ang) * 4.9;
      const inY = getUrayamaHillHeight(inX, inZ);
      this.hidingSpots.push({
        id: spotId,
        room: 'Urayama Summit Arena',
        label: `Summit Hiding Rock ${idx + 1}`,
        prompt: `Hide · Summit Rock ${idx + 1}`,
        triggerPos: new THREE.Vector3(rx, ry + 0.95, rz),
        cameraPos: new THREE.Vector3(rx, ry + 0.9, rz),
        exitPos: new THREE.Vector3(inX, inY, inZ),
        baseYaw: Math.atan2(sc.x - rx, sc.z - rz),
        maskKind: 'slats',
      });
    });
  }

  private buildClimbCreatures(): void {
    const configs: Array<{ id: string; archetype: CreatureArchetypeId; frac: number }> = [
      { id: 'finale_hostess', archetype: 'hostess', frac: 0.27 },
      { id: 'finale_crooner', archetype: 'crooner', frac: 0.49 },
      { id: 'finale_collector', archetype: 'collector', frac: 0.68 },
      { id: 'finale_perfectionist', archetype: 'perfectionist', frac: 0.83 },
    ];

    configs.forEach((cfg) => {
      const u = this.mapClimbU(cfg.frac);
      const pt = getUrayamaTrailPointAtU(u);
      const c = new Creature({
        id: cfg.id,
        label: NAMES.archetypes[cfg.archetype] ?? cfg.archetype,
        role: 'night_patrol',
        indoor: false,
        archetype: cfg.archetype,
        spawnPos: { x: pt.x, y: pt.y, z: pt.z },
        spawnYaw: Math.atan2(pt.tx, pt.tz),
      });
      c.setActive(false);
      this.group.add(c.root);
      this.climbCreatures.push(c);
      this.climbCreatureHomeUs.push(u);
    });
  }

  public setQuality(q: QualityTier): void {
    this.quality = q;
    const maxTowers = q === 'low' ? GAME_CONFIG.finale.climb.searchlightLowTierCount : this.searchlights.length;
    this.searchlights.forEach((sl, idx) => {
      sl.active = idx < maxTowers;
      sl.headGroup.visible = sl.active;
    });
    this.climbCreatures.forEach((c) => c.setQuality(q));
    this.bossVisual.setQuality(q);
  }

  public setGuideVisible(visible: boolean): void {
    this.group.visible = visible || this.finaleActive;
    this.guideLanternGroup.visible = visible || this.finaleActive;
  }

  public isActive(): boolean {
    return this.finaleActive;
  }

  public getCheckpointSpawn(checkpointIndex: number): { x: number; y: number; z: number; yaw: number } {
    if (checkpointIndex >= 5) {
      const sc = this.summitCenter;
      const sx = sc.x;
      const sz = sc.z + 5.8;
      return { x: sx, y: getUrayamaHillHeight(sx, sz), z: sz, yaw: Math.PI };
    }
    if (checkpointIndex >= 1 && checkpointIndex <= this.checkpoints.length) {
      const cp = this.checkpoints[checkpointIndex - 1];
      return { x: cp.pos.x, y: cp.pos.y, z: cp.pos.z, yaw: cp.yaw };
    }
    const hub = GAME_CONFIG.hub.spawnPos;
    return { x: hub.x, y: getUrayamaHillHeight(hub.x, hub.z), z: hub.z, yaw: 0.4 };
  }

  public startFinale(opts: {
    checkpointIndex: number;
    visitedHouseOrder?: string[];
    litLanternIndices?: number[];
    bossStarted?: boolean;
    hasCassetteRecorder?: boolean;
  }): void {
    this.finaleActive = true;
    this.group.visible = true;
    this.checkpointIndex = Math.max(0, Math.min(5, opts.checkpointIndex));
    this.hasCassetteRecorder = opts.hasCassetteRecorder ?? true;
    this.wrongPhraseChaseTimer = 0;
    this.bossKneeling = false;
    this.bossToyMode = false;
    this.bossDefeated = false;
    this.altarOpen = false;
    this.goldStreamerGroup.visible = false;
    this.altarSlotMat.emissiveIntensity = 0.45;

    if (opts.visitedHouseOrder && opts.visitedHouseOrder.length === 6) {
      this.visitedHouseOrder = [...opts.visitedHouseOrder];
    }

    // Reset checkpoints visual state
    this.checkpoints.forEach((cp) => {
      cp.reached = cp.index <= this.checkpointIndex;
      cp.lanternMat.emissive.set(cp.reached ? '#fbbf24' : '#64748b');
      cp.lanternMat.emissiveIntensity = cp.reached ? 1.45 : 0.25;
    });

    // Reset trail gates & lanterns
    this.trailGates.forEach((g) => {
      g.closed = false;
      g.pivot.rotation.y = -Math.PI * 0.48;
    });
    this.rebuildGateColliders();
    this.trailLanterns.forEach((l) => {
      l.lit = false;
      l.litRemainingSec = 0;
      l.flameMesh.visible = false;
      l.flameMat.emissiveIntensity = 0;
    });

    // Restore summit lantern progress
    const litSet = new Set(opts.litLanternIndices ?? []);
    this.litOrderProgress = litSet.size;
    this.summitLanterns.forEach((l) => {
      l.lit = litSet.has(l.index);
      l.flameMesh.visible = l.lit;
      l.flameMat.emissiveIntensity = l.lit ? 1.65 : 0;
    });

    // Position climb creatures at their hill posts
    this.climbCreatures.forEach((c, idx) => {
      const pt = getUrayamaTrailPointAtU(this.climbCreatureHomeUs[idx]);
      c.resetToHome();
      c.teleportTo({ x: pt.x, y: pt.y, z: pt.z }, Math.atan2(pt.tx, pt.tz));
      c.setActive(this.checkpointIndex < 5);
    });

    // Setup Boss
    this.bossActive = Boolean(opts.bossStarted || this.checkpointIndex >= 5);
    this.summitIntroTriggered = this.bossActive;
    this.bossPos.set(this.summitCenter.x, this.summitCenter.y, this.summitCenter.z - 2.6);
    this.bossRoot.position.copy(this.bossPos);
    this.bossRoot.visible = true;
    this.bossVisual.setSmileScale(Math.max(0.15, 1.0 - this.litOrderProgress * 0.14));
    this.bossPulseTimer = GAME_CONFIG.finale.boss.sensePulseIntervalSec;
    this.bossRockCheckTimer = GAME_CONFIG.finale.boss.rockCheckIntervalSec;
    this.setQuality(this.quality);
  }

  public stopFinale(): void {
    this.finaleActive = false;
    this.bossActive = false;
    this.wrongPhraseChaseTimer = 0;
    this.climbCreatures.forEach((c) => c.setActive(false));
    this.bossRoot.visible = false;
    this.bossPulseRing.visible = false;
    this.activeGateColliders.length = 0;
    this.group.visible = false;
  }

  public startSummitBossFight(): void {
    this.bossActive = true;
    this.bossDefeated = false;
    this.bossKneeling = false;
    this.summitIntroTriggered = true;
    this.checkpointIndex = 5;
    this.bossRoot.visible = true;
    this.bossPos.set(this.summitCenter.x, this.summitCenter.y, this.summitCenter.z - 3.2);
    this.bossRoot.position.copy(this.bossPos);
    this.bossPulseTimer = GAME_CONFIG.finale.boss.sensePulseIntervalSec;
    this.bossRockCheckTimer = GAME_CONFIG.finale.boss.rockCheckIntervalSec;
    this.callbacks.onSummonSummitCreatureSeen?.();
    // Deactivate normal trail patrol creatures until a wrong lantern summons them
    this.climbCreatures.forEach((c) => c.setActive(false));
  }

  public startWrongPhraseChase(durationSec = GAME_CONFIG.finale.boss.wrongOrderChaseSec): void {
    this.wrongPhraseChaseTimer = durationSec;
    this.bossDefeated = false;
    this.bossKneeling = false;
    this.bossActive = true;
    this.bossVisual.setSmileScale(0.95);
    this.bossRoot.visible = true;
    this.bossPos.set(this.summitCenter.x, this.summitCenter.y, this.summitCenter.z - 4.4);
    this.bossRoot.position.copy(this.bossPos);
    this.callbacks.onToast?.(formatStoryText(NAMES.toasts.finaleWrongPhraseChase));
  }

  /** Dev helper: spawn/teleport a single hill archetype near the player for quick testing */
  public devSpawnHillCreature(archetype: CreatureArchetypeId, playerPos: Vec3Like): boolean {
    const c = this.climbCreatures.find((cr) => cr.getArchetypeId() === archetype);
    if (!c) return false;
    this.group.visible = true;
    const nx = playerPos.x + 6.0;
    const nz = playerPos.z - 5.0;
    const ny = getUrayamaHillHeight(nx, nz);
    c.setActive(true);
    c.teleportTo({ x: nx, y: ny, z: nz }, Math.atan2(playerPos.x - nx, playerPos.z - nz));
    c.forceWakeAndInvestigate(playerPos);
    return true;
  }

  /** Cutscene staging hooks */
  public stageCutsceneProp(propName: string, value: boolean | number | string): void {
    if (propName === 'summit_circle' && Boolean(value)) {
      this.group.visible = true;
      this.bossRoot.visible = true;
      this.bossKneeling = false;
      this.bossToyMode = false;
      this.bossPos.set(this.summitCenter.x, this.summitCenter.y, this.summitCenter.z - 2.2);
      this.bossRoot.position.copy(this.bossPos);
      this.climbCreatures.forEach((c, i) => {
        const a = (i / 4) * Math.PI * 2 + 0.4;
        const cx = this.summitCenter.x + Math.cos(a) * 4.5;
        const cz = this.summitCenter.z + Math.sin(a) * 4.5;
        const cy = getUrayamaHillHeight(cx, cz);
        c.setActive(false);
        c.root.visible = true;
        c.teleportTo({ x: cx, y: cy, z: cz }, Math.atan2(this.summitCenter.x - cx, this.summitCenter.z - cz));
      });
    } else if (propName === 'summit_lanterns_out' && Boolean(value)) {
      this.summitLanterns.forEach((l) => {
        l.lit = false;
        l.flameMesh.visible = false;
        l.flameMat.emissiveIntensity = 0;
      });
    } else if (propName === 'boss_kneel' && Boolean(value)) {
      this.group.visible = true;
      this.bossRoot.visible = true;
      this.bossKneeling = true;
      this.bossVisual.setSmileScale(0.15);
    } else if (propName === 'altar_open' && Boolean(value)) {
      this.altarOpen = true;
      this.altarSlotMat.emissiveIntensity = 2.0;
    } else if (propName === 'creatures_toy_mode' && Boolean(value)) {
      this.group.visible = true;
      this.bossRoot.visible = true;
      this.bossToyMode = true;
      this.bossVisual.setSmileScale(0.08);
      this.bossVisual.root.scale.setScalar(0.42); // shrinks to ordinary plush mascot toy!
      this.bossPos.set(this.summitCenter.x, this.summitCenter.y, this.summitCenter.z - 1.5);
      this.bossRoot.position.copy(this.bossPos);
    } else if (propName === 'gold_streamers' && Boolean(value)) {
      this.group.visible = true;
      this.goldStreamerGroup.visible = true;
    }
  }

  public restoreBossVisualScale(): void {
    this.bossToyMode = false;
    this.bossVisual.root.scale.setScalar(GAME_CONFIG.finale.boss.scaleFactor);
  }

  /** Returns active lit trail lanterns as standard Attractors so Crooner & others react to them. */
  public getActiveLanternAttractors(): ActiveAttractorInfo[] {
    const out: ActiveAttractorInfo[] = [];
    for (const l of this.trailLanterns) {
      if (l.lit && l.litRemainingSec > 0) {
        out.push({
          id: l.id,
          kind: 'music_box',
          label: 'Trail Lantern',
          position: { x: l.pos.x, y: l.pos.y, z: l.pos.z },
          radius: GAME_CONFIG.finale.climb.lanternDecoyRadiusM,
          lingerSec: l.litRemainingSec,
          indoor: false,
        });
      }
    }
    return out;
  }

  /** Finds nearest interactable finale prop (trail gate, trail lantern, summit lantern, or open altar). */
  public findNearestInteractable(playerPos: Vec3Like, lookDir: THREE.Vector3): FinaleInteractablePrompt | null {
    if (!this.finaleActive) return null;
    let best: FinaleInteractablePrompt | null = null;
    let bestScore = Infinity;

    const consider = (
      id: string,
      kind: FinaleInteractablePrompt['kind'],
      label: string,
      pos: THREE.Vector3,
      maxDist = 2.85
    ) => {
      const dx = pos.x - playerPos.x;
      const dy = pos.y - (playerPos.y + 1.2);
      const dz = pos.z - playerPos.z;
      const dist = Math.hypot(dx, dy, dz);
      if (dist > maxDist) return;
      const len = dist || 1;
      const dot = (dx * lookDir.x + dy * lookDir.y + dz * lookDir.z) / len;
      if (dot < 0.42 && dist > 1.35) return;
      const score = dist - dot * 0.6;
      if (score < bestScore) {
        bestScore = score;
        best = { id, kind, label, position: pos.clone() };
      }
    };

    for (const g of this.trailGates) {
      if (g.closed) {
        consider(g.id, 'trail_gate', NAMES.prompts.openTrailGate, g.pos, 2.8);
      }
    }
    for (const l of this.trailLanterns) {
      if (!l.lit) {
        consider(l.id, 'trail_lantern', NAMES.prompts.lightTrailLantern, l.pos, 2.75);
      }
    }
    if (this.bossActive && !this.bossDefeated && this.wrongPhraseChaseTimer <= 0) {
      for (const sl of this.summitLanterns) {
        if (!sl.lit) {
          consider(
            `summit_lantern_${sl.index}`,
            'summit_lantern',
            `${NAMES.prompts.igniteSummitLantern} [${sl.symbol} · ${sl.houseLabel}]`,
            sl.pos,
            2.95
          );
        }
      }
    }
    if (this.altarOpen && this.wrongPhraseChaseTimer <= 0) {
      consider('summit_altar', 'summit_altar', NAMES.prompts.useSummitAltar, this.altarPos, 3.1);
    }
    return best;
  }

  public interactWith(id: string): {
    handled: boolean;
    litLanternIndices?: number[];
    wrongLantern?: boolean;
    bossDefeatedNow?: boolean;
  } {
    // 1. Trail Gate reopen (noise 4)
    const gate = this.trailGates.find((g) => g.id === id);
    if (gate && gate.closed) {
      gate.closed = false;
      gate.pivot.rotation.y = -Math.PI * 0.48;
      this.rebuildGateColliders();
      audioEngine.playSfx('gate_creak', gate.pos, 0.9, GAME_CONFIG.noiseRadii.finaleTrailGate);
      this.callbacks.onToast?.('Unlatched the trail gate.');
      return { handled: true };
    }

    // 2. Trail Decoy Lantern ignite
    const tl = this.trailLanterns.find((l) => l.id === id);
    if (tl && !tl.lit) {
      tl.lit = true;
      tl.litRemainingSec = GAME_CONFIG.finale.climb.lanternDecoyDurationSec;
      tl.flameMesh.visible = true;
      tl.flameMat.emissiveIntensity = 1.6;
      audioEngine.playSfx('lantern_ignite', tl.pos, 0.9, GAME_CONFIG.noiseRadii.finaleLanternLight);
      this.callbacks.onDistractionUsed?.();
      this.callbacks.onTutorial?.('lanternDecoy');
      this.callbacks.onToast?.(NAMES.toasts.finaleLanternLit);
      return { handled: true };
    }

    // 3. Summit Boss Lantern Pillar ignite
    if (id.startsWith('summit_lantern_')) {
      const idx = Number(id.replace('summit_lantern_', ''));
      const sl = this.summitLanterns[idx];
      if (!sl || sl.lit || !this.bossActive || this.bossDefeated) return { handled: false };

      const expectedIndex = this.litOrderProgress;
      if (sl.index === expectedIndex) {
        sl.lit = true;
        sl.flameMesh.visible = true;
        sl.flameMat.emissiveIntensity = 1.75;
        this.litOrderProgress += 1;

        // Push Mascot back 3 m and shrink smile step-by-step
        const dx = this.bossPos.x - sl.pos.x;
        const dz = this.bossPos.z - sl.pos.z;
        const dLen = Math.hypot(dx, dz) || 1;
        const kb = GAME_CONFIG.finale.boss.lanternKnockbackM;
        this.bossPos.x += (dx / dLen) * kb;
        this.bossPos.z += (dz / dLen) * kb;
        // Clamp boss inside 14 m summit plateau
        const offX = this.bossPos.x - this.summitCenter.x;
        const offZ = this.bossPos.z - this.summitCenter.z;
        const offR = Math.hypot(offX, offZ);
        if (offR > GAME_CONFIG.finale.boss.arenaRadiusM - 0.6) {
          const clampScale = (GAME_CONFIG.finale.boss.arenaRadiusM - 0.6) / offR;
          this.bossPos.x = this.summitCenter.x + offX * clampScale;
          this.bossPos.z = this.summitCenter.z + offZ * clampScale;
        }
        this.bossPos.y = getUrayamaHillHeight(this.bossPos.x, this.bossPos.z);
        this.bossVisual.setSmileScale(Math.max(0.14, 1.0 - this.litOrderProgress * 0.14));

        audioEngine.playSfx('lantern_ignite', sl.pos, 1.0, 4.0);
        audioEngine.playSfx('mascot_recoil', this.bossPos, 0.95, 0);

        const litIndices = this.summitLanterns.filter((l) => l.lit).map((l) => l.index);
        if (this.litOrderProgress >= GAME_CONFIG.finale.boss.totalLanterns) {
          this.bossDefeated = true;
          this.bossKneeling = true;
          this.altarOpen = true;
          this.altarSlotMat.emissiveIntensity = 2.1;
          this.climbCreatures.forEach((c) => c.setActive(false));
          audioEngine.playSfx('summit_altar_open', this.altarPos, 1.0, 0);
          this.callbacks.onToast?.(formatStoryText(NAMES.toasts.finaleSummitComplete));
          this.callbacks.onSummitBossDefeated?.();
          return { handled: true, litLanternIndices: litIndices, bossDefeatedNow: true };
        }
        this.callbacks.onToast?.(formatStoryText(NAMES.toasts.finaleSummitLanternRight));
        return { handled: true, litLanternIndices: litIndices };
      } else {
        // Wrong order -> loud bell (noise 15) + summon all 4 creatures rushing to the summit!
        audioEngine.playSfx('school_bell', sl.pos, 1.15, GAME_CONFIG.finale.boss.wrongLanternNoise);
        this.callbacks.onAlarmTriggered?.();
        this.summonAllCreaturesToSummit();
        this.callbacks.onToast?.(NAMES.toasts.finaleSummitLanternWrong);
        return { handled: true, wrongLantern: true };
      }
    }

    // 4. Summit Altar (opens Choice screen if player interacts directly)
    if (id === 'summit_altar' && this.altarOpen) {
      this.callbacks.onAltarActivated?.();
      return { handled: true };
    }

    return { handled: false };
  }

  /** Plays the cassette recorder whisper hint for the next unlit Summit Lantern. */
  public playCassetteWhisperHint(): string {
    const next = this.summitLanterns[this.litOrderProgress];
    const hint = next
      ? `${next.symbol} (${next.houseLabel}) — ${next.clue}`
      : 'All six lanterns are lit. Step up to the glowing altar.';
    audioEngine.playSfx('cassette_whisper', undefined, 0.95, GAME_CONFIG.noiseRadii.finaleCassetteWhisper);
    this.callbacks.onToast?.(NAMES.toasts.finaleCassetteHint.replace('{hint}', hint));
    return hint;
  }

  public recordPlayerUsedHillSpot(spotId: string): void {
    if (!spotId.startsWith('finale_hide_')) return;
    if (!this.perfectionistUsedSpots.includes(spotId)) {
      this.perfectionistUsedSpots.push(spotId);
    }
    const tag = this.spotTagMeshes.get(spotId);
    if (tag) tag.visible = true;
  }

  private summonAllCreaturesToSummit(): void {
    const sc = this.summitCenter;
    const cap = this.quality === 'low' ? 2 : this.climbCreatures.length;
    for (let i = 0; i < cap; i++) {
      const c = this.climbCreatures[i];
      const ang = (i / cap) * Math.PI * 2;
      const sx = sc.x + Math.cos(ang) * 9.8;
      const sz = sc.z + Math.sin(ang) * 9.8;
      const sy = getUrayamaHillHeight(sx, sz);
      c.setActive(true);
      c.teleportTo({ x: sx, y: sy, z: sz }, Math.atan2(sc.x - sx, sc.z - sz));
      c.forceWakeAndInvestigate(sc);
    }
  }

  private rebuildGateColliders(): void {
    this.activeGateColliders.length = 0;
    for (const g of this.trailGates) {
      if (g.closed) {
        this.activeGateColliders.push(g.collider);
      }
    }
  }

  /** Computes normalized altitude climb progress 0..1 from Hub (8..18m) to Summit (~40..45m). */
  public getAltitudeProgress01(playerY: number): number {
    const minY = 17.5;
    const maxY = Math.max(25, this.summitCenter.y);
    return THREE.MathUtils.clamp((playerY - minY) / (maxY - minY), 0, 1);
  }

  /** Resolves nearest walkable climb node for AI stuck-unstuck recovery. */
  public resolveNearestClimbNode(pos: Vec3Like): Vec3Like {
    let best = this.climbNodes[0];
    let bestD2 = Infinity;
    for (const n of this.climbNodes) {
      const dx = n.x - pos.x;
      const dz = n.z - pos.z;
      const d2 = dx * dx + dz * dz;
      if (d2 < bestD2) {
        bestD2 = d2;
        best = n;
      }
    }
    return best;
  }

  public update(ctx: {
    dt: number;
    elapsed: number;
    playerPos: THREE.Vector3;
    playerEyePos: THREE.Vector3;
    playerHiding: HidingStateSnapshot;
    playerTorchOn: boolean;
    difficulty: DifficultyLevel;
    storyAssist: boolean;
    newGamePlus: boolean;
    inCutscene: boolean;
  }): FinaleHudSnapshot {
    const dt = ctx.dt;
    this.singBlur01 = 0;

    // Always animate boss visual smoothly during cutscenes/credits too
    if (this.bossRoot.visible) {
      const bossAnim = this.bossToyMode
        ? 'toy'
        : this.bossKneeling
          ? 'kneel'
          : this.bossActive
            ? 'walk'
            : 'statue';
      this.bossVisual.updateAnimation(bossAnim, dt, this.bossActive && !this.bossKneeling ? 1.4 : 0, 0.8);
      this.bossRoot.position.copy(this.bossPos);
      this.bossRoot.rotation.y = this.bossYaw;
    }

    // Gentle sway on summit paper streamers
    for (let i = 0; i < this.streamerMeshes.length; i++) {
      this.streamerMeshes[i].rotation.z = Math.sin(ctx.elapsed * 1.8 + i * 1.1) * 0.08;
    }

    if (!this.finaleActive || ctx.inCutscene) {
      return this.getHudSnapshot(ctx.playerPos.y);
    }

    // 1. Checkpoints CP1..CP4 auto-trigger along climb
    for (const cp of this.checkpoints) {
      if (!cp.reached) {
        const d = Math.hypot(ctx.playerPos.x - cp.pos.x, ctx.playerPos.z - cp.pos.z);
        if (d <= GAME_CONFIG.finale.climb.checkpointTriggerRadiusM) {
          cp.reached = true;
          cp.lanternMat.emissive.set('#fbbf24');
          cp.lanternMat.emissiveIntensity = 1.5;
          if (cp.index > this.checkpointIndex) {
            this.checkpointIndex = cp.index;
          }
          this.callbacks.onCheckpointReached?.(cp.index);
        }
      }
    }

    // 2. Trail Decoy Lantern timers
    for (const l of this.trailLanterns) {
      if (l.lit) {
        l.litRemainingSec -= dt;
        l.flameMesh.rotation.y += dt * 3.0;
        if (l.litRemainingSec <= 0) {
          l.lit = false;
          l.flameMesh.visible = false;
          l.flameMat.emissiveIntensity = 0;
        }
      }
    }

    // 3. Rotating Searchlight Towers (sweep + player beam spot -> Collector charges!)
    if (this.searchlightWarningTimer > 0) {
      this.searchlightWarningTimer = Math.max(0, this.searchlightWarningTimer - dt);
    }
    for (const sl of this.searchlights) {
      if (!sl.active) continue;
      if (sl.alertCooldown > 0) sl.alertCooldown -= dt;
      sl.sweepPhase += dt * GAME_CONFIG.finale.climb.searchlightSweepSpeedRad;
      const curYaw = sl.baseYaw + Math.sin(sl.sweepPhase) * 0.68;
      sl.headGroup.rotation.y = curYaw;

      if (!ctx.playerHiding.active) {
        const dx = ctx.playerPos.x - sl.pos.x;
        const dz = ctx.playerPos.z - sl.pos.z;
        const dist = Math.hypot(dx, dz);
        if (dist <= GAME_CONFIG.finale.climb.searchlightRangeM) {
          const fwdX = Math.sin(curYaw);
          const fwdZ = Math.cos(curYaw);
          const cosAng = (dx * fwdX + dz * fwdZ) / (dist || 1);
          const minCos = Math.cos(THREE.MathUtils.degToRad(GAME_CONFIG.finale.climb.searchlightHalfAngleDeg));
          if (cosAng >= minCos) {
            this.searchlightWarningTimer = 1.6;
            sl.coneMat.color.set('#ef4444');
            sl.coneMat.opacity = 0.28;
            if (sl.alertCooldown <= 0) {
              sl.alertCooldown = 8.0;
              audioEngine.playSfx('searchlight_alert', sl.pos, 0.95, 16.0);
              this.callbacks.onAlarmTriggered?.();
              this.callbacks.onToast?.(NAMES.toasts.finaleSearchlightSpotted);
              // Alert Collector to charge player position!
              const collector = this.climbCreatures.find((c) => c.getArchetypeId() === 'collector');
              if (collector) {
                collector.setActive(true);
                collector.forceWakeAndInvestigate(ctx.playerPos);
              }
            }
          } else {
            sl.coneMat.color.set('#fef08a');
            sl.coneMat.opacity = 0.14;
          }
        }
      }
    }

    // 4. Summit trigger detection (enters Summit Arena -> plays C6b!)
    if (!this.summitIntroTriggered) {
      const distSummit = Math.hypot(
        ctx.playerPos.x - this.summitCenter.x,
        ctx.playerPos.z - this.summitCenter.z
      );
      if (
        distSummit <= GAME_CONFIG.finale.climb.summitTriggerRadiusM &&
        ctx.playerPos.y >= this.summitCenter.y - 2.4
      ) {
        this.summitIntroTriggered = true;
        this.checkpointIndex = 5;
        this.callbacks.onSummitEntered?.();
        return this.getHudSnapshot(ctx.playerPos.y);
      }
    }

    // 5. Update 4 Climb Creatures (Low tier caps active creatures to nearest 2; >120 m throttled to 2 Hz)
    const activeAttractors = this.getActiveLanternAttractors();
    if (!this.bossActive || this.climbCreatures.some((c) => c.isActive())) {
      if (!this.bossActive && this.quality === 'low') {
        const sorted = this.climbCreatures
          .map((c, idx) => ({
            c,
            idx,
            d: Math.hypot(c.position.x - ctx.playerPos.x, c.position.z - ctx.playerPos.z),
          }))
          .sort((a, b) => a.d - b.d);
        sorted.forEach((entry, rank) => {
          entry.c.setActive(rank < GAME_CONFIG.finale.climb.lowTierMaxActiveCreatures);
        });
      }

      for (const c of this.climbCreatures) {
        if (!c.isActive()) continue;
        // Hostess closes trail gates behind her & extinguishes nearby lit trail lanterns!
        if (c.getArchetypeId() === 'hostess') {
          for (const g of this.trailGates) {
            if (!g.closed && ctx.elapsed - g.lastClosedByHostessSec > 18) {
              const dg = Math.hypot(c.position.x - g.pos.x, c.position.z - g.pos.z);
              if (dg < 2.2) {
                g.closed = true;
                g.lastClosedByHostessSec = ctx.elapsed;
                g.pivot.rotation.y = 0;
                this.rebuildGateColliders();
                audioEngine.playSfx('gate_creak', g.pos, 0.75, 0);
                this.callbacks.onTutorial?.('trailGates');
                this.callbacks.onToast?.(NAMES.toasts.finaleGateClosedByHostess);
              }
            }
          }
          for (const l of this.trailLanterns) {
            if (l.lit) {
              const dl = Math.hypot(c.position.x - l.pos.x, c.position.z - l.pos.z);
              if (dl < 2.2) {
                l.lit = false;
                l.litRemainingSec = 0;
                l.flameMesh.visible = false;
                l.flameMat.emissiveIntensity = 0;
                audioEngine.playSfx('lantern_snuff', l.pos, 0.8, 0);
                this.callbacks.onToast?.(NAMES.toasts.finaleLanternSnuffed);
              }
            }
          }
        }

        // Slope guard + unstuck recovery on hill
        const slope = getUrayamaHillSlope(c.position.x, c.position.z);
        if (slope.deg > GAME_CONFIG.player.maxWalkableSlopeDeg + 12) {
          const safeNode = this.resolveNearestClimbNode(c.position);
          c.teleportTo(safeNode);
        }

        const fx = c.update({
          dt,
          elapsed: ctx.elapsed,
          timeOfDay: 'night',
          difficulty: ctx.difficulty,
          playerPos: ctx.playerPos,
          playerEyePos: ctx.playerEyePos,
          playerIndoor: false,
          playerInSafeZone: false,
          playerInDarkness: !ctx.playerTorchOn,
          playerTorchOn: ctx.playerTorchOn,
          playerHiding: ctx.playerHiding,
          sightBlockers: this.activeGateColliders,
          hidingSpots: this.hidingSpots,
          activeAttractors,
          storyAssist: ctx.storyAssist,
          newGamePlus: ctx.newGamePlus,
          farAiThrottleRadiusM: GAME_CONFIG.finale.climb.fullAiRadiusM,
          getFloorHeight: (x, _y, z) => getUrayamaHillHeight(x, z),
          onCatchPlayer: (cr) => this.callbacks.onCaughtByFinaleCreature?.(cr.id),
        });
        if (fx.screenBlur01 > this.singBlur01) {
          this.singBlur01 = fx.screenBlur01;
        }
      }
    }

    // 6. Summit Boss: The Mascot (3.4 m, 1.6 m/s or 1.2 m/s Story Assist, 6 s pulse, 20 s rock checks)
    if (this.bossActive && !this.bossDefeated && !this.bossKneeling) {
      if (this.wrongPhraseChaseTimer > 0) {
        this.wrongPhraseChaseTimer = Math.max(0, this.wrongPhraseChaseTimer - dt);
        if (this.wrongPhraseChaseTimer <= 0) {
          this.bossKneeling = true;
          this.bossDefeated = true;
          this.altarOpen = true;
          this.callbacks.onToast?.(NAMES.toasts.finaleSecondChance);
          this.callbacks.onWrongPhraseChaseSurvived?.();
          return this.getHudSnapshot(ctx.playerPos.y);
        }
      }

      // 6-second sense pulse locates player
      this.bossPulseTimer -= dt;
      if (this.bossPulseTimer <= 0) {
        this.bossPulseTimer = GAME_CONFIG.finale.boss.sensePulseIntervalSec;
        this.bossPulseWave = 0;
        this.bossPulseRing.visible = true;
        this.bossPulseRing.position.set(this.bossPos.x, this.bossPos.y + 0.14, this.bossPos.z);
        audioEngine.playSfx('mascot_pulse', this.bossPos, 0.95, 0);
        if (!ctx.playerHiding.active || this.wrongPhraseChaseTimer > 0) {
          this.bossTargetPos.copy(ctx.playerPos);
          this.bossCheckingRockIdx = -1;
        }
      }

      // Animate expanding pulse ring
      if (this.bossPulseWave < 1.0) {
        this.bossPulseWave = Math.min(1.0, this.bossPulseWave + dt * 0.85);
        const s = 1 + this.bossPulseWave * 10.5;
        this.bossPulseRing.scale.set(s, s, 1);
        this.bossPulseMat.opacity = (1 - this.bossPulseWave) * 0.55;
        if (this.bossPulseWave >= 1.0) this.bossPulseRing.visible = false;
      }

      // Check summit hiding rocks every 20 seconds
      this.bossRockCheckTimer -= dt;
      if (this.bossRockCheckTimer <= 0 && this.summitRocks.length > 0) {
        this.bossRockCheckTimer = GAME_CONFIG.finale.boss.rockCheckIntervalSec;
        this.bossCheckingRockIdx = (this.bossCheckingRockIdx + 1) % this.summitRocks.length;
        this.bossTargetPos.copy(this.summitRocks[this.bossCheckingRockIdx].pos);
      }

      // Direct line sight if player is not hiding
      if (!ctx.playerHiding.active) {
        this.bossTargetPos.copy(ctx.playerPos);
      }

      const ngMult = ctx.newGamePlus ? GAME_CONFIG.finale.newGamePlus.creatureSpeedMult : 1.0;
      const walkSpd =
        (ctx.storyAssist
          ? GAME_CONFIG.finale.boss.storyAssistWalkSpeed
          : GAME_CONFIG.finale.boss.walkSpeed) * ngMult;

      const dx = this.bossTargetPos.x - this.bossPos.x;
      const dz = this.bossTargetPos.z - this.bossPos.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 0.35) {
        const step = Math.min(dist, walkSpd * dt);
        this.bossPos.x += (dx / dist) * step;
        this.bossPos.z += (dz / dist) * step;
        // Keep boss inside summit plateau
        const ox = this.bossPos.x - this.summitCenter.x;
        const oz = this.bossPos.z - this.summitCenter.z;
        const or = Math.hypot(ox, oz);
        if (or > GAME_CONFIG.finale.boss.arenaRadiusM) {
          this.bossPos.x = this.summitCenter.x + (ox / or) * GAME_CONFIG.finale.boss.arenaRadiusM;
          this.bossPos.z = this.summitCenter.z + (oz / or) * GAME_CONFIG.finale.boss.arenaRadiusM;
        }
        this.bossPos.y = getUrayamaHillHeight(this.bossPos.x, this.bossPos.z);
        this.bossYaw = Math.atan2(dx, dz);
      }

      // Check grab / rock inspection catch
      const distToPlayer = Math.hypot(
        ctx.playerPos.x - this.bossPos.x,
        ctx.playerPos.z - this.bossPos.z
      );
      if (distToPlayer <= GAME_CONFIG.finale.boss.grabRangeM) {
        if (!ctx.playerHiding.active) {
          this.callbacks.onCaughtByFinaleCreature?.('summit_mascot');
        } else if (
          this.bossCheckingRockIdx >= 0 &&
          ctx.playerHiding.spotId === this.summitRocks[this.bossCheckingRockIdx]?.spotId &&
          !ctx.playerHiding.holdingBreath
        ) {
          this.callbacks.onCaughtByFinaleCreature?.('summit_mascot');
        }
      }
    }

    return this.getHudSnapshot(ctx.playerPos.y, ctx.playerPos);
  }

  public getHudSnapshot(playerY = 18, playerPos?: Vec3Like): FinaleHudSnapshot {
    const next = this.summitLanterns[this.litOrderProgress];
    let nearestDist = 999;
    let staminaDrainMult = 1.0;
    let threat: 'calm' | 'tension' | 'chase' = this.bossActive || this.wrongPhraseChaseTimer > 0 ? 'tension' : 'calm';

    for (const c of this.climbCreatures) {
      if (!c.isActive()) continue;
      if (playerPos) {
        const d = Math.hypot(c.position.x - playerPos.x, c.position.z - playerPos.z);
        if (d < nearestDist) nearestDist = d;
      }
      const eff = c.getFrameEffect();
      if (eff.staminaDrainMult > staminaDrainMult) staminaDrainMult = eff.staminaDrainMult;
      const st = c.getState();
      if (st === 'Chasing') {
        threat = 'chase';
      } else if ((st === 'Investigating' || st === 'Searching') && threat !== 'chase') {
        threat = 'tension';
      }
    }

    if (this.bossActive && !this.bossDefeated && !this.bossKneeling) {
      if (playerPos) {
        const bd = Math.hypot(this.bossPos.x - playerPos.x, this.bossPos.z - playerPos.z);
        if (bd < nearestDist) nearestDist = bd;
        if (bd < 9.5 || this.wrongPhraseChaseTimer > 0) {
          threat = 'chase';
        }
      } else if (this.wrongPhraseChaseTimer > 0) {
        threat = 'chase';
      }
    }

    return {
      active: this.finaleActive,
      checkpointIndex: this.checkpointIndex,
      totalCheckpoints: GAME_CONFIG.finale.climb.checkpointUs.length,
      altitudeProgress01: this.getAltitudeProgress01(playerY),
      bossActive: this.bossActive,
      bossDefeated: this.bossDefeated,
      litLanternCount: this.litOrderProgress,
      totalLanterns: GAME_CONFIG.finale.boss.totalLanterns,
      nextHintHouseLabel: next ? `${next.symbol} · ${next.houseLabel}` : 'Altar Open',
      hasCassetteRecorder: this.hasCassetteRecorder,
      wrongPhraseChaseSec: this.wrongPhraseChaseTimer,
      searchlightWarning: this.searchlightWarningTimer > 0,
      singBlur01: this.singBlur01,
      nearestCreatureDist: nearestDist,
      staminaDrainMult,
      threat,
    };
  }

  public getDebugCounts(): {
    checkpoints: number;
    trailGates: number;
    trailLanterns: number;
    searchlights: number;
    activeSearchlights: number;
    hillHidingSpots: number;
    summitHidingRocks: number;
    summitLanterns: number;
    climbCreatures: number;
  } {
    return {
      checkpoints: this.checkpoints.length,
      trailGates: this.trailGates.length,
      trailLanterns: this.trailLanterns.length,
      searchlights: this.searchlights.length,
      activeSearchlights: this.searchlights.filter((s) => s.active).length,
      hillHidingSpots: this.hidingSpots.filter((h) => h.id.startsWith('finale_hide_')).length,
      summitHidingRocks: this.summitRocks.length,
      summitLanterns: this.summitLanterns.length,
      climbCreatures: this.climbCreatures.length,
    };
  }

  public dispose(): void {
    this.bossVisual.dispose();
    this.climbCreatures.forEach((c) => c.dispose());
    this.disposableGeos.forEach((g) => g.dispose());
    this.disposableMats.forEach((m) => m.dispose());
    this.disposableTexs.forEach((t) => t.dispose());
  }
}
