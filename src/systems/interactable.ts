import * as THREE from 'three';
import { GAME_CONFIG } from '../config/gameConfig';

/**
 * Generic Interactable interface used across doors, light switches, props, and world spots.
 */
export interface Interactable {
  id: string;
  label: string;
  range: number;
  position: THREE.Vector3;
  /** Optional 3D mesh/group to highlight with a rim-outline pulse when looked at */
  targetObject?: THREE.Object3D;
  /** Optional special action tag for house transitions */
  action?: 'enterHouse' | 'exitHouse' | 'custom';
  /** Optional hold-to-interact duration in seconds (e.g. 3.0s for Breaker Box restore) */
  holdDurationSec?: number;
  /** Optional XZ trigger zone (meters half-width / half-depth) that activates immediately when standing inside */
  triggerZone?: { halfW: number; halfD: number; halfH?: number };
  onInteract: () => string | void;
}

const _toTarget = new THREE.Vector3();

/**
 * Picks the best Interactable the player is looking at within range (default <= 2.0 m),
 * or immediately returns a door/zone Interactable when the player stands inside its triggerZone.
 */
export function findLookedAtInteractable(
  eyePos: THREE.Vector3,
  lookDir: THREE.Vector3,
  candidates: readonly Interactable[],
  maxRangeOverride?: number
): Interactable | null {
  // 1. Immediate priority for explicit door/entry trigger zones (e.g. ~2m x 2m in front of doors)
  let bestZone: Interactable | null = null;
  let bestZoneDistSq = Infinity;
  for (let i = 0; i < candidates.length; i++) {
    const item = candidates[i];
    const tz = item.triggerZone;
    if (!tz) continue;
    const dx = eyePos.x - item.position.x;
    const dz = eyePos.z - item.position.z;
    const dy = Math.abs(eyePos.y - item.position.y);
    const maxDy = tz.halfH ?? 2.2;
    if (Math.abs(dx) <= tz.halfW && Math.abs(dz) <= tz.halfD && dy <= maxDy) {
      const dSq = dx * dx + dz * dz;
      if (dSq < bestZoneDistSq) {
        bestZoneDistSq = dSq;
        bestZone = item;
      }
    }
  }
  if (bestZone) return bestZone;

  let best: Interactable | null = null;
  let bestScore = -Infinity;

  for (let i = 0; i < candidates.length; i++) {
    const item = candidates[i];
    const baseRange = item.range || GAME_CONFIG.interaction.maxRange;
    const maxRange = maxRangeOverride !== undefined ? Math.min(baseRange, Math.max(maxRangeOverride, baseRange)) : baseRange;
    _toTarget.subVectors(item.position, eyePos);
    const dist = _toTarget.length();
    if (dist > maxRange || dist < 0.001) continue;

    _toTarget.multiplyScalar(1 / dist);
    const dot = _toTarget.dot(lookDir);

    // Require looking roughly toward the object unless standing right on top of it (< 0.85 m)
    const minCos = dist < 0.85 ? 0.35 : GAME_CONFIG.interaction.lookCosThreshold;
    if (dot < minCos) continue;

    // Higher dot & closer distance wins
    const score = dot * 2.2 - dist * 0.45;
    if (score > bestScore) {
      bestScore = score;
      best = item;
    }
  }

  return best;
}

/**
 * Visual highlight helper that renders a soft pulsing rim-box around the currently targeted
 * interactable object AND optional Dev-mode markers for all interactables in the active scene.
 */
export class InteractableFeedbackHelper {
  private readonly pulseBox: THREE.BoxHelper;
  private readonly pulseMat: THREE.LineBasicMaterial;
  private readonly debugGroup = new THREE.Group();
  private currentTarget: THREE.Object3D | null = null;
  private attachedScene: THREE.Scene | null = null;
  private showDebug = false;
  private debugDirty = true;

  constructor() {
    const dummy = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.1));
    this.pulseBox = new THREE.BoxHelper(dummy, 0xffe066);
    this.pulseMat = this.pulseBox.material as THREE.LineBasicMaterial;
    this.pulseMat.transparent = true;
    this.pulseMat.opacity = 0.9;
    this.pulseMat.depthTest = true;
    this.pulseBox.visible = false;
    this.debugGroup.visible = false;
  }

  public attachToScene(scene: THREE.Scene): void {
    if (this.attachedScene === scene) return;
    if (this.attachedScene) {
      this.attachedScene.remove(this.pulseBox);
      this.attachedScene.remove(this.debugGroup);
    }
    this.attachedScene = scene;
    scene.add(this.pulseBox);
    scene.add(this.debugGroup);
    this.debugDirty = true;
  }

  public setShowDebug(enabled: boolean): void {
    if (this.showDebug === enabled) return;
    this.showDebug = enabled;
    this.debugGroup.visible = enabled;
    if (enabled) this.debugDirty = true;
  }

  public isShowDebug(): boolean {
    return this.showDebug;
  }

  public update(
    elapsed: number,
    activeTarget: Interactable | null,
    allInteractables: readonly Interactable[]
  ): void {
    if (activeTarget?.targetObject) {
      this.currentTarget = activeTarget.targetObject;
      // Keep the raw yellow wireframe BoxHelper hidden for clean visual presentation
      this.pulseBox.visible = false;
    } else {
      this.currentTarget = null;
      this.pulseBox.visible = false;
    }

    if (this.showDebug && this.debugDirty) {
      this.rebuildDebugMarkers(allInteractables);
      this.debugDirty = false;
    }
  }

  public markDebugDirty(): void {
    this.debugDirty = true;
  }

  private rebuildDebugMarkers(all: readonly Interactable[]): void {
    while (this.debugGroup.children.length > 0) {
      const c = this.debugGroup.children[0];
      this.debugGroup.remove(c);
      if (c instanceof THREE.Mesh) {
        c.geometry.dispose();
        if (Array.isArray(c.material)) c.material.forEach((m) => m.dispose());
        else c.material.dispose();
      }
    }
    const geo = new THREE.OctahedronGeometry(0.14, 0);
    const mat = new THREE.MeshBasicMaterial({
      color: 0x4de2ff,
      wireframe: true,
      transparent: true,
      opacity: 0.85,
    });
    for (let i = 0; i < all.length; i++) {
      const m = new THREE.Mesh(geo, mat);
      m.position.copy(all[i].position);
      this.debugGroup.add(m);
    }
  }

  public dispose(): void {
    if (this.attachedScene) {
      this.attachedScene.remove(this.pulseBox);
      this.attachedScene.remove(this.debugGroup);
    }
    this.pulseBox.geometry.dispose();
    this.pulseMat.dispose();
    this.rebuildDebugMarkers([]);
  }
}
