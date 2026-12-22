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
