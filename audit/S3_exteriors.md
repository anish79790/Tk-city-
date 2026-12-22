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
