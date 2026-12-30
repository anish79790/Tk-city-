import * as THREE from 'three';
import { ColliderBox } from '../config';
import { MaterialLibrary } from '../materials';
import { GAME_CONFIG, QualityTier } from '../../config/gameConfig';
import { NAMES } from '../../config/names';
import { audioEngine } from '../../systems/audioEngine';
import { Interactable } from '../../systems/interactable';
import { KoiFishAnim } from '../editor/chunkBuilders';
import { applyAnimeCelShadingToSubtree } from '../shared/animeCelShading';
import { batchStaticSubtree } from '../shared/staticSceneBatcher';
import { createMansionTextures, MansionTextureSet } from './mansionTextures';
import { createBotanicalLeafClusterGeometry, createPineNeedleFanGeometry } from '../builders/geometryUtils';

/**
 * Architectural Exterior System for Suneo Honekawa's Residence (House 4 — house4_mansion).
 * Mounted inside `landmark_suneo` at world (60.0, 0, 8.4), facing West (-X) straight toward
 * Tsukimidai Street (`lane_z_44` at x = 44.2) so players see the exact Panel A & Panel D Front View:
 *
 * - Center-Front (`x = -12.2, z = 3.5`): Monumental Stone Gatehouse & Double-Arched Oak/Iron
 *   Main Entrance Gate (solid paneled doors + wrought-iron upper grille, swings wide on unlock),
 *   flanked by street-side Brass Mailbox (`gate_key` + note) & Intercom.
 * - Center Axis (`z = 3.5`): Wide Marble Courtyard Path -> 3-Step Portico Stairs ->
 *   Twin-Column Classical Entrance Portico with Purple Gable Pediment & Mahogany Double Doors.
 * - Left Wing Garden (`z = -6.2 .. +1.6`): Naturalistic Turquoise Koi Pond, River Boulders,
 *   5 Animated Koi, Arched Red-Oak Bridge, Hexagonal Purple-Roofed Gazebo, Tiered Stone Fountain,
 *   3 Stone Lanterns (Lantern #2 holds Part 1), Cloud-Pruned Niwaki Pines & Azaleas.
 * - Right Wing Driveway & Garage (`z = +5.6 .. +12.2`): Arched Iron Driveway Gate, Cobble Apron,
 *   Attached 6x6 m Purple-Roofed Garage with Open Ribbed Shutter & Suneo's Blue-Purple Luxury Sedan.
 * - 2-Storey Luxury Mansion (`x = +0.2 .. +11.6, z = -4.2 .. +10.8`): Warm cream stucco + stone
 *   plinth + corner quoins, multi-pane blue-glass windows, 2F Wraparound Glass-Balustrade Terrace,
 *   2F Center Atrium Dormer Gable, and Layered Glazed Purple Kawara Roofs with unified 3D anime
 *   cel-shading & crisp ink outlines.
 */
export class MansionExteriorSystem {
  public readonly group = new THREE.Group();
  public readonly localColliders: ColliderBox[] = [];
  public readonly koiFish: KoiFishAnim[] = [];

  private texSet: MansionTextureSet;
  private readonly extraTextures: THREE.Texture[] = [];
  private quality: QualityTier;

  private readonly wallMat: THREE.MeshStandardMaterial;
  private readonly roofMat: THREE.MeshStandardMaterial;
  private readonly ridgeMat: THREE.MeshStandardMaterial;
  private readonly trimMat: THREE.MeshStandardMaterial;
  private readonly stoneMat: THREE.MeshStandardMaterial;
  private readonly glassMat: THREE.MeshPhysicalMaterial;

  // Animated interactive elements (Double Main Entrance Gate + Driveway Gate + Lantern #2 + Mailbox)
  private readonly mainGateLeftPivot = new THREE.Group();
  private readonly mainGateRightPivot = new THREE.Group();
  private readonly driveGateLeftPivot = new THREE.Group();
  private readonly driveGateRightPivot = new THREE.Group();
  private pedGateOpen = false;
  private pedGateLerp = 0;
  private collidersDirty = false;

  private readonly lantern2CapPivot = new THREE.Group();
  private lantern2Opened = false;
  private lantern2Lerp = 0;
  private lanternPartCollected = false;
  private readonly lanternPartOrb: THREE.Group;

  private readonly mailboxFlap = new THREE.Group();
  private mailboxOpened = false;

  // Key interactive points in local coordinates (mounted at 60.0, 0, 8.4)
  private readonly mainDoorLocal = new THREE.Vector3(0.24, 1.32, 3.5);
  private readonly garageDoorLocal = new THREE.Vector3(-3.65, 1.25, 6.72);
  private readonly pedGateLocal = new THREE.Vector3(-12.2, 1.15, 3.5);
  private readonly driveGateLocal = new THREE.Vector3(-12.2, 1.15, 9.3);
  private readonly mailboxLocal = new THREE.Vector3(-12.68, 1.08, 6.05);
  private readonly intercomLocal = new THREE.Vector3(-12.68, 1.25, 1.15);
  private readonly lantern2Local = new THREE.Vector3(-7.8, 0.85, 0.25);
  private readonly extJunctionLocal = new THREE.Vector3(-1.8, 1.35, 6.08);

  // Outside spawn positions after exiting interior doors (verified clear of all colliders!)
  private readonly outsideMainLocal = new THREE.Vector3(-2.85, 0.0, 3.5);
  private readonly outsideGarageLocal = new THREE.Vector3(-5.15, 0.0, 6.72);
  private readonly outsideTrellisLocal = new THREE.Vector3(-0.9, 0.0, -5.05);

  private extCamDisabledSec = 0;
  private readonly extCamLedMat: THREE.MeshBasicMaterial;

  constructor(mats: MaterialLibrary, quality: QualityTier = 'medium') {
    this.group.name = 'mansion_exterior_system';
    this.quality = quality;
    this.texSet = createMansionTextures(quality);

    this.wallMat = new THREE.MeshStandardMaterial({
      color: this.texSet.ashlarWall ? '#ced0d3' : '#bfb49e',
      ...(this.texSet.ashlarWall ? { map: this.texSet.ashlarWall } : {}),
      ...(this.texSet.ashlarWallBump ? { bumpMap: this.texSet.ashlarWallBump, bumpScale: 0.036 } : {}),
      roughness: 0.90,
      metalness: 0.01,
    });
    // Desaturate/darken procedural purple kawara texture into architectural glazed dark slate-plum (~#474156)
    this.roofMat = new THREE.MeshStandardMaterial({
      color: this.texSet.slateRoof ? '#b4d599' : '#474156',
      ...(this.texSet.slateRoof ? { map: this.texSet.slateRoof } : {}),
      ...(this.texSet.slateRoofBump ? { bumpMap: this.texSet.slateRoofBump, bumpScale: 0.032 } : {}),
      roughness: 0.46,
      metalness: 0.14,
    });
    this.ridgeMat = new THREE.MeshStandardMaterial({ color: '#383444', roughness: 0.44, metalness: 0.16 });
    const whiteFasciaMat = new THREE.MeshStandardMaterial({ color: '#dcd7cd', roughness: 0.8 });
    this.trimMat = new THREE.MeshStandardMaterial({ color: '#5c3c24', roughness: 0.74 });
    this.stoneMat = new THREE.MeshStandardMaterial({ color: '#aea698', roughness: 0.90, metalness: 0.01 });
    const plinthStoneMat = new THREE.MeshStandardMaterial({ color: '#6c665d', roughness: 0.93, metalness: 0.01 });
    const splashPlinthMat = new THREE.MeshStandardMaterial({ color: '#433f39', roughness: 0.96, metalness: 0.02 });
    const baseStainMat = new THREE.MeshStandardMaterial({
      color: '#766f63',
      roughness: 0.96,
      metalness: 0.0,
      envMapIntensity: 0.14,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const dripStainMat = new THREE.MeshStandardMaterial({
      color: '#968f82',
      roughness: 0.95,
      metalness: 0.0,
      envMapIntensity: 0.14,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const mossStainMat = new THREE.MeshStandardMaterial({
      color: '#434a36',
      roughness: 0.98,
      metalness: 0.0,
      envMapIntensity: 0.10,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const corniceShadowMat = new THREE.MeshStandardMaterial({
      color: '#342f2a',
      roughness: 0.96,
      metalness: 0.02,
      envMapIntensity: 0.08,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const plaqueGraniteMat = new THREE.MeshStandardMaterial({
      color: '#36383c',
      roughness: 0.52,
      metalness: 0.18,
      envMapIntensity: 0.65,
    });
    const ironMat = new THREE.MeshStandardMaterial({
      color: '#2f363f',
      roughness: 0.32,
      metalness: 0.76,
      envMapIntensity: 1.55,
    });
    const bronzeMat = new THREE.MeshStandardMaterial({
      color: '#463930',
      roughness: 0.34,
      metalness: 0.74,
      envMapIntensity: 1.3,
    });
    const windowMullionMat = new THREE.MeshStandardMaterial({
      color: '#23201e',
      roughness: 0.28,
      metalness: 0.78,
      envMapIntensity: 1.4,
    });
    const brushedBronzeMat = new THREE.MeshStandardMaterial({
      color: '#8c7252',
      roughness: 0.28,
      metalness: 0.82,
      envMapIntensity: 1.45,
    });
    const brushedMetalMat = new THREE.MeshStandardMaterial({
      color: '#9c9487',
      roughness: 0.3,
      metalness: 0.82,
      envMapIntensity: 1.35,
    });
    const mailboxBodyMat = new THREE.MeshStandardMaterial({
      color: '#3a3430',
      roughness: 0.32,
      metalness: 0.78,
      envMapIntensity: 1.4,
    });
    const oakGateMat = new THREE.MeshStandardMaterial({ color: '#5a3b23', roughness: 0.68, metalness: 0.04 });
    const oakBattenMat = new THREE.MeshStandardMaterial({ color: '#452c19', roughness: 0.72, metalness: 0.05 });
    const oakRailMat = new THREE.MeshStandardMaterial({ color: '#6b472a', roughness: 0.66, metalness: 0.04 });
    const brassMat = new THREE.MeshStandardMaterial({
      color: '#b09359',
      roughness: 0.3,
      metalness: 0.82,
      envMapIntensity: 1.35,
    });
    const applyGlassFresnel = (
      mat: THREE.MeshPhysicalMaterial,
      opts: {
        cacheKey: string;
        f0: number;
        fresnelGain: number;
        baseRefl: number;
        ribbonStrength: number;
        sunHalo: number;
        sunGlint: number;
        alphaBoost: number;
      }
    ) => {
      mat.customProgramCacheKey = () => opts.cacheKey;
      mat.onBeforeCompile = (shader) => {
        shader.vertexShader = shader.vertexShader
          .replace(
            '#include <common>',
            `#include <common>
            varying vec3 vArchGlassWPos;
            varying vec3 vArchGlassWNorm;`
          )
          .replace(
            '#include <worldpos_vertex>',
            `#include <worldpos_vertex>
            {
              vec4 _agPos = vec4( transformed, 1.0 );
              vec3 _agNrm = objectNormal;
              #ifdef USE_BATCHING
                _agPos = batchingMatrix * _agPos;
                _agNrm = mat3( batchingMatrix ) * _agNrm;
              #endif
              #ifdef USE_INSTANCING
                _agPos = instanceMatrix * _agPos;
                _agNrm = mat3( instanceMatrix ) * _agNrm;
              #endif
              vArchGlassWPos = ( modelMatrix * _agPos ).xyz;
              vArchGlassWNorm = normalize( mat3( modelMatrix ) * _agNrm );
            }`
          );

        shader.fragmentShader = shader.fragmentShader
          .replace(
            '#include <common>',
            `#include <common>
            varying vec3 vArchGlassWPos;
            varying vec3 vArchGlassWNorm;`
          )
          .replace(
            '#include <opaque_fragment>',
            `{
              vec3 _agN = normalize( vArchGlassWNorm );
              if ( !gl_FrontFacing ) _agN = -_agN;
              vec3 _agV = normalize( cameraPosition - vArchGlassWPos );
              float _agNdotV = clamp( dot( _agN, _agV ), 0.0, 1.0 );
              // Schlick Fresnel tuned for crisp daylight architectural glazing
              float _agF0 = ${opts.f0.toFixed(3)};
              float _agSchlick = _agF0 + ( 1.0 - _agF0 ) * pow( 1.0 - _agNdotV, 4.2 );
              float _agFresnel = clamp( _agSchlick * ${opts.fresnelGain.toFixed(3)} + ${opts.baseRefl.toFixed(3)}, 0.0, 0.92 );

              vec3 _agR = reflect( -_agV, _agN );
              vec3 _agSunDir = normalize( vec3( -78.0, 38.0, 84.0 ) );

              // Linear-space sky / cloud / horizon / garden-bounce gradient
              vec3 _agZenith = vec3( 0.048, 0.195, 0.49 );
              vec3 _agSkyMid = vec3( 0.195, 0.47, 0.83 );
              vec3 _agHorizon = vec3( 0.72, 0.82, 0.93 );
              vec3 _agGroundNear = vec3( 0.22, 0.24, 0.19 );
              vec3 _agGround = vec3( 0.11, 0.16, 0.10 );

              float _agRy = _agR.y;
              vec3 _agEnvCol;
              if ( _agRy >= 0.0 ) {
                float _hBlend = smoothstep( 0.0, 0.26, _agRy );
                float _zBlend = smoothstep( 0.22, 0.85, _agRy );
                _agEnvCol = mix( _agHorizon, _agSkyMid, _hBlend );
                _agEnvCol = mix( _agEnvCol, _agZenith, _zBlend );
                float _cloudBand = smoothstep( 0.05, 0.20, _agRy ) * ( 1.0 - smoothstep( 0.28, 0.48, _agRy ) );
                float _cloudWave = 0.5 + 0.5 * sin( _agR.x * 5.0 + _agR.z * 3.6 + vArchGlassWPos.z * 0.52 );
                _agEnvCol = mix( _agEnvCol, vec3( 0.88, 0.92, 0.98 ), _cloudBand * smoothstep( 0.34, 0.80, _cloudWave ) * 0.55 );
              } else {
                float _gBlend = smoothstep( 0.0, 0.34, -_agRy );
                _agEnvCol = mix( _agHorizon * 0.68, _agGroundNear, smoothstep( 0.0, 0.12, -_agRy ) );
                _agEnvCol = mix( _agEnvCol, _agGround, _gBlend );
              }

              // Subtle diagonal sky-reflection glint ribbon so straight-on panes show depth
              float _diag = sin( ( vArchGlassWPos.z + vArchGlassWPos.y * 1.15 - vArchGlassWPos.x * 0.35 ) * 2.1 );
              float _ribbon = smoothstep( 0.50, 0.96, _diag ) * ${opts.ribbonStrength.toFixed(3)};
              _agEnvCol += vec3( 0.56, 0.74, 0.96 ) * _ribbon;

              // Crisp sun-horizon glint matching directional sun (-78, 38, 84)
              float _agSunDot = max( dot( _agR, _agSunDir ), 0.0 );
              float _agSunHalo = pow( _agSunDot, 16.0 ) * ${opts.sunHalo.toFixed(3)};
              float _agSunGlint = pow( _agSunDot, 128.0 ) * ${opts.sunGlint.toFixed(3)};
              vec3 _agSunCol = vec3( 1.0, 0.95, 0.82 ) * ( _agSunHalo + _agSunGlint );

              outgoingLight = mix( outgoingLight, _agEnvCol, _agFresnel ) + _agSunCol;
              diffuseColor.a = clamp( max( diffuseColor.a, _agFresnel * ${opts.alphaBoost.toFixed(3)} ) + _agSunGlint * 0.35, diffuseColor.a, 0.94 );
            }
            #include <opaque_fragment>`
          );
      };
      mat.needsUpdate = true;
    };
    this.glassMat = new THREE.MeshPhysicalMaterial({
      color: '#4c789e',
      roughness: 0.035,
      metalness: 0.24,
      clearcoat: 1.0,
      clearcoatRoughness: 0.02,
      reflectivity: 1.0,
      ior: 1.52,
      transparent: true,
      opacity: 0.48,
      envMapIntensity: 2.35,
      depthWrite: false,
    });
    applyGlassFresnel(this.glassMat, {
      cacheKey: 'mansion_arch_glass_fresnel_v1',
      f0: 0.08,
      fresnelGain: 1.05,
      baseRefl: 0.26,
      ribbonStrength: 0.16,
      sunHalo: 0.28,
      sunGlint: 1.25,
      alphaBoost: 0.92,
    });
    const balustradeGlassMat = new THREE.MeshPhysicalMaterial({
      color: '#7aa4c4',
      roughness: 0.055,
      metalness: 0.16,
      transparent: true,
      opacity: 0.30,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      envMapIntensity: 1.65,
      depthWrite: false,
    });
    applyGlassFresnel(balustradeGlassMat, {
      cacheKey: 'mansion_balustrade_glass_fresnel_v1',
      f0: 0.06,
      fresnelGain: 0.95,
      baseRefl: 0.17,
      ribbonStrength: 0.14,
      sunHalo: 0.20,
      sunGlint: 0.92,
      alphaBoost: 0.72,
    });
    const interiorShadowMat = new THREE.MeshStandardMaterial({
      color: '#1e2834',
      emissive: '#1d2632',
      emissiveIntensity: 0.24,
      roughness: 0.92,
      metalness: 0.0,
    });
    const interiorWallHintMat = new THREE.MeshStandardMaterial({
      color: '#4e4840',
      emissive: '#3e352b',
      emissiveIntensity: 0.28,
      roughness: 0.90,
      metalness: 0.0,
    });
    const interiorCeilingHintMat = new THREE.MeshStandardMaterial({
      color: '#7c7468',
      emissive: '#625648',
      emissiveIntensity: 0.34,
      roughness: 0.88,
      metalness: 0.0,
    });
    const curtainMat = new THREE.MeshStandardMaterial({
      color: '#aea290',
      emissive: '#584e40',
      emissiveIntensity: 0.26,
      roughness: 0.88,
      metalness: 0.0,
    });
    const curtainPleatMat = new THREE.MeshStandardMaterial({
      color: '#c8bcab',
      emissive: '#6c6050',
      emissiveIntensity: 0.30,
      roughness: 0.86,
      metalness: 0.0,
    });
    const lanternGlassMat = new THREE.MeshPhysicalMaterial({
      color: '#ede0c4',
      emissive: '#d6a45b',
      emissiveIntensity: 0.18,
      roughness: 0.38,
      metalness: 0.04,
      transparent: true,
      opacity: 0.54,
      clearcoat: 0.55,
      clearcoatRoughness: 0.28,
      depthWrite: false,
    });
    const lanternBulbMat = new THREE.MeshStandardMaterial({
      color: '#fff4d4',
      emissive: '#f0b860',
      emissiveIntensity: 0.65,
      roughness: 0.3,
      metalness: 0.0,
    });
    const warmWinMat = new THREE.MeshStandardMaterial({
      color: '#e8d4ac',
      emissive: '#c8984e',
      emissiveIntensity: 0.42,
      roughness: 0.52,
      metalness: 0.0,
    });
    const sedanGlassMat = new THREE.MeshPhysicalMaterial({
      color: '#172230',
      roughness: 0.06,
      metalness: 0.38,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      envMapIntensity: 1.5,
    });
    const shutterMat = new THREE.MeshStandardMaterial({ color: '#d5d8dc', roughness: 0.44, metalness: 0.38 });
    const sedanMat = new THREE.MeshStandardMaterial({ color: '#333e63', roughness: 0.22, metalness: 0.62 });

    const addBox = (
      w: number,
      h: number,
      d: number,
      mat: THREE.Material,
      x: number,
      y: number,
      z: number,
      collide = false,
      castShadow = true,
      subLayer?: string
    ): THREE.Mesh => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      m.position.set(x, y, z);
      m.castShadow = castShadow;
      m.receiveShadow = true;
      if (subLayer) m.userData.subLayer = subLayer;
      this.group.add(m);
      if (collide) {
        this.localColliders.push({
          minX: x - w * 0.5,
          maxX: x + w * 0.5,
          minY: Math.max(0, y - h * 0.5),
          maxY: y + h * 0.5,
          minZ: z - d * 0.5,
          maxZ: z + d * 0.5,
        });
      }
      return m;
    };

    const addHippedRoof = (
      w: number,
      d: number,
      h: number,
      cx: number,
      baseY: number,
      cz: number,
      ridgeLenRatio = 0.46
    ) => {
      addBox(w + 0.72, 0.12, d + 0.72, whiteFasciaMat, cx, baseY - 0.02, cz, false);
      addBox(w + 0.82, 0.08, d + 0.82, this.ridgeMat, cx, baseY + 0.04, cz, false);

      const cone = new THREE.Mesh(new THREE.ConeGeometry(1, h, 4), this.roofMat);
      cone.rotation.y = Math.PI * 0.25;
      const diagFactor = Math.SQRT1_2 * 2;
      cone.scale.set(((w + 0.76) * diagFactor) * 0.5, 1.0, ((d + 0.76) * diagFactor) * 0.5);
      cone.position.set(cx, baseY + h * 0.5 + 0.04, cz);
      cone.castShadow = true;
      cone.receiveShadow = true;
      this.group.add(cone);

      const rSpan = Math.max(0.6, Math.abs(w - d) * ridgeLenRatio + Math.min(w, d) * 0.18);
      if (w >= d) {
        addBox(rSpan, 0.2, 0.22, this.ridgeMat, cx, baseY + h * 0.96, cz, false);
        addBox(0.14, 0.28, 0.28, this.ridgeMat, cx - rSpan * 0.5, baseY + h * 0.98, cz, false);
        addBox(0.14, 0.28, 0.28, this.ridgeMat, cx + rSpan * 0.5, baseY + h * 0.98, cz, false);
      } else {
        addBox(0.22, 0.2, rSpan, this.ridgeMat, cx, baseY + h * 0.96, cz, false);
        addBox(0.28, 0.28, 0.14, this.ridgeMat, cx, baseY + h * 0.98, cz - rSpan * 0.5, false);
        addBox(0.28, 0.28, 0.14, this.ridgeMat, cx, baseY + h * 0.98, cz + rSpan * 0.5, false);
      }
    };

    const addGablePediment = (
      cx: number,
      baseY: number,
      cz: number,
      w: number,
      h: number,
      d: number,
      rotY = -Math.PI * 0.5
    ) => {
      const gg = new THREE.Group();
      gg.position.set(cx, baseY, cz);
      gg.rotation.y = rotY;

      const shape = new THREE.Shape();
      shape.moveTo(-w * 0.5, 0);
      shape.lineTo(w * 0.5, 0);
      shape.lineTo(0, h);
      shape.closePath();
      const geo = new THREE.ExtrudeGeometry(shape, { depth: d, bevelEnabled: false });
      geo.translate(0, 0, -d * 0.5);
      const wall = new THREE.Mesh(geo, this.wallMat);
      wall.castShadow = true;
      gg.add(wall);

      const slopeLen = Math.hypot(w * 0.5 + 0.35, h);
      const slopeAng = Math.atan2(h, w * 0.5 + 0.35);
      for (const side of [-1, 1] as const) {
        const panel = new THREE.Mesh(new THREE.BoxGeometry(slopeLen, 0.12, d + 0.55), this.roofMat);
        panel.position.set(side * (w * 0.25 + 0.08), h * 0.5 + 0.04, 0.12);
        panel.rotation.z = -side * slopeAng;
        panel.castShadow = true;
        gg.add(panel);

        const trim = new THREE.Mesh(new THREE.BoxGeometry(slopeLen + 0.06, 0.07, d + 0.6), whiteFasciaMat);
        trim.position.set(side * (w * 0.25 + 0.08), h * 0.5 - 0.02, 0.12);
        trim.rotation.z = -side * slopeAng;
        gg.add(trim);
      }
      const cap = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.18, d + 0.64), this.ridgeMat);
      cap.position.set(0, h + 0.08, 0.12);
      gg.add(cap);

      this.group.add(gg);
    };

    const addMultiPaneWindow = (
      wx: number,
      wy: number,
      wz: number,
      ww: number,
      wh: number,
      rotY = 0,
      panesX = 2,
      panesY = 2,
      hasPlanter = false
    ) => {
      const wg = new THREE.Group();
      wg.position.set(wx, wy, wz);
      wg.rotation.y = rotY;

      // 4-sided perimeter outer casing + projecting limestone lintel & drip sill
      const frameT = 0.1;
      const topCasing = new THREE.Mesh(new THREE.BoxGeometry(ww + frameT * 2, frameT, 0.12), whiteFasciaMat);
      topCasing.position.set(0, wh * 0.5 + frameT * 0.5, 0.028);
      const botCasing = new THREE.Mesh(new THREE.BoxGeometry(ww + frameT * 2, 0.055, 0.12), whiteFasciaMat);
      botCasing.position.set(0, -wh * 0.5 - 0.025, 0.028);
      const leftCasing = new THREE.Mesh(new THREE.BoxGeometry(frameT, wh + 0.02, 0.12), whiteFasciaMat);
      leftCasing.position.set(-ww * 0.5 - frameT * 0.5, 0, 0.028);
      const rightCasing = new THREE.Mesh(new THREE.BoxGeometry(frameT, wh + 0.02, 0.12), whiteFasciaMat);
      rightCasing.position.set(ww * 0.5 + frameT * 0.5, 0, 0.028);
      const lintel = new THREE.Mesh(new THREE.BoxGeometry(ww + 0.32, 0.085, 0.17), this.stoneMat);
      lintel.position.set(0, wh * 0.5 + frameT + 0.035, 0.045);
      lintel.castShadow = true;
      const sill = new THREE.Mesh(new THREE.BoxGeometry(ww + 0.32, 0.085, 0.23), this.stoneMat);
      sill.position.set(0, -wh * 0.5 - 0.065, 0.07);
      sill.castShadow = true;
      wg.add(topCasing, botCasing, leftCasing, rightCasing, lintel, sill);

      // Deep warm interior shadow backing behind glass
      const interiorBack = new THREE.Mesh(new THREE.BoxGeometry(ww, wh, 0.03), interiorShadowMat);
      interiorBack.position.set(0, 0, 0.015);
      interiorBack.userData.__skipAnimeOutline = true;
      wg.add(interiorBack);

      // Subtle interior room ceiling & backlit rear-wall hints behind the sheer drapes
      const ceilH = wh * 0.28;
      const interiorCeilingHint = new THREE.Mesh(
        new THREE.BoxGeometry(ww - 0.06, ceilH, 0.008),
        interiorCeilingHintMat
      );
      interiorCeilingHint.position.set(0, wh * 0.5 - ceilH * 0.5 - 0.02, 0.034);
      interiorCeilingHint.userData.__skipAnimeOutline = true;
      const wallHintH = wh * 0.44;
      const interiorWallHint = new THREE.Mesh(
        new THREE.BoxGeometry(ww * 0.58, wallHintH, 0.008),
        interiorWallHintMat
      );
      interiorWallHint.position.set(ww * 0.04, -wh * 0.08, 0.033);
      interiorWallHint.userData.__skipAnimeOutline = true;
      wg.add(interiorCeilingHint, interiorWallHint);

      // Shaded linen sheer curtain accents tucked inside left & right edges so central glass reads deep & reflective
      const drapeW = ww * 0.16;
      for (const side of [-1, 1] as const) {
        const drape = new THREE.Mesh(new THREE.BoxGeometry(drapeW, wh - 0.04, 0.010), curtainMat);
        drape.position.set(side * (ww * 0.5 - drapeW * 0.5 - 0.01), 0, 0.044);
        drape.userData.__skipAnimeOutline = true;
        const outerPleat = new THREE.Mesh(new THREE.BoxGeometry(drapeW * 0.28, wh - 0.05, 0.012), curtainPleatMat);
        outerPleat.position.set(side * (ww * 0.5 - drapeW * 0.34), 0, 0.050);
        outerPleat.userData.__skipAnimeOutline = true;
        const innerPleat = new THREE.Mesh(new THREE.BoxGeometry(drapeW * 0.30, wh - 0.06, 0.012), curtainPleatMat);
        innerPleat.position.set(side * (ww * 0.5 - drapeW * 0.78), 0, 0.051);
        innerPleat.userData.__skipAnimeOutline = true;
        wg.add(drape, outerPleat, innerPleat);
      }
      // Subtle valance band across upper window edge
      const valance = new THREE.Mesh(new THREE.BoxGeometry(ww - 0.04, wh * 0.075, 0.008), curtainMat);
      valance.position.set(0, wh * 0.5 - wh * 0.045, 0.048);
      valance.userData.__skipAnimeOutline = true;
      wg.add(valance);

      // Low-roughness reflective slate-navy architectural glazing
      const glass = new THREE.Mesh(new THREE.BoxGeometry(ww - 0.01, wh - 0.01, 0.012), this.glassMat);
      glass.position.set(0, 0, 0.066);
      glass.userData.__skipAnimeOutline = true;
      wg.add(glass);

      // Crisp dark charcoal-bronze sash frame & muntin grid for sharp reflection contrast
      const sashT = 0.038;
      const sashTop = new THREE.Mesh(new THREE.BoxGeometry(ww, sashT, 0.032), windowMullionMat);
      sashTop.position.set(0, wh * 0.5 - sashT * 0.5, 0.078);
      const sashBot = new THREE.Mesh(new THREE.BoxGeometry(ww, sashT, 0.032), windowMullionMat);
      sashBot.position.set(0, -wh * 0.5 + sashT * 0.5, 0.078);
      const sashL = new THREE.Mesh(new THREE.BoxGeometry(sashT, wh, 0.032), windowMullionMat);
      sashL.position.set(-ww * 0.5 + sashT * 0.5, 0, 0.078);
      const sashR = new THREE.Mesh(new THREE.BoxGeometry(sashT, wh, 0.032), windowMullionMat);
      sashR.position.set(ww * 0.5 - sashT * 0.5, 0, 0.078);
      for (const s of [sashTop, sashBot, sashL, sashR]) s.userData.__skipAnimeOutline = true;
      wg.add(sashTop, sashBot, sashL, sashR);

      for (let ix = 1; ix < panesX; ix++) {
        const mx = -ww * 0.5 + (ww * ix) / panesX;
        const bar = new THREE.Mesh(new THREE.BoxGeometry(0.036, wh - 0.02, 0.030), windowMullionMat);
        bar.position.set(mx, 0, 0.078);
        bar.userData.__skipAnimeOutline = true;
        wg.add(bar);
      }
      for (let iy = 1; iy < panesY; iy++) {
        const my = -wh * 0.5 + (wh * iy) / panesY;
        const bar = new THREE.Mesh(new THREE.BoxGeometry(ww - 0.02, 0.034, 0.030), windowMullionMat);
        bar.position.set(0, my, 0.078);
        bar.userData.__skipAnimeOutline = true;
        wg.add(bar);
      }

      if (hasPlanter) {
        const box = new THREE.Mesh(new THREE.BoxGeometry(ww * 0.85, 0.18, 0.22), this.trimMat);
        box.position.set(0, -wh * 0.5 - 0.16, 0.14);
        wg.add(box);
        const leafMat = mats.botanicalFoliage('bush', 'mid');
        const petalColors = ['#f472b6', '#fb923c', '#facc15', '#f87171'];
        const miniClusterGeo = createBotanicalLeafClusterGeometry();
        for (let f = -2; f <= 2; f++) {
          const sprig = new THREE.Mesh(miniClusterGeo, leafMat);
          sprig.scale.set(0.22, 0.19, 0.20);
          sprig.position.set(f * (ww * 0.16), -wh * 0.5 - 0.03, 0.16);
          sprig.rotation.y = f * 1.15;
          sprig.userData.__skipAnimeOutline = true;
          wg.add(sprig);
          const flw = new THREE.Mesh(
            new THREE.SphereGeometry(0.036, 7, 6),
            mats.toon(petalColors[(f + 4) % petalColors.length], `wf_${f}`)
          );
          flw.position.set(f * (ww * 0.16) + 0.03 * Math.sin(f * 2.1), -wh * 0.5 + 0.05, 0.19);
          flw.userData.__skipAnimeOutline = true;
          wg.add(flw);
        }
      }
      this.group.add(wg);
    };

    // =========================================================================
    // 1. COMPOUND LAWN, CENTRAL MARBLE WALK & RIGHT-WING DRIVEWAY APRON
    // =========================================================================
    // Mottled olive-sage Japanese garden turf with moss mounds, sunlit clover patches & fine gravel flecks
    let lawnTex: THREE.CanvasTexture | null = null;
    let lawnBumpTex: THREE.CanvasTexture | null = null;
    if (typeof document !== 'undefined') {
      const lw = 512;
      const lc = document.createElement('canvas');
      lc.width = lw;
      lc.height = lw;
      const lctx = lc.getContext('2d');
      const bc = document.createElement('canvas');
      bc.width = lw;
      bc.height = lw;
      const bctx = bc.getContext('2d');
      if (lctx && bctx) {
        lctx.fillStyle = '#4f653b';
        lctx.fillRect(0, 0, lw, lw);
        bctx.fillStyle = '#808080';
        bctx.fillRect(0, 0, lw, lw);

        let seed = 4459;
        const rand = () => {
          seed = (seed * 1664525 + 1013904223) >>> 0;
          return seed / 4294967296;
        };

        const stampWrapped = (
          ctx: CanvasRenderingContext2D,
          cx: number,
          cy: number,
          rad: number,
          drawFn: (ox: number, oy: number) => void
        ) => {
          const xs = cx < rad ? [0, lw] : cx > lw - rad ? [0, -lw] : [0];
          const ys = cy < rad ? [0, lw] : cy > lw - rad ? [0, -lw] : [0];
          for (const dx of xs) {
            for (const dy of ys) {
              drawFn(cx + dx, cy + dy);
            }
          }
        };

        // Soft organic moss, dappled sunlit turf & warm clover patches (wrapped for zero seams)
        for (let i = 0; i < 64; i++) {
          const cx = rand() * lw;
          const cy = rand() * lw;
          const rad = 28 + rand() * 72;
          const kind = rand();
          const rgba =
            kind < 0.36
              ? 'rgba(54,73,39,' + (0.28 + rand() * 0.24).toFixed(2) + ')' // deep shaded moss
              : kind < 0.72
                ? 'rgba(104,122,68,' + (0.22 + rand() * 0.22).toFixed(2) + ')' // sunlit olive-sage turf
                : kind < 0.90
                  ? 'rgba(84,104,54,' + (0.22 + rand() * 0.18).toFixed(2) + ')' // lush mid moss
                  : 'rgba(116,112,84,' + (0.18 + rand() * 0.16).toFixed(2) + ')'; // damp soil / warm dry tuft
          const bumpRgba =
            kind < 0.36 ? 'rgba(155,155,155,0.22)' : kind < 0.90 ? 'rgba(115,115,115,0.16)' : 'rgba(92,92,92,0.24)';

          stampWrapped(lctx, cx, cy, rad, (ox, oy) => {
            const g = lctx.createRadialGradient(ox, oy, rad * 0.1, ox, oy, rad);
            g.addColorStop(0, rgba);
            g.addColorStop(1, 'rgba(79,101,59,0)');
            lctx.fillStyle = g;
            lctx.beginPath();
            lctx.arc(ox, oy, rad, 0, Math.PI * 2);
            lctx.fill();
          });
          stampWrapped(bctx, cx, cy, rad, (ox, oy) => {
            const gb = bctx.createRadialGradient(ox, oy, rad * 0.1, ox, oy, rad);
            gb.addColorStop(0, bumpRgba);
            gb.addColorStop(1, 'rgba(128,128,128,0)');
            bctx.fillStyle = gb;
            bctx.beginPath();
            bctx.arc(ox, oy, rad, 0, Math.PI * 2);
            bctx.fill();
          });
        }

        // Subtle curved grass blade micro-strokes across moss/turf
        for (let i = 0; i < 6200; i++) {
          const x = rand() * lw;
          const y = rand() * lw;
          const len = 3 + rand() * 6;
          const ang = -Math.PI * 0.5 + (rand() - 0.5) * 1.1;
          const t = rand();
          const r = Math.round(64 + t * 44);
          const g = Math.round(82 + t * 48);
          const b = Math.round(45 + t * 28);
          lctx.strokeStyle = `rgba(${r},${g},${b},${(0.32 + rand() * 0.30).toFixed(2)})`;
          lctx.lineWidth = 0.8 + rand() * 0.9;
          lctx.beginPath();
          lctx.moveTo(x, y);
          lctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
          lctx.stroke();

          const bv = Math.round(108 + t * 52);
          bctx.fillStyle = `rgba(${bv},${bv},${bv},0.35)`;
          bctx.fillRect(x, y, 2, 2);
        }

        // Natural clustered fine granite/limestone gravel speckles & tiny garden pebbles
        for (let c = 0; c < 18; c++) {
          const gx = rand() * lw;
          const gy = rand() * lw;
          const clusterR = 14 + rand() * 34;
          const count = 18 + Math.floor(rand() * 26);
          for (let p = 0; p < count; p++) {
            const ang = rand() * Math.PI * 2;
            const dist = rand() * clusterR;
            const px = (gx + Math.cos(ang) * dist + lw) % lw;
            const py = (gy + Math.sin(ang) * dist + lw) % lw;
            const pr = 0.8 + rand() * 2.1;
            const tone = 118 + Math.floor(rand() * 58);
            const warm = Math.floor(rand() * 14);
            lctx.fillStyle = `rgba(${tone + warm},${tone + Math.floor(warm * 0.7)},${tone - 8},${(0.36 + rand() * 0.38).toFixed(2)})`;
            lctx.beginPath();
            lctx.ellipse(px, py, pr, pr * (0.65 + rand() * 0.4), rand() * Math.PI, 0, Math.PI * 2);
            lctx.fill();

            bctx.fillStyle = 'rgba(205,205,205,0.55)';
            bctx.beginPath();
            bctx.arc(px, py, pr, 0, Math.PI * 2);
            bctx.fill();
          }
        }

        lawnTex = new THREE.CanvasTexture(lc);
        lawnTex.colorSpace = THREE.SRGBColorSpace;
        lawnTex.wrapS = THREE.RepeatWrapping;
        lawnTex.wrapT = THREE.RepeatWrapping;
        lawnTex.repeat.set(4, 3);
        lawnTex.anisotropy = 8;
        lawnTex.needsUpdate = true;
        this.extraTextures.push(lawnTex);

        lawnBumpTex = new THREE.CanvasTexture(bc);
        lawnBumpTex.wrapS = THREE.RepeatWrapping;
        lawnBumpTex.wrapT = THREE.RepeatWrapping;
        lawnBumpTex.repeat.set(4, 3);
        lawnBumpTex.anisotropy = 4;
        lawnBumpTex.needsUpdate = true;
        this.extraTextures.push(lawnBumpTex);
      }
    }
    const grassMat = new THREE.MeshStandardMaterial({
      color: lawnTex ? '#ffffff' : '#4f653b',
      ...(lawnTex ? { map: lawnTex } : {}),
      ...(lawnBumpTex ? { bumpMap: lawnBumpTex, bumpScale: 0.024 } : {}),
      roughness: 0.96,
      metalness: 0.0,
      envMapIntensity: 0.12,
    });
    const paverMat = new THREE.MeshStandardMaterial({
      color: this.texSet.courtyardPaver ? '#ffffff' : '#d8d0c0',
      ...(this.texSet.courtyardPaver ? { map: this.texSet.courtyardPaver } : {}),
      roughness: 0.86,
    });
    const gravelMat = new THREE.MeshStandardMaterial({ color: '#ddd4c4', roughness: 0.94 });

    // Full manicured compound turf covering x: -12.2 .. +12.4 (24.6 m), z: -6.2 .. +12.2 (18.4 m)
    const mansionLawn = addBox(24.6, 0.08, 18.4, grassMat, 0.1, 0.04, 3.0, false, false);
    mansionLawn.name = 'mansionLawn';
    // Street-side paved entry apron right outside Main Gate (-13.2 .. -12.2)
    addBox(1.4, 0.06, 5.2, paverMat, -12.9, 0.04, 3.5, false, false);
    addBox(1.4, 0.06, 4.4, paverMat, -12.9, 0.04, 9.2, false, false);
    // Grand Courtyard Stone Walk from Main Gate (-12.2, 3.5) straight up to Portico (-2.2, 3.5)
    addBox(10.6, 0.05, 2.75, paverMat, -7.0, 0.065, 3.5, false, false);
    // Driveway Cobble Apron from Driveway Gate (-12.2, 9.2) straight to Garage Shutter (-3.8, 9.2)
    addBox(8.6, 0.05, 4.4, paverMat, -8.0, 0.065, 9.2, false, false);
    // Side garden path linking Main Walk to Garage Side Door (-5.15, 6.75) & Koi Pond Garden
    addBox(1.6, 0.045, 3.2, gravelMat, -5.0, 0.062, 5.8, false, false);
    for (const [sx, sz, w, d] of [
      [-7.8, 1.4, 0.65, 0.5],
      [-7.8, 0.25, 0.72, 0.58],
      [-9.2, -1.0, 0.65, 0.5],
      [-9.2, -2.5, 0.65, 0.5],
      [-4.2, -1.2, 0.65, 0.5],
      [-2.5, -2.6, 0.65, 0.5],
      [-0.9, -4.6, 0.85, 0.68],
    ]) {
      addBox(w, 0.04, d, gravelMat, sx, 0.065, sz, false, false);
    }

    // =========================================================================
    // 2. MAIN 2-STOREY PURPLE-ROOFED VILLA (x: +0.2 .. +11.6, z: -4.2 .. +10.8)
    // =========================================================================
    const mW = 11.4; // depth along X
    const mD = 15.0; // width along Z (facing -X street)
    const mCX = 5.9; // +0.2 .. +11.6
    const mCZ = 3.3; // -4.2 .. +10.8
    const plinthH = 0.38;
    const f1H = 3.1;
    const f2H = 2.95;

    addBox(mW + 0.28, plinthH, mD + 0.28, plinthStoneMat, mCX, plinthH * 0.5, mCZ, false);
    addBox(mW + 0.34, 0.09, mD + 0.34, mossStainMat, mCX, 0.085, mCZ, false, false).userData.__skipAnimeOutline = true;
    addBox(mW, f1H, mD, this.wallMat, mCX, plinthH + f1H * 0.5, mCZ, true);

    // 1F Timber Mid-Belt Fascia & Ashlar Corner Quoins
    addBox(mW + 0.16, 0.18, mD + 0.16, whiteFasciaMat, mCX, plinthH + f1H, mCZ, false);
    addBox(mW + 0.18, 0.08, mD + 0.18, this.trimMat, mCX, plinthH + 0.04, mCZ, false);
    for (const qx of [0.2, 11.6]) {
      for (const qz of [-4.2, 10.8]) {
        for (let row = 0; row < 4; row++) {
          addBox(0.32, 0.52, 0.32, this.stoneMat, qx, 0.72 + row * 0.72, qz, false);
        }
      }
    }

    // Layered 1F Purple Glazed Eave Skirt Roof
    addHippedRoof(mW + 0.2, mD + 0.2, 0.92, mCX, plinthH + f1H + 0.02, mCZ, 0.54);

    // Recessed Upper 2F Storey (x: +1.0 .. +10.8, z: -3.4 .. +9.8)
    const uW = 9.8;
    const uD = 13.2;
    const uCX = 5.9;
    const uCZ = 3.2;
    const uBaseY = plinthH + f1H;
    addBox(uW, f2H, uD, this.wallMat, uCX, uBaseY + f2H * 0.5, uCZ, true);
    for (const qx of [uCX - uW * 0.5, uCX + uW * 0.5]) {
      for (const qz of [uCZ - uD * 0.5, uCZ + uD * 0.5]) {
        addBox(0.24, f2H, 0.24, whiteFasciaMat, qx, uBaseY + f2H * 0.5, qz, false);
      }
    }

    // Grand Main Purple Irimoya/Hipped 2F Roof + Dramatic Front Center Dormer Gable!
    addHippedRoof(uW + 0.25, uD + 0.25, 2.35, uCX, uBaseY + f2H, uCZ, 0.52);
    // Projecting Front Dormer Gable Wing facing -X over Entrance Portico (z: +1.7..+5.3)
    addBox(2.3, 2.75, 3.65, this.wallMat, 0.85, uBaseY + 1.38, 3.5, false);
    addGablePediment(0.65, uBaseY + 2.75, 3.5, 3.75, 1.35, 2.55, -Math.PI * 0.5);

    // Tall Plastered Stone Chimney on Rear-Left Roof Slope
    addBox(0.88, 2.65, 0.88, this.stoneMat, 8.2, uBaseY + f2H + 0.95, -0.8, false);
    addBox(1.06, 0.16, 1.06, this.ridgeMat, 8.2, uBaseY + f2H + 2.32, -0.8, false);
    addBox(0.7, 0.24, 0.7, plinthStoneMat, 8.2, uBaseY + f2H + 2.48, -0.8, false);

    // =========================================================================
    // 3. GRAND ENTRANCE PORTICO (x: -2.2 .. +0.2, z: +3.5) + MAHOGANY DOUBLE DOORS
    // =========================================================================
    // 3-Tier Wide Marble Entrance Steps (facing -X street)
    addBox(2.15, 0.12, 3.8, this.stoneMat, -1.12, 0.06, 3.5, false);
    addBox(1.82, 0.14, 3.5, this.stoneMat, -0.95, 0.18, 3.5, false);
    addBox(1.48, 0.16, 3.2, this.stoneMat, -0.78, 0.30, 3.5, false);

    // Twin Classical Tapered Pillars flanking the Portico
    for (const pz of [2.15, 4.85]) {
      addBox(0.44, 0.28, 0.44, this.stoneMat, -1.35, 0.52, pz, false);
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 2.55, 14), whiteFasciaMat);
      col.position.set(-1.35, 1.94, pz);
      col.castShadow = true;
      this.group.add(col);
      addBox(0.42, 0.16, 0.42, whiteFasciaMat, -1.35, 3.24, pz, false);
    }
    // Portico Cornice Slab & Purple-Tiled Triangular Gable Roof facing -X!
    addBox(1.75, 0.2, 3.65, whiteFasciaMat, -0.75, 3.38, 3.5, false);
    addGablePediment(-0.75, 3.48, 3.5, 3.55, 1.15, 1.75, -Math.PI * 0.5);

    // Carved Mahogany Double Doors + Sidelights + Brass Hardware + Porch Coach Lanterns
    addBox(0.14, 2.45, 1.95, whiteFasciaMat, 0.19, 1.56, 3.5, false);
    addBox(0.12, 2.28, 1.62, this.trimMat, 0.16, 1.48, 3.5, false);
    for (const sz of [3.12, 3.88]) {
      const sideBack = addBox(0.008, 0.92, 0.44, interiorShadowMat, 0.098, 1.68, sz, false, false);
      sideBack.userData.__skipAnimeOutline = true;
      const sideCeilHint = addBox(0.006, 0.24, 0.4, interiorCeilingHintMat, 0.091, 2.0, sz, false, false);
      sideCeilHint.userData.__skipAnimeOutline = true;
      const sideWallHint = addBox(0.006, 0.36, 0.24, interiorWallHintMat, 0.091, 1.62, sz + (sz < 3.5 ? 0.04 : -0.04), false, false);
      sideWallHint.userData.__skipAnimeOutline = true;
      const sideCurtain = addBox(0.008, 0.88, 0.16, curtainMat, 0.084, 1.68, sz + (sz < 3.5 ? -0.13 : 0.13), false, false);
      sideCurtain.userData.__skipAnimeOutline = true;
      const sidePleat = addBox(0.006, 0.86, 0.055, curtainPleatMat, 0.079, 1.68, sz + (sz < 3.5 ? -0.09 : 0.09), false, false);
      sidePleat.userData.__skipAnimeOutline = true;
      const sideGlass = addBox(0.008, 0.92, 0.44, this.glassMat, 0.071, 1.68, sz, false, false);
      sideGlass.userData.__skipAnimeOutline = true;
      const sideFrame = addBox(0.018, 0.036, 0.44, windowMullionMat, 0.064, 1.68, sz, false, false);
      sideFrame.userData.__skipAnimeOutline = true;
    }
    addBox(0.08, 0.24, 0.06, brassMat, 0.07, 1.25, 3.38, false);
    addBox(0.08, 0.24, 0.06, brassMat, 0.07, 1.25, 3.62, false);
    for (const sz of [2.42, 4.58]) {
      addBox(0.14, 0.04, 0.14, bronzeMat, 0.07, 2.20, sz, false);
      addBox(0.12, 0.035, 0.12, bronzeMat, 0.07, 1.90, sz, false);
      const pBulb = new THREE.Mesh(new THREE.SphereGeometry(0.026, 8, 6), lanternBulbMat);
      pBulb.position.set(0.055, 2.04, sz);
      pBulb.userData.__skipAnimeOutline = true;
      this.group.add(pBulb);
      const pGlass = addBox(0.095, 0.23, 0.095, lanternGlassMat, 0.055, 2.05, sz, false, false);
      pGlass.userData.__skipAnimeOutline = true;
      for (const ox of [-0.048, 0.048]) {
        for (const oz of [-0.048, 0.048]) {
          const pPost = addBox(0.012, 0.25, 0.012, bronzeMat, 0.055 + ox, 2.05, sz + oz, false, false);
          pPost.userData.__skipAnimeOutline = true;
        }
      }
      const pCrossX = addBox(0.104, 0.010, 0.010, bronzeMat, 0.055, 2.05, sz - 0.049, false, false);
      const pCrossX2 = addBox(0.104, 0.010, 0.010, bronzeMat, 0.055, 2.05, sz + 0.049, false, false);
      const pCrossZ = addBox(0.010, 0.010, 0.104, bronzeMat, 0.006, 2.05, sz, false, false);
      for (const c of [pCrossX, pCrossX2, pCrossZ]) c.userData.__skipAnimeOutline = true;
    }

    // =========================================================================
    // 4. 2F WRAPAROUND BALCONY TERRACE WITH TRANSLUCENT GLASS BALUSTRADE
    // =========================================================================
    // Left-Front Terrace overlooking Koi Pond & Gazebo (x: -1.1 .. +1.0, z: -3.6 .. +1.6)
    addBox(2.05, 0.22, 5.2, whiteFasciaMat, -0.05, 3.55, -1.0, false);
    addBox(1.95, 0.06, 5.1, this.stoneMat, -0.05, 3.68, -1.0, false);
    addBox(0.09, 0.06, 5.16, ironMat, -1.04, 4.62, -1.0, false);
    addBox(2.0, 0.06, 0.09, ironMat, -0.05, 4.62, -3.56, false);
    const glassBalFront = addBox(0.04, 0.78, 5.08, balustradeGlassMat, -1.04, 4.16, -1.0, false, false);
    glassBalFront.userData.__skipAnimeOutline = true;
    const glassBalNorth = addBox(1.92, 0.78, 0.04, balustradeGlassMat, -0.05, 4.16, -3.56, false, false);
    glassBalNorth.userData.__skipAnimeOutline = true;
    for (let pz = -3.5; pz <= 1.5; pz += 0.98) {
      addBox(0.06, 0.95, 0.06, ironMat, -1.04, 4.14, pz, false);
    }
    addBox(0.06, 0.95, 0.06, ironMat, -0.05, 4.14, -3.56, false);

    // 2F Balcony French Double Glass Doors (deep reflective glazing + crisp dark mullions)
    addBox(0.12, 2.18, 2.05, whiteFasciaMat, 0.98, 4.78, -1.0, false);
    for (const fz of [-1.45, -0.55]) {
      const fBack = addBox(0.04, 1.96, 0.84, interiorShadowMat, 0.97, 4.76, fz, false, false);
      fBack.userData.__skipAnimeOutline = true;
      const fCeilHint = addBox(0.008, 0.44, 0.78, interiorCeilingHintMat, 0.946, 5.48, fz, false, false);
      fCeilHint.userData.__skipAnimeOutline = true;
      const fWallHint = addBox(0.008, 0.72, 0.42, interiorWallHintMat, 0.946, 4.62, fz + (fz < -1.0 ? 0.1 : -0.1), false, false);
      fWallHint.userData.__skipAnimeOutline = true;
      const fCurtain = addBox(0.012, 1.90, 0.16, curtainMat, 0.934, 4.76, fz + (fz < -1.0 ? -0.32 : 0.32), false, false);
      fCurtain.userData.__skipAnimeOutline = true;
      const fPleat = addBox(0.010, 1.86, 0.06, curtainPleatMat, 0.926, 4.76, fz + (fz < -1.0 ? -0.27 : 0.27), false, false);
      fPleat.userData.__skipAnimeOutline = true;
      const fGlass = addBox(0.012, 1.96, 0.84, this.glassMat, 0.912, 4.76, fz, false, false);
      fGlass.userData.__skipAnimeOutline = true;
      // Full perimeter sash frame + crisp cross muntins for sharp contrast behind glass balustrade
      const fSashTop = addBox(0.032, 0.04, 0.84, windowMullionMat, 0.898, 5.72, fz, false, false);
      const fSashBot = addBox(0.032, 0.04, 0.84, windowMullionMat, 0.898, 3.80, fz, false, false);
      const fSashL = addBox(0.032, 1.96, 0.04, windowMullionMat, 0.898, 4.76, fz - 0.40, false, false);
      const fSashR = addBox(0.032, 1.96, 0.04, windowMullionMat, 0.898, 4.76, fz + 0.40, false, false);
      const fMid = addBox(0.032, 0.036, 0.84, windowMullionMat, 0.898, 4.76, fz, false, false);
      const fMidTop = addBox(0.030, 0.032, 0.84, windowMullionMat, 0.898, 5.24, fz, false, false);
      const fMidBot = addBox(0.030, 0.032, 0.84, windowMullionMat, 0.898, 4.28, fz, false, false);
      const fVert = addBox(0.030, 1.96, 0.032, windowMullionMat, 0.898, 4.76, fz, false, false);
      for (const m of [fSashTop, fSashBot, fSashL, fSashR, fMid, fMidTop, fMidBot, fVert]) {
        m.userData.__skipAnimeOutline = true;
      }
    }

    // Tall Multi-Pane Blue-Glass Windows across 1F & 2F Facades (with 1F flower planters!)
    addMultiPaneWindow(0.17, 1.82, -1.35, 2.55, 1.55, -Math.PI * 0.5, 3, 2, true);
    addMultiPaneWindow(0.17, 1.82, 7.2, 2.15, 1.55, -Math.PI * 0.5, 3, 2, true);
    addMultiPaneWindow(-0.32, 4.95, 3.5, 2.1, 1.55, -Math.PI * 0.5, 3, 2); // 2F Center Atrium Dormer Window
    addMultiPaneWindow(0.97, 4.86, 7.45, 2.0, 1.45, -Math.PI * 0.5, 3, 2); // 2F Guest Room Front Window
    // North Garden Facade (z = -4.2)
    addMultiPaneWindow(3.2, 1.82, -4.23, 2.3, 1.5, Math.PI, 3, 2, true);
    addMultiPaneWindow(8.4, 1.82, -4.23, 2.3, 1.5, Math.PI, 3, 2, true);
    addMultiPaneWindow(3.4, 4.86, -3.42, 2.1, 1.45, Math.PI, 3, 2);
    addMultiPaneWindow(8.4, 4.86, -3.42, 2.1, 1.45, Math.PI, 3, 2);
    // East Rear Facade (x = 11.6)
    addMultiPaneWindow(11.63, 1.82, -0.8, 2.2, 1.5, Math.PI * 0.5, 3, 2);
    addMultiPaneWindow(11.63, 1.82, 3.5, 2.4, 1.5, Math.PI * 0.5, 3, 2);
    addMultiPaneWindow(11.63, 1.82, 7.6, 2.2, 1.5, Math.PI * 0.5, 3, 2);
    addMultiPaneWindow(10.82, 4.86, 0.2, 2.1, 1.45, Math.PI * 0.5, 3, 2);
    addMultiPaneWindow(10.82, 4.86, 5.8, 2.2, 1.45, Math.PI * 0.5, 3, 2);

    // =========================================================================
    // 5. ATTACHED 6x6 m RECESSED OPEN-BAY GARAGE & GROUNDED LUXURY SEDAN (RIGHT WING)
    // =========================================================================
    const darkBayMat = new THREE.MeshStandardMaterial({ color: '#1b1f26', roughness: 0.92 });
    const bayFloorMat = new THREE.MeshStandardMaterial({ color: '#5b626c', roughness: 0.86 });
    const tireMat = new THREE.MeshStandardMaterial({ color: '#1a1c22', roughness: 0.86 });
    const rimMat = new THREE.MeshStandardMaterial({ color: '#cfd6df', roughness: 0.26, metalness: 0.82 });
    const redTailMat = new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.28, emissive: '#7f1d1d', emissiveIntensity: 0.25 });

    addBox(6.2, 0.3, 6.2, plinthStoneMat, -0.8, 0.15, 9.1, false);
    addBox(5.6, 0.04, 5.6, bayFloorMat, -0.8, 0.31, 9.1, false);
    // Split perimeter shell so West bay (z: 7.35..10.95) is a TRUE open recessed cavity!
    addBox(6.0, 2.95, 0.26, this.wallMat, -0.8, 1.6, 6.23, true); // North garage wall
    addBox(6.0, 2.95, 0.26, this.wallMat, -0.8, 1.6, 11.97, true); // South garage wall
    addBox(0.26, 2.95, 6.0, this.wallMat, 2.07, 1.6, 9.1, true); // East rear garage wall
    addBox(5.6, 0.16, 5.6, darkBayMat, -0.8, 2.98, 9.1, false); // Ceiling cavity liner
    addBox(5.5, 2.4, 0.08, darkBayMat, 1.9, 1.55, 9.1, false); // Dark rear bay backdrop
    addBox(0.18, 0.08, 1.4, warmWinMat, -0.9, 2.86, 9.15, false, false); // Overhead bay lamp

    // West Facade framing around open bay (bay z: 7.35..10.95, height 0.30..2.22)
    addBox(0.28, 2.95, 1.25, this.wallMat, -3.66, 1.6, 6.725, true); // NW pier (holds ped door)
    addBox(0.28, 2.95, 1.15, this.wallMat, -3.66, 1.6, 11.525, true); // SW corner pier
    addBox(0.28, 0.78, 3.6, this.wallMat, -3.66, 2.69, 9.15, true); // Lintel beam over bay
    addHippedRoof(6.0, 6.0, 1.45, -0.8, 3.1, 9.1, 0.35);

    // Rolled-Up Overhead Garage Shutter Drum & Vertical Side Tracks (tucked cleanly above car at y=2.14..2.46!)
    addBox(0.22, 0.14, 3.74, whiteFasciaMat, -3.72, 2.34, 9.15, false);
    addBox(0.14, 1.96, 0.12, whiteFasciaMat, -3.72, 1.28, 7.38, false);
    addBox(0.14, 1.96, 0.12, whiteFasciaMat, -3.72, 1.28, 10.92, false);
    addBox(0.18, 0.24, 3.54, shutterMat, -3.70, 2.20, 9.15, false);
    addBox(0.14, 0.05, 3.52, ironMat, -3.72, 2.08, 9.15, false);
    for (let r = 0; r < 3; r++) {
      addBox(0.19, 0.024, 3.50, this.stoneMat, -3.71, 2.13 + r * 0.06, 9.15, false);
    }

    // Garage Side Pedestrian Door (at North-West Garage pier facing Driveway path, x = -3.78, z = 6.72!)
    addBox(0.12, 2.22, 1.06, whiteFasciaMat, -3.76, 1.18, 6.72, false);
    addBox(0.12, 2.08, 0.90, this.trimMat, -3.79, 1.12, 6.72, false);
    addBox(0.08, 0.18, 0.07, brassMat, -3.85, 1.08, 6.40, false);
    addBox(0.72, 0.12, 1.55, whiteFasciaMat, -4.12, 2.42, 6.72, false);
    const garEave = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.16, 1.6), this.roofMat);
    garEave.position.set(-4.12, 2.54, 6.72);
    garEave.rotation.z = 0.22;
    this.group.add(garEave);

    // Complete Grounded 14-Part Blue-Purple Luxury Sedan parked CLEANLY INSIDE Garage Bay!
    // Center x = -1.65 (spans -3.40..+0.10, completely behind doorway plane -3.72 — ZERO shutter clipping!)
    const sedanGroup = new THREE.Group();
    sedanGroup.position.set(-1.65, 0.33, 9.15);
    sedanGroup.rotation.y = -Math.PI * 0.5; // +Z local faces West (-X) out the driveway

    // Lower body sill & sculptural fenders + tapered hood + rear trunk deck
    const sUnder = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.14, 3.24), ironMat);
    sUnder.position.set(0, 0.20, 0);
    const sBody = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.44, 3.42), sedanMat);
    sBody.position.set(0, 0.48, 0);
    sBody.castShadow = true;
    const sCabin = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.42, 1.62), sedanMat);
    sCabin.position.set(0, 0.90, -0.14);
    sCabin.castShadow = true;
    const sWindFront = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.36, 0.14), sedanGlassMat);
    sWindFront.position.set(0, 0.88, 0.66);
    sWindFront.rotation.x = -0.34;
    const sWindRear = new THREE.Mesh(new THREE.BoxGeometry(1.40, 0.34, 0.14), sedanGlassMat);
    sWindRear.position.set(0, 0.88, -0.94);
    sWindRear.rotation.x = 0.30;
    const sSideGlass = new THREE.Mesh(new THREE.BoxGeometry(1.50, 0.30, 1.24), sedanGlassMat);
    sSideGlass.position.set(0, 0.90, -0.14);
    const sFrontBumper = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.18, 0.14), ironMat);
    sFrontBumper.position.set(0, 0.28, 1.72);
    const sRearBumper = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.18, 0.14), ironMat);
    sRearBumper.position.set(0, 0.28, -1.72);
    const sGrill = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.20, 0.08), rimMat);
    sGrill.position.set(0, 0.44, 1.72);
    const sPlate = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.14, 0.05), whiteFasciaMat);
    sPlate.position.set(0, 0.28, 1.78);
    sedanGroup.add(sUnder, sBody, sCabin, sWindFront, sWindRear, sSideGlass, sFrontBumper, sRearBumper, sGrill, sPlate);

    // Twin Headlights, Tail Lamps, & Side Mirrors
    for (const sideX of [-0.64, 0.64]) {
      const hLamp = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.14, 0.08), warmWinMat);
      hLamp.position.set(sideX, 0.50, 1.72);
      const tLamp = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.14, 0.08), redTailMat);
      tLamp.position.set(sideX, 0.52, -1.72);
      const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.09, 0.12), sedanMat);
      mirror.position.set(Math.sign(sideX) * 0.86, 0.74, 0.44);
      sedanGroup.add(hLamp, tLamp, mirror);
    }

    // 4 Grounded Wheels + Chrome Hubcaps (tires touch garage bay floor cleanly at local y=0)
    const wheelGeo = new THREE.CylinderGeometry(0.27, 0.27, 0.20, 14);
    wheelGeo.rotateZ(Math.PI * 0.5);
    const capGeo = new THREE.CylinderGeometry(0.15, 0.15, 0.22, 12);
    capGeo.rotateZ(Math.PI * 0.5);
    for (const wx of [-0.82, 0.82]) {
      for (const wz of [-1.06, 1.08]) {
        const tire = new THREE.Mesh(wheelGeo, tireMat);
        tire.position.set(wx, 0.27, wz);
        tire.castShadow = true;
        const cap = new THREE.Mesh(capGeo, rimMat);
        cap.position.set(wx, 0.27, wz);
        sedanGroup.add(tire, cap);
      }
    }
    this.group.add(sedanGroup);

    // Accurate sedan collision box strictly inside garage bay
    this.localColliders.push({
      minX: -3.45,
      maxX: 0.18,
      minY: 0.3,
      maxY: 1.9,
      minZ: 8.2,
      maxZ: 10.1,
    });

    // Outdoor CCTV Security Dome over Entrance Portico
    const extCamHousing = addBox(0.28, 0.15, 0.2, ironMat, -0.25, 3.08, 4.65, false);
    this.extCamLedMat = new THREE.MeshBasicMaterial({ color: '#38e878' });
    const led = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 6), this.extCamLedMat);
    led.position.set(-0.15, -0.02, 0.04);
    extCamHousing.add(led);

    // =========================================================================
    // 6. NORTH GARDEN TRELLIS (tucked flush against 1F North wall under the eave)
    // =========================================================================
    const trellisX = 1.08;
    const trellisZ = -4.27;
    const trellisW = 1.02;
    const trellisH = 3.04;
    // Open timber perimeter frame + vertical center rail + slim cross slats (zero protruding solid slab!)
    addBox(0.06, trellisH, 0.06, this.trimMat, trellisX - trellisW * 0.5, 0.08 + trellisH * 0.5, trellisZ, false);
    addBox(0.06, trellisH, 0.06, this.trimMat, trellisX + trellisW * 0.5, 0.08 + trellisH * 0.5, trellisZ, false);
    addBox(0.045, trellisH, 0.045, this.trimMat, trellisX, 0.08 + trellisH * 0.5, trellisZ, false);
    addBox(trellisW + 0.06, 0.06, 0.06, this.trimMat, trellisX, 0.08 + trellisH, trellisZ, false);
    addBox(trellisW + 0.06, 0.06, 0.06, this.trimMat, trellisX, 0.14, trellisZ, false);
    for (let r = 0; r < 5; r++) {
      addBox(trellisW, 0.045, 0.045, this.trimMat, trellisX, 0.62 + r * 0.52, trellisZ - 0.03, false);
    }
    const vineMat = mats.botanicalFoliage('bush', 'dark');
    const vineClusterGeo = createBotanicalLeafClusterGeometry();
    const vineBloomMat = mats.toon('#f472b6', 'trellisBloom');
    const vineCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(trellisX - 0.28, 0.08, trellisZ - 0.07),
      new THREE.Vector3(trellisX + 0.18, 0.96, trellisZ - 0.08),
      new THREE.Vector3(trellisX - 0.22, 1.82, trellisZ - 0.07),
      new THREE.Vector3(trellisX + 0.16, 2.52, trellisZ - 0.08),
      new THREE.Vector3(trellisX - 0.12, 3.02, trellisZ - 0.07),
    ]);
    const vineStem = new THREE.Mesh(
      new THREE.TubeGeometry(vineCurve, 18, 0.022, 6, false),
      mats.treeBark('broadleaf')
    );
    this.group.add(vineStem);
    for (const [vx, vy, sc, ry] of [
      [trellisX - 0.18, 0.64, 0.26, 0.4],
      [trellisX + 0.14, 1.18, 0.28, 1.7],
      [trellisX - 0.20, 1.72, 0.29, 2.9],
      [trellisX + 0.16, 2.24, 0.27, 0.9],
      [trellisX - 0.10, 2.72, 0.25, 2.2],
      [trellisX + 0.06, 3.00, 0.22, 3.6],
    ]) {
      const cluster = new THREE.Mesh(vineClusterGeo, vineMat);
      cluster.scale.set(sc, sc * 0.85, sc * 0.65);
      cluster.position.set(vx, vy, trellisZ - 0.11);
      cluster.rotation.y = ry;
      cluster.userData.__skipAnimeOutline = true;
      this.group.add(cluster);
      const bl = new THREE.Mesh(new THREE.SphereGeometry(0.030, 6, 6), vineBloomMat);
      bl.position.set(vx + 0.06, vy + 0.04, trellisZ - 0.18);
      bl.userData.__skipAnimeOutline = true;
      this.group.add(bl);
    }

    // =========================================================================
    // 7. MONUMENTAL STREET GATEHOUSE, SOLID DOUBLE MAIN GATE, DRIVEWAY GATE & MAILBOX
    // (No `subLayer: 'walls'` on gates or gate piers so Main Entrance Gate is ALWAYS solid & visible!)
    // =========================================================================
    const fX = -12.2;
    // Front Perimeter Stucco Walls along street (with cast-stone splash skirts, weathered limestone base staining & coping trim):
    const buildFrontWallSection = (wz: number, wLen: number) => {
      addBox(0.36, 1.75, wLen, this.wallMat, fX, 0.88, wz, true);
      addBox(0.48, 0.13, wLen + 0.04, splashPlinthMat, fX, 0.065, wz, false);
      // Ground-contact damp moss/grime crease right where limestone meets street pavement
      const mossCrease = addBox(0.505, 0.065, wLen + 0.05, mossStainMat, fX, 0.033, wz, false, false);
      mossCrease.userData.__skipAnimeOutline = true;
      addBox(0.42, 0.2, wLen + 0.02, plinthStoneMat, fX, 0.12, wz, false);
      // Capillary rain-splash staining climbing slightly onto lower stucco above plinth
      const baseStain = addBox(0.372, 0.17, wLen + 0.01, baseStainMat, fX, 0.285, wz, false, false);
      baseStain.userData.__skipAnimeOutline = true;
      const baseStainUpper = addBox(0.366, 0.09, wLen + 0.008, dripStainMat, fX, 0.405, wz, false, false);
      baseStainUpper.userData.__skipAnimeOutline = true;
      // Mid-course limestone stringer + bevel-like cornice shadow strip + recessed stone bay molding
      addBox(0.39, 0.045, wLen + 0.02, this.stoneMat, fX, 0.92, wz, false);
      const midShadow = addBox(0.376, 0.022, wLen + 0.012, corniceShadowMat, fX, 0.888, wz, false, false);
      midShadow.userData.__skipAnimeOutline = true;
      const midDrip = addBox(0.370, 0.045, wLen + 0.008, dripStainMat, fX, 0.858, wz, false, false);
      midDrip.userData.__skipAnimeOutline = true;
      addBox(0.4, 0.06, wLen + 0.04, this.stoneMat, fX, 1.71, wz, false);
      const topShadow = addBox(0.376, 0.026, wLen + 0.014, corniceShadowMat, fX, 1.668, wz, false, false);
      topShadow.userData.__skipAnimeOutline = true;
      const topDrip = addBox(0.370, 0.055, wLen + 0.008, dripStainMat, fX, 1.635, wz, false, false);
      topDrip.userData.__skipAnimeOutline = true;
      addBox(0.435, 0.022, wLen + 0.06, bronzeMat, fX, 1.748, wz, false);
      const capShadow = addBox(0.415, 0.016, wLen + 0.04, corniceShadowMat, fX, 1.734, wz, false, false);
      capShadow.userData.__skipAnimeOutline = true;
      addBox(0.47, 0.095, wLen + 0.08, this.ridgeMat, fX, 1.805, wz, false);
      addBox(0.30, 0.036, wLen + 0.04, this.ridgeMat, fX, 1.868, wz, false);
      addBox(0.06, 0.012, wLen + 0.02, bronzeMat, fX, 1.89, wz, false);
      if (wLen >= 2.0) {
        const bayCount = Math.max(1, Math.round(wLen / 2.4));
        const bayPitch = wLen / bayCount;
        for (let b = 0; b < bayCount; b++) {
          const bz = wz - wLen * 0.5 + bayPitch * (b + 0.5);
          const panelW = bayPitch - 0.34;
          const topTrim = addBox(0.022, 0.035, panelW, this.stoneMat, fX - 0.185, 1.54, bz, false);
          const botTrim = addBox(0.022, 0.035, panelW, this.stoneMat, fX - 0.185, 1.04, bz, false);
          const lTrim = addBox(0.022, 0.535, 0.035, this.stoneMat, fX - 0.185, 1.29, bz - panelW * 0.5, false);
          const rTrim = addBox(0.022, 0.535, 0.035, this.stoneMat, fX - 0.185, 1.29, bz + panelW * 0.5, false);
          const bayShadowTop = addBox(0.012, 0.018, panelW - 0.04, corniceShadowMat, fX - 0.184, 1.514, bz, false, false);
          const bayShadowBot = addBox(0.012, 0.018, panelW + 0.01, corniceShadowMat, fX - 0.184, 1.014, bz, false, false);
          // Subtle localized damp drip patch near base of each wall bay
          const bayStain = addBox(0.008, 0.13, panelW * 0.58, baseStainMat, fX - 0.189, 0.34, bz + (b % 2 === 0 ? -0.14 : 0.16), false, false);
          for (const t of [topTrim, botTrim, lTrim, rTrim, bayShadowTop, bayShadowBot, bayStain]) {
            t.userData.__skipAnimeOutline = true;
          }
        }
      }
    };
    // North Garden section (z: -6.2 .. +1.6)
    buildFrontWallSection(-2.3, 7.8);
    // Mid pier-wall between Main Gate (z=5.3) & Driveway Gate (z=7.4)
    buildFrontWallSection(6.35, 2.1);
    // South end wall (z: 11.2 .. 12.2)
    buildFrontWallSection(11.7, 1.0);

    // Side & Rear Perimeter Walls (North z=-6.2, East x=+12.4, South z=+12.2)
    addBox(24.6, 1.78, 0.34, this.wallMat, 0.1, 0.89, -6.2, true);
    addBox(24.64, 0.13, 0.44, splashPlinthMat, 0.1, 0.065, -6.2, false);
    addBox(24.66, 0.06, 0.46, mossStainMat, 0.1, 0.03, -6.2, false, false).userData.__skipAnimeOutline = true;
    addBox(24.62, 0.14, 0.352, baseStainMat, 0.1, 0.19, -6.2, false, false).userData.__skipAnimeOutline = true;
    addBox(24.7, 0.14, 0.42, this.ridgeMat, 0.1, 1.82, -6.2, false);
    addBox(0.34, 1.78, 18.4, this.wallMat, 12.4, 0.89, 3.0, true);
    addBox(0.44, 0.13, 18.44, splashPlinthMat, 12.4, 0.065, 3.0, false);
    addBox(0.46, 0.06, 18.46, mossStainMat, 12.4, 0.03, 3.0, false, false).userData.__skipAnimeOutline = true;
    addBox(0.352, 0.14, 18.42, baseStainMat, 12.4, 0.19, 3.0, false, false).userData.__skipAnimeOutline = true;
    addBox(0.42, 0.14, 18.5, this.ridgeMat, 12.4, 1.82, 3.0, false);
    addBox(24.6, 1.78, 0.34, this.wallMat, 0.1, 0.89, 12.2, true);
    addBox(24.64, 0.13, 0.44, splashPlinthMat, 0.1, 0.065, 12.2, false);
    addBox(24.66, 0.06, 0.46, mossStainMat, 0.1, 0.03, 12.2, false, false).userData.__skipAnimeOutline = true;
    addBox(24.62, 0.14, 0.352, baseStainMat, 0.1, 0.19, 12.2, false, false).userData.__skipAnimeOutline = true;
    addBox(24.7, 0.14, 0.42, this.ridgeMat, 0.1, 1.82, 12.2, false);

    // Procedural 512x256 engraved estate plaque canvas textures (zero hardcoded character names!)
    const drawCornerFret = (
      ctx: CanvasRenderingContext2D,
      cx: number,
      cy: number,
      sx: number,
      sy: number,
      strokeCol: string
    ) => {
      ctx.save();
      ctx.strokeStyle = strokeCol;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(cx, cy + sy * 22);
      ctx.lineTo(cx, cy + sy * 8);
      ctx.lineTo(cx + sx * 8, cy + sy * 8);
      ctx.lineTo(cx + sx * 8, cy);
      ctx.lineTo(cx + sx * 22, cy);
      ctx.stroke();
      ctx.restore();
    };

    const drawCanvasRivet = (ctx: CanvasRenderingContext2D, rx: number, ry: number) => {
      ctx.save();
      // Recessed mounting shadow ring
      ctx.fillStyle = 'rgba(20, 14, 8, 0.65)';
      ctx.beginPath();
      ctx.arc(rx + 1.5, ry + 2, 11.5, 0, Math.PI * 2);
      ctx.fill();
      // Brass dome gradient
      const rg = ctx.createRadialGradient(rx - 3, ry - 3, 1.5, rx, ry, 10.5);
      rg.addColorStop(0, '#f3dfa8');
      rg.addColorStop(0.55, '#b69253');
      rg.addColorStop(1, '#584020');
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.arc(rx, ry, 10, 0, Math.PI * 2);
      ctx.fill();
      // Subtle specular glint & machined slot
      ctx.strokeStyle = 'rgba(42, 28, 12, 0.55)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(rx - 5, ry + 1);
      ctx.lineTo(rx + 5, ry - 1);
      ctx.stroke();
      ctx.restore();
    };

    const createPierPlaqueMat = (variant: 'bronze_nameplate' | 'granite_crest'): THREE.MeshStandardMaterial => {
      if (typeof document === 'undefined') {
        return variant === 'bronze_nameplate' ? brushedBronzeMat : plaqueGraniteMat;
      }
      const w = 512;
      const h = 256;
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const ctx = c.getContext('2d');
      if (!ctx) {
        return variant === 'bronze_nameplate' ? brushedBronzeMat : plaqueGraniteMat;
      }

      let seed = variant === 'bronze_nameplate' ? 8821 : 3347;
      const rand = () => {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        return seed / 4294967296;
      };

      if (variant === 'bronze_nameplate') {
        // Warm brushed-bronze base plate with subtle diagonal sheen
        const bg = ctx.createLinearGradient(0, 0, w, h);
        bg.addColorStop(0, '#b9965e');
        bg.addColorStop(0.32, '#cfa96f');
        bg.addColorStop(0.62, '#9e7d4a');
        bg.addColorStop(1, '#856639');
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, w, h);

        // Fine horizontal brushed-metal striations
        for (let i = 0; i < 420; i++) {
          const y = rand() * h;
          const len = 80 + rand() * 340;
          const x = rand() * (w - len * 0.4) - 20;
          ctx.strokeStyle =
            rand() > 0.48
              ? `rgba(248, 226, 174, ${(0.04 + rand() * 0.08).toFixed(3)})`
              : `rgba(54, 38, 20, ${(0.04 + rand() * 0.08).toFixed(3)})`;
          ctx.lineWidth = 1 + rand() * 1.1;
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(x + len, y + (rand() - 0.5) * 0.8);
          ctx.stroke();
        }

        // Crisp beveled outer shadow/highlight frame
        ctx.lineWidth = 10;
        ctx.strokeStyle = '#3b2918';
        ctx.strokeRect(5, 5, w - 10, h - 10);
        ctx.lineWidth = 3;
        ctx.strokeStyle = 'rgba(247, 225, 172, 0.72)';
        ctx.strokeRect(12, 12, w - 24, h - 24);
        ctx.lineWidth = 3.5;
        ctx.strokeStyle = '#2d1f11';
        ctx.strokeRect(22, 22, w - 44, h - 44);
        ctx.lineWidth = 2;
        ctx.strokeStyle = '#2d1f11';
        ctx.strokeRect(30, 30, w - 60, h - 60);

        // Japanese-inspired stepped corner fretwork
        drawCornerFret(ctx, 30, 30, 1, 1, '#2d1f11');
        drawCornerFret(ctx, w - 30, 30, -1, 1, '#2d1f11');
        drawCornerFret(ctx, 30, h - 30, 1, -1, '#2d1f11');
        drawCornerFret(ctx, w - 30, h - 30, -1, -1, '#2d1f11');

        // Engraved high-contrast lettering (uses centralized NAMES.town — zero hardcoded character names!)
        const estateTitle = NAMES.town.toUpperCase();
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';

        // Small etched Japanese crest crown line above title
        ctx.strokeStyle = '#2b1c0e';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(158, 66);
        ctx.lineTo(234, 66);
        ctx.moveTo(278, 66);
        ctx.lineTo(354, 66);
        ctx.stroke();
        ctx.fillStyle = '#2b1c0e';
        ctx.beginPath();
        ctx.moveTo(256, 56);
        ctx.lineTo(268, 66);
        ctx.lineTo(256, 76);
        ctx.lineTo(244, 66);
        ctx.closePath();
        ctx.fill();

        // Main chiseled title with highlight edge + deep recessed ink
        ctx.font = 'bold 46px Georgia, "Times New Roman", serif';
        ctx.fillStyle = 'rgba(250, 232, 186, 0.70)';
        ctx.fillText(estateTitle, w * 0.5 + 1.5, 114 + 2);
        ctx.fillStyle = '#21150a';
        ctx.fillText(estateTitle, w * 0.5, 114);

        // Sharp engraved divider rule + center diamond
        ctx.strokeStyle = '#2a1c0e';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(86, 152);
        ctx.lineTo(242, 152);
        ctx.moveTo(270, 152);
        ctx.lineTo(426, 152);
        ctx.stroke();
        ctx.fillStyle = '#2a1c0e';
        ctx.beginPath();
        ctx.moveTo(256, 145);
        ctx.lineTo(264, 152);
        ctx.lineTo(256, 159);
        ctx.lineTo(248, 152);
        ctx.closePath();
        ctx.fill();

        // Crisp lower parcel numeral caption
        ctx.font = 'bold 31px "Trebuchet MS", Georgia, sans-serif';
        ctx.fillStyle = 'rgba(250, 232, 186, 0.65)';
        ctx.fillText('ESTATE  NO. 04', w * 0.5 + 1.2, 188 + 1.5);
        ctx.fillStyle = '#24170c';
        ctx.fillText('ESTATE  NO. 04', w * 0.5, 188);
      } else {
        // Honed dark charcoal-granite base slab with mineral depth
        const bg = ctx.createLinearGradient(0, 0, w, h);
        bg.addColorStop(0, '#2e3136');
        bg.addColorStop(0.45, '#25282d');
        bg.addColorStop(1, '#1d2024');
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, w, h);

        // Fine honed granite mineral & mica flecking
        for (let i = 0; i < 1600; i++) {
          const x = rand() * w;
          const y = rand() * h;
          const r = 0.6 + rand() * 1.4;
          const shade = rand() > 0.5 ? 78 + Math.floor(rand() * 48) : 16 + Math.floor(rand() * 20);
          ctx.fillStyle = `rgba(${shade},${shade + 2},${shade + 5},${(0.18 + rand() * 0.24).toFixed(2)})`;
          ctx.fillRect(x, y, r, r);
        }
        // Subtle honed stone sheen diagonal sweep
        const sheen = ctx.createLinearGradient(0, 0, w * 0.9, h * 0.85);
        sheen.addColorStop(0, 'rgba(255,255,255,0.08)');
        sheen.addColorStop(0.45, 'rgba(255,255,255,0.02)');
        sheen.addColorStop(0.55, 'rgba(255,255,255,0.07)');
        sheen.addColorStop(1, 'rgba(0,0,0,0.06)');
        ctx.fillStyle = sheen;
        ctx.fillRect(0, 0, w, h);

        // Crisp beveled outer shadow + double gold-leaf inner border
        ctx.lineWidth = 10;
        ctx.strokeStyle = '#121417';
        ctx.strokeRect(5, 5, w - 10, h - 10);
        ctx.lineWidth = 3.5;
        ctx.strokeStyle = '#d4b26f';
        ctx.strokeRect(20, 20, w - 40, h - 40);
        ctx.lineWidth = 2;
        ctx.strokeStyle = 'rgba(218, 186, 118, 0.72)';
        ctx.strokeRect(30, 30, w - 60, h - 60);

        drawCornerFret(ctx, 30, 30, 1, 1, '#d8b773');
        drawCornerFret(ctx, w - 30, 30, -1, 1, '#d8b773');
        drawCornerFret(ctx, 30, h - 30, 1, -1, '#d8b773');
        drawCornerFret(ctx, w - 30, h - 30, -1, -1, '#d8b773');

        // Symmetrical Japanese-inspired kamon estate crest (crescent moon + pine peak diamond)
        const cx = w * 0.5;
        const cy = 108;
        // Flank etched horizontal wings
        ctx.strokeStyle = '#d6b36e';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(74, cy);
        ctx.lineTo(174, cy);
        ctx.moveTo(338, cy);
        ctx.lineTo(438, cy);
        ctx.stroke();
        ctx.lineWidth = 1.6;
        ctx.strokeStyle = 'rgba(214, 179, 110, 0.65)';
        ctx.beginPath();
        ctx.moveTo(98, cy - 10);
        ctx.lineTo(166, cy - 10);
        ctx.moveTo(346, cy - 10);
        ctx.lineTo(414, cy - 10);
        ctx.moveTo(98, cy + 10);
        ctx.lineTo(166, cy + 10);
        ctx.moveTo(346, cy + 10);
        ctx.lineTo(414, cy + 10);
        ctx.stroke();

        // Outer & inner concentric kamon gold rings
        ctx.strokeStyle = '#e0bf7b';
        ctx.lineWidth = 4.5;
        ctx.beginPath();
        ctx.arc(cx, cy, 52, 0, Math.PI * 2);
        ctx.stroke();
        ctx.lineWidth = 2;
        ctx.strokeStyle = '#b9944e';
        ctx.beginPath();
        ctx.arc(cx, cy, 44, 0, Math.PI * 2);
        ctx.stroke();

        // Rotated diamond inner frame
        ctx.strokeStyle = '#ecd08f';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(cx, cy - 36);
        ctx.lineTo(cx + 36, cy);
        ctx.lineTo(cx, cy + 36);
        ctx.lineTo(cx - 36, cy);
        ctx.closePath();
        ctx.stroke();

        // Stylized geometric crest bars (three-ridge hilltop emblem + moon dot)
        ctx.fillStyle = '#ecd08f';
        ctx.beginPath();
        ctx.moveTo(cx, cy - 22);
        ctx.lineTo(cx + 18, cy + 10);
        ctx.lineTo(cx + 8, cy + 10);
        ctx.lineTo(cx, cy - 4);
        ctx.lineTo(cx - 8, cy + 10);
        ctx.lineTo(cx - 18, cy + 10);
        ctx.closePath();
        ctx.fill();
        ctx.beginPath();
        ctx.arc(cx, cy + 17, 5, 0, Math.PI * 2);
        ctx.fill();

        // Crisp high-contrast etched parcel numerals below crest
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = 'bold 34px Georgia, "Times New Roman", serif';
        ctx.fillStyle = 'rgba(0, 0, 0, 0.72)';
        ctx.fillText('IV  •  04', cx + 1.5, 192 + 2);
        ctx.fillStyle = '#f0d79b';
        ctx.fillText('IV  •  04', cx, 192);
      }

      // Crisp corner rivets inside frame corners
      for (const rx of [42, w - 42]) {
        for (const ry of [42, h - 42]) {
          drawCanvasRivet(ctx, rx, ry);
        }
      }

      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 8;
      tex.needsUpdate = true;
      this.extraTextures.push(tex);

      return new THREE.MeshStandardMaterial({
        map: tex,
        roughness: variant === 'bronze_nameplate' ? 0.36 : 0.46,
        metalness: variant === 'bronze_nameplate' ? 0.56 : 0.24,
        envMapIntensity: variant === 'bronze_nameplate' ? 0.85 : 0.55,
      });
    };

    const bronzePlaqueTexMat = createPierPlaqueMat('bronze_nameplate');
    const graniteCrestTexMat = createPierPlaqueMat('granite_crest');

    // Monumental Cast-Limestone Gatehouse Piers + Framed Bronze Pier Lanterns flanking Main Gate & Driveway Gate
    for (const [pz, pierW] of [
      [1.7, 0.72],
      [5.3, 0.72],
      [7.4, 0.62],
      [11.2, 0.62],
    ] as Array<[number, number]>) {
      addBox(pierW + 0.24, 0.14, pierW + 0.24, splashPlinthMat, fX, 0.07, pz, false);
      const pMoss = addBox(pierW + 0.265, 0.065, pierW + 0.265, mossStainMat, fX, 0.033, pz, false, false);
      pMoss.userData.__skipAnimeOutline = true;
      addBox(pierW + 0.16, 0.22, pierW + 0.16, plinthStoneMat, fX, 0.12, pz, false);
      const pPlinthShadow = addBox(pierW + 0.095, 0.024, pierW + 0.095, corniceShadowMat, fX, 0.226, pz, false, false);
      pPlinthShadow.userData.__skipAnimeOutline = true;
      addBox(pierW + 0.08, 0.08, pierW + 0.08, this.stoneMat, fX, 0.27, pz, false);
      const pPlinthReveal = addBox(pierW + 0.018, 0.02, pierW + 0.018, corniceShadowMat, fX, 0.32, pz, false, false);
      pPlinthReveal.userData.__skipAnimeOutline = true;
      addBox(pierW, 2.28, pierW, this.wallMat, fX, 1.24, pz, true);
      const pBaseStain = addBox(pierW + 0.012, 0.16, pierW + 0.012, baseStainMat, fX, 0.39, pz, false, false);
      const pCapDrip = addBox(pierW + 0.01, 0.055, pierW + 0.01, dripStainMat, fX, 2.235, pz, false, false);
      pBaseStain.userData.__skipAnimeOutline = true;
      pCapDrip.userData.__skipAnimeOutline = true;
      // Ashlar limestone horizontal banding courses + bevel-like darker cornice shadow strips underneath
      for (const bandY of [0.68, 1.2, 1.72]) {
        addBox(pierW + 0.048, 0.062, pierW + 0.048, this.stoneMat, fX, bandY, pz, false);
        const bandBevel = addBox(pierW + 0.03, 0.018, pierW + 0.03, this.stoneMat, fX, bandY - 0.036, pz, false, false);
        const bandShadow = addBox(pierW + 0.018, 0.028, pierW + 0.018, corniceShadowMat, fX, bandY - 0.057, pz, false, false);
        bandBevel.userData.__skipAnimeOutline = true;
        bandShadow.userData.__skipAnimeOutline = true;
      }
      for (const ox of [-1, 1] as const) {
        for (const oz of [-1, 1] as const) {
          const q = addBox(0.055, 1.96, 0.055, this.stoneMat, fX + ox * (pierW * 0.5 - 0.01), 1.28, pz + oz * (pierW * 0.5 - 0.01), false);
          q.userData.__skipAnimeOutline = true;
        }
      }
      // Molded carved tablet frame on street-facing (-X) front face sized to 2:1 engraved plaque plates
      const isMainRightNameplate = pz === 5.3;
      const isMainLeftCrest = pz === 1.7;
      const tabletW = isMainRightNameplate || isMainLeftCrest ? pierW - 0.14 : pierW - 0.18;
      const tabletH = isMainRightNameplate || isMainLeftCrest ? 0.34 : 0.28;
      const tabletY = 1.46;
      const tabletFaceX = fX - pierW * 0.5;
      const tabletFrame = addBox(0.02, tabletH, tabletW, this.stoneMat, tabletFaceX - 0.006, tabletY, pz, false);
      tabletFrame.userData.__skipAnimeOutline = true;
      const tabletShadow = addBox(0.018, 0.024, tabletW + 0.018, corniceShadowMat, tabletFaceX - 0.009, tabletY - tabletH * 0.5 - 0.012, pz, false, false);
      tabletShadow.userData.__skipAnimeOutline = true;
      const tTopLip = addBox(0.028, 0.022, tabletW + 0.02, this.stoneMat, tabletFaceX - 0.012, tabletY + tabletH * 0.5 - 0.011, pz, false);
      const tBotLip = addBox(0.028, 0.022, tabletW + 0.02, this.stoneMat, tabletFaceX - 0.012, tabletY - tabletH * 0.5 + 0.011, pz, false);
      const tLeftLip = addBox(0.026, tabletH - 0.044, 0.022, this.stoneMat, tabletFaceX - 0.011, tabletY, pz - tabletW * 0.5 + 0.011, false);
      const tRightLip = addBox(0.026, tabletH - 0.044, 0.022, this.stoneMat, tabletFaceX - 0.011, tabletY, pz + tabletW * 0.5 - 0.011, false);
      for (const lip of [tTopLip, tBotLip, tLeftLip, tRightLip]) lip.userData.__skipAnimeOutline = true;

      // Exact 2:1 high-contrast engraved brushed-bronze & honed dark granite plaques inside bronze frame
      const pW = isMainRightNameplate || isMainLeftCrest ? 0.50 : 0.36;
      const pH = pW * 0.5;
      const plaqueBack = addBox(0.01, pH + 0.022, pW + 0.022, bronzeMat, tabletFaceX - 0.015, tabletY, pz, false);
      const pRailT = addBox(0.016, 0.014, pW + 0.024, bronzeMat, tabletFaceX - 0.021, tabletY + pH * 0.5 + 0.005, pz, false);
      const pRailB = addBox(0.016, 0.014, pW + 0.024, bronzeMat, tabletFaceX - 0.021, tabletY - pH * 0.5 - 0.005, pz, false);
      const pRailL = addBox(0.016, pH + 0.002, 0.014, bronzeMat, tabletFaceX - 0.021, tabletY, pz - pW * 0.5 - 0.005, false);
      const pRailR = addBox(0.016, pH + 0.002, 0.014, bronzeMat, tabletFaceX - 0.021, tabletY, pz + pW * 0.5 + 0.005, false);
      for (const pPart of [plaqueBack, pRailT, pRailB, pRailL, pRailR]) {
        pPart.userData.__skipAnimeOutline = true;
      }

      // Street-facing engraved canvas plaque plane (normal -X, left-to-right +Z, zero mirroring!)
      const plaqueFace = new THREE.Mesh(
        new THREE.PlaneGeometry(pW, pH),
        isMainRightNameplate ? bronzePlaqueTexMat : graniteCrestTexMat
      );
      plaqueFace.rotation.y = -Math.PI * 0.5;
      plaqueFace.position.set(tabletFaceX - 0.0235, tabletY, pz);
      plaqueFace.receiveShadow = true;
      plaqueFace.userData.__skipAnimeOutline = true;
      this.group.add(plaqueFace);

      // Subtle 3D corner brass mounting studs aligned with the painted 42px canvas rivets
      const studR = isMainRightNameplate || isMainLeftCrest ? 0.0085 : 0.0062;
      const studOffY = pH * (0.5 - 42 / 256);
      const studOffZ = pW * (0.5 - 42 / 512);
      for (const sy of [-1, 1] as const) {
        for (const sz of [-1, 1] as const) {
          const stud = new THREE.Mesh(new THREE.CylinderGeometry(studR, studR, 0.008, 10), brassMat);
          stud.rotation.z = Math.PI * 0.5;
          stud.position.set(tabletFaceX - 0.024, tabletY + sy * studOffY, pz + sz * studOffZ);
          stud.userData.__skipAnimeOutline = true;
          this.group.add(stud);
        }
      }
      // Limestone capital cornice + darker bevel shadow soffit + bronze drip trim + overhanging coping cap
      const capWallShadow = addBox(pierW + 0.024, 0.032, pierW + 0.024, corniceShadowMat, fX, 2.256, pz, false, false);
      const capSoffitShadow = addBox(pierW + 0.075, 0.026, pierW + 0.075, corniceShadowMat, fX, 2.282, pz, false, false);
      capWallShadow.userData.__skipAnimeOutline = true;
      capSoffitShadow.userData.__skipAnimeOutline = true;
      addBox(pierW + 0.12, 0.09, pierW + 0.12, this.stoneMat, fX, 2.33, pz, false);
      const capDripShadow = addBox(pierW + 0.145, 0.02, pierW + 0.145, corniceShadowMat, fX, 2.368, pz, false, false);
      capDripShadow.userData.__skipAnimeOutline = true;
      addBox(pierW + 0.18, 0.022, pierW + 0.18, bronzeMat, fX, 2.382, pz, false);
      addBox(pierW + 0.22, 0.11, pierW + 0.22, this.ridgeMat, fX, 2.445, pz, false);
      // Framed dark-bronze estate pier lantern: frosted warm glass + inner bulb core + crossed mullion bars
      addBox(0.28, 0.046, 0.28, bronzeMat, fX, 2.523, pz, false);
      addBox(0.23, 0.018, 0.23, bronzeMat, fX, 2.555, pz, false);
      // Inner socket stem + subtle warm glowing bulb core seen through frosted panes
      const bulbStem = addBox(0.036, 0.065, 0.036, bronzeMat, fX, 2.59, pz, false, false);
      bulbStem.userData.__skipAnimeOutline = true;
      const bulbCore = new THREE.Mesh(new THREE.SphereGeometry(0.046, 10, 8), lanternBulbMat);
      bulbCore.position.set(fX, 2.655, pz);
      bulbCore.userData.__skipAnimeOutline = true;
      this.group.add(bulbCore);
      // Softer warm-frosted translucent glass enclosure
      const lanternGlass = addBox(0.20, 0.26, 0.20, lanternGlassMat, fX, 2.68, pz, false, false);
      lanternGlass.userData.__skipAnimeOutline = true;
      // Corner cage posts
      for (const ox of [-0.104, 0.104]) {
        for (const oz of [-0.104, 0.104]) {
          const post = addBox(0.022, 0.28, 0.022, bronzeMat, fX + ox, 2.68, pz + oz, false);
          post.userData.__skipAnimeOutline = true;
        }
      }
      // Delicate crossed vertical & horizontal dark-bronze mullions across all 4 glass faces
      for (const faceOff of [-0.103, 0.103]) {
        const vBarX = addBox(0.012, 0.26, 0.012, bronzeMat, fX + faceOff, 2.68, pz, false, false);
        const vBarZ = addBox(0.012, 0.26, 0.012, bronzeMat, fX, 2.68, pz + faceOff, false, false);
        const hBarZ = addBox(0.214, 0.012, 0.012, bronzeMat, fX, 2.68, pz + faceOff, false, false);
        const hBarX = addBox(0.012, 0.012, 0.214, bronzeMat, fX + faceOff, 2.68, pz, false, false);
        for (const bar of [vBarX, vBarZ, hBarZ, hBarX]) bar.userData.__skipAnimeOutline = true;
      }
      addBox(0.24, 0.02, 0.24, bronzeMat, fX, 2.805, pz, false);
      addBox(0.32, 0.044, 0.32, bronzeMat, fX, 2.835, pz, false);
      addBox(0.2, 0.052, 0.2, bronzeMat, fX, 2.88, pz, false);
      addBox(0.056, 0.06, 0.056, brassMat, fX, 2.93, pz, false);
    }

    // GRAND SOLID DOUBLE-ARCHED MAIN ENTRANCE GATE (z: 2.06 .. 4.94, width = 2.88 m, swings inward!)
    const buildMainGateLeaf = (pivot: THREE.Group, pivotZ: number, dirSign: 1 | -1) => {
      pivot.position.set(fX, 0, pivotZ);
      const leafW = 1.4; // spans along Z toward center 3.5
      const cz = dirSign * (leafW * 0.5);

      // Recessed dark-oak backing core + vertical timber plank battens on both faces
      const lowerCore = new THREE.Mesh(new THREE.BoxGeometry(0.095, 1.16, leafW - 0.12), oakBattenMat);
      lowerCore.position.set(0, 0.67, cz);
      lowerCore.castShadow = true;
      lowerCore.receiveShadow = true;
      pivot.add(lowerCore);

      const plankCount = 6;
      const innerSpan = leafW - 0.18;
      const plankPitch = innerSpan / plankCount;
      const plankW = plankPitch - 0.026; // crisp recessed vertical groove between planks
      for (const sideX of [-1, 1] as const) {
        for (let p = 0; p < plankCount; p++) {
          const pzLocal = dirSign * (0.09 + plankPitch * (p + 0.5));
          const plank = new THREE.Mesh(
            new THREE.BoxGeometry(0.028, 1.0, plankW),
            p % 2 === 0 ? oakRailMat : oakGateMat
          );
          plank.position.set(sideX * 0.056, 0.68, pzLocal);
          plank.castShadow = true;
          plank.receiveShadow = true;
          pivot.add(plank);
          // Raised slender vertical batten covering seam accent (except outside edges)
          if (p < plankCount - 1) {
            const seamZ = dirSign * (0.09 + plankPitch * (p + 1));
            const batten = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.96, 0.022), oakBattenMat);
            batten.position.set(sideX * 0.048, 0.68, seamZ);
            pivot.add(batten);
          }
        }
        // Framing upper & lower horizontal timber cross-rails
        const topWoodRail = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.085, innerSpan + 0.02), oakBattenMat);
        topWoodRail.position.set(sideX * 0.06, 1.18, cz);
        const botWoodRail = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.085, innerSpan + 0.02), oakBattenMat);
        botWoodRail.position.set(sideX * 0.06, 0.18, cz);
        // Subtle brushed-bronze lower kickplate trim band
        const kickPlate = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.075, innerSpan - 0.02), brushedBronzeMat);
        kickPlate.position.set(sideX * 0.074, 0.16, cz);
        // Raised brushed-bronze crest plaque medallion
        const crestRing = new THREE.Mesh(new THREE.CylinderGeometry(0.165, 0.165, 0.018, 16), bronzeMat);
        crestRing.rotation.z = Math.PI * 0.5;
        crestRing.position.set(sideX * 0.072, 0.9, dirSign * (leafW * 0.48));
        const crestDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.125, 0.022, 16), brushedBronzeMat);
        crestDisc.rotation.z = Math.PI * 0.5;
        crestDisc.position.set(sideX * 0.078, 0.9, dirSign * (leafW * 0.48));
        // Brushed-bronze corner rivets along outer rail intersections
        for (const ry of [1.18, 0.18]) {
          for (const rz of [0.16, leafW - 0.16]) {
            const rivet = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.016, 8), brushedBronzeMat);
            rivet.rotation.z = Math.PI * 0.5;
            rivet.position.set(sideX * 0.082, ry, dirSign * rz);
            rivet.userData.__skipAnimeOutline = true;
            pivot.add(rivet);
          }
        }
        // Brushed-bronze lock escutcheon plate, keyhole slot, deadbolt cylinder & pull ring
        const lockZ = dirSign * (leafW - 0.165);
        const escutcheon = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.34, 0.085), brushedBronzeMat);
        escutcheon.position.set(sideX * 0.076, 1.0, lockZ);
        const keySlot = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.045, 0.014), ironMat);
        keySlot.position.set(sideX * 0.08, 0.905, lockZ);
        keySlot.userData.__skipAnimeOutline = true;
        const deadbolt = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.026, 10), brassMat);
        deadbolt.rotation.z = Math.PI * 0.5;
        deadbolt.position.set(sideX * 0.084, 1.11, lockZ);
        deadbolt.userData.__skipAnimeOutline = true;
        const rosette = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.02, 12), bronzeMat);
        rosette.rotation.z = Math.PI * 0.5;
        rosette.position.set(sideX * 0.082, 1.01, lockZ);
        const handle = new THREE.Mesh(new THREE.TorusGeometry(0.064, 0.014, 8, 16), brushedBronzeMat);
        handle.rotation.y = Math.PI * 0.5;
        handle.position.set(sideX * 0.098, 0.97, lockZ);
        pivot.add(topWoodRail, botWoodRail, kickPlate, crestRing, crestDisc, escutcheon, keySlot, deadbolt, rosette, handle);
      }

      const midRail = new THREE.Mesh(new THREE.BoxGeometry(0.145, 0.095, leafW), ironMat);
      midRail.position.set(0, 1.28, cz);
      const midRailTrim = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.02, leafW - 0.02), brushedBronzeMat);
      midRailTrim.position.set(0, 1.32, cz);
      const botRail = new THREE.Mesh(new THREE.BoxGeometry(0.145, 0.09, leafW), ironMat);
      botRail.position.set(0, 0.08, cz);
      const outerStile = new THREE.Mesh(new THREE.BoxGeometry(0.145, 1.92, 0.08), ironMat);
      outerStile.position.set(0, 0.995, dirSign * 0.04);
      const innerStile = new THREE.Mesh(new THREE.BoxGeometry(0.145, 2.16, 0.08), ironMat);
      innerStile.position.set(0, 1.115, dirSign * (leafW - 0.04));
      pivot.add(midRail, midRailTrim, botRail, outerStile, innerStile);

      // Sleek anthracite wrought-iron cresting rods rising smoothly toward center arch (skip outline so speculars separate crisply)
      for (let i = 1; i <= 6; i++) {
        const frac = i / 7;
        const barZ = dirSign * (frac * leafW);
        const archH = 0.62 + frac * 0.24;
        const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.019, archH, 10), ironMat);
        bar.position.set(0, 1.32 + archH * 0.5, barZ);
        bar.castShadow = true;
        bar.userData.__skipAnimeOutline = true;
        const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.02, 8), brushedBronzeMat);
        collar.position.set(0, 1.32 + archH - 0.08, barZ);
        collar.userData.__skipAnimeOutline = true;
        const finial = new THREE.Mesh(new THREE.SphereGeometry(0.027, 8, 6), brassMat);
        finial.scale.set(1, 1.28, 1);
        finial.position.set(0, 1.34 + archH, barZ);
        finial.userData.__skipAnimeOutline = true;
        pivot.add(bar, collar, finial);
      }
      // Sleek arched top rail
      const topBar = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.055, leafW + 0.04), ironMat);
      topBar.position.set(0, 2.06, cz);
      topBar.rotation.x = -dirSign * 0.17;
      topBar.userData.__skipAnimeOutline = true;
      pivot.add(topBar);

      this.group.add(pivot);
    };
    buildMainGateLeaf(this.mainGateLeftPivot, 2.06, 1);
    buildMainGateLeaf(this.mainGateRightPivot, 4.94, -1);

    // Double Arched Wrought-Iron & Bronze Carriage Driveway Gate (z: 7.7 .. 10.9, swings wide with estate gate!)
    const buildDriveGateLeaf = (pivot: THREE.Group, pivotZ: number, dirSign: 1 | -1) => {
      pivot.position.set(fX, 0, pivotZ);
      const leafW = 1.56;
      const cz = dirSign * (leafW * 0.5);
      const oakBase = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.64, leafW - 0.06), oakBattenMat);
      oakBase.position.set(0, 0.36, cz);
      oakBase.castShadow = true;
      pivot.add(oakBase);
      const drivePlanks = 6;
      const dPitch = (leafW - 0.12) / drivePlanks;
      for (const sideX of [-1, 1] as const) {
        for (let p = 0; p < drivePlanks; p++) {
          const plank = new THREE.Mesh(
            new THREE.BoxGeometry(0.024, 0.54, dPitch - 0.024),
            p % 2 === 0 ? oakRailMat : oakGateMat
          );
          plank.position.set(sideX * 0.056, 0.37, dirSign * (0.06 + dPitch * (p + 0.5)));
          plank.castShadow = true;
          pivot.add(plank);
        }
        const esc = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.22, 0.065), brushedBronzeMat);
        esc.position.set(sideX * 0.072, 0.54, dirSign * (leafW - 0.12));
        pivot.add(esc);
      }
      const midRail = new THREE.Mesh(new THREE.BoxGeometry(0.135, 0.085, leafW), ironMat);
      midRail.position.set(0, 0.72, cz);
      const midTrim = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.018, leafW - 0.02), brushedBronzeMat);
      midTrim.position.set(0, 0.755, cz);
      const crest = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.22, 0.22), brushedBronzeMat);
      crest.position.set(0, 1.2, dirSign * (leafW * 0.6));
      pivot.add(midRail, midTrim, crest);
      for (let i = 1; i <= 6; i++) {
        const frac = i / 7;
        const barZ = dirSign * (frac * leafW);
        const archH = 1.05 + frac * 0.35;
        const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.020, archH, 10), ironMat);
        bar.position.set(0, 0.72 + archH * 0.5, barZ);
        bar.castShadow = true;
        bar.userData.__skipAnimeOutline = true;
        const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.02, 8), brushedBronzeMat);
        collar.position.set(0, 0.72 + archH - 0.09, barZ);
        collar.userData.__skipAnimeOutline = true;
        const finial = new THREE.Mesh(new THREE.SphereGeometry(0.026, 8, 6), brassMat);
        finial.scale.set(1, 1.25, 1);
        finial.position.set(0, 0.74 + archH, barZ);
        finial.userData.__skipAnimeOutline = true;
        pivot.add(bar, collar, finial);
      }
      const driveTopBar = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.05, leafW + 0.02), ironMat);
      driveTopBar.position.set(0, 1.94, cz);
      driveTopBar.rotation.x = -dirSign * 0.22;
      driveTopBar.userData.__skipAnimeOutline = true;
      pivot.add(driveTopBar);
      this.group.add(pivot);
    };
    buildDriveGateLeaf(this.driveGateLeftPivot, 7.72, 1);
    buildDriveGateLeaf(this.driveGateRightPivot, 10.88, -1);

    // Gate Intercom Panel seated flush on Left Front Wall (street face -X)
    addBox(0.055, 0.34, 0.19, bronzeMat, -12.405, 1.25, 1.15, false);
    addBox(0.02, 0.28, 0.145, brushedMetalMat, -12.432, 1.25, 1.15, false);
    // Small dark camera eye & horizontal speaker grille slats
    const icomLens = addBox(0.016, 0.036, 0.036, ironMat, -12.444, 1.33, 1.15, false);
    icomLens.userData.__skipAnimeOutline = true;
    for (const gy of [1.26, 1.24, 1.22]) {
      const slat = addBox(0.014, 0.008, 0.095, ironMat, -12.443, gy, 1.15, false);
      slat.userData.__skipAnimeOutline = true;
    }
    const icomBtn = addBox(0.018, 0.034, 0.052, brassMat, -12.445, 1.155, 1.15, false);
    icomBtn.userData.__skipAnimeOutline = true;

    // Refined Weathered-Bronze, Brushed-Metal & Slate Postbox outside Main Gate Right Wall (holds gate_key + Insurance Notice!)
    // Grounded contact skirt + cast-stone plinth + stepped pedestal collars
    addBox(0.34, 0.06, 0.34, splashPlinthMat, -12.68, 0.04, 6.05, false);
    addBox(0.28, 0.1, 0.28, plinthStoneMat, -12.68, 0.1, 6.05, false);
    addBox(0.21, 0.038, 0.21, mailboxBodyMat, -12.68, 0.162, 6.05, false);
    addBox(0.175, 0.022, 0.175, brushedBronzeMat, -12.68, 0.19, 6.05, false);
    addBox(0.135, 0.035, 0.135, mailboxBodyMat, -12.68, 0.215, 6.05, false);
    addBox(0.096, 0.72, 0.096, mailboxBodyMat, -12.68, 0.58, 6.05, false);
    // Mid pedestal collar ring for extra silhouette relief
    addBox(0.13, 0.022, 0.13, brushedBronzeMat, -12.68, 0.58, 6.05, false);
    // Upper pedestal neck collar + mounting saddle
    addBox(0.145, 0.028, 0.145, brushedBronzeMat, -12.68, 0.915, 6.05, false);
    addBox(0.20, 0.036, 0.22, mailboxBodyMat, -12.68, 0.946, 6.05, false);
    // Main postbox body + beveled brushed-bronze skirt, rim, corner posts & side inset trim
    addBox(0.3, 0.31, 0.36, mailboxBodyMat, -12.68, 1.12, 6.05, false);
    addBox(0.322, 0.022, 0.382, brushedBronzeMat, -12.68, 0.975, 6.05, false);
    addBox(0.322, 0.024, 0.382, brushedBronzeMat, -12.68, 1.258, 6.05, false);
    for (const cxOff of [-0.146, 0.146]) {
      for (const czOff of [-0.176, 0.176]) {
        const corner = addBox(0.022, 0.275, 0.022, brushedBronzeMat, -12.68 + cxOff, 1.116, 6.05 + czOff, false);
        corner.userData.__skipAnimeOutline = true;
      }
    }
    for (const szOff of [-0.184, 0.184]) {
      const sideFrame = addBox(0.2, 0.19, 0.012, brushedBronzeMat, -12.68, 1.115, 6.05 + szOff, false);
      sideFrame.userData.__skipAnimeOutline = true;
      const sideInset = addBox(0.175, 0.165, 0.014, bronzeMat, -12.68, 1.115, 6.05 + szOff, false);
      sideInset.userData.__skipAnimeOutline = true;
    }
    // Stepped slate roof cap with bronze overhang lip
    addBox(0.365, 0.042, 0.425, this.ridgeMat, -12.68, 1.292, 6.05, false);
    addBox(0.375, 0.012, 0.435, brushedBronzeMat, -12.68, 1.272, 6.05, false);
    addBox(0.28, 0.032, 0.34, this.ridgeMat, -12.68, 1.326, 6.05, false);

    this.mailboxFlap.position.set(-12.835, 1.12, 6.05);
    const flapPlate = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.2, 0.28), mailboxBodyMat);
    const flapBevelTop = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.014, 0.292), brushedBronzeMat);
    flapBevelTop.position.set(-0.004, 0.098, 0);
    const flapBevelBot = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.014, 0.292), brushedBronzeMat);
    flapBevelBot.position.set(-0.004, -0.098, 0);
    const flapBevelL = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.21, 0.014), brushedBronzeMat);
    flapBevelL.position.set(-0.004, 0, -0.14);
    const flapBevelR = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.21, 0.014), brushedBronzeMat);
    flapBevelR.position.set(-0.004, 0, 0.14);
    const flapSlotHood = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.03, 0.21), brushedMetalMat);
    flapSlotHood.position.set(-0.008, 0.052, 0);
    const flapSlotThroat = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.012, 0.18), ironMat);
    flapSlotThroat.position.set(-0.01, 0.048, 0);
    const flapNameFrame = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.042, 0.124), brushedBronzeMat);
    flapNameFrame.position.set(-0.006, -0.046, 0);
    const flapNameplate = new THREE.Mesh(new THREE.BoxGeometry(0.031, 0.028, 0.106), this.stoneMat);
    flapNameplate.position.set(-0.008, -0.046, 0);
    const flapLockBase = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.02, 10), brushedBronzeMat);
    flapLockBase.rotation.z = Math.PI * 0.5;
    flapLockBase.position.set(-0.011, 0.005, 0.082);
    const flapKnob = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.018, 0.05), brassMat);
    flapKnob.position.set(-0.014, 0.005, 0);
    for (const part of [
      flapBevelTop,
      flapBevelBot,
      flapBevelL,
      flapBevelR,
      flapSlotHood,
      flapSlotThroat,
      flapNameFrame,
      flapNameplate,
      flapLockBase,
      flapKnob,
    ]) {
      part.userData.__skipAnimeOutline = true;
    }
    this.mailboxFlap.add(
      flapPlate,
      flapBevelTop,
      flapBevelBot,
      flapBevelL,
      flapBevelR,
      flapSlotHood,
      flapSlotThroat,
      flapNameFrame,
      flapNameplate,
      flapLockBase,
      flapKnob
    );
    this.group.add(this.mailboxFlap);

    // =========================================================================
    // 8. LEFT WING GARDEN: KOI POND, BRIDGE, HEXAGONAL GAZEBO, FOUNTAIN & LANTERNS
    // =========================================================================
    const pondCX = -6.0;
    const pondCZ = -2.8;

    const pondBedMat = new THREE.MeshStandardMaterial({ color: '#2b6777', roughness: 0.92 });
    const pondBedGeo = new THREE.CylinderGeometry(2.65, 2.45, 0.08, 24);
    pondBedGeo.scale(1.15, 1.0, 0.85);
    const pondBed = new THREE.Mesh(pondBedGeo, pondBedMat);
    pondBed.position.set(pondCX, 0.04, pondCZ);
    this.group.add(pondBed);

    const pondWaterGeo = new THREE.CylinderGeometry(2.58, 2.4, 0.1, 24);
    pondWaterGeo.scale(1.13, 1.0, 0.83);
    const pondWaterMat = new THREE.MeshPhysicalMaterial({
      color: '#5ec5e8',
      roughness: 0.1,
      metalness: 0.05,
      transparent: true,
      opacity: 0.78,
      clearcoat: 0.9,
      depthWrite: false,
    });
    const pondWater = new THREE.Mesh(pondWaterGeo, pondWaterMat);
    pondWater.userData.__skipAnimeOutline = true;
    pondWater.position.set(pondCX, 0.11, pondCZ);
    this.group.add(pondWater);

    const mossStoneMat = mats.toon('#8a877d', 'pondRock');
    for (let i = 0; i < 20; i++) {
      const ang = (i / 20) * Math.PI * 2;
      const rx = pondCX + Math.cos(ang) * 2.95;
      const rz = pondCZ + Math.sin(ang) * 2.15;
      const rSize = 0.26 + (i % 3) * 0.09;
      const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(rSize, 0), mossStoneMat);
      rock.scale.set(1.15, 0.72, 1.0);
      rock.position.set(rx, 0.17, rz);
      rock.rotation.y = ang;
      rock.castShadow = true;
      this.group.add(rock);
    }
    const lilyMat = mats.toon('#4c9e48', 'lilyPad');
    const lotusMat = mats.toon('#f799bc', 'lotus');
    for (const [lx, lz, hasBloom] of [
      [-6.8, -2.2, true],
      [-5.1, -3.3, true],
      [-5.5, -2.1, false],
      [-6.6, -3.5, false],
    ] as Array<[number, number, boolean]>) {
      const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.025, 12), lilyMat);
      pad.position.set(lx, 0.17, lz);
      this.group.add(pad);
      if (hasBloom) {
        const flower = new THREE.Mesh(new THREE.DodecahedronGeometry(0.08, 0), lotusMat);
        flower.position.set(lx, 0.22, lz);
        this.group.add(flower);
      }
    }

    this.localColliders.push({
      minX: pondCX - 2.6,
      maxX: pondCX + 2.6,
      minY: 0,
      maxY: 0.75,
      minZ: pondCZ - 1.85,
      maxZ: pondCZ + 1.85,
    });

    // Arched Red-Oak Japanese Garden Bridge spanning West edge of Koi Pond
    const bridgeX = -7.6;
    for (let s = -4; s <= 4; s++) {
      const frac = s / 4;
      const bz = pondCZ + frac * 1.35;
      const archY = 0.2 + (1 - frac * frac) * 0.28;
      addBox(1.12, 0.09, 0.34, this.trimMat, bridgeX, archY, bz, false);
    }
    for (const railSide of [-0.52, 0.52]) {
      const postTops: Array<{ y: number; z: number }> = [];
      for (let p = -2; p <= 2; p++) {
        const pf = p / 2;
        const py = 0.42 + (1 - pf * pf) * 0.28;
        const pz = pondCZ + pf * 1.3;
        addBox(0.07, 0.48, 0.07, this.trimMat, bridgeX + railSide, py, pz, false);
        postTops.push({ y: py + 0.24, z: pz });
      }
      for (let i = 0; i < postTops.length - 1; i++) {
        const a = postTops[i];
        const b = postTops[i + 1];
        const dy = b.y - a.y;
        const dz = b.z - a.z;
        const segLen = Math.hypot(dy, dz) + 0.05;
        const seg = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.065, segLen), this.trimMat);
        seg.position.set(bridgeX + railSide, (a.y + b.y) * 0.5, (a.z + b.z) * 0.5);
        seg.rotation.x = -Math.atan2(dy, dz);
        seg.castShadow = true;
        seg.receiveShadow = true;
        this.group.add(seg);
      }
    }

    // Hexagonal Purple-Roofed Garden Gazebo Pavilion beside Koi Pond (matches Panel A!)
    const gazX = -10.1;
    const gazZ = -4.55;
    const gazDeck = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.24, 0.18, 6), this.stoneMat);
    gazDeck.position.set(gazX, 0.09, gazZ);
    gazDeck.castShadow = true;
    this.group.add(gazDeck);
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2;
      const px = gazX + Math.cos(ang) * 0.94;
      const pz = gazZ + Math.sin(ang) * 0.94;
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 1.95, 8), this.trimMat);
      post.position.set(px, 1.15, pz);
      post.castShadow = true;
      this.group.add(post);
    }
    addBox(1.1, 0.1, 0.42, this.trimMat, gazX, 0.5, gazZ, false);
    const gazRoof = new THREE.Mesh(new THREE.ConeGeometry(1.5, 0.95, 6), this.roofMat);
    gazRoof.position.set(gazX, 2.56, gazZ);
    gazRoof.castShadow = true;
    const gazFinial = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), brassMat);
    gazFinial.position.set(gazX, 3.06, gazZ);
    this.group.add(gazRoof, gazFinial);
    this.localColliders.push({
      minX: gazX - 1.05,
      maxX: gazX + 1.05,
      minY: 0,
      maxY: 2.2,
      minZ: gazZ - 1.05,
      maxZ: gazZ + 1.05,
    });

    // Tiered Stone Fountain on North-East Garden Lawn
    const fBase = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.76, 0.36, 12), this.stoneMat);
    fBase.position.set(-2.5, 0.2, -2.8);
    const fCol = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 0.85, 10), this.stoneMat);
    fCol.position.set(-2.5, 0.75, -2.8);
    const fBasin = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.26, 0.22, 12), this.stoneMat);
    fBasin.position.set(-2.5, 1.18, -2.8);
    const fTopOrb = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), this.stoneMat);
    fTopOrb.position.set(-2.5, 1.38, -2.8);
    this.group.add(fBase, fCol, fBasin, fTopOrb);

    // 5 Animated Koi Fish
    const koiColors = ['#f06828', '#faf8f2', '#e84e2a', '#f2a43a', '#f5f2eb'];
    const koiBodyGeo = new THREE.ConeGeometry(0.1, 0.4, 6);
    koiBodyGeo.rotateX(Math.PI / 2);
    for (let i = 0; i < koiColors.length; i++) {
      const fish = new THREE.Mesh(koiBodyGeo, mats.toon(koiColors[i], `h4_koi_${i}`));
      fish.position.set(pondCX, 0.14, pondCZ);
      this.group.add(fish);
      this.koiFish.push({
        mesh: fish,
        cx: pondCX + (i % 2 === 0 ? -0.35 : 0.35),
        cz: pondCZ + ((i % 3) - 1) * 0.25,
        rx: 1.15 + (i % 3) * 0.25,
        rz: 0.7 + (i % 2) * 0.25,
        speed: 0.55 + i * 0.14,
        phase: i * 1.35,
      });
    }

    // 3 Sculpted Stone Lanterns (Lantern #2 cap twists open -> Part 1: part_h4_lantern!)
    const buildLantern = (lx: number, lz: number, hasPuzzleCap: boolean) => {
      const lg = new THREE.Group();
      lg.position.set(lx, 0, lz);
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 0.22, 6), this.stoneMat);
      base.position.y = 0.11;
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.17, 0.64, 6), this.stoneMat);
      post.position.y = 0.54;
      const tray = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.2, 0.12, 6), this.stoneMat);
      tray.position.y = 0.9;
      const chamber = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.26, 6), this.stoneMat);
      chamber.position.y = 1.06;
      const glowCore = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.18, 6), warmWinMat);
      glowCore.position.y = 1.06;
      lg.add(base, post, tray, chamber, glowCore);

      const capMesh = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.26, 6), this.ridgeMat);
      const finial = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), this.ridgeMat);
      if (hasPuzzleCap) {
        this.lantern2CapPivot.position.set(0, 1.18, 0);
        capMesh.position.y = 0.13;
        finial.position.y = 0.28;
        this.lantern2CapPivot.add(capMesh, finial);
        lg.add(this.lantern2CapPivot);
      } else {
        capMesh.position.y = 1.31;
        finial.position.y = 1.46;
        lg.add(capMesh, finial);
      }
      this.group.add(lg);
      this.localColliders.push({
        minX: lx - 0.3,
        maxX: lx + 0.3,
        minY: 0,
        maxY: 1.45,
        minZ: lz - 0.3,
        maxZ: lz + 0.3,
      });
    };
    buildLantern(-10.2, -0.6, false);
    buildLantern(-7.8, 0.25, true); // Lantern #2 -> twists open to reveal Part 1!
    buildLantern(-3.2, -4.9, false);

    // Part 1 glowing gear core inside Lantern #2
    this.lanternPartOrb = new THREE.Group();
    const orbCore = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.11, 0),
      new THREE.MeshStandardMaterial({
        color: '#fbbf24',
        emissive: '#f59e0b',
        emissiveIntensity: 0.78,
        metalness: 0.55,
        roughness: 0.2,
      })
    );
    this.lanternPartOrb.add(orbCore);
    this.lanternPartOrb.position.set(-7.8, 1.14, 0.25);
    this.lanternPartOrb.visible = false;
    this.group.add(this.lanternPartOrb);

    // Helper: smooth tapered organic branch/trunk tube (zero disconnected stacked cylinders!)
    const buildTaperedTube = (
      points: THREE.Vector3[],
      rStart: number,
      rEnd: number,
      tubularSegs: number,
      radialSegs: number,
      mat: THREE.Material
    ): THREE.Mesh => {
      const curve = new THREE.CatmullRomCurve3(points);
      const geo = new THREE.TubeGeometry(curve, tubularSegs, 1.0, radialSegs, false);
      const pos = geo.attributes.position;
      const center = new THREE.Vector3();
      const v = new THREE.Vector3();
      for (let i = 0; i <= tubularSegs; i++) {
        const t = i / tubularSegs;
        curve.getPointAt(t, center);
        // Natural flared buttress root base easing into gentle botanical taper
        const rootFlare = t < 0.14 ? Math.pow(1 - t / 0.14, 2) * rStart * 0.42 : 0;
        const r = rStart + (rEnd - rStart) * Math.pow(t, 0.85) + rootFlare;
        for (let j = 0; j <= radialSegs; j++) {
          const idx = i * (radialSegs + 1) + j;
          v.fromBufferAttribute(pos, idx).sub(center).multiplyScalar(r).add(center);
          pos.setXYZ(idx, v.x, v.y, v.z);
        }
      }
      geo.computeVertexNormals();
      const mesh = new THREE.Mesh(geo, mat);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      return mesh;
    };

    // Cloud-Pruned Japanese Black Pines (Niwaki) — continuous gnarled S-curved trunks + seamless limbs + crisp needle terraces
    const pineBarkMat = mats.treeBark('dark_pine');
    const pineMatA = mats.botanicalFoliage('pine', 'dark');
    const pineMatB = mats.botanicalFoliage('pine', 'mid');
    const pinePadGeo = createPineNeedleFanGeometry();
    const gardenRockMat = mats.toon('#7d7a72', 'niwakiRock');

    const buildNiwakiPine = (tx: number, tz: number, scale = 1.0, rotY = 0) => {
      const tg = new THREE.Group();
      tg.position.set(tx, 0, tz);
      tg.rotation.y = rotY;
      tg.scale.setScalar(scale);

      // Continuous S-curved main trunk rising from flared roots at y = -0.04 to crown apex
      const trunkPts = [
        new THREE.Vector3(0.0, -0.04, 0.0),
        new THREE.Vector3(0.14, 0.62, 0.04),
        new THREE.Vector3(-0.18, 1.38, -0.06),
        new THREE.Vector3(0.06, 2.15, 0.05),
        new THREE.Vector3(-0.08, 2.92, -0.02),
      ];
      tg.add(buildTaperedTube(trunkPts, 0.21, 0.065, 22, 10, pineBarkMat));

      // Mossy garden accent boulders anchored cleanly around root base
      for (const [rx, rz, rsx, rsy, rsz] of [
        [-0.32, 0.16, 0.22, 0.13, 0.18],
        [0.26, -0.22, 0.18, 0.11, 0.15],
      ]) {
        const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(1.0, 0), gardenRockMat);
        rock.scale.set(rsx, rsy, rsz);
        rock.position.set(rx, rsy * 0.45, rz);
        rock.rotation.y = rx * 5.2;
        rock.castShadow = true;
        rock.receiveShadow = true;
        tg.add(rock);
      }

      // 4 curved gnarled limbs starting strictly inside trunk core & terminating inside needle pads
      const branches: Array<{ pts: THREE.Vector3[]; padPos: THREE.Vector3; padScale: number; light: boolean }> = [
        {
          pts: [
            new THREE.Vector3(-0.11, 1.32, -0.04),
            new THREE.Vector3(-0.56, 1.48, 0.14),
            new THREE.Vector3(-0.92, 1.72, 0.20),
          ],
          padPos: new THREE.Vector3(-0.96, 1.82, 0.22),
          padScale: 0.72,
          light: false,
        },
        {
          pts: [
            new THREE.Vector3(-0.02, 1.86, 0.02),
            new THREE.Vector3(0.46, 2.02, -0.18),
            new THREE.Vector3(0.84, 2.22, -0.24),
          ],
          padPos: new THREE.Vector3(0.88, 2.30, -0.24),
          padScale: 0.68,
          light: true,
        },
        {
          pts: [
            new THREE.Vector3(0.02, 2.30, 0.03),
            new THREE.Vector3(-0.34, 2.46, -0.34),
            new THREE.Vector3(-0.58, 2.66, -0.52),
          ],
          padPos: new THREE.Vector3(-0.60, 2.74, -0.54),
          padScale: 0.62,
          light: false,
        },
        {
          pts: [
            new THREE.Vector3(-0.04, 2.64, -0.01),
            new THREE.Vector3(0.24, 2.78, 0.30),
            new THREE.Vector3(0.38, 2.94, 0.44),
          ],
          padPos: new THREE.Vector3(0.38, 3.00, 0.44),
          padScale: 0.56,
          light: true,
        },
      ];
      for (let i = 0; i < branches.length; i++) {
        const br = branches[i];
        tg.add(buildTaperedTube(br.pts, 0.082, 0.032, 12, 7, pineBarkMat));
        // Double-stacked soft cloud-pruned needle terrace (shaded underside + sunlit cap)
        const basePad = new THREE.Mesh(pinePadGeo, pineMatA);
        basePad.scale.setScalar(br.padScale);
        basePad.position.copy(br.padPos);
        basePad.rotation.y = i * 1.65;
        basePad.castShadow = true;
        basePad.receiveShadow = true;
        basePad.userData.__skipAnimeOutline = true;
        tg.add(basePad);

        const capPad = new THREE.Mesh(pinePadGeo, br.light ? pineMatB : pineMatA);
        capPad.scale.setScalar(br.padScale * 0.78);
        capPad.position.set(br.padPos.x, br.padPos.y + 0.16, br.padPos.z);
        capPad.rotation.y = i * 1.65 + 0.85;
        capPad.receiveShadow = true;
        capPad.userData.__skipAnimeOutline = true;
        tg.add(capPad);
      }

      // Crown apex needle terrace cleanly capping main trunk
      const apexLow = new THREE.Mesh(pinePadGeo, pineMatA);
      apexLow.scale.setScalar(0.82);
      apexLow.position.set(-0.08, 3.04, -0.02);
      apexLow.rotation.y = 0.4;
      apexLow.castShadow = true;
      apexLow.receiveShadow = true;
      apexLow.userData.__skipAnimeOutline = true;
      const apexHigh = new THREE.Mesh(pinePadGeo, pineMatB);
      apexHigh.scale.setScalar(0.64);
      apexHigh.position.set(-0.06, 3.22, 0.0);
      apexHigh.rotation.y = 1.9;
      apexHigh.receiveShadow = true;
      apexHigh.userData.__skipAnimeOutline = true;
      tg.add(apexLow, apexHigh);

      this.group.add(tg);
      this.localColliders.push({
        minX: tx - 0.34 * scale,
        maxX: tx + 0.34 * scale,
        minY: 0,
        maxY: 3.1 * scale,
        minZ: tz - 0.34 * scale,
        maxZ: tz + 0.34 * scale,
      });
    };

    // Graceful Japanese Maple (Momiji) — open-lawn accent beside the front courtyard walk & koi pond
    const mapleBarkMat = mats.treeBark('broadleaf');
    const mapleDarkMat = mats.botanicalFoliage('maple', 'dark');
    const mapleMidMat = mats.botanicalFoliage('maple', 'mid');
    const mapleSunMat = mats.botanicalFoliage('maple', 'sun');
    const leafClusterGeo = createBotanicalLeafClusterGeometry();

    const buildGardenMaple = (tx: number, tz: number, scale = 1.0, rotY = 0) => {
      const tg = new THREE.Group();
      tg.position.set(tx, 0, tz);
      tg.rotation.y = rotY;
      tg.scale.setScalar(scale);

      const trunkPts = [
        new THREE.Vector3(0.0, -0.04, 0.0),
        new THREE.Vector3(-0.08, 0.68, 0.06),
        new THREE.Vector3(0.06, 1.42, -0.04),
        new THREE.Vector3(-0.02, 2.02, 0.02),
      ];
      tg.add(buildTaperedTube(trunkPts, 0.16, 0.06, 18, 9, mapleBarkMat));

      const forkConfigs: Array<{ pts: THREE.Vector3[]; clusterPos: THREE.Vector3; sc: number; shade: 'dark' | 'mid' | 'sun' }> = [
        {
          pts: [new THREE.Vector3(0.02, 1.38, -0.02), new THREE.Vector3(0.46, 1.84, 0.24), new THREE.Vector3(0.84, 2.26, 0.38)],
          clusterPos: new THREE.Vector3(0.82, 2.38, 0.36),
          sc: 0.78,
          shade: 'mid',
        },
        {
          pts: [new THREE.Vector3(0.03, 1.44, -0.03), new THREE.Vector3(-0.48, 1.88, 0.18), new THREE.Vector3(-0.82, 2.32, 0.32)],
          clusterPos: new THREE.Vector3(-0.80, 2.44, 0.30),
          sc: 0.74,
          shade: 'dark',
        },
        {
          pts: [new THREE.Vector3(0.01, 1.56, -0.02), new THREE.Vector3(0.18, 2.06, -0.44), new THREE.Vector3(0.36, 2.48, -0.74)],
          clusterPos: new THREE.Vector3(0.34, 2.58, -0.72),
          sc: 0.72,
          shade: 'mid',
        },
        {
          pts: [new THREE.Vector3(-0.02, 1.66, 0.01), new THREE.Vector3(-0.34, 2.16, -0.34), new THREE.Vector3(-0.56, 2.56, -0.58)],
          clusterPos: new THREE.Vector3(-0.54, 2.66, -0.56),
          sc: 0.70,
          shade: 'sun',
        },
      ];
      for (let i = 0; i < forkConfigs.length; i++) {
        const fk = forkConfigs[i];
        tg.add(buildTaperedTube(fk.pts, 0.068, 0.024, 10, 7, mapleBarkMat));
        const mat = fk.shade === 'dark' ? mapleDarkMat : fk.shade === 'sun' ? mapleSunMat : mapleMidMat;
        const c = new THREE.Mesh(leafClusterGeo, mat);
        c.scale.setScalar(fk.sc);
        c.position.copy(fk.clusterPos);
        c.rotation.y = i * 1.45;
        c.castShadow = true;
        c.receiveShadow = true;
        c.userData.__skipAnimeOutline = true;
        tg.add(c);
      }
      // Soft sunlit crown dome
      const crownMid = new THREE.Mesh(leafClusterGeo, mapleMidMat);
      crownMid.scale.setScalar(0.88);
      crownMid.position.set(0.02, 2.74, 0.02);
      crownMid.rotation.y = 0.6;
      crownMid.castShadow = true;
      crownMid.receiveShadow = true;
      crownMid.userData.__skipAnimeOutline = true;
      const crownSun = new THREE.Mesh(leafClusterGeo, mapleSunMat);
      crownSun.scale.setScalar(0.72);
      crownSun.position.set(0.08, 3.06, -0.04);
      crownSun.rotation.y = 2.1;
      crownSun.receiveShadow = true;
      crownSun.userData.__skipAnimeOutline = true;
      tg.add(crownMid, crownSun);

      this.group.add(tg);
      this.localColliders.push({
        minX: tx - 0.28 * scale,
        maxX: tx + 0.28 * scale,
        minY: 0,
        maxY: 2.9 * scale,
        minZ: tz - 0.28 * scale,
        maxZ: tz + 0.28 * scale,
      });
    };

    // Verified open-lawn placements (zero overlap with villa, garage, driveway, gazebo, pond, lanterns, fountain, or walls!)
    buildNiwakiPine(-9.6, 1.0, 0.82, 0.35);
    buildNiwakiPine(-7.45, -5.1, 0.78, 2.15);
    buildGardenMaple(-4.95, 0.68, 0.84, 0.9);

    const shrubGeo = createBotanicalLeafClusterGeometry();
    const shrubMatDark = mats.botanicalFoliage('bush', 'dark');
    const shrubMatMid = mats.botanicalFoliage('bush', 'mid');
    for (const [hx, hz, sc, bloomColor] of [
      [-10.9, 0.9, 0.56, '#f472b6'],
      [-10.8, 6.2, 0.52, '#fb7185'],
      [-2.2, 1.15, 0.50, '#f9a8d4'],
      [-2.2, 5.45, 0.48, '#fcd34d'],
      [-6.2, 5.85, 0.54, '#f472b6'],
      [-9.0, -5.3, 0.56, '#fb7185'],
      [-4.2, -5.25, 0.50, '#f9a8d4'],
    ] as Array<[number, number, number, string | null]>) {
      const bushBase = new THREE.Mesh(shrubGeo, shrubMatDark);
      bushBase.scale.set(sc * 1.08, sc * 0.84, sc * 1.02);
      bushBase.position.set(hx, sc * 0.48, hz);
      bushBase.rotation.y = hx * 1.3 + hz;
      bushBase.castShadow = true;
      bushBase.receiveShadow = true;
      bushBase.userData.__skipAnimeOutline = true;
      const bushTop = new THREE.Mesh(shrubGeo, shrubMatMid);
      bushTop.scale.set(sc * 0.82, sc * 0.68, sc * 0.80);
      bushTop.position.set(hx + 0.06, sc * 0.66, hz - 0.04);
      bushTop.rotation.y = hx * 2.1 + hz + 1.2;
      bushTop.receiveShadow = true;
      bushTop.userData.__skipAnimeOutline = true;
      this.group.add(bushBase, bushTop);
      if (bloomColor) {
        const flMat = mats.toon(bloomColor, `fl_${hx}_${hz}`);
        for (let b = 0; b < 5; b++) {
          const ang = (b / 5) * Math.PI * 2 + hx;
          const r = sc * (0.34 + (b % 2) * 0.14);
          const fl = new THREE.Mesh(new THREE.SphereGeometry(0.036, 7, 6), flMat);
          fl.position.set(hx + Math.cos(ang) * r, sc * (0.72 + (b % 2) * 0.12), hz + Math.sin(ang) * r);
          fl.userData.__skipAnimeOutline = true;
          this.group.add(fl);
        }
      }
    }

    // Exterior Garage Wall Junction Box #2 (disables exterior cam dome briefly)
    addBox(0.36, 0.44, 0.14, shutterMat, -1.8, 1.35, 6.08, false);
    addBox(0.14, 0.14, 0.16, ironMat, -1.8, 1.35, 6.06, false);

    // Grounded dark-bronze outdoor conduit strip linking junction box to eave & villa plinth corner
    const addConduitClamp = (cx: number, cy: number, cz: number, vertical: boolean) => {
      const clamp = addBox(
        vertical ? 0.072 : 0.024,
        vertical ? 0.024 : 0.068,
        0.044,
        ironMat,
        cx,
        cy,
        cz,
        false,
        false
      );
      clamp.userData.__skipAnimeOutline = true;
    };
    const conduitUp = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.017, 1.44, 8), bronzeMat);
    conduitUp.position.set(-1.8, 2.28, 6.055);
    conduitUp.castShadow = true;
    conduitUp.userData.__skipAnimeOutline = true;
    this.group.add(conduitUp);
    for (const cy of [1.82, 2.28, 2.74]) addConduitClamp(-1.8, cy, 6.068, true);

    const conduitDown = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.017, 0.80, 8), bronzeMat);
    conduitDown.position.set(-1.8, 0.74, 6.055);
    conduitDown.userData.__skipAnimeOutline = true;
    this.group.add(conduitDown);
    for (const cy of [0.56, 0.94]) addConduitClamp(-1.8, cy, 6.068, true);
    const conduitElbow = addBox(0.068, 0.068, 0.062, ironMat, -1.8, 0.34, 6.058, false, false);
    conduitElbow.userData.__skipAnimeOutline = true;
    const conduitRunLen = 1.88;
    const conduitRun = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, conduitRunLen, 8), bronzeMat);
    conduitRun.rotation.z = Math.PI * 0.5;
    conduitRun.position.set(-0.86, 0.34, 6.055);
    conduitRun.userData.__skipAnimeOutline = true;
    this.group.add(conduitRun);
    for (const cx of [-1.42, -0.86, -0.32]) addConduitClamp(cx, 0.34, 6.068, false);

    // Slim dark-bronze vertical rainwater downspouts with collector hoppers, wall brackets & stone splash blocks
    const addDownspout = (px: number, pz: number, topY: number) => {
      const botY = 0.14;
      const pipeH = topY - botY;
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, pipeH, 10), bronzeMat);
      pipe.position.set(px, botY + pipeH * 0.5, pz);
      pipe.castShadow = true;
      pipe.receiveShadow = true;
      pipe.userData.__skipAnimeOutline = true;
      this.group.add(pipe);

      // Collector hopper tucked under eave fascia + gooseneck return toward wall
      const hopper = addBox(0.135, 0.14, 0.14, bronzeMat, px + 0.01, topY - 0.08, pz, false);
      hopper.userData.__skipAnimeOutline = true;
      const hopperRim = addBox(0.165, 0.026, 0.165, ironMat, px + 0.01, topY - 0.005, pz, false);
      hopperRim.userData.__skipAnimeOutline = true;
      const neck = addBox(0.09, 0.055, 0.064, bronzeMat, px + 0.055, topY - 0.02, pz, false, false);
      neck.userData.__skipAnimeOutline = true;

      // Three horizontal wall-bracket strap bands anchoring straight back into wall masonry
      for (const frac of [0.18, 0.50, 0.80]) {
        const by = botY + pipeH * frac;
        const strap = addBox(0.084, 0.032, 0.088, ironMat, px + 0.008, by, pz, false, false);
        const anchor = addBox(0.105, 0.024, 0.042, bronzeMat, px + 0.06, by, pz, false, false);
        strap.userData.__skipAnimeOutline = true;
        anchor.userData.__skipAnimeOutline = true;
      }

      // Angled discharge elbow over a grounded cast-stone splash block
      const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.062, 0.068), bronzeMat);
      shoe.position.set(px - 0.045, botY - 0.008, pz);
      shoe.rotation.z = 0.42;
      shoe.castShadow = true;
      shoe.userData.__skipAnimeOutline = true;
      this.group.add(shoe);

      const splash = addBox(0.32, 0.055, 0.24, plinthStoneMat, px - 0.11, 0.082, pz, false);
      splash.userData.__skipAnimeOutline = true;
    };
    addDownspout(0.085, -3.72, 3.46); // Villa front-left NW corner beside quoin
    addDownspout(0.085, 5.48, 3.46);  // Villa front portico south flank
    addDownspout(-3.89, 11.92, 3.06); // Garage front-right SW pier corner

    // Subtle dark architectural wall-vent louvers on lower masonry facades
    const addWallVent = (vx: number, vy: number, vz: number, rotY: number, vw: number, vh: number) => {
      const vg = new THREE.Group();
      vg.position.set(vx, vy, vz);
      vg.rotation.y = rotY;
      const frame = new THREE.Mesh(new THREE.BoxGeometry(vw, vh, 0.034), ironMat);
      const back = new THREE.Mesh(new THREE.BoxGeometry(vw - 0.044, vh - 0.044, 0.018), darkBayMat);
      back.position.set(0, 0, 0.012);
      frame.userData.__skipAnimeOutline = true;
      back.userData.__skipAnimeOutline = true;
      vg.add(frame, back);
      const slats = 5;
      for (let i = 0; i < slats; i++) {
        const sy = -vh * 0.5 + 0.048 + ((vh - 0.096) * i) / (slats - 1);
        const slat = new THREE.Mesh(new THREE.BoxGeometry(vw - 0.052, 0.014, 0.030), bronzeMat);
        slat.position.set(0, sy, 0.019);
        slat.rotation.x = 0.48;
        slat.userData.__skipAnimeOutline = true;
        vg.add(slat);
      }
      this.group.add(vg);
    };
    addWallVent(0.185, 0.72, -3.12, -Math.PI * 0.5, 0.42, 0.26); // Villa front-left lower wall
    addWallVent(5.8, 0.72, -4.215, Math.PI, 0.44, 0.26);         // Villa north garden lower wall
    addWallVent(-3.81, 0.62, 11.46, -Math.PI * 0.5, 0.36, 0.24); // Garage SW pier foundation vent

    // Merge static architectural, wall, roof, sedan, rock & foliage meshes by material before anime outline pass
    const batchExcludes: Array<THREE.Object3D | null> = [
      this.mainGateLeftPivot,
      this.mainGateRightPivot,
      this.driveGateLeftPivot,
      this.driveGateRightPivot,
      this.lantern2CapPivot,
      this.lanternPartOrb,
      this.mailboxFlap,
    ];
    for (const k of this.koiFish) batchExcludes.push(k.mesh);
    batchStaticSubtree(this.group, { excludeRoots: batchExcludes });

    // Apply unified 3D anime cel-shading + crisp 3D outlines across the entire Mansion compound!
    applyAnimeCelShadingToSubtree(this.group);
  }

  private toWorld(local: THREE.Vector3): THREE.Vector3 {
    const out = local.clone();
    this.group.localToWorld(out);
    return out;
  }

  public syncState(opts: {
    gateOpen?: boolean;
    lanternOpened?: boolean;
    lanternPartCollected?: boolean;
    mailboxOpened?: boolean;
  }): void {
    if (opts.gateOpen !== undefined && opts.gateOpen !== this.pedGateOpen) {
      this.pedGateOpen = opts.gateOpen;
      this.collidersDirty = true;
    }
    if (opts.lanternOpened !== undefined) this.lantern2Opened = opts.lanternOpened;
    if (opts.lanternPartCollected !== undefined) this.lanternPartCollected = opts.lanternPartCollected;
    if (opts.mailboxOpened !== undefined) this.mailboxOpened = opts.mailboxOpened;
  }

  public consumeCollidersDirty(): boolean {
    const v = this.collidersDirty;
    this.collidersDirty = false;
    return v;
  }

  public getMainDoorWorldPos(): THREE.Vector3 {
    return this.toWorld(this.mainDoorLocal);
  }

  public getGarageDoorWorldPos(): THREE.Vector3 {
    return this.toWorld(this.garageDoorLocal);
  }

  public getSpawnOutsidePos(exitKind: 'front' | 'garage' | 'trellis' = 'front'): {
    pos: THREE.Vector3;
    yaw: number;
  } {
    if (exitKind === 'garage') {
      return { pos: this.toWorld(this.outsideGarageLocal), yaw: Math.PI * 0.5 };
    }
    if (exitKind === 'trellis') {
      return { pos: this.toWorld(this.outsideTrellisLocal), yaw: Math.PI };
    }
    return { pos: this.toWorld(this.outsideMainLocal), yaw: Math.PI * 0.5 };
  }

  /**
   * Camera pose for Dev "Compare with REF (H4)" framing the purple-roofed Mansion, Pond & Gate.
   */
  public getCompareRefCameraPose(): { pos: THREE.Vector3; lookAt: THREE.Vector3; fov: number } {
    const camPos = this.toWorld(new THREE.Vector3(-19.5, 7.4, -3.5));
    const lookAt = this.toWorld(new THREE.Vector3(1.5, 2.5, 3.2));
    return { pos: camPos, lookAt, fov: 46 };
  }

  public collectInteractables(
    out: Interactable[],
    ctx: {
      hasGateKey: () => boolean;
      onOpenMailbox: () => string;
      onUnlockPedGate: () => boolean;
      onCollectLanternPart: () => string;
    }
  ): void {
    const mailWorld = this.toWorld(this.mailboxLocal);
    out.push({
      id: 'h4_ext_mailbox',
      label: this.mailboxOpened ? 'Check Mailbox' : NAMES.prompts.openMailbox,
      range: 2.4,
      position: mailWorld,
      action: 'custom',
      onInteract: () => {
        this.mailboxOpened = true;
        this.mailboxFlap.rotation.z = 0.9;
        audioEngine.playSfx('drawer_slide', mailWorld, 0.75, 0);
        return ctx.onOpenMailbox();
      },
    });

    const icomWorld = this.toWorld(this.intercomLocal);
    out.push({
      id: 'h4_ext_intercom',
      label: 'Press Gate Intercom',
      range: 2.2,
      position: icomWorld,
      action: 'custom',
      onInteract: () => {
        audioEngine.playSfx('keycard_beep', icomWorld, 0.65, 3.0);
        return 'The gate intercom buzzes faintly. No one answers inside.';
      },
    });

    const toggleEstateGates = (gatePos: THREE.Vector3): string => {
      if (!this.pedGateOpen) {
        const ok = ctx.onUnlockPedGate();
        if (!ok) {
          audioEngine.playSfx('door_locked', gatePos, 0.85, 0);
          return NAMES.toasts.lockedNeedsGateKey;
        }
        this.pedGateOpen = true;
        this.collidersDirty = true;
        audioEngine.playSfx('gate_creak', gatePos, 0.85, GAME_CONFIG.noiseRadii.gardenGate);
        return NAMES.toasts.gateUnlocked;
      }
      this.pedGateOpen = false;
      this.collidersDirty = true;
      audioEngine.playSfx('gate_creak', gatePos, 0.85, GAME_CONFIG.noiseRadii.gardenGate);
      return 'Closed the entrance gates.';
    };

    const gateWorld = this.toWorld(this.pedGateLocal);
    out.push({
      id: 'h4_ext_ped_gate',
      label: this.pedGateOpen
        ? 'Close Main Entrance Gate'
        : ctx.hasGateKey()
          ? 'Unlock Main Entrance Gate'
          : 'Main Entrance Gate (Locked — Check Mailbox)',
      range: 2.8,
      position: gateWorld,
      targetObject: this.mainGateLeftPivot,
      action: 'custom',
      onInteract: () => toggleEstateGates(gateWorld),
    });

    const driveGateWorld = this.toWorld(this.driveGateLocal);
    out.push({
      id: 'h4_ext_drive_gate',
      label: this.pedGateOpen
        ? 'Close Driveway Gate'
        : ctx.hasGateKey()
          ? 'Unlock Driveway Gate'
          : 'Driveway Gate (Locked — Check Mailbox)',
      range: 2.8,
      position: driveGateWorld,
      targetObject: this.driveGateLeftPivot,
      action: 'custom',
      onInteract: () => toggleEstateGates(driveGateWorld),
    });

    const lanWorld = this.toWorld(this.lantern2Local);
    if (!this.lanternPartCollected) {
      out.push({
        id: 'h4_ext_lantern_2',
        label: this.lantern2Opened
          ? `Take ${NAMES.parts.lanternPart}`
          : NAMES.prompts.turnLanternCap,
        range: 2.2,
        position: lanWorld,
        targetObject: this.lantern2CapPivot,
        action: 'custom',
        onInteract: () => {
          if (!this.lantern2Opened) {
            this.lantern2Opened = true;
            audioEngine.playSfx('lid_creak', lanWorld, 0.78, 3.0);
            return NAMES.toasts.lanternOpened;
          }
          this.lanternPartCollected = true;
          this.lanternPartOrb.visible = false;
          return ctx.onCollectLanternPart();
        },
      });
    }

    const juncWorld = this.toWorld(this.extJunctionLocal);
    out.push({
      id: 'h4_ext_junction',
      label:
        this.extCamDisabledSec > 0
          ? `Yard Junction Disabled (${Math.ceil(this.extCamDisabledSec)}s)`
          : 'Short Courtyard Camera Junction',
      range: 2.2,
      position: juncWorld,
      action: 'custom',
      onInteract: () => {
        this.extCamDisabledSec = GAME_CONFIG.security.junctionDisableSec;
        audioEngine.playSfx('breaker_restore', juncWorld, 0.7, 3.0);
        return 'Disabled the porch security camera feed for 30 s.';
      },
    });
  }

  public getDynamicWorldColliders(): ColliderBox[] {
    const out: ColliderBox[] = [];
    const offset = this.toWorld(new THREE.Vector3(0, 0, 0));
    if (!this.pedGateOpen && this.pedGateLerp < 0.45) {
      out.push({
        minX: offset.x - 12.42,
        maxX: offset.x - 11.98,
        minY: 0,
        maxY: 2.1,
        minZ: offset.z + 1.95,
        maxZ: offset.z + 5.05,
      });
      out.push({
        minX: offset.x - 12.42,
        maxX: offset.x - 11.98,
        minY: 0,
        maxY: 2.1,
        minZ: offset.z + 7.65,
        maxZ: offset.z + 10.95,
      });
    }
    return out;
  }

  public setQuality(quality: QualityTier): void {
    if (this.quality === quality) return;
    this.quality = quality;
    const prev = this.texSet;
    this.texSet = createMansionTextures(quality);
    this.wallMat.map = this.texSet.ashlarWall;
    this.wallMat.bumpMap = this.texSet.ashlarWallBump;
    this.wallMat.needsUpdate = true;
    this.roofMat.map = this.texSet.slateRoof;
    this.roofMat.bumpMap = this.texSet.slateRoofBump;
    this.roofMat.needsUpdate = true;
    prev.dispose();
  }

  public update(dt: number, elapsed = 0): void {
    const gateTarget = this.pedGateOpen ? 1 : 0;
    if (Math.abs(this.pedGateLerp - gateTarget) > 0.002) {
      const prevOpen = this.pedGateLerp >= 0.45;
      this.pedGateLerp += (gateTarget - this.pedGateLerp) * Math.min(1, dt * 6.5);
      this.mainGateLeftPivot.rotation.y = THREE.MathUtils.lerp(0, 1.45, this.pedGateLerp);
      this.mainGateRightPivot.rotation.y = THREE.MathUtils.lerp(0, -1.45, this.pedGateLerp);
      this.driveGateLeftPivot.rotation.y = THREE.MathUtils.lerp(0, 1.45, this.pedGateLerp);
      this.driveGateRightPivot.rotation.y = THREE.MathUtils.lerp(0, -1.45, this.pedGateLerp);
      if ((this.pedGateLerp >= 0.45) !== prevOpen) this.collidersDirty = true;
    }

    const capTarget = this.lantern2Opened ? 1 : 0;
    if (Math.abs(this.lantern2Lerp - capTarget) > 0.002) {
      this.lantern2Lerp += (capTarget - this.lantern2Lerp) * Math.min(1, dt * 5.0);
      this.lantern2CapPivot.rotation.y = this.lantern2Lerp * 1.15;
      this.lantern2CapPivot.position.x = this.lantern2Lerp * 0.24;
    }

    this.lanternPartOrb.visible = this.lantern2Opened && !this.lanternPartCollected;
    if (this.lanternPartOrb.visible) {
      this.lanternPartOrb.rotation.y = elapsed * 2.2;
      this.lanternPartOrb.position.y = 1.14 + Math.sin(elapsed * 3.1) * 0.03;
    }

    if (this.extCamDisabledSec > 0) {
      this.extCamDisabledSec = Math.max(0, this.extCamDisabledSec - dt);
      this.extCamLedMat.color.set('#555b66');
    } else {
      const blink = Math.sin(elapsed * 3.2) > -0.35;
      this.extCamLedMat.color.set(blink ? '#38e878' : '#184e2c');
    }
  }

  public dispose(): void {
    this.texSet.dispose();
    for (const tex of this.extraTextures) tex.dispose();
  }
}
