import * as THREE from 'three';

/**
 * Shared HD Semi-Realistic 3D Anime PBR-Cel Shading, Crisp 3D Ink Outlines,
 * & Architectural Trim Kit.
 *
 * Delivers high-craft anime cinema visuals across every house, prop, building,
 * train, bicycle, and tree:
 * - Preserves full PBR surface fidelity (HD albedo textures, bump/normal relief,
 *   roughness, metalness, soft shadows, and balanced studio IBL).
 * - Injects a crisp `onBeforeCompile` 3-band semi-realistic anime cel lighting curve
 *   with cool-sky shadow bounce tinting and subtle sunlit Fresnel rim highlights.
 * - Attaches distance-adaptive BackSide 3D anime ink outlines to every 3D prop,
 *   furniture piece, fixture, and trim (with zero raycast interference).
 * - Provides instanced 3D anime outline meshes for multi-species instanced trees.
 */

let cachedAnimeGradient: THREE.DataTexture | null = null;
let cachedMicroGrainBump: THREE.CanvasTexture | null = null;
let cachedOutlineMat: THREE.ShaderMaterial | null = null;
let cachedInstancedOutlineMat: THREE.ShaderMaterial | null = null;

/**
 * Legacy 4-band ramp retained for any MeshToonMaterial callers (e.g. mascot skins).
 */
export function getAnimeCelGradientMap(): THREE.DataTexture {
  if (cachedAnimeGradient) return cachedAnimeGradient;
  const bands = new Uint8Array([102, 162, 214, 255]);
  const tex = new THREE.DataTexture(bands, 4, 1, THREE.RedFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  cachedAnimeGradient = tex;
  return tex;
}

/**
 * Subtle tileable procedural plaster/paper/fabric micro-grain bump texture so matte
 * surfaces catch semi-realistic grazing light instead of looking flat/plastic.
 */
export function getSharedMicroGrainBump(): THREE.CanvasTexture | null {
  if (cachedMicroGrainBump) return cachedMicroGrainBump;
  if (typeof document === 'undefined') return null;
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);
  let seed = 1337;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < 4600; i++) {
    const x = Math.floor(rand() * size);
    const y = Math.floor(rand() * size);
    const w = 1 + Math.floor(rand() * 3);
    const h = 1 + Math.floor(rand() * 2);
    const v = 108 + Math.floor(rand() * 40);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(x, y, w, h);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  cachedMicroGrainBump = tex;
  return tex;
}

/**
 * Shared outline material retained for API compatibility.
 * Disabled/discarded for photorealistic daylight rendering so no comic-book black outlines draw.
 */
export function getSharedAnimeOutlineMaterial(): THREE.ShaderMaterial {
  if (cachedOutlineMat) return cachedOutlineMat;
  cachedOutlineMat = new THREE.ShaderMaterial({
    uniforms: {
      uInkColor: { value: new THREE.Color(0x110d0c) },
      uThickness: { value: 0.0 },
      uMinWidth: { value: 0.0 },
      uMaxWidth: { value: 0.0 },
    },
    vertexShader: /* glsl */ `
      void main() {
        gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      void main() {
        discard;
      }
    `,
    side: THREE.BackSide,
    visible: false,
    colorWrite: false,
    depthWrite: false,
  });
  return cachedOutlineMat;
}

/**
 * Shared instanced outline material retained for API compatibility.
 * Disabled/discarded for photorealistic daylight rendering so no comic-book black outlines draw.
 */
export function getSharedInstancedAnimeOutlineMaterial(): THREE.ShaderMaterial {
  if (cachedInstancedOutlineMat) return cachedInstancedOutlineMat;
  cachedInstancedOutlineMat = new THREE.ShaderMaterial({
    uniforms: {
      uInkColor: { value: new THREE.Color(0x110d0c) },
      uThickness: { value: 0.0 },
      uMinWidth: { value: 0.0 },
      uMaxWidth: { value: 0.0 },
    },
    vertexShader: /* glsl */ `
      void main() {
        gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      void main() {
        discard;
      }
    `,
    side: THREE.BackSide,
    visible: false,
    colorWrite: false,
    depthWrite: false,
  });
  return cachedInstancedOutlineMat;
}

/**
 * Creates a paired hidden outline InstancedMesh matching a source InstancedMesh.
 * Kept hidden for photorealistic daylight rendering while preserving API compatibility.
 */
export function createInstancedAnimeOutlineMesh(
  source: THREE.InstancedMesh
): THREE.InstancedMesh {
  const outline = new THREE.InstancedMesh(
    source.geometry,
    getSharedInstancedAnimeOutlineMaterial(),
    source.count
  );
  outline.instanceMatrix.copy(source.instanceMatrix);
  outline.instanceMatrix.needsUpdate = true;
  outline.visible = false;
  outline.castShadow = false;
  outline.receiveShadow = false;
  outline.frustumCulled = false;
  outline.userData.__animeOutline = true;
  outline.raycast = () => {};
  return outline;
}

/**
 * Enhances a MeshStandardMaterial or MeshPhysicalMaterial in place with smooth
 * photorealistic daylight PBR shading (compiled once and cached across materials).
 */
export function enhanceMaterialToAnimePBRCel<T extends THREE.MeshStandardMaterial>(mat: T): T {
  if (mat.userData.__animePbrCelApplied) return mat;
  mat.userData.__animePbrCelApplied = true;

  // Sharpen attached color & bump textures at grazing angles
  if (mat.map) {
    mat.map.anisotropy = Math.max(mat.map.anisotropy || 1, 8);
  }
  if (mat.bumpMap) {
    mat.bumpMap.anisotropy = Math.max(mat.bumpMap.anisotropy || 1, 4);
  } else if (mat.roughness >= 0.42 && mat.metalness < 0.25 && !mat.transparent) {
    const micro = getSharedMicroGrainBump();
    if (micro) {
      mat.bumpMap = micro;
      mat.bumpScale = 0.0042;
    }
  }

  // Natural physically-plausible IBL reflection intensities by surface roughness/metalness
  if (mat.metalness >= 0.5) {
    mat.envMapIntensity = Math.min(Math.max(mat.envMapIntensity ?? 1.2, 1.1), 1.25);
  } else if (mat.metalness >= 0.25 || mat.roughness < 0.35) {
    mat.envMapIntensity = Math.max(mat.envMapIntensity ?? 1.0, 1.0);
  } else if (mat.roughness < 0.78) {
    mat.envMapIntensity = Math.min(mat.envMapIntensity ?? 0.55, 0.55);
  } else {
    mat.envMapIntensity = Math.min(mat.envMapIntensity ?? 0.35, 0.35);
  }

  const prevCompile = mat.onBeforeCompile;
  const prevCacheKey = mat.customProgramCacheKey ? mat.customProgramCacheKey() : '';
  mat.customProgramCacheKey = () =>
    prevCacheKey ? `${prevCacheKey}|photoreal_daylight_pbr_v2` : 'photoreal_daylight_pbr_v2';
  mat.onBeforeCompile = (shader, renderer) => {
    if (prevCompile) prevCompile(shader, renderer);

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `
        #include <common>
        varying vec3 vAnimeWorldPos;
        `
      )
      .replace(
        '#include <worldpos_vertex>',
        `
        #include <worldpos_vertex>
        {
          vec4 _animeWp = vec4( transformed, 1.0 );
          #ifdef USE_BATCHING
            _animeWp = batchingMatrix * _animeWp;
          #endif
          #ifdef USE_INSTANCING
            _animeWp = instanceMatrix * _animeWp;
          #endif
          _animeWp = modelMatrix * _animeWp;
          vAnimeWorldPos = _animeWp.xyz;
        }
        `
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `
        #include <common>
        varying vec3 vAnimeWorldPos;

        float _animeHash31(vec3 p) {
          p = fract(p * 0.1031);
          p += dot(p, p.yzx + 33.33);
          return fract((p.x + p.y) * p.z);
        }

        float _animeNoise3(vec3 x) {
          vec3 i = floor(x);
          vec3 f = fract(x);
          f = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(
              mix(_animeHash31(i + vec3(0.0, 0.0, 0.0)), _animeHash31(i + vec3(1.0, 0.0, 0.0)), f.x),
              mix(_animeHash31(i + vec3(0.0, 1.0, 0.0)), _animeHash31(i + vec3(1.0, 1.0, 0.0)), f.x),
              f.y
            ),
            mix(
              mix(_animeHash31(i + vec3(0.0, 0.0, 1.0)), _animeHash31(i + vec3(1.0, 0.0, 1.0)), f.x),
              mix(_animeHash31(i + vec3(0.0, 1.0, 1.0)), _animeHash31(i + vec3(1.0, 1.0, 1.0)), f.x),
              f.y
            ),
            f.z
          );
        }
        `
      )
      .replace(
        '#include <color_fragment>',
        `
        #include <color_fragment>
        // World-space multi-scale plaster/paint patina mottling (~0.2m-0.6m, ±3.5% albedo)
        float _animePatinaCoarse = _animeNoise3(vAnimeWorldPos * 1.75);
        float _animePatinaFine = _animeNoise3(vAnimeWorldPos * 4.85 + vec3(17.3, 9.1, 31.7));
        float _animePatina = (_animePatinaCoarse * 0.60 + _animePatinaFine * 0.40) - 0.5;
        diffuseColor.rgb *= (1.0 + _animePatina * 0.07);
        // Barely perceptible warm/cool mineral shift to break up uniform CAD drywall
        diffuseColor.rgb *= mix(vec3(0.992, 0.996, 1.008), vec3(1.008, 1.002, 0.990), _animePatinaCoarse);
        `
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `
        #include <roughnessmap_fragment>
        {
          // Subtle world-space micro-roughness variation on stucco walls and painted shutters
          float _animeRoughMask = smoothstep(0.18, 0.42, roughnessFactor);
          float _animeRoughDelta = (_animePatinaFine - 0.5) * 0.10 + (_animePatinaCoarse - 0.5) * 0.07;
          roughnessFactor = clamp(roughnessFactor + _animeRoughDelta * _animeRoughMask, 0.04, 1.0);
        }
        `
      )
      .replace(
        '#include <lights_fragment_end>',
        `
        #include <lights_fragment_end>
        {
          // Full smooth PBR diffuse gradient with subtle photographic daylight color temperature
          float _diffLum = dot(reflectedLight.directDiffuse, vec3(0.2126, 0.7152, 0.0722));

          // Gentle warm golden sunlight tint vs soft cool sky shadow fill
          float _sunFactor = smoothstep(0.02, 0.45, _diffLum);
          vec3 _tempTint = mix(vec3(0.90, 0.94, 1.05), vec3(1.06, 1.01, 0.94), _sunFactor);
          reflectedLight.directDiffuse *= _tempTint;

          // Soft sky-bounce coolness in indirect shadows without stepped quantization
          vec3 _skyFillTint = mix(vec3(0.90, 0.94, 1.05), vec3(1.0, 1.0, 1.0), smoothstep(0.02, 0.36, _diffLum));
          reflectedLight.indirectDiffuse *= _skyFillTint;

          // Gentle realistic atmospheric Fresnel grazing rim (no black silhouette ink darkening)
          float _ndotv = clamp(dot(normalize(geometryNormal), normalize(geometryViewDir)), 0.0, 1.0);
          float _oneMinusNdotV = max(1.0 - _ndotv, 0.0001);
          float _fresnel = pow(_oneMinusNdotV, 4.0);
          float _litVis = smoothstep(0.04, 0.42, _diffLum);
          float _grazingWeight = mix(0.35, 1.0, 1.0 - smoothstep(0.75, 0.98, roughnessFactor));
          reflectedLight.indirectSpecular += mix(diffuseColor.rgb, vec3(0.96, 0.98, 1.0), 0.35) * _fresnel * _litVis * 0.032 * _grazingWeight;

          // Subtle grazing Fresnel dust sheen on matte walls, plaster, and weathered metal shutters
          float _dustFresnel = pow(_oneMinusNdotV, 3.2);
          float _dustMask = smoothstep(0.30, 0.78, roughnessFactor);
          float _dustPatina = 0.72 + 0.56 * _animePatinaFine;
          vec3 _dustTint = mix(vec3(0.93, 0.90, 0.86), diffuseColor.rgb * 1.15, 0.40);
          reflectedLight.indirectDiffuse += _dustTint * _dustFresnel * _dustMask * (0.024 + 0.042 * _litVis) * _dustPatina;
        }
        `
      );
  };
  mat.needsUpdate = true;
  return mat;
}

/**
 * Injects a WebGL1/SwiftShader-safe Schlick Fresnel outdoor sky-horizon reflection
 * (zenith #3c6ea5, horizon #eadbcc, solar glint toward normalize(vec3(-78, 38, 84)),
 * and dark warm interior floor falloff at straight-on angles) into an architectural
 * glass MeshPhysicalMaterial or MeshStandardMaterial.
 */
export function applyArchitecturalGlassFresnel<
  T extends THREE.MeshPhysicalMaterial | THREE.MeshStandardMaterial
>(mat: T): T {
  if (mat.userData.__archGlassFresnelApplied) return mat;
  mat.userData.__archGlassFresnelApplied = true;

  const prevCompile = mat.onBeforeCompile;
  const prevCacheKey = mat.customProgramCacheKey ? mat.customProgramCacheKey() : '';
  mat.customProgramCacheKey = () =>
    prevCacheKey ? `${prevCacheKey}|arch_glass_fresnel_v1` : 'arch_glass_fresnel_v1';
  mat.onBeforeCompile = (shader, renderer) => {
    if (prevCompile) prevCompile(shader, renderer);

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `
        #include <common>
        varying vec3 vGlassWorldPos;
        varying vec3 vGlassWorldNormal;
        `
      )
      .replace(
        '#include <worldpos_vertex>',
        `
        #include <worldpos_vertex>
        {
          vec4 _gWp = vec4( transformed, 1.0 );
          vec3 _gWn = objectNormal;
          #ifdef USE_BATCHING
            _gWp = batchingMatrix * _gWp;
            _gWn = mat3( batchingMatrix ) * _gWn;
          #endif
          #ifdef USE_INSTANCING
            _gWp = instanceMatrix * _gWp;
            _gWn = mat3( instanceMatrix ) * _gWn;
          #endif
          _gWp = modelMatrix * _gWp;
          vGlassWorldPos = _gWp.xyz;
          vec3 _gWnWorld = mat3( modelMatrix ) * _gWn;
          float _gWnLen = length( _gWnWorld );
          vGlassWorldNormal = _gWnLen > 1e-5 ? _gWnWorld / _gWnLen : vec3( 0.0, 1.0, 0.0 );
        }
        `
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `
        #include <common>
        varying vec3 vGlassWorldPos;
        varying vec3 vGlassWorldNormal;
        `
      )
      .replace(
        '#include <opaque_fragment>',
        `
        {
          vec3 _gNorm = normalize(vGlassWorldNormal);
          if (!gl_FrontFacing) _gNorm = -_gNorm;

          // Subtle float-glass waviness so adjacent panes break laser-flat CAD reflection uniformity
          float _gWaveX = sin(vGlassWorldPos.y * 5.2 + vGlassWorldPos.x * 2.1) * 0.011;
          float _gWaveY = sin(vGlassWorldPos.x * 4.3 - vGlassWorldPos.z * 3.7) * 0.009;
          _gNorm = normalize(_gNorm + vec3(_gWaveX, _gWaveY, _gWaveX * 0.5));

          vec3 _gView = normalize(cameraPosition - vGlassWorldPos);
          float _gNdotV = clamp(dot(_gNorm, _gView), 0.0, 1.0);
          float _gOneMinusNdotV = max(1.0 - _gNdotV, 0.0001);

          // Schlick Fresnel tuned for crisp outdoor sky reflection at street viewing angles
          float _gFresnel = clamp(0.06 + 0.94 * pow(_gOneMinusNdotV, 3.2), 0.0, 1.0);

          vec3 _gRefl = reflect(-_gView, _gNorm);
          // Linear-space sky reflection colors: zenith #3c6ea5, horizon #eadbcc
          vec3 _gZenith = vec3(0.0452, 0.1559, 0.3763);
          vec3 _gHorizon = vec3(0.8228, 0.7084, 0.6038);
          vec3 _gGroundBounce = vec3(0.072, 0.064, 0.058);

          vec3 _gSkyRefl;
          if (_gRefl.y >= 0.0) {
            float _gSkyT = pow(clamp(_gRefl.y, 0.0001, 1.0), 0.58);
            _gSkyRefl = mix(_gHorizon, _gZenith, _gSkyT);
            float _gBandD = (_gRefl.y - 0.22) * 8.5;
            float _gBand = exp(-_gBandD * _gBandD);
            float _gStreak = 0.55 + 0.45 * sin(_gRefl.x * 7.5 + _gRefl.z * 5.2 + 1.1);
            _gSkyRefl += vec3(0.14, 0.13, 0.12) * _gBand * _gStreak;
          } else {
            float _gGndT = clamp(-_gRefl.y * 4.2, 0.0, 1.0);
            float _gSil = 0.85 + 0.15 * sin(_gRefl.x * 16.0 + _gRefl.z * 11.0);
            _gSkyRefl = mix(_gHorizon * 0.72, _gGroundBounce * _gSil, _gGndT);
          }

          // Crisp solar glint matching key sun direction
          vec3 _gSunDir = normalize(vec3(-78.0, 38.0, 84.0));
          float _gSunDot = max(dot(_gRefl, _gSunDir), 0.0001);
          vec3 _gSunGlint = vec3(1.0, 0.94, 0.84) * (pow(_gSunDot, 220.0) * 1.55 + pow(_gSunDot, 24.0) * 0.22);

          // Dark warm interior floor falloff strongest at straight-on angles
          float _gFloorFalloff = mix(0.42, 1.0, clamp(fract(vGlassWorldPos.y * 0.34), 0.0, 1.0));
          vec3 _gInteriorTone = vec3(0.024, 0.018, 0.013) * _gFloorFalloff;
          float _gOpaqueWeight = smoothstep(0.32, 0.88, diffuseColor.a);
          vec3 _gBaseGlass = mix(outgoingLight, mix(outgoingLight * 0.30, _gInteriorTone, 0.68), _gNdotV * _gOpaqueWeight);

          outgoingLight = mix(_gBaseGlass, _gSkyRefl * 0.90, _gFresnel) + _gSunGlint;
          diffuseColor.a = clamp(mix(diffuseColor.a, max(diffuseColor.a, 0.86), _gFresnel), 0.0, 1.0);
        }
        #include <opaque_fragment>
        `
      );
  };
  mat.needsUpdate = true;
  return mat;
}

export interface AnimeToonOptions {
  color?: THREE.ColorRepresentation;
  map?: THREE.Texture | null;
  bumpMap?: THREE.Texture | null;
  bumpScale?: number;
  roughness?: number;
  metalness?: number;
  emissive?: THREE.ColorRepresentation;
  emissiveIntensity?: number;
  side?: THREE.Side;
  transparent?: boolean;
  opacity?: number;
  depthWrite?: boolean;
  polygonOffset?: boolean;
  polygonOffsetFactor?: number;
  polygonOffsetUnits?: number;
}

/**
 * Creates an HD Semi-Realistic Anime PBR-Cel MeshStandardMaterial with full texture,
 * bump/roughness fidelity, and our crisp 3-band cel-shading shader extension.
 */
export function makeAnimeToonMaterial(opts: AnimeToonOptions): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({
    color: opts.color ?? 0xffffff,
    roughness: opts.roughness ?? 0.72,
    metalness: opts.metalness ?? 0.04,
    ...(opts.map ? { map: opts.map } : {}),
    ...(opts.bumpMap ? { bumpMap: opts.bumpMap, bumpScale: opts.bumpScale ?? 0.016 } : {}),
    ...(opts.emissive !== undefined ? { emissive: opts.emissive } : {}),
    ...(opts.emissiveIntensity !== undefined ? { emissiveIntensity: opts.emissiveIntensity } : {}),
    side: opts.side ?? THREE.FrontSide,
    transparent: opts.transparent ?? false,
    opacity: opts.opacity ?? 1,
    depthWrite: opts.depthWrite ?? true,
    polygonOffset: opts.polygonOffset ?? false,
    polygonOffsetFactor: opts.polygonOffsetFactor ?? 0,
    polygonOffsetUnits: opts.polygonOffsetUnits ?? 0,
  });
  if (!opts.transparent && (opts.emissiveIntensity ?? 0) <= 0.35) {
    enhanceMaterialToAnimePBRCel(mat);
  }
  return mat;
}

export interface AnimeSubtreeOptions {
  /** Attach crisp BackSide 3D anime ink outlines to eligible 3D props/furniture (default true). */
  addOutlines?: boolean;
}

function isActuallyGlowingMaterial(mat: THREE.MeshStandardMaterial): boolean {
  const lum = mat.emissive.r * 0.299 + mat.emissive.g * 0.587 + mat.emissive.b * 0.114;
  return lum * mat.emissiveIntensity > 0.08;
}

function isEligibleFor3DAnimeOutline(_mesh: THREE.Mesh): boolean {
  return false;
}

/**
 * Upgrades architectural, prop, and furniture materials inside a subtree into our
 * HD Semi-Realistic Anime PBR-Cel Hybrid AND adds crisp 3D anime ink outlines to
 * every eligible 3D prop, furniture piece, door, appliance, and architectural trim.
 */
export function applyAnimeCelShadingToSubtree(
  root: THREE.Object3D,
  trackMat?: (m: THREE.Material) => void,
  opts?: AnimeSubtreeOptions
): void {
  const converted = new Map<THREE.Material, THREE.Material>();
  const addOutlines = opts?.addOutlines !== false;

  const convertSingle = (mat: THREE.Material): THREE.Material => {
    const existing = converted.get(mat);
    if (existing) return existing;

    if (
      mat instanceof THREE.MeshBasicMaterial ||
      mat instanceof THREE.ShaderMaterial
    ) {
      return mat;
    }

    if (mat instanceof THREE.MeshPhysicalMaterial) {
      if (mat.map) mat.map.anisotropy = Math.max(mat.map.anisotropy || 1, 8);
      if (mat.metalness < 0.3 && !mat.transparent) {
        mat.envMapIntensity = Math.min(mat.envMapIntensity ?? 1.0, 0.26);
      }
      return mat;
    }

    if (mat instanceof THREE.MeshStandardMaterial) {
      if (mat.map) mat.map.anisotropy = Math.max(mat.map.anisotropy || 1, 8);
      if (mat.bumpMap) mat.bumpMap.anisotropy = Math.max(mat.bumpMap.anisotropy || 1, 4);
      // Preserve pure transparent glass, glowing emissive bulbs, and mirror/chrome speculars untouched
      if (mat.transparent || isActuallyGlowingMaterial(mat) || mat.roughness < 0.16) {
        return mat;
      }
      enhanceMaterialToAnimePBRCel(mat);
      converted.set(mat, mat);
      return mat;
    }

    if (mat instanceof THREE.MeshToonMaterial || mat instanceof THREE.MeshLambertMaterial) {
      if (mat.transparent) return mat;
      const pbrCel = makeAnimeToonMaterial({
        color: mat.color.clone(),
        map: mat.map ?? null,
        bumpMap: mat instanceof THREE.MeshToonMaterial ? mat.bumpMap : null,
        bumpScale: mat instanceof THREE.MeshToonMaterial ? mat.bumpScale : 0.012,
        roughness: 0.74,
        metalness: 0.04,
        emissive: mat.emissive.clone(),
        emissiveIntensity: mat.emissiveIntensity,
        side: mat.side,
        polygonOffset: mat.polygonOffset,
        polygonOffsetFactor: mat.polygonOffsetFactor,
        polygonOffsetUnits: mat.polygonOffsetUnits,
      });
      converted.set(mat, pbrCel);
      trackMat?.(pbrCel);
      return pbrCel;
    }

    return mat;
  };

  // Snapshot meshes before adding outline children so traversal never loops
  const meshes: THREE.Mesh[] = [];
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh && !obj.userData.__animeOutline) {
      meshes.push(obj);
    }
  });

  const outlineMat = addOutlines ? getSharedAnimeOutlineMaterial() : null;

  for (const obj of meshes) {
    if (Array.isArray(obj.material)) {
      obj.material = obj.material.map(convertSingle);
    } else if (obj.material) {
      obj.material = convertSingle(obj.material);
    }

    if (outlineMat && isEligibleFor3DAnimeOutline(obj)) {
      const outlineChild = new THREE.Mesh(obj.geometry, outlineMat);
      outlineChild.castShadow = false;
      outlineChild.receiveShadow = false;
      outlineChild.frustumCulled = true;
      outlineChild.userData.__animeOutline = true;
      // Never intercept gameplay interaction or editor selection raycasts
      outlineChild.raycast = () => {};
      obj.add(outlineChild);
    }
  }
}

/**
 * Adds crisp Japanese architectural wooden baseboards (habaki) and ceiling crown molding
 * (mawaribuchi) along a wall span, skipping any doorway openings cleanly.
 */
export function addWallTrimRuns(
  parent: THREE.Object3D,
  opts: {
    axis: 'x' | 'z';
    fixedCoord: number;
    wallThickness: number;
    spanStart: number;
    spanEnd: number;
    yFloor: number;
    yCeil: number;
    baseboardMat: THREE.Material;
    crownMat?: THREE.Material;
    openings?: Array<{ s: number; e: number; sillH?: number; doorH?: number }>;
    trackGeo?: (g: THREE.BufferGeometry) => void;
  }
): void {
  const baseH = 0.095;
  const crownH = 0.06;
  const trimDepth = opts.wallThickness + 0.024;
  const crownMat = opts.crownMat ?? opts.baseboardMat;

  // Full uninterrupted ceiling crown molding
  const totalSpan = opts.spanEnd - opts.spanStart;
  if (totalSpan > 0.04) {
    const mid = (opts.spanStart + opts.spanEnd) * 0.5;
    const cg =
      opts.axis === 'x'
        ? new THREE.BoxGeometry(totalSpan, crownH, trimDepth)
        : new THREE.BoxGeometry(trimDepth, crownH, totalSpan);
    opts.trackGeo?.(cg);
    const cm = new THREE.Mesh(cg, crownMat);
    cm.position.set(
      opts.axis === 'x' ? mid : opts.fixedCoord,
      opts.yCeil - crownH * 0.5,
      opts.axis === 'x' ? opts.fixedCoord : mid
    );
    parent.add(cm);
  }

  // Baseboards skip floor-level doorway openings (sillH === undefined or <= 0.05)
  const doorGaps = (opts.openings ?? [])
    .filter((op) => !op.sillH || op.sillH <= 0.05)
    .sort((a, b) => a.s - b.s);

  let cursor = opts.spanStart;
  const emitBaseSegment = (a: number, b: number) => {
    const len = b - a;
    if (len <= 0.04) return;
    const mid = (a + b) * 0.5;
    const bg =
      opts.axis === 'x'
        ? new THREE.BoxGeometry(len, baseH, trimDepth)
        : new THREE.BoxGeometry(trimDepth, baseH, len);
    opts.trackGeo?.(bg);
    const bm = new THREE.Mesh(bg, opts.baseboardMat);
    bm.position.set(
      opts.axis === 'x' ? mid : opts.fixedCoord,
      opts.yFloor + baseH * 0.5,
      opts.axis === 'x' ? opts.fixedCoord : mid
    );
    parent.add(bm);
  };

  for (const gap of doorGaps) {
    emitBaseSegment(cursor, gap.s);
    cursor = Math.max(cursor, gap.e);
  }
  emitBaseSegment(cursor, opts.spanEnd);
}

/**
 * Adds a complete engineered wooden doorway casing (left/right jambs, top header lintel,
 * and flush floor threshold strip) so every door meets the wall cleanly with zero gaps.
 */
export function addDoorFrameTrim(
  parent: THREE.Object3D,
  opts: {
    axis: 'x' | 'z';
    fixedCoord: number;
    wallThickness: number;
    spanStart: number;
    spanEnd: number;
    yFloor: number;
    doorHeight: number;
    trimMat: THREE.Material;
    thresholdMat?: THREE.Material;
    trackGeo?: (g: THREE.BufferGeometry) => void;
  }
): void {
  const jambT = 0.055;
  const frameDepth = opts.wallThickness + 0.036;
  const span = opts.spanEnd - opts.spanStart;
  const mid = (opts.spanStart + opts.spanEnd) * 0.5;

  const makePart = (w: number, h: number, d: number, x: number, y: number, z: number, mat: THREE.Material) => {
    const geo = new THREE.BoxGeometry(w, h, d);
    opts.trackGeo?.(geo);
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    parent.add(m);
  };

  if (opts.axis === 'x') {
    makePart(jambT, opts.doorHeight + 0.04, frameDepth, opts.spanStart, opts.yFloor + opts.doorHeight * 0.5, opts.fixedCoord, opts.trimMat);
    makePart(jambT, opts.doorHeight + 0.04, frameDepth, opts.spanEnd, opts.yFloor + opts.doorHeight * 0.5, opts.fixedCoord, opts.trimMat);
    makePart(span + jambT * 2, 0.07, frameDepth + 0.015, mid, opts.yFloor + opts.doorHeight + 0.02, opts.fixedCoord, opts.trimMat);
    makePart(span, 0.014, frameDepth, mid, opts.yFloor + 0.007, opts.fixedCoord, opts.thresholdMat ?? opts.trimMat);
  } else {
    makePart(frameDepth, opts.doorHeight + 0.04, jambT, opts.fixedCoord, opts.yFloor + opts.doorHeight * 0.5, opts.spanStart, opts.trimMat);
    makePart(frameDepth, opts.doorHeight + 0.04, jambT, opts.fixedCoord, opts.yFloor + opts.doorHeight * 0.5, opts.spanEnd, opts.trimMat);
    makePart(frameDepth + 0.015, 0.07, span + jambT * 2, opts.fixedCoord, opts.yFloor + opts.doorHeight + 0.02, mid, opts.trimMat);
    makePart(frameDepth, 0.014, span, opts.fixedCoord, opts.yFloor + 0.007, mid, opts.thresholdMat ?? opts.trimMat);
  }
}

/**
 * Adds a subtle, translucent golden Japanese anime sunbeam shaft angling inward from a window
 * during daytime (toggleable via visible = phase === 'day' for night/dusk realism!).
 */
export function buildWindowSunbeam(
  width: number,
  height: number,
  length = 2.6
): THREE.Mesh {
  const geo = new THREE.PlaneGeometry(width * 0.86, length);
  const mat = new THREE.MeshBasicMaterial({
    color: 0xfff3cc,
    transparent: true,
    opacity: 0.036,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const beam = new THREE.Mesh(geo, mat);
  beam.rotation.x = -Math.PI * 0.34;
  beam.position.set(0, -height * 0.16, length * 0.44);
  beam.name = 'anime_window_sunbeam';
  return beam;
}
