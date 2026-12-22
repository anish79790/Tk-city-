import type { CreatureArchetypeId } from '../config/gameConfig';

export type FurnitureMonsterType =
  | 'doraemon_mascot'
  | 'washing_machine'
  | 'refrigerator'
  | 'vacuum_cleaner'
  | 'old_tv'
  | 'haunted_umbrella';

export const ALL_FURNITURE_MONSTER_TYPES: readonly FurnitureMonsterType[] = [
  'washing_machine',
  'refrigerator',
  'vacuum_cleaner',
  'old_tv',
  'haunted_umbrella',
] as const;

export const ALL_HORROR_MONSTER_TYPES: readonly FurnitureMonsterType[] = [
  'doraemon_mascot',
  ...ALL_FURNITURE_MONSTER_TYPES,
] as const;

export interface FurnitureMonsterProfile {
  readonly type: FurnitureMonsterType;
  readonly displayName: string;
  readonly dormantName: string;
  readonly roomHint: string;
  /** Base walk/investigate speed (m/s) */
  readonly walkSpeed: number;
  /** Base search wander speed (m/s) */
  readonly searchSpeed: number;
  /** Base chase speed (m/s) */
  readonly chaseSpeed: number;
  /** Max straight-line charge bonus speed (m/s) for heavy chargers (Washer, Fridge) */
  readonly chargeBonusSpeed: number;
  /** Yaw turn responsiveness (higher = tighter narrow-corridor turning, e.g. Vacuum) */
  readonly turnLambda: number;
  /** Lateral erratic zig-zag amplitude (m/s) for Old Box TV */
  readonly erraticSwayAmp: number;
  /** Hop cycle duration (sec) for Haunted Umbrella (0 = non-hopper) */
  readonly hopPeriodSec: number;
  /** Peak vertical hop height (m) for Haunted Umbrella */
  readonly hopHeightM: number;
  /** Extra grab reach (m) for Haunted Umbrella's long tongue */
  readonly extraGrabReachM: number;
  /** Hearing sensitivity multiplier */
  readonly hearingMult: number;
  /** Vision range (m) once awakened */
  readonly visionRangeM: number;
  /** Vision cone angle (deg) once awakened */
  readonly visionConeDeg: number;
  /** Approximate eye height (m) once awakened */
  readonly eyeHeightM: number;
  /** Footstep / movement SFX tag */
  readonly moveSfx:
    | 'monster_stomp_heavy'
    | 'monster_vacuum_scurry'
    | 'monster_tv_buzz'
    | 'monster_umbrella_hop';
  /** Stride length between movement SFX pulses */
  readonly strideLenM: number;
}

/**
 * Core Haunted Household Furniture Monster constants matching the design specification:
 * - Trigger Threshold: calm walking (5.0 m) & crouching (2.0 m) do NOT wake dormant furniture;
 *   running (11 m), jumping (8.5 m), dropping/knocking objects (9–12 m), slamming doors (9 m) DO.
 * - Warning Vibration: 0.5 s metal/creepy rattle before instant smoke/glow transformation.
 * - Searching Duration: 60 seconds (1 minute) wandering & searching before returning to normal furniture sleep.
 */
export const FURNITURE_MONSTER_RULES = {
  /** Noise radius must strictly exceed this value (m) to wake dormant furniture */
  noiseTriggerThresholdM: 5.2,
  /** Warning vibration + creepy rattle duration before transforming into Monster Chase Form */
  warningDurationSec: 0.5,
  /** Transformation smoke/spectral glow burst visual duration */
  transformBurstDurationSec: 1.15,
  /** Full 1-minute (60 s) room-to-room searching window before calming down & re-dormant */
  searchDurationSec: 60.0,
  /** Brief grace period after losing LOS before switching from Chasing to Searching */
  loseSightGraceSec: 2.2,
  /** How long Last-Item Awakening grants direct player-location lock (sec) before relying on LOS/search */
  lastItemOmniscienceSec: 18.0,
  /** Minimum noise hearing radius floor once triggered */
  minTriggerHearingRangeM: 12.0,
} as const;

export const FURNITURE_MONSTER_PROFILES: Record<FurnitureMonsterType, FurnitureMonsterProfile> = {
  doraemon_mascot: {
    type: 'doraemon_mascot',
    displayName: 'Cursed Blue Mascot',
    dormantName: 'Dusty Mascot Doll',
    roomHint: 'Nobita Room / Hallway',
    walkSpeed: 2.05,
    searchSpeed: 1.82,
    chaseSpeed: 3.18,
    chargeBonusSpeed: 0.34,
    turnLambda: 13.5,
    erraticSwayAmp: 0,
    hopPeriodSec: 0,
    hopHeightM: 0,
    extraGrabReachM: 0.22,
    hearingMult: 1.15,
    visionRangeM: 13.8,
    visionConeDeg: 86,
    eyeHeightM: 1.48,
    moveSfx: 'monster_stomp_heavy',
    strideLenM: 0.80,
  },
  washing_machine: {
    type: 'washing_machine',
    displayName: 'Washing Machine Monster',
    dormantName: 'Washing Machine',
    roomHint: 'Laundry / Washroom',
    walkSpeed: 1.85,
    searchSpeed: 1.55,
    chaseSpeed: 2.8,
    chargeBonusSpeed: 0.55, // Heavy roaring straight-line charge up to 3.35 m/s
    turnLambda: 7.5,
    erraticSwayAmp: 0,
    hopPeriodSec: 0,
    hopHeightM: 0,
    extraGrabReachM: 0.12,
    hearingMult: 1.05,
    visionRangeM: 12.5,
    visionConeDeg: 78,
    eyeHeightM: 1.05,
    moveSfx: 'monster_stomp_heavy',
    strideLenM: 0.92,
  },
  refrigerator: {
    type: 'refrigerator',
    displayName: 'Refrigerator Monster',
    dormantName: 'Refrigerator',
    roomHint: 'Kitchen / Hallway',
    walkSpeed: 1.72,
    searchSpeed: 1.48,
    chaseSpeed: 2.7,
    chargeBonusSpeed: 0.52, // Towering heavy juggernaut charge up to 3.22 m/s
    turnLambda: 6.8,
    erraticSwayAmp: 0,
    hopPeriodSec: 0,
    hopHeightM: 0,
    extraGrabReachM: 0.18,
    hearingMult: 1.0,
    visionRangeM: 14.0,
    visionConeDeg: 86,
    eyeHeightM: 1.62,
    moveSfx: 'monster_stomp_heavy',
    strideLenM: 1.02,
  },
  vacuum_cleaner: {
    type: 'vacuum_cleaner',
    displayName: 'Vacuum Cleaner Monster',
    dormantName: 'Vacuum Cleaner',
    roomHint: 'Cupboard / Corner',
    walkSpeed: 2.55,
    searchSpeed: 2.2,
    chaseSpeed: 3.55, // Fast crawling quadruped (< player sprint 3.85 m/s)
    chargeBonusSpeed: 0,
    turnLambda: 22.0, // Ultra-sharp turning in narrow corridors!
    erraticSwayAmp: 0,
    hopPeriodSec: 0,
    hopHeightM: 0,
    extraGrabReachM: 0.15,
    hearingMult: 1.2,
    visionRangeM: 12.0,
    visionConeDeg: 82,
    eyeHeightM: 0.68,
    moveSfx: 'monster_vacuum_scurry',
    strideLenM: 0.62,
  },
  old_tv: {
    type: 'old_tv',
    displayName: 'Old Box TV Monster',
    dormantName: 'Old Box TV',
    roomHint: 'Living Room',
    walkSpeed: 2.15,
    searchSpeed: 1.8,
    chaseSpeed: 3.15, // Unsteady erratic lurching chase
    chargeBonusSpeed: 0,
    turnLambda: 11.5,
    erraticSwayAmp: 0.65, // Lateral zig-zag instability + speed surges
    hopPeriodSec: 0,
    hopHeightM: 0,
    extraGrabReachM: 0.08,
    hearingMult: 1.15,
    visionRangeM: 13.0,
    visionConeDeg: 80,
    eyeHeightM: 1.12,
    moveSfx: 'monster_tv_buzz',
    strideLenM: 0.78,
  },
  haunted_umbrella: {
    type: 'haunted_umbrella',
    displayName: 'Haunted Umbrella Monster',
    dormantName: 'Closed Umbrella',
    roomHint: 'Doorway / Wall Corner',
    walkSpeed: 2.25,
    searchSpeed: 1.85,
    chaseSpeed: 3.15, // Average speed with explosive hopping long-jumps
    chargeBonusSpeed: 0,
    turnLambda: 13.5,
    erraticSwayAmp: 0,
    hopPeriodSec: 0.78, // 0.22s coil + 0.56s parabolic leap
    hopHeightM: 0.78,
    extraGrabReachM: 0.48, // Long curling crimson tongue reach!
    hearingMult: 1.1,
    visionRangeM: 13.5,
    visionConeDeg: 88,
    eyeHeightM: 1.28,
    moveSfx: 'monster_umbrella_hop',
    strideLenM: 1.25,
  },
};

/**
 * Maps legacy CreatureArchetypeId values cleanly to the 5 Haunted Household Furniture Monsters
 * so ZERO old mascot rigs remain anywhere in the game.
 */
export function archetypeToFurnitureMonster(
  archetypeId: CreatureArchetypeId
): FurnitureMonsterType {
  switch (archetypeId) {
    case 'generic':
      return 'washing_machine';
    case 'hostess':
      return 'haunted_umbrella';
    case 'crooner':
      return 'old_tv';
    case 'collector':
      return 'refrigerator';
    case 'perfectionist':
      return 'vacuum_cleaner';
    case 'finale_boss':
      return 'refrigerator';
    default:
      return 'washing_machine';
  }
}

/**
 * Pure check for State 2A (Noise Detection Activation):
 * Returns true ONLY when the noise radius strictly exceeds the trigger threshold
 * and the monster is within effective hearing distance.
 */
export function shouldNoiseTriggerDormantMonster(params: {
  noiseRadiusM: number;
  distanceM: number;
  hearingMultiplier: number;
  difficultyHearingMultiplier?: number;
  triggerThresholdM?: number;
}): boolean {
  const threshold = params.triggerThresholdM ?? FURNITURE_MONSTER_RULES.noiseTriggerThresholdM;
  if (params.noiseRadiusM <= threshold) return false;
  const diffMult = params.difficultyHearingMultiplier ?? 1.0;
  const effRange = Math.max(
    FURNITURE_MONSTER_RULES.minTriggerHearingRangeM,
    params.noiseRadiusM * params.hearingMultiplier * diffMult * 1.45
  );
  return params.distanceM <= effRange;
}

/**
 * Pure check for State 2B (Last Item Collectible Trigger):
 * Returns true when ONLY the LAST collectible item remains in the house (`totalForHouse - collectedCount === 1`).
 */
export function shouldTriggerLastItemAwakening(
  collectedCount: number,
  totalForHouse: number
): boolean {
  if (totalForHouse < 2) return false;
  return totalForHouse - collectedCount === 1;
}

export interface MonsterMotionSample {
  /** Effective forward speed (m/s) after charge / erratic / hop modulation */
  speedMps: number;
  /** Vertical hop offset above floor (m) */
  hopOffsetY: number;
  /** Lateral erratic sway offset speed (m/s) perpendicular to movement */
  lateralSwayMps: number;
  /** True on the exact frame a hopper lands (for clog thump SFX) */
  justLanded: boolean;
  /** Normalized hop phase 0..1 */
  hopPhase01: number;
}

/**
 * Computes per-monster unique locomotion modifiers (State 3):
 * - Washing Machine & Refrigerator: heavy straight-line charge acceleration
 * - Vacuum Cleaner: steady high-speed nimble scurry
 * - Old Box TV: unsteady erratic lurches + lateral zig-zag sway
 * - Haunted Umbrella: rhythmic coil -> high long-jump parabolic hop -> wooden clog landing
 */
export function computeFurnitureMotionSample(params: {
  profile: FurnitureMonsterProfile;
  baseSpeedMps: number;
  isChasing: boolean;
  elapsedSec: number;
  prevElapsedSec: number;
  straightChargeSec: number;
}): MonsterMotionSample {
  const { profile, baseSpeedMps, isChasing, elapsedSec, prevElapsedSec, straightChargeSec } = params;

  if (baseSpeedMps <= 0.05) {
    return {
      speedMps: 0,
      hopOffsetY: 0,
      lateralSwayMps: 0,
      justLanded: false,
      hopPhase01: 0,
    };
  }

  let speedMps = baseSpeedMps;
  let hopOffsetY = 0;
  let lateralSwayMps = 0;
  let justLanded = false;
  let hopPhase01 = 0;

  // 1. Heavy Charger momentum (Washing Machine & Refrigerator)
  if (isChasing && profile.chargeBonusSpeed > 0) {
    const ramp = Math.min(1, Math.max(0, straightChargeSec / 2.2));
    speedMps += profile.chargeBonusSpeed * ramp;
  }

  // 2. Old Box TV erratic unsteady surges & zig-zag wobble
  if (profile.erraticSwayAmp > 0) {
    const jitter = Math.sin(elapsedSec * 7.3) * 0.6 + Math.sin(elapsedSec * 15.1) * 0.4;
    const speedFactor = isChasing ? 1.0 + jitter * 0.24 : 1.0 + jitter * 0.12;
    speedMps = Math.max(0.4, speedMps * speedFactor);
    lateralSwayMps = Math.sin(elapsedSec * 5.2 + Math.cos(elapsedSec * 2.9)) * profile.erraticSwayAmp * (isChasing ? 1.0 : 0.4);
  }

  // 3. Haunted Umbrella long-jump hopping on single wooden clog
  if (profile.hopPeriodSec > 0) {
    const period = isChasing ? profile.hopPeriodSec : profile.hopPeriodSec * 1.25;
    const prevCycle = Math.floor(prevElapsedSec / period);
    const curCycle = Math.floor(elapsedSec / period);
    const u = (elapsedSec % period) / period;
    hopPhase01 = u;

    // 0.00..0.26 = crouch/coil on clog; 0.26..0.96 = parabolic long leap; 0.96..1.00 = impact settle
    const takeoffU = 0.26;
    const landU = 0.96;
    const prevU = (prevElapsedSec % period) / period;
    if (curCycle > prevCycle || (prevU < landU && u >= landU)) {
      justLanded = true;
    }

    if (u < takeoffU) {
      // Coiling down before spring launch
      speedMps = baseSpeedMps * 0.22;
      hopOffsetY = 0;
    } else if (u <= landU) {
      const airU = (u - takeoffU) / (landU - takeoffU); // 0..1
      hopOffsetY = Math.sin(airU * Math.PI) * profile.hopHeightM * (isChasing ? 1.0 : 0.62);
      // Explosive burst during forward leap so average speed equals baseSpeedMps
      speedMps = baseSpeedMps * (isChasing ? 1.42 : 1.22);
    } else {
      speedMps = baseSpeedMps * 0.3;
      hopOffsetY = 0;
    }
  }

  return {
    speedMps,
    hopOffsetY,
    lateralSwayMps,
    justLanded,
    hopPhase01,
  };
}
