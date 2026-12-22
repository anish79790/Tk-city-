/**
 * Tsukimidai Town Configuration — Self-contained coordinates, palette, roads,
 * pole chains, and neighbor house generator for the unified Tsukimidai world.
 */

export const PALETTE = {
  asphalt: '#cbc9cf',
  curb: '#c8c2b7',
  blockWall: '#eae0ce',
  blockCap: '#cfc1a9',
  plasterLight: '#f3ebdc',
  plasterWarm: '#ebe0cc',
  plasterIvory: '#f0efe9',
  plasterWhite: '#f1f3f2',
  woodDark: '#7d6048',
  woodMid: '#997556',
  woodTrim: '#876950',
  windowGlass: '#9ec0d8',
  windowFrame: '#f2f3f2',
  grass: '#7ec05a',
  grassBank: '#6fb152',
  treeGreenA: '#4ea34a',
  treeGreenB: '#6ec256',
  treeGreenDeep: '#367d3d',
  cherryPink: '#f7bfd2',
  water: '#73c4eb',
  dirt: '#e3c99b',
  sand: '#e8cf9c',
  outline: '#433b35',
  skyTop: '#2482e8',
  skyMid: '#6ec4fc',
  skyBottom: '#dbf3ff',
  fog: '#ceeafa',
  sun: '#ffe092',
  nobitaRoof: '#d8604b',
  kaminariRoof: '#585b62',
  shizukaRoof: '#c8643c',
  suneoRoof: '#6d5299',
  gianRoof: '#be8c62',
  dekisugiRoof: '#6e86a6',
  schoolWall: '#e6e2da',
  shrineRoof: '#6e9979',
  toriiRed: '#d9634d',
  stationCanopy: '#7999b8',
} as const;

export const GENERIC_ROOF_COLORS = [
  '#7e95b0',
  '#7288a3',
  '#bf836b',
  '#cc7e67',
  '#93a0ab',
  '#a38b71',
  '#739e89',
  '#ab7e73',
  '#898ba9',
] as const;

export const GENERIC_WALL_COLORS = [
  '#f3ebdc',
  '#ebe0cc',
  '#f0efe9',
  '#ede5d8',
  '#e9e6df',
] as const;

export const SHOP_AWNING_COLORS = [
  '#e8cc6e',
  '#74a6cf',
  '#e39ab0',
  '#7ab588',
  '#de7a6c',
  '#e6a36e',
  '#9595c7',
] as const;

export const REFERENCE_CAMERA = {
  position: [-88, 92, 88] as [number, number, number],
  lookAt: [12, 0, 2] as [number, number, number],
  frustumSize: 118,
};

export interface Rect2D {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface ColliderBox {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
  label?: string;
}

export type RoofType = 'gable' | 'hip' | 'irimoya' | 'flat';

export interface RoadSegmentConfig {
  id: string;
  axis: 'x' | 'z';
  x: number;
  z: number;
  length: number;
  width: number;
  curbNeg?: boolean;
  curbPos?: boolean;
  hasEdgeLines?: boolean;
  isMain?: boolean;
}

export interface IntersectionConfig {
  x: number;
  z: number;
  mirrorCorner?: [number, number];
  stopDirs?: Array<'px' | 'nx' | 'pz' | 'nz'>;
}

export interface PoleChainConfig {
  points: Array<[number, number]>;
}

export interface GenericHouseSpec {
  id: string;
  x: number;
  z: number;
  width: number;
  depth: number;
  floors: 1 | 2;
  roofType: RoofType;
  roofColor: string;
  wallColor: string;
  wallStyle?: 'plaster' | 'wood';
  rotationY: number;
  hasBalcony: boolean;
  hasFuton?: boolean;
  hasChimney?: boolean;
  hasHedge?: boolean;
  compoundW: number;
  compoundD: number;
  wallStyleFence: 'block' | 'brick' | 'ashlar' | 'cobble' | 'iron_stone' | 'wood' | 'hedge';
  yardGround: 'grass' | 'dirt' | 'concrete';
  seed: number;
}

export function createRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const LANDMARKS = {
  emptyLot: {
    x: -0.8,
    z: 0,
    innerW: 14.4,
    innerD: 15.6,
    wallHeight: 1.9,
  },
  kaminari: {
    x: 13.0,
    z: 0.2,
    width: 7.4,
    depth: 8.4,
    compoundW: 12.2,
    compoundD: 15.6,
  },
  nobita: {
    x: 31.6,
    z: 0.2,
    width: 9.5,
    depth: 7.5,
    compoundW: 16.5,
    compoundD: 14.0,
  },
  suneo: {
    x: 59.5,
    z: 11.2,
    width: 15.0,
    depth: 10.2,
    compoundW: 21.5,
    compoundD: 18.0,
  },
  shizuka: {
    x: -1.2,
    z: -21.2,
    width: 14.0,
    depth: 9.0,
    compoundW: 14.0,
    compoundD: 14.1,
  },
  shizukaNeighborDark: {
    x: 10.95,
    z: -20.6,
    width: 8.6,
    depth: 7.5,
    compoundW: 10.0,
    compoundD: 12.8,
  },
  gian: {
    x: 29.8,
    z: 22.8,
    width: 12.5,
    depth: 9.0,
  },
  dekisugi: {
    x: -20.6,
    z: 20.8,
    width: 10.6,
    depth: 8.6,
    compoundW: 14.6,
    compoundD: 12.4,
  },
  school: {
    x: 47.0,
    z: -31.5,
    compoundW: 44.0,
    compoundD: 29.0,
    buildingW: 30.0,
    buildingD: 9.0,
    buildingH: 10.5,
    gateX: 49.5,
    gateZ: -17.0,
  },
  urayama: {
    x: 3.5,
    z: -81.0,
    hillRadius: 35.4,
    hillHeight: 40.0,
    riverInnerR: 36.0,
    riverOuterR: 39.0,
    shrinePos: { x: 13.3, z: -54.2 },
    southBridge: { x: -0.5, z: -43.7, rotY: 0.107 },
    eastBridge: { x: 40.1, z: -72.8, rotY: 1.35 },
  },
  railway: {
    track1X: -39.2,
    track2X: -41.8,
    zMin: -190,
    zMax: 190,
    crossingZ: -11.0,
    stationX: -34.5,
    stationZ: -25.5,
    platformLen: 24.0,
  },
  river: {
    waterCenterZ: 62.5,
    waterWidth: 16.5,
    bridgeX: -31.5,
    baseballCenter: { x: 18.0, z: 78.5 },
  },
} as const;

export interface LandmarkLabelDef {
  id: string;
  keyNum: number;
  name: string;
  jpName: string;
  pos: [number, number, number];
  teleportPos: [number, number, number];
  teleportYaw: number;
  color: string;
}

export const LANDMARK_LABELS: LandmarkLabelDef[] = [
  {
    id: 'empty_lot',
    keyNum: 1,
    name: 'The Empty Lot',
    jpName: '空き地',
    pos: [0, 5.2, 0],
    teleportPos: [0, 0, 5.5],
    teleportYaw: Math.PI,
    color: '#d9a441',
  },
  {
    id: 'nobita',
    keyNum: 2,
    name: "Nobita's House",
    jpName: '野比家',
    pos: [LANDMARKS.nobita.x, 9.2, LANDMARKS.nobita.z],
    teleportPos: [21.8, 0, 0.5],
    teleportYaw: Math.PI / 2,
    color: PALETTE.nobitaRoof,
  },
  {
    id: 'shizuka',
    keyNum: 3,
    name: "Shizuka's House",
    jpName: '源家',
    pos: [LANDMARKS.shizuka.x, 9.0, LANDMARKS.shizuka.z],
    teleportPos: [LANDMARKS.shizuka.x, 0, -11.5],
    teleportYaw: Math.PI,
    color: PALETTE.shizukaRoof,
  },
  {
    id: 'suneo',
    keyNum: 4,
    name: "Suneo's Mansion",
    jpName: '骨川家',
    pos: [LANDMARKS.suneo.x, 10.5, LANDMARKS.suneo.z],
    teleportPos: [44.2, 0, 14.5],
    teleportYaw: Math.PI / 2,
    color: PALETTE.suneoRoof,
  },
  {
    id: 'gian',
    keyNum: 5,
    name: "Gian's Goda Store",
    jpName: '剛田商店',
    pos: [LANDMARKS.gian.x, 9.2, LANDMARKS.gian.z],
    teleportPos: [LANDMARKS.gian.x, 0, 34.0],
    teleportYaw: Math.PI,
    color: PALETTE.gianRoof,
  },
  {
    id: 'dekisugi',
    keyNum: 6,
    name: "Dekisugi's House",
    jpName: '出木杉家',
    pos: [LANDMARKS.dekisugi.x, 9.0, LANDMARKS.dekisugi.z],
    teleportPos: [LANDMARKS.dekisugi.x, 0, 10.8],
    teleportYaw: 0,
    color: PALETTE.dekisugiRoof,
  },
  {
    id: 'school',
    keyNum: 7,
    name: 'Tsukimidai School',
    jpName: '月見台小学校',
    pos: [LANDMARKS.school.x, 15.0, LANDMARKS.school.z - 4],
    teleportPos: [LANDMARKS.school.gateX, 0, -11.5],
    teleportYaw: Math.PI,
    color: '#9b8d7a',
  },
  {
    id: 'urayama',
    keyNum: 8,
    name: 'Urayama Hill & Shrine',
    jpName: '裏山',
    pos: [LANDMARKS.urayama.x, 46.0, LANDMARKS.urayama.z],
    teleportPos: [-0.8, 0.2, -35.5],
    teleportYaw: Math.PI,
    color: PALETTE.shrineRoof,
  },
  {
    id: 'station',
    keyNum: 9,
    name: 'Tsukimidai Station',
    jpName: '月見台駅',
    pos: [LANDMARKS.railway.stationX, 7.0, LANDMARKS.railway.stationZ],
    teleportPos: [-27.8, 0, LANDMARKS.railway.stationZ],
    teleportYaw: -Math.PI / 2,
    color: PALETTE.stationCanopy,
  },
  {
    id: 'kaminari',
    keyNum: 0,
    name: "Kaminari's House",
    jpName: '神成さん宅',
    pos: [LANDMARKS.kaminari.x, 8.8, LANDMARKS.kaminari.z],
    teleportPos: [LANDMARKS.kaminari.x, 0, 9.5],
    teleportYaw: Math.PI,
    color: PALETTE.kaminariRoof,
  },
  {
    id: 'shopping',
    keyNum: 0,
    name: 'Shopping Street',
    jpName: '商店街',
    pos: [22.0, 7.2, 35.5],
    teleportPos: [20.0, 0, 35.5],
    teleportYaw: Math.PI / 2,
    color: '#d87464',
  },
  {
    id: 'riverbank',
    keyNum: 0,
    name: 'Riverbank & Baseball',
    jpName: '河川敷',
    pos: [LANDMARKS.river.baseballCenter.x, 5.5, LANDMARKS.river.baseballCenter.z],
    teleportPos: [LANDMARKS.river.baseballCenter.x, 0, 70.0],
    teleportYaw: 0,
    color: PALETTE.water,
  },
];

export const ROAD_SEGMENTS: RoadSegmentConfig[] = [
  { id: 'main_x', axis: 'x', x: 18, z: -11.0, length: 220, width: 4.1, curbNeg: true, curbPos: true, hasEdgeLines: true, isMain: true },
  { id: 'mid_x', axis: 'x', x: 12, z: 10.2, length: 168, width: 2.95, curbNeg: true, curbPos: true, hasEdgeLines: true },
  { id: 'north_x', axis: 'x', x: 18, z: -31.5, length: 160, width: 3.0, curbNeg: true, curbPos: true },
  { id: 'shopping_x', axis: 'x', x: 24, z: 35.5, length: 220, width: 4.9, curbNeg: true, curbPos: true, hasEdgeLines: true, isMain: true },
  { id: 'levee_x', axis: 'x', x: 24, z: 47.2, length: 260, width: 3.1, curbNeg: false, curbPos: false, hasEdgeLines: false },
  { id: 'lane_z_22', axis: 'z', x: 21.8, z: 12.2, length: 48.0, width: 2.95, curbNeg: true, curbPos: true, hasEdgeLines: true },
  { id: 'lane_z_school_w', axis: 'z', x: 18.2, z: -20.25, length: 22.5, width: 3.0, curbNeg: true, curbPos: true },
  { id: 'urayama_approach', axis: 'z', x: -0.8, z: -36.0, length: 9.2, width: 2.9, curbNeg: true, curbPos: true },
  { id: 'lane_z_44', axis: 'z', x: 44.2, z: 12.2, length: 48.0, width: 2.95, curbNeg: true, curbPos: true, hasEdgeLines: true },
  { id: 'lane_z_w10', axis: 'z', x: -10.5, z: 12.2, length: 48.0, width: 2.95, curbNeg: true, curbPos: true, hasEdgeLines: true },
  { id: 'lane_z_w10_n', axis: 'z', x: -10.5, z: -21.0, length: 22.0, width: 2.95, curbNeg: true, curbPos: true },
  { id: 'lane_z_rail', axis: 'z', x: -31.5, z: 25.75, length: 114.5, width: 3.5, curbNeg: true, curbPos: true, hasEdgeLines: true },
  { id: 'lane_z_east', axis: 'z', x: 75.5, z: -4.0, length: 108.0, width: 3.2, curbNeg: true, curbPos: true },
  { id: 'lane_z_far_west', axis: 'z', x: -50.5, z: -4.0, length: 136.0, width: 3.2, curbNeg: true, curbPos: true },
];

export const INTERSECTIONS: IntersectionConfig[] = [
  { x: -31.5, z: -11.0, mirrorCorner: [-28.9, -8.2], stopDirs: ['pz', 'nz'] },
  { x: -10.5, z: -11.0, mirrorCorner: [-8.25, -8.2], stopDirs: ['pz'] },
  { x: 18.2, z: -11.0, mirrorCorner: [20.5, -13.9], stopDirs: ['nz'] },
  { x: 21.8, z: -11.0, mirrorCorner: [23.95, -8.2], stopDirs: ['pz'] },
  { x: 44.2, z: -11.0, mirrorCorner: [46.45, -8.2], stopDirs: ['pz'] },
  { x: 75.5, z: -11.0, mirrorCorner: [77.8, -8.2], stopDirs: ['pz', 'nz'] },
  { x: -50.5, z: -11.0, mirrorCorner: [-48.2, -8.2], stopDirs: ['pz', 'nz'] },
  { x: -10.5, z: 10.2, mirrorCorner: [-8.25, 12.45], stopDirs: ['px', 'nx'] },
  { x: 21.8, z: 10.2, mirrorCorner: [23.95, 12.45], stopDirs: ['pz', 'nz'] },
  { x: 44.2, z: 10.2, mirrorCorner: [46.45, 12.45], stopDirs: ['nx'] },
  { x: -10.5, z: 35.5, mirrorCorner: [-8.25, 32.1], stopDirs: ['nz'] },
  { x: 21.8, z: 35.5, mirrorCorner: [23.95, 32.1], stopDirs: ['nz'] },
  { x: 44.2, z: 35.5, mirrorCorner: [46.45, 32.1], stopDirs: ['nz'] },
  { x: -31.5, z: 35.5, mirrorCorner: [-28.9, 32.1], stopDirs: ['px'] },
];

export const POLE_CHAINS: PoleChainConfig[] = [
  // Main horizontal street (north curb, cleanly between -13.05 asphalt and -13.65 walls)
  {
    points: [
      [-55, -13.42],
      [-45.6, -13.42],
      [-26, -13.42],
      [-14.5, -13.42],
      [0.5, -13.42],
      [15.0, -13.42],
      [27.5, -13.42],
      [39.5, -13.42],
      [53.5, -13.42],
      [66.5, -13.42],
      [84.0, -13.42],
    ],
  },
  // Middle residential gali (south curb, cleanly between 11.78 asphalt and 12.35 walls)
  {
    points: [
      [-27, 12.08],
      [-16, 12.08],
      [-6, 12.08],
      [6.5, 12.08],
      [18.5, 12.08],
      [30.5, 12.08],
      [41.0, 12.08],
      [55.0, 12.08],
      [68.0, 12.08],
    ],
  },
  // Shopping street (north curb, cleanly between 32.35 walls and 33.05 asphalt)
  {
    points: [
      [-26, 32.72],
      [-14, 32.72],
      [-3.5, 32.72],
      [8.0, 32.72],
      [18.5, 32.72],
      [30.5, 32.72],
      [41.0, 32.72],
      [54.0, 32.72],
      [68.0, 32.72],
    ],
  },
  // Railway lane (east curb, cleanly between -29.75 asphalt and -28.9 walls)
  {
    points: [
      [-29.36, -42],
      [-29.36, -30.2],
      [-29.36, -15.8],
      [-29.36, -3],
      [-29.36, 7.5],
      [-29.36, 20.5],
      [-29.36, 31],
      [-29.36, 44],
    ],
  },
  // Nobita / Kaminari / Shizuka central gali (west curb, cleanly between 19.65 walls and 20.32 asphalt)
  {
    points: [
      [19.96, -7.2],
      [19.96, 6.2],
      [19.96, 14.0],
      [19.96, 22.8],
      [19.96, 30.8],
    ],
  },
  // Empty Lot / Dekisugi lane (east curb, cleanly between -9.02 asphalt and -8.45 walls)
  {
    points: [
      [-8.72, -7.2],
      [-8.72, 6.8],
      [-8.72, 14.2],
      [-8.72, 23.0],
      [-8.72, 31.0],
    ],
  },
  // Nobita-back / Gian / Suneo lane (west curb, cleanly beside 42.72 asphalt)
  {
    points: [
      [42.38, -7.2],
      [42.38, 6.8],
      [42.38, 14.5],
      [42.38, 23.5],
      [42.38, 30.8],
    ],
  },
  // North school / station lane (south curb, cleanly between -30.0 asphalt and -29.35 walls)
  {
    points: [
      [-26.0, -29.66],
      [-14.5, -29.66],
    ],
  },
  {
    points: [
      [14.0, -29.66],
      [28.0, -29.66],
      [44.0, -29.66],
      [60.0, -29.66],
    ],
  },
];

interface BlockDef {
  id: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  cols: number;
  rows: number;
  rotY: number;
}

const NEIGHBOR_BLOCKS: BlockDef[] = [
  // Pulled tightly up to the narrow road drainage curbs so residential streets feel authentically cozy
  { id: 'west_mid', minX: -28.9, maxX: -12.55, minZ: -8.35, maxZ: 8.15, cols: 1, rows: 1, rotY: Math.PI / 2 },
  { id: 'west_north', minX: -24.2, maxX: -12.55, minZ: -29.35, maxZ: -13.65, cols: 1, rows: 2, rotY: 0 },
  { id: 'south_center', minX: -8.45, maxX: 19.65, minZ: 12.35, maxZ: 32.35, cols: 2, rows: 2, rotY: 0 },
  { id: 'east_north_suneo', minX: 46.25, maxX: 73.3, minZ: -8.35, maxZ: 1.95, cols: 2, rows: 1, rotY: Math.PI },
  { id: 'east_south_suneo', minX: 46.25, maxX: 73.3, minZ: 21.05, maxZ: 32.35, cols: 2, rows: 1, rotY: 0 },
  { id: 'far_east_a', minX: 77.7, maxX: 102.0, minZ: -46.0, maxZ: -13.65, cols: 2, rows: 3, rotY: -Math.PI / 2 },
  { id: 'far_east_b', minX: 77.7, maxX: 102.0, minZ: -8.35, maxZ: 32.35, cols: 2, rows: 4, rotY: -Math.PI / 2 },
  { id: 'far_west_a', minX: -72.0, maxX: -52.7, minZ: -44.0, maxZ: -13.65, cols: 2, rows: 3, rotY: Math.PI / 2 },
  { id: 'far_west_b', minX: -72.0, maxX: -52.7, minZ: -8.35, maxZ: 32.35, cols: 2, rows: 4, rotY: Math.PI / 2 },
  { id: 'rail_west_n', minX: -48.3, maxX: -43.5, minZ: -46.0, maxZ: -13.65, cols: 1, rows: 3, rotY: -Math.PI / 2 },
  { id: 'rail_west_s', minX: -48.3, maxX: -43.5, minZ: -8.35, maxZ: 32.35, cols: 1, rows: 4, rotY: -Math.PI / 2 },
  { id: 'north_school_w', minX: 20.6, maxX: 73.3, minZ: -64.0, maxZ: -47.5, cols: 4, rows: 2, rotY: 0 },
  { id: 'north_station_e', minX: -24.2, maxX: -12.6, minZ: -62.0, maxZ: -33.7, cols: 1, rows: 2, rotY: 0 },
  { id: 'far_north_w', minX: -72.0, maxX: -52.7, minZ: -68.0, maxZ: -46.0, cols: 2, rows: 2, rotY: 0 },
  { id: 'far_north_e', minX: 77.7, maxX: 102.0, minZ: -68.0, maxZ: -48.0, cols: 2, rows: 2, rotY: 0 },
  { id: 'south_west_dek', minX: -28.9, maxX: -12.55, minZ: 27.0, maxZ: 32.35, cols: 1, rows: 1, rotY: 0 },
  { id: 'far_west_shop', minX: -72.0, maxX: -52.7, minZ: 38.6, maxZ: 45.4, cols: 2, rows: 1, rotY: Math.PI },
  { id: 'far_east_shop', minX: 77.7, maxX: 102.0, minZ: 38.6, maxZ: 45.4, cols: 2, rows: 1, rotY: Math.PI },
];

export function generateGenericNeighborHouses(): GenericHouseSpec[] {
  const rng = createRng(13579);
  const roofTypes: RoofType[] = ['gable', 'hip', 'gable', 'irimoya', 'hip', 'flat'];
  const fenceStyles: Array<GenericHouseSpec['wallStyleFence']> = [
    'block',
    'ashlar',
    'cobble',
    'iron_stone',
    'wood',
    'cobble',
    'iron_stone',
    'ashlar',
    'wood',
    'hedge',
  ];
  const out: GenericHouseSpec[] = [];
  let idx = 0;

  for (const blk of NEIGHBOR_BLOCKS) {
    const cellW = (blk.maxX - blk.minX) / blk.cols;
    const cellD = (blk.maxZ - blk.minZ) / blk.rows;
    for (let c = 0; c < blk.cols; c++) {
      for (let r = 0; r < blk.rows; r++) {
        const cx = blk.minX + (c + 0.5) * cellW + (rng() - 0.5) * 0.14;
        const cz = blk.minZ + (r + 0.5) * cellD + (rng() - 0.5) * 0.14;
        // Never overlap the expanded Urayama Hill or its extended river ring
        if (Math.hypot(cx - LANDMARKS.urayama.x, cz - LANDMARKS.urayama.z) < LANDMARKS.urayama.riverOuterR + 6.5) {
          continue;
        }
        const compoundW = Math.max(6.4, Math.min(cellW - 0.18, 15.8));
        const compoundD = Math.max(5.8, Math.min(cellD - 0.18, 15.2));
        // +6% wider & fuller suburban footprints scaled cleanly inside compounds
        const baseW = Math.max(4.8, Math.min(compoundW - 1.85 - rng() * 0.55, 10.6));
        const baseD = Math.max(4.4, Math.min(compoundD - 1.75 - rng() * 0.55, 9.6));
        const width = Math.min(compoundW - 1.35, baseW * 1.06);
        const depth = Math.min(compoundD - 1.35, baseD * 1.05);
        const floors: 1 | 2 = rng() > 0.18 ? 2 : 1;
        const roofType = roofTypes[Math.floor(rng() * roofTypes.length)];
        const roofColor = GENERIC_ROOF_COLORS[Math.floor(rng() * GENERIC_ROOF_COLORS.length)];
        const wallColor = GENERIC_WALL_COLORS[Math.floor(rng() * GENERIC_WALL_COLORS.length)];
        const wallStyle: 'plaster' | 'wood' = roofType === 'irimoya' && rng() > 0.45 ? 'wood' : 'plaster';
        out.push({
          id: `neighbor_${blk.id}_${idx++}`,
          x: Math.round(cx * 100) / 100,
          z: Math.round(cz * 100) / 100,
          width: Math.round(width * 100) / 100,
          depth: Math.round(depth * 100) / 100,
          floors,
          roofType,
          roofColor,
          wallColor: wallStyle === 'wood' ? '#856549' : wallColor,
          wallStyle,
          rotationY: blk.rotY,
          hasBalcony: floors === 2 && rng() > 0.35,
          compoundW: Math.round(compoundW * 100) / 100,
          compoundD: Math.round(compoundD * 100) / 100,
          wallStyleFence: fenceStyles[(idx + Math.floor(rng() * 3)) % fenceStyles.length],
          yardGround: rng() > 0.25 ? 'grass' : 'dirt',
          seed: 3000 + idx * 17,
        });
      }
    }
  }
  return out;
}
