import * as THREE from 'three';
import { QualityTier } from '../config/gameConfig';
import { GenericMascotSkin, ICreatureSkin } from './creatureSkins';
import { HauntedFurnitureVisual } from './hauntedFurnitureVisuals';
import {
  archetypeToFurnitureMonster,
  FurnitureMonsterType,
} from './furnitureMonsterLogic';

export type CreatureAnimName =
  | 'sleep'
  | 'statue'
  | 'wake'
  | 'walk'
  | 'search'
  | 'sprint'
  | 'grab'
  | 'kneel'
  | 'toy';

/**
 * Swappable visual contract behind the Creature class.
 */
export interface ICreatureVisual {
  readonly root: THREE.Group;
  readonly headAnchor: THREE.Object3D;
  updateAnimation(anim: CreatureAnimName, dt: number, moveSpeed: number, alert01: number): void;
  triggerTransformBurst?(): void;
  setHopState?(hopOffsetY: number, hopPhase01: number): void;
  setCutsceneHeadTilt?(radians: number): void;
  setSmileScale?(smileScale01: number): void;
  setSkin?(skin: ICreatureSkin): void;
  getSkinId?(): string;
  setQuality(quality: QualityTier): void;
  dispose(): void;
}

export function createFurnitureMonsterVisual(
  type: FurnitureMonsterType
): HauntedFurnitureVisual {
  return new HauntedFurnitureVisual(type);
}

/**
 * Legacy visual class name retained for zero-breakage compatibility across cutscenes,
 * Finale, and audit tools — now delegates 100% to HauntedFurnitureVisual so zero
 * old Doraemon-like mascot rigs remain anywhere in the game.
 */
export class MascotCreatureVisual extends HauntedFurnitureVisual {
  constructor(
    skinOrVariant: ICreatureSkin | FurnitureMonsterType | 'indoor' | 'street' = 'washing_machine'
  ) {
    if (
      skinOrVariant === 'doraemon_mascot' ||
      skinOrVariant === 'washing_machine' ||
      skinOrVariant === 'refrigerator' ||
      skinOrVariant === 'vacuum_cleaner' ||
      skinOrVariant === 'old_tv' ||
      skinOrVariant === 'haunted_umbrella'
    ) {
      super(skinOrVariant);
    } else if (typeof skinOrVariant === 'string') {
      const skin = new GenericMascotSkin(skinOrVariant);
      super(archetypeToFurnitureMonster(skin.archetypeId));
    } else {
      super(skinOrVariant);
    }
  }
}
