import * as THREE from 'three';
import {
  ALL_FURNITURE_KINDS,
  buildFurniture,
  FURNITURE_SPECS,
} from './furnitureKit';

/**
 * Dev "Prop Gallery" test room (Part 3):
 * Displays every standardized furniture piece in furnitureKit.ts in a clean lit grid
 * with a label placard, real dimensions, and a +Z front-direction floor arrow.
 */
export class PropGalleryScene {
  public readonly scene = new THREE.Scene();
  private readonly ownedTextures: THREE.Texture[] = [];
  private readonly ownedGeos: THREE.BufferGeometry[] = [];
  private readonly ownedMats: THREE.Material[] = [];
  private orbitYaw = 0.42;
  private orbitPitch = 0.34;
  private orbitRadius = 11.5;
  private readonly focusTarget = new THREE.Vector3(0, 0.9, 0);
  private selectedIndex = -1; // -1 = full overview grid, >=0 = inspect single prop
  private readonly propPositions: THREE.Vector3[] = [];
  private readonly propLabels: string[] = [];

  constructor() {
    this.scene.background = new THREE.Color('#dde7f2');

    const hemi = new THREE.HemisphereLight('#ffffff', '#8fa2b8', 0.92);
    this.scene.add(hemi);
    const keyLight = new THREE.DirectionalLight('#fff8eb', 1.15);
    keyLight.position.set(12, 18, 14);
    this.scene.add(keyLight);
    const fillLight = new THREE.DirectionalLight('#cce2ff', 0.45);
    fillLight.position.set(-10, 10, -10);
    this.scene.add(fillLight);

    // Clean studio floor & grid
    const floorGeo = new THREE.PlaneGeometry(34, 28);
    const floorMat = new THREE.MeshStandardMaterial({ color: '#edf2f7', roughness: 0.85 });
    this.ownedGeos.push(floorGeo);
    this.ownedMats.push(floorMat);
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    this.scene.add(floor);

    const grid = new THREE.GridHelper(32, 32, '#94a3b8', '#cbd5e1');
    grid.position.y = 0.004;
    this.scene.add(grid);

    // Arrange all 23 furniture props in 4 clean rows x 6 columns
    const cols = 6;
    const cellX = 4.2;
    const cellZ = 3.8;
    const arrowMat = new THREE.MeshBasicMaterial({ color: '#0284c7' });
    this.ownedMats.push(arrowMat);
    const shaftGeo = new THREE.BoxGeometry(0.08, 0.012, 0.45);
    const tipGeo = new THREE.ConeGeometry(0.11, 0.22, 3);
    tipGeo.rotateX(Math.PI / 2);
    this.ownedGeos.push(shaftGeo, tipGeo);

    const totalRows = Math.ceil(ALL_FURNITURE_KINDS.length / cols);
    ALL_FURNITURE_KINDS.forEach((kind, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const px = (col - (cols - 1) * 0.5) * cellX;
      const pz = (row - (totalRows - 1) * 0.5) * cellZ;

      const spec = FURNITURE_SPECS[kind];
      const prop = buildFurniture(kind, { floorY: 0, roomId: 'prop_gallery' });
      prop.position.set(px, spec.wallMounted ? 0.8 : 0, pz);
      this.scene.add(prop);

      // Floor +Z front arrow directly in front of each prop
      const arrowZ = pz + spec.size[1] * 0.5 + 0.45;
      const shaft = new THREE.Mesh(shaftGeo, arrowMat);
      shaft.position.set(px, 0.01, arrowZ);
      this.scene.add(shaft);
      const tip = new THREE.Mesh(tipGeo, arrowMat);
      tip.position.set(px, 0.015, arrowZ + 0.3);
      this.scene.add(tip);

      // Signboard above each prop showing Name & W x D x H
      const sign = this.createSignPlane(
        spec.label,
        `${spec.size[0].toFixed(2)}×${spec.size[1].toFixed(2)}×${spec.size[2].toFixed(2)}m • ${prop.userData.furnitureMeta.partCount} parts`
      );
      sign.position.set(px, Math.max(1.5, (spec.wallMounted ? 0.8 : 0) + spec.size[2] + 0.45), pz);
      this.scene.add(sign);

      this.propPositions.push(new THREE.Vector3(px, Math.max(0.55, spec.size[2] * 0.55), pz));
      this.propLabels.push(spec.label);
    });
  }

  private createSignPlane(title: string, subtitle: string): THREE.Mesh {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 0, 512, 128);
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 5;
      ctx.strokeRect(4, 4, 504, 120);
      ctx.fillStyle = '#f8fafc';
      ctx.font = 'bold 34px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(title, 256, 54);
      ctx.fillStyle = '#7dd3fc';
      ctx.font = '600 22px ui-monospace, monospace';
      ctx.fillText(subtitle, 256, 98);
    }
    const tex = new THREE.CanvasTexture(canvas);
    this.ownedTextures.push(tex);
    const geo = new THREE.PlaneGeometry(1.9, 0.48);
    const mat = new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide });
    this.ownedGeos.push(geo);
    this.ownedMats.push(mat);
    return new THREE.Mesh(geo, mat);
  }

  public getPropLabels(): readonly string[] {
    return this.propLabels;
  }

  public selectProp(index: number): void {
    this.selectedIndex = index;
    if (index < 0 || index >= this.propPositions.length) {
      this.selectedIndex = -1;
      this.orbitRadius = 15.5;
      this.orbitPitch = 0.44;
      this.focusTarget.set(0, 0.8, 0);
    } else {
      this.orbitRadius = 3.2;
      this.orbitPitch = 0.28;
      this.focusTarget.copy(this.propPositions[index]);
    }
  }

  public getSelectedIndex(): number {
    return this.selectedIndex;
  }

  public orbitBy(dx: number, dy: number): void {
    this.orbitYaw -= dx * 0.008;
    this.orbitPitch = THREE.MathUtils.clamp(this.orbitPitch + dy * 0.006, 0.08, 1.15);
  }

  public zoomBy(delta: number): void {
    this.orbitRadius = THREE.MathUtils.clamp(this.orbitRadius + delta * 0.8, 1.8, 22.0);
  }

  public updateCamera(dt: number, camera: THREE.PerspectiveCamera, autoRotate = true): void {
    if (autoRotate && this.selectedIndex >= 0) {
      this.orbitYaw += dt * 0.35;
    }
    const cx = this.focusTarget.x + Math.sin(this.orbitYaw) * Math.cos(this.orbitPitch) * this.orbitRadius;
    const cy = this.focusTarget.y + Math.sin(this.orbitPitch) * this.orbitRadius;
    const cz = this.focusTarget.z + Math.cos(this.orbitYaw) * Math.cos(this.orbitPitch) * this.orbitRadius;
    camera.position.set(cx, cy, cz);
    camera.lookAt(this.focusTarget);
    if (Math.abs(camera.fov - 48) > 0.1) {
      camera.fov = 48;
      camera.updateProjectionMatrix();
    }
  }

  public dispose(): void {
    for (const t of this.ownedTextures) t.dispose();
    for (const g of this.ownedGeos) g.dispose();
    for (const m of this.ownedMats) m.dispose();
  }
}
