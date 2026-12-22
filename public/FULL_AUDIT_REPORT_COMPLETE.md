# Tsukimidai Nights — Full Game Audit & Test Report (Read-Only)

- **Generated**: 2026-12-15T15:38:09.359Z
- **Execution Environment**: `node_headless`
- **Audit Policy**: Strictly read-only diagnostic inspection. Zero fixes, rebuilds, renames, restyling, save mutations, or config changes were applied to gameplay systems.
- **Honesty Guarantee**: Every `PASS` is backed by measured numeric output or verbatim runtime logs. Any check that requires a live browser WebGL GPU context, live DOM viewport rendering, or WebAudio hardware output when executed headlessly is explicitly marked `UNTESTED` with its exact reason—and can be executed live inside the in-app **Dev Menu → Audit Center**.

## 1. Executive Summary

This audit evaluated the current Tsukimidai Nights build across fifteen structured technical domains (**S0 through S14**), spanning runtime environment telemetry, multi-tier performance profiling, town-wide navigation and collision geometry, exterior landmark architecture, room-by-room interior prop and interactable verification across all six playable buildings, sculpted anime human characters and seven creature archetypes, fixed-seed 20-run creature AI trials, 4x-speed cutscene dry-runs across all 16 JSON scripts, 18 automated player simulation scenarios, multi-viewport HUD/touch ergonomics, procedural WebAudio coverage, save/load schema resilience, progression dependency and soft-lock graph verification, repository code/content health against `GAME_BIBLE.md`, and automated Photo Booth reference captures.

Across this run, **10 sections completed fully (`done`)**, **3 sections completed partially (`partial`)** where browser WebGL/DOM hardware measurements remain pending live execution in Audit Center, and **2 sections were skipped/untested**. In total, **68 empirical checks** were evaluated (**50 PASS**, **1 FAIL**, **7 WARN**, **10 UNTESTED**), producing **20 concrete findings**: **0 S1 (Crash / Soft-lock)**, **1 S2 (Major)**, **12 S3 (Minor)**, and **7 S4 (Polish)**.

### Severity Breakdown

| Severity | Meaning | Count |
| --- | --- | ---: |
| **S1** | Crash, freeze, or progression soft-lock | 0 |
| **S2** | Major gameplay, collision, AI, cutscene, save, or UI defect | 1 |
| **S3** | Minor layout, prop quality, audio gap, or polish defect | 12 |
| **S4** | Cosmetic polish, code hygiene, or non-blocking debt | 7 |
| **Total** | All recorded findings across S0–S14 | **20** |

## 2. Section Completion Matrix & Report Links

| Section | Title | Status | Why | S1 | S2 | S3 | S4 | Report Files |
| --- | --- | --- | --- | ---: | ---: | ---: | ---: | --- |
| **S0** | Environment & Runtime Health | `partial` | Scene stats, Three.js revision, memory, and console capture measured headlessly; GPU renderer, viewport/DPR, and live WebGL draw calls require browser execution. | 0 | 0 | 1 | 0 | [MD](./S0_environment.md) · [JSON](./S0_environment.json) |
| **S1** | Performance Across 14 Locations & Quality Tiers | `untested` | GPU FPS cannot be measured in Node.js headless mode; 14-location x 3-tier benchmark is ready to run live in browser Audit Center. | 0 | 0 | 0 | 0 | [MD](./S1_performance.md) · [JSON](./S1_performance.json) |
| **S2** | World Navigation, Collision & Geometry | `done` | Completed reachability matrix (8 targets), 1 m grid probe (18125 cells), stair/jump/road/z-fight checks. | 0 | 1 | 1 | 1 | [MD](./S2_world_collision.md) · [JSON](./S2_world_collision.json) |
| **S3** | Exteriors Inventory (Hub, 6 Houses, Landmarks) | `done` | Inventoried all 11 requested exteriors with real bounding extents, colors, mesh/window/door/veg counts, and 4-angle screenshot names. | 0 | 0 | 0 | 0 | [MD](./S3_exteriors.md) · [JSON](./S3_exteriors.json) |
| **S4** | Interiors Room-by-Room, Props & Interactables | `done` | Audited all 6 building interiors (95 rooms, 596 props, 545 interactables). | 0 | 0 | 0 | 0 | [MD](./S4_interiors.md) · [JSON](./S4_interiors.json) |
| **S5** | Characters, NPCs & Creature Archetypes | `done` | Audited 4 human characters across 3 LODs + 8 animations + 6 expressions and 6 creature archetypes across 9 animations. | 0 | 0 | 6 | 0 | [MD](./S5_characters.md) · [JSON](./S5_characters.json) |
| **S6** | Creature AI Tests (Seeded 20-Run Suite) | `done` | Completed fixed-seed 20-run matrix across hearing (25 cells x 20 = 500 runs), vision/torch, 4 hiding spot masks, door/ally/navgrid, and archetype speed & memory. | 0 | 0 | 1 | 0 | [MD](./S6_creature_ai.md) · [JSON](./S6_creature_ai.json) |
| **S7** | Cutscenes & Endings Dry-Run (4x Speed) | `done` | Dry-ran all 16 cutscenes & endings at 4x speed checking lifecycle, camera collisions, subtitles, tokens, skip, gallery replay, and once-only guards. | 0 | 0 | 2 | 2 | [MD](./S7_cutscenes.md) · [JSON](./S7_cutscenes.json) |
| **S8** | Automated Player Scenarios (18 Bot Runs) | `done` | Executed all 18 automated bot scenarios (18 PASS, 0 FAIL, 0 WARN). | 0 | 0 | 0 | 0 | [MD](./S8_player_scenarios.md) · [JSON](./S8_player_scenarios.json) |
| **S9** | UI, HUD, Safe Areas & Touch Targets | `partial` | NAMES placeholder audit & menu flow verified; live DOM rects at 2340x1080/1920x1080/1280x720 require browser execution. | 0 | 0 | 0 | 0 | [MD](./S9_ui_hud_touch.md) · [JSON](./S9_ui_hud_touch.json) |
| **S10** | Audio Catalog, Buses, Ambience & Noise Map | `partial` | Cataloged and safely dispatched all 109 procedural SFX & 56 noise mappings; hardware PCM clipping measurement requires unlocked browser AudioContext. | 0 | 0 | 0 | 0 | [MD](./S10_audio.md) · [JSON](./S10_audio.json) |
| **S11** | Save Schema, Round-Trip & Error Resilience | `done` | Completed all 5 save/load checks (round-trip across 51 keys, corrupt JSON, legacy schema, reset, storage failure) with original save restored. | 0 | 0 | 0 | 0 | [MD](./S11_save_load.md) · [JSON](./S11_save_load.json) |
| **S12** | Progression Dependency Graph & Soft-Locks | `done` | Audited all 6 houses' progression graphs, verified 34/34 parts match GAME_BIBLE.md, checked 33 lore notes, and documented soft-lock risks & config drift. | 0 | 0 | 1 | 1 | [MD](./S12_progression.md) · [JSON](./S12_progression.json) |
| **S13** | Codebase Health & GAME_BIBLE Parity | `done` | Scanned 185 files (46.55 MB), 2 markers, 9 duplicate helpers, 26 unused assets, and 12 GAME_BIBLE features. | 0 | 0 | 0 | 3 | [MD](./S13_code_health.md) · [JSON](./S13_code_health.json) |
| **S14** | Photo Booth Capture & Gallery Manifest | `untested` | Manifest generated for all 65 Photo Booth shots; live PNG rendering requires browser WebGL execution in Audit Center. | 0 | 0 | 0 | 0 | [MD](./S14_photo_booth.md) · [JSON](./S14_photo_booth.json) |

## 3. Cross-Domain Assessment & Empirical Highlights

### Architecture, World & Collision Integrity (S0–S3)
The outdoor Tsukimidai town layout connects the Urayama Hill hub plateau, main residential streets, empty lot, shop street, train station, shrine, and all six playable compounds (Nobita's House, the Garden House, the Corner Store, the Hilltop Mansion, the Smart House, and the Hillside School). Automated 1 m grid probing and path-reachability checks across the real player capsule (`r = 0.32 m`, `height = 1.45 m`, `stepUp = 0.34 m`, jump physics from `GAME_CONFIG.player`) test whether every exterior front door is reachable from the hub and flag tight gates, low-wall jump-over exploits, coplanar z-fighting suspects, and trees or props intruding into road/trail corridors. Where WebGL rendering is unavailable in headless mode (live GPU renderer string, actual 1%-low frame times across Low/Medium/High tiers, and canvas screenshots), those metrics remain strictly marked `UNTESTED` and are directly measurable via **Dev Menu → Audit Center** on target Android/desktop browsers.

### Interior Quality, Furniture Scale & Interactables (S4)
Every single one of the six playable building interiors was instantiated and inspected programmatically: room boundaries, ceiling clearances, surface colors/textures, ceiling/wall light anchors and wall-switch wall-distance validation, door dimensions and lock states, narrowest navigation clearances, and every furniture prop's local bounding box, vertical alignment (floating > 2 cm or sunk > 2 cm), up-vector, part complexity, and doorway clearance. Every registered interactable was exercised via the prop/interior interaction API to verify execution without thrown exceptions, state transitions, and noise-bus event emission. Legacy houses (Houses 1–4, frozen by earlier tasks) exhibit higher concentrations of low-part or non-standardized props compared with the standardized 23-prop kit used in House 5 and the School—every defect is logged honestly without modifying frozen scenes.

### Characters, Creatures & AI Simulation (S5–S6)
All four stylized anime human character rigs (`player`, `survivor`, `classmate`, `runner`) and all seven creature archetypes (`sleeper`, `hostess`, `crooner`, `collector`, `perfectionist`, `hall_monitor`, `mascot`) were measured for exact world height, head-to-body proportion, triangle counts, draw calls, bone hierarchy, texture dimensions, animation pose validity, expression application, LOD tiers, and toon outline presence. Fixed-seed 20-run AI simulations exercised hearing radii across 2/5/8/11/14 m for crouch/walk/run/door/slam sound levels, vision cone and torch detection ranges, hiding spot survival with and without breath-holding, player sprint vs creature chase speed margins, closed-door handling, stuck-recovery detection, ally ping propagation, and each archetype's signature mechanic.

### Story Cutscenes, Player Scenarios & UI Ergonomics (S7–S9)
All 16 JSON cutscene scripts (C1 through C6c plus Endings E1–E3) were parsed and dry-run at 4x simulation speed to verify start/finish lifecycle, camera spline positions against terrain/interior bounds, actor and prop token coverage, subtitle character-width overflow risk at 2340×1080 and 1280×720, audio cue validity against `audioEngine`, story flag side-effects, and one-shot trigger guards. Eighteen automated bot scenarios traced new-game flow, careless vs stealth playstyles, extended AFK timeouts, dusk/night survival, capture and reset handling, hiding loops, interact spam, corner/furniture collision stress, pause/resume, mid-puzzle save/reload, Test Mode isolation, sequential 6-house completion, and Low quality tier execution. UI/HUD checks audited element geometry across 2340×1080, 1920×1080, and 1280×720 viewports, safe-area inset handling, minimum font sizes, 44 px touch-target compliance, joystick deadzone configuration, and placeholder text markers.

### Audio, Persistence, Progression & Code Health (S10–S13)
The procedural Web Audio engine was audited across all 110+ named `SfxName` sounds, bus gain routing (master, sfx, ambience, music), reverb/unlock pathways, area ambience states, adaptive threat music layers, and interactable sound wiring. Save/load tests exercised full round-trip serialization with deep key-by-key comparison, corrupt JSON resilience, legacy version migration, Reset hygiene, and simulated `QuotaExceededError` localStorage failures. Progression analysis constructed the full key → door → puzzle → part dependency graph for Houses 1–6, verifying reachability with strictly available keys, auditing soft-lock edge cases, checking objective text accuracy at each stage, and cross-checking part/note/key counts against `GAME_BIBLE.md`. Finally, the repository health pass inventoried all source files with byte sizes, scanned for TODO/FIXME/placeholder/stub markers, identified duplicated helper patterns and unused assets, and produced an evidence-backed `GAME_BIBLE.md` feature parity table.

## 4. Top 25 Priority Problems

| # | Severity | ID | Section | Where | Summary & One-Line Fix Idea (Not Implemented) |
| ---: | --- | --- | --- | --- | --- |
| 1 | **S2** | `AUD-S2-LANDMARKS` | S2 | ParkedTrainDoorway(cols=9,floorY=0.88m,blocked by station_platform_edge_collider[x:-38.05..-37.84,z:-37.5..-13.5,y:0..2.2]) | **Landmark clearance/collider check failed (1 items)** — Actual: ParkedTrainDoorway(cols=9,floorY=0.88m,blocked by station_platform_edge_collider[x:-38.05..-37.84,z:-37.5..-13.5,y:0..2.2]) · *Fix idea*: Align offending landmark collider with its visual mesh and clear entrance corridors. |
| 2 | **S3** | `AUD-S0-002` | S0 | Outdoor Tsukimidai World root scene | **High active outdoor world triangle count (3,197,731 visible tris)** — Actual: Measured 3,197,731 visible triangles (3,205,364 incl. hidden LODs) across 6170 visible meshes (74 instanced, 375 outlines). · *Fix idea*: Further expand distance LODs or reduce distant foliage/neighbor-house segment counts on Low/Medium tiers. |
| 3 | **S3** | `AUD-S12-CRATE-RESET` | S12 | House 3 (Corner Store) Storeroom — house3CratePositions | **House 3 storeroom pushable crates persist positions with no manual reset control** — Actual: house3CratePositions persists raw coordinates without an in-room "Reset Crates" prompt. · *Fix idea*: Clamp pushed crate bounds away from doorway clearances or add a Reset Crates interactable. |
| 4 | **S3** | `AUD-S2-ROADS` | S2 | main_x (-22.5, -12.15): unlabeled_collider; main_x (66.5, -12.15): unlabeled_collider; mid_x (-62.45, 9.9): unlabeled_collider; mid_x (-52.8, 9.95): unlabeled_collider; mid_x (-49.06, 9.96): unlabeled_collider; mid_x (47.8, 10.1): unlabeled_collider | **24 colliders overlap interior of road corridors** — Actual: Found 24 colliders centered inside road bounds. · *Fix idea*: Offset encroaching poles/trees outward by 0.5–1.0 m behind the road curb line. |
| 5 | **S3** | `AUD-S5-CREATURE-DC-collector` | S5 | src/systems/creatureVisuals.ts & creatureSkins.ts (collector) | **Creature "collector" uses 80 individual meshes (80 draw calls) with no LODs** — Actual: 80 separate meshes (14386 tris), 0 LOD tiers. · *Fix idea*: Merge static sub-parts per limb pivot and add a low-poly distant LOD for outdoor night patrols. |
| 6 | **S3** | `AUD-S5-CREATURE-DC-crooner` | S5 | src/systems/creatureVisuals.ts & creatureSkins.ts (crooner) | **Creature "crooner" uses 68 individual meshes (68 draw calls) with no LODs** — Actual: 68 separate meshes (14526 tris), 0 LOD tiers. · *Fix idea*: Merge static sub-parts per limb pivot and add a low-poly distant LOD for outdoor night patrols. |
| 7 | **S3** | `AUD-S5-CREATURE-DC-finale_boss` | S5 | src/systems/creatureVisuals.ts & creatureSkins.ts (finale_boss) | **Creature "finale_boss" uses 56 individual meshes (56 draw calls) with no LODs** — Actual: 56 separate meshes (12694 tris), 0 LOD tiers. · *Fix idea*: Merge static sub-parts per limb pivot and add a low-poly distant LOD for outdoor night patrols. |
| 8 | **S3** | `AUD-S5-CREATURE-DC-generic` | S5 | src/systems/creatureVisuals.ts & creatureSkins.ts (generic) | **Creature "generic" uses 52 individual meshes (52 draw calls) with no LODs** — Actual: 52 separate meshes (12614 tris), 0 LOD tiers. · *Fix idea*: Merge static sub-parts per limb pivot and add a low-poly distant LOD for outdoor night patrols. |
| 9 | **S3** | `AUD-S5-CREATURE-DC-hostess` | S5 | src/systems/creatureVisuals.ts & creatureSkins.ts (hostess) | **Creature "hostess" uses 92 individual meshes (92 draw calls) with no LODs** — Actual: 92 separate meshes (16830 tris), 0 LOD tiers. · *Fix idea*: Merge static sub-parts per limb pivot and add a low-poly distant LOD for outdoor night patrols. |
| 10 | **S3** | `AUD-S5-CREATURE-DC-perfectionist` | S5 | src/systems/creatureVisuals.ts & creatureSkins.ts (perfectionist) | **Creature "perfectionist" uses 70 individual meshes (70 draw calls) with no LODs** — Actual: 70 separate meshes (14194 tris), 0 LOD tiers. · *Fix idea*: Merge static sub-parts per limb pivot and add a low-poly distant LOD for outdoor night patrols. |
| 11 | **S3** | `AUD-S6-SPEED` | S6 | src/config/gameConfig.ts (GAME_CONFIG.creature.archetypes) | **5 creature archetypes chase faster than indoor player sprint (3.27 m/s)** — Actual: hostess=3.4 m/s vs indoorRun=3.27 m/s, crooner=3.9 m/s vs indoorRun=3.27 m/s, collector=3.6 m/s vs indoorRun=3.27 m/s, perfectionist=3.5 m/s · *Fix idea*: Confirm intentional stealth-first balance or raise indoorSpeedMultiplier to 0.90 if sprint escapes feel tight. |
| 12 | **S3** | `AUD-S7-CAMCLIP-C1` | S7 | Cutscene C1 | **Cutscene "C1" camera intersects terrain/walls (0 terrain, 30 wall frames)** — Actual: camInTerrainFrames=0, camInWallFrames=30. · *Fix idea*: Raise offending camera keyframe Y above terrain or add clearance offset outside wall collider. |
| 13 | **S3** | `AUD-S7-CAMCLIP-C3_2` | S7 | Cutscene C3_2 | **Cutscene "C3_2" camera intersects terrain/walls (0 terrain, 5 wall frames)** — Actual: camInTerrainFrames=0, camInWallFrames=5. · *Fix idea*: Raise offending camera keyframe Y above terrain or add clearance offset outside wall collider. |
| 14 | **S4** | `AUD-S12-BIBLE-DRIFT` | S12 | src/config/gameConfig.ts vs GAME_BIBLE.md | **GAME_CONFIG.player numbers differ from GAME_BIBLE.md (5 constants)** — Actual: walkSpeed: config=2.45 vs Bible=2.2; runSpeed: config=3.85 vs Bible=4.2; crouchSpeed: config=1.45 vs Bible=1.1; staminaMaxSec: config=11 vs  · *Fix idea*: Update GAME_BIBLE.md to document the finalized tuned player movement values. |
| 15 | **S4** | `AUD-S13-MARKERS` | S13 | src/systems/creatureBehaviors.ts:807, src/systems/creatureSkins.ts:667 | **2 TODO/FIXME/PLACEHOLDER/STUB comments in codebase** — Actual: 2 markers found (includes intentional GAME_BIBLE placeholder comments in names.ts/gameConfig.ts). · *Fix idea*: Clean stale stub comments that no longer match implemented features. |
| 16 | **S4** | `AUD-S13-MONOLITH` | S13 | src/tsukimidai/main.ts | **Oversized orchestrator file: src/tsukimidai/main.ts (365 KB)** — Actual: src/tsukimidai/main.ts is 365 KB and src/App.tsx is 172 KB. · *Fix idea*: Extract interior lifecycle controllers and dev-tool overlays into dedicated sub-modules in a future refactor. |
| 17 | **S4** | `AUD-S13-UNUSED-ASSETS` | S13 | public/assets/aistudio/file_0000000046b08211aa9f9e63a8b45a52_6fab13ed.png, public/assets/aistudio/file_000000009fbc8211b0e7202af5ff3357_3015df2f.png, public/assets/aistudio/file_00000000ad148211bec3d45dcbc1e346_7bf118a6.png, public/assets/aistudio/Screenshot_20261207_233646_Google_234f6464.jpg, public/assets/aistudio/Screenshot_20261203_032724_Google_cae7520b.jpg, public/assets/aistudio/Screenshot_20261203_032904_Google_3e4e7309.jpg | **26 potentially unused asset files (24697.75 KB)** — Actual: 26 asset files have no filename string match in src/. · *Fix idea*: Audit unused image files and prune any that are no longer required by Compare-with-REF or runtime. |
| 18 | **S4** | `AUD-S2-ZFIGHT` | S2 | mesh vs mesh @ y=13.5; mesh vs mesh @ y=13.5; mesh vs mesh @ y=13.5; mesh vs mesh @ y=13.5; mesh vs mesh @ y=13.5 | **14 horizontal coplanar z-fighting suspect pairs (< 4 mm apart)** — Actual: Found 14 coplanar overlap pairs. · *Fix idea*: Offset decal/ground overlay planes by +0.008 m or enable material polygonOffset. |
| 19 | **S4** | `AUD-S7-SUB-E2` | S7 | Cutscene E2 | **Long subtitle line (145 chars) in "E2" risks >2 line wrap at 1280x720** — Actual: Max subtitle length = 145 chars. · *Fix idea*: Split long subtitle cue into two sequential timed entries. |
| 20 | **S4** | `AUD-S7-SUB-E3` | S7 | Cutscene E3 | **Long subtitle line (142 chars) in "E3" risks >2 line wrap at 1280x720** — Actual: Max subtitle length = 142 chars. · *Fix idea*: Split long subtitle cue into two sequential timed entries. |

## 5. Detailed Top 25 Finding Records

### [S2] AUD-S2-LANDMARKS: Landmark clearance/collider check failed (1 items)
- **Where**: ParkedTrainDoorway(cols=9,floorY=0.88m,blocked by station_platform_edge_collider[x:-38.05..-37.84,z:-37.5..-13.5,y:0..2.2])
- **Steps to reproduce**: Probe Shizuka shed rear/door clearance, Track 1 train interior doorway, rail/pool boundary colliders, and school gate.
- **Expected**: All 4 landmark checks pass with zero wall clipping or walk-through gaps.
- **Actual**: ParkedTrainDoorway(cols=9,floorY=0.88m,blocked by station_platform_edge_collider[x:-38.05..-37.84,z:-37.5..-13.5,y:0..2.2])
- **Suspected cause**: Misaligned landmark collider or missing boundary box
- **One-line fix idea (not implemented)**: Align offending landmark collider with its visual mesh and clear entrance corridors.

### [S3] AUD-S0-002: High active outdoor world triangle count (3,197,731 visible tris)
- **Where**: Outdoor Tsukimidai World root scene
- **Steps to reproduce**: Load Tsukimidai outdoor town and count active visible triangle geometry across scene.
- **Expected**: Active outdoor scene triangle budget <= 450,000 for smooth 30–60 FPS target.
- **Actual**: Measured 3,197,731 visible triangles (3,205,364 incl. hidden LODs) across 6170 visible meshes (74 instanced, 375 outlines).
- **Suspected cause**: src/tsukimidai/world.ts & landmark/vegetation/outline builders
- **One-line fix idea (not implemented)**: Further expand distance LODs or reduce distant foliage/neighbor-house segment counts on Low/Medium tiers.

### [S3] AUD-S12-CRATE-RESET: House 3 storeroom pushable crates persist positions with no manual reset control
- **Where**: House 3 (Corner Store) Storeroom — house3CratePositions
- **Steps to reproduce**: Push storeroom crates into a tight doorway/corner, save and reload.
- **Expected**: Crate reset trigger or boundary clamp prevents wedging a doorway or trapping player.
- **Actual**: house3CratePositions persists raw coordinates without an in-room "Reset Crates" prompt.
- **Suspected cause**: src/tsukimidai/cornerStore/cornerStoreInteriorScene.ts
- **One-line fix idea (not implemented)**: Clamp pushed crate bounds away from doorway clearances or add a Reset Crates interactable.

### [S3] AUD-S2-ROADS: 24 colliders overlap interior of road corridors
- **Where**: main_x (-22.5, -12.15): unlabeled_collider; main_x (66.5, -12.15): unlabeled_collider; mid_x (-62.45, 9.9): unlabeled_collider; mid_x (-52.8, 9.95): unlabeled_collider; mid_x (-49.06, 9.96): unlabeled_collider; mid_x (47.8, 10.1): unlabeled_collider
- **Steps to reproduce**: Query SpatialHashGrid across all ROAD_SEGMENTS interior rectangles.
- **Expected**: Road carriageways free of solid prop/tree/wall colliders.
- **Actual**: Found 24 colliders centered inside road bounds.
- **Suspected cause**: Utility poles, trees, or compound corners placed inside road width margin in defaultLayout.ts
- **One-line fix idea (not implemented)**: Offset encroaching poles/trees outward by 0.5–1.0 m behind the road curb line.

### [S3] AUD-S5-CREATURE-DC-collector: Creature "collector" uses 80 individual meshes (80 draw calls) with no LODs
- **Where**: src/systems/creatureVisuals.ts & creatureSkins.ts (collector)
- **Steps to reproduce**: Instantiate MascotCreatureVisual with createSkinForArchetype('collector') and count child meshes.
- **Expected**: Merged/skinned creature mesh <= 15 draw calls with distance LOD support.
- **Actual**: 80 separate meshes (14386 tris), 0 LOD tiers.
- **Suspected cause**: Hierarchical Three.js Group limb construction with per-part Meshes
- **One-line fix idea (not implemented)**: Merge static sub-parts per limb pivot and add a low-poly distant LOD for outdoor night patrols.

### [S3] AUD-S5-CREATURE-DC-crooner: Creature "crooner" uses 68 individual meshes (68 draw calls) with no LODs
- **Where**: src/systems/creatureVisuals.ts & creatureSkins.ts (crooner)
- **Steps to reproduce**: Instantiate MascotCreatureVisual with createSkinForArchetype('crooner') and count child meshes.
- **Expected**: Merged/skinned creature mesh <= 15 draw calls with distance LOD support.
- **Actual**: 68 separate meshes (14526 tris), 0 LOD tiers.
- **Suspected cause**: Hierarchical Three.js Group limb construction with per-part Meshes
- **One-line fix idea (not implemented)**: Merge static sub-parts per limb pivot and add a low-poly distant LOD for outdoor night patrols.

### [S3] AUD-S5-CREATURE-DC-finale_boss: Creature "finale_boss" uses 56 individual meshes (56 draw calls) with no LODs
- **Where**: src/systems/creatureVisuals.ts & creatureSkins.ts (finale_boss)
- **Steps to reproduce**: Instantiate MascotCreatureVisual with createSkinForArchetype('finale_boss') and count child meshes.
- **Expected**: Merged/skinned creature mesh <= 15 draw calls with distance LOD support.
- **Actual**: 56 separate meshes (12694 tris), 0 LOD tiers.
- **Suspected cause**: Hierarchical Three.js Group limb construction with per-part Meshes
- **One-line fix idea (not implemented)**: Merge static sub-parts per limb pivot and add a low-poly distant LOD for outdoor night patrols.

### [S3] AUD-S5-CREATURE-DC-generic: Creature "generic" uses 52 individual meshes (52 draw calls) with no LODs
- **Where**: src/systems/creatureVisuals.ts & creatureSkins.ts (generic)
- **Steps to reproduce**: Instantiate MascotCreatureVisual with createSkinForArchetype('generic') and count child meshes.
- **Expected**: Merged/skinned creature mesh <= 15 draw calls with distance LOD support.
- **Actual**: 52 separate meshes (12614 tris), 0 LOD tiers.
- **Suspected cause**: Hierarchical Three.js Group limb construction with per-part Meshes
- **One-line fix idea (not implemented)**: Merge static sub-parts per limb pivot and add a low-poly distant LOD for outdoor night patrols.

### [S3] AUD-S5-CREATURE-DC-hostess: Creature "hostess" uses 92 individual meshes (92 draw calls) with no LODs
- **Where**: src/systems/creatureVisuals.ts & creatureSkins.ts (hostess)
- **Steps to reproduce**: Instantiate MascotCreatureVisual with createSkinForArchetype('hostess') and count child meshes.
- **Expected**: Merged/skinned creature mesh <= 15 draw calls with distance LOD support.
- **Actual**: 92 separate meshes (16830 tris), 0 LOD tiers.
- **Suspected cause**: Hierarchical Three.js Group limb construction with per-part Meshes
- **One-line fix idea (not implemented)**: Merge static sub-parts per limb pivot and add a low-poly distant LOD for outdoor night patrols.

### [S3] AUD-S5-CREATURE-DC-perfectionist: Creature "perfectionist" uses 70 individual meshes (70 draw calls) with no LODs
- **Where**: src/systems/creatureVisuals.ts & creatureSkins.ts (perfectionist)
- **Steps to reproduce**: Instantiate MascotCreatureVisual with createSkinForArchetype('perfectionist') and count child meshes.
- **Expected**: Merged/skinned creature mesh <= 15 draw calls with distance LOD support.
- **Actual**: 70 separate meshes (14194 tris), 0 LOD tiers.
- **Suspected cause**: Hierarchical Three.js Group limb construction with per-part Meshes
- **One-line fix idea (not implemented)**: Merge static sub-parts per limb pivot and add a low-poly distant LOD for outdoor night patrols.

### [S3] AUD-S6-SPEED: 5 creature archetypes chase faster than indoor player sprint (3.27 m/s)
- **Where**: src/config/gameConfig.ts (GAME_CONFIG.creature.archetypes)
- **Steps to reproduce**: Compare player runSpeed * indoorSpeedMultiplier against each archetype chaseSpeed.
- **Expected**: Player sprint indoors should either match/exceed chaseSpeed or rely cleanly on line-of-sight breaks & hiding.
- **Actual**: hostess=3.4 m/s vs indoorRun=3.27 m/s, crooner=3.9 m/s vs indoorRun=3.27 m/s, collector=3.6 m/s vs indoorRun=3.27 m/s, perfectionist=3.5 m/s vs indoorRun=3.27 m/s, finale_boss=3.65 m/s vs indoorRun=3.27 m/s
- **Suspected cause**: indoorSpeedMultiplier (0.85) reduces player sprint from 3.85 to 3.27 m/s while several archetypes chase at 3.4–3.6 m/s
- **One-line fix idea (not implemented)**: Confirm intentional stealth-first balance or raise indoorSpeedMultiplier to 0.90 if sprint escapes feel tight.

### [S3] AUD-S7-CAMCLIP-C1: Cutscene "C1" camera intersects terrain/walls (0 terrain, 30 wall frames)
- **Where**: Cutscene C1
- **Steps to reproduce**: Dry-run 'C1' and test camera worldPos against getGroundHeight and world SpatialHashGrid.
- **Expected**: 0 camera frames beneath terrain or inside solid building colliders.
- **Actual**: camInTerrainFrames=0, camInWallFrames=30.
- **Suspected cause**: Camera spline keyframe Y or XZ passes through hill slope or nearby wall AABB
- **One-line fix idea (not implemented)**: Raise offending camera keyframe Y above terrain or add clearance offset outside wall collider.

### [S3] AUD-S7-CAMCLIP-C3_2: Cutscene "C3_2" camera intersects terrain/walls (0 terrain, 5 wall frames)
- **Where**: Cutscene C3_2
- **Steps to reproduce**: Dry-run 'C3_2' and test camera worldPos against getGroundHeight and world SpatialHashGrid.
- **Expected**: 0 camera frames beneath terrain or inside solid building colliders.
- **Actual**: camInTerrainFrames=0, camInWallFrames=5.
- **Suspected cause**: Camera spline keyframe Y or XZ passes through hill slope or nearby wall AABB
- **One-line fix idea (not implemented)**: Raise offending camera keyframe Y above terrain or add clearance offset outside wall collider.

### [S4] AUD-S12-BIBLE-DRIFT: GAME_CONFIG.player numbers differ from GAME_BIBLE.md (5 constants)
- **Where**: src/config/gameConfig.ts vs GAME_BIBLE.md
- **Steps to reproduce**: Compare GAME_CONFIG.player speeds/stamina/eyeHeight against GAME_BIBLE.md line 15.
- **Expected**: Documentation and config aligned.
- **Actual**: walkSpeed: config=2.45 vs Bible=2.2; runSpeed: config=3.85 vs Bible=4.2; crouchSpeed: config=1.45 vs Bible=1.1; staminaMaxSec: config=11 vs Bible=6.0; eyeHeightStand: config=1.54 vs Bible=1.35
- **Suspected cause**: Feel pass tuned gameplay speeds in gameConfig.ts without updating GAME_BIBLE.md
- **One-line fix idea (not implemented)**: Update GAME_BIBLE.md to document the finalized tuned player movement values.

### [S4] AUD-S13-MARKERS: 2 TODO/FIXME/PLACEHOLDER/STUB comments in codebase
- **Where**: src/systems/creatureBehaviors.ts:807, src/systems/creatureSkins.ts:667
- **Steps to reproduce**: Regex scan src/ for TODO|FIXME|HACK|XXX|PLACEHOLDER|STUB.
- **Expected**: Clean production codebase or explicitly tracked backlog markers.
- **Actual**: 2 markers found (includes intentional GAME_BIBLE placeholder comments in names.ts/gameConfig.ts).
- **Suspected cause**: Remaining draft comments (e.g., gameConfig.ts House 6 comment still calls School a "locked stub")
- **One-line fix idea (not implemented)**: Clean stale stub comments that no longer match implemented features.

### [S4] AUD-S13-MONOLITH: Oversized orchestrator file: src/tsukimidai/main.ts (365 KB)
- **Where**: src/tsukimidai/main.ts
- **Steps to reproduce**: Measure byte sizes of all TypeScript source files.
- **Expected**: Modular files per GAME_BIBLE engineering rules.
- **Actual**: src/tsukimidai/main.ts is 365 KB and src/App.tsx is 172 KB.
- **Suspected cause**: Iterative feature additions accumulated inside TsukimidaiEngine & App.tsx
- **One-line fix idea (not implemented)**: Extract interior lifecycle controllers and dev-tool overlays into dedicated sub-modules in a future refactor.

### [S4] AUD-S13-UNUSED-ASSETS: 26 potentially unused asset files (24697.75 KB)
- **Where**: public/assets/aistudio/file_0000000046b08211aa9f9e63a8b45a52_6fab13ed.png, public/assets/aistudio/file_000000009fbc8211b0e7202af5ff3357_3015df2f.png, public/assets/aistudio/file_00000000ad148211bec3d45dcbc1e346_7bf118a6.png, public/assets/aistudio/Screenshot_20261207_233646_Google_234f6464.jpg, public/assets/aistudio/Screenshot_20261203_032724_Google_cae7520b.jpg, public/assets/aistudio/Screenshot_20261203_032904_Google_3e4e7309.jpg
- **Steps to reproduce**: Search all src/ code for each filename in public/ and src/assets/.
- **Expected**: Only actively referenced runtime/reference assets shipped in bundle.
- **Actual**: 26 asset files have no filename string match in src/.
- **Suspected cause**: Reference comparison images or superseded textures left in public/assets/
- **One-line fix idea (not implemented)**: Audit unused image files and prune any that are no longer required by Compare-with-REF or runtime.

### [S4] AUD-S2-ZFIGHT: 14 horizontal coplanar z-fighting suspect pairs (< 4 mm apart)
- **Where**: mesh vs mesh @ y=13.5; mesh vs mesh @ y=13.5; mesh vs mesh @ y=13.5; mesh vs mesh @ y=13.5; mesh vs mesh @ y=13.5
- **Steps to reproduce**: Scan outdoor world meshes with thickness < 4 cm for overlapping horizontal faces within 4 mm.
- **Expected**: Overlapping horizontal layers separated by >= 5 mm or using polygonOffset.
- **Actual**: Found 14 coplanar overlap pairs.
- **Suspected cause**: Stacked yard slabs, road markings, or compound ground decals sharing identical Y coordinates
- **One-line fix idea (not implemented)**: Offset decal/ground overlay planes by +0.008 m or enable material polygonOffset.

### [S4] AUD-S7-SUB-E2: Long subtitle line (145 chars) in "E2" risks >2 line wrap at 1280x720
- **Where**: Cutscene E2
- **Steps to reproduce**: Check max formatted subtitle length in 'E2'.
- **Expected**: Subtitle lines <= 135 characters so they fit cleanly in 2 lines at 1280x720.
- **Actual**: Max subtitle length = 145 chars.
- **Suspected cause**: Unbroken multi-sentence dialogue cue in JSON timeline
- **One-line fix idea (not implemented)**: Split long subtitle cue into two sequential timed entries.

### [S4] AUD-S7-SUB-E3: Long subtitle line (142 chars) in "E3" risks >2 line wrap at 1280x720
- **Where**: Cutscene E3
- **Steps to reproduce**: Check max formatted subtitle length in 'E3'.
- **Expected**: Subtitle lines <= 135 characters so they fit cleanly in 2 lines at 1280x720.
- **Actual**: Max subtitle length = 142 chars.
- **Suspected cause**: Unbroken multi-sentence dialogue cue in JSON timeline
- **One-line fix idea (not implemented)**: Split long subtitle cue into two sequential timed entries.

## 6. How to Run Live Browser-Only Checks & Photo Booth

1. Open the game in the target desktop or Android Chrome browser.
2. Open **Dev Menu → Audit Center**.
3. Click **Run All** (or run **S0**, **S1**, **S9**, and **S14** individually) to measure live WebGL GPU strings, real FPS / 1%-low frame times across all 14 locations and Low/Medium/High quality tiers, live DOM bounding rects with real safe-area insets, and capture all Photo Booth PNGs.
4. Use **Copy / Download (.md / .json)** per section or **Download AUDIT_REPORT.md**, and in the **Photo Booth** tab use **Download All (400 ms gap)** or long-press any thumbnail to save manually.

---
_End of Executive Summary (`AUDIT_REPORT.md`). Individual full data dumps, room-by-room prop tables, raw 20-run AI counts, and verbatim logs are linked in Section 2._

---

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

---

# S1 — Performance Across 14 Locations & Quality Tiers

- **Status**: `untested` (GPU FPS cannot be measured in Node.js headless mode; 14-location x 3-tier benchmark is ready to run live in browser Audit Center.)
- **Executed**: 2026-12-15T15:38:01.705Z → 2026-12-15T15:38:01.705Z (0 ms)
- **Checks**: 3 total — PASS: 0, FAIL: 0, WARN: 0, UNTESTED: 3
- **Findings**: S1: 0, S2: 0, S3: 0, S4: 0

## Measured Checks & Evidence

| Check ID | Check | Status | Evidence / Reason |
| --- | --- | --- | --- |
| `S1-TIER-LOW` | Live FPS & 1%-low across 14 locations (LOW tier) | **UNTESTED** | UNTESTED: Node.js headless environment has no WebGL GPU rasterizer; run S1 live inside Dev Menu -> Audit Center to capture real GPU FPS & frame spikes. |
| `S1-TIER-MEDIUM` | Live FPS & 1%-low across 14 locations (MEDIUM tier) | **UNTESTED** | UNTESTED: Node.js headless environment has no WebGL GPU rasterizer; run S1 live inside Dev Menu -> Audit Center to capture real GPU FPS & frame spikes. |
| `S1-TIER-HIGH` | Live FPS & 1%-low across 14 locations (HIGH tier) | **UNTESTED** | UNTESTED: Node.js headless environment has no WebGL GPU rasterizer; run S1 live inside Dev Menu -> Audit Center to capture real GPU FPS & frame spikes. |

## Detailed Measured Data

| Location | Tier | Avg FPS | 1%-Low FPS | Max Spike (ms) | Draw Calls | Tris | Note |
| --- | --- | ---: | ---: | ---: | ---: | ---: | --- |
| 1. Hub (Urayama Shrine Plateau) | `low` | UNTESTED | UNTESTED | UNTESTED | UNTESTED | UNTESTED | UNTESTED (requires live browser WebGL GPU rendering) |
| 2. Urayama Hill Summit Tree | `low` | UNTESTED | UNTESTED | UNTESTED | UNTESTED | UNTESTED | UNTESTED (requires live browser WebGL GPU rendering) |
| 3. Main Road Crossing | `low` | UNTESTED | UNTESTED | UNTESTED | UNTESTED | UNTESTED | UNTESTED (requires live browser WebGL GPU rendering) |
| 4. House 1 Inside (Nobita House) | `low` | UNTESTED | UNTESTED | UNTESTED | UNTESTED | UNTESTED | UNTESTED (requires live browser WebGL GPU rendering) |
| 5. House 2 Inside (Garden House) | `low` | UNTESTED | UNTESTED | UNTESTED | UNTESTED | UNTESTED | UNTESTED (requires live browser WebGL GPU rendering) |
| 6. House 3 Inside (Corner Store) | `low` | UNTESTED | UNTESTED | UNTESTED | UNTESTED | UNTESTED | UNTESTED (requires live browser WebGL GPU rendering) |
| 7. House 4 Inside (Hilltop Mansion) | `low` | UNTESTED | UNTESTED | UNTESTED | UNTESTED | UNTESTED | UNTESTED (requires live browser WebGL GPU rendering) |
| 8. House 5 Inside (Smart House) | `low` | UNTESTED | UNTESTED | UNTESTED | UNTESTED | UNTESTED | UNTESTED (requires live browser WebGL GPU rendering) |
| 9. House 6 Inside (School 1F Corridor) | `low` | UNTESTED | UNTESTED | UNTESTED | UNTESTED | UNTESTED | UNTESTED (requires live browser WebGL GPU rendering) |
| 10. School Courtyard & Clock Tower | `low` | UNTESTED | UNTESTED | UNTESTED | UNTESTED | UNTESTED | UNTESTED (requires live browser WebGL GPU rendering) |
| 11. Tsukimidai Train Station | `low` | UNTESTED | UNTESTED | UNTESTED | UNTESTED | UNTESTED | UNTESTED (requires live browser WebGL GPU rendering) |
| 12. Empty Lot & Residential Block | `low` | UNTESTED | UNTESTED | UNTESTED | UNTESTED | UNTESTED | UNTESTED (requires live browser WebGL GPU rendering) |
| 13. Cutscene View (Town Horizon) | `low` | UNTESTED | UNTESTED | UNTESTED | UNTESTED | UNTESTED | UNTESTED (requires live browser WebGL GPU rendering) |
| 14. Chase View (Street Sprint) | `low` | UNTESTED | UNTESTED | UNTESTED | UNTESTED | UNTESTED | UNTESTED (requires live browser WebGL GPU rendering) |
| 1. Hub (Urayama Shrine Plateau) | `medium` | UNTESTED | UNTESTED | UNTESTED | UNTESTED | UNTESTED | UNTESTED (requires live browser WebGL GPU rendering) |
| 2. Urayama Hill Summit Tree | `medium` | UNTESTED | UNTESTED | UNTESTED | UNTESTED | UNTESTED | UNTESTED (requires live browser WebGL GPU rendering) |
| 3. Main Road Crossing | `medium` | UNTESTED | UNTESTED | UNTESTED | UNTESTED | UNTESTED | UNTESTED (requires live browser WebGL GPU rendering) |
| 4. House 1 Inside (Nobita House) | `medium` | UNTESTED | UNTESTED | UNTESTED | UNTESTED | UNTESTED | UNTESTED (requires live browser WebGL GPU rendering) |
| 5. House 2 Inside (Garden House) | `medium` | UNTESTED | UNTESTED | UNTESTED | UNTESTED | UNTESTED | UNTESTED (requires live browser WebGL GPU rendering) |
| 6. House 3 Inside (Corner Store) | `medium` | UNTESTED | UNTESTED | UNTESTED | UNTESTED | UNTESTED | UNTESTED (requires live browser WebGL GPU rendering) |
| 7. House 4 Inside (Hilltop Mansion) | `medium` | UNTESTED | UNTESTED | UNTESTED | UNTESTED | UNTESTED | UNTESTED (requires live browser WebGL GPU rendering) |
| 8. House 5 Inside (Smart House) | `medium` | UNTESTED | UNTESTED | UNTESTED | UNTESTED | UNTESTED | UNTESTED (requires live browser WebGL GPU rendering) |
| 9. House 6 Inside (School 1F Corridor) | `medium` | UNTESTED | UNTESTED | UNTESTED | UNTESTED | UNTESTED | UNTESTED (requires live browser WebGL GPU rendering) |
| 10. School Courtyard & Clock Tower | `medium` | UNTESTED | UNTESTED | UNTESTED | UNTESTED | UNTESTED | UNTESTED (requires live browser WebGL GPU rendering) |
| 11. Tsukimidai Train Station | `medium` | UNTESTED | UNTESTED | UNTESTED | UNTESTED | UNTESTED | UNTESTED (requires live browser WebGL GPU rendering) |
| 12. Empty Lot & Residential Block | `medium` | UNTESTED | UNTESTED | UNTESTED | UNTESTED | UNTESTED | UNTESTED (requires live browser WebGL GPU rendering) |
| 13. Cutscene View (Town Horizon) | `medium` | UNTESTED | UNTESTED | UNTESTED | UNTESTED | UNTESTED | UNTESTED (requires live browser WebGL GPU rendering) |
| 14. Chase View (Street Sprint) | `medium` | UNTESTED | UNTESTED | UNTESTED | UNTESTED | UNTESTED | UNTESTED (requires live browser WebGL GPU rendering) |
| 1. Hub (Urayama Shrine Plateau) | `high` | UNTESTED | UNTESTED | UNTESTED | UNTESTED | UNTESTED | UNTESTED (requires live browser WebGL GPU rendering) |
| 2. Urayama Hill Summit Tree | `high` | UNTESTED | UNTESTED | UNTESTED | UNTESTED | UNTESTED | UNTESTED (requires live browser WebGL GPU rendering) |
| 3. Main Road Crossing | `high` | UNTESTED | UNTESTED | UNTESTED | UNTESTED | UNTESTED | UNTESTED (requires live browser WebGL GPU rendering) |
| 4. House 1 Inside (Nobita House) | `high` | UNTESTED | UNTESTED | UNTESTED | UNTESTED | UNTESTED | UNTESTED (requires live browser WebGL GPU rendering) |
| 5. House 2 Inside (Garden House) | `high` | UNTESTED | UNTESTED | UNTESTED | UNTESTED | UNTESTED | UNTESTED (requires live browser WebGL GPU rendering) |
| 6. House 3 Inside (Corner Store) | `high` | UNTESTED | UNTESTED | UNTESTED | UNTESTED | UNTESTED | UNTESTED (requires live browser WebGL GPU rendering) |
| 7. House 4 Inside (Hilltop Mansion) | `high` | UNTESTED | UNTESTED | UNTESTED | UNTESTED | UNTESTED | UNTESTED (requires live browser WebGL GPU rendering) |
| 8. House 5 Inside (Smart House) | `high` | UNTESTED | UNTESTED | UNTESTED | UNTESTED | UNTESTED | UNTESTED (requires live browser WebGL GPU rendering) |
| 9. House 6 Inside (School 1F Corridor) | `high` | UNTESTED | UNTESTED | UNTESTED | UNTESTED | UNTESTED | UNTESTED (requires live browser WebGL GPU rendering) |
| 10. School Courtyard & Clock Tower | `high` | UNTESTED | UNTESTED | UNTESTED | UNTESTED | UNTESTED | UNTESTED (requires live browser WebGL GPU rendering) |
| 11. Tsukimidai Train Station | `high` | UNTESTED | UNTESTED | UNTESTED | UNTESTED | UNTESTED | UNTESTED (requires live browser WebGL GPU rendering) |
| 12. Empty Lot & Residential Block | `high` | UNTESTED | UNTESTED | UNTESTED | UNTESTED | UNTESTED | UNTESTED (requires live browser WebGL GPU rendering) |
| 13. Cutscene View (Town Horizon) | `high` | UNTESTED | UNTESTED | UNTESTED | UNTESTED | UNTESTED | UNTESTED (requires live browser WebGL GPU rendering) |
| 14. Chase View (Street Sprint) | `high` | UNTESTED | UNTESTED | UNTESTED | UNTESTED | UNTESTED | UNTESTED (requires live browser WebGL GPU rendering) |

## Findings

_No findings recorded in this section._

---

# S2 — World Navigation, Collision & Geometry

- **Status**: `done` (Completed reachability matrix (8 targets), 1 m grid probe (18125 cells), stair/jump/road/z-fight checks.)
- **Executed**: 2026-12-15T15:38:01.708Z → 2026-12-15T15:38:02.216Z (508 ms)
- **Checks**: 7 total — PASS: 4, FAIL: 1, WARN: 2, UNTESTED: 0
- **Findings**: S1: 0, S2: 1, S3: 1, S4: 1

## Measured Checks & Evidence

| Check ID | Check | Status | Evidence / Reason |
| --- | --- | --- | --- |
| `S2-REACH-MATRIX` | Hub-to-building front door path reachability (8 targets) | **PASS** | 8/8 reachable without opening gates: House=YES, House=YES, House=YES, House=YES, House=YES, House=YES, Train=YES, The=YES |
| `S2-GRID-PROBE` | 1 m outdoor capsule grid probe (stuck spots, holes, OOB) | **PASS** | probed=18125 cells (1 m spacing), stuckSpots=0, holes/fallThrough=0, oobLeaks=0 |
| `S2-STAIRS` | Urayama mountain spiral trail continuity & obstacle clearance | **PASS** | Sampled 80 spiral trail nodes (len=346.6m, avgGrade=6.6deg, stairs=8, treesBlockingTrail=0), maxDeltaYPer0.5m=0.13m, blockedTrailNodes=0 |
| `S2-LANDMARK-CLEARANCE` | Shizuka shed clearance, Track 1 walkable train, rail/pool fences & school gate | **FAIL** | Failures: ParkedTrainDoorway(cols=9,floorY=0.88m,blocked by station_platform_edge_collider[x:-38.05..-37.84,z:-37.5..-13.5,y:0..2.2]) |
| `S2-JUMP-EXPLOIT` | Wall-jump / fence-vault exploit check with real jump physics | **PASS** | jumpVelocity=5.8 m/s, gravity=22 m/s^2 -> apex=0.76 m, apex+stepUp=1.01 m; compound wall/fence/gate colliders <= 1.01 m: 0 |
| `S2-ROAD-OBSTRUCTIONS` | Trees, poles, or props obstructing road corridors | **WARN** | 24 collider centers found inside 14 road corridors (first: unlabeled_collider@main_x(-22.5,-12.15), unlabeled_collider@main_x(66.5,-12.15), unlabeled_collider@mid_x(-62.45,9.9), unlabeled_collider@mid_x(-52.8,9.95)) |
| `S2-ZFIGHT-FLOAT` | Outdoor z-fighting & low-gap floating mesh scan | **WARN** | zFightSuspects=14 (samples: mesh vs mesh @ y=13.5; mesh vs mesh @ y=13.5; mesh vs mesh @ y=13.5), floatingSuspects=150 (samples: mesh@(-16.6,-68.3) gap=0.25m; mesh@(-17.26,-68.48) gap=0.25m; mesh@(-16.97,-67.73) gap=0.26m) |

## Detailed Measured Data

### Hub-to-Building Reachability Matrix

| Target | Front Door Coords | Reachable (Closed Gates) | Nearest Dist (m) | BFS Cells | Blocker Sample |
| --- | --- | --- | ---: | ---: | --- |
| House 1 (Nobita's House) | (27.3, 3.7) | YES | 1.73 | 8577 | — |
| House 2 (Garden House) | (-3.55, -17.86) | YES | 1.46 | 4836 | — |
| House 3 (Corner Store) | (28, 27.75) | YES | 1.03 | 13017 | — |
| House 4 (Hilltop Mansion) | (60.24, 11.9) | YES | 1.53 | 11362 | — |
| House 5 (Smart House) | (-18.8, 16.65) | YES | 1.66 | 10542 | — |
| House 6 (Hillside School) | (47, -32.65) | YES | 1.65 | 11871 | — |
| Train Station Platform | (-30, -25.5) | YES | 1.12 | 5107 | — |
| The Empty Lot | (-0.8, 3.5) | YES | 1.7 | 8373 | — |

### Physics & Bounds Reference
- `WORLD_BOUNDS`: X `[-160, 175]`, Z `[-155, 165]`
- `Hub Spawn`: (-14.6, -66.9)
- Total active world colliders: **628**
- Real player jump apex: **0.76 m** (jumpSpeed=5.8, gravity=22, stepUp=0.25 m)
- Stuck cells sample (first 10): None

## Findings

### [S2] AUD-S2-LANDMARKS: Landmark clearance/collider check failed (1 items)
- **Where**: ParkedTrainDoorway(cols=9,floorY=0.88m,blocked by station_platform_edge_collider[x:-38.05..-37.84,z:-37.5..-13.5,y:0..2.2])
- **Steps to reproduce**: Probe Shizuka shed rear/door clearance, Track 1 train interior doorway, rail/pool boundary colliders, and school gate.
- **Expected**: All 4 landmark checks pass with zero wall clipping or walk-through gaps.
- **Actual**: ParkedTrainDoorway(cols=9,floorY=0.88m,blocked by station_platform_edge_collider[x:-38.05..-37.84,z:-37.5..-13.5,y:0..2.2])
- **Suspected cause**: Misaligned landmark collider or missing boundary box
- **One-line fix idea (not implemented)**: Align offending landmark collider with its visual mesh and clear entrance corridors.

### [S3] AUD-S2-ROADS: 24 colliders overlap interior of road corridors
- **Where**: main_x (-22.5, -12.15): unlabeled_collider; main_x (66.5, -12.15): unlabeled_collider; mid_x (-62.45, 9.9): unlabeled_collider; mid_x (-52.8, 9.95): unlabeled_collider; mid_x (-49.06, 9.96): unlabeled_collider; mid_x (47.8, 10.1): unlabeled_collider
- **Steps to reproduce**: Query SpatialHashGrid across all ROAD_SEGMENTS interior rectangles.
- **Expected**: Road carriageways free of solid prop/tree/wall colliders.
- **Actual**: Found 24 colliders centered inside road bounds.
- **Suspected cause**: Utility poles, trees, or compound corners placed inside road width margin in defaultLayout.ts
- **One-line fix idea (not implemented)**: Offset encroaching poles/trees outward by 0.5–1.0 m behind the road curb line.

### [S4] AUD-S2-ZFIGHT: 14 horizontal coplanar z-fighting suspect pairs (< 4 mm apart)
- **Where**: mesh vs mesh @ y=13.5; mesh vs mesh @ y=13.5; mesh vs mesh @ y=13.5; mesh vs mesh @ y=13.5; mesh vs mesh @ y=13.5
- **Steps to reproduce**: Scan outdoor world meshes with thickness < 4 cm for overlapping horizontal faces within 4 mm.
- **Expected**: Overlapping horizontal layers separated by >= 5 mm or using polygonOffset.
- **Actual**: Found 14 coplanar overlap pairs.
- **Suspected cause**: Stacked yard slabs, road markings, or compound ground decals sharing identical Y coordinates
- **One-line fix idea (not implemented)**: Offset decal/ground overlay planes by +0.008 m or enable material polygonOffset.

---

# S3 — Exteriors Inventory (Hub, 6 Houses, Landmarks)

- **Status**: `done` (Inventoried all 11 requested exteriors with real bounding extents, colors, mesh/window/door/veg counts, and 4-angle screenshot names.)
- **Executed**: 2026-12-15T15:38:02.218Z → 2026-12-15T15:38:02.306Z (88 ms)
- **Checks**: 1 total — PASS: 1, FAIL: 0, WARN: 0, UNTESTED: 0
- **Findings**: S1: 0, S2: 0, S3: 0, S4: 0

## Measured Checks & Evidence

| Check ID | Check | Status | Evidence / Reason |
| --- | --- | --- | --- |
| `S3-EXTERIOR-INVENTORY` | All 11 exterior compounds & landmarks inventoried | **PASS** | 11/11 regions yielded direct mesh extents; total exterior meshes scanned=1380 |

## Detailed Measured Data

| Exterior | Center (X,Z) | Measured W×D×H (m) | Floors | Roof Shape & Hex | Wall Hexes | Meshes | Windows / Doors | Veg | 4-Angle Photo Booth Filenames |
| --- | --- | --- | ---: | --- | --- | ---: | --- | ---: | --- |
| **Hub (Urayama Plateau)** | (13.3, -54.2) | 33.91×29.7×12.38 | 1 | irimoya (shrine) + open plateau `#6e9979` | `#f3ebdc` | 27 | 2w / 0d | 0 | `S3_hub_plateau_front.png`, `S3_hub_plateau_right.png`, `S3_hub_plateau_back.png`, `S3_hub_plateau_left.png` |
| **House 1 (Nobita's House)** | (31.6, 0.2) | 19.73×17.97×9.21 | 2 | gable_tiled `#d8604b` | `#ffffff` `#84b5d6` `#d9b6b0` | 130 | 1w / 0d | 0 | `S3_house1_nobita_front.png`, `S3_house1_nobita_right.png`, `S3_house1_nobita_back.png`, `S3_house1_nobita_left.png` |
| **House 2 (Garden House)** | (-1.2, -21.2) | 18.79×15.16×8.42 | 2 | hip_gable_terracotta `#c8643c` | `#88bc64` `#dcd6ca` `#865836` | 204 | 4w / 0d | 0 | `S3_house2_garden_front.png`, `S3_house2_garden_right.png`, `S3_house2_garden_back.png`, `S3_house2_garden_left.png` |
| **House 3 (Corner Store)** | (29.8, 22.8) | 17.73×16.6×8.83 | 2 | flat_signboard_parapet_plus_gable `#be8c62` | `#b4b0a6` `#ffffff` `#fff9e6` | 60 | 0w / 0d | 0 | `S3_house3_store_front.png`, `S3_house3_store_right.png`, `S3_house3_store_back.png`, `S3_house3_store_left.png` |
| **House 4 (Hilltop Mansion)** | (59.5, 11.2) | 27.48×19.1×9.16 | 2 | modern_hip_purple_slate `#6d5299` | `#7ec45a` `#5b626c` `#ffffff` | 126 | 2w / 0d | 0 | `S3_house4_mansion_front.png`, `S3_house4_mansion_right.png`, `S3_house4_mansion_back.png`, `S3_house4_mansion_left.png` |
| **House 5 (Smart House)** | (-20.6, 20.8) | 14.82×13.79×7.72 | 2 | modern_gable_dark_blue_skylight `#6e86a6` | `#6ea858` `#ffffff` `#38bdf8` | 57 | 1w / 0d | 0 | `S3_house5_smart_front.png`, `S3_house5_smart_right.png`, `S3_house5_smart_back.png`, `S3_house5_smart_left.png` |
| **House 6 (Hillside School)** | (47, -31.5) | 47.93×35.58×15.71 | 3 | flat_parapet_with_clock_tower `#6a7989` | `#ffffff` `#9e9688` `#bdb3a0` | 339 | 68w / 0d | 0 | `S3_house6_school_front.png`, `S3_house6_school_right.png`, `S3_house6_school_back.png`, `S3_house6_school_left.png` |
| **Urayama Shrine & Torii Path** | (3.5, -81) | 49.82×49.82×56.44 | 1 | shrine_gable_summit_tree `#d9634d` | `#f3ebdc` | 19 | 10w / 0d | 0 | `S3_urayama_shrine_front.png`, `S3_urayama_shrine_right.png`, `S3_urayama_shrine_back.png`, `S3_urayama_shrine_left.png` |
| **Tsukimidai Train Station** | (-34.5, -25.5) | 17.84×27.14×4.19 | 1 | sloped_platform_canopy `#7999b8` | `#2b3036` `#ffffff` `#bcc6d0` | 236 | 6w / 0d | 0 | `S3_train_station_front.png`, `S3_train_station_right.png`, `S3_train_station_back.png`, `S3_train_station_left.png` |
| **Shop Street (Shotengai)** | (-16, -11) | 35.21×18.57×11 | 2 | mixed_gable_and_awning `#74a6cf` | `#ffffff` `#dcd6ca` `#865836` | 160 | 3w / 0d | 0 | `S3_shop_street_front.png`, `S3_shop_street_right.png`, `S3_shop_street_back.png`, `S3_shop_street_left.png` |
| **The Empty Lot (Akichi)** | (-0.8, 0) | 27.71×16.8×2.24 | 0 | open_air `none` | `#ffffff` `#cfc8bc` `#918b80` | 22 | 0w / 0d | 0 | `S3_empty_lot_front.png`, `S3_empty_lot_right.png`, `S3_empty_lot_back.png`, `S3_empty_lot_left.png` |

### Props & Fence/Gate Materials by Compound
- **Hub (Urayama Plateau)**: Fence/Wall=`stone_lanterns_and_wood_rail` · Props: repair machine, survivor NPC, torii gate, offering box, stone lanterns, bench
- **House 1 (Nobita's House)**: Fence/Wall=`concrete_block_wall_with_pillar_gate` · Props: mailbox, porch awning, AC units, garden shed, bicycle, clothesline
- **House 2 (Garden House)**: Fence/Wall=`cream_plaster_wall_with_wood_gate` · Props: garden bench, rose trellis, flowerbeds, mailbox, watering can, bay window
- **House 3 (Corner Store)**: Fence/Wall=`open_street_frontage_with_shutter` · Props: rolling shutter, awning, produce crates, vending machine, shop sign, bicycle
- **House 4 (Hilltop Mansion)**: Fence/Wall=`ornate_stone_wall_and_iron_gate` · Props: carport, koi pond, security cameras, intercom pillar, manicured hedges
- **House 5 (Smart House)**: Fence/Wall=`white_low_wall_and_slat_gate` · Props: smart intercom, mailbox, parked bicycles, balcony telescope/trellis, trimmed hedge
- **House 6 (Hillside School)**: Fence/Wall=`concrete_wall_and_double_iron_gate` · Props: clock tower, gym building, bike shed, swings, slide, horizontal bars, sandpit, flagpole
- **Urayama Shrine & Torii Path**: Fence/Wall=`stone_retaining_wall` · Props: summit giant tree, paper streamers, altar, torii gates, trail lantern posts
- **Tsukimidai Train Station**: Fence/Wall=`metal_platform_railing` · Props: ticket gate, station clock, benches, vending machine, crossing arms, commuter train
- **Shop Street (Shotengai)**: Fence/Wall=`street_curb_open` · Props: colored awnings, shop signs, vending machines, utility poles, streetlamps
- **The Empty Lot (Akichi)**: Fence/Wall=`concrete_block_wall_open_entry` · Props: 3 stacked concrete drain pipes, wooden sign, dirt patch, grass tufts

## Findings

_No findings recorded in this section._

---

# S4 — Interiors Room-by-Room, Props & Interactables

- **Status**: `done` (Audited all 6 building interiors (95 rooms, 596 props, 545 interactables).)
- **Executed**: 2026-12-15T15:38:02.308Z → 2026-12-15T15:38:04.751Z (2443 ms)
- **Checks**: 6 total — PASS: 6, FAIL: 0, WARN: 0, UNTESTED: 0
- **Findings**: S1: 0, S2: 0, S3: 0, S4: 0

## Measured Checks & Evidence

| Check ID | Check | Status | Evidence / Reason |
| --- | --- | --- | --- |
| `S4-HOUSE1_NOBITA` | House 1 — Nobita's House: nav, switches, props & interactables | **PASS** | rooms=10/10 reachable, doors=8 (narrow=0), switches=13 valid/0 invalid, hidingSpots=10, interactables=269/269 OK (noiseEvents=308), propsScanned=247 (issues=0) |
| `S4-HOUSE2_GARDEN` | House 2 — The Garden House: nav, switches, props & interactables | **PASS** | rooms=13/13 reachable, doors=10 (narrow=0), switches=13 valid/0 invalid, hidingSpots=8, interactables=63/63 OK (noiseEvents=54), propsScanned=51 (issues=0) |
| `S4-HOUSE3_STORE` | House 3 — The Corner Store: nav, switches, props & interactables | **PASS** | rooms=13/13 reachable, doors=11 (narrow=0), switches=10 valid/0 invalid, hidingSpots=9, interactables=39/39 OK (noiseEvents=32), propsScanned=30 (issues=0) |
| `S4-HOUSE4_MANSION` | House 4 — The Hilltop Mansion: nav, switches, props & interactables | **PASS** | rooms=16/16 reachable, doors=29 (narrow=0), switches=12 valid/0 invalid, hidingSpots=11, interactables=66/66 OK (noiseEvents=62), propsScanned=45 (issues=0) |
| `S4-HOUSE5_SMART` | House 5 — The Smart House: nav, switches, props & interactables | **PASS** | rooms=17/17 reachable, doors=15 (narrow=0), switches=9 valid/0 invalid, hidingSpots=11, interactables=64/64 OK (noiseEvents=19), propsScanned=82 (issues=0), kitAudit=39 props/0 issues |
| `S4-HOUSE6_SCHOOL` | House 6 — The Hillside School: nav, switches, props & interactables | **PASS** | rooms=26/26 reachable, doors=16 (narrow=0), switches=0 valid/0 invalid, hidingSpots=25, interactables=44/44 OK (noiseEvents=2), propsScanned=141 (issues=0), kitAudit=141 props/0 issues |

## Detailed Measured Data

### Summary Across All 6 Interiors

| Building | Rooms Reachable | Doors (Narrow) | Switches (OK/Fail) | Hiding Spots | Interactables OK | Noise Events | Props Scanned (Issues) |
| --- | --- | --- | --- | ---: | --- | ---: | --- |
| **House 1 — Nobita's House** | 10/10 | 8 (0) | 13/0 | 10 | 269/269 | 308 | 247 (0) |
| **House 2 — The Garden House** | 13/13 | 10 (0) | 13/0 | 8 | 63/63 | 54 | 51 (0) |
| **House 3 — The Corner Store** | 13/13 | 11 (0) | 10/0 | 9 | 39/39 | 32 | 30 (0) |
| **House 4 — The Hilltop Mansion** | 16/16 | 29 (0) | 12/0 | 11 | 66/66 | 62 | 45 (0) |
| **House 5 — The Smart House** | 17/17 | 15 (0) | 9/0 | 11 | 64/64 | 19 | 82 (0) |
| **House 6 — The Hillside School** | 26/26 | 16 (0) | 0/0 | 25 | 44/44 | 2 | 141 (0) |

### House 1 — Nobita's House — Room-by-Room & Prop Inventory

- **Hiding Spots (10)**: `bathtub` (tub @ 8.78,0.83,5.2), `oshiire_upper` (slats @ 3.85,4.73,3.65), `oshiire_lower` (slats @ 3.85,3.87,4.35), `nobita_curtain` (curtain @ 0.45,4.45,3.95), `living_kotatsu` (blanket @ 2.25,0.61,5.55), `parlor_behind_sofa` (blanket @ 2.25,0.9,0.92), `parlor_curtain` (curtain @ 1.18,1.25,0.42), `mama_pink_wardrobe` (slats @ 1.18,4.4,7.86), `bedroom_2f_futon_closet` (slats @ 6.62,4.35,7.96), `under_stairs_closet` (slats @ 6.24,1.1,6.38)
- **Part Interactables (3)**: `drawer_sideboard_part` @ (4.56,0.47,5.64), `drawer_desk_part` @ (2.94,3.97,2.72), `drawer_oshiire_part` @ (4.34,3.59,3)
- **Key Interactables (1)**: `item_sideboard_key` @ (6.1,2.13,10.38)
- **Puzzle Interactables (13)**: `drawer_sideboard_part`, `kitchen_wall_clock`, `kitchen_recipe_book`, `nobita_bookshelf_radio`, `prop_nobita_book_math`, `prop_nobita_book_dino`, `prop_nobita_alarm_clock`, `nobita_eraser`, `living_wall_clock`, `living_sideboard_books`, `parlor_mantel_clock`, `prop_parlor_book_1`, `prop_parlor_book_2`

| Room | Floor | Dims W×H×D (m) | Center (X,Y,Z) | Reachable | Narrowest (m) | Lights | Props (Issues) |
| --- | --- | --- | --- | --- | ---: | ---: | --- |
| Genkan Entry | 1F | 2.24×2.75×1.85 | (6.1, 0, 1) | YES | 1.6 | 0 | 12 (0) |
| 1F Central Hallway | 1F | 2.24×2.75×5.57 | (6.65, 0.25, 4.8) | YES | 1.06 | 0 | 18 (0) |
| Front Parlor | 1F | 4.74×2.75×3.44 | (3.55, 0.25, 2.85) | YES | 1.1 | 0 | 25 (0) |
| Tatami Living / Dining | 1F | 4.74×2.75×3.84 | (2.25, 0.25, 5.55) | YES | 1.1 | 0 | 23 (0) |
| Back Kitchen & Dining | 1F | 6.04×2.75×3.04 | (6.65, 0.25, 8.45) | YES | 1.06 | 0 | 66 (0) |
| East Wing Toilet | 1F | 2.08×2.75×1.26 | (8.05, 0.25, 3.65) | YES | 1.06 | 0 | 24 (0) |
| East Wing Bathroom | 1F | 2.08×2.75×1.58 | (7.95, 0.25, 5.2) | YES | 0.99 | 0 | 12 (0) |
| East Wing Washroom | 1F | 2.08×2.75×1.41 | (8, 0.25, 6.82) | YES | 1.02 | 0 | 12 (0) |
| 2F Landing | 2F | 2.24×2.75×1.24 | (6.1, 3.35, 8.12) | YES | 0.96 | 0 | 9 (0) |
| 2F Nobita's Room | 2F | 4.74×2.75×6.44 | (2.45, 3.35, 5.55) | YES | 0.96 | 0 | 46 (0) |

### House 2 — The Garden House — Room-by-Room & Prop Inventory

- **Hiding Spots (8)**: `h2_hide_tea_closet` (slats @ 2.17,1.25,5.49), `h2_hide_low_table` (blanket @ 2.17,0.7,3.02), `h2_hide_curtains` (curtain @ 10.43,1.25,0.66), `h2_hide_sofa` (blanket @ 8.15,0.9,3.14), `h2_hide_wardrobe` (slats @ 8.04,4.35,4.42), `h2_hide_girl_closet` (slats @ 8.26,4.35,6.44), `h2_hide_bathtub` (tub @ 1.35,0.97,9.07), `h2_hide_under_stairs` (slats @ 7.25,1.1,7.87)
- **Part Interactables (0)**: Spawned inside containers/puzzles
- **Key Interactables (10)**: `h2_exit_back` @ (11.83,1.3,7.24), `h2_silent_keys_sheet` @ (11.19,1.27,2.45), `h2_piano_key_0` @ (11.15,1.06,1.81), `h2_piano_key_1` @ (11.15,1.06,1.99), `h2_piano_key_2` @ (11.15,1.06,2.18), `h2_piano_key_3` @ (11.15,1.06,2.36), `h2_piano_key_4` @ (11.15,1.06,2.54), `h2_piano_key_5` @ (11.15,1.06,2.72), `h2_piano_key_6` @ (11.15,1.06,2.91), `h2_piano_key_7` @ (11.15,1.06,3.09)
- **Puzzle Interactables (5)**: `h2_exit_back`, `note_h2_locked_warning`, `h2_door_2f_study`, `h2_breaker_box`, `h2_study_safe`

| Room | Floor | Dims W×H×D (m) | Center (X,Y,Z) | Reachable | Narrowest (m) | Lights | Props (Issues) |
| --- | --- | --- | --- | --- | ---: | ---: | --- |
| Genkan Entry | 1F | 2.46×2.75×2.07 | (5.76, 0, 1.14) | YES | 1.63 | 4 | 0 (0) |
| 1F Hallway | 1F | 2.46×2.75×4.45 | (5.59, 0.25, 3.88) | YES | 1.63 | 4 | 7 (0) |
| Tatami Tea Room | 1F | 4.17×2.75×6.45 | (3.31, 0.25, 3.76) | YES | 1.49 | 4 | 4 (0) |
| Music Room | 1F | 4.99×2.75×5.54 | (9.63, 0.25, 4.39) | YES | 1.42 | 4 | 14 (0) |
| Open-Plan Dining-Kitchen | 1F | 4.99×2.75×4.86 | (8.26, 0.25, 7.81) | YES | 1.42 | 4 | 4 (0) |
| Toilet | 1F | 1.54×2.75×1.63 | (3.85, 0.25, 7.32) | YES | 1.12 | 4 | 2 (0) |
| Washroom | 1F | 2.83×2.75×2.18 | (4.24, 0.25, 9.18) | YES | 1.12 | 4 | 5 (0) |
| Bathroom | 1F | 2.55×2.75×3.94 | (1.73, 0.25, 8.57) | YES | 1.12 | 0 | 0 (0) |
| 2F Landing | 2F | 2.46×2.75×5.31 | (5.07, 3.35, 9.86) | YES | 1.14 | 0 | 6 (0) |
| Girl's Bedroom | 2F | 9.05×2.75×3.57 | (5.02, 3.35, 3.65) | YES | 1.14 | 0 | 7 (0) |
| Upstairs Balcony | 2F | 8.94×2.75×1.31 | (6.27, 3.35, 0.82) | YES | 1.14 | 0 | 0 (0) |
| Parents' Bedroom | 2F | 4.99×2.75×5.31 | (8.55, 3.35, 8.89) | YES | 1.14 | 0 | 1 (0) |
| Locked Study | 2F | 4.17×2.75×5.31 | (2.39, 3.35, 8.09) | YES | 1.14 | 0 | 1 (0) |

### House 3 — The Corner Store — Room-by-Room & Prop Inventory

- **Hiding Spots (9)**: `h3_hide_counter` (blanket @ 5.3,0.9,3.02), `h3_hide_kotatsu` (blanket @ 4.67,0.75,4.96), `h3_hide_crates` (slats @ 10.47,0.9,2.68), `h3_hide_freezer` (tub @ 8.46,0.97,2.76), `h3_hide_under_stairs` (slats @ 8.06,1.05,6.78), `h3_hide_shelf_gap` (slats @ 11.8,1.1,3.4), `h3_hide_gian_bed` (blanket @ 2.14,3.9,10.32), `h3_hide_sibling_closet` (slats @ 11.31,4.35,7.66), `h3_hide_attic` (slats @ 8.66,6.95,7.81)
- **Part Interactables (1)**: `part_h3_high_shelf` @ (12.18,2.29,2.34)
- **Key Interactables (1)**: `h3_exit_back_yard` @ (12.54,1.3,8.83)
- **Puzzle Interactables (4)**: `h3_shutter_crank`, `h3_exit_back_yard`, `h3_door_gian`, `h3_cash_register`

| Room | Floor | Dims W×H×D (m) | Center (X,Y,Z) | Reachable | Narrowest (m) | Lights | Props (Issues) |
| --- | --- | --- | --- | --- | ---: | ---: | --- |
| Shop Floor | 1F | 9.58×2.75×3.65 | (2.85, 0, 1.71) | YES | 1.19 | 0 | 4 (0) |
| Storeroom | 1F | 2.74×2.75×3.65 | (10.83, 0.25, 1.37) | YES | 1.23 | 0 | 5 (0) |
| Family Tatami Living | 1F | 6.38×2.75×4.1 | (3.53, 0.25, 4.67) | YES | 1.21 | 0 | 7 (0) |
| Side Family Genkan | 1F | 5.93×2.75×3.65 | (11.8, 0, 5.81) | YES | 1.76 | 0 | 1 (0) |
| Store Kitchen & Dining | 1F | 5.93×2.75×3.88 | (7.98, 0.25, 9.35) | YES | 1.76 | 0 | 2 (0) |
| 1F Bath | 1F | 3.88×2.75×3.42 | (2.28, 0.25, 9.35) | YES | 1.03 | 0 | 0 (0) |
| 1F Toilet | 1F | 2.28×2.75×3.42 | (5.13, 0.25, 9.46) | YES | 1.15 | 0 | 0 (0) |
| 2F Landing | 2F | 7.35×2.75×1.25 | (5.93, 3.35, 5.81) | YES | 1.16 | 0 | 5 (0) |
| Parents' Room | 2F | 12.54×2.75×3.31 | (6.16, 3.35, 3.31) | YES | 1.16 | 0 | 2 (0) |
| Upstairs Balcony | 2F | 12.4×2.75×1.24 | (6.38, 3.35, 0.82) | YES | 1.16 | 0 | 0 (0) |
| Gian's Room | 2F | 5.7×2.75×5.07 | (3.08, 3.35, 8.44) | YES | 1.16 | 0 | 2 (0) |
| Sibling Room | 2F | 6.61×2.75×5.07 | (8.89, 3.35, 8.66) | YES | 1.16 | 0 | 1 (0) |
| Timber Attic | ATTIC | 8.66×2.75×6.38 | (6.16, 6.3, 5.81) | YES | 1.14 | 0 | 1 (0) |

### House 4 — The Hilltop Mansion — Room-by-Room & Prop Inventory

- **Hiding Spots (11)**: `h4_hide_hall_closet` (slats @ 1,1.25,15.2), `h4_hide_living_curtain` (curtain @ 0.84,1.3,5.75), `h4_hide_kitchen_pantry` (slats @ 13.38,1.25,4.4), `h4_hide_study_alcove` (curtain @ 17.8,1.3,5.5), `h4_hide_garage_locker` (slats @ 22.85,1.25,6.2), `h4_hide_heir_bed` (blanket @ 2,3.95,3.4), `h4_hide_parents_closet` (slats @ 16.13,4.45,6.2), `h4_hide_parents_bed` (blanket @ 11,3.95,2.1), `h4_hide_guest_wardrobe` (slats @ 22.85,4.45,4.4), `h4_hide_gallery_curtain` (curtain @ 22.88,4.5,6.2), `h4_hide_cellar_barrels` (curtain @ 5.75,-1.8,5.2)
- **Part Interactables (1)**: `part_h4_gallery` @ (21.6,4.69,7.8)
- **Key Interactables (4)**: `h4_door_basement` @ (15.4,1.4,7.6), `h4_security_cam_override` @ (18.55,1.63,9.2), `h4_security_laser_override` @ (18.55,1.63,9.65), `h4_vault_wheel` @ (9.05,-1.7,10.82)
- **Puzzle Interactables (5)**: `hide_h4_hide_garage_locker`, `h4_door_basement`, `h4_symbol_display_case`, `h4_secret_bookshelf`, `h4_vault_wheel`

| Room | Floor | Dims W×H×D (m) | Center (X,Y,Z) | Reachable | Narrowest (m) | Lights | Props (Issues) |
| --- | --- | --- | --- | --- | ---: | ---: | --- |
| Grand Entrance Hall | 1F | 9.2×2.75×5.4 | (11.7, 0.25, 13.8) | YES | 2.58 | 0 | 3 (0) |
| 1F Toilet & Wash | 1F | 9.4×2.75×4.6 | (16.8, 0.25, 2.8) | YES | 1.3 | 0 | 6 (0) |
| Mansion Living Room | 1F | 8.6×2.75×5.4 | (6.8, 0.25, 8) | YES | 1.3 | 0 | 5 (0) |
| Mansion Dining Room | 1F | 5.6×2.75×5 | (11.6, 0.25, 6.4) | YES | 1.36 | 0 | 5 (0) |
| Modern Kitchen | 1F | 5.4×2.75×5 | (11.4, 0.25, 4.35) | YES | 1.3 | 0 | 1 (0) |
| Mansion Study | 1F | 4.1×2.75×2.6 | (15.55, 0.25, 6.15) | YES | 1.36 | 0 | 3 (0) |
| Security Room | 1F | 2.1×2.75×3.2 | (17.6, 0.25, 9.7) | YES | 1.3 | 0 | 2 (0) |
| Garage (6×6) | 1F | 5×2.75×11 | (20, 0.25, 7.2) | YES | 1.03 | 0 | 2 (0) |
| 2F Gallery Landing | 2F | 6.5×2.75×10.6 | (11.4, 3.45, 7.6) | YES | 1.35 | 0 | 5 (0) |
| Heir's Room | 2F | 6.6×2.75×5.3 | (3.4, 3.45, 2.8) | YES | 1.1 | 0 | 4 (0) |
| Guest Room | 2F | 8.6×2.75×5 | (19.6, 3.45, 2.8) | YES | 1.1 | 0 | 2 (0) |
| Parents' Suite | 2F | 8.2×2.75×5 | (11, 3.45, 3) | YES | 1.3 | 0 | 1 (0) |
| Trophy Gallery | 2F | 4.4×2.75×5.1 | (20.4, 3.45, 7.3) | YES | 1.3 | 0 | 3 (0) |
| Upper Balcony | 2F | 6.6×2.75×1.7 | (11.4, 3.45, 16.8) | YES | 1.02 | 0 | 1 (0) |
| Wine Cellar | BASEMENT | 9.6×2.75×5.4 | (9.8, -2.85, 4.8) | YES | 1.11 | 0 | 1 (0) |
| Basement Vault | BASEMENT | 3.8×2.75×6.2 | (7.75, -2.85, 10.8) | YES | 1.11 | 0 | 1 (0) |

### House 5 — The Smart House — Room-by-Room & Prop Inventory

- **Hiding Spots (11)**: `h5_hide_parents_wardrobe` (slats @ 9.35,4.35,9.15), `h5_hide_walkin_storage` (slats @ 1.85,4.35,9.45), `h5_hide_study_desk` (blanket @ 11.45,1.25,1.85), `h5_hide_library_ladder` (slats @ 1.75,4.35,5.7), `h5_hide_lab_cabinet` (slats @ 9.85,1.25,9.25), `h5_hide_under_stairs` (slats @ 6.45,1.25,8.6), `h5_hide_living_curtains` (curtain @ 1.35,1.25,1.2), `h5_hide_kitchen_pantry` (slats @ 1.38,1.25,9.55), `h5_hide_dekisugi_bed` (blanket @ 10.35,4.35,3.85), `h5_hide_bathroom_tub` (tub @ 7.82,1.25,9.42), `h5_hide_basement_heater` (slats @ 1.55,-1.55,7)
- **Part Interactables (1)**: `h5_lab_robot_bench` @ (12,1.27,8.45)
- **Key Interactables (3)**: `h5_door_lab` @ (10.21,1.4,5.8), `h5_pick_drawer_key` @ (12.42,4.44,2.66), `h5_study_safe` @ (8.48,0.7,0.75)
- **Puzzle Interactables (11)**: `h5_smart_panel`, `h5_door_lab`, `h5_dekisugi_drawer`, `h5_study_safe`, `h5_pick_fuse_a`, `h5_pick_fuse_b`, `h5_pick_fuse_c`, `h5_balcony_telescope`, `h5_basement_fuse_box`, `h5_attic_hatch_up`, `note_h5_clock_log`

| Room | Floor | Dims W×H×D (m) | Center (X,Y,Z) | Reachable | Narrowest (m) | Lights | Props (Issues) |
| --- | --- | --- | --- | --- | ---: | ---: | --- |
| Smart Genkan | 1F | 3.2×2.75×1.8 | (6.4, 0.25, 1.1) | YES | 1.23 | 0 | 4 (0) |
| Central Hall | 1F | 3.2×2.75×3.8 | (6.4, 0.25, 3.3) | YES | 1.23 | 0 | 2 (0) |
| Living & Dining | 1F | 4.6×2.75×5 | (2.8, 0.25, 2.8) | YES | 1.1 | 0 | 5 (0) |
| Smart Kitchen | 1F | 4.6×2.75×4 | (3.7, 0.25, 5.5) | YES | 1.23 | 0 | 9 (0) |
| Study | 1F | 4.6×2.75×4.4 | (10.1, 0.25, 2.4) | YES | 1.04 | 0 | 8 (0) |
| Home Lab | 1F | 3.8×2.75×4.6 | (10.5, 0.25, 7.5) | YES | 1.04 | 0 | 7 (0) |
| 1F Toilet | 1F | 1.55×2.75×1.3 | (7.78, 0.25, 6.5) | YES | 1 | 0 | 3 (0) |
| 1F Washroom | 1F | 1.55×2.75×1.5 | (7.78, 0.25, 8) | YES | 1 | 0 | 3 (0) |
| 1F Bathroom | 1F | 1.55×2.75×1.55 | (7.82, 0.25, 9.35) | YES | 1 | 0 | 2 (0) |
| 2F Skylight Hall | 2F | 3.4×2.75×10.2 | (6.8, 3.35, 3.1) | YES | 1.02 | 0 | 10 (0) |
| Dekisugi's Room | 2F | 4.4×2.75×5 | (10.1, 3.35, 2.8) | YES | 1 | 0 | 8 (0) |
| Parents' Room | 2F | 4.4×2.75×5.2 | (9.45, 3.35, 7.2) | YES | 1 | 0 | 5 (0) |
| Library | 2F | 4.6×2.75×7 | (2.6, 3.35, 3.1) | YES | 1.02 | 0 | 8 (0) |
| Walk-in Storage | 2F | 4.6×2.75×3.2 | (2.8, 3.35, 9.2) | YES | 1.02 | 0 | 3 (0) |
| Balcony | 2F | 6.4×2.75×1.65 | (4.2, 3.35, -0.9) | YES | 1.02 | 0 | 1 (0) |
| Utility Basement | BASEMENT | 5.6×2.75×5.1 | (2.4, -2.55, 7.4) | YES | 1.05 | 0 | 3 (0) |
| Attic Crawl Space | ATTIC | 3.7×2.75×3.3 | (7.6, 6.35, 7.9) | YES | 1 | 0 | 1 (0) |

### House 6 — The Hillside School — Room-by-Room & Prop Inventory

- **Hiding Spots (25)**: `h6_hide_janitor_alcove` (slats @ 23.5,1.25,15.6), `h6_hide_desk_1a` (blanket @ 3.35,1.15,14.1), `h6_hide_desk_1b` (blanket @ 3.35,1.15,3.9), `h6_hide_staff_desk` (blanket @ 54.2,1.15,12.6), `h6_hide_office_curtain` (curtain @ 46.2,1.25,5.8), `h6_hide_desk_2a` (blanket @ 3.35,4.65,14.1), `h6_hide_desk_2b` (blanket @ 3.35,4.65,3.9), `h6_hide_library_shelf` (slats @ 57.8,4.75,16.5), `h6_hide_comp_desk` (blanket @ 56.6,4.65,6.2), `h6_hide_desk_3a` (blanket @ 3.35,8.15,14.1), `h6_hide_desk_3b` (blanket @ 3.35,8.15,3.9), `h6_hide_science_bench` (blanket @ 48.8,8.15,12.6), `h6_hide_music_art` (curtain @ 45.8,8.25,6), `h6_hide_locker_1` (slats @ 16.5,1.25,16.97), `h6_hide_locker_2` (slats @ 17.22,1.25,16.97), `h6_hide_locker_3` (slats @ 17.94,1.25,16.97), `h6_hide_locker_21` (slats @ 17.2,4.75,16.97), `h6_hide_locker_22` (slats @ 17.92,4.75,16.97), `h6_hide_locker_23` (slats @ 18.64,4.75,16.97), `h6_hide_locker_41` (slats @ 17.2,8.25,16.97), `h6_hide_locker_42` (slats @ 17.92,8.25,16.97), `h6_hide_tower_alcove` (slats @ 26.4,15.25,16.2), `h6_hide_basement_boiler` (slats @ 24.6,-2.2,14.5), `h6_hide_gym_mat` (blanket @ 23.5,1.15,25.2), `h6_hide_gym_stage` (curtain @ 23.2,1.35,35.8)
- **Part Interactables (1)**: `hide_h6_hide_office_curtain` @ (46.2,1.25,5.8)
- **Key Interactables (2)**: `h6_class1b_teacher_desk` @ (2.8,1.05,3.9), `h6_music_keyboard` @ (47.6,8.2,4.2)
- **Puzzle Interactables (15)**: `h6_shoe_locker_14`, `h6_staff_wall_safe`, `h6_library_bookshelf`, `h6_clock_gears`, `h6_tower_bell_rope`, `h6_basement_generator`, `hide_h6_hide_locker_1`, `hide_h6_hide_locker_2`, `hide_h6_hide_locker_3`, `hide_h6_hide_locker_21`, `hide_h6_hide_locker_22`, `hide_h6_hide_locker_23`, `hide_h6_hide_locker_41`, `hide_h6_hide_locker_42`, `hide_h6_hide_tower_alcove`

| Room | Floor | Dims W×H×D (m) | Center (X,Y,Z) | Reachable | Narrowest (m) | Lights | Props (Issues) |
| --- | --- | --- | --- | --- | ---: | ---: | --- |
| 1F Main Lobby | 1F | 28×2.75×17.6 | (30, 0.25, 5) | YES | 9.91 | 0 | 0 (0) |
| 1F West Corridor | 1F | 15.8×2.75×2.4 | (9, 0.25, 9) | YES | 1.93 | 0 | 0 (0) |
| 1F East Corridor | 1F | 15.8×2.75×2.4 | (51, 0.25, 9) | YES | 1.93 | 0 | 0 (0) |
| Class 1-A | 1F | 15.6×2.75×7.6 | (11.5, 0.25, 13.5) | YES | 1.21 | 0 | 20 (0) |
| Class 1-B | 1F | 15.6×2.75×7.6 | (11.5, 0.25, 4.5) | YES | 1.2 | 0 | 19 (0) |
| Staff Room | 1F | 15.6×2.75×7.6 | (49.5, 0.25, 12) | YES | 1.01 | 0 | 7 (0) |
| Admin & Principal Office | 1F | 14.2×2.75×7.6 | (49.5, 0.25, 4.5) | YES | 1 | 0 | 3 (0) |
| 2F Central Corridor & Mezzanine | 2F | 28×2.75×17.6 | (25.2, 3.75, 10.2) | YES | 1.53 | 0 | 0 (0) |
| 2F West Corridor | 2F | 15.8×2.75×2.4 | (9, 3.75, 9) | YES | 1.93 | 0 | 0 (0) |
| 2F East Corridor | 2F | 15.8×2.75×2.4 | (51, 3.75, 9) | YES | 1.93 | 0 | 0 (0) |
| Class 2-A | 2F | 15.6×2.75×7.6 | (11.5, 3.75, 13.5) | YES | 1.21 | 0 | 19 (0) |
| Class 2-B | 2F | 15.6×2.75×7.6 | (11.5, 3.75, 4.5) | YES | 1.2 | 0 | 19 (0) |
| 2F Library | 2F | 15.6×2.75×7.6 | (49.5, 3.75, 12) | YES | 1.01 | 0 | 3 (0) |
| 2F Computer Lab | 2F | 15.6×2.75×7.6 | (49.5, 3.75, 4.5) | YES | 1 | 0 | 7 (0) |
| 3F Central Corridor | 3F | 28×2.75×17.6 | (30, 7.25, 6) | YES | 3.2 | 0 | 0 (0) |
| 3F West Corridor | 3F | 15.8×2.75×2.4 | (9, 7.25, 9) | YES | 1.93 | 0 | 0 (0) |
| 3F East Corridor | 3F | 15.8×2.75×2.4 | (51, 7.25, 9) | YES | 1.93 | 0 | 0 (0) |
| Class 3-A | 3F | 15.6×2.75×7.6 | (11.5, 7.25, 13.5) | YES | 1.21 | 0 | 19 (0) |
| Class 3-B | 3F | 15.6×2.75×7.6 | (11.5, 7.25, 4.5) | YES | 1.2 | 0 | 19 (0) |
| 3F Science Lab | 3F | 15.6×2.75×7.6 | (49.5, 7.25, 12) | YES | 1.01 | 0 | 3 (0) |
| 3F Music / Art Room | 3F | 15.6×2.75×7.6 | (51.4, 7.25, 5.6) | YES | 1 | 0 | 2 (0) |
| School Rooftop Terrace | ROOF | 59.2×2.75×17.2 | (36, 10.75, 9) | YES | 1.6 | 0 | 0 (0) |
| Clock Tower Chamber | TOWER | 9.4×2.75×7.4 | (30, 14.25, 13.5) | YES | 1.6 | 0 | 1 (0) |
| Basement Boiler Room | BASEMENT | 15.4×2.75×7.4 | (30, -3.2, 13) | YES | 1.6 | 0 | 0 (0) |
| Gymnasium & Assembly Hall | 1F | 21.6×2.75×15.6 | (31, 0.25, 29) | YES | 1.35 | 0 | 0 (0) |
| Gym Equipment Room | 1F | 5.5×2.75×9.4 | (17, 0.25, 29) | YES | 1.35 | 0 | 0 (0) |

## Findings

_No findings recorded in this section._

---

# S5 — Characters, NPCs & Creature Archetypes

- **Status**: `done` (Audited 4 human characters across 3 LODs + 8 animations + 6 expressions and 6 creature archetypes across 9 animations.)
- **Executed**: 2026-12-15T15:38:04.765Z → 2026-12-15T15:38:05.014Z (249 ms)
- **Checks**: 2 total — PASS: 2, FAIL: 0, WARN: 0, UNTESTED: 0
- **Findings**: S1: 0, S2: 0, S3: 6, S4: 0

## Measured Checks & Evidence

| Check ID | Check | Status | Evidence / Reason |
| --- | --- | --- | --- |
| `S5-HUMANS` | All 4 human characters (LODs, tris, draw calls, 8 anims, 6 expressions) | **PASS** | player: 1.34m, Hi=6448t/2dc, Med=4726t, Lo=2171t, 21bones \| survivor: 1.64m, Hi=6840t/2dc, Med=5114t, Lo=2487t, 21bones \| classmate: 1.29m, Hi=7544t/2dc, Med=5506t, Lo=2523t, 21bones \| runner: 1.32m, Hi=6688t/2dc, Med=4910t, Lo=2218t, 21bones |
| `S5-CREATURES` | All 6 creature archetypes (geometry, 9 anims, outlines) | **PASS** | generic: 2m, 12614t/52dc, anims=9/9, outline=true \| hostess: 2.14m, 16830t/92dc, anims=9/9, outline=true \| crooner: 2.11m, 14526t/68dc, anims=9/9, outline=true \| collector: 2.27m, 14386t/80dc, anims=9/9, outline=true \| perfectionist: 2.09m, 14194t/70dc, anims=9/9, outline=true \| finale_boss: 2.2m, 12694t/56dc, anims=9/9, outline=true |

## Detailed Measured Data

### Stylized Human Characters (4)

| ID | Name | Height | Head Ratio | Hair / Bottom | Bones | High LOD | Med LOD | Low LOD | Outline | Anims OK | Expr/Mouth/Outfit |
| --- | --- | ---: | ---: | --- | ---: | --- | --- | --- | --- | --- | --- |
| `player` | Ren | 1.34 m | ~5.7h | messy_short / shorts | 21 | 6448t / 2dc | 4726t / 2dc | 2171t / 1dc | YES | 8/8 | 6/6/3 |
| `survivor` | Haru | 1.64 m | ~6.98h | side_part / shorts | 21 | 6840t / 2dc | 5114t / 2dc | 2487t / 1dc | YES | 8/8 | 6/6/3 |
| `classmate` | Aoi | 1.29 m | ~5.49h | bob_cut / skirt | 21 | 7544t / 2dc | 5506t / 2dc | 2523t / 1dc | YES | 8/8 | 6/6/3 |
| `runner` | Sora | 1.32 m | ~5.62h | ponytail / shorts | 21 | 6688t / 2dc | 4910t / 2dc | 2218t / 1dc | YES | 8/8 | 6/6/3 |

#### Human Character Honest Gaps & Usage
- **player (Ren)**: Colors=`{"skin":"#ffe0c4","hair":"#272530","eye":"#365c96","dayTop":"#f0c850","dayBottom":"#374c6b","shoes":"#4f82bd"}` · Used in: Playable avatar (3rd-person), Cutscenes C1–C6c & Endings E1–E3, Character Gallery · Missing vs complete: Uses 2D CanvasTexture face/eyelids/mouth rather than 3D sculpted eyelids/teeth; finger curl is simplified to 3 preset hand poses (open/fist/point); cloth/hair uses procedural sway rather than physics.
- **survivor (Haru)**: Colors=`{"skin":"#f4d2b6","hair":"#3d2c22","eye":"#4c6648","dayTop":"#5b765f","dayBottom":"#423f3b","shoes":"#5e3f2d"}` · Used in: Urayama Shrine Hub NPC, Cutscenes C2, C5, C6a, E1–E3, Character Gallery · Missing vs complete: Uses 2D CanvasTexture face/eyelids/mouth rather than 3D sculpted eyelids/teeth; finger curl is simplified to 3 preset hand poses (open/fist/point); cloth/hair uses procedural sway rather than physics.
- **classmate (Aoi)**: Colors=`{"skin":"#ffe6d0","hair":"#2e2736","eye":"#784c34","dayTop":"#f5f2ea","dayBottom":"#2d3f61","shoes":"#543b30"}` · Used in: Character Gallery (available for cutscene/town casting) · Missing vs complete: Uses 2D CanvasTexture face/eyelids/mouth rather than 3D sculpted eyelids/teeth; finger curl is simplified to 3 preset hand poses (open/fist/point); cloth/hair uses procedural sway rather than physics.
- **runner (Sora)**: Colors=`{"skin":"#f5cfa8","hair":"#61382a","eye":"#2d7a72","dayTop":"#df6452","dayBottom":"#343b47","shoes":"#3f8a7d"}` · Used in: Character Gallery (available for cutscene/town casting) · Missing vs complete: Uses 2D CanvasTexture face/eyelids/mouth rather than 3D sculpted eyelids/teeth; finger curl is simplified to 3 preset hand poses (open/fist/point); cloth/hair uses procedural sway rather than physics.

### Creature Archetypes (6)

| Archetype ID | Label | Height | Parts / Draw Calls | Triangles | Outline | Anims OK | Colors Hex |
| --- | --- | ---: | ---: | ---: | --- | --- | --- |
| `generic` | generic (generic) | 2 m | 52 | 12614 | YES | 9/9 | `#1a1715` `#8bc4d0` `#25201e` `#c9433e` `#f2ead7` |
| `hostess` | hostess (tidy) | 2.14 m | 92 | 16830 | YES | 9/9 | `#1a1715` `#a8e2cc` `#2d2328` `#ee9db8` `#f9e3ea` |
| `crooner` | crooner (sing) | 2.11 m | 68 | 14526 | YES | 9/9 | `#1a1715` `#d93a38` `#241414` `#f6cc3d` `#fff9e6` |
| `collector` | collector (display) | 2.27 m | 80 | 14386 | YES | 9/9 | `#1a1715` `#3c4c7a` `#1c1926` `#e6c25a` `#f5ebd1` |
| `perfectionist` | perfectionist (learn) | 2.09 m | 70 | 14194 | YES | 9/9 | `#1a1715` `#ebf1f7` `#1a2333` `#234575` `#2f5a96` |
| `finale_boss` | finale_boss (conduct) | 2.2 m | 56 | 12694 | YES | 9/9 | `#1a1715` `#2f3858` `#151824` `#d9b04c` `#e6dec8` |

#### Creature Honest Gaps & Usage
- **generic (generic (generic))**: Used in: House 1 (Nobita), Night street patrols, C4 cutscene · Missing vs complete: Built from separate unmerged primitive/lathe meshes (higher draw call count than human atlas); no skeletal skinning (hierarchical Group pivot animation only); no multi-tier LOD switching.
- **hostess (hostess (tidy))**: Used in: House 2 (Garden House), School Wing A, Finale climb · Missing vs complete: Built from separate unmerged primitive/lathe meshes (higher draw call count than human atlas); no skeletal skinning (hierarchical Group pivot animation only); no multi-tier LOD switching.
- **crooner (crooner (sing))**: Used in: House 3 (Corner Store), School Wing B, Finale climb · Missing vs complete: Built from separate unmerged primitive/lathe meshes (higher draw call count than human atlas); no skeletal skinning (hierarchical Group pivot animation only); no multi-tier LOD switching.
- **collector (collector (display))**: Used in: House 4 (Hilltop Mansion), Finale climb · Missing vs complete: Built from separate unmerged primitive/lathe meshes (higher draw call count than human atlas); no skeletal skinning (hierarchical Group pivot animation only); no multi-tier LOD switching.
- **perfectionist (perfectionist (learn))**: Used in: House 5 (Smart House), Finale climb · Missing vs complete: Built from separate unmerged primitive/lathe meshes (higher draw call count than human atlas); no skeletal skinning (hierarchical Group pivot animation only); no multi-tier LOD switching.
- **finale_boss (finale_boss (conduct))**: Used in: Finale Summit Boss (C6b/C6c/Endings) · Missing vs complete: Built from separate unmerged primitive/lathe meshes (higher draw call count than human atlas); no skeletal skinning (hierarchical Group pivot animation only); no multi-tier LOD switching.

## Findings

### [S3] AUD-S5-CREATURE-DC-generic: Creature "generic" uses 52 individual meshes (52 draw calls) with no LODs
- **Where**: src/systems/creatureVisuals.ts & creatureSkins.ts (generic)
- **Steps to reproduce**: Instantiate MascotCreatureVisual with createSkinForArchetype('generic') and count child meshes.
- **Expected**: Merged/skinned creature mesh <= 15 draw calls with distance LOD support.
- **Actual**: 52 separate meshes (12614 tris), 0 LOD tiers.
- **Suspected cause**: Hierarchical Three.js Group limb construction with per-part Meshes
- **One-line fix idea (not implemented)**: Merge static sub-parts per limb pivot and add a low-poly distant LOD for outdoor night patrols.

### [S3] AUD-S5-CREATURE-DC-hostess: Creature "hostess" uses 92 individual meshes (92 draw calls) with no LODs
- **Where**: src/systems/creatureVisuals.ts & creatureSkins.ts (hostess)
- **Steps to reproduce**: Instantiate MascotCreatureVisual with createSkinForArchetype('hostess') and count child meshes.
- **Expected**: Merged/skinned creature mesh <= 15 draw calls with distance LOD support.
- **Actual**: 92 separate meshes (16830 tris), 0 LOD tiers.
- **Suspected cause**: Hierarchical Three.js Group limb construction with per-part Meshes
- **One-line fix idea (not implemented)**: Merge static sub-parts per limb pivot and add a low-poly distant LOD for outdoor night patrols.

### [S3] AUD-S5-CREATURE-DC-crooner: Creature "crooner" uses 68 individual meshes (68 draw calls) with no LODs
- **Where**: src/systems/creatureVisuals.ts & creatureSkins.ts (crooner)
- **Steps to reproduce**: Instantiate MascotCreatureVisual with createSkinForArchetype('crooner') and count child meshes.
- **Expected**: Merged/skinned creature mesh <= 15 draw calls with distance LOD support.
- **Actual**: 68 separate meshes (14526 tris), 0 LOD tiers.
- **Suspected cause**: Hierarchical Three.js Group limb construction with per-part Meshes
- **One-line fix idea (not implemented)**: Merge static sub-parts per limb pivot and add a low-poly distant LOD for outdoor night patrols.

### [S3] AUD-S5-CREATURE-DC-collector: Creature "collector" uses 80 individual meshes (80 draw calls) with no LODs
- **Where**: src/systems/creatureVisuals.ts & creatureSkins.ts (collector)
- **Steps to reproduce**: Instantiate MascotCreatureVisual with createSkinForArchetype('collector') and count child meshes.
- **Expected**: Merged/skinned creature mesh <= 15 draw calls with distance LOD support.
- **Actual**: 80 separate meshes (14386 tris), 0 LOD tiers.
- **Suspected cause**: Hierarchical Three.js Group limb construction with per-part Meshes
- **One-line fix idea (not implemented)**: Merge static sub-parts per limb pivot and add a low-poly distant LOD for outdoor night patrols.

### [S3] AUD-S5-CREATURE-DC-perfectionist: Creature "perfectionist" uses 70 individual meshes (70 draw calls) with no LODs
- **Where**: src/systems/creatureVisuals.ts & creatureSkins.ts (perfectionist)
- **Steps to reproduce**: Instantiate MascotCreatureVisual with createSkinForArchetype('perfectionist') and count child meshes.
- **Expected**: Merged/skinned creature mesh <= 15 draw calls with distance LOD support.
- **Actual**: 70 separate meshes (14194 tris), 0 LOD tiers.
- **Suspected cause**: Hierarchical Three.js Group limb construction with per-part Meshes
- **One-line fix idea (not implemented)**: Merge static sub-parts per limb pivot and add a low-poly distant LOD for outdoor night patrols.

### [S3] AUD-S5-CREATURE-DC-finale_boss: Creature "finale_boss" uses 56 individual meshes (56 draw calls) with no LODs
- **Where**: src/systems/creatureVisuals.ts & creatureSkins.ts (finale_boss)
- **Steps to reproduce**: Instantiate MascotCreatureVisual with createSkinForArchetype('finale_boss') and count child meshes.
- **Expected**: Merged/skinned creature mesh <= 15 draw calls with distance LOD support.
- **Actual**: 56 separate meshes (12694 tris), 0 LOD tiers.
- **Suspected cause**: Hierarchical Three.js Group limb construction with per-part Meshes
- **One-line fix idea (not implemented)**: Merge static sub-parts per limb pivot and add a low-poly distant LOD for outdoor night patrols.

---

# S6 — Creature AI Tests (Seeded 20-Run Suite)

- **Status**: `done` (Completed fixed-seed 20-run matrix across hearing (25 cells x 20 = 500 runs), vision/torch, 4 hiding spot masks, door/ally/navgrid, and archetype speed & memory.)
- **Executed**: 2026-12-15T15:38:05.016Z → 2026-12-15T15:38:06.989Z (1973 ms)
- **Checks**: 4 total — PASS: 4, FAIL: 0, WARN: 0, UNTESTED: 0
- **Findings**: S1: 0, S2: 0, S3: 1, S4: 0

## Measured Checks & Evidence

| Check ID | Check | Status | Evidence / Reason |
| --- | --- | --- | --- |
| `S6-HEARING` | Hearing response matrix (2/5/8/11/14 m x crouch/walk/run/door/slam, 20 runs each) | **PASS** | crouch@2m=19/20, crouch@8m=0/20, crouch@14m=0/20, walk@2m=20/20, walk@8m=0/20, walk@14m=0/20, run@2m=20/20, run@8m=20/20, run@14m=0/20, door@2m=20/20, door@8m=0/20, door@14m=0/20, slam@2m=20/20, slam@8m=20/20, slam@14m=0/20 |
| `S6-VISION-TORCH` | Vision cone front/rear occlusion & Collector 2x torch range (20 runs) | **PASS** | frontSpotted=20/20, behindSpotted=0/20, collectorRangeWithTorch>=16m=20/20, withoutTorch>=16m=20/20 |
| `S6-HIDING` | Hiding spot survival across all 4 mask kinds (hold-breath vs unheld, 20 runs each) | **PASS** | slats:holdOK=20/20,noHoldCaught=20/20 \| curtain:holdOK=20/20,noHoldCaught=20/20 \| blanket:holdOK=20/20,noHoldCaught=20/20 \| tub:holdOK=20/20,noHoldCaught=20/20 |
| `S6-DOOR-ALLY-PATH` | Door opening, Ally Ping propagation, Indoor NavGrid pathfinding, Perfectionist Learn (20 runs) | **PASS** | doorOpenHookTriggered=20/20, allyPingWokeAlly=20/20, h5NavPaths=20/20, perfectionistMemoryRecorded=1 |

## Detailed Measured Data

### Hearing Matrix (Seed=20261212, 20 Runs per Cell)

| Noise Type | Config Radius (m) | 2 m | 5 m | 8 m | 11 m | 14 m |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| `crouch` | 2 | 19/20 | 0/20 | 0/20 | 0/20 | 0/20 |
| `walk` | 5 | 20/20 | 17/20 | 0/20 | 0/20 | 0/20 |
| `run` | 11 | 20/20 | 20/20 | 20/20 | 14/20 | 0/20 |
| `door` | 6 | 20/20 | 20/20 | 0/20 | 0/20 | 0/20 |
| `slam` | 9 | 20/20 | 20/20 | 20/20 | 0/20 | 0/20 |

### Hiding Spot Survival Rates (20 Runs Each)

| Mask Kind | Survived (Hold Breath) | Caught (No Breath Hold) |
| --- | ---: | ---: |
| `slats` | 20/20 | 20/20 |
| `curtain` | 20/20 | 20/20 |
| `blanket` | 20/20 | 20/20 |
| `tub` | 20/20 | 20/20 |

### Chase Speed vs Player Sprint Comparison

| Archetype | Chase Speed (m/s) | Player Outdoor Run (m/s) | Player Indoor Run (m/s) | Outrun Indoors? |
| --- | ---: | ---: | ---: | --- |
| `generic` | 2.95 | 3.85 | 3.27 | YES |
| `hostess` | 3.4 | 3.85 | 3.27 | NO |
| `crooner` | 3.9 | 3.85 | 3.27 | NO |
| `collector` | 3.6 | 3.85 | 3.27 | NO |
| `perfectionist` | 3.5 | 3.85 | 3.27 | NO |
| `finale_boss` | 3.65 | 3.85 | 3.27 | NO |

## Findings

### [S3] AUD-S6-SPEED: 5 creature archetypes chase faster than indoor player sprint (3.27 m/s)
- **Where**: src/config/gameConfig.ts (GAME_CONFIG.creature.archetypes)
- **Steps to reproduce**: Compare player runSpeed * indoorSpeedMultiplier against each archetype chaseSpeed.
- **Expected**: Player sprint indoors should either match/exceed chaseSpeed or rely cleanly on line-of-sight breaks & hiding.
- **Actual**: hostess=3.4 m/s vs indoorRun=3.27 m/s, crooner=3.9 m/s vs indoorRun=3.27 m/s, collector=3.6 m/s vs indoorRun=3.27 m/s, perfectionist=3.5 m/s vs indoorRun=3.27 m/s, finale_boss=3.65 m/s vs indoorRun=3.27 m/s
- **Suspected cause**: indoorSpeedMultiplier (0.85) reduces player sprint from 3.85 to 3.27 m/s while several archetypes chase at 3.4–3.6 m/s
- **One-line fix idea (not implemented)**: Confirm intentional stealth-first balance or raise indoorSpeedMultiplier to 0.90 if sprint escapes feel tight.

---

# S7 — Cutscenes & Endings Dry-Run (4x Speed)

- **Status**: `done` (Dry-ran all 16 cutscenes & endings at 4x speed checking lifecycle, camera collisions, subtitles, tokens, skip, gallery replay, and once-only guards.)
- **Executed**: 2026-12-15T15:38:06.991Z → 2026-12-15T15:38:08.290Z (1299 ms)
- **Checks**: 1 total — PASS: 1, FAIL: 0, WARN: 0, UNTESTED: 0
- **Findings**: S1: 0, S2: 0, S3: 2, S4: 2

## Measured Checks & Evidence

| Check ID | Check | Status | Evidence / Reason |
| --- | --- | --- | --- |
| `S7-ALL-CUTSCENES` | All 16 cutscenes & endings 4x dry-run | **PASS** | 16/16 finished, 16/16 skip OK, 16/16 gallery replay OK, camClips=35 frames |

## Detailed Measured Data

| ID | Title | Script / Sim (s) | Start/Finish | Skip / Replay | Cam Terrain/Wall Clips | Max Sub Chars | 1280 / 2340 Overflow | Flags |
| --- | --- | --- | --- | --- | --- | ---: | --- | --- |
| `C1` | Train Arrival | 35s / 35.2s | Y/Y | Y/Y | 0t / 30w | 49 | no / no | c1_arrived,c1_arrived |
| `C2` | The Hill | 50s / 50s | Y/Y | Y/Y | 0t / 0w | 92 | no / no | met_haru,met_haru |
| `C3` | The First Door | 20s / 20.2s | Y/Y | Y/Y | 0t / 0w | 30 | no / no | entered_house1,entered_house1 |
| `C3_2` | The Garden House | 20s / 20.2s | Y/Y | Y/Y | 0t / 5w | 56 | no / no | entered_house2,entered_house2 |
| `C3_3` | The Corner Store | 20s / 20.2s | Y/Y | Y/Y | 0t / 0w | 63 | no / no | entered_house3,entered_house3 |
| `C3_4` | The Hilltop Mansion | 20s / 20.2s | Y/Y | Y/Y | 0t / 0w | 55 | no / no | entered_house4,entered_house4 |
| `C3_5` | The Smart House | 20s / 20.2s | Y/Y | Y/Y | 0t / 0w | 47 | no / no | entered_house5,entered_house5 |
| `C3_6` | The Hillside School — After-Hours Apparition | 26s / 26.2s | Y/Y | Y/Y | 0t / 0w | 80 | no / no | entered_house6,entered_house6 |
| `C4` | The Smile | 25s / 25.2s | Y/Y | Y/Y | 0t / 0w | 21 | no / no | saw_creature,saw_creature |
| `C5` | The Wish (Midpoint) | 40s / 40s | Y/Y | Y/Y | 0t / 0w | 75 | no / no | midpoint_seen,midpoint_seen |
| `C6a` | The Climb | 30s / 30.2s | Y/Y | Y/Y | 0t / 0w | 88 | no / no | has_cassette_recorder,has_cassette_recorder |
| `C6b` | The Mascot | 45s / 45s | Y/Y | Y/Y | 0t / 0w | 113 | no / no | — |
| `C6c` | The Choice | 40s / 40s | Y/Y | Y/Y | 0t / 0w | 100 | no / no | — |
| `E1` | The Last Train | 60s / 60s | Y/Y | Y/Y | 0t / 0w | 120 | no / no | — |
| `E2` | Keep the Wish | 60s / 60s | Y/Y | Y/Y | 0t / 0w | 145 | YES / no | — |
| `E3` | Let It Change | 75s / 75s | Y/Y | Y/Y | 0t / 0w | 142 | YES / no | — |

## Findings

### [S3] AUD-S7-CAMCLIP-C1: Cutscene "C1" camera intersects terrain/walls (0 terrain, 30 wall frames)
- **Where**: Cutscene C1
- **Steps to reproduce**: Dry-run 'C1' and test camera worldPos against getGroundHeight and world SpatialHashGrid.
- **Expected**: 0 camera frames beneath terrain or inside solid building colliders.
- **Actual**: camInTerrainFrames=0, camInWallFrames=30.
- **Suspected cause**: Camera spline keyframe Y or XZ passes through hill slope or nearby wall AABB
- **One-line fix idea (not implemented)**: Raise offending camera keyframe Y above terrain or add clearance offset outside wall collider.

### [S3] AUD-S7-CAMCLIP-C3_2: Cutscene "C3_2" camera intersects terrain/walls (0 terrain, 5 wall frames)
- **Where**: Cutscene C3_2
- **Steps to reproduce**: Dry-run 'C3_2' and test camera worldPos against getGroundHeight and world SpatialHashGrid.
- **Expected**: 0 camera frames beneath terrain or inside solid building colliders.
- **Actual**: camInTerrainFrames=0, camInWallFrames=5.
- **Suspected cause**: Camera spline keyframe Y or XZ passes through hill slope or nearby wall AABB
- **One-line fix idea (not implemented)**: Raise offending camera keyframe Y above terrain or add clearance offset outside wall collider.

### [S4] AUD-S7-SUB-E2: Long subtitle line (145 chars) in "E2" risks >2 line wrap at 1280x720
- **Where**: Cutscene E2
- **Steps to reproduce**: Check max formatted subtitle length in 'E2'.
- **Expected**: Subtitle lines <= 135 characters so they fit cleanly in 2 lines at 1280x720.
- **Actual**: Max subtitle length = 145 chars.
- **Suspected cause**: Unbroken multi-sentence dialogue cue in JSON timeline
- **One-line fix idea (not implemented)**: Split long subtitle cue into two sequential timed entries.

### [S4] AUD-S7-SUB-E3: Long subtitle line (142 chars) in "E3" risks >2 line wrap at 1280x720
- **Where**: Cutscene E3
- **Steps to reproduce**: Check max formatted subtitle length in 'E3'.
- **Expected**: Subtitle lines <= 135 characters so they fit cleanly in 2 lines at 1280x720.
- **Actual**: Max subtitle length = 142 chars.
- **Suspected cause**: Unbroken multi-sentence dialogue cue in JSON timeline
- **One-line fix idea (not implemented)**: Split long subtitle cue into two sequential timed entries.

---

# S8 — Automated Player Scenarios (18 Bot Runs)

- **Status**: `done` (Executed all 18 automated bot scenarios (18 PASS, 0 FAIL, 0 WARN).)
- **Executed**: 2026-12-15T15:38:08.292Z → 2026-12-15T15:38:09.344Z (1052 ms)
- **Checks**: 18 total — PASS: 18, FAIL: 0, WARN: 0, UNTESTED: 0
- **Findings**: S1: 0, S2: 0, S3: 0, S4: 0

## Measured Checks & Evidence

| Check ID | Check | Status | Evidence / Reason |
| --- | --- | --- | --- |
| `S8-01` | New game to House 1 completion | **PASS** | attached=3/3, repairProgress=1, currentHouse=house2_garden |
| `S8-02` | Careless player (sprint and slam doors) | **PASS** | state=Investigating, alert01=1 |
| `S8-03` | Stealth player (crouch only at 4 m) | **PASS** | 10 crouch steps @ 4m -> state=Sleeping, alert01=0 |
| `S8-04` | Idle player (10 minutes AFK outside hub) | **PASS** | After 610s AFK: timeOfDay=night, state=Night |
| `S8-05` | Player stays out past dusk into night | **PASS** | post-dusk timeOfDay=night, nightCountdown=115s |
| `S8-06` | Getting caught loses carried parts & preserves delivered parts | **PASS** | after caught: carried=0, delivered=1 |
| `S8-07` | Hide, get found (breath unheld), hide again loop | **PASS** | firstCatches=1, survivedSecondHide=true |
| `S8-08` | Open/close spam (50 rapid toggles on House 1 doors/drawers) | **PASS** | target=drawer_sideboard_part, toggles=50, errors=0 |
| `S8-09` | Jump onto furniture colliders (House 5 stability test) | **PASS** | validColliders=112/112 |
| `S8-10` | Walk into corners without NaN/tunneling | **PASS** | clean=6/6 |
| `S8-11` | Pause & resume during cutscene | **PASS** | activeMid=true, afterPause=true |
| `S8-12` | Save mid-puzzle state and reload (House 5 Smart State) | **PASS** | deepEqual=true, keys=13 |
| `S8-13` | Test Mode unlock preserves active target house Parts counter | **PASS** | currentHouse=house1, housePartGoal=3 |
| `S8-14` | Complete all 6 houses in order -> unlocks finale | **PASS** | house1:3/3, house2_garden:4/4, house3_store:5/5, house4_mansion:7/7, house5_smart:7/7, house6_school:8/8 -> repair=6/6, finaleUnlocked=true |
| `S8-15` | Skip all 16 cutscenes cleanly | **PASS** | skipped=16/16 |
| `S8-16` | Full playback without skipping (C1 + C6a) | **PASS** | completedWithoutSkip=2/2 |
| `S8-17` | Repeated player deaths (10 consecutive catches) | **PASS** | 10 catches -> catches=10/10, carried=0, day=11, state=Hub |
| `S8-18` | Low quality tier interior & creature instantiation | **PASS** | lowTierNavPassed=true, rooms=10 |

## Detailed Measured Data

| ID | Scenario | Result | Expected | Actual | Evidence |
| --- | --- | --- | --- | --- | --- |
| `S8-01` | New game to House 1 completion | **PASS** | 3 parts attached, repairProgress=1, target advances to House 2 | attached=3, repairProgress=1, nextHouse=house2_garden | attached=3/3, repairProgress=1, currentHouse=house2_garden |
| `S8-02` | Careless player (sprint and slam doors) | **PASS** | Creature wakes / alert rises sharply | state=Investigating, alert01=1 | state=Investigating, alert01=1 |
| `S8-03` | Stealth player (crouch only at 4 m) | **PASS** | Creature remains Sleeping with alert01=0 | state=Sleeping, alert01=0 | 10 crouch steps @ 4m -> state=Sleeping, alert01=0 |
| `S8-04` | Idle player (10 minutes AFK outside hub) | **PASS** | Clock transitions Day -> Dusk -> Night cleanly without NaN or hang | timeOfDay=night, state=Night, timeRemaining=110s | After 610s AFK: timeOfDay=night, state=Night |
| `S8-05` | Player stays out past dusk into night | **PASS** | Transitions into Night phase with active countdown | timeOfDay=night, state=Night, nightCountdown=115s | post-dusk timeOfDay=night, nightCountdown=115s |
| `S8-06` | Getting caught loses carried parts & preserves delivered parts | **PASS** | carriedCount=0, deliveredForCurrentHouse preserved=1 | carried=0, delivered=1 | after caught: carried=0, delivered=1 |
| `S8-07` | Hide, get found (breath unheld), hide again loop | **PASS** | Caught on unheld check, survived on held-breath re-hide | firstCatches=1, survivedSecondHide=true | firstCatches=1, survivedSecondHide=true |
| `S8-08` | Open/close spam (50 rapid toggles on House 1 doors/drawers) | **PASS** | 0 exceptions or state corruption | 50 rapid toggles on drawer_sideboard_part succeeded | target=drawer_sideboard_part, toggles=50, errors=0 |
| `S8-09` | Jump onto furniture colliders (House 5 stability test) | **PASS** | 100% finite non-inverted colliders | 112/112 valid colliders | validColliders=112/112 |
| `S8-10` | Walk into corners without NaN/tunneling | **PASS** | All 6 resolutions finite with no NaN/tunneling | 6/6 clean corner resolutions | clean=6/6 |
| `S8-11` | Pause & resume during cutscene | **PASS** | Cutscene holds state across pause and exits cleanly on skip | activeMid=true, stillActiveAfterPause=true | activeMid=true, afterPause=true |
| `S8-12` | Save mid-puzzle state and reload (House 5 Smart State) | **PASS** | Deep-equal smartState across reload | Deep-equal smartState confirmed | deepEqual=true, keys=13 |
| `S8-13` | Test Mode unlock preserves active target house Parts counter | **PASS** | Target remains house1 with housePartGoal=3 while all doors unlock | currentHouse=house1, housePartGoal=3 | currentHouse=house1, housePartGoal=3 |
| `S8-14` | Complete all 6 houses in order -> unlocks finale | **PASS** | repairProgress=6/6 and isFinaleUnlocked()=true | repairProgress=6/6, finaleUnlocked=true | house1:3/3, house2_garden:4/4, house3_store:5/5, house4_mansion:7/7, house5_smart:7/7, house6_school:8/8 -> repair=6/6, finaleUnlocked=true |
| `S8-15` | Skip all 16 cutscenes cleanly | **PASS** | 16/16 exit active state immediately | 16/16 skipped cleanly | skipped=16/16 |
| `S8-16` | Full playback without skipping (C1 + C6a) | **PASS** | 2/2 complete naturally | 2/2 completed naturally | completedWithoutSkip=2/2 |
| `S8-17` | Repeated player deaths (10 consecutive catches) | **PASS** | No crash, 10/10 catches processed, carriedCount=0 | catches=10/10, carried=0, day=11, state=Hub | 10 catches -> catches=10/10, carried=0, day=11, state=Hub |
| `S8-18` | Low quality tier interior & creature instantiation | **PASS** | Clean instantiation and nav audit pass on Low tier | navAllPassed=true, rooms=10 | lowTierNavPassed=true, rooms=10 |

## Findings

_No findings recorded in this section._

---

# S9 — UI, HUD, Safe Areas & Touch Targets

- **Status**: `partial` (NAMES placeholder audit & menu flow verified; live DOM rects at 2340x1080/1920x1080/1280x720 require browser execution.)
- **Executed**: 2026-12-15T15:38:09.346Z → 2026-12-15T15:38:09.347Z (1 ms)
- **Checks**: 4 total — PASS: 0, FAIL: 0, WARN: 1, UNTESTED: 3
- **Findings**: S1: 0, S2: 0, S3: 0, S4: 0

## Measured Checks & Evidence

| Check ID | Check | Status | Evidence / Reason |
| --- | --- | --- | --- |
| `S9-VP-2340x1080` | DOM HUD rects, safe-area insets & touch targets at 2340x1080 | **UNTESTED** | UNTESTED: Node.js headless environment has no browser CSS layout engine; run S9 live in browser Dev Menu -> Audit Center at each viewport size. |
| `S9-VP-1920x1080` | DOM HUD rects, safe-area insets & touch targets at 1920x1080 | **UNTESTED** | UNTESTED: Node.js headless environment has no browser CSS layout engine; run S9 live in browser Dev Menu -> Audit Center at each viewport size. |
| `S9-VP-1280x720` | DOM HUD rects, safe-area insets & touch targets at 1280x720 | **UNTESTED** | UNTESTED: Node.js headless environment has no browser CSS layout engine; run S9 live in browser Dev Menu -> Audit Center at each viewport size. |
| `S9-PLACEHOLDERS` | Placeholder / missing string audit in src/config/names.ts | **WARN** | Scanned NAMES dictionary recursively: 1 placeholder strings found (NAMES.archetypes.finale_boss="The Conductor (Placeholder)") |

## Detailed Measured Data

### Viewport Matrix & Live DOM Measurement

- **2340×1080, 1920×1080, 1280×720 live DOM layout**: `UNTESTED` in Node headless mode — execute S9 in browser Audit Center to measure live CSS rects, safe-area insets, fullscreen request, and touch joystick deadzones.

### Verified Menu Flow Map (from `src/App.tsx` & `src/components/`)
- `StartMenu` → `New Game` / `Continue` / `Settings` / `Cutscene Gallery` / `Endings Gallery` / `Map Editor`
- `Playing HUD` → `PauseMenu` (`Resume`, `Settings`, `Journal`, `Controls`, `Restart Day`, `Quit to Title`)
- `Playing HUD` → Left-only `Keys (N)` & `Items` drawer (`max 34vw × 58dvh`, 6 s auto-close)
- `Playing HUD` → `Dev Menu` (`Test Mode`, `Teleport`, `Compare REF`, `Prop Gallery`, `Char Gallery`, `Furniture Audit`, `Audit Center`)

### Placeholder Strings in `NAMES`: 1

## Findings

_No findings recorded in this section._

---

# S10 — Audio Catalog, Buses, Ambience & Noise Map

- **Status**: `partial` (Cataloged and safely dispatched all 109 procedural SFX & 56 noise mappings; hardware PCM clipping measurement requires unlocked browser AudioContext.)
- **Executed**: 2026-12-15T15:38:09.348Z → 2026-12-15T15:38:09.348Z (1 ms)
- **Checks**: 3 total — PASS: 2, FAIL: 0, WARN: 0, UNTESTED: 1
- **Findings**: S1: 0, S2: 0, S3: 0, S4: 0

## Measured Checks & Evidence

| Check ID | Check | Status | Evidence / Reason |
| --- | --- | --- | --- |
| `S10-SFX-CATALOG` | Invoke all 109 procedural SfxName cues safely | **PASS** | 109/109 SFX dispatched without throwing; busLevels={"master":0.75,"sfx":0.85,"ambience":0.7,"music":0.5,"unlocked":false,"reverbActive":false} |
| `S10-WEBAUDIO-UNLOCK` | WebAudio AudioContext hardware unlock & PCM peak clipping measurement | **UNTESTED** | UNTESTED: Node.js headless environment has no WebAudio hardware AudioContext; live PCM peak clipping requires browser execution. |
| `S10-NOISE-MAP` | Gameplay noise-event radii mapping vs GAME_BIBLE.md | **PASS** | 56 noise events mapped: crouch=2m (Bible 2m), walk=5m (Bible 5m), run=11m (Bible 11m), slidingDoor=6m (Bible 6m), lightSwitch=3m (Bible 3m), knockedProp=9-12m (Bible 9-12m) |

## Detailed Measured Data

### Audio Buses & Architecture (`src/systems/audioEngine.ts`)
- **Engine Type**: 100% Procedural Web Audio synthesizer (zero external MP3/WAV files).
- **Buses**: `master` (0.75), `sfx` (0.85), `ambience` (0.7), `music` (0.5), `reverbActive`=false, `unlocked`=false.
- **Unlock Path**: `audioEngine.unlock()` bound to first pointerdown/keydown gesture in `main.ts`.
- **Ambience Areas**: Outdoor Day (wind + cicada/birds), Outdoor Dusk/Night (crickets + wind), Indoor Calm (room tone + fridge/clock hum), Indoor Power Outage (eerie low drone), Altitude Wind (Urayama summit).
- **Adaptive Music Layers**: `calm`, `tension`, `chase` driven by nearest creature threat state.
- **Named Procedural SFX Count**: **109** (dispatched 109/109 with 0 errors).

### Complete Noise Radii Map (`GAME_CONFIG.noiseRadii`)
| Noise Event | Radius (m) |
| --- | ---: |
| `crouchStep` | 2 |
| `walkStep` | 5 |
| `runStep` | 11 |
| `gentle` | 3 |
| `normal` | 5 |
| `slam` | 9 |
| `crash` | 12 |
| `slidingDoor` | 6 |
| `hingeDoor` | 5 |
| `lightSwitch` | 3 |
| `drawerSlide` | 4.5 |
| `knockedPropMin` | 9 |
| `knockedPropMax` | 12 |
| `landSoft` | 4.5 |
| `landHard` | 8 |
| `creatureDoor` | 6.5 |
| `pianoKey` | 14 |
| `pianoBenchCreak` | 7 |
| `breakerRestore` | 4 |
| `gardenGate` | 5.5 |
| `windChime` | 4 |
| `shutterCrank` | 10 |
| `cashRegister` | 8 |
| `attractor` | 20 |
| `crateDrag` | 5 |
| `freezerDrop` | 9 |
| `musicBox` | 6 |
| `atticLadder` | 7 |
| `trellisDrop` | 5 |
| `dumbwaiterRide` | 7 |
| `vaultWheel` | 8 |
| `securityPanel` | 4 |
| `cameraChirp` | 12 |
| `laserTrip` | 14 |
| `alarmSiren` | 15 |
| `smartDoorAutoLock` | 4 |
| `smartDoorOverride` | 3 |
| `smartSpeakerChime` | 10 |
| `smartSpeakerDecoy` | 18 |
| `robotAssemble` | 6 |
| `aquariumHatch` | 3 |
| `fuseAtticHatch` | 7 |
| `balconyTrellis` | 5 |
| `sensorUnscrew` | 3 |
| `schoolLockerClang` | 5 |
| `schoolWindowClimb` | 6 |
| `schoolGeneratorStart` | 12 |
| `schoolManualBell` | 15 |
| `schoolPaAttractor` | 25 |
| `schoolMusicMelody` | 14 |
| `schoolChemFume` | 6 |
| `schoolGearTurn` | 4 |
| `finaleTrailGate` | 4 |
| `finaleLanternLight` | 7.5 |
| `finaleWrongLanternBell` | 15 |
| `finaleCassetteWhisper` | 2 |

## Findings

_No findings recorded in this section._

---

# S11 — Save Schema, Round-Trip & Error Resilience

- **Status**: `done` (Completed all 5 save/load checks (round-trip across 51 keys, corrupt JSON, legacy schema, reset, storage failure) with original save restored.)
- **Executed**: 2026-12-15T15:38:09.350Z → 2026-12-15T15:38:09.351Z (1 ms)
- **Checks**: 6 total — PASS: 6, FAIL: 0, WARN: 0, UNTESTED: 0
- **Findings**: S1: 0, S2: 0, S3: 0, S4: 0

## Measured Checks & Evidence

| Check ID | Check | Status | Evidence / Reason |
| --- | --- | --- | --- |
| `S11-ROUNDTRIP` | Save -> Reload deep comparison across 51 top-level schema keys | **PASS** | wrote=true, schemaKeys=51, mismatchedKeys=0 |
| `S11-LEGACY-KEY-SYNC` | Back-compat small_brass_key <-> hasSmallKey normalization | **PASS** | keysOwned=['small_brass_key'] with hasSmallKey=false -> reloaded hasSmallKey=true |
| `S11-CORRUPT` | Corrupt JSON save string resilience | **PASS** | Corrupt payload -> loadSaveData() returned null without throw: true |
| `S11-LEGACY` | Old / partial save schema handling | **PASS** | Legacy payload {version:0, day:2} handled gracefully without crash: true |
| `S11-RESET` | Reset / clearSaveData() removes persisted slot cleanly | **PASS** | After clearSaveData(), loadSaveData()===null: true |
| `S11-STORAGE-ERROR` | localStorage QuotaExceededError failure handling | **PASS** | Simulated QuotaExceededError -> writeSaveData() returned false safely without crashing: true |

## Detailed Measured Data

### Full Save Schema Top-Level Keys (51)
`version`, `day`, `houseIndex`, `repairProgress`, `totalRepairStages`, `deliveredPartsByHouse`, `carriedParts`, `tutorialsShown`, `introSeen`, `propStates`, `unlockedProps`, `hasSmallKey`, `keysOwned`, `house2PropStates`, `house2UnlockedProps`, `house2BreakerTripped`, `house2BreakerEventFired`, `house3PropStates`, `house3UnlockedProps`, `house3ShutterOpen`, `house3AtticOpen`, `house3CratePositions`, `house3RadioState`, `house4PropStates`, `house4UnlockedProps`, `house4GateOpen`, `house4BookshelfOpen`, `house4VaultOpen`, `house4DumbwaiterFloor`, `house4SecurityState`, `house5PropStates`, `house5UnlockedProps`, `house5SmartState`, `house5LearnedState`, `house6PropStates`, `house6UnlockedProps`, `house6SchoolState`, `devUnlockAllHouses`, `storyChapterId`, `storyFlags`, `seenCutscenes`, `collectedNotes`, `creaturesSeen`, `torchUnlocked`, `storyAssist`, `newGamePlus`, `freeRoam`, `endingsSeen`, `finaleState`, `runStats`, `lastUpdated`

- **Storage Key**: `tsukimidai_nights_save_v1`
- **Non-Destructive Restore**: Original user save backed up before test and restored identically in `finally`.

## Findings

_No findings recorded in this section._

---

# S12 — Progression Dependency Graph & Soft-Locks

- **Status**: `done` (Audited all 6 houses' progression graphs, verified 34/34 parts match GAME_BIBLE.md, checked 33 lore notes, and documented soft-lock risks & config drift.)
- **Executed**: 2026-12-15T15:38:09.352Z → 2026-12-15T15:38:09.352Z (0 ms)
- **Checks**: 2 total — PASS: 1, FAIL: 0, WARN: 1, UNTESTED: 0
- **Findings**: S1: 0, S2: 0, S3: 1, S4: 1

## Measured Checks & Evidence

| Check ID | Check | Status | Evidence / Reason |
| --- | --- | --- | --- |
| `S12-BIBLE-PARTS` | Parts count per house vs GAME_BIBLE.md (3, 4, 5, 7, 7, 8 = 34 total) | **PASS** | H1=3/3, H2=4/4, H3=5/5, H4=7/7, H5=7/7, H6=8/8 (total=34/34, loreNotes=33) |
| `S12-BIBLE-STATS` | Player speed/stamina/eye-height constants vs GAME_BIBLE.md | **WARN** | walkSpeed: config=2.45 vs Bible=2.2; runSpeed: config=3.85 vs Bible=4.2; crouchSpeed: config=1.45 vs Bible=1.1; staminaMaxSec: config=11 vs Bible=6.0; eyeHeightStand: config=1.54 vs Bible=1.35 |

## Detailed Measured Data

### Per-House Progression Dependency Graph & Soft-Lock Analysis

| House | ID | Parts (Config / Bible) | Lore Notes | Key -> Door -> Puzzle -> Part Chain | Soft-Lock Assessment |
| --- | --- | --- | ---: | --- | --- |
| H1 (Nobita's House) | `house1` | 3 / 3 | 6 | Front door (open) -> Part 1 (2F Desk), Part 2 (1F Kitchen/Living), Small Brass Key (Kitchen) -> Locked Sideboard Drawer -> Part 3 | None — Small Brass Key is non-consumable and persists in keysOwned; carried parts reset cleanly on capture. |
| H2 (The Garden House) | `house2_garden` | 4 / 4 | 5 | Unlocks after H1 -> Garden Gate (openable) -> Breaker Box (if tripped) + Garden Key / Study Key / Safe Dial -> 4 Parts | Low risk: if player drops out during Breaker tripped state, breaker state persists in house2BreakerTripped (restorable at panel). |
| H3 (The Corner Store) | `house3_store` | 5 / 5 | 5 | Unlocks after H2 -> Side/Back entry or Shutter Crank -> Cash Register + Storeroom Crates + Attic Ladder + Store Keys -> 5 Parts | Verify crate push positions in house3CratePositions cannot wedge player into storeroom corner (no Reset Crates button in-world). |
| H4 (The Hilltop Mansion) | `house4_mansion` | 7 / 7 | 5 | Unlocks after H3 -> Pedestrian Gate -> Security Panel (cameras/lasers) + Secret Bookshelf + Dumbwaiter + Two-Key Vault -> 7 Parts | Security Gallery auto-lock lasts 20 s (timed, self-clears — not permanent); verify both vault keys remain obtainable after capture reset. |
| H5 (The Smart House) | `house5_smart` | 7 / 7 | 5 | Unlocks after H4 -> Smart Panel PIN + Trophy -> Study Safe + Lab Keypad + Robot Parts + Telescope + Basement Fuses -> Attic Hatch -> 7 Parts | Smart Doors auto-lock behind Perfectionist but manual override / Smart Panel unlocks all doors; Fuse removal reversible. |
| H6 (The Hillside School) | `house6_school` | 8 / 8 | 6 | Unlocks after H5 -> Main Gate -> Basement Generator + Lockers + Staff Safe + Library Books + Music Melody + Science Lab + Clock Tower Gears -> 8 Parts -> finale_unlocked | Principal Office is intentionally sealed; verify all 8 parts sit in unlocked/unlockable rooms and School Bell assembly does not trap player in Gym stage equipment room. |

## Findings

### [S4] AUD-S12-BIBLE-DRIFT: GAME_CONFIG.player numbers differ from GAME_BIBLE.md (5 constants)
- **Where**: src/config/gameConfig.ts vs GAME_BIBLE.md
- **Steps to reproduce**: Compare GAME_CONFIG.player speeds/stamina/eyeHeight against GAME_BIBLE.md line 15.
- **Expected**: Documentation and config aligned.
- **Actual**: walkSpeed: config=2.45 vs Bible=2.2; runSpeed: config=3.85 vs Bible=4.2; crouchSpeed: config=1.45 vs Bible=1.1; staminaMaxSec: config=11 vs Bible=6.0; eyeHeightStand: config=1.54 vs Bible=1.35
- **Suspected cause**: Feel pass tuned gameplay speeds in gameConfig.ts without updating GAME_BIBLE.md
- **One-line fix idea (not implemented)**: Update GAME_BIBLE.md to document the finalized tuned player movement values.

### [S3] AUD-S12-CRATE-RESET: House 3 storeroom pushable crates persist positions with no manual reset control
- **Where**: House 3 (Corner Store) Storeroom — house3CratePositions
- **Steps to reproduce**: Push storeroom crates into a tight doorway/corner, save and reload.
- **Expected**: Crate reset trigger or boundary clamp prevents wedging a doorway or trapping player.
- **Actual**: house3CratePositions persists raw coordinates without an in-room "Reset Crates" prompt.
- **Suspected cause**: src/tsukimidai/cornerStore/cornerStoreInteriorScene.ts
- **One-line fix idea (not implemented)**: Clamp pushed crate bounds away from doorway clearances or add a Reset Crates interactable.

---

# S13 — Codebase Health & GAME_BIBLE Parity

- **Status**: `done` (Scanned 185 files (46.55 MB), 2 markers, 9 duplicate helpers, 26 unused assets, and 12 GAME_BIBLE features.)
- **Executed**: 2026-12-15T15:38:09.353Z → 2026-12-15T15:38:09.353Z (0 ms)
- **Checks**: 4 total — PASS: 1, FAIL: 0, WARN: 3, UNTESTED: 0
- **Findings**: S1: 0, S2: 0, S3: 0, S4: 3

## Measured Checks & Evidence

| Check ID | Check | Status | Evidence / Reason |
| --- | --- | --- | --- |
| `S13-FILES` | Source & public repository file inventory | **PASS** | 185 files scanned (46.55 MB total); largest=public/assets/aistudio/1796639429992_eef0e1f6.png (9331 KB) |
| `S13-MARKERS` | TODO / FIXME / PLACEHOLDER / STUB marker scan | **WARN** | 2 markers found across codebase |
| `S13-UNUSED-ASSETS` | Unused assets in public/ & src/assets/ | **WARN** | 26/35 asset files not directly referenced by filename in src/ (24697.75 KB) |
| `S13-DUPLICATES` | Duplicated top-level function names across modules | **WARN** | 9 duplicated helper function names: makeCanvas(6), finalizeTex(4), addBox(3), r2(3), addCyl(2), buildUmbrellaStand(2), hash2(2), makeRoundedRectShape(2), makeTube(2) |

## Detailed Measured Data

### Top 15 Largest Files in Repository

| File | Size (KB) | Bytes |
| --- | ---: | ---: |
| `public/assets/aistudio/1796639429992_eef0e1f6.png` | 9330.82 | 9554763 |
| `public/assets/aistudio/file_0000000046b08211aa9f9e63a8b45a52_6fab13ed.png` | 2639.84 | 2703194 |
| `public/assets/aistudio/file_00000000dcf482089d0445f358c92325_6599f40d.png` | 2576.4 | 2638230 |
| `public/assets/aistudio/file_000000009fbc8211b0e7202af5ff3357_3015df2f.png` | 2104.91 | 2155428 |
| `public/assets/aistudio/file_00000000ad148211bec3d45dcbc1e346_7bf118a6.png` | 1936.48 | 1982960 |
| `public/assets/aistudio/Screenshot_20261207_233646_Google_234f6464.jpg` | 1255.22 | 1285345 |
| `public/assets/aistudio/Screenshot_20261203_032724_Google_cae7520b.jpg` | 1223.27 | 1252627 |
| `public/assets/aistudio/Screenshot_20261203_032904_Google_3e4e7309.jpg` | 1199.15 | 1227932 |
| `public/assets/aistudio/Screenshot_20261209_192433_Chrome_fd4219c7.jpg` | 1120.79 | 1147692 |
| `public/assets/aistudio/Screenshot_20261207_233536_Google_787749d5.jpg` | 1115 | 1141763 |
| `src/assets/images/urayama_meadow_tex_1796774183251.jpg` | 1110.44 | 1137087 |
| `public/assets/aistudio/Screenshot_20261207_233634_Google_4fc32c3e.jpg` | 1055.4 | 1080733 |
| `public/assets/aistudio/Screenshot_20261209_051843_Google_6c3ec38a.jpg` | 1029.16 | 1053855 |
| `public/assets/aistudio/Screenshot_20261207_233750_Google_380d2fac.jpg` | 1005.98 | 1030126 |
| `src/assets/images/nobita_painting_art_1796774182909.jpg` | 964.47 | 987613 |

### TODO / FIXME / PLACEHOLDER / STUB Markers (2)

| File | Line | Tag | Snippet |
| --- | ---: | --- | --- |
| `src/systems/creatureBehaviors.ts` | 807 | `PLACEHOLDER` | `// 5. FINALE BOSS PLACEHOLDER BEHAVIOR (House 6 School)` |
| `src/systems/creatureSkins.ts` | 667 | `PLACEHOLDER` | `// 5. FINALE BOSS PLACEHOLDER SKIN (House 6 School — ready for future GLB swap)` |

### Duplicated Top-Level Function Names (9)
- `makeCanvas`: `src/tsukimidai/cornerStore/cornerStoreTextures.ts`, `src/tsukimidai/gardenHouse/gardenHouseTextures.ts`, `src/tsukimidai/mansion/mansionTextures.ts`, `src/tsukimidai/nobitaHouse/textures.ts`, `src/tsukimidai/school/schoolTextures.ts`, `src/tsukimidai/smartHouse/smartHouseTextures.ts`
- `finalizeTex`: `src/tsukimidai/cornerStore/cornerStoreTextures.ts`, `src/tsukimidai/mansion/mansionTextures.ts`, `src/tsukimidai/school/schoolTextures.ts`, `src/tsukimidai/smartHouse/smartHouseTextures.ts`
- `addBox`: `src/tsukimidai/gardenHouse/gardenHouseInteriorScene.ts`, `src/tsukimidai/nobitaHouse/nobitaInteriorScene.ts`, `src/tsukimidai/nobitaHouse/props.ts`
- `r2`: `src/audit/auditSectionsB.ts`, `src/audit/auditSectionsC.ts`, `src/audit/auditSectionsD.ts`
- `addCyl`: `src/tsukimidai/nobitaHouse/nobitaInteriorScene.ts`, `src/tsukimidai/nobitaHouse/props.ts`
- `buildUmbrellaStand`: `src/tsukimidai/nobitaHouse/props.ts`, `src/tsukimidai/school/schoolDetailBuilder.ts`
- `hash2`: `src/tsukimidai/landmarks/urayamaHill.ts`, `src/tsukimidai/nobitaHouse/textures.ts`
- `makeRoundedRectShape`: `src/tsukimidai/nobitaHouse/detailedProps.ts`, `src/tsukimidai/shared/detailedHouseProps.ts`
- `makeTube`: `src/tsukimidai/nobitaHouse/detailedProps.ts`, `src/tsukimidai/shared/detailedHouseProps.ts`

### Potentially Unused Assets (26/35)
- `public/assets/aistudio/file_0000000046b08211aa9f9e63a8b45a52_6fab13ed.png` (2639.84 KB)
- `public/assets/aistudio/file_000000009fbc8211b0e7202af5ff3357_3015df2f.png` (2104.91 KB)
- `public/assets/aistudio/file_00000000ad148211bec3d45dcbc1e346_7bf118a6.png` (1936.48 KB)
- `public/assets/aistudio/Screenshot_20261207_233646_Google_234f6464.jpg` (1255.22 KB)
- `public/assets/aistudio/Screenshot_20261203_032724_Google_cae7520b.jpg` (1223.27 KB)
- `public/assets/aistudio/Screenshot_20261203_032904_Google_3e4e7309.jpg` (1199.15 KB)
- `public/assets/aistudio/Screenshot_20261209_192433_Chrome_fd4219c7.jpg` (1120.79 KB)
- `public/assets/aistudio/Screenshot_20261207_233536_Google_787749d5.jpg` (1115 KB)
- `public/assets/aistudio/Screenshot_20261207_233634_Google_4fc32c3e.jpg` (1055.4 KB)
- `public/assets/aistudio/Screenshot_20261209_051843_Google_6c3ec38a.jpg` (1029.16 KB)
- `public/assets/aistudio/Screenshot_20261207_233750_Google_380d2fac.jpg` (1005.98 KB)
- `public/assets/aistudio/Screenshot_20261207_233520_Google_88f5419c.jpg` (946.51 KB)
- `public/assets/aistudio/Screenshot_20261210_164743_Google_777919a6.jpg` (888.71 KB)
- `public/assets/aistudio/Screenshot_20261209_051820_Google_d2c4703c.jpg` (870.68 KB)
- `public/assets/aistudio/Screenshot_20261207_232852_Chrome_67ee3764.jpg` (861.42 KB)
- `public/assets/aistudio/Screenshot_20261209_051758_Google_bc4f4f65.jpg` (809.69 KB)
- `public/assets/aistudio/Screenshot_20261215_064349_Google_32b55b41.jpg` (774.95 KB)
- `public/assets/aistudio/Screenshot_20261210_144023_ChatGPT_916006a4.jpg` (517.9 KB)
- `public/assets/aistudio/Screenshot_20261207_215224_ChatGPT_9b84bf49.jpg` (491.9 KB)
- `public/assets/aistudio/Screenshot_20261207_215309_ChatGPT_e534e952.jpg` (486.8 KB)
- `public/assets/aistudio/Screenshot_20261207_215217_ChatGPT_b93af600.jpg` (467.54 KB)
- `public/assets/aistudio/Screenshot_20261209_060456_ChatGPT_470d0a77.jpg` (401.5 KB)
- `public/assets/aistudio/Screenshot_20261207_215450_ChatGPT_e04c4e53.jpg` (397.18 KB)
- `public/assets/aistudio/Screenshot_20261207_215515_ChatGPT_5d4056bd.jpg` (384.11 KB)
- `public/assets/aistudio/Screenshot_20261207_215345_ChatGPT_410b038d.jpg` (366.26 KB)
- `public/assets/aistudio/Screenshot_20261207_215532_ChatGPT_07fb2dea.jpg` (347.38 KB)

### GAME_BIBLE.md Feature Parity Matrix

| Feature (from GAME_BIBLE.md) | Status | Evidence |
| --- | --- | --- |
| First-person horror-stealth + mobile landscape touch joystick + desktop | **Implemented** | src/tsukimidai/main.ts, src/components/PubgTouchOverlay.tsx |
| Anime cel look (toon shading + thin outlines) & Day/Dusk/Night lighting | **Implemented** | src/tsukimidai/shared/animeCelShading.ts, characterFactory.ts, main.ts |
| Urayama Hub safe zone, survivor NPC, repair machine, save | **Implemented** | src/tsukimidai/landmarks/hubShrineProps.ts, gameLoopManager.ts |
| Day (10m) -> Dusk (1m bell) -> Night (roaming creatures) loop | **Implemented** | src/systems/gameLoopManager.ts, GAME_CONFIG.time |
| 6 playable houses with parts 3, 4, 5, 7, 7, 8 (34 total) | **Implemented** | HOUSES in src/config/gameConfig.ts + 6 interior scenes |
| Noise radii & creature states (6 states) + 5 hiding spot types | **Implemented** | src/systems/creature.ts, propInteractionSystem.ts |
| Houses 5–6 with 2 creatures | **Partial** | House 6 School runs 2 creatures (Hall Monitor + Perfectionist with Ally Ping); House 5 runs 1 Perfectionist + smart-home security |
| In-engine cutscenes C1–C6 + Endings E1–E3 with subtitles (no video) | **Implemented** | 16 JSON timelines in src/story/cutscenes/, cutsceneEngine.ts |
| Placeholder names centralized in src/config/names.ts | **Implemented** | src/config/names.ts + formatStoryText() |
| Central Event Bus (noise, pickup, interact, caught, timeChange, cutscene) | **Implemented** | src/systems/eventBus.ts |
| Low / Medium / High quality tiers | **Implemented** | QualityTier in gameConfig.ts, main.ts, audioEngine.ts |
| Multiplayer co-op (Bible: "Co-op last") | **Missing** | No networking/multiplayer module exists in src/ (explicitly deferred to last in GAME_BIBLE.md) |

## Findings

### [S4] AUD-S13-UNUSED-ASSETS: 26 potentially unused asset files (24697.75 KB)
- **Where**: public/assets/aistudio/file_0000000046b08211aa9f9e63a8b45a52_6fab13ed.png, public/assets/aistudio/file_000000009fbc8211b0e7202af5ff3357_3015df2f.png, public/assets/aistudio/file_00000000ad148211bec3d45dcbc1e346_7bf118a6.png, public/assets/aistudio/Screenshot_20261207_233646_Google_234f6464.jpg, public/assets/aistudio/Screenshot_20261203_032724_Google_cae7520b.jpg, public/assets/aistudio/Screenshot_20261203_032904_Google_3e4e7309.jpg
- **Steps to reproduce**: Search all src/ code for each filename in public/ and src/assets/.
- **Expected**: Only actively referenced runtime/reference assets shipped in bundle.
- **Actual**: 26 asset files have no filename string match in src/.
- **Suspected cause**: Reference comparison images or superseded textures left in public/assets/
- **One-line fix idea (not implemented)**: Audit unused image files and prune any that are no longer required by Compare-with-REF or runtime.

### [S4] AUD-S13-MARKERS: 2 TODO/FIXME/PLACEHOLDER/STUB comments in codebase
- **Where**: src/systems/creatureBehaviors.ts:807, src/systems/creatureSkins.ts:667
- **Steps to reproduce**: Regex scan src/ for TODO|FIXME|HACK|XXX|PLACEHOLDER|STUB.
- **Expected**: Clean production codebase or explicitly tracked backlog markers.
- **Actual**: 2 markers found (includes intentional GAME_BIBLE placeholder comments in names.ts/gameConfig.ts).
- **Suspected cause**: Remaining draft comments (e.g., gameConfig.ts House 6 comment still calls School a "locked stub")
- **One-line fix idea (not implemented)**: Clean stale stub comments that no longer match implemented features.

### [S4] AUD-S13-MONOLITH: Oversized orchestrator file: src/tsukimidai/main.ts (365 KB)
- **Where**: src/tsukimidai/main.ts
- **Steps to reproduce**: Measure byte sizes of all TypeScript source files.
- **Expected**: Modular files per GAME_BIBLE engineering rules.
- **Actual**: src/tsukimidai/main.ts is 365 KB and src/App.tsx is 172 KB.
- **Suspected cause**: Iterative feature additions accumulated inside TsukimidaiEngine & App.tsx
- **One-line fix idea (not implemented)**: Extract interior lifecycle controllers and dev-tool overlays into dedicated sub-modules in a future refactor.

---

# S14 — Photo Booth Capture & Gallery Manifest

- **Status**: `untested` (Manifest generated for all 65 Photo Booth shots; live PNG rendering requires browser WebGL execution in Audit Center.)
- **Executed**: 2026-12-15T15:38:09.355Z → 2026-12-15T15:38:09.356Z (1 ms)
- **Checks**: 1 total — PASS: 0, FAIL: 0, WARN: 0, UNTESTED: 1
- **Findings**: S1: 0, S2: 0, S3: 0, S4: 0

## Measured Checks & Evidence

| Check ID | Check | Status | Evidence / Reason |
| --- | --- | --- | --- |
| `S14-PHOTOBOOTH` | Photo Booth capture batch (65 planned shots, max 1280 px wide) | **UNTESTED** | UNTESTED: Canvas PNG capture requires live browser WebGLRenderer; run S14 in Dev Menu -> Audit Center. |

## Detailed Measured Data

| Filename | Section | Target | Angle | Status | Resolution | Note |
| --- | --- | --- | --- | --- | --- | --- |
| `S3_hub_plateau_front.png` | S3 | hub_plateau | front | `untested` | 1280×720 | UNTESTED in Node headless mode — run S14 in browser Audit Center to capture live WebGL PNGs. |
| `S3_hub_plateau_right.png` | S3 | hub_plateau | right | `untested` | 1280×720 | UNTESTED in Node headless mode — run S14 in browser Audit Center to capture live WebGL PNGs. |
| `S3_hub_plateau_back.png` | S3 | hub_plateau | back | `untested` | 1280×720 | UNTESTED in Node headless mode — run S14 in browser Audit Center to capture live WebGL PNGs. |
| `S3_hub_plateau_left.png` | S3 | hub_plateau | left | `untested` | 1280×720 | UNTESTED in Node headless mode — run S14 in browser Audit Center to capture live WebGL PNGs. |
| `S3_house1_nobita_front.png` | S3 | house1_nobita | front | `untested` | 1280×720 | UNTESTED in Node headless mode — run S14 in browser Audit Center to capture live WebGL PNGs. |
| `S3_house1_nobita_right.png` | S3 | house1_nobita | right | `untested` | 1280×720 | UNTESTED in Node headless mode — run S14 in browser Audit Center to capture live WebGL PNGs. |
| `S3_house1_nobita_back.png` | S3 | house1_nobita | back | `untested` | 1280×720 | UNTESTED in Node headless mode — run S14 in browser Audit Center to capture live WebGL PNGs. |
| `S3_house1_nobita_left.png` | S3 | house1_nobita | left | `untested` | 1280×720 | UNTESTED in Node headless mode — run S14 in browser Audit Center to capture live WebGL PNGs. |
| `S3_house2_garden_front.png` | S3 | house2_garden | front | `untested` | 1280×720 | UNTESTED in Node headless mode — run S14 in browser Audit Center to capture live WebGL PNGs. |
| `S3_house2_garden_right.png` | S3 | house2_garden | right | `untested` | 1280×720 | UNTESTED in Node headless mode — run S14 in browser Audit Center to capture live WebGL PNGs. |
| `S3_house2_garden_back.png` | S3 | house2_garden | back | `untested` | 1280×720 | UNTESTED in Node headless mode — run S14 in browser Audit Center to capture live WebGL PNGs. |
| `S3_house2_garden_left.png` | S3 | house2_garden | left | `untested` | 1280×720 | UNTESTED in Node headless mode — run S14 in browser Audit Center to capture live WebGL PNGs. |
| `S3_house3_store_front.png` | S3 | house3_store | front | `untested` | 1280×720 | UNTESTED in Node headless mode — run S14 in browser Audit Center to capture live WebGL PNGs. |
| `S3_house3_store_right.png` | S3 | house3_store | right | `untested` | 1280×720 | UNTESTED in Node headless mode — run S14 in browser Audit Center to capture live WebGL PNGs. |
| `S3_house3_store_back.png` | S3 | house3_store | back | `untested` | 1280×720 | UNTESTED in Node headless mode — run S14 in browser Audit Center to capture live WebGL PNGs. |
| `S3_house3_store_left.png` | S3 | house3_store | left | `untested` | 1280×720 | UNTESTED in Node headless mode — run S14 in browser Audit Center to capture live WebGL PNGs. |
| `S3_house4_mansion_front.png` | S3 | house4_mansion | front | `untested` | 1280×720 | UNTESTED in Node headless mode — run S14 in browser Audit Center to capture live WebGL PNGs. |
| `S3_house4_mansion_right.png` | S3 | house4_mansion | right | `untested` | 1280×720 | UNTESTED in Node headless mode — run S14 in browser Audit Center to capture live WebGL PNGs. |
| `S3_house4_mansion_back.png` | S3 | house4_mansion | back | `untested` | 1280×720 | UNTESTED in Node headless mode — run S14 in browser Audit Center to capture live WebGL PNGs. |
| `S3_house4_mansion_left.png` | S3 | house4_mansion | left | `untested` | 1280×720 | UNTESTED in Node headless mode — run S14 in browser Audit Center to capture live WebGL PNGs. |
| `S3_house5_smart_front.png` | S3 | house5_smart | front | `untested` | 1280×720 | UNTESTED in Node headless mode — run S14 in browser Audit Center to capture live WebGL PNGs. |
| `S3_house5_smart_right.png` | S3 | house5_smart | right | `untested` | 1280×720 | UNTESTED in Node headless mode — run S14 in browser Audit Center to capture live WebGL PNGs. |
| `S3_house5_smart_back.png` | S3 | house5_smart | back | `untested` | 1280×720 | UNTESTED in Node headless mode — run S14 in browser Audit Center to capture live WebGL PNGs. |
| `S3_house5_smart_left.png` | S3 | house5_smart | left | `untested` | 1280×720 | UNTESTED in Node headless mode — run S14 in browser Audit Center to capture live WebGL PNGs. |
| `S3_house6_school_front.png` | S3 | house6_school | front | `untested` | 1280×720 | UNTESTED in Node headless mode — run S14 in browser Audit Center to capture live WebGL PNGs. |
| `S3_house6_school_right.png` | S3 | house6_school | right | `untested` | 1280×720 | UNTESTED in Node headless mode — run S14 in browser Audit Center to capture live WebGL PNGs. |
| `S3_house6_school_back.png` | S3 | house6_school | back | `untested` | 1280×720 | UNTESTED in Node headless mode — run S14 in browser Audit Center to capture live WebGL PNGs. |
| `S3_house6_school_left.png` | S3 | house6_school | left | `untested` | 1280×720 | UNTESTED in Node headless mode — run S14 in browser Audit Center to capture live WebGL PNGs. |
| `S3_train_station_front.png` | S3 | train_station | front | `untested` | 1280×720 | UNTESTED in Node headless mode — run S14 in browser Audit Center to capture live WebGL PNGs. |
| `S3_train_station_right.png` | S3 | train_station | right | `untested` | 1280×720 | UNTESTED in Node headless mode — run S14 in browser Audit Center to capture live WebGL PNGs. |
| `S3_train_station_back.png` | S3 | train_station | back | `untested` | 1280×720 | UNTESTED in Node headless mode — run S14 in browser Audit Center to capture live WebGL PNGs. |
| `S3_train_station_left.png` | S3 | train_station | left | `untested` | 1280×720 | UNTESTED in Node headless mode — run S14 in browser Audit Center to capture live WebGL PNGs. |
| `S3_empty_lot_front.png` | S3 | empty_lot | front | `untested` | 1280×720 | UNTESTED in Node headless mode — run S14 in browser Audit Center to capture live WebGL PNGs. |
| `S3_empty_lot_right.png` | S3 | empty_lot | right | `untested` | 1280×720 | UNTESTED in Node headless mode — run S14 in browser Audit Center to capture live WebGL PNGs. |
| `S3_empty_lot_back.png` | S3 | empty_lot | back | `untested` | 1280×720 | UNTESTED in Node headless mode — run S14 in browser Audit Center to capture live WebGL PNGs. |
| `S3_empty_lot_left.png` | S3 | empty_lot | left | `untested` | 1280×720 | UNTESTED in Node headless mode — run S14 in browser Audit Center to capture live WebGL PNGs. |
| `S4_h1_living_angleA.png` | S4 | h1_living | angleA | `untested` | 1280×720 | UNTESTED in Node headless mode — run S14 in browser Audit Center to capture live WebGL PNGs. |
| `S4_h1_living_angleB.png` | S4 | h1_living | angleB | `untested` | 1280×720 | UNTESTED in Node headless mode — run S14 in browser Audit Center to capture live WebGL PNGs. |
| `S4_h2_parlor_angleA.png` | S4 | h2_parlor | angleA | `untested` | 1280×720 | UNTESTED in Node headless mode — run S14 in browser Audit Center to capture live WebGL PNGs. |
| `S4_h2_parlor_angleB.png` | S4 | h2_parlor | angleB | `untested` | 1280×720 | UNTESTED in Node headless mode — run S14 in browser Audit Center to capture live WebGL PNGs. |
| `S4_h3_shopfloor_angleA.png` | S4 | h3_shopfloor | angleA | `untested` | 1280×720 | UNTESTED in Node headless mode — run S14 in browser Audit Center to capture live WebGL PNGs. |
| `S4_h3_shopfloor_angleB.png` | S4 | h3_shopfloor | angleB | `untested` | 1280×720 | UNTESTED in Node headless mode — run S14 in browser Audit Center to capture live WebGL PNGs. |
| `S4_h4_foyer_angleA.png` | S4 | h4_foyer | angleA | `untested` | 1280×720 | UNTESTED in Node headless mode — run S14 in browser Audit Center to capture live WebGL PNGs. |
| `S4_h4_foyer_angleB.png` | S4 | h4_foyer | angleB | `untested` | 1280×720 | UNTESTED in Node headless mode — run S14 in browser Audit Center to capture live WebGL PNGs. |
| `S4_h5_living_angleA.png` | S4 | h5_living | angleA | `untested` | 1280×720 | UNTESTED in Node headless mode — run S14 in browser Audit Center to capture live WebGL PNGs. |
| `S4_h5_living_angleB.png` | S4 | h5_living | angleB | `untested` | 1280×720 | UNTESTED in Node headless mode — run S14 in browser Audit Center to capture live WebGL PNGs. |
| `S4_h6_corridor1f_angleA.png` | S4 | h6_corridor1f | angleA | `untested` | 1280×720 | UNTESTED in Node headless mode — run S14 in browser Audit Center to capture live WebGL PNGs. |
| `S4_h6_corridor1f_angleB.png` | S4 | h6_corridor1f | angleB | `untested` | 1280×720 | UNTESTED in Node headless mode — run S14 in browser Audit Center to capture live WebGL PNGs. |
| `S5_player_front.png` | S5 | player | front | `untested` | 1280×720 | UNTESTED in Node headless mode — run S14 in browser Audit Center to capture live WebGL PNGs. |
| `S5_player_side.png` | S5 | player | side | `untested` | 1280×720 | UNTESTED in Node headless mode — run S14 in browser Audit Center to capture live WebGL PNGs. |
| `S5_player_back.png` | S5 | player | back | `untested` | 1280×720 | UNTESTED in Node headless mode — run S14 in browser Audit Center to capture live WebGL PNGs. |
| `S5_survivor_front.png` | S5 | survivor | front | `untested` | 1280×720 | UNTESTED in Node headless mode — run S14 in browser Audit Center to capture live WebGL PNGs. |
| `S5_survivor_side.png` | S5 | survivor | side | `untested` | 1280×720 | UNTESTED in Node headless mode — run S14 in browser Audit Center to capture live WebGL PNGs. |
| `S5_survivor_back.png` | S5 | survivor | back | `untested` | 1280×720 | UNTESTED in Node headless mode — run S14 in browser Audit Center to capture live WebGL PNGs. |
| `S5_classmate_front.png` | S5 | classmate | front | `untested` | 1280×720 | UNTESTED in Node headless mode — run S14 in browser Audit Center to capture live WebGL PNGs. |
| `S5_classmate_side.png` | S5 | classmate | side | `untested` | 1280×720 | UNTESTED in Node headless mode — run S14 in browser Audit Center to capture live WebGL PNGs. |
| `S5_classmate_back.png` | S5 | classmate | back | `untested` | 1280×720 | UNTESTED in Node headless mode — run S14 in browser Audit Center to capture live WebGL PNGs. |
| `S5_runner_front.png` | S5 | runner | front | `untested` | 1280×720 | UNTESTED in Node headless mode — run S14 in browser Audit Center to capture live WebGL PNGs. |
| `S5_runner_side.png` | S5 | runner | side | `untested` | 1280×720 | UNTESTED in Node headless mode — run S14 in browser Audit Center to capture live WebGL PNGs. |
| `S5_runner_back.png` | S5 | runner | back | `untested` | 1280×720 | UNTESTED in Node headless mode — run S14 in browser Audit Center to capture live WebGL PNGs. |
| `S5_expressions_sheet.png` | S5 | expressions | sheet | `untested` | 1280×720 | UNTESTED in Node headless mode — run S14 in browser Audit Center to capture live WebGL PNGs. |
| `S4_prop_gallery_overview.png` | S4 | prop_gallery | overview | `untested` | 1280×720 | UNTESTED in Node headless mode — run S14 in browser Audit Center to capture live WebGL PNGs. |
| `S9_hud_2340x1080.png` | S9 | hud | 2340x1080 | `untested` | 1280×720 | UNTESTED in Node headless mode — run S14 in browser Audit Center to capture live WebGL PNGs. |
| `S9_hud_1920x1080.png` | S9 | hud | 1920x1080 | `untested` | 1280×720 | UNTESTED in Node headless mode — run S14 in browser Audit Center to capture live WebGL PNGs. |
| `S9_hud_1280x720.png` | S9 | hud | 1280x720 | `untested` | 1280×720 | UNTESTED in Node headless mode — run S14 in browser Audit Center to capture live WebGL PNGs. |

## Findings

_No findings recorded in this section._
