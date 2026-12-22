import { EndingId, GAME_CONFIG, TutorialKey } from '../config/gameConfig';

export const GAME_SAVE_STORAGE_KEY = 'tsukimidai_nights_save_v1';
export const CUTSCENE_GALLERY_STORAGE_KEY = 'tsukimidai_seen_cutscenes_v1';
export const GLOBAL_META_STORAGE_KEY = 'tsukimidai_global_meta_v1';

export interface FinaleStateSave {
  active: boolean;
  /** 0 = start of climb, 1..4 = trail checkpoints CP1..CP4, 5 = summit arena checkpoint */
  checkpointIndex: number;
  bossStarted: boolean;
  bossDefeated: boolean;
  litLanternIndices: number[];
  /** Order in which the 6 houses were repaired/visited (maps to the 6 summit lantern symbols) */
  visitedHouseOrder: string[];
  hasCassetteRecorder: boolean;
  wrongPhraseAttempts: number;
  activeEndingId: EndingId | null;
}

export interface RunStatsSave {
  timePlayedSec: number;
  nightsSurvived: number;
  timesCaught: number;
  hidingSpotsUsed: number;
  alarmsTriggered: number;
  distractionsUsed: number;
}

export interface GlobalMetaSave {
  version: 1;
  endingsSeen: Partial<Record<EndingId, boolean>>;
  unlockedNewGamePlus: boolean;
  unlockedFreeRoam: boolean;
  storyAssist: boolean;
  collectedNotes: string[];
  creaturesSeen: string[];
  bestRank: 'S' | 'A' | 'B' | null;
}

export interface GameSaveData {
  version: 1;
  day: number;
  houseIndex: number;
  repairProgress: number;
  totalRepairStages: number;
  /** Permanently attached part IDs keyed by houseId */
  deliveredPartsByHouse: Record<string, string[]>;
  /** Currently carried (unattached) part IDs */
  carriedParts: string[];
  /** One-time tutorial toasts already displayed */
  tutorialsShown: Partial<Record<TutorialKey, boolean>>;
  /** Whether the C1 station intro has been viewed */
  introSeen: boolean;
  /** Persisted open/toggle states for Nobita's house interactive props (Task 2C) */
  propStates?: Record<string, boolean>;
  /** Persisted unlocked states for locked containers (e.g. Sideboard Part #3 drawer) */
  unlockedProps?: Record<string, boolean>;
  /** Whether the player found the Small Brass Key in House 1's Kitchen */
  hasSmallKey?: boolean;
  /** Generalized key inventory (e.g. 'small_brass_key', 'garden_key', 'study_key') */
  keysOwned?: string[];
  /** Persisted open/toggle states for House 2 interactive props */
  house2PropStates?: Record<string, boolean>;
  /** Persisted unlocked states for House 2 locked doors/containers/safe */
  house2UnlockedProps?: Record<string, boolean>;
  /** Whether House 2's breaker is currently tripped (lights out) */
  house2BreakerTripped?: boolean;
  /** Whether House 2's first-time power outage event has fired */
  house2BreakerEventFired?: boolean;
  /** Persisted open/toggle states for House 3 (The Corner Store) props */
  house3PropStates?: Record<string, boolean>;
  /** Persisted unlocked states for House 3 locked doors/containers */
  house3UnlockedProps?: Record<string, boolean>;
  /** Whether House 3's front rolling shutter has been cranked open */
  house3ShutterOpen?: boolean;
  /** Whether House 3's 2F pull-down attic ladder is deployed */
  house3AtticOpen?: boolean;
  /** Persisted crate positions in House 3 storeroom */
  house3CratePositions?: Record<string, { x: number; y: number; z: number }>;
  /** Persisted portable Battery Radio state */
  house3RadioState?: {
    carried: boolean;
    on: boolean;
    indoor: boolean;
    x: number;
    y: number;
    z: number;
  };
  /** Persisted open/toggle states for House 4 (The Hilltop Mansion) props */
  house4PropStates?: Record<string, boolean>;
  /** Persisted unlocked states for House 4 locked doors/containers */
  house4UnlockedProps?: Record<string, boolean>;
  /** Whether House 4's pedestrian exterior gate has been unlocked */
  house4GateOpen?: boolean;
  /** Whether House 4's secret bookshelf has been swung open */
  house4BookshelfOpen?: boolean;
  /** Whether House 4's two-key Basement Vault wheel has been opened */
  house4VaultOpen?: boolean;
  /** House 4 Dumbwaiter floor ('1F' | '2F') */
  house4DumbwaiterFloor?: '1F' | '2F';
  /** House 4 security state (active disable timers, junction cut map, alarm count) */
  house4SecurityState?: {
    camerasDisabledSec: number;
    lasersDisabledSec: number;
    disabledJunctions: Record<string, number>;
    alarmsTriggered: number;
  };
  /** Persisted open/toggle states for House 5 (The Smart House) props */
  house5PropStates?: Record<string, boolean>;
  /** Persisted unlocked states for House 5 locked doors/containers/safes */
  house5UnlockedProps?: Record<string, boolean>;
  /** House 5 Smart-Home system and puzzle states */
  house5SmartState?: {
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
  /** House 5 Perfectionist learned hiding spots & routes (resets each day) */
  house5LearnedState?: {
    day: number;
    learnedSpots: string[];
    learnedRoutes: string[];
  };
  /** Persisted open/toggle states for House 6 (The Hillside School) props */
  house6PropStates?: Record<string, boolean>;
  /** Persisted unlocked states for House 6 locked doors/containers/puzzles */
  house6UnlockedProps?: Record<string, boolean>;
  /** House 6 School system state (generator, lockers, bell timer, puzzles, finale hook) */
  house6SchoolState?: {
    generatorOn: boolean;
    openLockers: Record<string, boolean>;
    bellTimerSec: number;
    manualBellCooldownSec: number;
    staffSafeUnlocked: boolean;
    libraryBooksSolved: boolean;
    musicMelodySolved: boolean;
    scienceChemSolved: boolean;
    clockGearsSolved: boolean;
    gearAnglesDeg: [number, number, number];
    lockedBikes: Record<string, boolean>;
    finaleUnlocked: boolean;
  };
  /** Dev toggle to unlock all houses for testing */
  devUnlockAllHouses?: boolean;
  /** Task 4 Story & Journal persistence */
  storyChapterId?: string;
  storyFlags?: Record<string, boolean>;
  seenCutscenes?: Record<string, boolean>;
  collectedNotes?: string[];
  creaturesSeen?: string[];
  torchUnlocked?: boolean;
  /** Task 11 Finale, Story Assist, New Game+, Free Roam, Endings & Stats */
  storyAssist?: boolean;
  newGamePlus?: boolean;
  freeRoam?: boolean;
  endingsSeen?: Partial<Record<EndingId, boolean>>;
  finaleState?: FinaleStateSave;
  runStats?: RunStatsSave;
  lastUpdated: number;
}

export function createFreshSaveData(): GameSaveData {
  return {
    version: 1,
    day: 1,
    houseIndex: 0,
    repairProgress: 0,
    totalRepairStages: GAME_CONFIG.hub.totalRepairStages,
    deliveredPartsByHouse: {},
    carriedParts: [],
    tutorialsShown: {},
    introSeen: false,
    propStates: {},
    unlockedProps: {},
    hasSmallKey: false,
    keysOwned: [],
    house2PropStates: {},
    house2UnlockedProps: {},
    house2BreakerTripped: false,
    house2BreakerEventFired: false,
    house3PropStates: {},
    house3UnlockedProps: {},
    house3ShutterOpen: false,
    house3AtticOpen: false,
    house3CratePositions: {},
    house3RadioState: {
      carried: false,
      on: false,
      indoor: true,
      x: 1.75,
      y: 1.18,
      z: 3.48,
    },
    house4PropStates: {},
    house4UnlockedProps: {},
    house4GateOpen: false,
    house4BookshelfOpen: false,
    house4VaultOpen: false,
    house4DumbwaiterFloor: '1F',
    house4SecurityState: {
      camerasDisabledSec: 0,
      lasersDisabledSec: 0,
      disabledJunctions: {},
      alarmsTriggered: 0,
    },
    house5PropStates: {},
    house5UnlockedProps: {},
    house5SmartState: {
      panelUnlocked: false,
      speakerChimeEnabled: true,
      motionSensorsEnabled: true,
      disabledSensorIds: [],
      roomLights: {},
      smartDoorLocks: {},
      blindsClosed: false,
      trophyLifted: false,
      robotAssembled: false,
      robotInstalledParts: [],
      telescopeAligned: false,
      fusesInstalled: {},
      atticHatchOpen: false,
    },
    house5LearnedState: {
      day: 1,
      learnedSpots: [],
      learnedRoutes: [],
    },
    house6PropStates: {},
    house6UnlockedProps: {},
    house6SchoolState: {
      generatorOn: false,
      openLockers: {},
      bellTimerSec: GAME_CONFIG.school.bellPeriodSec,
      manualBellCooldownSec: 0,
      staffSafeUnlocked: false,
      libraryBooksSolved: false,
      musicMelodySolved: false,
      scienceChemSolved: false,
      clockGearsSolved: false,
      gearAnglesDeg: [0, 90, 180],
      lockedBikes: {},
      finaleUnlocked: false,
    },
    devUnlockAllHouses: false,
    storyChapterId: 'ch1_last_train',
    storyFlags: {},
    seenCutscenes: {},
    collectedNotes: [],
    creaturesSeen: [],
    torchUnlocked: false,
    storyAssist: false,
    newGamePlus: false,
    freeRoam: false,
    endingsSeen: {},
    finaleState: {
      active: false,
      checkpointIndex: 0,
      bossStarted: false,
      bossDefeated: false,
      litLanternIndices: [],
      visitedHouseOrder: [...GAME_CONFIG.finale.boss.defaultHouseOrder],
      hasCassetteRecorder: false,
      wrongPhraseAttempts: 0,
      activeEndingId: null,
    },
    runStats: {
      timePlayedSec: 0,
      nightsSurvived: 0,
      timesCaught: 0,
      hidingSpotsUsed: 0,
      alarmsTriggered: 0,
      distractionsUsed: 0,
    },
    lastUpdated: Date.now(),
  };
}

export function hasSaveData(): boolean {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return false;
    const raw = window.localStorage.getItem(GAME_SAVE_STORAGE_KEY);
    if (!raw) return false;
    const parsed = JSON.parse(raw) as Partial<GameSaveData>;
    return parsed?.version === 1 && typeof parsed.day === 'number';
  } catch {
    return false;
  }
}

export function loadSaveData(): GameSaveData | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const raw = window.localStorage.getItem(GAME_SAVE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<GameSaveData>;
    if (!parsed || parsed.version !== 1) return null;
    const fresh = createFreshSaveData();
    const keysSet = new Set<string>(
      Array.isArray(parsed.keysOwned)
        ? parsed.keysOwned.filter((k): k is string => typeof k === 'string')
        : []
    );
    if (parsed.hasSmallKey) keysSet.add('small_brass_key');

    const deliveredMap: Record<string, string[]> =
      parsed.deliveredPartsByHouse && typeof parsed.deliveredPartsByHouse === 'object'
        ? { ...parsed.deliveredPartsByHouse }
        : {};
    // Back-compat migration if old save used 'house2' or 'house3' keys
    if (deliveredMap.house2 && !deliveredMap.house2_garden) {
      deliveredMap.house2_garden = [...deliveredMap.house2];
    }
    if (deliveredMap.house3 && !deliveredMap.house3_store) {
      deliveredMap.house3_store = [...deliveredMap.house3];
    }
    if (deliveredMap.house4 && !deliveredMap.house4_mansion) {
      deliveredMap.house4_mansion = [...deliveredMap.house4];
    }
    if (deliveredMap.house5 && !deliveredMap.house5_smart) {
      deliveredMap.house5_smart = [...deliveredMap.house5];
    }
    if (deliveredMap.house6 && !deliveredMap.house6_school) {
      deliveredMap.house6_school = [...deliveredMap.house6];
    }

    return {
      version: 1,
      day: typeof parsed.day === 'number' && parsed.day >= 1 ? Math.floor(parsed.day) : fresh.day,
      houseIndex: typeof parsed.houseIndex === 'number' && parsed.houseIndex >= 0 ? Math.floor(parsed.houseIndex) : 0,
      repairProgress:
        typeof parsed.repairProgress === 'number' && parsed.repairProgress >= 0
          ? Math.floor(parsed.repairProgress)
          : 0,
      totalRepairStages: GAME_CONFIG.hub.totalRepairStages,
      deliveredPartsByHouse: deliveredMap,
      carriedParts: Array.isArray(parsed.carriedParts) ? [...parsed.carriedParts] : [],
      tutorialsShown:
        parsed.tutorialsShown && typeof parsed.tutorialsShown === 'object'
          ? { ...parsed.tutorialsShown }
          : {},
      introSeen: Boolean(parsed.introSeen),
      propStates:
        parsed.propStates && typeof parsed.propStates === 'object' ? { ...parsed.propStates } : {},
      unlockedProps:
        parsed.unlockedProps && typeof parsed.unlockedProps === 'object'
          ? { ...parsed.unlockedProps }
          : {},
      hasSmallKey: Boolean(parsed.hasSmallKey || keysSet.has('small_brass_key')),
      keysOwned: Array.from(keysSet),
      house2PropStates:
        parsed.house2PropStates && typeof parsed.house2PropStates === 'object'
          ? { ...parsed.house2PropStates }
          : {},
      house2UnlockedProps:
        parsed.house2UnlockedProps && typeof parsed.house2UnlockedProps === 'object'
          ? { ...parsed.house2UnlockedProps }
          : {},
      house2BreakerTripped: Boolean(parsed.house2BreakerTripped),
      house2BreakerEventFired: Boolean(parsed.house2BreakerEventFired),
      house3PropStates:
        parsed.house3PropStates && typeof parsed.house3PropStates === 'object'
          ? { ...parsed.house3PropStates }
          : {},
      house3UnlockedProps:
        parsed.house3UnlockedProps && typeof parsed.house3UnlockedProps === 'object'
          ? { ...parsed.house3UnlockedProps }
          : {},
      house3ShutterOpen: Boolean(parsed.house3ShutterOpen),
      house3AtticOpen: Boolean(parsed.house3AtticOpen),
      house3CratePositions:
        parsed.house3CratePositions && typeof parsed.house3CratePositions === 'object'
          ? { ...parsed.house3CratePositions }
          : {},
      house3RadioState:
        parsed.house3RadioState && typeof parsed.house3RadioState === 'object'
          ? { ...parsed.house3RadioState }
          : fresh.house3RadioState,
      house4PropStates:
        parsed.house4PropStates && typeof parsed.house4PropStates === 'object'
          ? { ...parsed.house4PropStates }
          : {},
      house4UnlockedProps:
        parsed.house4UnlockedProps && typeof parsed.house4UnlockedProps === 'object'
          ? { ...parsed.house4UnlockedProps }
          : {},
      house4GateOpen: Boolean(parsed.house4GateOpen),
      house4BookshelfOpen: Boolean(parsed.house4BookshelfOpen),
      house4VaultOpen: Boolean(parsed.house4VaultOpen),
      house4DumbwaiterFloor: parsed.house4DumbwaiterFloor === '2F' ? '2F' : '1F',
      house4SecurityState:
        parsed.house4SecurityState && typeof parsed.house4SecurityState === 'object'
          ? {
              camerasDisabledSec: Number(parsed.house4SecurityState.camerasDisabledSec) || 0,
              lasersDisabledSec: Number(parsed.house4SecurityState.lasersDisabledSec) || 0,
              disabledJunctions:
                parsed.house4SecurityState.disabledJunctions &&
                typeof parsed.house4SecurityState.disabledJunctions === 'object'
                  ? { ...parsed.house4SecurityState.disabledJunctions }
                  : {},
              alarmsTriggered: Number(parsed.house4SecurityState.alarmsTriggered) || 0,
            }
          : fresh.house4SecurityState,
      house5PropStates:
        parsed.house5PropStates && typeof parsed.house5PropStates === 'object'
          ? { ...parsed.house5PropStates }
          : {},
      house5UnlockedProps:
        parsed.house5UnlockedProps && typeof parsed.house5UnlockedProps === 'object'
          ? { ...parsed.house5UnlockedProps }
          : {},
      house5SmartState:
        parsed.house5SmartState && typeof parsed.house5SmartState === 'object'
          ? {
              panelUnlocked: Boolean(parsed.house5SmartState.panelUnlocked),
              speakerChimeEnabled:
                typeof parsed.house5SmartState.speakerChimeEnabled === 'boolean'
                  ? parsed.house5SmartState.speakerChimeEnabled
                  : true,
              motionSensorsEnabled:
                typeof parsed.house5SmartState.motionSensorsEnabled === 'boolean'
                  ? parsed.house5SmartState.motionSensorsEnabled
                  : true,
              disabledSensorIds: Array.isArray(parsed.house5SmartState.disabledSensorIds)
                ? parsed.house5SmartState.disabledSensorIds.filter((s): s is string => typeof s === 'string')
                : [],
              roomLights:
                parsed.house5SmartState.roomLights && typeof parsed.house5SmartState.roomLights === 'object'
                  ? { ...parsed.house5SmartState.roomLights }
                  : {},
              smartDoorLocks:
                parsed.house5SmartState.smartDoorLocks &&
                typeof parsed.house5SmartState.smartDoorLocks === 'object'
                  ? { ...parsed.house5SmartState.smartDoorLocks }
                  : {},
              blindsClosed: Boolean(parsed.house5SmartState.blindsClosed),
              trophyLifted: Boolean(parsed.house5SmartState.trophyLifted),
              robotAssembled: Boolean(parsed.house5SmartState.robotAssembled),
              robotInstalledParts: Array.isArray(parsed.house5SmartState.robotInstalledParts)
                ? parsed.house5SmartState.robotInstalledParts.filter((s): s is string => typeof s === 'string')
                : [],
              telescopeAligned: Boolean(parsed.house5SmartState.telescopeAligned),
              fusesInstalled:
                parsed.house5SmartState.fusesInstalled &&
                typeof parsed.house5SmartState.fusesInstalled === 'object'
                  ? { ...parsed.house5SmartState.fusesInstalled }
                  : {},
              atticHatchOpen: Boolean(parsed.house5SmartState.atticHatchOpen),
            }
          : fresh.house5SmartState,
      house5LearnedState:
        parsed.house5LearnedState && typeof parsed.house5LearnedState === 'object'
          ? {
              day:
                typeof parsed.house5LearnedState.day === 'number'
                  ? Math.floor(parsed.house5LearnedState.day)
                  : typeof parsed.day === 'number'
                    ? Math.floor(parsed.day)
                    : 1,
              learnedSpots: Array.isArray(parsed.house5LearnedState.learnedSpots)
                ? parsed.house5LearnedState.learnedSpots.filter((s): s is string => typeof s === 'string')
                : [],
              learnedRoutes: Array.isArray(parsed.house5LearnedState.learnedRoutes)
                ? parsed.house5LearnedState.learnedRoutes.filter((s): s is string => typeof s === 'string')
                : [],
            }
          : fresh.house5LearnedState,
      house6PropStates:
        parsed.house6PropStates && typeof parsed.house6PropStates === 'object'
          ? { ...parsed.house6PropStates }
          : {},
      house6UnlockedProps:
        parsed.house6UnlockedProps && typeof parsed.house6UnlockedProps === 'object'
          ? { ...parsed.house6UnlockedProps }
          : {},
      house6SchoolState:
        parsed.house6SchoolState && typeof parsed.house6SchoolState === 'object'
          ? {
              generatorOn: Boolean(parsed.house6SchoolState.generatorOn),
              openLockers:
                parsed.house6SchoolState.openLockers &&
                typeof parsed.house6SchoolState.openLockers === 'object'
                  ? { ...parsed.house6SchoolState.openLockers }
                  : {},
              bellTimerSec:
                typeof parsed.house6SchoolState.bellTimerSec === 'number' &&
                Number.isFinite(parsed.house6SchoolState.bellTimerSec)
                  ? Math.max(0, parsed.house6SchoolState.bellTimerSec)
                  : GAME_CONFIG.school.bellPeriodSec,
              manualBellCooldownSec:
                typeof parsed.house6SchoolState.manualBellCooldownSec === 'number' &&
                Number.isFinite(parsed.house6SchoolState.manualBellCooldownSec)
                  ? Math.max(0, parsed.house6SchoolState.manualBellCooldownSec)
                  : 0,
              staffSafeUnlocked: Boolean(parsed.house6SchoolState.staffSafeUnlocked),
              libraryBooksSolved: Boolean(parsed.house6SchoolState.libraryBooksSolved),
              musicMelodySolved: Boolean(parsed.house6SchoolState.musicMelodySolved),
              scienceChemSolved: Boolean(parsed.house6SchoolState.scienceChemSolved),
              clockGearsSolved: Boolean(parsed.house6SchoolState.clockGearsSolved),
              gearAnglesDeg:
                Array.isArray(parsed.house6SchoolState.gearAnglesDeg) &&
                parsed.house6SchoolState.gearAnglesDeg.length === 3
                  ? [
                      Number(parsed.house6SchoolState.gearAnglesDeg[0]) || 0,
                      Number(parsed.house6SchoolState.gearAnglesDeg[1]) || 0,
                      Number(parsed.house6SchoolState.gearAnglesDeg[2]) || 0,
                    ]
                  : [0, 90, 180],
              lockedBikes:
                parsed.house6SchoolState.lockedBikes &&
                typeof parsed.house6SchoolState.lockedBikes === 'object'
                  ? { ...parsed.house6SchoolState.lockedBikes }
                  : {},
              finaleUnlocked: Boolean(parsed.house6SchoolState.finaleUnlocked),
            }
          : fresh.house6SchoolState,
      devUnlockAllHouses: Boolean(parsed.devUnlockAllHouses),
      storyChapterId:
        typeof parsed.storyChapterId === 'string' && parsed.storyChapterId.length > 0
          ? parsed.storyChapterId
          : fresh.storyChapterId,
      storyFlags:
        parsed.storyFlags && typeof parsed.storyFlags === 'object' ? { ...parsed.storyFlags } : {},
      seenCutscenes:
        parsed.seenCutscenes && typeof parsed.seenCutscenes === 'object'
          ? { ...parsed.seenCutscenes }
          : {},
      collectedNotes: Array.isArray(parsed.collectedNotes)
        ? parsed.collectedNotes.filter((n): n is string => typeof n === 'string')
        : [],
      creaturesSeen: Array.isArray(parsed.creaturesSeen)
        ? parsed.creaturesSeen.filter((c): c is string => typeof c === 'string')
        : [],
      torchUnlocked:
        typeof parsed.torchUnlocked === 'boolean' ? parsed.torchUnlocked : Boolean(parsed.introSeen),
      storyAssist: Boolean(parsed.storyAssist),
      newGamePlus: Boolean(parsed.newGamePlus),
      freeRoam: Boolean(parsed.freeRoam),
      endingsSeen:
        parsed.endingsSeen && typeof parsed.endingsSeen === 'object' ? { ...parsed.endingsSeen } : {},
      finaleState:
        parsed.finaleState && typeof parsed.finaleState === 'object'
          ? {
              active: Boolean(parsed.finaleState.active),
              checkpointIndex:
                typeof parsed.finaleState.checkpointIndex === 'number' &&
                Number.isFinite(parsed.finaleState.checkpointIndex)
                  ? Math.max(0, Math.min(5, Math.floor(parsed.finaleState.checkpointIndex)))
                  : 0,
              bossStarted: Boolean(parsed.finaleState.bossStarted),
              bossDefeated: Boolean(parsed.finaleState.bossDefeated),
              litLanternIndices: Array.isArray(parsed.finaleState.litLanternIndices)
                ? parsed.finaleState.litLanternIndices.filter(
                    (n): n is number => typeof n === 'number' && Number.isFinite(n)
                  )
                : [],
              visitedHouseOrder:
                Array.isArray(parsed.finaleState.visitedHouseOrder) &&
                parsed.finaleState.visitedHouseOrder.length === 6
                  ? parsed.finaleState.visitedHouseOrder.filter((s): s is string => typeof s === 'string')
                  : [...GAME_CONFIG.finale.boss.defaultHouseOrder],
              hasCassetteRecorder: Boolean(parsed.finaleState.hasCassetteRecorder),
              wrongPhraseAttempts:
                typeof parsed.finaleState.wrongPhraseAttempts === 'number'
                  ? Math.max(0, Math.floor(parsed.finaleState.wrongPhraseAttempts))
                  : 0,
              activeEndingId:
                parsed.finaleState.activeEndingId === 'E1' ||
                parsed.finaleState.activeEndingId === 'E2' ||
                parsed.finaleState.activeEndingId === 'E3'
                  ? parsed.finaleState.activeEndingId
                  : null,
            }
          : fresh.finaleState,
      runStats:
        parsed.runStats && typeof parsed.runStats === 'object'
          ? {
              timePlayedSec: Number(parsed.runStats.timePlayedSec) || 0,
              nightsSurvived: Math.max(0, Math.floor(Number(parsed.runStats.nightsSurvived) || 0)),
              timesCaught: Math.max(0, Math.floor(Number(parsed.runStats.timesCaught) || 0)),
              hidingSpotsUsed: Math.max(0, Math.floor(Number(parsed.runStats.hidingSpotsUsed) || 0)),
              alarmsTriggered: Math.max(0, Math.floor(Number(parsed.runStats.alarmsTriggered) || 0)),
              distractionsUsed: Math.max(0, Math.floor(Number(parsed.runStats.distractionsUsed) || 0)),
            }
          : fresh.runStats,
      lastUpdated: typeof parsed.lastUpdated === 'number' ? parsed.lastUpdated : Date.now(),
    };
  } catch {
    return null;
  }
}

export function writeSaveData(data: GameSaveData): boolean {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return false;
    const payload: GameSaveData = {
      ...data,
      version: 1,
      lastUpdated: Date.now(),
    };
    window.localStorage.setItem(GAME_SAVE_STORAGE_KEY, JSON.stringify(payload));
    return true;
  } catch {
    return false;
  }
}

export function clearSaveData(): boolean {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return false;
    window.localStorage.removeItem(GAME_SAVE_STORAGE_KEY);
    return true;
  } catch {
    return false;
  }
}

export function loadGlobalSeenCutscenes(): Record<string, boolean> {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return {};
    const raw = window.localStorage.getItem(CUTSCENE_GALLERY_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') return {};
    const out: Record<string, boolean> = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (v === true) out[k] = true;
    }
    return out;
  } catch {
    return {};
  }
}

export function markGlobalCutsceneSeen(cutsceneId: string): Record<string, boolean> {
  const seen = loadGlobalSeenCutscenes();
  seen[cutsceneId] = true;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(CUTSCENE_GALLERY_STORAGE_KEY, JSON.stringify(seen));
    }
  } catch {
    // Ignore storage quota or sandbox errors
  }
  return seen;
}

export function createFreshGlobalMeta(): GlobalMetaSave {
  return {
    version: 1,
    endingsSeen: {},
    unlockedNewGamePlus: false,
    unlockedFreeRoam: false,
    storyAssist: false,
    collectedNotes: [],
    creaturesSeen: [],
    bestRank: null,
  };
}

export function loadGlobalMeta(): GlobalMetaSave {
  const fresh = createFreshGlobalMeta();
  try {
    if (typeof window === 'undefined' || !window.localStorage) return fresh;
    const raw = window.localStorage.getItem(GLOBAL_META_STORAGE_KEY);
    if (!raw) return fresh;
    const parsed = JSON.parse(raw) as Partial<GlobalMetaSave>;
    if (!parsed || parsed.version !== 1) return fresh;
    const endingsSeen: Partial<Record<EndingId, boolean>> = {};
    if (parsed.endingsSeen?.E1) endingsSeen.E1 = true;
    if (parsed.endingsSeen?.E2) endingsSeen.E2 = true;
    if (parsed.endingsSeen?.E3) endingsSeen.E3 = true;
    const anyEnding = Boolean(endingsSeen.E1 || endingsSeen.E2 || endingsSeen.E3);
    return {
      version: 1,
      endingsSeen,
      unlockedNewGamePlus: Boolean(parsed.unlockedNewGamePlus || anyEnding),
      unlockedFreeRoam: Boolean(parsed.unlockedFreeRoam || anyEnding),
      storyAssist: Boolean(parsed.storyAssist),
      collectedNotes: Array.isArray(parsed.collectedNotes)
        ? parsed.collectedNotes.filter((n): n is string => typeof n === 'string')
        : [],
      creaturesSeen: Array.isArray(parsed.creaturesSeen)
        ? parsed.creaturesSeen.filter((c): c is string => typeof c === 'string')
        : [],
      bestRank:
        parsed.bestRank === 'S' || parsed.bestRank === 'A' || parsed.bestRank === 'B'
          ? parsed.bestRank
          : null,
    };
  } catch {
    return fresh;
  }
}

export function saveGlobalMeta(meta: GlobalMetaSave): GlobalMetaSave {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(GLOBAL_META_STORAGE_KEY, JSON.stringify(meta));
    }
  } catch {
    // Ignore storage quota or sandbox errors
  }
  return meta;
}

export function markGlobalEndingSeen(
  endingId: EndingId,
  rank?: 'S' | 'A' | 'B',
  collectedNotes?: string[],
  creaturesSeen?: string[]
): GlobalMetaSave {
  const meta = loadGlobalMeta();
  meta.endingsSeen[endingId] = true;
  meta.unlockedNewGamePlus = true;
  meta.unlockedFreeRoam = true;
  if (rank) {
    const order = { S: 3, A: 2, B: 1 };
    if (!meta.bestRank || order[rank] > order[meta.bestRank]) {
      meta.bestRank = rank;
    }
  }
  if (collectedNotes && collectedNotes.length > 0) {
    meta.collectedNotes = Array.from(new Set([...meta.collectedNotes, ...collectedNotes]));
  }
  if (creaturesSeen && creaturesSeen.length > 0) {
    meta.creaturesSeen = Array.from(new Set([...meta.creaturesSeen, ...creaturesSeen]));
  }
  return saveGlobalMeta(meta);
}

export function setGlobalStoryAssist(enabled: boolean): GlobalMetaSave {
  const meta = loadGlobalMeta();
  meta.storyAssist = enabled;
  return saveGlobalMeta(meta);
}
