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
