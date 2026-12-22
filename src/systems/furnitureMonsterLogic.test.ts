import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ALL_FURNITURE_MONSTER_TYPES,
  archetypeToFurnitureMonster,
  computeFurnitureMotionSample,
  FURNITURE_MONSTER_PROFILES,
  FURNITURE_MONSTER_RULES,
  shouldNoiseTriggerDormantMonster,
  shouldTriggerLastItemAwakening,
} from './furnitureMonsterLogic';

test('all 5 haunted household furniture monster profiles are defined with distinct attributes', () => {
  assert.equal(ALL_FURNITURE_MONSTER_TYPES.length, 5);
  const washer = FURNITURE_MONSTER_PROFILES.washing_machine;
  const fridge = FURNITURE_MONSTER_PROFILES.refrigerator;
  const vacuum = FURNITURE_MONSTER_PROFILES.vacuum_cleaner;
  const tv = FURNITURE_MONSTER_PROFILES.old_tv;
  const umbrella = FURNITURE_MONSTER_PROFILES.haunted_umbrella;

  // Heavy chargers have charge bonus and heavy stomps
  assert.ok(washer.chargeBonusSpeed > 0);
  assert.ok(fridge.chargeBonusSpeed > 0);
  assert.equal(washer.moveSfx, 'monster_stomp_heavy');
  assert.equal(fridge.moveSfx, 'monster_stomp_heavy');

  // Vacuum is fastest crawler with sharpest narrow-corridor turning
  assert.ok(vacuum.chaseSpeed > washer.chaseSpeed);
  assert.ok(vacuum.chaseSpeed > fridge.chaseSpeed);
  assert.ok(vacuum.turnLambda >= 20);
  assert.equal(vacuum.moveSfx, 'monster_vacuum_scurry');

  // Old TV has erratic lateral sway and electrical buzz SFX
  assert.ok(tv.erraticSwayAmp > 0.4);
  assert.equal(tv.moveSfx, 'monster_tv_buzz');

  // Haunted Umbrella hops and has extended tongue reach
  assert.ok(umbrella.hopPeriodSec > 0);
  assert.ok(umbrella.hopHeightM > 0.5);
  assert.ok(umbrella.extraGrabReachM >= 0.4);
  assert.equal(umbrella.moveSfx, 'monster_umbrella_hop');
});

test('State 1 & 2A: calm walking and crouching never wake dormant furniture, but running/jumping/dropping items do', () => {
  // Crouch (2.0m) right next to furniture -> silent, does NOT trigger
  assert.equal(
    shouldNoiseTriggerDormantMonster({
      noiseRadiusM: 2.0,
      distanceM: 0.4,
      hearingMultiplier: 1.2,
    }),
    false
  );

  // Normal walking (5.0m) right next to furniture -> below 5.2m trigger threshold, stays 100% dormant
  assert.equal(
    shouldNoiseTriggerDormantMonster({
      noiseRadiusM: 5.0,
      distanceM: 0.5,
      hearingMultiplier: 1.2,
    }),
    false
  );

  // Running (11.0m), Jumping (8.5m), Dropping/knocking object (9.5m) -> triggers warning!
  assert.equal(
    shouldNoiseTriggerDormantMonster({
      noiseRadiusM: 11.0,
      distanceM: 8.0,
      hearingMultiplier: 1.0,
    }),
    true
  );
  assert.equal(
    shouldNoiseTriggerDormantMonster({
      noiseRadiusM: 8.5,
      distanceM: 6.0,
      hearingMultiplier: 1.0,
    }),
    true
  );
  assert.equal(
    shouldNoiseTriggerDormantMonster({
      noiseRadiusM: 9.5,
      distanceM: 10.0,
      hearingMultiplier: 1.0,
    }),
    true
  );

  // Far away noise outside hearing range -> does NOT trigger
  assert.equal(
    shouldNoiseTriggerDormantMonster({
      noiseRadiusM: 8.5,
      distanceM: 40.0,
      hearingMultiplier: 1.0,
    }),
    false
  );
});

test('State 2B: last collectible item trigger fires strictly when 1 item remains', () => {
  // House 1 (3 parts): triggers at 2/3 collected
  assert.equal(shouldTriggerLastItemAwakening(0, 3), false);
  assert.equal(shouldTriggerLastItemAwakening(1, 3), false);
  assert.equal(shouldTriggerLastItemAwakening(2, 3), true);
  assert.equal(shouldTriggerLastItemAwakening(3, 3), false);

  // House 2 (4 parts): triggers at 3/4
  assert.equal(shouldTriggerLastItemAwakening(3, 4), true);

  // House 6 (8 parts): triggers at 7/8
  assert.equal(shouldTriggerLastItemAwakening(6, 8), false);
  assert.equal(shouldTriggerLastItemAwakening(7, 8), true);
});

test('State 3 & 4: warning duration is 0.5s, search duration is 60s, and locomotion profiles behave uniquely', () => {
  assert.equal(FURNITURE_MONSTER_RULES.warningDurationSec, 0.5);
  assert.equal(FURNITURE_MONSTER_RULES.searchDurationSec, 60.0);

  // Washing machine builds straight-line charge speed
  const washerStart = computeFurnitureMotionSample({
    profile: FURNITURE_MONSTER_PROFILES.washing_machine,
    baseSpeedMps: 2.8,
    isChasing: true,
    elapsedSec: 1.0,
    prevElapsedSec: 0.98,
    straightChargeSec: 0,
  });
  const washerCharged = computeFurnitureMotionSample({
    profile: FURNITURE_MONSTER_PROFILES.washing_machine,
    baseSpeedMps: 2.8,
    isChasing: true,
    elapsedSec: 3.5,
    prevElapsedSec: 3.48,
    straightChargeSec: 2.5,
  });
  assert.ok(washerCharged.speedMps > washerStart.speedMps + 0.45);

  // Haunted Umbrella lifts off the floor during mid-hop and triggers landing
  const period = FURNITURE_MONSTER_PROFILES.haunted_umbrella.hopPeriodSec;
  const midHop = computeFurnitureMotionSample({
    profile: FURNITURE_MONSTER_PROFILES.haunted_umbrella,
    baseSpeedMps: 3.15,
    isChasing: true,
    elapsedSec: period * 0.61,
    prevElapsedSec: period * 0.59,
    straightChargeSec: 1.0,
  });
  assert.ok(midHop.hopOffsetY > 0.6);
  assert.ok(midHop.speedMps > 3.8);

  const landSample = computeFurnitureMotionSample({
    profile: FURNITURE_MONSTER_PROFILES.haunted_umbrella,
    baseSpeedMps: 3.15,
    isChasing: true,
    elapsedSec: period * 0.97,
    prevElapsedSec: period * 0.94,
    straightChargeSec: 1.0,
  });
  assert.equal(landSample.justLanded, true);

  // Old Box TV exhibits non-zero erratic lateral sway
  const tvSample = computeFurnitureMotionSample({
    profile: FURNITURE_MONSTER_PROFILES.old_tv,
    baseSpeedMps: 3.15,
    isChasing: true,
    elapsedSec: 0.35,
    prevElapsedSec: 0.33,
    straightChargeSec: 0.5,
  });
  assert.ok(Math.abs(tvSample.lateralSwayMps) > 0.05);
});

test('all legacy archetype IDs map cleanly to haunted furniture monsters', () => {
  assert.equal(archetypeToFurnitureMonster('generic'), 'washing_machine');
  assert.equal(archetypeToFurnitureMonster('hostess'), 'haunted_umbrella');
  assert.equal(archetypeToFurnitureMonster('crooner'), 'old_tv');
  assert.equal(archetypeToFurnitureMonster('collector'), 'refrigerator');
  assert.equal(archetypeToFurnitureMonster('perfectionist'), 'vacuum_cleaner');
  assert.equal(archetypeToFurnitureMonster('finale_boss'), 'refrigerator');
});
