import * as THREE from 'three';
import { ColliderBox } from '../tsukimidai/config';
import { GAME_CONFIG, INDOOR_PLAYER_SCALE } from '../config/gameConfig';

export type NavFloorId = 'BASEMENT' | '1F' | '2F' | '3F' | 'ATTIC' | 'TOWER' | 'ROOF';

export interface FloorNavLink {
  fromFloor: NavFloorId;
  toFloor: NavFloorId;
  from: { x: number; z: number };
  to: { x: number; z: number };
  width: number;
  cost?: number;
}

export interface NavFloorRect {
  id: string;
  floor: NavFloorId;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface RoomAuditDef {
  id: string;
  name: string;
  floor: NavFloorId;
  anchor: { x: number; z: number };
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
}

export interface DoorAuditDef {
  id: string;
  name: string;
  floor: NavFloorId;
  axis: 'x' | 'z'; // 'x' = opening spans along X at fixed Z; 'z' = opening spans along Z at fixed X
  fixedCoord: number;
  spanStart: number;
  spanEnd: number;
}

export interface StairNavLink {
  bottom: { x: number; z: number };
  top: { x: number; z: number };
  width: number;
}

export interface RoomAuditResult {
  id: string;
  name: string;
  floor: NavFloorId;
  reachable: boolean;
  pathMinWidthM: number;
  ok: boolean;
  note: string;
}

export interface DoorAuditResult {
  id: string;
  name: string;
  floor: NavFloorId;
  clearWidthM: number;
  passable: boolean;
  ok: boolean;
  note: string;
}

export interface NavAuditReport {
  cellSizeM: number;
  capsuleRadiusM: number;
  minWalkwayReqM: number;
  minDoorReqM: number;
  totalWalkableCells: number;
  totalBlockedCells: number;
  rooms: RoomAuditResult[];
  doors: DoorAuditResult[];
  narrowPassages: Array<{ floor: NavFloorId; x: number; z: number; widthM: number; context: string }>;
  allPassed: boolean;
  summary: string;
}

export type LayoutAuditReport = NavAuditReport;

interface FloorGridLayer {
  floor: NavFloorId;
  y: number;
  cols: number;
  rows: number;
  inFloor: Uint8Array; // 1 if inside floor slab
  walkable: Uint8Array; // 1 if clearance >= capsuleRadius
  clearance: Float32Array; // Euclidean distance to nearest static obstacle (m)
}

/**
 * Reusable 0.1 m capsule-aware 2-floor navigation grid for enterable buildings.
 * - Supports clearance measurement, BFS reachability & doorway/walkway auditing.
 * - Provides A* pathfinding across 1F/2F via stair links (ready for creature AI).
 * - Builds an InstancedMesh floor overlay for Dev inspection ("Show walkable grid").
 */
export class BuildingNavGrid {
  public readonly cellSize: number;
  public readonly capsuleRadius: number;
  public readonly minX: number;
  public readonly maxX: number;
  public readonly minZ: number;
  public readonly maxZ: number;
  public readonly cols: number;
  public readonly rows: number;

  private readonly layers: Partial<Record<NavFloorId, FloorGridLayer>> & {
    '1F': FloorGridLayer;
    '2F': FloorGridLayer;
  };
  private readonly stairLink: StairNavLink;
  private readonly atticLink: StairNavLink | null;
  private readonly basementLink: StairNavLink | null;
  private readonly extraFloorLinks: FloorNavLink[];
  private readonly floorY1F: number;
  private readonly floorY2F: number;
  private readonly floorYAttic: number | null;
  private readonly floorYBasement: number | null;
  private readonly floorYById: Partial<Record<NavFloorId, number>>;
  private readonly activeFloors: NavFloorId[];

  constructor(opts: {
    cellSize?: number;
    capsuleRadius?: number;
    bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
    floorRects: NavFloorRect[];
    staticColliders: ColliderBox[];
    stairLink: StairNavLink;
    y1F: number;
    y2F: number;
    atticLink?: StairNavLink;
    yAttic?: number;
    basementLink?: StairNavLink;
    yBasement?: number;
    extraFloors?: Array<{ floor: NavFloorId; y: number }>;
    extraFloorLinks?: FloorNavLink[];
  }) {
    this.cellSize = opts.cellSize ?? 0.1;
    this.capsuleRadius = opts.capsuleRadius ?? GAME_CONFIG.player.capsuleRadius * INDOOR_PLAYER_SCALE;
    this.minX = opts.bounds.minX;
    this.maxX = opts.bounds.maxX;
    this.minZ = opts.bounds.minZ;
    this.maxZ = opts.bounds.maxZ;
    this.cols = Math.ceil((this.maxX - this.minX) / this.cellSize);
    this.rows = Math.ceil((this.maxZ - this.minZ) / this.cellSize);
    this.stairLink = opts.stairLink;
    this.atticLink = opts.atticLink ?? null;
    this.basementLink = opts.basementLink ?? null;
    this.extraFloorLinks = opts.extraFloorLinks ? [...opts.extraFloorLinks] : [];
    this.floorY1F = opts.y1F;
    this.floorY2F = opts.y2F;
    this.floorYAttic = opts.yAttic ?? null;
    this.floorYBasement = opts.yBasement ?? null;
    this.floorYById = {
      '1F': opts.y1F,
      '2F': opts.y2F,
    };

    this.layers = {
      '1F': this.buildLayer('1F', opts.y1F, opts.floorRects, opts.staticColliders),
      '2F': this.buildLayer('2F', opts.y2F, opts.floorRects, opts.staticColliders),
    };
    this.activeFloors = ['1F', '2F'];
    if (opts.yAttic !== undefined && opts.atticLink) {
      this.layers.ATTIC = this.buildLayer('ATTIC', opts.yAttic, opts.floorRects, opts.staticColliders);
      this.floorYById.ATTIC = opts.yAttic;
      this.activeFloors.push('ATTIC');
    }
    if (opts.yBasement !== undefined && opts.basementLink) {
      this.layers.BASEMENT = this.buildLayer('BASEMENT', opts.yBasement, opts.floorRects, opts.staticColliders);
      this.floorYById.BASEMENT = opts.yBasement;
      this.activeFloors.push('BASEMENT');
    }
    if (opts.extraFloors) {
      for (const ef of opts.extraFloors) {
        if (!this.layers[ef.floor]) {
          this.layers[ef.floor] = this.buildLayer(ef.floor, ef.y, opts.floorRects, opts.staticColliders);
          this.floorYById[ef.floor] = ef.y;
          this.activeFloors.push(ef.floor);
        }
      }
    }
  }

  private buildLayer(
    floor: NavFloorId,
    y: number,
    floorRects: NavFloorRect[],
    staticColliders: ColliderBox[]
  ): FloorGridLayer {
    const total = this.cols * this.rows;
    const inFloor = new Uint8Array(total);
    const walkable = new Uint8Array(total);
    const clearance = new Float32Array(total);

    const rects = floorRects.filter((r) => r.floor === floor);
    const capsuleH = GAME_CONFIG.player.capsuleHeightStand * INDOOR_PLAYER_SCALE;
    // Filter colliders that intersect vertical player capsule on this floor (ignoring floors below and headers above head)
    const activeBoxes = staticColliders.filter((b) => {
      if (b.maxY <= y + 0.18) return false; // floor slab / low step-up
      if (b.minY >= y + capsuleH + 0.18) return false; // door lintel / ceiling / upper floor
      return true;
    });

    for (let r = 0; r < this.rows; r++) {
      const wz = this.cellToWorldZ(r);
      for (let c = 0; c < this.cols; c++) {
        const wx = this.cellToWorldX(c);
        const idx = r * this.cols + c;

        let inside = false;
        for (let i = 0; i < rects.length; i++) {
          const fr = rects[i];
          if (wx >= fr.minX && wx <= fr.maxX && wz >= fr.minZ && wz <= fr.maxZ) {
            inside = true;
            break;
          }
        }
        if (!inside) {
          inFloor[idx] = 0;
          walkable[idx] = 0;
          clearance[idx] = 0;
          continue;
        }
        inFloor[idx] = 1;

        let minDistSq = 9999;
        for (let i = 0; i < activeBoxes.length; i++) {
          const b = activeBoxes[i];
          const cx = wx < b.minX ? b.minX : wx > b.maxX ? b.maxX : wx;
          const cz = wz < b.minZ ? b.minZ : wz > b.maxZ ? b.maxZ : wz;
          const dx = wx - cx;
          const dz = wz - cz;
          const dSq = dx * dx + dz * dz;
          if (dSq < minDistSq) {
            minDistSq = dSq;
            if (dSq === 0) break;
          }
        }
        const dist = Math.sqrt(minDistSq);
        clearance[idx] = dist;
        walkable[idx] = dist >= this.capsuleRadius ? 1 : 0;
      }
    }

    return { floor, y, cols: this.cols, rows: this.rows, inFloor, walkable, clearance };
  }

  public worldToCol(x: number): number {
    return Math.max(0, Math.min(this.cols - 1, Math.floor((x - this.minX) / this.cellSize)));
  }

  public worldToRow(z: number): number {
    return Math.max(0, Math.min(this.rows - 1, Math.floor((z - this.minZ) / this.cellSize)));
  }

  public cellToWorldX(col: number): number {
    return this.minX + (col + 0.5) * this.cellSize;
  }

  public cellToWorldZ(row: number): number {
    return this.minZ + (row + 0.5) * this.cellSize;
  }

  public isWalkable(x: number, y: number, z: number): boolean {
    if (x < this.minX || x > this.maxX || z < this.minZ || z > this.maxZ) return false;
    const floor = this.yToFloor(y);
    const layer = this.layers[floor];
    if (!layer) return false;
    const c = this.worldToCol(x);
    const r = this.worldToRow(z);
    return layer.walkable[r * this.cols + c] === 1;
  }

  private encodeNode(floorIdx: number, r: number, c: number): number {
    return (floorIdx * this.rows + r) * this.cols + c;
  }

  private decodeNode(code: number): { floorIdx: number; r: number; c: number } {
    const perFloor = this.rows * this.cols;
    const floorIdx = Math.floor(code / perFloor);
    const rem = code - floorIdx * perFloor;
    const r = Math.floor(rem / this.cols);
    const c = rem - r * this.cols;
    return { floorIdx, r, c };
  }

  private floorToIdx(floor: NavFloorId): number {
    const idx = this.activeFloors.indexOf(floor);
    return idx >= 0 ? idx : 0;
  }

  private getLayerByIdx(floorIdx: number): FloorGridLayer {
    const fl = this.activeFloors[floorIdx] ?? '1F';
    return this.layers[fl] ?? this.layers['1F'];
  }

  private yToFloor(y: number): NavFloorId {
    let bestFloor: NavFloorId = '1F';
    let bestDist = Infinity;
    for (const fl of this.activeFloors) {
      const fy = this.floorYById[fl];
      if (fy === undefined) continue;
      const d = Math.abs(y - fy);
      if (d < bestDist) {
        bestDist = d;
        bestFloor = fl;
      }
    }
    return bestFloor;
  }

  public getFloorY(fl: NavFloorId): number {
    const mapped = this.floorYById[fl];
    if (mapped !== undefined) return mapped;
    if (fl === 'BASEMENT' && this.floorYBasement !== null) return this.floorYBasement;
    if (fl === 'ATTIC' && this.floorYAttic !== null) return this.floorYAttic;
    return fl === '2F' ? this.floorY2F : this.floorY1F;
  }

  private floorIdxToY(floorIdx: number): number {
    const fl = this.activeFloors[floorIdx] ?? '1F';
    return this.getFloorY(fl);
  }

  private resolvePortalEdges(): Array<{ a: number; b: number; width: number; cost: number }> {
    const edges: Array<{ a: number; b: number; width: number; cost: number }> = [];
    const addLink = (
      fromFloor: NavFloorId,
      from: { x: number; z: number },
      toFloor: NavFloorId,
      to: { x: number; z: number },
      width: number,
      cost: number
    ) => {
      const a = this.findNearestWalkableNode(fromFloor, from.x, from.z, 18);
      const b = this.findNearestWalkableNode(toFloor, to.x, to.z, 18);
      if (a >= 0 && b >= 0) edges.push({ a, b, width, cost });
    };
    addLink('1F', this.stairLink.bottom, '2F', this.stairLink.top, this.stairLink.width, 4.8);
    if (this.atticLink) {
      addLink('2F', this.atticLink.bottom, 'ATTIC', this.atticLink.top, this.atticLink.width, 5.2);
    }
    if (this.basementLink) {
      addLink('1F', this.basementLink.top, 'BASEMENT', this.basementLink.bottom, this.basementLink.width, 5.0);
    }
    for (const extra of this.extraFloorLinks) {
      addLink(extra.fromFloor, extra.from, extra.toFloor, extra.to, extra.width, extra.cost ?? 4.8);
    }
    return edges;
  }

  private findNearestWalkableNode(floor: NavFloorId, x: number, z: number, maxRadiusCells = 8): number {
    const layer = this.layers[floor];
    if (!layer) return -1;
    const floorIdx = this.floorToIdx(floor);
    const sc = this.worldToCol(x);
    const sr = this.worldToRow(z);
    if (layer.walkable[sr * this.cols + sc]) {
      return this.encodeNode(floorIdx, sr, sc);
    }
    let bestCode = -1;
    let bestD2 = Infinity;
    for (let dr = -maxRadiusCells; dr <= maxRadiusCells; dr++) {
      const rr = sr + dr;
      if (rr < 0 || rr >= this.rows) continue;
      for (let dc = -maxRadiusCells; dc <= maxRadiusCells; dc++) {
        const cc = sc + dc;
        if (cc < 0 || cc >= this.cols) continue;
        if (layer.walkable[rr * this.cols + cc]) {
          const d2 = dr * dr + dc * dc;
          if (d2 < bestD2) {
            bestD2 = d2;
            bestCode = this.encodeNode(floorIdx, rr, cc);
          }
        }
      }
    }
    return bestCode;
  }

  /**
   * Computes the widest-bottleneck walkable path clearance from start to target (or -1 if unreachable).
   * Uses a max-min bottleneck Dijkstra search so every room is tested through its actual clearest walkway!
   */
  private computeBestPathWidth(startCode: number, goalCode: number): number {
    if (startCode < 0 || goalCode < 0) return -1;
    if (startCode === goalCode) {
      const { floorIdx, r, c } = this.decodeNode(startCode);
      return this.getLayerByIdx(floorIdx).clearance[r * this.cols + c] * 2;
    }

    const totalNodes = this.cols * this.rows * this.activeFloors.length;
    const bestClear = new Float32Array(totalNodes);
    const visited = new Uint8Array(totalNodes);

    const portalEdges = this.resolvePortalEdges();
    const portalMap = new Map<number, Array<{ to: number; width: number; cost: number }>>();
    for (const e of portalEdges) {
      const listA = portalMap.get(e.a) ?? [];
      listA.push({ to: e.b, width: e.width, cost: e.cost });
      portalMap.set(e.a, listA);
      const listB = portalMap.get(e.b) ?? [];
      listB.push({ to: e.a, width: e.width, cost: e.cost });
      portalMap.set(e.b, listB);
    }

    const startInfo = this.decodeNode(startCode);
    bestClear[startCode] = this.getLayerByIdx(startInfo.floorIdx).clearance[startInfo.r * this.cols + startInfo.c];

    // Binary max-heap on bestClear
    const heapCodes: number[] = [startCode];
    const heapVals: number[] = [bestClear[startCode]];
    const push = (code: number, val: number) => {
      let i = heapCodes.length;
      heapCodes.push(code);
      heapVals.push(val);
      while (i > 0) {
        const p = (i - 1) >> 1;
        if (heapVals[p] >= heapVals[i]) break;
        const tc = heapCodes[p];
        const tv = heapVals[p];
        heapCodes[p] = heapCodes[i];
        heapVals[p] = heapVals[i];
        heapCodes[i] = tc;
        heapVals[i] = tv;
        i = p;
      }
    };
    const pop = (): number => {
      const top = heapCodes[0];
      const lastC = heapCodes.pop()!;
      const lastV = heapVals.pop()!;
      if (heapCodes.length > 0) {
        heapCodes[0] = lastC;
        heapVals[0] = lastV;
        let i = 0;
        const n = heapCodes.length;
        while (true) {
          const l = (i << 1) + 1;
          const r = l + 1;
          let largest = i;
          if (l < n && heapVals[l] > heapVals[largest]) largest = l;
          if (r < n && heapVals[r] > heapVals[largest]) largest = r;
          if (largest === i) break;
          const tc = heapCodes[i];
          const tv = heapVals[i];
          heapCodes[i] = heapCodes[largest];
          heapVals[i] = heapVals[largest];
          heapCodes[largest] = tc;
          heapVals[largest] = tv;
          i = largest;
        }
      }
      return top;
    };

    const dirs = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
      [1, 1],
      [1, -1],
      [-1, 1],
      [-1, -1],
    ];

    while (heapCodes.length > 0) {
      const cur = pop();
      if (visited[cur]) continue;
      visited[cur] = 1;
      const curVal = bestClear[cur];
      if (cur === goalCode) return curVal * 2;

      const { floorIdx, r, c } = this.decodeNode(cur);
      const layer = this.getLayerByIdx(floorIdx);

      for (let d = 0; d < dirs.length; d++) {
        const nr = r + dirs[d][0];
        const nc = c + dirs[d][1];
        if (nr < 0 || nr >= this.rows || nc < 0 || nc >= this.cols) continue;
        const nIdx = nr * this.cols + nc;
        if (!layer.walkable[nIdx]) continue;
        const nCode = this.encodeNode(floorIdx, nr, nc);
        if (visited[nCode]) continue;
        const cand = Math.min(curVal, layer.clearance[nIdx]);
        if (cand > bestClear[nCode]) {
          bestClear[nCode] = cand;
          push(nCode, cand);
        }
      }

      // Multi-floor stair / ladder portal transitions
      const portals = portalMap.get(cur);
      if (portals) {
        for (let p = 0; p < portals.length; p++) {
          const edge = portals[p];
          if (visited[edge.to]) continue;
          const cand = Math.min(curVal, edge.width * 0.5);
          if (cand > bestClear[edge.to]) {
            bestClear[edge.to] = cand;
            push(edge.to, cand);
          }
        }
      }
    }

    return -1;
  }

  /**
   * Reusable A* pathfinder across 1F, 2F & optional ATTIC/BASEMENT (ready for creature AI).
   */
  public findPath(
    from: { x: number; y: number; z: number },
    to: { x: number; y: number; z: number }
  ): Array<{ x: number; y: number; z: number }> {
    const startFloor = this.yToFloor(from.y);
    const goalFloor = this.yToFloor(to.y);
    const startCode = this.findNearestWalkableNode(startFloor, from.x, from.z, 22);
    const goalCode = this.findNearestWalkableNode(goalFloor, to.x, to.z, 22);
    if (startCode < 0 || goalCode < 0) return [];

    const totalNodes = this.cols * this.rows * this.activeFloors.length;
    const gScore = new Float32Array(totalNodes);
    gScore.fill(1e9);
    const parent = new Int32Array(totalNodes);
    parent.fill(-1);
    const closed = new Uint8Array(totalNodes);

    const portalEdges = this.resolvePortalEdges();
    const portalMap = new Map<number, Array<{ to: number; width: number; cost: number }>>();
    for (const e of portalEdges) {
      const listA = portalMap.get(e.a) ?? [];
      listA.push({ to: e.b, width: e.width, cost: e.cost });
      portalMap.set(e.a, listA);
      const listB = portalMap.get(e.b) ?? [];
      listB.push({ to: e.a, width: e.width, cost: e.cost });
      portalMap.set(e.b, listB);
    }

    const goalInfo = this.decodeNode(goalCode);
    const goalX = this.cellToWorldX(goalInfo.c);
    const goalZ = this.cellToWorldZ(goalInfo.r);

    const heuristic = (code: number): number => {
      const info = this.decodeNode(code);
      const wx = this.cellToWorldX(info.c);
      const wz = this.cellToWorldZ(info.r);
      const floorPen = info.floorIdx === goalInfo.floorIdx ? 0 : 4.5;
      return Math.hypot(wx - goalX, wz - goalZ) + floorPen;
    };

    gScore[startCode] = 0;
    const heapCodes: number[] = [startCode];
    const heapF: number[] = [heuristic(startCode)];

    const push = (code: number, f: number) => {
      let i = heapCodes.length;
      heapCodes.push(code);
      heapF.push(f);
      while (i > 0) {
        const p = (i - 1) >> 1;
        if (heapF[p] <= heapF[i]) break;
        [heapCodes[p], heapCodes[i]] = [heapCodes[i], heapCodes[p]];
        [heapF[p], heapF[i]] = [heapF[i], heapF[p]];
        i = p;
      }
    };
    const pop = (): number => {
      const top = heapCodes[0];
      const lc = heapCodes.pop()!;
      const lf = heapF.pop()!;
      if (heapCodes.length > 0) {
        heapCodes[0] = lc;
        heapF[0] = lf;
        let i = 0;
        const n = heapCodes.length;
        while (true) {
          const l = (i << 1) + 1;
          const r = l + 1;
          let s = i;
          if (l < n && heapF[l] < heapF[s]) s = l;
          if (r < n && heapF[r] < heapF[s]) s = r;
          if (s === i) break;
          [heapCodes[i], heapCodes[s]] = [heapCodes[s], heapCodes[i]];
          [heapF[i], heapF[s]] = [heapF[s], heapF[i]];
          i = s;
        }
      }
      return top;
    };

    const dirs: Array<[number, number, number]> = [
      [1, 0, this.cellSize],
      [-1, 0, this.cellSize],
      [0, 1, this.cellSize],
      [0, -1, this.cellSize],
      [1, 1, this.cellSize * 1.414],
      [1, -1, this.cellSize * 1.414],
      [-1, 1, this.cellSize * 1.414],
      [-1, -1, this.cellSize * 1.414],
    ];

    let found = false;
    while (heapCodes.length > 0) {
      const cur = pop();
      if (closed[cur]) continue;
      closed[cur] = 1;
      if (cur === goalCode) {
        found = true;
        break;
      }

      const { floorIdx, r, c } = this.decodeNode(cur);
      const layer = this.getLayerByIdx(floorIdx);
      const curG = gScore[cur];

      for (let d = 0; d < dirs.length; d++) {
        const nr = r + dirs[d][0];
        const nc = c + dirs[d][1];
        if (nr < 0 || nr >= this.rows || nc < 0 || nc >= this.cols) continue;
        const nIdx = nr * this.cols + nc;
        if (!layer.walkable[nIdx]) continue;
        const nCode = this.encodeNode(floorIdx, nr, nc);
        if (closed[nCode]) continue;
        // Slight preference for centered paths away from walls
        const wallPenalty = layer.clearance[nIdx] < 0.45 ? 0.04 : 0;
        const nextG = curG + dirs[d][2] + wallPenalty;
        if (nextG < gScore[nCode]) {
          gScore[nCode] = nextG;
          parent[nCode] = cur;
          push(nCode, nextG + heuristic(nCode));
        }
      }

      const portals = portalMap.get(cur);
      if (portals) {
        for (let p = 0; p < portals.length; p++) {
          const edge = portals[p];
          if (closed[edge.to]) continue;
          const nextG = curG + edge.cost;
          if (nextG < gScore[edge.to]) {
            gScore[edge.to] = nextG;
            parent[edge.to] = cur;
            push(edge.to, nextG + heuristic(edge.to));
          }
        }
      }
    }

    if (!found) return [];
    const path: Array<{ x: number; y: number; z: number }> = [];
    let cur = goalCode;
    while (cur >= 0) {
      const info = this.decodeNode(cur);
      path.push({
        x: this.cellToWorldX(info.c),
        y: this.floorIdxToY(info.floorIdx),
        z: this.cellToWorldZ(info.r),
      });
      cur = parent[cur];
    }
    path.reverse();
    return this.smoothPath(path);
  }

  /**
   * Checks if a straight horizontal segment on a floor stays strictly inside walkable cells.
   */
  public isSegmentWalkable(
    floor: NavFloorId,
    x0: number,
    z0: number,
    x1: number,
    z1: number
  ): boolean {
    const layer = this.layers[floor];
    if (!layer) return false;
    const dist = Math.hypot(x1 - x0, z1 - z0);
    const steps = Math.max(2, Math.ceil(dist / (this.cellSize * 0.5)));
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      const wx = x0 + (x1 - x0) * t;
      const wz = z0 + (z1 - z0) * t;
      const c = this.worldToCol(wx);
      const r = this.worldToRow(wz);
      if (!layer.walkable[r * this.cols + c]) return false;
    }
    return true;
  }

  /**
   * String-pulling path smoother that removes 0.1 m grid staircase jitter while preserving
   * exact 1F <-> 2F <-> ATTIC transitions.
   */
  public smoothPath(
    raw: Array<{ x: number; y: number; z: number }>
  ): Array<{ x: number; y: number; z: number }> {
    if (raw.length <= 2) return raw;
    const out: Array<{ x: number; y: number; z: number }> = [raw[0]];
    let anchor = 0;

    while (anchor < raw.length - 1) {
      const a = raw[anchor];
      const aFloor = this.yToFloor(a.y);
      // Preserve explicit floor-change portal step without skipping across stairs/ladders
      const nextFloor = this.yToFloor(raw[anchor + 1].y);
      if (nextFloor !== aFloor) {
        out.push(raw[anchor + 1]);
        anchor += 1;
        continue;
      }

      let furthest = anchor + 1;
      for (let j = raw.length - 1; j > anchor + 1; j--) {
        const b = raw[j];
        const bFloor = this.yToFloor(b.y);
        if (bFloor !== aFloor) continue;
        // Make sure all intermediate nodes between anchor and j stay on the same floor
        let sameFloorSpan = true;
        for (let k = anchor + 1; k < j; k++) {
          const kf = this.yToFloor(raw[k].y);
          if (kf !== aFloor) {
            sameFloorSpan = false;
            break;
          }
        }
        if (!sameFloorSpan) continue;
        if (this.isSegmentWalkable(aFloor, a.x, a.z, b.x, b.z)) {
          furthest = j;
          break;
        }
      }
      out.push(raw[furthest]);
      anchor = furthest;
    }

    return out;
  }

  /**
   * Runs a full clearance & reachability audit across all rooms and doorways.
   */
  public auditLayout(
    spawn: { floor: NavFloorId; x: number; z: number },
    rooms: RoomAuditDef[],
    doors: DoorAuditDef[],
    minWalkwayReqM = 0.9,
    minDoorReqM = 1.0
  ): NavAuditReport {
    const startCode = this.findNearestWalkableNode(spawn.floor, spawn.x, spawn.z, 10);

    let totalWalkableCells = 0;
    let totalBlockedCells = 0;
    for (const fl of this.activeFloors) {
      const layer = this.layers[fl]!;
      for (let i = 0; i < layer.inFloor.length; i++) {
        if (!layer.inFloor[i]) continue;
        if (layer.walkable[i]) totalWalkableCells++;
        else totalBlockedCells++;
      }
    }

    const roomResults: RoomAuditResult[] = [];
    const narrowPassages: NavAuditReport['narrowPassages'] = [];

    for (const rm of rooms) {
      const goalCode = this.findNearestWalkableNode(rm.floor, rm.anchor.x, rm.anchor.z, 8);
      const bestWidth = this.computeBestPathWidth(startCode, goalCode);
      const reachable = bestWidth > 0;
      // Allow slight 0.02m quantization tolerance on 0.1m grid cell centers
      const ok = reachable && bestWidth >= minWalkwayReqM - 0.02;
      if (reachable && !ok) {
        narrowPassages.push({
          floor: rm.floor,
          x: rm.anchor.x,
          z: rm.anchor.z,
          widthM: +bestWidth.toFixed(2),
          context: `Route to ${rm.name}`,
        });
      }
      roomResults.push({
        id: rm.id,
        name: rm.name,
        floor: rm.floor,
        reachable,
        pathMinWidthM: reachable ? +bestWidth.toFixed(2) : 0,
        ok,
        note: !reachable
          ? 'UNREACHABLE'
          : ok
            ? `OK (min passage ${bestWidth.toFixed(2)}m)`
            : `NARROW (${bestWidth.toFixed(2)}m < ${minWalkwayReqM.toFixed(2)}m)`,
      });
    }

    const doorResults: DoorAuditResult[] = [];
    for (const dr of doors) {
      const layer = this.layers[dr.floor];
      if (!layer) continue;
      const nominalW = Math.abs(dr.spanEnd - dr.spanStart);
      // Sample along the doorway line in 0.02m increments and measure continuous obstacle-free span
      const samples = Math.max(20, Math.ceil(nominalW / 0.02));
      let maxClearRun = 0;
      let curRun = 0;
      const step = nominalW / samples;
      let maxCenterClear = 0;

      for (let i = 0; i <= samples; i++) {
        const s = Math.min(dr.spanStart, dr.spanEnd) + i * step;
        const wx = dr.axis === 'x' ? s : dr.fixedCoord;
        const wz = dr.axis === 'x' ? dr.fixedCoord : s;
        const c = this.worldToCol(wx);
        const r = this.worldToRow(wz);
        const clr = layer.clearance[r * this.cols + c];
        if (clr > maxCenterClear) maxCenterClear = clr;
        if (clr > 0.03) {
          curRun += step;
          if (curRun > maxClearRun) maxClearRun = curRun;
        } else {
          curRun = 0;
        }
      }

      // True clear width across opening = max of direct clear-span measurement & medial-axis 2*clearance
      const measuredW = Math.min(nominalW, Math.max(maxClearRun, maxCenterClear * 2));
      const passable = maxCenterClear >= this.capsuleRadius;
      const ok = passable && measuredW >= minDoorReqM - 0.02;
      if (!ok) {
        narrowPassages.push({
          floor: dr.floor,
          x: dr.axis === 'x' ? (dr.spanStart + dr.spanEnd) * 0.5 : dr.fixedCoord,
          z: dr.axis === 'x' ? dr.fixedCoord : (dr.spanStart + dr.spanEnd) * 0.5,
          widthM: +measuredW.toFixed(2),
          context: `Door: ${dr.name}`,
        });
      }
      doorResults.push({
        id: dr.id,
        name: dr.name,
        floor: dr.floor,
        clearWidthM: +measuredW.toFixed(2),
        passable,
        ok,
        note: !passable
          ? 'BLOCKED'
          : ok
            ? `OK (${measuredW.toFixed(2)}m)`
            : `NARROW (${measuredW.toFixed(2)}m < ${minDoorReqM.toFixed(2)}m)`,
      });
    }

    const failedRooms = roomResults.filter((r) => !r.ok).length;
    const failedDoors = doorResults.filter((d) => !d.ok).length;
    const allPassed = failedRooms === 0 && failedDoors === 0;
    const summary = allPassed
      ? `PASS: ${roomResults.length}/${roomResults.length} rooms reachable (>=${minWalkwayReqM}m), ${doorResults.length}/${doorResults.length} doors >=${minDoorReqM}m`
      : `ISSUES: ${failedRooms} room(s), ${failedDoors} door(s) below clearance spec`;

    return {
      cellSizeM: this.cellSize,
      capsuleRadiusM: +this.capsuleRadius.toFixed(4),
      minWalkwayReqM,
      minDoorReqM,
      totalWalkableCells,
      totalBlockedCells,
      rooms: roomResults,
      doors: doorResults,
      narrowPassages,
      allPassed,
      summary,
    };
  }

  /**
   * Builds a fast single-draw-call InstancedMesh overlay showing walkable (green),
   * tight (amber), and blocked (red) 0.1m cells on both 1F and 2F.
   */
  public createDebugOverlayMesh(minWalkwayReqM = 0.9): THREE.Group {
    const group = new THREE.Group();
    group.name = 'nav_grid_debug_overlay';

    let cellCount = 0;
    for (const fl of this.activeFloors) {
      const layer = this.layers[fl]!;
      for (let i = 0; i < layer.inFloor.length; i++) {
        if (layer.inFloor[i]) cellCount++;
      }
    }
    if (cellCount === 0) return group;

    const geo = new THREE.PlaneGeometry(this.cellSize * 0.86, this.cellSize * 0.86);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });

    const inst = new THREE.InstancedMesh(geo, mat, cellCount);
    const dummy = new THREE.Object3D();
    const cOk = new THREE.Color('#2ce874');
    const cTight = new THREE.Color('#f5b030');
    const cBlocked = new THREE.Color('#e84545');

    let idx = 0;
    for (const fl of this.activeFloors) {
      const layer = this.layers[fl]!;
      const yOff = layer.y + 0.032;
      for (let r = 0; r < this.rows; r++) {
        const wz = this.cellToWorldZ(r);
        for (let c = 0; c < this.cols; c++) {
          const ci = r * this.cols + c;
          if (!layer.inFloor[ci]) continue;
          const wx = this.cellToWorldX(c);
          dummy.position.set(wx, yOff, wz);
          dummy.rotation.set(0, 0, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          inst.setMatrixAt(idx, dummy.matrix);

          if (!layer.walkable[ci]) {
            inst.setColorAt(idx, cBlocked);
          } else if (layer.clearance[ci] * 2 < minWalkwayReqM) {
            inst.setColorAt(idx, cTight);
          } else {
            inst.setColorAt(idx, cOk);
          }
          idx++;
        }
      }
    }

    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    inst.computeBoundingSphere();
    group.add(inst);
    return group;
  }
}
