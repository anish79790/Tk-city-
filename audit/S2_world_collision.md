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
