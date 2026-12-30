/**
 * Enemy Chasing & Stealth Behavior Tree built on H-IAAC/BehaviorTrees semantics.
 *
 * Pure, zero-Three.js module so it stays deterministic, fast, and unit-testable in Node.
 * Priority hierarchy:
 *   1. Stuck / Stair-flight / Door recovery (never interrupts active stair climbs!)
 *   2. Utility-scored threat response (Sight Chase with velocity lead-intercept,
 *      Hearing Investigation, Last-Known Sweep & Search, Return Home, Dormant Sleep)
 */
import {
  ActionNode,
  BehaviorTree,
  BehaviorTreeRunner,
  Blackboard,
  ConditionNode,
  CooldownNode,
  FallbackNode,
  SequencerNode,
  UtilitySelectionMethod,
  UtilitySelectorNode,
} from './index';

export type BtCreatureState =
  | 'Sleeping'
  | 'Suspicious'
  | 'Investigating'
  | 'Chasing'
  | 'Searching'
  | 'Returning';

export type BtUnstuckAction = 'none' | 'sidestep' | 'open_door' | 'repath';

export interface Vec3Simple {
  x: number;
  y: number;
  z: number;
}

export interface MonsterBtDecision {
  desiredState: BtCreatureState;
  activeNode: string;
  interceptTarget: Vec3Simple | null;
  unstuckAction: BtUnstuckAction;
  utilityScore: number;
}

export interface MonsterBtContext {
  dt: number;
  elapsed: number;
  state: BtCreatureState;
  role: 'house_sleeper' | 'night_patrol';
  indoor: boolean;
  canSeePlayer: boolean;
  playerHidden: boolean;
  playerInSafeZone: boolean;
  hasNoise: boolean;
  noiseUrgency: number; // 0..1
  noiseDist: number;
  hasLastKnown: boolean;
  lastKnownPos: Vec3Simple;
  playerPos: Vec3Simple;
  playerVel: Vec3Simple;
  creaturePos: Vec3Simple;
  homePos: Vec3Simple;
  distToHome: number;
  isTraversingStairs: boolean;
  isStuck: boolean;
  searchRemaining: number;
  alertPct: number; // 0..1
  chaseLeadSec: number;
  chaseLeadMaxDist: number;
  sightLostSec: number;
  maxSightLostChaseSec: number;
  out: MonsterBtDecision;
}

export function computeInterceptPoint(
  playerPos: Vec3Simple,
  playerVel: Vec3Simple,
  creaturePos: Vec3Simple,
  leadSec: number,
  maxLeadDist: number
): Vec3Simple {
  const dist = Math.hypot(playerPos.x - creaturePos.x, playerPos.z - creaturePos.z);
  const speed = Math.hypot(playerVel.x, playerVel.z);
  // Blend down prediction at very close range so the monster drives straight onto the player.
  const rangeFactor = dist < 1.6 ? Math.max(0, (dist - 0.5) / 1.1) : 1.0;
  if (speed < 0.15 || leadSec <= 0 || rangeFactor <= 0.01) {
    return { x: playerPos.x, y: playerPos.y, z: playerPos.z };
  }
  const scaledLead = Math.min(maxLeadDist, speed * leadSec * rangeFactor);
  return {
    x: playerPos.x + (playerVel.x / speed) * scaledLead,
    y: playerPos.y,
    z: playerPos.z + (playerVel.z / speed) * scaledLead,
  };
}

export function createDefaultBtDecision(initialState: BtCreatureState = 'Sleeping'): MonsterBtDecision {
  return {
    desiredState: initialState,
    activeNode: 'DormantSleep',
    interceptTarget: null,
    unstuckAction: 'none',
    utilityScore: 0,
  };
}

/** Builds a configured BehaviorTreeRunner implementing H-IAAC utility-based chase AI. */
export function createMonsterChaseBehaviorTree(
  selectionMethod: UtilitySelectionMethod = 'maximum',
  unstuckCooldownSec = 0.85
): BehaviorTreeRunner<MonsterBtContext> {
  const blackboard = new Blackboard();
  blackboard.set('unstuckCount', 0);
  blackboard.set('chaseCombo', 0);
  blackboard.set('lastSightTime', -999);

  // Branch 1A: Never abort a mid-stair climb (prevents snapping/freezing on stairs!)
  const keepStairFlight = new SequencerNode<MonsterBtContext>('KeepStairFlight', [
    new ConditionNode('IsTraversingStairs', (ctx) => ctx.isTraversingStairs),
    new ActionNode('HoldStairState', (ctx, _dt, bb) => {
      const target: Vec3Simple | null =
        ctx.canSeePlayer && !ctx.playerHidden
          ? { x: ctx.playerPos.x, y: ctx.playerPos.y, z: ctx.playerPos.z }
          : ctx.hasLastKnown
            ? { x: ctx.lastKnownPos.x, y: ctx.lastKnownPos.y, z: ctx.lastKnownPos.z }
            : null;
      ctx.out.desiredState = ctx.state;
      ctx.out.activeNode = 'KeepStairFlight';
      ctx.out.interceptTarget = target;
      ctx.out.unstuckAction = 'none';
      ctx.out.utilityScore = 1.0;
      bb.set('lastDecision', 'KeepStairFlight');
      return 'success';
    }),
  ]);

  // Branch 1B: Stuck recovery with cooldown (prevents rapid oscillation/thrashing)
  const recoverFromStuck = new SequencerNode<MonsterBtContext>('StuckRecovery', [
    new ConditionNode('IsStuck', (ctx) => ctx.isStuck && ctx.state !== 'Sleeping'),
    new CooldownNode(
      'UnstuckCooldown',
      new ActionNode('TriggerUnstuck', (ctx, _dt, bb) => {
        const count = (bb.get<number>('unstuckCount', 0) ?? 0) + 1;
        bb.set('unstuckCount', count);
        const action: BtUnstuckAction =
          ctx.indoor && count % 3 === 1
            ? 'open_door'
            : count % 2 === 0
              ? 'sidestep'
              : 'repath';
        ctx.out.desiredState = ctx.state;
        ctx.out.activeNode = `StuckRecovery:${action}`;
        ctx.out.unstuckAction = action;
        ctx.out.interceptTarget = ctx.hasLastKnown
          ? { x: ctx.lastKnownPos.x, y: ctx.lastKnownPos.y, z: ctx.lastKnownPos.z }
          : null;
        ctx.out.utilityScore = 0.99;
        bb.set('lastDecision', ctx.out.activeNode);
        return 'success';
      }),
      unstuckCooldownSec
    ),
  ]);

  // Branch 2 — Utility-scored behaviors (H-IAAC UtilitySelectorNode)
  const sightChase = new ActionNode<MonsterBtContext>(
    'SightChase',
    (ctx, dt, bb) => {
      if (!ctx.canSeePlayer || ctx.playerHidden || (!ctx.indoor && ctx.playerInSafeZone)) {
        return 'failure';
      }
      bb.set('lastSightTime', ctx.elapsed);
      bb.set('chaseCombo', Math.min(10, (bb.get<number>('chaseCombo', 0) ?? 0) + dt));
      const intercept = computeInterceptPoint(
        ctx.playerPos,
        ctx.playerVel,
        ctx.creaturePos,
        ctx.chaseLeadSec,
        ctx.chaseLeadMaxDist
      );
      ctx.out.desiredState = 'Chasing';
      ctx.out.activeNode = 'SightChase';
      ctx.out.interceptTarget = intercept;
      ctx.out.unstuckAction = 'none';
      ctx.out.utilityScore = sightChase.getUtility(ctx);
      bb.set('lastDecision', 'SightChase');
      return 'running';
    },
    (ctx) => {
      if (!ctx.canSeePlayer || ctx.playerHidden || (!ctx.indoor && ctx.playerInSafeZone)) return 0;
      const dist = Math.hypot(ctx.playerPos.x - ctx.creaturePos.x, ctx.playerPos.z - ctx.creaturePos.z);
      const proximityBonus = Math.max(0, 1 - dist / 24) * 0.25;
      return 0.85 + proximityBonus;
    }
  );

  const pursueLastKnown = new ActionNode<MonsterBtContext>(
    'PursueLastKnown',
    (ctx, _dt, bb) => {
      if (
        ctx.state !== 'Chasing' ||
        !ctx.hasLastKnown ||
        ctx.sightLostSec > ctx.maxSightLostChaseSec ||
        (!ctx.indoor && ctx.playerInSafeZone)
      ) {
        return 'failure';
      }
      ctx.out.desiredState = 'Chasing';
      ctx.out.activeNode = 'PursueLastKnown';
      ctx.out.interceptTarget = {
        x: ctx.lastKnownPos.x,
        y: ctx.lastKnownPos.y,
        z: ctx.lastKnownPos.z,
      };
      ctx.out.unstuckAction = 'none';
      ctx.out.utilityScore = pursueLastKnown.getUtility(ctx);
      bb.set('lastDecision', 'PursueLastKnown');
      return 'running';
    },
    (ctx) => {
      if (
        ctx.state !== 'Chasing' ||
        !ctx.hasLastKnown ||
        ctx.sightLostSec > ctx.maxSightLostChaseSec ||
        (!ctx.indoor && ctx.playerInSafeZone)
      ) {
        return 0;
      }
      const decay = 1 - Math.min(1, ctx.sightLostSec / Math.max(0.5, ctx.maxSightLostChaseSec));
      return 0.62 + decay * 0.22;
    }
  );

  const investigateNoise = new ActionNode<MonsterBtContext>(
    'InvestigateNoise',
    (ctx, _dt, bb) => {
      if (!ctx.hasNoise || ctx.noiseUrgency <= 0.05) return 'failure';
      ctx.out.desiredState = 'Investigating';
      ctx.out.activeNode = 'InvestigateNoise';
      ctx.out.interceptTarget = {
        x: ctx.lastKnownPos.x,
        y: ctx.lastKnownPos.y,
        z: ctx.lastKnownPos.z,
      };
      ctx.out.unstuckAction = 'none';
      ctx.out.utilityScore = investigateNoise.getUtility(ctx);
      bb.set('lastDecision', 'InvestigateNoise');
      return 'running';
    },
    (ctx) => {
      if (!ctx.hasNoise || ctx.noiseUrgency <= 0.05) return 0;
      const distFactor = Math.max(0.2, 1 - ctx.noiseDist / 28);
      return 0.35 + ctx.noiseUrgency * 0.42 * distFactor;
    }
  );

  const searchArea = new ActionNode<MonsterBtContext>(
    'SearchArea',
    (ctx, _dt, bb) => {
      if (ctx.searchRemaining <= 0) return 'failure';
      ctx.out.desiredState = 'Searching';
      ctx.out.activeNode = 'SearchArea';
      ctx.out.interceptTarget = null;
      ctx.out.unstuckAction = 'none';
      ctx.out.utilityScore = searchArea.getUtility(ctx);
      bb.set('lastDecision', 'SearchArea');
      return 'running';
    },
    (ctx) => {
      if (ctx.searchRemaining <= 0) return 0;
      return 0.30 + Math.min(0.15, (ctx.searchRemaining / 60) * 0.15);
    }
  );

  const returnHome = new ActionNode<MonsterBtContext>(
    'ReturnHome',
    (ctx, _dt, bb) => {
      if (ctx.role === 'night_patrol' || ctx.distToHome < 0.65 || ctx.state === 'Sleeping') {
        return 'failure';
      }
      ctx.out.desiredState = 'Returning';
      ctx.out.activeNode = 'ReturnHome';
      ctx.out.interceptTarget = { x: ctx.homePos.x, y: ctx.homePos.y, z: ctx.homePos.z };
      ctx.out.unstuckAction = 'none';
      ctx.out.utilityScore = returnHome.getUtility(ctx);
      bb.set('lastDecision', 'ReturnHome');
      return 'running';
    },
    (ctx) => {
      if (ctx.role === 'night_patrol' || ctx.distToHome < 0.65 || ctx.state === 'Sleeping') return 0;
      return 0.18;
    }
  );

  const dormantSleep = new ActionNode<MonsterBtContext>(
    'DormantSleep',
    (ctx, _dt, bb) => {
      ctx.out.desiredState = ctx.role === 'night_patrol' ? 'Investigating' : 'Sleeping';
      ctx.out.activeNode = ctx.role === 'night_patrol' ? 'PatrolFallback' : 'DormantSleep';
      ctx.out.interceptTarget = null;
      ctx.out.unstuckAction = 'none';
      ctx.out.utilityScore = 0.05;
      bb.set('lastDecision', ctx.out.activeNode);
      return 'success';
    },
    () => 0.05
  );

  const utilitySelector = new UtilitySelectorNode<MonsterBtContext>(
    'ThreatResponseSelector',
    [sightChase, pursueLastKnown, investigateNoise, searchArea, returnHome, dormantSleep],
    selectionMethod,
    0.01
  );

  const root = new FallbackNode<MonsterBtContext>('MonsterAIRoot', [
    keepStairFlight,
    recoverFromStuck,
    utilitySelector,
  ]);

  return new BehaviorTreeRunner(new BehaviorTree(root, blackboard));
}
