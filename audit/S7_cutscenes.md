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
