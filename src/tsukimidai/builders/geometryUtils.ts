import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { MaterialLibrary } from '../materials';

/**
 * Normalizes a geometry to non-indexed with position, normal, and uv attributes
 * so mergeGeometries always succeeds without attribute mismatch.
 */
function normalizeGeo(raw: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = raw.index ? raw.toNonIndexed() : raw.clone();
  if (!g.getAttribute('normal')) {
    g.computeVertexNormals();
  }
  const pos = g.getAttribute('position');
  if (!g.getAttribute('uv')) {
    const uvs = new Float32Array(pos.count * 2);
    g.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  }
  // Keep only position, normal, uv
  for (const name of Object.keys(g.attributes)) {
    if (name !== 'position' && name !== 'normal' && name !== 'uv') {
      g.deleteAttribute(name);
    }
  }
  return g;
}

/**
 * Creates a bold inverted-hull anime ink outline geometry from a source geometry by expanding
 * around its local bounding-box center so every solid house, curb, wall, car, and prop gets crisp ink edges.
 */
function makeOutlineGeo(raw: THREE.BufferGeometry, scale = 1.024, minExpand = 0.028): THREE.BufferGeometry {
  const g = normalizeGeo(raw);
  g.computeBoundingBox();
  const bb = g.boundingBox!;
  const cx = (bb.min.x + bb.max.x) * 0.5;
  const cy = (bb.min.y + bb.max.y) * 0.5;
  const cz = (bb.min.z + bb.max.z) * 0.5;
  const sx = Math.max(0.01, bb.max.x - bb.min.x);
  const sy = Math.max(0.01, bb.max.y - bb.min.y);
  const sz = Math.max(0.01, bb.max.z - bb.min.z);

  const fx = Math.max(scale, (sx + minExpand * 2) / sx);
  const fy = Math.max(scale, (sy + minExpand * 2) / sy);
  const fz = Math.max(scale, (sz + minExpand * 2) / sz);
  // Clamp huge inflation on slim trims while keeping bold anime ink read
  const cfx = Math.min(fx, 1.14);
  const cfy = Math.min(fy, 1.14);
  const cfz = Math.min(fz, 1.14);

  const pos = g.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const x = cx + (pos.getX(i) - cx) * cfx;
    const y = cy + (pos.getY(i) - cy) * cfy;
    const z = cz + (pos.getZ(i) - cz) * cfz;
    pos.setXYZ(i, x, y, z);
  }
  pos.needsUpdate = true;
  return g;
}

function shouldAutoOutlineBatchPart(geometry: THREE.BufferGeometry, material: THREE.Material): boolean {
  if (material.transparent || material.opacity < 0.96 || material.alphaTest > 0.05) return false;
  if (material.side === THREE.BackSide || material.side === THREE.DoubleSide) return false;
  if (material instanceof THREE.MeshBasicMaterial || material instanceof THREE.ShaderMaterial) return false;
  if (material instanceof THREE.MeshStandardMaterial) {
    const lum = material.emissive.r * 0.299 + material.emissive.g * 0.587 + material.emissive.b * 0.114;
    if (lum * material.emissiveIntensity > 0.12) return false;
  }
  if (!geometry.boundingBox) geometry.computeBoundingBox();
  const bb = geometry.boundingBox;
  if (!bb) return false;
  const sx = bb.max.x - bb.min.x;
  const sy = bb.max.y - bb.min.y;
  const sz = bb.max.z - bb.min.z;
  const minDim = Math.min(sx, sy, sz);
  const maxDim = Math.max(sx, sy, sz);
  // Skip tiny sub-11.5cm mullions/slats/rivets (slashes BackSide GPU overdraw & keeps outlines super clean!)
  // Explicit `outline = true` still outlines any hero detail!
  if (minDim < 0.115) return false;
  if (maxDim > 36.0) return false;
  if (sy < 0.26 && sx > 3.2 && sz > 3.2) return false;
  return true;
}

/**
 * Collects procedural sub-parts grouped by material and merges them into minimal
 * draw calls plus one merged anime dark BackSide outline mesh.
 */
export class GeometryBatcher {
  private readonly buckets: Map<THREE.Material, THREE.BufferGeometry[]> = new Map();
  private readonly outlineGeos: THREE.BufferGeometry[] = [];
  private readonly tmpMat4 = new THREE.Matrix4();
  private readonly tmpPos = new THREE.Vector3();
  private readonly tmpQuat = new THREE.Quaternion();
  private readonly tmpEuler = new THREE.Euler();
  private readonly tmpScale = new THREE.Vector3(1, 1, 1);

  public add(
    geometry: THREE.BufferGeometry,
    material: THREE.Material,
    x = 0,
    y = 0,
    z = 0,
    rx = 0,
    ry = 0,
    rz = 0,
    outline = false
  ): void {
    this.tmpPos.set(x, y, z);
    this.tmpEuler.set(rx, ry, rz);
    this.tmpQuat.setFromEuler(this.tmpEuler);
    this.tmpScale.set(1, 1, 1);
    this.tmpMat4.compose(this.tmpPos, this.tmpQuat, this.tmpScale);

    const g = normalizeGeo(geometry);
    g.applyMatrix4(this.tmpMat4);

    let list = this.buckets.get(material);
    if (!list) {
      list = [];
      this.buckets.set(material, list);
    }
    list.push(g);

    if (outline || shouldAutoOutlineBatchPart(geometry, material)) {
      const og = makeOutlineGeo(geometry);
      og.applyMatrix4(this.tmpMat4);
      this.outlineGeos.push(og);
    }
    geometry.dispose();
  }

  public addBox(
    w: number,
    h: number,
    d: number,
    material: THREE.Material,
    x = 0,
    y = 0,
    z = 0,
    rx = 0,
    ry = 0,
    rz = 0,
    outline = false
  ): void {
    this.add(new THREE.BoxGeometry(w, h, d), material, x, y, z, rx, ry, rz, outline);
  }

  public addCylinder(
    rTop: number,
    rBot: number,
    h: number,
    radialSegments: number,
    material: THREE.Material,
    x = 0,
    y = 0,
    z = 0,
    rx = 0,
    ry = 0,
    rz = 0,
    outline = false
  ): void {
    this.add(
      new THREE.CylinderGeometry(rTop, rBot, h, radialSegments),
      material,
      x,
      y,
      z,
      rx,
      ry,
      rz,
      outline
    );
  }

  public addGeometry(
    geometry: THREE.BufferGeometry,
    material: THREE.Material,
    x = 0,
    y = 0,
    z = 0,
    rx = 0,
    ry = 0,
    rz = 0,
    outline = false
  ): void {
    this.add(geometry, material, x, y, z, rx, ry, rz, outline);
  }

  /**
   * Add a rectangular timber/metal beam spanning EXACTLY from point A to point B
   * with zero Euler XYZ twist on sloped/curved trails and staircases.
   */
  public addBeam(
    width: number,
    height: number,
    material: THREE.Material,
    ax: number,
    ay: number,
    az: number,
    bx: number,
    by: number,
    bz: number,
    extraLen = 0.06,
    outline = true
  ): void {
    const dx = bx - ax;
    const dy = by - ay;
    const dz = bz - az;
    const len = Math.hypot(dx, dy, dz);
    if (len < 0.001) return;

    const dir = new THREE.Vector3(dx / len, dy / len, dz / len);
    const up = Math.abs(dir.y) > 0.96 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
    const right = new THREE.Vector3().crossVectors(up, dir).normalize();
    const orthoUp = new THREE.Vector3().crossVectors(dir, right).normalize();
    const rotMat = new THREE.Matrix4().makeBasis(right, orthoUp, dir);

    this.tmpPos.set((ax + bx) * 0.5, (ay + by) * 0.5, (az + bz) * 0.5);
    this.tmpQuat.setFromRotationMatrix(rotMat);
    this.tmpScale.set(1, 1, 1);
    this.tmpMat4.compose(this.tmpPos, this.tmpQuat, this.tmpScale);

    const geometry = new THREE.BoxGeometry(width, height, len + extraLen);
    const g = normalizeGeo(geometry);
    g.applyMatrix4(this.tmpMat4);

    let list = this.buckets.get(material);
    if (!list) {
      list = [];
      this.buckets.set(material, list);
    }
    list.push(g);

    if (outline || shouldAutoOutlineBatchPart(geometry, material)) {
      const og = makeOutlineGeo(geometry);
      og.applyMatrix4(this.tmpMat4);
      this.outlineGeos.push(og);
    }
    geometry.dispose();
  }

  public addSphere(
    radius: number,
    widthSegs: number,
    heightSegs: number,
    material: THREE.Material,
    x = 0,
    y = 0,
    z = 0,
    rx = 0,
    ry = 0,
    rz = 0,
    outline = false
  ): void {
    this.add(
      new THREE.SphereGeometry(radius, widthSegs, heightSegs),
      material,
      x,
      y,
      z,
      rx,
      ry,
      rz,
      outline
    );
  }

  public build(
    mats: MaterialLibrary,
    castShadow = true,
    receiveShadow = true
  ): THREE.Group {
    const group = new THREE.Group();

    const hasMergedOutlines = this.outlineGeos.length > 0;
    for (const [mat, geos] of this.buckets.entries()) {
      if (geos.length === 0) continue;
      const merged = mergeGeometries(geos, false);
      for (const g of geos) g.dispose();
      if (!merged) continue;
      const mesh = new THREE.Mesh(merged, mat);
      mesh.castShadow = castShadow;
      mesh.receiveShadow = receiveShadow;
      if (hasMergedOutlines) {
        mesh.userData.__skipAnimeOutline = true;
      }
      group.add(mesh);
    }

    if (hasMergedOutlines) {
      const mergedOutline = mergeGeometries(this.outlineGeos, false);
      for (const g of this.outlineGeos) g.dispose();
      if (mergedOutline) {
        const outlineMesh = new THREE.Mesh(mergedOutline, mats.outlineMaterial);
        outlineMesh.castShadow = false;
        outlineMesh.receiveShadow = false;
        outlineMesh.userData.__animeOutline = true;
        group.add(outlineMesh);
      }
    }

    this.buckets.clear();
    this.outlineGeos.length = 0;
    return group;
  }
}

/**
 * Helper to create a triangular prism roof volume along the X axis (gable ends at ±X, slopes facing ±Z).
 */
export function createGableRoofGeometry(width: number, height: number, depth: number): THREE.BufferGeometry {
  const hw = width * 0.5;
  const hd = depth * 0.5;

  const shape = new THREE.Shape();
  shape.moveTo(-hd, 0);
  shape.lineTo(hd, 0);
  shape.lineTo(0, height);
  shape.closePath();

  const extrude = new THREE.ExtrudeGeometry(shape, {
    depth: width,
    bevelEnabled: false,
  });
  // Extrude runs along +Z; rotate so ridge runs along X and slopes face ±Z
  extrude.rotateY(Math.PI / 2);
  extrude.translate(-hw, 0, 0);
  extrude.computeVertexNormals();
  return extrude;
}

/**
 * Helper to create a 4-sided Japanese hip roof (yosemune) with a flat ridge line along X.
 */
export function createHipRoofGeometry(
  width: number,
  height: number,
  depth: number,
  ridgeRatio = 0.52
): THREE.BufferGeometry {
  const hw = width * 0.5;
  const hd = depth * 0.5;
  const hr = Math.max(0.15, (width * ridgeRatio) * 0.5);

  const positions: number[] = [];
  const uvs: number[] = [];

  const pushTri = (
    ax: number, ay: number, az: number,
    bx: number, by: number, bz: number,
    cx: number, cy: number, cz: number,
    uScale = 0.25
  ) => {
    positions.push(ax, ay, az, bx, by, bz, cx, cy, cz);
    uvs.push(
      ax * uScale, (ay + az) * uScale,
      bx * uScale, (by + bz) * uScale,
      cx * uScale, (cy + cz) * uScale
    );
  };

  // Bottom 4 corners: FL (-hw,0,hd), FR (hw,0,hd), BR (hw,0,-hd), BL (-hw,0,-hd)
  // Top ridge 2 points: RL (-hr,h,0), RR (hr,h,0)
  // Front slope (+Z): FL -> FR -> RR -> RL
  pushTri(-hw, 0, hd, hw, 0, hd, hr, height, 0);
  pushTri(-hw, 0, hd, hr, height, 0, -hr, height, 0);

  // Back slope (-Z): BR -> BL -> RL -> RR
  pushTri(hw, 0, -hd, -hw, 0, -hd, -hr, height, 0);
  pushTri(hw, 0, -hd, -hr, height, 0, hr, height, 0);

  // Right hip (+X): FR -> BR -> RR
  pushTri(hw, 0, hd, hw, 0, -hd, hr, height, 0);

  // Left hip (-X): BL -> FL -> RL
  pushTri(-hw, 0, -hd, -hw, 0, hd, -hr, height, 0);

  // Underside soffit (keeps BackSide outline clean)
  pushTri(-hw, 0, hd, -hw, 0, -hd, hw, 0, -hd);
  pushTri(-hw, 0, hd, hw, 0, -hd, hw, 0, hd);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Helper to build a gently cupped/curved 2x2 botanical foliage card with spherical-blended
 * normals so intersecting alpha-cutout leaf sprays look lush, volumetric, and smooth under sunlight
 * with ZERO flat cardboard seams or Minecraft boxes.
 */
function buildBotanicalCardCluster(
  cards: Array<[number, number, number, number, number, number, number, number]>,
  domeBiasY = 0.55
): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const mat4 = new THREE.Matrix4();
  const quat = new THREE.Quaternion();
  const euler = new THREE.Euler();
  const posV = new THREE.Vector3();
  const sclV = new THREE.Vector3();

  for (const [px, py, pz, rx, ry, rz, w, h] of cards) {
    const plane = new THREE.PlaneGeometry(w, h, 2, 2);
    const pAttr = plane.attributes.position;
    // Gently cup the leaf-spray quad so edges arch organically like real branches
    for (let i = 0; i < pAttr.count; i++) {
      const lx = pAttr.getX(i);
      const ly = pAttr.getY(i);
      const distSq = (lx * lx) / (w * w * 0.25 + 0.001) + (ly * ly) / (h * h * 0.25 + 0.001);
      pAttr.setZ(i, -distSq * 0.14 * Math.min(w, h));
    }
    euler.set(rx, ry, rz);
    quat.setFromEuler(euler);
    posV.set(px, py, pz);
    sclV.set(1, 1, 1);
    mat4.compose(posV, quat, sclV);
    plane.applyMatrix4(mat4);
    parts.push(normalizeGeo(plane));
    plane.dispose();
  }

  const merged = mergeGeometries(parts, false)!;
  for (const g of parts) g.dispose();

  // Blend normals outward & upward from cluster center so sunlight wraps smoothly across the canopy
  const pos = merged.attributes.position;
  const norm = merged.attributes.normal;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.set(pos.getX(i), pos.getY(i) + domeBiasY, pos.getZ(i));
    if (v.lengthSq() < 1e-4) v.set(0, 1, 0);
    v.normalize();
    norm.setXYZ(i, v.x, v.y, v.z);
  }
  norm.needsUpdate = true;
  return merged;
}

/**
 * Volumetric 12-card intersecting curved botanical leaf-spray cluster (Zelkova, Oak, Maple, Sakura, Bush).
 */
export function createBotanicalLeafClusterGeometry(): THREE.BufferGeometry {
  const cards: Array<[number, number, number, number, number, number, number, number]> = [
    // Inner core crossed sprays (dense interior fill from all angles)
    [0.0, 0.06, 0.0, 0.18, 0.0, 0.08, 1.55, 1.48],
    [0.0, 0.08, 0.0, -0.16, 1.05, -0.10, 1.52, 1.45],
    [0.0, 0.04, 0.0, 0.14, 2.1, 0.12, 1.50, 1.44],
    // Outer ring of 6 outward-tilted curved leaf boughs
    [0.44, -0.02, 0.12, 0.42, 0.25, -0.22, 1.32, 1.24],
    [-0.42, -0.01, 0.18, -0.36, 1.32, 0.26, 1.30, 1.22],
    [0.14, -0.04, 0.44, 0.46, 0.85, 0.18, 1.32, 1.24],
    [-0.18, -0.03, -0.44, -0.44, 2.35, -0.20, 1.30, 1.22],
    [0.36, 0.18, -0.32, -0.28, 1.75, -0.24, 1.24, 1.18],
    [-0.36, 0.16, -0.30, 0.30, 2.85, 0.24, 1.24, 1.18],
    // Upper arched sunlit crown leaf fans (nearly horizontal umbrella cover)
    [0.08, 0.38, 0.06, -1.18, 0.4, 0.18, 1.42, 1.36],
    [-0.12, 0.34, -0.10, -1.26, 1.95, -0.16, 1.36, 1.30],
    [0.02, 0.18, 0.02, 1.32, 0.9, 0.08, 1.28, 1.24],
  ];
  return buildBotanicalCardCluster(cards, 0.52);
}

/**
 * Layered horizontal Japanese Kuromatsu Black Pine needle-fan pad (10 flattened radiating cards).
 */
export function createPineNeedleFanGeometry(): THREE.BufferGeometry {
  const cards: Array<[number, number, number, number, number, number, number, number]> = [
    [0.0, 0.05, 0.0, -1.42, 0.0, 0.0, 1.75, 1.65],
    [0.04, 0.16, -0.04, -1.36, 1.05, 0.08, 1.55, 1.48],
    [-0.06, -0.04, 0.04, -1.48, 2.1, -0.06, 1.62, 1.54],
    [0.42, 0.02, 0.16, -1.12, 0.35, -0.24, 1.25, 1.18],
    [-0.42, 0.01, 0.18, -1.10, 1.45, 0.22, 1.24, 1.16],
    [0.14, 0.03, 0.42, -1.06, 0.9, 0.16, 1.24, 1.16],
    [-0.16, 0.02, -0.42, -1.12, 2.4, -0.18, 1.24, 1.16],
    [0.0, 0.14, 0.0, 0.28, 0.65, 0.08, 1.38, 0.82],
    [0.0, 0.14, 0.0, -0.26, 2.15, -0.08, 1.36, 0.80],
    [0.0, 0.26, 0.0, -1.45, 0.55, 0.05, 1.22, 1.18],
  ];
  return buildBotanicalCardCluster(cards, 0.72);
}

/**
 * Feathery conical Japanese Sugi Cedar / Hinoki Cypress layered frond tier (no solid smooth cone).
 */
export function createCedarFrondClusterGeometry(): THREE.BufferGeometry {
  const cards: Array<[number, number, number, number, number, number, number, number]> = [];
  const rings = [
    { y: -0.34, r: 0.46, w: 1.25, h: 1.12, tilt: -0.95, count: 5 },
    { y: 0.04, r: 0.30, w: 1.06, h: 0.98, tilt: -0.82, count: 5 },
    { y: 0.36, r: 0.12, w: 0.82, h: 0.82, tilt: -0.58, count: 4 },
  ];
  for (let ri = 0; ri < rings.length; ri++) {
    const rg = rings[ri];
    for (let i = 0; i < rg.count; i++) {
      const a = (i / rg.count) * Math.PI * 2 + ri * 0.62;
      cards.push([
        Math.cos(a) * rg.r,
        rg.y,
        Math.sin(a) * rg.r,
        rg.tilt,
        -a + Math.PI * 0.5,
        0,
        rg.w,
        rg.h,
      ]);
    }
  }
  return buildBotanicalCardCluster(cards, 0.38);
}

/**
 * Sculpted arching individual botanical leaf blade (root at origin, arching gracefully outward along +Z and +Y)
 * for realistic potted plants (gamle) and garden herbs — ZERO blocky spheres or dodecahedrons.
 */
export function createCurvedLeafBladeGeometry(
  length = 0.22,
  maxWidth = 0.068,
  archHeight = 0.095
): THREE.BufferGeometry {
  const segs = 4;
  const positions: number[] = [];
  const uvs: number[] = [];
  const profileW = [0.18, 0.85, 1.0, 0.62, 0.02];

  const getPt = (i: number, side: number): [number, number, number] => {
    const t = i / segs;
    const z = t * length;
    const y = Math.sin(t * Math.PI * 0.84) * archHeight + t * 0.028;
    const w = profileW[i] * maxWidth * 0.5;
    const cup = Math.abs(side) * 0.008 * profileW[i];
    return [side * w, y + cup, z];
  };

  for (let i = 0; i < segs; i++) {
    const t0 = i / segs;
    const t1 = (i + 1) / segs;
    const l0 = getPt(i, -1);
    const c0 = getPt(i, 0);
    const r0 = getPt(i, 1);
    const l1 = getPt(i + 1, -1);
    const c1 = getPt(i + 1, 0);
    const r1 = getPt(i + 1, 1);

    // Left blade half (double-sided folded crease for realistic leaf midrib)
    positions.push(...l0, ...c0, ...c1, ...l0, ...c1, ...l1);
    uvs.push(0, t0, 0.5, t0, 0.5, t1, 0, t0, 0.5, t1, 0, t1);
    // Right blade half
    positions.push(...c0, ...r0, ...r1, ...c0, ...r1, ...c1);
    uvs.push(0.5, t0, 1, t0, 1, t1, 0.5, t0, 1, t1, 0.5, t1);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  return geo;
}

