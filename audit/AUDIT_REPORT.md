# Tsukimidai Nights — Full Game Audit & Test Report (Read-Only)

- **Generated**: 2026-12-15T15:38:09.358Z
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
