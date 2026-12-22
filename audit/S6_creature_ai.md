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
