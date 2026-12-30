import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createDefaultBtDecision,
  createMonsterChaseBehaviorTree,
  MonsterBtContext,
} from './monsterChaseTree';
import { GAME_CONFIG } from '../../config/gameConfig';

function makeBaseCtx(overrides: Partial<MonsterBtContext> = {}): MonsterBtContext {
  return {
    dt: 0.1,
    elapsed: 10,
    state: 'Sleeping',
    role: 'house_sleeper',
    indoor: true,
    canSeePlayer: false,
    playerHidden: false,
    playerInSafeZone: false,
    hasNoise: false,
    noiseUrgency: 0,
    noiseDist: 99,
    hasLastKnown: false,
    lastKnownPos: { x: 0, y: 0.25, z: 0 },
    playerPos: { x: 4, y: 0.25, z: 4 },
    playerVel: { x: 0, y: 0, z: 0 },
    creaturePos: { x: 2.25, y: 0.25, z: 5.55 },
    homePos: { x: 2.25, y: 0.25, z: 5.55 },
    distToHome: 0,
    isTraversingStairs: false,
    isStuck: false,
    searchRemaining: 0,
    alertPct: 0,
    chaseLeadSec: 0.42,
    chaseLeadMaxDist: 1.8,
    sightLostSec: 0,
    maxSightLostChaseSec: 5.0,
    out: createDefaultBtDecision('Sleeping'),
    ...overrides,
  };
}

test('H-IAAC BehaviorTree selects SightChase with velocity lead-intercept when player is visible and moving', () => {
  const runner = createMonsterChaseBehaviorTree('maximum', 0.85);
  const ctx = makeBaseCtx({
    state: 'Chasing',
    canSeePlayer: true,
    playerPos: { x: 5.0, y: 0.25, z: 5.0 },
    playerVel: { x: 4.0, y: 0, z: 0 },
    creaturePos: { x: 2.0, y: 0.25, z: 5.0 },
  });
  const res = runner.tick(ctx, 0.1);
  assert.equal(res, 'running');
  assert.equal(ctx.out.activeNode, 'SightChase');
  assert.equal(ctx.out.desiredState, 'Chasing');
  assert.ok(ctx.out.interceptTarget && ctx.out.interceptTarget.x > 5.5);
});

test('KeepStairFlight prevents interrupting active stair climb even if noise or stuck fires', () => {
  const runner = createMonsterChaseBehaviorTree('maximum', 0.85);
  const ctx = makeBaseCtx({
    state: 'Chasing',
    isTraversingStairs: true,
    isStuck: true,
    hasLastKnown: true,
    lastKnownPos: { x: 5.54, y: 3.35, z: 7.4 },
  });
  const res = runner.tick(ctx, 0.1);
  assert.equal(res, 'success');
  assert.equal(ctx.out.activeNode, 'KeepStairFlight');
  assert.equal(ctx.out.desiredState, 'Chasing');
  assert.equal(ctx.out.unstuckAction, 'none');
});

test('StuckRecovery triggers cooldown-gated unstuck action when stalled off stairs', () => {
  const runner = createMonsterChaseBehaviorTree('maximum', 0.85);
  const ctx = makeBaseCtx({
    state: 'Investigating',
    isStuck: true,
    hasNoise: true,
    noiseUrgency: 0.8,
    noiseDist: 4,
  });
  runner.tick(ctx, 0.1);
  assert.ok(ctx.out.activeNode.startsWith('StuckRecovery:'));
  assert.equal(ctx.out.unstuckAction, 'open_door');

  // Immediate second tick should respect cooldown and fall through to InvestigateNoise
  ctx.out = createDefaultBtDecision('Investigating');
  runner.tick(ctx, 0.1);
  assert.equal(ctx.out.activeNode, 'InvestigateNoise');
});

test('House 1 monster spawn matches C4 Smile cutscene spot and clears staircase collider', () => {
  const sp = GAME_CONFIG.creature.house1FurnitureSpawns[0];
  assert.equal(sp.x, 2.25);
  assert.equal(sp.y, 0.25);
  assert.equal(sp.z, 5.55);
  // Staircase spans x: 4.97..6.11, z: 3.70..7.40
  assert.ok(sp.x < 4.97, `Spawn x=${sp.x} must be clear of staircase x=[4.97, 6.11]`);
});
