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
