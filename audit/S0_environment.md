# S0 — Environment & Runtime Health

- **Status**: `partial` (Scene stats, Three.js revision, memory, and console capture measured headlessly; GPU renderer, viewport/DPR, and live WebGL draw calls require browser execution.)
- **Executed**: 2026-12-15T15:37:57.436Z → 2026-12-15T15:38:01.703Z (4267 ms)
- **Checks**: 6 total — PASS: 4, FAIL: 0, WARN: 0, UNTESTED: 2
- **Findings**: S1: 0, S2: 0, S3: 1, S4: 0

## Measured Checks & Evidence

| Check ID | Check | Status | Evidence / Reason |
| --- | --- | --- | --- |
| `S0-THREE` | Three.js version & quality configuration | **PASS** | THREE.REVISION=187, qualityTier=medium (headless default), sessionUptimeMs=4301 |
| `S0-GPU` | Browser viewport, DPR, and WebGL GPU renderer | **UNTESTED** | UNTESTED: Executed in Node.js headless environment without WebGL/DOM; run S0 in browser via Dev Menu -> Audit Center. |
| `S0-DRAWCALLS` | Live WebGL draw call count | **UNTESTED** | UNTESTED: renderer.info.render.calls requires an active WebGLRenderer frame; scene mesh/triangle counts were measured directly. |
| `S0-SCENE-COUNTS` | World scene object, mesh, visible triangle, texture, light, and shadow counts | **PASS** | objects=6827, visibleMeshes=6170/6178 (instanced=74, outlines=375, skinned=5), visibleTriangles=3,197,731 (totalWithLOD=3,205,364), textures=294, materials=950, lights=0, shadowLights=0, shadowMeshes=4727 |
| `S0-CEL-SHADING` | Anime PBR-Cel shading & transparent glass coverage | **PASS** | celEnhancedMaterials=787/950, animeOutlineShells=375, transparentGlassMeshes=116 |
| `S0-CONSOLE` | Session error & warning capture hook (window.onerror, unhandledrejection, console.error, console.warn) | **PASS** | window.onerror=0, unhandledrejection=0, console.error=0, console.warn=0 |

## Detailed Measured Data

### Runtime & Hardware Telemetry

| Metric | Measured Value |
| --- | --- |
| Environment | `node_headless` |
| User Agent / Runtime | `Node.js/22` |
| Screen / Viewport | UNTESTED (Node headless) |
| Device Pixel Ratio | UNTESTED (Node headless) |
| GPU Vendor | UNTESTED |
| GPU Renderer | UNTESTED |
| Three.js Revision | `r187` |
| Quality Tier | `medium (headless default)` |
| Measured Load Time | UNTESTED (Node headless) |
| Memory | {"rssMB":183.52,"heapUsedMB":37.74,"heapTotalMB":67.7} |
| Live WebGL Draw Calls | UNTESTED (Node headless) |
| Scene Objects / Meshes | 6827 objects / 6178 meshes (74 instanced, 5 skinned) |
| Total Scene Triangles | 3,205,364 |
| Unique Materials / Textures | 950 materials / 294 textures |
| Lights / Shadow Casters | 0 lights (0 shadow-casting), 4727 shadow-casting meshes |

### Verbatim Console Errors & Warnings Captured

_0 console.error, console.warn, window.onerror, or unhandledrejection events captured so far._

## Findings

### [S3] AUD-S0-002: High active outdoor world triangle count (3,197,731 visible tris)
- **Where**: Outdoor Tsukimidai World root scene
- **Steps to reproduce**: Load Tsukimidai outdoor town and count active visible triangle geometry across scene.
- **Expected**: Active outdoor scene triangle budget <= 450,000 for smooth 30–60 FPS target.
- **Actual**: Measured 3,197,731 visible triangles (3,205,364 incl. hidden LODs) across 6170 visible meshes (74 instanced, 375 outlines).
- **Suspected cause**: src/tsukimidai/world.ts & landmark/vegetation/outline builders
- **One-line fix idea (not implemented)**: Further expand distance LODs or reduce distant foliage/neighbor-house segment counts on Low/Medium tiers.
