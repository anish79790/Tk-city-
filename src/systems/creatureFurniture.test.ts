import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { Creature, CreatureUpdateContext } from './creature';
import { BuildingNavGrid } from './navGrid';
import {
  ALL_FURNITURE_MONSTER_TYPES,
  FURNITURE_MONSTER_RULES,
  FurnitureMonsterType,
} from './furnitureMonsterLogic';

function makeContext(
  overrides: Partial<CreatureUpdateContext> = {}
): CreatureUpdateContext {
  return {
    dt: 0.05,
    elapsed: 10,
    timeOfDay: 'night',
    difficulty: 'normal',
    storyAssist: false,
    newGamePlus: false,
    playerPos: new THREE.Vector3(0, 0.25, 0.4),
    playerEyePos: new THREE.Vector3(0, 1.55, 0.4),
    playerIndoor: true,
    playerInSafeZone: false,
    playerInDarkness: false,
    playerTorchOn: true,
    playerHiding: {
      active: false,
      transitioning: false,
      spotId: null,
      label: '',
      maskKind: 'slats',
      holdingBreath: false,
      breath01: 1,
      breathExhausted: false,
    },
    sightBlockers: [],
    getFloorHeight: () => 0.25,
    ...overrides,
  };
}

function spawnMonster(type: FurnitureMonsterType, x = 0, z = 0): Creature {
  const c = new Creature({
    id: `test_${type}`,
    label: type,
    furnitureType: type,
    role: 'house_sleeper',
    indoor: true,
    spawnPos: { x, y: 0.25, z },
    spawnYaw: 0,
    initialState: 'Sleeping',
  });
  c.setActive(true);
  return c;
}

test('State 1: Dormant furniture ignores calm walking and close proximity at night', () => {
  for (const type of ALL_FURNITURE_MONSTER_TYPES) {
    const monster = spawnMonster(type, 2.0, 2.0);
    // Player walks right next to dormant furniture (radius 5.0m <= 5.2m trigger threshold)
    monster.onNoiseEvent(
      { position: { x: 2.3, y: 0.25, z: 2.3 }, radius: 5.0, source: 'step_walk', indoor: true },
      'normal'
    );
    assert.equal(monster.getState(), 'Sleeping', `${type} should stay dormant on calm walk`);
    assert.equal(monster.isWakeWarningActive(), false);

    // Update several seconds with player standing right in front of it during night
    for (let i = 0; i < 40; i++) {
      monster.update(
        makeContext({
          dt: 0.05,
          elapsed: i * 0.05,
          timeOfDay: 'night',
          playerPos: new THREE.Vector3(2.0, 0.25, 2.6),
          playerEyePos: new THREE.Vector3(2.0, 1.55, 2.6),
        })
      );
    }
    assert.equal(monster.getState(), 'Sleeping', `${type} must stay completely dormant until disturbed`);
    monster.dispose();
  }
});

test('State 2A: Loud noise triggers 0.5s warning rattle then transforms into chase/seeking', () => {
  const monster = spawnMonster('washing_machine', 0, 0);
  let wokeCallbackFired = false;

  // Player jumps 4m away (noise radius 8.5m > 5.2m threshold)
  monster.onNoiseEvent(
    { position: { x: 0, y: 0.25, z: 4.0 }, radius: 8.5, source: 'jump', indoor: true },
    'normal',
    () => {
      wokeCallbackFired = true;
    }
  );

  // Immediately after loud noise: enters 0.5s warning rattle window, stationary at spawn
  assert.equal(monster.isWakeWarningActive(), true);
  assert.equal(monster.position.z, 0);
  assert.equal(wokeCallbackFired, true);

  // Advance 0.3s (6 * 0.05s) — still rattling in place (0.5s warning has not expired yet)
  for (let i = 0; i < 6; i++) {
    monster.update(
      makeContext({
        dt: 0.05,
        elapsed: i * 0.05,
        playerPos: new THREE.Vector3(0, 0.25, 4.0),
        playerEyePos: new THREE.Vector3(0, 1.55, 4.0),
      })
    );
  }
  assert.equal(monster.isWakeWarningActive(), true);
  assert.equal(monster.position.z, 0, 'Monster must stay stationary while rattling for 0.5s warning');

  // Advance another 0.45s past the 0.5s warning -> transforms and charges toward the noise source!
  for (let i = 0; i < 9; i++) {
    monster.update(
      makeContext({
        dt: 0.05,
        elapsed: 0.3 + i * 0.05,
        playerPos: new THREE.Vector3(0, 0.25, 4.0),
        playerEyePos: new THREE.Vector3(0, 1.55, 4.0),
      })
    );
  }
  assert.equal(monster.isWakeWarningActive(), false);
  assert.ok(monster.position.z > 0.15, 'Monster must actively move toward noise source after 0.5s transform');
  assert.ok(
    monster.getState() === 'Chasing' || monster.getState() === 'Investigating',
    `expected Chasing or Investigating after 0.5s transform, got ${monster.getState()}`
  );
  monster.dispose();
});

test('State 2B: Last-Item Collective Awakening wakes all 5 dormant monsters into Chasing', () => {
  const monsters = ALL_FURNITURE_MONSTER_TYPES.map((t, idx) =>
    spawnMonster(t, idx * 2.5, 0)
  );
  const playerPos = new THREE.Vector3(5, 0.25, 6);

  monsters.forEach((m, idx) => {
    m.triggerLastItemAwakening(playerPos, idx * 0.05);
    assert.equal(m.isWakeWarningActive(), true);
  });

  // Advance 1.0s (20 * 0.05s) so all staggered 0.5s warnings finish and transform
  for (let step = 0; step < 20; step++) {
    for (const m of monsters) {
      m.update(
        makeContext({
          dt: 0.05,
          elapsed: step * 0.05,
          playerPos,
          playerEyePos: new THREE.Vector3(5, 1.55, 6),
        })
      );
    }
  }

  for (const m of monsters) {
    assert.equal(
      m.getState(),
      'Chasing',
      `${m.getFurnitureType()} should be Chasing after Last-Item Collective Awakening`
    );
    m.dispose();
  }
});

test('State 4: Hiding transitions monster into 60s Searching and then back to Dormant Sleeping', () => {
  const monster = spawnMonster('old_tv', 0, 0);
  monster.forceState('Chasing', new THREE.Vector3(0, 0.25, 3));

  // Sight blocker wall between player and monster while player hides inside a closet
  const wallBlocker = {
    minX: -10,
    maxX: 10,
    minY: 0,
    maxY: 4,
    minZ: 1.5,
    maxZ: 2.0,
  };
  const hidingCtx = (elapsed: number) =>
    makeContext({
      dt: 0.05,
      elapsed,
      playerPos: new THREE.Vector3(0, 0.25, 8.0),
      playerEyePos: new THREE.Vector3(0, 1.25, 8.0),
      playerHiding: {
        active: true,
        transitioning: false,
        spotId: 'closet_1',
        label: 'Closet',
        maskKind: 'slats',
        holdingBreath: true,
        breath01: 0.9,
        breathExhausted: false,
      },
      sightBlockers: [wallBlocker],
    });

  // Lose LOS -> should enter Searching after grace window (~2.5s = 50 steps of 0.05s)
  let t = 0;
  for (let i = 0; i < 70; i++) {
    t += 0.05;
    monster.update(hidingCtx(t));
  }
  assert.equal(monster.getState(), 'Searching', 'Monster should enter Searching when player hides');

  // After 30s of silent hiding (600 steps), should STILL be Searching (60s search duration!)
  for (let i = 0; i < 600; i++) {
    t += 0.05;
    monster.update(hidingCtx(t));
  }
  assert.equal(
    monster.getState(),
    'Searching',
    `Monster should still be searching at 30s (needs full ${FURNITURE_MONSTER_RULES.searchDurationSec}s)`
  );

  // Advance another 55s (1100 steps -> total > 60s search + return home) -> must return to Dormant Sleeping
  for (let i = 0; i < 1100; i++) {
    t += 0.05;
    monster.update(hidingCtx(t));
  }
  assert.equal(
    monster.getState(),
    'Sleeping',
    'Monster should return to dormant Sleeping after 60s silent search'
  );
  monster.dispose();
});

test('Multi-floor stair climbing: Cursed Blue Mascot climbs from 1F to 2F without snapping back down and opens closed doors', () => {
  const mascot = spawnMonster('doraemon_mascot', 5.95, 5.65);
  assert.equal(mascot.getFurnitureType(), 'doraemon_mascot');

  // Build a real 2-floor BuildingNavGrid connected by a staircase portal (1F y=0.25 <-> 2F y=3.35)
  const navGrid = new BuildingNavGrid({
    bounds: { minX: 0, maxX: 10, minZ: 0, maxZ: 10 },
    y1F: 0.25,
    y2F: 3.35,
    floorRects: [
      { id: '1f_main', floor: '1F', minX: 0.5, maxX: 9.5, minZ: 0.5, maxZ: 9.5 },
      { id: '2f_main', floor: '2F', minX: 0.5, maxX: 9.5, minZ: 0.5, maxZ: 9.5 },
    ],
    staticColliders: [],
    stairLink: {
      bottom: { x: 6.0, z: 3.0 },
      top: { x: 6.0, z: 7.0 },
      width: 1.0,
    },
  });

  // Simulate player upstairs on 2F (y=3.35) triggering noise!
  const upstairsPlayer = new THREE.Vector3(2.2, 3.35, 7.2);
  mascot.forceState('Chasing', upstairsPlayer);

  let doorOpenCalls = 0;
  // Simulate floor height function that aggressively snaps anything below y=1.95 to 1F=0.25 (just like real houses!)
  const realHouseFloorHeight = (_x: number, currentY: number, _z: number) =>
    currentY >= 1.95 ? 3.35 : 0.25;

  let t = 0;
  for (let i = 0; i < 160; i++) {
    t += 0.05;
    mascot.update(
      makeContext({
        dt: 0.05,
        elapsed: t,
        playerPos: upstairsPlayer,
        playerEyePos: new THREE.Vector3(upstairsPlayer.x, upstairsPlayer.y + 1.3, upstairsPlayer.z),
        navGrid,
        getFloorHeight: realHouseFloorHeight,
        openDoorNear: () => {
          doorOpenCalls++;
          return true;
        },
      })
    );
  }

  assert.ok(
    mascot.position.y >= 3.2,
    `Monster should successfully climb stairs onto 2F (y >= 3.2), got y=${mascot.position.y.toFixed(2)}`
  );
  assert.ok(
    Math.hypot(mascot.position.x - upstairsPlayer.x, mascot.position.z - upstairsPlayer.z) < 2.2,
    `Monster should reach the upstairs room target, got dist=${Math.hypot(
      mascot.position.x - upstairsPlayer.x,
      mascot.position.z - upstairsPlayer.z
    ).toFixed(2)}`
  );
  assert.ok(doorOpenCalls > 0, 'Monster should proactively open closed doors along its path');
  mascot.dispose();
});

