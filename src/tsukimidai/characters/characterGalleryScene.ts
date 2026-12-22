import * as THREE from 'three';
import {
  CHARACTER_ID_LIST,
  getCharacterConfig,
  type CharacterOutfitId,
} from '../../config/characters';
import {
  CharacterFactory,
  type CharacterAnimationName,
  type CharacterExpression,
  type CharacterHandPose,
  type CharacterLodTier,
  type CharacterMouthShape,
  type CharacterRenderStats,
  type StylizedHumanCharacter,
} from './characterFactory';

export interface CharacterGallerySnapshot {
  selectedId: string;
  allIds: Array<{ id: string; name: string; role: string; hair: string; accessories: string[] }>;
  expression: CharacterExpression;
  mouth: CharacterMouthShape;
  outfit: CharacterOutfitId;
  animation: CharacterAnimationName;
  handPose: CharacterHandPose;
  lod: CharacterLodTier;
  cameraView: 'trio' | 'front' | 'side' | 'back' | 'closeup';
  stats: CharacterRenderStats;
}

/**
 * Dev Character Gallery 3D Studio (Part 4 Check):
 * Displays each stylized human character from Front, Side, and Back simultaneously
 * on a bright cel-lit turntable stage, with live Expression Grid, Mouth Shapes,
 * Outfit Switcher (day/night/finale), Animation Selector (all 8 animations),
 * Hand Pose selector, LOD switcher (high/medium/low), and Triangle/Draw-Call readout.
 */
export class CharacterGalleryScene {
  public readonly scene = new THREE.Scene();
  public readonly camera: THREE.PerspectiveCamera;

  private readonly ownedGeos: THREE.BufferGeometry[] = [];
  private readonly ownedMats: THREE.Material[] = [];
  private readonly ownedTex: THREE.Texture[] = [];

  private trio: {
    front: StylizedHumanCharacter;
    side: StylizedHumanCharacter;
    back: StylizedHumanCharacter;
  } | null = null;
  private readonly stageRoot = new THREE.Group();

  private selectedId = CHARACTER_ID_LIST[0] ?? 'player';
  private expression: CharacterExpression = 'neutral';
  private mouth: CharacterMouthShape = 'neutral';
  private outfit: CharacterOutfitId = 'day';
  private animation: CharacterAnimationName = 'idle';
  private handPose: CharacterHandPose = 'open';
  private lod: CharacterLodTier = 'high';
  private talkBlip = false;
  private cameraView: 'trio' | 'front' | 'side' | 'back' | 'closeup' = 'trio';

  private orbitYaw = 0;
  private orbitPitch = 0.14;
  private orbitDist = 3.25;
  private readonly target = new THREE.Vector3(0, 0.72, 0);
  private elapsed = 0;

  constructor(aspect = 16 / 9) {
    this.camera = new THREE.PerspectiveCamera(42, aspect, 0.08, 60);
    this.scene.background = new THREE.Color('#dfe8f2');
    this.scene.fog = new THREE.Fog('#dfe8f2', 12, 32);

    // Clean 3-point anime studio lighting
    const hemi = new THREE.HemisphereLight('#fffbf2', '#7a8da6', 1.05);
    this.scene.add(hemi);

    const key = new THREE.DirectionalLight('#fff6e6', 1.45);
    key.position.set(3.2, 5.5, 4.2);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.near = 0.5;
    key.shadow.camera.far = 18;
    const d = 3.5;
    key.shadow.camera.left = -d;
    key.shadow.camera.right = d;
    key.shadow.camera.top = d;
    key.shadow.camera.bottom = -d;
    this.scene.add(key);

    const rim = new THREE.DirectionalLight('#9ec7ff', 0.65);
    rim.position.set(-3.5, 3.0, -4.0);
    this.scene.add(rim);

    // Studio floor & pedestal discs for Front / Side / Back turnaround
    const floor = new THREE.Mesh(
      this.trackGeo(new THREE.PlaneGeometry(24, 24)),
      this.trackMat(new THREE.MeshStandardMaterial({ color: '#cfd9e6', roughness: 0.88 }))
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.scene.add(floor);

    const grid = new THREE.GridHelper(16, 32, '#8fa3ba', '#b8c7d9');
    grid.position.y = 0.002;
    this.scene.add(grid);

    const pedestalGeo = this.trackGeo(new THREE.CylinderGeometry(0.42, 0.46, 0.04, 28));
    const pedestalMat = this.trackMat(new THREE.MeshStandardMaterial({ color: '#f5f8fc', roughness: 0.55 }));
    const labelData: Array<[number, string]> = [
      [-1.12, 'SIDE (+90°)'],
      [0.0, 'FRONT (0°)'],
      [1.12, 'BACK (180°)'],
    ];
    for (const [px, label] of labelData) {
      const disc = new THREE.Mesh(pedestalGeo, pedestalMat);
      disc.position.set(px, -0.02, 0);
      disc.receiveShadow = true;
      this.scene.add(disc);

      const signTex = this.createFloorLabelTex(label);
      if (signTex) {
        const sign = new THREE.Mesh(
          this.trackGeo(new THREE.PlaneGeometry(0.76, 0.20)),
          this.trackMat(new THREE.MeshBasicMaterial({ map: signTex, transparent: true }))
        );
        sign.rotation.x = -Math.PI / 2;
        sign.position.set(px, 0.004, 0.58);
        this.scene.add(sign);
      }
    }

    // Height scale backdrop ruler (0.0m .. 1.5m ticks behind center figure)
    const rulerTex = this.createHeightRulerTex();
    if (rulerTex) {
      const ruler = new THREE.Mesh(
        this.trackGeo(new THREE.PlaneGeometry(3.4, 1.65)),
        this.trackMat(new THREE.MeshBasicMaterial({ map: rulerTex, transparent: true }))
      );
      ruler.position.set(0, 0.825, -0.78);
      this.scene.add(ruler);
    }

    this.scene.add(this.stageRoot);
    this.selectCharacter(this.selectedId);
    this.syncCamera();
  }

  private trackGeo<T extends THREE.BufferGeometry>(g: T): T {
    this.ownedGeos.push(g);
    return g;
  }

  private trackMat<T extends THREE.Material>(m: T): T {
    this.ownedMats.push(m);
    return m;
  }

  private createFloorLabelTex(text: string): THREE.CanvasTexture | null {
    if (typeof document === 'undefined') return null;
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 64;
    const ctx = c.getContext('2d');
    if (!ctx) return null;
    ctx.fillStyle = 'rgba(22, 32, 48, 0.82)';
    ctx.fillRect(4, 4, 248, 56);
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 26px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 128, 33);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    this.ownedTex.push(t);
    return t;
  }

  private createHeightRulerTex(): THREE.CanvasTexture | null {
    if (typeof document === 'undefined') return null;
    const c = document.createElement('canvas');
    c.width = 1024;
    c.height = 512;
    const ctx = c.getContext('2d');
    if (!ctx) return null;
    ctx.fillStyle = 'rgba(248, 251, 255, 0.72)';
    ctx.fillRect(0, 0, 1024, 512);
    ctx.strokeStyle = 'rgba(51, 65, 85, 0.25)';
    ctx.lineWidth = 2;
    const maxH = 1.65;
    for (let m = 0; m <= 1.55; m += 0.25) {
      const y = 512 - (m / maxH) * 512;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(1024, y);
      ctx.stroke();
      ctx.fillStyle = '#334155';
      ctx.font = 'bold 22px monospace';
      ctx.fillText(`${m.toFixed(2)}m`, 12, Math.max(22, y - 6));
    }
    // Highlight 1.30m target kid height line
    const y13 = 512 - (1.3 / maxH) * 512;
    ctx.strokeStyle = '#2563eb';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, y13);
    ctx.lineTo(1024, y13);
    ctx.stroke();
    ctx.fillStyle = '#1d4ed8';
    ctx.font = 'bold 22px monospace';
    ctx.fillText('1.30m TARGET', 845, y13 - 8);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    this.ownedTex.push(t);
    return t;
  }

  public selectCharacter(id: string): void {
    const cfg = getCharacterConfig(id);
    this.selectedId = cfg.id;
    this.outfit = cfg.defaultOutfit;

    if (this.trio) {
      this.trio.front.dispose();
      this.trio.side.dispose();
      this.trio.back.dispose();
      this.trio = null;
    }

    const front = CharacterFactory.create({ id: cfg.id, outfit: this.outfit, lod: this.lod });
    const side = CharacterFactory.create({ id: cfg.id, outfit: this.outfit, lod: this.lod });
    const back = CharacterFactory.create({ id: cfg.id, outfit: this.outfit, lod: this.lod });

    front.root.position.set(0, 0, 0);
    front.root.rotation.y = 0;

    side.root.position.set(-1.12, 0, 0);
    side.root.rotation.y = Math.PI / 2;

    back.root.position.set(1.12, 0, 0);
    back.root.rotation.y = Math.PI;

    this.stageRoot.add(front.root, side.root, back.root);
    this.trio = { front, side, back };
    this.applyAllState();
  }

  private forEachFigure(fn: (ch: StylizedHumanCharacter) => void): void {
    if (!this.trio) return;
    fn(this.trio.front);
    fn(this.trio.side);
    fn(this.trio.back);
  }

  private applyAllState(): void {
    this.forEachFigure((ch) => {
      ch.setLod(this.lod);
      ch.setOutfit(this.outfit);
      ch.setExpression(this.expression, false);
      ch.setMouthShape(this.mouth);
      ch.setHandPose(this.handPose);
      ch.setAnimation(this.animation);
      ch.setTalkBlip(this.talkBlip);
    });
  }

  public setExpression(expr: CharacterExpression): void {
    this.expression = expr;
    this.forEachFigure((ch) => ch.setExpression(expr, true));
    if (this.trio) this.mouth = this.trio.front.getMouthShape();
  }

  public setMouthShape(mouth: CharacterMouthShape): void {
    this.mouth = mouth;
    this.forEachFigure((ch) => ch.setMouthShape(mouth));
  }

  public setOutfit(outfit: CharacterOutfitId): void {
    this.outfit = outfit;
    this.forEachFigure((ch) => ch.setOutfit(outfit));
  }

  public setAnimation(anim: CharacterAnimationName): void {
    this.animation = anim;
    this.talkBlip = anim === 'talk';
    this.forEachFigure((ch) => {
      ch.setAnimation(anim);
      ch.setTalkBlip(this.talkBlip);
    });
  }

  public setHandPose(pose: CharacterHandPose): void {
    this.handPose = pose;
    this.forEachFigure((ch) => ch.setHandPose(pose));
  }

  public setLod(lod: CharacterLodTier): void {
    this.lod = lod;
    this.forEachFigure((ch) => ch.setLod(lod));
  }

  public setCameraView(view: 'trio' | 'front' | 'side' | 'back' | 'closeup'): void {
    this.cameraView = view;
    if (view === 'trio') {
      this.orbitYaw = 0;
      this.orbitPitch = 0.14;
      this.orbitDist = 3.25;
      this.target.set(0, 0.72, 0);
    } else if (view === 'front') {
      this.orbitYaw = 0;
      this.orbitPitch = 0.08;
      this.orbitDist = 1.85;
      this.target.set(0, 0.72, 0);
    } else if (view === 'side') {
      this.orbitYaw = 0;
      this.orbitPitch = 0.08;
      this.orbitDist = 1.85;
      this.target.set(-1.12, 0.72, 0);
    } else if (view === 'back') {
      this.orbitYaw = 0;
      this.orbitPitch = 0.08;
      this.orbitDist = 1.85;
      this.target.set(1.12, 0.72, 0);
    } else if (view === 'closeup') {
      this.orbitYaw = 0.14;
      this.orbitPitch = 0.04;
      this.orbitDist = 0.76;
      this.target.set(0, 1.12, 0);
    }
    this.syncCamera();
  }

  public orbitBy(dx: number, dy: number): void {
    this.orbitYaw -= dx * 0.008;
    this.orbitPitch = THREE.MathUtils.clamp(this.orbitPitch + dy * 0.006, -0.25, 0.85);
    this.syncCamera();
  }

  public zoomBy(delta: number): void {
    this.orbitDist = THREE.MathUtils.clamp(this.orbitDist + delta * 0.25, 0.65, 6.0);
    this.syncCamera();
  }

  public resize(aspect: number): void {
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
  }

  public update(dt: number): void {
    this.elapsed += dt;
    this.forEachFigure((ch) => ch.update(dt, this.elapsed));
  }

  private syncCamera(): void {
    const r = this.orbitDist * Math.cos(this.orbitPitch);
    const y = this.target.y + this.orbitDist * Math.sin(this.orbitPitch);
    this.camera.position.set(
      this.target.x + Math.sin(this.orbitYaw) * r,
      Math.max(0.25, y),
      this.target.z + Math.cos(this.orbitYaw) * r
    );
    this.camera.lookAt(this.target);
  }

  public getSnapshot(): CharacterGallerySnapshot {
    const stats: CharacterRenderStats = this.trio
      ? this.trio.front.getStats()
      : { id: this.selectedId, lod: this.lod, triangles: 0, drawCalls: 0, boneCount: 21, heightM: 1.3 };

    return {
      selectedId: this.selectedId,
      allIds: CHARACTER_ID_LIST.map((id) => {
        const c = getCharacterConfig(id);
        return {
          id: c.id,
          name: c.displayName,
          role: c.role,
          hair: c.hairStyle,
          accessories: [...c.accessories],
        };
      }),
      expression: this.expression,
      mouth: this.mouth,
      outfit: this.outfit,
      animation: this.animation,
      handPose: this.handPose,
      lod: this.lod,
      cameraView: this.cameraView,
      stats,
    };
  }

  public dispose(): void {
    if (this.trio) {
      this.trio.front.dispose();
      this.trio.side.dispose();
      this.trio.back.dispose();
      this.trio = null;
    }
    for (const g of this.ownedGeos) g.dispose();
    for (const m of this.ownedMats) m.dispose();
    for (const t of this.ownedTex) t.dispose();
  }
}
