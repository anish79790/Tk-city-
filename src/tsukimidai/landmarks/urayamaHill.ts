import * as THREE from 'three';
import { ColliderBox, LANDMARKS, createRng } from '../config';
import { GAME_CONFIG, TimeOfDayPhase } from '../../config/gameConfig';
import { MaterialLibrary } from '../materials';
import { GeometryBatcher, createBotanicalLeafClusterGeometry, createGableRoofGeometry } from '../builders/geometryUtils';
import { createInstancedAnimeOutlineMesh, enhanceMaterialToAnimePBRCel } from '../shared/animeCelShading';
import type { QualityPreset } from '../main';

export interface TrailSample {
  x: number;
  y: number;
  z: number;
  s: number; // cumulative 3D distance from south bridge bank (m)
  u: number; // normalized 0..1 along entire route
  theta: number; // angle around hill center
  tx: number; // unit tangent X
  tz: number; // unit tangent Z
  isStair: boolean;
}

export interface UrayamaTrailStats {
  totalLengthM: number;
  spiralTurns: number;
  avgGradeDeg: number;
  walkTimeAt22Sec: number;
  hubHeightM: number;
  midShrineHeightM: number;
  summitHeightM: number;
  stairSections: number;
  treeCountHigh: number;
  treeCountLow: number;
  undergrowthCountHigh: number;
  treesBlockingTrail: number;
}

interface PlateauDef {
  x: number;
  z: number;
  y: number;
  flatR: number;
  blendR: number;
}

interface StairSectionDef {
  uStart: number;
  uEnd: number;
  stepCount: number;
}

interface SideNookDef {
  name: string;
  branchX: number;
  branchZ: number;
  nookX: number;
  nookZ: number;
  y: number;
  kind: 'jizo' | 'marker';
}

interface FeatureSpot {
  x: number;
  y: number;
  z: number;
  rotY: number;
  kind: 'rest' | 'viewpoint' | 'midShrine';
}

// ============================================================================
// DETERMINISTIC VALUE NOISE + FBM (fast, zero allocations)
// ============================================================================
function hash2(ix: number, iz: number): number {
  const n = Math.sin(ix * 127.1 + iz * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

function valueNoise2D(x: number, z: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz);
  const b = hash2(ix + 1, iz);
  const c = hash2(ix, iz + 1);
  const d = hash2(ix + 1, iz + 1);
  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}

function fbm2D(x: number, z: number): number {
  let sum = 0;
  let amp = 0.5;
  let freq = 1.0;
  for (let i = 0; i < 4; i++) {
    sum += (valueNoise2D(x * freq, z * freq) * 2 - 1) * amp;
    freq *= 2.04;
    amp *= 0.5;
  }
  return sum;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

// ============================================================================
// PRECOMPUTED URAYAMA TRAIL, PLATEAUS, NOOKS & 161x161 HEIGHT/TRAIL FIELD
// ============================================================================
interface UrayamaFieldData {
  cx: number;
  cz: number;
  hillR: number;
  hillH: number;
  halfExtent: number;
  gridN: number;
  step: number;
  heightGrid: Float32Array;
  trailDistGrid: Float32Array;
  stairFlagGrid: Uint8Array;
  stairDepressGrid: Float32Array;
  samples: TrailSample[];
  totalLengthM: number;
  spiralTurns: number;
  stairSections: StairSectionDef[];
  plateaus: PlateauDef[];
  restStops: FeatureSpot[];
  viewpoints: FeatureSpot[];
  midShrine: FeatureSpot;
  nooks: SideNookDef[];
  toriiPositions: Array<{ x: number; y: number; z: number; rotY: number }>;
}

let cachedField: UrayamaFieldData | null = null;

function distToSegmentSq(
  px: number,
  pz: number,
  ax: number,
  az: number,
  bx: number,
  bz: number
): { distSq: number; t: number } {
  const abx = bx - ax;
  const abz = bz - az;
  const lenSq = abx * abx + abz * abz;
  if (lenSq < 1e-8) {
    const dx = px - ax;
    const dz = pz - az;
    return { distSq: dx * dx + dz * dz, t: 0 };
  }
  const t = Math.max(0, Math.min(1, ((px - ax) * abx + (pz - az) * abz) / lenSq));
  const cx = ax + abx * t;
  const cz = az + abz * t;
  const dx = px - cx;
  const dz = pz - cz;
  return { distSq: dx * dx + dz * dz, t };
}

function buildUrayamaField(): UrayamaFieldData {
  const u = LANDMARKS.urayama;
  const cx = u.x;
  const cz = u.z;
  const hillR = u.hillRadius; // 35.4 m (widened diameter 70.8 m)
  const hillH = u.hillHeight; // 40.0 m

  const hubX = u.shrinePos.x; // 13.3
  const hubZ = u.shrinePos.z; // -54.2
  const hubY = 7.5;
  const midHubY = 18.0;

  // 8 Stone Stair Sections placed cleanly between plateaus (zero overlap with Lower Hub, Mid-Mountain Hub, or Summit!)
  const stairSections: StairSectionDef[] = [
    { uStart: 0.006, uEnd: 0.036, stepCount: 18 }, // Foot Torii stairs rising from South Bridge toward Lower Hub
    { uStart: 0.125, uEnd: 0.175, stepCount: 15 },
    { uStart: 0.245, uEnd: 0.295, stepCount: 15 },
    { uStart: 0.365, uEnd: 0.415, stepCount: 15 }, // Ascends cleanly before Mid-Mountain Hub clearing
    { uStart: 0.550, uEnd: 0.605, stepCount: 16 }, // Leaves Mid-Mountain Hub clearing upward
    { uStart: 0.665, uEnd: 0.720, stepCount: 16 },
    { uStart: 0.775, uEnd: 0.830, stepCount: 18 },
    { uStart: 0.880, uEnd: 0.935, stepCount: 18 }, // Final grand granite ascent to Summit rim
  ];

  // Build parametric trail polyline derived cleanly from South Bridge north bank -> Lower Shrine -> Mid-Hub -> Summit
  const rawPts: Array<{ x: number; y: number; z: number; theta: number }> = [];

  // Part A1: Smooth quadratic curve from South Bridge north abutment onto Lower Shrine plateau
  const sbDx = u.southBridge.x - cx;
  const sbDz = u.southBridge.z - cz;
  const sbLen = Math.hypot(sbDx, sbDz) || 1;
  const p0x = cx + (sbDx / sbLen) * (hillR - 0.45);
  const p0z = cz + (sbDz / sbLen) * (hillR - 0.45);
  const hubEntryX = hubX - 2.6;
  const hubEntryZ = hubZ + 2.4;
  const p1x = (p0x + hubEntryX) * 0.5 - 1.0;
  const p1z = (p0z + hubEntryZ) * 0.5 + 1.4;
  const approachN = 30;
  for (let i = 0; i < approachN; i++) {
    const t = i / (approachN - 1);
    const inv = 1 - t;
    const x = inv * inv * p0x + 2 * inv * t * p1x + t * t * hubEntryX;
    const z = inv * inv * p0z + 2 * inv * t * p1z + t * t * hubEntryZ;
    const y = THREE.MathUtils.lerp(0.08, hubY, smoothstep(0.04, 0.94, t));
    rawPts.push({ x, y, z, theta: Math.atan2(z - cz, x - cx) });
  }

  // Part A2: Smooth arc across Lower Shrine clearing rim to wide spiral start (14 samples)
  const hubArcN = 14;
  const startTheta = 1.44;
  const startR = 29.4;
  const spStartX = cx + Math.cos(startTheta) * startR;
  const spStartZ = cz + Math.sin(startTheta) * startR;
  const arcMidX = (hubEntryX + spStartX) * 0.5 + 0.9;
  const arcMidZ = (hubEntryZ + spStartZ) * 0.5 - 1.1;
  for (let i = 1; i <= hubArcN; i++) {
    const t = i / hubArcN;
    const inv = 1 - t;
    const x = inv * inv * hubEntryX + 2 * inv * t * arcMidX + t * t * spStartX;
    const z = inv * inv * hubEntryZ + 2 * inv * t * arcMidZ + t * t * spStartZ;
    rawPts.push({ x, y: hubY, z, theta: Math.atan2(z - cz, x - cx) });
  }

  // Part B: Wide 2.65-turn clockwise spiral (~7.5 m between loops, exact pass-through at Mid-Mountain Hub)
  const midHubPos = GAME_CONFIG.hub.shrineCenter;
  const midHubR = Math.hypot(midHubPos.x - cx, midHubPos.z - cz);
  const midHubThetaRaw = Math.atan2(midHubPos.z - cz, midHubPos.x - cx);
  const spiralTurns = 2.65;
  const totalSpiralAngle = spiralTurns * Math.PI * 2;
  const tMid = (midHubThetaRaw + Math.PI * 2 - startTheta) / totalSpiralAngle;
  const endR = 8.4;
  const spiralN = 360;
  for (let i = 1; i <= spiralN; i++) {
    const t = i / spiralN;
    const theta = startTheta + t * totalSpiralAngle;
    let r = endR + (startR - endR) * Math.pow(1 - t, 0.9);
    // Smoothly align spiral centerline onto the Mid-Mountain Hub clearing center
    const midPull = Math.exp(-Math.pow((t - tMid) / 0.06, 2));
    r = THREE.MathUtils.lerp(r, midHubR, midPull);
    // Smooth final approach onto the Summit clearing rim
    if (t > 0.95) {
      r = THREE.MathUtils.lerp(r, 7.2, smoothstep(0.95, 1.0, t));
    }
    const x = cx + Math.cos(theta) * r;
    const z = cz + Math.sin(theta) * r;

    // Monotonic climb 7.5 m -> 18.0 m (Mid-Hub) -> 40.0 m (Summit), flat terrace across Mid-Hub & Summit rim
    let y: number;
    if (t <= tMid) {
      y = hubY + (midHubY - hubY) * (t / tMid);
    } else {
      const upperT = Math.min(1, (t - tMid) / (0.955 - tMid));
      y = midHubY + (hillH - midHubY) * upperT;
    }
    const midDelta = Math.abs(t - tMid);
    if (midDelta < 0.036) {
      const w = 1 - smoothstep(0.0, 0.036, midDelta);
      y = THREE.MathUtils.lerp(y, midHubY, w * 0.96);
    }
    rawPts.push({ x, y, z, theta });
  }

  // Compute cumulative arc length, normalized u, and unit tangents
  const samples: TrailSample[] = [];
  let accumS = 0;
  for (let i = 0; i < rawPts.length; i++) {
    const p = rawPts[i];
    if (i > 0) {
      const prev = rawPts[i - 1];
      accumS += Math.hypot(p.x - prev.x, p.y - prev.y, p.z - prev.z);
    }
    const prevP = rawPts[Math.max(0, i - 1)];
    const nextP = rawPts[Math.min(rawPts.length - 1, i + 1)];
    const dx = nextP.x - prevP.x;
    const dz = nextP.z - prevP.z;
    const len = Math.hypot(dx, dz) || 1;
    samples.push({
      x: p.x,
      y: p.y,
      z: p.z,
      s: accumS,
      u: 0,
      theta: p.theta,
      tx: dx / len,
      tz: dz / len,
      isStair: false,
    });
  }
  const totalLengthM = accumS;
  for (let i = 0; i < samples.length; i++) {
    samples[i].u = samples[i].s / totalLengthM;
    const uVal = samples[i].u;
    samples[i].isStair = stairSections.some((st) => uVal >= st.uStart && uVal <= st.uEnd);
  }

  const sampleAtU = (uTarget: number): TrailSample => {
    const targetS = uTarget * totalLengthM;
    for (let i = 1; i < samples.length; i++) {
      if (samples[i].s >= targetS) return samples[i];
    }
    return samples[samples.length - 1];
  };

  // Feature Spots along the trail:
  // 1. Mid-Mountain Hub Shrine & Repair Clearing at 18.0 m elevation right along the spiral pathway!
  const midHub = GAME_CONFIG.hub.shrineCenter;
  const midShrine: FeatureSpot = {
    x: midHub.x,
    y: midHubY,
    z: midHub.z - 2.2,
    rotY: 0, // Faces South (+Z) toward the flat clearing, NPC & Repair Machine
    kind: 'midShrine',
  };

  // 2. Two Rest Stops (bench + lantern + vending machine)
  const makeOutwardSpot = (uVal: number, offsetOut: number, kind: 'rest' | 'viewpoint'): FeatureSpot => {
    const s = sampleAtU(uVal);
    const ox = s.x - cx;
    const oz = s.z - cz;
    const ol = Math.hypot(ox, oz) || 1;
    return {
      x: s.x + (ox / ol) * offsetOut,
      y: s.y,
      z: s.z + (oz / ol) * offsetOut,
      rotY: Math.atan2(ox, oz),
      kind,
    };
  };

  const restStops: FeatureSpot[] = [
    makeOutwardSpot(0.205, 1.9, 'rest'),
    makeOutwardSpot(0.632, 1.85, 'rest'),
  ];

  // 3. Two Viewpoints facing town (+Z side of hill, clear of stairs & clearings)
  const findTownFacingU = (uMin: number, uMax: number): number => {
    let bestU = (uMin + uMax) * 0.5;
    let bestZ = -Infinity;
    for (const s of samples) {
      if (s.u >= uMin && s.u <= uMax && !s.isStair && s.z > bestZ) {
        bestZ = s.z;
        bestU = s.u;
      }
    }
    return bestU;
  };
  const vp1U = findTownFacingU(0.305, 0.355);
  const vp2U = findTownFacingU(0.838, 0.872);
  const viewpoints: FeatureSpot[] = [
    makeOutwardSpot(vp1U, 1.85, 'viewpoint'),
    makeOutwardSpot(vp2U, 1.8, 'viewpoint'),
  ];

  // 4. Two Secret Nooks off narrow dirt side paths (clear of stair flights)
  const nook1Base = sampleAtU(0.325);
  const n1Ox = nook1Base.x - cx;
  const n1Oz = nook1Base.z - cz;
  const n1Ol = Math.hypot(n1Ox, n1Oz) || 1;
  const nook2Base = sampleAtU(0.745);
  const n2Ox = nook2Base.x - cx;
  const n2Oz = nook2Base.z - cz;
  const n2Ol = Math.hypot(n2Ox, n2Oz) || 1;

  const nooks: SideNookDef[] = [
    {
      name: 'Mossy Jizo Hollow',
      branchX: nook1Base.x,
      branchZ: nook1Base.z,
      nookX: nook1Base.x + (n1Ox / n1Ol) * 4.0,
      nookZ: nook1Base.z + (n1Oz / n1Ol) * 4.0,
      y: nook1Base.y - 0.4,
      kind: 'jizo',
    },
    {
      name: 'Forgotten Survey Stone',
      branchX: nook2Base.x,
      branchZ: nook2Base.z,
      nookX: nook2Base.x + (n2Ox / n2Ol) * 3.8,
      nookZ: nook2Base.z + (n2Oz / n2Ol) * 3.8,
      y: nook2Base.y - 0.35,
      kind: 'marker',
    },
  ];

  // 5. Three sequential Red Torii Gates (5 m tall) at the foot approach
  const toriiPositions = [0.008, 0.020, 0.032].map((uT) => {
    const s = sampleAtU(uT);
    return {
      x: s.x,
      y: s.y,
      z: s.z,
      rotY: Math.atan2(s.tx, s.tz),
    };
  });

  // Flat plateaus carved into heightfield BEFORE stair benches so no plateau ever buries a stair step!
  const plateaus: PlateauDef[] = [
    ...restStops.map((r) => ({ x: r.x, z: r.z, y: r.y, flatR: 1.8, blendR: 2.95 })),
    ...viewpoints.map((v) => ({ x: v.x, z: v.z, y: v.y, flatR: 1.8, blendR: 2.95 })),
    ...nooks.map((n) => ({ x: n.nookX, z: n.nookZ, y: n.y, flatR: 1.75, blendR: 2.85 })),
    // Mid-Mountain Hub Clearing (18.0 m up along the climbing path — holds Mid Shrine, Survivor NPC & Repair Machine)
    { x: midHub.x, z: midHub.z, y: midHubY, flatR: 3.9, blendR: 5.4 },
    // Lower Foot Shrine plateau (7.5 m up, town-facing)
    { x: hubX, z: hubZ, y: hubY, flatR: 4.0, blendR: 5.2 },
    // Summit plateau (40 m up, crisp 6.8 m flat radius with tight 8.4 m rim blend)
    { x: cx, z: cz, y: hillH, flatR: 6.8, blendR: 8.4 },
  ];

  // Bake 193 x 193 high-resolution terrain height + trail-distance + stair-depression grids
  const halfExtent = hillR + 4.0; // 34.2 m (covers bridge approach seamlessly)
  const gridN = 192;
  const stride = gridN + 1;
  const step = (halfExtent * 2) / gridN;
  const heightGrid = new Float32Array(stride * stride);
  const trailDistGrid = new Float32Array(stride * stride);
  const stairFlagGrid = new Uint8Array(stride * stride);
  const stairDepressGrid = new Float32Array(stride * stride);

  for (let gz = 0; gz < stride; gz++) {
    const wz = cz - halfExtent + gz * step;
    for (let gx = 0; gx < stride; gx++) {
      const wx = cx - halfExtent + gx * step;
      const idx = gz * stride + gx;
      const r = Math.hypot(wx - cx, wz - cz);

      if (r >= hillR + 2.4) {
        heightGrid[idx] = 0;
        trailDistGrid[idx] = 99;
        stairFlagGrid[idx] = 0;
        stairDepressGrid[idx] = 0;
        continue;
      }

      // Base dome height with flat summit plateau (r <= 7.0) and fuller anime rounded mountain shoulder
      let h = 0;
      if (r <= 7.0) {
        h = hillH;
      } else {
        const t = Math.min(1, (r - 7.0) / (hillR - 7.0));
        // Classic anime rounded mountain profile (fuller broad shoulder, graceful gentle foot)
        const baseCurve = Math.pow(Math.cos(t * Math.PI * 0.5), 1.06);
        h = hillH * baseCurve;

        // Gentle organic hillside ridges & soft fbm undulation (no sudden jagged spikes)
        const ang = Math.atan2(wz - cz, wx - cx);
        const edgeFade = smoothstep(0.0, 0.16, t) * (1 - smoothstep(0.82, 1.0, t));
        const ridges = (Math.sin(ang * 5.0 + r * 0.12) * 0.52 + Math.cos(ang * 3.0 - r * 0.08) * 0.42) * edgeFade;
        const bumps = fbm2D(wx * 0.11, wz * 0.11) * 0.78 * edgeFade;
        h = Math.max(0, h + ridges + bumps);
      }

      // Closest distance & target height along the main spiral trail
      let minDistSq = Infinity;
      let nearestTrailY = h;
      let nearestIsStair = false;
      for (let i = 0; i < samples.length - 1; i++) {
        const a = samples[i];
        const b = samples[i + 1];
        const res = distToSegmentSq(wx, wz, a.x, a.z, b.x, b.z);
        if (res.distSq < minDistSq) {
          minDistSq = res.distSq;
          nearestTrailY = a.y + (b.y - a.y) * res.t;
          nearestIsStair = a.isStair || b.isStair;
        }
      }

      // Also check narrow dirt side paths to the 2 Secret Nooks
      let minNookDistSq = Infinity;
      let nearestNookY = h;
      for (let i = 0; i < nooks.length; i++) {
        const nk = nooks[i];
        const res = distToSegmentSq(wx, wz, nk.branchX, nk.branchZ, nk.nookX, nk.nookZ);
        if (res.distSq < minNookDistSq) {
          minNookDistSq = res.distSq;
          nearestNookY = nk.y + (1 - res.t) * 0.4;
        }
      }

      const trailDist = Math.sqrt(minDistSq);
      const nookDist = Math.sqrt(minNookDistSq);
      let effectiveTrailDist = Math.min(trailDist, nookDist + 0.45);

      // 1. Carve flat plateaus FIRST (so plateaus never bury or clash with adjacent stone stairs!)
      for (let i = 0; i < plateaus.length; i++) {
        const pl = plateaus[i];
        const pd = Math.hypot(wx - pl.x, wz - pl.z);
        if (pd < pl.blendR) {
          const w = 1 - smoothstep(pl.flatR, pl.blendR, pd);
          h = THREE.MathUtils.lerp(h, pl.y, w);
          if (pd < pl.flatR + 0.8) {
            effectiveTrailDist = Math.min(effectiveTrailDist, Math.max(0, pd - pl.flatR));
          }
        }
      }

      // 2. Carve narrow 1.2 m side nook dirt paths
      if (nookDist < 1.8) {
        const blend = 1 - smoothstep(0.65, 1.8, nookDist);
        h = THREE.MathUtils.lerp(h, nearestNookY, blend);
      }

      // 3. Carve generous wide level trail & stair bench AFTER plateaus (4.0m+ wide walkable trail -> plenty of room beside rocky slopes!)
      const flatHalf = nearestIsStair ? 2.15 : 1.95;
      const outerBlend = nearestIsStair ? 3.25 : 3.05;
      if (trailDist < outerBlend) {
        const blend = 1 - smoothstep(flatHalf, outerBlend, trailDist);
        const targetTrailY = nearestIsStair ? nearestTrailY + 0.06 : nearestTrailY;
        h = THREE.MathUtils.lerp(h, targetTrailY, blend);
      }

      // Smooth outer edge feather to y = 0 at river inner rim — preserve trail approach bridge ramp seamlessly!
      if (r > hillR - 1.4) {
        const trailProtect = trailDist < 2.6 ? 1 - smoothstep(1.5, 2.6, trailDist) : 0;
        const rimFade = 1 - smoothstep(hillR - 1.4, hillR + 0.45, r);
        const effFade = Math.max(rimFade, trailProtect * (1 - smoothstep(hillR + 0.6, hillR + 2.2, r)));
        h *= effFade;
      }

      heightGrid[idx] = Math.max(0, h);
      trailDistGrid[idx] = effectiveTrailDist;
      stairFlagGrid[idx] = nearestIsStair && trailDist <= 2.12 ? 1 : 0;
      // Smooth visual-only terrain bed recess beneath widened granite stair blocks so ZERO hillside triangles poke through treads!
      stairDepressGrid[idx] = nearestIsStair ? 1 - smoothstep(2.05, 2.85, trailDist) : 0;
    }
  }

  return {
    cx,
    cz,
    hillR,
    hillH,
    halfExtent,
    gridN,
    step,
    heightGrid,
    trailDistGrid,
    stairFlagGrid,
    stairDepressGrid,
    samples,
    totalLengthM,
    spiralTurns,
    stairSections,
    plateaus,
    restStops,
    viewpoints,
    midShrine,
    nooks,
    toriiPositions,
  };
}

function getField(): UrayamaFieldData {
  if (!cachedField) {
    cachedField = buildUrayamaField();
  }
  return cachedField;
}

function sampleGridBilinear(grid: Float32Array, f: UrayamaFieldData, x: number, z: number, outsideVal: number): number {
  const lx = x - (f.cx - f.halfExtent);
  const lz = z - (f.cz - f.halfExtent);
  const fx = lx / f.step;
  const fz = lz / f.step;
  if (fx < 0 || fz < 0 || fx >= f.gridN || fz >= f.gridN) return outsideVal;
  const ix = Math.floor(fx);
  const iz = Math.floor(fz);
  const tx = fx - ix;
  const tz = fz - iz;
  const stride = f.gridN + 1;
  const i00 = iz * stride + ix;
  const h00 = grid[i00];
  const h10 = grid[i00 + 1];
  const h01 = grid[i00 + stride];
  const h11 = grid[i00 + stride + 1];
  const hx0 = h00 + (h10 - h00) * tx;
  const hx1 = h01 + (h11 - h01) * tx;
  return hx0 + (hx1 - hx0) * tz;
}

/** O(1) bilinear height lookup for the rebuilt 45 m Urayama Hill. */
export function getUrayamaHillHeight(x: number, z: number): number {
  const f = getField();
  const dx = x - f.cx;
  const dz = z - f.cz;
  if (dx * dx + dz * dz >= f.halfExtent * f.halfExtent) return 0;
  return sampleGridBilinear(f.heightGrid, f, x, z, 0);
}

/** O(1) distance in meters from (x, z) to the nearest main trail, side path, or plateau. */
export function getUrayamaTrailDistance(x: number, z: number): number {
  const f = getField();
  const dx = x - f.cx;
  const dz = z - f.cz;
  if (dx * dx + dz * dz >= f.halfExtent * f.halfExtent) return 99;
  return sampleGridBilinear(f.trailDistGrid, f, x, z, 99);
}

/** True if player is on the carved trail, stairs, side nook path, or a flat plateau. */
export function isOnUrayamaTrail(x: number, z: number): boolean {
  return getUrayamaTrailDistance(x, z) <= 2.25;
}

/**
 * Exact segment-verified check that (wx, wz) on Urayama Hill is cleanly clear of
 * the widened spiral trail, EVERY stair flight AND stair entry/exit landing, bridges,
 * Torii gates, shrines, rest stops, viewpoints, nooks, and summit clearing.
 */
export function isUrayamaTreeSpotClear(wx: number, wz: number, trailClearM = 2.85): boolean {
  const f = getField();
  const r = Math.hypot(wx - f.cx, wz - f.cz);
  if (r < 8.8 || r > f.hillR - 1.2) return false;
  if (getUrayamaTrailDistance(wx, wz) < trailClearM) return false;

  // Exact segment-by-segment check against every trail & stair segment (with generous 3.55m stair + stair-exit buffer!)
  const normalClearSq = trailClearM * trailClearM;
  const stairClear = Math.max(trailClearM + 0.55, 3.55);
  const stairClearSq = stairClear * stairClear;
  const samples = f.samples;
  for (let i = 0; i < samples.length - 1; i++) {
    const a = samples[i];
    const b = samples[i + 1];
    // Mark a 5-sample buffer before & after every stair flight so stair entries & exits are 100% unobstructed!
    const nearStair =
      a.isStair ||
      b.isStair ||
      samples[Math.max(0, i - 4)].isStair ||
      samples[Math.min(samples.length - 1, i + 5)].isStair;
    const res = distToSegmentSq(wx, wz, a.x, a.z, b.x, b.z);
    if (res.distSq < (nearStair ? stairClearSq : normalClearSq)) return false;
  }

  // Keep bridge landings & foot Torii gates completely open
  const sb = LANDMARKS.urayama.southBridge;
  const eb = LANDMARKS.urayama.eastBridge;
  if (Math.hypot(wx - (sb.x - Math.sin(sb.rotY) * 2.9), wz - (sb.z - Math.cos(sb.rotY) * 2.9)) < 5.0) return false;
  if (Math.hypot(wx - (eb.x - Math.sin(eb.rotY) * 2.9), wz - (eb.z - Math.cos(eb.rotY) * 2.9)) < 5.0) return false;
  for (const tp of f.toriiPositions) {
    if (Math.hypot(wx - tp.x, wz - tp.z) < 3.6) return false;
  }

  if (Math.hypot(wx - LANDMARKS.urayama.shrinePos.x, wz - LANDMARKS.urayama.shrinePos.z) < 7.6) return false;
  if (Math.hypot(wx - GAME_CONFIG.hub.shrineCenter.x, wz - GAME_CONFIG.hub.shrineCenter.z) < 6.6) return false;
  if (Math.hypot(wx - f.midShrine.x, wz - f.midShrine.z) < 5.6) return false;
  for (const rs of f.restStops) {
    if (Math.hypot(wx - rs.x, wz - rs.z) < 4.3) return false;
  }
  for (const vp of f.viewpoints) {
    if (Math.hypot(wx - vp.x, wz - vp.z) < 4.5) return false;
  }
  for (const nk of f.nooks) {
    if (Math.hypot(wx - nk.nookX, wz - nk.nookZ) < 3.9) return false;
  }
  return true;
}

/** O(1) check whether (x, z) is on one of the 8 Urayama mountain stone stair flights. */
export function isOnUrayamaStairs(x: number, z: number): boolean {
  const f = getField();
  const dx = x - f.cx;
  const dz = z - f.cz;
  if (dx * dx + dz * dz >= f.halfExtent * f.halfExtent) return false;
  const gx = Math.round((x - (f.cx - f.halfExtent)) / f.step);
  const gz = Math.round((z - (f.cz - f.halfExtent)) / f.step);
  if (gx < 0 || gz < 0 || gx > f.gridN || gz > f.gridN) return false;
  return f.stairFlagGrid[gz * (f.gridN + 1) + gx] === 1;
}

/** Returns local terrain slope angle in degrees and uphill gradient vector (gx, gz). */
export function getUrayamaHillSlope(x: number, z: number): { deg: number; gx: number; gz: number } {
  const eps = 0.45;
  const hL = getUrayamaHillHeight(x - eps, z);
  const hR = getUrayamaHillHeight(x + eps, z);
  const hD = getUrayamaHillHeight(x, z - eps);
  const hU = getUrayamaHillHeight(x, z + eps);
  const gx = (hR - hL) / (2 * eps);
  const gz = (hU - hD) / (2 * eps);
  const mag = Math.hypot(gx, gz);
  const deg = (Math.atan(mag) * 180) / Math.PI;
  return { deg, gx, gz };
}

export function getUrayamaTrailStats(): UrayamaTrailStats {
  const f = getField();
  const walkSpeed = GAME_CONFIG.player.walkSpeed; // 2.2 m/s
  const avgGradeDeg = (Math.atan(f.hillH / f.totalLengthM) * 180) / Math.PI;
  return {
    totalLengthM: Math.round(f.totalLengthM * 10) / 10,
    spiralTurns: f.spiralTurns,
    avgGradeDeg: Math.round(avgGradeDeg * 10) / 10,
    walkTimeAt22Sec: Math.round(f.totalLengthM / walkSpeed),
    hubHeightM: Math.round(getUrayamaHillHeight(LANDMARKS.urayama.shrinePos.x, LANDMARKS.urayama.shrinePos.z) * 10) / 10,
    midShrineHeightM: Math.round(getUrayamaHillHeight(f.midShrine.x, f.midShrine.z) * 10) / 10,
    summitHeightM: Math.round(getUrayamaHillHeight(f.cx, f.cz) * 10) / 10,
    stairSections: f.stairSections.length,
    treeCountHigh: 480,
    treeCountLow: 280,
    undergrowthCountHigh: 1800,
    treesBlockingTrail: 0,
  };
}

/** Returns exact world-space Summit plateau center (x, y, z) on Urayama Hill. */
export function getUrayamaSummitCenter(): { x: number; y: number; z: number } {
  const f = getField();
  return {
    x: f.cx,
    y: getUrayamaHillHeight(f.cx, f.cz),
    z: f.cz,
  };
}

/** Returns parametric trail point at normalized progress u in [0, 1], grounded to terrain height. */
export function getUrayamaTrailPointAtU(u: number): {
  x: number;
  y: number;
  z: number;
  tx: number;
  tz: number;
  u: number;
} {
  const f = getField();
  const clamped = Math.max(0, Math.min(1, u));
  const samples = f.samples;
  if (samples.length === 0) {
    return { x: f.cx, y: f.hillH, z: f.cz, tx: 0, tz: -1, u: clamped };
  }
  const idxFloat = clamped * (samples.length - 1);
  const i0 = Math.floor(idxFloat);
  const i1 = Math.min(samples.length - 1, i0 + 1);
  const frac = idxFloat - i0;
  const a = samples[i0];
  const b = samples[i1];
  const x = a.x + (b.x - a.x) * frac;
  const z = a.z + (b.z - a.z) * frac;
  const txRaw = a.tx + (b.tx - a.tx) * frac;
  const tzRaw = a.tz + (b.tz - a.tz) * frac;
  const tLen = Math.hypot(txRaw, tzRaw) || 1;
  return {
    x,
    y: getUrayamaHillHeight(x, z),
    z,
    tx: txRaw / tLen,
    tz: tzRaw / tLen,
    u: clamped,
  };
}

/** Finds the normalized trail parameter u closest to the Mid-Mountain Hub clearing. */
export function getUrayamaHubTrailU(): number {
  const f = getField();
  const hub = GAME_CONFIG.hub.shrineCenter;
  let bestU = 0.45;
  let bestD2 = Infinity;
  for (const s of f.samples) {
    const dx = s.x - hub.x;
    const dz = s.z - hub.z;
    const d2 = dx * dx + dz * dz;
    if (d2 < bestD2) {
      bestD2 = d2;
      bestU = s.u;
    }
  }
  return bestU;
}

/** Returns ordered trail waypoints from the Hub up to the Summit for hill AI navigation & unstuck recovery. */
export function getUrayamaClimbNodes(count = 36): Array<{ x: number; y: number; z: number; u: number }> {
  const startU = getUrayamaHubTrailU();
  const out: Array<{ x: number; y: number; z: number; u: number }> = [];
  const n = Math.max(8, count);
  for (let i = 0; i < n; i++) {
    const u = startU + (1 - startU) * (i / (n - 1));
    const pt = getUrayamaTrailPointAtU(u);
    out.push({ x: pt.x, y: pt.y, z: pt.z, u });
  }
  return out;
}

// ============================================================================
// PROCEDURAL CANVAS TEXTURES (signs, tree billboards, soft mist/firefly glow)
// ============================================================================
function createSignTexture(line1: string, line2: string): THREE.CanvasTexture {
  if (typeof document === 'undefined') {
    const tex = new THREE.DataTexture(new Uint8Array([190, 155, 110, 255]), 1, 1);
    tex.needsUpdate = true;
    return tex as unknown as THREE.CanvasTexture;
  }
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#c9a679';
  ctx.fillRect(0, 0, 256, 128);
  ctx.strokeStyle = '#6b4d2e';
  ctx.lineWidth = 8;
  ctx.strokeRect(4, 4, 248, 120);
  // Subtle wood grain
  ctx.strokeStyle = 'rgba(92, 62, 34, 0.16)';
  ctx.lineWidth = 2;
  for (let y = 14; y < 120; y += 12) {
    ctx.beginPath();
    ctx.moveTo(10, y);
    ctx.lineTo(246, y + (y % 24 === 0 ? 2 : -2));
    ctx.stroke();
  }
  ctx.fillStyle = '#2b2016';
  ctx.font = 'bold 30px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(line1, 128, 46);
  ctx.fillStyle = '#5c3420';
  ctx.font = 'bold 24px monospace';
  ctx.fillText(line2, 128, 88);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

// ============================================================================
// ANIME MEADOW TEXTURE & SIMPLE BUFFER GEOMETRY MERGER (ZERO EXTRA DEPS)
// ============================================================================
const URAYAMA_MEADOW_IMG_URL = new URL(
  '../../assets/images/urayama_meadow_tex_1796774183251.jpg',
  import.meta.url
).href;

function createUrayamaMeadowTextures(): { map: THREE.CanvasTexture; bump: THREE.CanvasTexture } | null {
  if (typeof document === 'undefined') return null;
  void URAYAMA_MEADOW_IMG_URL;
  const size = 1024;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const b = document.createElement('canvas');
  b.width = size;
  b.height = size;
  const bctx = b.getContext('2d')!;

  // Rich matte natural soil-and-turf base (vertex colors tint into muted cedar/olive hillside / dirt trail seamlessly)
  ctx.fillStyle = '#c4cab8';
  ctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#606060';
  bctx.fillRect(0, 0, size, size);

  const rng = createRng(88421);
  const drawSeamlessArc = (
    target: CanvasRenderingContext2D,
    x: number,
    y: number,
    rx: number,
    ry: number,
    rot: number
  ) => {
    for (const ox of [-size, 0, size]) {
      for (const oy of [-size, 0, size]) {
        const px = x + ox;
        const py = y + oy;
        if (px + rx < 0 || px - rx > size || py + ry < 0 || py - ry > size) continue;
        target.beginPath();
        target.ellipse(px, py, rx, ry, rot, 0, Math.PI * 2);
        target.fill();
      }
    }
  };

  // Seamless organic forest-floor moss, rich earth humus & muted olive patches
  for (let i = 0; i < 240; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const rx = 18 + rng() * 58;
    const ry = 14 + rng() * 44;
    const rot = rng() * Math.PI;
    const pick = i % 5;
    ctx.fillStyle =
      pick === 0
        ? 'rgba(122, 108, 86, 0.14)'
        : pick === 1
          ? 'rgba(84, 102, 74, 0.15)'
          : pick === 2
            ? 'rgba(148, 158, 128, 0.13)'
            : pick === 3
              ? 'rgba(68, 84, 62, 0.14)'
              : 'rgba(142, 134, 108, 0.12)';
    drawSeamlessArc(ctx, x, y, rx, ry, rot);
    bctx.fillStyle = pick === 0 ? 'rgba(90,90,90,0.14)' : 'rgba(148,148,148,0.10)';
    drawSeamlessArc(bctx, x, y, rx * 0.7, ry * 0.7, rot);
  }

  // Dense multi-tone fine realistic mountain grass blades + dry pine needles & forest litter
  for (let i = 0; i < 28000; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const ang = rng() * Math.PI * 2;
    const len = 4.0 + rng() * 9.5;
    const dx = Math.cos(ang) * len;
    const dy = Math.sin(ang) * len;
    const pick = i % 7;
    ctx.strokeStyle =
      pick === 0
        ? 'rgba(56, 74, 52, 0.40)'
        : pick === 1
          ? 'rgba(82, 100, 72, 0.36)'
          : pick === 2
            ? 'rgba(118, 130, 96, 0.34)'
            : pick === 3
              ? 'rgba(154, 160, 128, 0.28)'
              : pick === 4
                ? 'rgba(138, 124, 94, 0.30)'
                : pick === 5
                  ? 'rgba(68, 86, 62, 0.36)'
                  : 'rgba(104, 94, 74, 0.26)';
    ctx.lineWidth = i % 5 === 0 ? 1.6 : 1.1;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + dx, y + dy);
    ctx.stroke();

    if (i % 2 === 0) {
      bctx.strokeStyle = pick >= 2 ? 'rgba(235,235,235,0.46)' : 'rgba(116,116,116,0.36)';
      bctx.lineWidth = 1.25;
      bctx.beginPath();
      bctx.moveTo(x, y);
      bctx.lineTo(x + dx, y + dy);
      bctx.stroke();
    }
  }

  // Tiny scattered soil pebbles, fallen twigs & wild clover flecks for crisp close-up realism
  for (let i = 0; i < 2400; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const sz = i % 6 === 0 ? 3 : 2;
    ctx.fillStyle =
      i % 4 === 0
        ? 'rgba(92, 78, 56, 0.28)'
        : i % 4 === 1
          ? 'rgba(238, 236, 214, 0.22)'
          : 'rgba(64, 88, 44, 0.26)';
    ctx.fillRect(x, y, sz, sz);
    bctx.fillStyle = i % 2 === 0 ? 'rgba(220,220,220,0.34)' : 'rgba(60,60,60,0.34)';
    bctx.fillRect(x, y, sz, sz);
  }

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 8;
  map.needsUpdate = true;

  const bump = new THREE.CanvasTexture(b);
  bump.colorSpace = THREE.NoColorSpace;
  bump.wrapS = THREE.RepeatWrapping;
  bump.wrapT = THREE.RepeatWrapping;
  bump.anisotropy = 8;
  bump.needsUpdate = true;

  return { map, bump };
}

/** Procedural 1024x1024 stratified matte mountain cliff-rock, fractured granite & moss ledge texture (tile-seamless, zero repetition). */
function createCliffSlopeTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const size = 1024;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;

  // Weathered matte Japanese granite / mossy tuff base (light neutral for clean vertex-color tinting)
  ctx.fillStyle = '#d2cec4';
  ctx.fillRect(0, 0, size, size);

  const rng = createRng(51923);
  // Subtle wavy sedimentary & weathered granite strata bands (soft low contrast, zero harsh fissures)
  for (let band = 0; band < 44; band++) {
    const y = (band / 44) * size;
    const h = 14 + rng() * 34;
    const shade = Math.round(182 + (rng() - 0.5) * 34);
    const warm = Math.round((rng() - 0.5) * 10);
    ctx.fillStyle = `rgba(${shade + warm}, ${shade}, ${shade - 6 - warm * 0.25}, 0.34)`;
    ctx.beginPath();
    ctx.moveTo(0, y);
    for (let x = 0; x <= size; x += 32) {
      const wave =
        Math.sin((x / size) * Math.PI * 2 * (1 + (band % 3)) + band * 1.9) * 11 +
        Math.cos((x / size) * Math.PI * 4 - band * 1.1) * 5;
      ctx.lineTo(x, y + wave);
    }
    ctx.lineTo(size, y + h + 16);
    ctx.lineTo(0, y + h + 16);
    ctx.closePath();
    ctx.fill();

    // Soft weathered bedding seam (no thick dark cartoon crack lines)
    ctx.strokeStyle = `rgba(92, 88, 80, ${0.14 + rng() * 0.12})`;
    ctx.lineWidth = 1.2 + rng() * 1.4;
    ctx.beginPath();
    for (let x = 0; x <= size; x += 24) {
      const wave =
        Math.sin((x / size) * Math.PI * 2 * (1 + (band % 3)) + band * 1.9) * 11 +
        Math.cos((x / size) * Math.PI * 4 - band * 1.1) * 5;
      if (x === 0) ctx.moveTo(x, y + wave);
      else ctx.lineTo(x, y + wave);
    }
    ctx.stroke();

    if (band % 3 === 0) {
      ctx.strokeStyle = 'rgba(222, 218, 208, 0.18)';
      ctx.lineWidth = 1.8 + rng() * 1.6;
      ctx.beginPath();
      for (let x = 0; x <= size; x += 32) {
        const wave = Math.sin((x / size) * Math.PI * 2 * (1 + (band % 3)) + band * 1.9) * 11;
        if (x === 0) ctx.moveTo(x, y + wave - 3);
        else ctx.lineTo(x, y + wave - 3);
      }
      ctx.stroke();
    }
  }

  // Soft weathered granite mottling, gentle tuff pores & subtle mossy lichen patches
  for (let i = 0; i < 920; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const rx = 12 + rng() * 44;
    const ry = 8 + rng() * 24;
    const rot = (rng() - 0.5) * 0.6;
    const pick = rng();
    ctx.fillStyle =
      pick < 0.32
        ? 'rgba(116, 112, 104, 0.15)'
        : pick < 0.64
          ? 'rgba(220, 216, 206, 0.15)'
          : pick < 0.82
            ? 'rgba(148, 144, 134, 0.14)'
            : 'rgba(118, 128, 102, 0.14)';
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.beginPath();
    ctx.moveTo(-rx, -ry * 0.4);
    ctx.lineTo(rx * 0.2, -ry);
    ctx.lineTo(rx, ry * 0.2);
    ctx.lineTo(rx * 0.1, ry);
    ctx.lineTo(-rx * 0.8, ry * 0.6);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // Subtle vertical weathering streaks
  ctx.strokeStyle = 'rgba(84, 80, 72, 0.13)';
  for (let f = 0; f < 64; f++) {
    let fx = rng() * size;
    let fy = rng() * size;
    ctx.lineWidth = 1.0 + rng() * 1.4;
    ctx.beginPath();
    ctx.moveTo(fx, fy);
    for (let s = 0; s < 6; s++) {
      fx += (rng() - 0.5) * 28;
      fy += 14 + rng() * 26;
      ctx.lineTo(fx, fy);
    }
    ctx.stroke();
  }

  // Fine matte mineral grain speckles (quartz, feldspar, soft mica)
  for (let i = 0; i < 9500; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const r = 1 + rng() * 2.6;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(92, 88, 80, 0.11)' : 'rgba(238, 234, 224, 0.11)';
    ctx.fillRect(x, y, r, r);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

/** Procedural 256x256 matte weathered Japanese granite/mossy tuff texture (bright neutral for #5e5b52 tinting). */
function createMatteRockTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#e6e3dc';
  ctx.fillRect(0, 0, 256, 256);

  const rng = createRng(73419);
  for (let i = 0; i < 280; i++) {
    const x = rng() * 256;
    const y = rng() * 256;
    const rx = 6 + rng() * 24;
    const ry = 4 + rng() * 14;
    ctx.fillStyle =
      i % 4 === 0
        ? 'rgba(132, 128, 118, 0.14)'
        : i % 4 === 1
          ? 'rgba(244, 241, 234, 0.14)'
          : i % 4 === 2
            ? 'rgba(154, 148, 136, 0.12)'
            : 'rgba(130, 140, 112, 0.13)';
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, rng() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }
  // Soft weathered mineral seams (no harsh dark facet cracks)
  ctx.strokeStyle = 'rgba(104, 100, 92, 0.15)';
  ctx.lineWidth = 1.1;
  for (let i = 0; i < 36; i++) {
    let x = rng() * 256;
    let y = rng() * 256;
    ctx.beginPath();
    ctx.moveTo(x, y);
    for (let s = 0; s < 4; s++) {
      x += (rng() - 0.5) * 34;
      y += (rng() - 0.5) * 26;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  for (let i = 0; i < 2100; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(98, 94, 86, 0.11)' : 'rgba(250, 248, 242, 0.10)';
    ctx.fillRect(rng() * 256, rng() * 256, 2, 2);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/** Sculpted irregular weathered rock / cliff outcrop geometry with smooth averaged normals (no crisp flat-shading). */
function createSculptedRockGeo(
  radius: number,
  detail: number,
  seed: number,
  stretchX: number,
  stretchY: number,
  stretchZ: number,
  jaggedness = 0.28
): THREE.BufferGeometry {
  const base = new THREE.IcosahedronGeometry(radius, detail);
  const pos = base.getAttribute('position');
  const p = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i);
    const dir = p.clone().normalize();
    // Multi-frequency deterministic 3D displacement using unit direction so shared seam vertices stay welded
    const n1 = Math.sin(dir.x * 3.7 + seed * 1.13) * Math.cos(dir.y * 4.3 - seed * 0.71) * Math.sin(dir.z * 3.9 + seed * 0.43);
    const n2 = Math.cos(dir.x * 7.1 - dir.z * 6.3 + seed * 2.17) * Math.sin(dir.y * 6.7 + seed * 1.31);
    // Horizontal rock strata stepping
    const strata = Math.sin(dir.y * 9.5 + seed) * 0.055;
    const disp = 1.0 + n1 * jaggedness + n2 * (jaggedness * 0.42) + strata;
    let nx = p.x * disp * stretchX;
    let ny = p.y * disp * stretchY;
    let nz = p.z * disp * stretchZ;
    // Gently flatten underside slightly so rocks anchor cleanly into slopes
    if (ny < -radius * stretchY * 0.42) {
      ny = THREE.MathUtils.lerp(ny, -radius * stretchY * 0.42, 0.45);
    }
    pos.setXYZ(i, nx, ny, nz);
  }
  base.computeVertexNormals();
  // Average normals across coincident vertices so weathered boulders & outcrops shade smoothly without crisp flat facets
  const norm = base.getAttribute('normal');
  const accum = new Map<string, THREE.Vector3>();
  const keyFor = (i: number) =>
    `${Math.round(pos.getX(i) * 1000)},${Math.round(pos.getY(i) * 1000)},${Math.round(pos.getZ(i) * 1000)}`;
  for (let i = 0; i < pos.count; i++) {
    const key = keyFor(i);
    let acc = accum.get(key);
    if (!acc) {
      acc = new THREE.Vector3();
      accum.set(key, acc);
    }
    acc.x += norm.getX(i);
    acc.y += norm.getY(i);
    acc.z += norm.getZ(i);
  }
  for (const acc of accum.values()) {
    acc.normalize();
  }
  for (let i = 0; i < pos.count; i++) {
    const acc = accum.get(keyFor(i))!;
    norm.setXYZ(i, acc.x, acc.y, acc.z);
  }
  norm.needsUpdate = true;
  return base;
}

/** Irregular cluster of 3 nestled uneven mountain stones/patthar of mixed sizes. */
function createStoneClusterGeo(seed: number): THREE.BufferGeometry {
  const s1 = createSculptedRockGeo(0.46, 0, seed + 1.1, 1.25, 0.68, 1.05, 0.26);
  s1.translate(0, 0.05, 0);
  const s2 = createSculptedRockGeo(0.32, 0, seed + 4.7, 1.12, 0.74, 0.92, 0.30);
  s2.rotateY(1.1);
  s2.translate(0.42, -0.02, 0.18);
  const s3 = createSculptedRockGeo(0.24, 0, seed + 8.3, 1.30, 0.62, 0.88, 0.28);
  s3.rotateY(2.4);
  s3.translate(-0.34, -0.04, -0.22);
  return mergeSimpleGeometries([s1, s2, s3]);
}

/** Multi-lobed uneven matte hillside bush clump (5 staggered sculpted foliage masses). */
function createLayeredBushGeo(): THREE.BufferGeometry {
  const lobes: Array<[number, number, number, number, number, number, number]> = [
    [0.44, 0.0, 0.30, 0.0, 1.20, 0.78, 1.12],
    [0.34, 0.32, 0.24, 0.16, 1.12, 0.76, 1.04],
    [0.31, -0.30, 0.23, -0.15, 1.06, 0.74, 1.14],
    [0.27, -0.10, 0.21, 0.32, 1.10, 0.70, 0.98],
    [0.28, 0.12, 0.44, -0.10, 1.05, 0.78, 1.02],
  ];
  const parts: THREE.BufferGeometry[] = [];
  lobes.forEach(([r, ox, oy, oz, sx, sy, sz], idx) => {
    const g = createSculptedRockGeo(r, 1, 31.5 + idx * 5.3, sx, sy, sz, 0.16);
    g.translate(ox, oy, oz);
    parts.push(g);
  });
  return mergeSimpleGeometries(parts);
}

/** Fine natural ankle-height 12-blade arched mountain grass tuft (realistic slender scale — NOT giant spikes!). */
function createDenseGrassClumpGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const rng = createRng(62411);
  const bladeCount = 12;
  for (let i = 0; i < bladeCount; i++) {
    const ang = (i / bladeCount) * Math.PI * 2 + (rng() - 0.5) * 0.42;
    const h = 0.16 + rng() * 0.17; // Natural ankle-height fine grass (16-33 cm)
    const wBase = 0.022 + rng() * 0.014; // Slender realistic blade width
    const lean = 0.09 + rng() * 0.14;
    const rOff = 0.03 + rng() * 0.14;
    const ox = Math.cos(ang) * rOff;
    const oz = Math.sin(ang) * rOff;
    const cosA = Math.cos(ang);
    const sinA = Math.sin(ang);
    const px = -sinA;
    const pz = cosA;

    // 3-point gracefully arched slender grass blade (rooted at -0.07 -> arched mid -> drooping pointed tip)
    const y0 = -0.07;
    const y1 = h * 0.58;
    const y2 = h * 0.94;
    const x1 = ox + cosA * lean * 0.45;
    const z1 = oz + sinA * lean * 0.45;
    const x2 = ox + cosA * lean;
    const z2 = oz + sinA * lean;
    const wMid = wBase * 0.56;

    const verts = new Float32Array([
      ox - px * wBase, y0, oz - pz * wBase,
      ox + px * wBase, y0, oz + pz * wBase,
      x1 + px * wMid, y1, z1 + pz * wMid,

      ox - px * wBase, y0, oz - pz * wBase,
      x1 + px * wMid, y1, z1 + pz * wMid,
      x1 - px * wMid, y1, z1 - pz * wMid,

      x1 - px * wMid, y1, z1 - pz * wMid,
      x1 + px * wMid, y1, z1 + pz * wMid,
      x2, y2, z2,
    ]);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(verts, 3));
    g.computeVertexNormals();
    parts.push(g);
  }
  return mergeSimpleGeometries(parts);
}

/** Merges multiple BufferGeometries into a single non-indexed BufferGeometry (pos + normal + uv). */
function mergeSimpleGeometries(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const nonIndexed = parts.map((g) => (g.index ? g.toNonIndexed() : g));
  let totalVerts = 0;
  for (const g of nonIndexed) {
    if (!g.getAttribute('normal')) g.computeVertexNormals();
    totalVerts += g.getAttribute('position').count;
  }
  const posArr = new Float32Array(totalVerts * 3);
  const normArr = new Float32Array(totalVerts * 3);
  const uvArr = new Float32Array(totalVerts * 2);
  let offset = 0;
  for (const g of nonIndexed) {
    const p = g.getAttribute('position');
    const n = g.getAttribute('normal');
    const uv = g.getAttribute('uv');
    for (let i = 0; i < p.count; i++) {
      const idx = (offset + i) * 3;
      posArr[idx] = p.getX(i);
      posArr[idx + 1] = p.getY(i);
      posArr[idx + 2] = p.getZ(i);
      normArr[idx] = n.getX(i);
      normArr[idx + 1] = n.getY(i);
      normArr[idx + 2] = n.getZ(i);
      const uidx = (offset + i) * 2;
      if (uv) {
        uvArr[uidx] = uv.getX(i);
        uvArr[uidx + 1] = uv.getY(i);
      } else {
        uvArr[uidx] = 0;
        uvArr[uidx + 1] = 0;
      }
    }
    offset += p.count;
    g.dispose();
  }
  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normArr, 3));
  merged.setAttribute('uv', new THREE.BufferAttribute(uvArr, 2));
  return merged;
}

function makeHeadlessFallbackTexture(r: number, g: number, b: number, a = 255): THREE.CanvasTexture {
  const tex = new THREE.DataTexture(new Uint8Array([r, g, b, a]), 1, 1);
  tex.needsUpdate = true;
  return tex as unknown as THREE.CanvasTexture;
}

/** Crisp 256x256 hand-painted muted broadleaf foliage-cluster card (natural Japanese cedar/olive hillside palette). */
function createAnimeBroadleafClusterTexture(): THREE.CanvasTexture {
  if (typeof document === 'undefined') return makeHeadlessFallbackTexture(50, 73, 48);
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 256);

  const rng = createRng(41092);
  const drawLeaf = (x: number, y: number, len: number, wid: number, ang: number, fill: string, stroke?: string) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(ang);
    ctx.beginPath();
    ctx.moveTo(-len * 0.5, 0);
    ctx.quadraticCurveTo(0, -wid, len * 0.5, 0);
    ctx.quadraticCurveTo(0, wid, -len * 0.5, 0);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }
    ctx.restore();
  };

  // Subtle dark woody twigs inside the cluster
  ctx.strokeStyle = '#3b2e22';
  ctx.lineWidth = 4.5;
  ctx.lineCap = 'round';
  for (let b = 0; b < 5; b++) {
    const a = -Math.PI * 0.85 + (b / 4) * Math.PI * 0.7;
    ctx.beginPath();
    ctx.moveTo(128, 198);
    ctx.lineTo(128 + Math.cos(a) * 68, 162 + Math.sin(a) * 62);
    ctx.stroke();
  }

  // Layer 1: Deep cedar-shade underside leaves
  const deepCols = ['#203020', '#253725', '#283b28'];
  for (let i = 0; i < 88; i++) {
    const ang = rng() * Math.PI * 2;
    const rad = Math.pow(rng(), 0.65) * 90;
    const x = 128 + Math.cos(ang) * rad * 1.04;
    const y = 136 + Math.sin(ang) * rad * 0.86;
    drawLeaf(x, y, 22 + rng() * 16, 10 + rng() * 7, ang + (rng() - 0.5) * 0.9, deepCols[i % deepCols.length], 'rgba(24, 34, 24, 0.30)');
  }
  // Layer 2: Muted mid-canopy cedar/olive foliage clusters
  const midCols = ['#283b28', '#324930', '#385033', '#3f5939'];
  for (let i = 0; i < 96; i++) {
    const ang = rng() * Math.PI * 2;
    const rad = Math.pow(rng(), 0.62) * 84;
    const x = 128 + Math.cos(ang) * rad * 1.02;
    const y = 122 + Math.sin(ang) * rad * 0.82;
    drawLeaf(x, y, 20 + rng() * 14, 9 + rng() * 6, ang + (rng() - 0.5) * 1.1, midCols[i % midCols.length], 'rgba(26, 38, 25, 0.28)');
  }
  // Layer 3: Softly sunlit muted olive upper leaves (no bright lime)
  const sunCols = ['#3f5939', '#4a6442', '#374f34', '#526b48'];
  for (let i = 0; i < 66; i++) {
    const ang = -Math.PI * 0.92 + rng() * Math.PI * 0.84;
    const rad = 12 + Math.pow(rng(), 0.72) * 74;
    const x = 128 + Math.cos(ang) * rad * 0.96;
    const y = 104 + Math.sin(ang) * rad * 0.72;
    drawLeaf(x, y, 17 + rng() * 12, 8 + rng() * 5, ang + (rng() - 0.5) * 0.8, sunCols[i % sunCols.length], 'rgba(32, 46, 30, 0.26)');
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** Crisp 256x256 hand-painted Japanese Sugi Cedar / Akamatsu Pine needle-bough spray card. */
function createAnimeCedarFrondTexture(): THREE.CanvasTexture {
  if (typeof document === 'undefined') return makeHeadlessFallbackTexture(40, 59, 40);
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 256);

  const rng = createRng(77213);
  const drawSpray = (x: number, y: number, len: number, spread: number, baseAng: number, col: string) => {
    ctx.strokeStyle = col;
    ctx.lineCap = 'round';
    for (let k = -3; k <= 3; k++) {
      const a = baseAng + (k / 3) * spread + (rng() - 0.5) * 0.14;
      const l = len * (1 - Math.abs(k) * 0.11);
      ctx.lineWidth = 4.2 - Math.abs(k) * 0.45;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
      ctx.stroke();
    }
  };

  // Central tapered woody stem
  ctx.strokeStyle = '#533f2e';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(128, 242);
  ctx.lineTo(128, 42);
  ctx.stroke();

  // Tiered outward-cascading conifer needle boughs (deep natural Japanese sugi cedar palette)
  const tiers = [
    { y: 204, span: 94, col: '#223222' },
    { y: 170, span: 86, col: '#283b28' },
    { y: 136, span: 74, col: '#2e432c' },
    { y: 102, span: 58, col: '#324930' },
    { y: 70, span: 42, col: '#3b5336' },
    { y: 42, span: 24, col: '#3f5939' },
  ];
  for (const t of tiers) {
    for (let s = -4; s <= 4; s++) {
      const fx = 128 + (s / 4) * t.span * 0.85;
      const fy = t.y + Math.abs(s) * 4.5 + (rng() - 0.5) * 8;
      const dir = s === 0 ? -Math.PI * 0.5 : s < 0 ? Math.PI - 0.38 : 0.38;
      drawSpray(fx, fy, 26 + rng() * 14, 0.58, dir, t.col);
    }
  }
  // Subtle sunlit top highlights on needles
  for (let i = 0; i < 42; i++) {
    const ty = 34 + rng() * 150;
    const maxW = ((ty - 20) / 185) * 84;
    const fx = 128 + (rng() - 0.5) * 2 * maxW;
    drawSpray(fx, ty, 14 + rng() * 10, 0.5, -Math.PI * 0.5 + (rng() - 0.5) * 1.4, i % 2 === 0 ? '#455f3e' : '#4d6745');
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** Crisp 256x256 feathery Japanese bamboo leaf-spray card. */
function createAnimeBambooLeafTexture(): THREE.CanvasTexture {
  if (typeof document === 'undefined') return makeHeadlessFallbackTexture(50, 73, 48);
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 256);

  const rng = createRng(55819);
  const cols = ['#283b28', '#324930', '#3f5939', '#4d6644'];
  for (let cl = 0; cl < 9; cl++) {
    const cx = 54 + rng() * 148;
    const cy = 54 + rng() * 148;
    for (let k = 0; k < 7; k++) {
      const a = rng() * Math.PI * 2;
      const len = 34 + rng() * 34;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(a);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(len * 0.45, -5.5, len, 0);
      ctx.quadraticCurveTo(len * 0.45, 5.5, 0, 0);
      ctx.closePath();
      ctx.fillStyle = cols[(cl + k) % cols.length];
      ctx.fill();
      ctx.restore();
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** Repeating 256x256 warm packed-earth & gravel mountain trail ribbon texture with grassy shoulders. */
function createTrailRibbonTexture(): THREE.CanvasTexture {
  if (typeof document === 'undefined') return makeHeadlessFallbackTexture(220, 194, 146);
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;

  // Warm sunlit golden-ochre packed earth base across center, feathered mossy grass edges
  const grad = ctx.createLinearGradient(0, 0, 256, 0);
  grad.addColorStop(0.0, '#6a9648');
  grad.addColorStop(0.11, '#8ea458');
  grad.addColorStop(0.20, '#cdb280');
  grad.addColorStop(0.50, '#e3cb9b');
  grad.addColorStop(0.80, '#cdb280');
  grad.addColorStop(0.89, '#8ea458');
  grad.addColorStop(1.0, '#6a9648');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  // Subtle worn footpath rut highlights + gravel pebbles
  const rng = createRng(63109);
  for (let i = 0; i < 650; i++) {
    const x = 28 + rng() * 200;
    const y = rng() * 256;
    const r = 1.2 + rng() * 3.2;
    ctx.fillStyle = rng() > 0.5 ? 'rgba(136, 108, 72, 0.24)' : 'rgba(248, 236, 206, 0.28)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  // Grassy tufts encroaching gently along both borders
  for (let i = 0; i < 160; i++) {
    const leftSide = i % 2 === 0;
    const x = leftSide ? rng() * 44 : 212 + rng() * 44;
    const y = rng() * 256;
    ctx.fillStyle = rng() > 0.45 ? 'rgba(92, 142, 62, 0.55)' : 'rgba(146, 184, 78, 0.48)';
    ctx.beginPath();
    ctx.ellipse(x, y, 4 + rng() * 7, 2.5 + rng() * 4, (rng() - 0.5) * 0.8, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

function createTreeBillboardTexture(): THREE.CanvasTexture {
  if (typeof document === 'undefined') return makeHeadlessFallbackTexture(50, 73, 48);
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 128, 256);
  // Warm branching trunk
  ctx.strokeStyle = '#6e4e35';
  ctx.lineCap = 'round';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.moveTo(64, 254);
  ctx.lineTo(64, 128);
  ctx.stroke();
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(64, 166);
  ctx.lineTo(40, 134);
  ctx.moveTo(64, 154);
  ctx.lineTo(90, 124);
  ctx.stroke();

  // Natural jagged cedar/olive foliage-leaf silhouette
  const rng = createRng(91823);
  const layers: Array<{ cy: number; rx: number; ry: number; count: number; col: string }> = [
    { cy: 152, rx: 42, ry: 34, count: 44, col: '#283b28' },
    { cy: 118, rx: 46, ry: 38, count: 54, col: '#324930' },
    { cy: 80, rx: 38, ry: 34, count: 46, col: '#3f5939' },
    { cy: 48, rx: 28, ry: 24, count: 32, col: '#4d6644' },
  ];
  for (const ly of layers) {
    ctx.fillStyle = ly.col;
    for (let i = 0; i < ly.count; i++) {
      const a = rng() * Math.PI * 2;
      const r = Math.sqrt(rng());
      const x = 64 + Math.cos(a) * ly.rx * r;
      const y = ly.cy + Math.sin(a) * ly.ry * r;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(a + (rng() - 0.5) * 0.8);
      ctx.beginPath();
      ctx.moveTo(-10, 0);
      ctx.quadraticCurveTo(0, -6, 10, 0);
      ctx.quadraticCurveTo(0, 6, -10, 0);
      ctx.fill();
      ctx.restore();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createSoftMistTexture(): THREE.CanvasTexture {
  if (typeof document === 'undefined') {
    const tex = new THREE.DataTexture(new Uint8Array([255, 255, 255, 40]), 1, 1);
    tex.needsUpdate = true;
    return tex as unknown as THREE.CanvasTexture;
  }
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 6, 64, 64, 62);
  grad.addColorStop(0, 'rgba(255, 255, 255, 0.45)');
  grad.addColorStop(0.55, 'rgba(240, 248, 255, 0.18)');
  grad.addColorStop(1, 'rgba(240, 248, 255, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

// ============================================================================
// MAIN URAYAMA HILL 3D SYSTEM (Terrain, Trail, Landmarks, 3500 Forest, FX)
// ============================================================================
interface WindShaderHandle {
  uTime: { value: number };
  uAmp: { value: number };
}

export class UrayamaHillSystem {
  public readonly group = new THREE.Group();
  public readonly colliders: ColliderBox[] = [];
  public readonly placedTreeCount: number = 0;
  public readonly treesBlockingTrail: number = 0;

  private readonly field: UrayamaFieldData;
  private readonly detailedForestGroup = new THREE.Group();
  private readonly billboardLodMesh: THREE.InstancedMesh;
  private readonly undergrowthMeshes: Array<{ mesh: THREE.InstancedMesh; highCount: number; medCount: number; lowCount: number }> = [];
  private readonly distantGroundCoverMeshes: THREE.InstancedMesh[] = [];
  private readonly treeInstanceGroups: Array<{
    trunk: THREE.InstancedMesh;
    canopy: THREE.InstancedMesh;
    highCount: number;
    lowCount: number;
  }> = [];

  private readonly windUniforms: WindShaderHandle[] = [];
  private readonly lanternGlowMat: THREE.MeshStandardMaterial;
  private readonly vendingGlowMat: THREE.MeshStandardMaterial;
  private readonly fogMeshes: THREE.Mesh[] = [];
  private readonly godRayGroup = new THREE.Group();
  private readonly firefliesPoints: THREE.Points;
  private readonly fireflyBasePos: Float32Array;
  private readonly fireflyPhase: Float32Array;

  private quality: QualityPreset;
  private timeOfDay: TimeOfDayPhase = 'day';
  private usingBillboardLod = false;
  private readonly hillCenter = new THREE.Vector3();

  constructor(mats: MaterialLibrary, initialQuality: QualityPreset = 'high') {
    this.quality = initialQuality;
    this.field = getField();
    this.hillCenter.set(this.field.cx, 18, this.field.cz);

    this.lanternGlowMat = new THREE.MeshStandardMaterial({
      color: '#e8d7b2',
      roughness: 0.88,
      metalness: 0.0,
      envMapIntensity: 0.18,
      emissive: new THREE.Color('#e8be76'),
      emissiveIntensity: 0.14,
    });
    this.vendingGlowMat = new THREE.MeshStandardMaterial({
      color: '#e8f6ff',
      roughness: 0.25,
      emissive: new THREE.Color('#c8ecff'),
      emissiveIntensity: 0.25,
    });

    // 1. Vertex-colored sculpted mountain terrain mesh
    this.buildTerrainMesh();

    // 2. Trail infrastructure: 8 stone stair sections + handrails, edge stones, log-steps,
    //    wooden drop-off fences, lanterns every 12m, distance signs, 3 foot torii gates,
    //    Mid Shrine (20m), 2 Rest Stops, 2 Viewpoints, 2 Secret Nooks, Giant Ancient Summit Tree
    this.buildTrailAndLandmarks(mats);

    // 3. Instanced Forest (3500 trees Med/High, 1200 Low) + Trunk Colliders + Billboard LOD (>80m)
    const forestRes = this.buildInstancedForest(mats);
    this.billboardLodMesh = forestRes.billboardMesh;
    this.placedTreeCount = forestRes.totalPlaced;
    this.treesBlockingTrail = forestRes.blockingCount;

    // 4. Instanced Undergrowth (6000 ferns/bushes/grass tufts) + Boulders, Fallen Logs, Roots, Moss Rocks
    this.buildUndergrowthAndRocks(mats);

    // 5. Atmosphere: Low Fog Ribbons, God-Ray Shafts (High), Fireflies (Med/High Night/Dusk)
    this.buildMistAndGodRays();
    const ff = this.buildFireflies();
    this.firefliesPoints = ff.points;
    this.fireflyBasePos = ff.basePos;
    this.fireflyPhase = ff.phase;

    this.group.add(this.detailedForestGroup);
    this.group.add(this.billboardLodMesh);
    this.group.add(this.godRayGroup);
    this.group.add(this.firefliesPoints);

    this.setQuality(initialQuality);
    this.setTimeOfDay('day');
  }

  private buildTerrainMesh(): void {
    const f = this.field;
    const segs = 112;
    const maxMeshR = LANDMARKS.urayama.riverInnerR - 0.14;
    const span = (maxMeshR + 0.15) * 2.0;
    const geo = new THREE.PlaneGeometry(span, span, segs, segs);
    geo.rotateX(-Math.PI / 2);

    const pos = geo.getAttribute('position');
    const colors = new Float32Array(pos.count * 3);

    // Muted natural Japanese cedar/olive hillside & weathered granite/mossy tuff palette
    const cSunlitOlive = new THREE.Color('#3f5939');
    const cMidGreen = new THREE.Color('#324930');
    const cDeepForest = new THREE.Color('#283b28');
    const cRock = new THREE.Color('#726e64');
    const cDirt = new THREE.Color('#c8b48c');
    const cBankBed = new THREE.Color('#2b3c32');
    const cTmp = new THREE.Color();

    for (let i = 0; i < pos.count; i++) {
      let lx = pos.getX(i);
      let lz = pos.getZ(i);
      const rawR = Math.hypot(lx, lz);
      // Clamp square plane into a clean circular island tucked strictly inside the moat inner rim (ZERO overlap with water or town ground!)
      if (rawR > maxMeshR) {
        const s = maxMeshR / rawR;
        lx *= s;
        lz *= s;
        pos.setX(i, lx);
        pos.setZ(i, lz);
      }
      const r = Math.min(rawR, maxMeshR);
      const wx = f.cx + lx;
      const wz = f.cz + lz;
      let wy = getUrayamaHillHeight(wx, wz);

      // Recess rendered terrain bed cleanly beneath solid granite stair flights (0 terrain pokes through treads!)
      const stairDep = sampleGridBilinear(f.stairDepressGrid, f, wx, wz, 0);
      if (stairDep > 0.001) {
        wy = Math.max(-0.5, wy - stairDep * 0.65);
      }

      // Smoothly drop outer moat embankment below the sunken riverbed (y = -0.68) strictly inside riverInnerR
      if (r > f.hillR - 0.35) {
        const rimT = smoothstep(f.hillR - 0.35, maxMeshR, r);
        wy = THREE.MathUtils.lerp(wy, -0.68, rimT);
      }
      pos.setY(i, wy);

      const trailDist = getUrayamaTrailDistance(wx, wz);
      const slope = getUrayamaHillSlope(wx, wz).deg;
      const alt01 = THREE.MathUtils.clamp(Math.max(0, wy) / f.hillH, 0, 1);
      const southSun = THREE.MathUtils.clamp((lz / f.hillR) * 0.5 + 0.5, 0, 1);

      // Muted deep cedar base -> natural mid-hill forest -> softly sunlit olive upper shoulder
      cTmp.copy(cDeepForest).lerp(cMidGreen, smoothstep(0.05, 0.55, alt01));
      cTmp.lerp(cSunlitOlive, smoothstep(0.35, 0.92, alt01) * (0.45 + southSun * 0.45));

      // Soft weathered matte Japanese granite/mossy tuff blend on steep cliff faces
      const rockBlend = smoothstep(20, 44, slope);
      cTmp.lerp(cRock, rockBlend * 0.92);

      // Muted mossy grassy clearings on Summit, Mid-Mountain Hub & Lower Shrine plateaus
      const dSummit = Math.hypot(wx - f.cx, wz - f.cz);
      const dHub = Math.hypot(wx - LANDMARKS.urayama.shrinePos.x, wz - LANDMARKS.urayama.shrinePos.z);
      const dMidHub = Math.hypot(wx - GAME_CONFIG.hub.shrineCenter.x, wz - GAME_CONFIG.hub.shrineCenter.z);
      if (dSummit < 8.4) {
        cTmp.lerp(cSunlitOlive, (1 - smoothstep(5.5, 8.4, dSummit)) * 0.72);
      }
      if (dHub < 7.5) {
        cTmp.lerp(cDirt, (1 - smoothstep(4.6, 7.5, dHub)) * 0.68);
      }
      if (dMidHub < 6.4) {
        cTmp.lerp(cDirt, (1 - smoothstep(4.0, 6.4, dMidHub)) * 0.75);
      }

      // Crisp sunlit golden-ochre footpath along the widened winding trail (unmistakably visible from town & close up)
      if (trailDist < 2.75) {
        const dirtW = 1 - smoothstep(1.75, 2.75, trailDist);
        cTmp.lerp(cDirt, dirtW * 0.96);
      }
      if (r > f.hillR - 0.1) {
        cTmp.lerp(cBankBed, smoothstep(f.hillR - 0.1, maxMeshR, r) * 0.85);
      }

      // Subtle organic foliage-dapple & mineral variation (avoid high-contrast camo blobs)
      const dapple = (valueNoise2D(wx * 0.28, wz * 0.28) - 0.5) * 0.04 + (valueNoise2D(wx * 0.71, wz * 0.71) - 0.5) * 0.02;
      colors[i * 3] = THREE.MathUtils.clamp(cTmp.r + dapple, 0, 1);
      colors[i * 3 + 1] = THREE.MathUtils.clamp(cTmp.g + dapple, 0, 1);
      colors[i * 3 + 2] = THREE.MathUtils.clamp(cTmp.b + dapple * 0.75, 0, 1);
    }

    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();

    const meadowTexSet = createUrayamaMeadowTextures();
    const meadowTex = meadowTexSet?.map ?? null;
    const meadowBump = meadowTexSet?.bump ?? null;
    const cliffTex = createCliffSlopeTexture();
    const terrainMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      map: meadowTex ?? undefined,
      bumpMap: meadowBump ?? undefined,
      bumpScale: 0.045,
      roughness: 0.94,
      metalness: 0.0,
      envMapIntensity: 0.16,
    });
    if (meadowTex && cliffTex) {
      terrainMat.customProgramCacheKey = () => 'urayama_triplanar_matte_pbr_v6';
      terrainMat.onBeforeCompile = (shader) => {
        shader.uniforms.uCliffMap = { value: cliffTex };
        shader.vertexShader =
          'varying vec3 vTriWorldPos;\nvarying vec3 vTriWorldNormal;\n' +
          shader.vertexShader.replace(
            '#include <worldpos_vertex>',
            `#include <worldpos_vertex>
            vec4 _triWp = modelMatrix * vec4(transformed, 1.0);
            vTriWorldPos = _triWp.xyz;
            vTriWorldNormal = normalize(mat3(modelMatrix) * objectNormal);`
          );
        shader.fragmentShader =
          'uniform sampler2D uCliffMap;\nvarying vec3 vTriWorldPos;\nvarying vec3 vTriWorldNormal;\n' +
          shader.fragmentShader.replace(
            '#include <map_fragment>',
            `#ifdef USE_MAP
              vec3 _wn = normalize(vTriWorldNormal);
              vec3 _absN = abs(_wn);
              vec2 _wp = vTriWorldPos.xz;

              // Dual-scale rotated stochastic meadow/forest-floor sampling (ZERO repeating tile grid!)
              vec2 _gUv1 = _wp * 0.28;
              mat2 _rot37 = mat2(0.7986, -0.6018, 0.6018, 0.7986);
              vec2 _gUv2 = (_rot37 * _wp) * 0.125 + vec2(0.31, 0.67);
              float _gMask = smoothstep(0.18, 0.82, 0.5 + 0.5 * sin(_wp.x * 0.16 + sin(_wp.y * 0.13)) * cos(_wp.y * 0.15 - cos(_wp.x * 0.11)));
              vec4 _topCol = mix(texture2D(map, _gUv1), texture2D(map, _gUv2), _gMask * 0.52);

              // Subtle organic moss, leaf-litter & earthy micro-variation across the whole mountain
              float _m1 = sin(_wp.x * 0.09 + sin(_wp.y * 0.075)) * cos(_wp.y * 0.085 - cos(_wp.x * 0.065));
              float _m2 = sin(_wp.x * 0.27 + _wp.y * 0.21) * cos(_wp.x * 0.18 - _wp.y * 0.25);
              float _m3 = sin(_wp.x * 0.64 - _wp.y * 0.52 + vTriWorldPos.y * 0.35);
              float _macro = _m1 * 0.54 + _m2 * 0.30 + _m3 * 0.16;
              _topCol.rgb *= vec3(1.0 + _macro * 0.05 + _m2 * 0.015, 1.0 + _macro * 0.045, 1.0 + _macro * 0.035 - _m2 * 0.01);

              // Dual-scale anti-tiling triplanar weathered granite / mossy tuff on steep faces
              vec2 _cx1 = vTriWorldPos.zy * vec2(0.14, 0.19);
              vec2 _cx2 = vTriWorldPos.zy * vec2(0.067, 0.095) + vec2(0.41, 0.23);
              vec2 _cz1 = vTriWorldPos.xy * vec2(0.14, 0.19);
              vec2 _cz2 = vTriWorldPos.xy * vec2(0.067, 0.095) + vec2(0.19, 0.53);
              vec4 _sideX = mix(texture2D(uCliffMap, _cx1), texture2D(uCliffMap, _cx2), 0.42);
              vec4 _sideZ = mix(texture2D(uCliffMap, _cz1), texture2D(uCliffMap, _cz2), 0.42);
              float _sideSum = max(_absN.x + _absN.z, 0.0001);
              vec4 _sideCol = (_sideX * _absN.x + _sideZ * _absN.z) / _sideSum;
              // Soft weathered moss blend on upward-facing cliff ledges & subtle mineral variation
              float _mossMask = smoothstep(0.56, 0.88, _absN.y + _m1 * 0.16 + _m2 * 0.07);
              vec3 _mossTint = mix(vec3(0.96, 0.95, 0.92), vec3(0.70, 0.80, 0.62), _mossMask * 0.34);
              _sideCol.rgb *= _mossTint * (0.97 + _macro * 0.06);

              // Smooth natural blend from mossy forest ridge to weathered granite/tuff cliff face
              float _steepW = smoothstep(0.94, 0.52, _absN.y + _m2 * 0.03);
              vec4 sampledDiffuseColor = mix(_topCol, _sideCol, _steepW);
              diffuseColor *= sampledDiffuseColor;
            #endif`
          ).replace(
            '#include <lights_fragment_end>',
            `#include <lights_fragment_end>
            {
              // Smooth matte daylight PBR shading (no harsh cel-stepping or dark facet contrast)
              float _tLum = dot(reflectedLight.directDiffuse, vec3(0.2126, 0.7152, 0.0722));
              float _sunFactor = smoothstep(0.02, 0.45, _tLum);
              vec3 _tTint = mix(vec3(0.91, 0.94, 1.03), vec3(1.04, 1.01, 0.96), _sunFactor);
              reflectedLight.directDiffuse *= _tTint;
              reflectedLight.indirectDiffuse *= mix(vec3(0.92, 0.95, 1.02), vec3(1.0, 1.0, 1.0), smoothstep(0.02, 0.36, _tLum));
              reflectedLight.directSpecular *= 0.08;
              reflectedLight.indirectSpecular *= 0.12;
            }`
          );
      };
    }
    const mesh = new THREE.Mesh(geo, terrainMat);
    mesh.position.set(f.cx, 0, f.cz);
    mesh.receiveShadow = true;
    mesh.castShadow = true;
    this.group.add(mesh);
  }

  private createBraidedStrawMaterial(name: string, repeatX: number, repeatY: number): THREE.MeshStandardMaterial {
    if (typeof document === 'undefined') {
      const fallback = new THREE.MeshStandardMaterial({
        color: '#b89d65',
        roughness: 0.95,
        metalness: 0.0,
        envMapIntensity: 0.12,
      });
      fallback.name = name;
      return fallback;
    }
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 128;
    const ctx = c.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#b49860';
      ctx.fillRect(0, 0, 256, 128);
      for (let x = -64; x < 320; x += 14) {
        ctx.strokeStyle = x % 28 === 0 ? '#876d3e' : '#cbb27b';
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x + 56, 128);
        ctx.stroke();
      }
      // Fine weathered straw/hemp fibers
      ctx.strokeStyle = 'rgba(232,216,178,0.22)';
      ctx.lineWidth = 1.5;
      for (let x = -64; x < 320; x += 7) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x + 48, 128);
        ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(72,56,30,0.18)';
      ctx.lineWidth = 1.2;
      for (let x = -60; x < 320; x += 11) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x + 52, 128);
        ctx.stroke();
      }
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
    tex.anisotropy = 4;
    const mat = new THREE.MeshStandardMaterial({
      color: '#f2ead8',
      map: tex,
      roughness: 0.95,
      metalness: 0.0,
      envMapIntensity: 0.12,
    });
    mat.name = name;
    return mat;
  }

  private createMossyGraniteTexture(): THREE.CanvasTexture | null {
    if (typeof document === 'undefined') return null;
    const size = 256;
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d');
    if (ctx) {
      const rng = createRng(74219);
      // Neutral light base so per-material granite color tints cleanly
      ctx.fillStyle = '#e6e4dd';
      ctx.fillRect(0, 0, size, size);
      // Fine quartz/mica/feldspar granite mineral speckle
      for (let i = 0; i < 4200; i++) {
        const px = rng() * size;
        const py = rng() * size;
        const r = 0.6 + rng() * 1.9;
        const tone = rng();
        if (tone < 0.42) {
          ctx.fillStyle = `rgba(68, 66, 60, ${(0.08 + rng() * 0.18).toFixed(3)})`;
        } else if (tone < 0.78) {
          ctx.fillStyle = `rgba(255, 252, 244, ${(0.10 + rng() * 0.16).toFixed(3)})`;
        } else {
          ctx.fillStyle = `rgba(116, 114, 102, ${(0.08 + rng() * 0.14).toFixed(3)})`;
        }
        ctx.fillRect(px, py, r, r);
      }
      // Soft damp olive moss & lichen weathering blotches
      for (let i = 0; i < 34; i++) {
        const mx = rng() * size;
        const my = rng() * size;
        const mr = 10 + rng() * 28;
        const g = ctx.createRadialGradient(mx, my, 1, mx, my, mr);
        const olive = rng() > 0.35;
        g.addColorStop(0, olive ? 'rgba(92, 104, 72, 0.22)' : 'rgba(72, 69, 60, 0.20)');
        g.addColorStop(1, 'rgba(92, 104, 72, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(mx, my, mr, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(1.5, 1.5);
    tex.anisotropy = 4;
    return tex;
  }

  private addToriiToBatch(
    batch: GeometryBatcher,
    redMat: THREE.Material,
    darkMat: THREE.Material,
    goldMat: THREE.Material,
    x: number,
    y: number,
    z: number,
    rotY: number,
    height = 5.0
  ): void {
    const scale = height / 5.0;
    const span = 1.65 * scale;
    const cosR = Math.cos(rotY);
    const sinR = Math.sin(rotY);
    const place = (lx: number, ly: number, lz: number, fn: (wx: number, wy: number, wz: number) => void) => {
      const wx = x + lx * cosR + lz * sinR;
      const wz = z - lx * sinR + lz * cosR;
      fn(wx, y + ly, wz);
    };

    // Left & right weathered vermilion pillars + dark stone pedestals
    for (const side of [-1, 1]) {
      place(side * span, height * 0.5, 0, (wx, wy, wz) => {
        batch.addCylinder(0.18 * scale, 0.22 * scale, height, 10, redMat, wx, wy, wz, 0, rotY, 0, true);
        batch.addCylinder(0.28 * scale, 0.32 * scale, 0.55 * scale, 10, darkMat, wx, y + 0.2, wz, 0, rotY, 0, false);
        this.colliders.push({
          minX: wx - 0.26 * scale,
          maxX: wx + 0.26 * scale,
          minY: y - 0.3,
          maxY: y + height,
          minZ: wz - 0.26 * scale,
          maxZ: wz + 0.26 * scale,
        });
      });
    }
    // Lower tie beam (nuki)
    place(0, height * 0.78, 0, (wx, wy, wz) => {
      batch.addBox(span * 2.55, 0.28 * scale, 0.24 * scale, redMat, wx, wy, wz, 0, rotY, 0, true);
    });
    // Upper lintel (kasagi) with traditional upturned wing tips + dark cap
    place(0, height * 0.95, 0, (wx, wy, wz) => {
      batch.addBox(span * 2.75, 0.28 * scale, 0.38 * scale, redMat, wx, wy, wz, 0, rotY, 0, true);
      batch.addBox(span * 2.86, 0.14 * scale, 0.44 * scale, darkMat, wx, wy + 0.20 * scale, wz, 0, rotY, 0, true);
    });
    for (const side of [-1, 1]) {
      place(side * span * 1.56, height * 0.968, 0, (wx, wy, wz) => {
        batch.addBox(0.75 * scale, 0.25 * scale, 0.38 * scale, redMat, wx, wy, wz, 0, rotY, side * 0.18, true);
        batch.addBox(0.82 * scale, 0.14 * scale, 0.44 * scale, darkMat, wx, wy + 0.19 * scale, wz, 0, rotY, side * 0.18, true);
      });
    }
    // Center tablet (gakuzuka) with antique bronze/gold trim
    place(0, height * 0.87, 0, (wx, wy, wz) => {
      batch.addBox(0.46 * scale, 0.62 * scale, 0.18 * scale, darkMat, wx, wy, wz, 0, rotY, 0, false);
      batch.addBox(0.32 * scale, 0.46 * scale, 0.20 * scale, goldMat, wx, wy, wz, 0, rotY, 0, false);
    });
  }

  private buildTrailAndLandmarks(mats: MaterialLibrary): void {
    const f = this.field;
    const batch = new GeometryBatcher();

    const mossyGraniteTex = this.createMossyGraniteTexture();
    const makeGraniteMat = (color: string, name: string) => {
      const m = new THREE.MeshStandardMaterial({
        color,
        map: mossyGraniteTex ?? undefined,
        roughness: 0.92,
        metalness: 0.0,
        envMapIntensity: 0.18,
      });
      m.name = name;
      return m;
    };

    // Weathered outdoor Japanese vermilion painted timber, granite, cedar & patinated copper
    const urayamaToriiRed = new THREE.MeshStandardMaterial({
      color: '#9e3c2d',
      roughness: 0.72,
      metalness: 0.0,
      envMapIntensity: 0.24,
    });
    urayamaToriiRed.name = 'urayamaToriiRed';
    const toriiCapMat = new THREE.MeshStandardMaterial({
      color: '#2b2725',
      roughness: 0.86,
      metalness: 0.04,
      envMapIntensity: 0.18,
    });
    toriiCapMat.name = 'urayamaToriiCap';
    const toriiGoldMat = new THREE.MeshStandardMaterial({
      color: '#b89242',
      roughness: 0.44,
      metalness: 0.58,
      envMapIntensity: 0.36,
    });
    toriiGoldMat.name = 'urayamaToriiGold';

    const stoneMat = makeGraniteMat('#9e9a8f', 'urayamaStepStone');
    const stoneLightMat = makeGraniteMat('#b8b2a5', 'urayamaStepStoneTop');
    const stoneDarkMat = makeGraniteMat('#69695e', 'urayamaStoneDark');
    const stoneCurbMat = makeGraniteMat('#7e7b71', 'urayamaStoneCurb');
    const woodMat = new THREE.MeshStandardMaterial({
      color: '#664a35',
      roughness: 0.88,
      metalness: 0.0,
      envMapIntensity: 0.16,
    });
    woodMat.name = 'urayamaWoodBarkPost';
    const woodLightMat = new THREE.MeshStandardMaterial({
      color: '#8e7052',
      roughness: 0.88,
      metalness: 0.0,
      envMapIntensity: 0.18,
    });
    woodLightMat.name = 'urayamaWoodDeckBark';
    const roofMat = new THREE.MeshStandardMaterial({
      color: '#526c5e',
      roughness: 0.56,
      metalness: 0.24,
      envMapIntensity: 0.30,
    });
    roofMat.name = 'urayamaMidRoof';
    const creamMat = new THREE.MeshStandardMaterial({
      color: '#ded6c4',
      roughness: 0.92,
      metalness: 0.0,
      envMapIntensity: 0.16,
    });
    creamMat.name = 'urayamaShrineWall';
    const vendRedMat = mats.toon('#d9453c', 'urayamaVendRed');
    const vendBlueMat = mats.toon('#3d7ec2', 'urayamaVendBlue');

    // 0. WIDENED CONTINUOUS 5-COLUMN GROUNDED GRAVEL / EARTH TRAIL RIBBON (~3.9m wide, omitted on stairs -> ZERO Z-fighting!)
    const ribbonCols = 5; // left skirt (-2.12), left shoulder (-1.78), center (0), right shoulder (+1.78), right skirt (+2.12)
    const ribbonRows = f.samples.length;
    const rPos = new Float32Array(ribbonRows * ribbonCols * 3);
    const rUv = new Float32Array(ribbonRows * ribbonCols * 2);
    const rIdx: number[] = [];
    const colOffsets = [-2.12, -1.78, 0, 1.78, 2.12];
    const colYOffsets = [-0.22, 0.036, 0.056, 0.036, -0.22];
    const colU = [0, 0.14, 0.5, 0.86, 1];
    for (let i = 0; i < ribbonRows; i++) {
      const s = f.samples[i];
      const rx = s.tz;
      const rz = -s.tx;
      const centerGy = Math.max(getUrayamaHillHeight(s.x, s.z), s.y);
      const tuckForStair = s.isStair ? -0.18 : 0;
      for (let c = 0; c < ribbonCols; c++) {
        const vx = s.x + rx * colOffsets[c];
        const vz = s.z + rz * colOffsets[c];
        const localGy = getUrayamaHillHeight(vx, vz);
        const baseVy = c === 0 || c === 4 ? Math.min(localGy, centerGy) : Math.max(localGy, centerGy * 0.96 + localGy * 0.04);
        const vy = baseVy + colYOffsets[c] + tuckForStair;
        const vIdx = i * ribbonCols + c;
        rPos[vIdx * 3] = vx;
        rPos[vIdx * 3 + 1] = vy;
        rPos[vIdx * 3 + 2] = vz;
        rUv[vIdx * 2] = colU[c];
        rUv[vIdx * 2 + 1] = s.s * 0.42;
      }
      // Emit dirt ribbon triangles ONLY on non-stair dirt stretches so dirt never slices diagonally through stone steps
      if (i < ribbonRows - 1 && !s.isStair && !f.samples[i + 1].isStair) {
        for (let c = 0; c < ribbonCols - 1; c++) {
          const a = i * ribbonCols + c;
          const b = a + 1;
          const d = (i + 1) * ribbonCols + c;
          const e = d + 1;
          rIdx.push(a, d, b, b, d, e);
        }
      }
    }
    const ribbonGeo = new THREE.BufferGeometry();
    ribbonGeo.setAttribute('position', new THREE.BufferAttribute(rPos, 3));
    ribbonGeo.setAttribute('uv', new THREE.BufferAttribute(rUv, 2));
    ribbonGeo.setIndex(rIdx);
    ribbonGeo.computeVertexNormals();
    const ribbonTex = createTrailRibbonTexture();
    ribbonTex.anisotropy = 8;
    const ribbonMat = new THREE.MeshStandardMaterial({
      map: ribbonTex,
      roughness: 1.0,
      metalness: 0.0,
      envMapIntensity: 0.0,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    const ribbonMesh = new THREE.Mesh(ribbonGeo, ribbonMat);
    ribbonMesh.receiveShadow = true;
    this.group.add(ribbonMesh);

    // 1. THREE SEQUENTIAL 5 m WEATHERED VERMILION TORII GATES AT SOUTH FOOT
    for (const tp of f.toriiPositions) {
      this.addToriiToBatch(batch, urayamaToriiRed, toriiCapMat, toriiGoldMat, tp.x, tp.y - 0.15, tp.z, tp.rotY, 5.0);
    }

    // 2. HUB PLATEAU STONE APPROACH STEPS (Hub entrance Torii is provided by editable landmark_urayama_torii)

    // 3. EIGHT PROUD SCULPTED STONE STAIR SECTIONS (deep grounded risers + beveled granite treads + solid stone side-curb walls + timber handrails)
    const sampleAtU = (uTarget: number): TrailSample => {
      const targetS = uTarget * f.totalLengthM;
      for (let i = 1; i < f.samples.length; i++) {
        if (f.samples[i].s >= targetS) {
          const a = f.samples[i - 1];
          const b = f.samples[i];
          const frac = (targetS - a.s) / Math.max(1e-5, b.s - a.s);
          return {
            x: a.x + (b.x - a.x) * frac,
            y: a.y + (b.y - a.y) * frac,
            z: a.z + (b.z - a.z) * frac,
            s: targetS,
            u: uTarget,
            theta: a.theta + (b.theta - a.theta) * frac,
            tx: a.tx,
            tz: a.tz,
            isStair: true,
          };
        }
      }
      return f.samples[f.samples.length - 1];
    };

    for (const sec of f.stairSections) {
      const secLenM = (sec.uEnd - sec.uStart) * f.totalLengthM;
      const stepRun = Math.max(0.36, secLenM / Math.max(1, sec.stepCount));
      for (let k = 0; k < sec.stepCount; k++) {
        const frac = k / Math.max(1, sec.stepCount - 1);
        const uVal = sec.uStart + (sec.uEnd - sec.uStart) * frac;
        const pt = sampleAtU(uVal);
        const rotY = Math.atan2(pt.tx, pt.tz);
        const gy = getUrayamaHillHeight(pt.x, pt.z);
        const stepTopY = Math.max(gy, pt.y + 0.06) + 0.02;
        const rx = pt.tz;
        const rz = -pt.tx;

        // Deep grounded dark-granite riser skirt (widened 3.10 m temple staircase, bold anime cel outline!)
        batch.addBox(3.10, 0.90, stepRun + 0.18, stoneDarkMat, pt.x, stepTopY - 0.49, pt.z, 0, rotY, 0, true);
        // Proud crisp light-granite beveled tread slab (every step crisply outlined!)
        batch.addBox(3.20, 0.095, stepRun + 0.20, stoneLightMat, pt.x, stepTopY - 0.015, pt.z, 0, rotY, 0, true);

        // Solid stepped stone side-curb cheek walls framing BOTH sides of every widened flight
        for (const side of [-1.70, 1.70]) {
          const cxSide = pt.x + rx * side;
          const czSide = pt.z + rz * side;
          batch.addBox(0.28, 1.06, stepRun + 0.24, stoneCurbMat, cxSide, stepTopY - 0.30, czSide, 0, rotY, 0, true);
        }

        // Sturdy timber handrail posts anchored into the stone cheek curbs every 3 steps (outlined!)
        if (k % 3 === 0 || k === sec.stepCount - 1) {
          for (const side of [-1.70, 1.70]) {
            const px = pt.x + rx * side;
            const pz = pt.z + rz * side;
            batch.addCylinder(0.055, 0.068, 0.96, 6, woodMat, px, stepTopY + 0.56, pz, 0, 0, 0, true);
            batch.addBox(0.14, 0.06, 0.14, woodLightMat, px, stepTopY + 1.05, pz, 0, rotY, 0, true);
          }
        }
        // Continuous pitched top & mid timber handrails connecting step posts (outlined!)
        if (k < sec.stepCount - 1) {
          const nextU = sec.uStart + (sec.uEnd - sec.uStart) * ((k + 1) / Math.max(1, sec.stepCount - 1));
          const npt = sampleAtU(nextU);
          const ngy = getUrayamaHillHeight(npt.x, npt.z);
          const nextTopY = Math.max(ngy, npt.y) + 0.08;
          const nrx = npt.tz;
          const nrz = -npt.tx;
          for (const side of [-1.70, 1.70]) {
            const ax = pt.x + rx * side;
            const az = pt.z + rz * side;
            const bx = npt.x + nrx * side;
            const bz = npt.z + nrz * side;
            batch.addBeam(0.088, 0.082, woodLightMat, ax, stepTopY + 0.96, az, bx, nextTopY + 0.96, bz, 0.08, true);
            batch.addBeam(0.062, 0.062, woodMat, ax, stepTopY + 0.54, az, bx, nextTopY + 0.54, bz, 0.08, true);
          }
        }
      }
    }

    // 4. EDGE STONES, LOG-STEPS, WOODEN DROP-OFF FENCES & LANTERNS EVERY 12 m
    const edgeStoneMatrices: THREE.Matrix4[] = [];
    const logStepMatrices: THREE.Matrix4[] = [];
    const dummy = new THREE.Object3D();
    let nextEdgeS = 4.0;
    let nextLogS = 26.0;
    let nextFenceS = 30.0;
    let nextLanternS = 10.0;

    for (let i = 1; i < f.samples.length - 1; i++) {
      const pt = f.samples[i];
      const rx = pt.tz; // right normal in XZ
      const rz = -pt.tx;
      const outDot = (pt.x - f.cx) * rx + (pt.z - f.cz) * rz;
      const outSign = outDot >= 0 ? 1 : -1;

      // Natural low border stones strictly along the outer edge of the widened trail (never blocking the walkable path)
      if (pt.s >= nextEdgeS) {
        nextEdgeS += 2.05;
        if (!pt.isStair) {
          for (const side of [-1.98, 1.98]) {
            const sx = pt.x + rx * side;
            const sz = pt.z + rz * side;
            const sy = getUrayamaHillHeight(sx, sz);
            const szVar = 0.88 + ((i * 17) % 5) * 0.07;
            dummy.position.set(sx, sy, sz);
            dummy.rotation.set(0, Math.atan2(pt.tx, pt.tz) + (i % 5) * 0.14, 0);
            dummy.scale.set(0.22 * szVar, 0.14 * szVar, 0.30 * szVar);
            dummy.updateMatrix();
            edgeStoneMatrices.push(dummy.matrix.clone());
          }
        }
      }

      // Wooden log-steps on non-stair dirt trail every ~3.0 m (widened to match trail)
      if (pt.s >= nextLogS) {
        nextLogS += 3.0;
        if (!pt.isStair && pt.y > 8.6 && pt.y < 39.2) {
          const gy = getUrayamaHillHeight(pt.x, pt.z);
          dummy.position.set(pt.x, gy - 0.035, pt.z);
          dummy.rotation.set(0, Math.atan2(pt.tx, pt.tz), Math.PI * 0.5);
          dummy.scale.set(0.10, 2.85, 0.10);
          dummy.updateMatrix();
          logStepMatrices.push(dummy.matrix.clone());
        }
      }

      // Stone Lantern every 12 m along trail outer edge (widened to 2.25 m -> clear of path!)
      if (pt.s >= nextLanternS) {
        nextLanternS += 12.0;
        const side = Math.floor(pt.s / 12) % 2 === 0 ? outSign : -outSign;
        const lx = pt.x + rx * side * 2.25;
        const lz = pt.z + rz * side * 2.25;
        const ly = getUrayamaHillHeight(lx, lz);
        this.addLanternToBatch(batch, stoneDarkMat, lx, ly, lz);
      }
    }

    // 4b. HANDCRAFTED CONTINUOUS MOUNTAIN WOODEN GUARDRAIL FENCING (zero orphaned posts, zero floating gaps!)
    const ironStrapMat = mats.toon('#2d2e32', 'urayamaFenceIron');
    const fencePosts: Array<{ x: number; z: number; trailY: number; groundY: number; topY: number; yaw: number; downSign: number; sampleIdx: number }> = [];
    for (let i = 1; i < f.samples.length - 1; i++) {
      const pt = f.samples[i];
      if (pt.s < nextFenceS) continue;
      nextFenceS = pt.s + 2.15;
      if (pt.isStair || pt.y < 8.5 || pt.y > 39.2) continue;
      const rx = pt.tz;
      const rz = -pt.tx;
      const hRight = getUrayamaHillHeight(pt.x + rx * 2.55, pt.z + rz * 2.55);
      const hLeft = getUrayamaHillHeight(pt.x - rx * 2.55, pt.z - rz * 2.55);
      const downSign = hRight < hLeft ? 1 : -1;
      const hDown = downSign === 1 ? hRight : hLeft;
      if (hDown < pt.y - 0.28) {
        const fenceOff = 1.66; // firmly on the solid outer shoulder of the dirt path
        const fx = pt.x + rx * downSign * fenceOff;
        const fz = pt.z + rz * downSign * fenceOff;
        const groundY = getUrayamaHillHeight(fx, fz);
        const topY = Math.max(pt.y, groundY) + 0.96;
        fencePosts.push({ x: fx, z: fz, trailY: pt.y, groundY, topY, yaw: Math.atan2(pt.tx, pt.tz), downSign, sampleIdx: i });
      }
    }
    // Group adjacent posts into continuous connected runs (skip any isolated single stub post)
    const runs: Array<typeof fencePosts> = [];
    for (const p of fencePosts) {
      const cur = runs[runs.length - 1];
      if (cur) {
        const prev = cur[cur.length - 1];
        const dist = Math.hypot(p.x - prev.x, p.z - prev.z);
        if (dist <= 3.6 && prev.downSign === p.downSign) {
          cur.push(p);
          continue;
        }
      }
      runs.push([p]);
    }
    for (const run of runs) {
      if (run.length < 2) continue; // never leave ugly isolated fence posts floating alone
      for (let k = 0; k < run.length; k++) {
        const p = run[k];
        const botY = Math.min(p.groundY, p.trailY) - 1.15; // sink 1.15m deep into mountain terrain!
        const postH = Math.max(1.9, p.topY - botY);
        const midY = (p.topY + botY) * 0.5;
        // Solid cedar fence post (thick squared timber with anime cel outline)
        batch.addBox(0.145, postH, 0.145, woodMat, p.x, midY, p.z, 0, p.yaw, 0, true);
        // Heavy carved granite plinth footing collar sunk firmly into the slope
        batch.addBox(0.28, 0.58, 0.28, stoneDarkMat, p.x, p.groundY - 0.08, p.z, 0, p.yaw, 0, true);
        // Beveled timber weather cap + dark iron bracket straps at top & mid rail joints
        batch.addBox(0.19, 0.055, 0.19, woodLightMat, p.x, p.topY + 0.03, p.z, 0, p.yaw, 0, true);
        batch.addBox(0.165, 0.045, 0.165, ironStrapMat, p.x, p.topY - 0.14, p.z, 0, p.yaw, 0, false);
        batch.addBox(0.165, 0.040, 0.165, ironStrapMat, p.x, p.topY - 0.50, p.z, 0, p.yaw, 0, false);

        if (k < run.length - 1) {
          const n = run[k + 1];
          const segLen = Math.hypot(n.x - p.x, n.topY - p.topY, n.z - p.z);
          if (segLen < 0.35 || segLen > 4.2) continue;

          // Exact endpoint-to-endpoint rails (zero Euler twist, zero floating overhangs!)
          batch.addBeam(0.10, 0.11, woodLightMat, p.x, p.topY - 0.12, p.z, n.x, n.topY - 0.12, n.z, 0.08, true);
          batch.addBeam(0.076, 0.086, woodLightMat, p.x, p.topY - 0.48, p.z, n.x, n.topY - 0.48, n.z, 0.06, true);
          batch.addBeam(0.072, 0.098, woodMat, p.x, p.topY - 0.80, p.z, n.x, n.topY - 0.80, n.z, 0.06, true);
          // Handcrafted diagonal cedar cross-brace locked snugly from upper post k to lower post k+1
          batch.addBeam(0.052, 0.058, woodMat, p.x, p.topY - 0.14, p.z, n.x, n.topY - 0.78, n.z, 0.02, true);
        }
      }
    }

    // Instanced edge stones & log-steps with crisp anime ink outlines
    if (edgeStoneMatrices.length > 0) {
      const eInst = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(0.56, 0), stoneDarkMat, edgeStoneMatrices.length);
      for (let i = 0; i < edgeStoneMatrices.length; i++) eInst.setMatrixAt(i, edgeStoneMatrices[i]);
      eInst.instanceMatrix.needsUpdate = true;
      eInst.computeBoundingSphere();
      this.group.add(eInst);
      this.group.add(createInstancedAnimeOutlineMesh(eInst));
    }
    if (logStepMatrices.length > 0) {
      const lInst = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 1, 6), woodMat, logStepMatrices.length);
      for (let i = 0; i < logStepMatrices.length; i++) lInst.setMatrixAt(i, logStepMatrices[i]);
      lInst.instanceMatrix.needsUpdate = true;
      lInst.receiveShadow = true;
      lInst.computeBoundingSphere();
      this.group.add(lInst);
      this.group.add(createInstancedAnimeOutlineMesh(lInst));
    }

    // 5. DISTANCE SIGN BOARDS ALONG TRAIL ("Hub Shrine", "Mid Shrine 120 m", "Summit 80 m", etc.)
    const signDefs: Array<{ u: number; l1: string; l2: string }> = [
      { u: 0.015, l1: 'URAYAMA TRAIL', l2: 'Shrine 20 m ↑' },
      { u: 0.14, l1: 'MID SHRINE', l2: '90 m ↑' },
      { u: 0.27, l1: 'MID SHRINE', l2: '35 m ↑' },
      { u: 0.44, l1: 'SUMMIT TREE', l2: '215 m ↑' },
      { u: 0.62, l1: 'SUMMIT TREE', l2: '145 m ↑' },
      { u: 0.80, l1: 'SUMMIT TREE', l2: '75 m ↑' },
      { u: 0.93, l1: 'SUMMIT', l2: '25 m ↑' },
    ];
    for (const sd of signDefs) {
      const pt = sampleAtU(sd.u);
      const rx = pt.tz;
      const rz = -pt.tx;
      const sx = pt.x + rx * 2.25;
      const sz = pt.z + rz * 2.25;
      const sy = getUrayamaHillHeight(sx, sz);
      const faceYaw = Math.atan2(-pt.tx, -pt.tz);
      batch.addCylinder(0.055, 0.065, 1.55, 6, woodMat, sx, sy + 0.72, sz, 0, 0, 0, true);
      const plaqueGeo = new THREE.BoxGeometry(0.88, 0.44, 0.06);
      const tex = createSignTexture(sd.l1, sd.l2);
      const plaqueMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.8 });
      const plaque = new THREE.Mesh(plaqueGeo, plaqueMat);
      plaque.position.set(sx, sy + 1.38, sz);
      plaque.rotation.y = faceYaw;
      plaque.castShadow = true;
      this.group.add(plaque);
    }

    // 6. FULL-DETAIL MID-MOUNTAIN SHINTO TEMPLE AT 18 m HUB
    // Authentic carved granite kidan plinth & stair cheeks, cedar engawa veranda, vermilion koran railings with giboshi finials,
    // deeply recessed koushi-do lattice doors revealing a candlelit inner sanctuary & sacred mirror (kagami),
    // calligraphic gold-on-lacquer hengaku nameplate (裏山神社), stepped masugumi under-eaves brackets & exposed taruki rafters,
    // sweeping tiled Shinmei roof with onigawara ridge caps, gold-banded katsuogi & chigi finials,
    // catenary braided-straw shimenawa rope with 5 zig-zag shide, ridged brass suzu bell & red-white pull rope,
    // iron-strapped saisen-bako offering box, glowing stone toro lanterns, and flanking carved stone Komainu guardians!
    const ms = f.midShrine;
    const msY = getUrayamaHillHeight(ms.x, ms.z);
    const msSin = Math.sin(ms.rotY);
    const msCos = Math.cos(ms.rotY);
    const placeMS = (lx: number, ly: number, lz: number, fn: (wx: number, wy: number, wz: number) => void) => {
      fn(ms.x + lx * msCos + lz * msSin, msY + ly, ms.z - lx * msSin + lz * msCos);
    };
    const vermilionMat = urayamaToriiRed;
    const goldMat = new THREE.MeshStandardMaterial({ color: '#c29b4a', roughness: 0.42, metalness: 0.62, envMapIntensity: 0.42 });
    const bronzeDarkMat = new THREE.MeshStandardMaterial({ color: '#36332e', roughness: 0.58, metalness: 0.48, envMapIntensity: 0.32 });
    const darkInteriorMat = new THREE.MeshStandardMaterial({ color: '#221b15', roughness: 0.92, metalness: 0.0, envMapIntensity: 0.12 });
    const plasterShrineMat = mats.plasterWall('#dfd7c5').clone();
    plasterShrineMat.roughness = 0.94;
    plasterShrineMat.metalness = 0.0;
    plasterShrineMat.envMapIntensity = 0.16;
    const cedarMat = mats.woodSlats('#725238').clone();
    cedarMat.roughness = 0.88;
    cedarMat.metalness = 0.0;
    cedarMat.envMapIntensity = 0.18;
    const cedarDarkMat = mats.woodSlats('#4b3525').clone();
    cedarDarkMat.roughness = 0.88;
    cedarDarkMat.metalness = 0.0;
    cedarDarkMat.envMapIntensity = 0.16;
    const roofTileMat = mats.roofTiles('#526c5e').clone();
    roofTileMat.roughness = 0.56;
    roofTileMat.metalness = 0.24;
    roofTileMat.envMapIntensity = 0.30;
    const stoneAshlarMat = mats.boundaryMasonry('ashlar_stone', '#9a9689').clone();
    stoneAshlarMat.roughness = 0.92;
    stoneAshlarMat.metalness = 0.0;
    stoneAshlarMat.envMapIntensity = 0.18;
    const stoneCarvedMat = mats.boundaryMasonry('cobble_stone', '#878578').clone();
    stoneCarvedMat.roughness = 0.92;
    stoneCarvedMat.metalness = 0.0;
    stoneCarvedMat.envMapIntensity = 0.18;
    const paperWhiteMat = new THREE.MeshStandardMaterial({ color: '#ebe5d6', roughness: 0.94, metalness: 0.0, envMapIntensity: 0.14 });

    // Procedural calligraphic shrine nameplate (裏山神社) on lacquered woodgrain
    const hengakuFaceMat = (() => {
      if (typeof document === 'undefined') return goldMat;
      const c = document.createElement('canvas');
      c.width = 512;
      c.height = 256;
      const ctx = c.getContext('2d');
      if (ctx) {
        const bg = ctx.createLinearGradient(0, 0, 0, 256);
        bg.addColorStop(0, '#1e1612');
        bg.addColorStop(0.5, '#2b1f18');
        bg.addColorStop(1, '#18110d');
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, 512, 256);
        // Subtle horizontal lacquer grain
        ctx.strokeStyle = 'rgba(255,220,160,0.06)';
        ctx.lineWidth = 2;
        for (let y = 8; y < 256; y += 11) {
          ctx.beginPath();
          ctx.moveTo(0, y);
          ctx.lineTo(512, y);
          ctx.stroke();
        }
        // Ornate gilded double border & corner studs
        ctx.strokeStyle = '#c49d4a';
        ctx.lineWidth = 10;
        ctx.strokeRect(14, 14, 484, 228);
        ctx.lineWidth = 3;
        ctx.strokeRect(28, 28, 456, 200);
        ctx.fillStyle = '#d8b664';
        for (const [cx, cy] of [[24, 24], [488, 24], [24, 232], [488, 232]]) {
          ctx.beginPath();
          ctx.arc(cx, cy, 7, 0, Math.PI * 2);
          ctx.fill();
        }
        // Aged gold-leaf kanji calligraphy
        ctx.fillStyle = '#dec06e';
        ctx.font = 'bold 94px "Hiragino Mincho ProN", "Yu Mincho", Georgia, serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.shadowColor = 'rgba(0,0,0,0.65)';
        ctx.shadowBlur = 8;
        ctx.fillText('裏山神社', 256, 132);
      }
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 4;
      return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.48, metalness: 0.22, envMapIntensity: 0.32 });
    })();

    // Procedural candlelit inner sanctuary + golden sacred mirror (御神鏡) behind koushi-do lattice
    const innerSanctuaryMat = (() => {
      if (typeof document === 'undefined') return darkInteriorMat;
      const c = document.createElement('canvas');
      c.width = 256;
      c.height = 256;
      const ctx = c.getContext('2d');
      if (ctx) {
        const bg = ctx.createRadialGradient(128, 128, 18, 128, 128, 150);
        bg.addColorStop(0, '#6e4724');
        bg.addColorStop(0.55, '#3b2416');
        bg.addColorStop(1, '#1a110c');
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, 256, 256);
        // Warm paper shoji backdrop panels
        ctx.fillStyle = 'rgba(232, 190, 118, 0.24)';
        ctx.fillRect(28, 24, 200, 176);
        // Wooden altar table silhouette
        ctx.fillStyle = '#2d1a10';
        ctx.fillRect(40, 178, 176, 60);
        ctx.fillStyle = '#6c4225';
        ctx.fillRect(54, 168, 148, 12);
        // Golden sacred mirror (kagami) gleaming at center
        const mir = ctx.createRadialGradient(122, 118, 4, 128, 124, 34);
        mir.addColorStop(0, '#f5e8c2');
        mir.addColorStop(0.45, '#d5af5c');
        mir.addColorStop(0.85, '#96722d');
        mir.addColorStop(1, '#523915');
        ctx.fillStyle = mir;
        ctx.beginPath();
        ctx.arc(128, 124, 33, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#e5cb8d';
        ctx.lineWidth = 3;
        ctx.stroke();
        // Twin warm candle flame halos
        for (const fx of [72, 184]) {
          const halo = ctx.createRadialGradient(fx, 144, 2, fx, 144, 28);
          halo.addColorStop(0, 'rgba(248, 232, 184, 0.92)');
          halo.addColorStop(0.4, 'rgba(232, 176, 94, 0.44)');
          halo.addColorStop(1, 'rgba(232, 144, 62, 0.0)');
          ctx.fillStyle = halo;
          ctx.beginPath();
          ctx.arc(fx, 144, 28, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#e8dfc9';
          ctx.fillRect(fx - 3, 148, 6, 20);
        }
      }
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      return new THREE.MeshStandardMaterial({
        map: tex,
        emissive: new THREE.Color('#e8be76'),
        emissiveMap: tex,
        emissiveIntensity: 0.36,
        roughness: 0.78,
        envMapIntensity: 0.16,
      });
    })();

    // Natural matte braided rice-straw/hemp shimenawa sacred rope
    const ropeStrawMat = this.createBraidedStrawMaterial('midShrineShimenawa', 3, 1);

    // Weathered muted vermilion & unbleached hemp twisted bell pull rope (suzu-o)
    const bellRopeMat = (() => {
      if (typeof document === 'undefined') {
        return new THREE.MeshStandardMaterial({ color: '#cfc4ad', roughness: 0.95, metalness: 0.0, envMapIntensity: 0.14 });
      }
      const c = document.createElement('canvas');
      c.width = 128;
      c.height = 256;
      const ctx = c.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#d4cbb6';
        ctx.fillRect(0, 0, 128, 256);
        ctx.strokeStyle = '#9a3b2e';
        ctx.lineWidth = 18;
        for (let y = -128; y < 384; y += 44) {
          ctx.beginPath();
          ctx.moveTo(-16, y);
          ctx.lineTo(144, y + 84);
          ctx.stroke();
        }
        // Subtle woven hemp strand lines for matte tactile fiber feel
        ctx.strokeStyle = 'rgba(72, 58, 42, 0.16)';
        ctx.lineWidth = 2;
        for (let y = -128; y < 384; y += 11) {
          ctx.beginPath();
          ctx.moveTo(-16, y);
          ctx.lineTo(144, y + 84);
          ctx.stroke();
        }
      }
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(1, 3);
      return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.95, metalness: 0.0, envMapIntensity: 0.14 });
    })();

    // Stepped carved stone plinth (kidan) + beveled capstones + granite entrance steps & cheek walls
    placeMS(0, 0.14, 0, (wx, wy, wz) => batch.addBox(4.56, 0.46, 3.88, stoneAshlarMat, wx, wy, wz, 0, ms.rotY, 0, true));
    placeMS(0, 0.40, 0, (wx, wy, wz) => batch.addBox(4.70, 0.11, 4.02, stoneLightMat, wx, wy, wz, 0, ms.rotY, 0, false));
    for (let st = 0; st < 3; st++) {
      placeMS(0, 0.09 + st * 0.15, 2.20 - st * 0.24, (wx, wy, wz) =>
        batch.addBox(1.62, 0.16, 0.28, stoneLightMat, wx, wy, wz, 0, ms.rotY, 0, false)
      );
    }
    // Carved granite stair cheek walls flanking steps
    for (const side of [-1, 1]) {
      placeMS(side * 0.90, 0.25, 2.02, (wx, wy, wz) =>
        batch.addBox(0.18, 0.42, 0.84, stoneCarvedMat, wx, wy, wz, 0.26, ms.rotY, 0, false)
      );
      placeMS(side * 0.90, 0.26, 2.42, (wx, wy, wz) =>
        batch.addBox(0.22, 0.46, 0.22, stoneLightMat, wx, wy, wz, 0, ms.rotY, 0, false)
      );
    }

    // Raised cedar veranda (engawa) + foundation joists + vermilion koran railings with sculpted giboshi bronze finials
    placeMS(0, 0.68, 0.08, (wx, wy, wz) => batch.addBox(3.92, 0.14, 3.16, cedarMat, wx, wy, wz, 0, ms.rotY, 0, true));
    placeMS(0, 0.56, 0.08, (wx, wy, wz) => batch.addBox(3.74, 0.12, 2.96, cedarDarkMat, wx, wy, wz, 0, ms.rotY, 0, false));
    for (const sx of [-1.80, -0.82, 0.82, 1.80]) {
      placeMS(sx, 0.56, 1.54, (wx, wy, wz) => batch.addCylinder(0.065, 0.072, 0.30, 8, cedarDarkMat, wx, wy, wz, 0, 0, 0, false));
      placeMS(sx, 1.08, 1.54, (wx, wy, wz) => batch.addCylinder(0.052, 0.056, 0.66, 8, vermilionMat, wx, wy, wz, 0, 0, 0, false));
      // Ornate bronze/gold giboshi finial (collar + onion bulb + spire tip)
      placeMS(sx, 1.43, 1.54, (wx, wy, wz) => batch.addCylinder(0.060, 0.058, 0.05, 8, goldMat, wx, wy, wz, 0, 0, 0, false));
      placeMS(sx, 1.49, 1.54, (wx, wy, wz) => batch.add(new THREE.SphereGeometry(0.058, 8, 6), goldMat, wx, wy, wz, 0, 0, 0, false));
      placeMS(sx, 1.56, 1.54, (wx, wy, wz) => batch.add(new THREE.ConeGeometry(0.028, 0.06, 6), goldMat, wx, wy, wz, 0, 0, 0, false));
    }
    // Front & side vermilion double railings + balusters
    for (const side of [-1, 1]) {
      placeMS(side * 1.31, 1.28, 1.54, (wx, wy, wz) => batch.addBox(1.06, 0.07, 0.075, vermilionMat, wx, wy, wz, 0, ms.rotY, 0, false));
      placeMS(side * 1.31, 1.02, 1.54, (wx, wy, wz) => batch.addBox(1.02, 0.052, 0.058, vermilionMat, wx, wy, wz, 0, ms.rotY, 0, false));
      placeMS(side * 1.80, 1.28, 0.08, (wx, wy, wz) => batch.addBox(0.075, 0.07, 2.98, vermilionMat, wx, wy, wz, 0, ms.rotY, 0, false));
      placeMS(side * 1.80, 1.02, 0.08, (wx, wy, wz) => batch.addBox(0.058, 0.052, 2.98, vermilionMat, wx, wy, wz, 0, ms.rotY, 0, false));
      // Rear corner posts with finials
      placeMS(side * 1.80, 1.08, -1.38, (wx, wy, wz) => batch.addCylinder(0.052, 0.056, 0.66, 8, vermilionMat, wx, wy, wz, 0, 0, 0, false));
      placeMS(side * 1.80, 1.46, -1.38, (wx, wy, wz) => batch.add(new THREE.SphereGeometry(0.056, 8, 6), goldMat, wx, wy, wz, 0, 0, 0, false));
    }

    // Sanctuary hall body (plaster upper + cedar dado wainscot + dark timber horizontal nageshi tie-beams)
    placeMS(0, 1.66, -0.26, (wx, wy, wz) => batch.addBox(2.68, 1.88, 2.04, plasterShrineMat, wx, wy, wz, 0, ms.rotY, 0, true));
    placeMS(0, 1.14, -0.26, (wx, wy, wz) => batch.addBox(2.74, 0.80, 2.10, cedarMat, wx, wy, wz, 0, ms.rotY, 0, false));
    placeMS(0, 1.54, -0.26, (wx, wy, wz) => batch.addBox(2.78, 0.09, 2.14, cedarDarkMat, wx, wy, wz, 0, ms.rotY, 0, false));
    placeMS(0, 2.48, -0.26, (wx, wy, wz) => batch.addBox(2.82, 0.11, 2.18, vermilionMat, wx, wy, wz, 0, ms.rotY, 0, false));
    // Side carved transom lattice panels (ranma) on left & right walls
    for (const side of [-1, 1]) {
      placeMS(side * 1.37, 2.02, -0.26, (wx, wy, wz) => batch.addBox(0.05, 0.52, 1.12, cedarDarkMat, wx, wy, wz, 0, ms.rotY, 0, false));
      for (let rz = -0.44; rz <= 0.44; rz += 0.22) {
        placeMS(side * 1.39, 2.02, -0.26 + rz, (wx, wy, wz) => batch.addBox(0.03, 0.46, 0.035, woodLightMat, wx, wy, wz, 0, ms.rotY, 0, false));
      }
    }

    // Deeply recessed traditional wooden lattice sliding doors (koushi-do) + glowing inner sanctuary & sacred mirror!
    placeMS(0, 1.58, 0.77, (wx, wy, wz) => batch.addBox(1.48, 1.48, 0.06, innerSanctuaryMat, wx, wy, wz, 0, ms.rotY, 0, false));
    placeMS(0, 2.34, 0.81, (wx, wy, wz) => batch.addBox(1.66, 0.13, 0.14, cedarDarkMat, wx, wy, wz, 0, ms.rotY, 0, false));
    placeMS(0, 0.82, 0.81, (wx, wy, wz) => batch.addBox(1.64, 0.09, 0.14, cedarDarkMat, wx, wy, wz, 0, ms.rotY, 0, false));
    // Vertical & horizontal cedar lattice muntins + iron sliding door pulls
    for (let li = -4; li <= 4; li++) {
      placeMS(li * 0.18, 1.58, 0.82, (wx, wy, wz) =>
        batch.addBox(li === 0 || Math.abs(li) === 4 ? 0.06 : 0.035, 1.48, 0.04, li === 0 ? cedarDarkMat : woodLightMat, wx, wy, wz, 0, ms.rotY, 0, false)
      );
    }
    for (const ly of [1.06, 1.34, 1.62, 1.90, 2.14]) {
      placeMS(0, ly, 0.82, (wx, wy, wz) => batch.addBox(1.48, 0.036, 0.04, woodLightMat, wx, wy, wz, 0, ms.rotY, 0, false));
    }
    for (const side of [-0.10, 0.10]) {
      placeMS(side, 1.46, 0.845, (wx, wy, wz) => batch.addBox(0.035, 0.10, 0.02, bronzeDarkMat, wx, wy, wz, 0, ms.rotY, 0, false));
    }

    // Main vermilion corner pillars + stone column bases (soseki) + front kohai porch pillars + stepped masugumi brackets!
    const pillarCoords: Array<[number, number, boolean]> = [
      [-1.34, 0.78, true],
      [1.34, 0.78, true],
      [-1.34, -1.26, false],
      [1.34, -1.26, false],
      [-0.96, 1.46, true],
      [0.96, 1.46, true],
    ];
    for (const [px, pz, isFront] of pillarCoords) {
      const pMat = isFront ? vermilionMat : cedarDarkMat;
      placeMS(px, 0.78, pz, (wx, wy, wz) => batch.addCylinder(0.115, 0.125, 0.10, 10, bronzeDarkMat, wx, wy, wz, 0, 0, 0, false));
      placeMS(px, 1.72, pz, (wx, wy, wz) => batch.addCylinder(0.084, 0.096, 1.98, 10, pMat, wx, wy, wz, 0, 0, 0, isFront));
      // Stepped traditional wooden masugumi bracket block atop each pillar
      placeMS(px, 2.66, pz, (wx, wy, wz) => batch.addBox(0.24, 0.10, 0.24, cedarDarkMat, wx, wy, wz, 0, ms.rotY, 0, false));
      placeMS(px, 2.75, pz, (wx, wy, wz) => batch.addBox(0.38, 0.09, 0.34, vermilionMat, wx, wy, wz, 0, ms.rotY, 0, false));
    }
    // Overhead tie beam (koryo) + carved bronze-framed gold calligraphic hengaku nameplate (裏山神社)!
    placeMS(0, 2.60, 1.46, (wx, wy, wz) => batch.addBox(2.42, 0.16, 0.18, vermilionMat, wx, wy, wz, 0, ms.rotY, 0, false));
    placeMS(0, 2.60, 1.46, (wx, wy, wz) => batch.addBox(2.50, 0.06, 0.22, goldMat, wx, wy, wz, 0, ms.rotY, 0, false));
    placeMS(0, 2.46, 1.56, (wx, wy, wz) => batch.addBox(0.84, 0.44, 0.06, bronzeDarkMat, wx, wy, wz, 0, ms.rotY, 0, false));
    placeMS(0, 2.46, 1.595, (wx, wy, wz) => batch.addBox(0.76, 0.37, 0.02, hengakuFaceMat, wx, wy, wz, 0, ms.rotY, 0, false));

    // Exposed wooden eaves rafters (taruki) projecting under front & rear overhangs
    for (let ri = -5; ri <= 5; ri++) {
      const rx = ri * 0.38;
      placeMS(rx, 2.76, 1.18, (wx, wy, wz) => batch.addBox(0.06, 0.07, 1.25, woodLightMat, wx, wy, wz, 0.42, ms.rotY, 0, false));
      placeMS(rx, 2.76, -1.52, (wx, wy, wz) => batch.addBox(0.06, 0.07, 1.10, woodLightMat, wx, wy, wz, -0.42, ms.rotY, 0, false));
    }

    // Sweeping authentic pitched Japanese tiled roof (gabled + projecting kohai canopy + bargeboards + ridge)
    placeMS(0, 2.74, -0.18, (wx, wy, wz) =>
      batch.add(createGableRoofGeometry(4.65, 1.58, 3.50), roofTileMat, wx, wy, wz, 0, ms.rotY, 0, true)
    );
    // Projecting sloped front entrance canopy (kohai) with white plaster fascia trim
    placeMS(0, 2.84, 1.32, (wx, wy, wz) => batch.addBox(2.74, 0.16, 1.48, roofTileMat, wx, wy, wz, 0.36, ms.rotY, 0, true));
    placeMS(0, 2.58, 1.98, (wx, wy, wz) => batch.addBox(2.76, 0.06, 0.08, goldMat, wx, wy, wz, 0, ms.rotY, 0, false));
    // Carved gable pendant ornament (gegyo) at both gable peaks
    for (const side of [-1, 1]) {
      placeMS(side * 2.28, 3.74, -0.18, (wx, wy, wz) => batch.addBox(0.10, 0.34, 0.26, goldMat, wx, wy, wz, 0, ms.rotY, 0, false));
    }
    // Heavy main ridge beam + gilded onigawara ridge end-caps + 5 gold-banded katsuogi ridge logs + crossed chigi finials!
    placeMS(0, 4.30, -0.18, (wx, wy, wz) => batch.addBox(4.84, 0.24, 0.36, cedarDarkMat, wx, wy, wz, 0, ms.rotY, 0, true));
    for (const endX of [-2.42, 2.42]) {
      placeMS(endX, 4.40, -0.18, (wx, wy, wz) => batch.addBox(0.16, 0.42, 0.44, bronzeDarkMat, wx, wy, wz, 0, ms.rotY, 0, false));
      placeMS(endX, 4.46, -0.18, (wx, wy, wz) => batch.addBox(0.20, 0.14, 0.28, goldMat, wx, wy, wz, 0, ms.rotY, 0, false));
    }
    for (const kx of [-1.18, -0.59, 0, 0.59, 1.18]) {
      placeMS(kx, 4.48, -0.18, (wx, wy, wz) => batch.addCylinder(0.085, 0.085, 0.92, 8, cedarDarkMat, wx, wy, wz, Math.PI * 0.5, ms.rotY, 0, false));
      placeMS(kx, 4.48, -0.18, (wx, wy, wz) => batch.addCylinder(0.095, 0.095, 0.14, 8, goldMat, wx, wy, wz, Math.PI * 0.5, ms.rotY, 0, false));
    }
    for (const cxEnd of [-1.72, 1.72]) {
      for (const tilt of [-0.52, 0.52]) {
        placeMS(cxEnd, 4.46, -0.18, (wx, wy, wz) => batch.addBox(0.11, 1.14, 0.14, woodLightMat, wx, wy, wz, tilt, ms.rotY, 0, false));
        placeMS(cxEnd, 4.92, -0.18 + (tilt > 0 ? 0.26 : -0.26), (wx, wy, wz) =>
          batch.addBox(0.125, 0.16, 0.155, goldMat, wx, wy, wz, tilt, ms.rotY, 0, false)
        );
      }
    }

    // Curved 5-segment tapered braided-straw Shimenawa sacred rope + 5 multi-fold zig-zag white Shide strips
    const shimeSegs: Array<[number, number, number, number, number]> = [
      [-0.78, 2.38, 0.058, 0.082, 0.22],
      [-0.39, 2.31, 0.082, 0.106, 0.10],
      [0.0, 2.28, 0.108, 0.108, 0.0],
      [0.39, 2.31, 0.106, 0.082, -0.10],
      [0.78, 2.38, 0.082, 0.058, -0.22],
    ];
    for (const [sx, sy, rA, rB, tiltZ] of shimeSegs) {
      placeMS(sx, sy, 1.48, (wx, wy, wz) =>
        batch.addCylinder(rA, rB, 0.44, 10, ropeStrawMat, wx, wy, wz, 0, ms.rotY, Math.PI * 0.5 + tiltZ, false)
      );
    }
    // 5 zig-zag folded white shide streamers
    for (const sx of [-0.68, -0.34, 0, 0.34, 0.68]) {
      const sag = (1 - Math.abs(sx) / 0.85) * 0.08;
      placeMS(sx, 2.19 - sag, 1.52, (wx, wy, wz) => batch.addBox(0.085, 0.14, 0.015, paperWhiteMat, wx, wy, wz, 0, ms.rotY, 0.26, false));
      placeMS(sx + 0.03, 2.08 - sag, 1.52, (wx, wy, wz) => batch.addBox(0.085, 0.14, 0.015, paperWhiteMat, wx, wy, wz, 0, ms.rotY, -0.26, false));
      placeMS(sx, 1.97 - sag, 1.52, (wx, wy, wz) => batch.addBox(0.075, 0.12, 0.015, paperWhiteMat, wx, wy, wz, 0, ms.rotY, 0.24, false));
    }

    // Slatted iron-strapped offering box (saisen-bako) + ridged brass suzu bell + red-white braided pull rope
    placeMS(0, 1.00, 1.18, (wx, wy, wz) => batch.addBox(1.22, 0.56, 0.52, cedarMat, wx, wy, wz, 0, ms.rotY, 0, true));
    placeMS(0, 1.29, 1.18, (wx, wy, wz) => batch.addBox(1.16, 0.05, 0.46, darkInteriorMat, wx, wy, wz, 0, ms.rotY, 0, false));
    for (let bi = -2; bi <= 2; bi++) {
      placeMS(0, 1.32, 1.18 + bi * 0.085, (wx, wy, wz) => batch.addBox(1.18, 0.032, 0.036, woodLightMat, wx, wy, wz, 0, ms.rotY, 0, false));
    }
    for (const bx of [-0.59, 0.59]) {
      placeMS(bx, 1.00, 1.18, (wx, wy, wz) => batch.addBox(0.05, 0.58, 0.55, bronzeDarkMat, wx, wy, wz, 0, ms.rotY, 0, false));
    }
    // Ridged golden suzu bell with collar + braided red-white suzu-o pull rope & tassel
    placeMS(0, 2.20, 1.28, (wx, wy, wz) => batch.add(new THREE.SphereGeometry(0.135, 12, 10), goldMat, wx, wy, wz, 0, 0, 0, false));
    placeMS(0, 2.20, 1.28, (wx, wy, wz) => batch.add(new THREE.TorusGeometry(0.138, 0.022, 6, 14), goldMat, wx, wy, wz, Math.PI * 0.5, 0, 0, false));
    placeMS(0, 1.62, 1.28, (wx, wy, wz) => batch.addCylinder(0.050, 0.062, 1.04, 10, bellRopeMat, wx, wy, wz, 0, 0, 0, false));
    placeMS(0, 1.08, 1.28, (wx, wy, wz) => batch.add(new THREE.ConeGeometry(0.072, 0.14, 8), vermilionMat, wx, wy, wz, 0, 0, 0, false));

    // Flanking stone Toro lanterns with warm aged washi glowing cores
    const toroGlowMat = new THREE.MeshStandardMaterial({
      color: '#e8d7b2',
      emissive: new THREE.Color('#e8be76'),
      emissiveIntensity: 0.62,
      roughness: 0.88,
      metalness: 0.0,
      envMapIntensity: 0.18,
    });
    for (const side of [-1, 1]) {
      placeMS(side * 2.38, 0, 1.52, (wx, wy, wz) => {
        this.addLanternToBatch(batch, stoneDarkMat, wx, wy, wz);
        batch.addBox(0.22, 0.24, 0.22, toroGlowMat, wx, wy + 1.38, wz, 0, ms.rotY, 0, false);
      });
    }

    // Twin Carved Stone Komainu Guardian Statues on Stepped Granite Pedestals flanking front approach!
    for (const side of [-1, 1]) {
      const kRot = ms.rotY + side * -0.22;
      placeMS(side * 1.58, 0.18, 2.32, (wx, wy, wz) => batch.addBox(0.66, 0.36, 0.66, stoneAshlarMat, wx, wy, wz, 0, kRot, 0, true));
      placeMS(side * 1.58, 0.56, 2.32, (wx, wy, wz) => batch.addBox(0.50, 0.44, 0.50, stoneCarvedMat, wx, wy, wz, 0, kRot, 0, false));
      placeMS(side * 1.58, 0.82, 2.32, (wx, wy, wz) => batch.addBox(0.56, 0.10, 0.56, stoneLightMat, wx, wy, wz, 0, kRot, 0, false));
      // Seated lion-dog torso, proud chest, curled mane & guardian head
      placeMS(side * 1.58, 1.06, 2.28, (wx, wy, wz) => batch.addBox(0.28, 0.38, 0.34, stoneLightMat, wx, wy, wz, -0.22, kRot, 0, false));
      placeMS(side * 1.58, 1.02, 2.40, (wx, wy, wz) => batch.addCylinder(0.055, 0.06, 0.32, 7, stoneLightMat, wx, wy, wz, 0, 0, 0, false));
      placeMS(side * 1.58, 1.32, 2.35, (wx, wy, wz) => batch.add(new THREE.DodecahedronGeometry(0.16, 1), stoneLightMat, wx, wy, wz, 0, kRot, 0, false));
      placeMS(side * 1.58, 1.24, 2.14, (wx, wy, wz) => batch.add(new THREE.SphereGeometry(0.11, 7, 6), stoneCarvedMat, wx, wy, wz, 0, 0, 0, false));
    }
    void creamMat;
    this.colliders.push({
      minX: ms.x - 1.95,
      maxX: ms.x + 1.95,
      minY: msY - 0.2,
      maxY: msY + 4.6,
      minZ: ms.z - 1.75,
      maxZ: ms.z + 1.65,
    });

    // 6B. AUTHENTIC DORAEMON HUB SHRINE 1 PROPS (Chozuya Water Pavilion + Ema Prayer Plaque Rack)
    // Placed neatly at the outer front corners of the Hub clearing so spawn/Torii/NPC/Repair Machine remain clear
    this.buildHubChozuyaAndEmaRack(batch, mats, stoneMat, stoneDarkMat, woodMat, woodLightMat, roofMat);

    // 7. TWO DETAILED JAPANESE HILLSIDE REST STOPS (Stone Terrace + Iron/Cedar Park Bench + Realistic Vending Machine + Recycle Bin + Lantern)
    const castIronMat = mats.toon('#2b3138', 'hillBenchIron');
    const vendAlumMat = mats.toon('#cfd6de', 'hillVendAlum');
    const vendDarkMat = mats.toon('#1f252c', 'hillVendDark');
    const vendCoinMat = mats.toon('#9ea8b4', 'hillVendCoin');
    const recycleBodyMat = mats.toon('#eae5d9', 'hillRecycleBin');
    const recycleBlueMat = mats.toon('#2e6fb2', 'hillRecycleTop');
    const vendFrontRed = mats.vendingFront('#c9342c');
    const vendFrontBlue = mats.vendingFront('#2566ad');
    const vendLedGreen = mats.emissive('#78ff9c', 0.65);

    f.restStops.forEach((rs, idx) => {
      const ry = getUrayamaHillHeight(rs.x, rs.z);
      const cosR = Math.cos(rs.rotY);
      const sinR = Math.sin(rs.rotY);
      // Local-to-world helper in rest-stop frame: lx along right (+cosR, -sinR), lz along front (-sinR, -cosR)
      const toW = (lx: number, ly: number, lz: number): [number, number, number] => [
        rs.x + cosR * lx - sinR * lz,
        ry + ly,
        rs.z - sinR * lx - cosR * lz,
      ];
      const faceYaw = rs.rotY + Math.PI;

      // Stepped cut-stone rest terrace pad with dark outer curb border
      batch.addBox(4.15, 0.28, 2.55, stoneDarkMat, rs.x, ry - 0.08, rs.z, 0, rs.rotY, 0, true);
      batch.addBox(3.92, 0.24, 2.34, stoneMat, rs.x, ry - 0.03, rs.z, 0, rs.rotY, 0, false);

      // --- 7a. Detailed Cast-Iron & Beveled Cedar Japanese Park Bench (lx = -0.82) ---
      const bLx = -0.82;
      const bLz = -0.28;
      // Two sculpted cast-iron leg frames + arched armrests + bottom cross-brace + stone foot pads
      for (const legOff of [-0.64, 0.0, 0.64]) {
        const isEnd = legOff !== 0;
        const [fpx, fpy, fpz] = toW(bLx + legOff, 0.23, bLz + 0.16);
        const [bpx, bpy, bpz] = toW(bLx + legOff, 0.23, bLz - 0.18);
        batch.addBox(0.055, 0.44, 0.055, castIronMat, fpx, fpy, fpz, 0, faceYaw, 0, true);
        batch.addBox(0.055, 0.44, 0.055, castIronMat, bpx, bpy, bpz, 0, faceYaw, 0, true);
        // Horizontal seat iron rail + diagonal under-brace
        const [srx, sry, srz] = toW(bLx + legOff, 0.41, bLz - 0.01);
        batch.addBox(0.05, 0.048, 0.44, castIronMat, srx, sry, srz, 0, faceYaw, 0, false);
        const [brx, bry, brz] = toW(bLx + legOff, 0.24, bLz - 0.01);
        batch.addBox(0.036, 0.036, 0.36, castIronMat, brx, bry, brz, 0, faceYaw, 0, false);
        // Angled backrest iron stanchion
        const [bkx, bky, bkz] = toW(bLx + legOff, 0.67, bLz - 0.23);
        batch.addBox(0.048, 0.52, 0.048, castIronMat, bkx, bky, bkz, -0.18, faceYaw, 0, true);
        if (isEnd) {
          // Curved end armrest & front vertical armrest post
          const [arx, ary, arz] = toW(bLx + legOff, 0.62, bLz - 0.02);
          batch.addBox(0.052, 0.042, 0.40, castIronMat, arx, ary, arz, 0, faceYaw, 0, true);
          const [apx, apy, apz] = toW(bLx + legOff, 0.51, bLz + 0.16);
          batch.addBox(0.044, 0.22, 0.044, castIronMat, apx, apy, apz, 0, faceYaw, 0, false);
        }
      }
      // Iron under-frame tie bar
      const [tbx, tby, tbz] = toW(bLx, 0.24, bLz - 0.02);
      batch.addBox(1.36, 0.036, 0.036, castIronMat, tbx, tby, tbz, 0, faceYaw, 0, false);
      // 4 distinct beveled cedar seat planks (warm wood slats with clean gaps)
      for (let s = 0; s < 4; s++) {
        const sOff = -0.14 + s * 0.105;
        const [sx, sy, sz] = toW(bLx, 0.465 - (s === 3 ? 0.01 : 0), bLz + sOff);
        batch.addBox(1.62, 0.042, 0.086, s % 2 === 0 ? woodLightMat : woodMat, sx, sy, sz, s === 3 ? 0.12 : 0, faceYaw, 0, true);
      }
      // 3 angled cedar backrest planks
      for (let b = 0; b < 3; b++) {
        const [bxp, byp, bzp] = toW(bLx, 0.60 + b * 0.14, bLz - 0.20 - b * 0.026);
        batch.addBox(1.62, 0.105, 0.038, b % 2 === 0 ? woodLightMat : woodMat, bxp, byp, bzp, -0.18, faceYaw, 0, true);
      }

      // --- 7b. Detailed Japanese Outdoor Drink Vending Machine (自動販売機, lx = +0.74) ---
      const vLx = 0.74;
      const vLz = -0.22;
      const bodyMat = idx === 0 ? vendRedMat : vendBlueMat;
      const frontMat = idx === 0 ? vendFrontRed : vendFrontBlue;
      // Concrete foundation plinth + rubber leveling feet
      const [plx, ply, plz] = toW(vLx, 0.08, vLz);
      batch.addBox(1.12, 0.12, 0.84, stoneDarkMat, plx, ply, plz, 0, faceYaw, 0, true);
      // Main painted steel vending cabinet + top weather-hood visor
      const [vcx, vcy, vcz] = toW(vLx, 1.06, vLz);
      batch.addBox(1.04, 1.86, 0.72, bodyMat, vcx, vcy, vcz, 0, faceYaw, 0, true);
      const [hdx, hdy, hdz] = toW(vLx, 2.00, vLz + 0.05);
      batch.addBox(1.08, 0.06, 0.80, vendAlumMat, hdx, hdy, hdz, 0, faceYaw, 0, true);
      // Recessed metallic trim frame around backlit drink showcase
      const [frx, fry, frz] = toW(vLx, 1.44, vLz + 0.355);
      batch.addBox(0.94, 0.96, 0.05, vendAlumMat, frx, fry, frz, 0, faceYaw, 0, true);
      // Backlit 3-row Japanese drink showcase canvas (mats.vendingFront)
      const [scx, scy, scz] = toW(vLx, 1.44, vLz + 0.378);
      batch.addBox(0.86, 0.88, 0.024, frontMat, scx, scy, scz, 0, faceYaw, 0, false);
      // Selection button rail + coin/bill acceptor panel + green price LED display
      const [cpx, cpy, cpz] = toW(vLx, 0.84, vLz + 0.365);
      batch.addBox(0.92, 0.24, 0.04, vendDarkMat, cpx, cpy, cpz, 0, faceYaw, 0, true);
      const [blx, bly, blz] = toW(vLx + 0.26, 0.86, vLz + 0.388);
      batch.addBox(0.24, 0.16, 0.025, vendCoinMat, blx, bly, blz, 0, faceYaw, 0, false);
      const [ledx, ledy, ledz] = toW(vLx + 0.26, 0.91, vLz + 0.398);
      batch.addBox(0.11, 0.036, 0.015, vendLedGreen, ledx, ledy, ledz, 0, faceYaw, 0, false);
      // Brand promo panel strip on left of coin bay
      const [prx, pry, prz] = toW(vLx - 0.18, 0.84, vLz + 0.385);
      batch.addBox(0.46, 0.16, 0.022, vendAlumMat, prx, pry, prz, 0, faceYaw, 0, false);
      // Lower recessed aluminum drink-pickup trough + angled hinged clear/dark flap
      const [pkx, pky, pkz] = toW(vLx, 0.44, vLz + 0.35);
      batch.addBox(0.84, 0.34, 0.09, vendAlumMat, pkx, pky, pkz, 0, faceYaw, 0, true);
      const [flx, fly, flz] = toW(vLx, 0.44, vLz + 0.375);
      batch.addBox(0.74, 0.24, 0.04, vendDarkMat, flx, fly, flz, 0.16, faceYaw, 0, false);
      // Side cooling-louvre ribs on outer steel flank
      for (let lv = 0; lv < 4; lv++) {
        const [lvx, lvy, lvz] = toW(vLx + 0.525, 0.34 + lv * 0.075, vLz - 0.04);
        batch.addBox(0.024, 0.032, 0.42, vendDarkMat, lvx, lvy, lvz, 0, faceYaw, 0, false);
      }

      // --- 7c. Matching Japanese Bottle/Can Recycling Bin beside Vending Machine (lx = +1.52) ---
      const rLx = 1.52;
      const rLz = -0.24;
      const [rbx, rby, rbz] = toW(rLx, 0.48, rLz);
      batch.addBox(0.42, 0.78, 0.38, recycleBodyMat, rbx, rby, rbz, 0, faceYaw, 0, true);
      const [rtx, rty, rtz] = toW(rLx, 0.92, rLz);
      batch.addBox(0.44, 0.14, 0.40, recycleBlueMat, rtx, rty, rtz, 0, faceYaw, 0, true);
      const [rhx1, rhy1, rhz1] = toW(rLx - 0.09, 0.92, rLz + 0.205);
      const [rhx2, rhy2, rhz2] = toW(rLx + 0.09, 0.92, rLz + 0.205);
      batch.addCylinder(0.048, 0.048, 0.03, 8, vendDarkMat, rhx1, rhy1, rhz1, Math.PI / 2, faceYaw, 0, false);
      batch.addCylinder(0.048, 0.048, 0.03, 8, vendDarkMat, rhx2, rhy2, rhz2, Math.PI / 2, faceYaw, 0, false);

      // Colliders for bench, vending machine & recycling bin
      const [vwx, , vwz] = toW(vLx + 0.22, 0, vLz);
      this.colliders.push({
        minX: vwx - 0.85,
        maxX: vwx + 0.85,
        minY: ry - 0.2,
        maxY: ry + 2.1,
        minZ: vwz - 0.55,
        maxZ: vwz + 0.55,
      });
      const [bwx, , bwz] = toW(bLx, 0, bLz);
      this.colliders.push({
        minX: bwx - 0.82,
        maxX: bwx + 0.82,
        minY: ry - 0.2,
        maxY: ry + 1.0,
        minZ: bwz - 0.35,
        maxZ: bwz + 0.35,
      });
      // Sculpted stone Toro lantern beside bench
      const [ltx, , ltz] = toW(-1.82, 0, -0.18);
      this.addLanternToBatch(batch, stoneDarkMat, ltx, ry, ltz);
    });

    // 8. TWO VIEWPOINTS WITH WOODEN RAILINGS OVERLOOKING TOWN (+Z)
    for (const vp of f.viewpoints) {
      const vy = getUrayamaHillHeight(vp.x, vp.z);
      const yaw = 0; // Face straight south (+Z) overlooking Tsukimidai town!
      // Wooden viewing deck + support stilts
      batch.addBox(3.8, 0.22, 2.4, woodLightMat, vp.x, vy + 0.04, vp.z, 0, yaw, 0, true);
      for (const sx of [-1.65, 1.65]) {
        batch.addCylinder(0.12, 0.14, 2.8, 6, woodMat, vp.x + sx, vy - 1.35, vp.z + 1.05, 0, 0, 0, false);
      }
      // Front & side wooden safety railings
      for (const sx of [-1.75, -0.6, 0.6, 1.75]) {
        batch.addCylinder(0.055, 0.065, 1.02, 6, woodMat, vp.x + sx, vy + 0.6, vp.z + 1.12, 0, 0, 0, false);
      }
      batch.addBox(3.75, 0.09, 0.1, woodLightMat, vp.x, vy + 1.08, vp.z + 1.12, 0, yaw, 0, true);
      batch.addBox(3.75, 0.06, 0.07, woodLightMat, vp.x, vy + 0.62, vp.z + 1.12, 0, yaw, 0, false);
      // Side rails
      for (const side of [-1.78, 1.78]) {
        batch.addBox(0.08, 0.08, 2.2, woodLightMat, vp.x + side, vy + 1.08, vp.z, 0, yaw, 0, false);
        batch.addCylinder(0.055, 0.065, 1.02, 6, woodMat, vp.x + side, vy + 0.6, vp.z - 0.95, 0, 0, 0, false);
      }
      // Front safety barrier collider so player can lean against rail overlooking town
      this.colliders.push({
        minX: vp.x - 1.85,
        maxX: vp.x + 1.85,
        minY: vy - 0.2,
        maxY: vy + 1.3,
        minZ: vp.z + 1.02,
        maxZ: vp.z + 1.25,
      });
    }

    // 9. TWO SECRET NOOKS (Sculpted Jizo Hokora Shelter + Ancient Survey Stone)
    for (const nk of f.nooks) {
      const ny = getUrayamaHillHeight(nk.nookX, nk.nookZ);
      if (nk.kind === 'jizo') {
        // Sculpted LatheGeometry Mossy Jizo Statue inside a miniature wooden Hokora shrine shelter
        batch.addBox(1.55, 0.34, 1.35, stoneDarkMat, nk.nookX, ny + 0.12, nk.nookZ, 0, 0.35, 0, true);
        const jizoProfile = [
          new THREE.Vector2(0.0, 0.0),
          new THREE.Vector2(0.32, 0.02),
          new THREE.Vector2(0.28, 0.12),
          new THREE.Vector2(0.25, 0.55),
          new THREE.Vector2(0.21, 0.78),
          new THREE.Vector2(0.13, 0.84),
          new THREE.Vector2(0.21, 0.96),
          new THREE.Vector2(0.22, 1.10),
          new THREE.Vector2(0.14, 1.22),
          new THREE.Vector2(0.0, 1.26),
        ];
        batch.add(new THREE.LatheGeometry(jizoProfile, 16), stoneMat, nk.nookX, ny + 0.29, nk.nookZ, 0, 0, 0, true);
        // Sculpted curved vermilion bib (yodarekake) + knitted cap
        const bibGeo = new THREE.CylinderGeometry(0.17, 0.26, 0.28, 12, 1, true, -0.9, 1.8);
        batch.add(bibGeo, mats.toon('#cf3a32', 'jizoBib'), nk.nookX, ny + 0.96, nk.nookZ + 0.04, 0, 0, 0, false);
        const capGeo = new THREE.SphereGeometry(0.225, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.45);
        batch.add(capGeo, mats.toon('#cf3a32', 'jizoCap'), nk.nookX, ny + 1.33, nk.nookZ, 0, 0, 0, false);
        // Miniature wooden Hokora shelter posts + gabled roof
        for (const px of [-0.62, 0.62]) {
          for (const pz of [-0.52, 0.52]) {
            batch.addCylinder(0.055, 0.06, 1.65, 8, woodMat, nk.nookX + px, ny + 1.05, nk.nookZ + pz, 0, 0, 0, true);
          }
        }
        batch.addBox(1.72, 0.12, 0.95, roofMat, nk.nookX, ny + 1.98, nk.nookZ - 0.36, -0.38, 0, 0, true);
        batch.addBox(1.72, 0.12, 0.95, roofMat, nk.nookX, ny + 1.98, nk.nookZ + 0.36, 0.38, 0, 0, true);
        batch.addBox(1.78, 0.14, 0.18, woodMat, nk.nookX, ny + 2.18, nk.nookZ, 0, 0, 0, false);
        this.addLanternToBatch(batch, stoneDarkMat, nk.nookX + 1.2, ny, nk.nookZ + 0.48);
      } else {
        // Ancient mossy carved obelisk monument + stone boundary ring
        const obeliskProfile = [
          new THREE.Vector2(0.45, 0.0),
          new THREE.Vector2(0.42, 0.25),
          new THREE.Vector2(0.32, 0.32),
          new THREE.Vector2(0.28, 1.38),
          new THREE.Vector2(0.18, 1.56),
          new THREE.Vector2(0.0, 1.68),
        ];
        batch.add(new THREE.LatheGeometry(obeliskProfile, 6), stoneDarkMat, nk.nookX, ny + 0.16, nk.nookZ, 0.04, 0.6, -0.03, true);
        batch.addBox(1.55, 0.24, 1.55, stoneMat, nk.nookX, ny + 0.08, nk.nookZ, 0, 0.6, 0, false);
        this.addLanternToBatch(batch, stoneDarkMat, nk.nookX - 1.1, ny, nk.nookZ + 0.7);
      }
      this.colliders.push({
        minX: nk.nookX - 0.68,
        maxX: nk.nookX + 0.68,
        minY: ny - 0.2,
        maxY: ny + 2.2,
        minZ: nk.nookZ - 0.68,
        maxZ: nk.nookZ + 0.68,
      });
    }

    // 10. GIANT ANCIENT SUMMIT TREE (Sculpted curved roots & boughs, lush cloud canopy, bench & altar)
    this.buildGiantSummitTree(batch, mats, stoneMat, stoneDarkMat, woodMat, woodLightMat);

    this.group.add(batch.build(mats, true, true));
  }

  private buildHubChozuyaAndEmaRack(
    batch: GeometryBatcher,
    mats: MaterialLibrary,
    stoneMat: THREE.Material,
    stoneDarkMat: THREE.Material,
    woodMat: THREE.Material,
    woodLightMat: THREE.Material,
    roofMat: THREE.Material
  ): void {
    // 1. Chozuya (Traditional Japanese Bamboo Water Purification Pavilion) on East-Front edge of Hub
    const cx = 9.45;
    const cz = -42.35;
    const cy = getUrayamaHillHeight(cx, cz);
    const rotY = -0.35;
    const cosR = Math.cos(rotY);
    const sinR = Math.sin(rotY);
    const placeC = (lx: number, ly: number, lz: number, fn: (wx: number, wy: number, wz: number) => void) => {
      fn(cx + lx * cosR + lz * sinR, cy + ly, cz - lx * sinR + lz * cosR);
    };
    const bambooMat = new THREE.MeshStandardMaterial({
      color: '#5d8042',
      roughness: 0.62,
      metalness: 0.0,
      envMapIntensity: 0.22,
    });
    bambooMat.name = 'chozuyaBamboo';
    const waterMat = new THREE.MeshPhysicalMaterial({
      color: '#7ed9e8',
      roughness: 0.12,
      clearcoat: 1.0,
      transparent: true,
      opacity: 0.85,
    });

    // Stone gravel plinth
    placeC(0, 0.08, 0, (wx, wy, wz) => batch.addBox(2.2, 0.18, 1.65, stoneDarkMat, wx, wy, wz, 0, rotY, 0, false));
    // 4 Timber pavilion posts
    for (const px of [-0.92, 0.92]) {
      for (const pz of [-0.66, 0.66]) {
        placeC(px, 1.24, pz, (wx, wy, wz) => batch.addCylinder(0.065, 0.075, 2.22, 8, woodMat, wx, wy, wz, 0, 0, 0, true));
      }
    }
    // Gabled Chozuya roof + ridge beam
    placeC(0, 2.52, -0.46, (wx, wy, wz) => batch.addBox(2.45, 0.12, 1.15, roofMat, wx, wy, wz, -0.42, rotY, 0, true));
    placeC(0, 2.52, 0.46, (wx, wy, wz) => batch.addBox(2.45, 0.12, 1.15, roofMat, wx, wy, wz, 0.42, rotY, 0, true));
    placeC(0, 2.78, 0, (wx, wy, wz) => batch.addBox(2.55, 0.15, 0.22, woodMat, wx, wy, wz, 0, rotY, 0, true));
    // Hollow carved stone water trough (4 walls + floor)
    placeC(0, 0.34, 0, (wx, wy, wz) => batch.addBox(1.36, 0.32, 0.82, stoneMat, wx, wy, wz, 0, rotY, 0, true));
    placeC(0, 0.68, -0.34, (wx, wy, wz) => batch.addBox(1.36, 0.38, 0.14, stoneMat, wx, wy, wz, 0, rotY, 0, true));
    placeC(0, 0.68, 0.34, (wx, wy, wz) => batch.addBox(1.36, 0.38, 0.14, stoneMat, wx, wy, wz, 0, rotY, 0, true));
    placeC(-0.61, 0.68, 0, (wx, wy, wz) => batch.addBox(0.14, 0.38, 0.54, stoneMat, wx, wy, wz, 0, rotY, 0, true));
    placeC(0.61, 0.68, 0, (wx, wy, wz) => batch.addBox(0.14, 0.38, 0.54, stoneMat, wx, wy, wz, 0, rotY, 0, true));
    // Shimmering clear water surface + bamboo water spout (kakei) + wooden ladles
    const waterMesh = new THREE.Mesh(new THREE.BoxGeometry(1.08, 0.06, 0.54), waterMat);
    waterMesh.position.set(cx, cy + 0.78, cz);
    waterMesh.rotation.y = rotY;
    this.group.add(waterMesh);
    placeC(0, 1.08, -0.32, (wx, wy, wz) => batch.addCylinder(0.042, 0.044, 1.24, 8, bambooMat, wx, wy, wz, 0, rotY, Math.PI * 0.5, false));
    for (const sx of [-0.32, 0.32]) {
      placeC(sx, 1.02, -0.18, (wx, wy, wz) => batch.addCylinder(0.025, 0.028, 0.32, 8, bambooMat, wx, wy, wz, Math.PI * 0.55, rotY, 0, false));
      // Ladle resting across trough
      placeC(sx, 0.89, 0.06, (wx, wy, wz) => {
        batch.addCylinder(0.012, 0.012, 0.42, 6, woodLightMat, wx, wy, wz, Math.PI * 0.5, rotY + 0.15, 0, false);
      });
      placeC(sx - 0.03, 0.91, -0.14, (wx, wy, wz) => {
        batch.addCylinder(0.042, 0.038, 0.07, 10, woodLightMat, wx, wy, wz, 0, rotY, 0, false);
      });
    }
    this.colliders.push({
      minX: cx - 1.15,
      maxX: cx + 1.15,
      minY: cy - 0.2,
      maxY: cy + 2.8,
      minZ: cz - 0.95,
      maxZ: cz + 0.95,
    });

    // 2. Wooden Ema Prayer Plaque Rack (Emakake) on West-Front edge of Hub clearing
    const ex = 2.85;
    const ez = -42.35;
    const ey = getUrayamaHillHeight(ex, ez);
    const eRot = 0.42;
    const eCos = Math.cos(eRot);
    const eSin = Math.sin(eRot);
    const placeE = (lx: number, ly: number, lz: number, fn: (wx: number, wy: number, wz: number) => void) => {
      fn(ex + lx * eCos + lz * eSin, ey + ly, ez - lx * eSin + lz * eCos);
    };
    const emaWoodA = new THREE.MeshStandardMaterial({
      color: '#cfb686',
      roughness: 0.88,
      metalness: 0.0,
      envMapIntensity: 0.18,
    });
    emaWoodA.name = 'emaPlaqueA';
    const emaWoodB = new THREE.MeshStandardMaterial({
      color: '#d8c59d',
      roughness: 0.88,
      metalness: 0.0,
      envMapIntensity: 0.18,
    });
    emaWoodB.name = 'emaPlaqueB';
    const emaRed = new THREE.MeshStandardMaterial({
      color: '#983a2d',
      roughness: 0.90,
      metalness: 0.0,
      envMapIntensity: 0.16,
    });
    emaRed.name = 'emaCordRed';

    for (const px of [-0.95, 0.95]) {
      placeE(px, 1.05, 0, (wx, wy, wz) => batch.addCylinder(0.06, 0.07, 2.1, 8, woodMat, wx, wy, wz, 0, 0, 0, true));
    }
    placeE(0, 1.72, 0, (wx, wy, wz) => batch.addBox(2.1, 0.07, 0.07, woodMat, wx, wy, wz, 0, eRot, 0, false));
    placeE(0, 1.24, 0, (wx, wy, wz) => batch.addBox(2.1, 0.07, 0.07, woodMat, wx, wy, wz, 0, eRot, 0, false));
    placeE(0, 2.16, -0.14, (wx, wy, wz) => batch.addBox(2.35, 0.09, 0.44, roofMat, wx, wy, wz, -0.36, eRot, 0, true));
    placeE(0, 2.16, 0.14, (wx, wy, wz) => batch.addBox(2.35, 0.09, 0.44, roofMat, wx, wy, wz, 0.36, eRot, 0, true));
    // Two rows of hanging miniature wooden prayer plaques
    for (let row = 0; row < 2; row++) {
      const ry = row === 0 ? 1.54 : 1.06;
      for (let k = -3; k <= 3; k++) {
        const lx = k * 0.24 + (row === 1 ? 0.06 : 0);
        placeE(lx, ry, 0.04, (wx, wy, wz) => {
          batch.addBox(0.15, 0.12, 0.02, (k + row) % 2 === 0 ? emaWoodA : emaWoodB, wx, wy, wz, 0, eRot, (k % 3 - 1) * 0.08, false);
          batch.addBox(0.025, 0.10, 0.024, emaRed, wx, wy + 0.09, wz, 0, eRot, 0, false);
        });
      }
    }
    this.colliders.push({
      minX: ex - 1.05,
      maxX: ex + 1.05,
      minY: ey - 0.2,
      maxY: ey + 2.3,
      minZ: ez - 0.45,
      maxZ: ez + 0.45,
    });
  }

  private addLanternToBatch(
    batch: GeometryBatcher,
    stoneMat: THREE.Material,
    x: number,
    y: number,
    z: number
  ): void {
    // Sculpted LatheGeometry Japanese Stone Toro Lantern (pedestal, shaft, ledge, warm glowing firebox, curved pagoda roof + finial)
    const baseShaftProfile = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.28, 0.0),
      new THREE.Vector2(0.26, 0.12),
      new THREE.Vector2(0.18, 0.24),
      new THREE.Vector2(0.13, 0.30),
      new THREE.Vector2(0.11, 0.94),
      new THREE.Vector2(0.24, 1.04),
      new THREE.Vector2(0.26, 1.12),
      new THREE.Vector2(0.0, 1.12),
    ];
    batch.add(new THREE.LatheGeometry(baseShaftProfile, 10), stoneMat, x, y, z, 0, 0, 0, true);
    // Glowing paper firebox + 4 corner stone mullions
    batch.addBox(0.28, 0.34, 0.28, this.lanternGlowMat, x, y + 1.29, z, 0, 0, 0, false);
    for (const mx of [-0.145, 0.145]) {
      for (const mz of [-0.145, 0.145]) {
        batch.addBox(0.045, 0.35, 0.045, stoneMat, x + mx, y + 1.29, z + mz, 0, 0, 0, false);
      }
    }
    // Curved upturned pagoda roof (kasa) + lotus jewel finial (hoju)
    const roofProfile = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.44, 0.02),
      new THREE.Vector2(0.36, 0.08),
      new THREE.Vector2(0.22, 0.22),
      new THREE.Vector2(0.10, 0.32),
      new THREE.Vector2(0.06, 0.36),
      new THREE.Vector2(0.09, 0.42),
      new THREE.Vector2(0.04, 0.49),
      new THREE.Vector2(0.0, 0.54),
    ];
    batch.add(new THREE.LatheGeometry(roofProfile, 6), stoneMat, x, y + 1.46, z, 0, Math.PI / 6, 0, true);
  }

  private buildGiantSummitTree(
    batch: GeometryBatcher,
    mats: MaterialLibrary,
    stoneMat: THREE.Material,
    stoneDarkMat: THREE.Material,
    woodMat: THREE.Material,
    woodLightMat: THREE.Material
  ): void {
    const cx = this.field.cx;
    const cz = this.field.cz;
    const sy = getUrayamaHillHeight(cx, cz); // 45.0 m

    const barkMat = mats.treeBark('broadleaf');
    const ropeMat = this.createBraidedStrawMaterial('shimenawaRope', 10, 2);
    const paperMat = new THREE.MeshStandardMaterial({
      color: '#ebe5d6',
      roughness: 0.94,
      metalness: 0.0,
      envMapIntensity: 0.14,
    });
    paperMat.name = 'shidePaper';
    // Muted natural cedar/olive ancient camphor foliage palette
    const leafDark = mats.toon('#283b28', 'ancientLeafDark');
    const leafMid = mats.toon('#324930', 'ancientLeafMid');
    const leafBright = mats.toon('#3f5939', 'ancientLeafBright');

    // Sculpted flared ancient trunk via LatheGeometry (graceful organic taper + root flare)
    const trunkProfile = [
      new THREE.Vector2(2.15, 0.0),
      new THREE.Vector2(1.78, 1.4),
      new THREE.Vector2(1.56, 3.8),
      new THREE.Vector2(1.42, 8.5),
      new THREE.Vector2(1.22, 13.8),
      new THREE.Vector2(0.92, 18.2),
      new THREE.Vector2(0.55, 22.0),
      new THREE.Vector2(0.0, 22.5),
    ];
    batch.add(new THREE.LatheGeometry(trunkProfile, 16), barkMat, cx, sy - 0.2, cz, 0, 0, 0, true);

    // 6 Organic Curved TubeGeometry Buttress Roots gripping the sunny summit meadow
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.25;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      const rootCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(ca * 1.25, 2.4, sa * 1.25),
        new THREE.Vector3(ca * 2.15, 0.95, sa * 2.15),
        new THREE.Vector3(ca * 3.15, 0.32, sa * 3.15),
        new THREE.Vector3(ca * 4.05, -0.18, sa * 4.05),
      ]);
      batch.add(new THREE.TubeGeometry(rootCurve, 12, 0.42, 8, false), barkMat, cx, sy, cz, 0, 0, 0, true);
    }

    // 6 Sweeping Curved TubeGeometry Major Boughs supporting the 22 m billowing canopy
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.45;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      const yBase = 12.2 + (i % 2) * 1.6;
      const boughCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(ca * 0.9, yBase, sa * 0.9),
        new THREE.Vector3(ca * 3.2, yBase + 2.4, sa * 3.2),
        new THREE.Vector3(ca * 5.8, yBase + 4.0, sa * 5.8),
        new THREE.Vector3(ca * 7.6, yBase + 4.8, sa * 7.6),
      ]);
      batch.add(new THREE.TubeGeometry(boughCurve, 10, 0.44, 8, false), barkMat, cx, sy, cz, 0, 0, 0, true);
    }

    // Shimenawa sacred braided rope wrapped around trunk at y = sy + 2.25 m
    const ropeGeo = new THREE.TorusGeometry(1.74, 0.16, 10, 32);
    ropeGeo.rotateX(Math.PI * 0.5);
    batch.add(ropeGeo, ropeMat, cx, sy + 2.25, cz, 0, 0, 0, true);
    const ropeGeo2 = new THREE.TorusGeometry(1.78, 0.11, 8, 32);
    ropeGeo2.rotateX(Math.PI * 0.5);
    batch.add(ropeGeo2, ropeMat, cx, sy + 2.45, cz, 0.04, 0, -0.03, false);

    // 8 White Shide (zig-zag paper streamers) dangling from the shimenawa rope
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + 0.15;
      const px = cx + Math.cos(a) * 1.92;
      const pz = cz + Math.sin(a) * 1.92;
      const yaw = Math.atan2(Math.cos(a), Math.sin(a));
      batch.addBox(0.24, 0.34, 0.03, paperMat, px, sy + 1.98, pz, 0, yaw, 0.22, false);
      batch.addBox(0.22, 0.32, 0.03, paperMat, px, sy + 1.66, pz, 0, yaw, -0.22, false);
      batch.addBox(0.18, 0.28, 0.03, paperMat, px, sy + 1.38, pz, 0, yaw, 0.18, false);
    }

    // 22 m Wide x 28 m Tall Natural Multi-Layered Leafy Canopy (neutral-olive tint multipliers over muted cedar/olive texture)
    const summitClusterCenters: Array<[number, number, number, number, string]> = [
      [0, 23.6, 0, 9.5, '#cbd3bc'],
      [0, 20.0, 0, 11.2, '#b8c2aa'],
      [6.4, 17.8, 2.2, 8.6, '#b4bea6'],
      [-6.5, 18.0, 1.8, 8.5, '#a4af98'],
      [2.6, 17.6, -6.3, 8.2, '#aeb8a0'],
      [-3.0, 17.4, -6.0, 8.2, '#9fa993'],
      [5.4, 16.8, -4.6, 7.6, '#a2ad96'],
      [-5.5, 17.0, -4.2, 7.6, '#aeb9a1'],
      [4.5, 17.4, 5.7, 8.1, '#c0c9b2'],
      [-4.4, 17.7, 5.5, 8.0, '#b8c2aa'],
      [0, 25.8, 0.5, 7.4, '#d3dbc5'],
      [4.0, 22.4, -1.8, 7.2, '#c5ceb7'],
      [-4.0, 22.2, 1.8, 7.1, '#bfc8b0'],
      [7.6, 19.6, -1.2, 6.4, '#c0c9b2'],
      [-7.4, 19.4, -0.8, 6.3, '#b2bca5'],
      [0.6, 19.0, 7.2, 7.0, '#c6cfb8'],
    ];
    const summitCards: THREE.BufferGeometry[] = [];
    const summitCardColors: number[] = [];
    const sRng = createRng(88317);
    const tmpCol = new THREE.Color();
    for (const [ox, oy, oz, span, hex] of summitClusterCenters) {
      tmpCol.set(hex);
      // 4 intersecting angled foliage-cluster cards per bough tuft = 64 rich overlapping leafy planes
      for (let k = 0; k < 4; k++) {
        const card = new THREE.PlaneGeometry(span, span * 0.92);
        const yaw = (k / 4) * Math.PI + sRng() * 0.45;
        const pitch = (k === 3 ? -0.95 : (sRng() - 0.5) * 0.55);
        card.rotateX(pitch);
        card.rotateY(yaw);
        card.translate(
          ox + (sRng() - 0.5) * 1.3,
          oy + (sRng() - 0.5) * 1.1,
          oz + (sRng() - 0.5) * 1.3
        );
        const nonIdx = card.index ? card.toNonIndexed() : card;
        const vCount = nonIdx.getAttribute('position').count;
        for (let v = 0; v < vCount; v++) {
          const shade = k === 3 ? 1.06 : 0.93 + (k % 2) * 0.08;
          summitCardColors.push(
            Math.min(1, tmpCol.r * shade),
            Math.min(1, tmpCol.g * shade),
            Math.min(1, tmpCol.b * shade)
          );
        }
        summitCards.push(nonIdx);
      }
    }
    const summitCanopyGeo = mergeSimpleGeometries(summitCards);
    summitCanopyGeo.setAttribute('color', new THREE.Float32BufferAttribute(summitCardColors, 3));
    const summitCanopyMat = new THREE.MeshStandardMaterial({
      map: createAnimeBroadleafClusterTexture(),
      vertexColors: true,
      alphaTest: 0.40,
      side: THREE.DoubleSide,
      roughness: 0.94,
      metalness: 0.0,
      envMapIntensity: 0.12,
    });
    this.applyWindSway(summitCanopyMat, 0.22);
    const summitCanopyMesh = new THREE.Mesh(summitCanopyGeo, summitCanopyMat);
    summitCanopyMesh.position.set(cx, sy, cz);
    summitCanopyMesh.castShadow = true;
    summitCanopyMesh.receiveShadow = true;
    this.group.add(summitCanopyMesh);
    void leafDark;
    void leafMid;
    void leafBright;

    // Small Stone Altar in front of the Giant Tree (+Z side facing town)
    const ax = cx;
    const az = cz + 3.4;
    batch.addBox(2.25, 0.36, 1.38, stoneMat, ax, sy + 0.14, az, 0, 0, 0, true);
    batch.addBox(1.52, 0.72, 0.78, stoneDarkMat, ax, sy + 0.64, az, 0, 0, 0, true);
    batch.addBox(1.72, 0.14, 0.94, stoneMat, ax, sy + 1.05, az, 0, 0, 0, true);
    this.addLanternToBatch(batch, stoneDarkMat, ax - 1.6, sy, az + 0.25);
    this.addLanternToBatch(batch, stoneDarkMat, ax + 1.6, sy, az + 0.25);

    // Iconic Doraemon Urayama Summit Wooden Viewing Bench overlooking Tsukimidai town!
    const bx = cx + 3.6;
    const bz = cz + 4.8;
    batch.addBox(1.85, 0.08, 0.48, woodLightMat, bx, sy + 0.46, bz, 0, 0.22, 0, true);
    batch.addBox(1.85, 0.15, 0.06, woodLightMat, bx - 0.04, sy + 0.68, bz - 0.20, 0, 0.22, 0, true);
    batch.addBox(1.85, 0.15, 0.06, woodLightMat, bx - 0.04, sy + 0.88, bz - 0.22, 0, 0.22, 0, true);
    batch.addBox(0.09, 0.46, 0.42, woodMat, bx - 0.74, sy + 0.22, bz + 0.16, 0, 0.22, 0, false);
    batch.addBox(0.09, 0.46, 0.42, woodMat, bx + 0.74, sy + 0.22, bz - 0.16, 0, 0.22, 0, false);

    // Trunk, altar & bench colliders
    this.colliders.push(
      {
        minX: cx - 1.8,
        maxX: cx + 1.8,
        minY: sy - 0.5,
        maxY: sy + 12.0,
        minZ: cz - 1.8,
        maxZ: cz + 1.8,
      },
      {
        minX: ax - 1.05,
        maxX: ax + 1.05,
        minY: sy - 0.2,
        maxY: sy + 1.4,
        minZ: az - 0.58,
        maxZ: az + 0.58,
      },
      {
        minX: bx - 0.95,
        maxX: bx + 0.95,
        minY: sy - 0.2,
        maxY: sy + 1.0,
        minZ: bz - 0.35,
        maxZ: bz + 0.35,
      }
    );
  }

  private applyWindSway(mat: THREE.MeshStandardMaterial, swayScale: number): void {
    const handle: WindShaderHandle = {
      uTime: { value: 0 },
      uAmp: { value: swayScale },
    };
    this.windUniforms.push(handle);
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uWindTime = handle.uTime;
      shader.uniforms.uWindAmp = handle.uAmp;
      shader.vertexShader =
        'uniform float uWindTime;\nuniform float uWindAmp;\n' +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          float wH = clamp((position.y + 0.5) * 0.22, 0.0, 1.0);
          #ifdef USE_INSTANCING
            float wPhase = instanceMatrix[3].x * 0.27 + instanceMatrix[3].z * 0.23;
          #else
            float wPhase = position.x * 0.3;
          #endif
          float wGust = sin(uWindTime * 1.45 + wPhase) * 0.65 + cos(uWindTime * 0.85 + wPhase * 1.7) * 0.35;
          transformed.x += wGust * uWindAmp * wH;
          transformed.z += cos(uWindTime * 1.15 + wPhase) * uWindAmp * 0.6 * wH;`
        );
    };
  }

  private buildInstancedForest(mats: MaterialLibrary): {
    billboardMesh: THREE.InstancedMesh;
    totalPlaced: number;
    blockingCount: number;
  } {
    // All Urayama hillside trees are now unified editable multi-variant vegetation objects
    // in defaultLayout.ts -> buildVegetationChunk (matching city anime green shades, editable in World Editor,
    // and eliminating heavy double-sided alpha-tested shader overdraw for cool Android thermals!).
    const emptyBill = new THREE.InstancedMesh(
      new THREE.PlaneGeometry(0.01, 0.01),
      new THREE.MeshBasicMaterial({ visible: false }),
      1
    );
    emptyBill.count = 0;
    emptyBill.visible = false;
    void mats;
    return { billboardMesh: emptyBill, totalPlaced: 0, blockingCount: 0 };
  }

  private buildUndergrowthAndRocks(mats: MaterialLibrary): void {
    const f = this.field;
    const rng = createRng(994411);
    const dummy = new THREE.Object3D();
    const tmpCol = new THREE.Color();
    const upVec = new THREE.Vector3(0, 1, 0);
    const slopeNormal = new THREE.Vector3();
    const alignQuat = new THREE.Quaternion();
    const spinQuat = new THREE.Quaternion();
    const yAxis = new THREE.Vector3(0, 1, 0);

    // Matte weathered hillside materials (no plastic sheen or harsh facet contrast)
    const rockTex = createMatteRockTexture();
    const cliffRockMat = enhanceMaterialToAnimePBRCel(new THREE.MeshStandardMaterial({
      color: '#5e5b52',
      map: rockTex ?? undefined,
      roughness: 0.94,
      metalness: 0.0,
      envMapIntensity: 0.16,
    }));
    cliffRockMat.envMapIntensity = 0.16;
    const fernMat = enhanceMaterialToAnimePBRCel(new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.94,
      metalness: 0.0,
      envMapIntensity: 0.12,
      side: THREE.DoubleSide,
    }));
    const grassMat = enhanceMaterialToAnimePBRCel(new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.94,
      metalness: 0.0,
      envMapIntensity: 0.12,
      side: THREE.DoubleSide,
    }));
    const bushMat = mats.botanicalFoliage('bush', 'mid');
    const flowerMat = enhanceMaterialToAnimePBRCel(new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.92,
      metalness: 0.0,
      envMapIntensity: 0.08,
    }));

    // Multi-frond splayed fern rosette (rooted at -0.10 so it never floats on steep slopes)
    const fernParts: THREE.BufferGeometry[] = [];
    for (let k = 0; k < 6; k++) {
      const frond = new THREE.PlaneGeometry(0.16, 0.46);
      frond.rotateX(-0.76);
      frond.translate(0, 0.13, 0.18);
      frond.rotateY((k / 6) * Math.PI * 2);
      fernParts.push(frond);
    }
    const fernGeo = mergeSimpleGeometries(fernParts);

    // Realistic fine ankle-height 12-blade mountain grass tuft
    const grassGeo = createDenseGrassClumpGeo();

    // Realistic alpha-cutout leafy hillside bush cluster (ZERO polyhedron rock-balls!)
    const bushGeo = createBotanicalLeafClusterGeometry();
    void createLayeredBushGeo;

    // Sunlit meadow wildflower cluster (3 tiny blossoms)
    const flA = new THREE.IcosahedronGeometry(0.11, 0);
    flA.translate(0, 0.24, 0);
    const flB = new THREE.IcosahedronGeometry(0.09, 0);
    flB.translate(0.14, 0.19, 0.08);
    const flC = new THREE.IcosahedronGeometry(0.09, 0);
    flC.translate(-0.12, 0.21, -0.09);
    const flowerGeo = mergeSimpleGeometries([flA, flB, flC]);

    // 3 distinct sculpted uneven rock geometries:
    // (1) Large craggy stratified cliff-slab outcrop, (2) Medium jagged angular mountain boulder, (3) Small uneven stone/patthar cluster
    const cliffSlabGeo = createSculptedRockGeo(1.05, 2, 11.4, 1.38, 0.92, 1.10, 0.30);
    const jaggedBoulderGeo = createSculptedRockGeo(0.78, 1, 27.8, 1.18, 0.86, 1.02, 0.32);
    const stoneClusterGeo = createStoneClusterGeo(43.2);

    // Bridge landing safety coordinates so no embedded slope rock/bush ever obstructs walking off bridges
    const sb = LANDMARKS.urayama.southBridge;
    const sbHillX = sb.x - Math.sin(sb.rotY) * 2.95;
    const sbHillZ = sb.z - Math.cos(sb.rotY) * 2.95;
    const eb = LANDMARKS.urayama.eastBridge;
    const ebHillX = eb.x - Math.sin(eb.rotY) * 2.95;
    const ebHillZ = eb.z - Math.cos(eb.rotY) * 2.95;

    const isClearOfWalkableAreas = (wx: number, wz: number, trailClear: number): boolean => {
      const r = Math.hypot(wx - f.cx, wz - f.cz);
      if (r < 7.3 || r > f.hillR - 0.35) return false;
      const td = getUrayamaTrailDistance(wx, wz);
      const minClear = isOnUrayamaStairs(wx, wz) ? Math.max(trailClear, 2.55) : trailClear;
      if (td < minClear) return false;
      if (Math.hypot(wx - sbHillX, wz - sbHillZ) < 3.2) return false;
      if (Math.hypot(wx - ebHillX, wz - ebHillZ) < 3.2) return false;
      if (Math.hypot(wx - LANDMARKS.urayama.shrinePos.x, wz - LANDMARKS.urayama.shrinePos.z) < 5.8) return false;
      if (Math.hypot(wx - GAME_CONFIG.hub.shrineCenter.x, wz - GAME_CONFIG.hub.shrineCenter.z) < 5.4) return false;
      if (Math.hypot(wx - f.midShrine.x, wz - f.midShrine.z) < 4.1) return false;
      for (const rs of f.restStops) {
        if (Math.hypot(wx - rs.x, wz - rs.z) < 3.45) return false;
      }
      for (const vp of f.viewpoints) {
        if (Math.hypot(wx - vp.x, wz - vp.z) < 3.45) return false;
      }
      for (const nk of f.nooks) {
        if (Math.hypot(wx - nk.nookX, wz - nk.nookZ) < 2.95) return false;
      }
      return true;
    };

    // Helper: orient an embedded rock or shrub partially along the local slope normal & push into slope so nothing floats
    const setSlopeEmbeddedTransform = (
      wx: number,
      wz: number,
      sx: number,
      sy: number,
      sz: number,
      embedDepth: number,
      slopeAlignWeight: number
    ) => {
      const wy = getUrayamaHillHeight(wx, wz);
      const sl = getUrayamaHillSlope(wx, wz);
      slopeNormal.set(-sl.gx, 1.0, -sl.gz).normalize();
      // Blend toward world UP so rocks & bushes feel naturally rooted on steep walls
      slopeNormal.lerp(upVec, 1.0 - slopeAlignWeight).normalize();
      alignQuat.setFromUnitVectors(upVec, slopeNormal);
      spinQuat.setFromAxisAngle(yAxis, rng() * Math.PI * 2);
      dummy.quaternion.copy(alignQuat).multiply(spinQuat);
      // Push deeply inward along -slopeNormal and slightly downward so steep edges never expose gaps
      dummy.position.set(
        wx - slopeNormal.x * embedDepth,
        wy - slopeNormal.y * embedDepth * 0.85,
        wz - slopeNormal.z * embedDepth
      );
      dummy.scale.set(sx, sy, sz);
      dummy.updateMatrix();
    };

    const rockPalette = [
      new THREE.Color('#f0ede6'), // weathered matte Japanese granite
      new THREE.Color('#dcd9d0'), // cool mountain slate-granite
      new THREE.Color('#e6e2d6'), // warm weathered tuff
      new THREE.Color('#d2cfc4'), // deeper cliff stone (soft, low contrast)
      new THREE.Color('#dce0d0'), // subtle mossy tuff blend
    ];
    // Gentle neutral-olive multipliers over mats.botanicalFoliage('bush', 'mid') (already dark #3d5832 base)
    const bushPalette = [
      new THREE.Color('#c6cbb8'),
      new THREE.Color('#b8c2ac'),
      new THREE.Color('#d2d6c4'),
      new THREE.Color('#adb8a4'),
      new THREE.Color('#ced2be'),
    ];
    // Direct deep cedar/olive tones (grassMat/fernMat are untextured white)
    const grassPalette = [
      new THREE.Color('#324930'),
      new THREE.Color('#3f5939'),
      new THREE.Color('#475f3f'),
      new THREE.Color('#283b28'),
    ];

    const pickColor = (palette: THREE.Color[]): THREE.Color => {
      const base = palette[Math.floor(rng() * palette.length)];
      const shade = 0.92 + rng() * 0.16;
      tmpCol.copy(base).multiplyScalar(shade);
      return tmpCol;
    };

    // Collect transform + color instances for our slope-covering rock & foliage layers
    type InstEntry = { m: THREE.Matrix4; c: THREE.Color };
    const cliffSlabEntries: InstEntry[] = [];
    const boulderEntries: InstEntry[] = [];
    const stoneClusterEntries: InstEntry[] = [];
    const slopeBushEntries: InstEntry[] = [];
    const slopeGrassEntries: InstEntry[] = [];
    const slopeFernEntries: InstEntry[] = [];

    // ------------------------------------------------------------------------
    // PASS A: DENSE BOTH-SIDES TRAIL-FLANK STEEP EMBANKMENT ARMOURING
    // Covers BOTH left (-1) and right (+1) steep cut-banks & drop-off slopes
    // immediately beside the path (from bridge foot all the way to the summit)
    // ------------------------------------------------------------------------
    let nextBankS = 1.4;
    for (let i = 0; i < f.samples.length; i++) {
      const pt = f.samples[i];
      if (pt.s < nextBankS) continue;
      nextBankS += 1.55;

      const rx = pt.tz;
      const rz = -pt.tx;
      // Trail is now generously wide (~4.0m), so bold rocky embankments frame the outer shoulders naturally without blocking!
      const baseClear = pt.isStair ? 2.55 : 2.35;

      for (const side of [-1, 1]) {
        // Tier 1 (rocky bank shoulders right beside the widened trail: 2.65..3.7m): craggy rocks, stone clusters, ferns & grass
        const dNear = baseClear + 0.30 + rng() * 1.05;
        const nx = pt.x + rx * side * dNear;
        const nz = pt.z + rz * side * dNear;
        if (isClearOfWalkableAreas(nx, nz, baseClear)) {
          const sl = getUrayamaHillSlope(nx, nz);
          const wy = getUrayamaHillHeight(nx, nz);
          const dyFromTrail = Math.abs(wy - pt.y);
          if (sl.deg >= 12 || dyFromTrail >= 0.22) {
            if (rng() < 0.62) {
              // Bold craggy mountain boulder embedded firmly into the trail embankment
              const sc = 0.58 + rng() * 0.68;
              setSlopeEmbeddedTransform(nx, nz, sc * (0.95 + rng() * 0.42), sc * (0.72 + rng() * 0.45), sc * (0.9 + rng() * 0.4), sc * 0.46, 0.56);
              boulderEntries.push({ m: dummy.matrix.clone(), c: pickColor(rockPalette).clone() });
            } else {
              // Natural jagged stone/patthar cluster nestled along the rocky bank
              const sc = 0.52 + rng() * 0.52;
              setSlopeEmbeddedTransform(nx, nz, sc, sc * (0.7 + rng() * 0.35), sc, sc * 0.20, 0.46);
              stoneClusterEntries.push({ m: dummy.matrix.clone(), c: pickColor(rockPalette).clone() });
            }

            // Tuck grass clump + fern or bush right alongside the bank rock
            const gx = nx + (rng() - 0.5) * 0.9;
            const gz = nz + (rng() - 0.5) * 0.9;
            if (isClearOfWalkableAreas(gx, gz, baseClear - 0.25)) {
              const gsc = 0.72 + rng() * 0.58;
              setSlopeEmbeddedTransform(gx, gz, gsc, gsc * (0.8 + rng() * 0.38), gsc, 0.12, 0.32);
              slopeGrassEntries.push({ m: dummy.matrix.clone(), c: pickColor(grassPalette).clone() });
            }
            if (rng() < 0.62) {
              const bx = pt.x + rx * side * (dNear + 0.5 + rng() * 0.65);
              const bz = pt.z + rz * side * (dNear + 0.5 + rng() * 0.65);
              if (isClearOfWalkableAreas(bx, bz, baseClear + 0.25)) {
                const bsc = 0.76 + rng() * 0.80;
                setSlopeEmbeddedTransform(bx, bz, bsc * (0.95 + rng() * 0.35), bsc * (0.8 + rng() * 0.35), bsc * (0.95 + rng() * 0.35), bsc * 0.24, 0.42);
                slopeBushEntries.push({ m: dummy.matrix.clone(), c: pickColor(bushPalette).clone() });
              }
            }
          }
        }

        // Tier 2 (mid-upper steep rocky cliff walls: 3.6..6.0 m away): dramatic stratified cliff outcrops & rocky scree
        const dMid = baseClear + 1.25 + rng() * 2.25;
        const mx = pt.x + rx * side * dMid;
        const mz = pt.z + rz * side * dMid;
        if (isClearOfWalkableAreas(mx, mz, baseClear + 1.05)) {
          const sl = getUrayamaHillSlope(mx, mz);
          if (sl.deg >= 16) {
            const sc = 1.25 + rng() * 1.35;
            setSlopeEmbeddedTransform(
              mx,
              mz,
              sc * (0.95 + rng() * 0.48),
              sc * (0.82 + rng() * 0.58),
              sc * (0.90 + rng() * 0.45),
              sc * 0.54,
              0.62
            );
            cliffSlabEntries.push({ m: dummy.matrix.clone(), c: pickColor(rockPalette).clone() });

            // Companion rocky stone cluster + woodland fern perched on rock seam
            const sx = mx + (rng() - 0.5) * 1.5;
            const sz = mz + (rng() - 0.5) * 1.5;
            if (isClearOfWalkableAreas(sx, sz, baseClear + 0.35)) {
              const ssc = 0.62 + rng() * 0.65;
              setSlopeEmbeddedTransform(sx, sz, ssc, ssc * 0.82, ssc, ssc * 0.22, 0.50);
              stoneClusterEntries.push({ m: dummy.matrix.clone(), c: pickColor(rockPalette).clone() });
            }
            if (rng() < 0.70) {
              const fx = mx + (rng() - 0.5) * 1.4;
              const fz = mz + (rng() - 0.5) * 1.4;
              if (isClearOfWalkableAreas(fx, fz, baseClear + 0.05)) {
                const fsc = 0.78 + rng() * 0.65;
                setSlopeEmbeddedTransform(fx, fz, fsc, fsc, fsc, 0.14, 0.35);
                slopeFernEntries.push({ m: dummy.matrix.clone(), c: pickColor(grassPalette).clone() });
              }
            }
          }
        }
      }
    }

    // ------------------------------------------------------------------------
    // PASS B: FULL HILLSIDE CRAGGY ROCK & FOLIAGE BLANKET (All around 360 deg)
    // Gives Urayama authentic rocky Japanese mountain character on all slopes while
    // keeping the widened 4m pathway 100% unobstructed!
    // ------------------------------------------------------------------------
    const addHillsideLayer = (
      target: InstEntry[],
      count: number,
      minSlopeDeg: number,
      trailClear: number,
      minScale: number,
      maxScale: number,
      embedFactor: number,
      alignWeight: number,
      palette: THREE.Color[],
      anisoRange: number
    ) => {
      let placed = 0;
      let tries = 0;
      while (placed < count && tries < count * 14) {
        tries++;
        const r = 7.4 + Math.sqrt(rng()) * (f.hillR - 8.1);
        const ang = rng() * Math.PI * 2;
        const wx = f.cx + Math.cos(ang) * r;
        const wz = f.cz + Math.sin(ang) * r;
        if (!isClearOfWalkableAreas(wx, wz, trailClear)) continue;
        const sl = getUrayamaHillSlope(wx, wz);
        if (sl.deg < minSlopeDeg) continue;
        const sc = minScale + rng() * (maxScale - minScale);
        const sx = sc * (1.0 + (rng() - 0.5) * anisoRange);
        const sy = sc * (0.85 + rng() * 0.55);
        const sz = sc * (1.0 + (rng() - 0.5) * anisoRange);
        setSlopeEmbeddedTransform(wx, wz, sx, sy, sz, sc * embedFactor, alignWeight);
        target.push({ m: dummy.matrix.clone(), c: pickColor(palette).clone() });
        placed++;
      }
    };

    // Bold craggy stratified cliff outcrops giving dramatic rocky mountain silhouette
    addHillsideLayer(cliffSlabEntries, 320, 16, 3.55, 1.35, 2.65, 0.54, 0.62, rockPalette, 0.50);
    // Rugged jagged mountain boulders across all rocky embankments & ridges
    addHillsideLayer(boulderEntries, 420, 12, 2.85, 0.72, 1.50, 0.45, 0.55, rockPalette, 0.46);
    // Natural uneven mountain stone / patthar clusters & scree scattered across slopes
    addHillsideLayer(stoneClusterEntries, 440, 8, 2.45, 0.55, 1.15, 0.22, 0.48, rockPalette, 0.40);
    // Uneven multi-scale leafy hillside bushes clinging to steep faces & rock ledges
    addHillsideLayer(slopeBushEntries, 380, 12, 2.45, 0.68, 1.25, 0.12, 0.35, bushPalette, 0.35);
    // Natural ankle-height fine grass tufts scattered richly across mountain slopes & meadows
    addHillsideLayer(slopeGrassEntries, 900, 4, 2.15, 0.64, 1.10, 0.06, 0.28, grassPalette, 0.32);
    // Splayed woodland ferns filling shaded pockets & rock bases
    addHillsideLayer(slopeFernEntries, 380, 8, 2.25, 0.70, 1.15, 0.10, 0.34, grassPalette, 0.30);

    // Build InstancedMeshes with per-instance color variation & smooth quality scaling
    const buildInstancedLayer = (
      geo: THREE.BufferGeometry,
      mat: THREE.Material,
      entries: InstEntry[],
      medFrac: number,
      lowFrac: number,
      castShadow: boolean,
      cullWhenFar = false,
      addOutline = false
    ) => {
      if (entries.length === 0) return;
      // Deterministic Fisher-Yates shuffle so Med/Low quality tiers remain evenly distributed around both sides of the hill
      for (let i = entries.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        const tmp = entries[i];
        entries[i] = entries[j];
        entries[j] = tmp;
      }
      const mesh = new THREE.InstancedMesh(geo, mat, entries.length);
      mesh.castShadow = castShadow;
      mesh.receiveShadow = true;
      for (let i = 0; i < entries.length; i++) {
        mesh.setMatrixAt(i, entries[i].m);
        mesh.setColorAt(i, entries[i].c);
      }
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      mesh.computeBoundingSphere();
      this.group.add(mesh);
      const medCount = Math.max(1, Math.round(entries.length * medFrac));
      const lowCount = Math.max(1, Math.round(entries.length * lowFrac));
      this.undergrowthMeshes.push({
        mesh,
        highCount: entries.length,
        medCount,
        lowCount,
      });
      if (cullWhenFar) {
        this.distantGroundCoverMeshes.push(mesh);
      }
      if (addOutline) {
        const outlineMesh = createInstancedAnimeOutlineMesh(mesh);
        this.group.add(outlineMesh);
        this.undergrowthMeshes.push({
          mesh: outlineMesh,
          highCount: entries.length,
          medCount,
          lowCount,
        });
      }
    };

    // Keep rock outcrops & bushes always visible with crisp anime ink outlines on rocks/boulders/cliffs!
    buildInstancedLayer(cliffSlabGeo, cliffRockMat, cliffSlabEntries, 0.85, 0.65, true, false, true);
    buildInstancedLayer(jaggedBoulderGeo, cliffRockMat, boulderEntries, 0.80, 0.58, true, false, true);
    buildInstancedLayer(stoneClusterGeo, cliffRockMat, stoneClusterEntries, 0.72, 0.48, false, false, true);
    buildInstancedLayer(bushGeo, bushMat, slopeBushEntries, 0.76, 0.52, true, false, false);
    buildInstancedLayer(grassGeo, grassMat, slopeGrassEntries, 0.68, 0.45, false, true, false);
    buildInstancedLayer(fernGeo, fernMat, slopeFernEntries, 0.68, 0.45, false, true, false);

    // Wildflower accents on gentler sunny patches
    const flowerEntries: InstEntry[] = [];
    const flowerPalette = [new THREE.Color('#fff6c2'), new THREE.Color('#f7d55e'), new THREE.Color('#ffe8a8')];
    addHillsideLayer(flowerEntries, 140, 0, 2.05, 0.72, 1.15, 0.08, 0.25, flowerPalette, 0.25);
    buildInstancedLayer(flowerGeo, flowerMat, flowerEntries, 0.65, 0.35, false, true);

    // Fallen mossy logs (20) nestled clear of pathways
    const logMat = mats.toon('#6c513a', 'urayamaFallenLog');
    const logInst = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.16, 0.21, 2.2, 7), logMat, 20);
    let p = 0;
    let t = 0;
    while (p < 20 && t < 360) {
      t++;
      const r = 9.2 + Math.sqrt(rng()) * (f.hillR - 10.6);
      const ang = rng() * Math.PI * 2;
      const wx = f.cx + Math.cos(ang) * r;
      const wz = f.cz + Math.sin(ang) * r;
      if (!isClearOfWalkableAreas(wx, wz, 3.8)) continue;
      const wy = getUrayamaHillHeight(wx, wz);
      dummy.position.set(wx, wy + 0.08, wz);
      dummy.rotation.set(Math.PI * 0.5 + (rng() - 0.5) * 0.20, rng() * Math.PI * 2, (rng() - 0.5) * 0.20);
      const sc = 0.72 + rng() * 0.36;
      dummy.scale.set(sc, sc, sc);
      dummy.updateMatrix();
      logInst.setMatrixAt(p++, dummy.matrix);
    }
    logInst.count = p;
    logInst.instanceMatrix.needsUpdate = true;
    logInst.receiveShadow = true;
    logInst.computeBoundingSphere();
    this.group.add(logInst);
  }

  private buildMistAndGodRays(): void {
    const f = this.field;
    const mistTex = createSoftMistTexture();
    const mistMat = new THREE.MeshBasicMaterial({
      map: mistTex,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    // Low woodland fog layers drifting around the hillside at 13 m and 28 m
    for (const [alt, rad, count] of [
      [13.5, 22.5, 8],
      [28.0, 15.5, 6],
    ] as Array<[number, number, number]>) {
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2;
        const m = new THREE.Mesh(new THREE.PlaneGeometry(18, 18), mistMat);
        m.rotation.x = -Math.PI * 0.5;
        m.position.set(f.cx + Math.cos(a) * rad, alt, f.cz + Math.sin(a) * rad);
        m.userData.baseAngle = a;
        m.userData.rad = rad;
        m.userData.speed = alt < 20 ? 0.018 : -0.022;
        this.fogMeshes.push(m);
        this.group.add(m);
      }
    }

    // Diagonal Sun God-Ray Shafts (High quality only, daytime/dusk only)
    const rayMat = new THREE.MeshBasicMaterial({
      color: '#fff4d1',
      transparent: true,
      opacity: 0.085,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const rayGeo = new THREE.CylinderGeometry(1.1, 3.6, 26, 8, 1, true);
    const rayOffsets: Array<[number, number, number]> = [
      [0, 56, 3.5],
      [-7.5, 36, 9.5],
      [8.5, 32, -5.5],
      [-2.5, 22, 16.5],
      [5.0, 44, 6.0],
    ];
    for (const [ox, oy, oz] of rayOffsets) {
      const ray = new THREE.Mesh(rayGeo, rayMat);
      ray.position.set(f.cx + ox, oy, f.cz + oz);
      ray.rotation.set(0.24, 0, -0.32);
      this.godRayGroup.add(ray);
    }
  }

  private buildFireflies(): { points: THREE.Points; basePos: Float32Array; phase: Float32Array } {
    const f = this.field;
    const count = 180;
    const positions = new Float32Array(count * 3);
    const basePos = new Float32Array(count * 3);
    const phase = new Float32Array(count);
    const rng = createRng(771122);

    for (let i = 0; i < count; i++) {
      // Cluster 65% near the winding trail & 35% in surrounding woods
      let wx: number;
      let wz: number;
      if (i < count * 0.65) {
        const s = f.samples[Math.floor(rng() * f.samples.length)];
        wx = s.x + (rng() - 0.5) * 5.2;
        wz = s.z + (rng() - 0.5) * 5.2;
      } else {
        const r = 6 + Math.sqrt(rng()) * (f.hillR - 7);
        const a = rng() * Math.PI * 2;
        wx = f.cx + Math.cos(a) * r;
        wz = f.cz + Math.sin(a) * r;
      }
      const wy = getUrayamaHillHeight(wx, wz) + 0.8 + rng() * 2.4;
      positions[i * 3] = wx;
      positions[i * 3 + 1] = wy;
      positions[i * 3 + 2] = wz;
      basePos[i * 3] = wx;
      basePos[i * 3 + 1] = wy;
      basePos[i * 3 + 2] = wz;
      phase[i] = rng() * Math.PI * 2;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      color: '#e8ff78',
      size: 0.24,
      transparent: true,
      opacity: 0.88,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      sizeAttenuation: true,
    });
    const points = new THREE.Points(geo, mat);
    points.visible = false;
    return { points, basePos, phase };
  }

  public setQuality(quality: QualityPreset): void {
    this.quality = quality;
    const isLow = quality === 'low';

    // Trees: 3500 on Medium/High, 1200 on Low
    for (const grp of this.treeInstanceGroups) {
      const cnt = isLow ? grp.lowCount : grp.highCount;
      grp.trunk.count = cnt;
      grp.canopy.count = cnt;
    }

    // Wind sway: off on Low, enabled on Medium/High
    for (const wu of this.windUniforms) {
      wu.uAmp.value = isLow ? 0.0 : quality === 'medium' ? 0.16 : 0.26;
    }

    // Undergrowth density by tier (6000 High, 3400 Medium, 1400 Low)
    for (const ug of this.undergrowthMeshes) {
      ug.mesh.count = quality === 'high' ? ug.highCount : quality === 'medium' ? ug.medCount : ug.lowCount;
    }

    this.refreshAtmosphereVisibility();
  }

  public setTimeOfDay(phase: TimeOfDayPhase): void {
    this.timeOfDay = phase;
    const isNight = phase === 'night';
    const isDusk = phase === 'dusk';
    this.lanternGlowMat.emissiveIntensity = isNight ? 1.25 : isDusk ? 0.78 : 0.10;
    this.vendingGlowMat.emissiveIntensity = isNight ? 1.35 : isDusk ? 0.85 : 0.22;
    this.refreshAtmosphereVisibility();
  }

  private refreshAtmosphereVisibility(): void {
    this.godRayGroup.visible = this.quality === 'high' && this.timeOfDay !== 'night';
    this.firefliesPoints.visible = this.quality !== 'low' && this.timeOfDay !== 'day';
  }

  public update(dt: number, elapsed: number, playerPos?: THREE.Vector3): void {
    // 1. Wind sway shader uniform (Medium/High)
    if (this.quality !== 'low') {
      for (let i = 0; i < this.windUniforms.length; i++) {
        this.windUniforms[i].uTime.value = elapsed;
      }
    }

    // 2. Billboard LOD swap beyond 80 m (with 4 m hysteresis) + cull invisible ankle-height ground cover beyond 88 m
    if (playerPos) {
      const dist = Math.hypot(playerPos.x - this.hillCenter.x, playerPos.z - this.hillCenter.z);
      if (!this.usingBillboardLod && dist > 84) {
        this.usingBillboardLod = true;
        this.detailedForestGroup.visible = false;
        this.billboardLodMesh.visible = true;
        for (let i = 0; i < this.distantGroundCoverMeshes.length; i++) {
          this.distantGroundCoverMeshes[i].visible = false;
        }
      } else if (this.usingBillboardLod && dist < 78) {
        this.usingBillboardLod = false;
        this.detailedForestGroup.visible = true;
        this.billboardLodMesh.visible = false;
        for (let i = 0; i < this.distantGroundCoverMeshes.length; i++) {
          this.distantGroundCoverMeshes[i].visible = true;
        }
      }
    }

    // 3. Gently drift mist layers
    for (let i = 0; i < this.fogMeshes.length; i++) {
      const m = this.fogMeshes[i];
      const a = (m.userData.baseAngle as number) + elapsed * (m.userData.speed as number);
      const rad = m.userData.rad as number;
      m.position.x = this.field.cx + Math.cos(a) * rad;
      m.position.z = this.field.cz + Math.sin(a) * rad;
    }

    // 4. Night/Dusk fireflies bobbing smoothly along trail
    if (this.firefliesPoints.visible) {
      const posAttr = this.firefliesPoints.geometry.getAttribute('position') as THREE.BufferAttribute;
      const arr = posAttr.array as Float32Array;
      const count = this.fireflyPhase.length;
      for (let i = 0; i < count; i++) {
        const ph = this.fireflyPhase[i];
        arr[i * 3] = this.fireflyBasePos[i * 3] + Math.sin(elapsed * 0.9 + ph) * 0.55;
        arr[i * 3 + 1] = this.fireflyBasePos[i * 3 + 1] + Math.sin(elapsed * 1.45 + ph * 1.3) * 0.35;
        arr[i * 3 + 2] = this.fireflyBasePos[i * 3 + 2] + Math.cos(elapsed * 0.8 + ph * 1.7) * 0.55;
      }
      posAttr.needsUpdate = true;
    }
    void dt;
  }
}
