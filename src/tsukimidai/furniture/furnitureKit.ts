import * as THREE from 'three';

/**
 * Part 3 — Standardized Multi-Part Procedural Furniture Kit (House 5 & School).
 *
 * Conventions (enforced on every prop):
 * - Pivot at bottom center: local minY === 0, X centered on 0, Z centered on 0.
 * - Y axis is UP.
 * - Front faces +Z (drawers, doors, seats, screens, faucets all face +Z).
 * - Uniform scale (1, 1, 1) only. Never negative scales or axis flips.
 * - Every prop is built from multiple visibly distinct child meshes matching real-world specs.
 */

export type FurnitureKind =
  | 'sofa'
  | 'armchair'
  | 'dining_table'
  | 'chair'
  | 'low_table'
  | 'desk'
  | 'bed'
  | 'wardrobe'
  | 'bookshelf'
  | 'fridge'
  | 'stove'
  | 'counter'
  | 'sink_unit'
  | 'washing_machine'
  | 'toilet'
  | 'bathtub'
  | 'bathroom_sink'
  | 'tv_with_stand'
  | 'lamp'
  | 'student_desk'
  | 'student_chair'
  | 'locker'
  | 'blackboard';

export interface FurnitureSpec {
  kind: FurnitureKind;
  label: string;
  /** Expected [W, D, H] in meters (front faces +Z so W is X, D is Z, H is Y). */
  size: [number, number, number];
  minParts: number;
  wallMounted?: boolean;
}

export interface FurnitureMeta {
  kind: FurnitureKind;
  label: string;
  expectedSize: [number, number, number];
  minParts: number;
  partCount: number;
  wallMounted: boolean;
  /** Optional target world point or direction this furniture should face (for audit). */
  expectedFacingYaw?: number;
  /** Floor Y coordinate where this furniture sits (for floating/sunk audit). */
  floorY?: number;
  roomId?: string;
}

export const FURNITURE_SPECS: Record<FurnitureKind, FurnitureSpec> = {
  sofa: { kind: 'sofa', label: 'Sofa', size: [1.8, 0.85, 0.8], minParts: 6 },
  armchair: { kind: 'armchair', label: 'Armchair', size: [0.8, 0.8, 0.85], minParts: 6 },
  dining_table: { kind: 'dining_table', label: 'Dining Table', size: [1.5, 0.85, 0.72], minParts: 5 },
  chair: { kind: 'chair', label: 'Chair', size: [0.45, 0.45, 0.85], minParts: 6 },
  low_table: { kind: 'low_table', label: 'Low Table', size: [1.2, 0.7, 0.35], minParts: 5 },
  desk: { kind: 'desk', label: 'Desk', size: [1.2, 0.6, 0.72], minParts: 7 },
  bed: { kind: 'bed', label: 'Single Bed', size: [1.0, 2.0, 0.5], minParts: 6 },
  wardrobe: { kind: 'wardrobe', label: 'Wardrobe', size: [0.9, 0.5, 1.8], minParts: 7 },
  bookshelf: { kind: 'bookshelf', label: 'Bookshelf', size: [0.9, 0.3, 1.8], minParts: 10 },
  fridge: { kind: 'fridge', label: 'Fridge', size: [0.6, 0.65, 1.7], minParts: 6 },
  stove: { kind: 'stove', label: 'Stove', size: [0.6, 0.55, 0.85], minParts: 7 },
  counter: { kind: 'counter', label: 'Kitchen Counter', size: [1.2, 0.6, 0.85], minParts: 6 },
  sink_unit: { kind: 'sink_unit', label: 'Sink Unit', size: [1.2, 0.6, 0.85], minParts: 7 },
  washing_machine: { kind: 'washing_machine', label: 'Washing Machine', size: [0.6, 0.6, 0.9], minParts: 6 },
  toilet: { kind: 'toilet', label: 'Toilet', size: [0.4, 0.7, 0.75], minParts: 6 },
  bathtub: { kind: 'bathtub', label: 'Bathtub', size: [1.2, 0.75, 0.6], minParts: 6 },
  bathroom_sink: { kind: 'bathroom_sink', label: 'Bathroom Sink', size: [0.55, 0.45, 0.85], minParts: 6 },
  tv_with_stand: { kind: 'tv_with_stand', label: 'TV with Stand', size: [1.2, 0.4, 1.0], minParts: 6 },
  lamp: { kind: 'lamp', label: 'Lamp', size: [0.34, 0.34, 0.65], minParts: 4 },
  student_desk: { kind: 'student_desk', label: 'Student Desk', size: [0.6, 0.45, 0.72], minParts: 7 },
  student_chair: { kind: 'student_chair', label: 'Student Chair', size: [0.4, 0.4, 0.8], minParts: 6 },
  locker: { kind: 'locker', label: 'Locker', size: [0.3, 0.45, 1.8], minParts: 6 },
  blackboard: { kind: 'blackboard', label: 'Blackboard', size: [3.6, 0.05, 1.2], minParts: 6, wallMounted: true },
};

export const ALL_FURNITURE_KINDS: readonly FurnitureKind[] = Object.keys(
  FURNITURE_SPECS
) as FurnitureKind[];

export interface FurnitureBuildOptions {
  primaryColor?: number;
  secondaryColor?: number;
  accentColor?: number;
  woodColor?: number;
  metalColor?: number;
  chalkboardMap?: THREE.Texture | null;
  numberLabel?: string;
  floorY?: number;
  roomId?: string;
  expectedFacingYaw?: number;
}

const sharedMatCache = new Map<string, THREE.MeshStandardMaterial>();

function mat(hex: number, roughness = 0.68, metalness = 0.06): THREE.MeshStandardMaterial {
  const key = `${hex}_${roughness.toFixed(2)}_${metalness.toFixed(2)}`;
  let m = sharedMatCache.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color: hex, roughness, metalness });
    sharedMatCache.set(key, m);
  }
  return m;
}

function addPartBox(
  group: THREE.Group,
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  material: THREE.Material
): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}

function addPartCyl(
  group: THREE.Group,
  rTop: number,
  rBot: number,
  h: number,
  segs: number,
  x: number,
  y: number,
  z: number,
  material: THREE.Material,
  rotX = 0,
  rotZ = 0
): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, h, segs), material);
  mesh.position.set(x, y, z);
  mesh.rotation.set(rotX, 0, rotZ);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}

function finalizeFurniture(
  group: THREE.Group,
  kind: FurnitureKind,
  opts: FurnitureBuildOptions
): THREE.Group {
  const spec = FURNITURE_SPECS[kind];
  let partCount = 0;
  group.traverse((obj) => {
    if (obj instanceof THREE.Mesh) partCount++;
  });
  group.name = `furniture_${kind}`;
  const meta: FurnitureMeta = {
    kind,
    label: spec.label,
    expectedSize: [...spec.size] as [number, number, number],
    minParts: spec.minParts,
    partCount,
    wallMounted: Boolean(spec.wallMounted),
    floorY: opts.floorY,
    roomId: opts.roomId,
    expectedFacingYaw: opts.expectedFacingYaw,
  };
  group.userData.furnitureMeta = meta;
  return group;
}

/**
 * Builds a real-scale, multi-part, bottom-center-pivoted, +Z-facing furniture piece.
 */
export function buildFurniture(kind: FurnitureKind, opts: FurnitureBuildOptions = {}): THREE.Group {
  const g = new THREE.Group();
  const wood = mat(opts.woodColor ?? 0x8f6743, 0.66, 0.04);
  const darkWood = mat(opts.secondaryColor ?? 0x4f3825, 0.68, 0.04);
  const fabric = mat(opts.primaryColor ?? 0xdcd6c8, 0.84, 0.02);
  const fabricDark = mat(opts.accentColor ?? 0xb8b0a0, 0.86, 0.02);
  const white = mat(0xf3f6fa, 0.42, 0.08);
  const offWhite = mat(0xe3e8ef, 0.5, 0.08);
  const steel = mat(opts.metalColor ?? 0x94a3b8, 0.34, 0.65);
  const chrome = mat(0xdce4ee, 0.2, 0.82);
  const slate = mat(0x283444, 0.48, 0.25);

  switch (kind) {
    case 'sofa': {
      // 1.80 x 0.85 x 0.80: 4 feet + base frame + 3 seat cushions + backrest + 2 armrests
      for (const sx of [-0.82, 0.82]) {
        for (const sz of [-0.34, 0.34]) {
          addPartBox(g, 0.07, 0.1, 0.07, sx, 0.05, sz, darkWood);
        }
      }
      addPartBox(g, 1.76, 0.16, 0.8, 0, 0.18, 0, fabricDark);
      // 3 distinct seat cushions (facing +Z)
      for (let i = -1; i <= 1; i++) {
        addPartBox(g, 0.5, 0.14, 0.62, i * 0.52, 0.33, 0.09, fabric);
      }
      // Backrest + 3 back pillows
      addPartBox(g, 1.8, 0.54, 0.18, 0, 0.53, -0.335, fabricDark);
      for (let i = -1; i <= 1; i++) {
        addPartBox(g, 0.49, 0.34, 0.13, i * 0.52, 0.56, -0.19, fabric);
      }
      // Left and right armrests
      addPartBox(g, 0.14, 0.44, 0.85, -0.83, 0.42, 0, fabricDark);
      addPartBox(g, 0.14, 0.44, 0.85, 0.83, 0.42, 0, fabricDark);
      break;
    }

    case 'armchair': {
      // 0.80 x 0.80 x 0.85
      for (const sx of [-0.33, 0.33]) {
        for (const sz of [-0.32, 0.32]) {
          addPartBox(g, 0.06, 0.12, 0.06, sx, 0.06, sz, darkWood);
        }
      }
      addPartBox(g, 0.76, 0.16, 0.76, 0, 0.2, 0, fabricDark);
      addPartBox(g, 0.54, 0.14, 0.58, 0, 0.35, 0.09, fabric);
      addPartBox(g, 0.8, 0.56, 0.17, 0, 0.57, -0.315, fabricDark);
      addPartBox(g, 0.54, 0.38, 0.12, 0, 0.6, -0.18, fabric);
      addPartBox(g, 0.13, 0.46, 0.8, -0.335, 0.45, 0, fabricDark);
      addPartBox(g, 0.13, 0.46, 0.8, 0.335, 0.45, 0, fabricDark);
      break;
    }

    case 'dining_table': {
      // 1.50 x 0.85 x 0.72: tabletop + apron + 4 legs
      addPartBox(g, 1.5, 0.05, 0.85, 0, 0.695, 0, wood);
      addPartBox(g, 1.34, 0.07, 0.7, 0, 0.635, 0, darkWood);
      for (const sx of [-0.66, 0.66]) {
        for (const sz of [-0.34, 0.34]) {
          addPartBox(g, 0.065, 0.67, 0.065, sx, 0.335, sz, darkWood);
        }
      }
      break;
    }

    case 'chair': {
      // 0.45 x 0.45 x 0.85: 4 legs + seat + 2 back posts + backrest panel
      addPartBox(g, 0.04, 0.44, 0.04, -0.19, 0.22, 0.19, darkWood);
      addPartBox(g, 0.04, 0.44, 0.04, 0.19, 0.22, 0.19, darkWood);
      addPartBox(g, 0.04, 0.85, 0.04, -0.19, 0.425, -0.19, darkWood);
      addPartBox(g, 0.04, 0.85, 0.04, 0.19, 0.425, -0.19, darkWood);
      addPartBox(g, 0.45, 0.045, 0.45, 0, 0.45, 0, wood);
      addPartBox(g, 0.38, 0.22, 0.035, 0, 0.72, -0.19, fabric);
      addPartBox(g, 0.36, 0.03, 0.03, 0, 0.56, -0.19, darkWood);
      break;
    }

    case 'low_table': {
      // 1.20 x 0.70 x 0.35: tabletop + under-frame + 4 legs
      addPartBox(g, 1.2, 0.045, 0.7, 0, 0.3275, 0, wood);
      addPartBox(g, 1.02, 0.045, 0.54, 0, 0.285, 0, darkWood);
      for (const sx of [-0.52, 0.52]) {
        for (const sz of [-0.27, 0.27]) {
          addPartBox(g, 0.055, 0.305, 0.055, sx, 0.1525, sz, darkWood);
        }
      }
      break;
    }

    case 'desk': {
      // 1.20 x 0.60 x 0.72: top + modesty panel + left leg frame + right 3-drawer pedestal with handles
      addPartBox(g, 1.2, 0.045, 0.6, 0, 0.6975, 0, wood);
      addPartBox(g, 0.045, 0.675, 0.045, -0.55, 0.3375, -0.25, darkWood);
      addPartBox(g, 0.045, 0.675, 0.045, -0.55, 0.3375, 0.25, darkWood);
      addPartBox(g, 0.04, 0.05, 0.48, -0.55, 0.12, 0, darkWood);
      addPartBox(g, 0.72, 0.38, 0.03, -0.18, 0.48, -0.26, darkWood);
      // Right 3-drawer cabinet
      addPartBox(g, 0.4, 0.65, 0.55, 0.37, 0.345, -0.01, darkWood);
      for (let i = 0; i < 3; i++) {
        const dy = 0.15 + i * 0.2;
        addPartBox(g, 0.36, 0.17, 0.03, 0.37, dy, 0.275, wood);
        addPartBox(g, 0.12, 0.022, 0.03, 0.37, dy, 0.295, chrome);
      }
      break;
    }

    case 'bed': {
      // 1.00 x 2.00 x 0.50: 4 feet + bed frame + headboard + mattress + pillow + folded blanket
      for (const sx of [-0.45, 0.45]) {
        for (const sz of [-0.94, 0.94]) {
          addPartBox(g, 0.06, 0.14, 0.06, sx, 0.07, sz, darkWood);
        }
      }
      addPartBox(g, 1.0, 0.14, 2.0, 0, 0.21, 0, wood);
      addPartBox(g, 1.0, 0.5, 0.07, 0, 0.25, -0.965, darkWood);
      addPartBox(g, 0.94, 0.18, 1.88, 0, 0.37, 0.02, white);
      // Pillow near headboard (-Z)
      addPartBox(g, 0.58, 0.11, 0.34, 0, 0.46, -0.68, offWhite);
      // Blanket covering foot & middle (+Z)
      const blanketMat = mat(opts.accentColor ?? 0x3b6ea5, 0.82, 0.02);
      addPartBox(g, 0.97, 0.07, 1.24, 0, 0.455, 0.34, blanketMat);
      break;
    }

    case 'wardrobe': {
      // 0.90 x 0.50 x 1.80: 4 feet + body + cornice + 2 hinged doors + 2 handles
      for (const sx of [-0.38, 0.38]) {
        for (const sz of [-0.19, 0.19]) {
          addPartBox(g, 0.06, 0.07, 0.06, sx, 0.035, sz, darkWood);
        }
      }
      addPartBox(g, 0.88, 1.69, 0.46, 0, 0.915, -0.02, wood);
      addPartBox(g, 0.9, 0.04, 0.5, 0, 1.78, 0, darkWood);
      // 2 front doors (+Z)
      addPartBox(g, 0.425, 1.62, 0.035, -0.22, 0.91, 0.225, darkWood);
      addPartBox(g, 0.425, 1.62, 0.035, 0.22, 0.91, 0.225, darkWood);
      // 2 vertical handles
      addPartBox(g, 0.022, 0.16, 0.03, -0.04, 0.96, 0.245, chrome);
      addPartBox(g, 0.022, 0.16, 0.03, 0.04, 0.96, 0.245, chrome);
      break;
    }

    case 'bookshelf': {
      // 0.90 x 0.30 x 1.80: 2 sides + back + top + bottom + 4 shelves + colorful books
      addPartBox(g, 0.04, 1.8, 0.3, -0.43, 0.9, 0, darkWood);
      addPartBox(g, 0.04, 1.8, 0.3, 0.43, 0.9, 0, darkWood);
      addPartBox(g, 0.86, 1.76, 0.03, 0, 0.9, -0.135, wood);
      addPartBox(g, 0.9, 0.04, 0.3, 0, 1.78, 0, darkWood);
      addPartBox(g, 0.9, 0.06, 0.3, 0, 0.03, 0, darkWood);
      const bookColors = [0x2b5a8c, 0xa83a32, 0x387854, 0xc7922e, 0x5c477a, 0x3b6e8c];
      for (let s = 0; s < 4; s++) {
        const sy = 0.36 + s * 0.35;
        addPartBox(g, 0.82, 0.03, 0.26, 0, sy, 0.01, wood);
        // Row of varied books on each shelf
        for (let b = 0; b < 4; b++) {
          const bh = 0.2 + ((s + b) % 3) * 0.03;
          const bw = 0.13 + ((s * 2 + b) % 2) * 0.04;
          const bx = -0.28 + b * 0.19;
          addPartBox(
            g,
            bw,
            bh,
            0.2,
            bx,
            sy + 0.015 + bh * 0.5,
            0.02,
            mat(bookColors[(s * 3 + b) % bookColors.length], 0.72, 0.02)
          );
        }
      }
      break;
    }

    case 'fridge': {
      // 0.60 x 0.65 x 1.70: feet + body + upper & lower doors + 2 chrome handles + inner shelf trim
      for (const sx of [-0.24, 0.24]) {
        for (const sz of [-0.26, 0.26]) {
          addPartBox(g, 0.05, 0.04, 0.05, sx, 0.02, sz, slate);
        }
      }
      addPartBox(g, 0.6, 1.66, 0.58, 0, 0.87, -0.035, offWhite);
      // Upper fridge door & lower freezer door (+Z)
      addPartBox(g, 0.58, 1.0, 0.06, 0, 1.18, 0.295, white);
      addPartBox(g, 0.58, 0.58, 0.06, 0, 0.35, 0.295, white);
      // Inner divider shelf strip visible between doors
      addPartBox(g, 0.58, 0.03, 0.05, 0, 0.66, 0.28, steel);
      // Handles
      addPartBox(g, 0.026, 0.32, 0.035, -0.22, 0.96, 0.335, chrome);
      addPartBox(g, 0.026, 0.22, 0.035, -0.22, 0.48, 0.335, chrome);
      break;
    }

    case 'stove': {
      // 0.60 x 0.55 x 0.85: body + cooktop + 2 burner rings + 2 knobs + oven grill door + handle
      addPartBox(g, 0.6, 0.8, 0.52, 0, 0.4, -0.015, offWhite);
      addPartBox(g, 0.6, 0.04, 0.55, 0, 0.82, 0, slate);
      // 2 burner rings on top
      addPartCyl(g, 0.095, 0.095, 0.02, 12, -0.15, 0.84, 0.02, chrome);
      addPartCyl(g, 0.085, 0.085, 0.02, 12, 0.15, 0.84, -0.04, chrome);
      // Front control panel + 2 rotary knobs
      addPartBox(g, 0.58, 0.12, 0.03, 0, 0.72, 0.255, steel);
      addPartCyl(g, 0.024, 0.024, 0.03, 10, -0.16, 0.72, 0.275, slate, Math.PI / 2, 0);
      addPartCyl(g, 0.024, 0.024, 0.03, 10, 0.16, 0.72, 0.275, slate, Math.PI / 2, 0);
      // Oven/grill door + glass window + handle
      addPartBox(g, 0.52, 0.5, 0.035, 0, 0.36, 0.255, slate);
      addPartBox(g, 0.38, 0.24, 0.04, 0, 0.38, 0.26, mat(0x16202e, 0.2, 0.3));
      addPartBox(g, 0.4, 0.026, 0.03, 0, 0.56, 0.28, chrome);
      break;
    }

    case 'counter': {
      // 1.20 x 0.60 x 0.85: kickplate + cabinet body + countertop + 2 doors + 2 handles
      addPartBox(g, 1.16, 0.09, 0.52, 0, 0.045, -0.02, slate);
      addPartBox(g, 1.18, 0.7, 0.56, 0, 0.44, -0.01, white);
      addPartBox(g, 1.2, 0.06, 0.6, 0, 0.82, 0, offWhite);
      addPartBox(g, 0.56, 0.64, 0.03, -0.29, 0.44, 0.275, offWhite);
      addPartBox(g, 0.56, 0.64, 0.03, 0.29, 0.44, 0.275, offWhite);
      addPartBox(g, 0.022, 0.14, 0.025, -0.06, 0.52, 0.295, chrome);
      addPartBox(g, 0.022, 0.14, 0.025, 0.06, 0.52, 0.295, chrome);
      break;
    }

    case 'sink_unit': {
      // 1.20 x 0.60 x 0.85: cabinet + doors + handles + counter rim + recessed steel basin + faucet
      addPartBox(g, 1.16, 0.09, 0.52, 0, 0.045, -0.02, slate);
      addPartBox(g, 1.18, 0.66, 0.56, 0, 0.42, -0.01, white);
      addPartBox(g, 1.2, 0.06, 0.6, 0, 0.78, 0, offWhite);
      // Recessed stainless basin rim
      addPartBox(g, 0.66, 0.03, 0.42, 0, 0.815, 0.02, steel);
      addPartBox(g, 0.58, 0.02, 0.34, 0, 0.822, 0.02, slate);
      // Chrome faucet upright + spout
      addPartCyl(g, 0.018, 0.022, 0.14, 8, 0, 0.88, -0.2, chrome);
      addPartBox(g, 0.03, 0.026, 0.14, 0, 0.94, -0.13, chrome);
      // Cabinet doors & handles
      addPartBox(g, 0.56, 0.6, 0.03, -0.29, 0.42, 0.275, offWhite);
      addPartBox(g, 0.56, 0.6, 0.03, 0.29, 0.42, 0.275, offWhite);
      addPartBox(g, 0.022, 0.14, 0.025, -0.06, 0.48, 0.295, chrome);
      addPartBox(g, 0.022, 0.14, 0.025, 0.06, 0.48, 0.295, chrome);
      break;
    }

    case 'washing_machine': {
      // 0.60 x 0.60 x 0.90: body + top lid + rear control console + 2 knobs + drain hose
      addPartBox(g, 0.6, 0.8, 0.58, 0, 0.4, 0.01, white);
      addPartBox(g, 0.52, 0.035, 0.42, 0, 0.815, 0.06, offWhite);
      addPartBox(g, 0.6, 0.1, 0.14, 0, 0.85, -0.23, steel);
      addPartCyl(g, 0.024, 0.024, 0.03, 10, -0.14, 0.86, -0.155, slate, Math.PI / 2, 0);
      addPartCyl(g, 0.024, 0.024, 0.03, 10, 0.14, 0.86, -0.155, chrome, Math.PI / 2, 0);
      // Side drain hose curved along back-left
      addPartCyl(g, 0.022, 0.022, 0.55, 8, -0.27, 0.32, -0.28, slate);
      break;
    }

    case 'toilet': {
      // 0.40 x 0.70 x 0.75: pedestal + bowl + seat + lid + tank + chrome flush lever
      addPartCyl(g, 0.12, 0.15, 0.26, 10, 0, 0.13, 0.08, white);
      addPartCyl(g, 0.195, 0.13, 0.16, 12, 0, 0.32, 0.13, white);
      addPartBox(g, 0.36, 0.035, 0.42, 0, 0.415, 0.13, offWhite);
      addPartBox(g, 0.34, 0.028, 0.38, 0, 0.445, 0.12, white);
      // Rear cistern tank (-Z)
      addPartBox(g, 0.38, 0.46, 0.2, 0, 0.52, -0.25, white);
      addPartBox(g, 0.4, 0.035, 0.22, 0, 0.7325, -0.25, offWhite);
      // Chrome flush lever on right side of tank
      addPartBox(g, 0.06, 0.02, 0.02, 0.21, 0.66, -0.22, chrome);
      break;
    }

    case 'bathtub': {
      // 1.20 x 0.75 x 0.60: outer shell + 4 rim walls + recessed inner floor + faucet + folded slatted lid
      addPartBox(g, 1.2, 0.12, 0.75, 0, 0.06, 0, offWhite);
      addPartBox(g, 1.2, 0.48, 0.08, 0, 0.36, 0.335, white);
      addPartBox(g, 1.2, 0.48, 0.08, 0, 0.36, -0.335, white);
      addPartBox(g, 0.09, 0.48, 0.59, -0.555, 0.36, 0, white);
      addPartBox(g, 0.09, 0.48, 0.59, 0.555, 0.36, 0, white);
      // Inner recessed water/ceramic basin floor
      addPartBox(g, 1.02, 0.04, 0.59, 0, 0.14, 0, mat(0xd8eef8, 0.22, 0.05));
      // Chrome faucet on left rim
      addPartBox(g, 0.14, 0.08, 0.08, -0.52, 0.62, 0, chrome);
      // Folded Japanese bath lid resting on right end
      addPartBox(g, 0.32, 0.03, 0.71, 0.4, 0.615, 0, mat(0xc4d4e2, 0.55, 0.05));
      break;
    }

    case 'bathroom_sink': {
      // 0.55 x 0.45 x 0.85: cabinet + 2 doors + handles + counter + ceramic basin + faucet
      addPartBox(g, 0.53, 0.74, 0.42, 0, 0.37, -0.01, white);
      addPartBox(g, 0.25, 0.64, 0.03, -0.13, 0.37, 0.205, offWhite);
      addPartBox(g, 0.25, 0.64, 0.03, 0.13, 0.37, 0.205, offWhite);
      addPartBox(g, 0.02, 0.12, 0.025, -0.03, 0.44, 0.22, chrome);
      addPartBox(g, 0.02, 0.12, 0.025, 0.03, 0.44, 0.22, chrome);
      addPartBox(g, 0.55, 0.06, 0.45, 0, 0.77, 0, offWhite);
      addPartCyl(g, 0.17, 0.12, 0.05, 12, 0, 0.805, 0.02, white);
      addPartCyl(g, 0.016, 0.02, 0.1, 8, 0, 0.82, -0.16, chrome);
      addPartBox(g, 0.026, 0.024, 0.1, 0, 0.86, -0.11, chrome);
      break;
    }

    case 'tv_with_stand': {
      // Stand 1.20 x 0.40 x 0.45 + TV 0.90 x 0.10 x 0.55 => total 1.20 x 0.40 x 1.00
      for (const sx of [-0.54, 0.54]) {
        for (const sz of [-0.15, 0.15]) {
          addPartBox(g, 0.05, 0.08, 0.05, sx, 0.04, sz, slate);
        }
      }
      addPartBox(g, 1.2, 0.35, 0.4, 0, 0.255, 0, wood);
      addPartBox(g, 0.56, 0.14, 0.03, 0, 0.25, 0.195, slate); // media bay
      addPartBox(g, 1.2, 0.035, 0.4, 0, 0.4325, 0, darkWood);
      // TV pedestal + frame + glossy dark screen facing +Z
      addPartBox(g, 0.26, 0.05, 0.18, 0, 0.475, -0.02, slate);
      addPartBox(g, 0.08, 0.08, 0.06, 0, 0.52, -0.03, slate);
      addPartBox(g, 0.9, 0.52, 0.07, 0, 0.74, -0.02, slate);
      addPartBox(g, 0.84, 0.46, 0.02, 0, 0.74, 0.02, mat(0x101826, 0.18, 0.35));
      break;
    }

    case 'lamp': {
      // 0.34 x 0.34 x 0.65: base + stem + socket + warm shade
      addPartCyl(g, 0.09, 0.11, 0.05, 12, 0, 0.025, 0, darkWood);
      addPartCyl(g, 0.02, 0.028, 0.38, 10, 0, 0.24, 0, chrome);
      addPartCyl(g, 0.035, 0.035, 0.05, 10, 0, 0.44, 0, slate);
      addPartCyl(g, 0.11, 0.17, 0.22, 14, 0, 0.54, 0, mat(0xfdf3d8, 0.55, 0.02));
      break;
    }

    case 'student_desk': {
      // 0.60 x 0.45 x 0.72: wooden top + steel frame + 4 legs + under-desk shelf + side hook
      addPartBox(g, 0.6, 0.03, 0.45, 0, 0.705, 0, wood);
      addPartBox(g, 0.54, 0.09, 0.39, 0, 0.635, 0, steel);
      addPartBox(g, 0.5, 0.02, 0.35, 0, 0.585, 0, darkWood); // under-shelf
      for (const sx of [-0.26, 0.26]) {
        for (const sz of [-0.18, 0.18]) {
          addPartCyl(g, 0.016, 0.016, 0.69, 8, sx, 0.345, sz, steel);
        }
      }
      addPartBox(g, 0.03, 0.04, 0.02, 0.3, 0.62, 0, chrome); // bag hook
      break;
    }

    case 'student_chair': {
      // 0.40 x 0.40 x 0.80: 4 steel legs + crossbar + molded wood seat + curved back + back struts
      addPartCyl(g, 0.014, 0.014, 0.44, 8, -0.17, 0.22, 0.17, steel);
      addPartCyl(g, 0.014, 0.014, 0.44, 8, 0.17, 0.22, 0.17, steel);
      addPartCyl(g, 0.014, 0.014, 0.78, 8, -0.17, 0.39, -0.17, steel);
      addPartCyl(g, 0.014, 0.014, 0.78, 8, 0.17, 0.39, -0.17, steel);
      addPartBox(g, 0.34, 0.022, 0.022, 0, 0.18, -0.17, steel);
      addPartBox(g, 0.4, 0.032, 0.38, 0, 0.45, 0.01, wood);
      addPartBox(g, 0.38, 0.2, 0.03, 0, 0.7, -0.175, wood);
      break;
    }

    case 'locker': {
      // 0.30 x 0.45 x 1.80: body + recessed door + top/bottom vent louvers + handle + number plate
      const lockerMetal = mat(opts.primaryColor ?? 0x7b8b9c, 0.52, 0.32);
      const lockerDoor = mat(opts.secondaryColor ?? 0x8b9bac, 0.48, 0.32);
      addPartBox(g, 0.3, 1.8, 0.42, 0, 0.9, -0.015, lockerMetal);
      addPartBox(g, 0.27, 1.72, 0.03, 0, 0.9, 0.21, lockerDoor);
      // Top & bottom vent louvers
      addPartBox(g, 0.18, 0.09, 0.018, 0, 1.56, 0.226, slate);
      addPartBox(g, 0.18, 0.09, 0.018, 0, 0.24, 0.226, slate);
      // Handle & number plate
      addPartBox(g, 0.024, 0.11, 0.028, 0.1, 0.96, 0.23, chrome);
      addPartBox(g, 0.08, 0.045, 0.012, 0, 1.68, 0.228, white);
      break;
    }

    case 'blackboard': {
      // 3.60 x 0.05 x 1.20 (bottom centered at y=0 so wall-mount placement at y = floorY + 0.95 is crisp!)
      const boardMat = opts.chalkboardMap
        ? new THREE.MeshStandardMaterial({ map: opts.chalkboardMap, color: 0xffffff, roughness: 0.78 })
        : mat(0x214734, 0.82, 0.02);
      addPartBox(g, 3.5, 1.1, 0.026, 0, 0.6, 0, boardMat);
      // 4 wood frame bars
      addPartBox(g, 3.6, 0.05, 0.048, 0, 1.175, 0, wood);
      addPartBox(g, 3.6, 0.05, 0.048, 0, 0.025, 0, wood);
      addPartBox(g, 0.05, 1.2, 0.048, -1.775, 0.6, 0, wood);
      addPartBox(g, 0.05, 1.2, 0.048, 1.775, 0.6, 0, wood);
      // Chalk tray (+Z) + white chalk + felt eraser
      addPartBox(g, 3.45, 0.028, 0.085, 0, 0.025, 0.045, darkWood);
      addPartBox(g, 0.14, 0.04, 0.05, 0.65, 0.055, 0.045, mat(0x3a4a5e, 0.85, 0.02));
      addPartBox(g, 0.08, 0.015, 0.015, 0.35, 0.045, 0.045, white);
      break;
    }
  }

  return finalizeFurniture(g, kind, opts);
}

/**
 * Convenience helper to compute a tight world-space ColliderBox from a placed furniture piece.
 */
export function computeFurnitureCollider(
  group: THREE.Object3D,
  shrink = 0.02
): { minX: number; minY: number; minZ: number; maxX: number; maxY: number; maxZ: number } {
  group.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(group);
  return {
    minX: box.min.x + shrink,
    minY: box.min.y,
    minZ: box.min.z + shrink,
    maxX: box.max.x - shrink,
    maxY: box.max.y,
    maxZ: box.max.z - shrink,
  };
}
