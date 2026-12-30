/**
 * TypeScript port of the core runtime architecture from H-IAAC/BehaviorTrees
 * (https://github.com/H-IAAC/BehaviorTrees — State University of Campinas / H.IAAC).
 *
 * Implements:
 * - NodeState ('running' | 'failure' | 'success')
 * - MemoryMode ('memoried' | 'memoryless' | 'both')
 * - Hierarchical Blackboard with parent-chain lookup
 * - Composites: SequencerNode, FallbackNode (Selector), UtilitySelectorNode
 *   supporting MAXIMUM, WEIGHT_RANDOM, and RANDOM_THRESHOLD selection methods
 * - Decorators: InverterNode, RepeatNode, MapStateNode, AlwaysRunningNode, WaitNode, CooldownNode
 * - Leaves: ConditionNode, ActionNode, CheckBoolNode
 * - BehaviorTree & BehaviorTreeRunner with active-path tracing
 */

export type NodeState = 'running' | 'failure' | 'success';

export type MemoryMode = 'memoried' | 'memoryless' | 'both';

export type UtilitySelectionMethod = 'maximum' | 'weight_random' | 'random_threshold';

/** Hierarchical key/value memory shared across tree nodes (mirrors H-IAAC Blackboard). */
export class Blackboard {
  private readonly store = new Map<string, unknown>();
  public parent?: Blackboard;

  constructor(parent?: Blackboard) {
    this.parent = parent;
  }

  public set<T>(key: string, value: T): void {
    this.store.set(key, value);
  }

  public has(key: string): boolean {
    if (this.store.has(key)) return true;
    return this.parent ? this.parent.has(key) : false;
  }

  public get<T>(key: string, fallback?: T): T {
    if (this.store.has(key)) return this.store.get(key) as T;
    if (this.parent) return this.parent.get<T>(key, fallback);
    return fallback as T;
  }

  public delete(key: string): boolean {
    return this.store.delete(key);
  }

  public clear(): void {
    this.store.clear();
  }

  public getChild(): Blackboard {
    return new Blackboard(this);
  }
}

export type UtilityFn<TCtx> = (ctx: TCtx, blackboard: Blackboard) => number;

/** Base Behavior Tree node (mirrors H-IAAC Node lifecycle). */
export abstract class BtNode<TCtx> {
  public readonly name: string;
  public state: NodeState = 'running';
  public started = false;
  public blackboard: Blackboard;
  public utilityFn?: UtilityFn<TCtx>;
  public memoryMode: MemoryMode;

  constructor(name: string, memoryMode: MemoryMode = 'memoryless', utilityFn?: UtilityFn<TCtx>) {
    this.name = name;
    this.memoryMode = memoryMode;
    this.utilityFn = utilityFn;
    this.blackboard = new Blackboard();
  }

  public get useMemory(): boolean {
    return this.memoryMode === 'memoried';
  }

  public bindBlackboard(root: Blackboard): void {
    this.blackboard = root.getChild();
  }

  public getUtility(ctx: TCtx): number {
    return this.utilityFn ? this.utilityFn(ctx, this.blackboard) : 0;
  }

  public update(ctx: TCtx, dt: number, trace?: string[]): NodeState {
    if (!this.started) {
      this.onStart(ctx);
      this.started = true;
    }

    this.state = this.onUpdate(ctx, dt, trace);
    if (trace && (this.state === 'running' || this.state === 'success')) {
      trace.push(this.name);
    }

    if (this.state === 'failure' || this.state === 'success') {
      this.onStop(ctx);
      this.started = false;
    }

    return this.state;
  }

  public reset(): void {
    this.started = false;
    this.state = 'running';
  }

  protected onStart(_ctx: TCtx): void {}
  protected onStop(_ctx: TCtx): void {}
  protected abstract onUpdate(ctx: TCtx, dt: number, trace?: string[]): NodeState;
}

export abstract class CompositeNode<TCtx> extends BtNode<TCtx> {
  public readonly children: BtNode<TCtx>[];
  protected currentIndex = 0;

  constructor(
    name: string,
    children: BtNode<TCtx>[],
    memoryMode: MemoryMode = 'memoryless',
    utilityFn?: UtilityFn<TCtx>
  ) {
    super(name, memoryMode, utilityFn);
    this.children = children;
  }

  public override bindBlackboard(root: Blackboard): void {
    super.bindBlackboard(root);
    for (const child of this.children) {
      child.bindBlackboard(root);
    }
  }

  public override reset(): void {
    super.reset();
    this.currentIndex = 0;
    for (const child of this.children) {
      child.reset();
    }
  }
}

/**
 * Sequence node (mirrors H-IAAC SequencerNode).
 * Succeeds only when all children succeed; fails on the first failing child.
 */
export class SequencerNode<TCtx> extends CompositeNode<TCtx> {
  constructor(
    name: string,
    children: BtNode<TCtx>[],
    memoryMode: MemoryMode = 'memoryless',
    utilityFn?: UtilityFn<TCtx>
  ) {
    super(name, children, memoryMode, utilityFn);
  }

  protected override onStart(): void {
    if (this.useMemory) {
      this.currentIndex = 0;
    }
  }

  protected override onUpdate(ctx: TCtx, dt: number, trace?: string[]): NodeState {
    if (!this.useMemory) {
      this.currentIndex = 0;
    }

    while (this.currentIndex < this.children.length) {
      const child = this.children[this.currentIndex];
      const status = child.update(ctx, dt, trace);
      if (status !== 'success') {
        if (status === 'failure' && this.useMemory) {
          this.currentIndex = 0;
        }
        return status;
      }
      this.currentIndex++;
    }

    this.currentIndex = 0;
    return 'success';
  }
}

/**
 * Fallback / Selector node (mirrors H-IAAC FallbackNode).
 * Executes children in order until one succeeds or is running; fails if all fail.
 */
export class FallbackNode<TCtx> extends CompositeNode<TCtx> {
  constructor(
    name: string,
    children: BtNode<TCtx>[],
    memoryMode: MemoryMode = 'memoryless',
    utilityFn?: UtilityFn<TCtx>
  ) {
    super(name, children, memoryMode, utilityFn);
  }

  protected override onStart(): void {
    if (this.useMemory) {
      this.currentIndex = 0;
    }
  }

  protected override onUpdate(ctx: TCtx, dt: number, trace?: string[]): NodeState {
    if (!this.useMemory) {
      this.currentIndex = 0;
    }

    while (this.currentIndex < this.children.length) {
      const child = this.children[this.currentIndex];
      const status = child.update(ctx, dt, trace);
      if (status === 'running') return 'running';
      if (status === 'success') {
        this.currentIndex = 0;
        return 'success';
      }
      this.currentIndex++;
    }

    this.currentIndex = 0;
    return 'failure';
  }
}

/** Sort helper matching H-IAAC/BehaviorTrees SortByUtility.cs semantics. */
export function sortNodesByUtility<TCtx>(
  nodes: BtNode<TCtx>[],
  ctx: TCtx,
  method: UtilitySelectionMethod,
  threshold = 0,
  rng: () => number = Math.random
): BtNode<TCtx>[] {
  if (nodes.length === 0) return [];
  const scored = nodes.map((node) => ({ node, utility: node.getUtility(ctx) }));

  switch (method) {
    case 'maximum':
      scored.sort((a, b) => b.utility - a.utility);
      return scored.map((s) => s.node);

    case 'weight_random': {
      const pool = scored.filter((s) => s.utility > 0).sort((a, b) => b.utility - a.utility);
      let weightTotal = pool.reduce((sum, s) => sum + s.utility, 0);
      const out: BtNode<TCtx>[] = [];
      while (pool.length > 1) {
        const pick = rng() * weightTotal;
        let acc = 0;
        let idx = pool.length - 1;
        for (let i = 0; i < pool.length; i++) {
          acc += pool[i].utility;
          if (acc > pick) {
            idx = i;
            break;
          }
        }
        const [chosen] = pool.splice(idx, 1);
        weightTotal -= chosen.utility;
        out.push(chosen.node);
      }
      if (pool.length === 1) out.push(pool[0].node);
      return out;
    }

    case 'random_threshold': {
      const filtered = scored.filter((s) => s.utility >= threshold).map((s) => s.node);
      for (let i = filtered.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        [filtered[i], filtered[j]] = [filtered[j], filtered[i]];
      }
      return filtered;
    }
  }
}

/**
 * Utility-driven Fallback Selector (combines H-IAAC FallbackNode + SortByUtility).
 * Evaluates children ordered by runtime utility score until one succeeds or runs.
 */
export class UtilitySelectorNode<TCtx> extends CompositeNode<TCtx> {
  public selectionMethod: UtilitySelectionMethod;
  public utilityThreshold: number;
  private rng: () => number;

  constructor(
    name: string,
    children: BtNode<TCtx>[],
    selectionMethod: UtilitySelectionMethod = 'maximum',
    utilityThreshold = 0.001,
    utilityFn?: UtilityFn<TCtx>,
    rng: () => number = Math.random
  ) {
    super(name, children, 'memoryless', utilityFn);
    this.selectionMethod = selectionMethod;
    this.utilityThreshold = utilityThreshold;
    this.rng = rng;
  }

  protected override onUpdate(ctx: TCtx, dt: number, trace?: string[]): NodeState {
    const ordered = sortNodesByUtility(
      this.children,
      ctx,
      this.selectionMethod,
      this.utilityThreshold,
      this.rng
    );
    for (const child of ordered) {
      if (this.selectionMethod !== 'random_threshold' && child.getUtility(ctx) < this.utilityThreshold) {
        continue;
      }
      const status = child.update(ctx, dt, trace);
      if (status === 'running' || status === 'success') {
        return status;
      }
    }
    return 'failure';
  }
}

export abstract class DecoratorNode<TCtx> extends BtNode<TCtx> {
  public readonly child: BtNode<TCtx>;

  constructor(name: string, child: BtNode<TCtx>, utilityFn?: UtilityFn<TCtx>) {
    super(name, 'memoryless', utilityFn);
    this.child = child;
  }

  public override bindBlackboard(root: Blackboard): void {
    super.bindBlackboard(root);
    this.child.bindBlackboard(root);
  }

  public override reset(): void {
    super.reset();
    this.child.reset();
  }
}

export class InverterNode<TCtx> extends DecoratorNode<TCtx> {
  protected override onUpdate(ctx: TCtx, dt: number, trace?: string[]): NodeState {
    const s = this.child.update(ctx, dt, trace);
    if (s === 'success') return 'failure';
    if (s === 'failure') return 'success';
    return 'running';
  }
}

export class MapStateNode<TCtx> extends DecoratorNode<TCtx> {
  private readonly mapFn: (state: NodeState) => NodeState;

  constructor(name: string, child: BtNode<TCtx>, mapFn: (state: NodeState) => NodeState) {
    super(name, child);
    this.mapFn = mapFn;
  }

  protected override onUpdate(ctx: TCtx, dt: number, trace?: string[]): NodeState {
    return this.mapFn(this.child.update(ctx, dt, trace));
  }
}

export class AlwaysRunningNode<TCtx> extends DecoratorNode<TCtx> {
  protected override onUpdate(ctx: TCtx, dt: number, trace?: string[]): NodeState {
    this.child.update(ctx, dt, trace);
    return 'running';
  }
}

export class RepeatNode<TCtx> extends DecoratorNode<TCtx> {
  private readonly maxRepeats: number;
  private count = 0;

  constructor(name: string, child: BtNode<TCtx>, maxRepeats = 0) {
    super(name, child);
    this.maxRepeats = maxRepeats;
  }

  public override reset(): void {
    super.reset();
    this.count = 0;
  }

  protected override onUpdate(ctx: TCtx, dt: number, trace?: string[]): NodeState {
    const s = this.child.update(ctx, dt, trace);
    if (s === 'running') return 'running';
    if (s === 'failure') {
      this.count = 0;
      return 'failure';
    }
    this.count++;
    if (this.maxRepeats > 0 && this.count >= this.maxRepeats) {
      this.count = 0;
      return 'success';
    }
    return 'running';
  }
}

export class WaitNode<TCtx> extends BtNode<TCtx> {
  private readonly durationSec: number;
  private elapsed = 0;

  constructor(name: string, durationSec: number) {
    super(name, 'memoried');
    this.durationSec = Math.max(0, durationSec);
  }

  protected override onStart(): void {
    this.elapsed = 0;
  }

  public override reset(): void {
    super.reset();
    this.elapsed = 0;
  }

  protected override onUpdate(_ctx: TCtx, dt: number): NodeState {
    this.elapsed += Math.max(0, dt);
    return this.elapsed >= this.durationSec ? 'success' : 'running';
  }
}

/** Prevents spamming an expensive recovery/unstuck action every frame. */
export class CooldownNode<TCtx> extends DecoratorNode<TCtx> {
  private readonly cooldownSec: number;
  private remaining = 0;

  constructor(name: string, child: BtNode<TCtx>, cooldownSec: number, utilityFn?: UtilityFn<TCtx>) {
    super(name, child, utilityFn);
    this.cooldownSec = Math.max(0, cooldownSec);
  }

  public override reset(): void {
    super.reset();
    this.remaining = 0;
  }

  protected override onUpdate(ctx: TCtx, dt: number, trace?: string[]): NodeState {
    if (this.remaining > 0) {
      this.remaining = Math.max(0, this.remaining - Math.max(0, dt));
      return 'failure';
    }
    const status = this.child.update(ctx, dt, trace);
    if (status === 'success') {
      this.remaining = this.cooldownSec;
    }
    return status;
  }
}

export class ConditionNode<TCtx> extends BtNode<TCtx> {
  private readonly predicate: (ctx: TCtx, bb: Blackboard) => boolean;

  constructor(
    name: string,
    predicate: (ctx: TCtx, bb: Blackboard) => boolean,
    utilityFn?: UtilityFn<TCtx>
  ) {
    super(name, 'memoryless', utilityFn);
    this.predicate = predicate;
  }

  protected override onUpdate(ctx: TCtx): NodeState {
    return this.predicate(ctx, this.blackboard) ? 'success' : 'failure';
  }
}

export class CheckBoolNode<TCtx> extends BtNode<TCtx> {
  private readonly key: string;
  private readonly expected: boolean;

  constructor(name: string, key: string, expected = true) {
    super(name, 'memoryless');
    this.key = key;
    this.expected = expected;
  }

  protected override onUpdate(): NodeState {
    return Boolean(this.blackboard.get<boolean>(this.key, false)) === this.expected
      ? 'success'
      : 'failure';
  }
}

export class ActionNode<TCtx> extends BtNode<TCtx> {
  private readonly action: (ctx: TCtx, dt: number, bb: Blackboard) => NodeState;

  constructor(
    name: string,
    action: (ctx: TCtx, dt: number, bb: Blackboard) => NodeState,
    utilityFn?: UtilityFn<TCtx>
  ) {
    super(name, 'memoryless', utilityFn);
    this.action = action;
  }

  protected override onUpdate(ctx: TCtx, dt: number): NodeState {
    return this.action(ctx, dt, this.blackboard);
  }
}

/** Root Behavior Tree container (mirrors H-IAAC BehaviorTree.cs). */
export class BehaviorTree<TCtx> {
  public readonly root: BtNode<TCtx>;
  public readonly blackboard: Blackboard;
  public state: NodeState = 'running';

  constructor(root: BtNode<TCtx>, blackboard?: Blackboard) {
    this.root = root;
    this.blackboard = blackboard ?? new Blackboard();
    this.root.bindBlackboard(this.blackboard);
  }

  public update(ctx: TCtx, dt: number, trace?: string[]): NodeState {
    this.state = this.root.update(ctx, dt, trace);
    return this.state;
  }

  public reset(): void {
    this.root.reset();
    this.state = 'running';
  }
}

/** Runtime executor with active-node trace (mirrors H-IAAC BehaviorTreeRunner.cs). */
export class BehaviorTreeRunner<TCtx> {
  public readonly tree: BehaviorTree<TCtx>;
  public lastActivePath: string[] = [];

  constructor(tree: BehaviorTree<TCtx>) {
    this.tree = tree;
  }

  public get blackboard(): Blackboard {
    return this.tree.blackboard;
  }

  public tick(ctx: TCtx, dt: number): NodeState {
    const trace: string[] = [];
    const status = this.tree.update(ctx, dt, trace);
    this.lastActivePath = trace;
    return status;
  }

  public reset(): void {
    this.tree.reset();
    this.lastActivePath = [];
  }
}
