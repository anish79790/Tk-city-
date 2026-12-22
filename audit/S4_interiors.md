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
