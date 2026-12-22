import * as THREE from 'three';
import { PALETTE } from '../config';
import { MaterialLibrary } from '../materials';

export type TreeVariant = 'round' | 'pine' | 'cherry';

interface InstanceTransform {
  x: number;
  y: number;
  z: number;
  sx: number;
  sy: number;
  sz: number;
  ry: number;
}

/** Merge multiple BufferGeometries (positions + normals + uvs) into one instanced-ready geometry. */
function mergeSimpleGeos(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  let cursor = 0;

  for (const raw of geos) {
    const g = raw.index ? raw : raw.toNonIndexed();
    if (!g.getAttribute('normal')) g.computeVertexNormals();
    const pos = g.getAttribute('position');
    const norm = g.getAttribute('normal');
    const uv = g.getAttribute('uv');
    for (let i = 0; i < pos.count; i++) {
      positions.push(pos.getX(i), pos.getY(i), pos.getZ(i));
      normals.push(norm.getX(i), norm.getY(i), norm.getZ(i));
      uvs.push(uv ? uv.getX(i) : 0.5, uv ? uv.getY(i) : 0.5);
    }
    if (g.index) {
      const idx = g.index;
      for (let i = 0; i < idx.count; i++) {
        indices.push(cursor + idx.getX(i));
      }
    } else {
      for (let i = 0; i < pos.count; i++) {
        indices.push(cursor + i);
      }
    }
    cursor += pos.count;
    raw.dispose();
  }

  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  out.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  out.setIndex(indices);
  out.computeBoundingSphere();
  return out;
}

/** Root-flared tapered trunk with 4 forked branches reaching seamlessly into the foliage crown! */
function createBranchedTrunkGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  // Main bole normalized from y = -0.5 to y = +0.5 (plus upper branches reaching up to +0.86!)
  const bolePts = [
    new THREE.Vector2(1.42, -0.50),
    new THREE.Vector2(1.12, -0.34),
    new THREE.Vector2(0.92, -0.05),
    new THREE.Vector2(0.76, 0.28),
    new THREE.Vector2(0.56, 0.56),
  ];
  parts.push(new THREE.LatheGeometry(bolePts, 10));

  // 4 forked angled branches extending upward & outward into the canopy so trunk & leaves connect seamlessly
  for (let b = 0; b < 4; b++) {
    const ang = b * (Math.PI * 0.5) + 0.45;
    const br = new THREE.CylinderGeometry(0.24, 0.48, 0.62, 7);
    br.translate(0, 0.28, 0);
    br.rotateZ(0.58);
    br.rotateY(ang);
    br.translate(0, 0.26 + (b % 2) * 0.08, 0);
    parts.push(br);
  }
  return mergeSimpleGeos(parts);
}

/** Sculpted organic bumpy foliage cluster (zero smooth geometric spheres!) */
function createOrganicCanopyGeometry(detail = 2, bumpAmp = 0.16): THREE.BufferGeometry {
  const geo = new THREE.IcosahedronGeometry(1.0, detail);
  const pos = geo.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const n1 = Math.sin(x * 3.8 + y * 2.7) * Math.cos(z * 3.4 - y * 2.1);
    const n2 = Math.sin(x * 7.2 - z * 6.5 + y * 5.3) * 0.45;
    const disp = 1.0 + (n1 * 0.65 + n2 * 0.35) * bumpAmp;
    // Slightly fuller base & softer rounded top like natural Japanese zelkova/camphor foliage
    const yShape = y < 0 ? y * 0.88 : y * 1.04;
    pos.setXYZ(i, x * disp, yShape * disp, z * disp);
  }
  geo.computeVertexNormals();
  return geo;
}

/** Layered ruffled pine/cedar tier geometry (organic drooping needle boughs, zero flat cones!) */
function createLayeredPineTierGeometry(): THREE.BufferGeometry {
  const geo = new THREE.ConeGeometry(1.0, 1.0, 12, 3);
  const pos = geo.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const r = Math.hypot(x, z);
    if (r > 0.05) {
      const ang = Math.atan2(z, x);
      const bough = 1.0 + Math.sin(ang * 6.0 + y * 2.5) * 0.14;
      const droop = y < -0.1 ? -Math.abs(Math.sin(ang * 6.0)) * 0.08 : 0;
      pos.setXYZ(i, x * bough, y + droop, z * bough);
    }
  }
  geo.computeVertexNormals();
  return geo;
}

/** Procedural furrowed bark texture for all town/forest trees */
function createTreeBarkTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  ctx.fillStyle = '#6b4e38';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 48; i++) {
    const x = (i / 48) * 256;
    ctx.strokeStyle = i % 3 === 0 ? 'rgba(34, 22, 14, 0.48)' : i % 3 === 1 ? 'rgba(130, 102, 74, 0.34)' : 'rgba(62, 46, 32, 0.38)';
    ctx.lineWidth = 2.5 + (i % 4) * 1.4;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    for (let y = 0; y <= 256; y += 32) {
      ctx.lineTo(x + Math.sin(y * 0.05 + i) * 4, y);
    }
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

/** Procedural dappled botanical leaf texture for sculpted instanced canopies */
function createDappledFoliageTexture(baseHex: string, darkHex: string, lightHex: string): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 320; i++) {
    const x = Math.abs((Math.sin(i * 91.7) * 43758.5) % 1) * 256;
    const y = Math.abs((Math.cos(i * 173.3) * 43758.5) % 1) * 256;
    const ang = (i * 1.7) % (Math.PI * 2);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(ang);
    ctx.fillStyle = i % 3 === 0 ? darkHex : i % 3 === 1 ? lightHex : baseHex;
    ctx.beginPath();
    ctx.ellipse(0, 0, 11, 5.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.needsUpdate = true;
  return tex;
}

/**
 * High-performance InstancedMesh vegetation registry.
 * Renders 600+ organic branched trees (with root-flared furrowed trunks, forked limbs
 * embedded cleanly into multi-lobe leaf-textured canopies), bushes, and flower clusters.
 */
export class VegetationRegistry {
  private readonly trunks: InstanceTransform[] = [];
  private readonly roundA: InstanceTransform[] = [];
  private readonly roundB: InstanceTransform[] = [];
  private readonly pineCones: InstanceTransform[] = [];
  private readonly cherryBlossoms: InstanceTransform[] = [];
  private readonly bushes: InstanceTransform[] = [];
  private readonly flowersPink: InstanceTransform[] = [];
  private readonly flowersYellow: InstanceTransform[] = [];
  private readonly flowersRed: InstanceTransform[] = [];

  public addTree(
    x: number,
    y: number,
    z: number,
    scale = 1.0,
    variant: TreeVariant = 'round',
    rotY = 0
  ): void {
    const s = scale;
    // Branched trunk seats inside the lower canopy core so limbs & leaves connect seamlessly
    this.trunks.push({
      x,
      y: y + 1.06 * s,
      z,
      sx: 0.23 * s,
      sy: 2.12 * s,
      sz: 0.23 * s,
      ry: rotY,
    });

    if (variant === 'round') {
      // Dense 5-lobe organic canopy enveloping upper trunk & forked limbs from every angle
      this.roundA.push({
        x,
        y: y + 2.38 * s,
        z,
        sx: 1.62 * s,
        sy: 1.36 * s,
        sz: 1.62 * s,
        ry: rotY,
      });
      const c1 = Math.cos(rotY);
      const s1 = Math.sin(rotY);
      this.roundB.push({
        x: x + c1 * 0.64 * s,
        y: y + 2.18 * s,
        z: z + s1 * 0.64 * s,
        sx: 1.08 * s,
        sy: 0.96 * s,
        sz: 1.08 * s,
        ry: rotY + 1.1,
      });
      this.roundB.push({
        x: x - c1 * 0.60 * s,
        y: y + 2.24 * s,
        z: z - s1 * 0.54 * s,
        sx: 1.04 * s,
        sy: 0.92 * s,
        sz: 1.04 * s,
        ry: rotY + 2.3,
      });
      this.roundB.push({
        x: x - s1 * 0.56 * s,
        y: y + 2.20 * s,
        z: z + c1 * 0.56 * s,
        sx: 1.02 * s,
        sy: 0.90 * s,
        sz: 1.02 * s,
        ry: rotY + 3.1,
      });
      this.roundB.push({
        x: x + s1 * 0.34 * s,
        y: y + 2.92 * s,
        z: z - c1 * 0.34 * s,
        sx: 0.98 * s,
        sy: 0.88 * s,
        sz: 0.98 * s,
        ry: rotY + 4.2,
      });
    } else if (variant === 'pine') {
      // Layered drooping-bough cedar/pine
      this.pineCones.push({ x, y: y + 2.00 * s, z, sx: 1.42 * s, sy: 1.74 * s, sz: 1.42 * s, ry: rotY });
      this.pineCones.push({ x, y: y + 2.96 * s, z, sx: 1.10 * s, sy: 1.54 * s, sz: 1.10 * s, ry: rotY + 0.5 });
      this.pineCones.push({ x, y: y + 3.82 * s, z, sx: 0.76 * s, sy: 1.22 * s, sz: 0.76 * s, ry: rotY + 1.0 });
    } else {
      // Cherry blossom tree (4 lush sakura lobes wrapping forked branches seamlessly)
      this.cherryBlossoms.push({ x, y: y + 2.42 * s, z, sx: 1.68 * s, sy: 1.36 * s, sz: 1.68 * s, ry: rotY });
      this.cherryBlossoms.push({
        x: x + 0.68 * s,
        y: y + 2.18 * s,
        z: z + 0.42 * s,
        sx: 1.16 * s,
        sy: 1.00 * s,
        sz: 1.16 * s,
        ry: rotY,
      });
      this.cherryBlossoms.push({
        x: x - 0.66 * s,
        y: y + 2.24 * s,
        z: z - 0.34 * s,
        sx: 1.12 * s,
        sy: 0.96 * s,
        sz: 1.12 * s,
        ry: rotY + 1.2,
      });
      this.cherryBlossoms.push({
        x: x - 0.16 * s,
        y: y + 2.86 * s,
        z: z + 0.28 * s,
        sx: 1.04 * s,
        sy: 0.90 * s,
        sz: 1.04 * s,
        ry: rotY + 2.4,
      });
    }
  }

  public addBush(x: number, y: number, z: number, scale = 1.0): void {
    this.bushes.push({
      x,
      y: y + 0.42 * scale,
      z,
      sx: 0.76 * scale,
      sy: 0.54 * scale,
      sz: 0.76 * scale,
      ry: (x * 1.7 + z * 2.3) % 6.28,
    });
  }

  public addExactTree(
    x: number,
    y: number,
    z: number,
    crownDiameterM: number,
    heightM: number,
    shape: 'round' | 'cone' | 'pine' | 'cherry' | 'hedge',
    trunkVisible: boolean,
    rotY = 0
  ): void {
    const rad = Math.max(0.4, crownDiameterM * 0.5);
    const h = Math.max(0.6, heightM);

    if (shape === 'hedge' || (!trunkVisible && h <= 1.35 && shape === 'round')) {
      this.bushes.push({
        x,
        y: y + h * 0.46,
        z,
        sx: rad,
        sy: h * 0.54,
        sz: rad,
        ry: rotY,
      });
      return;
    }

    if (trunkVisible) {
      const trunkH = Math.max(0.70, h * 0.44);
      this.trunks.push({
        x,
        y: y + trunkH * 0.5,
        z,
        sx: Math.max(0.12, rad * 0.14),
        sy: trunkH,
        sz: Math.max(0.12, rad * 0.14),
        ry: rotY,
      });
    }

    if (shape === 'cone' || shape === 'pine') {
      this.pineCones.push({ x, y: y + h * 0.40, z, sx: rad, sy: h * 0.62, sz: rad, ry: rotY });
      this.pineCones.push({ x, y: y + h * 0.66, z, sx: rad * 0.76, sy: h * 0.5, sz: rad * 0.76, ry: rotY + 0.6 });
      this.pineCones.push({ x, y: y + h * 0.88, z, sx: rad * 0.48, sy: h * 0.34, sz: rad * 0.48, ry: rotY + 1.2 });
    } else if (shape === 'cherry') {
      const cy = y + (trunkVisible ? h * 0.58 : h * 0.52);
      this.cherryBlossoms.push({ x, y: cy, z, sx: rad * 1.02, sy: h * 0.48, sz: rad * 1.02, ry: rotY });
      this.cherryBlossoms.push({ x: x + rad * 0.36, y: cy - h * 0.08, z: z + rad * 0.20, sx: rad * 0.72, sy: h * 0.38, sz: rad * 0.72, ry: rotY + 1.0 });
      this.cherryBlossoms.push({ x: x - rad * 0.34, y: cy - h * 0.06, z: z - rad * 0.18, sx: rad * 0.70, sy: h * 0.36, sz: rad * 0.70, ry: rotY + 2.2 });
    } else {
      const cy = y + (trunkVisible ? h * 0.58 : h * 0.5);
      const sy = trunkVisible ? h * 0.46 : h * 0.52;
      this.roundA.push({ x, y: cy, z, sx: rad * 1.02, sy, sz: rad * 1.02, ry: rotY });
      const c1 = Math.cos(rotY);
      const s1 = Math.sin(rotY);
      this.roundB.push({ x: x + c1 * rad * 0.36, y: cy - sy * 0.16, z: z + s1 * rad * 0.36, sx: rad * 0.72, sy: sy * 0.76, sz: rad * 0.72, ry: rotY + 1.1 });
      this.roundB.push({ x: x - c1 * rad * 0.34, y: cy - sy * 0.10, z: z - s1 * rad * 0.30, sx: rad * 0.68, sy: sy * 0.72, sz: rad * 0.68, ry: rotY + 2.2 });
    }
  }

  public addFlowerCluster(
    x: number,
    y: number,
    z: number,
    color: 'pink' | 'yellow' | 'red',
    scale = 1.0
  ): void {
    const item: InstanceTransform = {
      x,
      y: y + 0.22 * scale,
      z,
      sx: 0.32 * scale,
      sy: 0.26 * scale,
      sz: 0.32 * scale,
      ry: (x * 3.1 + z * 1.9) % 6.28,
    };
    if (color === 'pink') this.flowersPink.push(item);
    else if (color === 'yellow') this.flowersYellow.push(item);
    else this.flowersRed.push(item);
  }

  public build(mats: MaterialLibrary): THREE.Group {
    const group = new THREE.Group();
    const dummy = new THREE.Object3D();

    const emitInstanced = (
      geo: THREE.BufferGeometry,
      mat: THREE.Material,
      items: InstanceTransform[],
      castShadow: boolean,
      withOutline = false
    ) => {
      if (items.length === 0) {
        geo.dispose();
        return;
      }
      const mesh = new THREE.InstancedMesh(geo, mat, items.length);
      mesh.castShadow = castShadow;
      mesh.receiveShadow = true;

      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        dummy.position.set(it.x, it.y, it.z);
        dummy.rotation.set(0, it.ry, 0);
        dummy.scale.set(it.sx, it.sy, it.sz);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
      group.add(mesh);

      if (withOutline) {
        const outMesh = new THREE.InstancedMesh(geo, mats.outlineMaterial, items.length);
        outMesh.castShadow = false;
        outMesh.receiveShadow = false;
        for (let i = 0; i < items.length; i++) {
          const it = items[i];
          dummy.position.set(it.x, it.y, it.z);
          dummy.rotation.set(0, it.ry, 0);
          dummy.scale.set(it.sx * 1.04, it.sy * 1.04, it.sz * 1.04);
          dummy.updateMatrix();
          outMesh.setMatrixAt(i, dummy.matrix);
        }
        outMesh.instanceMatrix.needsUpdate = true;
        outMesh.computeBoundingSphere();
        group.add(outMesh);
      }
    };

    const trunkGeo = createBranchedTrunkGeometry();
    const canopyGeo = createOrganicCanopyGeometry(2, 0.17);
    const pineGeo = createLayeredPineTierGeometry();
    const flowerGeo = new THREE.DodecahedronGeometry(1.0, 0);

    const barkTex = createTreeBarkTexture();
    const trunkMat = new THREE.MeshStandardMaterial({
      color: '#7a593e',
      map: barkTex ?? undefined,
      roughness: 0.94,
      metalness: 0.0,
    });
    const foliageATex = createDappledFoliageTexture(PALETTE.treeGreenA, '#2e5d2a', '#6eb14e');
    const foliageBTex = createDappledFoliageTexture(PALETTE.treeGreenB, '#3a6e32', '#82c258');
    const pineTex = createDappledFoliageTexture(PALETTE.treeGreenDeep, '#1f4526', '#3d743f');
    const cherryTex = createDappledFoliageTexture(PALETTE.cherryPink, '#d97fa0', '#ffdbe8');
    const bushTex = createDappledFoliageTexture('#549946', '#31652d', '#7dc05c');

    const makeLeafMat = (tex: THREE.CanvasTexture | null, fallbackHex: string) =>
      new THREE.MeshStandardMaterial({
        color: tex ? '#ffffff' : fallbackHex,
        map: tex ?? undefined,
        roughness: 0.92,
        metalness: 0.0,
      });

    emitInstanced(trunkGeo, trunkMat, this.trunks, true, false);
    emitInstanced(canopyGeo, makeLeafMat(foliageATex, PALETTE.treeGreenA), this.roundA, true, true);
    emitInstanced(canopyGeo.clone(), makeLeafMat(foliageBTex, PALETTE.treeGreenB), this.roundB, true, true);
    emitInstanced(pineGeo, makeLeafMat(pineTex, PALETTE.treeGreenDeep), this.pineCones, true, true);
    emitInstanced(canopyGeo.clone(), makeLeafMat(cherryTex, PALETTE.cherryPink), this.cherryBlossoms, true, true);
    emitInstanced(canopyGeo.clone(), makeLeafMat(bushTex, '#549946'), this.bushes, true, true);
    emitInstanced(flowerGeo, mats.toon('#f285a8', 'flowerPink'), this.flowersPink, false, false);
    emitInstanced(flowerGeo.clone(), mats.toon('#f5d04c', 'flowerYellow'), this.flowersYellow, false, false);
    emitInstanced(flowerGeo.clone(), mats.toon('#e45555', 'flowerRed'), this.flowersRed, false, false);

    return group;
  }
}
