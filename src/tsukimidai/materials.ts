import * as THREE from 'three';
import { PALETTE } from './config';
import { makeAnimeToonMaterial } from './shared/animeCelShading';

/**
 * Procedural HD Canvas Textures + Semi-Realistic Anime PBR-Cel Material System.
 * Zero external image/texture assets.
 */
export class MaterialLibrary {
  public readonly gradientMap: THREE.DataTexture;
  public readonly outlineMaterial: THREE.MeshBasicMaterial;
  private readonly textures: THREE.Texture[] = [];
  private readonly materials: Map<string, THREE.Material> = new Map();
  private readonly maxAnisotropy: number;

  constructor(maxAnisotropy = 4) {
    this.maxAnisotropy = Math.min(8, Math.max(1, maxAnisotropy));

    // Soft 3-step warm pastel toon gradient ramp (gentle shadow -> midtone -> sunlit)
    const colors = new Uint8Array([
      182, 178, 174, 255,
      226, 224, 220, 255,
      255, 255, 255, 255,
    ]);
    const grad = new THREE.DataTexture(colors, 3, 1, THREE.RGBAFormat);
    grad.minFilter = THREE.NearestFilter;
    grad.magFilter = THREE.NearestFilter;
    grad.generateMipmaps = false;
    grad.needsUpdate = true;
    this.gradientMap = grad;
    this.textures.push(grad);

    // Bold dark anime ink outline (inverted hull BackSide with polygon offset to prevent Z-fighting)
    this.outlineMaterial = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#110d0c'),
      side: THREE.BackSide,
      polygonOffset: true,
      polygonOffsetFactor: 1.4,
      polygonOffsetUnits: 1.4,
    });
    this.materials.set('__outline', this.outlineMaterial);
  }

  private registerTex(canvas: HTMLCanvasElement, repeatX = 1, repeatY = 1, clamp = false): THREE.CanvasTexture {
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
    tex.wrapT = clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
    tex.anisotropy = this.maxAnisotropy;
    tex.needsUpdate = true;
    this.textures.push(tex);
    return tex;
  }

  /** Linear (NoColorSpace) procedural data texture for bump/height relief maps */
  private registerDataTex(canvas: HTMLCanvasElement, repeatX = 1, repeatY = 1): THREE.CanvasTexture {
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.NoColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
    tex.anisotropy = this.maxAnisotropy;
    tex.needsUpdate = true;
    this.textures.push(tex);
    return tex;
  }

  /**
   * Injects subtle multi-octave world-space color & wear variation via onBeforeCompile
   * so large expanses of road, sandy dirt, meadow grass, and concrete NEVER look tiled or repeated.
   */
  private applyWorldSpaceVariation(
    mat: THREE.MeshStandardMaterial,
    cacheKey: string,
    shadeStrength = 0.085,
    warmShift = 0.03,
    freqA = 0.14,
    freqB = 0.043
  ): THREE.MeshStandardMaterial {
    const prevCompile = mat.onBeforeCompile;
    mat.customProgramCacheKey = () => `world_var_${cacheKey}`;
    mat.onBeforeCompile = (shader, renderer) => {
      if (prevCompile) prevCompile(shader, renderer);
      shader.vertexShader =
        'varying vec3 vGroundVarWorldPos;\n' +
        shader.vertexShader.replace(
          '#include <worldpos_vertex>',
          `#include <worldpos_vertex>
          vGroundVarWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`
        );
      shader.fragmentShader =
        'varying vec3 vGroundVarWorldPos;\n' +
        shader.fragmentShader.replace(
          '#include <map_fragment>',
          `#include <map_fragment>
          {
            vec2 _wp = vGroundVarWorldPos.xz;
            float _n1 = sin(_wp.x * ${freqA.toFixed(4)} + sin(_wp.y * ${(freqA * 0.77).toFixed(4)})) *
                        cos(_wp.y * ${(freqA * 0.91).toFixed(4)} - cos(_wp.x * ${(freqA * 0.63).toFixed(4)}));
            float _n2 = sin(_wp.x * ${freqB.toFixed(4)} * 1.3 + _wp.y * ${(freqB * 0.85).toFixed(4)}) *
                        cos(_wp.x * ${(freqB * 0.67).toFixed(4)} - _wp.y * ${(freqB * 1.19).toFixed(4)});
            float _n3 = sin(_wp.x * 0.61 + _wp.y * 0.47) * cos(_wp.x * 0.37 - _wp.y * 0.53);
            float _macro = _n1 * 0.50 + _n2 * 0.34 + _n3 * 0.16;
            float _mul = 1.0 + _macro * ${shadeStrength.toFixed(4)};
            vec3 _tint = vec3(
              _mul + _n2 * ${warmShift.toFixed(4)},
              _mul + _n1 * ${(warmShift * 0.55).toFixed(4)},
              _mul - _n2 * ${(warmShift * 0.7).toFixed(4)}
            );
            diffuseColor.rgb = clamp(diffuseColor.rgb * _tint, 0.0, 1.0);
          }`
        );
    };
    return mat;
  }

  private getOrCreate(key: string, factory: () => THREE.Material): THREE.Material {
    let mat = this.materials.get(key);
    if (!mat) {
      mat = factory();
      this.materials.set(key, mat);
    }
    return mat;
  }

  /** Semi-realistic anime PBR-Cel matte/satin material */
  public toon(color: string, keySuffix = ''): THREE.MeshStandardMaterial {
    const key = `toon:${color}:${keySuffix}`;
    const isMetal = /rail|steel|chrome|pole|metal|bell|rim|truss|cat|spoke/i.test(keySuffix);
    const isGloss = /bikeFrame|car|lacquer|glass|lamp/i.test(keySuffix);
    const isMatteNature = /rock|stone|boulder|curb|dirt|earth|mud|soil|bark|log|moss|grass|cliff|moatRim/i.test(keySuffix);
    return this.getOrCreate(key, () =>
      makeAnimeToonMaterial({
        color: new THREE.Color(color),
        roughness: isMatteNature ? 0.98 : isMetal ? 0.34 : isGloss ? 0.36 : 0.74,
        metalness: isMatteNature ? 0.0 : isMetal ? 0.62 : isGloss ? 0.16 : 0.04,
      })
    ) as THREE.MeshStandardMaterial;
  }

  /** Double-sided PBR-Cel material (for canopies, thin curtains, foliage planes) */
  public toonDouble(color: string): THREE.MeshStandardMaterial {
    const key = `toonDouble:${color}`;
    return this.getOrCreate(key, () =>
      makeAnimeToonMaterial({
        color: new THREE.Color(color),
        roughness: 0.78,
        metalness: 0.02,
        side: THREE.DoubleSide,
      })
    ) as THREE.MeshStandardMaterial;
  }

  /** Soft warm emissive material for Japanese porch lanterns, shop gooseneck bulbs & chochin paper lanterns */
  public emissive(color: string, intensity = 0.55): THREE.MeshStandardMaterial {
    const key = `emissive:${color}:${intensity}`;
    return this.getOrCreate(key, () =>
      new THREE.MeshStandardMaterial({
        color: new THREE.Color(color),
        emissive: new THREE.Color(color),
        emissiveIntensity: intensity,
        roughness: 0.35,
        metalness: 0.05,
      })
    ) as THREE.MeshStandardMaterial;
  }

  /** HD Plaster wall material with crisp stucco grain & subtle architectural panel seams */
  public plasterWall(color: string): THREE.MeshStandardMaterial {
    const key = `plaster:${color}`;
    return this.getOrCreate(key, () => {
      const c = document.createElement('canvas');
      c.width = 512;
      c.height = 512;
      const ctx = c.getContext('2d')!;
      ctx.fillStyle = color;
      ctx.fillRect(0, 0, 512, 512);

      // Fine warm/cool hand-troweled plaster mottling
      for (let i = 0; i < 1600; i++) {
        const x = (i * 137 + (i >> 2) * 31) % 512;
        const y = (i * 223 + (i >> 3) * 19) % 512;
        const r = 2 + (i % 6);
        ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.055)' : 'rgba(55,42,28,0.048)';
        ctx.fillRect(x, y, r, r);
      }

      // Subtle architectural stucco joints & light rain patina near top/bottom
      ctx.strokeStyle = 'rgba(65,52,40,0.085)';
      ctx.lineWidth = 1.5;
      for (let y = 64; y < 512; y += 64) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(512, y);
        ctx.stroke();
      }

      const tex = this.registerTex(c, 2, 2);
      return makeAnimeToonMaterial({
        map: tex,
        roughness: 0.82,
        metalness: 0.02,
      });
    }) as THREE.MeshStandardMaterial;
  }

  /** HD Roof tile stripes (Japanese kawara / glazed clay tile look) */
  public roofTiles(color: string): THREE.MeshStandardMaterial {
    const key = `roof:${color}`;
    return this.getOrCreate(key, () => {
      const c = document.createElement('canvas');
      c.width = 512;
      c.height = 512;
      const ctx = c.getContext('2d')!;
      ctx.fillStyle = color;
      ctx.fillRect(0, 0, 512, 512);

      // Curved kawara rib channels with specular ridge & trough shading
      for (let x = 0; x < 512; x += 24) {
        const g = ctx.createLinearGradient(x, 0, x + 24, 0);
        g.addColorStop(0.0, 'rgba(0,0,0,0.22)');
        g.addColorStop(0.22, 'rgba(255,255,255,0.14)');
        g.addColorStop(0.65, 'rgba(0,0,0,0.04)');
        g.addColorStop(1.0, 'rgba(0,0,0,0.20)');
        ctx.fillStyle = g;
        ctx.fillRect(x, 0, 24, 512);
      }
      // Horizontal overlapping tile courses
      for (let y = 0; y < 512; y += 36) {
        ctx.fillStyle = 'rgba(0,0,0,0.22)';
        ctx.fillRect(0, y, 512, 3);
        ctx.fillStyle = 'rgba(255,255,255,0.08)';
        ctx.fillRect(0, y + 3, 512, 2);
      }

      const tex = this.registerTex(c, 2, 2);
      return makeAnimeToonMaterial({
        map: tex,
        roughness: 0.56,
        metalness: 0.08,
      });
    }) as THREE.MeshStandardMaterial;
  }

  /** HD Dark Japanese cedar wood slats (traditional houses, sheds, trim) */
  public woodSlats(baseColor: string = PALETTE.woodDark): THREE.MeshStandardMaterial {
    const key = `woodSlats:${baseColor}`;
    return this.getOrCreate(key, () => {
      const c = document.createElement('canvas');
      c.width = 512;
      c.height = 512;
      const ctx = c.getContext('2d')!;
      ctx.fillStyle = baseColor;
      ctx.fillRect(0, 0, 512, 512);

      for (let y = 0; y < 512; y += 32) {
        ctx.fillStyle = y % 64 === 0 ? 'rgba(0,0,0,0.10)' : 'rgba(255,255,255,0.04)';
        ctx.fillRect(0, y, 512, 32);
        // Subtle wood fiber grain lines
        for (let g = 0; g < 6; g++) {
          ctx.fillStyle = g % 2 === 0 ? 'rgba(30,16,6,0.08)' : 'rgba(255,235,205,0.04)';
          ctx.fillRect(0, y + 4 + g * 4, 512, 1.5);
        }
        ctx.fillStyle = 'rgba(18,10,4,0.30)';
        ctx.fillRect(0, y + 29, 512, 3);
      }
      for (let x = 0; x < 512; x += 128) {
        ctx.fillStyle = 'rgba(22,12,6,0.24)';
        ctx.fillRect(x, 0, 6, 512);
      }

      const tex = this.registerTex(c, 2, 2);
      return makeAnimeToonMaterial({
        map: tex,
        roughness: 0.72,
        metalness: 0.03,
      });
    }) as THREE.MeshStandardMaterial;
  }

  public roofTile(color: string): THREE.MeshStandardMaterial {
    return this.roofTiles(color);
  }

  public woodSiding(baseColor: string = PALETTE.woodDark): THREE.MeshStandardMaterial {
    return this.woodSlats(baseColor);
  }

  /** HD Warm cream/beige Japanese concrete block wall pattern (ultra-matte with bump depth) */
  public concreteBlock(color: string = PALETTE.blockWall): THREE.MeshStandardMaterial {
    return this.boundaryMasonry('concrete_block', color);
  }

  /**
   * Ultra-matte realistic Japanese boundary wall masonry with paired 512x512 albedo + linear bump map
   * for crisp per-brick / per-stone mortar depth, bevel shadows, mineral pitting, and ZERO plastic shine.
   */
  public boundaryMasonry(
    variant: 'concrete_block' | 'red_brick' | 'ashlar_stone' | 'cobble_stone',
    colorOverride?: string
  ): THREE.MeshStandardMaterial {
    const key = `boundaryMasonry:${variant}:${colorOverride ?? 'default'}`;
    return this.getOrCreate(key, () => {
      const c = document.createElement('canvas');
      c.width = 512;
      c.height = 512;
      const ctx = c.getContext('2d')!;

      const b = document.createElement('canvas');
      b.width = 512;
      b.height = 512;
      const bctx = b.getContext('2d')!;

      const hash = (n: number) => {
        const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
        return s - Math.floor(s);
      };

      if (variant === 'concrete_block') {
        const base = colorOverride ?? PALETTE.blockWall;
        // Deep recessed mortar bed
        ctx.fillStyle = '#8b8173';
        ctx.fillRect(0, 0, 512, 512);
        bctx.fillStyle = '#242424';
        bctx.fillRect(0, 0, 512, 512);

        const rows = 8;
        const cols = 4;
        const rowH = 512 / rows;
        const colW = 512 / cols;
        const mortar = 5;

        for (let r = 0; r < rows; r++) {
          const y = r * rowH;
          const off = (r % 2) * (colW * 0.5);
          for (let col = -1; col <= cols; col++) {
            const x = col * colW + off;
            const h = hash(r * 31 + col * 17 + 5);
            const h2 = hash(r * 13 + col * 43 + 9);
            const bx = x + mortar * 0.5;
            const by = y + mortar * 0.5;
            const bw = colW - mortar;
            const bh = rowH - mortar;

            ctx.fillStyle = base;
            ctx.fillRect(bx, by, bw, bh);

            // Individual block tonal shift & porous aggregate shading
            if (h < 0.38) {
              ctx.fillStyle = `rgba(92,82,68,${0.05 + h * 0.14})`;
            } else if (h > 0.68) {
              ctx.fillStyle = `rgba(255,250,238,${0.06 + (h - 0.68) * 0.25})`;
            } else {
              ctx.fillStyle = `rgba(128,118,104,${0.04 + h2 * 0.06})`;
            }
            ctx.fillRect(bx, by, bw, bh);

            // Soft top highlight + bottom recessed shadow chamfer per block
            ctx.fillStyle = 'rgba(255,252,244,0.22)';
            ctx.fillRect(bx, by, bw, 3);
            ctx.fillStyle = 'rgba(54,48,40,0.24)';
            ctx.fillRect(bx, by + bh - 4, bw, 4);
            ctx.fillStyle = 'rgba(54,48,40,0.16)';
            ctx.fillRect(bx + bw - 3, by, 3, bh);

            // Bump height per block with beveled perimeter
            const bTone = Math.round(175 + (h - 0.5) * 44);
            bctx.fillStyle = `rgb(${bTone},${bTone},${bTone})`;
            bctx.fillRect(bx + 2, by + 2, bw - 4, bh - 4);
            bctx.strokeStyle = 'rgb(115,115,115)';
            bctx.lineWidth = 2;
            bctx.strokeRect(bx + 1, by + 1, bw - 2, bh - 2);
          }
        }
        // Subtle rain streaks & damp moss-mineral patina along bottom 20%
        const patina = ctx.createLinearGradient(0, 390, 0, 512);
        patina.addColorStop(0, 'rgba(72,74,56,0)');
        patina.addColorStop(1, 'rgba(66,70,52,0.24)');
        ctx.fillStyle = patina;
        ctx.fillRect(0, 390, 512, 122);
      } else if (variant === 'red_brick') {
        // Warm sandy lime mortar joints
        ctx.fillStyle = '#c4baa8';
        ctx.fillRect(0, 0, 512, 512);
        bctx.fillStyle = '#1d1d1d';
        bctx.fillRect(0, 0, 512, 512);

        const brickPalette = ['#a6523b', '#984733', '#b35c43', '#8c4230', '#ad593f', '#9c4f3b', '#7e3b2c'];
        const rows = 14;
        const cols = 6;
        const rowH = 512 / rows;
        const colW = 512 / cols;
        const mortar = 5.5;

        for (let r = 0; r < rows; r++) {
          const y = r * rowH;
          const off = (r % 2) * (colW * 0.5);
          for (let col = -1; col <= cols; col++) {
            const x = col * colW + off;
            const h = hash(r * 29 + col * 53 + 11);
            const h2 = hash(r * 71 + col * 19 + 3);
            const bx = x + mortar * 0.5;
            const by = y + mortar * 0.5;
            const bw = colW - mortar;
            const bh = rowH - mortar;

            ctx.fillStyle = brickPalette[Math.floor(h * brickPalette.length) % brickPalette.length];
            ctx.fillRect(bx, by, bw, bh);

            // Kiln-fired soot / clay gradient inside each individual brick
            const g = ctx.createLinearGradient(bx, by, bx, by + bh);
            g.addColorStop(0, 'rgba(255,228,205,0.16)');
            g.addColorStop(0.55, 'rgba(0,0,0,0)');
            g.addColorStop(1, 'rgba(32,14,8,0.26)');
            ctx.fillStyle = g;
            ctx.fillRect(bx, by, bw, bh);

            if (h2 > 0.72) {
              ctx.fillStyle = 'rgba(42,26,18,0.22)';
              ctx.fillRect(bx + bw * 0.12, by + 2, bw * 0.55, bh - 4);
            }

            // Bump height for each hand-laid brick
            const bTone = Math.round(182 + (h - 0.5) * 52);
            bctx.fillStyle = `rgb(${bTone},${bTone},${bTone})`;
            bctx.fillRect(bx + 1.5, by + 1.5, bw - 3, bh - 3);
            bctx.strokeStyle = 'rgb(118,118,118)';
            bctx.lineWidth = 1.5;
            bctx.strokeRect(bx + 1, by + 1, bw - 2, bh - 2);
          }
        }
        const damp = ctx.createLinearGradient(0, 410, 0, 512);
        damp.addColorStop(0, 'rgba(50,42,32,0)');
        damp.addColorStop(1, 'rgba(48,44,34,0.25)');
        ctx.fillStyle = damp;
        ctx.fillRect(0, 410, 512, 102);
      } else if (variant === 'ashlar_stone') {
        // Dressed Japanese Oya / granite cut stone wall (like upscale residential compounds & reference right side)
        ctx.fillStyle = '#6f6c66';
        ctx.fillRect(0, 0, 512, 512);
        bctx.fillStyle = '#181818';
        bctx.fillRect(0, 0, 512, 512);

        const stonePalette = ['#9a968e', '#8e8a81', '#a5a096', '#858178', '#958f84', '#a19d95'];
        const rowHeights = [74, 62, 70, 58, 72, 60, 62, 54];
        let y = 0;
        for (let r = 0; r < rowHeights.length; r++) {
          const rh = rowHeights[r];
          let x = (r % 2) * -42;
          let idx = 0;
          while (x < 512) {
            const h = hash(r * 41 + idx * 23 + 7);
            const sw = 88 + Math.floor(h * 68);
            const sx = x + 3;
            const sy = y + 3;
            const w = sw - 6;
            const hh = rh - 6;

            ctx.fillStyle = colorOverride ?? stonePalette[Math.floor(h * stonePalette.length) % stonePalette.length];
            ctx.fillRect(sx, sy, w, hh);

            // Chiseled stone face bevel & subtle mineral banding
            ctx.fillStyle = 'rgba(255,252,245,0.20)';
            ctx.fillRect(sx, sy, w, 4);
            ctx.fillRect(sx, sy, 3, hh);
            ctx.fillStyle = 'rgba(38,36,33,0.28)';
            ctx.fillRect(sx, sy + hh - 5, w, 5);
            ctx.fillRect(sx + w - 4, sy, 4, hh);

            // Fine horizontal stone-chisel striations
            for (let sLine = 0; sLine < 5; sLine++) {
              const ly = sy + 6 + ((sLine * 13 + Math.floor(h * 19)) % Math.max(8, hh - 10));
              ctx.fillStyle = sLine % 2 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(42,40,36,0.09)';
              ctx.fillRect(sx + 4, ly, w - 8, 2);
            }

            const bTone = Math.round(170 + (h - 0.5) * 60);
            bctx.fillStyle = `rgb(${bTone},${bTone},${bTone})`;
            bctx.fillRect(sx + 3, sy + 3, w - 6, hh - 6);
            bctx.strokeStyle = 'rgb(112,112,112)';
            bctx.lineWidth = 3;
            bctx.strokeRect(sx + 1.5, sy + 1.5, w - 3, hh - 3);

            x += sw;
            idx++;
          }
          y += rh;
        }
      } else {
        // 'cobble_stone': rustic Japanese stacked fieldstone (ishigaki) wall with deep mortar recesses
        ctx.fillStyle = '#6c665c';
        ctx.fillRect(0, 0, 512, 512);
        bctx.fillStyle = '#141414';
        bctx.fillRect(0, 0, 512, 512);

        const cobblePalette = ['#9a9183', '#877f72', '#a89f8f', '#7d786f', '#928879', '#8c867c', '#b0a695'];
        const rows = 9;
        const rowH = 512 / rows;
        for (let r = 0; r < rows; r++) {
          let x = (r % 2) * -32;
          let idx = 0;
          while (x < 512) {
            const h = hash(r * 59 + idx * 31 + 13);
            const h2 = hash(r * 17 + idx * 67 + 29);
            const w = 54 + h * 46;
            const hh = rowH * (0.78 + h2 * 0.16);
            const cx = x + w * 0.5;
            const cy = r * rowH + rowH * 0.5 + (h - 0.5) * 4;
            const rx = w * 0.44;
            const ry = hh * 0.44;

            const drawRoundedStone = (target: CanvasRenderingContext2D, fill: string, shrink = 0) => {
              target.fillStyle = fill;
              target.beginPath();
              target.moveTo(cx - rx + shrink, cy - ry * 0.65 + shrink);
              target.quadraticCurveTo(cx, cy - ry - 2 + shrink, cx + rx - shrink, cy - ry * 0.6 + shrink);
              target.quadraticCurveTo(cx + rx + 2 - shrink, cy, cx + rx * 0.9 - shrink, cy + ry * 0.72 - shrink);
              target.quadraticCurveTo(cx, cy + ry + 1 - shrink, cx - rx * 0.92 + shrink, cy + ry * 0.68 - shrink);
              target.quadraticCurveTo(cx - rx - 2 + shrink, cy, cx - rx + shrink, cy - ry * 0.65 + shrink);
              target.closePath();
              target.fill();
            };

            // Deep shadow rim + stone body + sunlit upper crest
            drawRoundedStone(ctx, 'rgba(34,30,24,0.42)', -1.5);
            drawRoundedStone(ctx, cobblePalette[Math.floor(h * cobblePalette.length) % cobblePalette.length], 1.5);
            ctx.fillStyle = 'rgba(255,250,240,0.16)';
            ctx.beginPath();
            ctx.ellipse(cx, cy - ry * 0.35, rx * 0.65, ry * 0.28, 0, 0, Math.PI * 2);
            ctx.fill();

            const bTone = Math.round(180 + (h2 - 0.5) * 65);
            drawRoundedStone(bctx, `rgb(${Math.round(bTone * 0.65)},${Math.round(bTone * 0.65)},${Math.round(bTone * 0.65)})`, 1);
            drawRoundedStone(bctx, `rgb(${bTone},${bTone},${bTone})`, 6);

            x += w;
            idx++;
          }
        }
      }

      // Universal fine matte mineral stone/brick grain (both albedo & bump) so nothing ever looks flat/plastic
      for (let i = 0; i < 3600; i++) {
        const px = (i * 107 + (i >> 3) * 37) % 512;
        const py = (i * 199 + (i >> 2) * 53) % 512;
        ctx.fillStyle = i % 2 === 0 ? 'rgba(255,250,240,0.065)' : 'rgba(36,30,24,0.085)';
        ctx.fillRect(px, py, 2, 2);
        bctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.09)' : 'rgba(0,0,0,0.11)';
        bctx.fillRect(px, py, 2, 2);
      }

      const repX = variant === 'red_brick' ? 2.4 : 2.2;
      const repY = variant === 'red_brick' ? 1.45 : 1.25;
      const mapTex = this.registerTex(c, repX, repY);
      const bumpTex = this.registerDataTex(b, repX, repY);

      return makeAnimeToonMaterial({
        map: mapTex,
        bumpMap: bumpTex,
        bumpScale: variant === 'cobble_stone' ? 0.055 : variant === 'red_brick' ? 0.048 : 0.042,
        roughness: 0.97,
        metalness: 0.0,
      });
    }) as THREE.MeshStandardMaterial;
  }

  /**
   * Realistic weathered Japanese cedar plank wood fence material with organic swirling grain,
   * knots, bevel vertical board joints, and paired linear bump map (strictly matte, zero plastic shine).
   */
  public realWoodFence(baseColor: string = '#8c6544'): THREE.MeshStandardMaterial {
    const key = `realWoodFence:${baseColor}`;
    return this.getOrCreate(key, () => {
      const c = document.createElement('canvas');
      c.width = 512;
      c.height = 512;
      const ctx = c.getContext('2d')!;

      const b = document.createElement('canvas');
      b.width = 512;
      b.height = 512;
      const bctx = b.getContext('2d')!;

      ctx.fillStyle = '#3a2617';
      ctx.fillRect(0, 0, 512, 512);
      bctx.fillStyle = '#181818';
      bctx.fillRect(0, 0, 512, 512);

      const plankCount = 8;
      const plankW = 512 / plankCount;
      const hash = (n: number) => {
        const s = Math.sin(n * 91.7 + 217.3) * 43758.5453;
        return s - Math.floor(s);
      };

      for (let p = 0; p < plankCount; p++) {
        const px = p * plankW;
        const h = hash(p * 19 + 3);
        const h2 = hash(p * 37 + 11);

        // Individual cedar board body
        ctx.fillStyle = baseColor;
        ctx.fillRect(px + 2, 0, plankW - 4, 512);

        // Per-plank natural heartwood/sapwood tone shift
        ctx.fillStyle =
          h < 0.4
            ? `rgba(42,24,10,${0.08 + h * 0.25})`
            : h > 0.65
              ? `rgba(225,188,140,${0.06 + (h - 0.65) * 0.22})`
              : `rgba(80,52,28,${0.05 + h2 * 0.08})`;
        ctx.fillRect(px + 2, 0, plankW - 4, 512);

        // Bump plank height + chamfer edge
        const bVal = Math.round(176 + (h - 0.5) * 34);
        bctx.fillStyle = `rgb(${bVal},${bVal},${bVal})`;
        bctx.fillRect(px + 3, 0, plankW - 6, 512);

        // Long organic wavy cedar wood grain fibers running vertically
        const fiberCount = 16;
        for (let f = 0; f < fiberCount; f++) {
          const fxBase = px + 5 + (f / fiberCount) * (plankW - 10);
          const phase = hash(p * 53 + f * 13) * Math.PI * 2;
          const amp = 1.4 + hash(p * 17 + f * 29) * 2.6;
          ctx.strokeStyle = f % 3 === 0 ? 'rgba(34,18,7,0.22)' : 'rgba(245,216,178,0.08)';
          ctx.lineWidth = f % 4 === 0 ? 1.6 : 1.0;
          ctx.beginPath();
          for (let y = 0; y <= 512; y += 16) {
            const gx = Math.max(px + 3, Math.min(px + plankW - 3, fxBase + Math.sin(y * 0.022 + phase) * amp));
            if (y === 0) ctx.moveTo(gx, y);
            else ctx.lineTo(gx, y);
          }
          ctx.stroke();

          bctx.strokeStyle = f % 2 === 0 ? 'rgba(90,90,90,0.35)' : 'rgba(235,235,235,0.22)';
          bctx.lineWidth = 1.1;
          bctx.beginPath();
          for (let y = 0; y <= 512; y += 24) {
            const gx = Math.max(px + 3, Math.min(px + plankW - 3, fxBase + Math.sin(y * 0.022 + phase) * amp));
            if (y === 0) bctx.moveTo(gx, y);
            else bctx.lineTo(gx, y);
          }
          bctx.stroke();
        }

        // Authentic small dark cedar wood knots on ~60% of planks
        if (h2 > 0.38) {
          const kx = px + 14 + h * (plankW - 28);
          const ky = 70 + h2 * 360;
          ctx.fillStyle = 'rgba(38,20,9,0.52)';
          ctx.beginPath();
          ctx.ellipse(kx, ky, 4.5, 9.5, 0.08, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = 'rgba(54,30,14,0.34)';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.ellipse(kx, ky, 8, 16, 0.08, 0, Math.PI * 2);
          ctx.stroke();
        }

        // Subtle left highlight / right groove shadow per vertical board
        ctx.fillStyle = 'rgba(255,236,204,0.10)';
        ctx.fillRect(px + 2, 0, 2, 512);
        ctx.fillStyle = 'rgba(24,12,5,0.34)';
        ctx.fillRect(px + plankW - 4, 0, 2, 512);
      }

      // Subtle weathered rain darkening near bottom & nail-head dots on horizontal rails
      const weatherGrad = ctx.createLinearGradient(0, 380, 0, 512);
      weatherGrad.addColorStop(0, 'rgba(36,28,20,0)');
      weatherGrad.addColorStop(1, 'rgba(34,26,18,0.28)');
      ctx.fillStyle = weatherGrad;
      ctx.fillRect(0, 380, 512, 132);

      const mapTex = this.registerTex(c, 2.2, 1);
      const bumpTex = this.registerDataTex(b, 2.2, 1);

      return makeAnimeToonMaterial({
        map: mapTex,
        bumpMap: bumpTex,
        bumpScale: 0.036,
        roughness: 0.94,
        metalness: 0.0,
      });
    }) as THREE.MeshStandardMaterial;
  }

  /** Matte concrete Japanese roadside drainage gutter (sokko) slab texture with bump relief */
  public drainageConcrete(): THREE.MeshStandardMaterial {
    return this.getOrCreate('drainageConcrete', () => {
      const c = document.createElement('canvas');
      c.width = 512;
      c.height = 512;
      const ctx = c.getContext('2d')!;
      const b = document.createElement('canvas');
      b.width = 512;
      b.height = 512;
      const bctx = b.getContext('2d')!;

      ctx.fillStyle = '#b9b4aa';
      ctx.fillRect(0, 0, 512, 512);
      bctx.fillStyle = '#929292';
      bctx.fillRect(0, 0, 512, 512);

      // Transverse precast concrete slab joints
      for (let y = 0; y < 512; y += 128) {
        ctx.fillStyle = 'rgba(54,50,45,0.34)';
        ctx.fillRect(0, y, 512, 5);
        ctx.fillStyle = 'rgba(248,244,234,0.16)';
        ctx.fillRect(0, y + 5, 512, 3);
        bctx.fillStyle = '#2a2a2a';
        bctx.fillRect(0, y, 512, 6);
      }
      // Longitudinal sunken drainage channel + water-stain streak
      ctx.fillStyle = 'rgba(62,59,54,0.24)';
      ctx.fillRect(52, 0, 32, 512);
      bctx.fillStyle = '#505050';
      bctx.fillRect(52, 0, 32, 512);
      ctx.fillStyle = 'rgba(255,252,244,0.14)';
      ctx.fillRect(86, 0, 14, 512);

      // Concrete aggregate pores & mineral grit
      for (let i = 0; i < 3600; i++) {
        const x = (i * 107 + (i >> 3) * 41) % 512;
        const y = (i * 197 + (i >> 2) * 53) % 512;
        const sz = 1 + (i % 3);
        ctx.fillStyle = i % 3 === 0 ? 'rgba(252,248,240,0.09)' : 'rgba(54,50,46,0.11)';
        ctx.fillRect(x, y, sz, sz);
        bctx.fillStyle = i % 2 === 0 ? 'rgba(210,210,210,0.22)' : 'rgba(65,65,65,0.24)';
        bctx.fillRect(x, y, sz, sz);
      }

      const tex = this.registerTex(c, 1, 2);
      const bumpTex = this.registerDataTex(b, 1, 2);
      return this.applyWorldSpaceVariation(
        makeAnimeToonMaterial({
          map: tex,
          bumpMap: bumpTex,
          bumpScale: 0.032,
          roughness: 0.95,
          metalness: 0.0,
        }) as THREE.MeshStandardMaterial,
        'drainConcrete',
        0.07,
        0.015,
        0.22,
        0.07
      );
    }) as THREE.MeshStandardMaterial;
  }

  /** Realistic matte poured concrete ground/sidewalk/curb material with pores, joints, bump depth & world variation */
  public detailedConcrete(baseColor: string = '#c9c4ba', repeat = 4): THREE.MeshStandardMaterial {
    const key = `detailedConcrete:${baseColor}:${repeat}`;
    return this.getOrCreate(key, () => {
      const c = document.createElement('canvas');
      c.width = 512;
      c.height = 512;
      const ctx = c.getContext('2d')!;
      const b = document.createElement('canvas');
      b.width = 512;
      b.height = 512;
      const bctx = b.getContext('2d')!;

      ctx.fillStyle = baseColor;
      ctx.fillRect(0, 0, 512, 512);
      bctx.fillStyle = '#8e8e8e';
      bctx.fillRect(0, 0, 512, 512);

      // Soft trowel cloud mottling
      for (let i = 0; i < 65; i++) {
        const x = (i * 137 + 43) % 512;
        const y = (i * 211 + 19) % 512;
        const r = 24 + (i % 5) * 14;
        ctx.fillStyle = i % 2 === 0 ? 'rgba(72,68,62,0.055)' : 'rgba(255,252,245,0.05)';
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
      // Subtle expansion joints
      ctx.fillStyle = 'rgba(66,62,56,0.22)';
      ctx.fillRect(0, 254, 512, 3);
      ctx.fillRect(254, 0, 3, 512);
      bctx.fillStyle = '#383838';
      bctx.fillRect(0, 254, 512, 4);
      bctx.fillRect(254, 0, 4, 512);

      // Fine mineral sand grit & tiny concrete air-pores
      for (let i = 0; i < 4200; i++) {
        const x = (i * 113 + (i >> 3) * 37) % 512;
        const y = (i * 227 + (i >> 2) * 59) % 512;
        const sz = i % 7 === 0 ? 2 : 1;
        ctx.fillStyle = i % 3 === 0 ? 'rgba(255,252,244,0.09)' : 'rgba(56,52,48,0.10)';
        ctx.fillRect(x, y, sz, sz);
        bctx.fillStyle = i % 2 === 0 ? 'rgba(220,220,220,0.22)' : 'rgba(64,64,64,0.24)';
        bctx.fillRect(x, y, sz, sz);
      }

      const tex = this.registerTex(c, repeat, repeat);
      const bumpTex = this.registerDataTex(b, repeat, repeat);
      return this.applyWorldSpaceVariation(
        makeAnimeToonMaterial({
          map: tex,
          bumpMap: bumpTex,
          bumpScale: 0.032,
          roughness: 0.95,
          metalness: 0.0,
        }) as THREE.MeshStandardMaterial,
        `conc_${baseColor}`,
        0.08,
        0.02,
        0.18,
        0.055
      );
    }) as THREE.MeshStandardMaterial;
  }

  /** Matte slotted roadside drainage grate (sokko steel/slate grate) */
  public drainGrate(): THREE.MeshStandardMaterial {
    return this.getOrCreate('drainGrate', () => {
      const c = document.createElement('canvas');
      c.width = 128;
      c.height = 128;
      const ctx = c.getContext('2d')!;
      ctx.fillStyle = '#73767a';
      ctx.fillRect(0, 0, 128, 128);
      // Outer metal frame border
      ctx.strokeStyle = '#909397';
      ctx.lineWidth = 8;
      ctx.strokeRect(4, 4, 120, 120);
      // Dark drainage slots
      ctx.fillStyle = '#33363b';
      for (let y = 14; y < 114; y += 14) {
        ctx.fillRect(14, y, 100, 6);
      }
      // Center cross rib
      ctx.fillStyle = '#7d8084';
      ctx.fillRect(60, 8, 8, 112);

      const tex = this.registerTex(c, 1, 1);
      return makeAnimeToonMaterial({
        map: tex,
        roughness: 0.88,
        metalness: 0.14,
      });
    }) as THREE.MeshStandardMaterial;
  }

  /** Ultra-detailed realistic Japanese asphalt road with 1024px mineral aggregate, dual-scale rotated world-space anti-tiling & crisp bump depth */
  public asphalt(): THREE.MeshStandardMaterial {
    return this.getOrCreate('asphalt', () => {
      const size = 1024;
      const c = document.createElement('canvas');
      c.width = size;
      c.height = size;
      const ctx = c.getContext('2d')!;
      const b = document.createElement('canvas');
      b.width = size;
      b.height = size;
      const bctx = b.getContext('2d')!;

      // Authentic sun-weathered Japanese residential asphalt slate-charcoal base
      ctx.fillStyle = '#5a5e66';
      ctx.fillRect(0, 0, size, size);
      bctx.fillStyle = '#808080';
      bctx.fillRect(0, 0, size, size);

      const hash = (n: number) => {
        const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
        return s - Math.floor(s);
      };

      // Tile-seamless helper: wraps shapes near canvas borders so zero seam line ever forms
      const fillSeamlessEllipse = (
        targetCtx: CanvasRenderingContext2D,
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
            targetCtx.beginPath();
            targetCtx.ellipse(px, py, rx, ry, rot, 0, Math.PI * 2);
            targetCtx.fill();
          }
        }
      };

      // Broad uneven weathered bitumen tone clouds (organic paving variation, tile-seamless)
      for (let i = 0; i < 140; i++) {
        const x = hash(i * 19.3 + 3) * size;
        const y = hash(i * 37.7 + 11) * size;
        const rx = 28 + hash(i * 53.1) * 78;
        const ry = 22 + hash(i * 71.9) * 64;
        const rot = hash(i * 13.7) * Math.PI;
        const tone = i % 3;
        ctx.fillStyle =
          tone === 0
            ? 'rgba(34,37,43,0.095)'
            : tone === 1
              ? 'rgba(198,196,192,0.06)'
              : 'rgba(92,88,82,0.065)';
        fillSeamlessEllipse(ctx, x, y, rx, ry, rot);
        bctx.fillStyle = tone === 0 ? 'rgba(104,104,104,0.14)' : 'rgba(148,148,148,0.12)';
        fillSeamlessEllipse(bctx, x, y, rx * 0.75, ry * 0.75, rot);
      }

      // Multi-grade crushed stone mineral aggregate (coarse 4-6px pebbles + medium 2-3px grit + fine quartz sand)
      for (let i = 0; i < 36000; i++) {
        const x = hash(i * 11.3 + 5.1) * size;
        const y = hash(i * 23.7 + 9.4) * size;
        const isCoarse = i % 14 === 0;
        const isMed = i % 3 === 0;
        const w = isCoarse ? 3.2 + hash(i * 3.1) * 2.4 : isMed ? 2.1 : 1.3;
        const h = isCoarse ? 2.6 + hash(i * 7.3) * 2.2 : isMed ? 1.8 : 1.3;
        const pick = i % 11;
        if (pick === 0) {
          // Pale quartz / feldspar mineral grain
          ctx.fillStyle = 'rgba(228,225,218,0.28)';
          bctx.fillStyle = 'rgba(242,242,242,0.52)';
        } else if (pick <= 3) {
          // Light warm granite chip
          ctx.fillStyle = 'rgba(166,164,158,0.23)';
          bctx.fillStyle = 'rgba(196,196,196,0.42)';
        } else if (pick <= 6) {
          // Dark basalt gravel & bitumen pit
          ctx.fillStyle = 'rgba(30,33,38,0.32)';
          bctx.fillStyle = 'rgba(42,42,42,0.48)';
        } else if (pick <= 8) {
          // Cool grey slate aggregate
          ctx.fillStyle = 'rgba(116,120,128,0.22)';
          bctx.fillStyle = 'rgba(155,155,155,0.32)';
        } else {
          // Subtle warm dust-settled ochre aggregate
          ctx.fillStyle = 'rgba(128,118,104,0.18)';
          bctx.fillStyle = 'rgba(112,112,112,0.30)';
        }
        ctx.fillRect(x, y, w, h);
        bctx.fillRect(x, y, w, h);
      }

      // Realistic branched weathered micro-cracks (thin dark tar crevice + subtle bright worn rim)
      for (let cr = 0; cr < 10; cr++) {
        let cx = hash(cr * 83.1 + 17) * size;
        let cy = hash(cr * 97.3 + 29) * size;
        let ang = hash(cr * 41.9) * Math.PI * 2;
        ctx.strokeStyle = 'rgba(24,26,30,0.42)';
        ctx.lineWidth = 1.6;
        bctx.strokeStyle = '#181818';
        bctx.lineWidth = 2.6;
        ctx.beginPath();
        bctx.beginPath();
        ctx.moveTo(cx, cy);
        bctx.moveTo(cx, cy);
        for (let st = 0; st < 16; st++) {
          ang += (hash(cr * 19.7 + st * 13.3) - 0.5) * 0.95;
          cx += Math.cos(ang) * 16;
          cy += Math.sin(ang) * 16;
          ctx.lineTo(cx, cy);
          bctx.lineTo(cx, cy);
        }
        ctx.stroke();
        bctx.stroke();
      }

      // Repeat 1x1 because buildRoadsChunk assigns true world-meter UVs (1 tile = 2.8m x 2.8m)
      const tex = this.registerTex(c, 1, 1);
      const bumpTex = this.registerDataTex(b, 1, 1);

      const mat = makeAnimeToonMaterial({
        map: tex,
        bumpMap: bumpTex,
        bumpScale: 0.062,
        roughness: 0.93,
        metalness: 0.0,
      }) as THREE.MeshStandardMaterial;

      // Dual-scale rotated world-space stochastic sampling + organic road weathering
      // Completely eliminates ANY visible tiling/repetition across 220m roads!
      const prevCompile = mat.onBeforeCompile;
      mat.customProgramCacheKey = () => 'japanese_asphalt_stochastic_v2';
      mat.onBeforeCompile = (shader, renderer) => {
        if (prevCompile) prevCompile(shader, renderer);
        shader.vertexShader =
          'varying vec3 vAsphaltWorldPos;\n' +
          shader.vertexShader.replace(
            '#include <worldpos_vertex>',
            `#include <worldpos_vertex>
            vAsphaltWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`
          );
        shader.fragmentShader =
          'varying vec3 vAsphaltWorldPos;\n' +
          shader.fragmentShader.replace(
            '#include <map_fragment>',
            `#ifdef USE_MAP
              vec2 _awp = vAsphaltWorldPos.xz;
              // Primary world-space aggregate (1 tile = 2.8m)
              vec2 _uvA = _awp * 0.357;
              // Secondary rotated non-harmonic aggregate (37 deg, 1 tile = 6.4m) to kill repetition
              mat2 _rot37 = mat2(0.7986, -0.6018, 0.6018, 0.7986);
              vec2 _uvB = (_rot37 * _awp) * 0.156 + vec2(0.37, 0.71);
              // Smooth organic blend mask between the two rotated scales
              float _blendN = 0.5 + 0.5 * sin(_awp.x * 0.21 + sin(_awp.y * 0.17)) * cos(_awp.y * 0.19 - cos(_awp.x * 0.13));
              float _blendW = smoothstep(0.22, 0.78, _blendN) * 0.46;
              vec4 _sampA = texture2D( map, _uvA );
              vec4 _sampB = texture2D( map, _uvB );
              vec4 sampledDiffuseColor = mix( _sampA, _sampB, _blendW );

              // Multi-octave weathered asphalt patina (subtle sun-fade, tire polish, damp/tar variation)
              float _m1 = sin(_awp.x * 0.085 + sin(_awp.y * 0.063)) * cos(_awp.y * 0.077 - cos(_awp.x * 0.051));
              float _m2 = sin(_awp.x * 0.29 + _awp.y * 0.23) * cos(_awp.x * 0.19 - _awp.y * 0.31);
              float _m3 = sin(_awp.x * 0.91 - _awp.y * 0.73) * cos(_awp.x * 0.67 + _awp.y * 0.83);
              float _wear = _m1 * 0.52 + _m2 * 0.32 + _m3 * 0.16;

              // Occasional subtle darker bitumen resurfacing patches in world space
              float _patchMask = smoothstep(0.54, 0.82, _m1 * 0.65 + _m2 * 0.35);
              float _shade = (1.0 + _wear * 0.11) * (1.0 - _patchMask * 0.10);
              vec3 _warmCool = vec3(
                _shade + _m2 * 0.014,
                _shade + _m1 * 0.008,
                _shade - _m2 * 0.012
              );
              sampledDiffuseColor.rgb = clamp(sampledDiffuseColor.rgb * _warmCool, 0.0, 1.0);
              diffuseColor *= sampledDiffuseColor;
            #endif`
          );
      };
      return mat;
    }) as THREE.MeshStandardMaterial;
  }

  /** Freshly-paved dark charcoal utility-trench asphalt repair patch with tar-sealed seam edge */
  public asphaltPatch(): THREE.MeshStandardMaterial {
    return this.getOrCreate('asphaltPatch', () => {
      const c = document.createElement('canvas');
      c.width = 256;
      c.height = 256;
      const ctx = c.getContext('2d')!;
      const b = document.createElement('canvas');
      b.width = 256;
      b.height = 256;
      const bctx = b.getContext('2d')!;

      ctx.fillStyle = '#43474f';
      ctx.fillRect(0, 0, 256, 256);
      bctx.fillStyle = '#848484';
      bctx.fillRect(0, 0, 256, 256);

      // Coarse fresh bitumen stone grit
      for (let i = 0; i < 4200; i++) {
        const x = (i * 73 + (i >> 3) * 31) % 256;
        const y = (i * 151 + (i >> 2) * 47) % 256;
        const sz = i % 5 === 0 ? 2 : 1.2;
        ctx.fillStyle = i % 3 === 0 ? 'rgba(182,184,190,0.18)' : 'rgba(20,22,26,0.28)';
        ctx.fillRect(x, y, sz, sz);
        bctx.fillStyle = i % 2 === 0 ? 'rgba(220,220,220,0.38)' : 'rgba(52,52,52,0.40)';
        bctx.fillRect(x, y, sz, sz);
      }

      // Authentic black tar sealant border around repair cutout
      ctx.strokeStyle = 'rgba(22,24,28,0.72)';
      ctx.lineWidth = 10;
      ctx.strokeRect(5, 5, 246, 246);
      bctx.strokeStyle = '#303030';
      bctx.lineWidth = 10;
      bctx.strokeRect(5, 5, 246, 246);

      const tex = this.registerTex(c, 1, 1, true);
      const bumpTex = this.registerDataTex(b, 1, 1);
      return makeAnimeToonMaterial({
        map: tex,
        bumpMap: bumpTex,
        bumpScale: 0.04,
        roughness: 0.90,
        metalness: 0.0,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      }) as THREE.MeshStandardMaterial;
    }) as THREE.MeshStandardMaterial;
  }

  /** Weathered matte thermoplastic white Japanese street lane/crosswalk paint (shows asphalt grit subtly underneath) */
  public roadPaint(): THREE.MeshStandardMaterial {
    return this.getOrCreate('roadPaint', () => {
      const c = document.createElement('canvas');
      c.width = 256;
      c.height = 256;
      const ctx = c.getContext('2d')!;
      ctx.fillStyle = '#ece9df';
      ctx.fillRect(0, 0, 256, 256);

      // Subtle tire-scuff & asphalt peek-through flecks so paint looks painted onto road, not plastic strips
      for (let i = 0; i < 2400; i++) {
        const x = (i * 89 + (i >> 3) * 29) % 256;
        const y = (i * 173 + (i >> 2) * 41) % 256;
        const sz = i % 7 === 0 ? 3 : 1.5;
        ctx.fillStyle = i % 4 === 0 ? 'rgba(92,94,100,0.22)' : 'rgba(130,128,122,0.14)';
        ctx.fillRect(x, y, sz, sz);
      }
      const tex = this.registerTex(c, 1, 1);
      return this.applyWorldSpaceVariation(
        makeAnimeToonMaterial({
          map: tex,
          roughness: 0.92,
          metalness: 0.0,
          polygonOffset: true,
          polygonOffsetFactor: -2,
          polygonOffsetUnits: -2,
        }) as THREE.MeshStandardMaterial,
        'roadPaint',
        0.075,
        0.012,
        0.24,
        0.07
      );
    }) as THREE.MeshStandardMaterial;
  }

  /** Embossed weathered cast-iron Japanese municipal manhole cover with concentric geometric tread & bump depth */
  public manholeCover(): THREE.MeshStandardMaterial {
    return this.getOrCreate('manholeCover', () => {
      const c = document.createElement('canvas');
      c.width = 256;
      c.height = 256;
      const ctx = c.getContext('2d')!;
      const b = document.createElement('canvas');
      b.width = 256;
      b.height = 256;
      const bctx = b.getContext('2d')!;

      ctx.fillStyle = '#555961';
      ctx.fillRect(0, 0, 256, 256);
      bctx.fillStyle = '#686868';
      bctx.fillRect(0, 0, 256, 256);

      const cx = 128;
      const cy = 128;

      // Outer heavy cast-iron frame ring
      ctx.strokeStyle = '#3b3e44';
      ctx.lineWidth = 14;
      ctx.beginPath();
      ctx.arc(cx, cy, 118, 0, Math.PI * 2);
      ctx.stroke();

      // Concentric raised non-slip rings
      const radii = [104, 82, 58, 34];
      for (const r of radii) {
        ctx.strokeStyle = '#737882';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.stroke();

        bctx.strokeStyle = '#dcdcdc';
        bctx.lineWidth = 6;
        bctx.beginPath();
        bctx.arc(cx, cy, r, 0, Math.PI * 2);
        bctx.stroke();
      }

      // Radial Japanese municipal spoke ribs
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        const x1 = cx + Math.cos(a) * 36;
        const y1 = cy + Math.sin(a) * 36;
        const x2 = cx + Math.cos(a) * 102;
        const y2 = cy + Math.sin(a) * 102;
        ctx.strokeStyle = i % 2 === 0 ? '#6e737c' : '#40444b';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();

        bctx.strokeStyle = i % 2 === 0 ? '#cfcfcf' : '#3a3a3a';
        bctx.lineWidth = 4.5;
        bctx.beginPath();
        bctx.moveTo(x1, y1);
        bctx.lineTo(x2, y2);
        bctx.stroke();
      }

      // Center crest emblem + subtle rust dust
      ctx.fillStyle = '#686d76';
      ctx.beginPath();
      ctx.arc(cx, cy, 24, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#3c3f45';
      ctx.lineWidth = 3;
      ctx.stroke();

      for (let i = 0; i < 650; i++) {
        const x = (i * 61 + 17) % 256;
        const y = (i * 139 + 29) % 256;
        ctx.fillStyle = i % 3 === 0 ? 'rgba(116,84,58,0.16)' : 'rgba(30,32,36,0.18)';
        ctx.fillRect(x, y, 2, 2);
      }

      const tex = this.registerTex(c, 1, 1, true);
      const bumpTex = this.registerDataTex(b, 1, 1);
      return makeAnimeToonMaterial({
        map: tex,
        bumpMap: bumpTex,
        bumpScale: 0.045,
        roughness: 0.76,
        metalness: 0.34,
      }) as THREE.MeshStandardMaterial;
    }) as THREE.MeshStandardMaterial;
  }

  /** Realistic 512x512 Japanese architectural window glass with interior depth, soft lace curtains & sky sheen */
  public windowGlass(tint: string = PALETTE.windowGlass): THREE.MeshStandardMaterial {
    const key = `glassV2:${tint}`;
    return this.getOrCreate(key, () => {
      const c = document.createElement('canvas');
      c.width = 512;
      c.height = 512;
      const ctx = c.getContext('2d')!;

      // Deep shaded room interior base (realistic dark architectural glazing, not flat bright blue)
      const bg = ctx.createLinearGradient(0, 0, 0, 512);
      bg.addColorStop(0, '#304558');
      bg.addColorStop(0.38, '#3f5b72');
      bg.addColorStop(0.76, '#2b3e4f');
      bg.addColorStop(1, '#1e2c39');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, 512, 512);

      // Subtle warm sunlit room depth glow inside (gives convincing interior volume behind glass)
      const roomGlow = ctx.createRadialGradient(256, 330, 26, 256, 310, 265);
      roomGlow.addColorStop(0, 'rgba(242, 220, 182, 0.24)');
      roomGlow.addColorStop(0.55, 'rgba(180, 168, 146, 0.10)');
      roomGlow.addColorStop(1, 'rgba(22, 32, 44, 0)');
      ctx.fillStyle = roomGlow;
      ctx.fillRect(0, 0, 512, 512);

      // Faint horizontal tatami/interior room silhouette hint deep inside
      ctx.fillStyle = 'rgba(28, 36, 44, 0.26)';
      ctx.fillRect(0, 365, 512, 147);
      ctx.fillStyle = 'rgba(228, 212, 184, 0.08)';
      ctx.fillRect(58, 86, 396, 260);

      // Authentic Japanese translucent pleated lace curtains (レースカーテン) along left & right sides
      const drawCurtain = (xStart: number, width: number, dir: 1 | -1) => {
        ctx.save();
        const cg = ctx.createLinearGradient(xStart, 0, xStart + width * dir, 0);
        cg.addColorStop(0, 'rgba(246, 244, 236, 0.50)');
        cg.addColorStop(0.68, 'rgba(235, 234, 228, 0.34)');
        cg.addColorStop(1, 'rgba(225, 228, 232, 0.04)');
        ctx.fillStyle = cg;
        ctx.fillRect(dir > 0 ? xStart : xStart - width, 16, width, 480);

        // Soft vertical pleat folds
        for (let f = 0; f < 6; f++) {
          const fx = xStart + dir * (10 + f * (width / 6.2));
          ctx.fillStyle = f % 2 === 0 ? 'rgba(255,255,255,0.16)' : 'rgba(62,78,94,0.16)';
          ctx.fillRect(fx, 18, 7, 476);
        }
        ctx.restore();
      };
      drawCurtain(14, 118, 1);
      drawCurtain(498, 118, -1);

      // Subtle exterior sky + bright cloud reflection gradient across upper half of glass
      const skyRefl = ctx.createLinearGradient(0, 0, 140, 320);
      skyRefl.addColorStop(0, 'rgba(186, 224, 250, 0.42)');
      skyRefl.addColorStop(0.45, 'rgba(148, 194, 228, 0.16)');
      skyRefl.addColorStop(1, 'rgba(120, 160, 195, 0)');
      ctx.fillStyle = skyRefl;
      ctx.fillRect(0, 0, 512, 340);

      // Soft oblique realistic specular reflection bands (subtle, never cartoonish)
      ctx.fillStyle = 'rgba(255,255,255,0.13)';
      ctx.beginPath();
      ctx.moveTo(56, 0);
      ctx.lineTo(148, 0);
      ctx.lineTo(0, 164);
      ctx.lineTo(0, 72);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = 'rgba(255,255,255,0.07)';
      ctx.beginPath();
      ctx.moveTo(212, 0);
      ctx.lineTo(252, 0);
      ctx.lineTo(0, 272);
      ctx.lineTo(0, 232);
      ctx.closePath();
      ctx.fill();

      // Subtle inner sash perimeter ambient occlusion shadow
      ctx.strokeStyle = 'rgba(16, 24, 32, 0.48)';
      ctx.lineWidth = 18;
      ctx.strokeRect(4, 4, 504, 504);

      // Crisp inner aluminum bead highlight
      ctx.strokeStyle = 'rgba(220, 232, 242, 0.25)';
      ctx.lineWidth = 2;
      ctx.strokeRect(14, 14, 484, 484);

      const tex = this.registerTex(c, 1, 1);
      tex.wrapS = THREE.ClampToEdgeWrapping;
      tex.wrapT = THREE.ClampToEdgeWrapping;
      return new THREE.MeshStandardMaterial({
        map: tex,
        roughness: 0.09,
        metalness: 0.28,
        envMapIntensity: 1.32,
      });
    }) as THREE.MeshStandardMaterial;
  }

  /** High-detail 512x512 Japanese AC outdoor unit (室外機) front panel with recessed fan, guard & louvers */
  public acUnitFront(): THREE.MeshStandardMaterial {
    return this.getOrCreate('acUnitFrontV1', () => {
      const c = document.createElement('canvas');
      c.width = 512;
      c.height = 384;
      const ctx = c.getContext('2d')!;
      const b = document.createElement('canvas');
      b.width = 512;
      b.height = 384;
      const bctx = b.getContext('2d')!;

      // Enamel cream-white metal cabinet body with subtle outdoor weathering gradient
      const bg = ctx.createLinearGradient(0, 0, 0, 384);
      bg.addColorStop(0, '#ebeae4');
      bg.addColorStop(0.55, '#e2e1da');
      bg.addColorStop(1, '#d1d0c8');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, 512, 384);
      bctx.fillStyle = '#888888';
      bctx.fillRect(0, 0, 512, 384);

      // Subtle top & bottom stamped panel seams + perimeter lip
      ctx.strokeStyle = 'rgba(92,96,102,0.34)';
      ctx.lineWidth = 4;
      ctx.strokeRect(6, 6, 500, 372);
      ctx.fillStyle = 'rgba(98,100,104,0.22)';
      ctx.fillRect(344, 10, 3, 364); // Vertical compressor bay seam
      bctx.fillStyle = '#404040';
      bctx.fillRect(344, 10, 4, 364);

      // Left recessed circular condenser fan chamber
      const fx = 186;
      const fy = 196;
      const fr = 136;
      const cavity = ctx.createRadialGradient(fx, fy, 12, fx, fy, fr);
      cavity.addColorStop(0, '#101419');
      cavity.addColorStop(0.75, '#1d232b');
      cavity.addColorStop(1, '#2f3742');
      ctx.fillStyle = cavity;
      ctx.beginPath();
      ctx.arc(fx, fy, fr, 0, Math.PI * 2);
      ctx.fill();
      bctx.fillStyle = '#1a1a1a';
      bctx.beginPath();
      bctx.arc(fx, fy, fr, 0, Math.PI * 2);
      bctx.fill();

      // Molded bevel flange around fan opening
      ctx.strokeStyle = '#c4c5be';
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.arc(fx, fy, fr + 3, 0, Math.PI * 2);
      ctx.stroke();

      // 3-blade curved propeller fan silhouetted inside the shroud
      ctx.save();
      ctx.translate(fx, fy);
      for (let i = 0; i < 3; i++) {
        ctx.save();
        ctx.rotate((i * Math.PI * 2) / 3 + 0.35);
        const bladeGrad = ctx.createLinearGradient(0, -18, 112, 24);
        bladeGrad.addColorStop(0, '#303842');
        bladeGrad.addColorStop(0.5, '#46505d');
        bladeGrad.addColorStop(1, '#262d36');
        ctx.fillStyle = bladeGrad;
        ctx.beginPath();
        ctx.ellipse(62, 0, 56, 30, 0.28, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      // Central motor hub cap
      ctx.fillStyle = '#242a32';
      ctx.beginPath();
      ctx.arc(0, 0, 26, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#535e6b';
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.restore();

      // Protective horizontal grille louver slats across the fan opening
      ctx.save();
      ctx.beginPath();
      ctx.arc(fx, fy, fr + 2, 0, Math.PI * 2);
      ctx.clip();
      for (let y = fy - fr; y <= fy + fr; y += 14) {
        ctx.fillStyle = 'rgba(20,24,28,0.68)';
        ctx.fillRect(fx - fr, y + 4, fr * 2, 4);
        ctx.fillStyle = '#d4d5ce';
        ctx.fillRect(fx - fr, y, fr * 2, 4);
        bctx.fillStyle = '#dedede';
        bctx.fillRect(fx - fr, y, fr * 2, 5);
      }
      // Vertical structural support ribs of the grille
      for (const vx of [fx - 76, fx - 26, fx + 26, fx + 76]) {
        ctx.fillStyle = '#cfd1ca';
        ctx.fillRect(vx - 2, fy - fr, 4, fr * 2);
        bctx.fillStyle = '#e8e8e8';
        bctx.fillRect(vx - 2, fy - fr, 4, fr * 2);
      }
      ctx.restore();

      // Outer fan guard ring screw tabs
      ctx.strokeStyle = '#aeb1aa';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(fx, fy, fr + 1, 0, Math.PI * 2);
      ctx.stroke();

      // Right compressor bay: clean manufacturer logo badge, recessed handle slot & spec sticker
      ctx.fillStyle = '#365a86';
      ctx.fillRect(366, 46, 114, 24);
      ctx.fillStyle = '#f5f7fa';
      ctx.font = 'bold 14px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('TSUKIMI', 423, 63);

      // Embossed ventilation louvers on lower-right service panel
      for (let i = 0; i < 6; i++) {
        const ly = 248 + i * 16;
        ctx.fillStyle = '#4c5259';
        ctx.fillRect(368, ly, 112, 5);
        ctx.fillStyle = '#f4f4ef';
        ctx.fillRect(368, ly + 5, 112, 3);
        bctx.fillStyle = '#282828';
        bctx.fillRect(368, ly, 112, 5);
        bctx.fillStyle = '#dcdcdc';
        bctx.fillRect(368, ly + 5, 112, 3);
      }

      // Authentic tiny yellow/red safety notice decal + serial label
      ctx.fillStyle = '#efe9d4';
      ctx.fillRect(374, 116, 98, 52);
      ctx.fillStyle = '#d4a62a';
      ctx.fillRect(378, 120, 90, 12);
      ctx.fillStyle = '#484d54';
      ctx.fillRect(380, 138, 72, 4);
      ctx.fillRect(380, 146, 82, 4);
      ctx.fillRect(380, 154, 58, 4);

      // Subtle water-streak grime near bottom edge (authentic suburban outdoor patina)
      const grime = ctx.createLinearGradient(0, 324, 0, 384);
      grime.addColorStop(0, 'rgba(84,82,76,0)');
      grime.addColorStop(1, 'rgba(72,70,64,0.18)');
      ctx.fillStyle = grime;
      ctx.fillRect(0, 324, 512, 60);

      const tex = this.registerTex(c, 1, 1);
      tex.wrapS = THREE.ClampToEdgeWrapping;
      tex.wrapT = THREE.ClampToEdgeWrapping;
      const bumpTex = this.registerDataTex(b, 1, 1);
      return makeAnimeToonMaterial({
        map: tex,
        bumpMap: bumpTex,
        bumpScale: 0.035,
        roughness: 0.56,
        metalness: 0.22,
      }) as THREE.MeshStandardMaterial;
    }) as THREE.MeshStandardMaterial;
  }

  /** Rich 512x512 warm-lit Japanese Shotengai storefront window display interior per shop category */
  public shopInteriorDisplay(
    category: 'produce' | 'bakery' | 'books' | 'flowers' | 'market' | 'cafe' | 'pharmacy' | 'sushi',
    accentColor: string
  ): THREE.MeshStandardMaterial {
    const key = `shopDisp:${category}:${accentColor}`;
    return this.getOrCreate(key, () => {
      const c = document.createElement('canvas');
      c.width = 512;
      c.height = 512;
      const ctx = c.getContext('2d')!;

      // Warm lit Japanese shop interior backdrop
      const bg = ctx.createLinearGradient(0, 0, 0, 512);
      if (category === 'cafe') {
        bg.addColorStop(0, '#5a3d28');
        bg.addColorStop(0.45, '#8c613f');
        bg.addColorStop(1, '#3e291b');
      } else if (category === 'pharmacy' || category === 'market') {
        bg.addColorStop(0, '#fffbf0');
        bg.addColorStop(0.5, '#f2e8d4');
        bg.addColorStop(1, '#cfc2aa');
      } else {
        bg.addColorStop(0, '#f7ecd6');
        bg.addColorStop(0.48, '#e3cfa9');
        bg.addColorStop(1, '#9e7e56');
      }
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, 512, 512);

      // Warm overhead shop fluorescent/pendant ceiling light pools
      for (const lx of [135, 375]) {
        const glow = ctx.createRadialGradient(lx, 56, 8, lx, 86, 155);
        glow.addColorStop(0, 'rgba(255, 248, 214, 0.85)');
        glow.addColorStop(0.5, 'rgba(255, 224, 158, 0.28)');
        glow.addColorStop(1, 'rgba(255, 210, 140, 0)');
        ctx.fillStyle = glow;
        ctx.fillRect(0, 0, 512, 260);
        // Pendant lamp shade
        ctx.fillStyle = '#3a342e';
        ctx.fillRect(lx - 2, 0, 4, 34);
        ctx.fillStyle = category === 'cafe' ? '#c87e3c' : '#ebe6dc';
        ctx.beginPath();
        ctx.moveTo(lx - 26, 52);
        ctx.lineTo(lx - 12, 32);
        ctx.lineTo(lx + 12, 32);
        ctx.lineTo(lx + 26, 52);
        ctx.closePath();
        ctx.fill();
      }

      // Interior wooden shelving & category-specific merchandise rows
      const drawShelf = (sy: number, shelfCol = '#8a623f') => {
        ctx.fillStyle = 'rgba(28, 20, 14, 0.25)';
        ctx.fillRect(24, sy + 12, 464, 14);
        ctx.fillStyle = shelfCol;
        ctx.fillRect(24, sy, 464, 14);
        ctx.fillStyle = 'rgba(255,255,255,0.16)';
        ctx.fillRect(24, sy, 464, 3);
      };

      if (category === 'bakery') {
        for (const sy of [195, 315, 430]) {
          drawShelf(sy, '#9a6b3f');
          for (let bx = 46; bx < 450; bx += 68) {
            // Wicker tray
            ctx.fillStyle = '#c29457';
            ctx.fillRect(bx, sy - 16, 54, 16);
            // Golden melonpan / pastries / loaves
            ctx.fillStyle = (bx / 68) % 2 === 0 ? '#d8913a' : '#c4742a';
            ctx.beginPath();
            ctx.ellipse(bx + 27, sy - 20, 22, 14, 0, Math.PI, 0);
            ctx.fill();
            ctx.fillStyle = '#f4cb7d';
            ctx.beginPath();
            ctx.ellipse(bx + 23, sy - 25, 11, 5, -0.15, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      } else if (category === 'books') {
        const bookPalette = ['#c74b45', '#3e6fa5', '#d9a441', '#4c8c5c', '#f0eadb', '#7b5ba6', '#d87a4a'];
        for (const sy of [175, 285, 395, 478]) {
          drawShelf(sy, '#704d30');
          let bx = 34;
          let bi = 0;
          while (bx < 462) {
            const bw = 14 + ((bi * 7 + sy) % 14);
            const bh = 54 + ((bi * 13 + sy) % 26);
            ctx.fillStyle = bookPalette[(bi + sy) % bookPalette.length];
            ctx.fillRect(bx, sy - bh, bw - 2, bh);
            ctx.fillStyle = 'rgba(255,255,255,0.22)';
            ctx.fillRect(bx + 2, sy - bh + 8, bw - 6, 8);
            bx += bw;
            bi++;
          }
        }
      } else if (category === 'flowers') {
        drawShelf(315, '#7a5c3c');
        drawShelf(450, '#6a5035');
        const blooms = ['#e85a71', '#f5c242', '#f7f3e8', '#b774d6', '#ef8748', '#eb6ca4'];
        for (let i = 0; i < 8; i++) {
          const fx = 52 + i * 56;
          // Terracotta / ceramic pot
          ctx.fillStyle = i % 2 === 0 ? '#b86442' : '#d8d2c5';
          ctx.fillRect(fx - 16, 266, 32, 49);
          // Leafy stems
          ctx.fillStyle = '#3c7a44';
          ctx.beginPath();
          ctx.arc(fx, 250, 24, 0, Math.PI * 2);
          ctx.fill();
          // Bright flowers
          for (let k = 0; k < 4; k++) {
            ctx.fillStyle = blooms[(i + k) % blooms.length];
            ctx.beginPath();
            ctx.arc(fx - 12 + k * 8, 236 + (k % 2) * 12, 8, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        for (let i = 0; i < 6; i++) {
          const fx = 66 + i * 74;
          ctx.fillStyle = '#4b6c52';
          ctx.fillRect(fx - 20, 396, 40, 54);
          ctx.fillStyle = '#2f6d3a';
          ctx.beginPath();
          ctx.arc(fx, 378, 30, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = blooms[(i * 2) % blooms.length];
          ctx.beginPath();
          ctx.arc(fx, 366, 13, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (category === 'produce') {
        drawShelf(270, '#8d653e');
        drawShelf(430, '#785634');
        const veggies = ['#df4836', '#f2a93b', '#5ea644', '#8b52a8', '#e8cf48', '#e5763a'];
        for (let row = 0; row < 2; row++) {
          const sy = row === 0 ? 270 : 430;
          for (let i = 0; i < 5; i++) {
            const cx = 42 + i * 88;
            // Wooden produce box
            ctx.fillStyle = '#b98b55';
            ctx.fillRect(cx, sy - 46, 76, 46);
            ctx.strokeStyle = '#7c5830';
            ctx.lineWidth = 3;
            ctx.strokeRect(cx, sy - 46, 76, 46);
            // Piled colorful fruits/veggies
            ctx.fillStyle = veggies[(i + row * 3) % veggies.length];
            for (let p = 0; p < 5; p++) {
              ctx.beginPath();
              ctx.arc(cx + 15 + p * 12, sy - 50 - (p % 2) * 8, 12, 0, Math.PI * 2);
              ctx.fill();
            }
            // Little yellow price tag
            ctx.fillStyle = '#fff5b8';
            ctx.fillRect(cx + 18, sy - 34, 40, 20);
            ctx.fillStyle = '#c42b23';
            ctx.font = 'bold 13px sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText(`¥${120 + i * 30}`, cx + 38, sy - 19);
          }
        }
      } else if (category === 'cafe') {
        // Warm Showa kissaten interior: wood wall paneling, menu board, counter & coffee siphon
        ctx.fillStyle = '#2d4536';
        ctx.fillRect(150, 96, 212, 128);
        ctx.strokeStyle = '#b5844e';
        ctx.lineWidth = 8;
        ctx.strokeRect(150, 96, 212, 128);
        ctx.fillStyle = '#f5ecd8';
        ctx.font = 'bold 20px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('COFFEE · 喫茶', 256, 134);
        ctx.font = '15px sans-serif';
        ctx.fillText('ブレンド ¥380', 256, 166);
        ctx.fillText('クリームソーダ ¥450', 256, 194);
        // Dark timber counter & cups
        ctx.fillStyle = '#5c3c22';
        ctx.fillRect(18, 336, 476, 176);
        ctx.fillStyle = '#8d5f39';
        ctx.fillRect(18, 326, 476, 16);
        for (const cx of [110, 210, 355]) {
          ctx.fillStyle = '#f8f5ee';
          ctx.fillRect(cx, 298, 28, 28);
          ctx.fillStyle = '#d4c8b4';
          ctx.fillRect(cx - 5, 322, 38, 6);
        }
      } else if (category === 'sushi') {
        // Traditional Japanese wooden hinoki counter + shoji wall + warm hanging lantern glow
        ctx.fillStyle = '#f6ecd7';
        ctx.fillRect(30, 88, 452, 210);
        ctx.strokeStyle = '#8b643f';
        ctx.lineWidth = 5;
        for (let sx = 30; sx <= 482; sx += 56) {
          ctx.beginPath();
          ctx.moveTo(sx, 88);
          ctx.lineTo(sx, 298);
          ctx.stroke();
        }
        for (let sy = 88; sy <= 298; sy += 52) {
          ctx.beginPath();
          ctx.moveTo(30, sy);
          ctx.lineTo(482, sy);
          ctx.stroke();
        }
        // Wooden menu plaques (木札)
        for (let i = 0; i < 6; i++) {
          ctx.fillStyle = '#d9b580';
          ctx.fillRect(58 + i * 68, 120, 40, 108);
          ctx.strokeStyle = '#75502d';
          ctx.lineWidth = 2;
          ctx.strokeRect(58 + i * 68, 120, 40, 108);
          ctx.fillStyle = '#2d241c';
          ctx.fillRect(74 + i * 68, 134, 8, 76);
        }
        // Hinoki counter + glass neta case
        ctx.fillStyle = '#d8b482';
        ctx.fillRect(16, 332, 480, 180);
        ctx.fillStyle = 'rgba(218, 238, 248, 0.55)';
        ctx.fillRect(90, 272, 332, 60);
        ctx.strokeStyle = '#8f98a0';
        ctx.strokeRect(90, 272, 332, 60);
      } else {
        // Pharmacy / Butcher / Fish / Appliances / Stationery / Sweets / Watches / Rice / Laundry
        const itemCols = [accentColor, '#f4d35e', '#4b86b4', '#e06d53', '#6ca66c', '#f5f2eb'];
        for (const sy of [195, 310, 425]) {
          drawShelf(sy, '#c6ccd2');
          for (let i = 0; i < 8; i++) {
            const ix = 42 + i * 56;
            const ih = 34 + ((i * 11 + sy) % 24);
            ctx.fillStyle = itemCols[(i + sy) % itemCols.length];
            ctx.fillRect(ix, sy - ih, 40, ih);
            ctx.fillStyle = 'rgba(255,255,255,0.72)';
            ctx.fillRect(ix + 5, sy - ih + 8, 30, 10);
          }
        }
      }

      // Authentic Japanese vertical sale/open poster strip inside window corner
      ctx.fillStyle = '#fbf6e9';
      ctx.fillRect(36, 48, 44, 118);
      ctx.strokeStyle = accentColor;
      ctx.lineWidth = 4;
      ctx.strokeRect(36, 48, 44, 118);
      ctx.fillStyle = '#c42e27';
      ctx.font = 'bold 20px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('営', 58, 78);
      ctx.fillText('業', 58, 106);
      ctx.fillText('中', 58, 134);

      // Subtle plate-glass reflection wash & inner frame shadow so window reads as real glass!
      const sheen = ctx.createLinearGradient(0, 0, 512, 380);
      sheen.addColorStop(0, 'rgba(216, 238, 255, 0.24)');
      sheen.addColorStop(0.32, 'rgba(255, 255, 255, 0.08)');
      sheen.addColorStop(0.65, 'rgba(180, 212, 236, 0.02)');
      sheen.addColorStop(1, 'rgba(24, 34, 46, 0.22)');
      ctx.fillStyle = sheen;
      ctx.fillRect(0, 0, 512, 512);

      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      ctx.beginPath();
      ctx.moveTo(92, 0);
      ctx.lineTo(174, 0);
      ctx.lineTo(0, 198);
      ctx.lineTo(0, 116);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = 'rgba(22, 28, 34, 0.44)';
      ctx.lineWidth = 16;
      ctx.strokeRect(4, 4, 504, 504);

      const tex = this.registerTex(c, 1, 1);
      tex.wrapS = THREE.ClampToEdgeWrapping;
      tex.wrapT = THREE.ClampToEdgeWrapping;
      return new THREE.MeshStandardMaterial({
        map: tex,
        emissive: new THREE.Color('#3b2c1a'),
        emissiveIntensity: 0.16,
        roughness: 0.14,
        metalness: 0.18,
        envMapIntensity: 1.15,
      });
    }) as THREE.MeshStandardMaterial;
  }

  /** Vertical projecting Japanese shop blade sign (突き出し看板) */
  public bladeSign(label: string, accentColor: string): THREE.MeshStandardMaterial {
    const key = `bladeSign:${label}:${accentColor}`;
    return this.getOrCreate(key, () => {
      const c = document.createElement('canvas');
      c.width = 128;
      c.height = 384;
      const ctx = c.getContext('2d')!;
      ctx.fillStyle = '#faf5e8';
      ctx.fillRect(0, 0, 128, 384);
      ctx.fillStyle = accentColor;
      ctx.fillRect(0, 0, 128, 34);
      ctx.fillRect(0, 350, 128, 34);
      ctx.strokeStyle = accentColor;
      ctx.lineWidth = 8;
      ctx.strokeRect(4, 4, 120, 376);

      // Extract leading Japanese characters for authentic vertical sign lettering
      const jpPart = label.split(' ')[0] || label.slice(0, 3);
      const chars = Array.from(jpPart).slice(0, 4);
      ctx.fillStyle = '#2d251f';
      ctx.font = 'bold 54px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const spacing = Math.min(72, 270 / Math.max(1, chars.length));
      const startY = 192 - ((chars.length - 1) * spacing) * 0.5;
      chars.forEach((ch, idx) => {
        ctx.fillText(ch, 64, startY + idx * spacing);
      });

      const tex = this.registerTex(c, 1, 1);
      tex.wrapS = THREE.ClampToEdgeWrapping;
      tex.wrapT = THREE.ClampToEdgeWrapping;
      return makeAnimeToonMaterial({
        map: tex,
        roughness: 0.42,
        metalness: 0.12,
      });
    }) as THREE.MeshStandardMaterial;
  }

  /** Real crystal-clear transparent reflective storefront showcase plate glass so 3D interior goods shine through vividly */
  public showcaseGlass(): THREE.MeshStandardMaterial {
    return this.getOrCreate('showcasePlateGlassV2', () => {
      const c = document.createElement('canvas');
      c.width = 256;
      c.height = 256;
      const ctx = c.getContext('2d')!;
      ctx.clearRect(0, 0, 256, 256);
      // Barely-there cool sky glass tint (alpha 0.08) so 3D interior shelves & products are 100% crisp and clear!
      ctx.fillStyle = 'rgba(218, 244, 255, 0.08)';
      ctx.fillRect(0, 0, 256, 256);
      // Crisp oblique sunlit window specular reflection streaks (classic anime glass read!)
      ctx.fillStyle = 'rgba(255, 255, 255, 0.44)';
      ctx.beginPath();
      ctx.moveTo(34, 0);
      ctx.lineTo(74, 0);
      ctx.lineTo(0, 86);
      ctx.lineTo(0, 44);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.24)';
      ctx.beginPath();
      ctx.moveTo(96, 0);
      ctx.lineTo(114, 0);
      ctx.lineTo(0, 128);
      ctx.lineTo(0, 110);
      ctx.closePath();
      ctx.fill();
      // Subtle lower-right sky bounce & thin inner bevel highlight
      ctx.fillStyle = 'rgba(220, 246, 255, 0.16)';
      ctx.beginPath();
      ctx.moveTo(256, 176);
      ctx.lineTo(256, 210);
      ctx.lineTo(192, 256);
      ctx.lineTo(156, 256);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
      ctx.lineWidth = 4;
      ctx.strokeRect(2, 2, 252, 252);

      const tex = this.registerTex(c, 1, 1);
      tex.wrapS = THREE.ClampToEdgeWrapping;
      tex.wrapT = THREE.ClampToEdgeWrapping;
      return new THREE.MeshStandardMaterial({
        map: tex,
        color: '#ffffff',
        roughness: 0.08,
        metalness: 0.12,
        transparent: true,
        opacity: 0.92,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
    }) as THREE.MeshStandardMaterial;
  }

  /** Authentic Japanese license plate texture (yellow for Kei cars, white for standard sedans) */
  public carLicensePlate(isKei: boolean): THREE.MeshStandardMaterial {
    const key = `jpPlate:${isKei ? 'kei' : 'std'}`;
    return this.getOrCreate(key, () => {
      const c = document.createElement('canvas');
      c.width = 256;
      c.height = 128;
      const ctx = c.getContext('2d')!;
      ctx.fillStyle = isKei ? '#f2c636' : '#f7f7f2';
      ctx.fillRect(0, 0, 256, 128);
      ctx.strokeStyle = isKei ? '#2b2618' : '#2a5a3c';
      ctx.lineWidth = 6;
      ctx.strokeRect(4, 4, 248, 120);
      ctx.fillStyle = isKei ? '#222018' : '#1f5a38';
      ctx.font = 'bold 28px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(isKei ? '練馬 580' : '練馬 300', 128, 42);
      ctx.font = 'bold 46px sans-serif';
      ctx.fillText(isKei ? 'あ 42-18' : 'さ 19-74', 128, 96);
      const tex = this.registerTex(c, 1, 1);
      tex.wrapS = THREE.ClampToEdgeWrapping;
      tex.wrapT = THREE.ClampToEdgeWrapping;
      return makeAnimeToonMaterial({
        map: tex,
        roughness: 0.42,
        metalness: 0.16,
      });
    }) as THREE.MeshStandardMaterial;
  }

  /** Detailed Japanese suburban house facade texture for distant outer-suburb houses (windows, foundation, belt trim) */
  public outerHouseFacade(wallColor: string): THREE.MeshStandardMaterial {
    const key = `outerHouse:${wallColor}`;
    return this.getOrCreate(key, () => {
      const c = document.createElement('canvas');
      c.width = 512;
      c.height = 512;
      const ctx = c.getContext('2d')!;
      ctx.fillStyle = wallColor;
      ctx.fillRect(0, 0, 512, 512);

      // Subtle vertical siding & stucco grain
      for (let i = 0; i < 64; i++) {
        ctx.fillStyle = i % 2 === 0 ? 'rgba(0,0,0,0.03)' : 'rgba(255,255,255,0.03)';
        ctx.fillRect(i * 8, 0, 4, 512);
      }

      // Concrete foundation base strip
      ctx.fillStyle = '#9b9892';
      ctx.fillRect(0, 466, 512, 46);
      ctx.fillStyle = '#6f7378';
      ctx.fillRect(0, 462, 512, 6);

      // Dark wood horizontal 1F/2F belt band & corner pilasters
      ctx.fillStyle = '#6c5848';
      ctx.fillRect(0, 246, 512, 16);
      ctx.fillRect(0, 0, 14, 466);
      ctx.fillRect(498, 0, 14, 466);
      // Under-eaves roof shadow gradient at top
      const eavesGrad = ctx.createLinearGradient(0, 0, 0, 46);
      eavesGrad.addColorStop(0, 'rgba(32,28,24,0.42)');
      eavesGrad.addColorStop(1, 'rgba(32,28,24,0)');
      ctx.fillStyle = eavesGrad;
      ctx.fillRect(0, 0, 512, 46);

      // Draw crisp recessed Japanese double-sliding windows on 2F & 1F
      const drawWin = (wx: number, wy: number, ww: number, wh: number, withShutter: boolean) => {
        // Visor shadow above
        ctx.fillStyle = 'rgba(24,22,20,0.34)';
        ctx.fillRect(wx - 8, wy - 12, ww + 16, 12);
        // Dark timber outer casing
        ctx.fillStyle = '#6e5038';
        ctx.fillRect(wx - 6, wy - 6, ww + 12, wh + 12);
        // Dark reflective interior glazing
        const wg = ctx.createLinearGradient(wx, wy, wx, wy + wh);
        wg.addColorStop(0, '#3a546b');
        wg.addColorStop(0.55, '#4b6b84');
        wg.addColorStop(1, '#273948');
        ctx.fillStyle = wg;
        ctx.fillRect(wx, wy, ww, wh);
        // Soft white lace curtain sides
        ctx.fillStyle = 'rgba(244,242,235,0.42)';
        ctx.fillRect(wx + 3, wy + 3, ww * 0.22, wh - 6);
        ctx.fillRect(wx + ww * 0.78 - 3, wy + 3, ww * 0.22, wh - 6);
        // Aluminum center meeting stile & sill
        ctx.fillStyle = '#b4bdc4';
        ctx.fillRect(wx + ww * 0.5 - 2, wy, 4, wh);
        ctx.fillRect(wx - 8, wy + wh + 3, ww + 16, 6);
        // Optional side storm-shutter pocket box (戸袋)
        if (withShutter) {
          ctx.fillStyle = '#6b7075';
          ctx.fillRect(wx + ww + 8, wy - 4, 34, wh + 8);
          ctx.fillStyle = 'rgba(255,255,255,0.18)';
          for (let sy = wy + 4; sy < wy + wh; sy += 12) {
            ctx.fillRect(wx + ww + 11, sy, 28, 3);
          }
        }
      };

      // 2F windows (two neat bays)
      drawWin(74, 78, 126, 114, true);
      drawWin(296, 78, 134, 114, false);
      // 1F sliding veranda window + entrance door bay
      drawWin(266, 304, 168, 136, false);
      // 1F Japanese front door with canopy shadow
      ctx.fillStyle = 'rgba(24,20,16,0.32)';
      ctx.fillRect(64, 294, 112, 18);
      ctx.fillStyle = '#5e402a';
      ctx.fillRect(74, 306, 90, 156);
      ctx.fillStyle = '#7c5538';
      ctx.fillRect(82, 314, 74, 148);
      ctx.fillStyle = '#7fa4bf';
      ctx.fillRect(94, 326, 20, 96);

      const tex = this.registerTex(c, 1, 1);
      tex.wrapS = THREE.ClampToEdgeWrapping;
      tex.wrapT = THREE.ClampToEdgeWrapping;
      return makeAnimeToonMaterial({
        map: tex,
        roughness: 0.88,
        metalness: 0.04,
      });
    }) as THREE.MeshStandardMaterial;
  }

  /** Detailed sandy dirt / kachi jameen (Empty Lot, Schoolyard & paths) with pebbles, soil depth, bump relief & zero tiling */
  public dirtGround(baseColor: string = PALETTE.dirt, sparseGrass = true): THREE.MeshStandardMaterial {
    const key = `dirt:${baseColor}:${sparseGrass}`;
    return this.getOrCreate(key, () => {
      const c = document.createElement('canvas');
      c.width = 512;
      c.height = 512;
      const ctx = c.getContext('2d')!;
      const b = document.createElement('canvas');
      b.width = 512;
      b.height = 512;
      const bctx = b.getContext('2d')!;

      ctx.fillStyle = baseColor;
      ctx.fillRect(0, 0, 512, 512);
      bctx.fillStyle = '#808080';
      bctx.fillRect(0, 0, 512, 512);

      const hash = (n: number) => {
        const s = Math.sin(n * 91.7 + 157.3) * 43758.5453;
        return s - Math.floor(s);
      };

      // Natural compacted soil moisture & warm sandy drift patches
      for (let i = 0; i < 110; i++) {
        const x = hash(i * 17 + 1) * 512;
        const y = hash(i * 29 + 7) * 512;
        const rx = 18 + hash(i * 43) * 52;
        const ry = 14 + hash(i * 61) * 40;
        const ang = hash(i * 11) * Math.PI;
        ctx.fillStyle =
          i % 3 === 0
            ? 'rgba(128,88,46,0.10)'
            : i % 3 === 1
              ? 'rgba(248,232,196,0.10)'
              : 'rgba(162,126,78,0.08)';
        ctx.beginPath();
        ctx.ellipse(x, y, rx, ry, ang, 0, Math.PI * 2);
        ctx.fill();
        bctx.fillStyle = i % 2 === 0 ? 'rgba(160,160,160,0.16)' : 'rgba(98,98,98,0.16)';
        bctx.beginPath();
        bctx.ellipse(x, y, rx * 0.7, ry * 0.7, ang, 0, Math.PI * 2);
        bctx.fill();
      }

      // Fine sandy earth grains & grit
      for (let i = 0; i < 11000; i++) {
        const x = hash(i * 13.7 + 3) * 512;
        const y = hash(i * 27.1 + 11) * 512;
        const r = i % 11 === 0 ? 2.6 : i % 3 === 0 ? 1.8 : 1.2;
        const pick = i % 5;
        ctx.fillStyle =
          pick === 0
            ? 'rgba(96,64,28,0.18)'
            : pick === 1
              ? 'rgba(255,244,214,0.18)'
              : pick === 2
                ? 'rgba(154,116,66,0.14)'
                : 'rgba(118,86,48,0.14)';
        ctx.fillRect(x, y, r, r);
        bctx.fillStyle = pick < 2 ? 'rgba(225,225,225,0.32)' : 'rgba(55,55,55,0.32)';
        bctx.fillRect(x, y, r, r);
      }

      // Scattered tiny natural sandy pebbles (3D shaded dots + bright bump peaks)
      for (let i = 0; i < 420; i++) {
        const x = hash(i * 47 + 2) * 512;
        const y = hash(i * 67 + 9) * 512;
        const rx = 1.6 + hash(i * 19) * 3.0;
        const ry = 1.2 + hash(i * 31) * 2.2;
        ctx.fillStyle = 'rgba(72,48,22,0.22)';
        ctx.beginPath();
        ctx.ellipse(x + 1, y + 1.2, rx, ry, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = i % 3 === 0 ? 'rgba(186,174,154,0.52)' : i % 3 === 1 ? 'rgba(136,118,92,0.48)' : 'rgba(226,214,188,0.46)';
        ctx.beginPath();
        ctx.ellipse(x, y, rx, ry, hash(i * 7) * Math.PI, 0, Math.PI * 2);
        ctx.fill();
        bctx.fillStyle = 'rgba(248,248,248,0.65)';
        bctx.beginPath();
        bctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
        bctx.fill();
      }

      // Optional organic sparse grass wisps along dirt patches (empty lot / yard dirt)
      if (sparseGrass) {
        for (let i = 0; i < 38; i++) {
          const cx = 24 + hash(i * 53 + 4) * 464;
          const cy = 24 + hash(i * 79 + 8) * 464;
          for (let bl = 0; bl < 9; bl++) {
            const ang = (bl / 9) * Math.PI * 2 + hash(i * 13 + bl) * 0.5;
            const len = 5 + hash(i * 23 + bl * 7) * 9;
            ctx.strokeStyle = bl % 2 === 0 ? 'rgba(92,142,60,0.44)' : 'rgba(132,172,78,0.36)';
            ctx.lineWidth = 1.3;
            ctx.beginPath();
            ctx.moveTo(cx, cy);
            ctx.lineTo(cx + Math.cos(ang) * len, cy + Math.sin(ang) * len);
            ctx.stroke();
          }
        }
      }

      const tex = this.registerTex(c, 3.5, 3.5);
      const bumpTex = this.registerDataTex(b, 3.5, 3.5);
      return this.applyWorldSpaceVariation(
        makeAnimeToonMaterial({
          map: tex,
          bumpMap: bumpTex,
          bumpScale: 0.052,
          roughness: 0.97,
          metalness: 0.0,
        }) as THREE.MeshStandardMaterial,
        `dirt_${baseColor}_${sparseGrass}`,
        0.115,
        0.028,
        0.15,
        0.045
      );
    }) as THREE.MeshStandardMaterial;
  }

  /**
   * Realistic detailed meadow & yard grass ground:
   * - 1024x1024 seamlessly wrapped procedural turf with dark soil-thatch underlayer, 22,000+ crisp multi-length blades,
   *   clover clusters, sunlit golden straw wisps, and paired high-relief bump map.
   * - World-space dual-scale rotated stochastic anti-tiling shader (samples in world meters, NEVER mesh UVs!) so grass
   *   has identical crisp blade scale across both 720m town plains & small house yards, with ZERO repeating grid pattern.
   */
  public grassGround(color: string = PALETTE.grass): THREE.MeshStandardMaterial {
    const key = `grass:${color}`;
    return this.getOrCreate(key, () => {
      const size = 1024;
      const c = document.createElement('canvas');
      c.width = size;
      c.height = size;
      const ctx = c.getContext('2d')!;
      const b = document.createElement('canvas');
      b.width = size;
      b.height = size;
      const bctx = b.getContext('2d')!;

      const baseCol = new THREE.Color(color);
      const darkSoil = baseCol.clone().multiplyScalar(0.54).lerp(new THREE.Color('#3b3220'), 0.36);
      const shadeGreen = baseCol.clone().multiplyScalar(0.68);
      const midGreen = baseCol.clone().multiplyScalar(0.96);
      const brightGreen = baseCol.clone().lerp(new THREE.Color('#b6db62'), 0.42);
      const cloverGreen = baseCol.clone().lerp(new THREE.Color('#3e8a42'), 0.48);
      const dryStraw = new THREE.Color('#ccb86e');

      // Rich deep shaded soil & thatch foundation (gives micro-depth between blades)
      ctx.fillStyle = `#${darkSoil.getHexString()}`;
      ctx.fillRect(0, 0, size, size);
      bctx.fillStyle = '#383838';
      bctx.fillRect(0, 0, size, size);

      const hash = (n: number) => {
        const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
        return s - Math.floor(s);
      };

      const drawWrapped = (fn: (ox: number, oy: number) => void) => {
        for (let ox = -size; ox <= size; ox += size) {
          for (let oy = -size; oy <= size; oy += size) {
            fn(ox, oy);
          }
        }
      };

      // 1. Seamless organic turf & soil-mottling sub-layers
      for (let i = 0; i < 240; i++) {
        const x = hash(i * 19.3 + 5) * size;
        const y = hash(i * 37.7 + 13) * size;
        const rx = 24 + hash(i * 53.1) * 68;
        const ry = 20 + hash(i * 71.9) * 58;
        const ang = hash(i * 11.7) * Math.PI;
        const pick = i % 5;
        const fill =
          pick === 0
            ? 'rgba(72,58,34,0.22)' // peeking dark soil pocket
            : pick === 1
              ? `rgba(${Math.round(shadeGreen.r * 255)},${Math.round(shadeGreen.g * 255)},${Math.round(shadeGreen.b * 255)},0.30)`
              : pick === 2
                ? `rgba(${Math.round(midGreen.r * 255)},${Math.round(midGreen.g * 255)},${Math.round(midGreen.b * 255)},0.34)`
                : pick === 3
                  ? `rgba(${Math.round(brightGreen.r * 255)},${Math.round(brightGreen.g * 255)},${Math.round(brightGreen.b * 255)},0.22)`
                  : `rgba(${Math.round(cloverGreen.r * 255)},${Math.round(cloverGreen.g * 255)},${Math.round(cloverGreen.b * 255)},0.24)`;
        drawWrapped((ox, oy) => {
          ctx.fillStyle = fill;
          ctx.beginPath();
          ctx.ellipse(x + ox, y + oy, rx, ry, ang, 0, Math.PI * 2);
          ctx.fill();
        });
      }

      // 2. Dense under-thatch fine horizontal/angled grass bed (eliminates flat base fill)
      for (let i = 0; i < 9000; i++) {
        const x = hash(i * 11.3 + 1) * size;
        const y = hash(i * 23.7 + 9) * size;
        const ang = hash(i * 47.1) * Math.PI * 2;
        const len = 6 + hash(i * 19.9) * 11;
        const dx = Math.cos(ang) * len;
        const dy = Math.sin(ang) * len;
        const col = i % 3 === 0 ? shadeGreen : i % 3 === 1 ? midGreen : cloverGreen;
        ctx.strokeStyle = `rgba(${Math.round(col.r * 255)},${Math.round(col.g * 255)},${Math.round(col.b * 255)},0.58)`;
        ctx.lineWidth = 1.6 + hash(i * 59.3) * 1.1;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + dx, y + dy);
        ctx.stroke();

        bctx.strokeStyle = i % 2 === 0 ? 'rgba(110,110,110,0.48)' : 'rgba(148,148,148,0.42)';
        bctx.lineWidth = 1.5;
        bctx.beginPath();
        bctx.moveTo(x, y);
        bctx.lineTo(x + dx, y + dy);
        bctx.stroke();
      }

      // 3. 16,500+ crisp fine individual grass tufts & curving blades (authentic realistic scale!)
      const bladePalette = [
        `rgba(${Math.round(shadeGreen.r * 255)},${Math.round(shadeGreen.g * 255)},${Math.round(shadeGreen.b * 255)},0.72)`,
        `rgba(${Math.round(midGreen.r * 255)},${Math.round(midGreen.g * 255)},${Math.round(midGreen.b * 255)},0.70)`,
        `rgba(${Math.round(brightGreen.r * 255)},${Math.round(brightGreen.g * 255)},${Math.round(brightGreen.b * 255)},0.64)`,
        `rgba(${Math.round(cloverGreen.r * 255)},${Math.round(cloverGreen.g * 255)},${Math.round(cloverGreen.b * 255)},0.66)`,
        `rgba(${Math.round(dryStraw.r * 255)},${Math.round(dryStraw.g * 255)},${Math.round(dryStraw.b * 255)},0.42)`,
        'rgba(44,82,32,0.68)',
      ];
      for (let i = 0; i < 16500; i++) {
        const x = hash(i * 13.7 + 3) * size;
        const y = hash(i * 29.1 + 7) * size;
        const ang = hash(i * 41.3) * Math.PI * 2;
        const len = 5.5 + hash(i * 17.9) * 12.5;
        const curve = (hash(i * 67.3) - 0.5) * 4.5;
        const dx = Math.cos(ang) * len;
        const dy = Math.sin(ang) * len;
        const cx = x + dx * 0.5 - Math.sin(ang) * curve;
        const cy = y + dy * 0.5 + Math.cos(ang) * curve;
        const pick = i % bladePalette.length;

        // Subtle dark root shadow at blade base
        ctx.fillStyle = 'rgba(24,38,16,0.22)';
        ctx.fillRect(x - 0.8, y - 0.8, 1.8, 1.8);

        ctx.strokeStyle = bladePalette[pick];
        ctx.lineWidth = i % 4 === 0 ? 1.55 : 1.05;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.quadraticCurveTo(cx, cy, x + dx, y + dy);
        ctx.stroke();

        // Crisp high-relief bump height on upper grass tips
        bctx.strokeStyle = pick === 2 || pick === 4 ? 'rgba(242,242,242,0.62)' : 'rgba(182,182,182,0.52)';
        bctx.lineWidth = 1.25;
        bctx.beginPath();
        bctx.moveTo(x, y);
        bctx.quadraticCurveTo(cx, cy, x + dx, y + dy);
        bctx.stroke();
      }

      // 4. Subtle wild clover rosettes & tiny natural soil/seed flecks (seamless wrapped)
      for (let cl = 0; cl < 180; cl++) {
        const cx = hash(cl * 83.1 + 2) * size;
        const cy = hash(cl * 97.7 + 15) * size;
        const leafR = 2.0 + hash(cl * 31.3) * 2.4;
        const isDandelion = cl % 23 === 0;
        drawWrapped((ox, oy) => {
          const px = cx + ox;
          const py = cy + oy;
          if (px < -12 || px > size + 12 || py < -12 || py > size + 12) return;
          for (let lf = 0; lf < 3; lf++) {
            const a = (lf / 3) * Math.PI * 2 + cl * 0.7;
            ctx.fillStyle = cl % 2 === 0 ? 'rgba(56,118,48,0.64)' : 'rgba(92,152,62,0.58)';
            ctx.beginPath();
            ctx.arc(px + Math.cos(a) * leafR, py + Math.sin(a) * leafR, leafR * 0.85, 0, Math.PI * 2);
            ctx.fill();
          }
          if (isDandelion) {
            ctx.fillStyle = cl % 46 === 0 ? 'rgba(248,244,224,0.72)' : 'rgba(245,214,88,0.65)';
            ctx.beginPath();
            ctx.arc(px, py, 1.8, 0, Math.PI * 2);
            ctx.fill();
          }
        });
      }

      const tex = this.registerTex(c, 1, 1);
      const bumpTex = this.registerDataTex(b, 1, 1);
      const mat = makeAnimeToonMaterial({
        map: tex,
        bumpMap: bumpTex,
        bumpScale: 0.085,
        roughness: 0.98,
        metalness: 0.0,
      }) as THREE.MeshStandardMaterial;
      mat.envMapIntensity = 0.05;

      // World-space dual-scale rotated stochastic anti-tiling shader (ZERO visible grid anywhere in the city!)
      const prevCompile = mat.onBeforeCompile;
      mat.customProgramCacheKey = () => `grass_world_unique_v2_${color}`;
      mat.onBeforeCompile = (shader, renderer) => {
        if (prevCompile) prevCompile(shader, renderer);
        shader.vertexShader =
          'varying vec3 vGrassWorldPos;\n' +
          shader.vertexShader.replace(
            '#include <worldpos_vertex>',
            `#include <worldpos_vertex>
            vGrassWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
            #ifdef USE_BUMPMAP
              vBumpMapUv = vGrassWorldPos.xz * 0.285;
            #endif`
          );

        const helperFns = `
          varying vec3 vGrassWorldPos;
          float _gHash(vec2 p) {
            return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
          }
          float _gNoise(vec2 p) {
            vec2 i = floor(p);
            vec2 f = fract(p);
            f = f * f * (3.0 - 2.0 * f);
            float a = _gHash(i);
            float b = _gHash(i + vec2(1.0, 0.0));
            float c = _gHash(i + vec2(0.0, 1.0));
            float d = _gHash(i + vec2(1.0, 1.0));
            return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
          }
          float _gFbm(vec2 p) {
            float v = 0.0;
            v += 0.54 * _gNoise(p);
            v += 0.30 * _gNoise(p * 2.13 + vec2(17.4, 9.2));
            v += 0.16 * _gNoise(p * 4.41 - vec2(8.7, 23.1));
            return v;
          }
        `;

        shader.fragmentShader =
          helperFns +
          shader.fragmentShader.replace(
            '#include <map_fragment>',
            `#ifdef USE_MAP
            {
              vec2 _wp = vGrassWorldPos.xz;
              // Organic domain warp breaks up any straight axes across huge open fields
              vec2 _warp = vec2(
                _gFbm(_wp * 0.055 + vec2(3.1, 7.4)),
                _gFbm(_wp * 0.055 + vec2(19.7, 2.8))
              ) - 0.5;
              vec2 _wpW = _wp + _warp * 2.2;

              // Two incommensurate world-space scales + golden-angle rotation -> infinite non-repeating pattern!
              vec2 _uvA = _wpW * 0.285;
              mat2 _rotB = mat2(0.794, -0.608, 0.608, 0.794);
              vec2 _uvB = (_rotB * _wpW) * 0.173 + vec2(0.37, 0.61);
              mat2 _rotC = mat2(-0.485, 0.874, -0.874, -0.485);
              vec2 _uvC = (_rotC * _wp) * 0.089 + vec2(0.19, 0.83);

              vec4 _tA = texture2D(map, _uvA);
              vec4 _tB = texture2D(map, _uvB);
              vec4 _tC = texture2D(map, _uvC);

              float _blendAB = smoothstep(0.24, 0.76, _gFbm(_wp * 0.13 + vec2(5.2, 11.8)));
              float _blendC = smoothstep(0.35, 0.78, _gFbm(_wp * 0.042 + vec2(27.1, 14.3))) * 0.34;
              vec3 _grassCol = mix(mix(_tA.rgb, _tB.rgb, _blendAB), _tC.rgb, _blendC);

              // Unique organic world-space macro patches (sunlit meadow, cool lush clover, subtle dry summer grass & soil)
              float _meadowWarm = _gFbm(_wp * 0.036 + vec2(12.4, 4.9));
              float _lushShade = _gFbm(_wp * 0.082 - vec2(6.8, 18.2));
              float _dryWisp = smoothstep(0.64, 0.88, _gFbm(_wp * 0.095 + vec2(31.2, 8.6)));
              float _microSoil = smoothstep(0.74, 0.94, _gNoise(_wp * 0.72 + _warp * 1.4));

              // Rich natural shade modulation (zero flat uniform green!)
              _grassCol *= mix(0.84, 1.15, _lushShade);
              _grassCol = mix(_grassCol, _grassCol * vec3(1.09, 1.04, 0.84), smoothstep(0.45, 0.82, _meadowWarm) * 0.48);
              _grassCol = mix(_grassCol, _grassCol * vec3(0.84, 0.98, 0.86), smoothstep(0.55, 0.85, 1.0 - _meadowWarm) * 0.35);
              // Faint golden summer straw & tiny earthy ground flecks
              _grassCol = mix(_grassCol, vec3(0.56, 0.54, 0.31), _dryWisp * 0.22);
              _grassCol = mix(_grassCol, vec3(0.32, 0.27, 0.18), _microSoil * 0.18);

              diffuseColor.rgb *= clamp(_grassCol, 0.0, 1.0);
            }
            #endif`
          );
      };

      return mat;
    }) as THREE.MeshStandardMaterial;
  }

  /**
   * Realistic matte fissured tree bark (albedo + paired linear bump map, roughness 0.96, metalness 0.0).
   * Eliminates smooth rubber/plastic-looking tree trunks and branches across the city & mountain.
   */
  public treeBark(variant: 'broadleaf' | 'dark_pine' | 'cedar' | 'cherry' = 'broadleaf'): THREE.MeshStandardMaterial {
    const key = `treeBark:${variant}`;
    return this.getOrCreate(key, () => {
      const size = 512;
      const c = document.createElement('canvas');
      c.width = size;
      c.height = size;
      const ctx = c.getContext('2d')!;
      const b = document.createElement('canvas');
      b.width = size;
      b.height = size;
      const bctx = b.getContext('2d')!;

      const palettes = {
        broadleaf: { base: '#5a4636', ridge: '#786250', highlight: '#927d68', deep: '#241911', inner: '#483324', moss: '#526b3e' },
        dark_pine: { base: '#49372a', ridge: '#69503d', highlight: '#826651', deep: '#1e140d', inner: '#5a3a26', moss: '#475c38' },
        cedar: { base: '#5c3d2a', ridge: '#7d553b', highlight: '#966d50', deep: '#24150c', inner: '#6c4228', moss: '#4c653a' },
        cherry: { base: '#4a3730', ridge: '#654e46', highlight: '#887065', deep: '#211512', inner: '#593e34', moss: '#546b42' },
      } as const;
      const pal = palettes[variant];

      ctx.fillStyle = pal.base;
      ctx.fillRect(0, 0, size, size);
      bctx.fillStyle = '#707070';
      bctx.fillRect(0, 0, size, size);

      const hash = (n: number) => {
        const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
        return s - Math.floor(s);
      };

      // Seamless helper: wraps strokes horizontally & vertically across 512x512 tile boundaries
      const drawTileWrapped = (drawFn: (ox: number, oy: number) => void) => {
        for (let ox = -size; ox <= size; ox += size) {
          for (let oy = -size; oy <= size; oy += size) {
            drawFn(ox, oy);
          }
        }
      };

      // Subtle low-frequency organic vertical bark color mottling (prevents flat/plastic base)
      for (let i = 0; i < 42; i++) {
        const sx = hash(i * 19.7 + 3) * size;
        const sy = hash(i * 37.3 + 11) * size;
        const rx = 18 + hash(i * 53.1) * 44;
        const ry = 70 + hash(i * 71.9) * 140;
        const tone = i % 3 === 0 ? pal.inner : i % 3 === 1 ? pal.ridge : pal.deep;
        drawTileWrapped((ox, oy) => {
          ctx.save();
          ctx.globalAlpha = 0.22;
          ctx.fillStyle = tone;
          ctx.beginPath();
          ctx.ellipse(sx + ox, sy + oy, rx, ry, (hash(i * 13) - 0.5) * 0.16, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        });
      }

      if (variant === 'cherry') {
        // Sakura bark: fine longitudinal matte satin grain + organic curved/tapered horizontal lenticels (no blocky rectangles!)
        for (let i = 0; i < 96; i++) {
          const baseX = (i / 96) * size + (hash(i * 17) - 0.5) * 6;
          const phase = hash(i * 29) * Math.PI * 2;
          const w = 1.6 + hash(i * 41) * 3.8;
          ctx.strokeStyle = i % 3 === 0 ? 'rgba(26,16,12,0.28)' : 'rgba(134,108,96,0.18)';
          ctx.lineWidth = w;
          bctx.strokeStyle = i % 3 === 0 ? 'rgba(48,48,48,0.34)' : 'rgba(176,176,176,0.28)';
          bctx.lineWidth = w;
          for (let ox = -size; ox <= size; ox += size) {
            ctx.beginPath();
            bctx.beginPath();
            for (let y = 0; y <= size; y += 16) {
              const x = baseX + ox + Math.sin((y / size) * Math.PI * 2 + phase) * 3.5;
              if (y === 0) {
                ctx.moveTo(x, y);
                bctx.moveTo(x, y);
              } else {
                ctx.lineTo(x, y);
                bctx.lineTo(x, y);
              }
            }
            ctx.stroke();
            bctx.stroke();
          }
        }

        // Authentic tapered, slightly arched horizontal sakura lenticel bands & peeling bark slits
        for (let i = 0; i < 190; i++) {
          const lx = hash(i * 23 + 3) * size;
          const ly = hash(i * 47 + 9) * size;
          const lw = 14 + hash(i * 13) * 44;
          const lh = 1.4 + hash(i * 31) * 2.8;
          const arch = (hash(i * 61) - 0.5) * 3.2;
          const isLight = hash(i * 83) > 0.36;
          drawTileWrapped((ox, oy) => {
            const x0 = lx + ox - lw * 0.5;
            const y0 = ly + oy;
            // Shadow edge under lenticel
            ctx.strokeStyle = 'rgba(22,12,10,0.48)';
            ctx.lineWidth = lh + 1.2;
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.moveTo(x0, y0 + 1.0);
            ctx.quadraticCurveTo(lx + ox, y0 + arch + 1.0, x0 + lw, y0 + 1.0);
            ctx.stroke();

            // Main lenticel ridge
            ctx.strokeStyle = isLight ? 'rgba(182,150,132,0.52)' : 'rgba(54,34,28,0.54)';
            ctx.lineWidth = lh;
            ctx.beginPath();
            ctx.moveTo(x0, y0);
            ctx.quadraticCurveTo(lx + ox, y0 + arch, x0 + lw, y0);
            ctx.stroke();

            bctx.strokeStyle = isLight ? '#d8d8d8' : '#2c2c2c';
            bctx.lineWidth = lh + 0.6;
            bctx.lineCap = 'round';
            bctx.beginPath();
            bctx.moveTo(x0, y0);
            bctx.quadraticCurveTo(lx + ox, y0 + arch, x0 + lw, y0);
            bctx.stroke();
          });
        }
      } else if (variant === 'dark_pine') {
        // Authentic Kuromatsu (Japanese Black Pine) bark: deep vertical anastomosing fissures
        // splitting into irregular, elongated, tapered organic bark flakes (ZERO rectangular brick grid!)
        const furrowCount = 34;
        for (let r = 0; r < furrowCount; r++) {
          const baseX = (r / furrowCount) * size;
          const phaseA = hash(r * 19 + 5) * Math.PI * 2;
          const phaseB = hash(r * 43 + 13) * Math.PI * 2;
          const ampA = 6.5 + hash(r * 29) * 6.5;
          const ampB = 2.8 + hash(r * 67) * 3.6;
          const ridgeW = (size / furrowCount) * (0.68 + hash(r * 37) * 0.52);

          for (let ox = -size; ox <= size; ox += size) {
            // Wide irregular bark ridge plate
            ctx.strokeStyle = r % 3 === 0 ? pal.highlight : pal.ridge;
            ctx.lineWidth = ridgeW;
            ctx.lineCap = 'round';
            bctx.strokeStyle = r % 2 === 0 ? '#d2d2d2' : '#b8b8b8';
            bctx.lineWidth = ridgeW * 0.9;
            ctx.beginPath();
            bctx.beginPath();
            for (let y = 0; y <= size; y += 12) {
              const t = (y / size) * Math.PI * 2;
              const wx = baseX + ox + Math.sin(t + phaseA) * ampA + Math.sin(t * 2 + phaseB) * ampB;
              if (y === 0) {
                ctx.moveTo(wx, y);
                bctx.moveTo(wx, y);
              } else {
                ctx.lineTo(wx, y);
                bctx.lineTo(wx, y);
              }
            }
            ctx.stroke();
            bctx.stroke();

            // Deep craggy dark pine bark fissure with warm inner-bark rim
            ctx.strokeStyle = pal.inner;
            ctx.lineWidth = 4.5 + hash(r * 59) * 3.5;
            ctx.beginPath();
            for (let y = 0; y <= size; y += 12) {
              const t = (y / size) * Math.PI * 2;
              const wx = baseX + ox + ridgeW * 0.52 + Math.sin(t + phaseA + 0.55) * ampA + Math.sin(t * 2 + phaseB) * ampB;
              if (y === 0) ctx.moveTo(wx, y);
              else ctx.lineTo(wx, y);
            }
            ctx.stroke();

            ctx.strokeStyle = pal.deep;
            ctx.lineWidth = 2.2 + hash(r * 53) * 2.8;
            bctx.strokeStyle = '#121212';
            bctx.lineWidth = 3.2 + hash(r * 53) * 3.4;
            ctx.beginPath();
            bctx.beginPath();
            for (let y = 0; y <= size; y += 12) {
              const t = (y / size) * Math.PI * 2;
              const wx = baseX + ox + ridgeW * 0.52 + Math.sin(t + phaseA + 0.55) * ampA + Math.sin(t * 2 + phaseB) * ampB;
              if (y === 0) {
                ctx.moveTo(wx, y);
                bctx.moveTo(wx, y);
              } else {
                ctx.lineTo(wx, y);
                bctx.lineTo(wx, y);
              }
            }
            ctx.stroke();
            bctx.stroke();
          }
        }

        // Irregular diagonal cross-cracks & tapered organic bark flakes (diamond/almond plates, NOT bricks)
        for (let p = 0; p < 115; p++) {
          const px = hash(p * 31.7 + 7) * size;
          const py = hash(p * 67.3 + 19) * size;
          const pw = 6 + hash(p * 17.1) * 14;
          const ph = 24 + hash(p * 41.9) * 48;
          const tilt = (hash(p * 89.3) - 0.5) * 0.28;
          const shade = hash(p * 97.1);
          const plateCol = shade > 0.62 ? pal.highlight : shade > 0.28 ? pal.ridge : pal.base;
          const bumpVal = Math.round(165 + shade * 68);
          drawTileWrapped((ox, oy) => {
            const cx = px + ox;
            const cy = py + oy;
            // Irregular tapered diamond/hexagonal bark flake path
            const buildFlakePath = (target: CanvasRenderingContext2D, scale: number) => {
              const w = pw * scale;
              const h = ph * scale;
              target.save();
              target.translate(cx, cy);
              target.rotate(tilt);
              target.beginPath();
              target.moveTo(0, -h * 0.55);
              target.quadraticCurveTo(w * 0.68, -h * 0.2, w * 0.52, h * 0.12);
              target.quadraticCurveTo(w * 0.36, h * 0.44, 0, h * 0.55);
              target.quadraticCurveTo(-w * 0.45, h * 0.34, -w * 0.56, -h * 0.04);
              target.quadraticCurveTo(-w * 0.62, -h * 0.36, 0, -h * 0.55);
              target.closePath();
              target.restore();
            };

            // Deep dark crack halo around flake
            buildFlakePath(ctx, 1.12);
            ctx.fillStyle = 'rgba(24,15,9,0.72)';
            ctx.fill();
            buildFlakePath(bctx, 1.12);
            bctx.fillStyle = '#181818';
            bctx.fill();

            // Raised weathered bark flake
            buildFlakePath(ctx, 0.96);
            ctx.fillStyle = plateCol;
            ctx.fill();
            buildFlakePath(bctx, 0.96);
            bctx.fillStyle = `rgb(${bumpVal},${bumpVal},${bumpVal})`;
            bctx.fill();
          });
        }
      } else {
        // Broadleaf (Zelkova/Oak/Maple) & Cedar (Sugi/Hinoki):
        // Interlocking wavy vertical bark ridges, peeling fibrous strips & branching dark fissures
        const isCedar = variant === 'cedar';
        const ridgeCount = isCedar ? 68 : 42;
        for (let r = 0; r < ridgeCount; r++) {
          const baseX = (r / ridgeCount) * size;
          const phaseA = hash(r * 19 + 5) * Math.PI * 2;
          const phaseB = hash(r * 47 + 9) * Math.PI * 2;
          const ampA = isCedar ? 3.2 : 9.5;
          const ampB = isCedar ? 1.5 : 4.2;
          const rw = (size / ridgeCount) * (isCedar ? 0.52 + hash(r * 37) * 0.42 : 0.60 + hash(r * 37) * 0.56);

          for (let ox = -size; ox <= size; ox += size) {
            // Main bark ridge
            ctx.strokeStyle = r % 3 === 0 ? pal.highlight : pal.ridge;
            ctx.lineWidth = rw;
            ctx.lineCap = 'round';
            bctx.strokeStyle = r % 2 === 0 ? '#dcdcdc' : '#bcbcbc';
            bctx.lineWidth = rw * 0.9;
            ctx.beginPath();
            bctx.beginPath();
            for (let y = 0; y <= size; y += 12) {
              const t = (y / size) * Math.PI * 2;
              const wx = baseX + ox + Math.sin(t + phaseA) * ampA + Math.sin(t * 3 + phaseB) * ampB;
              if (y === 0) {
                ctx.moveTo(wx, y);
                bctx.moveTo(wx, y);
              } else {
                ctx.lineTo(wx, y);
                bctx.lineTo(wx, y);
              }
            }
            ctx.stroke();
            bctx.stroke();

            // Subtle dry fibrous highlight along one ridge crest
            ctx.strokeStyle = 'rgba(210,192,168,0.16)';
            ctx.lineWidth = Math.max(1.2, rw * 0.24);
            ctx.beginPath();
            for (let y = 0; y <= size; y += 16) {
              const t = (y / size) * Math.PI * 2;
              const wx = baseX + ox - rw * 0.22 + Math.sin(t + phaseA) * ampA + Math.sin(t * 3 + phaseB) * ampB;
              if (y === 0) ctx.moveTo(wx, y);
              else ctx.lineTo(wx, y);
            }
            ctx.stroke();

            // Deep organic dark fissure between ridges
            ctx.strokeStyle = pal.deep;
            ctx.lineWidth = isCedar ? 1.8 + hash(r * 53) * 2.0 : 2.6 + hash(r * 53) * 3.4;
            bctx.strokeStyle = '#121212';
            bctx.lineWidth = isCedar ? 2.4 + hash(r * 53) * 2.4 : 3.4 + hash(r * 53) * 3.8;
            ctx.beginPath();
            bctx.beginPath();
            for (let y = 0; y <= size; y += 12) {
              const t = (y / size) * Math.PI * 2;
              const wx = baseX + ox + rw * 0.5 + Math.sin(t + phaseA + 0.45) * ampA + Math.sin(t * 3 + phaseB) * ampB;
              if (y === 0) {
                ctx.moveTo(wx, y);
                bctx.moveTo(wx, y);
              } else {
                ctx.lineTo(wx, y);
                bctx.lineTo(wx, y);
              }
            }
            ctx.stroke();
            bctx.stroke();
          }
        }

        // Branching diagonal micro-fissures connecting vertical grooves (natural weathered bark)
        for (let f = 0; f < (isCedar ? 75 : 55); f++) {
          const fx = hash(f * 31 + 11) * size;
          const fy = hash(f * 73 + 5) * size;
          const flen = 18 + hash(f * 19) * 38;
          const dx = (hash(f * 41) - 0.5) * (isCedar ? 10 : 22);
          drawTileWrapped((ox, oy) => {
            ctx.strokeStyle = 'rgba(26,16,10,0.62)';
            ctx.lineWidth = 1.4 + hash(f * 61) * 1.8;
            ctx.beginPath();
            ctx.moveTo(fx + ox, fy + oy);
            ctx.quadraticCurveTo(fx + ox + dx * 0.5, fy + oy + flen * 0.5, fx + ox + dx, fy + oy + flen);
            ctx.stroke();

            bctx.strokeStyle = '#1a1a1a';
            bctx.lineWidth = 2.0 + hash(f * 61) * 1.8;
            bctx.beginPath();
            bctx.moveTo(fx + ox, fy + oy);
            bctx.quadraticCurveTo(fx + ox + dx * 0.5, fy + oy + flen * 0.5, fx + ox + dx, fy + oy + flen);
            bctx.stroke();
          });
        }
      }

      // Natural gnarled bark knots/burls with concentric wood rings
      for (let k = 0; k < 12; k++) {
        const kx = hash(k * 71 + 11) * size;
        const ky = hash(k * 97 + 19) * size;
        const krx = 5 + hash(k * 23) * 6;
        const kry = 11 + hash(k * 43) * 10;
        drawTileWrapped((ox, oy) => {
          ctx.strokeStyle = pal.highlight;
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.ellipse(kx + ox, ky + oy, krx + 3.5, kry + 4.5, 0.08, 0, Math.PI * 2);
          ctx.stroke();

          ctx.fillStyle = pal.deep;
          ctx.beginPath();
          ctx.ellipse(kx + ox, ky + oy, krx, kry, 0.08, 0, Math.PI * 2);
          ctx.fill();

          bctx.strokeStyle = '#d4d4d4';
          bctx.lineWidth = 3.0;
          bctx.beginPath();
          bctx.ellipse(kx + ox, ky + oy, krx + 3.5, kry + 4.5, 0.08, 0, Math.PI * 2);
          bctx.stroke();

          bctx.fillStyle = '#141414';
          bctx.beginPath();
          bctx.ellipse(kx + ox, ky + oy, krx, kry, 0.08, 0, Math.PI * 2);
          bctx.fill();
        });
      }

      // Organic weathered moss & pale grey-green lichen patches
      for (let m = 0; m < 34; m++) {
        const mx = hash(m * 43 + 7) * size;
        const my = hash(m * 89 + 3) * size;
        const mrx = 6 + hash(m * 17) * 14;
        const mry = 12 + hash(m * 53) * 20;
        drawTileWrapped((ox, oy) => {
          ctx.fillStyle = m % 2 === 0 ? 'rgba(84,110,60,0.20)' : 'rgba(166,164,146,0.16)';
          ctx.beginPath();
          ctx.ellipse(mx + ox, my + oy, mrx, mry, (hash(m * 29) - 0.5) * 0.4, 0, Math.PI * 2);
          ctx.fill();
        });
      }

      // Dense fine dry wood-fiber grain & micro-roughness (kills any smooth plastic/rubber sheen)
      for (let i = 0; i < 9000; i++) {
        const x = hash(i * 17.3 + 1) * size;
        const y = hash(i * 31.9 + 5) * size;
        const len = 3.5 + hash(i * 47.1) * 9.5;
        ctx.fillStyle = i % 2 === 0 ? 'rgba(18,10,5,0.19)' : 'rgba(228,210,186,0.11)';
        ctx.fillRect(x, y, 1.3, len);
        bctx.fillStyle = i % 2 === 0 ? 'rgba(34,34,34,0.32)' : 'rgba(236,236,236,0.28)';
        bctx.fillRect(x, y, 1.4, len);
      }

      const mapTex = this.registerTex(c, 2, 2.6);
      const bumpTex = this.registerDataTex(b, 2, 2.6);
      return new THREE.MeshStandardMaterial({
        map: mapTex,
        bumpMap: bumpTex,
        bumpScale: 0.18,
        roughness: 0.98,
        metalness: 0.0,
        envMapIntensity: 0.04,
      });
    }) as THREE.MeshStandardMaterial;
  }

  private waterDiffuseTex: THREE.Texture | null = null;
  private waterBumpTex: THREE.Texture | null = null;
  private poolWaterTex: THREE.Texture | null = null;
  private readonly waterTimeUniform = { value: 0 };

  /** Realistic shimmering animated PBR river & moat water with real-time 3D wave physics, Fresnel sky reflection & sparkling glints */
  public water(): THREE.Material {
    return this.getOrCreate('water', () => {
      if (typeof document === 'undefined') {
        return new THREE.MeshStandardMaterial({
          color: '#3f9bc9',
          roughness: 0.14,
          metalness: 0.15,
          transparent: true,
          opacity: 0.86,
        });
      }

      // 1. Rich 512x512 procedural river diffuse texture with depth currents, turquoise shimmer & sunlit caustic lace
      const c = document.createElement('canvas');
      c.width = 512;
      c.height = 512;
      const ctx = c.getContext('2d')!;
      const bg = ctx.createLinearGradient(0, 0, 0, 512);
      bg.addColorStop(0.0, '#2e84b6');
      bg.addColorStop(0.25, '#3e99c9');
      bg.addColorStop(0.5, '#277aa8');
      bg.addColorStop(0.75, '#429dce');
      bg.addColorStop(1.0, '#2e84b6');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, 512, 512);

      // Soft translucent current bands
      for (let i = 0; i < 42; i++) {
        const y = (i / 42) * 512;
        ctx.fillStyle = i % 2 === 0 ? 'rgba(135, 224, 250, 0.15)' : 'rgba(18, 72, 110, 0.16)';
        ctx.beginPath();
        ctx.moveTo(0, y);
        for (let x = 0; x <= 512; x += 32) {
          ctx.lineTo(x, y + Math.sin((x / 512) * Math.PI * 4 + i * 0.9) * 8);
        }
        ctx.lineTo(512, y + 12);
        ctx.lineTo(0, y + 12);
        ctx.closePath();
        ctx.fill();
      }

      // Shimmering Voronoi-like caustic web & sunlit wave glints
      ctx.strokeStyle = 'rgba(218, 248, 255, 0.22)';
      ctx.lineWidth = 2.0;
      for (let i = 0; i < 64; i++) {
        const cx = (i * 89) % 512;
        const cy = (i * 53) % 512;
        const rx = 24 + (i % 5) * 9;
        const ry = 10 + (i % 4) * 5;
        ctx.beginPath();
        ctx.ellipse(cx, cy, rx, ry, ((i % 3) - 1) * 0.22, 0, Math.PI * 2);
        ctx.stroke();
      }

      // 2. Seamless 512x512 ripple height/bump map for realistic moving specular reflection
      const b = document.createElement('canvas');
      b.width = 512;
      b.height = 512;
      const bctx = b.getContext('2d')!;
      bctx.fillStyle = '#808080';
      bctx.fillRect(0, 0, 512, 512);
      for (let y = 0; y < 512; y += 4) {
        for (let x = 0; x < 512; x += 4) {
          const u = (x / 512) * Math.PI * 2;
          const v = (y / 512) * Math.PI * 2;
          const w1 = Math.sin(u * 4 + Math.cos(v * 3) * 1.15);
          const w2 = Math.cos(v * 6 - Math.sin(u * 3) * 0.95);
          const w3 = Math.sin((u + v) * 8) * 0.45;
          const val = Math.max(0, Math.min(255, Math.round(128 + (w1 + w2 + w3) * 38)));
          bctx.fillStyle = `rgb(${val},${val},${val})`;
          bctx.fillRect(x, y, 4, 4);
        }
      }

      const diffTex = this.registerTex(c, 8, 4);
      diffTex.anisotropy = 8;
      const bumpTex = this.registerTex(b, 14, 7);
      bumpTex.colorSpace = THREE.NoColorSpace;
      this.waterDiffuseTex = diffTex;
      this.waterBumpTex = bumpTex;

      const mat = new THREE.MeshStandardMaterial({
        map: diffTex,
        bumpMap: bumpTex,
        bumpScale: 0.16,
        color: '#6ec4ea',
        emissive: new THREE.Color('#10425e'),
        emissiveIntensity: 0.18,
        roughness: 0.12,
        metalness: 0.16,
        transparent: true,
        opacity: 0.84,
      });

      const uTime = this.waterTimeUniform;
      mat.onBeforeCompile = (shader) => {
        shader.uniforms.uWaterTime = uTime;
        shader.vertexShader = shader.vertexShader
          .replace(
            '#include <common>',
            `#include <common>
            uniform float uWaterTime;
            varying vec3 vWaterWorldPos;
            varying float vWaveCrest;`
          )
          .replace(
            '#include <begin_vertex>',
            `#include <begin_vertex>
            vec4 wPosPre = modelMatrix * vec4(transformed, 1.0);
            float wA = sin(wPosPre.x * 0.72 + wPosPre.z * 0.48 + uWaterTime * 2.15) * 0.032;
            float wB = cos(wPosPre.x * 0.46 - wPosPre.z * 0.88 + uWaterTime * 1.68) * 0.024;
            float wC = sin((wPosPre.x + wPosPre.z) * 1.55 - uWaterTime * 2.85) * 0.014;
            float waveH = wA + wB + wC;
            transformed.z += waveH;
            vWaveCrest = clamp((waveH + 0.05) * 8.5, 0.0, 1.0);
            vWaterWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`
          );

        shader.fragmentShader = shader.fragmentShader
          .replace(
            '#include <common>',
            `#include <common>
            uniform float uWaterTime;
            varying vec3 vWaterWorldPos;
            varying float vWaveCrest;`
          )
          .replace(
            '#include <dithering_fragment>',
            `
            vec3 viewDirW = normalize(cameraPosition - vWaterWorldPos);
            float r1 = sin(vWaterWorldPos.x * 2.6 + uWaterTime * 2.3 + sin(vWaterWorldPos.z * 1.9 - uWaterTime * 1.6));
            float r2 = cos(vWaterWorldPos.z * 3.1 - uWaterTime * 2.1 + cos(vWaterWorldPos.x * 2.2 + uWaterTime * 1.4));
            float r3 = sin((vWaterWorldPos.x - vWaterWorldPos.z) * 4.4 + uWaterTime * 3.1);
            vec3 waveN = normalize(vec3((r1 + r3 * 0.5) * 0.14, 1.0, (r2 - r3 * 0.5) * 0.14));
            float fresnel = pow(1.0 - clamp(dot(waveN, viewDirW), 0.0, 1.0), 3.0);
            vec3 skyRefl = vec3(0.68, 0.89, 1.0);
            gl_FragColor.rgb = mix(gl_FragColor.rgb, skyRefl, fresnel * 0.48);
            // Moving sunlit specular sparkle glints & subtle caustic shimmer on crests
            vec3 sunDirW = normalize(vec3(0.68, 0.52, -0.45));
            vec3 halfVec = normalize(sunDirW + viewDirW);
            float specGlint = pow(max(dot(waveN, halfVec), 0.0), 46.0);
            float caustic = smoothstep(0.55, 0.96, (r1 * r2) * 0.5 + 0.5) * 0.14;
            gl_FragColor.rgb += vec3(1.0, 0.98, 0.90) * specGlint * 0.65 + vec3(0.55, 0.92, 1.0) * (caustic + vWaveCrest * 0.08);
            #include <dithering_fragment>
            `
          );
      };
      mat.customProgramCacheKey = () => 'tsukimidai_water_physics_v1';
      return mat;
    });
  }

  /** Crystal-clear animated swimming pool water with dancing turquoise caustics & gentle surface ripples */
  public poolWater(): THREE.Material {
    return this.getOrCreate('poolWater', () => {
      if (typeof document === 'undefined') {
        return new THREE.MeshStandardMaterial({
          color: '#46c6ef',
          roughness: 0.1,
          transparent: true,
          opacity: 0.62,
        });
      }

      const c = document.createElement('canvas');
      c.width = 256;
      c.height = 256;
      const ctx = c.getContext('2d')!;
      ctx.fillStyle = '#3dc2eb';
      ctx.fillRect(0, 0, 256, 256);
      ctx.strokeStyle = 'rgba(220, 252, 255, 0.42)';
      ctx.lineWidth = 2.0;
      for (let i = 0; i < 40; i++) {
        const cx = (i * 67) % 256;
        const cy = (i * 43) % 256;
        ctx.beginPath();
        ctx.ellipse(cx, cy, 18 + (i % 4) * 7, 12 + (i % 3) * 6, (i % 5) * 0.4, 0, Math.PI * 2);
        ctx.stroke();
      }
      const pTex = this.registerTex(c, 3, 6);
      this.poolWaterTex = pTex;

      const mat = new THREE.MeshStandardMaterial({
        map: pTex,
        color: '#62d6f8',
        roughness: 0.1,
        metalness: 0.1,
        transparent: true,
        opacity: 0.56,
        depthWrite: false,
      });

      const uTime = this.waterTimeUniform;
      mat.onBeforeCompile = (shader) => {
        shader.uniforms.uWaterTime = uTime;
        shader.vertexShader = shader.vertexShader
          .replace(
            '#include <common>',
            `#include <common>
            uniform float uWaterTime;
            varying vec3 vPoolWorldPos;`
          )
          .replace(
            '#include <begin_vertex>',
            `#include <begin_vertex>
            vec4 pPre = modelMatrix * vec4(transformed, 1.0);
            float pw = sin(pPre.x * 2.2 + uWaterTime * 2.5) * 0.015
                     + cos(pPre.z * 2.6 - uWaterTime * 2.1) * 0.014
                     + sin((pPre.x - pPre.z) * 3.8 + uWaterTime * 3.0) * 0.008;
            transformed.z += pw;
            vPoolWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`
          );

        shader.fragmentShader = shader.fragmentShader
          .replace(
            '#include <common>',
            `#include <common>
            uniform float uWaterTime;
            varying vec3 vPoolWorldPos;`
          )
          .replace(
            '#include <dithering_fragment>',
            `
            vec3 vDir = normalize(cameraPosition - vPoolWorldPos);
            float c1 = sin(vPoolWorldPos.x * 4.4 + uWaterTime * 2.4 + cos(vPoolWorldPos.z * 3.6 - uWaterTime * 1.9));
            float c2 = cos(vPoolWorldPos.z * 4.8 - uWaterTime * 2.1 + sin(vPoolWorldPos.x * 3.9 + uWaterTime * 1.7));
            vec3 pNorm = normalize(vec3(c1 * 0.12, 1.0, c2 * 0.12));
            float fr = pow(1.0 - clamp(dot(pNorm, vDir), 0.0, 1.0), 2.8);
            float net = smoothstep(0.42, 0.94, abs(c1 + c2) * 0.5);
            vec3 sunD = normalize(vec3(0.68, 0.52, -0.45));
            float sp = pow(max(dot(pNorm, normalize(sunD + vDir)), 0.0), 42.0);
            gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(0.76, 0.95, 1.0), fr * 0.45);
            gl_FragColor.rgb += vec3(0.45, 0.94, 1.0) * net * 0.24 + vec3(1.0, 0.99, 0.92) * sp * 0.72;
            #include <dithering_fragment>
            `
          );
      };
      mat.customProgramCacheKey = () => 'tsukimidai_pool_water_v1';
      return mat;
    });
  }

  /** Galvanized Japanese steel diamond chain-link fence mesh (railway & school pool boundaries) */
  public chainLinkFence(repeatX = 1, repeatY = 1): THREE.MeshStandardMaterial {
    const key = `chainLink:${repeatX.toFixed(1)}:${repeatY.toFixed(1)}`;
    return this.getOrCreate(key, () => {
      const c = document.createElement('canvas');
      c.width = 256;
      c.height = 256;
      const ctx = c.getContext('2d')!;
      ctx.clearRect(0, 0, 256, 256);

      // Draw crisp seamless diamond wire lattice
      const step = 32;
      ctx.lineCap = 'square';
      // Subtle dark outline wire shadow for readability against bright sky
      ctx.strokeStyle = 'rgba(48, 56, 66, 0.88)';
      ctx.lineWidth = 5.2;
      for (let i = -256; i <= 512; i += step) {
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i + 256, 256);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(i, 256);
        ctx.lineTo(i + 256, 0);
        ctx.stroke();
      }
      // Bright galvanized steel wire core
      ctx.strokeStyle = 'rgba(196, 206, 216, 0.95)';
      ctx.lineWidth = 2.6;
      for (let i = -256; i <= 512; i += step) {
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i + 256, 256);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(i, 256);
        ctx.lineTo(i + 256, 0);
        ctx.stroke();
      }
      // Wire twist highlights at intersections
      ctx.fillStyle = 'rgba(232, 238, 245, 0.95)';
      for (let y = 0; y <= 256; y += step / 2) {
        for (let x = 0; x <= 256; x += step / 2) {
          if (((x + y) / (step / 2)) % 2 === 0) {
            ctx.fillRect(x - 1.5, y - 1.5, 3, 3);
          }
        }
      }

      const tex = this.registerTex(c, repeatX, repeatY);
      return new THREE.MeshStandardMaterial({
        map: tex,
        transparent: true,
        alphaTest: 0.28,
        side: THREE.DoubleSide,
        roughness: 0.42,
        metalness: 0.55,
      });
    }) as THREE.MeshStandardMaterial;
  }

  /** Animates river, moat & swimming pool water ripple currents each frame */
  public updateWater(elapsed: number): void {
    this.waterTimeUniform.value = elapsed;
    if (this.waterDiffuseTex) {
      this.waterDiffuseTex.offset.set(elapsed * 0.055, Math.sin(elapsed * 0.42) * 0.028);
    }
    if (this.waterBumpTex) {
      this.waterBumpTex.offset.set(-elapsed * 0.088, elapsed * 0.044);
    }
    if (this.poolWaterTex) {
      this.poolWaterTex.offset.set(Math.sin(elapsed * 0.35) * 0.06, elapsed * 0.032);
    }
  }

  /** Striped shop awning material */
  public stripedAwning(colorA: string, colorB = '#faf6ee'): THREE.MeshStandardMaterial {
    const key = `awning:${colorA}:${colorB}`;
    return this.getOrCreate(key, () => {
      const c = document.createElement('canvas');
      c.width = 256;
      c.height = 256;
      const ctx = c.getContext('2d')!;
      for (let x = 0; x < 256; x += 32) {
        ctx.fillStyle = (x / 32) % 2 === 0 ? colorA : colorB;
        ctx.fillRect(x, 0, 32, 256);
      }
      const tex = this.registerTex(c, 2, 1);
      return makeAnimeToonMaterial({
        map: tex,
        roughness: 0.78,
        metalness: 0.02,
      });
    }) as THREE.MeshStandardMaterial;
  }

  /** Railway gravel ballast */
  public gravel(): THREE.MeshStandardMaterial {
    return this.getOrCreate('gravel', () => {
      const c = document.createElement('canvas');
      c.width = 512;
      c.height = 512;
      const ctx = c.getContext('2d')!;
      ctx.fillStyle = '#a89f93';
      ctx.fillRect(0, 0, 512, 512);

      for (let i = 0; i < 4800; i++) {
        const x = (i * 73 + (i >> 3) * 29) % 512;
        const y = (i * 149 + (i >> 2) * 43) % 512;
        ctx.fillStyle = i % 3 === 0 ? '#877e73' : i % 3 === 1 ? '#c7bfb4' : '#6d645a';
        ctx.fillRect(x, y, 4, 4);
      }

      const tex = this.registerTex(c, 2, 16);
      return makeAnimeToonMaterial({
        map: tex,
        roughness: 0.92,
        metalness: 0.02,
      });
    }) as THREE.MeshStandardMaterial;
  }

  /** Painted Japanese "止まれ" road stop sign decal */
  public tomareMarking(): THREE.MeshBasicMaterial {
    return this.getOrCreate('tomare', () => {
      const c = document.createElement('canvas');
      c.width = 256;
      c.height = 256;
      const ctx = c.getContext('2d')!;
      ctx.clearRect(0, 0, 256, 256);

      // White stop bar
      ctx.fillStyle = '#f4f4f6';
      ctx.fillRect(16, 18, 224, 24);

      // Triangle + Kanji
      ctx.font = 'bold 46px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('止まれ', 128, 128);

      const tex = this.registerTex(c, 1, 1);
      tex.wrapS = THREE.ClampToEdgeWrapping;
      tex.wrapT = THREE.ClampToEdgeWrapping;
      return new THREE.MeshBasicMaterial({
        map: tex,
        transparent: true,
        depthWrite: false,
      });
    }) as THREE.MeshBasicMaterial;
  }

  /** School clock tower face */
  public clockFace(): THREE.MeshBasicMaterial {
    return this.getOrCreate('clockFace', () => {
      const c = document.createElement('canvas');
      c.width = 256;
      c.height = 256;
      const ctx = c.getContext('2d')!;
      ctx.fillStyle = '#fdfaf2';
      ctx.beginPath();
      ctx.arc(128, 128, 120, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = 10;
      ctx.strokeStyle = '#3b3530';
      ctx.stroke();

      for (let i = 0; i < 12; i++) {
        const ang = (i / 12) * Math.PI * 2;
        ctx.strokeStyle = '#2b2622';
        ctx.lineWidth = i % 3 === 0 ? 7 : 3;
        ctx.beginPath();
        ctx.moveTo(128 + Math.cos(ang) * 86, 128 + Math.sin(ang) * 86);
        ctx.lineTo(128 + Math.cos(ang) * 106, 128 + Math.sin(ang) * 106);
        ctx.stroke();
      }
      // 8:20 morning school time
      ctx.strokeStyle = '#2b2622';
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.moveTo(128, 128);
      ctx.lineTo(74, 152);
      ctx.stroke();
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(128, 128);
      ctx.lineTo(192, 162);
      ctx.stroke();

      const tex = this.registerTex(c, 1, 1);
      return new THREE.MeshBasicMaterial({ map: tex });
    }) as THREE.MeshBasicMaterial;
  }

  /** Custom signboard canvas texture (Goda Store, shops, station) with vintage Japanese enamel detail */
  public signboard(text: string, bg: string, fg: string, border = '#3a2d24'): THREE.MeshStandardMaterial {
    const key = `signV2:${text}:${bg}:${fg}:${border}`;
    return this.getOrCreate(key, () => {
      const c = document.createElement('canvas');
      c.width = 512;
      c.height = 128;
      const ctx = c.getContext('2d')!;
      const bgGrad = ctx.createLinearGradient(0, 0, 0, 128);
      bgGrad.addColorStop(0, bg);
      bgGrad.addColorStop(1, bg);
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, 512, 128);

      // Subtle weathered enamel shading at top/bottom
      const patina = ctx.createLinearGradient(0, 0, 0, 128);
      patina.addColorStop(0, 'rgba(255,255,255,0.16)');
      patina.addColorStop(0.5, 'rgba(0,0,0,0)');
      patina.addColorStop(1, 'rgba(40,30,20,0.14)');
      ctx.fillStyle = patina;
      ctx.fillRect(0, 0, 512, 128);

      // Outer border + crisp inner decorative Japanese hairline frame
      ctx.strokeStyle = border;
      ctx.lineWidth = 10;
      ctx.strokeRect(5, 5, 502, 118);
      ctx.strokeStyle = border;
      ctx.lineWidth = 2;
      ctx.strokeRect(16, 16, 480, 96);

      // Corner rivet dots
      ctx.fillStyle = border;
      for (const [rx, ry] of [[24, 24], [488, 24], [24, 104], [488, 104]]) {
        ctx.beginPath();
        ctx.arc(rx, ry, 3.5, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.fillStyle = fg;
      ctx.font = 'bold 46px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, 256, 66);

      const tex = this.registerTex(c, 1, 1);
      tex.wrapS = THREE.ClampToEdgeWrapping;
      tex.wrapT = THREE.ClampToEdgeWrapping;
      return makeAnimeToonMaterial({
        map: tex,
        roughness: 0.44,
        metalness: 0.1,
      });
    }) as THREE.MeshStandardMaterial;
  }

  /** Detailed illuminated Japanese vending machine backlit drink display showcase (512x512) */
  public vendingFront(bodyColor: string): THREE.MeshStandardMaterial {
    const key = `vendShowcase:${bodyColor}`;
    return this.getOrCreate(key, () => {
      const c = document.createElement('canvas');
      c.width = 512;
      c.height = 512;
      const ctx = c.getContext('2d')!;

      // Bright fluorescent-lit white interior backing
      const bg = ctx.createLinearGradient(0, 0, 0, 512);
      bg.addColorStop(0, '#f4f9ff');
      bg.addColorStop(0.5, '#e8f1fa');
      bg.addColorStop(1, '#dce7f4');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, 512, 512);

      // Top fluorescent light tube strip & brand header stripe
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(14, 10, 484, 18);
      ctx.fillStyle = bodyColor;
      ctx.fillRect(14, 34, 484, 38);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 22px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('DRINK · さわやかドリンク', 256, 61);

      // 3 well-stocked Japanese drink rows with price tags & cold/hot indicators
      const drinks = [
        { c1: '#d9382c', c2: '#ffffff', type: 'can', label: 'COLA', price: '¥130', hot: false },
        { c1: '#2382d6', c2: '#bfe2ff', type: 'pet', label: 'AQUA', price: '¥140', hot: false },
        { c1: '#3fa34d', c2: '#d9f2cc', type: 'pet', label: 'お茶', price: '¥140', hot: false },
        { c1: '#f0a626', c2: '#fff0c2', type: 'can', label: 'ORANGE', price: '¥130', hot: false },
        { c1: '#e86892', c2: '#ffe0ec', type: 'pet', label: 'PEACH', price: '¥150', hot: false },
        { c1: '#6e452d', c2: '#ead5b8', type: 'can', label: 'BOSS', price: '¥130', hot: true },
      ];

      for (let row = 0; row < 3; row++) {
        const shelfY = 186 + row * 138;
        // Shadow behind cans
        ctx.fillStyle = 'rgba(30,45,70,0.08)';
        ctx.fillRect(18, shelfY - 94, 476, 94);

        for (let col = 0; col < 6; col++) {
          const d = drinks[(row * 3 + col) % drinks.length];
          const dx = 34 + col * 76;
          if (d.type === 'pet') {
            // PET bottle silhouette (cap, neck, body, label band)
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(dx + 15, shelfY - 88, 16, 10);
            ctx.fillStyle = d.c1;
            ctx.fillRect(dx + 13, shelfY - 78, 20, 12);
            ctx.fillRect(dx + 6, shelfY - 66, 34, 62);
            ctx.fillStyle = d.c2;
            ctx.fillRect(dx + 6, shelfY - 50, 34, 24);
            ctx.fillStyle = 'rgba(255,255,255,0.42)';
            ctx.fillRect(dx + 10, shelfY - 64, 6, 56);
          } else {
            // Aluminum can silhouette (silver rim, body, stripe)
            ctx.fillStyle = '#cfd6de';
            ctx.fillRect(dx + 8, shelfY - 64, 30, 5);
            ctx.fillStyle = d.c1;
            ctx.fillRect(dx + 7, shelfY - 59, 32, 55);
            ctx.fillStyle = d.c2;
            ctx.fillRect(dx + 7, shelfY - 40, 32, 16);
            ctx.fillStyle = 'rgba(255,255,255,0.38)';
            ctx.fillRect(dx + 11, shelfY - 58, 6, 52);
          }

          // Cold (blue) / Hot (red) pill bar + tactile selection button + price
          ctx.fillStyle = row === 2 && col >= 4 ? '#d94538' : '#2684d9';
          ctx.fillRect(dx + 4, shelfY + 4, 38, 12);
          ctx.fillStyle = '#ffffff';
          ctx.font = 'bold 9px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(row === 2 && col >= 4 ? 'あったか' : 'つめた~い', dx + 23, shelfY + 13);

          // Metallic selection button
          ctx.fillStyle = '#2b323b';
          ctx.fillRect(dx + 7, shelfY + 19, 32, 13);
          ctx.fillStyle = '#73f098';
          ctx.fillRect(dx + 11, shelfY + 23, 24, 5);

          ctx.fillStyle = '#253140';
          ctx.font = 'bold 11px monospace';
          ctx.fillText(d.price, dx + 23, shelfY + 43);
        }

        // Shelf rail lip
        ctx.fillStyle = '#bfc8d4';
        ctx.fillRect(16, shelfY - 2, 480, 6);
        ctx.fillStyle = '#8b96a6';
        ctx.fillRect(16, shelfY + 46, 480, 4);
      }

      const tex = this.registerTex(c, 1, 1, true);
      const mat = makeAnimeToonMaterial({
        map: tex,
        roughness: 0.24,
        metalness: 0.05,
        emissive: new THREE.Color('#eef7ff'),
        emissiveIntensity: 0.58,
      });
      mat.emissiveMap = tex;
      return mat;
    }) as THREE.MeshStandardMaterial;
  }

  /** Yellow/black hazard stripe texture for railway crossing bars */
  public hazardStripe(): THREE.MeshStandardMaterial {
    return this.getOrCreate('hazard', () => {
      const c = document.createElement('canvas');
      c.width = 256;
      c.height = 64;
      const ctx = c.getContext('2d')!;
      ctx.fillStyle = '#f2cc38';
      ctx.fillRect(0, 0, 256, 64);
      ctx.fillStyle = '#262422';
      for (let x = -64; x < 320; x += 48) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x + 24, 0);
        ctx.lineTo(x + 48, 64);
        ctx.lineTo(x + 24, 64);
        ctx.closePath();
        ctx.fill();
      }
      const tex = this.registerTex(c, 3, 1);
      return makeAnimeToonMaterial({
        map: tex,
        roughness: 0.55,
        metalness: 0.12,
      });
    }) as THREE.MeshStandardMaterial;
  }

  /** High-detail Japanese railway timetable sheet (Weekday / Holiday schedule grid) */
  public stationTimetable(): THREE.MeshStandardMaterial {
    return this.getOrCreate('stationTimetable', () => {
      const c = document.createElement('canvas');
      c.width = 512;
      c.height = 512;
      const ctx = c.getContext('2d')!;

      // Clean ivory paper backdrop with fine border
      ctx.fillStyle = '#f9f6ee';
      ctx.fillRect(0, 0, 512, 512);
      ctx.strokeStyle = '#23374d';
      ctx.lineWidth = 8;
      ctx.strokeRect(4, 4, 504, 504);

      // Header band
      ctx.fillStyle = '#1b3654';
      ctx.fillRect(10, 10, 492, 62);
      ctx.fillStyle = '#f0c83b';
      ctx.fillRect(10, 72, 492, 6);

      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 22px "Hiragino Kaku Gothic ProN", "Yu Gothic", sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('月見台駅  時刻表', 24, 38);
      ctx.fillStyle = '#b9d4f2';
      ctx.font = 'bold 13px sans-serif';
      ctx.fillText('TSUKIMIDAI STA.  TIMETABLE · TRACK 1', 24, 60);

      // Direction badge
      ctx.fillStyle = '#2f6da8';
      ctx.fillRect(362, 20, 128, 40);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 13px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('新宿・都心方面', 426, 37);
      ctx.font = '11px sans-serif';
      ctx.fillText('For Shinjuku', 426, 53);

      // Column headers: Hour | Weekday | Weekend/Holiday
      ctx.fillStyle = '#334e6b';
      ctx.fillRect(18, 86, 48, 28);
      ctx.fillStyle = '#2b6cb0';
      ctx.fillRect(68, 86, 214, 28);
      ctx.fillStyle = '#c85b2c';
      ctx.fillRect(284, 86, 210, 28);

      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 13px sans-serif';
      ctx.fillText('時', 42, 105);
      ctx.fillText('平日  WEEKDAY', 175, 105);
      ctx.fillText('土・休日  HOLIDAY', 389, 105);

      const rows: Array<[string, string[], string[]]> = [
        ['05', ['18', '44'], ['22', '50']],
        ['06', ['05', '19*', '34', '51'], ['12', '38', '58']],
        ['07', ['04', '14*', '26', '38*', '50'], ['10', '28', '48']],
        ['08', ['02*', '13', '24*', '36', '48*', '58'], ['06', '24*', '44']],
        ['09', ['11', '26*', '42', '57'], ['08', '30', '52*']],
        ['10', ['14', '33*', '52'], ['15', '38', '58']],
        ['12', ['12', '32*', '52'], ['15', '39', '59']],
        ['15', ['10', '28*', '46'], ['14', '36', '56']],
        ['17', ['08', '22*', '37', '51*'], ['12', '32*', '52']],
        ['18', ['04', '14', '22*', '35', '49*'], ['11', '28*', '47']],
        ['19', ['03', '18*', '34', '50'], ['09', '29*', '49']],
        ['21', ['10', '31*', '53'], ['14', '38', '58']],
        ['23', ['08', '26', '42!'], ['10', '35!']],
      ];

      let y = 116;
      const rowH = 26;
      rows.forEach(([hr, wk, hol], idx) => {
        ctx.fillStyle = idx % 2 === 0 ? '#ffffff' : '#eef3f8';
        ctx.fillRect(18, y, 476, rowH);
        ctx.fillStyle = '#dce4ed';
        ctx.fillRect(18, y, 48, rowH);
        ctx.strokeStyle = '#cfd8e3';
        ctx.lineWidth = 1;
        ctx.strokeRect(18, y, 476, rowH);

        ctx.fillStyle = '#1b2c3d';
        ctx.font = 'bold 14px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(hr, 42, y + 18);

        const drawTimes = (list: string[], startX: number) => {
          ctx.textAlign = 'left';
          let cx = startX;
          for (const item of list) {
            const isExpress = item.endsWith('*');
            const isLast = item.endsWith('!');
            const clean = item.replace(/[*!]/g, '');
            if (isExpress) {
              ctx.fillStyle = '#c9342e';
              ctx.fillRect(cx - 2, y + 4, 24, 18);
              ctx.fillStyle = '#ffffff';
            } else if (isLast) {
              ctx.fillStyle = '#1d3557';
              ctx.fillRect(cx - 2, y + 4, 24, 18);
              ctx.fillStyle = '#ffd166';
            } else {
              ctx.fillStyle = '#202b36';
            }
            ctx.font = isExpress || isLast ? 'bold 13px monospace' : '13px monospace';
            ctx.fillText(clean, cx, y + 18);
            cx += 33;
          }
        };

        drawTimes(wk, 76);
        drawTimes(hol, 294);
        y += rowH;
      });

      // Legend footer
      ctx.fillStyle = '#e7edf4';
      ctx.fillRect(18, 462, 476, 34);
      ctx.fillStyle = '#c9342e';
      ctx.fillRect(28, 470, 16, 16);
      ctx.fillStyle = '#1f2b38';
      ctx.font = 'bold 12px sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('急行 Express', 50, 483);

      ctx.fillStyle = '#202b36';
      ctx.fillRect(160, 470, 16, 16);
      ctx.fillText('各駅停車 Local', 182, 483);

      ctx.fillStyle = '#1d3557';
      ctx.fillRect(310, 470, 16, 16);
      ctx.fillStyle = '#1f2b38';
      ctx.fillText('終電 Last Train 23:42', 332, 483);

      const tex = this.registerTex(c, 1, 1);
      return makeAnimeToonMaterial({
        map: tex,
        roughness: 0.32,
        metalness: 0.05,
        emissive: new THREE.Color('#fff9eb'),
        emissiveIntensity: 0.14,
      });
    }) as THREE.MeshStandardMaterial;
  }

  /** Dark backlit LED Train Departure Matrix Board (visible in concourse & platform) */
  public stationDepartureLed(): THREE.MeshStandardMaterial {
    return this.getOrCreate('stationDepartureLed', () => {
      const c = document.createElement('canvas');
      c.width = 512;
      c.height = 256;
      const ctx = c.getContext('2d')!;

      // Brushed charcoal bezel & matte obsidian LED panel
      ctx.fillStyle = '#1e242c';
      ctx.fillRect(0, 0, 512, 256);
      ctx.fillStyle = '#0c1016';
      ctx.fillRect(12, 12, 488, 232);

      // Top header bar
      ctx.fillStyle = '#1d3a5c';
      ctx.fillRect(16, 16, 480, 40);
      ctx.fillStyle = '#f8fafc';
      ctx.font = 'bold 19px sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('発車案内  NEXT DEPARTURES', 28, 43);
      ctx.fillStyle = '#f0c83b';
      ctx.textAlign = 'right';
      ctx.font = 'bold 15px monospace';
      ctx.fillText('TRACK 1 · 18:12', 482, 42);

      const rows = [
        { tag: '先発', color: '#ffae2b', time: '18:14', kind: '普通 LOCAL', dest: '新宿  Shinjuku', track: '1番線' },
        { tag: '次発', color: '#5be384', time: '18:22', kind: '急行 EXPRESS', dest: '新曙  Shin-Akebono', track: '1番線' },
        { tag: '次々発', color: '#ffd166', time: '18:35', kind: '各停 LOCAL', dest: '月見台西 West', track: '1番線' },
      ];

      rows.forEach((r, i) => {
        const ry = 66 + i * 56;
        ctx.fillStyle = '#141b24';
        ctx.fillRect(18, ry, 476, 48);
        ctx.strokeStyle = '#253140';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(18, ry, 476, 48);

        // Tag pill
        ctx.fillStyle = '#202a36';
        ctx.fillRect(24, ry + 8, 66, 32);
        ctx.fillStyle = r.color;
        ctx.font = 'bold 15px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(r.tag, 57, ry + 30);

        // Departure time
        ctx.textAlign = 'left';
        ctx.font = 'bold 24px monospace';
        ctx.fillStyle = r.color;
        ctx.fillText(r.time, 102, ry + 33);

        // Service badge
        ctx.fillStyle = i === 1 ? '#b8322c' : '#26547c';
        ctx.fillRect(188, ry + 9, 104, 30);
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 12px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(r.kind, 240, ry + 29);

        // Destination
        ctx.textAlign = 'left';
        ctx.fillStyle = '#ffe599';
        ctx.font = 'bold 16px sans-serif';
        ctx.fillText(r.dest, 304, ry + 30);

        // Track
        ctx.textAlign = 'right';
        ctx.fillStyle = '#8cc9ff';
        ctx.font = 'bold 13px sans-serif';
        ctx.fillText(r.track, 486, ry + 30);
      });

      // Subtle LED scanline grid
      ctx.fillStyle = 'rgba(0, 0, 0, 0.18)';
      for (let sy = 14; sy < 244; sy += 4) {
        ctx.fillRect(14, sy, 484, 1);
      }

      const tex = this.registerTex(c, 1, 1);
      const mat = makeAnimeToonMaterial({
        map: tex,
        roughness: 0.25,
        metalness: 0.14,
        emissive: new THREE.Color('#2c220f'),
        emissiveIntensity: 0.85,
      });
      mat.emissiveMap = tex;
      return mat;
    }) as THREE.MeshStandardMaterial;
  }

  /** Japanese Railway Route & Ticket Fare Chart (displayed at Ticket Counter & Kiosk) */
  public stationFareChart(): THREE.MeshStandardMaterial {
    return this.getOrCreate('stationFareChart', () => {
      const c = document.createElement('canvas');
      c.width = 512;
      c.height = 256;
      const ctx = c.getContext('2d')!;

      ctx.fillStyle = '#f6f4ec';
      ctx.fillRect(0, 0, 512, 256);
      ctx.strokeStyle = '#25394f';
      ctx.lineWidth = 6;
      ctx.strokeRect(3, 3, 506, 250);

      // Header
      ctx.fillStyle = '#21476e';
      ctx.fillRect(8, 8, 496, 44);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 19px sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('きっぷ・運賃表  ROUTE & FARE MAP', 20, 37);

      // IC badge
      ctx.fillStyle = '#2ea862';
      ctx.fillRect(398, 15, 96, 30);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 13px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('IC / SUICA', 446, 35);

      // Horizontal main line & branch
      ctx.fillStyle = '#2e6da8';
      ctx.fillRect(34, 128, 444, 10);
      ctx.fillStyle = '#d98a2b';
      ctx.fillRect(256, 134, 180, 6);

      const stations = [
        { x: 48, jp: '谷口', en: 'Taniguchi', fare: '¥240', here: false },
        { x: 118, jp: '星川', en: 'Hoshikawa', fare: '¥170', here: false },
        { x: 188, jp: '北森', en: 'Kitamori', fare: '¥140', here: false },
        { x: 258, jp: '月見台', en: 'TSUKIMIDAI', fare: '現在地', here: true },
        { x: 328, jp: '月見台西', en: 'West', fare: '¥140', here: false },
        { x: 398, jp: '新曙', en: 'Akebono', fare: '¥210', here: false },
        { x: 464, jp: '新宿', en: 'Shinjuku', fare: '¥280', here: false },
      ];

      for (const st of stations) {
        if (st.here) {
          ctx.fillStyle = '#cf372e';
          ctx.fillRect(st.x - 32, 74, 64, 24);
          ctx.fillStyle = '#ffffff';
          ctx.font = 'bold 12px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(st.fare, st.x, 90);
          ctx.beginPath();
          ctx.arc(st.x, 133, 10, 0, Math.PI * 2);
          ctx.fillStyle = '#cf372e';
          ctx.fill();
          ctx.lineWidth = 3;
          ctx.strokeStyle = '#ffffff';
          ctx.stroke();
        } else {
          ctx.fillStyle = '#ffffff';
          ctx.strokeStyle = '#2a3e54';
          ctx.lineWidth = 2;
          ctx.fillRect(st.x - 22, 78, 44, 22);
          ctx.strokeRect(st.x - 22, 78, 44, 22);
          ctx.fillStyle = '#1b2b3b';
          ctx.font = 'bold 12px monospace';
          ctx.textAlign = 'center';
          ctx.fillText(st.fare, st.x, 93);
          ctx.beginPath();
          ctx.arc(st.x, 133, 7, 0, Math.PI * 2);
          ctx.fillStyle = '#ffffff';
          ctx.fill();
          ctx.lineWidth = 2.5;
          ctx.strokeStyle = '#1d3557';
          ctx.stroke();
        }

        ctx.fillStyle = st.here ? '#b8251e' : '#1b2c3d';
        ctx.font = st.here ? 'bold 13px sans-serif' : 'bold 12px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(st.jp, st.x, 162);
        ctx.fillStyle = '#516478';
        ctx.font = '10px sans-serif';
        ctx.fillText(st.en, st.x, 178);
      }

      // Ticket counter service hours bar
      ctx.fillStyle = '#e5ebf2';
      ctx.fillRect(14, 198, 484, 44);
      ctx.fillStyle = '#203347';
      ctx.font = 'bold 13px sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('窓口営業時間  05:30 – 23:15  |  定期券・回数券・ICチャージ', 26, 225);

      const tex = this.registerTex(c, 1, 1);
      return makeAnimeToonMaterial({
        map: tex,
        roughness: 0.34,
        metalness: 0.06,
        emissive: new THREE.Color('#fff7e2'),
        emissiveIntensity: 0.14,
      });
    }) as THREE.MeshStandardMaterial;
  }

  /**
   * High-resolution (512x512) transparent RGBA botanical leaf-branch spray material for
   * realistic detailed individual leaves (zero Minecraft boxy dodecahedrons!).
   * Supports 6+ distinct species with natural alpha-cutout silhouettes and dappled shadows.
   */
  public botanicalFoliage(
    species: 'zelkova' | 'oak' | 'maple' | 'maple_red' | 'sakura' | 'pine' | 'cedar' | 'bamboo' | 'bush',
    shade: 'dark' | 'mid' | 'sun' = 'mid'
  ): THREE.MeshStandardMaterial {
    const key = `botanicalFoliage:${species}:${shade}`;
    return this.getOrCreate(key, () => {
      const c = document.createElement('canvas');
      c.width = 512;
      c.height = 512;
      const ctx = c.getContext('2d')!;
      ctx.clearRect(0, 0, 512, 512);

      const palettes: Record<
        typeof species,
        { dark: string; mid: string; bright: string; vein: string; twig: string; accent?: string }
      > = {
        zelkova: { dark: '#2e5d2c', mid: '#4d873e', bright: '#80b954', vein: '#a4d378', twig: '#4b3626' },
        oak: { dark: '#274f29', mid: '#437939', bright: '#6ea64d', vein: '#91c26b', twig: '#4d3726' },
        maple: { dark: '#356b2e', mid: '#599b3f', bright: '#96c959', vein: '#bee07f', twig: '#573c28' },
        maple_red: { dark: '#7c281f', mid: '#ba422c', bright: '#e27441', vein: '#f4a36e', twig: '#4b2d22' },
        sakura: {
          dark: '#d67e9d',
          mid: '#f4b5cb',
          bright: '#ffe4ee',
          vein: '#c25b80',
          twig: '#4b332d',
          accent: '#6fa653',
        },
        pine: { dark: '#1e422b', mid: '#2f613b', bright: '#4f854d', vein: '#6fa468', twig: '#4d3525' },
        cedar: { dark: '#224933', mid: '#366b46', bright: '#58905a', vein: '#79af72', twig: '#4a3525' },
        bamboo: { dark: '#396f32', mid: '#5fa047', bright: '#92cc65', vein: '#bce48f', twig: '#58783a' },
        bush: { dark: '#326330', mid: '#548e44', bright: '#83ba5c', vein: '#a8d37e', twig: '#4a3726' },
      };

      const pal = palettes[species];
      const primaryColor = shade === 'dark' ? pal.dark : shade === 'sun' ? pal.bright : pal.mid;
      const secondaryColor = shade === 'dark' ? pal.mid : shade === 'sun' ? pal.mid : pal.bright;
      const shadowColor = pal.dark;

      const hash = (n: number) => {
        const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
        return s - Math.floor(s);
      };

      // Draw fine organic branching twigs radiating from center-bottom toward the cluster crown
      ctx.strokeStyle = pal.twig;
      ctx.lineCap = 'round';
      const drawTwig = (x0: number, y0: number, x1: number, y1: number, w: number) => {
        ctx.lineWidth = w;
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.quadraticCurveTo((x0 + x1) * 0.5 + (y0 - y1) * 0.08, (y0 + y1) * 0.5, x1, y1);
        ctx.stroke();
      };
      drawTwig(256, 456, 256, 98, 7.5);
      drawTwig(256, 368, 118, 224, 5.2);
      drawTwig(256, 352, 396, 212, 5.2);
      drawTwig(256, 260, 128, 128, 4.2);
      drawTwig(256, 248, 384, 124, 4.2);
      drawTwig(256, 405, 148, 342, 4.0);
      drawTwig(256, 398, 368, 336, 4.0);

      // Individual veined broad/elliptical leaf helper
      const drawVeinedLeaf = (
        cx: number,
        cy: number,
        len: number,
        wid: number,
        ang: number,
        fill: string,
        pointed = true
      ) => {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(ang);
        ctx.fillStyle = fill;
        ctx.beginPath();
        ctx.moveTo(-len * 0.5, 0);
        if (pointed) {
          ctx.bezierCurveTo(-len * 0.15, -wid, len * 0.28, -wid * 0.82, len * 0.55, 0);
          ctx.bezierCurveTo(len * 0.28, wid * 0.82, -len * 0.15, wid, -len * 0.5, 0);
        } else {
          ctx.quadraticCurveTo(0, -wid, len * 0.5, 0);
          ctx.quadraticCurveTo(0, wid, -len * 0.5, 0);
        }
        ctx.closePath();
        ctx.fill();
        // Crisp bold anime ink contour around every leaf silhouette
        ctx.strokeStyle = 'rgba(16, 22, 14, 0.86)';
        ctx.lineWidth = 2.2;
        ctx.stroke();

        // Crisp subtle leaf midrib & lateral veins
        ctx.strokeStyle = 'rgba(255,255,255,0.22)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(-len * 0.44, 0);
        ctx.lineTo(len * 0.46, 0);
        ctx.stroke();
        ctx.lineWidth = 0.9;
        for (let v = -1; v <= 1; v++) {
          const vx = v * len * 0.16;
          ctx.beginPath();
          ctx.moveTo(vx, 0);
          ctx.lineTo(vx + len * 0.12, -wid * 0.42);
          ctx.moveTo(vx, 0);
          ctx.lineTo(vx + len * 0.12, wid * 0.42);
          ctx.stroke();
        }
        ctx.restore();
      };

      // 5-lobed palmate Japanese maple (Momiji) star leaf helper
      const drawMapleLeaf = (cx: number, cy: number, r: number, ang: number, fill: string) => {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(ang);
        ctx.fillStyle = fill;
        const lobes = [-1.85, -0.95, 0, 0.95, 1.85];
        const lobeLens = [0.64, 0.9, 1.12, 0.9, 0.64];
        ctx.beginPath();
        ctx.moveTo(0, r * 0.28);
        for (let i = 0; i < lobes.length; i++) {
          const a = lobes[i] - Math.PI * 0.5;
          const lr = r * lobeLens[i];
          const aL = a - 0.22;
          const aR = a + 0.22;
          ctx.lineTo(Math.cos(aL) * lr * 0.42, Math.sin(aL) * lr * 0.42);
          ctx.lineTo(Math.cos(a) * lr, Math.sin(a) * lr);
          ctx.lineTo(Math.cos(aR) * lr * 0.42, Math.sin(aR) * lr * 0.42);
        }
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = 'rgba(22, 16, 14, 0.84)';
        ctx.lineWidth = 2.0;
        ctx.stroke();
        ctx.strokeStyle = 'rgba(255,255,255,0.20)';
        ctx.lineWidth = 1.1;
        for (let i = 0; i < lobes.length; i++) {
          const a = lobes[i] - Math.PI * 0.5;
          const lr = r * lobeLens[i] * 0.85;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(Math.cos(a) * lr, Math.sin(a) * lr);
          ctx.stroke();
        }
        ctx.restore();
      };

      // 5-petal Japanese cherry blossom (Sakura) cluster helper
      const drawSakuraBlossom = (cx: number, cy: number, r: number, ang: number, fill: string) => {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(ang);
        ctx.fillStyle = fill;
        ctx.strokeStyle = 'rgba(66, 26, 40, 0.78)';
        ctx.lineWidth = 1.8;
        for (let p = 0; p < 5; p++) {
          const a = (p / 5) * Math.PI * 2;
          ctx.save();
          ctx.rotate(a);
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.bezierCurveTo(-r * 0.42, -r * 0.35, -r * 0.36, -r * 0.95, -r * 0.08, -r);
          ctx.lineTo(0, -r * 0.84); // iconic sakura petal notch
          ctx.lineTo(r * 0.08, -r);
          ctx.bezierCurveTo(r * 0.36, -r * 0.95, r * 0.42, -r * 0.35, 0, 0);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }
        ctx.fillStyle = '#cf5a83';
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.18, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      };

      // Radiating black-pine (Kuromatsu) needle sunburst fan helper
      const drawPineSunburst = (cx: number, cy: number, r: number, ang: number, fill: string) => {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(ang);
        ctx.strokeStyle = fill;
        ctx.lineCap = 'round';
        const needles = 18;
        for (let n = 0; n < needles; n++) {
          const na = ((n / (needles - 1)) - 0.5) * Math.PI * 1.45;
          const nl = r * (0.72 + hash(cx + cy + n * 17) * 0.38);
          ctx.lineWidth = 3.2;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(Math.cos(na) * nl, Math.sin(na) * nl);
          ctx.stroke();
        }
        ctx.restore();
      };

      if (species === 'pine') {
        for (let i = 0; i < 42; i++) {
          const h1 = hash(i * 19 + 5);
          const h2 = hash(i * 37 + 11);
          const rad = Math.sqrt(h1) * 185;
          const theta = h2 * Math.PI * 2;
          const x = 256 + Math.cos(theta) * rad;
          const y = 246 + Math.sin(theta) * rad * 0.86;
          const col = i < 14 ? shadowColor : i < 30 ? primaryColor : secondaryColor;
          drawPineSunburst(x, y, 48 + (i % 4) * 9, theta, col);
        }
      } else if (species === 'cedar') {
        // Feathery Japanese Sugi / Hinoki conifer fern sprays
        for (let i = 0; i < 64; i++) {
          const h1 = hash(i * 23 + 7);
          const h2 = hash(i * 41 + 19);
          const rad = Math.sqrt(h1) * 192;
          const theta = h2 * Math.PI * 2;
          const x = 256 + Math.cos(theta) * rad;
          const y = 248 + Math.sin(theta) * rad * 0.92;
          const col = i < 20 ? shadowColor : i < 44 ? primaryColor : secondaryColor;
          // Feathered frond stem with paired mini-needles
          ctx.save();
          ctx.translate(x, y);
          ctx.rotate(theta + (h1 - 0.5) * 0.6);
          ctx.strokeStyle = col;
          ctx.lineWidth = 3.6;
          ctx.beginPath();
          ctx.moveTo(-36, 0);
          ctx.lineTo(42, 0);
          ctx.stroke();
          ctx.lineWidth = 2.6;
          for (let s = -30; s <= 32; s += 8) {
            const taper = 1 - Math.abs(s) / 48;
            ctx.beginPath();
            ctx.moveTo(s, 0);
            ctx.lineTo(s + 9, -18 * taper);
            ctx.moveTo(s, 0);
            ctx.lineTo(s + 9, 18 * taper);
            ctx.stroke();
          }
          ctx.restore();
        }
      } else if (species === 'maple' || species === 'maple_red') {
        for (let i = 0; i < 46; i++) {
          const h1 = hash(i * 31 + 3);
          const h2 = hash(i * 53 + 17);
          const rad = Math.sqrt(h1) * 188;
          const theta = h2 * Math.PI * 2;
          const x = 256 + Math.cos(theta) * rad;
          const y = 250 + Math.sin(theta) * rad * 0.92;
          const col = i < 15 ? shadowColor : i < 33 ? primaryColor : secondaryColor;
          drawMapleLeaf(x, y, 42 + (i % 5) * 7, theta + (h1 - 0.5) * 1.4, col);
        }
      } else if (species === 'sakura') {
        // Fresh spring leaves tucked behind airy 5-petal pink blossom sprays
        for (let i = 0; i < 24; i++) {
          const h1 = hash(i * 29 + 9);
          const h2 = hash(i * 47 + 3);
          const rad = Math.sqrt(h1) * 178;
          const theta = h2 * Math.PI * 2;
          drawVeinedLeaf(
            256 + Math.cos(theta) * rad,
            254 + Math.sin(theta) * rad * 0.9,
            52,
            19,
            theta,
            pal.accent ?? '#6ca652'
          );
        }
        for (let i = 0; i < 58; i++) {
          const h1 = hash(i * 19 + 41);
          const h2 = hash(i * 61 + 13);
          const rad = Math.sqrt(h1) * 192;
          const theta = h2 * Math.PI * 2;
          const x = 256 + Math.cos(theta) * rad;
          const y = 248 + Math.sin(theta) * rad * 0.92;
          const col = i < 18 ? shadowColor : i < 40 ? primaryColor : secondaryColor;
          drawSakuraBlossom(x, y, 26 + (i % 4) * 6, h1 * Math.PI * 2, col);
        }
      } else if (species === 'bamboo') {
        // Radiating slender Japanese bamboo lance-leaf fans
        for (let i = 0; i < 56; i++) {
          const h1 = hash(i * 17 + 23);
          const h2 = hash(i * 43 + 7);
          const rad = Math.sqrt(h1) * 185;
          const theta = h2 * Math.PI * 2;
          const x = 256 + Math.cos(theta) * rad;
          const y = 248 + Math.sin(theta) * rad * 0.9;
          const col = i < 18 ? shadowColor : i < 38 ? primaryColor : secondaryColor;
          drawVeinedLeaf(x, y, 92 + (i % 4) * 14, 11.5, theta + (h1 - 0.5) * 0.5, col, true);
        }
      } else {
        // Broadleaf species: Zelkova (crisp serrated elliptical), Oak (broad lobed ovate), Bush (lush garden leaves)
        const count = species === 'oak' ? 54 : 68;
        const baseLen = species === 'oak' ? 76 : species === 'bush' ? 62 : 64;
        const baseWid = species === 'oak' ? 30 : species === 'bush' ? 24 : 21;
        for (let i = 0; i < count; i++) {
          const h1 = hash(i * 29 + 11);
          const h2 = hash(i * 59 + 5);
          const rad = Math.sqrt(h1) * 192;
          const theta = h2 * Math.PI * 2;
          const x = 256 + Math.cos(theta) * rad;
          const y = 248 + Math.sin(theta) * rad * 0.92;
          const col = i < count * 0.3 ? shadowColor : i < count * 0.72 ? primaryColor : secondaryColor;
          const sz = 0.8 + (i % 5) * 0.1;
          drawVeinedLeaf(x, y, baseLen * sz, baseWid * sz, theta + (h1 - 0.5) * 0.9, col, true);
        }
      }

      const tex = this.registerTex(c, 1, 1, true);
      const mat = makeAnimeToonMaterial({
        map: tex,
        side: THREE.DoubleSide,
        roughness: 0.93,
        metalness: 0.0,
      });
      mat.alphaTest = 0.42;
      return mat;
    }) as THREE.MeshStandardMaterial;
  }

  /**
   * Matte Doraemon anime leafy canopy material with painted layered individual leaves & warm sunlit tips.
   */
  public foliageLeaves(
    baseColor: string,
    darkColor: string,
    sunColor: string,
    keySuffix = ''
  ): THREE.MeshStandardMaterial {
    const key = `foliageLeaves:${baseColor}:${darkColor}:${sunColor}:${keySuffix}`;
    return this.getOrCreate(key, () => {
      const c = document.createElement('canvas');
      c.width = 256;
      c.height = 256;
      const ctx = c.getContext('2d')!;
      ctx.fillStyle = darkColor;
      ctx.fillRect(0, 0, 256, 256);

      const drawLeaf = (cx: number, cy: number, rx: number, ry: number, ang: number, fill: string) => {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(ang);
        ctx.fillStyle = fill;
        ctx.beginPath();
        ctx.moveTo(-rx, 0);
        ctx.quadraticCurveTo(0, -ry, rx, 0);
        ctx.quadraticCurveTo(0, ry, -rx, 0);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = 'rgba(16, 24, 14, 0.78)';
        ctx.lineWidth = 1.4;
        ctx.stroke();
        ctx.restore();
      };

      for (let i = 0; i < 160; i++) {
        const x = ((i * 73 + 19) % 256);
        const y = ((i * 139 + 41) % 256);
        const rx = 10 + (i % 7) * 1.4;
        const ry = 5.5 + (i % 5) * 0.9;
        const ang = (i * 0.87) % (Math.PI * 2);
        drawLeaf(x, y, rx, ry, ang, darkColor);
      }
      for (let i = 0; i < 260; i++) {
        const x = ((i * 97 + 13) % 256);
        const y = ((i * 173 + 29) % 256);
        const rx = 9 + (i % 6) * 1.3;
        const ry = 4.8 + (i % 4) * 0.85;
        const ang = (i * 1.19) % (Math.PI * 2);
        drawLeaf(x, y, rx, ry, ang, baseColor);
        if (x < 16) drawLeaf(x + 256, y, rx, ry, ang, baseColor);
        if (x > 240) drawLeaf(x - 256, y, rx, ry, ang, baseColor);
        if (y < 16) drawLeaf(x, y + 256, rx, ry, ang, baseColor);
        if (y > 240) drawLeaf(x, y - 256, rx, ry, ang, baseColor);
      }
      for (let i = 0; i < 150; i++) {
        const x = ((i * 131 + 53) % 256);
        const y = ((i * 89 + 17) % 256);
        const rx = 6.5 + (i % 5) * 1.1;
        const ry = 3.5 + (i % 3) * 0.7;
        const ang = (i * 1.47) % (Math.PI * 2);
        drawLeaf(x, y, rx, ry, ang, sunColor);
      }

      const tex = this.registerTex(c, 2, 2);
      return makeAnimeToonMaterial({
        map: tex,
        roughness: 0.95,
        metalness: 0.0,
      });
    }) as THREE.MeshStandardMaterial;
  }

  /**
   * Emissive-only night lighting for street lamps and exterior building windows (zero real PointLights).
   */
  public setTimeOfDayEmissive(phase: 'day' | 'dusk' | 'night'): void {
    const lampIntensity = phase === 'night' ? 2.4 : phase === 'dusk' ? 1.1 : 0.0;
    const winIntensity = phase === 'night' ? 0.72 : phase === 'dusk' ? 0.3 : 0.0;

    for (const [key, mat] of this.materials.entries()) {
      if (!(mat instanceof THREE.MeshStandardMaterial || mat instanceof THREE.MeshToonMaterial)) continue;
      if (key.includes(':streetLamp')) {
        mat.emissive.set(lampIntensity > 0 ? '#ffd87a' : '#000000');
        mat.emissiveIntensity = lampIntensity;
      } else if (key.startsWith('glass:')) {
        mat.emissive.set(winIntensity > 0 ? '#ffb85c' : '#000000');
        mat.emissiveIntensity = winIntensity;
      }
    }
  }

  public dispose(): void {
    for (const tex of this.textures) {
      tex.dispose();
    }
    for (const mat of this.materials.values()) {
      mat.dispose();
    }
    this.textures.length = 0;
    this.materials.clear();
  }
}
