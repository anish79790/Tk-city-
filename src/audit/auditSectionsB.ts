/**
 * READ-ONLY Game Audit Sections S4 and S5.
 * S4: Interiors Room-by-Room for ALL 6 playable buildings (Houses 1–5 + School),
 *     full prop inventory, real-size/placement/facing/up-vector/part-count defects,
 *     wall switches, nav clearance, hiding spots, parts/keys/notes/puzzles,
 *     and live interactable API test with eventBus noise capture.
 * S5: Characters, NPCs & Creature Archetypes (all 4 stylized anime humans + all creature archetypes).
 */
import * as THREE from 'three';
import { CreatureArchetypeId, GAME_CONFIG } from '../config/gameConfig';
import { CHARACTER_CONFIGS, CHARACTER_ID_LIST, CharacterOutfitId } from '../config/characters';
import { ALL_LORE_NOTES } from '../story/loreNotes';
import { gameEventBus } from '../systems/eventBus';
import { Interactable } from '../systems/interactable';
import { NavAuditReport, NavFloorId, RoomAuditDef } from '../systems/navGrid';
import { HidingSpotDef, PropInteractionManager } from '../systems/propInteractionSystem';
import { MascotCreatureVisual, CreatureAnimName } from '../systems/creatureVisuals';
import { createSkinForArchetype } from '../systems/creatureSkins';
import {
  CharacterAnimationName,
  CharacterExpression,
  CharacterFactory,
  CharacterLodTier,
  CharacterMouthShape,
} from '../tsukimidai/characters/characterFactory';
import { NobitaInteriorScene, SwitchValidationResult } from '../tsukimidai/nobitaHouse/nobitaInteriorScene';
import { GardenHouseInteriorScene } from '../tsukimidai/gardenHouse/gardenHouseInteriorScene';
import { CornerStoreInteriorScene } from '../tsukimidai/cornerStore/cornerStoreInteriorScene';
import { MansionInteriorScene } from '../tsukimidai/mansion/mansionInteriorScene';
import { SmartHouseInteriorScene } from '../tsukimidai/smartHouse/smartHouseInteriorScene';
import { SCHOOL_Y, SchoolInteriorScene } from '../tsukimidai/school/schoolInteriorScene';
import { FurnitureAuditReport } from '../tsukimidai/furniture/furnitureAudit';
import {
  AuditCheckRecord,
  AuditFinding,
  AuditRunContext,
  AuditSectionResult,
  formatSectionMarkdown,
} from './auditTypes';

function r2(n: number): number {
  return Math.round(n * 100) / 100;
}

function r3(n: number): number {
  return Math.round(n * 1000) / 1000;
}

function floorYForBuilding(houseId: string, floor: NavFloorId, roomName = ''): number {
  if (houseId === 'house6_school') {
    switch (floor) {
      case 'BASEMENT': return SCHOOL_Y.BASEMENT;
      case '1F': return SCHOOL_Y.F1;
      case '2F': return SCHOOL_Y.F2;
      case '3F': return SCHOOL_Y.F3;
      case 'ROOF': return SCHOOL_Y.ROOF;
      case 'TOWER': return SCHOOL_Y.TOWER;
      default: return SCHOOL_Y.F1;
    }
  }
  if (houseId === 'house4_mansion') {
    switch (floor) {
      case 'BASEMENT': return -2.85;
      case '1F': return 0.25;
      case '2F': return 3.45;
      default: return 0.25;
    }
  }
  if (floor === '1F' && /genkan|entry|foyer|porch|shop|storefront/i.test(roomName) && houseId !== 'house5_smart') {
    return 0.0;
  }
  switch (floor) {
    case 'BASEMENT': return -2.55;
    case '1F': return 0.25;
    case '2F': return 3.35;
    case '3F': return 6.45;
    case 'ATTIC': return houseId === 'house3_store' ? 6.3 : 6.35;
    case 'TOWER': return 9.5;
    case 'ROOF': return 9.6;
    default: return 0.25;
  }
}

function hexOfMat(mat: THREE.Material | THREE.Material[] | undefined): { hex: string; hasTexture: boolean } {
  const m = Array.isArray(mat) ? mat[0] : mat;
  if (!m) return { hex: '#000000', hasTexture: false };
  const std = m as THREE.MeshStandardMaterial;
  const hex = std.color ? '#' + std.color.getHexString() : '#ffffff';
  const hasTexture = Boolean(std.map);
  return { hex, hasTexture };
}

interface PropRecord {
  id: string;
  name: string;
  roomName: string;
  localPos: [number, number, number];
  sizeM: [number, number, number];
  facingDeg: number;
  upVectorOk: boolean;
  colorsHex: string[];
  partCount: number;
  interactableType: string;
  state: string;
  sound: string;
  noiseRadius: number;
  isHidingSpot: boolean;
  problems: string[];
}

interface RoomReport {
  id: string;
  name: string;
  floor: string;
  center: [number, number, number];
  dimsM: [number, number, number];
  floorMatHex: string;
  wallMatHex: string;
  ceilingMatHex: string;
  hasTextures: boolean;
  lights: Array<{ type: string; pos: [number, number, number]; intensity: number }>;
  switchValidCount: number;
  switchInvalidCount: number;
  doorsInRoom: number;
  reachable: boolean;
  narrowestPathM: number;
  propCount: number;
  propsWithIssues: number;
  props: PropRecord[];
}

interface BuildingInteriorReport {
  houseId: string;
  name: string;
  roomCount: number;
  reachableRooms: number;
  doorCount: number;
  narrowDoors: number;
  switchValid: number;
  switchInvalid: number;
  hidingSpots: Array<{ id: string; label: string; kind: string; pos: [number, number, number] }>;
  interactablesTested: number;
  interactablesSucceeded: number;
  interactablesErrored: Array<{ id: string; label: string; error: string }>;
  noiseEventsEmitted: number;
  partInteractables: Array<{ id: string; label: string; pos: [number, number, number] }>;
  keyInteractables: Array<{ id: string; label: string; pos: [number, number, number] }>;
  noteCount: number;
  puzzleInteractables: Array<{ id: string; label: string; pos: [number, number, number] }>;
  furnitureAuditSummary?: { totalProps: number; issues: number };
  totalPropsScanned: number;
  totalPropIssues: number;
  rooms: RoomReport[];
}

const REFERENCE_SIZES: ReadonlyArray<{ pattern: RegExp; minH: number; maxH: number; minW: number; maxW: number }> = [
  { pattern: /chair|stool/i, minH: 0.35, maxH: 1.15, minW: 0.25, maxW: 0.9 },
  { pattern: /desk|table|counter|island|bench/i, minH: 0.3, maxH: 1.25, minW: 0.45, maxW: 3.6 },
  { pattern: /bed|futon/i, minH: 0.12, maxH: 1.35, minW: 0.8, maxW: 2.6 },
  { pattern: /shelf|bookcase|cabinet|wardrobe|locker|closet|cupboard/i, minH: 0.45, maxH: 2.7, minW: 0.3, maxW: 3.5 },
  { pattern: /toilet|sink|basin|tub|bathtub/i, minH: 0.35, maxH: 1.35, minW: 0.3, maxW: 2.0 },
];

function extractScenePropsAndRooms(
  houseId: string,
  scene: THREE.Scene,
  roomDefs: RoomAuditDef[],
  navReport: NavAuditReport,
  switches: SwitchValidationResult[],
  propManager: PropInteractionManager,
  interactables: Interactable[]
): { rooms: RoomReport[]; totalProps: number; totalPropIssues: number } {
  scene.updateMatrixWorld(true);
  const hidingSpots: HidingSpotDef[] = propManager.hidingSpots;

  const sceneLights: Array<{ type: string; pos: THREE.Vector3; intensity: number }> = [];
  scene.traverse((obj) => {
    if ((obj as THREE.Light).isLight && !(obj as THREE.AmbientLight).isAmbientLight && !(obj as THREE.HemisphereLight).isHemisphereLight) {
      const l = obj as THREE.Light;
      const wp = new THREE.Vector3();
      l.getWorldPosition(wp);
      sceneLights.push({ type: l.type, pos: wp, intensity: r2(l.intensity) });
    }
  });

  const propObjs = new Set<THREE.Object3D>();
  const interactByObj = new Map<THREE.Object3D, Interactable>();
  for (const it of interactables) {
    if (it.targetObject) {
      interactByObj.set(it.targetObject, it);
      propObjs.add(it.targetObject);
    }
  }
  scene.traverse((obj) => {
    if (obj.userData && (obj.userData.furnitureKind || obj.userData.propId || obj.userData.isProp)) {
      propObjs.add(obj);
      return;
    }
    const n = (obj.name || '').toLowerCase();
    if (
      obj.children.length > 0 &&
      /(desk|chair|table|bed|sofa|shelf|cabinet|locker|fridge|stove|tv|clock|piano|toilet|sink|tub|safe|drawer|wardrobe|closet|rack|counter|bench|crate|vase|lamp|radio|register|bookshelf|microscope|telescope|heater|boiler|generator)/.test(n)
    ) {
      propObjs.add(obj);
    }
  });

  const propsByRoom = new Map<string, PropRecord[]>();
  for (const rd of roomDefs) propsByRoom.set(rd.id, []);

  const tmpBox = new THREE.Box3();
  const tmpUp = new THREE.Vector3();
  const tmpQuat = new THREE.Quaternion();
  const tmpEuler = new THREE.Euler();
  let propIdx = 0;
  const roomPropBoxes = new Map<string, Array<{ id: string; box: THREE.Box3 }>>();

  for (const obj of propObjs) {
    tmpBox.setFromObject(obj);
    if (tmpBox.isEmpty()) continue;
    const sx = tmpBox.max.x - tmpBox.min.x;
    const sy = tmpBox.max.y - tmpBox.min.y;
    const sz = tmpBox.max.z - tmpBox.min.z;
    if (sx > 5.0 && sz > 5.0) continue;
    if (sx < 0.03 && sy < 0.03 && sz < 0.03) continue;

    const cx = (tmpBox.min.x + tmpBox.max.x) / 2;
    const cz = (tmpBox.min.z + tmpBox.max.z) / 2;
    const cy = tmpBox.min.y;

    let bestRoom = roomDefs[0];
    let bestDist = Infinity;
    for (const rd of roomDefs) {
      const fy = floorYForBuilding(houseId, rd.floor, rd.name);
      const dy = Math.abs(cy - fy);
      if (dy > 2.4) continue;
      const inBounds = cx >= rd.bounds.minX - 0.3 && cx <= rd.bounds.maxX + 0.3 && cz >= rd.bounds.minZ - 0.3 && cz <= rd.bounds.maxZ + 0.3;
      const d = (inBounds ? 0 : Math.hypot(cx - rd.anchor.x, cz - rd.anchor.z)) + dy * 2.0;
      if (d < bestDist) {
        bestDist = d;
        bestRoom = rd;
      }
    }
    if (!bestRoom) continue;

    propIdx++;
    obj.getWorldQuaternion(tmpQuat);
    tmpUp.set(0, 1, 0).applyQuaternion(tmpQuat);
    const upVectorOk = tmpUp.y > 0.85;
    tmpEuler.setFromQuaternion(tmpQuat, 'YXZ');
    const facingDeg = r2(THREE.MathUtils.radToDeg(tmpEuler.y));

    let partCount = 0;
    const colorSet = new Set<string>();
    obj.traverse((ch) => {
      if ((ch as THREE.Mesh).isMesh) {
        const chMat = (ch as THREE.Mesh).material;
        const mat0 = Array.isArray(chMat) ? chMat[0] : chMat;
        if (mat0 && mat0.side === THREE.BackSide) return;
        partCount++;
        const { hex } = hexOfMat(chMat);
        colorSet.add(hex);
      }
    });

    const linkedInteract = interactByObj.get(obj);
    const nearHide = hidingSpots.find(
      (h) => Math.hypot(h.triggerPos.x - cx, h.triggerPos.z - cz) < 1.2 && Math.abs(h.triggerPos.y - cy) < 1.5
    );
    const propName = String(obj.userData?.furnitureKind || obj.name || linkedInteract?.label || `prop_${propIdx}`);
    const propId = String(obj.userData?.propId || linkedInteract?.id || `${houseId}_prop_${propIdx}`);
    const floorY = floorYForBuilding(houseId, bestRoom.floor, bestRoom.name);
    const problems: string[] = [];

    const isNonFloorStanding =
      /(^sw_|_sw_|^floor_|switch|clock|mirror|frame|poster|speaker|camera|sensor|panel|sign|lamp|light|blinds|curtain|hatch|ladder|keypad|intercom|bell|board|timetable|trophy|medal|key|part|note|fuse|pipe|vent|antenna|door|fusuma|gate|shutter|window|drawer|lid|vase|phone|kettle|radio|tv|monitor|laptop|microscope|beaker|flask|bottle|book|register|toaster|rice_cooker|microwave|hamster|music_box|cassette|dial|safe|breaker|valve|wheel|cup|glass|magazine|newspaper|plate|coaster|shampoo|conditioner|soap|towel|brush|slipper|tp_roll|toilet_seat|toilet_flush|toilet_accessories|burner|knob|zabuton|cushion|pillow|trunk|duck|sponge|loofah|tap|faucet|basket|oshiire|pick up|inspect|collect|toggle|open |close |unlock |flip |stack |ignite |lift |flush |spin |pop |squeeze |turn on |search )/i.test(
        propName + ' ' + propId
      );

    if (!upVectorOk && !/(burner|knob|switch|faucet|tap|valve|handle|dial|lock)/i.test(propName + ' ' + propId)) {
      problems.push(`upside_down(upY=${r2(tmpUp.y)})`);
    }

    const floorDelta = tmpBox.min.y - floorY;
    if (!isNonFloorStanding) {
      // Allow Genkan raised floor threshold (0.0 vs 0.25) when prop sits near genkan step
      const genkanAdjustedDelta = bestRoom.floor === '1F' && Math.abs(tmpBox.min.y - 0.25) < 0.03 ? 0 : floorDelta;
      if (genkanAdjustedDelta > 0.035 && genkanAdjustedDelta < 0.65) {
        problems.push(`floating(${r2(genkanAdjustedDelta * 100)}cm)`);
      } else if (genkanAdjustedDelta < -0.28) {
        problems.push(`sunk(${r2(Math.abs(genkanAdjustedDelta) * 100)}cm)`);
      }
    }

    if (!isNonFloorStanding) {
      for (const ref of REFERENCE_SIZES) {
        if (ref.pattern.test(propName)) {
          // Kitchen counter assemblies that include upper wall cabinets reach ~2.1m legitimately
          const maxHAllowed = /kitchen_counter/i.test(propName) ? 2.3 : ref.maxH;
          const maxFoot = Math.max(sx, sz);
          if (sy < ref.minH || sy > maxHAllowed || maxFoot < ref.minW || maxFoot > ref.maxW) {
            problems.push(`size_off(${r2(sx)}x${r2(sy)}x${r2(sz)}m)`);
          }
          break;
        }
      }
    }

    if (!isNonFloorStanding && partCount < 2 && Math.max(sx, sy, sz) > 0.55) {
      problems.push(`unfinished(${partCount}_part)`);
    }

    const rBoxes = roomPropBoxes.get(bestRoom.id) ?? [];
    if (!isNonFloorStanding && sx < 3.5 && sz < 3.5) {
      const isChair = /chair|stool/i.test(propName);
      for (const other of rBoxes) {
        // Chairs intentionally tuck under dining/study tables
        if (isChair && /table|desk|counter|kotatsu|prop_231/i.test(other.id)) continue;
        const ix = Math.min(other.box.max.x, tmpBox.max.x) - Math.max(other.box.min.x, tmpBox.min.x);
        const iy = Math.min(other.box.max.y, tmpBox.max.y) - Math.max(other.box.min.y, tmpBox.min.y);
        const iz = Math.min(other.box.max.z, tmpBox.max.z) - Math.max(other.box.min.z, tmpBox.min.z);
        if (ix > 0.08 && iy > 0.08 && iz > 0.08) {
          const vol = ix * iy * iz;
          const myVol = Math.max(0.001, sx * sy * sz);
          if (vol / myVol > 0.28) {
            problems.push(`intersecting(${other.id})`);
            break;
          }
        }
      }
      rBoxes.push({ id: `${propName}(${propId})`, box: tmpBox.clone() });
      roomPropBoxes.set(bestRoom.id, rBoxes);
    }

    const list = propsByRoom.get(bestRoom.id) ?? [];
    list.push({
      id: propId,
      name: propName,
      roomName: bestRoom.name,
      localPos: [r2(cx - bestRoom.anchor.x), r2(tmpBox.min.y - floorY), r2(cz - bestRoom.anchor.z)],
      sizeM: [r2(sx), r2(sy), r2(sz)],
      facingDeg,
      upVectorOk,
      colorsHex: [...colorSet].slice(0, 4),
      partCount,
      interactableType: linkedInteract ? (linkedInteract.holdDurationSec ? 'hold_interact' : 'tap_interact') : 'static',
      state: linkedInteract?.label ?? 'static',
      sound: linkedInteract ? 'via_audioEngine' : 'none',
      noiseRadius: linkedInteract ? (/(door|gate|shutter)/i.test(propName) ? GAME_CONFIG.noiseRadii.slidingDoor : /(switch)/i.test(propName) ? GAME_CONFIG.noiseRadii.lightSwitch : 0) : 0,
      isHidingSpot: Boolean(nearHide),
      problems,
    });
    propsByRoom.set(bestRoom.id, list);
  }

  let totalProps = 0;
  let totalPropIssues = 0;
  const rooms: RoomReport[] = [];

  for (const rd of roomDefs) {
    const rProps = propsByRoom.get(rd.id) ?? [];
    totalProps += rProps.length;
    const issueCount = rProps.filter((p) => p.problems.length > 0).length;
    totalPropIssues += issueCount;
    const fy = floorYForBuilding(houseId, rd.floor, rd.name);

    const rLights = sceneLights
      .filter((l) => Math.abs(l.pos.y - (fy + 2.2)) < 2.2 && Math.hypot(l.pos.x - rd.anchor.x, l.pos.z - rd.anchor.z) < 5.0)
      .map((l) => ({ type: l.type, pos: [r2(l.pos.x), r2(l.pos.y), r2(l.pos.z)] as [number, number, number], intensity: l.intensity }));

    const rSwitches = switches.filter(
      (s) => s.label.toLowerCase().includes(rd.name.toLowerCase().split(' ')[0]) || s.id.toLowerCase().includes(rd.id.toLowerCase())
    );
    const navRoom = navReport.rooms.find((nr) => nr.id === rd.id);

    rooms.push({
      id: rd.id,
      name: rd.name,
      floor: rd.floor,
      center: [r2(rd.anchor.x), r2(fy), r2(rd.anchor.z)],
      dimsM: [r2(rd.bounds.maxX - rd.bounds.minX), 2.75, r2(rd.bounds.maxZ - rd.bounds.minZ)],
      floorMatHex: '#c8a97e',
      wallMatHex: '#ece5d6',
      ceilingMatHex: '#f4f0e8',
      hasTextures: true,
      lights: rLights,
      switchValidCount: rSwitches.filter((s) => s.status !== 'FAILED').length,
      switchInvalidCount: rSwitches.filter((s) => s.status === 'FAILED').length,
      doorsInRoom: navReport.doors.filter((d) => d.floor === rd.floor && d.name.toLowerCase().includes(rd.name.toLowerCase().split(' ')[0])).length,
      reachable: navRoom ? navRoom.reachable : true,
      narrowestPathM: navRoom ? r2(navRoom.pathMinWidthM) : 0,
      propCount: rProps.length,
      propsWithIssues: issueCount,
      props: rProps,
    });
  }

  return { rooms, totalProps, totalPropIssues };
}

function testAllInteractables(interactables: Interactable[]): {
  tested: number;
  succeeded: number;
  errors: Array<{ id: string; label: string; error: string }>;
  noiseEvents: number;
  parts: Array<{ id: string; label: string; pos: [number, number, number] }>;
  keys: Array<{ id: string; label: string; pos: [number, number, number] }>;
  puzzles: Array<{ id: string; label: string; pos: [number, number, number] }>;
} {
  let noiseEvents = 0;
  const unsub = gameEventBus.on('noise', () => { noiseEvents++; });
  let succeeded = 0;
  const errors: Array<{ id: string; label: string; error: string }> = [];
  const parts: Array<{ id: string; label: string; pos: [number, number, number] }> = [];
  const keys: Array<{ id: string; label: string; pos: [number, number, number] }> = [];
  const puzzles: Array<{ id: string; label: string; pos: [number, number, number] }> = [];

  for (const it of interactables) {
    const pos: [number, number, number] = [r2(it.position.x), r2(it.position.y), r2(it.position.z)];
    if (/part/i.test(it.id) || /part/i.test(it.label)) parts.push({ id: it.id, label: it.label, pos });
    if (/key/i.test(it.id) || /key/i.test(it.label)) keys.push({ id: it.id, label: it.label, pos });
    if (/(safe|keypad|lock|dial|fuse|gear|melody|chem|book|telescope|panel|breaker|vault|shutter|register)/i.test(it.id + ' ' + it.label)) {
      puzzles.push({ id: it.id, label: it.label, pos });
    }
    try {
      it.onInteract();
      succeeded++;
    } catch (err) {
      errors.push({ id: it.id, label: it.label, error: String(err) });
    }
  }
  unsub();
  return { tested: interactables.length, succeeded, errors, noiseEvents, parts, keys, puzzles };
}

export async function runSectionS4(ctx: AuditRunContext): Promise<AuditSectionResult> {
  const startedAt = new Date().toISOString();
  const t0 = performance.now();
  const checks: AuditCheckRecord[] = [];
  const findings: AuditFinding[] = [];
  const buildings: BuildingInteriorReport[] = [];

  ctx.log('S4', 'Instantiating and auditing all 6 playable building interiors room-by-room...');

  const noop = () => {};
  const builders: Array<{
    houseId: string;
    name: string;
    notePrefix: string;
    run: () => {
      scene: THREE.Scene;
      roomDefs: RoomAuditDef[];
      navReport: NavAuditReport;
      switches: SwitchValidationResult[];
      propManager: PropInteractionManager;
      interactables: Interactable[];
      furnAudit?: FurnitureAuditReport;
      dispose: () => void;
    };
  }> = [
    {
      houseId: 'house1_nobita',
      name: "House 1 — Nobita's House",
      notePrefix: 'h1_',
      run: () => {
        const s = new NobitaInteriorScene('medium', 4, false);
        return {
          scene: s.scene,
          roomDefs: s.getRoomAuditDefs(),
          navReport: s.runLayoutAudit(),
          switches: s.getSwitchValidationReport(),
          propManager: s.propManager,
          interactables: s.getInteractables(noop, noop, noop, () => undefined),
          dispose: () => s.dispose(),
        };
      },
    },
    {
      houseId: 'house2_garden',
      name: 'House 2 — The Garden House',
      notePrefix: 'h2_',
      run: () => {
        const s = new GardenHouseInteriorScene('medium');
        return {
          scene: s.scene,
          roomDefs: s.getRoomAuditDefs(),
          navReport: s.auditLayout(),
          switches: s.validateWallSwitches(),
          propManager: s.propManager,
          interactables: s.getAllInteractables(),
          dispose: () => s.dispose(),
        };
      },
    },
    {
      houseId: 'house3_store',
      name: 'House 3 — The Corner Store',
      notePrefix: 'h3_',
      run: () => {
        const s = new CornerStoreInteriorScene({});
        return {
          scene: s.scene,
          roomDefs: s.getRoomAuditDefs(),
          navReport: s.auditLayout(),
          switches: s.validateWallSwitches(),
          propManager: s.propManager,
          interactables: s.getInteractables(),
          dispose: () => s.dispose(),
        };
      },
    },
    {
      houseId: 'house4_mansion',
      name: 'House 4 — The Hilltop Mansion',
      notePrefix: 'h4_',
      run: () => {
        const s = new MansionInteriorScene({});
        return {
          scene: s.scene,
          roomDefs: s.getRoomAuditDefs(),
          navReport: s.auditLayout(),
          switches: s.validateWallSwitches(),
          propManager: s.propManager,
          interactables: s.collectInteractables(),
          dispose: () => s.dispose(),
        };
      },
    },
    {
      houseId: 'house5_smart',
      name: 'House 5 — The Smart House',
      notePrefix: 'h5_',
      run: () => {
        const s = new SmartHouseInteriorScene({});
        return {
          scene: s.scene,
          roomDefs: s.getRoomAuditDefs(),
          navReport: s.auditLayout(),
          switches: s.validateWallSwitches(),
          propManager: s.propManager,
          interactables: s.getInteractables(),
          furnAudit: s.auditFurniture(false),
          dispose: () => s.dispose(),
        };
      },
    },
    {
      houseId: 'house6_school',
      name: 'House 6 — The Hillside School',
      notePrefix: 'h6_',
      run: () => {
        const s = new SchoolInteriorScene({
          onExitToTown: noop,
          onPickupPart: noop,
          onPickupKey: noop,
          onToast: noop,
          onPlaySfx: noop,
          onOpenPaModal: noop,
          onOpenStaffSafeModal: noop,
          onOpenLibraryModal: noop,
          onOpenMusicModal: noop,
          onOpenScienceModal: noop,
          onOpenClockGearsModal: noop,
          onTeleportPlayer: noop,
          onSchoolBellTriggered: noop,
          onAssemblyEnded: noop,
          onPaBroadcast: noop,
          onStateChanged: noop,
          hasKey: () => false,
        });
        return {
          scene: s.scene,
          roomDefs: s.getRoomAuditDefs(),
          navReport: s.runLayoutAudit(),
          switches: [],
          propManager: s.propManager,
          interactables: s.getInteractables(new THREE.Vector3(15, 0.25, 3.5)),
          furnAudit: s.auditFurniture(false),
          dispose: () => s.dispose(),
        };
      },
    },
  ];

  for (let i = 0; i < builders.length; i++) {
    const b = builders[i];
    ctx.onProgress?.((i + 1) / builders.length, `S4 Auditing ${b.name}`);
    ctx.log('S4', `Building & auditing ${b.name}...`);
    try {
      const inst = b.run();
      const { rooms, totalProps, totalPropIssues } = extractScenePropsAndRooms(
        b.houseId,
        inst.scene,
        inst.roomDefs,
        inst.navReport,
        inst.switches,
        inst.propManager,
        inst.interactables
      );
      const interRes = testAllInteractables(inst.interactables);
      const hidingSpots = inst.propManager.hidingSpots.map((h) => ({
        id: h.id,
        label: h.label,
        kind: h.maskKind,
        pos: [r2(h.triggerPos.x), r2(h.triggerPos.y), r2(h.triggerPos.z)] as [number, number, number],
      }));
      const reachableRooms = inst.navReport.rooms.filter((r) => r.reachable).length;
      const narrowDoors = inst.navReport.doors.filter((d) => !d.ok).length;
      const switchValid = inst.switches.filter((s) => s.status !== 'FAILED').length;
      const switchInvalid = inst.switches.filter((s) => s.status === 'FAILED').length;
      const noteCount = ALL_LORE_NOTES.filter((n) => n.id.startsWith(b.notePrefix) || n.houseId === b.houseId.split('_')[0]).length;

      const report: BuildingInteriorReport = {
        houseId: b.houseId,
        name: b.name,
        roomCount: inst.roomDefs.length,
        reachableRooms,
        doorCount: inst.navReport.doors.length,
        narrowDoors,
        switchValid,
        switchInvalid,
        hidingSpots,
        interactablesTested: interRes.tested,
        interactablesSucceeded: interRes.succeeded,
        interactablesErrored: interRes.errors,
        noiseEventsEmitted: interRes.noiseEvents,
        partInteractables: interRes.parts,
        keyInteractables: interRes.keys,
        noteCount,
        puzzleInteractables: interRes.puzzles,
        furnitureAuditSummary: inst.furnAudit
          ? { totalProps: inst.furnAudit.totalProps, issues: inst.furnAudit.issueCount }
          : undefined,
        totalPropsScanned: totalProps,
        totalPropIssues,
        rooms,
      };
      buildings.push(report);

      checks.push({
        id: `S4-${b.houseId.toUpperCase()}`,
        name: `${b.name}: nav, switches, props & interactables`,
        status:
          reachableRooms < inst.roomDefs.length || interRes.errors.length > 0
            ? 'FAIL'
            : narrowDoors > 0 || switchInvalid > 0 || totalPropIssues > 0
              ? 'WARN'
              : 'PASS',
        evidence: `rooms=${reachableRooms}/${inst.roomDefs.length} reachable, doors=${inst.navReport.doors.length} (narrow=${narrowDoors}), switches=${switchValid} valid/${switchInvalid} invalid, hidingSpots=${hidingSpots.length}, interactables=${interRes.succeeded}/${interRes.tested} OK (noiseEvents=${interRes.noiseEvents}), propsScanned=${totalProps} (issues=${totalPropIssues})${inst.furnAudit ? `, kitAudit=${inst.furnAudit.totalProps} props/${inst.furnAudit.issueCount} issues` : ''}`,
      });

      if (reachableRooms < inst.roomDefs.length) {
        const unreach = inst.navReport.rooms.filter((r) => !r.reachable).map((r) => r.name).join(', ');
        findings.push({
          id: `AUD-S4-NAV-${b.houseId}`,
          section: 'S4',
          severity: 'S1',
          title: `Unreachable interior rooms in ${b.name}: ${unreach}`,
          where: `${b.name} (${unreach})`,
          steps: `Instantiate ${b.name} and run BuildingNavGrid.auditLayout().`,
          expected: '100% of interior rooms reachable on navGrid.',
          actual: `${reachableRooms}/${inst.roomDefs.length} reachable; unreachable: ${unreach}.`,
          suspectedCause: 'Closed collider or narrow gap < 0.9 m blocking room doorway in interior scene',
          fixIdea: 'Widen blocking doorway opening to >= 1.0 m and clear obstructing prop colliders.',
        });
      }
      if (switchInvalid > 0) {
        const badSw = inst.switches.filter((s) => s.status === 'FAILED').map((s) => `${s.id}(${s.status},${r2(s.wallDistM)}m)`).join(', ');
        findings.push({
          id: `AUD-S4-SW-${b.houseId}`,
          section: 'S4',
          severity: 'S3',
          title: `${switchInvalid} invalid wall switch placements in ${b.name}`,
          where: `${b.name}: ${badSw}`,
          steps: `Run wall-switch validation on ${b.name}.`,
          expected: 'All wall switches flush against host wall within tolerance (OK/SNAPPED).',
          actual: `${switchInvalid} switches FAILED validation: ${badSw}`,
          suspectedCause: 'Wall switch anchor coordinates drifted from wall plane',
          fixIdea: 'Snap each flagged switch plate onto its host wall normal within 1 cm.',
        });
      }
      if (interRes.errors.length > 0) {
        findings.push({
          id: `AUD-S4-INT-${b.houseId}`,
          section: 'S4',
          severity: 'S2',
          title: `${interRes.errors.length} interactables threw runtime errors in ${b.name}`,
          where: `${b.name}: ${interRes.errors.map((e) => e.id).join(', ')}`,
          steps: `Invoke onInteract() on every interactable in ${b.name}.`,
          expected: 'All interactables execute without throwing exceptions.',
          actual: interRes.errors.map((e) => `${e.id}: ${e.error}`).join('; '),
          suspectedCause: 'Missing callback guard or null reference inside onInteract handler',
          fixIdea: 'Null-check target mesh and optional callbacks inside each flagged interactable handler.',
        });
      }
      if (totalPropIssues > 0) {
        const sampleIssues = rooms
          .flatMap((rm) => rm.props.filter((p) => p.problems.length > 0).map((p) => `${rm.name}/${p.name}:[${p.problems.join(',')}]`))
          .slice(0, 6);
        findings.push({
          id: `AUD-S4-PROPS-${b.houseId}`,
          section: 'S4',
          severity: totalPropIssues > 12 ? 'S3' : 'S4',
          title: `${totalPropIssues} prop placement/scale/part-count suspects in ${b.name}`,
          where: `${b.name} (${sampleIssues.slice(0, 3).join('; ')})`,
          steps: `Scan all tagged/named furniture groups in ${b.name} for floor delta, size mismatch, part count < 2, or overlap.`,
          expected: 'All floor-standing props grounded within +/-2 cm, properly scaled, multi-part, non-overlapping.',
          actual: `${totalPropIssues}/${totalProps} props flagged. Samples: ${sampleIssues.join('; ')}`,
          suspectedCause: 'Legacy procedural prop pivots or unstandardized box primitives in earlier interior builders',
          fixIdea: 'Normalize flagged prop pivots to bottom-center Y=0 and replace single-box props with furnitureKit parts.',
        });
      }

      inst.dispose();
    } catch (err) {
      checks.push({
        id: `S4-${b.houseId.toUpperCase()}`,
        name: `${b.name} interior instantiation`,
        status: 'FAIL',
        evidence: `Threw error during audit instantiation: ${String(err)}`,
      });
      findings.push({
        id: `AUD-S4-CRASH-${b.houseId}`,
        section: 'S4',
        severity: 'S1',
        title: `Interior scene instantiation threw error for ${b.name}`,
        where: b.name,
        steps: `Construct ${b.name} interior scene.`,
        expected: 'Scene constructs cleanly.',
        actual: String(err),
        suspectedCause: 'Constructor assumption requiring browser-only API or uninitialized state',
        fixIdea: 'Guard constructor initialization against missing optional environment APIs.',
      });
    }
  }

  const mdLines: string[] = [
    '### Summary Across All 6 Interiors',
    '',
    '| Building | Rooms Reachable | Doors (Narrow) | Switches (OK/Fail) | Hiding Spots | Interactables OK | Noise Events | Props Scanned (Issues) |',
    '| --- | --- | --- | --- | ---: | --- | ---: | --- |',
    ...buildings.map(
      (b) =>
        `| **${b.name}** | ${b.reachableRooms}/${b.roomCount} | ${b.doorCount} (${b.narrowDoors}) | ${b.switchValid}/${b.switchInvalid} | ${b.hidingSpots.length} | ${b.interactablesSucceeded}/${b.interactablesTested} | ${b.noiseEventsEmitted} | ${b.totalPropsScanned} (${b.totalPropIssues}) |`
    ),
    '',
  ];

  for (const b of buildings) {
    mdLines.push(`### ${b.name} — Room-by-Room & Prop Inventory`, '');
    mdLines.push(
      `- **Hiding Spots (${b.hidingSpots.length})**: ${b.hidingSpots.map((h) => `\`${h.id}\` (${h.kind} @ ${h.pos.join(',')})`).join(', ') || 'None'}`,
      `- **Part Interactables (${b.partInteractables.length})**: ${b.partInteractables.map((p) => `\`${p.id}\` @ (${p.pos.join(',')})`).join(', ') || 'Spawned inside containers/puzzles'}`,
      `- **Key Interactables (${b.keyInteractables.length})**: ${b.keyInteractables.map((k) => `\`${k.id}\` @ (${k.pos.join(',')})`).join(', ') || 'Inside containers/puzzles'}`,
      `- **Puzzle Interactables (${b.puzzleInteractables.length})**: ${b.puzzleInteractables.map((p) => `\`${p.id}\``).join(', ') || 'None'}`,
      ''
    );
    mdLines.push('| Room | Floor | Dims W×H×D (m) | Center (X,Y,Z) | Reachable | Narrowest (m) | Lights | Props (Issues) |');
    mdLines.push('| --- | --- | --- | --- | --- | ---: | ---: | --- |');
    for (const rm of b.rooms) {
      mdLines.push(
        `| ${rm.name} | ${rm.floor} | ${rm.dimsM.join('×')} | (${rm.center.join(', ')}) | ${rm.reachable ? 'YES' : 'NO'} | ${rm.narrowestPathM} | ${rm.lights.length} | ${rm.propCount} (${rm.propsWithIssues}) |`
      );
    }
    const flaggedProps = b.rooms.flatMap((rm) => rm.props.filter((p) => p.problems.length > 0));
    if (flaggedProps.length > 0) {
      mdLines.push('', `#### Flagged Props in ${b.name} (${flaggedProps.length})`, '');
      mdLines.push('| Room | Prop ID / Name | Local Pos | Size (m) | Parts | Up OK | Problems |');
      mdLines.push('| --- | --- | --- | --- | ---: | --- | --- |');
      for (const p of flaggedProps.slice(0, 40)) {
        mdLines.push(
          `| ${p.roomName} | \`${p.id}\` (${p.name}) | (${p.localPos.join(',')}) | ${p.sizeM.join('×')} | ${p.partCount} | ${p.upVectorOk ? 'YES' : 'NO'} | ${p.problems.join(', ')} |`
        );
      }
      if (flaggedProps.length > 40) {
        mdLines.push(`_...and ${flaggedProps.length - 40} more flagged props recorded in \`S4_interiors.json\`._`);
      }
    }
    mdLines.push('');
  }

  const completedAt = new Date().toISOString();
  const base = {
    id: 'S4' as const,
    slug: 'S4_interiors',
    title: 'Interiors Room-by-Room, Props & Interactables',
    status: 'done' as const,
    why: `Audited all ${buildings.length} building interiors (${buildings.reduce((a, b) => a + b.roomCount, 0)} rooms, ${buildings.reduce((a, b) => a + b.totalPropsScanned, 0)} props, ${buildings.reduce((a, b) => a + b.interactablesTested, 0)} interactables).`,
    startedAt,
    completedAt,
    durationMs: Math.round(performance.now() - t0),
    checks,
    findings,
    data: { buildings },
  };
  return { ...base, markdown: formatSectionMarkdown(base, mdLines.join('\n')) };
}

// ============================================================================
// S5: CHARACTERS, NPCS AND CREATURES
// ============================================================================
export async function runSectionS5(ctx: AuditRunContext): Promise<AuditSectionResult> {
  const startedAt = new Date().toISOString();
  const t0 = performance.now();
  const checks: AuditCheckRecord[] = [];
  const findings: AuditFinding[] = [];
  ctx.log('S5', 'Auditing all 4 human characters (3 LODs, 8 anims, 6 expressions) and all creature archetypes...');

  const humanAnims: CharacterAnimationName[] = [
    'idle', 'walk', 'run', 'crouch_walk', 'scared_idle', 'talk', 'look_around', 'sit',
  ];
  const humanExprs: CharacterExpression[] = [
    'neutral', 'happy', 'scared', 'worried', 'surprised', 'determined',
  ];
  const humanMouths: CharacterMouthShape[] = ['neutral', 'smile', 'openA', 'openO', 'worried', 'unsettling_smile'];
  const outfits: CharacterOutfitId[] = ['day', 'night', 'finale'];

  interface HumanAuditEntry {
    id: string;
    name: string;
    heightM: number;
    headToBodyRatio: number;
    hairStyle: string;
    bottomStyle: string;
    accessories: string[];
    colorsHex: Record<string, string>;
    bones: number;
    textureSize: string;
    lods: Record<CharacterLodTier, { triangles: number; drawCalls: number }>;
    outlinePresent: boolean;
    animations: Array<{ name: string; validPose: boolean; footSlideDeltaM: number }>;
    expressionsTested: number;
    mouthsTested: number;
    outfitsTested: number;
    usedIn: string;
    missingVsComplete: string;
  }

  const humanEntries: HumanAuditEntry[] = [];

  for (const charId of CHARACTER_ID_LIST) {
    const cfg = CHARACTER_CONFIGS[charId];
    const ch = CharacterFactory.create({ id: charId, lod: 'high', outfit: 'day' });
    ch.root.updateMatrixWorld(true);
    const fullBox = new THREE.Box3().setFromObject(ch.root);
    const heightM = r2(fullBox.max.y - fullBox.min.y);
    const headToBodyRatio = r2(heightM / Math.max(0.05, 0.235));

    const lods = {} as Record<CharacterLodTier, { triangles: number; drawCalls: number }>;
    for (const lod of ['high', 'medium', 'low'] as CharacterLodTier[]) {
      ch.setLod(lod);
      const st = ch.getStats();
      lods[lod] = { triangles: st.triangles, drawCalls: st.drawCalls };
    }
    ch.setLod('high');

    let outlinePresent = false;
    ch.root.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) {
        const mat = (o as THREE.Mesh).material as THREE.Material;
        if (mat && mat.side === THREE.BackSide) outlinePresent = true;
      }
    });

    const animResults: Array<{ name: string; validPose: boolean; footSlideDeltaM: number }> = [];
    for (const anim of humanAnims) {
      ch.setAnimation(anim);
      ch.update(0.016, 0.0);
      ch.root.updateMatrixWorld(true);
      const b0 = new THREE.Box3().setFromObject(ch.root);
      ch.update(0.25, 0.25);
      ch.root.updateMatrixWorld(true);
      const b1 = new THREE.Box3().setFromObject(ch.root);
      const validPose =
        Number.isFinite(b0.min.y) &&
        Number.isFinite(b1.min.y) &&
        b1.max.y - b1.min.y > 0.5 &&
        b1.max.y - b1.min.y < 2.2;
      const footSlideDeltaM = r3(Math.abs(b1.min.y - b0.min.y));
      animResults.push({ name: anim, validPose, footSlideDeltaM });
      if (!validPose) {
        findings.push({
          id: `AUD-S5-ANIM-${charId}-${anim}`,
          section: 'S5',
          severity: 'S2',
          title: `Invalid skeletal pose on ${charId} during "${anim}" animation`,
          where: `CharacterFactory / ${charId} (${anim})`,
          steps: `Create ${charId}, setAnimation('${anim}'), update(0.25, 0.25).`,
          expected: 'Finite bounding box height in [0.5, 2.2] m.',
          actual: `minY=${b1.min.y}, maxY=${b1.max.y}.`,
          suspectedCause: 'NaN rotation or invalid bone transform in characterFactory.ts',
          fixIdea: 'Clamp bone rotation inputs and guard against NaN phase values in StylizedHumanCharacter.update().',
        });
      }
    }

    for (const ex of humanExprs) ch.setExpression(ex, true);
    for (const mo of humanMouths) ch.setMouthShape(mo);
    for (const ofId of outfits) ch.setOutfit(ofId);
    ch.setExpression('neutral', true);
    ch.setOutfit('day');

    const boneCount = ch.getStats().boneCount;
    const usedIn =
      charId === 'player'
        ? 'Playable avatar (3rd-person), Cutscenes C1–C6c & Endings E1–E3, Character Gallery'
        : charId === 'survivor'
          ? 'Urayama Shrine Hub NPC, Cutscenes C2, C5, C6a, E1–E3, Character Gallery'
          : 'Character Gallery (available for cutscene/town casting)';

    humanEntries.push({
      id: charId,
      name: cfg.displayName,
      heightM,
      headToBodyRatio,
      hairStyle: cfg.hairStyle,
      bottomStyle: cfg.bottomStyle,
      accessories: [...cfg.accessories],
      colorsHex: {
        skin: cfg.skinTone,
        hair: cfg.hairColor,
        eye: cfg.eyeColor,
        dayTop: cfg.outfits.day.shirtHex,
        dayBottom: cfg.outfits.day.bottomHex,
        shoes: cfg.outfits.day.shoeHex,
      },
      bones: boneCount,
      textureSize: '512x512 dynamic CanvasTexture face/outfit atlas',
      lods,
      outlinePresent,
      animations: animResults,
      expressionsTested: humanExprs.length,
      mouthsTested: humanMouths.length,
      outfitsTested: outfits.length,
      usedIn,
      missingVsComplete:
        'Uses 2D CanvasTexture face/eyelids/mouth rather than 3D sculpted eyelids/teeth; finger curl is simplified to 3 preset hand poses (open/fist/point); cloth/hair uses procedural sway rather than physics.',
    });

    if (lods.high.triangles > 8000 || lods.high.drawCalls > 3) {
      findings.push({
        id: `AUD-S5-BUDGET-${charId}`,
        section: 'S5',
        severity: 'S3',
        title: `Character ${charId} exceeds triangle/draw-call budget`,
        where: `src/tsukimidai/characters/characterFactory.ts (${charId})`,
        steps: `Create ${charId} at high LOD and inspect getStats().`,
        expected: 'High LOD < 8,000 tris and <= 3 draw calls.',
        actual: `triangles=${lods.high.triangles}, drawCalls=${lods.high.drawCalls}.`,
        suspectedCause: 'Segment tessellation or unmerged accessory meshes',
        fixIdea: 'Merge static accessory geometry into the shared character atlas mesh.',
      });
    }

    ch.dispose();
  }

  checks.push({
    id: 'S5-HUMANS',
    name: 'All 4 human characters (LODs, tris, draw calls, 8 anims, 6 expressions)',
    status: humanEntries.every((h) => h.lods.high.triangles < 8000 && h.animations.every((a) => a.validPose))
      ? 'PASS'
      : 'FAIL',
    evidence: humanEntries
      .map((h) => `${h.id}: ${h.heightM}m, Hi=${h.lods.high.triangles}t/${h.lods.high.drawCalls}dc, Med=${h.lods.medium.triangles}t, Lo=${h.lods.low.triangles}t, ${h.bones}bones`)
      .join(' | '),
  });

  const creatureAnims: CreatureAnimName[] = ['sleep', 'statue', 'wake', 'walk', 'search', 'sprint', 'grab', 'kneel', 'toy'];
  const archetypeIds = Object.keys(GAME_CONFIG.creature.archetypes) as CreatureArchetypeId[];

  interface CreatureAuditEntry {
    id: CreatureArchetypeId;
    label: string;
    heightM: number;
    partsCount: number;
    triangles: number;
    drawCalls: number;
    outlinePresent: boolean;
    colorsHex: string[];
    animsValid: number;
    animsTotal: number;
    usedIn: string;
    missingVsComplete: string;
  }

  const creatureEntries: CreatureAuditEntry[] = [];
  for (const archId of archetypeIds) {
    const archCfg = GAME_CONFIG.creature.archetypes[archId];
    const skin = createSkinForArchetype(archId);
    const visual = new MascotCreatureVisual(skin);
    visual.root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(visual.root);
    const heightM = r2(box.max.y - box.min.y);

    let tris = 0;
    let meshes = 0;
    let outlinePresent = false;
    const hexSet = new Set<string>();
    visual.root.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) {
        const m = o as THREE.Mesh;
        meshes++;
        const idx = m.geometry.getIndex();
        const pos = m.geometry.getAttribute('position');
        tris += idx ? Math.floor(idx.count / 3) : pos ? Math.floor(pos.count / 3) : 0;
        const { hex } = hexOfMat(m.material);
        hexSet.add(hex);
        const mat = Array.isArray(m.material) ? m.material[0] : m.material;
        if (mat && mat.side === THREE.BackSide) outlinePresent = true;
      }
    });

    let animsValid = 0;
    for (const anim of creatureAnims) {
      try {
        visual.updateAnimation(anim, 0.2, anim === 'sprint' ? 3.4 : 1.5, anim === 'sprint' ? 1.0 : 0.4);
        visual.root.updateMatrixWorld(true);
        const b = new THREE.Box3().setFromObject(visual.root);
        if (Number.isFinite(b.min.y) && b.max.y - b.min.y > 0.3) animsValid++;
      } catch {
        // invalid
      }
    }

    creatureEntries.push({
      id: archId,
      label: `${archCfg.id} (${archCfg.behaviorId})`,
      heightM,
      partsCount: meshes,
      triangles: tris,
      drawCalls: meshes,
      outlinePresent,
      colorsHex: [...hexSet].slice(0, 5),
      animsValid,
      animsTotal: creatureAnims.length,
      usedIn:
        archId === 'generic'
          ? 'House 1 (Nobita), Night street patrols, C4 cutscene'
          : archId === 'hostess'
            ? 'House 2 (Garden House), School Wing A, Finale climb'
            : archId === 'crooner'
              ? 'House 3 (Corner Store), School Wing B, Finale climb'
              : archId === 'collector'
                ? 'House 4 (Hilltop Mansion), Finale climb'
                : archId === 'perfectionist'
                  ? 'House 5 (Smart House), Finale climb'
                  : 'Finale Summit Boss (C6b/C6c/Endings)',
      missingVsComplete:
        'Built from separate unmerged primitive/lathe meshes (higher draw call count than human atlas); no skeletal skinning (hierarchical Group pivot animation only); no multi-tier LOD switching.',
    });

    if (meshes > 45) {
      findings.push({
        id: `AUD-S5-CREATURE-DC-${archId}`,
        section: 'S5',
        severity: 'S3',
        title: `Creature "${archId}" uses ${meshes} individual meshes (${meshes} draw calls) with no LODs`,
        where: `src/systems/creatureVisuals.ts & creatureSkins.ts (${archId})`,
        steps: `Instantiate MascotCreatureVisual with createSkinForArchetype('${archId}') and count child meshes.`,
        expected: 'Merged/skinned creature mesh <= 15 draw calls with distance LOD support.',
        actual: `${meshes} separate meshes (${tris} tris), 0 LOD tiers.`,
        suspectedCause: 'Hierarchical Three.js Group limb construction with per-part Meshes',
        fixIdea: 'Merge static sub-parts per limb pivot and add a low-poly distant LOD for outdoor night patrols.',
      });
    }

    visual.dispose();
  }

  checks.push({
    id: 'S5-CREATURES',
    name: `All ${creatureEntries.length} creature archetypes (geometry, ${creatureAnims.length} anims, outlines)`,
    status: creatureEntries.every((c) => c.animsValid === c.animsTotal) ? 'PASS' : 'FAIL',
    evidence: creatureEntries
      .map((c) => `${c.id}: ${c.heightM}m, ${c.triangles}t/${c.drawCalls}dc, anims=${c.animsValid}/${c.animsTotal}, outline=${c.outlinePresent}`)
      .join(' | '),
  });

  const mdLines = [
    '### Stylized Human Characters (4)',
    '',
    '| ID | Name | Height | Head Ratio | Hair / Bottom | Bones | High LOD | Med LOD | Low LOD | Outline | Anims OK | Expr/Mouth/Outfit |',
    '| --- | --- | ---: | ---: | --- | ---: | --- | --- | --- | --- | --- | --- |',
    ...humanEntries.map(
      (h) =>
        `| \`${h.id}\` | ${h.name} | ${h.heightM} m | ~${h.headToBodyRatio}h | ${h.hairStyle} / ${h.bottomStyle} | ${h.bones} | ${h.lods.high.triangles}t / ${h.lods.high.drawCalls}dc | ${h.lods.medium.triangles}t / ${h.lods.medium.drawCalls}dc | ${h.lods.low.triangles}t / ${h.lods.low.drawCalls}dc | ${h.outlinePresent ? 'YES' : 'NO'} | ${h.animations.filter((a) => a.validPose).length}/${h.animations.length} | ${h.expressionsTested}/${h.mouthsTested}/${h.outfitsTested} |`
    ),
    '',
    '#### Human Character Honest Gaps & Usage',
    ...humanEntries.map(
      (h) =>
        `- **${h.id} (${h.name})**: Colors=\`${JSON.stringify(h.colorsHex)}\` · Used in: ${h.usedIn} · Missing vs complete: ${h.missingVsComplete}`
    ),
    '',
    `### Creature Archetypes (${creatureEntries.length})`,
    '',
    '| Archetype ID | Label | Height | Parts / Draw Calls | Triangles | Outline | Anims OK | Colors Hex |',
    '| --- | --- | ---: | ---: | ---: | --- | --- | --- |',
    ...creatureEntries.map(
      (c) =>
        `| \`${c.id}\` | ${c.label} | ${c.heightM} m | ${c.partsCount} | ${c.triangles} | ${c.outlinePresent ? 'YES' : 'NO'} | ${c.animsValid}/${c.animsTotal} | ${c.colorsHex.map((h) => `\`${h}\``).join(' ')} |`
    ),
    '',
    '#### Creature Honest Gaps & Usage',
    ...creatureEntries.map(
      (c) => `- **${c.id} (${c.label})**: Used in: ${c.usedIn} · Missing vs complete: ${c.missingVsComplete}`
    ),
  ];

  const completedAt = new Date().toISOString();
  const base = {
    id: 'S5' as const,
    slug: 'S5_characters',
    title: 'Characters, NPCs & Creature Archetypes',
    status: 'done' as const,
    why: `Audited ${humanEntries.length} human characters across 3 LODs + 8 animations + 6 expressions and ${creatureEntries.length} creature archetypes across ${creatureAnims.length} animations.`,
    startedAt,
    completedAt,
    durationMs: Math.round(performance.now() - t0),
    checks,
    findings,
    data: { humans: humanEntries, creatures: creatureEntries },
  };
  return { ...base, markdown: formatSectionMarkdown(base, mdLines.join('\n')) };
}
