import {
  DifficultyLevel,
  EndingId,
  GAME_CONFIG,
  GameLoopState,
  HOUSES,
  HouseConfig,
  TimeOfDayPhase,
  TutorialKey,
} from '../config/gameConfig';
import { NAMES } from '../config/names';
import { gameEventBus, Vec3Like } from './eventBus';
import {
  clearSaveData,
  createFreshSaveData,
  FinaleStateSave,
  GameSaveData,
  hasSaveData,
  loadGlobalMeta,
  loadSaveData,
  markGlobalEndingSeen,
  RunStatsSave,
  setGlobalStoryAssist,
  writeSaveData,
} from './saveSystem';

export interface WaypointTarget {
  kind: 'hub' | 'house';
  id: string;
  label: string;
  x: number;
  z: number;
}

export interface DaySummaryInfo {
  completedDay: number;
  partsDeliveredToday: number;
  repairProgress: number;
  totalRepairStages: number;
  nextTargetLabel: string;
  reason: 'delivered' | 'survived_night' | 'returned_dusk';
  alarmsTriggeredToday?: number;
}

export interface GameLoopSnapshot {
  state: GameLoopState;
  timeOfDay: TimeOfDayPhase;
  day: number;
  timeRemainingSec: number;
  nightCountdownSec: number;
  nightUrgency01: number;
  timeSpeed: 1 | 5 | 20;
  inSafeZone: boolean;
  houseIndex: number;
  currentHouse: HouseConfig;
  carriedCount: number;
  carriedForCurrentHouse: number;
  deliveredForCurrentHouse: number;
  housePartGoal: number;
  repairProgress: number;
  totalRepairStages: number;
  objectiveText: string;
  waypoint: WaypointTarget;
  duskPulse01: number;
  caughtFlash01: number;
  screenFade01: number;
  introActive: boolean;
  daySummary: DaySummaryInfo | null;
  hasSave: boolean;
  storyAssist: boolean;
  newGamePlus: boolean;
  freeRoam: boolean;
  finaleActive: boolean;
  finaleCheckpointIndex: number;
  finaleReadyToStart: boolean;
}

export interface EndingStatsReport {
  endingId: EndingId;
  endingTitle: string;
  endingTag: string;
  rank: 'S' | 'A' | 'B';
  stats: RunStatsSave;
  notesFound: number;
  notesTotal: number;
  creaturesFound: number;
  creaturesTotal: number;
  endingsFound: number;
  endingsTotal: number;
  cutscenesFound: number;
  cutscenesTotal: number;
  collectionPercent: number;
}

export interface GameLoopCallbacks {
  onPhaseEnter?: (phase: TimeOfDayPhase, state: GameLoopState) => void;
  onDuskStarted?: () => void;
  onNightStarted?: () => void;
  onCaughtTriggered?: (lostParts: number) => void;
  onRespawnAtHub?: (isNewDay: boolean) => void;
  onRespawnFinaleCheckpoint?: (checkpointIndex: number) => void;
  onResetHouseParts?: (houseId: string) => void;
  onToast?: (msg: string) => void;
  onTutorialToast?: (key: TutorialKey, text: string) => void;
}

/**
 * Core Game State Machine + Day/Dusk/Night Clock + Progression & Save Controller.
 * States: MainMenu, Hub, Day, Dusk, Night, Caught, DaySummary, Paused.
 */
export class GameLoopManager {
  private state: GameLoopState = 'MainMenu';
  private stateBeforePause: GameLoopState = 'Hub';
  private timeOfDay: TimeOfDayPhase = 'day';
  private save: GameSaveData = loadSaveData() ?? createFreshSaveData();

  private dayRemainingSec: number = GAME_CONFIG.time.dayLengthSec;
  private nightRemainingSec: number = GAME_CONFIG.time.nightLengthSec;
  private timeSpeed: 1 | 5 | 20 = 1;
  private inSafeZone = true;
  private leftHubToday = false;
  private partsDeliveredToday = 0;
  private alarmsTriggeredToday = 0;
  private houseCreatureWoken = false;

  // Screen & dramatic transition timers
  private duskPulseTimer = 0;
  private caughtTimer = 0;
  private fadeAlpha = 0;
  private fadeTarget = 0;
  private introTimer = 0;
  private introActive = false;
  private daySummary: DaySummaryInfo | null = null;

  private readonly callbacks: GameLoopCallbacks;
  private statsSaveAccum = 0;

  constructor(callbacks: GameLoopCallbacks = {}) {
    this.callbacks = callbacks;
    // Sync global Story Assist preference into loaded save
    const meta = loadGlobalMeta();
    if (typeof meta.storyAssist === 'boolean') {
      this.save.storyAssist = meta.storyAssist;
    }
  }

  public hasExistingSave(): boolean {
    return hasSaveData();
  }

  public getSaveData(): GameSaveData {
    return this.save;
  }

  public getPropSaveState(): {
    propStates?: Record<string, boolean>;
    unlockedProps?: Record<string, boolean>;
    hasSmallKey?: boolean;
    keysOwned?: string[];
  } {
    return {
      propStates: this.save.propStates,
      unlockedProps: this.save.unlockedProps,
      hasSmallKey: this.save.hasSmallKey,
      keysOwned: this.save.keysOwned ?? [],
    };
  }

  public savePropState(state: {
    propStates: Record<string, boolean>;
    unlockedProps: Record<string, boolean>;
    hasSmallKey: boolean;
    keysOwned?: string[];
  }): void {
    this.save.propStates = state.propStates;
    this.save.unlockedProps = state.unlockedProps;
    this.save.hasSmallKey = state.hasSmallKey;
    if (state.keysOwned) {
      const merged = new Set<string>([...(this.save.keysOwned ?? []), ...state.keysOwned]);
      if (state.hasSmallKey) merged.add('small_brass_key');
      this.save.keysOwned = Array.from(merged);
    } else if (state.hasSmallKey) {
      const merged = new Set<string>(this.save.keysOwned ?? []);
      merged.add('small_brass_key');
      this.save.keysOwned = Array.from(merged);
    }
    writeSaveData(this.save);
  }

  public getHouse2SaveState(): {
    propStates?: Record<string, boolean>;
    unlockedProps?: Record<string, boolean>;
    keysOwned?: string[];
    breakerTripped: boolean;
    breakerEventFired: boolean;
  } {
    return {
      propStates: this.save.house2PropStates ?? {},
      unlockedProps: this.save.house2UnlockedProps ?? {},
      keysOwned: this.save.keysOwned ?? [],
      breakerTripped: Boolean(this.save.house2BreakerTripped),
      breakerEventFired: Boolean(this.save.house2BreakerEventFired),
    };
  }

  public saveHouse2State(state: {
    propStates?: Record<string, boolean>;
    unlockedProps?: Record<string, boolean>;
    keysOwned?: string[];
    breakerTripped?: boolean;
    breakerEventFired?: boolean;
  }): void {
    if (state.propStates) this.save.house2PropStates = state.propStates;
    if (state.unlockedProps) this.save.house2UnlockedProps = state.unlockedProps;
    if (state.keysOwned) {
      const merged = new Set<string>([...(this.save.keysOwned ?? []), ...state.keysOwned]);
      this.save.keysOwned = Array.from(merged);
      if (merged.has('small_brass_key')) this.save.hasSmallKey = true;
    }
    if (state.breakerTripped !== undefined) this.save.house2BreakerTripped = state.breakerTripped;
    if (state.breakerEventFired !== undefined) this.save.house2BreakerEventFired = state.breakerEventFired;
    writeSaveData(this.save);
  }

  public getHouse3SaveState(): {
    propStates: Record<string, boolean>;
    unlockedProps: Record<string, boolean>;
    keysOwned: string[];
    shutterOpen: boolean;
    atticOpen: boolean;
    cratePositions: Record<string, { x: number; y: number; z: number }>;
    radioState?: GameSaveData['house3RadioState'];
  } {
    return {
      propStates: this.save.house3PropStates ?? {},
      unlockedProps: this.save.house3UnlockedProps ?? {},
      keysOwned: this.save.keysOwned ?? [],
      shutterOpen: Boolean(this.save.house3ShutterOpen),
      atticOpen: Boolean(this.save.house3AtticOpen),
      cratePositions: this.save.house3CratePositions ?? {},
      radioState: this.save.house3RadioState,
    };
  }

  public saveHouse3State(state: {
    propStates?: Record<string, boolean>;
    unlockedProps?: Record<string, boolean>;
    keysOwned?: string[];
    shutterOpen?: boolean;
    atticOpen?: boolean;
    cratePositions?: Record<string, { x: number; y: number; z: number }>;
    radioState?: GameSaveData['house3RadioState'];
  }): void {
    if (state.propStates) this.save.house3PropStates = state.propStates;
    if (state.unlockedProps) this.save.house3UnlockedProps = state.unlockedProps;
    if (state.keysOwned) {
      const merged = new Set<string>([...(this.save.keysOwned ?? []), ...state.keysOwned]);
      this.save.keysOwned = Array.from(merged);
      if (merged.has('small_brass_key')) this.save.hasSmallKey = true;
    }
    if (state.shutterOpen !== undefined) this.save.house3ShutterOpen = state.shutterOpen;
    if (state.atticOpen !== undefined) this.save.house3AtticOpen = state.atticOpen;
    if (state.cratePositions) this.save.house3CratePositions = state.cratePositions;
    if (state.radioState) this.save.house3RadioState = state.radioState;
    writeSaveData(this.save);
  }

  public getHouse4SaveState(): {
    propStates: Record<string, boolean>;
    unlockedProps: Record<string, boolean>;
    keysOwned: string[];
    gateOpen: boolean;
    bookshelfOpen: boolean;
    vaultOpen: boolean;
    dumbwaiterFloor: '1F' | '2F';
    securityState: NonNullable<GameSaveData['house4SecurityState']>;
  } {
    return {
      propStates: this.save.house4PropStates ?? {},
      unlockedProps: this.save.house4UnlockedProps ?? {},
      keysOwned: this.save.keysOwned ?? [],
      gateOpen: Boolean(this.save.house4GateOpen),
      bookshelfOpen: Boolean(this.save.house4BookshelfOpen),
      vaultOpen: Boolean(this.save.house4VaultOpen),
      dumbwaiterFloor: this.save.house4DumbwaiterFloor === '2F' ? '2F' : '1F',
      securityState: this.save.house4SecurityState ?? {
        camerasDisabledSec: 0,
        lasersDisabledSec: 0,
        disabledJunctions: {},
        alarmsTriggered: 0,
      },
    };
  }

  public saveHouse4State(state: {
    propStates?: Record<string, boolean>;
    unlockedProps?: Record<string, boolean>;
    keysOwned?: string[];
    gateOpen?: boolean;
    bookshelfOpen?: boolean;
    vaultOpen?: boolean;
    dumbwaiterFloor?: '1F' | '2F';
    securityState?: NonNullable<GameSaveData['house4SecurityState']>;
  }): void {
    if (state.propStates) this.save.house4PropStates = state.propStates;
    if (state.unlockedProps) this.save.house4UnlockedProps = state.unlockedProps;
    if (state.keysOwned) {
      const merged = new Set<string>([...(this.save.keysOwned ?? []), ...state.keysOwned]);
      this.save.keysOwned = Array.from(merged);
      if (merged.has('small_brass_key')) this.save.hasSmallKey = true;
    }
    if (state.gateOpen !== undefined) this.save.house4GateOpen = state.gateOpen;
    if (state.bookshelfOpen !== undefined) this.save.house4BookshelfOpen = state.bookshelfOpen;
    if (state.vaultOpen !== undefined) this.save.house4VaultOpen = state.vaultOpen;
    if (state.dumbwaiterFloor) this.save.house4DumbwaiterFloor = state.dumbwaiterFloor;
    if (state.securityState) this.save.house4SecurityState = state.securityState;
    writeSaveData(this.save);
  }

  public getHouse5SaveState(): {
    propStates: Record<string, boolean>;
    unlockedProps: Record<string, boolean>;
    keysOwned: string[];
    smartState: NonNullable<GameSaveData['house5SmartState']>;
    learnedState: NonNullable<GameSaveData['house5LearnedState']>;
  } {
    const defaultSmart: NonNullable<GameSaveData['house5SmartState']> = {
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
    };
    const rawLearned = this.save.house5LearnedState;
    const learnedState =
      rawLearned && rawLearned.day === this.save.day
        ? {
            day: this.save.day,
            learnedSpots: [...rawLearned.learnedSpots],
            learnedRoutes: [...rawLearned.learnedRoutes],
          }
        : {
            day: this.save.day,
            learnedSpots: [],
            learnedRoutes: [],
          };
    return {
      propStates: this.save.house5PropStates ?? {},
      unlockedProps: this.save.house5UnlockedProps ?? {},
      keysOwned: this.save.keysOwned ?? [],
      smartState: this.save.house5SmartState
        ? { ...defaultSmart, ...this.save.house5SmartState }
        : defaultSmart,
      learnedState,
    };
  }

  public saveHouse5State(state: {
    propStates?: Record<string, boolean>;
    unlockedProps?: Record<string, boolean>;
    keysOwned?: string[];
    smartState?: NonNullable<GameSaveData['house5SmartState']>;
    learnedState?: { learnedSpots: string[]; learnedRoutes: string[] };
  }): void {
    if (state.propStates) this.save.house5PropStates = state.propStates;
    if (state.unlockedProps) this.save.house5UnlockedProps = state.unlockedProps;
    if (state.keysOwned) {
      const merged = new Set<string>([...(this.save.keysOwned ?? []), ...state.keysOwned]);
      this.save.keysOwned = Array.from(merged);
      if (merged.has('small_brass_key')) this.save.hasSmallKey = true;
    }
    if (state.smartState) this.save.house5SmartState = state.smartState;
    if (state.learnedState) {
      this.save.house5LearnedState = {
        day: this.save.day,
        learnedSpots: [...state.learnedState.learnedSpots],
        learnedRoutes: [...state.learnedState.learnedRoutes],
      };
    }
    writeSaveData(this.save);
  }

  public resetHouse5DailyLearnedState(): void {
    this.save.house5LearnedState = {
      day: this.save.day,
      learnedSpots: [],
      learnedRoutes: [],
    };
    writeSaveData(this.save);
  }

  public getHouse6SaveState(): {
    propStates: Record<string, boolean>;
    unlockedProps: Record<string, boolean>;
    keysOwned: string[];
    schoolState: NonNullable<GameSaveData['house6SchoolState']>;
  } {
    const defaultSchool: NonNullable<GameSaveData['house6SchoolState']> = {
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
    };
    return {
      propStates: this.save.house6PropStates ?? {},
      unlockedProps: this.save.house6UnlockedProps ?? {},
      keysOwned: this.save.keysOwned ?? [],
      schoolState: this.save.house6SchoolState
        ? { ...defaultSchool, ...this.save.house6SchoolState }
        : defaultSchool,
    };
  }

  public saveHouse6State(state: {
    propStates?: Record<string, boolean>;
    unlockedProps?: Record<string, boolean>;
    keysOwned?: string[];
    schoolState?: NonNullable<GameSaveData['house6SchoolState']>;
  }): void {
    if (state.propStates) this.save.house6PropStates = state.propStates;
    if (state.unlockedProps) this.save.house6UnlockedProps = state.unlockedProps;
    if (state.keysOwned) {
      const merged = new Set<string>([...(this.save.keysOwned ?? []), ...state.keysOwned]);
      this.save.keysOwned = Array.from(merged);
      if (merged.has('small_brass_key')) this.save.hasSmallKey = true;
    }
    if (state.schoolState) {
      this.save.house6SchoolState = state.schoolState;
      if (state.schoolState.finaleUnlocked) {
        this.save.storyFlags = { ...(this.save.storyFlags ?? {}), finale_unlocked: true };
      }
    }
    writeSaveData(this.save);
  }

  public isFinaleUnlocked(): boolean {
    return (
      this.save.repairProgress >= GAME_CONFIG.hub.totalRepairStages ||
      Boolean(this.save.storyFlags?.finale_unlocked) ||
      Boolean(this.save.house6SchoolState?.finaleUnlocked)
    );
  }

  public isFinaleReadyToStart(): boolean {
    return (
      this.isFinaleUnlocked() &&
      this.inSafeZone &&
      (this.timeOfDay === 'dusk' || this.state === 'Dusk') &&
      !this.save.freeRoam &&
      this.state !== 'Finale'
    );
  }

  public isStoryAssist(): boolean {
    return Boolean(this.save.storyAssist || loadGlobalMeta().storyAssist);
  }

  public setStoryAssist(enabled: boolean): void {
    this.save.storyAssist = enabled;
    setGlobalStoryAssist(enabled);
    writeSaveData(this.save);
  }

  public isNewGamePlus(): boolean {
    return Boolean(this.save.newGamePlus);
  }

  public isFreeRoam(): boolean {
    return Boolean(this.save.freeRoam);
  }

  public getFinaleState(): FinaleStateSave {
    if (!this.save.finaleState) {
      this.save.finaleState = createFreshSaveData().finaleState!;
    }
    return this.save.finaleState;
  }

  public updateFinaleState(partial: Partial<FinaleStateSave>, persistNow = true): FinaleStateSave {
    const cur = this.getFinaleState();
    this.save.finaleState = { ...cur, ...partial };
    if (persistNow) writeSaveData(this.save);
    return this.save.finaleState;
  }

  public startFinale(checkpointIndex = 0): void {
    const cur = this.getFinaleState();
    this.save.freeRoam = false;
    this.save.repairProgress = GAME_CONFIG.hub.totalRepairStages;
    this.save.storyFlags = { ...(this.save.storyFlags ?? {}), finale_unlocked: true };
    this.save.finaleState = {
      ...cur,
      active: true,
      checkpointIndex: Math.max(0, Math.min(5, Math.floor(checkpointIndex))),
      bossStarted: checkpointIndex >= 5 ? true : cur.bossStarted,
      hasCassetteRecorder: true,
    };
    this.daySummary = null;
    this.caughtTimer = 0;
    this.duskPulseTimer = 0;
    this.setPhaseAndState('dusk', 'Finale');
    this.fadeAlpha = 0.7;
    this.fadeTarget = 0;
    writeSaveData(this.save);
  }

  public setFinaleCheckpoint(index: number, silent = false): boolean {
    const clamped = Math.max(0, Math.min(5, Math.floor(index)));
    const cur = this.getFinaleState();
    if (clamped <= cur.checkpointIndex && cur.active) return false;
    cur.checkpointIndex = clamped;
    cur.active = true;
    if (clamped >= 5) cur.bossStarted = true;
    writeSaveData(this.save);
    if (!silent) {
      this.callbacks.onToast?.(NAMES.toasts.finaleCheckpointSaved);
    }
    return true;
  }

  public completeEnding(
    endingId: EndingId,
    counts: {
      notesFound: number;
      notesTotal: number;
      creaturesFound: number;
      creaturesTotal: number;
      cutscenesFound: number;
      cutscenesTotal: number;
    }
  ): EndingStatsReport {
    const stats = this.getRunStats();
    const rk = GAME_CONFIG.finale.ranking;
    let rank: 'S' | 'A' | 'B' = 'B';
    if (stats.timesCaught <= rk.sMaxCaught && counts.notesFound >= rk.sMinNotes) {
      rank = 'S';
    } else if (stats.timesCaught <= rk.aMaxCaught && counts.notesFound >= rk.aMinNotes) {
      rank = 'A';
    }
    this.save.endingsSeen = { ...(this.save.endingsSeen ?? {}), [endingId]: true };
    const fs = this.getFinaleState();
    fs.activeEndingId = endingId;
    fs.bossDefeated = true;
    writeSaveData(this.save);

    const meta = markGlobalEndingSeen(
      endingId,
      rank,
      this.save.collectedNotes ?? [],
      this.save.creaturesSeen ?? []
    );
    const endingsFound = (['E1', 'E2', 'E3'] as const).filter((id) => Boolean(meta.endingsSeen[id])).length;
    const totalItems =
      Math.max(1, counts.notesTotal) +
      Math.max(1, counts.creaturesTotal) +
      3 +
      Math.max(1, counts.cutscenesTotal);
    const foundItems =
      Math.min(counts.notesTotal, counts.notesFound) +
      Math.min(counts.creaturesTotal, counts.creaturesFound) +
      endingsFound +
      Math.min(counts.cutscenesTotal, counts.cutscenesFound);

    const endMeta = NAMES.finale.endings[endingId];
    return {
      endingId,
      endingTitle: endMeta.title,
      endingTag: endMeta.tag,
      rank,
      stats: { ...stats },
      notesFound: counts.notesFound,
      notesTotal: counts.notesTotal,
      creaturesFound: counts.creaturesFound,
      creaturesTotal: counts.creaturesTotal,
      endingsFound,
      endingsTotal: 3,
      cutscenesFound: counts.cutscenesFound,
      cutscenesTotal: counts.cutscenesTotal,
      collectionPercent: Math.round((foundItems / totalItems) * 100),
    };
  }

  public getRunStats(): RunStatsSave {
    if (!this.save.runStats) {
      this.save.runStats = createFreshSaveData().runStats!;
    }
    return this.save.runStats;
  }

  public recordHidingSpotUsed(): void {
    this.getRunStats().hidingSpotsUsed += 1;
  }

  public recordDistractionUsed(): void {
    this.getRunStats().distractionsUsed += 1;
  }

  public recordNightSurvived(): void {
    this.getRunStats().nightsSurvived += 1;
    writeSaveData(this.save);
  }

  public getDayLengthSecForCurrentHouse(): number {
    return this.getCurrentHouse().id === 'house6_school'
      ? GAME_CONFIG.time.schoolDayLengthSec
      : GAME_CONFIG.time.dayLengthSec;
  }

  /** Extend day timer to SCHOOL_DAY_LENGTH (900s) when entering the school while daytime. */
  public applySchoolDayLengthIfActive(): void {
    if (this.timeOfDay === 'day' && this.dayRemainingSec <= GAME_CONFIG.time.dayLengthSec) {
      const bonus = GAME_CONFIG.time.schoolDayLengthSec - GAME_CONFIG.time.dayLengthSec;
      this.dayRemainingSec = Math.min(GAME_CONFIG.time.schoolDayLengthSec, this.dayRemainingSec + bonus);
    }
  }

  public recordSecurityAlarm(): void {
    this.alarmsTriggeredToday += 1;
    this.getRunStats().alarmsTriggered += 1;
    if (!this.save.house4SecurityState) {
      this.save.house4SecurityState = {
        camerasDisabledSec: 0,
        lasersDisabledSec: 0,
        disabledJunctions: {},
        alarmsTriggered: 1,
      };
    } else {
      this.save.house4SecurityState.alarmsTriggered += 1;
    }
    writeSaveData(this.save);
  }

  public getOwnedKeys(): string[] {
    const out = new Set<string>(this.save.keysOwned ?? []);
    if (this.save.hasSmallKey) out.add('small_brass_key');
    return Array.from(out);
  }

  public hasKey(keyId: string): boolean {
    if (keyId === 'small_brass_key' && this.save.hasSmallKey) return true;
    return (this.save.keysOwned ?? []).includes(keyId);
  }

  public grantKey(keyId: string): boolean {
    const set = new Set<string>(this.save.keysOwned ?? []);
    const existed = set.has(keyId);
    set.add(keyId);
    this.save.keysOwned = Array.from(set);
    if (keyId === 'small_brass_key') this.save.hasSmallKey = true;
    writeSaveData(this.save);
    return !existed;
  }

  public isHouseUnlocked(houseId: string): boolean {
    if (houseId === 'house1') return true;
    const allOpen = Boolean(this.save.devUnlockAllHouses) || this.devInvincible || Boolean(this.save.freeRoam);
    if (houseId === 'house2_garden') {
      return this.save.repairProgress >= 1 || allOpen;
    }
    if (houseId === 'house3_store') {
      return this.save.repairProgress >= 2 || allOpen;
    }
    if (houseId === 'house4_mansion' || houseId === 'house4') {
      return this.save.repairProgress >= 3 || allOpen;
    }
    if (houseId === 'house5_smart' || houseId === 'house5') {
      return this.save.repairProgress >= 4 || allOpen;
    }
    if (houseId === 'house6_school' || houseId === 'house6') {
      return this.save.repairProgress >= 5 || allOpen;
    }
    return false;
  }

  public devUnlockAllHouses(): void {
    this.save.devUnlockAllHouses = true;
    // Keep save.houseIndex aligned with actual repairProgress so the target Parts counter stays on the current target house!
    const targetIdx = Math.max(0, Math.min(HOUSES.length - 1, this.save.repairProgress));
    this.save.houseIndex = targetIdx;
    writeSaveData(this.save);
    this.callbacks.onToast?.('Dev: Houses 1–6 unlocked (target stays on current house).');
  }

  public getState(): GameLoopState {
    return this.state;
  }

  public getTimeOfDay(): TimeOfDayPhase {
    return this.timeOfDay;
  }

  public getTimeSpeed(): 1 | 5 | 20 {
    return this.timeSpeed;
  }

  public setTimeSpeed(speed: 1 | 5 | 20): void {
    this.timeSpeed = speed;
  }

  public getCurrentHouse(): HouseConfig {
    // Always target the current progression house (house 1 x/3, house 2 x/4, house 3 x/5, house 4 x/7, house 5 x/7, school x/8)
    const idx = Math.max(0, Math.min(HOUSES.length - 1, this.save.repairProgress));
    if (this.save.houseIndex !== idx) {
      this.save.houseIndex = idx;
    }
    const base = HOUSES[idx];
    return {
      ...base,
      unlocked: this.isHouseUnlocked(base.id),
    };
  }

  public getCarriedCountForHouse(house: HouseConfig): number {
    const housePrefix =
      house.id === 'house1'
        ? 'part_h1_'
        : house.id === 'house2_garden'
          ? 'part_h2_'
          : house.id === 'house3_store'
            ? 'part_h3_'
            : house.id === 'house4_mansion'
              ? 'part_h4_'
              : house.id === 'house5_smart'
                ? 'part_h5_'
                : 'part_h6_';
    const spotIds = new Set(house.partSpots.map((s) => s.id));
    let count = 0;
    for (const pid of this.save.carriedParts) {
      if (spotIds.has(pid) || pid.startsWith(housePrefix)) {
        count += 1;
      }
    }
    return count;
  }

  public getHouseDisplayName(house: HouseConfig): string {
    return NAMES.houses[house.nameKey];
  }

  public getDeliveredIdsForHouse(houseId: string): string[] {
    return this.save.deliveredPartsByHouse[houseId] ?? [];
  }

  public getCollectedOrDeliveredIdsForHouse(houseId: string): Set<string> {
    const out = new Set<string>(this.getDeliveredIdsForHouse(houseId));
    for (const id of this.save.carriedParts) out.add(id);
    return out;
  }

  public getCarriedParts(): string[] {
    return [...this.save.carriedParts];
  }

  public isInSafeZone(pos: Vec3Like, indoor: boolean): boolean {
    if (indoor) return false;
    const c = GAME_CONFIG.hub.shrineCenter;
    const dist = Math.hypot(pos.x - c.x, pos.z - c.z);
    return dist <= GAME_CONFIG.hub.safeZoneRadius;
  }

  public startNewGame(): void {
    const meta = loadGlobalMeta();
    this.save = createFreshSaveData();
    this.save.introSeen = true;
    this.save.storyAssist = meta.storyAssist;
    this.save.endingsSeen = { ...meta.endingsSeen };
    writeSaveData(this.save);
    this.daySummary = null;
    this.partsDeliveredToday = 0;
    this.alarmsTriggeredToday = 0;
    this.leftHubToday = false;
    this.houseCreatureWoken = false;
    this.dayRemainingSec = GAME_CONFIG.time.dayLengthSec;
    this.nightRemainingSec = GAME_CONFIG.time.nightLengthSec;
    this.duskPulseTimer = 0;
    this.caughtTimer = 0;
    this.setPhaseAndState('day', 'Day');
    this.fadeAlpha = 1;
    this.fadeTarget = 0;
    this.introActive = true;
    this.introTimer = GAME_CONFIG.time.introFadeSec;
    gameEventBus.emit('cutscene', { id: NAMES.intro.cutsceneId, state: 'start' });
    this.callbacks.onResetHouseParts?.(this.getCurrentHouse().id);
  }

  public startNewGamePlus(): void {
    const meta = loadGlobalMeta();
    const prevNotes = Array.from(new Set([...(this.save.collectedNotes ?? []), ...meta.collectedNotes]));
    const prevCreatures = Array.from(new Set([...(this.save.creaturesSeen ?? []), ...meta.creaturesSeen]));
    const prevCutscenes = { ...(this.save.seenCutscenes ?? {}) };
    this.save = createFreshSaveData();
    this.save.introSeen = true;
    this.save.newGamePlus = true;
    this.save.freeRoam = false;
    this.save.storyAssist = meta.storyAssist;
    this.save.endingsSeen = { ...meta.endingsSeen };
    this.save.collectedNotes = prevNotes;
    this.save.creaturesSeen = prevCreatures;
    this.save.seenCutscenes = prevCutscenes;
    this.save.torchUnlocked = true;
    writeSaveData(this.save);
    this.daySummary = null;
    this.partsDeliveredToday = 0;
    this.alarmsTriggeredToday = 0;
    this.leftHubToday = false;
    this.houseCreatureWoken = false;
    this.dayRemainingSec = GAME_CONFIG.time.dayLengthSec;
    this.nightRemainingSec = GAME_CONFIG.time.nightLengthSec;
    this.duskPulseTimer = 0;
    this.caughtTimer = 0;
    this.introActive = false;
    this.introTimer = 0;
    this.setPhaseAndState('day', 'Hub');
    this.fadeAlpha = 1;
    this.fadeTarget = 0;
    this.callbacks.onResetHouseParts?.(HOUSES[0].id);
    this.callbacks.onRespawnAtHub?.(false);
    this.callbacks.onToast?.('New Game+ started — collection kept, creatures +10% faster, noise meter hidden.');
  }

  public startFreeRoam(): void {
    const meta = loadGlobalMeta();
    const loaded = loadSaveData();
    this.save = loaded ?? createFreshSaveData();
    this.save.freeRoam = true;
    this.save.newGamePlus = false;
    this.save.devUnlockAllHouses = true;
    this.save.torchUnlocked = true;
    this.save.storyAssist = meta.storyAssist;
    this.save.collectedNotes = Array.from(
      new Set([...(this.save.collectedNotes ?? []), ...meta.collectedNotes])
    );
    this.save.creaturesSeen = Array.from(
      new Set([...(this.save.creaturesSeen ?? []), ...meta.creaturesSeen])
    );
    if (this.save.finaleState) {
      this.save.finaleState.active = false;
    }
    writeSaveData(this.save);
    this.daySummary = null;
    this.partsDeliveredToday = 0;
    this.alarmsTriggeredToday = 0;
    this.leftHubToday = false;
    this.houseCreatureWoken = false;
    this.dayRemainingSec = GAME_CONFIG.time.dayLengthSec;
    this.nightRemainingSec = GAME_CONFIG.time.nightLengthSec;
    this.duskPulseTimer = 0;
    this.caughtTimer = 0;
    this.introActive = false;
    this.introTimer = 0;
    this.setPhaseAndState('day', 'Hub');
    this.fadeAlpha = 1;
    this.fadeTarget = 0;
    this.callbacks.onRespawnAtHub?.(false);
    this.callbacks.onToast?.('Free Roam — daylight, no creatures. Explore Tsukimidai and gather any missing notes.');
  }

  public continueGame(): void {
    const loaded = loadSaveData();
    const meta = loadGlobalMeta();
    if (loaded) {
      this.save = loaded;
    } else {
      this.save = createFreshSaveData();
      writeSaveData(this.save);
    }
    this.save.storyAssist = meta.storyAssist;
    this.daySummary = null;
    this.partsDeliveredToday = 0;
    this.alarmsTriggeredToday = 0;
    this.leftHubToday = false;
    this.houseCreatureWoken = false;
    this.dayRemainingSec = this.getDayLengthSecForCurrentHouse();
    this.nightRemainingSec = GAME_CONFIG.time.nightLengthSec;
    this.duskPulseTimer = 0;
    this.caughtTimer = 0;
    this.introActive = false;
    this.introTimer = 0;
    if (this.save.finaleState?.active && !this.save.freeRoam) {
      this.setPhaseAndState('dusk', 'Finale');
      this.fadeAlpha = 1;
      this.fadeTarget = 0;
      this.callbacks.onRespawnFinaleCheckpoint?.(this.save.finaleState.checkpointIndex);
      return;
    }
    this.setPhaseAndState('day', 'Hub');
    this.fadeAlpha = 1;
    this.fadeTarget = 0;
    this.callbacks.onRespawnAtHub?.(false);
  }

  public enterMainMenu(): void {
    this.state = 'MainMenu';
    this.daySummary = null;
    this.introActive = false;
    this.caughtTimer = 0;
    this.duskPulseTimer = 0;
    this.fadeAlpha = 0;
    this.fadeTarget = 0;
  }

  public setPaused(paused: boolean): void {
    if (paused) {
      if (this.state !== 'MainMenu' && this.state !== 'Paused' && this.state !== 'DaySummary') {
        this.stateBeforePause = this.state;
        this.state = 'Paused';
      }
    } else if (this.state === 'Paused') {
      this.state = this.stateBeforePause;
    }
  }

  public restartCurrentDay(): void {
    const house = this.getCurrentHouse();
    this.save.carriedParts = [];
    this.partsDeliveredToday = 0;
    this.alarmsTriggeredToday = 0;
    this.leftHubToday = false;
    this.houseCreatureWoken = false;
    this.dayRemainingSec = this.getDayLengthSecForCurrentHouse();
    this.nightRemainingSec = GAME_CONFIG.time.nightLengthSec;
    this.duskPulseTimer = 0;
    this.caughtTimer = 0;
    this.daySummary = null;
    this.introActive = false;
    this.setPhaseAndState('day', 'Hub');
    this.fadeAlpha = 1;
    this.fadeTarget = 0;
    writeSaveData(this.save);
    this.callbacks.onResetHouseParts?.(house.id);
    this.callbacks.onRespawnAtHub?.(false);
  }

  public startNextDayFromSummary(): void {
    if (!this.daySummary) return;
    this.save.day += 1;
    // Perfectionist learned hiding spots & routes reset each new day
    this.save.house5LearnedState = {
      day: this.save.day,
      learnedSpots: [],
      learnedRoutes: [],
    };
    this.daySummary = null;
    this.partsDeliveredToday = 0;
    this.alarmsTriggeredToday = 0;
    this.leftHubToday = false;
    this.houseCreatureWoken = false;
    this.dayRemainingSec = this.getDayLengthSecForCurrentHouse();
    this.nightRemainingSec = GAME_CONFIG.time.nightLengthSec;
    this.duskPulseTimer = 0;
    this.caughtTimer = 0;
    this.setPhaseAndState('day', 'Hub');
    this.fadeAlpha = 1;
    this.fadeTarget = 0;
    writeSaveData(this.save);
    this.callbacks.onRespawnAtHub?.(true);
  }

  public resetSave(): void {
    clearSaveData();
    this.save = createFreshSaveData();
    this.partsDeliveredToday = 0;
    this.alarmsTriggeredToday = 0;
    this.leftHubToday = false;
    this.houseCreatureWoken = false;
    this.dayRemainingSec = GAME_CONFIG.time.dayLengthSec;
    this.nightRemainingSec = GAME_CONFIG.time.nightLengthSec;
    this.duskPulseTimer = 0;
    this.caughtTimer = 0;
    this.daySummary = null;
    this.setPhaseAndState('day', 'Hub');
    this.callbacks.onResetHouseParts?.(HOUSES[0].id);
    this.callbacks.onRespawnAtHub?.(false);
    this.callbacks.onToast?.('Save data reset to Day 1.');
  }

  public skipToDusk(): void {
    if (this.state === 'MainMenu' || this.state === 'DaySummary' || this.state === 'Caught') return;
    this.dayRemainingSec = GAME_CONFIG.time.duskLengthSec;
    this.nightRemainingSec = GAME_CONFIG.time.nightLengthSec;
    this.enterDusk();
  }

  public skipToNight(): void {
    if (this.state === 'MainMenu' || this.state === 'DaySummary' || this.state === 'Caught') return;
    this.dayRemainingSec = 0;
    this.nightRemainingSec = GAME_CONFIG.time.nightLengthSec;
    this.enterNight();
  }

  public pickupPart(partId: string, houseId: string): boolean {
    const delivered = this.getDeliveredIdsForHouse(houseId);
    if (delivered.includes(partId) || this.save.carriedParts.includes(partId)) {
      return false;
    }
    this.save.carriedParts.push(partId);
    writeSaveData(this.save);

    const house = HOUSES.find((h) => h.id === houseId) ?? this.getCurrentHouse();
    const totalNow = this.getCollectedOrDeliveredIdsForHouse(house.id).size;
    gameEventBus.emit('pickup', {
      itemId: partId,
      houseId,
      count: totalNow,
      totalForHouse: house.partCount,
    });
    return true;
  }

  /** Dev helper: grant the next uncollected part in the current target house */
  public devGivePart(): string | null {
    const house = this.getCurrentHouse();
    const existing = this.getCollectedOrDeliveredIdsForHouse(house.id);
    const nextSpot = house.partSpots.find((s) => !existing.has(s.id));
    if (!nextSpot) {
      // Allow synthetic dev part if spots are empty/collected and below partCount
      const total = existing.size;
      if (total >= house.partCount) return null;
      const syntheticId = `part_${house.id}_dev_${total + 1}`;
      this.pickupPart(syntheticId, house.id);
      return syntheticId;
    }
    this.pickupPart(nextSpot.id, house.id);
    return nextSpot.id;
  }

  /**
   * Attach all carried parts to the Urayama Repair Machine.
   * Returns number of parts attached and whether the house stage completed.
   */
  public attachCarriedParts(deferDaySummaryForCutscene = false): {
    attachedCount: number;
    houseCompleted: boolean;
    completedHouseId: string | null;
    repairProgress: number;
  } {
    if (this.save.carriedParts.length === 0) {
      return {
        attachedCount: 0,
        houseCompleted: false,
        completedHouseId: null,
        repairProgress: this.save.repairProgress,
      };
    }
    // Determine which house the carried parts belong to (support delivering H2/H3 parts even if houseIndex lagged)
    const firstPart = this.save.carriedParts[0];
    const matchedHouse =
      HOUSES.find((h) => h.partSpots.some((s) => s.id === firstPart) || firstPart.includes(h.id)) ??
      this.getCurrentHouse();
    const house = matchedHouse;
    const prevDelivered = new Set(this.getDeliveredIdsForHouse(house.id));
    let attached = 0;
    for (const partId of this.save.carriedParts) {
      if (!prevDelivered.has(partId)) {
        prevDelivered.add(partId);
        attached++;
      }
    }
    this.save.deliveredPartsByHouse[house.id] = Array.from(prevDelivered);
    this.save.carriedParts = [];
    this.partsDeliveredToday += attached;

    let houseCompleted = false;
    if (prevDelivered.size >= house.partCount) {
      houseCompleted = true;
      const houseIdx = HOUSES.findIndex((h) => h.id === house.id);
      const minStageAfterComplete = Math.max(1, houseIdx + 1);
      this.save.repairProgress = Math.min(
        this.save.totalRepairStages,
        Math.max(this.save.repairProgress + 1, minStageAfterComplete)
      );
      if (houseIdx >= 0 && houseIdx + 1 < HOUSES.length) {
        this.save.houseIndex = Math.max(this.save.houseIndex, houseIdx + 1);
      } else if (this.save.houseIndex < HOUSES.length - 1) {
        this.save.houseIndex += 1;
      }
      // Track completion order for Summit lantern symbols
      const fs = this.getFinaleState();
      if (!fs.visitedHouseOrder.includes(house.id)) {
        fs.visitedHouseOrder.push(house.id);
      }
      if (house.id === 'house6_school' || this.save.repairProgress >= this.save.totalRepairStages) {
        this.save.storyFlags = { ...(this.save.storyFlags ?? {}), finale_unlocked: true };
        if (this.save.house6SchoolState) {
          this.save.house6SchoolState.finaleUnlocked = true;
        }
        this.callbacks.onToast?.(NAMES.toasts.finaleArrivesNextUpdate);
      }
    }

    writeSaveData(this.save);

    if (houseCompleted && !deferDaySummaryForCutscene) {
      this.openDaySummary('delivered');
    }
    return {
      attachedCount: attached,
      houseCompleted,
      completedHouseId: houseCompleted ? house.id : null,
      repairProgress: this.save.repairProgress,
    };
  }

  /** Opens Day Summary after a deferred Hub completion cutscene (e.g. C5 Midpoint) finishes. */
  public openDeferredDeliverySummary(): void {
    this.openDaySummary('delivered');
  }

  public tryTriggerTutorial(key: TutorialKey): boolean {
    if (this.state === 'MainMenu' || this.state === 'Paused' || this.state === 'DaySummary') return false;
    if (this.save.tutorialsShown[key]) return false;
    this.save.tutorialsShown[key] = true;
    writeSaveData(this.save);
    this.callbacks.onTutorialToast?.(key, NAMES.tutorials[key]);
    return true;
  }

  public dismissIntro(): void {
    if (!this.introActive) return;
    this.introActive = false;
    this.introTimer = 0;
    gameEventBus.emit('cutscene', { id: NAMES.intro.cutsceneId, state: 'end' });
  }

  private setPhaseAndState(phase: TimeOfDayPhase, nextState: GameLoopState): void {
    const phaseChanged = this.timeOfDay !== phase || this.state !== nextState;
    this.timeOfDay = phase;
    this.state = nextState;
    if (phaseChanged) {
      gameEventBus.emit('timeChange', {
        phase,
        gameState: nextState,
        day: this.save.day,
        remainingSec: phase === 'night' ? this.nightRemainingSec : this.dayRemainingSec,
      });
      this.callbacks.onPhaseEnter?.(phase, nextState);
    }
  }

  private enterDusk(): void {
    this.duskPulseTimer = 4.5;
    this.setPhaseAndState('dusk', 'Dusk');
    this.callbacks.onDuskStarted?.();
    this.callbacks.onToast?.(NAMES.toasts.duskWarning);
  }

  private enterNight(): void {
    this.setPhaseAndState('night', 'Night');
    this.callbacks.onNightStarted?.();
    this.callbacks.onToast?.(NAMES.toasts.nightWarning);
  }

  /**
   * Called once when the sleeping house creature wakes up.
   * Pulls dusk closer and speeds up dusk pressure, while still letting the player sneak out!
   */
  public notifyHouseCreatureWoken(difficulty: DifficultyLevel = 'normal'): void {
    if (this.houseCreatureWoken) return;
    if (this.state === 'MainMenu' || this.state === 'DaySummary' || this.state === 'Caught') return;
    this.houseCreatureWoken = true;
    const preset = GAME_CONFIG.difficulty.presets[difficulty];
    if (this.state === 'Day' || this.state === 'Hub') {
      const capAfterWake = GAME_CONFIG.time.duskLengthSec + Math.max(15, 75 - preset.duskPenaltySecOnWake);
      this.dayRemainingSec = Math.min(
        this.dayRemainingSec,
        Math.max(GAME_CONFIG.time.duskLengthSec + 5, this.dayRemainingSec - preset.duskPenaltySecOnWake),
        capAfterWake
      );
    } else if (this.state === 'Dusk') {
      this.dayRemainingSec = Math.max(12, this.dayRemainingSec - Math.min(20, preset.duskPenaltySecOnWake * 0.4));
    }
    this.duskPulseTimer = Math.max(this.duskPulseTimer, 3.0);
    this.callbacks.onToast?.(NAMES.toasts.duskHarshWarning);
  }

  public isHouseCreatureWoken(): boolean {
    return this.houseCreatureWoken;
  }

  private devInvincible = false;

  public setDevInvincible(enabled: boolean): void {
    this.devInvincible = enabled;
  }

  public isDevInvincible(): boolean {
    return this.devInvincible;
  }

  public triggerCaughtByCreature(creatureId: string, playerPos: Vec3Like): void {
    if (this.devInvincible) return;
    if (this.state === 'Caught' || this.state === 'MainMenu' || this.state === 'DaySummary') return;
    this.triggerCaught(playerPos, creatureId);
  }

  private triggerCaught(playerPos: Vec3Like, creatureId = 'night_darkness'): void {
    if (this.devInvincible) return;
    if (this.save.freeRoam) return;
    const wasInFinale = this.state === 'Finale';
    const storyAssist = this.isStoryAssist();
    this.getRunStats().timesCaught += 1;

    const lostCount = wasInFinale || storyAssist ? 0 : this.save.carriedParts.length;
    const house = this.getCurrentHouse();
    if (!wasInFinale && !storyAssist) {
      this.save.carriedParts = [];
    }
    this.caughtTimer = GAME_CONFIG.time.caughtFlashSec;
    this.fadeAlpha = 0.0;
    this.fadeTarget = 1.0;
    this.setPhaseAndState('night', 'Caught');
    gameEventBus.emit('caught', {
      creatureId,
      position: { x: playerPos.x, y: playerPos.y, z: playerPos.z },
      day: this.save.day,
      lostParts: lostCount,
    });
    this.callbacks.onCaughtTriggered?.(lostCount);
    if (wasInFinale) {
      this.callbacks.onToast?.('Caught! Returning to your last summit trail checkpoint...');
    } else if (storyAssist) {
      this.callbacks.onToast?.(NAMES.toasts.finaleStoryAssistRespawn);
    } else {
      this.callbacks.onToast?.(NAMES.toasts.caughtNotice);
      this.callbacks.onResetHouseParts?.(house.id);
    }
    writeSaveData(this.save);
  }

  private openDaySummary(reason: DaySummaryInfo['reason']): void {
    if (reason === 'survived_night') {
      this.recordNightSurvived();
    }
    const nextHouse = this.getCurrentHouse();
    const nextName = this.getHouseDisplayName(nextHouse);
    const finaleReady = this.isFinaleUnlocked();
    this.daySummary = {
      completedDay: this.save.day,
      partsDeliveredToday: this.partsDeliveredToday,
      repairProgress: this.save.repairProgress,
      totalRepairStages: this.save.totalRepairStages,
      nextTargetLabel: finaleReady
        ? NAMES.finale.objective
        : this.isHouseUnlocked(nextHouse.id)
          ? nextName
          : `${nextName} (Locked, more to come)`,
      reason,
      alarmsTriggeredToday: this.alarmsTriggeredToday,
    };
    this.state = 'DaySummary';
    this.fadeTarget = 0;
  }

  public update(dt: number, playerPos: Vec3Like, indoor: boolean): void {
    // Screen fade smoothing
    if (Math.abs(this.fadeAlpha - this.fadeTarget) > 0.005) {
      const rate = 1 / Math.max(0.15, GAME_CONFIG.time.transitionFadeSec);
      this.fadeAlpha =
        this.fadeAlpha < this.fadeTarget
          ? Math.min(this.fadeTarget, this.fadeAlpha + dt * rate)
          : Math.max(this.fadeTarget, this.fadeAlpha - dt * rate);
    }

    if (this.duskPulseTimer > 0) {
      this.duskPulseTimer = Math.max(0, this.duskPulseTimer - dt);
    }

    if (this.introActive) {
      this.introTimer -= dt;
      if (this.introTimer <= 0) {
        this.dismissIntro();
      }
    }

    if (this.state === 'MainMenu' || this.state === 'Paused' || this.state === 'DaySummary') {
      return;
    }

    // Track real run time played
    this.getRunStats().timePlayedSec += dt;
    this.statsSaveAccum += dt;
    if (this.statsSaveAccum >= 15.0) {
      this.statsSaveAccum = 0;
      writeSaveData(this.save);
    }

    // Handle CAUGHT transition sequence -> respawn at last finale checkpoint, Story Assist checkpoint, or Hub on next day
    if (this.state === 'Caught') {
      this.caughtTimer -= dt;
      if (this.caughtTimer <= 0) {
        if (this.save.finaleState?.active) {
          this.setPhaseAndState('dusk', 'Finale');
          this.fadeAlpha = 1;
          this.fadeTarget = 0;
          writeSaveData(this.save);
          this.callbacks.onRespawnFinaleCheckpoint?.(this.save.finaleState.checkpointIndex);
          return;
        }
        if (this.isStoryAssist()) {
          // Story Assist: return to hub/last checkpoint without losing carried parts or advancing day penalty
          this.duskPulseTimer = 0;
          this.dayRemainingSec = Math.max(this.dayRemainingSec, GAME_CONFIG.time.duskLengthSec + 90);
          this.setPhaseAndState('day', 'Hub');
          this.fadeAlpha = 1;
          this.fadeTarget = 0;
          writeSaveData(this.save);
          this.callbacks.onRespawnAtHub?.(false);
          return;
        }
        this.save.day += 1;
        this.save.house5LearnedState = {
          day: this.save.day,
          learnedSpots: [],
          learnedRoutes: [],
        };
        this.partsDeliveredToday = 0;
        this.alarmsTriggeredToday = 0;
        this.leftHubToday = false;
        this.houseCreatureWoken = false;
        this.dayRemainingSec = this.getDayLengthSecForCurrentHouse();
        this.nightRemainingSec = GAME_CONFIG.time.nightLengthSec;
        this.duskPulseTimer = 0;
        this.setPhaseAndState('day', 'Hub');
        this.fadeAlpha = 1;
        this.fadeTarget = 0;
        writeSaveData(this.save);
        this.callbacks.onRespawnAtHub?.(true);
      }
      return;
    }

    // In Finale state, sky & progression are driven by climb altitude & checkpoints (no normal day/night clock)
    if (this.state === 'Finale') {
      this.inSafeZone = false;
      return;
    }

    // In Free Roam, stay permanently in peaceful daylight
    if (this.save.freeRoam) {
      this.timeOfDay = 'day';
      this.inSafeZone = this.isInSafeZone(playerPos, indoor);
      this.state = this.inSafeZone ? 'Hub' : 'Day';
      return;
    }

    const nowSafe = this.isInSafeZone(playerPos, indoor);
    const enteredSafeThisFrame = nowSafe && !this.inSafeZone;
    this.inSafeZone = nowSafe;
    if (!nowSafe) {
      this.leftHubToday = true;
    }

    // Reaching hub safe zone during Night (or returning after being out during Dusk) ends the day safely
    if (this.state === 'Night' && nowSafe) {
      this.callbacks.onToast?.(NAMES.toasts.safeAtHub);
      this.openDaySummary('survived_night');
      return;
    }
    if (this.state === 'Dusk' && enteredSafeThisFrame && this.leftHubToday && this.save.carriedParts.length === 0) {
      this.callbacks.onToast?.(NAMES.toasts.safeAtHub);
      this.openDaySummary('returned_dusk');
      return;
    }

    // Transition between Hub and Day while daytime
    if (this.timeOfDay === 'day') {
      if (nowSafe && this.state === 'Day') {
        this.state = 'Hub';
      } else if (!nowSafe && this.state === 'Hub') {
        this.state = 'Day';
      }
    }

    // Advance real-time clock scaled by Dev timeSpeed (harsher dusk drain if house creature was woken)
    const scaledDt = dt * this.timeSpeed;
    if (this.state === 'Hub' || this.state === 'Day') {
      const dayRate = this.houseCreatureWoken ? 1.25 : 1.0;
      this.dayRemainingSec = Math.max(0, this.dayRemainingSec - scaledDt * dayRate);
      if (this.dayRemainingSec <= GAME_CONFIG.time.duskLengthSec) {
        this.enterDusk();
      }
    } else if (this.state === 'Dusk') {
      const duskRate = this.houseCreatureWoken ? 1.45 : 1.0;
      this.dayRemainingSec = Math.max(0, this.dayRemainingSec - scaledDt * duskRate);
      if (this.dayRemainingSec <= 0) {
        this.nightRemainingSec = GAME_CONFIG.time.nightLengthSec;
        this.enterNight();
      }
    } else if (this.state === 'Night') {
      this.nightRemainingSec = Math.max(0, this.nightRemainingSec - scaledDt);
      if (this.nightRemainingSec <= 0) {
        this.triggerCaught(playerPos);
      }
    }
  }

  public getObjectiveText(indoor: boolean): string {
    if (this.save.freeRoam) {
      return 'Free Roam — explore Tsukimidai and gather notes';
    }
    if (this.state === 'Finale' || this.isFinaleReadyToStart()) {
      return NAMES.finale.objective;
    }
    if (this.state === 'Night' || this.state === 'Dusk') {
      return 'Get back to the hill';
    }
    if (this.isFinaleUnlocked()) {
      return this.inSafeZone ? 'Wait until dusk at the hill shrine' : 'Return to the hill at dusk';
    }
    const house = this.getCurrentHouse();
    const houseName = this.getHouseDisplayName(house);
    const delivered = this.getDeliveredIdsForHouse(house.id).length;
    const carried = this.save.carriedParts.length;
    const totalFound = delivered + carried;

    if (!this.isHouseUnlocked(house.id)) {
      return carried > 0 ? 'Return to the hill' : `${houseName} (Locked, more to come)`;
    }
    if (carried > 0 && totalFound >= house.partCount) {
      return 'Return to the hill';
    }
    if (indoor || totalFound > 0) {
      if (totalFound >= house.partCount) return 'Return to the hill';
      return `Find the parts (${totalFound}/${house.partCount})`;
    }
    return `Go to ${houseName}`;
  }

  public getWaypointTarget(): WaypointTarget {
    if (this.state === 'Finale' || this.isFinaleReadyToStart()) {
      return {
        kind: 'hub',
        id: 'urayama_summit',
        label: 'Summit Tree',
        x: -2.0,
        z: -68.2,
      };
    }
    const hub = GAME_CONFIG.hub.shrineCenter;
    const house = this.getCurrentHouse();
    const delivered = this.getDeliveredIdsForHouse(house.id).length;
    const carried = this.save.carriedParts.length;
    const mustReturnToHub =
      this.isFinaleUnlocked() ||
      this.state === 'Dusk' ||
      this.state === 'Night' ||
      (carried > 0 && delivered + carried >= house.partCount);

    if (mustReturnToHub) {
      return {
        kind: 'hub',
        id: 'urayama_hub',
        label: NAMES.hubShrine,
        x: hub.x,
        z: hub.z,
      };
    }
    return {
      kind: 'house',
      id: house.id,
      label: this.getHouseDisplayName(house),
      x: house.doorPos.x,
      z: house.doorPos.z,
    };
  }

  public getSnapshot(indoor: boolean): GameLoopSnapshot {
    const house = this.getCurrentHouse();
    const deliveredCount = this.getDeliveredIdsForHouse(house.id).length;
    const carriedForCurrentHouse = Math.min(
      Math.max(0, house.partCount - deliveredCount),
      this.getCarriedCountForHouse(house)
    );
    const nightUrgency01 =
      this.state === 'Night' && !this.inSafeZone
        ? Math.max(0, Math.min(1, 1 - this.nightRemainingSec / GAME_CONFIG.time.nightLengthSec))
        : 0;
    const duskPulse01 =
      this.duskPulseTimer > 0 ? Math.min(1, this.duskPulseTimer / 4.5) : 0;
    const caughtFlash01 =
      this.state === 'Caught' ? Math.min(1, this.caughtTimer / GAME_CONFIG.time.caughtFlashSec) : 0;

    return {
      state: this.state,
      timeOfDay: this.timeOfDay,
      day: this.save.day,
      timeRemainingSec: this.state === 'Night' ? this.nightRemainingSec : this.dayRemainingSec,
      nightCountdownSec: this.nightRemainingSec,
      nightUrgency01,
      timeSpeed: this.timeSpeed,
      inSafeZone: this.inSafeZone,
      houseIndex: this.save.houseIndex,
      currentHouse: house,
      carriedCount: this.save.carriedParts.length,
      carriedForCurrentHouse,
      deliveredForCurrentHouse: deliveredCount,
      housePartGoal: house.partCount,
      repairProgress: this.save.repairProgress,
      totalRepairStages: this.save.totalRepairStages,
      objectiveText: this.getObjectiveText(indoor),
      waypoint: this.getWaypointTarget(),
      duskPulse01,
      caughtFlash01,
      screenFade01: this.fadeAlpha,
      introActive: this.introActive,
      daySummary: this.daySummary,
      hasSave: this.hasExistingSave(),
      storyAssist: this.isStoryAssist(),
      newGamePlus: this.isNewGamePlus(),
      freeRoam: this.isFreeRoam(),
      finaleActive: this.state === 'Finale',
      finaleCheckpointIndex: this.getFinaleState().checkpointIndex,
      finaleReadyToStart: this.isFinaleReadyToStart(),
    };
  }
}
